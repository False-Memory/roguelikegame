extends PortTest
## The one self-test suite that must pass: without it, a runner that fails everything would look healthy.


func test_passes() -> void:
	ok(true, "fine")
	eq(1 + 1, 2, "sum")
	check("answer", 42)
