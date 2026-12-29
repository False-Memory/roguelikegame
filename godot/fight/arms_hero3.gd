class_name ArmsHero3
extends RefCounted
## The fourth group of hero-only weapons (the JavaScript game's src/weapons/artsx3.js): Lu Mo's Cinnabar Circle and
## Writ of Judgment, his passive Never-Dry Inkstone, and his unions Encircling Sea of Ink (brush + loop) and Ledger
## of Life and Death (brush + writ), with the damage hook (Inkstone, inside Arms.hit), the hit hook (the Ledger's
## indictment, inside Fight.deal) and the Wind Step hook (Final Stroke carried into both unions). Static, with the
## Fight passed in; Arms runs them (kits after ArmsHero2's, unions after ArmsHero2's, the circle's second strike from
## its delayed strikes, a sea's ink from its zones). Numbers in data/fight/weapons.json, groups cinnabar, loop, writ,
## inkstone, ink_trail, inksea and ledger.
##
## Shifts from the JavaScript game, on purpose: whether the last closed circle was drawn by Wind Step (the JavaScript
## game's global ax3Dashed, which the first sea at forging still reads) is kept on each hero (FightHero.loop_dashed);
## the path's points and the cases live in the weapon's state, without the spare-object pools (they only saved
## allocations); an indictment is the status "indicted" counted down by the foe's clock instead of a time stamp (so
## its end can fall one step apart from the JavaScript game's by rounding); the foes in a blast or under the closing
## book are gathered first and then struck (as Arms does everywhere); the circle's corners are kept on the zones
## (Attack.pts) for the view only, and a round sea's corners use the project's own cos and sin; pictures (seals,
## verdicts, acquittals, the closing book) are left to the view.


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"loop":
			_loop(f, h, w, lv, awake)
		"writ":
			_writ(f, h, w, lv, awake)
		_:
			return false
	return true


static func union(f: Fight, h: FightHero, id: String, w: WeaponState) -> bool:
	match id:
		"inksea":
			_inksea(f, h, w)
		"ledger":
			_ledger(f, h, w)
		_:
			return false
	return true


## Never-Dry Inkstone (the JavaScript game's ax3Mul, an artX.mul hook): more damage to slowed foes. Arms.hit
## multiplies it into Assassin's Mark.
static func mul(f: Fight, h: FightHero, e: Foe) -> float:
	var lv: int = h.armory.passives.get("inkstone", 0)
	if lv > 0 and e.statuses.has("slow"):
		return 1.0 + _n(f, "inkstone", "slowed") * lv
	return 1.0


## A hero's hit landed (the JavaScript game's ax3Struck, an artX.struck hook, run by Fight.deal before its "hit"
## event): with the Ledger, every hit of the brush's ink or the Ledger indicts the foe.
static func struck(f: Fight, h: FightHero, e: Foe, source: String) -> void:
	if (source != "brush" and source != "ledger") or not h.armory.fused.has("ledger"):
		return
	e.statuses.put("indicted", _n(f, "ledger", "ind"))


## Final Stroke (three stars) carried into both unions (ax3Dash): Wind Step lays nine heavy dots along its path, and
## with the Ledger a charged foe the heavy stroke passes over is convicted at once.
static func on_dash(f: Fight, h: FightHero) -> void:
	var id: String = ""
	if h.armory.fused.has("inksea"):
		id = "inksea"
	elif h.armory.fused.has("ledger"):
		id = "ledger"
	if id == "" or h.index != 5 or not (h.stars >= 3):
		return
	var w: WeaponState = h.ws.get(id)
	if w != null:
		w.heavy = _n(f, "brush", "stroke_heavy")
	var dx: float = h.dx
	var dy: float = h.dy
	var bw: WeaponState = _brush_state(h, false)
	var lv: int = int(_n(f, "ink_trail", "ink_lv"))
	var n: int = int(_n(f, "brush", "stroke_n"))
	var length: float = _n(f, "brush", "stroke_len")
	for i: int in range(1, n + 1):
		Arms._ink_dot(f, h, bw, h.x + dx * length * i / n, h.y + dy * length * i / n, lv, true, true)
	if id != "ledger" or w == null:
		return
	var reach: float = _n(f, "brush", "dot_r") * _area(h) * _n(f, "brush", "dot_r3") \
		* (_n(f, "brush", "ink_wide") if Arms._flag(h, "inkWide") else 1.0) \
		* (1.0 + _n(f, "brush", "dot_per_count") * h.stats.get_stat("count")) * _n(f, "brush", "heavy_r")
	for k: WeaponState.Case in w.cases:
		var e: Foe = k.foe
		if not (e.hp > 0.0):
			continue
		var ex: float = e.x - h.x
		var ey: float = e.y - h.y
		var u: float = maxf(0.0, minf(length, ex * dx + ey * dy))
		var qx: float = ex - dx * u
		var qy: float = ey - dy * u
		if qx * qx + qy * qy < (reach + e.r) * (reach + e.r):
			k.now = true


static func run_later(f: Fight, h: FightHero, kind: int, rec: Dictionary) -> void:
	match kind:
		Arms.Later.LOOP_AGAIN:
			# The awakened circle strikes everything still inside a second time.
			var x: float = rec["x"]
			var y: float = rec["y"]
			var big: float = rec["r"]
			var dmg: float = rec["dmg"]
			Arms.blast(f, h, x, y, big, dmg, "loop")
			f.vfx("loopseal_fire", h, x, y, big, 0.0, 0.0, 0.0, 0.0, null, {"pts": rec.get("pts")})
			var w: WeaponState = h.ws.get("loop")
			if w != null:
				w.fire = true


# ---------- helpers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _count(h: FightHero) -> int:
	return int(h.stats.get_stat("count"))


# The Judge's Brush's own state, whose dot counter the unions' ink shares (made when missing; keep false: a
# throwaway, as the JavaScript game's {n:0} when Wind Step comes before the union's first step).
static func _brush_state(h: FightHero, keep: bool) -> WeaponState:
	var bw: WeaponState = h.ws.get("brush")
	if bw == null:
		bw = WeaponState.new()
		if keep:
			h.ws["brush"] = bw
	return bw


# ---------- the cinnabar path (loop and inksea) ----------

## A closed circle: its corners (x, y pairs), area, centre, and whether its last point was laid by Wind Step.
class Circle:
	var poly: PackedFloat64Array = PackedFloat64Array()
	var area: float = 0.0
	var cx: float = 0.0
	var cy: float = 0.0


# Samples the hero's path every gap units (ax3PathStep). Returns the circle when the newest segment closed one, else
# null. life: seconds a point lasts; most: points kept.
static func _path_step(f: Fight, h: FightHero, w: WeaponState, life: float, most: int) -> Circle:
	if not w.has_pos:
		w.has_pos = true
		w.d = 0.0
		w.hold = 0.0
		w.px = h.x
		w.py = h.y
	var mx: float = h.x - w.px
	var my: float = h.y - w.py
	var moved: float = sqrt(mx * mx + my * my)
	w.px = h.x
	w.py = h.y
	var t: float = f.time()
	while w.pts_t.size() > 0 and t - w.pts_t[0] > life:
		_drop_first(w, 1)
	if moved > _n(f, "cinnabar", "jump"):
		_path_clear(w)
		return null
	if w.hold > 0.0:
		w.hold -= f.dt
		return null
	if moved < _n(f, "cinnabar", "min_move"):
		return null
	w.d += moved
	var gap: float = _n(f, "cinnabar", "gap")
	var late: float = _n(f, "cinnabar", "dash_late")
	while w.d >= gap:
		w.d -= gap
		var k: float = w.d / moved
		w.pts_x.append(h.x - mx * k)
		w.pts_y.append(h.y - my * k)
		w.pts_t.append(t)
		w.pts_dash.append(1 if h.dash > -late else 0)
		if w.pts_t.size() > most:
			_drop_first(w, 1)
		var c: Circle = _close(f, h, w)
		if c != null:
			_path_clear(w)
			w.hold = _n(f, "cinnabar", "hold")
			return c
	return null


static func _drop_first(w: WeaponState, n: int) -> void:
	for i: int in n:
		w.pts_x.remove_at(0)
		w.pts_y.remove_at(0)
		w.pts_t.remove_at(0)
		w.pts_dash.remove_at(0)


static func _path_clear(w: WeaponState) -> void:
	w.pts_x.clear()
	w.pts_y.clear()
	w.pts_t.clear()
	w.pts_dash.clear()
	w.d = 0.0


# Does the newest segment cross an older one (all but the last three)? Takes the oldest crossing (the largest loop).
# A loop under least_area is skipped and the path before it dropped, so small loops never pile up laps (ax3Close).
static func _close(f: Fight, h: FightHero, w: WeaponState) -> Circle:
	var n: int = w.pts_x.size()
	if n < int(_n(f, "cinnabar", "least_pts")):
		return null
	var px: PackedFloat64Array = w.pts_x
	var py: PackedFloat64Array = w.pts_y
	var ax: float = px[n - 2]
	var ay: float = py[n - 2]
	var rx: float = px[n - 1] - ax
	var ry: float = py[n - 1] - ay
	var flat: float = _n(f, "cinnabar", "parallel")
	var last: int = n - int(_n(f, "cinnabar", "recent"))
	for i: int in range(0, last + 1):
		var qx: float = px[i]
		var qy: float = py[i]
		var sx: float = px[i + 1] - qx
		var sy: float = py[i + 1] - qy
		var den: float = rx * sy - ry * sx
		if absf(den) < flat:
			continue
		var ex: float = qx - ax
		var ey: float = qy - ay
		var t: float = (ex * sy - ey * sx) / den
		var u: float = (ex * ry - ey * rx) / den
		if t < 0.0 or t > 1.0 or u < 0.0 or u > 1.0:
			continue
		var c: Circle = Circle.new()
		var most: int = int(_n(f, "cinnabar", "poly_most"))
		c.poly.append(ax + rx * t)
		c.poly.append(ay + ry * t)
		var j: int = i + 1
		while j <= n - 2 and c.poly.size() < 2 * most:
			c.poly.append(px[j])
			c.poly.append(py[j])
			j += 1
		h.loop_dashed = w.pts_dash[n - 1] == 1
		_shape(c)
		if c.area >= _n(f, "cinnabar", "least_area"):
			return c
		_drop_first(w, i + 1)
		return null
	return null


# Area and centre of the polygon (the box centre if the shape twists over itself) (ax3Shape).
static func _shape(c: Circle) -> void:
	var p: PackedFloat64Array = c.poly
	var m: int = (p.size() >> 1)
	var a: float = 0.0
	var cx: float = 0.0
	var cy: float = 0.0
	var x0: float = INF
	var x1: float = -INF
	var y0: float = INF
	var y1: float = -INF
	var j: int = m - 1
	for i: int in m:
		var cr: float = p[2 * j] * p[2 * i + 1] - p[2 * i] * p[2 * j + 1]
		a += cr
		cx += (p[2 * j] + p[2 * i]) * cr
		cy += (p[2 * j + 1] + p[2 * i + 1]) * cr
		x0 = minf(x0, p[2 * i])
		x1 = maxf(x1, p[2 * i])
		y0 = minf(y0, p[2 * i + 1])
		y1 = maxf(y1, p[2 * i + 1])
		j = i
	a /= 2.0
	c.area = absf(a)
	if c.area > 1.0:
		c.cx = cx / (6.0 * a)
		c.cy = cy / (6.0 * a)
	if not (c.area > 1.0) or c.cx < x0 or c.cx > x1 or c.cy < y0 or c.cy > y1:
		c.cx = (x0 + x1) / 2.0
		c.cy = (y0 + y1) / 2.0


static func _inside(p: PackedFloat64Array, x: float, y: float) -> bool:
	var inside: bool = false
	var m: int = (p.size() >> 1)
	var j: int = m - 1
	for i: int in m:
		var yi: float = p[2 * i + 1]
		var yj: float = p[2 * j + 1]
		if (yi > y) != (yj > y) and x < (p[2 * j] - p[2 * i]) * (y - yi) / (yj - yi) + p[2 * i]:
			inside = not inside
		j = i
	return inside


static func _near_edge(p: PackedFloat64Array, x: float, y: float, tol: float) -> bool:
	var t2: float = tol * tol
	var m: int = (p.size() >> 1)
	var j: int = m - 1
	for i: int in m:
		var ax: float = p[2 * j]
		var ay: float = p[2 * j + 1]
		var dx: float = p[2 * i] - ax
		var dy: float = p[2 * i + 1] - ay
		var l2: float = dx * dx + dy * dy
		var u: float = maxf(0.0, minf(1.0, ((x - ax) * dx + (y - ay) * dy) / l2)) if l2 > 0.0 else 0.0
		var ex: float = ax + dx * u - x
		var ey: float = ay + dy * u - y
		if ex * ex + ey * ey < t2:
			return true
		j = i
	return false


## The living foes inside the circle or within tol of its edge, in the fight's order (ax3Enclosed).
static func enclosed(f: Fight, c: Circle, tol: float) -> Array[Foe]:
	var p: PackedFloat64Array = c.poly
	var x0: float = INF
	var x1: float = -INF
	var y0: float = INF
	var y1: float = -INF
	for i: int in (p.size() >> 1):
		x0 = minf(x0, p[2 * i])
		x1 = maxf(x1, p[2 * i])
		y0 = minf(y0, p[2 * i + 1])
		y1 = maxf(y1, p[2 * i + 1])
	x0 -= tol
	x1 += tol
	y0 -= tol
	y1 += tol
	var out: Array[Foe] = []
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead or e.x < x0 or e.x > x1 or e.y < y0 or e.y > y1:
			continue
		if _inside(p, e.x, e.y) or _near_edge(p, e.x, e.y, tol):
			out.append(e)
	return out


static func _tol(f: Fight, h: FightHero) -> float:
	return _n(f, "cinnabar", "tol_wide") if Arms._flag(h, "inkWide") else _n(f, "cinnabar", "tol")


# ---------- Cinnabar Circle ----------

# A cinnabar line follows his steps; close it into a circle and every foe inside is struck and slowed.
static func _loop(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var c: Circle = _path_step(f, h, w, _n(f, "loop", "life3") if lv >= 3 else _n(f, "loop", "life"), int(_n(f, "loop", "most")))
	if c == null:
		return
	var d: float = Arms.base(f, h, "loop")
	var m: float = Arms._step_mul(f, lv, "loop")
	var caught: Array[Foe] = enclosed(f, c, _tol(f, h))
	var fs: float = _n(f, "loop", "final") if h.loop_dashed and h.index == 5 and h.stars >= 3 else 1.0
	var dmg: float = d * _n(f, "loop", "mul") * m * (1.0 + _n(f, "loop", "per_n") * mini(int(_n(f, "loop", "most_n")), caught.size())) \
		* (1.0 + _n(f, "loop", "per_count") * h.stats.get_stat("count")) * fs
	for e: Foe in caught:
		if not (e.hp > 0.0):
			continue
		Arms.hit(f, h, e, dmg, "loop")
		if e.hp > 0.0:
			e.statuses.afflict("slow", _n(f, "loop", "slow"))
			if lv >= 4:
				e.statuses.afflict("stun", _n(f, "loop", "stun"))
	if lv >= 5:
		h.cool -= _n(f, "loop", "cool")
	w.fire = true
	var x: float = c.cx
	var y: float = c.cy
	var r: float = sqrt(c.area / PI)
	f.vfx("loopseal", h, x, y, r, 0.0, 0.0, 0.0, 0.0, null, {"pts": c.poly})
	if awake:
		# Sentence Without Appeal: the circle burns on as cinnabar fire, then strikes again.
		var z: Attack = Arms.zone(f, h, x, y, r, _n(f, "loop", "fire_life"), _n(f, "loop", "fire_every"),
			d * _n(f, "loop", "fire_mul") * m, "loop", "loopfire")
		z.burn = d * _n(f, "loop", "fire_burn")
		z.pts = c.poly
		z.keep = true
		Arms.later(f, _n(f, "loop", "again_after"), {"kind": Arms.Later.LOOP_AGAIN, "hero": h.seat, "x": x, "y": y, "r": r,
			"dmg": dmg * _n(f, "loop", "again"), "pts": c.poly})


# ---------- Writ of Judgment and the Ledger's cases ----------

static func _case_open(w: WeaponState, foe: Foe, secs: float, need: float) -> WeaponState.Case:
	var k: WeaponState.Case = WeaponState.Case.new()
	k.foe = foe
	k.t = secs
	k.big_t = secs
	k.need = need
	k.hp0 = foe.hp
	k.now = false
	w.cases.append(k)
	return k


# The last case takes the dropped one's place (the JavaScript game's order).
static func _case_drop(w: WeaponState, i: int) -> void:
	w.cases[i] = w.cases[w.cases.size() - 1]
	w.cases.pop_back()


static func _charged(w: WeaponState, e: Foe) -> bool:
	for k: WeaponState.Case in w.cases:
		if k.foe == e:
			return true
	return false


# The accused: the master if within range, else the foe with the most health at most (ties: the nearest) (ax3Accuse).
# indicted: only foes carrying the Ledger's ink.
static func _accuse(f: Fight, h: FightHero, w: WeaponState, reach: float, indicted: bool) -> Foe:
	var r2: float = reach * reach
	var boss: Foe = f.master
	if boss != null and boss.hp > 0.0 and not _charged(w, boss) and (not indicted or boss.statuses.has("indicted")):
		var bx: float = boss.x - h.x
		var by: float = boss.y - h.y
		if bx * bx + by * by < r2:
			return boss
	var best: Foe = null
	var bm: float = 0.0
	var bd: float = 0.0
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead:
			continue
		if indicted and not e.statuses.has("indicted"):
			continue
		var dx: float = e.x - h.x
		var dy: float = e.y - h.y
		var d: float = dx * dx + dy * dy
		if d >= r2 or (best != null and (e.max_hp < bm or e.max_hp == bm and d >= bd)):
			continue
		if _charged(w, e):
			continue
		best = e
		bm = e.max_hp
		bd = d
	return best


static func _big(f: Fight, e: Foe) -> bool:
	return e.boss or e == f.master


# Charges the strongest foe near: deal it enough damage in time and the verdict strikes it and all around it.
static func _writ(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var d: float = Arms.base(f, h, "writ")
	var m: float = Arms._step_mul(f, lv, "writ")
	var i: int = w.cases.size() - 1
	while i >= 0:
		var k: WeaponState.Case = w.cases[i]
		var e: Foe = k.foe
		k.t -= f.dt
		var dead: bool = not (e.hp > 0.0) or e.dead
		if dead or k.hp0 - e.hp >= k.need:
			var x: float = e.x
			var y: float = e.y
			var s: float = 1.0 + _n(f, "writ", "streak") * mini(int(_n(f, "writ", "streak_most")), w.streak) if lv >= 4 else 1.0
			if not dead:
				Arms.hit(f, h, e, d * _n(f, "writ", "verdict") * m * s * (1.0 + _n(f, "writ", "per_count") * h.stats.get_stat("count")),
					"writ", 1)
			var ign: float = d * _n(f, "writ", "ign") * m * s if awake else 0.0
			Arms.ground(f, x, y, _n(f, "writ", "blast_r") * _area(h), d * _n(f, "writ", "blast") * m * s)
			for o: Foe in Arms.within(f, x, y, _n(f, "writ", "blast_r") * _area(h)):
				Arms.hit(f, h, o, d * _n(f, "writ", "blast") * m * s, "writ")
				if o.hp > 0.0:
					o.statuses.afflict("slow", _n(f, "writ", "slow"))
					if ign > 0.0:
						Afflict.ignite(f, h, o, ign, _n(f, "writ", "burn_secs"), "writ")
			f.vfx("verdict", h, x, y, _n(f, "writ", "blast_r") * _area(h))
			w.streak += 1
			w.fire = true
			_case_drop(w, i)
			w.wait = _n(f, "writ", "wait5") if lv >= 5 else _n(f, "writ", "wait")
		elif k.t <= 0.0:
			# Acquitted.
			f.vfx("acquit", h, e.x, e.y, e.r, 0.0, 0.0, 0.0, 0.0, e)
			w.streak = 0
			_case_drop(w, i)
			w.wait = _n(f, "writ", "wait5") if lv >= 5 else _n(f, "writ", "wait")
		i -= 1
	w.wait -= f.dt
	if w.wait > 0.0:
		return
	w.wait = 0.0
	var slots: int = 2 if awake else 1
	while w.cases.size() < slots:
		var e: Foe = _accuse(f, h, w, _n(f, "writ", "range"), false)
		if e == null:
			break
		var need: float = minf(e.max_hp * _n(f, "writ", "need_hp"), d * h.stats.get_stat("dmg_mul") * f.world.get_stat("hero_dmg")
			* (_n(f, "writ", "need_big") if _big(f, e) else _n(f, "writ", "need_d")))
		if lv >= 3:
			need *= _n(f, "writ", "need3")
		_case_open(w, e, _n(f, "writ", "secs"), need)


# ---------- the awakened brush inside the unions ----------

# The awakened brush's trail of dots and its flick (ax3Trail); the dots count on the brush's own state.
static func _trail(f: Fight, h: FightHero, w: WeaponState) -> void:
	var bw: WeaponState = _brush_state(h, true)
	if not w.trail_on:
		w.trail_on = true
		w.tx = h.x
		w.ty = h.y
		w.td = 0.0
		w.still = 0.0
		w.heavy = 0.0
	var mx: float = h.x - w.tx
	var my: float = h.y - w.ty
	var moved: float = sqrt(mx * mx + my * my)
	w.tx = h.x
	w.ty = h.y
	w.heavy -= f.dt
	var walk: float = _n(f, "ink_trail", "moved")
	if moved > _n(f, "ink_trail", "jump"):
		w.td = 0.0
	elif moved > walk and w.heavy <= 0.0:
		w.td += moved
		var gap: float = _n(f, "ink_trail", "gap")
		var lv: int = int(_n(f, "ink_trail", "ink_lv"))
		while w.td >= gap:
			w.td -= gap
			var k: float = w.td / moved
			Arms._ink_dot(f, h, bw, h.x - mx * k, h.y - my * k, lv, true, false)
	w.still = 0.0 if moved > walk else w.still + f.dt
	if not Arms._due(f, w):
		return
	var target: Foe = Arms.nearest(f, h.x, h.y, _n(f, "ink_trail", "range"))
	if target == null:
		return
	w.t = (_n(f, "ink_trail", "cd_still") if w.still >= _n(f, "ink_trail", "still_secs") else _n(f, "ink_trail", "cd")) \
		/ h.haste()
	Arms._ink_flick(f, h, h.x, h.y, target, int(_n(f, "ink_trail", "count")) + _count(h),
		ArmsUnion._hero_dmg(f, h) * _n(f, "ink_trail", "flick_mul"), true)


# ---------- Encircling Sea of Ink (brush + loop) ----------

# Ink that burns wherever he walks; every circle he closes floods with a sea of ink.
static func _inksea(f: Fight, h: FightHero, w: WeaponState) -> void:
	_trail(f, h, w)
	# Forging floods a first sea around him at once, so the union works before the first circle closes.
	if not w.flooded:
		w.flooded = true
		w.seas.clear()
		_flood(f, h, w, h.x, h.y, _n(f, "inksea", "first_r") * _area(h), PackedFloat64Array())
	var c: Circle = _path_step(f, h, w, _n(f, "inksea", "life"), int(_n(f, "inksea", "most")))
	if c == null:
		return
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var caught: Array[Foe] = enclosed(f, c, _tol(f, h))
	var dmg: float = hd * _n(f, "inksea", "mul") * (1.0 + _n(f, "inksea", "per_n") * mini(int(_n(f, "inksea", "most_n")), caught.size()))
	for e: Foe in caught:
		if not (e.hp > 0.0):
			continue
		Arms.hit(f, h, e, dmg, "inksea")
		if e.hp > 0.0:
			e.statuses.afflict("slow", _n(f, "inksea", "slow"))
			e.statuses.afflict("stun", _n(f, "inksea", "stun"))
	w.fire = true
	f.vfx("loopseal_ink", h, c.cx, c.cy, sqrt(c.area / PI), 0.0, 0.0, 0.0, 0.0, null, {"pts": c.poly})
	_flood(f, h, w, c.cx, c.cy, sqrt(c.area / PI), c.poly)


# A sea of ink floods (x, y); at most two at once, the oldest drains when a third floods (ax3SeaFlood).
static func _flood(f: Fight, h: FightHero, w: WeaponState, x: float, y: float, r: float, poly: PackedFloat64Array) -> void:
	var pts: PackedFloat64Array = poly
	if pts.is_empty():
		var corners: int = int(_n(f, "inksea", "ring_pts"))
		for i: int in corners:
			var a: float = i * TAU / corners
			pts.append(x + DetMathV8.cos_v8(a) * r)
			pts.append(y + DetMathV8.sin_v8(a) * r)
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var i: int = w.seas.size() - 1
	while i >= 0:
		if not (w.seas[i].life > 0.0):
			w.seas.remove_at(i)
		i -= 1
	if w.seas.size() >= int(_n(f, "inksea", "seas")):
		w.seas[0].life = 0.0
		w.seas.remove_at(0)
	var final: bool = h.loop_dashed and h.index == 5 and h.stars >= 3
	var z: Attack = Arms.zone(f, h, x, y, r, _n(f, "inksea", "sea_final") if final else _n(f, "inksea", "sea_life"),
		_n(f, "inksea", "sea_every"), hd * _n(f, "inksea", "sea_mul"), "inksea", "inksea")
	z.burn = hd * _n(f, "inksea", "sea_burn")
	z.slow = _n(f, "inksea", "sea_slow")
	z.drop = hd * _n(f, "inksea", "drop")
	z.on_tick = Arms.OnTick.INK_SEA
	z.pts = pts
	z.keep = true
	w.seas.append(z)


## A sea's tick (ax3SeaTick, after its hits): two ink drops at the nearest foe.
static func sea_tick(f: Fight, h: FightHero, z: Attack) -> void:
	var target: Foe = Arms.nearest(f, z.x, z.y, z.r + _n(f, "inksea", "drop_reach"))
	if target == null:
		return
	var shots: Array[Attack] = Arms.volley(f, h, z.x, z.y, Arms.angle_to(z.x, z.y, target.x, target.y), int(_n(f, "inksea", "drop_n")),
		_n(f, "inksea", "drop_gap"), _n(f, "inksea", "drop_v"), _n(f, "inksea", "drop_life"), _n(f, "inksea", "drop_r"), z.drop,
		"inksea", int(_n(f, "inksea", "drop_pierce")), "inkdot")
	for s: Attack in shots:
		s.on_hit = Arms.OnHit.INK
		s.burn = Arms.base(f, h, "brush") * _n(f, "brush", "burn_mul")


# ---------- Ledger of Life and Death (brush + writ) ----------

# Ink indicts every foe it touches; three cases at once on the indicted; the guilty burst, and every fifth
# conviction closes the book on all of them.
static func _ledger(f: Fight, h: FightHero, w: WeaponState) -> void:
	_trail(f, h, w)
	var slots: int = int(_n(f, "ledger", "slots"))
	if w.waits.size() != slots:
		w.waits.resize(slots)
		w.waits.fill(0.0)
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var i: int = w.cases.size() - 1
	while i >= 0:
		var k: WeaponState.Case = w.cases[i]
		var e: Foe = k.foe
		k.t -= f.dt
		var dead: bool = not (e.hp > 0.0) or e.dead
		if dead or k.now or k.hp0 - e.hp >= k.need:
			var x: float = e.x
			var y: float = e.y
			if not dead:
				Arms.hit(f, h, e, hd * _n(f, "ledger", "verdict"), "ledger", 1)
			Arms.blast(f, h, x, y, _n(f, "ledger", "blast_r") * _area(h), hd * _n(f, "ledger", "blast"), "ledger")
			f.vfx("verdict_ledger", h, x, y, _n(f, "ledger", "blast_r") * _area(h))
			# The guilty burst: a ring of heavy dots where a convicted foe fell (a foe that survives gets none).
			if not (e.hp > 0.0):
				var ring: int = int(_n(f, "ledger", "ring_n"))
				var rr: float = _n(f, "ledger", "ring_r")
				var bw: WeaponState = _brush_state(h, true)
				var lv: int = int(_n(f, "ink_trail", "ink_lv"))
				for j: int in ring:
					var a: float = j * TAU / ring + f.time()
					Arms._ink_dot(f, h, bw, x + DetMathV8.cos_v8(a) * rr, y + DetMathV8.sin_v8(a) * rr, lv, true, true)
			w.fire = true
			w.waits[k.slot] = _n(f, "ledger", "slot_wait")
			_case_drop(w, i)
			w.tally += 1
			if w.tally % int(_n(f, "ledger", "book_every")) == 0:
				f.vfx("bookclose", h, h.x, h.y, _n(f, "ledger", "book_r"))
				for o: Foe in Arms.within(f, h.x, h.y, _n(f, "ledger", "book_r")):
					_book_close(f, h, o, hd)
		elif k.t <= 0.0:
			f.vfx("acquit", h, e.x, e.y, e.r, 0.0, 0.0, 0.0, 0.0, e)
			w.waits[k.slot] = _n(f, "ledger", "slot_wait")
			_case_drop(w, i)
		i -= 1
	var reach: float = _n(f, "ledger", "range")
	for s: int in slots:
		w.waits[s] -= f.dt
		if w.waits[s] > 0.0:
			continue
		w.waits[s] = 0.0
		var used: bool = false
		for k: WeaponState.Case in w.cases:
			if k.slot == s:
				used = true
		if used:
			continue
		# With no case open and nobody indicted in range, the strongest foe is accused.
		var e: Foe = _accuse(f, h, w, reach, true)
		if e == null and w.cases.is_empty():
			e = _accuse(f, h, w, reach, false)
		if e == null:
			break
		var need: float = minf(e.max_hp * _n(f, "ledger", "need_hp"), hd * h.stats.get_stat("dmg_mul") * f.world.get_stat("hero_dmg")
			* (_n(f, "ledger", "need_big") if _big(f, e) else _n(f, "ledger", "need_d")))
		var nk: WeaponState.Case = _case_open(w, e, _n(f, "ledger", "secs"), need)
		nk.slot = s


# The book closes (ax3BookClose): every indicted foe near is struck and stunned.
static func _book_close(f: Fight, h: FightHero, e: Foe, hd: float) -> void:
	if not e.statuses.has("indicted"):
		return
	Arms.hit(f, h, e, hd * _n(f, "ledger", "book"), "ledger")
	if e.hp > 0.0:
		e.statuses.afflict("stun", _n(f, "ledger", "book_stun"))
