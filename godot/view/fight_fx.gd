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
	## The browser game's drawing of it (ArtLooks; NONE: the generic kind above), its tint and whether it stuns.
	var draw: int = ArtLooks.NONE
	var tint: Color = Color.WHITE
	var tinted: bool = false
	var stun: bool = false
	## Which form of its drawing it is, and the weapon whose awakening changes it (ArtLooksHero).
	var variant: String = ""
	var weapon: String = ""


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
## Under a large crowd the sparks and kill ink are thinned, as the browser game's low-effects setting does
## (r3fx.js r3xLite): from lite_foes foes alive, lite_sparks sparks a hit, lite_ink drops and lite_wisps wisps a kill,
## until fewer than lite_off are left (the gap keeps it from flipping each frame at the mark). The storm shells read
## lite as well (TeleDraw: fewer trail steps and smoke puffs).
var lite_foes: int = 120
var lite_off: int = 100
var lite_sparks: int = 2
var lite_ink: int = 6
var lite_wisps: int = 3
var lite: bool = false
var cap_particles: int = 520
## When false (the fight paused or choosing) nothing ages and no shake decays.
var running: bool = true
## When true nothing ages either (the look check's pictures of the effects hold them still).
var hold: bool = false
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
## The picture's own spin and roll of each art look (never the fight's randomness).
var _fx_spin: PackedFloat32Array = PackedFloat32Array()
var _fx_roll: PackedFloat32Array = PackedFloat32Array()
var _fx_age: PackedFloat32Array = PackedFloat32Array()
var _fx_life: PackedFloat32Array = PackedFloat32Array()
var _fx_col: PackedColorArray = PackedColorArray()
var _fx_burst: PackedByteArray = PackedByteArray()
var _fx_hero: Array[FightHero] = []
var _fx_foe: Array[Foe] = []
var _fx_more: Array[Dictionary] = []
const _NOTHING: Dictionary = {}
## A dome shows at most POPS small puffs a second where it dissolves arrows (artsx2.js ax2Dissolve).
const POPS: float = 8.0
var _pops: float = POPS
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
## _draw: where and in which colour each text goes, and the texts of each size (numbers, crits, words).
var _text_at: PackedVector2Array = PackedVector2Array()
var _text_col: PackedColorArray = PackedColorArray()
var _groups: Array[Array] = [[], [], []]

## Sparks and debris (n_parts in use): r3fx.js's particles, each x, y, z, its speed, age, life, size, gravity and
## type (P_HALO a glow that shrinks and fades, P_INK an ink ball that may stain the ground where it lands, P_WISP a
## rising glow, P_SMOKE a puff that widens).
var n_parts: int = 0
var _p: PackedFloat32Array = PackedFloat32Array()
var _p_col: PackedColorArray = PackedColorArray()
const PF: int = 11
## Until when each struck foe counts as just struck (foe → fight time): r3fx.js r3xWatch throws no new flash while the
## foe's last hit still shows (its e.hit), so a fast weapon does not pile flashes into a white blot.
var _lit: Dictionary[Foe, float] = {}
var _flash_again: float = 0.11
enum { P_HALO, P_INK, P_WISP, P_SMOKE }

## Ink stains on the ground (r3fx.js decals): a ring of cap_decals slots, each x, z, size, how far it has spread
## (0 to 1), life left (0 or less: empty) and its turn. A new stain takes the slot after the last one made, so at
## the cap it takes the oldest's; n_decals is how many slots hold a stain.
var n_decals: int = 0
var cap_decals: int = 96
var _dc: PackedFloat32Array = PackedFloat32Array()
var _dc_next: int = 0
const DF: int = 6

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
var _pale: Color = Color.html("#fffacc")
var _art_looks: ArtLooks = null
var _art_fx: ArtLooks.Fx = ArtLooks.Fx.new()
## The characters drawn once at every size during the warm-up behind the lobby (warm); empty: none.
var _warm: String = ""
var _ev: Dictionary = {}
var _moves: Dictionary = {}
# Cached parameters from data/view/effects.json (avoid per-hit/per-frame dictionary & Color.html lookups).
var _sp_h_min: float = 10.0
var _sp_h_k: float = 1.1
var _sp_fl_life: float = 0.12
var _sp_fl_k: float = 2.2
var _sp_fl_add: float = 18.0
var _sp_fl_col: Color = Color.WHITE
var _sp_col: Color = Color.WHITE
var _sp_g: float = 520.0
var _sp_sp: float = 110.0
var _sp_sp_r: float = 170.0
var _sp_up: float = 60.0
var _sp_up_r: float = 130.0
var _sp_life: float = 0.28
var _sp_life_r: float = 0.16
var _sp_sz: float = 5.0
var _sp_sz_r: float = 3.0
var _sp_n: int = 4

var _db_ink: Color = Color.WHITE
var _db_g: float = 900.0
var _db_sp: float = 70.0
var _db_sp_r: float = 190.0
var _db_boss_sp_k: float = 1.5
var _db_up: float = 90.0
var _db_up_r: float = 240.0
var _db_life: float = 0.28
var _db_life_r: float = 0.16
var _db_sz: float = 3.0
var _db_sz_r: float = 4.5
var _db_sz_rb: float = 7.0
var _db_h_k: float = 0.9
var _db_n: float = 11.0
var _db_boss_k: float = 2.0
var _db_wisp_col: Color = Color.WHITE
var _db_wisp_g: float = -40.0
var _db_wisps: int = 6
var _db_sm_life: float = 0.4
var _db_sm_k: float = 2.0
var _db_sm_col: Color = Color.WHITE
var _db_fl_life: float = 0.14
var _db_fl_k: float = 3.4
var _db_fl_col: Color = Color.WHITE

var _st_k: float = 1.15
var _st_boss_k: float = 2.4
var _st_life: float = 1.0
var _st_drip: float = 0.2
var _st_drip_k: float = 1.8
var _st_drip_life: float = 0.9
var _st_spread: float = 9.0
var _st_col: Color = Color.WHITE
var _st_alpha: float = 0.45
var _st_fade: float = 0.5

var _sh_amp: float = 14.0
var _sh_fx: float = 83.0
var _sh_fy: float = 71.0
var _sh_kick_edge: float = 0.08
var _sh_kick_most: float = 3.6
var _sh_kick: float = 7.0

var _num_jitter: float = 8.0
var _num_life: float = 0.5
var _num_size: int = 20
var _crit_size: int = 26
var _num_h: float = 52.0
var _num_from: float = -16.0
var _num_rise: float = 30.0
var _num_fade: float = 0.15
var _num_ow: int = 4
var _tx_life_def: float = 1.3
var _tx_size: int = 17
var _tx_h: float = 36.0
var _tx_rise: float = 52.0
var _tx_fade: float = 0.4
var _burst_life: float = 0.4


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
	_flash_again = _num(_sec("spark"), "again", 0.11)
	cap_debris = int(_num(caps, "debris_per_frame", 12.0))
	var lt: Dictionary = _sec("lite")
	lite_foes = int(_num(lt, "foes", 120.0))
	lite_off = int(_num(lt, "off_below", 100.0))
	lite_sparks = int(_num(lt, "sparks", 2.0))
	lite_ink = int(_num(lt, "ink", 6.0))
	lite_wisps = int(_num(lt, "wisps", 3.0))
	cap_particles = int(_num(caps, "particles", 520.0))
	cap_decals = int(_num(caps, "decals", 96.0))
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
	_num_jitter = _num(num, "jitter", 8.0)
	_num_life = _num(num, "life", 0.5)
	_num_size = int(_num(num, "size", 20.0))
	_crit_size = int(_num(num, "crit_size", 26.0))
	_num_h = _num(num, "height", 52.0)
	_num_from = _num(num, "rise_from", -16.0)
	_num_rise = _num(num, "rise", 30.0)
	_num_fade = _num(num, "fade", 0.15)
	_num_ow = int(ceilf(_num(num, "outline_w", 3.5)))
	var txd: Dictionary = _sec("text")
	_tx_life_def = _num(txd, "life", 1.3)
	_tx_size = int(_num(txd, "size", 17.0))
	_tx_h = _num(txd, "height", 36.0)
	_tx_rise = _num(txd, "rise", 52.0)
	_tx_fade = _num(txd, "fade", 0.4)
	_burst_life = _num(_sec("burst"), "life", 0.4)
	var sp: Dictionary = _sec("spark")
	_sp_h_min = _num(sp, "height_min", 10.0)
	_sp_h_k = _num(sp, "height_k", 1.1)
	_sp_fl_life = _num(sp, "flash_life", 0.12)
	_sp_fl_k = _num(sp, "flash_k", 2.2)
	_sp_fl_add = _num(sp, "flash_add", 18.0)
	_sp_fl_col = Color.html(str(sp.get("flash_color", "#fff4cf")))
	_sp_col = _col(sp)
	_sp_g = _num(sp, "gravity", 520.0)
	_sp_sp = _num(sp, "speed", 110.0)
	_sp_sp_r = _num(sp, "speed_rand", 170.0)
	_sp_up = _num(sp, "up", 60.0)
	_sp_up_r = _num(sp, "up_rand", 130.0)
	_sp_life = _num(sp, "life", 0.28)
	_sp_life_r = _num(sp, "life_rand", 0.16)
	_sp_sz = _num(sp, "size", 5.0)
	_sp_sz_r = _num(sp, "size_rand", 3.0)
	_sp_n = int(_num(sp, "n", 4.0))
	var db: Dictionary = _sec("debris")
	_db_ink = _col(db)
	_db_g = _num(db, "gravity", 900.0)
	_db_sp = _num(db, "speed", 70.0)
	_db_sp_r = _num(db, "speed_rand", 190.0)
	_db_boss_sp_k = _num(db, "boss_speed_k", 1.5)
	_db_up = _num(db, "up", 90.0)
	_db_up_r = _num(db, "up_rand", 240.0)
	_db_life = _num(db, "life", 0.28)
	_db_life_r = _num(db, "life_rand", 0.16)
	_db_sz = _num(db, "size", 3.0)
	_db_sz_r = _num(db, "size_rand", 4.5)
	_db_sz_rb = _num(db, "size_rand_boss", 7.0)
	_db_h_k = _num(db, "height_k", 0.9)
	_db_n = _num(db, "n", 11.0)
	_db_boss_k = _num(db, "boss_k", 2.0)
	_db_wisp_col = Color.html(str(db.get("wisp_color", "#7fffd0")))
	_db_wisp_g = _num(db, "wisp_gravity", -40.0)
	_db_wisps = int(_num(db, "wisps", 6.0))
	_db_sm_life = _num(db, "smoke_life", 0.4)
	_db_sm_k = _num(db, "smoke_k", 2.0)
	_db_sm_col = Color.html(str(db.get("smoke_color", "#cfd9d2")))
	_db_fl_life = _num(db, "flash_life", 0.14)
	_db_fl_k = _num(db, "flash_k", 3.4)
	_db_fl_col = Color.html(str(db.get("flash_color", "#e8fff4")))
	var st: Dictionary = _sec("stain")
	_st_k = _num(st, "k", 1.15)
	_st_boss_k = _num(st, "boss_k", 2.4)
	_st_life = _num(st, "life", 1.0)
	_st_drip = _num(st, "drip_chance", 0.2)
	_st_drip_k = _num(st, "drip_k", 1.8)
	_st_drip_life = _num(st, "drip_life", 0.9)
	_st_spread = _num(st, "spread", 9.0)
	_st_col = _col(st)
	_st_alpha = _num(st, "alpha", 0.45)
	_st_fade = _num(st, "fade", 0.5)
	var sd: Dictionary = _sec("shake")
	_sh_amp = _num(sd, "amp", 14.0)
	_sh_fx = _num(sd, "fx", 83.0)
	_sh_fy = _num(sd, "fy", 71.0)
	_sh_kick_edge = _num(sd, "kick_edge", 0.08)
	_sh_kick_most = _num(sd, "kick_most", 3.6)
	_sh_kick = _num(sd, "kick", 7.0)
	# The pools: the shape pool holds the art looks (up to their own cap) and the bursts (which count in the
	# effects list with the numbers and texts); the text pool holds up to the important cap.
	var shapes: int = cap_art + cap_effects
	_fx_look.resize(shapes)
	_fx_hero.resize(shapes)
	_fx_foe.resize(shapes)
	_fx_more.resize(shapes)
	# (Packed arrays are values: each is resized by name.)
	_fx_x.resize(shapes)
	_fx_y.resize(shapes)
	_fx_r.resize(shapes)
	_fx_a.resize(shapes)
	_fx_half.resize(shapes)
	_fx_x2.resize(shapes)
	_fx_y2.resize(shapes)
	_fx_spin.resize(shapes)
	_fx_roll.resize(shapes)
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
	_text_at.resize(cap_important)
	_text_col.resize(cap_important)
	_p.resize(cap_particles * PF)
	_p_col.resize(cap_particles)
	_dc.resize(cap_decals * DF)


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
	k.draw = ArtLooks.id_of(str(d.get("draw", "")))
	k.tinted = d.has("tint")
	k.tint = Color.html(str(d.get("tint", "#ffffff")))
	k.stun = d.get("stun", false) == true
	k.variant = str(d.get("variant", ""))
	k.weapon = str(d.get("weapon", ""))
	return k


## A new fight: everything shown so far goes.
func begin_fight(f: Fight) -> void:
	_f = f
	n_fx = 0
	n_bursts = 0
	n_text = 0
	n_parts = 0
	_lit.clear()
	n_decals = 0
	_dc_next = 0
	hold = false
	lite = false
	_dc.fill(0.0)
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
	if _lit.size() > 1000:
		_lit.clear()
	var alive: int = f.alive_count()
	if alive >= lite_foes:
		lite = true
	elif alive < lite_off:
		lite = false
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
				var now: float = f.steps * f.dt
				var lit: float = _lit.get(e, -1.0)
				_lit[e] = now + _flash_again
				if lit <= now and sparks < cap_sparks:
					sparks += 1
					_sparks(e)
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
	var i: int = n_text
	_tx_text[i] = str(int(n)) + ("!" if crit else "")
	_tx_x[i] = e.x + (_rand() - 0.5) * 2.0 * _num_jitter
	_tx_y[i] = e.y
	_tx_age[i] = 0.0
	_tx_life[i] = _num_life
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
	_tx_life[i] = _tx_life_def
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
	_fx_life[i] = _burst_life
	_fx_col[i] = col
	_fx_burst[i] = 1
	_fx_hero[i] = null
	_fx_foe[i] = null
	_fx_more[i] = _NOTHING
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
	if look.draw == ArtLooksHero.HUSH_POP:
		if _pops < 1.0:
			return
		_pops -= 1.0
	var more: Dictionary = ev.get("more", _NOTHING)
	var i: int = _fx_slot()
	if i < 0:
		return
	made_fx += 1
	var r: float = _fv(ev["amount"])
	_fx_look[i] = look
	_fx_x[i] = _fv(ev["x"])
	_fx_y[i] = _fv(ev["y"])
	_fx_life[i] = maxf(0.05, _num(more, "life", look.life))
	if look.life_from_r:
		_fx_life[i] = maxf(0.05, r)
		r = 0.0
	_fx_r[i] = r if r > 0.0 else look.r
	_fx_a[i] = _fv(ev["a"])
	_fx_half[i] = _fv(ev["half"]) if _fv(ev["half"]) > 0.0 else look.half
	_fx_x2[i] = _fv(ev["x2"])
	_fx_y2[i] = _fv(ev["y2"])
	# The browser game rolls these with Math.random: a sweep's start, a quake's cracks, a bolt's jags.
	_fx_spin[i] = _rand() * TAU if ArtLooks.SPIN_ROLLED.has(look.draw) else _fx_x2[i]
	_fx_roll[i] = _rand() * 99.0
	if look.kind == Kind.SPIN:
		# A spin's start and way round are the picture's own (the JavaScript game rolls them with Math.random).
		_fx_a[i] = _rand() * TAU
		_fx_x2[i] = 1.0 if _rand() < 0.5 else -1.0
	_fx_age[i] = 0.0
	_fx_col[i] = look.col
	_fx_burst[i] = 0
	_fx_hero[i] = ev["hero"]
	_fx_foe[i] = ev["foe"]
	_fx_more[i] = more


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


# r3fx.js r3xHitFx: a short flash on the struck foe and a few sparks thrown up from it that fall back.
func _sparks(e: Foe) -> void:
	var hy: float = maxf(_sp_h_min, e.r * _sp_h_k)
	_part(P_HALO, e.x, hy, e.y, 0.0, 0.0, 0.0, _sp_fl_life,
			e.r * _sp_fl_k + _sp_fl_add, _sp_fl_col, 0.0)
	var col: Color = _sp_col
	var g: float = _sp_g
	var sp: float = _sp_sp
	var sp_r: float = _sp_sp_r
	var up: float = _sp_up
	var up_r: float = _sp_up_r
	var life: float = _sp_life
	var life_r: float = _sp_life_r
	var size: float = _sp_sz
	var size_r: float = _sp_sz_r
	for j: int in (lite_sparks if lite else _sp_n):
		var a: float = _rand() * TAU
		var v: float = sp + _rand() * sp_r
		_part(P_HALO, e.x, hy, e.y, cos(a) * v, up + _rand() * up_r, sin(a) * v, life + _rand() * life_r,
				size + _rand() * size_r, col, g)


# r3fx.js r3xKillFx: ink thrown out that falls and stains the ground, jade wisps rising, a puff of smoke, a flash
# and an ink stain where the foe stood (twice the ink and a wider stain for a master).
func _debris(e: Foe) -> void:
	var big: bool = e.boss
	var rr: float = e.r
	var ink: Color = _db_ink
	var g: float = _db_g
	var sp: float = _db_sp
	var sp_r: float = _db_sp_r * (_db_boss_sp_k if big else 1.0)
	var up: float = _db_up
	var up_r: float = _db_up_r
	var life: float = _db_life
	var life_r: float = _db_life_r
	var size: float = _db_sz
	var size_r: float = _db_sz_rb if big else _db_sz_r
	var hy: float = rr * _db_h_k
	var n: int = int((float(lite_ink) if lite else _db_n) * (_db_boss_k if big else 1.0))
	for j: int in n:
		var a: float = _rand() * TAU
		var v: float = sp + _rand() * sp_r
		_part(P_INK, e.x, hy, e.y, cos(a) * v, up + _rand() * up_r, sin(a) * v, life + _rand() * life_r,
				size + _rand() * size_r, ink, g)
	var wisp: Color = _db_wisp_col
	var wg: float = _db_wisp_g
	for j: int in (lite_wisps if lite else _db_wisps):
		var a: float = _rand() * TAU
		var v: float = 20.0 + _rand() * 60.0
		_part(P_WISP, e.x + cos(a) * rr * 0.4, rr * 0.5, e.y + sin(a) * rr * 0.4, cos(a) * v, 40.0 + _rand() * 60.0,
				sin(a) * v, 0.7 + _rand() * 0.5, 7.0 + _rand() * 4.0, wisp, wg)
	_part(P_SMOKE, e.x, rr, e.y, 0.0, 16.0, 0.0, _db_sm_life, rr * _db_sm_k, _db_sm_col, 0.0)
	_part(P_HALO, e.x, rr, e.y, 0.0, 0.0, 0.0, _db_fl_life, rr * _db_fl_k, _db_fl_col, 0.0)
	_decal(e.x, e.y, rr * (_st_boss_k if big else _st_k), _st_life)


func _part(typ: int, x: float, y: float, z: float, vx: float, vy: float, vz: float, life: float, size: float,
		col: Color, grav: float) -> void:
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
	_p[o + 9] = grav
	_p[o + 10] = float(typ)
	_p_col[n_parts] = col
	n_parts += 1


# r3xDecal: an ink stain s across that lasts life seconds; at the cap the oldest makes room.
func _decal(x: float, z: float, s: float, life: float) -> void:
	if cap_decals <= 0:
		return
	var o: int = _dc_next * DF
	_dc_next = (_dc_next + 1) % cap_decals
	if _dc[o + 4] <= 0.0:
		n_decals += 1
	_dc[o] = x
	_dc[o + 1] = z
	_dc[o + 2] = s
	_dc[o + 3] = 0.0
	_dc[o + 4] = life
	_dc[o + 5] = _rand() * TAU


## Ages everything by dt (the fight's pace: nothing moves while it is paused) and works out the shake.
func step(real_dt: float) -> void:
	_clock += real_dt
	var dt: float = real_dt if running and not hold else 0.0
	if dt > 0.0:
		_pops = minf(POPS, _pops + dt * POPS)
		_age_fx(dt)
		_age_text(dt)
		_age_parts(dt)
		_age_decals(dt)
		shake = maxf(0.0, shake - dt)
	shake_x = sin(_clock * _sh_fx) * shake * _sh_amp
	shake_y = cos(_clock * _sh_fy) * shake * _sh_amp
	# r3cine.js: a rising edge of the shake punches the field of view for a moment (off with the camera moments).
	if shake > _shake_seen + _sh_kick_edge and cine:
		kick = maxf(kick, minf(_sh_kick_most, shake * _sh_kick))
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
		_fx_spin[to] = _fx_spin[from]
		_fx_roll[to] = _fx_roll[from]
		_fx_age[to] = _fx_age[from]
		_fx_life[to] = _fx_life[from]
		_fx_col[to] = _fx_col[from]
		_fx_burst[to] = _fx_burst[from]
		_fx_hero[to] = _fx_hero[from]
		_fx_foe[to] = _fx_foe[from]
		_fx_more[to] = _fx_more[from]
	_fx_hero[from] = null
	_fx_foe[from] = null
	_fx_more[from] = _NOTHING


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


# r3xParticles: they fall by their own gravity; one that reaches the ground bounces, except ink, which goes (and
# now and then leaves a small stain).
func _age_parts(dt: float) -> void:
	var drip: float = _st_drip
	var drip_k: float = _st_drip_k
	var drip_life: float = _st_drip_life
	var i: int = 0
	while i < n_parts:
		var o: int = i * PF
		_p[o + 6] += dt
		if _p[o + 6] >= _p[o + 7]:
			var last: int = (n_parts - 1) * PF
			if last != o:
				for j: int in PF:
					_p[o + j] = _p[last + j]
				_p_col[i] = _p_col[n_parts - 1]
			n_parts -= 1
			continue
		_p[o + 4] -= _p[o + 9] * dt
		_p[o] += _p[o + 3] * dt
		_p[o + 1] += _p[o + 4] * dt
		_p[o + 2] += _p[o + 5] * dt
		if _p[o + 1] < 2.0 and _p[o + 4] < 0.0:
			if int(_p[o + 10]) == P_INK:
				if _rand() < drip:
					_decal(_p[o], _p[o + 2], _p[o + 8] * drip_k, drip_life)
				_p[o + 6] = _p[o + 7]
			else:
				_p[o + 1] = 2.0
				_p[o + 4] *= -0.3
				_p[o + 3] *= 0.6
				_p[o + 5] *= 0.6
		i += 1


func _age_decals(dt: float) -> void:
	if n_decals == 0:
		return
	var spread: float = _st_spread
	for i: int in cap_decals:
		var o: int = i * DF
		if _dc[o + 4] <= 0.0:
			continue
		_dc[o + 4] -= dt
		if _dc[o + 4] <= 0.0:
			_dc[o + 4] = 0.0
			n_decals -= 1
			continue
		_dc[o + 3] = minf(1.0, _dc[o + 3] + dt * spread)


## The 3D pieces of this frame, through the world's batches (called between their begin and end).
func draw3d(w: WorldView) -> void:
	if not on:
		return
	for i: int in n_fx:
		var u: float = clampf(_fx_age[i] / maxf(_fx_life[i], 0.001), 0.0, 1.0)
		var k: Look = _fx_look[i]
		if k == null:
			_burst_draw(w, _fx_x[i], _fx_y[i], _fx_r[i], _fx_col[i], u)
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
		if k.draw != ArtLooks.NONE and w.art != null:
			_art_fx.x = x
			_art_fx.y = y
			_art_fx.r = r
			_art_fx.a = _fx_a[i]
			_art_fx.half = _fx_half[i]
			_art_fx.spin = _fx_spin[i]
			_art_fx.roll = _fx_roll[i]
			_art_fx.x2 = _fx_x2[i]
			_art_fx.y2 = _fx_y2[i]
			_art_fx.tint = k.tint
			_art_fx.tinted = k.tinted
			_art_fx.stun = k.stun
			_art_fx.time = _clock
			_art_fx.stage = w.stage_no()
			_art_fx.variant = k.variant
			_art_fx.more = _fx_more[i]
			_art_fx.foe = _fx_foe[i]
			_art_fx.left = _fx_life[i] - _fx_age[i]
			_art_fx.max_life = _fx_life[i]
			_art_fx.awake = false
			if k.weapon != "" and _f != null:
				var arm: Armory = (h if h != null else _f.mine()).armory
				_art_fx.awake = arm != null and Wielded.awake(arm, k.weapon)
			if _art_looks == null or _art_looks.d != w.art:
				_art_looks = ArtLooks.new(w.art, w.arms)
			_art_looks.draw(k.draw, _art_fx, 1.0 - u, u)
			continue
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
	_draw_parts(w)


# r3xParticles' and r3xDecals' drawing: glows and smoke facing the camera, ink balls, and the stains on the ground
# (fading out over their last half second). Without the art batches (ArtDraw), every particle is a small ball.
func _draw_parts(w: WorldView) -> void:
	var art: ArtDraw = w.art
	for i: int in n_parts:
		var o: int = i * PF
		var f: float = 1.0 - _p[o + 6] / maxf(_p[o + 7], 0.001)
		var size: float = _p[o + 8]
		var typ: int = int(_p[o + 10])
		if art == null or typ == P_INK:
			var s: float = size * minf(1.0, f * 4.0) if typ == P_INK else size * 0.3 * (0.4 + 0.6 * f)
			w.ball.add(_p[o], _p[o + 1], _p[o + 2], s, s, s, 0.0, _p_col[i])
		elif typ == P_HALO:
			art.halo(_p[o], _p[o + 1], _p[o + 2], size * (0.4 + 0.6 * f), _p_col[i], f)
		elif typ == P_WISP:
			art.halo(_p[o], _p[o + 1], _p[o + 2], size * (0.5 + 0.5 * f), _p_col[i], f * 0.8)
		else:
			art.smoke_at(_p[o], _p[o + 1], _p[o + 2], size * (1.6 - f * 0.7), _p_col[i], 1.0)
	if art == null or n_decals == 0:
		return
	var ink: Color = _st_col
	var alpha: float = _st_alpha
	var fade: float = _st_fade
	for j: int in cap_decals:
		var o: int = ((_dc_next + j) % cap_decals) * DF
		if _dc[o + 4] <= 0.0:
			continue
		var k: float = minf(1.0, _dc[o + 4] / fade)
		art.blot_at(_dc[o], _dc[o + 1], _dc[o + 2] * (0.5 + 0.5 * _dc[o + 3]), _dc[o + 5], ink, alpha * k)


# r3fx.js's 'ring' effect (game.js burst): a glowing ring that widens to r, a pale ring inside it, a short beam of
# light up from it and a flash while it is new. Without the art batches, a ring.
func _burst_draw(w: WorldView, x: float, y: float, r: float, col: Color, u: float) -> void:
	var art: ArtDraw = w.art
	if art == null:
		_ring(w, x, y, r * (0.15 + 0.85 * _ease(u)), col, 1.0 - u, 0.0)
		return
	var k: float = 1.0 - u
	var rr: float = r * u
	if rr > 0.5:
		var a: float = minf(1.0, k + 0.15)
		art.arc(ArtDraw.A, x, y, 3.0, rr * 0.95, 0.0, TAU, rr * 0.1, 0.0, col, a, a, false)
		art.arc(ArtDraw.A, x, y, 3.4, rr * 0.91 * 0.95, 0.0, TAU, rr * 0.091, 0.0, _pale, k * 0.8, k * 0.8, false)
	if rr > 8.0:
		art.beam(x, 0.0, y, rr, 10.0 + 22.0 * k, col, k * 0.7)
	if k > 0.45:
		art.halo(x, 10.0, y, r * 1.2 * (0.6 + 0.4 * u), col, (k - 0.45) * 1.3)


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
	var n_size: int = _num_size
	var c_size: int = _crit_size
	var t_size: int = _tx_size
	var n_h: float = _num_h
	var t_h: float = _tx_h
	var from: float = _num_from
	var rise_n: float = _num_rise
	var rise_t: float = _tx_rise
	var fade_t: float = _tx_fade
	var fade_n: float = _num_fade
	var ow: int = _num_ow
	# Every outline first, then every fill, each in order of size: letters of one size share a picture, so they go
	# out together. Outline and fill in turns would cost two drawing commands for each number.
	for g: Array in _groups:
		g.clear()
	for i: int in n_text:
		var is_num: bool = _tx_num[i] == 1
		var p3: Vector3 = Vector3(_tx_x[i], n_h if is_num else t_h, _tx_y[i])
		if cam.is_position_behind(p3):
			continue
		var at: Vector2 = cam.unproject_position(p3)
		var k: float = 1.0 - _tx_age[i] / maxf(_tx_life[i], 0.001)
		var left: float = _tx_life[i] - _tx_age[i]
		if is_num:
			at.y += from + k * rise_n
		else:
			at.y -= (1.0 - k) * rise_t
		var col: Color = _tx_col[i]
		var a: float = minf(1.0, left / (fade_n if is_num else fade_t))
		col.a = a
		var pos: Vector2 = Vector2(at.x - 100.0, at.y)
		_text_at[i] = pos
		_text_col[i] = col
		_groups[2 if not is_num else _tx_crit[i]].append(i)
	for g: int in 3:
		var size: int = [n_size, c_size, t_size][g]
		for i: int in _groups[g]:
			var oc: Color = _outline
			oc.a *= _text_col[i].a
			draw_string_outline(_font, _text_at[i], _tx_text[i], HORIZONTAL_ALIGNMENT_CENTER, 200.0, size, ow, oc)
	for g: int in 3:
		var size: int = [n_size, c_size, t_size][g]
		for i: int in _groups[g]:
			draw_string(_font, _text_at[i], _tx_text[i], HORIZONTAL_ALIGNMENT_CENTER, 200.0, size, _text_col[i])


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
	var ground: Rect2 = world.seen if world != null else Rect2()
	for e: Foe in f.foes:
		if e.dead or e.gone or e.boss:
			continue
		if not (e.hp < e.max_hp or e.elite):
			continue
		if ground.has_area() and not ground.has_point(Vector2(e.x, e.y)):
			continue
		var p3: Vector3 = Vector3(e.x, e.r * 2.4 + 18.0, e.y)
		if cam.is_position_behind(p3):
			continue
		var at: Vector2 = cam.unproject_position(p3)
		var bw: float = 70.0 if e.elite else 40.0
		var col: Color = Color(1.0, 0.48, 0.42) if e.kind.name == "rival" else (Color(1.0, 0.78, 0.35) if e.elite else
			Color(1.0, 0.54, 0.39))
		_bar(at, bw, clampf(e.hp / maxf(e.max_hp, 0.001), 0.0, 1.0), col)
	var h: FightHero = f.mine()
	if h.alive():
		var p3: Vector3 = Vector3(h.x, 86.0, h.y)
		if not cam.is_position_behind(p3):
			_bar(cam.unproject_position(p3), 64.0, clampf(h.hp / maxf(h.stats.get_stat("max"), 0.001), 0.0, 1.0),
				Color(0.5, 0.94, 0.82))


func _bar(at: Vector2, bw: float, k: float, col: Color) -> void:
	draw_rect(Rect2(at.x - bw / 2.0 - 1.0, at.y - 1.0, bw + 2.0, 6.0), _bar_bg)
	draw_rect(Rect2(at.x - bw / 2.0, at.y, bw * k, 4.0), col)
