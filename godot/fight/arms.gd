class_name Arms
extends RefCounted
## The heroes' weapons firing (the JavaScript game's artKits and their helpers in src/weapons/arts.js): each held
## weapon's kit once a step, then the weapon shots, then the ground zones, then the delayed strikes. Static, with the
## Fight passed in (like FoeAi), so nothing here holds the fight. Every weapon takes its owner hero.
## Numbers are in data/fight/weapons.json. The seven signature weapons are here; the eleven any hero may take are in
## ArmsCommon (arms_common.gd); the hero-only weapons and their unions in ArmsHero0 (arms_hero0.gd), ArmsHero1
## (arms_hero1.gd), ArmsHero2 (arms_hero2.gd), ArmsHero3 (arms_hero3.gd) and ArmsHero4 (arms_hero4.gd).
##
## Terrain: every blast and strike lands on the breakables in its reach first (ground, the JavaScript game's terStrike
## in artBlast), and a shot strikes each breakable it crosses once (Terrain.shot).
##
## Shifts from the JavaScript game, on purpose: burns and what hits set off are Afflict's
## (afflict.gd); Assassin's Mark and Never-Dry Inkstone (ArmsHero3.mul) are the passives read here (Quiet Mind's lingering
## stillness, h.calm, quickens the guqin; ArmsHero2 keeps it); Dancer's Rhythm comes with its part; the arc test's asin is
## atan2(x, sqrt(1 - x*x)) on the project's own atan2; pictures (vfx) are left to the view, so the staff sweep's
## picture draws no random number (the JavaScript game still draws one from Math.random); a hero that fell this step
## does not fire (the JavaScript game fires once more before it ends the run); the foes in reach are gathered first and then struck, the same as long as a
## hit moves or adds no other foe; the caps on shots, zones and delayed strikes are per fight.

enum Steer { NONE, RETURN, HOME, WAVE_GROW, WAVE_ECHO, MYRIAD, SHUTTLE, REBOUND }
enum OnHit { NONE, PETAL, WAVE_PUSH, INK, RICOCHET, FEATHER, THORN, BRIAR, FROST_NEEDLE }
enum OnTick { NONE, INK_BURST, WILD_LEAP, PARASOL_PULL, INK_SEA }
enum Later { STAFF_WHEEL, QIN_RING, RIBBON_LASH, QUAKE_STOMP, SPEAR_THRUST, SHADE_VOLLEY, HALBERD_SWING, HALBERD_SPLIT,
	PILLAR_FALL, ECLIPSE_CUT, NEEDLE_TOSS, PARASOL_OPEN, PARASOL_SNAP, CHORD_BLAST, CHORD_PULL, LOOP_AGAIN, WIDE_RAIN }

## Pierces every foe.
const ALL: int = 1 << 30


# ---------- one step ----------

## Fires every living hero's weapons, then moves the shots, ticks the zones and runs the delayed strikes due.
static func step(f: Fight) -> void:
	f.volts = int(Afflict._n(f, "volts"))
	f.field.take(f.foes)
	for h: FightHero in f.heroes:
		if not h.alive():
			continue
		_rhythm(f, h)
		if h.armory.wide:
			ArmsWide.tick(f, h)
		# The hero-only weapons' step hooks (the JavaScript game's artX.tick), before the weapons fire.
		ArmsHero2.tick(f, h)
		ArmsHero4.tick(f, h)
		for id: String in h.armory.weapons:
			var w: WeaponState = h.ws.get(id)
			if w == null:
				w = WeaponState.new()
				h.ws[id] = w
			var t0: float = w.t
			var lv: int = h.armory.weapons[id]
			var awake: bool = h.armory.awake.has(id)
			if not _kit(f, h, id, w, lv, awake):
				continue
			if w.t > t0 and id == h.armory.start_id:
				w.t /= _start_fast(h)
			if w.t > t0 or w.fire:
				w.fire = false
				f.emit_fire(h, id)
		for id: String in h.armory.fused:
			var w: WeaponState = h.ws.get(id)
			if w == null:
				w = WeaponState.new()
				h.ws[id] = w
			var t0: float = w.t
			if not ArmsUnion.kit(f, h, id, w) and not ArmsHero0.union(f, h, id, w) and not ArmsHero1.union(f, h, id, w) \
					and not ArmsHero2.union(f, h, id, w) and not ArmsHero3.union(f, h, id, w) \
					and not ArmsHero4.union(f, h, id, w) and not ArmsWide.union(f, h, id, w):
				continue
			if w.t > t0 or w.fire:
				w.fire = false
				f.emit_fire(h, id)
		_gold_bell(f, h)
	for s: Attack in f.hero_shots:
		_step_shot(f, s)
	_keep(f.hero_shots)
	# Zones laid while the zones step wait for the next step.
	var zs: Array[Attack] = f.hero_zones.duplicate()
	for z: Attack in zs:
		_step_zone(f, z)
	_keep(f.hero_zones)
	_step_later(f)
	Afflict.step_sick(f)
	f.field.drop()


static func _kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"sword":
			_sword(f, h, w, lv, awake)
		"fan":
			_fan(f, h, w, lv, awake)
		"staff":
			_staff(f, h, w, lv, awake)
		"daggers":
			_daggers(f, h, w, lv, awake)
		"guqin":
			_guqin(f, h, w, lv, awake)
		"brush":
			_brush(f, h, w, lv, awake)
		"ringdao":
			_ringdao(f, h, w, lv, awake)
		_:
			return ArmsCommon.kit(f, h, id, w, lv, awake) or ArmsHero0.kit(f, h, id, w, lv, awake) \
				or ArmsHero1.kit(f, h, id, w, lv, awake) or ArmsHero2.kit(f, h, id, w, lv, awake) \
				or ArmsHero3.kit(f, h, id, w, lv, awake) or ArmsHero4.kit(f, h, id, w, lv, awake) \
				or ArmsWide.kit(f, h, id, w, lv, awake)
	return true


## Wind Step's weapon moves: the Nine-Ring Broadsword cuts along the path; Lu Mo at three stars lays a heavy stroke.
static func on_dash(f: Fight, h: FightHero) -> void:
	if h.armory.passives.has("rhythm"):
		h.flow = 1.0
	if h.armory.weapons.has("shade") and h.ws.has("shade"):
		var sw: WeaponState = h.ws["shade"]
		var slv: int = h.armory.weapons["shade"]
		ArmsCommon.shade_volley(f, h, sw, slv, h.armory.awake.has("shade"))
	if h.armory.weapons.has("ringdao"):
		_ring_dash(f, h)
	if h.armory.weapons.has("brush") and h.index == 5 and h.stars >= 3:
		_final_stroke(f, h)
	# The hero-only weapons' Wind Step hooks (the JavaScript game's artX.dash), in the order their files load.
	ArmsHero0.on_dash(f, h)
	ArmsHero2.on_dash(f, h)
	ArmsHero3.on_dash(f, h)
	ArmsHero4.on_dash(f, h)
	if h.armory.wide:
		ArmsWide.on_dash(f, h)


# ---------- passives that act ----------

## Dancer's Rhythm (artRhythm): haste builds over 1.5 s of movement and fades over 1 s of standing still; only the
## change in the bonus is written to the haste, in place (no stat history entry, as Quiet Mind's damage).
static func _rhythm(f: Fight, h: FightHero) -> void:
	var lv: int = h.armory.passives.get("rhythm", 0)
	if lv == 0:
		return
	var d: float = f.dt / _n(f, "rhythm", "build") if h.moving else -f.dt / _n(f, "rhythm", "fade")
	h.flow = maxf(0.0, minf(1.0, h.flow + d))
	var bonus: float = _n(f, "rhythm", "per_lv") * lv * h.flow
	h.stats.set_stat("haste", h.stats.get_stat("haste") + (bonus - h.flow_haste))
	h.flow_haste = bonus


## Golden Bell Body (artGoldBell): foes pressing against the hero take reflected damage, each at most twice a second.
## Its armour is a plain stat change in arts.json.
static func _gold_bell(f: Fight, h: FightHero) -> void:
	var lv: int = h.armory.passives.get("goldbell", 0)
	if lv == 0:
		return
	var dmg: float = h.stats.get_stat("damage") * (_n(f, "goldbell", "base") + _n(f, "goldbell", "per_lv") * lv)
	for e: Foe in within(f, h.x, h.y, _n(f, "goldbell", "r")):
		if not (e.hp > 0.0):
			continue
		if not cooled(f, e, "goldbell", _n(f, "goldbell", "cd")):
			continue
		hit(f, h, e, dmg, "goldbell", -1, false)
		f.vfx("goldbell", h, h.x, h.y, 0.0, angle_to(h.x, h.y, e.x, e.y))


# ---------- numbers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	var g: Dictionary = f.data.weapons.get(id, {})
	return FightData.num(g, key)


static func _sh(f: Fight, key: String) -> float:
	return _n(f, "shared", key)


## The level multiplier: the weapon's own steps in weapons.json, else the steps most weapons share.
static func _step_mul(f: Fight, lv: int, id: String = "") -> float:
	var g: Dictionary = f.data.weapons.get(id, {})
	if not g.has("steps"):
		g = f.data.weapons.get("shared", {})
	var steps: Array = g.get("steps", [])
	var v: float = steps[clampi(lv, 0, steps.size() - 1)]
	return v


static func _haste(f: Fight, h: FightHero, lv: int) -> float:
	return h.haste() * (_sh(f, "fast") if lv >= 5 else 1.0)


## Signature Drills' faster starting weapon (start_haste, in %), which still obeys the haste cap: the factor by which
## its cooldown shrinks. 1 without Drills.
static func _start_fast(h: FightHero) -> float:
	var sh: float = h.stats.get_stat("start_haste")
	if sh <= 0.0:
		return 1.0
	var v: float = h.haste()
	if v <= 0.0:
		return 1.0
	var fast: float = v * (1.0 + sh / 100.0)
	if h.haste_cap > 0.0 and fast > h.haste_cap:
		fast = maxf(v, h.haste_cap)
	return fast / v


static func _flag(h: FightHero, name: String) -> bool:
	return h.flags.has(name)


## Base hit damage of a weapon: more for a five-star hero's awakened signature weapon.
static func base(f: Fight, h: FightHero, id: String) -> float:
	var a: Dictionary = f.data.arts.get(id, {})
	var sig: bool = a.get("signature", false) == true and h.armory.awake.has(id) and h.stars >= 5
	var b: float = h.stats.get_stat("damage") * (_sh(f, "star_damage") if sig else 1.0)
	# Signature Drills: the starting weapon hits harder (start_dmg, in %).
	if id == h.armory.start_id:
		var sd: float = h.stats.get_stat("start_dmg")
		if sd > 0.0:
			b *= 1.0 + sd / 100.0
	# A wider-arsenal union's parts (ArmsWide.union): empty, and nothing changes, until one is forged.
	if not h.part_mul.is_empty():
		var pm: float = h.part_mul.get(id, 1.0)
		b *= pm
	return b


## Every weapon hit goes through here: Assassin's Mark on elites, masters and foes still near full health, then
## the fight's one damage call. crit: 1 always, 0 never, -1 roll. proc false: the hit sets off no inscription;
## with crit 0 too (damage over time, arcs) Exposed does not make it critical either.
static func hit(f: Fight, h: FightHero, e: Foe, n: float, source: String, crit: int = -1, proc: bool = true,
		quiet: bool = false) -> float:
	if not (e.hp > 0.0) or e.dead:
		return 0.0
	var mark: int = h.armory.passives.get("mark", 0)
	var m: float = 1.0
	if mark > 0 and (e.elite or e.boss or e.hp >= e.max_hp * _sh(f, "mark_hp")):
		m = 1.0 + _sh(f, "mark") * mark
	# The hero-only weapons' damage hooks (the JavaScript game's artX.mul): Never-Dry Inkstone.
	m *= ArmsHero3.mul(f, h, e)
	if h.armory.wide:
		m *= ArmsWide.hit_mul(f, h)
	if (proc or crit != 0) and e.statuses.has("exposed"):
		crit = 1
	# The Mark is held while the hit runs, so Afflict.on_hit can take it back out of the damage.
	var prev: float = f.mark_now
	f.mark_now = m
	var dealt: float = f.deal(e, n * m, source, h.seat, crit, proc, quiet)
	f.mark_now = prev
	return dealt


# ---------- looking for foes ----------

static func nearest(f: Fight, x: float, y: float, max_d: float, skip: Dictionary = {}) -> Foe:
	var best: Foe = null
	var best_d: float = max_d * max_d
	var at: FoeField = f.field
	var xs: PackedFloat64Array = at.xs
	var ys: PackedFloat64Array = at.ys
	for i: int in at.n:
		var ax: float = xs[i] - x
		var ay: float = ys[i] - y
		var ad: float = ax * ax + ay * ay
		if ad < best_d:
			var e: Foe = f.foes[i]
			if e.hp > 0.0 and not e.dead and (skip.is_empty() or not skip.has(e.id)):
				best_d = ad
				best = e
	for i: int in range(at.n, f.foes.size()):
		var e: Foe = f.foes[i]
		if not (e.hp > 0.0) or e.dead or (not skip.is_empty() and skip.has(e.id)):
			continue
		var dx: float = e.x - x
		var dy: float = e.y - y
		var d: float = dx * dx + dy * dy
		if d < best_d:
			best_d = d
			best = e
	return best


## Living foes whose edge lies within r of (x, y), in the fight's order.
static func within(f: Fight, x: float, y: float, r: float) -> Array[Foe]:
	var out: Array[Foe] = []
	for i: int in f.field.near(x, y, r):
		var e: Foe = f.foes[i]
		if e.hp > 0.0 and not e.dead:
			out.append(e)
	for i: int in range(f.field.n, f.foes.size()):
		var e: Foe = f.foes[i]
		if not (e.hp > 0.0) or e.dead:
			continue
		var dx: float = e.x - x
		var dy: float = e.y - y
		var reach: float = r + e.r
		if dx * dx + dy * dy < reach * reach:
			out.append(e)
	return out


static func any(f: Fight, x: float, y: float, r: float) -> bool:
	var at: FoeField = f.field
	for i: int in at.n:
		var ax: float = at.xs[i] - x
		var ay: float = at.ys[i] - y
		var most: float = r + at.rs[i]
		if ax * ax + ay * ay < most * most and f.foes[i].hp > 0.0 and not f.foes[i].dead:
			return true
	for i: int in range(at.n, f.foes.size()):
		var e: Foe = f.foes[i]
		if not (e.hp > 0.0) or e.dead:
			continue
		var dx: float = e.x - x
		var dy: float = e.y - y
		var reach: float = r + e.r
		if dx * dx + dy * dy < reach * reach:
			return true
	return false


static func angle_to(ax: float, ay: float, bx: float, by: float) -> float:
	return DetMathV8.atan2_v8(by - ay, bx - ax)


static func angle_diff(a: float, b: float) -> float:
	var d: float = fmod(b - a, TAU)
	if d > PI:
		return d - TAU
	if d < -PI:
		return d + TAU
	return d


## Is the foe inside the circular sector at (x, y), radius r, centred on ang with half-width half?
static func in_arc(e: Foe, x: float, y: float, r: float, ang: float, half: float) -> bool:
	var dx: float = e.x - x
	var dy: float = e.y - y
	var d: float = sqrt(dx * dx + dy * dy)
	if d > r + e.r:
		return false
	if d < e.r:
		return true
	var s: float = minf(1.0, e.r / d)
	var widen: float = DetMathV8.atan2_v8(s, sqrt(1.0 - s * s))
	return absf(angle_diff(ang, DetMathV8.atan2_v8(dy, dx))) <= half + widen


## Living foes touching the segment from (x, y) along ang for len, width wide.
static func in_line(f: Fight, x: float, y: float, ang: float, length: float, width: float) -> Array[Foe]:
	var ux: float = DetMathV8.cos_v8(ang)
	var uy: float = DetMathV8.sin_v8(ang)
	var out: Array[Foe] = []
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead:
			continue
		var dx: float = e.x - x
		var dy: float = e.y - y
		var along: float = dx * ux + dy * uy
		if along < -e.r or along > length + e.r:
			continue
		if absf(dx * uy - dy * ux) < width / 2.0 + e.r:
			out.append(e)
	return out


## A per-foe cooldown, so a zone or a blade does not strike the same foe every step.
static func cooled(f: Fight, e: Foe, key: String, cd: float) -> bool:
	var at: float = e.cds.get(key, -INF)
	var t: float = f.time()
	if at > t:
		return false
	e.cds[key] = t + cd
	return true


# ---------- making shots, zones and delayed strikes ----------

## A weapon shot from (x, y) along a. Wind-Swift Script (gale) makes it faster and wider.
static func shoot(f: Fight, h: FightHero, x: float, y: float, a: float, v: float, life: float, r: float, dmg: float,
		source: String, pierce: int = 0, look: String = "") -> Attack:
	if f.hero_shots.size() >= int(_sh(f, "max_shots")):
		return null
	var gale_lv: int = h.armory.inscriptions.get("gale", 0)
	var gale: float = 1.0 + _sh(f, "gale") * gale_lv
	var s: Attack = Attack.new()
	s.side = Attack.Side.HERO
	s.shape = Attack.Shape.SHOT
	s.hero = h.seat
	s.x = x
	s.y = y
	s.a = a
	s.v = v * gale
	s.vx = DetMathV8.cos_v8(a) * s.v
	s.vy = DetMathV8.sin_v8(a) * s.v
	s.life = life
	s.r = r * gale
	s.dmg = dmg
	s.source = source
	s.pierce = pierce
	s.look = look
	f.hero_shots.append(s)
	return s


## count shots fanned around a, gap radians apart: 0, +gap, -gap, +2 gap...
static func volley(f: Fight, h: FightHero, x: float, y: float, a: float, count: int, gap: float, v: float, life: float,
		r: float, dmg: float, source: String, pierce: int = 0, look: String = "") -> Array[Attack]:
	var out: Array[Attack] = []
	for i: int in count:
		var off: float = ceilf(i / 2.0) * (1.0 if i % 2 == 1 else -1.0) * gap
		var s: Attack = shoot(f, h, x, y, a + off, v, life, r, dmg, source, pierce, look)
		if s != null:
			out.append(s)
	return out


## A ground zone: strikes the foes inside every `every` seconds after its first tick, at most once per interval per
## look on each foe. At the cap the oldest zone not marked keep goes.
static func zone(f: Fight, h: FightHero, x: float, y: float, r: float, life: float, every: float, dmg: float,
		source: String, look: String, first: float = -1.0) -> Attack:
	var zs: Array[Attack] = f.hero_zones
	if zs.size() >= int(_sh(f, "max_zones")):
		var i: int = 0
		while i < zs.size() and zs[i].keep:
			i += 1
		zs.remove_at(i if i < zs.size() else 0)
	var z: Attack = Attack.new()
	z.side = Attack.Side.HERO
	z.shape = Attack.Shape.AREA
	z.hero = h.seat
	z.x = x
	z.y = y
	z.r = r
	z.life = life
	z.max_life = life
	z.every = every
	z.tick = first if first >= 0.0 else _sh(f, "zone_tick")
	z.dmg = dmg
	z.source = source
	z.look = look
	zs.append(z)
	return z


static func later(f: Fight, t: float, rec: Dictionary) -> void:
	if f.hero_later.size() < int(_sh(f, "max_later")):
		rec["t"] = t
		f.hero_later.append(rec)


## The breakables whose edge is within r of (x, y) take dmg (terStrike): every weapon blast calls it before it strikes
## the foes, as artBlast does.
static func ground(f: Fight, x: float, y: float, r: float, dmg: float) -> void:
	f.terrain.strike(f, x, y, r, dmg)


## Damages every foe within r of (x, y) (and the breakables there); returns how many foes it struck.
static func blast(f: Fight, h: FightHero, x: float, y: float, r: float, dmg: float, source: String) -> int:
	ground(f, x, y, r, dmg)
	var struck: Array[Foe] = within(f, x, y, r)
	for e: Foe in struck:
		hit(f, h, e, dmg, source)
	return struck.size()


# ---------- stepping ----------

static func _step_shot(f: Fight, s: Attack) -> void:
	if s.life <= 0.0:
		return
	s.age += f.dt
	s.life -= f.dt
	var h: FightHero = f.heroes[s.hero]
	match s.steer:
		Steer.RETURN:
			_returning(f, s, h)
		Steer.HOME:
			_homing(f, s)
		Steer.WAVE_GROW:
			s.r += s.grow * f.dt
		Steer.WAVE_ECHO:
			if not s.back:
				s.r += s.grow * f.dt
			_returning(f, s, h)
		Steer.MYRIAD:
			ArmsUnion.myriad_steer(f, s, h)
		Steer.SHUTTLE:
			ArmsHero0.shuttle_steer(f, s, h)
		Steer.REBOUND:
			ArmsHero2.rebound_steer(f, s, h)
	if s.life <= 0.0 and not s.lob:
		return
	s.vx = DetMathV8.cos_v8(s.a) * s.v
	s.vy = DetMathV8.sin_v8(s.a) * s.v
	s.x += s.vx * f.dt
	s.y += s.vy * f.dt
	if s.lob:
		# A lob touches nothing on the way and lands when its flight time runs out.
		if s.life <= 0.0:
			ArmsCommon.land(f, h, s)
		return
	# The breakables it crosses, each once (terShot).
	f.terrain.shot(f, s)
	for i: int in f.field.near(s.x, s.y, s.r):
		if _strikes(f, h, s, f.foes[i]):
			return
	# Foes that came since the weapons began (all of them, outside the weapons' step).
	var k: int = f.field.n
	while k < f.foes.size():
		var e: Foe = f.foes[k]
		k += 1
		var dx: float = e.x - s.x
		var dy: float = e.y - s.y
		var reach: float = e.r + s.r
		if dx * dx + dy * dy < reach * reach and _strikes(f, h, s, e):
			return


## Shot s touches foe e: strikes it unless it already has. True when the shot is spent.
static func _strikes(f: Fight, h: FightHero, s: Attack, e: Foe) -> bool:
	if not (e.hp > 0.0) or e.dead or s.hit.has(e.id):
		return false
	s.hit[e.id] = true
	if s.wild:
		ArmsUnion.wild_boom(f, h, s)
		s.life = 0.0
		return true
	if s.boom:
		ArmsCommon.boom(f, h, s)
		s.life = 0.0
		return true
	if s.on_hit == OnHit.THORN:
		ArmsHero1.thorn_hit(f, h, s, e)
		s.life = 0.0
		return true
	var crit: int = -1
	if s.crit > 0.0:
		crit = 1 if f.rng.next() < minf(_sh(f, "crit_cap"), h.stats.get_stat("crit") + s.crit) else 0
	hit(f, h, e, s.dmg, s.source, crit)
	_on_hit(f, h, s, e)
	s.pierce -= 1
	if s.pierce < 0:
		s.life = 0.0
		return true
	return false


# Flies out for s.out seconds, then homes back to its hero (fan petals, echoing waves) and ends at the hero.
static func _returning(f: Fight, s: Attack, h: FightHero) -> void:
	if not s.back and s.age >= s.out:
		s.back = true
		s.hit.clear()
		s.dmg *= s.back_mul
	if not s.back:
		return
	s.a = angle_to(s.x, s.y, h.x, h.y)
	var box: float = _sh(f, "home_box")
	if absf(h.x - s.x) < box and absf(h.y - s.y) < box:
		s.life = 0.0


static func _homing(f: Fight, s: Attack) -> void:
	if s.target == null or not (s.target.hp > 0.0) or s.target.dead:
		s.target = nearest(f, s.x, s.y, _sh(f, "home_reach"))
	if s.target == null:
		return
	var d: float = angle_diff(s.a, angle_to(s.x, s.y, s.target.x, s.target.y))
	var most: float = s.turn * f.dt
	s.a += clampf(d, -most, most)


static func _on_hit(f: Fight, h: FightHero, s: Attack, e: Foe) -> void:
	match s.on_hit:
		OnHit.PETAL:
			# Mei Lan's Crimson Wind (three stars): petals slow the foes they cut.
			if h.index == 1 and h.stars >= 3:
				e.statuses.afflict("slow", _n(f, "fan", "slow"))
			if not s.back or s.bursts <= 0:
				return
			s.bursts -= 1
			blast(f, h, e.x, e.y, _n(f, "fan", "burst_r") * h.stats.get_stat("area"), s.dmg * _n(f, "fan", "burst_mul"), s.source)
			f.vfx("bloomBurst", h, e.x, e.y, _n(f, "fan", "burst_r") * h.stats.get_stat("area"))
		OnHit.WAVE_PUSH:
			if e.hp > 0.0 and not s.back:
				f.knock(e, h.x, h.y, _n(f, "guqin", "push"))
		OnHit.INK:
			if not (e.hp > 0.0):
				return
			e.statuses.afflict("slow", _n(f, "brush", "slow"))
			if s.burn > 0.0:
				Afflict.ignite(f, h, e, s.burn, _sh(f, "burn_secs"), "brush")
		OnHit.FEATHER:
			ArmsUnion.feather_hit(f, h, s, e)
		OnHit.BRIAR:
			ArmsHero1.briar_stack(f, h, e)
		OnHit.FROST_NEEDLE:
			ArmsWide.needle_hit(f, h, s, e)
		OnHit.RICOCHET:
			if s.bounce <= 0:
				return
			var next: Foe = nearest(f, s.x, s.y, _n(f, "daggers", "bounce_reach"), s.hit)
			if next == null:
				return
			s.bounce -= 1
			s.a = angle_to(s.x, s.y, next.x, next.y)
			s.life = _n(f, "daggers", "bounce_life")
			s.pierce += 1


static func _step_zone(f: Fight, z: Attack) -> void:
	z.life -= f.dt
	z.tick -= f.dt
	if z.tick > 0.0 or z.life <= 0.0:
		return
	z.tick += z.every
	var h: FightHero = f.heroes[z.hero]
	# Overlapping zones of one look do not stack: each foe is struck once per interval per look.
	for e: Foe in within(f, z.x, z.y, z.r):
		if not cooled(f, e, z.look, z.every * _sh(f, "zone_cd")):
			continue
		hit(f, h, e, z.dmg, z.source, 0, false, true)
		if z.burn > 0.0 and e.hp > 0.0:
			Afflict.ignite(f, h, e, z.burn, _sh(f, "burn_secs"), z.source, z.spread)
		if z.slow > 0.0 and e.hp > 0.0:
			e.statuses.afflict("slow", z.slow)
	if z.on_tick == OnTick.INK_BURST and z.flick:
		# Dragon-and-Snake Script: every fourth dot also flicks ink at a foe each time it bursts.
		var target: Foe = nearest(f, z.x, z.y, _n(f, "brush", "burst_range"))
		if target != null:
			_ink_flick(f, h, z.x, z.y, target, 1, base(f, h, "brush") * _n(f, "brush", "burst_mul"), true)
	elif z.on_tick == OnTick.WILD_LEAP:
		ArmsUnion.wild_leap(f, h, z)
	elif z.on_tick == OnTick.PARASOL_PULL:
		ArmsHero0.parasol_pull(f, z)
	elif z.on_tick == OnTick.INK_SEA:
		ArmsHero3.sea_tick(f, h, z)


static func _step_later(f: Fight) -> void:
	var due: Array[Dictionary] = []
	var keep: Array[Dictionary] = []
	for rec: Dictionary in f.hero_later:
		var t: float = rec["t"]
		t -= f.dt
		rec["t"] = t
		if t > 0.0:
			keep.append(rec)
		else:
			due.append(rec)
	f.hero_later = keep
	for rec: Dictionary in due:
		var seat: int = rec["hero"]
		var h: FightHero = f.heroes[seat]
		var kind: int = rec["kind"]
		match kind:
			Later.STAFF_WHEEL:
				var reach: float = rec["reach"]
				var dmg: float = rec["dmg"]
				var push: float = rec["push"]
				_sweep(f, h, reach, dmg, false, push)
				f.vfx("wheel", h, h.x, h.y, reach)
			Later.QIN_RING:
				var x: float = rec["x"]
				var y: float = rec["y"]
				var big: float = rec["r"]
				var dmg: float = rec["dmg"]
				var source: String = rec.get("src", "guqin")
				_qin_ring(f, h, x, y, big, dmg, source)
			Later.HALBERD_SWING, Later.HALBERD_SPLIT, Later.PILLAR_FALL, Later.ECLIPSE_CUT:
				ArmsUnion.run_later(f, h, kind, rec)
			Later.NEEDLE_TOSS, Later.PARASOL_OPEN, Later.PARASOL_SNAP:
				ArmsHero0.run_later(f, h, kind, rec)
			Later.CHORD_BLAST, Later.CHORD_PULL:
				ArmsHero2.run_later(f, h, kind, rec)
			Later.LOOP_AGAIN:
				ArmsHero3.run_later(f, h, kind, rec)
			Later.WIDE_RAIN:
				ArmsWide.run_later(f, h, kind, rec)
			_:
				ArmsCommon.run_later(f, h, kind, rec)


static func _keep(list: Array[Attack]) -> void:
	var n: int = 0
	for i: int in list.size():
		var x: Attack = list[i]
		if x.life > 0.0:
			list[n] = x
			n += 1
	list.resize(n)


# The weapon's cooldown: counts down; true (and held at 0) once it may fire.
static func _due(f: Fight, w: WeaponState) -> bool:
	w.t -= f.dt
	if w.t > 0.0:
		return false
	w.t = 0.0
	return true


# ---------- the signature weapons ----------

## Jade Sword (Lin Yue): piercing blades at the nearest foe.
static func _sword(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not _due(f, w):
		return
	var target: Foe = nearest(f, h.x, h.y, _n(f, "sword", "range"))
	if target == null:
		return
	w.t = _n(f, "sword", "cd") / _haste(f, h, lv)
	var dmg: float = base(f, h, "sword") * (_n(f, "sword", "dmg2") if lv >= 2 else 1.0)
	var pierce: int = int(_n(f, "sword", "pierce")) + (int(_n(f, "sword", "pierce4")) if lv >= 4 else 0) + int(h.stats.get_stat("pierce"))
	var a: float = angle_to(h.x, h.y, target.x, target.y)
	var count: int = 1 + (1 if lv >= 3 else 0) + int(h.stats.get_stat("count"))
	volley(f, h, h.x, h.y, a, count, _n(f, "sword", "gap"), _n(f, "sword", "v"), _n(f, "sword", "life"), _n(f, "sword", "r"),
		dmg, "sword", pierce, "blade")
	if awake:
		volley(f, h, h.x, h.y, a, int(_n(f, "sword", "awake_n")), _n(f, "sword", "awake_gap"), _n(f, "sword", "awake_v"),
			_n(f, "sword", "awake_life"), _n(f, "sword", "awake_r"), dmg * _n(f, "sword", "awake_mul"), "sword", pierce, "heaven")
	# Lin Yue's Thousand Blades (three stars): every fourth strike adds a ring of blades.
	if h.index == 0 and h.stars >= 3:
		w.n += 1
		if w.n % int(_n(f, "sword", "ring_every")) == 0:
			var ring: int = int(_n(f, "sword", "ring_n"))
			for j: int in ring:
				shoot(f, h, h.x, h.y, j * TAU / ring, _n(f, "sword", "v"), _n(f, "sword", "ring_life"), _n(f, "sword", "r"),
					dmg, "sword", pierce, "blade")


## Plum Fan (Mei Lan): petals fly out and come back, cutting on both ways.
static func _fan(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not _due(f, w):
		return
	var target: Foe = nearest(f, h.x, h.y, _n(f, "fan", "range"))
	if target == null:
		return
	w.t = _n(f, "fan", "cd") / _haste(f, h, lv)
	var count: int = int(_n(f, "fan", "n")) + (1 if lv >= 3 else 0) + int(h.stats.get_stat("count"))
	var shots: Array[Attack] = volley(f, h, h.x, h.y, angle_to(h.x, h.y, target.x, target.y), count, _n(f, "fan", "gap"),
		_n(f, "fan", "v"), _n(f, "fan", "life"), _n(f, "fan", "r"), base(f, h, "fan") * _step_mul(f, lv), "fan", ALL,
		"bloom" if awake else "petal")
	for s: Attack in shots:
		s.out = _n(f, "fan", "out4") if lv >= 4 else _n(f, "fan", "out")
		s.back_mul = _n(f, "fan", "return_mul") if _flag(h, "fanReturn") else 1.0
		s.steer = Steer.RETURN
		s.on_hit = OnHit.PETAL
		s.bursts = int(_n(f, "fan", "bursts")) if awake else 0


## Iron Staff (Shen Wu): a sweep all around.
static func _staff(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not _due(f, w):
		return
	var reach: float = _n(f, "staff", "reach") * h.stats.get_stat("area") * (_n(f, "staff", "reach3") if lv >= 3 else 1.0)
	if not any(f, h.x, h.y, reach):
		return
	w.t = _n(f, "staff", "cd") / _haste(f, h, lv)
	var dmg: float = (base(f, h, "staff") + _n(f, "staff", "add") + _n(f, "staff", "per_count") * h.stats.get_stat("count")) * _step_mul(f, lv)
	var push: float = _n(f, "staff", "push4") if lv >= 4 else 0.0
	# Shen Wu's Quaking Step (three stars): every third sweep stuns.
	var stun: bool = false
	if h.index == 2 and h.stars >= 3:
		w.n += 1
		stun = w.n % int(_n(f, "staff", "stun_every")) == 0
	_sweep(f, h, reach, dmg, stun, push)
	f.vfx("sweep_stun" if stun else "sweep", h, h.x, h.y, reach)
	if awake:
		later(f, _n(f, "staff", "wheel_after"), {"kind": Later.STAFF_WHEEL, "hero": h.seat,
			"reach": reach * _n(f, "staff", "wheel_reach"), "dmg": dmg, "push": push + _n(f, "staff", "wheel_push")})


static func _sweep(f: Fight, h: FightHero, reach: float, dmg: float, stun: bool, push: float) -> void:
	ground(f, h.x, h.y, reach, dmg)
	var struck: Array[Foe] = within(f, h.x, h.y, reach)
	for e: Foe in struck:
		hit(f, h, e, dmg, "staff")
		if e.hp > 0.0:
			if stun:
				e.statuses.afflict("stun", _n(f, "staff", "stun"))
			if push > 0.0:
				f.knock(e, h.x, h.y, push)
	if not struck.is_empty() and _flag(h, "staffHeal"):
		f.heal(h, _n(f, "staff", "heal"), "staff")


## Twin Daggers (Gu Feng): quick pairs of daggers; awakened, five that ricochet.
static func _daggers(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not _due(f, w):
		return
	var target: Foe = nearest(f, h.x, h.y, _n(f, "daggers", "range4") if lv >= 4 else _n(f, "daggers", "range"))
	if target == null:
		return
	w.t = _n(f, "daggers", "cd") / _haste(f, h, lv)
	var count: int = (int(_n(f, "daggers", "awake_n")) if awake else int(_n(f, "daggers", "n")) + (1 if lv >= 3 else 0)) \
		+ int(h.stats.get_stat("count"))
	var shots: Array[Attack] = volley(f, h, h.x, h.y, angle_to(h.x, h.y, target.x, target.y), count, _n(f, "daggers", "gap"),
		_n(f, "daggers", "v"), _n(f, "daggers", "life4") if lv >= 4 else _n(f, "daggers", "life"), _n(f, "daggers", "r"),
		dagger_dmg(f, h, lv), "daggers", 0, "lotus" if awake else "dagger")
	if awake:
		for s: Attack in shots:
			s.bounce = 1
			s.on_hit = OnHit.RICOCHET
	# Shadow Clone echoes the daggers a moment later.
	if h.armory.weapons.has("shade") and h.ws.has("shade"):
		later(f, _n(f, "shade", "echo_after"), {"kind": Later.SHADE_VOLLEY, "hero": h.seat})


## One Twin Daggers dagger at level lv (level 1 when not held).
static func dagger_dmg(f: Fight, h: FightHero, lv: int) -> float:
	return base(f, h, "daggers") * _n(f, "daggers", "mul") * _step_mul(f, maxi(1, lv))


## Pine-Wind Guqin (Su Wanqing): widening sound waves; faster standing still.
static func _guqin(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	var mx: float = h.x - (w.px if w.has_pos else h.x)
	var my: float = h.y - (w.py if w.has_pos else h.y)
	w.px = h.x
	w.py = h.y
	w.has_pos = true
	w.still = w.still + f.dt if mx * mx + my * my < _n(f, "guqin", "still_move") else 0.0
	var still: bool = w.still >= _n(f, "guqin", "still_secs") or h.calm > 0.0
	if still and _flag(h, "qinStill") and h.hp > 0.0:
		h.hp = minf(h.stats.get_stat("max"), h.hp + f.dt * f.world.get_stat("heal"))
	if not _due(f, w):
		return
	var target: Foe = nearest(f, h.x, h.y, _n(f, "guqin", "range") * h.stats.get_stat("area"))
	if target == null:
		return
	w.t = _n(f, "guqin", "cd") / (_haste(f, h, lv) * (_n(f, "guqin", "still_fast") if still else 1.0))
	# Su Wanqing's Mountain Echo (three stars): every fourth note flies back to her.
	var echo: bool = false
	if h.index == 4 and h.stars >= 3:
		w.n += 1
		echo = w.n % int(_n(f, "guqin", "echo_every")) == 0
	var life: float = _n(f, "guqin", "life4") if lv >= 4 else _n(f, "guqin", "life")
	var dmg: float = base(f, h, "guqin") * _n(f, "guqin", "mul") * _step_mul(f, lv)
	var count: int = mini(int(_n(f, "guqin", "most")), 1 + (1 if lv >= 3 else 0) + int(h.stats.get_stat("count")))
	var shots: Array[Attack] = volley(f, h, h.x, h.y, angle_to(h.x, h.y, target.x, target.y), count, _n(f, "guqin", "gap"),
		_n(f, "guqin", "v"), life + _n(f, "guqin", "echo_life") if echo else life, _n(f, "guqin", "r"), dmg, "guqin", ALL, "wave")
	for s: Attack in shots:
		s.grow = _n(f, "guqin", "grow")
		s.out = _n(f, "guqin", "out")
		s.back_mul = _n(f, "guqin", "back_mul")
		s.steer = Steer.WAVE_ECHO if echo else Steer.WAVE_GROW
		s.on_hit = OnHit.WAVE_PUSH
	if awake:
		w.m += 1
		if w.m % int(_n(f, "guqin", "rings_every")) == 0:
			_qin_rings(f, h, h.x, h.y, dmg * _n(f, "guqin", "rings_mul"))


# Flowing Water: rings race outward from (x, y), a moment apart; each strikes only its own band. source: whose
# hits they are (High Mountain, Flowing Water books its rings as its own).
static func _qin_rings(f: Fight, h: FightHero, x: float, y: float, dmg: float, source: String = "guqin") -> void:
	var step_r: float = _n(f, "guqin", "ring_step")
	for i: int in int(_n(f, "guqin", "rings")):
		var big: float = (step_r + step_r * i) * h.stats.get_stat("area")
		later(f, i * _n(f, "guqin", "ring_gap"), {"kind": Later.QIN_RING, "hero": h.seat, "x": x, "y": y, "r": big, "dmg": dmg,
			"src": source})
	f.vfx("qinring", h, x, y, step_r * int(_n(f, "guqin", "rings")) * h.stats.get_stat("area"))


static func _qin_ring(f: Fight, h: FightHero, x: float, y: float, big: float, dmg: float, source: String = "guqin") -> void:
	var inner: float = big - _n(f, "guqin", "ring_step") * h.stats.get_stat("area")
	for e: Foe in within(f, x, y, big):
		var d: float = sqrt((e.x - x) * (e.x - x) + (e.y - y) * (e.y - y))
		if d < inner or not cooled(f, e, "qinRing", _n(f, "guqin", "ring_cd")):
			continue
		hit(f, h, e, dmg, source)
		if e.hp > 0.0:
			e.statuses.afflict("slow", _n(f, "guqin", "ring_slow"))


## Judge's Brush (Lu Mo): a trail of ink dots that burst, and ink flicked at the nearest foe.
static func _brush(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not w.has_pos:
		w.has_pos = true
		w.px = h.x
		w.py = h.y
		w.d = 0.0
		w.still = 0.0
		w.heavy = 0.0
	var mx: float = h.x - w.px
	var my: float = h.y - w.py
	var moved: float = sqrt(mx * mx + my * my)
	w.px = h.x
	w.py = h.y
	w.heavy -= f.dt
	var due: bool = _due(f, w)
	if moved > _n(f, "brush", "jump"):
		w.d = 0.0
		return
	# While Final Stroke's heavy line is fresh, it replaces the ordinary trail.
	var walk: float = _n(f, "brush", "moved")
	if moved > walk and w.heavy <= 0.0:
		w.d += moved
		var gap: float = _n(f, "brush", "gap5") if lv >= 5 else _n(f, "brush", "gap")
		while w.d >= gap:
			w.d -= gap
			var k: float = w.d / moved
			_ink_dot(f, h, w, h.x - mx * k, h.y - my * k, lv, awake, false)
	w.still = 0.0 if moved > walk else w.still + f.dt
	if not due:
		return
	var target: Foe = nearest(f, h.x, h.y, _n(f, "brush", "range"))
	if target == null:
		return
	w.t = (_n(f, "brush", "cd_still") if w.still >= _n(f, "brush", "still_secs") else _n(f, "brush", "cd")) / _haste(f, h, lv)
	_ink_flick(f, h, h.x, h.y, target, 1 + int(h.stats.get_stat("count")),
		base(f, h, "brush") * _n(f, "brush", "flick_mul") * _step_mul(f, lv), awake)


static func _ink_dot(f: Fight, h: FightHero, w: WeaponState, x: float, y: float, lv: int, awake: bool, heavy: bool) -> void:
	var r: float = _n(f, "brush", "dot_r") * h.stats.get_stat("area") * (_n(f, "brush", "dot_r3") if lv >= 3 else 1.0) \
		* (_n(f, "brush", "ink_wide") if _flag(h, "inkWide") else 1.0) \
		* (1.0 + _n(f, "brush", "dot_per_count") * h.stats.get_stat("count")) * (_n(f, "brush", "heavy_r") if heavy else 1.0)
	var dmg: float = base(f, h, "brush") * _n(f, "brush", "dot_mul") * _step_mul(f, lv) * (_n(f, "brush", "heavy_mul") if heavy else 1.0)
	# The wet brush tip already cuts the foes it passes over (half damage, at most twice a second each).
	var tip: float = dmg * _n(f, "brush", "tip_mul")
	for e: Foe in within(f, x, y, r * _n(f, "brush", "tip_r")):
		if cooled(f, e, "inktip", _n(f, "brush", "tip_cd")):
			hit(f, h, e, tip, "brush")
	var life: float = _n(f, "brush", "heavy_life") if heavy else (_n(f, "brush", "life4") if lv >= 4 else _n(f, "brush", "life"))
	var look: String = "inkheavy" if heavy else ("inkfire" if awake else "ink")
	var z: Attack = zone(f, h, x, y, r, life, _n(f, "brush", "every") / _haste(f, h, lv), dmg, "brush", look,
		_n(f, "brush", "heavy_fuse") if heavy else _n(f, "brush", "fuse"))
	z.burn = base(f, h, "brush") * _n(f, "brush", "burn_mul") if awake else 0.0
	z.slow = _n(f, "brush", "slow")
	if awake:
		w.n += 1
		z.flick = w.n % int(_n(f, "brush", "flick_every")) == 0
		z.on_tick = OnTick.INK_BURST


static func _ink_flick(f: Fight, h: FightHero, x: float, y: float, target: Foe, count: int, dmg: float, awake: bool) -> void:
	var shots: Array[Attack] = volley(f, h, x, y, angle_to(x, y, target.x, target.y), count, _n(f, "brush", "flick_gap"),
		_n(f, "brush", "flick_v"), _n(f, "brush", "flick_life"), _n(f, "brush", "flick_r"), dmg, "brush", 1, "inkdot")
	for s: Attack in shots:
		s.on_hit = OnHit.INK
		s.burn = base(f, h, "brush") * _n(f, "brush", "burn_mul") if awake else 0.0


# Final Stroke (Lu Mo, three stars): Wind Step lays a heavy stroke along its path.
static func _final_stroke(f: Fight, h: FightHero) -> void:
	var lv: int = h.armory.weapons["brush"]
	var awake: bool = h.armory.awake.has("brush")
	var w: WeaponState = h.ws.get("brush")
	if w == null:
		w = WeaponState.new()
		h.ws["brush"] = w
	w.heavy = _n(f, "brush", "stroke_heavy")
	var n: int = int(_n(f, "brush", "stroke_n"))
	var length: float = _n(f, "brush", "stroke_len")
	for i: int in range(1, n + 1):
		_ink_dot(f, h, w, h.x + h.dx * length * i / n, h.y + h.dy * length * i / n, lv, awake, true)


## Nine-Ring Broadsword (Yan Zhaoxue): a cleave in front that lights a ring; with every ring lit, a stunning roar.
static func _ringdao(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not _due(f, w):
		return
	var reach: float = _n(f, "ringdao", "reach") * h.stats.get_stat("area") * (_n(f, "ringdao", "reach3") if lv >= 3 else 1.0)
	var target: Foe = nearest(f, h.x, h.y, reach)
	if target == null:
		return
	w.t = _n(f, "ringdao", "cd") / _haste(f, h, lv)
	var dmg: float = ring_dmg(f, h, lv)
	if w.rings >= int(_n(f, "ringdao", "awake_most") if awake else _n(f, "ringdao", "most")):
		_ring_roar(f, h, w, reach, dmg)
		return
	var a: float = angle_to(h.x, h.y, target.x, target.y)
	var half: float = (_n(f, "ringdao", "half3") if lv >= 3 else _n(f, "ringdao", "half")) * PI / 180.0
	var push: float = _n(f, "ringdao", "push4") if lv >= 4 else _n(f, "ringdao", "push")
	f.vfx("cleave", h, h.x, h.y, reach, a, half)
	var crit: bool = false
	var n: int = 0
	for e: Foe in f.foes:
		if not (e.hp > 0.0) or e.dead or not in_arc(e, h.x, h.y, reach, a, half):
			continue
		n += 1
		f.last_crit = false
		hit(f, h, e, dmg, "ringdao")
		crit = crit or f.last_crit
		if e.hp > 0.0:
			f.knock(e, h.x, h.y, push)
	if n > 0:
		w.rings = mini(int(_n(f, "ringdao", "most")), w.rings + 1 + (1 if crit and _flag(h, "ringCrit") else 0))
	if awake:
		shoot(f, h, h.x, h.y, a, _n(f, "ringdao", "awake_v"), _n(f, "ringdao", "awake_life"), _n(f, "ringdao", "awake_r"),
			dmg * _n(f, "ringdao", "awake_mul"), "ringdao", ALL, "crescent")


static func ring_dmg(f: Fight, h: FightHero, lv: int) -> float:
	return (base(f, h, "ringdao") * _n(f, "ringdao", "mul") + _n(f, "ringdao", "per_count") * h.stats.get_stat("count")) * _step_mul(f, lv)


static func _ring_roar(f: Fight, h: FightHero, w: WeaponState, reach: float, dmg: float) -> void:
	var wide: bool = _flag(h, "ringRoar")
	var big: float = reach * _n(f, "ringdao", "roar_reach") * (_n(f, "ringdao", "roar_wide") if wide else 1.0)
	var dmg_roar: float = dmg * _n(f, "ringdao", "roar_mul")
	ground(f, h.x, h.y, big, dmg_roar)
	var struck: Array[Foe] = within(f, h.x, h.y, big)
	for e: Foe in struck:
		hit(f, h, e, dmg_roar, "ringdao")
		if e.hp > 0.0:
			roar_hit(f, h, e)
	# Unbroken Escort (Yan Zhaoxue, three stars): the roar heals for each foe struck, up to a cap.
	if not struck.is_empty() and h.index == 6 and h.stars >= 3:
		f.heal(h, minf(_n(f, "ringdao", "roar_heal_most"), _n(f, "ringdao", "roar_heal") * struck.size()), "ringdao")
	w.rings = 0
	f.vfx("roar", h, h.x, h.y, big)
	# Escort Banner (ArmsHero4) reads when the last roar sounded.
	h.roared = f.time()


## A roar's hit on a foe still standing (the JavaScript game's artRoarHit): stunned; with Thunder of Nine Rings,
## pushed away.
static func roar_hit(f: Fight, h: FightHero, e: Foe) -> void:
	e.statuses.afflict("stun", _n(f, "ringdao", "roar_stun"))
	if _flag(h, "ringRoar"):
		f.knock(e, h.x, h.y, _n(f, "ringdao", "roar_push"))


# Wind Step cuts every foe along its path (once per dash) and lights a ring if any was cut.
static func _ring_dash(f: Fight, h: FightHero) -> void:
	var w: WeaponState = h.ws.get("ringdao")
	var lv: int = h.armory.weapons["ringdao"]
	var dmg: float = ring_dmg(f, h, lv) * _n(f, "ringdao", "dash_mul")
	var n: int = 0
	for e: Foe in in_line(f, h.x, h.y, DetMathV8.atan2_v8(h.dy, h.dx), _n(f, "ringdao", "dash_len"), _n(f, "ringdao", "dash_width")):
		if not cooled(f, e, "ringDash", _n(f, "ringdao", "dash_cd")):
			continue
		n += 1
		hit(f, h, e, dmg, "ringdao")
	if n > 0 and w != null:
		w.rings = mini(int(_n(f, "ringdao", "most")), w.rings + 1)
