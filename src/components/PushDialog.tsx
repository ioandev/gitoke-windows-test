import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import "./PushDialog.css";

interface PushDialogProps {
  repoPath: string;
  onClose: () => void;
  onPushSuccess: () => void;
}

export function PushDialog({ repoPath, onClose, onPushSuccess }: PushDialogProps) {
  const [loading, setLoading] = useState(true);
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState<string>("");
  const [localBranch, setLocalBranch] = useState<string>("");
  const [remoteBranch, setRemoteBranch] = useState<string>("");
  const [remoteName, setRemoteName] = useState<string>("");
  const [isNewBranch, setIsNewBranch] = useState<boolean>(false);
  const [availableRemotes, setAvailableRemotes] = useState<string[]>([]);
  const [forcePush, setForcePush] = useState<boolean>(false);

  useEffect(() => {
    loadPushInfo();
  }, []);

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pushing) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [pushing, onClose]);

  async function openOptions() {
    try {
      const optionsWindow = new WebviewWindow("options", {
        url: "options.html",
        title: "Options",
        width: 1200,
        height: 900,
        center: true,
      });
      
      await optionsWindow.once("tauri://created", () => {
        console.log("Options window created");
      });
      
      await optionsWindow.once("tauri://error", (e) => {
        console.error("Error creating options window:", e);
      });
    } catch (err) {
      console.error("Failed to open options window:", err);
    }
  }

  async function loadPushInfo() {
    setLoading(true);
    setError("");
    try {
      const [info, remotes] = await Promise.all([
        gitService.getPushInfo(repoPath),
        gitService.listRemotes(repoPath),
      ]);
      setLocalBranch(info.local_branch);
      setRemoteBranch(info.remote_branch);
      setRemoteName(info.remote_name);
      setIsNewBranch(info.is_new_branch);
      setAvailableRemotes(remotes);
    } catch (err) {
      const errorMsg = `${err}`;
      console.error("Failed to load push info:", err);
      console.error("Error details:", errorMsg);
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  }

  async function handlePush() {
    console.log("Setting pushing state to true...");
    setPushing(true);
    setError("");
    setSuccess("");
    
    console.log("Starting push operation...");
    try {
      const result = await gitService.pushToRemote(
        repoPath,
        remoteName,
        remoteBranch,
        forcePush,
        isNewBranch
      );
      console.log("Push completed successfully:", result);
      setSuccess(result);
      setTimeout(() => {
        onPushSuccess();
        onClose();
      }, 1500);
    } catch (err) {
      const errorMsg = `${err}`;
      console.error("Push failed:", err);
      console.error("Error details:", errorMsg);
      setError(errorMsg);
    } finally {
      setPushing(false);
      console.log("Push state reset");
    }
  }

  console.log("PushDialog render - pushing:", pushing, "loading:", loading, "error:", error, "success:", success);

  return (
    <div className="dialog-overlay" onClick={pushing ? undefined : onClose}>
      <div className="dialog-content push-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h2>Push to Remote</h2>
          <button className="close-btn" onClick={onClose} disabled={pushing}>
            ×
          </button>
        </div>

        <div className="dialog-body">
          {loading && <div className="loading-message">Loading branch information...</div>}

          {error && !loading && (
            <div className="error-message">
              <strong>Error:</strong> {error}
              {error.toLowerCase().includes("authentication") && (
                <div className="error-help">
                  <p>This usually means your SSH keys are not configured or not available to the SSH agent.</p>
                  <button className="options-link" onClick={openOptions}>
                    Open Options to configure SSH
                  </button>
                </div>
              )}
            </div>
          )}

          {success && (
            <div className="success-message">
              <strong>Success!</strong> {success}
            </div>
          )}

          {pushing && !success && !error && (
            <div className="pushing-progress">
              <div className="spinner"></div>
              <p className="pushing-text">Pushing to remote...</p>
              <p className="pushing-hint">This may take a moment depending on your network speed</p>
            </div>
          )}

          {!loading && !error && !success && !pushing && (
            <div className="push-confirmation">
              {isNewBranch && (
                <div className="new-branch-warning">
                  <span className="warning-icon">⚠️</span>
                  <span>This will create a new branch on the remote</span>
                </div>
              )}
              
              <p className="confirmation-text">
                {isNewBranch 
                  ? "Create and push new branch to remote?" 
                  : "Are you sure you want to push?"
                }
              </p>
              
              <div className="branch-info">
                <div className="branch-item">
                  <span className="branch-label">Local:</span>
                  <span className="branch-name">{localBranch}</span>
                </div>
                <div className="arrow">→</div>
                <div className="branch-item remote-target">
                  <div className="remote-selector">
                    <span className="branch-label">Remote:</span>
                    <select
                      className="remote-select"
                      value={remoteName}
                      onChange={(e) => setRemoteName(e.target.value)}
                      disabled={pushing}
                    >
                      {availableRemotes.map((remote) => (
                        <option key={remote} value={remote}>
                          {remote}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="branch-selector">
                    <span className="branch-label">Branch:</span>
                    <input
                      type="text"
                      className="branch-name-input"
                      value={remoteBranch}
                      onChange={(e) => setRemoteBranch(e.target.value)}
                      placeholder="Remote branch name"
                      disabled={pushing}
                    />
                  </div>
                </div>
              </div>

              <div className="force-push-option">
                <label className="force-push-label">
                  <input
                    type="checkbox"
                    checked={forcePush}
                    onChange={(e) => setForcePush(e.target.checked)}
                    disabled={pushing}
                  />
                  <span>Force push</span>
                </label>
                {forcePush && (
                  <div className="force-push-warning">
                    ⚠️ Force push will overwrite remote history. Use with caution!
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {!loading && !error && !success && !pushing && (
          <div className="dialog-footer">
            <button className="cancel-btn" onClick={onClose} disabled={pushing}>
              Cancel
            </button>
            <button className="push-btn" onClick={handlePush} disabled={pushing}>
              {pushing ? "Pushing..." : "Push"}
            </button>
          </div>
        )}

        {!loading && error && (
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
