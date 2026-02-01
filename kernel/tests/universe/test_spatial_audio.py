"""
Tests for the SpatialAudioMix module - 3D audio and spatialization.

Tests cover:
- Vector3 and Quaternion math
- AudioSource distance attenuation
- HRTFProcessor ITD/ILD calculations
- AmbisonicsEncoder/Decoder
- StereoPanner
- ConvolutionReverb
- SpatialAudioMix orchestration
"""

from __future__ import annotations

import math
import tempfile
from pathlib import Path

import pytest

from cyntra.eval.universe.spatial_audio import (
    AmbisonicsDecoder,
    AmbisonicsEncoder,
    AudioSource,
    ConvolutionReverb,
    DistanceModel,
    HRTFProcessor,
    Listener,
    Quaternion,
    RoomAcoustics,
    RoomShape,
    SpatialAudioMix,
    SpatializationMode,
    SpatialMixConfig,
    StereoPanner,
    SurfaceMaterial,
    Vector3,
    create_spatial_mix,
    encode_to_ambisonics,
    pan_mono_to_stereo,
)

# Check for numpy availability
try:
    import numpy as np
    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None


# =============================================================================
# Vector3 Tests
# =============================================================================


class TestVector3:
    """Tests for Vector3 3D math."""

    def test_create_vector(self):
        """Test creating a vector."""
        v = Vector3(1.0, 2.0, 3.0)
        assert v.x == 1.0
        assert v.y == 2.0
        assert v.z == 3.0

    def test_default_vector(self):
        """Test default vector is origin."""
        v = Vector3()
        assert v.x == 0.0
        assert v.y == 0.0
        assert v.z == 0.0

    def test_vector_addition(self):
        """Test vector addition."""
        a = Vector3(1, 2, 3)
        b = Vector3(4, 5, 6)
        c = a + b
        assert c.x == 5
        assert c.y == 7
        assert c.z == 9

    def test_vector_subtraction(self):
        """Test vector subtraction."""
        a = Vector3(5, 7, 9)
        b = Vector3(1, 2, 3)
        c = a - b
        assert c.x == 4
        assert c.y == 5
        assert c.z == 6

    def test_vector_scalar_multiplication(self):
        """Test scalar multiplication."""
        v = Vector3(1, 2, 3)
        result = v * 2
        assert result.x == 2
        assert result.y == 4
        assert result.z == 6

    def test_magnitude(self):
        """Test vector magnitude."""
        v = Vector3(3, 4, 0)
        assert v.magnitude() == 5.0

    def test_magnitude_3d(self):
        """Test 3D vector magnitude."""
        v = Vector3(1, 2, 2)
        assert v.magnitude() == 3.0

    def test_normalized(self):
        """Test vector normalization."""
        v = Vector3(3, 4, 0)
        n = v.normalized()
        assert n.magnitude() == pytest.approx(1.0)
        assert n.x == pytest.approx(0.6)
        assert n.y == pytest.approx(0.8)

    def test_normalized_zero_vector(self):
        """Test normalizing zero vector."""
        v = Vector3(0, 0, 0)
        n = v.normalized()
        assert n.magnitude() == 0.0

    def test_dot_product(self):
        """Test dot product."""
        a = Vector3(1, 2, 3)
        b = Vector3(4, 5, 6)
        assert a.dot(b) == 32  # 1*4 + 2*5 + 3*6

    def test_cross_product(self):
        """Test cross product."""
        x = Vector3(1, 0, 0)
        y = Vector3(0, 1, 0)
        z = x.cross(y)
        assert z.x == pytest.approx(0)
        assert z.y == pytest.approx(0)
        assert z.z == pytest.approx(1)

    def test_distance_to(self):
        """Test distance between points."""
        a = Vector3(0, 0, 0)
        b = Vector3(3, 4, 0)
        assert a.distance_to(b) == 5.0

    def test_to_tuple(self):
        """Test conversion to tuple."""
        v = Vector3(1, 2, 3)
        assert v.to_tuple() == (1, 2, 3)

    def test_to_spherical(self):
        """Test conversion to spherical coordinates."""
        # Point on positive X axis
        v = Vector3(1, 0, 0)
        azi, elev, dist = v.to_spherical()
        assert azi == pytest.approx(math.pi / 2)  # 90 degrees
        assert elev == pytest.approx(0)
        assert dist == pytest.approx(1)

    def test_to_spherical_front(self):
        """Test spherical for point in front."""
        v = Vector3(0, 0, 1)
        azi, elev, dist = v.to_spherical()
        assert azi == pytest.approx(0)  # Front
        assert elev == pytest.approx(0)
        assert dist == pytest.approx(1)

    def test_to_spherical_up(self):
        """Test spherical for point above."""
        v = Vector3(0, 1, 0)
        azi, elev, dist = v.to_spherical()
        assert elev == pytest.approx(math.pi / 2)  # 90 degrees up
        assert dist == pytest.approx(1)

    def test_from_spherical(self):
        """Test creating from spherical coordinates."""
        v = Vector3.from_spherical(0, 0, 1)  # Front, distance 1
        assert v.z == pytest.approx(1)
        assert v.x == pytest.approx(0)
        assert v.y == pytest.approx(0)

    def test_spherical_roundtrip(self):
        """Test spherical conversion roundtrip."""
        original = Vector3(1, 2, 3)
        azi, elev, dist = original.to_spherical()
        recovered = Vector3.from_spherical(azi, elev, dist)
        assert recovered.x == pytest.approx(original.x, abs=0.01)
        assert recovered.y == pytest.approx(original.y, abs=0.01)
        assert recovered.z == pytest.approx(original.z, abs=0.01)


# =============================================================================
# Quaternion Tests
# =============================================================================


class TestQuaternion:
    """Tests for Quaternion orientation."""

    def test_create_identity(self):
        """Test creating identity quaternion."""
        q = Quaternion()
        assert q.w == 1.0
        assert q.x == 0.0
        assert q.y == 0.0
        assert q.z == 0.0

    def test_forward_direction(self):
        """Test forward direction of identity quaternion."""
        q = Quaternion()
        forward = q.forward()
        assert forward.z == pytest.approx(1.0)

    def test_up_direction(self):
        """Test up direction of identity quaternion."""
        q = Quaternion()
        up = q.up()
        assert up.y == pytest.approx(1.0)

    def test_right_direction(self):
        """Test right direction of identity quaternion."""
        q = Quaternion()
        right = q.right()
        assert right.x == pytest.approx(1.0)

    def test_from_euler(self):
        """Test creating from Euler angles."""
        # Test that from_euler creates a valid quaternion
        q = Quaternion.from_euler(math.pi / 4, 0, 0)  # 45 degree yaw

        # Should be a unit quaternion (approximately)
        magnitude = math.sqrt(q.w ** 2 + q.x ** 2 + q.y ** 2 + q.z ** 2)
        assert magnitude == pytest.approx(1.0, abs=0.01)

        # Should not be identity (some rotation happened)
        assert not (q.w == 1.0 and q.x == 0.0 and q.y == 0.0 and q.z == 0.0)


# =============================================================================
# AudioSource Tests
# =============================================================================


class TestAudioSource:
    """Tests for AudioSource."""

    def test_create_source(self):
        """Test creating an audio source."""
        source = AudioSource(
            id="test",
            position=Vector3(5, 0, 0),
            volume=0.8,
        )
        assert source.id == "test"
        assert source.volume == 0.8
        assert source.position.x == 5

    def test_attenuation_inverse(self):
        """Test inverse distance attenuation."""
        source = AudioSource(
            id="test",
            distance_model=DistanceModel.INVERSE,
            min_distance=1.0,
            rolloff_factor=1.0,
        )

        # At min distance = 1.0
        assert source.calculate_attenuation(1.0) == 1.0

        # At distance 2 = 1/(1 + 1*(2-1)) = 0.5
        assert source.calculate_attenuation(2.0) == pytest.approx(0.5)

        # At distance 11 = 1/(1 + 1*(11-1)) = 0.0909...
        assert source.calculate_attenuation(11.0) == pytest.approx(1.0 / 11)

    def test_attenuation_inverse_clamped(self):
        """Test inverse clamped distance attenuation."""
        source = AudioSource(
            id="test",
            distance_model=DistanceModel.INVERSE_CLAMPED,
            min_distance=1.0,
            max_distance=10.0,
            rolloff_factor=1.0,
        )

        # Below min distance
        assert source.calculate_attenuation(0.5) == 1.0

        # At max distance, should be clamped
        at_max = source.calculate_attenuation(10.0)
        beyond_max = source.calculate_attenuation(100.0)
        assert at_max == beyond_max

    def test_attenuation_linear(self):
        """Test linear distance attenuation."""
        source = AudioSource(
            id="test",
            distance_model=DistanceModel.LINEAR,
            min_distance=0.0,
            max_distance=10.0,
            rolloff_factor=1.0,
        )

        assert source.calculate_attenuation(0.0) == 1.0
        assert source.calculate_attenuation(5.0) == pytest.approx(0.5)
        assert source.calculate_attenuation(10.0) == pytest.approx(0.0)

    def test_attenuation_none(self):
        """Test no distance attenuation."""
        source = AudioSource(
            id="test",
            distance_model=DistanceModel.NONE,
        )

        assert source.calculate_attenuation(1.0) == 1.0
        assert source.calculate_attenuation(100.0) == 1.0
        assert source.calculate_attenuation(1000.0) == 1.0


# =============================================================================
# Listener Tests
# =============================================================================


class TestListener:
    """Tests for Listener."""

    def test_create_listener(self):
        """Test creating a listener."""
        listener = Listener()
        assert listener.position.x == 0
        assert listener.head_radius == 0.0875

    def test_relative_position(self):
        """Test getting relative position."""
        listener = Listener(position=Vector3(0, 0, 0))
        source_pos = Vector3(5, 0, 0)

        rel = listener.get_relative_position(source_pos)
        assert rel.x == pytest.approx(5, abs=0.1)


# =============================================================================
# RoomAcoustics Tests
# =============================================================================


class TestRoomAcoustics:
    """Tests for RoomAcoustics."""

    def test_create_room(self):
        """Test creating a room."""
        room = RoomAcoustics(
            id="test_room",
            shape=RoomShape.RECTANGULAR,
            width=10,
            height=3,
            depth=15,
        )
        assert room.id == "test_room"
        assert room.shape == RoomShape.RECTANGULAR

    def test_room_volume_rectangular(self):
        """Test rectangular room volume."""
        room = RoomAcoustics(
            id="test",
            shape=RoomShape.RECTANGULAR,
            width=10,
            height=3,
            depth=5,
        )
        assert room.volume == 150  # 10 * 3 * 5

    def test_room_volume_cube(self):
        """Test cube room volume."""
        room = RoomAcoustics(
            id="test",
            shape=RoomShape.CUBE,
            width=5,
        )
        assert room.volume == 125  # 5^3


# =============================================================================
# HRTFProcessor Tests
# =============================================================================


class TestHRTFProcessor:
    """Tests for HRTFProcessor."""

    def test_create_processor(self):
        """Test creating HRTF processor."""
        hrtf = HRTFProcessor(sample_rate=44100)
        assert hrtf.sample_rate == 44100
        assert hrtf.speed_of_sound == 343.0

    def test_itd_front(self):
        """Test ITD for source in front."""
        hrtf = HRTFProcessor()
        itd = hrtf.calculate_itd(0)  # Front
        assert itd == pytest.approx(0, abs=0.0001)

    def test_itd_right(self):
        """Test ITD for source on right."""
        hrtf = HRTFProcessor()
        itd = hrtf.calculate_itd(math.pi / 2)  # 90 degrees right
        assert itd > 0  # Right ear should lead

    def test_itd_left(self):
        """Test ITD for source on left."""
        hrtf = HRTFProcessor()
        # Use angle less than 90 degrees for cleaner formula behavior
        itd = hrtf.calculate_itd(-math.pi / 4)  # 45 degrees left
        assert itd < 0  # Left ear should lead (negative ITD)

    def test_ild_center(self):
        """Test ILD for centered source."""
        hrtf = HRTFProcessor()
        left, right = hrtf.calculate_ild(0)
        assert left == pytest.approx(right)

    def test_ild_right(self):
        """Test ILD for source on right."""
        hrtf = HRTFProcessor()
        left, right = hrtf.calculate_ild(math.pi / 2)
        assert right == 1.0
        assert left < 1.0  # Left ear is shadowed

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_process_stereo(self):
        """Test processing mono to stereo."""
        hrtf = HRTFProcessor()
        mono = np.ones(1000, dtype=np.float32)

        stereo = hrtf.process_stereo(mono, azimuth=0, elevation=0, distance=1.0)

        assert stereo is not None
        assert stereo.shape[0] == 2  # Stereo
        assert len(stereo[0]) == len(mono)


# =============================================================================
# Ambisonics Tests
# =============================================================================


class TestAmbisonicsEncoder:
    """Tests for AmbisonicsEncoder."""

    def test_create_encoder(self):
        """Test creating encoder."""
        encoder = AmbisonicsEncoder()
        assert encoder.sample_rate == 44100

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_encode_front(self):
        """Test encoding source in front."""
        encoder = AmbisonicsEncoder()
        mono = np.ones(1000, dtype=np.float32)

        b_format = encoder.encode(mono, azimuth=0, elevation=0)

        assert b_format is not None
        assert b_format.shape[0] == 4  # W, X, Y, Z
        # X should be positive (front)
        assert np.mean(b_format[1]) > 0
        # Y should be near zero (center)
        assert abs(np.mean(b_format[2])) < 0.1

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_encode_left(self):
        """Test encoding source on left."""
        encoder = AmbisonicsEncoder()
        mono = np.ones(1000, dtype=np.float32)

        b_format = encoder.encode(mono, azimuth=math.pi / 2, elevation=0)

        assert b_format is not None
        # Y should be positive (left)
        assert np.mean(b_format[2]) > 0


class TestAmbisonicsDecoder:
    """Tests for AmbisonicsDecoder."""

    def test_create_decoder(self):
        """Test creating decoder."""
        decoder = AmbisonicsDecoder()
        assert decoder.sample_rate == 44100

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_decode_stereo(self):
        """Test decoding to stereo."""
        encoder = AmbisonicsEncoder()
        decoder = AmbisonicsDecoder()

        mono = np.ones(1000, dtype=np.float32)
        b_format = encoder.encode(mono, azimuth=0, elevation=0)
        stereo = decoder.decode_stereo(b_format)

        assert stereo is not None
        assert stereo.shape[0] == 2  # Left, Right

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_decode_quad(self):
        """Test decoding to quad speakers."""
        encoder = AmbisonicsEncoder()
        decoder = AmbisonicsDecoder()

        mono = np.ones(1000, dtype=np.float32)
        b_format = encoder.encode(mono, azimuth=0, elevation=0)
        quad = decoder.decode_quad(b_format)

        assert quad is not None
        assert quad.shape[0] == 4  # FL, FR, RL, RR


# =============================================================================
# StereoPanner Tests
# =============================================================================


class TestStereoPanner:
    """Tests for StereoPanner."""

    def test_create_panner(self):
        """Test creating panner."""
        panner = StereoPanner(law="constant_power")
        assert panner.law == "constant_power"

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_pan_center(self):
        """Test panning to center."""
        panner = StereoPanner()
        mono = np.ones(100, dtype=np.float32)

        stereo = panner.pan(mono, 0.0)

        assert stereo is not None
        # Both channels should be equal at center
        assert np.allclose(stereo[0], stereo[1])

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_pan_left(self):
        """Test panning to left."""
        panner = StereoPanner()
        mono = np.ones(100, dtype=np.float32)

        stereo = panner.pan(mono, -1.0)

        assert stereo is not None
        # Left should be louder
        assert np.mean(stereo[0]) > np.mean(stereo[1])

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_pan_right(self):
        """Test panning to right."""
        panner = StereoPanner()
        mono = np.ones(100, dtype=np.float32)

        stereo = panner.pan(mono, 1.0)

        assert stereo is not None
        # Right should be louder
        assert np.mean(stereo[1]) > np.mean(stereo[0])

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_pan_linear(self):
        """Test linear panning law."""
        panner = StereoPanner(law="linear")
        mono = np.ones(100, dtype=np.float32)

        stereo = panner.pan(mono, 0.0)
        assert stereo is not None
        # At center, both should be 0.5
        assert np.allclose(stereo[0], 0.5)
        assert np.allclose(stereo[1], 0.5)


# =============================================================================
# ConvolutionReverb Tests
# =============================================================================


class TestConvolutionReverb:
    """Tests for ConvolutionReverb."""

    def test_create_reverb(self):
        """Test creating reverb processor."""
        reverb = ConvolutionReverb()
        assert reverb.sample_rate == 44100
        assert reverb.impulse_response is None

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_generate_synthetic_ir(self):
        """Test generating synthetic impulse response."""
        reverb = ConvolutionReverb()
        room = RoomAcoustics(id="test", reverb_time=1.0)

        reverb.generate_synthetic_ir(room)

        assert reverb.impulse_response is not None
        assert len(reverb.impulse_response) > 0


# =============================================================================
# SpatialAudioMix Tests
# =============================================================================


class TestSpatialAudioMix:
    """Tests for SpatialAudioMix main class."""

    def test_create_mix(self):
        """Test creating spatial mix."""
        mix = create_spatial_mix()
        assert mix is not None
        assert len(mix.sources) == 0

    def test_add_source(self):
        """Test adding audio source."""
        mix = create_spatial_mix()

        source = AudioSource(id="test", position=Vector3(5, 0, 0))
        mix.add_source(source)

        assert "test" in mix.sources
        assert mix.get_source("test") == source

    def test_remove_source(self):
        """Test removing audio source."""
        mix = create_spatial_mix()
        source = AudioSource(id="test")
        mix.add_source(source)

        mix.remove_source("test")

        assert "test" not in mix.sources

    def test_update_source_position(self):
        """Test updating source position."""
        mix = create_spatial_mix()
        source = AudioSource(id="test", position=Vector3(0, 0, 0))
        mix.add_source(source)

        mix.update_source_position("test", Vector3(10, 5, 3))

        assert mix.sources["test"].position.x == 10
        assert mix.sources["test"].position.y == 5
        assert mix.sources["test"].position.z == 3

    def test_set_listener_position(self):
        """Test setting listener position."""
        mix = create_spatial_mix()

        mix.set_listener_position(Vector3(1, 2, 3))

        assert mix.listener.position.x == 1
        assert mix.listener.position.y == 2
        assert mix.listener.position.z == 3

    def test_set_listener_orientation(self):
        """Test setting listener orientation."""
        mix = create_spatial_mix()
        q = Quaternion.from_euler(math.pi / 4, 0, 0)

        mix.set_listener_orientation(q)

        assert mix.listener.orientation == q

    def test_set_room(self):
        """Test setting room acoustics."""
        mix = create_spatial_mix()
        room = RoomAcoustics(
            id="test_room",
            reverb_time=2.0,
        )

        mix.set_room(room)

        assert mix.current_room == room

    def test_set_master_volume(self):
        """Test setting master volume."""
        mix = create_spatial_mix()

        mix.set_master_volume(0.5)
        assert mix._master_volume == 0.5

        # Clamping
        mix.set_master_volume(3.0)
        assert mix._master_volume == 2.0

        mix.set_master_volume(-1.0)
        assert mix._master_volume == 0.0

    def test_max_sources(self):
        """Test max sources limit."""
        config = SpatialMixConfig(max_sources=3)
        mix = SpatialAudioMix(config)

        for i in range(5):
            mix.add_source(AudioSource(id=f"source_{i}"))

        assert len(mix.sources) == 3  # Capped at max

    def test_get_status(self):
        """Test getting status."""
        mix = create_spatial_mix()
        source = AudioSource(id="test", position=Vector3(5, 0, 0))
        mix.add_source(source)

        status = mix.get_status()

        assert status["source_count"] == 1
        assert len(status["sources"]) == 1
        assert status["sources"][0]["id"] == "test"
        assert status["master_volume"] == 1.0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_process_source(self):
        """Test processing a single source."""
        mix = create_spatial_mix()

        source = AudioSource(
            id="test",
            position=Vector3(5, 0, 0),
            spatialization_mode=SpatializationMode.STEREO_PAN,
        )

        mono = np.ones(1000, dtype=np.float32)
        stereo = mix.process_source(source, mono)

        assert stereo is not None
        assert stereo.shape[0] == 2


# =============================================================================
# Convenience Function Tests
# =============================================================================


class TestConvenienceFunctions:
    """Tests for convenience functions."""

    def test_create_spatial_mix_default(self):
        """Test creating with default config."""
        mix = create_spatial_mix()
        assert mix.config.sample_rate == 44100

    def test_create_spatial_mix_custom(self):
        """Test creating with custom config."""
        config = SpatialMixConfig(sample_rate=48000)
        mix = create_spatial_mix(config)
        assert mix.config.sample_rate == 48000

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_pan_mono_to_stereo(self):
        """Test pan_mono_to_stereo utility."""
        mono = np.ones(100, dtype=np.float32)

        stereo = pan_mono_to_stereo(mono, 0.5)

        assert stereo is not None
        assert stereo.shape[0] == 2

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_encode_to_ambisonics(self):
        """Test encode_to_ambisonics utility."""
        mono = np.ones(100, dtype=np.float32)

        b_format = encode_to_ambisonics(mono, azimuth=0, elevation=0)

        assert b_format is not None
        assert b_format.shape[0] == 4


# =============================================================================
# Integration Tests
# =============================================================================


class TestSpatialAudioIntegration:
    """Integration tests for spatial audio system."""

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_full_workflow(self):
        """Test complete spatial audio workflow."""
        # Create mix
        config = SpatialMixConfig(
            sample_rate=44100,
            enable_reverb=True,
        )
        mix = SpatialAudioMix(config)

        # Set up room
        room = RoomAcoustics(
            id="test_room",
            shape=RoomShape.RECTANGULAR,
            width=10,
            height=3,
            depth=10,
            reverb_time=1.0,
        )
        mix.set_room(room)

        # Add sources at different positions
        sources = [
            AudioSource(id="front", position=Vector3(0, 0, 5)),
            AudioSource(id="left", position=Vector3(-5, 0, 0)),
            AudioSource(id="right", position=Vector3(5, 0, 0)),
        ]

        for source in sources:
            mix.add_source(source)
            # Set audio data
            audio = np.random.randn(44100).astype(np.float32) * 0.1
            mix.set_source_audio(source.id, audio)

        # Set listener
        mix.set_listener_position(Vector3(0, 1.7, 0))  # Head height

        # Mix all sources
        output = mix.mix_all_sources()

        assert output is not None
        assert output.shape[0] == 2  # Stereo

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_moving_source(self):
        """Test source position updates."""
        mix = create_spatial_mix()

        source = AudioSource(id="moving", position=Vector3(0, 0, 10))
        mix.add_source(source)

        # Simulate movement
        positions = [
            Vector3(0, 0, 10),
            Vector3(2, 0, 8),
            Vector3(4, 0, 6),
            Vector3(6, 0, 4),
        ]

        for pos in positions:
            mix.update_source_position("moving", pos)
            assert mix.sources["moving"].position == pos

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_different_spatialization_modes(self):
        """Test different spatialization modes."""
        mix = create_spatial_mix()
        mono = np.ones(1000, dtype=np.float32)

        modes = [
            SpatializationMode.STEREO_PAN,
            SpatializationMode.HRTF,
            SpatializationMode.AMBISONICS_FOA,
        ]

        for mode in modes:
            source = AudioSource(
                id=f"test_{mode.value}",
                position=Vector3(5, 0, 5),
                spatialization_mode=mode,
            )

            result = mix.process_source(source, mono)
            assert result is not None, f"Failed for mode {mode}"
            assert result.shape[0] == 2, f"Wrong shape for mode {mode}"
