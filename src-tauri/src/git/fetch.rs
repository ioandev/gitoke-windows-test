use crate::state::load_state;

pub fn fetch_from_remote(repo_path: String, remote_name: Option<String>) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let remote_name = remote_name.unwrap_or_else(|| "origin".to_string());

    // Get the remote
    let mut remote = repo.find_remote(&remote_name)
        .map_err(|e| format!("Failed to find remote '{}': {}", remote_name, e))?;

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

        // If we have an OAuth token and the URL is HTTPS, use it
        if let Some(ref token) = oauth_token {
            if url.starts_with("https://github.com") || url.starts_with("https://www.github.com") {
                if !token.is_expired() {
                    eprintln!("Using OAuth token for authentication");
                    return git2::Cred::userpass_plaintext("oauth2", &token.access_token);
                }
            }
        }

        // Try SSH key from agent as fallback
        if allowed_types.contains(git2::CredentialType::SSH_KEY) {
            eprintln!("Trying SSH key from agent");
            return git2::Cred::ssh_key_from_agent(username_from_url.unwrap_or("git"));
        }

        Err(git2::Error::from_str("No valid credentials available"))
    });

    let mut fetch_options = git2::FetchOptions::new();
    fetch_options.remote_callbacks(callbacks);

    // Perform the fetch
    remote.fetch(&[] as &[&str], Some(&mut fetch_options), None)
        .map_err(|e| {
            let error_msg = format!("{}", e);
            if error_msg.contains("authentication") || error_msg.contains("credentials") {
                format!("Authentication failed. Please check your credentials or sign in with GitHub OAuth. Error: {}", e.message())
            } else {
                format!("Fetch failed: {}", error_msg)
            }
        })?;

    Ok(format!("Successfully fetched from {}", remote_name))
}

pub fn fetch_all_remotes(repo_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let remotes = repo.remotes()
        .map_err(|e| format!("Failed to list remotes: {}", e))?;

    let mut fetched_remotes = Vec::new();
    let mut errors = Vec::new();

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

    for remote_name in remotes.iter() {
        if let Some(name) = remote_name {
            let mut remote = match repo.find_remote(name) {
                Ok(r) => r,
                Err(e) => {
                    errors.push(format!("{}: {}", name, e));
                    continue;
                }
            };

            // Set up callbacks for authentication
            let oauth_token_clone = oauth_token.clone();
            let mut callbacks = git2::RemoteCallbacks::new();
            callbacks.credentials(move |url, username_from_url, allowed_types| {
                // If we have an OAuth token and the URL is HTTPS, use it
                if let Some(ref token) = oauth_token_clone {
                    if url.starts_with("https://github.com") || url.starts_with("https://www.github.com") {
                        if !token.is_expired() {
                            return git2::Cred::userpass_plaintext("oauth2", &token.access_token);
                        }
                    }
                }

                // Try SSH key from agent as fallback
                if allowed_types.contains(git2::CredentialType::SSH_KEY) {
                    return git2::Cred::ssh_key_from_agent(username_from_url.unwrap_or("git"));
                }

                Err(git2::Error::from_str("No valid credentials available"))
            });

            let mut fetch_options = git2::FetchOptions::new();
            fetch_options.remote_callbacks(callbacks);

            match remote.fetch(&[] as &[&str], Some(&mut fetch_options), None) {
                Ok(_) => fetched_remotes.push(name.to_string()),
                Err(e) => errors.push(format!("{}: {}", name, e)),
            }
        }
    }

    if !errors.is_empty() {
        return Err(format!("Fetch completed with errors:\n{}", errors.join("\n")));
    }

    if fetched_remotes.is_empty() {
        return Ok("No remotes to fetch".to_string());
    }

    Ok(format!("Successfully fetched from: {}", fetched_remotes.join(", ")))
}
