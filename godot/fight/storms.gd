class_name Storms
extends RefCounted
## Hazard storms: every few seconds a volley of shells falls around each hero in the stage's pattern and bursts
## where it lands, and stage 6's desert wind. Static, with the Fight passed in. A shell is an Attack of shape STORM in
## Fight.attacks (stepped in their order with the foes' other attacks). The JavaScript original is runStorm,
## runStormPos, runStormHit, runHazardKinds.storm and runGust in src/fight/game.js; numbers in data/fight/storms.json
## and each stage's pattern in data/fight/stages.json.
##
## The timer: first after 25 s (over the world's storm tune), then every stage's `every` seconds, 4% faster per
## Tribulation and 0.7 times that in the last minute before the master; 1 s after the master arrives and every 3 s
## in his fight. Patterns: spiral (around and on the hero), ring (around the hero; one on him in the master's
## fight), line (a wall across his path), rain (where he is heading, plus a scatter).
## A burst on a hero takes 12% (+1% per Tribulation) of his health (at least 15, before armour) and twice that when
## it lands within 80 of where the last one caught him less than 20 s ago (rooted). It ignores the grace of an
## ordinary hit, but not Wind Step's moment, a ward, a revive or another storm. Su Wanqing's domes catch shells in
## the air and bursts on the ground (ArmsHero2.intercept_mortar, catch_storm).
##
## Shifts, on purpose: a volley falls around each living hero (one hero: the JavaScript game's volley) and its
## bursts hurt each hero they reach; rooted memory is kept on each hero; the burst's sparks draw no random numbers
## (pictures); the path's hash is taken on the fight's clock (steps / 60), not on a summed time. A burst strikes the
## breakables under it (Terrain.storm, the JavaScript game's 'hazard' hook), whether or not a dome catches it on the
## ground; a shell a dome catches in the air strikes nothing.


static func _n(f: Fight, key: String) -> float:
	return FightData.num(f.data.storms, key)


static func _g(f: Fight, group: String) -> Dictionary:
	return f.data.storms[group]


## At the start of a fight: the first storm, the first gust, and no burst remembered.
static func start(f: Fight) -> void:
	f.storm_next = _n(f, "first") / f.world.get_stat("storm")
	f.gust_next = FightData.num(_g(f, "gust"), "first")
	f.gust_on = false
	var hit: Dictionary = _g(f, "hit")
	for h: FightHero in f.heroes:
		h.storm_x = FightData.num(hit, "far")
		h.storm_y = FightData.num(hit, "far")
		h.storm_t = FightData.num(hit, "never")


## The director's part (after the elites, before ordinary foes): the storm when it is due, and the desert wind.
static func direct(f: Fight, t: float) -> void:
	if t >= f.storm_next:
		volley(f, t)
	if f.stage.gust:
		_gust(f, t)


## The master arrived: the next storm in a second.
static func on_master(f: Fight, t: float) -> void:
	f.storm_next = t + _n(f, "master_first")


## Seconds until the storm after one at time t.
static func interval(f: Fight, t: float) -> float:
	var every: float
	if f.master != null:
		every = _n(f, "master_every")
	else:
		every = (FightData.num(f.stage.storm, "every") / (1.0 + _n(f, "peril_rate") * f.peril)
			* (_n(f, "last_mul") if t >= f.master_at() - _n(f, "last_minute") else 1.0))
	return every / f.world.get_stat("storm")


## A storm now: the next one timed, then a volley around each living hero.
static func volley(f: Fight, t: float) -> void:
	var st: Dictionary = f.stage.storm
	f.storm_next = t + interval(f, t)
	f._emit("storm", null, null, 0.0, str(st.get("look", "fire")))
	var p: Dictionary = _g(f, "path")
	var hash_m: float = FightData.num(p, "hash")
	var vh: float = DetMathV8.sin_v8(t * FightData.num(p, "vt") + f.storm_next * FightData.num(p, "vn")) * hash_m
	var volley_a: float = -PI / 2.0 + (vh - floorf(vh) - FightData.num(p, "centre")) * FightData.num(p, "volley_spread")
	var boss: bool = f.master != null
	var n: int = int(FightData.num(st, "n"))
	var pattern: String = str(st.get("pattern", "spiral"))
	var idx: PackedInt32Array = PackedInt32Array([0])
	for h: FightHero in f.heroes:
		if not h.alive():
			continue
		match pattern:
			"ring":
				var rr: float = _n(f, "ring_r")
				var k: int = maxi(int(_n(f, "ring_master_least")), n - int(_n(f, "ring_master_less"))) if boss else n
				for i: int in k:
					var a: float = float(i) / k * PI * 2.0 + t
					_at(f, t, h.x + DetMathV8.cos_v8(a) * rr, h.y + DetMathV8.sin_v8(a) * rr, idx, volley_a, st)
				if boss:
					_at(f, t, h.x, h.y, idx, volley_a, st)
			"line":
				var ahead: float = _n(f, "line_ahead")
				var gap: float = _n(f, "line_gap")
				var cx: float = h.x + h.dx * ahead
				var cy: float = h.y + h.dy * ahead
				for i: int in n:
					var o: float = (float(i) - float(n - 1) / 2.0) * gap
					_at(f, t, cx - h.dy * o, cy + h.dx * o, idx, volley_a, st)
			"rain":
				var lead: float = h.stats.get_stat("speed") * _n(f, "rain_lead") if h.moving else 0.0
				_at(f, t, h.x + h.dx * lead, h.y + h.dy * lead, idx, volley_a, st)
				var k: int = int(_n(f, "master_n")) if boss else n
				for i: int in range(1, k):
					var a: float = f.rng.next() * TAU
					var r: float = _n(f, "rain_r") + f.rng.next() * _n(f, "rain_r_add")
					_at(f, t, h.x + DetMathV8.cos_v8(a) * r, h.y + DetMathV8.sin_v8(a) * r, idx, volley_a, st)
			_:
				var k: int = int(_n(f, "master_n")) if boss else n
				for i: int in k:
					var a: float = i * _n(f, "spiral_turn") + t
					var r: float = 0.0 if i == 0 else _n(f, "spiral_r") + i * _n(f, "spiral_r_add")
					_at(f, t, h.x + DetMathV8.cos_v8(a) * r, h.y + DetMathV8.sin_v8(a) * r, idx, volley_a, st)


# One shell falling on (x, y): its drift and height come from a hash of the spot, its number in the volley and the
# clock (not the random stream), bent around the volley's angle.
static func _at(f: Fight, t: float, x: float, y: float, idx: PackedInt32Array, volley_a: float, st: Dictionary) -> void:
	var p: Dictionary = _g(f, "path")
	var hash_m: float = FightData.num(p, "hash")
	var i: float = idx[0]
	idx[0] += 1
	var k1: Array = p["f1"]
	var k2: Array = p["f2"]
	var k3: Array = p["f3"]
	var a1: float = k1[0]
	var b1: float = k1[1]
	var c1: float = k1[2]
	var d1: float = k1[3]
	var a2: float = k2[0]
	var b2: float = k2[1]
	var c2: float = k2[2]
	var d2: float = k2[3]
	var a3: float = k3[0]
	var b3: float = k3[1]
	var c3: float = k3[2]
	var d3: float = k3[3]
	var s1: float = DetMathV8.sin_v8(x * a1 + y * b1 + i * c1 + t * d1) * hash_m
	var s2: float = DetMathV8.sin_v8(x * a2 - y * b2 + i * c2 + t * d2) * hash_m
	var s3: float = DetMathV8.sin_v8(x * a3 + y * b3 + i * c3 + t * d3) * hash_m
	var f1: float = s1 - floorf(s1)
	var f2: float = s2 - floorf(s2)
	var f3: float = s3 - floorf(s3)
	var a: float = volley_a + (f1 - FightData.num(p, "centre")) * FightData.num(p, "a_spread")
	var drift: float = FightData.num(p, "drift") + f2 * FightData.num(p, "drift_add")
	var s: Attack = Attack.new()
	s.side = Attack.Side.FOE
	s.shape = Attack.Shape.STORM
	s.x = x
	s.y = y
	s.ox = DetMathV8.cos_v8(a) * drift
	s.oy = DetMathV8.sin_v8(a) * drift
	s.peak = FightData.num(p, "peak") + f3 * FightData.num(p, "peak_add")
	s.life = _n(f, "life")
	s.max_life = s.life
	s.r = FightData.num(st, "r")
	s.look = str(st.get("look", "fire"))
	s.source = "storm"
	# Pushed quietly: a shell announces itself when it bursts.
	f.attacks.append(s)


## Where a shell is at u (0: it starts, 1: it lands; NAN: now, from its life): x, y and height (runStormPos). It
## crests early and then falls steeply on its spot.
static func pos(f: Fight, s: Attack, u: float = NAN) -> PackedFloat64Array:
	if is_nan(u):
		u = clampf(1.0 - s.life / s.max_life, 0.0, 1.0)
	var inv: float = 1.0 - u
	var h: float = maxf(0.0, s.peak * inv * (1.0 + FightData.num(_g(f, "path"), "h_rise") * u))
	return PackedFloat64Array([s.x + s.ox * inv, s.y + s.oy * inv, h])


## One step of a falling shell (Fight._step_attacks): a dome may catch it on the way; when it lands it bursts and
## hurts each hero inside its radius.
static func step_shell(f: Fight, s: Attack) -> void:
	var prev: float = s.life
	s.life -= f.dt
	for h: FightHero in f.heroes:
		if h.alive() and ArmsHero2.intercept_mortar(f, h, s, prev):
			s.ended = true
			return
	if s.life > 0.0:
		return
	s.ended = true
	f._emit("storm_burst", null, null, s.r, s.look)
	f.terrain.storm(f, s.x, s.y, s.r)
	for h: FightHero in f.heroes:
		if h.alive() and sqrt(Fight._d2(s.x, s.y, h.x, h.y)) < s.r:
			hit(f, h, s)


## A burst on hero h (runStormHit).
static func hit(f: Fight, h: FightHero, s: Attack) -> void:
	var g: Dictionary = _g(f, "hit")
	var t: float = f.time()
	# The grace of an ordinary hit does not count (a Wind Step's moment that began within dash_inv seconds does).
	if h.inv > 0.0 and t + h.inv <= h.hit_inv + FightData.num(g, "eps") and t - h.dash_inv_at >= f.data.rule("dash_inv"):
		h.inv = 0.0
	if h.inv > 0.0:
		return
	if ArmsHero2.catch_storm(f, h, s):
		return
	var dx: float = h.x - h.storm_x
	var dy: float = h.y - h.storm_y
	var rooted: bool = sqrt(dx * dx + dy * dy) < FightData.num(g, "rooted_r") and t - h.storm_t < FightData.num(g, "rooted_secs")
	h.storm_x = h.x
	h.storm_y = h.y
	h.storm_t = t
	var split: bool = f.paced and FightData.num(g, "split") > 0.0
	var share: float = FightData.num(g, "split_share" if split else "share") + FightData.num(g, "share_peril") * f.peril
	var rmul: float = FightData.num(g, "rooted_mul") if rooted else 1.0
	if split:
		# A paced stage, an endless stage and the Ascent (the owner, 22 December 2026: a share of max health plus a
		# scaling number, so that a burst never takes all of a hero's health at once): the share of max health is
		# fixed, and only the flat part grows with the stage, Tribulation, the floors and the run's time.
		f.hurt(h, FightData.num(g, "flat") * rmul * f.world.get_stat("foe_dmg"), "storm", 0.0, false, true,
			share * h.stats.get_stat("max") * rmul)
	else:
		var n: float = maxf(FightData.num(g, "floor"), share * h.stats.get_stat("max") / f.diff_dmg())
		f.hurt(h, n * rmul * f.world.get_stat("foe_dmg"), "storm")
	h.hit_inv = FightData.num(g, "never")


# Stage 6's desert wind (runGust): pushes every hero not in Wind Step one way for a few seconds.
static func _gust(f: Fight, t: float) -> void:
	var g: Dictionary = _g(f, "gust")
	if f.gust_on:
		f.gust_t -= f.dt
		if f.gust_t <= 0.0:
			f.gust_on = false
		else:
			var push: float = FightData.num(g, "push")
			for h: FightHero in f.heroes:
				if h.alive() and h.dash <= 0.0:
					h.x += f.gust_dx * push * f.dt
					h.y += f.gust_dy * push * f.dt
		return
	if t < f.gust_next or StageEvents.warning(f):
		return
	f.gust_next = t + FightData.num(g, "every")
	var a: float = f.rng.next() * TAU
	f.gust_dx = DetMathV8.cos_v8(a)
	f.gust_dy = DetMathV8.sin_v8(a)
	f.gust_t = FightData.num(g, "secs")
	f.gust_on = true
	StageEvents.announce(f, str(g["text"]))
