class_name FightVows
extends RefCounted
## The Vows in force in a fight (vows.js): what they do while it runs. The run tunes (foe health and damage,
## storms, foe speed, qi, healing, the master's health and damage) and the hero's changes (Still Pond, One Blade,
## Single Breath) are made before the fight by the account (account/vows.gd) and reach it as world and hero
## changes; the master's earlier arrival (Burning Incense) is set here at the start. The rest are hooks the fight
## calls: on_elite (Beggar's Road, Twin Shadows), on_rival (Beggar's Road on the rival's event), on_master
## (Wrathful Master) and tick (Single Breath, Still Pond II, Night Rain, The Hunted). Randomness from the fight's
## stream; numbers and texts from data/fight/vows.json.

## Degree by vow id (1 to 3).
var deg: Dictionary = {}
var pts: float = 0.0
## When the next Night Rain falls.
var rain_t: float = 0.0
## The Hunted: each hunter's foe (null while none is out) and when the next comes; hunters beaten so far.
var hunter: Array[Foe] = []
var hunt_next: PackedFloat64Array = PackedFloat64Array()
var beaten: int = 0
var _twin_busy: bool = false
var _g: Dictionary = {}


## vows.js 'prestart' for the fight: deg {id: degree}, pts the points. Called once before the first step.
func _init(f: Fight, deg_in: Dictionary, pts_in: float) -> void:
	_g = f.data.vows
	for id: Variant in deg_in:
		var d: int = int(AccountNum.f(deg_in[id]))
		if d > 0:
			deg[str(id)] = d
	pts = pts_in
	rain_t = _n("rain_first")
	var inc: int = degree("incense")
	if inc > 0:
		f.set_master_at(minf(f.master_at(), _at("incense_at", inc) * f.pace_stretch()))
	for i: int in degree("hunted"):
		hunter.append(null)
		hunt_next.append(_n("hunt_first"))


func degree(id: String) -> int:
	var d: int = deg.get(id, 0)
	return d


func _n(key: String) -> float:
	return FightData.num(_g, key)


func _at(key: String, d: int) -> float:
	var list: Array = _g[key]
	var v: float = list[d - 1]
	return v


## vows.js 'elite': an elite of Beggar's Road drops no chest; Twin Shadows sends one or two twins with it (no chest).
func on_elite(f: Fight, e: Foe) -> void:
	if _twin_busy:
		return
	if degree("beggar") > 0:
		e.loot = "guard"
	var n: int = degree("twin")
	if n == 0:
		return
	_twin_busy = true
	var away: float = _n("twin_away")
	for i: int in n:
		var a: float = f.rng.next() * TAU
		var t: Foe = f.spawn(e.kind.name, true, NAN, false, e.x + DetMathV8.cos_v8(a) * away, e.y + DetMathV8.sin_v8(a) * away)
		if t != null:
			t.loot = "guard"
	_twin_busy = false


## vows.js 'event' begin: the rival of the rival's event drops no chest under Beggar's Road.
func on_rival(e: Foe) -> void:
	if degree("beggar") > 0:
		e.loot = "guard"


## vows.js 'boss': the Wrathful Master casts more often (I: twice as often below half health; II: 1.7 times as often,
## and more below half).
func on_master(e: Foe) -> void:
	var w: int = degree("wrath")
	if w == 0 or e.spec.is_empty():
		return
	var spec: Dictionary = e.spec.duplicate()
	var cast_by: float = _n("wrath_cast")
	if w == 1:
		spec["enrage"] = _at("wrath_enrage", 1)
	else:
		spec["every"] = FightData.num(spec, "every") / cast_by
		spec["enrage"] = _at("wrath_enrage", 2)
		e.cast /= cast_by
	e.spec = spec


## vows.js 'tick', after the step's own work.
func tick(f: Fight, t: float) -> void:
	if degree("breath") > 0:
		for h: FightHero in f.heroes:
			h.lives = 0
			h.ward = false
			h.ward_source = ""
			if h.stats.get_stat("ward_cd") != 0.0 or h.stats.get_stat("lives") != 0.0:
				h.stats.apply([["ward_cd", "=", 0.0], ["lives", "=", 0.0]], "vow:breath")
	if degree("pond") >= 2:
		for h: FightHero in f.heroes:
			if h.stats.get_stat("dash_charges") > 0.0 or h.charges > 0:
				h.stats.apply([["dash_charges", "=", 0.0]], "vow:pond 2")
				h.charges = 0
	var rain: int = degree("rain")
	if rain > 0 and t >= rain_t:
		rain_t = t + _at("rain_every", rain)
		var a: float = f.rng.next() * TAU
		var turn: float = _n("rain_turn")
		for i: int in [-1, 0, 1]:
			f.spawn(str(_g["rain_kind"]), false, a + i * turn)
	for i: int in hunter.size():
		var e: Foe = hunter[i]
		if e != null:
			if not e.dead:
				continue
			if not e.gone:
				beaten += 1
			hunter[i] = null
			hunt_next[i] = t + _n("hunt_after")
		if t >= hunt_next[i] and f.master == null and _hunt_room(f):
			_hunt(f, i, t)


# Whether a hunter may come now: never in the Ascent mode, and where the paced stage's rival rule runs, only while
# fewer than its alive_max rival duelists stand (he waits for a place; the owner: never more than two chasing). Under
# the JavaScript pace (no rival rule) as before.
static func _hunt_room(f: Fight) -> bool:
	if f.asc != null and f.asc.mode:
		return false
	if not f.rivals_on:
		return true
	var g: Dictionary = StageEvents.paced_rules(f)["rivals"]
	return f.rivals_alive < int(FightData.num(g, "alive_max"))


# vowHunt: a rival duelist (not the hero's own) near the hero, stronger for each hunter beaten.
func _hunt(f: Fight, i: int, t: float) -> void:
	var pool: Array[Dictionary] = []
	var h: FightHero = StageEvents.focus(f)
	for v: Variant in f.data.events["rivals"]:
		var r: Dictionary = v
		if int(FightData.num(r, "hero")) != h.index:
			pool.append(r)
	var who: Dictionary = pool[int(f.rng.next() * pool.size())]
	var a: float = f.rng.next() * TAU
	var away: float = _n("hunt_away")
	var e: Foe = f.spawn("rival", false, NAN, false, h.x + DetMathV8.cos_v8(a) * away, h.y + DetMathV8.sin_v8(a) * away)
	if e == null:
		hunt_next[i] = t + _n("hunt_retry")
		return
	e.ev = true
	e.max_hp = JsNum.math_ceil(e.max_hp * Fight._power(_n("hunt_grow"), beaten))
	e.hp = e.max_hp
	e.elite = true
	e.name = str(who["name"])
	e.look = int(FightData.num(who, "hero"))
	e.phase = Foe.Duel.CHASE
	e.phase_t = _n("hunt_chase")
	e.loot = "guard"
	hunter[i] = e
	StageEvents.announce(f, str(_g["hunt_text"]).replace("{name}", e.name))
