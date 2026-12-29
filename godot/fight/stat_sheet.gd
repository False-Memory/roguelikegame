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


func _init(base: Dictionary = {}) -> void:
	for k: String in base:
		var v: Variant = base[k]
		if v is float:
			values[k] = v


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
		values[stat] = values[str(value)]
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
	match op:
		"+":
			values[stat] = cur + n
		"=":
			values[stat] = n
		"*", "/", "min", "max":
			if not has:
				push_error("StatSheet: %s on missing stat %s" % [op, stat])
				return false
			if op == "*":
				values[stat] = cur * n
			elif op == "/":
				values[stat] = cur / n
			elif op == "min":
				values[stat] = n if n < cur else cur
			else:
				values[stat] = n if n > cur else cur
		_:
			push_error("StatSheet: unknown op " + op)
			return false
	return true
