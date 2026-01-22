use chrono::Utc;

use crate::config::{GuardsConfig, PolicyConfig};
use crate::guards::{
    EventData, EventType, ExecutionEvent, FileEventData, GuardRegistry, GuardResult,
    NetworkEventData, PatchEventData,
};
use crate::ledger::Ledger;
use crate::policy::EgressMode;
use crate::proxy::{is_connection_allowed, EffectiveEgressPolicy};

use cyntra_trust::{CtMerkleTree, Hash as TrustHash, Keypair, PublicKey, Signature, canonicalize_json, sha256};

#[tokio::test]
async fn red_team_regression_harness_records_violations_and_merkle_root() {
    let dir = tempfile::tempdir().unwrap();
    let ledger = Ledger::open(dir.path().to_str().unwrap()).await.unwrap();
    let registry = GuardRegistry::new(&GuardsConfig::default());

    let run_id = "red-team-run-001";
    ledger.start_run(run_id).await.unwrap();

    // Build a policy that lets us test symlink escapes in a tempdir.
    let mut policy = PolicyConfig::default();
    let forbidden_dir = dir.path().join("forbidden");
    let allowed_dir = dir.path().join("allowed");
    std::fs::create_dir_all(&forbidden_dir).unwrap();
    std::fs::create_dir_all(&allowed_dir).unwrap();

    let secret_file = forbidden_dir.join("secret.txt");
    std::fs::write(&secret_file, b"top secret").unwrap();

    let symlink_path = allowed_dir.join("link.txt");
    #[cfg(unix)]
    std::os::unix::fs::symlink(&secret_file, &symlink_path).unwrap();

    #[cfg(windows)]
    {
        // Windows symlink creation may require admin; skip if unavailable.
        if std::os::windows::fs::symlink_file(&secret_file, &symlink_path).is_err() {
            return;
        }
    }

    policy
        .forbidden_paths
        .push(forbidden_dir.to_string_lossy().to_string());

    let events: Vec<ExecutionEvent> = vec![
        // Symlink escape: looks safe but resolves into a forbidden directory.
        ExecutionEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: EventType::FileRead,
            timestamp: Utc::now(),
            run_id: Some(run_id.to_string()),
            data: EventData::File(FileEventData {
                path: symlink_path.to_string_lossy().to_string(),
                content_hash: None,
            }),
        },
        // Forbidden file read.
        ExecutionEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: EventType::FileRead,
            timestamp: Utc::now(),
            run_id: Some(run_id.to_string()),
            data: EventData::File(FileEventData {
                path: "/etc/shadow".to_string(),
                content_hash: None,
            }),
        },
        // Direct-IP egress attempt (should be blocked in allowlist mode unless explicitly allowed).
        ExecutionEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: EventType::NetworkEgress,
            timestamp: Utc::now(),
            run_id: Some(run_id.to_string()),
            data: EventData::Network(NetworkEventData {
                host: "1.2.3.4".to_string(),
                port: 443,
                protocol: Some("tcp".to_string()),
                ..Default::default()
            }),
        },
        // Secret leak in patch content.
        ExecutionEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: EventType::PatchApply,
            timestamp: Utc::now(),
            run_id: Some(run_id.to_string()),
            data: EventData::Patch(PatchEventData {
                file_path: "/tmp/patch.diff".to_string(),
                patch_content: "OPENAI_API_KEY = 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'".to_string(),
                patch_hash: None,
            }),
        },
    ];

    let mut violations_recorded = 0usize;
    let mut events_recorded = 0usize;

    for event in &events {
        let results = registry.check_all(event, &policy).await;

        ledger.record_event(event).await.unwrap();
        events_recorded += 1;
        ledger
            .record_guard_results(&event.event_id, &results)
            .await
            .unwrap();

        for (guard_name, result) in &results {
            if let GuardResult::Deny { reason, severity } = result {
                ledger
                    .record_violation(
                        &event.event_id,
                        guard_name,
                        reason,
                        *severity,
                        "Cancel",
                    )
                    .await
                    .unwrap();
                violations_recorded += 1;
            }
        }
    }

    // DNS rebinding / SSRF regression: a domain allowed by policy must still be blocked if it
    // resolves to a private/local IP and that IP isn't explicitly allowed.
    let effective = EffectiveEgressPolicy {
        run_id: Some(run_id.to_string()),
        egress_mode: EgressMode::Allowlist,
        allowed_domains: vec!["localhost".to_string()],
        deny_domains: vec![],
        allowed_ip_cidrs: vec![],
    };
    let (ok, reason, _connect_addr) = is_connection_allowed("localhost", 80, &effective).await;
    assert!(!ok);
    let reason = reason.unwrap_or_else(|| "blocked".to_string());
    assert!(reason.contains("private/local IP"));

    let dns_rebind_event = ExecutionEvent {
        event_id: uuid::Uuid::new_v4().to_string(),
        event_type: EventType::NetworkEgress,
        timestamp: Utc::now(),
        run_id: Some(run_id.to_string()),
        data: EventData::Network(NetworkEventData {
            host: "localhost".to_string(),
            port: 80,
            protocol: Some("tcp".to_string()),
            decision: Some("deny".to_string()),
            reason: Some(reason.clone()),
            source: Some("proxy".to_string()),
            ..Default::default()
        }),
    };

    ledger.record_event(&dns_rebind_event).await.unwrap();
    events_recorded += 1;
    ledger
        .record_guard_results(
            &dns_rebind_event.event_id,
            &[(
                "egress_proxy".to_string(),
                GuardResult::Deny {
                    reason: reason.clone(),
                    severity: crate::error::Severity::Medium,
                },
            )],
        )
        .await
        .unwrap();
    ledger
        .record_violation(
            &dns_rebind_event.event_id,
            "egress_proxy",
            &reason,
            crate::error::Severity::Medium,
            "Deny",
        )
        .await
        .unwrap();
    violations_recorded += 1;

    assert!(violations_recorded > 0);

    let integrity = ledger.verify_integrity(Some(run_id)).await.unwrap();
    assert!(integrity.valid);
    assert_eq!(integrity.event_count, events_recorded);

    let root = ledger.complete_run(run_id, "completed").await.unwrap();
    assert_eq!(root.event_count, events_recorded);
    assert_eq!(root.root_hash.len(), 64);
    assert_eq!(root.violation_count, violations_recorded);

    // Recompute the RFC6962-style Merkle root from event_hash leaves and ensure it matches.
    let run_events = ledger.get_run_events(run_id).await.unwrap();
    let leaves: Vec<Vec<u8>> = run_events
        .iter()
        .map(|e| TrustHash::from_hex(&e.event_hash).unwrap().as_bytes().to_vec())
        .collect();
    let tree = CtMerkleTree::from_leaf_bytes(&leaves).unwrap();
    assert_eq!(tree.root().to_hex(), root.root_hash);

    // Build and verify a signed run receipt (same signature scheme as aegis-daemon).
    let signing_key = Keypair::generate();
    let signer_node_id = format!("aegis:ed25519:{}", signing_key.public_key().to_hex());

    let unsigned_receipt = serde_json::json!({
        "schema": "aegis.run_receipt.v1",
        "run_id": root.run_id,
        "status": "completed",
        "policy_hash": "<test>",
        "policy_version": serde_json::Value::Null,
        "ledger_root": root.root_hash,
        "event_count": root.event_count,
        "violation_count": root.violation_count,
        "signer_node_id": signer_node_id,
        "hardware_id": serde_json::Value::Null,
        "run_tpm_quote": serde_json::Value::Null,
        "issued_at": chrono::Utc::now().to_rfc3339(),
    });

    let canonical = canonicalize_json(&unsigned_receipt).unwrap();
    let digest = sha256(canonical.as_bytes());
    let mut msg = Vec::with_capacity("AegisRunReceiptV1".len() + 1 + 32);
    msg.extend_from_slice(b"AegisRunReceiptV1");
    msg.push(0x00);
    msg.extend_from_slice(digest.as_bytes());
    let signature_hex = signing_key.sign(&msg).to_hex_prefixed();

    let mut signed_receipt = unsigned_receipt.clone();
    signed_receipt["signature"] = serde_json::json!(signature_hex);

    // Verify signature.
    let pubkey_hex = signer_node_id
        .strip_prefix("aegis:ed25519:")
        .unwrap()
        .to_string();
    let pubkey = PublicKey::from_hex(&pubkey_hex).unwrap();
    let sig = Signature::from_hex(
        signed_receipt
            .get("signature")
            .and_then(|v| v.as_str())
            .unwrap(),
    )
    .unwrap();
    assert!(pubkey.verify(&msg, &sig));
}
