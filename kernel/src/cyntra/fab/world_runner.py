"""
World Runner - Orchestrate world build pipeline.

Executes stages in topological order, manages dependencies,
and tracks progress in the manifest.

Supports optional cloud integration for:
- Uploading final outputs (GLB, thumbnails) to Supabase Storage
- Syncing run metadata to BFF
"""

import contextlib
import time
from datetime import UTC
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .stage_executor import execute_stage
from .world_config import WorldConfig
from .world_manifest import WorldManifest

if TYPE_CHECKING:
    from cyntra.cloud import CloudManager


class WorldRunner:
    """Orchestrates world build pipeline execution."""

    def __init__(
        self,
        world_config: WorldConfig,
        run_dir: Path,
        seed: int | None = None,
        param_overrides: dict[str, Any] | None = None,
        until_stage: str | None = None,
        from_stage: str | None = None,
        resume: bool = False,
        prune_intermediates: bool = False,
        cloud: "CloudManager | None" = None,
        project_id: str | None = None,
    ):
        """
        Initialize world runner.

        Args:
            world_config: Loaded and validated world configuration
            run_dir: Output directory for this run
            seed: Random seed override (uses world config default if None)
            param_overrides: Parameter overrides (dot-path keys)
            until_stage: Stop after this stage (for incremental builds)
            prune_intermediates: Delete intermediate stage outputs after completion
            cloud: Optional CloudManager for uploading outputs and syncing runs
            project_id: Optional project ID for cloud operations
        """
        self.world_config = world_config
        self.run_dir = run_dir.resolve()
        self.until_stage = until_stage
        self.from_stage = from_stage
        self.resume = bool(resume)
        self.prune_intermediates = prune_intermediates
        self.cloud = cloud
        self.project_id = project_id

        # Resolve seed
        if seed is None:
            seed = world_config.get_determinism_config().get("seed", 42)
        self.seed = seed

        # Resolve parameters
        self.params = world_config.resolve_parameters(param_overrides or {})

        # Create manifest
        self.manifest = WorldManifest.open_or_create(
            run_dir=run_dir,
            world_config=world_config,
            seed=seed,
            params=self.params,
        )

        # Track completed stages
        self.completed_stages: dict[str, Path] = {}
        self._dependents_remaining: dict[str, int] = {}
        self._optional_stage_failures: list[str] = []
        self._cloud_urls: dict[str, str] = {}  # Local path -> cloud URL
        self._has_export_stage = any(
            isinstance(stage.get("id"), str) and "export" in stage.get("id", "").lower()
            for stage in (world_config.stages or [])
            if isinstance(stage, dict)
        )

    def run(self) -> bool:
        """
        Execute the world build pipeline.

        Returns:
            True if all stages succeeded, False otherwise
        """
        print(f"\n{'=' * 60}")
        print(f"Fab World Build: {self.world_config.world_id}")
        print(f"Version: {self.world_config.version}")
        print(f"Run ID: {self.manifest.get_run_id()}")
        print(f"Seed: {self.seed}")
        print(f"Output: {self.run_dir}")
        print(f"{'=' * 60}\n")

        # Get stage execution order
        stage_order = self.world_config.get_stage_order()

        # Determine which stages to run
        start_index = 0
        if self.from_stage:
            if self.from_stage not in stage_order:
                print(f"✗ Error: Stage '{self.from_stage}' not found")
                return False
            start_index = stage_order.index(self.from_stage)

        until_index = len(stage_order) - 1
        if self.until_stage:
            if self.until_stage not in stage_order:
                print(f"✗ Error: Stage '{self.until_stage}' not found")
                return False
            until_index = stage_order.index(self.until_stage)

        if start_index > until_index:
            print("✗ Error: --from stage comes after --until stage")
            return False

        stages_to_run = stage_order[start_index : until_index + 1]
        if self.from_stage:
            print(
                f"Running stages from '{self.from_stage}'"
                + (f" to '{self.until_stage}'" if self.until_stage else "")
                + f": {', '.join(stages_to_run)}\n"
            )
            self._hydrate_prior_stages(stage_order[:start_index])
        elif self.until_stage:
            print(f"Running stages up to '{self.until_stage}': {', '.join(stages_to_run)}\n")
        else:
            print(f"Running all stages: {', '.join(stages_to_run)}\n")

        # `--from/--resume` assumes intermediate artifacts are preserved.
        if self.prune_intermediates and (self.from_stage or self.resume):
            print("⚠ Disabling --prune-intermediates for --from/--resume run (needs intermediates).")
            self.prune_intermediates = False

        # Build dependent counts for pruning (only stages we actually run)
        self._dependents_remaining = dict.fromkeys(stages_to_run, 0)
        if self.prune_intermediates:
            for stage in self.world_config.stages:
                sid = stage.get("id")
                if sid not in self._dependents_remaining:
                    continue
                for dep in stage.get("requires", []):
                    if dep in self._dependents_remaining:
                        self._dependents_remaining[dep] += 1

        # Execute stages
        for stage_id in stages_to_run:
            if self.resume and self.manifest.stage_succeeded(stage_id):
                stage_dir = self.run_dir / "stages" / stage_id
                stage_dir.mkdir(parents=True, exist_ok=True)
                self.completed_stages[stage_id] = stage_dir
                print(f"↷ Skipping stage (already succeeded): {stage_id}")
                continue

            success = self._execute_stage(stage_id)

            if not success:
                print(f"\n✗ Build failed at stage: {stage_id}")
                print(f"See manifest: {self.manifest.manifest_path}")
                return False

            # Optionally prune dependencies whose last dependent just completed.
            if self.prune_intermediates:
                stage = self.world_config.get_stage(stage_id) or {}
                for dep_id in stage.get("requires", []):
                    if dep_id in self._dependents_remaining:
                        self._dependents_remaining[dep_id] -= 1
                        if self._dependents_remaining[dep_id] <= 0:
                            self._prune_stage_dir(dep_id)

        # Build complete
        print(f"\n{'=' * 60}")
        print("✓ Build complete!")
        print(f"Run ID: {self.manifest.get_run_id()}")
        print(f"Manifest: {self.manifest.manifest_path}")

        if self._optional_stage_failures:
            print("\nOptional stages failed (build continues):")
            for stage_id in self._optional_stage_failures:
                print(f"  - {stage_id}")

        if self.prune_intermediates:
            self._prune_world_intermediates()

        # Print final outputs
        if self.manifest.data["final_outputs"]:
            print("\nFinal outputs:")
            for output in self.manifest.data["final_outputs"]:
                size_mb = output["size_bytes"] / (1024 * 1024)
                print(f"  - {output['path']} ({size_mb:.1f} MB)")
                print(f"    SHA256: {output['sha256'][:16]}...")

        print(f"{'=' * 60}\n")

        return True

    def _hydrate_prior_stages(self, stage_ids: list[str]) -> None:
        """
        Best-effort hydration of dependencies when starting mid-pipeline.

        Populates `completed_stages` so dependency wiring works, assuming the
        artifacts in `run_dir` already exist (e.g. world/*.glb, godot/project/).
        """
        for stage_id in stage_ids:
            stage_dir = self.run_dir / "stages" / stage_id
            stage_dir.mkdir(parents=True, exist_ok=True)
            self.completed_stages[stage_id] = stage_dir

    def _prune_stage_dir(self, stage_id: str) -> None:
        """Delete an intermediate stage directory to save disk."""
        import shutil

        stage_dir = self.run_dir / "stages" / stage_id
        if stage_dir.exists():
            try:
                shutil.rmtree(stage_dir)
                print(f"Pruned intermediate stage dir: {stage_dir}")
            except Exception as e:
                print(f"⚠ Failed to prune stage dir {stage_dir}: {e}")

    def _prune_world_intermediates(self) -> None:
        """Delete large intermediate artifacts (best-effort)."""
        import json
        from datetime import datetime

        world_dir = self.run_dir / "world"
        if not world_dir.exists():
            return

        removed: list[dict[str, Any]] = []
        for candidate in sorted(world_dir.glob("*_baked.blend*")):
            if not candidate.is_file():
                continue
            try:
                size_bytes = candidate.stat().st_size
            except Exception:
                size_bytes = None
            try:
                candidate.unlink()
            except Exception as exc:
                print(f"⚠ Failed to prune world artifact {candidate}: {exc}")
                continue

            try:
                rel_path = str(candidate.relative_to(self.run_dir))
            except ValueError:
                rel_path = str(candidate)
            removed.append({"path": rel_path, "size_bytes": size_bytes})

        if not removed:
            return

        pruned_path = self.run_dir / "pruned_intermediates.json"
        payload = {
            "schema_version": "cyntra.fab.pruned_intermediates.v1",
            "created_at": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            "removed": removed,
        }
        with contextlib.suppress(Exception):
            pruned_path.write_text(
                json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8"
            )

        print(f"Pruned {len(removed)} large world artifacts (see {pruned_path})")

    def _execute_stage(self, stage_id: str) -> bool:
        """Execute a single stage."""
        stage = self.world_config.get_stage(stage_id)
        if not stage:
            print(f"✗ Stage '{stage_id}' not found in config")
            return False

        is_optional = bool(stage.get("optional", False))

        # Create stage directory
        stage_dir = self.run_dir / "stages" / stage_id
        stage_dir.mkdir(parents=True, exist_ok=True)

        # Collect inputs from dependencies
        inputs: dict[str, Path] = {}
        for dep_id in stage.get("requires", []):
            if dep_id not in self.completed_stages:
                print(f"✗ Missing dependency: {dep_id} for stage {stage_id}")
                return False
            inputs[dep_id] = self.completed_stages[dep_id]

        # Start stage in manifest
        self.manifest.start_stage(stage_id)

        # Filter parameters for this stage
        stage_params = self._get_stage_params(stage)
        stage_params, preset_errors = self._apply_temporal_lighting_preset(stage_id, stage_params)
        if preset_errors:
            self.manifest.complete_stage(
                stage_id=stage_id,
                success=False,
                outputs=[],
                metadata={},
                errors=preset_errors,
                duration_ms=0,
                optional=is_optional,
                status="failed",
            )
            if is_optional:
                self._optional_stage_failures.append(stage_id)
            return is_optional

        # Execute the stage
        start_time = time.time()

        result = execute_stage(
            stage=stage,
            world_config=self.world_config,
            manifest=self.manifest,
            run_dir=self.run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=stage_params,
        )

        duration_ms = int((time.time() - start_time) * 1000)

        stage_success = bool(result.get("success"))
        stage_status: str | None = None
        if is_optional and not stage_success:
            stage_status = "optional_failed"

        # Update manifest
        self.manifest.complete_stage(
            stage_id=stage_id,
            success=stage_success,
            outputs=result.get("outputs", []),
            metadata=result.get("metadata", {}),
            errors=result.get("errors", []),
            duration_ms=duration_ms,
            optional=is_optional,
            status=stage_status,
        )

        # Check success
        if not stage_success:
            if is_optional:
                print(f"\n⚠ Optional stage '{stage_id}' failed (continuing):")
                for error in result.get("errors", []):
                    print(f"  - {error}")
                self._optional_stage_failures.append(stage_id)
                return True

            print(f"\n✗ Stage '{stage_id}' failed:")
            for error in result.get("errors", []):
                print(f"  - {error}")
            return False

        # Track completion
        self.completed_stages[stage_id] = stage_dir

        # Add to final outputs if this is an export stage
        add_final = "export" in stage_id.lower() or stage_id == "export"
        if stage_id == "bake" and (not self.prune_intermediates or not self._has_export_stage):
            add_final = True

        if add_final:
            output_patterns = stage.get("outputs", [])
            if output_patterns:
                self.manifest.add_final_outputs(output_patterns)

        return True

    def _get_stage_params(self, stage: dict[str, Any]) -> dict[str, Any]:
        """
        Get filtered parameters for a stage.

        Returns only the parameters declared in the stage's 'params' field,
        or all parameters if no filter is specified.
        """
        param_keys = stage.get("params", [])

        if not param_keys:
            # No filter - return all parameters
            return self.params

        # Filter to requested params
        filtered = {}

        for key in param_keys:
            # Navigate dot-path to get value
            parts = key.split(".")
            value = self.params

            try:
                for part in parts:
                    value = value[part]

                # Reconstruct nested structure
                current = filtered
                for part in parts[:-1]:
                    if part not in current:
                        current[part] = {}
                    current = current[part]
                current[parts[-1]] = value

            except (KeyError, TypeError):
                # Parameter not found - skip
                pass

        return filtered

    def _apply_temporal_lighting_preset(
        self, stage_id: str, params: dict[str, Any]
    ) -> tuple[dict[str, Any], list[str]]:
        if stage_id != "render_temporal":
            return params, []

        render_temporal = params.get("render_temporal")
        if not isinstance(render_temporal, dict):
            return params, []

        lighting = render_temporal.get("lighting")
        if not isinstance(lighting, dict):
            return params, []

        preset_name = lighting.get("preset")
        if not preset_name or lighting.get("preset_data"):
            return params, []

        try:
            from .render import load_lighting_preset

            preset_data = load_lighting_preset(str(preset_name))
        except Exception as exc:
            return params, [f"RENDER_TEMPORAL_LIGHTING_PRESET_FAILED: {exc}"]

        render_temporal_copy = dict(render_temporal)
        lighting_copy = dict(lighting)

        # `fab/lookdev/presets/*.yaml` stores HDRI config as a mapping:
        #   hdri: {name, strength, rotation_deg}
        # but the Blender harness expects flattened `lighting.hdri*` fields.
        if "hdri" not in lighting_copy:
            hdri_cfg = preset_data.get("hdri")
            if isinstance(hdri_cfg, dict):
                name = hdri_cfg.get("name")
                if isinstance(name, str) and name.strip():
                    lighting_copy["hdri"] = name.strip()

                strength = hdri_cfg.get("strength")
                if "hdri_strength" not in lighting_copy and isinstance(
                    strength, (int, float)
                ):
                    lighting_copy["hdri_strength"] = float(strength)

                rotation = hdri_cfg.get("rotation_deg")
                if "hdri_rotation_deg" not in lighting_copy and isinstance(
                    rotation, (int, float)
                ):
                    lighting_copy["hdri_rotation_deg"] = float(rotation)
            elif isinstance(hdri_cfg, str) and hdri_cfg.strip():
                lighting_copy["hdri"] = hdri_cfg.strip()

        lighting_copy["preset_data"] = preset_data
        render_temporal_copy["lighting"] = lighting_copy

        updated = dict(params)
        updated["render_temporal"] = render_temporal_copy
        return updated, []

    def get_manifest(self) -> WorldManifest:
        """Get the manifest."""
        return self.manifest

    def get_cloud_urls(self) -> dict[str, str]:
        """Get mapping of local paths to cloud URLs."""
        return self._cloud_urls.copy()

    async def upload_to_cloud(self) -> dict[str, str]:
        """
        Upload final outputs to cloud storage.

        Returns:
            Mapping of local paths to cloud URLs
        """
        if not self.cloud or not self.cloud.is_enabled:
            return {}

        uploaded: dict[str, str] = {}
        run_id = self.manifest.get_run_id()

        # Upload final outputs from manifest
        for output in self.manifest.data.get("final_outputs", []):
            output_path = Path(output["path"])
            if not output_path.is_absolute():
                output_path = self.run_dir / output_path

            if not output_path.exists():
                print(f"⚠ Output file not found: {output_path}")
                continue

            try:
                # Determine bucket based on file type
                ext = output_path.suffix.lower()
                if ext in (".glb", ".gltf"):
                    bucket = "fab-assets"
                elif ext in (".png", ".jpg", ".jpeg", ".webp"):
                    bucket = "fab-library"
                else:
                    bucket = "run-outputs"

                # Upload to cloud storage
                storage_path = f"{self.world_config.world_id}/{run_id}/{output_path.name}"
                url = await self.cloud._storage.upload(bucket, storage_path, output_path)
                uploaded[str(output_path)] = url
                print(f"  ↑ Uploaded: {output_path.name} → {url}")

            except Exception as e:
                print(f"⚠ Failed to upload {output_path.name}: {e}")

        self._cloud_urls.update(uploaded)

        # Register main GLB asset if available
        for local_path, _url in uploaded.items():
            if local_path.endswith(".glb"):
                try:
                    await self.cloud.upload_asset(
                        asset_path=Path(local_path),
                        name=self.world_config.world_id,
                        slug=f"{self.world_config.world_id}-{run_id[:8]}",
                        world_id=self.world_config.world_id,
                        project_id=self.project_id,
                        category="world",
                    )
                except Exception as e:
                    print(f"⚠ Failed to register asset metadata: {e}")
                break

        return uploaded

    async def sync_run_to_cloud(self, success: bool) -> None:
        """
        Sync run completion to cloud.

        Args:
            success: Whether the build succeeded
        """
        if not self.cloud or not self.project_id:
            return

        # Build metrics from manifest
        stages_data = self.manifest.data.get("stages", {})
        total_duration = sum(s.get("duration_ms", 0) for s in stages_data.values())
        stage_count = len(stages_data)
        failed_stages = [
            s_id for s_id, s in stages_data.items() if not s.get("success", True)
        ]

        metrics = {
            "world_id": self.world_config.world_id,
            "version": self.world_config.version,
            "seed": self.seed,
            "stage_count": stage_count,
            "total_duration_ms": total_duration,
            "failed_stages": failed_stages,
            "final_outputs": len(self.manifest.data.get("final_outputs", [])),
            "cloud_urls": self._cloud_urls,
        }

        try:
            await self.cloud.sync_run_completion(
                project_id=self.project_id,
                run_id=self.manifest.get_run_id(),
                status="success" if success else "failed",
                metrics=metrics,
            )
            print(f"  ↑ Synced run to cloud: {self.manifest.get_run_id()}")
        except Exception as e:
            print(f"⚠ Failed to sync run to cloud: {e}")

    async def run_async(self) -> bool:
        """
        Execute the world build pipeline with cloud integration.

        Returns:
            True if all stages succeeded, False otherwise
        """
        # Run the synchronous build
        success = self.run()

        # Upload to cloud if configured
        if self.cloud and self.cloud.is_enabled:
            print("\nUploading to cloud...")
            await self.upload_to_cloud()
            await self.sync_run_to_cloud(success)

        return success


def run_world(
    world_path: Path,
    output_dir: Path,
    seed: int | None = None,
    param_overrides: dict[str, Any] | None = None,
    until_stage: str | None = None,
    from_stage: str | None = None,
    resume: bool = False,
    prune_intermediates: bool = False,
) -> bool:
    """
    Run a world build.

    Args:
        world_path: Path to world directory or world.yaml
        output_dir: Output directory for run
        seed: Random seed override
        param_overrides: Parameter overrides (dot-path keys)
        until_stage: Stop after this stage

    Returns:
        True if successful, False otherwise
    """
    from .world_config import load_world_config

    # Load config
    world_config = load_world_config(world_path)

    # Create runner
    runner = WorldRunner(
        world_config=world_config,
        run_dir=output_dir,
        seed=seed,
        param_overrides=param_overrides,
        until_stage=until_stage,
        from_stage=from_stage,
        resume=resume,
        prune_intermediates=prune_intermediates,
    )

    # Execute
    return runner.run()


async def run_world_with_cloud(
    world_path: Path,
    output_dir: Path,
    cloud: "CloudManager | None" = None,
    project_id: str | None = None,
    seed: int | None = None,
    param_overrides: dict[str, Any] | None = None,
    until_stage: str | None = None,
    from_stage: str | None = None,
    resume: bool = False,
    prune_intermediates: bool = False,
) -> tuple[bool, dict[str, str]]:
    """
    Run a world build with cloud integration.

    Args:
        world_path: Path to world directory or world.yaml
        output_dir: Output directory for run
        cloud: Optional CloudManager for cloud operations
        project_id: Optional project ID for cloud sync
        seed: Random seed override
        param_overrides: Parameter overrides (dot-path keys)
        until_stage: Stop after this stage
        prune_intermediates: Delete intermediate stage outputs

    Returns:
        Tuple of (success, cloud_urls)
    """
    from .world_config import load_world_config

    # Load config
    world_config = load_world_config(world_path)

    # Create runner with cloud
    runner = WorldRunner(
        world_config=world_config,
        run_dir=output_dir,
        seed=seed,
        param_overrides=param_overrides,
        until_stage=until_stage,
        from_stage=from_stage,
        resume=resume,
        prune_intermediates=prune_intermediates,
        cloud=cloud,
        project_id=project_id,
    )

    # Execute with cloud integration
    success = await runner.run_async()

    return success, runner.get_cloud_urls()
