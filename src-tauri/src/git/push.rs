use crate::models::PushInfo;
use crate::state::load_state;

pub fn get_push_info(repo_path: String) -> Result<PushInfo, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get the current branch
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;

    let local_branch = head.shorthand()
        .ok_or_else(|| "Failed to get branch name".to_string())?
        .to_string();

    // Get the branch reference
    let branch = repo.find_branch(&local_branch, git2::BranchType::Local)
        .map_err(|e| format!("Failed to find branch: {}", e))?;

    // Try to get the upstream branch
    let (remote_name, remote_branch, has_upstream) = match branch.upstream() {
        Ok(upstream) => {
            let upstream_name = upstream.name()
                .map_err(|e| format!("Failed to get upstream name: {}", e))?
                .ok_or_else(|| "Invalid upstream name".to_string())?;

            // Parse remote name from upstream (e.g., "origin/master" -> "origin")
            let remote = upstream_name
                .split('/')
                .next()
                .ok_or_else(|| "Failed to parse remote name".to_string())?
                .to_string();

            let remote_branch = upstream_name
                .strip_prefix(&format!("{}/", remote))
                .unwrap_or(&local_branch)
                .to_string();

            (remote, remote_branch, true)
        }
        Err(e) if e.code() == git2::ErrorCode::NotFound => {
            // No upstream configured - default to origin
            ("origin".to_string(), local_branch.clone(), false)
        }
        Err(e) => {
            return Err(format!("Failed to get upstream: {}", e));
        }
    };

    Ok(PushInfo {
        local_branch,
        remote_branch,
        remote_name,
        has_upstream,
        is_new_branch: !has_upstream,
    })
}

pub fn push_to_remote(
    repo_path: String,
    remote_name: String,
    branch_name: String,
    force: bool,
    set_upstream: bool,
) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get the current branch
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;

    let local_branch_name = head.shorthand()
        .ok_or_else(|| "Failed to get branch name".to_string())?
        .to_string();

    // Get the branch reference
    let mut local_branch = repo.find_branch(&local_branch_name, git2::BranchType::Local)
        .map_err(|e| format!("Failed to find branch: {}", e))?;

    // Use provided remote branch name
    let remote_branch_name = branch_name;

    // Set the upstream for the branch if requested
    if set_upstream {
        let remote_branch_ref = format!("refs/remotes/{}/{}", remote_name, remote_branch_name);
        local_branch.set_upstream(Some(&remote_branch_ref))
            .map_err(|e| format!("Failed to set upstream (will still attempt push): {}", e))
            .ok(); // Don't fail if this doesn't work
    }

    // Get the remote
    let mut remote = repo.find_remote(&remote_name)
        .map_err(|e| format!("Failed to find remote '{}': {}", remote_name, e))?;

    // Get the remote URL to determine if it's HTTPS or SSH
    let remote_url = remote.url()
        .ok_or_else(|| "Failed to get remote URL".to_string())?
        .to_string();

    // Build refspec for push (e.g., "refs/heads/main:refs/heads/main")
    // Prepend '+' for force push
    let refspec = if force {
        format!("+refs/heads/{}:refs/heads/{}",
            local_branch_name,
            remote_branch_name
        )
    } else {
        format!("refs/heads/{}:refs/heads/{}",
            local_branch_name,
            remote_branch_name
        )
    };

    // Perform the push
    let mut push_options = git2::PushOptions::new();

    // Load GitHub account from state for this repository
    let state = load_state();
    let oauth_token = if let Some(settings) = state.repo_settings.get(&repo_path) {
        if let Some(account_id) = &settings.github_account_id {
            // Get token from keyring
            crate::secure_storage::get_token(account_id).ok().flatten()
        } else {
            None
        }
    } else {
        None
    };

    // Set up callbacks for authentication
    let mut callbacks = git2::RemoteCallbacks::new();
    callbacks.credentials(move |url, username_from_url, allowed_types| {
        eprintln!("Attempting authentication for URL: {}", url);
        eprintln!("Username from URL: {:?}", username_from_url);
        eprintln!("Allowed credential types: {:?}", allowed_types);

        // If we have an OAuth token and the URL is HTTPS, use it
        if let Some(ref token) = oauth_token {
            if url.starts_with("https://github.com") || url.starts_with("https://www.github.com") {
                if !token.is_expired() {
                    eprintln!("Using OAuth token for authentication");
                    // For GitHub, username can be anything, token goes in password
                    return git2::Cred::userpass_plaintext("oauth2", &token.access_token);
                } else {
                    eprintln!("OAuth token is expired");
                }
            }
        }

        // Try SSH key from agent as fallback
        if allowed_types.contains(git2::CredentialType::SSH_KEY) {
            eprintln!("Trying SSH key from agent");
            return git2::Cred::ssh_key_from_agent(username_from_url.unwrap_or("git"));
        }

        // If nothing else works, return error
        Err(git2::Error::from_str("No valid credentials available"))
    });

    push_options.remote_callbacks(callbacks);

    remote.push(&[refspec.as_str()], Some(&mut push_options))
        .map_err(|e| {
            // Log detailed error information
            eprintln!("Push error code: {:?}", e.code());
            eprintln!("Push error class: {:?}", e.class());
            eprintln!("Push error message: {}", e.message());

            // Provide more helpful error messages
            let error_msg = format!("{}", e);
            let detailed_msg = if error_msg.contains("authentication") || error_msg.contains("credentials") {
                if remote_url.starts_with("https://") {
                    format!("Authentication failed. Please sign in with GitHub OAuth in Settings. Error: {}", e.message())
                } else {
                    format!("Authentication failed. Please check your SSH keys or sign in with GitHub OAuth in Settings. Error: {}", e.message())
                }
            } else if error_msg.contains("non-fast-forward") {
                format!("Push rejected: The remote contains work that you don't have locally. Try pulling first.")
            } else if error_msg.contains("permission") {
                format!("Permission denied. You may not have write access to this repository.")
            } else {
                format!("Push failed: {}", error_msg)
            };

            eprintln!("Formatted error for user: {}", detailed_msg);
            detailed_msg
        })?;

    Ok(format!("Successfully pushed {} to {}/{}", local_branch_name, remote_name, remote_branch_name))
}
