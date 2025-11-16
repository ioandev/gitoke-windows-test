use crate::models::FileChange;

pub fn get_staged_files(repo_path: String) -> Result<Vec<FileChange>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(true);
    opts.recurse_untracked_dirs(true);
    opts.exclude_submodules(true);

    let statuses = repo.statuses(Some(&mut opts))
        .map_err(|e| format!("Failed to get status: {}", e))?;

    let mut changes = Vec::new();

    for entry in statuses.iter() {
        let status = entry.status();

        // Skip ignored files
        if status.is_ignored() {
            continue;
        }

        // Only include files that are staged in the index
        if !status.is_index_new() && !status.is_index_modified() &&
           !status.is_index_deleted() && !status.is_index_renamed() {
            continue;
        }

        let path = entry.path()
            .ok_or_else(|| "Invalid path".to_string())?
            .to_string();

        let file_status = if status.is_index_new() {
            "added"
        } else if status.is_index_deleted() {
            "deleted"
        } else if status.is_index_modified() {
            "modified"
        } else if status.is_index_renamed() {
            "renamed"
        } else {
            continue;
        };

        changes.push(FileChange {
            path,
            status: file_status.to_string(),
            old_path: None,
        });
    }

    Ok(changes)
}

pub fn get_unstaged_files(repo_path: String) -> Result<Vec<FileChange>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(true);
    opts.recurse_untracked_dirs(true);
    opts.exclude_submodules(true);

    let statuses = repo.statuses(Some(&mut opts))
        .map_err(|e| format!("Failed to get status: {}", e))?;

    let mut changes = Vec::new();

    for entry in statuses.iter() {
        let status = entry.status();

        // Skip ignored files
        if status.is_ignored() {
            continue;
        }

        // Only include files that have working tree changes or are untracked
        if !status.is_wt_new() && !status.is_wt_modified() &&
           !status.is_wt_deleted() && !status.is_wt_renamed() {
            continue;
        }

        let path = entry.path()
            .ok_or_else(|| "Invalid path".to_string())?
            .to_string();

        let file_status = if status.is_wt_new() {
            "added"
        } else if status.is_wt_deleted() {
            "deleted"
        } else if status.is_wt_modified() {
            "modified"
        } else if status.is_wt_renamed() {
            "renamed"
        } else {
            continue;
        };

        changes.push(FileChange {
            path,
            status: file_status.to_string(),
            old_path: None,
        });
    }

    Ok(changes)
}
