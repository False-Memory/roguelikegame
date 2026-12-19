## stress.gd - 300 varied saves (stress.cjs): Godot's restore+write must give today's JS output byte for byte.
## First: node trials/godot/saves/stress.cjs (writes them to trials/godot/out/saves/stress/). Another folder: -- <folder>
extends SceneTree
const SJ := preload("res://save/save_json.gd")
const MP := preload("res://save/meta_port.gd")
var DIR: String = (OS.get_cmdline_user_args()[0] if OS.get_cmdline_user_args().size() > 0 else ProjectSettings.globalize_path("res://").path_join("../../out/saves/stress").simplify_path()) + "/"

func _init() -> void:
	var same: int = 0
	var bad: int = 0
	var t0: int = Time.get_ticks_usec()
	for i: int in 300:
		var inp: String = FileAccess.get_file_as_string(DIR + "in-" + str(i) + ".json")
		var js: String = FileAccess.get_file_as_string(DIR + "js-" + str(i) + ".json")
		var r: Dictionary = SJ.parse(inp)
		var mine: String = SJ.write(MP.restore(r["value"])) if r["ok"] and r["value"] is Dictionary else "PARSE FAIL " + str(r["error"])
		if mine == js:
			same += 1
		else:
			bad += 1
			if bad <= 5:
				var k: int = 0
				while k < mini(mine.length(), js.length()) and mine[k] == js[k]:
					k += 1
				print("case ", i, " differs at ", k, ":\n  godot ", mine.substr(maxi(0, k - 60), 120), "\n  js    ", js.substr(maxi(0, k - 60), 120))
	print("stress: ", same, " byte-identical, ", bad, " different, ", (Time.get_ticks_usec() - t0) / 1000, " ms")
	print("STRESS DONE")
	quit()
