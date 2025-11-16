use std::process::Command;
use std::path::PathBuf;
use crate::models::ConflictFile;

pub fn get_conflict_files(repo_path: String) -> Result<Vec<ConflictFile>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    let mut conflicts = Vec::new();

    if index.has_conflicts() {
        let conflicts_iter = index.conflicts()
            .map_err(|e| format!("Failed to get conflicts: {}", e))?;

        for conflict in conflicts_iter {
            let conflict = conflict.map_err(|e| format!("Failed to read conflict: {}", e))?;

            // Get the path from the conflict (prefer 'ours' or 'theirs', whichever is available)
            let path = if let Some(our) = conflict.our {
                String::from_utf8_lossy(&our.path).to_string()
            } else if let Some(their) = conflict.their {
                String::from_utf8_lossy(&their.path).to_string()
            } else if let Some(ancestor) = conflict.ancestor {
                String::from_utf8_lossy(&ancestor.path).to_string()
            } else {
                continue; // Skip if we can't determine the path
            };

            conflicts.push(ConflictFile {
                path,
                status: "conflicted".to_string(),
            });
        }
    }

    Ok(conflicts)
}

pub fn get_conflict_count(repo_path: String) -> Result<usize, String> {
    let conflicts = get_conflict_files(repo_path)?;
    Ok(conflicts.len())
}

pub fn open_merge_tool(repo_path: String, file_path: String, tool: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let full_path = PathBuf::from(&repo_path).join(&file_path);

    if !full_path.exists() {
        return Err(format!("File does not exist: {}", file_path));
    }

    let full_path_str = full_path.to_str()
        .ok_or_else(|| "Invalid file path".to_string())?;

    match tool.as_str() {
        "vscode" | "code" => {
            // Open in VSCode and jump to first line with conflict marker
            use std::process::Stdio;

            let mut cmd = Command::new("code");

            // Detach from parent process
            cmd.stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null());

            // Try to find the first conflict marker and jump to it
            if let Ok(content) = std::fs::read_to_string(&full_path) {
                if let Some(line_num) = content.lines().position(|line| line.contains("<<<<<<<")) {
                    // Use --goto flag with file:line format
                    cmd.arg("--goto")
                        .arg(format!("{}:{}", full_path_str, line_num + 1));
                } else {
                    cmd.arg(full_path_str);
                }
            } else {
                cmd.arg(full_path_str);
            }

            cmd.spawn()
                .map_err(|e| format!("Failed to open VSCode: {}. Make sure 'code' command is available in PATH.", e))?;
        }
        "kdiff3" => {
            // For kdiff3, we need to extract the conflict stages from the index
            let index = repo.index()
                .map_err(|e| format!("Failed to get index: {}", e))?;

            // Get the conflict entry
            let conflict = index.conflicts()
                .map_err(|e| format!("Failed to get conflicts: {}", e))?
                .find_map(|c| {
                    if let Ok(conflict_entry) = c {
                        let path = if let Some(our) = &conflict_entry.our {
                            String::from_utf8_lossy(&our.path).to_string()
                        } else if let Some(their) = &conflict_entry.their {
                            String::from_utf8_lossy(&their.path).to_string()
                        } else {
                            return None;
                        };

                        if path == file_path {
                            Some(conflict_entry)
                        } else {
                            None
                        }
                    } else {
                        None
                    }
                })
                .ok_or_else(|| format!("Conflict not found for file: {}", file_path))?;

            // Create temporary files for base, local (ours), and remote (theirs)
            let temp_dir = std::env::temp_dir();

            // Write the three versions to temp files
            let base_path = if let Some(ancestor) = conflict.ancestor {
                let blob = repo.find_blob(ancestor.id)
                    .map_err(|e| format!("Failed to find ancestor blob: {}", e))?;
                let temp_path = temp_dir.join(format!("{}.base", file_path.replace('/', "_")));
                std::fs::write(&temp_path, blob.content())
                    .map_err(|e| format!("Failed to write base file: {}", e))?;
                Some(temp_path)
            } else {
                None
            };

            let local_path = if let Some(our) = conflict.our {
                let blob = repo.find_blob(our.id)
                    .map_err(|e| format!("Failed to find our blob: {}", e))?;
                let temp_path = temp_dir.join(format!("{}.local", file_path.replace('/', "_")));
                std::fs::write(&temp_path, blob.content())
                    .map_err(|e| format!("Failed to write local file: {}", e))?;
                temp_path
            } else {
                return Err("Missing 'our' version in conflict".to_string());
            };

            let remote_path = if let Some(their) = conflict.their {
                let blob = repo.find_blob(their.id)
                    .map_err(|e| format!("Failed to find their blob: {}", e))?;
                let temp_path = temp_dir.join(format!("{}.remote", file_path.replace('/', "_")));
                std::fs::write(&temp_path, blob.content())
                    .map_err(|e| format!("Failed to write remote file: {}", e))?;
                temp_path
            } else {
                return Err("Missing 'their' version in conflict".to_string());
            };

            // Run kdiff3 with base, local, remote, and output
            let mut cmd = Command::new("kdiff3");

            if let Some(base) = base_path {
                cmd.arg(base.to_str().unwrap());
            }
            cmd.arg(local_path.to_str().unwrap())
                .arg(remote_path.to_str().unwrap())
                .arg("-o")
                .arg(full_path_str)
                .arg("--auto")  // Auto-save when no conflicts
                .arg("--L1").arg("Local")
                .arg("--L2").arg("Remote")
                .arg("--L3").arg("Merged");

            cmd.spawn()
                .map_err(|e| format!("Failed to open kdiff3: {}. Make sure kdiff3 is installed.", e))?;
        }
        "meld" => {
            // Meld can handle the conflicted file directly
            Command::new("meld")
                .arg(full_path_str)
                .spawn()
                .map_err(|e| format!("Failed to open meld: {}. Make sure meld is installed.", e))?;
        }
        _ => {
            return Err(format!("Unsupported merge tool: {}", tool));
        }
    }

    Ok(format!("Opened {} with {}", file_path, tool))
}
