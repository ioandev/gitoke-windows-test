use crate::models::{FileChange, FileDiff, DiffLine};

pub fn get_changed_files_count(repo_path: String) -> Result<usize, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(true);
    opts.exclude_submodules(true);

    let statuses = repo.statuses(Some(&mut opts))
        .map_err(|e| format!("Failed to get status: {}", e))?;

    // Count files that have changes (modified, added, deleted, renamed)
    // but exclude files that are in conflict state or merge tool backup files
    let count = statuses.iter().filter(|entry| {
        let status = entry.status();
        // Skip if file is in conflict state
        if status.is_conflicted() {
            return false;
        }

        // Skip merge tool backup files (.orig, .bak, etc.)
        if let Some(path) = entry.path() {
            if path.ends_with(".orig") || path.ends_with(".bak") ||
               path.ends_with("_BACKUP_") || path.ends_with("_BASE_") ||
               path.ends_with("_LOCAL_") || path.ends_with("_REMOTE_") {
                return false;
            }
        }

        // Ignore unmodified and ignored files
        !status.is_ignored() && (
            status.is_wt_modified() ||
            status.is_wt_new() ||
            status.is_wt_deleted() ||
            status.is_wt_renamed() ||
            status.is_index_modified() ||
            status.is_index_new() ||
            status.is_index_deleted() ||
            status.is_index_renamed()
        )
    }).count();

    Ok(count)
}

pub fn get_working_directory_changes(repo_path: String) -> Result<Vec<FileChange>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(true);
    opts.exclude_submodules(true);

    let statuses = repo.statuses(Some(&mut opts))
        .map_err(|e| format!("Failed to get status: {}", e))?;

    let mut changes = Vec::new();

    for entry in statuses.iter() {
        let status = entry.status();

        // Skip ignored and unmodified files
        if status.is_ignored() {
            continue;
        }

        let path = entry.path()
            .ok_or_else(|| "Invalid path".to_string())?
            .to_string();

        let file_status = if status.is_wt_new() || status.is_index_new() {
            "added"
        } else if status.is_wt_deleted() || status.is_index_deleted() {
            "deleted"
        } else if status.is_wt_modified() || status.is_index_modified() {
            "modified"
        } else if status.is_wt_renamed() || status.is_index_renamed() {
            "renamed"
        } else {
            continue; // Skip other statuses
        };

        changes.push(FileChange {
            path,
            status: file_status.to_string(),
            old_path: None,
        });
    }

    Ok(changes)
}

pub fn get_working_directory_diff(repo_path: String, file_path: String) -> Result<Vec<FileDiff>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get HEAD tree
    let head_tree = repo.head()
        .ok()
        .and_then(|head| head.target())
        .and_then(|oid| repo.find_commit(oid).ok())
        .and_then(|commit| commit.tree().ok());

    // Get diff options
    let mut opts = git2::DiffOptions::new();
    opts.pathspec(&file_path);
    opts.context_lines(3);

    // Create diff between HEAD and working directory
    let diff = repo.diff_tree_to_workdir_with_index(
        head_tree.as_ref(),
        Some(&mut opts)
    ).map_err(|e| format!("Failed to create diff: {}", e))?;

    let mut file_diffs = Vec::new();

    // Get file metadata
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

    // Get the diff lines
    for file_diff in &mut file_diffs {
        let mut diff_lines = Vec::new();

        let mut diff_options = git2::DiffOptions::new();
        diff_options.context_lines(3);
        diff_options.pathspec(&file_diff.path);

        let file_diff_obj = repo.diff_tree_to_workdir_with_index(
            head_tree.as_ref(),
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

pub fn get_unstaged_diff(repo_path: String, file_path: String) -> Result<Vec<FileDiff>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Check if file is untracked (not in index)
    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    let is_untracked = index.get_path(std::path::Path::new(&file_path), 0).is_none();

    // If file is untracked, read it directly and show as all additions
    if is_untracked {
        let full_path = std::path::Path::new(&repo_path).join(&file_path);
        if full_path.exists() && full_path.is_file() {
            let content = std::fs::read_to_string(&full_path)
                .map_err(|e| format!("Failed to read untracked file: {}", e))?;

            let mut diff_lines = Vec::new();
            for (i, line) in content.lines().enumerate() {
                diff_lines.push(DiffLine {
                    line_type: "addition".to_string(),
                    content: format!("{}\n", line),
                    old_line_num: None,
                    new_line_num: Some(i + 1),
                });
            }

            // Handle case where file doesn't end with newline
            if !content.is_empty() && !content.ends_with('\n') {
                // Content already added without trailing newline marker
            }

            return Ok(vec![FileDiff {
                path: file_path,
                old_path: None,
                status: "added".to_string(),
                lines: diff_lines,
            }]);
        }
    }

    // Get diff options
    let mut opts = git2::DiffOptions::new();
    opts.pathspec(&file_path);
    opts.context_lines(3);

    // Create diff between index (staged) and working directory
    let diff = repo.diff_index_to_workdir(
        Some(&index),
        Some(&mut opts)
    ).map_err(|e| format!("Failed to create diff: {}", e))?;

    let mut file_diffs = Vec::new();

    // Get file metadata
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

    // Get the diff lines
    for file_diff in &mut file_diffs {
        let mut diff_lines = Vec::new();

        let mut diff_options = git2::DiffOptions::new();
        diff_options.context_lines(3);
        diff_options.pathspec(&file_diff.path);

        let index = repo.index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        let file_diff_obj = repo.diff_index_to_workdir(
            Some(&index),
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

pub fn get_staged_diff(repo_path: String, file_path: String) -> Result<Vec<FileDiff>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get HEAD tree
    let head_tree = repo.head()
        .ok()
        .and_then(|head| head.target())
        .and_then(|oid| repo.find_commit(oid).ok())
        .and_then(|commit| commit.tree().ok());

    // Get the index
    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    // Get diff options
    let mut opts = git2::DiffOptions::new();
    opts.pathspec(&file_path);
    opts.context_lines(3);

    // Create diff between HEAD and index (staged)
    let diff = repo.diff_tree_to_index(
        head_tree.as_ref(),
        Some(&index),
        Some(&mut opts)
    ).map_err(|e| format!("Failed to create diff: {}", e))?;

    let mut file_diffs = Vec::new();

    // Get file metadata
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

    // Get the diff lines
    for file_diff in &mut file_diffs {
        let mut diff_lines = Vec::new();

        let mut diff_options = git2::DiffOptions::new();
        diff_options.context_lines(3);
        diff_options.pathspec(&file_diff.path);

        let index = repo.index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        let file_diff_obj = repo.diff_tree_to_index(
            head_tree.as_ref(),
            Some(&index),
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
