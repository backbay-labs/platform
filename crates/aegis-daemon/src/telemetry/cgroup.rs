//! Cgroup Mapper
//!
//! Maps process IDs to run IDs via cgroup/scope names.
//! This enables attributing kernel events (auditd, eBPF) to specific Cyntra runs.
//!
//! The mapping works as follows:
//! 1. Each run executes within a systemd scope named `aegis-run-{run_id}.scope`
//! 2. The scope creates a cgroup at `/sys/fs/cgroup/system.slice/aegis-run-{run_id}.scope`
//! 3. When we see a PID in audit logs, we look up its cgroup
//! 4. Extract run_id from the scope name

use std::collections::HashMap;
use std::sync::Arc;

use tokio::sync::RwLock;
use tracing::debug;

/// Cache entry for PID → run_id mapping
#[derive(Debug, Clone)]
struct PidCacheEntry {
    run_id: Option<String>,
    cached_at: std::time::Instant,
}

/// Maps PIDs to run IDs via cgroup inspection
pub struct CgroupMapper {
    /// Cache of PID → run_id mappings
    cache: Arc<RwLock<HashMap<u32, PidCacheEntry>>>,
    /// Cache TTL in seconds
    cache_ttl_secs: u64,
    /// Cgroup v2 unified hierarchy
    cgroup_root: String,
}

impl CgroupMapper {
    /// Create a new cgroup mapper
    pub fn new() -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
            cache_ttl_secs: 60, // Cache for 1 minute
            cgroup_root: "/sys/fs/cgroup".to_string(),
        }
    }

    /// Create with custom cgroup root (for testing)
    pub fn with_root(cgroup_root: String) -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
            cache_ttl_secs: 60,
            cgroup_root,
        }
    }

    /// Get the run_id for a given PID
    pub async fn get_run_id(&self, pid: u32) -> Option<String> {
        // Check cache first
        {
            let cache = self.cache.read().await;
            if let Some(entry) = cache.get(&pid) {
                if entry.cached_at.elapsed().as_secs() < self.cache_ttl_secs {
                    return entry.run_id.clone();
                }
            }
        }

        // Cache miss - look up from cgroup
        let run_id = self.lookup_run_id(pid).await;

        // Update cache
        {
            let mut cache = self.cache.write().await;
            cache.insert(pid, PidCacheEntry {
                run_id: run_id.clone(),
                cached_at: std::time::Instant::now(),
            });
        }

        run_id
    }

    /// Look up run_id from cgroup for a PID
    async fn lookup_run_id(&self, pid: u32) -> Option<String> {
        // Read /proc/{pid}/cgroup
        let cgroup_path = format!("/proc/{}/cgroup", pid);
        let content = match tokio::fs::read_to_string(&cgroup_path).await {
            Ok(c) => c,
            Err(e) => {
                debug!("Failed to read cgroup for PID {}: {}", pid, e);
                return None;
            }
        };

        // Parse cgroup entries
        // Format: hierarchy-ID:controller-list:cgroup-path
        // For cgroup v2 unified: 0::/system.slice/aegis-run-xxx.scope
        for line in content.lines() {
            let parts: Vec<&str> = line.split(':').collect();
            if parts.len() >= 3 {
                let cgroup_path = parts[2];
                
                // Look for aegis-run-*.scope
                if let Some(run_id) = self.extract_run_id(cgroup_path) {
                    debug!("Mapped PID {} to run_id {} via cgroup {}", pid, run_id, cgroup_path);
                    return Some(run_id);
                }
            }
        }

        None
    }

    /// Extract run_id from cgroup path
    fn extract_run_id(&self, cgroup_path: &str) -> Option<String> {
        // Pattern: /system.slice/aegis-run-{run_id}.scope
        // or: aegis-run-{run_id}.scope
        
        const PREFIX: &str = "aegis-run-";
        const SUFFIX: &str = ".scope";

        // Find the scope component
        for component in cgroup_path.split('/') {
            if component.starts_with(PREFIX) && component.ends_with(SUFFIX) {
                let run_id = &component[PREFIX.len()..component.len() - SUFFIX.len()];
                if !run_id.is_empty() {
                    return Some(run_id.to_string());
                }
            }
        }

        None
    }

    /// Invalidate cache entry for a PID
    pub async fn invalidate(&self, pid: u32) {
        let mut cache = self.cache.write().await;
        cache.remove(&pid);
    }

    /// Clear entire cache
    pub async fn clear_cache(&self) {
        let mut cache = self.cache.write().await;
        cache.clear();
    }

    /// Get PIDs in a scope (by listing cgroup.procs)
    pub async fn get_scope_pids(&self, run_id: &str) -> Vec<u32> {
        let scope_path = format!(
            "{}/system.slice/aegis-run-{}.scope/cgroup.procs",
            self.cgroup_root, run_id
        );

        let content = match tokio::fs::read_to_string(&scope_path).await {
            Ok(c) => c,
            Err(e) => {
                debug!("Failed to read cgroup.procs for run {}: {}", run_id, e);
                return vec![];
            }
        };

        content
            .lines()
            .filter_map(|line| line.trim().parse::<u32>().ok())
            .collect()
    }
}

impl Default for CgroupMapper {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_run_id() {
        let mapper = CgroupMapper::new();
        
        // Standard path
        assert_eq!(
            mapper.extract_run_id("/system.slice/aegis-run-abc123.scope"),
            Some("abc123".to_string())
        );
        
        // Just the scope
        assert_eq!(
            mapper.extract_run_id("aegis-run-test-run-001.scope"),
            Some("test-run-001".to_string())
        );
        
        // Nested
        assert_eq!(
            mapper.extract_run_id("/user.slice/user-1000.slice/aegis-run-xyz.scope"),
            Some("xyz".to_string())
        );
        
        // No match
        assert_eq!(
            mapper.extract_run_id("/system.slice/other-service.scope"),
            None
        );
    }
}
