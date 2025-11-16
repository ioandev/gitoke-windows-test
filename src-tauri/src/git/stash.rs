use git2::{Repository, StashApplyOptions, StashFlags, Signature, DiffOptions};
use serde::{Deserialize, Serialize};
use crate::models::{FileChange, FileDiff, DiffLine};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GitStash {
    pub index: usize,
    pub message: String,
    pub oid: String,
    pub timestamp: i64,
}

/// List all stashes in the repository
pub fn list_stashes(repo_path: String) -> Result<Vec<GitStash>, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut stashes = Vec::new();

    // Collect stash data first
    let mut stash_data: Vec<(usize, String, git2::Oid)> = Vec::new();

    repo.stash_foreach(|index, message, oid| {
        stash_data.push((index, message.to_string(), *oid));
        true // Continue iteration
    })
    .map_err(|e| format!("Failed to iterate stashes: {}", e))?;

    // Then extract timestamp from commits
    for (index, message, oid) in stash_data {
        if let Ok(commit) = repo.find_commit(oid) {
            stashes.push(GitStash {
                index,
                message,
                oid: oid.to_string(),
                timestamp: commit.time().seconds(),
            });
        }
    }

    Ok(stashes)
}

/// Create a new stash
///
/// # Arguments
/// * `repo_path` - Path to the repository
/// * `message` - Optional stash message
/// * `staged_only` - If true, only stash staged files (keep_index flag)
/// * `pathspec` - Optional list of specific files to stash
pub fn create_stash(
    repo_path: String,
    message: Option<String>,
    staged_only: bool,
    pathspec: Option<Vec<String>>,
) -> Result<String, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let signature = repo
        .signature()
        .or_else(|_| {
            Signature::now("Gitoke User", "gitoke@local")
        })
        .map_err(|e| format!("Failed to get signature: {}", e))?;

    let mut flags = StashFlags::DEFAULT;

    if staged_only {
        flags |= StashFlags::KEEP_INDEX;
    }

    // Handle pathspec for single-file stash
    let stash_message = if let Some(paths) = pathspec.as_ref() {
        if !paths.is_empty() {
            // For single file stash, we need to use a different approach
            // since git2 doesn't directly support pathspec in stash_save2
            return create_pathspec_stash(repo, signature, message, paths.clone());
        }
        message.as_deref().unwrap_or("WIP on branch")
    } else {
        message.as_deref().unwrap_or("WIP on branch")
    };

    let _oid = repo
        .stash_save2(&signature, Some(stash_message), Some(flags))
        .map_err(|e| format!("Failed to create stash: {}", e))?;

    Ok(format!("Successfully created stash: {}", stash_message))
}

/// Create a stash for specific files using pathspec
fn create_pathspec_stash(
    mut repo: Repository,
    signature: Signature,
    message: Option<String>,
    paths: Vec<String>,
) -> Result<String, String> {
    use std::path::Path;

    // For pathspec stash, we need to:
    // 1. Save current index state
    // 2. Reset index to only include specified files
    // 3. Create stash
    // 4. Restore original index

    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    // Store original index state
    let original_index_tree = index.write_tree()
        .map_err(|e| format!("Failed to write tree: {}", e))?;

    // Create a new index with only the specified files
    {
        let head = repo.head()
            .map_err(|e| format!("Failed to get HEAD: {}", e))?;
        let head_commit = head.peel_to_commit()
            .map_err(|e| format!("Failed to get HEAD commit: {}", e))?;
        let head_tree = head_commit.tree()
            .map_err(|e| format!("Failed to get HEAD tree: {}", e))?;

        // Reset index to HEAD
        index.read_tree(&head_tree)
            .map_err(|e| format!("Failed to read tree: {}", e))?;
    } // head_tree is dropped here

    // Add only specified paths to index
    for path in &paths {
        index.add_path(Path::new(path))
            .map_err(|e| format!("Failed to add path to index: {}", e))?;
    }

    index.write()
        .map_err(|e| format!("Failed to write index: {}", e))?;

    // Create stash message
    let stash_message = message.unwrap_or_else(|| {
        if paths.len() == 1 {
            format!("WIP: {}", paths[0])
        } else {
            format!("WIP: {} files", paths.len())
        }
    });

    // Create the stash
    let _oid = repo.stash_save2(&signature, Some(&stash_message), Some(StashFlags::DEFAULT))
        .map_err(|e| {
            // Try to restore original index on error
            let _ = index.read_tree(&repo.find_tree(original_index_tree).ok().as_ref().unwrap());
            let _ = index.write();
            format!("Failed to create stash: {}", e)
        })?;

    // Restore original index
    if let Ok(original_tree) = repo.find_tree(original_index_tree) {
        let _ = index.read_tree(&original_tree);
        let _ = index.write();
    }

    Ok(format!("Successfully created stash: {}", stash_message))
}

/// Apply a stash by index
pub fn apply_stash(repo_path: String, index: usize) -> Result<String, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut apply_opts = StashApplyOptions::new();

    repo.stash_apply(index, Some(&mut apply_opts))
        .map_err(|e| {
            // Check if error is due to conflicts
            if e.message().contains("conflict") || e.code() == git2::ErrorCode::Conflict {
                return "CONFLICT: Stash application resulted in conflicts".to_string();
            }
            format!("Failed to apply stash: {}", e)
        })?;

    Ok(format!("Successfully applied stash {}", index))
}

/// Pop a stash (apply and remove)
pub fn pop_stash(repo_path: String, index: usize) -> Result<String, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut apply_opts = StashApplyOptions::new();

    repo.stash_pop(index, Some(&mut apply_opts))
        .map_err(|e| {
            // Check if error is due to conflicts
            if e.message().contains("conflict") || e.code() == git2::ErrorCode::Conflict {
                return "CONFLICT: Stash application resulted in conflicts".to_string();
            }
            format!("Failed to pop stash: {}", e)
        })?;

    Ok(format!("Successfully popped stash {}", index))
}

/// Drop (delete) a stash
pub fn drop_stash(repo_path: String, index: usize) -> Result<String, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    repo.stash_drop(index)
        .map_err(|e| format!("Failed to drop stash: {}", e))?;

    Ok(format!("Successfully dropped stash {}", index))
}

/// Get the diff for a specific stash
pub fn get_stash_diff(repo_path: String, index: usize) -> Result<Vec<String>, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut files = Vec::new();

    // Collect stash OID first
    let mut target_oid: Option<git2::Oid> = None;
    repo.stash_foreach(|idx, _message, oid| {
        if idx == index {
            target_oid = Some(*oid);
            false // Stop iteration once we found our stash
        } else {
            true // Continue iteration
        }
    })
    .map_err(|e| format!("Failed to get stash diff: {}", e))?;

    // Then get the diff
    if let Some(oid) = target_oid {
        if let Ok(stash_commit) = repo.find_commit(oid) {
            // Get the tree of the stash
            if let Ok(stash_tree) = stash_commit.tree() {
                // Get parent (the commit before stash was created)
                if stash_commit.parent_count() > 0 {
                    if let Ok(parent) = stash_commit.parent(0) {
                        if let Ok(parent_tree) = parent.tree() {
                            // Create diff between parent and stash
                            if let Ok(diff) = repo.diff_tree_to_tree(Some(&parent_tree), Some(&stash_tree), None) {
                                // Collect file paths
                                let _ = diff.foreach(
                                    &mut |delta, _progress| {
                                        if let Some(path) = delta.new_file().path() {
                                            files.push(path.to_string_lossy().to_string());
                                        }
                                        true
                                    },
                                    None,
                                    None,
                                    None,
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(files)
}

/// Get the full diff with content for a specific stash
pub fn get_stash_full_diff(repo_path: String, index: usize, context_lines: usize) -> Result<Vec<FileDiff>, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get the stash commit OID
    let mut target_oid: Option<git2::Oid> = None;
    repo.stash_foreach(|idx, _message, oid| {
        if idx == index {
            target_oid = Some(*oid);
            false
        } else {
            true
        }
    })
    .map_err(|e| format!("Failed to find stash: {}", e))?;

    let stash_oid = target_oid.ok_or_else(|| format!("Stash {} not found", index))?;

    let stash_commit = repo.find_commit(stash_oid)
        .map_err(|e| format!("Failed to find stash commit: {}", e))?;

    let stash_tree = stash_commit.tree()
        .map_err(|e| format!("Failed to get stash tree: {}", e))?;

    // Get parent tree
    let parent_tree = if stash_commit.parent_count() > 0 {
        Some(stash_commit.parent(0)
            .map_err(|e| format!("Failed to get parent: {}", e))?
            .tree()
            .map_err(|e| format!("Failed to get parent tree: {}", e))?)
    } else {
        None
    };

    // Create diff
    let mut diff_options = DiffOptions::new();
    diff_options.context_lines(context_lines as u32);

    let diff = repo.diff_tree_to_tree(
        parent_tree.as_ref(),
        Some(&stash_tree),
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

        let mut diff_options = DiffOptions::new();
        diff_options.context_lines(context_lines as u32);
        diff_options.pathspec(&file_diff.path);

        let file_diff_obj = repo.diff_tree_to_tree(
            parent_tree.as_ref(),
            Some(&stash_tree),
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

/// Get the list of files changed in a stash
pub fn get_stash_files(repo_path: String, index: usize) -> Result<Vec<FileChange>, String> {
    let mut repo = Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get the stash commit OID
    let mut target_oid: Option<git2::Oid> = None;
    repo.stash_foreach(|idx, _message, oid| {
        if idx == index {
            target_oid = Some(*oid);
            false
        } else {
            true
        }
    })
    .map_err(|e| format!("Failed to find stash: {}", e))?;

    let stash_oid = target_oid.ok_or_else(|| format!("Stash {} not found", index))?;

    let stash_commit = repo.find_commit(stash_oid)
        .map_err(|e| format!("Failed to find stash commit: {}", e))?;

    let stash_tree = stash_commit.tree()
        .map_err(|e| format!("Failed to get stash tree: {}", e))?;

    let parent_tree = if stash_commit.parent_count() > 0 {
        Some(stash_commit.parent(0)
            .map_err(|e| format!("Failed to get parent: {}", e))?
            .tree()
            .map_err(|e| format!("Failed to get parent tree: {}", e))?)
    } else {
        None
    };

    let diff = repo.diff_tree_to_tree(
        parent_tree.as_ref(),
        Some(&stash_tree),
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
