import { useState, useEffect } from "react";
import { emit } from "@tauri-apps/api/event";
import { githubService } from "../services/githubService";
import { gitService } from "../services/gitService";
import { DeviceCodeResponse } from "../types";
import { GitHubAccount } from "../stores/types";
import "./GitHubOAuthMulti.css";

interface GitHubOAuthProps {
  onAuthChange?: (hasAccounts: boolean) => void;
}

export default function GitHubOAuth({ onAuthChange }: GitHubOAuthProps) {
  const [accounts, setAccounts] = useState<GitHubAccount[]>([]);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [deviceCode, setDeviceCode] = useState<DeviceCodeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    try {
      const accountsList = await githubService.getAccounts();
      setAccounts(accountsList);
      onAuthChange?.(accountsList.length > 0);
    } catch (err) {
      console.error("Failed to load accounts:", err);
      setAccounts([]);
      onAuthChange?.(false);
    }
  };

  const startOAuthFlow = async () => {
    setIsAuthenticating(true);
    setError(null);

    try {
      const response = await githubService.startGithubOauth();
      setDeviceCode(response);
      await gitService.openUrl(response.verification_uri);
      pollForToken(response.device_code, response.interval);
    } catch (err) {
      console.error("OAuth flow error:", err);
      setError(err as string);
      setIsAuthenticating(false);
    }
  };

  const pollForToken = async (deviceCodeStr: string, interval: number) => {
    const maxAttempts = 60;
    let attempts = 0;

    const poll = async () => {
      if (attempts >= maxAttempts) {
        setError("Authorization timeout. Please try again.");
        setIsAuthenticating(false);
        setDeviceCode(null);
        return;
      }

      attempts++;

      try {
        const token = await githubService.pollGithubOauth(deviceCodeStr, interval);

        if (token) {
          await githubService.saveGithubAccount(token);
          setIsAuthenticating(false);
          setDeviceCode(null);
          setError(null);
          await loadAccounts();
          // Notify main window that accounts changed
          await emit("github-accounts-changed");
        } else {
          setTimeout(poll, interval * 1000);
        }
      } catch (err) {
        console.error("Polling error:", err);
        setError(err as string);
        setIsAuthenticating(false);
        setDeviceCode(null);
      }
    };

    poll();
  };

  const removeAccount = async (accountId: string) => {
    try {
      await githubService.removeGithubAccount(accountId);
      await loadAccounts();
      // Notify main window that accounts changed
      await emit("github-accounts-changed");
    } catch (err) {
      console.error("Remove account error:", err);
      setError(err as string);
    }
  };

  return (
    <div className="github-oauth">
      {accounts.length > 0 && (
        <div className="accounts-list">
          <h4>Signed-in Accounts</h4>
          {accounts.map((account) => (
            <div key={account.id} className="account-item">
              <div className="account-info">
                <span className="status-icon">✓</span>
                <span className="account-username">{account.username}</span>
              </div>
              <button
                onClick={() => removeAccount(account.id)}
                className="btn btn-secondary btn-small"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {!isAuthenticating && (
        <div style={{ marginTop: accounts.length > 0 ? '1rem' : '0' }}>
          <p className="oauth-description">
            {accounts.length === 0
              ? "Sign in with GitHub to enable push/pull operations over HTTPS without SSH keys."
              : "Add another GitHub account if you need to work with multiple accounts."}
          </p>
          <button onClick={startOAuthFlow} className="btn btn-primary">
            {accounts.length === 0 ? "Sign in with GitHub" : "Add Another Account"}
          </button>
          {error && <div className="error-message">{error}</div>}
        </div>
      )}

      {isAuthenticating && deviceCode && (
        <div className="oauth-flow-active">
          <h4>Authorize Gitoke</h4>
          <p>
            1. Your browser should have opened to:{" "}
            <a
              href={deviceCode.verification_uri}
              onClick={(e) => {
                e.preventDefault();
                gitService.openUrl(deviceCode.verification_uri);
              }}
            >
              {deviceCode.verification_uri}
            </a>
          </p>
          <p>
            2. Enter this code: <strong className="user-code">{deviceCode.user_code}</strong>
          </p>
          <p className="waiting-text">
            Waiting for authorization...
          </p>
          <div className="spinner"></div>
        </div>
      )}
    </div>
  );
}
