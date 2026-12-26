class_name BuildReadout
extends ColorRect
## Inspect one equipped art at a time. Keep the picker and Resume in reach while the card scrolls.

signal resume_requested

var selected_id: String = ""
var buttons: Dictionary = {}
var tabs: HFlowContainer
var _sheet: PanelContainer
var _entries: Dictionary = {}
var list: VBoxContainer
var scroll: ScrollContainer
var resume_button: Button


func _init() -> void:
	visible = false
	color = Color(GameTheme.color("backdrop"), 0.78)
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	_sheet = PanelContainer.new()
	_sheet.theme_type_variation = "OverlayPanel"
	add_child(_sheet)
	resized.connect(_fit)
	var body: VBoxContainer = VBoxContainer.new()
	body.add_theme_constant_override("separation", 12)
	_sheet.add_child(body)
	var header: HBoxContainer = HBoxContainer.new()
	body.add_child(header)
	var title: Label = _text(header, "Current build", 31, "gold2")
	title.theme_type_variation = "HeadingLabel"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var paused: Label = _text(header, "Paused", 17, "mute")
	paused.custom_minimum_size.x = 88.0
	resume_button = Button.new()
	resume_button.theme_type_variation = "PrimaryButton"
	resume_button.focus_mode = Control.FOCUS_NONE
	resume_button.text = "Resume"
	resume_button.custom_minimum_size = Vector2(150.0, 48.0)
	resume_button.pressed.connect(func() -> void: resume_requested.emit())
	header.add_child(resume_button)
	tabs = HFlowContainer.new()
	tabs.add_theme_constant_override("h_separation", 7)
	tabs.add_theme_constant_override("v_separation", 6)
	body.add_child(tabs)
	scroll = ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(scroll)
	list = VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 12)
	scroll.add_child(list)


func _fit() -> void:
	_sheet.size = Vector2(minf(1000.0, size.x * 0.88), minf(666.0, size.y * 0.90))
	_sheet.position = ((size - _sheet.size) * 0.5).round()


static func _clear(container: Control) -> void:
	for child: Node in container.get_children():
		container.remove_child(child)
		child.queue_free()


func present(f: Fight, slots: Array[Dictionary], selected: String) -> void:
	_clear(tabs)
	buttons.clear()
	_entries.clear()
	for e: Dictionary in slots:
		var id: String = str(e["id"])
		if id == "":
			continue
		_entries[id] = e
		var button: Button = _tab(f, id, FightHud.art_name(f, id))
		button.custom_minimum_size = Vector2(58, 58)
		var icon: GlyphIcon = GlyphIcon.make(e, 44.0, str(e["look"]))
		button.add_child(icon)
		icon.set_anchors_and_offsets_preset(Control.PRESET_CENTER, Control.PRESET_MODE_MINSIZE)
	var totals: Button = _tab(f, "totals", "Run totals")
	totals.text = "Run totals"
	totals.custom_minimum_size = Vector2(134, 58)
	_select(f, selected if _entries.has(selected) else "totals")
	show()
	_fit()


func _tab(f: Fight, id: String, title: String) -> Button:
	var b: Button = Button.new()
	b.toggle_mode = true
	b.focus_mode = Control.FOCUS_NONE
	b.accessibility_name = title
	b.tooltip_text = title
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.pressed.connect(_on_tab.bind(weakref(f), id))
	tabs.add_child(b)
	buttons[id] = b
	return b


## The HUD outlives a run. Its hidden tabs must not keep the previous Fight alive.
func _on_tab(ref: WeakRef, id: String) -> void:
	var f: Fight = ref.get_ref() as Fight
	if f != null:
		_select(f, id)


func _select(f: Fight, id: String) -> void:
	selected_id = id
	for key: String in buttons:
		var b: Button = buttons[key]
		b.set_pressed_no_signal(key == id)
	_clear(list)
	var frame: PanelContainer = PanelContainer.new()
	list.add_child(frame)
	var card: VBoxContainer = VBoxContainer.new()
	card.add_theme_constant_override("separation", 12)
	frame.add_child(card)
	if id == "totals":
		_totals(f, card)
	else:
		_entry(f, _entries[id] as Dictionary, id, card)
	scroll.scroll_vertical = 0


static func _art(f: Fight, id: String) -> Dictionary:
	if f.data.arts.has(id):
		return f.data.arts[id]
	for u: Dictionary in f.data.all_unions():
		if u["id"] == id:
			return u
	return {}


static func _rule(parent: Control) -> void:
	var rule: TextureRect = TextureRect.new()
	rule.texture = GameTheme.rule_texture()
	rule.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	rule.stretch_mode = TextureRect.STRETCH_SCALE
	rule.custom_minimum_size.y = GameTheme.rule_height()
	rule.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(rule)


static func _column(parent: Control, title: String, ratio: float) -> VBoxContainer:
	var box: VBoxContainer = VBoxContainer.new()
	box.add_theme_constant_override("separation", 9)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.size_flags_stretch_ratio = ratio
	parent.add_child(box)
	_text(box, title, 19, "gold2")
	return box


static func _values(parent: Control, rows: Dictionary) -> void:
	for key: String in rows:
		var line: HBoxContainer = HBoxContainer.new()
		parent.add_child(line)
		var label: Label = _text(line, key, 17, "mute")
		label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		var value: Label = _text(line, str(rows[key]), 17, "jade")
		value.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		value.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		value.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT


func _entry(f: Fight, e: Dictionary, id: String, card: VBoxContainer) -> void:
	var art: Dictionary = _art(f, id)
	var union: bool = e["kind"] == "union"
	var heading: HBoxContainer = HBoxContainer.new()
	card.add_child(heading)
	var title: Label = _text(heading, str(art.get("name", id)), 25, "jade")
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var level: int = e["level"]
	var kind: String = str(e["kind"]).capitalize()
	_text(heading, kind if union else "%s   ·   Level %d / %d" % [kind, level, e["max"]], 16, "gold2")
	_rule(card)
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 32)
	card.add_child(row)
	var values: Dictionary = AbilityStats.rows(f, e)
	if not values.is_empty():
		var stats: VBoxContainer = _column(row, "Current stats", 1.0)
		_values(stats, values)
		if union or e["kind"] == "weapon":
			_text(stats, "Hit values are before armor, critical hits and target modifiers.", 15, "mute").autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var col: VBoxContainer = _column(row, "Union effect" if union else "Earned levels", 1.25)
	var levels: Array = art.get("levels", [])
	if levels.is_empty():
		_text(col, str(art.get("desc", "")), 17, "text").autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	for i: int in mini(level, levels.size()):
		var line: HBoxContainer = HBoxContainer.new()
		col.add_child(line)
		var latest: bool = i + 1 == level
		var badge: Label = _text(line, "Lv %d" % (i + 1), 17, "jade" if latest else "mute")
		badge.custom_minimum_size.x = 62.0
		badge.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		var effect: Label = _text(line, str(levels[i]), 17, "text")
		effect.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		effect.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	if e["look"] == "awake":
		var aw: Dictionary = art.get("awaken", {})
		_text(col, "Awakened · %s" % aw.get("name", ""), 19, "gold2").autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_text(col, str(aw.get("desc", "")), 17, "text").autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

	var results: PackedStringArray = PackedStringArray()
	if f.damage_by.has(id):
		var damage: float = f.damage_by[id]
		results.append("%s damage" % FightText.asc_num(roundf(damage)))
		results.append("Hits  %s" % FightText.asc_num(AccountNum.f(f.hits_by.get(id, 0))))
		results.append("Kills  %s" % FightText.asc_num(AccountNum.f(f.kills_by.get(id, 0))))
	var support: Dictionary = f.support_by.get(id, {})
	for key: String in support:
		results.append("%s  %s" % [key, AbilityStats._num(AccountNum.f(support[key]))])
	if not results.is_empty():
		_rule(card)
		_note(card, "This run", results, "jade")


static func _number(parent: Control, value: String, width: float, tone: String) -> void:
	var label: Label = _text(parent, value, 17, tone)
	label.custom_minimum_size.x = width
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT


func _totals(f: Fight, card: VBoxContainer) -> void:
	var heading: HBoxContainer = HBoxContainer.new()
	card.add_child(heading)
	_text(heading, "Run totals", 25, "jade").size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_text(heading, "%s damage dealt" % FightText.asc_num(roundf(f.damage_total)), 20, "gold2")
	_rule(card)
	var sources: Array = _entries.keys()
	for data: Dictionary in [f.damage_by, f.hits_by, f.kills_by, f.support_by]:
		for key: String in data:
			if not sources.has(key):
				sources.append(key)
	sources.sort_custom(func(a: String, b: String) -> bool: return f.damage_by.get(a, 0.0) > f.damage_by.get(b, 0.0))
	var header: HBoxContainer = HBoxContainer.new()
	card.add_child(header)
	header.add_theme_constant_override("separation", 8)
	_text(header, "Source", 17, "mute").size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_number(header, "Damage", 128, "mute")
	_number(header, "Share", 80, "mute")
	_number(header, "Hits", 90, "mute")
	_number(header, "Kills", 82, "mute")
	for source: String in sources:
		var line: HBoxContainer = HBoxContainer.new()
		line.add_theme_constant_override("separation", 8)
		card.add_child(line)
		var art: Dictionary = _art(f, source)
		var slot: Dictionary = _entries.get(source, {})
		line.add_child(GlyphIcon.make(art, 32, str(slot.get("look", ""))))
		var title: String = str(art.get("name", "Equipment" if source == "gear" else source.capitalize()))
		var name_label: Label = _text(line, title if title != "" else "Other", 18, "text")
		name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		name_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		var damage: float = f.damage_by.get(source, 0.0)
		var indirect: bool = damage == 0.0 and not f.hits_by.has(source) and not f.kills_by.has(source) and (
				slot.get("kind", "") in ["passive", "inscription"] or f.support_by.has(source))
		if indirect:
			_text(line, "Support", 16, "gold2")
		else:
			_damage_row(f, line, source, damage)
		var support: Dictionary = f.support_by.get(source, {})
		var parts: PackedStringArray = PackedStringArray()
		for key: String in support:
			parts.append("%s  %s" % [key, AbilityStats._num(AccountNum.f(support[key]))])
		if not parts.is_empty():
			_note(card, "This run", parts, "jade")
		if not slot.is_empty() and (indirect or slot["kind"] == "passive"):
			var bonuses: Dictionary = AbilityStats.rows(f, slot)
			parts.clear()
			for key: String in bonuses:
				parts.append("%s  %s" % [key, bonuses[key]])
			if not parts.is_empty():
				_note(card, "Current effects", parts, "mute")
	_text(card, "Damage includes bonuses from supporting arts. Select an icon to see its current effects.", 16, "mute").autowrap_mode = TextServer.AUTOWRAP_WORD_SMART


static func _note(card: Control, title: String, parts: PackedStringArray, tone: String) -> void:
	var note: Label = _text(card, title + "    ·    " + "    ·    ".join(parts), 16, tone)
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	note.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT


static func _damage_row(f: Fight, line: HBoxContainer, source: String, damage: float) -> void:
	var share: float = damage / f.damage_total if f.damage_total > 0.0 else 0.0
	var track: ColorRect = ColorRect.new()
	track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	track.color = GameTheme.color("line")
	track.custom_minimum_size = Vector2(125, 6)
	track.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	line.add_child(track)
	var fill: ColorRect = ColorRect.new()
	fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	fill.color = GameTheme.color("jade")
	fill.anchor_right = clampf(share, 0.0, 1.0)
	fill.anchor_bottom = 1.0
	track.add_child(fill)
	_number(line, FightText.asc_num(roundf(damage)), 128, "jade")
	_number(line, "<1%" if share > 0.0 and share < 0.005 else FightText.pct(share), 80, "gold2")
	_number(line, FightText.asc_num(AccountNum.f(f.hits_by.get(source, 0))), 90, "text")
	_number(line, FightText.asc_num(AccountNum.f(f.kills_by.get(source, 0))), 82, "text")


static func _text(parent: Control, value: String, px: int, tone: String) -> Label:
	var label: Label = Label.new()
	label.text = value
	label.add_theme_font_size_override("font_size", px)
	label.add_theme_color_override("font_color", GameTheme.color(tone))
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(label)
	return label
