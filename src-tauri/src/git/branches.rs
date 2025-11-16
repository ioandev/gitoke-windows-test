pub fn validate_branch_name(repo_path: String, branch_name: String) -> Result<(), String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Check if branch already exists
    if repo.find_branch(&branch_name, git2::BranchType::Local).is_ok() {
        return Err(format!("Branch '{}' already exists", branch_name));
    }

    // Use git2's reference validation
    if !git2::Reference::is_valid_name(&format!("refs/heads/{}", branch_name)) {
        return Err(format!("'{}' is not a valid branch name", branch_name));
    }

    Ok(())
}

pub fn create_branch(repo_path: String, branch_name: String, from_commit_hash: Option<String>) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Validate the branch name first
    validate_branch_name(repo_path.clone(), branch_name.clone())?;

    // Get the commit to branch from
    let commit = if let Some(commit_hash) = from_commit_hash {
        // Branch from specific commit
        let obj = repo.revparse_single(&commit_hash)
            .map_err(|e| format!("Failed to find commit: {}", e))?;
        obj.peel_to_commit()
            .map_err(|e| format!("Failed to get commit: {}", e))?
    } else {
        // Branch from HEAD
        let head = repo.head()
            .map_err(|e| format!("Failed to get HEAD: {}", e))?;
        head.peel_to_commit()
            .map_err(|e| format!("Failed to get HEAD commit: {}", e))?
    };

    // Create the branch
    repo.branch(&branch_name, &commit, false)
        .map_err(|e| format!("Failed to create branch: {}", e))?;

    Ok(format!("Successfully created branch '{}'", branch_name))
}

pub fn get_current_branch(repo_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;

    let branch_name = head.shorthand()
        .ok_or_else(|| "Failed to get branch name".to_string())?
        .to_string();

    Ok(branch_name)
}
