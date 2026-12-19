extends PortTest
## Sits one folder down: it must still be run when the folder above is asked for.


func test_fails_on_purpose() -> void:
	ok(false, "reached, and reported")
