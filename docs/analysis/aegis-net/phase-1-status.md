# Aegis Net Phase 1 - Implementation Status

Date: 2026-01-24

## Summary

Phase 1 ("Evidence Substrate + Benchmarks") is **implemented**. Third parties can now:
1. Download the benchmark corpus
2. Run `cyntra trust verify-corpus` to validate all bundles
3. Verify receipt hashes are reproducibly computed

## What's Implemented

### 1. Benchmark Corpus (`benchmarks/aegis-net-v1/`)

A stable, text-only corpus of 12 proof bundles covering 3 job families:

| Category | Bundles | Description |
|----------|---------|-------------|
| Minimal gates | `minimal-gate-pass`, `minimal-gate-fail`, `empty-scores` | Simplest valid bundles |
| Code review | `code-review-pass`, `code-review-fail` | Automated review job family |
| Fab assets | `fab-asset-pass`, `fab-asset-fail` | 3D asset pipeline job family |
| Extended | `with-ledger`, `with-bundle-manifest`, `with-provenance`, `play-session`, `full-featured` | Optional fields coverage |

Each bundle contains:
- `context.json` - Run context with universe/world binding
- `manifest.json` - File manifest with SHA-256 hashes
- `proof.json` - Gate results and verdict
- `receipt.json` - RunReceipt (v2.0.0 schema)

Optional files in some bundles:
- `ledger.jsonl` + `ledger_root.json` - Ledger events with Merkle root
- `bundle_manifest.json` + `bundle_pointer.json` - Export manifest

### 2. Corpus Verifier CLI

New command: `cyntra trust verify-corpus <dir> [--strict] [--json]`

```bash
# Verify all bundles with human-readable output
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles

# JSON output for automation
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --json

# Strict mode (warnings = errors)
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --strict
```

Output includes:
- Per-bundle: valid, error_count, warning_count, verification_time_ms, size_bytes, receipt_hash
- Summary: total_bundles, passed, failed, pass_rate, total_errors, total_warnings, total_size_bytes
- Time distribution: min_ms, max_ms, mean_ms, p50_ms, p95_ms

### 3. Reproducible Timestamps

Receipt generation now supports fixed timestamps for reproducibility:

```json
// context.json
{
  "run_timestamp": "2026-01-24T00:00:00Z",
  "bundle_created_at": "2026-01-24T00:00:00Z"
}
```

When these fields are present, `generate_receipt()` and `build_bundle_manifest()` use them instead of `datetime.now()`. Default behavior (current time) is preserved when fields are absent.

### 4. Unit Tests

31 tests in `kernel/tests/unit/trust/test_corpus_verification.py`:
- Parametrized tests verify each corpus bundle (strict and non-strict)
- Schema validation tests for `VerificationResult` and `VerificationIssue`
- Report structure tests (summary fields, time distribution)
- Reproducibility tests (receipt hash stability, manifest hash matching)

Run tests:
```bash
cd kernel && pytest tests/unit/trust/test_corpus_verification.py -v
```

## Verification Procedure

An external party can verify the corpus:

```bash
# Clone repository
git clone <repo-url>
cd glia-fab

# Install dependencies
cd kernel && pip install -e .

# Verify corpus
cyntra trust verify-corpus ../benchmarks/aegis-net-v1/bundles --json

# Expected output:
# - 12 bundles
# - 100% pass rate
# - 0 errors, 0 warnings
```

## What's Still Phase 2/3

### Phase 2 (Not Yet Implemented)
- Data availability obligations (explicit availability windows, multi-fetcher checks)
- Verifier task protocol (OPEN → CLAIMED → SUBMITTED → FINALIZED state machine)
- Re-verification quality control (random re-verification of PASS verdicts)
- Challenger incentives (rewards, calibrated bonds)
- Single court settlement (chain/escrow for disputes)

### Phase 3 (Not Yet Implemented)
- Loss curves and pricing (empirical dispute rates by job family)
- Underwriting products (collateral, coverage, tranching)
- Governance/upgrade safety
- Expansion to additional job families

## Files Changed

| File | Change |
|------|--------|
| `benchmarks/aegis-net-v1/README.md` | New: corpus documentation |
| `benchmarks/aegis-net-v1/generate_corpus.py` | New: bundle generator |
| `benchmarks/aegis-net-v1/bundles/*` | New: 12 test bundles |
| `kernel/src/cyntra/infra/cli/main.py` | Added: `trust verify-corpus` command |
| `kernel/src/cyntra/trust/membrane/receipt.py` | Modified: use context.run_timestamp |
| `kernel/src/cyntra/trust/primitives/bundle.py` | Modified: use context.bundle_created_at |
| `kernel/tests/unit/trust/test_corpus_verification.py` | New: corpus tests |
| `docs/analysis/aegis-net/three-phase-plan.md` | Updated: implementation status |
| `docs/analysis/aegis-net/phase-1-status.md` | New: this file |

## Exit Criteria Met

✅ External party can take bundle corpus and reproduce receipt hash verification
✅ Deterministic gate verdicts for chosen job families
✅ Verification runs offline with no network dependencies
✅ Published time distributions support "verification cheaper than dispute" thesis

## Next Steps

1. Expand corpus with more realistic bundles from actual runs
2. Add cross-language conformance tests (Rust, TypeScript)
3. Document replay cost ratio measurement methodology
4. Begin Phase 2 design for data availability obligations
