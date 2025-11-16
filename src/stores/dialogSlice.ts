import { StateCreator } from 'zustand';
import { AppStore, DialogSlice } from './types';

export const createDialogSlice: StateCreator<AppStore, [], [], DialogSlice> = (set) => ({
  showCommitDialog: false,
  showPushDialog: false,
  showCreateBranchDialog: false,
  showStashDialog: false,
  showStashListDialog: false,
  showRepoSettings: false,
  showCloneDialog: false,
  showCloneFromURLDialog: false,
  showInitRepoDialog: false,

  resetCommit: null,
  mergeCommit: null,
  revertCommit: null,
  cherryPickCommit: null,
  createBranchFromCommit: undefined,
  initRepoPath: '',

  setShowCommitDialog: (show) => set({ showCommitDialog: show }),
  setShowPushDialog: (show) => set({ showPushDialog: show }),
  setShowCreateBranchDialog: (show) => set({ showCreateBranchDialog: show }),
  setShowStashDialog: (show) => set({ showStashDialog: show }),
  setShowStashListDialog: (show) => set({ showStashListDialog: show }),
  setShowRepoSettings: (show) => set({ showRepoSettings: show }),
  setShowCloneDialog: (show) => set({ showCloneDialog: show }),
  setShowCloneFromURLDialog: (show) => set({ showCloneFromURLDialog: show }),
  setShowInitRepoDialog: (show) => set({ showInitRepoDialog: show }),

  setResetCommit: (commit) => set({ resetCommit: commit }),
  setMergeCommit: (commit) => set({ mergeCommit: commit }),
  setRevertCommit: (commit) => set({ revertCommit: commit }),
  setCherryPickCommit: (commit) => set({ cherryPickCommit: commit }),
  setCreateBranchFromCommit: (hash) => set({ createBranchFromCommit: hash }),
  setInitRepoPath: (path) => set({ initRepoPath: path }),

  openCreateBranchDialog: (fromCommitHash) =>
    set({
      createBranchFromCommit: fromCommitHash,
      showCreateBranchDialog: true,
    }),

  closeCreateBranchDialog: () =>
    set({
      showCreateBranchDialog: false,
      createBranchFromCommit: undefined,
    }),
});
