class_name HeroCommand
extends RefCounted
## What one player asks their hero to do during one fight step (1/60 s).
## The move direction is stored as whole numbers from -127 to 127 per axis, the way it would travel over the
## network, so the server and every client feed the fight exactly the same values.
## Axes follow the game's world: +x is right, +y is DOWN the screen (towards the camera), as in game.js.

const AXIS_MAX: int = 127

var move_x: int = 0
var move_y: int = 0


static func idle() -> HeroCommand:
	return HeroCommand.new()


## Builds a command from a direction such as a keyboard or stick vector (any length; it is clamped to 1).
static func from_vector(v: Vector2) -> HeroCommand:
	var c: HeroCommand = HeroCommand.new()
	var w: Vector2 = v.limit_length(1.0)
	c.move_x = clampi(roundi(w.x * AXIS_MAX), -AXIS_MAX, AXIS_MAX)
	c.move_y = clampi(roundi(w.y * AXIS_MAX), -AXIS_MAX, AXIS_MAX)
	return c


func is_moving() -> bool:
	return move_x != 0 or move_y != 0
