extends SceneTree
func _init() -> void:
	var a: float = 1.9999999999999998
	var m: float = 9007199254740991.0
	var mi: float = 9007199254740991
	print("literal 1.9999999999999998 == 2.0: ", a == 2.0, "   literal 9007199254740991.0 == int literal as float: ", m == mi, "  (", int(m), " vs ", int(mi), ")")
	print("LIT DONE")
	quit()
