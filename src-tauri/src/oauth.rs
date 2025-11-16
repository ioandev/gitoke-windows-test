use serde::{Deserialize, Serialize};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use std::path::PathBuf;

// GitHub OAuth Device Flow implementation
// https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow

const GITHUB_CLIENT_ID: &str = "Ov23liLHGk4zZFHS0nW4"; // GitHub OAuth App Client ID for Gitoke
const GITHUB_DEVICE_CODE_URL: &str = "https://github.com/login/device/code";
const GITHUB_ACCESS_TOKEN_URL: &str = "https://github.com/login/oauth/access_token";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OAuthToken {
    pub access_token: String,
    pub token_type: String,
    pub scope: String,
    pub expires_at: Option<u64>, // Unix timestamp
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DeviceCodeResponse {
    pub device_code: String,
    pub user_code: String,
    pub verification_uri: String,
    pub expires_in: u64,
    pub interval: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AccessTokenResponse {
    pub access_token: String,
    pub token_type: String,
    pub scope: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TokenError {
    pub error: String,
    pub error_description: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GitHubUser {
    pub id: u64,
    pub login: String,
    pub name: Option<String>,
    pub email: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GitHubEmail {
    pub email: String,
    pub primary: bool,
    pub verified: bool,
    pub visibility: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GitHubRepo {
    pub name: String,
    pub full_name: String,
    pub clone_url: String,
    pub description: Option<String>,
    pub private: bool,
    pub updated_at: String,
}

impl OAuthToken {
    pub fn is_expired(&self) -> bool {
        if let Some(expires_at) = self.expires_at {
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_secs();
            now >= expires_at
        } else {
            false // If no expiration, assume it doesn't expire
        }
    }
}

/// Initiate GitHub OAuth Device Flow
/// Returns the device code and user code that the user needs to enter
pub fn start_device_flow() -> Result<DeviceCodeResponse, String> {
    let client = reqwest::blocking::Client::new();
    
    let params = [
        ("client_id", GITHUB_CLIENT_ID),
        ("scope", "repo user:email"), // Request repository access and email information
    ];
    
    let response = client
        .post(GITHUB_DEVICE_CODE_URL)
        .header("Accept", "application/json")
        .form(&params)
        .send()
        .map_err(|e| format!("Failed to request device code: {}", e))?;
    
    if !response.status().is_success() {
        return Err(format!("GitHub API error: {}", response.status()));
    }
    
    let device_code_response: DeviceCodeResponse = response
        .json()
        .map_err(|e| format!("Failed to parse device code response: {}", e))?;
    
    Ok(device_code_response)
}

/// Poll GitHub for access token
/// This should be called repeatedly with the device_code until the user authorizes
pub fn poll_for_token(device_code: &str, interval_seconds: u64) -> Result<Option<OAuthToken>, String> {
    // Sleep for the interval to avoid rate limiting
    std::thread::sleep(Duration::from_secs(interval_seconds));
    
    let client = reqwest::blocking::Client::new();
    
    let params = [
        ("client_id", GITHUB_CLIENT_ID),
        ("device_code", device_code),
        ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
    ];
    
    let response = client
        .post(GITHUB_ACCESS_TOKEN_URL)
        .header("Accept", "application/json")
        .form(&params)
        .send()
        .map_err(|e| format!("Failed to poll for token: {}", e))?;
    
    if !response.status().is_success() {
        return Err(format!("GitHub API error: {}", response.status()));
    }
    
    let response_text = response
        .text()
        .map_err(|e| format!("Failed to read response: {}", e))?;
    
    // Try to parse as success response
    if let Ok(token_response) = serde_json::from_str::<AccessTokenResponse>(&response_text) {
        // GitHub tokens typically don't expire, but we'll set a far future date
        let expires_at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs() + (365 * 24 * 60 * 60); // 1 year from now
        
        return Ok(Some(OAuthToken {
            access_token: token_response.access_token,
            token_type: token_response.token_type,
            scope: token_response.scope,
            expires_at: Some(expires_at),
        }));
    }
    
    // Try to parse as error response
    if let Ok(error_response) = serde_json::from_str::<TokenError>(&response_text) {
        match error_response.error.as_str() {
            "authorization_pending" => {
                // User hasn't authorized yet, keep polling
                return Ok(None);
            }
            "slow_down" => {
                // We're polling too fast
                return Err("Polling too fast, please wait longer between requests".to_string());
            }
            "expired_token" => {
                return Err("Device code expired. Please start the authorization process again.".to_string());
            }
            "access_denied" => {
                return Err("Authorization was denied by the user.".to_string());
            }
            _ => {
                return Err(format!("OAuth error: {} - {}", 
                    error_response.error,
                    error_response.error_description.unwrap_or_default()
                ));
            }
        }
    }
    
    Err(format!("Unexpected response format: {}", response_text))
}

/// Verify that a token is still valid by making a test API call
// pub fn verify_token(token: &str) -> Result<bool, String> {
//     let client = reqwest::blocking::Client::new();
//     
//     let response = client
//         .get("https://api.github.com/user")
//         .header("Authorization", format!("Bearer {}", token))
//         .header("Accept", "application/json")
//         .header("User-Agent", "Gitoke")
//         .send()
//         .map_err(|e| format!("Failed to verify token: {}", e))?;
//     
//     Ok(response.status().is_success())
// }

/// Fetch GitHub user information using an access token
pub fn get_user_info(token: &str) -> Result<GitHubUser, String> {
    let client = reqwest::blocking::Client::new();

    let response = client
        .get("https://api.github.com/user")
        .header("Authorization", format!("Bearer {}", token))
        .header("Accept", "application/json")
        .header("User-Agent", "Gitoke")
        .send()
        .map_err(|e| format!("Failed to fetch user info: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("GitHub API error: {}", response.status()));
    }

    let user: GitHubUser = response
        .json()
        .map_err(|e| format!("Failed to parse user info: {}", e))?;

    Ok(user)
}

/// Fetch GitHub user emails using an access token
/// Returns all emails associated with the account, including the noreply address
pub fn get_user_emails(token: &str) -> Result<Vec<GitHubEmail>, String> {
    let client = reqwest::blocking::Client::new();

    let response = client
        .get("https://api.github.com/user/emails")
        .header("Authorization", format!("Bearer {}", token))
        .header("Accept", "application/json")
        .header("User-Agent", "Gitoke")
        .send()
        .map_err(|e| format!("Failed to fetch user emails: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("GitHub API error: {}", response.status()));
    }

    let emails: Vec<GitHubEmail> = response
        .json()
        .map_err(|e| format!("Failed to parse user emails: {}", e))?;

    Ok(emails)
}

/// Fetch all repositories for the authenticated user
pub fn fetch_repositories(token: &str) -> Result<Vec<GitHubRepo>, String> {
    let client = reqwest::blocking::Client::new();
    let mut all_repos = Vec::new();
    let mut page = 1;
    let per_page = 100;

    loop {
        let url = format!(
            "https://api.github.com/user/repos?page={}&per_page={}&sort=updated&direction=desc",
            page, per_page
        );

        let response = client
            .get(&url)
            .header("Authorization", format!("Bearer {}", token))
            .header("Accept", "application/json")
            .header("User-Agent", "Gitoke")
            .send()
            .map_err(|e| format!("Failed to fetch repositories: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("GitHub API error: {}", response.status()));
        }

        let repos: Vec<GitHubRepo> = response
            .json()
            .map_err(|e| format!("Failed to parse repositories: {}", e))?;

        let repos_count = repos.len();
        all_repos.extend(repos);

        // If we got fewer repos than per_page, we've reached the end
        if repos_count < per_page {
            break;
        }

        page += 1;
    }

    Ok(all_repos)
}

/// Clone a GitHub repository using an access token for authentication
pub fn clone_with_token(
    clone_url: &str,
    target_path: &PathBuf,
    token: &str,
) -> Result<(), String> {
    // Convert HTTPS URL to include token for authentication
    // GitHub clone URLs are in format: https://github.com/user/repo.git
    let authenticated_url = if clone_url.starts_with("https://") {
        clone_url.replace("https://", &format!("https://{}@", token))
    } else {
        return Err("Only HTTPS clone URLs are supported for authentication".to_string());
    };

    // Use git2 to clone the repository
    let mut callbacks = git2::RemoteCallbacks::new();

    // Set up credential callback
    callbacks.credentials(|_url, _username_from_url, _allowed_types| {
        git2::Cred::userpass_plaintext(token, "x-oauth-basic")
    });

    let mut fetch_options = git2::FetchOptions::new();
    fetch_options.remote_callbacks(callbacks);

    let mut builder = git2::build::RepoBuilder::new();
    builder.fetch_options(fetch_options);

    builder
        .clone(&authenticated_url, target_path)
        .map_err(|e| format!("Failed to clone repository: {}", e))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_token_expiration() {
        let mut token = OAuthToken {
            access_token: "test".to_string(),
            token_type: "bearer".to_string(),
            scope: "repo".to_string(),
            expires_at: Some(0), // Expired in the past
        };
        
        assert!(token.is_expired());
        
        // Set to far future
        let far_future = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs() + 1000000;
        token.expires_at = Some(far_future);
        
        assert!(!token.is_expired());
    }
}
