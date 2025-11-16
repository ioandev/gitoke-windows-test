import { StateCreator } from 'zustand';
import { AppStore, SettingsSlice } from './types';

export const createSettingsSlice: StateCreator<AppStore, [], [], SettingsSlice> = (set) => ({
  hashLength: (() => {
    const stored = localStorage.getItem('hashLength');
    return stored ? parseInt(stored) : 10;
  })(),
  autoCdEnabled: (() => {
    const stored = localStorage.getItem('terminalAutoCd');
    return stored === null ? true : stored === 'true';
  })(),
  showRelativeTime: (() => {
    const stored = localStorage.getItem('showRelativeTime');
    return stored === null ? true : stored === 'true';
  })(),
  showEmailColumn: (() => {
    const stored = localStorage.getItem('showEmailColumn');
    return stored === null ? false : stored === 'true';
  })(),

  setHashLength: (length) => set({ hashLength: length }),
  setAutoCdEnabled: (enabled) => set({ autoCdEnabled: enabled }),
  setShowRelativeTime: (show) => set({ showRelativeTime: show }),
  setShowEmailColumn: (show) => set({ showEmailColumn: show }),
});
