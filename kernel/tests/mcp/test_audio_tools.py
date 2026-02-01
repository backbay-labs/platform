"""Tests for MCP audio tools."""

from __future__ import annotations

import pytest

# Check for numpy - required for audio tools
try:
    import numpy as np
    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False

pytestmark = pytest.mark.skipif(not NUMPY_AVAILABLE, reason="numpy required")


@pytest.fixture
def audio_provider():
    """Create an AudioToolProvider instance."""
    from cyntra.infra.mcp.audio_tools import AudioToolProvider
    return AudioToolProvider()


@pytest.fixture
def audio_session():
    """Create a fresh audio session."""
    from cyntra.infra.mcp.audio_tools import AudioSession
    return AudioSession()


class TestAudioToolProvider:
    """Tests for AudioToolProvider."""

    def test_provider_available(self, audio_provider):
        """Provider should be available when numpy is present."""
        assert audio_provider.available is True

    def test_tools_registered(self, audio_provider):
        """All tools should be registered."""
        tool_names = audio_provider.get_tool_names()

        # Orchestrator tools
        assert "audio_orchestrator_load_cue" in tool_names
        assert "audio_orchestrator_set_intensity" in tool_names
        assert "audio_orchestrator_set_state" in tool_names
        assert "audio_orchestrator_trigger_stinger" in tool_names
        assert "audio_orchestrator_status" in tool_names

        # Spatial tools
        assert "audio_spatial_add_source" in tool_names
        assert "audio_spatial_update_source" in tool_names
        assert "audio_spatial_set_listener" in tool_names
        assert "audio_spatial_set_room" in tool_names
        assert "audio_spatial_status" in tool_names

        # Master tools
        assert "audio_master_measure" in tool_names
        assert "audio_master_normalize" in tool_names
        assert "audio_master_limit" in tool_names
        assert "audio_master_compress" in tool_names
        assert "audio_master_status" in tool_names

        # Theory tools
        assert "audio_theory_chord" in tool_names
        assert "audio_theory_progression" in tool_names
        assert "audio_theory_suggest" in tool_names
        assert "audio_theory_tension" in tool_names
        assert "audio_theory_leitmotif" in tool_names

        # Buffer tools
        assert "audio_buffer_load" in tool_names
        assert "audio_buffer_save" in tool_names
        assert "audio_buffer_list" in tool_names

    def test_tool_count(self, audio_provider):
        """Should have 23 audio tools."""
        assert len(audio_provider.get_tool_names()) == 23

    def test_get_unknown_tool(self, audio_provider):
        """Getting unknown tool returns None."""
        assert audio_provider.get_tool("nonexistent") is None


class TestAudioSession:
    """Tests for AudioSession state management."""

    def test_session_initialization(self, audio_session):
        """Session should initialize with default components."""
        assert audio_session.sample_rate == 44100
        assert audio_session.orchestrator is not None
        assert audio_session.spatial_mix is not None
        assert audio_session.master is not None
        assert audio_session.leitmotif_manager is not None
        # ProgressionGenerator is created per-request (requires Scale)

    def test_buffer_storage(self, audio_session):
        """Session should store and retrieve buffers."""
        audio = np.zeros(44100, dtype=np.float32)
        audio_session.store_buffer("test", audio)

        retrieved = audio_session.get_buffer("test")
        assert retrieved is not None
        assert np.array_equal(retrieved, audio)

    def test_buffer_list(self, audio_session):
        """Session should list stored buffers."""
        audio_session.store_buffer("buf1", np.zeros(100))
        audio_session.store_buffer("buf2", np.zeros(200))

        names = audio_session.list_buffers()
        assert "buf1" in names
        assert "buf2" in names

    def test_get_nonexistent_buffer(self, audio_session):
        """Getting nonexistent buffer returns None."""
        assert audio_session.get_buffer("nonexistent") is None


class TestOrchestratorTools:
    """Tests for orchestrator tool handlers."""

    @pytest.mark.asyncio
    async def test_load_cue(self):
        """Should load an adaptive music cue."""
        from cyntra.infra.mcp.audio_tools import orchestrator_load_cue

        result = await orchestrator_load_cue(
            cue_id="test_cue",
            name="Test Cue",
            bpm=120.0,
            stems=[
                {"id": "drums", "category": "percussion", "intensity_min": 0.0, "intensity_max": 1.0}
            ],
        )

        assert result["success"] is True
        assert result["cue_id"] == "test_cue"
        assert result["bpm"] == 120.0
        assert result["stems"] == 1

    @pytest.mark.asyncio
    async def test_set_intensity(self):
        """Should set music intensity."""
        from cyntra.infra.mcp.audio_tools import orchestrator_set_intensity

        result = await orchestrator_set_intensity(0.75)

        assert result["success"] is True
        assert result["intensity"] == 0.75

    @pytest.mark.asyncio
    async def test_set_state(self):
        """Should set music state (force=True to bypass transition rules)."""
        from cyntra.infra.mcp.audio_tools import orchestrator_set_state

        # Use force=True to bypass state machine transition rules
        result = await orchestrator_set_state("combat", force=True)

        assert result["success"] is True
        assert result["current_state"] == "combat"

    @pytest.mark.asyncio
    async def test_set_invalid_state(self):
        """Should reject invalid state."""
        from cyntra.infra.mcp.audio_tools import orchestrator_set_state

        result = await orchestrator_set_state("invalid_state")

        assert result["success"] is False
        assert "Invalid state" in result["error"]

    @pytest.mark.asyncio
    async def test_get_status(self):
        """Should get orchestrator status."""
        from cyntra.infra.mcp.audio_tools import orchestrator_get_status

        result = await orchestrator_get_status()

        assert isinstance(result, dict)
        assert "intensity" in result


class TestSpatialTools:
    """Tests for spatial audio tool handlers."""

    @pytest.mark.asyncio
    async def test_add_source(self):
        """Should add a 3D audio source."""
        from cyntra.infra.mcp.audio_tools import spatial_add_source

        result = await spatial_add_source(
            source_id="footsteps",
            position=[1.0, 0.0, 2.0],
            volume=0.8,
        )

        assert result["success"] is True
        assert result["source_id"] == "footsteps"
        assert result["position"] == [1.0, 0.0, 2.0]

    @pytest.mark.asyncio
    async def test_set_listener(self):
        """Should set listener position."""
        from cyntra.infra.mcp.audio_tools import spatial_set_listener

        result = await spatial_set_listener(
            position=[0.0, 1.7, 0.0],
            forward=[0.0, 0.0, 1.0],
        )

        assert result["success"] is True
        assert result["position"] == [0.0, 1.7, 0.0]

    @pytest.mark.asyncio
    async def test_set_room(self):
        """Should configure room acoustics."""
        from cyntra.infra.mcp.audio_tools import spatial_set_room

        result = await spatial_set_room(
            room_id="hall",
            shape="rectangular",
            width=20.0,
            height=5.0,
            depth=30.0,
            reverb_time=2.0,
        )

        assert result["success"] is True
        assert result["room_id"] == "hall"

    @pytest.mark.asyncio
    async def test_get_status(self):
        """Should get spatial mix status."""
        from cyntra.infra.mcp.audio_tools import spatial_get_status

        result = await spatial_get_status()

        assert isinstance(result, dict)


class TestMasterTools:
    """Tests for mastering tool handlers."""

    @pytest.fixture
    def test_buffer_name(self):
        """Create a test buffer."""
        from cyntra.infra.mcp.audio_tools import get_session
        session = get_session()

        # Create 1 second of sine wave
        t = np.linspace(0, 1, 44100)
        audio = np.sin(2 * np.pi * 440 * t).astype(np.float32) * 0.5
        session.store_buffer("test_audio", audio)
        return "test_audio"

    @pytest.mark.asyncio
    async def test_measure_loudness(self, test_buffer_name):
        """Should measure loudness."""
        from cyntra.infra.mcp.audio_tools import master_measure_loudness

        result = await master_measure_loudness(test_buffer_name)

        assert result["success"] is True
        assert "integrated_lufs" in result
        assert isinstance(result["integrated_lufs"], float)

    @pytest.mark.asyncio
    async def test_measure_nonexistent_buffer(self):
        """Should fail for nonexistent buffer."""
        from cyntra.infra.mcp.audio_tools import master_measure_loudness

        result = await master_measure_loudness("nonexistent")

        assert result["success"] is False
        assert "not found" in result["error"]

    @pytest.mark.asyncio
    async def test_get_status(self):
        """Should get mastering status."""
        from cyntra.infra.mcp.audio_tools import master_get_status

        result = await master_get_status()

        assert isinstance(result, dict)


class TestTheoryTools:
    """Tests for music theory tool handlers."""

    @pytest.mark.asyncio
    async def test_create_chord(self):
        """Should create a chord."""
        from cyntra.infra.mcp.audio_tools import theory_create_chord

        result = await theory_create_chord("C", "major", octave=4)

        assert result["success"] is True
        assert result["root"] == "C"
        assert result["quality"] == "major"
        assert len(result["notes"]) >= 3

    @pytest.mark.asyncio
    async def test_create_progression(self):
        """Should create a chord progression."""
        from cyntra.infra.mcp.audio_tools import theory_create_progression

        result = await theory_create_progression(
            key_root="C",
            mode="major",
            numerals=["I", "V", "vi", "IV"],
        )

        assert result["success"] is True
        assert result["key"] == "C major"
        assert len(result["chords"]) == 4

    @pytest.mark.asyncio
    async def test_suggest_chord(self):
        """Should suggest next chords."""
        from cyntra.infra.mcp.audio_tools import theory_suggest_chord

        result = await theory_suggest_chord(
            current_root="G",
            current_quality="major",
            key_root="C",
            key_mode="major",
        )

        assert result["success"] is True
        assert len(result["suggestions"]) > 0

    @pytest.mark.asyncio
    async def test_create_tension_curve(self):
        """Should create a tension curve."""
        from cyntra.infra.mcp.audio_tools import theory_create_tension_curve

        result = await theory_create_tension_curve([
            {"time": 0.0, "tension": 0.2},
            {"time": 0.5, "tension": 0.8},
            {"time": 1.0, "tension": 0.3},
        ])

        assert result["success"] is True
        assert result["points"] == 3
        assert len(result["samples"]) == 11

    @pytest.mark.asyncio
    async def test_create_leitmotif(self):
        """Should create a leitmotif."""
        from cyntra.infra.mcp.audio_tools import theory_create_leitmotif

        result = await theory_create_leitmotif(
            name="hero",
            character_or_theme="Main Hero",
            root_notes=["C4", "E4", "G4", "C5"],
        )

        assert result["success"] is True
        assert result["name"] == "hero"
        assert result["entity"] == "Main Hero"


class TestBufferTools:
    """Tests for buffer management tools."""

    @pytest.mark.asyncio
    async def test_buffer_list_empty(self):
        """Should list buffers (may be empty initially)."""
        from cyntra.infra.mcp.audio_tools import buffer_list

        result = await buffer_list()

        assert result["success"] is True
        assert isinstance(result["buffers"], list)

    @pytest.mark.asyncio
    async def test_load_nonexistent_file(self):
        """Should fail for nonexistent file."""
        from cyntra.infra.mcp.audio_tools import buffer_load_wav

        result = await buffer_load_wav("/nonexistent/path.wav", "test")

        assert result["success"] is False


class TestToolExecution:
    """Tests for tool execution via provider."""

    @pytest.mark.asyncio
    async def test_execute_known_tool(self, audio_provider):
        """Should execute a known tool."""
        result = await audio_provider.execute_tool(
            "audio_theory_chord",
            {"root": "A", "quality": "minor"}
        )

        assert result["success"] is True
        assert result["root"] == "A"
        assert result["quality"] == "minor"

    @pytest.mark.asyncio
    async def test_execute_unknown_tool(self, audio_provider):
        """Should fail for unknown tool."""
        result = await audio_provider.execute_tool(
            "nonexistent_tool",
            {}
        )

        assert result["success"] is False
        assert "Unknown tool" in result["error"]
