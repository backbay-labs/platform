"""Tests for fab (3D asset) validators."""

import json
import struct
import tempfile
from pathlib import Path

import pytest

from cyntra.eval.bench.schema import ValidatorConfig
from cyntra.eval.bench.validators.base import ValidatorContext
from cyntra.eval.bench.validators.fab_validators import (
    GLBExistsValidator,
    GLBBudgetValidator,
    MaterialCountValidator,
    GodotMarkerValidator,
    TextureResolutionValidator,
    UVMappingValidator,
    compare_assets,
)


def create_minimal_glb(
    path: Path,
    materials: list[dict] | None = None,
    nodes: list[dict] | None = None,
    meshes: list[dict] | None = None,
    accessors: list[dict] | None = None,
    images: list[dict] | None = None,
) -> None:
    """Create a minimal valid GLB file for testing."""
    gltf_json = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": nodes or [{"name": "Root", "mesh": 0}],
        "meshes": meshes or [
            {
                "name": "Mesh",
                "primitives": [
                    {
                        "attributes": {"POSITION": 0, "TEXCOORD_0": 1},
                        "indices": 2,
                    }
                ],
            }
        ],
        "accessors": accessors or [
            {"type": "VEC3", "componentType": 5126, "count": 100},  # POSITION
            {"type": "VEC2", "componentType": 5126, "count": 100},  # TEXCOORD_0
            {"type": "SCALAR", "componentType": 5123, "count": 300},  # indices
        ],
        "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": 100}],
        "buffers": [{"byteLength": 100}],
    }

    if materials:
        gltf_json["materials"] = materials

    if images:
        gltf_json["images"] = images

    json_bytes = json.dumps(gltf_json).encode("utf-8")
    # Pad to 4-byte boundary
    json_padding = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * json_padding

    # Create minimal binary chunk
    bin_data = b"\x00" * 100
    bin_padding = (4 - (len(bin_data) % 4)) % 4
    bin_data += b"\x00" * bin_padding

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_data)

    with open(path, "wb") as f:
        # GLB header
        f.write(b"glTF")
        f.write(struct.pack("<I", 2))  # version
        f.write(struct.pack("<I", total_length))  # total length

        # JSON chunk
        f.write(struct.pack("<I", len(json_bytes)))
        f.write(b"JSON")
        f.write(json_bytes)

        # BIN chunk
        f.write(struct.pack("<I", len(bin_data)))
        f.write(b"BIN\x00")
        f.write(bin_data)


class TestGLBExistsValidator:
    """Tests for GLBExistsValidator."""

    def test_valid_glb(self):
        """Test validation of valid GLB file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"
            create_minimal_glb(glb_path)

            config = ValidatorConfig(name="test", type="custom")
            validator = GLBExistsValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert result.score == 1.0
            assert "Valid GLB file" in result.message

    def test_missing_file(self):
        """Test validation of missing file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            config = ValidatorConfig(name="test", type="custom", path="missing.glb")
            validator = GLBExistsValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert "not found" in result.message

    def test_invalid_magic(self):
        """Test validation of file with invalid magic number."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            # Write invalid file
            with open(glb_path, "wb") as f:
                f.write(b"XXXX" + b"\x00" * 100)

            config = ValidatorConfig(name="test", type="custom")
            validator = GLBExistsValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert "Invalid GLB magic" in result.message

    def test_file_too_small(self):
        """Test validation of file that's too small."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            # Write tiny file
            with open(glb_path, "wb") as f:
                f.write(b"glTF")

            config = ValidatorConfig(name="test", type="custom")
            validator = GLBExistsValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert "too small" in result.message


class TestGLBBudgetValidator:
    """Tests for GLBBudgetValidator."""

    def test_within_budget(self):
        """Test asset within budget limits."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"
            create_minimal_glb(glb_path)

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"max_size_mb": 10.0, "max_triangles": 100000},
            )
            validator = GLBBudgetValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert result.score >= 0.8

    def test_missing_file(self):
        """Test validation of missing file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            config = ValidatorConfig(name="test", type="custom")
            validator = GLBBudgetValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False


class TestMaterialCountValidator:
    """Tests for MaterialCountValidator."""

    def test_correct_material_count(self):
        """Test asset with correct number of materials."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            materials = [
                {"name": "wood"},
                {"name": "metal"},
            ]
            create_minimal_glb(glb_path, materials=materials)

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"min_materials": 1, "max_materials": 5},
            )
            validator = MaterialCountValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert result.details["material_count"] == 2

    def test_too_few_materials(self):
        """Test asset with too few materials."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"
            create_minimal_glb(glb_path, materials=[])

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"min_materials": 2, "max_materials": 5},
            )
            validator = MaterialCountValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert "Too few" in result.message

    def test_too_many_materials(self):
        """Test asset with too many materials."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            materials = [{"name": f"mat_{i}"} for i in range(10)]
            create_minimal_glb(glb_path, materials=materials)

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"min_materials": 1, "max_materials": 3},
            )
            validator = MaterialCountValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert "Too many" in result.message


class TestGodotMarkerValidator:
    """Tests for GodotMarkerValidator."""

    def test_valid_markers(self):
        """Test asset with valid Godot markers."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            nodes = [
                {"name": "Root", "mesh": 0},
                {"name": "SPAWN_PLAYER"},
                {"name": "COLLIDER_BOX"},
                {"name": "TRIGGER_ENTRANCE"},
            ]
            create_minimal_glb(glb_path, nodes=nodes)

            config = ValidatorConfig(name="test", type="custom")
            validator = GodotMarkerValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert "SPAWN_PLAYER" in result.details["markers_found"]

    def test_missing_spawn(self):
        """Test asset missing spawn point."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            nodes = [
                {"name": "Root", "mesh": 0},
                {"name": "COLLIDER_BOX"},
            ]
            create_minimal_glb(glb_path, nodes=nodes)

            config = ValidatorConfig(name="test", type="custom")
            validator = GodotMarkerValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            # Should be penalized but might still pass
            assert "Missing spawn" in result.message
            assert result.score < 1.0

    def test_missing_colliders(self):
        """Test asset missing colliders."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            nodes = [
                {"name": "Root", "mesh": 0},
                {"name": "SPAWN_PLAYER"},
            ]
            create_minimal_glb(glb_path, nodes=nodes)

            config = ValidatorConfig(name="test", type="custom")
            validator = GodotMarkerValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "Missing colliders" in result.message
            assert result.score < 1.0


class TestTextureResolutionValidator:
    """Tests for TextureResolutionValidator."""

    def test_textures_in_glb(self):
        """Test textures embedded in GLB."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            images = [
                {"uri": "diffuse.png"},
                {"uri": "normal.png"},
            ]
            create_minimal_glb(glb_path, images=images)

            config = ValidatorConfig(name="test", type="custom", path="textures")
            validator = TextureResolutionValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            # Should find textures in GLB
            assert "2 textures" in result.message or result.passed

    def test_no_textures(self):
        """Test asset with no textures."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"
            create_minimal_glb(glb_path, images=[])

            config = ValidatorConfig(name="test", type="custom", path="textures")
            validator = TextureResolutionValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False or result.score < 1.0


class TestUVMappingValidator:
    """Tests for UVMappingValidator."""

    def test_all_meshes_have_uvs(self):
        """Test all meshes have UV coordinates."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            meshes = [
                {
                    "name": "Mesh1",
                    "primitives": [
                        {"attributes": {"POSITION": 0, "TEXCOORD_0": 1}}
                    ],
                },
                {
                    "name": "Mesh2",
                    "primitives": [
                        {"attributes": {"POSITION": 0, "TEXCOORD_0": 1}}
                    ],
                },
            ]
            create_minimal_glb(glb_path, meshes=meshes)

            config = ValidatorConfig(name="test", type="custom")
            validator = UVMappingValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert result.details["uv_coverage"] == 1.0

    def test_missing_uvs(self):
        """Test mesh without UV coordinates."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            glb_path = workdir / "output.glb"

            meshes = [
                {
                    "name": "Mesh1",
                    "primitives": [
                        {"attributes": {"POSITION": 0}}  # No TEXCOORD_0
                    ],
                },
            ]
            create_minimal_glb(glb_path, meshes=meshes)

            config = ValidatorConfig(name="test", type="custom")
            validator = UVMappingValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert result.details["uv_coverage"] == 0.0


class TestCompareAssets:
    """Tests for compare_assets function."""

    def test_identical_assets(self):
        """Test comparing identical assets."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            asset_a = workdir / "a.glb"
            asset_b = workdir / "b.glb"

            materials = [{"name": "wood"}]
            nodes = [{"name": "Root"}]

            create_minimal_glb(asset_a, materials=materials, nodes=nodes)
            create_minimal_glb(asset_b, materials=materials, nodes=nodes)

            result = compare_assets(asset_a, asset_b)

            assert result.similarity_score > 0.8
            assert result.structure_match is True

    def test_different_materials(self):
        """Test comparing assets with different materials."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            asset_a = workdir / "a.glb"
            asset_b = workdir / "b.glb"

            create_minimal_glb(asset_a, materials=[{"name": "wood"}])
            create_minimal_glb(asset_b, materials=[{"name": "wood"}, {"name": "metal"}])

            result = compare_assets(asset_a, asset_b)

            assert result.material_count_diff == 1
            assert result.similarity_score < 1.0

    def test_different_nodes(self):
        """Test comparing assets with different node structure."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            asset_a = workdir / "a.glb"
            asset_b = workdir / "b.glb"

            create_minimal_glb(asset_a, nodes=[{"name": "Root"}])
            create_minimal_glb(asset_b, nodes=[{"name": "Different"}])

            result = compare_assets(asset_a, asset_b)

            assert result.structure_match is False

    def test_missing_file(self):
        """Test comparing when file is missing."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            asset_a = workdir / "a.glb"
            asset_b = workdir / "missing.glb"

            create_minimal_glb(asset_a)

            result = compare_assets(asset_a, asset_b)

            assert result.similarity_score == 0.0
            assert "error" in result.details
