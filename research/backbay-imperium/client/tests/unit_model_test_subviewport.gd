extends Control
## Test GLB rendering INSIDE a SubViewport (to compare with direct rendering)
## This replicates the Unit3DLayer setup to isolate the issue

const MODEL_PATH := "res://assets/units/models/"
const MODELS_TO_TEST := ["warrior", "settler", "worker"]

@onready var viewport: SubViewport = $SubViewportContainer/SubViewport
@onready var label: Label = $Label

var _current_index := 0
var _current_model: Node3D = null

func _ready() -> void:
	# Setup viewport similar to Unit3DLayer
	viewport.transparent_bg = false
	viewport.own_world_3d = true
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS

	# Create camera in viewport
	var camera := Camera3D.new()
	camera.position = Vector3(0, 2, 4)
	camera.look_at(Vector3(0, 1, 0))
	camera.current = true
	viewport.add_child(camera)

	# Create light in viewport
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-45, 45, 0)
	viewport.add_child(light)

	# Create environment in viewport
	var env := WorldEnvironment.new()
	var environment := Environment.new()
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color(0.4, 0.4, 0.4)
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color(0.3, 0.3, 0.4)  # Dark blue-gray
	env.environment = environment
	viewport.add_child(env)

	# Load first model
	_load_model(0)

	print("\n=== SubViewport Model Test ===")
	print("This tests GLB rendering INSIDE a SubViewport")
	print("Press LEFT/RIGHT arrows to cycle models")
	print("Press T to spawn test cube, P for placeholder")
	print("==============================\n")


func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		match event.keycode:
			KEY_RIGHT:
				_current_index = (_current_index + 1) % MODELS_TO_TEST.size()
				_load_model(_current_index)
			KEY_LEFT:
				_current_index = (_current_index - 1 + MODELS_TO_TEST.size()) % MODELS_TO_TEST.size()
				_load_model(_current_index)
			KEY_T:
				_spawn_test_cube()
			KEY_P:
				_spawn_placeholder()


func _load_model(index: int) -> void:
	if _current_model:
		_current_model.queue_free()
		_current_model = null

	var model_name: String = MODELS_TO_TEST[index]
	var path := MODEL_PATH + model_name + ".glb"

	print("\n--- Loading in SubViewport: %s ---" % model_name)

	if not ResourceLoader.exists(path):
		label.text = "SubViewport: %s - NOT FOUND" % model_name
		return

	var packed_scene: PackedScene = load(path)
	if not packed_scene:
		label.text = "SubViewport: %s - LOAD FAILED" % model_name
		return

	_current_model = packed_scene.instantiate()
	viewport.add_child(_current_model)

	# Analyze
	_print_tree(_current_model, 0)
	label.text = "SubViewport: %s (check if visible)" % model_name


func _print_tree(node: Node, depth: int) -> void:
	var indent := "  ".repeat(depth)
	var info := "%s%s [%s]" % [indent, node.name, node.get_class()]

	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			info += " surfaces=%d aabb=%s" % [mi.mesh.get_surface_count(), mi.mesh.get_aabb().size]

	if node is Skeleton3D:
		var skel := node as Skeleton3D
		info += " bones=%d" % skel.get_bone_count()

	print(info)
	for child in node.get_children():
		_print_tree(child, depth + 1)


func _spawn_test_cube() -> void:
	var cube := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(1, 1, 1)
	cube.mesh = box
	cube.position = Vector3(0, 0.5, 0)

	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(1, 0.5, 0)  # Orange
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	cube.set_surface_override_material(0, mat)

	viewport.add_child(cube)
	print("Spawned test cube in SubViewport")


func _spawn_placeholder() -> void:
	var capsule_node := MeshInstance3D.new()
	var capsule := CapsuleMesh.new()
	capsule.radius = 0.3
	capsule.height = 1.5
	capsule_node.mesh = capsule
	capsule_node.position = Vector3(1.5, 0.75, 0)

	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(1, 0, 0)  # Red
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	capsule_node.set_surface_override_material(0, mat)

	viewport.add_child(capsule_node)
	print("Spawned placeholder in SubViewport")
