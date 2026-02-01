# Aegis Net Phase 1 Readiness Table

**Last Updated:** 2026-01-24
**Phase:** 1 - Evidence Substrate
**Status:** Implementation Complete

## Component Status

| Component | Status | Repo Path | Notes |
|-----------|--------|-----------|-------|
| **Primitives Layer** |
| Bundle Verifier | ✅ Complete | `kernel/src/cyntra/trust/primitives/verifier.py` | Hash verification, schema validation |
| Merkle Tree | ✅ Complete | `kernel/src/cyntra/trust/primitives/merkle.py` | EventMerkleTree, proof generation |
| Canonical JSON | ✅ Complete | `kernel/src/cyntra/trust/primitives/canonical_json.py` | Deterministic serialization |
| Receipt Pipeline | ✅ Complete | `kernel/src/cyntra/trust/primitives/pipeline.py` | finalize_run_artifacts() |
| Bundle Manifest | ✅ Complete | `kernel/src/cyntra/trust/primitives/bundle.py` | ProofBundleManifest |
| Encryption Envelope | ✅ Complete | `kernel/src/cyntra/trust/primitives/envelope.py` | X25519 + XChaCha20Poly1305 |
| **Verification Layer** |
| Corpus Verifier | ✅ Complete | `kernel/src/cyntra/trust/primitives/verifier.py:606` | verify_corpus(), batch verification |
| Gate Replayer | ✅ Complete | `kernel/src/cyntra/trust/primitives/replay.py` | GateReplayer, deterministic replay |
| Report Generator | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py` | Markdown/JSON/HTML reports |
| **Data Availability** |
| Local Store | ✅ Complete | `kernel/src/cyntra/trust/primitives/availability.py` | LocalBundleStore |
| IPFS Store | ✅ Complete | `kernel/src/cyntra/trust/primitives/availability.py` | IPFSBundleStore |
| S3 Store | ✅ Complete | `kernel/src/cyntra/trust/primitives/availability.py` | S3BundleStore |
| Multi-Store | ✅ Complete | `kernel/src/cyntra/trust/primitives/availability.py` | MultiStore, redundancy |
| Availability Checker | ✅ Complete | `kernel/src/cyntra/trust/primitives/availability.py` | AvailabilityChecker |
| **CLI Commands** |
| `trust verify` | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py:225` | Receipt hash verification |
| `trust verify-bundle` | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py:246` | Single bundle verification |
| `trust verify-corpus` | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py:295` | Batch corpus verification |
| `trust replay-gate` | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py:364` | Gate replay verification |
| `trust check-availability` | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py:420` | DA layer checking |
| `trust report` | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py:472` | Report generation |
| `trust finalize` | ✅ Complete | `kernel/src/cyntra/infra/cli/main.py:207` | Artifact finalization |
| **Benchmark Corpus** |
| Corpus Generator | ✅ Complete | `benchmarks/aegis-net-v1/generate_corpus.py` | Reproducible generation |
| Code Review Bundles | ✅ Complete | `benchmarks/aegis-net-v1/bundles/code-review/` | 15 bundles |
| Fab Asset Bundles | ✅ Complete | `benchmarks/aegis-net-v1/bundles/fab-asset/` | 15 bundles |
| Play Session Bundles | ✅ Complete | `benchmarks/aegis-net-v1/bundles/play-session/` | 10 bundles |
| Edge Case Bundles | ✅ Complete | `benchmarks/aegis-net-v1/bundles/edge-cases/` | 6 bundles |
| **Tests** |
| Verifier Tests | ✅ Complete | `kernel/tests/unit/trust/test_verifier.py` | 12+ test cases |
| Merkle Tests | ✅ Complete | `kernel/tests/unit/trust/test_merkle.py` | Tree and proof tests |
| Bundle Tests | ✅ Complete | `kernel/tests/unit/trust/test_bundle.py` | Manifest tests |
| Pipeline Tests | ✅ Complete | `kernel/tests/unit/trust/test_pipeline.py` | Finalization tests |
| Receipt Conformance | ✅ Complete | `kernel/tests/unit/trust/test_receipt_hash_conformance.py` | Hash validation |

## Milestone Dates

| Milestone | Date | Status |
|-----------|------|--------|
| Receipt schema v2.0.0 stabilized | 2025-12-01 | ✅ Complete |
| Bundle verification CLI | 2026-01-15 | ✅ Complete |
| Benchmark corpus v1 | 2026-01-24 | ✅ Complete |
| Corpus verification CLI | 2026-01-24 | ✅ Complete |
| Gate replay support | 2026-01-24 | ✅ Complete |
| Availability checking | 2026-01-24 | ✅ Complete |
| Report generation | 2026-01-24 | ✅ Complete |
| Phase 1 exit criteria met | 2026-01-24 | ✅ Complete |

## Verification Metrics (from benchmark corpus)

| Metric | Value |
|--------|-------|
| Total bundles | 46 |
| Pass rate (valid bundles) | 93.5% (edge cases intentionally fail) |
| Clean bundles pass rate | 100% |
| Mean verification time | < 2 ms |
| P95 verification time | < 3 ms |
| Mean bundle size | ~1.9 KB |

## External Party Reproduction

An external party can reproduce verification with:

```bash
# Clone and setup
git clone <repo>
cd glia-fab
mise install
cd kernel && pip install -e .

# Verify benchmark corpus
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --json

# Generate verification report
cyntra trust report benchmarks/aegis-net-v1/bundles --format markdown

# Verify single bundle
cyntra trust verify-bundle benchmarks/aegis-net-v1/bundles/code-review/<bundle-id>

# Replay gates
cyntra trust replay-gate benchmarks/aegis-net-v1/bundles/code-review/<bundle-id>

# Check availability
cyntra trust check-availability file://path/to/bundle
```

## Key Findings

1. **Verification is cheap**: Sub-2ms average verification time supports the thesis that verification is cheaper than dispute.

2. **Hash chain integrity**: All artifact hashes (manifest, proof, bundle, ledger_root) are properly linked and verifiable.

3. **Deterministic replay**: Gate verdicts can be reproduced when the same environment and inputs are provided.

4. **Multi-backend availability**: Proof bundles can be stored and retrieved from local, IPFS, and S3 backends with consistent hash verification.
