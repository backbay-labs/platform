class_name TerrainData
extends Resource
## Resource containing terrain heightmap and splatmap data.
## Used by TerrainManager to generate terrain chunks.

@export var heightmap: Image
@export var splatmap: Image  ## RGBA channels map to texture layers 0-3
@export var splatmap_ext: Image  ## Optional RGBA for layers 4-7

@export_group("Terrain Dimensions")
@export var terrain_size: Vector2 = Vector2(256.0, 256.0)  ## World units
@export var height_scale: float = 64.0  ## Max height in world units
@export var height_offset: float = 0.0  ## Y offset for the terrain

@export_group("Chunk Settings")
@export var chunk_size: int = 32  ## Vertices per chunk edge
@export var lod_levels: int = 4  ## Number of LOD levels (0 = full detail)

## Textures for splatting (up to 8 supported)
@export_group("Terrain Textures")
@export var albedo_textures: Array[Texture2D] = []
@export var normal_textures: Array[Texture2D] = []
@export var texture_scales: PackedFloat32Array = PackedFloat32Array([1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0])

## Coverage masks
@export_group("Coverage Masks")
@export var wetness_map: Image  ## R = wetness intensity
@export var snow_map: Image  ## R = snow coverage

var _heightmap_texture: ImageTexture
var _splatmap_texture: ImageTexture
var _splatmap_ext_texture: ImageTexture
var _wetness_texture: ImageTexture
var _snow_texture: ImageTexture


func get_heightmap_texture() -> ImageTexture:
	if _heightmap_texture == null and heightmap != null:
		_heightmap_texture = ImageTexture.create_from_image(heightmap)
	return _heightmap_texture


func get_splatmap_texture() -> ImageTexture:
	if _splatmap_texture == null and splatmap != null:
		_splatmap_texture = ImageTexture.create_from_image(splatmap)
	return _splatmap_texture


func get_splatmap_ext_texture() -> ImageTexture:
	if _splatmap_ext_texture == null and splatmap_ext != null:
		_splatmap_ext_texture = ImageTexture.create_from_image(splatmap_ext)
	return _splatmap_ext_texture


func get_wetness_texture() -> ImageTexture:
	if _wetness_texture == null and wetness_map != null:
		_wetness_texture = ImageTexture.create_from_image(wetness_map)
	return _wetness_texture


func get_snow_texture() -> ImageTexture:
	if _snow_texture == null and snow_map != null:
		_snow_texture = ImageTexture.create_from_image(snow_map)
	return _snow_texture


func get_height_at_uv(uv: Vector2) -> float:
	## Returns normalized height [0, 1] at given UV coordinate.
	if heightmap == null:
		return 0.0

	var x := int(clamp(uv.x, 0.0, 1.0) * (heightmap.get_width() - 1))
	var y := int(clamp(uv.y, 0.0, 1.0) * (heightmap.get_height() - 1))

	return heightmap.get_pixel(x, y).r


func get_world_height_at(world_pos: Vector2) -> float:
	## Returns world Y height at given XZ position.
	var uv := Vector2(
		world_pos.x / terrain_size.x,
		world_pos.y / terrain_size.y
	)
	return get_height_at_uv(uv) * height_scale + height_offset


func get_normal_at_uv(uv: Vector2) -> Vector3:
	## Compute normal from heightmap using central differences.
	if heightmap == null:
		return Vector3.UP

	var pixel_size := Vector2(1.0 / heightmap.get_width(), 1.0 / heightmap.get_height())

	var h_l := get_height_at_uv(uv + Vector2(-pixel_size.x, 0))
	var h_r := get_height_at_uv(uv + Vector2(pixel_size.x, 0))
	var h_d := get_height_at_uv(uv + Vector2(0, pixel_size.y))
	var h_u := get_height_at_uv(uv + Vector2(0, -pixel_size.y))

	var scale := height_scale / terrain_size.x * heightmap.get_width()
	var normal := Vector3(
		(h_l - h_r) * scale,
		2.0,
		(h_u - h_d) * scale
	)
	return normal.normalized()


func generate_normal_map() -> Image:
	## Generate a normal map image from the heightmap.
	if heightmap == null:
		return null

	var width := heightmap.get_width()
	var height := heightmap.get_height()
	var normal_img := Image.create(width, height, false, Image.FORMAT_RGB8)

	for y in range(height):
		for x in range(width):
			var uv := Vector2(float(x) / width, float(y) / height)
			var normal := get_normal_at_uv(uv)
			# Convert from [-1,1] to [0,1] range
			var color := Color(
				normal.x * 0.5 + 0.5,
				normal.z * 0.5 + 0.5,  # Swap Y/Z for tangent space
				normal.y * 0.5 + 0.5
			)
			normal_img.set_pixel(x, y, color)

	return normal_img


func invalidate_caches() -> void:
	## Call when heightmap or splatmap data changes.
	_heightmap_texture = null
	_splatmap_texture = null
	_splatmap_ext_texture = null
	_wetness_texture = null
	_snow_texture = null
