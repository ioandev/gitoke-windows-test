import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import "./InitRepoDialog.css";

interface InitRepoDialogProps {
  repoPath: string;
  onClose: () => void;
  onInitSuccess: () => void;
}

export function InitRepoDialog({ repoPath, onClose, onInitSuccess }: InitRepoDialogProps) {
  const [defaultBranch, setDefaultBranch] = useState<"main" | "master">("main");
  const [isInitializing, setIsInitializing] = useState(false);
  const [error, setError] = useState<string>("");

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isInitializing) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isInitializing, onClose]);

  async function handleInit() {
    setIsInitializing(true);
    setError("");

    try {
      const result = await gitService.initRepository(repoPath, defaultBranch);
      console.log(result);
      onInitSuccess();
      onClose();
    } catch (err) {
      setError(`Failed to initialize repository: ${err}`);
      setIsInitializing(false);
    }
  }

  return (
    <div className="init-repo-overlay" onClick={onClose}>
      <div className="init-repo-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="init-repo-header">
          <h3>Initialize Git Repository</h3>
          <button className="close-btn" onClick={onClose} disabled={isInitializing}>
            ✕
          </button>
        </div>

        {error && <div className="init-repo-error">{error}</div>}

        <div className="init-repo-content">
          <div className="info-message">
            <p>This folder is not a git repository yet.</p>
            <p><strong>Path:</strong> {repoPath}</p>
            <p>Would you like to initialize it as a git repository?</p>
          </div>

          <div className="form-group">
            <label htmlFor="defaultBranch">Default branch name:</label>
            <select
              id="defaultBranch"
              className="branch-select"
              value={defaultBranch}
              onChange={(e) => setDefaultBranch(e.target.value as "main" | "master")}
              disabled={isInitializing}
            >
              <option value="main">main</option>
              <option value="master">master</option>
            </select>
          </div>

          <div className="info-note">
            <p><strong>Note:</strong> This will create a new git repository in the selected folder. The default branch will be named "{defaultBranch}".</p>
          </div>
        </div>

        <div className="init-repo-footer">
          <button className="cancel-btn" onClick={onClose} disabled={isInitializing}>
            Cancel
          </button>
          <button
            className="init-btn"
            onClick={handleInit}
            disabled={isInitializing}
          >
            {isInitializing ? "Initializing..." : "Initialize Repository"}
          </button>
        </div>
      </div>
    </div>
  );
}
