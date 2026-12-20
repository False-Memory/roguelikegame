class_name StatusList
extends RefCounted
## Everything that holds a foe for a while (stun, slow, burn, venom...): one list per foe, one way to add a status,
## one way to ask, one clock. The kinds and what a master does with each are in data/fight/statuses.json.
## In the JavaScript game these were loose fields on the foe in two shapes (architecture review, D4).

## kind -> seconds left
var _secs: Dictionary = {}
## kind -> strength (damage a second, stacks, sparks); 0 when the kind has none
var _power: Dictionary = {}
## kind -> "immune" | "double" | "normal" for a master; empty for everyone else
var _rules: Dictionary = {}
## kind -> true for kinds counted down elsewhere (Afflict), which tick() leaves alone
var _own: Dictionary = {}


func _init(master_rules: Dictionary = {}, own_clock: Dictionary = {}) -> void:
	_rules = master_rules
	_own = own_clock


## Sets a status to exactly secs and power (damage over time keeps its own rules for what replaces what).
## A master immune to the kind ignores it. secs at 0 or below ends it.
func put(kind: String, secs: float, power: float = 0.0) -> void:
	if _rules.get(kind, "normal") == "immune":
		return
	if not (secs > 0.0):
		clear(kind)
		return
	_secs[kind] = secs
	_power[kind] = power


## The seconds left, even at 0 or below (a status counted by its own clock ends when it says so).
func left(kind: String) -> float:
	var s: float = _secs.get(kind, 0.0)
	return s


## Strength, whether or not time is left.
func power_raw(kind: String) -> float:
	var p: float = _power.get(kind, 0.0)
	return p


## Adds a status for secs seconds. A status already there keeps the longer time and the stronger power.
## A master immune to the kind ignores it.
func afflict(kind: String, secs: float, power: float = 0.0) -> void:
	if _rules.get(kind, "normal") == "immune" or not (secs > 0.0):
		return
	var had: float = _secs.get(kind, 0.0)
	if secs > had:
		_secs[kind] = secs
	var p: float = _power.get(kind, 0.0)
	if power > p:
		_power[kind] = power


func has(kind: String) -> bool:
	var s: float = _secs.get(kind, 0.0)
	return s > 0.0


func secs(kind: String) -> float:
	var s: float = _secs.get(kind, 0.0)
	return s if s > 0.0 else 0.0


func power(kind: String) -> float:
	if not has(kind):
		return 0.0
	var p: float = _power.get(kind, 0.0)
	return p


func clear(kind: String) -> void:
	_secs.erase(kind)
	_power.erase(kind)


func is_empty() -> bool:
	return _secs.is_empty()


## Counts every status down by dt (twice as fast where the master rule says "double") and drops the ended ones.
func tick(dt: float) -> void:
	if _secs.is_empty():
		return
	for kind: String in _secs.keys():
		if _own.has(kind):
			continue
		var s: float = _secs[kind]
		s -= dt * 2.0 if _rules.get(kind, "normal") == "double" else dt
		if s > 0.0:
			_secs[kind] = s
		else:
			clear(kind)
