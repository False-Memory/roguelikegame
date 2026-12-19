extends PortTest
## Runs, but judges nothing: a suite without one assertion or CHECK line must not pass.


func test_nothing() -> void:
	var a: int = 1 + 1
	a += 1
