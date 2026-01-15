extends Node3D

@export var water_id: String = "river_main"
@export var water_center: Vector3 = Vector3(0.0, 0.8, -6.0)
@export var water_size: Vector3 = Vector3(4.0, 1.6, 4.0)
@export var probe_size: Vector3 = Vector3(0.6, 0.6, 0.6)
@export var probe_drop_height: float = 3.0
@export var probe_mass: float = 1.0
@export var spawn_ground: bool = true
@export var ground_size: Vector3 = Vector3(20.0, 0.2, 20.0)


func _ready() -> void:
	_spawn_water_volume()
	if spawn_ground:
		_spawn_ground()
	_spawn_probe()


func _spawn_water_volume() -> void:
	var area := Area3D.new()
	area.name = "WATER_VOLUME_%s" % water_id
	area.add_to_group("water")
	area.add_to_group("water_volume")
	area.set_meta("fab_water_id", water_id)

	var collision := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = water_size
	collision.shape = box
	area.add_child(collision)

	add_child(area)
	area.position = water_center
	area.monitoring = true
	area.monitorable = true
	area.collision_mask = 0xFFFFFFFF


func _spawn_ground() -> void:
	var ground := StaticBody3D.new()
	ground.name = "WaterGround"

	var ground_y := water_center.y - (water_size.y * 0.5) - 0.1
	ground.position = Vector3(water_center.x, ground_y, water_center.z)

	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = ground_size
	shape.shape = box
	ground.add_child(shape)

	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = box.size
	mesh_instance.mesh = mesh
	ground.add_child(mesh_instance)

	add_child(ground)


func _spawn_probe() -> void:
	var body := RigidBody3D.new()
	body.name = "WaterProbe"
	body.mass = probe_mass
	body.contact_monitor = true
	body.max_contacts_reported = 8

	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = probe_size
	shape.shape = box
	body.add_child(shape)

	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = box.size
	mesh_instance.mesh = mesh
	body.add_child(mesh_instance)

	add_child(body)
	body.position = water_center + Vector3(0.0, probe_drop_height, 0.0)
