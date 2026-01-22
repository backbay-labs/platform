//! Auditd Ingestion
//!
//! Reads Linux audit logs and converts them to ledger events.
//! Supports:
//! - Reading from audit log file (/var/log/audit/audit.log)
//! - Reading from audit socket (AF_NETLINK)
//! - Parsing SYSCALL, EXECVE, PATH, and SOCKADDR records
//!
//! Events are attributed to runs via cgroup mapping.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::sync::RwLock;
use tracing::{debug, error, info};

use crate::error::Result;
use crate::guards::{
    CommandEventData, EventData, EventType, ExecutionEvent, FileEventData, NetworkEventData,
};
use crate::ledger::Ledger;
use crate::telemetry::CgroupMapper;

/// Parsed audit record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditRecord {
    /// Audit event type (e.g., SYSCALL, EXECVE, PATH)
    pub record_type: String,
    /// Audit event ID (groups related records)
    pub audit_id: String,
    /// Timestamp from audit record
    pub timestamp: DateTime<Utc>,
    /// Process ID
    pub pid: Option<u32>,
    /// Parent process ID
    pub ppid: Option<u32>,
    /// User ID
    pub uid: Option<u32>,
    /// Executable path
    pub exe: Option<String>,
    /// Syscall number
    pub syscall: Option<u32>,
    /// Syscall name (derived)
    pub syscall_name: Option<String>,
    /// Exit code
    pub exit: Option<i32>,
    /// Success flag
    pub success: Option<bool>,
    /// Additional key-value pairs
    pub fields: HashMap<String, String>,
}

impl AuditRecord {
    /// Parse an audit log line
    pub fn parse(line: &str) -> Option<Self> {
        // Format: type=SYSCALL msg=audit(1234567890.123:456): pid=123 uid=0 ...
        
        // Extract type
        let type_start = line.find("type=")?;
        let type_end = line[type_start..].find(' ').map(|i| type_start + i)?;
        let record_type = line[type_start + 5..type_end].to_string();

        // Extract msg= with timestamp and audit ID
        let msg_start = line.find("msg=audit(")?;
        let msg_end = line[msg_start..].find(')')?;
        let msg_content = &line[msg_start + 10..msg_start + msg_end];
        
        // Parse timestamp:audit_id
        let (ts_str, audit_id) = msg_content.split_once(':')?;
        let timestamp_secs: f64 = ts_str.parse().ok()?;
        let timestamp = DateTime::from_timestamp(timestamp_secs as i64, 0)
            .unwrap_or_else(Utc::now);

        // Parse remaining key=value pairs
        let mut fields = HashMap::new();
        let rest = &line[msg_start + msg_end + 2..];
        
        for part in rest.split_whitespace() {
            if let Some((key, value)) = part.split_once('=') {
                // Remove quotes if present
                let value = value.trim_matches('"');
                fields.insert(key.to_string(), value.to_string());
            }
        }

        // Extract common fields
        let pid = fields.get("pid").and_then(|s| s.parse().ok());
        let ppid = fields.get("ppid").and_then(|s| s.parse().ok());
        let uid = fields.get("uid").and_then(|s| s.parse().ok());
        let exe = fields.get("exe").map(|s| s.to_string());
        let syscall = fields.get("syscall").and_then(|s| s.parse().ok());
        let exit = fields.get("exit").and_then(|s| s.parse().ok());
        let success = fields.get("success").map(|s| s == "yes");

        // Map syscall number to name (common ones)
        let syscall_name = syscall.and_then(|n| SYSCALL_NAMES.get(&n).map(|s| s.to_string()));

        Some(Self {
            record_type,
            audit_id: audit_id.to_string(),
            timestamp,
            pid,
            ppid,
            uid,
            exe,
            syscall,
            syscall_name,
            exit,
            success,
            fields,
        })
    }

    /// Check if this is a security-relevant event we should record
    pub fn is_relevant(&self) -> bool {
        match self.record_type.as_str() {
            "SYSCALL" => {
                // Focus on security-relevant syscalls
                self.syscall_name.as_ref().map_or(false, |name| {
                    matches!(name.as_str(), 
                        "execve" | "open" | "openat" | "connect" | "bind" | 
                        "socket" | "sendto" | "recvfrom" | "write" | "chmod" |
                        "chown" | "mount" | "umount" | "ptrace" | "mknod" |
                        "setuid" | "setgid" | "clone" | "fork" | "vfork"
                    )
                })
            }
            "EXECVE" | "PATH" | "SOCKADDR" => true,
            "USER_CMD" | "USER_ACCT" | "USER_AUTH" => true,
            _ => false,
        }
    }
}

/// Auditd log ingestor
pub struct AuditdIngestor {
    /// Path to audit log file
    log_path: PathBuf,
    /// Cgroup mapper for run attribution
    cgroup_mapper: Arc<CgroupMapper>,
    /// Ledger for recording events
    ledger: Arc<Ledger>,
    /// Running flag
    running: Arc<RwLock<bool>>,
    /// Filter: only ingest events for runs we're tracking
    tracked_runs: Arc<RwLock<HashMap<String, bool>>>,
}

impl AuditdIngestor {
    /// Create a new auditd ingestor
    pub fn new(
        log_path: PathBuf,
        cgroup_mapper: Arc<CgroupMapper>,
        ledger: Arc<Ledger>,
    ) -> Self {
        Self {
            log_path,
            cgroup_mapper,
            ledger,
            running: Arc::new(RwLock::new(false)),
            tracked_runs: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Create with default log path
    pub fn with_defaults(
        cgroup_mapper: Arc<CgroupMapper>,
        ledger: Arc<Ledger>,
    ) -> Self {
        Self::new(
            PathBuf::from("/var/log/audit/audit.log"),
            cgroup_mapper,
            ledger,
        )
    }

    /// Register a run_id for tracking
    pub async fn track_run(&self, run_id: &str) {
        let mut tracked = self.tracked_runs.write().await;
        tracked.insert(run_id.to_string(), true);
        debug!("Started tracking run {} for audit events", run_id);
    }

    /// Unregister a run_id from tracking
    pub async fn untrack_run(&self, run_id: &str) {
        let mut tracked = self.tracked_runs.write().await;
        tracked.remove(run_id);
        debug!("Stopped tracking run {} for audit events", run_id);
    }

    /// Start ingesting audit logs
    pub async fn start(&self) -> Result<()> {
        {
            let mut running = self.running.write().await;
            if *running {
                return Ok(());
            }
            *running = true;
        }

        info!("Starting auditd ingestor, reading from {:?}", self.log_path);

        // Open audit log file and tail it
        let file = tokio::fs::File::open(&self.log_path).await?;

        let mut reader = BufReader::new(file);
        
        // Seek to end for live tailing
        // (In production, might want to process historical events too)
        let _metadata = tokio::fs::metadata(&self.log_path).await?;
        // Note: Seeking to end is tricky with tokio; for now we process from current position

        let mut line = String::new();
        
        loop {
            // Check if we should stop
            {
                let running = self.running.read().await;
                if !*running {
                    break;
                }
            }

            line.clear();
            match reader.read_line(&mut line).await {
                Ok(0) => {
                    // EOF - wait for more data
                    tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
                    continue;
                }
                Ok(_) => {
                    // Process the line
                    if let Err(e) = self.process_line(&line).await {
                        debug!("Failed to process audit line: {}", e);
                    }
                }
                Err(e) => {
                    error!("Error reading audit log: {}", e);
                    tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
                }
            }
        }

        info!("Auditd ingestor stopped");
        Ok(())
    }

    /// Stop the ingestor
    pub async fn stop(&self) {
        let mut running = self.running.write().await;
        *running = false;
    }

    /// Process a single audit log line
    async fn process_line(&self, line: &str) -> Result<()> {
        // Parse the record
        let record = match AuditRecord::parse(line) {
            Some(r) => r,
            None => return Ok(()), // Skip unparseable lines
        };

        // Check if it's a relevant event
        if !record.is_relevant() {
            return Ok(());
        }

        // Get PID for cgroup lookup
        let pid = match record.pid {
            Some(p) => p,
            None => return Ok(()), // No PID, can't attribute
        };

        // Look up run_id from cgroup
        let run_id = match self.cgroup_mapper.get_run_id(pid).await {
            Some(r) => r,
            None => return Ok(()), // Not a tracked process
        };

        // Check if we're tracking this run
        {
            let tracked = self.tracked_runs.read().await;
            if !tracked.contains_key(&run_id) {
                return Ok(());
            }
        }

        // Convert to ExecutionEvent
        let event = self.record_to_event(&record, &run_id)?;

        // Record to ledger
        self.ledger.record_event(&event).await?;
        
        debug!(
            "Recorded audit event: type={} pid={} run={} syscall={:?}",
            record.record_type, pid, run_id, record.syscall_name
        );

        Ok(())
    }

    /// Convert an audit record to an ExecutionEvent
    fn record_to_event(&self, record: &AuditRecord, run_id: &str) -> Result<ExecutionEvent> {
        // Determine event type and build appropriate data
        let (event_type, data) = match record.record_type.as_str() {
            "SYSCALL" => {
                match record.syscall_name.as_deref() {
                    Some("execve") | Some("execveat") => {
                        let cmd = record.exe.clone().unwrap_or_else(|| "<unknown>".to_string());
                        (
                            EventType::CommandExec,
                            EventData::Command(CommandEventData {
                                command: cmd,
                                args: vec![],
                                working_dir: None,
                                phase: None,
                                exit_code: None,
                                duration_ms: None,
                                violation: None,
                                pattern: None,
                            }),
                        )
                    }
                    Some("open") | Some("openat") => {
                        let path = record.fields.get("name")
                            .or(record.fields.get("path"))
                            .cloned()
                            .unwrap_or_else(|| "<unknown>".to_string());
                        (
                            EventType::FileRead,
                            EventData::File(FileEventData {
                                path,
                                content_hash: None,
                            }),
                        )
                    }
                    Some("write") => {
                        let path = record.fields.get("name")
                            .or(record.fields.get("path"))
                            .cloned()
                            .unwrap_or_else(|| "<unknown>".to_string());
                        (
                            EventType::FileWrite,
                            EventData::File(FileEventData {
                                path,
                                content_hash: None,
                            }),
                        )
                    }
	                    Some("connect") | Some("sendto") | Some("bind") => {
	                        // For network events, try to get address from saddr field
	                        let host = record.fields.get("saddr")
	                            .cloned()
	                            .unwrap_or_else(|| "unknown".to_string());
	                        (
	                            EventType::NetworkEgress,
	                            EventData::Network(NetworkEventData {
	                                host,
	                                port: 0,
	                                protocol: Some("tcp".to_string()),
	                                ..Default::default()
	                            }),
	                        )
	                    }
                    _ => {
                        // Default: treat as command
                        let cmd = record.exe.clone().unwrap_or_else(|| "<unknown>".to_string());
                        (
                            EventType::CommandExec,
                            EventData::Command(CommandEventData {
                                command: cmd,
                                args: vec![],
                                working_dir: None,
                                phase: None,
                                exit_code: None,
                                duration_ms: None,
                                violation: None,
                                pattern: None,
                            }),
                        )
                    }
                }
            }
            "EXECVE" => {
                let cmd = record.exe.clone().unwrap_or_else(|| "<unknown>".to_string());
                (
                    EventType::CommandExec,
                    EventData::Command(CommandEventData {
                        command: cmd,
                        args: vec![],
                        working_dir: None,
                        phase: None,
                        exit_code: None,
                        duration_ms: None,
                        violation: None,
                        pattern: None,
                    }),
                )
            }
            "PATH" => {
                let path = record.fields.get("name")
                    .cloned()
                    .unwrap_or_else(|| "<unknown>".to_string());
                (
                    EventType::FileRead,
                    EventData::File(FileEventData {
                        path,
                        content_hash: None,
                    }),
                )
            }
	            "SOCKADDR" => {
	                let host = record.fields.get("saddr")
	                    .cloned()
	                    .unwrap_or_else(|| "unknown".to_string());
	                (
	                    EventType::NetworkEgress,
	                    EventData::Network(NetworkEventData {
	                        host,
	                        port: 0,
	                        protocol: None,
	                        ..Default::default()
	                    }),
	                )
	            }
            _ => {
                // Default case
                let cmd = record.exe.clone().unwrap_or_else(|| "<unknown>".to_string());
                (
                    EventType::CommandExec,
                    EventData::Command(CommandEventData {
                        command: cmd,
                        args: vec![],
                        working_dir: None,
                        phase: None,
                        exit_code: None,
                        duration_ms: None,
                        violation: None,
                        pattern: None,
                    }),
                )
            }
        };

        Ok(ExecutionEvent {
            event_id: format!("audit-{}", record.audit_id),
            event_type,
            timestamp: record.timestamp,
            run_id: Some(run_id.to_string()),
            data,
        })
    }
}

/// Common syscall name mappings (x86_64)
static SYSCALL_NAMES: phf::Map<u32, &'static str> = phf::phf_map! {
    0u32 => "read",
    1u32 => "write",
    2u32 => "open",
    3u32 => "close",
    9u32 => "mmap",
    41u32 => "socket",
    42u32 => "connect",
    44u32 => "sendto",
    45u32 => "recvfrom",
    49u32 => "bind",
    56u32 => "clone",
    57u32 => "fork",
    58u32 => "vfork",
    59u32 => "execve",
    60u32 => "exit",
    62u32 => "kill",
    90u32 => "chmod",
    92u32 => "chown",
    101u32 => "ptrace",
    165u32 => "mount",
    166u32 => "umount",
    257u32 => "openat",
    322u32 => "execveat",
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_syscall_record() {
        let line = r#"type=SYSCALL msg=audit(1234567890.123:456): arch=c000003e syscall=59 success=yes exit=0 pid=1234 ppid=1000 uid=1000 exe="/bin/ls""#;
        
        let record = AuditRecord::parse(line).unwrap();
        assert_eq!(record.record_type, "SYSCALL");
        assert_eq!(record.audit_id, "456");
        assert_eq!(record.pid, Some(1234));
        assert_eq!(record.ppid, Some(1000));
        assert_eq!(record.uid, Some(1000));
        assert_eq!(record.exe.as_deref(), Some("/bin/ls"));
        assert_eq!(record.syscall, Some(59));
        assert_eq!(record.syscall_name.as_deref(), Some("execve"));
        assert_eq!(record.success, Some(true));
    }

    #[test]
    fn test_relevant_syscalls() {
        let mut record = AuditRecord {
            record_type: "SYSCALL".to_string(),
            audit_id: "1".to_string(),
            timestamp: Utc::now(),
            pid: Some(1),
            ppid: None,
            uid: None,
            exe: None,
            syscall: Some(59),
            syscall_name: Some("execve".to_string()),
            exit: None,
            success: None,
            fields: HashMap::new(),
        };
        
        assert!(record.is_relevant());
        
        record.syscall_name = Some("read".to_string());
        assert!(!record.is_relevant());
        
        record.syscall_name = Some("connect".to_string());
        assert!(record.is_relevant());
    }
}
