class_name StageAir
extends Node3D
## The air of the stage as the browser game paints it (src/view3d/world/r3sky.js): at the far edge of the ground, where
## the top of the picture ends, four ridges of ink-wash mountains with a low sun or moon before them; sheets of mist
## that lie over the ground and leave the hero's surroundings clear; and what drifts through the air, leaves and petals,
## embers and ash, snow, fireflies or sand. The shader moves all of it (SceneShader): a frame costs two draw calls and a
## few numbers. The stages' recipes are in data/view/scenery.json (sky, motes).

const SEGMENTS: int = 160
const RIDGES: int = 4

var back: MeshInstance3D
var motes: MultiMeshInstance3D
## The materials LookShader lights (WorldView.look_mats).
var mats: Array[ShaderMaterial] = []
var stage: int = -1
var _back_mat: ShaderMaterial
var _mote_mat: ShaderMaterial
## Of each ridge: how far out it stands and how tall it is, as shares of the picture's reach.
var _ridges: PackedVector2Array = PackedVector2Array()
var _tall: float = 1.0
var _sun_at: Vector3 = Vector3(0.6, 0.7, 0.2)
var _count: int = 0
## The stage has a sky in the data (else no backdrop is drawn).
var _sky: bool = false
var _state: int = 1


func _init() -> void:
	name = "Air"
	_back_mat = SceneShader.material(SceneShader.Kind.BACK, -30)
	_mote_mat = SceneShader.material(SceneShader.Kind.MOTE, 6)
	mats = [_back_mat, _mote_mat]
	back = MeshInstance3D.new()
	back.material_override = _back_mat
	back.custom_aabb = StageScenery.EVERYWHERE
	add_child(back)
	motes = MultiMeshInstance3D.new()
	motes.material_override = _mote_mat
	motes.custom_aabb = StageScenery.EVERYWHERE
	motes.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(motes)


# r3kRng: the browser game's generator for the sky.
func _r() -> float:
	_state = (_state * 1664525 + 1013904223) & 0xFFFFFFFF
	return float(_state) / 4294967296.0


func set_stage(to: int) -> void:
	if to == stage:
		return
	stage = to
	var st: Dictionary = StageScenery.numbers(to)
	var sky: Dictionary = ViewData.part(st, "sky")
	_sky = not sky.is_empty()
	back.visible = _sky
	var sun: Color = ViewData.col(sky, "sun", Color.WHITE)
	_back_mat.set_shader_parameter("sun_col", Vector4(sun.r, sun.g, sun.b, ViewData.num(sky, "sun_a", 0.9)))
	_sun_at = ViewData.vec(sky, "sun_at", _sun_at)
	_tall = ViewData.num(sky, "tall", 1.0)
	_back_mat.set_shader_parameter("mist", LookShader.v(ViewData.col(sky, "mist", Color.WHITE).srgb_to_linear()))
	back.mesh = _backdrop(ViewData.list(sky, "ridges"), to)
	_sheets(to, ViewData.num(sky, "mist_a", 0.1))
	_drift(ViewData.list(st, "motes"))


## Moves the backdrop with the camera (r3kFrame). lite: half of what drifts, for a fight that is hard to draw.
func update(cam_x: float, cam_y: float, dist: float, aspect: float, eye: Vector3, look: Basis, lite: bool) -> void:
	var centre: Vector2 = Vector2(cam_x, cam_y)
	for m: ShaderMaterial in mats:
		m.set_shader_parameter("centre", centre)
	# How far beyond the hero the top of the picture meets the ground.
	var top: float = WorldView.PITCH - deg_to_rad(WorldView.FOV * 0.5)
	var reach: float = maxf(300.0, sin(WorldView.PITCH) * dist / tan(top) - cos(WorldView.PITCH) * dist)
	var across: float = maxf(1.8, aspect * 1.7)
	var slide: float = cam_x * 0.00022 + cam_y * 0.00007
	var rows: PackedVector4Array = PackedVector4Array()
	for i: int in RIDGES:
		var r: Vector2 = _ridges[i] if i < _ridges.size() else Vector2.ZERO
		rows.append(Vector4(reach * 1.1 * r.x * across, reach * r.y * _tall, reach * 1.1 * r.x, -slide * (1.0 + (RIDGES - i) * 0.5)))
	_back_mat.set_shader_parameter("ridge", rows)
	# The sun keeps its place in the picture; it hangs close to the eye, so nothing stands before it.
	var tv: float = tan(deg_to_rad(WorldView.FOV * 0.5))
	var way: Vector3 = Vector3(_sun_at.x * tv * aspect, _sun_at.y * tv, -1.0)
	var at: Vector3 = eye + look * way * 60.0
	_back_mat.set_shader_parameter("sun_at", Vector4(at.x, at.y, at.z, 60.0 * tv * _sun_at.z * way.length()))
	var n: int = floori(_count * 0.5) if lite else _count
	if motes.multimesh != null and motes.multimesh.visible_instance_count != n:
		motes.multimesh.visible_instance_count = n


# The sun's square, the ridges from the farthest to the nearest, the sheets' squares: drawn in this order.
func _backdrop(ridges: Array, seed_stage: int) -> ArrayMesh:
	var v: PackedVector3Array = PackedVector3Array()
	var uv: PackedVector2Array = PackedVector2Array()
	var layer: PackedVector2Array = PackedVector2Array()
	var col: PackedColorArray = PackedColorArray()
	var idx: PackedInt32Array = PackedInt32Array()
	_square(0, v, uv, layer, col, idx)
	_ridges.clear()
	var n: int = mini(ridges.size(), RIDGES)
	for i: int in range(n - 1, -1, -1):
		var row: Array = ridges[i]
		_ridges.append(Vector2(ViewData.to_num(row[0], 0.6), ViewData.to_num(row[1], 0.1)))
		_ridge(i, n - i, ViewData.to_col(row[2], Color.GRAY), 501 + i * 97 + seed_stage * 13, v, uv, layer, col, idx)
	for i: int in SceneShader.SHEETS:
		_square(5 + i, v, uv, layer, col, idx)
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_TEX_UV2] = layer
	arr[Mesh.ARRAY_COLOR] = col
	arr[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


static func _square(l: int, v: PackedVector3Array, uv: PackedVector2Array, layer: PackedVector2Array, col: PackedColorArray,
		idx: PackedInt32Array) -> void:
	var o: int = v.size()
	for c: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]:
		v.append(Vector3(c.x, 0.0, c.y))
		uv.append(c)
		layer.append(Vector2(l, 0.0))
		col.append(Color.WHITE)
	idx.append_array(PackedInt32Array([o, o + 1, o + 2, o, o + 2, o + 3]))


# r3kBuildMountain: a ring of radius 1 with a jagged top, whole at its crest and gone at its foot, and only on the
# far side of the camera.
func _ridge(_i: int, l: int, c: Color, seed_at: int, v: PackedVector3Array, uv: PackedVector2Array, layer: PackedVector2Array,
		col: PackedColorArray, idx: PackedInt32Array) -> void:
	_state = seed_at
	var often: PackedFloat32Array = PackedFloat32Array([3.0, 5.0, 8.0, 13.0, 22.0, 37.0])
	var much: PackedFloat32Array = PackedFloat32Array([1.0, 0.8, 0.55, 0.4, 0.25, 0.15])
	var from: PackedFloat32Array = PackedFloat32Array()
	for k: int in 6:
		from.append(_r() * 6.283)
	var o: int = v.size()
	for i: int in SEGMENTS + 1:
		var th: float = float(i) / SEGMENTS * TAU
		var tall: float = 0.0
		var all: float = 0.0
		for k: int in 6:
			tall += much[k] * pow(1.0 - absf(sin(often[k] * th + from[k])), 1.4)
			all += much[k]
		var h: float = 0.3 + 0.7 * tall / all * 1.35
		var z: float = -cos(th)
		var shown: float = clampf((-z - 0.05) / 0.45, 0.0, 1.0)
		for row: Vector2 in [Vector2(-0.05, 0.0), Vector2(h * 0.35, 0.8), Vector2(h, 1.0)]:
			v.append(Vector3(sin(th), row.x, z))
			uv.append(Vector2.ZERO)
			layer.append(Vector2(l, 0.0))
			col.append(Color(c, row.y * shown))
		if i < SEGMENTS:
			var a: int = o + i * 3
			var b: int = a + 3
			idx.append_array(PackedInt32Array([a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2]))


# r3kBegin's mist sheets: where each starts, how it drifts, its size, height, turn and strength.
func _sheets(seed_stage: int, strength: float) -> void:
	_state = 9 + seed_stage
	var a: PackedVector4Array = PackedVector4Array()
	var b: PackedVector4Array = PackedVector4Array()
	for i: int in SceneShader.SHEETS:
		var size: float = 900.0 + _r() * 500.0
		var turn: float = _r() * 6.283
		b.append(Vector4((_r() - 0.5) * 2000.0, (_r() - 0.5) * 2000.0, 8.0 + _r() * 14.0, (_r() - 0.5) * 10.0))
		var h: float = 6.0 + _r() * 40.0
		_r()
		a.append(Vector4(size, h, turn, strength * (0.7 + _r() * 0.6)))
	_back_mat.set_shader_parameter("sheet", a)
	_back_mat.set_shader_parameter("sheet_way", b)


# r3kBuildPoints: every recipe's copies in one MultiMesh, mixed, so that a part of them is a part of each.
func _drift(recipes: Array) -> void:
	var all: Array[PackedFloat32Array] = []
	for rv: Variant in recipes:
		var d: Dictionary = rv
		var kind: int = ["leaf", "petal", "glow", "disc"].find(str(d.get("shape", "disc")))
		var n: int = int(ViewData.num(d, "n", 0.0))
		_state = 1234 + kind * 77 + n
		var box: Vector3 = ViewData.vec(d, "box", Vector3(1500.0, 520.0, 1300.0))
		var vel: Vector3 = ViewData.vec(d, "vel", Vector3.ZERO)
		var sway: float = ViewData.num(d, "sway", 0.0)
		var size: Array = ViewData.list(d, "size")
		var s0: float = ViewData.to_num(size[0], 8.0)
		var s1: float = ViewData.to_num(size[1], 12.0)
		var cols: Array = ViewData.list(d, "cols")
		var c0: Color = ViewData.to_col(cols[0], Color.WHITE).srgb_to_linear()
		var c1: Color = ViewData.to_col(cols[1], Color.WHITE).srgb_to_linear()
		var shape: float = kind + (8.0 if d.has("blink") else 0.0)
		var op: float = ViewData.num(d, "a", 1.0)
		for i: int in n:
			var p: Vector3 = Vector3(_r(), _r(), _r())
			var q: Color = Color(_r(), s0 + _r() * (s1 - s0), 0.5 + _r() * 1.5, _r())
			var c: Color = c0.lerp(c1, _r()).linear_to_srgb()
			# The MultiMesh's rows: a transform (its columns are the shader's four vectors), a colour, four numbers.
			all.append(PackedFloat32Array([p.x, vel.x, box.x, sway, p.y, vel.y, box.y, shape, p.z, vel.z, box.z, op,
					c.r, c.g, c.b, 1.0, q.r, q.g, q.b, q.a]))
	_count = all.size()
	motes.visible = _count > 0
	if _count == 0:
		motes.multimesh = null
		return
	var order: Array = range(_count)
	for i: int in range(_count - 1, 0, -1):
		var j: int = int(_r() * (i + 1))
		var held: Variant = order[i]
		order[i] = order[j]
		order[j] = held
	var buf: PackedFloat32Array = PackedFloat32Array()
	for i: int in _count:
		var k: int = order[i]
		buf.append_array(all[k])
	var mm: MultiMesh = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	var quad: PlaneMesh = PlaneMesh.new()
	quad.size = Vector2.ONE
	mm.mesh = quad
	mm.instance_count = _count
	mm.buffer = buf
	motes.multimesh = mm


## The warm-up's parts: the backdrop is drawn with the medallion's program, what drifts (copies) with one of its own.
func warm(behind: bool, drifting: bool) -> void:
	back.visible = behind and _sky
	motes.visible = drifting and _count > 0
