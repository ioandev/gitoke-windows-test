import { useEffect, useRef } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import { MenuBar } from "./components/MenuBar";
import { CommitsTable } from "./components/CommitsTable";
import { ChangesPanel } from "./components/ChangesPanel";
import { CommitDetailPanel } from "./components/CommitDetailPanel";
import { StashDetailPanel } from "./components/StashDetailPanel";
import { CommitDialog } from "./components/CommitDialog";
import { PushDialog } from "./components/PushDialog";
import { ResetDialog } from "./components/ResetDialog";
import { CreateBranchDialog } from "./components/CreateBranchDialog";
import { MergeBranchDialog } from "./components/MergeBranchDialog";
import { RevertDialog } from "./components/RevertDialog";
import { CherryPickDialog } from "./components/CherryPickDialog";
import { RepoSettings } from "./components/RepoSettings";
import { CloneFromGitHubDialog } from "./components/CloneFromGitHubDialog";
import { CloneFromURLDialog } from "./components/CloneFromURLDialog";
import { InitRepoDialog } from "./components/InitRepoDialog";
import { TerminalPanel } from "./components/TerminalPanel";
import { StashDialog } from "./components/StashDialog";
import { StashListDialog } from "./components/StashListDialog";
import { useVerticalResize } from "./hooks/useVerticalResize";
import { useAppStore } from "./stores/useAppStore";
import { gitService } from "./services/gitService";
import "./App.css";

function App() {
  // Get state from store
  const currentRepo = useAppStore((s) => s.currentRepo);
  const commits = useAppStore((s) => s.commits);
  const recentRepos = useAppStore((s) => s.recentRepos);
  const hashLength = useAppStore((s) => s.hashLength);
  const loading = useAppStore((s) => s.loading);
  const error = useAppStore((s) => s.error);
  const selectedCommitHash = useAppStore((s) => s.selectedCommitHash);
  const changedFilesCount = useAppStore((s) => s.changedFilesCount);
  const conflictFilesCount = useAppStore((s) => s.conflictFilesCount);
  const showCommitDialog = useAppStore((s) => s.showCommitDialog);
  const showPushDialog = useAppStore((s) => s.showPushDialog);
  const resetCommit = useAppStore((s) => s.resetCommit);
  const showCreateBranchDialog = useAppStore((s) => s.showCreateBranchDialog);
  const createBranchFromCommit = useAppStore((s) => s.createBranchFromCommit);
  const showStashDialog = useAppStore((s) => s.showStashDialog);
  const showStashListDialog = useAppStore((s) => s.showStashListDialog);
  const mergeCommit = useAppStore((s) => s.mergeCommit);
  const revertCommit = useAppStore((s) => s.revertCommit);
  const cherryPickCommit = useAppStore((s) => s.cherryPickCommit);
  const currentBranch = useAppStore((s) => s.currentBranch);
  const isMerging = useAppStore((s) => s.isMerging);
  const githubAccounts = useAppStore((s) => s.githubAccounts);
  const selectedAccountId = useAppStore((s) => s.selectedAccountId);
  const showRepoSettings = useAppStore((s) => s.showRepoSettings);
  const branchStatus = useAppStore((s) => s.branchStatus);
  const showCloneDialog = useAppStore((s) => s.showCloneDialog);
  const showCloneFromURLDialog = useAppStore((s) => s.showCloneFromURLDialog);
  const cachedGithubAccounts = useAppStore((s) => s.cachedGithubAccounts);
  const showInitRepoDialog = useAppStore((s) => s.showInitRepoDialog);
  const initRepoPath = useAppStore((s) => s.initRepoPath);
  const bottomPanelOpen = useAppStore((s) => s.bottomPanelOpen);
  const activeTab = useAppStore((s) => s.activeTab);
  const selectedStash = useAppStore((s) => s.selectedStash);
  const autoCdEnabled = useAppStore((s) => s.autoCdEnabled);

  // Get actions from store
  const setShowCommitDialog = useAppStore((s) => s.setShowCommitDialog);
  const setShowPushDialog = useAppStore((s) => s.setShowPushDialog);
  const setResetCommit = useAppStore((s) => s.setResetCommit);
  const setShowCreateBranchDialog = useAppStore((s) => s.setShowCreateBranchDialog);
  const setShowStashDialog = useAppStore((s) => s.setShowStashDialog);
  const setShowStashListDialog = useAppStore((s) => s.setShowStashListDialog);
  const setMergeCommit = useAppStore((s) => s.setMergeCommit);
  const setRevertCommit = useAppStore((s) => s.setRevertCommit);
  const setCherryPickCommit = useAppStore((s) => s.setCherryPickCommit);
  const setShowRepoSettings = useAppStore((s) => s.setShowRepoSettings);
  const setShowCloneDialog = useAppStore((s) => s.setShowCloneDialog);
  const setShowCloneFromURLDialog = useAppStore((s) => s.setShowCloneFromURLDialog);
  const setShowInitRepoDialog = useAppStore((s) => s.setShowInitRepoDialog);
  const setInitRepoPath = useAppStore((s) => s.setInitRepoPath);
  const setBottomPanelOpen = useAppStore((s) => s.setBottomPanelOpen);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const closeCreateBranchDialog = useAppStore((s) => s.closeCreateBranchDialog);
  const setHashLength = useAppStore((s) => s.setHashLength);
  const setAutoCdEnabled = useAppStore((s) => s.setAutoCdEnabled);
  const setShowRelativeTime = useAppStore((s) => s.setShowRelativeTime);
  const setShowEmailColumn = useAppStore((s) => s.setShowEmailColumn);
  const setLoading = useAppStore((s) => s.setLoading);
  const setError = useAppStore((s) => s.setError);
  const setIsMerging = useAppStore((s) => s.setIsMerging);
  const setChangedFilesCount = useAppStore((s) => s.setChangedFilesCount);
  const setConflictFilesCount = useAppStore((s) => s.setConflictFilesCount);

  // Get store actions (async operations)
  const loadCommits = useAppStore((s) => s.loadCommits);
  const loadRecentRepos = useAppStore((s) => s.loadRecentRepos);
  const loadLastRepo = useAppStore((s) => s.loadLastRepo);
  const openRecentRepo = useAppStore((s) => s.openRecentRepo);
  const selectRepoAction = useAppStore((s) => s.selectRepo);
  const refreshStatus = useAppStore((s) => s.refreshStatus);
  const loadGithubAccounts = useAppStore((s) => s.loadGithubAccounts);
  const loadAndCacheGithubAccounts = useAppStore((s) => s.loadAndCacheGithubAccounts);
  const changeGithubAccount = useAppStore((s) => s.changeGithubAccount);

  const terminalWriteFnRef = useRef<((cmd: string) => void) | null>(null);
  const previousRepoRef = useRef<string>("");

  const { height: bottomPanelHeight, handleResizeStart } = useVerticalResize({
    initialHeight: 40,
    minHeight: 20,
    maxHeight: 80,
  });

  // Initial loading
  useEffect(() => {
    loadRecentRepos();
    loadLastRepo();
    loadAndCacheGithubAccounts();
  }, [loadRecentRepos, loadLastRepo, loadAndCacheGithubAccounts]);

  // Load GitHub accounts when repo changes
  useEffect(() => {
    if (currentRepo) {
      loadGithubAccounts(currentRepo);
    }
  }, [currentRepo, loadGithubAccounts]);

  // Settings changes listener
  useEffect(() => {
    const unlisten = listen("settings-changed", () => {
      const stored = localStorage.getItem("hashLength");
      if (stored) setHashLength(parseInt(stored));

      const autoCdStored = localStorage.getItem("terminalAutoCd");
      if (autoCdStored !== null) setAutoCdEnabled(autoCdStored === "true");

      const relativeTimeStored = localStorage.getItem("showRelativeTime");
      if (relativeTimeStored !== null) setShowRelativeTime(relativeTimeStored === "true");

      const emailColumnStored = localStorage.getItem("showEmailColumn");
      if (emailColumnStored !== null) setShowEmailColumn(emailColumnStored === "true");
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [setHashLength, setAutoCdEnabled, setShowRelativeTime, setShowEmailColumn]);

  // GitHub account changes listener
  useEffect(() => {
    const unlisten = listen("github-accounts-changed", () => {
      loadAndCacheGithubAccounts();
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [loadAndCacheGithubAccounts]);

  // Auto-cd terminal when repo changes
  useEffect(() => {
    if (autoCdEnabled && terminalWriteFnRef.current && currentRepo && previousRepoRef.current !== currentRepo) {
      previousRepoRef.current = currentRepo;
      setTimeout(() => {
        if (terminalWriteFnRef.current) {
          terminalWriteFnRef.current(`cd ${JSON.stringify(currentRepo)}\n`);
        }
      }, 100);
    }
  }, [currentRepo, autoCdEnabled]);

  // Reload commits when hash length changes
  useEffect(() => {
    if (currentRepo) {
      loadCommits(currentRepo);
    }
  }, [hashLength, currentRepo, loadCommits]);

  // File watcher management
  useEffect(() => {
    if (currentRepo) {
      gitService.startFileWatcher(currentRepo).catch((err) => console.error("Failed to start file watcher:", err));
      refreshStatus(currentRepo);
    } else {
      gitService.stopFileWatcher().catch((err) => console.error("Failed to stop file watcher:", err));
      setChangedFilesCount(0);
      setConflictFilesCount(0);
    }

    return () => {
      gitService.stopFileWatcher().catch((err) => console.error("Failed to stop file watcher:", err));
    };
  }, [currentRepo, refreshStatus, setChangedFilesCount, setConflictFilesCount]);

  // File change event listeners
  useEffect(() => {
    const unlistenFileChanges = listen<number>("file-changes-count", (event) => {
      setChangedFilesCount(event.payload);
    });

    const unlistenConflictCount = listen<number>("conflict-count", (event) => {
      setConflictFilesCount(event.payload);
    });

    return () => {
      unlistenFileChanges.then((fn) => fn());
      unlistenConflictCount.then((fn) => fn());
    };
  }, [setChangedFilesCount, setConflictFilesCount]);

  // Handlers - now much simpler!
  async function handleSelectRepo() {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Select Git Repository",
      });

      if (selected && typeof selected === "string") {
        await selectRepoAction(selected);
      }
    } catch (err) {
      setError(`Failed to select repository: ${err}`);
    }
  }

  const handleReload = () => {
    if (currentRepo) {
      loadCommits(currentRepo);
      refreshStatus(currentRepo);
    }
  };

  const handleOperationSuccess = () => {
    if (currentRepo) {
      loadCommits(currentRepo);
      refreshStatus(currentRepo);
    }
  };

  const handleCommitDialogClose = () => {
    if (currentRepo) {
      refreshStatus(currentRepo);
      gitService.isMerging(currentRepo).then((merging) => setIsMerging(merging));
    }
    setShowCommitDialog(false);
  };

  async function handleCompleteMerge() {
    if (!currentRepo) return;

    try {
      await gitService.completeMerge(currentRepo);
      await loadCommits(currentRepo);
      setIsMerging(false);
      setChangedFilesCount(0);
      setConflictFilesCount(0);
    } catch (err) {
      setError(`Failed to complete merge: ${err}`);
    }
  }

  async function handleAbortMerge() {
    if (!currentRepo) return;

    if (!confirm("Are you sure you want to abort the merge? All merge changes will be discarded.")) {
      return;
    }

    try {
      await gitService.abortMerge(currentRepo);
      await loadCommits(currentRepo);
      setIsMerging(false);
      setChangedFilesCount(0);
      setConflictFilesCount(0);
    } catch (err) {
      setError(`Failed to abort merge: ${err}`);
    }
  }

  async function handleFetch() {
    if (!currentRepo) return;

    try {
      setLoading(true);
      await gitService.fetchFromRemote(currentRepo);
      await loadCommits(currentRepo);
    } catch (err) {
      setError(`Failed to fetch: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleFetchAll() {
    if (!currentRepo) return;

    try {
      setLoading(true);
      await gitService.fetchAllRemotes(currentRepo);
      await loadCommits(currentRepo);
    } catch (err) {
      setError(`Failed to fetch all: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  async function handlePull() {
    if (!currentRepo) return;

    try {
      setLoading(true);
      await gitService.pullFromRemote(currentRepo);
      await loadCommits(currentRepo);
      await refreshStatus(currentRepo);
    } catch (err) {
      setError(`Failed to pull: ${err}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleCloneSuccess(repoPath: string) {
    await selectRepoAction(repoPath);
    await loadAndCacheGithubAccounts();
  }

  async function handleInitRepoSuccess() {
    if (initRepoPath) {
      await loadCommits(initRepoPath);
    }
  }

  return (
    <div className="app-container">
      <MenuBar
        onOpenRepo={handleSelectRepo}
        recentRepos={recentRepos}
        onOpenRecentRepo={openRecentRepo}
        onReload={handleReload}
        onOpenRepoSettings={() => setShowRepoSettings(true)}
        onCloneFromGitHub={() => setShowCloneDialog(true)}
        onCloneFromURL={() => setShowCloneFromURLDialog(true)}
        onToggleTerminal={() => {
          setActiveTab("terminal");
          setBottomPanelOpen(true);
        }}
        currentRepo={currentRepo}
      />

      <div className="controls">
        {currentRepo && (
          <>
            <button className="fetch-btn" onClick={handleFetch} title="Fetch from remote">
              ⬇ Fetch {branchStatus.behind > 0 ? `(↓${branchStatus.behind})` : ""}
            </button>
            <button className="fetch-all-btn" onClick={handleFetchAll} title="Fetch from all remotes">
              ⇊
            </button>
            <button
              className="create-branch-btn"
              onClick={() => setShowCreateBranchDialog(true)}
              title="Create new branch"
            >
              🌿 Create Branch
            </button>
            <button
              className="commit-btn"
              onClick={() => setShowCommitDialog(true)}
              disabled={changedFilesCount === 0 && conflictFilesCount === 0}
              title={
                conflictFilesCount > 0
                  ? `Resolve ${conflictFilesCount} conflict${conflictFilesCount > 1 ? "s" : ""}`
                  : changedFilesCount > 0
                    ? `Commit ${changedFilesCount} changes`
                    : "No changes to commit"
              }
            >
              Commit{" "}
              {conflictFilesCount > 0
                ? `(${conflictFilesCount})`
                : changedFilesCount > 0
                  ? `(${changedFilesCount})`
                  : ""}
            </button>
            <button className="push-btn" onClick={() => setShowPushDialog(true)} title="Push to remote">
              ⬆ Push {branchStatus.ahead > 0 ? `(↑${branchStatus.ahead})` : ""}
            </button>
            <button
              className="stash-btn"
              onClick={() => setShowStashDialog(true)}
              title="Stash changes"
              disabled={changedFilesCount === 0}
            >
              📦 Stash
            </button>
            <button
              className="view-stashes-btn"
              onClick={() => setShowStashListDialog(true)}
              title="View and manage stashes"
            >
              📋
            </button>
            <button className="pull-btn" onClick={handlePull} title="Pull from remote">
              ⤓ Pull {branchStatus.behind > 0 ? `(↓${branchStatus.behind})` : ""}
            </button>
            <button
              className="folder-btn"
              onClick={() => gitService.openFolder(currentRepo)}
              title="Open folder in file manager"
            >
              📁
            </button>
            <button
              className="terminal-btn"
              onClick={() => {
                setActiveTab("terminal");
                setBottomPanelOpen(true);
              }}
              title="Toggle terminal"
            >
              💻
            </button>
            {githubAccounts.length > 0 && (
              <div className="github-account-selector">
                <label htmlFor="github-account-select">GitHub:</label>
                <select
                  id="github-account-select"
                  value={selectedAccountId}
                  onChange={(e) => changeGithubAccount(currentRepo, e.target.value)}
                  title="Select GitHub account for push"
                >
                  <option value="">SSH (default)</option>
                  {githubAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.username}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}
      </div>

      {error && <div className="error">{error}</div>}
      {loading && <div className="loading">Loading commits...</div>}

      {!loading && currentRepo && <div className="current-repo">Repository: {currentRepo}</div>}

      {isMerging && (
        <div className="merge-warning">
          <div className="merge-warning-content">
            <span className="merge-warning-icon">⚠️</span>
            <span className="merge-warning-text">
              Merge in progress -{" "}
              {conflictFilesCount > 0
                ? `Resolve ${conflictFilesCount} conflict${conflictFilesCount > 1 ? "s" : ""} first`
                : "Ready to complete merge"}
            </span>
            <button
              className="complete-merge-btn"
              onClick={handleCompleteMerge}
              disabled={conflictFilesCount > 0}
              title={
                conflictFilesCount > 0 ? "Resolve all conflicts before completing merge" : "Complete the merge commit"
              }
            >
              Complete Merge
            </button>
            <button
              className="abort-merge-btn"
              onClick={handleAbortMerge}
              title="Abort merge and discard all changes"
            >
              Abort Merge
            </button>
          </div>
        </div>
      )}

      <div
        className="main-content"
        style={bottomPanelOpen ? { paddingBottom: `${bottomPanelHeight}vh` } : undefined}
      >
        {!loading && commits.length > 0 && (
          <div className="table-container">
            <CommitsTable />
          </div>
        )}
        {!loading && commits.length === 0 && currentRepo && !error && (
          <div className="empty-state">No commits found in this repository.</div>
        )}

        {!currentRepo && !loading && (
          <div className="empty-state">Select a Git repository to view its commit history.</div>
        )}
      </div>

      {bottomPanelOpen && currentRepo && (
        <div className="bottom-panel" style={{ height: `${bottomPanelHeight}vh` }}>
          <div className="resize-handle" onMouseDown={handleResizeStart}></div>
          <div className="bottom-panel-tabs">
            <button
              className={`tab-button ${activeTab === "changes" ? "active" : ""}`}
              onClick={() => setActiveTab("changes")}
            >
              Changes
            </button>
            {selectedCommitHash && (
              <button
                className={`tab-button ${activeTab === "commit-details" ? "active" : ""}`}
                onClick={() => setActiveTab("commit-details")}
              >
                Commit Details
              </button>
            )}
            {selectedStash && (
              <button
                className={`tab-button ${activeTab === "view-stash" ? "active" : ""}`}
                onClick={() => setActiveTab("view-stash")}
              >
                View Stash
              </button>
            )}
            <button
              className={`tab-button ${activeTab === "terminal" ? "active" : ""}`}
              onClick={() => setActiveTab("terminal")}
            >
              Terminal
            </button>
            <button className="close-panel-button" onClick={() => setBottomPanelOpen(false)} title="Close Panel">
              ×
            </button>
          </div>

          {activeTab === "changes" && (
            <ChangesPanel
              repoPath={currentRepo}
              onClose={() => setBottomPanelOpen(false)}
              embedded={true}
              onStashCreated={handleOperationSuccess}
            />
          )}

          {activeTab === "commit-details" && selectedCommitHash && (
            <CommitDetailPanel
              repoPath={currentRepo}
              commitHash={selectedCommitHash}
              commit={commits.find((c) => c.hash === selectedCommitHash)}
              onClose={() => setBottomPanelOpen(false)}
              embedded={true}
            />
          )}

          {activeTab === "view-stash" && selectedStash && (
            <StashDetailPanel
              repoPath={currentRepo}
              stashIndex={selectedStash.index}
              stash={selectedStash}
              onClose={() => setBottomPanelOpen(false)}
              embedded={true}
            />
          )}

          {activeTab === "terminal" && (
            <TerminalPanel
              isOpen={true}
              onClose={() => setBottomPanelOpen(false)}
              repositoryPath={currentRepo}
              embedded={true}
              onTerminalReady={(fn) => {
                terminalWriteFnRef.current = fn;
              }}
            />
          )}
        </div>
      )}

      {showCommitDialog && currentRepo && (
        <CommitDialog
          repoPath={currentRepo}
          onClose={handleCommitDialogClose}
          onCommitSuccess={handleOperationSuccess}
          conflictCount={conflictFilesCount}
          onStashCreated={handleOperationSuccess}
        />
      )}

      {showPushDialog && currentRepo && (
        <PushDialog
          repoPath={currentRepo}
          onClose={() => setShowPushDialog(false)}
          onPushSuccess={handleOperationSuccess}
        />
      )}

      {resetCommit && currentRepo && (
        <ResetDialog
          repoPath={currentRepo}
          commit={resetCommit}
          onClose={() => setResetCommit(null)}
          onResetSuccess={handleOperationSuccess}
        />
      )}

      {showCreateBranchDialog && currentRepo && (
        <CreateBranchDialog
          repoPath={currentRepo}
          fromCommitHash={createBranchFromCommit}
          onClose={closeCreateBranchDialog}
          onBranchCreated={handleOperationSuccess}
        />
      )}

      {showStashDialog && currentRepo && (
        <StashDialog
          repoPath={currentRepo}
          onClose={() => setShowStashDialog(false)}
          onStashCreated={handleOperationSuccess}
          stagedFilesCount={0}
          unstagedFilesCount={changedFilesCount}
        />
      )}

      {showStashListDialog && currentRepo && (
        <StashListDialog
          repoPath={currentRepo}
          onClose={() => setShowStashListDialog(false)}
          onStashApplied={handleOperationSuccess}
        />
      )}

      {mergeCommit && currentRepo && (
        <MergeBranchDialog
          repoPath={currentRepo}
          commit={mergeCommit}
          currentBranch={currentBranch}
          onClose={() => setMergeCommit(null)}
          onMergeSuccess={handleOperationSuccess}
        />
      )}

      {revertCommit && currentRepo && (
        <RevertDialog
          repoPath={currentRepo}
          commit={revertCommit}
          onClose={() => setRevertCommit(null)}
          onRevertSuccess={handleOperationSuccess}
        />
      )}

      {cherryPickCommit && currentRepo && (
        <CherryPickDialog
          repoPath={currentRepo}
          commit={cherryPickCommit}
          currentBranch={currentBranch}
          onClose={() => setCherryPickCommit(null)}
          onCherryPickSuccess={handleOperationSuccess}
        />
      )}

      {showRepoSettings && currentRepo && (
        <RepoSettings repoPath={currentRepo} onClose={() => setShowRepoSettings(false)} />
      )}

      {showCloneDialog && (
        <CloneFromGitHubDialog
          onClose={() => setShowCloneDialog(false)}
          onSuccess={handleCloneSuccess}
          preloadedAccounts={cachedGithubAccounts}
        />
      )}

      {showCloneFromURLDialog && (
        <CloneFromURLDialog onClose={() => setShowCloneFromURLDialog(false)} onSuccess={handleCloneSuccess} />
      )}

      {showInitRepoDialog && initRepoPath && (
        <InitRepoDialog
          repoPath={initRepoPath}
          onClose={() => {
            setShowInitRepoDialog(false);
            setInitRepoPath("");
          }}
          onInitSuccess={handleInitRepoSuccess}
        />
      )}
    </div>
  );
}

export default App;
