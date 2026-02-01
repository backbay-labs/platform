"""
Cockpit CLI commands (v2).

Usage:
    cyntra cockpit list              # List available cockpits
    cyntra cockpit info <id>         # Show cockpit details
    cyntra cockpit enter <id>        # Enter a cockpit session
    cyntra cockpit exit <id>         # Exit a cockpit session
    cyntra cockpit fork <id> <new>   # Fork a cockpit
    cyntra cockpit delete <id>       # Delete a user cockpit
    cyntra cockpit sessions          # List active sessions

    # V2 commands
    cyntra cockpit validate <id>     # Run smoke tests on a cockpit
    cyntra cockpit preview-scope <id> # Preview files visible in scope
    cyntra cockpit estimate <id>     # Estimate token usage
    cyntra cockpit test <id>         # Run full validation with benchmarks
    cyntra cockpit context <id>      # Show agent context for cockpit
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated

import structlog
import typer
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.tree import Tree

from cyntra.domain.cockpit.manager_v2 import CockpitManagerV2
from cyntra.domain.cockpit.routing import TaskContext

logger = structlog.get_logger()
console = Console()

app = typer.Typer(
    name="cockpit",
    help="Manage development cockpits",
    no_args_is_help=True,
)


def get_manager() -> CockpitManagerV2:
    """Get cockpit manager for current repo."""
    # Find repo root
    cwd = Path.cwd()
    repo_root = cwd

    # Walk up to find .git or .cyntra
    for parent in [cwd, *cwd.parents]:
        if (parent / ".git").exists() or (parent / ".cyntra").exists():
            repo_root = parent
            break

    return CockpitManagerV2(repo_root)


@app.command("list")
def list_cockpits(
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """List all available cockpits."""
    manager = get_manager()
    cockpits = manager.list_cockpits()

    if json_output:
        data = [
            {
                "id": c.id,
                "name": c.name,
                "description": c.description[:100] if c.description else "",
                "version": c.version,
                "tags": c.metadata.tags,
            }
            for c in cockpits
        ]
        console.print_json(json.dumps(data, indent=2))
        return

    table = Table(title="Available Cockpits")
    table.add_column("ID", style="cyan")
    table.add_column("Name", style="green")
    table.add_column("Version", style="yellow")
    table.add_column("Tags")

    for cockpit in sorted(cockpits, key=lambda c: c.id):
        table.add_row(
            cockpit.id,
            cockpit.name,
            cockpit.version,
            ", ".join(cockpit.metadata.tags[:3]),
        )

    console.print(table)


@app.command("info")
def cockpit_info(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID")],
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """Show detailed information about a cockpit."""
    manager = get_manager()
    cockpit = manager.get_cockpit(cockpit_id)

    if not cockpit:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise typer.Exit(1)

    if json_output:
        console.print_json(json.dumps(cockpit.to_dict(), indent=2))
        return

    console.print(f"\n[bold cyan]{cockpit.name}[/bold cyan] ({cockpit.id})")
    console.print(f"[dim]{cockpit.description}[/dim]\n")
    console.print(f"[yellow]Version:[/yellow] {cockpit.version}")

    # Scope
    console.print("\n[bold]Scope:[/bold]")
    console.print(f"  Mode: {cockpit.scope.mode.value}")
    console.print(f"  Include: {', '.join(cockpit.scope.include[:3])}")
    if cockpit.scope.exclude:
        console.print(f"  Exclude: {', '.join(cockpit.scope.exclude[:3])}")

    # Skills
    console.print("\n[bold]Skills:[/bold]")
    core_skills = [s.id for s in cockpit.skills.core[:5]]
    console.print(f"  Core: {', '.join(core_skills)}")
    if cockpit.skills.optional:
        optional_skills = [s.id for s in cockpit.skills.optional[:3]]
        console.print(f"  Optional: {', '.join(optional_skills)}")
    if cockpit.skills.bundles:
        console.print(f"  Bundles: {', '.join(b.id for b in cockpit.skills.bundles)}")

    # Knowledge
    console.print("\n[bold]Knowledge:[/bold]")
    console.print(f"  Token budget: {cockpit.knowledge.total_budget:,}")
    console.print(f"  Strategy: {cockpit.knowledge.strategy.value}")
    console.print(f"  Static sources: {len(cockpit.knowledge.static)}")
    console.print(f"  Dynamic sources: {len(cockpit.knowledge.dynamic)}")

    # Routing
    console.print("\n[bold]Routing:[/bold]")
    console.print(f"  Default toolchain: {cockpit.routing.default_toolchain}")
    console.print(f"  Speculation: {'enabled' if cockpit.routing.speculation.enabled else 'disabled'}")
    console.print(f"  Task rules: {len(cockpit.routing.task_routing)}")

    # Personality
    console.print("\n[bold]Personality:[/bold]")
    console.print(f"  Style: {cockpit.personality.style.value}")
    console.print(f"  Autonomy: {cockpit.personality.autonomy.value}")
    console.print(f"  Risk tolerance: {cockpit.personality.risk_tolerance.value}")

    # Testing
    console.print("\n[bold]Testing:[/bold]")
    console.print(f"  Smoke tests: {len(cockpit.testing.smoke)}")
    console.print(f"  Benchmark scenarios: {len(cockpit.testing.benchmarks.scenarios)}")

    if cockpit.metadata.tags:
        console.print(f"\n[bold]Tags:[/bold] {', '.join(cockpit.metadata.tags)}")


@app.command("validate")
def validate_cockpit(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID to validate")],
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """Run smoke tests to validate a cockpit configuration."""
    manager = get_manager()
    cockpit = manager.get_cockpit(cockpit_id)

    if not cockpit:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise typer.Exit(1)

    console.print(f"[dim]Validating {cockpit_id}...[/dim]")
    report = manager.validate(cockpit_id, include_benchmarks=False)

    if json_output:
        console.print_json(json.dumps(report.to_dict(), indent=2))
        return

    # Show results
    status = "[green]PASSED[/green]" if report.passed else "[red]FAILED[/red]"
    console.print(f"\n[bold]Validation: {status}[/bold]")
    console.print(f"Duration: {report.total_duration_ms:.0f}ms\n")

    # Smoke test results
    if report.smoke_results:
        console.print("[bold]Smoke Tests:[/bold]")
        for result in report.smoke_results:
            icon = "[green]✓[/green]" if result.passed else "[red]✗[/red]"
            console.print(f"  {icon} {result.name} ({result.test_type.value})")
            if result.message:
                console.print(f"      {result.message}")

    console.print(f"\nSummary: {report.smoke_passed} passed, {report.smoke_failed} failed")

    if not report.passed:
        raise typer.Exit(1)


@app.command("test")
def test_cockpit(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID to test")],
    benchmarks: Annotated[bool, typer.Option("--benchmarks", "-b", help="Include benchmark scenarios")] = False,
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """Run full validation including benchmarks."""
    manager = get_manager()
    cockpit = manager.get_cockpit(cockpit_id)

    if not cockpit:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise typer.Exit(1)

    console.print(f"[dim]Testing {cockpit_id}...[/dim]")
    report = manager.validate(cockpit_id, include_benchmarks=benchmarks)

    if json_output:
        console.print_json(json.dumps(report.to_dict(), indent=2))
        return

    # Show markdown report
    console.print(Panel(report.to_markdown(), title="Validation Report"))

    if not report.passed:
        raise typer.Exit(1)


@app.command("preview-scope")
def preview_scope(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID")],
    limit: Annotated[int, typer.Option("--limit", "-l", help="Max files to show")] = 50,
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """Preview files that would be visible in the cockpit scope."""
    manager = get_manager()
    cockpit = manager.get_cockpit(cockpit_id)

    if not cockpit:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise typer.Exit(1)

    files = manager.preview_scope(cockpit_id)

    if json_output:
        console.print_json(json.dumps(files[:limit], indent=2))
        return

    console.print(f"\n[bold]Scope Preview: {cockpit_id}[/bold]")
    console.print(f"[dim]Mode: {cockpit.scope.mode.value}[/dim]\n")

    # Build tree structure
    tree = Tree(f"[bold]{cockpit_id}[/bold]")

    # Group files by top-level directory
    by_dir: dict[str, list[str]] = {}
    for f in files[:limit]:
        parts = f.split("/")
        top_dir = parts[0] if len(parts) > 1 else "."
        by_dir.setdefault(top_dir, []).append(f)

    for dir_name, dir_files in sorted(by_dir.items()):
        branch = tree.add(f"[cyan]{dir_name}/[/cyan]")
        for f in sorted(dir_files)[:10]:
            branch.add(f"[dim]{f}[/dim]")
        if len(dir_files) > 10:
            branch.add(f"[dim]... and {len(dir_files) - 10} more[/dim]")

    console.print(tree)
    console.print(f"\n[dim]Total files: {len(files)} (showing {min(limit, len(files))})[/dim]")


@app.command("estimate")
def estimate_tokens(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID")],
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """Estimate token usage for a cockpit."""
    manager = get_manager()
    cockpit = manager.get_cockpit(cockpit_id)

    if not cockpit:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise typer.Exit(1)

    estimates = manager.estimate_tokens(cockpit_id)

    if json_output:
        console.print_json(json.dumps(estimates, indent=2))
        return

    console.print(f"\n[bold]Token Estimates: {cockpit_id}[/bold]\n")

    table = Table()
    table.add_column("Component", style="cyan")
    table.add_column("Tokens", justify="right", style="yellow")
    table.add_column("% of Budget", justify="right")

    total = estimates.get("total_estimate", 0)

    table.add_row(
        "Scope (files)",
        f"{estimates.get('scope_estimate', 0):,}",
        f"{estimates.get('scope_estimate', 0) / max(total, 1) * 100:.1f}%",
    )
    table.add_row(
        "Knowledge budget",
        f"{estimates.get('knowledge_budget', 0):,}",
        f"{estimates.get('knowledge_budget', 0) / max(total, 1) * 100:.1f}%",
    )
    table.add_row(
        "[bold]Total estimate[/bold]",
        f"[bold]{total:,}[/bold]",
        "[bold]100%[/bold]",
    )

    console.print(table)


@app.command("context")
def show_context(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID")],
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """Show agent context that would be injected for this cockpit."""
    manager = get_manager()
    context = manager.get_context(cockpit_id)

    if not context:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise typer.Exit(1)

    if json_output:
        data = {
            "cockpit_id": context.cockpit_id,
            "cockpit_name": context.cockpit_name,
            "available_skills": context.available_skills,
            "knowledge_tokens": context.knowledge_tokens,
            "default_toolchain": context.default_toolchain,
            "speculation_enabled": context.speculation_enabled,
            "autonomy_level": context.autonomy_level,
        }
        console.print_json(json.dumps(data, indent=2))
        return

    console.print(f"\n[bold]Agent Context: {context.cockpit_name}[/bold]\n")

    console.print(f"[yellow]Toolchain:[/yellow] {context.default_toolchain}")
    console.print(f"[yellow]Speculation:[/yellow] {'enabled' if context.speculation_enabled else 'disabled'}")
    console.print(f"[yellow]Autonomy:[/yellow] {context.autonomy_level}")
    console.print(f"[yellow]Knowledge tokens:[/yellow] {context.knowledge_tokens:,}")

    console.print(f"\n[bold]Available Skills ({len(context.available_skills)}):[/bold]")
    console.print(", ".join(context.available_skills[:15]))
    if len(context.available_skills) > 15:
        console.print(f"  ... and {len(context.available_skills) - 15} more")

    if context.system_prompt_additions:
        console.print("\n[bold]System Prompt Additions:[/bold]")
        console.print(Panel(context.system_prompt_additions[:500], border_style="dim"))


@app.command("enter")
def enter_cockpit(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID to enter")],
    issue_id: Annotated[str | None, typer.Option("--issue", "-i", help="Issue ID for workcell")] = None,
    skip_validation: Annotated[bool, typer.Option("--no-validate", help="Skip validation")] = False,
) -> None:
    """Enter a cockpit session."""
    manager = get_manager()

    try:
        session = manager.enter(
            cockpit_id,
            issue_id=issue_id,
            validate_first=not skip_validation,
        )
        console.print(f"[green]Entered cockpit:[/green] {cockpit_id}")
        console.print(f"  Session ID: {session.id}")
        console.print(f"  Started: {session.started.isoformat()}")
        if session.workcell_path:
            console.print(f"  Workcell: {session.workcell_path}")
        if session.skill_network:
            console.print(f"  Skills loaded: {len(session.skill_network.skills)}")
        if session.injected_knowledge:
            console.print(f"  Knowledge tokens: {session.injected_knowledge.total_tokens:,}")
    except ValueError as e:
        console.print(f"[red]Error: {e}[/red]")
        raise typer.Exit(1)


@app.command("exit")
def exit_cockpit(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID to exit")],
    keep_workcell: Annotated[bool, typer.Option("--keep", help="Keep workcell (don't cleanup)")] = False,
) -> None:
    """Exit a cockpit session."""
    manager = get_manager()
    manager.exit(cockpit_id, cleanup_workcell=not keep_workcell)
    console.print(f"[green]Exited cockpit:[/green] {cockpit_id}")


@app.command("fork")
def fork_cockpit(
    source_id: Annotated[str, typer.Argument(help="Source cockpit ID")],
    new_id: Annotated[str, typer.Argument(help="New cockpit ID")],
    name: Annotated[str | None, typer.Option("--name", "-n", help="New cockpit name")] = None,
) -> None:
    """Fork a cockpit to create a customized version."""
    manager = get_manager()

    try:
        new_config = manager.fork(source_id, new_id, new_name=name)
        console.print(f"[green]Forked cockpit:[/green] {source_id} -> {new_id}")
        console.print(f"  Name: {new_config.name}")
        console.print(f"  Path: {manager.user_cockpits_dir / new_id}")
        console.print("\nEdit the cockpit-v2.yaml to customize your cockpit.")
    except ValueError as e:
        console.print(f"[red]Error: {e}[/red]")
        raise typer.Exit(1)


@app.command("delete")
def delete_cockpit(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID to delete")],
    force: Annotated[bool, typer.Option("--force", "-f", help="Force delete even with active session")] = False,
) -> None:
    """Delete a user-defined cockpit."""
    manager = get_manager()

    try:
        if manager.delete(cockpit_id, force=force):
            console.print(f"[green]Deleted cockpit:[/green] {cockpit_id}")
        else:
            console.print(f"[yellow]Cockpit not found:[/yellow] {cockpit_id}")
    except ValueError as e:
        console.print(f"[red]Error: {e}[/red]")
        raise typer.Exit(1)


@app.command("sessions")
def list_sessions(
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """List active cockpit sessions."""
    manager = get_manager()
    sessions = manager.list_sessions()

    if not sessions:
        console.print("[dim]No active sessions[/dim]")
        return

    if json_output:
        data = [s.to_dict() for s in sessions]
        console.print_json(json.dumps(data, indent=2))
        return

    table = Table(title="Active Cockpit Sessions")
    table.add_column("Cockpit", style="cyan")
    table.add_column("Session ID", style="green")
    table.add_column("Started")
    table.add_column("Tasks")
    table.add_column("Tokens")

    for session in sessions:
        table.add_row(
            session.cockpit_id,
            session.id[:25] + "...",
            session.started.strftime("%Y-%m-%d %H:%M"),
            str(session.tasks_completed),
            f"{session.tokens_used:,}",
        )

    console.print(table)


@app.command("route")
def route_task(
    cockpit_id: Annotated[str, typer.Argument(help="Cockpit ID")],
    task_id: Annotated[str, typer.Argument(help="Task/issue ID")],
    domain: Annotated[str, typer.Option("--domain", "-d", help="Task domain")] = "code",
    risk: Annotated[str, typer.Option("--risk", "-r", help="Risk level")] = "low",
    json_output: Annotated[bool, typer.Option("--json", help="Output as JSON")] = False,
) -> None:
    """Route a task through the cockpit's routing rules."""
    manager = get_manager()
    cockpit = manager.get_cockpit(cockpit_id)

    if not cockpit:
        console.print(f"[red]Cockpit not found: {cockpit_id}[/red]")
        raise typer.Exit(1)

    task = TaskContext(
        id=task_id,
        domain=domain,
        risk=risk,
    )

    decision = manager.route_task(cockpit_id, task)

    if json_output:
        console.print_json(json.dumps(decision.to_dict(), indent=2))
        return

    console.print(f"\n[bold]Routing Decision for {task_id}[/bold]\n")
    console.print(f"[cyan]Toolchain:[/cyan] {decision.toolchain}")
    console.print(f"[cyan]Model:[/cyan] {decision.model or 'default'}")
    console.print(f"[cyan]Speculate:[/cyan] {decision.speculate}")
    if decision.speculate:
        console.print(f"[cyan]Parallel runs:[/cyan] {decision.speculate_count}")
    if decision.matched_rule:
        console.print(f"[cyan]Matched rule:[/cyan] {decision.matched_rule}")


if __name__ == "__main__":
    app()
