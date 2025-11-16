use notify::{Watcher, RecursiveMode, Result as NotifyResult, Event};
use std::path::Path;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};

pub struct FileWatcher {
    watcher: Option<notify::RecommendedWatcher>,
    repo_path: Option<String>,
}

impl FileWatcher {
    pub fn new() -> Self {
        Self {
            watcher: None,
            repo_path: None,
        }
    }

    pub fn watch_repository(&mut self, repo_path: String, app_handle: AppHandle) -> NotifyResult<()> {
        // Stop existing watcher if any
        self.stop();

        let repo_path_clone = repo_path.clone();
        
        // Create a new watcher
        let mut watcher = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
            match res {
                Ok(event) => {
                    // Only react to file modifications, creates, and removals
                    match event.kind {
                        notify::EventKind::Create(_) |
                        notify::EventKind::Modify(_) |
                        notify::EventKind::Remove(_) => {
                            // Check if the event is in the .git directory and ignore it
                            let is_git_dir = event.paths.iter().any(|p| {
                                p.to_str().map(|s| s.contains("/.git/")).unwrap_or(false)
                            });
                            
                            if !is_git_dir {
                                // Get the changed files count and emit it
                                if let Ok(count) = crate::git::get_changed_files_count(repo_path_clone.clone()) {
                                    let _ = app_handle.emit("file-changes-count", count);
                                }
                                
                                // Also check for conflicts and emit the count
                                if let Ok(conflict_count) = crate::git::get_conflict_count(repo_path_clone.clone()) {
                                    let _ = app_handle.emit("conflict-count", conflict_count);
                                }
                            }
                        }
                        _ => {}
                    }
                }
                Err(e) => eprintln!("Watch error: {:?}", e),
            }
        })?;

        // Watch the repository path
        watcher.watch(Path::new(&repo_path), RecursiveMode::Recursive)?;

        self.watcher = Some(watcher);
        self.repo_path = Some(repo_path);

        Ok(())
    }

    pub fn stop(&mut self) {
        self.watcher = None;
        self.repo_path = None;
    }
}

pub type SharedFileWatcher = Arc<Mutex<FileWatcher>>;

pub fn create_shared_watcher() -> SharedFileWatcher {
    Arc::new(Mutex::new(FileWatcher::new()))
}
