## test_sigil_system.gd - Unit tests for BAIA Phase 4 sigil system
##
## Tests SigilData, SigilInventory, SigilBuffs, and SigilAbility classes.
## Run with: godot --headless --script res://tests/test_sigil_system.gd
extends SceneTree

var _tests_run: int = 0
var _tests_passed: int = 0
var _tests_failed: int = 0
var _current_test: String = ""

func _init() -> void:
	print("\n========================================")
	print("  BAIA Phase 4 Sigil System Tests")
	print("========================================\n")

	# Run all test groups
	_run_sigil_data_tests()
	_run_sigil_inventory_tests()
	_run_sigil_buffs_tests()
	_run_sigil_ability_tests()
	_run_integration_tests()

	# Print summary
	print("\n========================================")
	print("  Test Results")
	print("========================================")
	print("Total:  %d" % _tests_run)
	print("Passed: %d" % _tests_passed)
	print("Failed: %d" % _tests_failed)
	print("========================================\n")

	# Exit with appropriate code
	quit(0 if _tests_failed == 0 else 1)

# =============================================================================
# TEST UTILITIES
# =============================================================================

func _test(name: String, condition: bool) -> void:
	_tests_run += 1
	_current_test = name
	if condition:
		_tests_passed += 1
		print("  [PASS] %s" % name)
	else:
		_tests_failed += 1
		print("  [FAIL] %s" % name)

func _test_eq(name: String, actual, expected) -> void:
	_tests_run += 1
	_current_test = name
	if actual == expected:
		_tests_passed += 1
		print("  [PASS] %s" % name)
	else:
		_tests_failed += 1
		print("  [FAIL] %s (expected %s, got %s)" % [name, str(expected), str(actual)])

func _test_approx(name: String, actual: float, expected: float, epsilon: float = 0.001) -> void:
	_tests_run += 1
	_current_test = name
	if abs(actual - expected) < epsilon:
		_tests_passed += 1
		print("  [PASS] %s" % name)
	else:
		_tests_failed += 1
		print("  [FAIL] %s (expected %.4f, got %.4f)" % [name, expected, actual])

# =============================================================================
# SIGIL DATA TESTS
# =============================================================================

func _run_sigil_data_tests() -> void:
	print("--- SigilData Tests ---")

	# Test creation
	var sigil = SigilData.new()
	sigil.id = "test_001"
	sigil.seed = "0x12345678"
	sigil.element = SigilData.Element.EYE
	sigil.rarity = SigilData.Rarity.RARE
	sigil.symmetry = SigilData.Symmetry.RADIAL6

	_test_eq("SigilData.id", sigil.id, "test_001")
	_test_eq("SigilData.element", sigil.element, SigilData.Element.EYE)
	_test_eq("SigilData.rarity", sigil.rarity, SigilData.Rarity.RARE)

	# Test rarity checks
	_test("Common has no passive buffs", not _create_sigil(SigilData.Rarity.COMMON).has_passive_buffs())
	_test("Uncommon has passive buffs", _create_sigil(SigilData.Rarity.UNCOMMON).has_passive_buffs())
	_test("Rare has ability", _create_sigil(SigilData.Rarity.RARE).has_ability())
	_test("Legendary can summon", _create_sigil(SigilData.Rarity.LEGENDARY).can_summon())
	_test("Mythic has familiar", _create_sigil(SigilData.Rarity.MYTHIC).has_familiar())

	# Test buff multiplier
	_test_approx("Common buff multiplier", _create_sigil(SigilData.Rarity.COMMON).get_buff_multiplier(), 1.0)
	_test_approx("Legendary buff multiplier", _create_sigil(SigilData.Rarity.LEGENDARY).get_buff_multiplier(), 1.5)
	_test_approx("Mythic buff multiplier", _create_sigil(SigilData.Rarity.MYTHIC).get_buff_multiplier(), 2.0)

	# Test serialization
	var dict = sigil.to_dict()
	_test("to_dict has id", dict.has("id"))
	_test("to_dict has element", dict.has("element"))
	_test_eq("to_dict element value", dict["element"], "eye")
	_test_eq("to_dict rarity value", dict["rarity"], "rare")

	# Test from_dict
	var restored = SigilData.from_dict(dict)
	_test_eq("from_dict restores id", restored.id, sigil.id)
	_test_eq("from_dict restores element", restored.element, sigil.element)
	_test_eq("from_dict restores rarity", restored.rarity, sigil.rarity)

	# Test display helpers
	_test_eq("get_element_name", sigil.get_element_name(), "Eye")
	_test_eq("get_rarity_name", sigil.get_rarity_name(), "Rare")
	_test_eq("get_symmetry_name (radial6)", sigil.get_symmetry_name(), "Sixfold")

	print("")

func _create_sigil(rarity: SigilData.Rarity) -> SigilData:
	var sigil = SigilData.new()
	sigil.id = "test_" + str(rarity)
	sigil.rarity = rarity
	sigil.element = SigilData.Element.EYE
	sigil.symmetry = SigilData.Symmetry.BILATERAL
	return sigil

# =============================================================================
# SIGIL INVENTORY TESTS
# =============================================================================

func _run_sigil_inventory_tests() -> void:
	print("--- SigilInventory Tests ---")

	var inventory = SigilInventory.new()

	# Test adding sigils
	var sigil1 = _create_sigil(SigilData.Rarity.RARE)
	sigil1.id = "sigil_001"
	sigil1.element = SigilData.Element.STAR

	inventory.add_sigil(sigil1)
	_test("add_sigil adds to collection", inventory.has_sigil("sigil_001"))
	_test_eq("get_sigil_count", inventory.get_sigil_count(), 1)

	var sigil2 = _create_sigil(SigilData.Rarity.UNCOMMON)
	sigil2.id = "sigil_002"
	sigil2.element = SigilData.Element.VOID

	inventory.add_sigil(sigil2)
	_test_eq("get_sigil_count after second add", inventory.get_sigil_count(), 2)

	# Test get_sigil
	var retrieved = inventory.get_sigil("sigil_001")
	_test("get_sigil returns correct sigil", retrieved != null and retrieved.id == "sigil_001")

	# Test equipping
	var equip_success = inventory.equip_sigil("sigil_001", "primary")
	_test("equip_sigil returns true", equip_success)
	_test("is_sigil_equipped", inventory.is_sigil_equipped("sigil_001"))
	_test_eq("get_sigil_slot", inventory.get_sigil_slot("sigil_001"), "primary")

	var equipped = inventory.get_equipped_sigil("primary")
	_test("get_equipped_sigil returns correct sigil", equipped != null and equipped.id == "sigil_001")

	# Test equipping to different slot moves sigil
	inventory.equip_sigil("sigil_001", "secondary")
	_test("sigil moved from primary", inventory.get_equipped_sigil("primary") == null)
	_test("sigil now in secondary", inventory.get_equipped_sigil("secondary") != null)
	_test_eq("get_sigil_slot after move", inventory.get_sigil_slot("sigil_001"), "secondary")

	# Test unequipping
	var unequip_success = inventory.unequip_sigil("secondary")
	_test("unequip_sigil returns true", unequip_success)
	_test("sigil no longer equipped", not inventory.is_sigil_equipped("sigil_001"))

	# Test removing sigil
	var remove_success = inventory.remove_sigil("sigil_001")
	_test("remove_sigil returns true", remove_success)
	_test("sigil removed from collection", not inventory.has_sigil("sigil_001"))
	_test_eq("get_sigil_count after remove", inventory.get_sigil_count(), 1)

	# Test get_all_sigils
	var all_sigils = inventory.get_all_sigils()
	_test_eq("get_all_sigils returns remaining", all_sigils.size(), 1)

	# Test clear_all
	inventory.clear_all()
	_test_eq("clear_all empties inventory", inventory.get_sigil_count(), 0)

	# Clean up
	inventory.queue_free()
	print("")

# =============================================================================
# SIGIL BUFFS TESTS
# =============================================================================

func _run_sigil_buffs_tests() -> void:
	print("--- SigilBuffs Tests ---")

	# Test symmetry buffs
	var bilateral_sigil = _create_sigil(SigilData.Rarity.UNCOMMON)
	bilateral_sigil.symmetry = SigilData.Symmetry.BILATERAL
	var bilateral_buffs = SigilBuffs.calculate_sigil_buffs(bilateral_sigil)
	_test("Bilateral gives defense buff", bilateral_buffs.has("defense"))
	_test_approx("Bilateral defense value", bilateral_buffs.get("defense", 0.0), 0.05)

	var radial4_sigil = _create_sigil(SigilData.Rarity.UNCOMMON)
	radial4_sigil.symmetry = SigilData.Symmetry.RADIAL4
	var radial4_buffs = SigilBuffs.calculate_sigil_buffs(radial4_sigil)
	_test("Radial4 gives speed buff", radial4_buffs.has("speed"))
	_test_approx("Radial4 speed value", radial4_buffs.get("speed", 0.0), 0.05)

	# Test element buffs
	var eye_sigil = _create_sigil(SigilData.Rarity.UNCOMMON)
	eye_sigil.element = SigilData.Element.EYE
	eye_sigil.symmetry = SigilData.Symmetry.NONE  # Isolate element buff
	var eye_buffs = SigilBuffs.calculate_sigil_buffs(eye_sigil)
	_test("Eye element gives perception buff", eye_buffs.has("perception"))
	_test_approx("Eye perception value", eye_buffs.get("perception", 0.0), 0.10)

	var flame_sigil = _create_sigil(SigilData.Rarity.UNCOMMON)
	flame_sigil.element = SigilData.Element.FLAME
	flame_sigil.symmetry = SigilData.Symmetry.NONE
	var flame_buffs = SigilBuffs.calculate_sigil_buffs(flame_sigil)
	_test("Flame element gives attack_speed buff", flame_buffs.has("attack_speed"))
	_test_approx("Flame attack_speed value", flame_buffs.get("attack_speed", 0.0), 0.08)

	# Test rarity multiplier on buffs
	var legendary_sigil = _create_sigil(SigilData.Rarity.LEGENDARY)
	legendary_sigil.element = SigilData.Element.EYE
	legendary_sigil.symmetry = SigilData.Symmetry.NONE
	var legendary_buffs = SigilBuffs.calculate_sigil_buffs(legendary_sigil)
	_test_approx("Legendary perception value (1.5x)", legendary_buffs.get("perception", 0.0), 0.15)

	var mythic_sigil = _create_sigil(SigilData.Rarity.MYTHIC)
	mythic_sigil.element = SigilData.Element.EYE
	mythic_sigil.symmetry = SigilData.Symmetry.NONE
	var mythic_buffs = SigilBuffs.calculate_sigil_buffs(mythic_sigil)
	_test_approx("Mythic perception value (2.0x)", mythic_buffs.get("perception", 0.0), 0.20)

	# Test combined buffs from multiple sigils
	var sigils: Array[SigilData] = [bilateral_sigil, eye_sigil]
	var combined = SigilBuffs.calculate_equipped_buffs(sigils)
	_test("Combined has defense", combined.has("defense"))
	_test("Combined has perception", combined.has("perception"))

	# Test apply_buffs
	var base_stats = {"defense": 10.0, "perception": 5.0, "speed": 8.0}
	var modified = SigilBuffs.apply_buffs(base_stats, {"defense": 0.10, "all_stats": 0.05})
	_test_approx("apply_buffs defense", modified.get("defense", 0.0), 11.5)  # 10 * (1 + 0.10 + 0.05)
	_test_approx("apply_buffs perception (all_stats)", modified.get("perception", 0.0), 5.25)  # 5 * 1.05

	# Test buff descriptions
	var descriptions = SigilBuffs.get_buff_descriptions({"defense": 0.10, "speed": 0.05})
	_test("get_buff_descriptions returns array", descriptions.size() >= 2)

	print("")

# =============================================================================
# SIGIL ABILITY TESTS
# =============================================================================

func _run_sigil_ability_tests() -> void:
	print("--- SigilAbility Tests ---")

	# Test ability creation from sigil
	var rare_sigil = _create_sigil(SigilData.Rarity.RARE)
	rare_sigil.element = SigilData.Element.EYE
	var ability = SigilAbility.create_for_sigil(rare_sigil)
	_test("create_for_sigil returns ability", ability != null)
	_test("Eye element creates RevealAbility", ability is SigilAbility.RevealAbility)

	# Test ability properties
	_test_eq("RevealAbility name", ability.get_ability_name(), "Reveal")
	_test_approx("RevealAbility base cooldown", ability.get_base_cooldown(), 45.0)
	_test_approx("RevealAbility base duration", ability.get_base_duration(), 8.0)

	# Test ability cannot be created for common sigil
	var common_sigil = _create_sigil(SigilData.Rarity.COMMON)
	var no_ability = SigilAbility.create_for_sigil(common_sigil)
	_test("Common sigil has no ability", no_ability == null)

	# Test each element creates correct ability
	var spiral_sigil = _create_sigil(SigilData.Rarity.RARE)
	spiral_sigil.element = SigilData.Element.SPIRAL
	_test("Spiral creates PhaseDashAbility", SigilAbility.create_for_sigil(spiral_sigil) is SigilAbility.PhaseDashAbility)

	var star_sigil = _create_sigil(SigilData.Rarity.RARE)
	star_sigil.element = SigilData.Element.STAR
	_test("Star creates RadiantBurstAbility", SigilAbility.create_for_sigil(star_sigil) is SigilAbility.RadiantBurstAbility)

	var void_sigil = _create_sigil(SigilData.Rarity.RARE)
	void_sigil.element = SigilData.Element.VOID
	_test("Void creates ShadowCloakAbility", SigilAbility.create_for_sigil(void_sigil) is SigilAbility.ShadowCloakAbility)

	var flame_sigil = _create_sigil(SigilData.Rarity.RARE)
	flame_sigil.element = SigilData.Element.FLAME
	_test("Flame creates ImmolationAuraAbility", SigilAbility.create_for_sigil(flame_sigil) is SigilAbility.ImmolationAuraAbility)

	var crown_sigil = _create_sigil(SigilData.Rarity.RARE)
	crown_sigil.element = SigilData.Element.CROWN
	_test("Crown creates RallyAbility", SigilAbility.create_for_sigil(crown_sigil) is SigilAbility.RallyAbility)

	# Test ability activation
	var test_ability = SigilAbility.create_for_sigil(rare_sigil)
	_test("can_activate initially true", test_ability.can_activate)
	_test("is_active initially false", not test_ability.is_active)

	var activated = test_ability.activate()
	_test("activate returns true", activated)
	_test("is_active after activate", test_ability.is_active)
	_test("can_activate false while active", not test_ability.can_activate)

	# Test deactivation
	test_ability.deactivate()
	_test("is_active false after deactivate", not test_ability.is_active)
	_test("remaining_cooldown set after deactivate", test_ability.remaining_cooldown > 0)
	_test("can_activate false during cooldown", not test_ability.can_activate)

	# Test cooldown reset
	test_ability.reset_cooldown()
	_test("reset_cooldown clears cooldown", test_ability.remaining_cooldown <= 0)
	_test("can_activate true after reset", test_ability.can_activate)

	# Test Mythic ability improvements
	var mythic_sigil = _create_sigil(SigilData.Rarity.MYTHIC)
	mythic_sigil.element = SigilData.Element.EYE
	var mythic_ability = SigilAbility.create_for_sigil(mythic_sigil)
	_test_approx("Mythic cooldown reduced (0.5x)", mythic_ability.get_cooldown(), 22.5)  # 45 * 0.5
	_test_approx("Mythic duration increased (1.5x)", mythic_ability.get_duration(), 12.0)  # 8 * 1.5

	print("")

# =============================================================================
# INTEGRATION TESTS
# =============================================================================

func _run_integration_tests() -> void:
	print("--- Integration Tests ---")

	# Test full workflow: create sigil, add to inventory, equip, calculate buffs
	var inventory = SigilInventory.new()

	# Create a rare sigil with good traits
	var sigil = SigilData.new()
	sigil.id = "integration_test_001"
	sigil.seed = "0xDEADBEEF"
	sigil.rarity = SigilData.Rarity.RARE
	sigil.element = SigilData.Element.STAR
	sigil.symmetry = SigilData.Symmetry.RADIAL6

	# Add and equip
	inventory.add_sigil(sigil)
	inventory.equip_sigil(sigil.id, "primary")

	# Get equipped sigils
	var equipped = inventory.get_equipped_sigils()
	_test_eq("Equipped sigils count", equipped.size(), 1)

	# Calculate buffs
	var buffs = SigilBuffs.calculate_equipped_buffs(equipped)
	_test("Star element gives damage buff", buffs.has("damage"))
	_test("Radial6 gives crit buff", buffs.has("crit"))

	# Create ability
	var ability = SigilAbility.create_for_sigil(equipped[0])
	_test("Rare sigil has ability", ability != null)
	_test("Star ability is RadiantBurst", ability is SigilAbility.RadiantBurstAbility)

	# Test synergy detection with second sigil
	var sigil2 = SigilData.new()
	sigil2.id = "integration_test_002"
	sigil2.seed = "0xCAFEBABE"
	sigil2.rarity = SigilData.Rarity.UNCOMMON
	sigil2.element = SigilData.Element.STAR  # Same element
	sigil2.symmetry = SigilData.Symmetry.BILATERAL
	sigil2.epoch_id = "epoch_test"

	var sigil3 = SigilData.new()
	sigil3.id = "integration_test_003"
	sigil3.seed = "0x12345678"
	sigil3.rarity = SigilData.Rarity.UNCOMMON
	sigil3.element = SigilData.Element.STAR  # Same element (3 total)
	sigil3.symmetry = SigilData.Symmetry.RADIAL4
	sigil3.epoch_id = "epoch_test"

	# Update first sigil's epoch
	sigil.epoch_id = "epoch_test"

	inventory.add_sigil(sigil2)
	inventory.add_sigil(sigil3)
	inventory.equip_sigil(sigil2.id, "secondary")
	inventory.equip_sigil(sigil3.id, "tertiary")

	# Check synergies
	var synergies = inventory.get_active_synergies()
	_test("Synergies detected", synergies.size() > 0)

	# Check for specific synergies
	var has_epoch_synergy = false
	var has_element_synergy = false
	for synergy in synergies:
		if synergy.get("type") == "same_epoch":
			has_epoch_synergy = true
		if synergy.get("type") == "element_mastery":
			has_element_synergy = true

	_test("Same Epoch synergy detected", has_epoch_synergy)
	_test("Element Mastery synergy detected (3 Star)", has_element_synergy)

	# Test synergy buffs
	var synergy_buffs = SigilBuffs.calculate_synergy_buffs(synergies)
	_test("Synergy buffs calculated", synergy_buffs.size() > 0)

	# Test combined buffs
	var all_buffs = SigilBuffs.calculate_all_buffs(equipped, synergies)
	_test("All buffs includes synergies", all_buffs.size() > buffs.size())

	# Clean up
	inventory.queue_free()
	print("")
