class_name ArmsUnion
extends RefCounted
## The eight unions two awakened weapons forge into (the JavaScript game's artUnions in src/weapons/arts.js):
## Heavenly Tribulation (bell + palm), Samadhi Wildfire (gourd + talisman), Sky-Splitting Halberd (spear + hammer),
## Iron Tempest (knives + hammer), Myriad Swords (sword + spirit), Vermilion Bird (fan + ribbon), Sun Pillar
## (staff + quake) and Eclipse (daggers + shade). Static, with the Fight passed in; Arms runs them once a step after
## the weapons. Numbers in data/fight/weapons.json, one group per union.
##
## Shifts from the JavaScript game, on purpose: random draws (which foes, the wildfire talismans' spread) come from
## the fight's stream; pictures draw none (the Tribulation's lightning picture does in the JavaScript game); the
## Tribulation pulls loose qi (Loot.pull_qi); Eclipse's marks are ordered by health with ties
## kept in the order they were drawn (the JavaScript sort is stable too).


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState) -> bool:
	match id:
		"tribulation":
			_tribulation(f, h, w)
		"wildfire":
			_wildfire(f, h, w)
		"halberd":
			_halberd(f, h, w)
		"tempest":
			_tempest(f, h, w)
		"myriad":
			_myriad(f, h, w)
		"vermilion":
			_vermilion(f, h, w)
		"pillar":
			_pillar(f, h, w)
		"eclipse":
			_eclipse(f, h, w)
		_:
			return false
	return true


static func run_later(f: Fight, h: FightHero, kind: int, rec: Dictionary) -> void:
	match kind:
		Arms.Later.HALBERD_SWING:
			var r: float = rec["r"]
			var dmg: float = rec["dmg"]
			_swing(f, h, r, dmg)
		Arms.Later.HALBERD_SPLIT:
			var ang: float = rec["ang"]
			var length: float = rec["len"]
			var dmg: float = rec["dmg"]
			_split(f, h, ang, length, dmg)
		Arms.Later.PILLAR_FALL:
			var x: float = rec["x"]
			var y: float = rec["y"]
			var r: float = rec["r"]
			var d: float = rec["dmg"]
			_pillar_fall(f, h, x, y, r, d)
		Arms.Later.ECLIPSE_CUT:
			var e: Foe = rec["foe"]
			var d: float = rec["dmg"]
			_eclipse_cut(f, h, e, d)


# ---------- helpers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _count(h: FightHero) -> int:
	return int(h.stats.get_stat("count"))


static func _haste(h: FightHero) -> float:
	return h.haste()


static func _dmg(h: FightHero) -> float:
	return h.stats.get_stat("damage")


## A hero union's base damage keeps the five-star bonus its awakened signature part had.
static func _hero_dmg(f: Fight, h: FightHero) -> float:
	return _dmg(h) * (Arms._sh(f, "star_damage") if h.stars >= 5 else 1.0)


## n daggers fanned around a from (x, y); bounce: ricochets each.
static func _daggers(f: Fight, h: FightHero, x: float, y: float, a: float, n: int, dmg: float, life: float, bounce: int,
		source: String, look: String, crit: float) -> void:
	var shots: Array[Attack] = Arms.volley(f, h, x, y, a, n, _n(f, "daggers", "gap"), _n(f, "daggers", "v"), life,
		_n(f, "daggers", "r"), dmg, source, 0, look)
	for s: Attack in shots:
		s.bounce = bounce
		s.crit = crit
		if bounce > 0:
			s.on_hit = Arms.OnHit.RICOCHET


# ---------- the unions ----------

## Heavenly Tribulation: tolls that strike all around and heal, calling lightning on random foes that leaps on.
static func _tribulation(f: Fight, h: FightHero, w: WeaponState) -> void:
	if not Arms._due(f, w):
		return
	w.t = _n(f, "tribulation", "cd") / _haste(h)
	var d: float = _dmg(h)
	Arms.blast(f, h, h.x, h.y, _n(f, "tribulation", "r") * _area(h), d * _n(f, "tribulation", "mul"), "tribulation")
	f.vfx("tribulation", h, h.x, h.y, _n(f, "tribulation", "r") * _area(h))
	f.heal(h, _n(f, "tribulation", "heal"), "tribulation")
	Loot.pull_qi(f, h, _n(f, "tribulation", "pull"))
	for e: Foe in ArmsCommon.random_foes(f, h.x, h.y, _n(f, "tribulation", "range"), int(_n(f, "tribulation", "n")) + _count(h)):
		f.vfx("heavens_trib", h, e.x, e.y)
		Arms.hit(f, h, e, d * _n(f, "tribulation", "strike_mul"), "tribulation")
		Afflict.chain(f, h, e, int(_n(f, "tribulation", "chain_n")), d * _n(f, "tribulation", "chain_mul"), "tribulation", -1)


## Samadhi Wildfire: homing blue-fire talismans that burst into true-fire pools that leap to nearby foes.
static func _wildfire(f: Fight, h: FightHero, w: WeaponState) -> void:
	if not Arms._due(f, w):
		return
	var n: int = int(_n(f, "wildfire", "n")) + _count(h)
	var targets: Array[Foe] = ArmsCommon.random_foes(f, h.x, h.y, _n(f, "wildfire", "range"), n)
	if targets.is_empty():
		return
	w.t = _n(f, "wildfire", "cd") / _haste(h)
	for i: int in n:
		var e: Foe = targets[i % targets.size()]
		var a: float = Arms.angle_to(h.x, h.y, e.x, e.y) + (f.rng.next() - 0.5) * _n(f, "wildfire", "spread")
		var s: Attack = Arms.shoot(f, h, h.x, h.y, a, _n(f, "wildfire", "v"), _n(f, "wildfire", "life"), _n(f, "wildfire", "r"),
			_dmg(h) * _n(f, "wildfire", "mul"), "wildfire", 0, "bluefire")
		if s == null:
			continue
		s.target = e
		s.turn = _n(f, "wildfire", "turn")
		s.steer = Arms.Steer.HOME
		s.wild = true
		s.blast = _n(f, "wildfire", "blast") * _area(h)


## A blue-fire talisman bursts: the foes around catch true fire, and a pool of it stays.
static func wild_boom(f: Fight, h: FightHero, s: Attack) -> void:
	var d: float = _dmg(h)
	Arms.ground(f, s.x, s.y, s.blast, s.dmg)
	f.vfx("boom_wild", h, s.x, s.y, s.blast)
	for e: Foe in Arms.within(f, s.x, s.y, s.blast):
		Arms.hit(f, h, e, s.dmg, "wildfire")
		if e.hp > 0.0:
			Afflict.ignite(f, h, e, d * _n(f, "wildfire", "burn_mul"), _n(f, "wildfire", "burn_secs"), "wildfire", "samadhi")
	var z: Attack = Arms.zone(f, h, s.x, s.y, _n(f, "wildfire", "pool_r") * _area(h), _n(f, "wildfire", "pool_life"),
		_n(f, "wildfire", "every"), d * _n(f, "wildfire", "pool_mul"), "wildfire", "samadhi")
	z.burn = d * _n(f, "wildfire", "pool_burn")
	z.spread = "samadhi"
	z.gen = 0
	z.on_tick = Arms.OnTick.WILD_LEAP


## Once a second a true-fire pool leaps to a random foe nearby (the pools it makes do not leap again).
static func wild_leap(f: Fight, h: FightHero, z: Attack) -> void:
	z.leap += z.every
	if z.leap < _n(f, "wildfire", "leap_every") or z.gen >= 1:
		return
	z.leap = 0.0
	var t: Array[Foe] = ArmsCommon.random_foes(f, z.x, z.y, _n(f, "wildfire", "leap_range"), 1)
	if t.is_empty():
		return
	f.vfx("leap", h, z.x, z.y, 0.0, 0.0, 0.0, t[0].x, t[0].y)
	var nz: Attack = Arms.zone(f, h, t[0].x, t[0].y, z.r * _n(f, "wildfire", "leap_r"), _n(f, "wildfire", "leap_life"), z.every,
		z.dmg, "wildfire", "samadhi")
	nz.burn = z.burn
	nz.spread = "samadhi"
	nz.gen = z.gen + 1
	nz.on_tick = Arms.OnTick.WILD_LEAP


## Sky-Splitting Halberd: a crescent swing all around, a back swing, then a line that splits the field. The line
## follows the hero's move when foes stand on it, otherwise it cuts toward the nearest foe.
static func _halberd(f: Fight, h: FightHero, w: WeaponState) -> void:
	if not Arms._due(f, w):
		return
	var r: float = _n(f, "halberd", "r") * _area(h)
	var length: float = _n(f, "halberd", "len") * _area(h)
	var near: Foe = Arms.nearest(f, h.x, h.y, length)
	if near == null:
		return
	w.t = _n(f, "halberd", "cd") / _haste(h)
	var d: float = _dmg(h)
	var move: float = DetMathV8.atan2_v8(h.dy, h.dx)
	var ang: float = Arms.angle_to(h.x, h.y, near.x, near.y)
	if h.moving and not Arms.in_line(f, h.x, h.y, move, length, _n(f, "halberd", "width")).is_empty():
		ang = move
	_swing(f, h, r, d * _n(f, "halberd", "mul"))
	Arms.later(f, _n(f, "halberd", "back_after"), {"kind": Arms.Later.HALBERD_SWING, "hero": h.seat, "r": r,
		"dmg": d * _n(f, "halberd", "back_mul")})
	Arms.later(f, _n(f, "halberd", "split_after"), {"kind": Arms.Later.HALBERD_SPLIT, "hero": h.seat, "ang": ang,
		"len": length, "dmg": d * _n(f, "halberd", "split_mul")})


static func _swing(f: Fight, h: FightHero, r: float, dmg: float) -> void:
	f.vfx("crescent", h, h.x, h.y, r)
	Arms.ground(f, h.x, h.y, r, dmg)
	for e: Foe in Arms.within(f, h.x, h.y, r):
		Arms.hit(f, h, e, dmg, "halberd")
		if e.hp > 0.0:
			f.knock(e, h.x, h.y, _n(f, "halberd", "push"))


static func _split(f: Fight, h: FightHero, ang: float, length: float, dmg: float) -> void:
	var sx: float = h.x - DetMathV8.cos_v8(ang) * length
	var sy: float = h.y - DetMathV8.sin_v8(ang) * length
	f.vfx("split", h, sx, sy, length * 2.0, ang)
	for e: Foe in Arms.in_line(f, sx, sy, ang, length * 2.0, _n(f, "halberd", "width")):
		Arms.hit(f, h, e, dmg, "halberd")
		if e.hp > 0.0:
			e.statuses.afflict("stun", _n(f, "halberd", "stun"))


## Iron Tempest: three hammers and six counter-turning blades circle the hero, flinging knives outward.
static func _tempest(f: Fight, h: FightHero, w: WeaponState) -> void:
	var d: float = _dmg(h)
	var ring_r: float = _n(f, "tempest", "ring_r") * _area(h)
	ArmsCommon.hammers(f, h, w, int(_n(f, "tempest", "heads")), _n(f, "tempest", "orbit") * _area(h), _n(f, "tempest", "spin"),
		_n(f, "tempest", "head"), d * _n(f, "tempest", "head_mul"), _n(f, "tempest", "push"), "tempest", 0.0)
	ArmsCommon.blade_ring(f, h, w, int(_n(f, "tempest", "ring_n")), ring_r, _n(f, "tempest", "ring_spin"),
		d * _n(f, "tempest", "ring_mul"), "tempest")
	if not Arms._due(f, w):
		return
	var n: int = int(_n(f, "tempest", "n")) + _count(h)
	var targets: Array[Foe] = ArmsCommon.random_foes(f, h.x, h.y, _n(f, "tempest", "range"), n)
	if targets.is_empty():
		return
	w.t = _n(f, "tempest", "cd") / _haste(h)
	var pierce: int = int(_n(f, "tempest", "pierce")) + int(h.stats.get_stat("pierce"))
	for i: int in n:
		var e: Foe = targets[i % targets.size()]
		var a: float = w.spin2 + i * TAU / n
		var x: float = h.x + DetMathV8.cos_v8(a) * ring_r
		var y: float = h.y + DetMathV8.sin_v8(a) * ring_r
		Arms.shoot(f, h, x, y, DetMathV8.atan2_v8(e.y - y, e.x - x), _n(f, "tempest", "v"), _n(f, "tempest", "life"),
			_n(f, "tempest", "r"), d * _n(f, "tempest", "mul"), "tempest", pierce, "steel")


## Myriad Swords: a spiral of swords sweeps out, each to its own foe, and home, while three spirit swords lunge.
static func _myriad(f: Fight, h: FightHero, w: WeaponState) -> void:
	var d: float = _hero_dmg(f, h)
	if w.sub == null:
		w.sub = WeaponState.new()
	ArmsCommon.spirit_swords(f, h, w.sub, int(_n(f, "myriad", "swords")), d * _n(f, "myriad", "sword_mul"),
		_n(f, "myriad", "sword_cd"), _n(f, "myriad", "range"), "myriad")
	if not Arms._due(f, w):
		return
	var far: Foe = Arms.nearest(f, h.x, h.y, _n(f, "myriad", "range"))
	if far == null:
		return
	var fx: float = far.x - h.x
	var fy: float = far.y - h.y
	var out: float = _n(f, "myriad", "out_far") if sqrt(fx * fx + fy * fy) > _n(f, "myriad", "far") else _n(f, "myriad", "out")
	w.t = _n(f, "myriad", "cd") / _haste(h)
	var n: int = int(_n(f, "myriad", "n")) + int(_n(f, "myriad", "per_count")) * _count(h)
	w.n += 1
	var turn: float = w.n * _n(f, "myriad", "turn")
	var claim: Dictionary = {}
	for i: int in n:
		var s: Attack = Arms.shoot(f, h, h.x, h.y, turn + i * TAU / n, _n(f, "myriad", "v"), _n(f, "myriad", "life"),
			_n(f, "myriad", "r"), d * _n(f, "myriad", "mul"), "myriad", Arms.ALL, "myriad")
		if s == null:
			continue
		s.out = out
		s.steer = Arms.Steer.MYRIAD
		s.claim = claim
	# Lin Yue's Thousand Blades (three stars) carries over: every second volley adds a ring of blades.
	if h.index == 0 and h.stars >= 3 and w.n % 2 == 0:
		var rn: int = int(_n(f, "myriad", "ring_n"))
		for j: int in rn:
			Arms.shoot(f, h, h.x, h.y, turn + j * TAU / rn, _n(f, "myriad", "ring_v"), _n(f, "myriad", "ring_life"),
				_n(f, "myriad", "ring_r"), d * _n(f, "myriad", "ring_mul"), "myriad",
				int(_n(f, "myriad", "ring_pierce")) + int(h.stats.get_stat("pierce")), "blade")


## A myriad sword spirals out, then turns on the nearest foe no other sword of its volley has claimed (the nearest
## at all once every one is taken), seeks the next once through it, and comes home after s.out seconds.
static func myriad_steer(f: Fight, s: Attack, h: FightHero) -> void:
	if s.age < _n(f, "myriad", "spiral_age"):
		s.a += _n(f, "myriad", "spiral_turn") * f.dt
		return
	if s.age < s.out:
		var seek: float = _n(f, "myriad", "seek")
		if not s.aimed:
			s.hit.clear()
			var t: Foe = Arms.nearest(f, s.x, s.y, seek, s.claim)
			if t == null:
				t = Arms.nearest(f, s.x, s.y, seek)
			if t != null:
				s.claim[t.id] = true
			s.target = t
			s.aimed = true
		if s.target != null and s.hit.has(s.target.id):
			var next: Foe = Arms.nearest(f, s.x, s.y, seek, s.hit)
			if next != null:
				s.target = next
		if s.target != null and s.target.hp > 0.0:
			var d: float = Arms.angle_diff(s.a, Arms.angle_to(s.x, s.y, s.target.x, s.target.y))
			var most: float = _n(f, "myriad", "steer") * f.dt
			s.a += clampf(d, -most, most)
		return
	Arms._returning(f, s, h)


## Vermilion Bird: a fire bird circles the hero, scorching its path and shedding returning feathers.
static func _vermilion(f: Fight, h: FightHero, w: WeaponState) -> void:
	var d: float = _hero_dmg(f, h)
	var orbit: float = _n(f, "vermilion", "orbit") * _area(h)
	var bird_r: float = _n(f, "vermilion", "bird_r") * _area(h)
	w.spin += f.dt * _n(f, "vermilion", "spin")
	if w.orbs.is_empty():
		w.orbs.append(WeaponState.Orb.new())
	var bird: WeaponState.Orb = w.orbs[0]
	bird.x = h.x + DetMathV8.cos_v8(w.spin) * orbit
	bird.y = h.y + DetMathV8.sin_v8(w.spin) * orbit
	bird.a = w.spin + PI / 2.0
	for e: Foe in Arms.within(f, bird.x, bird.y, bird_r):
		if not Arms.cooled(f, e, "vermilion", _n(f, "vermilion", "touch_cd")):
			continue
		Arms.hit(f, h, e, d * _n(f, "vermilion", "touch_mul"), "vermilion")
		if e.hp > 0.0:
			Afflict.ignite(f, h, e, d * _n(f, "vermilion", "burn_mul"), Arms._sh(f, "burn_secs"), "vermilion")
	w.t2 -= f.dt
	if w.t2 <= 0.0:
		w.t2 = _n(f, "vermilion", "trail")
		Arms.zone(f, h, bird.x, bird.y, bird_r, _n(f, "vermilion", "trail_life"), _n(f, "vermilion", "trail_every"),
			d * _n(f, "vermilion", "trail_mul"), "vermilion", "embers")
	if not Arms._due(f, w):
		return
	var target: Foe = Arms.nearest(f, bird.x, bird.y, _n(f, "vermilion", "range"))
	if target == null:
		return
	w.t = _n(f, "vermilion", "cd") / _haste(h)
	var shots: Array[Attack] = Arms.volley(f, h, bird.x, bird.y, Arms.angle_to(bird.x, bird.y, target.x, target.y),
		int(_n(f, "vermilion", "n")) + _count(h), _n(f, "vermilion", "gap"), _n(f, "vermilion", "v"), _n(f, "vermilion", "life"),
		_n(f, "vermilion", "r"), d * _n(f, "vermilion", "mul"), "vermilion", Arms.ALL, "feather")
	for s: Attack in shots:
		s.out = _n(f, "vermilion", "out")
		s.steer = Arms.Steer.RETURN
		s.back_mul = _n(f, "fan", "return_mul") if Arms._flag(h, "fanReturn") else 1.0
		s.on_hit = Arms.OnHit.FEATHER
		s.bursts = int(_n(f, "vermilion", "bursts"))


## A feather strikes: Mei Lan's Crimson Wind (three stars) slows; on the way back it bursts into flame a few times.
static func feather_hit(f: Fight, h: FightHero, s: Attack, e: Foe) -> void:
	if h.index == 1 and h.stars >= 3:
		e.statuses.afflict("slow", _n(f, "vermilion", "slow"))
	if not s.back or s.bursts <= 0:
		return
	s.bursts -= 1
	f.vfx("bloomBurst_feather", h, e.x, e.y, _n(f, "vermilion", "burst_r") * _area(h))
	Arms.ground(f, e.x, e.y, _n(f, "vermilion", "burst_r") * _area(h), s.dmg * _n(f, "vermilion", "burst_mul"))
	for o: Foe in Arms.within(f, e.x, e.y, _n(f, "vermilion", "burst_r") * _area(h)):
		Arms.hit(f, h, o, s.dmg * _n(f, "vermilion", "burst_mul"), "vermilion")
		if o.hp > 0.0:
			Afflict.ignite(f, h, o, _dmg(h) * _n(f, "vermilion", "burst_burn"), Arms._sh(f, "burn_secs"), "vermilion")


## Sun Pillar: a burning aura around the hero, and pillars of sunlight that crush, stun and scorch.
static func _pillar(f: Fight, h: FightHero, w: WeaponState) -> void:
	var d: float = _hero_dmg(f, h)
	# The aura keeps the flat bonus the staff's sweeps had.
	var aura: float = d + _n(f, "staff", "add") + _n(f, "staff", "per_count") * _count(h)
	w.t2 -= f.dt
	if w.t2 <= 0.0:
		w.t2 = _n(f, "pillar", "aura") / _haste(h)
		# The aura's ticks show no numbers (the JavaScript game's quiet blast).
		var aura_r: float = _n(f, "pillar", "aura_r") * _area(h)
		Arms.ground(f, h.x, h.y, aura_r, aura * _n(f, "pillar", "aura_mul"))
		for e: Foe in Arms.within(f, h.x, h.y, aura_r):
			Arms.hit(f, h, e, aura * _n(f, "pillar", "aura_mul"), "pillar", -1, true, true)
	if not Arms._due(f, w):
		return
	var target: Foe = Arms.nearest(f, h.x, h.y, _n(f, "pillar", "range"))
	if target == null:
		return
	w.t = _n(f, "pillar", "cd") / _haste(h)
	f.vfx("pillarFall", h, target.x, target.y, _n(f, "pillar", "r") * _area(h))
	Arms.later(f, _n(f, "pillar", "fall"), {"kind": Arms.Later.PILLAR_FALL, "hero": h.seat, "x": target.x, "y": target.y,
		"r": _n(f, "pillar", "r") * _area(h), "dmg": d})


static func _pillar_fall(f: Fight, h: FightHero, x: float, y: float, r: float, d: float) -> void:
	Arms.ground(f, x, y, r, d * _n(f, "pillar", "mul"))
	var struck: Array[Foe] = Arms.within(f, x, y, r)
	f.vfx("pillar", h, x, y, r)
	for e: Foe in struck:
		Arms.hit(f, h, e, d * _n(f, "pillar", "mul"), "pillar")
		if e.hp > 0.0:
			e.statuses.afflict("stun", _n(f, "pillar", "stun"))
			f.knock(e, x, y, _n(f, "pillar", "push"))
	Arms.zone(f, h, x, y, r * _n(f, "pillar", "scorch_r"), _n(f, "pillar", "scorch_life"), _n(f, "pillar", "scorch_every"),
		d * _n(f, "pillar", "scorch_mul"), "pillar", "scorch")
	if not struck.is_empty() and Arms._flag(h, "staffHeal"):
		f.heal(h, _n(f, "pillar", "heal"), "pillar")


## Eclipse: ricocheting shadow daggers from the hero and two clones, and the clones blink in to cut down the
## strongest foes nearby (finishing off any below a quarter of their health that is not a master).
static func _eclipse(f: Fight, h: FightHero, w: WeaponState) -> void:
	var d: float = _hero_dmg(f, h)
	ArmsCommon.shade_follow(f, h, w, int(_n(f, "eclipse", "clones")))
	w.t2 -= f.dt
	if w.t2 <= 0.0:
		w.t2 = 0.0
		var t: Foe = Arms.nearest(f, h.x, h.y, _n(f, "eclipse", "range"))
		if t != null:
			w.t2 = _n(f, "eclipse", "volley_cd") / _haste(h)
			w.fire = true
			_daggers(f, h, h.x, h.y, Arms.angle_to(h.x, h.y, t.x, t.y), int(_n(f, "eclipse", "n")) + _count(h),
				d * _n(f, "eclipse", "mul"), _n(f, "eclipse", "life"), int(_n(f, "eclipse", "bounce")), "eclipse", "umbra", 0.0)
			for c: WeaponState.Orb in w.orbs:
				var ct: Foe = Arms.nearest(f, c.x, c.y, _n(f, "eclipse", "clone_range"))
				if ct != null:
					_daggers(f, h, c.x, c.y, Arms.angle_to(c.x, c.y, ct.x, ct.y), int(_n(f, "eclipse", "clone_n")) + _count(h),
						d * _n(f, "eclipse", "clone_mul"), _n(f, "eclipse", "clone_life"), int(_n(f, "eclipse", "clone_bounce")),
						"eclipse", "shadow", _n(f, "eclipse", "clone_crit"))
	if not Arms._due(f, w):
		return
	var pool: Array[Foe] = ArmsCommon.random_foes(f, h.x, h.y, _n(f, "eclipse", "range"), int(_n(f, "eclipse", "pool")))
	if pool.is_empty():
		return
	# Strongest first; equal health keeps the drawn order (a stable sort, as in the JavaScript game).
	var order: Array[int] = []
	for i: int in pool.size():
		order.append(i)
	order.sort_custom(func(a: int, b: int) -> bool:
		return pool[a].hp > pool[b].hp or (pool[a].hp == pool[b].hp and a < b))
	w.t = _n(f, "eclipse", "cd") / _haste(h)
	var marks: int = mini(int(_n(f, "eclipse", "marks")), order.size())
	for i: int in marks:
		var e: Foe = pool[order[i]]
		var c: WeaponState.Orb = w.orbs[i % w.orbs.size()]
		c.x = e.x - _n(f, "eclipse", "off")
		c.y = e.y
		c.flash = _n(f, "eclipse", "flash")
		f.vfx("eclipse", h, e.x, e.y)
		Arms.later(f, _n(f, "eclipse", "cut_after") + _n(f, "eclipse", "cut_gap") * i,
			{"kind": Arms.Later.ECLIPSE_CUT, "hero": h.seat, "foe": e, "dmg": d})


static func _eclipse_cut(f: Fight, h: FightHero, e: Foe, d: float) -> void:
	if not (e.hp > 0.0) or e.dead:
		return
	var dmg: float = d * _n(f, "eclipse", "cut_mul")
	if not e.boss and e.hp <= e.max_hp * _n(f, "eclipse", "execute"):
		var floor_mul: float = maxf(Afflict._n(f, "base_floor"), h.stats.get_stat("dmg_mul") * f.world.get_stat("hero_dmg"))
		dmg = maxf(dmg, e.hp / floor_mul + 1.0)
	Arms.hit(f, h, e, dmg, "eclipse", 1)
