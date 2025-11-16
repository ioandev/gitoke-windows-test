import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useState, useRef } from "react";

interface MenuBarProps {
  onOpenRepo: () => void;
  recentRepos: string[];
  onOpenRecentRepo: (repo: string) => void;
  onReload: () => void;
  onOpenRepoSettings: () => void;
  onCloneFromGitHub: () => void;
  onCloneFromURL: () => void;
  onToggleTerminal: () => void;
  currentRepo: string;
}

export function MenuBar({ onOpenRepo, recentRepos, onOpenRecentRepo, onReload, onOpenRepoSettings, onCloneFromGitHub, onCloneFromURL, onToggleTerminal, currentRepo }: MenuBarProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragStartPos = useRef<{ x: number; y: number } | null>(null);

  const handleDragStart = (e: React.MouseEvent) => {
    // Only start drag if left mouse button and not clicking on a menu item or dropdown
    if (e.button === 0 && e.target === e.currentTarget) {
      dragStartPos.current = { x: e.clientX, y: e.clientY };
      setIsDragging(false);
      getCurrentWindow().startDragging();
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (dragStartPos.current) {
      const dx = Math.abs(e.clientX - dragStartPos.current.x);
      const dy = Math.abs(e.clientY - dragStartPos.current.y);
      if (dx > 5 || dy > 5) {
        setIsDragging(true);
      }
    }
  };

  const handleMouseUp = () => {
    dragStartPos.current = null;
    setTimeout(() => setIsDragging(false), 100);
  };

  const handleIconClick = () => {
    if (!isDragging) {
      alert("Hello from Gitoke!");
    }
  };

  async function openOptions() {
    try {
      console.log("Opening options window...");
      
      // In dev mode, use the dev server URL, in production use the file path
      const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const url = isDev 
        ? `http://localhost:1420/options.html`
        : 'options.html';

      console.log("Using URL:", url);

      // Get main window position and size
      const mainWindow = getCurrentWindow();
      console.log("Main window:", mainWindow);
      
      const mainPosition = await mainWindow.outerPosition();
      console.log("Main position:", mainPosition);
      
      const mainSize = await mainWindow.outerSize();
      console.log("Main size:", mainSize);

      // Calculate center position for options window
      const optionsWidth = 900;
      const optionsHeight = 600;
      const x = mainPosition.x + Math.floor((mainSize.width - optionsWidth) / 2);
      const y = mainPosition.y + Math.floor((mainSize.height - optionsHeight) / 2);

      console.log("Creating options window at position:", { x, y, width: optionsWidth, height: optionsHeight });

      // Create options window
      const optionsWindow = new WebviewWindow("options", {
        url,
        title: "Options",
        width: optionsWidth,
        height: optionsHeight,
        x,
        y,
        resizable: false,
        center: false,
        visible: true,
        decorations: false,
      });

      console.log("WebviewWindow instance created:", optionsWindow);

      optionsWindow.once("tauri://created", () => {
        console.log("✅ Options window created successfully");
      });

      optionsWindow.once("tauri://error", (e) => {
        console.error("❌ Error creating options window:", e);
      });

    } catch (error) {
      console.error("❌ Exception while opening options window:", error);
    }
  }

  return (
    <header className="menu-bar" onMouseDown={handleDragStart} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}>
      <div className="menu-bar-left">
        <div className="menu-item">
          <span>File</span>
          <div className="dropdown">
            <button onClick={onOpenRepo}>Open Repository...</button>
            <button onClick={onCloneFromGitHub}>Clone from GitHub...</button>
            <button onClick={onCloneFromURL}>Clone from URL...</button>
            {recentRepos.length > 0 && (
              <>
                <div className="divider"></div>
                <div className="submenu-label">Open Recent...</div>
                {recentRepos.slice(0, 10).map((repo, idx) => {
                  const projectName = repo.split('/').pop() || repo;
                  return (
                    <button key={idx} onClick={() => onOpenRecentRepo(repo)}>
                      {projectName} <span style={{ opacity: 0.5 }}>{repo}</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>
        <div className="menu-item">
          <span>Tools</span>
          <div className="dropdown">
            <button onClick={onReload}>Reload</button>
            <button onClick={onOpenRepoSettings} disabled={!currentRepo}>
              Repo Settings
            </button>
            <button onClick={onToggleTerminal} disabled={!currentRepo}>
              Toggle Terminal
            </button>
            <button onClick={openOptions}>Options</button>
          </div>
        </div>
      </div>
      <div className="menu-bar-center">
        <img 
          src="/icon.png" 
          alt="Gitoke" 
          className="app-icon" 
          onClick={handleIconClick}
          draggable={false}
          style={{ pointerEvents: 'auto' }}
        />
        <span className="app-title">Gitoke</span>
      </div>
    </header>
  );
}
