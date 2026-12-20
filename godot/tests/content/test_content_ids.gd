extends PortTest
## The generated constants (godot/core/content/content_ids.gd, written by tools/port/export.cjs): Godot must read each
## as the whole number the exporter wrote. The Node side (tests/godot/expect/content.cjs) reads the same file as text.


func test_constants_are_the_whole_numbers_the_exporter_wrote() -> void:
	var script: Script = ContentIds
	var map: Dictionary = script.get_script_constant_map()
	var names: Array[String] = []
	for k: Variant in map:
		names.append(str(k))
	names.sort()
	var text: String = ""
	for n: String in names:
		ok(typeof(map[n]) == TYPE_INT, "%s is a whole number" % n)
		text += "%s=%s\n" % [n, str(map[n])]
	ok(names.size() > 0, "content_ids.gd holds constants")
	check("ids.count", names.size())
	check("ids.sha256", text.sha256_text())
