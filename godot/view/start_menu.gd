class_name StartMenu
extends CanvasLayer
## The test build's start menu: pick a hero (all 7), a stage (all 6) and the Tribulation (0 to 10), then Start.
## Keyboard: Left/Right hero, Up/Down stage, - and + (or [ and ]) Tribulation, Enter or Space start. Mouse works too.
## Everything is open here; unlocks belong to the account slice.

signal start_pressed

const MAX_PERIL: int = 10

var hero: int = 0
var stage: int = 0
var peril: int = 0

var root: Control
var hero_buttons: Array[Button] = []
var stage_buttons: Array[Button] = []
var peril_buttons: Array[Button] = []
var hero_info: Label
var stage_info: Label


func _init() -> void:
	name = "Menu"
	layer = 2
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(root)
	var back: ColorRect = ColorRect.new()
	back.color = Color(0.07, 0.09, 0.1)
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(back)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(center)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	col.custom_minimum_size = Vector2(980.0, 0.0)
	center.add_child(col)
	var title: Label = _label(col, "Sworn to the End  生死与共", 40)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var sub: Label = _label(col, "Godot test build: the fight with plain shapes", 18)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_label(col, "Hero  (Left / Right)", 18)
	var hr: HBoxContainer = _row(col)
	for i: int in TestAccount.heroes().size():
		var b: Button = _button(hr, TestAccount.hero_name(i))
		b.pressed.connect(_set_hero.bind(i))
		hero_buttons.append(b)
	hero_info = _label(col, "", 16)
	hero_info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_label(col, "Stage  (Up / Down)", 18)
	var sr: HBoxContainer = _row(col)
	for i: int in TestAccount.stages().size():
		var b: Button = _button(sr, "%d  %s" % [i + 1, TestAccount.stage_name(i)])
		b.pressed.connect(_set_stage.bind(i))
		stage_buttons.append(b)
	stage_info = _label(col, "", 16)
	_label(col, "Tribulation  (- / +)", 18)
	var pr: HBoxContainer = _row(col)
	for i: int in MAX_PERIL + 1:
		var b: Button = _button(pr, str(i))
		b.custom_minimum_size = Vector2(44.0, 0.0)
		b.pressed.connect(_set_peril.bind(i))
		peril_buttons.append(b)
	var go: Button = _button(col, "Start  (Enter)")
	go.add_theme_font_size_override("font_size", 26)
	go.pressed.connect(func() -> void: start_pressed.emit())
	var keys: Label = _label(col, "In the fight: WASD or arrows move  ·  Space Wind Step  ·  Esc or P pause  ·  1-4 pick a card  ·  R reroll  ·  B banish", 15)
	keys.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var note: Label = _label(col, "Test build: every hero, stage and Tribulation is open, and each hero starts as a fresh account's would (level 1, one star, no gear). Unlocks, gear, the Meridian Chart and saves come with the account part of the port.", 12)
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	note.modulate = Color(0.75, 0.75, 0.75)
	_refresh()


func _label(parent: Control, text: String, size: int) -> Label:
	var l: Label = Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	parent.add_child(l)
	return l


func _row(parent: Control) -> HBoxContainer:
	var r: HBoxContainer = HBoxContainer.new()
	r.add_theme_constant_override("separation", 6)
	parent.add_child(r)
	return r


func _button(parent: Control, text: String) -> Button:
	var b: Button = Button.new()
	b.text = text
	b.toggle_mode = true
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 16)
	parent.add_child(b)
	return b


func _set_hero(i: int) -> void:
	hero = posmod(i, hero_buttons.size())
	_refresh()


func _set_stage(i: int) -> void:
	stage = posmod(i, stage_buttons.size())
	_refresh()


func _set_peril(i: int) -> void:
	peril = clampi(i, 0, MAX_PERIL)
	_refresh()


func _refresh() -> void:
	for i: int in hero_buttons.size():
		hero_buttons[i].set_pressed_no_signal(i == hero)
		hero_buttons[i].modulate = TestAccount.hero_color(i) if i == hero else Color(0.8, 0.8, 0.8)
	for i: int in stage_buttons.size():
		stage_buttons[i].set_pressed_no_signal(i == stage)
	for i: int in peril_buttons.size():
		peril_buttons[i].set_pressed_no_signal(i == peril)
	var h: Dictionary = TestAccount.hero(hero)
	hero_info.text = "%s  ·  %s\n%s" % [str(h.get("name", "")), str(h.get("weapon", "")), str(h.get("trait", ""))]
	hero_info.modulate = TestAccount.hero_color(hero)
	stage_info.text = TestAccount.stage_info(stage) + ("" if peril == 0 else "   ·   Tribulation %d: tougher foes, more events" % peril)


## The menu's keys. Returns true when the key was used.
func key(code: Key) -> bool:
	match code:
		KEY_LEFT, KEY_A:
			_set_hero(hero - 1)
		KEY_RIGHT, KEY_D:
			_set_hero(hero + 1)
		KEY_UP, KEY_W:
			_set_stage(stage - 1)
		KEY_DOWN, KEY_S:
			_set_stage(stage + 1)
		KEY_MINUS, KEY_KP_SUBTRACT, KEY_BRACKETLEFT:
			_set_peril(peril - 1)
		KEY_EQUAL, KEY_PLUS, KEY_KP_ADD, KEY_BRACKETRIGHT:
			_set_peril(peril + 1)
		KEY_ENTER, KEY_KP_ENTER, KEY_SPACE:
			start_pressed.emit()
		_:
			return false
	return true
