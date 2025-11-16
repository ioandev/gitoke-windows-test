import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { StagingPanel } from "./StagingPanel";
import { FileDiff, GitCommit } from "../types";
import { FileDiffViewer } from "./FileDiffViewer";

interface ChangesPanelProps {
  repoPath: string;
  onClose: () => void;
  embedded?: boolean;
  commitHash?: string | null;
  commit?: GitCommit;
  onStashCreated?: () => void;
}

export function ChangesPanel({ repoPath, onClose, embedded = false, commitHash, commit, onStashCreated }: ChangesPanelProps) {
  const [error, setError] = useState("");
  const [fileDiffs, setFileDiffs] = useState<FileDiff[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [showFullDiff, setShowFullDiff] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);

  // Load commit diff when commitHash changes
  useEffect(() => {
    if (commitHash) {
      setSelectedFile(null);
      loadCommitDiff();
    }
  }, [commitHash, repoPath]);

  // Reload diff when showFullDiff changes
  useEffect(() => {
    if (commitHash && fileDiffs.length > 0) {
      loadCommitDiff();
    }
  }, [showFullDiff]);

  async function loadCommitDiff() {
    if (!commitHash) return;
    
    setLoading(true);
    setError("");
    try {
      const contextLines = showFullDiff ? 10000 : 3;
      const diffs = await gitService.getCommitDiff(repoPath, commitHash, contextLines);
      setFileDiffs(diffs);
      
      // Select first file if none selected
      if (diffs.length > 0 && !selectedFile) {
        setSelectedFile(diffs[0].path);
      }
    } catch (err) {
      setError(`Failed to load diff: ${err}`);
      setFileDiffs([]);
      setSelectedFile(null);
    } finally {
      setLoading(false);
    }
  }

  function formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleString();
  }

  async function handleRevertFile(filePath: string, isStaged: boolean) {
    try {
      await gitService.revertFileChanges(repoPath, filePath, isStaged);
      // File watcher will automatically trigger reload
    } catch (err) {
      setError(`Failed to revert file: ${err}`);
    }
  }

  async function handleIgnoreFile(filePath: string) {
    try {
      await gitService.addToGitignore(repoPath, filePath);
      // File watcher will automatically trigger reload
    } catch (err) {
      setError(`Failed to add to .gitignore: ${err}`);
    }
  }

  return (
    <div className="changes-panel" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {!embedded && (
        <div className="changes-panel-header" style={{
          padding: '8px 12px',
          backgroundColor: '#e8e8e8',
          borderBottom: '1px solid #d0d0d0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0
        }}>
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
            {commitHash ? `Commit: ${commitHash}` : 'Changes'}
          </h3>
          <button 
            className="close-btn" 
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '20px',
              cursor: 'pointer',
              padding: '0 8px',
              color: '#666'
            }}
          >
            ✕
          </button>
        </div>
      )}

      {error && (
        <div style={{
          backgroundColor: '#fee',
          color: '#c33',
          padding: '8px 12px',
          margin: '8px',
          borderRadius: '4px',
          fontSize: '14px'
        }}>
          {error}
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0 }}>
        {commitHash ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            {commit && (
              <div style={{
                padding: '8px 12px',
                backgroundColor: '#f5f5f5',
                borderBottom: '1px solid #ddd',
                fontSize: '13px'
              }}>
                <div><strong>Message:</strong> {commit.message}</div>
                <div><strong>Author:</strong> {commit.author} ({commit.email})</div>
                <div><strong>Date:</strong> {formatDate(commit.timestamp)}</div>
                {commit.branches.length > 0 && (
                  <div><strong>Branches:</strong> {commit.branches.join(", ")}</div>
                )}
              </div>
            )}
            <div style={{ 
              padding: '8px 12px', 
              backgroundColor: '#e8e8e8', 
              borderBottom: '1px solid #d0d0d0',
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center'
            }}>
              <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="checkbox"
                  checked={showFullDiff}
                  onChange={(e) => setShowFullDiff(e.target.checked)}
                />
                Show full diff
              </label>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <FileDiffViewer
                fileDiffs={fileDiffs}
                selectedFile={selectedFile}
                onFileSelect={setSelectedFile}
                loading={loading}
                emptyMessage="Select a file to view diff"
                preserveScrollPosition={false}
              />
            </div>
          </div>
        ) : (
          <StagingPanel
            repoPath={repoPath}
            onRevertFile={handleRevertFile}
            onIgnoreFile={handleIgnoreFile}
            onStashCreated={onStashCreated}
          />
        )}
      </div>
    </div>
  );
}
