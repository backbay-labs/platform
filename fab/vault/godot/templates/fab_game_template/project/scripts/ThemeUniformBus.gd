## ThemeUniformBus - Singleton for managing theme-based shader uniforms
##
## This autoload distributes theme palette and shape language settings to all
## registered materials. Connect to the theme_updated signal to react to changes.
##
## Usage:
##   # Register a material for theme updates
##   ThemeUniformBus.register_material(my_shader_material, "dominant")
##
##   # Listen for theme changes
##   ThemeUniformBus.theme_updated.connect(_on_theme_updated)
##
## Add to autoloads in project.godot:
##   [autoload]
##   ThemeUniformBus="*res://scripts/ThemeUniformBus.gd"
extends Node

## Emitted when theme data is updated from server
signal theme_updated(theme_data: Dictionary)

## Emitted when connection status changes
signal connection_status_changed(connected: bool)

## Current theme data
var current_theme: Dictionary = {}

## Registered materials: slot_name -> Array[ShaderMaterial]
var _material_registry: Dictionary = {}

## Theme palette colors (Color objects)
var palette: Dictionary = {
	"dominant": Color(0.18, 0.18, 0.18),
	"secondary": Color(0.31, 0.31, 0.31),
	"accent": Color(0.0, 1.0, 0.8),
	"danger": Color(0.75, 0.22, 0.17),
	"neutral": Color(0.5, 0.55, 0.55),
}

## Shape language parameters
var shape_language: Dictionary = {
	"geometry_softness": 0.5,
	"ornamentation_level": 0.3,
	"symmetry_preference": 0.5,
}

## Temperature bias (-1 cool, 0 neutral, 1 warm)
var temperature_bias: float = 0.0


func _ready() -> void:
	print("[ThemeUniformBus] Ready")


## Register a material to receive theme updates
## @param material: ShaderMaterial to update
## @param slot: Color slot name (dominant, secondary, accent, danger, neutral)
func register_material(material: ShaderMaterial, slot: String = "dominant") -> void:
	if slot not in _material_registry:
		_material_registry[slot] = []

	if material not in _material_registry[slot]:
		_material_registry[slot].append(material)
		# Apply current theme immediately
		_apply_to_material(material, slot)
		print("[ThemeUniformBus] Registered material for slot: ", slot)


## Unregister a material
func unregister_material(material: ShaderMaterial) -> void:
	for slot in _material_registry:
		if material in _material_registry[slot]:
			_material_registry[slot].erase(material)


## Apply a new theme configuration
## @param theme_data: Dictionary with palette, shape_language, etc.
func apply_theme(theme_data: Dictionary) -> void:
	current_theme = theme_data
	_parse_theme_data(theme_data)
	_update_all_materials()
	theme_updated.emit(theme_data)
	print("[ThemeUniformBus] Theme applied: ", theme_data.get("name", "unnamed"))


## Parse theme data into usable format
func _parse_theme_data(data: Dictionary) -> void:
	# Parse palette
	if data.has("palette"):
		var p = data["palette"]
		if p.has("dominant"):
			palette["dominant"] = _parse_color(p["dominant"])
		if p.has("secondary"):
			palette["secondary"] = _parse_color(p["secondary"])
		if p.has("accent"):
			palette["accent"] = _parse_color(p["accent"])
		if p.has("danger"):
			palette["danger"] = _parse_color(p["danger"])
		if p.has("neutral"):
			palette["neutral"] = _parse_color(p["neutral"])

		# Parse temperature
		var temp = p.get("temperature", "neutral")
		match temp:
			"warm":
				temperature_bias = 0.5
			"cool":
				temperature_bias = -0.5
			_:
				temperature_bias = 0.0

	# Parse shape language
	if data.has("shape_language"):
		var sl = data["shape_language"]
		shape_language["geometry_softness"] = sl.get("geometry_softness", 0.5)
		shape_language["ornamentation_level"] = sl.get("ornamentation_level", 0.3)
		shape_language["symmetry_preference"] = sl.get("symmetry_preference", 0.5)


## Parse a color from various formats
func _parse_color(color_data) -> Color:
	if color_data is String:
		# Hex string
		return Color.from_string(color_data, Color.WHITE)
	elif color_data is Dictionary:
		# Dict with "hex" key
		if color_data.has("hex"):
			return Color.from_string(color_data["hex"], Color.WHITE)
		# Dict with r,g,b keys
		if color_data.has("r"):
			return Color(
				color_data.get("r", 1.0),
				color_data.get("g", 1.0),
				color_data.get("b", 1.0)
			)
	elif color_data is Color:
		return color_data

	return Color.WHITE


## Update all registered materials
func _update_all_materials() -> void:
	for slot in _material_registry:
		for material in _material_registry[slot]:
			_apply_to_material(material, slot)


## Apply theme to a single material
func _apply_to_material(material: ShaderMaterial, slot: String) -> void:
	if not is_instance_valid(material):
		return

	# Set palette colors
	material.set_shader_parameter("dominant_color", palette["dominant"])
	material.set_shader_parameter("secondary_color", palette["secondary"])
	material.set_shader_parameter("accent_color", palette["accent"])
	material.set_shader_parameter("danger_color", palette["danger"])
	material.set_shader_parameter("neutral_color", palette["neutral"])

	# Set shape language
	material.set_shader_parameter("geometry_softness", shape_language["geometry_softness"])
	material.set_shader_parameter("ornamentation_level", shape_language["ornamentation_level"])
	material.set_shader_parameter("symmetry_preference", shape_language["symmetry_preference"])

	# Set temperature
	material.set_shader_parameter("temperature_bias", temperature_bias)

	# Set color slot index
	var slot_index = 0
	match slot:
		"dominant":
			slot_index = 0
		"secondary":
			slot_index = 1
		"accent":
			slot_index = 2
		"danger":
			slot_index = 3
		"neutral":
			slot_index = 4

	material.set_shader_parameter("color_slot", slot_index)


## Get the current theme ID
func get_theme_id() -> String:
	return current_theme.get("theme_id", "")


## Get the current theme name
func get_theme_name() -> String:
	return current_theme.get("name", "Default")


## Get a palette color by name
func get_palette_color(slot: String) -> Color:
	return palette.get(slot, Color.WHITE)


## Create a themed material from the base shader
func create_themed_material(slot: String = "dominant", theme_influence: float = 0.3) -> ShaderMaterial:
	var material = ShaderMaterial.new()
	material.shader = preload("res://shaders/theme_dynamic.gdshader")
	material.set_shader_parameter("theme_influence", theme_influence)
	register_material(material, slot)
	return material


## Serialize current theme for debugging
func to_dict() -> Dictionary:
	return {
		"theme_id": get_theme_id(),
		"name": get_theme_name(),
		"palette": {
			"dominant": palette["dominant"].to_html(),
			"secondary": palette["secondary"].to_html(),
			"accent": palette["accent"].to_html(),
			"danger": palette["danger"].to_html(),
			"neutral": palette["neutral"].to_html(),
		},
		"shape_language": shape_language.duplicate(),
		"temperature_bias": temperature_bias,
		"registered_materials": _material_registry.keys().size(),
	}
