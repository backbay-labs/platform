# Aegis Net Benchmark Corpus v1

A stable, text-only benchmark corpus of proof bundles for verifying Aegis Net's evidence substrate.

## Purpose

This corpus enables third parties to verify that:
1. Bundles conform to the proof bundle spec (`docs/specs/backbay/proof-bundle.md`)
2. Receipt hashes are reproducibly computed via CCJ v1 canonicalization
3. The verification pipeline runs offline with no external dependencies

## Quick Verification

```bash
# Verify all bundles in the corpus
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --json

# Verify a single bundle
cyntra trust verify-bundle benchmarks/aegis-net-v1/bundles/minimal-gate-pass

# Verify with strict mode (warnings treated as errors)
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --strict
```

## Bundle Structure

Each bundle in `bundles/` contains:

**Required:**
- `context.json` - Run context with universe/world binding
- `manifest.json` - File manifest with SHA-256 hashes
- `proof.json` - Gate results and verdict
- `receipt.json` - RunReceipt (v2.0.0 schema)

**Optional (included in some bundles):**
- `ledger.jsonl` - Ledger events for Merkle root computation
- `ledger_root.json` - Pre-computed ledger Merkle root
- `bundle_manifest.json` - Bundle manifest for export
- `bundle_pointer.json` - External storage pointer

## Bundle Categories

| Bundle Name | Description | Features Tested |
|-------------|-------------|-----------------|
| `minimal-gate-pass` | Simplest passing gate | Basic receipt, manifest hash |
| `minimal-gate-fail` | Simplest failing gate | Verdict.passed=false |
| `code-review-pass` | Code review job family | proof_hash, git_sha |
| `code-review-fail` | Failed code review | Warning generation |
| `fab-asset-pass` | 3D asset pipeline | primary_asset_hash |
| `fab-asset-fail` | Failed asset gate | Critic scores |
| `with-ledger` | Bundle with ledger events | ledger_root verification |
| `with-bundle-manifest` | Export-ready bundle | bundle_hash, bundle_size |
| `with-provenance` | Full provenance chain | policy_hash, kernel_version |
| `play-session` | Play session receipt | PlaySession fields |

## Hash Stability

All bundles use fixed timestamps (from `context.json`) to ensure reproducible hashes.
Receipt hashes are computed via CCJ v1 (RFC 8785 / JCS) canonicalization.

## Report Format

The `verify-corpus` command produces a JSON report with:

```json
{
  "corpus_dir": "benchmarks/aegis-net-v1/bundles",
  "timestamp": "2026-01-24T00:00:00Z",
  "summary": {
    "total_bundles": 10,
    "passed": 10,
    "failed": 0,
    "pass_rate": 1.0,
    "total_errors": 0,
    "total_warnings": 0,
    "total_size_bytes": 12345,
    "total_verification_time_ms": 50.5
  },
  "time_distribution": {
    "min_ms": 2.1,
    "max_ms": 8.3,
    "mean_ms": 5.05,
    "p50_ms": 4.8,
    "p95_ms": 7.9
  },
  "bundles": [
    {
      "name": "minimal-gate-pass",
      "valid": true,
      "error_count": 0,
      "warning_count": 0,
      "verification_time_ms": 4.2,
      "size_bytes": 1234,
      "receipt_hash": "0x..."
    }
  ]
}
```

## Adding New Bundles

To add a new test bundle:

1. Create a directory under `bundles/` with a descriptive name
2. Include required files: `context.json`, `manifest.json`, `proof.json`
3. Use `cyntra trust finalize <bundle_dir>` to generate `receipt.json`
4. Verify with `cyntra trust verify-bundle <bundle_dir> --strict`

For reproducible receipts, include `run_timestamp` in `context.json`.

## Related Documentation

- [Proof Bundle Spec](../../docs/specs/backbay/proof-bundle.md)
- [RunReceipt Spec](../../docs/specs/backbay/run-receipt.md)
- [CCJ v1 Spec](../../docs/specs/cyntra-canonical-json.md)
- [Three-Phase Plan](../../docs/analysis/aegis-net/three-phase-plan.md)
