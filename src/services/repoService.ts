import { invoke } from "@tauri-apps/api/core";

export const repoService = {
  getRecentRepos: () => invoke<string[]>("get_recent_repos"),

  getLastRepo: () => invoke<string | null>("get_last_repo"),

  saveRecentRepo: (repoPath: string) => invoke("save_recent_repo", { repoPath }),
};
