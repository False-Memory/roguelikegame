class_name StageEvents
extends RefCounted
## The stage events on the director's timeline: Ambush, Stampede, Encirclement, Jade Thief, Spirit Shrine, Blood
## Moon and Rival Duelist. Static, with the Fight passed in; the event under way is Fight.ev (StageEvent), plain data
## the view reads. The JavaScript original is evTimeline, evDefs, evTick, evPick, evBegin, evFire, evFinish and their
## helpers in src/fight/game.js; the numbers, texts and blessings are in data/fight/events.json.
##
## Each slot of the timeline (by Tribulation) starts an event not seen yet this run, unless the master is due within
## pick_before seconds; an event is announced (warn) for 3 seconds, then runs on its own clock until its rule ends it
## (done) or its time runs out (timeout); the master winds it up (boss) and clears the timeline. calm seconds pass
## after an event before the next slot may start one.
##
## Pictures are the view's: the announcements are events "announce" in Fight.events with the JavaScript text as
## source, the warning, start and end "event_warn", "event_begin" and "event_end" (source: the event's id; the end
## also carries why). More than one hero: lanes, the ring, the spots and the rival's choice follow the first living
## hero (focus); the ring is broken free when every living hero is out of it; the shrine counts any hero in its circle
## and gives each living hero a blessing to choose. The thief's, the shrine's and the rival's spot is moved off the
## terrain's solids when the event is announced and again when it begins (Terrain.free_spot).
##
## A paced stage (Fight.paced, events.json paced.on) has its own timeline instead (Fight.ev_paced): about one event a
## minute from paced.pool, each slot moved by the fight's stream; the Swarm once, at a drawn moment around minutes 3
## to 4; and the rival duelists by their own rule (paced.rivals), not on the timeline. use_js_pace, the Ascent and the
## master's arrival switch these off, so the JavaScript game's events play exactly as before there.


static func _n(f: Fight, key: String) -> float:
	return FightData.num(f.data.events, key)


static func _dn(s: StageEvent, key: String) -> float:
	return FightData.num(s.def, key)


static func _text(s: StageEvent, key: String) -> String:
	return str(s.def.get(key, ""))


## At the start of a fight: the timeline for its Tribulation.
static func start(f: Fight) -> void:
	f.ev = null
	f.ev_seen = {}
	f.ev_calm = 0.0
	f.ev_slots = PackedFloat64Array()
	var pr: Dictionary = paced_rules(f)
	f.ev_paced = f.paced and FightData.num(pr, "on") > 0.0
	f.ev_rolled = false
	f.swarm_at = INF
	f.swarm_came = false
	f.ev_pool = pr["pool"] if f.ev_paced else f.data.events["order"]
	f.rivals_on = f.ev_paced
	f.rival_next = FightData.num(pr["rivals"] as Dictionary, "first") if f.ev_paced else INF
	f.rival_wait = 0.0
	f.rivals_up = []
	f.rivals_came = 0
	var rows: Array = pr.get("timeline", []) if f.ev_paced else f.data.events.get("timeline", [])
	for v: Variant in rows:
		var row: Dictionary = v
		if f.peril >= int(FightData.num(row, "from_peril")):
			var at: Array = row["at"]
			for a: Variant in at:
				var af: float = a
				f.ev_slots.append(af if f.ev_paced else af * f.pace_stretch())
			return


## The paced stage's rules (events.json paced).
static func paced_rules(f: Fight) -> Dictionary:
	return f.data.events.get("paced", _NO_PACED)


# How many times a swarm spot is pushed out of the heroes' circles before it is given up.
const SWARM_PASSES: int = 4

# What paced_rules gives when events.json has no paced part (made once, not at every call).
static var _NO_PACED: Dictionary = {"on": 0.0, "rivals": {}, "pool": []}


# A paced stage's draws, each made as late as it can be, so that a fight's first seconds draw nothing new (and
# use_js_pace, right after Fight.new, finds the stream untouched): the next slot is moved by up to jitter seconds
# either way once the clock reaches the earliest it could come (ev_rolled: the next slot is moved), and the Swarm's
# moment is drawn in [swarm_from, swarm_to] once the clock reaches swarm_from.
static func _roll(f: Fight, t: float) -> void:
	var pr: Dictionary = paced_rules(f)
	if not f.ev_rolled and f.ev_slots.size() > 0:
		var jit: float = FightData.num(pr, "jitter")
		if t >= f.ev_slots[0] - jit:
			f.ev_rolled = true
			f.ev_slots[0] = f.ev_slots[0] + (f.rng.next() * 2.0 - 1.0) * jit
	var lo: float = FightData.num(pr, "swarm_from")
	if is_inf(f.swarm_at) and not f.swarm_came and t >= lo:
		f.swarm_at = lo + f.rng.next() * (FightData.num(pr, "swarm_to") - lo)


## An event is being announced (no elite and no desert wind then).
static func warning(f: Fight) -> bool:
	return f.ev != null and f.ev.phase == "warn"


## The hero the events gather around: the first one alive.
static func focus(f: Fight) -> FightHero:
	if f.coop != null:
		# A party: each event gathers around another living hero.
		for k: int in f.heroes.size():
			var o: FightHero = f.heroes[(f.events_run + k) % f.heroes.size()]
			if o.alive():
				return o
	for h: FightHero in f.heroes:
		if h.alive():
			return h
	return f.heroes[0]


## Each step after the director (evTick).
static func tick(f: Fight, t: float) -> void:
	if f.ev_paced:
		_roll(f, t)
	if f.rivals_on:
		_rivals(f, t)
	var s: StageEvent = f.ev
	if s == null:
		if (f.ev_paced and not f.swarm_came and t >= f.swarm_at and t >= f.ev_calm and f.master == null
				and t < f.master_at() - _n(f, "pick_before")):
			f.swarm_came = true
			begin(f, "swarm")
			return
		if f.ev_slots.size() > 0 and t >= f.ev_slots[0] and t >= f.ev_calm and f.master == null:
			f.ev_slots.remove_at(0)
			f.ev_rolled = false
			if t < f.master_at() - _n(f, "pick_before"):
				var id: String = _pick(f)
				if id != "":
					begin(f, id)
		return
	s.t -= f.dt
	if s.phase == "warn":
		if s.id == "stampede":
			s.lane_t -= f.dt
		if s.t <= 0.0:
			_fire(f, s)
	elif _tick(f, s, t):
		finish(f, s, "done")
	elif s.t <= 0.0:
		finish(f, s, "timeout")


## The master arrives (runSummonBoss): the event under way is wound up and no other will start.
static func wind_up(f: Fight) -> void:
	if f.ev != null:
		finish(f, f.ev, "boss")
	f.ev_slots.clear()
	f.ev_paced = false
	f.swarm_at = INF


# One of the events not seen this run, at random (evPick).
static func _pick(f: Fight) -> String:
	var open: Array[String] = []
	var order: Array = f.ev_pool
	for v: Variant in order:
		var id: String = v
		if not f.ev_seen.has(id):
			open.append(id)
	if open.is_empty():
		return ""
	return open[int(f.rng.next() * open.size())]


## Announces event id now (evBegin): the timeline does it; tests and the Ascent may too.
static func begin(f: Fight, id: String) -> void:
	var s: StageEvent = StageEvent.new()
	s.id = id
	var defs: Dictionary = f.data.events["defs"]
	s.def = defs[id]
	s.phase = "warn"
	s.t = _n(f, "warn")
	s.len = s.t
	f.ev_seen[id] = true
	f.ev = s
	var h: FightHero = focus(f)
	match id:
		"stampede":
			s.lanes = _lanes(f, s, h)
			s.lane_t = _n(f, "warn")
			s.volleys = 0
		"thief":
			_nearby(f, s, h, _dn(s, "away"))
		"shrine":
			var a: float = DetMathV8.atan2_v8(h.dy, h.dx) + (f.rng.next() - 0.5) * _dn(s, "turn")
			s.spot_x = h.x + DetMathV8.cos_v8(a) * _dn(s, "away")
			s.spot_y = h.y + DetMathV8.sin_v8(a) * _dn(s, "away")
			s.hold = 0.0
		"rival":
			var pool: Array[Dictionary] = []
			var rivals: Array = f.data.events["rivals"]
			for v: Variant in rivals:
				var r: Dictionary = v
				if int(FightData.num(r, "hero")) != h.index:
					pool.append(r)
			s.who = pool[int(f.rng.next() * pool.size())]
			var name: String = str(s.who["name"])
			s.text = _text(s, "challenge_text").replace("{name}", name)
			s.desc = _text(s, "duel_desc").replace("{name}", name)
			_nearby(f, s, h, _dn(s, "away"))
	announce(f, s.text if s.text != "" else _text(s, "warn_text"))
	f._emit("event_warn", null, null, 0.0, id)
	# The thief's, the shrine's and the rival's spot never sits inside a solid.
	f.terrain.free_spot(s)


static func _fire(f: Fight, s: StageEvent) -> void:
	s.phase = "active"
	s.t = _dn(s, "dur")
	s.len = s.t
	f.events_run += 1
	var h: FightHero = focus(f)
	var t: float = f.time()
	match s.id:
		"ambush":
			s.size = int(minf(_dn(s, "size_max"), _dn(s, "size") + _dn(s, "size_peril") * f.peril
				+ JsNum.math_round(t / _dn(s, "size_secs"))))
			s.band = []
			s.wave = 0
			s.next = 0.0
		"stampede":
			_volley(f, s, h)
		"encircle":
			s.cx = h.x
			s.cy = h.y
			s.ring_r = _dn(s, "r")
			s.ring = []
			var n: int = int(minf(_dn(s, "n_max"), _dn(s, "n") + f.peril))
			f.make_room(n)
			for i: int in n:
				var a: float = float(i) / n * PI * 2.0
				var e: Foe = f.spawn("warden", false, NAN, false, s.cx + DetMathV8.cos_v8(a) * s.ring_r,
					s.cy + DetMathV8.sin_v8(a) * s.ring_r)
				if e != null:
					e.ev = true
					e.ringed = true
					e.ring_a = a
					s.ring.append(e)
		"thief":
			s.thief = f.spawn("thief", false, NAN, false, s.spot_x, s.spot_y)
			if s.thief != null:
				s.thief.ev = true
		"moon":
			f.moon = true
		"rival":
			s.rival = f.spawn("rival", false, NAN, false, s.spot_x, s.spot_y)
			if s.rival != null:
				s.rival.ev = true
				s.rival.elite = true
				if f.vows != null:
					f.vows.on_rival(s.rival)
		"swarm":
			s.size = int(minf(_dn(s, "size_max"), _dn(s, "size") + _dn(s, "size_peril") * f.peril) * _swarm_mul(f))
			s.band = []
			s.wave = 0
			s.next = _dn(s, "pulse")
			_swarm_wave(f, s, int(_dn(s, "burst") * _swarm_mul(f)))
	f._emit("event_begin", null, null, 0.0, s.id)
	f.terrain.free_spot(s)


# The event's own rule each step while active; true when it is resolved early.
static func _tick(f: Fight, s: StageEvent, t: float) -> bool:
	match s.id:
		"ambush":
			var waves: int = int(_dn(s, "waves"))
			if s.wave < waves:
				s.next -= f.dt
				if s.next <= 0.0:
					_ambush_wave(f, s, t)
					s.wave += 1
					s.next = _dn(s, "wave_gap")
			if s.wave < waves:
				return false
			var left: int = 0
			for e: Foe in s.band:
				if not e.dead:
					left += 1
			return left <= s.size * _dn(s, "left")
		"stampede":
			if not s.lanes.is_empty():
				s.lane_t -= f.dt
				if s.lane_t <= 0.0:
					_volley(f, s, focus(f))
			return false
		"encircle":
			s.ring_r = maxf(_dn(s, "least"), s.ring_r - _dn(s, "shrink") * f.dt)
			var all_down: bool = true
			for e: Foe in s.ring:
				if not e.dead:
					all_down = false
					break
			if all_down:
				announce(f, _text(s, "all_text"))
				f.jade += _dn(s, "jade_all")
				return true
			var out: float = s.ring_r + _dn(s, "free")
			var free: bool = true
			for h: FightHero in f.heroes:
				if h.alive():
					var dx: float = h.x - s.cx
					var dy: float = h.y - s.cy
					if not (sqrt(dx * dx + dy * dy) > out):
						free = false
						break
			if free:
				announce(f, _text(s, "free_text"))
				f.jade += _dn(s, "jade_free")
				return true
			return false
		"thief":
			if s.thief == null:
				return true
			if s.thief.dead:
				announce(f, _text(s, "caught_text"))
				return true
			return false
		"shrine":
			var r: float = _dn(s, "r")
			var inside: bool = false
			for h: FightHero in f.heroes:
				if h.alive():
					var dx: float = h.x - s.spot_x
					var dy: float = h.y - s.spot_y
					if sqrt(dx * dx + dy * dy) < r:
						inside = true
						break
			s.hold = s.hold + f.dt if inside else maxf(0.0, s.hold - f.dt * _dn(s, "fade"))
			if s.hold < _dn(s, "hold"):
				return false
			announce(f, _text(s, "done_text"))
			for h: FightHero in f.heroes:
				if h.alive():
					Loot.queue_choice(f, h, "blessing")
					var c: Dictionary = h.choices.back()
					c["hand"] = blessings(f, int(_dn(s, "blessings")))
			return true
		"rival":
			if s.rival == null:
				return true
			if s.rival.dead:
				announce(f, _text(s, "beaten_text").replace("{name}", str(s.who["name"])))
				return true
			return false
		"swarm":
			s.next -= f.dt
			if s.next <= 0.0:
				s.next += _dn(s, "pulse")
				var up: Array[Foe] = []
				for e: Foe in s.band:
					if not e.dead:
						up.append(e)
				s.band = up
				var room: int = mini(int(_dn(s, "per_pulse") * _swarm_mul(f)),
					int(_dn(s, "hold") * (f.coop.crowd if f.coop != null else 1.0)) - s.band.size())
				if room > 0:
					_swarm_wave(f, s, room)
			if s.wave < s.size:
				return false
			for e: Foe in s.band:
				if not e.dead:
					return false
			return true
	return false


## Ends the event: its own clean-up, then calm seconds before the next may start (evFinish).
static func finish(f: Fight, s: StageEvent, why: String) -> void:
	s.why = why
	match s.id:
		"ambush":
			for e: Foe in s.band:
				e.ev = false
			if why == "done":
				announce(f, _text(s, "done_text"))
				f.jade += _dn(s, "jade")
		"encircle":
			for e: Foe in s.ring:
				e.ringed = false
				e.ev = false
		"thief":
			if why != "done" and s.thief != null and not s.thief.dead:
				f.vanish(s.thief)
				announce(f, _text(s, "gone_text"))
		"shrine":
			if why == "timeout":
				announce(f, _text(s, "gone_text"))
		"moon":
			f.moon = false
			if why != "boss":
				announce(f, _text(s, "gone_text"))
		"rival":
			if why != "done" and s.rival != null and not s.rival.dead:
				f.vanish(s.rival)
				announce(f, _text(s, "gone_text").replace("{name}", str(s.who["name"])))
		"swarm":
			# Those still standing stay as ordinary foes (with their speed and damage).
			for e: Foe in s.band:
				e.ev = false
			if why == "done":
				announce(f, _text(s, "done_text"))
				f.jade += _dn(s, "jade")
			elif why == "timeout":
				announce(f, _text(s, "gone_text"))
	f.ev = null
	f.ev_calm = f.time() + _n(f, "calm")
	f._emit("event_end", null, null, 0.0, s.id)
	var said: Dictionary = f.events.back()
	said["why"] = why


## A line for the HUD's notice (the JavaScript game's announce).
static func announce(f: Fight, text: String) -> void:
	f._emit("announce", null, null, 0.0, text)


# A spot d from the hero in a random direction (evNearby).
static func _nearby(f: Fight, s: StageEvent, h: FightHero, d: float) -> void:
	var a: float = f.rng.next() * TAU
	s.spot_x = h.x + DetMathV8.cos_v8(a) * d
	s.spot_y = h.y + DetMathV8.sin_v8(a) * d


# How many times as many a party's Swarm brings.
static func _swarm_mul(f: Fight) -> float:
	return f.coop.swarm if f.coop != null else 1.0


# n more of the Swarm (at most what is left of its size), evenly round a full ring about the focus hero from a
# random start, ring to ring + spread away; a spot within safe of a living hero is pushed out to safe from him.
static func _swarm_wave(f: Fight, s: StageEvent, n: int) -> void:
	n = mini(n, s.size - s.wave)
	if n <= 0:
		return
	var h: FightHero = focus(f)
	var ring: float = _dn(s, "ring")
	var spread: float = _dn(s, "spread")
	var safe: float = _dn(s, "safe")
	var kinds: Array = s.def["kinds"]
	var k_bandit: float = kinds[0]
	var k_scout: float = kinds[1]
	var elite_p: float = _dn(s, "elite")
	var fast: float = _dn(s, "speed")
	var soft: float = _dn(s, "dmg")
	var off: float = f.rng.next() * TAU
	f.make_room(n)
	for i: int in n:
		var a: float = off + float(i) / n * TAU
		var d: float = ring + f.rng.next() * spread
		var x: float = h.x + DetMathV8.cos_v8(a) * d
		var y: float = h.y + DetMathV8.sin_v8(a) * d
		# Pushed out of every living hero's circle, pass after pass (one hero's push may land it in another's);
		# a spot still inside one after a few passes is skipped (the next pulse tops the swarm up).
		var clear: bool = false
		for pass_i: int in SWARM_PASSES:
			clear = true
			for o: FightHero in f.heroes:
				if not o.alive():
					continue
				var dx: float = x - o.x
				var dy: float = y - o.y
				var od: float = sqrt(dx * dx + dy * dy)
				if od < safe:
					clear = false
					if od == 0.0:
						dx = 1.0
						dy = 0.0
						od = 1.0
					# A hair past the edge, so the spot is outside after rounding.
					x = o.x + dx / od * safe * (1.0 + 1e-9)
					y = o.y + dy / od * safe * (1.0 + 1e-9)
			if clear:
				break
		if not clear:
			continue
		var roll: float = f.rng.next()
		var kind: String = "bandit" if roll < k_bandit else ("scout" if roll < k_bandit + k_scout else "guard")
		var e: Foe = f.spawn(kind, f.rng.next() < elite_p, NAN, false, x, y)
		if e == null:
			return
		e.ev = true
		e.swarm = true
		e.speed *= fast
		e.dmg *= soft
		s.band.append(e)
		s.wave += 1


# The rival duelists by their own rule (paced.rivals): the fallen are let go; while the window is open and fewer
# than alive_max rivals stand the chance rises; a check every few seconds.
static func _rivals(f: Fight, t: float) -> void:
	if not f.rivals_up.is_empty():
		var up: Array[Foe] = []
		for e: Foe in f.rivals_up:
			if not e.dead:
				up.append(e)
			elif not e.gone:
				var defs: Dictionary = f.data.events["defs"]
				announce(f, str((defs["rival"] as Dictionary)["beaten_text"]).replace("{name}", e.name))
		f.rivals_up = up
	var g: Dictionary = paced_rules(f)["rivals"]
	var open: bool = rival_window(f) and f.rivals_alive < rivals_most(f)
	# Paused (not rising) while two stand or the window is shut, so a third never comes the moment one falls.
	if open:
		f.rival_wait += f.dt
	if t < f.rival_next:
		return
	f.rival_next += FightData.num(g, "every")
	if not open or warning(f) or (f.ev != null and f.ev.id == "swarm"):
		return
	if f.rng.next() >= rival_chance(f):
		return
	if f.coop == null:
		rival_comes(f, t)
		return
	# A party: one for each living hero, near that hero, while there is room (rivals_most).
	for h: FightHero in f.heroes:
		if h.alive() and f.rivals_alive < rivals_most(f):
			rival_comes(f, t, h)


## The most rival duelists that may stand at once (a party's: data/fight/coop.json).
static func rivals_most(f: Fight) -> int:
	if f.coop != null:
		return f.coop.rivals_most
	return int(FightData.num(paced_rules(f)["rivals"] as Dictionary, "alive_max"))


## Whether a rival may come now: on a stage before its master, in the Ascent mode in a floor's wave before its
## guardian or boss (never at a rest or an interlude), never in the Ascent after a stage's master.
static func rival_window(f: Fight) -> bool:
	if not f.rivals_on:
		return false
	if f.asc != null and f.asc.phase != "":
		return f.asc.mode and f.asc.phase == "wave"
	return f.master == null


## The chance that a rival comes at a check: base doubled for every doubling seconds it has been rising
## (rival_wait), at most most: base x 2^(rival_wait / doubling), with the project's own exp.
static func rival_chance(f: Fight) -> float:
	var g: Dictionary = paced_rules(f)["rivals"]
	var doublings: float = f.rival_wait / FightData.num(g, "doubling")
	var grow: float = DetMathV8.exp_v8(doublings * (DetMathV8.LN2HI + DetMathV8.LN2LO))
	return minf(FightData.num(g, "most"), FightData.num(g, "base") * grow)


## A rival duelist comes by the rule, alone (not the hero's own, away from the hero, off the solids); his chasing
## speed grows with every second he lives, and the chance starts again from 0. Null when the fight is full.
## at: the hero he comes for (the events' focus when null); in a party no two of the same name stand together.
static func rival_comes(f: Fight, t: float, at: FightHero = null) -> Foe:
	var g: Dictionary = paced_rules(f)["rivals"]
	var h: FightHero = at if at != null else focus(f)
	var pool: Array[Dictionary] = []
	var rivals: Array = f.data.events["rivals"]
	for v: Variant in rivals:
		var r: Dictionary = v
		if int(FightData.num(r, "hero")) != h.index and (at == null or not _stands(f, str(r["name"]))):
			pool.append(r)
	var who: Dictionary = pool[int(f.rng.next() * pool.size())]
	var spot: StageEvent = StageEvent.new()
	spot.id = "rival"
	_nearby(f, spot, h, FightData.num(g, "away"))
	f.terrain.free_spot(spot)
	# Room is made as for an event's foes (the farthest ordinary foe sent away), so a full field does not keep him off.
	f.make_room(1)
	var e: Foe = f.spawn("rival", false, NAN, false, spot.spot_x, spot.spot_y)
	if e == null:
		return null
	e.ev = true
	e.elite = true
	e.name = str(who["name"])
	e.look = int(FightData.num(who, "hero"))
	e.born = t
	e.base_speed = e.speed
	e.grow = FightData.num(g, "speed_per_s")
	if f.vows != null:
		f.vows.on_rival(e)
	f.rivals_up.append(e)
	f.rivals_came += 1
	f.rival_wait = 0.0
	var defs: Dictionary = f.data.events["defs"]
	announce(f, str((defs["rival"] as Dictionary)["challenge_text"]).replace("{name}", e.name))
	return e


# Whether a rival duelist of that name stands.
static func _stands(f: Fight, who: String) -> bool:
	for e: Foe in f.rivals_up:
		if not e.dead and e.name == who:
			return true
	return false


# One wave of the ambush from every side (evAmbushWave): a third of the band (the last wave the rest).
static func _ambush_wave(f: Fight, s: StageEvent, t: float) -> void:
	var waves: int = int(_dn(s, "waves"))
	var each: int = int(JsNum.math_round(float(s.size) / waves))
	var n: int = each if s.wave < waves - 1 else s.size - (waves - 1) * each
	var off: float = f.rng.next() * TAU
	f.make_room(n)
	var guard_after: float = _dn(s, "guard_after")
	var guard: float = _dn(s, "guard")
	var scout: float = _dn(s, "scout")
	var spread: float = _dn(s, "spread")
	for i: int in n:
		var roll: float = f.rng.next()
		var kind: String = "bandit"
		if t > guard_after and roll < guard:
			kind = "guard"
		elif roll < scout:
			kind = "scout"
		var e: Foe = f.spawn(kind, false, off + float(i) / n * PI * 2.0, false, NAN, NAN, spread)
		if e != null:
			e.ev = true
			s.band.append(e)


# Lanes across the view through or beside the hero; a few of the five offsets stay safe (evLanes). The offsets are
# shuffled evenly (as the master's cavalry is: Known shifts).
static func _lanes(f: Fight, s: StageEvent, h: FightHero) -> PackedFloat64Array:
	var a: float = f.rng.next() * TAU
	var offs: Array[int] = []
	var list: Array = s.def["offsets"]
	for v: Variant in list:
		var o: float = v
		offs.append(int(o))
	for i: int in range(offs.size() - 1, 0, -1):
		var j: int = int(f.rng.next() * (i + 1))
		var k: int = offs[i]
		offs[i] = offs[j]
		offs[j] = k
	var count: int = int(_dn(s, "lanes")) + (1 if f.peril >= int(_dn(s, "lanes_peril")) else 0)
	var take: Array[int] = []
	for i: int in count:
		take.append(offs[i])
	return f.lanes_at(h, a, take)


# A pack of riders charges down each marked lane; then the next lanes are marked, three volleys in all (evVolley).
static func _volley(f: Fight, s: StageEvent, h: FightHero) -> void:
	var pack: int = int(_dn(s, "pack")) + floori(f.peril / _dn(s, "pack_peril"))
	var lanes: int = floori(s.lanes.size() / 5.0)
	f.make_room(pack * lanes)
	var gap: float = _dn(s, "gap")
	var side_off: float = _dn(s, "side")
	var linger: float = _dn(s, "linger")
	for l: int in lanes:
		var lx: float = s.lanes[l * 5]
		var ly: float = s.lanes[l * 5 + 1]
		var ldx: float = s.lanes[l * 5 + 2]
		var ldy: float = s.lanes[l * 5 + 3]
		var llen: float = s.lanes[l * 5 + 4]
		for i: int in pack:
			var back: float = i * gap
			var sd: float = side_off if i % 2 == 1 else -side_off
			var e: Foe = f.spawn("rider", false, NAN, false, lx - ldx * back - ldy * sd, ly - ldy * back + ldx * sd)
			if e != null:
				e.ev = true
				e.lane_dx = ldx
				e.lane_dy = ldy
				e.life = (llen + back) / e.speed + linger
	s.volleys += 1
	s.lanes = _lanes(f, s, h) if s.volleys < int(_dn(s, "volleys")) else PackedFloat64Array()
	s.lane_t = _dn(s, "every")


## n different shrine blessings at random, as cards ({id: "bless-" + boon, kind: "blessing", boon}) (evBlessings).
static func blessings(f: Fight, n: int) -> Array[Dictionary]:
	var all: Array = f.data.events["boons"]
	var pool: Array = all.duplicate()
	var out: Array[Dictionary] = []
	while out.size() < n and not pool.is_empty():
		var b: Dictionary = pool.pop_at(int(f.rng.next() * pool.size()))
		out.append({"id": "bless-" + str(b["id"]), "kind": "blessing", "boon": str(b["id"])})
	return out


## A blessing taken: its changes for the rest of the run. hp, charges and lives are the hero's own (a full heal,
## a Wind Step charge, a life); every other line goes to the hero's stat sheet.
static func bless(f: Fight, h: FightHero, boon: String) -> bool:
	var boons: Array = f.data.events["boons"]
	for v: Variant in boons:
		var b: Dictionary = v
		if str(b["id"]) != boon:
			continue
		var mods: Array = b["mods"]
		for m: Variant in mods:
			var mod: Array = m
			var stat: String = mod[0]
			match stat:
				"hp":
					h.hp = h.stats.get_stat(str(mod[2]))
				"charges":
					var add: float = mod[2]
					h.charges += int(add)
				"lives":
					var more: float = mod[2]
					h.lives += int(more)
				_:
					h.stats.apply([mod], "boon:" + boon)
		return true
	return false
