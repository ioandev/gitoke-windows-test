import { useState, useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { GitStash } from "../types";
import { ConflictResolutionDialog } from "./ConflictResolutionDialog";
import { gitService } from "../services/gitService";
import "./StashListDialog.css";

interface StashListDialogProps {
  repoPath: string;
  onClose: () => void;
  onStashApplied: () => void;
}

export function StashListDialog({
  repoPath,
  onClose,
  onStashApplied,
}: StashListDialogProps) {
  const [stashes, setStashes] = useState<GitStash[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [selectedStash, setSelectedStash] = useState<number | null>(null);
  const [stashFiles, setStashFiles] = useState<string[]>([]);
  const [showConflictDialog, setShowConflictDialog] = useState(false);

  // Load stashes on mount
  useEffect(() => {
    loadStashes();
  }, [repoPath]);

  // Listen for conflict events
  useEffect(() => {
    const unlistenConflict = listen<number>("conflict-count", (event) => {
      if (event.payload > 0) {
        setShowConflictDialog(true);
      }
    });

    return () => {
      unlistenConflict.then((fn) => fn());
    };
  }, []);

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !showConflictDialog) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showConflictDialog, onClose]);

  async function loadStashes() {
    setLoading(true);
    setError("");

    try {
      const result = await gitService.listStashes(repoPath);
      setStashes(result);
    } catch (err) {
      setError(`Failed to load stashes: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleApply(index: number) {
    setError("");

    try {
      await gitService.applyStash(repoPath, index);

      onStashApplied();
      // Don't close dialog, just reload stashes
      await loadStashes();
    } catch (err) {
      const errorStr = String(err);
      // Check if conflict occurred
      if (errorStr.includes("CONFLICT")) {
        // Conflict dialog will show automatically via event listener
        return;
      }
      setError(`Failed to apply stash: ${err}`);
    }
  }

  async function handlePop(index: number) {
    setError("");

    try {
      await gitService.popStash(repoPath, index);

      onStashApplied();
      await loadStashes();
    } catch (err) {
      const errorStr = String(err);
      // Check if conflict occurred
      if (errorStr.includes("CONFLICT")) {
        // Conflict dialog will show automatically via event listener
        return;
      }
      setError(`Failed to pop stash: ${err}`);
    }
  }

  async function handleDrop(index: number) {
    if (!confirm("Are you sure you want to delete this stash? This cannot be undone.")) {
      return;
    }

    setError("");

    try {
      await gitService.dropStash(repoPath, index);

      await loadStashes();
    } catch (err) {
      setError(`Failed to drop stash: ${err}`);
    }
  }

  async function handleShowFiles(index: number) {
    if (selectedStash === index) {
      setSelectedStash(null);
      setStashFiles([]);
      return;
    }

    try {
      const files = await gitService.getStashDiff(repoPath, index);
      setStashFiles(files);
      setSelectedStash(index);
    } catch (err) {
      setError(`Failed to load stash files: ${err}`);
    }
  }

  function formatTimestamp(timestamp: number): string {
    const date = new Date(timestamp * 1000);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      const hours = Math.floor(diff / (1000 * 60 * 60));
      if (hours === 0) {
        const minutes = Math.floor(diff / (1000 * 60));
        return `${minutes} minute${minutes !== 1 ? "s" : ""} ago`;
      }
      return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
    } else if (days < 7) {
      return `${days} day${days !== 1 ? "s" : ""} ago`;
    } else {
      return date.toLocaleDateString();
    }
  }

  return (
    <>
      <div className="stash-list-overlay" onClick={onClose}>
        <div className="stash-list-dialog" onClick={(e) => e.stopPropagation()}>
          <div className="stash-list-header">
            <h3>Stashes</h3>
            <button className="close-btn" onClick={onClose}>
              ✕
            </button>
          </div>

          {error && <div className="stash-list-error">{error}</div>}

          <div className="stash-list-content">
            {loading ? (
              <div className="stash-list-loading">Loading stashes...</div>
            ) : stashes.length === 0 ? (
              <div className="stash-list-empty">
                No stashes found. Create a stash to save your work in progress.
              </div>
            ) : (
              <div className="stash-list">
                {stashes.map((stash) => (
                  <div key={stash.index} className="stash-item">
                    <div
                      className="stash-item-header"
                      onClick={() => handleShowFiles(stash.index)}
                    >
                      <div className="stash-item-info">
                        <span className="stash-index">stash@{"{" + stash.index + "}"}</span>
                        <span className="stash-message">{stash.message}</span>
                      </div>
                      <div className="stash-item-time">
                        {formatTimestamp(stash.timestamp)}
                      </div>
                    </div>

                    {selectedStash === stash.index && stashFiles.length > 0 && (
                      <div className="stash-files">
                        <div className="stash-files-header">Changed files:</div>
                        <ul className="stash-files-list">
                          {stashFiles.map((file, idx) => (
                            <li key={idx}>{file}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="stash-item-actions">
                      <button
                        className="stash-action-btn apply-btn"
                        onClick={() => handleApply(stash.index)}
                        title="Apply stash (keep in list)"
                      >
                        Apply
                      </button>
                      <button
                        className="stash-action-btn pop-btn"
                        onClick={() => handlePop(stash.index)}
                        title="Apply and remove stash"
                      >
                        Pop
                      </button>
                      <button
                        className="stash-action-btn drop-btn"
                        onClick={() => handleDrop(stash.index)}
                        title="Delete stash"
                      >
                        Drop
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="stash-list-footer">
            <button className="cancel-btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>

      {showConflictDialog && (
        <ConflictResolutionDialog
          repoPath={repoPath}
          onClose={() => {
            setShowConflictDialog(false);
            onStashApplied();
            loadStashes();
          }}
          onResolved={() => {
            setShowConflictDialog(false);
            onStashApplied();
            loadStashes();
          }}
        />
      )}
    </>
  );
}
