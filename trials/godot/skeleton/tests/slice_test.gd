class_name SliceTest
extends RefCounted
## Base for every test file. A test file is res://tests/test_<topic>.gd, `extends SliceTest`, and has methods named
## test_<what>() -> void that call check()/check_near(). run_all.gd finds and runs them; no add-on is used.

var failures: PackedStringArray = PackedStringArray()
var current: String = ""


func check(ok: bool, message: String) -> void:
	if not ok:
		failures.append("%s: %s" % [current, message])


func check_near(actual: float, expected: float, tolerance: float, message: String) -> void:
	if absf(actual - expected) > tolerance:
		failures.append("%s: %s (got %.6f, expected %.6f +- %.6f)" % [current, message, actual, expected, tolerance])


## A fight with the slice's data, the given seed and hero kinds.
func make_fight(fight_seed: int, kinds: PackedInt32Array) -> Fight:
	return Fight.new(FightData.load_default(), fight_seed, kinds)
