extends SceneTree
## Runs every res://tests/test_*.gd file (each extends SliceTest) and every test_* method in it.
## Run: Godot --headless --path <slice> --script res://tests/run_all.gd
## (tools/test.sh runs this plus the import and the 300-frame main-scene run, and checks the logs.)
## Last line: "GDSCRIPT TESTS PASSED n" or "GDSCRIPT TESTS FAILED n" followed by the failures.

const TEST_DIR: String = "res://tests"


func _init() -> void:
	var failures: PackedStringArray = PackedStringArray()
	var count: int = 0
	var files: PackedStringArray = DirAccess.get_files_at(TEST_DIR)
	files.sort()
	for f: String in files:
		if not (f.begins_with("test_") and f.ends_with(".gd")):
			continue
		var path: String = TEST_DIR + "/" + f
		var script: GDScript = load(path) as GDScript
		if script == null or not script.can_instantiate():
			failures.append("%s: could not load (parse error?)" % path)
			continue
		var suite: SliceTest = script.new() as SliceTest
		if suite == null:
			failures.append("%s: does not extend SliceTest" % path)
			continue
		for m: Dictionary in script.get_script_method_list():
			var name: String = str(m.get("name", ""))
			if not name.begins_with("test_"):
				continue
			count += 1
			suite.current = f.get_basename() + "." + name
			var before: int = suite.failures.size()
			var t0: int = Time.get_ticks_usec()
			suite.call(name)
			var ms: float = float(Time.get_ticks_usec() - t0) / 1000.0
			print("%s %s (%.1f ms)" % ["ok  " if suite.failures.size() == before else "FAIL", suite.current, ms])
		failures.append_array(suite.failures)
	if count == 0:
		failures.append("no tests found in " + TEST_DIR)
	if failures.is_empty():
		print("GDSCRIPT TESTS PASSED %d" % count)
	else:
		print("GDSCRIPT TESTS FAILED: %d failed checks in %d tests" % [failures.size(), count])
		for line: String in failures:
			print("  - " + line)
	quit(0 if failures.is_empty() else 1)
