import { GitCommit, GitStash } from "../types";
import { formatDate, formatRelativeTime, getBranchColor } from "../utils";
import { GraphCell } from "./GraphCell";
import { useMemo, useState, useCallback, useEffect } from "react";
import { useAppStore } from "../stores/useAppStore";
import { gitService } from "../services/gitService";

export function CommitsTable() {
  // Get state from store
  const commits = useAppStore((s) => s.commits);
  const stashes = useAppStore((s) => s.stashes);
  const hashToCommit = useAppStore((s) => s.hashToCommit);
  const maxColumns = useAppStore((s) => s.maxColumns);
  const headCommitHash = useAppStore((s) => s.headCommitHash);
  const selectedCommitHash = useAppStore((s) => s.selectedCommitHash);
  const selectedStash = useAppStore((s) => s.selectedStash);
  const currentBranch = useAppStore((s) => s.currentBranch);
  const showRelativeTime = useAppStore((s) => s.showRelativeTime);
  const showEmailColumn = useAppStore((s) => s.showEmailColumn);
  const currentRepo = useAppStore((s) => s.currentRepo);

  // Get actions from store
  const selectCommit = useAppStore((s) => s.selectCommit);
  const selectStash = useAppStore((s) => s.selectStash);
  const setResetCommit = useAppStore((s) => s.setResetCommit);
  const openCreateBranchDialog = useAppStore((s) => s.openCreateBranchDialog);
  const setMergeCommit = useAppStore((s) => s.setMergeCommit);
  const setRevertCommit = useAppStore((s) => s.setRevertCommit);
  const setCherryPickCommit = useAppStore((s) => s.setCherryPickCommit);
  const setCommits = useAppStore((s) => s.setCommits);
  const setStashes = useAppStore((s) => s.setStashes);
  const setHeadCommitHash = useAppStore((s) => s.setHeadCommitHash);
  const setCurrentBranch = useAppStore((s) => s.setCurrentBranch);
  const setBranchStatus = useAppStore((s) => s.setBranchStatus);
  const setIsMerging = useAppStore((s) => s.setIsMerging);
  const setError = useAppStore((s) => s.setError);
  const setChangedFilesCount = useAppStore((s) => s.setChangedFilesCount);
  const setConflictFilesCount = useAppStore((s) => s.setConflictFilesCount);
  const hashLength = useAppStore((s) => s.hashLength);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    commit?: GitCommit;
    stash?: GitStash;
  } | null>(null);

  // Helper to reload commits after actions
  const reloadCommits = useCallback(async () => {
    if (!currentRepo) return;
    try {
      const [commitList, stashList, headHash, branch, merging, status, count, conflictCount] = await Promise.all([
        gitService.getCommits(currentRepo, hashLength),
        gitService.listStashes(currentRepo),
        gitService.getHeadCommit(currentRepo, hashLength),
        gitService.getCurrentBranch(currentRepo),
        gitService.isMerging(currentRepo),
        gitService.getBranchStatus(currentRepo),
        gitService.getChangedFilesCount(currentRepo),
        gitService.getConflictCount(currentRepo),
      ]);

      setCommits(commitList);
      setStashes(stashList);
      setHeadCommitHash(headHash);
      setCurrentBranch(branch);
      setIsMerging(merging);
      setBranchStatus(status);
      setChangedFilesCount(count);
      setConflictFilesCount(conflictCount);
    } catch (err) {
      console.error("Failed to reload commits:", err);
    }
  }, [
    currentRepo,
    hashLength,
    setCommits,
    setStashes,
    setHeadCommitHash,
    setCurrentBranch,
    setIsMerging,
    setBranchStatus,
    setChangedFilesCount,
    setConflictFilesCount,
  ]);

  const handleContextMenu = useCallback((e: React.MouseEvent, commit: GitCommit) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      commit,
    });
  }, []);

  const handleStashContextMenu = useCallback((e: React.MouseEvent, stash: GitStash) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      stash,
    });
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  const handleResetClick = useCallback(() => {
    if (contextMenu?.commit) {
      setResetCommit(contextMenu.commit);
      setContextMenu(null);
    }
  }, [contextMenu, setResetCommit]);

  const handleCreateBranchClick = useCallback(() => {
    if (contextMenu?.commit) {
      openCreateBranchDialog(contextMenu.commit.hash);
      setContextMenu(null);
    }
  }, [contextMenu, openCreateBranchDialog]);

  const handleMergeClick = useCallback(() => {
    if (contextMenu?.commit) {
      setMergeCommit(contextMenu.commit);
      setContextMenu(null);
    }
  }, [contextMenu, setMergeCommit]);

  const handleCheckoutBranchClick = useCallback(async () => {
    if (contextMenu?.commit && currentRepo && contextMenu.commit.branches.length > 0) {
      try {
        await gitService.checkoutBranch(currentRepo, contextMenu.commit.branches[0]);
        await reloadCommits();
      } catch (err) {
        setError(`Failed to checkout branch: ${err}`);
      }
      setContextMenu(null);
    }
  }, [contextMenu, currentRepo, reloadCommits, setError]);

  const handleCheckoutCommitClick = useCallback(async () => {
    if (contextMenu?.commit && currentRepo) {
      try {
        await gitService.checkoutCommit(currentRepo, contextMenu.commit.hash);
        await reloadCommits();
      } catch (err) {
        setError(`Failed to checkout commit: ${err}`);
      }
      setContextMenu(null);
    }
  }, [contextMenu, currentRepo, reloadCommits, setError]);

  const handleRevertClick = useCallback(() => {
    if (contextMenu?.commit) {
      setRevertCommit(contextMenu.commit);
      setContextMenu(null);
    }
  }, [contextMenu, setRevertCommit]);

  const handleCherryPickClick = useCallback(() => {
    if (contextMenu?.commit) {
      setCherryPickCommit(contextMenu.commit);
      setContextMenu(null);
    }
  }, [contextMenu, setCherryPickCommit]);

  const handleApplyStash = useCallback(async () => {
    if (contextMenu?.stash && currentRepo) {
      try {
        await gitService.applyStash(currentRepo, contextMenu.stash.index);
        await reloadCommits();
      } catch (err) {
        alert(`Failed to apply stash: ${err}`);
      }
      setContextMenu(null);
    }
  }, [contextMenu, currentRepo, reloadCommits]);

  const handlePopStash = useCallback(async () => {
    if (contextMenu?.stash && currentRepo) {
      try {
        await gitService.popStash(currentRepo, contextMenu.stash.index);
        await reloadCommits();
      } catch (err) {
        alert(`Failed to pop stash: ${err}`);
      }
      setContextMenu(null);
    }
  }, [contextMenu, currentRepo, reloadCommits]);

  const handleDropStash = useCallback(async () => {
    if (contextMenu?.stash && currentRepo) {
      if (!confirm("Are you sure you want to delete this stash? This cannot be undone.")) {
        return;
      }
      try {
        await gitService.dropStash(currentRepo, contextMenu.stash.index);
        await reloadCommits();
      } catch (err) {
        alert(`Failed to drop stash: ${err}`);
      }
      setContextMenu(null);
    }
  }, [contextMenu, currentRepo, reloadCommits]);

  // Check if commit is on a different branch than current
  const isCommitOnDifferentBranch = useCallback(
    (commit: GitCommit) => {
      if (!currentBranch || commit.branches.length === 0) return false;
      return commit.branches.some((branch) => branch !== currentBranch);
    },
    [currentBranch]
  );

  // Close context menu when clicking anywhere
  useEffect(() => {
    if (contextMenu) {
      const handleClick = () => handleCloseContextMenu();
      document.addEventListener("click", handleClick);
      return () => document.removeEventListener("click", handleClick);
    }
  }, [contextMenu, handleCloseContextMenu]);

  // Create a merged and sorted list of commits and stashes
  type TableRow = { type: "commit"; data: GitCommit; index: number } | { type: "stash"; data: GitStash };

  const mergedRows = useMemo<TableRow[]>(() => {
    const rows: TableRow[] = [
      ...commits.map((commit, index) => ({ type: "commit" as const, data: commit, index })),
      ...stashes.map((stash) => ({ type: "stash" as const, data: stash })),
    ];
    return rows.sort((a, b) => b.data.timestamp - a.data.timestamp);
  }, [commits, stashes]);

  // Pre-compute which columns are active at each row (for pass-through lines)
  const activeColumnsPerRow = useMemo(() => {
    const result: Set<number>[] = commits.map(() => new Set<number>());

    commits.forEach((commit, idx) => {
      result[idx].add(commit.column);

      if (commit.parents.length > 0) {
        commit.parents.forEach((parentHash) => {
          const parent = hashToCommit.get(parentHash);
          if (parent) {
            const parentIdx = commits.findIndex((c) => c.hash === parentHash);
            if (parentIdx > idx) {
              const parentColumn = parent.column;
              for (let i = idx; i <= parentIdx; i++) {
                result[i].add(parentColumn);
              }
            }
          }
        });
      }
    });

    return result;
  }, [commits, hashToCommit]);

  return (
    <table className="commits-table">
      <thead>
        <tr>
          <th>Graph</th>
          <th>Hash</th>
          <th>Branches</th>
          <th>Message</th>
          <th>Author</th>
          {showEmailColumn && <th>Email</th>}
          <th>Date</th>
        </tr>
      </thead>
      <tbody>
        {mergedRows.map((row, idx) => {
          if (row.type === "commit") {
            const commit = row.data;
            const commitIdx = row.index;
            return (
              <tr
                key={`commit-${commit.hash}`}
                className={`${idx % 2 === 0 ? "even" : "odd"}${commit.hash === headCommitHash ? " head-commit" : ""}${commit.hash === selectedCommitHash ? " selected-commit" : ""}`}
                onClick={() => selectCommit(commit.hash)}
                onContextMenu={(e) => handleContextMenu(e, commit)}
              >
                <td className="graph-column">
                  <GraphCell
                    commit={commit}
                    hashToCommit={hashToCommit}
                    maxColumns={maxColumns}
                    activeColumns={activeColumnsPerRow[commitIdx] || new Set<number>()}
                  />
                </td>
                <td className="hash">{commit.hash}</td>
                <td className="branches">
                  {commit.branches.length > 0 ? (
                    <div className="branch-tags">
                      {commit.branches.map((branch, i) => (
                        <span key={i} className="branch-tag" style={{ backgroundColor: getBranchColor(branch) }}>
                          {branch}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="no-branch">-</span>
                  )}
                </td>
                <td className="message">{commit.message}</td>
                <td className="author">{commit.author}</td>
                {showEmailColumn && <td className="email">{commit.email}</td>}
                <td className="date">
                  {showRelativeTime ? formatRelativeTime(commit.timestamp) : formatDate(commit.timestamp)}
                </td>
              </tr>
            );
          } else {
            const stash = row.data;
            const isSelected = selectedStash?.index === stash.index;
            return (
              <tr
                key={`stash-${stash.index}`}
                className={`stash-row ${idx % 2 === 0 ? "even" : "odd"}${isSelected ? " selected-stash" : ""}`}
                onClick={() => selectStash(stash)}
                onContextMenu={(e) => handleStashContextMenu(e, stash)}
              >
                <td className="graph-column">
                  <div className="stash-icon">📦</div>
                </td>
                <td className="hash stash-id">stash@{"{" + stash.index + "}"}</td>
                <td className="branches">
                  <span className="stash-tag">STASH</span>
                </td>
                <td className="message stash-message">{stash.message}</td>
                <td className="author">-</td>
                {showEmailColumn && <td className="email">-</td>}
                <td className="date">
                  {showRelativeTime ? formatRelativeTime(stash.timestamp) : formatDate(stash.timestamp)}
                </td>
              </tr>
            );
          }
        })}
      </tbody>

      {contextMenu && (
        <div
          className="context-menu"
          style={{
            position: "fixed",
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.stash ? (
            <>
              <button className="context-menu-item" onClick={handleApplyStash}>
                Apply stash (keep in list)
              </button>
              <button className="context-menu-item" onClick={handlePopStash}>
                Pop stash (apply and remove)
              </button>
              <div className="context-menu-divider" />
              <button className="context-menu-item" onClick={handleDropStash}>
                Drop stash (delete)
              </button>
            </>
          ) : contextMenu.commit ? (
            <>
              {contextMenu.commit.branches.length > 0 && (
                <button className="context-menu-item" onClick={handleCheckoutBranchClick}>
                  Checkout this branch ({contextMenu.commit.branches[0]})...
                </button>
              )}
              <button className="context-menu-item" onClick={handleCheckoutCommitClick}>
                Checkout this commit (orphaned)...
              </button>
              <div className="context-menu-divider" />
              <button className="context-menu-item" onClick={handleResetClick}>
                Reset current branch to here...
              </button>
              <button className="context-menu-item" onClick={handleCreateBranchClick}>
                Create branch from here...
              </button>
              {isCommitOnDifferentBranch(contextMenu.commit) && (
                <button className="context-menu-item" onClick={handleMergeClick}>
                  Merge branch into this one...
                </button>
              )}
              <button className="context-menu-item" onClick={handleRevertClick}>
                Revert this commit...
              </button>
              <button className="context-menu-item" onClick={handleCherryPickClick}>
                Cherry-pick commit...
              </button>
            </>
          ) : null}
        </div>
      )}
    </table>
  );
}
