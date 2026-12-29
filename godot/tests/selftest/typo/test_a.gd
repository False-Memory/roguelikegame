extends PortTest
## One good test and one whose name is misspelt. Without the name rule the second would never run and the suite would pass.


func test_fine() -> void:
	ok(true, "fine")


func testmis() -> void:
	ok(false, "never reached, and nothing says so")
