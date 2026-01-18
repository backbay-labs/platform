//! Workspace Management
//!
//! Handles file synchronization between the host filesystem and sandboxed environments.
//! Provides isolated workspaces with controlled input/output.
//!
//! # Architecture
//!
//! ```text
//! ┌─────────────────────────────────────────────────┐
//! │  Host Filesystem                                 │
//! │  └── /project                                    │
//! │      ├── src/                                    │
//! │      └── Cargo.toml                              │
//! └─────────────────┬───────────────────────────────┘
//!                   │ sync_in()
//!                   ▼
//! ┌─────────────────────────────────────────────────┐
//! │  Sandbox Workspace                               │
//! │  └── /workspace (read-only input)                │
//! │      ├── src/                                    │
//! │      └── Cargo.toml                              │
//! │  └── /output (write-allowed)                     │
//! │      └── (agent outputs)                         │
//! └─────────────────┬───────────────────────────────┘
//!                   │ sync_out()
//!                   ▼
//! ┌─────────────────────────────────────────────────┐
//! │  Host Filesystem (patched)                       │
//! └─────────────────────────────────────────────────┘
//! ```

use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde::{Deserialize, Serialize};
use tracing::{debug, info, warn};

use crate::config::Policy;
use crate::error::{Result, ShellError};

/// Check if a path should be excluded based on patterns (standalone function for borrow checker)
fn should_exclude_path(path: &Path, patterns: &[String]) -> bool {
    let path_str = path.to_string_lossy();

    for pattern in patterns {
        // Simple glob matching
        if pattern.ends_with("/**") {
            let prefix = &pattern[..pattern.len() - 3];
            if path_str.contains(prefix) {
                return true;
            }
        } else if pattern.starts_with("*.") {
            let ext = &pattern[2..];
            if path.extension().map_or(false, |e| e == ext) {
                return true;
            }
        } else if path_str.contains(pattern) {
            return true;
        }
    }

    false
}

/// Workspace configuration
#[derive(Debug, Clone)]
pub struct WorkspaceConfig {
    /// Source directory on host
    pub source_dir: PathBuf,
    /// Sandbox workspace root
    pub sandbox_root: PathBuf,
    /// Patterns to include (glob)
    pub include_patterns: Vec<String>,
    /// Patterns to exclude (glob)
    pub exclude_patterns: Vec<String>,
    /// Maximum total size in bytes
    pub max_size_bytes: u64,
    /// Policy for file access
    pub policy: Policy,
}

impl Default for WorkspaceConfig {
    fn default() -> Self {
        Self {
            source_dir: std::env::current_dir().unwrap_or_default(),
            sandbox_root: std::env::temp_dir().join("aegis-workspace"),
            include_patterns: vec!["**/*".to_string()],
            exclude_patterns: vec![
                ".git/**".to_string(),
                "node_modules/**".to_string(),
                "target/**".to_string(),
                "__pycache__/**".to_string(),
                "*.pyc".to_string(),
                ".env".to_string(),
                "*.key".to_string(),
                "*.pem".to_string(),
            ],
            max_size_bytes: 100 * 1024 * 1024, // 100MB
            policy: Policy::default(),
        }
    }
}

/// Represents a synchronized workspace
pub struct Workspace {
    /// Configuration
    config: WorkspaceConfig,
    /// Run ID for this workspace
    run_id: String,
    /// Input directory (read-only for agent)
    input_dir: PathBuf,
    /// Output directory (writable by agent)
    output_dir: PathBuf,
    /// Files synced in
    synced_files: Vec<SyncedFile>,
    /// Whether workspace is initialized
    initialized: bool,
}

/// A file that was synced into the workspace
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncedFile {
    /// Relative path from workspace root
    pub relative_path: PathBuf,
    /// Original path on host
    pub source_path: PathBuf,
    /// File size in bytes
    pub size_bytes: u64,
    /// File hash (SHA-256)
    pub hash: String,
    /// Last modified time
    pub modified: SystemTime,
}

/// Result of syncing out from workspace
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncResult {
    /// Files created
    pub created: Vec<PathBuf>,
    /// Files modified
    pub modified: Vec<PathBuf>,
    /// Files deleted
    pub deleted: Vec<PathBuf>,
    /// Files rejected by policy
    pub rejected: Vec<RejectedFile>,
}

/// A file that was rejected during sync
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RejectedFile {
    /// Path of the rejected file
    pub path: PathBuf,
    /// Reason for rejection
    pub reason: String,
}

impl Workspace {
    /// Create a new workspace
    pub fn new(run_id: &str, config: WorkspaceConfig) -> Result<Self> {
        let workspace_dir = config.sandbox_root.join(run_id);
        let input_dir = workspace_dir.join("input");
        let output_dir = workspace_dir.join("output");

        Ok(Self {
            config,
            run_id: run_id.to_string(),
            input_dir,
            output_dir,
            synced_files: Vec::new(),
            initialized: false,
        })
    }

    /// Initialize the workspace (create directories)
    pub fn initialize(&mut self) -> Result<()> {
        if self.initialized {
            return Ok(());
        }

        info!("Initializing workspace for run: {}", self.run_id);

        // Create workspace directories
        std::fs::create_dir_all(&self.input_dir)?;
        std::fs::create_dir_all(&self.output_dir)?;

        self.initialized = true;
        debug!("Workspace initialized at {:?}", self.input_dir.parent());

        Ok(())
    }

    /// Sync files from host into the sandbox workspace
    pub fn sync_in(&mut self) -> Result<usize> {
        self.initialize()?;

        info!("Syncing files from {:?} into workspace", self.config.source_dir);

        let mut total_size = 0u64;
        let mut synced_count = 0usize;
        let mut new_synced_files = Vec::new();

        // Collect exclude patterns for the closure
        let exclude_patterns = self.config.exclude_patterns.clone();
        let source_dir = self.config.source_dir.clone();
        let max_size = self.config.max_size_bytes;
        let input_dir = self.input_dir.clone();

        // Walk the source directory
        for entry in walkdir::WalkDir::new(&source_dir)
            .follow_links(false)
            .into_iter()
            .filter_entry(|e| !should_exclude_path(e.path(), &exclude_patterns))
        {
            let entry = match entry {
                Ok(e) => e,
                Err(e) => {
                    warn!("Error walking directory: {}", e);
                    continue;
                }
            };

            // Skip directories themselves
            if entry.file_type().is_dir() {
                continue;
            }

            let source_path = entry.path();
            let relative_path = source_path
                .strip_prefix(&source_dir)
                .map_err(|e| ShellError::Internal(e.to_string()))?;

            // Check file size
            let metadata = entry.metadata()
                .map_err(|e| ShellError::Internal(e.to_string()))?;
            let file_size = metadata.len();

            if total_size + file_size > max_size {
                warn!(
                    "Workspace size limit reached ({} bytes), skipping remaining files",
                    max_size
                );
                break;
            }

            // Check if file is allowed by policy
            if !self.is_path_allowed(source_path) {
                debug!("Skipping forbidden path: {:?}", source_path);
                continue;
            }

            // Copy file to input directory
            let dest_path = input_dir.join(relative_path);
            if let Some(parent) = dest_path.parent() {
                std::fs::create_dir_all(parent)?;
            }

            std::fs::copy(source_path, &dest_path)?;

            // Compute hash
            let hash = self.hash_file(&dest_path)?;

            new_synced_files.push(SyncedFile {
                relative_path: relative_path.to_path_buf(),
                source_path: source_path.to_path_buf(),
                size_bytes: file_size,
                hash,
                modified: metadata.modified().unwrap_or(SystemTime::UNIX_EPOCH),
            });

            total_size += file_size;
            synced_count += 1;
        }

        // Move synced files into self
        self.synced_files = new_synced_files;

        info!(
            "Synced {} files ({} bytes) into workspace",
            synced_count, total_size
        );

        Ok(synced_count)
    }

    /// Sync files from sandbox output back to host
    pub fn sync_out(&self) -> Result<SyncResult> {
        info!("Syncing files from workspace output to host");

        let mut result = SyncResult {
            created: Vec::new(),
            modified: Vec::new(),
            deleted: Vec::new(),
            rejected: Vec::new(),
        };

        // Walk the output directory
        for entry in walkdir::WalkDir::new(&self.output_dir)
            .follow_links(false)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            if entry.file_type().is_dir() {
                continue;
            }

            let output_path = entry.path();
            let relative_path = output_path
                .strip_prefix(&self.output_dir)
                .map_err(|e| ShellError::Internal(e.to_string()))?;

            let host_path = self.config.source_dir.join(relative_path);

            // Check if path is allowed by policy
            if !self.is_write_allowed(&host_path) {
                result.rejected.push(RejectedFile {
                    path: relative_path.to_path_buf(),
                    reason: "Path not in allowed write roots".to_string(),
                });
                continue;
            }

            // Check for forbidden paths
            if self.is_forbidden_path(&host_path) {
                result.rejected.push(RejectedFile {
                    path: relative_path.to_path_buf(),
                    reason: "Path matches forbidden pattern".to_string(),
                });
                continue;
            }

            // Ensure parent directory exists
            if let Some(parent) = host_path.parent() {
                std::fs::create_dir_all(parent)?;
            }

            // Check if file is new or modified
            if host_path.exists() {
                result.modified.push(relative_path.to_path_buf());
            } else {
                result.created.push(relative_path.to_path_buf());
            }

            // Copy file to host
            std::fs::copy(output_path, &host_path)?;
        }

        info!(
            "Synced out: {} created, {} modified, {} rejected",
            result.created.len(),
            result.modified.len(),
            result.rejected.len()
        );

        Ok(result)
    }

    /// Get the input directory path (for agent to read from)
    pub fn input_dir(&self) -> &Path {
        &self.input_dir
    }

    /// Get the output directory path (for agent to write to)
    pub fn output_dir(&self) -> &Path {
        &self.output_dir
    }

    /// Get the list of synced files
    pub fn synced_files(&self) -> &[SyncedFile] {
        &self.synced_files
    }

    /// Clean up the workspace
    pub fn cleanup(&self) -> Result<()> {
        if let Some(parent) = self.input_dir.parent() {
            debug!("Cleaning up workspace at {:?}", parent);
            if parent.exists() {
                std::fs::remove_dir_all(parent)?;
            }
        }
        Ok(())
    }

    /// Check if a path is allowed by policy
    fn is_path_allowed(&self, path: &Path) -> bool {
        let path_str = path.to_string_lossy();

        // Check forbidden paths
        for forbidden in &self.config.policy.filesystem.forbidden_paths {
            let expanded = if forbidden.starts_with("~/") {
                if let Some(home) = dirs::home_dir() {
                    home.join(&forbidden[2..]).to_string_lossy().to_string()
                } else {
                    forbidden.clone()
                }
            } else {
                forbidden.clone()
            };

            if path_str.contains(&expanded) || path_str.ends_with(&expanded) {
                return false;
            }
        }

        true
    }

    /// Check if writing to a path is allowed
    fn is_write_allowed(&self, path: &Path) -> bool {
        let path_str = path.to_string_lossy();

        for allowed in &self.config.policy.filesystem.allowed_roots {
            let expanded = if allowed.starts_with("~/") {
                if let Some(home) = dirs::home_dir() {
                    home.join(&allowed[2..]).to_string_lossy().to_string()
                } else {
                    allowed.clone()
                }
            } else {
                allowed.clone()
            };

            if path_str.starts_with(&expanded) {
                return true;
            }
        }

        // Also allow writes within the source directory
        if path.starts_with(&self.config.source_dir) {
            return true;
        }

        false
    }

    /// Check if a path is forbidden
    fn is_forbidden_path(&self, path: &Path) -> bool {
        !self.is_path_allowed(path)
    }

    /// Hash a file using SHA-256
    fn hash_file(&self, path: &Path) -> Result<String> {
        use sha2::{Sha256, Digest};

        let data = std::fs::read(path)?;
        let hash = Sha256::digest(&data);
        Ok(hex::encode(hash))
    }
}

impl Drop for Workspace {
    fn drop(&mut self) {
        // Optionally clean up on drop
        // For now, we leave the workspace for debugging
        // self.cleanup().ok();
    }
}

/// Create a helper function to get dirs::home_dir equivalent
mod dirs {
    use std::path::PathBuf;

    pub fn home_dir() -> Option<PathBuf> {
        std::env::var("HOME").ok().map(PathBuf::from)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_workspace_creation() {
        let temp = TempDir::new().unwrap();
        let config = WorkspaceConfig {
            source_dir: temp.path().to_path_buf(),
            sandbox_root: temp.path().join("sandbox"),
            ..Default::default()
        };

        let mut workspace = Workspace::new("test-run", config).unwrap();
        workspace.initialize().unwrap();

        assert!(workspace.input_dir().exists());
        assert!(workspace.output_dir().exists());
    }

    #[test]
    fn test_sync_in() {
        let temp = TempDir::new().unwrap();
        let source = temp.path().join("source");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join("test.txt"), "hello").unwrap();

        let config = WorkspaceConfig {
            source_dir: source,
            sandbox_root: temp.path().join("sandbox"),
            ..Default::default()
        };

        let mut workspace = Workspace::new("test-run", config).unwrap();
        let count = workspace.sync_in().unwrap();

        assert_eq!(count, 1);
        assert!(workspace.input_dir().join("test.txt").exists());
    }

    #[test]
    fn test_exclude_patterns() {
        let patterns = vec![
            ".git/**".to_string(),
            "node_modules/**".to_string(),
        ];

        assert!(should_exclude_path(Path::new("/project/.git/config"), &patterns));
        assert!(should_exclude_path(Path::new("/project/node_modules/foo"), &patterns));
        assert!(!should_exclude_path(Path::new("/project/src/main.rs"), &patterns));
    }
}
