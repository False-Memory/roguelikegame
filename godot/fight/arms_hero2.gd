class_name ArmsHero2
extends RefCounted
## The third group of hero-only weapons (the JavaScript game's src/weapons/artsx2.js): Su Wanqing's Held Chord and
## Dome of Silence, her passive Quiet Mind, and her unions High Mountain, Flowing Water (guqin + chord) and Hall of
## Echoes (guqin + hush), with her movement tracker (the step hook), the start hook and the Wind Step hook. Static,
## with the Fight passed in; Arms runs them (the step hook before each hero's weapons, kits after ArmsHero1's, unions
## after ArmsHero1's, the rebounding waves from its shots, the delayed chords from its delayed strikes) and Fight
## runs the start hook. Numbers in data/fight/weapons.json, groups stillness, chord, hush, duet and echo.
##
## Shifts from the JavaScript game, on purpose: the movement tracker and Quiet Mind's lingering stillness are kept on
## each hero (FightHero.track_*, still, walk_t, walking, dash_at, calm, calm_mul) instead of one global, and Quiet
## Mind's damage changes the hero's dmg_mul in place without a line in the stat history (it is a running multiplier
## that comes and goes many times a run, as p.dmgMul *= want / had in the JavaScript game); a shattering dome's
## random wave turn and a note burst's random aim come from the fight's stream, and the pictures' random spins draw
## nothing; the foes in a blast are gathered first and then struck (as Arms does everywhere); the domes dissolve
## foe shots (Attack, side FOE, shape SHOT) and keep no count of the puffs they would draw (the view's); Hall of
## Echoes' break stops the rebounds of its own hero's waves only. A falling shell or a
## storm burst smashes the dome instead of the hero, with 1.2 s of recovery (intercept_mortar, catch_storm, called
## by Storms); a dome catches for its own hero only, and the catch's moment (block_t, block_x...) is kept on each
## hero so the rest of the volley is caught for 0.25 s.


static func kit(f: Fight, h: FightHero, id: String, w: WeaponState, lv: int, awake: bool) -> bool:
	match id:
		"chord":
			_chord(f, h, w, lv, awake)
		"hush":
			_hush(f, h, w, lv, awake)
		_:
			return false
	return true


static func union(f: Fight, h: FightHero, id: String, w: WeaponState) -> bool:
	match id:
		"duet":
			_duet(f, h, w)
		"echo":
			_echo(f, h, w)
		_:
			return false
	return true


## At the start of a run (the JavaScript game's ax2Init): the tracker starts again.
static func init(h: FightHero) -> void:
	h.track_on = false
	h.dash_at = -9.0
	h.calm = 0.0
	h.calm_mul = 1.0


## Wind Step (the JavaScript game's ax2Dash): when it was used, for the awakened dome and Hall of Echoes.
static func on_dash(f: Fight, h: FightHero) -> void:
	h.dash_at = f.time()


## Each step before the weapons (the JavaScript game's ax2Step): did Su Wanqing really move (faster than move units
## a second, and not a teleport), and for how long has she stood still or moved; Quiet Mind's lingering stillness
## and its damage.
static func tick(f: Fight, h: FightHero) -> void:
	if h.index != 4 or not (f.dt > 0.0):
		return
	if not h.track_on:
		h.track_on = true
		h.track_x = h.x
		h.track_y = h.y
		h.still = 0.0
		h.walk_t = 0.0
		h.walking = false
	var dx: float = h.x - h.track_x
	var dy: float = h.y - h.track_y
	var d: float = sqrt(dx * dx + dy * dy)
	h.track_x = h.x
	h.track_y = h.y
	h.walking = d / f.dt > _n(f, "stillness", "move") and d < _n(f, "stillness", "jump")
	if h.walking:
		h.walk_t += f.dt
		h.still = 0.0
	else:
		h.still += f.dt
		h.walk_t = 0.0
	var lv: int = h.armory.passives.get("calm", 0)
	var still_secs: float = _n(f, "stillness", "still")
	if lv > 0:
		if h.still >= still_secs:
			h.calm = _n(f, "stillness", "linger") * lv
		else:
			h.calm = maxf(0.0, h.calm - f.dt)
	var want: float = 1.0
	if lv > 0 and (h.still >= still_secs or h.calm > 0.0):
		want = 1.0 + _n(f, "stillness", "calm") * lv
	if want != h.calm_mul:
		h.stats.values["dmg_mul"] = h.stats.get_stat("dmg_mul") * (want / h.calm_mul)
		h.calm_mul = want


## "Still" for the guqin's faster play, Still Water and the unions: half a second still, or Quiet Mind lingering.
static func still(f: Fight, h: FightHero) -> bool:
	return h.still >= _n(f, "stillness", "still") or h.calm > 0.0


static func run_later(f: Fight, h: FightHero, kind: int, rec: Dictionary) -> void:
	var x: float = rec["x"]
	var y: float = rec["y"]
	var big: float = rec["r"]
	var dmg: float = rec["dmg"]
	match kind:
		Arms.Later.CHORD_BLAST:
			var push: float = rec["push"]
			var proc: bool = rec["proc"]
			_blast(f, h, x, y, big, dmg, "chord", push, 0.0, proc)
			# The again-ring (procs) or a High Mountain echo (no procs) (the JavaScript game's two chordring looks).
			f.vfx("chordring" if proc else "chordring_echo", h, x, y, big, 0.0, 0.0, 0.0, 0.0, null, {"c": rec.get("c", 1.0)})
		Arms.Later.CHORD_PULL:
			# The pull is toward where she stands now (ax2PullHit reads p when it runs).
			Arms.ground(f, x, y, big, dmg)
			f.vfx("chordring_inv", h, x, y, big)
			for e: Foe in Arms.within(f, x, y, big):
				Arms.hit(f, h, e, dmg, "chord")
				if e.hp > 0.0:
					ArmsHero0._pull(f, e, h.x, h.y, _n(f, "chord", "pull"))


# ---------- helpers ----------

static func _n(f: Fight, id: String, key: String) -> float:
	return Arms._n(f, id, key)


static func _area(h: FightHero) -> float:
	return h.stats.get_stat("area")


static func _count(h: FightHero) -> int:
	return int(h.stats.get_stat("count"))


static func _haste(h: FightHero) -> float:
	return h.haste()


# Every foe within r is struck, then pushed away from (x, y) and stunned for stun seconds (ax2Blast).
static func _blast(f: Fight, h: FightHero, x: float, y: float, r: float, dmg: float, source: String, push: float,
		stun: float, proc: bool = true) -> void:
	Arms.ground(f, x, y, r, dmg)
	for e: Foe in Arms.within(f, x, y, r):
		Arms.hit(f, h, e, dmg, source, -1, proc)
		if e.hp > 0.0:
			f.knock(e, x, y, push)
			if stun > 0.0:
				e.statuses.afflict("stun", stun)


# A dome's tick: damage over time and a slow on every foe inside (ax2Dome).
static func _dome(f: Fight, h: FightHero, x: float, y: float, r: float, dmg: float, source: String, slow: float) -> void:
	for e: Foe in Arms.within(f, x, y, r):
		Arms.hit(f, h, e, dmg, source, 0, false, true)
		if e.hp > 0.0:
			e.statuses.afflict("slow", slow)


# Foe shots inside the dome dissolve (ax2Dissolve).
static func _dissolve(f: Fight, x: float, y: float, r: float, source: String) -> void:
	var r2: float = r * r
	for a: Attack in f.attacks:
		if a.side != Attack.Side.FOE or a.shape != Attack.Shape.SHOT or a.ended or not (a.life > 0.0):
			continue
		var dx: float = a.x - x
		var dy: float = a.y - y
		if dx * dx + dy * dy > r2:
			continue
		a.life = 0.0
		a.dmg = 0.0
		a.ended = true
		f.record_support(source, "Shots dissolved")
		f.vfx("hushpop", null, a.x, a.y)


# Still Water (a flag from outside the fight): standing still heals while a union plays (ax2StillWater).
static func _still_water(f: Fight, h: FightHero) -> void:
	if h.flags.has("qinStill") and h.hp > 0.0 and still(f, h):
		h.hp = minf(h.stats.get_stat("max"), h.hp + f.dt * f.world.get_stat("heal"))


# A sound wave (the guqin's look): grows as it flies and nudges the foes it passes away from the hero.
static func _wave(s: Attack, grow: float, steer: int) -> void:
	s.grow = grow
	s.steer = steer
	s.on_hit = Arms.OnHit.WAVE_PUSH


# ---------- Held Chord ----------

# Charges while she moves; the moment she stops it rings out around her, harder and wider the longer it was held.
static func _chord(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if h.walking:
		w.charge = minf(1.0, w.charge + f.dt * _haste(h) / (_n(f, "chord", "charge3") if lv >= 3 else _n(f, "chord", "charge")))
		return
	if h.still < _n(f, "chord", "still") or w.charge < _n(f, "chord", "least"):
		return
	var c: float = w.charge
	var full: bool = c >= 1.0
	var x: float = h.x
	var y: float = h.y
	w.charge = 0.0
	w.fire = true
	var big: float = (_n(f, "chord", "r") + _n(f, "chord", "r_c") * c) * (_n(f, "chord", "wide3") if lv >= 3 else 1.0) * _area(h)
	var dmg: float = Arms.base(f, h, "chord") * (_n(f, "chord", "lo") + _n(f, "chord", "hi") * c * c) \
		* Arms._step_mul(f, lv, "chord") * (1.0 + _n(f, "chord", "per_count") * _count(h))
	var push: float = _n(f, "chord", "push") + _n(f, "chord", "push_c") * c
	_blast(f, h, x, y, big, dmg, "chord", push, _n(f, "chord", "stun") if full and lv >= 4 else 0.0)
	f.vfx("chordring", h, x, y, big, 0.0, 0.0, 0.0, 0.0, null, {"c": c})
	if full and lv >= 4:
		var again: float = _n(f, "chord", "again")
		Arms.later(f, _n(f, "chord", "again_after"), {"kind": Arms.Later.CHORD_BLAST, "hero": h.seat, "x": x, "y": y,
			"r": big, "dmg": dmg * again, "push": push * again, "proc": true, "c": 0.7})
	# High Mountain: a full chord keeps sounding: four fading echoes, 0.5 s apart.
	if awake and full:
		for i: int in int(_n(f, "chord", "echoes")):
			var m: float = _n(f, "chord", "echo_m") - _n(f, "chord", "echo_fade") * i
			Arms.later(f, _n(f, "chord", "echo_gap") * (i + 1), {"kind": Arms.Later.CHORD_BLAST, "hero": h.seat, "x": x,
				"y": y, "r": big, "dmg": dmg * m, "push": push * m, "proc": false, "c": m})
	# Mountain Echo (three stars): every fourth chord returns as a contracting ring that pulls foes toward her.
	if h.index == 4 and h.stars >= 3:
		w.n += 1
		if w.n % int(_n(f, "chord", "pull_every")) == 0:
			Arms.later(f, _n(f, "chord", "pull_after"), {"kind": Arms.Later.CHORD_PULL, "hero": h.seat, "x": x, "y": y,
				"r": big, "dmg": dmg * _n(f, "chord", "pull_mul")})


# ---------- Dome of Silence ----------

# Grows while she stands; shatters outward when she moves.
static func _hush(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool) -> void:
	if not w.has_pos:
		w.has_pos = true
		w.dome_x = h.x
		w.dome_y = h.y
	if w.brk > 0.0:
		w.brk = maxf(0.0, w.brk - f.dt)
		w.grow = 0.0
		w.dome_r = 0.0
		return
	# Silence Before Thunder: for a moment after Wind Step, moving is ignored (the dome follows her through the step).
	var moving: bool = h.walking and not (awake and f.time() - h.dash_at < _n(f, "hush", "dash_grace"))
	if moving:
		if w.grow > 0.0:
			hush_break(f, h, w, lv, awake)
		w.grow = 0.0
		w.dome_r = 0.0
		return
	w.dome_x = h.x
	w.dome_y = h.y
	w.grow = minf(1.0, w.grow + f.dt * _haste(h) / (_n(f, "hush", "grow3") if lv >= 3 else _n(f, "hush", "grow")))
	w.dome_r = (_n(f, "hush", "r") + _n(f, "hush", "r_r") * w.grow) * (_n(f, "hush", "wide3") if lv >= 3 else 1.0) * _area(h)
	w.dome_k -= f.dt
	if w.dome_k <= 0.0:
		w.dome_k = _n(f, "hush", "every")
		_dome(f, h, w.dome_x, w.dome_y, w.dome_r, Arms.base(f, h, "hush") * _n(f, "hush", "mul") * Arms._step_mul(f, lv, "hush")
			* (_n(f, "hush", "awake_mul") if awake else 1.0), "hush", _n(f, "hush", "slow"))
	_dissolve(f, w.dome_x, w.dome_y, w.dome_r * _n(f, "hush", "dissolve"), "hush")


## The dome shatters (ax2HushBreak): a small one only fades; a grown one blasts outward and, awakened, hurls sound
## waves. smashed: an overhead strike broke it (comes with the storms).
static func hush_break(f: Fight, h: FightHero, w: WeaponState, lv: int, awake: bool, smashed: bool = false,
		at: Dictionary = {}) -> void:
	var r: float = w.grow
	var x: float = w.dome_x
	var y: float = w.dome_y
	var big: float = w.dome_r
	if r < _n(f, "hush", "weak"):
		f.vfx("hushbreak" if smashed else "hushbreak_weak", h, x, y, big * _n(f, "hush", "break_r") if smashed else big, 0.0,
			0.0, 0.0, 0.0, null, at.merged({"smashed": true, "no_waves": true}) if smashed else {})
		if smashed:
			w.fire = true
		return
	var m: float = Arms._step_mul(f, lv, "hush")
	var d: float = Arms.base(f, h, "hush")
	_blast(f, h, x, y, big * _n(f, "hush", "break_r"), d * (_n(f, "hush", "lo") + _n(f, "hush", "hi") * r * r) * m
		* (1.0 + _n(f, "hush", "per_count") * _count(h)), "hush", _n(f, "hush", "push") + _n(f, "hush", "push_r") * r,
		_n(f, "hush", "stun") if lv >= 4 and r >= 1.0 else 0.0)
	f.vfx("hushbreak", h, x, y, big * _n(f, "hush", "break_r"), 0.0, 0.0, 0.0, 0.0, null,
		at.merged({"smashed": true}) if smashed else {})
	w.fire = true
	var echo: bool = false
	if h.index == 4 and h.stars >= 3:
		w.n += 1
		echo = w.n % int(_n(f, "hush", "echo_every")) == 0
	if not awake:
		return
	var n: int = int(_n(f, "hush", "waves")) + _count(h)
	var turn: float = f.rng.next() * TAU
	for i: int in n:
		var s: Attack = Arms.shoot(f, h, x, y, turn + i * TAU / n, _n(f, "hush", "v"),
			_n(f, "hush", "echo_life") if echo else _n(f, "hush", "life"), _n(f, "hush", "wave_r"), d * m, "hush", Arms.ALL, "wave")
		if s == null:
			continue
		s.out = _n(f, "hush", "out")
		s.back_mul = _n(f, "hush", "back_mul")
		_wave(s, _n(f, "hush", "wave_grow"), Arms.Steer.WAVE_ECHO if echo else Arms.Steer.WAVE_GROW)


# ---------- High Mountain, Flowing Water (guqin + chord) ----------

# Notes gather while she walks and all fly when she stops; standing still, waves, and every third a ring.
static func _duet(f: Fight, h: FightHero, w: WeaponState) -> void:
	var hd: float = ArmsUnion._hero_dmg(f, h)
	if h.walking:
		w.notes = minf(_n(f, "duet", "most") + _n(f, "duet", "per_count") * _count(h), w.notes + f.dt * _n(f, "duet", "notes") * _haste(h))
		return
	_still_water(f, h)
	if h.still >= _n(f, "duet", "still") and w.notes >= _n(f, "duet", "least"):
		_duet_burst(f, h, w, hd)
		return
	if not still(f, h) or not Arms._due(f, w):
		return
	var target: Foe = Arms.nearest(f, h.x, h.y, _n(f, "duet", "range"))
	if target == null:
		return
	w.t = _n(f, "duet", "cd") / (_haste(h) * _n(f, "duet", "still_fast"))
	var shots: Array[Attack] = Arms.volley(f, h, h.x, h.y, Arms.angle_to(h.x, h.y, target.x, target.y),
		int(_n(f, "duet", "n")) + _count(h), _n(f, "duet", "gap"), _n(f, "duet", "v"), _n(f, "duet", "life"), _n(f, "duet", "r"),
		hd * _n(f, "duet", "mul"), "duet", Arms.ALL, "wave")
	for s: Attack in shots:
		_wave(s, _n(f, "duet", "grow"), Arms.Steer.WAVE_GROW)
	w.m += 1
	if w.m % int(_n(f, "duet", "rings_every")) == 0:
		Arms._qin_rings(f, h, h.x, h.y, hd * _n(f, "duet", "rings_mul"), "duet")


static func _duet_burst(f: Fight, h: FightHero, w: WeaponState, hd: float) -> void:
	var n: int = int(floorf(w.notes))
	var target: Foe = Arms.nearest(f, h.x, h.y, _n(f, "duet", "burst_range"))
	var gap: float = TAU / n
	var a: float = 0.0
	if target != null:
		gap = minf(_n(f, "duet", "burst_gap"), TAU / n)
		a = Arms.angle_to(h.x, h.y, target.x, target.y)
	else:
		a = f.rng.next() * TAU
	var star: bool = h.index == 4 and h.stars >= 3
	for i: int in n:
		var echo: bool = false
		if star:
			w.wn += 1
			echo = w.wn % int(_n(f, "duet", "echo_every")) == 0
		var off: float = ceilf(i / 2.0) * (1.0 if i % 2 == 1 else -1.0) * gap
		var s: Attack = Arms.shoot(f, h, h.x, h.y, a + off, _n(f, "duet", "burst_v"),
			_n(f, "duet", "echo_life") if echo else _n(f, "duet", "burst_life"), _n(f, "duet", "burst_r"),
			hd * _n(f, "duet", "burst_mul"), "duet", Arms.ALL, "wave")
		if s == null:
			continue
		s.out = _n(f, "duet", "out")
		s.back_mul = _n(f, "duet", "back_mul")
		_wave(s, _n(f, "duet", "burst_grow"), Arms.Steer.WAVE_ECHO if echo else Arms.Steer.WAVE_GROW)
	var big: float = (_n(f, "duet", "blast_r") + _n(f, "duet", "blast_per") * n) * _area(h)
	_blast(f, h, h.x, h.y, big, hd * (1.0 + _n(f, "duet", "blast_add") * n), "duet", _n(f, "duet", "push"),
		_n(f, "duet", "stun") if n >= int(_n(f, "duet", "full")) else 0.0)
	f.vfx("chordring_gold", h, h.x, h.y, big)
	w.notes = 0.0
	w.fire = true


# ---------- Hall of Echoes (guqin + hush) ----------

# A dome that short steps and Wind Step carry along; waves rebound inside it.
static func _echo(f: Fight, h: FightHero, w: WeaponState) -> void:
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var calm: bool = h.calm > 0.0
	if not h.walking:
		w.walk = 0.0
	elif not calm and f.time() - h.dash_at >= _n(f, "echo", "dash_grace"):
		w.walk += f.dt
	w.dome_x = h.x
	w.dome_y = h.y
	if w.brk > 0.0:
		w.brk = maxf(0.0, w.brk - f.dt)
		w.grow = 0.0
		w.walk = 0.0
	elif w.walk > _n(f, "echo", "walk"):
		if w.grow > 0.0:
			echo_break(f, h, w, hd)
		w.grow = 0.0
	elif not h.walking or calm:
		w.grow = minf(1.0, w.grow + f.dt / _n(f, "echo", "grow"))
	w.dome_r = (_n(f, "echo", "r") + _n(f, "echo", "r_r") * w.grow) * _area(h) if w.grow > 0.0 else 0.0
	if w.grow > 0.0:
		w.dome_k -= f.dt
		if w.dome_k <= 0.0:
			w.dome_k = _n(f, "echo", "every")
			_dome(f, h, w.dome_x, w.dome_y, w.dome_r, hd * _n(f, "echo", "mul"), "echo", _n(f, "echo", "slow"))
		_dissolve(f, w.dome_x, w.dome_y, w.dome_r, "echo")
	_still_water(f, h)
	if not Arms._due(f, w):
		return
	var target: Foe = Arms.nearest(f, h.x, h.y, _n(f, "echo", "range"))
	if target == null:
		return
	w.t = _n(f, "echo", "cd") / (_haste(h) * (_n(f, "echo", "still_fast") if still(f, h) else 1.0))
	var bmax: int = int(_n(f, "echo", "bmax"))
	if h.index == 4 and h.stars >= 3:
		w.n += 1
		if w.n % int(_n(f, "echo", "echo_every")) == 0:
			bmax = int(_n(f, "echo", "bmax_star"))
	var shots: Array[Attack] = Arms.volley(f, h, h.x, h.y, Arms.angle_to(h.x, h.y, target.x, target.y),
		int(_n(f, "echo", "n")) + _count(h), _n(f, "echo", "gap"), _n(f, "echo", "v"), _n(f, "echo", "life"),
		_n(f, "echo", "wave_r"), hd * _n(f, "echo", "wave_mul"), "echo", Arms.ALL, "wave")
	for s: Attack in shots:
		_wave(s, _n(f, "echo", "wave_grow"), Arms.Steer.REBOUND)
		s.bn = 0
		s.bmax = bmax


## Hall of Echoes shatters (ax2EchoBreak): a small dome only fades; a grown one blasts, stuns and ends its waves'
## rebounds. smashed: an overhead strike broke it (comes with the storms).
static func echo_break(f: Fight, h: FightHero, w: WeaponState, hd: float, smashed: bool = false,
		at: Dictionary = {}) -> void:
	if w.grow < _n(f, "echo", "weak"):
		f.vfx("hushbreak_big" if smashed else "hushbreak_weak", h, w.dome_x, w.dome_y,
			w.dome_r * _n(f, "hush", "break_r") if smashed else w.dome_r, 0.0, 0.0, 0.0, 0.0, null,
			at.merged({"smashed": true}) if smashed else {})
		if smashed:
			w.fire = true
		return
	_blast(f, h, w.dome_x, w.dome_y, w.dome_r * _n(f, "echo", "break_r"), hd * _n(f, "echo", "break_mul") * w.grow, "echo",
		_n(f, "echo", "push"), _n(f, "echo", "stun"))
	f.vfx("hushbreak_big", h, w.dome_x, w.dome_y, w.dome_r * _n(f, "echo", "break_r"), 0.0, 0.0, 0.0, 0.0, null,
		at.merged({"smashed": true}) if smashed else {})
	var done: int = int(_n(f, "echo", "bounced"))
	for s: Attack in f.hero_shots:
		if s.source == "echo" and s.hero == h.seat:
			s.bn = done
	w.fire = true


## A Hall of Echoes wave (ax2Rebound): widens for its first moments; while the dome stands half grown, a wave leaving
## it turns back inside, up to bmax times, losing a fifth of its damage each time.
static func rebound_steer(f: Fight, s: Attack, h: FightHero) -> void:
	if s.age < _n(f, "echo", "grow_for"):
		s.r += s.grow * f.dt
	var w: WeaponState = h.ws.get("echo")
	if w == null or w.grow < _n(f, "echo", "weak") or s.bn >= s.bmax:
		return
	var dx: float = s.x - w.dome_x
	var dy: float = s.y - w.dome_y
	if dx * dx + dy * dy <= w.dome_r * w.dome_r or dx * DetMathV8.cos_v8(s.a) + dy * DetMathV8.sin_v8(s.a) <= 0.0:
		return
	var n: float = DetMathV8.atan2_v8(dy, dx)
	s.a = 2.0 * n + PI - s.a
	s.hit.clear()
	s.bn += 1
	s.life += _n(f, "echo", "bounce_life")
	s.dmg *= _n(f, "echo", "bounce_mul")
	s.back = true
	f.vfx("echoflash", h, w.dome_x, w.dome_y, w.dome_r, n)


# ---------- the domes and the hazard storms ----------

# The dome that catches shells for h (Hall of Echoes when forged and standing, else the Dome of Silence while it
# stands): its id, or "".
static func _catcher(h: FightHero) -> String:
	if h.armory.fused.has("echo"):
		var e: WeaponState = h.ws.get("echo")
		if e != null and e.grow > 0.0:
			return "echo"
	if h.armory.level("hush") > 0:
		var w: WeaponState = h.ws.get("hush")
		if w != null and w.grow > 0.0:
			return "hush"
	return ""


# A shell smashed the dome: it shatters as when she moves (small: only fades), then recovers for a moment.
static func _smash(f: Fight, h: FightHero, id: String, w: WeaponState, at: Dictionary = {}) -> void:
	f.record_support(id, "Storm blocks")
	if id == "echo":
		echo_break(f, h, w, ArmsUnion._hero_dmg(f, h), true, at)
		w.walk = 0.0
	else:
		hush_break(f, h, w, h.armory.level("hush"), h.armory.awake.has("hush"), true, at)
	w.grow = 0.0
	w.dome_r = 0.0
	var g: Dictionary = f.data.storms["dome"]
	w.brk = FightData.num(g, "recover")


## A falling shell meets h's dome in the air (ax2InterceptMortar): its path this step (from prev_life to its life
## now) is tested at a few points against the dome, a half ellipsoid. A hit smashes the dome and the shell is gone;
## for a moment after, the rest of the volley falling on the dome's footprint is caught too. True when caught.
static func intercept_mortar(f: Fight, h: FightHero, s: Attack, prev_life: float) -> bool:
	var g: Dictionary = f.data.storms["dome"]
	var t: float = f.time()
	var id: String = _catcher(h)
	var w: WeaponState = h.ws[id] if id != "" else null
	if w == null and not (t - h.block_t < FightData.num(g, "window") and h.block_r > 0.0):
		return false
	var cx: float = w.dome_x if w != null else h.block_x
	var cy: float = w.dome_y if w != null else h.block_y
	var r: float = w.dome_r if w != null else h.block_r
	var hh: float = maxf(FightData.num(g, "h_min"), r * FightData.num(g, "h_of_r")) if w != null else h.block_h
	var reach: float = r + FightData.num(g, "reach")
	if absf(s.x - cx) > reach or absf(s.y - cy) > reach:
		return false
	var u0: float = clampf(1.0 - prev_life / s.max_life, 0.0, 1.0)
	var u1: float = clampf(1.0 - s.life / s.max_life, 0.0, 1.0)
	var r_lim: float = r + FightData.num(g, "r_pad")
	var h_lim: float = hh + FightData.num(g, "h_pad")
	var samples: int = int(FightData.num(g, "samples"))
	var met: bool = false
	# Where the shell met the dome (for the picture).
	var ix: float = s.x
	var iy: float = s.y
	var ih: float = 10.0
	for k: int in range(1, samples + 1):
		var p: PackedFloat64Array = Storms.pos(f, s, u0 + (u1 - u0) * (float(k) / samples))
		var dx: float = (p[0] - cx) / r_lim
		var dy: float = (p[1] - cy) / r_lim
		var dh: float = p[2] / h_lim
		if dx * dx + dy * dy + dh * dh <= 1.0:
			met = true
			ix = p[0]
			iy = p[1]
			ih = maxf(10.0, p[2])
			break
	if not met:
		return false
	if w != null:
		h.block_t = t
		h.block_x = cx
		h.block_y = cy
		h.block_r = r
		h.block_h = hh
		_smash(f, h, id, w, {"ix": ix, "iy": iy, "ih": ih})
	f.vfx("mortarcatch", h, ix, iy, maxf(34.0, s.r * 0.68), 0.0, 0.0, 0.0, 0.0, null, {"h": ih, "kind": s.look})
	f._emit("storm_catch", null, h, 0.0, s.look)
	return true


## A shell burst on the ground would hurt h (ax2CatchStorm, after the grace checks): within a moment of a catch it is
## caught too; else a standing dome she is inside (or near its edge) takes it and is smashed. True when caught.
static func catch_storm(f: Fight, h: FightHero, s: Attack) -> bool:
	var g: Dictionary = f.data.storms["dome"]
	var t: float = f.time()
	if t - h.block_t < FightData.num(g, "window"):
		f.vfx("mortarcatch", h, s.x, s.y, maxf(30.0, s.r * 0.55), 0.0, 0.0, 0.0, 0.0, null,
			{"h": 24.0, "kind": s.look, "life": 0.36})
		f._emit("storm_catch", null, h, 0.0, s.look)
		return true
	var id: String = _catcher(h)
	if id == "":
		return false
	var w: WeaponState = h.ws[id]
	var dx: float = h.x - w.dome_x
	var dy: float = h.y - w.dome_y
	var lim: float = w.dome_r + FightData.num(g, "ground_pad")
	if dx * dx + dy * dy > lim * lim:
		return false
	h.block_t = t
	h.block_x = w.dome_x
	h.block_y = w.dome_y
	h.block_r = w.dome_r
	h.block_h = maxf(FightData.num(g, "h_min"), w.dome_r * FightData.num(g, "h_of_r"))
	_smash(f, h, id, w)
	f.vfx("mortarcatch", h, s.x, s.y, maxf(32.0, s.r * 0.6), 0.0, 0.0, 0.0, 0.0, null,
		{"h": maxf(24.0, h.block_h * 0.6), "kind": s.look, "life": 0.38})
	f._emit("storm_catch", null, h, 0.0, s.look)
	return true
