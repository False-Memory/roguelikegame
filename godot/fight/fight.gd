class_name Fight
extends RefCounted
## A whole fight with no screen, no input device and no clock of its own: the view calls step() 60 times a second,
## passes what the players ask through set_move(), and reads heroes, foes and events. It never writes to the fight.
## Randomness comes from one seeded stream (rng), time from the step count. Same seed and same inputs, same fight.
##
## This first slice: heroes move, foes enter at the edge of the fight's fixed view (1280 x 720 world units, the same
## on every screen), chase the nearest hero, push each other apart, hurt by touch; the spawn director sends
## ordinary foes, elites and the master. Not yet: attacks and weapons, the foes' own ways of moving (archer,
## rider, warden, thief, rival and the master's attacks all chase for now), drops, events, storms, terrain.
## The numbers are in data/fight/; the JavaScript original is runDirector, spawn, runMoveFoes and hurt in
## src/fight/game.js on main.

var data: FightData
var rng: RngStream
var stage: FightData.StageRules
var stage_index: int = 0
## Tribulation level, 0 to 10.
var peril: int = 0
var steps: int = 0
## Seconds per step.
var dt: float = 0.0
var heroes: Array[FightHero] = []
var foes: Array[Foe] = []
## The stage's master once it has arrived, else null.
var master: Foe = null
## Rules of this fight that modes and vows change through modifiers: foe_hp, foe_speed, foe_dmg, master_hp,
## master_dmg, spawn_rate, elite_rate (all 1 at first) and hurt (what touch damage to a hero is multiplied by).
var world: StatSheet
var kills: int = 0
var spawned: int = 0
## "" while it goes on, then "won" or "lost".
var result: String = ""
## What happened in the last step, for the view and sound: {type, foe, hero, amount}. Cleared at each step.
var events: Array[Dictionary] = []

var _hz: float = 60.0
var _spawn_in: float = 0.0
var _next_elite: float = 0.0
var _master_at: float = 0.0
var _vanish_at: float = 0.0
var _cell: float = 64.0
var _view_w: float = 0.0
var _view_h: float = 0.0
var _hero_r: float = 0.0
var _cells: Dictionary = {}


## world_mods change the fight's own rules (see world) before anything reads them, as a vow or the Ascent would.
func _init(seed32: int, stage_i: int = 0, peril_n: int = 0, hero_mods: Array = [], world_mods: Array = []) -> void:
	data = FightData.shared()
	rng = RngStream.new(seed32)
	stage_index = stage_i
	stage = data.stages[stage_i]
	peril = peril_n
	_hz = data.rule("steps_per_second")
	dt = 1.0 / _hz
	_view_w = data.rule("view_w")
	_view_h = data.rule("view_h")
	_hero_r = data.hero.get("r", 14.0)
	world = StatSheet.new({"foe_hp": 1.0, "foe_speed": 1.0, "foe_dmg": 1.0, "master_hp": 1.0, "master_dmg": 1.0,
		"spawn_rate": 1.0, "elite_rate": 1.0, "hurt": stage.dmg * _power(data.rule("peril_dmg"), peril)})
	world.apply(world_mods, "start")
	var h: FightHero = FightHero.new()
	h.stats = StatSheet.new(data.hero)
	h.stats.apply(hero_mods, "start")
	h.hp = h.stats.get_stat("max")
	h.lives = int(h.stats.get_stat("lives"))
	heroes.append(h)
	_next_elite = data.rule("elite_first") / world.get_stat("elite_rate")
	_master_at = data.rule("run_length")
	_vanish_at = sqrt(_view_w * _view_w + _view_h * _view_h) * data.rule("vanish_view") + data.rule("vanish_extra")
	# Separation looks at the 3 x 3 cells around a foe, so a cell is as wide as the widest pair of foes can reach.
	var big: float = 0.0
	for k: FightData.FoeKind in data.kinds.values():
		big = maxf(big, k.r * (1.0 if k.boss else data.rule("elite_r")))
	# Foes are filed in their cell before the pushes start and not filed again when pushed: the margin covers that.
	_cell = ceilf(big * 2.0 + data.rule("separate_margin"))
	# Every fight opens with six bandits just inside the view, three on each side.
	var opening: Array = data.rules.get("opening_angles", [])
	for v: Variant in opening:
		var a: float = v
		spawn("bandit", false, a, true)
		spawn("bandit", false, PI + a, true)


func time() -> float:
	return float(steps) / _hz


func set_move(hero_i: int, x: float, y: float) -> void:
	heroes[hero_i].want_x = x
	heroes[hero_i].want_y = y


func step() -> void:
	if result != "":
		return
	events.clear()
	steps += 1
	var t: float = time()
	_direct(t)
	for h: FightHero in heroes:
		_move_hero(h)
	_move_foes()
	_separate()
	_touch()
	_sweep()
	if master != null and master.dead and not master.gone:
		result = "won"
		_emit("won")
	elif not _any_hero_alive():
		result = "lost"
		_emit("lost")


## Damage to a foe. Returns the health it really lost. (The one damage call grows here: crits, marks, sources.)
func strike(e: Foe, amount: float, source: String = "other") -> float:
	if e.dead or not (amount > 0.0):
		return 0.0
	var dealt: float = minf(amount, e.hp)
	e.hp -= amount
	if e.hp <= 0.0:
		e.hp = 0.0
		e.dead = true
		kills += 1
		_emit("kill", e, null, dealt, source)
	return dealt


## Puts a foe in the fight. kind "" picks one the way the director does. Without at_x/at_y it enters just outside
## the fixed view around the first hero, along angle (random when NAN); near: just inside the view's edge.
## Returns null when the fight is full and nobody can be culled to make room.
func spawn(kind_name: String = "", elite: bool = false, angle: float = NAN, near: bool = false,
		at_x: float = NAN, at_y: float = NAN) -> Foe:
	if foes.size() >= int(data.rule("foe_cap")) and not _cull():
		return null
	var t: float = time()
	if kind_name == "":
		kind_name = _pick_kind(t)
	var k: FightData.FoeKind = data.kind(kind_name)
	if k == null:
		return null
	var x: float = at_x
	var y: float = at_y
	if is_nan(at_x) or is_nan(at_y):
		var a: float = angle if not is_nan(angle) else rng.next() * TAU
		var ux: float = DetMathV8.cos_v8(a)
		var uy: float = DetMathV8.sin_v8(a)
		var edge: float = minf(_view_w / 2.0 / absf(ux), _view_h / 2.0 / absf(uy))
		var d: float = edge * data.rule("near_edge") if near else edge + data.rule("spawn_margin")
		x = heroes[0].x + ux * d
		y = heroes[0].y + uy * d
	var g: float = minf(t, data.rule("run_length"))
	var hp: float
	if k.boss:
		hp = k.hp * stage.hp * _power(data.rule("peril_master_hp"), peril) * world.get_stat("master_hp")
	else:
		hp = (k.hp * (1.0 if k.fixed else 1.0 + g / data.rule("growth_hp_secs")) * stage.hp
			* _power(data.rule("peril_hp"), peril) * (data.rule("elite_hp") if elite else 1.0) * world.get_stat("foe_hp"))
	var e: Foe = Foe.new()
	e.kind = k
	e.elite = elite
	e.boss = k.boss
	e.x = x
	e.y = y
	e.r = k.r * (data.rule("elite_r") if elite else 1.0)
	e.hp = maxf(1.0, JsNum.math_ceil(hp))
	e.max_hp = e.hp
	e.speed = ((k.speed + g * k.growth) * (data.rule("elite_speed") if elite else 1.0) * stage.speed
		* (1.0 if k.boss else world.get_stat("foe_speed")))
	# foe_dmg and master_dmg are applied at the touch, so a change mid-fight reaches every foe.
	e.dmg = k.dmg if k.boss else k.dmg * (data.rule("elite_dmg") if elite else 1.0) * _ramp(t)
	e.statuses = StatusList.new(data.status_on_master if k.boss else {})
	spawned += 1
	e.id = spawned
	foes.append(e)
	_emit("spawn", e)
	if elite:
		_emit("elite", e)
	return e


## Touch damage is halved at 0:00 and grows to full at 1:30, so the opening is gentle.
func _ramp(t: float) -> float:
	var from: float = data.rule("ramp_from")
	return from + (1.0 - from) * minf(1.0, t / data.rule("ramp_secs"))


func _pick_kind(t: float) -> String:
	var roll: float = rng.next()
	var m: PackedFloat64Array = stage.mix
	if t > data.rule("guard_after") and roll < m[0]:
		return "guard"
	if t > stage.archer_after and roll < m[0] + m[1]:
		return "archer"
	if t > data.rule("scout_after") and roll > 1.0 - m[2]:
		return "scout"
	return "bandit"


## The spawn director: the master at the end of the stage's time, elites on their own timer, and ordinary foes
## faster and faster, two at a time once the first minute is behind.
func _direct(t: float) -> void:
	# Tried every step until there is room for the master.
	if t >= _master_at and master == null:
		master = spawn("master", false, 0.0)
		if master != null:
			_emit("master", master)
	if master == null and t >= _next_elite:
		_next_elite += (maxf(data.rule("elite_every_min"), data.rule("elite_every") - peril * data.rule("elite_every_peril"))
			/ world.get_stat("elite_rate"))
		spawn("guard" if t > data.rule("elite_guard_after") else "bandit", true)
	_spawn_in -= dt
	if _spawn_in <= 0.0:
		_spawn_in = (maxf(data.rule("spawn_every_min"), data.rule("spawn_every") - t * data.rule("spawn_every_drop"))
			/ (1.0 + peril * data.rule("spawn_peril")) / world.get_stat("spawn_rate"))
		if foes.size() < int(data.rule("spawn_cap")):
			spawn()
			var from: float = data.rule("double_from")
			var full: float = data.rule("double_full")
			if master == null and t > from and (t >= full or rng.next() < (t - from) / (full - from)):
				spawn()


func _move_hero(h: FightHero) -> void:
	if not h.alive():
		return
	var m: float = sqrt(h.want_x * h.want_x + h.want_y * h.want_y)
	h.moving = m > 0.0
	if h.moving:
		h.dx = h.want_x / m
		h.dy = h.want_y / m
		var s: float = h.stats.get_stat("speed") * dt
		h.x += h.dx * s
		h.y += h.dy * s
	h.inv -= dt


func _move_foes() -> void:
	var slow_pace: float = data.rule("slow_pace")
	for e: Foe in foes:
		if e.dead:
			continue
		var h: FightHero = _nearest_hero(e)
		var ax: float = h.x - e.x
		var ay: float = h.y - e.y
		var d: float = sqrt(ax * ax + ay * ay)
		if d > _vanish_at and e.ordinary():
			_vanish(e)
			continue
		e.statuses.tick(dt)
		if e.statuses.has("stun") or d < 1e-3:
			continue
		var pace: float = slow_pace if e.statuses.has("slow") else 1.0
		var s: float = minf(d, e.speed * pace * dt)
		e.x += ax / d * s
		e.y += ay / d * s


## Solid foes push apart, each touching pair once, the later foe in the list against the earlier one. A grid of
## cells as wide as the widest pair keeps it to the foes nearby.
func _separate() -> void:
	_cells.clear()
	var n: int = foes.size()
	for i: int in n:
		var e: Foe = foes[i]
		if e.dead or not e.kind.solid:
			continue
		var key: int = _cell_key(int(floorf(e.x / _cell)), int(floorf(e.y / _cell)))
		var list: Variant = _cells.get(key)
		if list == null:
			_cells[key] = PackedInt32Array([i])
		else:
			var pl: PackedInt32Array = list
			pl.append(i)
			_cells[key] = pl
	var push: float = data.rule("separate_push")
	for i: int in n:
		var e: Foe = foes[i]
		if e.dead or not e.kind.solid:
			continue
		var cx: int = int(floorf(e.x / _cell))
		var cy: int = int(floorf(e.y / _cell))
		for ox: int in range(-1, 2):
			for oy: int in range(-1, 2):
				var list: Variant = _cells.get(_cell_key(cx + ox, cy + oy))
				if list == null:
					continue
				var pl: PackedInt32Array = list
				for j: int in pl:
					if j >= i:
						break
					var o: Foe = foes[j]
					var gap: float = e.r + o.r
					var ax: float = e.x - o.x
					var ay: float = e.y - o.y
					if absf(ax) >= gap or absf(ay) >= gap:
						continue
					var len: float = sqrt(ax * ax + ay * ay)
					if len == 0.0:
						len = 1.0
					if len < gap:
						var force: float = (gap - len) * push / len
						e.x += ax * force
						e.y += ay * force
						o.x -= ax * force
						o.y -= ay * force


static func _cell_key(cx: int, cy: int) -> int:
	return cx * 1048576 + cy


func _touch() -> void:
	var foe_mul: float = world.get_stat("foe_dmg")
	var master_mul: float = world.get_stat("master_dmg")
	for e: Foe in foes:
		if e.dead or not (e.dmg > 0.0) or e.statuses.has("stun"):
			continue
		var reach: float = e.r + _hero_r
		for h: FightHero in heroes:
			if not h.alive():
				continue
			var ax: float = h.x - e.x
			var ay: float = h.y - e.y
			if ax * ax + ay * ay < reach * reach:
				_hurt(h, e.dmg * (master_mul if e.boss else foe_mul))


## Damage to a hero: armour takes up to armor_cap percent off, then a moment of not being hurt. An extra life
## brings a fallen hero back at half health.
func _hurt(h: FightHero, n: float) -> void:
	if h.inv > 0.0 or not (n > 0.0):
		return
	var armor: float = clampf(h.stats.get_stat("armor"), 0.0, data.rule("armor_cap"))
	var amount: float = maxf(1.0, JsNum.math_round(n * world.get_stat("hurt") * (1.0 - armor / 100.0)))
	h.hp = maxf(0.0, h.hp - amount)
	h.inv = data.rule("hurt_inv")
	_emit("hurt", null, h, amount)
	if h.hp == 0.0 and h.lives > 0:
		h.lives -= 1
		h.hp = JsNum.math_round(h.stats.get_stat("max") * data.rule("revive_hp"))
		h.inv = data.rule("revive_inv")
		_emit("revive", null, h)


## Makes room at the cap: the ordinary foe farthest from the first hero leaves.
func _cull() -> bool:
	var worst: int = -1
	var far: float = 0.0
	var h: FightHero = heroes[0]
	for i: int in foes.size():
		var e: Foe = foes[i]
		if e.dead or not e.ordinary():
			continue
		var d: float = (e.x - h.x) * (e.x - h.x) + (e.y - h.y) * (e.y - h.y)
		if d > far:
			far = d
			worst = i
	if worst < 0:
		return false
	_vanish(foes[worst])
	foes.remove_at(worst)
	return true


## Leaves the fight without dying: no kill, no drops.
func _vanish(e: Foe) -> void:
	e.gone = true
	e.dead = true
	e.hp = 0.0
	_emit("vanish", e)


func _sweep() -> void:
	var w: int = 0
	for i: int in foes.size():
		var e: Foe = foes[i]
		if not e.dead:
			foes[w] = e
			w += 1
	foes.resize(w)


func _nearest_hero(e: Foe) -> FightHero:
	var best: FightHero = heroes[0]
	if heroes.size() == 1:
		return best
	var bd: float = INF
	for h: FightHero in heroes:
		if not h.alive():
			continue
		var d: float = (h.x - e.x) * (h.x - e.x) + (h.y - e.y) * (h.y - e.y)
		if d < bd:
			bd = d
			best = h
	return best


func _any_hero_alive() -> bool:
	for h: FightHero in heroes:
		if h.alive():
			return true
	return false


func _emit(type: String, foe: Foe = null, hero: FightHero = null, amount: float = 0.0, source: String = "") -> void:
	events.append({"type": type, "foe": foe, "hero": hero, "amount": amount, "source": source})


## b to the power n for a whole n >= 0, by repeated multiplication (V8's Math.pow differs between machines).
static func _power(b: float, n: int) -> float:
	var out: float = 1.0
	for i: int in n:
		out *= b
	return out
