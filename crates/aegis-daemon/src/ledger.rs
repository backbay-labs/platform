//! Event Ledger
//!
//! SQLite-backed append-only ledger for execution events.
//! Provides tamper-evident logging with hash chaining.
//!
//! Uses SHA-256 for cryptographic integrity (spec §12.4 compliance).

use std::path::Path;

use chrono::Utc;
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use sha2::{Sha256, Digest};
use tokio::sync::Mutex;
use tracing::{debug, info};

use cyntra_trust::{CtMerkleTree, Hash as TrustHash};

use crate::error::{Result, Severity};
use crate::guards::{ExecutionEvent, GuardResult};

/// Event ledger with append-only semantics
pub struct Ledger {
    conn: Mutex<Connection>,
}

impl Ledger {
    /// Open or create a ledger at the given path
    pub async fn open(path: &str) -> Result<Self> {
        // Ensure parent directory exists
        if let Some(parent) = Path::new(path).parent() {
            std::fs::create_dir_all(parent)?;
        }

        let db_path = format!("{}/aegis-ledger.db", path);
        let conn = Connection::open(&db_path)?;

        // Initialize schema
        conn.execute_batch(
            r#"
            -- Execution events
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT NOT NULL UNIQUE,
                event_type TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                run_id TEXT,
                data TEXT NOT NULL,
                prev_hash TEXT,
                event_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- Guard results
            CREATE TABLE IF NOT EXISTS guard_results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT NOT NULL,
                guard_name TEXT NOT NULL,
                result TEXT NOT NULL,
                severity TEXT,
                message TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (event_id) REFERENCES events(event_id)
            );

            -- Policy violations
            CREATE TABLE IF NOT EXISTS violations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT NOT NULL,
                guard_name TEXT NOT NULL,
                reason TEXT NOT NULL,
                severity TEXT NOT NULL,
                action_taken TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (event_id) REFERENCES events(event_id)
            );

            -- Run summaries
            CREATE TABLE IF NOT EXISTS runs (
                run_id TEXT PRIMARY KEY,
                started_at TEXT NOT NULL,
                ended_at TEXT,
                event_count INTEGER DEFAULT 0,
                violation_count INTEGER DEFAULT 0,
                ledger_root TEXT,
                status TEXT DEFAULT 'running'
            );

            -- Indexes
            CREATE INDEX IF NOT EXISTS idx_events_run_id ON events(run_id);
            CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
            CREATE INDEX IF NOT EXISTS idx_violations_run_id ON violations(event_id);
            "#,
        )?;

        info!("Ledger opened at {}", db_path);

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    /// Record an execution event
    pub async fn record_event(&self, event: &ExecutionEvent) -> Result<String> {
        let conn = self.conn.lock().await;
        
        // Get previous hash for chaining
        let prev_hash: Option<String> = conn
            .query_row(
                "SELECT event_hash FROM events ORDER BY id DESC LIMIT 1",
                [],
                |row| row.get(0),
            )
            .ok();

        // Serialize event data
        let data = serde_json::to_string(&event.data)?;
        
        // Compute event hash using SHA-256 (includes previous hash for chaining)
        let hash_input = format!(
            "{}{}{}{}{}",
            event.event_id,
            event.event_type.to_string(),
            event.timestamp.to_rfc3339(),
            data,
            prev_hash.as_deref().unwrap_or("")
        );
        let event_hash = {
            let mut hasher = Sha256::new();
            hasher.update(hash_input.as_bytes());
            format!("{:x}", hasher.finalize())
        };

        conn.execute(
            r#"
            INSERT INTO events (event_id, event_type, timestamp, run_id, data, prev_hash, event_hash)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
            "#,
            params![
                event.event_id,
                event.event_type.to_string(),
                event.timestamp.to_rfc3339(),
                event.run_id,
                data,
                prev_hash,
                event_hash,
            ],
        )?;

        // Update run event count if run_id is set
        if let Some(run_id) = &event.run_id {
            conn.execute(
                "UPDATE runs SET event_count = event_count + 1 WHERE run_id = ?1",
                params![run_id],
            )?;
        }

        debug!("Recorded event {} with hash {}", event.event_id, event_hash);
        Ok(event_hash)
    }

    /// Record guard results for an event
    pub async fn record_guard_results(
        &self,
        event_id: &str,
        results: &[(String, GuardResult)],
    ) -> Result<()> {
        let conn = self.conn.lock().await;

        for (guard_name, result) in results {
            let (result_type, severity, message) = match result {
                GuardResult::Allow => ("allow", None, None),
                GuardResult::Deny { reason, severity } => {
                    ("deny", Some(severity.to_string()), Some(reason.clone()))
                }
                GuardResult::Warn { message } => ("warn", None, Some(message.clone())),
            };

            conn.execute(
                r#"
                INSERT INTO guard_results (event_id, guard_name, result, severity, message)
                VALUES (?1, ?2, ?3, ?4, ?5)
                "#,
                params![event_id, guard_name, result_type, severity, message],
            )?;
        }

        Ok(())
    }

    /// Record a policy violation
    pub async fn record_violation(
        &self,
        event_id: &str,
        guard_name: &str,
        reason: &str,
        severity: Severity,
        action_taken: &str,
    ) -> Result<()> {
        let conn = self.conn.lock().await;

        conn.execute(
            r#"
            INSERT INTO violations (event_id, guard_name, reason, severity, action_taken)
            VALUES (?1, ?2, ?3, ?4, ?5)
            "#,
            params![event_id, guard_name, reason, severity.to_string(), action_taken],
        )?;

        debug!("Recorded violation for event {}: {}", event_id, reason);
        Ok(())
    }

    /// Start tracking a new run
    pub async fn start_run(&self, run_id: &str) -> Result<()> {
        let conn = self.conn.lock().await;

        conn.execute(
            r#"
            INSERT INTO runs (run_id, started_at) VALUES (?1, ?2)
            "#,
            params![run_id, Utc::now().to_rfc3339()],
        )?;

        info!("Started tracking run {}", run_id);
        Ok(())
    }

    /// Complete a run and compute ledger root
    pub async fn complete_run(&self, run_id: &str, status: &str) -> Result<LedgerRoot> {
        let conn = self.conn.lock().await;

        // Get all event hashes for this run
        let mut stmt = conn.prepare(
            "SELECT event_hash FROM events WHERE run_id = ?1 ORDER BY id",
        )?;
        
        let hashes: Vec<String> = stmt
            .query_map(params![run_id], |row| row.get(0))?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        // Compute Merkle root (RFC6962-style CT tree) over 32-byte event_hash leaves.
        let ledger_root = if hashes.is_empty() {
            // Empty run: commit to empty bytes.
            let mut hasher = Sha256::new();
            hasher.update(b"");
            format!("{:x}", hasher.finalize())
        } else {
            let leaves: Vec<Vec<u8>> = hashes
                .iter()
                .map(|h| {
                    let hash = TrustHash::from_hex(h).map_err(|e| {
                        crate::error::AegisError::Server(format!("Invalid event_hash in ledger: {e}"))
                    })?;
                    Ok(hash.as_bytes().to_vec())
                })
                .collect::<Result<Vec<_>>>()?;
            let tree = CtMerkleTree::from_leaf_bytes(&leaves).map_err(|e| {
                crate::error::AegisError::Server(format!("Failed to compute ledger Merkle root: {e}"))
            })?;
            tree.root().to_hex()
        };

        // Get violation count
        let violation_count: i64 = conn.query_row(
            r#"
            SELECT COUNT(*) FROM violations v
            JOIN events e ON v.event_id = e.event_id
            WHERE e.run_id = ?1
            "#,
            params![run_id],
            |row| row.get(0),
        )?;

        // Update run
        conn.execute(
            r#"
            UPDATE runs 
            SET ended_at = ?1, ledger_root = ?2, status = ?3, violation_count = ?4
            WHERE run_id = ?5
            "#,
            params![
                Utc::now().to_rfc3339(),
                ledger_root,
                status,
                violation_count,
                run_id
            ],
        )?;

        info!("Completed run {} with ledger root {}", run_id, ledger_root);

        Ok(LedgerRoot {
            run_id: run_id.to_string(),
            root_hash: ledger_root,
            event_count: hashes.len(),
            violation_count: violation_count as usize,
        })
    }

    /// Get events for a run
    pub async fn get_run_events(&self, run_id: &str) -> Result<Vec<LedgerEvent>> {
        let conn = self.conn.lock().await;

        let mut stmt = conn.prepare(
            r#"
            SELECT event_id, event_type, timestamp, data, event_hash
            FROM events
            WHERE run_id = ?1
            ORDER BY id
            "#,
        )?;

        let events = stmt
            .query_map(params![run_id], |row| {
                Ok(LedgerEvent {
                    event_id: row.get(0)?,
                    event_type: row.get(1)?,
                    timestamp: row.get(2)?,
                    data: row.get(3)?,
                    event_hash: row.get(4)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        Ok(events)
    }

    /// Get ledger events filtered by event type (or all events if None)
    pub async fn get_events(&self, event_type: Option<&str>) -> Result<Vec<LedgerEvent>> {
        let conn = self.conn.lock().await;

        let events = if let Some(event_type) = event_type {
            let mut stmt = conn.prepare(
                r#"
                SELECT event_id, event_type, timestamp, data, event_hash
                FROM events
                WHERE event_type = ?1
                ORDER BY id
                "#,
            )?;
            let rows = stmt.query_map(params![event_type], |row| {
                Ok(LedgerEvent {
                    event_id: row.get(0)?,
                    event_type: row.get(1)?,
                    timestamp: row.get(2)?,
                    data: row.get(3)?,
                    event_hash: row.get(4)?,
                })
            })?;
            rows.collect::<std::result::Result<Vec<_>, _>>()?
        } else {
            let mut stmt = conn.prepare(
                r#"
                SELECT event_id, event_type, timestamp, data, event_hash
                FROM events
                ORDER BY id
                "#,
            )?;
            let rows = stmt.query_map([], |row| {
                Ok(LedgerEvent {
                    event_id: row.get(0)?,
                    event_type: row.get(1)?,
                    timestamp: row.get(2)?,
                    data: row.get(3)?,
                    event_hash: row.get(4)?,
                })
            })?;
            rows.collect::<std::result::Result<Vec<_>, _>>()?
        };

        Ok(events)
    }

    /// Get the latest ledger root hash (last event hash in chain)
    pub async fn current_root_hash(&self) -> Result<Option<String>> {
        let conn = self.conn.lock().await;
        let hash: Option<String> = conn
            .query_row(
                "SELECT event_hash FROM events ORDER BY id DESC LIMIT 1",
                [],
                |row| row.get(0),
            )
            .ok();
        Ok(hash)
    }

    /// Get violations for a run
    pub async fn get_run_violations(&self, run_id: &str) -> Result<Vec<ViolationRecord>> {
        let conn = self.conn.lock().await;

        let mut stmt = conn.prepare(
            r#"
            SELECT v.event_id, v.guard_name, v.reason, v.severity, v.action_taken, v.created_at
            FROM violations v
            JOIN events e ON v.event_id = e.event_id
            WHERE e.run_id = ?1
            ORDER BY v.id
            "#,
        )?;

        let violations = stmt
            .query_map(params![run_id], |row| {
                Ok(ViolationRecord {
                    event_id: row.get(0)?,
                    guard_name: row.get(1)?,
                    reason: row.get(2)?,
                    severity: row.get(3)?,
                    action_taken: row.get(4)?,
                    created_at: row.get(5)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        Ok(violations)
    }

    /// Verify ledger integrity by checking hash chain
    pub async fn verify_integrity(&self, run_id: Option<&str>) -> Result<IntegrityResult> {
        let conn = self.conn.lock().await;

        let mut stmt = conn.prepare(
            "SELECT event_id, event_type, timestamp, data, prev_hash, event_hash FROM events WHERE run_id = ?1 OR ?1 IS NULL ORDER BY id"
        )?;
        
        let rows: Vec<(String, String, String, String, Option<String>, String)> = stmt
            .query_map(params![run_id], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?, row.get(5)?))
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut prev_computed: Option<String> = None;
        let mut valid = true;
        let mut broken_at = None;

        for (i, (event_id, event_type, timestamp, data, prev_hash, stored_hash)) in rows.iter().enumerate() {
            // Verify prev_hash matches
            if *prev_hash != prev_computed {
                valid = false;
                broken_at = Some(i);
                break;
            }

            // Recompute hash using SHA-256
            let hash_input = format!(
                "{}{}{}{}{}",
                event_id,
                event_type,
                timestamp,
                data,
                prev_hash.as_deref().unwrap_or("")
            );
            let computed_hash = {
                let mut hasher = Sha256::new();
                hasher.update(hash_input.as_bytes());
                format!("{:x}", hasher.finalize())
            };

            if computed_hash != *stored_hash {
                valid = false;
                broken_at = Some(i);
                break;
            }

            prev_computed = Some(stored_hash.clone());
        }

        Ok(IntegrityResult {
            valid,
            event_count: rows.len(),
            broken_at,
        })
    }
}

/// Ledger root for a completed run
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LedgerRoot {
    pub run_id: String,
    pub root_hash: String,
    pub event_count: usize,
    pub violation_count: usize,
}

/// Event record from ledger
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LedgerEvent {
    pub event_id: String,
    pub event_type: String,
    pub timestamp: String,
    pub data: String,
    pub event_hash: String,
}

/// Violation record from ledger
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ViolationRecord {
    pub event_id: String,
    pub guard_name: String,
    pub reason: String,
    pub severity: String,
    pub action_taken: String,
    pub created_at: String,
}

/// Result of integrity verification
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntegrityResult {
    pub valid: bool,
    pub event_count: usize,
    pub broken_at: Option<usize>,
}

impl std::fmt::Display for crate::guards::EventType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            crate::guards::EventType::FileRead => write!(f, "file_read"),
            crate::guards::EventType::FileWrite => write!(f, "file_write"),
            crate::guards::EventType::CommandExec => write!(f, "command_exec"),
            crate::guards::EventType::NetworkEgress => write!(f, "network_egress"),
            crate::guards::EventType::ToolCall => write!(f, "tool_call"),
            crate::guards::EventType::SecretAccess => write!(f, "secret_access"),
            crate::guards::EventType::PatchApply => write!(f, "patch_apply"),
            crate::guards::EventType::Incident => write!(f, "incident"),
            crate::guards::EventType::TripwireAccess => write!(f, "tripwire_access"),
            crate::guards::EventType::SatelliteReport => write!(f, "satellite_report"),
            crate::guards::EventType::SatelliteRestarted => write!(f, "satellite_restarted"),
            crate::guards::EventType::SatelliteQuarantined => write!(f, "satellite_quarantined"),
            crate::guards::EventType::SatelliteCrashReport => write!(f, "satellite_crash_report"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    use crate::guards::{EventData, FileEventData, EventType};

    fn make_test_event(event_id: &str, run_id: Option<&str>) -> ExecutionEvent {
        ExecutionEvent {
            event_id: event_id.to_string(),
            event_type: EventType::FileRead,
            timestamp: Utc::now(),
            run_id: run_id.map(String::from),
            data: EventData::File(FileEventData {
                path: "/test/file.txt".to_string(),
                content_hash: None,
            }),
        }
    }

    #[tokio::test]
    async fn test_record_and_retrieve_events() {
        let dir = tempdir().unwrap();
        let ledger = Ledger::open(dir.path().to_str().unwrap()).await.unwrap();

        let run_id = "test-run-001";
        ledger.start_run(run_id).await.unwrap();

        let event = make_test_event("event-001", Some(run_id));
        ledger.record_event(&event).await.unwrap();

        let events = ledger.get_run_events(run_id).await.unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].event_id, "event-001");
    }

    #[tokio::test]
    async fn test_hash_chaining() {
        let dir = tempdir().unwrap();
        let ledger = Ledger::open(dir.path().to_str().unwrap()).await.unwrap();

        let run_id = "test-run-002";
        ledger.start_run(run_id).await.unwrap();

        for i in 0..5 {
            let event = make_test_event(&format!("event-{}", i), Some(run_id));
            ledger.record_event(&event).await.unwrap();
        }

        let result = ledger.verify_integrity(Some(run_id)).await.unwrap();
        assert!(result.valid);
        assert_eq!(result.event_count, 5);
    }

    #[tokio::test]
    async fn test_complete_run() {
        let dir = tempdir().unwrap();
        let ledger = Ledger::open(dir.path().to_str().unwrap()).await.unwrap();

        let run_id = "test-run-003";
        ledger.start_run(run_id).await.unwrap();

        let event = make_test_event("event-001", Some(run_id));
        ledger.record_event(&event).await.unwrap();

        let root = ledger.complete_run(run_id, "completed").await.unwrap();
        assert_eq!(root.event_count, 1);
        assert!(!root.root_hash.is_empty());
    }
}
