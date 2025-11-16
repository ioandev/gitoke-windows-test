mod models;
mod state;
mod graph;
mod git;
mod watcher;
mod oauth;
mod secure_storage;
mod terminal;

use models::{GitCommit, FileChange, FileDiff, ConflictFile, GitHubAccount, RepositorySettings, PushInfo, BranchStatus};
use state::{load_state, save_state};
use watcher::{SharedFileWatcher, create_shared_watcher};
use oauth::{DeviceCodeResponse, OAuthToken, GitHubRepo};
use std::path::PathBuf;
use tauri::{Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
fn get_commits(repo_path: String, hash_length: usize) -> Result<Vec<GitCommit>, String> {
    git::get_commits(repo_path, hash_length)
}

#[tauri::command]
fn save_recent_repo(repo_path: String) -> Result<(), String> {
    let mut state = load_state();
    
    // Remove if already exists to avoid duplicates
    state.recent_repos.retain(|r| r != &repo_path);
    
    // Add to front
    state.recent_repos.insert(0, repo_path.clone());
    
    // Keep only last 10
    state.recent_repos.truncate(10);
    
    // Update last repo
    state.last_repo = Some(repo_path);
    
    save_state(&state);
    Ok(())
}

#[tauri::command]
fn get_recent_repos() -> Result<Vec<String>, String> {
    let state = load_state();
    Ok(state.recent_repos)
}

#[tauri::command]
fn get_last_repo() -> Result<Option<String>, String> {
    let state = load_state();
    Ok(state.last_repo)
}

#[tauri::command]
fn get_last_shell() -> Result<Option<String>, String> {
    let state = load_state();
    Ok(state.last_shell)
}

#[tauri::command]
fn save_last_shell(shell_command: String) -> Result<(), String> {
    let mut state = load_state();
    state.last_shell = Some(shell_command);
    save_state(&state);
    Ok(())
}

#[tauri::command]
fn get_auto_cd_on_repo_change() -> Result<bool, String> {
    let state = load_state();
    Ok(state.auto_cd_on_repo_change)
}

#[tauri::command]
fn set_auto_cd_on_repo_change(enabled: bool) -> Result<(), String> {
    let mut state = load_state();
    state.auto_cd_on_repo_change = enabled;
    save_state(&state);
    Ok(())
}

#[tauri::command]
fn get_head_commit(repo_path: String, hash_length: usize) -> Result<Option<String>, String> {
    git::get_head_commit(repo_path, hash_length)
}

#[tauri::command]
fn get_commit_diff(repo_path: String, commit_hash: String, context_lines: usize) -> Result<Vec<FileDiff>, String> {
    git::get_commit_diff(repo_path, commit_hash, context_lines)
}

#[tauri::command]
fn get_commit_files(repo_path: String, commit_hash: String) -> Result<Vec<FileChange>, String> {
    git::get_commit_files(repo_path, commit_hash)
}

#[tauri::command]
fn get_changed_files_count(repo_path: String) -> Result<usize, String> {
    git::get_changed_files_count(repo_path)
}

#[tauri::command]
fn start_file_watcher(
    repo_path: String,
    watcher: State<SharedFileWatcher>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let mut watcher = watcher.lock().map_err(|e| format!("Failed to lock watcher: {}", e))?;
    watcher.watch_repository(repo_path, app_handle)
        .map_err(|e| format!("Failed to start watcher: {}", e))
}

#[tauri::command]
fn stop_file_watcher(watcher: State<SharedFileWatcher>) -> Result<(), String> {
    let mut watcher = watcher.lock().map_err(|e| format!("Failed to lock watcher: {}", e))?;
    watcher.stop();
    Ok(())
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    
    Ok(())
}

#[tauri::command]
fn open_url(url: String, app: tauri::AppHandle) -> Result<(), String> {
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("Failed to open URL: {}", e))
}

#[tauri::command]
fn get_working_directory_changes(repo_path: String) -> Result<Vec<FileChange>, String> {
    git::get_working_directory_changes(repo_path)
}

#[tauri::command]
fn commit_changes(
    repo_path: String,
    message: String,
    description: String,
    allow_empty: Option<bool>,
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    let state = load_state();

    // Get author name and email from first GitHub account if one exists
    let (author_name, author_email) = if let Some(account) = state.github_accounts.first() {
        let name = account.name.clone()
            .or_else(|| Some(account.username.clone()));

        // Use noreply email if global anonymization is enabled, otherwise use primary email
        let email = if state.anonymize_commits {
            account.noreply_email.clone()
                .or(account.email.clone())
        } else {
            account.email.clone()
                .or(account.noreply_email.clone())
        };

        (name, email)
    } else {
        (None, None)
    };

    let result = git::commit_changes(repo_path.clone(), message, description, author_name, author_email, allow_empty)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn get_working_directory_diff(repo_path: String, file_path: String) -> Result<Vec<FileDiff>, String> {
    git::get_working_directory_diff(repo_path, file_path)
}

#[tauri::command]
fn get_unstaged_diff(repo_path: String, file_path: String) -> Result<Vec<FileDiff>, String> {
    git::get_unstaged_diff(repo_path, file_path)
}

#[tauri::command]
fn get_staged_diff(repo_path: String, file_path: String) -> Result<Vec<FileDiff>, String> {
    git::get_staged_diff(repo_path, file_path)
}

#[tauri::command]
fn get_push_info(repo_path: String) -> Result<PushInfo, String> {
    git::get_push_info(repo_path)
}

#[tauri::command]
async fn push_to_remote(
    repo_path: String,
    remote_name: String,
    branch_name: String,
    force: bool,
    set_upstream: bool,
) -> Result<String, String> {
    // Run the blocking git operation in a separate thread
    tokio::task::spawn_blocking(move || {
        git::push_to_remote(repo_path, remote_name, branch_name, force, set_upstream)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[tauri::command]
fn check_ssh_agent() -> Result<git::SshAgentStatus, String> {
    git::check_ssh_agent()
}

#[tauri::command]
fn revert_file_changes(repo_path: String, file_path: String, is_staged: bool, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::revert_file_changes(repo_path.clone(), file_path, is_staged)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn revert_files_batch(repo_path: String, file_paths: Vec<String>, is_staged: bool, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::revert_files_batch(repo_path.clone(), file_paths, is_staged)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn add_to_gitignore(repo_path: String, file_path: String) -> Result<String, String> {
    git::add_to_gitignore(repo_path, file_path)
}

#[tauri::command]
fn add_to_gitignore_batch(repo_path: String, file_paths: Vec<String>) -> Result<String, String> {
    git::add_to_gitignore_batch(repo_path, file_paths)
}

#[tauri::command]
fn reset_branch(repo_path: String, commit_hash: String, reset_mode: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::reset_branch(repo_path.clone(), commit_hash, reset_mode)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn validate_branch_name(repo_path: String, branch_name: String) -> Result<(), String> {
    git::validate_branch_name(repo_path, branch_name)
}

#[tauri::command]
fn create_branch(repo_path: String, branch_name: String, from_commit_hash: Option<String>) -> Result<String, String> {
    git::create_branch(repo_path, branch_name, from_commit_hash)
}

#[tauri::command]
fn get_current_branch(repo_path: String) -> Result<String, String> {
    git::get_current_branch(repo_path)
}

#[tauri::command]
fn merge_branch(
    repo_path: String,
    branch_name: String,
    squash: bool,
    auto_commit: bool,
    fast_forward: Option<bool>,
    allow_unrelated_histories: Option<bool>,
    custom_message: Option<String>,
) -> Result<String, String> {
    git::merge_branch(repo_path, branch_name, squash, auto_commit, fast_forward, allow_unrelated_histories, custom_message)
}

#[tauri::command]
fn checkout_branch(repo_path: String, branch_name: String) -> Result<String, String> {
    git::checkout_branch(repo_path, branch_name)
}

#[tauri::command]
fn checkout_commit(repo_path: String, commit_hash: String) -> Result<String, String> {
    git::checkout_commit(repo_path, commit_hash)
}

#[tauri::command]
fn revert_commit(repo_path: String, commit_hash: String, auto_commit: bool) -> Result<String, String> {
    git::revert_commit(repo_path, commit_hash, auto_commit)
}

#[tauri::command]
fn cherry_pick_commit(repo_path: String, commit_hash: String, auto_commit: bool) -> Result<String, String> {
    git::cherry_pick_commit(repo_path, commit_hash, auto_commit)
}

#[tauri::command]
fn list_stashes(repo_path: String) -> Result<Vec<git::GitStash>, String> {
    git::list_stashes(repo_path)
}

#[tauri::command]
fn create_stash(
    repo_path: String,
    message: Option<String>,
    staged_only: bool,
    pathspec: Option<Vec<String>>,
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    let result = git::create_stash(repo_path.clone(), message, staged_only, pathspec);

    // Emit file changes event after stash creation
    if result.is_ok() {
        if let Ok(count) = git::get_changed_files_count(repo_path) {
            let _ = app_handle.emit("file-changes-count", count);
        }
    }

    result
}

#[tauri::command]
fn apply_stash(repo_path: String, index: usize, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::apply_stash(repo_path.clone(), index);

    // Check if result indicates conflict
    if let Ok(ref msg) = result {
        if msg.starts_with("CONFLICT:") {
            // Emit conflict count
            if let Ok(count) = git::get_conflict_count(repo_path.clone()) {
                let _ = app_handle.emit("conflict-count", count);
            }
        }
    }

    // Emit file changes event after stash application
    if result.is_ok() {
        if let Ok(count) = git::get_changed_files_count(repo_path) {
            let _ = app_handle.emit("file-changes-count", count);
        }
    }

    result
}

#[tauri::command]
fn pop_stash(repo_path: String, index: usize, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::pop_stash(repo_path.clone(), index);

    // Check if result indicates conflict
    if let Ok(ref msg) = result {
        if msg.starts_with("CONFLICT:") {
            // Emit conflict count
            if let Ok(count) = git::get_conflict_count(repo_path.clone()) {
                let _ = app_handle.emit("conflict-count", count);
            }
        }
    }

    // Emit file changes event after stash pop
    if result.is_ok() {
        if let Ok(count) = git::get_changed_files_count(repo_path) {
            let _ = app_handle.emit("file-changes-count", count);
        }
    }

    result
}

#[tauri::command]
fn drop_stash(repo_path: String, index: usize) -> Result<String, String> {
    git::drop_stash(repo_path, index)
}

#[tauri::command]
fn get_stash_diff(repo_path: String, index: usize) -> Result<Vec<String>, String> {
    git::get_stash_diff(repo_path, index)
}

#[tauri::command]
fn get_stash_full_diff(repo_path: String, index: usize, context_lines: usize) -> Result<Vec<FileDiff>, String> {
    git::get_stash_full_diff(repo_path, index, context_lines)
}

#[tauri::command]
fn get_stash_files(repo_path: String, index: usize) -> Result<Vec<FileChange>, String> {
    git::get_stash_files(repo_path, index)
}

#[tauri::command]
fn get_conflict_files(repo_path: String) -> Result<Vec<ConflictFile>, String> {
    git::get_conflict_files(repo_path)
}

#[tauri::command]
fn get_conflict_count(repo_path: String) -> Result<usize, String> {
    git::get_conflict_count(repo_path)
}

#[tauri::command]
fn open_merge_tool(repo_path: String, file_path: String, tool: String) -> Result<String, String> {
    git::open_merge_tool(repo_path, file_path, tool)
}

#[tauri::command]
fn mark_conflict_resolved(repo_path: String, file_path: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::mark_conflict_resolved(repo_path.clone(), file_path)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn is_merging(repo_path: String) -> Result<bool, String> {
    git::is_merging(repo_path)
}

#[tauri::command]
fn get_merge_message(repo_path: String) -> Result<String, String> {
    git::get_merge_message(repo_path)
}

#[tauri::command]
fn complete_merge(repo_path: String, message: Option<String>, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::complete_merge(repo_path.clone(), message)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn abort_merge(repo_path: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::abort_merge(repo_path.clone())?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn get_staged_files(repo_path: String) -> Result<Vec<FileChange>, String> {
    git::get_staged_files(repo_path)
}

#[tauri::command]
fn get_unstaged_files(repo_path: String) -> Result<Vec<FileChange>, String> {
    git::get_unstaged_files(repo_path)
}

#[tauri::command]
fn stage_file(repo_path: String, file_path: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::stage_file(repo_path.clone(), file_path)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn unstage_file(repo_path: String, file_path: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::unstage_file(repo_path.clone(), file_path)?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn stage_all_files(repo_path: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::stage_all_files(repo_path.clone())?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn unstage_all_files(repo_path: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let result = git::unstage_all_files(repo_path.clone())?;

    // Emit events to update UI
    if let Ok(count) = git::get_changed_files_count(repo_path.clone()) {
        let _ = app_handle.emit("file-changes-count", count);
    }
    if let Ok(conflict_count) = git::get_conflict_count(repo_path) {
        let _ = app_handle.emit("conflict-count", conflict_count);
    }

    Ok(result)
}

#[tauri::command]
fn start_github_oauth() -> Result<DeviceCodeResponse, String> {
    oauth::start_device_flow()
}

#[tauri::command]
fn poll_github_oauth(device_code: String, interval: u64) -> Result<Option<OAuthToken>, String> {
    oauth::poll_for_token(&device_code, interval)
}

#[tauri::command]
fn save_github_account(token: OAuthToken) -> Result<GitHubAccount, String> {
    // Fetch user info from GitHub
    let user_info = oauth::get_user_info(&token.access_token)?;

    // Fetch user emails from GitHub
    let emails = oauth::get_user_emails(&token.access_token)?;

    // Find the primary email
    let primary_email = emails.iter()
        .find(|e| e.primary && e.verified)
        .map(|e| e.email.clone());

    // Find the noreply email (usually ends with @users.noreply.github.com)
    let noreply_email = emails.iter()
        .find(|e| e.email.contains("@users.noreply.github.com"))
        .map(|e| e.email.clone());

    let account = GitHubAccount {
        id: user_info.id.to_string(),
        username: user_info.login,
        name: user_info.name,
        email: primary_email,
        noreply_email,
    };

    // Store token securely in keyring
    secure_storage::store_token(&account.id, &token)?;

    let mut state = load_state();

    // Remove existing account with same ID if present
    state.github_accounts.retain(|a| a.id != account.id);

    // Add new account
    state.github_accounts.push(account.clone());

    save_state(&state);
    Ok(account)
}

#[tauri::command]
fn get_github_accounts() -> Result<Vec<GitHubAccount>, String> {
    let state = load_state();
    Ok(state.github_accounts)
}

#[tauri::command]
fn remove_github_account(account_id: String) -> Result<(), String> {
    let mut state = load_state();
    state.github_accounts.retain(|a| a.id != account_id);
    
    // Also remove from any repo settings
    for settings in state.repo_settings.values_mut() {
        if settings.github_account_id.as_ref() == Some(&account_id) {
            settings.github_account_id = None;
        }
    }
    
    save_state(&state);
    
    // Delete the token from keyring
    secure_storage::delete_token(&account_id)?;
    
    Ok(())
}

#[tauri::command]
fn set_repo_github_account(repo_path: String, account_id: Option<String>) -> Result<(), String> {
    let mut state = load_state();

    let settings = state.repo_settings.entry(repo_path).or_insert_with(|| RepositorySettings {
        github_account_id: None,
        anonymize_commits: false,
    });

    settings.github_account_id = account_id;

    save_state(&state);
    Ok(())
}

#[tauri::command]
fn get_repo_settings(repo_path: String) -> Result<RepositorySettings, String> {
    let state = load_state();

    if let Some(settings) = state.repo_settings.get(&repo_path) {
        Ok(settings.clone())
    } else {
        Ok(RepositorySettings {
            github_account_id: None,
            anonymize_commits: false,
        })
    }
}

#[tauri::command]
fn set_repo_settings(repo_path: String, settings: RepositorySettings) -> Result<(), String> {
    let mut state = load_state();
    state.repo_settings.insert(repo_path, settings);
    save_state(&state);
    Ok(())
}

#[tauri::command]
fn get_repo_github_account(repo_path: String) -> Result<Option<GitHubAccount>, String> {
    let state = load_state();

    if let Some(settings) = state.repo_settings.get(&repo_path) {
        if let Some(account_id) = &settings.github_account_id {
            let account = state.github_accounts.iter()
                .find(|a| &a.id == account_id)
                .cloned();
            return Ok(account);
        }
    }

    Ok(None)
}

#[tauri::command]
fn get_anonymize_commits() -> Result<bool, String> {
    let state = load_state();
    Ok(state.anonymize_commits)
}

#[tauri::command]
fn set_anonymize_commits(anonymize: bool) -> Result<(), String> {
    let mut state = load_state();
    state.anonymize_commits = anonymize;
    save_state(&state);
    Ok(())
}

#[tauri::command]
fn get_remote_url(repo_path: String, remote_name: String) -> Result<String, String> {
    git::get_remote_url(repo_path, remote_name)
}

#[tauri::command]
fn set_remote_url(repo_path: String, remote_name: String, new_url: String) -> Result<String, String> {
    git::set_remote_url(repo_path, remote_name, new_url)
}

#[tauri::command]
fn list_remotes(repo_path: String) -> Result<Vec<String>, String> {
    git::list_remotes(repo_path)
}

#[tauri::command]
fn get_branch_status(repo_path: String) -> Result<BranchStatus, String> {
    git::get_branch_status(repo_path)
}

#[tauri::command]
async fn fetch_from_remote(repo_path: String, remote_name: Option<String>) -> Result<String, String> {
    // Run the blocking git operation in a separate thread
    tokio::task::spawn_blocking(move || {
        git::fetch_from_remote(repo_path, remote_name)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[tauri::command]
async fn fetch_all_remotes(repo_path: String) -> Result<String, String> {
    // Run the blocking git operation in a separate thread
    tokio::task::spawn_blocking(move || {
        git::fetch_all_remotes(repo_path)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[tauri::command]
async fn pull_from_remote(repo_path: String) -> Result<String, String> {
    // Run the blocking git operation in a separate thread
    tokio::task::spawn_blocking(move || {
        git::pull_from_remote(repo_path)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[tauri::command]
fn fetch_github_repos(account_id: String) -> Result<Vec<GitHubRepo>, String> {
    let state = load_state();

    // Find the account
    let account = state.github_accounts.iter()
        .find(|a| a.id == account_id)
        .ok_or_else(|| "GitHub account not found".to_string())?;

    // Get token from keyring
    let token = secure_storage::get_token(&account.id)?
        .ok_or_else(|| "GitHub token not found. Please re-authenticate.".to_string())?;

    // Check if token is expired
    if token.is_expired() {
        return Err("GitHub token has expired. Please re-authenticate.".to_string());
    }

    // Fetch repositories
    oauth::fetch_repositories(&token.access_token)
}

#[tauri::command]
async fn clone_github_repository(
    account_id: String,
    clone_url: String,
    parent_path: String,
    folder_name: String,
) -> Result<String, String> {
    let state = load_state();

    // Find the account
    let account = state.github_accounts.iter()
        .find(|a| a.id == account_id)
        .ok_or_else(|| "GitHub account not found".to_string())?
        .clone();

    // Get token from keyring
    let token = secure_storage::get_token(&account.id)?
        .ok_or_else(|| "GitHub token not found. Please re-authenticate.".to_string())?;

    // Check if token is expired
    if token.is_expired() {
        return Err("GitHub token has expired. Please re-authenticate.".to_string());
    }

    // Build target path
    let mut target_path = PathBuf::from(&parent_path);
    target_path.push(&folder_name);

    // Check if target already exists
    if target_path.exists() {
        return Err(format!("Directory already exists: {}", target_path.display()));
    }

    let access_token = token.access_token.clone();
    let target_path_str = target_path.to_string_lossy().to_string();

    // Run the blocking clone operation in a separate thread
    let cloned_path = tokio::task::spawn_blocking(move || {
        oauth::clone_with_token(&clone_url, &target_path, &access_token)?;
        Ok::<String, String>(target_path_str)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))??;

    // Auto-associate the cloned repository with the GitHub account
    let _ = set_repo_github_account(cloned_path.clone(), Some(account_id));

    Ok(cloned_path)
}

/// Extract GitHub username from a clone URL
/// Supports:
/// - HTTPS: https://github.com/username/repo.git
/// - HTTPS with token: https://TOKEN@github.com/username/repo.git
/// - SSH: git@github.com:username/repo.git
fn extract_github_username_from_url(url: &str) -> Option<String> {
    // HTTPS format: https://github.com/username/repo.git
    // or with token: https://TOKEN@github.com/username/repo.git
    if url.contains("github.com/") {
        let parts: Vec<&str> = url.split("github.com/").collect();
        if parts.len() >= 2 {
            let path = parts[1];
            let username = path.split('/').next()?;
            if !username.is_empty() {
                return Some(username.to_string());
            }
        }
    }
    // SSH format: git@github.com:username/repo.git
    else if url.contains("git@github.com:") {
        let parts: Vec<&str> = url.split("git@github.com:").collect();
        if parts.len() >= 2 {
            let path = parts[1];
            let username = path.split('/').next()?;
            if !username.is_empty() {
                return Some(username.to_string());
            }
        }
    }
    None
}

#[tauri::command]
async fn clone_repository_from_url(
    url: String,
    parent_path: String,
    folder_name: String,
) -> Result<String, String> {
    // Build target path
    let mut target_path = PathBuf::from(&parent_path);
    target_path.push(&folder_name);

    // Check if target already exists
    if target_path.exists() {
        return Err(format!("Directory already exists: {}", target_path.display()));
    }

    let target_path_str = target_path.to_string_lossy().to_string();
    let url_for_clone = url.clone();

    // Run the blocking clone operation in a separate thread
    let cloned_path = tokio::task::spawn_blocking(move || {
        git::clone_repository(&url_for_clone, &target_path)?;
        Ok::<String, String>(target_path_str)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))??;

    // Auto-associate with GitHub account based on URL
    if let Some(github_username) = extract_github_username_from_url(&url) {
        let state = load_state();
        // Find account matching the username (case-insensitive)
        if let Some(account) = state.github_accounts.iter().find(|a| {
            a.username.to_lowercase() == github_username.to_lowercase()
        }) {
            let account_id = account.id.clone();
            drop(state); // Release the state before modifying
            let _ = set_repo_github_account(cloned_path.clone(), Some(account_id));
        }
    }

    Ok(cloned_path)
}

#[tauri::command]
fn get_recent_clone_folders() -> Result<Vec<String>, String> {
    let state = load_state();
    Ok(state.recent_clone_folders)
}

#[tauri::command]
fn save_recent_clone_folder(folder: String) -> Result<(), String> {
    let mut state = load_state();

    // Remove if already exists to avoid duplicates
    state.recent_clone_folders.retain(|f| f != &folder);

    // Add to front
    state.recent_clone_folders.insert(0, folder);

    // Keep only last 5
    state.recent_clone_folders.truncate(5);

    save_state(&state);
    Ok(())
}

#[tauri::command]
fn remove_recent_clone_folder(folder: String) -> Result<(), String> {
    let mut state = load_state();
    state.recent_clone_folders.retain(|f| f != &folder);
    save_state(&state);
    Ok(())
}

#[tauri::command]
fn init_repository(repo_path: String, default_branch: String) -> Result<String, String> {
    git::init_repository(repo_path, default_branch)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // Get the main window and configure it
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_decorations(false);
            }

            // Create and manage the file watcher
            let watcher = create_shared_watcher();
            app.manage(watcher);

            // Create and manage the terminal state
            let terminal_state = terminal::TerminalState::new();
            app.manage(terminal_state);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_commits,
            save_recent_repo,
            get_recent_repos,
            get_last_repo,
            get_last_shell,
            save_last_shell,
            get_auto_cd_on_repo_change,
            set_auto_cd_on_repo_change,
            get_head_commit,
            get_commit_diff,
            get_commit_files,
            get_changed_files_count,
            start_file_watcher,
            stop_file_watcher,
            open_folder,
            open_url,
            get_working_directory_changes,
            commit_changes,
            get_working_directory_diff,
            get_unstaged_diff,
            get_staged_diff,
            get_push_info,
            push_to_remote,
            check_ssh_agent,
            revert_file_changes,
            revert_files_batch,
            add_to_gitignore,
            add_to_gitignore_batch,
            reset_branch,
            validate_branch_name,
            create_branch,
            get_current_branch,
            merge_branch,
            checkout_branch,
            checkout_commit,
            revert_commit,
            cherry_pick_commit,
            list_stashes,
            create_stash,
            apply_stash,
            pop_stash,
            drop_stash,
            get_stash_diff,
            get_stash_full_diff,
            get_stash_files,
            get_conflict_files,
            get_conflict_count,
            open_merge_tool,
            mark_conflict_resolved,
            is_merging,
            get_merge_message,
            complete_merge,
            abort_merge,
            get_staged_files,
            get_unstaged_files,
            stage_file,
            unstage_file,
            stage_all_files,
            unstage_all_files,
            start_github_oauth,
            poll_github_oauth,
            save_github_account,
            get_github_accounts,
            remove_github_account,
            set_repo_github_account,
            get_repo_github_account,
            get_repo_settings,
            set_repo_settings,
            get_anonymize_commits,
            set_anonymize_commits,
            get_remote_url,
            set_remote_url,
            list_remotes,
            get_branch_status,
            fetch_from_remote,
            fetch_all_remotes,
            pull_from_remote,
            fetch_github_repos,
            clone_github_repository,
            clone_repository_from_url,
            get_recent_clone_folders,
            save_recent_clone_folder,
            remove_recent_clone_folder,
            init_repository,
            terminal::get_available_shells,
            terminal::spawn_terminal,
            terminal::write_terminal,
            terminal::resize_terminal,
            terminal::kill_terminal
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
