extends Node3D

## FabLevelLoader - Converts Blender-exported GLB markers into Godot gameplay nodes.
##
## Marker Conventions:
## - SPAWN_PLAYER: Player spawn point (exactly 1 required)
## - COLLIDER_*: Invisible collision meshes -> StaticBody3D
## - TRIGGER_*: Trigger volumes -> Area3D with signals
## - INTERACT_*: Interactable markers -> metadata flag
## - NAV_*: Navigation meshes -> NavigationRegion3D
## - NPC_SPAWN_*: NPC spawn points -> spawns NPC of type
## - ITEM_SPAWN_*: Item spawn points -> spawns interactable
## - AUDIO_ZONE_*: Ambient audio areas -> Area3D + AudioPlayer
## - WAYPOINT_*: Patrol path points -> Path3D nodes
##
## Gameplay Integration:
## - Loads gameplay.json from assets folder
## - Configures entities based on gameplay definitions
## - Wires triggers to FabTriggerSystem
## - Sets up interaction handling

@export var level_path: String = "res://assets/level.glb"
@export var use_cogito: bool = false  # Toggle Cogito mode for full gameplay
@export var use_gameplay_config: bool = true  # Load gameplay.json for entity configuration
@export var player_scene: PackedScene = preload("res://scenes/Player.tscn")
@export var cogito_player_scene: PackedScene  # Set to CogitoPlayer.tscn when available
@export var show_collider_meshes: bool = false
@export var show_trigger_meshes: bool = false
@export var show_nav_meshes: bool = false
@export var load_water_volumes: bool = true
@export var water_volumes_path: String = "res://assets/water_volumes.json"

# Gameplay system references (untyped - systems may not be present)
var gameplay_loader: Node
var trigger_system: Node
var objective_tracker: Node
var interaction_handler: Node


func _ready() -> void:
	# Find gameplay system references
	_find_gameplay_systems()

	var resource := load(level_path)
	if resource == null:
		push_warning("FabLevelLoader: no level at %s (this is OK for testing)" % level_path)
		return
	if not (resource is PackedScene):
		push_warning("FabLevelLoader: level is not a PackedScene: %s" % level_path)
		return

	var level_instance := (resource as PackedScene).instantiate()
	add_child(level_instance)

	_apply_fab_conventions(level_instance)


func _find_gameplay_systems() -> void:
	if has_node("/root/FabGameplayLoader"):
		gameplay_loader = get_node("/root/FabGameplayLoader")
	if has_node("/root/FabTriggerSystem"):
		trigger_system = get_node("/root/FabTriggerSystem")
	if has_node("/root/FabObjectiveTracker"):
		objective_tracker = get_node("/root/FabObjectiveTracker")
	if has_node("/root/FabInteractionHandler"):
		interaction_handler = get_node("/root/FabInteractionHandler")


func _apply_fab_conventions(root: Node) -> void:
	var spawn := _find_first_spawn(root)

	# Choose player based on mode
	if use_cogito and cogito_player_scene:
		_spawn_cogito_player(spawn)
		_setup_cogito_systems(root)
	else:
		_spawn_player(spawn)

	# Core conventions (both modes)
	var collider_meshes := _find_marker_meshes(root, ["COLLIDER_", "OL_COLLIDER_"])
	for mesh in collider_meshes:
		_convert_mesh_to_static_collider(mesh)

	var trigger_meshes := _find_marker_meshes(root, ["TRIGGER_", "OL_TRIGGER_"])
	for mesh in trigger_meshes:
		_convert_mesh_to_trigger(mesh)

	var interact_nodes := _find_marker_nodes(root, ["INTERACT_", "OL_INTERACT_"])
	for node in interact_nodes:
		node.set_meta("fab_interact", true)
		var interact_id := _extract_id_from_marker(node.name, ["INTERACT_", "OL_INTERACT_"])
		node.set_meta("fab_interact_name", node.name)
		node.set_meta("fab_interact_id", interact_id)

	# Navigation (for NPC pathfinding)
	var nav_meshes := _find_marker_meshes(root, ["NAV_", "OL_NAV_"])
	for mesh in nav_meshes:
		_convert_mesh_to_navigation(mesh)

	# Tier-0 water: load collision volumes for "in water" detection.
	_load_water_volumes()

	# Cogito-only features
	if use_cogito:
		_spawn_npcs(root)
		_spawn_items(root)
		_setup_audio_zones(root)
		_setup_patrol_paths(root)


func _spawn_player(spawn_node: Node3D) -> void:
	var player := player_scene.instantiate()
	add_child(player)

	var t := Transform3D.IDENTITY
	if spawn_node != null:
		t = spawn_node.global_transform
	player.global_transform = t


func _spawn_cogito_player(spawn_node: Node3D) -> void:
	if not cogito_player_scene:
		push_warning("FabLevelLoader: cogito_player_scene not set, falling back to basic player")
		_spawn_player(spawn_node)
		return

	var player := cogito_player_scene.instantiate()
	add_child(player)

	var t := Transform3D.IDENTITY
	if spawn_node != null:
		t = spawn_node.global_transform
	player.global_transform = t

	# Add player to group for trigger detection
	player.add_to_group("player")


func _setup_cogito_systems(_root: Node) -> void:
	# Initialize Cogito singletons if needed
	# This would connect to CogitoSceneManager, etc.
	pass


func _find_first_spawn(root: Node) -> Node3D:
	var candidates := _find_marker_nodes(root, ["SPAWN_PLAYER", "OL_SPAWN_PLAYER"])
	if candidates.is_empty():
		return null
	var node := candidates[0]
	if node is Node3D:
		return node as Node3D
	return null


func _find_marker_nodes(root: Node, tokens: Array[String]) -> Array[Node]:
	var found: Array[Node] = []
	_walk(root, found, func(n: Node) -> bool:
		var upper := n.name.to_upper()
		for token in tokens:
			var t := token.to_upper()
			if upper == t or upper.begins_with(t + "_") or upper.begins_with(t):
				return true
		return false
	)
	return found


func _find_marker_meshes(root: Node, prefixes: Array[String]) -> Array[MeshInstance3D]:
	var found: Array[MeshInstance3D] = []
	_walk(root, found, func(n: Node) -> bool:
		if not (n is MeshInstance3D):
			return false
		var upper := n.name.to_upper()
		for prefix in prefixes:
			if upper.begins_with(prefix.to_upper()):
				return true
		return false
	)
	return found


func _walk(root: Node, out: Array, predicate: Callable) -> void:
	if predicate.call(root):
		out.append(root)
	for child in root.get_children():
		_walk(child, out, predicate)


func _to_float(value) -> float:
	var t := typeof(value)
	if t == TYPE_INT or t == TYPE_FLOAT:
		return float(value)
	return 0.0


func _blender_vec_to_godot(vec: Vector3) -> Vector3:
	# Blender is Z-up; Godot is Y-up.
	# This matches the typical Blender->glTF axis conversion used by Godot imports.
	return Vector3(vec.x, vec.z, -vec.y)


func _bounds_to_godot_aabb(bounds: Array) -> AABB:
	if bounds.size() != 6:
		return AABB()

	var min_x := _to_float(bounds[0])
	var min_y := _to_float(bounds[1])
	var min_z := _to_float(bounds[2])
	var max_x := _to_float(bounds[3])
	var max_y := _to_float(bounds[4])
	var max_z := _to_float(bounds[5])

	var corners := [
		Vector3(min_x, min_y, min_z),
		Vector3(min_x, min_y, max_z),
		Vector3(min_x, max_y, min_z),
		Vector3(min_x, max_y, max_z),
		Vector3(max_x, min_y, min_z),
		Vector3(max_x, min_y, max_z),
		Vector3(max_x, max_y, min_z),
		Vector3(max_x, max_y, max_z),
	]

	var min_v := Vector3(INF, INF, INF)
	var max_v := Vector3(-INF, -INF, -INF)

	for corner in corners:
		var v := _blender_vec_to_godot(corner)
		min_v = Vector3(min(min_v.x, v.x), min(min_v.y, v.y), min(min_v.z, v.z))
		max_v = Vector3(max(max_v.x, v.x), max(max_v.y, v.y), max(max_v.z, v.z))

	return AABB(min_v, max_v - min_v)


func _read_text_file(path: String) -> String:
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return ""
	return file.get_as_text()


func _load_water_volumes() -> void:
	if not load_water_volumes:
		return

	var candidate_paths: Array[String] = []
	if not water_volumes_path.is_empty():
		candidate_paths.append(water_volumes_path)

	var level_dir := level_path.get_base_dir()
	if not level_dir.is_empty():
		candidate_paths.append(level_dir + "/water_volumes.json")

	var json_text := ""
	var selected_path := ""

	for candidate in candidate_paths:
		if candidate.is_empty():
			continue
		if FileAccess.file_exists(candidate):
			selected_path = candidate
			json_text = _read_text_file(candidate)
			if not json_text.is_empty():
				break
		else:
			# Some export targets can be picky about file_exists; try open anyway.
			json_text = _read_text_file(candidate)
			if not json_text.is_empty():
				selected_path = candidate
				break

	if json_text.is_empty():
		return

	var parsed = JSON.parse_string(json_text)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_warning("FabLevelLoader: invalid water volumes JSON: %s" % selected_path)
		return

	var bodies = parsed.get("bodies", [])
	if typeof(bodies) != TYPE_ARRAY:
		return

	var water_root_node := get_node_or_null("WaterVolumes")
	var water_root: Node3D
	if water_root_node != null and water_root_node is Node3D:
		water_root = water_root_node as Node3D
	else:
		water_root = Node3D.new()
		water_root.name = "WaterVolumes"
		add_child(water_root)

	var loaded_count := 0
	for body in bodies:
		if typeof(body) != TYPE_DICTIONARY:
			continue
		var volume_type := str(body.get("volume_type", ""))
		if volume_type != "box":
			continue

		var bounds = body.get("bounds_m", [])
		if typeof(bounds) != TYPE_ARRAY:
			continue

		var aabb := _bounds_to_godot_aabb(bounds)
		if aabb.size.x <= 0.0 or aabb.size.y <= 0.0 or aabb.size.z <= 0.0:
			continue

		var water_id := str(body.get("id", "")).strip_edges()
		var node_name := "WATER_VOLUME"
		if not water_id.is_empty():
			node_name = "WATER_VOLUME_%s" % water_id
		node_name = node_name.replace("/", "_").replace(" ", "_")

		var area := Area3D.new()
		area.name = node_name
		area.add_to_group("water")
		area.add_to_group("water_volume")
		if not water_id.is_empty():
			area.set_meta("fab_water_id", water_id)

		var collision := CollisionShape3D.new()
		var shape := BoxShape3D.new()
		shape.size = aabb.size
		collision.shape = shape
		area.add_child(collision)

		water_root.add_child(area)
		area.global_position = aabb.position + (aabb.size / 2.0)
		area.collision_mask = 0xFFFFFFFF

		loaded_count += 1

	if loaded_count > 0:
		print(
			"FabLevelLoader: loaded %d water volume(s) from %s" % [loaded_count, selected_path]
		)


func _extract_id_from_marker(marker_name: String, prefixes: Array) -> String:
	## Extract ID from marker name by removing known prefixes
	## e.g., "TRIGGER_zone_01" -> "zone_01", "INTERACT_door" -> "door"
	var upper := marker_name.to_upper()
	for prefix in prefixes:
		var p: String = prefix.to_upper()
		if upper.begins_with(p):
			return marker_name.substr(p.length())
	return marker_name


func _convert_mesh_to_static_collider(mesh_instance: MeshInstance3D) -> void:
	if mesh_instance.mesh == null:
		return

	var shape := mesh_instance.mesh.create_trimesh_shape()
	if shape == null:
		return

	var body := StaticBody3D.new()
	body.name = "StaticCollider_%s" % mesh_instance.name
	body.global_transform = mesh_instance.global_transform

	var collision := CollisionShape3D.new()
	collision.shape = shape
	body.add_child(collision)

	mesh_instance.get_parent().add_child(body)
	mesh_instance.visible = show_collider_meshes


func _convert_mesh_to_trigger(mesh_instance: MeshInstance3D) -> void:
	if mesh_instance.mesh == null:
		return

	var shape := mesh_instance.mesh.create_trimesh_shape()
	if shape == null:
		return

	var area := Area3D.new()
	area.name = "Trigger_%s" % mesh_instance.name
	area.global_transform = mesh_instance.global_transform

	var collision := CollisionShape3D.new()
	collision.shape = shape
	area.add_child(collision)

	# Extract trigger ID from marker name
	var trigger_id := _extract_id_from_marker(mesh_instance.name, ["TRIGGER_", "OL_TRIGGER_"])
	area.set_meta("fab_trigger_id", trigger_id)

	var trigger_script := load("res://scripts/FabTriggerArea.gd")
	if trigger_script != null:
		area.set_script(trigger_script)
		area.set("trigger_name", mesh_instance.name)

		# Connect to trigger system if available
		if trigger_system:
			area.body_entered.connect(func(body): trigger_system.on_trigger_enter(trigger_id, body))
			area.body_exited.connect(func(body): trigger_system.on_trigger_exit(trigger_id, body))

	mesh_instance.get_parent().add_child(area)
	mesh_instance.visible = show_trigger_meshes


func _convert_mesh_to_navigation(mesh_instance: MeshInstance3D) -> void:
	if mesh_instance.mesh == null:
		return

	var nav_region := NavigationRegion3D.new()
	nav_region.name = "NavRegion_%s" % mesh_instance.name
	nav_region.global_transform = mesh_instance.global_transform

	# Create navigation mesh from geometry
	var nav_mesh := NavigationMesh.new()
	nav_mesh.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_MESH_INSTANCES

	# Bake the navigation mesh from the source mesh
	# Note: This requires the mesh to be properly set up
	nav_region.navigation_mesh = nav_mesh

	mesh_instance.get_parent().add_child(nav_region)
	mesh_instance.visible = show_nav_meshes

	# Trigger rebake after adding to scene tree
	nav_region.bake_navigation_mesh()


func _spawn_npcs(root: Node) -> void:
	var npc_spawns := _find_marker_nodes(root, ["NPC_SPAWN_", "OL_NPC_SPAWN_"])
	if npc_spawns.is_empty():
		return

	# Use FabNPCSpawner if available
	var spawner_script := load("res://scripts/FabNPCSpawner.gd")
	if spawner_script != null and spawner_script.has_method("spawn_at_markers"):
		spawner_script.spawn_at_markers(root)
	else:
		# Fallback: just mark them for later use
		for spawn in npc_spawns:
			spawn.set_meta("fab_npc_spawn", true)
			var npc_type := _extract_type_from_name(spawn.name, "NPC_SPAWN_")
			spawn.set_meta("fab_npc_type", npc_type)
			print("NPC spawn marker: %s (type: %s)" % [spawn.name, npc_type])


func _spawn_items(root: Node) -> void:
	var item_spawns := _find_marker_nodes(root, ["ITEM_SPAWN_", "OL_ITEM_SPAWN_"])
	if item_spawns.is_empty():
		return

	# Use FabItemSpawner if available
	var spawner_script := load("res://scripts/FabItemSpawner.gd")
	if spawner_script != null and spawner_script.has_method("spawn_at_markers"):
		spawner_script.spawn_at_markers(root)
	else:
		# Fallback: just mark them
		for spawn in item_spawns:
			spawn.set_meta("fab_item_spawn", true)
			var item_id := _extract_type_from_name(spawn.name, "ITEM_SPAWN_")
			spawn.set_meta("fab_item_id", item_id)
			print("Item spawn marker: %s (id: %s)" % [spawn.name, item_id])


func _setup_audio_zones(root: Node) -> void:
	var audio_zones := _find_marker_meshes(root, ["AUDIO_ZONE_", "OL_AUDIO_ZONE_"])
	for zone_mesh in audio_zones:
		_convert_mesh_to_audio_zone(zone_mesh)


func _convert_mesh_to_audio_zone(mesh_instance: MeshInstance3D) -> void:
	if mesh_instance.mesh == null:
		return

	var shape := mesh_instance.mesh.create_trimesh_shape()
	if shape == null:
		return

	var area := Area3D.new()
	area.name = "AudioZone_%s" % mesh_instance.name
	area.global_transform = mesh_instance.global_transform

	var collision := CollisionShape3D.new()
	collision.shape = shape
	area.add_child(collision)

	# Add AudioStreamPlayer3D for ambient sound
	var audio_player := AudioStreamPlayer3D.new()
	audio_player.name = "AmbientAudio"
	area.add_child(audio_player)

	# Set metadata for later configuration
	var zone_name := _extract_type_from_name(mesh_instance.name, "AUDIO_ZONE_")
	area.set_meta("fab_audio_zone", zone_name)

	mesh_instance.get_parent().add_child(area)
	mesh_instance.visible = false


func _setup_patrol_paths(root: Node) -> void:
	var waypoints := _find_marker_nodes(root, ["WAYPOINT_", "OL_WAYPOINT_"])
	if waypoints.is_empty():
		return

	# Sort waypoints by number suffix
	waypoints.sort_custom(func(a: Node, b: Node) -> bool:
		var num_a := _extract_waypoint_number(a.name)
		var num_b := _extract_waypoint_number(b.name)
		return num_a < num_b
	)

	# Create Path3D from waypoints
	var path := Path3D.new()
	path.name = "PatrolPath"

	var curve := Curve3D.new()
	for wp in waypoints:
		if wp is Node3D:
			curve.add_point((wp as Node3D).global_position)

	path.curve = curve
	add_child(path)

	print("Created patrol path with %d waypoints" % waypoints.size())


func _extract_type_from_name(name: String, prefix: String) -> String:
	var stripped := name.replace("OL_", "").replace(prefix, "")
	var parts := stripped.split("_")
	if parts.size() > 0:
		return parts[0].to_lower()
	return "default"


func _extract_waypoint_number(name: String) -> int:
	var stripped := name.replace("OL_", "").replace("WAYPOINT_", "")
	if stripped.is_valid_int():
		return stripped.to_int()
	return 999
