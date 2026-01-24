## SigilAbility - Base class for sigil active abilities
##
## Active abilities are available for Rare+ sigils. Each element has a unique
## ability with cooldown, duration, and visual/audio effects.
class_name SigilAbility
extends RefCounted

# =============================================================================
# SIGNALS
# =============================================================================

signal ability_activated(ability: SigilAbility)
signal ability_ended(ability: SigilAbility)
signal cooldown_finished(ability: SigilAbility)

# =============================================================================
# PROPERTIES
# =============================================================================

## Sigil this ability belongs to
var sigil: SigilData

## Owner unit ID
var unit_id: int = -1

## Whether ability is currently active
var is_active: bool = false

## Remaining duration when active (seconds)
var remaining_duration: float = 0.0

## Remaining cooldown (seconds)
var remaining_cooldown: float = 0.0

## Whether ability can be used
var can_activate: bool:
	get:
		return not is_active and remaining_cooldown <= 0.0 and sigil != null

# =============================================================================
# ABILITY STATS (Override in subclasses)
# =============================================================================

## Base cooldown in seconds
func get_base_cooldown() -> float:
	return 45.0

## Effect duration in seconds (0 for instant)
func get_base_duration() -> float:
	return 0.0

## Display name
func get_ability_name() -> String:
	return "Unknown Ability"

## Description for UI
func get_description() -> String:
	return ""

## Icon resource path
func get_icon_path() -> String:
	return "res://assets/icons/ability_default.png"

# =============================================================================
# CALCULATED PROPERTIES
# =============================================================================

## Get actual cooldown (affected by rarity multiplier)
func get_cooldown() -> float:
	if sigil == null:
		return get_base_cooldown()
	# Mythic sigils have reduced cooldowns
	var multiplier = 1.0 if sigil.rarity != SigilData.Rarity.MYTHIC else 0.5
	return get_base_cooldown() * multiplier

## Get actual duration (affected by rarity multiplier)
func get_duration() -> float:
	if sigil == null:
		return get_base_duration()
	# Mythic sigils have increased duration
	var multiplier = 1.0 if sigil.rarity != SigilData.Rarity.MYTHIC else 1.5
	return get_base_duration() * multiplier

# =============================================================================
# LIFECYCLE
# =============================================================================

func _init(p_sigil: SigilData = null) -> void:
	sigil = p_sigil

## Called every frame to update ability state
func update(delta: float) -> void:
	# Update cooldown
	if remaining_cooldown > 0:
		remaining_cooldown -= delta
		if remaining_cooldown <= 0:
			remaining_cooldown = 0
			cooldown_finished.emit(self)

	# Update active duration
	if is_active and remaining_duration > 0:
		remaining_duration -= delta
		if remaining_duration <= 0:
			deactivate()

# =============================================================================
# ACTIVATION
# =============================================================================

## Attempt to activate the ability
func activate(target_position: Vector3 = Vector3.ZERO, target_unit_id: int = -1) -> bool:
	if not can_activate:
		return false

	is_active = true
	remaining_duration = get_duration()
	remaining_cooldown = 0  # Don't start cooldown until ability ends

	# Apply effect (override in subclass)
	_apply_effect(target_position, target_unit_id)

	ability_activated.emit(self)

	# If instant ability (no duration), end immediately
	if get_duration() <= 0:
		deactivate()

	return true

## End the ability effect
func deactivate() -> void:
	if not is_active:
		return

	is_active = false
	remaining_duration = 0

	# Remove effect (override in subclass)
	_remove_effect()

	# Start cooldown
	remaining_cooldown = get_cooldown()

	ability_ended.emit(self)

## Force reset cooldown (e.g., from Lineage Chain synergy)
func reset_cooldown() -> void:
	remaining_cooldown = 0
	cooldown_finished.emit(self)

# =============================================================================
# EFFECT IMPLEMENTATION (Override in subclasses)
# =============================================================================

## Apply the ability effect
func _apply_effect(_target_position: Vector3, _target_unit_id: int) -> void:
	pass

## Remove the ability effect
func _remove_effect() -> void:
	pass

# =============================================================================
# SERIALIZATION
# =============================================================================

func to_dict() -> Dictionary:
	return {
		"sigil_id": sigil.id if sigil else "",
		"unit_id": unit_id,
		"is_active": is_active,
		"remaining_duration": remaining_duration,
		"remaining_cooldown": remaining_cooldown
	}

static func from_dict(data: Dictionary, p_sigil: SigilData) -> SigilAbility:
	var ability = create_for_sigil(p_sigil)
	if ability:
		ability.unit_id = int(data.get("unit_id", -1))
		ability.is_active = bool(data.get("is_active", false))
		ability.remaining_duration = float(data.get("remaining_duration", 0.0))
		ability.remaining_cooldown = float(data.get("remaining_cooldown", 0.0))
	return ability

# =============================================================================
# FACTORY
# =============================================================================

## Create the appropriate ability for a sigil based on element
static func create_for_sigil(p_sigil: SigilData) -> SigilAbility:
	if p_sigil == null or not p_sigil.has_ability():
		return null

	match p_sigil.element:
		SigilData.Element.EYE:
			return RevealAbility.new(p_sigil)
		SigilData.Element.SPIRAL:
			return PhaseDashAbility.new(p_sigil)
		SigilData.Element.STAR:
			return RadiantBurstAbility.new(p_sigil)
		SigilData.Element.VOID:
			return ShadowCloakAbility.new(p_sigil)
		SigilData.Element.FLAME:
			return ImmolationAuraAbility.new(p_sigil)
		SigilData.Element.CROWN:
			return RallyAbility.new(p_sigil)
		_:
			return null


# =============================================================================
# CONCRETE ABILITY IMPLEMENTATIONS
# =============================================================================

## Eye Element: Reveal - Pulse reveals hidden units
class RevealAbility extends SigilAbility:
	const REVEAL_RADIUS = 10.0

	func get_base_cooldown() -> float:
		return 45.0

	func get_base_duration() -> float:
		return 8.0

	func get_ability_name() -> String:
		return "Reveal"

	func get_description() -> String:
		return "Pulse reveals hidden units within radius for %.0fs" % get_duration()

	func get_icon_path() -> String:
		return "res://assets/icons/ability_reveal.png"

	func _apply_effect(target_position: Vector3, _target_unit_id: int) -> void:
		# Effect implemented by game systems listening to ability_activated
		# They will check is RevealAbility and apply vision reveal
		pass


## Spiral Element: Phase Dash - Teleport through walls
class PhaseDashAbility extends SigilAbility:
	const DASH_RANGE = 5.0

	func get_base_cooldown() -> float:
		return 20.0

	func get_base_duration() -> float:
		return 0.0  # Instant

	func get_ability_name() -> String:
		return "Phase Dash"

	func get_description() -> String:
		return "Teleport up to %.0f tiles, ignoring obstacles" % DASH_RANGE

	func get_icon_path() -> String:
		return "res://assets/icons/ability_phase_dash.png"

	func _apply_effect(target_position: Vector3, _target_unit_id: int) -> void:
		# Teleport to target_position (validated by game system)
		pass


## Star Element: Radiant Burst - AoE blind + damage buff
class RadiantBurstAbility extends SigilAbility:
	const BURST_RADIUS = 4.0
	const DAMAGE_BUFF = 0.25

	func get_base_cooldown() -> float:
		return 60.0

	func get_base_duration() -> float:
		return 5.0  # Blind duration

	func get_ability_name() -> String:
		return "Radiant Burst"

	func get_description() -> String:
		return "AoE blind enemies + %d%% damage buff for %.0fs" % [int(DAMAGE_BUFF * 100), get_duration()]

	func get_icon_path() -> String:
		return "res://assets/icons/ability_radiant_burst.png"

	func _apply_effect(_target_position: Vector3, _target_unit_id: int) -> void:
		# Centered on caster, apply blind to enemies, buff to self
		pass


## Void Element: Shadow Cloak - Invisibility
class ShadowCloakAbility extends SigilAbility:
	func get_base_cooldown() -> float:
		return 40.0

	func get_base_duration() -> float:
		return 6.0

	func get_ability_name() -> String:
		return "Shadow Cloak"

	func get_description() -> String:
		return "Become invisible for %.0fs (breaks on attack)" % get_duration()

	func get_icon_path() -> String:
		return "res://assets/icons/ability_shadow_cloak.png"

	func _apply_effect(_target_position: Vector3, _target_unit_id: int) -> void:
		# Apply invisibility to caster
		pass

	func _remove_effect() -> void:
		# Remove invisibility
		pass


## Flame Element: Immolation Aura - Damage aura
class ImmolationAuraAbility extends SigilAbility:
	const AURA_RADIUS = 2.0
	const DAMAGE_PER_SECOND = 5.0

	func get_base_cooldown() -> float:
		return 50.0

	func get_base_duration() -> float:
		return 10.0

	func get_ability_name() -> String:
		return "Immolation Aura"

	func get_description() -> String:
		return "Damage aura (%.0f/s) for %.0fs" % [DAMAGE_PER_SECOND, get_duration()]

	func get_icon_path() -> String:
		return "res://assets/icons/ability_immolation.png"

	func _apply_effect(_target_position: Vector3, _target_unit_id: int) -> void:
		# Create damage aura around caster
		pass

	func _remove_effect() -> void:
		# Remove damage aura
		pass


## Crown Element: Rally - Team attack speed buff
class RallyAbility extends SigilAbility:
	const RALLY_RADIUS = 6.0
	const ATTACK_SPEED_BUFF = 0.30

	func get_base_cooldown() -> float:
		return 90.0

	func get_base_duration() -> float:
		return 12.0

	func get_ability_name() -> String:
		return "Rally"

	func get_description() -> String:
		return "Allied units gain %d%% attack speed for %.0fs" % [int(ATTACK_SPEED_BUFF * 100), get_duration()]

	func get_icon_path() -> String:
		return "res://assets/icons/ability_rally.png"

	func _apply_effect(_target_position: Vector3, _target_unit_id: int) -> void:
		# Apply attack speed buff to nearby allies
		pass

	func _remove_effect() -> void:
		# Remove attack speed buff
		pass
