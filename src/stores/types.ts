import { GitCommit, GitStash, BranchStatus } from '../types';

export interface GitHubAccount {
  id: string;
  username: string;
  name?: string;
  email?: string;
  noreply_email?: string;
}

// Repository slice - core repo data
export interface RepositorySlice {
  currentRepo: string;
  commits: GitCommit[];
  stashes: GitStash[];
  headCommitHash: string | null;
  currentBranch: string;
  branchStatus: BranchStatus;
  isMerging: boolean;
  recentRepos: string[];
  hashToCommit: Map<string, GitCommit>;
  maxColumns: number;

  setCurrentRepo: (repo: string) => void;
  setCommits: (commits: GitCommit[]) => void;
  setStashes: (stashes: GitStash[]) => void;
  setHeadCommitHash: (hash: string | null) => void;
  setCurrentBranch: (branch: string) => void;
  setBranchStatus: (status: BranchStatus) => void;
  setIsMerging: (merging: boolean) => void;
  setRecentRepos: (repos: string[]) => void;

  // Actions
  loadCommits: (repoPath: string) => Promise<void>;
  loadRecentRepos: () => Promise<void>;
  loadLastRepo: () => Promise<void>;
  openRecentRepo: (repoPath: string) => Promise<void>;
  selectRepo: (repoPath: string) => Promise<void>;
}

// Selection slice - UI selection state
export interface SelectionSlice {
  selectedCommitHash: string | null;
  selectedStash: GitStash | null;
  activeTab: 'changes' | 'commit-details' | 'terminal' | 'view-stash';
  bottomPanelOpen: boolean;

  selectCommit: (hash: string) => void;
  selectStash: (stash: GitStash) => void;
  clearSelection: () => void;
  setActiveTab: (tab: 'changes' | 'commit-details' | 'terminal' | 'view-stash') => void;
  setBottomPanelOpen: (open: boolean) => void;
}

// Dialog slice - all dialog visibility and data
export interface DialogSlice {
  showCommitDialog: boolean;
  showPushDialog: boolean;
  showCreateBranchDialog: boolean;
  showStashDialog: boolean;
  showStashListDialog: boolean;
  showRepoSettings: boolean;
  showCloneDialog: boolean;
  showCloneFromURLDialog: boolean;
  showInitRepoDialog: boolean;

  resetCommit: GitCommit | null;
  mergeCommit: GitCommit | null;
  revertCommit: GitCommit | null;
  cherryPickCommit: GitCommit | null;
  createBranchFromCommit: string | undefined;
  initRepoPath: string;

  setShowCommitDialog: (show: boolean) => void;
  setShowPushDialog: (show: boolean) => void;
  setShowCreateBranchDialog: (show: boolean) => void;
  setShowStashDialog: (show: boolean) => void;
  setShowStashListDialog: (show: boolean) => void;
  setShowRepoSettings: (show: boolean) => void;
  setShowCloneDialog: (show: boolean) => void;
  setShowCloneFromURLDialog: (show: boolean) => void;
  setShowInitRepoDialog: (show: boolean) => void;

  setResetCommit: (commit: GitCommit | null) => void;
  setMergeCommit: (commit: GitCommit | null) => void;
  setRevertCommit: (commit: GitCommit | null) => void;
  setCherryPickCommit: (commit: GitCommit | null) => void;
  setCreateBranchFromCommit: (hash: string | undefined) => void;
  setInitRepoPath: (path: string) => void;

  openCreateBranchDialog: (fromCommitHash?: string) => void;
  closeCreateBranchDialog: () => void;
}

// Settings slice - user preferences
export interface SettingsSlice {
  hashLength: number;
  autoCdEnabled: boolean;
  showRelativeTime: boolean;
  showEmailColumn: boolean;

  setHashLength: (length: number) => void;
  setAutoCdEnabled: (enabled: boolean) => void;
  setShowRelativeTime: (show: boolean) => void;
  setShowEmailColumn: (show: boolean) => void;
}

// GitHub slice - account management
export interface GitHubSlice {
  githubAccounts: GitHubAccount[];
  selectedAccountId: string;
  cachedGithubAccounts: GitHubAccount[];

  setGithubAccounts: (accounts: GitHubAccount[]) => void;
  setSelectedAccountId: (id: string) => void;
  setCachedGithubAccounts: (accounts: GitHubAccount[]) => void;

  // Actions
  loadGithubAccounts: (repoPath: string) => Promise<void>;
  loadAndCacheGithubAccounts: () => Promise<void>;
  changeGithubAccount: (repoPath: string, accountId: string) => Promise<void>;
}

// Status slice - app status
export interface StatusSlice {
  loading: boolean;
  error: string;
  changedFilesCount: number;
  conflictFilesCount: number;

  setLoading: (loading: boolean) => void;
  setError: (error: string) => void;
  setChangedFilesCount: (count: number) => void;
  setConflictFilesCount: (count: number) => void;

  // Actions
  refreshStatus: (repoPath: string) => Promise<void>;
}

// Combined store type
export type AppStore = RepositorySlice &
  SelectionSlice &
  DialogSlice &
  SettingsSlice &
  GitHubSlice &
  StatusSlice;
