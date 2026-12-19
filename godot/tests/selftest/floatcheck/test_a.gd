extends PortTest
## A float printed as text loses digits: check() must refuse it.


func test_float_as_text() -> void:
	var x: float = 0.1
	check("x", x)
