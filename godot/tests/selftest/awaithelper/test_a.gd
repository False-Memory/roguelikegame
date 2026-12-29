extends PortTest
## Calls a helper that waits, without waiting for it: the helper stops for good and the test goes on as if all were well.

signal never


func _helper() -> void:
	await never
	ok(false, "never reached, and nothing says so")


func test_calls_waiting_helper() -> void:
	ok(true, "the test itself runs to its end")
	_helper()
