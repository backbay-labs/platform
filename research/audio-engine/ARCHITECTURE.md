# Cyntra Audio Engine - Architecture Specification

**Version:** 1.0.0
**Status:** Final Draft
**Date:** January 2026

## Executive Summary

The Cyntra Audio Engine is a comprehensive, AAA-quality adaptive audio system designed for games, films, and immersive experiences. This specification defines the complete architecture, module interfaces, data contracts, and integration patterns required to achieve professional-grade audio that rivals AAA game studios.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              CYNTRA AUDIO ENGINE                                     │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │                         HIGH-LEVEL ORCHESTRATION                              │   │
│  │                                                                                │   │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────────────┐   │   │
│  │  │  AudioDirector  │  │  SceneManager   │  │  NarrativeEventBus          │   │   │
│  │  │  (Main Entry)   │◄─┤  (Scene State)  │◄─┤  (Game → Audio Events)      │   │   │
│  │  └────────┬────────┘  └─────────────────┘  └─────────────────────────────┘   │   │
│  └───────────┼──────────────────────────────────────────────────────────────────┘   │
│              │                                                                       │
│  ┌───────────▼──────────────────────────────────────────────────────────────────┐   │
│  │                              CORE MODULES                                      │   │
│  │                                                                                │   │
│  │  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐            │   │
│  │  │  MusicTheoryCore │  │  StemOrchestrator│  │  SpatialAudioMix │            │   │
│  │  │                  │  │                  │  │                  │            │   │
│  │  │ • Scales/Chords  │  │ • Vertical Layer │  │ • HRTF/Binaural  │            │   │
│  │  │ • Progressions   │  │ • Horiz. Reseq   │  │ • Convolution    │            │   │
│  │  │ • Tension Curves │  │ • Transitions    │  │ • Atmos/Ambisonic│            │   │
│  │  │ • Leitmotifs     │  │ • Stingers       │  │ • Distance Model │            │   │
│  │  └──────────────────┘  └──────────────────┘  └──────────────────┘            │   │
│  │                                                                                │   │
│  │  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐            │   │
│  │  │  ProceduralSFX   │  │  VoiceDirector   │  │  LoudnessMaster  │            │   │
│  │  │                  │  │                  │  │                  │            │   │
│  │  │ • Modal Synth    │  │ • Emotion Curves │  │ • EBU R128 LUFS  │            │   │
│  │  │ • Foley Engine   │  │ • Prosody Ctrl   │  │ • Dynamic Range  │            │   │
│  │  │ • Weather/Amb    │  │ • Lip Sync       │  │ • Peak Limiting  │            │   │
│  │  │ • Impact Physics │  │ • Crowd Mix      │  │ • Bus Metering   │            │   │
│  │  └──────────────────┘  └──────────────────┘  └──────────────────┘            │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │                              DSP LAYER                                         │   │
│  │                                                                                │   │
│  │  ┌───────────────────────────────────────────────────────────────────────┐   │   │
│  │  │                        PyoDSP Engine                                   │   │   │
│  │  │  • Signal Chain Builder (Sverchok-style nodes)                         │   │   │
│  │  │  • Real-time Effects (Filters, Delay, Reverb, Distortion)              │   │   │
│  │  │  • Granular Synthesis                                                   │   │   │
│  │  │  • Modular Synth Patches                                                │   │   │
│  │  │  • Convolution Reverb                                                   │   │   │
│  │  └───────────────────────────────────────────────────────────────────────┘   │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│  ┌──────────────────────────────────────────────────────────────────────────────┐   │
│  │                        EXTERNAL INTEGRATIONS                                   │   │
│  │                                                                                │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │   │
│  │  │  Wwise MCP  │  │  FMOD MCP   │  │ GameSynth   │  │ Generative AI       │  │   │
│  │  │  Server     │  │  Server     │  │ MCP Server  │  │ (Suno/MusicGen)     │  │   │
│  │  │             │  │             │  │             │  │                     │  │   │
│  │  │ • WAAPI     │  │ • Studio API│  │ • Procedural│  │ • Music Generation  │  │   │
│  │  │ • RTPC      │  │ • Events    │  │ • Patches   │  │ • Voice Synthesis   │  │   │
│  │  │ • Banks     │  │ • Parameters│  │ • Weather   │  │ • SFX Generation    │  │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────────────┘  │   │
│  │                                                                                │   │
│  │  ┌─────────────────────────────────────────────────────────────────────────┐  │   │
│  │  │                     Steam Audio / Resonance Audio                       │  │   │
│  │  │  • HRTF Processing  • Occlusion  • Reflection  • Ambisonics Decode      │  │   │
│  │  └─────────────────────────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Module Specifications

### 1. MusicTheoryCore

**Status:** Implemented ✅
**Location:** `kernel/src/cyntra/universe/music_theory.py`

The foundation for all harmonic and melodic operations. Provides music theory primitives that inform adaptive music decisions.

#### Key Classes

| Class | Purpose |
|-------|---------|
| `Note` | Pitch representation with MIDI/frequency conversion |
| `Scale` | Scale patterns (major, minor, modes, exotic) |
| `Chord` | Chord construction and quality analysis |
| `ChordProgression` | Harmonic sequences with timing |
| `TensionCurve` | Emotional arc modeling (0.0-1.0 tension) |
| `ProgressionGenerator` | Tension-driven chord selection |
| `Leitmotif` | Character/location theme with transformations |
| `LeitmotifManager` | Theme database and retrieval |

#### Interfaces

```python
# Generate progression from emotional arc
def generate_from_tension(
    tension_curve: TensionCurve,
    key: Scale,
    num_measures: int = 8,
    beats_per_measure: int = 4,
) -> ChordProgression

# Transform a leitmotif
def transform_theme(
    leitmotif: Leitmotif,
    transform: ThemeTransform,  # INVERSION, RETROGRADE, AUGMENTATION, etc.
    **kwargs
) -> MelodicFragment

# Suggest next chord based on voice leading
def suggest_next_chord(
    current: Chord,
    key: Scale,
    tension_target: float = 0.5,
) -> Chord
```

---

### 2. StemOrchestrator

**Status:** To Be Implemented 🔨
**Location:** `kernel/src/cyntra/universe/stem_orchestrator.py`

Manages adaptive music playback using vertical layering and horizontal resequencing.

#### State Machine

```
                    ┌──────────────┐
                    │   AMBIENT    │◄────────────────┐
                    └──────┬───────┘                 │
                           │ tension > 0.3           │
                           ▼                         │ tension < 0.2
                    ┌──────────────┐                 │
            ┌──────►│  EXPLORATION │─────────────────┤
            │       └──────┬───────┘                 │
            │              │ combat_entered          │
            │              ▼                         │
            │       ┌──────────────┐                 │
            │       │    COMBAT    │─────────────────┤
            │       └──────┬───────┘                 │
            │              │ boss_spawn              │
            │              ▼                         │
            │       ┌──────────────┐                 │
            │       │     BOSS     │                 │
            │       └──────┬───────┘                 │
            │              │ victory/defeat          │
            │              ▼                         │
            │       ┌──────────────┐                 │
            └───────┤   VICTORY/   │─────────────────┘
                    │   DEFEAT     │
                    └──────────────┘
```

#### Vertical Layering System

```python
@dataclass
class MusicStem:
    """A single instrument/layer of a piece."""
    id: str
    audio_path: Path
    instrument: str  # "drums", "bass", "strings", "brass", "vocals", etc.
    intensity_min: float  # 0.0-1.0 threshold to fade in
    intensity_max: float  # 0.0-1.0 threshold to fade out
    volume_curve: str  # "linear", "exponential", "logarithmic"
    loop: bool = True
    sync_to_beat: bool = True

@dataclass
class AdaptiveMusicCue:
    """A complete adaptive music piece with stems."""
    id: str
    name: str
    stems: list[MusicStem]
    bpm: float
    time_signature: tuple[int, int]  # (4, 4)
    key: Scale
    duration_bars: int

    # Horizontal transition info
    intro_bars: int = 0
    outro_bars: int = 0
    transition_points: list[int] = field(default_factory=list)  # Bar numbers

class StemOrchestrator:
    """Manages adaptive music playback."""

    def __init__(self, config: OrchestratorConfig):
        self.current_cue: AdaptiveMusicCue | None = None
        self.intensity: float = 0.0
        self.music_state: MusicState = MusicState.AMBIENT
        self.stem_mixer: StemMixer
        self.transition_manager: TransitionManager

    def set_intensity(self, value: float) -> None:
        """Set global intensity (0.0-1.0), adjusts stem volumes."""

    def transition_to(
        self,
        cue: AdaptiveMusicCue,
        transition_type: TransitionType,  # CROSSFADE, STINGER, CUT, MUSICAL
        duration_bars: int = 2,
    ) -> None:
        """Transition to a new music cue."""

    def trigger_stinger(
        self,
        stinger_id: str,
        sync_to_beat: bool = True,
        duck_music: bool = True,
    ) -> None:
        """Play a one-shot musical accent."""

    def apply_leitmotif(
        self,
        leitmotif: Leitmotif,
        layer: str = "melody",
        transform: ThemeTransform = ThemeTransform.ORIGINAL,
    ) -> None:
        """Overlay a character/location theme on current music."""
```

#### Horizontal Resequencing

```python
@dataclass
class MusicSegment:
    """A horizontal segment of music."""
    id: str
    cue: AdaptiveMusicCue
    start_bar: int
    end_bar: int

    # Transition rules
    can_transition_to: list[str]  # Segment IDs
    transition_type: TransitionType
    min_plays: int = 1  # Minimum times to play before transitioning

@dataclass
class TransitionRule:
    """Rule for when to transition between segments."""
    from_segment: str
    to_segment: str
    condition: Callable[[GameState], bool]
    priority: int = 0

class HorizontalSequencer:
    """Manages segment-based music progression."""

    def __init__(self, segments: list[MusicSegment], rules: list[TransitionRule]):
        self.segments = {s.id: s for s in segments}
        self.rules = rules
        self.current_segment: MusicSegment | None = None
        self.play_count: int = 0

    def update(self, game_state: GameState) -> MusicSegment | None:
        """Check rules and return next segment if transition needed."""

    def force_transition(self, segment_id: str, immediate: bool = False) -> None:
        """Force transition to specific segment."""
```

---

### 3. SpatialAudioMix

**Status:** To Be Implemented 🔨
**Location:** `kernel/src/cyntra/universe/spatial_audio.py`

Handles 3D audio positioning, HRTF processing, and environmental effects.

#### Spatial Audio Pipeline

```
┌─────────────┐     ┌──────────────┐     ┌───────────────┐     ┌─────────────┐
│  Dry Audio  │────►│  Positioning │────►│  Occlusion/   │────►│  Binaural   │
│  Source     │     │  (Distance,  │     │  Reflection   │     │  (HRTF)     │
└─────────────┘     │  Direction)  │     └───────────────┘     └──────┬──────┘
                    └──────────────┘                                   │
                                                                       ▼
                                         ┌───────────────┐     ┌─────────────┐
                                         │  Convolution  │◄────│  Room IR    │
                                         │  Reverb       │     │  Selection  │
                                         └───────────────┘     └─────────────┘
                                                │
                                                ▼
                                         ┌───────────────┐
                                         │  Final Mix    │
                                         │  (Wet/Dry)    │
                                         └───────────────┘
```

#### Core Classes

```python
@dataclass
class SpatialSource:
    """A positioned audio source in 3D space."""
    id: str
    position: tuple[float, float, float]  # x, y, z
    audio: AudioBuffer | Path

    # Attenuation
    min_distance: float = 1.0
    max_distance: float = 100.0
    rolloff: str = "logarithmic"  # linear, logarithmic, custom

    # Spatialization
    use_hrtf: bool = True
    spread: float = 0.0  # 0.0 = point source, 1.0 = fully spread

    # Occlusion
    occlusion: float = 0.0  # 0.0 = clear, 1.0 = fully occluded

@dataclass
class Listener:
    """The audio listener (camera/player)."""
    position: tuple[float, float, float]
    forward: tuple[float, float, float]
    up: tuple[float, float, float]

@dataclass
class AcousticSpace:
    """Definition of an acoustic environment."""
    id: str
    name: str

    # Impulse response for convolution reverb
    impulse_response: Path | None = None

    # Fallback reverb parameters
    reverb_time: float = 1.0  # RT60 in seconds
    damping: float = 0.5
    room_size: float = 0.5
    wet_level: float = 0.3

    # Material absorption coefficients
    wall_absorption: float = 0.3
    floor_absorption: float = 0.2
    ceiling_absorption: float = 0.4

class SpatialAudioMix:
    """Manages spatial audio processing."""

    def __init__(self, config: SpatialConfig):
        self.sources: dict[str, SpatialSource] = {}
        self.listener: Listener
        self.current_space: AcousticSpace
        self.hrtf_processor: HRTFProcessor
        self.convolution_engine: ConvolutionReverb

    def add_source(self, source: SpatialSource) -> None:
        """Register a spatial audio source."""

    def update_source_position(
        self,
        source_id: str,
        position: tuple[float, float, float],
    ) -> None:
        """Update source position."""

    def update_listener(self, listener: Listener) -> None:
        """Update listener position and orientation."""

    def set_acoustic_space(self, space: AcousticSpace) -> None:
        """Change the acoustic environment."""

    def render(self) -> AudioBuffer:
        """Render all sources to binaural output."""

    def calculate_occlusion(
        self,
        source: SpatialSource,
        obstacles: list[Obstacle],
    ) -> float:
        """Calculate occlusion factor based on geometry."""
```

#### HRTF Processing

```python
class HRTFProcessor:
    """Head-Related Transfer Function processing for binaural audio."""

    def __init__(self, hrtf_database: Path | None = None):
        """
        Initialize with HRTF database.
        Default: CIPIC or MIT KEMAR dataset
        """
        self.database = self._load_database(hrtf_database)

    def process(
        self,
        audio: AudioBuffer,
        azimuth: float,  # Horizontal angle (-180 to 180)
        elevation: float,  # Vertical angle (-90 to 90)
        distance: float,
    ) -> AudioBuffer:
        """Apply HRTF to mono source for binaural output."""

    def process_ambisonic(
        self,
        ambisonic_audio: AudioBuffer,
        listener_rotation: tuple[float, float, float],  # yaw, pitch, roll
        order: int = 1,  # Ambisonic order
    ) -> AudioBuffer:
        """Decode ambisonics to binaural."""
```

#### Convolution Reverb

```python
class ConvolutionReverb:
    """Impulse response-based reverb processing."""

    def __init__(self, max_ir_length: int = 4 * 44100):
        self.impulse_responses: dict[str, np.ndarray] = {}
        self.current_ir: np.ndarray | None = None

    def load_impulse_response(
        self,
        ir_path: Path,
        space_id: str,
    ) -> None:
        """Load an impulse response for a space."""

    def process(
        self,
        audio: AudioBuffer,
        wet_level: float = 0.3,
    ) -> AudioBuffer:
        """Apply convolution reverb to audio."""

    def crossfade_to(
        self,
        new_ir_id: str,
        duration: float = 1.0,
    ) -> None:
        """Smoothly transition to new acoustic space."""
```

---

### 4. ProceduralSFX

**Status:** Partially Implemented ✅
**Location:** `kernel/src/cyntra/universe/pyo_synthesis.py`

Procedural sound effect generation using Pyo DSP.

#### Implemented Generators

| Generator | Sounds | Status |
|-----------|--------|--------|
| `FootstepGenerator` | Concrete, grass, gravel, wood, metal, water | ✅ |
| `ImpactGenerator` | Metal, wood, glass, stone, flesh (S/M/L) | ✅ |
| `WhooshGenerator` | Slow, medium, fast with stereo pan | ✅ |
| `AmbienceGenerator` | Forest, city, cave, wind, rain, fire | ✅ |
| `SynthesizerPatch` | Pad, lead, bass, pluck, strings | ✅ |

#### To Be Added

```python
class ModalSynthesizer:
    """Physics-based modal synthesis for realistic impacts."""

    def __init__(self):
        self.material_profiles: dict[str, ModalProfile] = {}

    def synthesize_impact(
        self,
        material: str,
        mass: float,
        velocity: float,
        surface_area: float,
    ) -> AudioBuffer:
        """Generate physics-accurate impact sound."""

class WeatherSystem:
    """Layered procedural weather soundscape."""

    def __init__(self):
        self.layers: dict[str, WeatherLayer] = {}
        self.current_weather: WeatherState

    def set_weather(
        self,
        weather_type: str,  # clear, rain, storm, snow, wind
        intensity: float,
        transition_time: float = 2.0,
    ) -> None:
        """Transition to new weather state."""

    def add_event(
        self,
        event_type: str,  # thunder, lightning, gust
        position: tuple[float, float, float] | None = None,
    ) -> None:
        """Trigger a weather event."""

class VehicleEngine:
    """Procedural engine sounds based on RPM and load."""

    def __init__(self, engine_profile: EngineProfile):
        self.profile = engine_profile

    def render(
        self,
        rpm: float,
        throttle: float,
        load: float,
    ) -> AudioBuffer:
        """Generate engine sound for current state."""
```

---

### 5. VoiceDirector

**Status:** To Be Implemented 🔨
**Location:** `kernel/src/cyntra/universe/voice_director.py`

Manages dialogue, voice performance, and lip sync.

```python
@dataclass
class VoicePerformance:
    """Parameters for voice generation."""
    emotion: str  # neutral, happy, sad, angry, scared, etc.
    intensity: float  # 0.0-1.0
    speaking_rate: float  # 0.5-2.0 (1.0 = normal)
    pitch_shift: float  # semitones (-12 to +12)

@dataclass
class DialogueCue:
    """A piece of dialogue to be spoken."""
    id: str
    text: str
    character_id: str
    performance: VoicePerformance

    # Timing
    max_duration: float | None = None

    # Context
    previous_dialogue: str | None = None  # For natural prosody

class VoiceDirector:
    """Orchestrates voice generation and playback."""

    def __init__(self, config: VoiceConfig):
        self.voice_provider: VoiceProvider  # ElevenLabs, F5TTS, etc.
        self.lip_sync_provider: LipSyncProvider
        self.character_voices: dict[str, CharacterVoice] = {}

    def register_character(
        self,
        character_id: str,
        voice: CharacterVoice,
    ) -> None:
        """Associate a voice with a character."""

    def generate_dialogue(
        self,
        cue: DialogueCue,
        generate_lip_sync: bool = True,
    ) -> VoiceResult:
        """Generate voice audio and optional lip sync data."""

    def apply_emotion_curve(
        self,
        audio: AudioBuffer,
        curve: EmotionCurve,
    ) -> AudioBuffer:
        """Apply emotional variation over time."""

    def mix_crowd(
        self,
        speakers: list[DialogueCue],
        focus_character: str | None = None,
    ) -> AudioBuffer:
        """Mix multiple speakers with appropriate levels."""
```

---

### 6. LoudnessMaster

**Status:** To Be Implemented 🔨
**Location:** `kernel/src/cyntra/universe/loudness_master.py`

Ensures consistent loudness and dynamic range per EBU R128 standards.

```python
@dataclass
class LoudnessProfile:
    """Target loudness specifications."""
    integrated_lufs: float = -16.0  # Target integrated loudness
    true_peak_dbtp: float = -1.0  # Maximum true peak
    loudness_range_lu: float = 12.0  # Target dynamic range

    # Per-bus targets
    music_lufs: float = -18.0
    dialogue_lufs: float = -14.0
    sfx_lufs: float = -16.0

class LoudnessMeter:
    """ITU-R BS.1770-4 compliant loudness metering."""

    def measure_integrated(
        self,
        audio: AudioBuffer,
    ) -> float:
        """Measure integrated loudness in LUFS."""

    def measure_momentary(
        self,
        audio: AudioBuffer,
    ) -> float:
        """Measure momentary loudness (400ms window)."""

    def measure_short_term(
        self,
        audio: AudioBuffer,
    ) -> float:
        """Measure short-term loudness (3s window)."""

    def measure_true_peak(
        self,
        audio: AudioBuffer,
    ) -> float:
        """Measure true peak in dBTP."""

class LoudnessMaster:
    """Manages overall audio loudness and mastering."""

    def __init__(self, profile: LoudnessProfile):
        self.profile = profile
        self.meter = LoudnessMeter()
        self.limiter = TruePeakLimiter()

    def normalize(
        self,
        audio: AudioBuffer,
        target_lufs: float | None = None,
    ) -> AudioBuffer:
        """Normalize audio to target loudness."""

    def apply_dynamic_range_control(
        self,
        audio: AudioBuffer,
        compression_ratio: float = 2.0,
        night_mode: bool = False,
    ) -> AudioBuffer:
        """Apply dynamic range compression."""

    def master_bus(
        self,
        music: AudioBuffer,
        dialogue: AudioBuffer,
        sfx: AudioBuffer,
        ambience: AudioBuffer,
    ) -> AudioBuffer:
        """Final mix with per-bus loudness management."""
```

---

## MCP Server Specifications

### mcp-wwise

**Purpose:** Bridge to Audiokinetic Wwise for professional interactive audio.

```python
class WwiseMCPServer:
    """MCP server for Wwise integration via PyWwise/WAAPI."""

    # Connection
    def connect(self, project_path: str) -> bool
    def disconnect(self) -> None

    # Event Control
    def post_event(self, event_name: str, game_object_id: int) -> None
    def stop_event(self, event_name: str, game_object_id: int) -> None

    # Real-Time Parameter Control
    def set_rtpc(self, rtpc_name: str, value: float, game_object_id: int) -> None
    def get_rtpc(self, rtpc_name: str, game_object_id: int) -> float

    # State Management
    def set_state(self, state_group: str, state: str) -> None
    def set_switch(self, switch_group: str, switch: str, game_object_id: int) -> None

    # Spatial
    def set_position(
        self,
        game_object_id: int,
        position: tuple[float, float, float],
        forward: tuple[float, float, float],
    ) -> None

    # SoundBank
    def load_bank(self, bank_name: str) -> bool
    def unload_bank(self, bank_name: str) -> None
```

### mcp-pyo-synth

**Purpose:** Real-time DSP and procedural synthesis server.

```python
class PyoMCPServer:
    """MCP server for Pyo-based synthesis."""

    # Server Control
    def start(self, sample_rate: int = 44100, channels: int = 2) -> bool
    def stop(self) -> None

    # Procedural SFX
    def generate_footstep(
        self,
        surface: str,
        intensity: float,
        output_path: str,
    ) -> bool

    def generate_impact(
        self,
        material: str,
        size: str,
        output_path: str,
    ) -> bool

    def generate_ambience(
        self,
        environment: str,
        duration: float,
        output_path: str,
    ) -> bool

    # Real-time Effects
    def apply_effect(
        self,
        input_path: str,
        effect_type: str,  # reverb, delay, distortion, filter
        params: dict,
        output_path: str,
    ) -> bool

    # Synthesis
    def synthesize_tone(
        self,
        frequency: float,
        duration: float,
        patch: str,
        output_path: str,
    ) -> bool

    def synthesize_melody(
        self,
        notes: list[tuple[float, float]],
        patch: str,
        output_path: str,
    ) -> bool
```

### mcp-spatial-audio

**Purpose:** Dedicated spatial audio processing server.

```python
class SpatialAudioMCPServer:
    """MCP server for spatial audio processing."""

    # HRTF
    def process_binaural(
        self,
        input_path: str,
        azimuth: float,
        elevation: float,
        distance: float,
        output_path: str,
    ) -> bool

    # Ambisonics
    def encode_to_ambisonic(
        self,
        input_path: str,
        azimuth: float,
        elevation: float,
        order: int,
        output_path: str,
    ) -> bool

    def decode_ambisonic(
        self,
        input_path: str,
        yaw: float,
        pitch: float,
        roll: float,
        output_format: str,  # binaural, 5.1, 7.1
        output_path: str,
    ) -> bool

    # Convolution
    def apply_convolution_reverb(
        self,
        input_path: str,
        ir_path: str,
        wet_level: float,
        output_path: str,
    ) -> bool

    # Occlusion
    def calculate_occlusion(
        self,
        source_pos: tuple[float, float, float],
        listener_pos: tuple[float, float, float],
        geometry: list[dict],  # Obstacle definitions
    ) -> float
```

---

## Data Contracts

### Audio Configuration Schema

```yaml
# cyntra-audio-config.yaml
version: "1.0"

audio_engine:
  sample_rate: 48000
  buffer_size: 512
  channels: 2

loudness:
  target_lufs: -16.0
  true_peak_dbtp: -1.0
  night_mode_range_lu: 6.0

spatial:
  hrtf_database: "cipic"
  max_sources: 64
  occlusion_enabled: true

music:
  default_bpm: 120
  crossfade_duration_ms: 2000
  stinger_duck_db: -6.0

voice:
  provider: "elevenlabs"
  lip_sync_enabled: true

procedural:
  pyo_enabled: true
  gamesynth_enabled: false
```

### Adaptive Music Definition Schema

```yaml
# music-cue-definition.yaml
id: "combat_theme_01"
name: "Battle of the Ancients"
bpm: 140
time_signature: [4, 4]
key: "D minor"
duration_bars: 32

stems:
  - id: "drums"
    path: "audio/music/combat_01/drums.wav"
    instrument: "percussion"
    intensity_min: 0.0
    intensity_max: 1.0

  - id: "bass"
    path: "audio/music/combat_01/bass.wav"
    instrument: "bass"
    intensity_min: 0.2
    intensity_max: 1.0

  - id: "strings_low"
    path: "audio/music/combat_01/strings_low.wav"
    instrument: "strings"
    intensity_min: 0.3
    intensity_max: 1.0

  - id: "brass"
    path: "audio/music/combat_01/brass.wav"
    instrument: "brass"
    intensity_min: 0.6
    intensity_max: 1.0

  - id: "choir"
    path: "audio/music/combat_01/choir.wav"
    instrument: "vocals"
    intensity_min: 0.8
    intensity_max: 1.0

transitions:
  intro_bars: 4
  outro_bars: 4
  transition_points: [8, 16, 24, 32]

stingers:
  - id: "enemy_spotted"
    path: "audio/stingers/combat_spotted.wav"
    sync_to_beat: true

  - id: "boss_spawn"
    path: "audio/stingers/boss_spawn.wav"
    sync_to_beat: true
    duck_music_db: -9.0
```

---

## Implementation Priority

### Phase 1: Core Foundation (Weeks 1-2)
1. ✅ MusicTheoryCore (Complete)
2. ✅ ProceduralSFX basics (Complete)
3. 🔨 StemOrchestrator - vertical layering only
4. 🔨 LoudnessMaster - basic LUFS normalization

### Phase 2: Adaptive Music (Weeks 3-4)
1. StemOrchestrator - horizontal resequencing
2. Transition system with stingers
3. Leitmotif integration
4. mcp-pyo-synth server

### Phase 3: Spatial Audio (Weeks 5-6)
1. HRTF processing with Steam Audio
2. Convolution reverb system
3. Occlusion calculation
4. mcp-spatial-audio server

### Phase 4: External Integration (Weeks 7-8)
1. mcp-wwise server (PyWwise integration)
2. VoiceDirector with emotion curves
3. Advanced weather system
4. Modal synthesis for physics

### Phase 5: Polish & Optimization (Weeks 9-10)
1. Performance optimization
2. Real-time metering UI
3. Debug visualization
4. Documentation and examples

---

## Dependencies

### Python Packages
```
pyo>=1.0.6           # DSP synthesis
pyloudnorm>=0.1.1    # Loudness metering
soundfile>=0.12.0    # Audio I/O
numpy>=1.24.0        # Array operations
scipy>=1.10.0        # Signal processing
pywwise>=1.0.0       # Wwise WAAPI (optional)
```

### External Tools
- **Steam Audio SDK** - HRTF and physics-based propagation
- **Wwise** (optional) - Professional interactive audio
- **FMOD Studio** (optional) - Alternative to Wwise
- **GameSynth** (optional) - Advanced procedural audio

---

## References

1. Audiokinetic Wwise Documentation
2. FMOD Studio User Manual
3. EBU R128 Loudness Recommendation
4. ITU-R BS.1770-4 Loudness Metering
5. Steam Audio Documentation
6. Pyo DSP Library Documentation
7. "A Composer's Guide to Game Music" - Winifred Phillips
8. GDC Talks on Adaptive Music Systems
