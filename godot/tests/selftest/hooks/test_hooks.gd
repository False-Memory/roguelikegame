extends PortTest
## Self-test of the runner's hooks: the Node side (tests/godot/expect/selftest/hooks.cjs) wrote gen/in.txt before
## this run, and reads gen/out.txt after it.


func test_reads_and_answers() -> void:
	var text: String = FileAccess.get_file_as_string("res://tests/selftest/hooks/gen/in.txt")
	check("lines", text.split("\n").size())
	var f: FileAccess = FileAccess.open("res://tests/selftest/hooks/gen/out.txt", FileAccess.WRITE)
	f.store_string(text.to_upper())
	f.close()
