class_name ArmsWide
extends RefCounted
## The wider arsenal (the owner, 22 December 2026; data/fight/arts_wide.json): ten weapons any hero may take, the
## passives and inscriptions that act, and the unions built on them. Static, with the Fight passed in; Arms runs the
## weapons and owns the shots, zones and delayed strikes. Nothing here runs unless a hero holds one of these arts,
## and the cards deal them only when the armory's wide is on (rules.json wide_arsenal), so a fight without them is
## exactly as before. Numbers: data/fight/arts_wide.json "weapons" (read into FightData.weapons).
##
## A union of the wider arsenal keeps both its weapons firing, awake, their damage times part_mul, and every
## bond.every fires of its first weapon a bond strike lands at the nearest foe: blast, ring, chain, pull or zone.


static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


static func _w(f: Fight, key: String) -> float:
	return Arms._n(f, "wide", key)


static func _wat(f: Fight, key: String, lv: int) -> float:
	return ArmsCommon._at(f, "wide", key, lv)


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _dmg(f: Fight, h: FightHero, id: String, lv: int) -> float:
	return Arms.base(f, h, id) * _n(f, id, "mul") * Arms._step_mul(f, lv, id)


static func _cd(f: Fight, h: FightHero, w: WeaponState, id: String, lv: int) -> void:
	w.t = _n(f, id, "cd") / Arms._haste(f, h, lv)


static func _facing(h: FightHero) -> float:
	return DetMathV8.atan2_v8(h.dy, h.dx)


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"whip":
			_whip(f, h, w, lv, awake)
		"ropedart":
			_ropedart(f, h, w, lv, awake)
		"crane":
			_crane(f, h, w, lv, awake)
		"cymbals":
			_cymbals(f, h, w, lv, awake)
		"censer":
			_censer(f, h, w, lv, awake)
		"hooks":
			_hooks(f, h, w, lv, awake)
		"sealstamp":
			_sealstamp(f, h, w, lv, awake)
		"kite":
			_kite(f, h, w, lv, awake)
		"drum":
			_drum(f, h, w, lv, awake)
		"needles":
			_needles(f, h, w, lv, awake)
		_:
			return false
	return true


## The foe at the heart of the thickest crowd near (x, y): of up to `samples` foes drawn at random, the one with the
## most foes within `near`; null when none is in range.
static func densest(f: Fight, x: float, y: float, range_d: float, samples: int, near: float) -> Foe:
	var best: Foe = null
	var most: int = -1
	for e: Foe in ArmsCommon.random_foes(f, x, y, range_d, samples):
		var n: int = Arms.within(f, e.x, e.y, near).size()
		if n > most:
			most = n
			best = e
	return best


# ---------- the weapons ----------

## Nine-Section Whip: a wide lash the way the hero faces; awakened, behind as well, and it slows.
static func _whip(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	_cd(f, h, w, "whip", lv)
	var reach: float = _n(f, "whip", "reach") * _area(h) * (_n(f, "whip", "reach3") if lv >= 3 else 1.0)
	var half: float = _n(f, "whip", "half")
	var dmg: float = _dmg(f, h, "whip", lv)
	var ang: float = _facing(h)
	_lash(f, h, ang, reach, half, dmg, awake)
	if awake:
		_lash(f, h, ang + PI, reach, half, dmg * _n(f, "whip", "back_mul"), true)


static func _lash(f: Fight, h: FightHero, ang: float, reach: float, half: float, dmg: float, slow: bool) -> void:
	Arms.ground(f, h.x, h.y, reach, dmg)
	var struck: Array[Foe] = []
	for e: Foe in Arms.within(f, h.x, h.y, reach + 40.0):
		if Arms.in_arc(e, h.x, h.y, reach, ang, half):
			struck.append(e)
	for e: Foe in struck:
		Arms.hit(f, h, e, dmg, "whip")
		if slow and e.hp > 0.0:
			e.statuses.afflict("slow", _n(f, "whip", "slow"))
	f.vfx("whiplash", h, h.x, h.y, reach, ang, half)


## Rope Dart: a dart on a cord at the farthest foe in range cuts all in its line and drags that foe back.
static func _ropedart(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var range_d: float = _n(f, "ropedart", "range")
	var n: int = int(_n(f, "ropedart", "n3") if lv >= 3 else _n(f, "ropedart", "n")) + (int(_n(f, "ropedart", "awake_n")) if awake else 0)
	var far: Array[Foe] = []
	for i: int in n:
		var best: Foe = null
		var bd: float = -1.0
		for e: Foe in f.foes:
			if not (e.hp > 0.0) or e.dead or far.has(e):
				continue
			var dx: float = e.x - h.x
			var dy: float = e.y - h.y
			var d2: float = dx * dx + dy * dy
			if d2 < range_d * range_d and d2 > bd:
				bd = d2
				best = e
		if best == null:
			break
		far.append(best)
	if far.is_empty():
		return
	_cd(f, h, w, "ropedart", lv)
	var dmg: float = _dmg(f, h, "ropedart", lv)
	for t: Foe in far:
		var ang: float = Arms.angle_to(h.x, h.y, t.x, t.y)
		var length: float = sqrt((t.x - h.x) * (t.x - h.x) + (t.y - h.y) * (t.y - h.y))
		for e: Foe in Arms.in_line(f, h.x, h.y, ang, length, _n(f, "ropedart", "width")):
			Arms.hit(f, h, e, dmg, "ropedart")
		if t.hp > 0.0:
			# Knocked away from a point beyond it: toward the hero.
			f.knock(t, t.x + (t.x - h.x), t.y + (t.y - h.y), _n(f, "ropedart", "pull"))
			if awake:
				t.statuses.afflict("stun", _n(f, "ropedart", "stun"))
		f.vfx("ropeline", h, h.x, h.y, length, ang)


## Crane-Feather Volley: arrows rain on the thickest crowd a moment after they are loosed.
static func _crane(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var t: Foe = densest(f, h.x, h.y, _n(f, "crane", "range"), int(_n(f, "crane", "samples")), _n(f, "crane", "near"))
	if t == null:
		return
	_cd(f, h, w, "crane", lv)
	var n: int = int(_n(f, "crane", "n")) + (int(_n(f, "crane", "n3")) if lv >= 3 else 0) \
		+ (int(_n(f, "crane", "awake_n")) if awake else 0) + ArmsCommon._count(h)
	var dmg: float = _dmg(f, h, "crane", lv) * (_n(f, "crane", "awake_mul") if awake else 1.0)
	var spread: float = _n(f, "crane", "spread") * _area(h)
	var r: float = _n(f, "crane", "r") * _area(h)
	for i: int in n:
		var x: float = t.x + (f.rng.next() - 0.5) * 2.0 * spread
		var y: float = t.y + (f.rng.next() - 0.5) * 2.0 * spread
		Arms.later(f, _n(f, "crane", "delay"), {"kind": Arms.Later.WIDE_RAIN, "hero": h.seat, "x": x, "y": y, "r": r,
			"dmg": dmg, "src": "crane", "stun": 0.0})


## Spinning Cymbals: discs that bounce from foe to foe.
static func _cymbals(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var t: Foe = Arms.nearest(f, h.x, h.y, _n(f, "cymbals", "range"))
	if t == null:
		return
	_cd(f, h, w, "cymbals", lv)
	var n: int = int(_n(f, "cymbals", "n")) + (int(_n(f, "cymbals", "awake_n")) if awake else 0) + ArmsCommon._count(h)
	var bounce: int = int(_n(f, "cymbals", "bounce")) + (int(_n(f, "cymbals", "bounce3")) if lv >= 3 else 0) \
		+ (int(_n(f, "cymbals", "awake_bounce")) if awake else 0)
	var dmg: float = _dmg(f, h, "cymbals", lv) * (_n(f, "cymbals", "awake_mul") if awake else 1.0)
	var shots: Array[Attack] = Arms.volley(f, h, h.x, h.y, Arms.angle_to(h.x, h.y, t.x, t.y), n, 0.35, _n(f, "cymbals", "v"),
		_n(f, "cymbals", "life"), _n(f, "cymbals", "r"), dmg, "cymbals", 0, "cymbal")
	for s: Attack in shots:
		s.on_hit = Arms.OnHit.RICOCHET
		s.bounce = bounce


## Incense Censer: smoke at the hero's feet that slows and hurts; awakened, it burns and lingers.
static func _censer(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	if not Arms.any(f, h.x, h.y, _n(f, "censer", "r") * 2.0 * _area(h)):
		return
	_cd(f, h, w, "censer", lv)
	var r: float = _n(f, "censer", "r") * _area(h) * (_n(f, "censer", "r3") if lv >= 3 else 1.0)
	var life: float = _n(f, "censer", "life") + (_n(f, "censer", "awake_life") if awake else 0.0)
	var dmg: float = _dmg(f, h, "censer", lv)
	var z: Attack = Arms.zone(f, h, h.x, h.y, r, life, _n(f, "censer", "every"), dmg, "censer", "smoke")
	z.slow = _n(f, "censer", "slow")
	z.burn = dmg * _n(f, "censer", "burn_mul") if awake else 0.0
	f.vfx("smokepuff", h, h.x, h.y, r)


## Twin Hook Swords: a sweep in front, then one behind; awakened, both at once and harder.
static func _hooks(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	if not Arms.any(f, h.x, h.y, _n(f, "hooks", "reach") * 1.5 * _area(h)):
		return
	_cd(f, h, w, "hooks", lv)
	var reach: float = _n(f, "hooks", "reach") * _area(h) * (_n(f, "hooks", "reach3") if lv >= 3 else 1.0)
	var dmg: float = _dmg(f, h, "hooks", lv) * (_n(f, "hooks", "awake_mul") if awake else 1.0)
	var ang: float = _facing(h)
	var half: float = _n(f, "hooks", "half")
	if awake or not w.odd:
		_hook(f, h, ang, reach, half, dmg)
	if awake or w.odd:
		_hook(f, h, ang + PI, reach, half, dmg)
	w.odd = not w.odd


static func _hook(f: Fight, h: FightHero, ang: float, reach: float, half: float, dmg: float) -> void:
	Arms.ground(f, h.x, h.y, reach, dmg)
	var struck: Array[Foe] = []
	for e: Foe in Arms.within(f, h.x, h.y, reach + 40.0):
		if Arms.in_arc(e, h.x, h.y, reach, ang, half):
			struck.append(e)
	for e: Foe in struck:
		Arms.hit(f, h, e, dmg, "hooks")
	f.vfx("hooksweep", h, h.x, h.y, reach, ang, half)


## Mountain Seal: a great seal falls on the thickest crowd and stuns; awakened, the ground there keeps shaking.
static func _sealstamp(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var t: Foe = densest(f, h.x, h.y, _n(f, "sealstamp", "range"), int(_n(f, "sealstamp", "samples")), _n(f, "sealstamp", "near"))
	if t == null:
		return
	_cd(f, h, w, "sealstamp", lv)
	var r: float = _n(f, "sealstamp", "r") * _area(h) * (_n(f, "sealstamp", "r3") if lv >= 3 else 1.0)
	f.vfx("sealshadow", h, t.x, t.y, r)
	Arms.later(f, _n(f, "sealstamp", "delay"), {"kind": Arms.Later.WIDE_RAIN, "hero": h.seat, "x": t.x, "y": t.y, "r": r,
		"dmg": _dmg(f, h, "sealstamp", lv), "src": "sealstamp", "stun": _n(f, "sealstamp", "stun"),
		"after": awake})


## Paper Kite: kites circle far around the hero, cutting what they touch and dropping embers.
static func _kite(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var n: int = 2 if awake else 1
	while w.orbs.size() < n:
		var o: WeaponState.Orb = WeaponState.Orb.new()
		o.x = h.x
		o.y = h.y
		w.orbs.append(o)
	w.orbs.resize(n)
	w.spin += f.dt * _n(f, "kite", "spin") * Arms._haste(f, h, lv)
	var orbit: float = _n(f, "kite", "orbit") * _area(h)
	var dmg: float = _dmg(f, h, "kite", lv)
	for i: int in n:
		var b: WeaponState.Orb = w.orbs[i]
		var ang: float = w.spin + i * PI
		b.x = h.x + DetMathV8.cos_v8(ang) * orbit
		b.y = h.y + DetMathV8.sin_v8(ang) * orbit
		b.a = ang + PI / 2.0
		for e: Foe in Arms.within(f, b.x, b.y, _n(f, "kite", "touch_r")):
			if Arms.cooled(f, e, "kiteTouch", _n(f, "kite", "touch_cd")):
				Arms.hit(f, h, e, dmg * _n(f, "kite", "touch_mul"), "kite")
	if not Arms._due(f, w):
		return
	w.t = _n(f, "kite", "every") * (_n(f, "kite", "every3") if lv >= 3 else 1.0) / Arms._haste(f, h, lv)
	for b: WeaponState.Orb in w.orbs:
		if Arms.any(f, b.x, b.y, _n(f, "kite", "pool_r") * 2.0):
			Arms.zone(f, h, b.x, b.y, _n(f, "kite", "pool_r") * _area(h), _n(f, "kite", "pool_life"), _n(f, "kite", "pool_every"),
				dmg * _n(f, "kite", "pool_mul"), "kite", "embers")
			w.fire = true


## War Drum: every beat a pulse around the hero; every fourth (awakened: third) a boom in a cone ahead that pushes
## (awakened: and stuns).
static func _drum(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	_cd(f, h, w, "drum", lv)
	var dmg: float = _dmg(f, h, "drum", lv)
	var r: float = _n(f, "drum", "r") * _area(h) * (_n(f, "drum", "r3") if lv >= 3 else 1.0)
	Arms.blast(f, h, h.x, h.y, r, dmg, "drum")
	f.vfx("drumbeat", h, h.x, h.y, r)
	w.n += 1
	if w.n < int(_n(f, "drum", "awake_every") if awake else _n(f, "drum", "boom_every")):
		return
	w.n = 0
	var t: Foe = Arms.nearest(f, h.x, h.y, _n(f, "drum", "reach") * _area(h))
	var ang: float = Arms.angle_to(h.x, h.y, t.x, t.y) if t != null else _facing(h)
	var reach: float = _n(f, "drum", "reach") * _area(h)
	var half: float = _n(f, "drum", "half")
	var struck: Array[Foe] = []
	for e: Foe in Arms.within(f, h.x, h.y, reach + 40.0):
		if Arms.in_arc(e, h.x, h.y, reach, ang, half):
			struck.append(e)
	for e: Foe in struck:
		Arms.hit(f, h, e, dmg * _n(f, "drum", "boom_mul"), "drum")
		if e.hp > 0.0:
			f.knock(e, h.x, h.y, _n(f, "drum", "push"))
			if awake:
				e.statuses.afflict("stun", _n(f, "drum", "stun"))
	f.vfx("drumboom", h, h.x, h.y, reach, ang, half)


## Plum-Frost Needles: fine needles that chill; a frozen foe takes more (shatter); awakened, they pierce more and
## can freeze.
static func _needles(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var t: Foe = Arms.nearest(f, h.x, h.y, _n(f, "needles", "range"))
	if t == null:
		return
	_cd(f, h, w, "needles", lv)
	var n: int = int(_n(f, "needles", "n")) + (1 if lv >= 3 else 0) + ArmsCommon._count(h)
	var pierce: int = int(_n(f, "needles", "pierce")) + (int(_n(f, "needles", "awake_pierce")) if awake else 0) \
		+ int(h.stats.get_stat("pierce"))
	var shots: Array[Attack] = Arms.volley(f, h, h.x, h.y, Arms.angle_to(h.x, h.y, t.x, t.y), n, _n(f, "needles", "gap"),
		_n(f, "needles", "v"), _n(f, "needles", "life"), _n(f, "needles", "r"), _dmg(f, h, "needles", lv), "needles", pierce, "plum")
	for s: Attack in shots:
		s.on_hit = Arms.OnHit.FROST_NEEDLE
		s.awake = awake


## A needle struck (Arms._on_hit): it chills; on a frozen foe it shatters for more; awakened, it may freeze.
static func needle_hit(f: Fight, h: FightHero, s: Attack, e: Foe) -> void:
	if not (e.hp > 0.0):
		return
	if e.statuses.has("ice"):
		Arms.hit(f, h, e, s.dmg * _n(f, "needles", "shatter"), "needles", 0, false)
		if not (e.hp > 0.0):
			return
	e.statuses.afflict("slow", _n(f, "needles", "chill"))
	if s.awake and not e.boss and f.rng.next() < _n(f, "needles", "freeze"):
		e.statuses.afflict("stun", _n(f, "needles", "ice_secs"))
		e.statuses.put("ice", _n(f, "needles", "ice_secs"))


## The delayed strikes of the wider arsenal: arrows and seals landing.
static func run_later(f: Fight, h: FightHero, kind: int, rec: Dictionary) -> void:
	if kind != Arms.Later.WIDE_RAIN:
		return
	var x: float = rec["x"]
	var y: float = rec["y"]
	var r: float = rec["r"]
	var dmg: float = rec["dmg"]
	var stun: float = rec["stun"]
	var src: String = rec["src"]
	Arms.ground(f, x, y, r, dmg)
	for e: Foe in Arms.within(f, x, y, r):
		Arms.hit(f, h, e, dmg, src)
		if stun > 0.0 and e.hp > 0.0:
			e.statuses.afflict("stun", stun)
	match src:
		"sealstamp":
			f.vfx("sealfall", h, x, y, r)
		"shadow":
			f.vfx("shadowburst", h, x, y, r)
		_:
			f.vfx("featherfall", h, x, y, r)
	if rec.get("after", false) == true:
		var z: Attack = Arms.zone(f, h, x, y, r * _n(f, "sealstamp", "after_r"), _n(f, "sealstamp", "after_life"),
			_n(f, "sealstamp", "after_every"), dmg * _n(f, "sealstamp", "after_mul"), src, "scorch")
		z.slow = _n(f, "sealstamp", "after_stun")


# ---------- unions ----------

## A union of the wider arsenal: both parts fire, awake, harder; every bond.every fires of the first a bond strike.
static func union(f: Fight, h: FightHero, id: String, w: WeaponState) -> bool:
	var u: Dictionary = f.data.wide_union_by_id.get(id, {})
	if u.is_empty():
		return false
	var needs: Array = u["needs"]
	var mul: float = FightData.num(u, "part_mul")
	var bond: Dictionary = u["bond"]
	var every: int = int(FightData.num(bond, "every"))
	# A first weapon that does not fire on a cooldown (a stance, an aura, a counter) still bonds: at the latest
	# every × wide.bond_wait seconds after the last bond (w.t2 counts them).
	w.t2 += f.dt
	for i: int in needs.size():
		var part: String = needs[i]
		if not h.part_mul.has(part):
			h.part_mul[part] = mul
		var pw: WeaponState = h.ws.get(part)
		if pw == null:
			pw = WeaponState.new()
			h.ws[part] = pw
		var t0: float = pw.t
		var a: Dictionary = f.data.arts.get(part, {})
		var top: int = int(FightData.num(a, "max"))
		Arms._kit(f, h, part, pw, top, true)
		# Signature Drills' attack speed (Arms._start_fast, 1 without them) holds for the starting weapon in a union too.
		if pw.t > t0 and part == h.armory.start_id:
			pw.t /= Arms._start_fast(h)
		var fired: bool = pw.t > t0 or pw.fire
		if fired:
			pw.fire = false
			w.fire = true
			if i == 0:
				w.n += 1
	if w.n >= every or w.t2 >= every * _w(f, "bond_wait"):
		w.n = 0
		w.t2 = 0.0
		w.fire = true
		_bond(f, h, id, bond)
	return true


static func _bond(f: Fight, h: FightHero, id: String, bond: Dictionary) -> void:
	var t: Foe = Arms.nearest(f, h.x, h.y, _w(f, "bond_range"))
	var dmg: float = Arms.base(f, h, id) * FightData.num(bond, "mul")
	var look: String = str(bond.get("look", ""))
	var r: float = FightData.num(bond, "r") * _area(h) if bond.has("r") else 0.0
	match str(bond["type"]):
		"blast":
			if t == null:
				return
			Arms.ground(f, t.x, t.y, r, dmg)
			for e: Foe in Arms.within(f, t.x, t.y, r):
				Arms.hit(f, h, e, dmg, id)
				if bond.has("stun") and e.hp > 0.0:
					e.statuses.afflict("stun", FightData.num(bond, "stun"))
			f.vfx(look, h, t.x, t.y, r)
		"ring":
			var n: int = int(FightData.num(bond, "n"))
			for i: int in n:
				Arms.shoot(f, h, h.x, h.y, i * TAU / n, 520.0, 0.8, 10.0, dmg, id, 1, look)
		"chain":
			if t == null:
				return
			Arms.hit(f, h, t, dmg, id, -1, false)
			f.vfx("bolt", h, t.x, t.y)
			Afflict.chain(f, h, t, int(FightData.num(bond, "n")), dmg, id)
			if bond.has("slow"):
				for e: Foe in Arms.within(f, t.x, t.y, Afflict._n(f, "chain_reach")):
					e.statuses.afflict("slow", FightData.num(bond, "slow"))
		"pull":
			if t == null:
				return
			var cx: float = t.x
			var cy: float = t.y
			for e: Foe in Arms.within(f, cx, cy, r):
				Arms.hit(f, h, e, dmg, id)
				if e.hp > 0.0:
					f.knock(e, e.x + (e.x - cx), e.y + (e.y - cy), 40.0)
			f.vfx(look, h, cx, cy, r)
		"zone":
			if t == null:
				return
			var z: Attack = Arms.zone(f, h, t.x, t.y, r, FightData.num(bond, "life"), FightData.num(bond, "every"), dmg, id, look)
			z.burn = dmg * FightData.num(bond, "burn")
			f.vfx("splash", h, t.x, t.y, r)


# ---------- passives and inscriptions that act ----------

## Once a step for a hero whose armory has wide on: Tortoise Breath, Pine Root's stillness, Wolf Hunger fading.
static func tick(f: Fight, h: FightHero) -> void:
	var ps: Dictionary = h.armory.passives
	var lv: int = ps.get("tortoise", 0)
	if lv > 0 and h.hp < h.stats.get_stat("max") \
			and f.time() >= h.hit_inv + _fx(f, "tortoise", "wait"):
		h.breath_acc += _fx(f, "tortoise", "per") * lv * f.dt
		if h.breath_acc >= 1.0:
			var whole: float = floorf(h.breath_acc)
			h.breath_acc -= whole
			f.heal(h, whole, "tortoise")
	h.root_t = 0.0 if h.moving else h.root_t + f.dt
	if h.wolf_n > 0:
		h.wolf_t -= f.dt
		if h.wolf_t <= 0.0:
			h.wolf_n = 0
			_wolf_haste(f, h)


static func _fx(f: Fight, id: String, key: String) -> float:
	var d: Dictionary = f.data.passive_fx.get(id, {})
	return FightData.num(d, key)


static func _wolf_haste(f: Fight, h: FightHero) -> void:
	var lv: int = h.armory.passives.get("wolf", 0)
	var bonus: float = _fx(f, "wolf", "per") * lv * h.wolf_n if lv > 0 else 0.0
	h.stats.values["haste"] = h.stats.get_stat("haste") + (bonus - h.wolf_haste)
	h.wolf_haste = bonus


## Damage reduction Pine Root adds now (Fight.hurt), in points of the hero's armor percentage.
static func armor_add(f: Fight, h: FightHero) -> float:
	var lv: int = h.armory.passives.get("pineroot", 0)
	if lv == 0 or h.root_t < _fx(f, "pineroot", "still"):
		return 0.0
	return _fx(f, "pineroot", "per") * lv


## Burning Meridian's damage factor now (Arms.hit).
static func hit_mul(f: Fight, h: FightHero) -> float:
	var lv: int = h.armory.passives.get("meridian", 0)
	if lv == 0 or h.hp >= h.stats.get_stat("max") * _fx(f, "meridian", "below"):
		return 1.0
	return 1.0 + _fx(f, "meridian", "per") * lv


## Wind Step: Crane Step's feathers where the hero started.
static func on_dash(f: Fight, h: FightHero) -> void:
	var lv: int = h.armory.passives.get("cranestep", 0)
	if lv == 0:
		return
	var r: float = _fx(f, "cranestep", "r") * _area(h)
	Arms.blast(f, h, h.x, h.y, r, h.stats.get_stat("damage") * (_fx(f, "cranestep", "mul") + _fx(f, "cranestep", "per") * lv), "cranestep")
	f.vfx("featherfall", h, h.x, h.y, r)


## A hero's hit landed (Afflict.on_hit, wide on): the wider arsenal's inscriptions.
static func on_hit(f: Fight, h: FightHero, e: Foe, base: float, crit: bool) -> void:
	var ins: Dictionary = h.armory.inscriptions
	if ins.is_empty():
		return
	var alive: bool = e.hp > 0.0
	var lv: int = ins.get("blood", 0)
	if lv > 0 and alive and Afflict.track(f, e):
		var dps: float = base * _wat(f, "blood", lv)
		if not e.statuses.has("daggers") or dps >= e.statuses.power_raw("daggers"):
			e.vip_src = "blood"
		e.statuses.put("daggers", maxf(e.statuses.left("daggers"), _w(f, "blood_secs")), maxf(dps, e.statuses.power_raw("daggers")))
		e.sick_by = h.seat
	lv = ins.get("earth", 0)
	if lv > 0 and alive and not e.boss and f.rng.next() < _wat(f, "earth", lv) and Arms.cooled(f, e, "earth", _w(f, "earth_cd")):
		e.statuses.afflict("stun", _w(f, "earth_secs"))
		f.record_support("earth", "Stuns")
		f.vfx("after", h, e.x, e.y, e.r * 2.0)
	lv = ins.get("moon", 0)
	if lv > 0 and crit:
		var skip: Dictionary = {e.id: true}
		var o: Foe = Arms.nearest(f, e.x, e.y, _w(f, "moon_reach"), skip)
		if o != null:
			f.vfx("moonbeam", h, o.x, o.y, o.r * 2.0)
			Arms.hit(f, h, o, base * _wat(f, "moon", lv), "moon", 0, false)
	lv = ins.get("spiritchant", 0)
	if lv > 0 and f.rng.next() < _wat(f, "chant", lv):
		var skip: Dictionary = {e.id: true}
		var o: Foe = Arms.nearest(f, e.x, e.y, _w(f, "moon_reach"), skip)
		if o != null:
			var s: Attack = Arms.shoot(f, h, e.x, e.y, Arms.angle_to(e.x, e.y, o.x, o.y), _w(f, "chant_v"), _w(f, "chant_life"),
				_w(f, "chant_r"), base * _w(f, "chant_mul"), "spiritchant", 0, "ghost")
			if s != null:
				s.steer = Arms.Steer.HOME
				s.target = o
				s.turn = _w(f, "chant_turn")
	lv = ins.get("shadow", 0)
	if lv > 0 and alive:
		e.cds["shadowMark"] = f.time() + _w(f, "shadow_secs")


## A hero's hit killed a foe (Afflict.on_kill, wide on): Wolf Hunger, Blood Scripture's healing, Shadow Mantra.
static func on_kill(f: Fight, h: FightHero, e: Foe) -> void:
	var lv: int = h.armory.passives.get("wolf", 0)
	if lv > 0:
		h.wolf_n = mini(h.wolf_n + 1, int(_fx(f, "wolf", "most")))
		h.wolf_t = _fx(f, "wolf", "secs")
		_wolf_haste(f, h)
	var ins: Dictionary = h.armory.inscriptions
	if ins.is_empty():
		return
	lv = ins.get("blood", 0)
	if lv > 0 and e.statuses.has("daggers"):
		f.heal(h, _wat(f, "blood_heal", lv), "blood")
	lv = ins.get("shadow", 0)
	var marked: float = e.cds.get("shadowMark", -INF)
	if lv > 0 and marked > f.time():
		# On the next step's delayed strikes, so a burst that kills sets off the next one there, not inside this kill.
		Arms.later(f, 0.0, {"kind": Arms.Later.WIDE_RAIN, "hero": h.seat, "x": e.x, "y": e.y, "r": _w(f, "shadow_r") * _area(h),
			"dmg": h.stats.get_stat("damage") * _wat(f, "shadow", lv), "src": "shadow", "stun": 0.0})
