"""
SpatialAudioMix - 3D audio positioning and spatialization.

Provides:
1. 3D positioning with HRTF (Head-Related Transfer Functions)
2. Ambisonics encoding/decoding (First-order B-format)
3. Distance attenuation models
4. Convolution reverb for room acoustics
5. Object-based audio management

Based on:
- Steam Audio / OpenAL conventions
- Dolby Atmos object-based audio concepts
- ITU-R BS.2127 for audio object positioning
"""

from __future__ import annotations

import math
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Callable

import structlog

logger = structlog.get_logger()

# Try to import numpy for audio processing
try:
    import numpy as np
    from numpy.typing import NDArray
    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None
    NDArray = Any

# Try to import scipy for convolution and signal processing
try:
    from scipy import signal
    from scipy.io import wavfile
    SCIPY_AVAILABLE = True
except ImportError:
    SCIPY_AVAILABLE = False
    signal = None


# =============================================================================
# Enums and Constants
# =============================================================================


class DistanceModel(str, Enum):
    """Distance attenuation models."""
    INVERSE = "inverse"  # 1/d attenuation
    INVERSE_CLAMPED = "inverse_clamped"  # 1/d with min/max distance
    LINEAR = "linear"  # Linear falloff
    LINEAR_CLAMPED = "linear_clamped"  # Linear with min/max
    EXPONENTIAL = "exponential"  # Exponential decay
    NONE = "none"  # No distance attenuation


class SpatializationMode(str, Enum):
    """Spatialization algorithm modes."""
    STEREO_PAN = "stereo_pan"  # Simple L/R panning
    HRTF = "hrtf"  # Head-Related Transfer Function
    AMBISONICS_FOA = "ambisonics_foa"  # First-Order Ambisonics
    AMBISONICS_HOA = "ambisonics_hoa"  # Higher-Order Ambisonics
    BINAURAL = "binaural"  # Binaural processing


class RoomShape(str, Enum):
    """Acoustic room shapes for reverb simulation."""
    CUBE = "cube"
    RECTANGULAR = "rectangular"
    L_SHAPED = "l_shaped"
    CATHEDRAL = "cathedral"
    OUTDOOR = "outdoor"


class SurfaceMaterial(str, Enum):
    """Acoustic surface materials for absorption."""
    CONCRETE = "concrete"
    WOOD = "wood"
    CARPET = "carpet"
    GLASS = "glass"
    BRICK = "brick"
    METAL = "metal"
    FABRIC = "fabric"
    ACOUSTIC_TILE = "acoustic_tile"


# =============================================================================
# 3D Math Types
# =============================================================================


@dataclass
class Vector3:
    """3D vector for positions and directions."""
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0

    def __add__(self, other: "Vector3") -> "Vector3":
        return Vector3(self.x + other.x, self.y + other.y, self.z + other.z)

    def __sub__(self, other: "Vector3") -> "Vector3":
        return Vector3(self.x - other.x, self.y - other.y, self.z - other.z)

    def __mul__(self, scalar: float) -> "Vector3":
        return Vector3(self.x * scalar, self.y * scalar, self.z * scalar)

    def magnitude(self) -> float:
        """Get vector magnitude (length)."""
        return math.sqrt(self.x ** 2 + self.y ** 2 + self.z ** 2)

    def normalized(self) -> "Vector3":
        """Get normalized (unit) vector."""
        mag = self.magnitude()
        if mag < 1e-9:
            return Vector3(0, 0, 0)
        return Vector3(self.x / mag, self.y / mag, self.z / mag)

    def dot(self, other: "Vector3") -> float:
        """Dot product with another vector."""
        return self.x * other.x + self.y * other.y + self.z * other.z

    def cross(self, other: "Vector3") -> "Vector3":
        """Cross product with another vector."""
        return Vector3(
            self.y * other.z - self.z * other.y,
            self.z * other.x - self.x * other.z,
            self.x * other.y - self.y * other.x,
        )

    def distance_to(self, other: "Vector3") -> float:
        """Distance to another point."""
        return (self - other).magnitude()

    def to_tuple(self) -> tuple[float, float, float]:
        """Convert to tuple."""
        return (self.x, self.y, self.z)

    def to_spherical(self) -> tuple[float, float, float]:
        """Convert to spherical coordinates (azimuth, elevation, distance)."""
        distance = self.magnitude()
        if distance < 1e-9:
            return (0.0, 0.0, 0.0)

        azimuth = math.atan2(self.x, self.z)  # Horizontal angle
        elevation = math.asin(self.y / distance)  # Vertical angle

        return (azimuth, elevation, distance)

    @staticmethod
    def from_spherical(azimuth: float, elevation: float, distance: float = 1.0) -> "Vector3":
        """Create from spherical coordinates."""
        cos_elev = math.cos(elevation)
        return Vector3(
            x=distance * cos_elev * math.sin(azimuth),
            y=distance * math.sin(elevation),
            z=distance * cos_elev * math.cos(azimuth),
        )


@dataclass
class Quaternion:
    """Quaternion for 3D orientation."""
    w: float = 1.0
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0

    def forward(self) -> Vector3:
        """Get forward direction vector."""
        # Rotate (0, 0, 1) by this quaternion
        return Vector3(
            2 * (self.x * self.z + self.w * self.y),
            2 * (self.y * self.z - self.w * self.x),
            1 - 2 * (self.x ** 2 + self.y ** 2),
        )

    def up(self) -> Vector3:
        """Get up direction vector."""
        # Rotate (0, 1, 0) by this quaternion
        return Vector3(
            2 * (self.x * self.y - self.w * self.z),
            1 - 2 * (self.x ** 2 + self.z ** 2),
            2 * (self.y * self.z + self.w * self.x),
        )

    def right(self) -> Vector3:
        """Get right direction vector."""
        # Rotate (1, 0, 0) by this quaternion
        return Vector3(
            1 - 2 * (self.y ** 2 + self.z ** 2),
            2 * (self.x * self.y + self.w * self.z),
            2 * (self.x * self.z - self.w * self.y),
        )

    @staticmethod
    def from_euler(yaw: float, pitch: float, roll: float = 0.0) -> "Quaternion":
        """Create from Euler angles (radians)."""
        cy = math.cos(yaw * 0.5)
        sy = math.sin(yaw * 0.5)
        cp = math.cos(pitch * 0.5)
        sp = math.sin(pitch * 0.5)
        cr = math.cos(roll * 0.5)
        sr = math.sin(roll * 0.5)

        return Quaternion(
            w=cr * cp * cy + sr * sp * sy,
            x=sr * cp * cy - cr * sp * sy,
            y=cr * sp * cy + sr * cp * sy,
            z=cr * cp * sy - sr * sp * cy,
        )


# =============================================================================
# Audio Objects
# =============================================================================


@dataclass
class AudioSource:
    """A 3D positioned audio source."""

    id: str
    position: Vector3 = field(default_factory=Vector3)

    # Audio properties
    volume: float = 1.0
    pitch: float = 1.0
    loop: bool = False

    # Spatialization
    spatialize: bool = True
    spatialization_mode: SpatializationMode = SpatializationMode.HRTF

    # Distance attenuation
    distance_model: DistanceModel = DistanceModel.INVERSE_CLAMPED
    min_distance: float = 1.0  # Distance where attenuation starts
    max_distance: float = 100.0  # Distance where attenuation ends (or max)
    rolloff_factor: float = 1.0  # Rolloff multiplier

    # Directivity (for cone sources)
    cone_inner_angle: float = 360.0  # Full volume cone angle (degrees)
    cone_outer_angle: float = 360.0  # Attenuated volume cone angle
    cone_outer_volume: float = 0.0  # Volume outside outer cone
    direction: Vector3 = field(default_factory=lambda: Vector3(0, 0, 1))

    # Occlusion/obstruction
    occlusion: float = 0.0  # 0=none, 1=fully occluded
    obstruction: float = 0.0  # Similar but for partial blocking

    # Room effects send levels
    reverb_send: float = 1.0  # Wet reverb amount
    direct_level: float = 1.0  # Dry direct sound

    def calculate_attenuation(self, distance: float) -> float:
        """Calculate distance-based attenuation."""
        if self.distance_model == DistanceModel.NONE:
            return 1.0

        if distance <= self.min_distance:
            return 1.0

        if self.distance_model == DistanceModel.INVERSE:
            return self.min_distance / (self.min_distance + self.rolloff_factor * (distance - self.min_distance))

        elif self.distance_model == DistanceModel.INVERSE_CLAMPED:
            d = max(self.min_distance, min(distance, self.max_distance))
            return self.min_distance / (self.min_distance + self.rolloff_factor * (d - self.min_distance))

        elif self.distance_model == DistanceModel.LINEAR:
            return 1.0 - self.rolloff_factor * (distance - self.min_distance) / (self.max_distance - self.min_distance)

        elif self.distance_model == DistanceModel.LINEAR_CLAMPED:
            d = max(self.min_distance, min(distance, self.max_distance))
            return 1.0 - self.rolloff_factor * (d - self.min_distance) / (self.max_distance - self.min_distance)

        elif self.distance_model == DistanceModel.EXPONENTIAL:
            return pow(distance / self.min_distance, -self.rolloff_factor)

        return 1.0


@dataclass
class Listener:
    """The audio listener (usually the player/camera)."""

    position: Vector3 = field(default_factory=Vector3)
    orientation: Quaternion = field(default_factory=Quaternion)

    # Head dimensions for HRTF
    head_radius: float = 0.0875  # Average human head radius in meters

    def get_relative_position(self, source_pos: Vector3) -> Vector3:
        """Get source position relative to listener's local space."""
        # Translate to listener origin
        rel = source_pos - self.position

        # Rotate by inverse orientation (simplified)
        forward = self.orientation.forward()
        up = self.orientation.up()
        right = self.orientation.right()

        return Vector3(
            rel.dot(right),
            rel.dot(up),
            rel.dot(forward),
        )


@dataclass
class RoomAcoustics:
    """Room acoustic properties for reverb simulation."""

    id: str
    shape: RoomShape = RoomShape.RECTANGULAR

    # Dimensions (meters)
    width: float = 10.0
    height: float = 3.0
    depth: float = 10.0

    # Surface materials
    wall_material: SurfaceMaterial = SurfaceMaterial.CONCRETE
    floor_material: SurfaceMaterial = SurfaceMaterial.WOOD
    ceiling_material: SurfaceMaterial = SurfaceMaterial.ACOUSTIC_TILE

    # Reverb properties
    reverb_time: float = 1.0  # RT60 in seconds
    diffusion: float = 0.5  # Reverb diffusion (0-1)
    pre_delay: float = 0.01  # Pre-delay in seconds
    wet_level: float = 0.3  # Reverb wet level
    dry_level: float = 0.7  # Direct dry level

    # Early reflections
    early_reflections: bool = True
    early_reflection_delay: float = 0.02  # Seconds

    # High frequency decay
    hf_decay_ratio: float = 0.8  # HF decay relative to mid frequencies

    @property
    def volume(self) -> float:
        """Calculate room volume in cubic meters."""
        if self.shape == RoomShape.CUBE:
            return self.width ** 3
        elif self.shape == RoomShape.RECTANGULAR:
            return self.width * self.height * self.depth
        else:
            # Approximate for other shapes
            return self.width * self.height * self.depth * 0.8


# =============================================================================
# HRTF Processing
# =============================================================================


# Material absorption coefficients (approximate, frequency-averaged)
MATERIAL_ABSORPTION: dict[SurfaceMaterial, float] = {
    SurfaceMaterial.CONCRETE: 0.02,
    SurfaceMaterial.WOOD: 0.15,
    SurfaceMaterial.CARPET: 0.30,
    SurfaceMaterial.GLASS: 0.04,
    SurfaceMaterial.BRICK: 0.03,
    SurfaceMaterial.METAL: 0.02,
    SurfaceMaterial.FABRIC: 0.50,
    SurfaceMaterial.ACOUSTIC_TILE: 0.70,
}


class HRTFProcessor:
    """
    Head-Related Transfer Function processor.

    Uses simplified HRTF model based on ITD (Interaural Time Difference)
    and ILD (Interaural Level Difference).
    """

    def __init__(self, sample_rate: int = 44100):
        self.sample_rate = sample_rate
        self.speed_of_sound = 343.0  # m/s
        self.head_radius = 0.0875  # Average human head radius

        # HRTF filter cache
        self._filter_cache: dict[tuple[float, float], Any] = {}

    def calculate_itd(self, azimuth: float) -> float:
        """
        Calculate Interaural Time Difference.

        Args:
            azimuth: Horizontal angle in radians (0 = front, positive = right)

        Returns:
            ITD in seconds (positive = right ear leads)
        """
        # Woodworth-Schlosberg formula
        if abs(azimuth) < math.pi / 2:
            itd = (self.head_radius / self.speed_of_sound) * (azimuth + math.sin(azimuth))
        else:
            # Behind the head
            itd = (self.head_radius / self.speed_of_sound) * (math.pi - azimuth + math.sin(azimuth))

        return itd

    def calculate_ild(self, azimuth: float, frequency: float = 1000.0) -> tuple[float, float]:
        """
        Calculate Interaural Level Difference.

        Returns:
            (left_gain, right_gain) tuple
        """
        # Simplified model: higher frequencies have more shadowing
        shadow_factor = min(1.0, frequency / 1000.0) * 0.3

        # Pan based on azimuth with head shadow
        if azimuth >= 0:  # Source on right
            right_gain = 1.0
            left_gain = 1.0 - shadow_factor * math.sin(azimuth)
        else:  # Source on left
            left_gain = 1.0
            right_gain = 1.0 - shadow_factor * math.sin(abs(azimuth))

        return (left_gain, right_gain)

    def process_stereo(
        self,
        mono_audio: NDArray | None,
        azimuth: float,
        elevation: float,
        distance: float = 1.0,
    ) -> NDArray | None:
        """
        Process mono audio to stereo with HRTF.

        Args:
            mono_audio: Mono audio samples (numpy array)
            azimuth: Horizontal angle in radians
            elevation: Vertical angle in radians
            distance: Distance for attenuation

        Returns:
            Stereo audio array [left, right]
        """
        if not NUMPY_AVAILABLE or mono_audio is None:
            return None

        # Calculate ITD (time difference)
        itd = self.calculate_itd(azimuth)
        itd_samples = int(abs(itd) * self.sample_rate)

        # Calculate ILD (level difference)
        left_gain, right_gain = self.calculate_ild(azimuth)

        # Apply elevation effect (simple high-shelf filter approximation)
        elev_factor = 0.5 + 0.5 * math.cos(elevation)  # Attenuate overhead/below sources

        # Distance attenuation
        distance_atten = 1.0 / max(0.5, distance)

        # Create stereo output
        left = mono_audio * left_gain * elev_factor * distance_atten
        right = mono_audio * right_gain * elev_factor * distance_atten

        # Apply ITD delay
        if itd > 0:  # Right ear leads (source on right)
            left = np.pad(left, (itd_samples, 0), mode='constant')[:-itd_samples] if itd_samples > 0 else left
        elif itd < 0:  # Left ear leads (source on left)
            right = np.pad(right, (itd_samples, 0), mode='constant')[:-itd_samples] if itd_samples > 0 else right

        return np.stack([left, right])


# =============================================================================
# Ambisonics Processing
# =============================================================================


class AmbisonicsEncoder:
    """
    First-Order Ambisonics (FOA) encoder.

    Encodes mono sources into B-format (W, X, Y, Z channels).
    """

    def __init__(self, sample_rate: int = 44100):
        self.sample_rate = sample_rate

    def encode(
        self,
        mono_audio: NDArray | None,
        azimuth: float,
        elevation: float,
    ) -> NDArray | None:
        """
        Encode mono audio to B-format.

        Args:
            mono_audio: Mono audio samples
            azimuth: Horizontal angle (radians, 0=front, positive=left)
            elevation: Vertical angle (radians, 0=horizontal)

        Returns:
            B-format array [W, X, Y, Z] channels
        """
        if not NUMPY_AVAILABLE or mono_audio is None:
            return None

        # Calculate spherical harmonic coefficients
        cos_elev = math.cos(elevation)
        sin_elev = math.sin(elevation)
        cos_azi = math.cos(azimuth)
        sin_azi = math.sin(azimuth)

        # W channel (omnidirectional)
        w = mono_audio * (1.0 / math.sqrt(2))

        # X channel (front-back)
        x = mono_audio * cos_elev * cos_azi

        # Y channel (left-right)
        y = mono_audio * cos_elev * sin_azi

        # Z channel (up-down)
        z = mono_audio * sin_elev

        return np.stack([w, x, y, z])


class AmbisonicsDecoder:
    """
    First-Order Ambisonics decoder.

    Decodes B-format to speaker feeds or binaural output.
    """

    def __init__(self, sample_rate: int = 44100):
        self.sample_rate = sample_rate

    def decode_stereo(self, b_format: NDArray | None) -> NDArray | None:
        """
        Decode B-format to stereo (simple cardioid decode).

        Args:
            b_format: B-format array [W, X, Y, Z]

        Returns:
            Stereo array [left, right]
        """
        if not NUMPY_AVAILABLE or b_format is None:
            return None

        w, x, y, z = b_format

        # Simple cardioid decode
        # Left = W + 0.5*X + 0.5*Y
        # Right = W + 0.5*X - 0.5*Y
        left = w + 0.5 * x + 0.5 * y
        right = w + 0.5 * x - 0.5 * y

        return np.stack([left, right])

    def decode_quad(self, b_format: NDArray | None) -> NDArray | None:
        """
        Decode B-format to quad speakers (FL, FR, RL, RR).
        """
        if not NUMPY_AVAILABLE or b_format is None:
            return None

        w, x, y, z = b_format
        sqrt2 = math.sqrt(2)

        # Speaker positions at ±45° and ±135°
        fl = w + (x + y) / sqrt2
        fr = w + (x - y) / sqrt2
        rl = w + (-x + y) / sqrt2
        rr = w + (-x - y) / sqrt2

        return np.stack([fl, fr, rl, rr])


# =============================================================================
# Reverb Processing
# =============================================================================


class ConvolutionReverb:
    """
    Convolution reverb using impulse responses.
    """

    def __init__(self, sample_rate: int = 44100):
        self.sample_rate = sample_rate
        self.impulse_response: NDArray | None = None
        self.ir_path: Path | None = None

    def load_impulse_response(self, path: Path) -> bool:
        """Load impulse response from WAV file."""
        if not SCIPY_AVAILABLE:
            logger.warning("SciPy not available for IR loading")
            return False

        try:
            sr, data = wavfile.read(path)
            if sr != self.sample_rate:
                # Resample would be needed in production
                logger.warning("IR sample rate mismatch", ir_sr=sr, target_sr=self.sample_rate)

            # Normalize to float
            if data.dtype == np.int16:
                data = data.astype(np.float32) / 32768.0
            elif data.dtype == np.int32:
                data = data.astype(np.float32) / 2147483648.0

            self.impulse_response = data
            self.ir_path = path
            return True
        except Exception as e:
            logger.error("Failed to load IR", path=str(path), error=str(e))
            return False

    def generate_synthetic_ir(self, room: RoomAcoustics) -> None:
        """Generate a synthetic impulse response from room properties."""
        if not NUMPY_AVAILABLE:
            return

        # Calculate IR length from RT60
        ir_length = int(room.reverb_time * self.sample_rate * 1.5)

        # Generate decay envelope
        t = np.arange(ir_length) / self.sample_rate
        decay = np.exp(-6.9 * t / room.reverb_time)  # 60dB decay

        # Generate diffuse noise
        noise = np.random.randn(ir_length).astype(np.float32)

        # Apply decay
        ir = noise * decay

        # Add early reflections
        if room.early_reflections:
            er_samples = int(room.early_reflection_delay * self.sample_rate)
            if er_samples < ir_length:
                ir[er_samples] += 0.5  # First reflection

        # Apply pre-delay
        pre_samples = int(room.pre_delay * self.sample_rate)
        if pre_samples > 0:
            ir = np.pad(ir, (pre_samples, 0), mode='constant')

        # Normalize
        ir = ir / (np.max(np.abs(ir)) + 1e-9)

        self.impulse_response = ir.astype(np.float32)

    def process(self, audio: NDArray | None, wet: float = 0.3) -> NDArray | None:
        """
        Apply convolution reverb to audio.

        Args:
            audio: Input audio (mono or stereo)
            wet: Wet/dry mix (0-1)

        Returns:
            Processed audio with reverb
        """
        if not SCIPY_AVAILABLE or audio is None or self.impulse_response is None:
            return audio

        dry = 1.0 - wet

        # Handle mono IR with stereo audio
        if audio.ndim == 2 and self.impulse_response.ndim == 1:
            left = signal.fftconvolve(audio[0], self.impulse_response, mode='same')
            right = signal.fftconvolve(audio[1], self.impulse_response, mode='same')
            reverb = np.stack([left, right])
        elif audio.ndim == 1:
            reverb = signal.fftconvolve(audio, self.impulse_response, mode='same')
        else:
            # Stereo IR
            reverb = signal.fftconvolve(audio, self.impulse_response, mode='same')

        # Mix wet/dry
        return dry * audio + wet * reverb


# =============================================================================
# Stereo Panning
# =============================================================================


class StereoPanner:
    """Simple stereo panning processor."""

    def __init__(self, law: str = "constant_power"):
        """
        Args:
            law: Panning law - "constant_power" or "linear"
        """
        self.law = law

    def pan(self, mono_audio: NDArray | None, pan: float) -> NDArray | None:
        """
        Pan mono audio to stereo.

        Args:
            mono_audio: Mono audio samples
            pan: Pan position (-1=left, 0=center, 1=right)

        Returns:
            Stereo audio [left, right]
        """
        if not NUMPY_AVAILABLE or mono_audio is None:
            return None

        pan = max(-1.0, min(1.0, pan))

        if self.law == "constant_power":
            # Constant power panning
            angle = (pan + 1) * math.pi / 4  # 0 to pi/2
            left_gain = math.cos(angle)
            right_gain = math.sin(angle)
        else:
            # Linear panning
            left_gain = (1 - pan) / 2
            right_gain = (1 + pan) / 2

        left = mono_audio * left_gain
        right = mono_audio * right_gain

        return np.stack([left, right])


# =============================================================================
# Spatial Audio Mix Engine
# =============================================================================


@dataclass
class SpatialMixConfig:
    """Configuration for the spatial audio mixer."""

    sample_rate: int = 44100
    buffer_size: int = 512

    # Default spatialization
    default_mode: SpatializationMode = SpatializationMode.HRTF

    # Distance attenuation
    default_distance_model: DistanceModel = DistanceModel.INVERSE_CLAMPED
    default_min_distance: float = 1.0
    default_max_distance: float = 100.0

    # Reverb
    enable_reverb: bool = True
    default_reverb_send: float = 0.3

    # Performance
    max_sources: int = 64
    doppler_enabled: bool = True
    doppler_factor: float = 1.0


class SpatialAudioMix:
    """
    Main spatial audio mixing engine.

    Manages audio sources, the listener, and room acoustics to produce
    spatialized audio output.
    """

    def __init__(self, config: SpatialMixConfig | None = None):
        self.config = config or SpatialMixConfig()

        # Components
        self.hrtf = HRTFProcessor(self.config.sample_rate)
        self.ambi_encoder = AmbisonicsEncoder(self.config.sample_rate)
        self.ambi_decoder = AmbisonicsDecoder(self.config.sample_rate)
        self.panner = StereoPanner()
        self.reverb = ConvolutionReverb(self.config.sample_rate)

        # State
        self.listener = Listener()
        self.sources: dict[str, AudioSource] = {}
        self.current_room: RoomAcoustics | None = None

        # Source audio buffers
        self._source_audio: dict[str, NDArray] = {}

        # Output
        self._master_volume: float = 1.0

    # -------------------------------------------------------------------------
    # Source Management
    # -------------------------------------------------------------------------

    def add_source(self, source: AudioSource) -> None:
        """Add an audio source to the mix."""
        if len(self.sources) >= self.config.max_sources:
            logger.warning("Max sources reached", max=self.config.max_sources)
            return

        self.sources[source.id] = source
        logger.debug("Added audio source", source_id=source.id)

    def remove_source(self, source_id: str) -> None:
        """Remove an audio source."""
        if source_id in self.sources:
            del self.sources[source_id]
            if source_id in self._source_audio:
                del self._source_audio[source_id]

    def get_source(self, source_id: str) -> AudioSource | None:
        """Get an audio source by ID."""
        return self.sources.get(source_id)

    def update_source_position(self, source_id: str, position: Vector3) -> None:
        """Update a source's position."""
        if source_id in self.sources:
            self.sources[source_id].position = position

    def set_source_audio(self, source_id: str, audio: NDArray) -> None:
        """Set audio data for a source."""
        self._source_audio[source_id] = audio

    # -------------------------------------------------------------------------
    # Listener Management
    # -------------------------------------------------------------------------

    def set_listener_position(self, position: Vector3) -> None:
        """Set listener position."""
        self.listener.position = position

    def set_listener_orientation(self, orientation: Quaternion) -> None:
        """Set listener orientation."""
        self.listener.orientation = orientation

    def set_listener_transform(
        self,
        position: Vector3,
        forward: Vector3,
        up: Vector3 | None = None,
    ) -> None:
        """Set listener position and orientation from forward vector."""
        self.listener.position = position

        # Calculate quaternion from forward/up
        up = up or Vector3(0, 1, 0)
        right = forward.cross(up).normalized()
        actual_up = right.cross(forward).normalized()

        # Simplified quaternion from basis vectors
        # This is an approximation; proper implementation would use matrix decomposition
        yaw = math.atan2(forward.x, forward.z)
        pitch = math.asin(-forward.y)
        self.listener.orientation = Quaternion.from_euler(yaw, pitch)

    # -------------------------------------------------------------------------
    # Room Management
    # -------------------------------------------------------------------------

    def set_room(self, room: RoomAcoustics) -> None:
        """Set the current room for reverb processing."""
        self.current_room = room
        self.reverb.generate_synthetic_ir(room)
        logger.info("Set room acoustics", room_id=room.id, rt60=room.reverb_time)

    def load_room_ir(self, path: Path) -> None:
        """Load impulse response for current room."""
        self.reverb.load_impulse_response(path)

    # -------------------------------------------------------------------------
    # Processing
    # -------------------------------------------------------------------------

    def process_source(self, source: AudioSource, audio: NDArray | None) -> NDArray | None:
        """
        Process a single source to spatialized output.

        Args:
            source: The audio source
            audio: Mono audio data

        Returns:
            Spatialized stereo audio
        """
        if audio is None or not source.spatialize:
            return audio

        # Get relative position to listener
        rel_pos = self.listener.get_relative_position(source.position)
        azimuth, elevation, distance = rel_pos.to_spherical()

        # Calculate attenuation
        attenuation = source.calculate_attenuation(distance) * source.volume

        # Apply occlusion
        attenuation *= (1.0 - source.occlusion * 0.9)  # Max 90% reduction

        # Apply volume
        audio = audio * attenuation

        # Spatialize based on mode
        mode = source.spatialization_mode or self.config.default_mode

        if mode == SpatializationMode.HRTF:
            return self.hrtf.process_stereo(audio, azimuth, elevation, distance)

        elif mode == SpatializationMode.AMBISONICS_FOA:
            b_format = self.ambi_encoder.encode(audio, azimuth, elevation)
            return self.ambi_decoder.decode_stereo(b_format)

        elif mode == SpatializationMode.STEREO_PAN:
            # Simple pan based on azimuth
            pan = math.sin(azimuth)
            return self.panner.pan(audio, pan)

        # Default fallback
        return self.panner.pan(audio, math.sin(azimuth))

    def mix_all_sources(self) -> NDArray | None:
        """
        Mix all sources to stereo output.

        Returns:
            Mixed stereo audio
        """
        if not NUMPY_AVAILABLE:
            return None

        mixed: NDArray | None = None

        for source_id, source in self.sources.items():
            audio = self._source_audio.get(source_id)
            if audio is None:
                continue

            processed = self.process_source(source, audio)
            if processed is None:
                continue

            if mixed is None:
                mixed = processed.copy()
            else:
                # Sum with length matching
                if mixed.shape[-1] < processed.shape[-1]:
                    mixed = np.pad(mixed, ((0, 0), (0, processed.shape[-1] - mixed.shape[-1])))
                elif mixed.shape[-1] > processed.shape[-1]:
                    processed = np.pad(processed, ((0, 0), (0, mixed.shape[-1] - processed.shape[-1])))
                mixed += processed

        if mixed is None:
            return None

        # Apply reverb
        if self.config.enable_reverb and self.current_room:
            mixed = self.reverb.process(mixed, self.config.default_reverb_send)

        # Apply master volume
        mixed = mixed * self._master_volume

        return mixed

    def set_master_volume(self, volume: float) -> None:
        """Set master output volume."""
        self._master_volume = max(0.0, min(2.0, volume))

    # -------------------------------------------------------------------------
    # Status
    # -------------------------------------------------------------------------

    def get_status(self) -> dict[str, Any]:
        """Get current spatial mix status."""
        return {
            "listener_position": self.listener.position.to_tuple(),
            "source_count": len(self.sources),
            "sources": [
                {
                    "id": s.id,
                    "position": s.position.to_tuple(),
                    "distance": s.position.distance_to(self.listener.position),
                }
                for s in self.sources.values()
            ],
            "room": self.current_room.id if self.current_room else None,
            "master_volume": self._master_volume,
        }


# =============================================================================
# Convenience Functions
# =============================================================================


def create_spatial_mix(config: SpatialMixConfig | None = None) -> SpatialAudioMix:
    """Create a configured SpatialAudioMix instance."""
    return SpatialAudioMix(config)


def pan_mono_to_stereo(audio: NDArray, pan: float = 0.0) -> NDArray | None:
    """Quick utility to pan mono audio to stereo."""
    panner = StereoPanner()
    return panner.pan(audio, pan)


def encode_to_ambisonics(
    audio: NDArray,
    azimuth: float,
    elevation: float,
    sample_rate: int = 44100,
) -> NDArray | None:
    """Quick utility to encode mono to B-format."""
    encoder = AmbisonicsEncoder(sample_rate)
    return encoder.encode(audio, azimuth, elevation)
