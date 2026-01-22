// crates/workcell-os/src/telemetry_bridge.rs
//! Telemetry bridge for watching agent telemetry.jsonl and sending events to the UI.
//!
//! This module provides file watching capabilities for the telemetry file that agents
//! write to during execution. It efficiently tails the file and parses each line as
//! a JSON telemetry event, forwarding them through an event channel to the UI.

use anyhow::{Context, Result};
use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{BufRead, BufReader, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::mpsc as std_mpsc;
use std::time::Duration;
use tokio::sync::mpsc;
use tracing::{debug, info, trace, warn};

/// Telemetry event types that agents emit
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum TelemetryEvent {
    /// Agent invoked a tool
    #[serde(rename = "tool_call")]
    ToolCall {
        timestamp: String,
        tool: String,
        #[serde(default)]
        args: serde_json::Value,
    },

    /// Tool execution completed
    #[serde(rename = "tool_result")]
    ToolResult {
        timestamp: String,
        tool: String,
        success: bool,
        #[serde(default)]
        output: Option<String>,
    },

    /// Agent's internal reasoning
    #[serde(rename = "thought")]
    Thought {
        timestamp: String,
        message: String,
        #[serde(default)]
        confidence: Option<f32>,
    },

    /// Status change (running, completed, failed)
    #[serde(rename = "status")]
    Status {
        timestamp: String,
        status: String,
        #[serde(default)]
        message: Option<String>,
    },

    /// Error occurred during execution
    #[serde(rename = "error")]
    Error {
        timestamp: String,
        message: String,
        #[serde(default)]
        recoverable: bool,
    },

    /// Unknown event type (for forward compatibility)
    #[serde(other)]
    Unknown,
}

/// Events sent from the telemetry bridge to the UI
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event_type")]
pub enum WorkcellEvent {
    /// Telemetry event from the agent
    Telemetry {
        #[serde(flatten)]
        event: TelemetryEvent,
    },

    /// File system change detected
    FileChange {
        path: String,
        kind: String,
    },

    /// Telemetry file was created
    TelemetryFileCreated,

    /// Telemetry file was removed
    TelemetryFileRemoved,

    /// Error reading telemetry
    TelemetryError {
        message: String,
    },
}

/// Configuration for the telemetry bridge
#[derive(Debug, Clone)]
pub struct TelemetryBridgeConfig {
    /// Path to the workcell directory
    pub workcell_path: PathBuf,

    /// Whether to read existing content on startup (default: false, seek to end)
    pub replay_history: bool,

    /// Buffer size for the event channel
    pub channel_buffer_size: usize,
}

impl Default for TelemetryBridgeConfig {
    fn default() -> Self {
        Self {
            workcell_path: PathBuf::new(),
            replay_history: false,
            channel_buffer_size: 256,
        }
    }
}

/// Telemetry bridge that watches for agent telemetry events
pub struct TelemetryBridge {
    config: TelemetryBridgeConfig,
    event_tx: mpsc::Sender<WorkcellEvent>,
}

impl TelemetryBridge {
    /// Create a new telemetry bridge
    pub fn new(config: TelemetryBridgeConfig, event_tx: mpsc::Sender<WorkcellEvent>) -> Self {
        Self { config, event_tx }
    }

    /// Get the path to the telemetry file
    fn telemetry_path(&self) -> PathBuf {
        self.config
            .workcell_path
            .join(".cyntra")
            .join("telemetry.jsonl")
    }

    /// Start watching the telemetry file
    ///
    /// This spawns a background task that:
    /// 1. Waits for the telemetry file to be created (if it doesn't exist)
    /// 2. Seeks to the end of the file (unless replay_history is true)
    /// 3. Watches for file changes and reads new lines
    /// 4. Parses each line as JSON and sends events to the channel
    pub async fn start(&self) -> Result<TelemetryWatchHandle> {
        let telemetry_path = self.telemetry_path();
        let event_tx = self.event_tx.clone();
        let replay_history = self.config.replay_history;

        info!(path = %telemetry_path.display(), "Starting telemetry bridge");

        // Create a channel for notify events
        let (notify_tx, notify_rx) = std_mpsc::channel();

        // Create the file watcher
        let mut watcher = RecommendedWatcher::new(
            move |res: Result<Event, notify::Error>| {
                if let Ok(event) = res {
                    let _ = notify_tx.send(event);
                }
            },
            notify::Config::default().with_poll_interval(Duration::from_millis(100)),
        )
        .context("Failed to create file watcher")?;

        // Watch the parent directory (.cyntra) so we can detect file creation
        let watch_dir = telemetry_path
            .parent()
            .unwrap_or(&self.config.workcell_path);

        // Ensure the .cyntra directory exists
        if !watch_dir.exists() {
            std::fs::create_dir_all(watch_dir)
                .context("Failed to create .cyntra directory")?;
        }

        watcher
            .watch(watch_dir, RecursiveMode::NonRecursive)
            .context("Failed to watch .cyntra directory")?;

        // Spawn the watcher task
        let telemetry_path_clone = telemetry_path.clone();
        let handle = tokio::task::spawn_blocking(move || {
            Self::watch_loop(telemetry_path_clone, notify_rx, event_tx, replay_history)
        });

        Ok(TelemetryWatchHandle {
            _watcher: watcher,
            task_handle: handle,
        })
    }

    /// Main watch loop (runs in blocking thread)
    fn watch_loop(
        telemetry_path: PathBuf,
        notify_rx: std_mpsc::Receiver<Event>,
        event_tx: mpsc::Sender<WorkcellEvent>,
        replay_history: bool,
    ) {
        let mut file_position: u64 = 0;
        let mut file_exists = telemetry_path.exists();

        // If file exists and we don't want history, seek to end
        if file_exists && !replay_history {
            if let Ok(metadata) = std::fs::metadata(&telemetry_path) {
                file_position = metadata.len();
                debug!(position = file_position, "Seeking to end of existing telemetry file");
            }
        } else if file_exists && replay_history {
            // Read existing content
            if let Err(e) = Self::read_new_lines(&telemetry_path, &mut file_position, &event_tx) {
                warn!(error = %e, "Failed to read existing telemetry content");
            }
        }

        info!(
            path = %telemetry_path.display(),
            exists = file_exists,
            position = file_position,
            "Telemetry watch loop started"
        );

        // Main event loop
        loop {
            match notify_rx.recv_timeout(Duration::from_secs(1)) {
                Ok(event) => {
                    trace!(event = ?event, "Received notify event");

                    // Check if this event is for our telemetry file
                    let is_telemetry_event = event
                        .paths
                        .iter()
                        .any(|p| p.ends_with("telemetry.jsonl"));

                    if !is_telemetry_event {
                        continue;
                    }

                    match event.kind {
                        EventKind::Create(_) => {
                            if !file_exists {
                                info!("Telemetry file created");
                                file_exists = true;
                                file_position = 0;
                                let _ = event_tx.blocking_send(WorkcellEvent::TelemetryFileCreated);
                            }
                        }
                        EventKind::Modify(_) | EventKind::Any => {
                            if let Err(e) =
                                Self::read_new_lines(&telemetry_path, &mut file_position, &event_tx)
                            {
                                warn!(error = %e, "Failed to read telemetry file");
                            }
                        }
                        EventKind::Remove(_) => {
                            info!("Telemetry file removed");
                            file_exists = false;
                            file_position = 0;
                            let _ = event_tx.blocking_send(WorkcellEvent::TelemetryFileRemoved);
                        }
                        _ => {}
                    }
                }
                Err(std_mpsc::RecvTimeoutError::Timeout) => {
                    // Periodic check - file might have been modified without notify event
                    if file_exists {
                        if let Ok(metadata) = std::fs::metadata(&telemetry_path) {
                            if metadata.len() > file_position {
                                if let Err(e) = Self::read_new_lines(
                                    &telemetry_path,
                                    &mut file_position,
                                    &event_tx,
                                ) {
                                    warn!(error = %e, "Failed to read telemetry file on poll");
                                }
                            }
                        }
                    } else if telemetry_path.exists() {
                        // File was created but we missed the event
                        info!("Telemetry file appeared");
                        file_exists = true;
                        file_position = 0;
                        let _ = event_tx.blocking_send(WorkcellEvent::TelemetryFileCreated);
                    }
                }
                Err(std_mpsc::RecvTimeoutError::Disconnected) => {
                    info!("Notify channel disconnected, stopping watch loop");
                    break;
                }
            }
        }
    }

    /// Read new lines from the telemetry file starting at the given position
    fn read_new_lines(
        path: &PathBuf,
        position: &mut u64,
        event_tx: &mpsc::Sender<WorkcellEvent>,
    ) -> Result<()> {
        let mut file = File::open(path).context("Failed to open telemetry file")?;

        // Seek to last known position
        file.seek(SeekFrom::Start(*position))
            .context("Failed to seek in telemetry file")?;

        let reader = BufReader::new(&file);
        let mut lines_read = 0;

        for line in reader.lines() {
            match line {
                Ok(line) if line.is_empty() => continue,
                Ok(line) => {
                    lines_read += 1;

                    // Parse the JSON line
                    match serde_json::from_str::<TelemetryEvent>(&line) {
                        Ok(event) => {
                            trace!(event = ?event, "Parsed telemetry event");
                            let _ = event_tx.blocking_send(WorkcellEvent::Telemetry { event });
                        }
                        Err(e) => {
                            warn!(
                                error = %e,
                                line = %line,
                                "Failed to parse telemetry line as JSON"
                            );
                            let _ = event_tx.blocking_send(WorkcellEvent::TelemetryError {
                                message: format!("Malformed JSON: {}", e),
                            });
                        }
                    }
                }
                Err(e) => {
                    warn!(error = %e, "Failed to read line from telemetry file");
                }
            }
        }

        // Update position to current file position
        *position = file
            .stream_position()
            .context("Failed to get stream position")?;

        if lines_read > 0 {
            debug!(lines = lines_read, position = *position, "Read telemetry lines");
        }

        Ok(())
    }
}

/// Handle to the running telemetry watcher
pub struct TelemetryWatchHandle {
    _watcher: RecommendedWatcher,
    task_handle: tokio::task::JoinHandle<()>,
}

impl TelemetryWatchHandle {
    /// Wait for the watcher to complete (usually runs forever)
    pub async fn wait(self) -> Result<()> {
        self.task_handle
            .await
            .context("Telemetry watch task panicked")?;
        Ok(())
    }

    /// Check if the watcher is still running
    pub fn is_running(&self) -> bool {
        !self.task_handle.is_finished()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::TempDir;

    #[test]
    fn test_parse_tool_call_event() {
        let json = r#"{"type":"tool_call","timestamp":"2024-01-15T10:30:00Z","tool":"read_file","args":{"path":"/foo/bar.rs"}}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();

        match event {
            TelemetryEvent::ToolCall {
                timestamp,
                tool,
                args,
            } => {
                assert_eq!(timestamp, "2024-01-15T10:30:00Z");
                assert_eq!(tool, "read_file");
                assert_eq!(args["path"], "/foo/bar.rs");
            }
            _ => panic!("Expected ToolCall event"),
        }
    }

    #[test]
    fn test_parse_tool_result_event() {
        let json = r#"{"type":"tool_result","timestamp":"2024-01-15T10:30:01Z","tool":"read_file","success":true,"output":"file contents"}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();

        match event {
            TelemetryEvent::ToolResult {
                timestamp,
                tool,
                success,
                output,
            } => {
                assert_eq!(timestamp, "2024-01-15T10:30:01Z");
                assert_eq!(tool, "read_file");
                assert!(success);
                assert_eq!(output, Some("file contents".to_string()));
            }
            _ => panic!("Expected ToolResult event"),
        }
    }

    #[test]
    fn test_parse_thought_event() {
        let json = r#"{"type":"thought","timestamp":"2024-01-15T10:30:02Z","message":"Analyzing the code structure","confidence":0.85}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();

        match event {
            TelemetryEvent::Thought {
                timestamp,
                message,
                confidence,
            } => {
                assert_eq!(timestamp, "2024-01-15T10:30:02Z");
                assert_eq!(message, "Analyzing the code structure");
                assert_eq!(confidence, Some(0.85));
            }
            _ => panic!("Expected Thought event"),
        }
    }

    #[test]
    fn test_parse_status_event() {
        let json = r#"{"type":"status","timestamp":"2024-01-15T10:30:03Z","status":"completed","message":"Task finished successfully"}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();

        match event {
            TelemetryEvent::Status {
                timestamp,
                status,
                message,
            } => {
                assert_eq!(timestamp, "2024-01-15T10:30:03Z");
                assert_eq!(status, "completed");
                assert_eq!(message, Some("Task finished successfully".to_string()));
            }
            _ => panic!("Expected Status event"),
        }
    }

    #[test]
    fn test_parse_error_event() {
        let json = r#"{"type":"error","timestamp":"2024-01-15T10:30:04Z","message":"Connection timeout","recoverable":true}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();

        match event {
            TelemetryEvent::Error {
                timestamp,
                message,
                recoverable,
            } => {
                assert_eq!(timestamp, "2024-01-15T10:30:04Z");
                assert_eq!(message, "Connection timeout");
                assert!(recoverable);
            }
            _ => panic!("Expected Error event"),
        }
    }

    #[test]
    fn test_parse_unknown_event() {
        let json = r#"{"type":"future_event_type","timestamp":"2024-01-15T10:30:05Z","data":"something"}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();

        match event {
            TelemetryEvent::Unknown => {}
            _ => panic!("Expected Unknown event for forward compatibility"),
        }
    }

    #[test]
    fn test_parse_minimal_events() {
        // Test with minimal required fields
        let json = r#"{"type":"tool_call","timestamp":"2024-01-15T10:30:00Z","tool":"bash"}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();
        assert!(matches!(event, TelemetryEvent::ToolCall { .. }));

        let json = r#"{"type":"error","timestamp":"2024-01-15T10:30:00Z","message":"oops"}"#;
        let event: TelemetryEvent = serde_json::from_str(json).unwrap();
        match event {
            TelemetryEvent::Error { recoverable, .. } => {
                assert!(!recoverable); // default value
            }
            _ => panic!("Expected Error event"),
        }
    }

    #[test]
    fn test_workcell_event_serialization() {
        let event = WorkcellEvent::Telemetry {
            event: TelemetryEvent::Status {
                timestamp: "2024-01-15T10:30:00Z".to_string(),
                status: "running".to_string(),
                message: None,
            },
        };

        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains(r#""event_type":"Telemetry""#));
        assert!(json.contains(r#""type":"status""#));
        assert!(json.contains(r#""status":"running""#));
    }

    #[tokio::test]
    async fn test_telemetry_bridge_reads_new_lines() {
        let temp_dir = TempDir::new().unwrap();
        let cyntra_dir = temp_dir.path().join(".cyntra");
        std::fs::create_dir_all(&cyntra_dir).unwrap();

        let telemetry_path = cyntra_dir.join("telemetry.jsonl");

        // Write initial content
        {
            let mut file = File::create(&telemetry_path).unwrap();
            writeln!(
                file,
                r#"{{"type":"status","timestamp":"2024-01-15T10:00:00Z","status":"starting"}}"#
            )
            .unwrap();
        }

        // Create bridge with replay_history enabled
        let (tx, mut rx) = mpsc::channel(16);
        let config = TelemetryBridgeConfig {
            workcell_path: temp_dir.path().to_path_buf(),
            replay_history: true,
            channel_buffer_size: 16,
        };
        let bridge = TelemetryBridge::new(config, tx);

        let handle = bridge.start().await.unwrap();

        // Wait for initial read
        tokio::time::sleep(Duration::from_millis(200)).await;

        // Append new content
        {
            let mut file = std::fs::OpenOptions::new()
                .append(true)
                .open(&telemetry_path)
                .unwrap();
            writeln!(
                file,
                r#"{{"type":"tool_call","timestamp":"2024-01-15T10:00:01Z","tool":"bash","args":{{}}}}"#
            )
            .unwrap();
        }

        // Wait for file change to be detected
        tokio::time::sleep(Duration::from_millis(300)).await;

        // Collect events
        let mut events = Vec::new();
        while let Ok(event) = rx.try_recv() {
            events.push(event);
        }

        // Should have received the initial status event and the tool_call
        assert!(
            events.len() >= 1,
            "Expected at least 1 event, got {}",
            events.len()
        );

        // Verify we got telemetry events
        let telemetry_count = events
            .iter()
            .filter(|e| matches!(e, WorkcellEvent::Telemetry { .. }))
            .count();
        assert!(
            telemetry_count >= 1,
            "Expected at least 1 telemetry event"
        );

        assert!(handle.is_running());
    }
}
