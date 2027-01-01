class_name StatSheet
extends RefCounted
## One stat sheet: numbers by name, named flags, and a record of every change with its source.
## A change is a list of modifiers [stat, op, value], the same shape as the JavaScript game's statApply
## (src/shared/stats.js), so gear, the Chart, ranks, talents, passives, vows, the Ascent and events all speak one way.
## Ops: "+" (a missing stat counts as 0), "*", "/", "=", "min", "max", "copy" (value is another stat's name),
## "flag" (value is the flag's name; stat is ignored).

var values: Dictionary = {}
var flags: Dictionary = {}
## Every change: {stat, op, value, source}
var history: Array[Dictionary] = []
## Cached hot stats updated on every write via _init(), _op(), or set_stat().
var crit: float = 0.0
var dmg_mul: float = 0.0
var crit_dmg: float = 0.0
var armor_pen: float = 0.0
var hero_dmg: float = 0.0
var foe_dmg: float = 0.0
var master_dmg: float = 0.0
var pickup: float = 0.0
var haste: float = 0.0
var speed: float = 0.0
var damage: float = 0.0
var area: float = 0.0


func _init(base: Dictionary = {}) -> void:
	for k: String in base:
		var v: Variant = base[k]
		if v is float:
			var fv: float = v
			values[k] = fv
			_cache(k, fv)


func _cache(stat: String, v: float) -> void:
	match stat:
		"crit": crit = v
		"dmg_mul": dmg_mul = v
		"crit_dmg": crit_dmg = v
		"armor_pen": armor_pen = v
		"hero_dmg": hero_dmg = v
		"foe_dmg": foe_dmg = v
		"master_dmg": master_dmg = v
		"pickup": pickup = v
		"haste": haste = v
		"speed": speed = v
		"damage": damage = v
		"area": area = v


func set_stat(stat: String, v: float) -> void:
	values[stat] = v
	_cache(stat, v)


func get_stat(stat: String) -> float:
	var v: float = values.get(stat, 0.0)
	return v


func has_flag(flag: String) -> bool:
	return flags.has(flag)


## Applies mods in order and records each with source. Refuses (push_error, nothing changed by that modifier) an
## unknown op, a "*" or "/" on a stat that does not exist, or a value of the wrong kind.
func apply(mods: Array, source: String) -> void:
	for m: Variant in mods:
		var mod: Array = m
		if mod.size() != 3:
			push_error("StatSheet: a modifier is [stat, op, value], got " + str(mod))
			continue
		var stat: String = mod[0]
		var op: String = mod[1]
		var value: Variant = mod[2]
		if _op(stat, op, value):
			history.append({"stat": stat, "op": op, "value": value, "source": source})


## The changes made to one stat, in order.
func trace(stat: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for h: Dictionary in history:
		if h["stat"] == stat:
			out.append(h)
	return out


func _op(stat: String, op: String, value: Variant) -> bool:
	if op == "flag":
		flags[str(value)] = true
		return true
	if op == "copy":
		if not values.has(str(value)):
			push_error("StatSheet: copy from missing stat " + str(value))
			return false
		var cv: float = values[str(value)]
		values[stat] = cv
		_cache(stat, cv)
		return true
	if not (value is float or value is int):
		push_error("StatSheet: %s %s needs a number" % [stat, op])
		return false
	var n: float
	if value is int:
		var whole: int = value
		n = whole
	else:
		n = value
	var has: bool = values.has(stat)
	var cur: float = values.get(stat, 0.0)
	var out: float = cur
	match op:
		"+":
			out = cur + n
		"=":
			out = n
		"*", "/", "min", "max":
			if not has:
				push_error("StatSheet: %s on missing stat %s" % [op, stat])
				return false
			if op == "*":
				out = cur * n
			elif op == "/":
				out = cur / n
			elif op == "min":
				out = n if n < cur else cur
			else:
				out = n if n > cur else cur
		_:
			push_error("StatSheet: unknown op " + op)
			return false
	values[stat] = out
	_cache(stat, out)
	return true
