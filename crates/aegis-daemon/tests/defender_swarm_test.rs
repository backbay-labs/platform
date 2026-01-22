use std::sync::Arc;

use tempfile::tempdir;

use aegis_daemon::anchor::{Anchor, AnchorService};
use aegis_daemon::config::{ForensicConfig, HealerConfig};
use aegis_daemon::consensus::{AnchorAction, ConsensusConfig, ConsensusEngine, EscalationLevel};
use aegis_daemon::incident::IncidentManager;
use aegis_daemon::kernel_loader::KernelLoaderClient;
use aegis_daemon::ledger::Ledger;
use aegis_daemon::run_store::RunStore;
use aegis_daemon::satellite::{Hypothesis, SatelliteHealer, SatelliteId, SatelliteRegistry, SatelliteReport};
use cyntra_trust::Keypair;

#[tokio::test]
async fn test_defender_swarm_escalation_and_healer() {
    let dir = tempdir().unwrap();
    let ledger = Arc::new(Ledger::open(dir.path().to_str().unwrap()).await.unwrap());

    let registry = Arc::new(SatelliteRegistry::new());
    registry.register(SatelliteId::Auditd).await;
    registry.register(SatelliteId::Tripwire).await;
    registry.register(SatelliteId::EgressProxy).await;
    registry.register(SatelliteId::CgroupMapper).await;

    let consensus = ConsensusEngine::new(ConsensusConfig::default(), Arc::clone(&registry));

    let tripwire_report = SatelliteReport::new(
        SatelliteId::Tripwire,
        Hypothesis::DecoyAccess,
        1.0,
        Some("run-1".to_string()),
    );

    let result = consensus
        .evaluate_reports(&[tripwire_report.clone()], Some("run-1"))
        .await;

    assert_eq!(result.escalation_level, EscalationLevel::ConfirmedBreach);
    assert!(result.tripwire_triggered);
    assert!(result.actions.contains(&AnchorAction::Isolate));

    let run_store = Arc::new(RunStore::new(
        dir.path().join("runs"),
        "127.0.0.1".parse().unwrap(),
        "/run/aegis/aegis.sock".to_string(),
    ));
    let kernel_loader = Arc::new(KernelLoaderClient::new(None));
    let anchor: Arc<dyn Anchor> = Arc::new(AnchorService::new(
        Arc::clone(&run_store),
        Arc::clone(&kernel_loader),
        Arc::clone(&ledger),
        Keypair::generate(),
    ));

    let incident_manager = IncidentManager::new(Arc::clone(&ledger), anchor, None);
    let _incident_id = incident_manager
        .create_incident(&result, vec![tripwire_report.clone()])
        .await
        .unwrap();

    let incident_events = ledger.get_events(Some("incident")).await.unwrap();
    assert!(!incident_events.is_empty());

    let mut healer_config = HealerConfig::default();
    healer_config.revive.max_revives = 2;
    let healer = SatelliteHealer::new(
        healer_config,
        ForensicConfig::default(),
        Arc::clone(&registry),
        Arc::clone(&ledger),
    );

    healer
        .record_restart(SatelliteId::Tripwire, "crash_loop", vec![])
        .await
        .unwrap();
    healer
        .record_restart(SatelliteId::Tripwire, "crash_loop", vec![])
        .await
        .unwrap();
    let outcome = healer
        .record_restart(SatelliteId::Tripwire, "crash_loop", vec![])
        .await
        .unwrap();

    assert!(outcome.quarantined_until.is_some());
    assert!(healer.is_quarantined(&SatelliteId::Tripwire).await);

    let restart_events = ledger
        .get_events(Some("satellite_restarted"))
        .await
        .unwrap();
    assert!(restart_events.len() >= 3);

    let quarantine_events = ledger
        .get_events(Some("satellite_quarantined"))
        .await
        .unwrap();
    assert!(!quarantine_events.is_empty());
}
