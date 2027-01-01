class_name DodgePaths
extends Control
## The developers' "Hazard paths" (autododge.js autoDodgeDraw3d): a dashed line along which each shot, charge and rider
## is about to move (red; gold for a shot only expected), and the way the auto-dodge has chosen (jade), over the fight.
## Only reads the AutoDodge; GameMain shows it while the setting is on.

const RED: Color = Color(1.0, 0.376, 0.29, 0.68)
const GOLD: Color = Color(1.0, 0.8, 0.43, 0.5)
const JADE: Color = Color(0.498, 1.0, 0.839, 0.87)

var dodge: AutoDodge = null
var camera: Camera3D = null


func _init() -> void:
	name = "DodgePaths"
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false


func _draw() -> void:
	if dodge == null or camera == null or not camera.is_inside_tree():
		return
	var m: PackedFloat64Array = dodge.moves
	for i: int in range(0, m.size(), AutoDodge.MV):
		var vx: float = m[i + 2]
		var vy: float = m[i + 3]
		var kind: int = int(m[i + 10])
		var span: float = minf(m[i + 7] - m[i + 6], 0.95)
		if span <= 0.02 or (kind == AutoDodge.Kind.WALK and vx * vx + vy * vy < 14400.0):
			continue
		var a: Vector3 = Vector3(m[i], 14.0, m[i + 1])
		var b: Vector3 = Vector3(m[i] + vx * span, 14.0, m[i + 1] + vy * span)
		if camera.is_position_behind(a) or camera.is_position_behind(b):
			continue
		var col: Color = GOLD if kind == AutoDodge.Kind.EXPECTED else RED
		var to: Vector2 = camera.unproject_position(b)
		draw_dashed_line(camera.unproject_position(a), to, col, 2.5 if kind == AutoDodge.Kind.FAST else 1.8, 7.0)
		draw_arc(to, 5.0, 0.0, TAU, 12, col, 1.5)
	if not dodge.active:
		return
	var line: PackedVector2Array = PackedVector2Array()
	for s: int in AutoDodge.SEGS + 1:
		var at: Vector3 = Vector3(dodge.way[s * 2], 8.0, dodge.way[s * 2 + 1])
		if camera.is_position_behind(at):
			return
		line.append(camera.unproject_position(at))
	draw_polyline(line, JADE, 2.5)
	draw_arc(line[3], 7.0, 0.0, TAU, 16, JADE, 2.0)
	draw_circle(line[3], 2.5, Color(0.92, 1.0, 0.97))
