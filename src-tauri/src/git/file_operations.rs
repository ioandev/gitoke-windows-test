use std::path::PathBuf;
use std::fs::OpenOptions;
use std::io::Write;

pub fn revert_file_changes(repo_path: String, file_path: String, is_staged: bool) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let file_path_obj = std::path::Path::new(&file_path);

    if is_staged {
        // Reverting staged changes
        let head = repo.head()
            .map_err(|e| format!("Failed to get HEAD: {}", e))?;
        let head_commit = head.peel_to_commit()
            .map_err(|e| format!("Failed to get HEAD commit: {}", e))?;
        let head_tree = head_commit.tree()
            .map_err(|e| format!("Failed to get HEAD tree: {}", e))?;

        let mut index = repo.index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        // Check if file exists in HEAD
        let file_in_head = head_tree.get_path(file_path_obj).is_ok();

        // Check if there are unstaged changes (working directory differs from index)
        let has_unstaged_changes = {
            let diff = repo.diff_index_to_workdir(Some(&index), None)
                .map_err(|e| format!("Failed to get diff: {}", e))?;

            let mut found_unstaged = false;
            diff.foreach(
                &mut |delta, _progress| {
                    if delta.new_file().path() == Some(file_path_obj) ||
                       delta.old_file().path() == Some(file_path_obj) {
                        found_unstaged = true;
                    }
                    true
                },
                None, None, None
            ).ok();
            found_unstaged
        };

        if file_in_head {
            // File exists in HEAD - restore index entry from HEAD
            let entry = head_tree.get_path(file_path_obj)
                .map_err(|e| format!("Failed to get file from HEAD tree: {}", e))?;

            index.add(&git2::IndexEntry {
                ctime: git2::IndexTime::new(0, 0),
                mtime: git2::IndexTime::new(0, 0),
                dev: 0,
                ino: 0,
                mode: entry.filemode() as u32,
                uid: 0,
                gid: 0,
                file_size: 0,
                id: entry.id(),
                flags: file_path.len() as u16 & 0xfff,
                flags_extended: 0,
                path: file_path.as_bytes().to_vec(),
            }).map_err(|e| format!("Failed to add file to index: {}", e))?;

            index.write()
                .map_err(|e| format!("Failed to write index: {}", e))?;

            // If there are NO unstaged changes, also revert working directory to HEAD
            if !has_unstaged_changes {
                let mut checkout_builder = git2::build::CheckoutBuilder::new();
                checkout_builder.path(&file_path);
                checkout_builder.force();

                repo.checkout_tree(head_tree.as_object(), Some(&mut checkout_builder))
                    .map_err(|e| format!("Failed to checkout file: {}", e))?;

                Ok(format!("Successfully reverted {} to HEAD", file_path))
            } else {
                Ok(format!("Successfully unstaged {}", file_path))
            }
        } else {
            // File doesn't exist in HEAD - remove from index
            index.remove_path(file_path_obj)
                .map_err(|e| format!("Failed to remove file from index: {}", e))?;

            index.write()
                .map_err(|e| format!("Failed to write index: {}", e))?;

            // If there are NO unstaged changes, also delete from working directory
            if !has_unstaged_changes {
                let full_path = PathBuf::from(&repo_path).join(&file_path);
                if full_path.exists() {
                    std::fs::remove_file(&full_path)
                        .map_err(|e| format!("Failed to delete file: {}", e))?;
                }
                Ok(format!("Successfully deleted new file {}", file_path))
            } else {
                Ok(format!("Successfully unstaged new file {}", file_path))
            }
        }
    } else {
        // Reverting unstaged changes - restore working directory to staged/index version
        let index = repo.index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        // Check if file exists in index
        let file_in_index = index.get_path(file_path_obj, 0).is_some();

        if file_in_index {
            // File exists in index - checkout from index
            let mut checkout_builder = git2::build::CheckoutBuilder::new();
            checkout_builder.path(&file_path);
            checkout_builder.force();

            // Checkout from index (not HEAD) - this restores to staged version
            repo.checkout_index(Some(&mut repo.index().unwrap()), Some(&mut checkout_builder))
                .map_err(|e| format!("Failed to checkout file from index: {}", e))?;

            Ok(format!("Successfully reverted unstaged changes to {}", file_path))
        } else {
            // File not in index - it's a new untracked file, delete it
            let full_path = PathBuf::from(&repo_path).join(&file_path);
            if full_path.exists() {
                std::fs::remove_file(&full_path)
                    .map_err(|e| format!("Failed to delete file: {}", e))?;
            }

            Ok(format!("Successfully deleted untracked file {}", file_path))
        }
    }
}

pub fn revert_files_batch(repo_path: String, file_paths: Vec<String>, is_staged: bool) -> Result<String, String> {
    let mut success_count = 0;
    let mut error_count = 0;
    let mut last_error = String::new();

    for file_path in &file_paths {
        match revert_file_changes(repo_path.clone(), file_path.clone(), is_staged) {
            Ok(_) => success_count += 1,
            Err(e) => {
                error_count += 1;
                last_error = e;
            }
        }
    }

    if error_count == 0 {
        Ok(format!("Successfully reverted {} file{}", success_count, if success_count == 1 { "" } else { "s" }))
    } else if success_count == 0 {
        Err(format!("Failed to revert all files. Last error: {}", last_error))
    } else {
        Ok(format!("Reverted {} file{}, {} failed. Last error: {}",
            success_count,
            if success_count == 1 { "" } else { "s" },
            error_count,
            last_error
        ))
    }
}

pub fn add_to_gitignore(repo_path: String, file_path: String) -> Result<String, String> {
    let repo_path_buf = PathBuf::from(&repo_path);
    let gitignore_path = repo_path_buf.join(".gitignore");

    // Read existing .gitignore to check if pattern already exists
    let existing_content = std::fs::read_to_string(&gitignore_path).unwrap_or_default();

    // Normalize the file path (remove leading ./ if present)
    let normalized_path = file_path.trim_start_matches("./");

    // Check if this exact pattern already exists
    if existing_content.lines().any(|line| line.trim() == normalized_path) {
        return Ok(format!("{} is already in .gitignore", normalized_path));
    }

    // Append to .gitignore
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&gitignore_path)
        .map_err(|e| format!("Failed to open .gitignore: {}", e))?;

    // Add newline before entry if file doesn't end with one
    let prefix = if existing_content.is_empty() || existing_content.ends_with('\n') {
        ""
    } else {
        "\n"
    };

    writeln!(file, "{}{}", prefix, normalized_path)
        .map_err(|e| format!("Failed to write to .gitignore: {}", e))?;

    Ok(format!("Added {} to .gitignore", normalized_path))
}

pub fn add_to_gitignore_batch(repo_path: String, file_paths: Vec<String>) -> Result<String, String> {
    let repo_path_buf = PathBuf::from(&repo_path);
    let gitignore_path = repo_path_buf.join(".gitignore");

    // Read existing .gitignore
    let existing_content = std::fs::read_to_string(&gitignore_path).unwrap_or_default();
    let existing_lines: Vec<&str> = existing_content.lines().map(|l| l.trim()).collect();

    let mut added_count = 0;
    let mut skipped_count = 0;
    let mut lines_to_add = Vec::new();

    for file_path in &file_paths {
        // Normalize the file path (remove leading ./ if present)
        let normalized_path = file_path.trim_start_matches("./");

        // Check if this exact pattern already exists
        if existing_lines.contains(&normalized_path) {
            skipped_count += 1;
        } else {
            lines_to_add.push(normalized_path.to_string());
            added_count += 1;
        }
    }

    if added_count > 0 {
        // Append to .gitignore
        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&gitignore_path)
            .map_err(|e| format!("Failed to open .gitignore: {}", e))?;

        // Add newline before entries if file doesn't end with one
        if !existing_content.is_empty() && !existing_content.ends_with('\n') {
            writeln!(file).map_err(|e| format!("Failed to write to .gitignore: {}", e))?;
        }

        for line in lines_to_add {
            writeln!(file, "{}", line)
                .map_err(|e| format!("Failed to write to .gitignore: {}", e))?;
        }
    }

    if added_count == 0 {
        Ok(format!("All {} file{} already in .gitignore", file_paths.len(), if file_paths.len() == 1 { " is" } else { "s are" }))
    } else if skipped_count == 0 {
        Ok(format!("Added {} file{} to .gitignore", added_count, if added_count == 1 { "" } else { "s" }))
    } else {
        Ok(format!("Added {} file{} to .gitignore ({} already present)", added_count, if added_count == 1 { "" } else { "s" }, skipped_count))
    }
}
