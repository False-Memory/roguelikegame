extends PortTest
## A real run-time script error: Godot logs it and carries on with exit code 0.


@warning_ignore("unsafe_method_access")
func test_missing_method() -> void:
	var v: Variant = 5
	v.no_such_method()
	ok(true, "reached")
