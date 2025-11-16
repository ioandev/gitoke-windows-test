use crate::models::BranchStatus;

pub fn get_branch_status(repo_path: String) -> Result<BranchStatus, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get the current branch
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;

    let local_branch_name = head.shorthand()
        .ok_or_else(|| "Failed to get branch name".to_string())?
        .to_string();

    // Get the branch reference
    let local_branch = repo.find_branch(&local_branch_name, git2::BranchType::Local)
        .map_err(|e| format!("Failed to find branch: {}", e))?;

    // Try to get the upstream branch
    let upstream_branch = match local_branch.upstream() {
        Ok(upstream) => upstream,
        Err(e) if e.code() == git2::ErrorCode::NotFound => {
            // No upstream configured - return 0, 0
            return Ok(BranchStatus { ahead: 0, behind: 0 });
        }
        Err(e) => {
            return Err(format!("Failed to get upstream: {}", e));
        }
    };

    // Get the commits
    let local_oid = local_branch.get().target()
        .ok_or_else(|| "Failed to get local branch target".to_string())?;
    let upstream_oid = upstream_branch.get().target()
        .ok_or_else(|| "Failed to get upstream branch target".to_string())?;

    // Calculate ahead and behind
    let (ahead, behind) = repo.graph_ahead_behind(local_oid, upstream_oid)
        .map_err(|e| format!("Failed to calculate ahead/behind: {}", e))?;

    Ok(BranchStatus {
        ahead,
        behind,
    })
}
