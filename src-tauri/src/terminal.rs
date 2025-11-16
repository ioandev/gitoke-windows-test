use portable_pty::{native_pty_system, CommandBuilder, PtySize, MasterPty, Child};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use tauri::{Emitter, State};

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
    writer: Arc<Mutex<Box<dyn Write + Send>>>,
    master: Arc<Mutex<Box<dyn MasterPty + Send>>>,
    #[allow(dead_code)]
    child: Box<dyn Child + Send + Sync>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct SpawnRequest {
    cols: u16,
    rows: u16,
    cwd: Option<String>,
    shell: Option<String>,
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

#[derive(Serialize)]
pub struct AvailableShell {
    name: String,
    command: String,
    available: bool,
}

/// Get list of available shells on the system
#[tauri::command]
pub async fn get_available_shells() -> Result<Vec<AvailableShell>, String> {
    let mut shells = Vec::new();

    #[cfg(target_os = "windows")]
    {
        shells.push(AvailableShell {
            name: "PowerShell".to_string(),
            command: "powershell.exe".to_string(),
            available: which::which("powershell").is_ok(),
        });
        shells.push(AvailableShell {
            name: "PowerShell 7+".to_string(),
            command: "pwsh.exe".to_string(),
            available: which::which("pwsh").is_ok(),
        });
        shells.push(AvailableShell {
            name: "Command Prompt".to_string(),
            command: "cmd.exe".to_string(),
            available: which::which("cmd").is_ok(),
        });
        // Check for WSL bash
        shells.push(AvailableShell {
            name: "Bash (WSL)".to_string(),
            command: "bash.exe".to_string(),
            available: which::which("bash").is_ok(),
        });
    }

    #[cfg(not(target_os = "windows"))]
    {
        shells.push(AvailableShell {
            name: "Bash".to_string(),
            command: "/bin/bash".to_string(),
            available: std::path::Path::new("/bin/bash").exists(),
        });
        shells.push(AvailableShell {
            name: "Zsh".to_string(),
            command: "/bin/zsh".to_string(),
            available: std::path::Path::new("/bin/zsh").exists(),
        });
        shells.push(AvailableShell {
            name: "Fish".to_string(),
            command: "/usr/bin/fish".to_string(),
            available: std::path::Path::new("/usr/bin/fish").exists(),
        });
        shells.push(AvailableShell {
            name: "Sh".to_string(),
            command: "/bin/sh".to_string(),
            available: std::path::Path::new("/bin/sh").exists(),
        });

        // Also check user's default shell from $SHELL
        if let Ok(shell_path) = std::env::var("SHELL") {
            let shell_name = std::path::Path::new(&shell_path)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("Unknown");

            // Only add if it's not already in the list
            if !shells.iter().any(|s| s.command == shell_path) {
                shells.push(AvailableShell {
                    name: format!("{} (default)", shell_name),
                    command: shell_path,
                    available: true,
                });
            }
        }
    }

    Ok(shells)
}

/// Detect the appropriate default shell for the platform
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

    // Get shell command - use provided shell or detect default
    let shell = request.shell.unwrap_or_else(get_default_shell);

    let mut cmd = CommandBuilder::new(&shell);

    // Set TERM environment variable for proper terminal emulation
    cmd.env("TERM", "xterm-256color");

    // Add interactive and login flags for Unix shells
    #[cfg(not(target_os = "windows"))]
    {
        if shell.contains("bash") {
            cmd.arg("--login");
            cmd.arg("-i");
        } else if shell.contains("zsh") {
            cmd.arg("-l"); // login shell
            cmd.arg("-i");
        } else if shell.contains("fish") {
            cmd.arg("-l"); // login shell
            cmd.arg("-i");
        }
    }

    // Set working directory
    if let Some(cwd) = request.cwd {
        cmd.cwd(&cwd);
    }

    // Spawn child process
    println!("Spawning shell: {} with args", shell);
    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("Failed to spawn shell '{}': {}", shell, e))?;
    println!("Shell spawned successfully");

    // Get reader and writer
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    // Allocate session ID
    let id = {
        let mut next_id = state.next_id.lock().unwrap();
        let id = *next_id;
        *next_id += 1;
        id
    };

    // Store session (keep master for resizing, writer for writing)
    let master = Arc::new(Mutex::new(pair.master));
    let writer = Arc::new(Mutex::new(Box::new(writer) as Box<dyn Write + Send>));
    {
        let mut sessions = state.sessions.lock().unwrap();
        sessions.insert(
            id,
            TerminalSession {
                writer: Arc::clone(&writer),
                master: Arc::clone(&master),
                child,
            },
        );
    }

    // Spawn reader task
    let app_handle_clone = app_handle.clone();
    tokio::spawn(async move {
        let mut buf = [0u8; 8192];
        println!("Starting PTY reader loop for terminal {}", id);
        loop {
            match reader.read(&mut buf) {
                Ok(0) => {
                    // EOF - shell process exited
                    println!("Terminal {} - Shell process exited (EOF)", id);
                    let _ = app_handle_clone.emit(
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
                    println!("Terminal {} - Received {} bytes: {:?}", id, n, &data[..std::cmp::min(50, data.len())]);
                    let _ = app_handle_clone.emit(
                        "terminal-output",
                        TerminalOutput { id, data },
                    );
                }
                Err(e) => {
                    eprintln!("Terminal {} - Error reading from PTY: {}", id, e);
                    break;
                }
            }
        }
        println!("Terminal {} - Reader loop ended", id);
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
    let sessions = state.sessions.lock().unwrap();

    if let Some(session) = sessions.get(&id) {
        // Use the stored writer
        let mut writer = session.writer.lock().unwrap();
        writer
            .write_all(data.as_bytes())
            .map_err(|e| format!("Failed to write to PTY: {}", e))?;
        writer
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
    let sessions = state.sessions.lock().unwrap();

    if let Some(session) = sessions.get(&id) {
        let master = session.master.lock().unwrap();
        master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("Failed to resize PTY: {}", e))?;
        Ok(())
    } else {
        Err(format!("Terminal session {} not found", id))
    }
}

/// Kill terminal session
#[tauri::command]
pub async fn kill_terminal(
    id: u32,
    state: State<'_, TerminalState>,
) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap();

    if let Some(mut session) = sessions.remove(&id) {
        // Try to kill the child process
        let _ = session.child.kill();
        Ok(())
    } else {
        Err(format!("Terminal session {} not found", id))
    }
}
