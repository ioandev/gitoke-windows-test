import { useState, useEffect } from "react";
import { FileDiff, GitCommit } from "../types";
import { useVerticalResize } from "../hooks/useVerticalResize";
import { FileDiffViewer } from "./FileDiffViewer";
import { gitService } from "../services/gitService";

interface CommitDetailPanelProps {
  repoPath: string;
  commitHash: string;
  commit?: GitCommit;
  onClose: () => void;
  embedded?: boolean; // When true, panel is embedded in a parent container
}

export function CommitDetailPanel({ repoPath, commitHash, commit, onClose, embedded = false }: CommitDetailPanelProps) {
  const [fileDiffs, setFileDiffs] = useState<FileDiff[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [showFullDiff, setShowFullDiff] = useState<boolean>(false);
  const [showInfo, setShowInfo] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [preserveScroll, setPreserveScroll] = useState<boolean>(false);
  
  const { height: panelHeight, handleResizeStart } = useVerticalResize({
    initialHeight: 50,
    minHeight: 20,
    maxHeight: 90,
  });

  useEffect(() => {
    // Reset selected file when commit changes
    setSelectedFile(null);
    setPreserveScroll(false);
    loadCommitDiff(null);
  }, [commitHash, repoPath]);

  useEffect(() => {
    // Reload diff when showFullDiff changes, preserving selected file and scroll
    if (fileDiffs.length > 0) {
      setPreserveScroll(true);
      loadCommitDiff(selectedFile);
    }
  }, [showFullDiff]);

  async function loadCommitDiff(preserveSelection: string | null) {
    setLoading(true);
    setError("");
    try {
      const contextLines = showFullDiff ? 10000 : 3;
      const diffs = await gitService.getCommitDiff(repoPath, commitHash, contextLines);
      setFileDiffs(diffs);
      
      // Preserve selection if specified and file still exists, otherwise select first file
      if (preserveSelection && diffs.some(d => d.path === preserveSelection)) {
        setSelectedFile(preserveSelection);
      } else if (diffs.length > 0 && !preserveSelection) {
        setSelectedFile(diffs[0].path);
      }
      
      // Reset preserve scroll flag after loading
      setPreserveScroll(false);
    } catch (err) {
      setError(`Failed to load diff: ${err}`);
      setFileDiffs([]);
      setSelectedFile(null);
      setPreserveScroll(false);
    } finally {
      setLoading(false);
    }
  }

  function formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleString();
  }

  return (
    <div className="commit-detail-panel" style={embedded ? undefined : { height: `${panelHeight}vh` }}>
      {!embedded && <div className="resize-handle" onMouseDown={handleResizeStart}></div>}
      <div className="detail-panel-header">
        <div className="header-title-section">
          <h3>Commit Details: {commitHash}</h3>
          {commit && (
            <button 
              className="info-toggle-btn" 
              onClick={() => setShowInfo(!showInfo)}
              title={showInfo ? "Hide info" : "Show info"}
            >
              {showInfo ? "▼" : "▶"} Show info
            </button>
          )}
        </div>
        <div className="header-controls">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showFullDiff}
              onChange={(e) => setShowFullDiff(e.target.checked)}
            />
            Show full diff
          </label>
          <button className="close-btn" onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      {showInfo && commit && (
        <div className="commit-info-section">
          <div className="commit-info-row">
            <strong>Message:</strong> {commit.message}
          </div>
          <div className="commit-info-row">
            <strong>Author:</strong> {commit.author} ({commit.email})
          </div>
          <div className="commit-info-row">
            <strong>Date:</strong> {formatDate(commit.timestamp)}
          </div>
          {commit.branches.length > 0 && (
            <div className="commit-info-row">
              <strong>Branches:</strong> {commit.branches.join(", ")}
            </div>
          )}
        </div>
      )}

      {error && <div className="error">{error}</div>}

      <FileDiffViewer
        fileDiffs={fileDiffs}
        selectedFile={selectedFile}
        onFileSelect={setSelectedFile}
        loading={loading}
        emptyMessage="Select a file to view diff"
        preserveScrollPosition={preserveScroll}
      />
    </div>
  );
}
