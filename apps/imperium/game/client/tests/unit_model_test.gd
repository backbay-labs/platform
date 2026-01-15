extends Node3D
## Simple test scene to debug GLB model rendering
## Run this scene directly to test if models render outside SubViewport

const MODEL_PATH := "res://assets/units/models/"
const MODELS_TO_TEST := ["warrior", "settler", "worker", "archer", "spearman"]

var _current_index := 0
var _current_model: Node3D = null
var _label: Label = null
var _model_scale := 50.0  # Models are tiny, need big scale

func _ready() -> void:
	# Create camera - closer to see small models
	var camera := Camera3D.new()
	camera.position = Vector3(0, 1.5, 3)
	camera.look_at(Vector3(0, 0.8, 0))
	camera.current = true
	add_child(camera)

	# Create light
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-45, 45, 0)
	add_child(light)

	# Create ambient light
	var env := WorldEnvironment.new()
	var environment := Environment.new()
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color(0.4, 0.4, 0.4)
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color(0.2, 0.2, 0.3)
	env.environment = environment
	add_child(env)

	# Create UI label
	var canvas := CanvasLayer.new()
	add_child(canvas)
	_label = Label.new()
	_label.position = Vector2(20, 20)
	_label.add_theme_font_size_override("font_size", 24)
	canvas.add_child(_label)

	# Create info label
	var info_label := Label.new()
	info_label.position = Vector2(20, 60)
	info_label.text = "LEFT/RIGHT: cycle models | UP/DOWN: scale | P: placeholder"
	canvas.add_child(info_label)

	# Load first model
	_load_model(0)

	print("\n=== Unit Model Test Scene ===")
	print("Renderer: %s" % RenderingServer.get_video_adapter_name())
	print("Press LEFT/RIGHT arrows to cycle through models")
	print("=============================\n")


func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		match event.keycode:
			KEY_RIGHT:
				_current_index = (_current_index + 1) % MODELS_TO_TEST.size()
				_load_model(_current_index)
			KEY_LEFT:
				_current_index = (_current_index - 1 + MODELS_TO_TEST.size()) % MODELS_TO_TEST.size()
				_load_model(_current_index)
			KEY_UP:
				_model_scale *= 1.5
				if _current_model:
					_current_model.scale = Vector3.ONE * _model_scale
				print("Scale: %.1f" % _model_scale)
			KEY_DOWN:
				_model_scale /= 1.5
				if _current_model:
					_current_model.scale = Vector3.ONE * _model_scale
				print("Scale: %.1f" % _model_scale)
			KEY_R:
				_print_renderer_info()
			KEY_P:
				_spawn_placeholder()


func _load_model(index: int) -> void:
	# Remove existing model
	if _current_model:
		_current_model.queue_free()
		_current_model = null

	var model_name: String = MODELS_TO_TEST[index]
	var path := MODEL_PATH + model_name + ".glb"

	print("\n--- Loading: %s ---" % model_name)

	if not ResourceLoader.exists(path):
		print("ERROR: File not found: %s" % path)
		_label.text = "%s - NOT FOUND" % model_name
		return

	var packed_scene: PackedScene = load(path)
	if not packed_scene:
		print("ERROR: Failed to load: %s" % path)
		_label.text = "%s - LOAD FAILED" % model_name
		return

	_current_model = packed_scene.instantiate()
	_current_model.scale = Vector3.ONE * _model_scale  # Apply scale
	add_child(_current_model)

	# Analyze structure
	print("Node tree (scale=%.1f):" % _model_scale)
	_print_tree(_current_model, 0)

	# Find mesh info
	var mesh_count := 0
	var skeleton_count := 0
	_count_nodes(_current_model, mesh_count, skeleton_count)

	_label.text = "%s (meshes: %d, skeletons: %d)" % [model_name, mesh_count, skeleton_count]
	print("Summary: %d meshes, %d skeletons" % [mesh_count, skeleton_count])


func _print_tree(node: Node, depth: int) -> void:
	var indent := "  ".repeat(depth)
	var info := "%s%s [%s]" % [indent, node.name, node.get_class()]

	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			var aabb := mi.mesh.get_aabb()
			info += " mesh_type=%s surfaces=%d aabb=%s" % [mi.mesh.get_class(), mi.mesh.get_surface_count(), aabb.size]
		else:
			info += " NO MESH"

	if node is Skeleton3D:
		var skel := node as Skeleton3D
		info += " bones=%d" % skel.get_bone_count()

	print(info)

	for child in node.get_children():
		_print_tree(child, depth + 1)


func _count_nodes(node: Node, mesh_count: int, skeleton_count: int) -> void:
	if node is MeshInstance3D:
		mesh_count += 1
	if node is Skeleton3D:
		skeleton_count += 1
	for child in node.get_children():
		_count_nodes(child, mesh_count, skeleton_count)


func _print_renderer_info() -> void:
	print("\n=== Renderer Info ===")
	print("Adapter: %s" % RenderingServer.get_video_adapter_name())
	print("Adapter Vendor: %s" % RenderingServer.get_video_adapter_vendor())
	print("Adapter Type: %s" % RenderingServer.get_video_adapter_type())
	print("=====================\n")


func _spawn_placeholder() -> void:
	# Spawn a test placeholder to verify rendering works
	var mesh := MeshInstance3D.new()
	var capsule := CapsuleMesh.new()
	capsule.radius = 0.3
	capsule.height = 1.5
	mesh.mesh = capsule
	mesh.position = Vector3(2, 0.75, 0)

	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(1, 0, 0)
	mesh.set_surface_override_material(0, mat)

	add_child(mesh)
	print("Spawned placeholder capsule at (2, 0.75, 0)")
