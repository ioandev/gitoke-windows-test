import { useState, useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { githubService } from "../services/githubService";
import { gitService } from "../services/gitService";
import { GitHubRepo } from "../types";
import { GitHubAccount } from "../stores/types";
import "./CloneFromGitHubDialog.css";

interface CloneFromGitHubDialogProps {
  onClose: () => void;
  onSuccess: (repoPath: string) => void;
  preloadedAccounts?: GitHubAccount[];
}

export function CloneFromGitHubDialog({
  onClose,
  onSuccess,
  preloadedAccounts,
}: CloneFromGitHubDialogProps) {
  const [accounts, setAccounts] = useState<GitHubAccount[]>(preloadedAccounts || []);
  const [selectedAccount, setSelectedAccount] = useState<string>(() => {
    return preloadedAccounts && preloadedAccounts.length > 0 ? preloadedAccounts[0].id : "";
  });
  const [filterText, setFilterText] = useState<string>("");
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [filteredRepos, setFilteredRepos] = useState<GitHubRepo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [folderName, setFolderName] = useState<string>("");
  const [parentPath, setParentPath] = useState<string>("");
  const [recentFolders, setRecentFolders] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingRepos, setLoadingRepos] = useState<boolean>(false);
  const [loadingAccounts, setLoadingAccounts] = useState<boolean>(!preloadedAccounts);
  const [error, setError] = useState<string>("");

  // Load GitHub accounts on mount - only if not preloaded
  // Wrap in async function to prevent blocking
  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      // Wait for next frame to ensure dialog is rendered
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (cancelled) return;

      if (!preloadedAccounts) {
        await loadAccounts();
      }
      if (cancelled) return;
      await loadRecentFolders();
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, [preloadedAccounts]);

  // Load repositories when account is selected
  useEffect(() => {
    if (selectedAccount) {
      loadRepositories();
    } else {
      setRepos([]);
      setFilteredRepos([]);
      setLoadingRepos(false);
    }
  }, [selectedAccount]);

  // Filter repositories whenever filterText or repos change
  useEffect(() => {
    if (filterText.trim() === "") {
      setFilteredRepos(repos);
    } else {
      const filter = filterText.toLowerCase();
      const filtered = repos.filter(
        (repo) =>
          repo.name.toLowerCase().includes(filter) ||
          repo.full_name.toLowerCase().includes(filter) ||
          (repo.description && repo.description.toLowerCase().includes(filter))
      );
      setFilteredRepos(filtered);
    }
  }, [filterText, repos]);

  // Update folder name when repo is selected
  useEffect(() => {
    if (selectedRepo) {
      setFolderName(selectedRepo.name);
    }
  }, [selectedRepo]);

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [loading, onClose]);

  async function loadAccounts() {
    setLoadingAccounts(true);
    try {
      const accountsList = await githubService.getAccounts();
      setAccounts(accountsList);
      if (accountsList.length > 0) {
        setSelectedAccount(accountsList[0].id);
      }
    } catch (err) {
      setError(`Failed to load GitHub accounts: ${err}`);
    } finally {
      setLoadingAccounts(false);
    }
  }

  async function loadRepositories() {
    setLoadingRepos(true);
    setError("");
    setSelectedRepo(null);
    try {
      const reposList = await githubService.fetchGithubRepos(selectedAccount);
      setRepos(reposList);
      setFilteredRepos(reposList);
    } catch (err) {
      setError(`Failed to load repositories: ${err}`);
      setRepos([]);
      setFilteredRepos([]);
    } finally {
      setLoadingRepos(false);
    }
  }

  function handleRefresh() {
    if (selectedAccount) {
      loadRepositories();
    }
  }

  async function loadRecentFolders() {
    try {
      const folders = await gitService.getRecentCloneFolders();
      setRecentFolders(folders);
    } catch (err) {
      // Ignore error if no recent folders exist yet
      console.error("Failed to load recent folders:", err);
    }
  }

  async function handleSelectFolder() {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Select Parent Folder",
      });
      if (selected && typeof selected === "string") {
        setParentPath(selected);
      }
    } catch (err) {
      setError(`Failed to select folder: ${err}`);
    }
  }

  async function handleRemoveRecentFolder(folder: string) {
    try {
      await gitService.removeRecentCloneFolder(folder);
      setRecentFolders(recentFolders.filter((f) => f !== folder));
    } catch (err) {
      setError(`Failed to remove folder: ${err}`);
    }
  }

  async function handleClone() {
    if (!selectedRepo) {
      setError("Please select a repository");
      return;
    }
    if (!folderName.trim()) {
      setError("Please enter a folder name");
      return;
    }
    if (!parentPath.trim()) {
      setError("Please select a parent folder");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const fullPath = await gitService.cloneGithubRepository(
        selectedAccount,
        selectedRepo.clone_url,
        parentPath,
        folderName
      );

      // Save to recent folders
      await gitService.saveRecentCloneFolder(parentPath);

      onSuccess(fullPath);
      onClose();
    } catch (err) {
      setError(`Failed to clone repository: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  const canClone =
    selectedRepo && folderName.trim() && parentPath.trim() && !loading;

  return (
    <div className="dialog-overlay" onClick={onClose}>
      <div
        className="dialog clone-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-header">
          <h3>Clone from GitHub</h3>
          <button
            className="close-btn"
            onClick={onClose}
            disabled={loading}
          >
            ×
          </button>
        </div>

        {error && <div className="dialog-error">{error}</div>}

        <div className="dialog-content">
          {/* GitHub Account Selection */}
          <div className="form-group">
            <label htmlFor="account-select">GitHub Account:</label>
            {loadingAccounts ? (
              <div className="loading-accounts">
                <div className="small-spinner"></div>
                <span>Loading accounts...</span>
              </div>
            ) : accounts.length === 0 ? (
              <div className="no-accounts">
                <p>No GitHub accounts connected.</p>
                <p className="hint">
                  Please configure a GitHub account in the repository settings first.
                </p>
              </div>
            ) : (
              <select
                id="account-select"
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                disabled={loading || loadingRepos}
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.username}
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedAccount && (
            <>
              {/* Filter Input with Refresh Button */}
              <div className="form-group">
                <label htmlFor="filter-input">Filter Repositories:</label>
                <div className="filter-input-group">
                  <input
                    id="filter-input"
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Type to filter..."
                    disabled={loading || loadingRepos}
                    autoFocus
                  />
                  <button
                    className="refresh-btn"
                    onClick={handleRefresh}
                    disabled={loading || loadingRepos}
                    title="Refresh repositories"
                  >
                    ↻
                  </button>
                </div>
              </div>

              {/* Repository List */}
              <div className="form-group">
                <label>Select Repository:</label>
                <div className="repo-list-container">
                  {loadingRepos && (
                    <div className="loading-overlay">
                      <div className="spinner"></div>
                      <div className="loading-text">Loading repositories...</div>
                    </div>
                  )}
                  {!loadingRepos && filteredRepos.length === 0 ? (
                    <div className="no-repos">
                      {repos.length === 0
                        ? "No repositories found"
                        : "No repositories match the filter"}
                    </div>
                  ) : (
                    <div className="repo-list">
                      {filteredRepos.map((repo) => (
                        <div
                          key={repo.full_name}
                          className={`repo-item ${
                            selectedRepo?.full_name === repo.full_name
                              ? "selected"
                              : ""
                          }`}
                          onClick={() => !loadingRepos && setSelectedRepo(repo)}
                        >
                          <div className="repo-name">
                            {repo.name}
                            {repo.private && (
                              <span className="private-badge">Private</span>
                            )}
                          </div>
                          {repo.description && (
                            <div className="repo-description">
                              {repo.description}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Folder Name Input */}
              <div className="form-group">
                <label htmlFor="folder-name">Folder Name:</label>
                <input
                  id="folder-name"
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="Repository folder name"
                  disabled={loading}
                />
              </div>

              {/* Parent Path Input with Select Button */}
              <div className="form-group">
                <label htmlFor="parent-path">Clone To (Parent Folder):</label>
                <div className="path-input-group">
                  <input
                    id="parent-path"
                    type="text"
                    value={parentPath}
                    onChange={(e) => setParentPath(e.target.value)}
                    placeholder="Select or enter parent folder path"
                    disabled={loading}
                  />
                  <button
                    className="select-folder-btn"
                    onClick={handleSelectFolder}
                    disabled={loading}
                  >
                    Browse...
                  </button>
                </div>
              </div>

              {/* Recent Folders */}
              {recentFolders.length > 0 && (
                <div className="form-group">
                  <label>Recent Folders:</label>
                  <div className="recent-folders">
                    {recentFolders.map((folder) => (
                      <div key={folder} className="recent-folder-item">
                        <button
                          className="folder-btn"
                          onClick={() => setParentPath(folder)}
                          disabled={loading}
                          title={folder}
                        >
                          {folder}
                        </button>
                        <button
                          className="remove-btn"
                          onClick={() => handleRemoveRecentFolder(folder)}
                          disabled={loading}
                          title="Remove from recent"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="dialog-footer">
          <button
            className="cancel-btn"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            className="action-btn"
            onClick={handleClone}
            disabled={!canClone}
          >
            {loading ? "Cloning..." : "Clone"}
          </button>
        </div>
      </div>
    </div>
  );
}
