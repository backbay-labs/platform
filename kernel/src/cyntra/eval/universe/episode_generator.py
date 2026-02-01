"""
Episode Generator - Orchestrate multi-scene video generation with temporal bridging.

Pipeline:
1. Load universe bible and character references
2. Generate production script from story prompt (ShotPlanner)
3. For each scene:
   a. Generate initial frame (I2I with character reference)
   b. Generate video from initial frame (I2V with LTX-2)
   c. Extract last frame for temporal bridging to next scene
4. Run quality critics on generated content
5. Concatenate and finalize episode

Key insight from research: Temporal bridging (using last frame as input
for next scene) is essential for narrative coherence.
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx
import structlog

from .bible import UniverseBible, load_bible
from .character_manager import CharacterManager
from .shot_planner import (
    CameraMovement,
    ProductionScript,
    Scene,
    Shot,
    ShotPlanner,
    load_script,
    save_script,
)
from .audio_integration import (
    AudioDirector,
    AudioMixSettings,
    AudioPostProcessor,
    MusicCue,
    MusicProvider,
    VoiceProvider,
)

logger = structlog.get_logger()


@dataclass
class GeneratedShot:
    """Result of generating a single shot."""

    shot_id: str
    video_path: Path | None = None
    initial_frame_path: Path | None = None
    last_frame_path: Path | None = None
    duration_seconds: float = 0.0
    prompt_used: str = ""
    generation_time_seconds: float = 0.0
    success: bool = False
    error: str | None = None

    # Audio outputs
    dialogue_audio: Path | None = None
    sfx_audio: list[Path] = field(default_factory=list)
    video_with_audio: Path | None = None  # Video muxed with dialogue


@dataclass
class GeneratedScene:
    """Result of generating a scene."""

    scene_id: str
    shots: list[GeneratedShot] = field(default_factory=list)
    concatenated_video: Path | None = None
    first_frame: Path | None = None
    last_frame: Path | None = None
    total_duration: float = 0.0
    success: bool = False

    # Audio outputs
    music_audio: Path | None = None
    mixed_audio: Path | None = None  # All audio mixed together
    video_with_audio: Path | None = None  # Scene video with full audio mix


@dataclass
class GeneratedEpisode:
    """Result of generating a complete episode."""

    title: str
    scenes: list[GeneratedScene] = field(default_factory=list)
    final_video: Path | None = None
    total_duration: float = 0.0
    generation_stats: dict = field(default_factory=dict)
    quality_results: dict = field(default_factory=dict)
    success: bool = False

    # Audio outputs
    final_audio_mix: Path | None = None  # Full audio mix for episode
    final_video_with_audio: Path | None = None  # Final video with audio
    audio_stats: dict = field(default_factory=dict)  # Audio generation stats


@dataclass
class LTX2Config:
    """Configuration for LTX-2 video generation."""

    # Model paths (on RunPod or local)
    model_path: str = "Lightricks/LTX-Video-0.9.5-distilled"
    upscaler_path: str = "Lightricks/LTX-Video-0.9.5-spatial-upscaler"

    # Generation parameters
    width: int = 768
    height: int = 512
    num_frames: int = 97  # ~4 seconds at 24fps
    fps: int = 24
    num_inference_steps: int = 8  # Distilled model needs fewer steps
    guidance_scale: float = 1.0

    # I2I settings
    image_cond_noise_scale: float = 0.15  # Lower = more faithful to input

    # LoRA settings
    camera_lora_path: str | None = None
    character_lora_path: str | None = None
    lora_scale: float = 1.0


class EpisodeGenerator:
    """
    Generate complete multi-scene episodes with temporal bridging.

    Orchestrates:
    - Character reference preparation
    - Script generation or loading
    - Per-shot video generation (I2I → I2V)
    - Audio generation (dialogue, music, SFX)
    - Lip sync application
    - Temporal bridging between scenes
    - Quality gate evaluation
    - Final video assembly with audio
    """

    def __init__(
        self,
        bible: UniverseBible,
        output_dir: Path,
        openai_api_key: str | None = None,
        ltx2_config: LTX2Config | None = None,
        runpod_endpoint: str | None = None,
        # Audio options
        generate_audio: bool = True,
        music_provider: MusicProvider = MusicProvider.MUSICGEN,
        voice_provider: VoiceProvider = VoiceProvider.ELEVENLABS,
        apply_lip_sync: bool = True,
    ):
        self.bible = bible
        self.output_dir = output_dir
        self.openai_api_key = openai_api_key or os.environ.get("OPENAI_API_KEY")
        self.ltx2_config = ltx2_config or LTX2Config()
        self.runpod_endpoint = runpod_endpoint

        # Audio settings
        self.generate_audio = generate_audio
        self.apply_lip_sync = apply_lip_sync

        self.character_manager = CharacterManager(
            bible=bible,
            openai_api_key=self.openai_api_key,
            output_dir=output_dir / "assets",
        )
        self.shot_planner = ShotPlanner(
            bible=bible,
            openai_api_key=self.openai_api_key,
        )

        # Audio director
        self.audio_director: AudioDirector | None = None
        if generate_audio:
            self.audio_director = AudioDirector(
                bible=bible,
                output_dir=output_dir / "audio",
                music_provider=music_provider,
                voice_provider=voice_provider,
            )
        self._audio_post_processor = AudioPostProcessor()

        self._client: httpx.AsyncClient | None = None

    async def _ensure_client(self) -> httpx.AsyncClient:
        """Ensure HTTP client exists."""
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=300.0)  # 5 min for video gen
        return self._client

    async def close(self) -> None:
        """Clean up resources."""
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
            self._client = None
        await self.character_manager.close()
        await self.shot_planner.close()

    async def generate_episode(
        self,
        story_prompt: str | None = None,
        script: ProductionScript | None = None,
        script_path: Path | None = None,
        target_duration: float = 60.0,
        run_critics: bool = True,
    ) -> GeneratedEpisode:
        """
        Generate a complete episode.

        Args:
            story_prompt: Natural language story description
            script: Pre-existing ProductionScript object
            script_path: Path to saved script JSON
            target_duration: Target duration in seconds (for script generation)
            run_critics: Whether to run quality critics

        Returns:
            GeneratedEpisode with all generated content
        """
        episode_dir = self.output_dir / "episodes" / f"ep_{_timestamp()}"
        episode_dir.mkdir(parents=True, exist_ok=True)

        logger.info("Starting episode generation", output_dir=str(episode_dir))

        # 1. Get or generate script
        if script is None:
            if script_path:
                script = load_script(script_path)
                logger.info("Loaded script", path=str(script_path))
            elif story_prompt:
                logger.info("Generating script from prompt")
                script = await self.shot_planner.generate_script(
                    story_prompt=story_prompt,
                    target_duration=target_duration,
                )
                # Save generated script
                save_script(script, episode_dir / "script.json")
                logger.info("Script generated", scenes=len(script.scenes))
            else:
                raise ValueError("Must provide story_prompt, script, or script_path")

        # 2. Ensure character assets
        for char_id in script.all_characters():
            try:
                await self.character_manager.ensure_character_assets(char_id)
            except Exception as e:
                logger.warning("Failed to ensure character assets", char_id=char_id, error=str(e))

        # 3. Generate scenes with temporal bridging
        generated_scenes = []
        previous_last_frame: Path | None = None

        for scene in script.scenes:
            logger.info("Generating scene", scene_id=scene.scene_id, title=scene.title)

            scene_dir = episode_dir / scene.scene_id
            scene_dir.mkdir(parents=True, exist_ok=True)

            # Use previous scene's last frame for bridging
            bridge_frame = previous_last_frame if scene.bridge_from_previous else None

            gen_scene = await self._generate_scene(
                scene=scene,
                output_dir=scene_dir,
                bridge_frame=bridge_frame,
            )
            generated_scenes.append(gen_scene)

            # Update bridge frame for next scene
            if gen_scene.last_frame:
                previous_last_frame = gen_scene.last_frame

        # 4. Concatenate all scene videos
        final_video = await self._concatenate_scenes(
            generated_scenes,
            episode_dir / "final.mp4",
        )

        # 5. Generate episode-level audio
        final_audio_mix = None
        final_video_with_audio = None
        audio_stats = {}

        if self.generate_audio:
            final_audio_mix, audio_stats = await self._generate_episode_audio(
                generated_scenes,
                episode_dir,
            )

            # Mux final audio with final video
            if final_video and final_audio_mix:
                final_video_with_audio = await self._mux_audio_video(
                    video_path=final_video,
                    audio_path=final_audio_mix,
                    output_path=episode_dir / "final_with_audio.mp4",
                )

                if final_video_with_audio:
                    logger.info("Created final video with audio", path=str(final_video_with_audio))

        # 6. Run quality critics
        quality_results = {}
        if run_critics:
            quality_results = await self._run_quality_critics(
                generated_scenes,
                script,
            )

        # 7. Build result
        total_duration = sum(s.total_duration for s in generated_scenes)
        episode = GeneratedEpisode(
            title=script.title,
            scenes=generated_scenes,
            final_video=final_video,
            total_duration=total_duration,
            generation_stats={
                "num_scenes": len(generated_scenes),
                "num_shots": sum(len(s.shots) for s in generated_scenes),
                "output_dir": str(episode_dir),
            },
            quality_results=quality_results,
            success=all(s.success for s in generated_scenes),
            final_audio_mix=final_audio_mix,
            final_video_with_audio=final_video_with_audio,
            audio_stats=audio_stats,
        )

        # Save episode metadata
        self._save_episode_metadata(episode, episode_dir / "episode.json")

        logger.info(
            "Episode generation complete",
            success=episode.success,
            duration=total_duration,
            has_audio=final_video_with_audio is not None,
        )

        return episode

    async def _generate_scene(
        self,
        scene: Scene,
        output_dir: Path,
        bridge_frame: Path | None = None,
    ) -> GeneratedScene:
        """Generate all shots in a scene, including audio."""
        generated_shots = []
        current_bridge = bridge_frame

        for shot in scene.shots:
            shot_dir = output_dir / shot.shot_id
            shot_dir.mkdir(parents=True, exist_ok=True)

            gen_shot = await self._generate_shot(
                shot=shot,
                output_dir=shot_dir,
                initial_frame=current_bridge,
            )
            generated_shots.append(gen_shot)

            # Use this shot's last frame for next shot
            if gen_shot.last_frame_path:
                current_bridge = gen_shot.last_frame_path

        # Concatenate shots within scene
        concatenated = None
        if generated_shots:
            video_paths = [s.video_path for s in generated_shots if s.video_path]
            if video_paths:
                concatenated = await self._concatenate_videos(
                    video_paths,
                    output_dir / "scene.mp4",
                )

        # Generate scene-level audio (music)
        music_audio = None
        mixed_audio = None
        video_with_audio = None

        if self.generate_audio and self.audio_director:
            # Generate music cue for scene
            music_audio = await self._generate_scene_music(
                scene=scene,
                shots=generated_shots,
                output_dir=output_dir,
            )

            # Mix all audio tracks (dialogue, music, sfx)
            mixed_audio = await self._mix_scene_audio(
                scene=scene,
                shots=generated_shots,
                music_path=music_audio,
                output_dir=output_dir,
            )

            # Mux audio with video
            if concatenated and mixed_audio:
                video_with_audio = await self._mux_audio_video(
                    video_path=concatenated,
                    audio_path=mixed_audio,
                    output_path=output_dir / "scene_with_audio.mp4",
                )

        return GeneratedScene(
            scene_id=scene.scene_id,
            shots=generated_shots,
            concatenated_video=concatenated,
            first_frame=generated_shots[0].initial_frame_path if generated_shots else None,
            last_frame=generated_shots[-1].last_frame_path if generated_shots else None,
            total_duration=sum(s.duration_seconds for s in generated_shots),
            success=all(s.success for s in generated_shots),
            music_audio=music_audio,
            mixed_audio=mixed_audio,
            video_with_audio=video_with_audio,
        )

    async def _generate_shot(
        self,
        shot: Shot,
        output_dir: Path,
        initial_frame: Path | None = None,
    ) -> GeneratedShot:
        """Generate a single shot."""
        import time

        start_time = time.time()

        # Build video prompt
        prompt = shot.to_video_prompt(self.bible)

        # Get character reference if available
        char_reference = None
        if shot.characters:
            char_reference = self.character_manager.get_best_reference(shot.characters[0])

        # 1. Generate initial frame if not provided
        if initial_frame is None:
            initial_frame = await self._generate_initial_frame(
                prompt=prompt,
                output_path=output_dir / "initial_frame.png",
                reference_image=char_reference,
            )

        if initial_frame is None:
            return GeneratedShot(
                shot_id=shot.shot_id,
                error="Failed to generate initial frame",
            )

        # 2. Generate video from initial frame
        video_path = await self._generate_video(
            prompt=prompt,
            initial_frame=initial_frame,
            output_path=output_dir / "video.mp4",
            duration=shot.duration,
            camera_movement=shot.camera_movement,
            character_lora=self._get_character_lora(shot.characters),
        )

        if video_path is None:
            return GeneratedShot(
                shot_id=shot.shot_id,
                initial_frame_path=initial_frame,
                error="Failed to generate video",
            )

        # 3. Extract last frame for bridging
        last_frame = await self._extract_last_frame(
            video_path,
            output_dir / "last_frame.png",
        )

        # 4. Generate audio for shot
        dialogue_audio = None
        sfx_audio = []
        video_with_audio = None

        if self.generate_audio and self.audio_director:
            # Generate dialogue if shot has dialogue
            if shot.dialogue and shot.characters:
                # Use first character as speaker
                speaker_id = shot.characters[0]
                dialogue_result = await self.audio_director.generate_dialogue(
                    character_id=speaker_id,
                    text=shot.dialogue,
                    output_path=output_dir / "dialogue.wav",
                    emotion=shot.emotion or None,
                )
                if dialogue_result.success and dialogue_result.output_path:
                    dialogue_audio = dialogue_result.output_path
                    logger.debug(
                        "Generated dialogue",
                        shot_id=shot.shot_id,
                        character=speaker_id,
                        path=str(dialogue_audio),
                    )

                    # Apply lip sync if enabled
                    if self.apply_lip_sync and dialogue_audio:
                        lip_sync_result = await self.audio_director.apply_lip_sync(
                            video_path=video_path,
                            audio_path=dialogue_audio,
                            output_path=output_dir / "video_lipsync.mp4",
                        )
                        if lip_sync_result.success and lip_sync_result.output_path:
                            video_with_audio = lip_sync_result.output_path
                            logger.debug("Applied lip sync", path=str(video_with_audio))

            # Generate sound effects if specified
            for i, sfx_desc in enumerate(shot.sfx):
                sfx_result = await self.audio_director.generate_sound_effect(
                    description=sfx_desc,
                    output_path=output_dir / f"sfx_{i:03d}.wav",
                    duration_seconds=min(shot.duration, 5.0),
                )
                if sfx_result.success and sfx_result.output_path:
                    sfx_audio.append(sfx_result.output_path)

        return GeneratedShot(
            shot_id=shot.shot_id,
            video_path=video_path,
            initial_frame_path=initial_frame,
            last_frame_path=last_frame,
            duration_seconds=shot.duration,
            prompt_used=prompt,
            generation_time_seconds=time.time() - start_time,
            success=True,
            dialogue_audio=dialogue_audio,
            sfx_audio=sfx_audio,
            video_with_audio=video_with_audio,
        )

    async def _generate_initial_frame(
        self,
        prompt: str,
        output_path: Path,
        reference_image: Path | None = None,
    ) -> Path | None:
        """Generate initial frame using DALL-E (or I2I if reference provided)."""
        if not self.openai_api_key:
            logger.warning("No OpenAI key - cannot generate initial frame")
            return None

        client = await self._ensure_client()

        # For now, use DALL-E 3 for initial frame
        # TODO: Implement I2I with character reference using SDXL or similar
        try:
            response = await client.post(
                "https://api.openai.com/v1/images/generations",
                headers={
                    "Authorization": f"Bearer {self.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "dall-e-3",
                    "prompt": f"A cinematic still frame: {prompt}",
                    "n": 1,
                    "size": "1792x1024",
                    "quality": "hd",
                },
            )

            response.raise_for_status()
            data = response.json()

            if "error" in data:
                logger.error("DALL-E error", error=data["error"])
                return None

            image_url = data["data"][0]["url"]

            # Download image
            img_response = await client.get(image_url)
            img_response.raise_for_status()

            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(img_response.content)

            logger.debug("Generated initial frame", path=str(output_path))
            return output_path

        except Exception as e:
            logger.error("Failed to generate initial frame", error=str(e))
            return None

    async def _generate_video(
        self,
        prompt: str,
        initial_frame: Path,
        output_path: Path,
        duration: float,
        camera_movement: CameraMovement = CameraMovement.STATIC,
        character_lora: str | None = None,
    ) -> Path | None:
        """
        Generate video using LTX-2.

        Requires either:
        - RunPod endpoint with LTX-2 deployed
        - Local LTX-2 installation
        """
        # Calculate frames from duration
        num_frames = int(duration * self.ltx2_config.fps)
        # LTX-2 expects specific frame counts (8n+1)
        num_frames = ((num_frames - 1) // 8) * 8 + 1
        num_frames = max(25, min(257, num_frames))  # Clamp to valid range

        if self.runpod_endpoint:
            return await self._generate_video_runpod(
                prompt=prompt,
                initial_frame=initial_frame,
                output_path=output_path,
                num_frames=num_frames,
                camera_movement=camera_movement,
                character_lora=character_lora,
            )
        else:
            return await self._generate_video_local(
                prompt=prompt,
                initial_frame=initial_frame,
                output_path=output_path,
                num_frames=num_frames,
                camera_movement=camera_movement,
                character_lora=character_lora,
            )

    async def _generate_video_runpod(
        self,
        prompt: str,
        initial_frame: Path,
        output_path: Path,
        num_frames: int,
        camera_movement: CameraMovement,
        character_lora: str | None,
    ) -> Path | None:
        """Generate video via RunPod endpoint."""
        # TODO: Implement RunPod serverless endpoint for LTX-2
        # This would POST to a RunPod handler that runs LTX-2
        logger.warning("RunPod video generation not yet implemented")
        return None

    async def _generate_video_local(
        self,
        prompt: str,
        initial_frame: Path,
        output_path: Path,
        num_frames: int,
        camera_movement: CameraMovement,
        character_lora: str | None,
    ) -> Path | None:
        """
        Generate video using local LTX-2 installation.

        Requires LTX-2 to be installed and available via CLI.
        """
        # Check if ltx2 CLI is available
        try:
            result = subprocess.run(
                ["python", "-c", "import ltx_video"],
                capture_output=True,
                timeout=10,
            )
            if result.returncode != 0:
                logger.warning("LTX-2 not available locally")
                return None
        except (subprocess.TimeoutExpired, FileNotFoundError):
            logger.warning("LTX-2 not available locally")
            return None

        # Build command for LTX-2 inference
        # This assumes the LTX-2 inference script is available
        cmd = [
            "python", "-m", "ltx_video.inference",
            "--prompt", prompt,
            "--input-image", str(initial_frame),
            "--output", str(output_path),
            "--num-frames", str(num_frames),
            "--height", str(self.ltx2_config.height),
            "--width", str(self.ltx2_config.width),
            "--num-inference-steps", str(self.ltx2_config.num_inference_steps),
            "--guidance-scale", str(self.ltx2_config.guidance_scale),
            "--image-cond-noise-scale", str(self.ltx2_config.image_cond_noise_scale),
        ]

        # Add camera LoRA if applicable
        if camera_movement != CameraMovement.STATIC:
            camera_lora = self._get_camera_lora_path(camera_movement)
            if camera_lora:
                cmd.extend(["--lora-path", camera_lora])

        # Add character LoRA if provided
        if character_lora:
            cmd.extend(["--lora-path", character_lora])

        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                timeout=600,  # 10 minute timeout for video gen
            )

            if result.returncode == 0 and output_path.exists():
                logger.debug("Generated video", path=str(output_path))
                return output_path
            else:
                logger.error(
                    "Video generation failed",
                    returncode=result.returncode,
                    stderr=result.stderr.decode()[:500],
                )
                return None

        except subprocess.TimeoutExpired:
            logger.error("Video generation timed out")
            return None
        except Exception as e:
            logger.error("Video generation error", error=str(e))
            return None

    async def _extract_last_frame(
        self,
        video_path: Path,
        output_path: Path,
    ) -> Path | None:
        """Extract the last frame from a video for temporal bridging."""
        try:
            # Use ffmpeg to extract last frame
            result = subprocess.run(
                [
                    "ffmpeg", "-y",
                    "-sseof", "-0.1",  # Seek to 0.1s before end
                    "-i", str(video_path),
                    "-frames:v", "1",
                    "-q:v", "2",
                    str(output_path),
                ],
                capture_output=True,
                timeout=30,
            )

            if result.returncode == 0 and output_path.exists():
                return output_path
            else:
                logger.warning("Failed to extract last frame", stderr=result.stderr.decode()[:200])
                return None

        except Exception as e:
            logger.error("Frame extraction error", error=str(e))
            return None

    async def _concatenate_videos(
        self,
        video_paths: list[Path],
        output_path: Path,
    ) -> Path | None:
        """Concatenate multiple videos using ffmpeg."""
        if not video_paths:
            return None

        if len(video_paths) == 1:
            shutil.copy(video_paths[0], output_path)
            return output_path

        try:
            # Create concat file
            with tempfile.NamedTemporaryFile(mode="w", suffix=".txt", delete=False) as f:
                for vp in video_paths:
                    f.write(f"file '{vp}'\n")
                concat_file = f.name

            result = subprocess.run(
                [
                    "ffmpeg", "-y",
                    "-f", "concat",
                    "-safe", "0",
                    "-i", concat_file,
                    "-c", "copy",
                    str(output_path),
                ],
                capture_output=True,
                timeout=120,
            )

            os.unlink(concat_file)

            if result.returncode == 0 and output_path.exists():
                return output_path
            else:
                logger.warning("Video concatenation failed", stderr=result.stderr.decode()[:200])
                return None

        except Exception as e:
            logger.error("Concatenation error", error=str(e))
            return None

    async def _concatenate_scenes(
        self,
        scenes: list[GeneratedScene],
        output_path: Path,
    ) -> Path | None:
        """Concatenate all scene videos into final episode."""
        video_paths = [
            s.concatenated_video for s in scenes
            if s.concatenated_video and s.concatenated_video.exists()
        ]
        return await self._concatenate_videos(video_paths, output_path)

    async def _run_quality_critics(
        self,
        scenes: list[GeneratedScene],
        script: ProductionScript,
    ) -> dict:
        """Run quality critics on generated content."""
        try:
            from cyntra.eval.critics.video_consistency import VideoConsistencyCriticRunner

            runner = VideoConsistencyCriticRunner()

            # Collect all frames for critic evaluation
            all_frames = []
            for scene in scenes:
                for shot in scene.shots:
                    if shot.initial_frame_path:
                        all_frames.append(shot.initial_frame_path)
                    if shot.last_frame_path:
                        all_frames.append(shot.last_frame_path)

            if len(all_frames) < 2:
                return {"error": "Insufficient frames for quality evaluation"}

            # Run character consistency critic
            from cyntra.eval.critics.video_consistency import CharacterConsistencyCritic

            char_critic = CharacterConsistencyCritic()
            char_result = char_critic.evaluate_frames(all_frames)

            # Collect scene transitions for bridging critic
            transitions = []
            for i in range(len(scenes) - 1):
                if scenes[i].last_frame and scenes[i + 1].first_frame:
                    transitions.append((scenes[i].last_frame, scenes[i + 1].first_frame))

            bridging_result = None
            if transitions:
                from cyntra.eval.critics.video_consistency import TemporalBridgingCritic

                bridging_critic = TemporalBridgingCritic()
                bridging_result = bridging_critic.evaluate_episode(transitions)

            return {
                "character_consistency": char_result.to_dict(),
                "temporal_bridging": bridging_result.to_dict() if bridging_result else None,
                "overall_passed": char_result.passed and (bridging_result.passed if bridging_result else True),
            }

        except ImportError:
            logger.warning("Critics not available - skipping quality evaluation")
            return {"error": "Critics module not available"}
        except Exception as e:
            logger.error("Quality evaluation failed", error=str(e))
            return {"error": str(e)}

    def _get_character_lora(self, character_ids: list[str]) -> str | None:
        """Get LoRA path for first character with one."""
        for char_id in character_ids:
            char = self.bible.get_character(char_id)
            if char and char.lora_path:
                if self.bible.universe_dir:
                    return str(self.bible.universe_dir / char.lora_path)
                return char.lora_path
        return None

    def _get_camera_lora_path(self, movement: CameraMovement) -> str | None:
        """Get camera LoRA path for movement type."""
        if movement == CameraMovement.STATIC:
            return None

        # LTX-2 camera LoRAs are distributed with the model
        # Path would be: models/camera_loras/{movement_name}.safetensors
        if self.ltx2_config.camera_lora_path:
            return f"{self.ltx2_config.camera_lora_path}/{movement.value}.safetensors"
        return None

    # =========================================================================
    # Audio Generation Methods
    # =========================================================================

    async def _generate_scene_music(
        self,
        scene: Scene,
        shots: list[GeneratedShot],
        output_dir: Path,
    ) -> Path | None:
        """Generate music cue for a scene."""
        if not self.audio_director:
            return None

        # Build music cue from scene context
        # Check if any shot has an explicit music_cue
        music_desc = None
        for shot in scene.shots:
            if shot.music_cue:
                music_desc = shot.music_cue
                break

        if not music_desc:
            # Infer from scene description and location
            music_desc = f"{scene.description}, {scene.title}"

        total_duration = sum(s.duration_seconds for s in shots if s.success)
        if total_duration <= 0:
            total_duration = 30.0

        cue = MusicCue(
            cue_id=f"{scene.scene_id}_music",
            description=music_desc,
            duration_seconds=total_duration,
            use_signature_instruments=True,
        )

        result = await self.audio_director.generate_music_cue(
            cue=cue,
            output_path=output_dir / "music.wav",
        )

        if result.success and result.output_path:
            logger.debug("Generated music", scene_id=scene.scene_id, path=str(result.output_path))
            return result.output_path

        return None

    async def _mix_scene_audio(
        self,
        scene: Scene,
        shots: list[GeneratedShot],
        music_path: Path | None,
        output_dir: Path,
    ) -> Path | None:
        """Mix all audio tracks for a scene (dialogue, music, sfx)."""
        stems: dict[str, Path] = {}

        # Collect dialogue tracks (need to be concatenated in order)
        dialogue_paths = [s.dialogue_audio for s in shots if s.dialogue_audio]
        if dialogue_paths:
            # Concatenate all dialogue
            concat_dialogue = await self._concatenate_audio(
                dialogue_paths,
                output_dir / "dialogue_concat.wav",
            )
            if concat_dialogue:
                stems["dialogue"] = concat_dialogue

        # Add music track
        if music_path and music_path.exists():
            stems["music"] = music_path

        # Collect all SFX
        sfx_paths = []
        for shot in shots:
            sfx_paths.extend(shot.sfx_audio)

        if sfx_paths:
            # For now, mix SFX into single track
            concat_sfx = await self._concatenate_audio(
                sfx_paths,
                output_dir / "sfx_concat.wav",
            )
            if concat_sfx:
                stems["sfx"] = concat_sfx

        if not stems:
            return None

        # Mix all stems
        mix_settings = AudioMixSettings(
            dialogue_db=0.0,  # Dialogue at full volume
            music_db=-12.0,  # Music quieter under dialogue
            sfx_db=-6.0,  # SFX moderate
            normalize_loudness=True,
            target_lufs=-14.0,
        )

        result = await self._audio_post_processor.mix_stems(
            stems=stems,
            output_path=output_dir / "mix.wav",
            settings=mix_settings,
        )

        if result.success and result.output_path:
            logger.debug("Mixed scene audio", scene_id=scene.scene_id, stems=list(stems.keys()))
            return result.output_path

        return None

    async def _concatenate_audio(
        self,
        audio_paths: list[Path],
        output_path: Path,
    ) -> Path | None:
        """Concatenate multiple audio files using ffmpeg."""
        if not audio_paths:
            return None

        if len(audio_paths) == 1:
            shutil.copy(audio_paths[0], output_path)
            return output_path

        try:
            # Create concat file
            with tempfile.NamedTemporaryFile(mode="w", suffix=".txt", delete=False) as f:
                for ap in audio_paths:
                    f.write(f"file '{ap}'\n")
                concat_file = f.name

            result = subprocess.run(
                [
                    "ffmpeg", "-y",
                    "-f", "concat",
                    "-safe", "0",
                    "-i", concat_file,
                    "-c", "copy",
                    str(output_path),
                ],
                capture_output=True,
                timeout=60,
            )

            os.unlink(concat_file)

            if result.returncode == 0 and output_path.exists():
                return output_path
            else:
                logger.warning("Audio concatenation failed", stderr=result.stderr.decode()[:200])
                return None

        except Exception as e:
            logger.error("Audio concatenation error", error=str(e))
            return None

    async def _mux_audio_video(
        self,
        video_path: Path,
        audio_path: Path,
        output_path: Path,
    ) -> Path | None:
        """Mux audio track into video using ffmpeg."""
        try:
            result = subprocess.run(
                [
                    "ffmpeg", "-y",
                    "-i", str(video_path),
                    "-i", str(audio_path),
                    "-c:v", "copy",  # Copy video stream
                    "-c:a", "aac",  # Encode audio to AAC
                    "-b:a", "192k",
                    "-shortest",  # End when shortest stream ends
                    str(output_path),
                ],
                capture_output=True,
                timeout=120,
            )

            if result.returncode == 0 and output_path.exists():
                logger.debug("Muxed audio to video", output=str(output_path))
                return output_path
            else:
                logger.warning("Audio muxing failed", stderr=result.stderr.decode()[:200])
                return None

        except subprocess.TimeoutExpired:
            logger.error("Audio muxing timed out")
            return None
        except Exception as e:
            logger.error("Audio muxing error", error=str(e))
            return None

    async def _generate_episode_audio(
        self,
        scenes: list[GeneratedScene],
        output_dir: Path,
    ) -> tuple[Path | None, dict]:
        """Generate and mix final episode audio from all scenes."""
        stats = {
            "scenes_with_music": 0,
            "scenes_with_dialogue": 0,
            "total_dialogue_files": 0,
            "total_sfx_files": 0,
        }

        # Collect all scene audio mixes
        scene_audio_paths = []
        for scene in scenes:
            if scene.mixed_audio and scene.mixed_audio.exists():
                scene_audio_paths.append(scene.mixed_audio)
            elif scene.music_audio and scene.music_audio.exists():
                scene_audio_paths.append(scene.music_audio)

            if scene.music_audio:
                stats["scenes_with_music"] += 1

            for shot in scene.shots:
                if shot.dialogue_audio:
                    stats["total_dialogue_files"] += 1
                    stats["scenes_with_dialogue"] += 1
                stats["total_sfx_files"] += len(shot.sfx_audio)

        if not scene_audio_paths:
            return None, stats

        # Concatenate all scene audio
        final_audio = await self._concatenate_audio(
            scene_audio_paths,
            output_dir / "final_audio.wav",
        )

        return final_audio, stats

    def _save_episode_metadata(self, episode: GeneratedEpisode, path: Path) -> None:
        """Save episode metadata to JSON."""
        metadata = {
            "title": episode.title,
            "total_duration": episode.total_duration,
            "success": episode.success,
            "final_video": str(episode.final_video) if episode.final_video else None,
            "final_video_with_audio": str(episode.final_video_with_audio) if episode.final_video_with_audio else None,
            "final_audio_mix": str(episode.final_audio_mix) if episode.final_audio_mix else None,
            "generation_stats": episode.generation_stats,
            "audio_stats": episode.audio_stats,
            "quality_results": episode.quality_results,
            "scenes": [
                {
                    "scene_id": s.scene_id,
                    "total_duration": s.total_duration,
                    "success": s.success,
                    "video": str(s.concatenated_video) if s.concatenated_video else None,
                    "video_with_audio": str(s.video_with_audio) if s.video_with_audio else None,
                    "music_audio": str(s.music_audio) if s.music_audio else None,
                    "mixed_audio": str(s.mixed_audio) if s.mixed_audio else None,
                    "shots": [
                        {
                            "shot_id": shot.shot_id,
                            "duration": shot.duration_seconds,
                            "success": shot.success,
                            "video": str(shot.video_path) if shot.video_path else None,
                            "video_with_audio": str(shot.video_with_audio) if shot.video_with_audio else None,
                            "dialogue_audio": str(shot.dialogue_audio) if shot.dialogue_audio else None,
                            "sfx_audio": [str(p) for p in shot.sfx_audio],
                            "error": shot.error,
                        }
                        for shot in s.shots
                    ],
                }
                for s in episode.scenes
            ],
        }

        with open(path, "w") as f:
            json.dump(metadata, f, indent=2)


def _timestamp() -> str:
    """Generate timestamp for episode directory."""
    from datetime import datetime

    return datetime.now().strftime("%Y%m%d_%H%M%S")


async def generate_episode_from_prompt(
    bible_path: Path,
    story_prompt: str,
    output_dir: Path,
    target_duration: float = 60.0,
    openai_api_key: str | None = None,
    generate_audio: bool = True,
    apply_lip_sync: bool = True,
) -> GeneratedEpisode:
    """
    Convenience function to generate an episode from a story prompt.

    Args:
        bible_path: Path to universe bible YAML
        story_prompt: Natural language story description
        output_dir: Where to save generated content
        target_duration: Target video duration in seconds
        openai_api_key: OpenAI API key (or from env)
        generate_audio: Whether to generate audio (dialogue, music, sfx)
        apply_lip_sync: Whether to apply lip sync to dialogue scenes

    Returns:
        GeneratedEpisode with all generated content including audio
    """
    bible = load_bible(bible_path)

    generator = EpisodeGenerator(
        bible=bible,
        output_dir=output_dir,
        openai_api_key=openai_api_key,
        generate_audio=generate_audio,
        apply_lip_sync=apply_lip_sync,
    )

    try:
        episode = await generator.generate_episode(
            story_prompt=story_prompt,
            target_duration=target_duration,
        )
        return episode
    finally:
        await generator.close()
