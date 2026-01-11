extends Node
class_name EpisodeTelemetry
## Captures episode telemetry for EpisodeTrace format.
## Attach to root node or autoload for global access.

signal episode_started(episode_id: String)
signal episode_ended(episode_id: String, outcome: String)
signal frame_captured(frame_id: int)

# Configuration
@export var enabled: bool = true
@export var capture_fps: float = 10.0
@export var capture_resolution: Vector2i = Vector2i(640, 480)
@export var capture_rgb: bool = true
@export var capture_depth: bool = true
@export var capture_segmentation: bool = false
@export var output_base_dir: String = "user://episodes"

# Episode state
var episode_id: String = ""
var episode_started_at: String = ""
var episode_start_time: float = 0.0
var frame_id: int = 0
var timeline: Array = []
var gates: Array = []
var statistics: Dictionary = {}

# Internal
var _capture_timer: float = 0.0
var _capture_interval: float = 0.1
var _output_dir: String = ""
var _player: Node3D = null
var _physics_server: PhysicsDirectSpaceState3D = null
var _is_recording: bool = false

# Tracked metrics
var _total_distance: float = 0.0
var _last_position: Vector3 = Vector3.ZERO
var _total_contacts: int = 0
var _physics_anomalies: int = 0
var _total_reward: float = 0.0
var _visited_cells: Dictionary = {}  # For area exploration


func _ready() -> void:
	_capture_interval = 1.0 / capture_fps

	# Find player
	await get_tree().process_frame
	_find_player()


func _find_player() -> void:
	# Look for common player node names
	var candidates = ["Player", "PlayerController", "FPSController", "Character"]
	for name in candidates:
		var node = get_tree().root.find_child(name, true, false)
		if node and node is Node3D:
			_player = node
			_last_position = _player.global_position
			break

	if not _player:
		push_warning("EpisodeTelemetry: Could not find player node")


func _physics_process(delta: float) -> void:
	if not _is_recording or not enabled:
		return

	_capture_timer += delta

	if _capture_timer >= _capture_interval:
		_capture_timer = 0.0
		_capture_frame()


func start_episode(world_id: String = "", agent_type: String = "scripted") -> String:
	"""Start recording a new episode."""
	if _is_recording:
		push_warning("Episode already in progress, ending previous")
		end_episode("aborted")

	# Generate episode ID
	var now = Time.get_datetime_dict_from_system()
	var hash_part = str(randi()).sha256_text().substr(0, 8)
	episode_id = "ep_%04d%02d%02d_%02d%02d%02d_%s" % [
		now.year, now.month, now.day,
		now.hour, now.minute, now.second,
		hash_part
	]

	episode_started_at = Time.get_datetime_string_from_system(true)
	episode_start_time = Time.get_ticks_msec() / 1000.0

	# Setup output directory
	_output_dir = output_base_dir.path_join(episode_id)
	DirAccess.make_dir_recursive_absolute(_output_dir)
	DirAccess.make_dir_recursive_absolute(_output_dir.path_join("frames"))

	# Reset state
	frame_id = 0
	timeline = []
	gates = []
	statistics = {}
	_total_distance = 0.0
	_total_contacts = 0
	_physics_anomalies = 0
	_total_reward = 0.0
	_visited_cells.clear()
	_capture_timer = 0.0

	if _player:
		_last_position = _player.global_position

	_is_recording = true
	episode_started.emit(episode_id)

	print("[EpisodeTelemetry] Started episode: ", episode_id)
	return episode_id


func end_episode(outcome: String = "completed", exit_reason: String = "") -> Dictionary:
	"""End the current episode and save trace."""
	if not _is_recording:
		push_warning("No episode in progress")
		return {}

	_is_recording = false

	var ended_at = Time.get_datetime_string_from_system(true)
	var duration = Time.get_ticks_msec() / 1000.0 - episode_start_time

	# Compute final statistics
	_compute_statistics()

	# Build trace
	var trace = {
		"schema_version": "1.0",
		"episode": {
			"id": episode_id,
			"started_at": episode_started_at,
			"ended_at": ended_at,
			"duration_s": duration,
			"outcome": outcome,
			"exit_reason": exit_reason
		},
		"world": _get_world_info(),
		"agent": _get_agent_info(),
		"capture": {
			"enabled": enabled,
			"fps": capture_fps,
			"resolution": [capture_resolution.x, capture_resolution.y],
			"rgb": capture_rgb,
			"depth": capture_depth,
			"segmentation": capture_segmentation
		},
		"timeline": timeline,
		"gates": gates,
		"statistics": statistics,
		"metadata": _get_metadata()
	}

	# Save trace
	var trace_path = _output_dir.path_join("trace.json")
	var file = FileAccess.open(trace_path, FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify(trace, "\t"))
		file.close()
		print("[EpisodeTelemetry] Saved trace: ", trace_path)

	episode_ended.emit(episode_id, outcome)

	var result = {
		"episode_id": episode_id,
		"output_dir": _output_dir,
		"trace_path": trace_path,
		"duration_s": duration,
		"frame_count": frame_id
	}

	episode_id = ""
	return result


func _capture_frame() -> void:
	"""Capture a single frame of telemetry."""
	var t = Time.get_ticks_msec() / 1000.0 - episode_start_time

	var frame_data: Dictionary = {
		"t": t,
		"frame_id": frame_id
	}

	# Observation
	var observation: Dictionary = {}

	# Capture RGB
	if capture_rgb:
		var rgb_path = _capture_viewport_rgb()
		if rgb_path:
			observation["rgb"] = "frames/" + rgb_path.get_file()

	# Capture depth (requires depth texture setup)
	if capture_depth:
		var depth_path = _capture_depth()
		if depth_path:
			observation["depth"] = "frames/" + depth_path.get_file()

	# Capture pose
	if _player:
		var pos = _player.global_position
		var rot = _player.global_transform.basis.get_rotation_quaternion()
		var vel = Vector3.ZERO
		var ang_vel = Vector3.ZERO

		if _player is CharacterBody3D:
			vel = _player.velocity
		elif _player is RigidBody3D:
			vel = _player.linear_velocity
			ang_vel = _player.angular_velocity

		observation["pose"] = {
			"position": [pos.x, pos.y, pos.z],
			"rotation": [rot.w, rot.x, rot.y, rot.z],
			"velocity": [vel.x, vel.y, vel.z],
			"angular_velocity": [ang_vel.x, ang_vel.y, ang_vel.z]
		}

		# Track distance
		_total_distance += pos.distance_to(_last_position)
		_last_position = pos

		# Track area explored (grid cells)
		var cell_key = "%d_%d" % [int(pos.x / 10), int(pos.z / 10)]
		_visited_cells[cell_key] = true

	frame_data["observation"] = observation

	# Physics state
	var physics_data = _capture_physics()
	if physics_data:
		frame_data["physics"] = physics_data

	timeline.append(frame_data)
	frame_captured.emit(frame_id)
	frame_id += 1


func _capture_viewport_rgb() -> String:
	"""Capture RGB from viewport."""
	var viewport = get_viewport()
	if not viewport:
		return ""

	var img = viewport.get_texture().get_image()
	if not img:
		return ""

	# Resize if needed
	if img.get_size() != Vector2i(capture_resolution):
		img.resize(capture_resolution.x, capture_resolution.y, Image.INTERPOLATE_BILINEAR)

	var filename = "frame_%06d.png" % frame_id
	var path = _output_dir.path_join("frames").path_join(filename)
	img.save_png(path)

	return path


func _capture_depth() -> String:
	"""Capture depth buffer (requires custom depth material)."""
	# This requires a depth camera or shader setup
	# For now, return empty - implement based on your depth capture method
	return ""


func _capture_physics() -> Dictionary:
	"""Capture physics state."""
	var result: Dictionary = {}
	var contacts: Array = []
	var penetrations: Array = []
	var active_bodies: int = 0

	# Get physics space
	var space = get_viewport().world_3d.direct_space_state
	if not space:
		return result

	# Count active physics bodies and check for issues
	# This is a simplified version - full implementation would iterate all bodies

	# Check player contacts if using CharacterBody3D
	if _player and _player is CharacterBody3D:
		if _player.is_on_floor():
			contacts.append({
				"body_a": "player",
				"body_b": "floor",
				"position": [_player.global_position.x, _player.global_position.y, _player.global_position.z],
				"normal": [0, 1, 0],
				"impulse": 0.0
			})

		if _player.is_on_wall():
			contacts.append({
				"body_a": "player",
				"body_b": "wall",
				"position": [_player.global_position.x, _player.global_position.y, _player.global_position.z],
				"normal": [0, 0, 1],
				"impulse": 0.0
			})

	_total_contacts += contacts.size()

	result["contacts"] = contacts
	result["penetrations"] = penetrations
	result["active_bodies"] = active_bodies

	return result


func _get_world_info() -> Dictionary:
	"""Get world/scene information."""
	var scene = get_tree().current_scene
	var scene_path = scene.scene_file_path if scene else ""

	return {
		"world_id": scene.name if scene else "unknown",
		"manifest_hash": "",  # Would be filled by playtest runner
		"scene_path": scene_path
	}


func _get_agent_info() -> Dictionary:
	"""Get agent information."""
	return {
		"type": "scripted",  # Default, override via set_agent_info()
		"config": {},
		"seed": 0
	}


func _get_metadata() -> Dictionary:
	"""Get metadata about the environment."""
	return {
		"godot_version": Engine.get_version_info().string,
		"cyntra_version": "1.0.0",
		"platform": OS.get_name(),
		"gpu": RenderingServer.get_video_adapter_name()
	}


func _compute_statistics() -> void:
	"""Compute final episode statistics."""
	statistics = {
		"total_frames": frame_id,
		"total_actions": 0,  # Would track actions separately
		"total_contacts": _total_contacts,
		"distance_traveled_m": _total_distance,
		"area_explored_m2": _visited_cells.size() * 100.0,  # 10x10m cells
		"unique_objects_seen": 0,
		"physics_anomalies": _physics_anomalies,
		"reward_total": _total_reward,
		"reward_mean": _total_reward / max(1, frame_id)
	}


# Public API for external use

func record_action(action_type: String, params: Dictionary = {}, source: String = "agent") -> void:
	"""Record an action taken by the agent."""
	if not _is_recording or timeline.is_empty():
		return

	# Add to last frame
	timeline[-1]["action"] = {
		"type": action_type,
		"params": params,
		"source": source
	}


func record_event(event_type: String, data: Dictionary = {}) -> void:
	"""Record a game event."""
	if not _is_recording or timeline.is_empty():
		return

	if not timeline[-1].has("events"):
		timeline[-1]["events"] = []

	timeline[-1]["events"].append({
		"type": event_type,
		"data": data
	})


func record_reward(reward: float) -> void:
	"""Record a reward signal."""
	if not _is_recording or timeline.is_empty():
		return

	timeline[-1]["reward"] = reward
	_total_reward += reward


func add_gate_result(gate_id: String, result: String, score: float = 1.0, metrics: Dictionary = {}) -> void:
	"""Add a gate result to the episode."""
	gates.append({
		"gate_id": gate_id,
		"result": result,
		"score": score,
		"metrics": metrics
	})


func set_world_manifest(manifest_hash: String, build_id: String = "") -> void:
	"""Set world manifest info (called by playtest runner)."""
	# Store for later use in trace
	pass


func set_agent_info(agent_type: String, config: Dictionary = {}, checkpoint: String = "") -> void:
	"""Set agent information."""
	pass
