class_name FightHud
extends CanvasLayer
## What the player reads during a fight: health, qi and level, time, kills, Jade, Wind Step, the master's bar, the
## stage event's warning and banner, announcements, the card panel (level-up, chest, shrine blessing), the pause
## overlay and the result screen. Built in code; the look is the game's theme (GameTheme, data/view/theme.json). It reads the
## fight and the driver's events; buttons only send signals to GameMain, which calls the fight's choice API.
## The JavaScript original is src/screens/hud.js. With touch in use (set_touch) it shows hud.js's Wind Step button
## and a pause button, draws game.js's drag stick, and its hints and buttons say "tap" in place of the keys.

signal card_clicked(i: int)
signal reroll_clicked
signal banish_clicked
signal descend_clicked
signal resume_clicked
signal restart_clicked
signal menu_clicked
## The choice's "Auto-select on level-up" button, and the turning off of auto-select (the HUD chip, the pause's bar).
signal auto_clicked
signal auto_off_clicked
signal dodge_off_clicked
## A settings row of the pause changed (SettingsRows: auto, mute, master, music, effects).
signal setting_changed(which: String)
## "Skip tutorial" in the coach's panel or under the cards.
signal coach_skipped

const NOTE_SECS: float = 3.5
## A level-up card: its width, its least and most height, the space inside its border (left+right, top+bottom),
## the gap between its lines, and its description's text size (CARD_DESC_SMALL when the text is long).
const CARD_W: float = 286.0
const CARD_H: float = 310.0
const CARD_MAX_H: float = 440.0
## The card's icon (hud.css .ov-icon: the glyph, large, between the kind and the name).
const CARD_ICON: float = 72.0
const CARD_PAD_X: float = 36.0
const CARD_PAD_Y: float = 34.0
const CARD_SEP: int = 10
const CARD_DESC: int = 15
const CARD_DESC_SMALL: int = 13
## The tutorial's panel: its width and its top, under the health, lives and ward.
const COACH_W: float = 330.0
const ADVICE_GAP: int = 8
const COACH_Y: float = 144.0

var root: Control
## Health (with its numbers), and qi toward the next level under it.
var hp_bar: VitalBar
var xp_bar: VitalBar
var name_label: Label
var level_label: Label
## The hero's portrait at the top left (drawn for the hero of this screen, Fight.mine).
var portrait: HeroPortrait
const PORTRAIT: float = 60.0
var time_label: Label
## The way to the master (or through the floor), under the clock.
var time_bar: VitalBar
var kills_label: Label
var next_label: Label
var jade_label: Label
## Wind Step beside the build bar, with its key; the touch button shows the same state.
var wind: WindStep
var wind_box: PanelContainer
## Lives, the ward and the terrain's boosts, as small marks under the health: {mark: its chip}.
var buffs: Dictionary = {}
var buff_row: HBoxContainer
## The arts held, as slots with their levels, along the bottom (BuildBar; hud.js hudBuild).
var build_bar: BuildBar
var readout: BuildReadout
var master_box: PanelContainer
var master_label: Label
var master_bar: VitalBar
var banner: PanelContainer
var banner_title: Label
var banner_desc: Label
var banner_icon: GlyphIcon
var banner_bar: VitalBar
var notes_box: VBoxContainer
var hurt_flash: ColorRect
var moon_tint: ColorRect
## The tutorial's panel under the health bar (coach): what to do now, and its Skip button.
var coach_box: PanelContainer
var coach_title: Label
var coach_text: Label
var coach_skip: Button
## The tutorial's words over the cards (advise), the card it points at (-1: none), and its Skip button there.
var advice_label: Label
var advice_skip: Button
var _advised: int = -1
var cards_panel: Control
var cards_title: Label
var cards_kicker: Label
var cards_row: HBoxContainer
var card_buttons: Array[Button] = []
var card_names: Array[Label] = []
var card_kinds: Array[Label] = []
var card_icons: Array[GlyphIcon] = []
var card_descs: Array[Label] = []
var card_frames: Array[ChoiceFrame] = []
var card_levels: Array[ChoiceLevel] = []
var card_hints: Array[Label] = []
var _cards_column: VBoxContainer
var reroll_button: Button
var banish_button: Button
var descend_button: Button
var cards_hint: Label
var pause_panel: Control
var pause_kicker: Label
## The pause's independently scrolling build, stats and trial lists above the controls.
var pause_cols: Array[VBoxContainer] = []
var pause_info: Label
var result_panel: Control
var result_kicker: Label
var result_title: Label
var result_face: HeroPortrait
var result_stage: GlyphIcon
## The run's numbers as tiles, under the title (RunResult.tally).
var result_tally: HBoxContainer
## The results' two columns (RunResult): what was gained and the record of the run (its graph, damage, final build).
var result_cols: Array[VBoxContainer] = []
var wave_label: Label
var peril_label: Label
var chips_label: Label
## What the results' graphs show, sampled while the run is played.
var run_log: RunLog = RunLog.new()
var auto_chip: Button
## The developers' auto-dodge: whether this player has it (GameMain.dodge_allowed), and its chip while it is on.
var dev: bool = false
var dodge_chip: Button
var auto_button: Button
var pause_auto: HBoxContainer
var pause_auto_label: Label
var pause_settings: VBoxContainer
## The player's settings (auto-select and sound), shown and changed in the pause; null: no rows.
var settings: GameSettings = null
## The run's start (RunBank.start's value; GameMain sets it): the Vows in force and what the Jade shown is worth.
var run_start: Dictionary = {}
## The climb's purse so far (RunBank.purse_now; GameMain keeps it), {} off the climb.
var purse: Dictionary = {}
## Once the Ascent began, the trial's Jade as the bank will pay it (RunBank.sealed_now; GameMain keeps it), else -1.
var trial_jade: float = -1.0

var _notes: Array[Control] = []
var _note_t: Array[float] = []
var _hurt: float = 0.0
var _hp_w: float = 250.0
var _bar_w: float = 460.0
## Touch (set_touch): whether it is in use, the buttons and stick drawn over the fight, the top-right column (moved
## left of the pause button), the buttons whose text names a key ([button, text with the key]).
var touch_on: bool = false
var pad: TouchPad
var _top_right: VBoxContainer
var _keyed: Array[Array] = []
## What the hint under the cards and the pause's last line were made from (set again when touch turns on or off).
var _hand_n: int = 0
var _banishing: bool = false
var _seed: int = 0


var pause_title: Label
var pause_restart: Button
var pause_menu: Button
var result_restart: Button


func _init() -> void:
	name = "Hud"
	layer = 1
	GameTheme.install()
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	# A dark shade behind the top row and the bottom, so the numbers read over the courtyard (hud.css #hud::before).
	var shade_top: TextureRect = _shade(true)
	shade_top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	shade_top.offset_bottom = 128.0
	var shade_bottom: TextureRect = _shade(false)
	shade_bottom.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	shade_bottom.offset_top = -110.0
	moon_tint = _rect(root, Color(0.8, 0.05, 0.05, 0.13))
	moon_tint.set_anchors_preset(Control.PRESET_FULL_RECT)
	moon_tint.visible = false
	hurt_flash = _rect(root, Color(1.0, 0.1, 0.1, 0.0))
	hurt_flash.set_anchors_preset(Control.PRESET_FULL_RECT)
	# Top left: the hero's plate (hud.js hud-portrait in the Sect Hall's bar), the marks of what is on the hero under it.
	var plate: PanelContainer = _plate(root)
	plate.position = Vector2(14.0, 12.0)
	var tlr: HBoxContainer = _row(plate, 10)
	portrait = HeroPortrait.make(0, PORTRAIT, PORTRAIT)
	portrait.circle = true
	portrait.focus_y = 0.22
	portrait.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	portrait.border = TestAccount.hero_color(0)
	tlr.add_child(portrait)
	var tl: VBoxContainer = VBoxContainer.new()
	tl.add_theme_constant_override("separation", 3)
	tl.alignment = BoxContainer.ALIGNMENT_CENTER
	tl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tlr.add_child(tl)
	var names: HBoxContainer = _row(tl, 8)
	name_label = _label(names, "", 18)
	name_label.theme_type_variation = "HeadingLabel"
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	level_label = _label(names, "Level 1", 16)
	level_label.add_theme_color_override("font_color", GameTheme.color("jade"))
	hp_bar = VitalBar.make("bar_hp", _hp_w, 22.0, true)
	hp_bar.warn_under = 0.3
	tl.add_child(hp_bar)
	# Qi toward the next level, under the health.
	xp_bar = VitalBar.make("bar_xp", _hp_w, 10.0)
	tl.add_child(xp_bar)
	buff_row = _row(root, 6)
	buff_row.position = Vector2(14.0, 110.0)
	# Top centre: the clock's plate (time, wave, the way to the master), the kills and the master's clock under it.
	var tc: VBoxContainer = VBoxContainer.new()
	tc.set_anchors_preset(Control.PRESET_CENTER_TOP)
	tc.offset_left = -240.0
	tc.offset_right = 240.0
	tc.offset_top = 12.0
	tc.alignment = BoxContainer.ALIGNMENT_BEGIN
	tc.add_theme_constant_override("separation", 6)
	tc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(tc)
	var clock: PanelContainer = _plate(tc)
	clock.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var cl: VBoxContainer = VBoxContainer.new()
	cl.add_theme_constant_override("separation", 0)
	cl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	clock.add_child(cl)
	time_label = _label(cl, "0:00", 28)
	time_label.theme_type_variation = "TitleLabel"
	time_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	wave_label = _label(cl, "", 13)
	wave_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	peril_label = _label(cl, "", 12)
	peril_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_tint(peril_label, GameTheme.color("vow"))
	var gap: Control = Control.new()
	gap.custom_minimum_size.y = 4.0
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cl.add_child(gap)
	time_bar = VitalBar.make("bar_gold", 190.0, 8.0)
	cl.add_child(time_bar)
	var counts: HBoxContainer = _row(tc, 8)
	counts.alignment = BoxContainer.ALIGNMENT_CENTER
	kills_label = _chip(counts, "kills", 16)
	next_label = _chip(counts, "master", 16)
	banner = PanelContainer.new()
	banner.add_theme_stylebox_override("panel", GameTheme.box("hall_flash"))
	banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tc.add_child(banner)
	var br: HBoxContainer = _row(banner, 14)
	banner_icon = GlyphIcon.mark("events", 48.0)
	banner_icon.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	br.add_child(banner_icon)
	var bw: VBoxContainer = VBoxContainer.new()
	bw.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bw.add_theme_constant_override("separation", 3)
	bw.mouse_filter = Control.MOUSE_FILTER_IGNORE
	br.add_child(bw)
	banner_title = _label(bw, "", 20)
	banner_title.theme_type_variation = "TitleLabel"
	banner_desc = _label(bw, "", 14)
	banner_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	banner_bar = VitalBar.make("bar_gold", 0.0, 8.0)
	bw.add_child(banner_bar)
	banner.visible = false
	# Top right: Jade, the vows and the climb's purse, the auto-select chip.
	var tr: VBoxContainer = VBoxContainer.new()
	_top_right = tr
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.offset_left = -320.0
	tr.offset_right = -14.0
	tr.offset_top = 12.0
	tr.add_theme_constant_override("separation", 6)
	tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(tr)
	jade_label = _chip(tr, "jade", 20)
	jade_label.add_theme_color_override("font_color", GameTheme.color("jade"))
	chips_label = _chip(tr, "", 15)
	for l: Label in [jade_label, chips_label]:
		_chip_of(l).size_flags_horizontal = Control.SIZE_SHRINK_END
	# hud.js's auto-select chip: what maxed level-ups take by themselves; a click turns it off.
	var chip_row: HBoxContainer = HBoxContainer.new()
	chip_row.alignment = BoxContainer.ALIGNMENT_END
	chip_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tr.add_child(chip_row)
	auto_chip = _button(chip_row, "", "ChipButton")
	auto_chip.add_theme_font_size_override("font_size", 15)
	auto_chip.pressed.connect(func() -> void: auto_off_clicked.emit())
	auto_chip.visible = false
	var dodge_row: HBoxContainer = HBoxContainer.new()
	dodge_row.alignment = BoxContainer.ALIGNMENT_END
	dodge_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tr.add_child(dodge_row)
	dodge_chip = _button(dodge_row, "风 Auto-dodge ×", "ChipButton")
	dodge_chip.add_theme_font_size_override("font_size", 15)
	dodge_chip.add_theme_color_override("font_color", Color.html("#7ffed6"))
	dodge_chip.tooltip_text = "Developer auto-dodge is on · click to turn off"
	dodge_chip.pressed.connect(func() -> void: dodge_off_clicked.emit())
	dodge_chip.visible = false
	# Bottom centre: Wind Step and the build bar, the master's health above them.
	var shelf: HBoxContainer = _row(root, 8)
	shelf.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	shelf.grow_horizontal = Control.GROW_DIRECTION_BOTH
	shelf.grow_vertical = Control.GROW_DIRECTION_BEGIN
	shelf.offset_bottom = -12.0
	build_bar = BuildBar.new()
	wind_box = PanelContainer.new()
	wind_box.add_theme_stylebox_override("panel", build_bar.get_theme_stylebox("panel"))
	wind_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shelf.add_child(wind_box)
	var wr: HBoxContainer = _row(wind_box, 10)
	wind = WindStep.new()
	wind.custom_minimum_size = Vector2(52.0, 52.0)
	wr.add_child(wind)
	var ww: VBoxContainer = VBoxContainer.new()
	ww.alignment = BoxContainer.ALIGNMENT_CENTER
	ww.add_theme_constant_override("separation", 3)
	ww.mouse_filter = Control.MOUSE_FILTER_IGNORE
	wr.add_child(ww)
	var wn: Label = _label(ww, "Wind Step", 13)
	wn.theme_type_variation = "HeadingLabel"
	var key: PanelContainer = PanelContainer.new()
	key.add_theme_stylebox_override("panel", GameTheme.box("keycap"))
	key.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ww.add_child(key)
	var kl: Label = _label(key, "SPACE", 11)
	kl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_tint(kl, GameTheme.color("mute"))
	shelf.add_child(build_bar)
	master_box = _plate(root)
	master_box.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	master_box.grow_horizontal = Control.GROW_DIRECTION_BOTH
	master_box.grow_vertical = Control.GROW_DIRECTION_BEGIN
	master_box.offset_bottom = -92.0
	var mr: HBoxContainer = _row(master_box, 12)
	var mi: GlyphIcon = GlyphIcon.mark("master", 46.0)
	mi.look = "awake"
	mr.add_child(mi)
	var mw: VBoxContainer = VBoxContainer.new()
	mw.add_theme_constant_override("separation", 3)
	mw.alignment = BoxContainer.ALIGNMENT_CENTER
	mw.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mr.add_child(mw)
	master_label = _label(mw, "", 17)
	master_label.theme_type_variation = "HeadingLabel"
	master_bar = VitalBar.make("bar_master", _bar_w, 16.0)
	master_bar.quarters = true
	mw.add_child(master_bar)
	master_box.visible = false
	# Bottom left: announcements.
	notes_box = VBoxContainer.new()
	notes_box.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	notes_box.offset_left = 16.0
	notes_box.grow_vertical = Control.GROW_DIRECTION_BEGIN
	notes_box.offset_top = -330.0
	notes_box.offset_right = 600.0
	notes_box.offset_bottom = -160.0
	notes_box.alignment = BoxContainer.ALIGNMENT_END
	root.add_child(notes_box)
	_build_coach()
	pad = TouchPad.new()
	pad.hud = self
	root.add_child(pad)
	_build_cards()
	_build_pause()
	readout = BuildReadout.new()
	readout.resume_requested.connect(func() -> void: resume_clicked.emit())
	root.add_child(readout)
	_build_result()


func _rect(parent: Control, c: Color) -> ColorRect:
	var r: ColorRect = ColorRect.new()
	r.color = c
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(r)
	return r


## A dark plate of the Sect Hall's bar (theme.json "hud_plate") that the mouse passes through.
func _plate(parent: Control) -> PanelContainer:
	var p: PanelContainer = PanelContainer.new()
	p.add_theme_stylebox_override("panel", GameTheme.box("hud_plate"))
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(p)
	return p


func _row(parent: Control, gap: int) -> HBoxContainer:
	var r: HBoxContainer = HBoxContainer.new()
	r.add_theme_constant_override("separation", gap)
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(r)
	return r


## A rounded chip with a mark's picture ("": none) and a number; gives its label (_chip_of: the chip).
func _chip(parent: Control, mark: String, px: int) -> Label:
	var p: PanelContainer = PanelContainer.new()
	p.theme_type_variation = "PillPanel"
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(p)
	var r: HBoxContainer = _row(p, 7)
	if mark != "":
		var icon: GlyphIcon = GlyphIcon.mark(mark, float(px) + 8.0)
		icon.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		r.add_child(icon)
	return _label(r, "", px)


static func _chip_of(l: Label) -> Control:
	return l.get_parent().get_parent() as Control


## One mark under the health plate: shown with its text, or gone ("").
func _buff(mark: String, text: String) -> void:
	if not buffs.has(mark):
		if text == "":
			return
		buffs[mark] = _chip(buff_row, mark, 14)
	var l: Label = buffs[mark]
	if l.text != text:
		l.text = text
		_chip_of(l).visible = text != ""


## A shade of the palette's ink fading out downward (top) or upward (bottom).
func _shade(top: bool) -> TextureRect:
	var g: Gradient = Gradient.new()
	var ink: Color = GameTheme.color("ink")
	g.offsets = PackedFloat32Array([0.0, 1.0])
	g.colors = PackedColorArray([Color(ink, 0.8 if top else 0.0), Color(ink, 0.0 if top else 0.7)])
	var t: GradientTexture2D = GradientTexture2D.new()
	t.gradient = g
	t.fill_from = Vector2(0.0, 0.0)
	t.fill_to = Vector2(0.0, 1.0)
	t.width = 4
	t.height = 64
	var r: TextureRect = TextureRect.new()
	r.texture = t
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_SCALE
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(r)
	return r


func _label(parent: Control, text: String, size: int) -> Label:
	var l: Label = Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_shadow_color", Color(0.0, 0.0, 0.0, 0.8))
	l.add_theme_constant_override("shadow_offset_x", 1)
	l.add_theme_constant_override("shadow_offset_y", 1)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


func _button(parent: Control, text: String, kind: String = "") -> Button:
	var b: Button = Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.theme_type_variation = kind
	b.add_theme_font_size_override("font_size", 18)
	parent.add_child(b)
	return b


## A kicker: small gold capitals over a title (the text keeps its case).
func _kicker(parent: Control) -> Label:
	var l: Label = _label(parent, "", 13)
	l.theme_type_variation = "KickerLabel"
	l.uppercase = true
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l


## The gold rule under a title.
## Gives a label its text colour (the theme's colour otherwise; modulate would multiply the theme's cream). Only when
## it changes, so the per-frame update does not restyle the label.
static func _tint(l: Label, c: Color) -> void:
	if l.has_theme_color_override("font_color") and l.get_theme_color("font_color") == c:
		return
	l.add_theme_color_override("font_color", c)


func _rule(parent: Control, w: float) -> void:
	var r: TextureRect = TextureRect.new()
	r.texture = GameTheme.rule_texture()
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_SCALE
	r.custom_minimum_size = Vector2(w, GameTheme.rule_height())
	r.size_flags_horizontal = Control.SIZE_SHRINK_CENTER if w > 0.0 else Control.SIZE_FILL
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(r)


## A dark full-screen backdrop with a centred box (boxed: the framed sheet, else no box); returns the box's column.
func _overlay(dim: float, boxed: bool = true) -> Array:
	var back: ColorRect = ColorRect.new()
	back.color = Color(GameTheme.color("backdrop"), dim)
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	back.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(back)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	back.add_child(center)
	var panel: PanelContainer = PanelContainer.new()
	panel.theme_type_variation = "OverlayPanel" if boxed else "ClearPanel"
	center.add_child(panel)
	var margin: MarginContainer = MarginContainer.new()
	for side: String in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 4)
	panel.add_child(margin)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 12)
	margin.add_child(col)
	back.visible = false
	return [back, col]


## The tutorial's panel: left, under the health bar and over the announcements.
func _build_coach() -> void:
	coach_box = PanelContainer.new()
	coach_box.theme_type_variation = "PillPanel"
	var sb: StyleBoxFlat = StyleBoxFlat.new()
	sb.bg_color = Color(GameTheme.color("ink"), 0.9)
	sb.border_color = GameTheme.color("gold2")
	sb.set_border_width_all(1)
	sb.border_width_left = 3
	sb.set_corner_radius_all(4)
	sb.content_margin_left = 14.0
	sb.content_margin_right = 12.0
	sb.content_margin_top = 8.0
	sb.content_margin_bottom = 8.0
	coach_box.add_theme_stylebox_override("panel", sb)
	coach_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	coach_box.position = Vector2(16.0, COACH_Y)
	coach_box.custom_minimum_size.x = COACH_W
	coach_box.visible = false
	root.add_child(coach_box)
	var col: VBoxContainer = VBoxContainer.new()
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_theme_constant_override("separation", 4)
	coach_box.add_child(col)
	coach_title = _label(col, "", 18)
	coach_title.theme_type_variation = "HeadingLabel"
	coach_title.add_theme_color_override("font_color", GameTheme.color("gold2"))
	coach_title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	coach_text = _label(col, "", 15)
	coach_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	coach_text.custom_minimum_size.x = COACH_W - 26.0
	coach_skip = _button(col, Tutorial.word("skip"), "ChipButton")
	coach_skip.add_theme_font_size_override("font_size", 13)
	coach_skip.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	coach_skip.pressed.connect(func() -> void: coach_skipped.emit())


## The tutorial's words during the run ("": the panel goes).
func coach(title: String, text: String) -> void:
	if coach_title.text == title and coach_text.text == text and coach_box.visible == (title != ""):
		return
	coach_title.text = title
	coach_text.text = text
	coach_box.visible = title != ""
	coach_box.reset_size()


## The tutorial's words over the next hand shown and the card it points at (-1: none; "": no words).
func advise(i: int, text: String) -> void:
	_advised = i
	advice_label.text = text
	(advice_label.get_parent() as Control).visible = text != ""
	advice_skip.visible = text != ""


## Vector counterpart of hud.css .choice. The frame is a child of the native
## button, so its shadow, activation, hover and touch hit area stay native.
class ChoiceFrame extends Control:
	var tint: Color
	var gilded: bool
	var keycap: String
	var wash: GradientTexture2D
	## The tutorial's pick: a pulsing gold ring and this word on the card's top edge ("" for the others).
	var advice: String = ""

	func _process(_delta: float) -> void:
		if advice != "" and is_visible_in_tree():
			queue_redraw()

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_preset(Control.PRESET_FULL_RECT)
		wash = GradientTexture2D.new()
		wash.fill = GradientTexture2D.FILL_RADIAL
		wash.fill_from = Vector2(0.5, 0.0)
		wash.fill_to = Vector2(1.0, 0.0)
		wash.width = 128
		wash.height = 128
		wash.gradient = Gradient.new()
		wash.gradient.colors = PackedColorArray([Color.WHITE, Color(1, 1, 1, 0)])

	func _draw() -> void:
		var box: Rect2 = Rect2(Vector2.ZERO, size).grow(-4.0)
		if not box.has_area():
			return
		var edge: Color = GameTheme.color("gold2") if gilded else tint
		var top: Color = Color("#4a3a1c") if gilded else Color("#1f3a3c")
		var bottom: Color = Color("#0c1a1d")
		var corners: PackedVector2Array = PackedVector2Array([box.position, Vector2(box.end.x, box.position.y),
				box.end, Vector2(box.position.x, box.end.y)])
		draw_polygon(corners, PackedColorArray([top, top.lerp(bottom, 0.14), bottom, bottom]))
		draw_texture_rect(wash, box, false, Color(tint, 0.42 if gilded else 0.2))
		draw_rect(box, Color(edge, 0.6 if gilded else 0.2), false, 1.0)
		if keycap != "":
			var r: Rect2 = Rect2(12, 12, 22, 22)
			draw_rect(r, GameTheme.color("ink"))
			draw_rect(r, GameTheme.color("line"), false, 1.0)
			draw_string(get_theme_default_font(), Vector2(12, 28), keycap, HORIZONTAL_ALIGNMENT_CENTER,
					22.0, 12, GameTheme.color("mute"))
		if advice != "":
			var gold: Color = GameTheme.color("gold2")
			var beat: float = 0.5 + 0.5 * sin(float(Time.get_ticks_msec()) * 0.005)
			draw_rect(box.grow(4.0 + 3.0 * beat), Color(gold, 0.95 - 0.45 * beat), false, 3.0)
			var font: Font = get_theme_default_font()
			var w: float = font.get_string_size(advice, HORIZONTAL_ALIGNMENT_LEFT, -1.0, 14).x + 24.0
			var tab: Rect2 = Rect2((size.x - w) * 0.5, -8.0, w, 24.0)
			draw_rect(tab, gold)
			draw_string(font, Vector2(tab.position.x, tab.position.y + 17.0), advice, HORIZONTAL_ALIGNMENT_CENTER, w, 14,
					GameTheme.color("ink"))


## hudCardLevel. Mark the level this pick grants, including the last pip.
class ChoiceLevel extends Control:
	var level: int
	var cap: int

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		custom_minimum_size.y = 22.0

	func _draw() -> void:
		var gold: Color = GameTheme.color("gold2")
		if cap <= 0 or level <= 0:
			var rule: Vector2 = Vector2(120.0, GameTheme.rule_height())
			draw_texture_rect(GameTheme.rule_texture(), Rect2((size - rule) * 0.5, rule), false)
			return
		var x: float = roundf((size.x - float(cap * 12) - 50.0) * 0.5)
		var first: bool = level == 1
		if first:
			draw_rect(Rect2(x, 1, 40, 20), gold)
		draw_string(get_theme_default_font(), Vector2(x, 15), "NEW" if first else "Lv %d" % level,
				HORIZONTAL_ALIGNMENT_CENTER, 40.0, 12, GameTheme.color("ink") if first else gold)
		for j: int in cap:
			var center: Vector2 = Vector2(x + 55.0 + float(j * 12), 11.0)
			if j == level - 1:
				draw_circle(center, 5.0, Color(gold, 0.48), false, 1.5, true)
			draw_circle(center, 3.0, gold if j < level else Color(1, 1, 1, 0.15), true, -1.0, true)


func _build_cards() -> void:
	var o: Array = _overlay(0.8, false)
	cards_panel = o[0]
	var col: VBoxContainer = o[1]
	_cards_column = col
	root.resized.connect(_resize_cards)
	cards_kicker = _kicker(col)
	cards_title = _label(col, "", 36)
	cards_title.theme_type_variation = "TitleLabel"
	cards_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_rule(col, 240.0)
	# Room under the words for the Recommended tab on the card's top edge.
	var said: MarginContainer = MarginContainer.new()
	said.mouse_filter = Control.MOUSE_FILTER_IGNORE
	said.add_theme_constant_override("margin_bottom", ADVICE_GAP)
	col.add_child(said)
	advice_label = _label(said, "", 18)
	advice_label.theme_type_variation = "HeadingLabel"
	advice_label.add_theme_color_override("font_color", GameTheme.color("gold2"))
	advice_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	said.visible = false
	cards_row = HBoxContainer.new()
	cards_row.alignment = BoxContainer.ALIGNMENT_CENTER
	cards_row.add_theme_constant_override("separation", 18)
	col.add_child(cards_row)
	for i: int in 4:
		var b: Button = Button.new()
		b.focus_mode = Control.FOCUS_NONE
		b.theme_type_variation = "CardButton"
		b.custom_minimum_size = Vector2(CARD_W, CARD_H)
		# Its own boxes, so its border can take the card's colour (show_cards; not per frame).
		var normal: StyleBoxFlat = GameTheme.box("card").duplicate() as StyleBoxFlat
		var hover: StyleBoxFlat = normal.duplicate() as StyleBoxFlat
		hover.set_border_width_all(2)
		b.add_theme_stylebox_override("normal", normal)
		b.add_theme_stylebox_override("hover", hover)
		b.add_theme_stylebox_override("pressed", hover)
		cards_row.add_child(b)
		var frame: ChoiceFrame = ChoiceFrame.new()
		b.add_child(frame)
		card_frames.append(frame)
		var v: VBoxContainer = VBoxContainer.new()
		v.set_anchors_preset(Control.PRESET_FULL_RECT)
		v.offset_left = 18.0
		v.offset_right = -18.0
		v.offset_top = 18.0
		v.offset_bottom = -16.0
		v.add_theme_constant_override("separation", CARD_SEP)
		v.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(v)
		var k: Label = _label(v, "", 12)
		k.theme_type_variation = "KickerLabel"
		k.uppercase = true
		k.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var ic: CenterContainer = CenterContainer.new()
		ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.add_child(ic)
		var icon: GlyphIcon = GlyphIcon.make({}, CARD_ICON)
		icon.text_scale = 0.55
		ic.add_child(icon)
		card_icons.append(icon)
		var nm: Label = _label(v, "", 23)
		nm.theme_type_variation = "TitleLabel"
		nm.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		nm.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var level: ChoiceLevel = ChoiceLevel.new()
		v.add_child(level)
		card_levels.append(level)
		var d: Label = _label(v, "", CARD_DESC)
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		d.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		d.size_flags_vertical = Control.SIZE_EXPAND_FILL
		d.add_theme_color_override("font_color", Color("#d3e0d8"))
		var hint: Label = _label(v, "", 14)
		hint.theme_type_variation = "HeadingLabel"
		hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		hint.visible = false
		card_hints.append(hint)
		card_buttons.append(b)
		card_kinds.append(k)
		card_names.append(nm)
		card_descs.append(d)
		b.pressed.connect(_on_card.bind(i))
	var row: HBoxContainer = HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	col.add_child(row)
	reroll_button = _button(row, "Reroll")
	reroll_button.pressed.connect(func() -> void: reroll_clicked.emit())
	banish_button = _button(row, "Banish")
	banish_button.pressed.connect(func() -> void: banish_clicked.emit())
	descend_button = _keyed_button(row, "Descend (D)")
	descend_button.pressed.connect(func() -> void: descend_clicked.emit())
	auto_button = _button(row, "Auto-select on level-up (A)", "GhostButton")
	auto_button.pressed.connect(func() -> void: auto_clicked.emit())
	advice_skip = _button(row, Tutorial.word("skip"), "GhostButton")
	advice_skip.pressed.connect(func() -> void: coach_skipped.emit())
	advice_skip.visible = false
	cards_hint = _label(col, "", 14)
	cards_hint.add_theme_color_override("font_color", GameTheme.color("mute"))
	cards_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER


func _on_card(i: int) -> void:
	card_clicked.emit(i)


func _build_pause() -> void:
	var o: Array = _overlay(0.8)
	pause_panel = o[0]
	var col: VBoxContainer = o[1]
	var heading: HBoxContainer = HBoxContainer.new()
	heading.add_theme_constant_override("separation", 22)
	col.add_child(heading)
	var t: Label = _label(heading, "Journey paused", 31)
	t.theme_type_variation = "TitleLabel"
	pause_title = t
	pause_kicker = _kicker(heading)
	pause_kicker.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pause_kicker.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	pause_kicker.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var panes: HBoxContainer = HBoxContainer.new()
	panes.add_theme_constant_override("separation", 14)
	panes.custom_minimum_size.x = 1120.0
	col.add_child(panes)
	for title: String in ["Your build", "Stats", "Trial"]:
		var frame: PanelContainer = PanelContainer.new()
		frame.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		panes.add_child(frame)
		var section: VBoxContainer = VBoxContainer.new()
		section.add_theme_constant_override("separation", 8)
		frame.add_child(section)
		_label(section, title, 23).theme_type_variation = "HeadingLabel"
		_rule(section, 0.0)
		# Each list moves on its own. The headings, controls and other lists stay put.
		var scroll: ScrollContainer = ScrollContainer.new()
		scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
		section.add_child(scroll)
		var contents: VBoxContainer = VBoxContainer.new()
		contents.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		contents.add_theme_constant_override("separation", 7)
		scroll.add_child(contents)
		pause_cols.append(contents)
	root.resized.connect(_pause_height)
	_pause_height()
	# hud.js hudPauseAutoBar: what auto-select takes, with a button to turn it off.
	pause_auto = HBoxContainer.new()
	pause_auto.alignment = BoxContainer.ALIGNMENT_CENTER
	pause_auto.add_theme_constant_override("separation", 12)
	col.add_child(pause_auto)
	pause_auto_label = _label(pause_auto, "", 15)
	var off: Button = _button(pause_auto, "Turn off", "GhostButton")
	off.add_theme_font_size_override("font_size", 15)
	off.pressed.connect(func() -> void: auto_off_clicked.emit())
	pause_auto.visible = false
	pause_settings = VBoxContainer.new()
	col.add_child(pause_settings)
	pause_info = _label(col, "", 13)
	pause_info.add_theme_color_override("font_color", GameTheme.color("mute"))
	pause_info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	pause_info.custom_minimum_size = Vector2(1040.0, 0.0)
	pause_info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	col.add_child(row)
	var resume: Button = _keyed_button(row, "Resume (Esc)", "PrimaryButton")
	resume.custom_minimum_size = Vector2(220, 48)
	resume.pressed.connect(func() -> void: resume_clicked.emit())
	row.add_spacer(false)
	pause_restart = _keyed_button(row, "End run and bank, then restart (R)", "DangerButton")
	pause_restart.pressed.connect(func() -> void: restart_clicked.emit())
	pause_menu = _keyed_button(row, "End run and bank, then menu (M)", "DangerButton")
	pause_menu.pressed.connect(func() -> void: menu_clicked.emit())


## n columns side by side in a scrolling box of the given size.
func _columns(parent: Control, n: int, box: Vector2) -> Array[VBoxContainer]:
	var sc: ScrollContainer = ScrollContainer.new()
	sc.custom_minimum_size = box
	# On short screens take the missing height out of the scrolling part, leaving the results actions fully visible at
	# the foot of the panel; a tall one gives it more.
	root.resized.connect(func() -> void:
		sc.custom_minimum_size.y = box.y - clampf(720.0 - root.size.y, -260.0, 120.0))
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	parent.add_child(sc)
	var row: HBoxContainer = HBoxContainer.new()
	row.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_theme_constant_override("separation", 24)
	# A little room before the scroll bar.
	var room: MarginContainer = MarginContainer.new()
	room.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	room.add_theme_constant_override("margin_right", 10)
	sc.add_child(room)
	room.add_child(row)
	var out: Array[VBoxContainer] = []
	for i: int in n:
		var c: VBoxContainer = VBoxContainer.new()
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		c.add_theme_constant_override("separation", 6)
		row.add_child(c)
		out.append(c)
	return out


## The scroll box round a column of _columns.
static func _scroll_of(c: Control) -> ScrollContainer:
	return c.get_parent().get_parent().get_parent() as ScrollContainer


## Puts sections ([title, text]) in a column in place of what it held.
func _fill(col: VBoxContainer, sections: Array) -> void:
	for n: Node in col.get_children():
		col.remove_child(n)
		n.free()
	for sec: Variant in sections:
		var pair: Array = sec
		if str(pair[0]) != "":
			var h: Label = _label(col, str(pair[0]), 18)
			h.theme_type_variation = "HeadingLabel"
			_rule(col, 0.0)
		var body: Label = _label(col, str(pair[1]), 15)
		body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART


## Every text in a panel, one per line (tests read what the pause or the results say).
static func panel_text(n: Node) -> String:
	var out: PackedStringArray = PackedStringArray()
	_texts(n, out)
	return "\n".join(out)


static func _texts(n: Node, out: PackedStringArray) -> void:
	if n is Label:
		out.append((n as Label).text)
	elif n is Button:
		out.append((n as Button).text)
	for c: Node in n.get_children():
		_texts(c, out)


func _build_result() -> void:
	var o: Array = _overlay(0.8)
	result_panel = o[0]
	var col: VBoxContainer = o[1]
	col.add_theme_constant_override("separation", 10)
	var head: HBoxContainer = _row(col, 18)
	result_face = HeroPortrait.make(0, 78.0, 78.0)
	result_face.circle = true
	result_face.focus_y = 0.22
	head.add_child(result_face)
	var words: VBoxContainer = VBoxContainer.new()
	words.add_theme_constant_override("separation", -2)
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(words)
	result_kicker = _kicker(words)
	result_kicker.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	result_title = _label(words, "", 38)
	result_title.theme_type_variation = "TitleLabel"
	result_stage = GlyphIcon.make({}, 66.0)
	result_stage.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	head.add_child(result_stage)
	_rule(col, 0.0)
	result_tally = _row(col, 8)
	result_cols = _columns(col, 2, Vector2(1120.0, 396.0))
	var row: HBoxContainer = HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	col.add_child(row)
	result_restart = _keyed_button(row, "Restart (R / Enter)", "PrimaryButton")
	result_restart.pressed.connect(func() -> void: restart_clicked.emit())
	_keyed_button(row, "Menu (M)").pressed.connect(func() -> void: menu_clicked.emit())


## Clears everything for a new fight.
func reset() -> void:
	for n: Control in _notes:
		n.queue_free()
	_notes.clear()
	_note_t.clear()
	_hurt = 0.0
	cards_panel.visible = false
	pause_panel.visible = false
	readout.hide()
	result_panel.visible = false
	coach("", "")
	advise(-1, "")
	banner.visible = false
	master_box.visible = false
	hp_bar.restart(1.0)
	xp_bar.restart(0.0)
	run_log.clear()


func note(text: String, c: Color = Color(1.0, 0.95, 0.8)) -> void:
	if text == "":
		return
	# A slip of the plates' look with the news' colour down its left edge.
	var slip: PanelContainer = PanelContainer.new()
	var sb: StyleBoxFlat = GameTheme.box("hud_note").duplicate() as StyleBoxFlat
	sb.border_color = c
	slip.add_theme_stylebox_override("panel", sb)
	slip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	slip.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	notes_box.add_child(slip)
	_tint(_label(slip, text, 16), c)
	_notes.append(slip)
	_note_t.append(NOTE_SECS)
	while _notes.size() > 6:
		_notes[0].queue_free()
		_notes.remove_at(0)
		_note_t.remove_at(0)


## What a step's events mean for the player: announcements, warnings, a flash when hurt.
func take_events(f: Fight, evs: Array[Dictionary]) -> void:
	for ev: Dictionary in evs:
		var type: String = ev["type"]
		var src: String = str(ev["source"])
		match type:
			"announce":
				note(src)
			"event_warn":
				var s: StageEvent = f.ev
				if s != null:
					run_log.mark(f.time(), str(s.def.get("name", s.id)), {"mark": "events"}, false)
					note(s.text if s.text != "" else str(s.def.get("warn_text", "")), Color(1.0, 0.75, 0.4))
			"master":
				note("The master has come: " + master_name(f), Color(1.0, 0.45, 0.45))
			"elite":
				note("An elite joins the fight", Color(1.0, 0.85, 0.35))
			"hurt":
				_hurt = 0.35
			"ward":
				note("The ward turns a blow aside", Color(0.7, 0.9, 1.0))
			"revive":
				run_log.mark(f.time(), "Rose again (a life spent)", {"mark": "life"}, true)
				note("You rise again (a life spent)", Color(1.0, 0.9, 0.5))
			"union":
				run_log.mark(f.time(), "Union forged: " + art_name(f, src), {"id": src}, true)
				note("Union forged: " + art_name(f, src), Color(0.8, 0.7, 1.0))
			"awaken":
				run_log.mark(f.time(), "Awakened: " + art_name(f, src), {"id": src}, true)
				note("Awakened: " + art_name(f, src), Color(1.0, 0.85, 0.4))
			"union_ready":
				note("A union is ready: " + art_name(f, src), Color(0.8, 0.7, 1.0))
			"ter_break":
				match src:
					"fire":
						note("A fire jar bursts", Color(1.0, 0.6, 0.3))
					"steel":
						note("Borrowed Steel: more damage for a while", Color(0.75, 0.85, 1.0))
					"mind":
						note("Clear Mind: more qi for a while", Color(0.6, 0.95, 1.0))
					"bell":
						note("The bell stuns the foes around", Color(1.0, 0.9, 0.4))
			"pickup":
				if src == "merit":
					note("Picked up: a merit seal", Color(0.85, 1.0, 0.85))
				elif src == "shard" or src == "page" or src == "chest" or src == "talisman" or src == "vortex":
					note("Picked up: " + src, Color(0.85, 1.0, 0.85))


static func master_name(f: Fight) -> String:
	if f.look >= 0 and f.look < f.data.masters.size():
		return str(f.data.masters[f.look].get("name", "the master"))
	return "the master"


static func art_name(f: Fight, id: String) -> String:
	var a: Dictionary = f.data.arts.get(id, {})
	if a.has("name"):
		return str(a["name"])
	for u: Dictionary in f.data.all_unions():
		if str(u.get("id")) == id:
			return str(u.get("name", id))
	return id


static func clock_text(secs: float) -> String:
	var s: int = maxi(0, floori(secs))
	return "%d:%02d" % [floori(s / 60.0), s % 60]


## The card's kind, name and what it does, as the card shows them.
static func card_text(f: Fight, card: Dictionary) -> Dictionary:
	var kind: String = str(card.get("kind", ""))
	var id: String = str(card.get("id", ""))
	var level: int = card.get("level", 0)
	var fb: Dictionary = GlyphIcon.fallback()
	var out: Dictionary = {"kind": kind.capitalize(), "name": id, "desc": "", "color": GlyphIcon.parse_color(fb.get("color", null), Color.WHITE),
			"glyph": str(fb.get("glyph", "")), "look": ""}
	match kind:
		"weapon", "passive", "inscription":
			var a: Dictionary = f.data.arts.get(id, {})
			out["name"] = str(a.get("name", id))
			var levels: Array = a.get("levels", [])
			var line: String = str(levels[level - 1]) if level >= 1 and level <= levels.size() else ""
			out["desc"] = str(a.get("desc", line)) if level <= 1 else line
			out["level"] = level
			out["max"] = int(AccountNum.f(a.get("max", 0)))
			var armory: Armory = f.mine().armory
			if a.has("awaken"):
				var aw: Dictionary = a["awaken"]
				var need: String = str(aw["needs"])
				var at: int = armory.awaken_at(id)
				if armory.awake.has(id):
					out["hint"] = "Already awakened · %s" % str(aw["name"])
				elif level >= at and armory.passives.has(need):
					out["hint"] = "Awakens into %s!" % str(aw["name"])
				else:
					out["hint"] = "Awakens with %s at level %d" % [art_name(f, need), at]
			elif kind == "passive":
				var waiting: PackedStringArray = PackedStringArray()
				for w: String in armory.waiting_on(id):
					waiting.append(art_name(f, w))
				if not waiting.is_empty():
					out["hint"] = "Catalyst for " + " and ".join(waiting)
			if a.has("color"):
				out["color"] = Color.html(str(a["color"]))
			_glyph(out, a)
		"union":
			for u: Dictionary in f.data.all_unions():
				if str(u.get("id")) == id:
					out["name"] = str(u.get("name", id))
					out["desc"] = str(u.get("desc", ""))
					var needs: PackedStringArray = PackedStringArray()
					var list: Array = u.get("needs", [])
					for n: Variant in list:
						needs.append(art_name(f, str(n)))
					out["hint"] = " + ".join(needs)
					if u.has("color"):
						out["color"] = Color.html(str(u["color"]))
					_glyph(out, u)
					out["look"] = "fused"
		"boon":
			for b: Dictionary in f.data.boons:
				if str(b.get("id")) == id:
					out["name"] = str(b.get("name", id))
					out["desc"] = str(b.get("desc", ""))
					if b.has("color"):
						out["color"] = Color.html(str(b["color"]))
					_glyph(out, b)
		"blessing":
			var all: Array = f.data.events.get("boons", [])
			for v: Variant in all:
				var b: Dictionary = v
				if str(b.get("id")) == str(card.get("boon", "")):
					out["name"] = str(b.get("name", id))
					out["desc"] = str(b.get("desc", ""))
					if b.has("color"):
						out["color"] = Color.html(str(b["color"]))
					_glyph(out, b)
		"ascent":
			# The summit (ascent.js ascSummit): bank the trial now, or climb.
			if str(card.get("act", "")) == "bank":
				out["kind"] = "End the run"
				out["name"] = "Bank the trial"
				out["desc"] = str(f.data.ascent.get("bank_desc", ""))
				out["color"] = Color(0.95, 0.85, 0.5)
				_glyph(out, (GlyphIcon.icons().get("cards", {}) as Dictionary).get("ascent:bank", {}))
			else:
				out["kind"] = "The Ascent"
				out["name"] = "Ascend"
				out["desc"] = str(f.data.ascent.get("ascend_desc", ""))
				out["color"] = Color(0.6, 0.85, 1.0)
				_glyph(out, (GlyphIcon.icons().get("cards", {}) as Dictionary).get("ascent:ascend", {}))
		"gift":
			var gifts: Array = f.data.ascent.get("gifts", [])
			for v: Variant in gifts:
				var g: Dictionary = v
				if str(g.get("id")) == str(card.get("gift", "")):
					out["kind"] = "Gift"
					out["name"] = str(g.get("name", id))
					_glyph(out, g)
					var heals: bool = f.world.get_stat("heal") > 0.0
					out["desc"] = str(g.get("desc" if heals or not g.has("desc_no_heal") else "desc_no_heal", ""))
					if g.has("color"):
						out["color"] = Color.html(str(g["color"]))
			if str(card.get("boon", "")) != "":
				out["desc"] = str(out["desc"]) + "\n" + str(card_text(f, {"kind": "blessing", "id": id,
						"boon": card["boon"]})["name"])
	return out


## Takes def's glyph and colour (from the rules' data or the view's icons.json) into a card's text; what def lacks
## stays as it was.
static func _glyph(out: Dictionary, def: Variant) -> void:
	if not (def is Dictionary):
		return
	var d: Dictionary = def
	if str(d.get("glyph", "")) != "":
		out["glyph"] = str(d["glyph"])
	if str(d.get("color", "")) != "":
		out["color"] = GlyphIcon.parse_color(d["color"], out["color"] as Color)


## Shows the hand of hero 0 with the choice's title. banishing: the next card chosen is banished. auto: 0 when the
## hand cannot be auto-selected, 1 when it can (only boons: the Auto-select button), 2 while choosing which boon.
func show_cards(f: Fight, c: Dictionary, banishing: bool, auto: int = 0) -> void:
	var h: FightHero = f.mine()
	cards_panel.visible = true
	var kind: String = str(c.get("kind", "level"))
	var titles: Dictionary = f.data.loot.get("choices", {})
	var climb: bool = kind == "summit" or kind == "gift"
	var tk: Dictionary = titles.get("blessing" if c.has("hand") and not climb else kind, {})
	cards_title.text = str(c.get("title", tk.get("title", "Choose")))
	if c.has("hand") and not climb:
		cards_title.text = str(tk.get("title", "Spirit Shrine"))
	cards_kicker.text = str(c.get("kicker", tk.get("kicker", "")))
	if auto == 2 and not banishing:
		cards_kicker.text = "REPEATS ON FUTURE MAXED LEVEL-UPS · ESC OR HUD CHIP TO TURN OFF"
		cards_title.text = "Choose a boon to auto-select"
	auto_button.visible = auto > 0 and not banishing
	auto_button.text = keys("Cancel auto-select (A)" if auto == 2 else "Auto-select on level-up (A)")
	for i: int in card_buttons.size():
		var b: Button = card_buttons[i]
		if i >= h.hand.size():
			b.visible = false
			continue
		b.visible = true
		var t: Dictionary = card_text(f, h.hand[i])
		card_kinds[i].text = str(t["kind"])
		var level: ChoiceLevel = card_levels[i]
		level.level = t.get("level", 0)
		level.cap = t.get("max", 0)
		level.queue_redraw()
		b.disabled = banishing and not ["weapon", "passive", "inscription"].has(str(h.hand[i]["kind"]))
		b.modulate.a = 0.35 if b.disabled else 1.0
		card_names[i].text = str(t["name"])
		var col: Color = t["color"]
		card_icons[i].glyph = str(t["glyph"])
		var choice: Dictionary = h.hand[i]
		# Spirits have no paintings, and two share an id with an art (crane, tortoise): only the arts, unions and
		# level-up boons look one up; the other cards show their glyph.
		var painted: bool = not ["blessing", "gift", "ascent"].has(str(choice.get("kind", "")))
		card_icons[i].picture = ItemIcons.catalog(str(choice.get("id", ""))) if painted else null
		card_icons[i].color = col
		card_icons[i].look = str(t["look"])
		var frame: ChoiceFrame = card_frames[i]
		frame.gilded = str(t["look"]) == "fused"
		frame.tint = col
		frame.keycap = "" if touch_on else str(i + 1)
		frame.advice = Tutorial.word("recommended") if i == _advised else ""
		frame.queue_redraw()
		card_names[i].add_theme_color_override("font_color", GameTheme.color("gold2" if frame.gilded else "text"))
		card_hints[i].text = str(t.get("hint", ""))
		card_hints[i].visible = card_hints[i].text != ""
		card_hints[i].add_theme_color_override("font_color", GameTheme.color("gold2" if frame.gilded else "jade"))
		card_kinds[i].add_theme_color_override("font_color", col.lerp(GameTheme.color("mute"), 0.3))
		var card_box: StyleBoxFlat = GameTheme.box("card") as StyleBoxFlat
		var normal: StyleBoxFlat = b.get_theme_stylebox("normal") as StyleBoxFlat
		var hover: StyleBoxFlat = b.get_theme_stylebox("hover") as StyleBoxFlat
		var edge: Color = GameTheme.color("gold2") if frame.gilded else col
		normal.border_color = edge if frame.gilded else edge.lerp(card_box.border_color, 0.58)
		if banishing:
			normal.border_color = GameTheme.color("danger")
			edge = normal.border_color
		normal.bg_color = GameTheme.color("ink")
		hover.border_color = edge
		hover.shadow_color = Color(edge, 0.34)
		hover.shadow_size = 30
		hover.shadow_offset = Vector2.ZERO
		card_descs[i].text = str(t["desc"])
	_resize_cards()
	var blessing: bool = not h.hand.is_empty() and ["blessing", "ascent", "gift"].has(str(h.hand[0].get("kind", "")))
	# A rest after a floor offers the descent too (not the rest before floor 1).
	descend_button.visible = kind == "gift" and f.asc != null and f.asc.phase == "rest" and not f.asc.first_rest
	reroll_button.text = keys("Reroll (R)  ·  %d left" % h.rerolls)
	reroll_button.disabled = h.rerolls <= 0 or blessing
	# hud.js: no reroll for a hand of boons only (it could only deal boons again).
	reroll_button.visible = auto == 0
	banish_button.text = keys(("Cancel banish (B)" if banishing else "Banish (B)") + "  ·  %d left" % h.banishes)
	banish_button.disabled = (h.banishes <= 0 or blessing) and not banishing
	_hand_n = h.hand.size()
	_banishing = banishing
	_cards_hint()


## The hint under the cards: keys and clicks, or taps (hud.css hides the keys' hints on a touch screen).
func _cards_hint() -> void:
	if touch_on:
		cards_hint.text = "Banishing: tap the card to remove for this run" if _banishing else "Tap a card"
	else:
		cards_hint.text = ("Banishing: press 1-%d (or click) on the card to remove for this run" % _hand_n) if _banishing \
				else "Press 1-%d or click a card" % _hand_n


func _resize_cards() -> void:
	if cards_panel.visible:
		fit_cards()


## Makes the shown cards tall enough for their text, all the same height (CARD_H to CARD_MAX_H): a long description
## is set smaller, and past that shows the lines that fit, so no card's text runs under the Reroll row.
func fit_cards() -> void:
	var compact: bool = pad_size().y < 680.0
	_cards_column.add_theme_constant_override("separation", 6 if compact else 12)
	cards_title.add_theme_font_size_override("font_size", 30 if compact else 38)
	# The tutorial's words take their lines and a gap from the cards.
	var said: float = 0.0
	if (advice_label.get_parent() as Control).visible:
		said = advice_label.get_combined_minimum_size().y + float(ADVICE_GAP) + float(_cards_column.get_theme_constant("separation"))
	var limit: float = minf(CARD_MAX_H, pad_size().y - (206.0 if compact else 260.0) - said)
	var tallest: float = CARD_H
	for i: int in card_buttons.size():
		if not card_buttons[i].visible:
			continue
		var d: Label = card_descs[i]
		d.add_theme_font_size_override("font_size", CARD_DESC)
		d.max_lines_visible = -1
		var h: float = card_height(i)
		if h > limit:
			d.add_theme_font_size_override("font_size", CARD_DESC_SMALL)
			h = card_height(i)
		if h > limit:
			var gap: float = float(d.get_theme_constant("line_spacing"))
			var room: float = limit - (h - text_height(d, d.text, CARD_W - CARD_PAD_X)) - 2.0
			var one: float = d.get_theme_font("font").get_height(CARD_DESC_SMALL)
			d.max_lines_visible = maxi(1, int((room + gap) / (one + gap)))
			h = limit
		tallest = maxf(tallest, h)
	for b: Button in card_buttons:
		b.custom_minimum_size = Vector2(CARD_W, tallest)


## The height card i's text needs: its kind, name, rule and description with the gaps and the space inside.
func card_height(i: int) -> float:
	var w: float = CARD_W - CARD_PAD_X
	var extra: float = card_levels[i].custom_minimum_size.y + float(CARD_SEP)
	if card_hints[i].visible:
		extra += text_height(card_hints[i], card_hints[i].text, w) + float(CARD_SEP)
	return CARD_PAD_Y + text_height(card_kinds[i], "X", w) + CARD_ICON + text_height(card_names[i], card_names[i].text, w) \
			+ extra + text_height(card_descs[i], card_descs[i].text, w) + float(3 * CARD_SEP)


## How tall label l draws text wrapped at width w (its font, size and line spacing).
static func text_height(l: Label, text: String, w: float) -> float:
	var f: Font = l.get_theme_font("font")
	var fs: int = l.get_theme_font_size("font_size")
	var one: float = f.get_height(fs)
	var sz: Vector2 = f.get_multiline_string_size(text if text != "" else "X", HORIZONTAL_ALIGNMENT_LEFT, w, fs)
	var lines: float = maxf(1.0, roundf(sz.y / maxf(1.0, one)))
	return lines * one + (lines - 1.0) * float(l.get_theme_constant("line_spacing")) + 2.0


func hide_cards() -> void:
	cards_panel.visible = false


func _pause_height() -> void:
	for col: VBoxContainer in pause_cols:
		var pane: Control = col.get_parent().get_parent() as Control
		pane.custom_minimum_size.y = 330.0 - clampf(720.0 - root.size.y, 0.0, 120.0)


func _pause_label(parent: Control, value: String, tone: String = "text", px: int = 17) -> Label:
	var item: Label = _label(parent, value, px)
	_tint(item, GameTheme.color(tone))
	item.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return item


func _pause_group(parent: Control, title: String) -> void:
	if parent.get_child_count() > 0:
		_rule(parent, 0.0)
	_pause_label(parent, title, "gold2", 16)


func _pause_pair(parent: Control, title: String, value: String, icon: GlyphIcon = null) -> void:
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	parent.add_child(row)
	if icon != null:
		icon.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(icon)
	var key: Label = _pause_label(row, title)
	key.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var amount: Label = _label(row, value, 17)
	amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_tint(amount, GameTheme.color("jade"))


func _pause_build(f: Fight) -> void:
	var col: VBoxContainer = pause_cols[0]
	var ar: Armory = f.mine().armory
	build_bar.refresh(f)
	for kind: Array in FightText.SLOT_KINDS:
		var key: String = str(kind[1])
		_pause_group(col, "%s %d / %d" % [kind[2], ar.slots_used(key), ar.slot_cap(key)])
		for entry: Dictionary in build_bar.slots:
			var id: String = str(entry["id"])
			var union: bool = entry["kind"] == "union"
			if id == "" or (entry["kind"] != key and not (union and key == "weapon")):
				continue
			var level: String = "Union" if union else "Lv %d / %d" % [entry["level"], entry["max"]]
			if entry["look"] == "awake":
				level = "Awakened"
			_pause_pair(col, FightText.art_label(f, id), level, GlyphIcon.make(entry, 35.0, str(entry["look"])))
	var recipes: Array = FightText.recipes(f)
	if not recipes.is_empty():
		_pause_group(col, "Recipes")
	for recipe: Array in recipes:
		var parts: PackedStringArray = str(recipe[0]).split(" → ", true, 1)
		if parts.size() == 2:
			_pause_label(col, ("✓ " if recipe[1] == true else "") + parts[1], "jade")
		_pause_label(col, parts[0], "mute", 16)


func _pause_stats(f: Fight) -> void:
	var col: VBoxContainer = pause_cols[1]
	for stat: Array in FightText.stat_rows(f):
		match stat[0]:
			"Damage":
				_pause_group(col, "Offense")
			"Health":
				_pause_group(col, "Survival")
			"Speed":
				_pause_group(col, "Movement and rewards")
		_pause_pair(col, str(stat[0]), str(stat[1]))


func _pause_trial(f: Fight) -> void:
	var col: VBoxContainer = pause_cols[2]
	var ascent: Array = FightText.ascent_pause(f, purse)
	if not ascent.is_empty():
		_pause_group(col, str(ascent[0]))
		_pause_label(col, str(ascent[1]))
	_pause_group(col, "Loot so far")
	for row: Dictionary in FightText.loot_so_far(f, jade_shown(f)):
		_pause_pair(col, str(row["name"]), LobbyText.num(AccountNum.f(row["n"])), GlyphIcon.mark(str(row["mark"]), 34.0))
	_pause_label(col, "Equipment is rolled when the run ends", "mute", 14)
	var vows: Array = FightText.vows_pause(f, run_start)
	if vows.is_empty():
		return
	_pause_group(col, str(vows[0]))
	for line: String in str(vows[1]).split("\n"):
		var fields: PackedStringArray = line.split("  ", true, 1)
		if fields.size() == 2:
			_pause_label(col, fields[0])
			_pause_label(col, fields[1], "mute", 16)
		else:
			_pause_label(col, line, "jade", 16)


func show_pause(f: Fight, fight_seed: int, _hero_name: String = "", _stage_name: String = "") -> void:
	pause_panel.visible = true
	pause_kicker.text = FightText.trial_of(f) + " · " + clock_text(f.time())
	for col: VBoxContainer in pause_cols:
		(col.get_parent() as ScrollContainer).scroll_vertical = 0
		for child: Node in col.get_children():
			child.free()
	_pause_build(f)
	_pause_stats(f)
	_pause_trial(f)
	show_settings()
	_seed = fight_seed
	_pause_info()


## The pause's last line: the keys (not with touch: hud.css hides them on a touch screen) and the fight's seed.
func _pause_info() -> void:
	var seed_line: String = "Fight seed %d" % _seed
	pause_info.text = seed_line if touch_on else "WASD or arrows · Space to dash · 1–4 pick · R rerolls · B banishes · Esc or P resumes     /     " + seed_line


## The pause's auto-select bar and settings rows, drawn again (after a change).
func show_settings() -> void:
	var m: Array = GameSettings.AUTO_META.get(settings.auto_boon, []) if settings != null else []
	pause_auto.visible = not m.is_empty()
	if not m.is_empty():
		pause_auto_label.text = "%s  Auto-selecting %s on maxed level-ups" % [GameFont.shown(str(m[2])), m[1]]
		_tint(pause_auto_label, Color.html(str(m[3])))
	for n: Node in pause_settings.get_children():
		pause_settings.remove_child(n)
		n.queue_free()
	if settings != null:
		SettingsRows.build(pause_settings, settings, func(which: String) -> void: setting_changed.emit(which), true, dev)


func hide_pause() -> void:
	pause_panel.visible = false
	readout.hide()


## The run's end (hud.js hudResultParts). banked: what the run brought the account (RunBank.bank's value); without it
## (a fight with no account) only the fight's own numbers show. acc: the account after the bank.
func show_result(f: Fight, banked: Dictionary = {}, acc: Dictionary = {}, guided: bool = false) -> void:
	result_panel.visible = true
	var won: bool = f.result == "won"
	result_title.text = "Victory" if won else "The journey ends"
	result_title.add_theme_color_override("font_color", GameTheme.color("gold2") if won else GameTheme.color("danger"))
	var hero: int = f.mine().index
	result_kicker.text = TestAccount.hero_name(hero) + " · " + FightText.trial_of(f)
	result_face.hero = hero
	result_face.border = GameTheme.color("gold2") if won else GameTheme.color("danger")
	var looks: Array = GlyphIcon.icons().get("stages", [])
	var stage: Dictionary = looks[f.look] if f.look < looks.size() else GlyphIcon.icons().get("stage_default", {})
	result_stage.glyph = str(stage.get("glyph", ""))
	result_stage.color = GlyphIcon.parse_color(stage.get("color", null), Color.WHITE)
	run_log.sample(f, true)
	for c: Control in [result_tally, result_cols[0], result_cols[1]]:
		for n: Node in c.get_children():
			c.remove_child(n)
			n.queue_free()
	_scroll_of(result_cols[0]).scroll_vertical = 0
	var r: Dictionary = banked
	if r.is_empty():
		r = {"time": f.time(), "kills": float(f.kills), "elites": float(f.elites), "events": float(f.events_run)}
	RunResult.tally(result_tally, f, r)
	if guided:
		var said: BoxContainer = RunResult.frame(result_cols[0], false, 0.0, "tile_on", 12)
		said.add_child(GlyphIcon.mark("guide", 44.0))
		var words: BoxContainer = RunResult.box(said, true, 2)
		words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		RunResult.label(words, Tutorial.word("result", "title"), 17, "gold2", "HeadingLabel")
		RunResult.para(words, Tutorial.word("result", "text"), 14)
	if banked.is_empty():
		RunResult.para(result_cols[0], "Nothing banked (no account)", 15, "mute")
	else:
		RunResult.gains(result_cols[0], banked, acc)
	build_bar.refresh(f)
	RunResult.record(result_cols[1], f, run_log, build_bar.slots)


## The Jade the run would bank now (game.js jadeReward), or the fight's own count with no run start.
func jade_shown(f: Fight) -> float:
	if f.asc != null and f.asc.began and not f.asc.mode and trial_jade >= 0.0:
		return trial_jade
	if run_start.is_empty():
		return floorf(f.jade)
	var h: FightHero = f.mine()
	return RunBank.jade_now(run_start, f.stage_index, f.peril, f.jade, h.stats.get_stat("jade_find"), f.master_fell)


func hide_result() -> void:
	result_panel.visible = false


## Every frame: the numbers and bars from the fight.
func update(f: Fight, real_dt: float) -> void:
	var h: FightHero = f.mine()
	var mx: float = h.stats.get_stat("max")
	run_log.sample(f)
	hp_bar.set_share(h.hp / maxf(mx, 1.0), real_dt)
	hp_bar.label.text = "%d / %d" % [ceili(maxf(h.hp, 0.0)), roundi(mx)]
	# A level taken starts the bar again: no trail from the last one.
	var qi: float = clampf(h.xp / maxf(h.goal, 1.0), 0.0, 1.0)
	if qi != xp_bar.share:
		xp_bar.restart(qi)
	level_label.text = "Level %d" % h.level
	if portrait.hero != h.index or name_label.text == "":
		portrait.hero = h.index
		portrait.border = TestAccount.hero_color(h.index)
		name_label.text = TestAccount.hero_name(h.index)
	_buff("life", "Lives %d" % h.lives if h.lives > 0 else "")
	_buff("ward", "" if h.stats.get_stat("ward_cd") <= 0.0 else ("Ward" if h.ward else "Ward %.0fs" % h.ward_t))
	_buff("steel", "Borrowed Steel %.0fs" % f.terrain.steel_t if f.terrain.steel_t > 0.0 else "")
	_buff("mind", "Clear Mind %.0fs" % f.terrain.mind_t if f.terrain.mind_t > 0.0 else "")
	var c: Dictionary = FightText.clock(f)
	time_label.text = str(c["timer"])
	wave_label.text = str(c["wave"])
	_tint(wave_label, Color(1.0, 0.55, 0.45) if c["final"] == true else Color(0.92, 0.88, 0.75))
	peril_label.text = "TRIBULATION %d" % f.peril if f.peril > 0 else ""
	peril_label.visible = f.peril > 0
	time_bar.restart(AccountNum.f(c["progress"]))
	kills_label.text = LobbyText.num(float(f.kills))
	var until: float = f.master_at() - f.time()
	next_label.text = clock_text(until) if f.master == null and until > 0.0 and until < INF and (f.asc == null or f.asc.phase == "") else ""
	_chip_of(next_label).visible = next_label.text != ""
	jade_label.text = LobbyText.num(float(int(jade_shown(f))))
	chips_label.text = FightText.chips(f, run_start, purse)
	_chip_of(chips_label).visible = chips_label.text != ""
	var am: Array = GameSettings.AUTO_META.get(settings.auto_boon, []) if settings != null else []
	auto_chip.visible = not am.is_empty()
	if not am.is_empty():
		var chip: String = GameFont.shown("%s Auto · %s ×" % [am[2], am[0]])
		if auto_chip.text != chip:
			auto_chip.text = chip
			auto_chip.add_theme_color_override("font_color", Color.html(str(am[3])))
		var tip: String = "Auto-selecting %s on maxed level-ups · %s to turn off" % [am[1], "tap" if touch_on else "click"]
		if auto_chip.tooltip_text != tip:
			auto_chip.tooltip_text = tip
	build_bar.refresh(f)
	if wind.show_state(h.charges, int(h.stats.get_stat("dash_charges")), h.cool, h.stats.get_stat("dash_cd")) and touch_on:
		pad.queue_redraw()
	# The master.
	var m: Foe = f.master
	var duel: bool = m != null and not m.dead and not m.gone
	if duel:
		if not master_box.visible:
			master_bar.restart(1.0)
			# Here and not at the master's event: the Ascent's floor masters have none.
			run_log.mark(f.time(), "The master came: " + master_name(f), {"mark": "master"}, true)
		master_label.text = master_name(f) + ("  ·  enraged ×%d" % f.master_rage if f.master_rage > 0 else "")
		master_bar.set_share(m.hp / maxf(m.max_hp, 1.0), real_dt)
	master_box.visible = duel
	# The stage event.
	var s: StageEvent = f.ev
	banner.visible = s != null
	if s != null:
		var warn: bool = s.phase == "warn"
		var col: Color = Color.html(str(s.def.get("color", "#ffffff")))
		if warn:
			banner_title.text = "! " + (s.text if s.text != "" else str(s.def.get("warn_text", s.id)))
			banner_desc.text = str(s.def.get("warn_desc", ""))
		else:
			banner_title.text = s.text if s.text != "" else str(s.def.get("name", s.id))
			banner_desc.text = s.desc if s.desc != "" else str(s.def.get("desc", ""))
		_tint(banner_title, col if not warn else Color(1.0, 0.7, 0.35))
		if banner_icon.color != col:
			banner_icon.color = col
		banner_bar.restart(s.t / maxf(s.len, 0.001))
	moon_tint.visible = f.moon
	# Announcements fade.
	var i: int = 0
	while i < _notes.size():
		_note_t[i] -= real_dt
		if _note_t[i] <= 0.0:
			_notes[i].queue_free()
			_notes.remove_at(i)
			_note_t.remove_at(i)
			continue
		_notes[i].modulate.a = clampf(_note_t[i], 0.0, 1.0)
		i += 1
	_hurt = maxf(0.0, _hurt - real_dt)
	hurt_flash.color.a = _hurt * 0.5


## A button whose text names its key: the key is left out while touch is in use (set_touch).
func _keyed_button(parent: Control, text: String, kind: String = "") -> Button:
	var b: Button = _button(parent, text, kind)
	_keyed.append([b, text])
	return b


## A button's text as shown: with its key, or without it while touch is in use (" (R)", " (Esc)", " (R / Enter)").
func keys(text: String) -> String:
	if not touch_on:
		return text
	var out: String = text
	for k: String in [" (R / Enter)", " (Esc)", " (R)", " (B)", " (A)", " (D)", " (M)"]:
		out = out.replace(k, "")
	return out


## A co-op fight cannot be paused or restarted: the pause's and the results' buttons and words say what they do there.
func set_coop(on: bool) -> void:
	pause_title.text = "The fight goes on" if on else "Journey paused"
	pause_restart.visible = not on
	for pair: Array in _keyed:
		var b: Button = pair[0]
		if b == pause_menu:
			pair[1] = "Leave the party and bank (M)" if on else "End run and bank, then menu (M)"
		elif b == result_restart:
			pair[1] = "Back to the party (R / Enter)" if on else "Restart (R / Enter)"
		else:
			continue
		b.text = keys(str(pair[1]))


## Touch in use or not (GameMain.set_touch): the Wind Step and pause buttons, the stick, the hints and the buttons'
## keys. The keyboard's look is unchanged while it is off.
func set_touch(on: bool) -> void:
	touch_on = on
	for i: int in card_frames.size():
		card_frames[i].keycap = "" if on else str(i + 1)
		card_frames[i].queue_redraw()
	pad.visible = on
	wind_box.visible = not on
	_top_right.offset_right = -14.0 - (TouchPad.PAUSE_SIZE + 12.0 if on else 0.0)
	for pair: Array in _keyed:
		(pair[0] as Button).text = keys(str(pair[1]))
	for b: Button in [reroll_button, banish_button, auto_button]:
		b.text = keys(b.text)
	if not on:
		# Put the keys back: the next hand or pause writes them fully again; these are the ones shown now.
		reroll_button.text = reroll_button.text.replace("Reroll  ·", "Reroll (R)  ·")
		banish_button.text = banish_button.text.replace("Cancel banish  ·", "Cancel banish (B)  ·").replace("Banish  ·", "Banish (B)  ·")
		auto_button.text = "Cancel auto-select (A)" if auto_button.text.begins_with("Cancel") else "Auto-select on level-up (A)"
	_cards_hint()
	_pause_info()
	pad.queue_redraw()


## What a finger pressed at p (the view's units) is on during a run: "dash" (the Wind Step button), "pause", "button"
## (a HUD button such as the auto-select chip, which takes the tap itself) or "" (the fight: the stick).
func touch_hit(p: Vector2) -> String:
	if not touch_on:
		return ""
	var w: Vector2 = pad_size()
	if p.distance_to(TouchPad.dash_at(w)) <= TouchPad.DASH_HIT:
		return "dash"
	if TouchPad.pause_rect(w).grow(8.0).has_point(p):
		return "pause"
	if coach_skip.is_visible_in_tree() and coach_skip.get_global_rect().grow(6.0).has_point(p):
		return "button"
	for chip: Button in [auto_chip, dodge_chip]:
		if chip.is_visible_in_tree() and chip.get_global_rect().has_point(p):
			return "button"
	return ""


## The stick as the finger holds it (drawn while it is held).
func show_stick(t: TouchInput) -> void:
	if pad.stick_on != t.stick_on or (t.stick_on and (pad.stick_from != t.stick_from or pad.stick_knob != t.knob())):
		pad.stick_on = t.stick_on
		pad.stick_from = t.stick_from
		pad.stick_knob = t.knob()
		pad.queue_redraw()


## The HUD's size in the view's units (1280x720 before it is laid out).
func pad_size() -> Vector2:
	return root.size if root.size.x > 0.0 else Vector2(1280.0, 720.0)


## The touch buttons and the stick, drawn over the fight (the mouse and touch pass through; GameMain reads the
## touches). hud.js's #dash as WindStep draws it; a pause button top right; game.js runDrawStick's ring and knob.
class TouchPad:
	extends Control

	const DASH_R: float = 62.0
	const DASH_HIT: float = 78.0
	const PAUSE_SIZE: float = 60.0

	var hud: FightHud
	var stick_on: bool = false
	var stick_from: Vector2 = Vector2.ZERO
	var stick_knob: Vector2 = Vector2.ZERO

	func _init() -> void:
		name = "TouchPad"
		set_anchors_preset(Control.PRESET_FULL_RECT)
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		visible = false

	static func dash_at(w: Vector2) -> Vector2:
		return Vector2(w.x - 100.0, w.y - 112.0)

	static func pause_rect(w: Vector2) -> Rect2:
		return Rect2(w.x - 16.0 - PAUSE_SIZE, 18.0, PAUSE_SIZE, PAUSE_SIZE)

	func _draw() -> void:
		var w: Vector2 = hud.pad_size()
		var font: Font = ThemeDB.fallback_font
		var gold: Color = GameTheme.color("gold2")
		# Wind Step: the HUD's medallion, larger.
		var c: Vector2 = dash_at(w)
		hud.wind.paint(self, c, DASH_R)
		var k: String = "WIND STEP"
		var kw: Vector2 = font.get_string_size(k, HORIZONTAL_ALIGNMENT_LEFT, -1.0, 11)
		draw_string(font, Vector2(c.x - kw.x / 2.0, c.y + DASH_R + 18.0), k, HORIZONTAL_ALIGNMENT_LEFT, -1.0, 11,
				gold if hud.wind.have > 0 else GameTheme.color("mute"))
		# Pause: two bars.
		var r: Rect2 = pause_rect(w)
		draw_style_box(GameTheme.box("hud_plate"), r)
		var bar: Vector2 = Vector2(8.0, 26.0)
		var mid: Vector2 = r.get_center()
		draw_rect(Rect2(mid + Vector2(-13.0, -13.0), bar), gold)
		draw_rect(Rect2(mid + Vector2(5.0, -13.0), bar), gold)
		# game.js runDrawStick.
		if stick_on:
			draw_arc(stick_from, TouchInput.STICK_RING, 0.0, TAU, 48, Color(1.0, 1.0, 1.0, 0.47), 2.0, true)
			draw_circle(stick_knob, TouchInput.STICK_KNOB, Color(1.0, 1.0, 1.0, 0.53))
