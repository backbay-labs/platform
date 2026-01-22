//! Run Store
//!
//! Manages the lifecycle of active runs with their policies.

use std::collections::HashMap;
use std::net::IpAddr;
use std::path::PathBuf;

use chrono::Utc;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use crate::error::{AegisError, Result};
use crate::run_policy::{
    CompiledPolicy, ExecutionHandle, ExecutionMode, PolicyCompiler,
    RunPolicy, RunState, RunStatus, SecurityPolicy,
};

/// Store for managing active runs
pub struct RunStore {
    /// Active runs by run_id
    runs: RwLock<HashMap<String, RunState>>,
    /// Policy compiler
    compiler: PolicyCompiler,
    /// Last-known-good policy (global default)
    lkg_policy: RwLock<Option<CompiledPolicy>>,
    /// Base directory for run data
    base_dir: PathBuf,
    /// Daemon socket path for local exec helpers
    daemon_socket_path: String,
}

impl RunStore {
    /// Create a new run store
    pub fn new(base_dir: PathBuf, proxy_ip: IpAddr, daemon_socket_path: String) -> Self {
        Self {
            runs: RwLock::new(HashMap::new()),
            compiler: PolicyCompiler::new(base_dir.clone(), proxy_ip),
            lkg_policy: RwLock::new(None),
            base_dir,
            daemon_socket_path,
        }
    }

    /// Create a new run with optional policy
    pub async fn create_run(
        &self,
        run_id: String,
        policy: Option<SecurityPolicy>,
        mode: ExecutionMode,
        workdir: Option<PathBuf>,
    ) -> Result<ExecutionHandle> {
        // Check if run already exists
        {
            let runs = self.runs.read().await;
            if runs.contains_key(&run_id) {
                return Err(AegisError::InvalidRunState(format!(
                    "Run {} already exists", run_id
                )));
            }
        }

        info!("Creating run: {}", run_id);

        // Create run state
        let mut state = RunState::new(run_id.clone(), mode);
        state.workdir = workdir;

        // Generate scope name for systemd
        state.scope_name = Some(format!("aegis-run-{}.scope", &run_id));
        if mode == ExecutionMode::MicroVm {
            state.microvm_id = Some(run_id.clone());
        }

        // Compile policy if provided
        if let Some(policy) = policy {
            let run_policy = self.compile_and_set_policy(&run_id, policy).await?;
            state.policy = Some(run_policy);
            state.status = RunStatus::Ready;
        }

        // Create execution handle
        let handle = self.create_execution_handle(&state);

        // Store run state
        {
            let mut runs = self.runs.write().await;
            runs.insert(run_id.clone(), state);
        }

        Ok(handle)
    }

    /// Set or update policy for a run
    pub async fn set_run_policy(
        &self,
        run_id: &str,
        policy: SecurityPolicy,
    ) -> Result<CompiledPolicy> {
        let run_policy = self.compile_and_set_policy(run_id, policy).await?;
        
        let compiled = run_policy.policy_active.clone()
            .ok_or_else(|| AegisError::Policy("Policy compilation failed".to_string()))?;

        // Update run state
        {
            let mut runs = self.runs.write().await;
            let state = runs.get_mut(run_id)
                .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;
            
            state.policy = Some(run_policy);
            if state.status == RunStatus::Created {
                state.status = RunStatus::Ready;
            }
        }

        Ok(compiled)
    }

    /// Roll back a run to the last-known-good policy
    pub async fn rollback_to_lkg(&self, run_id: &str) -> Result<CompiledPolicy> {
        let lkg = self
            .lkg_policy
            .read()
            .await
            .clone()
            .ok_or_else(|| AegisError::Policy("No LKG policy available".to_string()))?;

        let mut runs = self.runs.write().await;
        let state = runs
            .get_mut(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;

        let run_policy = state
            .policy
            .get_or_insert_with(|| RunPolicy::new(SecurityPolicy::default()));
        run_policy.policy_compiled = Some(lkg.clone());
        run_policy.policy_active = Some(lkg.clone());
        run_policy.updated_at = Utc::now();

        info!("Rolled back run {} to LKG policy", run_id);
        Ok(lkg)
    }

    /// Compile and set policy, implementing LKG behavior
    async fn compile_and_set_policy(
        &self,
        run_id: &str,
        policy: SecurityPolicy,
    ) -> Result<RunPolicy> {
        let mut run_policy = RunPolicy::new(policy.clone());

        // Attempt compilation
        match self.compiler.compile(run_id, &policy) {
            Ok(compiled) => {
                debug!("Policy compiled successfully for run {}", run_id);
                run_policy.policy_compiled = Some(compiled.clone());
                run_policy.policy_active = Some(compiled.clone());

                // Update LKG on success
                *self.lkg_policy.write().await = Some(compiled);
            }
            Err(e) => {
                warn!("Policy compilation failed for run {}: {}", run_id, e);
                
                // Try to use LKG
                let lkg = self.lkg_policy.read().await;
                if let Some(lkg_policy) = lkg.as_ref() {
                    warn!("Falling back to last-known-good policy for run {}", run_id);
                    run_policy.policy_active = Some(lkg_policy.clone());
                } else {
                    return Err(e);
                }
            }
        }

        Ok(run_policy)
    }

    /// Get policy for a run
    pub async fn get_run_policy(&self, run_id: &str) -> Result<Option<RunPolicy>> {
        let runs = self.runs.read().await;
        let state = runs.get(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;
        Ok(state.policy.clone())
    }

    /// Start a run (mark as running)
    pub async fn start_run(&self, run_id: &str) -> Result<()> {
        let mut runs = self.runs.write().await;
        let state = runs.get_mut(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;

        match state.status {
            RunStatus::Created | RunStatus::Ready => {
                state.status = RunStatus::Running;
                state.started_at = Some(Utc::now());
                info!("Run {} started", run_id);
                Ok(())
            }
            _ => Err(AegisError::InvalidRunState(format!(
                "Cannot start run {} in state {:?}",
                run_id, state.status
            ))),
        }
    }

    /// Complete a run
    pub async fn complete_run(
        &self,
        run_id: &str,
        success: bool,
    ) -> Result<()> {
        let mut runs = self.runs.write().await;
        let state = runs.get_mut(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;

        state.status = if success { RunStatus::Completed } else { RunStatus::Failed };
        state.completed_at = Some(Utc::now());
        info!("Run {} completed (success={})", run_id, success);

        Ok(())
    }

    /// Cancel a run
    pub async fn cancel_run(&self, run_id: &str) -> Result<()> {
        let mut runs = self.runs.write().await;
        let state = runs.get_mut(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;

        match state.status {
            RunStatus::Completed | RunStatus::Failed | RunStatus::Cancelled => {
                return Err(AegisError::InvalidRunState(format!(
                    "Cannot cancel run {} in state {:?}",
                    run_id, state.status
                )));
            }
            _ => {
                state.status = RunStatus::Cancelled;
                state.completed_at = Some(Utc::now());
                info!("Run {} cancelled", run_id);
                Ok(())
            }
        }
    }

    /// Isolate a run (drop network)
    pub async fn isolate_run(&self, run_id: &str) -> Result<()> {
        let mut runs = self.runs.write().await;
        let state = runs.get_mut(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;

        if state.status != RunStatus::Running {
            return Err(AegisError::InvalidRunState(format!(
                "Cannot isolate run {} in state {:?}",
                run_id, state.status
            )));
        }

        state.status = RunStatus::Isolated;
        info!("Run {} isolated", run_id);

        // TODO: Actually apply network isolation via nftables/cgroup

        Ok(())
    }

    /// Get run state
    pub async fn get_run(&self, run_id: &str) -> Option<RunState> {
        let runs = self.runs.read().await;
        runs.get(run_id).cloned()
    }

    /// Compute an execution handle for an existing run using its latest stored state/policy.
    pub async fn execution_handle(&self, run_id: &str) -> Result<ExecutionHandle> {
        let runs = self.runs.read().await;
        let state = runs
            .get(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))?;
        Ok(self.create_execution_handle(state))
    }

    /// List all active runs
    pub async fn list_runs(&self) -> Vec<RunState> {
        let runs = self.runs.read().await;
        runs.values().cloned().collect()
    }

    /// Close a run (remove from active tracking)
    pub async fn close_run(&self, run_id: &str) -> Result<RunState> {
        let mut runs = self.runs.write().await;
        runs.remove(run_id)
            .ok_or_else(|| AegisError::RunNotFound(run_id.to_string()))
    }

    /// Create execution handle from run state
    fn create_execution_handle(&self, state: &RunState) -> ExecutionHandle {
        let mut env = HashMap::new();
        env.insert("CYNTRA_RUN_ID".to_string(), state.run_id.clone());
        env.insert("AEGIS_SOCKET".to_string(), self.daemon_socket_path.clone());
        
        if let Some(workdir) = &state.workdir {
            env.insert("CYNTRA_RUN_DIR".to_string(), workdir.to_string_lossy().to_string());
        }

        let exec_prefix = match state.mode {
            ExecutionMode::Local => {
                if let Some(scope_name) = &state.scope_name {
                    // Generate systemd-run command with sandboxing
                    let mut args: Vec<String> = vec![
                        "systemd-run".to_string(),
                        "--scope".to_string(),
                        format!("--unit={}", scope_name),
                    ];

                    // Ensure the command runs in the requested workdir even when the
                    // caller executes via a launcher (ssh/wsl2/k8s) and cannot rely on
                    // the host-side `cwd` setting.
                    if let Some(workdir) = &state.workdir {
                        args.push(format!("--working-directory={}", workdir.to_string_lossy()));
                    }

                    // Add policy-specific overrides
                    if let Some(policy) = &state.policy {
                        if let Some(compiled) = &policy.policy_active {
                            // Attach AppArmor profile if available
                            if let Some(apparmor) = &compiled.apparmor_profile {
                                if apparmor.enforce {
                                    args.push(format!("--property=AppArmorProfile={}", apparmor.name));
                                }
                            }

                            // Base sandboxing
                            args.push(format!(
                                "--property=NoNewPrivileges={}",
                                if compiled.systemd_overrides.no_new_privileges { "yes" } else { "no" }
                            ));
                            args.push(format!(
                                "--property=PrivateTmp={}",
                                if compiled.systemd_overrides.private_tmp { "yes" } else { "no" }
                            ));
                            args.push(format!(
                                "--property=ProtectSystem={}",
                                compiled.systemd_overrides.protect_system
                            ));
                            args.push(format!(
                                "--property=ProtectHome={}",
                                if compiled.systemd_overrides.protect_home { "yes" } else { "no" }
                            ));

                            if !compiled.systemd_overrides.syscall_filter.is_empty() {
                                args.push(format!(
                                    "--property=SystemCallFilter={}",
                                    compiled.systemd_overrides.syscall_filter.join(" ")
                                ));
                            }
                            if !compiled.systemd_overrides.address_families.is_empty() {
                                args.push(format!(
                                    "--property=RestrictAddressFamilies={}",
                                    compiled.systemd_overrides.address_families.join(" ")
                                ));
                            }
                            for path in &compiled.systemd_overrides.read_only_paths {
                                args.push(format!("--property=ReadOnlyPaths={}", path));
                            }

                            // Add inaccessible paths
                            for path in &compiled.systemd_overrides.inaccessible_paths {
                                args.push(format!("--property=InaccessiblePaths={}", path));
                            }
                            // Add read-write paths
                            for path in &compiled.systemd_overrides.read_write_paths {
                                args.push(format!("--property=ReadWritePaths={}", path));
                            }
                            // Add IP restrictions
                            for ip in &compiled.systemd_overrides.ip_allow {
                                args.push(format!("--property=IPAddressAllow={}", ip));
                            }
                            for ip in &compiled.systemd_overrides.ip_deny {
                                args.push(format!("--property=IPAddressDeny={}", ip));
                            }
                        } else {
                            // Default-deny-ish sandboxing if no compiled policy is active.
                            args.push("--property=NoNewPrivileges=yes".to_string());
                            args.push("--property=PrivateTmp=yes".to_string());
                            args.push("--property=ProtectSystem=strict".to_string());
                        }
                    } else {
                        // Default-deny-ish sandboxing if no policy is present.
                        args.push("--property=NoNewPrivileges=yes".to_string());
                        args.push("--property=PrivateTmp=yes".to_string());
                        args.push("--property=ProtectSystem=strict".to_string());
                    }

                    args.push("--".to_string());
                    // If a compiled policy is active, execute via a small wrapper inside the scope
                    // so kernel enforcement can be applied before the actual command runs.
                    let has_active_policy = state
                        .policy
                        .as_ref()
                        .and_then(|p| p.policy_active.as_ref())
                        .is_some();
                    if has_active_policy {
                        args.push("aegis-local-exec".to_string());
                        args.push("--run-id".to_string());
                        args.push(state.run_id.clone());
                        args.push("--daemon-socket".to_string());
                        args.push(self.daemon_socket_path.clone());
                        args.push("--".to_string());
                    }
                    args
                } else {
                    vec![]
                }
            }
            ExecutionMode::MicroVm => {
                vec![
                    "aegis-microvm-exec".to_string(),
                    "--socket".to_string(),
                    self.daemon_socket_path.clone(),
                    "--run-id".to_string(),
                    state.run_id.clone(),
                    "--".to_string(),
                ]
            }
            ExecutionMode::External => {
                vec![]
            }
        };

        ExecutionHandle {
            run_id: state.run_id.clone(),
            mode: state.mode,
            scope_name: state.scope_name.clone(),
            env,
            exec_prefix,
            microvm_id: state.microvm_id.clone(),
        }
    }

    /// Get policy config for a run (for guard checks)
    pub async fn get_policy_config(&self, run_id: &str) -> Option<crate::config::PolicyConfig> {
        let runs = self.runs.read().await;
        runs.get(run_id)
            .and_then(|s| s.policy.as_ref())
            .and_then(|p| p.active_config())
            .cloned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_create_run() {
        let store = RunStore::new(
            PathBuf::from("/tmp/aegis-test"),
            "127.0.0.1".parse().unwrap(),
            "/run/aegis/aegis.sock".to_string(),
        );

        let handle = store.create_run(
            "test-run-001".to_string(),
            Some(SecurityPolicy::default()),
            ExecutionMode::Local,
            Some(PathBuf::from("/tmp/workdir")),
        ).await.unwrap();

        assert_eq!(handle.run_id, "test-run-001");
        assert_eq!(handle.mode, ExecutionMode::Local);
        assert!(handle.scope_name.is_some());
    }

    #[tokio::test]
    async fn test_run_lifecycle() {
        let store = RunStore::new(
            PathBuf::from("/tmp/aegis-test"),
            "127.0.0.1".parse().unwrap(),
            "/run/aegis/aegis.sock".to_string(),
        );

        // Create
        store.create_run(
            "lifecycle-test".to_string(),
            Some(SecurityPolicy::default()),
            ExecutionMode::Local,
            None,
        ).await.unwrap();

        // Start
        store.start_run("lifecycle-test").await.unwrap();
        let state = store.get_run("lifecycle-test").await.unwrap();
        assert_eq!(state.status, RunStatus::Running);

        // Complete
        store.complete_run("lifecycle-test", true).await.unwrap();
        let state = store.get_run("lifecycle-test").await.unwrap();
        assert_eq!(state.status, RunStatus::Completed);
    }

    #[tokio::test]
    async fn test_lkg_fallback() {
        let store = RunStore::new(
            PathBuf::from("/tmp/aegis-test"),
            "127.0.0.1".parse().unwrap(),
            "/run/aegis/aegis.sock".to_string(),
        );

        // First run with valid policy establishes LKG
        store.create_run(
            "good-run".to_string(),
            Some(SecurityPolicy::default()),
            ExecutionMode::Local,
            None,
        ).await.unwrap();

        // LKG should now be set
        let lkg = store.lkg_policy.read().await;
        assert!(lkg.is_some());
    }
}
