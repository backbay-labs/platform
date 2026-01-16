"""
Fab asset publish spine.

Runs gate -> asset proof -> manifest -> receipt (optional publish) for a single asset.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import shutil
import subprocess
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .asset_proof import package_asset_proof
from cyntra.fab.config import find_gate_config, load_gate_config
from cyntra.fab.gate import run_gate
from cyntra.trust.membrane.client import MembraneClient, MembraneError
from cyntra.trust.membrane.receipt import generate_receipt
from cyntra.eval.universe.run_context import RunContext, write_run_context

logger = logging.getLogger(__name__)


def _sha256_file(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(8192), b""):
            hasher.update(chunk)
    return "0x" + hasher.hexdigest()


def _find_repo_root(start: Path) -> Path | None:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return None


def _read_git_sha(repo_root: Path | None) -> str | None:
    if repo_root is None:
        return None
    try:
        result = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=repo_root,
            capture_output=True,
            text=True,
            timeout=5,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return None
    if result.returncode != 0:
        return None
    return result.stdout.strip()


def _derive_run_id(asset_hash: str, config_hash: str, prompt: str) -> str:
    hasher = hashlib.sha256()
    hasher.update(asset_hash.encode("utf-8"))
    hasher.update(config_hash.encode("utf-8"))
    if prompt:
        hasher.update(prompt.encode("utf-8"))
    return f"asset_{hasher.hexdigest()[:12]}"


def _collect_run_files(run_dir: Path, exclude: set[str]) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []

    for file_path in sorted(run_dir.rglob("*")):
        if not file_path.is_file():
            continue
        rel_path = file_path.relative_to(run_dir).as_posix()
        if rel_path in exclude:
            continue
        if rel_path.startswith("."):
            continue
        entry = {
            "path": rel_path,
            "sha256": _sha256_file(file_path),
            "size_bytes": file_path.stat().st_size,
        }
        entries.append(entry)

    return entries


def _build_manifest(
    run_dir: Path,
    run_id: str,
    toolchain: str,
    asset_path: Path,
    asset_hash: str,
    config_id: str,
    config_hash: str,
    prompt: str,
    git_sha: str | None,
) -> dict[str, Any]:
    exclude = {"manifest.json", "receipt.json"}
    files = _collect_run_files(run_dir, exclude)

    return {
        "schema_version": "1.0",
        "run_id": run_id,
        "created_at": datetime.now(UTC).isoformat(),
        "toolchain": toolchain,
        "gate_config_id": config_id,
        "config_hash": config_hash,
        "git_sha": git_sha,
        "prompt": prompt,
        "asset": {
            "path": asset_path.relative_to(run_dir).as_posix(),
            "hash": asset_hash,
            "size_bytes": asset_path.stat().st_size,
        },
        "files": files,
    }


def _dedupe_fail_codes(*lists: list[str]) -> list[str]:
    seen: set[str] = set()
    deduped: list[str] = []
    for items in lists:
        for code in items:
            if code in seen:
                continue
            seen.add(code)
            deduped.append(code)
    return deduped


def _build_proof(
    run_dir: Path,
    run_id: str,
    issue_id: str | None,
    gate_config_id: str,
    gate_verdict: dict[str, Any],
    verdict_path: Path,
    render_dir: Path,
    asset_proof_path: Path,
) -> dict[str, Any]:
    verdict = str(gate_verdict.get("verdict") or "fail")
    passed = verdict == "pass"
    scores = gate_verdict.get("scores") or {}
    overall_score = scores.get("overall")
    threshold = scores.get("threshold")

    failures = gate_verdict.get("failures") or {}
    hard_fails = failures.get("hard") if isinstance(failures.get("hard"), list) else []
    soft_fails = failures.get("soft") if isinstance(failures.get("soft"), list) else []
    floor_violations = gate_verdict.get("floor_violations")
    floor_violations = floor_violations if isinstance(floor_violations, list) else []

    fail_codes = _dedupe_fail_codes(hard_fails, soft_fails, floor_violations)

    timing = gate_verdict.get("timing") if isinstance(gate_verdict.get("timing"), dict) else {}

    def _bundle_rel(path: Path) -> str:
        try:
            return path.relative_to(run_dir).as_posix()
        except ValueError:
            return path.as_posix()

    return {
        "schema_version": "1.0",
        "workcell_id": run_id,
        "issue_id": issue_id or "",
        "status": "success" if passed else "failed",
        "patch": {},
        "verification": {
            "all_passed": passed,
            "gates": {
                gate_config_id: {
                    "passed": passed,
                    "score": overall_score,
                    "fail_codes": fail_codes,
                }
            },
            "blocking_failures": fail_codes if not passed else [],
        },
        "metadata": timing,
        "artifacts": {
            "verdict_path": _bundle_rel(verdict_path),
            "render_dir": _bundle_rel(render_dir),
            "asset_proof_path": _bundle_rel(asset_proof_path),
        },
        "confidence": 0.9 if passed else 0.4,
        "risk_classification": "low" if passed else "high",
        "verdict": {
            "passed": passed,
            "gate_id": gate_config_id,
            "scores": scores,
            "threshold": threshold,
            "risk_classification": "low" if passed else "high",
        },
    }


def _resolve_gate_config(config_value: str) -> tuple[Path, Any]:
    config_path = Path(config_value)
    if config_path.exists() and config_path.suffix in (".yaml", ".yml"):
        resolved = config_path
    else:
        resolved = find_gate_config(config_value)
    return resolved, load_gate_config(resolved)


def main(args: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="fab-asset",
        description="Fab asset publish spine (gate -> proof -> receipt)",
    )

    parser.add_argument("--asset", type=Path, required=True, help="Path to asset file (.glb)")
    parser.add_argument(
        "--config",
        type=str,
        default="car_realism_v001",
        help="Gate config ID or path to YAML file",
    )
    parser.add_argument(
        "--out",
        type=Path,
        help="Output run directory (defaults to .cyntra/runs/<run_id>)",
    )
    parser.add_argument("--run-id", type=str, help="Override deterministic run id")
    parser.add_argument("--prompt", type=str, default="", help="Prompt for alignment critic")
    parser.add_argument("--issue-id", type=str, default=None, help="Optional issue id")
    parser.add_argument(
        "--universe-id",
        type=str,
        default="fab",
        help="Universe id for context.json",
    )
    parser.add_argument(
        "--world-id",
        type=str,
        default="asset",
        help="World id for context.json",
    )
    parser.add_argument(
        "--toolchain",
        type=str,
        default="fab-asset",
        help="Toolchain label for manifest",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Overwrite existing run directory",
    )
    parser.add_argument(
        "--publish",
        action="store_true",
        help="Publish run via membrane (requires membrane service)",
    )
    parser.add_argument("-v", "--verbose", action="store_true", help="Verbose logging")

    parsed = parser.parse_args(args)

    logging.basicConfig(
        level=logging.DEBUG if parsed.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    asset_path = parsed.asset
    if not asset_path.exists():
        logger.error("Asset not found: %s", asset_path)
        return 1

    try:
        config_path, gate_config = _resolve_gate_config(parsed.config)
    except FileNotFoundError as exc:
        logger.error("Gate config not found: %s", exc)
        return 1

    config_hash = _sha256_file(config_path)

    asset_hash = _sha256_file(asset_path)
    run_id = parsed.run_id or _derive_run_id(asset_hash, config_hash, parsed.prompt)

    if parsed.out:
        run_dir = parsed.out
    else:
        run_dir = Path.cwd() / ".cyntra" / "runs" / run_id

    if run_dir.exists():
        if not parsed.overwrite:
            logger.error("Run directory already exists: %s", run_dir)
            return 1
        shutil.rmtree(run_dir)

    run_dir.mkdir(parents=True, exist_ok=True)

    input_dir = run_dir / "input"
    input_dir.mkdir(parents=True, exist_ok=True)
    asset_copy = input_dir / f"asset{asset_path.suffix}"
    shutil.copy2(asset_path, asset_copy)

    repo_root = _find_repo_root(asset_path) or _find_repo_root(Path.cwd())
    git_sha = _read_git_sha(repo_root)

    write_run_context(
        run_dir,
        RunContext(
            universe_id=parsed.universe_id,
            world_id=parsed.world_id,
            issue_id=parsed.issue_id,
        ),
    )

    gate_dir = run_dir / "gate"
    render_dir = run_dir / "render"
    proof_dir = run_dir / "proof"

    logger.info(
        "Running gate (config=%s run_dir=%s)",
        gate_config.gate_config_id,
        run_dir,
    )

    try:
        gate_result = run_gate(
            asset_path=asset_copy,
            config=gate_config,
            output_dir=gate_dir,
            prompt=parsed.prompt,
        )
    except Exception as exc:
        logger.error("Gate execution failed: %s", exc)
        return 1

    verdict_path = Path(gate_result.artifacts.get("verdict_path", ""))
    if not verdict_path.exists():
        logger.error("Gate verdict missing: %s", verdict_path)
        return 1

    verdict_root = run_dir / "verdict.json"
    shutil.copy2(verdict_path, verdict_root)

    gate_render_dir = gate_dir / "render"
    if gate_render_dir.exists() and not render_dir.exists():
        shutil.move(str(gate_render_dir), str(render_dir))

    actual_render_dir = render_dir if render_dir.exists() else gate_render_dir

    gate_verdict = json.loads(verdict_path.read_text())

    asset_proof_path = proof_dir / "asset-proof.json"
    proof_result = package_asset_proof(
        asset_path=str(asset_copy),
        verdict_path=str(verdict_path),
        renders_dir=str(actual_render_dir),
        output_path=str(asset_proof_path),
    )

    if not proof_result.get("success"):
        logger.error("Asset proof packaging failed: %s", proof_result.get("error"))
        return 1

    proof = _build_proof(
        run_dir=run_dir,
        run_id=run_id,
        issue_id=parsed.issue_id,
        gate_config_id=gate_config.gate_config_id,
        gate_verdict=gate_verdict,
        verdict_path=verdict_path,
        render_dir=actual_render_dir,
        asset_proof_path=asset_proof_path,
    )

    proof_path = run_dir / "proof.json"
    proof_path.write_text(json.dumps(proof, indent=2))

    manifest = _build_manifest(
        run_dir=run_dir,
        run_id=run_id,
        toolchain=parsed.toolchain,
        asset_path=asset_copy,
        asset_hash=asset_hash,
        config_id=gate_config.gate_config_id,
        config_hash=config_hash,
        prompt=parsed.prompt,
        git_sha=git_sha,
    )

    manifest_path = run_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2))

    receipt = generate_receipt(run_dir)
    receipt_path = run_dir / "receipt.json"
    receipt.save(receipt_path)

    logger.info("Run complete: %s", run_dir)

    if parsed.publish:
        try:
            client = MembraneClient()
            result = client.publish(run_dir)
            logger.info(
                "Published run (cid=%s attestation_uid=%s explorer_url=%s)",
                result.cid,
                result.attestation_uid,
                result.explorer_url,
            )
        except MembraneError as exc:
            logger.error(
                "Publish failed: %s (code=%s details=%s)",
                exc,
                exc.code,
                exc.details,
            )
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
