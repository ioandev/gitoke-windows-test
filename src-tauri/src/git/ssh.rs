use std::process::Command;
use serde::Serialize;

#[derive(Serialize)]
pub struct SshAgentStatus {
    pub running: bool,
    pub keys: Vec<String>,
}

pub fn check_ssh_agent() -> Result<SshAgentStatus, String> {
    // Try to list SSH keys using ssh-add
    let output = Command::new("ssh-add")
        .arg("-l")
        .output();

    match output {
        Ok(result) => {
            if result.status.success() {
                let stdout = String::from_utf8_lossy(&result.stdout);
                let keys: Vec<String> = stdout
                    .lines()
                    .filter(|line| !line.is_empty() && !line.contains("The agent has no identities"))
                    .map(|line| {
                        // Extract fingerprint and comment from ssh-add output
                        // Format is typically: "2048 SHA256:fingerprint comment (RSA)"
                        let parts: Vec<&str> = line.splitn(3, ' ').collect();
                        if parts.len() >= 2 {
                            format!("{} {}", parts[0], parts[1])
                        } else {
                            line.to_string()
                        }
                    })
                    .collect();

                Ok(SshAgentStatus {
                    running: true,
                    keys,
                })
            } else {
                // Agent not running or no keys
                let stderr = String::from_utf8_lossy(&result.stderr);
                if stderr.contains("Could not open a connection") || stderr.contains("connect") {
                    Ok(SshAgentStatus {
                        running: false,
                        keys: vec![],
                    })
                } else {
                    Ok(SshAgentStatus {
                        running: true,
                        keys: vec![],
                    })
                }
            }
        }
        Err(e) => {
            eprintln!("Failed to execute ssh-add: {}", e);
            Err(format!("Failed to check SSH agent: {}", e))
        }
    }
}
