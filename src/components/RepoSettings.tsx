import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import "./RepoSettings.css";

interface RepoSettingsProps {
  repoPath: string;
  onClose: () => void;
}

export function RepoSettings({ repoPath, onClose }: RepoSettingsProps) {
  const [remotes, setRemotes] = useState<string[]>([]);
  const [selectedRemote, setSelectedRemote] = useState<string>("origin");
  const [remoteUrl, setRemoteUrl] = useState<string>("");
  const [newUrl, setNewUrl] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState<string>("");

  useEffect(() => {
    loadRemotes();
  }, []);

  useEffect(() => {
    if (selectedRemote) {
      loadRemoteUrl(selectedRemote);
    }
  }, [selectedRemote]);

  async function loadRemotes() {
    setLoading(true);
    setError("");
    try {
      const remoteList = await gitService.listRemotes(repoPath);
      setRemotes(remoteList);

      if (remoteList.length > 0) {
        // Default to 'origin' if it exists, otherwise first remote
        const defaultRemote = remoteList.includes("origin") ? "origin" : remoteList[0];
        setSelectedRemote(defaultRemote);
      }
    } catch (err) {
      setError(`Failed to load remotes: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  async function loadRemoteUrl(remoteName: string) {
    setError("");
    setSuccess("");
    try {
      const url = await gitService.getRemoteUrl(repoPath, remoteName);
      setRemoteUrl(url);
      setNewUrl(url);
    } catch (err) {
      setError(`Failed to load remote URL: ${err}`);
    }
  }

  async function handleSave() {
    if (newUrl === remoteUrl) {
      setError("URL hasn't changed");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const result = await gitService.setRemoteUrl(repoPath, selectedRemote, newUrl);
      setSuccess(result);
      setRemoteUrl(newUrl);
    } catch (err) {
      setError(`Failed to update remote URL: ${err}`);
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setNewUrl(remoteUrl);
    setError("");
    setSuccess("");
  }

  return (
    <div className="dialog-overlay" onClick={onClose}>
      <div className="dialog-content repo-settings-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h2>Repository Settings</h2>
          <button className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="dialog-body">
          {loading && <div className="loading-message">Loading repository settings...</div>}

          {error && <div className="error-message">{error}</div>}
          {success && <div className="success-message">{success}</div>}

          {!loading && (
            <div className="settings-content">
              <div className="setting-section">
                <h3>Remote Configuration</h3>

                {remotes.length === 0 ? (
                  <p className="no-remotes-message">No remotes configured for this repository.</p>
                ) : (
                  <>
                    <div className="setting-group">
                      <label htmlFor="remote-select">Remote:</label>
                      <select
                        id="remote-select"
                        value={selectedRemote}
                        onChange={(e) => setSelectedRemote(e.target.value)}
                        className="remote-select"
                      >
                        {remotes.map((remote) => (
                          <option key={remote} value={remote}>
                            {remote}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="setting-group">
                      <label htmlFor="remote-url">URL:</label>
                      <input
                        id="remote-url"
                        type="text"
                        value={newUrl}
                        onChange={(e) => setNewUrl(e.target.value)}
                        className="url-input"
                        placeholder="https://github.com/user/repo.git"
                      />
                      <p className="setting-hint">
                        Current: <code>{remoteUrl}</code>
                      </p>
                    </div>

                    <div className="url-examples">
                      <p className="examples-title">Common URL formats:</p>
                      <ul>
                        <li><code>https://github.com/username/repository.git</code> (HTTPS)</li>
                        <li><code>git@github.com:username/repository.git</code> (SSH)</li>
                      </ul>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {!loading && remotes.length > 0 && (
          <div className="dialog-footer">
            <button
              className="cancel-btn"
              onClick={handleReset}
              disabled={saving || newUrl === remoteUrl}
            >
              Reset
            </button>
            <button
              className="save-btn"
              onClick={handleSave}
              disabled={saving || newUrl === remoteUrl || !newUrl.trim()}
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        )}

        {!loading && remotes.length === 0 && (
          <div className="dialog-footer">
            <button className="cancel-btn" onClick={onClose}>
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
