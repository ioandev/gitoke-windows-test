import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { listen } from "@tauri-apps/api/event";
import { ConflictFile } from "../types";
import "./ConflictResolutionDialog.css";

interface ConflictResolutionDialogProps {
  repoPath: string;
  onClose: () => void;
  onResolved: () => void;
  onCompleteMerge?: () => void;
}

export function ConflictResolutionDialog({ repoPath, onClose, onResolved: _onResolved, onCompleteMerge }: ConflictResolutionDialogProps) {
  const [conflicts, setConflicts] = useState<ConflictFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mergeTool, setMergeTool] = useState<string>(() => {
    return localStorage.getItem("mergeTool") || "vscode";
  });

  useEffect(() => {
    loadConflicts();
  }, [repoPath]);

  // Listen to conflict count changes and reload conflicts
  useEffect(() => {
    const unlistenConflictCount = listen<number>("conflict-count", () => {
      loadConflicts();
    });

    return () => {
      unlistenConflictCount.then(fn => fn());
    };
  }, [repoPath]);

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  async function loadConflicts() {
    setLoading(true);
    setError("");
    try {
      const conflictFiles = await gitService.getConflictFiles(repoPath);
      setConflicts(conflictFiles);
    } catch (err) {
      setError(`Failed to load conflicts: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleOpenInEditor(filePath: string) {
    try {
      await gitService.openMergeTool(repoPath, filePath, mergeTool);
      setError("");
      // Refresh conflicts after a delay to allow the user to resolve
      setTimeout(() => {
        loadConflicts();
      }, 1000);
    } catch (err) {
      setError(`Failed to open merge tool: ${err}`);
    }
  }

  async function handleMarkResolved(filePath: string) {
    try {
      await gitService.markConflictResolved(repoPath, filePath);
      setError("");
      // Reload conflicts
      await loadConflicts();
    } catch (err) {
      setError(`Failed to mark as resolved: ${err}`);
    }
  }

  async function handleRefresh() {
    await loadConflicts();
  }

  async function handleCompleteMerge() {
    if (conflicts.length > 0) {
      setError("Cannot complete merge: conflicts still remain. Mark all files as resolved first.");
      return;
    }
    
    if (onCompleteMerge) {
      try {
        // This just cleans up the merge state, doesn't create a commit
        await gitService.completeMerge(repoPath, null);
        onCompleteMerge(); // Close the dialog
      } catch (err) {
        setError(`Failed to complete merge: ${err}`);
      }
    }
  }

  return (
    <div className="conflict-dialog-overlay" onClick={onClose}>
      <div className="conflict-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="conflict-dialog-header">
          <h3>🔥 Resolve Conflicts</h3>
          <button className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        {error && <div className="conflict-error">{error}</div>}

        <div className="conflict-dialog-content">
          {conflicts.length > 0 ? (
            <div className="conflict-info">
              <p>
                {conflicts.length} file{conflicts.length !== 1 ? 's' : ''} {conflicts.length !== 1 ? 'have' : 'has'} conflicts that need to be resolved.
              </p>
              <p className="conflict-instruction">
                Click "Open in {mergeTool === 'vscode' ? 'VSCode' : mergeTool === 'kdiff3' ? 'KDiff3' : 'Meld'}" to fix conflicts, 
                then click "Mark Resolved" when done.
              </p>
            </div>
          ) : (
            <div className="conflict-success">
              <p>
                ✅ All conflicts have been resolved! Click "Complete Merge" to finalize the merge state. You can then commit whenever you're ready.
              </p>
            </div>
          )}

          {loading ? (
            <div className="loading">Loading conflicts...</div>
          ) : conflicts.length > 0 ? (
            <div className="conflict-list">
              {conflicts.map((conflict) => (
                <div key={conflict.path} className="conflict-item">
                  <div className="conflict-file-info">
                    <span className="conflict-icon">⚠️</span>
                    <span className="conflict-path">{conflict.path}</span>
                  </div>
                  <div className="conflict-actions">
                    <button
                      className="btn-open-editor"
                      onClick={() => handleOpenInEditor(conflict.path)}
                      title={`Open in ${mergeTool}`}
                    >
                      Open in {mergeTool === 'vscode' ? 'VSCode' : mergeTool === 'kdiff3' ? 'KDiff3' : 'Meld'}
                    </button>
                    <button
                      className="btn-mark-resolved"
                      onClick={() => handleMarkResolved(conflict.path)}
                      title="Mark this conflict as resolved"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="conflict-dialog-footer">
          <div className="merge-tool-selector">
            <label>Merge Tool:</label>
            <select 
              value={mergeTool} 
              onChange={(e) => {
                setMergeTool(e.target.value);
                localStorage.setItem("mergeTool", e.target.value);
              }}
            >
              <option value="vscode">VSCode</option>
              <option value="kdiff3">KDiff3</option>
              <option value="meld">Meld</option>
            </select>
          </div>
          <div className="conflict-footer-buttons">
            <button className="btn-refresh" onClick={handleRefresh}>
              🔄 Refresh
            </button>
            {conflicts.length === 0 && onCompleteMerge && (
              <button className="btn-complete-merge" onClick={handleCompleteMerge}>
                ✅ Complete Merge
              </button>
            )}
            <button className="btn-close" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
