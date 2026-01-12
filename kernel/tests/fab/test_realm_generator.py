"""
Tests for realm asset generation pipeline.

Tests:
- RealmAssetRequest creation for structures, companions, terrain
- RealmAssetGenerator procedural fallback
- RealmAssetQueue caching and status tracking
- World config loading for realm_assets
- API convenience functions
"""

import json
import tempfile
from pathlib import Path

import pytest

from cyntra.fab.realm_generator import (
    AssetType,
    CompanionForm,
    RealmAssetGenerator,
    RealmAssetQueue,
    RealmAssetRequest,
    RealmAssetResult,
    StructureStyle,
    generate_companion_asset,
    generate_structure_asset,
    generate_terrain_asset,
)


# =============================================================================
# RealmAssetRequest Tests
# =============================================================================


class TestRealmAssetRequest:
    """Tests for RealmAssetRequest creation."""

    def test_for_structure_basic(self):
        """Test creating a structure asset request."""
        request = RealmAssetRequest.for_structure(
            structure_type="spire",
            name="Tower of Knowledge",
            tags=["wisdom", "ancient", "glowing"],
            style=StructureStyle.MYSTICAL,
            quality=0.8,
            color_hue=180.0,
        )

        assert request.asset_type == AssetType.STRUCTURE
        assert request.style == StructureStyle.MYSTICAL
        assert request.complexity == 0.8
        assert request.color_hue == 180.0
        assert request.poly_budget == 9000  # 5000 + 0.8 * 5000
        assert request.params["structure_type"] == "spire"
        assert request.params["name"] == "Tower of Knowledge"
        assert "wisdom" in request.params["tags"]
        assert "spire" in request.prompt.lower() or "tower" in request.prompt.lower()
        assert len(request.request_id) == 16

    def test_for_structure_all_types(self):
        """Test all structure types generate valid requests."""
        structure_types = [
            "spire", "garden", "crystal", "beacon",
            "monument", "nexus", "portal", "archive"
        ]

        for struct_type in structure_types:
            request = RealmAssetRequest.for_structure(
                structure_type=struct_type,
                name=f"Test {struct_type}",
                tags=["test"],
                style=StructureStyle.DARK,
            )
            assert request.params["structure_type"] == struct_type
            assert request.request_id  # Should have an ID

    def test_for_structure_all_styles(self):
        """Test all structure styles generate valid requests."""
        for style in StructureStyle:
            request = RealmAssetRequest.for_structure(
                structure_type="nexus",
                name="Style Test",
                tags=[],
                style=style,
            )
            assert request.style == style
            # Prompt should contain style-specific terms
            assert len(request.prompt) > 100

    def test_for_companion_basic(self):
        """Test creating a companion asset request."""
        request = RealmAssetRequest.for_companion(
            form=CompanionForm.SPRITE,
            agent_type="claude",
            personality="curious",
            color_hue=45.0,
        )

        assert request.asset_type == AssetType.COMPANION
        assert request.color_hue == 45.0
        assert request.poly_budget == 3000
        assert request.params["form"] == "sprite"
        assert request.params["agent_type"] == "claude"
        assert request.params["personality"] == "curious"
        assert "companion" in request.prompt.lower()

    def test_for_companion_all_forms(self):
        """Test all companion forms generate valid requests."""
        for form in CompanionForm:
            request = RealmAssetRequest.for_companion(
                form=form,
                agent_type="codex",
                personality="diligent",
            )
            assert request.params["form"] == form.value

    def test_for_companion_all_personalities(self):
        """Test all companion personalities generate valid requests."""
        personalities = ["diligent", "curious", "serene", "playful", "guardian"]

        for personality in personalities:
            request = RealmAssetRequest.for_companion(
                form=CompanionForm.CREATURE,
                agent_type="claude",
                personality=personality,
            )
            assert request.params["personality"] == personality

    def test_for_terrain_feature_basic(self):
        """Test creating a terrain feature asset request."""
        request = RealmAssetRequest.for_terrain_feature(
            feature_type="island",
            terrain_style="floating_islands",
            seed=12345,
            scale=1.5,
        )

        assert request.asset_type == AssetType.TERRAIN_FEATURE
        assert request.poly_budget == 2000
        assert request.params["feature_type"] == "island"
        assert request.params["terrain_style"] == "floating_islands"
        assert request.params["seed"] == 12345
        assert request.params["scale"] == 1.5

    def test_for_terrain_all_features(self):
        """Test all terrain feature types generate valid requests."""
        feature_types = [
            "island", "bridge", "crystal_cluster",
            "ancient_pillar", "energy_well", "floating_rock"
        ]

        for feature_type in feature_types:
            request = RealmAssetRequest.for_terrain_feature(
                feature_type=feature_type,
                terrain_style="crystalline",
                seed=42,
            )
            assert request.params["feature_type"] == feature_type

    def test_for_terrain_all_styles(self):
        """Test all terrain styles generate valid requests."""
        terrain_styles = [
            "floating_islands", "crystalline", "organic",
            "ancient_ruins", "digital_void"
        ]

        for style in terrain_styles:
            request = RealmAssetRequest.for_terrain_feature(
                feature_type="rock",
                terrain_style=style,
                seed=42,
            )
            assert request.params["terrain_style"] == style

    def test_request_id_uniqueness(self):
        """Test that request IDs are unique."""
        ids = set()
        for i in range(10):
            request = RealmAssetRequest.for_structure(
                structure_type="spire",
                name=f"Test {i}",
                tags=[],
                style=StructureStyle.LIGHT,
            )
            ids.add(request.request_id)

        # All should be unique (time-based component)
        assert len(ids) == 10


# =============================================================================
# RealmAssetGenerator Tests
# =============================================================================


class TestRealmAssetGenerator:
    """Tests for RealmAssetGenerator."""

    @pytest.fixture
    def temp_output_dir(self):
        """Create temporary output directory."""
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    @pytest.fixture
    def generator(self, temp_output_dir):
        """Create generator with procedural backend."""
        from cyntra.fab.realm_generator import GenerationBackend
        return RealmAssetGenerator(
            output_dir=temp_output_dir,
            backend=GenerationBackend.PROCEDURAL,
        )

    @pytest.mark.asyncio
    async def test_generate_structure_procedural(self, generator):
        """Test procedural structure generation."""
        request = RealmAssetRequest.for_structure(
            structure_type="crystal",
            name="Test Crystal",
            tags=["test"],
            style=StructureStyle.MYSTICAL,
        )

        result = await generator.generate(request)

        assert result.success
        assert result.request_id == request.request_id
        assert result.asset_url is not None
        assert result.generation_time_ms >= 0
        assert result.metadata["generation_method"] == "procedural"

    @pytest.mark.asyncio
    async def test_generate_companion_procedural(self, generator):
        """Test procedural companion generation."""
        request = RealmAssetRequest.for_companion(
            form=CompanionForm.ELEMENTAL,
            agent_type="claude",
            personality="serene",
        )

        result = await generator.generate(request)

        assert result.success
        assert result.request_id == request.request_id
        assert result.metadata["generation_method"] == "procedural"

    @pytest.mark.asyncio
    async def test_generate_terrain_procedural(self, generator):
        """Test procedural terrain generation."""
        request = RealmAssetRequest.for_terrain_feature(
            feature_type="energy_well",
            terrain_style="digital_void",
            seed=42,
        )

        result = await generator.generate(request)

        assert result.success
        assert result.metadata["generation_method"] == "procedural"

    @pytest.mark.asyncio
    async def test_generate_creates_manifest(self, generator, temp_output_dir):
        """Test that procedural generation creates manifest file."""
        request = RealmAssetRequest.for_structure(
            structure_type="beacon",
            name="Lighthouse",
            tags=["light", "guide"],
            style=StructureStyle.LIGHT,
        )

        result = await generator.generate(request)

        # Check manifest was created
        manifest_path = temp_output_dir / f"{request.request_id}_manifest.json"
        assert manifest_path.exists()

        # Validate manifest contents
        manifest = json.loads(manifest_path.read_text())
        assert manifest["request_id"] == request.request_id
        assert manifest["asset_type"] == "structure"
        assert manifest["style"] == "light"
        assert "generated_at" in manifest

    @pytest.mark.asyncio
    async def test_output_dir_created(self):
        """Test that output directory is created if it doesn't exist."""
        from cyntra.fab.realm_generator import GenerationBackend
        with tempfile.TemporaryDirectory() as tmpdir:
            new_dir = Path(tmpdir) / "nested" / "output"
            generator = RealmAssetGenerator(
                output_dir=new_dir,
                backend=GenerationBackend.PROCEDURAL,
            )
            assert new_dir.exists()


# =============================================================================
# RealmAssetQueue Tests
# =============================================================================


class TestRealmAssetQueue:
    """Tests for RealmAssetQueue."""

    @pytest.fixture
    def temp_dirs(self):
        """Create temporary directories for queue."""
        with tempfile.TemporaryDirectory() as output_dir:
            with tempfile.TemporaryDirectory() as cache_dir:
                yield Path(output_dir), Path(cache_dir)

    @pytest.fixture
    def queue(self, temp_dirs):
        """Create queue with temp directories."""
        from cyntra.fab.realm_generator import GenerationBackend
        output_dir, cache_dir = temp_dirs
        generator = RealmAssetGenerator(
            output_dir=output_dir,
            backend=GenerationBackend.PROCEDURAL,
        )
        return RealmAssetQueue(
            generator=generator,
            cache_dir=cache_dir,
            max_concurrent=2,
        )

    def test_submit_returns_request_id(self, queue):
        """Test submitting request returns ID."""
        request = RealmAssetRequest.for_structure(
            structure_type="monument",
            name="Test",
            tags=[],
            style=StructureStyle.ABSTRACT,
        )

        request_id = queue.submit(request)
        assert request_id == request.request_id

    def test_status_pending(self, queue):
        """Test pending status tracking."""
        request = RealmAssetRequest.for_companion(
            form=CompanionForm.CONSTRUCT,
            agent_type="test",
            personality="diligent",
        )

        queue.submit(request)
        status = queue.get_status(request.request_id)

        assert status["status"] == "pending"
        assert status["position"] == 0

    def test_status_not_found(self, queue):
        """Test status for unknown request."""
        status = queue.get_status("nonexistent_id")
        assert status["status"] == "not_found"

    @pytest.mark.asyncio
    async def test_process_next(self, queue):
        """Test processing next request."""
        request = RealmAssetRequest.for_terrain_feature(
            feature_type="bridge",
            terrain_style="ancient_ruins",
            seed=123,
        )

        queue.submit(request)
        result = await queue.process_next()

        assert result is not None
        assert result.success
        assert result.request_id == request.request_id

        # Status should now be completed
        status = queue.get_status(request.request_id)
        assert status["status"] == "completed"

    @pytest.mark.asyncio
    async def test_process_next_empty_queue(self, queue):
        """Test processing when queue is empty."""
        result = await queue.process_next()
        assert result is None

    @pytest.mark.asyncio
    async def test_caching(self, queue, temp_dirs):
        """Test result caching."""
        _, cache_dir = temp_dirs

        request = RealmAssetRequest.for_structure(
            structure_type="portal",
            name="Cache Test",
            tags=["cache"],
            style=StructureStyle.MYSTICAL,
            quality=0.5,
        )

        # First submission - should process
        queue.submit(request)
        result1 = await queue.process_next()
        assert result1.success

        # Create new request with same content
        request2 = RealmAssetRequest.for_structure(
            structure_type="portal",
            name="Cache Test",
            tags=["cache"],
            style=StructureStyle.MYSTICAL,
            quality=0.5,
        )

        # Check cache hit
        cached = queue.get_cached(request2)
        assert cached is not None
        assert cached.success

    @pytest.mark.asyncio
    async def test_queue_ordering(self, queue):
        """Test FIFO queue ordering."""
        requests = []
        for i in range(3):
            req = RealmAssetRequest.for_structure(
                structure_type="spire",
                name=f"Order Test {i}",
                tags=[str(i)],
                style=StructureStyle.DARK,
            )
            requests.append(req)
            queue.submit(req)

        # Process all
        results = []
        for _ in range(3):
            result = await queue.process_next()
            if result:
                results.append(result)

        # Should process in order
        assert len(results) == 3
        for i, result in enumerate(results):
            assert result.request_id == requests[i].request_id


# =============================================================================
# API Function Tests
# =============================================================================


class TestAPIFunctions:
    """Tests for convenience API functions."""

    @pytest.fixture
    def temp_output_dir(self):
        """Create temporary output directory."""
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    @pytest.mark.asyncio
    async def test_generate_structure_asset(self, temp_output_dir):
        """Test generate_structure_asset function."""
        result = await generate_structure_asset(
            structure_type="nexus",
            name="Central Hub",
            tags=["core", "energy"],
            mood="mystical",
            quality=0.7,
            color_hue=120.0,
            output_dir=temp_output_dir,
            backend="procedural",
        )

        assert result.success
        assert result.asset_url is not None

    @pytest.mark.asyncio
    async def test_generate_structure_asset_invalid_mood(self, temp_output_dir):
        """Test generate_structure_asset with invalid mood defaults to mystical."""
        result = await generate_structure_asset(
            structure_type="archive",
            name="Library",
            tags=["books"],
            mood="invalid_mood",  # Should default to mystical
            quality=0.5,
            color_hue=60.0,
            output_dir=temp_output_dir,
            backend="procedural",
        )

        assert result.success

    @pytest.mark.asyncio
    async def test_generate_companion_asset(self, temp_output_dir):
        """Test generate_companion_asset function."""
        result = await generate_companion_asset(
            form="creature",
            agent_type="claude",
            personality="playful",
            color_hue=280.0,
            output_dir=temp_output_dir,
            backend="procedural",
        )

        assert result.success

    @pytest.mark.asyncio
    async def test_generate_companion_asset_invalid_form(self, temp_output_dir):
        """Test generate_companion_asset with invalid form defaults to sprite."""
        result = await generate_companion_asset(
            form="invalid_form",  # Should default to sprite
            agent_type="test",
            personality="guardian",
            color_hue=0.0,
            output_dir=temp_output_dir,
            backend="procedural",
        )

        assert result.success

    @pytest.mark.asyncio
    async def test_generate_terrain_asset(self, temp_output_dir):
        """Test generate_terrain_asset function."""
        result = await generate_terrain_asset(
            feature_type="crystal_cluster",
            terrain_style="crystalline",
            seed=99999,
            scale=2.0,
            output_dir=temp_output_dir,
            backend="procedural",
        )

        assert result.success


# =============================================================================
# World Config Tests
# =============================================================================


class TestRealmAssetsWorldConfig:
    """Tests for realm_assets world.yaml configuration."""

    @pytest.fixture
    def world_path(self):
        """Get path to realm_assets world."""
        repo_root = Path(__file__).parents[3]
        return repo_root / "fab" / "worlds" / "realm_assets"

    def test_world_config_exists(self, world_path):
        """Test that realm_assets world config exists."""
        config_path = world_path / "world.yaml"
        assert config_path.exists(), "realm_assets/world.yaml should exist"

    def test_world_config_loads(self, world_path):
        """Test that realm_assets config loads correctly."""
        from cyntra.fab.world_config import load_world_config

        config = load_world_config(world_path)

        assert config.world_id == "realm_assets"
        assert config.world_type == "asset_library"
        assert config.schema_version == "1.0"

    def test_world_config_stages(self, world_path):
        """Test that all required stages are defined."""
        from cyntra.fab.world_config import load_world_config

        config = load_world_config(world_path)

        stage_ids = [s["id"] for s in config.stages]

        # Structure stages
        assert "structure_generate" in stage_ids
        assert "structure_export" in stage_ids

        # Companion stages
        assert "companion_generate" in stage_ids
        assert "companion_export" in stage_ids

        # Terrain stages
        assert "terrain_generate" in stage_ids
        assert "terrain_export" in stage_ids

    def test_world_config_parameters(self, world_path):
        """Test that parameters have proper defaults."""
        from cyntra.fab.world_config import load_world_config

        config = load_world_config(world_path)
        defaults = config.parameters.get("defaults", {})

        # Structure params
        assert "structure" in defaults
        assert defaults["structure"]["type"] == "spire"

        # Companion params
        assert "companion" in defaults
        assert defaults["companion"]["form"] == "sprite"

        # Terrain params
        assert "terrain" in defaults
        assert defaults["terrain"]["feature_type"] == "island"

    def test_world_config_budgets(self, world_path):
        """Test that budgets are defined."""
        from cyntra.fab.world_config import load_world_config

        config = load_world_config(world_path)

        assert config.budgets is not None
        assert config.budgets["export"]["max_glb_size_mb"] == 5
        assert config.budgets["export"]["target_poly_count"] == 5000

    def test_blender_stages_exist(self, world_path):
        """Test that all referenced Blender stage scripts exist."""
        from cyntra.fab.world_config import load_world_config

        config = load_world_config(world_path)

        for stage in config.stages:
            # Skip optional stages
            if stage.get("optional", False):
                continue

            if stage.get("type") == "blender" and "script" in stage:
                script_path = world_path / stage["script"]
                assert script_path.exists(), f"Stage script missing: {stage['script']}"


# =============================================================================
# Blender Stage Script Tests (syntax only)
# =============================================================================


class TestBlenderStageScripts:
    """Test Blender stage scripts are valid Python."""

    @pytest.fixture
    def stages_dir(self):
        """Get path to Blender stages directory."""
        repo_root = Path(__file__).parents[3]
        return repo_root / "fab" / "worlds" / "realm_assets" / "blender" / "stages"

    def test_structure_generate_syntax(self, stages_dir):
        """Test structure_generate.py has valid Python syntax."""
        script_path = stages_dir / "structure_generate.py"
        if not script_path.exists():
            pytest.skip("structure_generate.py not found")

        source = script_path.read_text()
        compile(source, str(script_path), "exec")

    def test_companion_generate_syntax(self, stages_dir):
        """Test companion_generate.py has valid Python syntax."""
        script_path = stages_dir / "companion_generate.py"
        if not script_path.exists():
            pytest.skip("companion_generate.py not found")

        source = script_path.read_text()
        compile(source, str(script_path), "exec")

    def test_terrain_generate_syntax(self, stages_dir):
        """Test terrain_generate.py has valid Python syntax."""
        script_path = stages_dir / "terrain_generate.py"
        if not script_path.exists():
            pytest.skip("terrain_generate.py not found")

        source = script_path.read_text()
        compile(source, str(script_path), "exec")

    def test_export_asset_syntax(self, stages_dir):
        """Test export_asset.py has valid Python syntax."""
        script_path = stages_dir / "export_asset.py"
        if not script_path.exists():
            pytest.skip("export_asset.py not found")

        source = script_path.read_text()
        compile(source, str(script_path), "exec")

    def test_all_stages_have_execute_function(self, stages_dir):
        """Test all stage scripts define an execute function."""
        if not stages_dir.exists():
            pytest.skip("Stages directory not found")

        for script_path in stages_dir.glob("*.py"):
            if script_path.name.startswith("_"):
                continue

            source = script_path.read_text()
            assert "def execute(" in source, f"{script_path.name} missing execute function"
