import { invoke } from "@tauri-apps/api/core";
import { GitCommit, GitStash, BranchStatus, FileChange, FileDiff, ConflictFile, PushInfo, AvailableShell } from "../types";

export const gitService = {
  // Repository State
  getCommits: (repoPath: string, hashLength: number) =>
    invoke<GitCommit[]>("get_commits", { repoPath, hashLength }),

  listStashes: (repoPath: string) => invoke<GitStash[]>("list_stashes", { repoPath }),

  getHeadCommit: (repoPath: string, hashLength: number) =>
    invoke<string | null>("get_head_commit", { repoPath, hashLength }),

  getCurrentBranch: (repoPath: string) => invoke<string>("get_current_branch", { repoPath }),

  isMerging: (repoPath: string) => invoke<boolean>("is_merging", { repoPath }),

  getBranchStatus: (repoPath: string) => invoke<BranchStatus>("get_branch_status", { repoPath }),

  // Working Directory Status
  getChangedFilesCount: (repoPath: string) => invoke<number>("get_changed_files_count", { repoPath }),

  getConflictCount: (repoPath: string) => invoke<number>("get_conflict_count", { repoPath }),

  // Remote Operations
  fetchFromRemote: (repoPath: string, remoteName: string | null = null) =>
    invoke<string>("fetch_from_remote", { repoPath, remoteName }),

  fetchAllRemotes: (repoPath: string) => invoke<string>("fetch_all_remotes", { repoPath }),

  pullFromRemote: (repoPath: string) => invoke<string>("pull_from_remote", { repoPath }),

  // Merge Operations
  completeMerge: (repoPath: string, message: string | null = null) =>
    invoke<string>("complete_merge", { repoPath, message }),

  abortMerge: (repoPath: string) => invoke<string>("abort_merge", { repoPath }),

  // Checkout Operations
  checkoutBranch: (repoPath: string, branchName: string) =>
    invoke<string>("checkout_branch", { repoPath, branchName }),

  checkoutCommit: (repoPath: string, commitHash: string) =>
    invoke<string>("checkout_commit", { repoPath, commitHash }),

  // File Watcher
  startFileWatcher: (repoPath: string) => invoke("start_file_watcher", { repoPath }),

  stopFileWatcher: () => invoke("stop_file_watcher"),

  // System
  openFolder: (path: string) => invoke("open_folder", { path }),

  // Staging Operations
  getStagedFiles: (repoPath: string) => invoke<FileChange[]>("get_staged_files", { repoPath }),

  getUnstagedFiles: (repoPath: string) => invoke<FileChange[]>("get_unstaged_files", { repoPath }),

  getStagedDiff: (repoPath: string, filePath: string) =>
    invoke<FileDiff[]>("get_staged_diff", { repoPath, filePath }),

  getUnstagedDiff: (repoPath: string, filePath: string) =>
    invoke<FileDiff[]>("get_unstaged_diff", { repoPath, filePath }),

  stageAllFiles: (repoPath: string) => invoke("stage_all_files", { repoPath }),

  unstageAllFiles: (repoPath: string) => invoke("unstage_all_files", { repoPath }),

  stageFile: (repoPath: string, filePath: string) => invoke("stage_file", { repoPath, filePath }),

  unstageFile: (repoPath: string, filePath: string) => invoke("unstage_file", { repoPath, filePath }),

  revertFilesBatch: (repoPath: string, filePaths: string[], isStaged: boolean) =>
    invoke("revert_files_batch", { repoPath, filePaths, isStaged }),

  revertFileChanges: (repoPath: string, filePath: string, isStaged: boolean) =>
    invoke("revert_file_changes", { repoPath, filePath, isStaged }),

  addToGitignoreBatch: (repoPath: string, filePaths: string[]) =>
    invoke("add_to_gitignore_batch", { repoPath, filePaths }),

  addToGitignore: (repoPath: string, filePath: string) => invoke("add_to_gitignore", { repoPath, filePath }),

  // Stash Operations
  createStash: (repoPath: string, message: string | null, stagedOnly: boolean, pathspec: string[] | null) =>
    invoke<string>("create_stash", { repoPath, message, stagedOnly, pathspec }),

  applyStash: (repoPath: string, index: number) => invoke("apply_stash", { repoPath, index }),

  popStash: (repoPath: string, index: number) => invoke("pop_stash", { repoPath, index }),

  dropStash: (repoPath: string, index: number) => invoke("drop_stash", { repoPath, index }),

  getStashDiff: (repoPath: string, index: number) => invoke<string[]>("get_stash_diff", { repoPath, index }),

  getStashFullDiff: (repoPath: string, index: number, contextLines: number = 3) =>
    invoke<FileDiff[]>("get_stash_full_diff", { repoPath, index, contextLines }),

  // Commit Operations
  commitChanges: (repoPath: string, message: string, description: string) =>
    invoke<string>("commit_changes", { repoPath, message, description }),

  getMergeMessage: (repoPath: string) => invoke<string>("get_merge_message", { repoPath }),

  getCommitDiff: (repoPath: string, commitHash: string, contextLines: number = 3) =>
    invoke<FileDiff[]>("get_commit_diff", { repoPath, commitHash, contextLines }),

  // Branch Operations
  validateBranchName: (repoPath: string, branchName: string) =>
    invoke<boolean>("validate_branch_name", { repoPath, branchName }),

  createBranch: (repoPath: string, branchName: string, fromCommitHash: string | null) =>
    invoke<string>("create_branch", { repoPath, branchName, fromCommitHash }),

  mergeBranch: (
    repoPath: string,
    branchName: string,
    squash: boolean,
    autoCommit: boolean,
    fastForward: boolean,
    allowUnrelatedHistories: boolean,
    customMessage: string | null
  ) =>
    invoke<string>("merge_branch", {
      repoPath,
      branchName,
      squash,
      autoCommit,
      fastForward,
      allowUnrelatedHistories,
      customMessage,
    }),

  resetBranch: (repoPath: string, commitHash: string, resetMode: string) =>
    invoke<string>("reset_branch", { repoPath, commitHash, resetMode }),

  revertCommit: (repoPath: string, commitHash: string, autoCommit: boolean) =>
    invoke<string>("revert_commit", { repoPath, commitHash, autoCommit }),

  cherryPickCommit: (repoPath: string, commitHash: string, autoCommit: boolean) =>
    invoke<string>("cherry_pick_commit", { repoPath, commitHash, autoCommit }),

  // Conflict Resolution
  getConflictFiles: (repoPath: string) => invoke<ConflictFile[]>("get_conflict_files", { repoPath }),

  openMergeTool: (repoPath: string, filePath: string, tool: string) =>
    invoke("open_merge_tool", { repoPath, filePath, tool }),

  markConflictResolved: (repoPath: string, filePath: string) =>
    invoke("mark_conflict_resolved", { repoPath, filePath }),

  // Push Operations
  getPushInfo: (repoPath: string) => invoke<PushInfo>("get_push_info", { repoPath }),

  pushToRemote: (
    repoPath: string,
    remoteName: string,
    branchName: string,
    force: boolean,
    setUpstream: boolean
  ) => invoke<string>("push_to_remote", { repoPath, remoteName, branchName, force, setUpstream }),

  // Init
  initRepository: (repoPath: string, defaultBranch: string) =>
    invoke<string>("init_repository", { repoPath, defaultBranch }),

  // Clone
  cloneRepositoryFromUrl: (url: string, parentPath: string, folderName: string) =>
    invoke<string>("clone_repository_from_url", { url, parentPath, folderName }),

  cloneGithubRepository: (
    accountId: string,
    cloneUrl: string,
    parentPath: string,
    folderName: string
  ) => invoke<string>("clone_github_repository", { accountId, cloneUrl, parentPath, folderName }),

  // Terminal
  getAvailableShells: () => invoke<AvailableShell[]>("get_available_shells"),

  getLastShell: () => invoke<string | null>("get_last_shell"),

  saveLastShell: (shellCommand: string) => invoke("save_last_shell", { shellCommand }),

  // Clone folders
  getRecentCloneFolders: () => invoke<string[]>("get_recent_clone_folders"),

  saveRecentCloneFolder: (folder: string) => invoke("save_recent_clone_folder", { folder }),

  removeRecentCloneFolder: (folder: string) => invoke("remove_recent_clone_folder", { folder }),

  // Remote Configuration
  listRemotes: (repoPath: string) => invoke<string[]>("list_remotes", { repoPath }),

  getRemoteUrl: (repoPath: string, remoteName: string) =>
    invoke<string>("get_remote_url", { repoPath, remoteName }),

  setRemoteUrl: (repoPath: string, remoteName: string, newUrl: string) =>
    invoke<string>("set_remote_url", { repoPath, remoteName, newUrl }),

  // Misc
  openUrl: (url: string) => invoke("open_url", { url }),
};
