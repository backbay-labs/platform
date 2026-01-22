//! Aegis Security Daemon
//!
//! Runtime policy enforcement for Cyntra workloads.
//! Provides:
//! - Pre-execution policy checks via guards
//! - Event ledger with append-only semantics
//! - NixOS system attestation
//! - MicroVM workcell management (optional)

mod anchor;
mod config;
mod consensus;
mod enforcement;
mod error;
mod guards;
mod incident;
mod kernel_loader;
mod ledger;
mod policy;
mod replicator;
mod run_policy;
mod run_store;
mod satellite;
mod server;
mod attestation;
mod proxy;
mod telemetry;
mod tournament;
mod tripwire;
mod witness;
mod microvm_supervisor;

#[cfg(feature = "firecracker")]
mod microvm;

#[cfg(feature = "firecracker")]
use crate::microvm::MicrovmManager;

use std::collections::HashMap;
use std::io::ErrorKind;
use std::path::PathBuf;
use std::sync::Arc;

use clap::Parser;
use serde::{Deserialize, Serialize};
use tokio::sync::{Mutex, RwLock};
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

use cyntra_trust::Keypair;

use crate::anchor::{Anchor, AnchorService};
use crate::config::Config;
use crate::consensus::ConsensusEngine;
use crate::guards::GuardRegistry;
use crate::incident::IncidentManager;
use crate::kernel_loader::KernelLoaderClient;
use crate::ledger::Ledger;
use crate::policy::PolicyEngine;
use crate::proxy::{EgressProxy, RunMappingStore};
use crate::run_store::RunStore;
use crate::satellite::SatelliteRegistry;
use crate::server::Server;
use crate::telemetry::{AuditdIngestor, CgroupMapper};
use crate::tripwire::TripwireMonitor;
use crate::witness::WitnessClient;

/// Aegis Security Daemon
#[derive(Parser, Debug)]
#[command(name = "aegis-daemon")]
#[command(about = "Runtime security policy enforcement for Cyntra")]
#[command(version)]
struct Args {
    /// Path to configuration file
    #[arg(short, long, default_value = "/etc/aegis/aegis-config.json")]
    config: PathBuf,

    /// Override socket path
    #[arg(short, long)]
    socket: Option<PathBuf>,

    /// Log level (trace, debug, info, warn, error)
    #[arg(short, long, default_value = "info")]
    log_level: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AegisNetPublishState {
    issuer: String,
    last_seq: u64,
    last_envelope_hash: Option<String>,
}

impl AegisNetPublishState {
    fn new(issuer: String) -> Self {
        Self {
            issuer,
            last_seq: 0,
            last_envelope_hash: None,
        }
    }
}

/// Shared daemon state
pub struct DaemonState {
    pub config: Config,
    pub policy_engine: PolicyEngine,
    pub guard_registry: GuardRegistry,
    pub ledger: Arc<Ledger>,
    pub run_store: Arc<RunStore>,
    /// Node ID used for signing receipts/verdicts
    pub signer_node_id: String,
    /// Public key hex for signer_node_id
    pub signer_public_key_hex: String,
    /// Hardware identity (TPM-derived when available)
    pub hardware_id: Option<String>,
    /// Optional TPM quote bound to the signer public key hash
    pub signer_tpm_quote: Option<crate::attestation::TpmQuote>,
    /// Private signing key (Ed25519) for issuing receipts/verdicts
    signing_key: Keypair,
    /// AegisNet publisher state path (persisted sequence/prev hash)
    pub aegisnet_publish_state_path: PathBuf,
    /// AegisNet publisher state (sequence/prev hash)
    pub aegisnet_publish_state: Mutex<AegisNetPublishState>,
    /// Run mappings shared with proxy (for egress policy per-run)
    pub run_mappings: Arc<RunMappingStore>,
    /// Latest per-run network enforcement snapshot (kernel templates + ports).
    pub run_network_enforcement: Mutex<HashMap<String, crate::enforcement::RunNetworkEnforcement>>,
    /// Kernel loader client for applying AppArmor/nftables
    pub kernel_loader: Arc<KernelLoaderClient>,
    /// Cgroup mapper for PID → run_id attribution
    pub cgroup_mapper: Arc<CgroupMapper>,
    /// Auditd ingestor for kernel event telemetry
    pub auditd_ingestor: Arc<AuditdIngestor>,
    /// Egress proxy reference (for health check - spec §12.3)
    pub egress_proxy: Option<Arc<EgressProxy>>,
    /// Ledger replicator for remote event streaming
    pub replicator: Arc<replicator::LedgerReplicator>,
    /// Satellite registry for defender swarm
    pub satellite_registry: Arc<SatelliteRegistry>,
    /// Consensus engine for evidence aggregation
    pub consensus_engine: Arc<ConsensusEngine>,
    /// Incident manager for tracking security incidents
    pub incident_manager: Arc<IncidentManager>,
    /// Tripwire monitor for honeytoken detection
    pub tripwire_monitor: Arc<TripwireMonitor>,
    /// Anchor privileged action handler
    pub anchor: Arc<dyn Anchor>,
    /// Witness client for attestation
    pub witness: Option<Arc<WitnessClient>>,
    /// MicroVM manager (when firecracker feature is enabled)
    #[cfg(feature = "firecracker")]
    pub microvm_manager: Arc<MicrovmManager>,
}

impl DaemonState {
    /// Create new daemon state, returning the state and replicator receiver
    pub async fn new(config: Config, run_mappings: Arc<RunMappingStore>) -> anyhow::Result<(Self, tokio::sync::mpsc::Receiver<crate::guards::ExecutionEvent>)> {
        let policy_engine = PolicyEngine::new(&config.policy);
        let guard_registry = GuardRegistry::new(&config.guards);
        let ledger = Arc::new(Ledger::open(&config.daemon.ledger_path).await?);
        
        // Initialize run store with base directory and proxy IP (no port)
        let proxy_http_listen: std::net::SocketAddr = config
            .proxy
            .http_listen
            .parse()
            .map_err(|e| anyhow::anyhow!("Invalid proxy http_listen address '{}': {}", config.proxy.http_listen, e))?;
        let proxy_ip = proxy_http_listen.ip();
        let run_store = Arc::new(RunStore::new(
            std::path::PathBuf::from(&config.daemon.ledger_path).parent()
                .unwrap_or(std::path::Path::new("/var/lib/aegis"))
                .to_path_buf(),
            proxy_ip,
            config.daemon.socket_path.clone(),
        ));

        // Initialize telemetry components
        let cgroup_mapper = Arc::new(CgroupMapper::new());
        let auditd_ingestor = Arc::new(AuditdIngestor::with_defaults(
            Arc::clone(&cgroup_mapper),
            Arc::clone(&ledger),
        ));
        info!("Telemetry components initialized (auditd + cgroup mapper)");

        // Initialize microVM manager if firecracker feature is enabled
        #[cfg(feature = "firecracker")]
        let microvm_manager = {
            let vm_base = std::path::PathBuf::from(&config.daemon.ledger_path)
                .parent()
                .unwrap_or(std::path::Path::new("/var/lib/aegis"))
                .join("microvm");
            info!("Initializing MicrovmManager at {:?}", vm_base);
            Arc::new(MicrovmManager::new(vm_base, 10, Arc::clone(&ledger)))
        };

        // Initialize ledger replicator
        let (replicator, replicator_rx) = replicator::LedgerReplicator::new(config.replicator.clone());
        let replicator = Arc::new(replicator);
        if config.replicator.enabled {
            info!("Ledger replicator enabled, endpoint: {}", config.replicator.endpoint);
        } else {
            info!("Ledger replicator disabled");
        }

        // Initialize defender swarm components
        let satellite_registry = Arc::new(SatelliteRegistry::new());
        
        // Register built-in satellites
        satellite_registry.register(satellite::SatelliteId::Auditd).await;
        satellite_registry.register(satellite::SatelliteId::EgressProxy).await;
        satellite_registry.register(satellite::SatelliteId::CgroupMapper).await;
        satellite_registry.register(satellite::SatelliteId::Tripwire).await;

        let _missing = satellite_registry
            .check_diversity(
                &config.defender_swarm.healer.diversity.required_types,
                config.defender_swarm.healer.diversity.alert_on_missing,
            )
            .await;
        
        let consensus_config = consensus::ConsensusConfig {
            cross_validation_threshold: config.defender_swarm.consensus.cross_validation_threshold,
            high_confidence_threshold: config.defender_swarm.consensus.high_confidence_threshold,
            agreement_bonus: config.defender_swarm.consensus.agreement_bonus,
            contradiction_penalty: config.defender_swarm.consensus.contradiction_penalty,
            ..Default::default()
        };
        let consensus_engine = Arc::new(ConsensusEngine::new(
            consensus_config,
            Arc::clone(&satellite_registry),
        ));
        
        let witness = if config.defender_swarm.witness.enabled {
            Some(Arc::new(WitnessClient::new(config.defender_swarm.witness.clone())))
        } else {
            None
        };

        if config.aegisnet.enabled
            && config.daemon.identity_seed_hex.is_none()
            && config.daemon.identity_seed_file.is_none()
        {
            return Err(anyhow::anyhow!(
                "aegisnet.enabled=true requires daemon.identity_seed_file (preferred) or daemon.identity_seed_hex"
            ));
        }

        let signing_key = match (
            config.daemon.identity_seed_hex.as_deref(),
            config.daemon.identity_seed_file.as_deref(),
        ) {
            (Some(seed_hex), _) => {
                let seed_hex = seed_hex.trim().strip_prefix("0x").unwrap_or(seed_hex.trim());
                Keypair::from_hex(seed_hex)?
            }
            (None, Some(seed_file)) => {
                let path = PathBuf::from(seed_file);
                match std::fs::read_to_string(&path) {
                    Ok(contents) => {
                        let seed_hex = contents.trim().strip_prefix("0x").unwrap_or(contents.trim());
                        Keypair::from_hex(seed_hex)?
                    }
                    Err(e) if e.kind() == ErrorKind::NotFound => {
                        // First boot: generate a persistent identity key for multi-node verification.
                        let keypair = Keypair::generate();
                        let seed_hex = keypair.to_hex();
                        if let Some(parent) = path.parent() {
                            std::fs::create_dir_all(parent)?;
                        }

                        let tmp = path.with_extension("tmp");
                        std::fs::write(&tmp, format!("{}\n", seed_hex))?;
                        #[cfg(unix)]
                        {
                            use std::os::unix::fs::PermissionsExt;
                            let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
                        }
                        std::fs::rename(&tmp, &path)?;

                        info!(
                            "Generated daemon identity key and wrote seed to {}",
                            path.display()
                        );
                        keypair
                    }
                    Err(e) => return Err(anyhow::anyhow!("Failed to read identity_seed_file {}: {}", path.display(), e)),
                }
            }
            (None, None) => {
                info!("No daemon.identity_seed_hex or daemon.identity_seed_file configured; generating ephemeral signing key (not suitable for multi-node verification)");
                Keypair::generate()
            }
        };
        let signer_public_key_hex = signing_key.public_key().to_hex();
        let signer_node_id = format!("aegis:ed25519:{}", signer_public_key_hex);
        info!("Anchor signer_node_id={}", signer_node_id);

        // Initialize kernel loader client (sign all requests using the daemon identity key).
        let kernel_loader = Arc::new(
            KernelLoaderClient::new(None)
                .with_auth(signing_key.clone(), signer_public_key_hex.clone()),
        );
        if kernel_loader.is_available() {
            info!("Kernel loader is available at default socket");
        } else {
            info!("Kernel loader not available, kernel-level enforcement disabled");
        }

        let tpm = crate::attestation::TpmAttestation::collect();
        let hardware_id = tpm.as_ref().map(|t| t.get_hardware_id());
        let signer_tpm_quote = if tpm.is_some() {
            use sha2::{Digest, Sha256};
            let mut hasher = Sha256::new();
            hasher.update(signer_public_key_hex.as_bytes());
            let nonce = format!("{:x}", hasher.finalize());
            crate::attestation::TpmAttestation::generate_quote(&nonce)
        } else {
            None
        };

        // Initialize AegisNet publisher state (sequence + prev hash) for SignedEnvelope emission.
        let aegisnet_publish_state_path =
            PathBuf::from(&config.daemon.ledger_path).join("aegisnet_publish_state.json");
        let _ = std::fs::create_dir_all(&config.daemon.ledger_path);
        let mut aegisnet_publish_state = match std::fs::read_to_string(&aegisnet_publish_state_path)
        {
            Ok(contents) => serde_json::from_str::<AegisNetPublishState>(&contents)
                .unwrap_or_else(|_| AegisNetPublishState::new(signer_node_id.clone())),
            Err(e) if e.kind() == ErrorKind::NotFound => {
                AegisNetPublishState::new(signer_node_id.clone())
            }
            Err(e) => {
                tracing::warn!(
                    "Failed to read AegisNet publish state {}: {}; resetting",
                    aegisnet_publish_state_path.display(),
                    e
                );
                AegisNetPublishState::new(signer_node_id.clone())
            }
        };
        if aegisnet_publish_state.issuer != signer_node_id {
            tracing::warn!(
                "AegisNet publish state issuer mismatch (state={}, daemon={}); resetting",
                aegisnet_publish_state.issuer,
                signer_node_id
            );
            aegisnet_publish_state = AegisNetPublishState::new(signer_node_id.clone());
        }

        let anchor: Arc<dyn Anchor> = Arc::new(AnchorService::new(
            Arc::clone(&run_store),
            Arc::clone(&kernel_loader),
            Arc::clone(&ledger),
            signing_key.clone(),
        ));

        let incident_manager = Arc::new(IncidentManager::new(
            Arc::clone(&ledger),
            Arc::clone(&anchor),
            witness.clone(),
        ));
        
        let tripwire_config = tripwire::TripwireConfig {
            enabled: config.defender_swarm.tripwire.enabled,
            honeytokens: tripwire::default_honeytokens(),
            state_dir: config.defender_swarm.tripwire.state_dir.clone(),
        };
        let tripwire_monitor = Arc::new(TripwireMonitor::new(tripwire_config));
        
        if config.defender_swarm.enabled {
            info!("Defender swarm enabled with {} satellites", satellite_registry.healthy_count().await);
        } else {
            info!("Defender swarm disabled");
        }

        Ok((Self {
            config,
            policy_engine,
            guard_registry,
            ledger,
            run_store,
            signer_node_id,
            signer_public_key_hex,
            hardware_id,
            signer_tpm_quote,
            signing_key,
            aegisnet_publish_state_path,
            aegisnet_publish_state: Mutex::new(aegisnet_publish_state),
            run_mappings,
            run_network_enforcement: Mutex::new(HashMap::new()),
            kernel_loader,
            cgroup_mapper,
            auditd_ingestor,
            egress_proxy: None, // Set later after proxy is created
            replicator,
            satellite_registry,
            consensus_engine,
            incident_manager,
            tripwire_monitor,
            anchor,
            witness,
            #[cfg(feature = "firecracker")]
            microvm_manager,
        }, replicator_rx))
    }
    
    /// Set the egress proxy reference for health checks
    pub fn set_proxy(&mut self, proxy: Arc<EgressProxy>) {
        self.egress_proxy = Some(proxy);
    }
    
    /// Check if proxy is healthy (spec §12.3 - fail-closed)
    pub async fn is_proxy_healthy(&self) -> bool {
        match &self.egress_proxy {
            Some(proxy) => proxy.is_healthy().await,
            None => !self.config.proxy.enabled, // Healthy if proxy disabled
        }
    }
    
    /// Get replicator sender for event streaming
    pub fn replicator_sender(&self) -> tokio::sync::mpsc::Sender<crate::guards::ExecutionEvent> {
        self.replicator.sender()
    }
    
    /// Queue an event for replication (if enabled)
    pub async fn replicate_event(&self, event: crate::guards::ExecutionEvent) {
        if self.config.replicator.enabled {
            if let Err(e) = self.replicator_sender().try_send(event) {
                tracing::warn!("Failed to queue event for replication: {}", e);
            }
        }
    }

    pub fn sign_run_receipt_v1(&self, unsigned_receipt: &serde_json::Value) -> anyhow::Result<String> {
        let canonical = cyntra_trust::canonicalize_json(unsigned_receipt)
            .map_err(|e| anyhow::anyhow!("Failed to canonicalize run receipt: {e}"))?;
        let digest = cyntra_trust::sha256(canonical.as_bytes());

        // Domain-separated signature over the receipt digest.
        let mut msg = Vec::with_capacity("AegisRunReceiptV1".len() + 1 + 32);
        msg.extend_from_slice(b"AegisRunReceiptV1");
        msg.push(0x00);
        msg.extend_from_slice(digest.as_bytes());

        Ok(self.signing_key.sign(&msg).to_hex_prefixed())
    }
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let args = Args::parse();

    // Initialize tracing
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new(&args.log_level));

    tracing_subscriber::registry()
        .with(filter)
        .with(tracing_subscriber::fmt::layer())
        .init();

    info!("Aegis Security Daemon starting");
    info!("Loading config from {:?}", args.config);

    // Load configuration
    let config = Config::load(&args.config)?;

    // Override socket path if provided
    let socket_path = args.socket
        .unwrap_or_else(|| PathBuf::from(&config.daemon.socket_path));

    info!("Socket path: {:?}", socket_path);
    info!("Ledger path: {:?}", config.daemon.ledger_path);

    // Create shared run mapping store (shared between daemon and proxy)
    let run_mappings = Arc::new(RunMappingStore::new());

    // Initialize daemon state with shared run mappings
    let (daemon_state, replicator_rx) = DaemonState::new(config.clone(), Arc::clone(&run_mappings)).await
        .map_err(|e| anyhow::anyhow!("Failed to initialize daemon: {}", e))?;
    let state = Arc::new(RwLock::new(daemon_state));

    if config.aegisnet.enabled {
        let state_r = state.read().await;
        match crate::server::publish_identity_to_aegisnet(&state_r).await {
            Ok(env_hash) => info!("Published daemon identity to AegisNet envelope_hash={}", env_hash),
            Err(e) => tracing::warn!("Failed to publish daemon identity to AegisNet: {}", e),
        }
    }

    // Start server
    let server = Server::new(socket_path, Arc::clone(&state));
    
    info!("Aegis daemon ready, listening for connections");

    // Start auditd ingestor if enabled
    let auditd_handle = if config.telemetry.auditd_enabled {
        info!("Starting auditd ingestor from {:?}", config.telemetry.auditd_log_path);
        let ingestor = {
            let state = state.read().await;
            Arc::clone(&state.auditd_ingestor)
        };
        Some(tokio::spawn(async move {
            if let Err(e) = ingestor.start().await {
                tracing::error!("Auditd ingestor error: {}", e);
            }
        }))
    } else {
        info!("Auditd telemetry disabled");
        None
    };

    // Start ledger replicator if enabled
    let replicator_handle = if config.replicator.enabled {
        info!("Starting ledger replicator");
        let replicator = {
            let state = state.read().await;
            Arc::clone(&state.replicator)
        };
        Some(tokio::spawn(async move {
            if let Err(e) = replicator.start(replicator_rx).await {
                tracing::error!("Ledger replicator error: {}", e);
            }
        }))
    } else {
        // Drop the receiver if replicator is disabled
        drop(replicator_rx);
        None
    };

    // Start tripwire monitor if enabled
    let tripwire_handle = if config.defender_swarm.tripwire.enabled {
        info!("Starting tripwire monitor");
        let monitor = {
            let state = state.read().await;
            Arc::clone(&state.tripwire_monitor)
        };
        // Deploy honeytokens
        tokio::spawn(async move {
            match monitor.deploy().await {
                Ok(count) => info!("Deployed {} honeytokens", count),
                Err(e) => tracing::error!("Failed to deploy honeytokens: {}", e),
            }
        });
        Some(())
    } else {
        info!("Tripwire monitoring disabled");
        None
    };

	    // Start egress proxy if enabled
	    let proxy_handle = if config.proxy.enabled {
        let dns_listen: std::net::SocketAddr = config.proxy.dns_listen.parse()
            .map_err(|e| anyhow::anyhow!("Invalid DNS listen address: {}", e))?;
        let http_listen: std::net::SocketAddr = config.proxy.http_listen.parse()
            .map_err(|e| anyhow::anyhow!("Invalid HTTP listen address: {}", e))?;
        let upstream_dns: std::net::SocketAddr = config.proxy.upstream_dns.parse()
            .map_err(|e| anyhow::anyhow!("Invalid upstream DNS address: {}", e))?;
        
        let policy = Arc::new(RwLock::new(config.policy.clone()));
	        let cgroup_mapper = {
	            let state_r = state.read().await;
	            Arc::clone(&state_r.cgroup_mapper)
	        };
	        let ledger = {
	            let state_r = state.read().await;
	            Arc::clone(&state_r.ledger)
	        };
	        // Use shared run mappings so server can register runs for proxy enforcement
	        let proxy = Arc::new(EgressProxy::with_mappings_and_cgroup_mapper(
	            policy,
	            Arc::clone(&run_mappings),
	            cgroup_mapper,
	            dns_listen,
	            http_listen,
	            upstream_dns,
	            config.proxy.fail_closed_loopback_unattributed,
	            Some(ledger),
	            config.proxy.record_allowed,
	            config.proxy.record_denied,
	        ));
        
        // Store proxy reference in daemon state for health checks
        {
            let mut state_w = state.write().await;
            state_w.set_proxy(Arc::clone(&proxy));
        }
        
        info!("Starting egress proxy on DNS:{}, HTTP:{}", dns_listen, http_listen);
        
        let proxy_clone = Arc::clone(&proxy);
        Some(tokio::spawn(async move {
            if let Err(e) = proxy_clone.start().await {
                tracing::error!("Proxy error: {}", e);
            }
        }))
    } else {
        None
    };

    // Run server (main task)
    let result = server.run().await
        .map_err(|e| anyhow::anyhow!("Server error: {}", e));

    // Cleanup background tasks
    if let Some(handle) = auditd_handle {
        handle.abort();
    }
    if let Some(handle) = replicator_handle {
        handle.abort();
    }
    if let Some(handle) = proxy_handle {
        handle.abort();
    }

    result
}
