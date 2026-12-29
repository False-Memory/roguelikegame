class_name ArmsHero1
extends RefCounted
## The second group of hero-only weapons (the JavaScript game's src/weapons/artsx1.js): Shen Wu's Iron Lantern and
## its union Daybreak Vanguard (staff + lantern), Gu Feng's Shrike's Thorns and its union Night of Thorns (daggers +
## thorn), and their kill hook. Static, with the Fight passed in; Arms runs them (kits after ArmsHero0's, unions after
## ArmsHero0's, thorn hits from its shots) and Afflict.on_kill runs the kill hook. Numbers in data/fight/weapons.json,
## groups lantern, dawn, thorn and briar.
##
## Shifts from the JavaScript game, on purpose: the beam and the sweep gather the foes in the light first and then
## strike them (as Arms does everywhere; a foe a flare killed meanwhile is skipped, as before); Night of Thorns' burst
## takes its random turn from the fight's stream (Math.random in the JavaScript game); the foes carrying thorns are
## not kept in a list (it only drew the thorn marks: the view reads Foe.thorns); the lantern's flash, the beam's
## dust and every flare, pin and sweep picture are left to the view; the pin and Exposed times are statuses ("pinned", "exposed") counted down by the foe's clock instead of
## time stamps; distances use sqrt instead of Math.hypot.


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"lantern":
			_lantern(f, h, w, lv, awake)
		"thorn":
			_thorn(f, h, w, lv, awake)
		_:
			return false
	return true


static func union(f: Fight, h: FightHero, id: String, w: WeaponState) -> bool:
	match id:
		"dawn":
			_dawn(f, h, w)
		"briar":
			_briar(f, h, w)
		_:
			return false
	return true


## A foe the hero's hit killed (the JavaScript game's ax1Kill): a flare where it died in the light, a thorn that
## leaps on, a burst of blades from a riddled foe.
static func on_kill(f: Fight, h: FightHero, e: Foe) -> void:
	if h.armory.weapons.has("lantern"):
		_lantern_kill(f, h, e)
	elif h.armory.fused.has("dawn"):
		_dawn_kill(f, h, e)
	if h.armory.weapons.has("thorn"):
		_thorn_kill(f, h, e)
	elif h.armory.fused.has("briar"):
		_briar_kill(f, h, e)


# ---------- helpers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _count(h: FightHero) -> int:
	return int(h.stats.get_stat("count"))


static func _haste(h: FightHero) -> float:
	return h.haste()


static func _alive(e: Foe) -> bool:
	return e.hp > 0.0 and not e.dead


# Degrees to radians, as the JavaScript game's ax1Deg.
static func _deg(d: float) -> float:
	return d * (PI / 180.0)


# A flare: every foe within r is struck, setting off no inscription (artBlast with artNoProc).
static func _flare(f: Fight, h: FightHero, x: float, y: float, r: float, dmg: float, source: String) -> void:
	Arms.ground(f, x, y, r, dmg)
	f.vfx("lanternflare_dawn" if source == "dawn" else "lanternflare", h, x, y, r)
	for e: Foe in Arms.within(f, x, y, r):
		Arms.hit(f, h, e, dmg, source, -1, false)


# Turns the beam toward the hero's facing at turn radians a second, the short way (ax1Face).
static func _face(f: Fight, h: FightHero, w: WeaponState, id: String) -> void:
	var want: float = DetMathV8.atan2_v8(h.dy, h.dx)
	if is_nan(w.a):
		w.a = want
	var d: float = Arms.angle_diff(w.a, want)
	var most: float = _n(f, id, "turn") * f.dt
	w.a += most if d > most else (-most if d < -most else d)
	if w.a > PI:
		w.a -= TAU
	elif w.a < -PI:
		w.a += TAU


# A foe stands in the light this tick: counts the ticks in a row (a gap longer than lit_gap starts again).
static func _light(f: Fight, e: Foe) -> int:
	var t: float = f.time()
	if not (e.lit_t >= t - _n(f, "lantern", "lit_gap")):
		e.lit_n = 0
	e.lit_n += 1
	e.lit_t = t
	return e.lit_n


static func _in_beam(f: Fight, h: FightHero, r: float, a: float, half: float) -> Array[Foe]:
	var out: Array[Foe] = []
	for e: Foe in f.foes:
		if _alive(e) and Arms.in_arc(e, h.x, h.y, r, a, half):
			out.append(e)
	return out


# ---------- Iron Lantern (Shen Wu) ----------

## Iron Lantern: a beam of sunlight the way the hero faces; foes in it are struck, slowed, and at level 4 set alight
## once held in it for four ticks. Shen Wu's Quaking Step (three stars): every ninth tick flashes and stuns.
static func _lantern(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	_face(f, h, w, "lantern")
	w.r = (_n(f, "lantern", "r3") if lv >= 3 else _n(f, "lantern", "r")) * _area(h)
	w.half = _deg(_n(f, "lantern", "half3") if lv >= 3 else _n(f, "lantern", "half")) \
		* (_n(f, "lantern", "awake_wide") if awake else 1.0)
	var cap: float = _n(f, "lantern", "flares")
	w.flares = minf(cap, (cap if is_nan(w.flares) else w.flares) + cap * f.dt)
	w.tick_t -= f.dt
	if w.tick_t > 0.0:
		return
	w.tick_t = maxf(0.0, w.tick_t + _n(f, "lantern", "every") / _haste(h))
	var m: float = Arms._step_mul(f, lv, "lantern")
	var d: float = Arms.base(f, h, "lantern")
	var dmg: float = d * _n(f, "lantern", "mul") * m * (1.0 + _n(f, "lantern", "per_count") * _count(h))
	var flash: bool = false
	if h.index == 2 and h.stars >= 3:
		w.n += 1
		flash = w.n % int(_n(f, "lantern", "flash_every")) == 0
	var lit: int = 0
	for e: Foe in _in_beam(f, h, w.r, w.a, w.half):
		if not _alive(e):
			continue
		lit += 1
		var n: int = _light(f, e)
		# A beam tick: procs and crits as usual but no damage number (the JavaScript game's ax1Quiet).
		Arms.hit(f, h, e, dmg, "lantern", -1, true, true)
		if not _alive(e):
			continue
		e.statuses.afflict("slow", _n(f, "lantern", "slow"))
		if flash:
			e.statuses.afflict("stun", _n(f, "lantern", "stun"))
		if lv >= 4 and n >= int(_n(f, "lantern", "burn_lit")):
			Afflict.ignite(f, h, e, d * _n(f, "lantern", "burn_mul") * m, _n(f, "lantern", "burn_secs"), "lantern")
	if flash:
		w.fire = true
		if lit > 0 and Arms._flag(h, "staffHeal"):
			f.heal(h, _n(f, "lantern", "heal"), "lantern")
	elif lit > 0 and not (w.beat_t > f.time()):
		w.beat_t = f.time() + _n(f, "lantern", "beat")
		w.fire = true


# Dawn Lantern (awakened): a foe that dies in the light bursts into a flare (at most flares a second).
static func _lantern_kill(f: Fight, h: FightHero, e: Foe) -> void:
	if not h.armory.awake.has("lantern"):
		return
	var w: WeaponState = h.ws.get("lantern")
	if w == null or not (w.flares >= 1.0) or not (e.lit_t > f.time() - _n(f, "lantern", "lit_kill")):
		return
	w.flares -= 1.0
	var lv: int = h.armory.weapons["lantern"]
	var m: float = Arms._step_mul(f, lv, "lantern")
	_flare(f, h, e.x, e.y, _n(f, "lantern", "flare_r") * _area(h), Arms.base(f, h, "lantern") * _n(f, "lantern", "flare_mul") * m,
		"lantern")


# ---------- Daybreak Vanguard (staff + lantern) ----------

## Daybreak Vanguard: a broad burning beam, and a sweep of the half-disc before the hero that hurls foes back.
## Quaking Step (three stars): every third sweep stuns.
static func _dawn(f: Fight, h: FightHero, w: WeaponState) -> void:
	_face(f, h, w, "dawn")
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var s: float = hd + _n(f, "dawn", "flat") + _n(f, "dawn", "per_count") * _count(h)
	w.half = _deg(_n(f, "dawn", "half"))
	w.r = _n(f, "dawn", "r") * _area(h)
	w.sweep_r = _n(f, "dawn", "sweep_r") * _area(h)
	w.sweep_half = _deg(_n(f, "dawn", "sweep_half"))
	var cap: float = _n(f, "dawn", "flares")
	w.flares = minf(cap, (cap if is_nan(w.flares) else w.flares) + cap * f.dt)
	w.tick_t -= f.dt
	if w.tick_t <= 0.0:
		w.tick_t = maxf(0.0, w.tick_t + _n(f, "dawn", "every") / _haste(h))
		for e: Foe in _in_beam(f, h, w.r, w.a, w.half):
			if not _alive(e):
				continue
			_light(f, e)
			Arms.hit(f, h, e, s * _n(f, "dawn", "mul"), "dawn", -1, true, true)
			if not _alive(e):
				continue
			e.statuses.afflict("slow", _n(f, "dawn", "slow"))
			Afflict.ignite(f, h, e, hd * _n(f, "dawn", "burn_mul"), _n(f, "dawn", "burn_secs"), "dawn")
	if not Arms._due(f, w):
		return
	var swept: Array[Foe] = _in_beam(f, h, w.sweep_r, w.a, w.sweep_half)
	if swept.is_empty():
		return
	w.t = _n(f, "dawn", "cd") / _haste(h)
	var stun: bool = false
	if h.index == 2 and h.stars >= 3:
		w.n += 1
		stun = w.n % int(_n(f, "dawn", "stun_every")) == 0
	var struck: int = 0
	for e: Foe in swept:
		if not _alive(e):
			continue
		struck += 1
		Arms.hit(f, h, e, s * _n(f, "dawn", "sweep_mul"), "dawn")
		if not _alive(e):
			continue
		f.knock(e, h.x, h.y, _n(f, "dawn", "push"))
		if stun:
			e.statuses.afflict("stun", _n(f, "dawn", "stun"))
	# The sweep's front half strikes the breakables there (the JavaScript game's terStrike in its sweep).
	Arms.ground(f, h.x + DetMathV8.cos_v8(w.a) * w.sweep_r / 2.0, h.y + DetMathV8.sin_v8(w.a) * w.sweep_r / 2.0,
		w.sweep_r / 2.0, s * _n(f, "dawn", "sweep_mul"))
	f.vfx("dawnsweep_stun" if stun else "dawnsweep", h, h.x, h.y, w.sweep_r, w.a, w.sweep_half)
	if struck > 0 and Arms._flag(h, "staffHeal"):
		f.heal(h, _n(f, "dawn", "heal"), "dawn")


# Foes that die in the dawn beam flare (at most flares a second).
static func _dawn_kill(f: Fight, h: FightHero, e: Foe) -> void:
	var w: WeaponState = h.ws.get("dawn")
	if w == null or not (w.flares >= 1.0) or not (e.lit_t > f.time() - _n(f, "dawn", "lit_kill")):
		return
	w.flares -= 1.0
	_flare(f, h, e.x, e.y, _n(f, "dawn", "flare_r") * _area(h), ArmsUnion._hero_dmg(f, h) * _n(f, "dawn", "flare_mul"), "dawn")


# ---------- Shrike's Thorns (Gu Feng) ----------

## The n nearest living foes within max_d of the hero, nearest first, foes still safe from pins after all others
## (ax1Pick: ties keep the fight's order).
static func _pick(f: Fight, h: FightHero, n: int, max_d: float) -> Array[Foe]:
	var es: Array[Foe] = []
	var ds: PackedFloat64Array = PackedFloat64Array()
	var lim: float = max_d * max_d
	var t: float = f.time()
	var late: float = _n(f, "thorn", "unpinned")
	for e: Foe in f.foes:
		if not _alive(e):
			continue
		var dx: float = e.x - h.x
		var dy: float = e.y - h.y
		var d2: float = dx * dx + dy * dy
		if d2 >= lim:
			continue
		var s: float = d2 + (late if e.pin_no > t else 0.0)
		var k: int = es.size()
		if k == n and s >= ds[k - 1]:
			continue
		var i: int = k - 1
		if k < n:
			es.append(e)
			ds.append(s)
			i = k
		while i > 0 and ds[i - 1] > s:
			ds[i] = ds[i - 1]
			es[i] = es[i - 1]
			i -= 1
		ds[i] = s
		es[i] = e
	return es


## Shrike's Thorns: thorns at the nearest foes that pin them and leave them exposed (every hit critical).
static func _thorn(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var n: int = int(_n(f, "thorn", "n")) + (1 if lv >= 3 else 0) + _count(h) + (1 if awake else 0)
	var picks: Array[Foe] = _pick(f, h, n, _n(f, "thorn", "range"))
	if picks.is_empty():
		return
	w.t = (_n(f, "thorn", "cd4") if lv >= 4 else _n(f, "thorn", "cd")) / _haste(h)
	var dmg: float = Arms.base(f, h, "thorn") * _n(f, "thorn", "mul") * Arms._step_mul(f, lv, "thorn")
	var dur: float = _n(f, "thorn", "pin4") if lv >= 4 else _n(f, "thorn", "pin")
	var leaps: int = int(_n(f, "thorn", "leaps")) if awake else 0
	for e: Foe in picks:
		_thorn_shot(f, h, h.x, h.y, e, dmg, dmg, dur, leaps, false)


static func _thorn_shot(f: Fight, h: FightHero, x: float, y: float, e: Foe, dmg: float, base_dmg: float, dur: float,
		leaps: int, fresh: bool) -> void:
	var s: Attack = Arms.shoot(f, h, x, y, DetMathV8.atan2_v8(e.y - y, e.x - x), _n(f, "thorn", "v"), _n(f, "thorn", "life"),
		_n(f, "thorn", "r"), dmg, "thorn", 0, "thorn")
	if s == null:
		return
	s.target = e
	s.turn = _n(f, "thorn", "turn")
	s.steer = Arms.Steer.HOME
	s.on_hit = Arms.OnHit.THORN
	s.base_dmg = base_dmg
	s.dur = dur
	s.leaps = leaps
	s.fresh = fresh


## Pins a foe for dur seconds (elites half; masters never) unless it was pinned in the last pin_wait seconds after
## its pin (fresh ignores that). True when it pinned.
static func _pin(f: Fight, e: Foe, dur: float, fresh: bool) -> bool:
	var t: float = f.time()
	if not _alive(e) or e.boss or (not fresh and e.pin_no > t):
		return false
	var d: float = dur / 2.0 if e.elite else dur
	e.statuses.afflict("stun", d)
	e.pin_no = t + d + _n(f, "thorn", "pin_wait")
	e.statuses.put("pinned", d)
	# The pin's picture lasts as long as the pin: its length rides in the radius slot.
	f.vfx("thornpin", null, e.x, e.y, d, 0.0, 0.0, 0.0, 0.0, e)
	return true


## A thorn strikes (ax1ThornHit): the foe is exposed first, so the thorn's own hit is critical, then pinned.
static func thorn_hit(f: Fight, h: FightHero, s: Attack, e: Foe) -> void:
	e.statuses.afflict("exposed", s.dur + _n(f, "thorn", "open"))
	if s.leaps > 0:
		e.thorn_l = s.leaps
		e.thorn_d = s.base_dmg
		e.thorn_dur = s.dur
	Arms.hit(f, h, e, s.dmg, s.source)
	_pin(f, e, s.dur, s.fresh)


# Shrike's Larder (awakened): the thorn of a pinned or exposed foe that dies leaps to the nearest foe.
static func _thorn_kill(f: Fight, h: FightHero, e: Foe) -> void:
	if not h.armory.awake.has("thorn"):
		return
	if not (e.thorn_l > 0) or not (e.statuses.has("pinned") or e.statuses.has("exposed")):
		return
	var left: int = e.thorn_l
	e.thorn_l = 0
	var t: Foe = Arms.nearest(f, e.x, e.y, _n(f, "thorn", "leap_reach"))
	if t != null:
		var dur: float = e.thorn_dur if e.thorn_dur != 0.0 else _n(f, "thorn", "pin")
		_thorn_shot(f, h, e.x, e.y, t, e.thorn_d * _n(f, "thorn", "leap_mul"), e.thorn_d, dur, left - 1, true)


# ---------- Night of Thorns (daggers + thorn) ----------

## Night of Thorns: fans of thorn daggers at the nearest foe; every hit leaves a thorn.
static func _briar(f: Fight, h: FightHero, w: WeaponState) -> void:
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var cap: float = _n(f, "briar", "flares")
	w.flares = minf(cap, (cap if is_nan(w.flares) else w.flares) + cap * f.dt)
	if not Arms._due(f, w):
		return
	var t: Foe = Arms.nearest(f, h.x, h.y, _n(f, "briar", "range"))
	if t == null:
		return
	w.t = _n(f, "briar", "cd") / _haste(h)
	var shots: Array[Attack] = Arms.volley(f, h, h.x, h.y, Arms.angle_to(h.x, h.y, t.x, t.y), int(_n(f, "briar", "n")) + _count(h),
		_n(f, "briar", "gap"), _n(f, "briar", "v"), _n(f, "briar", "life"), _n(f, "briar", "r"), hd, "briar", 0, "thorn")
	for s: Attack in shots:
		s.on_hit = Arms.OnHit.BRIAR


## Every briar hit leaves a thorn (up to most); from at thorns a foe is exposed and pinned (the thorn's pin rule).
static func briar_stack(f: Fight, _h: FightHero, e: Foe) -> void:
	if not _alive(e):
		return
	e.thorns = mini(int(_n(f, "briar", "most")), e.thorns + 1)
	if e.thorns < int(_n(f, "briar", "at")):
		return
	e.statuses.afflict("exposed", _n(f, "briar", "open"))
	_pin(f, e, _n(f, "briar", "pin"), false)


# A riddled foe that dies bursts: per_thorn blades a thorn (at most burst_most, and the blades left this second).
static func _briar_kill(f: Fight, h: FightHero, e: Foe) -> void:
	var w: WeaponState = h.ws.get("briar")
	if not (e.thorns > 0) or w == null:
		return
	var have: int = 0 if is_nan(w.flares) else int(floorf(w.flares))
	var n: int = mini(int(_n(f, "briar", "burst_most")), mini(int(_n(f, "briar", "per_thorn")) * e.thorns, have))
	e.thorns = 0
	if n <= 0:
		return
	w.flares -= n
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var a0: float = f.rng.next() * TAU
	f.vfx("briarburst", h, e.x, e.y, 60.0, a0, float(n))
	for i: int in n:
		var s: Attack = Arms.shoot(f, h, e.x, e.y, a0 + i * TAU / n, _n(f, "briar", "burst_v"), _n(f, "briar", "burst_life"),
			_n(f, "briar", "burst_r"), hd * _n(f, "briar", "burst_mul"), "briar", int(_n(f, "briar", "burst_pierce")), "thorn")
		if s == null:
			continue
		s.crit = _n(f, "briar", "burst_crit")
		s.on_hit = Arms.OnHit.BRIAR
