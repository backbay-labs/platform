@tool
extends Node3D
class_name TerraformLoader
## Loads terraform world build outputs into Godot using Terrain3D.
##
## This script loads heightmaps, splatmaps, and scatter placements
## from a terraform build directory and configures a Terrain3D terrain.

## Path to terraform build directory (contains manifest.json)
@export_dir var build_path: String = ""

## Whether to load terrain on ready
@export var auto_load: bool = true

## Reference to Terrain3D node (auto-created if not provided)
@export var terrain: Terrain3D

## Terrain3D storage for height/splat data
var terrain_storage: Terrain3DStorage

## Loaded manifest data
var manifest: Dictionary = {}

## Loaded scatter placements
var scatter_manifest: Dictionary = {}

signal load_started()
signal load_progress(stage: String, progress: float)
signal load_completed(success: bool)


func _ready() -> void:
	if auto_load and not build_path.is_empty():
		load_terraform_world()


func load_terraform_world() -> bool:
	"""Load terraform world from build directory."""
	emit_signal("load_started")

	# Validate build path
	if build_path.is_empty():
		push_error("TerraformLoader: build_path is empty")
		emit_signal("load_completed", false)
		return false

	var manifest_path = build_path.path_join("manifest.json")
	if not FileAccess.file_exists(manifest_path):
		push_error("TerraformLoader: manifest.json not found at %s" % manifest_path)
		emit_signal("load_completed", false)
		return false

	# Load manifest
	emit_signal("load_progress", "loading_manifest", 0.0)
	if not _load_manifest(manifest_path):
		emit_signal("load_completed", false)
		return false

	# Create or get Terrain3D
	emit_signal("load_progress", "creating_terrain", 0.1)
	if not _setup_terrain():
		emit_signal("load_completed", false)
		return false

	# Load heightmaps
	emit_signal("load_progress", "loading_heightmaps", 0.2)
	if not _load_heightmaps():
		emit_signal("load_completed", false)
		return false

	# Load splatmaps
	emit_signal("load_progress", "loading_splatmaps", 0.5)
	if not _load_splatmaps():
		emit_signal("load_completed", false)
		return false

	# Load scatter
	emit_signal("load_progress", "loading_scatter", 0.7)
	_load_scatter()

	# Finalize
	emit_signal("load_progress", "finalizing", 0.9)
	_finalize_terrain()

	emit_signal("load_progress", "complete", 1.0)
	emit_signal("load_completed", true)

	print("TerraformLoader: World loaded successfully - %s" % manifest.get("world_id", "unknown"))
	return true


func _load_manifest(path: String) -> bool:
	"""Load and parse manifest.json."""
	var file = FileAccess.open(path, FileAccess.READ)
	if not file:
		push_error("TerraformLoader: Failed to open manifest.json")
		return false

	var json = JSON.new()
	var error = json.parse(file.get_as_text())
	file.close()

	if error != OK:
		push_error("TerraformLoader: Failed to parse manifest.json - %s" % json.get_error_message())
		return false

	manifest = json.data

	# Validate required fields
	if not manifest.has("terrain"):
		push_error("TerraformLoader: manifest missing terrain configuration")
		return false

	return true


func _setup_terrain() -> bool:
	"""Create or configure Terrain3D node."""
	if terrain == null:
		terrain = Terrain3D.new()
		terrain.name = "Terrain3D"
		add_child(terrain)
		terrain.owner = get_tree().edited_scene_root if Engine.is_editor_hint() else self

	# Create storage
	terrain_storage = Terrain3DStorage.new()
	terrain.storage = terrain_storage

	# Configure terrain size from manifest
	var terrain_config = manifest.get("terrain", {})
	var extent = terrain_config.get("extent_m", [1024, 1024])
	var height_range = terrain_config.get("height_range_m", [-50, 500])

	# Set terrain properties
	terrain_storage.set_height_range(height_range[0], height_range[1])

	return true


func _load_heightmaps() -> bool:
	"""Load heightmap tiles into Terrain3D."""
	var terrain_config = manifest.get("terrain", {})
	var tile_count = terrain_config.get("tile_count", [1, 1])
	var tile_size = terrain_config.get("tile_size_px", 1024)
	var height_range = terrain_config.get("height_range_m", [-50, 500])

	var height_dir = build_path.path_join("height")

	for ty in range(tile_count[1]):
		for tx in range(tile_count[0]):
			var tile_path = height_dir.path_join("tile_%d_%d.r16" % [tx, ty])

			if not FileAccess.file_exists(tile_path):
				# Try other formats
				tile_path = height_dir.path_join("tile_%d_%d.png" % [tx, ty])
				if not FileAccess.file_exists(tile_path):
					push_warning("TerraformLoader: Heightmap tile not found: %s" % tile_path)
					continue

			var heightmap = _load_heightmap_tile(tile_path, tile_size, height_range)
			if heightmap:
				# Add to Terrain3D at correct region
				var region_pos = Vector2i(tx, ty)
				terrain_storage.add_region(Vector3(tx * tile_size, 0, ty * tile_size))
				# Note: Actual Terrain3D API may differ - this is a reference implementation

	return true


func _load_heightmap_tile(path: String, size: int, height_range: Array) -> Image:
	"""Load a single heightmap tile."""
	var image: Image

	if path.ends_with(".r16"):
		# Load raw 16-bit heightmap
		var file = FileAccess.open(path, FileAccess.READ)
		if not file:
			push_error("TerraformLoader: Failed to open %s" % path)
			return null

		var data = file.get_buffer(size * size * 2)
		file.close()

		image = Image.create(size, size, false, Image.FORMAT_R16)
		# Copy data to image - this is simplified, actual implementation
		# would properly handle byte order and scaling

	elif path.ends_with(".png"):
		image = Image.load_from_file(path)
	else:
		push_error("TerraformLoader: Unsupported heightmap format: %s" % path)
		return null

	return image


func _load_splatmaps() -> bool:
	"""Load splatmap layers into Terrain3D."""
	var splat_dir = build_path.path_join("splat")

	var idx = 0
	while true:
		var splat_path = splat_dir.path_join("splat_%d.png" % idx)
		if not FileAccess.file_exists(splat_path):
			break

		var image = Image.load_from_file(splat_path)
		if image:
			# Add splatmap to Terrain3D
			# Actual API depends on Terrain3D version
			pass

		idx += 1

	print("TerraformLoader: Loaded %d splatmaps" % idx)
	return true


func _load_scatter() -> void:
	"""Load scatter placements and create MultiMeshInstances."""
	var scatter_path = build_path.path_join("scatter/scatter.json")

	if not FileAccess.file_exists(scatter_path):
		print("TerraformLoader: No scatter manifest found")
		return

	var file = FileAccess.open(scatter_path, FileAccess.READ)
	if not file:
		return

	var json = JSON.new()
	if json.parse(file.get_as_text()) != OK:
		push_warning("TerraformLoader: Failed to parse scatter.json")
		return

	scatter_manifest = json.data
	file.close()

	if not scatter_manifest.get("enabled", false):
		return

	var placements = scatter_manifest.get("placements", [])
	var prefab_counts = scatter_manifest.get("prefab_counts", {})

	print("TerraformLoader: Loaded scatter manifest with %d placements" % placements.size())

	# Group placements by prefab for MultiMeshInstance3D
	var by_prefab: Dictionary = {}
	for placement in placements:
		var prefab = placement.get("prefab", "")
		if not by_prefab.has(prefab):
			by_prefab[prefab] = []
		by_prefab[prefab].append(placement)

	# Create MultiMeshInstance3D for each prefab
	var scatter_root = Node3D.new()
	scatter_root.name = "Scatter"
	add_child(scatter_root)

	for prefab_path in by_prefab:
		_create_scatter_instances(scatter_root, prefab_path, by_prefab[prefab_path])


func _create_scatter_instances(parent: Node3D, prefab_path: String, placements: Array) -> void:
	"""Create MultiMeshInstance3D for a prefab's placements."""
	if placements.is_empty():
		return

	# Load prefab mesh
	var prefab = load(prefab_path)
	if not prefab:
		push_warning("TerraformLoader: Failed to load scatter prefab: %s" % prefab_path)
		return

	var mesh: Mesh
	if prefab is PackedScene:
		var instance = prefab.instantiate()
		if instance is MeshInstance3D:
			mesh = instance.mesh
		instance.queue_free()
	elif prefab is Mesh:
		mesh = prefab

	if not mesh:
		push_warning("TerraformLoader: No mesh found in prefab: %s" % prefab_path)
		return

	# Create MultiMesh
	var multi_mesh = MultiMesh.new()
	multi_mesh.mesh = mesh
	multi_mesh.transform_format = MultiMesh.TRANSFORM_3D
	multi_mesh.instance_count = placements.size()

	# Set transforms
	for i in range(placements.size()):
		var p = placements[i]
		var pos = Vector3(p.get("x", 0), p.get("y", 0), p.get("z", 0))
		var scale_val = p.get("scale", 1.0)
		var rot_y = p.get("rotation_y", 0.0)

		var transform = Transform3D()
		transform = transform.rotated(Vector3.UP, deg_to_rad(rot_y))
		transform = transform.scaled(Vector3.ONE * scale_val)
		transform.origin = pos

		multi_mesh.set_instance_transform(i, transform)

	# Create instance node
	var mmi = MultiMeshInstance3D.new()
	mmi.name = prefab_path.get_file().get_basename()
	mmi.multimesh = multi_mesh
	parent.add_child(mmi)
	mmi.owner = get_tree().edited_scene_root if Engine.is_editor_hint() else parent


func _finalize_terrain() -> void:
	"""Finalize terrain setup."""
	if terrain and terrain_storage:
		# Force update
		terrain.update_gizmos()

	# Add spawn point if defined
	_create_spawn_point()


func _create_spawn_point() -> void:
	"""Create player spawn point marker."""
	var spawn = Node3D.new()
	spawn.name = "SPAWN_PLAYER"

	# Position at center of terrain, slightly above ground
	var terrain_config = manifest.get("terrain", {})
	var extent = terrain_config.get("extent_m", [1024, 1024])
	spawn.position = Vector3(extent[0] / 2.0, 2.0, extent[1] / 2.0)

	add_child(spawn)
	spawn.owner = get_tree().edited_scene_root if Engine.is_editor_hint() else self


## Get world ID from manifest
func get_world_id() -> String:
	return manifest.get("world_id", "")


## Get build ID from manifest
func get_build_id() -> String:
	return manifest.get("build_id", "")


## Get terrain extent in meters
func get_extent() -> Vector2:
	var terrain_config = manifest.get("terrain", {})
	var extent = terrain_config.get("extent_m", [1024, 1024])
	return Vector2(extent[0], extent[1])
