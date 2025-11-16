import React, { useState, useEffect } from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { emit } from "@tauri-apps/api/event";
import GitHubOAuth from "./components/GitHubOAuthMulti";
import { settingsService } from "./services/settingsService";
import "./App.css";
import "./options.css";

type Category = "display" | "git" | "merge" | "terminal";

function Options() {
  const [hashLength, setHashLength] = useState<number>(10);
  const [mergeTool, setMergeTool] = useState<string>("vscode");
  const [selectedCategory, setSelectedCategory] = useState<Category>("display");
  const [sshAgentStatus, setSshAgentStatus] = useState<string>("Checking...");
  const [sshKeysFound, setSshKeysFound] = useState<string[]>([]);
  const [anonymizeCommits, setAnonymizeCommits] = useState<boolean>(false);
  const [terminalAutoCd, setTerminalAutoCd] = useState<boolean>(true);
  const [showRelativeTime, setShowRelativeTime] = useState<boolean>(true);
  const [showEmailColumn, setShowEmailColumn] = useState<boolean>(false);
  const [stashStagedOnly, setStashStagedOnly] = useState<boolean>(false);

  useEffect(() => {
    // Load hash length from localStorage
    const stored = localStorage.getItem("hashLength");
    if (stored) {
      setHashLength(parseInt(stored));
    }

    // Load merge tool preference from localStorage
    const storedMergeTool = localStorage.getItem("mergeTool");
    if (storedMergeTool) {
      setMergeTool(storedMergeTool);
    }

    // Load terminal auto-cd preference from localStorage
    const storedAutoCd = localStorage.getItem("terminalAutoCd");
    if (storedAutoCd !== null) {
      setTerminalAutoCd(storedAutoCd === "true");
    }

    // Load show relative time preference from localStorage
    const storedRelativeTime = localStorage.getItem("showRelativeTime");
    if (storedRelativeTime !== null) {
      setShowRelativeTime(storedRelativeTime === "true");
    }

    // Load show email column preference from localStorage
    const storedEmailColumn = localStorage.getItem("showEmailColumn");
    if (storedEmailColumn !== null) {
      setShowEmailColumn(storedEmailColumn === "true");
    }

    // Load stash staged only preference from localStorage
    const storedStashStagedOnly = localStorage.getItem("stashStagedOnly");
    if (storedStashStagedOnly !== null) {
      setStashStagedOnly(storedStashStagedOnly === "true");
    }

    // Load GitHub accounts and settings
    loadGitHubData();

    // Check SSH agent status when Git category is selected
    if (selectedCategory === "git") {
      checkSshAgent();
    }
  }, [selectedCategory]);

  const loadGitHubData = async () => {
    try {
      const anonymize = await settingsService.getAnonymizeCommits();
      setAnonymizeCommits(anonymize);
    } catch (err) {
      console.error("Failed to load anonymize setting:", err);
    }
  };

  const checkSshAgent = async () => {
    try {
      const result = await settingsService.checkSshAgent();
      if (result.running) {
        setSshAgentStatus(`Running (${result.keys.length} keys loaded)`);
        setSshKeysFound(result.keys);
      } else {
        setSshAgentStatus("Not running");
        setSshKeysFound([]);
      }
    } catch (err) {
      console.error("Failed to check SSH agent:", err);
      setSshAgentStatus("Unable to check");
      setSshKeysFound([]);
    }
  };

  const handleSave = async () => {
    localStorage.setItem("hashLength", hashLength.toString());
    localStorage.setItem("mergeTool", mergeTool);
    localStorage.setItem("terminalAutoCd", terminalAutoCd.toString());
    localStorage.setItem("showRelativeTime", showRelativeTime.toString());
    localStorage.setItem("showEmailColumn", showEmailColumn.toString());
    localStorage.setItem("stashStagedOnly", stashStagedOnly.toString());

    // Save anonymization setting
    try {
      await settingsService.setAnonymizeCommits(anonymizeCommits);
    } catch (err) {
      console.error("Failed to save anonymize setting:", err);
    }

    // Notify main window that settings have changed via Tauri event system
    await emit("settings-changed", { hashLength, mergeTool, terminalAutoCd, showRelativeTime, showEmailColumn });
    getCurrentWindow().close();
  };

  const handleCancel = () => {
    getCurrentWindow().close();
  };

  const handleDragStart = (e: React.MouseEvent) => {
    if (e.button === 0 && e.target === e.currentTarget) {
      getCurrentWindow().startDragging();
    }
  };

  return (
    <div className="options-container">
      <header className="options-titlebar" onMouseDown={handleDragStart}>
        <div className="options-titlebar-content">
          <img src="/icon.png" alt="Gitoke" className="options-icon" />
          <span className="options-title">Gitoke - Options</span>
        </div>
      </header>
      <div className="options-header">
        <h2>Options</h2>
      </div>

      <div className="options-content">
        {/* Left sidebar - Categories */}
        <div className="options-sidebar">
          <button
            onClick={() => setSelectedCategory("display")}
            className={`category-button ${selectedCategory === "display" ? "active" : ""}`}
          >
            Commit Display
          </button>
          <button
            onClick={() => setSelectedCategory("terminal")}
            className={`category-button ${selectedCategory === "terminal" ? "active" : ""}`}
          >
            Terminal
          </button>
          <button
            onClick={() => setSelectedCategory("merge")}
            className={`category-button ${selectedCategory === "merge" ? "active" : ""}`}
          >
            Merge Tools
          </button>
          <button
            onClick={() => setSelectedCategory("git")}
            className={`category-button ${selectedCategory === "git" ? "active" : ""}`}
          >
            Git / SSH
          </button>
        </div>

        {/* Right panel - Settings */}
        <div className="options-panel">
          {selectedCategory === "display" && (
            <div>
              <h3 className="panel-title">
                Commit Display Settings
              </h3>

              <div className="setting-group">
                <label className="setting-label">
                  Hash Length
                </label>
                <input
                  type="number"
                  min="7"
                  max="40"
                  value={hashLength}
                  onChange={(e) => setHashLength(parseInt(e.target.value) || 7)}
                  className="setting-input"
                />
                <div className="setting-description">
                  Number of characters to display for commit hashes (7-40)
                </div>
              </div>

              <div className="setting-group" style={{ marginTop: '1.5rem' }}>
                <label className="setting-label checkbox-label">
                  <input
                    type="checkbox"
                    checked={showRelativeTime}
                    onChange={(e) => setShowRelativeTime(e.target.checked)}
                  />
                  <span>Show relative time instead of absolute dates</span>
                </label>
                <div className="setting-description">
                  When enabled, commit dates will be shown as "5 minutes ago", "2 hours ago", etc.
                  instead of the full date and time.
                </div>
              </div>

              <div className="setting-group" style={{ marginTop: '1.5rem' }}>
                <label className="setting-label checkbox-label">
                  <input
                    type="checkbox"
                    checked={showEmailColumn}
                    onChange={(e) => setShowEmailColumn(e.target.checked)}
                  />
                  <span>Show Email column</span>
                </label>
                <div className="setting-description">
                  When enabled, an additional column showing commit author email addresses will be displayed.
                </div>
              </div>

              <div className="setting-group" style={{ marginTop: '1.5rem' }}>
                <label className="setting-label checkbox-label">
                  <input
                    type="checkbox"
                    checked={stashStagedOnly}
                    onChange={(e) => setStashStagedOnly(e.target.checked)}
                  />
                  <span>Stash only staged files by default</span>
                </label>
                <div className="setting-description">
                  When enabled, clicking the "Stash" button will stash only staged files if any exist.
                  Otherwise, all changes will be stashed.
                </div>
              </div>
            </div>
          )}

          {selectedCategory === "terminal" && (
            <div>
              <h3 className="panel-title">
                Terminal Settings
              </h3>

              <div className="setting-group">
                <label className="setting-label checkbox-label">
                  <input
                    type="checkbox"
                    checked={terminalAutoCd}
                    onChange={(e) => setTerminalAutoCd(e.target.checked)}
                  />
                  <span>Automatically change directory when switching repositories</span>
                </label>
                <div className="setting-description">
                  When enabled, the terminal will automatically execute a <code>cd</code> command
                  to change to the new repository's directory when you switch repositories.
                  This keeps the terminal in sync with the currently active repository.
                </div>
              </div>

              <div className="setting-group" style={{ marginTop: '1.5rem' }}>
                <label className="setting-label">
                  Terminal Behavior
                </label>
                <div className="setting-description">
                  The integrated terminal provides a shell session within Gitoke.
                  You can use it to run git commands, scripts, or any other command-line tools
                  in the context of your repository.
                </div>
              </div>
            </div>
          )}

          {selectedCategory === "merge" && (
            <div>
              <h3 className="panel-title">
                Merge Tool Configuration
              </h3>

              <div className="setting-group">
                <label className="setting-label">
                  Default Merge Tool
                </label>
                <select
                  value={mergeTool}
                  onChange={(e) => setMergeTool(e.target.value)}
                  className="setting-input"
                >
                  <option value="vscode">VSCode</option>
                  <option value="kdiff3">KDiff3</option>
                  <option value="meld">Meld</option>
                </select>
                <div className="setting-description">
                  Choose which tool to use for resolving merge conflicts
                </div>
              </div>

              <div className="setting-group">
                <label className="setting-label">
                  Tool Requirements
                </label>
                <div className="instructions-box">
                  <div className="instruction-step">
                    <strong>VSCode:</strong>
                    <p>Requires the <code>code</code> command to be available in your PATH.</p>
                    <p>To install: Open VSCode → Command Palette (Ctrl+Shift+P) → "Shell Command: Install 'code' command in PATH"</p>
                  </div>

                  <div className="instruction-step">
                    <strong>KDiff3:</strong>
                    <p>Install kdiff3 on your system:</p>
                    <code className="code-block">
                      sudo apt install kdiff3  # Debian/Ubuntu<br/>
                      sudo dnf install kdiff3  # Fedora<br/>
                      sudo pacman -S kdiff3    # Arch
                    </code>
                  </div>

                  <div className="instruction-step">
                    <strong>Meld:</strong>
                    <p>Install meld on your system:</p>
                    <code className="code-block">
                      sudo apt install meld  # Debian/Ubuntu<br/>
                      sudo dnf install meld  # Fedora<br/>
                      sudo pacman -S meld    # Arch
                    </code>
                  </div>
                </div>
              </div>
            </div>
          )}

          {selectedCategory === "git" && (
            <div>
              <h3 className="panel-title">
                Git Authentication
              </h3>

              <div className="setting-group">
                <label className="setting-label">
                  GitHub OAuth (Recommended)
                </label>
                <GitHubOAuth />
              </div>

              <div className="setting-group" style={{ marginTop: '2rem' }}>
                <label className="setting-label checkbox-label">
                  <input
                    type="checkbox"
                    checked={anonymizeCommits}
                    onChange={(e) => setAnonymizeCommits(e.target.checked)}
                  />
                  <span>Use anonymous email for commits</span>
                </label>
                <div className="setting-description">
                  When enabled, commits will use your GitHub noreply email address instead of your primary email.
                  This requires a GitHub account to be connected above.
                </div>
              </div>

              <div className="setting-group" style={{ marginTop: '2rem' }}>
                <label className="setting-label">
                  SSH Authentication (Alternative)
                </label>
                <div className="setting-description" style={{ marginBottom: '1rem' }}>
                  If you prefer SSH keys over OAuth, you can use traditional SSH authentication.
                </div>

                <div className="ssh-status">
                  {sshAgentStatus}
                </div>
                <button onClick={checkSshAgent} className="btn btn-secondary btn-small">
                  Refresh Status
                </button>
              </div>

              {sshKeysFound.length > 0 && (
                <div className="setting-group">
                  <label className="setting-label">
                    Loaded SSH Keys
                  </label>
                  <div className="ssh-keys-list">
                    {sshKeysFound.map((key, index) => (
                      <div key={index} className="ssh-key-item">
                        {key}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="setting-group">
                <label className="setting-label">
                  SSH Setup Instructions
                </label>
                <div className="instructions-box">
                  <h4>To use SSH authentication instead of OAuth:</h4>
                  
                  <div className="instruction-step">
                    <strong>1. Generate an SSH key (if you don't have one):</strong>
                    <code className="code-block">
                      ssh-keygen -t ed25519 -C "your_email@example.com"
                    </code>
                  </div>

                  <div className="instruction-step">
                    <strong>2. Add your SSH key to the ssh-agent:</strong>
                    <code className="code-block">
                      eval "$(ssh-agent -s)"<br/>
                      ssh-add ~/.ssh/id_ed25519
                    </code>
                  </div>

                  <div className="instruction-step">
                    <strong>3. Add your public key to GitHub/GitLab:</strong>
                    <code className="code-block">
                      cat ~/.ssh/id_ed25519.pub
                    </code>
                    <p>Copy the output and add it to your GitHub/GitLab account settings under SSH keys.</p>
                  </div>

                  <div className="instruction-step">
                    <strong>4. Test your connection:</strong>
                    <code className="code-block">
                      ssh -T git@github.com
                    </code>
                    <p>or for GitLab:</p>
                    <code className="code-block">
                      ssh -T git@gitlab.com
                    </code>
                  </div>

                  <div className="instruction-note">
                    <strong>Note:</strong> The ssh-agent must be running and have your keys loaded for push to work.
                    You may need to add <code>ssh-add</code> to your shell startup file (~/.bashrc, ~/.zshrc, etc.)
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer with buttons */}
      <div className="options-footer">
        <button onClick={handleCancel} className="btn btn-secondary">
          Cancel
        </button>
        <button onClick={handleSave} className="btn btn-primary">
          Save
        </button>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Options />
  </React.StrictMode>
);
