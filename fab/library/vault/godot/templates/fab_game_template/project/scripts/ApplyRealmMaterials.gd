extends Node

## Apply colored materials to Home Realm meshes.
## Attach to a node above the level instance.

# Material colors by asset type (matching Blender definitions)
const MATERIAL_COLORS = {
	"fountain": Color(0.65, 0.62, 0.58),
	"ground_tile": Color(0.25, 0.50, 0.15),
	"bench": Color(0.45, 0.30, 0.18),
	"lantern": Color(0.65, 0.55, 0.30),
	"wizard_tower": Color(0.35, 0.32, 0.30),
	"cottage": Color(0.45, 0.28, 0.15),
	"shrine": Color(0.65, 0.62, 0.58),
	"archway": Color(0.65, 0.62, 0.58),
	"portal_frame": Color(0.35, 0.32, 0.30),
	"fence_segment": Color(0.48, 0.32, 0.18),
	"bridge": Color(0.45, 0.28, 0.15),
	"rock_formation": Color(0.45, 0.42, 0.40),
	"cliff_edge": Color(0.50, 0.48, 0.45),
	"stepping_stones": Color(0.45, 0.42, 0.40),
	"waterfall_rock": Color(0.45, 0.42, 0.40),
	"ancient_tree": Color(0.30, 0.18, 0.10),
	"mushroom_cluster": Color(0.85, 0.75, 0.65),
	"flower_cluster": Color(0.15, 0.45, 0.12),
	"bush_magical": Color(0.08, 0.28, 0.06),
	"vine_growth": Color(0.20, 0.40, 0.12),
	"lily_pads": Color(0.18, 0.55, 0.25),
	"crystal": Color(0.30, 0.60, 0.90),
	"stone_obelisk": Color(0.40, 0.38, 0.42),
	"magic_orb": Color(0.40, 0.70, 1.00),
	"statue": Color(0.55, 0.52, 0.50),
	"bookshelf": Color(0.40, 0.25, 0.12),
	"treasure_chest": Color(0.50, 0.30, 0.15),
	"cauldron": Color(0.20, 0.18, 0.18),
	"signpost": Color(0.55, 0.35, 0.20),
}

# Emissive materials
const EMISSIVE_TYPES = ["crystal", "magic_orb", "lantern", "portal_frame", "bush_magical", "cauldron"]

var materials_cache: Dictionary = {}


func _ready() -> void:
	# Wait one frame for level to load
	await get_tree().process_frame

	# Search the parent (FabLevelLoader) since level geometry is loaded there
	var search_root := get_parent() if get_parent() else self
	apply_materials_to_children(search_root)
	print("ApplyRealmMaterials: Materials applied")


func apply_materials_to_children(root: Node) -> void:
	for child in root.get_children():
		if child is MeshInstance3D:
			apply_material_to_mesh(child as MeshInstance3D)
		apply_materials_to_children(child)


func apply_material_to_mesh(mesh: MeshInstance3D) -> void:
	# Get parent name to help identify asset type (GLB imports use parent names)
	var parent_name := ""
	if mesh.get_parent():
		parent_name = mesh.get_parent().name

	var asset_type := get_asset_type(mesh.name, parent_name)
	if asset_type.is_empty():
		return

	var mat := get_or_create_material(asset_type)
	if mat:
		mesh.material_override = mat


func get_asset_type(node_name: String, parent_name: String = "") -> String:
	# Try mesh name first
	var lower := node_name.to_lower()
	for asset_type in MATERIAL_COLORS.keys():
		if asset_type in lower:
			return asset_type

	# Try parent name (GLB imports put mesh as child of named empty)
	if not parent_name.is_empty():
		var parent_lower := parent_name.to_lower()
		for asset_type in MATERIAL_COLORS.keys():
			if asset_type in parent_lower:
				return asset_type

	return ""


func get_or_create_material(asset_type: String) -> StandardMaterial3D:
	if asset_type in materials_cache:
		return materials_cache[asset_type]

	if asset_type not in MATERIAL_COLORS:
		return null

	var mat := StandardMaterial3D.new()
	mat.albedo_color = MATERIAL_COLORS[asset_type]
	mat.roughness = 0.7
	mat.metallic = 0.0

	# Add emission for glowing objects
	if asset_type in EMISSIVE_TYPES:
		mat.emission_enabled = true
		mat.emission = MATERIAL_COLORS[asset_type]
		mat.emission_energy_multiplier = 0.5

	materials_cache[asset_type] = mat
	return mat
