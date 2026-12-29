extends PortTest
## Waits for a signal that never comes: the rest of the method never runs, and Godot says nothing about it.

signal never


func test_waits() -> void:
	ok(true, "before the wait")
	await never
	ok(false, "after the wait: never reached")
