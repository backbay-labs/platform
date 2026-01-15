extends Node

## Takes a screenshot after a few frames and saves it, then quits.

var frames_waited := 0
var screenshot_taken := false
@export var output_path: String = "/Users/connor/Medica/glia-fab/fab/worlds/home_realm/godot_screenshot.png"
@export var wait_frames: int = 10


func _process(_delta: float) -> void:
	frames_waited += 1

	if frames_waited >= wait_frames and not screenshot_taken:
		screenshot_taken = true
		take_screenshot()


func take_screenshot() -> void:
	# Wait for render to complete
	await RenderingServer.frame_post_draw

	var viewport := get_viewport()
	var img := viewport.get_texture().get_image()

	if img:
		var err := img.save_png(output_path)
		if err == OK:
			print("Screenshot saved: ", output_path)
		else:
			print("Failed to save screenshot: ", err)
	else:
		print("Failed to get viewport image")

	# Quit after saving
	await get_tree().create_timer(0.5).timeout
	get_tree().quit()
