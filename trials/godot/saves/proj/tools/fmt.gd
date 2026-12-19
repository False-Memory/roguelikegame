extends SceneTree
const SJ := preload("res://save/save_json.gd")

func _init() -> void:
	var src: String = FileAccess.get_file_as_string("res://fix/fmt-in.json")
	var js: String = FileAccess.get_file_as_string("res://fix/fmt-js.json")
	var r: Dictionary = SJ.parse(src)
	var mine: String = SJ.write(r["value"])
	var plain: String = JSON.stringify(JSON.parse_string(src))
	print("JS    : ", js)
	print("MINE  : ", mine)
	print("GODOT : ", plain)
	print("mine == JS: ", mine == js)
	var a: PackedStringArray = js.trim_prefix("[").split(",")
	var b: PackedStringArray = mine.trim_prefix("[").split(",")
	for i: int in mini(a.size(), b.size()):
		if a[i] != b[i]:
			print("  differs at item ", i, ": JS ", a[i], "  mine ", b[i])
	print("trailing comma refused: ", not SJ.parse('{"a":1,}')["ok"], "  plain ok: ", SJ.parse('{"a":[1,2]}')["ok"])
	print("FMT DONE")
	quit()
