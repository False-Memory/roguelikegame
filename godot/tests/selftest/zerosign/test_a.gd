extends PortTest
## eq() on two floats compares the bits: a result with the wrong sign of zero is a wrong result.


func test_sign_of_zero() -> void:
	var z: float = 0.0
	var m: float = -z
	eq(m, z, "minus zero is not plus zero")
