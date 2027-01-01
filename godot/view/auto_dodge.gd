class_name AutoDodge
extends RefCounted
## The developers' auto-dodge (src/fight/autododge.js): walks the hero out of what is about to hurt it and presses
## Wind Step when walking cannot. It looks 0.92 s ahead: shots, foes, storms, quake rings, whirlpools, fissures, a
## master's wind-up, marked lanes, the desert wind and the terrain; then it weighs standing still, 24 directions and
## the player's own, and takes the cheapest. The player's keys are obeyed while that way is safe, and the hero stands
## still when nothing threatens it (it does not gather qi). It reads the fight and never writes to it: FightDriver
## passes what it chose to the fight's own input before each step. Only GameMain.dodge_allowed's players have it.
##
## Differences from the browser game: what cannot reach the hero within the look-ahead is left out before anything is
## weighed (the cost is the same, and GDScript is slower), every master or guardian winding up is seen and not only
## the stage's, and a ring or fissure that already hurt the hero is ignored (it hurts once).

const HORIZON: float = 0.92
const TIMES: Array[float] = [0.0, 0.08, 0.18, 0.32, 0.50, 0.72, 0.92]
const SEGS: int = 6
const DIRS: int = 24
const DASH_DIRS: int = 16
const MAX_MOVE: int = 128
const MAX_CROWD: int = 96
## A way whose threat alone is this much over the best cost so far cannot win: what is taken off a cost afterwards
## (the way before, the player's way, the way out of an encirclement) is less.
const GIVE_UP: float = 200.0
## What a moving threat is, for the drawing: a shot or a charge, a foe walking, a shot expected.
enum Kind { FAST = 1, WALK = 2, EXPECTED = 3 }

## Moving circles, MV numbers each: x, y, vx, vy, hit radius, wary radius, from, to (seconds), weight, how far it may
## turn after the hero (units a second), Kind, and 1 when it can reach the hero within the look-ahead.
const MV: int = 12
var moves: PackedFloat64Array = PackedFloat64Array()
## The chosen way: 7 points (x, y pairs) along TIMES.
var way: PackedFloat64Array = PackedFloat64Array()
## Whether it is moving the hero out of something now (the view draws the way then).
var active: bool = false

## What steer chose: the wish to move, and whether to press Wind Step along (dash_x, dash_y) first.
var move_x: float = 0.0
var move_y: float = 0.0
var dash_now: bool = false
var dash_x: float = 0.0
var dash_y: float = 0.0

## Steps from one look at the threats to the next: weighing 25 ways is heavy late in a run, when 100 foes are near.
var every: int = 2

var _f: Fight = null
var _planned: int = -1
var _in_x: float = 0.0
var _in_y: float = 0.0
var _h: FightHero = null
## The moving threats' places in `moves` that can reach the hero.
var _near: PackedInt32Array = PackedInt32Array()
## Timed circles, 8 each: x, y, hit, wary, from, to, weight, what (0 plain, 1 a storm's burst, 2 a whirlpool).
var _circ: PackedFloat64Array = PackedFloat64Array()
## The whirlpools' pulls, 6 each: x, y, pull, radius, rim share, to.
var _pulls: PackedFloat64Array = PackedFloat64Array()
## Corridors, 10 each: x, y, dx, dy, length, hit, wary (half-widths), from, to, weight.
var _rays: PackedFloat64Array = PackedFloat64Array()
## Growing rings, 9 each: x, y, radius, growth, end, hit, wary (half-widths), from, weight.
var _rings: PackedFloat64Array = PackedFloat64Array()
var _crowd: PackedFloat64Array = PackedFloat64Array()
var _near_foes: int = 0
var _closest: float = INF
var _bosses: Array[Foe] = []
var _prev_x: float = 0.0
var _prev_y: float = 0.0
var _prev_k: int = 0
var _speed: float = 0.0
var _reach: float = 0.0
var _solid: bool = false
## Whether every way is a straight line (no wind, no whirlpool, no solid near).
var _straight: bool = true
var _ring_ev: StageEvent = null
## The way being weighed and what came of it (_weigh).
var _p: PackedFloat64Array = PackedFloat64Array()
var _threat: float = 0.0
var _hit_soon: float = 0.0
var _storm_soon: float = 0.0
var _dirs: PackedFloat64Array = PackedFloat64Array()
var _dash_dirs: PackedFloat64Array = PackedFloat64Array()
## The fight's numbers (_bind).
var _dash_len: float = 0.0
var _slow: float = 1.0
var _wind: float = 0.0
var _moon: float = 1.0
var _rival_dash: float = 0.0
var _rival_secs: float = 0.0
var _rival_dmg: float = 0.0
var _charge_speed: float = 0.0
var _charge_for: float = 0.0
var _charge_rest: float = 0.0
var _arrow: float = 0.0
var _arrow_range: float = 0.0
var _far: float = 0.0
var _archer_near: float = 0.0
var _back: float = 0.0


func _init() -> void:
	for i: int in DIRS:
		_dirs.append(DetMathV8.cos_v8(i * TAU / DIRS))
		_dirs.append(DetMathV8.sin_v8(i * TAU / DIRS))
	for i: int in DASH_DIRS:
		_dash_dirs.append(DetMathV8.cos_v8(i * TAU / DASH_DIRS))
		_dash_dirs.append(DetMathV8.sin_v8(i * TAU / DASH_DIRS))
	_p.resize((SEGS + 1) * 2)
	way.resize((SEGS + 1) * 2)


## Forgets the fight it steered (turned off, or out of a fight).
func reset() -> void:
	_f = null
	_h = null
	_prev_x = 0.0
	_prev_y = 0.0
	_planned = -1
	active = false
	_clear()


func _clear() -> void:
	moves.clear()
	_near.clear()
	_circ.clear()
	_pulls.clear()
	_rays.clear()
	_rings.clear()
	_crowd.clear()
	_bosses.clear()
	_near_foes = 0
	_closest = INF


func _bind(f: Fight) -> void:
	reset()
	_f = f
	var d: FightData = f.data
	_dash_len = d.rule("dash_speed") * d.rule("dash_secs")
	_slow = d.rule("slow_pace")
	var storms: Dictionary = d.storms
	var gust: Dictionary = storms["gust"]
	_wind = FightData.num(gust, "push")
	var moon: Dictionary = d.events["moon"]
	_moon = FightData.num(moon, "pace")
	_rival_dash = FightData.num(d.rival, "dash_speed")
	_rival_secs = FightData.num(d.rival, "dash")
	_rival_dmg = FightData.num(d.rival, "dash_dmg")
	_charge_speed = FightData.num(d.master, "charge_speed")
	_charge_for = FightData.num(d.master, "charge_for")
	_charge_rest = FightData.num(d.master, "charge_every") - _charge_for
	_arrow = FightData.num(d.archer, "speed")
	_arrow_range = FightData.num(d.archer, "range")
	_far = FightData.num(d.archer, "far")
	_archer_near = FightData.num(d.archer, "near")
	_back = FightData.num(d.archer, "back")


## Chooses for the next step: the player wishes to move (in_x, in_y). Call it before each step. on false: only the
## threats are gathered (to be drawn), and the player's wish is passed on unchanged.
func steer(f: Fight, in_x: float, in_y: float, on: bool = true) -> void:
	move_x = in_x
	move_y = in_y
	dash_now = false
	if _f != f:
		_bind(f)
	elif on and _h.dash <= 0.0 and f.steps - _planned < every and f.steps >= _planned and in_x == _in_x and in_y == _in_y:
		# Between two looks the last choice stands.
		move_x = _prev_x
		move_y = _prev_y
		return
	_planned = f.steps
	_in_x = in_x
	_in_y = in_y
	_h = f.mine()
	_clear()
	if f.result != "" or not _h.alive():
		active = false
		return
	_gather()
	if not on:
		active = false
		return
	if _h.dash > 0.0:
		# A Wind Step under way is let finish.
		active = true
		return
	if _through_quake():
		return
	var manual: float = sqrt(in_x * in_x + in_y * in_y)
	var held: bool = manual > 1e-4
	var mx: float = in_x / manual if held else 0.0
	var my: float = in_y / manual if held else 0.0
	var pressed: bool = _near_foes >= 3 or _closest < 105.0 or _ring_ev != null
	var room: float = 28.0 if pressed else 0.0
	# The player's own way, while it is safe.
	if held:
		_walk(mx * _speed, my * _speed)
		_weigh()
		if _threat < 12.0:
			_settle(mx, my, false)
			return
	var blocked: float = _walk(0.0, 0.0)
	_weigh()
	# Nothing threatens and no crowd closes in: stand still.
	if not held and _threat < 8.0 and not pressed:
		_settle(0.0, 0.0, false)
		return
	var best: float = _threat + blocked * 2.5 - (0.0 if held else 10.0)
	if room > 0.0:
		best += _space(_p[SEGS * 2], _p[SEGS * 2 + 1]) * room
	var hit_soon: float = _hit_soon
	var storm_soon: float = _storm_soon
	var bx: float = 0.0
	var by: float = 0.0
	var best_k: int = 0
	way = _p.duplicate()
	# The way chosen before first: it is usually still the best, and the others are then given up early.
	for n: int in DIRS + (1 if held else 0):
		var k: int = (n + _prev_k) % DIRS
		var dx: float = _dirs[k * 2] if n < DIRS else mx
		var dy: float = _dirs[k * 2 + 1] if n < DIRS else my
		blocked = _walk(dx * _speed, dy * _speed)
		_weigh(best + GIVE_UP)
		if _threat > best + GIVE_UP:
			continue
		var c: float = _threat
		if room > 0.0 or _threat > 0.0:
			c += _space(_p[SEGS * 2], _p[SEGS * 2 + 1]) * (room if room > 0.0 else 14.0)
		if blocked > 2.0:
			c += blocked * (4.5 if _threat > 20.0 else 1.5)
		# Keep the way chosen before (no trembling between two equal ones), and lean to the player's.
		c -= (dx * _prev_x + dy * _prev_y) * 18.0
		if held:
			c -= (dx * mx + dy * my) * 48.0
		if c < best:
			best = c
			hit_soon = _hit_soon
			storm_soon = _storm_soon
			bx = dx
			by = dy
			best_k = k
			way = _p.duplicate()
	# Even the best way is hit: Wind Step, where its moment of not being hurt helps.
	var storm_step: bool = storm_soon > 0.0 and f.time() - _h.dash_inv_at >= 0.30
	if (storm_step or (hit_soon > 0.0 and _h.inv <= 0.04)) and _h.charges > 0:
		_escape(mx, my)
		return
	_prev_k = best_k
	active = bx != 0.0 or by != 0.0
	_prev_x = bx
	_prev_y = by
	move_x = bx
	move_y = by


func _settle(x: float, y: float, busy: bool) -> void:
	active = busy
	_prev_x = x
	_prev_y = y
	move_x = x
	move_y = y
	way = _p.duplicate()


func _press(x: float, y: float) -> void:
	dash_now = true
	dash_x = x
	dash_y = y
	active = true
	_prev_x = x
	_prev_y = y
	move_x = x
	move_y = y
	for s: int in SEGS + 1:
		var k: float = _dash_len * minf(1.0, TIMES[s] / 0.18)
		way[s * 2] = _h.x + x * k
		way[s * 2 + 1] = _h.y + y * k


# ---------- what threatens ----------

func _move(x: float, y: float, vx: float, vy: float, hit: float, wary: float, t0: float, t1: float, w: float,
		turn: float, kind: int) -> void:
	if moves.size() >= MAX_MOVE * MV or t1 <= t0:
		return
	# How near it can come to where the hero stands now, against how far the hero can walk.
	var near: bool = false
	if t0 < HORIZON:
		var span: float = minf(t1, HORIZON) - t0
		var rx: float = x - _h.x
		var ry: float = y - _h.y
		var vv: float = vx * vx + vy * vy
		var u: float = clampf(-(rx * vx + ry * vy) / vv, 0.0, span) if vv > 1e-6 else 0.0
		rx += vx * u
		ry += vy * u
		var far: float = _reach + maxf(wary, hit + turn * 0.45) + 16.0
		near = rx * rx + ry * ry < far * far
	if not near and (kind == Kind.WALK and vx * vx + vy * vy < 14400.0):
		return
	if near:
		_near.append(moves.size())
	moves.append_array(PackedFloat64Array([x, y, vx, vy, hit, wary, t0, t1, w, turn, kind, 1.0 if near else 0.0]))


func _circle(x: float, y: float, hit: float, wary: float, t0: float, t1: float, w: float, what: float) -> void:
	_circ.append_array(PackedFloat64Array([x, y, hit, wary, t0, t1, w, what]))


func _ray(x: float, y: float, dx: float, dy: float, length: float, hit: float, wary: float, t0: float, t1: float,
		w: float) -> void:
	_rays.append_array(PackedFloat64Array([x, y, dx, dy, length, hit, wary, t0, t1, w]))


func _ring(x: float, y: float, r: float, grow: float, end: float, hit: float, wary: float, t0: float, w: float) -> void:
	if grow > 0.0 and r < end:
		_rings.append_array(PackedFloat64Array([x, y, r, grow, end, hit, wary, t0, w]))


func _lanes(lanes: PackedFloat64Array, wait: float) -> void:
	var t: float = maxf(0.0, wait)
	for i: int in range(0, lanes.size() - 4, 5):
		_ray(lanes[i], lanes[i + 1], lanes[i + 2], lanes[i + 3], lanes[i + 4], 46.0, 60.0, maxf(0.0, t - 0.1), t + 1.4, 1.8)


func _gather() -> void:
	var f: Fight = _f
	var hx: float = _h.x
	var hy: float = _h.y
	var me: int = -(f.heroes.find(_h) + 1)
	_speed = _h.stats.get_stat("speed")
	_ring_ev = f.ev if f.ev != null and f.ev.id == "encircle" and f.ev.phase == "active" else null
	_reach = _speed * HORIZON + (_wind * HORIZON if f.gust_on else 0.0)
	for a: Attack in f.attacks:
		if a.side == Attack.Side.FOE and a.shape == Attack.Shape.AREA and not a.ended and a.life > 0.0:
			_reach += a.pull * HORIZON
	for a: Attack in f.attacks:
		if a.ended or a.side != Attack.Side.FOE or a.hit.has(me):
			continue
		var dx: float = a.x - hx
		var dy: float = a.y - hy
		var d2: float = dx * dx + dy * dy
		match a.shape:
			Attack.Shape.SHOT:
				# One flying away from the hero is left out.
				if a.life <= 0.0 or d2 > 518400.0 or (d2 > 4096.0 and dx * a.vx + dy * a.vy > 0.0):
					continue
				_move(a.x, a.y, a.vx, a.vy, a.r + 2.0, a.r + 16.0, a.delay, a.delay + minf(a.life, 1.15), 1.7, 0.0, Kind.FAST)
			Attack.Shape.STORM:
				var far: float = a.r + 260.0
				if a.life <= 0.0 or d2 > far * far:
					continue
				var sx: float = hx - _h.storm_x
				var sy: float = hy - _h.storm_y
				var rooted: bool = sx * sx + sy * sy < 6400.0 and f.time() - _h.storm_t < 20.0
				_circle(a.x, a.y, a.r + 4.0, a.r + 20.0, a.life, a.life + 0.05, 2.8 if rooted else 2.2, 1.0)
			Attack.Shape.RING:
				var far: float = a.max_r + 180.0
				if d2 <= far * far:
					_ring(a.x, a.y, a.r, a.grow, a.max_r, a.band + 2.0, a.band + 20.0, maxf(0.0, a.delay), 2.3)
			Attack.Shape.AREA:
				var far: float = a.r + 220.0
				if a.life <= 0.0 or d2 > far * far:
					continue
				var core: float = a.core if a.core > 0.0 else a.r
				_circle(a.x, a.y, core + 8.0, core + 30.0, 0.0, minf(a.life, 1.2), 1.9, 2.0)
				_pulls.append_array(PackedFloat64Array([a.x, a.y, a.pull, a.r, a.pull_rim, minf(a.life, 1.2)]))
			Attack.Shape.SPOKES:
				var far: float = a.length + 180.0
				if d2 > far * far:
					continue
				var t0: float = maxf(0.0, a.delay)
				for j: int in a.n:
					var ang: float = a.angle + j * TAU / a.n
					_ray(a.x, a.y, DetMathV8.cos_v8(ang), DetMathV8.sin_v8(ang), a.length, a.width + 12.0, a.width + 32.0,
							t0, t0 + maxf(0.05, a.life), 2.2)
	var frenzy: float = _moon if f.moon else 1.0
	for e: Foe in f.foes:
		if not e.dead and not e.gone:
			_foe(e, e.x - hx, e.y - hy, 1.0 if e.boss else frenzy)
	if f.ev != null and not f.ev.lanes.is_empty():
		_lanes(f.ev.lanes, f.ev.lane_t)
	_solid = false
	if f.terrain.on:
		for s: Terrain.Solid in f.terrain.solids:
			var far: float = _reach + _dash_len + s.r + 40.0
			if (s.x - hx) * (s.x - hx) + (s.y - hy) * (s.y - hy) < far * far:
				_solid = true
				break
	_straight = not _solid and not f.gust_on and _pulls.is_empty()


func _foe(e: Foe, dx: float, dy: float, frenzy: float) -> void:
	var ai: int = e.kind.ai_id
	var d2: float = dx * dx + dy * dy
	var far: float = 720.0 if ai == FightData.Ai.RIDER or ai == FightData.Ai.RIVAL or e.boss else 420.0
	if e.boss:
		_bosses.append(e)
		if e.wind > 0.0 and not e.spec.is_empty():
			_wind_up(e)
	if ai == FightData.Ai.THIEF or d2 > far * far:
		return
	var d: float = maxf(sqrt(d2), 0.001)
	if ai != FightData.Ai.RIDER and d < 360.0:
		if _crowd.size() < MAX_CROWD * 2:
			_crowd.append(e.x)
			_crowd.append(e.y)
		if d < 195.0:
			_near_foes += 1
		_closest = minf(_closest, d - e.r - 14.0)
	var t0: float = 0.0
	var pace: float = frenzy
	if e.statuses.has("stun"):
		pace = 0.0
		t0 = e.statuses.left("stun")
		if t0 > HORIZON:
			return
	elif e.statuses.has("slow"):
		pace *= _slow
	if (_rival_dmg if ai == FightData.Ai.RIVAL and e.phase == Foe.Duel.DASH else e.dmg) <= 0.0:
		return
	var hit: float = e.r + 16.0
	var wary: float = e.r + 36.0
	# Toward the hero at its own speed, unless its kind says otherwise.
	var ux: float = -dx / d
	var uy: float = -dy / d
	var vx: float = ux * e.speed * pace
	var vy: float = uy * e.speed * pace
	var turn: float = e.speed * pace * 0.35
	var t1: float = HORIZON
	var w: float = 1.9 if e.boss else (1.5 if e.elite else 1.15)
	var kind: int = Kind.WALK
	if ai == FightData.Ai.RIDER:
		vx = e.lane_dx * e.speed * pace
		vy = e.lane_dy * e.speed * pace
		if d > wary + 30.0 and dx * vx + dy * vy > 0.0:
			return
		turn = 0.0
		t1 = minf(e.life, 1.15)
		w = 1.65
		kind = Kind.FAST
	elif ai == FightData.Ai.RIVAL and e.phase != Foe.Duel.CHASE:
		turn = 0.0
		vx = 0.0
		vy = 0.0
		if e.phase == Foe.Duel.DASH:
			vx = e.aim_x * _rival_dash * pace
			vy = e.aim_y * _rival_dash * pace
			t1 = minf(e.phase_t, 0.6)
			w = 2.1
			kind = Kind.FAST
		elif e.phase == Foe.Duel.AIM:
			_ray(e.x, e.y, e.aim_x, e.aim_y, _rival_dash * _rival_secs + 20.0, e.r + 18.0, e.r + 38.0,
					maxf(0.0, e.phase_t - 0.05), e.phase_t + _rival_secs, 2.1)
			w = 1.3
	elif e.boss and e.wind > 0.0:
		vx = 0.0
		vy = 0.0
		turn = 0.0
	elif e.boss and e.charging and e.charge > _charge_rest:
		vx = e.cvx * _charge_speed * pace
		vy = e.cvy * _charge_speed * pace
		turn = 0.0
		t1 = minf(e.charge - _charge_rest, 0.5)
		w = 2.2
		kind = Kind.FAST
	elif e.boss:
		# About to charge: keep room to step aside, and at the last moment expect the charge itself.
		if ai == FightData.Ai.MASTER and e.charge < 0.75:
			wary = maxf(wary, e.r + 135.0)
			w = 1.8
			if e.charge < 0.14:
				var at: float = maxf(0.0, e.charge)
				_move(e.x, e.y, ux * _charge_speed * pace, uy * _charge_speed * pace, hit, e.r + 50.0, at, at + _charge_for,
						2.2, 0.0, Kind.FAST)
	elif ai == FightData.Ai.ARCHER:
		var toward: float = 1.0 if d > _far else (-_back if d < _archer_near else 0.0)
		vx *= toward
		vy *= toward
		turn = 0.0
		if pace > 0.0 and e.cd < 0.35 and d < _arrow_range:
			var at: float = maxf(0.0, e.cd)
			_move(e.x, e.y, ux * _arrow, uy * _arrow, 18.0, 32.0, at, minf(at + 1.1, 1.2), 1.45, 0.0, Kind.EXPECTED)
	elif ai == FightData.Ai.WARDEN and e.ringed and _f.ev != null:
		var ring: StageEvent = _f.ev
		var rx: float = ring.cx + DetMathV8.cos_v8(e.ring_a) * ring.ring_r - e.x
		var ry: float = ring.cy + DetMathV8.sin_v8(e.ring_a) * ring.ring_r - e.y
		var rd: float = sqrt(rx * rx + ry * ry)
		var v: float = maxf(e.speed, 130.0) * pace
		vx = rx / rd * v if rd > 1.0 else 0.0
		vy = ry / rd * v if rd > 1.0 else 0.0
		turn = 20.0
	# A push fades fast: about a third of it over the look-ahead.
	_move(e.x, e.y, vx + e.kx * 0.32, vy + e.ky * 0.32, hit, wary, t0, t1, w, turn, kind)


# A master's wind-up: what its move will do when it lets go.
func _wind_up(e: Foe) -> void:
	var name: String = str(e.spec.get("attack", "volley"))
	var m: Dictionary = _f.data.moves[name]
	var t: float = maxf(0.0, e.wind)
	match name:
		"volley":
			var side: int = int(FightData.num(m, "side"))
			var v: float = FightData.num(m, "speed")
			for i: int in range(-side, side + 1):
				var a: float = e.move_a + i * FightData.num(m, "spread")
				_move(e.x, e.y, DetMathV8.cos_v8(a) * v, DetMathV8.sin_v8(a) * v, 18.0, 32.0, t, minf(t + 1.3, 1.6), 1.65, 0.0,
						Kind.EXPECTED)
		"quake":
			var band: float = FightData.num(m, "band")
			_ring(e.x, e.y, e.r, FightData.num(m, "speed"), FightData.num(m, "max"), band + 2.0, band + 18.0, t, 1.7)
		"blink":
			_circle(e.move_x, e.move_y, e.r + 22.0, e.r + 48.0, maxf(0.0, t - 0.1), t + 0.5, 2.0, 0.0)
			var n: int = int(FightData.num(m, "n"))
			var v: float = FightData.num(m, "speed")
			for i: int in n:
				var a: float = i * TAU / n
				_move(e.move_x, e.move_y, DetMathV8.cos_v8(a) * v, DetMathV8.sin_v8(a) * v, 18.0, 30.0, t, minf(t + 1.2, 1.5),
						1.45, 0.0, Kind.EXPECTED)
		"whirl":
			_circle(e.move_x, e.move_y, FightData.num(m, "core") + 8.0, FightData.num(m, "r") + 5.0, t,
					t + FightData.num(m, "life"), 1.8, 0.0)
		"cross":
			var n: int = int(FightData.num(m, "n"))
			var wide: float = FightData.num(m, "w")
			for k: int in 2:
				var at: float = t + k * FightData.num(m, "then")
				for j: int in n:
					var a: float = e.move_a + k * PI / 4.0 + j * TAU / n
					_ray(e.move_x, e.move_y, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a), FightData.num(m, "len"),
							wide + (12.0 if k == 0 else 10.0), wide + (32.0 if k == 0 else 26.0), at, at + FightData.num(m, "life"),
							2.2 if k == 0 else 0.9)
		"cavalry":
			_lanes(e.lanes, t)


# ---------- a way and what it costs ----------

# The way walked at (vx, vy) over TIMES, into _p, with the wind, the whirlpools' pull and the solids. Returns how far
# the solids pushed it back.
func _walk(vx: float, vy: float) -> float:
	var cx: float = _h.x
	var cy: float = _h.y
	_p[0] = cx
	_p[1] = cy
	if _straight:
		for s: int in range(1, SEGS + 1):
			_p[s * 2] = cx + vx * TIMES[s]
			_p[s * 2 + 1] = cy + vy * TIMES[s]
		return 0.0
	var ter: Terrain = _f.terrain
	var blocked: float = 0.0
	for s: int in SEGS:
		var t0: float = TIMES[s]
		var dt: float = TIMES[s + 1] - t0
		var nx: float = cx + vx * dt
		var ny: float = cy + vy * dt
		if _f.gust_on and t0 < _f.gust_t:
			var g: float = _wind * minf(dt, _f.gust_t - t0)
			nx += _f.gust_dx * g
			ny += _f.gust_dy * g
		for j: int in range(0, _pulls.size(), 6):
			if t0 >= _pulls[j + 5]:
				continue
			var wx: float = _pulls[j] - cx
			var wy: float = _pulls[j + 1] - cy
			var wd: float = sqrt(wx * wx + wy * wy)
			if wd < _pulls[j + 3] and wd > 0.5:
				var k: float = minf(wd, _pulls[j + 2] * dt * (_pulls[j + 4] + (1.0 - _pulls[j + 4]) * (1.0 - wd / _pulls[j + 3])))
				nx += wx / wd * k
				ny += wy / wd * k
		if _solid and ter.push(nx, ny, ter.hero_r()) != null:
			blocked += sqrt((ter.px - nx) * (ter.px - nx) + (ter.py - ny) * (ter.py - ny))
			nx = ter.px
			ny = ter.py
		cx = nx
		cy = ny
		_p[s * 2 + 2] = cx
		_p[s * 2 + 3] = cy
	return blocked


# Where the way _p is at time t.
func _at(t: float) -> Vector2:
	if t >= HORIZON:
		return Vector2(_p[SEGS * 2], _p[SEGS * 2 + 1])
	var s: int = 0
	while s < SEGS - 1 and t > TIMES[s + 1]:
		s += 1
	var u: float = maxf(0.0, t - TIMES[s]) / (TIMES[s + 1] - TIMES[s])
	return Vector2(_p[s * 2] + (_p[s * 2 + 2] - _p[s * 2]) * u, _p[s * 2 + 1] + (_p[s * 2 + 3] - _p[s * 2 + 1]) * u)


# What the way _p costs: _threat, and the part of it that strikes at once (_hit_soon; _storm_soon for a burst the hero
# cannot walk out of). Given up once the threat is over most.
func _weigh(most: float = INF) -> void:
	_threat = 0.0
	_hit_soon = 0.0
	_storm_soon = 0.0
	_weigh_moves(most)
	if _threat > most:
		return
	if not _circ.is_empty():
		_weigh_circles()
	if not _rays.is_empty():
		_weigh_rays()
	if not _rings.is_empty():
		_weigh_rings()


# The moving circles: the nearest approach within each piece of the way. This is the heavy part (every foe near, for
# 25 ways a step), so nothing in it is a call.
func _weigh_moves(most: float) -> void:
	var m: PackedFloat64Array = moves
	var p: PackedFloat64Array = _p
	var x0: float = p[0]
	var y0: float = p[1]
	var wvx: float = (p[SEGS * 2] - x0) / HORIZON
	var wvy: float = (p[SEGS * 2 + 1] - y0) / HORIZON
	var threat: float = 0.0
	var soon: float = 0.0
	for i: int in _near:
		var vx: float = m[i + 2]
		var vy: float = m[i + 3]
		var hit: float = m[i + 4]
		var wary: float = m[i + 5]
		var from: float = m[i + 6]
		var to: float = m[i + 7]
		var turn: float = m[i + 9]
		var ox: float = m[i] - vx * from
		var oy: float = m[i + 1] - vy * from
		if _straight:
			# One look at the whole way: most threats never come near it.
			var qx: float = wvx - vx
			var qy: float = wvy - vy
			var gx: float = x0 - ox + qx * from
			var gy: float = y0 - oy + qy * from
			var qq: float = qx * qx + qy * qy
			if qq > 1e-6:
				var k: float = -(gx * qx + gy * qy) / qq
				var last: float = (to if to < HORIZON else HORIZON) - from
				k = 0.0 if k < 0.0 else (last if k > last else k)
				gx += qx * k
				gy += qy * k
			var wide: float = hit + turn * 0.45 + 16.0
			if wary > wide:
				wide = wary
			if gx * gx + gy * gy >= wide * wide:
				continue
		var w: float = m[i + 8]
		var worst: float = 0.0
		for s: int in SEGS:
			var t0: float = TIMES[s]
			var t1: float = TIMES[s + 1]
			if t1 <= from or t0 >= to:
				continue
			var a: float = t0 if t0 > from else from
			var b: float = t1 if t1 < to else to
			var px: float = p[s * 2]
			var py: float = p[s * 2 + 1]
			var sx: float = (p[s * 2 + 2] - px) / (t1 - t0)
			var sy: float = (p[s * 2 + 3] - py) / (t1 - t0)
			var rx: float = px + sx * (a - t0) - ox - vx * a
			var ry: float = py + sy * (a - t0) - oy - vy * a
			var rvx: float = sx - vx
			var rvy: float = sy - vy
			var vv: float = rvx * rvx + rvy * rvy
			var u: float = 0.0
			if vv > 1e-6:
				u = -(rx * rvx + ry * rvy) / vv
				u = 0.0 if u < 0.0 else (b - a if u > b - a else u)
			rx += rvx * u
			ry += rvy * u
			var t: float = a + u
			var r: float = hit + turn * (t if t < 0.45 else 0.45)
			var pad: float = wary if wary > r + 10.0 else r + 16.0
			var d2: float = rx * rx + ry * ry
			if d2 >= pad * pad:
				continue
			var d: float = sqrt(d2)
			var pen: float
			if d < r:
				pen = w * (1800.0 + (r - d) * 48.0) / (0.10 + t)
				if t <= 0.16:
					soon += pen
			else:
				var k: float = (pad - d) / (pad - r)
				pen = w * 260.0 * k * k / (0.14 + t)
			if pen > worst:
				worst = pen
		threat += worst
		if threat > most:
			break
	_threat += threat
	_hit_soon += soon


func _weigh_circles() -> void:
	var c: PackedFloat64Array = _circ
	for i: int in range(0, c.size(), 8):
		var x: float = c[i]
		var y: float = c[i + 1]
		var hit: float = c[i + 2]
		var wary: float = c[i + 3]
		var from: float = c[i + 4]
		var w: float = c[i + 6]
		if c[i + 7] == 1.0:
			# A storm's burst: where the hero is when it lands, and whether it could still walk out after the look-ahead.
			var t: float = minf(from, HORIZON)
			var at: Vector2 = _at(t)
			var d: float = sqrt((at.x - x) * (at.x - x) + (at.y - y) * (at.y - y))
			var need: float = hit - d
			var can: float = _speed * maxf(0.0, from - t - 0.05)
			if need > can:
				var pen: float = w * (2400.0 + (need - can) * 55.0) / (0.10 + from)
				_threat += pen
				var d0: float = sqrt((_h.x - x) * (_h.x - x) + (_h.y - y) * (_h.y - y))
				if from <= 0.18 and hit - d0 > _speed * maxf(0.0, from - 0.03):
					_storm_soon += pen
			elif d < wary:
				var k: float = (wary - d) / wary
				_threat += w * (340.0 * k + 700.0 * k * k) / (0.20 + from)
			continue
		var to: float = c[i + 5]
		var pull_r: float = 0.0
		if c[i + 7] == 2.0:
			for j: int in range(0, _pulls.size(), 6):
				if _pulls[j] == x and _pulls[j + 1] == y:
					pull_r = _pulls[j + 3]
		var worst: float = 0.0
		for s: int in SEGS:
			var t0: float = TIMES[s]
			var t1: float = TIMES[s + 1]
			if t1 <= from or t0 >= to:
				continue
			var a: float = maxf(t0, from)
			var span: float = minf(t1, to) - a
			var sx: float = (_p[s * 2 + 2] - _p[s * 2]) / (t1 - t0)
			var sy: float = (_p[s * 2 + 3] - _p[s * 2 + 1]) / (t1 - t0)
			var rx: float = _p[s * 2] + sx * (a - t0) - x
			var ry: float = _p[s * 2 + 1] + sy * (a - t0) - y
			var vv: float = sx * sx + sy * sy
			var u: float = clampf(-(rx * sx + ry * sy) / vv, 0.0, span) if vv > 1e-6 else 0.0
			rx += sx * u
			ry += sy * u
			var d: float = sqrt(rx * rx + ry * ry)
			var t: float = a + u
			var pen: float = 0.0
			if d < hit:
				pen = w * (2000.0 + (hit - d) * 48.0) / (0.10 + t)
				if t <= 0.16:
					_hit_soon += pen
			elif d < wary:
				var k: float = (wary - d) / (wary - hit)
				pen = w * 260.0 * k * k / (0.14 + t)
			elif d < pull_r:
				var k: float = (pull_r - d) / (pull_r - wary + 1.0)
				pen = 70.0 * k * k
			worst = maxf(worst, pen)
		_threat += worst


func _weigh_rays() -> void:
	var r: PackedFloat64Array = _rays
	for i: int in range(0, r.size(), 10):
		var dx: float = r[i + 2]
		var dy: float = r[i + 3]
		var hit: float = r[i + 5]
		var wary: float = r[i + 6]
		var from: float = r[i + 7]
		var end: float = minf(r[i + 8], HORIZON)
		var w: float = r[i + 9]
		var first: float = minf(from, HORIZON)
		var worst: float = 0.0
		for k: int in (1 if from >= HORIZON else 3):
			var t: float = first if k == 0 else (minf(HORIZON, (first + end) * 0.5) if k == 1 else end)
			var at: Vector2 = _at(t)
			var rx: float = at.x - r[i]
			var ry: float = at.y - r[i + 1]
			var along: float = rx * dx + ry * dy
			if along < -24.0 or along > r[i + 4] + 24.0:
				continue
			var off: float = absf(ry * dx - rx * dy)
			if off >= wary:
				continue
			var when: float = maxf(t, from)
			var pen: float
			if off < hit:
				var need: float = hit - off
				var can: float = _speed * maxf(0.0, from - t - 0.06)
				if need > can:
					pen = w * (2100.0 + (need - can) * 46.0) / (0.10 + when)
					if from <= 0.16 and t <= 0.16:
						_hit_soon += pen
				else:
					var q: float = need / hit
					pen = w * (300.0 * q + 520.0 * q * q) / (0.22 + when)
			else:
				var q: float = (wary - off) / (wary - hit)
				pen = w * 280.0 * q * q / (0.16 + when)
			worst = maxf(worst, pen)
		_threat += worst


func _weigh_rings() -> void:
	var g: PackedFloat64Array = _rings
	for i: int in range(0, g.size(), 9):
		var hit: float = g[i + 5]
		var wary: float = g[i + 6]
		var from: float = g[i + 7]
		var w: float = g[i + 8]
		var end: float = from + (g[i + 4] - g[i + 2]) / g[i + 3]
		var worst: float = 0.0
		for s: int in SEGS:
			if TIMES[s + 1] <= from or TIMES[s] >= end:
				continue
			var a: float = maxf(TIMES[s], from)
			var b: float = minf(TIMES[s + 1], end)
			for k: int in 3:
				var t: float = a + (b - a) * 0.5 * k
				var front: float = g[i + 2] + g[i + 3] * (t - from)
				if front >= g[i + 4]:
					continue
				var at: Vector2 = _at(t)
				var rx: float = at.x - g[i]
				var ry: float = at.y - g[i + 1]
				var off: float = absf(sqrt(rx * rx + ry * ry) - front)
				var pen: float = 0.0
				if off < hit:
					pen = w * (2300.0 + (hit - off) * 52.0) / (0.10 + t)
					if t <= 0.15:
						_hit_soon += pen
				elif off < wary:
					var q: float = (wary - off) / (wary - hit)
					pen = w * 240.0 * q * q / (0.14 + t)
				worst = maxf(worst, pen)
		_threat += worst


# How crowded (x, y) is; inside an encirclement, less the nearer it is to the way out.
func _space(x: float, y: float) -> float:
	var c: PackedFloat64Array = _crowd
	var sum: float = 0.0
	for i: int in range(0, c.size(), 2):
		var dx: float = x - c[i]
		var dy: float = y - c[i + 1]
		sum += 14400.0 / (14400.0 + dx * dx + dy * dy)
	if _ring_ev != null:
		var ax: float = _h.x - _ring_ev.cx
		var ay: float = _h.y - _ring_ev.cy
		var now: float = sqrt(ax * ax + ay * ay)
		if now < _ring_ev.ring_r + 55.0:
			ax = x - _ring_ev.cx
			ay = y - _ring_ev.cy
			sum -= (sqrt(ax * ax + ay * ay) - now) * 0.025
	return sum


# ---------- Wind Step ----------

# A Wind Step along (dx, dy): how bad the place is where it ends, once its moment of not being hurt is over.
func _landing(dx: float, dy: float) -> float:
	var cx: float = _h.x
	var cy: float = _h.y
	var blocked: float = 0.0
	if _solid:
		var ter: Terrain = _f.terrain
		for k: int in 6:
			var nx: float = cx + dx * _dash_len / 6.0
			var ny: float = cy + dy * _dash_len / 6.0
			ter.push(nx, ny, ter.hero_r())
			cx = ter.px
			cy = ter.py
			blocked += sqrt((cx - nx) * (cx - nx) + (cy - ny) * (cy - ny))
	else:
		cx += dx * _dash_len
		cy += dy * _dash_len
	var score: float = blocked * 12.0 + _space(cx, cy) * 45.0
	const LAND: float = 0.32
	for i: int in _near:
		var from: float = moves[i + 6]
		if LAND < from or LAND > moves[i + 7]:
			continue
		var mx: float = cx - moves[i] - moves[i + 2] * (LAND - from)
		var my: float = cy - moves[i + 1] - moves[i + 3] * (LAND - from)
		var d: float = sqrt(mx * mx + my * my)
		var safe: float = moves[i + 5] + 16.0
		if d < moves[i + 4]:
			score += 3000.0 * moves[i + 8]
		elif d < safe:
			score += 400.0 * moves[i + 8] * (safe - d) / (safe - moves[i + 4])
	for i: int in range(0, _circ.size(), 8):
		var d: float = sqrt((cx - _circ[i]) * (cx - _circ[i]) + (cy - _circ[i + 1]) * (cy - _circ[i + 1]))
		if d >= _circ[i + 3]:
			continue
		if _circ[i + 7] == 1.0:
			if _circ[i + 4] > 0.26:
				score += 2200.0 * _circ[i + 6] * (_circ[i + 3] - d) / _circ[i + 3]
		elif LAND >= _circ[i + 4] and LAND <= _circ[i + 5]:
			score += (2400.0 if d < _circ[i + 2] else 400.0) * _circ[i + 6]
	for i: int in range(0, _rays.size(), 10):
		if _rays[i + 8] < 0.24:
			continue
		var rx: float = cx - _rays[i]
		var ry: float = cy - _rays[i + 1]
		var along: float = rx * _rays[i + 2] + ry * _rays[i + 3]
		var off: float = absf(ry * _rays[i + 2] - rx * _rays[i + 3])
		if along > -24.0 and along < _rays[i + 4] + 24.0 and off < _rays[i + 6]:
			score += (2200.0 if off < _rays[i + 5] else 350.0) * _rays[i + 9]
	for i: int in range(0, _rings.size(), 9):
		var d: float = sqrt((cx - _rings[i]) * (cx - _rings[i]) + (cy - _rings[i + 1]) * (cy - _rings[i + 1]))
		for t: float in [0.33, 0.44]:
			var front: float = _rings[i + 2] + _rings[i + 3] * (t - _rings[i + 7])
			var off: float = absf(d - front)
			if t >= _rings[i + 7] and front < _rings[i + 4] and off < _rings[i + 6]:
				score += (2400.0 if off < _rings[i + 5] else 400.0) * _rings[i + 8]
	# Not into a master's arms.
	for e: Foe in _bosses:
		var want: float = e.r + 145.0
		score += maxf(0.0, want - sqrt((cx - e.x) * (cx - e.x) + (cy - e.y) * (cy - e.y))) * 8.0
	return score


# The front of a quake ring is about to pass and cannot be outwalked: a Wind Step lets it pass through.
func _through_quake() -> bool:
	if _h.charges <= 0 or _h.inv > 0.05:
		return false
	for i: int in range(0, _rings.size(), 9):
		if _rings[i + 7] > 0.0:
			continue
		var dx: float = _h.x - _rings[i]
		var dy: float = _h.y - _rings[i + 1]
		var d: float = sqrt(dx * dx + dy * dy)
		var gap: float = d - _rings[i + 2]
		if d >= _rings[i + 4] - 14.0 or gap <= -8.0 or gap >= 48.0:
			continue
		if d + _speed * maxf(0.0, gap) / _rings[i + 3] >= _rings[i + 4] + 18.0:
			continue
		var ix: float = -dx / d if d > 1.0 else 1.0
		var iy: float = -dy / d if d > 1.0 else 0.0
		var best: float = INF
		var bx: float = 0.0
		var by: float = 0.0
		for k: int in DASH_DIRS:
			var x: float = _dash_dirs[k * 2]
			var y: float = _dash_dirs[k * 2 + 1]
			# Inward or along the front: outward it catches up once the moment is over.
			var inward: float = x * ix + y * iy
			var s: float = _landing(x, y) + (-inward * 650.0 if inward < -0.1 else 0.0) - minf(0.35, maxf(0.0, inward)) * 120.0
			if s < best:
				best = s
				bx = x
				by = y
		_press(bx, by)
		return true
	return false


# Wind Step to the safest landing, leaning to the player's way (a unit vector, or 0, 0).
func _escape(mx: float, my: float) -> void:
	var best: float = INF
	var bx: float = 0.0
	var by: float = 0.0
	for k: int in DASH_DIRS:
		var x: float = _dash_dirs[k * 2]
		var y: float = _dash_dirs[k * 2 + 1]
		var s: float = _landing(x, y) - (x * mx + y * my) * 35.0
		if s < best:
			best = s
			bx = x
			by = y
	_press(bx, by)
