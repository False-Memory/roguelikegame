class_name InputReader
extends RefCounted
## Turns the keyboard (WASD, arrows) and a gamepad (left stick, d-pad) into one HeroCommand per fight step.
## The key and button bindings are the input actions move_left / move_right / move_up / move_down in project.godot
## (Project Settings > Input Map in the editor). The JS game has no gamepad; its touch stick also moves at full speed.
##
## Demo mode (no hands needed, for screenshots and headless runs): the hero walks a slow figure of eight.
## Turn it on with the command-line argument `-- --demo`, or `?demo=1` in the web page address.

var demo: bool = false


static func demo_requested() -> bool:
	if OS.get_cmdline_user_args().has("--demo"):
		return true
	if OS.has_feature("web"):
		var search: Variant = JavaScriptBridge.eval("window.location.search", true)
		return str(search).contains("demo=1")
	return false


func command_for_step(step_no: int) -> HeroCommand:
	if demo:
		var t: float = float(step_no) / 60.0
		return HeroCommand.from_vector(Vector2(cos(t * 0.8), sin(t * 1.6)))
	return HeroCommand.from_vector(Input.get_vector("move_left", "move_right", "move_up", "move_down"))
