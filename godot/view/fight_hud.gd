class_name FightHud
extends CanvasLayer
## What the player reads during a fight: health, qi and level, time, kills, Jade, Wind Step, the master's bar, the
## stage event's warning and banner, announcements, the card panel (level-up, chest, shrine blessing), the pause
## overlay and the result screen. Built in code, plain boxes and text (the look comes after the port). It reads the
## fight and the driver's events; buttons only send signals to GameMain, which calls the fight's choice API.
## The JavaScript original is src/screens/hud.js.

signal card_clicked(i: int)
signal reroll_clicked
signal banish_clicked
signal descend_clicked
signal resume_clicked
signal restart_clicked
signal menu_clicked

const NOTE_SECS: float = 3.5

var root: Control
var hp_fill: ColorRect
var hp_label: Label
var xp_fill: ColorRect
var level_label: Label
var time_label: Label
var kills_label: Label
var next_label: Label
var jade_label: Label
var dash_label: Label
var extra_label: Label
var master_box: VBoxContainer
var master_label: Label
var master_fill: ColorRect
var banner: VBoxContainer
var banner_title: Label
var banner_desc: Label
var banner_fill: ColorRect
var notes_box: VBoxContainer
var hurt_flash: ColorRect
var moon_tint: ColorRect
var cards_panel: Control
var cards_title: Label
var cards_kicker: Label
var cards_row: HBoxContainer
var card_buttons: Array[Button] = []
var card_names: Array[Label] = []
var card_kinds: Array[Label] = []
var card_descs: Array[Label] = []
var reroll_button: Button
var banish_button: Button
var descend_button: Button
var cards_hint: Label
var pause_panel: Control
var pause_info: Label
var result_panel: Control
var result_title: Label
var result_info: Label

var _notes: Array[Label] = []
var _note_t: Array[float] = []
var _hurt: float = 0.0
var _hp_w: float = 260.0
var _bar_w: float = 420.0


func _init() -> void:
	name = "Hud"
	layer = 1
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	moon_tint = _rect(root, Color(0.8, 0.05, 0.05, 0.13))
	moon_tint.set_anchors_preset(Control.PRESET_FULL_RECT)
	moon_tint.visible = false
	hurt_flash = _rect(root, Color(1.0, 0.1, 0.1, 0.0))
	hurt_flash.set_anchors_preset(Control.PRESET_FULL_RECT)
	# Qi toward the next level: a strip across the top.
	var xp_back: ColorRect = _rect(root, Color(0.0, 0.0, 0.0, 0.55))
	xp_back.set_anchors_preset(Control.PRESET_TOP_WIDE)
	xp_back.offset_bottom = 10.0
	xp_fill = _rect(xp_back, Color(0.35, 0.85, 1.0))
	xp_fill.size = Vector2(0.0, 10.0)
	# Top left: health, level, lives and ward.
	var tl: VBoxContainer = VBoxContainer.new()
	tl.position = Vector2(16.0, 18.0)
	root.add_child(tl)
	level_label = _label(tl, "Level 1", 20)
	var hp_back: ColorRect = _rect(tl, Color(0.0, 0.0, 0.0, 0.6))
	hp_back.custom_minimum_size = Vector2(_hp_w, 18.0)
	hp_fill = _rect(hp_back, Color(0.85, 0.2, 0.2))
	hp_fill.size = Vector2(_hp_w, 18.0)
	hp_label = _label(hp_back, "", 14)
	hp_label.position = Vector2(8.0, -1.0)
	extra_label = _label(tl, "", 15)
	# Top centre: time, kills, the master's clock; the stage event's banner under it.
	var tc: VBoxContainer = VBoxContainer.new()
	tc.set_anchors_preset(Control.PRESET_CENTER_TOP)
	tc.offset_left = -220.0
	tc.offset_right = 220.0
	tc.offset_top = 16.0
	tc.alignment = BoxContainer.ALIGNMENT_BEGIN
	root.add_child(tc)
	time_label = _label(tc, "0:00", 30)
	time_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	kills_label = _label(tc, "", 16)
	kills_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	next_label = _label(tc, "", 14)
	next_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner = VBoxContainer.new()
	tc.add_child(banner)
	banner_title = _label(banner, "", 24)
	banner_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_desc = _label(banner, "", 16)
	banner_desc.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var bb: ColorRect = _rect(banner, Color(0.0, 0.0, 0.0, 0.5))
	bb.custom_minimum_size = Vector2(440.0, 6.0)
	banner_fill = _rect(bb, Color(1.0, 0.8, 0.4))
	banner_fill.size = Vector2(440.0, 6.0)
	banner.visible = false
	# Top right: Jade, Wind Step, rerolls and banishes, the terrain's boosts.
	var tr: VBoxContainer = VBoxContainer.new()
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.offset_left = -300.0
	tr.offset_right = -16.0
	tr.offset_top = 18.0
	root.add_child(tr)
	jade_label = _label(tr, "", 20)
	jade_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	dash_label = _label(tr, "", 18)
	dash_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	# Bottom centre: the master's health.
	master_box = VBoxContainer.new()
	master_box.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	master_box.offset_left = -_bar_w / 2.0
	master_box.offset_right = _bar_w / 2.0
	master_box.offset_top = -64.0
	master_box.offset_bottom = -20.0
	root.add_child(master_box)
	master_label = _label(master_box, "", 18)
	master_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var mb: ColorRect = _rect(master_box, Color(0.0, 0.0, 0.0, 0.6))
	mb.custom_minimum_size = Vector2(_bar_w, 14.0)
	master_fill = _rect(mb, Color(0.9, 0.15, 0.25))
	master_fill.size = Vector2(_bar_w, 14.0)
	master_box.visible = false
	# Bottom left: announcements.
	notes_box = VBoxContainer.new()
	notes_box.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	notes_box.offset_left = 16.0
	notes_box.offset_top = -220.0
	notes_box.offset_right = 600.0
	notes_box.offset_bottom = -16.0
	notes_box.alignment = BoxContainer.ALIGNMENT_END
	root.add_child(notes_box)
	_build_cards()
	_build_pause()
	_build_result()


func _rect(parent: Control, c: Color) -> ColorRect:
	var r: ColorRect = ColorRect.new()
	r.color = c
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(r)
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


func _button(parent: Control, text: String) -> Button:
	var b: Button = Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 18)
	parent.add_child(b)
	return b


## A dark full-screen backdrop with a centred box; returns the box's column.
func _overlay(dim: float) -> Array:
	var back: ColorRect = ColorRect.new()
	back.color = Color(0.0, 0.0, 0.0, dim)
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	back.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(back)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	back.add_child(center)
	var panel: PanelContainer = PanelContainer.new()
	center.add_child(panel)
	var margin: MarginContainer = MarginContainer.new()
	for side: String in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 22)
	panel.add_child(margin)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 12)
	margin.add_child(col)
	back.visible = false
	return [back, col]


func _build_cards() -> void:
	var o: Array = _overlay(0.45)
	cards_panel = o[0]
	var col: VBoxContainer = o[1]
	cards_title = _label(col, "", 28)
	cards_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cards_kicker = _label(col, "", 15)
	cards_kicker.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cards_row = HBoxContainer.new()
	cards_row.add_theme_constant_override("separation", 14)
	col.add_child(cards_row)
	for i: int in 4:
		var b: Button = Button.new()
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(250.0, 230.0)
		cards_row.add_child(b)
		var v: VBoxContainer = VBoxContainer.new()
		v.set_anchors_preset(Control.PRESET_FULL_RECT)
		v.offset_left = 12.0
		v.offset_right = -12.0
		v.offset_top = 10.0
		v.offset_bottom = -10.0
		v.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(v)
		var k: Label = _label(v, "", 14)
		var nm: Label = _label(v, "", 21)
		nm.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		var d: Label = _label(v, "", 15)
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		d.size_flags_vertical = Control.SIZE_EXPAND_FILL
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
	descend_button = _button(row, "Descend (D)")
	descend_button.pressed.connect(func() -> void: descend_clicked.emit())
	cards_hint = _label(col, "", 14)
	cards_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER


func _on_card(i: int) -> void:
	card_clicked.emit(i)


func _build_pause() -> void:
	var o: Array = _overlay(0.55)
	pause_panel = o[0]
	var col: VBoxContainer = o[1]
	var t: Label = _label(col, "Paused", 34)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	pause_info = _label(col, "", 16)
	pause_info.custom_minimum_size = Vector2(560.0, 0.0)
	pause_info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var row: HBoxContainer = HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	col.add_child(row)
	_button(row, "Resume (Esc)").pressed.connect(func() -> void: resume_clicked.emit())
	_button(row, "End run and bank, then restart (R)").pressed.connect(func() -> void: restart_clicked.emit())
	_button(row, "End run and bank, then menu (M)").pressed.connect(func() -> void: menu_clicked.emit())


func _build_result() -> void:
	var o: Array = _overlay(0.6)
	result_panel = o[0]
	var col: VBoxContainer = o[1]
	result_title = _label(col, "", 40)
	result_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	result_info = _label(col, "", 17)
	result_info.custom_minimum_size = Vector2(520.0, 0.0)
	result_info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var row: HBoxContainer = HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	col.add_child(row)
	_button(row, "Restart (R / Enter)").pressed.connect(func() -> void: restart_clicked.emit())
	_button(row, "Menu (M)").pressed.connect(func() -> void: menu_clicked.emit())


## Clears everything for a new fight.
func reset() -> void:
	for l: Label in _notes:
		l.queue_free()
	_notes.clear()
	_note_t.clear()
	_hurt = 0.0
	cards_panel.visible = false
	pause_panel.visible = false
	result_panel.visible = false
	banner.visible = false
	master_box.visible = false


func note(text: String, c: Color = Color(1.0, 0.95, 0.8)) -> void:
	if text == "":
		return
	var l: Label = _label(notes_box, text, 18)
	l.modulate = c
	_notes.append(l)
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
				note("You rise again (a life spent)", Color(1.0, 0.9, 0.5))
			"union":
				note("Union forged: " + art_name(f, src), Color(0.8, 0.7, 1.0))
			"awaken":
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
				if src == "gear" or src == "shard" or src == "page" or src == "chest" or src == "talisman" or src == "vortex":
					note("Picked up: " + src, Color(0.85, 1.0, 0.85))


static func master_name(f: Fight) -> String:
	if f.stage_index >= 0 and f.stage_index < f.data.masters.size():
		return str(f.data.masters[f.stage_index].get("name", "the master"))
	return "the master"


static func art_name(f: Fight, id: String) -> String:
	var a: Dictionary = f.data.arts.get(id, {})
	if a.has("name"):
		return str(a["name"])
	for u: Dictionary in f.data.unions:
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
	var out: Dictionary = {"kind": kind.capitalize(), "name": id, "desc": "", "color": Color.WHITE}
	match kind:
		"weapon", "passive", "inscription":
			var a: Dictionary = f.data.arts.get(id, {})
			out["name"] = str(a.get("name", id))
			var levels: Array = a.get("levels", [])
			var line: String = str(levels[level - 1]) if level >= 1 and level <= levels.size() else ""
			out["kind"] = kind.capitalize() + ("  ·  new" if level <= 1 else "  ·  level %d" % level)
			out["desc"] = (str(a.get("desc", "")) + "\n" + line) if level <= 1 else line
			if a.has("color"):
				out["color"] = Color.html(str(a["color"]))
		"union":
			for u: Dictionary in f.data.unions:
				if str(u.get("id")) == id:
					out["name"] = str(u.get("name", id))
					out["desc"] = str(u.get("desc", ""))
					var needs: PackedStringArray = PackedStringArray()
					var list: Array = u.get("needs", [])
					for n: Variant in list:
						needs.append(art_name(f, str(n)))
					out["kind"] = "Union  ·  " + " + ".join(needs)
					if u.has("color"):
						out["color"] = Color.html(str(u["color"]))
		"boon":
			for b: Dictionary in f.data.boons:
				if str(b.get("id")) == id:
					out["name"] = str(b.get("name", id))
					out["desc"] = str(b.get("desc", ""))
					if b.has("color"):
						out["color"] = Color.html(str(b["color"]))
		"blessing":
			var all: Array = f.data.events.get("boons", [])
			for v: Variant in all:
				var b: Dictionary = v
				if str(b.get("id")) == str(card.get("boon", "")):
					out["name"] = str(b.get("name", id))
					out["desc"] = str(b.get("desc", ""))
					if b.has("color"):
						out["color"] = Color.html(str(b["color"]))
		"ascent":
			# The summit (ascent.js ascSummit): bank the trial now, or climb.
			if str(card.get("act", "")) == "bank":
				out["kind"] = "End the run"
				out["name"] = "Bank the trial"
				out["desc"] = str(f.data.ascent.get("bank_desc", ""))
				out["color"] = Color(0.95, 0.85, 0.5)
			else:
				out["kind"] = "The Ascent"
				out["name"] = "Ascend"
				out["desc"] = str(f.data.ascent.get("ascend_desc", ""))
				out["color"] = Color(0.6, 0.85, 1.0)
		"gift":
			var gifts: Array = f.data.ascent.get("gifts", [])
			for v: Variant in gifts:
				var g: Dictionary = v
				if str(g.get("id")) == str(card.get("gift", "")):
					out["kind"] = "Gift  " + str(g.get("glyph", ""))
					out["name"] = str(g.get("name", id))
					var heals: bool = f.world.get_stat("heal") > 0.0
					out["desc"] = str(g.get("desc" if heals or not g.has("desc_no_heal") else "desc_no_heal", ""))
					if g.has("color"):
						out["color"] = Color.html(str(g["color"]))
			if str(card.get("boon", "")) != "":
				out["desc"] = str(out["desc"]) + "\n" + str(card_text(f, {"kind": "blessing", "id": id,
						"boon": card["boon"]})["name"])
	return out


## The Ascent's line on the HUD: the floor and its part, or "" off the climb.
static func ascent_text(f: Fight) -> String:
	var a: FightAscent = f.asc
	if a == null or not a.on:
		return ""
	var wave: float = f.data.ascent.get("wave", 0.0)
	var part: String = {"wave": "wave %.0fs" % maxf(wave - a.t, 0.0),
		"guardian": "guardian", "cleared": "cleared", "rest": "rest"}.get(a.phase, "")
	return "Ascent floor %d  ·  %s  ·  %d cleared" % [a.n, part, a.cleared]


## Shows the hand of hero 0 with the choice's title. banishing: the next card chosen is banished.
func show_cards(f: Fight, c: Dictionary, banishing: bool) -> void:
	var h: FightHero = f.heroes[0]
	cards_panel.visible = true
	var kind: String = str(c.get("kind", "level"))
	var titles: Dictionary = f.data.loot.get("choices", {})
	var climb: bool = kind == "summit" or kind == "gift"
	var tk: Dictionary = titles.get("blessing" if c.has("hand") and not climb else kind, {})
	cards_title.text = str(c.get("title", tk.get("title", "Choose")))
	if c.has("hand") and not climb:
		cards_title.text = str(tk.get("title", "Spirit Shrine"))
	cards_kicker.text = str(c.get("kicker", tk.get("kicker", "")))
	for i: int in card_buttons.size():
		var b: Button = card_buttons[i]
		if i >= h.hand.size():
			b.visible = false
			continue
		b.visible = true
		var t: Dictionary = card_text(f, h.hand[i])
		card_kinds[i].text = "%d   %s" % [i + 1, str(t["kind"])]
		card_names[i].text = str(t["name"])
		var col: Color = t["color"]
		card_names[i].modulate = col
		card_descs[i].text = str(t["desc"])
	var blessing: bool = not h.hand.is_empty() and ["blessing", "ascent", "gift"].has(str(h.hand[0].get("kind", "")))
	# A rest after a floor offers the descent too (not the rest before floor 1).
	descend_button.visible = kind == "gift" and f.asc != null and f.asc.phase == "rest" and not f.asc.first_rest
	reroll_button.text = "Reroll (R)  ·  %d left" % h.rerolls
	reroll_button.disabled = h.rerolls <= 0 or blessing
	banish_button.text = ("Cancel banish (B)" if banishing else "Banish (B)") + "  ·  %d left" % h.banishes
	banish_button.disabled = (h.banishes <= 0 or blessing) and not banishing
	cards_hint.text = ("Banishing: press 1-%d (or click) on the card to remove for this run" % h.hand.size()) if banishing \
			else "Press 1-%d or click a card" % h.hand.size()


func hide_cards() -> void:
	cards_panel.visible = false


func show_pause(f: Fight, fight_seed: int, hero_name: String, stage_name: String) -> void:
	pause_panel.visible = true
	pause_info.text = "%s  ·  %s  ·  Tribulation %d\nTime %s  ·  Kills %d  ·  Level %d\n\n%s\n\nKeys: WASD or arrows move, Space Wind Step, Esc or P pause, 1-4 cards, R reroll, B banish.\nFight seed %d (tell it when you report a problem)." % [
		hero_name, stage_name, f.peril, clock_text(f.time()), f.kills, f.heroes[0].level, build_text(f), fight_seed]


func hide_pause() -> void:
	pause_panel.visible = false


## The arts the hero holds, with their levels.
static func build_text(f: Fight) -> String:
	var ar: Armory = f.heroes[0].armory
	var parts: PackedStringArray = PackedStringArray()
	for group: Dictionary in [ar.weapons, ar.passives, ar.inscriptions]:
		for id: Variant in group:
			var lv: int = group[id]
			parts.append("%s %d" % [art_name(f, str(id)), lv])
	for id: Variant in ar.fused:
		parts.append(art_name(f, str(id)))
	return "Arts: " + (", ".join(parts) if not parts.is_empty() else "none")


## The run's end. banked: what the run brought the account (RunBank.bank's value), shown when given.
func show_result(f: Fight, banked: Dictionary = {}) -> void:
	result_panel.visible = true
	var won: bool = f.result == "won"
	result_title.text = "Victory" if won else "Fallen"
	result_title.modulate = Color(1.0, 0.85, 0.4) if won else Color(1.0, 0.45, 0.4)
	var top: Array = []
	for k: Variant in f.damage_by:
		var v: float = f.damage_by[k]
		top.append([v, str(k)])
	top.sort_custom(_more_damage)
	var dmg: PackedStringArray = PackedStringArray()
	for i: int in mini(5, top.size()):
		var row: Array = top[i]
		var amount: float = row[0]
		dmg.append("  %s: %d" % [art_name(f, str(row[1])), roundi(amount)])
	result_info.text = "Time %s  ·  Kills %d  ·  Level %d\nJade %d  ·  Spirit stones %d  ·  Loot %d\n\n%s\n\nDamage by source:\n%s" % [
		clock_text(f.time()), f.kills, f.heroes[0].level, floori(f.jade), f.stones, f.loot.size(), build_text(f),
		"\n".join(dmg)]
	if not banked.is_empty():
		var items: Array = banked.get("items", [])
		result_info.text += "\n\nBanked: +%d Jade  ·  +%d fame  ·  +%d hero XP (level %d)  ·  %d gear%s" % [
				int(AccountNum.f(banked.get("jade", 0.0))), int(AccountNum.f(banked.get("fame", 0.0))),
				int(AccountNum.f(banked.get("xp", 0.0))), int(AccountNum.f(banked.get("levelAfter", 0.0))), items.size(),
				"  ·  a new rank!" if banked.get("rankUp", false) == true else ""]


static func _more_damage(a: Array, b: Array) -> bool:
	var x: float = a[0]
	var y: float = b[0]
	return x > y


func hide_result() -> void:
	result_panel.visible = false


## Every frame: the numbers and bars from the fight.
func update(f: Fight, real_dt: float) -> void:
	var h: FightHero = f.heroes[0]
	var mx: float = h.stats.get_stat("max")
	var hp_frac: float = clampf(h.hp / maxf(mx, 1.0), 0.0, 1.0)
	hp_fill.size = Vector2(_hp_w * hp_frac, 18.0)
	hp_label.text = "%d / %d" % [ceili(maxf(h.hp, 0.0)), roundi(mx)]
	var root_w: float = root.size.x if root.size.x > 0.0 else 1280.0
	xp_fill.size = Vector2(root_w * clampf(h.xp / maxf(h.goal, 1.0), 0.0, 1.0), 10.0)
	level_label.text = "Level %d" % h.level
	var extra: PackedStringArray = PackedStringArray()
	if h.lives > 0:
		extra.append("Lives %d" % h.lives)
	if h.stats.get_stat("ward_cd") > 0.0:
		extra.append("Ward ready" if h.ward else "Ward %.0fs" % h.ward_t)
	if f.terrain.steel_t > 0.0:
		extra.append("Borrowed Steel %.0fs" % f.terrain.steel_t)
	if f.terrain.mind_t > 0.0:
		extra.append("Clear Mind %.0fs" % f.terrain.mind_t)
	if f.vows != null:
		extra.append("Vows %d" % roundi(f.vows.pts))
	var climb: String = ascent_text(f)
	if climb != "":
		extra.append(climb)
	extra_label.text = "   ".join(extra)
	time_label.text = clock_text(f.time())
	kills_label.text = "Kills %d" % f.kills
	var until: float = f.master_at() - f.time()
	next_label.text = ("Master in " + clock_text(until)) if f.master == null and until > 0.0 and until < INF else ""
	jade_label.text = "Jade %d" % floori(f.jade)
	var full: int = int(h.stats.get_stat("dash_charges"))
	var marks: String = ""
	for i: int in full:
		marks += "■" if i < h.charges else "□"
	dash_label.text = "Wind Step " + marks + ("" if h.charges >= full else "  %.1fs" % maxf(h.cool, 0.0))
	# The master.
	var m: Foe = f.master
	master_box.visible = m != null and not m.dead and not m.gone
	if master_box.visible:
		master_label.text = master_name(f)
		master_fill.size = Vector2(_bar_w * clampf(m.hp / maxf(m.max_hp, 1.0), 0.0, 1.0), 14.0)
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
		banner_title.modulate = col if not warn else Color(1.0, 0.7, 0.35)
		banner_fill.color = col
		banner_fill.size = Vector2(440.0 * clampf(s.t / maxf(s.len, 0.001), 0.0, 1.0), 6.0)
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
