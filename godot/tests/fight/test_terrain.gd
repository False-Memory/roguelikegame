extends PortTest
## Terrain (godot/fight/terrain.gd, numbers in data/fight/terrain.json): the hash and the layouts against the
## JavaScript game (support_terrain_ref.gd, made by tests/godot/ref/terrain_ref.cjs), the clear start, the window and
## its caps, heroes and foes pushed out, foe shots stopped, breakables struck by blasts, shots, hits, storms, heroes
## and masters, each size's health and drop table, the four effects, the events' spots, and the speed.

const REF = preload("res://tests/fight/support_terrain_ref.gd")

const HP: Array[float] = [8.0, 30.0, 45.0]
const RADIUS: Array[float] = [16.0, 20.0, 20.0]
const QI: Array[float] = [3.0, 5.0, 3.0]

var _next_id: int = 1


# A fight with an empty field (no foes, no weapons, a hero that cannot fall), its terrain placed around the start.
func _fight(seed32: int = 7, stage_i: int = 0) -> Fight:
	var f: Fight = Fight.new(seed32, stage_i, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]])
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	for h: FightHero in f.heroes:
		h.armory.weapons.clear()
	f.terrain.step(f)
	return f


# A breakable of size `size` at (x, y), added to the live list.
func _jar(f: Fight, size: int, x: float, y: float, effect: String = "") -> Terrain.Breakable:
	var b: Terrain.Breakable = Terrain.Breakable.new()
	b.id = 1000000000 + _next_id
	_next_id += 1
	b.size = size
	b.x = x
	b.y = y
	b.r = RADIUS[size]
	b.hp = HP[size]
	b.max_hp = HP[size]
	b.effect = effect
	f.terrain.breaks.append(b)
	return b


# A standing solid of the shape (0 circle, 1 box) at least `far` from the start, else null.
func _solid(f: Fight, shape: int, far: float = 700.0) -> Terrain.Solid:
	for s: Terrain.Solid in f.terrain.solids:
		if s.shape == shape and not s.shattered and sqrt(s.x * s.x + s.y * s.y) > far:
			return s
	return null


# A foe of kind at (x, y) that stays put unless something moves it.
func _foe(f: Fight, kind: String, x: float, y: float) -> Foe:
	var e: Foe = f.spawn(kind, false, NAN, false, x, y)
	e.x = x
	e.y = y
	e.hp = 100000.0
	return e


func _count(f: Fight, type: String) -> int:
	var c: int = 0
	for ev: Dictionary in f.events:
		if ev["type"] == type:
			c += 1
	return c


func _layout(t: Terrain) -> Array[String]:
	var out: Array[String] = []
	for s: Terrain.Solid in t.solids:
		out.append("%d %s %d %s %s %s %s %s %s %s" % [s.id, s.type, s.shape, bits_hex(s.x), bits_hex(s.y), bits_hex(s.r),
				bits_hex(s.hw), bits_hex(s.hh), bits_hex(s.rot), bits_hex(s.yaw)])
	for b: Terrain.Breakable in t.breaks:
		out.append("%d %s %d %s %s %s %s" % [b.id, b.type, b.size, bits_hex(b.x), bits_hex(b.y), bits_hex(b.r),
				bits_hex(b.hp)])
	return out


func test_hash_matches_js() -> void:
	var bad: int = 0
	for v: Variant in REF.HASH:
		var row: Array = v
		var i: int = row[0]
		var j: int = row[1]
		var s: int = row[2]
		var want: String = row[3]
		if bits_hex(Terrain.hash01(i, j, s)) != want:
			bad += 1
			if bad <= 3:
				eq(bits_hex(Terrain.hash01(i, j, s)), want, "terHash(%d, %d, %d)" % [i, j, s])
	eq(bad, 0, "all %d hashes match the JavaScript game to the bit" % REF.HASH.size())


func test_layouts_match_js() -> void:
	for v: Variant in REF.LAYOUTS:
		var c: Dictionary = v
		var stage_i: int = c["stage"]
		var seed_part: int = c["seed"]
		var x: float = c["x"]
		var y: float = c["y"]
		var t: Terrain = Terrain.new(FightData.shared().terrain)
		t.reset(stage_i, seed_part)
		var tseed: int = c["terrain_seed"]
		eq(t.seed, tseed, "terrain seed of stage %d, seed %d" % [stage_i, seed_part])
		t.refresh(int(floorf((x + 120.0) / 240.0)), int(floorf((y + 120.0) / 240.0)), x, y, 1.0)
		var want: Array[String] = []
		var sl: Array = c["solids"]
		var bl: Array = c["breaks"]
		for sv: Variant in sl:
			want.append(str(sv))
		for bv: Variant in bl:
			want.append(str(bv))
		var got: Array[String] = _layout(t)
		eq(got.size(), want.size(), "as many objects (stage %d, seed %d)" % [stage_i, seed_part])
		var bad: int = 0
		for k: int in mini(got.size(), want.size()):
			if got[k] != want[k]:
				bad += 1
				if bad <= 2:
					eq(got[k], want[k], "object %d (stage %d, seed %d)" % [k, stage_i, seed_part])
		eq(bad, 0, "the same field, in the same order (stage %d, seed %d)" % [stage_i, seed_part])
		ok(t.solids.size() <= 36 and t.breaks.size() <= 26, "within the caps")


func test_seed_from_fight() -> void:
	var f: Fight = Fight.new(1234567, 2)
	eq(f.terrain.seed, 2 * 7919 + 234567, "stage x 7919 + the fight seed's last six digits")
	var a: Fight = _fight(5, 1)
	var b: Fight = _fight(5, 1)
	var c: Fight = _fight(6, 1)
	eq(_layout(a.terrain), _layout(b.terrain), "the same seed gives the same field")
	ok(_layout(a.terrain) != _layout(c.terrain), "another seed another field")
	eq(a.rng.next(), b.rng.next(), "and the layout never draws from the fight's random stream")


func test_clear_start_and_caps() -> void:
	var most_s: int = 0
	var most_b: int = 0
	for seed32: int in range(1, 25):
		var f: Fight = _fight(seed32, seed32 % 6)
		var near: float = 1.0e9
		for s: Terrain.Solid in f.terrain.solids:
			near = minf(near, sqrt(s.x * s.x + s.y * s.y))
		for b: Terrain.Breakable in f.terrain.breaks:
			near = minf(near, sqrt(b.x * b.x + b.y * b.y))
		ok(near >= 400.0, "nothing within 400 of the start (seed %d: %.1f)" % [seed32, near])
		most_s = maxi(most_s, f.terrain.solids.size())
		most_b = maxi(most_b, f.terrain.breaks.size())
		var last: float = -1.0
		var sorted: bool = true
		for s: Terrain.Solid in f.terrain.solids:
			var d: float = s.x * s.x + s.y * s.y
			sorted = sorted and d >= last
			last = d
		ok(sorted, "solids nearest first (seed %d)" % seed32)
	eq(most_s, 36, "at most 36 solids, and the cap is reached")
	eq(most_b, 26, "at most 26 breakables, and the cap is reached")


func test_window_follows_hero() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	eq(f.terrain.refreshes, 1, "placed once")
	eq([f.terrain.ci, f.terrain.cj], [0, 0], "around the start")
	h.x = 100.0
	f.terrain.step(f)
	eq(f.terrain.refreshes, 1, "no refresh inside the same cell")
	h.x = 130.0
	f.terrain.step(f)
	eq(f.terrain.refreshes, 2, "a new cell refreshes")
	eq(f.terrain.ci, 1, "the window moved one cell")
	# Far away and back: the same objects, kept.
	var before: Array[String] = _layout(f.terrain)
	h.x = 5000.0
	h.y = -3000.0
	f.terrain.step(f)
	eq(f.terrain.ci, 21, "the window follows")
	h.x = 130.0
	h.y = 0.0
	f.terrain.step(f)
	eq(_layout(f.terrain), before, "coming back finds the same field")


func test_broken_and_shattered_stay_gone() -> void:
	var f: Fight = _fight(3)
	var t: Terrain = f.terrain
	var b: Terrain.Breakable = t.breaks[0]
	var s: Terrain.Solid = t.solids[0]
	t.break_one(f, b)
	t.shatter(f, s)
	eq(_count(f, "ter_break"), 1, "a break event")
	eq(_count(f, "ter_shatter"), 1, "a shatter event")
	ok(t.solid_at(int(floorf((s.x + 120.0) / 240.0)), int(floorf((s.y + 120.0) / 240.0))) == null, "a shattered solid blocks nothing")
	var t0: float = f.time()
	t.refresh(t.ci, t.cj, 0.0, 0.0, t0 + 0.5)
	ok(t.solids.has(s) and t.breaks.has(b), "kept 0.7 s for the view")
	t.refresh(t.ci, t.cj, 0.0, 0.0, t0 + 1.0)
	ok(not t.solids.has(s) and not t.breaks.has(b), "then gone")
	t.refresh(t.ci + 30, t.cj, 0.0, 0.0, t0 + 2.0)
	t.refresh(0, 0, 0.0, 0.0, t0 + 3.0)
	var ids: Dictionary = {}
	for o: Terrain.Solid in t.solids:
		ids[o.id] = true
	for o: Terrain.Breakable in t.breaks:
		ids[o.id] = true
	ok(not ids.has(s.id) and not ids.has(b.id), "and never come back")


func test_hero_pushed_and_swept() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	var s: Terrain.Solid = _solid(f, 0)
	ok(s != null, "a round solid far from the start")
	if s == null:
		return
	# Standing in it: pushed out along the line from its centre.
	var t: Terrain = f.terrain
	ok(t.push(s.x + 5.0, s.y, 14.0) == s, "push reports the solid")
	eq(t.px, s.x + s.r + 14.0, "out to the edge plus the hero's radius")
	eq(t.py, s.y, "along the line from the centre")
	ok(t.push(s.x + s.r + 15.0, s.y, 14.0) == null, "clear of it: nothing")
	# Walking through it: the sweep stops at the near side.
	h.x = s.x + s.r + 34.0
	h.y = s.y
	t.step(f)
	t.step(f)
	eq(h.x, s.x + s.r + 34.0, "standing beside it")
	h.x = s.x - s.r - 34.0
	t.step(f)
	ok(absf(h.x - (s.x + s.r + 14.0)) < 1.0e-9 and absf(h.y - s.y) < 1.0e-9,
			"a dash through it stops on the near side (%.3f, %.3f)" % [h.x - s.x, h.y - s.y])
	# A box: out through the nearest face.
	var w: Terrain.Solid = _solid(f, 1, 400.0)
	if w == null:
		var g: Fight = _fight(1)
		w = _solid(g, 1, 400.0)
		t = g.terrain
	ok(w != null, "a wall")
	if w == null:
		return
	t.push(w.x + w.hw - 2.0, w.y, 14.0)
	eq(t.px, w.x + w.hw + 14.0, "out of a wall through the nearest face")
	eq(t.py, w.y, "straight out")
	t.push(w.x + w.hw + 8.0, w.y + w.hh + 8.0, 14.0)
	var dx: float = t.px - (w.x + w.hw)
	var dy: float = t.py - (w.y + w.hh)
	ok(absf(sqrt(dx * dx + dy * dy) - 14.0) < 1.0e-9, "out of a corner along the diagonal")


func test_foes_pushed_and_slide() -> void:
	var f: Fight = _fight()
	var s: Terrain.Solid = _solid(f, 0)
	if s == null:
		ok(false, "a round solid")
		return
	var e: Foe = _foe(f, "guard", s.x + s.r + 24.0 - 6.0, s.y)
	e.kx = 5.0
	var stun: Foe = _foe(f, "guard", s.x + s.r + 24.0 - 6.0, s.y)
	stun.statuses.afflict("stun", 1.0)
	var rider: Foe = _foe(f, "rider", s.x, s.y)
	var warden: Foe = _foe(f, "warden", s.x, s.y + 1.0)
	warden.ringed = true
	var free: Foe = _foe(f, "warden", s.x - 1.0, s.y)
	f.terrain.step(f)
	eq(stun.x, s.x + s.r + 24.0, "a stunned foe is pushed out and stays")
	eq(stun.y, s.y, "without sliding")
	eq(e.kx, 0.0, "the push cancels knockback")
	eq(e.x, s.x + s.r + 24.0, "pushed out to the surface")
	# It slides along the surface toward the hero's side (the hero stands at the start).
	var hx: float = -e.x
	var hy: float = -s.y
	var dot: float = hy / sqrt(hx * hx + hy * hy)
	var side: float = (1.0 if e.id % 2 == 0 else -1.0) if absf(dot) < 0.1 else (1.0 if dot > 0.0 else -1.0)
	eq(e.y, s.y + side * 0.9 * e.speed * f.dt, "slides 0.9 of its pace along the surface, toward the hero")
	eq(rider.x, s.x, "riders pass through")
	eq(warden.y, s.y + 1.0, "an encirclement's wardens pass through")
	ok(not Terrain.overlap(free.x, free.y, free.r, s), "a warden outside an encirclement is pushed")
	# Off: nothing pushed.
	f.terrain.set_on(false)
	var g: Foe = _foe(f, "guard", s.x, s.y)
	f.terrain.step(f)
	eq(g.x, s.x, "terrain off pushes nothing")
	eq(f.terrain.solids.size(), 0, "and has no solids")
	f.terrain.set_on(true)
	f.terrain.step(f)
	ok(f.terrain.solids.size() > 0, "back on, placed again")


func test_foe_shots_and_drops() -> void:
	var f: Fight = _fight()
	var s: Terrain.Solid = _solid(f, 0)
	if s == null:
		ok(false, "a round solid")
		return
	var hit: Attack = Attack.new()
	hit.x = s.x + s.r + 2.0
	hit.y = s.y
	hit.life = 1.0
	var miss: Attack = Attack.new()
	miss.x = s.x + s.r + 4.0
	miss.y = s.y
	miss.life = 1.0
	var later: Attack = Attack.new()
	later.x = s.x
	later.y = s.y
	later.life = 1.0
	later.delay = 0.5
	f.attacks.append_array([hit, miss, later])
	var d: Drop = Loot.drop(f, "jade", s.x + 1.0, s.y, 3.0)
	d.x = s.x + 1.0
	d.y = s.y
	f.terrain.step(f)
	ok(hit.ended and hit.life == 0.0, "a foe shot touching a solid stops")
	ok(not miss.ended, "one 3 away flies on")
	ok(not later.ended, "one not yet fired is left alone")
	ok(d.ter_ok and not f.terrain.blocked(d.x, d.y, 10.0), "a drop is pushed out of a solid")
	eq(d.x, s.x + s.r + 10.0, "to its edge")


func test_sizes_hp_and_qi() -> void:
	var seen: Dictionary = {}
	var bad: Array[String] = []
	for seed32: int in range(1, 13):
		var f: Fight = _fight(seed32, seed32 % 6)
		for b: Terrain.Breakable in f.terrain.breaks:
			seen[b.size] = true
			if b.max_hp != HP[b.size] or b.hp != HP[b.size] or b.r != RADIUS[b.size]:
				bad.append("%s %g/%g r %g" % [b.type, b.hp, b.max_hp, b.r])
	eq(seen.size(), 3, "all three sizes appear")
	eq(bad, [] as Array[String], "health 8, 30, 45 and radius 16, 20, 20 by size")
	var g: Fight = _fight()
	for size: int in 3:
		g.drops.clear()
		var b: Terrain.Breakable = _jar(g, size, 300.0, 0.0)
		g.terrain.break_one(g, b)
		ok(b.dead and b.hp == 0.0, "broken")
		eq(g.drops[0].type, "qi", "qi first")
		eq(g.drops[0].value, QI[size], "size %d gives %d qi" % [size, int(QI[size])])
	# A breakable is struck once per step, whatever strikes it.
	var j: Terrain.Breakable = _jar(g, 1, 300.0, 0.0)
	g.terrain.strike(g, 300.0, 0.0, 10.0, 4.0)
	g.terrain.strike(g, 300.0, 0.0, 10.0, 4.0)
	eq(j.hp, 26.0, "struck once in a step")
	g.steps += 1
	g.terrain.strike(g, 300.0, 0.0, 10.0, 4.0)
	eq(j.hp, 22.0, "and again the next")
	g.steps += 1
	g.terrain.strike(g, 300.0 + 10.0 + 20.0, 0.0, 10.0, 4.0)
	eq(j.hp, 22.0, "edges must overlap")
	g.terrain.strike(g, 300.0 + 10.0 + 19.0, 0.0, 10.0, 4.0)
	eq(j.hp, 18.0, "edges overlapping")


func test_drop_tables() -> void:
	var t: Terrain = Terrain.new(FightData.shared().terrain)
	var small: Array = t.table(0)
	eq(t.table(2), small, "special stands roll the small table")
	eq(Terrain.roll_row(small, 0.2799, 1.0), 0, "jade below 0.28")
	eq(Terrain.roll_row(small, 0.2801, 1.0), 1, "a bun up to 0.35")
	eq(Terrain.roll_row(small, 0.3501, 1.0), 2, "a stone up to 0.41")
	eq(Terrain.roll_row(small, 0.4101, 1.0), -1, "nothing above")
	var medium: Array = t.table(1)
	var want: Array[String] = ["jade", "bun", "stone", "vortex", "talisman", "shard", "merit"]
	var ends: Array[float] = [0.40, 0.52, 0.64, 0.70, 0.74, 0.77, 0.774]
	for k: int in want.size():
		var row: Array = medium[k]
		eq(str(row[0]), want[k], "medium row %d" % k)
		eq(Terrain.roll_row(medium, ends[k] - 0.0005, 1.0), k, "%s below %.3f" % [want[k], ends[k]])
	eq(Terrain.roll_row(medium, 0.7745, 1.0), -1, "nothing above 0.774")
	eq(Terrain.roll_row(medium, 0.79, 2.0), 5, "double loot doubles the shard chance")
	eq(Terrain.roll_row(medium, 0.805, 2.0), 6, "and the gear chance")
	eq(Terrain.roll_row(medium, 0.75, 1.0), 5, "a shard at 0.75")
	# Over many breaks the drops come at their odds, with their values.
	var f: Fight = _fight(9)
	var got: Dictionary = {}
	var bad_pouch: int = 0
	var n: int = 4000
	for i: int in n:
		f.drops.clear()
		var b: Terrain.Breakable = _jar(f, 0, 300.0, 0.0)
		f.terrain.break_one(f, b)
		f.terrain.breaks.clear()
		for d: Drop in f.drops:
			if d.type != "qi":
				var had: int = got.get(d.type, 0)
				got[d.type] = had + 1
				if d.type == "jade" and d.value != 3.0:
					bad_pouch += 1
	eq(bad_pouch, 0, "a small jar's Jade pouch holds 3")
	var nj: int = got.get("jade", 0)
	var nb: int = got.get("bun", 0)
	var ns: int = got.get("stone", 0)
	var jade: float = float(nj) / n
	var bun: float = float(nb) / n
	var stone: float = float(ns) / n
	ok(absf(jade - 0.28) < 0.025, "Jade from 28%% of small jars (%.3f)" % jade)
	ok(absf(bun - 0.07) < 0.015, "a bun from 7%% (%.3f)" % bun)
	ok(absf(stone - 0.06) < 0.015, "a stone from 6%% (%.3f)" % stone)
	f.drops.clear()
	var m: Terrain.Breakable = null
	var pouch: float = 0.0
	while pouch == 0.0:
		f.drops.clear()
		m = _jar(f, 1, 300.0, 0.0)
		f.terrain.break_one(f, m)
		for d: Drop in f.drops:
			if d.type == "jade":
				pouch = d.value
	eq(pouch, 8.0, "a medium crate's Jade pouch holds 8")


func test_fire() -> void:
	var f: Fight = _fight()
	var t: Terrain = f.terrain
	var near: Foe = _foe(f, "guard", 300.0 + 70.0 + 24.0 - 1.0, 0.0)
	var far: Foe = _foe(f, "guard", 300.0, 70.0 + 24.0 + 1.0)
	near.hp = 1000.0
	far.hp = 1000.0
	t.break_one(f, _jar(f, 2, 300.0, 0.0, "fire"))
	eq(t.pools.size(), 1, "a fire pool")
	var burn: float = maxf(1.0, JsNum.math_round(f.heroes[0].stats.get_stat("damage") * 0.6))
	for i: int in 11:
		t.step(f)
	eq(near.hp, 1000.0, "nothing in the first 0.2 s")
	for i: int in 3:
		t.step(f)
	eq(near.hp, 1000.0 - burn, "then the hero's damage x 0.6")
	for i: int in 300:
		t.step(f)
	eq(near.hp, 1000.0 - burn * 8.0, "every 0.5 s for 4 s: 8 burns")
	eq(far.hp, 1000.0, "only inside the pool")
	eq(f.damage_by.get("terrain", 0.0), burn * 8.0, "counted as terrain damage")
	# At most six pools; the seventh reuses the first.
	for k: int in 7:
		t.break_one(f, _jar(f, 2, 300.0 + k * 10.0, 0.0, "fire"))
	eq(t.pools.size(), 6, "six pools at most")


func test_steel_mind_bell() -> void:
	var f: Fight = _fight()
	var t: Terrain = f.terrain
	eq(f.world.get_stat("hero_dmg"), 1.0, "hero damage as usual")
	t.break_one(f, _jar(f, 2, 300.0, 0.0, "steel"))
	eq(f.world.get_stat("hero_dmg"), 1.25, "a weapon rack: hero damage x 1.25")
	for i: int in 300:
		t.step(f)
	t.break_one(f, _jar(f, 2, 300.0, 0.0, "steel"))
	eq(f.world.get_stat("hero_dmg"), 1.25, "a second rack renews it without stacking")
	for i: int in 599:
		t.step(f)
	eq(f.world.get_stat("hero_dmg"), 1.25, "for 10 s from the last")
	for i: int in 2:
		t.step(f)
	eq(f.world.get_stat("hero_dmg"), 1.0, "then back")
	t.break_one(f, _jar(f, 2, 300.0, 0.0, "mind"))
	eq(f.world.get_stat("qi"), 1.3, "an incense burner: qi x 1.3")
	for i: int in 12 * 60 - 1:
		t.step(f)
	eq(f.world.get_stat("qi"), 1.3, "for 12 s")
	for i: int in 2:
		t.step(f)
	eq(f.world.get_stat("qi"), 1.0, "then back")
	var near: Foe = _foe(f, "guard", 300.0 + 219.0, 0.0)
	var far: Foe = _foe(f, "guard", 300.0, 221.0)
	t.break_one(f, _jar(f, 2, 300.0, 0.0, "bell"))
	eq(near.statuses.secs("stun"), 1.2, "a hand-bell stuns foes within 220 for 1.2 s")
	ok(not far.statuses.has("stun"), "and none further")
	var log: Array[String] = []
	for ev: Dictionary in f.events:
		if ev["type"] == "ter_break":
			log.append(str(ev["source"]))
	eq(log, ["steel", "steel", "mind", "bell"], "each break tells the view its effect")


func test_strikes_shots_hits_storms() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	# A weapon blast.
	var crate: Terrain.Breakable = _jar(f, 1, 300.0, 0.0)
	Arms.blast(f, h, 300.0 + 40.0 + 20.0 - 1.0, 0.0, 40.0, 12.0, "test")
	eq(crate.hp, 18.0, "a weapon blast strikes a crate it reaches")
	# A hero shot strikes each breakable it crosses once.
	f.steps += 1
	var s: Attack = Arms.shoot(f, h, 300.0, 0.0, 0.0, 0.0, 1.0, 6.0, 5.0, "test")
	f.terrain.shot(f, s)
	f.steps += 1
	f.terrain.shot(f, s)
	eq(crate.hp, 13.0, "a shot strikes once")
	ok(s.hit.has(Terrain.SHOT_KEY - crate.id), "and remembers it")
	f.steps += 1
	var shot2: Attack = Arms.shoot(f, h, 240.0, 0.0, 0.0, 600.0, 1.0, 6.0, 5.0, "test")
	for i: int in 10:
		Arms._step_shot(f, shot2)
	eq(crate.hp, 8.0, "a flying shot strikes it on the way")
	# A hit on a foe lands on the breakables within 60 of it.
	f.steps += 1
	var e: Foe = _foe(f, "guard", 300.0, 59.0)
	var jar: Terrain.Breakable = _jar(f, 2, 300.0, 59.0 + 61.0)
	var dealt: float = f.deal(e, 5.0, "test", 0, 0)
	eq(crate.hp, 8.0 - dealt, "a hit within 60 of the crate strikes it too")
	eq(jar.hp, 45.0, "and not one 61 away")
	# A storm's burst: 30 to each breakable under it.
	var small: Terrain.Breakable = _jar(f, 0, -600.0, 0.0)
	var medium: Terrain.Breakable = _jar(f, 1, -600.0, 30.0)
	var special: Terrain.Breakable = _jar(f, 2, -600.0, -30.0)
	var out: Terrain.Breakable = _jar(f, 0, -600.0 - 72.0 - 16.0, 0.0)
	var shell: Attack = Attack.new()
	shell.shape = Attack.Shape.STORM
	shell.x = -600.0
	shell.y = 0.0
	shell.life = f.dt / 2.0
	shell.max_life = 1.35
	shell.r = 72.0
	f.steps += 1
	Storms.step_shell(f, shell)
	ok(small.dead and medium.dead, "a burst breaks jars and crates")
	eq(special.hp, 15.0, "and cracks a stand")
	eq(out.hp, 8.0, "but nothing out of reach")
	# A hero walking into a breakable breaks it.
	var touch: Terrain.Breakable = _jar(f, 2, h.x + 14.0 + 20.0 - 1.0, h.y)
	f.terrain.step(f)
	ok(touch.dead, "a hero breaks what it touches")


func test_master_smashes() -> void:
	var f: Fight = _fight()
	var s: Terrain.Solid = _solid(f, 0)
	if s == null:
		ok(false, "a round solid")
		return
	var m: Foe = f.spawn("master", false, NAN, false, s.x + s.r + 36.0 + 5.0, s.y)
	m.x = s.x + s.r + 36.0 + 5.0
	m.y = s.y
	var stand: Terrain.Breakable = _jar(f, 2, m.x, m.y + 36.0 + 6.0 + 20.0 - 1.0)
	var away: Terrain.Breakable = _jar(f, 2, m.x, m.y - 36.0 - 6.0 - 20.0 - 1.0)
	f.terrain.step(f)
	ok(s.shattered, "a master shatters a solid within 6 of its edge")
	eq(m.x, s.x + s.r + 36.0 + 5.0, "and is not pushed")
	ok(stand.dead, "and breaks what it reaches")
	ok(not away.dead, "but not further")
	eq(_count(f, "ter_shatter"), 1, "one shatter")


func test_free_spots() -> void:
	var f: Fight = _fight()
	var s: Terrain.Solid = _solid(f, 0)
	if s == null:
		ok(false, "a round solid")
		return
	f.terrain.free_at(s.x + 1.0, s.y, 20.0)
	ok(not f.terrain.blocked(f.terrain.px, f.terrain.py, 20.0), "a free spot near a solid")
	eq(f.terrain.px, s.x + s.r + 20.0, "the nearest")
	for id: String in ["thief", "shrine", "rival", "ambush"]:
		var ev: StageEvent = StageEvent.new()
		ev.id = id
		ev.spot_x = s.x + 1.0
		ev.spot_y = s.y
		f.terrain.free_spot(ev)
		if id == "ambush":
			eq(ev.spot_x, s.x + 1.0, "other events keep their spot")
		else:
			eq(ev.spot_x, s.x + s.r + 40.0, "the %s's spot moves 40 clear of the solid" % id)


func _timed(on: bool) -> PackedFloat64Array:
	var f: Fight = Fight.new(11, 0, 0, [["max", "=", 1000000000.0]])
	f.terrain.set_on(on)
	var t0: int = Time.get_ticks_usec()
	var broken: int = 0
	while f.steps < 180 * 60:
		var a: float = float(f.steps) / 240.0
		f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "ter_break":
				broken += 1
	var us: float = Time.get_ticks_usec() - t0
	return PackedFloat64Array([us / 1000.0 / f.steps, float(broken), float(f.foes.size()), float(f.kills)])


func test_speed() -> void:
	var on: PackedFloat64Array = _timed(true)
	var off: PackedFloat64Array = _timed(false)
	ok(on[1] > 0.0, "the hero's weapon broke breakables (%d)" % int(on[1]))
	print("INFO terrain: 180 s of stage 1 with the starting weapon, terrain on %.3f ms a step (%d broken, %d foes, %d kills)"
			% [on[0], int(on[1]), int(on[2]), int(on[3])])
	print("INFO terrain: the same fight with terrain off %.3f ms a step (%d foes, %d kills)" % [off[0], int(off[2]), int(off[3])])
