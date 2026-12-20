extends PortTest
## Lu Mo's Cinnabar Circle, Writ of Judgment, Never-Dry Inkstone, Encircling Sea of Ink and Ledger of Life and Death
## (godot/fight/arms_hero3.gd, numbers in data/fight/weapons.json).


# A fight with no foes yet, Lu Mo (stars) holding only weapon id at level lv (or union id when union); he cannot
# fall and never crits.
func _fight(id: String, lv: int = 1, awake: bool = false, stars: int = 1, union: bool = false) -> Fight:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], 5, stars)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	if id == "":
		return f
	if union:
		h.armory.fused[id] = true
	else:
		h.armory.weapons[id] = lv
		if awake:
			h.armory.awake[id] = true
	return f


func _dummy(f: Fight, dx: float, dy: float, hp: float = 1000000000.0) -> Foe:
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("guard", false, NAN, false, h.x + dx, h.y + dy)
	e.hp = hp
	e.max_hp = 1000000000.0
	e.speed = 0.0
	return e


# Steps the fight, holding the foes where they stand.
func _run(f: Fight, steps: int, hold: Array[Foe] = []) -> Array[Dictionary]:
	var at: PackedFloat64Array = PackedFloat64Array()
	for e: Foe in hold:
		at.append(e.x)
		at.append(e.y)
	var log: Array[Dictionary] = []
	for i: int in steps:
		f.step()
		log.append_array(f.events)
		for j: int in hold.size():
			hold[j].x = at[2 * j]
			hold[j].y = at[2 * j + 1]
			hold[j].kx = 0.0
			hold[j].ky = 0.0
	return log


# Walks units along (mx, my), then stands.
func _leg(f: Fight, mx: float, my: float, units: float, hold: Array[Foe] = []) -> Array[Dictionary]:
	var h: FightHero = f.heroes[0]
	var steps: int = int(ceilf(units / (h.stats.get_stat("speed") * f.dt)))
	f.set_move(0, mx, my)
	var log: Array[Dictionary] = _run(f, steps, hold)
	f.set_move(0, 0.0, 0.0)
	return log


# Walks a box that closes on itself: east 120, north 100, west 85, then south across the first leg (at x0 + 35).
# The circle is about x0 + 35 .. x0 + 120 by y0 - 100 .. y0.
func _box(f: Fight, hold: Array[Foe] = []) -> Array[Dictionary]:
	var log: Array[Dictionary] = _leg(f, 1.0, 0.0, 120.0, hold)
	log.append_array(_leg(f, 0.0, -1.0, 100.0, hold))
	log.append_array(_leg(f, -1.0, 0.0, 85.0, hold))
	log.append_array(_leg(f, 0.0, 1.0, 150.0, hold))
	return log


func _count(log: Array[Dictionary], type: String, source: String, foe: Foe = null) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == type and ev["source"] == source and (foe == null or ev["foe"] == foe):
			c += 1
	return c


func _amounts(log: Array[Dictionary], source: String, foe: Foe) -> Array[float]:
	var out: Array[float] = []
	for ev: Dictionary in log:
		if ev["type"] == "hit" and ev["source"] == source and ev["foe"] == foe:
			var a: float = ev["amount"]
			out.append(a)
	return out


# What Fight.deal makes of n with no crit, no vulnerability.
func _dealt(f: Fight, n: float, crit: bool = false) -> float:
	var h: FightHero = f.heroes[0]
	return maxf(1.0, JsNum.math_round(n * h.stats.get_stat("dmg_mul") * (h.stats.get_stat("crit_dmg") if crit else 1.0)
		* f.world.get_stat("hero_dmg")))


func _zones(f: Fight, look: String) -> Array[Attack]:
	var out: Array[Attack] = []
	for z: Attack in f.hero_zones:
		if z.look == look and z.life > 0.0:
			out.append(z)
	return out


func test_each_weapon_and_union_strikes() -> void:
	# Cinnabar Circle: a box walked around a foe.
	var f: Fight = _fight("loop")
	var e: Foe = _dummy(f, 75.0, -50.0)
	var log: Array[Dictionary] = _box(f, [e])
	ok(_count(log, "hit", "loop", e) > 0, "loop strikes a foe inside the circle")
	ok(_count(log, "fire", "loop") > 0, "loop tells the view it fired")
	# Writ of Judgment: the accused loses enough health in time.
	f = _fight("writ")
	e = _dummy(f, 100.0, 0.0)
	_run(f, 2, [e])
	var w: WeaponState = f.heroes[0].ws["writ"]
	eq(w.cases.size(), 1, "writ charges the foe")
	f.strike(e, w.cases[0].need)
	log = _run(f, 1, [e])
	ok(_count(log, "hit", "writ", e) > 0, "writ strikes a convicted foe")
	ok(_count(log, "fire", "writ") > 0, "writ tells the view it fired")
	for id: String in ["inksea", "ledger"]:
		f = _fight(id, 1, false, 1, true)
		e = _dummy(f, 60.0, 0.0)
		log = _run(f, 240, [e])
		ok(_count(log, "hit", id, e) > 0, "%s strikes a foe 60 units away" % id)
		ok(_count(log, "hit", "brush", e) > 0, "%s's awakened brush flicks ink" % id)
		ok(_count(log, "fire", id) > 0, "%s tells the view it fired" % id)


func test_polygon_maths() -> void:
	var c: ArmsHero3.Circle = ArmsHero3.Circle.new()
	c.poly = PackedFloat64Array([0.0, 0.0, 100.0, 0.0, 100.0, 100.0, 0.0, 100.0])
	ArmsHero3._shape(c)
	eq(c.area, 10000.0, "a square's area")
	eq(c.cx, 50.0, "and centre x")
	eq(c.cy, 50.0, "and centre y")
	ok(ArmsHero3._inside(c.poly, 50.0, 50.0), "the centre is inside")
	ok(not ArmsHero3._inside(c.poly, 150.0, 50.0) and not ArmsHero3._inside(c.poly, -5.0, 50.0), "outside is outside")
	ok(ArmsHero3._near_edge(c.poly, -10.0, 50.0, 14.0) and not ArmsHero3._near_edge(c.poly, -20.0, 50.0, 14.0),
		"within 14 of an edge counts")
	# A shape that twists over itself has no area: the box centre.
	var t: ArmsHero3.Circle = ArmsHero3.Circle.new()
	t.poly = PackedFloat64Array([0.0, 0.0, 100.0, 100.0, 100.0, 0.0, 0.0, 100.0])
	ArmsHero3._shape(t)
	eq(t.area, 0.0, "a bow tie's signed area cancels")
	ok(t.cx == 50.0 and t.cy == 50.0, "and its centre is the box centre")
	# An L: the centroid of the area, not of the corners.
	var l: ArmsHero3.Circle = ArmsHero3.Circle.new()
	l.poly = PackedFloat64Array([0.0, 0.0, 200.0, 0.0, 200.0, 100.0, 100.0, 100.0, 100.0, 200.0, 0.0, 200.0])
	ArmsHero3._shape(l)
	eq(l.area, 30000.0, "an L's area")
	ok(absf(l.cx - 250.0 / 3.0) < 0.000000001 and absf(l.cy - 250.0 / 3.0) < 0.000000001, "an L's centroid (%f, %f)" % [l.cx, l.cy])
	# Foes inside or near the edge, in the fight's order.
	var f: Fight = _fight("")
	var a: Foe = _dummy(f, 0.0, 0.0)
	a.x = 50.0
	a.y = 50.0
	var foes: Array[Foe] = []
	for p: Array in [[50.0, 50.0], [-10.0, 50.0], [-30.0, 50.0], [50.0, 113.0], [300.0, 300.0]]:
		var px: float = p[0]
		var py: float = p[1]
		var e: Foe = _dummy(f, 0.0, 0.0)
		e.x = px
		e.y = py
		foes.append(e)
	a.hp = 0.0
	var caught: Array[Foe] = ArmsHero3.enclosed(f, c, 14.0)
	eq(caught.size(), 3, "inside, 10 and 13 from the edge are caught; 30 off and far are not, nor the fallen")
	ok(caught.has(foes[0]) and caught.has(foes[1]) and caught.has(foes[3]), "the right three")


func test_path_closes_on_the_oldest_crossing_and_drops_small_loops() -> void:
	var f: Fight = _fight("loop")
	var h: FightHero = f.heroes[0]
	var w: WeaponState = WeaponState.new()
	var big: Array = [[0, 0], [60, 0], [120, 0], [120, 60], [120, 120], [60, 120], [30, 120], [30, 60], [30, -30]]
	for i: int in big.size():
		var p: Array = big[i]
		var px: int = p[0]
		var py: int = p[1]
		w.pts_x.append(px)
		w.pts_y.append(py)
		w.pts_t.append(0.0)
		w.pts_dash.append(1 if i == big.size() - 1 else 0)
	var c: ArmsHero3.Circle = ArmsHero3._close(f, h, w)
	ok(c != null, "the newest segment crossing the first closes a circle")
	if c == null:
		return
	eq(c.poly, PackedFloat64Array([30.0, 0.0, 60.0, 0.0, 120.0, 0.0, 120.0, 60.0, 120.0, 120.0, 60.0, 120.0, 30.0, 120.0, 30.0, 60.0]),
		"its corners: the crossing, then every point after it but the newest")
	eq(c.area, 10800.0, "its area")
	ok(c.cx == 75.0 and c.cy == 60.0, "its centre")
	ok(h.loop_dashed, "its newest point was laid by Wind Step")
	# A quarter the size: under 3,000 square units, dropped with the path before it.
	var s: WeaponState = WeaponState.new()
	for i: int in big.size():
		var p: Array = big[i]
		var px: int = p[0]
		var py: int = p[1]
		s.pts_x.append(px / 4.0)
		s.pts_y.append(py / 4.0)
		s.pts_t.append(0.0)
		s.pts_dash.append(0)
	ok(ArmsHero3._close(f, h, s) == null, "a small loop closes nothing")
	eq(s.pts_x.size(), 8, "and the point before its crossing is dropped")
	ok(not h.loop_dashed, "the crossing's newest point was walked")
	# Six points never close.
	var six: WeaponState = WeaponState.new()
	for i: int in 6:
		var p: Array = big[i + 3]
		var px: int = p[0]
		var py: int = p[1]
		six.pts_x.append(px)
		six.pts_y.append(py)
		six.pts_t.append(0.0)
		six.pts_dash.append(0)
	ok(ArmsHero3._close(f, h, six) == null, "fewer than seven points never close")


func test_loop_closes_a_circle_around_foes() -> void:
	var levels: Array[float] = []
	for lv: int in [1, 4, 5]:
		var f: Fight = _fight("loop", lv)
		var h: FightHero = f.heroes[0]
		h.charges = 0
		h.cool = 100.0
		var inside: Foe = _dummy(f, 75.0, -50.0)
		var out: Foe = _dummy(f, 300.0, -50.0)
		var log: Array[Dictionary] = _box(f, [inside, out])
		var steps: Array[float] = [0.0, 1.0, 1.4, 1.4, 1.8, 2.0]
		var m: float = steps[lv]
		var want: float = _dealt(f, h.stats.get_stat("damage") * 3.6 * m * (1.0 + 0.05 * 1) * (1.0 + 0.1 * h.stats.get_stat("count")))
		eq(_amounts(log, "loop", inside), [want] as Array[float], "level %d: the foe inside is condemned once, for 3.6 x damage x 1.05" % lv)
		eq(_count(log, "hit", "loop", out), 0, "level %d: a foe outside is not" % lv)
		eq(_count(log, "fire", "loop"), 1, "level %d: one circle fired" % lv)
		ok(inside.statuses.secs("slow") > 0.0, "level %d: and slowed" % lv)
		eq(inside.statuses.has("stun"), lv >= 4, "level %d: stunned from level 4" % lv)
		var w: WeaponState = h.ws["loop"]
		ok(w.pts_x.size() < 7, "level %d: the path starts again" % lv)
		levels.append(h.cool)
	ok(absf(levels[1] - levels[2] - 1.0) < 0.000000001, "level 5: closing a circle takes 1 s off Wind Step (%f, %f)" % [levels[1], levels[2]])
	eq(levels[0], levels[1], "below level 5 it does not")


func test_loop_awakened_fire_second_strike_and_final_stroke() -> void:
	var f: Fight = _fight("loop", 1, true)
	var h: FightHero = f.heroes[0]
	var inside: Foe = _dummy(f, 75.0, -50.0)
	var log: Array[Dictionary] = _box(f, [inside])
	var fires: Array[Attack] = _zones(f, "loopfire")
	eq(fires.size(), 1, "awakened: the circle burns on")
	if fires.is_empty():
		return
	var z: Attack = fires[0]
	ok(z.keep and z.pts.size() >= 14 and absf(z.r * z.r * PI - 8500.0) < 2000.0, "a kept fire the circle's size (r %f)" % z.r)
	var first: float = _amounts(log, "loop", inside)[0]
	var raw: float = h.stats.get_stat("damage") * 3.6 * 1.0 * 1.05 * (1.0 + 0.1 * h.stats.get_stat("count"))
	log = _run(f, 200, [inside])
	var amounts: Array[float] = _amounts(log, "loop", inside)
	var tick: float = _dealt(f, h.stats.get_stat("damage") * 0.5)
	var second: float = _dealt(f, raw * 0.5)
	ok(amounts.count(tick) >= 5, "the fire strikes every 0.5 s (%s)" % str(amounts))
	eq(amounts.count(second), 1, "and 3 s after the circle the second strike (%f, first %f)" % [second, first])
	ok(inside.statuses.has("burn"), "the fire burns")
	# Final Stroke (three stars): a circle closed by Wind Step strikes half again as hard.
	for stars: int in [1, 3]:
		var g: Fight = _fight("loop", 1, false, stars)
		var gh: FightHero = g.heroes[0]
		var ge: Foe = _dummy(g, 75.0, -50.0)
		var glog: Array[Dictionary] = _leg(g, 1.0, 0.0, 120.0, [ge])
		glog.append_array(_leg(g, 0.0, -1.0, 100.0, [ge]))
		glog.append_array(_leg(g, -1.0, 0.0, 85.0, [ge]))
		glog.append_array(_leg(g, 0.0, 1.0, 60.0, [ge]))
		g.set_move(0, 0.0, 1.0)
		g.dash(0)
		glog.append_array(_run(g, 20, [ge]))
		ok(gh.loop_dashed, "%d stars: the circle closed during Wind Step" % stars)
		var gw: float = _dealt(g, gh.stats.get_stat("damage") * 3.6 * 1.0 * 1.05 * (1.0 + 0.1 * gh.stats.get_stat("count"))
			* (1.5 if stars >= 3 else 1.0))
		eq(_amounts(glog, "loop", ge), [gw] as Array[float], "%d stars: the dashed circle's strike" % stars)


func test_writ_accuses_convicts_and_acquits() -> void:
	var f: Fight = _fight("writ", 1)
	var h: FightHero = f.heroes[0]
	var near: Foe = _dummy(f, 300.0, 0.0)
	var big: Foe = _dummy(f, 250.0, 0.0)
	big.max_hp = 2000000000.0
	var far: Foe = _dummy(f, 600.0, 0.0)
	far.max_hp = 3000000000.0
	var all: Array[Foe] = [near, big, far]
	_run(f, 1, all)
	var w: WeaponState = h.ws["writ"]
	eq(w.cases.size(), 1, "one case at a time")
	ok(w.cases[0].foe == big, "the foe with the most health within 380 is accused")
	var need: float = minf(big.max_hp * 0.22, h.stats.get_stat("damage") * h.stats.get_stat("dmg_mul") * f.world.get_stat("hero_dmg") * 26.0)
	eq(w.cases[0].need, need, "it must lose 26 x damage (at most 22% of its health)")
	# Acquitted after 4 s.
	var log: Array[Dictionary] = []
	var took: int = 0
	while w.cases.size() > 0 and took < 300:
		log.append_array(_run(f, 1, all))
		took += 1
	ok(took >= 239 and took <= 241, "the case runs 4 s, then the foe is acquitted (%d steps)" % took)
	eq(_count(log, "hit", "writ"), 0, "with no strike")
	_run(f, 148, all)
	eq(w.cases.size(), 0, "the next charge waits 2.5 s")
	_run(f, 3, all)
	eq(w.cases.size(), 1, "then comes")
	# Convicted: the verdict (always critical) and a blast that slows.
	f.strike(big, w.cases[0].need + 1.0)
	log = _run(f, 1, all)
	var verdict: float = _dealt(f, h.stats.get_stat("damage") * 4.5 * 1.0 * 1.0 * (1.0 + 0.1 * h.stats.get_stat("count")), true)
	var blast: float = _dealt(f, h.stats.get_stat("damage") * 2.0)
	eq(_amounts(log, "writ", big), [verdict, blast] as Array[float], "the verdict, critical, then the blast")
	eq(_count(log, "crit", "writ", big), 1, "the verdict is critical")
	eq(_amounts(log, "writ", near), [blast] as Array[float], "the blast strikes a foe 50 away")
	ok(near.statuses.secs("slow") > 1.4, "and slows it 1.5 s")
	eq(_count(log, "hit", "writ", far), 0, "not one 350 away")
	eq(w.streak, 1, "a conviction in a row")
	ok(not near.statuses.has("burn"), "not awakened: no burn")
	# Level 4: each conviction in a row adds 10%, up to five; level 3 needs 20% less; level 5 waits 1.5 s.
	var g: Fight = _fight("writ", 5)
	var gh: FightHero = g.heroes[0]
	var ge: Foe = _dummy(g, 100.0, 0.0)
	_run(g, 1, [ge])
	var gw: WeaponState = gh.ws["writ"]
	eq(gw.cases[0].need, minf(ge.max_hp * 0.22, gh.stats.get_stat("damage") * gh.stats.get_stat("dmg_mul") * g.world.get_stat("hero_dmg") * 26.0) * 0.8,
		"level 3: 20% less to convict")
	gw.streak = 7
	g.strike(ge, gw.cases[0].need + 1.0)
	var glog: Array[Dictionary] = _run(g, 1, [ge])
	var gv: float = _dealt(g, gh.stats.get_stat("damage") * 4.5 * 1.5 * 1.5 * (1.0 + 0.1 * gh.stats.get_stat("count")), true)
	eq(_amounts(glog, "writ", ge)[0], gv, "level 4: +50% at most for the streak; level 5: +50% damage")
	ok(absf(gw.wait - (1.5 - g.dt)) < 0.000000001, "level 5: the next charge 1.5 s later (%f)" % gw.wait)
	# The master within range is accused first.
	var m: Fight = _fight("writ", 1)
	var mh: FightHero = m.heroes[0]
	var weak: Foe = _dummy(m, 200.0, 0.0)
	weak.max_hp = 10.0
	var strong: Foe = _dummy(m, 100.0, 0.0)
	m.master = weak
	_run(m, 1, [weak, strong])
	var mw: WeaponState = mh.ws["writ"]
	ok(mw.cases[0].foe == weak, "the master is accused before a stronger foe")


func test_writ_awakened_double_docket() -> void:
	var f: Fight = _fight("writ", 1, true)
	var h: FightHero = f.heroes[0]
	var a: Foe = _dummy(f, 250.0, 0.0)
	a.max_hp = 2000000000.0
	var b: Foe = _dummy(f, 300.0, 0.0)
	_run(f, 1, [a, b])
	var w: WeaponState = h.ws["writ"]
	eq(w.cases.size(), 2, "awakened: two foes charged at once")
	ok(w.cases[0].foe == a and w.cases[1].foe == b, "the strongest first")
	f.strike(a, w.cases[0].need + 1.0)
	_run(f, 1, [a, b])
	ok(b.statuses.has("burn"), "the verdict's blast leaves foes burning")
	eq(b.burn_src, "writ", "in cinnabar")
	ok(b.statuses.left("burn") > 2.9, "for 3 s")
	eq(b.statuses.power("burn"), h.stats.get_stat("damage") * 0.4 * 1.0 * 1.0, "at 0.4 x damage a second")


func test_inkstone_and_the_damage_hook() -> void:
	var f: Fight = _fight("")
	var h: FightHero = f.heroes[0]
	var a: Foe = _dummy(f, 100.0, 0.0)
	var b: Foe = _dummy(f, -100.0, 0.0)
	b.statuses.afflict("slow", 5.0)
	eq(Arms.hit(f, h, a, 100000.0, "test", 0), Arms.hit(f, h, b, 100000.0, "test", 0), "no Inkstone: slowed foes take the same")
	h.armory.passives["inkstone"] = 3
	eq(Arms.hit(f, h, a, 100000.0, "test", 0), _dealt(f, 100000.0), "Inkstone: an unslowed foe takes the same")
	eq(Arms.hit(f, h, b, 100000.0, "test", 0), _dealt(f, 100000.0 * 1.15), "a slowed foe 5% more a level")
	# Assassin's Mark and the Inkstone multiply.
	h.armory.passives["mark"] = 2
	b.hp = b.max_hp
	eq(Arms.hit(f, h, b, 100000.0, "test", 0), _dealt(f, 100000.0 * (1.0 + 0.08 * 2) * 1.15), "with the Mark on a foe near full health")


func test_ledger_indicts_with_ink() -> void:
	var f: Fight = _fight("ledger", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 700.0, 0.0)
	Arms.hit(f, h, e, 1.0, "loop", 0)
	ok(not e.statuses.has("indicted"), "other hits indict nobody")
	Arms.hit(f, h, e, 1.0, "brush", 0)
	ok(e.statuses.has("indicted"), "the brush's ink indicts")
	_run(f, 238, [e])
	ok(e.statuses.has("indicted"), "for 4 s")
	_run(f, 3, [e])
	ok(not e.statuses.has("indicted"), "then no longer")
	Arms.hit(f, h, e, 1.0, "ledger", 0)
	ok(e.statuses.has("indicted"), "the Ledger's own hits indict")
	var g: Fight = _fight("brush", 1)
	var ge: Foe = _dummy(g, 700.0, 0.0)
	Arms.hit(g, g.heroes[0], ge, 1.0, "brush", 0)
	ok(not ge.statuses.has("indicted"), "without the Ledger the brush indicts nobody")


func test_ledger_convicts_bursts_and_closes_the_book() -> void:
	var f: Fight = _fight("ledger", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	var b: Foe = _dummy(f, 100.0, 0.0)
	b.max_hp = 2000000000.0
	var a: Foe = _dummy(f, 100.0, 60.0)
	var far: Foe = _dummy(f, -600.0, 0.0)
	var all: Array[Foe] = [b, a, far]
	_run(f, 1, all)
	var w: WeaponState = h.ws["ledger"]
	eq(w.cases.size(), 1, "with nobody indicted, the strongest foe is accused alone")
	ok(w.cases[0].foe == b and w.cases[0].slot == 0, "in the first slot")
	var hd: float = ArmsUnion._hero_dmg(f, h)
	eq(w.cases[0].need, minf(b.max_hp * 0.15, hd * h.stats.get_stat("dmg_mul") * f.world.get_stat("hero_dmg") * 22.0), "it must lose 22 x hero damage")
	far.statuses.put("indicted", 4.0)
	w.tally = 4
	f.strike(b, w.cases[0].need + 1.0)
	var log: Array[Dictionary] = _run(f, 1, all)
	eq(_count(log, "crit", "ledger", b), 1, "the verdict, critical")
	eq(_amounts(log, "ledger", a), [_dealt(f, hd * 3.2), _dealt(f, hd * 5.0)] as Array[float],
		"a foe 60 away: the blast (which indicts it), then the fifth conviction closes the book on it")
	ok(a.statuses.has("stun"), "the book stuns")
	eq(_count(log, "hit", "ledger", far), 0, "an indicted foe 600 away is out of the book's reach")
	eq(w.tally, 5, "five convictions")
	ok(w.waits[0] > 0.98, "the slot waits 1 s (%f)" % w.waits[0])
	# A convicted foe that falls bursts into five heavy dots, 60 from where it fell.
	var g: Fight = _fight("ledger", 1, false, 1, true)
	var gh: FightHero = g.heroes[0]
	var k: Foe = _dummy(g, 100.0, 0.0, 5.0)
	_run(g, 1, [k])
	var gw: WeaponState = gh.ws["ledger"]
	ok(gw.cases.size() == 1 and gw.cases[0].foe == k, "the foe is accused")
	var heavy0: int = _zones(g, "inkheavy").size()
	var kx: float = k.x
	var ky: float = k.y
	gw.cases[0].now = true
	_run(g, 1)
	var heavy: Array[Attack] = _zones(g, "inkheavy")
	eq(heavy.size() - heavy0, 5, "the guilty burst: five heavy dots")
	var round_ok: bool = true
	for z: Attack in heavy:
		round_ok = round_ok and absf(sqrt((z.x - kx) * (z.x - kx) + (z.y - ky) * (z.y - ky)) - 60.0) < 0.000001
	ok(round_ok, "in a ring 60 from where it fell")


func test_wind_step_hook() -> void:
	for stars: int in [2, 3]:
		var f: Fight = _fight("inksea", 1, false, stars, true)
		var h: FightHero = f.heroes[0]
		_run(f, 1)
		var w: WeaponState = h.ws["inksea"]
		var n0: int = _zones(f, "inkheavy").size()
		f.dash(0)
		eq(_zones(f, "inkheavy").size() - n0, 9 if stars >= 3 else 0, "%d stars: Wind Step lays nine heavy dots" % stars)
		if stars >= 3:
			var last: Attack = _zones(f, "inkheavy")[n0 + 8]
			ok(absf(last.x - (h.x + 140.0)) < 0.000001 and absf(last.y - h.y) < 0.000001, "along 140 units the way he faces")
			ok(absf(w.heavy - 0.2) < 0.000001, "and the trail pauses for the heavy stroke")
	# The Ledger: a charged foe the stroke passes over is convicted at once.
	var g: Fight = _fight("ledger", 1, false, 3, true)
	var gh: FightHero = g.heroes[0]
	_run(g, 1)
	var gw: WeaponState = gh.ws["ledger"]
	var on: Foe = _dummy(g, 120.0, 20.0)
	var off: Foe = _dummy(g, 70.0, 150.0)
	var ko: WeaponState.Case = ArmsHero3._case_open(gw, on, 3.5, 1000000000000.0)
	var kf: WeaponState.Case = ArmsHero3._case_open(gw, off, 3.5, 1000000000000.0)
	g.dash(0)
	ok(ko.now and not kf.now, "the foe on the stroke's path is convicted, the one off it is not")
	var log: Array[Dictionary] = _run(g, 1)
	eq(_count(log, "crit", "ledger", on), 1, "and its verdict falls")
	ok(gw.cases.has(kf), "the other case stays open")


func test_inksea_floods() -> void:
	var f: Fight = _fight("inksea", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 60.0, 0.0)
	_run(f, 1, [e])
	var w: WeaponState = h.ws["inksea"]
	eq(w.seas.size(), 1, "forging floods a first sea at once")
	var z: Attack = w.seas[0]
	ok(z.keep and z.look == "inksea" and z.r == 110.0 * h.stats.get_stat("area") and z.max_life == 4.0 and z.pts.size() == 48,
		"110 wide, 4 s, kept, round")
	var log: Array[Dictionary] = _run(f, 60, [e])
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var amounts: Array[float] = _amounts(log, "inksea", e)
	ok(amounts.has(_dealt(f, hd * 1.4)), "the sea strikes every 0.5 s (%s)" % str(amounts))
	ok(amounts.has(_dealt(f, hd * 1.6)), "and its ink drops fly at the nearest foe")
	ok(e.statuses.has("burn") and e.statuses.has("slow"), "it burns and slows")
	# Three seas: the oldest drains.
	var first: Attack = w.seas[0]
	ArmsHero3._flood(f, h, w, h.x, h.y, 50.0, PackedFloat64Array())
	ArmsHero3._flood(f, h, w, h.x, h.y, 50.0, PackedFloat64Array())
	eq(w.seas.size(), 2, "at most two seas")
	ok(first.life == 0.0 and not w.seas.has(first), "the oldest drained")
	# A circle closed by Wind Step with three stars floods for 8 s.
	h.loop_dashed = true
	ArmsHero3._flood(f, h, w, h.x, h.y, 50.0, PackedFloat64Array())
	eq(w.seas[1].max_life, 4.0, "one star: 4 s")
	h.stars = 3
	ArmsHero3._flood(f, h, w, h.x, h.y, 50.0, PackedFloat64Array())
	eq(w.seas[1].max_life, 8.0, "three stars: 8 s")
	# A closed circle condemns and stuns the foes inside, and floods.
	var g: Fight = _fight("inksea", 1, false, 1, true)
	var gh: FightHero = g.heroes[0]
	var ge: Foe = _dummy(g, 75.0, -50.0)
	var glog: Array[Dictionary] = _box(g, [ge])
	var gw: WeaponState = gh.ws["inksea"]
	var circle: float = _dealt(g, ArmsUnion._hero_dmg(g, gh) * 7.0 * 1.05)
	ok(_amounts(glog, "inksea", ge).has(circle), "the circle strikes 7 x hero damage x 1.05")
	ok(gw.seas.size() == 2 and gw.seas[1].pts.size() >= 14, "and floods a sea the circle's shape")


func test_hero_weapons3_repeatable_and_fast() -> void:
	var a: Fight = Fight.new(53, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 5, 5)
	var b: Fight = Fight.new(53, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 5, 5)
	for f: Fight in [a, b]:
		var h: FightHero = f.heroes[0]
		h.armory.weapons.clear()
		h.armory.weapons["loop"] = 5
		h.armory.awake["loop"] = true
		h.armory.weapons["writ"] = 5
		h.armory.awake["writ"] = true
		h.armory.passives["inkstone"] = 5
		h.armory.fused["inksea"] = true
		h.armory.fused["ledger"] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	for k: int in 120 * 60:
		# Circles of three seconds, a Wind Step in each.
		var ang: float = TAU * float(k % 180) / 180.0
		for f: Fight in [a, b]:
			f.set_move(0, cos(ang), sin(ang))
			if k % 180 == 90:
				f.dash(0)
		a.step()
		b.step()
		most = maxi(most, a.foes.size())
	var us: int = Time.get_ticks_usec() - t0
	eq(a.damage_total, b.damage_total, "same seed, same damage with the circle, writ, inkstone, sea and ledger")
	eq(a.kills, b.kills, "and the same kills")
	for id: String in ["loop", "writ", "inksea", "ledger"]:
		var d: float = a.damage_by.get(id, 0.0)
		ok(d > 0.0, "%s deals damage in a real fight" % id)
	print("INFO hero weapons 3: 120 s with the circle, writ, inkstone, sea and ledger on one hero, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes, %d kills)"
		% [us / 1e6, us / 2000.0 / a.steps, most, a.kills])
