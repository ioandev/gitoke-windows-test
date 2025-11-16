import { useState, useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { gitService } from "../services/gitService";
import "./CloneFromGitHubDialog.css";

interface CloneFromURLDialogProps {
  onClose: () => void;
  onSuccess: (repoPath: string) => void;
}

export function CloneFromURLDialog({
  onClose,
  onSuccess,
}: CloneFromURLDialogProps) {
  const [url, setUrl] = useState<string>("");
  const [folderName, setFolderName] = useState<string>("");
  const [parentPath, setParentPath] = useState<string>("");
  const [recentFolders, setRecentFolders] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // Load recent folders on mount
  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      // Wait for next frame to ensure dialog is rendered
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (cancelled) return;
      await loadRecentFolders();
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-extract folder name from URL when URL changes
  useEffect(() => {
    if (url.trim()) {
      const extractedName = extractRepoName(url);
      if (extractedName) {
        setFolderName(extractedName);
      }
    }
  }, [url]);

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

  function extractRepoName(gitUrl: string): string {
    try {
      // Remove trailing .git if present
      let cleanUrl = gitUrl.trim().replace(/\.git$/, "");

      // Extract the last part of the path
      const parts = cleanUrl.split("/");
      const lastPart = parts[parts.length - 1];

      // For SSH URLs like git@github.com:user/repo
      if (lastPart.includes(":")) {
        const colonParts = lastPart.split(":");
        const repoPath = colonParts[colonParts.length - 1];
        const repoParts = repoPath.split("/");
        return repoParts[repoParts.length - 1];
      }

      return lastPart;
    } catch {
      return "";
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
    if (!url.trim()) {
      setError("Please enter a Git URL");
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
      const fullPath = await gitService.cloneRepositoryFromUrl(url.trim(), parentPath, folderName);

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

  const canClone = url.trim() && folderName.trim() && parentPath.trim() && !loading;

  return (
    <div className="dialog-overlay" onClick={onClose}>
      <div
        className="dialog clone-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-header">
          <h3>Clone from URL</h3>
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
          {/* Git URL Input */}
          <div className="form-group">
            <label htmlFor="git-url">Git URL:</label>
            <input
              id="git-url"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/user/repo.git or git@github.com:user/repo.git"
              disabled={loading}
              autoFocus
            />
            <p className="hint">
              Enter an HTTPS or SSH Git URL
            </p>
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
