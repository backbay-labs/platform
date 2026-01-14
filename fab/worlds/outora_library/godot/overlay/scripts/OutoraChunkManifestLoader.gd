extends Node
class_name OutoraChunkManifestLoader

@export var manifest_path: String = "res://assets/sections/manifest.json"

func load_manifest() -> Dictionary:
	if not FileAccess.file_exists(manifest_path):
		push_warning("OutoraChunkManifestLoader: missing manifest %s" % manifest_path)
		return {}
	var file := FileAccess.open(manifest_path, FileAccess.READ)
	if file == null:
		push_warning("OutoraChunkManifestLoader: failed to open %s" % manifest_path)
		return {}
	var text := file.get_as_text()
	var parser := JSON.new()
	var err := parser.parse(text)
	if err != OK:
		push_error(
			"OutoraChunkManifestLoader: JSON parse error at line %d: %s"
			% [parser.get_error_line(), parser.get_error_message()]
		)
		return {}
	var data := parser.get_data()
	if typeof(data) == TYPE_DICTIONARY:
		return data
	return {}
