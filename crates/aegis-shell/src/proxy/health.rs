//! Health monitoring for proxy backends
//!
//! This module provides health monitoring and failure policy execution for proxy backends.
//! It periodically checks backend health and takes action based on the configured policy
//! when failures are detected.
//!
//! # Failure Policies
//!
//! - **FailClosed**: Kill the subprocess immediately via SIGKILL
//! - **FailOpen**: Log at the specified level but continue execution
//! - **PauseRetry**: Pause subprocess via SIGSTOP, wait for recovery, then SIGCONT or SIGKILL
//!
//! # Example
//!
//! ```ignore
//! use aegis_shell::proxy::health::{HealthMonitor, HealthMonitorPolicy};
//! use std::time::Duration;
//!
//! let (monitor, status_rx) = HealthMonitor::new(
//!     backend,
//!     HealthMonitorPolicy::FailClosed,
//!     Duration::from_secs(10),
//! );
//!
//! monitor.set_subprocess_pid(12345);
//!
//! let (shutdown_tx, shutdown_rx) = tokio::sync::broadcast::channel(1);
//! tokio::spawn(async move {
//!     monitor.run(shutdown_rx).await;
//! });
//! ```

use std::sync::Arc;
use std::time::Duration;

use tokio::sync::{broadcast, watch, RwLock};
use tracing::{debug, error, info, trace, warn, Level};

use super::backend::{HealthStatus, ProxyBackend};

/// Policy for handling proxy failures
///
/// This mirrors the `FailurePolicy` from config.rs but with additional
/// runtime parameters needed for the health monitor.
#[derive(Debug, Clone)]
pub enum HealthMonitorPolicy {
    /// Kill the subprocess immediately via SIGKILL
    FailClosed,
    /// Log at the specified level but continue execution
    FailOpen {
        /// Log level for failure messages
        log_level: Level,
    },
    /// Pause subprocess via SIGSTOP, wait for recovery, then SIGCONT or SIGKILL
    PauseRetry {
        /// Maximum time to wait for recovery before killing
        timeout: Duration,
    },
}

impl Default for HealthMonitorPolicy {
    fn default() -> Self {
        Self::FailClosed
    }
}

impl HealthMonitorPolicy {
    /// Create a FailOpen policy with info-level logging
    pub fn fail_open() -> Self {
        Self::FailOpen {
            log_level: Level::INFO,
        }
    }

    /// Create a FailOpen policy with the specified log level
    pub fn fail_open_with_level(level: Level) -> Self {
        Self::FailOpen { log_level: level }
    }

    /// Create a PauseRetry policy with the specified timeout
    pub fn pause_retry(timeout: Duration) -> Self {
        Self::PauseRetry { timeout }
    }
}

/// Monitors proxy backend health and executes failure policies
pub struct HealthMonitor {
    /// The proxy backend to monitor
    backend: Arc<dyn ProxyBackend>,
    /// The failure policy to execute on health failures
    policy: HealthMonitorPolicy,
    /// How often to check health
    check_interval: Duration,
    /// Channel to broadcast health status updates
    status_tx: watch::Sender<HealthStatus>,
    /// PID of the subprocess to control (if any)
    subprocess_pid: Arc<RwLock<Option<u32>>>,
}

impl HealthMonitor {
    /// Create a new health monitor
    ///
    /// Returns the monitor and a receiver for health status updates.
    pub fn new(
        backend: Arc<dyn ProxyBackend>,
        policy: HealthMonitorPolicy,
        check_interval: Duration,
    ) -> (Self, watch::Receiver<HealthStatus>) {
        let (status_tx, status_rx) = watch::channel(HealthStatus::Healthy);

        let monitor = Self {
            backend,
            policy,
            check_interval,
            status_tx,
            subprocess_pid: Arc::new(RwLock::new(None)),
        };

        (monitor, status_rx)
    }

    /// Set the subprocess PID to control during failure handling
    pub async fn set_subprocess_pid(&self, pid: u32) {
        let mut guard = self.subprocess_pid.write().await;
        *guard = Some(pid);
        debug!(pid, "Registered subprocess PID with health monitor");
    }

    /// Clear the subprocess PID (e.g., when process exits)
    pub async fn clear_subprocess_pid(&self) {
        let mut guard = self.subprocess_pid.write().await;
        *guard = None;
        debug!("Cleared subprocess PID from health monitor");
    }

    /// Get the current subprocess PID
    pub async fn get_subprocess_pid(&self) -> Option<u32> {
        *self.subprocess_pid.read().await
    }

    /// Run the health monitoring loop
    ///
    /// This runs until a shutdown signal is received on the broadcast channel.
    pub async fn run(&self, mut shutdown: broadcast::Receiver<()>) {
        let mut interval = tokio::time::interval(self.check_interval);
        // Don't immediately tick - wait for first interval
        interval.tick().await;

        info!(
            backend = self.backend.name(),
            check_interval_secs = self.check_interval.as_secs(),
            "Starting health monitor"
        );

        loop {
            tokio::select! {
                _ = interval.tick() => {
                    trace!("Performing health check");
                    let status = self.backend.health().await;

                    // Broadcast status update (ignore send errors - no receivers)
                    let _ = self.status_tx.send(status.clone());

                    match &status {
                        HealthStatus::Healthy => {
                            trace!("Backend healthy");
                        }
                        HealthStatus::Degraded { reason } => {
                            warn!(reason = %reason, "Backend degraded");
                        }
                        HealthStatus::Unhealthy { reason, since } => {
                            error!(
                                reason = %reason,
                                since = %since,
                                "Backend unhealthy - executing failure policy"
                            );
                            self.handle_failure(&status).await;
                        }
                    }
                }
                _ = shutdown.recv() => {
                    info!("Health monitor received shutdown signal");
                    break;
                }
            }
        }

        info!("Health monitor stopped");
    }

    /// Handle a failure according to the configured policy
    async fn handle_failure(&self, status: &HealthStatus) {
        let reason = match status {
            HealthStatus::Unhealthy { reason, .. } => reason.as_str(),
            _ => "unknown",
        };

        match &self.policy {
            HealthMonitorPolicy::FailClosed => {
                error!(reason, "Executing FailClosed policy - killing subprocess");
                self.kill_subprocess().await;
            }
            HealthMonitorPolicy::FailOpen { log_level } => {
                // Log at the configured level
                match *log_level {
                    Level::ERROR => error!(reason, "FailOpen policy - continuing despite failure"),
                    Level::WARN => warn!(reason, "FailOpen policy - continuing despite failure"),
                    Level::INFO => info!(reason, "FailOpen policy - continuing despite failure"),
                    Level::DEBUG => debug!(reason, "FailOpen policy - continuing despite failure"),
                    Level::TRACE => trace!(reason, "FailOpen policy - continuing despite failure"),
                }
            }
            HealthMonitorPolicy::PauseRetry { timeout } => {
                warn!(
                    reason,
                    timeout_secs = timeout.as_secs(),
                    "Executing PauseRetry policy - pausing subprocess"
                );
                self.pause_subprocess().await;

                // Wait for recovery or timeout
                let recovery_result = self.wait_for_recovery(*timeout).await;

                if recovery_result {
                    info!("Backend recovered - resuming subprocess");
                    self.resume_subprocess().await;
                } else {
                    error!("Recovery timeout exceeded - killing subprocess");
                    self.kill_subprocess().await;
                }
            }
        }
    }

    /// Wait for the backend to recover, up to the specified timeout
    ///
    /// Returns true if recovery was successful, false if timeout was reached.
    async fn wait_for_recovery(&self, timeout: Duration) -> bool {
        let start = std::time::Instant::now();
        let mut check_interval = tokio::time::interval(Duration::from_secs(1));

        while start.elapsed() < timeout {
            check_interval.tick().await;

            let status = self.backend.health().await;
            match status {
                HealthStatus::Healthy | HealthStatus::Degraded { .. } => {
                    info!(
                        elapsed_secs = start.elapsed().as_secs(),
                        "Backend recovered"
                    );
                    return true;
                }
                HealthStatus::Unhealthy { .. } => {
                    debug!(
                        elapsed_secs = start.elapsed().as_secs(),
                        timeout_secs = timeout.as_secs(),
                        "Still waiting for recovery"
                    );
                }
            }
        }

        false
    }

    /// Kill the subprocess via SIGKILL
    async fn kill_subprocess(&self) {
        #[cfg(unix)]
        {
            if let Some(pid) = *self.subprocess_pid.read().await {
                self.send_signal_unix(pid, nix::sys::signal::Signal::SIGKILL);
            } else {
                warn!("No subprocess PID registered - cannot kill");
            }
        }

        #[cfg(not(unix))]
        {
            warn!("Process control not supported on this platform");
        }
    }

    /// Pause the subprocess via SIGSTOP
    async fn pause_subprocess(&self) {
        #[cfg(unix)]
        {
            if let Some(pid) = *self.subprocess_pid.read().await {
                self.send_signal_unix(pid, nix::sys::signal::Signal::SIGSTOP);
            } else {
                warn!("No subprocess PID registered - cannot pause");
            }
        }

        #[cfg(not(unix))]
        {
            warn!("Process control not supported on this platform");
        }
    }

    /// Resume the subprocess via SIGCONT
    async fn resume_subprocess(&self) {
        #[cfg(unix)]
        {
            if let Some(pid) = *self.subprocess_pid.read().await {
                self.send_signal_unix(pid, nix::sys::signal::Signal::SIGCONT);
            } else {
                warn!("No subprocess PID registered - cannot resume");
            }
        }

        #[cfg(not(unix))]
        {
            warn!("Process control not supported on this platform");
        }
    }

    /// Send a signal to a process (Unix only)
    #[cfg(unix)]
    fn send_signal_unix(&self, pid: u32, signal: nix::sys::signal::Signal) {
        use nix::sys::signal::kill;
        use nix::unistd::Pid;

        let nix_pid = Pid::from_raw(pid as i32);
        match kill(nix_pid, signal) {
            Ok(()) => {
                debug!(pid, signal = ?signal, "Sent signal to subprocess");
            }
            Err(e) => {
                error!(pid, signal = ?signal, error = %e, "Failed to send signal to subprocess");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use async_trait::async_trait;
    use chrono::Utc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use crate::proxy::backend::{ConnectionLogEntry, ProxyConfig, RunRegistration};
    use crate::proxy::endpoint::ProxyEndpoint;
    use crate::proxy::error::Result;

    /// Mock backend that returns configurable health status
    struct MockBackend {
        health_responses: Arc<RwLock<Vec<HealthStatus>>>,
        call_count: AtomicUsize,
    }

    impl MockBackend {
        fn new(responses: Vec<HealthStatus>) -> Self {
            Self {
                health_responses: Arc::new(RwLock::new(responses)),
                call_count: AtomicUsize::new(0),
            }
        }

        fn healthy() -> Self {
            Self::new(vec![HealthStatus::Healthy])
        }

        fn unhealthy() -> Self {
            Self::new(vec![HealthStatus::Unhealthy {
                reason: "test failure".to_string(),
                since: Utc::now(),
            }])
        }

        fn recovering() -> Self {
            // First two calls return unhealthy, then healthy
            Self::new(vec![
                HealthStatus::Unhealthy {
                    reason: "initial failure".to_string(),
                    since: Utc::now(),
                },
                HealthStatus::Unhealthy {
                    reason: "still failing".to_string(),
                    since: Utc::now(),
                },
                HealthStatus::Healthy,
            ])
        }
    }

    #[async_trait]
    impl ProxyBackend for MockBackend {
        async fn start(&self, _config: &ProxyConfig) -> Result<ProxyEndpoint> {
            Ok(ProxyEndpoint::with_http_proxy(
                "127.0.0.1:8080".parse().unwrap(),
            ))
        }

        async fn register_run(&self, _run: &RunRegistration) -> Result<()> {
            Ok(())
        }

        async fn unregister_run(&self, _run_id: &str) -> Result<()> {
            Ok(())
        }

        async fn health(&self) -> HealthStatus {
            let idx = self.call_count.fetch_add(1, Ordering::SeqCst);
            let responses = self.health_responses.read().await;

            // Return the response at the current index, or the last one if we've exceeded
            if idx < responses.len() {
                responses[idx].clone()
            } else {
                responses.last().cloned().unwrap_or(HealthStatus::Healthy)
            }
        }

        async fn connection_log(&self, _limit: usize) -> Result<Vec<ConnectionLogEntry>> {
            Ok(vec![])
        }

        async fn shutdown(&self) -> Result<()> {
            Ok(())
        }

        fn name(&self) -> &'static str {
            "mock"
        }
    }

    #[tokio::test]
    async fn test_health_monitor_creation() {
        let backend = Arc::new(MockBackend::healthy());
        let (monitor, _rx) = HealthMonitor::new(
            backend,
            HealthMonitorPolicy::FailClosed,
            Duration::from_secs(10),
        );

        assert!(monitor.get_subprocess_pid().await.is_none());
    }

    #[tokio::test]
    async fn test_subprocess_pid_management() {
        let backend = Arc::new(MockBackend::healthy());
        let (monitor, _rx) = HealthMonitor::new(
            backend,
            HealthMonitorPolicy::FailClosed,
            Duration::from_secs(10),
        );

        // Initially no PID
        assert!(monitor.get_subprocess_pid().await.is_none());

        // Set PID
        monitor.set_subprocess_pid(12345).await;
        assert_eq!(monitor.get_subprocess_pid().await, Some(12345));

        // Clear PID
        monitor.clear_subprocess_pid().await;
        assert!(monitor.get_subprocess_pid().await.is_none());
    }

    #[tokio::test]
    async fn test_health_status_broadcast() {
        let backend = Arc::new(MockBackend::healthy());
        let (monitor, rx) = HealthMonitor::new(
            backend.clone(),
            HealthMonitorPolicy::FailClosed,
            Duration::from_millis(50),
        );

        let (shutdown_tx, shutdown_rx) = broadcast::channel(1);

        // Run monitor in background
        let monitor_handle = tokio::spawn(async move {
            monitor.run(shutdown_rx).await;
        });

        // Wait for a status update
        tokio::time::sleep(Duration::from_millis(100)).await;

        // Check that we received healthy status
        let status = rx.borrow().clone();
        assert!(matches!(status, HealthStatus::Healthy));

        // Shutdown
        let _ = shutdown_tx.send(());
        let _ = tokio::time::timeout(Duration::from_secs(1), monitor_handle).await;
    }

    #[tokio::test]
    async fn test_fail_open_policy_continues() {
        let backend = Arc::new(MockBackend::unhealthy());
        let (monitor, rx) = HealthMonitor::new(
            backend,
            HealthMonitorPolicy::fail_open(),
            Duration::from_millis(50),
        );

        let (shutdown_tx, shutdown_rx) = broadcast::channel(1);

        let monitor_handle = tokio::spawn(async move {
            monitor.run(shutdown_rx).await;
        });

        // Wait for health check
        tokio::time::sleep(Duration::from_millis(100)).await;

        // Check status is unhealthy (FailOpen doesn't kill the process)
        let status = rx.borrow().clone();
        assert!(matches!(status, HealthStatus::Unhealthy { .. }));

        // Shutdown
        let _ = shutdown_tx.send(());
        let _ = tokio::time::timeout(Duration::from_secs(1), monitor_handle).await;
    }

    #[tokio::test]
    async fn test_wait_for_recovery_success() {
        let backend = Arc::new(MockBackend::recovering());
        let (monitor, _rx) = HealthMonitor::new(
            backend,
            HealthMonitorPolicy::pause_retry(Duration::from_secs(5)),
            Duration::from_millis(50),
        );

        // Wait for recovery should succeed after a few checks
        let result = monitor.wait_for_recovery(Duration::from_secs(5)).await;
        assert!(result, "Recovery should have succeeded");
    }

    #[tokio::test]
    async fn test_wait_for_recovery_timeout() {
        // Backend that never recovers
        let backend = Arc::new(MockBackend::unhealthy());
        let (monitor, _rx) = HealthMonitor::new(
            backend,
            HealthMonitorPolicy::pause_retry(Duration::from_millis(100)),
            Duration::from_millis(50),
        );

        // Wait for recovery should timeout
        let result = monitor.wait_for_recovery(Duration::from_millis(200)).await;
        assert!(!result, "Recovery should have timed out");
    }

    #[tokio::test]
    async fn test_policy_default() {
        let policy = HealthMonitorPolicy::default();
        assert!(matches!(policy, HealthMonitorPolicy::FailClosed));
    }

    #[tokio::test]
    async fn test_fail_open_with_level() {
        let policy = HealthMonitorPolicy::fail_open_with_level(Level::WARN);
        match policy {
            HealthMonitorPolicy::FailOpen { log_level } => {
                assert_eq!(log_level, Level::WARN);
            }
            _ => panic!("Expected FailOpen policy"),
        }
    }

    #[tokio::test]
    async fn test_pause_retry_policy() {
        let policy = HealthMonitorPolicy::pause_retry(Duration::from_secs(30));
        match policy {
            HealthMonitorPolicy::PauseRetry { timeout } => {
                assert_eq!(timeout, Duration::from_secs(30));
            }
            _ => panic!("Expected PauseRetry policy"),
        }
    }

    #[tokio::test]
    async fn test_shutdown_signal_stops_monitor() {
        let backend = Arc::new(MockBackend::healthy());
        let (monitor, _rx) = HealthMonitor::new(
            backend,
            HealthMonitorPolicy::FailClosed,
            Duration::from_millis(50),
        );

        let (shutdown_tx, shutdown_rx) = broadcast::channel(1);

        let monitor_handle = tokio::spawn(async move {
            monitor.run(shutdown_rx).await;
        });

        // Send shutdown immediately
        let _ = shutdown_tx.send(());

        // Monitor should stop within a reasonable time
        let result = tokio::time::timeout(Duration::from_secs(1), monitor_handle).await;
        assert!(result.is_ok(), "Monitor should have stopped");
    }
}
