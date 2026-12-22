class_name FoeAi
extends RefCounted
## How each kind of foe moves and attacks (FoeKind.ai_id), and the six masters' moves. Numbers: masters.json.
## The JavaScript original is runAi and runBossMoves in src/fight/game.js.
## Wardens hold an encirclement's ring while the event runs (StageEvents), else chase; the Jade Thief runs from the
## nearest hero, weaving (numbers: events.json, thief), and never hurts by touch.


## Sets up what a kind needs when it enters.
static func on_spawn(f: Fight, e: Foe) -> void:
	match e.kind.ai_id:
		FightData.Ai.ARCHER:
			e.cd = FightData.num(f.data.archer, "first") + f.rng.next() * FightData.num(f.data.archer, "first_spread")
		FightData.Ai.THIEF:
			var g: Dictionary = f.data.events["thief"]
			e.seed = f.rng.next() * FightData.num(g, "seed")
		FightData.Ai.RIVAL:
			e.phase = Foe.Duel.CHASE
			e.phase_t = FightData.num(f.data.rival, "first_chase")
		FightData.Ai.MASTER:
			var list: Array[Dictionary] = f.data.masters
			e.spec = list[f.look] if f.look < list.size() else list[0]
			e.charge = FightData.num(f.data.master, "charge_every")
			e.cast = FightData.num(e.spec, "every") * FightData.num(f.data.master, "first_cast")


## Touch damage now (a rival's dash hits harder).
static func touch_damage(f: Fight, e: Foe) -> float:
	if e.kind.ai_id == FightData.Ai.RIVAL and e.phase == Foe.Duel.DASH:
		return FightData.num(f.data.rival, "dash_dmg")
	return e.dmg


## One step of a foe's movement. h is the nearest hero, d its distance (never 0), pace 0 when stunned.
static func move(f: Fight, e: Foe, h: FightHero, d: float, pace: float, t: float) -> void:
	match e.kind.ai_id:
		FightData.Ai.ARCHER:
			_archer(f, e, h, d, pace)
		FightData.Ai.RIDER:
			e.x += e.lane_dx * e.speed * pace * f.dt
			e.y += e.lane_dy * e.speed * pace * f.dt
			e.life -= f.dt
			if e.life <= 0.0:
				f.vanish(e)
		FightData.Ai.RIVAL:
			_rival(f, e, h, d, pace)
		FightData.Ai.WARDEN:
			if e.ringed and f.ev != null:
				# Holds formation on the shrinking ring.
				var ring: StageEvent = f.ev
				f.walk_to(e, ring.cx + DetMathV8.cos_v8(e.ring_a) * ring.ring_r, ring.cy + DetMathV8.sin_v8(e.ring_a) * ring.ring_r,
					maxf(e.speed, FightData.num(ring.def, "walk_least")) * pace)
			else:
				f.walk_to(e, h.x, h.y, e.speed * pace)
		FightData.Ai.THIEF:
			_thief(f, e, h, d, pace, t)
		FightData.Ai.MASTER:
			_master(f, e, h, d, pace)
		_:
			f.walk_to(e, h.x, h.y, e.speed * pace)


## Archers keep their distance and loose arrows.
static func _archer(f: Fight, e: Foe, h: FightHero, d: float, pace: float) -> void:
	var g: Dictionary = f.data.archer
	var dir: float = 0.0
	if d > FightData.num(g, "far"):
		dir = 1.0
	elif d < FightData.num(g, "near"):
		dir = -FightData.num(g, "back")
	e.x += (h.x - e.x) / d * e.speed * dir * pace * f.dt
	e.y += (h.y - e.y) / d * e.speed * dir * pace * f.dt
	if pace > 0.0:
		e.cd -= f.dt
		if e.cd <= 0.0 and d < FightData.num(g, "range"):
			e.cd = FightData.num(g, "every")
			var dmg: float = FightData.num(g, "elite_dmg" if e.elite else "dmg") * f.world.get_stat("foe_dmg")
			f.arm_attack(f.shoot(e.x, e.y, DetMathV8.atan2_v8(h.y - e.y, h.x - e.x), FightData.num(g, "speed"), dmg, "arrow"), e)


## The Jade Thief runs away from the hero, weaving; far away he slows down to taunt, so he never simply leaves.
static func _thief(f: Fight, e: Foe, h: FightHero, d: float, pace: float, t: float) -> void:
	var g: Dictionary = f.data.events["thief"]
	var away: float = (DetMathV8.atan2_v8(e.y - h.y, e.x - h.x)
		+ DetMathV8.sin_v8(t * FightData.num(g, "wobble") + e.seed) * FightData.num(g, "weave"))
	var speed: float = (FightData.num(g, "slow") if d > FightData.num(g, "far")
		else minf(h.stats.get_stat("speed") * FightData.num(g, "hero"), e.speed)) * pace
	e.x += DetMathV8.cos_v8(away) * speed * f.dt
	e.y += DetMathV8.sin_v8(away) * speed * f.dt


## A rival duels: chases, stops to aim, dashes in a straight line, rests. A stun breaks the dash.
static func _rival(f: Fight, e: Foe, h: FightHero, d: float, pace: float) -> void:
	var g: Dictionary = f.data.rival
	# A rival by the paced stage's rule chases faster for every second he lives, with no cap.
	if e.grow > 0.0:
		e.speed = e.base_speed * (1.0 + e.grow * (f.time() - e.born))
	if pace > 0.0:
		e.phase_t -= f.dt
	match e.phase:
		Foe.Duel.CHASE:
			var v: float = e.speed * pace
			var reach: float = v * f.dt
			var step: float = f.terrain.sweep_step()
			if e.grow > 0.0 and f.terrain.on and step > 0.0 and reach > step:
				# A rule rival grown fast: his step is cut into pieces no longer than the hero's sweep, each pushed out
				# of the solids, so he never passes through one (other foes never come here).
				var n: int = int(ceilf(reach / step))
				for k: int in n:
					f.walk_to(e, h.x, h.y, v / n)
					f.terrain.push(e.x, e.y, e.r)
					e.x = f.terrain.px
					e.y = f.terrain.py
			else:
				f.walk_to(e, h.x, h.y, v)
			if e.phase_t <= 0.0 and d < FightData.num(g, "aim_within"):
				e.phase = Foe.Duel.AIM
				e.phase_t = FightData.num(g, "aim")
				e.aim_x = (h.x - e.x) / d
				e.aim_y = (h.y - e.y) / d
		Foe.Duel.AIM:
			if e.phase_t <= 0.0:
				e.phase = Foe.Duel.DASH
				e.phase_t = FightData.num(g, "dash")
		Foe.Duel.DASH:
			if pace == 0.0:
				e.phase = Foe.Duel.REST
				e.phase_t = FightData.num(g, "rest")
				return
			var v: float = FightData.num(g, "dash_speed") * pace * f.dt
			e.x += e.aim_x * v
			e.y += e.aim_y * v
			if e.phase_t <= 0.0:
				e.phase = Foe.Duel.REST
				e.phase_t = FightData.num(g, "rest")
		_:
			if e.phase_t <= 0.0:
				e.phase = Foe.Duel.CHASE
				e.phase_t = FightData.num(g, "chase") + f.rng.next()


## A master walks, catches up fast when far, charges every few seconds, and between charges winds up its stage's
## move (standing still), then lets it go.
static func _master(f: Fight, e: Foe, h: FightHero, d: float, pace: float) -> void:
	var g: Dictionary = f.data.master
	var far: float = minf(f.view_w(), f.view_h()) * FightData.num(g, "catch_up_view")
	var walk: float = (h.stats.get_stat("speed") + FightData.num(g, "catch_up_extra") if d > far
		else FightData.num(g, "walk"))
	e.speed = walk * f.stage.speed
	if e.wind > 0.0:
		e.wind -= f.dt
		if e.wind <= 0.0:
			_fire(f, e, h)
			var enrage: float = FightData.num(e.spec, "enrage")
			e.cast = FightData.num(e.spec, "every") * (enrage if e.hp < e.max_hp * 0.5 else 1.0)
		return
	e.charge -= f.dt
	var every: float = FightData.num(g, "charge_every")
	if e.charge <= 0.0:
		e.charge = every
		e.charging = true
		e.cvx = (h.x - e.x) / d
		e.cvy = (h.y - e.y) / d
	if e.charging and e.charge > every - FightData.num(g, "charge_for"):
		var v: float = FightData.num(g, "charge_speed") * pace * f.dt
		e.x += e.cvx * v
		e.y += e.cvy * v
	else:
		f.walk_to(e, h.x, h.y, e.speed * pace)
	e.cast -= f.dt
	if e.cast <= 0.0 and e.charge < FightData.num(g, "cast_until") and e.charge > FightData.num(g, "cast_from"):
		_wind_up(f, e, h)


static func _move_of(f: Fight, e: Foe) -> Dictionary:
	var name: String = e.spec.get("attack", "volley")
	return f.data.moves[name]


static func _wind_up(f: Fight, e: Foe, h: FightHero) -> void:
	var m: Dictionary = _move_of(f, e)
	e.wind = FightData.num(m, "wind")
	e.wind_max = e.wind
	match str(e.spec.get("attack")):
		"volley":
			e.move_a = DetMathV8.atan2_v8(h.y - e.y, h.x - e.x)
		"blink":
			var a: float = f.rng.next() * TAU
			e.move_x = h.x + DetMathV8.cos_v8(a) * FightData.num(m, "dist")
			e.move_y = h.y + DetMathV8.sin_v8(a) * FightData.num(m, "dist")
		"whirl":
			e.move_x = h.x
			e.move_y = h.y
		"cross":
			e.move_a = DetMathV8.atan2_v8(h.y - e.y, h.x - e.x)
			e.move_x = e.x
			e.move_y = e.y
		"cavalry":
			var a: float = DetMathV8.atan2_v8(h.y - e.y, h.x - e.x) + (1.0 if f.rng.next() < 0.5 else -1.0) * PI / 2.0
			var sides: Array[int] = [-2, -1, 1, 2]
			for i: int in range(sides.size() - 1, 0, -1):
				var j: int = int(f.rng.next() * (i + 1))
				var s: int = sides[i]
				sides[i] = sides[j]
				sides[j] = s
			var count: int = int(FightData.num(m, "lanes"))
			if f.peril >= int(FightData.num(m, "lanes_from_peril")):
				count += 1
			var offsets: Array[int] = [0]
			for i: int in count:
				offsets.append(sides[i])
			e.lanes = f.lanes_at(h, a, offsets)
	f._emit("cast", e)


static func _fire(f: Fight, e: Foe, h: FightHero) -> void:
	var m: Dictionary = _move_of(f, e)
	var mul: float = f.world.get_stat("master_dmg") * f.rage_mul(e.boss)
	var dmg: float = FightData.num(m, "dmg") * mul if m.has("dmg") else 0.0
	var name: String = str(e.spec.get("attack"))
	var made: int = f.attacks.size()
	match name:
		"volley":
			var side: int = int(FightData.num(m, "side"))
			for i: int in range(-side, side + 1):
				f.shoot(e.x, e.y, e.move_a + i * FightData.num(m, "spread"), FightData.num(m, "speed"), dmg, "volley")
		"quake":
			var q: Attack = Attack.new()
			q.shape = Attack.Shape.RING
			q.x = e.x
			q.y = e.y
			q.r = e.r
			q.grow = FightData.num(m, "speed")
			q.max_r = FightData.num(m, "max")
			q.band = FightData.num(m, "band")
			q.dmg = dmg
			q.source = name
			f.add_attack(q)
		"blink":
			e.x = e.move_x
			e.y = e.move_y
			e.charging = false
			var n: int = int(FightData.num(m, "n"))
			for i: int in n:
				f.shoot(e.x, e.y, i * TAU / n, FightData.num(m, "speed"), dmg, "blink")
		"whirl":
			var w: Attack = Attack.new()
			w.shape = Attack.Shape.AREA
			w.x = e.move_x
			w.y = e.move_y
			w.r = FightData.num(m, "r")
			w.core = FightData.num(m, "core")
			w.life = FightData.num(m, "life")
			w.pull = FightData.num(m, "pull")
			w.pull_rim = FightData.num(m, "pull_rim")
			w.every = FightData.num(m, "every")
			w.dmg = dmg
			w.source = name
			f.add_attack(w)
		"cross":
			for k: int in 2:
				var c: Attack = Attack.new()
				c.shape = Attack.Shape.SPOKES
				c.x = e.move_x
				c.y = e.move_y
				c.n = int(FightData.num(m, "n"))
				c.angle = e.move_a + k * PI / 4.0
				c.length = FightData.num(m, "len")
				c.width = FightData.num(m, "w")
				c.life = FightData.num(m, "life")
				c.delay = k * FightData.num(m, "then")
				c.dmg = dmg
				c.source = name
				f.add_attack(c)
		"cavalry":
			var pack: int = int(FightData.num(m, "pack")) + floori(f.peril / FightData.num(m, "pack_peril"))
			var lanes: int = floori(e.lanes.size() / 5.0)
			f.make_room(pack * lanes)
			var gap: float = FightData.num(m, "gap")
			var side_off: float = FightData.num(m, "side")
			for l: int in lanes:
				var lx: float = e.lanes[l * 5]
				var ly: float = e.lanes[l * 5 + 1]
				var ldx: float = e.lanes[l * 5 + 2]
				var ldy: float = e.lanes[l * 5 + 3]
				var llen: float = e.lanes[l * 5 + 4]
				for i: int in pack:
					var back: float = i * gap
					var sd: float = side_off if i % 2 == 1 else -side_off
					var r: Foe = f.spawn("rider", false, NAN, false, lx - ldx * back - ldy * sd, ly - ldy * back + ldx * sd)
					if r != null:
						r.ev = true
						r.lane_dx = ldx
						r.lane_dy = ldy
						r.life = (llen + back) / r.speed + 0.5
			e.lanes = PackedFloat64Array()
	# What the move made gets the master's way through a hero's Armor (and the move's own ignoreArmor).
	for i: int in range(made, f.attacks.size()):
		f.arm_attack(f.attacks[i], e, m)
		f.attacks[i].boss = e.boss
	f._emit("fire", e, null, 0.0, name)
