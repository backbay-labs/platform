## SigilInventory - Autoload manager for player's sigil collection
##
## Manages sigil collection, equip slots, and persistence. Designed to be
## registered as an autoload singleton in Project Settings.
class_name SigilInventory
extends Node

# =============================================================================
# SIGNALS
# =============================================================================

## Emitted when a sigil is added to inventory
signal sigil_added(sigil: SigilData)

## Emitted when a sigil is removed from inventory
signal sigil_removed(sigil_id: String)

## Emitted when a sigil is equipped to a slot
signal sigil_equipped(sigil_id: String, slot: String)

## Emitted when a sigil is unequipped from a slot
signal sigil_unequipped(sigil_id: String, slot: String)

## Emitted when inventory is loaded from save
signal inventory_loaded()

## Emitted when active synergies change
signal synergies_changed(active_synergies: Array)

# =============================================================================
# CONSTANTS
# =============================================================================

const SAVE_PATH = "user://sigil_inventory.json"

## Available equip slots
const SLOTS = ["primary", "secondary", "tertiary"]

# =============================================================================
# STATE
# =============================================================================

## All sigils owned by player, keyed by id
var _sigils: Dictionary = {}

## Currently equipped sigils: slot_name -> sigil_id (or empty string)
var _equipped: Dictionary = {
	"primary": "",
	"secondary": "",
	"tertiary": ""
}

## Cached active synergies
var _active_synergies: Array = []

# =============================================================================
# LIFECYCLE
# =============================================================================

func _ready() -> void:
	load_inventory()

# =============================================================================
# INVENTORY OPERATIONS
# =============================================================================

## Add a sigil to the inventory
func add_sigil(sigil: SigilData) -> void:
	if sigil.id.is_empty():
		push_error("SigilInventory: Cannot add sigil with empty id")
		return

	_sigils[sigil.id] = sigil
	sigil_added.emit(sigil)
	save_inventory()

## Remove a sigil from inventory (and unequip if equipped)
func remove_sigil(sigil_id: String) -> bool:
	if not _sigils.has(sigil_id):
		return false

	# Unequip from any slot first
	for slot in SLOTS:
		if _equipped[slot] == sigil_id:
			unequip_sigil(slot)

	_sigils.erase(sigil_id)
	sigil_removed.emit(sigil_id)
	save_inventory()
	return true

## Get a sigil by ID
func get_sigil(sigil_id: String) -> SigilData:
	return _sigils.get(sigil_id)

## Get all sigils as array
func get_all_sigils() -> Array[SigilData]:
	var result: Array[SigilData] = []
	for sigil in _sigils.values():
		result.append(sigil)
	return result

## Get sigil count
func get_sigil_count() -> int:
	return _sigils.size()

## Check if a sigil is owned
func has_sigil(sigil_id: String) -> bool:
	return _sigils.has(sigil_id)

# =============================================================================
# EQUIP OPERATIONS
# =============================================================================

## Equip a sigil to a slot
func equip_sigil(sigil_id: String, slot: String) -> bool:
	# Validate slot
	if slot not in SLOTS:
		push_error("SigilInventory: Invalid slot '%s'" % slot)
		return false

	# Check sigil exists
	if not _sigils.has(sigil_id):
		push_error("SigilInventory: Sigil '%s' not in inventory" % sigil_id)
		return false

	# Unequip current sigil in slot if any
	var current_id = _equipped[slot]
	if not current_id.is_empty():
		unequip_sigil(slot)

	# Check if sigil is already equipped elsewhere
	for other_slot in SLOTS:
		if _equipped[other_slot] == sigil_id:
			# Move from other slot to this one
			_equipped[other_slot] = ""
			sigil_unequipped.emit(sigil_id, other_slot)

	# Equip to slot
	_equipped[slot] = sigil_id
	sigil_equipped.emit(sigil_id, slot)

	# Recalculate synergies
	_recalculate_synergies()

	save_inventory()
	return true

## Unequip a sigil from a slot
func unequip_sigil(slot: String) -> bool:
	if slot not in SLOTS:
		push_error("SigilInventory: Invalid slot '%s'" % slot)
		return false

	var sigil_id = _equipped[slot]
	if sigil_id.is_empty():
		return false

	_equipped[slot] = ""
	sigil_unequipped.emit(sigil_id, slot)

	# Recalculate synergies
	_recalculate_synergies()

	save_inventory()
	return true

## Get equipped sigil in a slot
func get_equipped_sigil(slot: String) -> SigilData:
	if slot not in SLOTS:
		return null

	var sigil_id = _equipped[slot]
	if sigil_id.is_empty():
		return null

	return _sigils.get(sigil_id)

## Get all equipped sigils
func get_equipped_sigils() -> Array[SigilData]:
	var result: Array[SigilData] = []
	for slot in SLOTS:
		var sigil = get_equipped_sigil(slot)
		if sigil:
			result.append(sigil)
	return result

## Check if a sigil is equipped
func is_sigil_equipped(sigil_id: String) -> bool:
	for slot in SLOTS:
		if _equipped[slot] == sigil_id:
			return true
	return false

## Get the slot a sigil is equipped in (or empty string)
func get_sigil_slot(sigil_id: String) -> String:
	for slot in SLOTS:
		if _equipped[slot] == sigil_id:
			return slot
	return ""

# =============================================================================
# SYNERGY SYSTEM
# =============================================================================

## Get active synergies based on equipped sigils
func get_active_synergies() -> Array:
	return _active_synergies.duplicate()

## Recalculate active synergies
func _recalculate_synergies() -> void:
	_active_synergies.clear()
	var equipped = get_equipped_sigils()

	if equipped.size() < 2:
		synergies_changed.emit(_active_synergies)
		return

	# Same Epoch synergy: All sigils from same epoch
	var epoch_ids = {}
	for sigil in equipped:
		if not sigil.epoch_id.is_empty():
			epoch_ids[sigil.epoch_id] = epoch_ids.get(sigil.epoch_id, 0) + 1

	for epoch_id in epoch_ids:
		if epoch_ids[epoch_id] == equipped.size() and equipped.size() >= 2:
			_active_synergies.append({
				"type": "same_epoch",
				"name": "Epoch Harmony",
				"description": "All sigils from same epoch: +5% all stats",
				"bonus": {"all_stats": 0.05},
				"epoch_id": epoch_id
			})
			break

	# Element Mastery synergy: 3+ same element
	var element_counts = {}
	for sigil in equipped:
		var element = sigil.element
		element_counts[element] = element_counts.get(element, 0) + 1

	for element in element_counts:
		if element_counts[element] >= 3:
			var element_name = SigilData.Element.keys()[element].capitalize()
			_active_synergies.append({
				"type": "element_mastery",
				"name": "%s Mastery" % element_name,
				"description": "3+ %s sigils: Enhanced element bonus" % element_name,
				"bonus": _get_element_mastery_bonus(element),
				"element": element
			})

	# Symmetry Set synergy: One of each symmetry type (except NONE)
	var symmetry_types = {}
	for sigil in equipped:
		if sigil.symmetry != SigilData.Symmetry.NONE:
			symmetry_types[sigil.symmetry] = true

	# Need at least 3 different symmetry types
	if symmetry_types.size() >= 3:
		_active_synergies.append({
			"type": "symmetry_set",
			"name": "Symmetric Resonance",
			"description": "Multiple symmetry types: +10% stats, knockback immunity",
			"bonus": {"all_stats": 0.10, "knockback_immune": true}
		})

	# Lineage Chain synergy: Sigil + its fork
	for sigil in equipped:
		# Check if any equipped sigil is a fork of this one
		for other in equipped:
			if other.parent_id == sigil.id or sigil.parent_id == other.id:
				_active_synergies.append({
					"type": "lineage_chain",
					"name": "Lineage Bond",
					"description": "Parent and child sigil: No cooldown for 10s on trigger",
					"bonus": {"cooldown_reset_duration": 10.0},
					"sigil_ids": [sigil.id, other.id]
				})
				break

	# Ritual Bond synergy: From shared ritual
	var ritual_ids = {}
	for sigil in equipped:
		if not sigil.ritual_id.is_empty():
			if not ritual_ids.has(sigil.ritual_id):
				ritual_ids[sigil.ritual_id] = []
			ritual_ids[sigil.ritual_id].append(sigil.id)

	for ritual_id in ritual_ids:
		if ritual_ids[ritual_id].size() >= 2:
			_active_synergies.append({
				"type": "ritual_bond",
				"name": "Ritual Resonance",
				"description": "Sigils from shared ritual: +15% damage near co-participant",
				"bonus": {"damage_near_ally": 0.15},
				"ritual_id": ritual_id
			})
			break

	synergies_changed.emit(_active_synergies)

## Get element mastery bonus based on element
func _get_element_mastery_bonus(element: SigilData.Element) -> Dictionary:
	match element:
		SigilData.Element.EYE:
			return {"perception": 0.20}
		SigilData.Element.SPIRAL:
			return {"dodge": 0.16}
		SigilData.Element.STAR:
			return {"damage": 0.16}
		SigilData.Element.VOID:
			return {"stealth": 0.20}
		SigilData.Element.FLAME:
			return {"attack_speed": 0.16}
		SigilData.Element.CROWN:
			return {"team_aura": 0.10}
		_:
			return {}

# =============================================================================
# PERSISTENCE
# =============================================================================

## Save inventory to file
func save_inventory() -> void:
	var save_data = {
		"version": 1,
		"sigils": [],
		"equipped": _equipped.duplicate()
	}

	for sigil in _sigils.values():
		save_data["sigils"].append(sigil.to_dict())

	var file = FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify(save_data, "\t"))
		file.close()

## Load inventory from file
func load_inventory() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		return

	var file = FileAccess.open(SAVE_PATH, FileAccess.READ)
	if not file:
		push_error("SigilInventory: Failed to open save file")
		return

	var content = file.get_as_text()
	file.close()

	var json = JSON.new()
	var error = json.parse(content)
	if error != OK:
		push_error("SigilInventory: Failed to parse save file: %s" % json.get_error_message())
		return

	var save_data = json.data
	if not save_data is Dictionary:
		push_error("SigilInventory: Invalid save data format")
		return

	# Load sigils
	_sigils.clear()
	var sigils_data = save_data.get("sigils", [])
	for sigil_data in sigils_data:
		var sigil = SigilData.from_dict(sigil_data)
		if not sigil.id.is_empty():
			_sigils[sigil.id] = sigil

	# Load equipped
	var equipped_data = save_data.get("equipped", {})
	for slot in SLOTS:
		var sigil_id = str(equipped_data.get(slot, ""))
		# Validate sigil still exists
		if sigil_id.is_empty() or _sigils.has(sigil_id):
			_equipped[slot] = sigil_id
		else:
			_equipped[slot] = ""

	_recalculate_synergies()
	inventory_loaded.emit()

## Clear all inventory data (for testing)
func clear_all() -> void:
	_sigils.clear()
	for slot in SLOTS:
		_equipped[slot] = ""
	_active_synergies.clear()
	save_inventory()

# =============================================================================
# BULK OPERATIONS
# =============================================================================

## Load sigils from game snapshot (multiplayer sync)
func sync_from_snapshot(sigils_data: Array, equipped_data: Dictionary) -> void:
	_sigils.clear()
	for data in sigils_data:
		var sigil = SigilData.from_dict(data)
		if not sigil.id.is_empty():
			_sigils[sigil.id] = sigil

	for slot in SLOTS:
		var sigil_id = str(equipped_data.get(slot, ""))
		if sigil_id.is_empty() or _sigils.has(sigil_id):
			_equipped[slot] = sigil_id
		else:
			_equipped[slot] = ""

	_recalculate_synergies()
	inventory_loaded.emit()

## Export current state as snapshot data
func export_snapshot() -> Dictionary:
	return {
		"sigils": get_all_sigils().map(func(s): return s.to_dict()),
		"equipped": _equipped.duplicate()
	}
