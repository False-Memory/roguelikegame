extends PortTest
## A test inside an inner class is never run: the runner calls the methods of the file's own class only.


func test_fine() -> void:
	ok(true, "fine")


class Inner extends PortTest:
	func test_in() -> void:
		ok(false, "never reached, and nothing says so")
