import { StateCreator } from 'zustand';
import { AppStore, StatusSlice } from './types';
import { gitService } from '../services/gitService';

export const createStatusSlice: StateCreator<AppStore, [], [], StatusSlice> = (set) => ({
  loading: false,
  error: '',
  changedFilesCount: 0,
  conflictFilesCount: 0,

  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  setChangedFilesCount: (count) => set({ changedFilesCount: count }),
  setConflictFilesCount: (count) => set({ conflictFilesCount: count }),

  // Actions
  refreshStatus: async (repoPath) => {
    try {
      const [changedCount, conflictCount] = await Promise.all([
        gitService.getChangedFilesCount(repoPath),
        gitService.getConflictCount(repoPath),
      ]);
      set({ changedFilesCount: changedCount, conflictFilesCount: conflictCount });
    } catch (err) {
      console.error('Failed to refresh status:', err);
    }
  },
});
