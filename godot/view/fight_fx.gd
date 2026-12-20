class_name FightFx
extends Node2D
## The fight's feedback in the view: damage numbers, floating texts, bursts, the art effects of instant swings and
## sweeps, hit sparks, kill debris, the foes' health bars and the screen shake. It reads the fight's events (the
## frame's copy FightDriver keeps) and the fight's state, and never writes to the fight.
##
## What each thing looks like is data: data/view/effects.json (every "vfx" look the fight names maps to one of the
## generic types below, with its colour, life and size). The JavaScript game's sources: src/fight/game.js (runFx,
## runNumber, float, burst, runShake and the overlay that draws numbers and texts), src/view3d/effects/r3fx.js (hit
## sparks, kill splashes), r3artfx.js and r3artx0..4.js (the art looks), r3core.js and r3cine.js (the shake and the
## field-of-view punch).
##
## Everything lives in fixed pools made when the fight's view is built: a frame allocates nothing. The 3D pieces go
## through WorldView's batches (drawn between its begin and end); numbers, texts and bars are drawn on this canvas
## item, over the 3D view and under the HUD. Picture-only randomness (a spark's direction, a spin's start) comes
## from this view's own small generator, never from the fight's stream.

const PATH: String = "res://data/view/effects.json"

enum Kind { RING, ARC, EDGE, SPIN, LINE, LINK, BOLT, MARK }
const KINDS: Dictionary = {"ring": Kind.RING, "arc": Kind.ARC, "edge": Kind.EDGE, "spin": Kind.SPIN, "line": Kind.LINE,
	"link": Kind.LINK, "bolt": Kind.BOLT, "mark": Kind.MARK}


## One look from the table.
class Look:
	extends RefCounted
	var id: String = ""
	var kind: int = Kind.RING
	var col: Color = Color.WHITE
	var life: float = 0.3
	## A default size (used when the event gives none), the width of lines and bolts, an arc's half angle.
	var r: float = 0.0
	var w: float = 8.0
	var half: float = 0.0
	var follow: bool = false
	var sweep: bool = false
	## A ring starts at grow times its size and widens to all of it (shrink: the other way).
	var grow: float = 0.3
	var shrink: bool = false
	var fill: float = 0.0
	var alpha: float = 1.0
	var life_from_r: bool = false


static var _cache: Dictionary = {}

var world: WorldView
var data: Dictionary = {}
var looks: Dictionary = {}
var cap_effects: int = 420
## The art looks' own cap (arts.js artCaps.vfx); they do not count in the effects list.
var cap_art: int = 200
var cap_numbers: int = 252
var cap_important: int = 630
var cap_sparks: int = 22
var cap_debris: int = 12
var cap_particles: int = 520
## When false (the fight paused or choosing) nothing ages and no shake decays.
var running: bool = true
## When false the feedback takes no events and draws nothing (tests compare the fight with and without it).
var on: bool = true
## The field-of-view punch on big hits (r3cine.js), off when the player's camera moments are off.
var cine: bool = true

## The art effects and bursts on the ground (parallel arrays; n_fx in use).
var n_fx: int = 0
var _fx_look: Array[Look] = []
var _fx_x: PackedFloat32Array = PackedFloat32Array()
var _fx_y: PackedFloat32Array = PackedFloat32Array()
var _fx_r: PackedFloat32Array = PackedFloat32Array()
var _fx_a: PackedFloat32Array = PackedFloat32Array()
var _fx_half: PackedFloat32Array = PackedFloat32Array()
var _fx_x2: PackedFloat32Array = PackedFloat32Array()
var _fx_y2: PackedFloat32Array = PackedFloat32Array()
var _fx_age: PackedFloat32Array = PackedFloat32Array()
var _fx_life: PackedFloat32Array = PackedFloat32Array()
var _fx_col: PackedColorArray = PackedColorArray()
var _fx_burst: PackedByteArray = PackedByteArray()
var _fx_hero: Array[FightHero] = []
var _fx_foe: Array[Foe] = []
## Bursts in the art pool: they count, with numbers and texts, against the JavaScript game's one effect list.
var n_bursts: int = 0

## Numbers and floating texts (n_text in use).
var n_text: int = 0
var _tx_text: PackedStringArray = PackedStringArray()
var _tx_x: PackedFloat32Array = PackedFloat32Array()
var _tx_y: PackedFloat32Array = PackedFloat32Array()
var _tx_age: PackedFloat32Array = PackedFloat32Array()
var _tx_life: PackedFloat32Array = PackedFloat32Array()
var _tx_col: PackedColorArray = PackedColorArray()
var _tx_num: PackedByteArray = PackedByteArray()
var _tx_crit: PackedByteArray = PackedByteArray()

## Sparks and debris (n_parts in use).
var n_parts: int = 0
var _p: PackedFloat32Array = PackedFloat32Array()
var _p_col: PackedColorArray = PackedColorArray()
const PF: int = 9

## The shake (run.shake: seconds-long amount that decays by the fight's time) and the punch.
var shake: float = 0.0
var kick: float = 0.0
var shake_x: float = 0.0
var shake_y: float = 0.0
var _shake_seen: float = 0.0
var _clock: float = 0.0
var _seed: int = 0x2545F491

## Counts since the fight began (tests read them).
var made_numbers: int = 0
var made_texts: int = 0
var made_fx: int = 0
var unknown_looks: PackedStringArray = PackedStringArray()

var _f: Fight = null
var _font: Font = null
var _num_col: Color
var _crit_col: Color
var _outline: Color
var _bar_bg: Color = Color(0.02, 0.06, 0.07, 0.8)
## The characters drawn once at every size during the warm-up behind the lobby (warm); empty: none.
var _warm: String = ""
var _ev: Dictionary = {}
var _moves: Dictionary = {}


## The table, read once (JsJson: the same numbers as written).
static func table() -> Dictionary:
	if _cache.is_empty():
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(PATH))
		if p != null and p.ok and p.value is Dictionary:
			_cache = p.value
		else:
			push_error("FightFx: %s could not be read" % PATH)
	return _cache


static func _num(d: Dictionary, key: String, def: float) -> float:
	var v: Variant = d.get(key, null)
	if v is float:
		var x: float = v
		return x
	if v is int:
		var n: int = v
		return float(n)
	return def


## A number from an event's field.
static func _fv(v: Variant) -> float:
	if v is float:
		var x: float = v
		return x
	if v is int:
		var n: int = v
		return float(n)
	return 0.0


## One section of the table ({} when it is missing).
func _sec(key: String) -> Dictionary:
	var v: Variant = data.get(key, null)
	if v is Dictionary:
		var d: Dictionary = v
		return d
	return {}


func _init(w: WorldView = null) -> void:
	name = "FightFx"
	world = w
	data = table()
	var caps: Dictionary = _sec("caps")
	cap_effects = int(_num(caps, "effects", 420.0))
	cap_art = int(_num(caps, "art_looks", 200.0))
	cap_numbers = int(_num(caps, "numbers_below", 252.0))
	cap_important = int(_num(caps, "important_below", 630.0))
	cap_sparks = int(_num(caps, "sparks_per_frame", 22.0))
	cap_debris = int(_num(caps, "debris_per_frame", 12.0))
	cap_particles = int(_num(caps, "particles", 520.0))
	var all_looks: Dictionary = _sec("looks")
	for id: String in all_looks:
		var d: Dictionary = all_looks[id]
		looks[id] = _look(id, d)
	_ev = _sec("events")
	var mv: Variant = _sec("shake").get("moves", {})
	if mv is Dictionary:
		_moves = mv
	var num: Dictionary = _sec("number")
	_num_col = Color.html(str(num.get("color", "#fff1b7")))
	_crit_col = Color.html(str(num.get("crit_color", "#ffb14a")))
	_outline = Color.html(str(num.get("outline", "#061416e6")))
	# The pools: the shape pool holds the art looks (up to their own cap) and the bursts (which count in the
	# effects list with the numbers and texts); the text pool holds up to the important cap.
	var shapes: int = cap_art + cap_effects
	_fx_look.resize(shapes)
	_fx_hero.resize(shapes)
	_fx_foe.resize(shapes)
	# (Packed arrays are values: each is resized by name.)
	_fx_x.resize(shapes)
	_fx_y.resize(shapes)
	_fx_r.resize(shapes)
	_fx_a.resize(shapes)
	_fx_half.resize(shapes)
	_fx_x2.resize(shapes)
	_fx_y2.resize(shapes)
	_fx_age.resize(shapes)
	_fx_life.resize(shapes)
	_fx_col.resize(shapes)
	_fx_burst.resize(shapes)
	_tx_text.resize(cap_important)
	_tx_x.resize(cap_important)
	_tx_y.resize(cap_important)
	_tx_age.resize(cap_important)
	_tx_life.resize(cap_important)
	_tx_col.resize(cap_important)
	_tx_num.resize(cap_important)
	_tx_crit.resize(cap_important)
	_p.resize(cap_particles * PF)
	_p_col.resize(cap_particles)


## A look from its table entry (a type the view does not know draws as a ring).
static func _look(id: String, d: Dictionary) -> Look:
	var k: Look = Look.new()
	k.id = id
	var kind: int = KINDS.get(str(d.get("type", "ring")), Kind.RING)
	k.kind = kind
	k.col = Color.html(str(d.get("color", "#ffffff")))
	k.life = _num(d, "life", 0.3)
	k.r = _num(d, "r", 0.0)
	k.w = _num(d, "w", 8.0)
	k.half = _num(d, "half", 0.0)
	k.follow = d.get("follow", false) == true
	k.sweep = d.get("sweep", false) == true
	k.grow = _num(d, "grow", 0.3)
	k.shrink = d.get("shrink", false) == true
	k.fill = _num(d, "fill", 0.0)
	k.alpha = _num(d, "alpha", 1.0)
	k.life_from_r = d.get("life_from_r", false) == true
	return k


## A new fight: everything shown so far goes.
func begin_fight(f: Fight) -> void:
	_f = f
	n_fx = 0
	n_bursts = 0
	n_text = 0
	n_parts = 0
	shake = 0.0
	kick = 0.0
	shake_x = 0.0
	shake_y = 0.0
	_shake_seen = 0.0
	made_numbers = 0
	made_texts = 0
	made_fx = 0
	unknown_looks.clear()
	for i: int in _fx_hero.size():
		_fx_hero[i] = null
		_fx_foe[i] = null
	_font = ThemeDB.fallback_font
	queue_redraw()


# A picture-only random number in [0, 1) (xorshift; never the fight's stream).
func _rand() -> float:
	_seed ^= (_seed << 13) & 0xFFFFFFFF
	_seed ^= _seed >> 17
	_seed ^= (_seed << 5) & 0xFFFFFFFF
	_seed &= 0xFFFFFFFF
	return float(_seed & 0xFFFFFF) / 16777216.0


## A step's events (FightDriver.frame_events): what they show.
func take(f: Fight, evs: Array[Dictionary]) -> void:
	_f = f
	if not on:
		return
	var sparks: int = 0
	var debris: int = 0
	var count: int = evs.size()
	for i: int in count:
		var ev: Dictionary = evs[i]
		var type: String = ev["type"]
		match type:
			"hit":
				var e: Foe = ev["foe"]
				if e == null:
					continue
				if not ev.has("quiet"):
					_number(e, _fv(ev["amount"]), _crit_next(evs, i, e))
				if sparks < cap_sparks:
					sparks += 1
					_sparks(e, world.source_color(f, str(ev["source"])) if world != null else Color.WHITE)
			"kill":
				var e: Foe = ev["foe"]
				if e == null:
					continue
				if debris < cap_debris:
					debris += 1
					_debris(e)
				if e.elite and not e.boss:
					_burst_ev("elite_kill", e.x, e.y)
			"vfx":
				_vfx(ev)
			"ward":
				_burst_hero("ward", ev)
			"revive":
				_burst_hero("revive", ev)
				_shake_ev("revive")
			"chest":
				_burst_hero("chest", ev)
			"pickup":
				var src: String = str(ev["source"])
				var h: FightHero = ev["hero"]
				if h == null:
					continue
				match src:
					"jade", "stone":
						var d: Dictionary = _ev.get(src, {})
						_text(h.x, h.y, str(d.get("text", "+%d")) % int(_fv(ev["amount"])), _col(d), true)
					"bun":
						var d: Dictionary = _ev.get("bun", {})
						_text(h.x, h.y, str(d.get("text", "")), _col(d), true)
					"vortex", "talisman":
						_burst_hero(src, ev)
						_shake_ev(src)
			"union", "awaken":
				var h: FightHero = ev["hero"]
				if h != null and world != null:
					var d: Dictionary = _ev.get(type, {})
					_burst(h.x, h.y, _num(d, "burst", 220.0), world.source_color(f, str(ev["source"])))
			"ter_break":
				_ter_break(f, int(_fv(ev["amount"])), str(ev["source"]))
			"ter_shatter":
				_ter_shatter(f, int(_fv(ev["amount"])))
			"storm_catch":
				_shake_ev("storm_catch")
			"event_begin":
				if str(ev["source"]) == "ambush":
					_shake_ev("ambush")
			"fire":
				var e: Foe = ev["foe"]
				if e != null:
					var s: float = _num(_moves, str(ev["source"]), 0.0)
					if s > 0.0:
						add_shake(s)


# Whether the hit at i was critical: a "crit" for the same foe follows it within a few events (as SoundCues reads).
static func _crit_next(evs: Array[Dictionary], i: int, e: Foe) -> bool:
	var last: int = mini(evs.size(), i + 7)
	for j: int in range(i + 1, last):
		var t: String = evs[j]["type"]
		if t == "crit" and evs[j]["foe"] == e:
			return true
		if t == "hit":
			return false
	return false


static func _col(d: Dictionary) -> Color:
	return Color.html(str(d.get("color", "#ffffff")))


## runShake: the shake is the largest asked for, and decays with the fight's time.
func add_shake(n: float) -> void:
	shake = maxf(shake, n)


func _shake_ev(id: String) -> void:
	var d: Dictionary = _ev.get(id, {})
	if d.has("shake"):
		add_shake(_num(d, "shake", 0.0))


# runNumber: a number only for a crit or while the effect list is under its share (0.6 of the cap); either way
# through runFx, so only while the list is under the cap.
func _number(e: Foe, n: float, crit: bool) -> void:
	var total: int = n_text + n_bursts
	if not crit and total >= cap_numbers or total >= cap_effects:
		return
	var num: Dictionary = _sec("number")
	var j: float = _num(num, "jitter", 8.0)
	var i: int = n_text
	_tx_text[i] = str(int(n)) + ("!" if crit else "")
	_tx_x[i] = e.x + (_rand() - 0.5) * 2.0 * j
	_tx_y[i] = e.y
	_tx_age[i] = 0.0
	_tx_life[i] = _num(num, "life", 0.5)
	_tx_col[i] = _crit_col if crit else _num_col
	_tx_num[i] = 1
	_tx_crit[i] = 1 if crit else 0
	n_text += 1
	made_numbers += 1


## float: a floating text (important: allowed past the cap up to 1.5 times it).
func _text(x: float, y: float, text: String, col: Color, important: bool) -> void:
	var total: int = n_text + n_bursts
	if not (total < cap_effects or important and total < cap_important) or n_text >= cap_important:
		return
	var i: int = n_text
	_tx_text[i] = GameFont.shown(text)
	_tx_x[i] = x
	_tx_y[i] = y
	_tx_age[i] = 0.0
	_tx_life[i] = _num(_sec("text"), "life", 1.3)
	_tx_col[i] = col
	_tx_num[i] = 0
	_tx_crit[i] = 0
	n_text += 1
	made_texts += 1


## A floating text from outside the fight's events (the auto-selected boon's gain, hud.js hudTryAutoChoice).
func float_text(x: float, y: float, text: String, col: Color) -> void:
	_text(x, y, text, col, true)


func _burst_hero(id: String, ev: Dictionary) -> void:
	var h: FightHero = ev["hero"]
	if h != null:
		_burst_ev(id, h.x, h.y)


func _burst_ev(id: String, x: float, y: float) -> void:
	var d: Dictionary = _ev.get(id, {})
	if d.has("burst"):
		_burst(x, y, _num(d, "burst", 100.0), _col(d))


## burst: a ring that widens and fades (life from the table's burst entry).
func _burst(x: float, y: float, r: float, col: Color) -> void:
	if n_text + n_bursts >= cap_effects:
		return
	var i: int = _fx_slot()
	if i < 0:
		return
	_fx_look[i] = null
	_fx_x[i] = x
	_fx_y[i] = y
	_fx_r[i] = r
	_fx_age[i] = 0.0
	_fx_life[i] = _num(_sec("burst"), "life", 0.4)
	_fx_col[i] = col
	_fx_burst[i] = 1
	_fx_hero[i] = null
	_fx_foe[i] = null
	n_bursts += 1


func _fx_slot() -> int:
	if n_fx >= _fx_look.size():
		return -1
	n_fx += 1
	return n_fx - 1


func _vfx(ev: Dictionary) -> void:
	var id: String = ev["source"]
	var k: Variant = looks.get(id)
	if not (k is Look):
		if not unknown_looks.has(id):
			unknown_looks.append(id)
		return
	var look: Look = k
	if n_fx - n_bursts >= cap_art:
		return
	var i: int = _fx_slot()
	if i < 0:
		return
	made_fx += 1
	var r: float = _fv(ev["amount"])
	_fx_look[i] = look
	_fx_x[i] = _fv(ev["x"])
	_fx_y[i] = _fv(ev["y"])
	_fx_life[i] = look.life
	if look.life_from_r:
		_fx_life[i] = maxf(0.05, r)
		r = 0.0
	_fx_r[i] = r if r > 0.0 else look.r
	_fx_a[i] = _fv(ev["a"])
	_fx_half[i] = _fv(ev["half"]) if _fv(ev["half"]) > 0.0 else look.half
	_fx_x2[i] = _fv(ev["x2"])
	_fx_y2[i] = _fv(ev["y2"])
	if look.kind == Kind.SPIN:
		# A spin's start and way round are the picture's own (the JavaScript game rolls them with Math.random).
		_fx_a[i] = _rand() * TAU
		_fx_x2[i] = 1.0 if _rand() < 0.5 else -1.0
	_fx_age[i] = 0.0
	_fx_col[i] = look.col
	_fx_burst[i] = 0
	_fx_hero[i] = ev["hero"]
	_fx_foe[i] = ev["foe"]


func _ter_break(f: Fight, id: int, effect: String) -> void:
	if effect == "":
		return
	for b: Terrain.Breakable in f.terrain.breaks:
		if b.id == id:
			var d: Dictionary = _ev.get("ter_" + effect, {})
			if d.has("text"):
				_text(b.x, b.y - 40.0, str(d["text"]), _col(d), true)
			if d.has("burst"):
				_burst(b.x, b.y, _num(d, "burst", 100.0), _col(d))
			return


func _ter_shatter(f: Fight, id: int) -> void:
	var d: Dictionary = _ev.get("ter_shatter", {})
	add_shake(_num(d, "shake", 0.0))
	for s: Terrain.Solid in f.terrain.solids:
		if s.id == id:
			var r: float = s.r if s.shape != 1 else maxf(s.hw, s.hh)
			_burst(s.x, s.y, r + _num(d, "burst_add", 40.0), _col(d))
			return


# r3fx.js hit sparks: a few bright chips thrown up from the struck foe.
func _sparks(e: Foe, col: Color) -> void:
	var d: Dictionary = _sec("spark")
	var n: int = int(_num(d, "n", 4.0))
	var sp: float = _num(d, "speed", 160.0)
	for j: int in n:
		var a: float = _rand() * TAU
		var v: float = sp * (0.5 + _rand())
		_part(e.x, e.r * 1.4, e.y, cos(a) * v, 80.0 + _rand() * 140.0, sin(a) * v, _num(d, "life", 0.25), _num(d, "size", 3.0),
			col.lerp(Color.WHITE, 0.5))


# r3fx.js kill splash: ink thrown out and falling.
func _debris(e: Foe) -> void:
	var d: Dictionary = _sec("debris")
	var n: int = int(_num(d, "n", 8.0))
	var sp: float = _num(d, "speed", 220.0)
	# The foe's own colour, a little lighter, so the splash reads on every ground (the table's colour without a world).
	var ink: Color = _col(d) if world == null else world.foe_color(e).lerp(Color.WHITE, _num(d, "lighten", 0.15))
	for j: int in n:
		var a: float = _rand() * TAU
		var v: float = sp * (0.4 + _rand() * 0.8)
		_part(e.x, e.r, e.y, cos(a) * v, 120.0 + _rand() * 200.0, sin(a) * v, _num(d, "life", 0.6) * (0.7 + _rand() * 0.6),
			_num(d, "size", 4.0) * (0.6 + _rand() * 0.8), ink)


func _part(x: float, y: float, z: float, vx: float, vy: float, vz: float, life: float, size: float, col: Color) -> void:
	if n_parts >= cap_particles:
		return
	var o: int = n_parts * PF
	_p[o] = x
	_p[o + 1] = y
	_p[o + 2] = z
	_p[o + 3] = vx
	_p[o + 4] = vy
	_p[o + 5] = vz
	_p[o + 6] = 0.0
	_p[o + 7] = life
	_p[o + 8] = size
	_p_col[n_parts] = col
	n_parts += 1


## Ages everything by dt (the fight's pace: nothing moves while it is paused) and works out the shake.
func step(real_dt: float) -> void:
	_clock += real_dt
	var dt: float = real_dt if running else 0.0
	if dt > 0.0:
		_age_fx(dt)
		_age_text(dt)
		_age_parts(dt)
		shake = maxf(0.0, shake - dt)
	var sd: Dictionary = _sec("shake")
	var amp: float = _num(sd, "amp", 14.0)
	shake_x = sin(_clock * _num(sd, "fx", 83.0)) * shake * amp
	shake_y = cos(_clock * _num(sd, "fy", 71.0)) * shake * amp
	# r3cine.js: a rising edge of the shake punches the field of view for a moment (off with the camera moments).
	if shake > _shake_seen + _num(sd, "kick_edge", 0.08) and cine:
		kick = maxf(kick, minf(_num(sd, "kick_most", 3.6), shake * _num(sd, "kick", 7.0)))
	_shake_seen = shake
	kick *= exp(-real_dt * 8.0)
	if kick < 0.01 or not cine:
		kick = 0.0
	queue_redraw()


func _age_fx(dt: float) -> void:
	var i: int = 0
	while i < n_fx:
		_fx_age[i] += dt
		var gone: bool = _fx_age[i] >= _fx_life[i]
		var k: Look = _fx_look[i]
		if not gone and k != null and k.kind == Kind.MARK:
			var e: Foe = _fx_foe[i]
			gone = e == null or e.dead or not (e.hp > 0.0)
		if gone:
			if _fx_burst[i] == 1:
				n_bursts -= 1
			_fx_move(n_fx - 1, i)
			n_fx -= 1
		else:
			i += 1


func _fx_move(from: int, to: int) -> void:
	if from != to:
		_fx_look[to] = _fx_look[from]
		_fx_x[to] = _fx_x[from]
		_fx_y[to] = _fx_y[from]
		_fx_r[to] = _fx_r[from]
		_fx_a[to] = _fx_a[from]
		_fx_half[to] = _fx_half[from]
		_fx_x2[to] = _fx_x2[from]
		_fx_y2[to] = _fx_y2[from]
		_fx_age[to] = _fx_age[from]
		_fx_life[to] = _fx_life[from]
		_fx_col[to] = _fx_col[from]
		_fx_burst[to] = _fx_burst[from]
		_fx_hero[to] = _fx_hero[from]
		_fx_foe[to] = _fx_foe[from]
	_fx_hero[from] = null
	_fx_foe[from] = null


func _age_text(dt: float) -> void:
	var i: int = 0
	while i < n_text:
		_tx_age[i] += dt
		if _tx_age[i] < _tx_life[i]:
			i += 1
			continue
		var last: int = n_text - 1
		if last != i:
			_tx_text[i] = _tx_text[last]
			_tx_x[i] = _tx_x[last]
			_tx_y[i] = _tx_y[last]
			_tx_age[i] = _tx_age[last]
			_tx_life[i] = _tx_life[last]
			_tx_col[i] = _tx_col[last]
			_tx_num[i] = _tx_num[last]
			_tx_crit[i] = _tx_crit[last]
		n_text -= 1


func _age_parts(dt: float) -> void:
	var i: int = 0
	var g_spark: float = _num(_sec("spark"), "gravity", 600.0)
	while i < n_parts:
		var o: int = i * PF
		_p[o + 6] += dt
		if _p[o + 6] >= _p[o + 7] or _p[o + 1] < -2.0:
			var last: int = (n_parts - 1) * PF
			if last != o:
				for j: int in PF:
					_p[o + j] = _p[last + j]
				_p_col[i] = _p_col[n_parts - 1]
			n_parts -= 1
			continue
		_p[o] += _p[o + 3] * dt
		_p[o + 1] += _p[o + 4] * dt
		_p[o + 2] += _p[o + 5] * dt
		_p[o + 4] -= g_spark * dt
		i += 1


## The 3D pieces of this frame, through the world's batches (called between their begin and end).
func draw3d(w: WorldView) -> void:
	if not on:
		return
	for i: int in n_fx:
		var u: float = clampf(_fx_age[i] / maxf(_fx_life[i], 0.001), 0.0, 1.0)
		var k: Look = _fx_look[i]
		if k == null:
			_ring(w, _fx_x[i], _fx_y[i], _fx_r[i] * (0.15 + 0.85 * _ease(u)), _fx_col[i], 1.0 - u, 0.0)
			continue
		var x: float = _fx_x[i]
		var y: float = _fx_y[i]
		var h: FightHero = _fx_hero[i]
		if k.follow and h != null:
			x = h.x
			y = h.y
		var col: Color = _fx_col[i]
		var fade: float = (1.0 - u) * k.alpha
		var r: float = _fx_r[i]
		match k.kind:
			Kind.RING:
				var rr: float = r * (1.0 - (1.0 - k.grow) * u) if k.shrink else r * (k.grow + (1.0 - k.grow) * _ease(u))
				_ring(w, x, y, rr, col, fade, k.fill * fade)
			Kind.ARC:
				_arc(w, x, y, r, _fx_a[i], _fx_half[i], col, fade, u if k.sweep else 1.0, true)
			Kind.EDGE:
				_arc(w, x, y, r, _fx_a[i], _fx_half[i], col, fade, 1.0, false)
			Kind.SPIN:
				var a: float = _fx_a[i] + _fx_x2[i] * u * TAU * 1.5
				for j: int in 2:
					var b: float = a + j * PI / 2.0
					w.bar.add(x, 14.0, y, r * 2.0, 2.0, k.w, -b, Color(col, fade))
				w.ring.add(x, 3.0, y, r, 2.0, r, 0.0, Color(col, fade * 0.6))
			Kind.LINE:
				var a: float = _fx_a[i]
				var len: float = r * (0.4 + 0.6 * _ease(minf(1.0, u * 3.0)))
				w.bar.add(x + cos(a) * len / 2.0, 6.0, y + sin(a) * len / 2.0, len, 2.0, k.w * (1.0 - 0.5 * u), -a, Color(col, fade))
			Kind.LINK:
				var x2: float = _fx_x2[i]
				var y2: float = _fx_y2[i]
				var dx: float = x2 - x
				var dy: float = y2 - y
				var len: float = sqrt(dx * dx + dy * dy)
				if len > 0.5:
					var a: float = atan2(dy, dx)
					w.bar.add((x + x2) / 2.0, 20.0, (y + y2) / 2.0, len, 2.0, k.w, -a, Color(col, fade))
				w.ball.add(x2, 20.0, y2, k.w * 1.5, k.w * 1.5, k.w * 1.5, 0.0, Color(col, fade))
			Kind.BOLT:
				var bw: float = k.w * (1.0 - 0.6 * u)
				w.cyl.add(x, 260.0, y, bw, 520.0, bw, 0.0, Color(col, fade))
				var gr: float = r if r > 0.0 else k.w * 2.0
				_ring(w, x, y, gr * (0.3 + 0.7 * _ease(u)), col, fade, 0.25 * fade)
			Kind.MARK:
				var e: Foe = _fx_foe[i]
				if e != null:
					var mr: float = e.r + 8.0
					w.ring.add(e.x, 3.0, e.y, mr, 2.0, mr, 0.0, Color(col, 0.85 * minf(1.0, (1.0 - u) * 4.0)))
					w.ball.add(e.x, e.r * 2.6 + 12.0, e.y, 5.0, 5.0, 5.0, 0.0, col)
	for i: int in n_parts:
		var o: int = i * PF
		var s: float = _p[o + 8] * (1.0 - 0.6 * _p[o + 6] / maxf(_p[o + 7], 0.001))
		w.ball.add(_p[o], _p[o + 1], _p[o + 2], s, s, s, 0.0, _p_col[i])


static func _ease(u: float) -> float:
	return 1.0 - (1.0 - u) * (1.0 - u)


func _ring(w: WorldView, x: float, y: float, r: float, col: Color, a: float, fill: float) -> void:
	if r <= 0.5:
		return
	w.ring.add(x, 3.0, y, r, 3.0, r, 0.0, Color(col, a))
	if fill > 0.0:
		w.disc.add(x, 1.3, y, r, 1.0, r, 0.0, Color(col, fill))


# A fan of blades (spokes, sweeping open over the first third of its life) or only its edge.
func _arc(w: WorldView, x: float, y: float, r: float, a: float, half: float, col: Color, fade: float, u: float,
		spokes: bool) -> void:
	if r <= 0.5:
		return
	var open: float = minf(1.0, u * 3.0) if u < 1.0 else 1.0
	var n: int = clampi(int(half * 2.0 / 0.2) + 1, 2, 31)
	var from: float = a - half
	var to: float = a - half + 2.0 * half * open
	var step: float = 2.0 * half / (n - 1)
	var c: Color = Color(col, fade)
	for j: int in n:
		var b: float = from + j * step
		if b > to + 0.0001:
			break
		if spokes:
			var l: float = r * 0.6
			w.bar.add(x + cos(b) * r * 0.7, 8.0, y + sin(b) * r * 0.7, l, 2.0, maxf(3.0, r * 0.05), -b,
				Color(col, fade * 0.55))
		var seg: float = maxf(4.0, r * step * 1.1)
		w.bar.add(x + cos(b) * r, 9.0, y + sin(b) * r, maxf(3.0, r * 0.06), 2.0, seg, -b, c)


## Draws (or stops drawing) every number and text character at its sizes, with its outline, and a bar, for the
## warm-up behind the lobby (WorldView.prewarm).
func warm(yes: bool) -> void:
	_warm = ""
	if yes:
		_warm = "0123456789!+"
		var evs: Dictionary = _sec("events")
		for k: String in evs:
			var d: Dictionary = evs[k]
			if d.has("text"):
				_warm += " " + str(d["text"]).replace("%d", "")
	queue_redraw()


func _draw() -> void:
	if not _warm.is_empty():
		_draw_warm()
		return
	var f: Fight = _f
	if f == null or world == null or _font == null or not world.visible or not on:
		return
	var cam: Camera3D = world.camera
	if not cam.is_inside_tree():
		return
	_draw_bars(f, cam)
	var num: Dictionary = _sec("number")
	var tx: Dictionary = _sec("text")
	var n_size: int = int(_num(num, "size", 20.0))
	var c_size: int = int(_num(num, "crit_size", 26.0))
	var t_size: int = int(_num(tx, "size", 17.0))
	var n_h: float = _num(num, "height", 52.0)
	var t_h: float = _num(tx, "height", 36.0)
	var from: float = _num(num, "rise_from", -16.0)
	var rise_n: float = _num(num, "rise", 30.0)
	var rise_t: float = _num(tx, "rise", 52.0)
	var fade_t: float = _num(tx, "fade", 0.4)
	var fade_n: float = _num(num, "fade", 0.15)
	var ow: int = int(ceilf(_num(num, "outline_w", 3.5)))
	for i: int in n_text:
		var is_num: bool = _tx_num[i] == 1
		var p3: Vector3 = Vector3(_tx_x[i], n_h if is_num else t_h, _tx_y[i])
		if cam.is_position_behind(p3):
			continue
		var at: Vector2 = cam.unproject_position(p3)
		var k: float = 1.0 - _tx_age[i] / maxf(_tx_life[i], 0.001)
		var left: float = _tx_life[i] - _tx_age[i]
		var size: int = n_size
		if is_num:
			size = c_size if _tx_crit[i] == 1 else n_size
			at.y += from + k * rise_n
		else:
			size = t_size
			at.y -= (1.0 - k) * rise_t
		var col: Color = _tx_col[i]
		var a: float = minf(1.0, left / (fade_n if is_num else fade_t))
		col.a = a
		var oc: Color = _outline
		oc.a *= a
		var pos: Vector2 = Vector2(at.x - 100.0, at.y)
		draw_string_outline(_font, pos, _tx_text[i], HORIZONTAL_ALIGNMENT_CENTER, 200.0, size, ow, oc)
		draw_string(_font, pos, _tx_text[i], HORIZONTAL_ALIGNMENT_CENTER, 200.0, size, col)


func _draw_warm() -> void:
	var font: Font = ThemeDB.fallback_font
	var num: Dictionary = _sec("number")
	var ow: int = int(ceilf(_num(num, "outline_w", 3.5)))
	var oc: Color = Color.html(str(num.get("outline", "#061416e6")))
	var y: float = 40.0
	for size: float in [_num(num, "size", 20.0), _num(num, "crit_size", 26.0), _num(_sec("text"), "size", 17.0)]:
		draw_string_outline(font, Vector2(10.0, y), _warm, HORIZONTAL_ALIGNMENT_LEFT, -1.0, int(size), ow, oc)
		draw_string(font, Vector2(10.0, y), _warm, HORIZONTAL_ALIGNMENT_LEFT, -1.0, int(size), Color.WHITE)
		y += 40.0
	_bar(Vector2(60.0, y), 64.0, 0.5, Color.WHITE)


# game.js's overlay: a bar over every hurt or elite foe that is not a master, and the hero's.
func _draw_bars(f: Fight, cam: Camera3D) -> void:
	for e: Foe in f.foes:
		if e.dead or e.gone or e.boss:
			continue
		if not (e.hp < e.max_hp or e.elite):
			continue
		var p3: Vector3 = Vector3(e.x, e.r * 2.4 + 18.0, e.y)
		if cam.is_position_behind(p3):
			continue
		var at: Vector2 = cam.unproject_position(p3)
		var bw: float = 70.0 if e.elite else 40.0
		var col: Color = Color(1.0, 0.48, 0.42) if e.kind.name == "rival" else (Color(1.0, 0.78, 0.35) if e.elite else
			Color(1.0, 0.54, 0.39))
		_bar(at, bw, clampf(e.hp / maxf(e.max_hp, 0.001), 0.0, 1.0), col)
	var h: FightHero = f.heroes[0]
	if h.alive():
		var p3: Vector3 = Vector3(h.x, 86.0, h.y)
		if not cam.is_position_behind(p3):
			_bar(cam.unproject_position(p3), 64.0, clampf(h.hp / maxf(h.stats.get_stat("max"), 0.001), 0.0, 1.0),
				Color(0.5, 0.94, 0.82))


func _bar(at: Vector2, bw: float, k: float, col: Color) -> void:
	draw_rect(Rect2(at.x - bw / 2.0 - 1.0, at.y - 1.0, bw + 2.0, 6.0), _bar_bg)
	draw_rect(Rect2(at.x - bw / 2.0, at.y, bw * k, 4.0), col)
