class_name Terrain
extends RefCounted
## The stage's terrain: solid obstacles (lanterns, walls, pines...) that block heroes, foes and foe shots, and
## breakable objects (jars, crates, special stands) that drop qi and loot and may set off an effect. The JavaScript
## original is the simulation part of src/fight/terrain.js (terHash ... terMaster and its hooks); the numbers and the
## stages' type tables are in data/fight/terrain.json. Held by the fight as Fight.terrain; plain data the view reads
## (solids, breaks, pools, rev), and the fight is passed in to every call that needs it, so nothing here holds it.
##
## The field is an endless grid of cells `cell` wide. Each cell holds at most one solid or one cluster of 1 to 3
## breakables, chosen by a hash of (cell, terrain seed): the layout comes from the seed, never from the fight's
## random stream. Only the cells within `reach` of the first living hero's cell are alive, nearest first and at most
## max_solids solids and max_breaks breakables; nothing stands within `clear` of the field's centre (the start).
## A solid shattered by a master and a breakable broken stay gone for the rest of the run.
##
## Each step (Fight.step, after the foes moved, before the attacks): the window follows the hero; each living hero
## is swept from where it stood in short steps (so a Wind Step cannot pass through a wall) and pushed out; ordinary
## foes are pushed out and slide along the surface toward the hero's side; masters shatter the solids they reach and
## break what they walk over; riders and an encirclement's wardens pass through; foe shots stop at solids; drops are
## pushed out of solids once; a hero breaks what it touches; fire pools burn the foes in them; the steel and mind
## effects run out. Hooks: every hero hit on a foe also lands on the breakables within hit_reach of it (Fight.deal),
## weapon blasts and strikes (Arms.ground), hero shots (Arms._step_shot), storm bursts (Storms.step_shell), and the
## events' spots are moved off solids (StageEvents).
##
## Shifts from the JavaScript game, on purpose: the terrain seed is the stage's part plus the fight's seed (Math.random
## in the JavaScript game), so the same fight seed gives the same field; with more than one hero the window follows
## the first living hero, every living hero is pushed and breaks what it touches, and a foe slides toward its nearest
## hero; a foe that meets a solid with the hero straight behind it picks its side by its spawn number (odd or even)
## instead of a random seed of its own; a breakable is struck at most once per step (the JavaScript game's "once per
## tick" by time stamp); fire pools strike with the first hero's damage; the per-cell list of breakables (only drawn)
## is not kept; the effects' floating texts, debris and shakes are the view's (events "ter_break" with the effect as
## source and "ter_shatter"); distances use sqrt instead of Math.hypot.

## A solid obstacle. shape 0: a circle of radius r; 1: a box hw x hh half-extents (already turned by rot).
class Solid:
	var id: int = 0
	var type: String = ""
	var name: String = ""
	var shape: int = 0
	var x: float = 0.0
	var y: float = 0.0
	## Bounding radius; for a box half its diagonal.
	var r: float = 0.0
	var hw: float = 0.0
	var hh: float = 0.0
	## A box turned a quarter (PI / 2) or not (0); the picture's turn (a box: rot).
	var rot: float = 0.0
	var yaw: float = 0.0
	## Height, for the view.
	var h: float = 0.0
	## Shattered by a master, and when (fight seconds).
	var shattered: bool = false
	var shatter_t: float = 0.0
	var _mark: int = 0
	var _d: float = 0.0
	var _order: int = 0


## A breakable. size 0 small, 1 medium, 2 special (with an effect: fire, steel, mind or bell).
class Breakable:
	var id: int = 0
	## Which of its cell's cluster (0 to 2).
	var n: int = 0
	var type: String = ""
	var name: String = ""
	var size: int = 0
	var effect: String = ""
	var x: float = 0.0
	var y: float = 0.0
	var r: float = 0.0
	var h: float = 0.0
	var hp: float = 0.0
	var max_hp: float = 0.0
	## The step it was last struck (-1: never), whether it is broken, and when (fight seconds).
	var hit_step: int = -1
	var dead: bool = false
	var dead_t: float = 0.0
	var _mark: int = 0
	var _d: float = 0.0
	var _order: int = 0


## A fire pool a broken fire stand leaves: burns the foes in it every `every` seconds while t > 0.
class Pool:
	var x: float = 0.0
	var y: float = 0.0
	var r: float = 0.0
	var t: float = 0.0
	var tick: float = 0.0


class SolidDef:
	var type: String
	var name: String
	var shape: int
	var r: float
	var w: float
	var d: float
	var h: float
	var weight: float


class BreakDef:
	var type: String
	var name: String
	var size: int
	var effect: String
	var r: float
	var h: float
	var hp: float


class StageTypes:
	var share: float
	var solids: Array[SolidDef] = []
	var breaks: Array[BreakDef] = []
	var weight_sum: float = 0.0


## Hero shots remember the breakables they crossed in Attack.hit under this key (foes are there under their id,
## heroes under -1 and below).
const SHOT_KEY: int = -1000

## Off: no field at all (tests of an empty field turn it off before the first step).
var on: bool = true
var stage: int = 0
var seed: int = 0
## Counts every change of the lists (a refresh, a break, a shatter), for the view.
var rev: int = 0
var solids: Array[Solid] = []
var breaks: Array[Breakable] = []
var pools: Array[Pool] = []
## Seconds left of Borrowed Steel (hero damage) and Clear Mind (qi).
var steel_t: float = 0.0
var mind_t: float = 0.0
## The window's centre cell; refreshed when the hero's cell differs.
var ci: int = 0
var cj: int = 0
var placed: bool = false
## Where the last push left the point, and the surface normal of the last overlap.
var px: float = 0.0
var py: float = 0.0
var nx: float = 0.0
var ny: float = 0.0
## How many times the window was rebuilt (tests and speed lines).
var refreshes: int = 0

var _types: Array[StageTypes] = []
var _cell: float = 0.0
var _half: float = 0.0
var _reach: int = 0
var _span: int = 0
var _max_solids: int = 0
var _max_breaks: int = 0
var _clear: float = 0.0
var _inset: float = 0.0
var _bshare: float = 0.0
var _rot_share: float = 0.0
var _two: float = 0.0
var _three: float = 0.0
var _lone_rad: float = 0.0
var _ring_rad: float = 0.0
var _ring_add: float = 0.0
var _medium_at: float = 0.0
var _special_at: float = 0.0
var _keep: float = 0.0
var _qi: PackedFloat64Array = PackedFloat64Array()
var _eps: float = 0.0
var _inside: float = 0.0
var _hero_r: float = 0.0
var _sweep_step: float = 0.0
var _sweep_max: float = 0.0
var _slide: float = 0.0
var _side_dead: float = 0.0
var _missile_r: float = 0.0
var _drop_r: float = 0.0
var _pushes: int = 0
var _spot_r: float = 0.0
var _spot_events: Dictionary = {}
var _qi_spread: float = 0.0
var _drop_spread: float = 0.0
var _hit_reach: float = 0.0
var _storm_dmg: float = 0.0
var _master_reach: float = 0.0
var _master_dmg: float = 0.0
## The drop tables: [type, chance, value (0: the type's own), tuned by the world's loot (1) or not (0)] flattened.
var _small: Array = []
var _medium: Array = []
var _fire: Dictionary = {}
var _steel: Dictionary = {}
var _mind: Dictionary = {}
var _bell: Dictionary = {}
var _seed_stage: int = 0
var _seed_span: int = 0

## Everything in solids and breaks (and shattered or broken ones kept a moment for the view), by id.
var _live_s: Dictionary = {}
var _live_b: Dictionary = {}
var _gone: Dictionary = {}
var _grid: Array[Solid] = []
var _g_shape: PackedInt32Array = PackedInt32Array()
var _g_x: PackedFloat64Array = PackedFloat64Array()
var _g_y: PackedFloat64Array = PackedFloat64Array()
var _g_r: PackedFloat64Array = PackedFloat64Array()
var _g_hw: PackedFloat64Array = PackedFloat64Array()
var _g_hh: PackedFloat64Array = PackedFloat64Array()
var _cand_s: Array[Solid] = []
var _cand_b: Array[Breakable] = []
var _drop_ids: Array[int] = []
## Where each hero stood after the last step's pushes (x, y by seat; NAN before the first).
var _hero_at: PackedFloat64Array = PackedFloat64Array()


func _init(d: Dictionary) -> void:
	_cell = _num(d, "cell")
	_half = _cell / 2.0
	_reach = int(_num(d, "reach"))
	_span = _reach * 2 + 1
	_max_solids = int(_num(d, "max_solids"))
	_max_breaks = int(_num(d, "max_breaks"))
	_clear = _num(d, "clear")
	_inset = _num(d, "inset")
	_bshare = _num(d, "break_share")
	_rot_share = _num(d, "rot_share")
	_two = _num(d, "cluster_two")
	_three = _num(d, "cluster_three")
	_lone_rad = _num(d, "lone_rad")
	_ring_rad = _num(d, "ring_rad")
	_ring_add = _num(d, "ring_rad_add")
	_medium_at = _num(d, "medium_at")
	_special_at = _num(d, "special_at")
	_keep = _num(d, "keep")
	_eps = _num(d, "near_zero")
	_inside = _num(d, "inside")
	_hero_r = _num(d, "hero_r")
	_sweep_step = _num(d, "sweep_step")
	_sweep_max = _num(d, "sweep_max")
	_slide = _num(d, "slide")
	_side_dead = _num(d, "side_dead")
	_missile_r = _num(d, "missile_r")
	_drop_r = _num(d, "drop_r")
	_pushes = int(_num(d, "pushes"))
	_spot_r = _num(d, "spot_r")
	_qi_spread = _num(d, "qi_spread")
	_drop_spread = _num(d, "drop_spread")
	_hit_reach = _num(d, "hit_reach")
	_storm_dmg = _num(d, "storm_dmg")
	_master_reach = _num(d, "master_reach")
	_master_dmg = _num(d, "master_dmg")
	_seed_stage = int(_num(d, "seed_stage"))
	_seed_span = int(_num(d, "seed_span"))
	_fire = d.get("fire", {})
	_steel = d.get("steel", {})
	_mind = d.get("mind", {})
	_bell = d.get("bell", {})
	var spots: Array = d.get("spot_events", [])
	for v: Variant in spots:
		_spot_events[str(v)] = true
	var tuned: Dictionary = {}
	var tl: Array = d.get("loot_tuned", [])
	for v: Variant in tl:
		tuned[str(v)] = true
	var drops: Dictionary = d.get("drops", {})
	var small: Array = drops.get("small", [])
	var medium: Array = drops.get("medium", [])
	_small = _table(small, tuned)
	_medium = _table(medium, tuned)
	var sizes: Array = d.get("sizes", [])
	for v: Variant in sizes:
		var sz: Dictionary = v
		_qi.append(_num(sz, "qi"))
	var st: Array = d.get("stages", [])
	for v: Variant in st:
		var sd: Dictionary = v
		var T: StageTypes = StageTypes.new()
		T.share = _num(sd, "share")
		var sl: Array = sd.get("solids", [])
		for sv: Variant in sl:
			var s: Dictionary = sv
			var def: SolidDef = SolidDef.new()
			def.type = str(s["type"])
			def.name = str(s["name"])
			def.shape = int(_num(s, "shape"))
			var a: float = _num(s, "a")
			var b: float = _num(s, "b")
			if def.shape == 1:
				def.w = a
				def.d = b
				def.r = DetMathV8.hypot_v8(a / 2.0, b / 2.0)
			else:
				def.r = a
				def.w = a * 2.0
				def.d = a * 2.0
			def.h = _num(s, "h")
			def.weight = _num(s, "weight")
			T.weight_sum += def.weight
			T.solids.append(def)
		var bl: Array = sd.get("breaks", [])
		for bv: Variant in bl:
			var b: Dictionary = bv
			var def: BreakDef = BreakDef.new()
			def.type = str(b["type"])
			def.name = str(b["name"])
			def.size = int(_num(b, "size"))
			def.effect = str(b.get("effect", ""))
			var sz: Dictionary = sizes[def.size]
			def.r = _num(sz, "r")
			def.h = _num(sz, "h")
			def.hp = _num(sz, "hp")
			T.breaks.append(def)
		_types.append(T)
	_grid.resize(_span * _span)
	var gsize: int = _span * _span
	_g_shape.resize(gsize)
	_g_shape.fill(-1)
	_g_x.resize(gsize)
	_g_y.resize(gsize)
	_g_r.resize(gsize)
	_g_hw.resize(gsize)
	_g_hh.resize(gsize)


static func _num(d: Dictionary, key: String) -> float:
	return FightData.num(d, key)


static func _table(rows: Array, tuned: Dictionary) -> Array:
	var out: Array = []
	for v: Variant in rows:
		var row: Array = v
		var type: String = str(row[0])
		var chance: float = row[1]
		var value: float = 0.0
		if row.size() > 2:
			value = row[2]
		out.append([type, chance, value, tuned.has(type)])
	return out


# ---------- the hash and the layout ----------

## The hash shared with the JavaScript game's view (terHash): uniform in [0, 1), from 32-bit integer maths.
static func hash01(i: int, j: int, s: int) -> float:
	var h: int = ((i * 0x27d4eb2d) ^ (j * 0x165667b1) ^ ((s + 1) * 0x9e3779b1)) & 0xFFFFFFFF
	h = ((h ^ (h >> 15)) * 0x85ebca6b) & 0xFFFFFFFF
	h = ((h ^ (h >> 13)) * 0xc2b2ae35) & 0xFFFFFFFF
	return float(h ^ (h >> 16)) / 4294967296.0


static func cell_key(i: int, j: int) -> int:
	return (i + 32768) * 65536 + (j + 32768)


## A new field for a fight: stage's types, seed_part the run's own part of the seed (the JavaScript game's testSeed
## or its random draw).
func reset(stage_i: int, seed_part: int) -> void:
	_live_s.clear()
	_live_b.clear()
	_gone.clear()
	solids.clear()
	breaks.clear()
	_grid.fill(null)
	_g_shape.fill(-1)
	for q: Pool in pools:
		q.t = 0.0
	stage = stage_i if stage_i >= 0 and stage_i < _types.size() else 0
	seed = stage * _seed_stage + seed_part
	placed = false
	rev += 1
	_hero_at.fill(NAN)


## The fight's seed's share of the terrain seed.
func seed_part_of(seed32: int) -> int:
	return posmod(seed32, _seed_span)


## Switches the whole field off (or back on: a new field at the next step) — the JavaScript game's ter.on.
func set_on(yes: bool) -> void:
	on = yes
	_live_s.clear()
	_live_b.clear()
	solids.clear()
	breaks.clear()
	_grid.fill(null)
	_g_shape.fill(-1)
	for q: Pool in pools:
		q.t = 0.0
	placed = false
	rev += 1


func _make_solid(i: int, j: int, T: StageTypes, t: float) -> Solid:
	var key: int = cell_key(i, j)
	var id: int = key * 4 + 3
	var old: Solid = _live_s.get(id)
	if old != null and (not old.shattered or t - old.shatter_t < _keep):
		return old
	if _gone.has(id):
		return null
	var u: float = hash01(i, j, seed + 1) * T.weight_sum
	var def: SolidDef = T.solids[T.solids.size() - 1]
	for dv: SolidDef in T.solids:
		u -= dv.weight
		if u < 0.0:
			def = dv
			break
	var rot: float = PI / 2.0 if def.shape == 1 and hash01(i, j, seed + 2) < _rot_share else 0.0
	var turned: bool = rot != 0.0
	var slack: float = maxf(0.0, _half - _inset - def.r)
	var x: float = i * _cell + (hash01(i, j, seed + 3) * 2.0 - 1.0) * slack
	var y: float = j * _cell + (hash01(i, j, seed + 4) * 2.0 - 1.0) * slack
	if x * x + y * y < _clear * _clear:
		return null
	var s: Solid = Solid.new()
	s.id = id
	s.type = def.type
	s.name = def.name
	s.shape = def.shape
	s.x = x
	s.y = y
	s.r = def.r
	s.hw = ((def.d if turned else def.w) / 2.0) if def.shape == 1 else def.r
	s.hh = ((def.w if turned else def.d) / 2.0) if def.shape == 1 else def.r
	s.rot = rot
	s.h = def.h
	s.yaw = rot if def.shape == 1 else hash01(i, j, seed + 5) * PI * 2.0
	return s


func _make_breaks(i: int, j: int, T: StageTypes, t: float) -> void:
	var key: int = cell_key(i, j)
	var cx: float = i * _cell
	var cy: float = j * _cell
	var u: float = hash01(i, j, seed + 6)
	var n: int = 1 if u < _two else (2 if u < _three else 3)
	var a0: float = hash01(i, j, seed + 7) * PI * 2.0
	for k: int in n:
		var id: int = key * 4 + k
		var old: Breakable = _live_b.get(id)
		if old != null and (not old.dead or t - old.dead_t < _keep):
			_cand_b.append(old)
			continue
		if _gone.has(id):
			continue
		var rad: float = hash01(i, j, seed + 8) * _lone_rad if n == 1 else _ring_rad + hash01(i, j, seed + 8 + k) * _ring_add
		var a: float = a0 + k * PI * 2.0 / 3.0
		var x: float = cx + DetMathV8.cos_v8(a) * rad
		var y: float = cy + DetMathV8.sin_v8(a) * rad
		if x * x + y * y < _clear * _clear:
			continue
		var v: float = hash01(i, j, seed + 12 + k)
		var def: BreakDef = T.breaks[0 if v < _medium_at else (1 if v < _special_at else 2)]
		var b: Breakable = Breakable.new()
		b.id = id
		b.n = k
		b.type = def.type
		b.name = def.name
		b.size = def.size
		b.effect = def.effect
		b.x = x
		b.y = y
		b.r = def.r
		b.h = def.h
		b.hp = def.hp
		b.max_hp = def.hp
		_cand_b.append(b)


func _by_dist_s(a: Solid, b: Solid) -> bool:
	return a._d < b._d or (a._d == b._d and a._order < b._order)


func _by_dist_b(a: Breakable, b: Breakable) -> bool:
	return a._d < b._d or (a._d == b._d and a._order < b._order)


## Rebuilds the live lists around window cell (wi, wj), nearest to (hx, hy) first (terRefresh). Makes objects only
## for cells that just came into view. t: fight seconds.
func refresh(wi: int, wj: int, hx: float, hy: float, t: float) -> void:
	var T: StageTypes = _types[stage]
	ci = wi
	cj = wj
	placed = true
	refreshes += 1
	_cand_s.clear()
	_cand_b.clear()
	for i: int in range(wi - _reach, wi + _reach + 1):
		for j: int in range(wj - _reach, wj + _reach + 1):
			var u: float = hash01(i, j, seed)
			if u < T.share:
				var s: Solid = _make_solid(i, j, T, t)
				if s != null:
					_cand_s.append(s)
			elif u < T.share + _bshare:
				_make_breaks(i, j, T, t)
	for k: int in _cand_s.size():
		var o: Solid = _cand_s[k]
		o._d = (o.x - hx) * (o.x - hx) + (o.y - hy) * (o.y - hy)
		o._order = k
	for k: int in _cand_b.size():
		var o: Breakable = _cand_b[k]
		o._d = (o.x - hx) * (o.x - hx) + (o.y - hy) * (o.y - hy)
		o._order = k
	_cand_s.sort_custom(_by_dist_s)
	_cand_b.sort_custom(_by_dist_b)
	if _cand_s.size() > _max_solids:
		_cand_s.resize(_max_solids)
	if _cand_b.size() > _max_breaks:
		_cand_b.resize(_max_breaks)
	rev += 1
	var mark: int = rev
	for o: Solid in _cand_s:
		o._mark = mark
	for o: Breakable in _cand_b:
		o._mark = mark
	_drop_ids.clear()
	for id: int in _live_s:
		var o: Solid = _live_s[id]
		if o._mark != mark:
			_drop_ids.append(id)
	for id: int in _drop_ids:
		_live_s.erase(id)
	_drop_ids.clear()
	for id: int in _live_b:
		var o: Breakable = _live_b[id]
		if o._mark != mark:
			_drop_ids.append(id)
	for id: int in _drop_ids:
		_live_b.erase(id)
	solids.clear()
	breaks.clear()
	_grid.fill(null)
	_g_shape.fill(-1)
	var gi: int = wi - _reach
	var gj: int = wj - _reach
	for o: Solid in _cand_s:
		solids.append(o)
		var gidx: int = (int(floorf((o.x + _half) / _cell)) - gi) * _span + int(floorf((o.y + _half) / _cell)) - gj
		_grid[gidx] = o
		if not o.shattered:
			_g_shape[gidx] = o.shape
			_g_x[gidx] = o.x
			_g_y[gidx] = o.y
			_g_r[gidx] = o.r
			_g_hw[gidx] = o.hw
			_g_hh[gidx] = o.hh
		_live_s[o.id] = o
	for o: Breakable in _cand_b:
		breaks.append(o)
		_live_b[o.id] = o


## The standing solid of cell (i, j) in the window, else null.
func solid_at(i: int, j: int) -> Solid:
	var a: int = i - (ci - _reach)
	var b: int = j - (cj - _reach)
	if a < 0 or a >= _span or b < 0 or b >= _span:
		return null
	var s: Solid = _grid[a * _span + b]
	return s if s != null and not s.shattered else null


# ---------- collision ----------

# Pushes the circle at (px, py), radius r, out of s. True when it overlapped (terPushOne).
func _push_one(r: float, s: Solid) -> bool:
	if s.shape == 0:
		var dx: float = px - s.x
		var dy: float = py - s.y
		var m: float = s.r + r
		var d2: float = dx * dx + dy * dy
		if d2 >= m * m:
			return false
		var d: float = sqrt(d2)
		if d < _eps:
			dx = 1.0
			dy = 0.0
			d = 1.0
		nx = dx / d
		ny = dy / d
		px = s.x + nx * m
		py = s.y + ny * m
		return true
	var qx: float = maxf(s.x - s.hw, minf(s.x + s.hw, px))
	var qy: float = maxf(s.y - s.hh, minf(s.y + s.hh, py))
	var ex: float = px - qx
	var ey: float = py - qy
	var e2: float = ex * ex + ey * ey
	if e2 >= r * r:
		return false
	if e2 > _inside:
		var d: float = sqrt(e2)
		nx = ex / d
		ny = ey / d
		px = qx + nx * r
		py = qy + ny * r
	else:
		# The centre is inside the box: out through the nearest face.
		var ox: float = px - s.x
		var oy: float = py - s.y
		if s.hw - absf(ox) < s.hh - absf(oy):
			nx = -1.0 if ox < 0.0 else 1.0
			ny = 0.0
			px = s.x + nx * (s.hw + r)
		else:
			nx = 0.0
			ny = -1.0 if oy < 0.0 else 1.0
			py = s.y + ny * (s.hh + r)
	return true


## Does a circle at (x, y), radius r, overlap s?
static func overlap(x: float, y: float, r: float, s: Solid) -> bool:
	if s.shape == 0:
		var dx: float = x - s.x
		var dy: float = y - s.y
		var m: float = s.r + r
		return dx * dx + dy * dy < m * m
	var ex: float = x - maxf(s.x - s.hw, minf(s.x + s.hw, x))
	var ey: float = y - maxf(s.y - s.hh, minf(s.y + s.hh, y))
	return ex * ex + ey * ey < r * r


## Pushes the circle at (x, y), radius r, out of the solids near it (terPush): the result is in px, py (always set),
## the normal of the last overlap in nx, ny. Returns the last solid it touched, or null.
func push(x: float, y: float, r: float) -> Solid:
	px = x
	py = y
	if solids.is_empty():
		return null
	var i0: int = int(floorf((x - r + _half) / _cell))
	var i1: int = int(floorf((x + r + _half) / _cell))
	var j0: int = int(floorf((y - r + _half) / _cell))
	var j1: int = int(floorf((y + r + _half) / _cell))
	var hit: Solid = null
	for i: int in range(i0, i1 + 1):
		for j: int in range(j0, j1 + 1):
			var s: Solid = solid_at(i, j)
			if s != null and _push_one(r, s):
				hit = s
	return hit


## Does a circle at (x, y), radius r, overlap any standing solid (terBlocked)?
func blocked(x: float, y: float, r: float) -> bool:
	if solids.is_empty():
		return false
	var i0: int = int(floorf((x - r + _half) / _cell))
	var i1: int = int(floorf((x + r + _half) / _cell))
	var j0: int = int(floorf((y - r + _half) / _cell))
	var j1: int = int(floorf((y + r + _half) / _cell))
	for i: int in range(i0, i1 + 1):
		for j: int in range(j0, j1 + 1):
			var s: Solid = solid_at(i, j)
			if s != null and overlap(x, y, r, s):
				return true
	return false


## The nearest point where a circle of radius r fits (terFree): in px, py.
func free_at(x: float, y: float, r: float) -> void:
	px = x
	py = y
	var k: int = 0
	while k < _pushes and push(px, py, r) != null:
		k += 1


## Moves an event's spot (thief, shrine, rival) off the solids (the JavaScript game's 'event' hook).
func free_spot(s: StageEvent) -> void:
	if not on or not _spot_events.has(s.id):
		return
	free_at(s.spot_x, s.spot_y, _spot_r)
	s.spot_x = px
	s.spot_y = py


# ---------- breakables ----------

func _damage(f: Fight, b: Breakable, dmg: float) -> void:
	if b.dead or not (dmg > 0.0):
		return
	b.hp -= dmg
	b.hit_step = f.steps
	if b.hp <= 0.0:
		break_one(f, b)


## Damages every breakable whose edge is within r of (x, y), each at most once a step (terStrike).
func strike(f: Fight, x: float, y: float, r: float, dmg: float) -> void:
	if not on:
		return
	var k: int = 0
	while k < breaks.size():
		var b: Breakable = breaks[k]
		k += 1
		if b.dead or b.hit_step == f.steps:
			continue
		var dx: float = b.x - x
		var dy: float = b.y - y
		var m: float = r + b.r
		if dx > m or dx < -m or dy > m or dy < -m or dx * dx + dy * dy >= m * m:
			continue
		_damage(f, b, dmg)


## One step of a hero shot: each breakable it crosses is struck once by it (terShot).
func shot(f: Fight, s: Attack) -> void:
	if not on:
		return
	for b: Breakable in breaks:
		if b.dead:
			continue
		var dx: float = b.x - s.x
		var dy: float = b.y - s.y
		var m: float = s.r + b.r
		if dx > m or dx < -m or dy > m or dy < -m or dx * dx + dy * dy >= m * m:
			continue
		var key: int = SHOT_KEY - b.id
		if s.hit.has(key):
			continue
		s.hit[key] = true
		_damage(f, b, s.dmg)


## A hero's hit on foe e for dmg also lands on the breakables within hit_reach of it (the 'hit' hook).
func on_hit(f: Fight, e: Foe, dmg: float) -> void:
	if not on or breaks.is_empty():
		return
	var reach: float = _hit_reach
	var reach2: float = reach * reach
	var ex: float = e.x
	var ey: float = e.y
	var step_now: int = f.steps
	for b: Breakable in breaks:
		if b.dead or b.hit_step == step_now:
			continue
		var dx: float = b.x - ex
		if dx > reach or dx < -reach:
			continue
		var dy: float = b.y - ey
		if dy > reach or dy < -reach or dx * dx + dy * dy >= reach2:
			continue
		_damage(f, b, dmg)


## A storm's burst at (x, y) strikes the breakables under it.
func storm(f: Fight, x: float, y: float, r: float) -> void:
	strike(f, x, y, r, _storm_dmg)


## Which row of a drop table a roll u falls in (-1: none): each chance in turn, the tuned ones (shards, gear) times
## the world's loot.
static func roll_row(table: Array, u: float, loot: float) -> int:
	for k: int in table.size():
		var row: Array = table[k]
		var chance: float = row[1]
		var tuned: bool = row[3]
		u -= chance * (loot if tuned else 1.0)
		if u < 0.0:
			return k
	return -1


func table(size: int) -> Array:
	return _medium if size == 1 else _small


## Breaks b (terBreak): qi, a roll of its size's table, and its effect.
func break_one(f: Fight, b: Breakable) -> void:
	if b.dead:
		return
	b.hp = 0.0
	b.dead = true
	b.dead_t = f.time()
	_gone[b.id] = true
	rev += 1
	Loot.drop(f, "qi", b.x, b.y, _qi[b.size], _qi_spread)
	var t: Array = table(b.size)
	var k: int = roll_row(t, f.rng.next(), f.world.get_stat("loot"))
	if k >= 0:
		var row: Array = t[k]
		var value: float = row[2]
		Loot.drop(f, str(row[0]), b.x, b.y, value, _drop_spread)
	match b.effect:
		"fire":
			var q: Pool = null
			for p: Pool in pools:
				if p.t <= 0.0:
					q = p
					break
			if q == null:
				if pools.size() < int(_num(_fire, "most")):
					q = Pool.new()
					q.r = _num(_fire, "r")
					pools.append(q)
				else:
					q = pools[0]
			q.x = b.x
			q.y = b.y
			q.t = _num(_fire, "secs")
			q.tick = _num(_fire, "first")
		"steel":
			if steel_t <= 0.0:
				f.world.apply([["hero_dmg", "*", _num(_steel, "mul")]], "terrain")
			steel_t = _num(_steel, "secs")
		"mind":
			if mind_t <= 0.0:
				f.world.apply([["qi", "*", _num(_mind, "mul")]], "terrain")
			mind_t = _num(_mind, "secs")
		"bell":
			var r: float = _num(_bell, "r")
			var stun: float = _num(_bell, "stun")
			for e: Foe in f.foes:
				if not e.dead and (e.x - b.x) * (e.x - b.x) + (e.y - b.y) * (e.y - b.y) < r * r:
					e.statuses.afflict("stun", stun)
	f._emit("ter_break", null, null, float(b.id), b.effect)


## A master shatters solid s (terShatter).
func shatter(f: Fight, s: Solid) -> void:
	s.shattered = true
	s.shatter_t = f.time()
	var a: int = int(floorf((s.x + _half) / _cell)) - (ci - _reach)
	var b: int = int(floorf((s.y + _half) / _cell)) - (cj - _reach)
	if a >= 0 and a < _span and b >= 0 and b < _span:
		_g_shape[a * _span + b] = -1
	_gone[s.id] = true
	rev += 1
	f._emit("ter_shatter", null, null, float(s.id), s.type)


## A master shatters every solid it reaches and breaks what it walks over (terMaster).
func master(f: Fight, e: Foe) -> void:
	var r: float = e.r + _master_reach
	var i0: int = int(floorf((e.x - r + _half) / _cell))
	var i1: int = int(floorf((e.x + r + _half) / _cell))
	var j0: int = int(floorf((e.y - r + _half) / _cell))
	var j1: int = int(floorf((e.y + r + _half) / _cell))
	for i: int in range(i0, i1 + 1):
		for j: int in range(j0, j1 + 1):
			var s: Solid = solid_at(i, j)
			if s != null and overlap(e.x, e.y, r, s):
				shatter(f, s)
	strike(f, e.x, e.y, r, _master_dmg)


# ---------- the step ----------

## One step (runSolids), after the foes moved and before the attacks.
## The longest move a circle makes between two pushes out of the solids (data sweep_step).
func sweep_step() -> float:
	return _sweep_step


## A hero's radius against the solids.
func hero_r() -> float:
	return _hero_r


func step(f: Fight) -> void:
	if not on:
		return
	var lead: FightHero = StageEvents.focus(f)
	if not lead.alive():
		return
	var t: float = f.time()
	var dt: float = f.dt
	# 1. The window follows the hero.
	var cx: float = lead.x
	var cy: float = lead.y
	if f.coop != null:
		# A party: the window follows its middle.
		var mid: PackedFloat64Array = f.coop.middle(f)
		cx = mid[0]
		cy = mid[1]
	var wi: int = int(floorf((cx + _half) / _cell))
	var wj: int = int(floorf((cy + _half) / _cell))
	if not placed or wi != ci or wj != cj:
		refresh(wi, wj, cx, cy, t)
	# 2. Each hero, swept in short steps from where it stood, so a Wind Step can never pass through.
	if _hero_at.size() < f.heroes.size() * 2:
		var was: int = _hero_at.size()
		_hero_at.resize(f.heroes.size() * 2)
		for k: int in range(was, _hero_at.size()):
			_hero_at[k] = NAN
	for hi: int in f.heroes.size():
		var h: FightHero = f.heroes[hi]
		if not h.alive():
			continue
		var fx: float = _hero_at[hi * 2]
		var fy: float = _hero_at[hi * 2 + 1]
		var mx: float = h.x - fx
		var my: float = h.y - fy
		var md: float = sqrt(mx * mx + my * my)
		if md > _sweep_step and md < _sweep_max:
			var n: int = int(ceilf(md / _sweep_step))
			px = fx
			py = fy
			for k: int in n:
				push(px + mx / n, py + my / n, _hero_r)
			h.x = px
			h.y = py
		if push(h.x, h.y, _hero_r) != null:
			h.x = px
			h.y = py
		_hero_at[hi * 2] = h.x
		_hero_at[hi * 2 + 1] = h.y
	# 3. Foes: pushed out, sliding along the surface toward the hero's side; masters smash through; riders and an
	# encirclement's wardens pass.
	var foes: Array[Foe] = f.foes
	var stop_n: int = foes.size()
	var from_i: int = ci - _reach
	var from_j: int = cj - _reach
	var half: float = _half
	var cell: float = _cell
	var span: int = _span
	var g_x: PackedFloat64Array = _g_x
	var g_y: PackedFloat64Array = _g_y
	var g_r: PackedFloat64Array = _g_r
	var g_hw: PackedFloat64Array = _g_hw
	var g_hh: PackedFloat64Array = _g_hh
	var eps: float = _eps
	var inside: float = _inside
	var has_solids: bool = not solids.is_empty()
	for k: int in stop_n:
		var e: Foe = foes[k]
		if e.dead:
			continue
		if e.boss:
			master(f, e)
			continue
		if not has_solids:
			continue
		# Most foes stand in one empty cell: check packed grid directly before any call.
		var er: float = e.r
		var ex0: float = e.x
		var ey0: float = e.y
		var tx0: float = ex0 + half
		var ty0: float = ey0 + half
		var a0: int = int(floorf((tx0 - er) / cell)) - from_i
		var a1: int = int(floorf((tx0 + er) / cell)) - from_i
		var b0: int = int(floorf((ty0 - er) / cell)) - from_j
		var b1: int = int(floorf((ty0 + er) / cell)) - from_j
		if a0 == a1 and b0 == b1:
			if a0 < 0 or a0 >= span or b0 < 0 or b0 >= span:
				continue
			var gidx: int = a0 * span + b0
			var sh: int = _g_shape[gidx]
			if sh < 0:
				continue
			if e.kind.ai_id == FightData.Ai.RIDER or (e.kind.ai_id == FightData.Ai.WARDEN and e.ringed):
				continue
			# Inline single-solid overlap check against packed arrays.
			var ppx: float = ex0
			var ppy: float = ey0
			var nnx: float = 0.0
			var nny: float = 0.0
			if sh == 0:
				var dx: float = ppx - g_x[gidx]
				var dy: float = ppy - g_y[gidx]
				var m: float = g_r[gidx] + er
				var d2: float = dx * dx + dy * dy
				if d2 >= m * m:
					continue
				var d: float = sqrt(d2)
				if d < eps:
					dx = 1.0
					dy = 0.0
					d = 1.0
				nnx = dx / d
				nny = dy / d
				ppx = g_x[gidx] + nnx * m
				ppy = g_y[gidx] + nny * m
			else:
				var sx: float = g_x[gidx]
				var sy: float = g_y[gidx]
				var hw: float = g_hw[gidx]
				var hh: float = g_hh[gidx]
				var qx: float = maxf(sx - hw, minf(sx + hw, ppx))
				var qy: float = maxf(sy - hh, minf(sy + hh, ppy))
				var dx: float = ppx - qx
				var dy: float = ppy - qy
				var e2: float = dx * dx + dy * dy
				if e2 >= er * er:
					continue
				if e2 > inside:
					var d: float = sqrt(e2)
					nnx = dx / d
					nny = dy / d
					ppx = qx + nnx * er
					ppy = qy + nny * er
				else:
					var ox: float = ppx - sx
					var oy: float = ppy - sy
					if hw - absf(ox) < hh - absf(oy):
						nnx = -1.0 if ox < 0.0 else 1.0
						nny = 0.0
						ppx = sx + nnx * (hw + er)
					else:
						nnx = 0.0
						nny = -1.0 if oy < 0.0 else 1.0
						ppy = sy + nny * (hh + er)
			px = ppx
			py = ppy
			nx = nnx
			ny = nny
		else:
			# Multi-cell straddle: skip if none of the covered cells holds a standing solid.
			var ca0: int = maxi(0, a0)
			var ca1: int = mini(span - 1, a1)
			var cb0: int = maxi(0, b0)
			var cb1: int = mini(span - 1, b1)
			var any_s: bool = false
			for a: int in range(ca0, ca1 + 1):
				var row: int = a * span
				for b: int in range(cb0, cb1 + 1):
					if _g_shape[row + b] >= 0:
						any_s = true
						break
				if any_s:
					break
			if not any_s:
				continue
			if e.kind.ai_id == FightData.Ai.RIDER or (e.kind.ai_id == FightData.Ai.WARDEN and e.ringed):
				continue
			if push(ex0, ey0, er) == null:
				continue
		e.x = px
		e.y = py
		e.kx = 0.0
		e.ky = 0.0
		var tx: float = -ny
		var ty: float = nx
		var h: FightHero = f.nearest_hero(e.x, e.y)
		var hx: float = h.x - e.x
		var hy: float = h.y - e.y
		var hd: float = sqrt(hx * hx + hy * hy)
		if hd == 0.0:
			hd = 1.0
		var dot: float = (tx * hx + ty * hy) / hd
		var side: float = (1.0 if e.id % 2 == 0 else -1.0) if absf(dot) < _side_dead else (1.0 if dot > 0.0 else -1.0)
		var step_len: float = 0.0 if e.statuses.has("stun") else _slide * e.speed * dt * side
		if step_len != 0.0:
			e.x += tx * step_len
			e.y += ty * step_len
			if push(e.x, e.y, er) != null:
				e.x = px
				e.y = py
	# 4. Foe shots stop at solids (cover).
	for a: Attack in f.attacks:
		if a.side == Attack.Side.FOE and a.shape == Attack.Shape.SHOT and not a.ended and a.delay <= 0.0 \
				and a.life > 0.0 and blocked(a.x, a.y, _missile_r):
			a.life = 0.0
			a.ended = true
	# 5. Drops never rest inside a solid (each checked once; new drops always append at tail).
	var drops: Array[Drop] = f.drops
	for di: int in range(drops.size() - 1, -1, -1):
		var d: Drop = drops[di]
		if d.ter_ok:
			break
		d.ter_ok = true
		if blocked(d.x, d.y, _drop_r):
			var q: int = 0
			while q < _pushes and push(d.x, d.y, _drop_r) != null:
				d.x = px
				d.y = py
				q += 1
	# 6. A hero breaks what it touches.
	if not breaks.is_empty():
		var hero_r: float = _hero_r
		for h: FightHero in f.heroes:
			if not h.alive():
				continue
			var hhx: float = h.x
			var hhy: float = h.y
			var k: int = 0
			while k < breaks.size():
				var b: Breakable = breaks[k]
				k += 1
				if b.dead:
					continue
				var dx: float = b.x - hhx
				var m: float = b.r + hero_r
				if dx < m and dx > -m:
					var dy: float = b.y - hhy
					if dy < m and dy > -m and dx * dx + dy * dy < m * m:
						break_one(f, b)
	# 7. Fire pools burn the foes in them; the buffs run out.
	var qk: int = 0
	while qk < pools.size():
		var q: Pool = pools[qk]
		qk += 1
		if q.t <= 0.0:
			continue
		q.t -= dt
		q.tick -= dt
		if q.tick <= 0.0:
			q.tick = _num(_fire, "every")
			var who: FightHero = f.nearest_hero(q.x, q.y)
			var burn: float = who.stats.get_stat("damage") * _num(_fire, "mul")
			var fk: int = 0
			while fk < f.foes.size():
				var e: Foe = f.foes[fk]
				fk += 1
				if e.dead or not (e.hp > 0.0):
					continue
				var dx: float = e.x - q.x
				var dy: float = e.y - q.y
				var m: float = q.r + e.r
				if dx * dx + dy * dy < m * m:
					f.deal(e, burn, "terrain", who.seat, -1, false)
	if steel_t > 0.0:
		steel_t -= dt
		if steel_t <= 0.0:
			steel_t = 0.0
			f.world.apply([["hero_dmg", "/", _num(_steel, "mul")]], "terrain")
	if mind_t > 0.0:
		mind_t -= dt
		if mind_t <= 0.0:
			mind_t = 0.0
			f.world.apply([["qi", "/", _num(_mind, "mul")]], "terrain")
