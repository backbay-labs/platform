"""
Scenario Loader for CyntraBench.

Loads YAML scenario definitions into Scenario dataclasses.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import yaml

from cyntra.eval.bench.schema import (
    Difficulty,
    Domain,
    EventAction,
    EventActionType,
    EventTrigger,
    EventTriggerType,
    MetricConfig,
    Scenario,
    ScenarioEvent,
    SetupConfig,
    TaskConfig,
    UniverseConfig,
    ValidationConfig,
    ValidatorConfig,
    ValidatorType,
)


def _parse_trigger(data: dict[str, Any]) -> EventTrigger:
    """Parse trigger configuration."""
    return EventTrigger(
        type=EventTriggerType(data.get("type", "time")),
        delay=data.get("delay"),
        condition=data.get("condition"),
        action=data.get("action"),
        path=data.get("path"),
        gate=data.get("gate"),
        result=data.get("result"),
    )


def _parse_action(data: dict[str, Any]) -> EventAction:
    """Parse action configuration."""
    return EventAction(
        type=EventActionType(data.get("type", "user_message")),
        path=data.get("path"),
        content=data.get("content"),
        patch=data.get("patch"),
        message=data.get("message"),
        error=data.get("error"),
        requirements=data.get("requirements"),
        gate=data.get("gate"),
        task=data.get("task"),
    )


def _parse_event(data: dict[str, Any]) -> ScenarioEvent:
    """Parse a scenario event."""
    return ScenarioEvent(
        id=data["id"],
        trigger=_parse_trigger(data.get("trigger", {})),
        action=_parse_action(data.get("action", {})),
        depends_on=data.get("depends_on", []),
        only_if=data.get("only_if"),
        skip_if=data.get("skip_if"),
        min_delay=data.get("min_delay"),
        max_delay=data.get("max_delay"),
        retry_on_failure=data.get("retry_on_failure", False),
        max_retries=data.get("max_retries", 0),
    )


def _parse_validator(data: dict[str, Any]) -> ValidatorConfig:
    """Parse a validator configuration."""
    return ValidatorConfig(
        name=data["name"],
        type=ValidatorType(data.get("type", "command")),
        weight=data.get("weight", 1.0),
        command=data.get("command"),
        timeout_seconds=data.get("timeout_seconds", 60),
        expected_exit_code=data.get("expected_exit_code", 0),
        script=data.get("script"),
        function=data.get("function"),
        path=data.get("path"),
        pattern=data.get("pattern"),
        schema=data.get("schema"),
        validator_class=data.get("validator_class"),
    )


def _parse_validation(data: dict[str, Any]) -> ValidationConfig:
    """Parse validation configuration."""
    validators = [_parse_validator(v) for v in data.get("validators", [])]
    return ValidationConfig(
        type=data.get("type", "multi_signal"),
        validators=validators,
        passing_threshold=data.get("passing_threshold", 0.8),
    )


def _parse_universe(data: dict[str, Any]) -> UniverseConfig:
    """Parse universe configuration."""
    return UniverseConfig(
        type=data.get("type", "template"),
        template=data.get("template"),
        seed=data.get("seed"),
        snapshot_path=data.get("snapshot_path"),
    )


def _parse_setup(data: dict[str, Any]) -> SetupConfig:
    """Parse setup configuration."""
    return SetupConfig(
        repo_snapshot=data.get("repo_snapshot"),
        branch=data.get("branch", "main"),
        files_to_modify=data.get("files_to_modify", []),
        files_to_create=data.get("files_to_create", []),
        commands=data.get("commands", []),
    )


def _parse_task(data: dict[str, Any]) -> TaskConfig:
    """Parse task configuration."""
    return TaskConfig(
        prompt=data.get("prompt", ""),
        hints=data.get("hints", []),
        acceptance_criteria=data.get("acceptance_criteria", []),
    )


def _parse_metric(data: dict[str, Any]) -> MetricConfig:
    """Parse metric configuration."""
    return MetricConfig(
        name=data["name"],
        type=data.get("type", "gauge"),
        source=data.get("source"),
    )


def load_scenario(path: Path) -> Scenario:
    """
    Load a scenario from a YAML file.

    Args:
        path: Path to the YAML scenario file.

    Returns:
        Parsed Scenario dataclass.

    Raises:
        ValueError: If the scenario is invalid.
        FileNotFoundError: If the file doesn't exist.
    """
    if not path.exists():
        raise FileNotFoundError(f"Scenario file not found: {path}")

    with open(path, encoding="utf-8") as f:
        data = yaml.safe_load(f)

    if not isinstance(data, dict):
        raise ValueError(f"Invalid scenario format: expected dict, got {type(data)}")

    # Required fields
    scenario_id = data.get("id")
    if not scenario_id:
        raise ValueError(f"Scenario missing required 'id' field: {path}")

    name = data.get("name")
    if not name:
        raise ValueError(f"Scenario missing required 'name' field: {path}")

    # Parse optional nested structures
    universe = _parse_universe(data.get("universe", {}))
    setup = _parse_setup(data.get("setup", {}))
    task = _parse_task(data.get("task", {}))
    events = [_parse_event(e) for e in data.get("events", [])]
    validation = _parse_validation(data.get("validation", {}))
    metrics = [_parse_metric(m) for m in data.get("metrics", [])]

    return Scenario(
        id=scenario_id,
        name=name,
        description=data.get("description", ""),
        schema_version=data.get("schema_version", "1.0.0"),
        domain=Domain(data.get("domain", "code")),
        difficulty=Difficulty(data.get("difficulty", "medium")),
        tags=data.get("tags", []),
        universe=universe,
        setup=setup,
        task=task,
        events=events,
        validation=validation,
        metrics=metrics,
        timeout_minutes=data.get("timeout_minutes", 30),
        time_acceleration=data.get("time_acceleration", 1.0),
    )


def load_scenarios_from_dir(
    scenarios_dir: Path,
    *,
    domain: Domain | None = None,
    difficulty: Difficulty | None = None,
    tags: list[str] | None = None,
) -> list[Scenario]:
    """
    Load all scenarios from a directory, optionally filtering.

    Args:
        scenarios_dir: Directory containing scenario YAML files.
        domain: Filter by domain (code, fab, data).
        difficulty: Filter by difficulty level.
        tags: Filter to scenarios containing any of these tags.

    Returns:
        List of matching Scenario objects.
    """
    scenarios: list[Scenario] = []

    if not scenarios_dir.exists():
        return scenarios

    # Find all YAML files recursively
    yaml_files = list(scenarios_dir.rglob("*.yaml")) + list(scenarios_dir.rglob("*.yml"))

    for yaml_file in sorted(yaml_files):
        try:
            scenario = load_scenario(yaml_file)

            # Apply filters
            if domain and scenario.domain != domain:
                continue
            if difficulty and scenario.difficulty != difficulty:
                continue
            if tags and not any(tag in scenario.tags for tag in tags):
                continue

            scenarios.append(scenario)
        except (ValueError, yaml.YAMLError) as e:
            # Log but don't fail on invalid scenarios
            import structlog

            logger = structlog.get_logger()
            logger.warning("skipping_invalid_scenario", path=str(yaml_file), error=str(e))

    return scenarios


def scenario_to_dict(scenario: Scenario) -> dict[str, Any]:
    """
    Convert a Scenario to a dictionary for serialization.

    This is useful for converting back to YAML or JSON.
    """
    from dataclasses import asdict

    return asdict(scenario)


def discover_scenario_suites(
    base_dir: Path,
) -> dict[str, list[Path]]:
    """
    Discover scenario suites organized by directory.

    Returns a mapping of suite name to list of scenario paths.
    Suite name is derived from the parent directory structure.
    """
    suites: dict[str, list[Path]] = {}

    if not base_dir.exists():
        return suites

    # Walk the directory tree
    for root, dirs, files in os.walk(base_dir):
        root_path = Path(root)
        yaml_files = [f for f in files if f.endswith((".yaml", ".yml"))]

        if yaml_files:
            # Create suite name from relative path
            rel_path = root_path.relative_to(base_dir)
            suite_name = str(rel_path).replace(os.sep, "/")
            if suite_name == ".":
                suite_name = "default"

            suites[suite_name] = [root_path / f for f in sorted(yaml_files)]

    return suites
