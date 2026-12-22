class_name FightAscent
extends RefCounted
## The Ascent (ascent.js), the endless climb after a trial's master falls, as the fight runs it. Only a fight whose
## account has the rank for it (Fight.ascent_rules) has one. The master's fall goes through gate(): the trial is
## sealed and, after an interlude, the hero is offered the summit (a choice of kind "summit": bank the trial, or
## ascend). Each floor is a wave (wave seconds) and a guardian: Gate Wardens, echoes of rival duelists or the echo of
## a master, in turn. A floor cleared pays a share of the trial's reward into the purse (recorded in pay; the
## account pays it, account/run_bank.gd) and gives shards, stones and pages (its gear is merit, counted when the run is
## banked); then a rest offers gifts (a choice of kind "gift") or a
## descent (Fight.ascent_act "descend"). The climb ends when the hero falls (a win that keeps part of the purse),
## descends or banks at the summit. Floors raise the world's foe health, damage, speed, numbers, elites and storms.
## Gifts are dealt when the rest opens, from the fight's stream; the Spirit of the Peak draws its blessing then.
## Numbers and texts: data/fight/ascent.json.
## The Ascent is now its own mode (start_mode; the owner, 21 December 2026): the climb begins at once in a stage's
## look, from floor 1 or a checkpoint (from: the floors behind it), with no trial, no master and no Tribulation, and
## goes straight from the interlude to the floors. A stage's master no longer opens it (RunBank.start gives open
## false), so gate() never begins a climb in a stage run; its code stays for the climb's own echo masters.

## "" until the master falls; then interlude, summit, wave, guardian, cleared, rest.
var phase: String = ""
## The rank perks: the Ascent is open, gifts per rest, the rest's heal, a gift before floor 1, a revive once.
var open: bool = false
var gifts_n: float = 3.0
var rest_heal: float = 0.0
var start_gift: bool = false
var life_perk: bool = false
## The trial's master fell and the gate opened (the trial is sealed); the climb began at the summit.
var began: bool = false
var on: bool = false
## The climb is the Ascent mode (start_mode), begun after from floors (a checkpoint; 0: floor 1).
var mode: bool = false
var from: int = 0
## The trial as the master fell: {kills, elites, jade (the win's included), time}.
var sealed: Dictionary = {}
## The floor reached, the last floor cleared, the phase's clock.
var n: int = 0
var cleared: int = 0
var t: float = 0.0
## The guardians of the floor (Gate Wardens, echoes) and the master's echo.
var guards: Array[Foe] = []
var echo: Foe = null
## Times each gift was taken; the Jade Abacus's and Chronicle Seal's bonus shares; the floor Borrowed Breath was
## last taken on; the rest is the first one (before floor 1: no descent); the revive perk was used; descended.
var picks: Dictionary = {}
var bonus_j: float = 0.0
var bonus_f: float = 0.0
var breath_at: int = -9
var first_rest: bool = false
var life_used: bool = false
var descended: bool = false
## Per floor cleared: [floor, bonus_j, bonus_f] as it was cleared (the purse is paid from it).
var pay: Array = []
## Per floor climbed this run, in order: {floor, guardian_down} (a floor is cleared when its guardians are down; the
## floor the run ended on, if it was begun and not cleared, is last with guardian_down false). Read by the summary.
var floors_run: Array = []
## When the current floor began (fight seconds); floor_seconds() is the time on it. When the floor's boss came.
var floor_at: float = 0.0
var boss_at: float = 0.0
## The hero's Jade find and hero experience factor at the summit (the trial's reward is fixed there).
var jade_find: float = 0.0
var hero_xp_mul: float = 1.0
## The gifts on offer at the rest (cards).
var offer: Array[Dictionary] = []
## The world changes made by the floor now: world stat -> factor.
var _tune: Dictionary = {}
var _g: Dictionary = {}


func _init(f: Fight) -> void:
	_g = f.data.ascent


func _n(key: String) -> float:
	return FightData.num(_g, key)


## Seconds of a floor's wave before its guardian (the mode's own, longer one; the Ascent after a master: wave).
func wave_secs() -> float:
	return mode_wave(_g) if mode else _n("wave")


## The Ascent mode's wave from the ascent rules (data/fight/ascent.json mode.wave), for the lobby too.
static func mode_wave(g: Dictionary) -> float:
	return FightData.num(g.get("mode", {}) as Dictionary, "wave")


func _text(key: String) -> String:
	return str(_g[key])


func _vow(f: Fight, id: String) -> int:
	return f.vows.degree(id) if f.vows != null else 0


## What the bank reads of the climb (the run summary's "ascent", account/run_bank.gd).
func record() -> Dictionary:
	var r: Dictionary = {"cleared": float(cleared), "at": float(n), "descended": descended, "pay": pay.duplicate(true),
		"jade_find": jade_find, "hero_xp_mul": hero_xp_mul}
	if mode:
		r["mode"] = true
		r["from"] = float(from)
	return r


## The climb's floors for the run's summary, {floor, guardian_down, seconds, boss}: those cleared, then the floor the
## run ended on if it was not cleared. boss: the floor ends with a master (a checkpoint floor), not a floor guardian.
func floors_summary(f: Fight) -> Array:
	var out: Array = floors_run.duplicate(true)
	if on and n > cleared:
		out.append({"floor": float(n), "guardian_down": false, "seconds": floor_seconds(f), "boss": boss_floor(n)})
	return out


## Seconds on the current floor (0 before the first floor begins).
func floor_seconds(f: Fight) -> float:
	return f.time() - floor_at if on else 0.0


## The Ascent mode's damage by time (ascent.json mode.time, the owner, 21 December 2026): a run that has lasted r minutes
## and a floor that has lasted m minutes hurt by (1 + run_k x r) x (1 + floor_a x m + floor_b x m x m). A climb from
## a checkpoint starts at r = 0, so its floors are milder than the same floors at the end of a long climb.
func time_hurt(f: Fight) -> float:
	var tm: Dictionary = (_g.get("mode", {}) as Dictionary).get("time", {})
	var r: float = f.time() / 60.0
	var m: float = floor_seconds(f) / 60.0
	return (1.0 + FightData.num(tm, "run_k") * r) * (1.0 + FightData.num(tm, "floor_a") * m + FightData.num(tm, "floor_b") * m * m)


## Whether the Ascent mode's boss rages (boss_hits rage) instead of taking the floor's time growth.
func boss_rage() -> bool:
	return mode and str((_g.get("mode", {}) as Dictionary).get("boss_hits", "time")) == "rage"


## How often a gift was taken this climb.
func picked(id: String) -> int:
	var k: int = picks.get(id, 0)
	return k


## The world factors of floor k (ascTuneAt): foe health, damage and the master's by powers, the rest by steps up
## to a cap.
func tune_at(k: int) -> Dictionary:
	var out: Dictionary = {}
	var rules: Dictionary = _g["tune"]
	for stat: Variant in rules:
		var r: Dictionary = rules[stat]
		if r.has("pow"):
			out[stat] = Fight._power(FightData.num(r, "pow"), k)
		else:
			out[stat] = minf(FightData.num(r, "max"), 1.0 + FightData.num(r, "step") * k)
	return out


## runWinGate: a fallen master (or echo). Returns true when the run goes on.
func gate(f: Fight, fallen: Foe) -> bool:
	if phase != "":
		if phase == "guardian" and fallen == echo:
			_floor_clear(f)
		return true
	if not open:
		return false
	_begin(f)
	return true


## The Ascent mode: the climb begins now, after from floors (a checkpoint the account has reached; AscentMode).
## The hero gets ascent.json mode's levels for the floors behind it (cards to pick in the interlude); the floors'
## world factors start at the checkpoint's. Called once before the first step, after Fight.ascent_rules.
func start_mode(f: Fight, from_floors: int) -> void:
	mode = true
	open = true
	from = maxi(0, from_floors)
	n = from
	cleared = from
	var m: Dictionary = _g.get("mode", {})
	var tn: Dictionary = tune_at(n)
	for stat: Variant in tn:
		f.world.apply([[stat, "*", tn[stat]]], "ascent")
		_tune[stat] = tn[stat]
	_begin(f)
	f.schedule_full()
	f.ascent_growth(FightData.num(m.get("time", {}) as Dictionary, "hp_secs"))
	f.ev_pool = m.get("events", f.data.events["order"])
	var rules: Dictionary = StageEvents.paced_rules(f)["rivals"]
	f.rivals_on = FightData.num(rules, "ascent") > 0.0
	# The checks' clock, also when the paced stage's events are off (pace.on 0 left it at INF).
	if f.rivals_on and is_inf(f.rival_next):
		f.rival_next = f.time() + FightData.num(rules, "first")
	sealed = {}
	var h: FightHero = f.heroes[0]
	# Two levels for each floor behind the start; at most by_hand of them wait for the player, the rest are taken at
	# once, each a card of the hand the game deals drawn from the fight's seeded stream.
	var levels: int = int(FightData.num(m, "levels") * from)
	var auto: int = maxi(0, levels - int(FightData.num(m, "by_hand")))
	# The choices already waiting (start levels, gifts) are set aside while the automatic ones are taken.
	var waiting: Array[Dictionary] = h.choices.duplicate()
	h.choices.clear()
	for i: int in levels:
		Loot.level_up(f, h)
		if i < auto:
			while not h.choices.is_empty() or not h.hand.is_empty():
				if h.hand.is_empty():
					f.next_choice(0)
				if h.hand.is_empty() or not f.pick(0, floori(f.rng.next() * h.hand.size())):
					h.hand = []
	waiting.append_array(h.choices)
	h.choices = waiting


func _begin(f: Fight) -> void:
	phase = "interlude"
	t = _n("interlude")
	began = true
	f.set_master_at(INF)
	f.master_rage = 0
	sealed = {"kills": float(f.kills), "elites": float(f.elites), "rivals": float(f.rivals), "jade": f.jade + FightData.num(f.data.loot, "win_jade"),
		"time": f.time(), "loot_n": float(f.loot.size())}
	StageEvents.wind_up(f)
	_clear(f)
	for h: FightHero in f.heroes:
		h.inv = maxf(h.inv, _n("inv_begin"))


func _clear(f: Fight) -> void:
	f.clear_field(_n("calm_spawn"), _n("calm_elite"), _n("calm_storm"))


# The hero's choices are all made (the JavaScript game's state 'running').
static func _free(f: Fight) -> bool:
	var h: FightHero = f.heroes[0]
	return h.choices.is_empty() and h.hand.is_empty()


## After the step's own work and the Vows' (the 'tick' listener).
func tick(f: Fight, _now: float) -> void:
	if mode:
		f.hurt_time = time_hurt(f)
		# A boss that rages instead (boss_hits rage) gains one for every rage_every seconds it lives.
		if boss_rage() and echo != null and not echo.dead:
			f.master_rage = floori((f.time() - boss_at) / FightData.num(f.data.rules["pace"] as Dictionary, "rage_every"))
	match phase:
		"interlude":
			t -= f.dt
			if t <= 0.0 and _free(f):
				_clear(f)
				if mode:
					_go(f)
				else:
					_summit(f)
		"wave":
			t += f.dt
			if t >= wave_secs():
				_guardian(f)
		"guardian":
			if not guards.is_empty():
				var left: int = 0
				for e: Foe in guards:
					if not e.dead:
						left += 1
				if left == 0:
					_floor_clear(f)
		"cleared":
			t -= f.dt
			if t <= 0.0 and _free(f):
				_clear(f)
				_rest(f, false)


func _summit(f: Fight) -> void:
	phase = "summit"
	var h: FightHero = f.heroes[0]
	h.choices.append({"kind": "summit", "title": "The master has fallen", "kicker": "The summit path opens",
		"hand": [{"id": "asc-bank", "kind": "ascent", "act": "bank"}, {"id": "asc-ascend", "kind": "ascent", "act": "ascend"}]})


## ascGo: the climb begins (the trial's reward is fixed now; qi is worth less from here).
func _go(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	jade_find = h.stats.get_stat("jade_find")
	var hxm: float = h.stats.get_stat("hero_xp_mul")
	hero_xp_mul = hxm if hxm != 0.0 and not is_nan(hxm) else 1.0
	on = true
	f.world.apply([["qi", "*", _n("qi_climb")]], "ascent")
	if start_gift:
		_rest(f, true)
	else:
		_next_floor(f)


func _next_floor(f: Fight) -> void:
	n += 1
	var tn: Dictionary = tune_at(n)
	for stat: Variant in tn:
		var was: float = _tune.get(stat, 1.0)
		var now: float = tn[stat]
		f.world.apply([[stat, "/", was], [stat, "*", now]], "ascent")
		_tune[stat] = tn[stat]
	phase = "wave"
	t = 0.0
	floor_at = f.time()
	guards = []
	echo = null
	f.ev_slots = PackedFloat64Array([f.time() + _n("event_after")])
	var all_seen: bool = true
	for id: Variant in f.ev_pool:
		if not f.ev_seen.has(id):
			all_seen = false
	if all_seen:
		f.ev_seen = {}
	var texts: Array = _g["floor_texts"]
	var g: int = guardian_kind(n)
	if g == 2 and mode:
		StageEvents.announce(f, str((_g["mode"] as Dictionary)["boss_text"]).replace("{n}", str(n))
			.replace("{name}", str(f.data.masters[f.look % f.data.masters.size()]["name"])))
	else:
		StageEvents.announce(f, str(texts[g]).replace("{n}", str(n)))


## Which guardian floor k ends with: 0 Gate Wardens, 1 echoes of rival duelists, 2 a master. In the Ascent mode a
## master (the look's own) on every boss_every-th floor (the checkpoints) and the between guardians in turn on the
## others; the old climb after a stage's master took the three in turn.
func guardian_kind(k: int) -> int:
	if not mode:
		return (k - 1) % 3
	var m: Dictionary = _g["mode"]
	var every: int = maxi(1, int(FightData.num(m, "boss_every")))
	if k % every == 0:
		return 2
	var between: Array = m["between"]
	@warning_ignore("integer_division")
	var i: int = (k - 1 - (k - 1) / every) % between.size()
	return 0 if str(between[i]) == "wardens" else 1


## Whether floor k ends with a boss (a master), not a floor guardian.
func boss_floor(k: int) -> bool:
	return guardian_kind(k) == 2


func _guardian(f: Fight) -> void:
	var g: int = guardian_kind(n)
	StageEvents.wind_up(f)
	phase = "guardian"
	guards = []
	var h: FightHero = f.heroes[0]
	if g == 0:
		@warning_ignore("integer_division")
		var count: int = mini(int(_n("wardens_most")), int(_n("wardens_least")) + n / int(_n("wardens_per")))
		var off: float = f.rng.next() * TAU
		f.make_room(count)
		var away: float = _n("wardens_away")
		for i: int in count:
			var a: float = off + float(i) / count * TAU
			var e: Foe = f.spawn("guard", true, NAN, false, h.x + DetMathV8.cos_v8(a) * away, h.y + DetMathV8.sin_v8(a) * away)
			if e == null:
				continue
			e.max_hp = e.max_hp * _n("guard_hp")
			e.hp = e.max_hp
			e.ev = true
			if i < count - 1:
				e.loot = "guard"
			guards.append(e)
		StageEvents.announce(f, _text("wardens_text"))
	elif g == 1:
		var count: int = int(_n("echoes_more")) if n >= int(_n("echoes_from")) else int(_n("echoes"))
		var pool: Array[Dictionary] = []
		for v: Variant in f.data.events["rivals"]:
			var r: Dictionary = v
			if int(FightData.num(r, "hero")) != h.index:
				pool.append(r)
		var off: float = f.rng.next() * TAU
		f.make_room(count)
		var away: float = _n("echoes_away")
		var i: int = 0
		while i < count and not pool.is_empty():
			var who: Dictionary = pool.pop_at(int(f.rng.next() * pool.size()))
			var a: float = off + float(i) / count * TAU
			var e: Foe = f.spawn("rival", false, NAN, false, h.x + DetMathV8.cos_v8(a) * away, h.y + DetMathV8.sin_v8(a) * away)
			if e != null:
				e.ev = true
				e.elite = true
				# The floor's guardian: not one of the chasing rivals (their cap of two), an elite for merit.
				e.echo = true
				f.rivals_alive -= 1
				e.name = _text("echo_name").replace("{name}", str(who["name"]))
				e.look = int(FightData.num(who, "hero"))
				e.phase = Foe.Duel.CHASE
				e.phase_t = _n("echo_chase") + i * _n("echo_chase_step")
				e.max_hp = e.max_hp * _n("guard_hp")
				e.hp = e.max_hp
				if i > 0:
					e.loot = "guard"
				guards.append(e)
			i += 1
		StageEvents.announce(f, _text("echoes_text"))
	else:
		var masters: Array[Dictionary] = f.data.masters
		@warning_ignore("integer_division")
		var which: int = f.look % masters.size() if mode else (f.look + n / 3) % masters.size()
		var spec: Dictionary = masters[which]
		f.make_room(3)
		var e: Foe = f.spawn("master", false, f.rng.next() * TAU)
		if e != null:
			e.spec = spec.duplicate()
			e.name = str(spec["name"]) if mode else _text("echo_name").replace("{name}", str(spec["name"]))
			e.look = which
			e.charge = _n("master_charge")
			e.cast = FightData.num(spec, "every") * _n("master_cast")
			e.wind = 0.0
			echo = e
			f.master = e
			f.storm_next = f.time() + _n("master_storm")
			if n >= int(_n("master_guards_from")):
				var turn: float = _n("master_guards_turn")
				var away: float = _n("master_guards_away")
				for a: float in [-turn, turn]:
					var g2: Foe = f.spawn("guard", true, NAN, false, e.x + DetMathV8.cos_v8(a) * away, e.y + DetMathV8.sin_v8(a) * away)
					if g2 != null:
						g2.ev = true
						g2.loot = "guard"
			StageEvents.announce(f, (str((_g["mode"] as Dictionary)["boss_come"]) if mode else _text("echo_text"))
				.replace("{name}", str(spec["name"])))
			boss_at = f.time()
			if f.vows != null:
				f.vows.on_master(e)
	# A guardian the foe cap could not place comes back on the next step.
	if (g < 2 and guards.is_empty()) or (g == 2 and echo == null):
		phase = "wave"
		t = FightData.num(_g.get("mode", {}) as Dictionary, "retry_at") if mode else _n("retry_at")


func _floor_clear(f: Fight) -> void:
	cleared = n
	phase = "cleared"
	t = _n("cleared")
	guards = []
	echo = null
	_clear(f)
	for o: Drop in f.drops:
		o.pull = true
	var h: FightHero = f.heroes[0]
	h.inv = maxf(h.inv, _n("inv_clear"))
	f.heal(h, h.stats.get_stat("max") * maxf(_n("rest_heal_least"), rest_heal))
	# No gear piece: a floor cleared is merit, counted when the run is banked (RunBank.merit_input).
	@warning_ignore("integer_division")
	f.loot.append({"type": "shard", "n": _n("shards") + float(n / int(_n("shards_per"))), "own": true})
	f.stones += int(_n("stones")) + int(_n("stones_per")) * n
	if n % int(_n("page_every")) == 0:
		f.loot.append({"type": "page"})
	pay.append([float(n), bonus_j, bonus_f])
	floors_run.append({"floor": float(n), "guardian_down": true, "seconds": f.time() - floor_at, "boss": boss_floor(n)})
	StageEvents.announce(f, _text("cleared_text").replace("{n}", str(n)))


func _rest(f: Fight, first: bool) -> void:
	phase = "rest"
	first_rest = first
	var h: FightHero = f.heroes[0]
	if not first and not life_used and life_perk and _vow(f, "breath") == 0:
		life_used = true
		h.lives += 1
		StageEvents.announce(f, _text("life_text"))
	offer = _deal(f)
	var hand: Array = []
	for c: Dictionary in offer:
		hand.append(c)
	h.choices.append({"kind": "gift", "title": "The climb begins" if first else "Floor %d cleared" % n,
		"kicker": "A gift for the climb" if first else "Ascent", "hand": hand, "first": first})


func _ok(f: Fight, id: String) -> bool:
	var h: FightHero = f.heroes[0]
	match id:
		"spring":
			return f.world.get_stat("heal") > 0.0 and _vow(f, "bowl") < 2
		"breath":
			return h.lives <= 0 and n - breath_at >= int(_n("breath_gap")) and _vow(f, "breath") == 0
		"wind":
			return h.stats.get_stat("dash_charges") > 0.0 and _vow(f, "pond") < 2
	return true


## ascDeal: gifts taken fewer than 3 times whose condition holds, at random, filled up from the gifts always on
## offer; the Spirit of the Peak draws its shrine blessing now.
func _deal(f: Fight) -> Array[Dictionary]:
	var all: Array = _g["gifts"]
	var pool: Array[String] = []
	for v: Variant in all:
		var id: String = (v as Dictionary)["id"]
		if picked(id) < int(_n("gift_picks")) and _ok(f, id):
			pool.append(id)
	var count: float = gifts_n if gifts_n != 0.0 and not is_nan(gifts_n) else _n("gifts_least")
	var want: int = int(maxf(_n("gifts_least"), minf(_n("gifts_most"), count)))
	var out: Array[String] = []
	while out.size() < want and not pool.is_empty():
		out.append(pool.pop_at(int(f.rng.next() * pool.size())))
	var more: Array[String] = []
	var always: Array = _g["always"]
	for v: Variant in all:
		var id: String = (v as Dictionary)["id"]
		if always.has(id) and not out.has(id):
			more.append(id)
	while out.size() < want and not more.is_empty():
		out.append(more.pop_at(int(f.rng.next() * more.size())))
	var cards: Array[Dictionary] = []
	for id: String in out:
		var card: Dictionary = {"id": "asc-" + id, "kind": "gift", "gift": id, "boon": ""}
		if id == "peak":
			var b: Array[Dictionary] = StageEvents.blessings(f, 1)
			if not b.is_empty():
				card["boon"] = b[0]["boon"]
		cards.append(card)
	return cards


func _gift_def(id: String) -> Dictionary:
	for v: Variant in _g["gifts"]:
		if str((v as Dictionary)["id"]) == id:
			return v
	return {}


## A gift picked at the rest: its stat changes, then what it does beyond them; then the next floor.
func pick_gift(f: Fight, h: FightHero, card: Dictionary) -> bool:
	if phase != "rest":
		return false
	var id: String = card["gift"]
	var def: Dictionary = _gift_def(id)
	var src: String = "ascent:" + id
	if def.has("mods"):
		h.stats.apply(def["mods"] as Array, src)
	match id:
		"spring":
			h.hp = h.stats.get_stat("max")
		"breath":
			h.lives += 1
			breath_at = n
		"leaf":
			for i: int in int(_n("leaf_levels")):
				Loot.level_up(f, h)
		"peak":
			var boon: String = card["boon"]
			if boon != "":
				StageEvents.bless(f, h, boon)
		"iron":
			f.heal(h, _n("iron_heal"))
		"wind":
			if picked(id) == 0:
				h.stats.apply(def["first"] as Array, "ascent:wind first pick")
				h.charges += 1
		"abacus":
			bonus_j += _n("abacus")
		"seal":
			bonus_f += _n("seal")
		"wheel":
			h.rerolls += int(_n("wheel_rerolls"))
			h.banishes += int(_n("wheel_banishes"))
	picks[id] = picked(id) + 1
	offer = []
	_next_floor(f)
	return true


## The summit's and the rest's own buttons: "bank" (at the summit: end as an ordinary victory), "ascend" (at the
## summit), "descend" (at a rest after a floor: end and keep the whole purse). Returns whether it was done.
func act(f: Fight, what: String) -> bool:
	if f.result != "":
		return false
	match what:
		"bank":
			if phase != "summit":
				return false
			_drop_choice(f)
			_finish(f, false)
		"ascend":
			if phase != "summit":
				return false
			_drop_choice(f)
			_go(f)
		"descend":
			if phase != "rest" or first_rest:
				return false
			_drop_choice(f)
			_finish(f, true)
		_:
			return false
	return true


# The summit's or the rest's choice is answered (by a card or by a button): its hand, or its choice still waiting
# in the queue, goes.
func _drop_choice(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	if not h.hand.is_empty() and ["ascent", "gift"].has(str(h.hand[0]["kind"])):
		h.hand = []
	for i: int in range(h.choices.size() - 1, -1, -1):
		if ["summit", "gift"].has(str(h.choices[i]["kind"])):
			h.choices.remove_at(i)


func _finish(f: Fight, descend: bool) -> void:
	if descend:
		descended = true
	phase = ""
	var h: FightHero = f.heroes[0]
	h.hand = []
	h.choices.clear()
	f.end_won()
