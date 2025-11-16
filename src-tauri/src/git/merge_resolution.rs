use std::path::PathBuf;
use std::fs;

pub fn mark_conflict_resolved(repo_path: String, file_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    // Check if file still has conflict markers
    let full_path = PathBuf::from(&repo_path).join(&file_path);
    let content = fs::read_to_string(&full_path)
        .map_err(|e| format!("Failed to read file: {}", e))?;

    if content.contains("<<<<<<<") || content.contains("=======") || content.contains(">>>>>>>") {
        return Err("File still contains conflict markers. Please resolve all conflicts before marking as resolved.".to_string());
    }

    // Add the file to staging area to mark it as resolved
    let file_path_obj = std::path::Path::new(&file_path);
    index.add_path(file_path_obj)
        .map_err(|e| format!("Failed to add file to index: {}", e))?;

    index.write()
        .map_err(|e| format!("Failed to write index: {}", e))?;

    // Clean up .orig backup file if it exists
    let orig_path = full_path.with_extension("orig");
    if orig_path.exists() {
        if let Err(e) = fs::remove_file(&orig_path) {
            eprintln!("Warning: Failed to remove .orig file: {}", e);
        }
    }
    // Also check for file.ext.orig pattern
    let orig_path_append = PathBuf::from(format!("{}.orig", full_path.display()));
    if orig_path_append.exists() {
        if let Err(e) = fs::remove_file(&orig_path_append) {
            eprintln!("Warning: Failed to remove .orig file: {}", e);
        }
    }

    Ok(format!("Marked {} as resolved", file_path))
}

pub fn is_merging(repo_path: String) -> Result<bool, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Check if MERGE_HEAD exists, which indicates an in-progress merge
    Ok(repo.state() == git2::RepositoryState::Merge)
}

pub fn get_merge_message(repo_path: String) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Read the MERGE_MSG file
    let merge_msg_path = repo.path().join("MERGE_MSG");
    if merge_msg_path.exists() {
        std::fs::read_to_string(&merge_msg_path)
            .map_err(|e| format!("Failed to read MERGE_MSG: {}", e))
    } else {
        Err("No MERGE_MSG file found".to_string())
    }
}
