class_name RunLog
extends RefCounted
## What the results' graphs show: the run sampled as it was played (damage dealt so far, health) every few seconds of
## fight time, and the moments worth a mark (the master, an awakening, a union, a life spent, a stage event). FightHud
## keeps it: it reads the fight and never writes to it. A long climb keeps at most MAX samples: the
## log then drops every second one and samples half as often.

const FIRST_EVERY: float = 2.0
const MAX: int = 240

var every: float = FIRST_EVERY
var t: PackedFloat64Array = PackedFloat64Array()
var damage: PackedFloat64Array = PackedFloat64Array()
## Health as a share of the most.
var health: PackedFloat64Array = PackedFloat64Array()
## Each {t, name, mark (an icons.json mark) or id (an art's), big (drawn as an icon, else a tick)}.
var marks: Array[Dictionary] = []


func clear() -> void:
	every = FIRST_EVERY
	t.clear()
	damage.clear()
	health.clear()
	marks.clear()


## Takes a sample when it is time for one; last: the run is over, take its final numbers.
func sample(f: Fight, last: bool = false) -> void:
	var now: float = f.time()
	if not t.is_empty() and now < t[t.size() - 1] + (0.05 if last else every):
		return
	var h: FightHero = f.heroes[0]
	t.append(now)
	damage.append(f.damage_total)
	health.append(clampf(h.hp / maxf(h.stats.get_stat("max"), 1.0), 0.0, 1.0))
	if t.size() >= MAX and not last:
		_thin()


func mark(at: float, name: String, icon: Dictionary, big: bool) -> void:
	var m: Dictionary = icon.duplicate()
	m["t"] = at
	m["name"] = name
	m["big"] = big
	marks.append(m)


func _thin() -> void:
	every *= 2.0
	t = _half(t)
	damage = _half(damage)
	health = _half(health)


static func _half(a: PackedFloat64Array) -> PackedFloat64Array:
	var out: PackedFloat64Array = PackedFloat64Array()
	for i: int in range(0, a.size(), 2):
		out.append(a[i])
	return out


## The samples as at most n stretches of the run, each {t0, t1, dps (the average over it), health (the lowest)}.
func stretches(n: int) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var k: int = maxi(1, ceili(float(t.size() - 1) / float(maxi(1, n))))
	var i: int = 0
	while i < t.size() - 1:
		var j: int = mini(i + k, t.size() - 1)
		var low: float = 1.0
		for q: int in range(i + 1, j + 1):
			low = minf(low, health[q])
		out.append({"t0": t[i], "t1": t[j], "dps": (damage[j] - damage[i]) / maxf(t[j] - t[i], 0.001), "health": low})
		i = j
	# A short remainder joins the stretch before it: one blow in the last moment would read as a huge rate.
	if out.size() >= 2:
		var end: Dictionary = out[out.size() - 1]
		var prev: Dictionary = out[out.size() - 2]
		var long: float = AccountNum.f(end["t1"]) - AccountNum.f(end["t0"])
		var before: float = AccountNum.f(prev["t1"]) - AccountNum.f(prev["t0"])
		if long < before * 0.6:
			prev["dps"] = (AccountNum.f(end["dps"]) * long + AccountNum.f(prev["dps"]) * before) / (long + before)
			prev["health"] = minf(AccountNum.f(prev["health"]), AccountNum.f(end["health"]))
			prev["t1"] = end["t1"]
			out.pop_back()
	return out
