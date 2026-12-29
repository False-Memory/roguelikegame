extends PortTest
## Must pass: the folder above holds only a helper script, and that folder must not be reported as a suite without tests.

const Support := preload("res://tests/selftest/supportparent/support_x.gd")


func test_uses_the_helper() -> void:
	eq(Support.two(), 2, "the helper one folder up answers")
