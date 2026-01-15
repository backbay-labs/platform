"""
Tests for the Universe Development System pipeline.

Tests the full pipeline:
- Universe Bible loading
- Character Manager
- Shot Planner
- Episode Generator (mocked video generation)
- Video Consistency Critics
"""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

# Test data paths
SAMPLE_BIBLE_PATH = Path(__file__).parent.parent.parent.parent / "fab/universes/shadow_realm/bible.yaml"


class TestUniverseBible:
    """Test Universe Bible schema and loading."""

    def test_load_bible(self):
        """Test loading a universe bible from YAML."""
        from cyntra.eval.universe import load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        assert bible.name == "Shadow Realm"
        assert bible.version == "1.0.0"
        assert len(bible.characters) == 3
        assert len(bible.locations) == 4

    def test_get_character(self):
        """Test getting characters by ID and name."""
        from cyntra.eval.universe import load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        char = bible.get_character("kira_shadowbane")
        assert char is not None
        assert char.name == "Kira Shadowbane"
        assert char.role == "protagonist"
        assert char.physical.hair == "silver-white, long, flowing"

        char_by_name = bible.get_character_by_name("Finn Brightforge")
        assert char_by_name is not None
        assert char_by_name.id == "finn_brightforge"

    def test_get_location(self):
        """Test getting locations by ID."""
        from cyntra.eval.universe import load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        loc = bible.get_location("twilight_citadel")
        assert loc is not None
        assert loc.name == "The Twilight Citadel"
        assert "fortress" in loc.description.lower()

    def test_style_guide(self):
        """Test style guide prompt generation."""
        from cyntra.eval.universe import load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        suffix = bible.style.to_prompt_suffix()
        assert "dark fantasy" in suffix.lower()
        assert "chiaroscuro" in suffix.lower()

    def test_character_prompt(self):
        """Test character prompt generation."""
        from cyntra.eval.universe import load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        char = bible.get_character("kira_shadowbane")
        prompt = char.to_full_prompt()

        assert "Kira Shadowbane" in prompt
        assert "silver-white" in prompt
        assert "pale blue" in prompt

    def test_save_and_reload(self):
        """Test saving and reloading a bible."""
        from cyntra.eval.universe import load_bible, save_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        with tempfile.NamedTemporaryFile(suffix=".yaml", delete=False) as f:
            temp_path = Path(f.name)

        try:
            save_bible(bible, temp_path)
            reloaded = load_bible(temp_path)

            assert reloaded.name == bible.name
            assert len(reloaded.characters) == len(bible.characters)
            assert len(reloaded.locations) == len(bible.locations)
        finally:
            temp_path.unlink()


class TestShotPlanner:
    """Test Shot Planner functionality."""

    def test_shot_type_enum(self):
        """Test shot type enumeration."""
        from cyntra.eval.universe import ShotType

        assert ShotType.CLOSE_UP.value == "close_up"
        assert ShotType.EXTREME_WIDE.value == "extreme_wide"

    def test_camera_movement_enum(self):
        """Test camera movement enumeration."""
        from cyntra.eval.universe import CameraMovement

        assert CameraMovement.DOLLY_IN.value == "dolly_in"
        assert CameraMovement.STATIC.value == "static"

    def test_shot_to_video_prompt(self):
        """Test shot prompt generation."""
        from cyntra.eval.universe import Shot, ShotType, CameraMovement, load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        shot = Shot(
            shot_id="test_01",
            duration=3.0,
            description="Kira enters the citadel",
            characters=["kira_shadowbane"],
            location_id="twilight_citadel",
            shot_type=ShotType.WIDE,
            camera_movement=CameraMovement.DOLLY_IN,
            action="walking through massive gates",
            emotion="determined",
        )

        prompt = shot.to_video_prompt(bible)

        assert "Kira Shadowbane" in prompt
        assert "wide shot" in prompt.lower()
        assert "determined" in prompt.lower()

    def test_production_script_structure(self):
        """Test production script data structure."""
        from cyntra.eval.universe import ProductionScript, Scene, Shot, ShotType

        script = ProductionScript(
            title="Test Episode",
            logline="A test of the system",
            scenes=[
                Scene(
                    scene_id="scene_01",
                    title="Opening",
                    description="The hero arrives",
                    location_id="twilight_citadel",
                    shots=[
                        Shot(
                            shot_id="scene_01_shot_01",
                            duration=3.0,
                            description="Wide establishing shot",
                            shot_type=ShotType.EXTREME_WIDE,
                        ),
                        Shot(
                            shot_id="scene_01_shot_02",
                            duration=2.0,
                            description="Medium shot of hero",
                            shot_type=ShotType.MEDIUM,
                            characters=["kira_shadowbane"],
                        ),
                    ],
                ),
            ],
        )

        assert script.total_duration() == 5.0
        assert script.all_characters() == {"kira_shadowbane"}
        assert script.all_locations() == {"twilight_citadel"}

    def test_script_save_load(self):
        """Test script serialization."""
        from cyntra.eval.universe import (
            ProductionScript,
            Scene,
            Shot,
            ShotType,
            save_script,
            load_script,
        )

        script = ProductionScript(
            title="Test Script",
            logline="Testing save/load",
            scenes=[
                Scene(
                    scene_id="scene_01",
                    title="Test Scene",
                    description="A test",
                    location_id="test_loc",
                    shots=[
                        Shot(
                            shot_id="shot_01",
                            duration=3.0,
                            description="Test shot",
                            shot_type=ShotType.MEDIUM,
                        ),
                    ],
                ),
            ],
        )

        with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as f:
            temp_path = Path(f.name)

        try:
            save_script(script, temp_path)
            reloaded = load_script(temp_path)

            assert reloaded.title == script.title
            assert len(reloaded.scenes) == len(script.scenes)
            assert reloaded.scenes[0].shots[0].duration == 3.0
        finally:
            temp_path.unlink()


class TestShotPlannerGeneration:
    """Test Shot Planner LLM-based script generation (requires mocking)."""

    @pytest.mark.asyncio
    async def test_generate_script_mock(self):
        """Test script generation with mocked API."""
        from cyntra.eval.universe import ShotPlanner, load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)
        planner = ShotPlanner(bible=bible, openai_api_key="test-key")

        # Mock the HTTP response
        mock_response = {
            "choices": [
                {
                    "message": {
                        "content": json.dumps({
                            "title": "The Shadow's Edge",
                            "logline": "Kira confronts her past at the Twilight Citadel",
                            "style_notes": "Dark and atmospheric",
                            "scenes": [
                                {
                                    "scene_id": "scene_01",
                                    "title": "Arrival",
                                    "description": "Kira arrives at the citadel",
                                    "location_id": "twilight_citadel",
                                    "shots": [
                                        {
                                            "shot_id": "scene_01_shot_01",
                                            "duration": 4.0,
                                            "description": "Wide shot of citadel",
                                            "characters": [],
                                            "shot_type": "extreme_wide",
                                            "camera_movement": "static",
                                            "action": "Establishing the fortress",
                                            "emotion": "foreboding",
                                        },
                                        {
                                            "shot_id": "scene_01_shot_02",
                                            "duration": 3.0,
                                            "description": "Kira walking towards gates",
                                            "characters": ["kira_shadowbane"],
                                            "shot_type": "medium",
                                            "camera_movement": "dolly_in",
                                            "action": "Walking with purpose",
                                            "emotion": "determined",
                                        },
                                    ],
                                },
                            ],
                        })
                    }
                }
            ]
        }

        with patch.object(planner, "_ensure_client") as mock_client:
            mock_http = AsyncMock()
            mock_http.post = AsyncMock(return_value=MagicMock(
                raise_for_status=MagicMock(),
                json=MagicMock(return_value=mock_response),
            ))
            mock_client.return_value = mock_http

            script = await planner.generate_script(
                story_prompt="Kira returns to the Twilight Citadel to face Malachai",
                target_duration=60.0,
            )

            assert script.title == "The Shadow's Edge"
            assert len(script.scenes) == 1
            assert len(script.scenes[0].shots) == 2

        await planner.close()

    def test_validate_script(self):
        """Test script validation."""
        from cyntra.eval.universe import (
            ShotPlanner,
            ProductionScript,
            Scene,
            Shot,
            ShotType,
            load_bible,
        )

        bible = load_bible(SAMPLE_BIBLE_PATH)
        planner = ShotPlanner(bible=bible)

        # Valid script
        valid_script = ProductionScript(
            title="Valid",
            logline="Test",
            scenes=[
                Scene(
                    scene_id="s1",
                    title="Scene 1",
                    description="Test",
                    location_id="twilight_citadel",
                    shots=[
                        Shot(
                            shot_id="s1_sh1",
                            duration=3.0,
                            description="Test",
                            characters=["kira_shadowbane"],
                        ),
                    ],
                ),
            ],
        )
        issues = planner.validate_script(valid_script)
        assert len(issues) == 0

        # Invalid script with unknown character
        invalid_script = ProductionScript(
            title="Invalid",
            logline="Test",
            scenes=[
                Scene(
                    scene_id="s1",
                    title="Scene 1",
                    description="Test",
                    location_id="unknown_location",
                    shots=[
                        Shot(
                            shot_id="s1_sh1",
                            duration=0.5,  # Too short
                            description="Test",
                            characters=["unknown_character"],
                        ),
                    ],
                ),
            ],
        )
        issues = planner.validate_script(invalid_script)
        assert len(issues) > 0
        assert any("unknown_character" in issue.lower() for issue in issues)


class TestCharacterManager:
    """Test Character Manager functionality."""

    def test_character_sheet_dataclass(self):
        """Test CharacterSheet data structure."""
        from cyntra.eval.universe import CharacterSheet

        sheet = CharacterSheet(
            character_id="test",
            front_view=Path("/test/front.png"),
            side_view=Path("/test/side.png"),
        )

        images = sheet.all_images()
        assert len(images) == 2
        assert Path("/test/front.png") in images

    def test_get_reference_images(self):
        """Test getting character reference images."""
        from cyntra.eval.universe import CharacterManager, load_bible

        bible = load_bible(SAMPLE_BIBLE_PATH)

        with tempfile.TemporaryDirectory() as tmpdir:
            manager = CharacterManager(
                bible=bible,
                output_dir=Path(tmpdir),
            )

            # No references yet
            refs = manager.get_reference_images("kira_shadowbane")
            assert len(refs) == 0


class TestVideoConsistencyCritics:
    """Test video consistency critics (requires torch for full functionality)."""

    def test_critic_result_structure(self):
        """Test CriticResult data structure."""
        from cyntra.eval.critics import CriticResult

        result = CriticResult(
            critic_id="test_critic",
            passed=True,
            score=0.85,
            metrics={"test_metric": 0.9},
            issues=[],
            warnings=["Minor issue"],
        )

        result_dict = result.to_dict()
        assert result_dict["critic_id"] == "test_critic"
        assert result_dict["passed"] is True
        assert result_dict["score"] == 0.85

    @pytest.mark.skipif(
        not pytest.importorskip("torch", reason="torch not available"),
        reason="torch required for vision critics",
    )
    def test_motion_stability_critic(self):
        """Test motion stability critic with synthetic data."""
        from cyntra.eval.critics.video_consistency import MotionStabilityCritic
        import numpy as np
        from PIL import Image

        critic = MotionStabilityCritic()

        # Create temporary test frames
        with tempfile.TemporaryDirectory() as tmpdir:
            frames = []
            for i in range(10):
                # Create smooth gradient frames (low jitter)
                arr = np.zeros((64, 64, 3), dtype=np.uint8)
                arr[:, :, 0] = int(i * 25)  # Smooth red gradient
                img = Image.fromarray(arr)
                path = Path(tmpdir) / f"frame_{i:03d}.png"
                img.save(path)
                frames.append(path)

            result = critic.evaluate(frames)
            assert result.critic_id == "motion_stability_v001"
            assert result.score > 0.5  # Should be relatively stable


class TestEpisodeGenerator:
    """Test Episode Generator (with mocked video generation)."""

    def test_ltx2_config(self):
        """Test LTX2 configuration."""
        from cyntra.eval.universe import LTX2Config

        config = LTX2Config(
            width=768,
            height=512,
            num_frames=97,
            fps=24,
        )

        assert config.width == 768
        assert config.num_inference_steps == 8  # Default for distilled

    def test_generated_shot_dataclass(self):
        """Test GeneratedShot data structure."""
        from cyntra.eval.universe import GeneratedShot

        shot = GeneratedShot(
            shot_id="test_shot",
            video_path=Path("/test/video.mp4"),
            duration_seconds=3.0,
            success=True,
        )

        assert shot.shot_id == "test_shot"
        assert shot.success is True

    def test_generated_episode_dataclass(self):
        """Test GeneratedEpisode data structure."""
        from cyntra.eval.universe import GeneratedEpisode, GeneratedScene, GeneratedShot

        episode = GeneratedEpisode(
            title="Test Episode",
            scenes=[
                GeneratedScene(
                    scene_id="scene_01",
                    shots=[
                        GeneratedShot(
                            shot_id="shot_01",
                            duration_seconds=3.0,
                            success=True,
                        ),
                    ],
                    total_duration=3.0,
                    success=True,
                ),
            ],
            total_duration=3.0,
            success=True,
        )

        assert episode.title == "Test Episode"
        assert len(episode.scenes) == 1
        assert episode.success is True


class TestIntegration:
    """Integration tests for the full pipeline."""

    def test_bible_to_script_flow(self):
        """Test loading a bible and creating a valid script structure."""
        from cyntra.eval.universe import (
            load_bible,
            ShotPlanner,
            ProductionScript,
            Scene,
            Shot,
            ShotType,
            CameraMovement,
        )

        bible = load_bible(SAMPLE_BIBLE_PATH)

        # Manually create a script that references bible entities
        script = ProductionScript(
            title="Shadow's Return",
            logline="Kira faces her destiny",
            scenes=[
                Scene(
                    scene_id="scene_01",
                    title="The Citadel Gates",
                    description="Kira arrives at the Twilight Citadel",
                    location_id="twilight_citadel",
                    shots=[
                        Shot(
                            shot_id="s01_sh01",
                            duration=5.0,
                            description="Establishing shot of the citadel",
                            shot_type=ShotType.EXTREME_WIDE,
                            camera_movement=CameraMovement.STATIC,
                            emotion="ominous",
                        ),
                        Shot(
                            shot_id="s01_sh02",
                            duration=3.0,
                            description="Kira approaching the gates",
                            characters=["kira_shadowbane"],
                            shot_type=ShotType.FULL,
                            camera_movement=CameraMovement.DOLLY_IN,
                            action="walking with determination",
                            emotion="resolute",
                        ),
                    ],
                ),
                Scene(
                    scene_id="scene_02",
                    title="Confrontation",
                    description="Kira meets Malachai",
                    location_id="twilight_citadel",
                    bridge_from_previous=True,
                    shots=[
                        Shot(
                            shot_id="s02_sh01",
                            duration=4.0,
                            description="Malachai emerges from shadows",
                            characters=["malachai_the_forsaken"],
                            shot_type=ShotType.MEDIUM,
                            camera_movement=CameraMovement.JIB_UP,
                            action="materializing from darkness",
                            emotion="menacing",
                        ),
                    ],
                ),
            ],
        )

        # Validate the script
        planner = ShotPlanner(bible=bible)
        issues = planner.validate_script(script)

        # Should have no issues - all characters and locations exist
        assert len(issues) == 0

        # Generate prompts for each shot
        for scene in script.scenes:
            for shot in scene.shots:
                prompt = shot.to_video_prompt(bible)
                assert len(prompt) > 0
                # Check that style is included
                assert "dark fantasy" in prompt.lower() or "chiaroscuro" in prompt.lower()

    def test_cost_estimation(self):
        """Test cost estimation for script."""
        from cyntra.eval.universe import (
            load_bible,
            ShotPlanner,
            ProductionScript,
            Scene,
            Shot,
        )

        bible = load_bible(SAMPLE_BIBLE_PATH)
        planner = ShotPlanner(bible=bible)

        script = ProductionScript(
            title="Cost Test",
            logline="Testing costs",
            scenes=[
                Scene(
                    scene_id="s1",
                    title="Scene 1",
                    description="Test",
                    location_id="twilight_citadel",
                    shots=[
                        Shot(shot_id="sh1", duration=5.0, description="Shot 1"),
                        Shot(shot_id="sh2", duration=3.0, description="Shot 2"),
                        Shot(shot_id="sh3", duration=4.0, description="Shot 3"),
                    ],
                ),
            ],
        )

        costs = planner.estimate_generation_cost(script)

        assert costs["duration_seconds"] == 12.0
        assert costs["num_shots"] == 3
        assert costs["total"] > 0
        assert "video_generation" in costs
        assert "initial_frames" in costs
