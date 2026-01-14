extends Node
class_name OutoraEnvironmentTuner

@export var target_path: NodePath
@export var ambient_color: Color = Color(0.12, 0.1, 0.08, 1.0)
@export var ambient_energy: float = 1.1
@export var fog_enabled: bool = true
@export var fog_density: float = 0.02

func apply() -> void:
	var target := get_node_or_null(target_path) if target_path != NodePath("") else null
	if target == null:
		return
	if not (target is WorldEnvironment):
		return
	var env := (target as WorldEnvironment).environment
	if env == null:
		return
	if env.has_method("set_ambient_light_color"):
		env.set_ambient_light_color(ambient_color)
	if env.has_method("set_ambient_light_energy"):
		env.set_ambient_light_energy(ambient_energy)
	if env.has_method("set_fog_enabled"):
		env.set_fog_enabled(fog_enabled)
	if env.has_method("set_fog_density"):
		env.set_fog_density(fog_density)
