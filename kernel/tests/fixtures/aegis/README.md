# Aegis Fixtures

These fixtures provide small, schema-valid examples for Aegis artifacts used in unit tests.

## Files

- `range_match_manifest.json`: Sample RangeMatchManifest envelope for range raids.
- `workbench_challenge_manifest.json`: Sample WorkbenchChallengeManifest envelope for artifact arenas.
- `scorecard.json`: Sample Scorecard with a single verifier attestation.

## Usage

The fixture files are validated in `kernel/tests/unit/aegis/test_manifest_schemas.py`.
Use them as canonical examples when adding new schema tests or documentation.
