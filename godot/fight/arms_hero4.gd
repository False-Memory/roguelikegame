class_name ArmsHero4
extends RefCounted
## The fifth group of hero-only weapons (the JavaScript game's src/weapons/artsx4.js): Yan Zhaoxue's Road-Opening
## Charge and Road-Barring Guard, her passive Escort Banner, and her unions Nine Rings Open the Road (ringdao + ram)
## and One Blade Holds the Pass (ringdao + parry), with the start hook, the step hook (Escort Banner, and a charge's
## speed taken off when the charge is forged away), the ward hook (the guard's riposte and the gate's counter-roar,
## run by Fight.hurt when the ward takes a hit) and the Wind Step hook. Static, with the Fight passed in; Arms runs
## them (the step hook before each hero's weapons after ArmsHero2's, kits after ArmsHero3's, unions after
## ArmsHero3's, Wind Step after ArmsHero3's) and Fight runs the start and ward hooks. Numbers in
## data/fight/weapons.json, groups momentum, ram, parry, banner, gallop and gate (the roar's stun, push, heal and the
## Wind Step cut's reach are the Nine-Ring Broadsword's, group ringdao).
##
## Shifts from the JavaScript game, on purpose: the speed each piece has added, Escort Banner's damage multiplier and
## when the last roar sounded are kept on each hero (FightHero.spd, banner_mul, roared) instead of the run, and the
## speed and damage change the hero's speed and dmg_mul in place without a line in the stat history (running
## multipliers that come and go, as p.speed and p.dmgMul in the JavaScript game, like Quiet Mind's); the trample's
## and the dash cut's parameters are plain arguments (ax4T only saved allocations); the foes in a trample, a blast or
## a dash cut are gathered first and then struck (as Arms does everywhere), a trampled foe that fell meanwhile is
## skipped; a weapon's state is made when Wind Step finds it missing (the JavaScript game makes it when the weapon is
## gained); Math.hypot is sqrt(x*x + y*y); the pictures (the wedge, the banner, the guard, the rings, the riposte,
## the trample chevrons) are the view's.


enum Spd { RAM, BANNER, GALLOP }


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"ram":
			_ram(f, h, w, lv, awake)
		"parry":
			_parry(f, h, w, lv, awake)
		_:
			return false
	return true


static func union(f: Fight, h: FightHero, id: String, w: WeaponState) -> bool:
	match id:
		"gallop":
			_gallop(f, h, w)
		"gate":
			_gate(f, h, w)
		_:
			return false
	return true


## At the start of a run (the JavaScript game's ax4Init): no roar yet, nothing added.
static func init(h: FightHero) -> void:
	h.roared = -9.0
	h.spd = PackedFloat64Array([0.0, 0.0, 0.0])
	h.banner_mul = 1.0


## Each step before the weapons (the JavaScript game's ax4Tick): a charge's speed comes off once the charge is
## forged away; Escort Banner strikes harder and moves faster for a while after a roar.
static func tick(f: Fight, h: FightHero) -> void:
	if h.spd[Spd.RAM] != 0.0 and not h.armory.weapons.has("ram"):
		_speed(h, Spd.RAM, 0.0)
	var lv: int = h.armory.passives.get("banner", 0)
	var on: bool = lv > 0 and f.time() - h.roared < _n(f, "banner", "secs")
	var want: float = 1.0 + _n(f, "banner", "dmg") * lv if on else 1.0
	if want != h.banner_mul:
		h.stats.values["dmg_mul"] = h.stats.get_stat("dmg_mul") * (want / h.banner_mul)
		h.banner_mul = want
	_speed(h, Spd.BANNER, _n(f, "banner", "speed") * lv if on else 0.0)


## The ward took a hit (the JavaScript game's ax4Ward, on its "ward" event): a raised guard answers with the
## riposte; One Blade Holds the Pass spends a guard on a counter-roar.
static func ward(f: Fight, h: FightHero) -> void:
	if h.armory.weapons.has("parry"):
		var w: WeaponState = h.ws.get("parry")
		if w != null and w.up:
			_riposte(f, h, w)
	if h.armory.fused.has("gate"):
		var g: WeaponState = h.ws.get("gate")
		if g != null and g.g > 0:
			_gate_counter(f, h, g)


## Wind Step (the JavaScript game's ax4Dash): the charge is at full momentum at once and held; the unions cut along
## the path and light a ring.
static func on_dash(f: Fight, h: FightHero) -> void:
	if h.armory.weapons.has("ram"):
		var r: WeaponState = _state(h, "ram")
		r.mom = 1.0
		r.hold = _n(f, "ram", "dash_hold")
	if h.armory.fused.has("gallop"):
		var g: WeaponState = _state(h, "gallop")
		g.mom = 1.0
		g.hold = maxf(g.hold, _n(f, "gallop", "dash_hold"))
		if _dash_cut(f, h, ArmsUnion._hero_dmg(f, h) * _n(f, "gallop", "dash"), "gallop") > 0 and g.started:
			g.rings = mini(_most(f), g.rings + 1)
	if h.armory.fused.has("gate"):
		var q: WeaponState = _state(h, "gate")
		if _dash_cut(f, h, ArmsUnion._hero_dmg(f, h) * _n(f, "gate", "dash"), "gate") > 0 and q.started:
			_gate_light(f, q, 1)


# ---------- helpers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _count(h: FightHero) -> float:
	return h.stats.get_stat("count")


static func _haste(h: FightHero) -> float:
	return h.haste()


# Rings a broadsword holds at most.
static func _most(f: Fight) -> int:
	return int(_n(f, "ringdao", "most"))


# Thunder of Nine Rings (ringRoar) widens every roar.
static func _wide(f: Fight, h: FightHero) -> float:
	return _n(f, "ringdao", "roar_wide") if Arms._flag(h, "ringRoar") else 1.0


static func _state(h: FightHero, id: String) -> WeaponState:
	var w: WeaponState = h.ws.get(id)
	if w == null:
		w = WeaponState.new()
		h.ws[id] = w
	return w


## Adds frac x the base move speed for one piece (the JavaScript game's ax4Speed): only the difference is applied.
static func _speed(h: FightHero, key: int, frac: float) -> void:
	var cur: float = h.spd[key]
	if cur == 0.0 and not (frac > 0.0):
		return
	var sp: float = h.stats.get_stat("speed")
	var want: float = frac * (sp - h.spd[Spd.RAM] - h.spd[Spd.BANNER] - h.spd[Spd.GALLOP]) if frac > 0.0 else 0.0
	if want == cur:
		return
	h.stats.values["speed"] = sp + (want - cur)
	h.spd[key] = want


# Lights n rings on the Nine-Ring Broadsword, if she holds it (ax4LightSword).
static func _light_sword(f: Fight, h: FightHero, n: int) -> void:
	if not h.armory.weapons.has("ringdao"):
		return
	var r: WeaponState = _state(h, "ringdao")
	r.rings = mini(_most(f), r.rings + n)


# Unbroken Escort (Yan Zhaoxue, three stars): a roar heals for each foe struck, up to a cap (ax4Escort).
static func _escort(f: Fight, h: FightHero, source: String, n: int) -> void:
	if n > 0 and h.index == 6 and h.stars >= 3:
		f.heal(h, minf(_n(f, "ringdao", "roar_heal_most"), _n(f, "ringdao", "roar_heal") * n), source)


# Every foe within r of her is struck; each still standing is stunned for at least stun seconds, pushed away by push
# (if any), and with roar takes the roar's hit too (Arms.roar_hit). Returns how many were struck (artBlast).
static func _blast(f: Fight, h: FightHero, r: float, dmg: float, source: String, stun: float, push: float,
		roar: bool) -> int:
	var x: float = h.x
	var y: float = h.y
	Arms.ground(f, x, y, r, dmg)
	var struck: Array[Foe] = Arms.within(f, x, y, r)
	var n: int = 0
	for e: Foe in struck:
		# A foe felled earlier in this blast (by a side effect) is skipped and not counted, as artEach does.
		if not (e.hp > 0.0):
			continue
		n += 1
		Arms.hit(f, h, e, dmg, source)
		if e.hp > 0.0:
			e.statuses.afflict("stun", stun)
			if push > 0.0:
				f.knock(e, h.x, h.y, push)
			if roar:
				Arms.roar_hit(f, h, e)
	return n


# A cleave in front of her (ax4Cleave): every foe in the arc is struck and pushed; remembers whether any hit was
# critical (ring_crit). Returns how many were struck.
static func _cleave(f: Fight, h: FightHero, w: WeaponState, a: float, half: float, reach: float, dmg: float,
		source: String, push: float) -> int:
	w.ring_crit = false
	var n: int = 0
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead or not Arms.in_arc(e, h.x, h.y, reach, a, half):
			continue
		n += 1
		f.last_crit = false
		Arms.hit(f, h, e, dmg, source)
		if f.last_crit:
			w.ring_crit = true
		if e.hp > 0.0:
			f.knock(e, h.x, h.y, push)
	f.vfx("cleave", h, h.x, h.y, reach, a, half)
	return n


# Ring Song: a critical cleave lights a second ring (ax4CritRing).
static func _crit_ring(h: FightHero, w: WeaponState) -> int:
	return 2 if w.ring_crit and Arms._flag(h, "ringCrit") else 1


# Wind Step cuts every foe along its path, once per ringDash cooldown each (ax4DashCut). Returns how many.
static func _dash_cut(f: Fight, h: FightHero, dmg: float, source: String) -> int:
	var n: int = 0
	for e: Foe in Arms.in_line(f, h.x, h.y, DetMathV8.atan2_v8(h.dy, h.dx), _n(f, "ringdao", "dash_len"),
			_n(f, "ringdao", "dash_width")):
		if not Arms.cooled(f, e, "ringDash", _n(f, "ringdao", "dash_cd")):
			continue
		n += 1
		Arms.hit(f, h, e, dmg, source)
	return n


# ---------- momentum (ram and gallop) ----------

## Momentum from real displacement (not h.moving, which stays true while walking into a wall); the heading eases
## toward her facing, and a sharp turn snaps it (spilling momentum unless a Wind Step hold lasts or spill is false).
static func _momentum(f: Fight, h: FightHero, w: WeaponState, fill: float, spill: bool) -> void:
	var dt: float = f.dt
	if not w.started:
		# Momentum and the hold Wind Step gave before the first step are kept.
		w.started = true
		w.hx = h.dx
		w.hy = h.dy
		w.hits = 0
		w.lit = false
		w.lx = h.x
		w.ly = h.y
		w.mv = 0.0
		w.beat = 0.0
	var mx: float = h.x - w.lx
	var my: float = h.y - w.ly
	w.lx = h.x
	w.ly = h.y
	w.mv = sqrt(mx * mx + my * my)
	if w.hold > 0.0:
		w.hold -= dt
	var moved: bool = dt > 0.0 and w.mv / dt > _n(f, "momentum", "move")
	var dx: float = h.dx
	var dy: float = h.dy
	if moved:
		if dx * w.hx + dy * w.hy < _n(f, "momentum", "turn"):
			if spill and not (w.hold > 0.0):
				w.mom *= _n(f, "momentum", "spill")
			w.hx = dx
			w.hy = dy
		else:
			var k: float = minf(1.0, _n(f, "momentum", "ease") * dt)
			var hx: float = w.hx + (dx - w.hx) * k
			var hy: float = w.hy + (dy - w.hy) * k
			var l: float = sqrt(hx * hx + hy * hy)
			if l == 0.0:
				l = 1.0
			w.hx = hx / l
			w.hy = hy / l
		w.mom = minf(1.0, w.mom + dt / fill)
	elif not (w.hold > 0.0):
		w.mom = maxf(0.0, w.mom - dt / _n(f, "momentum", "fade"))


## Tramples the foes within r ahead of her, once per cd each: struck, pushed forward and aside, stunned (ax4TrampleAll).
## Returns how many.
static func _trample(f: Fight, h: FightHero, w: WeaponState, r: float, dmg: float, source: String, cd: float,
		stun: float) -> int:
	var behind: float = -_n(f, "momentum", "behind")
	var back: float = _n(f, "momentum", "push_back")
	var push: float = _n(f, "momentum", "push") + _n(f, "momentum", "push_m") * w.mom
	var n: int = 0
	for e: Foe in Arms.within(f, h.x, h.y, r):
		if not (e.hp > 0.0) or e.dead:
			continue
		if (e.x - h.x) * w.hx + (e.y - h.y) * w.hy <= behind:
			continue
		if not Arms.cooled(f, e, source, cd):
			continue
		n += 1
		Arms.hit(f, h, e, dmg, source)
		if e.hp > 0.0:
			f.knock(e, h.x - w.hx * back, h.y - w.hy * back, push)
			e.statuses.afflict("stun", stun)
		# The first eight trampled foes a step show the hoof strike (the JavaScript game's ramhit).
		if n <= 8:
			f.vfx("ramhit", h, e.x, e.y, 0.0, DetMathV8.atan2_v8(w.hy, w.hx), 0.0, 0.0, 0.0, null, {"by": source})
	if n > 0 and f.time() >= w.beat:
		w.fire = true
		w.beat = f.time() + cd
	return n


## The charge's trample radius (ax4RamR).
static func ram_r(f: Fight, h: FightHero, m: float, lv: int, awake: bool) -> float:
	return (_n(f, "ram", "r") + _n(f, "ram", "r_m") * m) * (_n(f, "ram", "r3") if lv >= 3 else 1.0) \
		* (_n(f, "ram", "wide") if awake and m >= _n(f, "momentum", "full") else 1.0) * _area(h)


## The union's trample radius (ax4GallopR).
static func gallop_r(f: Fight, h: FightHero, m: float) -> float:
	return (_n(f, "gallop", "r") + _n(f, "gallop", "r_m") * m) \
		* (_n(f, "gallop", "wide") if m >= _n(f, "momentum", "full") else 1.0) * _area(h)


# ---------- ram · Road-Opening Charge ----------

static func _ram(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	_momentum(f, h, w, _n(f, "ram", "fill3") if lv >= 3 else _n(f, "ram", "fill"), not awake)
	var m: float = w.mom
	var full: bool = m >= _n(f, "momentum", "full")
	var half: float = _n(f, "momentum", "half")
	if m < half:
		w.lit = false
		w.hits = 0
	elif not full:
		w.hits = 0
	_speed(h, Spd.RAM, _n(f, "ram", "speed") if lv >= 4 and full else 0.0)
	if m < half:
		return
	var dmg: float = (Arms.base(f, h, "ram") * (_n(f, "ram", "mul") + _n(f, "ram", "mul_m") * m)
		+ _n(f, "ram", "per_count") * _count(h)) * Arms._step_mul(f, lv, "ram")
	var n: int = _trample(f, h, w, ram_r(f, h, m, lv, awake), dmg, "ram", _n(f, "ram", "cd"), _n(f, "ram", "stun"))
	# A full-speed charge that tramples three foes lights one ring, once per charge.
	if n > 0 and full:
		w.hits += n
		if not w.lit and w.hits >= int(_n(f, "ram", "light_hits")):
			w.lit = true
			_light_sword(f, h, 1)


# ---------- parry · Road-Barring Guard ----------

static func parry_cd(f: Fight, h: FightHero, lv: int) -> float:
	return maxf(_n(f, "parry", "least"), (_n(f, "parry", "cd4") if lv >= 4 else _n(f, "parry", "cd")) / _haste(h))


# The guard is up as soon as the weapon is taken, then returns parry_cd seconds after each time it breaks.
static func _parry(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not w.started:
		w.started = true
		w.up = false
		w.left = 0
	if not w.up:
		w.t -= f.dt
		if w.t <= 0.0:
			w.t = 0.0
			w.up = true
			w.left = int(_n(f, "parry", "blocks_awake") if awake else _n(f, "parry", "blocks"))
	# Also during a moment of not being hurt.
	if w.up and not h.ward:
		h.ward = true
		h.ward_source = "parry"


# The guard blocked a hit: a riposte all around that stuns and lights rings (ax4Riposte).
static func _riposte(f: Fight, h: FightHero, w: WeaponState) -> void:
	var lv: int = h.armory.weapons["parry"]
	var awake: bool = h.armory.awake.has("parry")
	var big: float = _n(f, "parry", "r") * _area(h) * (_n(f, "parry", "r3") if lv >= 3 else 1.0) \
		* (_n(f, "parry", "r_awake") * _wide(f, h) if awake else 1.0)
	var dmg: float = Arms.base(f, h, "parry") * _n(f, "parry", "mul") * Arms._step_mul(f, lv, "parry") \
		+ _n(f, "parry", "per_count") * _count(h)
	var n: int = _blast(f, h, big, dmg, "parry", _n(f, "parry", "stun"), _n(f, "parry", "push"), awake)
	_light_sword(f, h, int(_n(f, "parry", "rings5") if lv >= 5 else _n(f, "parry", "rings")))
	if lv >= 3:
		f.heal(h, _n(f, "parry", "heal3"), "parry")
	if awake:
		_escort(f, h, "parry", n)
		h.roared = f.time()
	f.vfx("riposte", h, h.x, h.y, big)
	if awake:
		f.vfx("roar", h, h.x, h.y, big)
	w.fire = true
	w.left -= 1
	if w.left <= 0:
		w.up = false
		w.t = parry_cd(f, h, lv)


# ---------- gallop · Nine Rings Open the Road (ringdao + ram) ----------

static func _gallop(f: Fight, h: FightHero, w: WeaponState) -> void:
	_momentum(f, h, w, _n(f, "gallop", "fill"), false)
	var m: float = w.mom
	var full: bool = m >= _n(f, "momentum", "full")
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var most: int = int(_n(f, "gallop", "most"))
	if w.surge > 0.0:
		w.surge -= f.dt
	var frac: float = 0.0
	if w.surge > 0.0:
		frac = _n(f, "gallop", "surge_speed")
	elif full:
		frac = _n(f, "gallop", "speed")
	_speed(h, Spd.GALLOP, frac)
	# Distance itself lights rings at full momentum.
	if full:
		var step: float = _n(f, "gallop", "ring_dist")
		w.dist += w.mv
		while w.dist >= step:
			w.dist -= step
			w.rings = mini(_most(f), w.rings + 1)
	if m >= _n(f, "momentum", "half"):
		_trample(f, h, w, gallop_r(f, h, m), hd * (_n(f, "gallop", "mul") + _n(f, "gallop", "mul_m") * m)
			+ _n(f, "gallop", "per_count") * _count(h), "gallop", _n(f, "gallop", "cd"), _n(f, "gallop", "stun"))
	if w.rings >= most:
		_gallop_roar(f, h, w, hd)
	if not Arms._due(f, w):
		return
	var reach: float = _n(f, "gallop", "reach") * _area(h)
	var target: Foe = Arms.nearest(f, h.x, h.y, reach)
	if target == null:
		return
	w.t = _n(f, "gallop", "every") / _haste(h)
	if _cleave(f, h, w, Arms.angle_to(h.x, h.y, target.x, target.y), PI / 2.0, reach, hd * _n(f, "gallop", "cleave"),
			"gallop", _n(f, "gallop", "push")) > 0:
		w.rings = mini(_most(f), w.rings + _crit_ring(h, w))
	if w.rings >= most:
		_gallop_roar(f, h, w, hd)


# At six rings: a stunning roar, nine crescents all around, and she is carried on at full speed (ax4GallopRoar).
static func _gallop_roar(f: Fight, h: FightHero, w: WeaponState, hd: float) -> void:
	var big: float = _n(f, "gallop", "roar_r") * _area(h) * _wide(f, h)
	_escort(f, h, "gallop", _blast(f, h, big, hd * _n(f, "gallop", "roar"), "gallop", _n(f, "gallop", "roar_stun"), 0.0, true))
	var a0: float = DetMathV8.atan2_v8(w.hy, w.hx)
	var cn: float = _n(f, "gallop", "crescents")
	for i: int in int(cn):
		Arms.shoot(f, h, h.x, h.y, a0 + i * TAU / cn, _n(f, "gallop", "cres_v"), _n(f, "gallop", "cres_life"),
			_n(f, "gallop", "cres_r"), hd * _n(f, "gallop", "cres"), "gallop", Arms.ALL, "crescent")
	w.mom = 1.0
	w.hold = _n(f, "gallop", "hold")
	w.surge = _n(f, "gallop", "surge")
	w.rings = 0
	w.fire = true
	h.roared = f.time()
	f.vfx("roar", h, h.x, h.y, big)


# ---------- gate · One Blade Holds the Pass (ringdao + parry) ----------

# Lights n rings; every guard_every rings lit in all raise a guard (ax4GateLight).
static func _gate_light(f: Fight, w: WeaponState, n: int) -> void:
	var every: int = int(_n(f, "gate", "guard_every"))
	var guards: int = int(_n(f, "gate", "guards"))
	for _i: int in n:
		w.rings = mini(_most(f), w.rings + 1)
		w.lit_n += 1
		if w.lit_n % every == 0:
			w.g = mini(guards, w.g + 1)


# A cleave and a crescent along a (ax4GateCleave); light: a cleave that strikes lights rings.
static func _gate_cleave(f: Fight, h: FightHero, w: WeaponState, a: float, mul: float, light: bool) -> void:
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var reach: float = _n(f, "gate", "reach") * _area(h)
	var n: int = _cleave(f, h, w, a, _n(f, "gate", "half") * PI / 180.0, reach, hd * _n(f, "gate", "mul") * mul, "gate",
		_n(f, "gate", "push"))
	Arms.shoot(f, h, h.x, h.y, a, _n(f, "gate", "cres_v"), _n(f, "gate", "cres_life"), _n(f, "gate", "cres_r"),
		hd * _n(f, "gate", "cres") * mul, "gate", Arms.ALL, "crescent")
	if light and n > 0:
		_gate_light(f, w, _crit_ring(h, w))


static func _gate(f: Fight, h: FightHero, w: WeaponState) -> void:
	if not w.started:
		w.started = true
		w.rings = 0
		w.g = 0
		w.fury = 0.0
		w.lit_n = 0
		w.echo = 0.0
		w.ea = 0.0
	var most: int = int(_n(f, "gate", "most"))
	if w.fury > 0.0:
		w.fury -= f.dt
	if w.g > 0 and not h.ward:
		h.ward = true
		h.ward_source = "gate"
	# Fury: each cleave is followed a moment later by a weaker second.
	if w.echo > 0.0:
		w.echo -= f.dt
		if w.echo <= 0.0:
			w.echo = 0.0
			_gate_cleave(f, h, w, w.ea, _n(f, "gate", "echo_mul"), false)
			w.fire = true
	if w.rings >= most:
		_gate_roar(f, h, w)
	if not Arms._due(f, w):
		return
	var target: Foe = Arms.nearest(f, h.x, h.y, _n(f, "gate", "reach") * _area(h))
	if target == null:
		return
	w.t = _n(f, "gate", "every") / _haste(h)
	var a: float = Arms.angle_to(h.x, h.y, target.x, target.y)
	_gate_cleave(f, h, w, a, 1.0, true)
	if w.fury > 0.0:
		w.echo = _n(f, "gate", "echo")
		w.ea = a
	if w.rings >= most:
		_gate_roar(f, h, w)


# The great roar at nine rings (ax4GateRoar).
static func _gate_roar(f: Fight, h: FightHero, w: WeaponState) -> void:
	var big: float = _n(f, "gate", "roar_r") * _area(h) * _wide(f, h)
	_escort(f, h, "gate", _blast(f, h, big, ArmsUnion._hero_dmg(f, h) * _n(f, "gate", "roar"), "gate", _n(f, "gate", "roar_stun"),
		0.0, true))
	w.rings = 0
	w.fire = true
	h.roared = f.time()
	f.vfx("roar_big", h, h.x, h.y, big)


# A spent guard: the counter-roar, and fury for a while (ax4GateCounter).
static func _gate_counter(f: Fight, h: FightHero, w: WeaponState) -> void:
	w.g -= 1
	var big: float = _n(f, "gate", "counter_r") * _area(h) * _wide(f, h)
	_escort(f, h, "gate", _blast(f, h, big, ArmsUnion._hero_dmg(f, h) * _n(f, "gate", "counter"), "gate",
		_n(f, "gate", "counter_stun"), 0.0, true))
	h.roared = f.time()
	w.fury = _n(f, "gate", "fury")
	w.fire = true
	f.vfx("riposte", h, h.x, h.y, big)
	f.vfx("roar", h, h.x, h.y, big)
