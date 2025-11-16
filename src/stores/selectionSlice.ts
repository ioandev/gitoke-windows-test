import { StateCreator } from 'zustand';
import { AppStore, SelectionSlice } from './types';

export const createSelectionSlice: StateCreator<AppStore, [], [], SelectionSlice> = (set) => ({
  selectedCommitHash: null,
  selectedStash: null,
  activeTab: 'changes',
  bottomPanelOpen: false,

  selectCommit: (hash) =>
    set({
      selectedCommitHash: hash,
      selectedStash: null,
      activeTab: 'commit-details',
      bottomPanelOpen: true,
    }),

  selectStash: (stash) =>
    set({
      selectedStash: stash,
      selectedCommitHash: null,
      activeTab: 'view-stash',
      bottomPanelOpen: true,
    }),

  clearSelection: () =>
    set({
      selectedCommitHash: null,
      selectedStash: null,
    }),

  setActiveTab: (tab) => set({ activeTab: tab }),
  setBottomPanelOpen: (open) => set({ bottomPanelOpen: open }),
});
