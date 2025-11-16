import { useState, useEffect } from "react";
import { gitService } from "../services/gitService";
import "./CreateBranchDialog.css";

interface CreateBranchDialogProps {
  repoPath: string;
  fromCommitHash?: string;
  onClose: () => void;
  onBranchCreated: () => void;
}

export function CreateBranchDialog({ repoPath, fromCommitHash, onClose, onBranchCreated }: CreateBranchDialogProps) {
  const [branchName, setBranchName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string>("");
  const [validationError, setValidationError] = useState<string>("");

  // Validate branch name on client side
  useEffect(() => {
    if (!branchName) {
      setValidationError("");
      return;
    }

    // Basic client-side validation
    if (branchName.startsWith("-")) {
      setValidationError("Branch name cannot start with '-'");
      return;
    }

    if (branchName.includes("..")) {
      setValidationError("Branch name cannot contain '..'");
      return;
    }

    if (branchName.includes("~") || branchName.includes("^") || branchName.includes(":")) {
      setValidationError("Branch name cannot contain ~, ^, or :");
      return;
    }

    if (branchName.includes(" ")) {
      setValidationError("Branch name cannot contain spaces");
      return;
    }

    if (branchName.endsWith(".lock")) {
      setValidationError("Branch name cannot end with '.lock'");
      return;
    }

    setValidationError("");
  }, [branchName]);

  // Handle Escape key to close dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isCreating) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCreating, onClose]);

  async function handleCreate() {
    if (!branchName.trim()) {
      setError("Branch name is required");
      return;
    }

    if (validationError) {
      setError(validationError);
      return;
    }

    setIsCreating(true);
    setError("");

    try {
      // Validate on server side first
      await gitService.validateBranchName(repoPath, branchName.trim());

      // Create the branch
      await gitService.createBranch(repoPath, branchName.trim(), fromCommitHash || null);

      onBranchCreated();
      onClose();
    } catch (err) {
      setError(`Failed to create branch: ${err}`);
      setIsCreating(false);
    }
  }

  function handleKeyPress(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !validationError && branchName.trim()) {
      handleCreate();
    }
  }

  return (
    <div className="create-branch-overlay" onClick={onClose}>
      <div className="create-branch-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="create-branch-header">
          <h3>{fromCommitHash ? "Create Branch from Commit" : "Create New Branch"}</h3>
          <button className="close-btn" onClick={onClose} disabled={isCreating}>
            ✕
          </button>
        </div>

        {error && <div className="create-branch-error">{error}</div>}

        <div className="create-branch-content">
          {fromCommitHash && (
            <div className="commit-info">
              <strong>From commit:</strong> {fromCommitHash}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="branchName">Branch name:</label>
            <input
              id="branchName"
              type="text"
              className={`branch-input ${validationError ? "invalid" : ""}`}
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={isCreating}
              placeholder="feature/new-feature"
              autoFocus
            />
            {validationError && <div className="validation-error">{validationError}</div>}
          </div>

          <div className="branch-naming-tips">
            <strong>Naming tips:</strong>
            <ul>
              <li>Use lowercase and hyphens (e.g., feature-name)</li>
              <li>Use slashes for categories (e.g., feature/name)</li>
              <li>Avoid spaces, ~, ^, :, .., and starting with -</li>
            </ul>
          </div>
        </div>

        <div className="create-branch-footer">
          <button className="cancel-btn" onClick={onClose} disabled={isCreating}>
            Cancel
          </button>
          <button
            className="create-btn"
            onClick={handleCreate}
            disabled={isCreating || !branchName.trim() || !!validationError}
          >
            {isCreating ? "Creating..." : "Create Branch"}
          </button>
        </div>
      </div>
    </div>
  );
}
