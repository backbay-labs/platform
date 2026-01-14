@tool
class_name TerrainImporter
extends EditorPlugin
## Editor plugin for importing heightmaps and creating terrain data resources.
## Provides tools for heightmap import, splatmap painting, and real-time preview.

const TerrainDataClass := preload("res://scripts/terrain/TerrainData.gd")
const TerrainManagerClass := preload("res://scripts/terrain/TerrainManager.gd")

const PLUGIN_NAME := "Terrain Importer"

var _import_dialog: FileDialog
var _terrain_dock: Control
var _current_terrain: Node3D
var _preview_enabled: bool = true


func _enter_tree() -> void:
	_setup_import_dialog()
	_setup_terrain_dock()
	var icon_path: String = "res://assets/icons/terrain_icon.svg"
	var icon: Texture2D = null
	if FileAccess.file_exists(icon_path):
		icon = load(icon_path) as Texture2D
	add_custom_type(
		"TerrainManager",
		"Node3D",
		TerrainManagerClass,
		icon
	)


func _exit_tree() -> void:
	remove_custom_type("TerrainManager")
	if _terrain_dock:
		remove_control_from_docks(_terrain_dock)
		_terrain_dock.queue_free()
	if _import_dialog:
		_import_dialog.queue_free()


func _setup_import_dialog() -> void:
	_import_dialog = FileDialog.new()
	_import_dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
	_import_dialog.access = FileDialog.ACCESS_RESOURCES
	_import_dialog.filters = PackedStringArray(["*.png ; PNG Images", "*.exr ; EXR Images"])
	_import_dialog.title = "Import Heightmap"
	_import_dialog.file_selected.connect(_on_heightmap_selected)
	EditorInterface.get_base_control().add_child(_import_dialog)


func _setup_terrain_dock() -> void:
	_terrain_dock = _create_terrain_dock()
	add_control_to_dock(EditorPlugin.DOCK_SLOT_RIGHT_UL, _terrain_dock)


func _create_terrain_dock() -> Control:
	var dock := VBoxContainer.new()
	dock.name = "Terrain"

	# Header
	var header := Label.new()
	header.text = "Terrain Tools"
	header.add_theme_font_size_override("font_size", 16)
	dock.add_child(header)

	dock.add_child(HSeparator.new())

	# Import section
	var import_section: VBoxContainer = _create_import_section()
	dock.add_child(import_section)

	dock.add_child(HSeparator.new())

	# Terrain settings section
	var settings_section: VBoxContainer = _create_settings_section()
	dock.add_child(settings_section)

	dock.add_child(HSeparator.new())

	# Splatmap tools section
	var splat_section: VBoxContainer = _create_splatmap_section()
	dock.add_child(splat_section)

	return dock


func _create_import_section() -> VBoxContainer:
	var section := VBoxContainer.new()

	var title := Label.new()
	title.text = "Import"
	section.add_child(title)

	var import_btn := Button.new()
	import_btn.text = "Import Heightmap..."
	import_btn.pressed.connect(_on_import_pressed)
	section.add_child(import_btn)

	var create_btn := Button.new()
	create_btn.text = "Create New Terrain"
	create_btn.pressed.connect(_on_create_terrain_pressed)
	section.add_child(create_btn)

	return section


func _create_settings_section() -> VBoxContainer:
	var section := VBoxContainer.new()

	var title := Label.new()
	title.text = "Terrain Settings"
	section.add_child(title)

	# Size controls
	var size_hbox := HBoxContainer.new()
	var size_label := Label.new()
	size_label.text = "Size:"
	size_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	size_hbox.add_child(size_label)

	var size_spin := SpinBox.new()
	size_spin.min_value = 64
	size_spin.max_value = 4096
	size_spin.value = 256
	size_spin.suffix = "m"
	size_hbox.add_child(size_spin)
	section.add_child(size_hbox)

	# Height scale controls
	var height_hbox := HBoxContainer.new()
	var height_label := Label.new()
	height_label.text = "Height:"
	height_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	height_hbox.add_child(height_label)

	var height_spin := SpinBox.new()
	height_spin.min_value = 1
	height_spin.max_value = 512
	height_spin.value = 64
	height_spin.suffix = "m"
	height_hbox.add_child(height_spin)
	section.add_child(height_hbox)

	# Chunk size
	var chunk_hbox := HBoxContainer.new()
	var chunk_label := Label.new()
	chunk_label.text = "Chunk Size:"
	chunk_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	chunk_hbox.add_child(chunk_label)

	var chunk_option := OptionButton.new()
	chunk_option.add_item("17x17", 17)
	chunk_option.add_item("33x33", 33)
	chunk_option.add_item("65x65", 65)
	chunk_option.select(1)
	chunk_hbox.add_child(chunk_option)
	section.add_child(chunk_hbox)

	# Preview toggle
	var preview_check := CheckBox.new()
	preview_check.text = "Real-time Preview"
	preview_check.button_pressed = true
	preview_check.toggled.connect(func(on: bool) -> void: _preview_enabled = on)
	section.add_child(preview_check)

	return section


func _create_splatmap_section() -> VBoxContainer:
	var section := VBoxContainer.new()

	var title := Label.new()
	title.text = "Texture Painting"
	section.add_child(title)

	# Layer selector
	var layer_hbox := HBoxContainer.new()
	var layer_label := Label.new()
	layer_label.text = "Layer:"
	layer_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	layer_hbox.add_child(layer_label)

	var layer_spin := SpinBox.new()
	layer_spin.min_value = 0
	layer_spin.max_value = 7
	layer_spin.value = 0
	layer_hbox.add_child(layer_spin)
	section.add_child(layer_hbox)

	# Brush size
	var brush_hbox := HBoxContainer.new()
	var brush_label := Label.new()
	brush_label.text = "Brush Size:"
	brush_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	brush_hbox.add_child(brush_label)

	var brush_slider := HSlider.new()
	brush_slider.min_value = 1
	brush_slider.max_value = 64
	brush_slider.value = 8
	brush_slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	brush_hbox.add_child(brush_slider)
	section.add_child(brush_hbox)

	# Brush strength
	var strength_hbox := HBoxContainer.new()
	var strength_label := Label.new()
	strength_label.text = "Strength:"
	strength_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	strength_hbox.add_child(strength_label)

	var strength_slider := HSlider.new()
	strength_slider.min_value = 0.0
	strength_slider.max_value = 1.0
	strength_slider.value = 0.5
	strength_slider.step = 0.05
	strength_slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	strength_hbox.add_child(strength_slider)
	section.add_child(strength_hbox)

	# Generate splatmap button
	var gen_splat_btn := Button.new()
	gen_splat_btn.text = "Auto-Generate Splatmap"
	gen_splat_btn.tooltip_text = "Generate splatmap based on slope and height"
	gen_splat_btn.pressed.connect(_on_generate_splatmap_pressed)
	section.add_child(gen_splat_btn)

	return section


func _on_import_pressed() -> void:
	_import_dialog.popup_centered(Vector2i(600, 400))


func _on_heightmap_selected(path: String) -> void:
	var image: Image = Image.load_from_file(path)
	if image == null:
		push_error("TerrainImporter: Failed to load image: " + path)
		return

	# Convert to single-channel float if needed
	if image.get_format() != Image.FORMAT_RF:
		image.convert(Image.FORMAT_RF)

	# Create terrain data resource
	var terrain_data: Resource = TerrainDataClass.new()
	terrain_data.heightmap = image
	terrain_data.terrain_size = Vector2(image.get_width(), image.get_height())

	# Generate empty splatmap (first layer full)
	var splat := Image.create(image.get_width(), image.get_height(), false, Image.FORMAT_RGBA8)
	splat.fill(Color(1, 0, 0, 0))  # Layer 0 = red channel = 1
	terrain_data.splatmap = splat

	# Save resource
	var save_path: String = path.get_basename() + "_terrain.tres"
	var err: Error = ResourceSaver.save(terrain_data, save_path)
	if err == OK:
		print("TerrainImporter: Saved terrain data to " + save_path)
		EditorInterface.get_resource_filesystem().scan()
	else:
		push_error("TerrainImporter: Failed to save terrain data")


func _on_create_terrain_pressed() -> void:
	# Create a new flat terrain
	var size: int = 256
	var heightmap := Image.create(size, size, false, Image.FORMAT_RF)
	heightmap.fill(Color(0.5, 0.5, 0.5, 1.0))  # Flat at 50% height

	var terrain_data: Resource = TerrainDataClass.new()
	terrain_data.heightmap = heightmap
	terrain_data.terrain_size = Vector2(size, size)

	var splat := Image.create(size, size, false, Image.FORMAT_RGBA8)
	splat.fill(Color(1, 0, 0, 0))
	terrain_data.splatmap = splat

	# Create terrain manager node
	var terrain: Node3D = TerrainManagerClass.new()
	terrain.name = "Terrain"
	terrain.terrain_data = terrain_data

	# Add to current scene
	var root: Node = EditorInterface.get_edited_scene_root()
	if root:
		root.add_child(terrain)
		terrain.owner = root
		print("TerrainImporter: Created new terrain")


func _on_generate_splatmap_pressed() -> void:
	if _current_terrain == null or _current_terrain.terrain_data == null:
		push_warning("TerrainImporter: No terrain selected")
		return

	_generate_auto_splatmap(_current_terrain.terrain_data)


func _generate_auto_splatmap(data: Resource) -> void:
	## Auto-generate splatmap based on slope and height.
	## Layer 0: Grass (flat areas)
	## Layer 1: Rock (steep slopes)
	## Layer 2: Dirt (mid slopes)
	## Layer 3: Sand (low height)

	if data.heightmap == null:
		return

	var width: int = data.heightmap.get_width()
	var height: int = data.heightmap.get_height()

	var splat := Image.create(width, height, false, Image.FORMAT_RGBA8)

	for y in range(height):
		for x in range(width):
			var uv := Vector2(float(x) / width, float(y) / height)

			# Get height and slope
			var h: float = data.get_height_at_uv(uv)
			var normal: Vector3 = data.get_normal_at_uv(uv)
			var slope: float = 1.0 - normal.y  # 0 = flat, 1 = vertical

			# Calculate layer weights
			var grass: float = 0.0
			var rock: float = 0.0
			var dirt: float = 0.0
			var sand: float = 0.0

			# Steep slopes get rock
			if slope > 0.5:
				rock = (slope - 0.5) * 2.0

			# Medium slopes get dirt
			if slope > 0.2 and slope < 0.7:
				dirt = 1.0 - absf(slope - 0.45) * 4.0
				dirt = maxf(dirt, 0.0)

			# Low areas get sand
			if h < 0.15:
				sand = 1.0 - h / 0.15

			# Flat areas get grass
			if slope < 0.4:
				grass = (0.4 - slope) * 2.5

			# Normalize
			var total: float = grass + rock + dirt + sand
			if total > 0.001:
				grass /= total
				rock /= total
				dirt /= total
				sand /= total
			else:
				grass = 1.0

			splat.set_pixel(x, y, Color(grass, rock, dirt, sand))

	data.splatmap = splat
	data.invalidate_caches()

	if _current_terrain:
		_current_terrain.refresh_material()

	print("TerrainImporter: Generated auto splatmap")


func _handles(object: Object) -> bool:
	return object is Node3D and object.get_script() == TerrainManagerClass


func _edit(object: Object) -> void:
	if object is Node3D and object.get_script() == TerrainManagerClass:
		_current_terrain = object
	else:
		_current_terrain = null


func _make_visible(visible: bool) -> void:
	if _terrain_dock:
		_terrain_dock.visible = visible
