# Terminal Implementation Plan for Gitoke

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Prerequisites](#prerequisites)
4. [Dependencies](#dependencies)
5. [Cross-Platform Considerations](#cross-platform-considerations)
6. [Backend Implementation (Rust)](#backend-implementation-rust)
7. [Frontend Implementation (React)](#frontend-implementation-react)
8. [UI Integration](#ui-integration)
9. [Event Handling & Lifecycle](#event-handling--lifecycle)
10. [Testing Strategy](#testing-strategy)
11. [Troubleshooting](#troubleshooting)
12. [Future Enhancements](#future-enhancements)

---

## Overview

This document provides a comprehensive plan for implementing an embedded terminal emulator in Gitoke using:
- **Frontend**: `@xterm/xterm` v5.x (modern scoped package)
- **Backend**: `tauri-plugin-pty` or `portable-pty` for cross-platform PTY support
- **Integration**: Bottom panel terminal (similar to VS Code's integrated terminal)

### Goals
- ✅ Full interactive terminal with shell access
- ✅ Cross-platform support (Linux, macOS, Windows)
- ✅ Opens in current repository directory
- ✅ Integrates seamlessly with existing Gitoke UI
- ✅ Proper lifecycle management (spawn, resize, cleanup)

### Estimated Implementation Time
- **With existing codebase familiarity**: 8-12 hours
- **Without**: 12-16 hours

---

## Architecture

### High-Level Flow
```
┌─────────────────────────────────────────────────┐
│  Frontend (React + TypeScript)                  │
│  ┌───────────────────────────────────────────┐  │
│  │  Terminal.tsx                             │  │
│  │  - @xterm/xterm Terminal instance         │  │
│  │  - @xterm/addon-fit for resizing          │  │
│  │  - Event handlers (input/output/resize)   │  │
│  └───────────────────────────────────────────┘  │
│                    ↕ Tauri IPC                   │
└─────────────────────────────────────────────────┘
                     ↕
┌─────────────────────────────────────────────────┐
│  Backend (Rust)                                  │
│  ┌───────────────────────────────────────────┐  │
│  │  pty.rs                                   │  │
│  │  - PTY process spawning                   │  │
│  │  - Shell detection (platform-specific)    │  │
│  │  - Bidirectional data streaming           │  │
│  │  - Process lifecycle management           │  │
│  └───────────────────────────────────────────┘  │
│                    ↕ PTY API                     │
└─────────────────────────────────────────────────┘
                     ↕
┌─────────────────────────────────────────────────┐
│  Native Shell Process                            │
│  - bash/zsh (Linux/macOS)                       │
│  - PowerShell/CMD (Windows)                     │
└─────────────────────────────────────────────────┘
```

### Data Flow
1. **Startup**: Frontend requests PTY spawn → Backend creates shell process
2. **User Input**: Frontend sends keystrokes → Backend writes to PTY → Shell receives
3. **Shell Output**: Shell writes → Backend reads PTY → Frontend displays in xterm
4. **Resize**: Frontend detects resize → Backend updates PTY size → Shell reflows
5. **Cleanup**: Frontend closes → Backend kills process → Resources freed

---

## Prerequisites

### Knowledge Requirements
- ✅ Basic Rust (async/await, channels, traits)
- ✅ React Hooks (useState, useEffect, useRef)
- ✅ TypeScript
- ✅ Tauri IPC concepts (commands, events)

### System Requirements
- **Linux**: Any modern distribution
- **macOS**: 10.13+ (High Sierra or later)
- **Windows**: Windows 10 1809+ (October 2018 Update) for ConPTY

---

## Dependencies

### Backend (Rust)

#### Option A: Using tauri-plugin-pty (Simpler)
```toml
# src-tauri/Cargo.toml
[dependencies]
tauri-plugin-pty = "0.1.1"
```

#### Option B: Using portable-pty directly (More Control)
```toml
# src-tauri/Cargo.toml
[dependencies]
portable-pty = "0.9.0"
tokio = { version = "1", features = ["full"] }
```

**Recommendation**: Start with `portable-pty` directly as it's more mature and battle-tested (used in WezTerm). The API is straightforward.

### Frontend (React)

```bash
npm install @xterm/xterm @xterm/addon-fit
```

**Package Details**:
- `@xterm/xterm`: Core terminal emulator (replaces old `xterm` package)
- `@xterm/addon-fit`: Addon for automatic terminal resizing

**Current Gitoke Dependencies** (no conflicts):
- React 19.0.2
- TypeScript 5.x
- Vite 7.2.2

---

## Cross-Platform Considerations

### Shell Detection Strategy

#### Linux & macOS
```rust
// Automatic shell detection
let shell = std::env::var("SHELL").unwrap_or_else(|_| {
    // Fallback to bash if $SHELL not set
    "/bin/bash".to_string()
});
```

#### Windows
```rust
// Must explicitly specify - no automatic detection
let shell = if which::which("pwsh").is_ok() {
    "pwsh.exe"  // PowerShell 7+ (preferred)
} else {
    "powershell.exe"  // PowerShell 5.x (fallback)
};
```

### Platform-Specific Gotchas

| Platform | Issue | Solution |
|----------|-------|----------|
| **Windows** | PTY slave must not be dropped immediately | Keep slave handle alive until process exits |
| **Windows** | No automatic shell detection | Implement explicit detection (pwsh → powershell → cmd) |
| **Windows** | ConPTY requires Win10 1809+ | Portable-pty handles fallback to WinPTY automatically |
| **macOS** | Font rendering may differ | Test with system fonts, avoid hardcoding fonts |
| **Linux** | Different distros have different default shells | Always respect $SHELL environment variable |
| **All** | Terminal resize timing | Debounce resize events to avoid excessive PTY updates |

### Working Directory Setup

All platforms should start in the repository directory:
```rust
use std::env;

let cwd = env::current_dir()
    .unwrap_or_else(|_| PathBuf::from("/"));
```

For Gitoke specifically, you'll want to pass the current repository path from the frontend.

---

## Backend Implementation (Rust)

### File Structure
```
src-tauri/src/
├── main.rs          # Register terminal commands
├── lib.rs           # Existing code
└── terminal.rs      # NEW: Terminal/PTY management
```

### Step 1: Create `src-tauri/src/terminal.rs`

```rust
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};
use tokio::sync::mpsc;

/// Terminal session state
pub struct TerminalState {
    sessions: Arc<Mutex<HashMap<u32, TerminalSession>>>,
    next_id: Arc<Mutex<u32>>,
}

impl TerminalState {
    pub fn new() -> Self {
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
            next_id: Arc::new(Mutex::new(0)),
        }
    }
}

/// Individual terminal session
struct TerminalSession {
    writer: Box<dyn Write + Send>,
    #[allow(dead_code)]
    child: Box<dyn portable_pty::Child + Send>,
}

#[derive(Serialize, Deserialize)]
pub struct SpawnRequest {
    cols: u16,
    rows: u16,
    cwd: Option<String>,
}

#[derive(Serialize)]
pub struct SpawnResponse {
    id: u32,
}

#[derive(Serialize, Clone)]
struct TerminalOutput {
    id: u32,
    data: String,
}

/// Detect the appropriate shell for the platform
fn get_default_shell() -> String {
    #[cfg(target_os = "windows")]
    {
        // Try PowerShell 7+ first, then PowerShell 5.x, then CMD
        if which::which("pwsh").is_ok() {
            "pwsh.exe".to_string()
        } else if which::which("powershell").is_ok() {
            "powershell.exe".to_string()
        } else {
            "cmd.exe".to_string()
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        // Respect $SHELL environment variable on Unix-like systems
        std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string())
    }
}

/// Spawn a new terminal session
#[tauri::command]
pub async fn spawn_terminal(
    request: SpawnRequest,
    state: State<'_, TerminalState>,
    app_handle: tauri::AppHandle,
) -> Result<SpawnResponse, String> {
    let pty_system = native_pty_system();

    // Create PTY with specified size
    let pair = pty_system
        .openpty(PtySize {
            rows: request.rows,
            cols: request.cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Failed to open PTY: {}", e))?;

    // Build shell command
    let shell = get_default_shell();
    let mut cmd = CommandBuilder::new(&shell);

    // Set working directory
    if let Some(cwd) = request.cwd {
        cmd.cwd(&cwd);
    }

    // Spawn child process
    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("Failed to spawn shell: {}", e))?;

    // Get reader and writer
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.try_clone_writer().map_err(|e| e.to_string())?;

    // Allocate session ID
    let id = {
        let mut next_id = state.next_id.lock().unwrap();
        let id = *next_id;
        *next_id += 1;
        id
    };

    // Store session
    {
        let mut sessions = state.sessions.lock().unwrap();
        sessions.insert(
            id,
            TerminalSession {
                writer: Box::new(writer),
                child: Box::new(child),
            },
        );
    }

    // Spawn reader task
    let app_handle_clone = app_handle.clone();
    tokio::spawn(async move {
        let mut buf = [0u8; 8192];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => {
                    // EOF - shell process exited
                    let _ = app_handle_clone.emit_all(
                        "terminal-exit",
                        TerminalOutput {
                            id,
                            data: String::new(),
                        },
                    );
                    break;
                }
                Ok(n) => {
                    // Send output to frontend
                    let data = String::from_utf8_lossy(&buf[..n]).to_string();
                    let _ = app_handle_clone.emit_all(
                        "terminal-output",
                        TerminalOutput { id, data },
                    );
                }
                Err(e) => {
                    eprintln!("Error reading from PTY: {}", e);
                    break;
                }
            }
        }
    });

    Ok(SpawnResponse { id })
}

/// Write data to terminal
#[tauri::command]
pub async fn write_terminal(
    id: u32,
    data: String,
    state: State<'_, TerminalState>,
) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap();

    if let Some(session) = sessions.get_mut(&id) {
        session
            .writer
            .write_all(data.as_bytes())
            .map_err(|e| format!("Failed to write to PTY: {}", e))?;
        session
            .writer
            .flush()
            .map_err(|e| format!("Failed to flush PTY: {}", e))?;
        Ok(())
    } else {
        Err(format!("Terminal session {} not found", id))
    }
}

/// Resize terminal
#[tauri::command]
pub async fn resize_terminal(
    id: u32,
    cols: u16,
    rows: u16,
    state: State<'_, TerminalState>,
) -> Result<(), String> {
    // Note: With portable-pty, resizing requires access to the master PTY
    // We'll need to refactor the session struct to store the master
    // For now, this is a placeholder
    Ok(())
}

/// Kill terminal session
#[tauri::command]
pub async fn kill_terminal(
    id: u32,
    state: State<'_, TerminalState>,
) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap();

    if sessions.remove(&id).is_some() {
        Ok(())
    } else {
        Err(format!("Terminal session {} not found", id))
    }
}
```

### Step 2: Update `src-tauri/src/main.rs`

```rust
mod terminal;

use terminal::TerminalState;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(TerminalState::new())
        .invoke_handler(tauri::generate_handler![
            // ... existing commands ...
            terminal::spawn_terminal,
            terminal::write_terminal,
            terminal::resize_terminal,
            terminal::kill_terminal,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### Step 3: Add Dependencies to `src-tauri/Cargo.toml`

```toml
[dependencies]
portable-pty = "0.9.0"
which = "7.0"  # For shell detection on Windows
tokio = { version = "1", features = ["full"] }
```

---

## Frontend Implementation (React)

### File Structure
```
src/
├── components/
│   ├── Terminal.tsx           # NEW: Terminal component
│   ├── TerminalPanel.tsx      # NEW: Panel wrapper
│   └── MenuBar.tsx            # MODIFY: Add terminal button
├── hooks/
│   └── useTerminal.ts         # NEW: Terminal hook
└── App.tsx                    # MODIFY: Add terminal panel
```

### Step 1: Create `src/hooks/useTerminal.ts`

```typescript
import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';

interface UseTerminalOptions {
  cols: number;
  rows: number;
  cwd?: string;
  onData?: (data: string) => void;
  onExit?: () => void;
}

interface TerminalHandle {
  write: (data: string) => Promise<void>;
  resize: (cols: number, rows: number) => Promise<void>;
  kill: () => Promise<void>;
}

export function useTerminal(options: UseTerminalOptions): TerminalHandle | null {
  const [terminalId, setTerminalId] = useState<number | null>(null);
  const unlistenOutputRef = useRef<UnlistenFn | null>(null);
  const unlistenExitRef = useRef<UnlistenFn | null>(null);

  useEffect(() => {
    let mounted = true;

    async function spawnTerminal() {
      try {
        // Spawn PTY on backend
        const response = await invoke<{ id: number }>('spawn_terminal', {
          request: {
            cols: options.cols,
            rows: options.rows,
            cwd: options.cwd,
          },
        });

        if (!mounted) return;

        const id = response.id;
        setTerminalId(id);

        // Listen for output
        const unlistenOutput = await listen<{ id: number; data: string }>(
          'terminal-output',
          (event) => {
            if (event.payload.id === id && options.onData) {
              options.onData(event.payload.data);
            }
          }
        );
        unlistenOutputRef.current = unlistenOutput;

        // Listen for exit
        const unlistenExit = await listen<{ id: number }>(
          'terminal-exit',
          (event) => {
            if (event.payload.id === id && options.onExit) {
              options.onExit();
            }
          }
        );
        unlistenExitRef.current = unlistenExit;
      } catch (error) {
        console.error('Failed to spawn terminal:', error);
      }
    }

    spawnTerminal();

    return () => {
      mounted = false;

      // Cleanup listeners
      if (unlistenOutputRef.current) {
        unlistenOutputRef.current();
      }
      if (unlistenExitRef.current) {
        unlistenExitRef.current();
      }

      // Kill terminal
      if (terminalId !== null) {
        invoke('kill_terminal', { id: terminalId }).catch(console.error);
      }
    };
  }, []); // Empty deps - spawn once on mount

  if (terminalId === null) {
    return null;
  }

  return {
    write: async (data: string) => {
      await invoke('write_terminal', { id: terminalId, data });
    },
    resize: async (cols: number, rows: number) => {
      await invoke('resize_terminal', { id: terminalId, cols, rows });
    },
    kill: async () => {
      await invoke('kill_terminal', { id: terminalId });
    },
  };
}
```

### Step 2: Create `src/components/Terminal.tsx`

```typescript
import React, { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { useTerminal } from '../hooks/useTerminal';
import '@xterm/xterm/css/xterm.css';

interface TerminalProps {
  cwd?: string;
  onExit?: () => void;
}

export const Terminal: React.FC<TerminalProps> = ({ cwd, onExit }) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  // Initialize xterm.js
  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new XTerm({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
      },
      cols: 80,
      rows: 24,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    term.open(terminalRef.current);
    fitAddon.fit();

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Handle resize
    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit();
    });
    resizeObserver.observe(terminalRef.current);

    return () => {
      resizeObserver.disconnect();
      term.dispose();
    };
  }, []);

  // Connect to backend PTY
  const ptyHandle = useTerminal({
    cols: xtermRef.current?.cols ?? 80,
    rows: xtermRef.current?.rows ?? 24,
    cwd,
    onData: (data) => {
      xtermRef.current?.write(data);
    },
    onExit: () => {
      xtermRef.current?.write('\r\n[Process exited]\r\n');
      onExit?.();
    },
  });

  // Handle user input
  useEffect(() => {
    if (!xtermRef.current || !ptyHandle) return;

    const disposable = xtermRef.current.onData((data) => {
      ptyHandle.write(data);
    });

    return () => {
      disposable.dispose();
    };
  }, [ptyHandle]);

  // Handle resize
  useEffect(() => {
    if (!xtermRef.current || !fitAddonRef.current || !ptyHandle) return;

    const term = xtermRef.current;
    const fitAddon = fitAddonRef.current;

    const handleResize = () => {
      fitAddon.fit();
      ptyHandle.resize(term.cols, term.rows);
    };

    // Debounce resize
    let resizeTimeout: NodeJS.Timeout;
    const debouncedResize = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(handleResize, 100);
    };

    window.addEventListener('resize', debouncedResize);

    return () => {
      window.removeEventListener('resize', debouncedResize);
      clearTimeout(resizeTimeout);
    };
  }, [ptyHandle]);

  return (
    <div
      ref={terminalRef}
      style={{
        width: '100%',
        height: '100%',
        padding: '8px',
        backgroundColor: '#1e1e1e',
      }}
    />
  );
};
```

### Step 3: Create `src/components/TerminalPanel.tsx`

```typescript
import React from 'react';
import { Terminal } from './Terminal';
import './TerminalPanel.css';

interface TerminalPanelProps {
  isOpen: boolean;
  onClose: () => void;
  repositoryPath?: string;
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({
  isOpen,
  onClose,
  repositoryPath,
}) => {
  if (!isOpen) return null;

  return (
    <div className="terminal-panel">
      <div className="terminal-panel-header">
        <span className="terminal-panel-title">Terminal</span>
        <button className="terminal-panel-close" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="terminal-panel-content">
        <Terminal cwd={repositoryPath} onExit={onClose} />
      </div>
    </div>
  );
};
```

### Step 4: Create `src/components/TerminalPanel.css`

```css
.terminal-panel {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 300px;
  background: #1e1e1e;
  border-top: 1px solid #3c3c3c;
  display: flex;
  flex-direction: column;
  z-index: 1000;
}

.terminal-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: #2d2d2d;
  border-bottom: 1px solid #3c3c3c;
}

.terminal-panel-title {
  font-size: 13px;
  font-weight: 500;
  color: #cccccc;
}

.terminal-panel-close {
  background: none;
  border: none;
  color: #cccccc;
  font-size: 20px;
  cursor: pointer;
  padding: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.terminal-panel-close:hover {
  background: #3c3c3c;
}

.terminal-panel-content {
  flex: 1;
  overflow: hidden;
}
```

---

## UI Integration

### Step 1: Update `src/components/MenuBar.tsx`

Add a terminal toggle button to the menu bar:

```typescript
// Add to MenuBar.tsx
<button
  className="menu-bar-button"
  onClick={() => setTerminalOpen(!terminalOpen)}
  title="Toggle Terminal"
>
  <span className="icon">⌘</span>
  Terminal
</button>
```

### Step 2: Update `src/App.tsx`

```typescript
import { useState } from 'react';
import { TerminalPanel } from './components/TerminalPanel';

function App() {
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [currentRepoPath, setCurrentRepoPath] = useState<string>();

  return (
    <div className="app">
      {/* Existing UI components */}
      <MenuBar onToggleTerminal={() => setTerminalOpen(!terminalOpen)} />

      {/* Main content */}
      <div className="main-content">
        {/* Your existing repository view */}
      </div>

      {/* Terminal panel at bottom */}
      <TerminalPanel
        isOpen={terminalOpen}
        onClose={() => setTerminalOpen(false)}
        repositoryPath={currentRepoPath}
      />
    </div>
  );
}
```

### Layout Adjustment

Update your main layout CSS to account for the terminal panel:

```css
/* src/App.css */
.main-content {
  flex: 1;
  overflow: auto;
  /* Add bottom padding when terminal is open */
  padding-bottom: 0;
  transition: padding-bottom 0.2s ease;
}

.main-content.terminal-open {
  padding-bottom: 300px; /* Match terminal height */
}
```

---

## Event Handling & Lifecycle

### Terminal Lifecycle

```
┌─────────────────────────────────────────────┐
│  Component Mount                            │
│  ↓                                          │
│  1. Create XTerm instance                   │
│  2. Open XTerm in DOM                       │
│  3. Initialize FitAddon                     │
│  4. Invoke spawn_terminal (Tauri)          │
│  5. Listen for terminal-output events       │
│  6. Listen for terminal-exit events         │
│  7. Attach onData handler for user input    │
│                                             │
│  Component Active                            │
│  - User types → onData → write_terminal     │
│  - Shell outputs → terminal-output → write  │
│  - Window resize → fitAddon → resize_term   │
│                                             │
│  Component Unmount                           │
│  ↓                                          │
│  1. Unlisten terminal-output                │
│  2. Unlisten terminal-exit                  │
│  3. Invoke kill_terminal                    │
│  4. Dispose XTerm instance                  │
└─────────────────────────────────────────────┘
```

### Critical Event Handlers

#### 1. User Input (Frontend → Backend)
```typescript
terminal.onData((data) => {
  ptyHandle.write(data);
});
```

#### 2. Shell Output (Backend → Frontend)
```typescript
listen('terminal-output', (event) => {
  terminal.write(event.payload.data);
});
```

#### 3. Window Resize
```typescript
const resizeObserver = new ResizeObserver(() => {
  fitAddon.fit();
  ptyHandle.resize(terminal.cols, terminal.rows);
});
```

#### 4. Process Exit
```typescript
listen('terminal-exit', (event) => {
  terminal.write('\r\n[Process exited]\r\n');
  onExit?.();
});
```

### Resource Cleanup Checklist

- [ ] Unlisten all Tauri event listeners
- [ ] Kill PTY process via `kill_terminal`
- [ ] Dispose XTerm instance
- [ ] Remove resize observers
- [ ] Clear any pending timeouts (debounced resize)

---

## Testing Strategy

### Unit Tests

#### Backend (Rust)
```bash
cargo test --package gitoke
```

Test cases:
- [ ] Shell detection on each platform
- [ ] PTY spawning with different shells
- [ ] Write to PTY (simulate user input)
- [ ] Read from PTY (capture shell output)
- [ ] Resize PTY
- [ ] Kill process cleanup

#### Frontend (React)
```bash
npm test
```

Test cases:
- [ ] Terminal component mounts correctly
- [ ] XTerm initializes with correct options
- [ ] FitAddon resizes terminal
- [ ] User input triggers write_terminal
- [ ] Output events write to XTerm
- [ ] Component cleanup on unmount

### Integration Tests

#### Manual Testing Checklist

##### Linux Testing
- [ ] Terminal opens in correct directory
- [ ] bash/zsh shells work correctly
- [ ] Commands execute and show output
- [ ] Colors and escape sequences render
- [ ] Resize works correctly
- [ ] Ctrl+C interrupts processes
- [ ] Exit command closes terminal cleanly
- [ ] Multiple terminals can be opened

##### macOS Testing
Same as Linux, plus:
- [ ] Test both x86_64 and Apple Silicon builds
- [ ] Verify zsh is default on macOS 10.15+

##### Windows Testing
- [ ] PowerShell 7 detected and used (if installed)
- [ ] Falls back to PowerShell 5.x correctly
- [ ] CMD.exe works as fallback
- [ ] Windows-specific commands work (dir, etc.)
- [ ] ANSI colors work in PowerShell
- [ ] Resize works on Windows
- [ ] Process cleanup works (no zombie processes)
- [ ] Test on Windows 10 and Windows 11

### Performance Tests

- [ ] Memory usage stays stable over time
- [ ] No memory leaks after opening/closing terminals
- [ ] CPU usage is reasonable during idle
- [ ] Large output (e.g., `cat large-file.txt`) doesn't freeze UI
- [ ] Rapid input doesn't cause lag

### Edge Cases

- [ ] Terminal survives window resize
- [ ] Terminal handles very long commands (>1000 chars)
- [ ] Terminal handles binary output gracefully
- [ ] Terminal handles rapid output (e.g., `yes` command)
- [ ] Terminal handles shell crashes
- [ ] Terminal handles changing repository directories
- [ ] Multiple terminals work simultaneously

---

## Troubleshooting

### Common Issues

#### 1. Terminal Not Appearing

**Symptom**: Terminal component renders but no shell prompt appears.

**Diagnosis**:
```bash
# Check backend logs
cargo run  # Run in dev mode to see console output
```

**Solutions**:
- Verify PTY spawning succeeded (check Rust console for errors)
- Ensure shell path is correct for your platform
- Check that `terminal-output` events are being received

#### 2. Input Not Working

**Symptom**: Typing doesn't produce any output in terminal.

**Solutions**:
- Verify `onData` handler is attached to XTerm instance
- Check that `write_terminal` is being called
- Ensure PTY writer is not closed prematurely
- Check browser console for JavaScript errors

#### 3. Resize Not Working

**Symptom**: Terminal doesn't resize when window changes.

**Solutions**:
- Ensure `FitAddon` is loaded
- Verify `resize_terminal` command exists and is called
- Check that PTY master reference is available for resizing
- Add debouncing to resize events (100ms)

#### 4. Shell Doesn't Exit Cleanly

**Symptom**: Process remains after closing terminal.

**Solutions**:
- Ensure `kill_terminal` is called in cleanup
- Verify process is actually killed (check task manager)
- On Windows, check that ConPTY handles are released
- Add explicit process.kill() in Rust code

#### 5. Colors Not Rendering

**Symptom**: Terminal output is plain text, no colors.

**Solutions**:
- Ensure shell is running in interactive mode
- Set `TERM` environment variable: `TERM=xterm-256color`
- Check that XTerm theme is configured
- Verify PTY is not stripping escape codes

#### 6. Permission Denied on Linux

**Symptom**: PTY creation fails with permission error.

**Solutions**:
```bash
# Check /dev/pts permissions
ls -la /dev/pts

# Ensure your user has access to PTY devices
# Usually this should work by default
```

#### 7. Windows ConPTY Not Available

**Symptom**: Error on Windows < 1809.

**Solutions**:
- Portable-pty automatically falls back to WinPTY
- Verify WinPTY is included in dependencies
- Consider showing user warning for old Windows versions

#### 8. Font Not Found

**Symptom**: Terminal uses fallback font, looks wrong.

**Solutions**:
```typescript
// Use system fonts instead of hardcoded
fontFamily: 'Consolas, "Courier New", monospace',  // Windows
fontFamily: 'Menlo, Monaco, "Courier New", monospace',  // macOS/Linux
```

#### 9. High CPU Usage

**Symptom**: CPU usage spikes when terminal is open.

**Solutions**:
- Check for infinite loops in read task
- Add small delays in read loop if needed
- Ensure events are not firing excessively
- Profile with browser DevTools

#### 10. Memory Leak

**Symptom**: Memory usage grows over time.

**Solutions**:
- Ensure XTerm instance is disposed on unmount
- Verify Tauri event listeners are unregistered
- Check that PTY handles are dropped properly
- Use browser memory profiler to identify leaks

### Debug Commands

```bash
# Backend debugging
RUST_LOG=debug cargo run

# Check running processes
# Linux/macOS
ps aux | grep bash

# Windows
tasklist | findstr powershell

# Monitor PTY devices (Linux)
ls -la /dev/pts/
```

### Platform-Specific Debug Tips

#### Linux
```bash
# Check if PTY is working
script /tmp/test.log
# Type some commands
exit
cat /tmp/test.log
```

#### macOS
```bash
# Check default shell
echo $SHELL

# List available shells
cat /etc/shells
```

#### Windows
```powershell
# Check PowerShell version
$PSVersionTable.PSVersion

# Test ConPTY availability
# Should be available on Windows 10 1809+
[System.Environment]::OSVersion
```

---

## Future Enhancements

### Phase 2 Features

1. **Multiple Terminal Tabs**
   - Tab bar in terminal panel
   - Keyboard shortcuts (Ctrl+T, Ctrl+W)
   - Tab state management

2. **Terminal Profiles**
   - Save custom shell configurations
   - Different shells per profile (bash, zsh, fish)
   - Custom themes per profile

3. **Link Detection**
   - Make URLs clickable
   - File path detection (jump to file in Gitoke)
   - Git commit SHA detection

4. **Search in Terminal**
   - `@xterm/addon-search` integration
   - Find text in terminal output
   - Regex search support

5. **Terminal History**
   - Persistent history across sessions
   - Search command history
   - Share history between terminals

6. **Context Menu**
   - Right-click menu
   - Copy/paste support
   - Clear terminal
   - Split terminal

7. **Git Integration**
   - Quick git commands from terminal
   - Auto-complete git branches/commits
   - Visual git status in prompt

8. **Performance Optimizations**
   - Canvas renderer (`@xterm/addon-canvas-renderer`)
   - WebGL renderer (`@xterm/addon-webgl`)
   - Buffer output for better performance

9. **Theming**
   - Match Gitoke's theme
   - Light/dark mode support
   - Custom color schemes

10. **Keyboard Shortcuts**
    - Toggle terminal: `` Ctrl+` ``
    - New terminal: `Ctrl+Shift+T`
    - Close terminal: `Ctrl+Shift+W`
    - Clear: `Ctrl+K`

### Advanced Features

- **Serial Port Support**: Use PTY for serial communication
- **SSH Integration**: Connect to remote servers
- **Docker Container Terminals**: Shell into containers
- **Screen/Tmux Integration**: Attach to existing sessions
- **Recording & Playback**: Record terminal sessions
- **Shared Terminals**: Collaborative terminal sessions

---

## Implementation Checklist

### Backend (Rust)

- [ ] Add `portable-pty` to Cargo.toml
- [ ] Add `which` to Cargo.toml
- [ ] Create `src-tauri/src/terminal.rs`
- [ ] Implement `TerminalState` struct
- [ ] Implement `spawn_terminal` command
- [ ] Implement `write_terminal` command
- [ ] Implement `resize_terminal` command
- [ ] Implement `kill_terminal` command
- [ ] Add shell detection logic
- [ ] Register commands in main.rs
- [ ] Test PTY spawning on each platform
- [ ] Test bidirectional data flow
- [ ] Test process cleanup

### Frontend (React)

- [ ] Install `@xterm/xterm`
- [ ] Install `@xterm/addon-fit`
- [ ] Create `src/hooks/useTerminal.ts`
- [ ] Create `src/components/Terminal.tsx`
- [ ] Create `src/components/TerminalPanel.tsx`
- [ ] Create `src/components/TerminalPanel.css`
- [ ] Integrate with App.tsx
- [ ] Add toggle button to MenuBar
- [ ] Test XTerm rendering
- [ ] Test input/output flow
- [ ] Test resize handling
- [ ] Test cleanup on unmount

### Integration

- [ ] Test on Linux (Ubuntu, Fedora, Arch)
- [ ] Test on macOS (Intel + Apple Silicon)
- [ ] Test on Windows (10 & 11)
- [ ] Test with different shells (bash, zsh, fish, PowerShell, CMD)
- [ ] Test terminal in different repository directories
- [ ] Test multiple terminals simultaneously
- [ ] Fix any platform-specific issues
- [ ] Optimize performance
- [ ] Add error handling
- [ ] Add loading states

### Documentation

- [ ] Update README with terminal feature
- [ ] Add screenshots of terminal
- [ ] Document keyboard shortcuts
- [ ] Create user guide for terminal usage

---

## Conclusion

This implementation plan provides a comprehensive guide to adding a fully-featured terminal emulator to Gitoke. The terminal will:

- ✅ Work cross-platform on Linux, macOS, and Windows
- ✅ Use modern libraries (`@xterm/xterm`, `portable-pty`)
- ✅ Integrate seamlessly with existing Gitoke UI
- ✅ Handle edge cases and platform differences
- ✅ Be performant and resource-efficient
- ✅ Be extensible for future enhancements

**Next Steps**:
1. Review this plan and ask any questions
2. Start with backend implementation (terminal.rs)
3. Test PTY spawning on your development platform
4. Implement frontend components
5. Test end-to-end integration
6. Deploy and test on all target platforms

Good luck with the implementation! 🚀
