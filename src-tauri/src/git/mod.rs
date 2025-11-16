// Module declarations
mod commits;
mod commit_info;
mod working_dir;
mod file_operations;
mod branches;
mod branch_operations;
mod branch_status;
mod staging;
mod staging_info;
mod remotes;
mod push;
mod fetch;
mod pull;
mod merge;
mod merge_conflicts;
mod merge_resolution;
mod merge_completion;
mod repository;
mod ssh;
mod stash;

// Re-export all public functions from commits
pub use commits::{
    get_head_commit,
    get_commits,
    commit_changes,
};

// Re-export all public functions from commit_info
pub use commit_info::{
    get_commit_diff,
    get_commit_files,
};

// Re-export all public functions from working_dir
pub use working_dir::{
    get_changed_files_count,
    get_working_directory_changes,
    get_working_directory_diff,
    get_unstaged_diff,
    get_staged_diff,
};

// Re-export all public functions from file_operations
pub use file_operations::{
    revert_file_changes,
    revert_files_batch,
    add_to_gitignore,
    add_to_gitignore_batch,
};

// Re-export all public functions from branches
pub use branches::{
    validate_branch_name,
    create_branch,
    get_current_branch,
};

// Re-export all public functions from branch_operations
pub use branch_operations::{
    checkout_branch,
    checkout_commit,
    reset_branch,
};

// Re-export all public functions from branch_status
pub use branch_status::{
    get_branch_status,
};

// Re-export all public functions from staging
pub use staging::{
    stage_file,
    unstage_file,
    stage_all_files,
    unstage_all_files,
};

// Re-export all public functions from staging_info
pub use staging_info::{
    get_staged_files,
    get_unstaged_files,
};

// Re-export all public functions from remotes
pub use remotes::{
    get_remote_url,
    set_remote_url,
    list_remotes,
};

// Re-export all public functions from push
pub use push::{
    get_push_info,
    push_to_remote,
};

// Re-export all public functions from fetch
pub use fetch::{
    fetch_from_remote,
    fetch_all_remotes,
};

// Re-export all public functions from pull
pub use pull::{
    pull_from_remote,
};

// Re-export all public functions from merge
pub use merge::{
    merge_branch,
    revert_commit,
    cherry_pick_commit,
};

// Re-export all public functions from merge_conflicts
pub use merge_conflicts::{
    get_conflict_files,
    get_conflict_count,
    open_merge_tool,
};

// Re-export all public functions from merge_resolution
pub use merge_resolution::{
    mark_conflict_resolved,
    is_merging,
    get_merge_message,
};

// Re-export all public functions from merge_completion
pub use merge_completion::{
    complete_merge,
    abort_merge,
};

// Re-export all public functions from repository
pub use repository::{
    clone_repository,
    init_repository,
};

// Re-export all public functions and types from ssh
pub use ssh::{
    check_ssh_agent,
    SshAgentStatus,
};

// Re-export all public functions and types from stash
pub use stash::{
    list_stashes,
    create_stash,
    apply_stash,
    pop_stash,
    drop_stash,
    get_stash_diff,
    get_stash_full_diff,
    get_stash_files,
    GitStash,
};
