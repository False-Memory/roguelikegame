class_name BuildReadout
extends ColorRect
## A snapshot of the hero's equipped arts. The one tapped leads, then the rest in HUD order.
## Only earned levels are shown. The header stays in reach while the list scrolls.

signal resume_requested

var list: VBoxContainer
var scroll: ScrollContainer
var resume_button: Button


func _init() -> void:
	visible = false
	color = Color(GameTheme.color("backdrop"), 0.78)
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var sheet: PanelContainer = PanelContainer.new()
	sheet.theme_type_variation = "OverlayPanel"
	add_child(sheet)
	sheet.anchor_left = 0.14
	sheet.anchor_right = 0.86
	sheet.anchor_top = 0.07
	sheet.anchor_bottom = 0.93
	var body: VBoxContainer = VBoxContainer.new()
	body.add_theme_constant_override("separation", 16)
	sheet.add_child(body)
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
	scroll = ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(scroll)
	list = VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 12)
	scroll.add_child(list)


func present(f: Fight, slots: Array[Dictionary], selected: String) -> void:
	for child: Node in list.get_children():
		list.remove_child(child)
		child.queue_free()
	for first: bool in [true, false]:
		for e: Dictionary in slots:
			var id: String = str(e["id"])
			if id != "" and (id == selected) == first:
				_entry(f, e, id, first)
	scroll.scroll_vertical = 0
	show()


func _entry(f: Fight, e: Dictionary, id: String, selected: bool) -> void:
	var art: Dictionary = f.data.arts.get(id, {})
	var union: bool = e["kind"] == "union"
	if union:
		for u: Dictionary in f.data.all_unions():
			if u["id"] == id:
				art = u
				break
	var frame: PanelContainer = PanelContainer.new()
	list.add_child(frame)
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	frame.add_child(row)
	var icon: GlyphIcon = GlyphIcon.make(art, 60.0 if selected else 46.0, str(e["look"]))
	icon.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	row.add_child(icon)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	var heading: HBoxContainer = HBoxContainer.new()
	col.add_child(heading)
	var title: Label = _text(heading, str(art.get("name", id)), 25 if selected else 21, "jade" if selected else "text")
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var level: int = e["level"]
	var kind: String = str(e["kind"]).capitalize()
	_text(heading, kind if union else "%s   ·   Level %d / %d" % [kind, level, e["max"]], 16, "gold2")
	var rule: TextureRect = TextureRect.new()
	rule.texture = GameTheme.rule_texture()
	rule.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	rule.stretch_mode = TextureRect.STRETCH_SCALE
	rule.custom_minimum_size.y = GameTheme.rule_height()
	rule.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_child(rule)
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


static func _text(parent: Control, value: String, px: int, tone: String) -> Label:
	var label: Label = Label.new()
	label.text = value
	label.add_theme_font_size_override("font_size", px)
	label.add_theme_color_override("font_color", GameTheme.color(tone))
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(label)
	return label
