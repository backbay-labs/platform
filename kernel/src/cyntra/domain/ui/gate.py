"""
UI Gate - Main Entry Point

Multi-signal quality gate for frontend/UI evaluation.
Follows the fab gate patterns for consistency.

Usage:
    python -m cyntra.ui.gate --help
    python -m cyntra.ui.gate --screenshot app.png --config ui_aesthetic_v001
    python -m cyntra.ui.gate --url http://localhost:5173 --config ui_aesthetic_v001
    python -m cyntra.ui.gate --dry-run --out /tmp/ui-test

Gate Decision Logic:
    1. Capture screenshot (if URL provided)
    2. Run all enabled critics (typography, color, spacing, accessibility, aesthetic)
    3. Aggregate scores using weighted sum: S = Σ(weight_i × score_i)
    4. Check subscore floors (each critic must meet minimum threshold)
    5. Check for hard fail codes (immediate rejection)
    6. Final verdict: pass if S >= threshold and no hard fails and floors met
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import sys
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .capture import capture_with_axe, capture_screenshot_sync, CaptureResult
from .config import UIGateConfig, find_ui_gate_config, load_ui_gate_config
from .critics import (
    AccessibilityCritic,
    AestheticCritic,
    ColorCritic,
    SpacingCritic,
    TypographyCritic,
    UICriticResult,
)

logger = logging.getLogger(__name__)


@dataclass
class UIGateResult:
    """Result from UI gate evaluation."""

    run_id: str
    screenshot_id: str
    gate_config_id: str
    verdict: str  # "pass", "fail", "escalate"
    scores: dict[str, float] = field(default_factory=dict)
    failures: dict[str, list[str]] = field(default_factory=lambda: {"hard": [], "soft": []})
    floor_violations: list[str] = field(default_factory=list)
    next_actions: list[dict[str, Any]] = field(default_factory=list)
    critic_results: dict[str, dict[str, Any]] = field(default_factory=dict)
    artifacts: dict[str, str] = field(default_factory=dict)
    timing: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "run_id": self.run_id,
            "screenshot_id": self.screenshot_id,
            "gate_config_id": self.gate_config_id,
            "verdict": self.verdict,
            "scores": self.scores,
            "failures": self.failures,
            "floor_violations": self.floor_violations,
            "next_actions": self.next_actions,
            "critic_results": self.critic_results,
            "artifacts": self.artifacts,
            "timing": self.timing,
        }


def generate_run_id() -> str:
    """Generate a unique run identifier."""
    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    short_hash = hashlib.sha256(f"{timestamp}-{id(object())}".encode()).hexdigest()[:8]
    return f"ui_run_{timestamp}_{short_hash}"


def generate_screenshot_id(screenshot_path: Path | None) -> str:
    """Generate screenshot identifier from path or random."""
    if screenshot_path and screenshot_path.exists():
        with open(screenshot_path, "rb") as f:
            content = f.read(1024)
        return hashlib.sha256(content).hexdigest()[:12]
    return hashlib.sha256(str(datetime.now()).encode()).hexdigest()[:12]


def run_critics(
    screenshot_path: Path,
    config: UIGateConfig,
    css_data: dict[str, Any] | None = None,
) -> dict[str, UICriticResult]:
    """
    Run all enabled critics on the screenshot.

    Returns dict mapping critic name to result.
    """
    results: dict[str, UICriticResult] = {}

    # Typography critic
    if config.typography.enabled:
        critic = TypographyCritic(config.typography)
        results["typography"] = critic.evaluate(
            screenshot_path, css_data=css_data
        )

    # Color critic
    if config.color.enabled:
        critic = ColorCritic(config.color)
        results["color"] = critic.evaluate(
            screenshot_path, css_data=css_data
        )

    # Spacing critic
    if config.spacing.enabled:
        critic = SpacingCritic(config.spacing)
        results["spacing"] = critic.evaluate(
            screenshot_path, css_data=css_data
        )

    # Accessibility critic
    if config.accessibility.enabled:
        critic = AccessibilityCritic(config.accessibility)
        results["accessibility"] = critic.evaluate(
            screenshot_path, css_data=css_data
        )

    # Aesthetic critic
    if config.aesthetic.enabled:
        critic = AestheticCritic(config.aesthetic)
        results["aesthetic"] = critic.evaluate(
            screenshot_path, css_data=css_data
        )

    return results


def aggregate_scores(
    results: dict[str, UICriticResult],
    config: UIGateConfig,
) -> tuple[float, dict[str, float]]:
    """
    Aggregate critic scores using weighted sum.

    Returns (overall_score, by_critic_scores).
    """
    weights = config.decision.weights
    by_critic: dict[str, float] = {}
    weighted_sum = 0.0
    total_weight = 0.0

    for name, result in results.items():
        weight = weights.get(name, 0.0)
        by_critic[name] = result.score
        weighted_sum += weight * result.score
        total_weight += weight

    overall = weighted_sum / total_weight if total_weight > 0 else 0.0
    return overall, by_critic


def check_subscore_floors(
    by_critic: dict[str, float],
    config: UIGateConfig,
) -> list[str]:
    """
    Check if any critic scores fall below their floor thresholds.

    Returns list of floor violation descriptions.
    """
    violations = []
    floors = config.decision.subscore_floors

    for name, floor in floors.items():
        score = by_critic.get(name, 1.0)
        if score < floor:
            violations.append(
                f"{name}: {score:.2f} < {floor:.2f}"
            )

    return violations


def collect_fail_codes(
    results: dict[str, UICriticResult],
    config: UIGateConfig,
) -> dict[str, list[str]]:
    """
    Collect all fail codes from critics.

    Separates into hard (immediate rejection) and soft (penalized but not fatal).
    """
    hard_codes = set(config.hard_fail_codes)
    hard: list[str] = []
    soft: list[str] = []

    for result in results.values():
        for code in result.fail_codes:
            if code in hard_codes:
                hard.append(code)
            else:
                soft.append(code)

    return {"hard": hard, "soft": soft}


def generate_next_actions(
    failures: dict[str, list[str]],
    floor_violations: list[str],
    results: dict[str, UICriticResult],
    config: UIGateConfig,
) -> list[dict[str, Any]]:
    """
    Generate repair actions from failures using the playbook.
    """
    actions: list[dict[str, Any]] = []

    # Map fail codes to playbook entries
    playbook = config.repair_playbook
    seen_codes: set[str] = set()

    for code in failures["hard"] + failures["soft"]:
        if code in seen_codes:
            continue
        seen_codes.add(code)

        if code in playbook:
            entry = playbook[code]
            actions.append({
                "action": "repair",
                "priority": entry.get("priority", 5),
                "fail_code": code,
                "instructions": entry.get("instructions", ""),
            })
        else:
            # Generate generic action
            actions.append({
                "action": "repair",
                "priority": 5,
                "fail_code": code,
                "instructions": f"Address issue: {code}",
            })

    # Add suggestions from critics
    for result in results.values():
        for suggestion in result.suggestions:
            actions.append({
                "action": "suggestion",
                "priority": 10,
                "instructions": suggestion,
            })

    # Sort by priority
    actions.sort(key=lambda a: a.get("priority", 99))

    return actions


def determine_verdict(
    overall_score: float,
    failures: dict[str, list[str]],
    floor_violations: list[str],
    config: UIGateConfig,
) -> str:
    """
    Determine final verdict based on score, failures, and floors.

    Returns "pass", "fail", or "escalate".
    """
    # Hard fails = immediate rejection
    if failures["hard"]:
        return "fail"

    # Floor violations = fail
    if floor_violations:
        return "fail"

    # Check threshold
    if overall_score >= config.decision.overall_pass_min:
        return "pass"

    # Near threshold = escalate for human review
    uncertainty = config.iteration.uncertainty_band
    if overall_score >= config.decision.overall_pass_min - uncertainty:
        return "escalate"

    return "fail"


def run_ui_gate(
    screenshot_path: Path,
    config: UIGateConfig,
    *,
    css_data: dict[str, Any] | None = None,
    output_dir: Path | None = None,
    dry_run: bool = False,
) -> UIGateResult:
    """
    Run the complete UI gate evaluation.

    Args:
        screenshot_path: Path to screenshot image
        config: Gate configuration
        css_data: Optional extracted CSS/DOM data for deeper analysis
        output_dir: Optional directory to write results
        dry_run: If True, create skeleton without evaluation

    Returns:
        UIGateResult with verdict and detailed findings
    """
    start_time = datetime.now(UTC)
    run_id = generate_run_id()
    screenshot_id = generate_screenshot_id(screenshot_path)

    if dry_run:
        return UIGateResult(
            run_id=run_id,
            screenshot_id=screenshot_id,
            gate_config_id=config.gate_config_id,
            verdict="pending",
            scores={
                "overall": 0.0,
                "by_critic": {},
                "threshold": config.decision.overall_pass_min,
            },
            timing={
                "started_at": start_time.isoformat(),
                "completed_at": start_time.isoformat(),
                "duration_ms": 0,
                "dry_run": True,
            },
        )

    # Run all critics
    results = run_critics(screenshot_path, config, css_data)

    # Aggregate scores
    overall, by_critic = aggregate_scores(results, config)

    # Check floors
    floor_violations = check_subscore_floors(by_critic, config)

    # Collect fail codes
    failures = collect_fail_codes(results, config)

    # Determine verdict
    verdict = determine_verdict(overall, failures, floor_violations, config)

    # Generate repair actions
    next_actions = generate_next_actions(failures, floor_violations, results, config)

    end_time = datetime.now(UTC)
    duration_ms = (end_time - start_time).total_seconds() * 1000

    result = UIGateResult(
        run_id=run_id,
        screenshot_id=screenshot_id,
        gate_config_id=config.gate_config_id,
        verdict=verdict,
        scores={
            "overall": overall,
            "by_critic": by_critic,
            "threshold": config.decision.overall_pass_min,
            "margin": overall - config.decision.overall_pass_min,
        },
        failures=failures,
        floor_violations=floor_violations,
        next_actions=next_actions,
        critic_results={name: r.to_dict() for name, r in results.items()},
        artifacts={
            "screenshot_path": str(screenshot_path),
        },
        timing={
            "started_at": start_time.isoformat(),
            "completed_at": end_time.isoformat(),
            "duration_ms": duration_ms,
        },
    )

    # Write output if requested
    if output_dir:
        output_dir.mkdir(parents=True, exist_ok=True)
        verdict_path = output_dir / "verdict.json"
        with open(verdict_path, "w") as f:
            json.dump(result.to_dict(), f, indent=2)
        result.artifacts["verdict_path"] = str(verdict_path)

    return result


def main() -> int:
    """CLI entry point."""
    parser = argparse.ArgumentParser(
        description="UI Gate - Multi-signal frontend quality evaluation",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
    # Evaluate a screenshot
    python -m cyntra.ui.gate --screenshot app.png --config ui_aesthetic_v001

    # Evaluate from URL (requires playwright)
    python -m cyntra.ui.gate --url http://localhost:5173 --config ui_aesthetic_v001

    # Dry run to test configuration
    python -m cyntra.ui.gate --dry-run --config ui_aesthetic_v001 --out /tmp/test
        """,
    )

    # Input options (mutually exclusive)
    input_group = parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument(
        "--screenshot", "-s",
        type=Path,
        help="Path to screenshot image",
    )
    input_group.add_argument(
        "--url", "-u",
        type=str,
        help="URL to capture and evaluate",
    )
    input_group.add_argument(
        "--dry-run",
        action="store_true",
        help="Create skeleton output without evaluation",
    )

    # Configuration
    parser.add_argument(
        "--config", "-c",
        type=str,
        default="ui_aesthetic_v001",
        help="Gate config ID or path (default: ui_aesthetic_v001)",
    )
    parser.add_argument(
        "--out", "-o",
        type=Path,
        help="Output directory for results",
    )

    # CSS data (for full analysis)
    parser.add_argument(
        "--css-data",
        type=Path,
        help="Path to JSON file with extracted CSS/DOM data",
    )

    # Capture options (for --url mode)
    parser.add_argument(
        "--width",
        type=int,
        default=1280,
        help="Viewport width for URL capture (default: 1280)",
    )
    parser.add_argument(
        "--height",
        type=int,
        default=720,
        help="Viewport height for URL capture (default: 720)",
    )
    parser.add_argument(
        "--dark-mode",
        action="store_true",
        help="Capture in dark mode",
    )
    parser.add_argument(
        "--with-axe",
        action="store_true",
        help="Run axe-core accessibility tests during capture",
    )

    # Verbosity
    parser.add_argument(
        "--verbose", "-v",
        action="count",
        default=0,
        help="Increase verbosity (-v, -vv, -vvv)",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Output result as JSON",
    )

    args = parser.parse_args()

    # Setup logging
    log_level = logging.WARNING
    if args.verbose == 1:
        log_level = logging.INFO
    elif args.verbose >= 2:
        log_level = logging.DEBUG
    logging.basicConfig(level=log_level, format="%(levelname)s: %(message)s")

    # Load config
    try:
        if Path(args.config).exists():
            config = load_ui_gate_config(Path(args.config))
        else:
            config_path = find_ui_gate_config(args.config)
            config = load_ui_gate_config(config_path)
    except FileNotFoundError as e:
        logger.error(f"Config not found: {e}")
        return 1

    # Handle URL capture with Playwright
    css_data = None
    if args.url:
        import asyncio
        from .config import CaptureConfig

        # Build capture config from CLI args + gate config
        capture_config = CaptureConfig(
            viewport_width=args.width,
            viewport_height=args.height,
            device_scale_factor=1.0,
            color_scheme="dark" if args.dark_mode else "light",
            timezone="UTC",
            disable_animations=True,
            wait_for_fonts=True,
            wait_for_network_idle=True,
            timeout_ms=config.capture.timeout_ms,
        )

        # Determine output path for screenshot
        if args.out:
            output_dir = args.out
        else:
            import tempfile
            output_dir = Path(tempfile.mkdtemp(prefix="ui-gate-"))

        screenshot_path = output_dir / "screenshot.png"

        print(f"Capturing screenshot from {args.url}...")
        print(f"  Viewport: {args.width}x{args.height}")
        print(f"  Color scheme: {'dark' if args.dark_mode else 'light'}")
        if args.with_axe:
            print(f"  Running axe-core accessibility tests...")

        # Run capture (with or without axe)
        try:
            if args.with_axe:
                capture_result = asyncio.run(
                    capture_with_axe(args.url, capture_config, screenshot_path)
                )
            else:
                capture_result = capture_screenshot_sync(
                    args.url, capture_config, screenshot_path, extract_css_data=True
                )

            if not capture_result.success:
                logger.error(f"Screenshot capture failed: {capture_result.error}")
                return 1

            print(f"  Screenshot saved: {capture_result.screenshot_path}")
            print(f"  Capture time: {capture_result.timing.get('capture_ms', 0):.0f}ms")

            # Use extracted CSS data from capture
            css_data = capture_result.css_data
            if css_data:
                fonts = css_data.get("fonts_used", [])
                print(f"  Fonts detected: {', '.join(fonts[:3])}{'...' if len(fonts) > 3 else ''}")
                if "axe_results" in css_data:
                    violations = css_data["axe_results"].get("violations", [])
                    print(f"  Accessibility violations: {len(violations)}")

        except Exception as e:
            logger.error(f"Capture failed: {e}")
            if "playwright" in str(e).lower() or "browser" in str(e).lower():
                print("\nHint: Install Playwright with:")
                print("  pip install playwright")
                print("  playwright install chromium")
            return 1

    # Handle dry run
    elif args.dry_run:
        screenshot_path = Path("/dev/null")

    # Handle screenshot file
    else:
        screenshot_path = args.screenshot
        if not screenshot_path.exists():
            logger.error(f"Screenshot not found: {screenshot_path}")
            return 1

        # Load CSS data if provided separately
        if args.css_data:
            with open(args.css_data) as f:
                css_data = json.load(f)

    # Run gate
    result = run_ui_gate(
        screenshot_path,
        config,
        css_data=css_data,
        output_dir=args.out,
        dry_run=args.dry_run,
    )

    # Output
    if args.json:
        print(json.dumps(result.to_dict(), indent=2))
    else:
        # Human-readable output
        print(f"\n{'='*60}")
        print(f"UI Gate Result: {result.verdict.upper()}")
        print(f"{'='*60}")
        print(f"Run ID: {result.run_id}")
        print(f"Config: {result.gate_config_id}")
        print(f"Overall Score: {result.scores.get('overall', 0):.2f} "
              f"(threshold: {result.scores.get('threshold', 0):.2f})")
        print()

        if result.scores.get("by_critic"):
            print("Scores by Critic:")
            for name, score in result.scores["by_critic"].items():
                status = "✓" if score >= 0.5 else "✗"
                print(f"  {status} {name}: {score:.2f}")
            print()

        if result.floor_violations:
            print("Floor Violations:")
            for v in result.floor_violations:
                print(f"  ✗ {v}")
            print()

        if result.failures["hard"]:
            print("Hard Failures (blocking):")
            for code in result.failures["hard"]:
                print(f"  ✗ {code}")
            print()

        if result.next_actions:
            print("Suggested Actions:")
            for action in result.next_actions[:5]:
                print(f"  - {action.get('instructions', '')[:80]}")
            print()

        print(f"Duration: {result.timing.get('duration_ms', 0):.0f}ms")

    # Return exit code based on verdict
    return 0 if result.verdict == "pass" else 1


if __name__ == "__main__":
    sys.exit(main())
