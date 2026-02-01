"""
CLI for CyntraBench.

Commands:
- cyntra-bench run: Run benchmark scenarios
- cyntra-bench list: List available scenarios
- cyntra-bench report: Generate reports from results
"""

from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

import click
import structlog

from cyntra.eval.bench.agent_harness import AgentConfig, MockAgent, create_agent
from cyntra.eval.bench.executor import BatchExecutor, ExecutorConfig, ScenarioExecutor
from cyntra.eval.bench.loader import discover_scenario_suites, load_scenario, load_scenarios_from_dir
from cyntra.eval.bench.reports import ReportFormatter, ReportGenerator, save_report
from cyntra.eval.bench.schema import Domain
from cyntra.eval.bench.scoring import BenchmarkScorer, ScenarioMetadata

logger = structlog.get_logger()


@click.group()
@click.option("--verbose", "-v", is_flag=True, help="Enable verbose output")
@click.pass_context
def cli(ctx: click.Context, verbose: bool) -> None:
    """CyntraBench - Benchmark harness for LLM agents."""
    ctx.ensure_object(dict)
    ctx.obj["verbose"] = verbose

    # Configure logging
    if verbose:
        structlog.configure(
            wrapper_class=structlog.make_filtering_bound_logger(10),  # DEBUG
        )


@cli.command()
@click.argument("scenario_path", type=click.Path(exists=True))
@click.option("--model", "-m", default="gpt-4o", help="Model to use")
@click.option("--agent-type", "-a", default="mock", help="Agent type (litellm, mock)")
@click.option("--output", "-o", type=click.Path(), help="Output directory")
@click.option("--timeout", "-t", default=1800, help="Timeout in seconds")
@click.option("--temperature", default=0.0, help="Model temperature")
@click.option("--dry-run", is_flag=True, help="Load scenario without executing")
@click.pass_context
def run(
    ctx: click.Context,
    scenario_path: str,
    model: str,
    agent_type: str,
    output: str | None,
    timeout: int,
    temperature: float,
    dry_run: bool,
) -> None:
    """Run a benchmark scenario."""
    scenario_path = Path(scenario_path)

    # Load scenario
    if scenario_path.is_file():
        scenario = load_scenario(scenario_path)
        scenarios = [scenario]
    elif scenario_path.is_dir():
        scenarios = load_scenarios_from_dir(scenario_path)
    else:
        click.echo(f"Invalid path: {scenario_path}", err=True)
        sys.exit(1)

    if not scenarios:
        click.echo("No scenarios found", err=True)
        sys.exit(1)

    click.echo(f"Loaded {len(scenarios)} scenario(s)")

    if dry_run:
        for s in scenarios:
            click.echo(f"  - {s.id}: {s.name} ({s.domain.value}/{s.difficulty.value})")
        return

    # Setup output directory
    output_dir = Path(output) if output else Path(f"bench_results_{int(datetime.now().timestamp())}")
    output_dir.mkdir(parents=True, exist_ok=True)

    # Create agent
    agent_config = AgentConfig(
        model=model,
        temperature=temperature,
        timeout_seconds=timeout,
    )

    # Create executor
    executor_config = ExecutorConfig(
        timeout_seconds=timeout,
        record_trajectory=True,
        save_workspace=True,
    )
    executor = ScenarioExecutor(config=executor_config)

    # Run scenarios
    results = []
    for i, scenario in enumerate(scenarios):
        click.echo(f"\n[{i+1}/{len(scenarios)}] Running: {scenario.id}")

        # Create fresh agent for each scenario
        if agent_type == "mock":
            agent = MockAgent(config=agent_config)
        else:
            agent = create_agent(agent_type, config=agent_config)

        workdir = output_dir / scenario.id

        try:
            result = executor.execute(
                scenario=scenario,
                agent=agent,
                workdir=workdir,
            )
            results.append(result)

            status = "PASS" if result.passed else "FAIL"
            click.echo(f"  Result: {status} (score: {result.score:.2f})")

        except Exception as e:
            click.echo(f"  Error: {e}", err=True)

    # Generate summary
    passed = sum(1 for r in results if r.passed)
    total = len(results)
    avg_score = sum(r.score for r in results) / total if total > 0 else 0

    click.echo(f"\nSummary: {passed}/{total} passed, avg score: {avg_score:.2f}")

    # Save results
    results_file = output_dir / "results.json"
    with open(results_file, "w") as f:
        json.dump(
            {
                "scenarios": len(results),
                "passed": passed,
                "failed": total - passed,
                "average_score": avg_score,
                "results": [
                    {
                        "scenario_id": r.scenario_id,
                        "passed": r.passed,
                        "score": r.score,
                        "time_seconds": r.time_seconds,
                        "tokens_used": r.tokens_used,
                        "cost_usd": r.cost_usd,
                        "error": r.error,
                    }
                    for r in results
                ],
            },
            f,
            indent=2,
        )

    click.echo(f"\nResults saved to: {results_file}")


@cli.command("list")
@click.argument("path", type=click.Path(exists=True), default=".")
@click.option("--domain", "-d", type=click.Choice(["code", "fab", "data"]), help="Filter by domain")
@click.option("--json", "as_json", is_flag=True, help="Output as JSON")
@click.pass_context
def list_scenarios(
    ctx: click.Context,
    path: str,
    domain: str | None,
    as_json: bool,
) -> None:
    """List available scenarios."""
    scenarios_path = Path(path)

    if scenarios_path.is_file():
        scenarios = [load_scenario(scenarios_path)]
    else:
        scenarios = load_scenarios_from_dir(scenarios_path)

    # Filter by domain
    if domain:
        domain_enum = Domain(domain)
        scenarios = [s for s in scenarios if s.domain == domain_enum]

    if not scenarios:
        click.echo("No scenarios found")
        return

    if as_json:
        output = []
        for s in scenarios:
            output.append({
                "id": s.id,
                "name": s.name,
                "domain": s.domain.value,
                "difficulty": s.difficulty.value,
                "tags": s.tags,
            })
        click.echo(json.dumps(output, indent=2))
    else:
        click.echo(f"Found {len(scenarios)} scenario(s):\n")

        # Group by domain
        by_domain: dict[str, list] = {}
        for s in scenarios:
            domain_key = s.domain.value
            if domain_key not in by_domain:
                by_domain[domain_key] = []
            by_domain[domain_key].append(s)

        for domain_key, domain_scenarios in sorted(by_domain.items()):
            click.echo(f"[{domain_key}]")
            for s in sorted(domain_scenarios, key=lambda x: x.id):
                click.echo(f"  {s.id}: {s.name} ({s.difficulty.value})")
            click.echo()


@cli.command()
@click.argument("results_path", type=click.Path(exists=True))
@click.option("--format", "-f", "output_format", type=click.Choice(["markdown", "html", "json"]), default="markdown")
@click.option("--output", "-o", type=click.Path(), help="Output file")
@click.pass_context
def report(
    ctx: click.Context,
    results_path: str,
    output_format: str,
    output: str | None,
) -> None:
    """Generate a report from benchmark results."""
    results_file = Path(results_path)

    if results_file.is_file():
        with open(results_file) as f:
            data = json.load(f)
    else:
        # Find results.json in directory
        results_json = results_file / "results.json"
        if not results_json.exists():
            click.echo(f"No results.json found in {results_file}", err=True)
            sys.exit(1)

        with open(results_json) as f:
            data = json.load(f)

    # Convert to BenchmarkScore format
    from cyntra.eval.bench.schema import BenchmarkScore, ScenarioResult

    scenario_results = []
    for r in data.get("results", []):
        scenario_results.append(ScenarioResult(
            scenario_id=r["scenario_id"],
            passed=r["passed"],
            score=r["score"],
            time_seconds=r.get("time_seconds", 0),
            tokens_used=r.get("tokens_used", 0),
            cost_usd=r.get("cost_usd", 0),
            error=r.get("error"),
        ))

    benchmark_score = BenchmarkScore(
        agent_id="benchmark_agent",
        toolchain_id="default",
        suite="benchmark",
        run_id="run",
        overall_score=data.get("average_score", 0),
        pass_rate=data.get("passed", 0) / max(data.get("scenarios", 1), 1),
        scenario_results=scenario_results,
    )

    # Generate report
    generator = ReportGenerator()
    leaderboard = generator.generate_leaderboard([benchmark_score], "benchmark")

    formatter = ReportFormatter()

    if output_format == "markdown":
        report_content = formatter.to_markdown(leaderboard)
    elif output_format == "html":
        report_content = formatter.to_html(leaderboard)
    else:
        report_content = formatter.to_json(leaderboard)

    if output:
        output_path = Path(output)
        output_path.write_text(report_content)
        click.echo(f"Report saved to: {output_path}")
    else:
        click.echo(report_content)


@cli.command()
@click.argument("path", type=click.Path(exists=True), default=".")
@click.pass_context
def suites(ctx: click.Context, path: str) -> None:
    """Discover available scenario suites."""
    base_path = Path(path)
    found_suites = discover_scenario_suites(base_path)

    if not found_suites:
        click.echo("No scenario suites found")
        return

    click.echo(f"Found {len(found_suites)} suite(s):\n")

    for suite_name, suite_path in sorted(found_suites.items()):
        scenarios = load_scenarios_from_dir(suite_path)
        click.echo(f"  {suite_name}: {len(scenarios)} scenarios ({suite_path})")


@cli.command()
@click.argument("scenario_path", type=click.Path(exists=True))
@click.pass_context
def validate(ctx: click.Context, scenario_path: str) -> None:
    """Validate scenario YAML files."""
    scenario_path = Path(scenario_path)

    if scenario_path.is_file():
        files = [scenario_path]
    else:
        files = list(scenario_path.rglob("*.yaml")) + list(scenario_path.rglob("*.yml"))

    if not files:
        click.echo("No YAML files found")
        return

    valid = 0
    invalid = 0

    for file_path in files:
        try:
            scenario = load_scenario(file_path)
            click.echo(f"  OK: {file_path.name} ({scenario.id})")
            valid += 1
        except Exception as e:
            click.echo(f"  ERROR: {file_path.name} - {e}", err=True)
            invalid += 1

    click.echo(f"\nValidation: {valid} valid, {invalid} invalid")

    if invalid > 0:
        sys.exit(1)


@cli.command()
@click.argument("scenario_path", type=click.Path(exists=True))
@click.option("--output", "-o", type=click.Path(), help="Output file")
@click.pass_context
def export(ctx: click.Context, scenario_path: str, output: str | None) -> None:
    """Export scenario as JSON."""
    from cyntra.eval.bench.loader import scenario_to_dict

    scenario_path = Path(scenario_path)
    scenario = load_scenario(scenario_path)

    json_output = json.dumps(scenario_to_dict(scenario), indent=2)

    if output:
        output_path = Path(output)
        output_path.write_text(json_output)
        click.echo(f"Exported to: {output_path}")
    else:
        click.echo(json_output)


@cli.command()
@click.option("--scenarios", "-s", type=click.Path(exists=True), required=True, help="Scenarios directory")
@click.option("--output", "-o", type=click.Path(), required=True, help="Output directory")
@click.option("--agent-type", "-a", default="mock", help="Agent type")
@click.option("--model", "-m", default="gpt-4o", help="Model to use")
@click.option("--parallel", "-p", default=1, help="Max parallel executions")
@click.pass_context
def suite_run(
    ctx: click.Context,
    scenarios: str,
    output: str,
    agent_type: str,
    model: str,
    parallel: int,
) -> None:
    """Run a complete benchmark suite."""
    scenarios_dir = Path(scenarios)
    output_dir = Path(output)
    output_dir.mkdir(parents=True, exist_ok=True)

    # Create executor
    executor = ScenarioExecutor()
    batch_executor = BatchExecutor(executor=executor, max_parallel=parallel)

    # Agent factory
    agent_config = AgentConfig(model=model)

    def agent_factory():
        if agent_type == "mock":
            return MockAgent(config=agent_config)
        return create_agent(agent_type, config=agent_config)

    # Run suite
    click.echo(f"Running suite from: {scenarios_dir}")
    results, summary = batch_executor.execute_suite(
        suite_name=scenarios_dir.name,
        scenarios_dir=scenarios_dir,
        agent_factory=agent_factory,
        workdir_base=output_dir,
    )

    # Print summary
    click.echo(f"\n{'='*50}")
    click.echo(f"Suite: {summary['suite']}")
    click.echo(f"Total: {summary['total_scenarios']}")
    click.echo(f"Passed: {summary['passed']}")
    click.echo(f"Failed: {summary['failed']}")
    click.echo(f"Pass Rate: {summary['pass_rate']:.1%}")
    click.echo(f"Avg Score: {summary['average_score']:.2f}")
    click.echo(f"Total Time: {summary['total_time_seconds']:.1f}s")
    click.echo(f"{'='*50}")

    # Save summary
    summary_file = output_dir / "suite_summary.json"
    with open(summary_file, "w") as f:
        json.dump(summary, f, indent=2)

    click.echo(f"\nSummary saved to: {summary_file}")


def main() -> None:
    """Main entry point."""
    cli(obj={})


if __name__ == "__main__":
    main()
