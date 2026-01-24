## SigilGameManager - Game integration manager for sigil system
##
## Coordinates sigil inventory with game units and handles sigil-related
## commands. Designed to work alongside GameClient for sigil operations.
class_name SigilGameManager
extends Node

# =============================================================================
# SIGNALS
# =============================================================================

signal sigil_command_processed(command_type: String, result: Dictionary)
signal ability_effect_triggered(ability_name: String, caster_unit_id: int, target: Variant)
signal sigil_discovered(sigil: SigilData, source: String)

# =============================================================================
# EXPORTS
# =============================================================================

## Reference to sigil inventory (usually autoload)
@export var inventory: SigilInventory

## Reference to game client for unit data
@export var game_client: GameClient

# =============================================================================
# STATE
# =============================================================================

## Map of unit_id -> SigilUnit component
var _unit_sigil_components: Dictionary = {}

## Queue of pending ability effects
var _ability_effect_queue: Array = []

# =============================================================================
# LIFECYCLE
# =============================================================================

func _ready() -> void:
	if inventory:
		inventory.sigil_equipped.connect(_on_inventory_equipped)
		inventory.sigil_unequipped.connect(_on_inventory_unequipped)

func _process(delta: float) -> void:
	# Process any pending ability effects
	_process_ability_effects(delta)

# =============================================================================
# COMMAND HANDLERS
# =============================================================================

## Process a sigil-related command
## Returns result dictionary with status and data
func process_command(command: Dictionary) -> Dictionary:
	var command_type = command.get("type", "")

	match command_type:
		"EquipSigil":
			return _handle_equip_sigil(command)
		"UnequipSigil":
			return _handle_unequip_sigil(command)
		"ActivateAbility":
			return _handle_activate_ability(command)
		"DiscoverSigil":
			return _handle_discover_sigil(command)
		_:
			return {"status": "error", "message": "Unknown sigil command: %s" % command_type}

## Equip sigil to player's slot
func _handle_equip_sigil(command: Dictionary) -> Dictionary:
	var sigil_id = str(command.get("sigil_id", ""))
	var slot = str(command.get("slot", "primary"))

	if sigil_id.is_empty():
		return {"status": "error", "message": "Missing sigil_id"}

	if not inventory:
		return {"status": "error", "message": "No inventory available"}

	var success = inventory.equip_sigil(sigil_id, slot)
	if success:
		sigil_command_processed.emit("EquipSigil", {"sigil_id": sigil_id, "slot": slot})
		return {"status": "ok", "sigil_id": sigil_id, "slot": slot}
	else:
		return {"status": "error", "message": "Failed to equip sigil"}

## Unequip sigil from player's slot
func _handle_unequip_sigil(command: Dictionary) -> Dictionary:
	var slot = str(command.get("slot", ""))

	if slot.is_empty():
		return {"status": "error", "message": "Missing slot"}

	if not inventory:
		return {"status": "error", "message": "No inventory available"}

	var success = inventory.unequip_sigil(slot)
	if success:
		sigil_command_processed.emit("UnequipSigil", {"slot": slot})
		return {"status": "ok", "slot": slot}
	else:
		return {"status": "error", "message": "Failed to unequip sigil"}

## Activate an ability from equipped sigil
func _handle_activate_ability(command: Dictionary) -> Dictionary:
	var unit_id = int(command.get("unit_id", -1))
	var slot = str(command.get("slot", "primary"))
	var target_pos = command.get("target_position", {})
	var target_unit = int(command.get("target_unit_id", -1))

	if unit_id < 0:
		return {"status": "error", "message": "Missing unit_id"}

	var sigil_unit = _unit_sigil_components.get(unit_id)
	if sigil_unit == null:
		return {"status": "error", "message": "Unit %d has no sigil component" % unit_id}

	var target_vec = Vector3.ZERO
	if target_pos.has("x") and target_pos.has("y") and target_pos.has("z"):
		target_vec = Vector3(float(target_pos.x), float(target_pos.y), float(target_pos.z))

	var success = sigil_unit.activate_ability(slot, target_vec, target_unit)
	if success:
		var ability = sigil_unit.get_ability(slot)
		var ability_name = ability.get_ability_name() if ability else "Unknown"

		# Queue the ability effect for processing
		_queue_ability_effect(ability, unit_id, target_vec, target_unit)

		sigil_command_processed.emit("ActivateAbility", {
			"unit_id": unit_id,
			"slot": slot,
			"ability": ability_name
		})
		return {"status": "ok", "unit_id": unit_id, "ability": ability_name}
	else:
		return {"status": "error", "message": "Failed to activate ability"}

## Discover/add a new sigil to inventory
func _handle_discover_sigil(command: Dictionary) -> Dictionary:
	var sigil_data = command.get("sigil", {})

	if sigil_data.is_empty():
		return {"status": "error", "message": "Missing sigil data"}

	if not inventory:
		return {"status": "error", "message": "No inventory available"}

	var sigil = SigilData.from_dict(sigil_data)
	if sigil.id.is_empty():
		# Generate ID if not provided
		sigil.id = str(Time.get_unix_time_from_system()) + "_" + str(randi())

	inventory.add_sigil(sigil)

	var source = str(command.get("source", "unknown"))
	sigil_discovered.emit(sigil, source)
	sigil_command_processed.emit("DiscoverSigil", {"sigil_id": sigil.id})

	return {"status": "ok", "sigil_id": sigil.id}

# =============================================================================
# ABILITY EFFECT PROCESSING
# =============================================================================

## Queue an ability effect for processing
func _queue_ability_effect(ability: SigilAbility, caster_id: int, target_pos: Vector3, target_unit_id: int) -> void:
	_ability_effect_queue.append({
		"ability": ability,
		"caster_id": caster_id,
		"target_pos": target_pos,
		"target_unit_id": target_unit_id,
		"time_remaining": ability.get_duration() if ability else 0.0
	})

## Process active ability effects
func _process_ability_effects(delta: float) -> void:
	var completed_indices: Array[int] = []

	for i in range(_ability_effect_queue.size()):
		var effect = _ability_effect_queue[i]
		effect["time_remaining"] -= delta

		if effect["time_remaining"] <= 0:
			completed_indices.append(i)
		else:
			# Apply per-frame effect (e.g., immolation damage)
			_apply_ability_tick(effect, delta)

	# Remove completed effects (reverse order)
	for i in range(completed_indices.size() - 1, -1, -1):
		_ability_effect_queue.remove_at(completed_indices[i])

## Apply per-frame ability effect
func _apply_ability_tick(effect: Dictionary, _delta: float) -> void:
	var ability: SigilAbility = effect["ability"]
	if ability == null:
		return

	# Handle specific ability types
	if ability is SigilAbility.ImmolationAuraAbility:
		_apply_immolation_damage(effect["caster_id"])
	elif ability is SigilAbility.RevealAbility:
		_apply_reveal_effect(effect["caster_id"])
	# Other abilities handled at activation time

## Apply immolation aura damage to nearby enemies
func _apply_immolation_damage(caster_id: int) -> void:
	if not game_client:
		return

	# Get caster position
	var caster = game_client.units.get(caster_id)
	if caster == null:
		return

	var caster_pos = caster.get("position", {})
	var caster_owner = caster.get("owner", -1)

	# Find nearby enemy units
	var damage = SigilAbility.ImmolationAuraAbility.DAMAGE_PER_SECOND * get_process_delta_time()
	var radius = SigilAbility.ImmolationAuraAbility.AURA_RADIUS

	for unit_id in game_client.units:
		var unit = game_client.units[unit_id]
		if unit.get("owner", -1) == caster_owner:
			continue  # Skip friendly units

		var unit_pos = unit.get("position", {})
		var dist = _hex_distance(caster_pos, unit_pos)
		if dist <= radius:
			# In a full implementation, this would deal actual damage
			ability_effect_triggered.emit("Immolation", caster_id, unit_id)

## Apply reveal effect to show hidden units
func _apply_reveal_effect(caster_id: int) -> void:
	if not game_client:
		return

	var caster = game_client.units.get(caster_id)
	if caster == null:
		return

	# In a full implementation, this would update fog of war
	ability_effect_triggered.emit("Reveal", caster_id, null)

## Calculate hex distance between two positions
func _hex_distance(pos_a: Dictionary, pos_b: Dictionary) -> int:
	var q1 = int(pos_a.get("q", 0))
	var r1 = int(pos_a.get("r", 0))
	var q2 = int(pos_b.get("q", 0))
	var r2 = int(pos_b.get("r", 0))

	return (abs(q1 - q2) + abs(q1 + r1 - q2 - r2) + abs(r1 - r2)) / 2

# =============================================================================
# UNIT SIGIL COMPONENT MANAGEMENT
# =============================================================================

## Register a SigilUnit component for a game unit
func register_unit_sigil(unit_id: int, sigil_unit: SigilUnit) -> void:
	_unit_sigil_components[unit_id] = sigil_unit

## Unregister a SigilUnit component
func unregister_unit_sigil(unit_id: int) -> void:
	_unit_sigil_components.erase(unit_id)

## Get SigilUnit component for a unit
func get_unit_sigil(unit_id: int) -> SigilUnit:
	return _unit_sigil_components.get(unit_id)

## Create and attach SigilUnit component to a Unit3D
func create_unit_sigil(unit_3d: Unit3D) -> SigilUnit:
	var sigil_unit = SigilUnit.new()
	sigil_unit.name = "SigilUnit"
	sigil_unit.inventory = inventory
	unit_3d.add_child(sigil_unit)

	register_unit_sigil(unit_3d.unit_id, sigil_unit)
	return sigil_unit

# =============================================================================
# BUFF APPLICATION
# =============================================================================

## Get combined buffs for a unit (from their SigilUnit component)
func get_unit_buffs(unit_id: int) -> Dictionary:
	var sigil_unit = _unit_sigil_components.get(unit_id)
	if sigil_unit:
		return sigil_unit.get_total_buffs()
	return {}

## Apply sigil buffs to combat calculation
## base_stats: Dictionary with combat stats
## Returns modified stats
func apply_combat_buffs(unit_id: int, base_stats: Dictionary) -> Dictionary:
	var buffs = get_unit_buffs(unit_id)
	return SigilBuffs.apply_buffs(base_stats, buffs)

# =============================================================================
# INVENTORY SYNC HANDLERS
# =============================================================================

func _on_inventory_equipped(sigil_id: String, slot: String) -> void:
	# Could sync to network here for multiplayer
	pass

func _on_inventory_unequipped(sigil_id: String, slot: String) -> void:
	# Could sync to network here for multiplayer
	pass

# =============================================================================
# SIGIL GENERATION (for discovery mechanics)
# =============================================================================

## Generate a random sigil with given parameters
func generate_sigil(seed_str: String = "", epoch_id: String = "") -> SigilData:
	if seed_str.is_empty():
		seed_str = "0x" + str(randi()).md5_text().left(8)

	var sigil = SigilData.new()
	sigil.id = str(Time.get_unix_time_from_system()) + "_" + str(randi() % 10000)
	sigil.seed = seed_str
	sigil.epoch_id = epoch_id if not epoch_id.is_empty() else _get_current_epoch_id()

	# Derive properties from seed
	var seed_hash = seed_str.hash()
	var rng = RandomNumberGenerator.new()
	rng.seed = seed_hash

	# Element
	sigil.element = rng.randi() % 6  # 6 elements

	# Rarity (weighted - common most likely)
	var rarity_roll = rng.randf()
	if rarity_roll < 0.50:
		sigil.rarity = SigilData.Rarity.COMMON
	elif rarity_roll < 0.75:
		sigil.rarity = SigilData.Rarity.UNCOMMON
	elif rarity_roll < 0.90:
		sigil.rarity = SigilData.Rarity.RARE
	elif rarity_roll < 0.98:
		sigil.rarity = SigilData.Rarity.LEGENDARY
	else:
		sigil.rarity = SigilData.Rarity.MYTHIC

	# Style
	sigil.style = rng.randi() % 4

	# Symmetry (higher complexity = better symmetry)
	sigil.complexity = rng.randi_range(3, 8)
	if sigil.complexity >= 8 and rng.randf() < 0.1:
		sigil.symmetry = SigilData.Symmetry.PERFECT
	elif sigil.complexity >= 6:
		sigil.symmetry = rng.randi_range(3, 5)  # RADIAL4-8
	else:
		sigil.symmetry = rng.randi_range(0, 3)  # NONE-RADIAL4

	# Traits
	sigil.has_inner_circle = rng.randf() < 0.6
	sigil.has_outer_ring = rng.randf() < 0.7
	sigil.has_runic_marks = rng.randf() < 0.3
	sigil.has_concentric = rng.randf() < 0.4
	sigil.glyph_count = rng.randi_range(2, 6)
	sigil.node_count = rng.randi_range(4, 12)

	# Color from seed
	var hue = float(seed_hash % 360) / 360.0
	var color = Color.from_hsv(hue, 0.6, 0.8)
	sigil.color = [color.r, color.g, color.b]

	return sigil

## Get current epoch ID (placeholder - would come from epoch system)
func _get_current_epoch_id() -> String:
	var time = Time.get_datetime_dict_from_system()
	return "epoch_%d_%d" % [time.year, time.day]

# =============================================================================
# SERIALIZATION
# =============================================================================

## Export full sigil game state for save
func export_save_data() -> Dictionary:
	var unit_states = {}
	for unit_id in _unit_sigil_components:
		var sigil_unit: SigilUnit = _unit_sigil_components[unit_id]
		unit_states[unit_id] = sigil_unit.export_snapshot()

	return {
		"version": 1,
		"inventory": inventory.export_snapshot() if inventory else {},
		"unit_states": unit_states
	}

## Import sigil game state from save
func import_save_data(data: Dictionary) -> void:
	if not inventory:
		return

	# Restore inventory
	var inv_data = data.get("inventory", {})
	if inv_data.has("sigils") and inv_data.has("equipped"):
		inventory.sync_from_snapshot(inv_data.sigils, inv_data.equipped)

	# Restore unit states
	var unit_states = data.get("unit_states", {})
	for unit_id_str in unit_states:
		var unit_id = int(unit_id_str)
		if _unit_sigil_components.has(unit_id):
			var sigil_unit: SigilUnit = _unit_sigil_components[unit_id]
			sigil_unit.import_snapshot(
				unit_states[unit_id_str],
				func(sigil_id): return inventory.get_sigil(sigil_id)
			)
