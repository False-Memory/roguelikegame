class_name ArmsCommon
extends RefCounted
## The eleven weapons any hero may take (the JavaScript game's artKits spirit ... hammer in src/weapons/arts.js and
## their helpers): Spirit Swords, Silk Ribbon, Earth Quake, Shadow Clone, Jade Bell, Storm of Knives, Thunder Palm,
## Wine Gourd, Dragon Spear, Talismans and Meteor Hammer. Static, with the Fight passed in; Arms runs them and owns
## the shots, zones and delayed strikes they make. Numbers in data/fight/weapons.json.
##
## Shifts from the JavaScript game, on purpose: the random draws for where things go come from the fight's stream
## (the JavaScript game uses Math.random); pictures draw none (the quake's and palm's pictures do in the JavaScript
## game); the awakened Jade Bell pulls loose qi (Loot.pull_qi).


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"spirit":
			_spirit(f, h, w, lv, awake)
		"ribbon":
			_ribbon(f, h, w, lv, awake)
		"quake":
			_quake(f, h, w, lv, awake)
		"shade":
			_shade(f, h, w, lv, awake)
		"bell":
			_bell(f, h, w, lv, awake)
		"knives":
			_knives(f, h, w, lv, awake)
		"palm":
			_palm(f, h, w, lv, awake)
		"gourd":
			_gourd(f, h, w, lv, awake)
		"spear":
			_spear(f, h, w, lv, awake)
		"talisman":
			_talisman(f, h, w, lv, awake)
		"hammer":
			_hammer(f, h, w, lv, awake)
		_:
			return false
	return true


static func run_later(f: Fight, h: FightHero, kind: int, rec: Dictionary) -> void:
	match kind:
		Arms.Later.RIBBON_LASH:
			var ang: float = rec["ang"]
			var reach: float = rec["reach"]
			var half: float = rec["half"]
			var dmg: float = rec["dmg"]
			_lash(f, h, ang, reach, half, dmg)
		Arms.Later.QUAKE_STOMP:
			var x: float = rec["x"]
			var y: float = rec["y"]
			var r: float = rec["r"]
			var dmg: float = rec["dmg"]
			var stun: float = rec["stun"]
			var push: float = rec["push"]
			_stomp(f, h, x, y, r, dmg, stun, push)
			f.vfx("after", h, x, y, r)
		Arms.Later.SPEAR_THRUST:
			var ang: float = rec["ang"]
			var length: float = rec["len"]
			var dmg: float = rec["dmg"]
			var both: bool = rec["both"]
			_thrust(f, h, ang, length, dmg, both)
		Arms.Later.SHADE_VOLLEY:
			if h.armory.weapons.has("shade") and h.ws.has("shade"):
				var w: WeaponState = h.ws["shade"]
				var lv: int = h.armory.weapons["shade"]
				shade_volley(f, h, w, lv, h.armory.awake.has("shade"))


# ---------- helpers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


## An entry of a weapon's per-level list (counts in weapons.json).
static func _at(f: Fight, id: String, key: String, lv: int) -> float:
	var g: Dictionary = f.data.weapons.get(id, {})
	var list: Array = g.get(key, [])
	var v: float = list[clampi(lv, 0, list.size() - 1)]
	return v


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _count(h: FightHero) -> int:
	return int(h.stats.get_stat("count"))


## Up to n different living foes within max_d of (x, y), picked at random from the fight's stream.
static func random_foes(f: Fight, x: float, y: float, max_d: float, n: int) -> Array[Foe]:
	var near: Array[Foe] = []
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead:
			continue
		var dx: float = e.x - x
		var dy: float = e.y - y
		if dx * dx + dy * dy < max_d * max_d:
			near.append(e)
	var take: int = mini(n, near.size())
	for i: int in take:
		var j: int = i + int(floorf(f.rng.next() * (near.size() - i)))
		var t: Foe = near[i]
		near[i] = near[j]
		near[j] = t
	near.resize(take)
	return near


## A lob from (x, y) that lands at (tx, ty) after flight seconds (its speed is not changed by gale).
static func lob(f: Fight, h: FightHero, x: float, y: float, tx: float, ty: float, flight: float, r: float, source: String,
		look: String) -> Attack:
	var dx: float = tx - x
	var dy: float = ty - y
	var s: Attack = Arms.shoot(f, h, x, y, DetMathV8.atan2_v8(dy, dx), sqrt(dx * dx + dy * dy) / flight, flight, r, 0.0, source, 0, look)
	if s != null:
		s.v = sqrt(dx * dx + dy * dy) / flight
		s.lob = true
	return s


# ---------- what lobs and bursting shots do ----------

## A wine gourd lands: a splash, then a pool that strikes (and, awakened, burns) the foes in it.
static func land(f: Fight, h: FightHero, s: Attack) -> void:
	Arms.blast(f, h, s.x, s.y, _n(f, "gourd", "splash_r") * _area(h), s.splash, s.source)
	var z: Attack = Arms.zone(f, h, s.x, s.y, s.pool_r, s.pool_life, _n(f, "gourd", "every"), s.dmg, "gourd",
		"dragonfire" if s.awake else "wine")
	z.burn = s.dmg * _n(f, "gourd", "burn_mul") if s.awake else 0.0
	z.spread = "dragon" if s.awake else ""
	f.vfx("splash_awake" if s.awake else "splash", h, s.x, s.y, s.pool_r)


## A talisman bursts on the first foe it touches; awakened, it leaves a burning sigil.
static func boom(f: Fight, h: FightHero, s: Attack) -> void:
	Arms.blast(f, h, s.x, s.y, s.blast, s.dmg, s.source)
	f.vfx("boom_sigil" if s.awake else "boom", h, s.x, s.y, s.blast)
	if s.awake:
		Arms.zone(f, h, s.x, s.y, s.blast * _n(f, "talisman", "sigil_r"), _n(f, "talisman", "sigil_life"),
			_n(f, "talisman", "sigil_every"), s.dmg * _n(f, "talisman", "sigil_mul"), s.source, "sigil")


# ---------- the weapons ----------

## Spirit Swords: flying swords circle the hero and take turns lunging through foes.
static func _spirit(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var dmg: float = Arms.base(f, h, "spirit") * _n(f, "spirit", "mul") * Arms._step_mul(f, lv, "spirit")
	var n: int = int(_n(f, "spirit", "awake_n") if awake else (_n(f, "spirit", "n4") if lv >= 4 else _n(f, "spirit", "n")))
	var cd: float = _n(f, "spirit", "cd") * (_n(f, "spirit", "cd3") if lv >= 3 else 1.0)
	var range_d: float = _n(f, "spirit", "range") * (_n(f, "spirit", "range5") if lv >= 5 else 1.0)
	spirit_swords(f, h, w, n, dmg, cd, range_d, "spirit")


## Flying swords that circle the hero and take turns lunging through foes (Spirit Swords, Myriad Swords).
static func spirit_swords(f: Fight, h: FightHero, w: WeaponState, n: int, dmg: float, cd: float, range_d: float,
		source: String) -> void:
	while w.orbs.size() < n:
		var o: WeaponState.Orb = WeaponState.Orb.new()
		o.x = h.x
		o.y = h.y
		w.orbs.append(o)
	w.orbs.resize(n)
	w.spin += f.dt * _n(f, "spirit", "spin")
	var orbit: float = _n(f, "spirit", "orbit") * _area(h)
	for i: int in n:
		var b: WeaponState.Orb = w.orbs[i]
		var ang: float = w.spin + i * TAU / n
		var ox: float = h.x + DetMathV8.cos_v8(ang) * orbit
		var oy: float = h.y + DetMathV8.sin_v8(ang) * orbit
		if b.mode == 0:
			b.x = ox
			b.y = oy
			b.a = ang + PI / 2.0
			for e: Foe in Arms.within(f, b.x, b.y, _n(f, "spirit", "touch_r")):
				if Arms.cooled(f, e, source + "Touch", _n(f, "spirit", "touch_cd")):
					Arms.hit(f, h, e, dmg * _n(f, "spirit", "touch_mul"), source)
			continue
		var tx: float = b.tx if b.mode == 1 else ox
		var ty: float = b.ty if b.mode == 1 else oy
		var d: float = sqrt((tx - b.x) * (tx - b.x) + (ty - b.y) * (ty - b.y))
		var step: float = (_n(f, "spirit", "lunge_v") if b.mode == 1 else _n(f, "spirit", "return_v")) * f.dt
		b.a = DetMathV8.atan2_v8(ty - b.y, tx - b.x)
		if d <= step:
			b.x = tx
			b.y = ty
			b.mode = 2 if b.mode == 1 else 0
		else:
			b.x += (tx - b.x) / d * step
			b.y += (ty - b.y) / d * step
		if b.mode == 1:
			for e: Foe in Arms.within(f, b.x, b.y, _n(f, "spirit", "hit_r")):
				if not b.hits.has(e.id):
					b.hits[e.id] = true
					Arms.hit(f, h, e, dmg, source)
	if not Arms._due(f, w):
		return
	var idle: WeaponState.Orb = null
	for b: WeaponState.Orb in w.orbs:
		if b.mode == 0:
			idle = b
			break
	if idle == null:
		return
	var target: Foe = Arms.nearest(f, idle.x, idle.y, range_d)
	if target == null:
		return
	w.t = cd / (h.stats.get_stat("haste") * (1.0 + _n(f, "spirit", "per_blade") * (n - 1)))
	var a: float = Arms.angle_to(idle.x, idle.y, target.x, target.y)
	idle.mode = 1
	idle.hits.clear()
	idle.tx = target.x + DetMathV8.cos_v8(a) * _n(f, "spirit", "past")
	idle.ty = target.y + DetMathV8.sin_v8(a) * _n(f, "spirit", "past")


## Silk Ribbon: a lash in front that drags foes along the swing; at level 4 a second lash behind.
static func _ribbon(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var reach: float = _n(f, "ribbon", "reach") * _area(h) * (_n(f, "ribbon", "reach3") if lv >= 3 else 1.0)
	var half: float = PI if awake else (_n(f, "ribbon", "half3") if lv >= 3 else _n(f, "ribbon", "half")) * PI / 180.0
	var ang: float = DetMathV8.atan2_v8(h.dy, h.dx)
	var back: bool = lv >= 4 and not awake
	if not _arc_has(f, h, ang, reach, half) and not (back and _arc_has(f, h, ang + PI, reach, half)):
		return
	w.t = _n(f, "ribbon", "cd") / (h.stats.get_stat("haste") * (_n(f, "ribbon", "fast5") if lv >= 5 else 1.0))
	var dmg: float = Arms.base(f, h, "ribbon") * _n(f, "ribbon", "mul") * Arms._step_mul(f, lv, "ribbon") \
		* (_n(f, "ribbon", "awake_mul") if awake else 1.0)
	_lash(f, h, ang, reach, half, dmg)
	if back:
		Arms.later(f, _n(f, "ribbon", "back_after"), {"kind": Arms.Later.RIBBON_LASH, "hero": h.seat, "ang": ang + PI,
			"reach": reach, "half": half, "dmg": dmg})
	if awake:
		for k: int in int(_n(f, "ribbon", "petals")):
			var a: float = f.rng.next() * TAU
			var d: float = reach * (_n(f, "ribbon", "petal_near") + f.rng.next() * _n(f, "ribbon", "petal_spread"))
			Arms.zone(f, h, h.x + DetMathV8.cos_v8(a) * d, h.y + DetMathV8.sin_v8(a) * d, _n(f, "ribbon", "petal_r") * _area(h),
				_n(f, "ribbon", "petal_life"), _n(f, "ribbon", "petal_every"), dmg * _n(f, "ribbon", "petal_mul"), "ribbon", "petals")


static func _arc_has(f: Fight, h: FightHero, a: float, reach: float, half: float) -> bool:
	for e: Foe in f.foes:
		if e.hp > 0.0 and not e.dead and Arms.in_arc(e, h.x, h.y, reach, a, half):
			return true
	return false


static func _lash(f: Fight, h: FightHero, ang: float, reach: float, half: float, dmg: float) -> void:
	var spin: float = 1.0 if f.rng.next() < 0.5 else -1.0
	# Awakened, the lash is a full circle (half PI): the aurora picture.
	# The picture reads the swing's turn (1 or -1) from x2.
	f.vfx("aurora" if half >= PI else "ribbon", h, h.x, h.y, reach, ang, half, spin)
	var drag: float = _n(f, "ribbon", "drag")
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead or not Arms.in_arc(e, h.x, h.y, reach, ang, half):
			continue
		Arms.hit(f, h, e, dmg, "ribbon")
		if e.hp <= 0.0:
			continue
		# Drags the foe along the swing, and slightly toward its tip.
		var t: float = Arms.angle_to(h.x, h.y, e.x, e.y) + spin * PI / 2.0
		f.knock(e, e.x - DetMathV8.cos_v8(t) * drag, e.y - DetMathV8.sin_v8(t) * drag, _n(f, "ribbon", "push"))


## Earth Quake: a stomp that stuns and throws back; awakened, five peaks and two aftershocks.
static func _quake(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var big: float = _n(f, "quake", "reach") * _area(h) * (_n(f, "quake", "reach3") if lv >= 3 else 1.0)
	if not Arms.any(f, h.x, h.y, big):
		return
	w.t = _n(f, "quake", "cd") * (_n(f, "quake", "cd4") if lv >= 4 else 1.0) / h.stats.get_stat("haste")
	var dmg: float = Arms.base(f, h, "quake") * _n(f, "quake", "mul") * Arms._step_mul(f, lv, "quake")
	var stun: float = _n(f, "quake", "stun4") if lv >= 4 else _n(f, "quake", "stun")
	var x: float = h.x
	var y: float = h.y
	_stomp(f, h, x, y, big, dmg, stun, _n(f, "quake", "push"))
	f.vfx("collapse" if awake else "stomp", h, x, y, big)
	if not awake:
		return
	var turn: float = f.rng.next() * TAU
	var peaks: int = int(_n(f, "quake", "peaks"))
	for k: int in peaks:
		var a: float = turn + k * TAU / peaks
		var px: float = x + DetMathV8.cos_v8(a) * big * _n(f, "quake", "peak_at")
		var py: float = y + DetMathV8.sin_v8(a) * big * _n(f, "quake", "peak_at")
		Arms.ground(f, px, py, _n(f, "quake", "peak_r") * _area(h), dmg * _n(f, "quake", "peak_mul"))
		f.vfx("peak", h, px, py, _n(f, "quake", "peak_r") * _area(h))
		for e: Foe in Arms.within(f, px, py, _n(f, "quake", "peak_r") * _area(h)):
			Arms.hit(f, h, e, dmg * _n(f, "quake", "peak_mul"), "quake")
			if e.hp > 0.0:
				e.statuses.afflict("stun", stun)
	var after: float = dmg * _n(f, "quake", "after_mul")
	var after_stun: float = stun * _n(f, "quake", "after_stun")
	Arms.later(f, _n(f, "quake", "after1"), {"kind": Arms.Later.QUAKE_STOMP, "hero": h.seat, "x": x, "y": y,
		"r": big * _n(f, "quake", "after1_r"), "dmg": after, "stun": after_stun, "push": _n(f, "quake", "after_push")})
	Arms.later(f, _n(f, "quake", "after2"), {"kind": Arms.Later.QUAKE_STOMP, "hero": h.seat, "x": x, "y": y,
		"r": big * _n(f, "quake", "after2_r"), "dmg": after, "stun": after_stun, "push": _n(f, "quake", "after_push")})


static func _stomp(f: Fight, h: FightHero, x: float, y: float, r: float, dmg: float, stun: float, push: float) -> void:
	Arms.ground(f, x, y, r, dmg)
	for e: Foe in Arms.within(f, x, y, r):
		Arms.hit(f, h, e, dmg, "quake")
		if e.hp > 0.0:
			e.statuses.afflict("stun", stun)
			f.knock(e, x, y, push)


## Shadow Clone: clones follow behind and throw daggers with the hero's (or on their own without Twin Daggers).
static func _shade(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	shade_follow(f, h, w, 2 if awake else 1)
	if not h.armory.weapons.has("daggers") and Arms._due(f, w) and Arms.any(f, h.x, h.y, _n(f, "shade", "alone_range")):
		w.t = _n(f, "shade", "alone_cd") / h.stats.get_stat("haste")
		shade_volley(f, h, w, lv, awake)


## Shadow clones trail behind the hero (side by side when there are two).
static func shade_follow(f: Fight, h: FightHero, w: WeaponState, n: int) -> void:
	while w.orbs.size() < n:
		var o: WeaponState.Orb = WeaponState.Orb.new()
		o.x = h.x
		o.y = h.y
		w.orbs.append(o)
	w.orbs.resize(n)
	var k: float = minf(1.0, f.dt * _n(f, "shade", "follow"))
	var behind: float = _n(f, "shade", "behind")
	for i: int in n:
		var c: WeaponState.Orb = w.orbs[i]
		var side: float = ((1.0 if i > 0 else -1.0) * _n(f, "shade", "side")) if n > 1 else 0.0
		var tx: float = h.x - h.dx * behind - h.dy * side
		var ty: float = h.y - h.dy * behind + h.dx * side
		c.x += (tx - c.x) * k
		c.y += (ty - c.y) * k
		c.flash -= f.dt


static func shade_volley(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var dlv: int = h.armory.weapons.get("daggers", 1)
	var dmg: float = Arms.dagger_dmg(f, h, dlv) * Arms._step_mul(f, lv, "shade")
	var crit: float = (_n(f, "shade", "crit5") if lv >= 5 else 0.0) + (_n(f, "shade", "awake_crit") if awake else 0.0)
	for c: WeaponState.Orb in w.orbs:
		var t: Foe = Arms.nearest(f, c.x, c.y, _n(f, "shade", "range"))
		if t == null:
			continue
		var shots: Array[Attack] = Arms.volley(f, h, c.x, c.y, Arms.angle_to(c.x, c.y, t.x, t.y),
			int(_n(f, "shade", "n")) + (1 if lv >= 3 else 0) + _count(h), _n(f, "daggers", "gap"), _n(f, "daggers", "v"),
			_n(f, "shade", "life"), _n(f, "daggers", "r"), dmg, "shade", 0, "shadow")
		for s: Attack in shots:
			s.crit = crit
		c.flash = _n(f, "shade", "flash")
		w.fire = true


## Jade Bell: a ring of sound around the hero every two seconds; awakened, wider, and it heals.
static func _bell(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	w.t = (_n(f, "bell", "cd5") if lv >= 5 else _n(f, "bell", "cd")) / h.stats.get_stat("haste")
	var r: float = _n(f, "bell", "r") * _area(h) * (_n(f, "bell", "r3") if lv >= 3 else 1.0) * (_n(f, "bell", "awake_r") if awake else 1.0)
	Arms.blast(f, h, h.x, h.y, r, Arms.base(f, h, "bell") * _n(f, "bell", "mul") * Arms._step_mul(f, lv, "bell")
		* (_n(f, "bell", "awake_mul") if awake else 1.0), "bell")
	f.vfx("chime" if awake else "bell", h, h.x, h.y, r)
	if awake:
		f.heal(h, _n(f, "bell", "heal"))
		Loot.pull_qi(f, h, _n(f, "bell", "pull"))


## Storm of Knives: knives at random foes nearby; awakened, four blades also circle the hero.
static func _knives(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if awake:
		var ring_dmg: float = Arms.base(f, h, "knives") * _n(f, "knives", "mul")
		blade_ring(f, h, w, int(_n(f, "knives", "ring_n")), _n(f, "knives", "ring_r") * _area(h), _n(f, "knives", "ring_spin"),
			ring_dmg, "knives")
	if not Arms._due(f, w):
		return
	var n: int = int(_at(f, "knives", "counts", lv)) + _count(h)
	var targets: Array[Foe] = random_foes(f, h.x, h.y, _n(f, "knives", "range"), n)
	if targets.is_empty():
		return
	w.t = _n(f, "knives", "cd") / h.stats.get_stat("haste")
	var dmg: float = Arms.base(f, h, "knives") * _n(f, "knives", "mul") * (_n(f, "knives", "dmg3") if lv >= 3 else 1.0)
	var pierce: int = (1 if lv >= 5 else 0) + int(h.stats.get_stat("pierce"))
	for i: int in n:
		var e: Foe = targets[i % targets.size()]
		var a: float = Arms.angle_to(h.x, h.y, e.x, e.y)
		if i >= targets.size():
			a += (f.rng.next() - 0.5) * _n(f, "knives", "spread")
		Arms.shoot(f, h, h.x, h.y, a, _n(f, "knives", "v"), _n(f, "knives", "life"), _n(f, "knives", "r"), dmg, "knives", pierce, "knife")


## Blades circling the hero at radius r, each striking a foe at most every ring_cd seconds.
static func blade_ring(f: Fight, h: FightHero, w: WeaponState, n: int, r: float, speed: float, dmg: float, source: String) -> void:
	w.spin2 += f.dt * speed
	for j: int in n:
		var a: float = w.spin2 + j * TAU / n
		for e: Foe in Arms.within(f, h.x + DetMathV8.cos_v8(a) * r, h.y + DetMathV8.sin_v8(a) * r, _n(f, "knives", "ring_hit_r")):
			if Arms.cooled(f, e, source + "Ring", _n(f, "knives", "ring_cd")):
				Arms.hit(f, h, e, dmg, source)


## Thunder Palm: lightning strikes random foes nearby.
static func _palm(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var n: int = int(_at(f, "palm", "counts", lv)) + (int(_n(f, "palm", "awake_n")) if awake else 0)
	var targets: Array[Foe] = random_foes(f, h.x, h.y, _n(f, "palm", "range"), n)
	if targets.is_empty():
		return
	w.t = (_n(f, "palm", "cd5") if lv >= 5 else _n(f, "palm", "cd")) * (_n(f, "palm", "awake_cd") if awake else 1.0) / h.stats.get_stat("haste")
	var dmg: float = Arms.base(f, h, "palm") * _n(f, "palm", "mul") * Arms._step_mul(f, lv, "palm") * (_n(f, "palm", "awake_mul") if awake else 1.0)
	for e: Foe in targets:
		f.vfx("heavens" if awake else "bolt", h, e.x, e.y)
		Arms.hit(f, h, e, dmg, "palm")


## Wine Gourd: gourds lobbed at random foes; each splashes and leaves a pool.
static func _gourd(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var n: int = 1 + (1 if lv >= 3 else 0) + _count(h)
	var targets: Array[Foe] = random_foes(f, h.x, h.y, _n(f, "gourd", "range"), n)
	if targets.is_empty():
		return
	w.t = _n(f, "gourd", "cd") / h.stats.get_stat("haste")
	var b: float = Arms.base(f, h, "gourd") * Arms._step_mul(f, lv, "gourd")
	var pool_r: float = _n(f, "gourd", "pool_r") * _area(h) * (_n(f, "gourd", "pool_r4") if lv >= 4 else 1.0) * (_n(f, "gourd", "awake_r") if awake else 1.0)
	for i: int in n:
		var e: Foe = targets[i % targets.size()]
		var spare: float = _n(f, "gourd", "spare") if i >= targets.size() else 0.0
		var tx: float = e.x + (f.rng.next() - 0.5) * 2.0 * spare
		var ty: float = e.y + (f.rng.next() - 0.5) * 2.0 * spare
		var s: Attack = lob(f, h, h.x, h.y, tx, ty, _n(f, "gourd", "flight"), _n(f, "gourd", "r"), "gourd", "gourd")
		if s == null:
			continue
		s.pool_r = pool_r
		s.pool_life = _n(f, "gourd", "life2") if lv >= 2 else _n(f, "gourd", "life")
		s.dmg = b * _n(f, "gourd", "pool_mul")
		s.splash = b * _n(f, "gourd", "splash_mul")
		s.awake = awake


## Dragon Spear: a thrust along the way the hero moves, or at the nearest foe near that way.
static func _spear(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var length: float = _n(f, "spear", "len") * _area(h) * (_n(f, "spear", "len3") if lv >= 3 else 1.0)
	var aim: Array[float] = _spear_aim(f, h, length, awake)
	if aim.is_empty():
		return
	var ang: float = aim[0]
	w.t = _n(f, "spear", "cd") / h.stats.get_stat("haste")
	var dmg: float = Arms.base(f, h, "spear") * _n(f, "spear", "mul") * Arms._step_mul(f, lv, "spear")
	_thrust(f, h, ang, length, dmg, awake)
	if lv >= 4:
		Arms.later(f, _n(f, "spear", "again_after"), {"kind": Arms.Later.SPEAR_THRUST, "hero": h.seat, "ang": ang,
			"len": length, "dmg": dmg * _n(f, "spear", "again_mul"), "both": awake})
	if awake:
		Arms.shoot(f, h, h.x, h.y, ang, _n(f, "spear", "awake_v"), _n(f, "spear", "awake_life"), _n(f, "spear", "awake_r") * _area(h),
			dmg * _n(f, "spear", "awake_mul"), "spear", Arms.ALL, "dragon")


# The aim, as a list of one angle, or empty when there is nothing to thrust at.
static func _spear_aim(f: Fight, h: FightHero, length: float, both: bool) -> Array[float]:
	var move: float = DetMathV8.atan2_v8(h.dy, h.dx)
	var width: float = _n(f, "spear", "width")
	if h.moving and (not Arms.in_line(f, h.x, h.y, move, length, width).is_empty()
			or both and not Arms.in_line(f, h.x, h.y, move + PI, length, width).is_empty()):
		return [move]
	var off_most: float = _n(f, "spear", "aim_off")
	var best: Array[float] = []
	var best_d: float = INF
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead:
			continue
		var dx: float = e.x - h.x
		var dy: float = e.y - h.y
		var d: float = sqrt(dx * dx + dy * dy)
		var a: float = DetMathV8.atan2_v8(dy, dx)
		var off: float = absf(Arms.angle_diff(move, a))
		if d > length + e.r or d >= best_d:
			continue
		if h.moving and off > off_most and not (both and PI - off <= off_most):
			continue
		best = [a]
		best_d = d
	return best


static func _thrust(f: Fight, h: FightHero, ang: float, length: float, dmg: float, both: bool) -> void:
	var dirs: Array[float] = [ang]
	if both:
		dirs.append(ang + PI)
	for a: float in dirs:
		f.vfx("azure" if both else "thrust", h, h.x, h.y, length, a)
		for e: Foe in Arms.in_line(f, h.x, h.y, a, length, _n(f, "spear", "width")):
			Arms.hit(f, h, e, dmg, "spear")
			if e.hp > 0.0:
				f.knock(e, h.x, h.y, _n(f, "spear", "push"))


## Talismans: homing paper charms that burst on the first foe they touch.
static func _talisman(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var n: int = int(_n(f, "talisman", "n")) + (1 if lv >= 3 else 0) + _count(h)
	var targets: Array[Foe] = random_foes(f, h.x, h.y, _n(f, "talisman", "range"), n)
	if targets.is_empty():
		return
	w.t = _n(f, "talisman", "cd") / h.stats.get_stat("haste")
	var dmg: float = Arms.base(f, h, "talisman") * _n(f, "talisman", "mul") * Arms._step_mul(f, lv, "talisman")
	var blast: float = _n(f, "talisman", "blast") * _area(h) * (_n(f, "talisman", "blast4") if lv >= 4 else 1.0)
	for i: int in n:
		var e: Foe = targets[i % targets.size()]
		var a: float = Arms.angle_to(h.x, h.y, e.x, e.y) + (f.rng.next() - 0.5) * _n(f, "talisman", "spread")
		var s: Attack = Arms.shoot(f, h, h.x, h.y, a, _n(f, "talisman", "v"), _n(f, "talisman", "life"), _n(f, "talisman", "r"),
			dmg, "talisman", 0, "sunseal" if awake else "talisman")
		if s == null:
			continue
		s.target = e
		s.turn = _n(f, "talisman", "turn")
		s.steer = Arms.Steer.HOME
		s.boom = true
		s.blast = blast
		s.awake = awake


## Meteor Hammer: a hammer on a chain circles the hero and lashes out at a foe in reach; awakened, two that slam
## down every three seconds.
static func _hammer(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var dmg: float = Arms.base(f, h, "hammer") * _n(f, "hammer", "mul") * Arms._step_mul(f, lv, "hammer")
	var n: int = 2 if awake else 1
	var orbit: float = _n(f, "hammer", "orbit") * _area(h)
	var head: float = _n(f, "hammer", "head") * (_n(f, "hammer", "head4") if lv >= 4 else 1.0)
	var push: float = _n(f, "hammer", "push") * (_n(f, "hammer", "push4") if lv >= 4 else 1.0)
	var fling: float = _n(f, "hammer", "fling") * (_n(f, "hammer", "fling3") if lv >= 3 else 1.0)
	hammers(f, h, w, n, orbit, _n(f, "hammer", "spin") * (_n(f, "hammer", "spin3") if lv >= 3 else 1.0), head, dmg, push,
		"hammer", fling)
	# Falling Star: every three seconds both hammers slam down where they are.
	if not awake or not Arms._due(f, w):
		return
	var star_r: float = _n(f, "hammer", "star_r") * _area(h)
	var any_near: bool = false
	for hd: WeaponState.Orb in w.orbs:
		any_near = any_near or Arms.any(f, hd.x, hd.y, star_r)
	if not any_near:
		return
	w.t = _n(f, "hammer", "star_cd") / h.stats.get_stat("haste")
	for hd: WeaponState.Orb in w.orbs:
		f.vfx("meteor", h, hd.x, hd.y, star_r)
		Arms.ground(f, hd.x, hd.y, star_r, dmg * _n(f, "hammer", "star_mul"))
		for e: Foe in Arms.within(f, hd.x, hd.y, star_r):
			Arms.hit(f, h, e, dmg * _n(f, "hammer", "star_mul"), "hammer")
			if e.hp > 0.0:
				e.statuses.afflict("stun", _n(f, "hammer", "star_stun"))


## Hammers on chains circling the hero. With fling (seconds, 0 for none) one head at a time lashes out along its
## chain at a foe in reach, then swings back into orbit (Meteor Hammer, Iron Tempest).
static func hammers(f: Fight, h: FightHero, w: WeaponState, n: int, orbit: float, speed: float, head: float, dmg: float,
		push: float, source: String, fling: float) -> void:
	w.spin += f.dt * speed
	while w.orbs.size() < n:
		var o: WeaponState.Orb = WeaponState.Orb.new()
		o.x = h.x
		o.y = h.y
		w.orbs.append(o)
	w.orbs.resize(n)
	for j: int in n:
		var hd: WeaponState.Orb = w.orbs[j]
		var a: float = w.spin + j * TAU / n
		var ox: float = h.x + DetMathV8.cos_v8(a) * orbit
		var oy: float = h.y + DetMathV8.sin_v8(a) * orbit
		hd.a = a
		hd.r = head
		if hd.mode == 0:
			hd.x = ox
			hd.y = oy
		else:
			var tx: float = hd.tx if hd.mode == 1 else ox
			var ty: float = hd.ty if hd.mode == 1 else oy
			var d: float = sqrt((tx - hd.x) * (tx - hd.x) + (ty - hd.y) * (ty - hd.y))
			var step: float = _n(f, "hammer", "v") * f.dt
			if d <= step:
				hd.x = tx
				hd.y = ty
				hd.mode = 2 if hd.mode == 1 else 0
			else:
				hd.x += (tx - hd.x) / d * step
				hd.y += (ty - hd.y) / d * step
		for e: Foe in Arms.within(f, hd.x, hd.y, head):
			if not Arms.cooled(f, e, source + "Head", _n(f, "hammer", "head_cd")):
				continue
			Arms.hit(f, h, e, dmg, source)
			if e.hp > 0.0:
				f.knock(e, h.x, h.y, push)
	if not (fling > 0.0):
		return
	w.fling -= f.dt
	if w.fling <= 0.0:
		var idle: WeaponState.Orb = null
		for x: WeaponState.Orb in w.orbs:
			if x.mode == 0:
				idle = x
				break
		var target: Foe = Arms.nearest(f, h.x, h.y, _n(f, "hammer", "reach") * _area(h)) if idle != null else null
		if target != null and sqrt((target.x - h.x) * (target.x - h.x) + (target.y - h.y) * (target.y - h.y)) > orbit * _n(f, "hammer", "near"):
			w.fling = fling / h.stats.get_stat("haste")
			w.fire = true
			var ta: float = Arms.angle_to(h.x, h.y, target.x, target.y)
			idle.mode = 1
			idle.tx = target.x + DetMathV8.cos_v8(ta) * _n(f, "hammer", "past")
			idle.ty = target.y + DetMathV8.sin_v8(ta) * _n(f, "hammer", "past")
