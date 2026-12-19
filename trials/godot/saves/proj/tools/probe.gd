extends SceneTree

func show(label: String, v: Variant) -> void:
	print(label, " | type=", type_string(typeof(v)), " | str=", str(v), " | stringify=", JSON.stringify(v))

func _init() -> void:
	var src: String = FileAccess.get_file_as_string("res://fix/probe-in.json")
	print("src=", src.strip_edges())
	var p: Variant = JSON.parse_string(src)
	show("whole", p)
	var d: Dictionary = p if p is Dictionary else {}
	for k: Variant in d.keys():
		show("key " + str(k), d[k])
	print("int stringify 5: ", JSON.stringify(5))
	print("float stringify 5.0: ", JSON.stringify(5.0))
	print("float stringify 1797529479998.0: ", JSON.stringify(1797529479998.0))
	print("float stringify 1.07: ", JSON.stringify(1.07))
	print("float stringify 0.1+0.2: ", JSON.stringify(0.1 + 0.2))
	print("full precision 1.07: ", JSON.stringify(1.07, "", true, true))
	print("full precision 0.1+0.2: ", JSON.stringify(0.1 + 0.2, "", true, true))
	print("sort_keys default dict: ", JSON.stringify({"z": 1, "a": 2}))
	print("sort_keys false dict: ", JSON.stringify({"z": 1, "a": 2}, "", false))
	print("NaN: ", JSON.stringify(NAN), " INF: ", JSON.stringify(INF))
	var j: JSON = JSON.new()
	var err: Error = j.parse('{"a":1,}')
	print("trailing comma err=", err, " line=", j.get_error_line(), " msg=", j.get_error_message())
	err = j.parse('{bad json')
	print("bad err=", err, " msg=", j.get_error_message())
	print("parse_string bad -> ", JSON.parse_string("{bad"))
	print("dup keys -> ", JSON.parse_string('{"a":1,"a":2}'))
	print("top-level number -> ", JSON.parse_string("5"), " type ", type_string(typeof(JSON.parse_string("5"))))
	print("1e400 -> ", JSON.parse_string("[1e400]"))
	print("ALL PROBE DONE")
	quit()
