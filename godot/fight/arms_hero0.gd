class_name ArmsHero0
extends RefCounted
## The first group of hero-only weapons (the JavaScript game's src/weapons/artsx0.js): Lin Yue's Heron's Needle and
## its union Heaven's Loom (sword + needle), Mei Lan's Plum-Rain Parasol and its union Blossom Rain Waltz (fan +
## parasol), and the needle's Wind Step hook. Static, with the Fight passed in; Arms runs them (kits after its own and
## ArmsCommon's, unions after ArmsUnion's, the dash hook after its own). Numbers in data/fight/weapons.json, groups
## needle, parasol, loom and waltz.
##
## Shifts from the JavaScript game, on purpose: the crowd picker's random foes come from the fight's stream
## (Math.random in the JavaScript game); pictures draw nothing, so an opened parasol's and the waltz parasols' spin
## (only drawn) take no random number (the JavaScript game draws one per opened parasol and two when the waltz
## begins); the threads' cut sparks and the time of the last cut are pictures and are not kept; a thread gathers the
## foes on it first and then cuts them (as Arms.in_line does everywhere); distances use sqrt instead of Math.hypot.


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"needle":
			_needle(f, h, w, lv, awake)
		"parasol":
			_parasol(f, h, w, lv, awake)
		_:
			return false
	return true


static func union(f: Fight, h: FightHero, id: String, w: WeaponState) -> bool:
	match id:
		"loom":
			_loom(f, h, w)
		"waltz":
			_waltz(f, h, w)
		_:
			return false
	return true


## Wind Step plants a needle where the dash starts (the JavaScript game's ax0NeedleDash).
static func on_dash(f: Fight, h: FightHero) -> void:
	if not h.armory.weapons.has("needle"):
		return
	var w: WeaponState = h.ws.get("needle")
	if w != null:
		_plant(f, h, w, h.x, h.y)


static func run_later(f: Fight, h: FightHero, kind: int, rec: Dictionary) -> void:
	match kind:
		Arms.Later.NEEDLE_TOSS:
			var w: WeaponState = rec["w"]
			var now: WeaponState = h.ws.get("needle")
			var x: float = rec["x"]
			var y: float = rec["y"]
			if h.armory.weapons.has("needle") and now == w:
				_plant(f, h, w, x, y)
		Arms.Later.PARASOL_OPEN:
			var x: float = rec["x"]
			var y: float = rec["y"]
			var big: float = rec["r"]
			var d: float = rec["d"]
			var m: float = rec["m"]
			var lv: int = rec["lv"]
			var awake: bool = rec["awake"]
			_parasol_open(f, h, x, y, big, d, m, lv, awake)
		Arms.Later.PARASOL_SNAP:
			var z: Attack = rec["zone"]
			var big: float = rec["r"]
			var d: float = rec["d"]
			var m: float = rec["m"]
			var lv: int = rec["lv"]
			var awake: bool = rec["awake"]
			_parasol_snap(f, h, z, big, d, m, lv, awake)


# ---------- helpers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _count(h: FightHero) -> int:
	return int(h.stats.get_stat("count"))


static func _pierce(h: FightHero) -> int:
	return int(h.stats.get_stat("pierce"))


static func _haste(h: FightHero) -> float:
	return h.haste()


# A thread from (x1, y1) to (x2, y2) cuts each foe on it, at most once every cd seconds per key.
static func _line(f: Fight, h: FightHero, x1: float, y1: float, x2: float, y2: float, width: float, dmg: float, key: String,
		cd: float, source: String) -> void:
	var dx: float = x2 - x1
	var dy: float = y2 - y1
	var length: float = sqrt(dx * dx + dy * dy)
	if length < 1.0:
		return
	for e: Foe in Arms.in_line(f, x1, y1, DetMathV8.atan2_v8(dy, dx), length, width):
		if Arms.cooled(f, e, key, cd):
			Arms.hit(f, h, e, dmg, source)


# A needle flies home to the hero, cutting everything on the way.
static func _recall(f: Fight, h: FightHero, id: String, pin: WeaponState.Pin, dmg: float, look: String, r: float) -> void:
	var s: Attack = Arms.shoot(f, h, pin.x, pin.y, DetMathV8.atan2_v8(h.y - pin.y, h.x - pin.x), _n(f, id, "recall_v"),
		_n(f, id, "recall_life"), r, dmg, id, Arms.ALL, look)
	if s != null:
		s.steer = Arms.Steer.RETURN


# Ages the needles; one whose life ends or that is beyond reach of the hero is recalled (last first).
static func _age_pins(f: Fight, h: FightHero, w: WeaponState, id: String, reach: float, dmg: float, look: String, r: float) -> void:
	var i: int = w.pins.size() - 1
	while i >= 0:
		var pin: WeaponState.Pin = w.pins[i]
		var dx: float = h.x - pin.x
		var dy: float = h.y - pin.y
		pin.t -= f.dt
		if pin.t <= 0.0 or dx * dx + dy * dy > reach * reach:
			w.pins.remove_at(i)
			_recall(f, h, id, pin, dmg, look, r)
		i -= 1


static func _add_pin(w: WeaponState, x: float, y: float, life: float) -> void:
	var pin: WeaponState.Pin = WeaponState.Pin.new()
	pin.x = x
	pin.y = y
	pin.t = life
	pin.max_t = life
	w.pins.append(pin)


# Pulls a foe toward (x, y) by force, at most its distance (artPull).
static func _pull(f: Fight, e: Foe, x: float, y: float, force: float) -> void:
	var dx: float = e.x - x
	var dy: float = e.y - y
	var d: float = sqrt(dx * dx + dy * dy)
	if d > e.r:
		f.knock(e, 2.0 * e.x - x, 2.0 * e.y - y, minf(force, d))


## The crowd picker (parasol, waltz): draws up to crowd_n random foes within range of (x, y), scores each by the
## living foes within crowd_r of it, and returns up to want points (x, y pairs), best first, each at least gap from
## the others and at least ad from (ax, ay) (ad 0: no such rule).
static func crowd(f: Fight, x: float, y: float, range_d: float, want: int, gap: float, ax: float, ay: float, ad: float) -> PackedFloat64Array:
	var cand: Array[Foe] = ArmsCommon.random_foes(f, x, y, range_d, int(_n(f, "parasol", "crowd_n")))
	var near: float = _n(f, "parasol", "crowd_r")
	var score: Array[int] = []
	for e: Foe in cand:
		var k: int = 0
		for o: Foe in f.foes:
			if not (o.hp > 0.0) or o.dead:
				continue
			var dx: float = o.x - e.x
			var dy: float = o.y - e.y
			if dx * dx + dy * dy < near * near:
				k += 1
		score.append(k)
	var out: PackedFloat64Array = PackedFloat64Array()
	while out.size() < want * 2:
		var bi: int = -1
		for i: int in cand.size():
			if score[i] < 0 or (bi >= 0 and score[i] <= score[bi]):
				continue
			var e: Foe = cand[i]
			if ad != 0.0 and (e.x - ax) * (e.x - ax) + (e.y - ay) * (e.y - ay) < ad * ad:
				continue
			var close: bool = false
			for j: int in range(0, out.size(), 2):
				if (out[j] - e.x) * (out[j] - e.x) + (out[j + 1] - e.y) * (out[j + 1] - e.y) < gap * gap:
					close = true
					break
			if close:
				continue
			bi = i
		if bi < 0:
			break
		out.append(cand[bi].x)
		out.append(cand[bi].y)
		score[bi] = -1
	return out


# ---------- Heron's Needle (Lin Yue) ----------

static func _plant(f: Fight, h: FightHero, w: WeaponState, x: float, y: float) -> void:
	if not h.armory.weapons.has("needle"):
		return
	var lv: int = h.armory.weapons["needle"]
	var awake: bool = h.armory.awake.has("needle")
	var d: float = Arms.base(f, h, "needle")
	var m: float = Arms._step_mul(f, lv, "needle")
	var life: float = _n(f, "needle", "life3") if lv >= 3 else _n(f, "needle", "life")
	var most: int = int(_n(f, "needle", "most_awake")) if awake else (int(_n(f, "needle", "most4")) if lv >= 4 else int(_n(f, "needle", "most")))
	while w.pins.size() >= most:
		var old: WeaponState.Pin = w.pins[0]
		w.pins.remove_at(0)
		_recall(f, h, "needle", old, d * _n(f, "needle", "recall_mul") * m, "needle", _n(f, "needle", "recall_r"))
	_add_pin(w, x, y, life)
	w.idle = 0.0
	w.fire = true
	Arms.blast(f, h, x, y, _n(f, "needle", "plant_r") * _area(h), d * m, "needle")
	f.vfx("needleplant", h, x, y, _n(f, "needle", "plant_r") * _area(h))
	# Lin Yue's Thousand Blades (three stars): every fourth needle also throws the ring of eight blades.
	if h.index == 0 and h.stars >= 3:
		w.n += 1
		if w.n % int(_n(f, "needle", "ring_every")) == 0:
			var rn: int = int(_n(f, "needle", "ring_n"))
			for j: int in rn:
				Arms.shoot(f, h, x, y, j * TAU / rn, _n(f, "needle", "ring_v"), _n(f, "needle", "ring_life"), _n(f, "needle", "ring_r"),
					d * _n(f, "needle", "ring_mul"), "needle", int(_n(f, "needle", "ring_pierce")) + _pierce(h), "blade")


## Heron's Needle: Wind Step leaves a needle tied to the hero by a thread that cuts what it crosses; with no needle
## for a while, one is tossed onto the nearest foe.
static func _needle(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var d: float = Arms.base(f, h, "needle")
	var m: float = Arms._step_mul(f, lv, "needle")
	var reach: float = _n(f, "needle", "reach") * _area(h) * (_n(f, "needle", "reach3") if lv >= 3 else 1.0)
	_age_pins(f, h, w, "needle", reach, d * _n(f, "needle", "recall_mul") * m, "needle", _n(f, "needle", "recall_r"))
	if not w.pins.is_empty() or f.time() < w.toss_t + _n(f, "needle", "toss_wait"):
		w.idle = 0.0
	else:
		w.idle += f.dt
		if w.idle >= _n(f, "needle", "idle"):
			var e: Foe = Arms.nearest(f, h.x, h.y, _n(f, "needle", "toss_range") * _area(h))
			if e != null:
				w.idle = 0.0
				w.toss_t = f.time() + _n(f, "needle", "toss")
				f.vfx("needletoss", h, h.x, h.y, 0.0, 0.0, 0.0, e.x, e.y)
				Arms.later(f, _n(f, "needle", "toss"), {"kind": Arms.Later.NEEDLE_TOSS, "hero": h.seat, "w": w, "x": e.x, "y": e.y})
	if w.pins.is_empty():
		return
	var cut: float = d * _n(f, "needle", "cut_mul") * m * (1.0 + _n(f, "needle", "cut_per_count") * _count(h)) \
		* (_n(f, "needle", "cut_awake") if awake else 1.0)
	var cd: float = _n(f, "needle", "cut_cd")
	var width: float = _n(f, "needle", "width") + _n(f, "needle", "width_per_pierce") * _pierce(h)
	for pin: WeaponState.Pin in w.pins:
		_line(f, h, pin.x, pin.y, h.x, h.y, width, cut, "needle", cd, "needle")
	# Heaven-Stitching Needle: threads also run from needle to needle.
	if awake:
		for i: int in w.pins.size():
			for j: int in range(i + 1, w.pins.size()):
				_line(f, h, w.pins[i].x, w.pins[i].y, w.pins[j].x, w.pins[j].y, width, cut, "needle", cd, "needle")


# ---------- Heaven's Loom (sword + needle) ----------

static func _loom_pin(f: Fight, h: FightHero, w: WeaponState, x: float, y: float, life: float) -> void:
	while w.pins.size() >= int(_n(f, "loom", "most")):
		var old: WeaponState.Pin = w.pins[0]
		w.pins.remove_at(0)
		_recall(f, h, "loom", old, ArmsUnion._hero_dmg(f, h) * _n(f, "loom", "recall_mul"), "shuttle", _n(f, "loom", "recall_r"))
	_add_pin(w, x, y, life)


## A shuttle plants as a needle where its flight ends.
static func shuttle_steer(f: Fight, s: Attack, h: FightHero) -> void:
	if s.life > 0.0 or s.pinned:
		return
	s.pinned = true
	var w: WeaponState = h.ws.get("loom")
	if w != null and h.armory.fused.has("loom"):
		_loom_pin(f, h, w, s.x, s.y, _n(f, "loom", "pin_life"))
		f.vfx("needleplant_warm", h, s.x, s.y)


## Heaven's Loom: volleys of shuttles that plant as needles, every needle tied to the hero by a cutting thread.
static func _loom(f: Fight, h: FightHero, w: WeaponState) -> void:
	var hd: float = ArmsUnion._hero_dmg(f, h)
	_age_pins(f, h, w, "loom", _n(f, "loom", "reach") * _area(h), hd * _n(f, "loom", "recall_mul"), "shuttle", _n(f, "loom", "recall_r"))
	if not w.pins.is_empty():
		var cut: float = hd * _n(f, "loom", "cut_mul")
		var cd: float = _n(f, "loom", "cut_cd")
		var width: float = _n(f, "loom", "width") + _n(f, "loom", "width_per_pierce") * _pierce(h)
		for pin: WeaponState.Pin in w.pins:
			_line(f, h, pin.x, pin.y, h.x, h.y, width, cut, "loom", cd, "loom")
	if not Arms._due(f, w):
		return
	var e: Foe = Arms.nearest(f, h.x, h.y, _n(f, "loom", "range"))
	if e == null:
		return
	w.t = _n(f, "loom", "cd") / _haste(h)
	var shots: Array[Attack] = Arms.volley(f, h, h.x, h.y, Arms.angle_to(h.x, h.y, e.x, e.y), int(_n(f, "loom", "n")) + _count(h),
		_n(f, "loom", "gap"), _n(f, "loom", "v"), _n(f, "loom", "life"), _n(f, "loom", "r"), hd * _n(f, "loom", "mul"), "loom",
		Arms.ALL, "shuttle")
	for s: Attack in shots:
		s.steer = Arms.Steer.SHUTTLE
	# Thousand Blades (three stars) carries over: every fourth volley plants a star of eight needles around her.
	if h.index == 0 and h.stars >= 3:
		w.n += 1
		if w.n % int(_n(f, "loom", "ring_every")) == 0:
			var rn: int = int(_n(f, "loom", "ring_n"))
			var rr: float = _n(f, "loom", "ring_r")
			for j: int in rn:
				var a: float = j * TAU / rn
				_loom_pin(f, h, w, h.x + DetMathV8.cos_v8(a) * rr * _area(h), h.y + DetMathV8.sin_v8(a) * rr * _area(h),
					_n(f, "loom", "ring_life"))


# ---------- Plum-Rain Parasol (Mei Lan) ----------

## Plum-Rain Parasol: tosses spinning parasols into the thickest crowds; each draws foes in under a rain of needles,
## then snaps shut.
static func _parasol(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not Arms._due(f, w):
		return
	var picks: PackedFloat64Array = crowd(f, h.x, h.y, _n(f, "parasol", "range"), 1 + int(floorf(h.stats.get_stat("count") / 2.0)),
		_n(f, "parasol", "gap"), 0.0, 0.0, 0.0)
	if picks.is_empty():
		return
	w.t = (_n(f, "parasol", "cd4") if lv >= 4 else _n(f, "parasol", "cd")) / _haste(h)
	var d: float = Arms.base(f, h, "parasol")
	var m: float = Arms._step_mul(f, lv, "parasol")
	var big: float = (_n(f, "parasol", "r3") if lv >= 3 else _n(f, "parasol", "r")) * _area(h)
	for i: int in range(0, picks.size(), 2):
		f.vfx("parasoltoss", h, h.x, h.y, big, 0.0, 0.0, picks[i], picks[i + 1])
		Arms.later(f, _n(f, "parasol", "toss"), {"kind": Arms.Later.PARASOL_OPEN, "hero": h.seat, "x": picks[i], "y": picks[i + 1],
			"r": big, "d": d, "m": m, "lv": lv, "awake": awake})


static func _parasol_open(f: Fight, h: FightHero, x: float, y: float, big: float, d: float, m: float, lv: int, awake: bool) -> void:
	# Crimson Wind (Mei Lan, three stars) slows far longer.
	var slow: float = _n(f, "parasol", "slow_star") if h.index == 1 and h.stars >= 3 else _n(f, "parasol", "slow")
	var life: float = _n(f, "parasol", "life")
	var z: Attack = Arms.zone(f, h, x, y, big, life, _n(f, "parasol", "every"), d * _n(f, "parasol", "mul") * m, "parasol", "parasol")
	z.slow = slow
	z.on_tick = Arms.OnTick.PARASOL_PULL
	z.pull = _n(f, "parasol", "pull3") if lv >= 3 else _n(f, "parasol", "pull")
	Arms.later(f, life, {"kind": Arms.Later.PARASOL_SNAP, "hero": h.seat, "zone": z, "r": big, "d": d, "m": m, "lv": lv,
		"awake": awake})


## Each tick of an open parasol draws the foes around it in.
static func parasol_pull(f: Fight, z: Attack) -> void:
	for e: Foe in Arms.within(f, z.x, z.y, z.r * _n(f, "parasol", "pull_r")):
		_pull(f, e, z.x, z.y, z.pull)


static func _parasol_snap(f: Fight, h: FightHero, z: Attack, big: float, d: float, m: float, lv: int, awake: bool) -> void:
	Arms.ground(f, z.x, z.y, big * _n(f, "parasol", "snap_r"), d * _n(f, "parasol", "snap_mul") * m)
	f.vfx("parasnap", h, z.x, z.y, big, z.max_life * 2.4)
	for e: Foe in Arms.within(f, z.x, z.y, big * _n(f, "parasol", "snap_r")):
		Arms.hit(f, h, e, d * _n(f, "parasol", "snap_mul") * m, "parasol")
		if lv >= 4 and e.hp > 0.0:
			e.statuses.afflict("stun", _n(f, "parasol", "stun4"))
	if not awake:
		return
	# Blossoms After Rain: returning petals leave the parasol in a ring and fly home through the crowd.
	var n: int = int(_n(f, "parasol", "petals")) + _count(h)
	var back: float = _n(f, "parasol", "return_mul") if Arms._flag(h, "fanReturn") else 1.0
	var ring: float = _n(f, "parasol", "petal_ring")
	for i: int in n:
		var a: float = i * TAU / n
		var s: Attack = Arms.shoot(f, h, z.x + DetMathV8.cos_v8(a) * big * ring, z.y + DetMathV8.sin_v8(a) * big * ring, a,
			_n(f, "parasol", "petal_v"), _n(f, "parasol", "petal_life"), _n(f, "parasol", "petal_r"),
			d * _n(f, "parasol", "petal_mul") * m, "parasol", Arms.ALL, "petal")
		if s == null:
			continue
		s.out = _n(f, "parasol", "petal_out")
		s.back_mul = back
		s.steer = Arms.Steer.RETURN
		s.on_hit = Arms.OnHit.PETAL
		s.bursts = 0


# ---------- Blossom Rain Waltz (fan + parasol) ----------

## Blossom Rain Waltz: two parasols hop from crowd to crowd, pulling foes in under a slowing rain, while petals fly
## between them and the hero on the beat.
static func _waltz(f: Fight, h: FightHero, w: WeaponState) -> void:
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var big: float = _n(f, "waltz", "r") * _area(h)
	var side: float = _n(f, "waltz", "side")
	if w.orbs.is_empty():
		for s: float in [-1.0, 1.0]:
			var o: WeaponState.Orb = WeaponState.Orb.new()
			o.x = h.x + s * side
			o.y = h.y - _n(f, "waltz", "up")
			w.orbs.append(o)
		w.beat = _n(f, "waltz", "beat_first")
		w.turn = 0
		w.pull_t = 0.0
		w.rain_t = 0.0
		w.odd = false
	var toss: float = _n(f, "waltz", "toss")
	for par: WeaponState.Orb in w.orbs:
		if not (par.toss > 0.0):
			continue
		par.toss -= f.dt
		var t: float = minf(1.0, 1.0 - par.toss / toss)
		par.x = par.fx + (par.tx - par.fx) * t
		par.y = par.fy + (par.ty - par.fy) * t
		if par.toss <= 0.0:
			par.x = par.tx
			par.y = par.ty
			Arms.ground(f, par.x, par.y, _n(f, "waltz", "land_r") * _area(h), hd * _n(f, "waltz", "land_mul"))
			f.vfx("parasnap_land", h, par.x, par.y, _n(f, "waltz", "land_r") * _area(h))
			for e: Foe in Arms.within(f, par.x, par.y, _n(f, "waltz", "land_r") * _area(h)):
				Arms.hit(f, h, e, hd * _n(f, "waltz", "land_mul"), "waltz")
				if e.hp > 0.0:
					e.statuses.afflict("stun", _n(f, "waltz", "land_stun"))
	# The pull and the needle rain under each standing parasol.
	w.pull_t -= f.dt
	if w.pull_t <= 0.0:
		w.pull_t += _n(f, "waltz", "pull_every")
		var force: float = _n(f, "waltz", "pull")
		for par: WeaponState.Orb in w.orbs:
			if par.toss > 0.0:
				continue
			for e: Foe in Arms.within(f, par.x, par.y, big):
				_pull(f, e, par.x, par.y, force)
	w.rain_t -= f.dt
	if w.rain_t <= 0.0:
		w.rain_t += _n(f, "waltz", "rain_every")
		var rain: float = hd * _n(f, "waltz", "rain_mul")
		var slow: float = _n(f, "waltz", "slow_star") if h.index == 1 and h.stars >= 3 else _n(f, "waltz", "slow")
		var cd: float = _n(f, "waltz", "rain_cd")
		for par: WeaponState.Orb in w.orbs:
			if par.toss > 0.0:
				continue
			for e: Foe in Arms.within(f, par.x, par.y, big):
				if not Arms.cooled(f, e, "waltz", cd):
					continue
				Arms.hit(f, h, e, rain, "waltz", 0, false, true)
				if e.hp > 0.0:
					e.statuses.afflict("slow", slow)
	# The petal exchange on the beat, the direction alternating.
	w.beat -= f.dt
	if w.beat <= 0.0:
		w.beat += _n(f, "waltz", "beat") / _haste(h)
		w.odd = not w.odd
		for par: WeaponState.Orb in w.orbs:
			if not (par.toss > 0.0):
				_waltz_petals(f, h, par, int(_n(f, "waltz", "n")) + _count(h), hd, w.odd)
	# The hop: the parasols in turn leap to the thickest crowd nearby, away from the other one.
	if not Arms._due(f, w):
		return
	var hop: WeaponState.Orb = w.orbs[w.turn]
	var other: WeaponState.Orb = w.orbs[1 - w.turn]
	var at: PackedFloat64Array = crowd(f, h.x, h.y, _n(f, "waltz", "hop_range"), 1, 0.0, other.x, other.y, _n(f, "waltz", "apart"))
	if at.is_empty():
		# No crowd, but she walked away from it: it comes back to her side.
		var fx: float = hop.x - h.x
		var fy: float = hop.y - h.y
		if sqrt(fx * fx + fy * fy) > _n(f, "waltz", "far"):
			at.append(h.x + (side if w.turn == 1 else -side))
			at.append(h.y - _n(f, "waltz", "up"))
	if at.is_empty():
		return
	w.t = _n(f, "waltz", "cd") / _haste(h)
	w.turn = 1 - w.turn
	hop.fx = hop.x
	hop.fy = hop.y
	hop.tx = at[0]
	hop.ty = at[1]
	hop.toss = toss
	f.vfx("parasoltoss", h, hop.x, hop.y, _n(f, "waltz", "land_r") * _area(h), 0.0, 0.0, hop.tx, hop.ty)


static func _waltz_petals(f: Fight, h: FightHero, par: WeaponState.Orb, n: int, hd: float, home: bool) -> void:
	var px: float = h.x - par.x
	var py: float = h.y - par.y
	var d: float = sqrt(px * px + py * py)
	if d < _n(f, "waltz", "near"):
		return
	var v: float = _n(f, "waltz", "v")
	var dmg: float = hd * _n(f, "waltz", "mul")
	if home:
		# From the parasol to her: returning blooms that burst twice each, streaming side by side.
		var a: float = DetMathV8.atan2_v8(h.y - par.y, h.x - par.x)
		var nx: float = -DetMathV8.sin_v8(a)
		var ny: float = DetMathV8.cos_v8(a)
		var back: float = _n(f, "waltz", "return_mul") if Arms._flag(h, "fanReturn") else 1.0
		var lane: float = _n(f, "waltz", "lane")
		var lane_px: float = _n(f, "waltz", "lane_px")
		for i: int in n:
			var off: float = (i - (n - 1) / 2.0) * lane * lane_px
			var s: Attack = Arms.shoot(f, h, par.x + nx * off, par.y + ny * off, a, v, _n(f, "waltz", "life"), _n(f, "waltz", "r"),
				dmg, "waltz", Arms.ALL, "bloom")
			if s == null:
				continue
			s.back_mul = back
			s.steer = Arms.Steer.RETURN
			s.on_hit = Arms.OnHit.PETAL
			s.bursts = int(_n(f, "waltz", "bursts"))
	else:
		var shots: Array[Attack] = Arms.volley(f, h, h.x, h.y, DetMathV8.atan2_v8(par.y - h.y, par.x - h.x), n, _n(f, "waltz", "gap"),
			v, d / v + _n(f, "waltz", "out_life"), _n(f, "waltz", "r"), dmg, "waltz", Arms.ALL, "bloom")
		for s: Attack in shots:
			s.on_hit = Arms.OnHit.PETAL
			s.bursts = 0
