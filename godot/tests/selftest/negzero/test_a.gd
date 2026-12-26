extends PortTest
## Holds a negative-zero literal on purpose: the runner must refuse it before Godot is asked anything.


func test_literal() -> void:
	var z: float = -0.0
	ok(z == 0.0, "the static check has failed the run before this line counts")
