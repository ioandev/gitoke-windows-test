/// Clone a Git repository from any URL (HTTPS or SSH)
pub fn clone_repository(
    url: &str,
    target_path: &std::path::PathBuf,
) -> Result<(), String> {
    // Determine if this is an SSH URL
    let is_ssh = url.starts_with("git@") || url.starts_with("ssh://");

    // Set up callbacks for authentication
    let mut callbacks = git2::RemoteCallbacks::new();

    if is_ssh {
        // For SSH, use SSH agent
        callbacks.credentials(|_url, username_from_url, _allowed_types| {
            git2::Cred::ssh_key_from_agent(username_from_url.unwrap_or("git"))
        });
    } else {
        // For HTTPS, try default credentials or credential helper
        callbacks.credentials(|_url, username_from_url, allowed_types| {
            if allowed_types.contains(git2::CredentialType::USERNAME) {
                return git2::Cred::username(username_from_url.unwrap_or("git"));
            }

            // Try credential helper
            if allowed_types.contains(git2::CredentialType::USER_PASS_PLAINTEXT) {
                if let Ok(config) = git2::Config::open_default() {
                    if let Ok(cred) = git2::Cred::credential_helper(&config, _url, username_from_url) {
                        return Ok(cred);
                    }
                }
            }

            // Try SSH key from agent as fallback
            if allowed_types.contains(git2::CredentialType::SSH_KEY) {
                return git2::Cred::ssh_key_from_agent(username_from_url.unwrap_or("git"));
            }

            Err(git2::Error::from_str("No valid credential types available"))
        });
    }

    let mut fetch_options = git2::FetchOptions::new();
    fetch_options.remote_callbacks(callbacks);

    let mut builder = git2::build::RepoBuilder::new();
    builder.fetch_options(fetch_options);

    builder
        .clone(url, target_path)
        .map_err(|e| format!("Failed to clone repository: {}", e))?;

    Ok(())
}

/// Initialize a new Git repository at the specified path
/// with the specified default branch name (main or master)
pub fn init_repository(repo_path: String, default_branch: String) -> Result<String, String> {
    use std::path::Path;

    let path = Path::new(&repo_path);

    // Check if path exists
    if !path.exists() {
        return Err(format!("Path does not exist: {}", repo_path));
    }

    // Check if it's already a git repository
    if git2::Repository::open(&repo_path).is_ok() {
        return Err("This folder is already a git repository".to_string());
    }

    // Initialize the repository
    let repo = git2::Repository::init(&repo_path)
        .map_err(|e| format!("Failed to initialize repository: {}", e))?;

    // Set the default branch name
    // This is done by creating a symbolic reference from HEAD to refs/heads/<branch_name>
    let branch_ref = format!("refs/heads/{}", default_branch);
    repo.set_head(&branch_ref)
        .map_err(|e| format!("Failed to set default branch: {}", e))?;

    Ok(format!("Successfully initialized git repository with default branch '{}'", default_branch))
}
