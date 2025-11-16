import { create } from 'zustand';
import { AppStore } from './types';
import { createRepositorySlice } from './repositorySlice';
import { createSelectionSlice } from './selectionSlice';
import { createDialogSlice } from './dialogSlice';
import { createSettingsSlice } from './settingsSlice';
import { createGitHubSlice } from './githubSlice';
import { createStatusSlice } from './statusSlice';

export const useAppStore = create<AppStore>()((...a) => ({
  ...createRepositorySlice(...a),
  ...createSelectionSlice(...a),
  ...createDialogSlice(...a),
  ...createSettingsSlice(...a),
  ...createGitHubSlice(...a),
  ...createStatusSlice(...a),
}));
