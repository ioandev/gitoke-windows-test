import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { GitCommit } from "../types";
import "./RevertDialog.css";

interface RevertDialogProps {
  repoPath: string;
  commit: GitCommit;
  onClose: () => void;
  onRevertSuccess: () => void;
}

export function RevertDialog({ repoPath, commit, onClose, onRevertSuccess }: RevertDialogProps) {
  const [autoCommit, setAutoCommit] = useState(false);
  const [isReverting, setIsReverting] = useState(false);
  const [error, setError] = useState<string>("");

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isReverting) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isReverting, onClose]);

  async function handleRevert() {
    setIsReverting(true);
    setError("");

    try {
      const result = await gitService.revertCommit(repoPath, commit.hash, autoCommit);

      console.log(result);
      onRevertSuccess();
      onClose();
    } catch (err) {
      setError(`Failed to revert: ${err}`);
      setIsReverting(false);
    }
  }

  return (
    <div className="revert-dialog-overlay" onClick={onClose}>
      <div className="revert-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="revert-dialog-header">
          <h3>Revert Commit</h3>
          <button className="close-btn" onClick={onClose} disabled={isReverting}>
            ✕
          </button>
        </div>

        {error && <div className="revert-error">{error}</div>}

        <div className="revert-dialog-content">
          <div className="revert-info">
            <p>
              <strong>Commit:</strong> {commit.hash}
            </p>
            <p>
              <strong>Message:</strong> {commit.message}
            </p>
            <p>
              <strong>Author:</strong> {commit.author}
            </p>
          </div>

          <div className="revert-description">
            <p>This will create a new commit that undoes the changes made in this commit.</p>
          </div>

          <div className="revert-options">
            <label className="checkbox-option-simple">
              <input
                type="checkbox"
                checked={autoCommit}
                onChange={(e) => setAutoCommit(e.target.checked)}
                disabled={isReverting}
              />
              <span>Automatically create a new commit</span>
            </label>
          </div>
        </div>

        <div className="revert-dialog-footer">
          <button className="cancel-btn" onClick={onClose} disabled={isReverting}>
            Cancel
          </button>
          <button className="revert-btn" onClick={handleRevert} disabled={isReverting}>
            {isReverting ? "Reverting..." : "Revert"}
          </button>
        </div>
      </div>
    </div>
  );
}
