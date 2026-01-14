"""
Gothic Materials System - Hyper-realistic material library for the Outora Library.

Creates a comprehensive material palette based on real Gothic cathedral materials:
- Stone: Limestone variants (light, dark, weathered, polished, mossy)
- Wood: Oak variants (desk, shelf, rail, aged, polished)
- Metal: Brass, iron, gold leaf accents
- Glass: Stained glass with emission, frosted glass
- Fabric: Velvet, leather for furniture

Usage in Blender:
    exec(open("gothic_materials.py").read())

Or:
    import gothic_materials as mats
    mats.create_all_materials()
    mats.apply_materials_to_scene()
"""

from dataclasses import dataclass
from pathlib import Path
import bpy
from typing import Dict, Any, Optional


# =============================================================================
# MATERIAL DEFINITIONS
# =============================================================================

# Color palettes based on real Gothic cathedral materials
STONE_COLORS = {
    "limestone_light": (0.82, 0.78, 0.70),  # Notre Dame limestone
    "limestone_warm": (0.78, 0.72, 0.62),  # Warm aged limestone
    "limestone_dark": (0.55, 0.52, 0.48),  # Shadowed/dirty stone
    "limestone_weathered": (0.62, 0.58, 0.52),  # Weathered exterior
    "sandstone": (0.85, 0.75, 0.60),  # Sandy warm stone
    "granite_dark": (0.35, 0.33, 0.32),  # Dark accent stone
    "marble_white": (0.92, 0.90, 0.88),  # White marble accents
}

WOOD_COLORS = {
    "oak_dark": (0.25, 0.18, 0.12),  # Dark aged oak
    "oak_medium": (0.40, 0.28, 0.18),  # Medium oak
    "oak_light": (0.55, 0.42, 0.28),  # Light oak
    "walnut": (0.30, 0.20, 0.12),  # Rich walnut
    "mahogany": (0.35, 0.15, 0.10),  # Deep mahogany
    "ebony": (0.12, 0.10, 0.08),  # Near-black ebony
}

METAL_COLORS = {
    "brass_polished": (0.85, 0.70, 0.35),  # Shiny brass
    "brass_aged": (0.65, 0.55, 0.35),  # Tarnished brass
    "bronze": (0.55, 0.45, 0.30),  # Dark bronze
    "iron_wrought": (0.25, 0.23, 0.22),  # Wrought iron
    "gold_leaf": (0.95, 0.80, 0.40),  # Gold accents
    "copper_patina": (0.35, 0.55, 0.45),  # Green patina
}

GLASS_COLORS = {
    "clear": (0.95, 0.95, 0.98),
    "stained_blue": (0.15, 0.25, 0.65),
    "stained_red": (0.70, 0.15, 0.12),
    "stained_gold": (0.85, 0.70, 0.20),
    "stained_green": (0.20, 0.50, 0.25),
    "stained_purple": (0.45, 0.20, 0.55),
    "frosted": (0.85, 0.88, 0.92),
}

FABRIC_COLORS = {
    "velvet_red": (0.50, 0.12, 0.10),
    "velvet_green": (0.12, 0.30, 0.18),
    "velvet_blue": (0.12, 0.18, 0.35),
    "leather_brown": (0.35, 0.25, 0.18),
    "leather_black": (0.08, 0.07, 0.06),
}


# Material configurations
MATERIAL_CONFIGS = {
    # =========================================================================
    # STONE MATERIALS (Tier 1-2 Structure)
    # =========================================================================
    "gm_stone_light": {
        "category": "stone",
        "base_color": STONE_COLORS["limestone_light"],
        "roughness": 0.75,
        "metallic": 0.0,
        "subsurface": 0.02,
        "bump_strength": 0.3,
        "description": "Primary limestone for main piers and arches",
    },
    "gm_stone_warm": {
        "category": "stone",
        "base_color": STONE_COLORS["limestone_warm"],
        "roughness": 0.80,
        "metallic": 0.0,
        "subsurface": 0.02,
        "bump_strength": 0.35,
        "description": "Warm limestone for interior walls",
    },
    "gm_stone_dark": {
        "category": "stone",
        "base_color": STONE_COLORS["limestone_dark"],
        "roughness": 0.70,
        "metallic": 0.0,
        "subsurface": 0.01,
        "bump_strength": 0.4,
        "description": "Dark stone for bases and shadow areas",
    },
    "gm_stone_weathered": {
        "category": "stone",
        "base_color": STONE_COLORS["limestone_weathered"],
        "roughness": 0.90,
        "metallic": 0.0,
        "subsurface": 0.01,
        "bump_strength": 0.5,
        "description": "Weathered stone for exterior buttresses",
    },
    "gm_stone_polished": {
        "category": "stone",
        "base_color": STONE_COLORS["marble_white"],
        "roughness": 0.25,
        "metallic": 0.0,
        "subsurface": 0.05,
        "bump_strength": 0.1,
        "description": "Polished marble for special accents",
    },
    "gm_stone_floor": {
        "category": "stone",
        "base_color": (0.45, 0.42, 0.38),
        "roughness": 0.65,
        "metallic": 0.0,
        "subsurface": 0.01,
        "bump_strength": 0.2,
        "description": "Floor stone tiles",
    },
    # =========================================================================
    # WOOD MATERIALS (Furniture, Rails, Details)
    # =========================================================================
    "gm_wood_desk": {
        "category": "wood",
        "base_color": WOOD_COLORS["oak_dark"],
        "roughness": 0.45,
        "metallic": 0.0,
        "subsurface": 0.03,
        "clearcoat": 0.3,
        "bump_strength": 0.2,
        "description": "Polished dark oak for desks",
    },
    "gm_wood_shelf": {
        "category": "wood",
        "base_color": WOOD_COLORS["oak_medium"],
        "roughness": 0.55,
        "metallic": 0.0,
        "subsurface": 0.02,
        "clearcoat": 0.1,
        "bump_strength": 0.25,
        "description": "Medium oak for bookshelves",
    },
    "gm_wood_rail": {
        "category": "wood",
        "base_color": WOOD_COLORS["walnut"],
        "roughness": 0.40,
        "metallic": 0.0,
        "subsurface": 0.03,
        "clearcoat": 0.4,
        "bump_strength": 0.15,
        "description": "Rich walnut for balustrade rails",
    },
    "gm_wood_aged": {
        "category": "wood",
        "base_color": WOOD_COLORS["oak_dark"],
        "roughness": 0.70,
        "metallic": 0.0,
        "subsurface": 0.01,
        "clearcoat": 0.0,
        "bump_strength": 0.4,
        "description": "Aged unfinished wood",
    },
    "gm_wood_beam": {
        "category": "wood",
        "base_color": (0.30, 0.22, 0.15),
        "roughness": 0.65,
        "metallic": 0.0,
        "subsurface": 0.02,
        "clearcoat": 0.0,
        "bump_strength": 0.35,
        "description": "Structural beams",
    },
    # =========================================================================
    # METAL MATERIALS (Accents, Fixtures)
    # =========================================================================
    "gm_brass_polished": {
        "category": "metal",
        "base_color": METAL_COLORS["brass_polished"],
        "roughness": 0.25,
        "metallic": 0.95,
        "description": "Polished brass for lamp fixtures",
    },
    "gm_brass_aged": {
        "category": "metal",
        "base_color": METAL_COLORS["brass_aged"],
        "roughness": 0.45,
        "metallic": 0.85,
        "description": "Tarnished brass for hardware",
    },
    "gm_iron_wrought": {
        "category": "metal",
        "base_color": METAL_COLORS["iron_wrought"],
        "roughness": 0.60,
        "metallic": 0.90,
        "description": "Wrought iron for railings and gates",
    },
    "gm_gold_leaf": {
        "category": "metal",
        "base_color": METAL_COLORS["gold_leaf"],
        "roughness": 0.20,
        "metallic": 1.0,
        "description": "Gold leaf for decorative accents",
    },
    "gm_bronze_dark": {
        "category": "metal",
        "base_color": METAL_COLORS["bronze"],
        "roughness": 0.50,
        "metallic": 0.90,
        "description": "Dark bronze for statues",
    },
    # =========================================================================
    # GLASS MATERIALS (Windows)
    # =========================================================================
    "gm_glass_clear": {
        "category": "glass",
        "base_color": GLASS_COLORS["clear"],
        "roughness": 0.05,
        "metallic": 0.0,
        "transmission": 0.95,
        "ior": 1.45,
        "description": "Clear glass for clerestory",
    },
    "gm_glass_frosted": {
        "category": "glass",
        "base_color": GLASS_COLORS["frosted"],
        "roughness": 0.35,
        "metallic": 0.0,
        "transmission": 0.85,
        "ior": 1.45,
        "description": "Frosted glass diffusing light",
    },
    "gm_stained_blue": {
        "category": "glass",
        "base_color": GLASS_COLORS["stained_blue"],
        "roughness": 0.15,
        "metallic": 0.0,
        "transmission": 0.70,
        "emission": 0.3,
        "ior": 1.52,
        "description": "Blue stained glass",
    },
    "gm_stained_red": {
        "category": "glass",
        "base_color": GLASS_COLORS["stained_red"],
        "roughness": 0.15,
        "metallic": 0.0,
        "transmission": 0.65,
        "emission": 0.4,
        "ior": 1.52,
        "description": "Red stained glass",
    },
    "gm_stained_gold": {
        "category": "glass",
        "base_color": GLASS_COLORS["stained_gold"],
        "roughness": 0.15,
        "metallic": 0.0,
        "transmission": 0.75,
        "emission": 0.5,
        "ior": 1.52,
        "description": "Gold/amber stained glass",
    },
    "gm_stained_purple": {
        "category": "glass",
        "base_color": GLASS_COLORS["stained_purple"],
        "roughness": 0.15,
        "metallic": 0.0,
        "transmission": 0.60,
        "emission": 0.3,
        "ior": 1.52,
        "description": "Purple stained glass (Outora cosmic)",
    },
    # =========================================================================
    # FABRIC MATERIALS (Furniture)
    # =========================================================================
    "gm_velvet_red": {
        "category": "fabric",
        "base_color": FABRIC_COLORS["velvet_red"],
        "roughness": 0.85,
        "metallic": 0.0,
        "sheen": 0.5,
        "subsurface": 0.05,
        "description": "Red velvet for chair seats",
    },
    "gm_leather_brown": {
        "category": "fabric",
        "base_color": FABRIC_COLORS["leather_brown"],
        "roughness": 0.55,
        "metallic": 0.0,
        "sheen": 0.2,
        "clearcoat": 0.15,
        "description": "Brown leather for desk chairs",
    },
}

MATERIAL_LIBRARY_ROOT = Path(__file__).resolve().parents[5] / "fab" / "materials" / "materials"

PBR_MAP_ALIASES = {
    "basecolor": ("basecolor", "albedo", "base_color", "diffuse"),
    "normal": ("normal", "norm"),
    "roughness": ("roughness", "rough"),
    "metalness": ("metalness", "metallic", "metal"),
    "height": ("height", "displacement", "disp"),
    "ao": ("ao", "ambientocclusion", "occlusion"),
}

PBR_COLORSPACE = {
    "basecolor": "sRGB",
    "normal": "Non-Color",
    "roughness": "Non-Color",
    "metalness": "Non-Color",
    "height": "Non-Color",
    "ao": "Non-Color",
}

MATERIAL_ID_ALIASES = {
    "limestone_weathered": "stone_castle",
    "oak_aged": "wood_weathered",
}

STONE_VARIANT_MATERIALS = {
    "limestone_weathered": "limestone_weathered",
    "limestone_light": "stone_castle",
    "limestone_warm": "stone_castle",
    "stone_castle": "stone_castle",
    "brick_weathered": "brick_weathered",
}

STONE_VARIANT_FALLBACKS = {
    "limestone_weathered": "gm_stone_weathered",
    "limestone_light": "gm_stone_light",
    "limestone_warm": "gm_stone_warm",
    "stone_castle": "gm_stone_warm",
    "brick_weathered": "gm_stone_dark",
}

WOOD_VARIANT_MATERIALS = {
    "oak_aged": "oak_aged",
    "oak_planks": "oak_planks",
    "walnut_dark": "walnut_dark",
}

WOOD_VARIANT_FALLBACKS = {
    "oak_aged": "gm_wood_aged",
    "oak_planks": "gm_wood_shelf",
    "walnut_dark": "gm_wood_rail",
}


# =============================================================================
# MATERIAL CREATION FUNCTIONS
# =============================================================================


def create_material(name: str, config: Dict[str, Any]) -> bpy.types.Material:
    """Create a Principled BSDF material from configuration."""

    # Check if exists
    mat = bpy.data.materials.get(name)
    if mat:
        return mat

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Get or create Principled BSDF
    bsdf = nodes.get("Principled BSDF")
    if not bsdf:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")

    output = nodes.get("Material Output")
    if not output:
        output = nodes.new("ShaderNodeOutputMaterial")

    # Base color
    base_color = config.get("base_color", (0.5, 0.5, 0.5))
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)

    # Roughness
    bsdf.inputs["Roughness"].default_value = config.get("roughness", 0.5)

    # Metallic
    bsdf.inputs["Metallic"].default_value = config.get("metallic", 0.0)

    # Subsurface (for organic materials)
    if "subsurface" in config:
        bsdf.inputs["Subsurface Weight"].default_value = config["subsurface"]
        bsdf.inputs["Subsurface Radius"].default_value = (0.1, 0.05, 0.02)

    # Clearcoat (for polished surfaces)
    if "clearcoat" in config:
        bsdf.inputs["Coat Weight"].default_value = config["clearcoat"]
        bsdf.inputs["Coat Roughness"].default_value = 0.1

    # Sheen (for fabric)
    if "sheen" in config:
        bsdf.inputs["Sheen Weight"].default_value = config["sheen"]

    # Transmission (for glass)
    if "transmission" in config:
        bsdf.inputs["Transmission Weight"].default_value = config["transmission"]

    # IOR
    if "ior" in config:
        bsdf.inputs["IOR"].default_value = config["ior"]

    # Emission (for stained glass glow)
    if "emission" in config and config["emission"] > 0:
        emission_color = config.get("base_color", (1, 1, 1))
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = config["emission"]

    # Add procedural bump for stone/wood
    if config.get("bump_strength", 0) > 0:
        add_procedural_bump(
            mat, config["bump_strength"], config.get("category", "stone")
        )

    # Connect
    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])

    return mat


def _resolve_material_dir(material_id: str) -> Optional[Path]:
    if not MATERIAL_LIBRARY_ROOT.exists():
        return None

    for category_dir in MATERIAL_LIBRARY_ROOT.iterdir():
        if not category_dir.is_dir():
            continue
        candidate = category_dir / material_id
        if candidate.is_dir():
            return candidate

    alias = MATERIAL_ID_ALIASES.get(material_id)
    if alias and alias != material_id:
        return _resolve_material_dir(alias)

    return None


def _map_type_from_stem(stem: str) -> Optional[str]:
    for map_type, aliases in PBR_MAP_ALIASES.items():
        for alias in aliases:
            if stem == alias or stem.endswith(f"_{alias}"):
                return map_type
    return None


def _load_image(path: Path, colorspace: str) -> Optional[bpy.types.Image]:
    try:
        image = bpy.data.images.load(str(path), check_existing=True)
    except Exception:
        return None

    if image and hasattr(image, "colorspace_settings"):
        try:
            image.colorspace_settings.name = colorspace
        except Exception:
            pass

    return image


def _find_pbr_maps(material_dir: Path) -> Dict[str, Path]:
    maps: Dict[str, Path] = {}
    for entry in material_dir.iterdir():
        if not entry.is_file():
            continue
        if entry.suffix.lower() not in {".png", ".jpg", ".jpeg", ".tga"}:
            continue
        map_type = _map_type_from_stem(entry.stem.lower())
        if map_type and map_type not in maps:
            maps[map_type] = entry
    return maps


def create_pbr_material(material_id: str) -> Optional[bpy.types.Material]:
    material_dir = _resolve_material_dir(material_id)
    if not material_dir:
        return None

    existing = bpy.data.materials.get(material_id)
    if existing:
        return existing

    maps = _find_pbr_maps(material_dir)
    if "basecolor" not in maps:
        return None

    mat = bpy.data.materials.new(material_id)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-900, 0)
    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-700, 0)
    links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (200, 0)
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (500, 0)
    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])

    def add_texture(map_key: str, location_y: int) -> Optional[bpy.types.Node]:
        path = maps.get(map_key)
        if not path:
            return None
        image = _load_image(path, PBR_COLORSPACE.get(map_key, "Non-Color"))
        if not image:
            return None
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        node.label = map_key
        node.location = (-450, location_y)
        node.extension = "REPEAT"
        links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node

    base_node = add_texture("basecolor", 200)
    ao_node = add_texture("ao", 0)

    if base_node:
        if ao_node:
            mix = nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "MULTIPLY"
            mix.inputs["Fac"].default_value = 1.0
            mix.location = (-100, 200)
            links.new(base_node.outputs["Color"], mix.inputs["Color1"])
            links.new(ao_node.outputs["Color"], mix.inputs["Color2"])
            links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            links.new(base_node.outputs["Color"], bsdf.inputs["Base Color"])

    rough_node = add_texture("roughness", -200)
    if rough_node:
        links.new(rough_node.outputs["Color"], bsdf.inputs["Roughness"])

    metal_node = add_texture("metalness", -400)
    if metal_node:
        links.new(metal_node.outputs["Color"], bsdf.inputs["Metallic"])

    normal_node = add_texture("normal", -600)
    height_node = add_texture("height", -800)

    normal_map = None
    if normal_node:
        normal_map = nodes.new("ShaderNodeNormalMap")
        normal_map.location = (-150, -600)
        links.new(normal_node.outputs["Color"], normal_map.inputs["Color"])

    if height_node:
        bump = nodes.new("ShaderNodeBump")
        bump.location = (50, -700)
        links.new(height_node.outputs["Color"], bump.inputs["Height"])
        if normal_map:
            links.new(normal_map.outputs["Normal"], bump.inputs["Normal"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif normal_map:
        links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def add_procedural_bump(mat: bpy.types.Material, strength: float, category: str):
    """Add procedural bump/normal mapping based on material category."""
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    bsdf = nodes.get("Principled BSDF")
    if not bsdf:
        return

    # Create noise texture
    noise = nodes.new("ShaderNodeTexNoise")
    noise.location = (-400, -200)

    # Create bump node
    bump = nodes.new("ShaderNodeBump")
    bump.location = (-200, -200)
    bump.inputs["Strength"].default_value = strength

    if category == "stone":
        noise.inputs["Scale"].default_value = 15.0
        noise.inputs["Detail"].default_value = 8.0
        noise.inputs["Roughness"].default_value = 0.6
        bump.inputs["Distance"].default_value = 0.02
    elif category == "wood":
        noise.inputs["Scale"].default_value = 50.0
        noise.inputs["Detail"].default_value = 4.0
        noise.inputs["Roughness"].default_value = 0.4
        noise.inputs["Distortion"].default_value = 2.0
        bump.inputs["Distance"].default_value = 0.005
    else:
        noise.inputs["Scale"].default_value = 20.0
        noise.inputs["Detail"].default_value = 5.0

    # Connect
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def create_all_materials() -> Dict[str, bpy.types.Material]:
    """Create all materials in the library."""
    print("\n" + "=" * 60)
    print("GOTHIC MATERIALS SYSTEM")
    print("=" * 60)

    materials = {}
    categories = {}

    for name, config in MATERIAL_CONFIGS.items():
        mat = create_material(name, config)
        materials[name] = mat

        cat = config.get("category", "other")
        if cat not in categories:
            categories[cat] = []
        categories[cat].append(name)

    # Print summary
    print("\n📦 Materials created by category:")
    for cat, names in categories.items():
        print(f"\n   {cat.upper()} ({len(names)}):")
        for name in names:
            desc = MATERIAL_CONFIGS[name].get("description", "")
            print(f"      • {name}: {desc}")

    print("\n" + "=" * 60)
    print(f"Total: {len(materials)} materials created")
    print("=" * 60 + "\n")

    return materials


# =============================================================================
# MATERIAL APPLICATION
# =============================================================================

STONE_VARIANT_PATTERNS = (
    "Pier",
    "Column",
    "Arch",
    "Rib",
    "Buttress",
    "Wall",
)

WOOD_VARIANT_PATTERNS = (
    "Desk",
    "desk",
    "Shelf",
    "shelf",
    "Balustrade",
    "Rail",
    "Beam",
    "beam",
    "Book",
)

@dataclass(frozen=True)
class MaterialAssignment:
    key: str
    fallback: Optional[str] = None


# Mapping from object name patterns to materials
OBJECT_MATERIAL_MAP = {
    # =========================================================================
    # OUTORA LIBRARY KIT OUTPUTS (snake_case instance names)
    # =========================================================================
    # Primary structure
    "main_piers": "gm_stone_light",
    "crossing_arches": "gm_stone_warm",
    "transverse_ribs": "gm_stone_light",
    # Secondary structure
    "arcade_columns": "gm_stone_light",
    "nave_arches": "gm_stone_warm",
    "buttresses": "gm_stone_weathered",
    "exterior_walls": "gm_stone_weathered",
    "clerestory_walls": "gm_stone_warm",
    "apse_walls": "gm_stone_warm",
    # Floors / horizontal
    "ground_floor": "gm_stone_polished",  # marble-like main floor
    "mezzanine_floor": "gm_wood_aged",  # wood gallery for variation
    "mezzanine_beams": "gm_wood_beam",
    # Circulation
    "grand_stairs": "gm_stone_light",
    "spiral_stairs": "gm_stone_light",
    # Windows / decorative
    "lancet_windows_ground": "gm_stained_blue",
    "lancet_windows_clerestory": "gm_glass_frosted",
    "rose_windows": "gm_stained_purple",
    "balustrades": "gm_iron_wrought",
    # Furniture / props
    "study_pod": "gm_wood_desk",
    "shelf_wall": "gm_wood_shelf",
    "reading_alcove": "gm_wood_aged",
    "plinth_positions": "gm_stone_polished",
    "statue_positions": "gm_bronze_dark",
    # Environment shell
    "env_ground": "gm_stone_weathered",
    "env_ceiling": "gm_stone_dark",
    # Structural (stone)
    "Pier": "gm_stone_light",
    "Column": "gm_stone_light",
    "Arch": "gm_stone_warm",
    "Rib": "gm_stone_light",
    "Buttress": "gm_stone_weathered",
    "Wall": "gm_stone_warm",
    "Floor": "gm_stone_floor",
    "floor": "gm_stone_floor",
    # Windows (glass)
    "Window": "gm_stained_gold",
    "Lancet": "gm_stained_blue",
    "Rose": "gm_stained_purple",
    "Clerestory": "gm_glass_frosted",
    # Wood elements
    "Desk": "gm_wood_desk",
    "desk": "gm_wood_desk",
    "Shelf": "gm_wood_shelf",
    "shelf": "gm_wood_shelf",
    "Balustrade": "gm_wood_rail",
    "Rail": "gm_wood_rail",
    "Beam": "gm_wood_beam",
    "beam": "gm_wood_beam",
    "Book": "gm_wood_aged",
    # Metal
    "Chandelier": "gm_brass_polished",
    "Lamp": "gm_brass_aged",
    "lamp": "gm_brass_aged",
    "Statue": "gm_bronze_dark",
    "statue": "gm_bronze_dark",
    "Plinth": "gm_stone_polished",
    # Furniture
    "Chair": "gm_leather_brown",
    "chair": "gm_leather_brown",
    "Cushion": "gm_velvet_red",
}


def resolve_material_map(
    stone_variant: Optional[str] = None,
    wood_variant: Optional[str] = None,
) -> Dict[str, MaterialAssignment]:
    """Resolve a material map with optional stone/wood variant overrides."""
    material_map: Dict[str, MaterialAssignment] = {
        pattern: MaterialAssignment(mat_name)
        for pattern, mat_name in OBJECT_MATERIAL_MAP.items()
    }

    if stone_variant:
        stone_material = STONE_VARIANT_MATERIALS.get(stone_variant)
        if stone_material:
            stone_fallback = STONE_VARIANT_FALLBACKS.get(stone_variant)
            for pattern in STONE_VARIANT_PATTERNS:
                material_map[pattern] = MaterialAssignment(
                    stone_material, stone_fallback
                )

    if wood_variant:
        wood_material = WOOD_VARIANT_MATERIALS.get(wood_variant)
        if wood_material:
            wood_fallback = WOOD_VARIANT_FALLBACKS.get(wood_variant)
            for pattern in WOOD_VARIANT_PATTERNS:
                material_map[pattern] = MaterialAssignment(wood_material, wood_fallback)

    return material_map


def apply_material_to_object(
    obj: bpy.types.Object, mat_name: str, fallback: Optional[str] = None
):
    """Apply a material to an object."""
    if obj.type != "MESH":
        return False

    mat = bpy.data.materials.get(mat_name)
    if not mat:
        if mat_name in MATERIAL_CONFIGS:
            mat = create_material(mat_name, MATERIAL_CONFIGS.get(mat_name, {}))
        else:
            mat = create_pbr_material(mat_name)

    if not mat and fallback:
        if fallback in MATERIAL_CONFIGS:
            mat = create_material(fallback, MATERIAL_CONFIGS.get(fallback, {}))
        else:
            mat = create_pbr_material(fallback)

    if mat:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        return True
    return False


def auto_assign_material(
    obj: bpy.types.Object,
    material_map: Optional[Dict[str, MaterialAssignment]] = None,
) -> Optional[str]:
    """Automatically assign material based on object name."""
    name = obj.name
    name_lower = name.lower()

    if material_map is None:
        material_map = {
            pattern: MaterialAssignment(mat_name)
            for pattern, mat_name in OBJECT_MATERIAL_MAP.items()
        }

    # Prefer more specific patterns (e.g., "lancet_windows_ground") over generic
    # ones (e.g., "window") and match case-insensitively (many kit instances are
    # snake_case).
    for pattern, assignment in sorted(
        material_map.items(), key=lambda item: len(item[0]), reverse=True
    ):
        if pattern.lower() in name_lower:
            mat_name = assignment.key
            if apply_material_to_object(obj, mat_name, assignment.fallback):
                return mat_name

    return None


def apply_materials_to_scene(
    collection_name: Optional[str] = None,
    stone_variant: Optional[str] = None,
    wood_variant: Optional[str] = None,
    color_palette: Optional[str] = None,
):
    """Apply materials to all objects in scene or specified collection."""
    print("\n🎨 Applying materials to scene...")

    _ = color_palette
    material_map = resolve_material_map(
        stone_variant=stone_variant,
        wood_variant=wood_variant,
    )

    if collection_name:
        col = bpy.data.collections.get(collection_name)
        if not col:
            print(f"   ❌ Collection '{collection_name}' not found")
            return
        objects = col.all_objects
    else:
        objects = bpy.context.scene.objects

    applied = 0
    skipped = 0

    for obj in objects:
        if obj.type != "MESH":
            continue

        mat_name = auto_assign_material(obj, material_map)
        if mat_name:
            applied += 1
        else:
            skipped += 1

    print(f"   ✅ Applied materials to {applied} objects")
    if skipped > 0:
        print(f"   ⚠️ Skipped {skipped} objects (no matching pattern)")


def apply_materials_to_collection(collection_name: str, material_name: str):
    """Apply a single material to all objects in a collection."""
    col = bpy.data.collections.get(collection_name)
    if not col:
        print(f"❌ Collection '{collection_name}' not found")
        return

    mat = bpy.data.materials.get(material_name)
    if not mat:
        if material_name in MATERIAL_CONFIGS:
            mat = create_material(material_name, MATERIAL_CONFIGS[material_name])
        else:
            print(f"❌ Material '{material_name}' not found")
            return

    count = 0
    for obj in col.all_objects:
        if obj.type == "MESH":
            obj.data.materials.clear()
            obj.data.materials.append(mat)
            count += 1

    print(f"✅ Applied '{material_name}' to {count} objects in '{collection_name}'")


# =============================================================================
# ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    create_all_materials()
    apply_materials_to_scene()
