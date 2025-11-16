import { invoke } from "@tauri-apps/api/core";
import { GitHubAccount } from "../stores/types";
import { DeviceCodeResponse, OAuthToken, GitHubRepo } from "../types";

export const githubService = {
  getAccounts: () => invoke<GitHubAccount[]>("get_github_accounts"),

  getRepoAccount: (repoPath: string) => invoke<GitHubAccount | null>("get_repo_github_account", { repoPath }),

  setRepoAccount: (repoPath: string, accountId: string | null) =>
    invoke("set_repo_github_account", { repoPath, accountId }),

  // OAuth (Device Code Flow)
  startGithubOauth: () => invoke<DeviceCodeResponse>("start_github_oauth"),

  pollGithubOauth: (deviceCode: string, interval: number) =>
    invoke<OAuthToken | null>("poll_github_oauth", { deviceCode, interval }),

  saveGithubAccount: (token: OAuthToken) => invoke<GitHubAccount>("save_github_account", { token }),

  removeGithubAccount: (accountId: string) => invoke("remove_github_account", { accountId }),

  // Repos
  fetchGithubRepos: (accountId: string) => invoke<GitHubRepo[]>("fetch_github_repos", { accountId }),
};
