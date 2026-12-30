class_name Coop
extends RefCounted
## What a fight with 2 to 4 heroes has beyond a fight with one (Fight.coop; null with one hero, so a single-player
## fight runs exactly as before): foes scaled by the number of heroes, the Sworn Bond, and rescuing the fallen.
## Numbers: data/fight/coop.json. Plain rules: no player, page or network in here.

## The state of one hero's bond and rescue, by seat.
class Mate:
	extends RefCounted
	## Seconds too far from every other hero (0: the bond holds), and whether the grace is over.
	var away: float = 0.0
	var broken: bool = false
	## Share of a health point the drain still owes.
	var owed: float = 0.0
	## Seconds of rescue so far, and how often the hero has fallen.
	var help: float = 0.0
	var falls: int = 0
	var down: bool = false
	## The player left: the hero is out of the fight for good and nobody can rescue it.
	var gone: bool = false


var mates: Array[Mate] = []
## The host's setting: whether straying from the others is punished.
var bond_on: bool = true
var master_mul: float = 1.0
## Times as many foes may stand at once, and come in the Swarm; and the most rival duelists standing.
var crowd: float = 1.0
var swarm: float = 1.0
var rivals_most: int = 2
## Times as much qi for every level: the whole party gathers it (Loot.goal_at).
var goal: float = 1.0
var _d: Dictionary = {}
var _bond: Dictionary = {}
var _rescue: Dictionary = {}


static func most(data: FightData) -> int:
	return int(FightData.num(data.coop, "max_heroes"))


## Called once by Fight.begin_coop, after every hero joined and before the first step.
func _init(f: Fight, bond: bool) -> void:
	_d = f.data.coop
	_bond = _d["bond"]
	_rescue = _d["rescue"]
	bond_on = bond
	var n: int = f.heroes.size()
	for i: int in n:
		mates.append(Mate.new())
	master_mul = scale("master_hp", n)
	crowd = scale("crowd", n)
	swarm = scale("swarm", n)
	rivals_most = int(scale("rivals", n))
	goal = scale("goal", n)
	f.world.apply([["foe_hp", "*", scale("foe_hp", n)], ["spawn_rate", "*", scale("spawn_rate", n)],
		["elite_rate", "*", scale("elite_rate", n)], ["foe_dmg", "*", scale("foe_dmg", n)],
		["master_dmg", "*", scale("foe_dmg", n)]], "coop")
	# The opening bandits came before the others joined.
	for e: Foe in f.foes:
		e.hp = JsNum.math_ceil(e.hp * scale("foe_hp", n))
		e.max_hp = e.hp
	# Side by side around the middle.
	var apart: float = FightData.num(_d, "start_apart")
	for i: int in n:
		f.heroes[i].x = (float(i) - float(n - 1) / 2.0) * apart
		f.heroes[i].y = 0.0


func scale(key: String, n: int) -> float:
	var by: Array = (_d["scale"] as Dictionary)[key]
	var v: float = by[clampi(n, 1, by.size()) - 1]
	return v


## The bond of this hero is broken: no healing, harder hits (hurt_mul), and its health drains.
func broken(h: FightHero) -> bool:
	return mates[h.seat].broken


func hurt_mul(h: FightHero) -> float:
	return FightData.num(_bond, "hurt") if mates[h.seat].broken else 1.0


## Seconds of rescue hero h needs this time.
func rescue_secs(h: FightHero) -> float:
	return FightData.num(_rescue, "secs") + FightData.num(_rescue, "secs_more") * float(maxi(0, mates[h.seat].falls - 1))


## The living heroes' middle (the ground's window follows it); the first hero's place when all have fallen.
func middle(f: Fight) -> PackedFloat64Array:
	var x0: float = INF
	var x1: float = -INF
	var y0: float = INF
	var y1: float = -INF
	for h: FightHero in f.heroes:
		if h.alive():
			x0 = minf(x0, h.x)
			x1 = maxf(x1, h.x)
			y0 = minf(y0, h.y)
			y1 = maxf(y1, h.y)
	if x0 == INF:
		return PackedFloat64Array([f.heroes[0].x, f.heroes[0].y])
	return PackedFloat64Array([(x0 + x1) / 2.0, (y0 + y1) / 2.0])


## The hero the next foe enters around: the living ones in turn.
func spawn_hero(f: Fight) -> FightHero:
	var n: int = f.heroes.size()
	for k: int in n:
		var h: FightHero = f.heroes[(f.spawned + k) % n]
		if h.alive():
			return h
	return f.heroes[0]


## Whether a living hero sees (x, y) in its view, margin included: no foe appears there.
func seen(f: Fight, x: float, y: float, margin: float) -> bool:
	for h: FightHero in f.heroes:
		if h.alive() and absf(h.x - x) < f.view_w() / 2.0 + margin and absf(h.y - y) < f.view_h() / 2.0 + margin:
			return true
	return false


## A player left for good: its hero falls and stays down.
func leave(f: Fight, seat: int) -> void:
	var m: Mate = mates[seat]
	if m.gone:
		return
	m.gone = true
	var h: FightHero = f.heroes[seat]
	h.hp = 0.0
	h.lives = 0
	h.hand = []
	h.choices.clear()
	h.want_x = 0.0
	h.want_y = 0.0
	f.tell("left", h)


## Each step, after everything that hurts.
func tick(f: Fight) -> void:
	for h: FightHero in f.heroes:
		var m: Mate = mates[h.seat]
		if m.gone:
			continue
		if not h.alive():
			_fallen(f, h, m)
		elif bond_on:
			_tie(f, h, m)


func _tie(f: Fight, h: FightHero, m: Mate) -> void:
	var near: float = INF
	for o: FightHero in f.heroes:
		if o != h and not mates[o.seat].gone:
			near = minf(near, _dist(h, o))
	# The last player left in the fight has nobody to stay near.
	if near == INF or near <= FightData.num(_bond, "back" if m.away > 0.0 else "reach"):
		if m.broken:
			f.tell("bond_back", h)
		m.away = 0.0
		m.broken = false
		m.owed = 0.0
		return
	if m.away == 0.0:
		f.tell("bond_far", h)
	m.away += f.dt
	var past: float = m.away - FightData.num(_bond, "grace")
	if past <= 0.0:
		return
	if not m.broken:
		m.broken = true
		f.tell("bond_broken", h)
	var rate: float = minf(FightData.num(_bond, "drain_most"), FightData.num(_bond, "drain") + FightData.num(_bond, "drain_more") * past)
	m.owed += rate * h.stats.get_stat("max") * f.dt
	if m.owed >= 1.0:
		var n: float = floorf(m.owed)
		m.owed -= n
		f.drain(h, n, "bond")


func _fallen(f: Fight, h: FightHero, m: Mate) -> void:
	if not m.down:
		m.down = true
		m.falls += 1
		m.help = 0.0
		m.away = 0.0
		m.broken = false
		m.owed = 0.0
		h.falls += 1
		f.tell("fallen", h)
	var by: FightHero = null
	for o: FightHero in f.heroes:
		if o.alive() and _dist(h, o) <= FightData.num(_rescue, "reach"):
			by = o
			break
	if by == null:
		m.help = maxf(0.0, m.help - FightData.num(_rescue, "fade") * f.dt)
		return
	m.help += f.dt
	if m.help < rescue_secs(h):
		return
	m.down = false
	m.help = 0.0
	by.rescues += 1
	h.hp = maxf(1.0, JsNum.math_round(h.stats.get_stat("max") * FightData.num(_rescue, "hp")))
	h.inv = FightData.num(_rescue, "inv")
	f.tell("rescued", h)


static func _dist(a: FightHero, b: FightHero) -> float:
	var dx: float = a.x - b.x
	var dy: float = a.y - b.y
	return sqrt(dx * dx + dy * dy)
