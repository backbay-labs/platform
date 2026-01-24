## SigilData - Resource class for sigil artifacts in BackBay Imperium
##
## Holds all sigil properties derived from seed: element, rarity, traits,
## passive buffs, and ability type. Used by SigilInventory and Unit systems.
class_name SigilData
extends Resource

# =============================================================================
# ENUMS
# =============================================================================

enum Element {
	EYE,      # Perception, reveal
	SPIRAL,   # Movement, phase dash
	STAR,     # Damage, radiant burst
	VOID,     # Stealth, shadow cloak
	FLAME,    # Attack speed, immolation
	CROWN     # Team buffs, rally
}

enum Rarity {
	COMMON,     # Cosmetic only
	UNCOMMON,   # + Passive buff
	RARE,       # + Active ability
	LEGENDARY,  # + Enhanced buffs + Summon
	MYTHIC      # + All doubled + Familiar
}

enum Symmetry {
	NONE,
	BILATERAL,  # Defense buff
	RADIAL4,    # Speed buff
	RADIAL6,    # Crit buff
	RADIAL8,    # All stats minor
	PERFECT     # All stats major
}

enum Style {
	GOTHIC,
	CIRCUIT,
	RUNIC,
	ORGANIC
}

# =============================================================================
# PROPERTIES
# =============================================================================

## Unique identifier for this sigil instance
@export var id: String = ""

## Seed used to generate this sigil (deterministic derivation)
@export var seed: String = ""

## User-set intention/name
@export var intention: String = ""

## Visual style of the sigil
@export var style: Style = Style.GOTHIC

## Primary element determining ability type
@export var element: Element = Element.EYE

## Rarity tier determining capabilities
@export var rarity: Rarity = Rarity.COMMON

## Symmetry pattern for passive buffs
@export var symmetry: Symmetry = Symmetry.NONE

## Complexity level (1-10)
@export var complexity: int = 5

## Primary color as RGB array [r, g, b] (0.0-1.0)
@export var color: Array[float] = [0.83, 0.66, 0.29]  # Gold default

## Structural traits
@export var has_inner_circle: bool = false
@export var has_outer_ring: bool = false
@export var has_runic_marks: bool = false
@export var has_concentric: bool = false

## Glyph and node counts
@export var glyph_count: int = 3
@export var node_count: int = 6

## Path to 3D asset (GLB file)
@export var asset_path: String = ""

## Epoch when sigil was created
@export var epoch_id: String = ""

## Lineage - ID of parent sigil if this is a fork
@export var parent_id: String = ""

## Fork IDs - children of this sigil
@export var fork_ids: Array[String] = []

## Ritual ID if created during a ritual
@export var ritual_id: String = ""

# =============================================================================
# DERIVED PROPERTIES
# =============================================================================

## Check if sigil has passive buffs (Uncommon+)
func has_passive_buffs() -> bool:
	return rarity >= Rarity.UNCOMMON

## Check if sigil has active ability (Rare+)
func has_ability() -> bool:
	return rarity >= Rarity.RARE

## Check if sigil can summon (Legendary+)
func can_summon() -> bool:
	return rarity >= Rarity.LEGENDARY

## Check if sigil has familiar (Mythic only)
func has_familiar() -> bool:
	return rarity == Rarity.MYTHIC

## Get buff multiplier based on rarity
func get_buff_multiplier() -> float:
	match rarity:
		Rarity.MYTHIC:
			return 2.0  # All powers doubled
		Rarity.LEGENDARY:
			return 1.5  # Enhanced buffs
		_:
			return 1.0

# =============================================================================
# STATIC FACTORY
# =============================================================================

## Create a SigilData from a dictionary (e.g., from game snapshot)
static func from_dict(data: Dictionary) -> SigilData:
	var sigil = SigilData.new()

	sigil.id = str(data.get("id", ""))
	sigil.seed = str(data.get("seed", ""))
	sigil.intention = str(data.get("intention", ""))

	# Style
	var style_str = str(data.get("style", "gothic")).to_lower()
	match style_str:
		"circuit": sigil.style = Style.CIRCUIT
		"runic": sigil.style = Style.RUNIC
		"organic": sigil.style = Style.ORGANIC
		_: sigil.style = Style.GOTHIC

	# Element
	var element_str = str(data.get("element", "eye")).to_lower()
	match element_str:
		"spiral": sigil.element = Element.SPIRAL
		"star": sigil.element = Element.STAR
		"void": sigil.element = Element.VOID
		"flame": sigil.element = Element.FLAME
		"crown": sigil.element = Element.CROWN
		_: sigil.element = Element.EYE

	# Rarity
	var rarity_str = str(data.get("rarity", "common")).to_lower()
	match rarity_str:
		"uncommon": sigil.rarity = Rarity.UNCOMMON
		"rare": sigil.rarity = Rarity.RARE
		"legendary": sigil.rarity = Rarity.LEGENDARY
		"mythic": sigil.rarity = Rarity.MYTHIC
		_: sigil.rarity = Rarity.COMMON

	# Symmetry
	var symmetry_str = str(data.get("symmetry", "none")).to_lower()
	match symmetry_str:
		"bilateral": sigil.symmetry = Symmetry.BILATERAL
		"radial4": sigil.symmetry = Symmetry.RADIAL4
		"radial6": sigil.symmetry = Symmetry.RADIAL6
		"radial8": sigil.symmetry = Symmetry.RADIAL8
		"perfect": sigil.symmetry = Symmetry.PERFECT
		_: sigil.symmetry = Symmetry.NONE

	sigil.complexity = int(data.get("complexity", 5))

	# Color
	var color_data = data.get("color", [0.83, 0.66, 0.29])
	if color_data is Array and color_data.size() >= 3:
		sigil.color = [float(color_data[0]), float(color_data[1]), float(color_data[2])]

	# Traits
	sigil.has_inner_circle = bool(data.get("has_inner_circle", false))
	sigil.has_outer_ring = bool(data.get("has_outer_ring", false))
	sigil.has_runic_marks = bool(data.get("has_runic_marks", false))
	sigil.has_concentric = bool(data.get("has_concentric", false))
	sigil.glyph_count = int(data.get("glyph_count", 3))
	sigil.node_count = int(data.get("node_count", 6))

	sigil.asset_path = str(data.get("asset_path", ""))
	sigil.epoch_id = str(data.get("epoch_id", ""))
	sigil.parent_id = str(data.get("parent_id", ""))
	sigil.ritual_id = str(data.get("ritual_id", ""))

	# Fork IDs
	var forks = data.get("fork_ids", [])
	if forks is Array:
		for fork_id in forks:
			sigil.fork_ids.append(str(fork_id))

	return sigil

## Convert to dictionary for serialization
func to_dict() -> Dictionary:
	return {
		"id": id,
		"seed": seed,
		"intention": intention,
		"style": Style.keys()[style].to_lower(),
		"element": Element.keys()[element].to_lower(),
		"rarity": Rarity.keys()[rarity].to_lower(),
		"symmetry": Symmetry.keys()[symmetry].to_lower(),
		"complexity": complexity,
		"color": color,
		"has_inner_circle": has_inner_circle,
		"has_outer_ring": has_outer_ring,
		"has_runic_marks": has_runic_marks,
		"has_concentric": has_concentric,
		"glyph_count": glyph_count,
		"node_count": node_count,
		"asset_path": asset_path,
		"epoch_id": epoch_id,
		"parent_id": parent_id,
		"fork_ids": fork_ids,
		"ritual_id": ritual_id,
	}

# =============================================================================
# DISPLAY HELPERS
# =============================================================================

## Get human-readable element name
func get_element_name() -> String:
	return Element.keys()[element].capitalize()

## Get human-readable rarity name
func get_rarity_name() -> String:
	return Rarity.keys()[rarity].capitalize()

## Get human-readable symmetry name
func get_symmetry_name() -> String:
	match symmetry:
		Symmetry.BILATERAL: return "Bilateral"
		Symmetry.RADIAL4: return "Fourfold"
		Symmetry.RADIAL6: return "Sixfold"
		Symmetry.RADIAL8: return "Eightfold"
		Symmetry.PERFECT: return "Perfect"
		_: return "Asymmetric"

## Get rarity color for UI display
func get_rarity_color() -> Color:
	match rarity:
		Rarity.COMMON: return Color(0.6, 0.6, 0.6)       # Gray
		Rarity.UNCOMMON: return Color(0.2, 0.8, 0.2)    # Green
		Rarity.RARE: return Color(0.2, 0.5, 1.0)        # Blue
		Rarity.LEGENDARY: return Color(0.8, 0.4, 0.9)   # Purple
		Rarity.MYTHIC: return Color(1.0, 0.8, 0.2)      # Gold
		_: return Color.WHITE

## Get primary color as Godot Color
func get_color() -> Color:
	if color.size() >= 3:
		return Color(color[0], color[1], color[2])
	return Color(0.83, 0.66, 0.29)  # Gold fallback

## Get trait descriptions for display
func get_trait_descriptions() -> Array[String]:
	var descriptions: Array[String] = []

	if symmetry != Symmetry.NONE:
		descriptions.append(get_symmetry_name() + " Symmetry")

	if has_inner_circle:
		descriptions.append("Inner Circle")
	if has_outer_ring:
		descriptions.append("Outer Ring")
	if has_runic_marks:
		descriptions.append("Runic Marks")
	if has_concentric:
		descriptions.append("Concentric Rings")

	descriptions.append("%d Glyphs" % glyph_count)
	descriptions.append("%d Nodes" % node_count)

	return descriptions
