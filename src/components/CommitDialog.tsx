import { useState, useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { StagingPanel } from "./StagingPanel";
import { ConflictResolutionDialog } from "./ConflictResolutionDialog";
import { gitService } from "../services/gitService";

interface CommitDialogProps {
  repoPath: string;
  onClose: () => void;
  onCommitSuccess: () => void;
  conflictCount: number;
  onStashCreated?: () => void;
}

export function CommitDialog({ repoPath, onClose, onCommitSuccess, conflictCount, onStashCreated }: CommitDialogProps) {
  const [committing, setCommitting] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [showConflictDialog, setShowConflictDialog] = useState(false);
  const [stagedFilesCount, setStagedFilesCount] = useState(0);
  const [showEmptyCommitConfirmation, setShowEmptyCommitConfirmation] = useState(false);

  useEffect(() => {
    async function checkConflicts() {
      try {
        const count = await gitService.getConflictCount(repoPath);

        if (count > 0) {
          setShowConflictDialog(true);
        } else {
          loadMergeMessage();
        }
      } catch (err) {
        console.error("Failed to check conflicts:", err);
        if (conflictCount > 0) {
          setShowConflictDialog(true);
        } else {
          loadMergeMessage();
        }
      }
    }

    checkConflicts();
  }, [repoPath, conflictCount]);

  useEffect(() => {
    async function loadStagedCount() {
      try {
        const stagedFiles = await gitService.getStagedFiles(repoPath);
        setStagedFilesCount(stagedFiles.length);
      } catch (err) {
        console.error("Failed to get staged files:", err);
        setStagedFilesCount(0);
      }
    }

    loadStagedCount();

    const unlistenFileChanges = listen<number>("file-changes-count", () => {
      loadStagedCount();
    });

    const unlistenConflictCount = listen<number>("conflict-count", () => {
      loadStagedCount();
    });

    return () => {
      unlistenFileChanges.then(fn => fn());
      unlistenConflictCount.then(fn => fn());
    };
  }, [repoPath]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (showEmptyCommitConfirmation) {
          handleCancelEmptyCommit();
        } else if (!committing) {
          onClose();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showEmptyCommitConfirmation, committing, onClose]);

  async function loadMergeMessage() {
    try {
      const isMerging = await gitService.isMerging(repoPath);
      if (isMerging) {
        try {
          const mergeMsg = await gitService.getMergeMessage(repoPath);
          if (mergeMsg && !title) {
            setTitle(mergeMsg);
          }
        } catch (err) {
          console.error("Failed to load merge message:", err);
        }
      }
    } catch (err) {
      console.error("Failed to check merge state:", err);
    }
  }

  async function handleCommit() {
    if (!title.trim()) {
      setError("Commit title is required");
      return;
    }

    if (stagedFilesCount === 0) {
      setShowEmptyCommitConfirmation(true);
      return;
    }

    await performCommit();
  }

  async function performCommit(_allowEmpty: boolean = false) {
    setCommitting(true);
    setError("");
    try {
      await gitService.commitChanges(repoPath, title.trim(), description.trim());
      onCommitSuccess();
      onClose();
    } catch (err) {
      setError(`Failed to commit: ${err}`);
    } finally {
      setCommitting(false);
    }
  }

  function handleCancelEmptyCommit() {
    setShowEmptyCommitConfirmation(false);
  }

  function handleConfirmEmptyCommit() {
    setShowEmptyCommitConfirmation(false);
    performCommit(true);
  }

  async function handleRevertFile(filePath: string, isStaged: boolean) {
    try {
      await gitService.revertFileChanges(repoPath, filePath, isStaged);
    } catch (err) {
      setError(`Failed to revert file: ${err}`);
    }
  }

  async function handleIgnoreFile(filePath: string) {
    try {
      await gitService.addToGitignore(repoPath, filePath);
    } catch (err) {
      setError(`Failed to add to .gitignore: ${err}`);
    }
  }

  function handleConflictResolved() {
    setShowConflictDialog(false);
    loadMergeMessage();
  }

  function handleReadyToCommit() {
    onClose();
  }

  if (showConflictDialog) {
    return (
      <ConflictResolutionDialog
        repoPath={repoPath}
        onClose={onClose}
        onResolved={handleConflictResolved}
        onCompleteMerge={handleReadyToCommit}
      />
    );
  }

  if (showEmptyCommitConfirmation) {
    return (
      <div className="commit-dialog-overlay" onClick={handleCancelEmptyCommit}>
        <div
          className="commit-dialog"
          onClick={(e) => e.stopPropagation()}
          style={{
            maxWidth: '500px',
            height: 'auto',
            maxHeight: 'none'
          }}
        >
          <div className="commit-dialog-header">
            <h3>Warning: Empty Commit</h3>
            <button className="close-btn" onClick={handleCancelEmptyCommit}>
              x
            </button>
          </div>

          <div style={{ padding: '20px' }}>
            <p style={{ marginBottom: '16px', fontSize: '14px', lineHeight: '1.5' }}>
              You are about to create an empty commit with no staged files.
            </p>
            <p style={{ marginBottom: '0', fontSize: '14px', lineHeight: '1.5', color: '#666' }}>
              This will create a commit with the message "<strong>{title}</strong>" but no file changes.
            </p>
            <p style={{ marginTop: '16px', fontSize: '14px', lineHeight: '1.5', color: '#666' }}>
              Are you sure you want to continue?
            </p>
          </div>

          <div className="commit-dialog-footer">
            <button className="cancel-btn" onClick={handleCancelEmptyCommit}>
              Cancel
            </button>
            <button
              className="commit-submit-btn"
              onClick={handleConfirmEmptyCommit}
              disabled={committing}
              style={{ backgroundColor: '#f59e0b' }}
            >
              {committing ? "Committing..." : "Create Empty Commit"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="commit-dialog-overlay" onClick={onClose}>
      <div className="commit-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="commit-dialog-header">
          <h3>Commit Changes</h3>
          <button className="close-btn" onClick={onClose}>
            x
          </button>
        </div>

        {error && <div className="commit-error">{error}</div>}

        <div className="commit-dialog-content">
          <div className="commit-form">
            <div className="form-group">
              <label htmlFor="commit-title">Commit Title *</label>
              <input
                id="commit-title"
                type="text"
                className="commit-input"
                placeholder="Enter commit title..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={committing}
              />
            </div>

            <div className="form-group">
              <label htmlFor="commit-description">Description (optional)</label>
              <textarea
                id="commit-description"
                className="commit-textarea"
                placeholder="Enter commit description..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={committing}
                rows={4}
              />
            </div>
          </div>

          <StagingPanel
            repoPath={repoPath}
            onRevertFile={handleRevertFile}
            onIgnoreFile={handleIgnoreFile}
            onStashCreated={onStashCreated}
          />
        </div>

        <div className="commit-dialog-footer">
          <button className="cancel-btn" onClick={onClose} disabled={committing}>
            Cancel
          </button>
          <button
            className="commit-submit-btn"
            onClick={handleCommit}
            disabled={committing || !title.trim()}
          >
            {committing ? "Committing..." : "Commit"}
          </button>
        </div>
      </div>
    </div>
  );
}
