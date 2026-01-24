## SigilBuffs - Passive buff system for sigil traits
##
## Calculates stat modifiers from sigil symmetry, element, and synergies.
## Used by combat system to apply buffs to units with equipped sigils.
class_name SigilBuffs
extends RefCounted

# =============================================================================
# CONSTANTS - Symmetry Buffs (Uncommon+)
# =============================================================================

const SYMMETRY_BUFFS: Dictionary = {
	SigilData.Symmetry.BILATERAL: {"defense": 0.05},
	SigilData.Symmetry.RADIAL4: {"speed": 0.05},
	SigilData.Symmetry.RADIAL6: {"crit": 0.05},
	SigilData.Symmetry.RADIAL8: {"all_stats": 0.03},
	SigilData.Symmetry.PERFECT: {"all_stats": 0.05},
}

# =============================================================================
# CONSTANTS - Element Buffs (Uncommon+)
# =============================================================================

const ELEMENT_BUFFS: Dictionary = {
	SigilData.Element.EYE: {"perception": 0.10},
	SigilData.Element.SPIRAL: {"dodge": 0.08},
	SigilData.Element.STAR: {"damage": 0.08},
	SigilData.Element.VOID: {"stealth": 0.10},
	SigilData.Element.FLAME: {"attack_speed": 0.08},
	SigilData.Element.CROWN: {"team_aura": 0.05},
}

# =============================================================================
# BUFF CALCULATION
# =============================================================================

## Calculate total stat modifiers from a single sigil
## Returns dictionary of stat_name -> modifier_value
static func calculate_sigil_buffs(sigil: SigilData) -> Dictionary:
	var buffs: Dictionary = {}

	# Only Uncommon+ have passive buffs
	if not sigil.has_passive_buffs():
		return buffs

	var multiplier = sigil.get_buff_multiplier()

	# Symmetry buff
	if sigil.symmetry != SigilData.Symmetry.NONE:
		var symmetry_buff = SYMMETRY_BUFFS.get(sigil.symmetry, {})
		for stat in symmetry_buff:
			var value = symmetry_buff[stat] * multiplier
			buffs[stat] = buffs.get(stat, 0.0) + value

	# Element buff
	var element_buff = ELEMENT_BUFFS.get(sigil.element, {})
	for stat in element_buff:
		var value = element_buff[stat] * multiplier
		buffs[stat] = buffs.get(stat, 0.0) + value

	return buffs

## Calculate combined stat modifiers from all equipped sigils
static func calculate_equipped_buffs(sigils: Array[SigilData]) -> Dictionary:
	var total_buffs: Dictionary = {}

	for sigil in sigils:
		var sigil_buffs = calculate_sigil_buffs(sigil)
		for stat in sigil_buffs:
			total_buffs[stat] = total_buffs.get(stat, 0.0) + sigil_buffs[stat]

	return total_buffs

## Calculate synergy bonuses from active synergies
static func calculate_synergy_buffs(active_synergies: Array) -> Dictionary:
	var total_buffs: Dictionary = {}

	for synergy in active_synergies:
		var bonus = synergy.get("bonus", {})
		for stat in bonus:
			var value = bonus[stat]
			if value is float or value is int:
				total_buffs[stat] = total_buffs.get(stat, 0.0) + value
			elif value is bool:
				# Boolean flags (like knockback_immune) just set true
				total_buffs[stat] = value

	return total_buffs

## Calculate all buffs (sigils + synergies)
static func calculate_all_buffs(sigils: Array[SigilData], active_synergies: Array) -> Dictionary:
	var total_buffs = calculate_equipped_buffs(sigils)
	var synergy_buffs = calculate_synergy_buffs(active_synergies)

	for stat in synergy_buffs:
		var value = synergy_buffs[stat]
		if value is bool:
			total_buffs[stat] = value
		else:
			total_buffs[stat] = total_buffs.get(stat, 0.0) + value

	return total_buffs

# =============================================================================
# STAT APPLICATION
# =============================================================================

## Apply buffs to a base stats dictionary
## Returns new dictionary with modified values
static func apply_buffs(base_stats: Dictionary, buffs: Dictionary) -> Dictionary:
	var modified = base_stats.duplicate()

	# Handle all_stats special case first
	var all_stats_bonus = buffs.get("all_stats", 0.0)

	# Apply individual stat bonuses
	for stat in base_stats:
		if stat in modified and modified[stat] is float or modified[stat] is int:
			var base_value = float(modified[stat])
			var specific_bonus = buffs.get(stat, 0.0)
			if specific_bonus is float or specific_bonus is int:
				var total_bonus = float(specific_bonus) + all_stats_bonus
				modified[stat] = base_value * (1.0 + total_bonus)

	# Copy over non-numeric buffs (like knockback_immune)
	for stat in buffs:
		if buffs[stat] is bool:
			modified[stat] = buffs[stat]

	return modified

## Get a formatted description of buffs for UI display
static func get_buff_descriptions(buffs: Dictionary) -> Array[String]:
	var descriptions: Array[String] = []

	var stat_names = {
		"defense": "Defense",
		"speed": "Speed",
		"crit": "Critical Chance",
		"all_stats": "All Stats",
		"perception": "Perception",
		"dodge": "Dodge",
		"damage": "Damage",
		"stealth": "Stealth",
		"attack_speed": "Attack Speed",
		"team_aura": "Team Aura Range",
		"knockback_immune": "Knockback Immunity",
		"cooldown_reset_duration": "Cooldown Reset",
		"damage_near_ally": "Damage Near Allies"
	}

	for stat in buffs:
		var value = buffs[stat]
		var name = stat_names.get(stat, stat.capitalize())

		if value is bool:
			if value:
				descriptions.append(name)
		elif value is float or value is int:
			var percent = int(float(value) * 100)
			if stat == "cooldown_reset_duration":
				descriptions.append("%s: %.1fs" % [name, value])
			else:
				descriptions.append("+%d%% %s" % [percent, name])

	return descriptions

# =============================================================================
# TRAIT ANALYSIS
# =============================================================================

## Get detailed trait breakdown for a sigil
static func get_trait_breakdown(sigil: SigilData) -> Array[Dictionary]:
	var traits: Array[Dictionary] = []

	if not sigil.has_passive_buffs():
		return traits

	var multiplier = sigil.get_buff_multiplier()
	var multiplier_str = ""
	if multiplier > 1.0:
		multiplier_str = " (x%.1f)" % multiplier

	# Symmetry trait
	if sigil.symmetry != SigilData.Symmetry.NONE:
		var symmetry_buff = SYMMETRY_BUFFS.get(sigil.symmetry, {})
		for stat in symmetry_buff:
			var value = symmetry_buff[stat] * multiplier
			traits.append({
				"source": sigil.get_symmetry_name() + " Symmetry",
				"stat": stat,
				"value": value,
				"description": "+%d%% %s%s" % [int(value * 100), stat.capitalize(), multiplier_str]
			})

	# Element trait
	var element_buff = ELEMENT_BUFFS.get(sigil.element, {})
	for stat in element_buff:
		var value = element_buff[stat] * multiplier
		traits.append({
			"source": sigil.get_element_name() + " Element",
			"stat": stat,
			"value": value,
			"description": "+%d%% %s%s" % [int(value * 100), stat.capitalize(), multiplier_str]
		})

	return traits

## Check if any equipped sigil provides a specific buff
static func has_buff(sigils: Array[SigilData], stat: String) -> bool:
	for sigil in sigils:
		var buffs = calculate_sigil_buffs(sigil)
		if buffs.has(stat) and buffs[stat] > 0:
			return true
	return false

## Get total value of a specific buff from all sigils
static func get_buff_value(sigils: Array[SigilData], stat: String) -> float:
	var total = 0.0
	for sigil in sigils:
		var buffs = calculate_sigil_buffs(sigil)
		total += buffs.get(stat, 0.0)
	return total
