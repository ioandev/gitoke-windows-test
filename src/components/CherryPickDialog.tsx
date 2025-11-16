import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { GitCommit } from "../types";
import "./CherryPickDialog.css";

interface CherryPickDialogProps {
  repoPath: string;
  commit: GitCommit;
  currentBranch: string;
  onClose: () => void;
  onCherryPickSuccess: () => void;
}

export function CherryPickDialog({
  repoPath,
  commit,
  currentBranch,
  onClose,
  onCherryPickSuccess,
}: CherryPickDialogProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [autoCommit, setAutoCommit] = useState(false);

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

  async function handleCherryPick() {
    setLoading(true);
    setError("");
    try {
      const message = await gitService.cherryPickCommit(repoPath, commit.hash, autoCommit);
      console.log(message);
      onCherryPickSuccess();
      onClose();
    } catch (err) {
      setError(`Failed to cherry-pick: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="dialog-overlay" onClick={onClose}>
      <div className="dialog cherry-pick-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h3>Cherry-Pick Commit</h3>
          <button className="close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="dialog-content">
          <p>
            Cherry-pick commit <strong>{commit.hash}</strong> onto branch <strong>{currentBranch}</strong>?
          </p>
          <div className="commit-info">
            <div className="info-row">
              <strong>Message:</strong> {commit.message}
            </div>
            <div className="info-row">
              <strong>Author:</strong> {commit.author}
            </div>
          </div>
          <p className="warning-text">
            This will apply the changes from this commit to your current branch.
            {commit.parents.length > 1 && " Note: This is a merge commit, which may cause conflicts."}
          </p>
          
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={autoCommit}
              onChange={(e) => setAutoCommit(e.target.checked)}
              disabled={loading}
            />
            Automatically create commit
          </label>
          
          {error && <div className="error">{error}</div>}
        </div>

        <div className="dialog-footer">
          <button className="cancel-btn" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button className="confirm-btn" onClick={handleCherryPick} disabled={loading}>
            {loading ? "Cherry-picking..." : "Cherry-Pick"}
          </button>
        </div>
      </div>
    </div>
  );
}
