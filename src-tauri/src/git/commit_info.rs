use crate::models::{FileChange, FileDiff, DiffLine};

pub fn get_commit_diff(repo_path: String, commit_hash: String, context_lines: usize) -> Result<Vec<FileDiff>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Find the commit by the potentially shortened hash
    let obj = repo.revparse_single(&commit_hash)
        .map_err(|e| format!("Failed to find commit: {}", e))?;

    let commit = obj.peel_to_commit()
        .map_err(|e| format!("Failed to get commit: {}", e))?;

    let commit_tree = commit.tree()
        .map_err(|e| format!("Failed to get commit tree: {}", e))?;

    // Get parent tree (or empty tree if no parent)
    let parent_tree = if commit.parent_count() > 0 {
        Some(commit.parent(0)
            .map_err(|e| format!("Failed to get parent: {}", e))?
            .tree()
            .map_err(|e| format!("Failed to get parent tree: {}", e))?)
    } else {
        None
    };

    // Create diff
    let mut diff_options = git2::DiffOptions::new();
    diff_options.context_lines(context_lines as u32);

    let diff = repo.diff_tree_to_tree(
        parent_tree.as_ref(),
        Some(&commit_tree),
        Some(&mut diff_options)
    ).map_err(|e| format!("Failed to create diff: {}", e))?;

    let mut file_diffs = Vec::new();

    diff.foreach(
        &mut |delta, _progress| {
            let status = match delta.status() {
                git2::Delta::Added => "added",
                git2::Delta::Deleted => "deleted",
                git2::Delta::Modified => "modified",
                git2::Delta::Renamed => "renamed",
                git2::Delta::Copied => "copied",
                _ => "unknown",
            };

            let new_path = delta.new_file().path()
                .and_then(|p| p.to_str())
                .unwrap_or("")
                .to_string();

            let old_path = if delta.status() == git2::Delta::Renamed {
                delta.old_file().path()
                    .and_then(|p| p.to_str())
                    .map(|s| s.to_string())
            } else {
                None
            };

            file_diffs.push(FileDiff {
                path: new_path,
                old_path,
                status: status.to_string(),
                lines: Vec::new(),
            });

            true
        },
        None,
        None,
        None,
    ).map_err(|e| format!("Failed to iterate diff: {}", e))?;

    // Now get the actual diff lines for each file
    for file_diff in &mut file_diffs {
        let mut diff_lines = Vec::new();

        let mut diff_options = git2::DiffOptions::new();
        diff_options.context_lines(context_lines as u32);
        diff_options.pathspec(&file_diff.path);

        let file_diff_obj = repo.diff_tree_to_tree(
            parent_tree.as_ref(),
            Some(&commit_tree),
            Some(&mut diff_options)
        ).map_err(|e| format!("Failed to create file diff: {}", e))?;

        file_diff_obj.print(git2::DiffFormat::Patch, |_delta, _hunk, line| {
            let content = String::from_utf8_lossy(line.content()).to_string();
            let line_type = match line.origin() {
                '+' => "addition",
                '-' => "deletion",
                ' ' => "context",
                'F' | 'H' => "header",
                _ => "context",
            };

            let (old_line_num, new_line_num) = match line.origin() {
                '+' => (None, line.new_lineno()),
                '-' => (line.old_lineno(), None),
                ' ' => (line.old_lineno(), line.new_lineno()),
                _ => (None, None),
            };

            diff_lines.push(DiffLine {
                line_type: line_type.to_string(),
                content,
                old_line_num: old_line_num.map(|n| n as usize),
                new_line_num: new_line_num.map(|n| n as usize),
            });

            true
        }).map_err(|e| format!("Failed to print diff: {}", e))?;

        file_diff.lines = diff_lines;
    }

    Ok(file_diffs)
}

pub fn get_commit_files(repo_path: String, commit_hash: String) -> Result<Vec<FileChange>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let obj = repo.revparse_single(&commit_hash)
        .map_err(|e| format!("Failed to find commit: {}", e))?;

    let commit = obj.peel_to_commit()
        .map_err(|e| format!("Failed to get commit: {}", e))?;

    let commit_tree = commit.tree()
        .map_err(|e| format!("Failed to get commit tree: {}", e))?;

    let parent_tree = if commit.parent_count() > 0 {
        Some(commit.parent(0)
            .map_err(|e| format!("Failed to get parent: {}", e))?
            .tree()
            .map_err(|e| format!("Failed to get parent tree: {}", e))?)
    } else {
        None
    };

    let diff = repo.diff_tree_to_tree(
        parent_tree.as_ref(),
        Some(&commit_tree),
        None
    ).map_err(|e| format!("Failed to create diff: {}", e))?;

    let mut file_changes = Vec::new();

    diff.foreach(
        &mut |delta, _progress| {
            let status = match delta.status() {
                git2::Delta::Added => "added",
                git2::Delta::Deleted => "deleted",
                git2::Delta::Modified => "modified",
                git2::Delta::Renamed => "renamed",
                git2::Delta::Copied => "copied",
                _ => "unknown",
            };

            let path = delta.new_file().path()
                .and_then(|p| p.to_str())
                .unwrap_or("")
                .to_string();

            let old_path = if delta.status() == git2::Delta::Renamed {
                delta.old_file().path()
                    .and_then(|p| p.to_str())
                    .map(|s| s.to_string())
            } else {
                None
            };

            file_changes.push(FileChange {
                path,
                status: status.to_string(),
                old_path,
            });

            true
        },
        None,
        None,
        None,
    ).map_err(|e| format!("Failed to iterate diff: {}", e))?;

    Ok(file_changes)
}
