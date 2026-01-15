@tool
class_name TerrainManager
extends Node3D
## Manages chunked terrain with LOD system.
## Handles chunk loading, LOD transitions, and frustum culling.

const TerrainChunkClass := preload("res://scripts/terrain/TerrainChunk.gd")
const TerrainDataClass := preload("res://scripts/terrain/TerrainData.gd")

signal terrain_loaded
signal chunk_lod_changed(chunk: MeshInstance3D, old_lod: int, new_lod: int)

@export var terrain_data: Resource:  # TerrainData
	set(value):
		terrain_data = value
		if is_inside_tree():
			_rebuild_terrain()

@export_group("LOD Settings")
@export var lod_distances: PackedFloat32Array = PackedFloat32Array([50.0, 100.0, 200.0, 400.0])
@export var update_interval: float = 0.1  ## Seconds between LOD updates
@export var enable_frustum_culling: bool = true

@export_group("Performance")
@export var max_chunks_per_frame: int = 4  ## Max chunks to generate per frame
@export var async_generation: bool = true

@export_group("Debug")
@export var show_chunk_bounds: bool = false
@export var show_lod_colors: bool = false

var _chunks: Dictionary = {}  ## Vector2i -> TerrainChunk
var _chunk_grid_size: Vector2i = Vector2i.ZERO
var _terrain_material: ShaderMaterial
var _camera: Camera3D
var _update_timer: float = 0.0
var _pending_chunks: Array[Vector2i] = []
var _generating_count: int = 0

# LOD debug colors
const LOD_COLORS: Array[Color] = [
	Color.GREEN,
	Color.YELLOW,
	Color.ORANGE,
	Color.RED
]


func _ready() -> void:
	if terrain_data:
		_rebuild_terrain()


func _process(delta: float) -> void:
	if Engine.is_editor_hint():
		return

	_update_timer += delta
	if _update_timer >= update_interval:
		_update_timer = 0.0
		_update_lods()
		_update_frustum_culling()

	_process_pending_chunks()


func _rebuild_terrain() -> void:
	## Clear and regenerate all terrain chunks.
	_clear_chunks()

	if terrain_data == null or terrain_data.heightmap == null:
		return

	_setup_material()
	_calculate_chunk_grid()
	_create_all_chunks()

	terrain_loaded.emit()


func _clear_chunks() -> void:
	for chunk: MeshInstance3D in _chunks.values():
		chunk.queue_free()
	_chunks.clear()
	_pending_chunks.clear()


func _setup_material() -> void:
	## Create and configure the terrain shader material.
	var shader: Shader = load("res://shaders/terrain_splatmap.gdshader") as Shader
	if shader == null:
		push_warning("TerrainManager: terrain_splatmap.gdshader not found")
		return

	_terrain_material = ShaderMaterial.new()
	_terrain_material.shader = shader

	# Set heightmap
	var hm_tex: ImageTexture = terrain_data.get_heightmap_texture()
	if hm_tex:
		_terrain_material.set_shader_parameter("heightmap", hm_tex)

	# Set splatmaps
	var splat_tex: ImageTexture = terrain_data.get_splatmap_texture()
	if splat_tex:
		_terrain_material.set_shader_parameter("splatmap", splat_tex)

	var splat_ext_tex: ImageTexture = terrain_data.get_splatmap_ext_texture()
	if splat_ext_tex:
		_terrain_material.set_shader_parameter("splatmap_ext", splat_ext_tex)

	# Set terrain textures
	_set_texture_arrays()

	# Set terrain dimensions
	_terrain_material.set_shader_parameter("terrain_size", terrain_data.terrain_size)
	_terrain_material.set_shader_parameter("height_scale", terrain_data.height_scale)

	# Set coverage maps
	var wetness: ImageTexture = terrain_data.get_wetness_texture()
	if wetness:
		_terrain_material.set_shader_parameter("wetness_map", wetness)

	var snow: ImageTexture = terrain_data.get_snow_texture()
	if snow:
		_terrain_material.set_shader_parameter("snow_map", snow)


func _set_texture_arrays() -> void:
	## Set individual terrain layer textures.
	var albedo_textures: Array = terrain_data.albedo_textures
	for i in range(mini(albedo_textures.size(), 8)):
		var tex: Texture2D = albedo_textures[i]
		if tex:
			_terrain_material.set_shader_parameter("albedo_%d" % i, tex)

	var normal_textures: Array = terrain_data.normal_textures
	for i in range(mini(normal_textures.size(), 8)):
		var tex: Texture2D = normal_textures[i]
		if tex:
			_terrain_material.set_shader_parameter("normal_%d" % i, tex)

	_terrain_material.set_shader_parameter("texture_scales", terrain_data.texture_scales)


func _calculate_chunk_grid() -> void:
	## Calculate how many chunks needed to cover terrain.
	var verts: int = terrain_data.chunk_size
	var heightmap: Image = terrain_data.heightmap

	# Calculate cell size in world units
	var terrain_size: Vector2 = terrain_data.terrain_size
	var cell_size: Vector2 = terrain_size / Vector2(
		heightmap.get_width(),
		heightmap.get_height()
	)

	var chunk_world_size: Vector2 = cell_size * (verts - 1)

	_chunk_grid_size = Vector2i(
		int(ceil(terrain_size.x / chunk_world_size.x)),
		int(ceil(terrain_size.y / chunk_world_size.y))
	)


func _create_all_chunks() -> void:
	## Create all terrain chunk instances.
	for y in range(_chunk_grid_size.y):
		for x in range(_chunk_grid_size.x):
			var coords := Vector2i(x, y)
			_pending_chunks.append(coords)


func _process_pending_chunks() -> void:
	## Process pending chunk creation (limited per frame).
	if _pending_chunks.is_empty():
		return

	var count: int = 0
	while not _pending_chunks.is_empty() and count < max_chunks_per_frame:
		if async_generation and _generating_count >= max_chunks_per_frame:
			break

		var coords: Vector2i = _pending_chunks.pop_front()
		_create_chunk(coords)
		count += 1


func _create_chunk(coords: Vector2i) -> MeshInstance3D:
	## Create a single terrain chunk.
	var chunk: MeshInstance3D = TerrainChunkClass.new()
	chunk.name = "Chunk_%d_%d" % [coords.x, coords.y]
	add_child(chunk)

	chunk.initialize(terrain_data, coords, terrain_data.chunk_size)
	chunk.set_terrain_material(_terrain_material)

	if async_generation:
		_generating_count += 1
		chunk.mesh_generation_completed.connect(
			func() -> void: _on_chunk_generated(chunk)
		)
		chunk.generate_mesh_async(0)
	else:
		chunk.generate_mesh(0)
		chunk.generate_collision_from_heightmap()

	_chunks[coords] = chunk
	return chunk


func _on_chunk_generated(chunk: MeshInstance3D) -> void:
	_generating_count -= 1

	# Generate collision for LOD 0 chunks
	if chunk.current_lod == 0:
		chunk.generate_collision_from_heightmap()


func _update_lods() -> void:
	## Update LOD levels based on camera distance.
	var vp: Viewport = get_viewport()
	_camera = vp.get_camera_3d() if vp else null
	if _camera == null:
		return

	var cam_pos: Vector3 = _camera.global_position

	for coords: Vector2i in _chunks:
		var chunk: MeshInstance3D = _chunks[coords]
		var chunk_size: Vector2 = chunk._chunk_size_world
		var height_scale: float = terrain_data.height_scale
		var chunk_center: Vector3 = chunk.global_position + Vector3(
			chunk_size.x * 0.5,
			height_scale * 0.5,
			chunk_size.y * 0.5
		)

		var distance: float = cam_pos.distance_to(chunk_center)
		var new_lod: int = _get_lod_for_distance(distance)

		if new_lod != chunk.current_lod:
			var old_lod: int = chunk.current_lod
			chunk.set_target_lod(new_lod)
			chunk_lod_changed.emit(chunk, old_lod, new_lod)

		# Debug LOD colors
		if show_lod_colors and chunk.mesh:
			var debug_mat := StandardMaterial3D.new()
			debug_mat.albedo_color = LOD_COLORS[clampi(chunk.current_lod, 0, LOD_COLORS.size() - 1)]
			chunk.material_override = debug_mat


func _get_lod_for_distance(distance: float) -> int:
	for i in range(lod_distances.size()):
		if distance < lod_distances[i]:
			return i
	return lod_distances.size()


func _update_frustum_culling() -> void:
	## Enable/disable chunks based on camera frustum.
	if not enable_frustum_culling or _camera == null:
		return

	var frustum: Array[Plane] = _camera.get_frustum()

	for coords: Vector2i in _chunks:
		var chunk: MeshInstance3D = _chunks[coords]
		var bounds: AABB = chunk.get_bounds()

		# Transform bounds to global space
		bounds.position += global_position

		var is_visible: bool = _is_aabb_in_frustum(bounds, frustum)
		chunk.visible = is_visible


func _is_aabb_in_frustum(aabb: AABB, planes: Array[Plane]) -> bool:
	## Check if AABB intersects with view frustum.
	for plane: Plane in planes:
		var corner := Vector3(
			aabb.position.x if plane.normal.x > 0 else aabb.end.x,
			aabb.position.y if plane.normal.y > 0 else aabb.end.y,
			aabb.position.z if plane.normal.z > 0 else aabb.end.z
		)
		if plane.distance_to(corner) < 0:
			return false
	return true


func get_height_at(world_pos: Vector3) -> float:
	## Get terrain height at world XZ position.
	if terrain_data == null:
		return 0.0

	var local_pos: Vector3 = world_pos - global_position
	return terrain_data.get_world_height_at(Vector2(local_pos.x, local_pos.z))


func get_normal_at(world_pos: Vector3) -> Vector3:
	## Get terrain normal at world XZ position.
	if terrain_data == null:
		return Vector3.UP

	var local_pos: Vector3 = world_pos - global_position
	var terrain_size: Vector2 = terrain_data.terrain_size
	var uv: Vector2 = Vector2(local_pos.x, local_pos.z) / terrain_size
	return terrain_data.get_normal_at_uv(uv)


func get_chunk_at(world_pos: Vector3) -> MeshInstance3D:
	## Get the chunk containing the given world position.
	if terrain_data == null:
		return null

	var local_pos: Vector3 = world_pos - global_position
	var chunk_world_size: Vector2 = terrain_data.terrain_size / Vector2(_chunk_grid_size)

	var coords := Vector2i(
		int(local_pos.x / chunk_world_size.x),
		int(local_pos.z / chunk_world_size.y)
	)

	return _chunks.get(coords)


func set_lod_distances(distances: PackedFloat32Array) -> void:
	lod_distances = distances


func force_lod(lod: int) -> void:
	## Force all chunks to specific LOD (for debugging).
	for coords: Vector2i in _chunks:
		var chunk: MeshInstance3D = _chunks[coords]
		chunk.set_target_lod(lod)


func refresh_material() -> void:
	## Refresh material after terrain data changes.
	_setup_material()
	for coords: Vector2i in _chunks:
		var chunk: MeshInstance3D = _chunks[coords]
		chunk.set_terrain_material(_terrain_material)
