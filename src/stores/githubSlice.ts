import { StateCreator } from 'zustand';
import { AppStore, GitHubSlice } from './types';
import { githubService } from '../services/githubService';

export const createGitHubSlice: StateCreator<AppStore, [], [], GitHubSlice> = (set) => ({
  githubAccounts: [],
  selectedAccountId: '',
  cachedGithubAccounts: [],

  setGithubAccounts: (accounts) => set({ githubAccounts: accounts }),
  setSelectedAccountId: (id) => set({ selectedAccountId: id }),
  setCachedGithubAccounts: (accounts) => set({ cachedGithubAccounts: accounts }),

  // Actions
  loadGithubAccounts: async (repoPath) => {
    try {
      const accountsList = await githubService.getAccounts();
      set({ githubAccounts: accountsList });

      const repoAccount = await githubService.getRepoAccount(repoPath);

      if (repoAccount) {
        set({ selectedAccountId: repoAccount.id });
      } else if (accountsList.length > 0) {
        set({ selectedAccountId: accountsList[0].id });
      }
    } catch (err) {
      console.error('Failed to load GitHub accounts:', err);
    }
  },

  loadAndCacheGithubAccounts: async () => {
    try {
      const accountsList = await githubService.getAccounts();
      set({ cachedGithubAccounts: accountsList });
    } catch (err) {
      console.error('Failed to cache GitHub accounts:', err);
    }
  },

  changeGithubAccount: async (repoPath, accountId) => {
    set({ selectedAccountId: accountId });
    try {
      await githubService.setRepoAccount(repoPath, accountId || null);
    } catch (err) {
      console.error('Failed to set account:', err);
    }
  },
});
