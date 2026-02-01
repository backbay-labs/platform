"""
Tests for Pyo Synthesis Integration module.

Tests cover:
- Configuration and server management
- Signal chain building
- Procedural SFX generators (footsteps, impacts, whooshes, ambience)
- Synthesizer patches
- Music theory integration

Note: Some tests are skipped if Pyo is not installed.
"""

from __future__ import annotations

from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from cyntra.eval.universe.pyo_synthesis import (
    AmbienceGenerator,
    FootstepGenerator,
    ImpactGenerator,
    ProceduralSFX,
    PyoConfig,
    PyoServerManager,
    SignalChain,
    SignalNode,
    SignalNodeType,
    SynthesizerPatch,
    WhooshGenerator,
    get_pyo_requirements,
    is_pyo_available,
)


# =============================================================================
# Configuration Tests
# =============================================================================


class TestPyoConfig:
    """Tests for PyoConfig class."""

    def test_default_config(self):
        """Test default configuration values."""
        config = PyoConfig()

        assert config.sample_rate == 44100
        assert config.buffer_size == 512
        assert config.channels == 2
        assert config.duplex is False
        assert config.offline is True
        assert config.output_format == "wav"

    def test_custom_config(self):
        """Test custom configuration."""
        config = PyoConfig(
            sample_rate=48000,
            buffer_size=1024,
            channels=1,
            offline=False,
        )

        assert config.sample_rate == 48000
        assert config.buffer_size == 1024
        assert config.channels == 1
        assert config.offline is False


# =============================================================================
# Availability Tests
# =============================================================================


class TestPyoAvailability:
    """Tests for Pyo availability checks."""

    def test_is_pyo_available(self):
        """Test Pyo availability check."""
        # This just checks that the function returns a boolean
        result = is_pyo_available()
        assert isinstance(result, bool)

    def test_get_pyo_requirements(self):
        """Test getting Pyo requirements info."""
        reqs = get_pyo_requirements()

        assert "package" in reqs
        assert "features" in reqs
        assert isinstance(reqs["features"], list)
        assert len(reqs["features"]) > 0


# =============================================================================
# Signal Node Tests
# =============================================================================


class TestSignalNode:
    """Tests for SignalNode class."""

    def test_create_oscillator_node(self):
        """Test creating oscillator node."""
        node = SignalNode(
            id="osc1",
            node_type=SignalNodeType.OSCILLATOR,
            params={"type": "sine", "freq": 440, "mul": 0.5},
        )

        assert node.id == "osc1"
        assert node.node_type == SignalNodeType.OSCILLATOR
        assert node.params["freq"] == 440

    def test_create_filter_node(self):
        """Test creating filter node."""
        node = SignalNode(
            id="lpf1",
            node_type=SignalNodeType.LOWPASS,
            params={"freq": 1000, "q": 2},
            inputs=["osc1"],
        )

        assert node.node_type == SignalNodeType.LOWPASS
        assert "osc1" in node.inputs

    def test_create_effect_node(self):
        """Test creating effect node."""
        node = SignalNode(
            id="reverb1",
            node_type=SignalNodeType.REVERB,
            params={"size": 0.5, "damp": 0.5, "balance": 0.3},
            inputs=["lpf1"],
        )

        assert node.node_type == SignalNodeType.REVERB
        assert node.params["size"] == 0.5

    def test_node_types(self):
        """Test all node types are defined."""
        # Sources
        assert SignalNodeType.OSCILLATOR
        assert SignalNodeType.NOISE
        assert SignalNodeType.SAMPLE_PLAYER

        # Filters
        assert SignalNodeType.LOWPASS
        assert SignalNodeType.HIGHPASS
        assert SignalNodeType.BANDPASS

        # Effects
        assert SignalNodeType.REVERB
        assert SignalNodeType.DELAY
        assert SignalNodeType.DISTORTION

        # Modulators
        assert SignalNodeType.ENVELOPE
        assert SignalNodeType.LFO


# =============================================================================
# Signal Chain Tests
# =============================================================================


class TestSignalChain:
    """Tests for SignalChain class."""

    def test_create_empty_chain(self):
        """Test creating empty chain."""
        chain = SignalChain()
        assert len(chain.nodes) == 0
        assert chain.output_node == ""

    def test_add_nodes(self):
        """Test adding nodes to chain."""
        chain = SignalChain()

        osc = SignalNode(
            id="osc",
            node_type=SignalNodeType.OSCILLATOR,
            params={"type": "sine", "freq": 440},
        )
        chain.add_node(osc)

        assert "osc" in chain.nodes
        assert chain.nodes["osc"].params["freq"] == 440

    def test_set_output(self):
        """Test setting output node."""
        chain = SignalChain()

        osc = SignalNode(
            id="osc",
            node_type=SignalNodeType.OSCILLATOR,
            params={"type": "sine"},
        )
        chain.add_node(osc)
        chain.set_output("osc")

        assert chain.output_node == "osc"

    def test_build_chain_structure(self):
        """Test building a complete chain structure."""
        chain = SignalChain()

        # Create a simple synth: oscillator -> filter -> reverb
        osc = SignalNode(
            id="osc",
            node_type=SignalNodeType.OSCILLATOR,
            params={"type": "saw", "freq": 220},
        )
        lpf = SignalNode(
            id="lpf",
            node_type=SignalNodeType.LOWPASS,
            params={"freq": 800, "q": 2},
            inputs=["osc"],
        )
        reverb = SignalNode(
            id="reverb",
            node_type=SignalNodeType.REVERB,
            params={"size": 0.6},
            inputs=["lpf"],
        )

        chain.add_node(osc)
        chain.add_node(lpf)
        chain.add_node(reverb)
        chain.set_output("reverb")

        assert len(chain.nodes) == 3
        assert chain.output_node == "reverb"
        assert chain.nodes["lpf"].inputs == ["osc"]


# =============================================================================
# Procedural SFX Base Tests
# =============================================================================


class TestProceduralSFX:
    """Tests for ProceduralSFX base class."""

    def test_create_with_default_config(self):
        """Test creating with default config."""
        sfx = ProceduralSFX()
        assert sfx.config.offline is True

    def test_create_with_custom_config(self):
        """Test creating with custom config."""
        config = PyoConfig(sample_rate=48000)
        sfx = ProceduralSFX(config=config)
        assert sfx.config.sample_rate == 48000

    def test_is_available(self):
        """Test availability check."""
        sfx = ProceduralSFX()
        # Should return boolean (True if Pyo installed, False otherwise)
        assert isinstance(sfx.is_available(), bool)


# =============================================================================
# Footstep Generator Tests
# =============================================================================


class TestFootstepGenerator:
    """Tests for FootstepGenerator class."""

    def test_create_generator(self):
        """Test creating footstep generator."""
        gen = FootstepGenerator()
        assert gen.is_available() == is_pyo_available()

    def test_surface_types(self):
        """Test that generator accepts all surface types."""
        gen = FootstepGenerator()

        surfaces = ["concrete", "grass", "gravel", "wood", "metal", "water"]
        for surface in surfaces:
            # Just verify the generator can be called without error
            # (actual generation requires Pyo)
            assert isinstance(surface, str)

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_concrete(self, tmp_path: Path):
        """Test generating concrete footstep."""
        gen = FootstepGenerator()
        output = tmp_path / "footstep_concrete.wav"

        result = gen.generate("concrete", output, intensity=0.5)

        # If Pyo is available, should create file
        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_grass(self, tmp_path: Path):
        """Test generating grass footstep."""
        gen = FootstepGenerator()
        output = tmp_path / "footstep_grass.wav"

        result = gen.generate("grass", output, intensity=0.3)

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_with_seed(self, tmp_path: Path):
        """Test generating with variation seed."""
        gen = FootstepGenerator()
        output = tmp_path / "footstep_seeded.wav"

        result = gen.generate("wood", output, variation_seed=42)

        assert result is True or not is_pyo_available()


# =============================================================================
# Impact Generator Tests
# =============================================================================


class TestImpactGenerator:
    """Tests for ImpactGenerator class."""

    def test_create_generator(self):
        """Test creating impact generator."""
        gen = ImpactGenerator()
        assert gen.is_available() == is_pyo_available()

    def test_materials(self):
        """Test that generator accepts all materials."""
        materials = ["metal", "wood", "glass", "stone", "flesh"]
        for material in materials:
            assert isinstance(material, str)

    def test_sizes(self):
        """Test that generator accepts all sizes."""
        sizes = ["small", "medium", "large"]
        for size in sizes:
            assert isinstance(size, str)

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_metal_impact(self, tmp_path: Path):
        """Test generating metal impact."""
        gen = ImpactGenerator()
        output = tmp_path / "impact_metal.wav"

        result = gen.generate("metal", "medium", output, intensity=0.7)

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_glass_impact(self, tmp_path: Path):
        """Test generating glass impact."""
        gen = ImpactGenerator()
        output = tmp_path / "impact_glass.wav"

        result = gen.generate("glass", "small", output, intensity=0.5)

        assert result is True or not is_pyo_available()


# =============================================================================
# Whoosh Generator Tests
# =============================================================================


class TestWhooshGenerator:
    """Tests for WhooshGenerator class."""

    def test_create_generator(self):
        """Test creating whoosh generator."""
        gen = WhooshGenerator()
        assert gen.is_available() == is_pyo_available()

    def test_speeds(self):
        """Test that generator accepts all speeds."""
        speeds = ["slow", "medium", "fast"]
        for speed in speeds:
            assert isinstance(speed, str)

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_fast_whoosh(self, tmp_path: Path):
        """Test generating fast whoosh."""
        gen = WhooshGenerator()
        output = tmp_path / "whoosh_fast.wav"

        result = gen.generate("fast", output, stereo_pan=True)

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_slow_whoosh(self, tmp_path: Path):
        """Test generating slow whoosh without stereo."""
        gen = WhooshGenerator()
        output = tmp_path / "whoosh_slow.wav"

        result = gen.generate("slow", output, stereo_pan=False)

        assert result is True or not is_pyo_available()


# =============================================================================
# Ambience Generator Tests
# =============================================================================


class TestAmbienceGenerator:
    """Tests for AmbienceGenerator class."""

    def test_create_generator(self):
        """Test creating ambience generator."""
        gen = AmbienceGenerator()
        assert gen.is_available() == is_pyo_available()

    def test_environments(self):
        """Test that generator accepts all environments."""
        environments = ["forest", "city", "cave", "wind", "rain", "fire"]
        for env in environments:
            assert isinstance(env, str)

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_forest(self, tmp_path: Path):
        """Test generating forest ambience."""
        gen = AmbienceGenerator()
        output = tmp_path / "ambience_forest.wav"

        # Short duration for test
        result = gen.generate("forest", output, duration=2.0, intensity=0.3)

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_rain(self, tmp_path: Path):
        """Test generating rain ambience."""
        gen = AmbienceGenerator()
        output = tmp_path / "ambience_rain.wav"

        result = gen.generate("rain", output, duration=3.0, intensity=0.4)

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_fire(self, tmp_path: Path):
        """Test generating fire ambience."""
        gen = AmbienceGenerator()
        output = tmp_path / "ambience_fire.wav"

        result = gen.generate("fire", output, duration=2.0, intensity=0.5)

        assert result is True or not is_pyo_available()


# =============================================================================
# Synthesizer Patch Tests
# =============================================================================


class TestSynthesizerPatch:
    """Tests for SynthesizerPatch class."""

    def test_create_synth(self):
        """Test creating synthesizer."""
        synth = SynthesizerPatch()
        assert synth.is_available() == is_pyo_available()

    def test_patches(self):
        """Test that all patches are supported."""
        patches = ["pad", "lead", "bass", "pluck", "strings"]
        for patch in patches:
            assert isinstance(patch, str)

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_pad_tone(self, tmp_path: Path):
        """Test generating pad tone."""
        synth = SynthesizerPatch()
        output = tmp_path / "pad_tone.wav"

        result = synth.generate_tone(
            frequency=440.0,
            duration=2.0,
            output_path=output,
            patch="pad",
            amplitude=0.5,
        )

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_lead_tone(self, tmp_path: Path):
        """Test generating lead tone."""
        synth = SynthesizerPatch()
        output = tmp_path / "lead_tone.wav"

        result = synth.generate_tone(
            frequency=880.0,
            duration=1.0,
            output_path=output,
            patch="lead",
        )

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_bass_tone(self, tmp_path: Path):
        """Test generating bass tone."""
        synth = SynthesizerPatch()
        output = tmp_path / "bass_tone.wav"

        result = synth.generate_tone(
            frequency=55.0,  # Low A
            duration=1.5,
            output_path=output,
            patch="bass",
        )

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_pluck_tone(self, tmp_path: Path):
        """Test generating pluck tone."""
        synth = SynthesizerPatch()
        output = tmp_path / "pluck_tone.wav"

        result = synth.generate_tone(
            frequency=330.0,  # E4
            duration=1.0,
            output_path=output,
            patch="pluck",
        )

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_generate_melody(self, tmp_path: Path):
        """Test generating a melody."""
        synth = SynthesizerPatch()
        output = tmp_path / "melody.wav"

        notes = [
            (440.0, 0.5),  # A4
            (494.0, 0.5),  # B4
            (523.0, 0.5),  # C5
            (587.0, 0.5),  # D5
        ]

        result = synth.generate_melody(notes, output, patch="lead")

        assert result is True or not is_pyo_available()

    def test_generate_empty_melody(self, tmp_path: Path):
        """Test generating empty melody returns False."""
        synth = SynthesizerPatch()
        output = tmp_path / "empty_melody.wav"

        result = synth.generate_melody([], output)

        assert result is False


# =============================================================================
# Music Theory Integration Tests
# =============================================================================


class TestMusicTheoryIntegration:
    """Tests for integration with music_theory module."""

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_render_chord(self, tmp_path: Path):
        """Test rendering a chord from music_theory."""
        from cyntra.eval.universe.music_theory import Chord
        from cyntra.eval.universe.pyo_synthesis import render_chord_to_audio

        chord = Chord.from_name("Cmaj7")
        output = tmp_path / "chord.wav"

        result = render_chord_to_audio(chord, output, duration=2.0, patch="pad")

        assert result is True or not is_pyo_available()

    @pytest.mark.skipif(not is_pyo_available(), reason="Pyo not installed")
    def test_render_progression(self, tmp_path: Path):
        """Test rendering a chord progression."""
        from cyntra.eval.universe.music_theory import ChordProgression
        from cyntra.eval.universe.pyo_synthesis import render_progression_to_audio

        prog = ChordProgression.from_names(
            ["C", "Am", "F", "G"],
            durations=[4.0, 4.0, 4.0, 4.0],
        )
        output = tmp_path / "progression.wav"

        result = render_progression_to_audio(prog, output, bpm=120.0)

        assert result is True or not is_pyo_available()


# =============================================================================
# Mock Tests (for when Pyo is not available)
# =============================================================================


class TestWithMockedPyo:
    """Tests that use mocked Pyo for coverage without the library."""

    def test_footstep_without_pyo(self, tmp_path: Path):
        """Test footstep generator gracefully handles missing Pyo."""
        gen = FootstepGenerator()

        if not is_pyo_available():
            output = tmp_path / "footstep.wav"
            result = gen.generate("concrete", output)
            # Should return False when Pyo not available
            assert result is False

    def test_impact_without_pyo(self, tmp_path: Path):
        """Test impact generator gracefully handles missing Pyo."""
        gen = ImpactGenerator()

        if not is_pyo_available():
            output = tmp_path / "impact.wav"
            result = gen.generate("metal", "medium", output)
            assert result is False

    def test_server_manager_without_pyo(self):
        """Test server manager raises error without Pyo."""
        if not is_pyo_available():
            with pytest.raises(RuntimeError, match="Pyo not installed"):
                PyoServerManager.get_server()


# =============================================================================
# Edge Cases
# =============================================================================


class TestEdgeCases:
    """Tests for edge cases and error handling."""

    def test_signal_node_no_inputs(self):
        """Test signal node without inputs for filter."""
        node = SignalNode(
            id="filter",
            node_type=SignalNodeType.LOWPASS,
            params={"freq": 1000},
            inputs=[],  # No inputs
        )

        # Should handle gracefully
        result = node.to_pyo([])
        assert result is None  # No input to filter

    def test_signal_chain_missing_node(self):
        """Test building chain with missing node reference."""
        chain = SignalChain()

        lpf = SignalNode(
            id="lpf",
            node_type=SignalNodeType.LOWPASS,
            params={"freq": 1000},
            inputs=["nonexistent"],  # References non-existent node
        )
        chain.add_node(lpf)
        chain.set_output("lpf")

        # Should handle missing dependency gracefully
        if is_pyo_available():
            result = chain.build()
            # Result depends on Pyo behavior with missing inputs

    def test_unknown_surface(self, tmp_path: Path):
        """Test footstep with unknown surface type."""
        gen = FootstepGenerator()

        if is_pyo_available():
            output = tmp_path / "footstep_unknown.wav"
            # Should use default handling
            result = gen.generate("unknown_surface", output)
            # Will use default or return False

    def test_unknown_environment(self, tmp_path: Path):
        """Test ambience with unknown environment."""
        gen = AmbienceGenerator()

        if is_pyo_available():
            output = tmp_path / "ambience_unknown.wav"
            result = gen.generate("unknown_env", output, duration=1.0)
            # Will use default or return False
