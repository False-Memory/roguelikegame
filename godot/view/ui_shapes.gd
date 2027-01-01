class_name UiShapes
extends RefCounted
## Discs, rings and small polygons of the interface collected into one mesh, so that a whole icon (or every petal of
## the lobby) is one drawing command. Each draw_circle is a command of its own and each smoothed draw_arc is three,
## and in the browser the number of commands is what the interface costs. Add the shapes from back to front, then
## flush() inside the control's _draw. Shapes with a picture cannot join: flush before one.

## Sides of a circle.
const SIDES: int = 48
## The soft edge on each side of a ring's line, as wide as the engine's own smoothed lines have it.
const SOFT: float = 1.25

static var _unit: PackedVector2Array = PackedVector2Array()

var points: PackedVector2Array = PackedVector2Array()
var colors: PackedColorArray = PackedColorArray()
var indices: PackedInt32Array = PackedInt32Array()


static func _circle() -> PackedVector2Array:
	if _unit.is_empty():
		for i: int in SIDES:
			_unit.append(Vector2.from_angle(TAU * i / SIDES))
	return _unit


## A filled circle.
func disc(c: Vector2, r: float, col: Color) -> void:
	if r <= 0.0 or col.a <= 0.0:
		return
	var at: int = points.size()
	for u: Vector2 in _circle():
		points.append(c + u * r)
		colors.append(col)
	_fan(at, SIDES)


## A convex polygon.
func convex(pts: PackedVector2Array, col: Color) -> void:
	var at: int = points.size()
	points.append_array(pts)
	for i: int in pts.size():
		colors.append(col)
	_fan(at, pts.size())


## A line w wide around a circle with soft edges (draw_arc, smoothed), from angle a over sweep (a whole turn unless
## told otherwise).
func ring(c: Vector2, r: float, w: float, col: Color, a: float = 0.0, sweep: float = TAU) -> void:
	if r <= 0.0 or sweep <= 0.0:
		return
	var at: int = points.size()
	var clear: Color = Color(col, 0.0)
	# The soft edges lie half inside the line, so that it looks w wide.
	var h: float = maxf(0.0, w - SOFT) * 0.5
	for i: int in SIDES + 1:
		var u: Vector2 = Vector2.from_angle(a + sweep * i / SIDES)
		points.append(c + u * maxf(0.0, r - h - SOFT))
		points.append(c + u * maxf(0.0, r - h))
		points.append(c + u * (r + h))
		points.append(c + u * (r + h + SOFT))
		colors.append(clear)
		colors.append(col)
		colors.append(col)
		colors.append(clear)
	for i: int in SIDES:
		for k: int in 3:
			var p: int = at + i * 4 + k
			indices.append_array([p, p + 1, p + 5, p, p + 5, p + 4])


func _fan(at: int, n: int) -> void:
	for i: int in range(1, n - 1):
		indices.append(at)
		indices.append(at + i)
		indices.append(at + i + 1)


## Draws what was added on a control (from its _draw) and starts anew.
func flush(on: CanvasItem) -> void:
	if indices.is_empty():
		return
	RenderingServer.canvas_item_add_triangle_array(on.get_canvas_item(), indices, points, colors)
	points.clear()
	colors.clear()
	indices.clear()
