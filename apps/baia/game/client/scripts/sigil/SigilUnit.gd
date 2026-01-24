## SigilUnit - Extension component for Unit3D with sigil integration
##
## Attach this as a child of Unit3D to add sigil functionality:
## - Equipped sigil tracking per slot
## - Passive buff calculation
## - Active ability management
## - Visual sigil pendant display
class_name SigilUnit
extends Node

# =============================================================================
# SIGNALS
# =============================================================================

signal sigil_equipped(sigil: SigilData, slot: String)
signal sigil_unequipped(sigil: SigilData, slot: String)
signal ability_activated(ability: SigilAbility)
signal ability_ended(ability: SigilAbility)
signal buffs_changed(total_buffs: Dictionary)

# =============================================================================
# EXPORTS
# =============================================================================

## Reference to sigil inventory (usually an autoload)
@export var inventory: SigilInventory

# =============================================================================
# STATE
# =============================================================================

## Equipped sigils per slot (slot_name -> SigilData)
var _equipped: Dictionary = {
	"primary": null,
	"secondary": null,
	"tertiary": null
}

## Active abilities for equipped sigils
var _abilities: Dictionary = {}  # slot -> SigilAbility

## Cached total buffs from all equipped sigils + synergies
var _total_buffs: Dictionary = {}

## Visual pendant nodes for each slot
var _pendants: Dictionary = {}  # slot -> Node3D

## Parent Unit3D reference
var _unit: Unit3D = null

# =============================================================================
# LIFECYCLE
# =============================================================================

func _ready() -> void:
	# Find parent Unit3D
	var parent = get_parent()
	if parent is Unit3D:
		_unit = parent
	else:
		push_warning("SigilUnit: Parent is not Unit3D")

	# Connect to inventory signals if provided
	if inventory:
		inventory.sigil_equipped.connect(_on_inventory_sigil_equipped)
		inventory.sigil_unequipped.connect(_on_inventory_sigil_unequipped)
		inventory.synergies_changed.connect(_on_synergies_changed)

func _process(delta: float) -> void:
	# Update all active abilities
	for slot in _abilities:
		var ability: SigilAbility = _abilities[slot]
		if ability:
			ability.update(delta)

# =============================================================================
# EQUIP OPERATIONS
# =============================================================================

## Equip a sigil to a slot on this unit
func equip_sigil(sigil: SigilData, slot: String) -> bool:
	if slot not in _equipped:
		push_error("SigilUnit: Invalid slot '%s'" % slot)
		return false

	# Unequip current sigil in slot
	if _equipped[slot] != null:
		unequip_sigil(slot)

	_equipped[slot] = sigil

	# Create ability if sigil has one
	if sigil.has_ability():
		var ability = SigilAbility.create_for_sigil(sigil)
		if ability:
			ability.unit_id = _unit.unit_id if _unit else -1
			ability.ability_activated.connect(_on_ability_activated)
			ability.ability_ended.connect(_on_ability_ended)
			_abilities[slot] = ability

	# Update visual pendant
	_update_pendant(slot, sigil)

	# Recalculate buffs
	_recalculate_buffs()

	sigil_equipped.emit(sigil, slot)
	return true

## Unequip sigil from a slot
func unequip_sigil(slot: String) -> bool:
	if slot not in _equipped:
		push_error("SigilUnit: Invalid slot '%s'" % slot)
		return false

	var sigil = _equipped[slot]
	if sigil == null:
		return false

	# Remove ability
	if _abilities.has(slot):
		var ability: SigilAbility = _abilities[slot]
		if ability:
			ability.ability_activated.disconnect(_on_ability_activated)
			ability.ability_ended.disconnect(_on_ability_ended)
			if ability.is_active:
				ability.deactivate()
		_abilities.erase(slot)

	# Remove visual pendant
	_remove_pendant(slot)

	_equipped[slot] = null

	# Recalculate buffs
	_recalculate_buffs()

	sigil_unequipped.emit(sigil, slot)
	return true

## Get sigil in a specific slot
func get_equipped_sigil(slot: String) -> SigilData:
	return _equipped.get(slot)

## Get all equipped sigils
func get_equipped_sigils() -> Array[SigilData]:
	var result: Array[SigilData] = []
	for slot in _equipped:
		if _equipped[slot] != null:
			result.append(_equipped[slot])
	return result

## Check if a sigil is equipped on this unit
func has_sigil_equipped(sigil_id: String) -> bool:
	for slot in _equipped:
		var sigil = _equipped[slot]
		if sigil and sigil.id == sigil_id:
			return true
	return false

# =============================================================================
# BUFF SYSTEM
# =============================================================================

## Get current total buffs
func get_total_buffs() -> Dictionary:
	return _total_buffs.duplicate()

## Get value of a specific buff
func get_buff_value(stat: String) -> float:
	return _total_buffs.get(stat, 0.0)

## Check if unit has a specific buff
func has_buff(stat: String) -> bool:
	return _total_buffs.has(stat) and _total_buffs[stat] > 0

## Apply buffs to a base stats dictionary
func apply_buffs_to_stats(base_stats: Dictionary) -> Dictionary:
	return SigilBuffs.apply_buffs(base_stats, _total_buffs)

## Recalculate total buffs from equipped sigils and synergies
func _recalculate_buffs() -> void:
	var sigils = get_equipped_sigils()
	var synergies = inventory.get_active_synergies() if inventory else []

	_total_buffs = SigilBuffs.calculate_all_buffs(sigils, synergies)
	buffs_changed.emit(_total_buffs)

# =============================================================================
# ABILITY SYSTEM
# =============================================================================

## Get ability for a specific slot
func get_ability(slot: String) -> SigilAbility:
	return _abilities.get(slot)

## Get all abilities
func get_abilities() -> Array[SigilAbility]:
	var result: Array[SigilAbility] = []
	for slot in _abilities:
		if _abilities[slot] != null:
			result.append(_abilities[slot])
	return result

## Activate ability in a slot
func activate_ability(slot: String, target_position: Vector3 = Vector3.ZERO, target_unit_id: int = -1) -> bool:
	var ability = _abilities.get(slot)
	if ability == null:
		return false

	return ability.activate(target_position, target_unit_id)

## Activate ability by sigil ID
func activate_ability_by_sigil(sigil_id: String, target_position: Vector3 = Vector3.ZERO, target_unit_id: int = -1) -> bool:
	for slot in _equipped:
		var sigil = _equipped[slot]
		if sigil and sigil.id == sigil_id:
			return activate_ability(slot, target_position, target_unit_id)
	return false

## Check if any ability is active
func has_active_ability() -> bool:
	for slot in _abilities:
		var ability: SigilAbility = _abilities[slot]
		if ability and ability.is_active:
			return true
	return false

## Reset all ability cooldowns (e.g., from Lineage Chain synergy)
func reset_all_cooldowns() -> void:
	for slot in _abilities:
		var ability: SigilAbility = _abilities[slot]
		if ability:
			ability.reset_cooldown()

# =============================================================================
# VISUAL PENDANT SYSTEM
# =============================================================================

## Update pendant visual for a slot
func _update_pendant(slot: String, sigil: SigilData) -> void:
	# Remove existing pendant
	_remove_pendant(slot)

	if not _unit:
		return

	# Create pendant node
	var pendant = _create_pendant_mesh(sigil)
	if pendant:
		# Position pendant based on slot
		pendant.position = _get_pendant_position(slot)
		pendant.scale = Vector3(0.3, 0.3, 0.3)

		_unit.add_child(pendant)
		_pendants[slot] = pendant

## Remove pendant visual from a slot
func _remove_pendant(slot: String) -> void:
	if _pendants.has(slot):
		var pendant = _pendants[slot]
		if pendant and is_instance_valid(pendant):
			pendant.queue_free()
		_pendants.erase(slot)

## Create pendant mesh for a sigil
func _create_pendant_mesh(sigil: SigilData) -> Node3D:
	var mesh_instance = MeshInstance3D.new()
	mesh_instance.name = "SigilPendant"

	# Create a small gem shape
	var mesh = SphereMesh.new()
	mesh.radius = 0.15
	mesh.height = 0.3
	mesh_instance.mesh = mesh

	# Material with sigil color and glow
	var mat = StandardMaterial3D.new()
	mat.albedo_color = sigil.get_color()
	mat.emission_enabled = true
	mat.emission = sigil.get_color()
	mat.emission_energy_multiplier = 0.5

	# Rarity affects glow intensity
	match sigil.rarity:
		SigilData.Rarity.UNCOMMON:
			mat.emission_energy_multiplier = 0.7
		SigilData.Rarity.RARE:
			mat.emission_energy_multiplier = 1.0
		SigilData.Rarity.LEGENDARY:
			mat.emission_energy_multiplier = 1.5
		SigilData.Rarity.MYTHIC:
			mat.emission_energy_multiplier = 2.0

	mesh_instance.set_surface_override_material(0, mat)

	return mesh_instance

## Get pendant position based on slot
func _get_pendant_position(slot: String) -> Vector3:
	match slot:
		"primary":
			return Vector3(0.0, 1.5, 0.3)   # Front center, head height
		"secondary":
			return Vector3(-0.3, 1.2, 0.2)  # Left shoulder
		"tertiary":
			return Vector3(0.3, 1.2, 0.2)   # Right shoulder
		_:
			return Vector3(0.0, 1.5, 0.3)

# =============================================================================
# EVENT HANDLERS
# =============================================================================

func _on_ability_activated(ability: SigilAbility) -> void:
	ability_activated.emit(ability)

func _on_ability_ended(ability: SigilAbility) -> void:
	ability_ended.emit(ability)

	# Check for Lineage Chain synergy (cooldown reset on trigger)
	if inventory:
		var synergies = inventory.get_active_synergies()
		for synergy in synergies:
			if synergy.get("type") == "lineage_chain":
				var duration = synergy.get("bonus", {}).get("cooldown_reset_duration", 0)
				if duration > 0:
					# In a real implementation, this would be a timed effect
					# For now, just reset cooldowns immediately
					reset_all_cooldowns()
					break

func _on_inventory_sigil_equipped(sigil_id: String, slot: String) -> void:
	# Sync from inventory (for single-player where inventory is source of truth)
	if inventory:
		var sigil = inventory.get_sigil(sigil_id)
		if sigil and _equipped.get(slot) != sigil:
			equip_sigil(sigil, slot)

func _on_inventory_sigil_unequipped(sigil_id: String, slot: String) -> void:
	# Sync from inventory
	var current = _equipped.get(slot)
	if current and current.id == sigil_id:
		unequip_sigil(slot)

func _on_synergies_changed(_active_synergies: Array) -> void:
	_recalculate_buffs()

# =============================================================================
# SERIALIZATION
# =============================================================================

## Export state for snapshot
func export_snapshot() -> Dictionary:
	var equipped_ids = {}
	for slot in _equipped:
		var sigil = _equipped[slot]
		equipped_ids[slot] = sigil.id if sigil else ""

	var ability_states = {}
	for slot in _abilities:
		var ability: SigilAbility = _abilities[slot]
		if ability:
			ability_states[slot] = ability.to_dict()

	return {
		"equipped": equipped_ids,
		"abilities": ability_states,
		"buffs": _total_buffs.duplicate()
	}

## Import state from snapshot
func import_snapshot(data: Dictionary, sigil_lookup: Callable) -> void:
	# Clear current state
	for slot in SigilInventory.SLOTS:
		unequip_sigil(slot)

	# Restore equipped sigils
	var equipped_data = data.get("equipped", {})
	for slot in equipped_data:
		var sigil_id = str(equipped_data[slot])
		if not sigil_id.is_empty():
			var sigil = sigil_lookup.call(sigil_id)
			if sigil:
				equip_sigil(sigil, slot)

	# Restore ability states
	var ability_data = data.get("abilities", {})
	for slot in ability_data:
		if _abilities.has(slot):
			var ability: SigilAbility = _abilities[slot]
			if ability:
				var state = ability_data[slot]
				ability.is_active = bool(state.get("is_active", false))
				ability.remaining_duration = float(state.get("remaining_duration", 0))
				ability.remaining_cooldown = float(state.get("remaining_cooldown", 0))
