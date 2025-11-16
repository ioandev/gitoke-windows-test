use crate::state::load_state;

pub fn pull_from_remote(repo_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // First, fetch from the remote
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;

    let branch_name = head.shorthand()
        .ok_or_else(|| "Failed to get branch name".to_string())?
        .to_string();

    let branch = repo.find_branch(&branch_name, git2::BranchType::Local)
        .map_err(|e| format!("Failed to find branch: {}", e))?;

    // Get upstream branch
    let upstream = match branch.upstream() {
        Ok(u) => u,
        Err(e) if e.code() == git2::ErrorCode::NotFound => {
            return Err("No upstream branch configured. Please set up tracking first.".to_string());
        }
        Err(e) => {
            return Err(format!("Failed to get upstream: {}", e));
        }
    };

    let upstream_name = upstream.name()
        .map_err(|e| format!("Failed to get upstream name: {}", e))?
        .ok_or_else(|| "Invalid upstream name".to_string())?;

    // Parse remote name from upstream
    let remote_name = upstream_name
        .split('/')
        .next()
        .ok_or_else(|| "Failed to parse remote name".to_string())?
        .to_string();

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

    // Fetch from remote
    let mut remote = repo.find_remote(&remote_name)
        .map_err(|e| format!("Failed to find remote '{}': {}", remote_name, e))?;

    let mut callbacks = git2::RemoteCallbacks::new();
    let oauth_token_for_fetch = oauth_token.clone();
    callbacks.credentials(move |url, username_from_url, allowed_types| {
        if let Some(ref token) = oauth_token_for_fetch {
            if url.starts_with("https://github.com") || url.starts_with("https://www.github.com") {
                if !token.is_expired() {
                    return git2::Cred::userpass_plaintext("oauth2", &token.access_token);
                }
            }
        }

        if allowed_types.contains(git2::CredentialType::SSH_KEY) {
            return git2::Cred::ssh_key_from_agent(username_from_url.unwrap_or("git"));
        }

        Err(git2::Error::from_str("No valid credentials available"))
    });

    let mut fetch_options = git2::FetchOptions::new();
    fetch_options.remote_callbacks(callbacks);

    remote.fetch(&[] as &[&str], Some(&mut fetch_options), None)
        .map_err(|e| format!("Fetch failed: {}", e))?;

    // Now perform the merge
    let fetch_head = repo.find_reference("FETCH_HEAD")
        .map_err(|e| format!("Failed to find FETCH_HEAD: {}", e))?;
    let fetch_commit = repo.reference_to_annotated_commit(&fetch_head)
        .map_err(|e| format!("Failed to get fetch commit: {}", e))?;

    // Perform merge analysis
    let merge_analysis = repo.merge_analysis(&[&fetch_commit])
        .map_err(|e| format!("Failed to analyze merge: {}", e))?;

    if merge_analysis.0.is_up_to_date() {
        return Ok("Already up to date".to_string());
    }

    if merge_analysis.0.is_fast_forward() {
        // Fast-forward merge
        let refname = format!("refs/heads/{}", branch_name);
        let mut reference = repo.find_reference(&refname)
            .map_err(|e| format!("Failed to find reference: {}", e))?;

        let fetch_commit_obj = repo.find_commit(fetch_commit.id())
            .map_err(|e| format!("Failed to find commit: {}", e))?;

        reference.set_target(fetch_commit.id(), "Fast-forward pull")
            .map_err(|e| format!("Failed to update reference: {}", e))?;

        repo.checkout_head(Some(git2::build::CheckoutBuilder::default().force()))
            .map_err(|e| format!("Failed to checkout: {}", e))?;

        return Ok(format!("Fast-forward pulled to {}", fetch_commit_obj.id()));
    }

    // Normal merge required
    repo.merge(&[&fetch_commit], None, None)
        .map_err(|e| format!("Failed to merge: {}", e))?;

    // Check for conflicts
    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    if index.has_conflicts() {
        return Err("Pull resulted in merge conflicts. Please resolve conflicts manually.".to_string());
    }

    // Create merge commit
    let local_commit = repo.find_commit(head.target().unwrap())
        .map_err(|e| format!("Failed to find local commit: {}", e))?;
    let remote_commit = repo.find_commit(fetch_commit.id())
        .map_err(|e| format!("Failed to find remote commit: {}", e))?;

    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    let tree_oid = index.write_tree()
        .map_err(|e| format!("Failed to write tree: {}", e))?;
    let tree = repo.find_tree(tree_oid)
        .map_err(|e| format!("Failed to find tree: {}", e))?;

    let signature = repo.signature()
        .map_err(|e| format!("Failed to get signature: {}", e))?;

    let message = format!("Merge branch '{}'", upstream_name);

    repo.commit(
        Some("HEAD"),
        &signature,
        &signature,
        &message,
        &tree,
        &[&local_commit, &remote_commit],
    ).map_err(|e| format!("Failed to create commit: {}", e))?;

    // Cleanup merge state
    repo.cleanup_state()
        .map_err(|e| format!("Failed to cleanup state: {}", e))?;

    Ok(format!("Successfully pulled and merged from {}", upstream_name))
}
