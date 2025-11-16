use std::fs;
use std::path::PathBuf;
use crate::models::AppState;

pub fn get_config_path() -> PathBuf {
    let mut path = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push("gitoke");
    fs::create_dir_all(&path).ok();
    path.push("config.json");
    path
}

pub fn load_state() -> AppState {
    let path = get_config_path();
    if path.exists() {
        if let Ok(contents) = fs::read_to_string(&path) {
            if let Ok(state) = serde_json::from_str(&contents) {
                return state;
            }
        }
    }
    AppState::default()
}

pub fn save_state(state: &AppState) {
    let path = get_config_path();
    if let Ok(json) = serde_json::to_string_pretty(state) {
        fs::write(path, json).ok();
    }
}
