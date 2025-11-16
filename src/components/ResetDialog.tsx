import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { GitCommit } from "../types";
import "./ResetDialog.css";

interface ResetDialogProps {
  repoPath: string;
  commit: GitCommit;
  onClose: () => void;
  onResetSuccess: () => void;
}

type ResetMode = "soft" | "mixed" | "hard";

export function ResetDialog({ repoPath, commit, onClose, onResetSuccess }: ResetDialogProps) {
  const [selectedMode, setSelectedMode] = useState<ResetMode>("mixed");
  const [isResetting, setIsResetting] = useState(false);
  const [error, setError] = useState<string>("");

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isResetting) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isResetting, onClose]);

  async function handleReset() {
    if (!selectedMode) {
      setError("Please select a reset mode");
      return;
    }

    setIsResetting(true);
    setError("");

    try {
      await gitService.resetBranch(repoPath, commit.hash, selectedMode);
      onResetSuccess();
      onClose();
    } catch (err) {
      setError(`Failed to reset: ${err}`);
      setIsResetting(false);
    }
  }

  return (
    <div className="reset-dialog-overlay" onClick={onClose}>
      <div className="reset-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="reset-dialog-header">
          <h3>Reset branch 'main' to revision:</h3>
          <button className="close-btn" onClick={onClose} disabled={isResetting}>
            ✕
          </button>
        </div>

        {error && <div className="reset-error">{error}</div>}

        <div className="reset-dialog-content">
          <div className="reset-commit-info">
            <div className="reset-info-row">
              <strong>{commit.hash}</strong>
            </div>
            <div className="reset-info-row">
              <strong>x</strong>
            </div>
            <div className="reset-info-row">
              <span className="reset-label">Author:</span>
              <span>{commit.author}</span>
              <span className="reset-label">Commit date:</span>
              <span>{new Date(commit.timestamp * 1000).toLocaleString()}</span>
            </div>
            <div className="reset-info-row">
              <span className="reset-label">Tag(s):</span>
              <span>n/a</span>
            </div>
            <div className="reset-info-row">
              <span className="reset-label">Branch(es):</span>
              <span>{commit.branches.length > 0 ? commit.branches.join(", ") : "n/a"}</span>
            </div>
          </div>

          <div className="reset-type-section">
            <h4>Reset type</h4>
            
            <label className="reset-option">
              <input
                type="radio"
                name="resetMode"
                value="soft"
                checked={selectedMode === "soft"}
                onChange={() => setSelectedMode("soft")}
                disabled={isResetting}
              />
              <div className="reset-option-content soft">
                <strong>Soft: leave working directory and index untouched</strong>
              </div>
            </label>

            <label className="reset-option">
              <input
                type="radio"
                name="resetMode"
                value="mixed"
                checked={selectedMode === "mixed"}
                onChange={() => setSelectedMode("mixed")}
                disabled={isResetting}
              />
              <div className="reset-option-content mixed">
                <strong>Mixed: leave working directory untouched, reset index</strong>
              </div>
            </label>

            <label className="reset-option">
              <input
                type="radio"
                name="resetMode"
                value="hard"
                checked={selectedMode === "hard"}
                onChange={() => setSelectedMode("hard")}
                disabled={isResetting}
              />
              <div className="reset-option-content hard">
                <strong>Hard: reset working directory and index</strong>
                <div className="reset-warning">(discard ALL local changes, even uncommitted changes)</div>
              </div>
            </label>
          </div>
        </div>

        <div className="reset-dialog-footer">
          <button className="cancel-btn" onClick={onClose} disabled={isResetting}>
            Cancel
          </button>
          <button className="reset-submit-btn" onClick={handleReset} disabled={isResetting}>
            {isResetting ? "Resetting..." : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
