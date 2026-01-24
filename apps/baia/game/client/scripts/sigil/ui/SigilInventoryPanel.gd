## SigilInventoryPanel - UI panel for viewing and equipping sigils
##
## Shows player's sigil collection with filtering, sorting, and equip slots.
## Displays sigil details, buffs, and abilities on selection.
@tool
class_name SigilInventoryPanel
extends PanelContainer

# =============================================================================
# SIGNALS
# =============================================================================

signal sigil_selected(sigil: SigilData)
signal equip_requested(sigil_id: String, slot: String)
signal unequip_requested(slot: String)
signal ability_requested(sigil_id: String)
signal panel_closed()

# =============================================================================
# EXPORTS
# =============================================================================

@export var inventory: SigilInventory

# =============================================================================
# UI REFERENCES (assigned in _ready or via scene)
# =============================================================================

var _title_label: Label
var _close_button: Button
var _equipped_container: HBoxContainer
var _grid_container: GridContainer
var _detail_panel: PanelContainer
var _filter_dropdown: OptionButton
var _sort_dropdown: OptionButton

# Equipped slot buttons
var _slot_buttons: Dictionary = {}  # slot_name -> Button

# Detail view elements
var _detail_name: Label
var _detail_rarity: Label
var _detail_element: Label
var _detail_symmetry: Label
var _detail_buffs: RichTextLabel
var _detail_ability: RichTextLabel
var _detail_synergies: RichTextLabel
var _equip_button: Button
var _unequip_button: Button
var _activate_button: Button

# State
var _selected_sigil: SigilData = null
var _sigil_buttons: Dictionary = {}  # sigil_id -> Button
var _current_filter: String = "all"
var _current_sort: String = "rarity"

# =============================================================================
# LIFECYCLE
# =============================================================================

func _ready() -> void:
	_build_ui()
	_connect_signals()

	if inventory:
		_refresh_inventory()
		_refresh_equipped_slots()

func _build_ui() -> void:
	# Main layout
	custom_minimum_size = Vector2(600, 500)

	var main_vbox = VBoxContainer.new()
	main_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	main_vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL
	add_child(main_vbox)

	# Header
	var header = HBoxContainer.new()
	main_vbox.add_child(header)

	_title_label = Label.new()
	_title_label.text = "Sigil Collection"
	_title_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(_title_label)

	_close_button = Button.new()
	_close_button.text = "X"
	_close_button.pressed.connect(_on_close_pressed)
	header.add_child(_close_button)

	# Equipped slots row
	var equipped_label = Label.new()
	equipped_label.text = "Equipped:"
	main_vbox.add_child(equipped_label)

	_equipped_container = HBoxContainer.new()
	main_vbox.add_child(_equipped_container)

	for slot in SigilInventory.SLOTS:
		var slot_btn = Button.new()
		slot_btn.text = "[Empty]"
		slot_btn.custom_minimum_size = Vector2(120, 60)
		slot_btn.pressed.connect(_on_slot_pressed.bind(slot))
		_equipped_container.add_child(slot_btn)
		_slot_buttons[slot] = slot_btn

	# Separator
	main_vbox.add_child(HSeparator.new())

	# Filter/Sort row
	var filter_row = HBoxContainer.new()
	main_vbox.add_child(filter_row)

	filter_row.add_child(Label.new())
	filter_row.get_child(0).text = "Filter:"

	_filter_dropdown = OptionButton.new()
	_filter_dropdown.add_item("All", 0)
	_filter_dropdown.add_item("Eye", 1)
	_filter_dropdown.add_item("Spiral", 2)
	_filter_dropdown.add_item("Star", 3)
	_filter_dropdown.add_item("Void", 4)
	_filter_dropdown.add_item("Flame", 5)
	_filter_dropdown.add_item("Crown", 6)
	_filter_dropdown.item_selected.connect(_on_filter_changed)
	filter_row.add_child(_filter_dropdown)

	filter_row.add_child(Label.new())
	filter_row.get_child(2).text = "  Sort:"

	_sort_dropdown = OptionButton.new()
	_sort_dropdown.add_item("Rarity", 0)
	_sort_dropdown.add_item("Element", 1)
	_sort_dropdown.add_item("Name", 2)
	_sort_dropdown.item_selected.connect(_on_sort_changed)
	filter_row.add_child(_sort_dropdown)

	# Main content split
	var content_split = HSplitContainer.new()
	content_split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	main_vbox.add_child(content_split)

	# Grid scroll
	var grid_scroll = ScrollContainer.new()
	grid_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	grid_scroll.custom_minimum_size = Vector2(300, 0)
	content_split.add_child(grid_scroll)

	_grid_container = GridContainer.new()
	_grid_container.columns = 4
	_grid_container.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid_scroll.add_child(_grid_container)

	# Detail panel
	_detail_panel = PanelContainer.new()
	_detail_panel.custom_minimum_size = Vector2(250, 0)
	content_split.add_child(_detail_panel)

	var detail_vbox = VBoxContainer.new()
	_detail_panel.add_child(detail_vbox)

	_detail_name = Label.new()
	_detail_name.text = "Select a sigil"
	detail_vbox.add_child(_detail_name)

	_detail_rarity = Label.new()
	detail_vbox.add_child(_detail_rarity)

	_detail_element = Label.new()
	detail_vbox.add_child(_detail_element)

	_detail_symmetry = Label.new()
	detail_vbox.add_child(_detail_symmetry)

	detail_vbox.add_child(HSeparator.new())

	var buffs_label = Label.new()
	buffs_label.text = "Buffs:"
	detail_vbox.add_child(buffs_label)

	_detail_buffs = RichTextLabel.new()
	_detail_buffs.custom_minimum_size = Vector2(0, 80)
	_detail_buffs.fit_content = true
	detail_vbox.add_child(_detail_buffs)

	var ability_label = Label.new()
	ability_label.text = "Ability:"
	detail_vbox.add_child(ability_label)

	_detail_ability = RichTextLabel.new()
	_detail_ability.custom_minimum_size = Vector2(0, 60)
	_detail_ability.fit_content = true
	detail_vbox.add_child(_detail_ability)

	var synergies_label = Label.new()
	synergies_label.text = "Synergies:"
	detail_vbox.add_child(synergies_label)

	_detail_synergies = RichTextLabel.new()
	_detail_synergies.custom_minimum_size = Vector2(0, 60)
	_detail_synergies.fit_content = true
	detail_vbox.add_child(_detail_synergies)

	# Action buttons
	var action_row = HBoxContainer.new()
	detail_vbox.add_child(action_row)

	_equip_button = Button.new()
	_equip_button.text = "Equip"
	_equip_button.pressed.connect(_on_equip_pressed)
	_equip_button.disabled = true
	action_row.add_child(_equip_button)

	_unequip_button = Button.new()
	_unequip_button.text = "Unequip"
	_unequip_button.pressed.connect(_on_unequip_pressed)
	_unequip_button.disabled = true
	action_row.add_child(_unequip_button)

	_activate_button = Button.new()
	_activate_button.text = "Activate"
	_activate_button.pressed.connect(_on_activate_pressed)
	_activate_button.disabled = true
	action_row.add_child(_activate_button)

func _connect_signals() -> void:
	if inventory:
		inventory.sigil_added.connect(_on_sigil_added)
		inventory.sigil_removed.connect(_on_sigil_removed)
		inventory.sigil_equipped.connect(_on_sigil_equipped)
		inventory.sigil_unequipped.connect(_on_sigil_unequipped)
		inventory.synergies_changed.connect(_on_synergies_changed)

# =============================================================================
# PUBLIC API
# =============================================================================

func set_inventory(inv: SigilInventory) -> void:
	if inventory:
		inventory.sigil_added.disconnect(_on_sigil_added)
		inventory.sigil_removed.disconnect(_on_sigil_removed)
		inventory.sigil_equipped.disconnect(_on_sigil_equipped)
		inventory.sigil_unequipped.disconnect(_on_sigil_unequipped)
		inventory.synergies_changed.disconnect(_on_synergies_changed)

	inventory = inv

	if inventory:
		_connect_signals()
		_refresh_inventory()
		_refresh_equipped_slots()

func select_sigil(sigil_id: String) -> void:
	if inventory and inventory.has_sigil(sigil_id):
		_selected_sigil = inventory.get_sigil(sigil_id)
		_update_detail_view()
		_update_grid_selection()
		sigil_selected.emit(_selected_sigil)

func clear_selection() -> void:
	_selected_sigil = null
	_update_detail_view()
	_update_grid_selection()

# =============================================================================
# UI REFRESH
# =============================================================================

func _refresh_inventory() -> void:
	# Clear existing buttons
	for child in _grid_container.get_children():
		child.queue_free()
	_sigil_buttons.clear()

	if not inventory:
		return

	# Get and filter sigils
	var sigils = inventory.get_all_sigils()
	sigils = _apply_filter(sigils)
	sigils = _apply_sort(sigils)

	# Create buttons
	for sigil in sigils:
		var btn = Button.new()
		btn.text = _get_sigil_button_text(sigil)
		btn.custom_minimum_size = Vector2(70, 70)
		btn.tooltip_text = sigil.intention if sigil.intention else sigil.get_element_name()
		btn.modulate = sigil.get_rarity_color()
		btn.pressed.connect(_on_sigil_button_pressed.bind(sigil.id))
		_grid_container.add_child(btn)
		_sigil_buttons[sigil.id] = btn

	_update_grid_selection()

func _refresh_equipped_slots() -> void:
	if not inventory:
		return

	for slot in SigilInventory.SLOTS:
		var sigil = inventory.get_equipped_sigil(slot)
		var btn = _slot_buttons[slot]

		if sigil:
			btn.text = sigil.get_element_name()
			btn.modulate = sigil.get_rarity_color()
		else:
			btn.text = "[Empty]"
			btn.modulate = Color.WHITE

func _update_detail_view() -> void:
	if not _selected_sigil:
		_detail_name.text = "Select a sigil"
		_detail_rarity.text = ""
		_detail_element.text = ""
		_detail_symmetry.text = ""
		_detail_buffs.text = ""
		_detail_ability.text = ""
		_detail_synergies.text = ""
		_equip_button.disabled = true
		_unequip_button.disabled = true
		_activate_button.disabled = true
		return

	var sigil = _selected_sigil

	_detail_name.text = sigil.intention if sigil.intention else "Sigil #%s" % sigil.id.left(8)
	_detail_rarity.text = sigil.get_rarity_name()
	_detail_rarity.modulate = sigil.get_rarity_color()
	_detail_element.text = "Element: %s" % sigil.get_element_name()
	_detail_symmetry.text = "Symmetry: %s" % sigil.get_symmetry_name()

	# Buffs
	if sigil.has_passive_buffs():
		var buffs = SigilBuffs.calculate_sigil_buffs(sigil)
		var buff_lines = SigilBuffs.get_buff_descriptions(buffs)
		_detail_buffs.text = "\n".join(buff_lines) if buff_lines else "None"
	else:
		_detail_buffs.text = "(Requires Uncommon+)"

	# Ability
	if sigil.has_ability():
		var ability = SigilAbility.create_for_sigil(sigil)
		if ability:
			_detail_ability.text = "%s\n%s\nCooldown: %.0fs" % [
				ability.get_ability_name(),
				ability.get_description(),
				ability.get_cooldown()
			]
		else:
			_detail_ability.text = "Unknown"
	else:
		_detail_ability.text = "(Requires Rare+)"

	# Synergies (potential)
	_detail_synergies.text = _get_potential_synergies_text(sigil)

	# Button states
	var is_equipped = inventory.is_sigil_equipped(sigil.id) if inventory else false
	_equip_button.disabled = is_equipped
	_unequip_button.disabled = not is_equipped
	_activate_button.disabled = not sigil.has_ability()

func _update_grid_selection() -> void:
	for sigil_id in _sigil_buttons:
		var btn = _sigil_buttons[sigil_id]
		if _selected_sigil and sigil_id == _selected_sigil.id:
			btn.flat = false
		else:
			btn.flat = true

# =============================================================================
# FILTERING AND SORTING
# =============================================================================

func _apply_filter(sigils: Array[SigilData]) -> Array[SigilData]:
	if _current_filter == "all":
		return sigils

	var filtered: Array[SigilData] = []
	for sigil in sigils:
		var element_name = sigil.get_element_name().to_lower()
		if element_name == _current_filter.to_lower():
			filtered.append(sigil)
	return filtered

func _apply_sort(sigils: Array[SigilData]) -> Array[SigilData]:
	var sorted_sigils = sigils.duplicate()

	match _current_sort:
		"rarity":
			sorted_sigils.sort_custom(func(a, b): return a.rarity > b.rarity)
		"element":
			sorted_sigils.sort_custom(func(a, b): return a.element < b.element)
		"name":
			sorted_sigils.sort_custom(func(a, b): return a.intention < b.intention)

	return sorted_sigils

# =============================================================================
# HELPERS
# =============================================================================

func _get_sigil_button_text(sigil: SigilData) -> String:
	var element_char = sigil.get_element_name()[0]
	var rarity_char = sigil.get_rarity_name()[0]
	return "%s\n%s" % [element_char, rarity_char]

func _get_potential_synergies_text(sigil: SigilData) -> String:
	var lines: Array[String] = []

	# Check epoch
	if not sigil.epoch_id.is_empty():
		lines.append("Epoch: %s" % sigil.epoch_id.left(8))

	# Check lineage
	if not sigil.parent_id.is_empty():
		lines.append("Has parent sigil")
	if sigil.fork_ids.size() > 0:
		lines.append("Has %d forks" % sigil.fork_ids.size())

	# Check ritual
	if not sigil.ritual_id.is_empty():
		lines.append("From ritual")

	return "\n".join(lines) if lines else "None detected"

# =============================================================================
# EVENT HANDLERS
# =============================================================================

func _on_close_pressed() -> void:
	panel_closed.emit()
	hide()

func _on_slot_pressed(slot: String) -> void:
	if not inventory:
		return

	var sigil = inventory.get_equipped_sigil(slot)
	if sigil:
		_selected_sigil = sigil
		_update_detail_view()
		_update_grid_selection()
		sigil_selected.emit(sigil)

func _on_sigil_button_pressed(sigil_id: String) -> void:
	select_sigil(sigil_id)

func _on_filter_changed(index: int) -> void:
	match index:
		0: _current_filter = "all"
		1: _current_filter = "eye"
		2: _current_filter = "spiral"
		3: _current_filter = "star"
		4: _current_filter = "void"
		5: _current_filter = "flame"
		6: _current_filter = "crown"

	_refresh_inventory()

func _on_sort_changed(index: int) -> void:
	match index:
		0: _current_sort = "rarity"
		1: _current_sort = "element"
		2: _current_sort = "name"

	_refresh_inventory()

func _on_equip_pressed() -> void:
	if _selected_sigil:
		# Find first empty slot or use primary
		var target_slot = "primary"
		if inventory:
			for slot in SigilInventory.SLOTS:
				if inventory.get_equipped_sigil(slot) == null:
					target_slot = slot
					break
		equip_requested.emit(_selected_sigil.id, target_slot)

func _on_unequip_pressed() -> void:
	if _selected_sigil and inventory:
		var slot = inventory.get_sigil_slot(_selected_sigil.id)
		if not slot.is_empty():
			unequip_requested.emit(slot)

func _on_activate_pressed() -> void:
	if _selected_sigil and _selected_sigil.has_ability():
		ability_requested.emit(_selected_sigil.id)

# Inventory signals
func _on_sigil_added(_sigil: SigilData) -> void:
	_refresh_inventory()

func _on_sigil_removed(_sigil_id: String) -> void:
	if _selected_sigil and _selected_sigil.id == _sigil_id:
		clear_selection()
	_refresh_inventory()

func _on_sigil_equipped(_sigil_id: String, _slot: String) -> void:
	_refresh_equipped_slots()
	_update_detail_view()

func _on_sigil_unequipped(_sigil_id: String, _slot: String) -> void:
	_refresh_equipped_slots()
	_update_detail_view()

func _on_synergies_changed(_active_synergies: Array) -> void:
	_update_detail_view()
