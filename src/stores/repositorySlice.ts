import { StateCreator } from 'zustand';
import { AppStore, RepositorySlice } from './types';
import { GitCommit } from '../types';
import { gitService } from '../services/gitService';
import { repoService } from '../services/repoService';

export const createRepositorySlice: StateCreator<AppStore, [], [], RepositorySlice> = (set, get) => ({
  currentRepo: '',
  commits: [],
  stashes: [],
  headCommitHash: null,
  currentBranch: '',
  branchStatus: { ahead: 0, behind: 0 },
  isMerging: false,
  recentRepos: [],
  hashToCommit: new Map(),
  maxColumns: 1,

  setCurrentRepo: (repo) => set({ currentRepo: repo }),

  setCommits: (commits) => {
    const hashToCommit = new Map<string, GitCommit>();
    commits.forEach((c) => hashToCommit.set(c.hash, c));
    const maxColumns = Math.max(...commits.map((c) => c.column), 0) + 1;
    set({ commits, hashToCommit, maxColumns });
  },

  setStashes: (stashes) => set({ stashes }),
  setHeadCommitHash: (hash) => set({ headCommitHash: hash }),
  setCurrentBranch: (branch) => set({ currentBranch: branch }),
  setBranchStatus: (status) => set({ branchStatus: status }),
  setIsMerging: (merging) => set({ isMerging: merging }),
  setRecentRepos: (repos) => set({ recentRepos: repos }),

  // Actions
  loadCommits: async (repoPath) => {
    const { hashLength, setLoading, setError, clearSelection, setInitRepoPath, setShowInitRepoDialog } = get();
    setLoading(true);
    setError('');
    clearSelection();

    try {
      // Load all repo state in parallel for better performance
      const [commits, stashes, headHash, branch, merging, status] = await Promise.all([
        gitService.getCommits(repoPath, hashLength),
        gitService.listStashes(repoPath).catch(() => []),
        gitService.getHeadCommit(repoPath, hashLength),
        gitService.getCurrentBranch(repoPath).catch(() => ''),
        gitService.isMerging(repoPath).catch(() => false),
        gitService.getBranchStatus(repoPath).catch(() => ({ ahead: 0, behind: 0 })),
      ]);

      // Update all state at once
      const hashToCommit = new Map<string, GitCommit>();
      commits.forEach((c) => hashToCommit.set(c.hash, c));
      const maxColumns = Math.max(...commits.map((c) => c.column), 0) + 1;

      set({
        commits,
        stashes,
        headCommitHash: headHash,
        currentBranch: branch,
        isMerging: merging,
        branchStatus: status,
        hashToCommit,
        maxColumns,
      });
    } catch (err) {
      const errorMessage = String(err);

      if (
        errorMessage.includes('could not find repository') ||
        errorMessage.includes('NotFound') ||
        errorMessage.includes('not a git repository')
      ) {
        setInitRepoPath(repoPath);
        setShowInitRepoDialog(true);
        setError('');
      } else {
        setError(`Failed to load commits: ${err}`);
      }

      set({
        commits: [],
        headCommitHash: null,
        currentBranch: '',
        hashToCommit: new Map(),
        maxColumns: 1,
      });
    } finally {
      setLoading(false);
    }
  },

  loadRecentRepos: async () => {
    try {
      const repos = await repoService.getRecentRepos();
      set({ recentRepos: repos });
    } catch (err) {
      console.error('Failed to load recent repos:', err);
    }
  },

  loadLastRepo: async () => {
    try {
      const lastRepo = await repoService.getLastRepo();
      if (lastRepo) {
        set({ currentRepo: lastRepo });
        await get().loadCommits(lastRepo);
      }
    } catch (err) {
      console.error('Failed to load last repo:', err);
    }
  },

  openRecentRepo: async (repoPath) => {
    set({ currentRepo: repoPath });
    await repoService.saveRecentRepo(repoPath);
    await get().loadRecentRepos();
    await get().loadCommits(repoPath);
  },

  selectRepo: async (repoPath) => {
    const { setError } = get();
    try {
      set({ currentRepo: repoPath });
      await repoService.saveRecentRepo(repoPath);
      await get().loadRecentRepos();
      await get().loadCommits(repoPath);
    } catch (err) {
      setError(`Failed to select repository: ${err}`);
    }
  },
});
