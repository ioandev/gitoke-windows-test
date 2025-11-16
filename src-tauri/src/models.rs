use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GitCommit {
    pub hash: String,
    pub message: String,
    pub author: String,
    pub email: String,
    pub timestamp: i64,
    pub branches: Vec<String>,
    pub parents: Vec<String>,
    pub children: Vec<String>,
    pub column: usize,
    pub routes: Vec<Route>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Route {
    pub from: usize,
    pub to: usize,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GitHubAccount {
    pub id: String,        // GitHub user ID as string
    pub username: String,  // GitHub username
    // Token is now stored securely in the system keyring, not in this struct
    pub name: Option<String>, // Display name
    pub email: Option<String>, // Primary email
    pub noreply_email: Option<String>, // GitHub noreply email for anonymization
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RepositorySettings {
    pub github_account_id: Option<String>, // Which GitHub account to use for this repo
    #[serde(default)]
    pub anonymize_commits: bool, // Whether to use the GitHub noreply email for commits
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AppState {
    pub recent_repos: Vec<String>,
    pub last_repo: Option<String>,
    pub github_accounts: Vec<GitHubAccount>,
    pub repo_settings: HashMap<String, RepositorySettings>, // repo_path -> settings
    #[serde(default)]
    pub recent_clone_folders: Vec<String>, // Recently used parent folders for cloning
    #[serde(default)]
    pub anonymize_commits: bool, // Global setting to use noreply email for commits
    #[serde(default)]
    pub last_shell: Option<String>, // Last used shell command
    #[serde(default = "default_auto_cd")]
    pub auto_cd_on_repo_change: bool, // Auto-cd terminal to repo folder when switching repos
}

fn default_auto_cd() -> bool {
    true // Default to enabled
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            recent_repos: Vec::new(),
            last_repo: None,
            github_accounts: Vec::new(),
            repo_settings: HashMap::new(),
            recent_clone_folders: Vec::new(),
            anonymize_commits: false,
            last_shell: None,
            auto_cd_on_repo_change: true,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FileChange {
    pub path: String,
    pub status: String, // "added", "modified", "deleted", "renamed"
    pub old_path: Option<String>, // For renamed files
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DiffLine {
    pub line_type: String, // "context", "addition", "deletion", "header"
    pub content: String,
    pub old_line_num: Option<usize>,
    pub new_line_num: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FileDiff {
    pub path: String,
    pub old_path: Option<String>,
    pub status: String,
    pub lines: Vec<DiffLine>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ConflictFile {
    pub path: String,
    pub status: String, // "conflicted"
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PushInfo {
    pub local_branch: String,
    pub remote_branch: String,
    pub remote_name: String,
    pub has_upstream: bool,
    pub is_new_branch: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BranchStatus {
    pub ahead: usize,
    pub behind: usize,
}
