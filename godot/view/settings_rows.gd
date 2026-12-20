class_name SettingsRows
extends RefCounted
## The settings rows of the lobby's Settings dialog and of the pause (hud.js hudExt.settings, the rows sound.js and
## hud.js register): Gameplay, "Maxed level-up" (Ask or a boon to take by itself); Sound, the sound on or off and
## the master, music and effects volumes (0 to 100 % in steps of 5). A change is kept at once (GameSettings) and
## told through changed(which): "auto", "mute", "master", "music" or "effects".
## Left out of the port: the browser game's graphics rows (quality, render scale, shadows, effects, the 3D or Classic
## view); the Godot build has one view and no graphics settings yet.

## [id, the short name the row shows]: hud.js hudAutoBoons.
const AUTO: Array = [["", "Ask"], ["ginseng", "Ginseng"], ["pouch", "Jade"], ["stone", "Stone"]]
const VOLUMES: Array = [["master", "Master volume"], ["music", "Music"], ["effects", "Effects"]]


## Builds the rows into parent. compact: two lines (the pause), else a line per setting (the dialog).
static func build(parent: Control, s: GameSettings, changed: Callable, compact: bool = false) -> void:
	var box: Control
	if compact:
		box = VBoxContainer.new()
		(box as VBoxContainer).add_theme_constant_override("separation", 6)
	else:
		box = VBoxContainer.new()
		(box as VBoxContainer).add_theme_constant_override("separation", 10)
	box.name = "SettingsRows"
	parent.add_child(box)
	var first: HBoxContainer = _line(box)
	if not compact:
		_head(first, "Gameplay")
		first = _line(box)
	_label(first, "Maxed level-up", 15)
	var group: ButtonGroup = ButtonGroup.new()
	for a: Variant in AUTO:
		var id: String = (a as Array)[0]
		var b: Button = Button.new()
		b.text = (a as Array)[1]
		b.name = "Auto" + (b.text as String)
		b.toggle_mode = true
		b.button_group = group
		b.focus_mode = Control.FOCUS_NONE
		b.theme_type_variation = "ChipButton"
		b.button_pressed = s.auto_boon == id
		b.pressed.connect(func() -> void:
			s.set_auto_boon(id)
			changed.call("auto"))
		first.add_child(b)
	var line: HBoxContainer = first
	if compact:
		_gap(line)
	else:
		_head(_line(box), "Sound")
		line = _line(box)
	_label(line, "Sound", 15)
	var on: CheckButton = CheckButton.new()
	on.name = "SoundOn"
	on.focus_mode = Control.FOCUS_NONE
	on.button_pressed = not s.mute
	on.toggled.connect(func(v: bool) -> void:
		s.set_mute(not v)
		changed.call("mute"))
	line.add_child(on)
	if compact:
		line = _line(box)
	for a: Variant in VOLUMES:
		var k: String = (a as Array)[0]
		if not compact:
			line = _line(box)
		var title: String = (a as Array)[1]
		_label(line, title, 15)
		var sl: HSlider = HSlider.new()
		sl.name = "Vol" + k.capitalize()
		sl.min_value = 0.0
		sl.max_value = 1.0
		sl.step = 0.05
		sl.focus_mode = Control.FOCUS_NONE
		sl.custom_minimum_size = Vector2(150.0 if compact else 220.0, 20.0)
		sl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		var cur: float = s.get(k)
		sl.value = cur
		line.add_child(sl)
		var pct: Label = _label(line, _pct(cur), 15)
		pct.custom_minimum_size = Vector2(44.0, 0.0)
		sl.value_changed.connect(func(v: float) -> void:
			s.set_volume(k, v)
			pct.text = _pct(v)
			changed.call(k))
		if compact:
			_gap(line)


static func _pct(v: float) -> String:
	return "%d%%" % roundi(v * 100.0)


static func _line(parent: Control) -> HBoxContainer:
	var r: HBoxContainer = HBoxContainer.new()
	r.add_theme_constant_override("separation", 8)
	r.alignment = BoxContainer.ALIGNMENT_CENTER
	parent.add_child(r)
	return r


static func _gap(parent: Control) -> void:
	var c: Control = Control.new()
	c.custom_minimum_size = Vector2(18.0, 0.0)
	parent.add_child(c)


static func _head(parent: Control, text: String) -> void:
	var l: Label = _label(parent, text, 13)
	l.theme_type_variation = "KickerLabel"
	l.uppercase = true


static func _label(parent: Control, text: String, size: int) -> Label:
	var l: Label = Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	parent.add_child(l)
	return l
