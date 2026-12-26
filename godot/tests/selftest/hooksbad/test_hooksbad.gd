extends PortTest
## Self-test: this file does what it is asked, and the Node side (tests/godot/expect/selftest/hooksbad.cjs) refuses
## the answer on purpose. The runner has to fail.


func test_reads_and_answers() -> void:
	var text: String = FileAccess.get_file_as_string("res://tests/selftest/hooksbad/gen/in.txt")
	check("lines", text.split("\n").size())
	var f: FileAccess = FileAccess.open("res://tests/selftest/hooksbad/gen/out.txt", FileAccess.WRITE)
	f.store_string(text.to_upper())
	f.close()
