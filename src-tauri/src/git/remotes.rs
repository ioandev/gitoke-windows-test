pub fn get_remote_url(repo_path: String, remote_name: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let remote = repo.find_remote(&remote_name)
        .map_err(|e| format!("Failed to find remote '{}': {}", remote_name, e))?;

    let url = remote.url()
        .ok_or_else(|| format!("Remote '{}' has no URL configured", remote_name))?;

    Ok(url.to_string())
}

pub fn set_remote_url(repo_path: String, remote_name: String, new_url: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    repo.remote_set_url(&remote_name, &new_url)
        .map_err(|e| format!("Failed to set URL for remote '{}': {}", remote_name, e))?;

    Ok(format!("Successfully updated remote '{}' URL to: {}", remote_name, new_url))
}

pub fn list_remotes(repo_path: String) -> Result<Vec<String>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let remotes = repo.remotes()
        .map_err(|e| format!("Failed to list remotes: {}", e))?;

    let remote_names: Vec<String> = remotes.iter()
        .filter_map(|name| name.map(|s| s.to_string()))
        .collect();

    Ok(remote_names)
}
