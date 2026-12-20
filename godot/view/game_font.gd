class_name GameFont
extends RefCounted
## The game's text font: Godot's default UI font, with Noto Sans SC (SIL Open Font License 1.1, notice in
## fonts/OFL-NotoSansSC.txt) behind it for what the default lacks: Chinese (生死与共) and marks such as ■ □ ◆.
## fonts/noto_sans_sc_game.ttf holds only the characters the build uses (tools/font/subset.py makes it).

const PATH: String = "res://fonts/noto_sans_sc_game.ttf"

## Marks in the shared content (taken from the JavaScript game) that neither font has, and what is drawn instead.
const SUBS: Dictionary = {"◈": "◇", "✦": "★", "✕": "×"}

static var _noto: Font = null


## Text as drawn: the marks in SUBS swapped for ones the fonts have.
static func shown(text: String) -> String:
	var out: String = text
	for k: String in SUBS:
		out = out.replace(k, str(SUBS[k]))
	return out


static func noto() -> Font:
	if _noto == null:
		_noto = load(PATH) as Font
	return _noto


## Puts the Noto cut behind the default font once (every Control without a font of its own uses the default).
static func install() -> void:
	var base: Font = ThemeDB.fallback_font
	var n: Font = noto()
	if base == null or n == null or base.fallbacks.has(n):
		return
	var fb: Array[Font] = base.fallbacks.duplicate()
	fb.append(n)
	base.fallbacks = fb


## Whether text can be drawn: each character is in the default font or in the Noto cut.
static func missing(text: String) -> String:
	var base: Font = ThemeDB.fallback_font
	var n: Font = noto()
	var out: String = ""
	for i: int in text.length():
		var c: int = text.unicode_at(i)
		if c < 32:
			continue
		if not base.has_char(c) and (n == null or not n.has_char(c)) and not out.contains(char(c)):
			out += char(c)
	return out
