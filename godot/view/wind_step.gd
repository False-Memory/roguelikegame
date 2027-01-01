class_name WindStep
extends Control
## Wind Step's medallion (hud.js hudDash): the painting of the icons' "dash" mark in a ring, shaded while it comes
## back with the seconds left and the ring filling, and a pip for each charge when there is more than one. The HUD
## shows it beside the build bar with its key; the touch button (FightHud.TouchPad) draws the same medallion larger.

var have: int = 1
var full: int = 1
var left: float = 0.0
var cd: float = 1.0
## Held here: a drawing keeps no texture alive by itself.
var pic: Texture2D = GlyphIcon.mark_picture("dash")


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


## True when something shown changed.
func show_state(have_n: int, full_n: int, left_s: float, cd_s: float) -> bool:
	var f: int = maxi(1, full_n)
	var l: float = maxf(left_s, 0.0)
	if have == have_n and full == f and left == l:
		return false
	have = have_n
	full = f
	left = l
	cd = maxf(cd_s, 0.001)
	queue_redraw()
	return true


func _draw() -> void:
	paint(self, size * 0.5, minf(size.x, size.y) * 0.5 - 3.0)


## Draws the medallion on another control (its _draw), centred on c with radius r.
func paint(on: Control, c: Vector2, r: float) -> void:
	var ready: bool = have > 0
	var jade: Color = GameTheme.color("jade")
	var gold: Color = GameTheme.color("gold2")
	var s: UiShapes = UiShapes.new()
	s.disc(c, r, GlyphIcon.INK)
	s.flush(on)
	if pic != null:
		GlyphIcon.draw_disc(on, c, r - 1.0, pic, Color.WHITE if ready else Color(0.38, 0.42, 0.42))
	var part: float = 1.0 if have >= full else clampf(1.0 - left / cd, 0.0, 1.0)
	s.ring(c, r, maxf(2.0, r * 0.07), Color(GameTheme.color("gold"), 0.45))
	if part > 0.0:
		s.ring(c, r, maxf(2.5, r * 0.09), gold if part >= 1.0 else jade, -PI / 2.0, TAU * part)
	s.flush(on)
	var font: Font = ThemeDB.fallback_font
	if not ready or pic == null:
		var t: String = "%.1f" % left if not ready else "风"
		var fs: int = int(r * 0.62)
		var w: float = font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs).x
		var p: Vector2 = c + Vector2(-w / 2.0, (font.get_ascent(fs) - font.get_descent(fs)) * 0.5)
		on.draw_string_outline(font, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, 5, Color(0.0, 0.0, 0.0, 0.85))
		on.draw_string(font, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, GameTheme.color("text"))
	if full > 1:
		var pip: float = maxf(3.0, r * 0.1)
		var step: float = pip * 3.0
		var x0: float = c.x - step * float(full - 1) / 2.0
		for i: int in full:
			var at: Vector2 = Vector2(x0 + step * float(i), c.y + r * 0.72)
			s.disc(at, pip + 1.5, GlyphIcon.INK)
			s.disc(at, pip, gold if i < have else Color(1.0, 1.0, 1.0, 0.22))
		s.flush(on)
