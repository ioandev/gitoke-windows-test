import { invoke } from "@tauri-apps/api/core";

export const settingsService = {
  getAnonymizeCommits: () => invoke<boolean>("get_anonymize_commits"),

  setAnonymizeCommits: (anonymize: boolean) => invoke("set_anonymize_commits", { anonymize }),

  checkSshAgent: () => invoke<{ running: boolean; keys: string[] }>("check_ssh_agent"),
};
