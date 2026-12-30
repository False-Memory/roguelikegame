extends SceneTree
## Run: Godot --headless --path godot --script res://tests/run_all.gd -- <suite> [<suite>...]
## A suite is a folder res://tests/<suite>/ with test_*.gd files (each extends PortTest). A folder inside it is a
## suite of its own: tests/godot/run.cjs lists them, and this script runs exactly the suites it is given.
## "<suite>@<file>.gd" runs one file of a suite, "<suite>@<file>.gd@<test>" one test (
## run.cjs --jobs=<n> runs the files side by side that way).
## In a test file a method is a test (test_*) or a helper (its name starts with "_"). Any other name is refused:
## a misspelt test (testmis) would never run, and nothing would say so.
## Prints FAIL lines, then per suite "PASS <suite> tests=<n> asserts=<n>" or "FAILED <suite> failures=<n>",
## and finally "RUN_ALL done".


## The names of PortTest's own methods (ok, eq, ...): every test file has them, and they are neither tests nor helpers.
var _base_methods: PackedStringArray = PackedStringArray()


func _init() -> void:
	var base: GDScript = load("res://tests/port_test.gd") as GDScript
	for m: Dictionary in base.get_script_method_list():
		_base_methods.append(str(m.get("name", "")))
	var suites: PackedStringArray = OS.get_cmdline_user_args()
	if suites.is_empty():
		print("FAILED (no suite given) failures=1")
	for s: String in suites:
		# Through call(): a script error inside _run_suite then ends that suite only. Called directly it would end
		# _init before quit(), and headless Godot would never exit (measured).
		call("_run_suite", s)
	print("RUN_ALL done")
	quit(0)


func _run_suite(suite: String) -> void:
	var dir: String = "res://tests/" + suite.get_slice("@", 0)
	var one: String = suite.get_slice("@", 2) if suite.get_slice_count("@") > 2 else ""
	var only: String = suite.get_slice("@", 1) if suite.contains("@") else ""
	var failures: PackedStringArray = PackedStringArray()
	var tests: int = 0
	var asserts: int = 0
	var files: PackedStringArray = DirAccess.get_files_at(dir)
	files.sort()
	var found: int = 0
	for f: String in files:
		if not (f.begins_with("test_") and f.ends_with(".gd")) or (only != "" and f != only):
			continue
		found += 1
		var script: GDScript = load(dir + "/" + f) as GDScript
		if script == null or not script.can_instantiate():
			failures.append("%s: test file failed to load" % f)
			continue
		var t: PortTest = script.new() as PortTest
		if t == null:
			failures.append("%s: does not extend PortTest" % f)
			continue
		t.suite = suite.get_slice("@", 0)
		var names: PackedStringArray = PackedStringArray()
		var seen: PackedStringArray = PackedStringArray()
		for m: Dictionary in script.get_script_method_list():
			var n: String = str(m.get("name", ""))
			if seen.has(n):
				continue  # a method that replaces one of its base class is listed once for each
			seen.append(n)
			if n.begins_with("test_"):
				names.append(n)
			elif not (n.begins_with("_") or n.begins_with("@") or n.begins_with("<") or _base_methods.has(n)):
				failures.append("%s: method %s is neither test_* nor a helper starting with _ (it would never run)" % [f, n])
		names.sort()
		if names.is_empty():
			failures.append("%s: no method named test_* (a file that tests nothing)" % f)
		for n: String in names:
			if one != "" and n != one:
				continue
			tests += 1
			t.current = f.get_basename() + "." + n
			var r: Variant = t.call(n)
			# A method that waits (await) hands back its paused state, and the rest of it never runs.
			if r is Object and (r as Object).get_class() == "GDScriptFunctionState":
				failures.append("%s: the method waits (await); a test must run to its end in one call" % t.current)
		asserts += t.asserts
		failures.append_array(t.failures)
	if found == 0:
		failures.append("no test files in " + dir)
	if one != "" and tests != 1:
		failures.append("no test named " + one)
	for line: String in failures:
		print("FAIL %s %s" % [suite, line])
	if failures.is_empty():
		print("PASS %s tests=%d asserts=%d" % [suite, tests, asserts])
	else:
		print("FAILED %s failures=%d" % [suite, failures.size()])
