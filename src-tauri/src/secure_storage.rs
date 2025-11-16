//! Secure storage for GitHub OAuth tokens using the system keyring.
//!
//! This module provides secure storage for OAuth tokens using the operating system's
//! native credential storage:
//! - **Linux**: Uses Secret Service API (GNOME Keyring, KWallet, etc.)
//! - **macOS**: Uses Keychain
//! - **Windows**: Uses Credential Manager
//!
//! Tokens are stored with the service name "com.gitoke.app" and the GitHub account ID
//! as the username. This ensures tokens are encrypted at rest and not stored in plain text.

use keyring::Entry;
use crate::oauth::OAuthToken;

const SERVICE_NAME: &str = "com.gitoke.app";

/// Store a GitHub OAuth token securely in the system keyring
pub fn store_token(account_id: &str, token: &OAuthToken) -> Result<(), String> {
    eprintln!("Storing token for account ID: {}", account_id);
    
    let entry = Entry::new(SERVICE_NAME, account_id)
        .map_err(|e| format!("Failed to create keyring entry: {}", e))?;
    
    let token_json = serde_json::to_string(token)
        .map_err(|e| format!("Failed to serialize token: {}", e))?;
    
    entry.set_password(&token_json)
        .map_err(|e| {
            eprintln!("Error storing token in keyring: {}", e);
            format!("Failed to store token in keyring: {}. Make sure you have a keyring service running (e.g., gnome-keyring).", e)
        })?;
    
    eprintln!("Token stored successfully for account ID: {}", account_id);
    Ok(())
}

/// Retrieve a GitHub OAuth token from the system keyring
pub fn get_token(account_id: &str) -> Result<Option<OAuthToken>, String> {
    eprintln!("Retrieving token for account ID: {}", account_id);
    
    let entry = Entry::new(SERVICE_NAME, account_id)
        .map_err(|e| format!("Failed to create keyring entry: {}", e))?;
    
    match entry.get_password() {
        Ok(token_json) => {
            let token: OAuthToken = serde_json::from_str(&token_json)
                .map_err(|e| format!("Failed to deserialize token: {}", e))?;
            eprintln!("Token retrieved successfully for account ID: {}", account_id);
            Ok(Some(token))
        }
        Err(keyring::Error::NoEntry) => {
            eprintln!("No token found in keyring for account ID: {}", account_id);
            Ok(None)
        }
        Err(e) => {
            eprintln!("Error retrieving token from keyring: {}", e);
            Err(format!("Failed to retrieve token from keyring: {}", e))
        }
    }
}

/// Delete a GitHub OAuth token from the system keyring
pub fn delete_token(account_id: &str) -> Result<(), String> {
    let entry = Entry::new(SERVICE_NAME, account_id)
        .map_err(|e| format!("Failed to create keyring entry: {}", e))?;
    
    match entry.delete_credential() {
        Ok(_) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()), // Already deleted
        Err(e) => Err(format!("Failed to delete token from keyring: {}", e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn test_store_and_retrieve_token() {
        // Use a unique account ID for each test run to avoid conflicts
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs();
        let test_account_id = format!("test_account_{}", timestamp);
        
        // Clean up any existing test data
        let _ = delete_token(&test_account_id);
        
        let expires_at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs() + 3600;
        
        let token = OAuthToken {
            access_token: "test_token_abc123".to_string(),
            token_type: "bearer".to_string(),
            scope: "repo user:email".to_string(),
            expires_at: Some(expires_at),
        };
        
        // Store the token
        store_token(&test_account_id, &token).expect("Failed to store token");
        
        // Retrieve the token
        let retrieved = get_token(&test_account_id).expect("Failed to retrieve token");
        assert!(retrieved.is_some(), "Token should be retrievable after storing");
        
        let retrieved_token = retrieved.unwrap();
        assert_eq!(retrieved_token.access_token, token.access_token);
        assert_eq!(retrieved_token.token_type, token.token_type);
        assert_eq!(retrieved_token.scope, token.scope);
        assert_eq!(retrieved_token.expires_at, token.expires_at);
        
        // Clean up
        delete_token(&test_account_id).expect("Failed to delete token");
        
        // Verify deletion
        let after_delete = get_token(&test_account_id).expect("Failed to check after delete");
        assert!(after_delete.is_none());
    }
}
