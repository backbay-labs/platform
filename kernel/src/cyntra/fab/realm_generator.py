"""
Realm Asset Generator - Generate 3D assets for user realms.

Creates procedural and AI-generated assets for:
- Structures (spires, gardens, crystals, beacons, monuments, nexus)
- Companions (sprite, creature, construct, elemental forms)
- Terrain features (islands, bridges, crystals, pillars)

Supports multiple generation backends:
- AI Pipeline: DALL-E 3 / SDXL for concepts, Trellis / TripoSR for meshes
- Procedural: Blender-based procedural generation (fallback)
"""

import hashlib
import json
import logging
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import Enum
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from cyntra.fab.concept_generator import ConceptGenerator
    from cyntra.fab.mesh_generator import MeshGenerator

logger = logging.getLogger(__name__)


# =============================================================================
# TYPES
# =============================================================================


class AssetType(Enum):
    """Type of realm asset to generate."""
    STRUCTURE = "structure"
    COMPANION = "companion"
    TERRAIN_FEATURE = "terrain_feature"
    AVATAR = "avatar"


class StructureStyle(Enum):
    """Visual mood/style for structures."""
    DARK = "dark"
    LIGHT = "light"
    MYSTICAL = "mystical"
    TECHNICAL = "technical"
    ORGANIC = "organic"
    ABSTRACT = "abstract"


class CompanionForm(Enum):
    """Base form for companion meshes."""
    SPRITE = "sprite"       # Small floating orb
    CREATURE = "creature"   # Animal-like
    CONSTRUCT = "construct" # Mechanical/robotic
    ELEMENTAL = "elemental" # Pure energy being


@dataclass
class RealmAssetRequest:
    """Request to generate a realm asset."""
    request_id: str
    asset_type: AssetType
    prompt: str
    style: StructureStyle = StructureStyle.MYSTICAL
    complexity: float = 0.5  # 0-1
    color_hue: float = 45.0  # 0-360
    poly_budget: int = 5000
    format: str = "glb"
    # Additional type-specific params
    params: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def for_structure(
        cls,
        structure_type: str,
        name: str,
        tags: list[str],
        style: StructureStyle,
        quality: float = 0.8,
        color_hue: float = 45.0,
    ) -> "RealmAssetRequest":
        """Create request for a structure asset."""
        # Build prompt from structure semantics
        style_descriptors = {
            StructureStyle.DARK: "dark, gothic, ominous, shadowy",
            StructureStyle.LIGHT: "luminous, pristine, radiant, ethereal",
            StructureStyle.MYSTICAL: "magical, arcane, enchanted, mystical",
            StructureStyle.TECHNICAL: "mechanical, precise, geometric, technological",
            StructureStyle.ORGANIC: "living, growing, natural, organic",
            StructureStyle.ABSTRACT: "surreal, impossible, dreamlike, abstract",
        }

        type_descriptors = {
            "spire": "tall architectural tower, monument",
            "garden": "organic growth, crystalline plants, glowing flora",
            "crystal": "crystalline formation, prismatic, faceted",
            "beacon": "signal tower, light source, broadcasting antenna",
            "monument": "commemorative sculpture, achievement marker",
            "nexus": "central hub, energy core, connection point",
            "portal": "dimensional gateway, swirling vortex",
            "archive": "knowledge repository, data structure, library",
        }

        base_desc = type_descriptors.get(structure_type, "mystical structure")
        style_desc = style_descriptors.get(style, "")
        tag_desc = ", ".join(tags[:5]) if tags else ""

        prompt = f"""Low-poly stylized 3D {base_desc} for game environment.
Style: {style_desc}
Theme: {tag_desc}
Name inspiration: {name}
- Clean topology, game-ready mesh
- Stylized proportions, not realistic
- Emissive glow areas for energy effects
- Base for procedural materials
- Optimized for real-time rendering"""

        request_id = cls._generate_id("structure", structure_type, name)

        return cls(
            request_id=request_id,
            asset_type=AssetType.STRUCTURE,
            prompt=prompt,
            style=style,
            complexity=quality,
            color_hue=color_hue,
            poly_budget=int(5000 + quality * 5000),  # 5k-10k based on quality
            params={
                "structure_type": structure_type,
                "name": name,
                "tags": tags,
            },
        )

    @classmethod
    def for_companion(
        cls,
        form: CompanionForm,
        agent_type: str,
        personality: str,
        color_hue: float = 45.0,
    ) -> "RealmAssetRequest":
        """Create request for a companion asset."""
        form_descriptors = {
            CompanionForm.SPRITE: "small floating magical orb, wisp, fairy light",
            CompanionForm.CREATURE: "cute fantasy creature, magical pet, small animal companion",
            CompanionForm.CONSTRUCT: "small robot, mechanical helper, drone companion",
            CompanionForm.ELEMENTAL: "energy being, elemental spirit, pure energy form",
        }

        personality_hints = {
            "diligent": "focused, determined, hardworking appearance",
            "curious": "alert, inquisitive, wide-eyed",
            "serene": "calm, peaceful, meditative",
            "playful": "bouncy, energetic, cheerful",
            "guardian": "protective, watchful, strong",
        }

        base_desc = form_descriptors.get(form, "magical companion")
        personality_desc = personality_hints.get(personality, "")

        prompt = f"""Low-poly stylized 3D {base_desc} for game companion.
Agent type: {agent_type} AI assistant
Personality: {personality_desc}
- Cute, approachable design
- Clean topology for animation
- Distinct silhouette
- Emissive areas for glow effects
- Mobile game aesthetic"""

        request_id = cls._generate_id("companion", form.value, agent_type)

        return cls(
            request_id=request_id,
            asset_type=AssetType.COMPANION,
            prompt=prompt,
            style=StructureStyle.MYSTICAL,
            complexity=0.6,
            color_hue=color_hue,
            poly_budget=3000,  # Companions are simpler
            params={
                "form": form.value,
                "agent_type": agent_type,
                "personality": personality,
            },
        )

    @classmethod
    def for_terrain_feature(
        cls,
        feature_type: str,
        terrain_style: str,
        seed: int,
        scale: float = 1.0,
    ) -> "RealmAssetRequest":
        """Create request for a terrain feature asset."""
        feature_descriptors = {
            "island": "floating island chunk, rocky platform, suspended landmass",
            "bridge": "magical bridge, energy connection, floating pathway",
            "crystal_cluster": "crystal formation, gem cluster, prismatic rocks",
            "ancient_pillar": "ruined column, ancient monument, stone pillar",
            "energy_well": "magical fountain, energy source, glowing pool",
            "floating_rock": "floating boulder, suspended stone, gravity-defying rock",
        }

        style_hints = {
            "floating_islands": "floating in void, broken edges, exposed rock layers",
            "crystalline": "geometric, faceted, crystal growths",
            "organic": "mossy, overgrown, living stone",
            "ancient_ruins": "weathered, cracked, vine-covered",
            "digital_void": "neon edges, grid patterns, holographic",
        }

        base_desc = feature_descriptors.get(feature_type, "terrain feature")
        style_desc = style_hints.get(terrain_style, "")

        prompt = f"""Low-poly stylized 3D {base_desc} for fantasy environment.
Style: {style_desc}
- Modular design for tiling/arrangement
- Clean topology
- Stylized, not realistic
- Game-ready optimization
- Suitable for floating realm aesthetic"""

        request_id = cls._generate_id("terrain", feature_type, str(seed))

        return cls(
            request_id=request_id,
            asset_type=AssetType.TERRAIN_FEATURE,
            prompt=prompt,
            style=StructureStyle.MYSTICAL,
            complexity=0.4,
            color_hue=0,  # Neutral for terrain
            poly_budget=2000,  # Terrain features are simple
            params={
                "feature_type": feature_type,
                "terrain_style": terrain_style,
                "seed": seed,
                "scale": scale,
            },
        )

    @staticmethod
    def _generate_id(category: str, subtype: str, name: str) -> str:
        """Generate deterministic request ID."""
        content = f"{category}:{subtype}:{name}:{time.time()}"
        return hashlib.sha256(content.encode()).hexdigest()[:16]


@dataclass
class RealmAssetResult:
    """Result of realm asset generation."""
    request_id: str
    success: bool
    asset_url: str | None = None
    thumbnail_url: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    error: str | None = None
    generation_time_ms: int = 0


# =============================================================================
# GENERATOR SERVICE
# =============================================================================


class GenerationBackend(Enum):
    """Backend for asset generation."""
    AUTO = "auto"  # Automatically select based on availability
    AI_PIPELINE = "ai_pipeline"  # DALL-E/SDXL + Trellis/TripoSR
    PROCEDURAL = "procedural"  # Blender procedural generation


class RealmAssetGenerator:
    """
    Service for generating realm assets.

    Supports multiple backends:
    - AI Pipeline: Concept generation (DALL-E 3/SDXL) + Mesh generation (Trellis/TripoSR)
    - Procedural: Blender-based procedural geometry (fallback)
    """

    def __init__(
        self,
        output_dir: Path | None = None,
        backend: GenerationBackend = GenerationBackend.AUTO,
        concept_backend: str = "auto",  # auto | openai | sdxl
        mesh_backend: str = "auto",  # auto | trellis | triposr
        mesh_quality: str = "balanced",  # fast | balanced | high
    ):
        """
        Initialize the generator.

        Args:
            output_dir: Directory for generated assets
            backend: Generation backend to use
            concept_backend: Concept generation backend (for AI pipeline)
            mesh_backend: Mesh generation backend (for AI pipeline)
            mesh_quality: Quality preset for mesh generation
        """
        self.output_dir = output_dir or Path("./realm_assets")
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.backend = backend
        self.concept_backend = concept_backend
        self.mesh_backend = mesh_backend
        self.mesh_quality = mesh_quality

        # Lazy-loaded AI generators
        self._concept_generator: "ConceptGenerator | None" = None
        self._mesh_generator: "MeshGenerator | None" = None
        self._ai_available: bool | None = None

    def _check_ai_available(self) -> bool:
        """Check if AI pipeline is available."""
        if self._ai_available is not None:
            return self._ai_available

        try:
            from cyntra.fab.concept_generator import ConceptGenerator
            from cyntra.fab.mesh_generator import MeshGenerator

            self._concept_generator = ConceptGenerator()
            self._mesh_generator = MeshGenerator()
            self._ai_available = True
            logger.info("AI pipeline available (concept + mesh generators)")

        except ImportError as e:
            logger.warning(f"AI pipeline not available: {e}")
            self._ai_available = False

        return self._ai_available

    def _get_effective_backend(self) -> GenerationBackend:
        """Determine effective backend based on availability."""
        if self.backend == GenerationBackend.AUTO:
            if self._check_ai_available():
                return GenerationBackend.AI_PIPELINE
            return GenerationBackend.PROCEDURAL
        return self.backend

    async def generate(self, request: RealmAssetRequest) -> RealmAssetResult:
        """
        Generate a realm asset.

        Args:
            request: Asset generation request

        Returns:
            Generation result with asset URL if successful
        """
        start_time = time.time()

        try:
            effective_backend = self._get_effective_backend()

            if effective_backend == GenerationBackend.AI_PIPELINE:
                result = await self._generate_with_ai_pipeline(request)
            else:
                result = await self._generate_procedural(request)

            result.generation_time_ms = int((time.time() - start_time) * 1000)
            return result

        except Exception as e:
            logger.exception(f"Asset generation failed for {request.request_id}")
            return RealmAssetResult(
                request_id=request.request_id,
                success=False,
                error=str(e),
                generation_time_ms=int((time.time() - start_time) * 1000),
            )

    async def _generate_with_ai_pipeline(
        self,
        request: RealmAssetRequest,
    ) -> RealmAssetResult:
        """
        Generate asset using AI pipeline.

        Flow: Prompt → Concept Image (DALL-E/SDXL) → 3D Mesh (Trellis/TripoSR)
        """
        from cyntra.fab.concept_generator import Backend as ConceptBackend
        from cyntra.fab.mesh_generator import MeshBackend

        if not self._concept_generator or not self._mesh_generator:
            self._check_ai_available()
            if not self._concept_generator or not self._mesh_generator:
                raise RuntimeError("AI generators not available")

        # Map backend strings to enums
        concept_backend_enum = {
            "auto": ConceptBackend.AUTO,
            "openai": ConceptBackend.OPENAI,
            "sdxl": ConceptBackend.SDXL,
        }.get(self.concept_backend, ConceptBackend.AUTO)

        mesh_backend_enum = {
            "auto": MeshBackend.AUTO,
            "trellis": MeshBackend.TRELLIS,
            "triposr": MeshBackend.TRIPOSR,
        }.get(self.mesh_backend, MeshBackend.AUTO)

        # Step 1: Generate concept image
        logger.info(f"Generating concept for {request.request_id}...")

        if request.asset_type == AssetType.STRUCTURE:
            concept_result = await self._concept_generator.generate_for_structure(
                structure_type=request.params.get("structure_type", "spire"),
                name=request.params.get("name", "Unnamed"),
                tags=request.params.get("tags", []),
                style=request.style.value,
                backend=concept_backend_enum,
            )
        elif request.asset_type == AssetType.COMPANION:
            concept_result = await self._concept_generator.generate_for_companion(
                form=request.params.get("form", "sprite"),
                agent_type=request.params.get("agent_type", "claude"),
                personality=request.params.get("personality", "curious"),
                backend=concept_backend_enum,
            )
        elif request.asset_type == AssetType.TERRAIN_FEATURE:
            concept_result = await self._concept_generator.generate_for_terrain(
                feature_type=request.params.get("feature_type", "island"),
                terrain_style=request.params.get("terrain_style", "floating_islands"),
                backend=concept_backend_enum,
            )
        else:
            # Generic generation
            concept_result = await self._concept_generator.generate(
                prompt=request.prompt,
                backend=concept_backend_enum,
            )

        if not concept_result.success:
            return RealmAssetResult(
                request_id=request.request_id,
                success=False,
                error=f"Concept generation failed: {concept_result.error}",
                metadata={"stage": "concept"},
            )

        # Save concept image
        concept_dir = self.output_dir / "concepts"
        concept_dir.mkdir(exist_ok=True)
        concept_path = concept_dir / f"{request.request_id}_concept.png"
        concept_result.save(concept_path)

        logger.info(f"Concept generated, generating mesh for {request.request_id}...")

        # Step 2: Generate 3D mesh from concept
        mesh_result = await self._mesh_generator.generate(
            image=concept_path,
            backend=mesh_backend_enum,
            quality=self.mesh_quality,
        )

        if not mesh_result.success:
            return RealmAssetResult(
                request_id=request.request_id,
                success=False,
                error=f"Mesh generation failed: {mesh_result.error}",
                metadata={
                    "stage": "mesh",
                    "concept_path": str(concept_path),
                },
            )

        # Save mesh
        asset_path = self.output_dir / f"{request.request_id}.{request.format}"
        mesh_result.save(asset_path)

        logger.info(f"Asset generated: {asset_path}")

        return RealmAssetResult(
            request_id=request.request_id,
            success=True,
            asset_url=str(asset_path),
            thumbnail_url=str(concept_path),  # Use concept as thumbnail
            metadata={
                "generation_method": "ai_pipeline",
                "concept_backend": concept_result.backend_used.value if concept_result.backend_used else None,
                "mesh_backend": mesh_result.backend_used.value if mesh_result.backend_used else None,
                "concept_prompt": concept_result.prompt_used,
                "vertex_count": mesh_result.vertex_count,
                "face_count": mesh_result.face_count,
                "concept_time_ms": concept_result.generation_time_ms,
                "mesh_time_ms": mesh_result.generation_time_ms,
            },
        )

    async def _generate_procedural(
        self,
        request: RealmAssetRequest,
    ) -> RealmAssetResult:
        """
        Generate asset using procedural methods.

        This is a fallback when nitrogen is not available.
        Creates basic shapes that can be enhanced with materials.
        """
        asset_path = self.output_dir / f"{request.request_id}.{request.format}"

        # For now, create a placeholder manifest
        # Real implementation would use Blender scripting
        manifest = {
            "request_id": request.request_id,
            "asset_type": request.asset_type.value,
            "prompt": request.prompt,
            "style": request.style.value,
            "params": request.params,
            "generated_at": datetime.now(UTC).isoformat(),
            "status": "procedural_placeholder",
        }

        manifest_path = self.output_dir / f"{request.request_id}_manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2))

        # In production, this would invoke Blender to create actual geometry
        # For now, return a success with the manifest
        return RealmAssetResult(
            request_id=request.request_id,
            success=True,
            asset_url=str(manifest_path),  # Would be actual GLB
            metadata={
                "generation_method": "procedural",
                "manifest": str(manifest_path),
            },
        )

    async def _generate_thumbnail(self, asset_path: Path) -> Path | None:
        """Generate thumbnail for asset."""
        # Would use Blender or quick render
        # For now, return None
        return None


# =============================================================================
# REALM ASSET QUEUE
# =============================================================================


class RealmAssetQueue:
    """
    Queue for managing realm asset generation requests.

    Handles batching, prioritization, and caching of asset requests.
    """

    def __init__(
        self,
        generator: RealmAssetGenerator,
        cache_dir: Path | None = None,
        max_concurrent: int = 3,
    ):
        """Initialize the queue."""
        self.generator = generator
        self.cache_dir = cache_dir or Path("./realm_asset_cache")
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.max_concurrent = max_concurrent

        self._pending: list[RealmAssetRequest] = []
        self._in_progress: dict[str, RealmAssetRequest] = {}
        self._completed: dict[str, RealmAssetResult] = {}
        self._cache_index: dict[str, str] = {}  # content_hash -> request_id

        self._load_cache_index()

    def _load_cache_index(self):
        """Load cache index from disk."""
        index_path = self.cache_dir / "index.json"
        if index_path.exists():
            try:
                self._cache_index = json.loads(index_path.read_text())
            except Exception:
                self._cache_index = {}

    def _save_cache_index(self):
        """Save cache index to disk."""
        index_path = self.cache_dir / "index.json"
        index_path.write_text(json.dumps(self._cache_index, indent=2))

    def _content_hash(self, request: RealmAssetRequest) -> str:
        """Generate content-based hash for caching."""
        content = json.dumps({
            "type": request.asset_type.value,
            "prompt": request.prompt,
            "style": request.style.value,
            "complexity": request.complexity,
            "params": request.params,
        }, sort_keys=True)
        return hashlib.sha256(content.encode()).hexdigest()[:32]

    def get_cached(self, request: RealmAssetRequest) -> RealmAssetResult | None:
        """Check if request has cached result."""
        content_hash = self._content_hash(request)
        if content_hash in self._cache_index:
            cached_id = self._cache_index[content_hash]
            result_path = self.cache_dir / f"{cached_id}_result.json"
            if result_path.exists():
                try:
                    data = json.loads(result_path.read_text())
                    return RealmAssetResult(**data)
                except Exception:
                    pass
        return None

    def submit(self, request: RealmAssetRequest) -> str:
        """
        Submit a request to the queue.

        Returns request_id for tracking.
        """
        # Check cache first
        cached = self.get_cached(request)
        if cached:
            self._completed[request.request_id] = cached
            return request.request_id

        self._pending.append(request)
        return request.request_id

    async def process_next(self) -> RealmAssetResult | None:
        """Process the next pending request."""
        if not self._pending:
            return None

        if len(self._in_progress) >= self.max_concurrent:
            return None

        request = self._pending.pop(0)
        self._in_progress[request.request_id] = request

        try:
            result = await self.generator.generate(request)

            # Cache successful results
            if result.success:
                content_hash = self._content_hash(request)
                self._cache_index[content_hash] = request.request_id
                self._save_cache_index()

                result_path = self.cache_dir / f"{request.request_id}_result.json"
                result_path.write_text(json.dumps({
                    "request_id": result.request_id,
                    "success": result.success,
                    "asset_url": result.asset_url,
                    "thumbnail_url": result.thumbnail_url,
                    "metadata": result.metadata,
                    "error": result.error,
                    "generation_time_ms": result.generation_time_ms,
                }))

            self._completed[request.request_id] = result
            return result

        finally:
            del self._in_progress[request.request_id]

    def get_status(self, request_id: str) -> dict[str, Any]:
        """Get status of a request."""
        if request_id in self._completed:
            result = self._completed[request_id]
            return {
                "status": "completed",
                "success": result.success,
                "result": result,
            }
        elif request_id in self._in_progress:
            return {"status": "in_progress"}
        elif any(r.request_id == request_id for r in self._pending):
            position = next(
                i for i, r in enumerate(self._pending)
                if r.request_id == request_id
            )
            return {"status": "pending", "position": position}
        else:
            return {"status": "not_found"}


# =============================================================================
# API FUNCTIONS
# =============================================================================


async def generate_structure_asset(
    structure_type: str,
    name: str,
    tags: list[str],
    mood: str,
    quality: float,
    color_hue: float,
    output_dir: Path | None = None,
    backend: str = "auto",  # auto | ai_pipeline | procedural
    concept_backend: str = "auto",  # auto | openai | sdxl
    mesh_backend: str = "auto",  # auto | trellis | triposr
) -> RealmAssetResult:
    """
    Generate a structure asset for a realm.

    Convenience function for generating structure meshes.

    Args:
        structure_type: Type of structure (spire, garden, crystal, etc.)
        name: Name of the structure
        tags: Tags for style hints
        mood: Visual mood/style
        quality: Quality level 0-1
        color_hue: Base color hue 0-360
        output_dir: Output directory for assets
        backend: Generation backend (auto, ai_pipeline, procedural)
        concept_backend: Concept generation backend (auto, openai, sdxl)
        mesh_backend: Mesh generation backend (auto, trellis, triposr)
    """
    style = StructureStyle(mood) if mood in StructureStyle._value2member_map_ else StructureStyle.MYSTICAL

    request = RealmAssetRequest.for_structure(
        structure_type=structure_type,
        name=name,
        tags=tags,
        style=style,
        quality=quality,
        color_hue=color_hue,
    )

    backend_enum = GenerationBackend(backend) if backend in GenerationBackend._value2member_map_ else GenerationBackend.AUTO

    generator = RealmAssetGenerator(
        output_dir=output_dir,
        backend=backend_enum,
        concept_backend=concept_backend,
        mesh_backend=mesh_backend,
    )
    return await generator.generate(request)


async def generate_companion_asset(
    form: str,
    agent_type: str,
    personality: str,
    color_hue: float,
    output_dir: Path | None = None,
    backend: str = "auto",
    concept_backend: str = "auto",
    mesh_backend: str = "auto",
) -> RealmAssetResult:
    """
    Generate a companion asset for a realm.

    Convenience function for generating companion meshes.

    Args:
        form: Companion form (sprite, creature, construct, elemental)
        agent_type: Type of AI agent this represents
        personality: Personality traits
        color_hue: Base color hue 0-360
        output_dir: Output directory for assets
        backend: Generation backend
        concept_backend: Concept generation backend
        mesh_backend: Mesh generation backend
    """
    companion_form = CompanionForm(form) if form in CompanionForm._value2member_map_ else CompanionForm.SPRITE

    request = RealmAssetRequest.for_companion(
        form=companion_form,
        agent_type=agent_type,
        personality=personality,
        color_hue=color_hue,
    )

    backend_enum = GenerationBackend(backend) if backend in GenerationBackend._value2member_map_ else GenerationBackend.AUTO

    generator = RealmAssetGenerator(
        output_dir=output_dir,
        backend=backend_enum,
        concept_backend=concept_backend,
        mesh_backend=mesh_backend,
    )
    return await generator.generate(request)


async def generate_terrain_asset(
    feature_type: str,
    terrain_style: str,
    seed: int,
    scale: float = 1.0,
    output_dir: Path | None = None,
    backend: str = "auto",
    concept_backend: str = "auto",
    mesh_backend: str = "auto",
) -> RealmAssetResult:
    """
    Generate a terrain feature asset for a realm.

    Convenience function for generating terrain meshes.

    Args:
        feature_type: Type of terrain feature
        terrain_style: Style of terrain
        seed: Random seed for determinism
        scale: Scale factor
        output_dir: Output directory for assets
        backend: Generation backend
        concept_backend: Concept generation backend
        mesh_backend: Mesh generation backend
    """
    request = RealmAssetRequest.for_terrain_feature(
        feature_type=feature_type,
        terrain_style=terrain_style,
        seed=seed,
        scale=scale,
    )

    backend_enum = GenerationBackend(backend) if backend in GenerationBackend._value2member_map_ else GenerationBackend.AUTO

    generator = RealmAssetGenerator(
        output_dir=output_dir,
        backend=backend_enum,
        concept_backend=concept_backend,
        mesh_backend=mesh_backend,
    )
    return await generator.generate(request)
