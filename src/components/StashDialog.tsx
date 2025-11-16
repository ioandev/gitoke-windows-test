import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import "./StashDialog.css";

interface StashDialogProps {
  repoPath: string;
  onClose: () => void;
  onStashCreated: () => void;
  stagedFilesCount: number;
  unstagedFilesCount: number;
}

export function StashDialog({
  repoPath,
  onClose,
  onStashCreated,
  stagedFilesCount,
  unstagedFilesCount
}: StashDialogProps) {
  const [message, setMessage] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string>("");

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isCreating) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCreating, onClose]);

  async function handleCreate() {
    // Check if there are any changes to stash
    if (stagedFilesCount === 0 && unstagedFilesCount === 0) {
      setError("No changes to stash");
      return;
    }

    setIsCreating(true);
    setError("");

    try {
      // Get the stash preference setting
      const stashStagedOnly = localStorage.getItem("stashStagedOnly") === "true";

      // Determine what to stash based on settings and available files
      let stagedOnly = false;
      if (stashStagedOnly && stagedFilesCount > 0) {
        stagedOnly = true;
      }

      await gitService.createStash(
        repoPath,
        message.trim() || null,
        stagedOnly,
        null
      );

      onStashCreated();
      onClose();
    } catch (err) {
      setError(`Failed to create stash: ${err}`);
      setIsCreating(false);
    }
  }

  function handleKeyPress(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      handleCreate();
    }
  }

  // Determine what will be stashed
  const stashStagedOnly = localStorage.getItem("stashStagedOnly") === "true";
  let willStash = "";
  if (stashStagedOnly && stagedFilesCount > 0) {
    willStash = `${stagedFilesCount} staged file${stagedFilesCount !== 1 ? "s" : ""}`;
  } else if (stagedFilesCount > 0 || unstagedFilesCount > 0) {
    const total = stagedFilesCount + unstagedFilesCount;
    willStash = `${total} file${total !== 1 ? "s" : ""} (all changes)`;
  }

  return (
    <div className="stash-overlay" onClick={onClose}>
      <div className="stash-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="stash-header">
          <h3>Create Stash</h3>
          <button className="close-btn" onClick={onClose} disabled={isCreating}>
            ✕
          </button>
        </div>

        {error && <div className="stash-error">{error}</div>}

        <div className="stash-content">
          {willStash && (
            <div className="stash-info">
              Will stash: <strong>{willStash}</strong>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="stashMessage">Message (optional):</label>
            <input
              id="stashMessage"
              type="text"
              className="stash-input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={isCreating}
              placeholder="WIP on feature..."
              autoFocus
            />
          </div>

          <div className="stash-tips">
            <strong>Tip:</strong> You can configure whether to stash staged or all files in the Options window.
          </div>
        </div>

        <div className="stash-footer">
          <button className="cancel-btn" onClick={onClose} disabled={isCreating}>
            Cancel
          </button>
          <button
            className="create-btn"
            onClick={handleCreate}
            disabled={isCreating || (stagedFilesCount === 0 && unstagedFilesCount === 0)}
          >
            {isCreating ? "Creating..." : "Create Stash"}
          </button>
        </div>
      </div>
    </div>
  );
}
