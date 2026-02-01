# Universe Development System Architecture

## Vision

A complete AAA studio-level pipeline for creating consistent universes, characters, and episodic content using generative AI. The system enables:

- **Consistent Characters** across unlimited video generations
- **Coherent Worlds** with persistent environments, lore, and visual style
- **Episodic Content** - mini-series, cinematics, trailers, movies
- **Game Integration** - generated content flows into Godot as playable assets
- **Deterministic Reproducibility** - any generation can be exactly recreated

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         UNIVERSE BIBLE SYSTEM                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │  World      │  │  Character  │  │  Style      │  │  Lore       │        │
│  │  Config     │  │  Sheets     │  │  LoRAs      │  │  Database   │        │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘        │
└─────────┼────────────────┼────────────────┼────────────────┼────────────────┘
          │                │                │                │
          ▼                ▼                ▼                ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         PRODUCTION PIPELINE                                  │
│                                                                              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐  │
│  │ Storyboard  │───▶│ Shot        │───▶│ Generation  │───▶│ Quality     │  │
│  │ Generator   │    │ Planner     │    │ Engine      │    │ Gates       │  │
│  └─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘  │
│        │                  │                  │                  │           │
│        ▼                  ▼                  ▼                  ▼           │
│  LLM Script Gen     Camera LoRAs      LTX-2 + LoRAs     Consistency        │
│  Scene Breakdown    Motion Planning   DALL-E → I2V      Critics            │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         ASSET EXTRACTION                                     │
│                                                                              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐  │
│  │ Video →     │    │ Video →     │    │ Video →     │    │ Audio       │  │
│  │ 3D Splat    │    │ Motion      │    │ Keyframes   │    │ Extraction  │  │
│  └─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘  │
│        │                  │                  │                  │           │
│  Gaussian Splat     DeepMotion        Frame Export        Stems/SFX        │
│  → Godot Scene      Move.ai           → Texture Pack      → Audio Bus      │
│                     → Animation                                             │
└─────────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         GAME INTEGRATION (Godot 4)                          │
│                                                                              │
│  Cinematics │ Environment Concepts │ Character Designs │ Animation Ref     │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Core Components

### 1. Universe Bible System

The foundation for consistency. Stores all canonical information about a universe.

```yaml
# fab/universes/dark_realms/universe.yaml
name: "Dark Realms"
version: "1.0.0"

style:
  aesthetic: "dark fantasy, gothic architecture, volumetric fog"
  color_palette: ["#1a1a2e", "#16213e", "#0f3460", "#e94560"]
  lighting: "dramatic chiaroscuro, god rays, candlelight"
  references:
    - "Dark Souls III cinematics"
    - "Elden Ring trailers"
    - "Game of Thrones visual style"

characters:
  - id: "kira_shadowbane"
    name: "Kira Shadowbane"
    role: "protagonist"
    physical:
      height: "tall, athletic build"
      hair: "silver-white, long, flowing"
      eyes: "heterochromia - left amber, right violet"
      skin: "pale with faint luminescent markings"
      clothing: "black leather armor with silver filigree"
    personality: "stoic, haunted past, fierce protector"
    arc: "from vengeance to redemption"
    lora_path: "loras/kira_shadowbane_v2.safetensors"
    reference_images:
      - "assets/characters/kira/reference_front.png"
      - "assets/characters/kira/reference_side.png"
      - "assets/characters/kira/expression_sheet.png"

  - id: "lord_vexar"
    name: "Lord Vexar"
    role: "antagonist"
    # ... similar structure

locations:
  - id: "ashen_citadel"
    name: "The Ashen Citadel"
    description: "A crumbling fortress atop a volcanic ridge"
    visual_notes: "black stone, rivers of lava, perpetual ash fall"
    mood: "oppressive, ancient, dangerous"
    lora_path: "loras/ashen_citadel_v1.safetensors"

lore:
  history: |
    A thousand years ago, the Sundering split the realm...
  factions:
    - name: "The Hollow Guard"
      allegiance: "neutral"
    - name: "Crimson Order"
      allegiance: "antagonist"
  magic_system: "soul-based, requires sacrifice"

audio:
  music_style: "orchestral, dark ambient, choir"
  signature_instruments: ["war drums", "cello", "ethereal vocals"]
```

### 2. Character Consistency System

Based on research from "Lights, Camera, Consistency" paper (arXiv:2512.16954):

```python
# kernel/src/cyntra/universe/character_manager.py

class CharacterManager:
    """
    Multi-stage character consistency pipeline.

    Key insight from research: Visual anchors are ESSENTIAL.
    Removing visual anchoring drops consistency from 7.99 → 0.55
    """

    def __init__(self, universe_config: UniverseConfig):
        self.universe = universe_config
        self.character_loras: dict[str, Path] = {}
        self.reference_images: dict[str, list[Image]] = {}

    async def ensure_character_assets(self, character_id: str):
        """Generate or load character reference assets."""
        character = self.universe.get_character(character_id)

        # Stage 1: Generate character reference sheet if not exists
        if not character.reference_images:
            sheet = await self.generate_character_sheet(character)
            character.reference_images = sheet

        # Stage 2: Train character LoRA if not exists
        if not character.lora_path or not Path(character.lora_path).exists():
            lora = await self.train_character_lora(character)
            character.lora_path = lora

        return character

    async def generate_character_sheet(self, character: Character) -> list[Path]:
        """
        Generate multi-view character reference using DALL-E + consistency techniques.

        Outputs:
        - Front view (neutral pose)
        - 3/4 view (action pose)
        - Side profile
        - Expression sheet (6 expressions)
        - Detail closeups (face, hands, signature items)
        """
        prompt_base = self._build_character_prompt(character)

        views = [
            f"{prompt_base}, front view, full body, neutral standing pose, character design sheet",
            f"{prompt_base}, three-quarter view, dynamic action pose, character design",
            f"{prompt_base}, side profile, full body, character design sheet",
            f"{prompt_base}, expression sheet, 6 facial expressions, portrait grid",
        ]

        images = []
        for view_prompt in views:
            img = await self.image_generator.generate(
                prompt=view_prompt,
                style=self.universe.style,
                size="1792x1024",
                quality="hd"
            )
            images.append(img)

        return images

    async def train_character_lora(
        self,
        character: Character,
        training_videos: list[Path] = None
    ) -> Path:
        """
        Train a character-specific LoRA using LTX-2 trainer.

        Options:
        1. From reference images only (faster, less motion consistency)
        2. From reference images + sample videos (better motion)
        """
        config = LoRATrainingConfig(
            base_model="ltx-2-19b-dev",
            output_name=f"{character.id}_lora",
            training_data=character.reference_images + (training_videos or []),
            lora_rank=64,
            learning_rate=1e-4,
            num_steps=1000,
            trigger_word=character.name.lower().replace(" ", "_"),
        )

        return await self.trainer.train(config)
```

### 3. Shot Planning & Generation

```python
# kernel/src/cyntra/universe/shot_planner.py

class ShotPlanner:
    """
    Filmmaker-style shot planning with LLM script generation.

    Pipeline:
    1. Story prompt → LLM generates production script (JSON blueprint)
    2. Blueprint → Shot breakdown with camera/character/action details
    3. Each shot → Initial frame (I2I) → Video generation (I2V)
    4. Temporal bridge: last frame of scene N → first frame of scene N+1
    """

    CAMERA_LORAS = {
        "dolly_in": "ltx-2-19b-lora-camera-control-dolly-in.safetensors",
        "dolly_out": "ltx-2-19b-lora-camera-control-dolly-out.safetensors",
        "dolly_left": "ltx-2-19b-lora-camera-control-dolly-left.safetensors",
        "dolly_right": "ltx-2-19b-lora-camera-control-dolly-right.safetensors",
        "jib_up": "ltx-2-19b-lora-camera-control-jib-up.safetensors",
        "jib_down": "ltx-2-19b-lora-camera-control-jib-down.safetensors",
        "static": "ltx-2-19b-lora-camera-control-static.safetensors",
    }

    async def generate_production_script(
        self,
        story_prompt: str,
        universe: UniverseConfig,
        duration_seconds: int = 60,
    ) -> ProductionScript:
        """
        Use LLM to generate a detailed production script.

        Output structure (JSON blueprint):
        - story_analysis: themes, tone, art_style
        - character_sheets: characters with physical descriptions
        - scene_breakdown: sequential scenes with:
          - duration
          - setting (from universe locations)
          - characters present
          - action description
          - camera movement
          - visual notes
          - audio cues
        """
        system_prompt = f"""
        You are a cinematic director creating a production script.

        Universe: {universe.name}
        Style: {universe.style.aesthetic}
        Available Characters: {[c.name for c in universe.characters]}
        Available Locations: {[l.name for l in universe.locations]}

        Generate a detailed JSON production script with:
        1. Scene-by-scene breakdown (5-10 second scenes)
        2. Specific camera movements (dolly, jib, static, pan)
        3. Character actions and expressions
        4. Visual atmosphere notes
        5. Sound design cues

        Total duration: {duration_seconds} seconds
        """

        response = await self.llm.generate(
            system=system_prompt,
            user=story_prompt,
            response_format="json"
        )

        return ProductionScript.parse(response)

    async def generate_episode(
        self,
        script: ProductionScript,
        universe: UniverseConfig,
    ) -> Path:
        """
        Generate complete episode from production script.

        Uses temporal bridging for scene continuity.
        """
        clips = []
        previous_frame = None

        for scene in script.scenes:
            # Ensure character assets exist
            for char_id in scene.characters:
                await self.character_manager.ensure_character_assets(char_id)

            # Stage 1: Generate initial frame (I2I)
            initial_frame = await self.generate_initial_frame(
                scene=scene,
                universe=universe,
                previous_frame=previous_frame,  # Temporal bridge
            )

            # Stage 2: Generate video clip (I2V)
            clip = await self.generate_scene_clip(
                scene=scene,
                initial_frame=initial_frame,
                universe=universe,
            )

            # Store last frame for next scene's temporal bridge
            previous_frame = self.extract_last_frame(clip)
            clips.append(clip)

        # Stage 3: Composite final video
        return await self.compositor.merge(
            clips=clips,
            audio_config=script.audio,
            transitions=script.transitions,
        )
```

### 4. Quality Gates for Consistency

```yaml
# fab/gates/universe_consistency_v001.yaml
name: "universe_consistency"
version: "1.0.0"

critics:
  - name: "character_identity"
    type: "dino_similarity"
    config:
      model: "dinov2-large"
      threshold: 0.75
      compare_to: "character_reference_images"
      mask_background: true  # Use CLIPSeg to isolate character
    weight: 0.3

  - name: "style_consistency"
    type: "clip_similarity"
    config:
      model: "clip-vit-large"
      reference_prompt: "${universe.style.aesthetic}"
      threshold: 0.80
    weight: 0.25

  - name: "world_coherence"
    type: "cotracker_stability"
    config:
      model: "cotracker2"
      min_visibility_duration: 0.7
      motion_threshold: "adaptive"
    weight: 0.2

  - name: "prompt_adherence"
    type: "llm_judge"
    config:
      model: "gemini-2.5-flash"
      criteria:
        - "Does the video match the scene description?"
        - "Are character actions correct?"
        - "Is the camera movement as specified?"
      min_score: 4.0  # out of 5
    weight: 0.25

verdict:
  pass_threshold: 0.80

repair:
  on_character_fail: "regenerate_with_stronger_lora"
  on_style_fail: "apply_style_transfer_post"
  on_motion_fail: "reduce_dynamic_degree"
```

### 5. Asset Extraction Pipeline

```python
# kernel/src/cyntra/universe/asset_extractor.py

class AssetExtractor:
    """
    Extract game-ready assets from generated videos.
    """

    async def video_to_3d_environment(
        self,
        video: Path,
        output_format: str = "gaussian_splat"
    ) -> Path:
        """
        Convert video to 3D scene using Gaussian Splatting.

        Pipeline:
        1. Extract frames at regular intervals
        2. Run COLMAP for camera pose estimation
        3. Train 3D Gaussian Splat
        4. Export to Godot-compatible format
        """
        # Extract frames
        frames = await self.extract_frames(video, fps=2)

        # COLMAP SfM
        cameras = await self.colmap_sfm(frames)

        # Train Gaussian Splat
        splat = await self.train_gaussian_splat(frames, cameras)

        # Export
        if output_format == "gaussian_splat":
            return await self.export_splat_godot(splat)
        elif output_format == "mesh":
            return await self.splat_to_mesh(splat)

    async def video_to_motion_capture(
        self,
        video: Path,
        character_rig: str = "humanoid"
    ) -> Path:
        """
        Extract motion data from video.

        Uses DeepMotion/Move.ai style pipeline:
        1. Pose estimation per frame
        2. Temporal smoothing
        3. Retargeting to game rig
        4. Export as animation resource
        """
        poses = await self.estimate_poses(video)
        smoothed = await self.temporal_smooth(poses)
        animation = await self.retarget_to_rig(smoothed, character_rig)

        return await self.export_godot_animation(animation)

    async def extract_character_textures(
        self,
        video: Path,
        character_id: str,
    ) -> dict[str, Path]:
        """
        Extract texture maps from character in video.

        Outputs:
        - Albedo/diffuse map
        - Normal map (estimated)
        - Roughness map (estimated)
        """
        # Segment character from video
        masks = await self.segment_character(video, character_id)

        # Super-resolution on best frames
        best_frames = await self.select_best_frames(video, masks)

        # Generate texture maps
        textures = await self.generate_pbr_maps(best_frames)

        return textures
```

### 6. Integration with Existing Fab Pipeline

```yaml
# fab/worlds/dark_realms_episode_01/world.yaml
name: "dark_realms_episode_01"
type: "cinematic"

universe: "dark_realms"

stages:
  - name: "script_generation"
    type: "llm"
    config:
      prompt: |
        Create a 2-minute cinematic introducing Kira Shadowbane
        as she approaches the Ashen Citadel for the first time.
        Build tension, show her determination, hint at the dangers ahead.

  - name: "shot_planning"
    type: "shot_planner"
    config:
      use_camera_loras: true
      default_camera: "cinematic"

  - name: "video_generation"
    type: "ltx2"
    config:
      model: "ltx-2-19b-distilled-fp8"
      loras:
        - path: "${universe.characters.kira_shadowbane.lora_path}"
          strength: 0.9
        - path: "${universe.locations.ashen_citadel.lora_path}"
          strength: 0.7
      quality: "production"

  - name: "consistency_gate"
    type: "gate"
    config:
      gate_file: "fab/gates/universe_consistency_v001.yaml"

  - name: "asset_extraction"
    type: "extractor"
    config:
      extract_3d: true
      extract_motion: true
      extract_textures: true

  - name: "godot_export"
    type: "godot"
    config:
      output_dir: "game/cinematics/episode_01"
      formats:
        - "video_cutscene"
        - "environment_splat"
        - "animation_library"
```

---

## Implementation Roadmap

### Phase 1: Foundation (Week 1-2)
- [ ] Universe Bible schema and parser
- [ ] Character sheet generation (DALL-E integration)
- [ ] Basic LTX-2 pipeline with character image conditioning
- [ ] RunPod infrastructure for training

### Phase 2: Consistency (Week 3-4)
- [ ] Character LoRA training pipeline
- [ ] Style LoRA training pipeline
- [ ] Temporal bridging for multi-scene generation
- [ ] DINO-based consistency critics

### Phase 3: Production (Week 5-6)
- [ ] LLM script generation with JSON blueprints
- [ ] Camera LoRA integration
- [ ] Shot planning system
- [ ] Quality gates integration

### Phase 4: Asset Extraction (Week 7-8)
- [ ] Video → Gaussian Splat pipeline
- [ ] Video → Motion capture extraction
- [ ] Texture extraction system
- [ ] Godot export integration

### Phase 5: Polish (Week 9-10)
- [ ] Audio generation/sync
- [ ] Batch generation on RunPod
- [ ] Review/approval workflow UI
- [ ] Episode composition system

---

## Key Technical Insights

### From Research

1. **Visual Anchors are Critical**
   - Paper: "Lights, Camera, Consistency" (arXiv:2512.16954)
   - Finding: Removing I2I seed frame drops consistency 7.99 → 0.55
   - Implementation: Always generate initial frame before I2V

2. **Temporal Bridging**
   - Use last frame of scene N as input for scene N+1
   - Enables smooth narrative flow across cuts

3. **Character LoRAs + Reference Images**
   - LoRAs alone insufficient for identity
   - Need both: LoRA for style + reference image for anchor

4. **Motion-Dependent Stability**
   - Consistency degrades under high motion
   - Use static camera LoRA for critical identity shots
   - Reserve dynamic cameras for action without close character focus

### LTX-2 Specific

1. **Available Camera LoRAs**
   - Dolly (in/out/left/right)
   - Jib (up/down)
   - Static
   - Combinable with character LoRAs

2. **IC-LoRA for Control**
   - Canny edge control
   - Depth control
   - Pose control
   - Detailer for enhancement

3. **Training Requirements**
   - 80GB+ VRAM recommended
   - Can train on A100 via RunPod
   - ~1000 steps for character LoRA

---

## Cost Estimates

### RunPod (A100 80GB @ $1.49/hr)

| Task | Duration | Cost |
|------|----------|------|
| Character LoRA training (1 char) | ~2 hrs | ~$3 |
| Style LoRA training | ~4 hrs | ~$6 |
| 1-minute episode generation | ~30 min | ~$0.75 |
| Gaussian splat training | ~1 hr | ~$1.50 |

### Per Episode (2 minutes)
- Script generation: ~$0.10 (LLM)
- Video generation: ~$1.50 (10-15 shots)
- Quality gates: ~$0.20
- Asset extraction: ~$1.50
- **Total: ~$3.30 per 2-min episode**

### Universe Setup (one-time)
- 5 character LoRAs: ~$15
- 3 location LoRAs: ~$18
- Style LoRA: ~$6
- **Total: ~$40 for full universe**

---

## File Structure

```
fab/
├── universes/
│   └── dark_realms/
│       ├── universe.yaml           # Universe bible
│       ├── characters/
│       │   ├── kira_shadowbane/
│       │   │   ├── reference_front.png
│       │   │   ├── reference_side.png
│       │   │   ├── expression_sheet.png
│       │   │   └── training_data/
│       │   └── lord_vexar/
│       ├── locations/
│       │   └── ashen_citadel/
│       ├── loras/
│       │   ├── kira_shadowbane_v2.safetensors
│       │   ├── ashen_citadel_v1.safetensors
│       │   └── dark_realms_style_v1.safetensors
│       └── episodes/
│           └── episode_01/
│               ├── script.json
│               ├── shots/
│               ├── output/
│               └── assets/
│
├── gates/
│   └── universe_consistency_v001.yaml
│
└── worlds/
    └── dark_realms_episode_01/
        └── world.yaml
```

---

## Next Steps

1. **Stop the RunPod** (save costs while planning)
2. **Create universe bible schema** in kernel
3. **Test character LoRA training** with LTX-2 trainer
4. **Build shot planner** with LLM script generation
5. **Integrate with existing fab pipeline**
