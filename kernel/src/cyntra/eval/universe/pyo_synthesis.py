"""
Pyo Synthesis Integration - Procedural audio synthesis using Pyo DSP library.

Provides:
1. Procedural SFX generators (footsteps, impacts, whooshes, ambience)
2. Synthesizer patches for melodic content
3. Signal chain builder (like Sverchok for audio)
4. Real-time and offline rendering
5. Integration with MusicTheoryCore

Requires: pyo (pip install pyo)
"""

from __future__ import annotations

import hashlib
import os
import random
import tempfile
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import TYPE_CHECKING, Any, Callable

import structlog

logger = structlog.get_logger()

if TYPE_CHECKING:
    from .music_theory import Chord, ChordProgression

# Try to import pyo - graceful fallback if not available
try:
    import pyo
    PYO_AVAILABLE = True
except ImportError:
    PYO_AVAILABLE = False
    pyo = None


# =============================================================================
# Configuration
# =============================================================================


@dataclass
class PyoConfig:
    """Configuration for Pyo audio server."""

    sample_rate: int = 44100
    buffer_size: int = 512
    channels: int = 2
    duplex: bool = False  # False for playback only
    audio_backend: str = "portaudio"  # or "jack", "coreaudio"

    # For offline rendering
    offline: bool = True
    output_format: str = "wav"  # wav, aiff, au


class SynthesizerBase(ABC):
    """Base class for all synthesizers."""

    @abstractmethod
    def trigger(self, freq: float, amp: float = 0.5, dur: float = 1.0) -> None:
        """Trigger the synthesizer."""
        pass

    @abstractmethod
    def stop(self) -> None:
        """Stop the synthesizer."""
        pass


# =============================================================================
# Pyo Server Manager
# =============================================================================


class PyoServerManager:
    """Manages Pyo audio server lifecycle."""

    _instance: "PyoServerManager | None" = None
    _server: Any = None

    def __new__(cls) -> "PyoServerManager":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    @classmethod
    def get_server(cls, config: PyoConfig | None = None) -> Any:
        """Get or create the Pyo server."""
        if not PYO_AVAILABLE:
            raise RuntimeError("Pyo not installed. Install with: pip install pyo")

        if cls._server is None:
            config = config or PyoConfig()
            cls._server = pyo.Server(
                sr=config.sample_rate,
                nchnls=config.channels,
                buffersize=config.buffer_size,
                duplex=config.duplex,
            )

            if config.offline:
                cls._server.boot()
            else:
                cls._server.boot().start()

        return cls._server

    @classmethod
    def shutdown(cls) -> None:
        """Shutdown the server."""
        if cls._server is not None:
            cls._server.stop()
            cls._server.shutdown()
            cls._server = None


# =============================================================================
# Signal Chain Builder
# =============================================================================


class SignalNodeType(str, Enum):
    """Types of signal processing nodes."""
    # Sources
    OSCILLATOR = "oscillator"
    NOISE = "noise"
    SAMPLE_PLAYER = "sample_player"

    # Filters
    LOWPASS = "lowpass"
    HIGHPASS = "highpass"
    BANDPASS = "bandpass"
    NOTCH = "notch"

    # Effects
    REVERB = "reverb"
    DELAY = "delay"
    CHORUS = "chorus"
    DISTORTION = "distortion"
    COMPRESSOR = "compressor"

    # Modulators
    ENVELOPE = "envelope"
    LFO = "lfo"

    # Utilities
    MIXER = "mixer"
    PANNER = "panner"
    GAIN = "gain"


@dataclass
class SignalNode:
    """A node in the signal chain."""

    id: str
    node_type: SignalNodeType
    params: dict[str, Any] = field(default_factory=dict)
    inputs: list[str] = field(default_factory=list)  # IDs of input nodes

    def to_pyo(self, input_signals: list[Any] = None) -> Any:
        """Convert to Pyo object."""
        if not PYO_AVAILABLE:
            return None

        input_signals = input_signals or []

        # Sources
        if self.node_type == SignalNodeType.OSCILLATOR:
            wave_type = self.params.get("type", "sine")
            freq = self.params.get("freq", 440)
            mul = self.params.get("mul", 0.5)

            if wave_type == "sine":
                return pyo.Sine(freq=freq, mul=mul)
            elif wave_type == "saw":
                return pyo.Phasor(freq=freq, mul=mul)
            elif wave_type == "square":
                return pyo.LFO(freq=freq, type=2, mul=mul)
            elif wave_type == "triangle":
                return pyo.LFO(freq=freq, type=3, mul=mul)

        elif self.node_type == SignalNodeType.NOISE:
            noise_type = self.params.get("type", "white")
            mul = self.params.get("mul", 0.5)

            if noise_type == "white":
                return pyo.Noise(mul=mul)
            elif noise_type == "pink":
                return pyo.PinkNoise(mul=mul)
            elif noise_type == "brown":
                return pyo.BrownNoise(mul=mul)

        # Filters
        elif self.node_type == SignalNodeType.LOWPASS:
            if not input_signals:
                return None
            freq = self.params.get("freq", 1000)
            q = self.params.get("q", 1)
            return pyo.Biquad(input_signals[0], freq=freq, q=q, type=0)

        elif self.node_type == SignalNodeType.HIGHPASS:
            if not input_signals:
                return None
            freq = self.params.get("freq", 1000)
            q = self.params.get("q", 1)
            return pyo.Biquad(input_signals[0], freq=freq, q=q, type=1)

        elif self.node_type == SignalNodeType.BANDPASS:
            if not input_signals:
                return None
            freq = self.params.get("freq", 1000)
            q = self.params.get("q", 1)
            return pyo.Biquad(input_signals[0], freq=freq, q=q, type=2)

        # Effects
        elif self.node_type == SignalNodeType.REVERB:
            if not input_signals:
                return None
            size = self.params.get("size", 0.5)
            damp = self.params.get("damp", 0.5)
            bal = self.params.get("balance", 0.5)
            return pyo.Freeverb(input_signals[0], size=size, damp=damp, bal=bal)

        elif self.node_type == SignalNodeType.DELAY:
            if not input_signals:
                return None
            delay_time = self.params.get("time", 0.25)
            feedback = self.params.get("feedback", 0.5)
            return pyo.Delay(input_signals[0], delay=delay_time, feedback=feedback)

        elif self.node_type == SignalNodeType.DISTORTION:
            if not input_signals:
                return None
            drive = self.params.get("drive", 0.75)
            slope = self.params.get("slope", 0.5)
            return pyo.Disto(input_signals[0], drive=drive, slope=slope)

        # Modulators
        elif self.node_type == SignalNodeType.ENVELOPE:
            attack = self.params.get("attack", 0.01)
            decay = self.params.get("decay", 0.1)
            sustain = self.params.get("sustain", 0.7)
            release = self.params.get("release", 0.5)
            dur = self.params.get("dur", 1.0)
            return pyo.Adsr(attack=attack, decay=decay, sustain=sustain, release=release, dur=dur)

        elif self.node_type == SignalNodeType.LFO:
            freq = self.params.get("freq", 1)
            lfo_type = self.params.get("type", 0)  # 0=saw, 1=square, 2=tri, etc.
            return pyo.LFO(freq=freq, type=lfo_type)

        # Utilities
        elif self.node_type == SignalNodeType.MIXER:
            if not input_signals:
                return None
            return pyo.Mix(input_signals, voices=self.params.get("voices", 1))

        elif self.node_type == SignalNodeType.GAIN:
            if not input_signals:
                return None
            mul = self.params.get("mul", 1.0)
            return input_signals[0] * mul

        return None


@dataclass
class SignalChain:
    """A complete signal processing chain."""

    nodes: dict[str, SignalNode] = field(default_factory=dict)
    output_node: str = ""

    def add_node(self, node: SignalNode) -> None:
        """Add a node to the chain."""
        self.nodes[node.id] = node

    def set_output(self, node_id: str) -> None:
        """Set the output node."""
        self.output_node = node_id

    def build(self) -> Any:
        """Build the signal chain and return output signal."""
        if not PYO_AVAILABLE:
            return None

        # Topological sort for dependency resolution
        built: dict[str, Any] = {}

        def build_node(node_id: str) -> Any:
            if node_id in built:
                return built[node_id]

            node = self.nodes.get(node_id)
            if not node:
                return None

            # Build input nodes first
            input_signals = []
            for input_id in node.inputs:
                input_signal = build_node(input_id)
                if input_signal is not None:
                    input_signals.append(input_signal)

            # Build this node
            signal = node.to_pyo(input_signals)
            built[node_id] = signal
            return signal

        return build_node(self.output_node)


# =============================================================================
# Procedural SFX Generators
# =============================================================================


class ProceduralSFX:
    """Base class for procedural sound effect generators."""

    def __init__(self, config: PyoConfig | None = None):
        self.config = config or PyoConfig(offline=True)

    def is_available(self) -> bool:
        """Check if Pyo is available."""
        return PYO_AVAILABLE

    def _render_to_file(
        self,
        generator_fn: Callable,
        output_path: Path,
        duration: float,
    ) -> bool:
        """Render a generator function to a file."""
        if not PYO_AVAILABLE:
            logger.warning("Pyo not available for synthesis")
            return False

        try:
            server = pyo.Server(
                sr=self.config.sample_rate,
                nchnls=self.config.channels,
                buffersize=self.config.buffer_size,
                duplex=0,
            ).boot()

            # Set up recording
            server.recordOptions(
                dur=duration + 0.5,
                filename=str(output_path),
                fileformat=0,  # WAV
                sampletype=0,  # 16-bit
            )

            # Create the sound
            signal = generator_fn(server)

            # Start recording and playback
            server.start()
            server.recstart()

            # Wait for duration
            time.sleep(duration + 0.2)

            server.recstop()
            server.stop()
            server.shutdown()

            return output_path.exists()

        except Exception as e:
            logger.error("Pyo rendering failed", error=str(e))
            return False


class FootstepGenerator(ProceduralSFX):
    """Generate procedural footstep sounds."""

    def generate(
        self,
        surface: str,  # concrete, grass, gravel, wood, metal, water
        output_path: Path,
        intensity: float = 0.5,  # 0-1
        variation_seed: int | None = None,
    ) -> bool:
        """Generate a footstep sound."""
        if variation_seed:
            random.seed(variation_seed)

        def create_footstep(server):
            # Footsteps are transient impacts with surface-specific characteristics
            if surface == "concrete":
                # Hard, short impact
                noise = pyo.Noise(mul=intensity * 0.8)
                env = pyo.Adsr(attack=0.001, decay=0.05, sustain=0.0, release=0.1, dur=0.15)
                filtered = pyo.Biquad(noise, freq=800 + random.uniform(-100, 100), q=2, type=0)
                return (filtered * env).out()

            elif surface == "gravel":
                # Crunchy, multiple small impacts
                noise = pyo.Noise(mul=intensity * 0.6)
                env = pyo.Adsr(attack=0.001, decay=0.08, sustain=0.1, release=0.15, dur=0.25)
                # Add some "crunch"
                filtered = pyo.Biquad(noise, freq=2000 + random.uniform(-200, 200), q=1.5, type=2)
                return (filtered * env).out()

            elif surface == "grass":
                # Soft, muffled
                noise = pyo.PinkNoise(mul=intensity * 0.4)
                env = pyo.Adsr(attack=0.01, decay=0.1, sustain=0.05, release=0.2, dur=0.3)
                filtered = pyo.Biquad(noise, freq=400 + random.uniform(-50, 50), q=0.7, type=0)
                return (filtered * env).out()

            elif surface == "wood":
                # Hollow resonance
                noise = pyo.Noise(mul=intensity * 0.7)
                env = pyo.Adsr(attack=0.001, decay=0.03, sustain=0.1, release=0.2, dur=0.25)
                # Resonant filter for hollow sound
                filtered = pyo.Biquad(noise, freq=600 + random.uniform(-50, 50), q=5, type=2)
                return (filtered * env).out()

            elif surface == "metal":
                # Ringing, metallic
                noise = pyo.Noise(mul=intensity * 0.5)
                env = pyo.Adsr(attack=0.001, decay=0.02, sustain=0.3, release=0.4, dur=0.5)
                # High resonance for metallic ring
                filtered = pyo.Biquad(noise, freq=3000 + random.uniform(-300, 300), q=10, type=2)
                return (filtered * env).out()

            elif surface == "water":
                # Splashy
                noise = pyo.Noise(mul=intensity * 0.5)
                env = pyo.Adsr(attack=0.01, decay=0.1, sustain=0.2, release=0.3, dur=0.4)
                filtered = pyo.Biquad(noise, freq=1500 + random.uniform(-200, 200), q=0.5, type=0)
                return (filtered * env).out()

            else:
                # Default
                noise = pyo.Noise(mul=intensity * 0.5)
                env = pyo.Adsr(attack=0.001, decay=0.05, sustain=0.0, release=0.1, dur=0.15)
                return (noise * env).out()

        return self._render_to_file(create_footstep, output_path, 0.5)


class ImpactGenerator(ProceduralSFX):
    """Generate procedural impact/collision sounds."""

    def generate(
        self,
        material: str,  # metal, wood, glass, stone, flesh
        size: str,  # small, medium, large
        output_path: Path,
        intensity: float = 0.7,
    ) -> bool:
        """Generate an impact sound."""
        # Size affects duration and frequency
        size_params = {
            "small": {"dur": 0.2, "freq_mult": 2.0},
            "medium": {"dur": 0.4, "freq_mult": 1.0},
            "large": {"dur": 0.8, "freq_mult": 0.5},
        }
        params = size_params.get(size, size_params["medium"])

        def create_impact(server):
            if material == "metal":
                # Metallic ring
                noise = pyo.Noise(mul=intensity)
                env = pyo.Adsr(attack=0.001, decay=0.05, sustain=0.4, release=0.5, dur=params["dur"])
                freq = 2000 * params["freq_mult"]
                filtered = pyo.Biquad(noise, freq=freq, q=15, type=2)
                # Add some sine components for ring
                ring = pyo.Sine(freq=freq * 1.5, mul=intensity * 0.3) * env
                return ((filtered * env) + ring).out()

            elif material == "wood":
                # Thuddy
                noise = pyo.Noise(mul=intensity * 0.8)
                env = pyo.Adsr(attack=0.001, decay=0.03, sustain=0.1, release=0.2, dur=params["dur"])
                freq = 400 * params["freq_mult"]
                filtered = pyo.Biquad(noise, freq=freq, q=3, type=0)
                return (filtered * env).out()

            elif material == "glass":
                # Shatter (if large) or clink
                noise = pyo.Noise(mul=intensity * 0.6)
                env = pyo.Adsr(attack=0.001, decay=0.02, sustain=0.2, release=0.3, dur=params["dur"])
                freq = 4000 * params["freq_mult"]
                filtered = pyo.Biquad(noise, freq=freq, q=8, type=1)
                return (filtered * env).out()

            elif material == "stone":
                # Heavy thud
                noise = pyo.BrownNoise(mul=intensity)
                env = pyo.Adsr(attack=0.001, decay=0.1, sustain=0.0, release=0.3, dur=params["dur"])
                freq = 200 * params["freq_mult"]
                filtered = pyo.Biquad(noise, freq=freq, q=1, type=0)
                return (filtered * env).out()

            elif material == "flesh":
                # Meaty thud
                noise = pyo.PinkNoise(mul=intensity * 0.7)
                env = pyo.Adsr(attack=0.001, decay=0.02, sustain=0.05, release=0.1, dur=params["dur"])
                freq = 150 * params["freq_mult"]
                filtered = pyo.Biquad(noise, freq=freq, q=0.5, type=0)
                return (filtered * env).out()

            else:
                noise = pyo.Noise(mul=intensity)
                env = pyo.Adsr(attack=0.001, decay=0.05, sustain=0.0, release=0.2, dur=params["dur"])
                return (noise * env).out()

        return self._render_to_file(create_impact, output_path, params["dur"] + 0.2)


class WhooshGenerator(ProceduralSFX):
    """Generate procedural whoosh/swish sounds."""

    def generate(
        self,
        speed: str,  # slow, medium, fast
        output_path: Path,
        stereo_pan: bool = True,
    ) -> bool:
        """Generate a whoosh sound."""
        speed_params = {
            "slow": {"dur": 1.0, "freq_start": 200, "freq_end": 800},
            "medium": {"dur": 0.5, "freq_start": 400, "freq_end": 2000},
            "fast": {"dur": 0.2, "freq_start": 800, "freq_end": 4000},
        }
        params = speed_params.get(speed, speed_params["medium"])

        def create_whoosh(server):
            # Filtered noise with frequency sweep
            noise = pyo.Noise(mul=0.5)

            # Frequency sweep using Line
            freq_sweep = pyo.Line(
                init=params["freq_start"],
                end=params["freq_end"],
                time=params["dur"],
            )

            # Bandpass filter following the sweep
            filtered = pyo.Biquad(noise, freq=freq_sweep, q=2, type=2)

            # Volume envelope
            env = pyo.Adsr(
                attack=params["dur"] * 0.1,
                decay=params["dur"] * 0.3,
                sustain=0.5,
                release=params["dur"] * 0.5,
                dur=params["dur"],
            )

            signal = filtered * env

            if stereo_pan:
                # Pan from left to right
                pan = pyo.Line(init=0.0, end=1.0, time=params["dur"])
                return pyo.Pan(signal, pan=pan).out()
            else:
                return signal.out()

        return self._render_to_file(create_whoosh, output_path, params["dur"] + 0.2)


class AmbienceGenerator(ProceduralSFX):
    """Generate procedural ambient soundscapes."""

    def generate(
        self,
        environment: str,  # forest, city, cave, wind, rain, fire
        output_path: Path,
        duration: float = 10.0,
        intensity: float = 0.3,
    ) -> bool:
        """Generate ambient soundscape."""

        def create_ambience(server):
            if environment == "forest":
                # Layered pink noise with birds
                base = pyo.PinkNoise(mul=intensity * 0.3)
                base_filtered = pyo.Biquad(base, freq=400, q=0.5, type=0)

                # Random bird chirps (simplified)
                bird_lfo = pyo.LFO(freq=0.5, type=4, mul=0.5, add=0.5)  # Random
                bird_osc = pyo.Sine(freq=2000 + pyo.Noise(mul=500), mul=intensity * 0.1 * bird_lfo)

                return pyo.Mix([base_filtered, bird_osc]).out()

            elif environment == "city":
                # Low rumble with occasional high frequency
                rumble = pyo.BrownNoise(mul=intensity * 0.4)
                rumble_filtered = pyo.Biquad(rumble, freq=150, q=1, type=0)

                traffic = pyo.Noise(mul=intensity * 0.1)
                traffic_filtered = pyo.Biquad(traffic, freq=800, q=0.5, type=0)

                return pyo.Mix([rumble_filtered, traffic_filtered]).out()

            elif environment == "cave":
                # Dripping, reverberant
                base = pyo.PinkNoise(mul=intensity * 0.1)
                base_filtered = pyo.Biquad(base, freq=300, q=1, type=0)
                reverbed = pyo.Freeverb(base_filtered, size=0.9, damp=0.3, bal=0.7)

                return reverbed.out()

            elif environment == "wind":
                # Filtered noise with modulation
                noise = pyo.Noise(mul=intensity * 0.5)
                mod = pyo.LFO(freq=0.2, type=3, mul=500, add=800)  # Triangle LFO
                filtered = pyo.Biquad(noise, freq=mod, q=1, type=2)

                return filtered.out()

            elif environment == "rain":
                # High frequency noise
                noise = pyo.Noise(mul=intensity * 0.4)
                filtered = pyo.Biquad(noise, freq=3000, q=0.3, type=1)

                # Add occasional drops
                drop_trigger = pyo.Metro(time=0.5).play()
                drop_env = pyo.TrigEnv(drop_trigger, pyo.HannTable(), dur=0.05, mul=0.3)
                drops = pyo.Noise(mul=drop_env)
                drops_filtered = pyo.Biquad(drops, freq=2000, q=5, type=2)

                return pyo.Mix([filtered, drops_filtered]).out()

            elif environment == "fire":
                # Crackling noise
                noise = pyo.Noise(mul=intensity * 0.3)
                # Modulated filter for crackle
                mod = pyo.LFO(freq=10, type=4, mul=1000, add=1500)  # Random
                filtered = pyo.Biquad(noise, freq=mod, q=2, type=2)

                # Low rumble
                rumble = pyo.BrownNoise(mul=intensity * 0.2)
                rumble_filtered = pyo.Biquad(rumble, freq=100, q=1, type=0)

                return pyo.Mix([filtered, rumble_filtered]).out()

            else:
                return pyo.PinkNoise(mul=intensity * 0.2).out()

        return self._render_to_file(create_ambience, output_path, duration)


class SynthesizerPatch(ProceduralSFX):
    """Synthesizer patches for melodic content."""

    def generate_tone(
        self,
        frequency: float,
        duration: float,
        output_path: Path,
        patch: str = "pad",  # pad, lead, bass, pluck, strings
        amplitude: float = 0.5,
    ) -> bool:
        """Generate a synthesized tone."""

        def create_tone(server):
            if patch == "pad":
                # Warm pad with slow attack
                osc1 = pyo.Sine(freq=frequency, mul=amplitude * 0.4)
                osc2 = pyo.Sine(freq=frequency * 2.01, mul=amplitude * 0.2)  # Slight detune
                osc3 = pyo.Sine(freq=frequency * 0.5, mul=amplitude * 0.3)

                mix = pyo.Mix([osc1, osc2, osc3])
                env = pyo.Adsr(attack=0.5, decay=0.3, sustain=0.7, release=1.0, dur=duration)
                filtered = pyo.Biquad(mix * env, freq=2000, q=0.7, type=0)
                reverbed = pyo.Freeverb(filtered, size=0.6, damp=0.5, bal=0.3)

                return reverbed.out()

            elif patch == "lead":
                # Bright lead
                saw = pyo.Phasor(freq=frequency, mul=amplitude * 0.5)
                pulse = pyo.LFO(freq=frequency, type=2, mul=amplitude * 0.3)

                mix = pyo.Mix([saw, pulse])
                env = pyo.Adsr(attack=0.01, decay=0.1, sustain=0.8, release=0.3, dur=duration)
                filtered = pyo.Biquad(mix * env, freq=4000, q=2, type=0)

                return filtered.out()

            elif patch == "bass":
                # Deep bass
                sub = pyo.Sine(freq=frequency * 0.5, mul=amplitude * 0.6)
                saw = pyo.Phasor(freq=frequency, mul=amplitude * 0.4)

                mix = pyo.Mix([sub, saw])
                env = pyo.Adsr(attack=0.01, decay=0.2, sustain=0.6, release=0.2, dur=duration)
                filtered = pyo.Biquad(mix * env, freq=800, q=1, type=0)

                return filtered.out()

            elif patch == "pluck":
                # Plucked string (Karplus-Strong style approximation)
                noise = pyo.Noise(mul=amplitude)
                env = pyo.Adsr(attack=0.001, decay=0.1, sustain=0.0, release=0.5, dur=duration)
                exciter = noise * env

                # Feedback delay for resonance
                delay_time = 1.0 / frequency
                delayed = pyo.Delay(exciter, delay=delay_time, feedback=0.99)
                filtered = pyo.Biquad(delayed, freq=frequency * 4, q=0.5, type=0)

                return filtered.out()

            elif patch == "strings":
                # Ensemble strings
                oscs = []
                for i in range(4):
                    detune = random.uniform(-5, 5)  # Slight detune for ensemble
                    oscs.append(pyo.Phasor(freq=frequency + detune, mul=amplitude * 0.15))

                mix = pyo.Mix(oscs)
                env = pyo.Adsr(attack=0.3, decay=0.2, sustain=0.8, release=0.5, dur=duration)
                filtered = pyo.Biquad(mix * env, freq=3000, q=0.5, type=0)
                reverbed = pyo.Freeverb(filtered, size=0.5, damp=0.4, bal=0.25)

                return reverbed.out()

            else:
                # Default sine
                osc = pyo.Sine(freq=frequency, mul=amplitude)
                env = pyo.Adsr(attack=0.01, decay=0.1, sustain=0.7, release=0.3, dur=duration)
                return (osc * env).out()

        return self._render_to_file(create_tone, output_path, duration + 1.5)

    def generate_melody(
        self,
        notes: list[tuple[float, float]],  # List of (frequency, duration)
        output_path: Path,
        patch: str = "lead",
        amplitude: float = 0.5,
    ) -> bool:
        """Generate a melody from a list of notes."""
        if not notes:
            return False

        total_duration = sum(dur for _, dur in notes) + 0.5

        def create_melody(server):
            # Create a sequence of events
            events = []
            time_offset = 0.0

            for freq, dur in notes:
                # Schedule each note
                # This is simplified - in practice you'd use Pyo's sequencing
                events.append((time_offset, freq, dur))
                time_offset += dur

            # For offline rendering, we'll create all notes at once with different delays
            outputs = []
            for start_time, freq, dur in events:
                if patch == "lead":
                    osc = pyo.Phasor(freq=freq, mul=amplitude * 0.5)
                else:
                    osc = pyo.Sine(freq=freq, mul=amplitude)

                env = pyo.Adsr(attack=0.01, decay=0.1, sustain=0.7, release=0.1, dur=dur)

                # Delay to start time
                delayed = pyo.Delay(osc * env, delay=start_time, feedback=0)
                outputs.append(delayed)

            return pyo.Mix(outputs).out()

        return self._render_to_file(create_melody, output_path, total_duration)


# =============================================================================
# Integration with Music Theory
# =============================================================================


def render_chord_to_audio(
    chord: "Chord",  # From music_theory module
    output_path: Path,
    duration: float = 2.0,
    patch: str = "pad",
) -> bool:
    """Render a chord to audio file."""
    from .music_theory import Chord

    synth = SynthesizerPatch()

    notes = chord.notes(octave=3)
    frequencies = [n.frequency for n in notes]

    # Create combined signal
    def create_chord(server):
        oscs = []
        for freq in frequencies:
            if patch == "pad":
                osc = pyo.Sine(freq=freq, mul=0.3 / len(frequencies))
            else:
                osc = pyo.Phasor(freq=freq, mul=0.2 / len(frequencies))
            oscs.append(osc)

        mix = pyo.Mix(oscs)
        env = pyo.Adsr(attack=0.2, decay=0.2, sustain=0.7, release=0.5, dur=duration)
        filtered = pyo.Biquad(mix * env, freq=2000, q=0.7, type=0)
        reverbed = pyo.Freeverb(filtered, size=0.5, damp=0.5, bal=0.3)

        return reverbed.out()

    return synth._render_to_file(create_chord, output_path, duration + 1.0)


def render_progression_to_audio(
    progression: "ChordProgression",  # From music_theory module
    output_path: Path,
    bpm: float = 120.0,
    patch: str = "pad",
) -> bool:
    """Render a chord progression to audio file."""
    from .music_theory import ChordProgression

    synth = SynthesizerPatch()

    # Calculate timing
    beat_duration = 60.0 / bpm
    total_duration = sum(d * beat_duration for d in progression.durations) + 1.0

    def create_progression(server):
        outputs = []
        time_offset = 0.0

        for chord, beats in progression:
            dur = beats * beat_duration
            notes = chord.notes(octave=3)
            frequencies = [n.frequency for n in notes]

            for freq in frequencies:
                osc = pyo.Sine(freq=freq, mul=0.2 / len(frequencies))
                env = pyo.Adsr(attack=0.1, decay=0.1, sustain=0.8, release=0.2, dur=dur)
                delayed = pyo.Delay(osc * env, delay=time_offset, feedback=0)
                outputs.append(delayed)

            time_offset += dur

        mix = pyo.Mix(outputs)
        filtered = pyo.Biquad(mix, freq=2000, q=0.7, type=0)
        reverbed = pyo.Freeverb(filtered, size=0.5, damp=0.5, bal=0.3)

        return reverbed.out()

    return synth._render_to_file(create_progression, output_path, total_duration)


# =============================================================================
# Convenience Functions
# =============================================================================


def is_pyo_available() -> bool:
    """Check if Pyo is available."""
    return PYO_AVAILABLE


def get_pyo_requirements() -> dict[str, Any]:
    """Get Pyo installation requirements."""
    return {
        "package": "pip install pyo",
        "note": "Cross-platform, supports Python 3.9-3.13",
        "homepage": "https://github.com/belangeo/pyo",
        "features": [
            "Real-time audio synthesis",
            "500+ DSP objects",
            "OSC and MIDI support",
            "Granular synthesis",
            "Spectral processing",
            "Multi-channel support",
        ],
    }
