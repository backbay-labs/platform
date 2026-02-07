"""
Cyntra CLI - Umbrella entry point (Phase 1).

For now this mirrors the kernel CLI (run/status/workcells/etc) and defaults to `.cyntra/config.yaml`.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import click
from rich.console import Console
from rich.table import Table

console = Console()


@click.group()
@click.version_option(version="0.1.0")
@click.option("--config", "-c", type=Path, help="Path to config file")
@click.pass_context
def main(ctx: click.Context, config: Path | None) -> None:
    """Cyntra - Local-first autonomous kernel + fab system."""
    ctx.ensure_object(dict)
    env_config = os.environ.get("CYNTRA_CONFIG") or os.environ.get("CYNTRA_CONFIG_PATH")
    config_path = config or (Path(env_config) if env_config and env_config.strip() else Path(".cyntra/config.yaml"))
    if config is None and not config_path.exists() and not config_path.is_absolute():
        # Allow running the CLI from subdirectories (including workcells) by discovering repo root.
        try:
            from cyntra.infra.indexing.path_rules import discover_repo_root

            repo_root = discover_repo_root(Path.cwd())
            candidate = (repo_root / config_path).resolve()
            if candidate.exists():
                config_path = candidate
        except Exception:
            pass

    ctx.obj["config_path"] = config_path


@main.command()
@click.option("--config", type=Path, help="Path to config file (default: .cyntra/config.yaml)")
@click.pass_context
def init(ctx: click.Context, config: Path | None) -> None:
    """Initialize Cyntra in repo."""
    from cyntra.init import initialize_cyntra

    config_path = config or ctx.obj["config_path"]
    initialize_cyntra(config_path)
    console.print("[green]✓[/green] Cyntra initialized")


@main.command()
@click.option("--once", is_flag=True, help="Process one cycle and exit")
@click.option("--issue", type=str, help="Run specific issue only")
@click.option("--universe", type=str, help="Universe context (universes/<id>)")
@click.option("--max-concurrent", type=int, help="Override max concurrent workcells")
@click.option("--speculate", is_flag=True, help="Force speculate mode")
@click.option("--dry-run", is_flag=True, help="Show what would happen without executing")
@click.option("--watch", is_flag=True, help="Continuous mode (re-run on Beads changes)")
@click.pass_context
def run(
    ctx: click.Context,
    once: bool,
    issue: str | None,
    universe: str | None,
    max_concurrent: int | None,
    speculate: bool,
    dry_run: bool,
    watch: bool,
) -> None:
    """Run the kernel loop."""
    from cyntra.core.runner import KernelRunner

    # `cyntra run --dry-run` should behave like a one-cycle preview unless the
    # user explicitly asks for watch mode.
    effective_once = once or (dry_run and not watch)

    runner = KernelRunner(
        config_path=ctx.obj["config_path"],
        single_cycle=effective_once,
        target_issue=issue,
        universe_id=universe,
        max_concurrent=max_concurrent,
        force_speculate=speculate,
        dry_run=dry_run,
        watch_mode=watch,
    )
    runner.run()


@main.command()
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.option("--verbose", "-v", is_flag=True, help="Include workcell details")
@click.pass_context
def status(ctx: click.Context, as_json: bool, verbose: bool) -> None:
    """Show kernel status."""
    from cyntra.core.status import show_status

    show_status(ctx.obj["config_path"], json_output=as_json, verbose=verbose)


@main.command()
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.option("--all", "show_all", is_flag=True, help="Include completed/archived")
@click.pass_context
def workcells(ctx: click.Context, as_json: bool, show_all: bool) -> None:
    """List active workcells."""
    from cyntra.core.workcell.list import list_workcells

    list_workcells(ctx.obj["config_path"], json_output=as_json, include_archived=show_all)


@main.command()
@click.option("--run", "run_id", type=str, help="Specific run")
@click.option("--issue", type=str, help="Specific issue")
@click.option("--limit", type=int, default=50, help="Last N events")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def history(
    ctx: click.Context,
    run_id: str | None,
    issue: str | None,
    limit: int,
    as_json: bool,
) -> None:
    """Show run history."""
    from cyntra.infra.observability.history import show_history

    show_history(
        ctx.obj["config_path"],
        run_id=run_id,
        issue_id=issue,
        limit=limit,
        json_output=as_json,
    )


@main.command()
@click.option("--cost", is_flag=True, help="Token/cost breakdown")
@click.option("--success-rate", is_flag=True, help="Per-toolchain success rates")
@click.option("--time", "timing", is_flag=True, help="Timing analysis")
@click.pass_context
def stats(ctx: click.Context, cost: bool, success_rate: bool, timing: bool) -> None:
    """Show statistics."""
    from cyntra.infra.observability.stats import show_stats

    show_stats(
        ctx.obj["config_path"],
        show_cost=cost,
        show_success_rate=success_rate,
        show_timing=timing,
    )


@main.command()
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.option("--modules", is_flag=True, help="Show only kernel modules")
@click.option("--skills", is_flag=True, help="Show only skills")
@click.option("--subsystems", is_flag=True, help="Show only subsystems")
@click.pass_context
def inspect(
    ctx: click.Context,
    as_json: bool,
    modules: bool,
    skills: bool,
    subsystems: bool,
) -> None:
    """Inspect kernel modules, skills, gates, and subsystems.

    Reality verification for integration work. Shows the current state
    of Cyntra components including scheduler, dispatcher, verifier,
    quality gates, skill library, and subsystems (playtest, memory,
    dynamics, evolution).

    Use --json for machine-readable output.
    """
    from cyntra.infra.indexing.path_rules import discover_repo_root
    from cyntra.core.inspector import run_inspection

    # Discover repo root
    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent  # .cyntra/config.yaml -> repo root
    else:
        repo_root = discover_repo_root(Path.cwd())

    run_inspection(repo_root, json_output=as_json)


@main.group()
def trust() -> None:
    """Trust/attestation utilities."""
    pass


@trust.command(name="finalize")
@click.argument("run_dir", type=Path)
@click.option("--bundle-store", type=Path, default=None, help="Optional bundle store directory")
def trust_finalize(run_dir: Path, bundle_store: Path | None) -> None:
    """Finalize trust artifacts for a run directory."""
    from cyntra.trust.availability import LocalBundleStore
    from cyntra.trust.primitives.pipeline import finalize_run_artifacts

    store = LocalBundleStore(bundle_store) if bundle_store else None
    receipt = finalize_run_artifacts(run_dir, bundle_store=store)
    console.print(
        json.dumps(
            {"run_id": receipt.run.id, "receipt_hash": receipt.hash()},
            indent=2,
        )
    )


@trust.command(name="verify")
@click.argument("run_dir", type=Path)
@click.option("--expected", "expected_hash", type=str, default=None)
def trust_verify(run_dir: Path, expected_hash: str | None) -> None:
    """Verify a receipt hash for a run directory."""
    from cyntra.trust.membrane.receipt import RunReceipt

    receipt_path = run_dir / "receipt.json"
    if not receipt_path.exists():
        raise click.ClickException(f"receipt.json not found in {run_dir}")

    receipt = RunReceipt.load(receipt_path)
    receipt_hash = receipt.hash()

    payload = {"receipt_hash": receipt_hash}
    if expected_hash:
        payload["matches"] = receipt_hash.lower() == expected_hash.lower()

    console.print(json.dumps(payload, indent=2))


@trust.command(name="verify-bundle")
@click.argument("run_dir", type=Path)
@click.option("--strict", is_flag=True, help="Treat warnings as errors")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def trust_verify_bundle(run_dir: Path, strict: bool, as_json: bool) -> None:
    """Verify a run directory/bundle for conformance.

    Validates:
    - receipt.json schema conformance
    - Hash consistency (manifest_hash, proof_hash, bundle_hash, ledger_root)
    - Absolute path detection in attested artifacts
    """
    from cyntra.trust.primitives.verifier import verify_bundle

    result = verify_bundle(run_dir, strict=strict)

    if as_json:
        console.print(json.dumps(result.to_dict(), indent=2))
    else:
        if result.valid:
            console.print(f"[green]✓[/green] Bundle verified: {run_dir}")
        else:
            console.print(f"[red]✗[/red] Bundle verification failed: {run_dir}")

        if result.issues:
            console.print("\nIssues found:")
            for issue in result.issues:
                severity_color = {
                    "error": "red",
                    "warning": "yellow",
                    "info": "blue",
                }.get(issue.severity.value, "white")
                console.print(
                    f"  [{severity_color}]{issue.severity.value.upper()}[/{severity_color}] "
                    f"[{issue.category}] {issue.message}"
                )
                if issue.expected and issue.actual:
                    console.print(f"    expected: {issue.expected}")
                    console.print(f"    actual:   {issue.actual}")

        if result.computed_hashes:
            console.print("\nComputed hashes:")
            for key, value in result.computed_hashes.items():
                console.print(f"  {key}: {value}")

    if not result.valid:
        raise SystemExit(1)


@trust.command(name="verify-corpus")
@click.argument("corpus_dir", type=Path)
@click.option("--strict", is_flag=True, help="Treat warnings as errors")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.option("--summary-only", is_flag=True, help="Only show summary, not individual results")
def trust_verify_corpus(corpus_dir: Path, strict: bool, as_json: bool, summary_only: bool) -> None:
    """Verify all bundles in a corpus directory.

    Scans for bundle directories (containing receipt.json) and verifies each.
    Reports aggregate statistics including pass rates and verification times.
    """
    from cyntra.trust.primitives.verifier import verify_corpus, VerificationSeverity

    result = verify_corpus(corpus_dir, strict=strict)

    if as_json:
        output = result.to_dict()
        if summary_only:
            # Remove individual bundle results for summary
            output.pop("bundle_results", None)
        console.print(json.dumps(output, indent=2))
    else:
        # Header
        if result.pass_rate == 1.0:
            console.print(f"[green]✓[/green] Corpus verified: {corpus_dir}")
        else:
            console.print(f"[yellow]![/yellow] Corpus verification: {corpus_dir}")

        # Summary stats
        console.print(f"\n[bold]Summary:[/bold]")
        console.print(f"  Total bundles: {result.total_bundles}")
        console.print(f"  Passed: [green]{result.passed_bundles}[/green]")
        console.print(f"  Failed: [red]{result.failed_bundles}[/red]")
        console.print(f"  Pass rate: {result.pass_rate:.1%}")

        # Time stats
        time_stats = result._compute_time_stats()
        if time_stats:
            console.print(f"\n[bold]Verification time:[/bold]")
            console.print(f"  Mean: {time_stats['mean_ms']:.2f} ms")
            console.print(f"  Median: {time_stats['median_ms']:.2f} ms")
            console.print(f"  P95: {time_stats['p95_ms']:.2f} ms")

        # Size stats
        size_stats = result._compute_size_stats()
        if size_stats:
            console.print(f"\n[bold]Bundle sizes:[/bold]")
            console.print(f"  Mean: {size_stats['mean_bytes']:,} bytes")
            console.print(f"  Total: {size_stats['total_bytes']:,} bytes")

        # Job family breakdown
        if result.job_family_stats:
            console.print(f"\n[bold]By job family:[/bold]")
            for family, stats in sorted(result.job_family_stats.items()):
                rate = stats["passed"] / stats["total"] if stats["total"] > 0 else 0
                console.print(f"  {family}: {stats['passed']}/{stats['total']} ({rate:.0%})")

        # Individual failures (unless summary-only)
        if not summary_only and result.failed_bundles > 0:
            console.print(f"\n[bold]Failed bundles:[/bold]")
            for br in result.bundle_results:
                if not br.valid:
                    console.print(f"\n  [red]✗[/red] {br.run_dir}")
                    for issue in br.issues:
                        if issue.severity == VerificationSeverity.ERROR:
                            console.print(f"    [{issue.category}] {issue.message}")

    if result.failed_bundles > 0:
        raise SystemExit(1)


@trust.command(name="replay-gate")
@click.argument("bundle_dir", type=Path)
@click.option("--gate", "gate_id", type=str, help="Specific gate to replay (default: all)")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def trust_replay_gate(bundle_dir: Path, gate_id: str | None, as_json: bool) -> None:
    """Replay gates from a proof bundle to verify verdicts.

    Re-executes the quality gates that were run during the original work
    and compares the verdicts to verify deterministic reproducibility.
    """
    from cyntra.trust.primitives.replay import GateReplayer

    replayer = GateReplayer()

    if gate_id:
        result = replayer.replay_gate(bundle_dir, gate_id)
        if as_json:
            console.print(json.dumps(result.to_dict(), indent=2))
        else:
            status = "[green]MATCH[/green]" if result.verdict_matches else "[red]MISMATCH[/red]"
            console.print(f"Gate: {result.gate_id} ({result.gate_type.value})")
            console.print(f"  Original: {'PASS' if result.original_passed else 'FAIL'}")
            console.print(f"  Replay:   {'PASS' if result.replay_passed else 'FAIL'}")
            console.print(f"  Status:   {status}")
            if result.replay_cost_ratio:
                console.print(f"  Cost ratio: {result.replay_cost_ratio:.2f}x")
            if result.error:
                console.print(f"  Error: {result.error}")

        if not result.verdict_matches:
            raise SystemExit(1)
    else:
        result = replayer.replay_bundle(bundle_dir)
        if as_json:
            console.print(json.dumps(result.to_dict(), indent=2))
        else:
            status = "[green]ALL MATCH[/green]" if result.all_match else "[red]MISMATCHES[/red]"
            console.print(f"Bundle: {bundle_dir}")
            console.print(f"  Gates: {result.total_gates}")
            console.print(f"  Matching: {result.matching_verdicts}")
            console.print(f"  Mismatched: {result.mismatched_verdicts}")
            console.print(f"  Status: {status}")
            if result.overall_cost_ratio:
                console.print(f"  Overall cost ratio: {result.overall_cost_ratio:.2f}x")

            if result.mismatched_verdicts > 0:
                console.print("\n[bold]Mismatched gates:[/bold]")
                for gr in result.gate_results:
                    if not gr.verdict_matches:
                        console.print(f"  - {gr.gate_id}: original={gr.original_passed}, replay={gr.replay_passed}")

        if not result.all_match:
            raise SystemExit(1)


@trust.command(name="check-availability")
@click.argument("uri", type=str)
@click.option("--hash", "content_hash", type=str, help="Expected content hash (0x-prefixed)")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def trust_check_availability(uri: str, content_hash: str | None, as_json: bool) -> None:
    """Check bundle availability across storage backends.

    Verifies that a proof bundle is accessible from configured storage
    backends (local, IPFS, S3). Reports availability status and latency.
    """
    import asyncio
    from cyntra.trust.primitives.availability import check_availability

    async def run_check():
        return await check_availability(uri if not content_hash else None)

    # Handle pointer file or direct URI
    if uri.endswith(".json"):
        # Load pointer from file
        import json as json_module
        pointer_path = Path(uri)
        if pointer_path.exists():
            from cyntra.trust.primitives.availability import BundlePointer
            pointer_data = json_module.loads(pointer_path.read_text())
            pointer = BundlePointer.from_dict(pointer_data)

            async def run_check():
                return await check_availability(pointer)

    result = asyncio.run(run_check())

    if as_json:
        console.print(json.dumps(result.to_dict(), indent=2))
    else:
        status = "[green]AVAILABLE[/green]" if result.is_available else "[red]UNAVAILABLE[/red]"
        console.print(f"URI: {result.uri}")
        console.print(f"Status: {status}")
        console.print(f"Availability: {result.available_stores}/{result.total_stores} stores")

        if result.store_results:
            console.print("\n[bold]Store status:[/bold]")
            for store, available in result.store_results.items():
                icon = "[green]✓[/green]" if available else "[red]✗[/red]"
                latency = result.latency_ms.get(store, 0)
                console.print(f"  {icon} {store}: {latency:.1f} ms")

        if result.verified_hash:
            console.print("\n[green]Hash verified[/green]")
        elif result.content_hash:
            console.print(f"\nContent hash: {result.content_hash}")

        if result.error:
            console.print(f"\n[red]Error: {result.error}[/red]")

    if not result.is_available:
        raise SystemExit(1)


@trust.command(name="report")
@click.argument("corpus_dir", type=Path)
@click.option("--format", "output_format", type=click.Choice(["json", "markdown", "html"]),
              default="markdown", help="Output format")
@click.option("--output", "-o", type=Path, help="Output file path")
def trust_report(corpus_dir: Path, output_format: str, output: Path | None) -> None:
    """Generate a verification report for a corpus.

    Creates publishable reports with verification metrics and distributions.
    """
    from cyntra.trust.primitives.verifier import verify_corpus

    result = verify_corpus(corpus_dir)

    if output_format == "json":
        report_content = json.dumps(result.to_dict(), indent=2)
    elif output_format == "markdown":
        report_content = _generate_markdown_report(result)
    else:  # html
        report_content = _generate_html_report(result)

    if output:
        output.write_text(report_content, encoding="utf-8")
        console.print(f"Report written to: {output}")
    else:
        console.print(report_content)


def _generate_markdown_report(result) -> str:
    """Generate markdown verification report."""
    from datetime import datetime
    time_stats = result._compute_time_stats()
    size_stats = result._compute_size_stats()

    lines = [
        "# Aegis Net Verification Report",
        "",
        f"**Generated:** {datetime.utcnow().isoformat()}Z",
        f"**Corpus:** `{result.corpus_dir}`",
        "",
        "## Summary",
        "",
        f"| Metric | Value |",
        f"|--------|-------|",
        f"| Total bundles | {result.total_bundles} |",
        f"| Passed | {result.passed_bundles} |",
        f"| Failed | {result.failed_bundles} |",
        f"| Pass rate | {result.pass_rate:.1%} |",
        "",
    ]

    if time_stats:
        lines.extend([
            "## Verification Time Distribution",
            "",
            f"| Percentile | Time (ms) |",
            f"|------------|-----------|",
            f"| Min | {time_stats['min_ms']:.2f} |",
            f"| Median | {time_stats['median_ms']:.2f} |",
            f"| Mean | {time_stats['mean_ms']:.2f} |",
            f"| P95 | {time_stats['p95_ms']:.2f} |",
            f"| Max | {time_stats['max_ms']:.2f} |",
            "",
        ])

    if size_stats:
        lines.extend([
            "## Bundle Size Distribution",
            "",
            f"| Metric | Bytes |",
            f"|--------|-------|",
            f"| Min | {size_stats['min_bytes']:,} |",
            f"| Median | {size_stats['median_bytes']:,} |",
            f"| Mean | {size_stats['mean_bytes']:,} |",
            f"| Max | {size_stats['max_bytes']:,} |",
            f"| Total | {size_stats['total_bytes']:,} |",
            "",
        ])

    if result.job_family_stats:
        lines.extend([
            "## Pass Rates by Job Family",
            "",
            f"| Family | Passed | Total | Rate |",
            f"|--------|--------|-------|------|",
        ])
        for family, stats in sorted(result.job_family_stats.items()):
            rate = stats["passed"] / stats["total"] if stats["total"] > 0 else 0
            lines.append(f"| {family} | {stats['passed']} | {stats['total']} | {rate:.0%} |")
        lines.append("")

    if result.failed_bundles > 0:
        lines.extend([
            "## Failed Bundles",
            "",
        ])
        for br in result.bundle_results:
            if not br.valid:
                lines.append(f"### `{br.run_dir}`")
                lines.append("")
                for issue in br.issues:
                    lines.append(f"- **{issue.category}**: {issue.message}")
                lines.append("")

    return "\n".join(lines)


def _generate_html_report(result) -> str:
    """Generate HTML verification report."""
    md_content = _generate_markdown_report(result)
    # Simple HTML wrapper - could use a markdown library for full conversion
    return f"""<!DOCTYPE html>
<html>
<head>
    <title>Aegis Net Verification Report</title>
    <style>
        body {{ font-family: -apple-system, system-ui, sans-serif; max-width: 900px; margin: 40px auto; padding: 20px; }}
        table {{ border-collapse: collapse; width: 100%; }}
        th, td {{ border: 1px solid #ddd; padding: 8px; text-align: left; }}
        th {{ background: #f5f5f5; }}
        pre {{ background: #f5f5f5; padding: 15px; overflow-x: auto; }}
        h1 {{ color: #333; }}
        h2 {{ color: #555; border-bottom: 1px solid #eee; padding-bottom: 5px; }}
    </style>
</head>
<body>
<pre>{md_content}</pre>
</body>
</html>"""


@main.group()
def skills() -> None:
    """Skill registry utilities (PSN foundation)."""
    pass


@skills.command(name="ls")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def skills_ls(as_json: bool) -> None:
    """List skills discovered from YAML specs."""
    from cyntra.domain.skills.registry import SkillRegistry

    registry = SkillRegistry()
    registry.load()

    items = [
        {
            "skill_id": spec.skill_id,
            "version": spec.version,
            "priority": spec.priority,
            "phase": spec.phase,
            # Keep JSON output machine-readable: avoid terminal wrapping by
            # shortening paths to be repo-relative.
            "yaml_path": str(
                (registry.yaml_path_for(spec.skill_id) or Path(""))
                .resolve()
                .relative_to(Path.cwd())
                if registry.yaml_path_for(spec.skill_id)
                else ""
            ),
        }
        for spec in sorted(registry.all(), key=lambda s: s.skill_id)
    ]

    if as_json:
        console.print(json.dumps({"count": len(items), "skills": items}, indent=2))
        return

    table = Table(title="Skills (YAML registry)")
    table.add_column("skill_id", style="cyan")
    table.add_column("version")
    table.add_column("priority")
    table.add_column("phase", style="dim")
    table.add_column("yaml_path", style="dim")

    for item in items:
        table.add_row(
            item["skill_id"],
            item["version"],
            item["priority"],
            item["phase"] or "-",
            item["yaml_path"],
        )

    console.print(table)


@skills.command(name="validate")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def skills_validate(as_json: bool) -> None:
    """Validate all skill YAML specs."""
    from cyntra.domain.skills.registry import SkillLoadError, SkillRegistry

    registry = SkillRegistry()
    try:
        registry.load(strict=True)
    except SkillLoadError as e:
        if as_json:
            console.print(
                json.dumps(
                    {"valid": False, "yaml_path": str(e.yaml_path), "error": str(e.error)},
                    indent=2,
                )
            )
        raise click.ClickException(str(e)) from e

    if as_json:
        console.print(json.dumps({"valid": True, "count": len(registry.all_skill_ids())}, indent=2))
        return

    console.print(f"[green]✓[/green] Validated {len(registry.all_skill_ids())} skill specs")


@skills.command(name="run")
@click.argument("skill_id", type=str)
@click.option("--inputs-json", type=str, default=None, help="Skill inputs as JSON object")
@click.option("--inputs-file", type=Path, default=None, help="Path to JSON file with inputs")
@click.option("--trace-dir", type=Path, default=None, help="Write invocation traces to this directory")
@click.option("--no-trace", is_flag=True, help="Disable invocation trace recording")
@click.option("--workcell-id", type=str, default=None, help="Attach workcell_id to trace")
@click.option("--issue-id", type=str, default=None, help="Attach issue_id to trace")
@click.option("--json", "as_json", is_flag=True, help="JSON output (default)")
@click.pass_context
def skills_run(
    ctx: click.Context,
    skill_id: str,
    inputs_json: str | None,
    inputs_file: Path | None,
    trace_dir: Path | None,
    no_trace: bool,
    workcell_id: str | None,
    issue_id: str | None,
    as_json: bool,
) -> None:
    """Run a skill by skill_id (loads YAML + Python implementation)."""
    from cyntra.infra.indexing.path_rules import discover_repo_root
    from cyntra.domain.skills.runner import SkillRunner, SkillRunnerError
    from cyntra.domain.skills.trace import TraceRecorder

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent
    else:
        repo_root = discover_repo_root(Path.cwd())

    if inputs_json and inputs_file:
        raise click.ClickException("Use only one of --inputs-json or --inputs-file")

    inputs: dict[str, Any] | None = None
    if inputs_file:
        try:
            loaded = json.loads(inputs_file.read_text(encoding="utf-8"))
        except Exception as e:
            raise click.ClickException(f"Failed to read inputs file: {e}") from e
        if not isinstance(loaded, dict):
            raise click.ClickException("--inputs-file must contain a JSON object")
        inputs = loaded
    elif inputs_json:
        try:
            loaded = json.loads(inputs_json)
        except Exception as e:
            raise click.ClickException(f"Failed to parse --inputs-json: {e}") from e
        if not isinstance(loaded, dict):
            raise click.ClickException("--inputs-json must be a JSON object")
        inputs = loaded

    if trace_dir is None and not no_trace:
        trace_dir = repo_root / ".cyntra" / "logs" / "psn"

    recorder = None if no_trace else TraceRecorder(trace_dir) if trace_dir else None

    runner = SkillRunner()
    try:
        run_result = runner.run(
            skill_id,
            inputs=inputs,
            recorder=recorder,
            workcell_id=workcell_id,
            issue_id=issue_id,
            raise_on_error=True,
        )
    except SkillRunnerError as e:
        raise click.ClickException(str(e)) from e
    except Exception as e:
        raise click.ClickException(f"Skill execution failed: {e}") from e

    payload = {
        "skill_id": run_result.skill_id,
        "success": run_result.success,
        "trace_id": run_result.trace_id,
        "output": run_result.output,
    }

    console.print(json.dumps(payload, indent=2, default=str))
    if not run_result.success:
        raise click.ClickException("Skill returned success=false")

@skills.command(name="test")
@click.argument("skill_id", type=str, required=False)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.option("--trace-dir", type=Path, default=None, help="Write invocation traces to this directory")
@click.option("--strict", is_flag=True, help="Fail if no runnable examples")
@click.pass_context
def skills_test(
    ctx: click.Context,
    skill_id: str | None,
    as_json: bool,
    trace_dir: Path | None,
    strict: bool,
) -> None:
    """Run runnable YAML examples as smoke tests."""
    from cyntra.infra.indexing.path_rules import discover_repo_root
    from cyntra.domain.skills.registry import SkillRegistry
    from cyntra.domain.skills.runner import SkillRunner
    from cyntra.domain.skills.testing import run_skill_tests
    from cyntra.domain.skills.trace import TraceRecorder

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent
    else:
        repo_root = discover_repo_root(Path.cwd())

    if trace_dir is None:
        recorder = None
    else:
        recorder = TraceRecorder(trace_dir)

    registry = SkillRegistry(skills_root=repo_root / "skills")
    runner = SkillRunner(registry=registry)

    skill_ids = [skill_id] if skill_id else registry.all_skill_ids()
    results, total_failures = run_skill_tests(
        skill_ids,
        registry=registry,
        runner=runner,
        recorder=recorder,
        strict=strict,
        workcell_id="cli:skills-test",
        issue_id=None,
    )
    payload_rows = [r.__dict__ for r in results]

    if as_json:
        console.print(
            json.dumps(
                {"count": len(payload_rows), "failures": total_failures, "results": payload_rows},
                indent=2,
            )
        )
        if total_failures:
            raise click.ClickException(f"{total_failures} skill example(s) failed")
        return

    table = Table(title="Skill Tests (examples)")
    table.add_column("skill_id", style="cyan")
    table.add_column("runnable", justify="right")
    table.add_column("passed", justify="right")
    table.add_column("failed", justify="right")
    table.add_column("skipped", justify="right", style="dim")

    for row in payload_rows:
        table.add_row(
            row["skill_id"],
            str(row["runnable"]),
            str(row["passed"]),
            str(row["failed"]),
            str(row["skipped"]),
        )

    console.print(table)
    if total_failures:
        raise click.ClickException(f"{total_failures} skill example(s) failed")


@skills.group()
def traces() -> None:
    """Inspect stored InvocationTraces (from MemoryDB)."""
    pass


@traces.command(name="ls")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.option("--limit", type=int, default=50, show_default=True)
@click.option("--skill-id", type=str, default=None, help="Filter by skill_id")
@click.option(
    "--outcome",
    type=click.Choice(["pass", "fail", "unknown"], case_sensitive=False),
    default=None,
    help="Filter by outcome",
)
@click.pass_context
def traces_ls(
    ctx: click.Context,
    as_json: bool,
    limit: int,
    skill_id: str | None,
    outcome: str | None,
) -> None:
    """List recent InvocationTrace observations."""
    import sqlite3

    from cyntra.infra.indexing.path_rules import discover_repo_root

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent
    else:
        repo_root = discover_repo_root(Path.cwd())

    db_path = repo_root / ".cyntra" / "memory" / "cyntra-mem.db"
    if not db_path.exists():
        raise click.ClickException(f"Memory DB not found: {db_path}")

    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        query = (
            "SELECT id, concept, outcome, created_at, tool_args "
            "FROM observations WHERE type = ?"
        )
        params: list[Any] = ["skill.invocation_trace"]
        if skill_id:
            query += " AND concept = ?"
            params.append(skill_id)
        if outcome:
            if outcome == "unknown":
                query += " AND (outcome IS NULL OR outcome = '')"
            else:
                query += " AND outcome = ?"
                params.append(outcome)
        query += " ORDER BY created_at DESC LIMIT ?"
        params.append(limit)

        rows = conn.execute(query, params).fetchall()
    finally:
        conn.close()

    items: list[dict[str, Any]] = []
    for row in rows:
        tool_args_raw = row["tool_args"]
        trace: dict[str, Any] = {}
        if isinstance(tool_args_raw, str) and tool_args_raw.strip():
            try:
                trace = json.loads(tool_args_raw)
            except Exception:
                trace = {}

        snapshot = (
            trace.get("post_state", {}).get("snapshot")
            if isinstance(trace.get("post_state"), dict)
            else {}
        )
        err_sig = snapshot.get("error_signature") if isinstance(snapshot, dict) else None

        items.append(
            {
                "trace_id": row["id"],
                "skill_id": row["concept"],
                "outcome": row["outcome"] or "unknown",
                "created_at": row["created_at"],
                "workcell_id": trace.get("workcell_id"),
                "issue_id": trace.get("issue_id"),
                "error_signature": err_sig,
            }
        )

    if as_json:
        console.print(json.dumps({"db_path": str(db_path), "count": len(items), "traces": items}, indent=2))
        return

    table = Table(title="Invocation Traces")
    table.add_column("created_at", style="dim")
    table.add_column("trace_id", style="cyan")
    table.add_column("skill_id")
    table.add_column("outcome", justify="right")
    table.add_column("workcell", style="dim")
    table.add_column("issue", style="dim")
    table.add_column("error", style="dim")

    for item in items:
        table.add_row(
            str(item["created_at"])[:19],
            item["trace_id"],
            item["skill_id"] or "-",
            item["outcome"] or "unknown",
            item["workcell_id"] or "-",
            item["issue_id"] or "-",
            (str(item["error_signature"])[:60] if item["error_signature"] else "-"),
        )

    console.print(table)


@traces.command(name="show")
@click.argument("trace_id", type=str)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def traces_show(ctx: click.Context, trace_id: str, as_json: bool) -> None:
    """Show a stored InvocationTrace by trace_id."""
    import sqlite3

    from cyntra.infra.indexing.path_rules import discover_repo_root

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent
    else:
        repo_root = discover_repo_root(Path.cwd())

    db_path = repo_root / ".cyntra" / "memory" / "cyntra-mem.db"
    if not db_path.exists():
        raise click.ClickException(f"Memory DB not found: {db_path}")

    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            "SELECT id, type, concept, outcome, created_at, tool_args, content "
            "FROM observations WHERE id = ?",
            (trace_id,),
        ).fetchone()
    finally:
        conn.close()

    if row is None:
        raise click.ClickException(f"Trace not found: {trace_id}")

    tool_args_raw = row["tool_args"]
    trace_payload: Any = tool_args_raw
    if isinstance(tool_args_raw, str) and tool_args_raw.strip():
        try:
            trace_payload = json.loads(tool_args_raw)
        except Exception:
            trace_payload = tool_args_raw

    payload = {
        "trace_id": row["id"],
        "type": row["type"],
        "skill_id": row["concept"],
        "outcome": row["outcome"] or "unknown",
        "created_at": row["created_at"],
        "content": row["content"],
        "trace": trace_payload,
    }

    console.print(json.dumps(payload, indent=2, default=str))


@skills.group()
def maturity() -> None:
    """Skill maturity utilities (PSN)."""
    pass


@maturity.command(name="ls")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.option("--min-trials", type=int, default=20, show_default=True)
@click.option("--min-score", type=float, default=0.80, show_default=True)
@click.option("--lambda", "lambda_", type=float, default=1.0, show_default=True)
@click.pass_context
def maturity_ls(
    ctx: click.Context,
    as_json: bool,
    min_trials: int,
    min_score: float,
    lambda_: float,
) -> None:
    """List skill maturity scores (from MemoryDB)."""
    from cyntra.infra.indexing.path_rules import discover_repo_root
    from cyntra.cognition.memory.database import MemoryDB
    from cyntra.domain.skills.maturity import SkillMaturity, SkillMaturityStore

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent
    else:
        repo_root = discover_repo_root(Path.cwd())

    db_path = repo_root / ".cyntra" / "memory" / "cyntra-mem.db"
    db = MemoryDB(db_path)

    rows_db = db.get_skill_maturity(limit=10000)
    if not rows_db:
        # One-time best-effort migration from legacy JSON store.
        legacy_path = repo_root / ".cyntra" / "skills" / "maturity.json"
        if legacy_path.exists():
            store = SkillMaturityStore(path=legacy_path)
            legacy = store.load()
            for skill_id, entry in legacy.items():
                db.set_skill_maturity(
                    skill_id,
                    successes=entry.successes,
                    failures=entry.failures,
                )
            rows_db = db.get_skill_maturity(limit=10000)

    rows = []
    for row_db in rows_db:
        skill_id = str(row_db.get("skill_id") or "")
        entry = SkillMaturity(
            successes=int(row_db.get("successes") or 0),
            failures=int(row_db.get("failures") or 0),
        )
        rows.append(
            {
                "skill_id": skill_id,
                "successes": entry.successes,
                "failures": entry.failures,
                "trials": entry.trials,
                "p_hat": entry.p_hat(),
                "uncertainty": entry.uncertainty(),
                "score": entry.score(lambda_=lambda_),
                "is_mature": entry.is_mature(
                    min_trials=min_trials,
                    min_score=min_score,
                    lambda_=lambda_,
                ),
            }
        )

    rows.sort(key=lambda r: (not r["is_mature"], -r["score"], -r["trials"], r["skill_id"]))

    if as_json:
        console.print(
            json.dumps(
                {
                    "db_path": str(db_path),
                    "count": len(rows),
                    "min_trials": min_trials,
                    "min_score": min_score,
                    "lambda": lambda_,
                    "skills": rows,
                },
                indent=2,
            )
        )
        return

    table = Table(title="Skill Maturity (MemoryDB)")
    table.add_column("skill_id", style="cyan")
    table.add_column("trials", justify="right")
    table.add_column("s/f", justify="right")
    table.add_column("score", justify="right")
    table.add_column("mature", justify="right")

    for row in rows:
        table.add_row(
            row["skill_id"],
            str(row["trials"]),
            f'{row["successes"]}/{row["failures"]}',
            f'{row["score"]:.3f}',
            "yes" if row["is_mature"] else "no",
        )

    console.print(table)


@main.group()
def strategy() -> None:
    """Strategy telemetry (profiles, distributions, optimal patterns)."""
    pass


@strategy.command(name="ls")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def strategy_ls(as_json: bool) -> None:
    """List available strategy dimensions for the default rubric."""
    from cyntra.eval.strategy.rubric import CYNTRA_V1_RUBRIC

    dims = [
        {
            "id": d.id,
            "name": d.name,
            "pattern_a": d.pattern_a,
            "pattern_b": d.pattern_b,
            "source": d.source,
        }
        for d in CYNTRA_V1_RUBRIC
    ]

    if as_json:
        console.print(json.dumps({"rubric": CYNTRA_V1_RUBRIC.version, "dimensions": dims}, indent=2))
        return

    table = Table(title=f"Strategy Dimensions ({CYNTRA_V1_RUBRIC.version})")
    table.add_column("id", style="cyan")
    table.add_column("name")
    table.add_column("patterns", style="dim")
    table.add_column("source", style="dim")

    for d in dims:
        table.add_row(
            d["id"],
            d["name"],
            f'{d["pattern_a"]} / {d["pattern_b"]}',
            d["source"],
        )

    console.print(table)


@strategy.command(name="optimal")
@click.option("--toolchain", type=str, default=None, help="Filter by toolchain")
@click.option("--outcome", type=str, default="passed", show_default=True, help="Outcome filter")
@click.option(
    "--min-confidence",
    type=float,
    default=0.5,
    show_default=True,
    help="Minimum dimension confidence",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def strategy_optimal(
    ctx: click.Context,
    toolchain: str | None,
    outcome: str,
    min_confidence: float,
    as_json: bool,
) -> None:
    """Show dataset-wide optimal patterns (most common among successful runs)."""
    from cyntra.cognition.dynamics.transition_db import TransitionDB
    from cyntra.eval.strategy.rubric import CYNTRA_V1_RUBRIC

    from cyntra.core.scheduler.routing import KernelConfig

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        config = KernelConfig.load(config_path)
    else:
        from cyntra.infra.indexing.path_rules import discover_repo_root

        repo_root = discover_repo_root(Path.cwd())
        config = KernelConfig.load(repo_root / ".cyntra" / "config.yaml")
    db_path = config.repo_root / ".cyntra" / "dynamics" / "cyntra.db"
    if not db_path.exists():
        console.print("[dim]No dynamics DB found; run the kernel to collect profiles.[/dim]")
        return

    db = TransitionDB(db_path)
    try:
        optimal = db.get_optimal_strategy_for(
            toolchain=toolchain,
            outcome=outcome,
            min_confidence=min_confidence,
        )
        payload = {
            "rubric_version": CYNTRA_V1_RUBRIC.version,
            "toolchain": toolchain,
            "outcome": outcome,
            "min_confidence": min_confidence,
            "optimal_patterns": optimal,
        }

        if as_json:
            console.print(json.dumps(payload, indent=2, sort_keys=True))
            return

        table = Table(title="Optimal Strategy Patterns")
        table.add_column("dimension_id", style="cyan")
        table.add_column("pattern", style="green")
        table.add_column("name")
        for dim in CYNTRA_V1_RUBRIC:
            pattern = optimal.get(dim.id) or "-"
            table.add_row(dim.id, pattern, dim.name)
        console.print(table)
    finally:
        db.close()


@strategy.command(name="dist")
@click.argument("dimension_id", type=str)
@click.option("--toolchain", type=str, default=None, help="Filter by toolchain")
@click.option("--outcome", type=str, default=None, help="Outcome filter")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def strategy_dist(
    ctx: click.Context,
    dimension_id: str,
    toolchain: str | None,
    outcome: str | None,
    as_json: bool,
) -> None:
    """Show distribution of pattern values for a given dimension."""
    from cyntra.cognition.dynamics.transition_db import TransitionDB
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    db_path = config.repo_root / ".cyntra" / "dynamics" / "cyntra.db"
    if not db_path.exists():
        console.print("[dim]No dynamics DB found; run the kernel to collect profiles.[/dim]")
        return

    db = TransitionDB(db_path)
    try:
        dist = db.get_dimension_distribution(
            dimension_id=dimension_id,
            toolchain=toolchain,
            outcome=outcome,
        )
        payload = {
            "dimension_id": dimension_id,
            "toolchain": toolchain,
            "outcome": outcome,
            "distribution": dist,
        }

        if as_json:
            console.print(json.dumps(payload, indent=2, sort_keys=True))
            return

        table = Table(title=f"Strategy Distribution: {dimension_id}")
        table.add_column("pattern", style="cyan")
        table.add_column("count", justify="right")
        for pattern, count in sorted(dist.items(), key=lambda kv: (-kv[1], kv[0])):
            table.add_row(pattern, str(count))
        console.print(table)
    finally:
        db.close()


@main.group()
def docs() -> None:
    """Documentation + corpus indexing utilities."""
    pass


@docs.group()
def blender() -> None:
    """Blender documentation indexing + search."""
    pass


def _normalize_doc_prefix(prefix: str) -> str:
    p = (prefix or "").strip().lstrip("/")
    if p and not p.endswith("/"):
        p += "/"
    return p


@blender.command(name="build-index")
@click.option(
    "--db-path",
    type=Path,
    default=None,
    help="SQLite path (default: .cyntra/indexes/blender_docs.db)",
)
@click.option(
    "--base-url",
    type=str,
    default=None,
    help="Blender manual base URL (default: https://docs.blender.org/manual/en/dev/)",
)
@click.option("--max-pages", type=int, default=500, show_default=True)
@click.option("--refresh", is_flag=True, help="Refetch even if a page is already indexed")
@click.option(
    "--include-all",
    is_flag=True,
    help="Index all manual pages (ignore default include prefixes)",
)
@click.option("--include-prefix", multiple=True, help="Docname prefix to include (repeatable)")
@click.option("--exclude-prefix", multiple=True, help="Docname prefix to exclude (repeatable)")
@click.option("--chunk-chars", type=int, default=1200, show_default=True)
@click.option("--overlap", type=int, default=150, show_default=True)
@click.option(
    "--embed-provider",
    type=click.Choice(["hash", "sentence_transformers", "sentence-transformers", "st"], case_sensitive=False),
    default="hash",
    show_default=True,
)
@click.option("--embed-model", type=str, default="nomic-ai/nomic-embed-text-v1.5", show_default=True)
@click.option("--embed-dim", type=int, default=256, show_default=True, help="Hash embedding dimension")
@click.option(
    "--sleep",
    "request_sleep_s",
    type=float,
    default=0.0,
    show_default=True,
    help="Sleep between page fetches (seconds)",
)
@click.option(
    "--timeout",
    "request_timeout_s",
    type=float,
    default=20.0,
    show_default=True,
    help="HTTP request timeout (seconds)",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def docs_blender_build_index(
    ctx: click.Context,
    db_path: Path | None,
    base_url: str | None,
    max_pages: int,
    refresh: bool,
    include_all: bool,
    include_prefix: tuple[str, ...],
    exclude_prefix: tuple[str, ...],
    chunk_chars: int,
    overlap: int,
    embed_provider: str,
    embed_model: str,
    embed_dim: int,
    request_sleep_s: float,
    request_timeout_s: float,
    as_json: bool,
) -> None:
    """Build a local Blender manual search index (SQLite + FTS)."""
    from cyntra.infra.indexing.path_rules import discover_repo_root

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent
    else:
        repo_root = discover_repo_root(Path.cwd())

    resolved_db_path = db_path or Path(".cyntra/indexes/blender_docs.db")
    if not resolved_db_path.is_absolute():
        resolved_db_path = (repo_root / resolved_db_path).resolve()

    from cyntra.infra.indexing.blender_docs_index import BlenderDocsIndex, BlenderDocsIndexConfig

    inc = tuple(_normalize_doc_prefix(p) for p in include_prefix if _normalize_doc_prefix(p))
    exc = tuple(_normalize_doc_prefix(p) for p in exclude_prefix if _normalize_doc_prefix(p))

    default_cfg = BlenderDocsIndexConfig()
    cfg = BlenderDocsIndexConfig(
        db_path=resolved_db_path,
        base_url=(base_url or default_cfg.base_url),
        max_pages=int(max_pages),
        include_prefixes=() if include_all else (inc or default_cfg.include_prefixes),
        exclude_prefixes=exc or default_cfg.exclude_prefixes,
        chunk_chars=int(chunk_chars),
        chunk_overlap=int(overlap),
        embed_provider=str(embed_provider).replace("-", "_").lower(),
        embed_model=str(embed_model),
        embed_dim=int(embed_dim),
        request_sleep_s=float(request_sleep_s),
        request_timeout_s=float(request_timeout_s),
    )

    idx = BlenderDocsIndex(config=cfg)
    try:
        result = idx.build(refresh_existing=refresh)
    finally:
        idx.close()

    if as_json:
        console.print(json.dumps(result, indent=2, sort_keys=True))
        return

    console.print(
        f"[green]✓[/green] Blender docs indexed: {result.get('pages_indexed')} page(s), "
        f"{result.get('chunks_indexed')} chunk(s)"
    )
    console.print(f"DB: {result.get('db_path')}")
    if result.get("errors"):
        console.print(f"[yellow]Warnings:[/yellow] {len(result['errors'])} error(s) (see --json)")


@blender.command(name="search")
@click.argument("query", type=str)
@click.option("--db-path", type=Path, default=None, help="SQLite path (default: .cyntra/indexes/blender_docs.db)")
@click.option("--k", type=int, default=5, show_default=True, help="Top K results")
@click.option("--no-embeddings", is_flag=True, help="Disable embedding rerank (FTS only)")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def docs_blender_search(
    ctx: click.Context,
    query: str,
    db_path: Path | None,
    k: int,
    no_embeddings: bool,
    as_json: bool,
) -> None:
    """Search the local Blender manual index."""
    from cyntra.infra.indexing.path_rules import discover_repo_root

    config_path = Path(ctx.obj["config_path"])
    if config_path.exists():
        repo_root = config_path.parent.parent
    else:
        repo_root = discover_repo_root(Path.cwd())

    resolved_db_path = db_path or Path(".cyntra/indexes/blender_docs.db")
    if not resolved_db_path.is_absolute():
        resolved_db_path = (repo_root / resolved_db_path).resolve()

    if not resolved_db_path.exists():
        raise click.ClickException(
            f"Docs index not found: {resolved_db_path} (run `cyntra docs blender build-index` first)"
        )

    from cyntra.infra.indexing.blender_docs_index import BlenderDocsIndex, BlenderDocsIndexConfig

    idx = BlenderDocsIndex(config=BlenderDocsIndexConfig(db_path=resolved_db_path))
    try:
        hits = idx.search(query, top_k=int(k), use_embeddings=not no_embeddings)
        if as_json:
            console.print(
                json.dumps(
                    {
                        "db_path": str(resolved_db_path),
                        "query": query,
                        "count": len(hits),
                        "hits": [h.__dict__ for h in hits],
                    },
                    indent=2,
                    sort_keys=True,
                )
            )
            return

        md = idx.format_hits_markdown(hits)
        if md:
            console.print(md)
        else:
            console.print("[yellow]No hits[/yellow]")
    finally:
        idx.close()


@main.group()
def universe() -> None:
    """Universe tooling (registry + policies + indices)."""
    pass


@universe.command(name="ls")
@click.pass_context
def universe_ls(ctx: click.Context) -> None:
    """List available universes in `universes/*/universe.yaml`."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import list_universe_ids

    config = KernelConfig.load(ctx.obj["config_path"])
    universe_ids = list_universe_ids(config.repo_root)

    if not universe_ids:
        console.print("[yellow]No universes found[/yellow]")
        return

    table = Table(title="Universes")
    table.add_column("universe_id", style="cyan")
    table.add_column("path", style="dim")

    for universe_id in universe_ids:
        table.add_row(universe_id, str((config.repo_root / "universes" / universe_id).as_posix()))

    console.print(table)


@universe.command(name="validate")
@click.argument("universe_id", type=str)
@click.pass_context
def universe_validate(ctx: click.Context, universe_id: str) -> None:
    """Validate universe config and referenced worlds."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe

    config = KernelConfig.load(ctx.obj["config_path"])
    try:
        load_universe(universe_id, repo_root=config.repo_root, validate_worlds=True)
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc
    console.print(f"[green]✓[/green] Universe `{universe_id}` is valid")


@universe.command(name="status")
@click.argument("universe_id", type=str)
@click.pass_context
def universe_status(ctx: click.Context, universe_id: str) -> None:
    """Show a universe summary (worlds + defaults + policies)."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe

    config = KernelConfig.load(ctx.obj["config_path"])
    try:
        universe_cfg = load_universe(universe_id, repo_root=config.repo_root, validate_worlds=False)
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    defaults = universe_cfg.defaults
    policies = universe_cfg.policies

    header = Table.grid(padding=(0, 1))
    header.add_column(style="cyan", justify="right")
    header.add_column()
    header.add_row("universe_id", universe_cfg.universe_id)
    header.add_row("name", universe_cfg.name or "-")
    header.add_row("defaults.swarm_id", str(defaults.get("swarm_id") or "-"))
    header.add_row("defaults.objective_id", str(defaults.get("objective_id") or "-"))
    header.add_row(
        "policies.determinism", json.dumps(policies.get("determinism") or {}, sort_keys=True)
    )
    header.add_row("policies.budgets", json.dumps(policies.get("budgets") or {}, sort_keys=True))

    worlds_table = Table(title="Worlds")
    worlds_table.add_column("world_id", style="cyan")
    worlds_table.add_column("kind")
    worlds_table.add_column("enabled")
    worlds_table.add_column("path", style="dim")

    for world in universe_cfg.worlds:
        enabled = "yes" if world.enabled else "no"
        worlds_table.add_row(world.world_id, world.world_kind, enabled, world.path)

    console.print(header)
    console.print()
    console.print(worlds_table)


@universe.command(name="init")
@click.argument("universe_id", type=str)
@click.option("--template", type=str, default="medica", show_default=True)
@click.pass_context
def universe_init(ctx: click.Context, universe_id: str, template: str) -> None:
    """Initialize a new universe by copying an existing universe as a template."""
    import shutil

    import yaml

    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root
    universes_dir = repo_root / "universes"
    src_dir = universes_dir / template
    dst_dir = universes_dir / universe_id

    if not (src_dir / "universe.yaml").exists():
        raise click.ClickException(f"Template universe not found: {src_dir / 'universe.yaml'}")
    if dst_dir.exists():
        raise click.ClickException(f"Universe already exists: {dst_dir}")

    shutil.copytree(src_dir, dst_dir)

    # Rewrite universe_id (and name if it matches the template).
    universe_path = dst_dir / "universe.yaml"
    raw = yaml.safe_load(universe_path.read_text(encoding="utf-8")) or {}
    if not isinstance(raw, dict):
        raise click.ClickException(f"Invalid universe.yaml after copy: {universe_path}")
    raw["universe_id"] = universe_id
    if raw.get("name") == template:
        raw["name"] = universe_id
    universe_path.write_text(yaml.safe_dump(raw, sort_keys=False), encoding="utf-8")

    try:
        load_universe(universe_id, repo_root=repo_root, validate_worlds=True)
    except UniverseLoadError as exc:
        raise click.ClickException(f"Universe created but validation failed: {exc}") from exc

    console.print(f"[green]✓[/green] Created universe `{universe_id}` from template `{template}`")


@universe.group(name="index")
def universe_index() -> None:
    """Universe-scoped indices (rebuilt from `.cyntra/runs`)."""
    pass


@universe_index.command(name="rebuild")
@click.argument("universe_id", type=str)
@click.option("--output", type=Path, help="Override output runs.jsonl path")
@click.pass_context
def universe_index_rebuild(ctx: click.Context, universe_id: str, output: Path | None) -> None:
    """Rebuild `.cyntra/universes/<id>/index/runs.jsonl` by scanning `.cyntra/runs/`."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe
    from cyntra.eval.universe.index import build_runs_index

    config = KernelConfig.load(ctx.obj["config_path"])
    try:
        load_universe(universe_id, repo_root=config.repo_root, validate_worlds=False)
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    runs_dir = config.kernel_dir / "runs"
    output_path = output
    if output_path is None:
        output_path = config.kernel_dir / "universes" / universe_id / "index" / "runs.jsonl"
    elif not output_path.is_absolute():
        output_path = (config.repo_root / output_path).resolve()

    out_path, count = build_runs_index(
        universe_id=universe_id,
        runs_dir=runs_dir,
        output_path=output_path,
    )
    console.print(f"[green]✓[/green] Wrote {count} run record(s) to {out_path}")


@universe_index.command(name="update")
@click.argument("universe_id", type=str)
@click.option(
    "--run-id", "run_id", type=str, required=True, help="Run directory name under `.cyntra/runs/`"
)
@click.option("--output", type=Path, help="Override output runs.jsonl path")
@click.pass_context
def universe_index_update(
    ctx: click.Context, universe_id: str, run_id: str, output: Path | None
) -> None:
    """Upsert a single run record into `.cyntra/universes/<id>/index/runs.jsonl`."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe
    from cyntra.eval.universe.index import update_runs_index

    config = KernelConfig.load(ctx.obj["config_path"])
    try:
        load_universe(universe_id, repo_root=config.repo_root, validate_worlds=False)
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    runs_dir = config.kernel_dir / "runs"
    output_path = output
    if output_path is None:
        output_path = config.kernel_dir / "universes" / universe_id / "index" / "runs.jsonl"
    elif not output_path.is_absolute():
        output_path = (config.repo_root / output_path).resolve()

    try:
        out_path, changed = update_runs_index(
            universe_id=universe_id,
            runs_dir=runs_dir,
            output_path=output_path,
            run_id=run_id,
        )
    except FileNotFoundError as exc:
        raise click.ClickException(str(exc)) from exc

    if changed:
        console.print(f"[green]✓[/green] Updated {out_path} for run `{run_id}`")
    else:
        console.print(f"[yellow]No changes[/yellow] for run `{run_id}`")


@universe_index.command(name="rebuild-generations")
@click.argument("universe_id", type=str)
@click.option("--output", type=Path, help="Override output generations.jsonl path")
@click.pass_context
def universe_index_rebuild_generations(
    ctx: click.Context, universe_id: str, output: Path | None
) -> None:
    """Rebuild `.cyntra/universes/<id>/index/generations.jsonl` by scanning `.cyntra/runs/`."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe
    from cyntra.eval.universe.generations import build_generations_index

    config = KernelConfig.load(ctx.obj["config_path"])
    try:
        load_universe(universe_id, repo_root=config.repo_root, validate_worlds=False)
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    runs_dir = config.kernel_dir / "runs"
    output_path = output
    if output_path is None:
        output_path = config.kernel_dir / "universes" / universe_id / "index" / "generations.jsonl"
    elif not output_path.is_absolute():
        output_path = (config.repo_root / output_path).resolve()

    out_path, count = build_generations_index(
        universe_id=universe_id,
        runs_dir=runs_dir,
        output_path=output_path,
    )
    console.print(f"[green]✓[/green] Wrote {count} generation record(s) to {out_path}")


@universe.group(name="patterns")
def universe_patterns() -> None:
    """Universe-scoped pattern store (derived from `.cyntra/runs`)."""
    pass


@universe_patterns.command(name="rebuild")
@click.argument("universe_id", type=str)
@click.option("--output", type=Path, help="Override output patterns.jsonl path")
@click.option("--min-frequency", type=int, default=2, show_default=True)
@click.option(
    "--max-evidence", type=int, default=5, show_default=True, help="Max evidence_runs per pattern"
)
@click.pass_context
def universe_patterns_rebuild(
    ctx: click.Context,
    universe_id: str,
    output: Path | None,
    min_frequency: int,
    max_evidence: int,
) -> None:
    """Rebuild `.cyntra/universes/<id>/patterns/patterns.jsonl` by scanning `.cyntra/runs/`."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe
    from cyntra.eval.universe.patterns import build_patterns_store

    config = KernelConfig.load(ctx.obj["config_path"])
    try:
        load_universe(universe_id, repo_root=config.repo_root, validate_worlds=False)
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    runs_dir = config.kernel_dir / "runs"
    output_path = output
    if output_path is None:
        output_path = config.kernel_dir / "universes" / universe_id / "patterns" / "patterns.jsonl"
    elif not output_path.is_absolute():
        output_path = (config.repo_root / output_path).resolve()

    out_path, count = build_patterns_store(
        universe_id=universe_id,
        runs_dir=runs_dir,
        output_path=output_path,
        min_frequency=max(1, int(min_frequency)),
        max_evidence_runs=max(1, int(max_evidence)),
    )
    console.print(f"[green]✓[/green] Wrote {count} pattern record(s) to {out_path}")


@universe.group(name="frontiers")
def universe_frontiers() -> None:
    """Universe-scoped Pareto frontiers (per world)."""
    pass


@universe_frontiers.command(name="rebuild")
@click.argument("universe_id", type=str)
@click.option("--world", "world_id", multiple=True, help="Limit rebuild to a world_id (repeatable)")
@click.option("--output-dir", type=Path, help="Override output frontiers/ directory")
@click.pass_context
def universe_frontiers_rebuild(
    ctx: click.Context,
    universe_id: str,
    world_id: tuple[str, ...],
    output_dir: Path | None,
) -> None:
    """Rebuild `.cyntra/universes/<id>/frontiers/<world_id>.json` files by scanning `.cyntra/runs/`."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe
    from cyntra.eval.universe.frontiers import build_frontiers_store

    config = KernelConfig.load(ctx.obj["config_path"])
    try:
        universe_cfg = load_universe(universe_id, repo_root=config.repo_root, validate_worlds=False)
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    runs_dir = config.kernel_dir / "runs"
    output_path = output_dir
    if output_path is None:
        output_path = config.kernel_dir / "universes" / universe_id / "frontiers"
    elif not output_path.is_absolute():
        output_path = (config.repo_root / output_path).resolve()

    world_ids = list(world_id) if world_id else None
    paths, total_points = build_frontiers_store(
        universe_cfg=universe_cfg,
        runs_dir=runs_dir,
        output_dir=output_path,
        world_ids=world_ids,
    )
    console.print(
        f"[green]✓[/green] Wrote {len(paths)} world frontier file(s) ({total_points} point(s)) to {output_path}"
    )


@main.group()
def world() -> None:
    """World tooling (build pipelines + evaluation)."""
    pass


@main.group()
def playtest() -> None:
    """Playtest tooling (EpisodeTrace + datasets)."""
    pass


@playtest.command(name="run")
@click.option(
    "--world",
    "world_dir",
    type=Path,
    required=True,
    help="Path to world directory (containing world.yaml)",
)
@click.option(
    "--project",
    "project_dir",
    type=Path,
    required=True,
    help="Path to Godot project directory",
)
@click.option(
    "--scene",
    "scene_path",
    type=str,
    default="res://scenes/playtest.tscn",
    help="Godot scene path to load",
)
@click.option(
    "--duration",
    type=float,
    default=60.0,
    help="Episode duration in seconds",
)
@click.option(
    "--fps",
    "capture_fps",
    type=float,
    default=10.0,
    help="Frame capture rate",
)
@click.option(
    "--headless/--no-headless",
    default=True,
    help="Run Godot in headless mode",
)
@click.option(
    "--seed",
    type=int,
    default=42,
    help="Random seed for reproducibility",
)
@click.option(
    "--output",
    "output_dir",
    type=Path,
    default=None,
    help="Output directory for episode traces",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def playtest_run(
    world_dir: Path,
    project_dir: Path,
    scene_path: str,
    duration: float,
    capture_fps: float,
    headless: bool,
    seed: int,
    output_dir: Path | None,
    as_json: bool,
) -> None:
    """Run a single playtest episode and capture an EpisodeTrace."""
    from cyntra.eval.playtest.runner import PlaytestConfig, PlaytestRunner

    config = PlaytestConfig(
        world_dir=world_dir,
        project_dir=project_dir,
        scene_path=scene_path,
        duration_s=duration,
        capture_fps=capture_fps,
        headless=headless,
        seed=seed,
        output_dir=output_dir,
    )

    runner = PlaytestRunner(config)
    result = runner.run()

    if as_json:
        output = {
            "success": result.success,
            "episode_id": result.episode_id,
            "output_dir": str(result.output_dir),
            "trace_path": str(result.trace_path) if result.trace_path else None,
            "duration_s": result.duration_s,
            "frame_count": result.frame_count,
            "gate_results": result.gate_results,
            "errors": result.errors,
            "warnings": result.warnings,
        }
        console.print_json(data=output)
    else:
        status = "[green]PASS[/green]" if result.success else "[red]FAIL[/red]"
        console.print(f"\n[bold]Episode:[/bold] {result.episode_id}")
        console.print(f"[bold]Status:[/bold] {status}")
        console.print(f"[bold]Duration:[/bold] {result.duration_s:.1f}s")
        console.print(f"[bold]Frames:[/bold] {result.frame_count}")
        console.print(f"[bold]Output:[/bold] {result.output_dir}")

        if result.gate_results:
            console.print("\n[bold]Gates:[/bold]")
            for gate in result.gate_results:
                gate_status = "[green]pass[/green]" if gate["result"] == "pass" else "[red]fail[/red]"
                console.print(f"  {gate['gate_id']}: {gate_status} (score: {gate.get('score', 0):.2f})")

        if result.errors:
            console.print("\n[bold red]Errors:[/bold red]")
            for err in result.errors:
                console.print(f"  - {err}")

        if result.warnings:
            console.print("\n[bold yellow]Warnings:[/bold yellow]")
            for warn in result.warnings:
                console.print(f"  - {warn}")


@playtest.command(name="batch")
@click.option(
    "--world",
    "world_dir",
    type=Path,
    required=True,
    help="Path to world directory (containing world.yaml)",
)
@click.option(
    "--project",
    "project_dir",
    type=Path,
    required=True,
    help="Path to Godot project directory",
)
@click.option(
    "--scene",
    "scene_path",
    type=str,
    default="res://scenes/playtest.tscn",
    help="Godot scene path to load",
)
@click.option(
    "--episodes",
    "num_episodes",
    type=int,
    default=10,
    help="Number of episodes to run",
)
@click.option(
    "--duration",
    type=float,
    default=60.0,
    help="Episode duration in seconds",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def playtest_batch(
    world_dir: Path,
    project_dir: Path,
    scene_path: str,
    num_episodes: int,
    duration: float,
    as_json: bool,
) -> None:
    """Run a batch of playtest episodes for statistical analysis."""
    from cyntra.eval.playtest.runner import BatchPlaytestRunner

    runner = BatchPlaytestRunner(
        world_dir=world_dir,
        project_dir=project_dir,
        scene_path=scene_path,
        num_episodes=num_episodes,
        duration_s=duration,
    )

    results = runner.run()
    summary = runner.summarize(results)

    if as_json:
        console.print_json(data=summary)
    else:
        console.print(f"\n[bold]Batch Playtest Summary[/bold]")
        console.print(f"Episodes: {summary['total_episodes']}")
        console.print(f"Passed: [green]{summary['passed']}[/green] / Failed: [red]{summary['failed']}[/red]")
        console.print(f"Pass Rate: {summary['pass_rate']:.1%}")
        console.print(f"Total Frames: {summary['total_frames']}")
        console.print(f"Mean Duration: {summary['mean_duration_s']:.1f}s")

        if summary.get("gate_stats"):
            console.print("\n[bold]Gate Statistics:[/bold]")
            for gate_id, stats in summary["gate_stats"].items():
                console.print(f"  {gate_id}: pass={stats['pass']} fail={stats['fail']} skip={stats['skip']}")


@playtest.command(name="evaluate")
@click.option(
    "--trace",
    "trace_path",
    type=Path,
    required=True,
    help="Path to episode trace.json",
)
@click.option(
    "--critics",
    type=str,
    default="all",
    help="Comma-separated list of critics to run (traversability,physics_sanity,training_readiness,coverage) or 'all'",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def playtest_evaluate(
    trace_path: Path,
    critics: str,
    as_json: bool,
) -> None:
    """Evaluate an episode trace with quality critics."""
    from cyntra.eval.critics.episode import (
        CoverageCritic,
        EpisodeCriticRunner,
        PhysicsSanityCritic,
        TrainingReadinessCritic,
        TraversabilityCritic,
    )

    if not trace_path.exists():
        console.print(f"[red]Error:[/red] Trace file not found: {trace_path}")
        raise SystemExit(1)

    if critics == "all":
        runner = EpisodeCriticRunner()
        results = runner.run_all(trace_path)
    else:
        critic_map = {
            "traversability": TraversabilityCritic(),
            "physics_sanity": PhysicsSanityCritic(),
            "training_readiness": TrainingReadinessCritic(),
            "coverage": CoverageCritic(),
        }
        selected = [c.strip() for c in critics.split(",")]
        results = {"critics": {}}
        all_passed = True
        total_score = 0.0

        for name in selected:
            if name in critic_map:
                result = critic_map[name].evaluate(trace_path)
                results["critics"][name] = result.to_dict()
                total_score += result.score
                if not result.passed:
                    all_passed = False

        results["overall_passed"] = all_passed
        results["overall_score"] = total_score / len(selected) if selected else 0

    if as_json:
        console.print_json(data=results)
    else:
        status = "[green]PASS[/green]" if results["overall_passed"] else "[red]FAIL[/red]"
        console.print(f"\n[bold]Episode Evaluation:[/bold] {status}")
        console.print(f"[bold]Overall Score:[/bold] {results['overall_score']:.2f}")

        for critic_name, critic_result in results["critics"].items():
            critic_status = "[green]pass[/green]" if critic_result["passed"] else "[red]fail[/red]"
            console.print(f"\n[bold]{critic_name}:[/bold] {critic_status} (score: {critic_result['score']:.2f})")

            if critic_result["issues"]:
                for issue in critic_result["issues"]:
                    console.print(f"  [red]✗[/red] {issue}")

            if critic_result["warnings"]:
                for warn in critic_result["warnings"]:
                    console.print(f"  [yellow]⚠[/yellow] {warn}")

            # Show key metrics
            metrics = critic_result.get("metrics", {})
            if metrics:
                console.print("  [dim]Metrics:[/dim]")
                for key, value in list(metrics.items())[:5]:
                    if isinstance(value, float):
                        console.print(f"    {key}: {value:.2f}")
                    else:
                        console.print(f"    {key}: {value}")


@playtest.command(name="ingest")
@click.option(
    "--episode-dir",
    type=Path,
    default=None,
    help="EpisodeTrace directory (e.g. .cyntra/playtest/episodes/<episode_id>).",
)
@click.option(
    "--trace",
    "trace_path",
    type=Path,
    default=None,
    help="Deprecated: legacy playtest trace path (use --episode-dir or episode.json).",
)
@click.option(
    "--db-path",
    type=Path,
    default=Path(".cyntra/memory/cyntra-mem.db"),
    show_default=True,
    help="SQLite memory DB path (Membox tables are created inside this DB).",
)
@click.option(
    "--memory-dir",
    type=Path,
    default=None,
    help="Deprecated: use --db-path; maps to <memory-dir>/cyntra-mem.db.",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def playtest_ingest(
    episode_dir: Path | None,
    trace_path: Path | None,
    db_path: Path,
    memory_dir: Path | None,
    as_json: bool,
) -> None:
    """Ingest an EpisodeTrace directory into the Membox memory system."""
    from cyntra.infra.indexing.path_rules import discover_repo_root
    from cyntra.cognition.memory.membox.integration import MemboxKernelBridge
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig

    if episode_dir is None and trace_path is None:
        raise click.ClickException("Provide --episode-dir (preferred) or --trace")

    if memory_dir is not None:
        console.print("[yellow]Warning:[/yellow] --memory-dir is deprecated; use --db-path instead.")
        db_path = memory_dir / "cyntra-mem.db"

    try:
        repo_root = discover_repo_root(Path.cwd())
    except Exception:
        repo_root = Path.cwd()

    resolved_db = db_path if db_path.is_absolute() else (repo_root / db_path).resolve()

    resolved_episode_dir: Path | None = None
    if episode_dir is not None:
        resolved_episode_dir = episode_dir
    elif trace_path is not None:
        console.print("[yellow]Warning:[/yellow] --trace is deprecated; use --episode-dir instead.")
        if trace_path.is_dir():
            resolved_episode_dir = trace_path
        elif trace_path.is_file():
            if trace_path.name in {"episode.json", "episode_v1.json", "playtest_results.json"}:
                resolved_episode_dir = trace_path.parent
            else:
                raise click.ClickException(
                    "Legacy trace.json ingestion is deprecated; provide an EpisodeTrace directory instead."
                )

    if resolved_episode_dir is None:
        raise click.ClickException("Unable to resolve EpisodeTrace directory.")

    if not resolved_episode_dir.is_absolute():
        resolved_episode_dir = (repo_root / resolved_episode_dir).resolve()

    if not resolved_episode_dir.exists():
        raise click.ClickException(f"EpisodeTrace directory not found: {resolved_episode_dir}")

    events_path = resolved_episode_dir / "events.jsonl"
    episode_v1 = resolved_episode_dir / "episode_v1.json"
    if not events_path.exists() and not episode_v1.exists():
        raise click.ClickException(
            "EpisodeTrace is missing events.jsonl or episode_v1.json; nothing to ingest."
        )

    store = MemboxStore(config=MemboxStoreConfig(db_path=resolved_db))
    try:
        bridge = MemboxKernelBridge(store=store)
        result = bridge.ingest_episode_dir_sync(resolved_episode_dir, timeout_s=60.0)
    finally:
        store.close()

    result_payload = {"episode_dir": str(resolved_episode_dir), "db_path": str(resolved_db), **result}
    if as_json:
        console.print(json.dumps(result_payload, indent=2, sort_keys=True))
        return

    console.print(f"[green]✓[/green] Ingested EpisodeTrace: {resolved_episode_dir}")
    console.print(f"[dim]DB:[/dim] {resolved_db}")
    console.print(json.dumps(result, indent=2, sort_keys=True))


@playtest.command(name="convert-monet-logs")
@click.option("--log-file", type=Path, default=None, help="Path to a Monet-NitroGen JSONL log file.")
@click.option(
    "--log-dir",
    type=Path,
    default=None,
    help="Directory containing Monet-NitroGen JSONL logs (session_*.jsonl).",
)
@click.option(
    "--output-root",
    type=Path,
    default=Path(".cyntra/playtest/episodes"),
    show_default=True,
    help="EpisodeTrace output root (episode directories will be created here).",
)
@click.option("--episode-id", type=str, default=None, help="Force episode_id (single log only).")
@click.option(
    "--goal",
    type=str,
    default="Monet-NitroGen offline session",
    show_default=True,
    help="Goal description to embed in EpisodeTrace.",
)
@click.option("--seed", type=int, default=0, show_default=True, help="Seed value for EpisodeTrace.")
@click.option("--world-id", type=str, default=None, help="World id to embed in EpisodeTrace.")
@click.option("--run-id", type=str, default=None, help="Run id to embed in EpisodeTrace.")
@click.option(
    "--policy-provider",
    type=str,
    default="monet-nitrogen",
    show_default=True,
    help="Policy provider name to record in EpisodeTrace.",
)
@click.option(
    "--policy-kind",
    type=str,
    default="unknown",
    show_default=True,
    help="Policy kind to record in EpisodeTrace.",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def playtest_convert_monet_logs(
    log_file: Path | None,
    log_dir: Path | None,
    output_root: Path,
    episode_id: str | None,
    goal: str,
    seed: int,
    world_id: str | None,
    run_id: str | None,
    policy_provider: str,
    policy_kind: str,
    as_json: bool,
) -> None:
    """Convert Monet-NitroGen JSONL logs into EpisodeTrace directories."""
    from cyntra.infra.indexing.path_rules import discover_repo_root
    from cyntra.eval.playtest.monet_log_converter import (
        MonetLogConversionError,
        convert_monet_logs,
    )

    if not log_file and not log_dir:
        raise click.ClickException("Provide --log-file or --log-dir")

    if log_file and log_dir:
        raise click.ClickException("Use only one of --log-file or --log-dir")

    log_paths: list[Path] = []
    if log_file:
        if not log_file.exists():
            raise click.ClickException(f"Log file not found: {log_file}")
        log_paths = [log_file]
    else:
        if not log_dir.exists():
            raise click.ClickException(f"Log directory not found: {log_dir}")
        log_paths = sorted(log_dir.glob("*.jsonl"))
        if not log_paths:
            raise click.ClickException(f"No .jsonl logs found in {log_dir}")

    try:
        repo_root = discover_repo_root(Path.cwd())
    except Exception:
        repo_root = Path.cwd()

    resolved_output_root = (
        output_root if output_root.is_absolute() else (repo_root / output_root).resolve()
    )
    resolved_output_root.mkdir(parents=True, exist_ok=True)

    try:
        results = convert_monet_logs(
            log_paths=log_paths,
            output_root=resolved_output_root,
            goal=goal,
            seed=seed,
            policy_provider=policy_provider,
            policy_kind=policy_kind,
            world_id=world_id,
            run_id=run_id,
            episode_id=episode_id,
        )
    except MonetLogConversionError as exc:
        raise click.ClickException(str(exc)) from exc

    payload = {
        "output_root": str(resolved_output_root),
        "count": len(results),
        "episodes": [
            {
                "log_path": str(r.log_path),
                "episode_id": r.episode_id,
                "episode_dir": str(r.episode_dir),
                "events_written": r.events_written,
                "frames_processed": r.frames_processed,
                "total_playtime_seconds": r.total_playtime_seconds,
            }
            for r in results
        ],
    }

    if as_json:
        console.print(json.dumps(payload, indent=2, sort_keys=True))
        return

    console.print(f"[green]✓[/green] Wrote {len(results)} EpisodeTrace entry(s)")
    for episode in payload["episodes"]:
        console.print(
            f"  - {episode['episode_id']} -> {episode['episode_dir']} "
            f"(events: {episode['events_written']})"
        )

@playtest.command(name="curriculum")
@click.option(
    "--world",
    "world_dir",
    type=Path,
    required=True,
    help="Path to world directory (containing world.yaml)",
)
@click.option(
    "--max-iterations",
    type=int,
    default=10,
    help="Maximum curriculum iterations",
)
@click.option(
    "--target-pass-rate",
    type=float,
    default=0.8,
    help="Target gate pass rate (0.0-1.0)",
)
@click.option(
    "--mutation-strength",
    type=float,
    default=0.2,
    help="Mutation strength (0.0-1.0)",
)
@click.option(
    "--seed",
    type=int,
    default=42,
    help="Random seed for reproducibility",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def playtest_curriculum(
    world_dir: Path,
    max_iterations: int,
    target_pass_rate: float,
    mutation_strength: float,
    seed: int,
    as_json: bool,
) -> None:
    """Run curriculum optimization loop to tune world parameters.

    The "Digital Red Queen" - iteratively adjusts world parameters
    based on playtest failures until target pass rate is achieved.
    """
    from cyntra.eval.playtest.curriculum import CurriculumConfig, CurriculumLoop

    if not world_dir.exists():
        console.print(f"[red]Error:[/red] World directory not found: {world_dir}")
        raise SystemExit(1)

    config = CurriculumConfig(
        max_iterations=max_iterations,
        target_pass_rate=target_pass_rate,
        mutation_strength=mutation_strength,
        seed=seed,
    )

    loop = CurriculumLoop(world_dir, config)

    if not as_json:
        console.print(f"\n[bold]Curriculum Loop[/bold]")
        console.print(f"World: {world_dir}")
        console.print(f"Max iterations: {max_iterations}")
        console.print(f"Target pass rate: {target_pass_rate:.0%}")
        console.print(f"Mutation strength: {mutation_strength}")

    try:
        loop.run()
    except Exception as e:
        console.print(f"[red]Error running curriculum:[/red] {e}")
        raise SystemExit(1)

    summary = loop.summarize()
    report_path = loop.save_report()

    if as_json:
        summary["report_path"] = str(report_path)
        console.print_json(data=summary)
    else:
        console.print(f"\n[bold]Results:[/bold]")
        console.print(f"  Iterations: {summary['iterations']}")
        console.print(f"  Success: {'[green]Yes[/green]' if summary['success'] else '[yellow]No[/yellow]'}")
        console.print(f"  Final score: {summary['final_score']:.1%}")
        console.print(f"  Total mutations: {summary['total_mutations']}")

        if summary.get('score_progression'):
            scores = summary['score_progression']
            console.print(f"\n[bold]Score Progression:[/bold]")
            for i, score in enumerate(scores):
                bar = '█' * int(score * 20) + '░' * (20 - int(score * 20))
                console.print(f"  {i+1}: [{bar}] {score:.1%}")

        console.print(f"\n[bold]Report:[/bold] {report_path}")


@playtest.command(name="loop")
@click.option(
    "--world",
    "world_dir",
    type=Path,
    required=True,
    help="World directory with world.yaml config",
)
@click.option(
    "--project",
    "project_dir",
    type=Path,
    required=True,
    help="Godot project directory",
)
@click.option(
    "--scene",
    "scene_path",
    type=str,
    required=True,
    help="Scene path (res://scenes/Main.tscn)",
)
@click.option(
    "--episodes-per-batch",
    type=int,
    default=10,
    help="Episodes to collect per batch",
)
@click.option(
    "--train-after",
    "train_after_episodes",
    type=int,
    default=50,
    help="Train model after N episodes",
)
@click.option(
    "--duration",
    "episode_duration_s",
    type=float,
    default=60.0,
    help="Episode duration in seconds",
)
@click.option(
    "--max-cycles",
    type=int,
    default=0,
    help="Max cycles (0=unlimited)",
)
@click.option(
    "--policy-server",
    type=str,
    default=None,
    help="Policy server endpoint for hot-reload (host:port)",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def playtest_loop(
    world_dir: Path,
    project_dir: Path,
    scene_path: str,
    episodes_per_batch: int,
    train_after_episodes: int,
    episode_duration_s: float,
    max_cycles: int,
    policy_server: str | None,
    as_json: bool,
) -> None:
    """Run autonomous playtest loop (collect → train → deploy).

    Closes the loop between data collection and model training:
    - Collects episodes in batches via headless Godot
    - Packages episodes into temporal datasets
    - Trains world model on collected data
    - Detects loss plateaus to trigger more data collection
    - Hot-reloads policy to inference server
    """
    import asyncio
    from cyntra.eval.playtest.autonomous_loop import AutonomousPlaytestLoop, LoopConfig

    if not world_dir.exists():
        console.print(f"[red]Error:[/red] World directory not found: {world_dir}")
        raise SystemExit(1)

    if not project_dir.exists():
        console.print(f"[red]Error:[/red] Project directory not found: {project_dir}")
        raise SystemExit(1)

    config = LoopConfig(
        world_dir=world_dir,
        project_dir=project_dir,
        scene_path=scene_path,
        episodes_per_batch=episodes_per_batch,
        train_after_episodes=train_after_episodes,
        episode_duration_s=episode_duration_s,
        max_cycles=max_cycles,
        policy_server_endpoint=policy_server,
    )

    def on_metrics(metrics):
        if not as_json:
            console.print(
                f"  Frames: {metrics.total_frames:,} "
                f"({metrics.frames_per_hour:.0f}/hr) | "
                f"Loss: {metrics.current_loss:.4f} "
                f"(best: {metrics.best_loss:.4f})"
            )

    loop = AutonomousPlaytestLoop(config, on_metrics=on_metrics)

    if not as_json:
        console.print(f"\n[bold]Autonomous Playtest Loop[/bold]")
        console.print(f"World: {world_dir}")
        console.print(f"Episodes per batch: {episodes_per_batch}")
        console.print(f"Train after: {train_after_episodes} episodes")
        if max_cycles > 0:
            console.print(f"Max cycles: {max_cycles}")
        console.print()

    try:
        asyncio.run(loop.run())
    except KeyboardInterrupt:
        console.print("\n[yellow]Loop interrupted[/yellow]")
        loop.stop()

    status = loop.get_status()

    if as_json:
        console.print_json(data=status)
    else:
        console.print(f"\n[bold]Final Status:[/bold]")
        console.print(f"  Cycles: {status['cycle']}")
        console.print(f"  Episodes: {status['metrics']['total_episodes']}")
        console.print(f"  Frames: {status['metrics']['total_frames']:,}")
        console.print(f"  Transitions: {status['metrics']['total_transitions']:,}")
        console.print(f"  Best loss: {status['metrics']['best_loss']:.4f}")
        console.print(f"  Policy updates: {status['metrics']['policy_updates']}")


@playtest.command(name="render-temporal")
@click.option(
    "--run",
    "source_run_dir",
    type=Path,
    required=True,
    help="World build run dir (expects manifest.json and world/*.glb)",
)
@click.option(
    "--world",
    "world_ref",
    type=str,
    default=None,
    help="World id or path to world directory/world.yaml (default: inferred from run manifest)",
)
@click.option(
    "--episode-id",
    type=str,
    default=None,
    help="Episode id under .cyntra/playtest/episodes/<episode_id>/",
)
@click.option(
    "--episode-dir",
    type=Path,
    default=None,
    help="Path to episode directory containing poses.jsonl",
)
@click.option(
    "--poses",
    "poses_path",
    type=Path,
    default=None,
    help="Override: path to PointWorld poses JSONL (default: <episode_dir>/poses.jsonl)",
)
@click.option(
    "--trajectory-space",
    type=click.Choice(["godot", "blender"]),
    default=None,
    help="Coordinate space of poses.jsonl (default: godot for EpisodeTrace, else blender)",
)
@click.option(
    "--intrinsics",
    "intrinsics_path",
    type=Path,
    default=None,
    help="Camera intrinsics JSON path (episode.json or intrinsics.json); used to match the playtest camera",
)
@click.option(
    "--out",
    "output_dir",
    type=Path,
    default=None,
    help="Output directory (default: .cyntra/datasets/pointworld_temporal/<world>/<episode>/<ts>)",
)
@click.option(
    "--lighting-preset",
    type=str,
    default=None,
    help="Lighting preset name from fab/lookdev/presets (e.g. material_preview)",
)
@click.option(
    "--include-video",
    is_flag=True,
    help="Encode video.mp4 (requires ffmpeg) and include it in the dataset zip",
)
@click.option(
    "--hashes",
    "include_file_hashes",
    is_flag=True,
    help="Include per-file sha256 in the dataset manifest",
)
@click.option(
    "--validate-poses/--no-validate-poses",
    default=True,
    show_default=True,
    help="Validate poses.jsonl against the PointWorld trajectory schema",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def playtest_render_temporal(
    ctx: click.Context,
    source_run_dir: Path,
    world_ref: str | None,
    episode_id: str | None,
    episode_dir: Path | None,
    poses_path: Path | None,
    trajectory_space: str | None,
    intrinsics_path: Path | None,
    output_dir: Path | None,
    lighting_preset: str | None,
    include_video: bool,
    include_file_hashes: bool,
    validate_poses: bool,
    as_json: bool,
) -> None:
    """Render a PointWorld temporal dataset from a playtest episode trajectory."""
    import contextlib
    import shutil

    import jsonschema

    from cyntra.fab.render import load_lighting_preset
    from cyntra.fab.stage_executor import StageExecutor
    from cyntra.fab.world_config import load_world_config
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root

    resolved_source_run_dir = (
        source_run_dir.resolve()
        if source_run_dir.is_absolute()
        else (repo_root / source_run_dir).resolve()
    )

    source_manifest_path = resolved_source_run_dir / "manifest.json"
    if not source_manifest_path.exists():
        raise click.ClickException(f"Run manifest not found: {source_manifest_path}")

    try:
        source_manifest = json.loads(source_manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise click.ClickException(f"Failed to parse run manifest: {source_manifest_path} ({exc})")

    world_id = str(source_manifest.get("world_id") or "").strip()
    if not world_id:
        raise click.ClickException(f"Run manifest missing world_id: {source_manifest_path}")

    resolved_world_path: Path
    if world_ref:
        candidate = Path(world_ref)
        if not candidate.is_absolute():
            candidate = (repo_root / candidate).resolve()
        if candidate.exists():
            resolved_world_path = candidate
        else:
            resolved_world_path = (repo_root / "fab" / "worlds" / world_ref / "world.yaml").resolve()
    else:
        resolved_world_path = (repo_root / "fab" / "worlds" / world_id / "world.yaml").resolve()

    world_yaml = resolved_world_path
    if world_yaml.is_dir():
        world_yaml = world_yaml / "world.yaml"
    if not world_yaml.exists():
        raise click.ClickException(f"World config not found: {world_yaml}")

    world_config = load_world_config(world_yaml)
    stage = world_config.get_stage("render_temporal")
    if not stage:
        raise click.ClickException(f"World has no render_temporal stage: {world_yaml}")

    resolved_episode_dir: Path | None = None
    if episode_dir is not None:
        resolved_episode_dir = (
            episode_dir.resolve() if episode_dir.is_absolute() else (repo_root / episode_dir).resolve()
        )
    elif episode_id:
        resolved_episode_dir = (config.kernel_dir / "playtest" / "episodes" / episode_id).resolve()

    resolved_poses_path = poses_path
    if resolved_poses_path is not None:
        resolved_poses_path = (
            resolved_poses_path.resolve()
            if resolved_poses_path.is_absolute()
            else (repo_root / resolved_poses_path).resolve()
        )
    elif resolved_episode_dir is not None:
        resolved_poses_path = resolved_episode_dir / "poses.jsonl"

    if not resolved_poses_path or not resolved_poses_path.exists():
        raise click.ClickException(f"poses.jsonl not found: {resolved_poses_path}")

    inferred_episode_id = episode_id
    if inferred_episode_id is None and resolved_episode_dir is not None:
        inferred_episode_id = resolved_episode_dir.name

    resolved_intrinsics_path: Path | None = None
    if intrinsics_path is not None:
        resolved_intrinsics_path = (
            intrinsics_path.resolve()
            if intrinsics_path.is_absolute()
            else (repo_root / intrinsics_path).resolve()
        )

    episode_metadata: dict[str, Any] | None = None
    episode_camera: dict[str, Any] = {}
    if resolved_episode_dir is not None:
        episode_json = resolved_episode_dir / "episode.json"
        if episode_json.exists() and resolved_intrinsics_path is None:
            resolved_intrinsics_path = episode_json
        if episode_json.exists():
            with contextlib.suppress(Exception):
                episode_metadata = json.loads(episode_json.read_text(encoding="utf-8"))
                episode_camera = episode_metadata.get("camera") or {}

    pointworld_intrinsics: dict[str, Any] | None = None
    render_resolution: list[int] | None = None
    if resolved_intrinsics_path is not None and resolved_intrinsics_path.exists():
        try:
            intrinsics_payload = json.loads(resolved_intrinsics_path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise click.ClickException(
                f"Failed to parse intrinsics JSON: {resolved_intrinsics_path} ({exc})"
            )

        if isinstance(intrinsics_payload, dict) and isinstance(intrinsics_payload.get("camera"), dict):
            intrinsics_payload = intrinsics_payload["camera"]
        if isinstance(intrinsics_payload, dict) and isinstance(intrinsics_payload.get("intrinsics"), dict):
            intrinsics_payload = intrinsics_payload["intrinsics"]

        if isinstance(intrinsics_payload, dict):
            pointworld_intrinsics = intrinsics_payload
            if isinstance(intrinsics_payload.get("width"), int) and isinstance(intrinsics_payload.get("height"), int):
                render_resolution = [intrinsics_payload["width"], intrinsics_payload["height"]]

    if render_resolution is None:
        resolution = episode_camera.get("resolution")
        if isinstance(resolution, list) and len(resolution) == 2:
            with contextlib.suppress(Exception):
                render_resolution = [int(resolution[0]), int(resolution[1])]

    if pointworld_intrinsics is not None:
        intrinsics_schema_path = (
            repo_root / "kernel" / "schemas" / "playtest" / "pointworld-camera-intrinsics.schema.json"
        )
        if intrinsics_schema_path.exists():
            schema = json.loads(intrinsics_schema_path.read_text(encoding="utf-8"))
            validator = jsonschema.Draft7Validator(schema)
            errors = [err.message for err in validator.iter_errors(pointworld_intrinsics)]
            if errors:
                detail = "\n".join(f"- {e}" for e in errors[:10])
                raise click.ClickException(
                    f"Camera intrinsics schema validation failed ({resolved_intrinsics_path}):\n{detail}"
                )

    if trajectory_space is None:
        trajectory_space = "godot" if resolved_episode_dir is not None else "blender"

    schema_path = repo_root / "kernel" / "schemas" / "playtest" / "pointworld-trajectory-frame.schema.json"
    if validate_poses:
        if not schema_path.exists():
            raise click.ClickException(f"Pose schema not found: {schema_path}")
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        validator = jsonschema.Draft7Validator(schema)

        errors: list[str] = []
        with resolved_poses_path.open("r", encoding="utf-8") as handle:
            for line_no, line in enumerate(handle, start=1):
                line = line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except Exception as exc:
                    errors.append(f"line {line_no}: invalid json ({exc})")
                    if len(errors) >= 10:
                        break
                    continue
                for err in validator.iter_errors(record):
                    errors.append(f"line {line_no}: {err.message}")
                    if len(errors) >= 10:
                        break
                if len(errors) >= 10:
                    break

        if errors:
            detail = "\n".join(f"- {e}" for e in errors)
            raise click.ClickException(f"poses.jsonl schema validation failed:\n{detail}")

    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    resolved_output_dir = output_dir
    if resolved_output_dir is None:
        resolved_output_dir = (
            config.kernel_dir
            / "datasets"
            / "pointworld_temporal"
            / world_id
            / (inferred_episode_id or "episode_unknown")
            / timestamp
        )
    elif not resolved_output_dir.is_absolute():
        resolved_output_dir = (repo_root / resolved_output_dir).resolve()
    else:
        resolved_output_dir = resolved_output_dir.resolve()

    resolved_output_dir.mkdir(parents=True, exist_ok=True)

    if resolved_episode_dir is not None:
        temporal_metadata_dir = resolved_output_dir / "render" / "temporal" / "metadata"
        temporal_metadata_dir.mkdir(parents=True, exist_ok=True)

        for name in ("actions.jsonl", "states.jsonl"):
            src = resolved_episode_dir / name
            if not src.exists():
                continue
            dst = temporal_metadata_dir / name
            with contextlib.suppress(Exception):
                if dst.exists():
                    dst.unlink()
            shutil.copy2(src, dst)

    source_world_dir = resolved_source_run_dir / "world"
    if not source_world_dir.exists():
        raise click.ClickException(f"Run missing world/ dir: {source_world_dir}")

    source_glb = source_world_dir / f"{world_id}.glb"
    if not source_glb.exists():
        glbs = sorted(source_world_dir.glob("*.glb"))
        source_glb = glbs[0] if glbs else source_glb

    if not source_glb.exists():
        raise click.ClickException(f"No GLB found under: {source_world_dir}")

    dest_world_dir = resolved_output_dir / "world"
    dest_world_dir.mkdir(parents=True, exist_ok=True)
    dest_glb = dest_world_dir / f"{world_id}.glb"
    if dest_glb.exists():
        dest_glb.unlink()
    try:
        rel_target = source_glb
        with contextlib.suppress(Exception):
            rel_target = source_glb.relative_to(resolved_output_dir)
        dest_glb.symlink_to(rel_target)
    except Exception:
        shutil.copy2(source_glb, dest_glb)

    determinism = source_manifest.get("determinism")
    if not isinstance(determinism, dict):
        determinism = {}
    determinism = dict(determinism)
    determinism.setdefault("seed", int(determinism.get("seed") or 42))
    determinism.setdefault("cycles_seed", int(determinism.get("cycles_seed") or determinism["seed"]))

    dataset_run_id = f"playtest_temporal_{world_id}_{timestamp}"

    class _ManifestStub:
        def __init__(self, data: dict[str, Any]):
            self.data = data

        def get_run_id(self) -> str:
            return str(self.data.get("run_id") or "unknown")

        def to_dict(self) -> dict[str, Any]:
            return self.data

    manifest_stub = _ManifestStub(
        {
            "schema_version": "cyntra.playtest.temporal_dataset_run.v1",
            "created_at": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            "world_id": world_id,
            "run_id": dataset_run_id,
            "determinism": determinism,
            "parameters": {
                "source_run_dir": str(resolved_source_run_dir),
                "episode_id": inferred_episode_id,
                "poses_path": str(resolved_poses_path),
                "world_glb": str(source_glb),
                "lighting_preset": lighting_preset,
            },
        }
    )

    lighting_cfg: dict[str, Any] = {}
    if lighting_preset:
        preset_data = load_lighting_preset(lighting_preset)
        lighting_cfg = {
            "preset": lighting_preset,
            "preset_data": preset_data,
        }

        hdri_cfg = preset_data.get("hdri")
        if isinstance(hdri_cfg, dict):
            name = hdri_cfg.get("name")
            if isinstance(name, str) and name.strip():
                lighting_cfg["hdri"] = name.strip()
            strength = hdri_cfg.get("strength")
            if isinstance(strength, (int, float)):
                lighting_cfg["hdri_strength"] = float(strength)
            rotation = hdri_cfg.get("rotation_deg")
            if isinstance(rotation, (int, float)):
                lighting_cfg["hdri_rotation_deg"] = float(rotation)
        elif isinstance(hdri_cfg, str) and hdri_cfg.strip():
            lighting_cfg["hdri"] = hdri_cfg.strip()

    stage_params = {
        "render_temporal": {
            "mode": "trajectory",
            "trajectory_path": str(resolved_poses_path),
            "trajectory_space": trajectory_space,
            **({"intrinsics": pointworld_intrinsics} if pointworld_intrinsics is not None else {}),
            **({"render": {"resolution": render_resolution}} if render_resolution else {}),
            "video": {"enabled": bool(include_video)},
            "package": {
                "enabled": True,
                "dataset_name": f"{world_id}_{inferred_episode_id}" if inferred_episode_id else world_id,
                "include_file_hashes": bool(include_file_hashes),
                "include_video": bool(include_video),
            },
            **({"lighting": lighting_cfg} if lighting_cfg else {}),
        }
    }

    stage_dir = resolved_output_dir / "stages" / "render_temporal"
    stage_dir.mkdir(parents=True, exist_ok=True)

    executor = StageExecutor(world_config, manifest_stub)
    result = executor.execute_blender_stage(
        stage=stage,
        run_dir=resolved_output_dir,
        stage_dir=stage_dir,
        inputs={},
        params=stage_params,
    )

    dataset_package = (result.get("metadata") or {}).get("dataset_package") or {}
    zip_path = str(dataset_package.get("zip_path") or "")
    manifest_path = str(dataset_package.get("manifest_path") or "")
    log_path = resolved_output_dir / "logs" / "render_temporal.log"

    # Convenience: link/copy artifacts to the run root.
    for src_str, dest_name in [
        (zip_path, "temporal_dataset.zip"),
        (manifest_path, "temporal_dataset_manifest.json"),
    ]:
        if not src_str:
            continue
        src = Path(src_str)
        if not src.exists():
            continue
        dest = resolved_output_dir / dest_name
        with contextlib.suppress(Exception):
            if dest.exists() or dest.is_symlink():
                dest.unlink()
        try:
            dest.symlink_to(src.relative_to(resolved_output_dir))
        except Exception:
            with contextlib.suppress(Exception):
                shutil.copy2(src, dest)

    payload = {
        "success": bool(result.get("success")),
        "world_id": world_id,
        "episode_id": inferred_episode_id,
        "poses_path": str(resolved_poses_path),
        "output_dir": str(resolved_output_dir),
        "temporal_dir": (result.get("metadata") or {}).get("temporal_dir"),
        "dataset_zip": zip_path or None,
        "dataset_manifest": manifest_path or None,
        "log_path": str(log_path) if log_path.exists() else None,
        "errors": result.get("errors") or [],
    }

    if as_json:
        console.print(json.dumps(payload, indent=2))
        ctx.exit(0 if payload["success"] else 1)

    if payload["success"]:
        console.print(f"[green]✓[/green] Temporal dataset ready: {payload['dataset_zip']}")
        return

    console.print(f"[red]✗[/red] Temporal render failed (see {log_path})")
    for err in payload["errors"]:
        console.print(f"  - {err}")
    ctx.exit(1)


@playtest.command(name="index-temporal")
@click.option(
    "--root",
    "dataset_root",
    type=Path,
    default=None,
    help="Dataset root dir (default: .cyntra/datasets/pointworld_temporal)",
)
@click.option(
    "--out",
    "output_path",
    type=Path,
    default=None,
    help="Output index path (default: <root>/temporal_dataset_index.jsonl)",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def playtest_index_temporal(
    ctx: click.Context,
    dataset_root: Path | None,
    output_path: Path | None,
    as_json: bool,
) -> None:
    """Index temporal_dataset.zip artifacts under a root directory."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.playtest.temporal_dataset import build_temporal_dataset_index

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root

    resolved_root = dataset_root
    if resolved_root is None:
        resolved_root = (config.kernel_dir / "datasets" / "pointworld_temporal").resolve()
    elif not resolved_root.is_absolute():
        resolved_root = (repo_root / resolved_root).resolve()
    else:
        resolved_root = resolved_root.resolve()

    resolved_out = output_path
    if resolved_out is not None:
        resolved_out = resolved_out.resolve() if resolved_out.is_absolute() else (repo_root / resolved_out).resolve()

    index_path = build_temporal_dataset_index(resolved_root, output_path=resolved_out)
    count = sum(1 for _ in index_path.open("r", encoding="utf-8"))

    payload = {
        "success": True,
        "dataset_root": str(resolved_root),
        "index_path": str(index_path),
        "entry_count": count,
    }

    if as_json:
        console.print(json.dumps(payload, indent=2))
        return

    console.print(f"[green]✓[/green] Indexed {count} dataset(s): {index_path}")


# =============================================================================
# Strategy Analytics
# =============================================================================


@main.group()
def strategy() -> None:
    """Strategy telemetry analytics."""
    pass


@strategy.command(name="stats")
@click.option("--toolchain", type=str, help="Filter by toolchain")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def strategy_stats(ctx: click.Context, toolchain: str | None, as_json: bool) -> None:
    """Show strategy profile statistics."""
    from cyntra.cognition.dynamics.transition_db import TransitionDB
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.strategy import CYNTRA_V1_RUBRIC

    config = KernelConfig.load(ctx.obj["config_path"])
    db_path = config.repo_root / ".cyntra" / "dynamics" / "cyntra.db"

    if not db_path.exists():
        console.print("[yellow]No dynamics database found[/yellow]")
        return

    db = TransitionDB(db_path)
    total = db.profile_count()
    success_profiles = db.get_profiles(toolchain=toolchain, outcome="success", limit=1000)
    failed_profiles = db.get_profiles(toolchain=toolchain, outcome="failed", limit=1000)

    if as_json:
        result = {
            "total_profiles": total,
            "success_count": len(success_profiles),
            "failed_count": len(failed_profiles),
            "dimensions": {},
        }
        for dim in CYNTRA_V1_RUBRIC:
            dist = db.get_dimension_distribution(dim.id, toolchain=toolchain)
            if dist:
                result["dimensions"][dim.id] = dist
        console.print(json.dumps(result, indent=2))
        db.conn.close()
        return

    console.print(f"\n[bold]Strategy Profile Statistics[/bold]")
    console.print(f"Total Profiles: {total}")
    console.print(f"Successful: {len(success_profiles)}")
    console.print(f"Failed: {len(failed_profiles)}")
    if toolchain:
        console.print(f"Filtered by: {toolchain}")
    console.print()

    table = Table(title="Dimension Distributions (Success)")
    table.add_column("Dimension", style="cyan")
    table.add_column("Pattern A", style="green")
    table.add_column("Count A")
    table.add_column("Pattern B", style="yellow")
    table.add_column("Count B")

    for dim in CYNTRA_V1_RUBRIC:
        dist = db.get_dimension_distribution(dim.id, toolchain=toolchain, outcome="success")
        if dist:
            count_a = dist.get(dim.pattern_a, 0)
            count_b = dist.get(dim.pattern_b, 0)
            table.add_row(dim.name, dim.pattern_a, str(count_a), dim.pattern_b, str(count_b))

    console.print(table)
    db.conn.close()


@strategy.command(name="list")
@click.option("--toolchain", type=str, help="Filter by toolchain")
@click.option("--outcome", type=click.Choice(["success", "failed"]), help="Filter by outcome")
@click.option("--limit", type=int, default=20, help="Max profiles to show")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def strategy_list(
    ctx: click.Context,
    toolchain: str | None,
    outcome: str | None,
    limit: int,
    as_json: bool,
) -> None:
    """List recent strategy profiles."""
    from cyntra.cognition.dynamics.transition_db import TransitionDB
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    db_path = config.repo_root / ".cyntra" / "dynamics" / "cyntra.db"

    if not db_path.exists():
        console.print("[yellow]No dynamics database found[/yellow]")
        return

    db = TransitionDB(db_path)
    profiles = db.get_profiles(toolchain=toolchain, outcome=outcome, limit=limit)

    if as_json:
        console.print(json.dumps(profiles, indent=2, default=str))
        db.conn.close()
        return

    if not profiles:
        console.print("[dim]No profiles found[/dim]")
        db.conn.close()
        return

    table = Table(title=f"Strategy Profiles (last {len(profiles)})")
    table.add_column("ID", style="dim", max_width=12)
    table.add_column("Workcell", style="cyan", max_width=20)
    table.add_column("Toolchain")
    table.add_column("Outcome", style="green")
    table.add_column("Method")
    table.add_column("Dims")
    table.add_column("Time", style="dim")

    for p in profiles:
        profile_id = str(p.get("profile_id", ""))[:12]
        workcell_id = str(p.get("workcell_id", ""))[:20]
        tc = p.get("toolchain", "")
        out = p.get("outcome", "")
        method = p.get("extraction_method", "")
        dim_count = len(p.get("dimensions", {})) if isinstance(p.get("dimensions"), dict) else 0
        timestamp = str(p.get("created_at", ""))[:19]
        outcome_style = "[green]" if out == "success" else "[red]"
        table.add_row(profile_id, workcell_id, tc, f"{outcome_style}{out}[/]", method, str(dim_count), timestamp)

    console.print(table)
    db.conn.close()


@strategy.command(name="optimal")
@click.option("--toolchain", type=str, help="Filter by toolchain")
@click.option("--min-confidence", type=float, default=0.5, help="Minimum confidence threshold")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def strategy_optimal(
    ctx: click.Context,
    toolchain: str | None,
    min_confidence: float,
    as_json: bool,
) -> None:
    """Show optimal strategy patterns based on successful executions."""
    from cyntra.cognition.dynamics.transition_db import TransitionDB
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.strategy import CYNTRA_V1_RUBRIC

    config = KernelConfig.load(ctx.obj["config_path"])
    db_path = config.repo_root / ".cyntra" / "dynamics" / "cyntra.db"

    if not db_path.exists():
        console.print("[yellow]No dynamics database found[/yellow]")
        return

    db = TransitionDB(db_path)
    optimal = db.get_optimal_strategy_for(toolchain=toolchain, outcome="success", min_confidence=min_confidence)

    if as_json:
        console.print(json.dumps(optimal, indent=2))
        db.conn.close()
        return

    if not optimal:
        console.print("[dim]No optimal patterns found (need more data)[/dim]")
        db.conn.close()
        return

    console.print(f"\n[bold]Optimal Strategy Patterns[/bold]")
    if toolchain:
        console.print(f"Toolchain: {toolchain}")
    console.print(f"Min Confidence: {min_confidence}")
    console.print()

    table = Table(title="Recommended Patterns")
    table.add_column("Dimension", style="cyan")
    table.add_column("Optimal Pattern", style="green")
    table.add_column("Description")

    for dim in CYNTRA_V1_RUBRIC:
        if dim.id in optimal:
            pattern = optimal[dim.id]
            desc = dim.description_a if pattern == dim.pattern_a else dim.description_b
            table.add_row(dim.name, pattern, desc[:50] + "..." if len(desc) > 50 else desc)

    console.print(table)
    patterns = [optimal.get(d.id, "?") for d in CYNTRA_V1_RUBRIC]
    console.print(f"\n[dim]Compact: {', '.join(patterns)}[/dim]")
    db.conn.close()


@strategy.command(name="rubric")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def strategy_rubric(as_json: bool) -> None:
    """Show the strategy rubric dimensions."""
    from cyntra.eval.strategy import CYNTRA_V1_RUBRIC

    if as_json:
        console.print(json.dumps(CYNTRA_V1_RUBRIC.to_dict(), indent=2))
        return

    console.print(f"\n[bold]Cyntra Strategy Rubric v1[/bold]")
    console.print(f"Dimensions: {len(CYNTRA_V1_RUBRIC.dimensions)}\n")

    table = Table(title="Strategy Dimensions")
    table.add_column("#", style="dim")
    table.add_column("ID", style="cyan")
    table.add_column("Name")
    table.add_column("Pattern A", style="green")
    table.add_column("Pattern B", style="yellow")
    table.add_column("Source", style="dim")

    for i, dim in enumerate(CYNTRA_V1_RUBRIC, 1):
        table.add_row(str(i), dim.id, dim.name, dim.pattern_a, dim.pattern_b, dim.source)

    console.print(table)


def _parse_param_overrides(raw: tuple[str, ...]) -> dict[str, object]:
    overrides: dict[str, object] = {}
    for item in raw:
        if "=" not in item:
            raise click.ClickException(f"Invalid --param (expected key=value): {item}")
        key, value = item.split("=", 1)
        key = key.strip()
        if not key:
            raise click.ClickException(f"Invalid --param key: {item}")
        parsed: object = value
        try:
            parsed = json.loads(value)
        except Exception:
            parsed = value
        overrides[key] = parsed
    return overrides


@world.command(name="build")
@click.option("--universe", type=str, help="Universe context (universes/<id>)")
@click.option(
    "--world",
    "world_ref",
    required=True,
    help="World id (if --universe) or path to world directory/world.yaml",
)
@click.option("--seed", type=int, help="Override seed (default: world determinism seed)")
@click.option(
    "--output", type=Path, help="Run output dir (default: .cyntra/runs/world_<id>_seed<seed>_<ts>)"
)
@click.option("--param", multiple=True, help="Parameter override (key=value, supports JSON values)")
@click.option(
    "--temporal-trajectory",
    type=Path,
    help="Path to PointWorld camera poses JSONL (sets render_temporal.trajectory_path)",
)
@click.option("--until", type=str, help="Stop after this stage (for incremental builds)")
@click.option(
    "--prune-intermediates", is_flag=True, help="Delete intermediate stage dirs after use"
)
@click.option(
    "--cloud", is_flag=True, help="Upload outputs to cloud storage after build"
)
@click.option(
    "--project-id", type=str, help="Project ID for cloud sync (required with --cloud)"
)
@click.pass_context
def world_build(
    ctx: click.Context,
    universe: str | None,
    world_ref: str,
    seed: int | None,
    output: Path | None,
    param: tuple[str, ...],
    temporal_trajectory: Path | None,
    until: str | None,
    prune_intermediates: bool,
    cloud: bool,
    project_id: str | None,
) -> None:
    """Build a world pipeline and write artifacts under `.cyntra/runs/`."""
    import os
    from contextlib import contextmanager

    from cyntra.fab.world_config import load_world_config
    from cyntra.fab.world_runner import run_world
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root

    resolved_world_path: Path
    resolved_world_id: str | None = None
    objective_id: str | None = None
    swarm_id: str | None = None
    universe_cfg = None

    if universe:
        from cyntra.eval.universe import UniverseLoadError, load_universe

        try:
            universe_cfg = load_universe(universe, repo_root=repo_root, validate_worlds=False)
        except UniverseLoadError as exc:
            raise click.ClickException(str(exc)) from exc

        world = universe_cfg.get_world(world_ref)
        if world is not None:
            resolved_world_id = world.world_id
            resolved_world_path = world.resolved_path(repo_root)
        else:
            resolved_world_path = (
                (repo_root / world_ref).resolve()
                if not Path(world_ref).is_absolute()
                else Path(world_ref).resolve()
            )

        defaults = universe_cfg.defaults
        objective_id = str(defaults.get("objective_id") or "") or None
        swarm_id = str(defaults.get("swarm_id") or "") or None
    else:
        resolved_world_path = (
            (repo_root / world_ref).resolve()
            if not Path(world_ref).is_absolute()
            else Path(world_ref).resolve()
        )

    # Validate / load world config (also resolves world_id).
    world_config = load_world_config(resolved_world_path)
    if resolved_world_id is None:
        resolved_world_id = world_config.world_id

    resolved_seed = seed
    if resolved_seed is None:
        resolved_seed = int(world_config.get_determinism_config().get("seed", 42))

    run_dir = output
    if run_dir is None:
        timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        run_dir = (
            config.kernel_dir
            / "runs"
            / f"world_{resolved_world_id}_seed{resolved_seed}_{timestamp}"
        )
    elif not run_dir.is_absolute():
        run_dir = (repo_root / run_dir).resolve()

    if universe:
        from cyntra.eval.universe import RunContext, write_run_context

        write_run_context(
            run_dir,
            RunContext(
                universe_id=universe,
                world_id=resolved_world_id,
                objective_id=objective_id,
                swarm_id=swarm_id,
                issue_id=None,
            ),
        )

    overrides = _parse_param_overrides(param)
    if temporal_trajectory is not None:
        if "render_temporal.trajectory_path" in overrides:
            raise click.ClickException(
                "Conflicting overrides: use either --temporal-trajectory or --param render_temporal.trajectory_path=..."
            )

        resolved = (
            temporal_trajectory.resolve()
            if temporal_trajectory.is_absolute()
            else (repo_root / temporal_trajectory).resolve()
        )
        if not resolved.exists():
            raise click.ClickException(f"Temporal trajectory not found: {resolved}")
        overrides["render_temporal.trajectory_path"] = str(resolved)
    env_overrides: dict[str, str] = {}
    if universe_cfg is not None:
        from cyntra.eval.universe.policy import universe_env_overrides

        env_overrides = universe_env_overrides(universe_cfg)

    @contextmanager
    def _temporary_env(overrides: dict[str, str]):
        if not overrides:
            yield
            return
        previous = {k: os.environ.get(k) for k in overrides}
        try:
            os.environ.update(overrides)
            yield
        finally:
            for key, prior in previous.items():
                if prior is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = prior

    cloud_urls: dict[str, str] = {}

    with _temporary_env(env_overrides):
        if cloud:
            import asyncio

            from cyntra.infra.cloud import CloudManager
            from cyntra.infra.cloud.config import load_cloud_config
            from cyntra.fab.world_runner import run_world_with_cloud

            cloud_config = load_cloud_config(ctx.obj["config_path"])
            if not cloud_config.is_configured:
                raise click.ClickException(
                    "Cloud not configured. Set CYNTRA_BFF_URL and SUPABASE_URL/SUPABASE_SERVICE_KEY "
                    "environment variables or configure in .cyntra/config.yaml"
                )

            cloud_manager = CloudManager(cloud_config)

            async def _run_with_cloud() -> tuple[bool, dict[str, str]]:
                async with cloud_manager:
                    return await run_world_with_cloud(
                        world_path=resolved_world_path,
                        output_dir=run_dir,
                        cloud=cloud_manager,
                        project_id=project_id,
                        seed=resolved_seed,
                        param_overrides=overrides,
                        until_stage=until,
                        prune_intermediates=prune_intermediates,
                    )

            success, cloud_urls = asyncio.run(_run_with_cloud())
        else:
            success = run_world(
                world_path=resolved_world_path,
                output_dir=run_dir,
                seed=resolved_seed,
                param_overrides=overrides,
                until_stage=until,
                prune_intermediates=prune_intermediates,
            )

    if not success:
        raise click.ClickException(f"World build failed (see {run_dir})")

    # Best-effort: update universe-scoped frontiers for this world.
    if universe_cfg is not None:
        try:
            (run_dir.resolve()).relative_to((config.kernel_dir / "runs").resolve())
        except Exception:
            pass
        else:
            try:
                from cyntra.eval.universe.frontiers import build_world_frontiers

                build_world_frontiers(
                    universe_cfg=universe_cfg,
                    runs_dir=config.kernel_dir / "runs",
                    output_dir=config.kernel_dir
                    / "universes"
                    / universe_cfg.universe_id
                    / "frontiers",
                    world_id=resolved_world_id,
                )
            except Exception:
                # Frontier export must never fail the build.
                pass

    console.print(f"[green]✓[/green] World build complete: {run_dir}")

    if cloud_urls:
        console.print(f"[blue]☁[/blue] Uploaded {len(cloud_urls)} file(s) to cloud storage")


@main.group()
def dynamics() -> None:
    """Dynamics tooling (states + transitions)."""
    pass


def _collect_dirs(base: Path | None) -> list[Path]:
    if not base or not base.exists():
        return []
    return [p for p in base.iterdir() if p.is_dir()]


def _run_dynamics_ingest(
    *,
    config_path: Path,
    db_path: Path | None,
    workcells_dir: Path | None,
    archives_dir: Path | None,
    limit: int | None,
) -> tuple[int, int, Path] | None:
    from cyntra.cognition.dynamics.transition_db import TransitionDB
    from cyntra.cognition.dynamics.transition_logger import build_transitions
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(config_path)
    resolved_db_path = db_path or (config.kernel_dir / "dynamics" / "dynamics.sqlite")

    resolved_workcells = workcells_dir or config.workcells_dir
    resolved_archives = archives_dir or config.archives_dir

    sources = _collect_dirs(resolved_workcells) + _collect_dirs(resolved_archives)
    if limit:
        sources = sources[:limit]

    if not sources:
        return None

    db_handle = TransitionDB(resolved_db_path)
    transitions_written = 0
    processed = 0

    for path in sources:
        transitions = build_transitions(path)
        if not transitions:
            continue
        transitions_written += db_handle.insert_transitions(transitions)
        processed += 1

    db_handle.close()
    return processed, transitions_written, resolved_db_path


@dynamics.command(name="ingest")
@click.option("--db", type=Path, help="Path to dynamics sqlite DB")
@click.option("--workcells", type=Path, help="Path to workcells directory")
@click.option("--archives", type=Path, help="Path to archives directory")
@click.option("--limit", type=int, help="Limit number of workcells processed")
@click.pass_context
def dynamics_ingest(
    ctx: click.Context,
    db: Path | None,
    workcells: Path | None,
    archives: Path | None,
    limit: int | None,
) -> None:
    """Ingest workcell telemetry into the dynamics DB."""
    result = _run_dynamics_ingest(
        config_path=ctx.obj["config_path"],
        db_path=db,
        workcells_dir=workcells,
        archives_dir=archives,
        limit=limit,
    )

    if not result:
        console.print("[yellow]No workcells or archives found[/yellow]")
        return

    processed, transitions_written, db_path = result

    console.print(
        f"[green]✓[/green] Ingested {processed} workcells "
        f"({transitions_written} transitions) into {db_path}"
    )


@dynamics.command(name="stats")
@click.option("--db", type=Path, help="Path to dynamics sqlite DB")
@click.option("--limit", type=int, default=20, help="Max transitions to show")
@click.pass_context
def dynamics_stats(ctx: click.Context, db: Path | None, limit: int) -> None:
    """Show transition counts and probabilities."""
    from cyntra.cognition.dynamics.transition_db import TransitionDB
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    db_path = db or (config.kernel_dir / "dynamics" / "dynamics.sqlite")

    if not db_path.exists():
        console.print(f"[yellow]No dynamics DB found at {db_path}[/yellow]")
        return

    db_handle = TransitionDB(db_path)
    rows = db_handle.transition_probabilities(limit=limit)
    db_handle.close()

    if not rows:
        console.print("[dim]No transitions recorded yet[/dim]")
        return

    table = Table(title="Transition Probabilities")
    table.add_column("From", style="cyan")
    table.add_column("To", style="cyan")
    table.add_column("Count", justify="right")
    table.add_column("P(to|from)", justify="right")

    for row in rows:
        table.add_row(
            row.get("from_state", "-"),
            row.get("to_state", "-"),
            str(row.get("count", 0)),
            f"{row.get('probability', 0):.3f}",
        )

    console.print(table)


@dynamics.command(name="report")
@click.option("--db", type=Path, help="Path to dynamics sqlite DB")
@click.option("--output", type=Path, help="Output report path")
@click.option("--alpha", type=float, default=1.0, show_default=True, help="Smoothing alpha")
@click.option(
    "--action-low", type=float, default=0.1, show_default=True, help="Low action threshold"
)
@click.option(
    "--delta-v-low", type=float, default=0.05, show_default=True, help="Low delta-V threshold"
)
@click.option("--ingest", is_flag=True, help="Ingest workcells before reporting")
@click.pass_context
def dynamics_report(
    ctx: click.Context,
    db: Path | None,
    output: Path | None,
    alpha: float,
    action_low: float,
    delta_v_low: float,
    ingest: bool,
) -> None:
    """Generate a dynamics report (potential + action)."""
    from cyntra.cognition.dynamics.report import write_report
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    db_path = db or (config.kernel_dir / "dynamics" / "dynamics.sqlite")
    output_path = output or (config.kernel_dir / "dynamics" / "dynamics_report.json")

    if ingest:
        result = _run_dynamics_ingest(
            config_path=ctx.obj["config_path"],
            db_path=db_path,
            workcells_dir=None,
            archives_dir=None,
            limit=None,
        )
        if result:
            processed, transitions_written, db_path = result
            console.print(
                f"[green]✓[/green] Ingested {processed} workcells "
                f"({transitions_written} transitions) into {db_path}"
            )
        else:
            console.print("[yellow]No workcells or archives found[/yellow]")
            return

    if not db_path.exists():
        console.print(
            f"[yellow]No dynamics DB found at {db_path}[/yellow]\n"
            "[dim]Run `cyntra dynamics ingest` or re-run with --ingest.[/dim]"
        )
        return

    write_report(
        db_path,
        output_path,
        smoothing_alpha=alpha,
        action_low=action_low,
        delta_v_low=delta_v_low,
    )
    console.print(f"[green]✓[/green] Wrote dynamics report to {output_path}")


class _EvolveDispatchGroup(click.Group):
    """Allow `cyntra evolve --universe ...` to coexist with `cyntra evolve <subcommand> ...`.

    Click groups treat unknown tokens as potential subcommands. With
    `ignore_unknown_options=True`, flags like `--universe` become "unknown args"
    and Click will try to resolve them as a subcommand name, raising
    `NoSuchCommand`.

    This group treats leading flag-style args as "no subcommand", allowing the
    callback to parse world evolution flags via argparse.
    """

    def parse_args(self, ctx: click.Context, args: list[str]) -> list[str]:  # type: ignore[override]
        super().parse_args(ctx, args)

        # If the "subcommand slot" is actually an unknown flag (because we
        # intentionally accept unknown options), treat it as "no subcommand"
        # and pass all tokens through to the callback in `ctx.args`.
        if not self.chain and getattr(ctx, "_protected_args", None):
            protected = list(ctx._protected_args)  # type: ignore[attr-defined]
            if protected and str(protected[0]).startswith("-"):
                ctx.args = [*protected, *ctx.args]
                ctx._protected_args = []  # type: ignore[attr-defined]

        return ctx.args


@main.group(
    cls=_EvolveDispatchGroup,
    invoke_without_command=True,
    context_settings={"ignore_unknown_options": True, "allow_extra_args": True},
)
@click.pass_context
def evolve(ctx: click.Context) -> None:
    """Evolution loops (Universe worlds + prompt evolution labs)."""
    if ctx.invoked_subcommand is not None:
        return

    if not ctx.args:
        console.print(ctx.get_help())
        return

    import argparse

    parser = argparse.ArgumentParser(prog="cyntra evolve", exit_on_error=False)
    parser.add_argument("--universe", required=True, help="Universe id (universes/<id>)")
    parser.add_argument("--world", required=True, help="World id (from universe registry)")
    parser.add_argument(
        "--objective-id",
        "--objective",
        dest="objective_id",
        help="Objective id (defaults from universe)",
    )
    parser.add_argument(
        "--swarm-id", "--swarm", dest="swarm_id", help="Swarm id (defaults from universe)"
    )
    parser.add_argument("--generations", type=int, default=3)
    parser.add_argument(
        "--population", dest="population_size", type=int, help="Population size override"
    )
    parser.add_argument("--seed", type=int, help="Deterministic seed (mutations + world seed)")
    parser.add_argument("--output", type=Path, help="Output evolve run directory")
    parser.add_argument(
        "--reuse-candidates",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Reuse existing candidate runs if present",
    )

    try:
        args = parser.parse_args(ctx.args)
    except Exception as exc:
        raise click.ClickException(str(exc)) from exc

    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.eval.universe import UniverseLoadError, load_universe
    from cyntra.eval.universe.evolve_world import evolve_world

    config = KernelConfig.load(ctx.obj["config_path"])

    try:
        universe_cfg = load_universe(
            args.universe, repo_root=config.repo_root, validate_worlds=False
        )
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    defaults = universe_cfg.defaults
    resolved_objective = args.objective_id or str(defaults.get("objective_id") or "") or None
    resolved_swarm = args.swarm_id or str(defaults.get("swarm_id") or "") or None

    if not resolved_objective:
        raise click.ClickException(
            "No objective id specified and universe has no defaults.objective_id"
        )
    if not resolved_swarm:
        raise click.ClickException("No swarm id specified and universe has no defaults.swarm_id")

    output_dir = args.output
    if output_dir is None:
        timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        output_dir = config.kernel_dir / "runs" / f"evolve_world_{args.world}_{timestamp}"
    elif not output_dir.is_absolute():
        output_dir = (config.repo_root / output_dir).resolve()

    try:
        result = evolve_world(
            universe_cfg=universe_cfg,
            repo_root=config.repo_root,
            kernel_dir=config.kernel_dir,
            world_id=args.world,
            objective_id=resolved_objective,
            swarm_id=resolved_swarm,
            generations=args.generations,
            population_size=args.population_size,
            seed=args.seed,
            output_dir=output_dir,
            reuse_existing_candidates=args.reuse_candidates,
        )
    except UniverseLoadError as exc:
        raise click.ClickException(str(exc)) from exc

    console.print(f"[green]✓[/green] World evolution complete: {output_dir}")
    selected = None
    if isinstance(result, dict):
        history = result.get("history")
        if isinstance(history, list) and history:
            last = history[-1] if isinstance(history[-1], dict) else {}
            if isinstance(last, dict):
                selected = last.get("selected_run_id")
    if isinstance(selected, str) and selected:
        console.print(f"[dim]Selected:[/dim] {selected}")

    # Best-effort: refresh universe-scoped indices/frontiers.
    try:
        from cyntra.eval.universe.frontiers import build_world_frontiers

        build_world_frontiers(
            universe_cfg=universe_cfg,
            runs_dir=config.kernel_dir / "runs",
            output_dir=config.kernel_dir / "universes" / universe_cfg.universe_id / "frontiers",
            world_id=args.world,
        )
    except Exception:
        pass

    try:
        from cyntra.eval.universe.generations import build_generations_index

        build_generations_index(
            universe_id=universe_cfg.universe_id,
            runs_dir=config.kernel_dir / "runs",
            output_path=config.kernel_dir
            / "universes"
            / universe_cfg.universe_id
            / "index"
            / "generations.jsonl",
        )
    except Exception:
        pass

    try:
        from cyntra.eval.universe.index import update_runs_index

        runs_dir = config.kernel_dir / "runs"
        runs_index = (
            config.kernel_dir / "universes" / universe_cfg.universe_id / "index" / "runs.jsonl"
        )
        update_runs_index(
            universe_id=universe_cfg.universe_id,
            runs_dir=runs_dir,
            output_path=runs_index,
            run_id=output_dir.name,
        )

        candidate_ids: set[str] = set()
        if isinstance(result, dict):
            history = result.get("history")
            if isinstance(history, list):
                for entry in history:
                    if not isinstance(entry, dict):
                        continue
                    candidates = entry.get("candidates")
                    if not isinstance(candidates, list):
                        continue
                    for cand in candidates:
                        if not isinstance(cand, dict):
                            continue
                        rid = cand.get("run_id")
                        if isinstance(rid, str) and rid:
                            candidate_ids.add(rid)

        for run_id in sorted(candidate_ids):
            update_runs_index(
                universe_id=universe_cfg.universe_id,
                runs_dir=runs_dir,
                output_path=runs_index,
                run_id=run_id,
            )
    except Exception:
        pass


@main.group()
def bench() -> None:
    """End-to-end bench suites (runs through `cyntra run`)."""
    pass


@main.group()
def immersa() -> None:
    """Immersa tooling (assets + presentations)."""
    pass


@immersa.command(name="generate")
@click.option("--repo", type=Path, default=Path("."), show_default=True, help="Repo root")
@click.option("--deck-id", default="cyntra_latest", show_default=True, help="Presentation ID")
@click.option("--title", default="Cyntra Latest", show_default=True, help="Presentation title")
@click.option("--limit", type=int, help="Limit number of assets")
@click.option(
    "--include-outora/--no-include-outora",
    default=True,
    show_default=True,
    help="Include `fab/assets/**/*.glb`",
)
@click.option(
    "--include-runs/--no-include-runs",
    default=True,
    show_default=True,
    help="Include `.cyntra/runs/**/artifacts/**/*.glb`",
)
@click.option("--output", type=Path, help="Override output JSON path")
def immersa_generate(
    repo: Path,
    deck_id: str,
    title: str,
    limit: int | None,
    include_outora: bool,
    include_runs: bool,
    output: Path | None,
) -> None:
    """Generate an Immersa presentation from GLB assets in the repo."""
    from cyntra.domain.immersa.generator import generate_deck, scan_glb_assets, write_deck_json

    repo_root = repo.resolve()
    output_path = output
    if output_path is not None and not output_path.is_absolute():
        output_path = (repo_root / output_path).resolve()

    assets = scan_glb_assets(repo_root, include_outora=include_outora, include_runs=include_runs)
    if limit is not None:
        assets = assets[:limit]

    deck = generate_deck(assets, deck_id=deck_id, title=title)
    out_path = write_deck_json(repo_root, deck_id=deck_id, deck=deck, output=output_path)
    console.print(f"[green]✓[/green] Wrote {out_path} ({len(assets)} assets)")


@immersa.command(name="watch")
@click.option("--repo", type=Path, default=Path("."), show_default=True, help="Repo root")
@click.option("--deck-id", default="cyntra_latest", show_default=True, help="Presentation ID")
@click.option("--title", default="Cyntra Latest", show_default=True, help="Presentation title")
@click.option("--poll-seconds", type=float, default=2.0, show_default=True)
@click.option("--limit", type=int, help="Limit number of assets")
@click.option(
    "--include-outora/--no-include-outora",
    default=True,
    show_default=True,
    help="Include `fab/assets/**/*.glb`",
)
@click.option(
    "--include-runs/--no-include-runs",
    default=True,
    show_default=True,
    help="Include `.cyntra/runs/**/artifacts/**/*.glb`",
)
@click.option("--output", type=Path, help="Override output JSON path")
def immersa_watch(
    repo: Path,
    deck_id: str,
    title: str,
    poll_seconds: float,
    limit: int | None,
    include_outora: bool,
    include_runs: bool,
    output: Path | None,
) -> None:
    """Watch for GLB changes and keep an Immersa presentation updated."""
    from cyntra.domain.immersa.generator import watch_deck

    repo_root = repo.resolve()
    output_path = output
    if output_path is not None and not output_path.is_absolute():
        output_path = (repo_root / output_path).resolve()

    watch_deck(
        repo_root,
        deck_id=deck_id,
        title=title,
        poll_seconds=poll_seconds,
        include_outora=include_outora,
        include_runs=include_runs,
        limit=limit,
        output=output_path,
    )


def _parse_objectives(raw: tuple[str, ...]) -> dict[str, str]:
    objectives: dict[str, str] = {}
    for item in raw:
        if ":" not in item:
            continue
        key, direction = item.split(":", 1)
        direction = direction.strip().lower()
        if direction not in ("max", "min"):
            continue
        objectives[key.strip()] = direction
    return objectives


@evolve.command(name="run")
@click.option("--bench", required=True, help="Bench module path or file")
@click.option("--universe", type=str, help="Universe context (universes/<id>)")
@click.option("--output", type=Path, help="Output run directory")
@click.option("--objective", multiple=True, help="Metric objective (e.g. quality:max)")
@click.option("--gepa-config", type=Path, help="YAML file with GEPA config")
@click.pass_context
def evolve_run(
    ctx: click.Context,
    bench: str,
    universe: str | None,
    output: Path | None,
    objective: tuple[str, ...],
    gepa_config: Path | None,
) -> None:
    """Run GEPA on a bench and produce genomes/frontier."""
    import yaml

    from cyntra.cognition.evolve.bench import load_bench
    from cyntra.cognition.evolve.evaluation import (
        build_result_payload,
        evaluate_program,
        run_gepa,
    )
    from cyntra.cognition.evolve.genome import create_genome, save_genome
    from cyntra.cognition.evolve.pareto import pareto_frontier
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root

    bench_data = load_bench(bench)
    program = bench_data.get("program")
    if program is None:
        builder = bench_data.get("build_program")
        program = builder() if callable(builder) else None
    if program is None:
        raise click.ClickException("Bench did not provide a program or build_program()")

    trainset = bench_data.get("trainset") or bench_data.get("train")
    devset = bench_data.get("devset") or bench_data.get("dev") or trainset
    metric = bench_data.get("metric")
    evaluate_fn = bench_data.get("evaluate")

    gepa_cfg = {}
    if gepa_config:
        gepa_cfg = yaml.safe_load(gepa_config.read_text()) or {}

    optimized_program, gepa_meta = run_gepa(
        program=program,
        trainset=trainset,
        devset=devset,
        metric=metric,
        gepa_config=gepa_cfg,
    )

    metrics = evaluate_program(
        program=optimized_program,
        dataset=devset,
        evaluate_fn=evaluate_fn,
    )

    genome = create_genome(
        domain=str(bench_data.get("domain") or "code"),
        toolchain=str(bench_data.get("toolchain") or "codex"),
        system_prompt=str(bench_data.get("system_prompt") or ""),
        instruction_blocks=bench_data.get("instruction_blocks") or [],
        tool_use_rules=bench_data.get("tool_use_rules") or [],
        sampling=bench_data.get("sampling") or {},
        metadata={
            "bench": bench_data.get("name") or bench,
            "gepa": gepa_meta,
        },
    )

    prompts_root = repo_root / "prompts"
    genome_path = save_genome(genome, prompts_root)

    result_payload = build_result_payload(
        genome_id=genome["genome_id"],
        metrics=metrics,
        gepa_meta=gepa_meta,
        program=optimized_program,
    )

    run_dir = output or (config.kernel_dir / "runs" / f"evolve_{genome['genome_id']}")
    run_dir.mkdir(parents=True, exist_ok=True)

    if universe:
        from cyntra.eval.universe import RunContext, UniverseLoadError, load_universe, write_run_context

        try:
            universe_cfg = load_universe(universe, repo_root=repo_root, validate_worlds=False)
        except UniverseLoadError as exc:
            raise click.ClickException(str(exc)) from exc
        defaults = universe_cfg.defaults
        write_run_context(
            run_dir,
            RunContext(
                universe_id=universe,
                world_id=None,
                objective_id=str(defaults.get("objective_id") or "") or None,
                swarm_id=str(defaults.get("swarm_id") or "") or None,
                issue_id=None,
            ),
        )

    evolve_run = {
        "schema_version": "cyntra.evolve_run.v1",
        "run_id": run_dir.name,
        "generated_at": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "bench": bench_data.get("name") or bench,
        "objectives": bench_data.get("objectives") or {},
        "genome_path": str(genome_path.relative_to(repo_root)),
        "results": [result_payload],
    }
    (run_dir / "evolve_run.json").write_text(json.dumps(evolve_run, indent=2))

    objectives = _parse_objectives(objective) or evolve_run.get("objectives") or {}
    frontier = pareto_frontier(
        [
            {
                "genome_id": result_payload["genome_id"],
                **(result_payload.get("metrics") or {}),
            }
        ],
        objectives,
    )
    frontier_payload = {
        "schema_version": "cyntra.frontier.v1",
        "generated_at": evolve_run.get("generated_at"),
        "objectives": objectives,
        "items": frontier,
    }
    (run_dir / "frontier.json").write_text(json.dumps(frontier_payload, indent=2))

    console.print(f"[green]✓[/green] GEPA run complete in {run_dir}")
    console.print(f"[dim]Genome:[/dim] {genome_path}")


@evolve.command(name="loop")
@click.option("--bench", required=True, help="Bench module path or file")
@click.option("--output", type=Path, help="Output run directory")
@click.option("--objective", multiple=True, help="Metric objective (e.g. pass_rate:max)")
@click.option("--generations", type=int, default=3, show_default=True)
@click.option("--population", type=int, default=6, show_default=True, help="Population size")
@click.option("--seed", type=int, help="RNG seed for deterministic mutation")
@click.option("--base-genome", type=Path, help="Base genome YAML path (overrides bench base)")
@click.option("--toolchain", type=str, help="Force toolchain for bench runs")
@click.option("--keep-workcells", is_flag=True, help="Do not delete benchmark workcells")
@click.option("--max-cases", type=int, help="Limit number of bench cases evaluated")
@click.pass_context
def evolve_loop(
    ctx: click.Context,
    bench: str,
    output: Path | None,
    objective: tuple[str, ...],
    generations: int,
    population: int,
    seed: int | None,
    base_genome: Path | None,
    toolchain: str | None,
    keep_workcells: bool,
    max_cases: int | None,
) -> None:
    """Run a Cyntra-native prompt evolution loop on a bench."""
    from cyntra.cognition.evolve.bench import load_bench
    from cyntra.cognition.evolve.loop import run_evolution_loop
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root

    bench_data = load_bench(bench)

    prompts_root = repo_root / "prompts"
    prompts_root.mkdir(parents=True, exist_ok=True)

    run_dir = output
    if run_dir is None:
        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        run_dir = config.kernel_dir / "runs" / f"evolve_loop_{stamp}"
    elif not run_dir.is_absolute():
        run_dir = (repo_root / run_dir).resolve()

    base_genome_path = None
    if base_genome is not None:
        base_genome_path = base_genome
        if not base_genome_path.is_absolute():
            base_genome_path = (repo_root / base_genome_path).resolve()
        if not base_genome_path.exists():
            raise click.ClickException(f"Base genome not found: {base_genome_path}")

    objectives = _parse_objectives(objective) or bench_data.get("objectives") or {}

    run_evolution_loop(
        config=config,
        bench=bench_data,
        prompts_root=prompts_root,
        run_dir=run_dir,
        generations=generations,
        population_size=population,
        seed=seed,
        objectives=objectives,
        base_genome_path=base_genome_path,
        toolchain_override=toolchain,
        keep_workcells=keep_workcells,
        max_cases=max_cases,
    )

    console.print(f"[green]✓[/green] Evolve loop complete in {run_dir}")
    console.print(f"[dim]Run:[/dim] {run_dir / 'evolve_loop.json'}")
    console.print(f"[dim]Frontier:[/dim] {run_dir / 'frontier.json'}")


@evolve.command(name="frontier")
@click.option("--run", "run_dir", type=Path, required=True, help="Run directory")
@click.option("--objective", multiple=True, help="Metric objective (e.g. quality:max)")
def evolve_frontier(run_dir: Path, objective: tuple[str, ...]) -> None:
    """Compute Pareto frontier for an evolve run."""
    from cyntra.cognition.evolve.pareto import pareto_frontier

    run_file = run_dir / "evolve_run.json"
    if not run_file.exists():
        console.print(f"[yellow]No evolve_run.json found in {run_dir}[/yellow]")
        return

    data = json.loads(run_file.read_text())
    objectives = _parse_objectives(objective) or data.get("objectives") or {}
    items = []
    for result in data.get("results") or []:
        metrics = result.get("metrics") or {}
        items.append({"genome_id": result.get("genome_id"), **metrics})

    frontier = pareto_frontier(items, objectives)
    payload = {
        "schema_version": "cyntra.frontier.v1",
        "objectives": objectives,
        "items": frontier,
    }
    (run_dir / "frontier.json").write_text(json.dumps(payload, indent=2))
    console.print(f"[green]✓[/green] Wrote frontier to {run_dir / 'frontier.json'}")


@evolve.command(name="promote")
@click.option("--frontier", type=Path, required=True, help="Frontier JSON path")
@click.pass_context
def evolve_promote(ctx: click.Context, frontier: Path) -> None:
    """Promote a frontier into prompts/frontier.json."""
    if not frontier.exists():
        console.print(f"[yellow]Frontier file not found: {frontier}[/yellow]")
        return

    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root
    prompts_root = repo_root / "prompts"
    prompts_root.mkdir(parents=True, exist_ok=True)

    destination = prompts_root / "frontier.json"
    destination.write_text(frontier.read_text())
    console.print(f"[green]✓[/green] Promoted frontier to {destination}")


@bench.command(name="run")
@click.option("--bench", "bench_ref", required=True, help="Bench module path or file")
@click.option(
    "--output", type=Path, help="Output directory (default: .cyntra/benches/<name>_<timestamp>)"
)
@click.option("--toolchain", type=str, help="Override dk_tool_hint for all cases")
@click.option("--prompt-genome", type=str, help="Override dk_prompt_genome_id for all cases")
@click.option("--temperature", type=float, help="Override sampling temperature for all cases")
@click.option("--top-p", type=float, help="Override sampling top_p for all cases")
@click.option("--max-concurrent", type=int, default=1, show_default=True)
@click.option("--limit", type=int, help="Run only the first N cases")
@click.pass_context
def bench_run(
    ctx: click.Context,
    bench_ref: str,
    output: Path | None,
    toolchain: str | None,
    prompt_genome: str | None,
    temperature: float | None,
    top_p: float | None,
    max_concurrent: int,
    limit: int | None,
) -> None:
    """Run a bench suite in an isolated `.cyntra/benches/` sandbox."""
    from cyntra.eval.bench.runner import (
        prepare_bench_config,
        write_bench_beads,
        write_bench_config_snapshot,
        write_bench_report,
    )
    from cyntra.cognition.evolve.bench import load_bench
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.core.runner import KernelRunner

    base_config = KernelConfig.load(ctx.obj["config_path"])
    bench_data = load_bench(bench_ref)
    if limit is not None:
        cases = bench_data.get("cases") or bench_data.get("tasks") or []
        if isinstance(cases, list):
            bench_data = dict(bench_data)
            bench_data["cases"] = cases[:limit]

    bench_name = str(bench_data.get("name") or bench_data.get("id") or Path(bench_ref).stem)
    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    default_dir = base_config.kernel_dir / "benches" / f"{bench_name}_{timestamp}"

    bench_dir = output
    if bench_dir is None:
        bench_dir = default_dir
    elif not bench_dir.is_absolute():
        bench_dir = (base_config.repo_root / bench_dir).resolve()

    bench_config = prepare_bench_config(
        base_config=base_config,
        bench_dir=bench_dir,
        max_concurrent=max_concurrent,
    )
    write_bench_config_snapshot(bench_config, bench_dir)

    sampling = {"temperature": temperature, "top_p": top_p}
    issue_ids = write_bench_beads(
        bench=bench_data,
        beads_dir=bench_config.beads_path,
        toolchain=toolchain or str(bench_data.get("toolchain") or ""),
        prompt_genome_id=prompt_genome,
        sampling=sampling,
        apply_patch=False,
    )

    console.print(f"[cyan]Bench:[/cyan] {bench_name} ({len(issue_ids)} case(s))")
    console.print(f"[dim]Output:[/dim] {bench_dir}")

    runner = KernelRunner(config=bench_config, max_concurrent=max_concurrent)
    runner.run()

    report_path = write_bench_report(
        bench=bench_data,
        bench_dir=bench_dir,
        toolchain=toolchain,
        prompt_genome_id=prompt_genome,
        sampling=sampling,
    )
    console.print(f"[green]✓[/green] Wrote bench report to {report_path}")


@bench.command(name="scenario")
@click.argument("scenario_path", type=Path)
@click.option("--output", type=Path, help="Output directory for results")
@click.option("--toolchain", type=str, help="Override toolchain")
@click.option("--validate-only", is_flag=True, help="Only validate, don't run")
@click.pass_context
def bench_scenario(
    ctx: click.Context,
    scenario_path: Path,
    output: Path | None,
    toolchain: str | None,
    validate_only: bool,
) -> None:
    """Run a benchmark scenario from a YAML file."""
    from cyntra.eval.bench import load_scenario, run_validators, ValidatorContext
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])

    # Resolve path
    if not scenario_path.is_absolute():
        scenario_path = (config.repo_root / scenario_path).resolve()

    try:
        scenario = load_scenario(scenario_path)
    except Exception as e:
        console.print(f"[red]✗[/red] Failed to load scenario: {e}")
        raise SystemExit(1)

    console.print(f"[cyan]Scenario:[/cyan] {scenario.name} ({scenario.id})")
    console.print(f"[dim]Domain:[/dim] {scenario.domain.value} | [dim]Difficulty:[/dim] {scenario.difficulty.value}")
    console.print(f"[dim]Validators:[/dim] {len(scenario.validation.validators)} | [dim]Events:[/dim] {len(scenario.events)}")

    if validate_only:
        console.print(f"[green]✓[/green] Scenario is valid")
        return

    # TODO: Implement full scenario execution with event engine
    console.print("[yellow]⚠[/yellow] Full scenario execution not yet implemented")
    console.print("[dim]Use 'cyntra bench run' for traditional bench execution[/dim]")


@bench.command(name="list")
@click.option("--scenarios-dir", type=Path, help="Directory to search for scenarios")
@click.option("--domain", type=click.Choice(["code", "fab", "data"]), help="Filter by domain")
@click.option("--difficulty", type=click.Choice(["easy", "medium", "hard", "expert"]), help="Filter by difficulty")
@click.option("--tag", type=str, multiple=True, help="Filter by tag")
@click.pass_context
def bench_list(
    ctx: click.Context,
    scenarios_dir: Path | None,
    domain: str | None,
    difficulty: str | None,
    tag: tuple[str, ...],
) -> None:
    """List available benchmark scenarios."""
    from cyntra.eval.bench import load_scenarios_from_dir, discover_scenario_suites, Domain, Difficulty
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])

    # Default to .cyntra/benchmarks/scenarios
    if scenarios_dir is None:
        scenarios_dir = config.kernel_dir / "benchmarks" / "scenarios"

    if not scenarios_dir.exists():
        console.print(f"[yellow]No scenarios found at {scenarios_dir}[/yellow]")
        return

    # Parse filters
    domain_filter = Domain(domain) if domain else None
    difficulty_filter = Difficulty(difficulty) if difficulty else None
    tags_filter = list(tag) if tag else None

    scenarios = load_scenarios_from_dir(
        scenarios_dir,
        domain=domain_filter,
        difficulty=difficulty_filter,
        tags=tags_filter,
    )

    if not scenarios:
        console.print("[yellow]No matching scenarios found[/yellow]")
        return

    # Build table
    table = Table(title=f"Benchmark Scenarios ({len(scenarios)})")
    table.add_column("ID", style="cyan")
    table.add_column("Name")
    table.add_column("Domain", style="blue")
    table.add_column("Difficulty", style="magenta")
    table.add_column("Validators", justify="right")
    table.add_column("Events", justify="right")

    for s in scenarios:
        table.add_row(
            s.id,
            s.name,
            s.domain.value,
            s.difficulty.value,
            str(len(s.validation.validators)),
            str(len(s.events)),
        )

    console.print(table)


@bench.command(name="suites")
@click.option("--scenarios-dir", type=Path, help="Directory to search for scenarios")
@click.pass_context
def bench_suites(ctx: click.Context, scenarios_dir: Path | None) -> None:
    """List benchmark suites (directories containing scenarios)."""
    from cyntra.eval.bench import discover_scenario_suites
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])

    if scenarios_dir is None:
        scenarios_dir = config.kernel_dir / "benchmarks" / "scenarios"

    if not scenarios_dir.exists():
        console.print(f"[yellow]No scenarios directory at {scenarios_dir}[/yellow]")
        return

    suites = discover_scenario_suites(scenarios_dir)

    if not suites:
        console.print("[yellow]No suites found[/yellow]")
        return

    table = Table(title="Benchmark Suites")
    table.add_column("Suite", style="cyan")
    table.add_column("Scenarios", justify="right")

    for suite_name, paths in sorted(suites.items()):
        table.add_row(suite_name, str(len(paths)))

    console.print(table)


@bench.command(name="ultrathink")
@click.option("--scenarios-dir", type=Path, help="Directory with CyntraBench scenarios")
@click.option("--output", "-o", type=Path, help="Output directory for run artifacts")
@click.option("--generations", "-g", type=int, default=5, help="Number of generations")
@click.option("--population", "-p", type=int, default=8, help="Population size")
@click.option("--base-genome", type=Path, help="Starting genome YAML path")
@click.option("--objective", multiple=True, help="Objective (e.g. pass_rate:max cost_usd:min)")
@click.option("--seed", type=int, default=42, help="Random seed for reproducibility")
@click.option("--max-concurrent", type=int, default=4, help="Max concurrent workcells")
@click.option("--scenarios-per-genome", type=int, help="Limit scenarios per genome (stratified sampling)")
@click.option("--dry-run", is_flag=True, help="Show config without running")
@click.pass_context
def bench_ultrathink(
    ctx: click.Context,
    scenarios_dir: Path | None,
    output: Path | None,
    generations: int,
    population: int,
    base_genome: Path | None,
    objective: tuple[str, ...],
    seed: int,
    max_concurrent: int,
    scenarios_per_genome: int | None,
    dry_run: bool,
) -> None:
    """
    Run massive prompt evolution training with CyntraBench scenarios.

    This is the "ultrathink" harness that wires together:
    - CyntraBench scenarios (synthetic workloads)
    - GEPA prompt evolution (NSGA-II selection)
    - Kernel execution infrastructure
    - Quality gates verification
    - Multi-objective optimization

    Example:

        cyntra bench ultrathink \\
            --scenarios-dir .cyntra/benchmarks/scenarios/code \\
            --output .cyntra/runs/evo_001 \\
            --generations 10 \\
            --population 16 \\
            --objective pass_rate:max \\
            --objective cost_usd:min

    Outputs:

        - frontier.json: Pareto-optimal genomes
        - genomes/: All evolved prompt genomes
        - metrics.json: Training metrics
        - generation_*.json: Per-generation stats
    """
    from cyntra.eval.bench.evolution_harness import EvolutionHarness, EvolutionHarnessConfig
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])

    # Default paths
    if scenarios_dir is None:
        scenarios_dir = config.kernel_dir / "benchmarks" / "scenarios" / "code"

    if output is None:
        import time
        output = config.kernel_dir / "runs" / f"ultrathink_{int(time.time())}"

    # Parse objectives
    objectives = _parse_objectives(objective) or {
        "pass_rate": "max",
        "avg_score": "max",
        "cost_usd": "min",
        "tokens_per_task": "min",
    }

    harness_config = EvolutionHarnessConfig(
        generations=generations,
        population_size=population,
        seed=seed,
        objectives=objectives,
        max_concurrent_workcells=max_concurrent,
        scenarios_per_genome=scenarios_per_genome,
    )

    if dry_run:
        console.print("[bold]Ultrathink Configuration:[/bold]")
        console.print(f"  Scenarios dir: {scenarios_dir}")
        console.print(f"  Output dir: {output}")
        console.print(f"  Generations: {generations}")
        console.print(f"  Population: {population}")
        console.print(f"  Objectives: {objectives}")
        console.print(f"  Seed: {seed}")
        console.print(f"  Max concurrent: {max_concurrent}")
        if base_genome:
            console.print(f"  Base genome: {base_genome}")
        return

    if not scenarios_dir.exists():
        raise click.ClickException(f"Scenarios directory not found: {scenarios_dir}")

    console.print(f"[bold cyan]Starting Ultrathink Evolution[/bold cyan]")
    console.print(f"  Scenarios: {scenarios_dir}")
    console.print(f"  Output: {output}")
    console.print(f"  Generations: {generations}, Population: {population}")

    harness = EvolutionHarness(
        config=harness_config,
        scenarios_dir=scenarios_dir,
        output_dir=output,
        base_genome_path=base_genome,
    )

    def on_generation(gen: int, population_evals: list) -> None:
        best = max(population_evals, key=lambda e: e.pass_rate)
        console.print(
            f"  [green]Gen {gen}[/green]: best_pass_rate={best.pass_rate:.2%}, "
            f"best_score={best.avg_score:.3f}, cost=${best.total_cost_usd:.2f}"
        )

    state = harness.run(on_generation_complete=on_generation)

    console.print()
    console.print(f"[bold green]✓ Evolution complete[/bold green]")
    console.print(f"  Best pass rate: {state.best_pass_rate:.2%}")
    console.print(f"  Best genome: {state.best_genome_id}")
    console.print(f"  Frontier size: {len(state.frontier)}")
    console.print(f"  Total evaluations: {state.total_evaluations}")
    console.print(f"  Output: {state.output_dir}")


@main.group()
def flaky_tests() -> None:
    """Manage flaky tests."""
    pass


@flaky_tests.command(name="list")
@click.pass_context
def flaky_list(ctx: click.Context) -> None:
    """List known flaky tests."""
    from cyntra.core.gates.flaky import list_flaky_tests

    list_flaky_tests(ctx.obj["config_path"])


@flaky_tests.command(name="ignore")
@click.argument("test_name")
@click.pass_context
def flaky_ignore(ctx: click.Context, test_name: str) -> None:
    """Ignore a flaky test."""
    from cyntra.core.gates.flaky import ignore_flaky_test

    ignore_flaky_test(ctx.obj["config_path"], test_name)


@flaky_tests.command(name="clear")
@click.pass_context
def flaky_clear(ctx: click.Context) -> None:
    """Clear flaky test data."""
    from cyntra.core.gates.flaky import clear_flaky_tests

    clear_flaky_tests(ctx.obj["config_path"])


@main.command()
@click.argument("issue_id")
@click.option("--reason", required=True, help="Reason for escalation")
@click.pass_context
def escalate(ctx: click.Context, issue_id: str, reason: str) -> None:
    """Manual escalation of an issue."""
    from cyntra.core.escalation import manual_escalate

    manual_escalate(ctx.obj["config_path"], issue_id, reason)
    console.print(f"[yellow]⚠[/yellow] Issue {issue_id} escalated: {reason}")


@main.command()
@click.option("--all", "remove_all", is_flag=True, help="Remove all workcells")
@click.option("--older-than", type=int, help="Remove workcells older than N days")
@click.option("--keep-logs", is_flag=True, help="Keep log archives")
@click.pass_context
def cleanup(
    ctx: click.Context,
    remove_all: bool,
    older_than: int | None,
    keep_logs: bool,
) -> None:
    """Cleanup workcells."""
    from cyntra.core.workcell.cleanup import cleanup_workcells

    count = cleanup_workcells(
        ctx.obj["config_path"],
        remove_all=remove_all,
        older_than_days=older_than,
        keep_logs=keep_logs,
    )
    console.print(f"[green]✓[/green] Cleaned up {count} workcells")


@main.group()
def planner() -> None:
    """Swarm planner dataset + training utilities."""
    pass


@planner.command(name="stats")
@click.option("--include-world/--no-include-world", default=True, help="Include fab-world runs")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def planner_stats(ctx: click.Context, include_world: bool, as_json: bool) -> None:
    """Summarize available planner training examples from local artifacts."""
    from cyntra.cognition.planner.dataset import collect_run_summaries, infer_default_universe_id

    config_path = Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")).resolve()
    repo_root = config_path.parent.parent
    summaries = collect_run_summaries(repo_root=repo_root, include_world=include_world)

    counts: dict[str, int] = {}
    by_domain: dict[str, int] = {}
    for s in summaries:
        jt = str(s.get("job_type") or "unknown")
        counts[jt] = counts.get(jt, 0) + 1
        domain = str(s.get("domain") or "unknown")
        by_domain[domain] = by_domain.get(domain, 0) + 1

    payload = {
        "example_count": len(summaries),
        "by_job_type": dict(sorted(counts.items())),
        "by_domain": dict(sorted(by_domain.items())),
        "default_universe_id": infer_default_universe_id(repo_root),
    }
    if as_json:
        console.print_json(data=payload)
        return

    table = Table(title="Planner Dataset Stats")
    table.add_column("Key")
    table.add_column("Value")
    table.add_row("examples", str(payload["example_count"]))
    table.add_row("default_universe_id", str(payload["default_universe_id"]))
    table.add_row("by_job_type", json.dumps(payload["by_job_type"]))
    table.add_row("by_domain", json.dumps(payload["by_domain"]))
    console.print(table)


@planner.command(name="build-dataset")
@click.option(
    "--out",
    "out_dir",
    type=Path,
    default=Path(".cyntra/benches/planner_dataset_v1"),
    show_default=True,
    help="Output directory",
)
@click.option("--universe", "universe_id", type=str, default=None, help="Universe ID (optional)")
@click.option(
    "--n-similar", type=int, default=8, show_default=True, help="Similar runs per example"
)
@click.option("--include-world/--no-include-world", default=True, help="Include fab-world runs")
@click.pass_context
def planner_build_dataset(
    ctx: click.Context,
    out_dir: Path,
    universe_id: str | None,
    n_similar: int,
    include_world: bool,
) -> None:
    """Build a deterministic planner dataset from `.cyntra/*` and `.beads/*` artifacts."""
    from cyntra.cognition.planner.dataset import build_and_write_dataset

    config_path = Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")).resolve()
    repo_root = config_path.parent.parent
    meta = build_and_write_dataset(
        repo_root=repo_root,
        out_dir=out_dir,
        include_world=include_world,
        n_similar=n_similar,
        universe_id=universe_id,
    )
    console.print(f"[green]✓[/green] Wrote planner dataset to {out_dir}")
    console.print_json(data=meta)


@planner.command(name="build-outcome-dataset")
@click.option(
    "--bench",
    "bench_dir",
    type=Path,
    default=Path(".cyntra/benches/planner_best_of_k_v1"),
    show_default=True,
    help="Bench run directory (or base dir containing run_*/)",
)
@click.option(
    "--out",
    "out_dir",
    type=Path,
    default=Path(".cyntra/benches/planner_outcome_dataset_v1"),
    show_default=True,
    help="Output directory",
)
@click.pass_context
def planner_build_outcome_dataset(ctx: click.Context, bench_dir: Path, out_dir: Path) -> None:
    """Build a winner-labeled dataset from a best-of-K bench run (Stage B labels)."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.cognition.planner.outcome_dataset import (
        build_outcome_dataset_rows,
        resolve_bench_run_dir,
        write_outcome_dataset,
    )

    config = KernelConfig.load(Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")))
    repo_root = config.repo_root

    if not bench_dir.is_absolute():
        bench_dir = (repo_root / bench_dir).resolve()
    bench_run_dir = resolve_bench_run_dir(bench_dir)
    if bench_run_dir is None:
        raise click.ClickException(f"Bench run dir not found under: {bench_dir}")

    if not out_dir.is_absolute():
        out_dir = (repo_root / out_dir).resolve()

    rows, meta = build_outcome_dataset_rows(bench_run_dir)
    write_outcome_dataset(out_dir, rows, meta=meta)
    console.print(f"[green]✓[/green] Wrote outcome dataset to {out_dir}")
    console.print_json(data=meta)


@planner.command(name="train")
@click.option(
    "--dataset",
    "dataset_path",
    type=Path,
    default=Path(".cyntra/benches/planner_dataset_v1/dataset.jsonl"),
    show_default=True,
    help="Path to dataset.jsonl",
)
@click.option(
    "--out",
    "out_dir",
    type=Path,
    default=Path(".cyntra/models/planner_mlp_v1"),
    show_default=True,
    help="Output model bundle directory",
)
@click.option("--seq-len", type=int, default=512, show_default=True)
@click.option("--d-model", type=int, default=128, show_default=True)
@click.option("--hidden-dim", type=int, default=256, show_default=True)
@click.option("--dropout", type=float, default=0.1, show_default=True)
@click.option("--epochs", type=int, default=10, show_default=True)
@click.option("--batch-size", type=int, default=32, show_default=True)
@click.option("--lr", type=float, default=3e-4, show_default=True)
@click.option("--seed", type=int, default=42, show_default=True)
@click.pass_context
def planner_train(
    ctx: click.Context,
    dataset_path: Path,
    out_dir: Path,
    seq_len: int,
    d_model: int,
    hidden_dim: int,
    dropout: float,
    epochs: int,
    batch_size: int,
    lr: float,
    seed: int,
) -> None:
    """Train a baseline planner policy (MLP) from a dataset."""
    from cyntra.cognition.planner.training.train import TrainConfig, train_mlp

    config_path = Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")).resolve()
    repo_root = config_path.parent.parent

    if not dataset_path.is_absolute():
        dataset_path = (repo_root / dataset_path).resolve()
    if not out_dir.is_absolute():
        out_dir = (repo_root / out_dir).resolve()

    cfg = TrainConfig(
        seq_len=seq_len,
        d_model=d_model,
        hidden_dim=hidden_dim,
        dropout=dropout,
        epochs=epochs,
        batch_size=batch_size,
        lr=lr,
        seed=seed,
    )
    metrics = train_mlp(dataset_path=dataset_path, out_dir=out_dir, config=cfg)
    console.print(f"[green]✓[/green] Trained planner MLP to {out_dir}")
    console.print_json(data=metrics)


@planner.command(name="train-transformer")
@click.option(
    "--dataset",
    "dataset_path",
    type=Path,
    default=Path(".cyntra/benches/planner_dataset_v1/dataset.jsonl"),
    show_default=True,
    help="Path to dataset.jsonl",
)
@click.option(
    "--out",
    "out_dir",
    type=Path,
    default=Path(".cyntra/models/planner_transformer_v1"),
    show_default=True,
    help="Output model bundle directory",
)
@click.option("--seq-len", type=int, default=512, show_default=True)
@click.option("--d-model", type=int, default=128, show_default=True)
@click.option("--hidden-dim", type=int, default=512, show_default=True, help="Transformer FF dim")
@click.option("--n-layers", type=int, default=2, show_default=True)
@click.option("--n-heads", type=int, default=4, show_default=True)
@click.option("--dropout", type=float, default=0.1, show_default=True)
@click.option("--epochs", type=int, default=10, show_default=True)
@click.option("--batch-size", type=int, default=32, show_default=True)
@click.option("--lr", type=float, default=3e-4, show_default=True)
@click.option("--seed", type=int, default=42, show_default=True)
@click.pass_context
def planner_train_transformer(
    ctx: click.Context,
    dataset_path: Path,
    out_dir: Path,
    seq_len: int,
    d_model: int,
    hidden_dim: int,
    n_layers: int,
    n_heads: int,
    dropout: float,
    epochs: int,
    batch_size: int,
    lr: float,
    seed: int,
) -> None:
    """Train a Transformer encoder baseline planner from a dataset."""
    from cyntra.cognition.planner.training.train import TrainConfig, train_transformer

    config_path = Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")).resolve()
    repo_root = config_path.parent.parent

    if not dataset_path.is_absolute():
        dataset_path = (repo_root / dataset_path).resolve()
    if not out_dir.is_absolute():
        out_dir = (repo_root / out_dir).resolve()

    cfg = TrainConfig(
        seq_len=seq_len,
        d_model=d_model,
        hidden_dim=hidden_dim,
        n_layers=n_layers,
        n_heads=n_heads,
        dropout=dropout,
        epochs=epochs,
        batch_size=batch_size,
        lr=lr,
        seed=seed,
    )
    metrics = train_transformer(dataset_path=dataset_path, out_dir=out_dir, config=cfg)
    console.print(f"[green]✓[/green] Trained planner Transformer to {out_dir}")
    console.print_json(data=metrics)


@planner.command(name="train-recurrent")
@click.option(
    "--dataset",
    "dataset_path",
    type=Path,
    default=Path(".cyntra/benches/planner_dataset_v1/dataset.jsonl"),
    show_default=True,
    help="Path to dataset.jsonl",
)
@click.option(
    "--out",
    "out_dir",
    type=Path,
    default=Path(".cyntra/models/planner_recurrent_v1"),
    show_default=True,
    help="Output model bundle directory",
)
@click.option("--seq-len", type=int, default=512, show_default=True)
@click.option("--d-model", type=int, default=128, show_default=True)
@click.option("--n-layers", type=int, default=2, show_default=True, help="GRU layers")
@click.option("--dropout", type=float, default=0.1, show_default=True)
@click.option(
    "--tbptt-len", type=int, default=64, show_default=True, help="Truncated BPTT chunk length"
)
@click.option("--epochs", type=int, default=10, show_default=True)
@click.option("--batch-size", type=int, default=32, show_default=True)
@click.option("--lr", type=float, default=3e-4, show_default=True)
@click.option("--seed", type=int, default=42, show_default=True)
@click.pass_context
def planner_train_recurrent(
    ctx: click.Context,
    dataset_path: Path,
    out_dir: Path,
    seq_len: int,
    d_model: int,
    n_layers: int,
    dropout: float,
    tbptt_len: int,
    epochs: int,
    batch_size: int,
    lr: float,
    seed: int,
) -> None:
    """Train a recurrent (GRU) planner model with truncated BPTT."""
    from cyntra.cognition.planner.training.train import TrainConfig, train_recurrent

    config_path = Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")).resolve()
    repo_root = config_path.parent.parent

    if not dataset_path.is_absolute():
        dataset_path = (repo_root / dataset_path).resolve()
    if not out_dir.is_absolute():
        out_dir = (repo_root / out_dir).resolve()

    cfg = TrainConfig(
        seq_len=seq_len,
        d_model=d_model,
        n_layers=n_layers,
        dropout=dropout,
        tbptt_len=tbptt_len,
        epochs=epochs,
        batch_size=batch_size,
        lr=lr,
        seed=seed,
    )
    metrics = train_recurrent(dataset_path=dataset_path, out_dir=out_dir, config=cfg)
    console.print(f"[green]✓[/green] Trained planner recurrent model to {out_dir}")
    console.print_json(data=metrics)


@planner.command(name="infer")
@click.option(
    "--bundle",
    "bundle_dir",
    type=Path,
    default=Path(".cyntra/models/planner_mlp_v1"),
    show_default=True,
    help="Planner model bundle directory (contains planner.onnx + vocab.json)",
)
@click.option("--issue", "issue_id", required=True, type=str, help="Beads issue id")
@click.option("--universe", "universe_id", type=str, default=None, help="Universe id (optional)")
@click.option("--json", "as_json", is_flag=True, help="JSON output only")
@click.pass_context
def planner_infer(
    ctx: click.Context,
    bundle_dir: Path,
    issue_id: str,
    universe_id: str | None,
    as_json: bool,
) -> None:
    """Run planner inference on an issue using an ONNX bundle (offline)."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.core.dispatcher import Dispatcher
    from cyntra.cognition.planner.action_space import action_space_for_swarms
    from cyntra.cognition.planner.artifacts import (
        build_planner_input_v1,
        collect_history_candidates,
        system_state_snapshot,
    )
    from cyntra.cognition.planner.dataset import (
        infer_default_universe_id,
        load_universe_defaults,
        load_universe_swarm_ids,
    )
    from cyntra.cognition.planner.inference import OnnxPlanner
    from cyntra.core.state.manager import StateManager

    config = KernelConfig.load(Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")))
    repo_root = config.repo_root

    resolved_universe = universe_id or infer_default_universe_id(repo_root) or "unknown"
    swarm_ids = load_universe_swarm_ids(repo_root, resolved_universe)
    defaults = load_universe_defaults(repo_root, resolved_universe)
    action_space = action_space_for_swarms(swarm_ids)

    state = StateManager(config)
    graph = state.load_beads_graph()
    issue = next((i for i in graph.issues if i.id == issue_id), None)
    if issue is None:
        raise click.ClickException(f"Issue not found in Beads: {issue_id}")

    dispatcher = Dispatcher(config)
    system_state = system_state_snapshot(
        active_workcells=0,
        queue_depth=len([i for i in graph.issues if i.status in ("open", "ready")]),
        available_toolchains=dispatcher.get_available_toolchains()
        or list(config.toolchain_priority),
    )

    job_type = "fab-world" if "asset:world" in (issue.tags or []) else "code"
    history_candidates = collect_history_candidates(repo_root=repo_root, include_world=False)

    planner_input = build_planner_input_v1(
        issue=issue,
        job_type=job_type,
        universe_id=resolved_universe,
        universe_defaults=defaults,
        action_space=action_space,
        history_candidates=history_candidates,
        system_state=system_state,
    )

    if not bundle_dir.is_absolute():
        bundle_dir = (repo_root / bundle_dir).resolve()
    planner = OnnxPlanner(bundle_dir)
    action = planner.predict_action(planner_input)

    if as_json:
        console.print_json(data=action)
        return

    console.print(f"[bold]Issue[/bold] #{issue.id}: {issue.title}")
    console.print_json(data={"planner_input": planner_input, "planner_action": action})


@planner.command(name="eval")
@click.option(
    "--dataset",
    "dataset_path",
    type=Path,
    default=Path(".cyntra/benches/planner_dataset_v1/dataset.jsonl"),
    show_default=True,
    help="Path to dataset.jsonl",
)
@click.option(
    "--bundle",
    "bundle_dir",
    type=Path,
    default=None,
    help="Optional ONNX bundle directory to evaluate",
)
@click.option(
    "--split",
    type=click.Choice(["all", "train", "val", "test"], case_sensitive=False),
    default="all",
    show_default=True,
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def planner_eval(
    ctx: click.Context,
    dataset_path: Path,
    bundle_dir: Path | None,
    split: str,
    as_json: bool,
) -> None:
    """Offline evaluation for planner datasets (baselines + optional ONNX bundle)."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.cognition.planner.action_space import NA
    from cyntra.cognition.planner.eval import action_tuple, evaluate_predictions, load_dataset_rows
    from cyntra.cognition.planner.inference import OnnxPlanner

    config = KernelConfig.load(Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")))
    repo_root = config.repo_root
    if not dataset_path.is_absolute():
        dataset_path = (repo_root / dataset_path).resolve()

    rows = load_dataset_rows(dataset_path)
    if split.lower() != "all":
        rows = [r for r in rows if str(r.get("split") or "").lower() == split.lower()]

    def _default_baseline(row: dict) -> tuple | None:
        pi = row.get("planner_input")
        if not isinstance(pi, dict):
            return None
        defaults = pi.get("universe_defaults")
        defaults = defaults if isinstance(defaults, dict) else {}
        swarm = defaults.get("swarm_id")
        swarm_id = str(swarm) if isinstance(swarm, str) and swarm else "serial_handoff"
        max_candidates = 1 if swarm_id == "serial_handoff" else 2
        return (swarm_id, max_candidates, NA, NA)

    def _risk_baseline(row: dict) -> tuple | None:
        pi = row.get("planner_input")
        if not isinstance(pi, dict):
            return None
        issue = pi.get("issue")
        issue = issue if isinstance(issue, dict) else {}
        risk = str(issue.get("dk_risk") or "medium")
        if risk == "critical":
            return ("speculate_vote", 3, NA, NA)
        if risk == "high":
            return ("speculate_vote", 2, NA, NA)
        return ("serial_handoff", 1, NA, NA)

    gold_pairs = []
    default_pairs = []
    risk_pairs = []
    model_pairs = []

    planner = None
    if bundle_dir is not None:
        if not bundle_dir.is_absolute():
            bundle_dir = (repo_root / bundle_dir).resolve()
        planner = OnnxPlanner(bundle_dir)

    for row in rows:
        label = row.get("label_action")
        if not isinstance(label, dict):
            continue
        gold = action_tuple(label)
        if gold is None:
            continue
        pred_default = _default_baseline(row)
        if pred_default is not None:
            default_pairs.append((pred_default, gold))
        pred_risk = _risk_baseline(row)
        if pred_risk is not None:
            risk_pairs.append((pred_risk, gold))
        if planner is not None:
            pi = row.get("planner_input")
            if isinstance(pi, dict):
                pred = planner.predict_action(pi)
                pred_tuple = action_tuple(pred)
                if pred_tuple is not None:
                    model_pairs.append((pred_tuple, gold))
        gold_pairs.append((gold, gold))

    report: dict[str, Any] = {
        "schema_version": "cyntra.planner_eval_report.v1",
        "dataset": str(dataset_path),
        "split": split.lower(),
        "examples": len(gold_pairs),
        "baseline_defaults": evaluate_predictions(default_pairs).to_dict(),
        "baseline_risk": evaluate_predictions(risk_pairs).to_dict(),
    }
    if model_pairs:
        report["onnx_bundle"] = str(bundle_dir)
        report["model"] = evaluate_predictions(model_pairs).to_dict()

    if as_json:
        console.print_json(data=report)
        return

    table = Table(title="Planner Eval")
    table.add_column("Model")
    table.add_column("Exact")
    table.add_column("Swarm Acc")
    table.add_column("Entropy")
    for name, metrics in [
        ("defaults", report["baseline_defaults"]),
        ("risk", report["baseline_risk"]),
        ("onnx", report.get("model")),
    ]:
        if not isinstance(metrics, dict):
            continue
        table.add_row(
            name,
            f"{metrics.get('exact_match'):.3f}",
            f"{metrics.get('acc_swarm'):.3f}",
            f"{metrics.get('swarm_entropy'):.3f}",
        )
    console.print(table)


@planner.command(name="ablate")
@click.option(
    "--dataset",
    "dataset_path",
    type=Path,
    default=Path(".cyntra/benches/planner_dataset_v1/dataset.jsonl"),
    show_default=True,
    help="Path to dataset.jsonl",
)
@click.option(
    "--bundle",
    "bundle_dirs",
    type=Path,
    multiple=True,
    help="ONNX bundle directory to evaluate (repeatable)",
)
@click.option(
    "--split",
    type=click.Choice(["all", "train", "val", "test"], case_sensitive=False),
    default="test",
    show_default=True,
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def planner_ablate(
    ctx: click.Context,
    dataset_path: Path,
    bundle_dirs: tuple[Path, ...],
    split: str,
    as_json: bool,
) -> None:
    """Compare multiple planner bundles on the same dataset split."""
    import statistics

    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.cognition.planner.eval import action_tuple, evaluate_predictions, load_dataset_rows
    from cyntra.cognition.planner.inference import OnnxPlanner

    def _quantile(values: list[float], q: float) -> float | None:
        if not values:
            return None
        xs = sorted(values)
        idx = int(round(q * float(len(xs) - 1)))
        return float(xs[max(0, min(len(xs) - 1, idx))])

    config = KernelConfig.load(Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")))
    repo_root = config.repo_root
    if not dataset_path.is_absolute():
        dataset_path = (repo_root / dataset_path).resolve()

    rows = load_dataset_rows(dataset_path)
    if split.lower() != "all":
        rows = [r for r in rows if str(r.get("split") or "").lower() == split.lower()]

    from cyntra.cognition.planner.action_space import NA

    def _default_baseline(row: dict) -> tuple | None:
        pi = row.get("planner_input")
        if not isinstance(pi, dict):
            return None
        defaults = pi.get("universe_defaults")
        defaults = defaults if isinstance(defaults, dict) else {}
        swarm = defaults.get("swarm_id")
        swarm_id = str(swarm) if isinstance(swarm, str) and swarm else "serial_handoff"
        max_candidates = 1 if swarm_id == "serial_handoff" else 2
        return (swarm_id, max_candidates, NA, NA)

    def _risk_baseline(row: dict) -> tuple | None:
        pi = row.get("planner_input")
        if not isinstance(pi, dict):
            return None
        issue = pi.get("issue")
        issue = issue if isinstance(issue, dict) else {}
        risk = str(issue.get("dk_risk") or "medium")
        if risk == "critical":
            return ("speculate_vote", 3, NA, NA)
        if risk == "high":
            return ("speculate_vote", 2, NA, NA)
        return ("serial_handoff", 1, NA, NA)

    gold: list[tuple] = []
    default_pairs = []
    risk_pairs = []

    for row in rows:
        label = row.get("label_action")
        if not isinstance(label, dict):
            continue
        gold_tuple = action_tuple(label)
        if gold_tuple is None:
            continue
        gold.append(gold_tuple)
        pred_default = _default_baseline(row)
        if pred_default is not None:
            default_pairs.append((pred_default, gold_tuple))
        pred_risk = _risk_baseline(row)
        if pred_risk is not None:
            risk_pairs.append((pred_risk, gold_tuple))

    report: dict[str, Any] = {
        "schema_version": "cyntra.planner_ablation_report.v1",
        "dataset": str(dataset_path),
        "split": split.lower(),
        "examples": len(gold),
        "baseline_defaults": evaluate_predictions(default_pairs).to_dict(),
        "baseline_risk": evaluate_predictions(risk_pairs).to_dict(),
        "bundles": {},
    }

    for bundle_dir in bundle_dirs:
        resolved = bundle_dir
        if not resolved.is_absolute():
            resolved = (repo_root / resolved).resolve()
        planner = OnnxPlanner(resolved)

        pairs = []
        confidences: list[float] = []
        for row in rows:
            label = row.get("label_action")
            if not isinstance(label, dict):
                continue
            gold_tuple = action_tuple(label)
            if gold_tuple is None:
                continue
            pi = row.get("planner_input")
            if not isinstance(pi, dict):
                continue
            pred = planner.predict_action(pi)
            pred_tuple = action_tuple(pred)
            if pred_tuple is None:
                continue
            pairs.append((pred_tuple, gold_tuple))
            conf = pred.get("confidence")
            if isinstance(conf, (int, float)):
                confidences.append(float(conf))

        metrics = evaluate_predictions(pairs).to_dict()
        metrics["confidence_mean"] = statistics.fmean(confidences) if confidences else None
        metrics["confidence_p10"] = _quantile(confidences, 0.10)
        metrics["confidence_p50"] = _quantile(confidences, 0.50)
        metrics["confidence_p90"] = _quantile(confidences, 0.90)
        report["bundles"][resolved.name] = {
            "bundle_dir": str(resolved),
            "metrics": metrics,
        }

    if as_json:
        console.print_json(data=report)
        return

    table = Table(title="Planner Ablations")
    table.add_column("Model")
    table.add_column("Exact")
    table.add_column("Swarm Acc")
    table.add_column("Entropy")
    table.add_column("Conf p50")
    for name, metrics in [
        ("defaults", report["baseline_defaults"]),
        ("risk", report["baseline_risk"]),
    ]:
        if not isinstance(metrics, dict):
            continue
        table.add_row(
            name,
            f"{metrics.get('exact_match'):.3f}",
            f"{metrics.get('acc_swarm'):.3f}",
            f"{metrics.get('swarm_entropy'):.3f}",
            "NA",
        )
    bundles = report.get("bundles") if isinstance(report.get("bundles"), dict) else {}
    for name, entry in bundles.items():
        metrics = entry.get("metrics") if isinstance(entry, dict) else None
        if not isinstance(metrics, dict):
            continue
        p50 = metrics.get("confidence_p50")
        table.add_row(
            str(name),
            f"{metrics.get('exact_match'):.3f}",
            f"{metrics.get('acc_swarm'):.3f}",
            f"{metrics.get('swarm_entropy'):.3f}",
            f"{p50:.3f}" if isinstance(p50, (int, float)) else "NA",
        )
    console.print(table)


@planner.command(name="eval-outcomes")
@click.option(
    "--dataset",
    "dataset_path",
    type=Path,
    default=Path(".cyntra/benches/planner_outcome_dataset_v1/dataset.jsonl"),
    show_default=True,
    help="Path to outcome dataset.jsonl (from planner build-outcome-dataset)",
)
@click.option(
    "--bundle",
    "bundle_dir",
    type=Path,
    default=None,
    help="Optional ONNX bundle directory to evaluate",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def planner_eval_outcomes(
    ctx: click.Context,
    dataset_path: Path,
    bundle_dir: Path | None,
    as_json: bool,
) -> None:
    """Evaluate policies against best-of-K outcomes (pass rate / regret vs oracle-in-bench)."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.cognition.planner.outcome_eval import evaluate_outcome_dataset

    config = KernelConfig.load(Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")))
    repo_root = config.repo_root

    if not dataset_path.is_absolute():
        dataset_path = (repo_root / dataset_path).resolve()
    if bundle_dir is not None and not bundle_dir.is_absolute():
        bundle_dir = (repo_root / bundle_dir).resolve()

    report = evaluate_outcome_dataset(dataset_path=dataset_path, bundle_dir=bundle_dir)
    if as_json:
        console.print_json(data=report)
        return

    table = Table(title="Planner Outcome Eval")
    table.add_column("Model")
    table.add_column("Pass Rate")
    table.add_column("Oracle Match")
    table.add_column("Regret (ms)")
    for name, metrics in [
        ("baseline", report.get("baseline")),
        ("onnx", report.get("model")),
    ]:
        if not isinstance(metrics, dict):
            continue
        regret = metrics.get("mean_regret_ms")
        table.add_row(
            name,
            f"{metrics.get('pass_rate'):.3f}",
            f"{metrics.get('oracle_match_rate'):.3f}"
            if metrics.get("oracle_match_rate") is not None
            else "NA",
            f"{regret:.1f}" if isinstance(regret, (int, float)) else "NA",
        )
    console.print(table)


@planner.command(name="ablate-outcomes")
@click.option(
    "--dataset",
    "dataset_path",
    type=Path,
    default=Path(".cyntra/benches/planner_outcome_dataset_v1/dataset.jsonl"),
    show_default=True,
    help="Path to outcome dataset.jsonl (from planner build-outcome-dataset)",
)
@click.option(
    "--bundle",
    "bundle_dirs",
    type=Path,
    multiple=True,
    help="ONNX bundle directory to evaluate (repeatable)",
)
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def planner_ablate_outcomes(
    ctx: click.Context,
    dataset_path: Path,
    bundle_dirs: tuple[Path, ...],
    as_json: bool,
) -> None:
    """Compare multiple planner bundles on outcome metrics (regret/pass rate vs oracle-in-bench)."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.cognition.planner.outcome_eval import evaluate_outcome_dataset

    config = KernelConfig.load(Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")))
    repo_root = config.repo_root

    if not dataset_path.is_absolute():
        dataset_path = (repo_root / dataset_path).resolve()

    baseline_report = evaluate_outcome_dataset(dataset_path=dataset_path, bundle_dir=None)
    report: dict[str, Any] = {
        "schema_version": "cyntra.planner_outcome_ablation_report.v1",
        "dataset": str(dataset_path),
        "baseline": baseline_report.get("baseline"),
        "oracle": baseline_report.get("oracle"),
        "bundles": {},
    }

    for bundle in bundle_dirs:
        resolved = bundle
        if not resolved.is_absolute():
            resolved = (repo_root / resolved).resolve()
        model_report = evaluate_outcome_dataset(dataset_path=dataset_path, bundle_dir=resolved)
        report["bundles"][resolved.name] = {
            "bundle_dir": str(resolved),
            "metrics": model_report.get("model"),
        }

    if as_json:
        console.print_json(data=report)
        return

    table = Table(title="Planner Outcome Ablations")
    table.add_column("Model")
    table.add_column("Pass Rate")
    table.add_column("Oracle Match")
    table.add_column("Regret (ms)")

    baseline = report.get("baseline") if isinstance(report.get("baseline"), dict) else None
    if baseline is not None:
        table.add_row(
            "baseline",
            f"{baseline.get('pass_rate'):.3f}",
            f"{baseline.get('oracle_match_rate'):.3f}"
            if baseline.get("oracle_match_rate") is not None
            else "NA",
            "NA",
        )

    bundles = report.get("bundles") if isinstance(report.get("bundles"), dict) else {}
    for name, entry in bundles.items():
        metrics = entry.get("metrics") if isinstance(entry, dict) else None
        if not isinstance(metrics, dict):
            continue
        regret = metrics.get("mean_regret_ms")
        table.add_row(
            str(name),
            f"{metrics.get('pass_rate'):.3f}",
            f"{metrics.get('oracle_match_rate'):.3f}"
            if metrics.get("oracle_match_rate") is not None
            else "NA",
            f"{regret:.1f}" if isinstance(regret, (int, float)) else "NA",
        )
    console.print(table)


@planner.command(name="best-of-k")
@click.option("--issue", "issue_ids", multiple=True, help="Issue id(s) to bench (repeatable)")
@click.option("--max-cases", type=int, default=None, help="Limit number of issues")
@click.option("--k", type=int, default=6, show_default=True, help="Candidates per issue")
@click.option("--seed", type=int, default=42, show_default=True)
@click.option("--universe", "universe_id", type=str, default=None, help="Universe id (optional)")
@click.option(
    "--out",
    "out_base",
    type=Path,
    default=Path(".cyntra/benches/planner_best_of_k_v1"),
    show_default=True,
    help="Base output directory (run will create a timestamped subdir)",
)
@click.option(
    "--toolchain", "toolchain_override", type=str, default=None, help="Force toolchain (debug)"
)
@click.pass_context
def planner_best_of_k(
    ctx: click.Context,
    issue_ids: tuple[str, ...],
    max_cases: int | None,
    k: int,
    seed: int,
    universe_id: str | None,
    out_base: Path,
    toolchain_override: str | None,
) -> None:
    """Run a best-of-K outcome bench to generate winner labels (can be expensive)."""
    import asyncio

    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.cognition.planner.action_space import action_space_for_swarms
    from cyntra.cognition.planner.artifacts import collect_history_candidates
    from cyntra.cognition.planner.bench import BenchConfig, run_best_of_k_bench
    from cyntra.cognition.planner.dataset import (
        infer_default_universe_id,
        load_universe_defaults,
        load_universe_swarm_ids,
    )
    from cyntra.core.state.manager import StateManager

    base_config = KernelConfig.load(Path(ctx.obj.get("config_path") or Path(".cyntra/config.yaml")))
    repo_root = base_config.repo_root

    resolved_universe = universe_id or infer_default_universe_id(repo_root) or "unknown"
    swarm_ids = load_universe_swarm_ids(repo_root, resolved_universe)
    defaults = load_universe_defaults(repo_root, resolved_universe)
    action_space = action_space_for_swarms(swarm_ids)

    state = StateManager(base_config)
    graph = state.load_beads_graph()
    issues: list[Any] = []
    wanted = set(issue_ids)
    for issue in graph.issues:
        if wanted and issue.id not in wanted:
            continue
        issues.append(issue)

    if not issues:
        raise click.ClickException("No issues selected (use --issue <id> ...)")

    now_ms = int(datetime.now(UTC).timestamp() * 1000)
    history_candidates = collect_history_candidates(repo_root=repo_root, include_world=False)
    bench_cfg = BenchConfig(
        universe_id=resolved_universe,
        universe_defaults=defaults,
        action_space=action_space,
        k=k,
        seed=seed,
        now_ms=now_ms,
        history_candidates=history_candidates,
    )

    if not out_base.is_absolute():
        out_base = (repo_root / out_base).resolve()
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    bench_dir = out_base / f"run_{stamp}"

    report = asyncio.run(
        run_best_of_k_bench(
            base_config=base_config,
            bench_dir=bench_dir,
            issues=issues,
            bench_cfg=bench_cfg,
            max_cases=max_cases,
            toolchain_override=toolchain_override,
        )
    )
    console.print(f"[green]✓[/green] Wrote best-of-K bench to {bench_dir}")
    console.print_json(data=report)


def _normalize_cocoindex_row(row: object) -> dict[str, Any] | None:
    if isinstance(row, dict):
        return row
    if isinstance(row, list):
        out: dict[str, Any] = {}
        for item in row:
            if not isinstance(item, list | tuple) or len(item) != 2:
                return None
            key, value = item
            if not isinstance(key, str):
                return None
            out[key] = value
        return out
    return None


def _encode_cyntra_query(query: str, args: dict[str, object]) -> str:
    if not args:
        return query
    lines: list[str] = []
    for key in sorted(args.keys()):
        value = args[key]
        if value is None:
            continue
        lines.append(f"{key}={value}")
    if not lines:
        return query
    return "\n".join([query.rstrip(), "[CYNTRA_ARGS]", *lines, "[/CYNTRA_ARGS]"]).strip()


def _cocoindex_server_url(server_url: str | None) -> str:
    raw = server_url or os.environ.get("CYNTRA_COCOINDEX_SERVER_URL") or "http://127.0.0.1:8020"
    return raw.rstrip("/")


def _cocoindex_query_handler(
    *,
    server_url: str,
    handler: str,
    query: str,
) -> dict[str, Any]:
    url = (
        f"{server_url}/cocoindex/api/flows/CyntraIndex/queryHandlers/{handler}"
        f"?query={urllib.parse.quote(query, safe='')}"
    )
    with urllib.request.urlopen(url) as resp:  # noqa: S310
        payload = json.loads(resp.read().decode("utf-8"))
    if not isinstance(payload, dict):
        raise click.ClickException("Invalid CocoIndex response (expected object)")
    return payload


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", value).strip("_").lower()
    return slug or "memory"


def _split_markdown_frontmatter(text: str) -> tuple[dict[str, Any], str]:
    raw = text.lstrip("\ufeff")
    if not raw.startswith("---"):
        return {}, text
    parts = raw.split("---", 2)
    if len(parts) < 3:
        return {}, text
    import yaml  # type: ignore[import-untyped]

    fm_raw = parts[1].strip("\n")
    body = parts[2].lstrip("\n")
    try:
        data = yaml.safe_load(fm_raw)
    except yaml.YAMLError:
        return {}, body
    return (data if isinstance(data, dict) else {}), body


def _render_markdown_frontmatter(frontmatter: dict[str, Any], body: str) -> str:
    import yaml  # type: ignore[import-untyped]

    fm_text = yaml.safe_dump(frontmatter, sort_keys=False).strip()
    return "\n".join(["---", fm_text, "---", "", body.lstrip("\n")]).rstrip() + "\n"


@main.group()
def memory() -> None:
    """Draft + promote Markdown memories (shared canon + private drafts)."""


@memory.group()
def membox() -> None:
    """Topic-continuous memory (Membox) utilities."""


@membox.command(name="ingest-episodes")
@click.option(
    "--episodes-root",
    type=Path,
    default=Path(".cyntra/playtest/episodes"),
    show_default=True,
    help="EpisodeTrace episodes root (expects <episode_id>/ directories).",
)
@click.option(
    "--db-path",
    type=Path,
    default=Path(".cyntra/memory/cyntra-mem.db"),
    show_default=True,
    help="SQLite memory DB path (Membox tables are created inside this DB).",
)
def membox_ingest_episodes(episodes_root: Path, db_path: Path) -> None:
    """Ingest EpisodeTrace episode directories into Membox tables."""
    from cyntra.cognition.memory.membox.integration import MemboxKernelBridge, MemboxKernelBridgeConfig
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig

    resolved_db = db_path
    resolved_episodes_root = episodes_root
    if not db_path.is_absolute() or not episodes_root.is_absolute():
        try:
            from cyntra.infra.indexing.path_rules import discover_repo_root

            repo_root = discover_repo_root(Path.cwd())
            resolved_db = db_path if db_path.is_absolute() else (repo_root / db_path).resolve()
            resolved_episodes_root = (
                episodes_root if episodes_root.is_absolute() else (repo_root / episodes_root).resolve()
            )
        except Exception:
            pass

    store = MemboxStore(config=MemboxStoreConfig(db_path=resolved_db))
    try:
        bridge = MemboxKernelBridge(
            store=store,
            config=MemboxKernelBridgeConfig(episodes_root=resolved_episodes_root),
        )

        res = bridge.ingest_episodes_root_sync(timeout_s=120.0)
        console.print(json.dumps(res, indent=2))
    finally:
        store.close()


@membox.command(name="ls")
@click.option(
    "--db-path",
    type=Path,
    default=Path(".cyntra/memory/cyntra-mem.db"),
    show_default=True,
    help="SQLite memory DB path (Membox tables are created inside this DB).",
)
@click.option("--limit", type=int, default=20, show_default=True, help="Max memboxes to show")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def membox_ls(db_path: Path, limit: int, as_json: bool) -> None:
    """List recent memboxes (topic-continuous memory segments)."""
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig

    resolved_db = db_path
    if not db_path.is_absolute():
        try:
            from cyntra.infra.indexing.path_rules import discover_repo_root

            repo_root = discover_repo_root(Path.cwd())
            resolved_db = (repo_root / db_path).resolve()
        except Exception:
            resolved_db = db_path

    store = MemboxStore(config=MemboxStoreConfig(db_path=resolved_db))
    try:
        memboxes = store.list_recent_memboxes(limit=limit)
    finally:
        store.close()

    payload = {
        "db_path": str(resolved_db),
        "count": len(memboxes),
        "memboxes": [m.to_dict() for m in memboxes],
    }
    if as_json:
        console.print(json.dumps(payload, indent=2, sort_keys=True))
        return

    table = Table(title="Memboxes")
    table.add_column("created_at", style="dim")
    table.add_column("id", style="cyan")
    table.add_column("topic")
    table.add_column("keywords", style="dim")
    table.add_column("messages", justify="right", style="dim")

    for m in memboxes:
        table.add_row(
            m.created_at.isoformat(),
            m.id,
            m.topic,
            ", ".join(m.keywords[:6]),
            str(len(m.messages)),
        )

    console.print(table)


@membox.command(name="traces")
@click.option(
    "--db-path",
    type=Path,
    default=Path(".cyntra/memory/cyntra-mem.db"),
    show_default=True,
    help="SQLite memory DB path (Membox tables are created inside this DB).",
)
@click.option("--limit", type=int, default=20, show_default=True, help="Max traces to show")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def membox_traces(db_path: Path, limit: int, as_json: bool) -> None:
    """List recent event traces (cross-membox links)."""
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig

    resolved_db = db_path
    if not db_path.is_absolute():
        try:
            from cyntra.infra.indexing.path_rules import discover_repo_root

            repo_root = discover_repo_root(Path.cwd())
            resolved_db = (repo_root / db_path).resolve()
        except Exception:
            resolved_db = db_path

    store = MemboxStore(config=MemboxStoreConfig(db_path=resolved_db))
    try:
        traces = store.list_traces(limit=limit)
    finally:
        store.close()

    payload = {
        "db_path": str(resolved_db),
        "count": len(traces),
        "traces": [t.to_dict() for t in traces],
    }
    if as_json:
        console.print(json.dumps(payload, indent=2, sort_keys=True))
        return

    table = Table(title="Membox Traces")
    table.add_column("updated_at", style="dim")
    table.add_column("id", style="cyan")
    table.add_column("summary")
    table.add_column("events", justify="right", style="dim")
    table.add_column("memboxes", justify="right", style="dim")

    for t in traces:
        table.add_row(
            t.updated_at.isoformat(),
            t.id,
            t.summary,
            str(len(t.events)),
            str(len(t.membox_ids)),
        )

    console.print(table)


@membox.command(name="preview-context")
@click.option("--workcell-id", type=str, default=None, help="Workcell id (wc-...) to load manifest from")
@click.option("--issue-id", type=str, default=None, help="Issue id to build query from (optional)")
@click.option(
    "--db-path",
    type=Path,
    default=Path(".cyntra/memory/cyntra-mem.db"),
    show_default=True,
    help="SQLite memory DB path (Membox tables are created inside this DB).",
)
@click.option("--limit", type=int, default=6, show_default=True, help="Max items to inject")
@click.option("--max-tokens", type=int, default=200, show_default=True, help="Token budget for injection")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
@click.pass_context
def membox_preview_context(
    ctx: click.Context,
    workcell_id: str | None,
    issue_id: str | None,
    db_path: Path,
    limit: int,
    max_tokens: int,
    as_json: bool,
) -> None:
    """Preview what Membox context would be injected (and why)."""
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig
    from cyntra.cognition.memory.membox.retrieval import (
        MemboxRetrieval,
        RetrievalConfig,
        build_membox_query_text,
        render_membox_context_section,
    )
    from cyntra.core.state.manager import StateManager

    if not workcell_id and not issue_id:
        raise click.ClickException("Provide either --workcell-id or --issue-id")

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root
    resolved_db = db_path if db_path.is_absolute() else (repo_root / db_path).resolve()

    manifest: dict[str, Any] = {}

    def _load_manifest(path: Path) -> dict[str, Any]:
        manifest_path = path / "manifest.json"
        if not manifest_path.exists():
            raise click.ClickException(f"manifest.json not found in: {path}")
        try:
            data = json.loads(manifest_path.read_text())
        except Exception as e:
            raise click.ClickException(f"Failed to parse manifest.json: {e}") from e
        if not isinstance(data, dict):
            raise click.ClickException("manifest.json must be a JSON object")
        return data

    selected_workcell_dir: Path | None = None
    if workcell_id:
        active = config.workcells_dir / workcell_id
        archived = config.archives_dir / workcell_id
        if active.exists():
            selected_workcell_dir = active
        elif archived.exists():
            selected_workcell_dir = archived
        else:
            raise click.ClickException(f"Workcell not found in active or archives: {workcell_id}")
        manifest = _load_manifest(selected_workcell_dir)

    # Determine issue payload for query construction
    issue_payload: Any | None = None
    manifest_issue = manifest.get("issue") if isinstance(manifest.get("issue"), dict) else None
    if manifest_issue:
        issue_payload = manifest_issue
        issue_id = str(manifest_issue.get("id") or issue_id or "").strip() or issue_id

    if issue_payload is None and issue_id:
        state = StateManager(config=config)
        graph = state.load_graph()
        issue_obj = next((i for i in graph.issues if str(i.id) == str(issue_id)), None)
        if issue_obj is None:
            raise click.ClickException(f"Issue not found: {issue_id}")
        issue_payload = issue_obj

        if not manifest:
            # Best-effort: choose the newest workcell for this issue to reuse its manifest.
            candidates: list[tuple[str, Path]] = []
            for root in (config.workcells_dir, config.archives_dir):
                if not root.exists():
                    continue
                for child in root.iterdir():
                    marker = child / ".workcell"
                    if not marker.exists():
                        continue
                    try:
                        meta = json.loads(marker.read_text())
                    except Exception:
                        continue
                    if str(meta.get("issue_id") or "") != str(issue_id):
                        continue
                    created = str(meta.get("created") or "")
                    candidates.append((created, child))
            if candidates:
                candidates.sort(key=lambda p: p[0])
                selected_workcell_dir = candidates[-1][1]
                manifest = _load_manifest(selected_workcell_dir)
            else:
                manifest = {
                    "issue": {
                        "id": issue_obj.id,
                        "title": issue_obj.title,
                        "description": issue_obj.description,
                        "acceptance_criteria": issue_obj.acceptance_criteria or [],
                        "context_files": issue_obj.context_files or [],
                        "forbidden_paths": issue_obj.dk_forbidden_paths or [],
                        "tags": issue_obj.tags or [],
                    }
                }

    if issue_payload is None:
        raise click.ClickException("Unable to resolve issue payload for query")

    query = build_membox_query_text(issue=issue_payload, manifest=manifest)

    store = MemboxStore(config=MemboxStoreConfig(db_path=resolved_db))
    try:
        retriever = MemboxRetrieval(
            store,
            config=RetrievalConfig(
                max_results=max(1, int(limit)),
                max_candidates=250,
                min_score=0.1,
                max_events_per_item=3,
                max_tokens=max(50, int(max_tokens)),
            ),
        )
        membox_context = retriever.build_context(query=query)
        stats = membox_context.get("stats") if isinstance(membox_context, dict) else None
        if isinstance(stats, dict):
            stats["db_totals"] = {"memboxes": store.count_memboxes(), "traces": store.count_traces()}
    finally:
        store.close()

    rendered_lines = render_membox_context_section(membox_context)
    rendered = "\n".join(rendered_lines).rstrip() + ("\n" if rendered_lines else "")

    payload = {
        "workcell_id": workcell_id,
        "issue_id": issue_id,
        "workcell_dir": str(selected_workcell_dir) if selected_workcell_dir is not None else None,
        "db_path": str(resolved_db),
        "query": query,
        "membox_context": membox_context,
        "rendered_markdown": rendered,
    }

    if as_json:
        console.print(json.dumps(payload, indent=2, sort_keys=True))
        return

    console.print("[bold]Query[/bold]")
    console.print(query.strip()[:800] + ("…" if len(query) > 800 else ""))
    console.print("")

    selected = (
        membox_context.get("selected") if isinstance(membox_context, dict) else None
    )
    selected_list = selected if isinstance(selected, list) else []

    table = Table(title="Injected Items")
    table.add_column("kind", style="cyan")
    table.add_column("score", justify="right", style="dim")
    table.add_column("title")
    table.add_column("matches", style="dim")
    table.add_column("token_cost", justify="right", style="dim")
    for item in selected_list:
        if not isinstance(item, dict):
            continue
        table.add_row(
            str(item.get("kind") or ""),
            f"{float(item.get('score') or 0.0):.3f}",
            str(item.get("title") or "")[:120],
            ", ".join(str(t) for t in (item.get("matched_terms") or [])[:6]),
            str(item.get("token_cost") or ""),
        )

    console.print(table)
    console.print("")

    console.print("[bold]Rendered Markdown[/bold]")
    console.print(rendered if rendered else "[dim](no membox context injected)[/dim]")


@membox.command(name="gate-coherence")
@click.option("--workcell-id", type=str, default=None, help="Workcell id (wc-...) (optional)")
@click.option(
    "--db-path",
    type=Path,
    default=Path(".cyntra/memory/cyntra-mem.db"),
    show_default=True,
    help="SQLite memory DB path (Membox tables are created inside this DB).",
)
@click.option(
    "--nontrivial-min",
    type=int,
    default=10,
    show_default=True,
    help="Minimum observation_count to consider a run nontrivial.",
)
@click.option(
    "--scan-limit",
    type=int,
    default=500,
    show_default=True,
    help="How many recent memboxes to scan for workcell-produced entries.",
)
@click.option("--json/--no-json", "as_json", default=True, show_default=True, help="JSON output")
@click.pass_context
def membox_gate_coherence(
    ctx: click.Context,
    workcell_id: str | None,
    db_path: Path,
    nontrivial_min: int,
    scan_limit: int,
    as_json: bool,
) -> None:
    """Run the lightweight `memory_coherence_v001` gate (Membox ingestion + retrieval sanity)."""
    from cyntra.infra.indexing.path_rules import discover_repo_root
    from cyntra.cognition.memory.membox.gates import MemoryCoherenceGateConfig, evaluate_memory_coherence_v001

    repo_root = discover_repo_root(Path.cwd())
    resolved_db = db_path if db_path.is_absolute() else (repo_root / db_path).resolve()

    manifest_path = Path.cwd() / "manifest.json"
    manifest: dict[str, Any] = {}
    if manifest_path.exists():
        try:
            parsed = json.loads(manifest_path.read_text())
        except Exception as e:
            raise click.ClickException(f"Failed to parse manifest.json: {e}") from e
        if isinstance(parsed, dict):
            manifest = parsed

    # Determine workcell id.
    inferred = None
    if isinstance(manifest.get("workcell_id"), str) and manifest.get("workcell_id"):
        inferred = str(manifest.get("workcell_id"))
    if not workcell_id:
        workcell_id = inferred or Path.cwd().name

    result = evaluate_memory_coherence_v001(
        workcell_id=workcell_id,
        manifest=manifest,
        db_path=resolved_db,
        config=MemoryCoherenceGateConfig(
            nontrivial_observation_min=max(0, int(nontrivial_min)),
            recent_scan_limit=max(1, int(scan_limit)),
        ),
    )

    if as_json:
        console.print(json.dumps(result, indent=2, sort_keys=True))
    else:
        console.print(result)

    if not bool(result.get("passed")):
        ctx.exit(1)


@memory.command(name="draft-from-search")
@click.option("--title", required=True, help="Memory title")
@click.option("--query", "search_query", required=True, help="Search query to pull evidence from")
@click.option("--issue-id", type=str, help="Attach to a Beads issue_id (optional but recommended)")
@click.option("--k", type=int, default=8, show_default=True, help="Top-K evidence hits to fetch")
@click.option(
    "--select",
    "select_index",
    type=int,
    default=0,
    show_default=True,
    help="Which hit index to cite (0-based)",
)
@click.option("--server-url", type=str, help="CocoIndex server URL (default: CYNTRA_COCOINDEX_SERVER_URL)")
@click.pass_context
def memory_draft_from_search(
    ctx: click.Context,
    title: str,
    search_query: str,
    issue_id: str | None,
    k: int,
    select_index: int,
    server_url: str | None,
) -> None:
    """Create a private draft memory in `.cyntra/memories/` from a CocoIndex search hit."""
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root
    draft_dir = repo_root / ".cyntra" / "memories"
    draft_dir.mkdir(parents=True, exist_ok=True)

    server = _cocoindex_server_url(server_url)
    query = _encode_cyntra_query(search_query, {"k": k})
    payload = _cocoindex_query_handler(server_url=server, handler="search_artifacts", query=query)
    raw_results = payload.get("results")
    if not isinstance(raw_results, list) or not raw_results:
        raise click.ClickException("No search results returned")

    results: list[dict[str, Any]] = []
    for row in raw_results:
        norm = _normalize_cocoindex_row(row)
        if norm:
            results.append(norm)

    if select_index < 0 or select_index >= len(results):
        raise click.ClickException(f"--select out of range (got {select_index}, results={len(results)})")

    hit = results[select_index]
    repo_path = str(hit.get("repo_path") or "")
    run_id = hit.get("run_id")
    artifact_id = hit.get("artifact_id")
    start = hit.get("start")
    end = hit.get("end")
    score = hit.get("score")
    snippet = str(hit.get("snippet") or "")

    now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    memory_id = f"mem_{_slugify(title)[:48]}_{uuid.uuid4().hex[:8]}"
    out_path = draft_dir / f"{memory_id}.md"

    excerpt_hash = hashlib.sha256(snippet.encode("utf-8")).hexdigest() if snippet else None
    citations: list[dict[str, Any]] = [
        {
            "kind": "cocoindex_chunk",
            "repo_path": repo_path or None,
            "run_id": run_id,
            "issue_id": issue_id,
            "artifact_id": artifact_id,
            "start": start,
            "end": end,
            "score": score,
            "excerpt_hash": excerpt_hash,
            "source_query": search_query,
        }
    ]

    frontmatter: dict[str, Any] = {
        "memory_id": memory_id,
        "title": title,
        "status": "draft",
        "agent": "human",
        "type": "context",
        "scope": "individual",
        "tags": [],
        "related_issue_ids": [issue_id] if issue_id else [],
        "created_at": now,
        "updated_at": now,
        "citations": citations,
    }

    body_lines: list[str] = []
    body_lines.append(f"# {title}")
    body_lines.append("")
    body_lines.append("## Memory")
    body_lines.append("")
    body_lines.append("_Write the distilled memory here._")
    body_lines.append("")
    body_lines.append("## Evidence")
    body_lines.append("")
    body_lines.append(f"- repo_path: `{repo_path}`")
    if run_id:
        body_lines.append(f"- run_id: `{run_id}`")
    if artifact_id:
        body_lines.append(f"- artifact_id: `{artifact_id}`")
    if start is not None and end is not None:
        body_lines.append(f"- span: {start}..{end}")
    if score is not None:
        body_lines.append(f"- score: {score}")
    if snippet:
        body_lines.append("")
        body_lines.append("```text")
        body_lines.append(snippet[:2000])
        body_lines.append("```")
    body = "\n".join(body_lines).rstrip() + "\n"

    out_path.write_text(_render_markdown_frontmatter(frontmatter, body), encoding="utf-8")
    console.print(f"[green]✓[/green] Wrote draft memory: {out_path}")


@memory.command(name="promote")
@click.argument("draft_path", type=Path)
@click.option(
    "--status",
    type=click.Choice(["reviewed", "canonical"], case_sensitive=False),
    default="reviewed",
    show_default=True,
)
@click.option("--keep-draft", is_flag=True, help="Keep the original draft file")
@click.pass_context
def memory_promote(
    ctx: click.Context,
    draft_path: Path,
    status: str,
    keep_draft: bool,
) -> None:
    """Promote a private draft memory into `knowledge/memories/` (shared canon)."""
    from cyntra.core.scheduler.routing import KernelConfig

    config = KernelConfig.load(ctx.obj["config_path"])
    repo_root = config.repo_root
    draft_path = draft_path if draft_path.is_absolute() else (repo_root / draft_path).resolve()
    if not draft_path.is_file():
        raise click.ClickException(f"Draft file not found: {draft_path}")

    target_dir = repo_root / "knowledge" / "memories"
    target_dir.mkdir(parents=True, exist_ok=True)

    text = draft_path.read_text(encoding="utf-8")
    frontmatter, body = _split_markdown_frontmatter(text)
    memory_id = str(frontmatter.get("memory_id") or frontmatter.get("id") or "").strip()
    if not memory_id:
        digest = hashlib.sha256(str(draft_path).encode("utf-8")).hexdigest()[:12]
        memory_id = f"mem_{digest}"
        frontmatter["memory_id"] = memory_id

    now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    frontmatter["status"] = status.lower()
    frontmatter["scope"] = frontmatter.get("scope") or "collective"
    frontmatter["updated_at"] = now
    frontmatter["visibility"] = "shared"

    out_path = target_dir / f"{memory_id}.md"
    out_path.write_text(_render_markdown_frontmatter(frontmatter, body), encoding="utf-8")
    console.print(f"[green]✓[/green] Promoted memory: {out_path}")

    if not keep_draft:
        try:
            draft_path.unlink()
        except OSError as exc:
            raise click.ClickException(f"Failed to remove draft: {exc}") from exc


@main.group()
def index() -> None:
    """Indexing + retrieval substrate (CocoIndex)."""


def _cocoindex_exe() -> str:
    exe = shutil.which("cocoindex")
    if exe:
        return exe

    local_exe = Path(sys.executable).with_name("cocoindex")
    if local_exe.exists():
        return str(local_exe)

    raise click.ClickException(
        "CocoIndex CLI not found (`cocoindex`). Install `cyntra[indexing]` or `pip install cocoindex[embeddings]`."
    )


def _cocoindex_app_target() -> str:
    return "cyntra.infra.indexing.cocoindex_app"


def _run_cocoindex(args: list[str]) -> None:
    subprocess.run(args, check=True)


@index.command(context_settings={"ignore_unknown_options": True, "allow_extra_args": True})
@click.option("--env-file", type=Path, help="Path to a CocoIndex .env file")
@click.option("--reset", is_flag=True, help="Drop existing setup before setup")
@click.option("--force", is_flag=True, help="Force setup without prompts")
@click.pass_context
def setup(ctx: click.Context, env_file: Path | None, reset: bool, force: bool) -> None:
    """Create/update CocoIndex internal storage + target schemas."""
    exe = _cocoindex_exe()
    cmd: list[str] = [exe]
    if env_file is not None:
        cmd += ["--env-file", str(env_file)]
    cmd += ["setup"]
    if reset:
        cmd += ["--reset"]
    if force:
        cmd += ["--force"]
    cmd += [_cocoindex_app_target()]
    cmd += list(ctx.args)
    _run_cocoindex(cmd)


@index.command(context_settings={"ignore_unknown_options": True, "allow_extra_args": True})
@click.option("--env-file", type=Path, help="Path to a CocoIndex .env file")
@click.option("--live", is_flag=True, help="Live update (watch for changes)")
@click.option("--reexport", is_flag=True, help="Reexport targets even if unchanged")
@click.option("--full-reprocess", is_flag=True, help="Invalidate caches and reprocess everything")
@click.option("--reset", is_flag=True, help="Drop existing setup before update")
@click.option("--force", is_flag=True, help="Force setup without prompts")
@click.option("--quiet", is_flag=True, help="Suppress stats output")
@click.pass_context
def update(
    ctx: click.Context,
    env_file: Path | None,
    live: bool,
    reexport: bool,
    full_reprocess: bool,
    reset: bool,
    force: bool,
    quiet: bool,
) -> None:
    """Incrementally update CocoIndex targets from Cyntra artifacts."""
    exe = _cocoindex_exe()
    cmd: list[str] = [exe]
    if env_file is not None:
        cmd += ["--env-file", str(env_file)]
    cmd += ["update"]
    if live:
        cmd += ["--live"]
    if reexport:
        cmd += ["--reexport"]
    if full_reprocess:
        cmd += ["--full-reprocess"]
    if reset:
        cmd += ["--reset"]
    if force:
        cmd += ["--force"]
    if quiet:
        cmd += ["--quiet"]
    cmd += [f"{_cocoindex_app_target()}:CyntraIndex"]
    cmd += list(ctx.args)
    _run_cocoindex(cmd)


@index.command(context_settings={"ignore_unknown_options": True, "allow_extra_args": True})
@click.option("--env-file", type=Path, help="Path to a CocoIndex .env file")
@click.option(
    "--address",
    type=str,
    help="Bind address in the format IP:PORT (defaults to COCOINDEX_SERVER_ADDRESS)",
)
@click.option("--cors-local", type=int, help="Allow http://localhost:<port> via CORS")
@click.option("--cors-origin", type=str, help="Comma-separated list of allowed CORS origins")
@click.option("--cors-cocoindex", is_flag=True, help="Allow https://cocoindex.io via CORS")
@click.option("--live", is_flag=True, help="Live update while serving")
@click.option("--reexport", is_flag=True, help="Reexport targets on startup")
@click.option(
    "--full-reprocess", is_flag=True, help="Invalidate caches and reprocess everything on startup"
)
@click.option("--reset", is_flag=True, help="Drop existing setup before starting server")
@click.option("--force", is_flag=True, help="Force setup without prompts")
@click.option("--reload", is_flag=True, help="Reload on code changes")
@click.option("--quiet", is_flag=True, help="Suppress stats output")
@click.pass_context
def serve(
    ctx: click.Context,
    env_file: Path | None,
    address: str | None,
    cors_local: int | None,
    cors_origin: str | None,
    cors_cocoindex: bool,
    live: bool,
    reexport: bool,
    full_reprocess: bool,
    reset: bool,
    force: bool,
    reload: bool,
    quiet: bool,
) -> None:
    """Start the CocoIndex HTTP server (query handlers + optional live updates)."""
    exe = _cocoindex_exe()
    cmd: list[str] = [exe]
    if env_file is not None:
        cmd += ["--env-file", str(env_file)]
    cmd += ["server"]
    if address is not None:
        cmd += ["--address", address]
    if cors_origin is not None:
        cmd += ["--cors-origin", cors_origin]
    if cors_cocoindex:
        cmd += ["--cors-cocoindex"]
    if cors_local is not None:
        cmd += ["--cors-local", str(cors_local)]
    if live:
        cmd += ["--live-update"]
    if reexport:
        cmd += ["--reexport"]
    if full_reprocess:
        cmd += ["--full-reprocess"]
    if reset:
        cmd += ["--reset"]
    if force:
        cmd += ["--force"]
    if reload:
        cmd += ["--reload"]
    if quiet:
        cmd += ["--quiet"]
    cmd += [_cocoindex_app_target()]
    cmd += list(ctx.args)
    _run_cocoindex(cmd)


# =============================================================================
# Temporal Dataset Commands
# =============================================================================


@main.group()
def temporal() -> None:
    """Temporal dataset management for PointWorld training."""
    pass


@temporal.command(name="package")
@click.argument("episode_dir", type=click.Path(exists=True, file_okay=False, resolve_path=True))
@click.option("--output", "-o", type=click.Path(file_okay=False), help="Output directory")
@click.option("--name", "-n", help="Dataset name (default: directory name)")
@click.option("--include-video/--no-video", default=False, help="Include video.mp4 in zip")
@click.option("--hash-files/--no-hash", default=True, help="Compute SHA256 for each file")
def temporal_package(
    episode_dir: str,
    output: str | None,
    name: str | None,
    include_video: bool,
    hash_files: bool,
) -> None:
    """Package episode directory into temporal dataset zip.

    Bundles frames, depth, poses, actions, and states into a single
    temporal_dataset.zip with manifest for training consumption.
    """
    from cyntra.fab.temporal_packager import package_temporal_dir

    episode_path = Path(episode_dir)
    output_path = Path(output) if output else episode_path.parent
    dataset_name = name or episode_path.name

    result = package_temporal_dir(
        temporal_dir=episode_path,
        output_dir=output_path,
        dataset_name=dataset_name,
        include_video=include_video,
        include_file_hashes=hash_files,
    )

    console.print(f"[green]✓[/green] Created: {result.zip_path}")
    console.print(f"  Files: {result.file_count}")
    console.print(f"  Size: {result.total_bytes / 1e6:.1f} MB")
    console.print(f"  SHA256: {result.zip_sha256[:16]}...")


@temporal.command(name="index")
@click.argument("dataset_root", type=click.Path(exists=True, file_okay=False, resolve_path=True))
@click.option("--output", "-o", type=click.Path(), help="Index output path")
def temporal_index(dataset_root: str, output: str | None) -> None:
    """Build dataset index from temporal_dataset.zip files.

    Recursively searches for .zip files with valid temporal dataset
    manifests and creates a JSONL index for training.
    """
    from cyntra.eval.playtest.temporal_dataset import build_temporal_dataset_index

    root_path = Path(dataset_root)
    output_path = Path(output) if output else None

    index_path = build_temporal_dataset_index(root_path, output_path=output_path)

    # Count entries
    with open(index_path, encoding="utf-8") as f:
        count = sum(1 for _ in f)

    console.print(f"[green]✓[/green] Index: {index_path}")
    console.print(f"  Datasets: {count}")


@temporal.command(name="validate")
@click.argument("dataset_path", type=click.Path(exists=True, resolve_path=True))
@click.option("--strict/--lenient", default=False, help="Fail on warnings in strict mode")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def temporal_validate(dataset_path: str, strict: bool, as_json: bool) -> None:
    """Validate temporal dataset integrity.

    Checks for required files, alignment between poses/actions/states,
    and validates manifest schema compliance.
    """
    from cyntra.fab.temporal_packager import validate_temporal_dataset_manifest
    from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode, list_temporal_dataset_zips

    path = Path(dataset_path)
    errors: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []
    validated_count = 0

    # Collect zips to validate
    if path.suffix == ".zip":
        zip_paths = [path]
    else:
        zip_paths = list_temporal_dataset_zips(path)

    for zip_path in zip_paths:
        try:
            episode = TemporalZipEpisode.load(zip_path)
            validated_count += 1

            # Check alignment
            pose_frames = {p.get("frame") for p in episode.poses if "frame" in p}
            action_timesteps = set(episode.actions_by_timestep.keys())

            missing_actions = pose_frames - action_timesteps
            if missing_actions:
                warnings.append({
                    "zip": str(zip_path),
                    "type": "missing_actions",
                    "count": len(missing_actions),
                    "sample": sorted(missing_actions)[:5],
                })

            # Check for mismatched counts
            if len(episode.poses) > 0 and len(episode.actions_by_timestep) > 0:
                ratio = len(episode.actions_by_timestep) / len(episode.poses)
                if ratio < 0.9:
                    warnings.append({
                        "zip": str(zip_path),
                        "type": "low_action_coverage",
                        "ratio": f"{ratio:.1%}",
                    })

        except Exception as e:
            errors.append({
                "zip": str(zip_path),
                "error": str(e),
            })

    # Output results
    result = {
        "valid": len(errors) == 0 and (not strict or len(warnings) == 0),
        "datasets_validated": validated_count,
        "errors": errors,
        "warnings": warnings,
    }

    if as_json:
        console.print(json.dumps(result, indent=2))
        return

    if errors:
        for err in errors:
            console.print(f"[red]ERROR[/red] {err['zip']}: {err['error']}")

    if warnings:
        for warn in warnings:
            console.print(f"[yellow]WARN[/yellow] {warn['zip']}: {warn['type']}")

    if result["valid"]:
        console.print(f"[green]✓[/green] Validated {validated_count} datasets")
    else:
        raise click.ClickException(f"Validation failed: {len(errors)} errors, {len(warnings)} warnings")


@temporal.command(name="stats")
@click.argument("index_path", type=click.Path(exists=True, resolve_path=True))
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def temporal_stats(index_path: str, as_json: bool) -> None:
    """Compute statistics for temporal dataset index."""
    total_frames = 0
    total_depth = 0
    total_episodes = 0
    total_actions = 0
    total_states = 0

    with open(index_path, encoding="utf-8") as f:
        for line in f:
            entry = json.loads(line)
            total_episodes += 1
            counts = entry.get("counts", {})
            total_frames += counts.get("frames", 0) or 0
            total_depth += counts.get("depth_frames", 0) or 0
            total_actions += counts.get("action_steps", 0) or 0
            total_states += counts.get("state_steps", 0) or 0

    result = {
        "episodes": total_episodes,
        "total_frames": total_frames,
        "total_depth_frames": total_depth,
        "total_actions": total_actions,
        "total_states": total_states,
        "avg_frames_per_episode": total_frames / max(1, total_episodes),
        "depth_coverage": total_depth / max(1, total_frames),
    }

    if as_json:
        console.print(json.dumps(result, indent=2))
        return

    console.print(f"Episodes: {total_episodes}")
    console.print(f"Total frames: {total_frames:,}")
    console.print(f"Total depth frames: {total_depth:,}")
    console.print(f"Total actions: {total_actions:,}")
    console.print(f"Avg frames/episode: {result['avg_frames_per_episode']:.0f}")
    console.print(f"Depth coverage: {result['depth_coverage']:.1%}")


@temporal.command(name="split")
@click.argument("index_path", type=click.Path(exists=True, resolve_path=True))
@click.option("--output-dir", "-o", type=click.Path(), required=True, help="Output directory for split files")
@click.option("--train", default=0.8, help="Training fraction (default: 0.8)")
@click.option("--val", default=0.1, help="Validation fraction (default: 0.1)")
@click.option("--test", default=0.1, help="Test fraction (default: 0.1)")
@click.option("--seed", default=42, help="Random seed for reproducibility")
def temporal_split(
    index_path: str,
    output_dir: str,
    train: float,
    val: float,
    test: float,
    seed: int,
) -> None:
    """Create train/val/test split indices.

    Shuffles datasets and splits into separate JSONL files for
    reproducible training experiments.
    """
    import random

    random.seed(seed)

    # Load all entries
    with open(index_path, encoding="utf-8") as f:
        entries = [json.loads(line) for line in f]

    if not entries:
        raise click.ClickException("No entries in index file")

    # Validate fractions
    total = train + val + test
    if not (0.99 <= total <= 1.01):
        raise click.ClickException(f"Fractions must sum to 1.0, got {total}")

    random.shuffle(entries)

    n = len(entries)
    n_train = int(n * train)
    n_val = int(n * val)

    train_set = entries[:n_train]
    val_set = entries[n_train : n_train + n_val]
    test_set = entries[n_train + n_val :]

    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    for name, data in [("train", train_set), ("val", val_set), ("test", test_set)]:
        split_path = out / f"{name}.jsonl"
        with open(split_path, "w", encoding="utf-8") as f:
            for entry in data:
                f.write(json.dumps(entry) + "\n")
        console.print(f"  {name}: {len(data)} datasets → {split_path}")

    console.print(f"[green]✓[/green] Split {n} datasets (seed={seed})")


@temporal.command(name="ls")
@click.argument("dataset_root", type=click.Path(exists=True, file_okay=False, resolve_path=True))
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def temporal_ls(dataset_root: str, as_json: bool) -> None:
    """List temporal dataset zips in a directory."""
    from cyntra.eval.playtest.temporal_dataset import list_temporal_dataset_zips, read_temporal_dataset_manifest

    root = Path(dataset_root)
    zips = list_temporal_dataset_zips(root)

    items = []
    for zip_path in zips:
        try:
            manifest, _ = read_temporal_dataset_manifest(zip_path)
            counts = manifest.get("counts", {})
            items.append({
                "path": str(zip_path.relative_to(root)),
                "name": manifest.get("dataset_name", ""),
                "frames": counts.get("frames", 0),
                "depth": counts.get("depth_frames", 0),
                "actions": counts.get("action_steps"),
            })
        except Exception:
            items.append({
                "path": str(zip_path.relative_to(root)),
                "name": "ERROR",
                "frames": 0,
                "depth": 0,
                "actions": None,
            })

    if as_json:
        console.print(json.dumps({"count": len(items), "datasets": items}, indent=2))
        return

    table = Table(title=f"Temporal Datasets in {root}")
    table.add_column("Path", style="cyan")
    table.add_column("Name")
    table.add_column("Frames", justify="right")
    table.add_column("Depth", justify="right")
    table.add_column("Actions", justify="right")

    for item in items:
        table.add_row(
            item["path"],
            item["name"],
            str(item["frames"]),
            str(item["depth"]),
            str(item["actions"]) if item["actions"] is not None else "-",
        )

    console.print(table)


# =============================================================================
# API Commands
# =============================================================================


@main.command()
@click.option("--host", default="0.0.0.0", help="Host to bind to")
@click.option("--port", default=8080, type=int, help="Port to listen on")
@click.option("--reload", is_flag=True, help="Enable auto-reload for development")
@click.pass_context
def api(ctx: click.Context, host: str, port: int, reload: bool) -> None:
    """Start the HTTP API server.

    Provides REST + WebSocket interface for multi-surface orchestration.
    Use this to connect Claude Code, ChatGPT, Codex, and other AI tools.
    """
    try:
        import uvicorn
    except ImportError:
        console.print("[red]Error:[/red] uvicorn not installed. Install with: pip install uvicorn[standard]")
        raise click.Abort() from None

    from cyntra.infra.api.server import create_app

    config_path = ctx.obj.get("config_path")

    console.print(f"[cyan]Starting Cyntra API server on {host}:{port}[/cyan]")
    console.print(f"[dim]Config: {config_path}[/dim]")
    console.print(f"[dim]Docs: http://{host}:{port}/docs[/dim]")

    app = create_app(config_path)
    uvicorn.run(app, host=host, port=port, reload=reload)


@main.group()
def keys() -> None:
    """Manage API keys for HTTP API access."""
    pass


@keys.command(name="generate")
@click.argument("name")
@click.option("--scopes", multiple=True, default=["read", "write", "dispatch"], help="Permission scopes")
def keys_generate(name: str, scopes: tuple[str, ...]) -> None:
    """Generate a new API key.

    The key is displayed once and cannot be retrieved later.
    Store it securely in your environment variables.

    Examples:
        cyntra keys generate claude-code
        cyntra keys generate chatgpt --scopes read --scopes dispatch
    """
    from cyntra.infra.api.auth import APIKeyManager

    manager = APIKeyManager()
    key = manager.generate_key(name, list(scopes))

    console.print(f"[green]Generated API key for '{name}':[/green]")
    console.print(f"[bold]{key}[/bold]")
    console.print()
    console.print("[yellow]Store this key securely - it cannot be retrieved later.[/yellow]")
    console.print(f"[dim]Scopes: {', '.join(scopes)}[/dim]")


@keys.command(name="ls")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def keys_ls(as_json: bool) -> None:
    """List all registered API keys."""
    from cyntra.infra.api.auth import APIKeyManager

    manager = APIKeyManager()
    key_list = manager.list_keys()

    if as_json:
        console.print(json.dumps({"count": len(key_list), "keys": key_list}, indent=2))
        return

    if not key_list:
        console.print("[dim]No API keys registered. Generate one with: cyntra keys generate <name>[/dim]")
        return

    table = Table(title="API Keys")
    table.add_column("Name", style="cyan")
    table.add_column("Hash Prefix", style="dim")
    table.add_column("Scopes")
    table.add_column("Created", style="dim")

    for key_data in key_list:
        table.add_row(
            key_data.get("name", ""),
            key_data.get("hash_prefix", ""),
            ", ".join(key_data.get("scopes", [])),
            key_data.get("created", "")[:10],  # Date only
        )

    console.print(table)


@keys.command(name="revoke")
@click.argument("name")
@click.confirmation_option(prompt="Are you sure you want to revoke this API key?")
def keys_revoke(name: str) -> None:
    """Revoke an API key by name."""
    from cyntra.infra.api.auth import APIKeyManager

    manager = APIKeyManager()
    if manager.revoke_key(name):
        console.print(f"[green]Revoked API key '{name}'[/green]")
    else:
        console.print(f"[red]API key '{name}' not found[/red]")
        raise click.Abort()


# ═══════════════════════════════════════════════════════════════════════════════
# Aegis Spine Commands (Truth Log Replication)
# ═══════════════════════════════════════════════════════════════════════════════


@main.group()
def spine() -> None:
    """Aegis Spine operations - signed envelopes, heads, and sync."""
    pass


@spine.group()
def reticulum() -> None:
    """Reticulum transport adapter for the Aegis Spine."""
    pass


def _normalize_reticulum_peer(value: str) -> str:
    peer = str(value or "").strip().lower()
    if peer.startswith("0x"):
        peer = peer[2:]
    return peer.replace(":", "").replace(" ", "")


def _reticulum_peerbook_path(data_dir: Path | None) -> Path:
    base = data_dir or Path(".cyntra/spine")
    return base / "reticulum_peerbook.json"


def _read_peerbook(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {"peers": [], "issuer_map": {}}
    try:
        data = json.loads(path.read_text())
    except Exception:
        return {"peers": [], "issuer_map": {}}
    peers = data.get("peers")
    issuer_map = data.get("issuer_map")
    return {
        "peers": peers if isinstance(peers, list) else [],
        "issuer_map": issuer_map if isinstance(issuer_map, dict) else {},
    }


def _write_peerbook(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(data, indent=2, sort_keys=True))
    tmp_path.replace(path)


def _merge_peerbook(existing: dict[str, Any], incoming: dict[str, Any]) -> dict[str, Any]:
    peers = existing.get("peers", [])
    if not isinstance(peers, list):
        peers = []
    incoming_peers = incoming.get("peers", [])
    if not isinstance(incoming_peers, list):
        incoming_peers = []
    merged_peers: list[str] = []
    seen: set[str] = set()
    for peer in [*peers, *incoming_peers]:
        if not isinstance(peer, str):
            continue
        norm = _normalize_reticulum_peer(peer)
        if not norm or norm in seen:
            continue
        seen.add(norm)
        merged_peers.append(norm)

    issuer_map = existing.get("issuer_map", {})
    if not isinstance(issuer_map, dict):
        issuer_map = {}
    incoming_map = incoming.get("issuer_map", {})
    if isinstance(incoming_map, dict):
        for issuer, dest in incoming_map.items():
            if not isinstance(dest, str):
                continue
            issuer_map[str(issuer)] = _normalize_reticulum_peer(dest)

    return {"peers": merged_peers, "issuer_map": issuer_map}


def _import_peerbook_data(
    *,
    data_dir: Path | None,
    input_path: Path | None,
    qr_payload: str | None,
    replace: bool,
) -> Path:
    if not input_path and not qr_payload:
        raise click.ClickException("Provide --input or --qr")

    incoming: dict[str, Any]
    if qr_payload:
        try:
            raw = base64.urlsafe_b64decode(qr_payload.encode("utf-8"))
            incoming = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            raise click.ClickException(f"Invalid QR payload: {exc}") from exc
    else:
        assert input_path is not None
        if not input_path.exists():
            raise click.ClickException(f"Input not found: {input_path}")
        text = input_path.read_text().strip()
        if input_path.suffix.lower() == ".json":
            incoming = json.loads(text) if text else {"peers": [], "issuer_map": {}}
        else:
            peers = [line.strip() for line in text.splitlines() if line.strip()]
            incoming = {"peers": peers, "issuer_map": {}}

    peerbook_path = _reticulum_peerbook_path(data_dir)
    if replace:
        merged = _merge_peerbook({"peers": [], "issuer_map": {}}, incoming)
    else:
        merged = _merge_peerbook(_read_peerbook(peerbook_path), incoming)
    _write_peerbook(peerbook_path, merged)
    return peerbook_path


@reticulum.command(name="start")
@click.option(
    "--mode",
    type=click.Choice(["inproc", "reticulum"]),
    default="inproc",
    show_default=True,
    help="Transport mode (inproc is for tests/demos; reticulum requires RNS + implementation).",
)
@click.option("--peer", "peers", multiple=True, help="Peer address (transport-specific)")
@click.option("--data-dir", type=Path, default=None, help="Data directory")
def spine_reticulum_start(mode: str, peers: tuple[str, ...], data_dir: Path | None) -> None:
    """Start the Spine Reticulum adapter.

    Notes:
    - `--mode inproc` does not communicate across processes; it is intended for tests/demos.
    - `--mode reticulum` currently requires a Reticulum host implementation (see code TODOs).
    """
    import asyncio

    from cyntra.trust.spine.reticulum.node import ReticulumAdapter, ReticulumAdapterConfig

    config = ReticulumAdapterConfig(
        data_dir=data_dir or Path(".cyntra/spine"),
        peers=list(peers),
        host_mode=mode,
    )

    async def run_adapter() -> None:
        adapter = ReticulumAdapter(config)
        await adapter.start()

        console.print("[green]Spine adapter started[/green]")
        console.print(f"[dim]Issuer: {adapter.issuer}[/dim]")
        console.print(f"[dim]Address: {adapter.address}[/dim]")
        console.print(f"[dim]Data dir: {config.data_dir}[/dim]")
        console.print("[dim]Press Ctrl+C to stop[/dim]")

        try:
            while True:
                await asyncio.sleep(60)
        finally:
            await adapter.stop()

    try:
        asyncio.run(run_adapter())
    except KeyboardInterrupt:
        console.print("\n[yellow]Shutting down...[/yellow]")


@reticulum.command(name="demo")
@click.option("--data-dir", type=Path, default=None, help="Base data directory (two subdirs are created)")
def spine_reticulum_demo(data_dir: Path | None) -> None:
    """Run an in-process demo: two adapters exchange a signed envelope."""
    import asyncio

    from cyntra.trust.spine.reticulum.node import ReticulumAdapter, ReticulumAdapterConfig

    base = data_dir or Path(".cyntra/spine-demo")

    async def run_demo() -> None:
        a = ReticulumAdapter(ReticulumAdapterConfig(data_dir=base / "a", host_mode="inproc"))
        b = ReticulumAdapter(ReticulumAdapterConfig(data_dir=base / "b", host_mode="inproc"))

        await a.start()
        await b.start()

        # Now that addresses exist, wire them together.
        a.config.peers = [b.address]
        b.config.peers = [a.address]

        envelope = await a.publish_fact(
            {
                "schema": "aegis.spine.fact.heartbeat.v1",
                "fact_id": "hb_demo",
                "node_id": a.issuer,
                "status": "healthy",
                "sent_at": "demo",
            }
        )

        await asyncio.sleep(0.1)
        received = b.store.get(envelope.envelope_hash)

        await a.stop()
        await b.stop()

        if received is None:
            raise RuntimeError("Demo failed: B did not store the envelope")

        console.print("[green]Demo OK[/green]")
        console.print(f"[dim]Envelope hash: {envelope.envelope_hash}[/dim]")

    asyncio.run(run_demo())


@reticulum.group()
def peers() -> None:
    """Manage Reticulum peerbook (USB/QR exchange)."""
    pass


@peers.command(name="export")
@click.option("--data-dir", type=Path, default=None, help="Reticulum data directory")
@click.option("--output", type=Path, default=None, help="Output file (default: stdout)")
@click.option(
    "--format",
    "fmt",
    type=click.Choice(["json", "txt", "qr"]),
    default="json",
    show_default=True,
    help="Export format",
)
def reticulum_peers_export(data_dir: Path | None, output: Path | None, fmt: str) -> None:
    """Export peerbook as JSON, newline list, or base64 QR payload."""
    peerbook_path = _reticulum_peerbook_path(data_dir)
    data = _read_peerbook(peerbook_path)

    if fmt == "txt":
        payload = "\n".join(str(p) for p in data.get("peers", []))
    else:
        raw = json.dumps(data, separators=(",", ":"), sort_keys=True).encode("utf-8")
        if fmt == "qr":
            payload = base64.urlsafe_b64encode(raw).decode("utf-8")
        else:
            payload = raw.decode("utf-8")

    if output is None:
        console.print(payload)
        return

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(payload)
    console.print(f"[green]✓[/green] Exported peerbook to {output}")


@peers.command(name="import")
@click.option("--data-dir", type=Path, default=None, help="Reticulum data directory")
@click.option("--input", "input_path", type=Path, required=False, help="Input file (json or txt)")
@click.option("--qr", "qr_payload", type=str, required=False, help="Base64 QR payload string")
@click.option(
    "--replace/--merge",
    default=False,
    show_default=True,
    help="Replace peerbook instead of merging",
)
def reticulum_peers_import(
    data_dir: Path | None,
    input_path: Path | None,
    qr_payload: str | None,
    replace: bool,
) -> None:
    """Import peerbook from JSON/TXT or a base64 QR payload."""
    peerbook_path = _import_peerbook_data(
        data_dir=data_dir,
        input_path=input_path,
        qr_payload=qr_payload,
        replace=replace,
    )
    console.print(f"[green]✓[/green] Peerbook updated: {peerbook_path}")


@reticulum.command(name="wizard")
@click.option("--data-dir", type=Path, default=None, help="Reticulum data directory")
@click.option("--mode", type=click.Choice(["reticulum", "inproc"]), default="reticulum", show_default=True)
@click.option("--import-path", type=Path, default=None, help="Peerbook import file")
@click.option("--qr", "qr_payload", type=str, default=None, help="Base64 QR payload string")
def reticulum_wizard(
    data_dir: Path | None,
    mode: str,
    import_path: Path | None,
    qr_payload: str | None,
) -> None:
    """First-boot wizard: create data dir + peerbook and print next steps."""
    base_dir = data_dir or Path(".cyntra/spine")
    base_dir.mkdir(parents=True, exist_ok=True)

    if import_path is None and qr_payload is None:
        if click.confirm("Import peers from file?", default=False):
            import_path = Path(click.prompt("Peerbook path"))
        elif click.confirm("Paste QR payload?", default=False):
            qr_payload = click.prompt("QR payload", default="", show_default=False)

    if import_path or qr_payload:
        _import_peerbook_data(
            data_dir=base_dir,
            input_path=import_path,
            qr_payload=qr_payload,
            replace=False,
        )

    peerbook_path = _reticulum_peerbook_path(base_dir)
    peerbook = _read_peerbook(peerbook_path)

    console.print("[green]✓[/green] Reticulum first-boot complete")
    console.print(f"[dim]Data dir: {base_dir}[/dim]")
    console.print(f"[dim]Peerbook: {peerbook_path}[/dim]")
    console.print(f"[dim]Peers: {len(peerbook.get('peers', []))}[/dim]")
    console.print()
    console.print("[bold]Next step[/bold]")
    console.print(
        f"  cyntra spine reticulum start --mode {mode} --data-dir {base_dir}"
        + "".join(f" --peer {p}" for p in peerbook.get("peers", []))
    )


@spine.group()
def gateway() -> None:
    """Plane gateways for Aegis Spine (NATS/libp2p scaffolding)."""
    pass


@gateway.command(name="bridge")
@click.option("--data-dir", type=Path, default=None, help="Gateway data directory")
@click.option("--nats/--no-nats", default=True, show_default=True, help="Enable Plane B (NATS)")
@click.option("--nats-server", "nats_servers", multiple=True, help="NATS server URL(s)")
@click.option("--nats-subject", default="aegis.spine.v1", show_default=True, help="NATS subject")
@click.option("--libp2p/--no-libp2p", default=True, show_default=True, help="Enable Plane A-L (libp2p)")
@click.option("--libp2p-listen", "libp2p_listen", multiple=True, help="libp2p listen multiaddr(s)")
@click.option("--libp2p-bootstrap", "libp2p_bootstrap", multiple=True, help="libp2p bootstrap multiaddr(s)")
@click.option("--reticulum/--no-reticulum", default=False, show_default=True, help="Enable Plane A-R (Reticulum)")
@click.option(
    "--reticulum-mode",
    type=click.Choice(["reticulum", "inproc"]),
    default="reticulum",
    show_default=True,
    help="Reticulum host mode (reticulum requires RNS).",
)
@click.option("--reticulum-peer", "reticulum_peers", multiple=True, help="Reticulum peer destination hashes")
@click.option("--reticulum-data-dir", type=Path, default=None, help="Reticulum plane data directory")
def spine_gateway_bridge(
    data_dir: Path | None,
    nats: bool,
    nats_servers: tuple[str, ...],
    nats_subject: str,
    libp2p: bool,
    libp2p_listen: tuple[str, ...],
    libp2p_bootstrap: tuple[str, ...],
    reticulum: bool,
    reticulum_mode: str,
    reticulum_peers: tuple[str, ...],
    reticulum_data_dir: Path | None,
) -> None:
    """Run a simple verify+forward bridge between Spine planes."""
    import asyncio

    from cyntra.trust.spine.gateway.bridge import SpinePlaneBridge, SpinePlaneBridgeConfig
    from cyntra.trust.spine.gateway.libp2p_plane import LibP2PPlaneConfig, LibP2PPlaneHost
    from cyntra.trust.spine.gateway.nats_plane import NATSPlaneConfig, NATSPlaneHost
    from cyntra.trust.spine.gateway.reticulum_plane import ReticulumPlaneConfig, ReticulumPlaneHost

    hosts = []
    if nats:
        hosts.append(
            NATSPlaneHost(
                NATSPlaneConfig(
                    servers=list(nats_servers) if nats_servers else ["nats://127.0.0.1:4222"],
                    subject=nats_subject,
                )
            )
        )
    if libp2p:
        hosts.append(
            LibP2PPlaneHost(
                LibP2PPlaneConfig(
                    listen_addrs=list(libp2p_listen) if libp2p_listen else ["/ip4/0.0.0.0/tcp/0"],
                    bootstrap_peers=list(libp2p_bootstrap),
                )
            )
        )
    if reticulum:
        hosts.append(
            ReticulumPlaneHost(
                ReticulumPlaneConfig(
                    mode=reticulum_mode,
                    data_dir=reticulum_data_dir or Path(".cyntra/spine-gateway/reticulum"),
                    peers=list(reticulum_peers),
                )
            )
        )

    if not hosts:
        raise click.ClickException("No planes enabled (use --nats and/or --libp2p)")

    config = SpinePlaneBridgeConfig(data_dir=data_dir or Path(".cyntra/spine-gateway"))

    async def run_bridge() -> None:
        bridge = SpinePlaneBridge(hosts, config)
        await bridge.start()

        console.print("[green]Spine plane bridge started[/green]")
        console.print(f"[dim]Data dir: {config.data_dir}[/dim]")
        console.print("[dim]Press Ctrl+C to stop[/dim]")

        try:
            while True:
                await asyncio.sleep(60)
        finally:
            await bridge.stop()

    try:
        asyncio.run(run_bridge())
    except KeyboardInterrupt:
        console.print("\n[yellow]Shutting down...[/yellow]")


# ═══════════════════════════════════════════════════════════════════════════════
# CNP Network Commands (Phase 1 - Gossip Layer)
# ═══════════════════════════════════════════════════════════════════════════════


@main.group()
def network() -> None:
    """CNP network operations - trail gossip and peer discovery."""
    pass


@network.command(name="start")
@click.option("--port", type=int, default=0, help="Listen port (0 for random)")
@click.option("--bootstrap", multiple=True, help="Bootstrap peer multiaddrs")
@click.option("--data-dir", type=Path, default=None, help="Data directory")
def network_start(port: int, bootstrap: tuple[str, ...], data_dir: Path | None) -> None:
    """Start the CNP network node.

    Enables trail gossip and peer discovery for the local kernel.

    Examples:
        cyntra network start
        cyntra network start --port 9000
        cyntra network start --bootstrap /ip4/192.168.1.100/tcp/9000/p2p/QmPeer...
    """
    import asyncio
    from cyntra.trust.network.node import CNPNode, NodeConfig

    config = NodeConfig(
        listen_addrs=[f"/ip4/0.0.0.0/tcp/{port}"] if port else ["/ip4/0.0.0.0/tcp/0"],
        bootstrap_peers=list(bootstrap),
        data_dir=data_dir or Path(".cyntra/network"),
    )

    async def run_node():
        node = CNPNode(config)
        await node.start()
        console.print(f"[green]CNP node started:[/green] {node.peer_id}")
        console.print(f"[dim]Data dir: {config.data_dir}[/dim]")
        console.print("[dim]Press Ctrl+C to stop[/dim]")

        try:
            while True:
                await asyncio.sleep(60)
                stats = node.stats()
                console.print(
                    f"[dim]Peers: {stats.peer_count} | "
                    f"Trails: {stats.trail_count} | "
                    f"Received: {stats.trails_received} | "
                    f"Sent: {stats.trails_sent}[/dim]"
                )
        except asyncio.CancelledError:
            pass
        finally:
            await node.stop()

    try:
        asyncio.run(run_node())
    except KeyboardInterrupt:
        console.print("\n[yellow]Shutting down...[/yellow]")


@network.command(name="status")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def network_status(as_json: bool) -> None:
    """Show network status and statistics."""
    from cyntra.trust.network.store.trails import TrailStore
    from cyntra.trust.network.store.peers import PeerStore

    data_dir = Path(".cyntra/network")

    if not data_dir.exists():
        if as_json:
            console.print(json.dumps({"status": "not_initialized"}))
        else:
            console.print("[yellow]Network not initialized. Run 'cyntra network start' first.[/yellow]")
        return

    trail_store = TrailStore(data_dir / "trails.db")
    peer_store = PeerStore(data_dir / "peers.db")

    trail_stats = trail_store.stats()
    peer_counts = peer_store.count()

    if as_json:
        console.print(json.dumps({
            "status": "initialized",
            "trails": trail_stats,
            "peers": peer_counts,
        }, indent=2))
        return

    console.print("[bold]CNP Network Status[/bold]\n")

    # Trails
    console.print(f"[cyan]Trails:[/cyan] {trail_stats['total_trails']}")
    console.print(f"  Avg strength: {trail_stats['avg_strength']:.3f}")
    console.print(f"  Total citations: {trail_stats['total_citations']}")
    if trail_stats['by_action_type']:
        console.print("  By type:")
        for action_type, count in sorted(trail_stats['by_action_type'].items()):
            console.print(f"    {action_type}: {count}")

    console.print()

    # Peers
    total_peers = sum(peer_counts.values())
    console.print(f"[cyan]Peers:[/cyan] {total_peers}")
    for status, count in sorted(peer_counts.items()):
        console.print(f"  {status}: {count}")


@network.command(name="trails")
@click.option("--action", type=str, help="Filter by action type")
@click.option("--language", type=str, help="Filter by language")
@click.option("--min-strength", type=float, default=0.1, help="Minimum strength")
@click.option("--limit", type=int, default=20, help="Max results")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def network_trails(
    action: str | None,
    language: str | None,
    min_strength: float,
    limit: int,
    as_json: bool,
) -> None:
    """List trails in the local store."""
    from cyntra.trust.network.store.trails import TrailStore
    from cyntra.trust.network.schemas import TrailQuery, ActionType

    data_dir = Path(".cyntra/network")
    if not data_dir.exists():
        console.print("[yellow]Network not initialized.[/yellow]")
        return

    trail_store = TrailStore(data_dir / "trails.db")

    query = TrailQuery(
        action_type=ActionType(action) if action else None,
        language=language,
        min_strength=min_strength,
        limit=limit,
    )

    trails = trail_store.query(query)

    if as_json:
        from cyntra.trust.network.protocols.trails import trail_to_dict
        console.print(json.dumps([trail_to_dict(t) for t in trails], indent=2, default=str))
        return

    if not trails:
        console.print("[dim]No trails found matching criteria.[/dim]")
        return

    table = Table(title=f"Trails ({len(trails)})")
    table.add_column("ID", style="dim", width=8)
    table.add_column("Action", style="cyan")
    table.add_column("Language")
    table.add_column("Success")
    table.add_column("Strength", justify="right")
    table.add_column("Citations", justify="right")
    table.add_column("Description", max_width=40)

    for trail in trails:
        table.add_row(
            trail.id[:8],
            trail.action_type.value,
            trail.context.language,
            "[green]✓[/green]" if trail.outcome.success else "[red]✗[/red]",
            f"{trail.strength:.2f}",
            str(trail.citations),
            trail.action_description[:40] + "..." if len(trail.action_description) > 40 else trail.action_description,
        )

    console.print(table)


@network.command(name="peers")
@click.option("--status", type=str, help="Filter by status (connected, discovered, etc)")
@click.option("--limit", type=int, default=20, help="Max results")
@click.option("--json", "as_json", is_flag=True, help="JSON output")
def network_peers(status: str | None, limit: int, as_json: bool) -> None:
    """List known peers."""
    from cyntra.trust.network.store.peers import PeerStore, PeerStatus

    data_dir = Path(".cyntra/network")
    if not data_dir.exists():
        console.print("[yellow]Network not initialized.[/yellow]")
        return

    peer_store = PeerStore(data_dir / "peers.db")

    if status:
        peers = peer_store.list_by_status(PeerStatus(status), limit=limit)
    else:
        peers = peer_store.list_active(limit=limit)

    if as_json:
        console.print(json.dumps([{
            "peer_id": p.peer_id,
            "status": p.status.value,
            "reputation": p.reputation_score,
            "trails_received": p.trails_received,
            "trails_sent": p.trails_sent,
            "last_seen": p.last_seen.isoformat(),
        } for p in peers], indent=2))
        return

    if not peers:
        console.print("[dim]No peers found.[/dim]")
        return

    table = Table(title=f"Peers ({len(peers)})")
    table.add_column("Peer ID", style="cyan", width=20)
    table.add_column("Status")
    table.add_column("Reputation", justify="right")
    table.add_column("Trails ↓", justify="right")
    table.add_column("Trails ↑", justify="right")
    table.add_column("Last Seen", style="dim")

    for peer in peers:
        status_style = {
            "connected": "green",
            "discovered": "yellow",
            "disconnected": "dim",
            "banned": "red",
        }.get(peer.status.value, "white")

        table.add_row(
            peer.peer_id[:20],
            f"[{status_style}]{peer.status.value}[/{status_style}]",
            f"{peer.reputation_score:.2f}",
            str(peer.trails_received),
            str(peer.trails_sent),
            peer.last_seen.strftime("%Y-%m-%d %H:%M"),
        )

    console.print(table)


@network.command(name="publish")
@click.argument("receipt_path", type=Path)
@click.option("--description", type=str, help="Trail description")
def network_publish(receipt_path: Path, description: str | None) -> None:
    """Publish a trail from a run receipt.

    Extracts trail information from a signed run receipt and
    publishes it to the network for other kernels to discover.

    Examples:
        cyntra network publish .cyntra/runs/abc123/receipt.json
        cyntra network publish receipt.json --description "Fixed auth bug"
    """
    from cyntra.trust.network.store.trails import TrailStore
    from cyntra.trust.network.schemas import (
        Trail, ActionType, StateFeatures, TrailOutcome, TrailContext, TaskComplexity
    )

    if not receipt_path.exists():
        console.print(f"[red]Receipt not found: {receipt_path}[/red]")
        raise click.Abort()

    # Load receipt
    with open(receipt_path) as f:
        receipt_data = json.load(f)

    receipt = receipt_data.get("receipt", receipt_data)

    # Extract trail info
    trail = Trail(
        action_type=ActionType.OTHER,  # Could infer from commit message
        action_description=description or receipt.get("task", {}).get("title", "Unknown task"),
        outcome=TrailOutcome(
            success=receipt.get("verdict", {}).get("passed", False),
            tests_passed=receipt.get("verdict", {}).get("gates_passed", 0),
            tests_failed=receipt.get("verdict", {}).get("gates_failed", 0),
            token_count=receipt.get("summary", {}).get("tokens", {}).get("total", 0),
            duration_ms=int(receipt.get("summary", {}).get("duration_ms", 0)),
        ),
        context=TrailContext(
            language="python",  # Could infer from file extensions
            task_complexity=TaskComplexity.MODERATE,
        ),
        receipt_hash=hashlib.sha256(json.dumps(receipt_data).encode()).hexdigest(),
    )

    # Store trail
    data_dir = Path(".cyntra/network")
    data_dir.mkdir(parents=True, exist_ok=True)
    trail_store = TrailStore(data_dir / "trails.db")
    trail_store.insert(trail)

    console.print(f"[green]Published trail:[/green] {trail.id[:8]}")
    console.print(f"  Action: {trail.action_type.value}")
    console.print(f"  Success: {trail.outcome.success}")
    console.print(f"  Description: {trail.action_description}")


@network.command(name="decay")
@click.option("--rate", type=float, default=0.01, help="Decay rate per day (default 0.01)")
@click.option("--prune", is_flag=True, help="Also prune weak trails")
def network_decay(rate: float, prune: bool) -> None:
    """Apply decay to all trails and optionally prune weak ones."""
    from cyntra.trust.network.store.trails import TrailStore

    data_dir = Path(".cyntra/network")
    if not data_dir.exists():
        console.print("[yellow]Network not initialized.[/yellow]")
        return

    trail_store = TrailStore(data_dir / "trails.db")

    # Apply decay
    updated = trail_store.decay_all(rate)
    console.print(f"[green]Decayed {updated} trails[/green]")

    # Optionally prune
    if prune:
        pruned = trail_store.prune(min_strength=0.01)
        console.print(f"[yellow]Pruned {pruned} weak trails[/yellow]")


# =============================================================================
# Attestation Commands (CNP Phase 2: Multi-chain attestation)
# =============================================================================


@main.group()
def attest() -> None:
    """Multi-chain attestation for run receipts."""
    pass


@attest.command(name="receipt")
@click.argument("receipt_path", type=click.Path(exists=True))
@click.option("--rekor/--no-rekor", default=True, help="Publish to Rekor")
@click.option("--eas/--no-eas", default=False, help="Publish to EAS on Base")
@click.option("--solana/--no-solana", default=False, help="Publish to Solana")
@click.option("--key", type=click.Path(exists=True), help="Signing key path")
@click.option("--output", "-o", type=click.Path(), help="Output bundle path")
def attest_receipt(
    receipt_path: str,
    rekor: bool,
    eas: bool,
    solana: bool,
    key: str | None,
    output: str | None,
) -> None:
    """Attest a run receipt to multiple chains."""
    import asyncio
    import json
    import hashlib

    from cyntra.trust.attestation.pipeline import AttestationPipeline, AttestationConfig

    receipt_path = Path(receipt_path)
    receipt_data = json.loads(receipt_path.read_text())

    # Compute receipt hash
    canonical = json.dumps(receipt_data, sort_keys=True, separators=(",", ":"))
    receipt_hash = hashlib.sha256(canonical.encode()).hexdigest()

    console.print(f"[bold]Receipt hash:[/bold] 0x{receipt_hash}")

    # Configure pipeline
    config = AttestationConfig(
        rekor_enabled=rekor,
        eas_enabled=eas,
        solana_enabled=solana,
        signing_key_path=Path(key) if key else None,
    )

    pipeline = AttestationPipeline(config)

    # Run attestation
    async def run():
        return await pipeline.attest(receipt_hash, receipt_data)

    result = asyncio.run(run())

    if result.success:
        console.print(f"\n[green]Attestation successful![/green]")
        console.print(f"Chains: {', '.join(result.chains_succeeded)}")

        if result.bundle:
            for chain in result.bundle.chains:
                att = result.bundle.get_chain(chain)
                if hasattr(att, 'uuid'):
                    console.print(f"  - {chain}: {att.uuid}")
                elif hasattr(att, 'uid'):
                    console.print(f"  - {chain}: {att.uid}")
                elif hasattr(att, 'signature'):
                    console.print(f"  - {chain}: {att.signature[:20]}...")

            # Save bundle
            if output:
                output_path = Path(output)
            else:
                output_path = receipt_path.with_suffix(".attestation.json")

            pipeline.save_bundle(result.bundle, output_path)
            console.print(f"\n[dim]Bundle saved to: {output_path}[/dim]")
    else:
        console.print(f"\n[red]Attestation failed![/red]")
        for error in result.errors:
            console.print(f"  - {error}")


@attest.command(name="verify")
@click.argument("bundle_path", type=click.Path(exists=True))
@click.option("--receipt", type=click.Path(exists=True), help="Original receipt for hash comparison")
def attest_verify(bundle_path: str, receipt: str | None) -> None:
    """Verify an attestation bundle."""
    import asyncio
    import json
    import hashlib

    from cyntra.trust.attestation.pipeline import AttestationPipeline
    from cyntra.trust.attestation.schemas import AttestationBundle

    bundle_path = Path(bundle_path)
    bundle_data = json.loads(bundle_path.read_text())
    bundle = AttestationBundle.from_dict(bundle_data)

    console.print(f"[bold]Bundle:[/bold] {bundle_path}")
    console.print(f"[bold]Receipt hash:[/bold] 0x{bundle.receipt_hash}")
    console.print(f"[bold]Chains:[/bold] {', '.join(bundle.chains)}")
    console.print(f"[bold]Created:[/bold] {bundle.created_at}")

    # Optionally verify against receipt
    expected_hash = bundle.receipt_hash
    if receipt:
        receipt_path = Path(receipt)
        receipt_data = json.loads(receipt_path.read_text())
        canonical = json.dumps(receipt_data, sort_keys=True, separators=(",", ":"))
        computed_hash = hashlib.sha256(canonical.encode()).hexdigest()

        if computed_hash.lower() == bundle.receipt_hash.lower():
            console.print("\n[green]Receipt hash matches bundle.[/green]")
        else:
            console.print("\n[red]Receipt hash mismatch![/red]")
            console.print(f"  Expected: 0x{bundle.receipt_hash}")
            console.print(f"  Computed: 0x{computed_hash}")
            return

        expected_hash = computed_hash

    # Verify each chain
    pipeline = AttestationPipeline()

    async def run():
        return await pipeline.verify(bundle, expected_hash)

    console.print("\n[bold]Verifying attestations...[/bold]")
    results = asyncio.run(run())

    all_valid = True
    for chain, valid in results.items():
        if valid:
            console.print(f"  [green]{chain}: Valid[/green]")
        else:
            console.print(f"  [red]{chain}: Invalid or unverified[/red]")
            all_valid = False

    if all_valid and results:
        console.print("\n[green]All attestations verified![/green]")


@attest.command(name="status")
def attest_status() -> None:
    """Show attestation pipeline status."""
    console.print("[bold]Attestation Pipeline Status[/bold]\n")

    # Check Rekor availability
    import httpx

    try:
        response = httpx.get("https://rekor.sigstore.dev/api/v1/log", timeout=5)
        if response.status_code == 200:
            info = response.json()
            console.print(f"[green]Rekor:[/green] Connected")
            console.print(f"  Tree size: {info.get('treeSize', 'unknown')}")
        else:
            console.print(f"[yellow]Rekor:[/yellow] Status {response.status_code}")
    except Exception as e:
        console.print(f"[red]Rekor:[/red] Unavailable ({e})")

    # EAS status
    console.print(f"[yellow]EAS (Base):[/yellow] Not yet implemented")

    # Solana status
    console.print(f"[yellow]Solana Aegis:[/yellow] Not yet implemented")


@attest.command(name="lookup")
@click.argument("hash_hex")
@click.option("--chain", type=click.Choice(["rekor", "eas", "solana"]), default="rekor")
def attest_lookup(hash_hex: str, chain: str) -> None:
    """Look up attestation by receipt hash."""
    import asyncio

    from cyntra.trust.attestation.rekor import RekorClient

    hash_hex = hash_hex.removeprefix("0x")
    console.print(f"[bold]Looking up:[/bold] 0x{hash_hex}")

    if chain == "rekor":
        async def search():
            async with RekorClient() as client:
                return await client.search_by_hash(hash_hex)

        uuids = asyncio.run(search())

        if uuids:
            console.print(f"\n[green]Found {len(uuids)} entries in Rekor:[/green]")
            for uuid in uuids:
                console.print(f"  - {uuid}")
                console.print(f"    https://search.sigstore.dev/?uuid={uuid}")
        else:
            console.print("\n[yellow]No entries found in Rekor.[/yellow]")
    else:
        console.print(f"\n[yellow]{chain} lookup not yet implemented.[/yellow]")


# =============================================================================
# Cockpit - Development environment management
# =============================================================================


@main.group()
def cockpit() -> None:
    """Manage development cockpits (scoped environments with skills + knowledge)."""
    pass


@cockpit.command(name="list")
@click.option("--json", "json_output", is_flag=True, help="Output as JSON")
def cockpit_list(json_output: bool) -> None:
    """List all available cockpits."""
    from cyntra.domain.cockpit.manager import CockpitManager
    from cyntra.domain.cockpit.registry import BUILTIN_COCKPITS

    manager = CockpitManager(Path.cwd())
    cockpits = manager.list_cockpits()

    # Include built-in cockpits not on disk
    cockpit_ids = {c.id for c in cockpits}
    for cid, cp in BUILTIN_COCKPITS.items():
        if cid not in cockpit_ids:
            cockpits.append(cp)

    if json_output:
        data = [
            {
                "id": c.id,
                "name": c.name,
                "description": c.config.description[:100] if c.config.description else "",
                "template": c.config.workcell_template,
                "tags": c.config.tags,
            }
            for c in cockpits
        ]
        console.print(json.dumps(data, indent=2))
        return

    table = Table(title="Available Cockpits")
    table.add_column("ID", style="cyan")
    table.add_column("Name", style="green")
    table.add_column("Template", style="yellow")
    table.add_column("Tags")

    for cp in sorted(cockpits, key=lambda c: c.id):
        table.add_row(
            cp.id,
            cp.name,
            cp.config.workcell_template,
            ", ".join(cp.config.tags[:3]),
        )

    console.print(table)


@cockpit.command(name="info")
@click.argument("cockpit_id")
@click.option("--json", "json_output", is_flag=True, help="Output as JSON")
def cockpit_info(cockpit_id: str, json_output: bool) -> None:
    """Show detailed information about a cockpit."""
    from cyntra.domain.cockpit.manager import CockpitManager

    manager = CockpitManager(Path.cwd())
    cp = manager.get_cockpit(cockpit_id)

    if not cp:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise SystemExit(1)

    cp = manager.resolve_cockpit(cp)

    if json_output:
        data = {
            "id": cp.id,
            "name": cp.name,
            "description": cp.config.description,
            "version": cp.config.version,
            "template": cp.config.workcell_template,
            "skills": {
                "core": cp.config.skills.core,
                "optional": cp.config.skills.optional,
                "available": cp.get_available_skills(),
            },
            "routing": {
                "default_toolchain": cp.config.routing.default_toolchain,
                "speculation_enabled": cp.config.routing.speculation_enabled,
            },
            "tags": cp.config.tags,
        }
        console.print(json.dumps(data, indent=2))
        return

    console.print(f"\n[bold cyan]{cp.name}[/bold cyan] ({cp.id})")
    console.print(f"[dim]{cp.config.description}[/dim]\n")
    console.print(f"[yellow]Template:[/yellow] {cp.config.workcell_template}")
    console.print(f"[yellow]Version:[/yellow] {cp.config.version}")

    console.print("\n[bold]Skills:[/bold]")
    console.print(f"  Core: {', '.join(cp.config.skills.core[:5])}")
    if cp.config.skills.optional:
        console.print(f"  Optional: {', '.join(cp.config.skills.optional[:5])}")

    console.print("\n[bold]Routing:[/bold]")
    console.print(f"  Default toolchain: {cp.config.routing.default_toolchain}")
    console.print(f"  Speculation: {'enabled' if cp.config.routing.speculation_enabled else 'disabled'}")

    if cp.config.tags:
        console.print(f"\n[bold]Tags:[/bold] {', '.join(cp.config.tags)}")


@cockpit.command(name="fork")
@click.argument("source_id")
@click.argument("new_id")
@click.option("--name", "-n", help="New cockpit name")
def cockpit_fork(source_id: str, new_id: str, name: str | None) -> None:
    """Fork a cockpit to create a customized version."""
    from cyntra.domain.cockpit.manager import CockpitManager

    manager = CockpitManager(Path.cwd())

    try:
        new_cp = manager.fork(source_id, new_id, new_name=name)
        console.print(f"[green]Forked cockpit:[/green] {source_id} -> {new_id}")
        console.print(f"  Path: {new_cp.source_path}")
        console.print("\nEdit the cockpit.yaml to customize your cockpit.")
    except ValueError as e:
        console.print(f"[red]Error: {e}[/red]")
        raise SystemExit(1)


@cockpit.command(name="delete")
@click.argument("cockpit_id")
@click.option("--force", "-f", is_flag=True, help="Force delete")
def cockpit_delete(cockpit_id: str, force: bool) -> None:
    """Delete a user-defined cockpit."""
    from cyntra.domain.cockpit.manager import CockpitManager

    manager = CockpitManager(Path.cwd())

    try:
        if manager.delete(cockpit_id, force=force):
            console.print(f"[green]Deleted cockpit:[/green] {cockpit_id}")
        else:
            console.print(f"[yellow]Cockpit not found:[/yellow] {cockpit_id}")
    except ValueError as e:
        console.print(f"[red]Error: {e}[/red]")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
