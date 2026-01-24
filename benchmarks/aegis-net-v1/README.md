# Aegis Net v1 Benchmark Corpus

Verification benchmark corpus for Aegis Net Phase 1. Contains proof bundles from
various job families for testing verifier accuracy and measuring verification costs.

## Structure

```
bundles/
  code-review/        # Code review task bundles
  fab-asset/          # Fab pipeline asset bundles
  play-session/       # Game play session bundles
  edge-cases/         # Edge case bundles (unicode, large files, failures)
```

## Job Families

| Family | Count | Description |
|--------|-------|-------------|
| code-review | 15+ | Kernel run receipts with pytest/mypy/ruff gates |
| fab-asset | 15+ | GLB asset generation with critic gate scores |
| play-session | 10+ | Godot play session telemetry bundles |
| edge-cases | 10+ | Corrupted hashes, missing files, unicode paths |

## Usage

```bash
# Verify entire corpus
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --json

# Generate report
cyntra trust report benchmarks/aegis-net-v1/bundles --format markdown

# Regenerate corpus
python benchmarks/aegis-net-v1/generate_corpus.py
```

## Bundle Schema

Each bundle directory contains:
- `receipt.json` - Canonical run receipt (v2.0.0 schema)
- `manifest.json` - Run manifest with file list
- `proof.json` - Gate verdict and scores
- `bundle_manifest.json` - Bundle entries with hashes
- `context.json` - Universe/world/toolchain context

## Verification Metrics

The corpus is designed to measure:
- **Time to verify**: ms per bundle hash verification
- **Replay cost ratio**: replay_time / original_time for gates
- **Bundle sizes**: Distribution of bundle byte sizes
- **Pass rates**: By job family and gate type
