import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { GitCommit } from "../types";
import "./MergeBranchDialog.css";

interface MergeBranchDialogProps {
  repoPath: string;
  commit: GitCommit;
  currentBranch: string;
  onClose: () => void;
  onMergeSuccess: () => void;
}

export function MergeBranchDialog({ repoPath, commit, currentBranch, onClose, onMergeSuccess }: MergeBranchDialogProps) {
  const [mergeMode, setMergeMode] = useState<"ff" | "no-ff">("ff"); // fast-forward or always create merge commit
  const [doNotCommit, setDoNotCommit] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [squash, setSquash] = useState(false);
  const [allowUnrelatedHistories, setAllowUnrelatedHistories] = useState(false);
  const [addLogMessages, setAddLogMessages] = useState(false);
  const [customMessage, setCustomMessage] = useState(false);
  const [mergeMessage, setMergeMessage] = useState("");
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState<string>("");

  // Get the first branch from the commit (assuming it's on a different branch)
  const sourceBranch = commit.branches[0] || "unknown";

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isMerging) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMerging, onClose]);

  async function handleMerge() {
    setIsMerging(true);
    setError("");

    try {
      // Determine autoCommit based on doNotCommit checkbox
      const autoCommit = !doNotCommit;
      
      // Determine fast_forward setting
      // mergeMode: "ff" means allow fast-forward (true), "no-ff" means force merge commit (false)
      const fastForward = mergeMode === "ff" ? true : false;
      
      const result = await gitService.mergeBranch(
        repoPath,
        sourceBranch,
        squash,
        autoCommit,
        fastForward,
        allowUnrelatedHistories,
        customMessage ? mergeMessage : null
      );
      
      console.log(result);
      onMergeSuccess();
      onClose();
    } catch (err) {
      setError(`Failed to merge: ${err}`);
      setIsMerging(false);
    }
  }

  return (
    <div className="merge-dialog-overlay" onClick={onClose}>
      <div className="merge-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="merge-dialog-header">
          <h3>Merge</h3>
          <button className="close-btn" onClick={onClose} disabled={isMerging}>
            ✕
          </button>
        </div>

        {error && <div className="merge-error">{error}</div>}

        <div className="merge-dialog-content">
          <div className="merge-info">
            <p>
              <strong>Merge branch:</strong> {sourceBranch}
            </p>
            <p>
              <strong>Into current branch:</strong> {currentBranch}
            </p>
          </div>

          <div className="merge-options">
            <label className="radio-option">
              <input
                type="radio"
                name="mergeMode"
                checked={mergeMode === "ff"}
                onChange={() => setMergeMode("ff")}
                disabled={isMerging}
              />
              <span>Keep a single branch line if possible (fast forward)</span>
            </label>

            <label className="radio-option">
              <input
                type="radio"
                name="mergeMode"
                checked={mergeMode === "no-ff"}
                onChange={() => setMergeMode("no-ff")}
                disabled={isMerging}
              />
              <span>Always create a new merge commit</span>
            </label>

            <label className="checkbox-option-simple">
              <input
                type="checkbox"
                checked={doNotCommit}
                onChange={(e) => setDoNotCommit(e.target.checked)}
                disabled={isMerging}
              />
              <span>Do not commit</span>
            </label>

            <label className="checkbox-option-simple">
              <input
                type="checkbox"
                checked={showAdvanced}
                onChange={(e) => setShowAdvanced(e.target.checked)}
                disabled={isMerging}
              />
              <span>Show advanced options</span>
            </label>

            {showAdvanced && (
              <div className="advanced-options">
                <label className="checkbox-option-simple indent">
                  <input
                    type="checkbox"
                    checked={squash}
                    onChange={(e) => setSquash(e.target.checked)}
                    disabled={isMerging}
                  />
                  <span>Squash commits</span>
                </label>

                <label className="checkbox-option-simple indent">
                  <input
                    type="checkbox"
                    checked={allowUnrelatedHistories}
                    onChange={(e) => setAllowUnrelatedHistories(e.target.checked)}
                    disabled={isMerging}
                  />
                  <span>Allow unrelated histories</span>
                </label>

                <label className="checkbox-option-simple indent">
                  <input
                    type="checkbox"
                    checked={addLogMessages}
                    onChange={(e) => setAddLogMessages(e.target.checked)}
                    disabled={isMerging}
                  />
                  <span>Add log messages</span>
                </label>

                <label className="checkbox-option-simple indent">
                  <input
                    type="checkbox"
                    checked={customMessage}
                    onChange={(e) => setCustomMessage(e.target.checked)}
                    disabled={isMerging}
                  />
                  <span>Specify merge message</span>
                </label>

                {customMessage && (
                  <textarea
                    className="merge-message-input"
                    placeholder="Enter merge message..."
                    value={mergeMessage}
                    onChange={(e) => setMergeMessage(e.target.value)}
                    disabled={isMerging}
                    rows={4}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        <div className="merge-dialog-footer">
          <button className="cancel-btn" onClick={onClose} disabled={isMerging}>
            Cancel
          </button>
          <button className="merge-btn" onClick={handleMerge} disabled={isMerging}>
            {isMerging ? "Merging..." : "Merge"}
          </button>
        </div>
      </div>
    </div>
  );
}
