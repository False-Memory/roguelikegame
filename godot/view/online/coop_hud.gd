class_name CoopHud
extends Control
## What a co-op fight adds to the HUD: the companions' names and health (a list, and over their heads), arrows to those
## out of sight, the Sworn Bond's warning, the rescue, and whom the fight waits for. It reads the fight and the driver.

const LIST_AT: Vector2 = Vector2(14.0, 142.0)
const ROW: Vector2 = Vector2(196.0, 36.0)
const HEALTH: Color = Color(0.5, 0.94, 0.82)
const WARN: Color = Color(1.0, 0.78, 0.4)
const BAD: Color = Color(1.0, 0.42, 0.35)

var game: CoopGame
var line: Label
var line_text: String = ""


func _init(g: CoopGame) -> void:
	name = "CoopHud"
	game = g
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	line = Label.new()
	line.theme_type_variation = "HeadingLabel"
	line.set_anchors_preset(Control.PRESET_TOP_WIDE)
	line.offset_top = 176.0
	line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	line.add_theme_font_size_override("font_size", 22)
	line.add_theme_color_override("font_outline_color", Color(0.0, 0.0, 0.0, 0.85))
	line.add_theme_constant_override("outline_size", 8)
	add_child(line)


func _process(_delta: float) -> void:
	_say()
	queue_redraw()


## What the companions did, as notes.
func hear(evs: Array[Dictionary]) -> void:
	for ev: Dictionary in evs:
		var type: String = str(ev["type"])
		if not type in ["fallen", "rescued", "left", "bond_broken"]:
			continue
		var h: FightHero = ev["hero"]
		var own: bool = h.seat == game.seat
		var text: String = Online.word("fight", type) % game.name_of(h.seat)
		if own:
			text = Online.word("fight", "you_rescued") if type == "rescued" else ""
		game.main.hud.note(text, HEALTH if type == "rescued" else BAD)


# The one line in the middle: the most pressing thing.
func _say() -> void:
	var f: Fight = game.run.fight
	var h: FightHero = f.mine()
	var m: Coop.Mate = f.coop.mates[h.seat]
	var text: String = ""
	var col: Color = WARN
	if game.run.over():
		pass
	elif not game.online.link.on() or (game.driver.quiet_us > 1500000 and game.driver.taken > 0):
		text = Online.word("fight", "lost")
		col = BAD
	elif game.driver.waiting_steps() > CoopDriver.FAR_BEHIND * 4:
		text = Online.word("fight", "behind")
	elif not game.run.choosing.is_empty():
		var secs: int = ceili(maxf(0.0, game.run.choose_left))
		if game.main.state == GameMain.State.CHOOSING:
			text = Online.word("fight", "clock") % secs
		else:
			var who: PackedStringArray = PackedStringArray()
			for s: int in game.run.choosing:
				if s != game.seat:
					who.append(game.name_of(s))
			if not who.is_empty():
				text = Online.word("fight", "waiting") % [", ".join(who), secs]
	elif not h.alive():
		text = Online.word("fight", "helped" if m.help > 0.0 else "down")
		col = HEALTH if m.help > 0.0 else BAD
	elif m.broken:
		text = Online.word("fight", "broken")
		col = BAD
	elif m.away > 0.0:
		text = Online.word("fight", "far")
	if text != line_text:
		line_text = text
		line.text = GameFont.shown(text)
	line.add_theme_color_override("font_color", col)
	# Above the cards, not over them.
	line.offset_top = 6.0 if game.main.state == GameMain.State.CHOOSING else 176.0


func _draw() -> void:
	var f: Fight = game.run.fight
	var cam: Camera3D = game.main.world.camera
	var font: Font = get_theme_font("font", "Label")
	var hidden: bool = game.main.state == GameMain.State.CHOOSING or game.main.state == GameMain.State.PAUSED
	var n: int = 0
	for h: FightHero in f.heroes:
		if h.seat == game.seat:
			continue
		var m: Coop.Mate = f.coop.mates[h.seat]
		var share: float = clampf(h.hp / maxf(h.stats.get_stat("max"), 1.0), 0.0, 1.0)
		var col: Color = TestAccount.hero_color(h.index)
		if not hidden:
			var box: Rect2 = Rect2(LIST_AT + Vector2(0.0, float(n) * (ROW.y + 4.0)), ROW)
			draw_rect(box, Color(0.03, 0.06, 0.06, 0.72))
			draw_rect(Rect2(box.position, Vector2(3.0, box.size.y)), col)
			var state: String = "left" if m.gone else "fallen" if not h.alive() else "too far" if m.away > 0.0 else ""
			draw_string(font, box.position + Vector2(10.0, 16.0), GameFont.shown(game.name_of(h.seat)), HORIZONTAL_ALIGNMENT_LEFT,
					118.0, 14, Color(col.lightened(0.4), 0.5 if m.gone else 1.0))
			draw_string(font, box.position + Vector2(130.0, 16.0), state, HORIZONTAL_ALIGNMENT_RIGHT, 60.0, 12, BAD)
			_bar(box.position + Vector2(10.0, 23.0), 178.0, 7.0, share)
		n += 1
		if m.gone or cam == null or hidden:
			continue
		_over_head(f, h, m, cam, font, col, share)


func _over_head(f: Fight, h: FightHero, m: Coop.Mate, cam: Camera3D, font: Font, col: Color, share: float) -> void:
	var at3: Vector3 = Vector3(h.x, 92.0, h.y)
	var inside: Rect2 = Rect2(Vector2.ZERO, size).grow_individual(-36.0, -170.0, -36.0, -100.0)
	if not cam.is_position_behind(at3):
		var at: Vector2 = cam.unproject_position(at3)
		if Rect2(Vector2.ZERO, size).grow(-10.0).has_point(at):
			draw_string_outline(font, at + Vector2(-80.0, -8.0), GameFont.shown(game.name_of(h.seat)), HORIZONTAL_ALIGNMENT_CENTER,
					160.0, 13, 5, Color(0.0, 0.0, 0.0, 0.8))
			draw_string(font, at + Vector2(-80.0, -8.0), GameFont.shown(game.name_of(h.seat)), HORIZONTAL_ALIGNMENT_CENTER,
					160.0, 13, col.lightened(0.45))
			_bar(at + Vector2(-32.0, -3.0), 64.0, 6.0, share if h.alive() else clampf(m.help / f.coop.rescue_secs(h), 0.0, 1.0),
					HEALTH if h.alive() else WARN)
			return
	# Out of sight: an arrow at the screen's edge, with the distance.
	var own: FightHero = f.mine()
	var way: Vector2 = Vector2(h.x - own.x, h.y - own.y)
	if way.length() < 1.0:
		return
	var dir: Vector2 = way.normalized()
	var mid: Vector2 = inside.get_center()
	var k: float = minf(inside.size.x * 0.5 / maxf(absf(dir.x), 0.001), inside.size.y * 0.5 / maxf(absf(dir.y), 0.001))
	var tip: Vector2 = mid + dir * k
	var side: Vector2 = dir.orthogonal() * 11.0
	draw_colored_polygon(PackedVector2Array([tip + dir * 12.0, tip - dir * 8.0 + side, tip - dir * 8.0 - side]),
			BAD if not h.alive() else col.lightened(0.2))
	draw_string_outline(font, tip - Vector2(dir.x * 66.0, dir.y * 28.0) + Vector2(-60.0, 5.0), game.name_of(h.seat), HORIZONTAL_ALIGNMENT_CENTER, 120.0, 12, 5,
			Color(0.0, 0.0, 0.0, 0.8))
	draw_string(font, tip - Vector2(dir.x * 66.0, dir.y * 28.0) + Vector2(-60.0, 5.0), game.name_of(h.seat), HORIZONTAL_ALIGNMENT_CENTER, 120.0, 12,
			col.lightened(0.45))


func _bar(at: Vector2, w: float, h: float, share: float, col: Color = HEALTH) -> void:
	draw_rect(Rect2(at - Vector2(1.0, 1.0), Vector2(w + 2.0, h + 2.0)), Color(0.0, 0.0, 0.0, 0.7))
	draw_rect(Rect2(at, Vector2(w * share, h)), BAD if share < 0.3 and col == HEALTH else col)
