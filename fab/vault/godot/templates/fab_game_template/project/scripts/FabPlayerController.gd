extends CharacterBody3D

@export var move_speed: float = 6.5
@export var jump_velocity: float = 4.5
@export var mouse_sensitivity: float = 0.003
@export var ai_yaw_speed: float = 0.1
@export var ai_pitch_speed: float = 0.05

@onready var head: Node3D = $Head

var _pitch: float = 0.0
var _ai_control_enabled: bool = false
var _ai_action: Dictionary = {}


func apply_vla_action(action: Dictionary) -> void:
	_ai_control_enabled = true
	_ai_action = action


func apply_nitrogen_action(action: Dictionary) -> void:
	apply_vla_action(action)


func _ready() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _unhandled_input(event: InputEvent) -> void:
	if _ai_control_enabled:
		return

	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		rotate_y(-event.relative.x * mouse_sensitivity)
		_pitch = clamp(_pitch - event.relative.y * mouse_sensitivity, -1.5, 1.5)
		head.rotation.x = _pitch
		return

	if event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		return

	if event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_LEFT:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _physics_process(delta: float) -> void:
	var gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity")

	var using_ai: bool = _ai_control_enabled and not _ai_action.is_empty()

	if not is_on_floor():
		velocity.y -= gravity * delta
	elif using_ai and _ai_action.get("jump", false):
		velocity.y = jump_velocity
	elif not using_ai and Input.is_key_pressed(KEY_SPACE):
		velocity.y = jump_velocity

	var move_x: float = 0.0
	var move_y: float = 0.0
	var sprint: bool = false

	if using_ai:
		move_x = clampf(_ai_action.get("move_x", 0.0), -1.0, 1.0)
		move_y = clampf(_ai_action.get("move_y", 0.0), -1.0, 1.0)
		sprint = _ai_action.get("sprint", false)
	else:
		var input_dir := Vector2.ZERO
		if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
			input_dir.y -= 1
		if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
			input_dir.y += 1
		if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
			input_dir.x -= 1
		if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
			input_dir.x += 1
		input_dir = input_dir.normalized()
		move_x = input_dir.x
		move_y = input_dir.y

	var forward := -global_transform.basis.z
	var right := global_transform.basis.x
	var speed := move_speed * (1.5 if sprint else 1.0)
	var desired := (right * move_x + forward * (move_y if not using_ai else -move_y)) * speed

	velocity.x = desired.x
	velocity.z = desired.z

	if using_ai:
		var look_x: float = clampf(_ai_action.get("look_x", 0.0), -1.0, 1.0)
		var look_y: float = clampf(_ai_action.get("look_y", 0.0), -1.0, 1.0)
		rotate_y(-look_x * ai_yaw_speed)
		_pitch = clamp(_pitch - look_y * ai_pitch_speed, -1.5, 1.5)
		head.rotation.x = _pitch

	move_and_slide()
