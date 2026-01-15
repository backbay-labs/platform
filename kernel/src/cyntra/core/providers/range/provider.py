"""
Attack Range Provider - Controlled cyber range execution.

This provider orchestrates Attack Range environments for:
- CTF tournaments (Range Raids)
- Security drill evaluations
- Detection engineering validation

Execution flow:
1. Load range template + drill spec
2. Spawn isolated range environment (microVM or container)
3. Emit ground truth events per scenario
4. Capture detections from Aegis shields
5. Score via drill-score gate
6. Produce Scorecard + ProofBundle artifacts
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from cyntra.core.providers.base import ExecutionContext, ExecutionResult, SandboxProvider
from cyntra.core.providers.capabilities import ExecutionCapabilities

logger = logging.getLogger(__name__)


@dataclass
class RangeTemplate:
    """Range environment template definition."""
    
    schema_version: str = "1.0"
    template_id: str = ""
    name: str = ""
    version: str = "1.0.0"
    description: str = ""
    
    # Environment configuration
    environment: dict[str, Any] = field(default_factory=dict)
    
    # Scenario configuration
    scenario: dict[str, Any] = field(default_factory=dict)
    
    # Ground truth configuration
    ground_truth: dict[str, Any] = field(default_factory=dict)
    
    # Attack events to emit
    attack_events: list[dict[str, Any]] = field(default_factory=list)
    
    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> RangeTemplate:
        """Load from dictionary."""
        events = data.get("scenario", {}).get("attack_events", [])
        return cls(
            schema_version=data.get("schema_version", "1.0"),
            template_id=data.get("template_id", ""),
            name=data.get("name", ""),
            version=data.get("version", "1.0.0"),
            description=data.get("description", ""),
            environment=data.get("environment", {}),
            scenario=data.get("scenario", {}),
            ground_truth=data.get("ground_truth", {}),
            attack_events=events,
        )
    
    @classmethod
    def from_file(cls, path: Path) -> RangeTemplate:
        """Load from JSON file."""
        return cls.from_dict(json.loads(path.read_text()))


@dataclass
class DrillSpec:
    """Drill specification for scoring and evaluation."""
    
    schema_version: str = "1.0"
    drill_id: str = ""
    name: str = ""
    version: str = "1.0.0"
    
    # Range template reference
    range_template_ref: dict[str, str] = field(default_factory=dict)
    
    # Objective
    objective: dict[str, Any] = field(default_factory=dict)
    
    # Scoring configuration
    scoring: dict[str, Any] = field(default_factory=dict)
    
    # Outputs
    outputs: list[dict[str, Any]] = field(default_factory=list)
    
    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> DrillSpec:
        """Load from dictionary."""
        return cls(
            schema_version=data.get("schema_version", "1.0"),
            drill_id=data.get("drill_id", ""),
            name=data.get("name", ""),
            version=data.get("version", "1.0.0"),
            range_template_ref=data.get("range_template_ref", {}),
            objective=data.get("objective", {}),
            scoring=data.get("scoring", {}),
            outputs=data.get("outputs", []),
        )
    
    @classmethod
    def from_file(cls, path: Path) -> DrillSpec:
        """Load from JSON file."""
        return cls.from_dict(json.loads(path.read_text()))


@dataclass
class RangeInstance:
    """State of a running range instance."""
    
    instance_id: str
    template: RangeTemplate
    drill_spec: DrillSpec | None
    run_id: str
    
    # Execution state
    status: str = "created"  # created, starting, running, completed, failed
    started_at: datetime | None = None
    completed_at: datetime | None = None
    
    # Event tracking
    emitted_events: list[dict[str, Any]] = field(default_factory=list)
    detections: list[dict[str, Any]] = field(default_factory=list)
    
    # Artifacts
    artifacts_dir: Path | None = None


class AttackRangeProvider(SandboxProvider):
    """
    Attack Range execution provider.
    
    Orchestrates controlled cyber range environments for:
    - Range Raids (attack simulations)
    - Security drills with ground truth scoring
    - Tournament matches with verifiable results
    """
    
    name = "attack_range"
    capabilities = ExecutionCapabilities(
        gpu=False,
        isolation_level="microvm",
        max_runtime=timedelta(hours=2),
        max_concurrent=8,
        persistent_volume=False,
        network_egress=False,
        network_policy=True,
        process_telemetry=True,
        file_telemetry=True,
        network_telemetry=True,
        gui_access=False,
    )
    
    def __init__(self, config: dict[str, Any] | None = None):
        self.config = config or {}
        self.range_root = Path(self.config.get("range_root", ".cyntra/ranges"))
        self.range_root.mkdir(parents=True, exist_ok=True)
        self._instances: dict[str, RangeInstance] = {}
    
    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        """Execute a range raid or drill."""
        start_time = datetime.utcnow()
        ctx.ensure_shields()
        
        # Emit step started event
        if ctx.ledger_writer or ctx.shield_manager:
            from cyntra.trust.ledger.events import StepStartedEvent
            await ctx.emit_event(StepStartedEvent(
                run_id=ctx.run_id,
                step_id=ctx.step_id,
                provider=self.name,
                manifest_id=ctx.manifest.manifest_id if ctx.manifest else "",
            ))
        
        try:
            # Load range template and drill spec from manifest/metadata
            template = self._load_template(ctx)
            drill_spec = self._load_drill_spec(ctx)
            
            # Create sandbox
            sandbox_id = await self.create_sandbox(ctx)
            instance = self._instances.get(sandbox_id)
            if instance:
                instance.template = template
                instance.drill_spec = drill_spec
            
            # Start range environment
            await self._start_range(ctx, instance)
            
            # Run scenario (emit attack events)
            detections = await self._run_scenario(ctx, instance)
            
            # Generate ground truth artifacts
            ground_truth_path = await self._write_ground_truth(ctx, instance)
            detections_path = await self._write_detections(ctx, instance, detections)
            
            # Run drill-score gate if spec provided
            score_result = None
            if drill_spec and instance:
                score_result = await self._run_drill_score(ctx, instance)
            
            # Stop range
            await self._stop_range(ctx, instance)
            
            # Build artifacts
            artifacts: dict[str, Path | bytes] = {}
            if ground_truth_path and ground_truth_path.exists():
                artifacts["ground_truth"] = ground_truth_path
            if detections_path and detections_path.exists():
                artifacts["detections"] = detections_path
            if score_result:
                artifacts["drill_score"] = score_result
            
            status = "success"
            exit_code = 0
            error_msg = None
            
            # Check score result for pass/fail
            if score_result and score_result.exists():
                score_data = json.loads(score_result.read_text())
                if not score_data.get("passed", True):
                    status = "failed"
                    exit_code = 1
            
        except Exception as e:
            logger.exception("Range execution failed")
            status = "error"
            exit_code = 1
            error_msg = str(e)
            artifacts = {}
        
        # Emit step completed event
        if ctx.ledger_writer or ctx.shield_manager:
            from cyntra.trust.ledger.events import StepCompletedEvent
            await ctx.emit_event(StepCompletedEvent(
                run_id=ctx.run_id,
                step_id=ctx.step_id,
                status=status,
                duration_ms=int((datetime.utcnow() - start_time).total_seconds() * 1000),
                exit_code=exit_code,
            ))
        
        return ExecutionResult(
            status=status,
            exit_code=exit_code,
            artifacts=artifacts,
            error_message=error_msg,
            started_at=start_time,
            completed_at=datetime.utcnow(),
        )
    
    def _load_template(self, ctx: ExecutionContext) -> RangeTemplate:
        """Load range template from context."""
        # Check metadata for template
        metadata = ctx.metadata
        
        if "range_template" in metadata:
            return RangeTemplate.from_dict(metadata["range_template"])
        
        if "range_template_path" in metadata:
            return RangeTemplate.from_file(Path(metadata["range_template_path"]))
        
        # Default template
        return RangeTemplate(
            template_id="range.default",
            name="Default Range",
            environment={"kind": "corp_net"},
            scenario={"red_team_mode": "scripted", "attack_events": []},
        )
    
    def _load_drill_spec(self, ctx: ExecutionContext) -> DrillSpec | None:
        """Load drill spec from context."""
        metadata = ctx.metadata
        
        if "drill_spec" in metadata:
            return DrillSpec.from_dict(metadata["drill_spec"])
        
        if "drill_spec_path" in metadata:
            return DrillSpec.from_file(Path(metadata["drill_spec_path"]))
        
        return None
    
    async def _start_range(self, ctx: ExecutionContext, instance: RangeInstance | None) -> None:
        """Start the range environment."""
        if instance:
            instance.status = "starting"
            instance.started_at = datetime.utcnow()
        
        logger.info(f"Starting range for run {ctx.run_id}")
        
        # TODO: Spawn microVM or container for range
        # For now, we run in-process simulation
        
        await asyncio.sleep(0.1)  # Simulate startup
        
        if instance:
            instance.status = "running"
    
    async def _run_scenario(
        self,
        ctx: ExecutionContext,
        instance: RangeInstance | None,
    ) -> list[dict[str, Any]]:
        """Run the attack scenario and collect detections."""
        detections: list[dict[str, Any]] = []
        
        if not instance or not instance.template:
            return detections
        
        events = instance.template.attack_events
        logger.info(f"Running scenario with {len(events)} attack events")
        
        for event in events:
            # Emit attack event to ledger
            if ctx.ledger_writer or ctx.shield_manager:
                from cyntra.trust.ledger.events import AttackSimulationEvent
                
                attack_event = AttackSimulationEvent(
                    run_id=ctx.run_id,
                    event_id=event.get("event_id", ""),
                    event_type=event.get("event_type", ""),
                    attack_id=event.get("attack_id", ""),
                    objective_id=event.get("objective_id", ""),
                    severity=event.get("severity", "medium"),
                    source=event.get("source", ""),
                    target=event.get("target", ""),
                    timestamp=event.get("timestamp"),
                    tags=event.get("tags", []),
                )
                
                actions = await ctx.emit_event(attack_event)
                
                # Record emitted event
                instance.emitted_events.append(event)
                
                # Check for shield detections
                for action in actions:
                    if action.action == "alert":
                        detection = {
                            "detection_id": str(action.event_id) if hasattr(action, "event_id") else "",
                            "attack_event_id": event.get("event_id", ""),
                            "timestamp": datetime.utcnow().isoformat() + "Z",
                            "shield": getattr(action, "shield_name", "unknown"),
                        }
                        detections.append(detection)
                        instance.detections.append(detection)
            
            # Small delay between events for realism
            await asyncio.sleep(0.01)
        
        return detections
    
    async def _write_ground_truth(
        self,
        ctx: ExecutionContext,
        instance: RangeInstance | None,
    ) -> Path | None:
        """Write ground truth events to file."""
        if not instance or not instance.artifacts_dir:
            return None
        
        ground_truth = {
            "schema_version": "1.0",
            "run_id": ctx.run_id,
            "template_id": instance.template.template_id if instance.template else "",
            "events": instance.emitted_events,
            "generated_at": datetime.utcnow().isoformat() + "Z",
        }
        
        path = instance.artifacts_dir / "ground_truth.json"
        path.write_text(json.dumps(ground_truth, indent=2))
        return path
    
    async def _write_detections(
        self,
        ctx: ExecutionContext,
        instance: RangeInstance | None,
        detections: list[dict[str, Any]],
    ) -> Path | None:
        """Write detections to file."""
        if not instance or not instance.artifacts_dir:
            return None
        
        detection_data = {
            "schema_version": "1.0",
            "run_id": ctx.run_id,
            "detections": detections,
            "policy_violations": 0,  # TODO: count from ledger
            "generated_at": datetime.utcnow().isoformat() + "Z",
        }
        
        path = instance.artifacts_dir / "detections.json"
        path.write_text(json.dumps(detection_data, indent=2))
        return path
    
    async def _run_drill_score(
        self,
        ctx: ExecutionContext,
        instance: RangeInstance,
    ) -> Path | None:
        """Run the drill-score gate on the results."""
        if not instance.artifacts_dir or not instance.drill_spec:
            return None
        
        # Write drill spec for the gate
        spec_path = instance.artifacts_dir / "drill_spec.json"
        spec_path.write_text(json.dumps({
            "schema_version": instance.drill_spec.schema_version,
            "drill_id": instance.drill_spec.drill_id,
            "name": instance.drill_spec.name,
            "version": instance.drill_spec.version,
            "range_template_ref": instance.drill_spec.range_template_ref,
            "objective": instance.drill_spec.objective,
            "scoring": instance.drill_spec.scoring,
            "outputs": instance.drill_spec.outputs,
        }, indent=2))
        
        # Run drill_score gate
        try:
            from cyntra.core.gates.drill_score import main as drill_score_main
            import sys
            
            # Capture original argv
            orig_argv = sys.argv
            
            try:
                sys.argv = [
                    "drill_score",
                    str(instance.artifacts_dir),
                    "--drill-spec", str(spec_path),
                    "--output", str(instance.artifacts_dir / "drill_score.json"),
                ]
                drill_score_main()
            finally:
                sys.argv = orig_argv
            
            return instance.artifacts_dir / "drill_score.json"
            
        except Exception as e:
            logger.warning(f"Failed to run drill-score gate: {e}")
            return None
    
    async def _stop_range(self, ctx: ExecutionContext, instance: RangeInstance | None) -> None:
        """Stop the range environment."""
        if instance:
            instance.status = "completed"
            instance.completed_at = datetime.utcnow()
        
        logger.info(f"Stopping range for run {ctx.run_id}")
        
        # TODO: Terminate microVM or container
    
    async def stream_logs(self, ctx: ExecutionContext) -> AsyncIterator[str]:
        """Stream logs from a running range."""
        instance = self._instances.get(f"range-{ctx.run_id}")
        if not instance:
            return
        
        yield f"[range] Started at {instance.started_at}\n"
        yield f"[range] Template: {instance.template.name}\n"
        
        for event in instance.emitted_events:
            yield f"[attack] {event.get('event_type', 'unknown')}: {event.get('event_id', '')}\n"
        
        for detection in instance.detections:
            yield f"[detection] {detection.get('shield', 'unknown')}: {detection.get('attack_event_id', '')}\n"
    
    async def cancel(self, ctx: ExecutionContext) -> bool:
        """Cancel a running range."""
        instance = self._instances.get(f"range-{ctx.run_id}")
        if not instance:
            return False
        
        instance.status = "cancelled"
        instance.completed_at = datetime.utcnow()
        
        # TODO: Actually terminate the range environment
        
        return True
    
    async def health_check(self) -> bool:
        """Check provider health."""
        return self.range_root.exists()
    
    async def create_sandbox(self, ctx: ExecutionContext) -> str:
        """Create a sandbox for the range."""
        sandbox_id = f"range-{ctx.run_id}"
        sandbox_path = self.range_root / sandbox_id
        sandbox_path.mkdir(parents=True, exist_ok=True)
        
        instance = RangeInstance(
            instance_id=sandbox_id,
            template=RangeTemplate(),
            drill_spec=None,
            run_id=ctx.run_id,
            artifacts_dir=sandbox_path,
        )
        self._instances[sandbox_id] = instance
        
        return sandbox_id
    
    async def destroy_sandbox(self, sandbox_id: str) -> None:
        """Destroy a range sandbox."""
        self._instances.pop(sandbox_id, None)
