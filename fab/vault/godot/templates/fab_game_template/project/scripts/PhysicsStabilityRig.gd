extends Node3D

@export var stack_count: int = 6
@export var box_size_m: Vector3 = Vector3(1.0, 0.6, 1.0)
@export var stack_base_position: Vector3 = Vector3(-2.5, 0.0, 0.0)
@export var stack_spacing_m: float = 0.05

@export var ground_size_m: Vector3 = Vector3(40.0, 0.2, 40.0)
@export var bounds_wall_height_m: float = 6.0
@export var bounds_wall_thickness_m: float = 0.6

@export var ramp_size_m: Vector3 = Vector3(6.0, 0.4, 3.0)
@export var ramp_angle_deg: float = 18.0
@export var ramp_position: Vector3 = Vector3(5.5, 0.2, 0.0)

@export var sphere_radius_m: float = 0.4
@export var sphere_start_offset: Vector3 = Vector3(0.0, 2.2, -2.0)


func _ready() -> void:
	_spawn_ground()
	_spawn_bounds_walls()
	_spawn_stack()
	_spawn_ramp_and_sphere()


func _spawn_ground() -> void:
	var ground := StaticBody3D.new()
	ground.name = "Ground"
	ground.position = Vector3(0.0, -ground_size_m.y * 0.5, 0.0)

	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = ground_size_m
	shape.shape = box
	ground.add_child(shape)

	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = box.size
	mesh_instance.mesh = mesh
	ground.add_child(mesh_instance)

	add_child(ground)


func _spawn_bounds_walls() -> void:
	if bounds_wall_height_m <= 0.0 or bounds_wall_thickness_m <= 0.0:
		return

	var half_x := ground_size_m.x * 0.5
	var half_z := ground_size_m.z * 0.5
	var wall_y := (-ground_size_m.y * 0.5) + (ground_size_m.y * 0.5) + (bounds_wall_height_m * 0.5)

	var wall_size_x := Vector3(ground_size_m.x + bounds_wall_thickness_m * 2.0, bounds_wall_height_m, bounds_wall_thickness_m)
	var wall_size_z := Vector3(bounds_wall_thickness_m, bounds_wall_height_m, ground_size_m.z + bounds_wall_thickness_m * 2.0)

	var north := _create_static_box("BoundsWall_N", wall_size_x)
	north.position = Vector3(0.0, wall_y, half_z + bounds_wall_thickness_m * 0.5)
	add_child(north)

	var south := _create_static_box("BoundsWall_S", wall_size_x)
	south.position = Vector3(0.0, wall_y, -half_z - bounds_wall_thickness_m * 0.5)
	add_child(south)

	var east := _create_static_box("BoundsWall_E", wall_size_z)
	east.position = Vector3(half_x + bounds_wall_thickness_m * 0.5, wall_y, 0.0)
	add_child(east)

	var west := _create_static_box("BoundsWall_W", wall_size_z)
	west.position = Vector3(-half_x - bounds_wall_thickness_m * 0.5, wall_y, 0.0)
	add_child(west)


func _spawn_stack() -> void:
	for i in range(stack_count):
		var body := _create_box_body("StackBox_%d" % i, box_size_m)
		var height := box_size_m.y
		body.position = stack_base_position + Vector3(0.0, height * 0.5 + i * (height + stack_spacing_m), 0.0)
		add_child(body)


func _spawn_ramp_and_sphere() -> void:
	var ramp := _create_static_box("Ramp", ramp_size_m)
	ramp.position = ramp_position
	ramp.rotation_degrees = Vector3(-ramp_angle_deg, 0.0, 0.0)
	add_child(ramp)

	var sphere := _create_sphere_body("RampSphere", sphere_radius_m)
	sphere.position = ramp_position + sphere_start_offset
	add_child(sphere)


func _create_static_box(name: String, size: Vector3) -> StaticBody3D:
	var body := StaticBody3D.new()
	body.name = name

	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	shape.shape = box
	body.add_child(shape)

	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh_instance.mesh = mesh
	body.add_child(mesh_instance)

	return body


func _create_box_body(name: String, size: Vector3) -> RigidBody3D:
	var body := RigidBody3D.new()
	body.name = name
	body.mass = 1.0
	body.contact_monitor = true
	body.max_contacts_reported = 8

	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	shape.shape = box
	body.add_child(shape)

	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh_instance.mesh = mesh
	body.add_child(mesh_instance)

	return body


func _create_sphere_body(name: String, radius: float) -> RigidBody3D:
	var body := RigidBody3D.new()
	body.name = name
	body.mass = 1.0
	body.contact_monitor = true
	body.max_contacts_reported = 8

	var shape := CollisionShape3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = radius
	shape.shape = sphere
	body.add_child(shape)

	var mesh_instance := MeshInstance3D.new()
	var mesh := SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius * 2.0
	mesh_instance.mesh = mesh
	body.add_child(mesh_instance)

	return body
