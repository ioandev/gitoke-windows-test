pub fn complete_merge(repo_path: String, _message: Option<String>) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Verify we're in a merge state
    if repo.state() != git2::RepositoryState::Merge {
        return Err("Not currently in a merge state".to_string());
    }

    // Check for conflicts
    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    if index.has_conflicts() {
        return Err("Cannot complete merge: unresolved conflicts remain".to_string());
    }

    // Just cleanup the merge state - DO NOT create a commit
    // This removes MERGE_HEAD, MERGE_MSG, etc. so the merge status is cleared
    // The user can then commit normally whenever they want
    repo.cleanup_state()
        .map_err(|e| format!("Failed to cleanup merge state: {}", e))?;

    Ok("Merge state cleared. You can now commit the changes whenever you're ready.".to_string())
}

pub fn abort_merge(repo_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Verify we're in a merge state
    if repo.state() != git2::RepositoryState::Merge {
        return Err("Not currently in a merge state".to_string());
    }

    // Get the original HEAD commit (before merge started)
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;
    let head_commit = head.peel_to_commit()
        .map_err(|e| format!("Failed to get HEAD commit: {}", e))?;

    // Reset to HEAD to undo merge changes
    repo.reset(head_commit.as_object(), git2::ResetType::Hard, None)
        .map_err(|e| format!("Failed to reset: {}", e))?;

    // Cleanup merge state (removes MERGE_HEAD, MERGE_MSG, etc.)
    repo.cleanup_state()
        .map_err(|e| format!("Failed to cleanup merge state: {}", e))?;

    Ok("Successfully aborted merge".to_string())
}
