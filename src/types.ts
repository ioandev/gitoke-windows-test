export interface GitCommit {
  hash: string;
  message: string;
  author: string;
  email: string;
  timestamp: number;
  branches: string[];
  parents: string[];
  children: string[];
  column: number;
  routes: Route[];
}

export interface Route {
  from: number;
  to: number;
}

export interface FileChange {
  path: string;
  status: string; // "added", "modified", "deleted", "renamed"
  old_path?: string; // For renamed files
}

export interface DiffLine {
  line_type: string; // "context", "addition", "deletion", "header"
  content: string;
  old_line_num?: number;
  new_line_num?: number;
}

export interface FileDiff {
  path: string;
  old_path?: string;
  status: string;
  lines: DiffLine[];
}

export interface ConflictFile {
  path: string;
  status: string; // "conflicted"
}

export interface BranchStatus {
  ahead: number;
  behind: number;
}

export interface GitStash {
  index: number;
  message: string;
  oid: string;
  timestamp: number;
}

export interface PushInfo {
  local_branch: string;
  remote_branch: string;
  remote_name: string;
  has_upstream: boolean;
  is_new_branch: boolean;
}

export interface AvailableShell {
  name: string;
  command: string;
  available: boolean;
}

export interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export interface OAuthToken {
  access_token: string;
  token_type: string;
  scope: string;
  expires_at?: number;
}

export interface GitHubRepo {
  name: string;
  full_name: string;
  clone_url: string;
  description: string | null;
  private: boolean;
  updated_at: string;
}
