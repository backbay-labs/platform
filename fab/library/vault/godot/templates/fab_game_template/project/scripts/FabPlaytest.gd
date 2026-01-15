extends Node
class_name FabPlaytest
## FabPlaytest - Automated gameplay testing with GameVLA vision-to-action model
##
## This script captures viewport frames, sends them to a GameVLA inference server,
## receives predicted gamepad actions, and applies them to the player controller.
## Metrics are collected and output as JSON for the playability gate.
## Episode traces are written for VLA training data collection.
##
## Protocol: TCP with length-prefixed JSON messages
##   Request:  [4-byte length][JSON header][PNG frame data]
##   Response: [4-byte length][JSON action]
##
## Usage:
##   Attach this script to a root node in your playtest scene.
##   Run Godot with: --playtest-output=/path/to/results.json
##                   --episode-dir=/path/to/episodes/
##
## Prerequisites:
##   - GameVLA server running (Python inference server)
##   - Player node with apply_vla_action() method or CharacterBody3D

signal vla_connected
signal vla_disconnected
signal vla_action_received(action: Dictionary)
signal episode_completed(metrics: Dictionary)

# Connection settings
@export_group("VLA Server")
@export var vla_host: String = "localhost"
@export var vla_port: int = 8765
@export var connection_timeout: float = 10.0
@export var request_timeout: float = 1.0
@export var auto_reconnect: bool = true
@export var reconnect_delay: float = 2.0

# Capture settings
@export_group("Frame Capture")
@export var capture_width: int = 224
@export var capture_height: int = 224
@export var frame_rate: float = 10.0
@export var capture_depth: bool = false
@export var depth_debug_cubes: bool = false  # Add test cubes at known depths for validation
@export var jpeg_quality: int = 85

# Playtest settings
@export_group("Playtest")
@export var player_path: NodePath = "Player"
@export var camera_path: NodePath = "Player/Head/Camera3D"
@export var duration_seconds: float = 120.0
@export var warmup_seconds: float = 3.0
@export var goal_description: String = "Explore the environment freely"

# Episode trace settings
@export_group("Episode Recording")
@export var record_episode: bool = true
@export var episode_dir: String = "user://episodes"
@export var save_frames: bool = true
@export var frame_save_rate: int = 1  # Save every Nth frame (1 = all frames for best training data)
@export var min_episode_frames: int = 50  # Minimum frames to capture before episode is valid

# Physics metrics settings
@export_group("Physics Metrics")
@export var physics_sample_interval: float = 0.5
@export var physics_explosion_velocity_mps: float = 25.0
@export var physics_explosion_cooldown_s: float = 1.0

# Water metrics settings
@export_group("Water Metrics")
@export var water_group_names: PackedStringArray = PackedStringArray(["water", "water_volume", "water_body"])
@export var water_name_prefixes: PackedStringArray = PackedStringArray(
	["WATER_VOLUME_", "WATER_SURFACE_", "WATER_", "Water_", "water_"]
)

# Node references
var _player: Node3D
var _camera: Camera3D
var _viewport: SubViewport
var _depth_viewport: SubViewport

# Connection state
var _tcp: StreamPeerTCP
var _connected: bool = false
var _connecting: bool = false
var _last_reconnect_attempt: float = 0.0

# Runtime state
var _running: bool = false
var _paused: bool = false
var _frame_timer: float = 0.0
var _total_time: float = 0.0
var _pending_request: bool = false
var _request_start_time: float = 0.0

# Metrics
var _frames_processed: int = 0
var _frames_sent: int = 0
var _actions_received: int = 0
var _stuck_frames: int = 0
var _interaction_attempts: int = 0
var _jump_attempts: int = 0
var _movement_distance: float = 0.0
var _last_position: Vector3
var _positions_visited: Dictionary = {}  # Grid cell -> visit count
var _events: Array[Dictionary] = []
var _physics_sample_timer: float = 0.0
var _physics_samples: int = 0
var _physics_active_body_count_sum: int = 0
var _physics_active_body_count_max: int = 0
var _physics_contact_count_sum: int = 0
var _physics_contact_count_max: int = 0
var _physics_max_penetration_m: float = 0.0
var _physics_max_linear_velocity_mps: float = 0.0
var _physics_max_angular_velocity_rps: float = 0.0
var _physics_impulse_sum: float = 0.0
var _physics_sleep_ratio_sum: float = 0.0
var _physics_explosion_count: int = 0
var _last_physics_explosion_time: float = -999.0
var _water_areas: Array[Area3D] = []
var _water_area_ids: Dictionary = {}
var _water_body_contacts: Dictionary = {}
var _player_water_contact_count: int = 0
var _player_in_water: bool = false
var _player_in_water_any: bool = false
var _submerged_body_count: int = 0
var _max_submerged_body_count: int = 0
var _water_enter_count: int = 0
var _water_exit_count: int = 0
var _buoyancy_unstable_count: int = 0

# Episode recording
var _episode_id: String = ""
var _episode_start_time: float = 0.0
var _actions_file: FileAccess
var _states_file: FileAccess
var _events_file: FileAccess
var _poses_file: FileAccess
var _frame_index: int = 0

# Output paths
var _output_path: String = ""
var _run_seed: int = 0

# Action chunk buffer (for temporal smoothing)
var _action_chunk: Array[Dictionary] = []
var _chunk_index: int = 0

# Receive buffer for TCP
var _receive_buffer: PackedByteArray = PackedByteArray()


func _ready() -> void:
	_parse_cmdline_args()
	_setup_nodes()
	_setup_capture_viewport()
	call_deferred("_discover_water_areas")

	if record_episode:
		_init_episode_recording()

	if _offline_mode:
		# In offline mode, start playtest immediately with scripted agent
		_running = true
		print("[FabPlaytest] Started in offline mode (scripted agent)")
	else:
		# Start connection in background
		_start_connection()
		print("[FabPlaytest] Initialized - VLA server: %s:%d" % [vla_host, vla_port])

	if _output_path.is_empty():
		_output_path = "user://playtest_results.json"

	print("[FabPlaytest] Goal: %s" % goal_description)
	print("[FabPlaytest] Duration: %.1fs (warmup: %.1fs)" % [duration_seconds, warmup_seconds])


func _parse_cmdline_args() -> void:
	# In Godot 4, user args (after --) are separate from engine args
	var args := OS.get_cmdline_args()
	args.append_array(OS.get_cmdline_user_args())
	for arg in args:
		if arg.begins_with("--playtest-output="):
			_output_path = arg.split("=", true, 1)[1]
		elif arg.begins_with("--vla-host="):
			vla_host = arg.split("=", true, 1)[1]
		elif arg.begins_with("--vla-port="):
			vla_port = int(arg.split("=", true, 1)[1])
		elif arg.begins_with("--duration="):
			duration_seconds = float(arg.split("=", true, 1)[1])
		elif arg.begins_with("--episode-dir="):
			episode_dir = arg.split("=", true, 1)[1]
			record_episode = true
			_episode_dir_explicit = true  # Use dir directly, don't nest
		elif arg.begins_with("--goal="):
			goal_description = arg.split("=", true, 1)[1]
		elif arg.begins_with("--seed="):
			_run_seed = int(arg.split("=", true, 1)[1])
		elif arg.begins_with("--frame-rate="):
			frame_rate = float(arg.split("=", true, 1)[1])
		elif arg.begins_with("--frame-save-rate="):
			frame_save_rate = int(arg.split("=", true, 1)[1])
		elif arg.begins_with("--min-frames="):
			min_episode_frames = int(arg.split("=", true, 1)[1])
		elif arg.begins_with("--capture-size="):
			var size_str := arg.split("=", true, 1)[1]
			var parts := size_str.split("x")
			if parts.size() == 2:
				capture_width = int(parts[0])
				capture_height = int(parts[1])
		elif arg == "--no-record":
			record_episode = false
		elif arg == "--capture-depth":
			capture_depth = true
		elif arg == "--offline":
			# Offline mode: no VLA server, use fallback scripted actions
			auto_reconnect = false
			_offline_mode = true
			print("[FabPlaytest] Running in offline mode (scripted agent)")
		elif arg == "--quit-on-complete":
			_quit_on_complete = true


var _offline_mode: bool = false
var _quit_on_complete: bool = false
var _episode_dir_explicit: bool = false  # True if --episode-dir was passed


func _setup_nodes() -> void:
	_player = get_node_or_null(player_path)
	if _player == null:
		_player = _find_node_by_names(["Player", "PlayerController", "Character", "FPSController"])

	if _player:
		_last_position = _player.global_position
		print("[FabPlaytest] Found player: %s at %s" % [_player.name, _last_position])
	else:
		push_error("[FabPlaytest] No player node found!")

	_camera = get_node_or_null(camera_path) as Camera3D
	if _camera == null and _player:
		_camera = _find_camera_in_tree(_player)

	if _camera:
		print("[FabPlaytest] Found camera: %s" % _camera.name)
	else:
		# Fall back to current camera
		_camera = get_viewport().get_camera_3d()
		if _camera:
			print("[FabPlaytest] Using viewport camera: %s" % _camera.name)
		else:
			push_error("[FabPlaytest] No camera found!")


func _discover_water_areas() -> void:
	_water_areas.clear()
	_water_area_ids.clear()
	_water_body_contacts.clear()
	_player_water_contact_count = 0
	_player_in_water = false
	_player_in_water_any = false
	_submerged_body_count = 0
	_max_submerged_body_count = 0

	var candidates: Array = []
	for group_name in water_group_names:
		candidates.append_array(get_tree().get_nodes_in_group(group_name))

	var all_areas: Array = get_tree().root.find_children("*", "Area3D", true, false)
	for area in all_areas:
		if area in candidates:
			continue
		if _is_water_area(area):
			candidates.append(area)

	for area in candidates:
		if not (area is Area3D):
			continue
		var water_area: Area3D = area
		var instance_id := water_area.get_instance_id()
		if _water_area_ids.has(instance_id):
			continue

		_water_areas.append(water_area)
		_water_area_ids[instance_id] = _resolve_water_id(water_area)
		water_area.monitoring = true
		water_area.monitorable = true

		var enter_cb := Callable(self, "_on_water_body_entered").bind(water_area)
		var exit_cb := Callable(self, "_on_water_body_exited").bind(water_area)
		if not water_area.body_entered.is_connected(enter_cb):
			water_area.body_entered.connect(enter_cb)
		if not water_area.body_exited.is_connected(exit_cb):
			water_area.body_exited.connect(exit_cb)

	if _water_areas.size() > 0:
		print("[FabPlaytest] Water volumes detected: %d" % _water_areas.size())


func _is_water_area(node: Node) -> bool:
	if not (node is Area3D):
		return false

	var name_lower := node.name.to_lower()
	for prefix in water_name_prefixes:
		var prefix_lower := String(prefix).to_lower()
		if not prefix_lower.is_empty() and name_lower.begins_with(prefix_lower):
			return true

	if "water" in name_lower or "river" in name_lower or "stream" in name_lower or "lake" in name_lower:
		return true

	return false


func _resolve_water_id(area: Area3D) -> String:
	if area.has_meta("fab_water_id"):
		var meta_value := str(area.get_meta("fab_water_id")).strip_edges()
		if not meta_value.is_empty():
			return meta_value.to_lower()

	if area.has_meta("water_id"):
		var meta_alt := str(area.get_meta("water_id")).strip_edges()
		if not meta_alt.is_empty():
			return meta_alt.to_lower()

	return _derive_water_id(area.name)


func _derive_water_id(name: String) -> String:
	var prefixes: Array = Array(water_name_prefixes.duplicate())
	prefixes.sort_custom(func(a, b): return String(a).length() > String(b).length())
	var name_lower := name.to_lower()
	for prefix in prefixes:
		var prefix_str := String(prefix)
		if prefix_str.is_empty():
			continue
		var prefix_lower := prefix_str.to_lower()
		if name_lower.begins_with(prefix_lower):
			var trimmed := name.substr(prefix_lower.length())
			while trimmed.begins_with("_"):
				trimmed = trimmed.substr(1)
			return trimmed.to_lower() if not trimmed.is_empty() else "water"
	return name.to_lower()


func _on_water_body_entered(body: Node, area: Area3D) -> void:
	if body == null:
		return

	var body_id: int = body.get_instance_id()
	var count: int = int(_water_body_contacts.get(body_id, 0)) + 1
	_water_body_contacts[body_id] = count

	var water_id: String = str(_water_area_ids.get(area.get_instance_id(), area.name))
	if body == _player:
		_player_water_contact_count = count
		if count == 1:
			_player_in_water = true
			_player_in_water_any = true
			_water_enter_count += 1
			_write_event(
				"water_enter",
				"Player entered water",
				_player.global_position,
				{"water_id": water_id, "body_id": "player"}
			)
	else:
		if count == 1:
			_submerged_body_count += 1
			_max_submerged_body_count = max(_max_submerged_body_count, _submerged_body_count)
			_water_enter_count += 1
			var pos := (body as Node3D).global_position if body is Node3D else Vector3.ZERO
			_write_event(
				"water_enter",
				"%s entered water" % body.name,
				pos,
				{"water_id": water_id, "body_id": body.name}
			)


func _on_water_body_exited(body: Node, area: Area3D) -> void:
	if body == null:
		return

	var body_id: int = body.get_instance_id()
	var count: int = int(_water_body_contacts.get(body_id, 0)) - 1
	if count <= 0:
		_water_body_contacts.erase(body_id)
	else:
		_water_body_contacts[body_id] = count

	var water_id: String = str(_water_area_ids.get(area.get_instance_id(), area.name))
	if body == _player:
		_player_water_contact_count = max(count, 0)
		if count <= 0:
			_player_in_water = false
			_water_exit_count += 1
			_write_event(
				"water_exit",
				"Player exited water",
				_player.global_position,
				{"water_id": water_id, "body_id": "player"}
			)
	else:
		if count <= 0:
			_submerged_body_count = max(_submerged_body_count - 1, 0)
			_water_exit_count += 1
			var pos := (body as Node3D).global_position if body is Node3D else Vector3.ZERO
			_write_event(
				"water_exit",
				"%s exited water" % body.name,
				pos,
				{"water_id": water_id, "body_id": body.name}
			)


func _find_node_by_names(names: Array) -> Node3D:
	for node_name in names:
		var found := get_tree().root.find_child(node_name, true, false)
		if found and found is Node3D:
			return found as Node3D
	return null


func _find_camera_in_tree(root: Node) -> Camera3D:
	if root is Camera3D:
		return root as Camera3D
	for child in root.get_children():
		var cam := _find_camera_in_tree(child)
		if cam:
			return cam
	return null


func _setup_capture_viewport() -> void:
	# Main RGB capture viewport
	_viewport = SubViewport.new()
	_viewport.name = "VLACaptureViewport"
	_viewport.size = Vector2i(capture_width, capture_height)
	_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_viewport.transparent_bg = false
	_viewport.msaa_3d = Viewport.MSAA_DISABLED  # Faster
	_viewport.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	# Share the main scene's World3D so we render the same geometry
	_viewport.world_3d = get_viewport().world_3d
	add_child(_viewport)

	if _camera:
		var capture_cam := Camera3D.new()
		capture_cam.name = "CaptureCamera"
		capture_cam.fov = _camera.fov
		capture_cam.near = _camera.near
		capture_cam.far = _camera.far
		_viewport.add_child(capture_cam)
		capture_cam.current = true

	# Optional depth capture viewport
	if capture_depth:
		_setup_depth_viewport()

	print("[FabPlaytest] Capture viewport ready: %dx%d (depth=%s)" % [capture_width, capture_height, capture_depth])


func _setup_depth_viewport() -> void:
	# Depth capture using a separate SubViewport with its own World3D.
	# The viewport uses its own environment to render geometry with depth-as-color.
	#
	# This approach CLONES visible geometry to a separate world and renders it
	# with a depth output shader, avoiding issues with shared depth buffers.

	_depth_viewport = SubViewport.new()
	_depth_viewport.name = "VLADepthViewport"
	_depth_viewport.size = Vector2i(capture_width, capture_height)
	_depth_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_depth_viewport.transparent_bg = false
	_depth_viewport.msaa_3d = Viewport.MSAA_DISABLED

	# Create a NEW World3D for depth rendering with black background
	# Black (0,0,0) decodes to 0m depth, which we treat as "invalid/no data"
	var depth_world := World3D.new()
	var depth_env := Environment.new()
	depth_env.background_mode = Environment.BG_COLOR
	depth_env.background_color = Color(0, 0, 0, 1)  # Black = 0m = invalid depth
	depth_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	depth_env.ambient_light_color = Color(1, 1, 1, 1)  # Full ambient so unshaded works
	depth_world.environment = depth_env
	_depth_viewport.world_3d = depth_world
	add_child(_depth_viewport)

	# Setup camera for depth viewport
	var depth_cam := Camera3D.new()
	depth_cam.name = "DepthCamera"
	var cam_near := 0.05
	var cam_far := 4000.0
	var cam_fov := 75.0
	if _camera:
		depth_cam.fov = _camera.fov
		depth_cam.near = _camera.near
		depth_cam.far = _camera.far
		cam_near = _camera.near
		cam_far = _camera.far
		cam_fov = _camera.fov
	depth_cam.current = true
	_depth_viewport.add_child(depth_cam)

	# Create depth-output shader for geometry
	var depth_geo_shader := _create_depth_geometry_shader(cam_near, cam_far)

	# Store references for updating geometry each frame
	set_meta("depth_geo_shader", depth_geo_shader)
	set_meta("depth_cam_near", cam_near)
	set_meta("depth_cam_far", cam_far)

	# Create depth root immediately
	var depth_root := Node3D.new()
	depth_root.name = "DepthRoot"
	_depth_viewport.add_child(depth_root)

	# Optionally add test cubes at known depths for validation
	if depth_debug_cubes:
		print("[FabPlaytest] Adding debug test cubes for depth validation")

		# Test cube 0: AT the camera position (local 0,0,0) - depth ~0.15m
		var test_cube_zero := MeshInstance3D.new()
		test_cube_zero.name = "TestCubeAtCam"
		test_cube_zero.mesh = BoxMesh.new()
		test_cube_zero.mesh.size = Vector3(0.3, 0.3, 0.3)
		test_cube_zero.material_override = depth_geo_shader
		depth_cam.add_child(test_cube_zero)
		test_cube_zero.position = Vector3(0, 0, 0)

		# Cube 1: 2m in front (local z=-2) - depth ~1.75-2.25m
		var test_cube_near := MeshInstance3D.new()
		test_cube_near.name = "TestCubeNear"
		test_cube_near.mesh = BoxMesh.new()
		test_cube_near.mesh.size = Vector3(0.5, 0.5, 0.5)
		test_cube_near.material_override = depth_geo_shader
		depth_cam.add_child(test_cube_near)
		test_cube_near.position = Vector3(-0.5, 0, -2)

		# Cube 2: 5m in front (local z=-5) - depth ~4.75-5.25m
		var test_cube_mid := MeshInstance3D.new()
		test_cube_mid.name = "TestCubeMid"
		test_cube_mid.mesh = BoxMesh.new()
		test_cube_mid.mesh.size = Vector3(0.5, 0.5, 0.5)
		test_cube_mid.material_override = depth_geo_shader
		depth_cam.add_child(test_cube_mid)
		test_cube_mid.position = Vector3(0, 0, -5)

		# Cube 3: 8m in front (local z=-8) - depth ~7.75-8.25m
		var test_cube_far := MeshInstance3D.new()
		test_cube_far.name = "TestCubeFar"
		test_cube_far.mesh = BoxMesh.new()
		test_cube_far.mesh.size = Vector3(0.5, 0.5, 0.5)
		test_cube_far.material_override = depth_geo_shader
		depth_cam.add_child(test_cube_far)
		test_cube_far.position = Vector3(0.5, 0, -8)

	print("[FabPlaytest] Depth shader params: near=%s, far=%s" % [cam_near, cam_far])
	print("[FabPlaytest] Depth capture viewport ready (geometry-based depth output)")


func _create_depth_geometry_shader(near_clip: float, far_clip: float) -> ShaderMaterial:
	# Create a shader that outputs metric depth as RGB.
	# The depth is encoded using MODELVIEW_MATRIX which gives view-space depth.
	#
	# Output format (before sRGB gamma applied by Godot):
	# - R: Grayscale depth visualization (0-10m range mapped to 0-1)
	# - G: High byte of 16-bit depth (0-100m range with 1.5mm precision)
	# - B: Low byte of 16-bit depth
	#
	# IMPORTANT: Godot applies sRGB gamma to the output, so when reading the PNG:
	# - Apply sRGB-to-linear conversion to get the original linear values
	# - For R: linear_value * 10.0 = depth in meters
	# - For G+B: ((linear_G * 255 * 256) + (linear_B * 255)) / 65535 * 100 = depth in meters

	var shader := Shader.new()
	shader.code = """
shader_type spatial;
render_mode unshaded;

uniform float near_clip = 0.05;
uniform float far_clip = 4000.0;

varying float view_depth;

void vertex() {
	// Transform vertex to view space using MODELVIEW_MATRIX
	// For camera-parented objects, this gives the local position relative to camera
	vec4 view_pos = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	view_depth = -view_pos.z;  // View Z is negative forward, negate for positive depth
}

void fragment() {
	float depth = view_depth;

	// R channel: Grayscale depth visualization (0-10m range)
	float r = clamp(depth / 10.0, 0.0, 1.0);

	// G+B channels: 16-bit depth encoding (0-100m range)
	float depth_m = clamp(depth, 0.0, 100.0);
	float depth_uint16 = depth_m / 100.0 * 65535.0;
	float g = floor(depth_uint16 / 256.0) / 255.0;  // High byte
	float b = mod(depth_uint16, 256.0) / 255.0;     // Low byte

	ALBEDO = vec3(r, g, b);
}
"""

	var material := ShaderMaterial.new()
	material.shader = shader
	material.set_shader_parameter("near_clip", near_clip)
	material.set_shader_parameter("far_clip", far_clip)
	print("[FabPlaytest] Created depth geometry shader: near=%s, far=%s" % [near_clip, far_clip])
	return material


var _depth_geometry_initialized: bool = false
var _depth_mesh_map: Dictionary = {}  # Original mesh node path -> depth mesh clone

func _sync_depth_world() -> void:
	# Sync visible geometry from main scene to depth viewport's world
	# Called each frame before depth capture

	if not _depth_viewport or not _depth_viewport.world_3d:
		return

	var depth_cam := _depth_viewport.get_node_or_null("DepthCamera") as Camera3D
	if not depth_cam or not _camera:
		return

	# Initialize geometry once - clone scene meshes and add test cubes
	if not _depth_geometry_initialized:
		depth_cam.global_transform = _camera.global_transform
		print("[FabPlaytest] === DEPTH INIT ===")
		print("[FabPlaytest] Camera pos: %s, forward: %s" % [
			_camera.global_position,
			(-_camera.global_transform.basis.z)
		])

		# Clone scene meshes for depth rendering
		var depth_root := _depth_viewport.get_node_or_null("DepthRoot")
		if depth_root:
			var depth_shader: ShaderMaterial = get_meta("depth_geo_shader", null)
			if depth_shader:
				var main_scene := get_tree().root
				_clone_meshes_recursive(main_scene, depth_root, depth_shader)
				print("[FabPlaytest] Cloned %d meshes for depth rendering" % _depth_mesh_map.size())

		# Print test cube positions (children of depth_cam for validation)
		for child in depth_cam.get_children():
			if child is MeshInstance3D:
				print("[FabPlaytest] Test mesh '%s': local=%s" % [child.name, child.position])

		_depth_geometry_initialized = true
		_depth_debug_printed = true
		print("[FabPlaytest] Depth viewport size: %s" % _depth_viewport.size)

	# Update depth camera transform each frame to follow main camera
	depth_cam.global_transform = _camera.global_transform

	# Update transforms for cloned meshes (for moving objects)
	for path in _depth_mesh_map:
		var original := get_node_or_null(path)
		var clone: MeshInstance3D = _depth_mesh_map[path]
		if original and clone and is_instance_valid(clone):
			clone.global_transform = original.global_transform


var _depth_debug_printed: bool = false

func _clone_meshes_recursive(node: Node, depth_root: Node3D, depth_shader: ShaderMaterial) -> void:
	# Recursively find MeshInstance3D nodes and clone them for depth rendering
	# Skip nodes that are part of the depth viewport or capture viewport
	if node == _depth_viewport or node == _viewport:
		return

	if node is MeshInstance3D:
		var mesh_inst: MeshInstance3D = node as MeshInstance3D
		if mesh_inst.visible and mesh_inst.mesh:
			# Create a simple mesh copy for depth rendering
			var depth_mesh := MeshInstance3D.new()
			depth_mesh.mesh = mesh_inst.mesh
			depth_mesh.material_override = depth_shader
			# Add to depth_root first, THEN set global_transform
			depth_root.add_child(depth_mesh)
			depth_mesh.global_transform = mesh_inst.global_transform

			# Store mapping for transform updates
			var path := mesh_inst.get_path()
			_depth_mesh_map[path] = depth_mesh

	# Recurse into children
	for child in node.get_children():
		_clone_meshes_recursive(child, depth_root, depth_shader)


func _load_depth_shader() -> Shader:
	# Try to load spatial depth shader from project
	var shader_path := "res://shaders/depth_capture.gdshader"
	if ResourceLoader.exists(shader_path):
		print("[FabPlaytest] Loading depth shader from file: %s" % shader_path)
		var shader = load(shader_path) as Shader
		if shader:
			print("[FabPlaytest] Shader loaded successfully")
			return shader
		else:
			push_warning("[FabPlaytest] Failed to load shader file, using fallback")
	else:
		print("[FabPlaytest] Shader file not found at %s, using fallback" % shader_path)

	# Fallback: create inline spatial shader (requires Forward+ renderer)
	var shader := Shader.new()
	shader.code = """
shader_type spatial;
render_mode unshaded, cull_disabled, depth_test_disabled;

uniform sampler2D DEPTH_TEXTURE : hint_depth_texture, filter_linear_mipmap;
uniform float near_clip = 0.05;
uniform float far_clip = 100.0;

void fragment() {
    float depth = texture(DEPTH_TEXTURE, SCREEN_UV).r;
    float linear_depth = near_clip * far_clip / (near_clip + depth * (far_clip - near_clip));
    float normalized = clamp((linear_depth - near_clip) / (far_clip - near_clip), 0.0, 1.0);
    float scaled = normalized * 16777215.0;
    float r = floor(scaled / 65536.0) / 255.0;
    float g = floor(mod(scaled, 65536.0) / 256.0) / 255.0;
    float b = mod(scaled, 256.0) / 255.0;
    ALBEDO = vec3(r, g, b);
}
"""
	return shader


#region Episode Recording

func _init_episode_recording() -> void:
	_episode_id = _generate_uuid()
	_episode_start_time = Time.get_unix_time_from_system()

	# If --episode-dir was explicitly passed, use it directly (runner provides unique dir)
	# Otherwise, create nested dir with generated UUID
	var episode_path: String
	if _episode_dir_explicit:
		episode_path = episode_dir
		# Extract episode ID from dir name for metadata
		_episode_id = episode_dir.get_file()
	else:
		episode_path = "%s/%s" % [episode_dir, _episode_id]

	# Create directories
	DirAccess.make_dir_recursive_absolute(episode_path)
	if save_frames:
		DirAccess.make_dir_recursive_absolute(episode_path + "/frames")
		if capture_depth:
			DirAccess.make_dir_recursive_absolute(episode_path + "/depth")

	# Open JSONL files
	_actions_file = FileAccess.open(episode_path + "/actions.jsonl", FileAccess.WRITE)
	_states_file = FileAccess.open(episode_path + "/states.jsonl", FileAccess.WRITE)
	_events_file = FileAccess.open(episode_path + "/events.jsonl", FileAccess.WRITE)
	_poses_file = FileAccess.open(episode_path + "/poses.jsonl", FileAccess.WRITE)

	# Write episode metadata
	var cam_fov := _camera.fov if _camera else 70.0
	var cam_near := _camera.near if _camera else 0.05
	var cam_far := _camera.far if _camera else 100.0

	var metadata := {
		"schema_version": "1.0.0",
		"episode_id": _episode_id,
		"created_at": Time.get_datetime_string_from_system(true),
		"seed": _get_random_seed(),
		"world_hash": _get_world_hash(),
		"build_hash": _get_build_hash(),
		"godot_version": Engine.get_version_info().string,
		"goal": {
			"type": "free_exploration" if "explore" in goal_description.to_lower() else "guided",
			"description": goal_description,
			"timeout_seconds": duration_seconds
		},
		"camera": {
			"fov_degrees": cam_fov,
			"near_clip": cam_near,
			"far_clip": cam_far,
			"resolution": [capture_width, capture_height],
			# Intrinsics for PointWorld (computed from FOV)
			"intrinsics": _compute_camera_intrinsics(cam_fov, capture_width, capture_height)
		},
		"frames": {
			"format": "png",
			"resolution": [capture_width, capture_height],
			"directory": "frames/"
		},
		"depth": {
			"enabled": capture_depth,
			"format": "png",
			"encoding": "24bit_rgb",
			"directory": "depth/",
			"near_clip": cam_near,
			"far_clip": cam_far
		},
		"poses": {
			"format": "jsonl",
			"schema": "cyntra.schema.pointworld_trajectory_frame.v1",
			"file": "poses.jsonl"
		},
		"vla_server": {
			"host": vla_host,
			"port": vla_port
		}
	}

	var meta_file := FileAccess.open(episode_path + "/episode.json", FileAccess.WRITE)
	if meta_file:
		meta_file.store_string(JSON.stringify(metadata, "  "))
		meta_file.close()

	print("[FabPlaytest] Recording episode: %s" % _episode_id)


func _write_action(action: Dictionary, chunk: Array = []) -> void:
	if not _actions_file:
		return

	# Only write action if this frame will be saved as an image
	# This ensures actions align with saved frames for training
	if save_frames and _frame_index % frame_save_rate != 0:
		return

	var record := {
		"timestep": _frame_index,
		"timestamp_ms": (Time.get_unix_time_from_system() - _episode_start_time) * 1000.0,
		"move_vector": [action.get("move_x", 0.0), 0.0, action.get("move_y", 0.0)],
		"look_delta": [action.get("look_x", 0.0), action.get("look_y", 0.0)],
		"jump": action.get("jump", false),
		"interact": action.get("interact", false),
		"use_item": action.get("use", false),
		"attack": action.get("attack", false),
		"sprint": action.get("sprint", false),
		"crouch": action.get("crouch", false),
		"confidence": action.get("confidence", 1.0)
	}

	if not chunk.is_empty():
		record["chunk_horizon"] = chunk.size()
		record["chunk_actions"] = chunk

	_actions_file.store_line(JSON.stringify(record))


func _write_state() -> void:
	if not _states_file or not _player:
		return

	var cam_transform := _camera.global_transform if _camera else Transform3D.IDENTITY
	var player_transform := _player.global_transform
	var timestamp_ms := (Time.get_unix_time_from_system() - _episode_start_time) * 1000.0

	var record := {
		"timestep": _frame_index,
		"timestamp_ms": timestamp_ms,
		"camera_pose": _transform_to_array(cam_transform),
		"agent_pose": _transform_to_array(player_transform),
		"agent_velocity": _get_player_velocity(),
		"animation_state": _get_animation_state(),
		"health": _get_player_health(),
		"on_floor": _is_player_on_floor()
	}

	_states_file.store_line(JSON.stringify(record))

	# Only write pose if this frame will be saved as an image
	# This ensures poses align with actual saved frames
	if save_frames and _frame_index % frame_save_rate == 0:
		_write_pose(cam_transform, timestamp_ms, _frame_index)


func _write_pose(cam_transform: Transform3D, timestamp_ms: float, saved_frame_index: int = -1) -> void:
	if not _poses_file:
		return

	# Only write pose if this frame was saved (or if saved_frame_index is provided)
	# This ensures poses align with actual saved frames
	if saved_frame_index < 0:
		# Not saving frame, don't write pose
		return

	var record := {
		"frame": saved_frame_index,
		"scene_frame": saved_frame_index,  # Match file naming (0-indexed)
		"timestamp_ms": timestamp_ms,
		"camera_pose": _transform_to_array(cam_transform)
	}

	_poses_file.store_line(JSON.stringify(record))


func _write_event(event_type: String, description: String, location: Vector3 = Vector3.ZERO, metadata: Dictionary = {}) -> void:
	if not _events_file:
		return

	var record := {
		"t": _total_time,
		"timestep": _frame_index,
		"timestamp_ms": (Time.get_unix_time_from_system() - _episode_start_time) * 1000.0,
		"event": event_type,
		"event_type": event_type,
		"description": description,
		"location": [location.x, location.y, location.z],
		"metadata": metadata
	}

	for key in ["water_id", "body_id", "max_linear_velocity_mps"]:
		if metadata.has(key):
			record[key] = metadata[key]

	_events_file.store_line(JSON.stringify(record))
	_events.append(record)


func _save_frame(img: Image, depth_img: Image = null) -> void:
	if not save_frames:
		return

	# Only save every Nth frame to reduce disk usage
	if _frame_index % frame_save_rate != 0:
		return

	# Get episode path (handle explicit dir case)
	var ep_path: String
	if _episode_dir_explicit:
		ep_path = episode_dir
	else:
		ep_path = "%s/%s" % [episode_dir, _episode_id]

	var frame_path := "%s/frames/%06d.png" % [ep_path, _frame_index]
	img.save_png(frame_path)

	# Save depth frame if available
	if capture_depth and depth_img:
		var depth_path := "%s/depth/%06d.png" % [ep_path, _frame_index]
		depth_img.save_png(depth_path)


func _transform_to_array(t: Transform3D) -> Array:
	var o := t.origin
	var q := t.basis.get_rotation_quaternion()
	return [o.x, o.y, o.z, q.x, q.y, q.z, q.w]


func _get_player_velocity() -> Array:
	if _player is CharacterBody3D:
		var v: Vector3 = (_player as CharacterBody3D).velocity
		return [v.x, v.y, v.z]
	return [0.0, 0.0, 0.0]


func _get_animation_state() -> String:
	if _player.has_node("AnimationPlayer"):
		var anim: AnimationPlayer = _player.get_node("AnimationPlayer")
		return anim.current_animation
	return ""


func _get_player_health() -> float:
	if _player.has_method("get_health"):
		return _player.get_health()
	if "health" in _player:
		return _player.health
	return 1.0


func _is_player_on_floor() -> bool:
	if _player is CharacterBody3D:
		return (_player as CharacterBody3D).is_on_floor()
	return true


func _get_random_seed() -> int:
	if _run_seed != 0:
		return _run_seed
	return randi()


func _get_world_hash() -> String:
	# Hash of current scene path
	var scene_path := get_tree().current_scene.scene_file_path
	return scene_path.md5_text().substr(0, 16)


func _get_build_hash() -> String:
	# Hash of executable or project
	return ProjectSettings.get_setting("application/config/version", "unknown")


func _compute_camera_intrinsics(fov_degrees: float, width: int, height: int) -> Dictionary:
	# Compute camera intrinsic matrix components for PointWorld
	# K = [fx, 0, cx]
	#     [0, fy, cy]
	#     [0,  0,  1]
	# Godot Camera3D.fov is a vertical field-of-view in degrees.
	var fov_rad := deg_to_rad(fov_degrees)
	var fy := float(height) / (2.0 * tan(fov_rad / 2.0))
	var fx := fy * (float(width) / float(height))  # Square pixels, derived from aspect ratio
	var cx := float(width) / 2.0
	var cy := float(height) / 2.0
	return {
		"fx": fx,
		"fy": fy,
		"cx": cx,
		"cy": cy,
		"width": width,
		"height": height
	}


func _generate_uuid() -> String:
	var chars := "0123456789abcdef"
	var uuid := ""
	for i in range(32):
		if i == 8 or i == 12 or i == 16 or i == 20:
			uuid += "-"
		uuid += chars[randi() % 16]
	return uuid

#endregion

#region VLA Connection

func _start_connection() -> void:
	if _connecting or _connected:
		return

	_connecting = true
	_tcp = StreamPeerTCP.new()

	var err := _tcp.connect_to_host(vla_host, vla_port)
	if err != OK:
		push_error("[FabPlaytest] Failed to initiate connection: %s" % error_string(err))
		_connecting = false
		return

	print("[FabPlaytest] Connecting to VLA server...")


func _poll_connection() -> void:
	if not _tcp:
		return

	_tcp.poll()
	var status := _tcp.get_status()

	match status:
		StreamPeerTCP.STATUS_NONE:
			if _connected:
				_on_disconnected()

		StreamPeerTCP.STATUS_CONNECTING:
			pass  # Still connecting

		StreamPeerTCP.STATUS_CONNECTED:
			if not _connected:
				_on_connected()

		StreamPeerTCP.STATUS_ERROR:
			if _connected:
				_on_disconnected()
			elif _connecting:
				push_error("[FabPlaytest] Connection failed")
				_connecting = false
				_attempt_reconnect()


func _on_connected() -> void:
	_connected = true
	_connecting = false
	_receive_buffer.clear()
	print("[FabPlaytest] Connected to VLA server!")

	# Send handshake
	_send_handshake()

	# Start playtest
	_running = true

	vla_connected.emit()


func _on_disconnected() -> void:
	_connected = false
	_connecting = false
	print("[FabPlaytest] Disconnected from VLA server")

	vla_disconnected.emit()

	if auto_reconnect and _running:
		_attempt_reconnect()


func _attempt_reconnect() -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if now - _last_reconnect_attempt < reconnect_delay:
		return

	_last_reconnect_attempt = now
	print("[FabPlaytest] Attempting reconnect...")
	_start_connection()


func _send_handshake() -> void:
	var handshake := {
		"type": "handshake",
		"version": "1.0.0",
		"client": "godot_fab_playtest",
		"goal": goal_description,
		"capture_size": [capture_width, capture_height],
		"frame_rate": frame_rate,
		"episode_id": _episode_id
	}

	_send_json_message(handshake)


func _send_json_message(data: Dictionary) -> bool:
	if not _connected:
		return false

	var json_str := JSON.stringify(data)
	var json_bytes := json_str.to_utf8_buffer()

	# Length-prefix the message (4-byte big-endian)
	var length_bytes := PackedByteArray()
	length_bytes.resize(4)
	length_bytes.encode_u32(0, json_bytes.size())

	# Send length + data
	var err := _tcp.put_data(length_bytes)
	if err != OK:
		push_error("[FabPlaytest] Failed to send length: %s" % error_string(err))
		return false

	err = _tcp.put_data(json_bytes)
	if err != OK:
		push_error("[FabPlaytest] Failed to send data: %s" % error_string(err))
		return false

	return true


func _send_frame_request(img: Image, game_state: Dictionary) -> bool:
	if not _connected or _pending_request:
		return false

	# Encode image as PNG (or JPEG for speed)
	var img_bytes: PackedByteArray
	if jpeg_quality > 0 and jpeg_quality < 100:
		# Use PNG for now (Godot doesn't have native JPEG encode)
		img_bytes = img.save_png_to_buffer()
	else:
		img_bytes = img.save_png_to_buffer()

	# Build request header
	var header := {
		"type": "inference",
		"frame_index": _frame_index,
		"timestamp_ms": (Time.get_unix_time_from_system() - _episode_start_time) * 1000.0,
		"image_size": img_bytes.size(),
		"image_format": "png",
		"game_state": game_state
	}

	var header_json := JSON.stringify(header)
	var header_bytes := header_json.to_utf8_buffer()

	# Protocol: [4-byte header_len][header_json][4-byte image_len][image_bytes]
	var packet := PackedByteArray()

	# Header length
	var header_len := PackedByteArray()
	header_len.resize(4)
	header_len.encode_u32(0, header_bytes.size())
	packet.append_array(header_len)

	# Header
	packet.append_array(header_bytes)

	# Image length
	var img_len := PackedByteArray()
	img_len.resize(4)
	img_len.encode_u32(0, img_bytes.size())
	packet.append_array(img_len)

	# Image
	packet.append_array(img_bytes)

	# Send
	var err := _tcp.put_data(packet)
	if err != OK:
		push_error("[FabPlaytest] Failed to send frame: %s" % error_string(err))
		return false

	_pending_request = true
	_request_start_time = Time.get_ticks_msec() / 1000.0
	_frames_sent += 1

	return true


func _receive_response() -> Dictionary:
	if not _connected:
		return {}

	# Read available data into buffer
	var available := _tcp.get_available_bytes()
	if available > 0:
		var data := _tcp.get_data(available)
		if data[0] == OK:
			_receive_buffer.append_array(data[1])

	# Need at least 4 bytes for length
	if _receive_buffer.size() < 4:
		return {}

	# Read message length
	var msg_len := _receive_buffer.decode_u32(0)

	# Check if we have the full message
	if _receive_buffer.size() < 4 + msg_len:
		return {}

	# Extract message
	var msg_bytes := _receive_buffer.slice(4, 4 + msg_len)
	var msg_str := msg_bytes.get_string_from_utf8()

	# Remove from buffer
	_receive_buffer = _receive_buffer.slice(4 + msg_len)

	# Parse JSON
	var json := JSON.new()
	var parse_err := json.parse(msg_str)
	if parse_err != OK:
		push_error("[FabPlaytest] Failed to parse response: %s" % json.get_error_message())
		return {}

	return json.data

#endregion

#region Main Loop

func _physics_process(delta: float) -> void:
	# In offline mode, skip all network operations
	if not _offline_mode:
		# Always poll connection
		_poll_connection()

	if not _running:
		# Try to reconnect if not connected (only if not offline)
		if not _offline_mode and not _connected and not _connecting and auto_reconnect:
			_attempt_reconnect()
		return

	_total_time += delta
	_update_physics_metrics(delta)

	# End test after duration (use wall-clock time to avoid fast-forward with --fixed-fps)
	var wall_clock_elapsed: float = Time.get_unix_time_from_system() - _episode_start_time
	if wall_clock_elapsed >= duration_seconds:
		_end_playtest()
		return

	# Check for timeout on pending request
	if _pending_request:
		var now := Time.get_ticks_msec() / 1000.0
		if now - _request_start_time > request_timeout:
			push_warning("[FabPlaytest] Request timeout, using fallback action")
			_pending_request = false
			_apply_fallback_action()

	# Try to receive response
	if _pending_request:
		var response := _receive_response()
		if not response.is_empty():
			_pending_request = false
			_handle_vla_response(response)

	# Skip warmup period (use wall-clock time)
	if wall_clock_elapsed < warmup_seconds:
		return

	# Frame rate limiting
	_frame_timer += delta
	if _frame_timer < 1.0 / frame_rate:
		return
	_frame_timer = 0.0

	# Process frame (only if not waiting for response or using action chunks)
	if not _pending_request or _has_buffered_action():
		_process_frame()


func _process_frame() -> void:
	if not _player or not _viewport:
		return

	# Sync capture camera with player camera
	if _camera and _viewport.get_child_count() > 0:
		var capture_cam: Camera3D = _viewport.get_child(0) as Camera3D
		if capture_cam:
			capture_cam.global_transform = _camera.global_transform

	# Sync depth camera and geometry if enabled
	if capture_depth and _depth_viewport and _depth_viewport.get_child_count() > 0:
		var depth_cam := _depth_viewport.get_node_or_null("DepthCamera") as Camera3D
		if depth_cam and _camera:
			depth_cam.global_transform = _camera.global_transform
			# Debug: print camera position on first few frames
			if _frame_index < 3:
				print("[FabPlaytest] Frame %d: depth_cam at %s, main_cam at %s" % [_frame_index, depth_cam.global_position, _camera.global_position])
		# Sync geometry to depth viewport for accurate depth rendering
		_sync_depth_world()

	# Get viewport texture (may be null in headless mode with dummy renderer)
	var tex = _viewport.get_texture()
	var img: Image = null
	if tex:
		img = tex.get_image()

	# Resize if needed
	if img and (img.get_width() != capture_width or img.get_height() != capture_height):
		img.resize(capture_width, capture_height, Image.INTERPOLATE_BILINEAR)

	# Get depth image if enabled (also may be null in headless)
	var depth_img: Image = null
	if capture_depth and _depth_viewport:
		var depth_tex = _depth_viewport.get_texture()
		if depth_tex:
			depth_img = depth_tex.get_image()
			if depth_img and (depth_img.get_width() != capture_width or depth_img.get_height() != capture_height):
				depth_img.resize(capture_width, capture_height, Image.INTERPOLATE_BILINEAR)

	# Record state (always record, even without images - important for trajectory data)
	if record_episode:
		_write_state()
		if img:
			_save_frame(img, depth_img)

	# Get action (from buffer or request new)
	var action: Dictionary
	if _has_buffered_action():
		action = _get_buffered_action()
	elif _connected and not _pending_request:
		# Send frame to VLA server
		var game_state := _build_game_state()
		if _send_frame_request(img, game_state):
			# We'll get action in next frame via response
			# For now, use last action or fallback
			action = _get_last_action()
		else:
			action = _get_fallback_action()
	else:
		action = _get_fallback_action()

	# Apply action
	_apply_action(action)

	# Record action
	if record_episode:
		_write_action(action, _action_chunk)

	# Track metrics
	_update_metrics(action)

	_frames_processed += 1
	_frame_index += 1


func _build_game_state() -> Dictionary:
	var state := {
		"player_position": _vec3_to_array(_player.global_position) if _player else [0, 0, 0],
		"player_rotation": _player.global_rotation.y if _player else 0.0,
		"on_floor": _is_player_on_floor(),
		"velocity": _get_player_velocity(),
		"health": _get_player_health(),
		"goal": goal_description
	}

	# Add nearby interactive objects
	var nearby := _get_nearby_interactables()
	if not nearby.is_empty():
		state["nearby_objects"] = nearby

	return state


func _get_nearby_interactables() -> Array:
	if not _player:
		return []

	var result: Array = []
	var interactables := get_tree().get_nodes_in_group("interactable")

	for obj in interactables:
		if obj is Node3D:
			var dist: float = _player.global_position.distance_to(obj.global_position)
			if dist < 5.0:  # Within 5 meters
				result.append({
					"name": obj.name,
					"distance": dist,
					"position": _vec3_to_array(obj.global_position)
				})

	return result


func _vec3_to_array(v: Vector3) -> Array:
	return [v.x, v.y, v.z]

#endregion

#region Action Handling

func _handle_vla_response(response: Dictionary) -> void:
	var msg_type: String = response.get("type", "")

	match msg_type:
		"action":
			var action: Dictionary = response.get("action", {})
			var chunk: Array = response.get("chunk", [])
			var confidence: float = response.get("confidence", 1.0)

			action["confidence"] = confidence

			# Buffer action chunk for temporal smoothing
			if not chunk.is_empty():
				_action_chunk.clear()
				for a in chunk:
					_action_chunk.append(a)
				_chunk_index = 0
			else:
				# Single action, clear chunk
				_action_chunk.clear()
				_action_chunk.append(action)
				_chunk_index = 0

			_actions_received += 1
			vla_action_received.emit(action)

		"handshake_ack":
			print("[FabPlaytest] Handshake acknowledged by server")

		"error":
			var error_msg: String = response.get("message", "Unknown error")
			push_error("[FabPlaytest] Server error: %s" % error_msg)

		_:
			push_warning("[FabPlaytest] Unknown response type: %s" % msg_type)


func _has_buffered_action() -> bool:
	return _chunk_index < _action_chunk.size()


func _get_buffered_action() -> Dictionary:
	if _chunk_index >= _action_chunk.size():
		return _get_fallback_action()

	var action: Dictionary = _action_chunk[_chunk_index]
	_chunk_index += 1
	return action


var _last_action: Dictionary = {}

func _get_last_action() -> Dictionary:
	if _last_action.is_empty():
		return _get_fallback_action()
	return _last_action


var _exploration_direction: Vector2 = Vector2(0.0, -1.0)  # Start moving forward
var _exploration_change_timer: float = 0.0
var _exploration_jump_cooldown: float = 0.0
var _exploration_turn_rate: float = 0.0
var _scripted_action_index: int = 0

func _get_fallback_action() -> Dictionary:
	# Active exploration with guaranteed movement diversity
	# Uses scripted patterns + randomness to ensure high action diversity
	var delta := get_physics_process_delta_time()
	var t := _total_time
	_scripted_action_index += 1

	# Change direction more frequently (every 0.5-2 seconds) for better diversity
	_exploration_change_timer -= delta
	if _exploration_change_timer <= 0:
		_exploration_change_timer = randf_range(0.5, 2.0)
		# Random direction with bias toward forward movement
		var angle := randf_range(-PI, PI)
		_exploration_direction = Vector2(sin(angle), -cos(angle))  # -cos for forward bias
		_exploration_turn_rate = randf_range(-0.3, 0.3)

	# Always have meaningful movement - never zero
	# Combine direction with time-based variation
	var base_move_x: float = _exploration_direction.x
	var base_move_y: float = _exploration_direction.y

	# Add sinusoidal weaving for more natural movement
	var weave := sin(t * 2.0) * 0.3
	var move_x: float = base_move_x + weave
	var move_y: float = base_move_y  # Maintain forward momentum

	# Ensure minimum movement magnitude (never noop)
	var move_mag := sqrt(move_x * move_x + move_y * move_y)
	if move_mag < 0.5:
		# Boost to minimum speed
		move_x = move_x / max(move_mag, 0.01) * 0.6
		move_y = move_y / max(move_mag, 0.01) * 0.6

	# Active camera movement - look around while exploring
	var look_x: float = _exploration_turn_rate + sin(t * 0.8) * 0.1 + randf_range(-0.05, 0.05)
	var look_y: float = sin(t * 0.3) * 0.03  # Subtle vertical scanning

	# Jump more frequently for better action diversity (every 2-4 seconds)
	var do_jump := false
	_exploration_jump_cooldown -= delta
	if _exploration_jump_cooldown <= 0:
		do_jump = true
		_exploration_jump_cooldown = randf_range(2.0, 4.0)

	# Sprint for faster coverage (alternating pattern)
	var do_sprint := (_scripted_action_index % 3) != 0  # Sprint 2/3 of the time

	# Occasional interactions
	var do_interact := randf() < 0.02  # 2% chance per frame

	# Cycle through different action patterns for diversity
	var pattern := _scripted_action_index % 60
	if pattern < 20:
		# Forward exploration phase
		move_y = -0.9  # Strong forward
		move_x = sin(t * 1.5) * 0.4
	elif pattern < 35:
		# Strafe exploration phase
		move_x = 0.7 if (pattern % 2 == 0) else -0.7
		move_y = -0.5
	elif pattern < 50:
		# Circle exploration phase
		var circle_angle := t * 1.2
		move_x = sin(circle_angle) * 0.6
		move_y = -cos(circle_angle) * 0.6
	else:
		# Random walk phase
		move_x = _exploration_direction.x * 0.8
		move_y = _exploration_direction.y * 0.8

	return {
		"move_x": clampf(move_x, -1.0, 1.0),
		"move_y": clampf(move_y, -1.0, 1.0),
		"look_x": clampf(look_x, -1.0, 1.0),
		"look_y": clampf(look_y, -1.0, 1.0),
		"jump": do_jump,
		"interact": do_interact,
		"sprint": do_sprint,
		"confidence": 0.5  # Medium confidence for scripted exploration
	}


func _apply_fallback_action() -> void:
	var action := _get_fallback_action()
	_apply_action(action)
	if record_episode:
		_write_action(action)


func _apply_action(action: Dictionary) -> void:
	if not _player:
		return

	_last_action = action

	# Check if player has a custom action handler
	if _player.has_method("apply_vla_action"):
		_player.apply_vla_action(action)
		return

	# Legacy support for nitrogen naming
	if _player.has_method("apply_nitrogen_action"):
		_player.apply_nitrogen_action(action)
		return

	# Default: apply to CharacterBody3D
	_apply_action_to_character_body(action)


func _apply_action_to_character_body(action: Dictionary) -> void:
	if not _player is CharacterBody3D:
		return

	var body: CharacterBody3D = _player as CharacterBody3D

	# Parse action values with defaults
	var move_x: float = clampf(action.get("move_x", 0.0), -1.0, 1.0)
	var move_y: float = clampf(action.get("move_y", 0.0), -1.0, 1.0)
	var look_x: float = clampf(action.get("look_x", 0.0), -1.0, 1.0)
	var look_y: float = clampf(action.get("look_y", 0.0), -1.0, 1.0)
	var jump: bool = action.get("jump", false)
	var interact: bool = action.get("interact", false)
	var sprint: bool = action.get("sprint", false)

	# Movement speed
	var base_speed: float = 6.5
	var sprint_mult: float = 1.5 if sprint else 1.0
	var move_speed: float = base_speed * sprint_mult

	# Calculate movement direction
	var forward := -_player.global_transform.basis.z
	var right := _player.global_transform.basis.x
	forward.y = 0
	right.y = 0
	forward = forward.normalized()
	right = right.normalized()

	var desired := (right * move_x + forward * -move_y) * move_speed

	# Apply horizontal movement
	body.velocity.x = desired.x
	body.velocity.z = desired.z

	# Jump
	if jump and body.is_on_floor():
		body.velocity.y = 4.5
		_write_event("jump", "Player jumped", _player.global_position)

	# Apply camera rotation (yaw only, on player body)
	_player.rotate_y(-look_x * 0.1)

	# Pitch on camera if accessible
	if _camera and _camera.get_parent() != _player:
		# Camera is nested (e.g., in Head node)
		var head: Node3D = _camera.get_parent() as Node3D
		if head:
			var pitch: float = head.rotation.x - look_y * 0.05
			head.rotation.x = clampf(pitch, -PI/2 + 0.1, PI/2 - 0.1)

	# Interact
	if interact:
		_try_interact()

#endregion

#region Interaction

func _try_interact() -> void:
	_interaction_attempts += 1

	# Try calling interact method on player
	if _player.has_method("interact"):
		_player.interact()
		_write_event("interact_attempt", "Player tried to interact", _player.global_position)
		return

	# Raycast for interactables
	if _camera:
		var space_state := _camera.get_world_3d().direct_space_state
		var from := _camera.global_position
		var to := from + (-_camera.global_transform.basis.z * 3.0)

		var query := PhysicsRayQueryParameters3D.create(from, to)
		query.collision_mask = 0xFFFFFFFF  # All layers

		var result := space_state.intersect_ray(query)
		if result and result.collider:
			var target: Node = result.collider
			if target.has_method("interact"):
				target.interact()
				_write_event("interact", "Interacted with %s" % target.name, result.position)
			elif target.is_in_group("interactable"):
				_write_event("interact_attempt", "Hit interactable %s" % target.name, result.position)

#endregion

#region Metrics

func _update_metrics(action: Dictionary) -> void:
	if not _player:
		return

	# Movement tracking
	var current_pos := _player.global_position
	var moved := current_pos.distance_to(_last_position)
	_movement_distance += moved

	# Stuck detection (moved less than 1cm)
	if moved < 0.01:
		_stuck_frames += 1

	_last_position = current_pos

	# Track unique grid positions for coverage
	var grid_pos := Vector3i(
		int(current_pos.x),
		int(current_pos.y),
		int(current_pos.z)
	)
	var grid_key := "%d,%d,%d" % [grid_pos.x, grid_pos.y, grid_pos.z]
	_positions_visited[grid_key] = _positions_visited.get(grid_key, 0) + 1

	# Action tracking
	if action.get("interact", false):
		_interaction_attempts += 1
	if action.get("jump", false):
		_jump_attempts += 1


func _update_physics_metrics(delta: float) -> void:
	_physics_sample_timer += delta
	if _physics_sample_timer < physics_sample_interval:
		return
	_physics_sample_timer = 0.0

	var rigid_bodies: Array = get_tree().root.find_children("*", "RigidBody3D", true, false)
	var active_count := 0
	var contact_count := 0
	var sleeping_count := 0
	var max_linear := 0.0
	var max_angular := 0.0
	var impulse_sum := 0.0
	var max_linear_body: Node = null
	var max_penetration := 0.0

	for body in rigid_bodies:
		if not (body is RigidBody3D):
			continue
		var rb: RigidBody3D = body
		if rb.sleeping:
			sleeping_count += 1
		else:
			active_count += 1

		var speed := rb.linear_velocity.length()
		impulse_sum += speed
		if speed > max_linear:
			max_linear = speed
			max_linear_body = rb

		var ang_speed := rb.angular_velocity.length()
		if ang_speed > max_angular:
			max_angular = ang_speed

		if rb.has_method("get_contact_count"):
			contact_count += int(rb.get_contact_count())
			var penetration := _estimate_penetration(rb)
			if penetration > max_penetration:
				max_penetration = penetration

	if _player and _player is CharacterBody3D:
		var player_speed := (_player as CharacterBody3D).velocity.length()
		if player_speed > max_linear:
			max_linear = player_speed
			max_linear_body = _player

	_physics_samples += 1
	_physics_active_body_count_sum += active_count
	_physics_active_body_count_max = max(_physics_active_body_count_max, active_count)
	_physics_contact_count_sum += contact_count
	_physics_contact_count_max = max(_physics_contact_count_max, contact_count)
	_physics_max_linear_velocity_mps = max(_physics_max_linear_velocity_mps, max_linear)
	_physics_max_angular_velocity_rps = max(_physics_max_angular_velocity_rps, max_angular)
	_physics_max_penetration_m = max(_physics_max_penetration_m, max_penetration)
	_physics_impulse_sum += impulse_sum

	var body_count: int = maxi(rigid_bodies.size(), 1)
	_physics_sleep_ratio_sum += float(sleeping_count) / float(body_count)

	if max_linear > physics_explosion_velocity_mps:
		var now := Time.get_ticks_msec() / 1000.0
		if now - _last_physics_explosion_time >= physics_explosion_cooldown_s:
			_last_physics_explosion_time = now
			_physics_explosion_count += 1
			var pos := Vector3.ZERO
			var body_name := "unknown"
			if max_linear_body and max_linear_body is Node3D:
				pos = (max_linear_body as Node3D).global_position
				body_name = max_linear_body.name
			elif _player:
				pos = _player.global_position
			_write_event(
				"physics_explosion",
				"Velocity exceeded threshold",
				pos,
				{
					"max_linear_velocity_mps": max_linear,
					"body_id": body_name
				}
	)


func _estimate_penetration(body: RigidBody3D) -> float:
	if not body.has_method("get_contact_count"):
		return 0.0
	if not body.has_method("get_contact_local_position"):
		return 0.0
	if not body.has_method("get_contact_collider_position"):
		return 0.0

	var count := int(body.get_contact_count())
	if count <= 0:
		return 0.0

	var has_normal := body.has_method("get_contact_local_normal")
	var max_depth := 0.0

	for i in range(count):
		var local_pos = body.get_contact_local_position(i)
		var collider_pos = body.get_contact_collider_position(i)
		if typeof(local_pos) != TYPE_VECTOR3 or typeof(collider_pos) != TYPE_VECTOR3:
			continue
		var world_pos := body.to_global(local_pos)
		var depth := world_pos.distance_to(collider_pos)

		if has_normal:
			var local_normal_var = body.get_contact_local_normal(i)
			if typeof(local_normal_var) == TYPE_VECTOR3:
				var local_normal: Vector3 = local_normal_var as Vector3
				var world_normal: Vector3 = (body.global_transform.basis * local_normal).normalized()
				var projected: float = abs((collider_pos - world_pos).dot(world_normal))
				depth = max(depth, projected)

		if depth > max_depth:
			max_depth = depth

	return max_depth


func _collect_physics_metrics() -> Dictionary:
	var samples: int = maxi(_physics_samples, 1)
	return {
		"active_body_count": int(round(float(_physics_active_body_count_sum) / float(samples))),
		"active_body_count_max": _physics_active_body_count_max,
		"contact_count": int(round(float(_physics_contact_count_sum) / float(samples))),
		"contact_count_max": _physics_contact_count_max,
		"max_penetration_m": _physics_max_penetration_m,
		"max_linear_velocity_mps": _physics_max_linear_velocity_mps,
		"max_angular_velocity_rps": _physics_max_angular_velocity_rps,
		"impulse_sum": _physics_impulse_sum,
		"sleep_ratio": _physics_sleep_ratio_sum / float(samples),
		"sample_count": _physics_samples,
		"explosion_count": _physics_explosion_count
	}


func _collect_water_metrics() -> Dictionary:
	return {
		"player_in_water": _player_in_water,
		"player_in_water_any": _player_in_water_any,
		"submerged_body_count": _max_submerged_body_count,
		"water_enter_count": _water_enter_count,
		"water_exit_count": _water_exit_count,
		"buoyancy_unstable_count": _buoyancy_unstable_count
	}


func _calculate_coverage() -> float:
	if _positions_visited.is_empty():
		return 0.0

	# Calculate bounding box of visited positions
	var min_pos := Vector3(INF, INF, INF)
	var max_pos := Vector3(-INF, -INF, -INF)

	for key in _positions_visited:
		var parts: PackedStringArray = String(key).split(",")
		var pos := Vector3(float(parts[0]), float(parts[1]), float(parts[2]))
		min_pos = Vector3(min(min_pos.x, pos.x), min(min_pos.y, pos.y), min(min_pos.z, pos.z))
		max_pos = Vector3(max(max_pos.x, pos.x), max(max_pos.y, pos.y), max(max_pos.z, pos.z))

	# Coverage = explored cells / bounding box volume
	var bbox_size := max_pos - min_pos + Vector3.ONE
	var bbox_cells := int(bbox_size.x * bbox_size.y * bbox_size.z)
	var explored_cells := _positions_visited.size()

	# Also compute spread-based coverage
	var spread := (max_pos - min_pos).length()
	var spread_coverage := clampf(spread / 50.0, 0.0, 1.0)  # Normalized to 50m

	# Combine both metrics
	var cell_coverage: float = float(explored_cells) / float(max(bbox_cells, 1))
	return (spread_coverage + cell_coverage) / 2.0

#endregion

#region Completion

func _end_playtest() -> void:
	_running = false
	print("[FabPlaytest] Test complete. Saving results...")

	var stuck_ratio: float = float(_stuck_frames) / float(max(_frames_processed, 1))
	var coverage := _calculate_coverage()
	var physics_metrics := _collect_physics_metrics()
	var water_metrics := _collect_water_metrics()

	# Use wall-clock time for accurate timing (avoids --fixed-fps fast-forward issues)
	var wall_clock_elapsed: float = Time.get_unix_time_from_system() - _episode_start_time
	var playtime: float = maxf(wall_clock_elapsed - warmup_seconds, 0.001)

	var results := {
		"success": true,
		"episode_id": _episode_id,
		"vla_connected": _connected,

		# Frame stats
		"frames_processed": _frames_processed,
		"frames_sent_to_vla": _frames_sent,
		"actions_from_vla": _actions_received,
		"vla_response_rate": float(_actions_received) / max(_frames_sent, 1),

		# Timing (wall-clock based)
		"total_playtime_seconds": playtime,
		"warmup_seconds": warmup_seconds,
		"effective_frame_rate": _frames_processed / playtime,

		# Movement
		"stuck_frames": _stuck_frames,
		"stuck_ratio": stuck_ratio,
		"movement_distance": _movement_distance,
		"average_speed": _movement_distance / playtime,

		# Coverage
		"positions_visited": _positions_visited.size(),
		"coverage_estimate": coverage,

		# Actions
		"interaction_attempts": _interaction_attempts,
		"jump_attempts": _jump_attempts,

		# Events
		"event_count": _events.size(),

		# Physics & water
		"physics": physics_metrics,
		"water": water_metrics,
		"metrics": {
			"physics": physics_metrics,
			"water": water_metrics,
		},

		# Quality assessment
		"quality": {
			"mobility": 1.0 - stuck_ratio,
			"exploration": coverage,
			"interaction": min(float(_interaction_attempts) / 10.0, 1.0),
			"overall": (1.0 - stuck_ratio) * 0.4 + coverage * 0.4 + min(float(_interaction_attempts) / 10.0, 1.0) * 0.2
		}
	}
	if record_episode and not _episode_id.is_empty():
		var episode_path: String
		if _episode_dir_explicit:
			episode_path = episode_dir  # Already the full path when --episode-dir was passed
		else:
			episode_path = "%s/%s" % [episode_dir, _episode_id]
		results["episode_dir"] = episode_path
		results["events_path"] = episode_path + "/events.jsonl"

	# Save results
	var file := FileAccess.open(_output_path, FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify(results, "  "))
		file.close()
		print("[FabPlaytest] Results saved to: %s" % _output_path)
	else:
		push_error("[FabPlaytest] Failed to save results to: %s" % _output_path)

	# Finalize episode recording
	if record_episode:
		_finalize_episode(results)

	# Print summary
	print("=== Playtest Results ===")
	print("Frames: %d (sent: %d, responses: %d)" % [_frames_processed, _frames_sent, _actions_received])
	print("Stuck ratio: %.1f%%" % (stuck_ratio * 100))
	print("Coverage: %.2f" % coverage)
	print("Distance: %.1fm" % _movement_distance)
	print("Interactions: %d" % _interaction_attempts)
	print("Quality score: %.2f" % results["quality"]["overall"])

	episode_completed.emit(results)

	# Exit if running headless
	if DisplayServer.get_name() == "headless" or _quit_on_complete:
		get_tree().quit(0 if results["quality"]["overall"] > 0.3 else 1)


func _finalize_episode(metrics: Dictionary) -> void:
	# Close JSONL files
	if _actions_file:
		_actions_file.close()
	if _states_file:
		_states_file.close()
	if _events_file:
		_events_file.close()
	if _poses_file:
		_poses_file.close()

	# Update episode metadata with outcome
	var episode_path: String
	if _episode_dir_explicit:
		episode_path = episode_dir
	else:
		episode_path = "%s/%s" % [episode_dir, _episode_id]
	var meta_path := episode_path + "/episode.json"

	var meta_file := FileAccess.open(meta_path, FileAccess.READ)
	if meta_file:
		var meta_json := JSON.new()
		var err := meta_json.parse(meta_file.get_as_text())
		meta_file.close()

		if err == OK:
			var metadata: Dictionary = meta_json.data

			# Add outcome
			metadata["outcome"] = {
				"status": "success" if metrics["quality"]["overall"] > 0.3 else "failure",
				"final_timestep": _frame_index,
				"duration_ms": (Time.get_unix_time_from_system() - _episode_start_time) * 1000.0,
				"success_rate": metrics["quality"]["overall"]
			}

			# Add metrics
			metadata["metrics"] = {
				"frames_processed": metrics.get("frames_processed", _frames_processed),
				"total_playtime_seconds": metrics.get("total_playtime_seconds", _total_time - warmup_seconds),
				"stuck_ratio": metrics.get("stuck_ratio", 1.0),
				"coverage_estimate": metrics.get("coverage_estimate", 0.0),
				"interaction_attempts": metrics.get("interaction_attempts", 0),
				"jump_attempts": metrics.get("jump_attempts", 0),
				"movement_distance": metrics.get("movement_distance", 0.0),
				"positions_visited": metrics.get("positions_visited", 0),
				"distance_traveled": metrics.get("movement_distance", 0.0),
				"unique_positions_visited": metrics.get("positions_visited", 0),
				"coverage_percentage": metrics.get("coverage_estimate", 0.0),
				"objects_interacted": metrics.get("interaction_attempts", 0),
				"stuck_episodes": metrics.get("stuck_frames", 0),
				"stuck_total_seconds": metrics.get("stuck_frames", 0) / max(frame_rate, 1.0),
				"physics": metrics.get("physics", _collect_physics_metrics()),
				"water": metrics.get("water", _collect_water_metrics())
			}

			metadata["frames"]["count"] = _frame_index

			# Write updated metadata
			var out_file := FileAccess.open(meta_path, FileAccess.WRITE)
			if out_file:
				out_file.store_string(JSON.stringify(metadata, "  "))
				out_file.close()

	print("[FabPlaytest] Episode finalized: %s" % _episode_id)

#endregion

func _exit_tree() -> void:
	if _tcp:
		_tcp.disconnect_from_host()

	# Ensure files are closed
	if _actions_file:
		_actions_file.close()
	if _states_file:
		_states_file.close()
	if _events_file:
		_events_file.close()
	if _poses_file:
		_poses_file.close()
