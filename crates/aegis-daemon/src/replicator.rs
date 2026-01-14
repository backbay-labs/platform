//! Ledger Replicator
//!
//! Replicates ledger events to a remote server for centralized auditing.
//! Supports:
//! - HTTPS POST to collection endpoint
//! - Batch sending with retry
//! - Authentication via bearer token
//! - Offline buffering with disk persistence
//!
//! Events are sent asynchronously and failures are retried with exponential backoff.

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::sync::{mpsc, RwLock};
use tracing::{debug, error, info, warn};

use crate::error::Result;
use crate::guards::ExecutionEvent;

/// Configuration for ledger replication
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReplicatorConfig {
    /// Enable replication
    pub enabled: bool,
    /// Remote endpoint URL
    pub endpoint: String,
    /// Bearer token for authentication
    pub auth_token: Option<String>,
    /// Machine/node identifier
    pub node_id: String,
    /// Batch size (events per request)
    pub batch_size: usize,
    /// Flush interval in seconds
    pub flush_interval_secs: u64,
    /// Retry attempts on failure
    pub max_retries: u32,
    /// Path for offline buffer persistence
    pub buffer_path: Option<PathBuf>,
}

impl Default for ReplicatorConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            endpoint: "https://ledger.aegis.example.com/v1/events".to_string(),
            auth_token: None,
            node_id: "unknown".to_string(),
            batch_size: 100,
            flush_interval_secs: 10,
            max_retries: 3,
            buffer_path: Some(PathBuf::from("/var/lib/aegis/replicator-buffer.json")),
        }
    }
}

/// Event envelope for replication
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReplicatedEvent {
    /// Node that generated the event
    pub node_id: String,
    /// Original event
    pub event: ExecutionEvent,
    /// When the event was queued for replication
    pub queued_at: DateTime<Utc>,
    /// Replication attempt count
    pub attempts: u32,
}

/// Batch of events for sending
#[derive(Debug, Serialize)]
struct EventBatch {
    node_id: String,
    events: Vec<ReplicatedEvent>,
    batch_id: String,
    sent_at: DateTime<Utc>,
}

/// Ledger replicator
pub struct LedgerReplicator {
    config: ReplicatorConfig,
    /// Pending events queue
    queue: Arc<RwLock<VecDeque<ReplicatedEvent>>>,
    /// Channel for receiving events
    tx: mpsc::Sender<ExecutionEvent>,
    /// Running flag
    running: Arc<RwLock<bool>>,
    /// HTTP client
    #[allow(dead_code)]
    client: reqwest::Client,
}

impl LedgerReplicator {
    /// Create a new ledger replicator
    pub fn new(config: ReplicatorConfig) -> (Self, mpsc::Receiver<ExecutionEvent>) {
        let (tx, rx) = mpsc::channel(1000);
        
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        let replicator = Self {
            config,
            queue: Arc::new(RwLock::new(VecDeque::new())),
            tx,
            running: Arc::new(RwLock::new(false)),
            client,
        };

        (replicator, rx)
    }

    /// Get a sender to queue events
    pub fn sender(&self) -> mpsc::Sender<ExecutionEvent> {
        self.tx.clone()
    }

    /// Queue an event for replication
    pub async fn queue_event(&self, event: ExecutionEvent) {
        let replicated = ReplicatedEvent {
            node_id: self.config.node_id.clone(),
            event,
            queued_at: Utc::now(),
            attempts: 0,
        };

        let mut queue = self.queue.write().await;
        queue.push_back(replicated);

        // Limit queue size
        while queue.len() > 10000 {
            queue.pop_front();
            warn!("Replication queue overflow, dropping oldest events");
        }
    }

    /// Start the replicator background task
    pub async fn start(&self, mut rx: mpsc::Receiver<ExecutionEvent>) -> Result<()> {
        {
            let mut running = self.running.write().await;
            if *running {
                return Ok(());
            }
            *running = true;
        }

        info!("Ledger replicator started, endpoint: {}", self.config.endpoint);

        // Load any buffered events from disk
        self.load_buffer().await;

        let flush_interval = Duration::from_secs(self.config.flush_interval_secs);
        let mut flush_ticker = tokio::time::interval(flush_interval);

        loop {
            tokio::select! {
                // Receive new events
                Some(event) = rx.recv() => {
                    self.queue_event(event).await;
                    
                    // Check if batch is full
                    let queue_len = self.queue.read().await.len();
                    if queue_len >= self.config.batch_size {
                        self.flush_batch().await;
                    }
                }
                
                // Periodic flush
                _ = flush_ticker.tick() => {
                    let queue_len = self.queue.read().await.len();
                    if queue_len > 0 {
                        self.flush_batch().await;
                    }
                }
            }

            // Check if we should stop
            let running = self.running.read().await;
            if !*running {
                break;
            }
        }

        // Final flush on shutdown
        self.flush_batch().await;
        self.save_buffer().await;

        info!("Ledger replicator stopped");
        Ok(())
    }

    /// Stop the replicator
    pub async fn stop(&self) {
        let mut running = self.running.write().await;
        *running = false;
    }

    /// Flush a batch of events to the remote endpoint
    async fn flush_batch(&self) {
        // Take a batch from the queue
        let batch: Vec<ReplicatedEvent> = {
            let mut queue = self.queue.write().await;
            let batch_size = self.config.batch_size.min(queue.len());
            queue.drain(..batch_size).collect()
        };

        if batch.is_empty() {
            return;
        }

        let batch_id = uuid::Uuid::new_v4().to_string();
        let event_batch = EventBatch {
            node_id: self.config.node_id.clone(),
            events: batch.clone(),
            batch_id: batch_id.clone(),
            sent_at: Utc::now(),
        };

        debug!("Sending batch {} with {} events", batch_id, batch.len());

        // Attempt to send with retries
        let mut attempt = 0;
        let mut success = false;

        while attempt < self.config.max_retries && !success {
            attempt += 1;
            
            match self.send_batch(&event_batch).await {
                Ok(_) => {
                    debug!("Batch {} sent successfully", batch_id);
                    success = true;
                }
                Err(e) => {
                    warn!(
                        "Failed to send batch {} (attempt {}/{}): {}",
                        batch_id, attempt, self.config.max_retries, e
                    );
                    
                    if attempt < self.config.max_retries {
                        // Exponential backoff
                        let delay = Duration::from_millis(100 * (2_u64.pow(attempt)));
                        tokio::time::sleep(delay).await;
                    }
                }
            }
        }

        // Re-queue failed events
        if !success {
            error!("Batch {} failed after {} attempts, re-queuing", batch_id, attempt);
            let mut queue = self.queue.write().await;
            for mut event in batch.into_iter().rev() {
                event.attempts += 1;
                // Only re-queue if not too many attempts
                if event.attempts < 10 {
                    queue.push_front(event);
                }
            }
        }
    }

    /// Send a batch to the remote endpoint
    async fn send_batch(&self, batch: &EventBatch) -> Result<()> {
        let mut request = self.client
            .post(&self.config.endpoint)
            .json(batch);

        // Add auth token if configured
        if let Some(token) = &self.config.auth_token {
            request = request.bearer_auth(token);
        }

        let response = request.send().await
            .map_err(|e| crate::error::AegisError::Replication(
                format!("HTTP request failed: {}", e)
            ))?;

        if !response.status().is_success() {
            let status = response.status();
            let body = response.text().await.unwrap_or_default();
            return Err(crate::error::AegisError::Replication(
                format!("HTTP {} - {}", status, body)
            ));
        }

        Ok(())
    }

    /// Load buffered events from disk
    async fn load_buffer(&self) {
        let path = match &self.config.buffer_path {
            Some(p) => p,
            None => return,
        };

        if !path.exists() {
            return;
        }

        match tokio::fs::read_to_string(path).await {
            Ok(content) => {
                match serde_json::from_str::<Vec<ReplicatedEvent>>(&content) {
                    Ok(events) => {
                        let mut queue = self.queue.write().await;
                        for event in events {
                            queue.push_back(event);
                        }
                        info!("Loaded {} buffered events from disk", queue.len());
                    }
                    Err(e) => {
                        warn!("Failed to parse buffer file: {}", e);
                    }
                }
            }
            Err(e) => {
                debug!("No buffer file to load: {}", e);
            }
        }
    }

    /// Save buffered events to disk
    async fn save_buffer(&self) {
        let path = match &self.config.buffer_path {
            Some(p) => p,
            None => return,
        };

        let queue = self.queue.read().await;
        if queue.is_empty() {
            // Remove buffer file if empty
            let _ = tokio::fs::remove_file(path).await;
            return;
        }

        let events: Vec<_> = queue.iter().cloned().collect();
        match serde_json::to_string_pretty(&events) {
            Ok(content) => {
                if let Err(e) = tokio::fs::write(path, content).await {
                    error!("Failed to save buffer file: {}", e);
                } else {
                    info!("Saved {} events to buffer file", events.len());
                }
            }
            Err(e) => {
                error!("Failed to serialize events: {}", e);
            }
        }
    }

    /// Get queue statistics
    pub async fn stats(&self) -> ReplicatorStats {
        let queue = self.queue.read().await;
        let running = self.running.read().await;
        
        ReplicatorStats {
            queue_size: queue.len(),
            is_running: *running,
            endpoint: self.config.endpoint.clone(),
        }
    }
}

/// Replicator statistics
#[derive(Debug, Serialize)]
pub struct ReplicatorStats {
    pub queue_size: usize,
    pub is_running: bool,
    pub endpoint: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_config_default() {
        let config = ReplicatorConfig::default();
        assert!(!config.enabled);
        assert_eq!(config.batch_size, 100);
    }

    #[tokio::test]
    async fn test_queue_event() {
        let config = ReplicatorConfig {
            node_id: "test-node".to_string(),
            ..Default::default()
        };
        let (replicator, _rx) = LedgerReplicator::new(config);

        let event = ExecutionEvent {
            event_id: "test-1".to_string(),
            event_type: crate::guards::EventType::CommandExec,
            timestamp: Utc::now(),
            run_id: Some("run-1".to_string()),
            data: crate::guards::EventData::Command(crate::guards::CommandEventData {
                command: "ls".to_string(),
                args: vec![],
                working_dir: None,
                phase: None,
                exit_code: None,
                duration_ms: None,
                violation: None,
                pattern: None,
            }),
        };

        replicator.queue_event(event).await;

        let queue = replicator.queue.read().await;
        assert_eq!(queue.len(), 1);
        assert_eq!(queue[0].node_id, "test-node");
    }
}
