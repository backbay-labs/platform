extends SceneTree

## Validates home_realm_level.glb loads correctly with FabLevelLoader.
## Run with: godot --headless --script res://scripts/validate_home_realm.gd

func _init() -> void:
	print("=" .repeat(60))
	print("HOME REALM VALIDATION")
	print("=" .repeat(60))

	# Load the level GLB
	var level_resource = load("res://assets/home_realm_level.glb")
	if level_resource == null:
		print("ERROR: Could not load home_realm_level.glb")
		quit(1)
		return

	print("✓ Level GLB loaded successfully")

	var level = level_resource.instantiate()
	root.add_child(level)

	# Count nodes by type
	var stats = {
		"total_nodes": 0,
		"mesh_instances": 0,
		"spawn_player": 0,
		"colliders": 0,
		"triggers": 0,
		"item_spawns": 0,
		"audio_zones": 0,
		"other_markers": 0,
	}

	_count_nodes(level, stats)

	print("\nScene Statistics:")
	print("  Total nodes: %d" % stats.total_nodes)
	print("  Mesh instances: %d" % stats.mesh_instances)
	print("\nMarkers found:")
	print("  SPAWN_PLAYER: %d" % stats.spawn_player)
	print("  COLLIDER_*: %d" % stats.colliders)
	print("  TRIGGER_*: %d" % stats.triggers)
	print("  ITEM_SPAWN_*: %d" % stats.item_spawns)
	print("  AUDIO_ZONE_*: %d" % stats.audio_zones)
	print("  Other markers: %d" % stats.other_markers)

	# Validation checks
	var errors = []
	var warnings = []

	if stats.spawn_player == 0:
		errors.append("Missing SPAWN_PLAYER marker (required)")
	elif stats.spawn_player > 1:
		warnings.append("Multiple SPAWN_PLAYER markers found (should be exactly 1)")

	if stats.colliders == 0:
		warnings.append("No COLLIDER_* markers found (gameplay may have no collision)")

	if stats.mesh_instances < 10:
		warnings.append("Very few mesh instances (%d) - scene may be empty" % stats.mesh_instances)

	print("\n" + "=" .repeat(60))

	if errors.size() > 0:
		print("ERRORS (%d):" % errors.size())
		for e in errors:
			print("  ✗ %s" % e)

	if warnings.size() > 0:
		print("WARNINGS (%d):" % warnings.size())
		for w in warnings:
			print("  ⚠ %s" % w)

	if errors.size() == 0 and warnings.size() == 0:
		print("✓ All validation checks passed!")
	elif errors.size() == 0:
		print("✓ Validation passed with %d warnings" % warnings.size())
	else:
		print("✗ Validation FAILED with %d errors" % errors.size())

	print("=" .repeat(60))

	quit(0 if errors.size() == 0 else 1)


func _count_nodes(node: Node, stats: Dictionary) -> void:
	stats.total_nodes += 1

	if node is MeshInstance3D:
		stats.mesh_instances += 1

	var name = node.name
	if name.begins_with("SPAWN_PLAYER"):
		stats.spawn_player += 1
	elif name.begins_with("COLLIDER_"):
		stats.colliders += 1
	elif name.begins_with("TRIGGER_"):
		stats.triggers += 1
	elif name.begins_with("ITEM_SPAWN_"):
		stats.item_spawns += 1
	elif name.begins_with("AUDIO_ZONE_"):
		stats.audio_zones += 1
	elif name.begins_with("NPC_SPAWN_") or name.begins_with("WAYPOINT_") or name.begins_with("NAV_") or name.begins_with("INTERACT_"):
		stats.other_markers += 1

	for child in node.get_children():
		_count_nodes(child, stats)
