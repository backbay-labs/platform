# gdlint:ignore = class-definitions-order
extends Node3D
class_name Unit3D

## A 3D unit with skeletal animations.
## Supports both embedded animations and shared animation libraries.
## Custom meshes rigged to Mixamo skeleton can use shared humanoid animations.

signal animation_finished(anim_name: String)

enum State { IDLE, WALKING, ATTACKING, DYING }

const MODEL_PATH := "res://assets/units/models/"
const SHARED_ANIM_PATH := "res://assets/units/animations/humanoid_base.glb"
const PICK_LAYER := 1

# Unit categories for animation selection
enum UnitCategory { HUMANOID, NAVAL, MOUNTED, SIEGE }

# Models with proper 3D geometry that can render (not flat/broken)
# Based on analysis: X dimension > 0.3, Z dimension < 10, reasonable vertex count
const VALID_3D_MODELS := [
	"warrior",      # 0.80 x 2.00 x 0.48, 2382 verts
	"crossbowman",  # 0.76 x 2.00 x 0.37, 11K verts
	"infantry",     # 1.50 x 2.00 x 2.48, 30K verts
	"landsknecht",  # 0.68 x 2.00 x 2.08, 25K verts
	"worker",       # 1.09 x 2.00 x 1.81, 1176 verts
	"slinger",      # 0.39 x 2.00 x 0.55, 2267 verts
	"longbowman",   # 1.38 x 2.00 x 1.65, 2223 verts
	"legion",       # 2.47 x 2.00 x 2.05, 1689 verts
	"pikeman",      # 2.77 x 2.00 x 1.34, 1738 verts
	"mangonel",     # 3.24 x 2.00 x 2.43, 24K verts (siege)
	"ironclad",     # 0.40 x 0.83 x 0.19, 5144 verts (naval)
	"battleship",   # 1.19 x 0.96 x 1.49, 49K verts (naval)
	"caravel",      # 0.93 x 0.51 x 0.32, 44K verts (naval)
]
# Broken models (flat 2D planes, extreme proportions, or very low poly):
# archer (95 verts), settler (flat), rifleman (flat), frigate (flat),
# galley (flat), trireme (flat), spearman (60 wide!), conquistador (40 wide),
# musketeer (7 wide), great_general (narrow), missionary (narrow), trebuchet (narrow)

@export var unit_type: String = ""
@export var unit_id: int = -1
@export var owner_id: int = -1

var current_state: State = State.IDLE
var target_rotation: float = 0.0
var _model: Node3D = null
var _animation_player: AnimationPlayer = null
var _skeleton: Skeleton3D = null
var _unit_category: UnitCategory = UnitCategory.HUMANOID
var _pick_area: Area3D = null

# Static cache for shared animations (loaded once, reused)
static var _shared_animations: Dictionary = {}  # category -> {anim_name -> Animation}
static var _shared_anims_loaded: bool = false


func _ready() -> void:
	if unit_type != "":
		load_model(unit_type)


func _process(delta: float) -> void:
	# Smoothly rotate toward target direction
	if abs(rotation.y - target_rotation) > 0.01:
		rotation.y = lerp_angle(rotation.y, target_rotation, delta * 8.0)


func load_model(type_name: String) -> bool:
	"""Load the GLB model for this unit type."""
	unit_type = type_name

	# Clear existing model
	if _model:
		_model.queue_free()
		_model = null
		_animation_player = null
		_skeleton = null

	# Determine unit category from type name
	_unit_category = _get_unit_category(type_name)

	# Check if this model has valid 3D geometry
	if type_name in VALID_3D_MODELS:
		print("[Unit3D] Loading GLB for valid model: %s" % type_name)
		var loaded := _load_glb_as_static(type_name)
		if loaded:
			print("[Unit3D]   -> GLB loaded successfully")
			_ensure_pick_proxy()
			return true
		print("[Unit3D]   -> GLB load failed, using placeholder")

	# Fallback to colored placeholder for broken/flat models
	print("[Unit3D] Using placeholder for: %s" % type_name)
	_spawn_placeholder_model(type_name)
	return true


func _load_glb_as_static(type_name: String) -> bool:
	"""Load GLB model as static mesh (no skinning) for Compatibility renderer."""
	var path := MODEL_PATH + type_name + ".glb"

	if not ResourceLoader.exists(path):
		push_warning("[Unit3D] Model not found: %s" % path)
		return false

	var packed_scene: PackedScene = load(path)
	if not packed_scene:
		push_warning("[Unit3D] Failed to load: %s" % path)
		return false

	var instance := packed_scene.instantiate()

	# Find all meshes and create static copies
	var meshes := _collect_all_meshes(instance)
	if meshes.is_empty():
		instance.queue_free()
		push_warning("[Unit3D] No meshes found in: %s" % path)
		return false

	# Create a container for the static meshes
	var container := Node3D.new()
	container.name = "Model_%s" % type_name

	for mesh_data in meshes:
		var mi: MeshInstance3D = mesh_data["node"]
		var mesh: Mesh = mesh_data["mesh"]
		var global_xform: Transform3D = mesh_data["transform"]

		# Create static copy outside skeleton hierarchy
		var static_mi := MeshInstance3D.new()
		static_mi.mesh = mesh
		static_mi.transform = global_xform

		# Apply unshaded material with unit type color for visibility
		var color := _get_unit_type_color(type_name)
		var mat := StandardMaterial3D.new()
		mat.albedo_color = color
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		for i in range(mesh.get_surface_count()):
			static_mi.set_surface_override_material(i, mat)
		static_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

		container.add_child(static_mi)

	# Free the original skinned instance
	instance.queue_free()

	# Add container and apply scale
	_model = container
	add_child(_model)
	_model.scale = _get_model_scale()

	return true


func _collect_all_meshes(node: Node, parent_transform: Transform3D = Transform3D.IDENTITY) -> Array:
	"""Recursively collect all meshes with their global transforms."""
	var result := []
	var current_transform := parent_transform

	if node is Node3D:
		current_transform = parent_transform * (node as Node3D).transform

	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh and mi.mesh.get_surface_count() > 0:
			result.append({
				"node": mi,
				"mesh": mi.mesh,
				"transform": current_transform
			})

	for child in node.get_children():
		result.append_array(_collect_all_meshes(child, current_transform))

	return result

func _spawn_placeholder_model(type_name: String) -> void:
	# Colored placeholder based on unit type and category
	var mesh_instance := MeshInstance3D.new()
	var mesh: Mesh

	# Use different shapes for different unit categories
	match _unit_category:
		UnitCategory.NAVAL:
			# Elongated box for ships
			var box := BoxMesh.new()
			box.size = Vector3(0.3, 0.3, 0.8)
			mesh = box
			mesh_instance.position.y = 0.15
		UnitCategory.SIEGE:
			# Wider box for siege equipment
			var box := BoxMesh.new()
			box.size = Vector3(0.6, 0.5, 0.6)
			mesh = box
			mesh_instance.position.y = 0.25
		UnitCategory.MOUNTED:
			# Taller capsule for mounted units
			var capsule := CapsuleMesh.new()
			capsule.radius = 0.35
			capsule.height = 1.5
			mesh = capsule
			mesh_instance.position.y = 0.75
		_:
			# Standard capsule for humanoid
			var capsule := CapsuleMesh.new()
			capsule.radius = 0.3
			capsule.height = 1.0
			mesh = capsule
			mesh_instance.position.y = 0.5

	mesh_instance.mesh = mesh

	# Unit type colors
	var color := _get_unit_type_color(type_name)

	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mesh_instance.set_surface_override_material(0, mat)
	mesh_instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	_model = mesh_instance
	add_child(_model)
	_model.scale = _get_model_scale()
	_ensure_pick_proxy()


func _get_unit_type_color(type_name: String) -> Color:
	"""Return a color based on unit type for placeholder visualization."""
	match type_name:
		"warrior", "spearman", "pikeman", "legion", "infantry":
			return Color(0.8, 0.2, 0.2)  # Red - melee
		"archer", "crossbowman", "longbowman", "musketeer", "rifleman":
			return Color(0.2, 0.6, 0.2)  # Green - ranged
		"settler":
			return Color(0.9, 0.7, 0.2)  # Gold - civilian
		"worker":
			return Color(0.6, 0.4, 0.2)  # Brown - worker
		"scout", "horseman", "knight", "cavalry":
			return Color(0.2, 0.4, 0.8)  # Blue - fast/mounted
		"catapult", "trebuchet", "cannon", "artillery":
			return Color(0.5, 0.5, 0.5)  # Gray - siege
		"galley", "trireme", "caravel", "frigate", "battleship":
			return Color(0.2, 0.5, 0.7)  # Teal - naval
		"missionary", "great_general":
			return Color(0.8, 0.8, 0.2)  # Yellow - special
		_:
			return Color(0.6, 0.3, 0.6)  # Purple - unknown


func _ensure_pick_proxy() -> void:
	if _pick_area == null:
		_pick_area = Area3D.new()
		_pick_area.name = "PickProxy"
		_pick_area.collision_layer = PICK_LAYER
		_pick_area.collision_mask = 0
		_pick_area.set_meta("unit_id", unit_id)
		add_child(_pick_area)

		var shape := CapsuleShape3D.new()
		var collider := CollisionShape3D.new()
		collider.shape = shape
		_pick_area.add_child(collider)

	_update_pick_proxy_shape()


func _update_pick_proxy_shape() -> void:
	if _pick_area == null:
		return
	var collider := _pick_area.get_child(0) if _pick_area.get_child_count() > 0 else null
	if collider == null or not (collider is CollisionShape3D):
		return
	var shape := (collider as CollisionShape3D).shape
	if shape == null or not (shape is CapsuleShape3D):
		return
	var scale_factor := 1.0
	if _model:
		scale_factor = max(_model.scale.x, max(_model.scale.y, _model.scale.z))
	var capsule := shape as CapsuleShape3D
	capsule.radius = 0.35 * scale_factor
	capsule.height = 0.9 * scale_factor
	(collider as CollisionShape3D).position = Vector3(0, capsule.height * 0.5, 0)


func _get_unit_category(type_name: String) -> UnitCategory:
	"""Determine unit category from type name."""
	var naval_units := ["galley", "trireme", "caravel", "frigate", "ironclad", "battleship", "destroyer", "carrier"]
	var mounted_units := ["horseman", "knight", "cavalry", "chariot", "tank"]
	var siege_units := ["catapult", "trebuchet", "cannon", "artillery"]

	if type_name in naval_units:
		return UnitCategory.NAVAL
	elif type_name in mounted_units:
		return UnitCategory.MOUNTED
	elif type_name in siege_units:
		return UnitCategory.SIEGE
	else:
		return UnitCategory.HUMANOID


func _get_model_scale() -> Vector3:
	"""Get appropriate scale based on unit category."""
	match _unit_category:
		UnitCategory.NAVAL:
			# Naval units are typically larger meshes
			return Vector3(0.5, 0.5, 0.5)
		UnitCategory.MOUNTED:
			# Mounted units slightly larger than infantry
			return Vector3(1.2, 1.2, 1.2)
		UnitCategory.SIEGE:
			return Vector3(0.8, 0.8, 0.8)
		_:
			# Humanoid units - Mixamo models are ~2 units tall
			return Vector3(1.0, 1.0, 1.0)


func _load_shared_animations() -> void:
	"""Load animations from shared animation library for humanoid units."""
	if _unit_category != UnitCategory.HUMANOID:
		return  # Only humanoids use shared animations

	if not _animation_player:
		return

	# Load shared animations if not cached
	if not _shared_anims_loaded:
		_load_shared_animation_cache()

	# Get animations for this category
	var category_anims: Dictionary = _shared_animations.get(UnitCategory.HUMANOID, {})
	if category_anims.is_empty():
		return

	# Add shared animations to this unit's AnimationPlayer
	for anim_name in category_anims:
		if not _animation_player.has_animation(anim_name):
			var anim: Animation = category_anims[anim_name]
			# Create AnimationLibrary if needed
			if not _animation_player.has_animation_library("shared"):
				_animation_player.add_animation_library("shared", AnimationLibrary.new())
			var lib := _animation_player.get_animation_library("shared")
			lib.add_animation(anim_name, anim.duplicate())


static func _load_shared_animation_cache() -> void:
	"""Load and cache shared animations from the base humanoid model."""
	if _shared_anims_loaded:
		return

	_shared_anims_loaded = true
	_shared_animations[UnitCategory.HUMANOID] = {}

	if not ResourceLoader.exists(SHARED_ANIM_PATH):
		push_warning("Shared animation file not found: " + SHARED_ANIM_PATH)
		return

	var packed_scene: PackedScene = load(SHARED_ANIM_PATH)
	if not packed_scene:
		push_warning("Failed to load shared animation file: " + SHARED_ANIM_PATH)
		return

	var temp_instance := packed_scene.instantiate()
	var anim_player := _find_animation_player_static(temp_instance)

	if anim_player:
		for anim_name in anim_player.get_animation_list():
			if anim_name == "RESET":
				continue  # Skip reset animation
			var anim := anim_player.get_animation(anim_name)
			if anim:
				# Normalize animation name
				var normalized_name := _normalize_anim_name(anim_name)
				_shared_animations[UnitCategory.HUMANOID][normalized_name] = anim.duplicate()

		print("[Unit3D] Loaded %d shared humanoid animations" % _shared_animations[UnitCategory.HUMANOID].size())

	temp_instance.queue_free()


static func _find_animation_player_static(node: Node) -> AnimationPlayer:
	"""Static helper to find AnimationPlayer in a node tree."""
	if node is AnimationPlayer:
		return node
	for child in node.get_children():
		var found := _find_animation_player_static(child)
		if found:
			return found
	return null


static func _normalize_anim_name(anim_name: String) -> String:
	"""Normalize Mixamo animation names to standard names."""
	var lower := anim_name.to_lower()

	# Map common Mixamo naming conventions
	if "idle" in lower or "breathing" in lower:
		return "idle"
	elif "walk" in lower:
		return "walk"
	elif "run" in lower:
		return "run"
	elif "attack" in lower or "punch" in lower or "slash" in lower:
		return "attack"
	elif "death" in lower or "dying" in lower:
		return "death"
	elif "hit" in lower or "react" in lower:
		return "hit"

	# Keep original name if no match
	return anim_name


func _find_animation_components(node: Node) -> void:
	"""Recursively find AnimationPlayer and Skeleton3D."""
	if node is AnimationPlayer:
		_animation_player = node
		_animation_player.animation_finished.connect(_on_animation_finished)
	elif node is Skeleton3D:
		_skeleton = node

	for child in node.get_children():
		_find_animation_components(child)


func play_animation(anim_name: String, loop: bool = true) -> void:
	"""Play a named animation."""
	if not _animation_player:
		return

	# Try direct name first
	var resolved_name := _resolve_animation_name(anim_name)

	if _animation_player.has_animation(resolved_name):
		var anim := _animation_player.get_animation(resolved_name)
		if anim:
			anim.loop_mode = Animation.LOOP_LINEAR if loop else Animation.LOOP_NONE
		_animation_player.play(resolved_name)
	elif _animation_player.has_animation("shared/" + anim_name):
		# Try shared library
		var full_name := "shared/" + anim_name
		var anim := _animation_player.get_animation(full_name)
		if anim:
			anim.loop_mode = Animation.LOOP_LINEAR if loop else Animation.LOOP_NONE
		_animation_player.play(full_name)


func _resolve_animation_name(anim_name: String) -> String:
	"""Resolve animation name with fallbacks."""
	if _animation_player.has_animation(anim_name):
		return anim_name

	# Try common fallback names
	var fallbacks := {
		"idle": ["Idle", "idle", "breathing_idle", "Armature|mixamo.com|Layer0"],
		"walk": ["Walking", "walk", "Walk", "walking"],
		"run": ["Running", "run", "Run", "running"],
		"attack": ["Attack", "attack", "Slash", "slash", "Punch", "punch"],
		"death": ["Death", "death", "Dying", "dying"],
		"hit": ["Hit_Reaction", "hit", "Hit", "react"],
	}

	if anim_name in fallbacks:
		for fallback in fallbacks[anim_name]:
			if _animation_player.has_animation(fallback):
				return fallback

	return anim_name


func set_state(new_state: State) -> void:
	"""Change unit state and play appropriate animation."""
	if current_state == new_state:
		return

	current_state = new_state

	match current_state:
		State.IDLE:
			play_animation("idle", true)
		State.WALKING:
			play_animation("walk", true)
		State.ATTACKING:
			play_animation("attack", false)
		State.DYING:
			play_animation("death", false)


func face_direction(direction: Vector2) -> void:
	"""Rotate to face a direction (in 2D hex coordinates)."""
	if direction.length_squared() < 0.001:
		return
	target_rotation = atan2(direction.x, direction.y)


func face_position(target_pos: Vector3) -> void:
	"""Rotate to face a 3D position."""
	var dir := target_pos - global_position
	if dir.length_squared() > 0.001:
		target_rotation = atan2(dir.x, dir.z)


func set_owner_color(color: Color) -> void:
	"""Apply owner color tint to the model."""
	if not _model:
		return

	# Find all mesh instances and apply color
	_apply_color_recursive(_model, color)


func _apply_color_recursive(node: Node, color: Color) -> void:
	if node is MeshInstance3D:
		var mesh_instance := node as MeshInstance3D
		# Create material override with color tint
		for i in range(mesh_instance.get_surface_override_material_count()):
			var mat := mesh_instance.get_surface_override_material(i)
			if mat is StandardMaterial3D:
				mat = mat.duplicate()
				mat.albedo_color = mat.albedo_color * color
				mesh_instance.set_surface_override_material(i, mat)

	for child in node.get_children():
		_apply_color_recursive(child, color)


func _on_animation_finished(anim_name: String) -> void:
	animation_finished.emit(anim_name)

	# Return to idle after one-shot animations
	if current_state == State.ATTACKING:
		set_state(State.IDLE)


func get_animation_list() -> PackedStringArray:
	"""Get list of available animations for this unit."""
	if not _animation_player:
		return PackedStringArray()
	return _animation_player.get_animation_list()


func has_skeleton() -> bool:
	"""Check if this unit has a skeleton for animation."""
	return _skeleton != null


func _find_first_mesh(node: Node) -> Dictionary:
	"""Find the first MeshInstance3D with a valid mesh."""
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			return {"mesh": mi.mesh, "node": mi}
	for child in node.get_children():
		var result := _find_first_mesh(child)
		if result.has("mesh") and result.mesh:
			return result
	return {"mesh": null, "node": null}


func _create_static_from_mesh(mesh: Mesh, aabb: AABB) -> void:
	"""Create a static MeshInstance3D from the mesh, bypassing skinning issues."""
	var static_mi := MeshInstance3D.new()
	static_mi.name = "StaticModel"

	# Try to use the mesh directly first
	static_mi.mesh = mesh

	# Apply unshaded material for visibility in Compatibility mode
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.3, 0.7, 0.3, 1.0)  # Green
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	for i in range(mesh.get_surface_count()):
		static_mi.set_surface_override_material(i, mat)

	# Position at model origin (Unit3D position handles world placement)
	static_mi.position = Vector3(0, aabb.size.y * 0.5, 0)  # Center vertically

	add_child(static_mi)
	_model = static_mi
	print("[Unit3D] Created static model, surfaces=%d" % mesh.get_surface_count())


func _get_model_aabb(node: Node) -> AABB:
	"""Get combined AABB of all meshes in the model."""
	var combined := AABB()
	var first := true
	_collect_aabb_recursive(node, combined, first)
	return combined


func _collect_aabb_recursive(node: Node, aabb: AABB, first: bool) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			var mesh_aabb := mi.mesh.get_aabb()
			if first:
				aabb.position = mesh_aabb.position
				aabb.size = mesh_aabb.size
			else:
				aabb = aabb.merge(mesh_aabb)
	for child in node.get_children():
		_collect_aabb_recursive(child, aabb, first)


func _print_node_tree(node: Node, depth: int) -> void:
	"""Print node tree structure for debugging."""
	var indent := "  ".repeat(depth)
	var info := "%s%s (%s)" % [indent, node.name, node.get_class()]
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		info += " mesh=%s" % (mi.mesh != null)
		if mi.mesh:
			info += " surfaces=%d aabb=%s" % [mi.mesh.get_surface_count(), mi.mesh.get_aabb().size]
	print(info)
	for child in node.get_children():
		_print_node_tree(child, depth + 1)


func _force_unshaded_materials(node: Node) -> void:
	"""Force all meshes to use bright unshaded materials for debugging."""
	if node is Skeleton3D:
		var skel := node as Skeleton3D
		skel.reset_bone_poses()

	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			# Check if this is a skinned mesh (has skeleton parent)
			var is_skinned := mi.get_parent() is Skeleton3D
			print("[Unit3D] MeshInstance3D %s: skinned=%s" % [mi.name, is_skinned])

			if is_skinned:
				# Try to create a non-skinned duplicate for Compatibility mode
				_create_static_mesh_copy(mi)
			else:
				var mat := StandardMaterial3D.new()
				mat.albedo_color = Color(0.2, 0.8, 0.2, 1.0)
				mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				for i in range(mi.mesh.get_surface_count()):
					mi.set_surface_override_material(i, mat)

	for child in node.get_children():
		_force_unshaded_materials(child)


func _create_static_mesh_copy(skinned_mi: MeshInstance3D) -> void:
	"""Create a non-skinned copy of a skinned mesh for Compatibility renderer."""
	if not skinned_mi.mesh:
		return

	# Hide the original skinned mesh
	skinned_mi.visible = false

	# Create new static mesh instance as sibling (outside skeleton)
	var static_mi := MeshInstance3D.new()
	static_mi.name = "StaticMesh"
	static_mi.mesh = skinned_mi.mesh

	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.2, 0.8, 0.2, 1.0)  # Bright green
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	for i in range(static_mi.mesh.get_surface_count()):
		static_mi.set_surface_override_material(i, mat)

	# Add to the root model node (grandparent of skinned mesh)
	var root := skinned_mi.get_parent().get_parent().get_parent()  # Mesh -> Skeleton -> Armature -> Root
	if root:
		root.add_child(static_mi)
		static_mi.position = Vector3(0, 0, 0)
		print("[Unit3D] Created static mesh copy at root")
