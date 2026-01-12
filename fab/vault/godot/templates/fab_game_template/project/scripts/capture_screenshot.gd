extends SceneTree

## Captures a screenshot of a scene.
## Run with: godot --headless --script res://scripts/capture_screenshot.gd -- --scene=res://scenes/home_realm_test.tscn --output=/path/to/output.png

var output_path: String = ""
var scene_path: String = ""
var frames_to_wait: int = 3

func _init() -> void:
	# Parse command line arguments
	var args = OS.get_cmdline_user_args()
	for arg in args:
		if arg.begins_with("--output="):
			output_path = arg.substr(9)
		elif arg.begins_with("--scene="):
			scene_path = arg.substr(8)

	if output_path.is_empty():
		output_path = "user://screenshot.png"

	if scene_path.is_empty():
		scene_path = "res://scenes/home_realm_test.tscn"

	print("Loading scene: ", scene_path)
	print("Output path: ", output_path)

func _process(_delta: float) -> void:
	frames_to_wait -= 1

	if frames_to_wait == 2:
		# Load and add the scene
		var scene_resource = load(scene_path)
		if scene_resource:
			var scene_instance = scene_resource.instantiate()
			root.add_child(scene_instance)
			print("Scene loaded")
		else:
			print("ERROR: Could not load scene")
			quit(1)
	elif frames_to_wait <= 0:
		# Capture screenshot
		var viewport = root.get_viewport()
		var img = viewport.get_texture().get_image()

		if img:
			var err = img.save_png(output_path)
			if err == OK:
				print("Screenshot saved to: ", output_path)
			else:
				print("ERROR: Could not save screenshot, error: ", err)
		else:
			print("ERROR: Could not get viewport image")

		quit(0)
