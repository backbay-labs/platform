class_name TerrainChunk
extends MeshInstance3D
## A single chunk of terrain with LOD support.
## Generates mesh from heightmap data at specified LOD level.

const TerrainDataClass := preload("res://scripts/terrain/TerrainData.gd")

signal mesh_generation_completed

var chunk_coords: Vector2i  ## Grid coordinates of this chunk
var current_lod: int = 0
var target_lod: int = 0

var _terrain_data: Resource  # TerrainData
var _chunk_origin: Vector2 = Vector2.ZERO  ## World XZ origin
var _chunk_size_world: Vector2 = Vector2.ZERO  ## World size
var _vertices_per_edge: int = 33  ## Must be 2^n + 1
var _collision_body: StaticBody3D
var _collision_shape: CollisionShape3D
var _is_generating: bool = false
var _pending_lod: int = -1


func initialize(data: Resource, coords: Vector2i, vertices: int = 33) -> void:
	_terrain_data = data
	chunk_coords = coords
	_vertices_per_edge = vertices

	var terrain_size: Vector2 = data.terrain_size
	var hm: Image = data.heightmap

	var cell_size: Vector2 = terrain_size / Vector2(
		hm.get_width() if hm else 256,
		hm.get_height() if hm else 256
	)

	_chunk_size_world = cell_size * (vertices - 1)
	_chunk_origin = Vector2(coords.x, coords.y) * _chunk_size_world

	position = Vector3(_chunk_origin.x, data.height_offset, _chunk_origin.y)


func set_target_lod(lod: int) -> void:
	var max_lod: int = _terrain_data.lod_levels - 1 if _terrain_data else 3
	target_lod = clampi(lod, 0, max_lod)
	if target_lod != current_lod:
		_request_lod_update()


func _request_lod_update() -> void:
	if _is_generating:
		_pending_lod = target_lod
		return

	generate_mesh_async(target_lod)


func generate_mesh(lod: int) -> void:
	## Synchronously generate terrain mesh at given LOD level.
	if _terrain_data == null or _terrain_data.heightmap == null:
		push_warning("TerrainChunk: No terrain data")
		return

	var step: int = 1 << lod  ## LOD 0 = 1, LOD 1 = 2, LOD 2 = 4, etc.
	var verts: int = (_vertices_per_edge - 1) / step + 1

	var surface_tool := SurfaceTool.new()
	surface_tool.begin(Mesh.PRIMITIVE_TRIANGLES)

	var heightmap: Image = _terrain_data.heightmap
	var hm_width: int = heightmap.get_width()
	var hm_height: int = heightmap.get_height()

	var terrain_size: Vector2 = _terrain_data.terrain_size
	var height_scale: float = _terrain_data.height_scale

	# Calculate UV range for this chunk
	var uv_start: Vector2 = _chunk_origin / terrain_size
	var uv_size: Vector2 = _chunk_size_world / terrain_size

	# Generate vertices
	var vertices: PackedVector3Array = []
	var uvs: PackedVector2Array = []
	var normals: PackedVector3Array = []

	for z in range(verts):
		for x in range(verts):
			var local_x: float = float(x * step) / (_vertices_per_edge - 1) * _chunk_size_world.x
			var local_z: float = float(z * step) / (_vertices_per_edge - 1) * _chunk_size_world.y

			var uv: Vector2 = uv_start + Vector2(
				float(x * step) / (_vertices_per_edge - 1),
				float(z * step) / (_vertices_per_edge - 1)
			) * uv_size

			# Sample heightmap
			var hm_x: int = int(clampf(uv.x, 0.0, 1.0) * (hm_width - 1))
			var hm_y: int = int(clampf(uv.y, 0.0, 1.0) * (hm_height - 1))
			var h: float = heightmap.get_pixel(hm_x, hm_y).r * height_scale

			vertices.append(Vector3(local_x, h, local_z))
			uvs.append(uv)
			normals.append(_terrain_data.get_normal_at_uv(uv))

	# Generate triangles
	for z in range(verts - 1):
		for x in range(verts - 1):
			var i: int = z * verts + x
			var i_r: int = i + 1
			var i_b: int = i + verts
			var i_br: int = i_b + 1

			# First triangle
			surface_tool.set_uv(uvs[i])
			surface_tool.set_normal(normals[i])
			surface_tool.add_vertex(vertices[i])

			surface_tool.set_uv(uvs[i_b])
			surface_tool.set_normal(normals[i_b])
			surface_tool.add_vertex(vertices[i_b])

			surface_tool.set_uv(uvs[i_r])
			surface_tool.set_normal(normals[i_r])
			surface_tool.add_vertex(vertices[i_r])

			# Second triangle
			surface_tool.set_uv(uvs[i_r])
			surface_tool.set_normal(normals[i_r])
			surface_tool.add_vertex(vertices[i_r])

			surface_tool.set_uv(uvs[i_b])
			surface_tool.set_normal(normals[i_b])
			surface_tool.add_vertex(vertices[i_b])

			surface_tool.set_uv(uvs[i_br])
			surface_tool.set_normal(normals[i_br])
			surface_tool.add_vertex(vertices[i_br])

	surface_tool.generate_tangents()
	mesh = surface_tool.commit()
	current_lod = lod


func generate_mesh_async(lod: int) -> void:
	## Asynchronously generate mesh using WorkerThreadPool.
	if _is_generating:
		_pending_lod = lod
		return

	_is_generating = true

	# For simplicity, using call_deferred for now
	# In production, use WorkerThreadPool.add_task()
	call_deferred("_generate_mesh_deferred", lod)


func _generate_mesh_deferred(lod: int) -> void:
	generate_mesh(lod)
	_is_generating = false
	mesh_generation_completed.emit()

	if _pending_lod >= 0 and _pending_lod != current_lod:
		var next_lod: int = _pending_lod
		_pending_lod = -1
		generate_mesh_async(next_lod)


func generate_collision() -> void:
	## Generate collision mesh for this chunk (uses LOD 0 for accuracy).
	if mesh == null:
		return

	if _collision_body == null:
		_collision_body = StaticBody3D.new()
		_collision_shape = CollisionShape3D.new()
		_collision_body.add_child(_collision_shape)
		add_child(_collision_body)

	# Use a lower detail mesh for collision to save memory
	var collision_mesh: ConcavePolygonShape3D = mesh.create_trimesh_shape()
	_collision_shape.shape = collision_mesh


func generate_collision_from_heightmap() -> void:
	## Generate optimized heightmap collision using HeightMapShape3D.
	if _terrain_data == null or _terrain_data.heightmap == null:
		return

	if _collision_body == null:
		_collision_body = StaticBody3D.new()
		_collision_shape = CollisionShape3D.new()
		_collision_body.add_child(_collision_shape)
		add_child(_collision_body)

	var heightmap: Image = _terrain_data.heightmap
	var shape := HeightMapShape3D.new()

	# HeightMapShape3D requires power of 2 + 1 size
	var size: int = mini(_vertices_per_edge, 33)
	shape.map_width = size
	shape.map_depth = size

	var map_data := PackedFloat32Array()
	map_data.resize(size * size)

	var terrain_size: Vector2 = _terrain_data.terrain_size
	var uv_start: Vector2 = _chunk_origin / terrain_size
	var uv_size: Vector2 = _chunk_size_world / terrain_size

	for z in range(size):
		for x in range(size):
			var uv: Vector2 = uv_start + Vector2(
				float(x) / (size - 1),
				float(z) / (size - 1)
			) * uv_size
			var h: float = _terrain_data.get_height_at_uv(uv) * _terrain_data.height_scale
			map_data[z * size + x] = h

	shape.map_data = map_data

	_collision_shape.shape = shape
	_collision_body.position = Vector3(
		_chunk_size_world.x * 0.5,
		0,
		_chunk_size_world.y * 0.5
	)
	_collision_body.scale = Vector3(
		_chunk_size_world.x / (size - 1),
		1.0,
		_chunk_size_world.y / (size - 1)
	)


func get_bounds() -> AABB:
	## Get world-space bounds of this chunk.
	var offset: float = _terrain_data.height_offset if _terrain_data else 0.0
	var scale: float = _terrain_data.height_scale if _terrain_data else 64.0
	var min_pos := Vector3(_chunk_origin.x, offset, _chunk_origin.y)
	var max_pos := min_pos + Vector3(
		_chunk_size_world.x,
		scale,
		_chunk_size_world.y
	)
	return AABB(min_pos, max_pos - min_pos)


func set_terrain_material(mat: Material) -> void:
	material_override = mat
