import { useState, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { ask } from "@tauri-apps/plugin-dialog";
import { FileChange, FileDiff } from "../types";
import { gitService } from "../services/gitService";
import "./StagingPanel.css";

interface StagingPanelProps {
  repoPath: string;
  onRevertFile?: (path: string, isStaged: boolean) => void;
  onIgnoreFile?: (path: string) => void;
  onStashCreated?: () => void;
}

interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  filePath: string | null;
  isStaged: boolean;
}

export function StagingPanel({
  repoPath,
  onRevertFile,
  onIgnoreFile,
  onStashCreated,
}: StagingPanelProps) {
  const [stagedFiles, setStagedFiles] = useState<FileChange[]>([]);
  const [unstagedFiles, setUnstagedFiles] = useState<FileChange[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [selectedFileIsStaged, setSelectedFileIsStaged] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedUnstagedFiles, setSelectedUnstagedFiles] = useState<Set<string>>(new Set());
  const [selectedStagedFiles, setSelectedStagedFiles] = useState<Set<string>>(new Set());
  const [visuallySelectedUnstaged, setVisuallySelectedUnstaged] = useState<Set<string>>(new Set());
  const [visuallySelectedStaged, setVisuallySelectedStaged] = useState<Set<string>>(new Set());
  const [stagedDiffs, setStagedDiffs] = useState<FileDiff[]>([]);
  const [unstagedDiffs, setUnstagedDiffs] = useState<FileDiff[]>([]);
  const [lastClickedUnstagedIndex, setLastClickedUnstagedIndex] = useState<number>(-1);
  const [lastClickedStagedIndex, setLastClickedStagedIndex] = useState<number>(-1);
  const [activeSection, setActiveSection] = useState<'unstaged' | 'staged' | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    filePath: null,
    isStaged: false,
  });
  const contextMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadFiles();
  }, [repoPath]);

  // Listen to file change events and reload files
  useEffect(() => {
    const unlistenFileChanges = listen<number>("file-changes-count", () => {
      loadFiles();
    });

    const unlistenConflictCount = listen<number>("conflict-count", () => {
      loadFiles();
    });

    return () => {
      unlistenFileChanges.then(fn => fn());
      unlistenConflictCount.then(fn => fn());
    };
  }, [repoPath]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target as Node)) {
        setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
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

  // Handle CTRL+A to select all files in active section
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'a' && activeSection) {
        event.preventDefault();

        if (activeSection === 'unstaged') {
          setVisuallySelectedUnstaged(new Set(unstagedFiles.map(f => f.path)));
        } else if (activeSection === 'staged') {
          setVisuallySelectedStaged(new Set(stagedFiles.map(f => f.path)));
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeSection, unstagedFiles, stagedFiles]);

  async function loadFiles() {
    setLoading(true);
    setError("");
    try {
      const [staged, unstaged] = await Promise.all([
        gitService.getStagedFiles(repoPath),
        gitService.getUnstagedFiles(repoPath),
      ]);

      setStagedFiles(staged);
      setUnstagedFiles(unstaged);

      // Load diffs for staged files (diff between HEAD and staged)
      const stagedFileDiffs: FileDiff[] = [];
      for (const file of staged) {
        try {
          const fileDiff = await gitService.getStagedDiff(repoPath, file.path);
          if (fileDiff.length > 0) {
            stagedFileDiffs.push(fileDiff[0]);
          }
        } catch (err) {
          console.error(`Failed to load staged diff for ${file.path}:`, err);
          stagedFileDiffs.push({
            path: file.path,
            old_path: file.old_path,
            status: file.status,
            lines: [],
          });
        }
      }

      // Load diffs for unstaged files (diff between staged/HEAD and working directory)
      const unstagedFileDiffs: FileDiff[] = [];
      for (const file of unstaged) {
        try {
          const fileDiff = await gitService.getUnstagedDiff(repoPath, file.path);
          if (fileDiff.length > 0) {
            unstagedFileDiffs.push(fileDiff[0]);
          }
        } catch (err) {
          console.error(`Failed to load unstaged diff for ${file.path}:`, err);
          unstagedFileDiffs.push({
            path: file.path,
            old_path: file.old_path,
            status: file.status,
            lines: [],
          });
        }
      }

      setStagedDiffs(stagedFileDiffs);
      setUnstagedDiffs(unstagedFileDiffs);

      // Check if the currently selected file still exists in the appropriate list
      if (selectedFile) {
        const fileStillExists = selectedFileIsStaged
          ? staged.some(f => f.path === selectedFile)
          : unstaged.some(f => f.path === selectedFile);

        // If the file no longer exists in its list, clear selection
        if (!fileStillExists) {
          setSelectedFile(null);
          setSelectedFileIsStaged(false);
        }
      }

    } catch (err) {
      setError(`Failed to load files: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleStageAll() {
    try {
      await gitService.stageAllFiles(repoPath);
      await loadFiles();
    } catch (err) {
      setError(`Failed to stage all files: ${err}`);
    }
  }

  async function handleUnstageAll() {
    try {
      await gitService.unstageAllFiles(repoPath);
      await loadFiles();
    } catch (err) {
      setError(`Failed to unstage all files: ${err}`);
    }
  }

  async function handleStageSelected() {
    try {
      for (const filePath of selectedUnstagedFiles) {
        await gitService.stageFile(repoPath, filePath);
      }
      setSelectedUnstagedFiles(new Set());
      await loadFiles();
    } catch (err) {
      setError(`Failed to stage selected files: ${err}`);
    }
  }

  function handleCheckboxChange(filePath: string, checked: boolean) {
    setActiveSection('unstaged');
    const newSelected = new Set(selectedUnstagedFiles);
    if (checked) {
      newSelected.add(filePath);
    } else {
      newSelected.delete(filePath);
    }
    setSelectedUnstagedFiles(newSelected);
  }

  function handleStagedCheckboxChange(filePath: string, checked: boolean) {
    setActiveSection('staged');
    const newSelected = new Set(selectedStagedFiles);
    if (checked) {
      newSelected.add(filePath);
    } else {
      newSelected.delete(filePath);
    }
    setSelectedStagedFiles(newSelected);
  }

  function handleSelectAllUnstaged(checked: boolean) {
    setActiveSection('unstaged');
    if (checked) {
      setSelectedUnstagedFiles(new Set(unstagedFiles.map(f => f.path)));
    } else {
      setSelectedUnstagedFiles(new Set());
    }
  }

  function handleSelectAllStaged(checked: boolean) {
    setActiveSection('staged');
    if (checked) {
      setSelectedStagedFiles(new Set(stagedFiles.map(f => f.path)));
    } else {
      setSelectedStagedFiles(new Set());
    }
  }

  function handleFileClick(filePath: string, isStaged: boolean, event: React.MouseEvent, index: number) {
    // Set active section whenever user interacts with files
    setActiveSection(isStaged ? 'staged' : 'unstaged');

    // Handle CTRL+click to toggle visual selection
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const currentVisuallySelected = isStaged ? visuallySelectedStaged : visuallySelectedUnstaged;
      const newVisuallySelected = new Set(currentVisuallySelected);

      if (newVisuallySelected.has(filePath)) {
        newVisuallySelected.delete(filePath);
      } else {
        newVisuallySelected.add(filePath);
      }

      if (isStaged) {
        setVisuallySelectedStaged(newVisuallySelected);
        setLastClickedStagedIndex(index);
      } else {
        setVisuallySelectedUnstaged(newVisuallySelected);
        setLastClickedUnstagedIndex(index);
      }
      return;
    }

    // Handle Shift+click to visually select range (without checking boxes)
    if (event.shiftKey) {
      event.preventDefault();
      const files = isStaged ? stagedFiles : unstagedFiles;
      const lastIndex = isStaged ? lastClickedStagedIndex : lastClickedUnstagedIndex;

      if (lastIndex !== -1) {
        const start = Math.min(lastIndex, index);
        const end = Math.max(lastIndex, index);
        const currentVisuallySelected = isStaged ? visuallySelectedStaged : visuallySelectedUnstaged;
        const newVisuallySelected = new Set(currentVisuallySelected);

        for (let i = start; i <= end; i++) {
          newVisuallySelected.add(files[i].path);
        }

        if (isStaged) {
          setVisuallySelectedStaged(newVisuallySelected);
        } else {
          setVisuallySelectedUnstaged(newVisuallySelected);
        }
      }
      return;
    }

    // Regular click - select file for diff viewing and clear visual selection
    setSelectedFile(filePath);
    setSelectedFileIsStaged(isStaged);

    if (isStaged) {
      setLastClickedStagedIndex(index);
      setVisuallySelectedStaged(new Set());
    } else {
      setLastClickedUnstagedIndex(index);
      setVisuallySelectedUnstaged(new Set());
    }
  }

  function handleContextMenu(event: React.MouseEvent, filePath: string, isStaged: boolean) {
    event.preventDefault();
    setActiveSection(isStaged ? 'staged' : 'unstaged');
    setContextMenu({
      visible: true,
      x: event.clientX,
      y: event.clientY,
      filePath,
      isStaged,
    });
  }

  async function handleContextStage() {
    const selectedFiles = contextMenu.isStaged ? selectedStagedFiles : selectedUnstagedFiles;
    const filesToProcess = selectedFiles.size > 0 && contextMenu.filePath && selectedFiles.has(contextMenu.filePath)
      ? Array.from(selectedFiles)
      : contextMenu.filePath ? [contextMenu.filePath] : [];

    if (filesToProcess.length === 0) return;

    try {
      if (contextMenu.isStaged) {
        // Unstage files
        for (const filePath of filesToProcess) {
          await gitService.unstageFile(repoPath, filePath);
        }
        setSelectedStagedFiles(new Set());
      } else {
        // Stage files
        for (const filePath of filesToProcess) {
          await gitService.stageFile(repoPath, filePath);
        }
        setSelectedUnstagedFiles(new Set());
      }
      await loadFiles();
    } catch (err) {
      setError(`Failed to ${contextMenu.isStaged ? 'unstage' : 'stage'} files: ${err}`);
    }

    setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
  }

  async function handleContextRevert() {
    if (!onRevertFile) return;

    const selectedFiles = contextMenu.isStaged ? selectedStagedFiles : selectedUnstagedFiles;
    const filesToRevert = selectedFiles.size > 0 && contextMenu.filePath && selectedFiles.has(contextMenu.filePath)
      ? Array.from(selectedFiles)
      : contextMenu.filePath ? [contextMenu.filePath] : [];

    if (filesToRevert.length === 0) return;

    const isMultiple = filesToRevert.length > 1;
    const message = isMultiple
      ? contextMenu.isStaged
        ? `Are you sure you want to revert staged changes in ${filesToRevert.length} files?\n\nThis will unstage the files or revert them to HEAD if there are no unstaged changes.`
        : `Are you sure you want to revert unstaged changes in ${filesToRevert.length} files?\n\nThis will restore the files to their staged version or delete them if they're untracked.`
      : contextMenu.isStaged
        ? `Are you sure you want to revert staged changes in "${getFileName(filesToRevert[0])}"?\n\nThis will unstage the file or revert it to HEAD if there are no unstaged changes.`
        : `Are you sure you want to revert unstaged changes in "${getFileName(filesToRevert[0])}"?\n\nThis will restore the file to its staged version or delete it if it's untracked.`;

    const confirmed = await ask(message, {
      title: "Confirm Revert",
      kind: "warning",
    });

    if (confirmed) {
      if (isMultiple) {
        // Use batch operation
        try {
          await gitService.revertFilesBatch(repoPath, filesToRevert, contextMenu.isStaged);
        } catch (err) {
          setError(`Failed to revert files: ${err}`);
        }
      } else {
        onRevertFile(filesToRevert[0], contextMenu.isStaged);
      }

      // Clear selection after reverting
      if (contextMenu.isStaged) {
        setSelectedStagedFiles(new Set());
      } else {
        setSelectedUnstagedFiles(new Set());
      }
    }

    setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
  }

  async function handleContextIgnore() {
    if (!onIgnoreFile) return;

    const selectedFiles = contextMenu.isStaged ? selectedStagedFiles : selectedUnstagedFiles;
    const filesToIgnore = selectedFiles.size > 0 && contextMenu.filePath && selectedFiles.has(contextMenu.filePath)
      ? Array.from(selectedFiles)
      : contextMenu.filePath ? [contextMenu.filePath] : [];

    if (filesToIgnore.length === 0) return;

    const isMultiple = filesToIgnore.length > 1;
    const message = isMultiple
      ? `Are you sure you want to add ${filesToIgnore.length} files to .gitignore?`
      : `Are you sure you want to add "${getFileName(filesToIgnore[0])}" to .gitignore?`;

    const confirmed = await ask(message, {
      title: "Confirm Add to .gitignore",
      kind: "info",
    });

    if (confirmed) {
      try {
        if (isMultiple) {
          await gitService.addToGitignoreBatch(repoPath, filesToIgnore);
        } else {
          onIgnoreFile(filesToIgnore[0]);
        }

        // Clear selection after adding to gitignore
        if (!contextMenu.isStaged) {
          setSelectedUnstagedFiles(new Set());
        }
      } catch (err) {
        setError(`Failed to add to .gitignore: ${err}`);
      }
    }

    setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
  }

  async function handleContextStash() {
    const selectedFiles = contextMenu.isStaged ? selectedStagedFiles : selectedUnstagedFiles;
    const filesToStash = selectedFiles.size > 0 && contextMenu.filePath && selectedFiles.has(contextMenu.filePath)
      ? Array.from(selectedFiles)
      : contextMenu.filePath ? [contextMenu.filePath] : [];

    if (filesToStash.length === 0) return;

    const isMultiple = filesToStash.length > 1;
    const message = isMultiple
      ? `Stash ${filesToStash.length} files`
      : `Stash ${getFileName(filesToStash[0])}`;

    try {
      await gitService.createStash(repoPath, `WIP: ${message}`, false, filesToStash);

      // Clear selection after stashing
      if (contextMenu.isStaged) {
        setSelectedStagedFiles(new Set());
      } else {
        setSelectedUnstagedFiles(new Set());
      }

      // Reload files after stashing
      await loadFiles();

      // Notify parent to reload stashes
      if (onStashCreated) {
        onStashCreated();
      }
    } catch (err) {
      setError(`Failed to stash: ${err}`);
    }

    setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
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

  const selectedFileDiff = selectedFileIsStaged
    ? stagedDiffs.find((f) => f.path === selectedFile)
    : unstagedDiffs.find((f) => f.path === selectedFile);

  return (
    <div className="staging-panel">
      {error && <div className="staging-error">{error}</div>}
      
      <div className="staging-container">
        <div className="file-lists">
          {/* Unstaged Files */}
          <div className="file-list-section">
            <div className="file-list-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={unstagedFiles.length > 0 && selectedUnstagedFiles.size === unstagedFiles.length}
                  onChange={(e) => handleSelectAllUnstaged(e.target.checked)}
                  disabled={unstagedFiles.length === 0}
                  title="Select all changed files"
                />
                <span>Changed Files ({unstagedFiles.length})</span>
              </div>
              <div className="file-list-actions">
                {selectedUnstagedFiles.size > 0 && (
                  <button
                    className="stage-selected-btn"
                    onClick={handleStageSelected}
                    title={`Stage ${selectedUnstagedFiles.size} selected file${selectedUnstagedFiles.size > 1 ? 's' : ''}`}
                  >
                    Stage Selected ({selectedUnstagedFiles.size})
                  </button>
                )}
                <button
                  className="stage-all-btn"
                  onClick={handleStageAll}
                  disabled={unstagedFiles.length === 0}
                  title="Stage all changed files"
                >
                  Stage All
                </button>
              </div>
            </div>
            <div className="file-list-items">
              {unstagedFiles.map((file, index) => (
                <div
                  key={file.path}
                  className={`file-item ${selectedFile === file.path && !selectedFileIsStaged ? "selected" : ""} ${visuallySelectedUnstaged.has(file.path) ? "visually-selected" : ""}`}
                  onClick={(e) => handleFileClick(file.path, false, e, index)}
                  onContextMenu={(e) => handleContextMenu(e, file.path, false)}
                >
                  <input
                    type="checkbox"
                    className="file-checkbox"
                    checked={selectedUnstagedFiles.has(file.path)}
                    onChange={(e) => {
                      e.stopPropagation();
                      handleCheckboxChange(file.path, e.target.checked);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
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
              {unstagedFiles.length === 0 && !loading && (
                <div className="empty-file-list">No changed files</div>
              )}
            </div>
          </div>

          {/* Staged Files */}
          <div className="file-list-section">
            <div className="file-list-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={stagedFiles.length > 0 && selectedStagedFiles.size === stagedFiles.length}
                  onChange={(e) => handleSelectAllStaged(e.target.checked)}
                  disabled={stagedFiles.length === 0}
                  title="Select all staged files"
                />
                <span>Staged Files ({stagedFiles.length})</span>
              </div>
              <div className="file-list-actions">
                {selectedStagedFiles.size > 0 && (
                  <button
                    className="unstage-selected-btn"
                    onClick={async () => {
                      try {
                        for (const filePath of selectedStagedFiles) {
                          await gitService.unstageFile(repoPath, filePath);
                        }
                        setSelectedStagedFiles(new Set());
                        await loadFiles();
                      } catch (err) {
                        setError(`Failed to unstage selected files: ${err}`);
                      }
                    }}
                    title={`Unstage ${selectedStagedFiles.size} selected file${selectedStagedFiles.size > 1 ? 's' : ''}`}
                  >
                    Unstage Selected ({selectedStagedFiles.size})
                  </button>
                )}
                <button
                  className="unstage-all-btn"
                  onClick={handleUnstageAll}
                  disabled={stagedFiles.length === 0}
                  title="Unstage all files"
                >
                  Unstage All
                </button>
              </div>
            </div>
            <div className="file-list-items">
              {stagedFiles.map((file, index) => (
                <div
                  key={file.path}
                  className={`file-item ${selectedFile === file.path && selectedFileIsStaged ? "selected" : ""} ${visuallySelectedStaged.has(file.path) ? "visually-selected" : ""}`}
                  onClick={(e) => handleFileClick(file.path, true, e, index)}
                  onContextMenu={(e) => handleContextMenu(e, file.path, true)}
                >
                  <input
                    type="checkbox"
                    className="file-checkbox"
                    checked={selectedStagedFiles.has(file.path)}
                    onChange={(e) => {
                      e.stopPropagation();
                      handleStagedCheckboxChange(file.path, e.target.checked);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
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
              {stagedFiles.length === 0 && !loading && (
                <div className="empty-file-list">No staged files</div>
              )}
            </div>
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
                <span className="diff-file-status">
                  {selectedFileIsStaged ? "(Staged)" : "(Unstaged)"}
                </span>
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
            <div className="diff-empty">Select a file to view diff</div>
          )}
        </div>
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
          {(() => {
            const selectedFiles = contextMenu.isStaged ? selectedStagedFiles : selectedUnstagedFiles;
            const visuallySelected = contextMenu.isStaged ? visuallySelectedStaged : visuallySelectedUnstaged;
            const hasSelection = selectedFiles.size > 0 && contextMenu.filePath && selectedFiles.has(contextMenu.filePath);
            const count = hasSelection ? selectedFiles.size : 1;
            const fileLabel = count > 1 ? `${count} Files` : "File";
            const allFiles = contextMenu.isStaged ? stagedFiles : unstagedFiles;
            const allSelected = selectedFiles.size === allFiles.length && allFiles.length > 0;

            return (
              <>
                {visuallySelected.size > 0 && (() => {
                  // Check how many visually selected files are already checked
                  const checkedCount = Array.from(visuallySelected).filter(path => selectedFiles.has(path)).length;
                  const allChecked = checkedCount === visuallySelected.size;
                  const noneChecked = checkedCount === 0;

                  return (
                    <>
                      {!allChecked && (
                        <button
                          className="context-menu-item"
                          onClick={() => {
                            // Check all visually selected files
                            if (contextMenu.isStaged) {
                              setSelectedStagedFiles(new Set([...selectedStagedFiles, ...visuallySelected]));
                              setVisuallySelectedStaged(new Set());
                            } else {
                              setSelectedUnstagedFiles(new Set([...selectedUnstagedFiles, ...visuallySelected]));
                              setVisuallySelectedUnstaged(new Set());
                            }
                            setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
                          }}
                        >
                          Check {visuallySelected.size} Selected File{visuallySelected.size > 1 ? 's' : ''}
                        </button>
                      )}
                      {!noneChecked && (
                        <button
                          className="context-menu-item"
                          onClick={() => {
                            // Uncheck all visually selected files
                            if (contextMenu.isStaged) {
                              const newSelected = new Set(selectedStagedFiles);
                              visuallySelected.forEach(path => newSelected.delete(path));
                              setSelectedStagedFiles(newSelected);
                              setVisuallySelectedStaged(new Set());
                            } else {
                              const newSelected = new Set(selectedUnstagedFiles);
                              visuallySelected.forEach(path => newSelected.delete(path));
                              setSelectedUnstagedFiles(newSelected);
                              setVisuallySelectedUnstaged(new Set());
                            }
                            setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
                          }}
                        >
                          Uncheck {visuallySelected.size} Selected File{visuallySelected.size > 1 ? 's' : ''}
                        </button>
                      )}
                      <div style={{ borderTop: '1px solid #ddd', margin: '4px 0' }} />
                    </>
                  );
                })()}
                <button
                  className="context-menu-item"
                  onClick={() => {
                    if (contextMenu.isStaged) {
                      handleSelectAllStaged(true);
                    } else {
                      handleSelectAllUnstaged(true);
                    }
                    setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
                  }}
                  disabled={allSelected}
                >
                  Check All
                </button>
                <button
                  className="context-menu-item"
                  onClick={() => {
                    if (contextMenu.isStaged) {
                      setSelectedStagedFiles(new Set());
                    } else {
                      setSelectedUnstagedFiles(new Set());
                    }
                    setContextMenu({ visible: false, x: 0, y: 0, filePath: null, isStaged: false });
                  }}
                  disabled={selectedFiles.size === 0}
                >
                  Uncheck All
                </button>
                <div style={{ borderTop: '1px solid #ddd', margin: '4px 0' }} />
                <button className="context-menu-item" onClick={handleContextStage}>
                  {contextMenu.isStaged ? `Unstage ${fileLabel}` : `Stage ${fileLabel}`}
                </button>
                <button className="context-menu-item" onClick={handleContextRevert}>
                  Revert {fileLabel}
                </button>
                <button className="context-menu-item" onClick={handleContextStash}>
                  Stash {fileLabel}
                </button>
                {!contextMenu.isStaged && (
                  <button className="context-menu-item" onClick={handleContextIgnore}>
                    Add {fileLabel} to .gitignore
                  </button>
                )}
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}

interface DiffLineComponentProps {
  line: {
    line_type: string;
    content: string;
    old_line_num?: number;
    new_line_num?: number;
  };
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
