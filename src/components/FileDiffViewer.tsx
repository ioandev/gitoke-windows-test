import { FileDiff, DiffLine } from "../types";
import { useState, useRef, useEffect } from "react";

interface FileDiffViewerProps {
  fileDiffs: FileDiff[];
  selectedFile: string | null;
  onFileSelect: (path: string) => void;
  loading?: boolean;
  emptyMessage?: string;
  isUncommittedChanges?: boolean;
  onRevertFile?: (path: string) => void;
  onIgnoreFile?: (path: string) => void;
  preserveScrollPosition?: boolean;
}

interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  filePath: string | null;
}

export function FileDiffViewer({
  fileDiffs,
  selectedFile,
  onFileSelect,
  loading = false,
  emptyMessage = "Select a file to view diff",
  isUncommittedChanges = false,
  onRevertFile,
  onIgnoreFile,
  preserveScrollPosition = false,
}: FileDiffViewerProps) {
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    filePath: null,
  });
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const fileListRef = useRef<HTMLDivElement>(null);
  const scrollPositionRef = useRef<number>(0);

  // Save scroll position when it changes
  useEffect(() => {
    const fileListElement = fileListRef.current;
    if (!fileListElement) return;

    const handleScroll = () => {
      scrollPositionRef.current = fileListElement.scrollTop;
    };

    fileListElement.addEventListener('scroll', handleScroll);
    return () => fileListElement.removeEventListener('scroll', handleScroll);
  }, []);

  // Restore scroll position when loading completes (if preserveScrollPosition is true)
  useEffect(() => {
    if (!loading && preserveScrollPosition && fileListRef.current && scrollPositionRef.current > 0) {
      // Use setTimeout to ensure DOM has fully updated after loading
      setTimeout(() => {
        if (fileListRef.current) {
          fileListRef.current.scrollTop = scrollPositionRef.current;
        }
      }, 0);
    }
  }, [loading, preserveScrollPosition]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target as Node)) {
        setContextMenu({ visible: false, x: 0, y: 0, filePath: null });
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setContextMenu({ visible: false, x: 0, y: 0, filePath: null });
      }
    };

    if (contextMenu.visible) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleEscape);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
        document.removeEventListener("keydown", handleEscape);
      };
    }
  }, [contextMenu.visible]);

  function handleContextMenu(event: React.MouseEvent, filePath: string) {
    if (!isUncommittedChanges) return;
    
    event.preventDefault();
    setContextMenu({
      visible: true,
      x: event.clientX,
      y: event.clientY,
      filePath,
    });
  }

  function handleRevert() {
    if (contextMenu.filePath && onRevertFile) {
      onRevertFile(contextMenu.filePath);
    }
    setContextMenu({ visible: false, x: 0, y: 0, filePath: null });
  }

  function handleIgnore() {
    if (contextMenu.filePath && onIgnoreFile) {
      onIgnoreFile(contextMenu.filePath);
    }
    setContextMenu({ visible: false, x: 0, y: 0, filePath: null });
  }
  function getFileName(path: string): string {
    const parts = path.split("/");
    return parts[parts.length - 1];
  }

  function getFilePath(path: string): string {
    const parts = path.split("/");
    return parts.slice(0, -1).join("/");
  }

  function getStatusIcon(status: string): string {
    switch (status) {
      case "added":
        return "A";
      case "modified":
        return "M";
      case "deleted":
        return "D";
      case "renamed":
        return "R";
      default:
        return "?";
    }
  }

  function getStatusColor(status: string): string {
    switch (status) {
      case "added":
        return "#22c55e";
      case "modified":
        return "#3b82f6";
      case "deleted":
        return "#ef4444";
      case "renamed":
        return "#f59e0b";
      default:
        return "#6b7280";
    }
  }

  const selectedFileDiff = fileDiffs.find((f) => f.path === selectedFile);

  return (
    <div className="detail-panel-content">
      <div className="file-list">
        <div className="file-list-header">
          Changed Files ({fileDiffs.length})
        </div>
        <div className="file-list-items" ref={fileListRef}>
          {fileDiffs.map((file) => (
            <div
              key={file.path}
              className={`file-item ${selectedFile === file.path ? "selected" : ""}`}
              onClick={() => onFileSelect(file.path)}
              onContextMenu={(e) => handleContextMenu(e, file.path)}
            >
              <div className="file-item-status">
                <span
                  className="status-badge"
                  style={{ backgroundColor: getStatusColor(file.status) }}
                >
                  {getStatusIcon(file.status)}
                </span>
              </div>
              <div className="file-item-details">
                <div className="file-name">{getFileName(file.path)}</div>
                <div className="file-path">
                  {getFilePath(file.path) || "/"}
                  {file.old_path && ` ← ${file.old_path}`}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="diff-viewer">
        {loading ? (
          <div className="detail-loading">Loading diff...</div>
        ) : selectedFileDiff ? (
          <>
            <div className="diff-file-header">
              <span className="diff-file-name">{selectedFileDiff.path}</span>
              {selectedFileDiff.old_path && (
                <span className="diff-rename-info">
                  (renamed from {selectedFileDiff.old_path})
                </span>
              )}
            </div>
            <div className="diff-content">
              <div className="diff-lines-wrapper">
                {selectedFileDiff.lines.map((line, idx) => (
                  <DiffLineComponent key={idx} line={line} />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="diff-empty">{emptyMessage}</div>
        )}
      </div>

      {contextMenu.visible && (
        <div
          ref={contextMenuRef}
          className="context-menu"
          style={{
            position: "fixed",
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
          }}
        >
          <button className="context-menu-item" onClick={handleRevert}>
            Revert Changes
          </button>
          <button className="context-menu-item" onClick={handleIgnore}>
            Add to .gitignore
          </button>
        </div>
      )}
    </div>
  );
}

interface DiffLineComponentProps {
  line: DiffLine;
}

function DiffLineComponent({ line }: DiffLineComponentProps) {
  const getLineClass = () => {
    switch (line.line_type) {
      case "addition":
        return "diff-line-addition";
      case "deletion":
        return "diff-line-deletion";
      case "header":
        return "diff-line-header";
      default:
        return "diff-line-context";
    }
  };

  const getLinePrefix = () => {
    switch (line.line_type) {
      case "addition":
        return "+";
      case "deletion":
        return "-";
      case "header":
        return "";
      default:
        return " ";
    }
  };

  return (
    <div className={`diff-line ${getLineClass()}`}>
      <span className="line-numbers">
        <span className="old-line-num">{line.old_line_num || ""}</span>
        <span className="new-line-num">{line.new_line_num || ""}</span>
      </span>
      <span className="line-prefix">{getLinePrefix()}</span>
      <span className="line-content">{line.content}</span>
    </div>
  );
}
