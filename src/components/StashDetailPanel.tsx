import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import { FileDiff, GitStash } from "../types";
import { useVerticalResize } from "../hooks/useVerticalResize";
import { FileDiffViewer } from "./FileDiffViewer";

interface StashDetailPanelProps {
  repoPath: string;
  stashIndex: number;
  stash?: GitStash;
  onClose: () => void;
  embedded?: boolean; // When true, panel is embedded in a parent container
}

export function StashDetailPanel({ repoPath, stashIndex, stash, onClose, embedded = false }: StashDetailPanelProps) {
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
    // Reset selected file when stash changes
    setSelectedFile(null);
    setPreserveScroll(false);
    loadStashDiff(null);
  }, [stashIndex, repoPath]);

  useEffect(() => {
    // Reload diff when showFullDiff changes, preserving selected file and scroll
    if (fileDiffs.length > 0) {
      setPreserveScroll(true);
      loadStashDiff(selectedFile);
    }
  }, [showFullDiff]);

  async function loadStashDiff(preserveSelection: string | null) {
    setLoading(true);
    setError("");
    try {
      const contextLines = showFullDiff ? 10000 : 3;
      const diffs = await gitService.getStashFullDiff(repoPath, stashIndex, contextLines);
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
      setError(`Failed to load stash diff: ${err}`);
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
          <h3>Stash Details: stash@{`{${stashIndex}}`}</h3>
          {stash && (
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

      {showInfo && stash && (
        <div className="commit-info-section">
          <div className="commit-info-row">
            <strong>Message:</strong> {stash.message}
          </div>
          <div className="commit-info-row">
            <strong>Date:</strong> {formatDate(stash.timestamp)}
          </div>
          <div className="commit-info-row">
            <strong>OID:</strong> {stash.oid}
          </div>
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
