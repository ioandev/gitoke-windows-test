pub fn checkout_branch(repo_path: String, branch_name: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Find the branch
    let branch = repo.find_branch(&branch_name, git2::BranchType::Local)
        .map_err(|e| format!("Failed to find branch '{}': {}", branch_name, e))?;

    // Get the branch reference
    let branch_ref = branch.get();
    let branch_name_str = branch_ref.shorthand()
        .ok_or_else(|| "Failed to get branch name".to_string())?;

    // Set HEAD to the branch
    repo.set_head(&format!("refs/heads/{}", branch_name_str))
        .map_err(|e| format!("Failed to set HEAD: {}", e))?;

    // Checkout the branch
    repo.checkout_head(Some(
        git2::build::CheckoutBuilder::default()
            .force()
            .remove_untracked(false)
    ))
    .map_err(|e| format!("Failed to checkout: {}", e))?;

    Ok(format!("Switched to branch '{}'", branch_name))
}

pub fn checkout_commit(repo_path: String, commit_hash: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Find the commit
    let obj = repo.revparse_single(&commit_hash)
        .map_err(|e| format!("Failed to find commit: {}", e))?;

    let commit = obj.peel_to_commit()
        .map_err(|e| format!("Failed to get commit: {}", e))?;

    // Detach HEAD at this commit
    repo.set_head_detached(commit.id())
        .map_err(|e| format!("Failed to detach HEAD: {}", e))?;

    // Checkout the commit
    repo.checkout_head(Some(
        git2::build::CheckoutBuilder::default()
            .force()
            .remove_untracked(false)
    ))
    .map_err(|e| format!("Failed to checkout: {}", e))?;

    Ok(format!("Checked out commit {} (detached HEAD)", commit_hash))
}

pub fn reset_branch(repo_path: String, commit_hash: String, reset_mode: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Find the commit by the potentially shortened hash
    let obj = repo.revparse_single(&commit_hash)
        .map_err(|e| format!("Failed to find commit: {}", e))?;

    let commit = obj.peel_to_commit()
        .map_err(|e| format!("Failed to get commit: {}", e))?;

    // Determine the reset type
    let reset_type = match reset_mode.as_str() {
        "soft" => git2::ResetType::Soft,
        "mixed" => git2::ResetType::Mixed,
        "hard" => git2::ResetType::Hard,
        _ => return Err(format!("Invalid reset mode: {}", reset_mode)),
    };

    // Perform the reset
    repo.reset(commit.as_object(), reset_type, None)
        .map_err(|e| format!("Failed to reset: {}", e))?;

    let mode_description = match reset_mode.as_str() {
        "soft" => "soft (keeping working directory and index)",
        "mixed" => "mixed (keeping working directory, resetting index)",
        "hard" => "hard (discarding all changes)",
        _ => &reset_mode,
    };

    Ok(format!("Successfully reset to {} ({})", commit_hash, mode_description))
}
