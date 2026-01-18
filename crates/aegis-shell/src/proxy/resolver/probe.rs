//! Low-level probing utilities for daemon availability
//!
//! This module provides functions to probe different transport mechanisms
//! to determine if a daemon endpoint is available.

use std::path::Path;
use std::time::{Duration, SystemTime};

use tracing::{debug, trace};

use super::{ProxyError, Result};

/// Default staleness threshold for file-based communication (5 minutes)
const DEFAULT_STALENESS_THRESHOLD: Duration = Duration::from_secs(300);

/// Probe an HTTP endpoint for availability
///
/// Makes a simple GET request to check if the endpoint responds.
///
/// # Arguments
///
/// * `url` - The URL to probe (should be the health endpoint)
/// * `timeout` - Maximum time to wait for a response
///
/// # Returns
///
/// Returns `true` if the endpoint responds with any HTTP status,
/// `false` if the connection fails.
pub async fn probe_http(url: &str, timeout: Duration) -> Result<bool> {
    debug!(url, ?timeout, "Probing HTTP endpoint");

    let client = reqwest::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(|e| ProxyError::InvalidConfig(format!("Failed to create HTTP client: {}", e)))?;

    match client.get(url).send().await {
        Ok(response) => {
            trace!(status = %response.status(), "HTTP probe received response");
            // Any response means the server is running
            Ok(true)
        }
        Err(e) => {
            if e.is_timeout() {
                debug!("HTTP probe timed out");
            } else if e.is_connect() {
                debug!("HTTP probe connection refused");
            } else {
                debug!(error = %e, "HTTP probe failed");
            }
            Ok(false)
        }
    }
}

/// Probe a Unix socket for availability
///
/// Attempts to connect to the Unix socket to check if a process is listening.
///
/// # Arguments
///
/// * `path` - Path to the Unix socket
/// * `timeout` - Maximum time to wait for a connection
///
/// # Returns
///
/// Returns `true` if the socket exists and accepts connections,
/// `false` otherwise.
pub async fn probe_unix_socket(path: &Path, timeout: Duration) -> Result<bool> {
    debug!(path = %path.display(), ?timeout, "Probing Unix socket");

    // First check if the socket file exists
    if !path.exists() {
        debug!("Unix socket file does not exist");
        return Ok(false);
    }

    // Check if it's actually a socket
    let metadata = match std::fs::metadata(path) {
        Ok(m) => m,
        Err(e) => {
            debug!(error = %e, "Failed to get socket metadata");
            return Ok(false);
        }
    };

    #[cfg(unix)]
    {
        use std::os::unix::fs::FileTypeExt;
        if !metadata.file_type().is_socket() {
            debug!("Path exists but is not a socket");
            return Ok(false);
        }
    }

    // Try to connect to the socket
    #[cfg(unix)]
    {
        use tokio::net::UnixStream;
        use tokio::time::timeout as tokio_timeout;

        match tokio_timeout(timeout, UnixStream::connect(path)).await {
            Ok(Ok(_stream)) => {
                trace!("Unix socket connection successful");
                Ok(true)
            }
            Ok(Err(e)) => {
                debug!(error = %e, "Unix socket connection failed");
                Ok(false)
            }
            Err(_) => {
                debug!("Unix socket connection timed out");
                Ok(false)
            }
        }
    }

    #[cfg(not(unix))]
    {
        // Unix sockets not supported on this platform
        debug!("Unix sockets not supported on this platform");
        Ok(false)
    }
}

/// Probe a file-based communication endpoint
///
/// Checks if the communication file exists and is recent enough to indicate
/// an active daemon.
///
/// # Arguments
///
/// * `path` - Path to the communication file (e.g., FIFO or lock file)
///
/// # Returns
///
/// Returns `true` if the file exists and was modified recently,
/// `false` otherwise.
pub fn probe_file(path: &Path) -> Result<bool> {
    probe_file_with_threshold(path, DEFAULT_STALENESS_THRESHOLD)
}

/// Probe a file with a custom staleness threshold
///
/// # Arguments
///
/// * `path` - Path to the communication file
/// * `staleness_threshold` - Maximum age of the file to consider it active
///
/// # Returns
///
/// Returns `true` if the file exists and was modified within the threshold,
/// `false` otherwise.
pub fn probe_file_with_threshold(path: &Path, staleness_threshold: Duration) -> Result<bool> {
    debug!(
        path = %path.display(),
        threshold_secs = staleness_threshold.as_secs(),
        "Probing file endpoint"
    );

    // Check if file exists
    if !path.exists() {
        debug!("Communication file does not exist");
        return Ok(false);
    }

    // Get file metadata
    let metadata = match std::fs::metadata(path) {
        Ok(m) => m,
        Err(e) => {
            debug!(error = %e, "Failed to get file metadata");
            return Ok(false);
        }
    };

    // Check modification time
    let modified = match metadata.modified() {
        Ok(time) => time,
        Err(e) => {
            debug!(error = %e, "Failed to get modification time");
            // If we can't get the modification time, consider it stale
            return Ok(false);
        }
    };

    let now = SystemTime::now();
    let age = match now.duration_since(modified) {
        Ok(duration) => duration,
        Err(_) => {
            // File is from the future - probably a clock issue
            // Consider it valid
            trace!("File modification time is in the future, considering valid");
            return Ok(true);
        }
    };

    if age > staleness_threshold {
        debug!(
            age_secs = age.as_secs(),
            threshold_secs = staleness_threshold.as_secs(),
            "Communication file is stale"
        );
        return Ok(false);
    }

    trace!(
        age_secs = age.as_secs(),
        "Communication file is recent"
    );
    Ok(true)
}

/// Check if a PID file indicates a running process
///
/// Reads a PID from a file and checks if the process is running.
///
/// # Arguments
///
/// * `pid_file` - Path to the PID file
///
/// # Returns
///
/// Returns `true` if the file contains a valid PID and the process is running,
/// `false` otherwise.
#[cfg(unix)]
pub fn probe_pid_file(pid_file: &Path) -> Result<bool> {
    use nix::sys::signal::{kill, Signal};
    use nix::unistd::Pid;

    debug!(path = %pid_file.display(), "Probing PID file");

    if !pid_file.exists() {
        debug!("PID file does not exist");
        return Ok(false);
    }

    let contents = match std::fs::read_to_string(pid_file) {
        Ok(c) => c,
        Err(e) => {
            debug!(error = %e, "Failed to read PID file");
            return Ok(false);
        }
    };

    let pid: i32 = match contents.trim().parse() {
        Ok(p) => p,
        Err(e) => {
            debug!(error = %e, contents = %contents.trim(), "Failed to parse PID");
            return Ok(false);
        }
    };

    // Try to send signal 0 to check if process exists
    match kill(Pid::from_raw(pid), Signal::SIGCONT) {
        Ok(_) => {
            trace!(pid, "Process is running");
            Ok(true)
        }
        Err(nix::errno::Errno::ESRCH) => {
            debug!(pid, "Process not found (stale PID file)");
            Ok(false)
        }
        Err(nix::errno::Errno::EPERM) => {
            // Process exists but we don't have permission to signal it
            trace!(pid, "Process exists (permission denied for signal)");
            Ok(true)
        }
        Err(e) => {
            debug!(pid, error = %e, "Error checking process");
            Ok(false)
        }
    }
}

#[cfg(not(unix))]
pub fn probe_pid_file(_pid_file: &Path) -> Result<bool> {
    // PID file probing not supported on non-Unix platforms
    debug!("PID file probing not supported on this platform");
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[tokio::test]
    async fn test_probe_http_unavailable() {
        let timeout = Duration::from_millis(100);

        // Port that's unlikely to be in use
        let result = probe_http("http://127.0.0.1:65533/health", timeout)
            .await
            .unwrap();

        assert!(!result);
    }

    #[tokio::test]
    async fn test_probe_unix_socket_nonexistent() {
        let timeout = Duration::from_millis(100);
        let path = Path::new("/nonexistent/socket.sock");

        let result = probe_unix_socket(path, timeout).await.unwrap();
        assert!(!result);
    }

    #[test]
    fn test_probe_file_nonexistent() {
        let path = Path::new("/nonexistent/daemon.lock");
        let result = probe_file(path).unwrap();
        assert!(!result);
    }

    #[test]
    fn test_probe_file_exists_recent() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("daemon.lock");

        // Create a fresh file
        std::fs::write(&file_path, "test").unwrap();

        let result = probe_file(&file_path).unwrap();
        assert!(result);
    }

    #[test]
    fn test_probe_file_exists_stale() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("daemon.lock");

        // Create a file
        std::fs::write(&file_path, "test").unwrap();

        // Use a very short threshold so the file appears stale
        let result = probe_file_with_threshold(&file_path, Duration::from_nanos(1)).unwrap();

        // The file should be considered stale since threshold is 1ns
        // Note: this might be flaky on very fast systems
        assert!(!result);
    }

    #[test]
    fn test_probe_file_custom_threshold() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("daemon.lock");

        // Create a fresh file
        std::fs::write(&file_path, "test").unwrap();

        // Use a long threshold
        let result = probe_file_with_threshold(&file_path, Duration::from_secs(3600)).unwrap();
        assert!(result);
    }

    #[test]
    #[cfg(unix)]
    fn test_probe_pid_file_nonexistent() {
        let path = Path::new("/nonexistent/daemon.pid");
        let result = probe_pid_file(path).unwrap();
        assert!(!result);
    }

    #[test]
    #[cfg(unix)]
    fn test_probe_pid_file_invalid_contents() {
        let temp_dir = TempDir::new().unwrap();
        let pid_file = temp_dir.path().join("daemon.pid");

        std::fs::write(&pid_file, "not a number").unwrap();

        let result = probe_pid_file(&pid_file).unwrap();
        assert!(!result);
    }

    #[test]
    #[cfg(unix)]
    fn test_probe_pid_file_stale_pid() {
        let temp_dir = TempDir::new().unwrap();
        let pid_file = temp_dir.path().join("daemon.pid");

        // Use a PID that's very unlikely to exist
        // Max PID on most systems is 32768 or 4194304
        std::fs::write(&pid_file, "999999999").unwrap();

        let result = probe_pid_file(&pid_file).unwrap();
        assert!(!result);
    }

    #[test]
    #[cfg(unix)]
    fn test_probe_pid_file_current_process() {
        let temp_dir = TempDir::new().unwrap();
        let pid_file = temp_dir.path().join("daemon.pid");

        // Use the current process PID (definitely running)
        let current_pid = std::process::id();
        std::fs::write(&pid_file, current_pid.to_string()).unwrap();

        let result = probe_pid_file(&pid_file).unwrap();
        assert!(result);
    }

    #[tokio::test]
    #[cfg(unix)]
    async fn test_probe_unix_socket_not_a_socket() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("not_a_socket");

        // Create a regular file
        std::fs::write(&file_path, "test").unwrap();

        let timeout = Duration::from_millis(100);
        let result = probe_unix_socket(&file_path, timeout).await.unwrap();

        // Should return false because it's not a socket
        assert!(!result);
    }
}
