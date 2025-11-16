pub fn stage_file(repo_path: String, file_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    // Check if the file is deleted in the working tree
    let path_obj = std::path::Path::new(&file_path);
    let full_path = std::path::Path::new(&repo_path).join(path_obj);

    if !full_path.exists() {
        // File is deleted, remove it from index
        index.remove_path(std::path::Path::new(&file_path))
            .map_err(|e| format!("Failed to remove file from index: {}", e))?;
    } else {
        // File exists, add it to index
        index.add_path(std::path::Path::new(&file_path))
            .map_err(|e| format!("Failed to add file to index: {}", e))?;
    }

    index.write()
        .map_err(|e| format!("Failed to write index: {}", e))?;

    Ok(format!("Successfully staged {}", file_path))
}

pub fn unstage_file(repo_path: String, file_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get HEAD commit
    let head_commit = repo.head()
        .ok()
        .and_then(|head| head.target())
        .and_then(|oid| repo.find_commit(oid).ok());

    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    if let Some(commit) = head_commit {
        let tree = commit.tree()
            .map_err(|e| format!("Failed to get tree: {}", e))?;

        // Try to get the file from HEAD tree
        let tree_entry = tree.get_path(std::path::Path::new(&file_path)).ok();

        if let Some(entry) = tree_entry {
            // File exists in HEAD, reset it to HEAD version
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
                flags: 0,
                flags_extended: 0,
                path: file_path.as_bytes().to_vec(),
            })
            .map_err(|e| format!("Failed to reset file in index: {}", e))?;
        } else {
            // File doesn't exist in HEAD (was newly added), remove from index
            index.remove_path(std::path::Path::new(&file_path))
                .map_err(|e| format!("Failed to remove file from index: {}", e))?;
        }
    } else {
        // No HEAD commit (initial commit scenario), just remove from index
        index.remove_path(std::path::Path::new(&file_path))
            .map_err(|e| format!("Failed to remove file from index: {}", e))?;
    }

    index.write()
        .map_err(|e| format!("Failed to write index: {}", e))?;

    Ok(format!("Successfully unstaged {}", file_path))
}

pub fn stage_all_files(repo_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    // Add all changes to the index
    index.add_all(["*"].iter(), git2::IndexAddOption::DEFAULT, None)
        .map_err(|e| format!("Failed to add files: {}", e))?;

    index.write()
        .map_err(|e| format!("Failed to write index: {}", e))?;

    Ok("Successfully staged all files".to_string())
}

pub fn unstage_all_files(repo_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get HEAD commit
    let head_commit = repo.head()
        .ok()
        .and_then(|head| head.target())
        .and_then(|oid| repo.find_commit(oid).ok());

    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    if let Some(commit) = head_commit {
        // Reset index to HEAD
        let tree = commit.tree()
            .map_err(|e| format!("Failed to get tree: {}", e))?;

        index.read_tree(&tree)
            .map_err(|e| format!("Failed to read tree: {}", e))?;
    } else {
        // No HEAD commit (initial commit scenario), clear the index
        index.clear()
            .map_err(|e| format!("Failed to clear index: {}", e))?;
    }

    index.write()
        .map_err(|e| format!("Failed to write index: {}", e))?;

    Ok("Successfully unstaged all files".to_string())
}
