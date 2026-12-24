class_name ArmsMesh
extends RefCounted
## The shapes of the weapons ArmsDraw shows on and around the hero (src/view3d/effects/r3artx0..4.js):
## the standing needle, the oil-paper parasol, the iron lantern, the bronze ring-shield and medallion and the thorn
## (their shaders, and those of the domes, rings, notes, beams and seals, are FxShader's).
## Every colour is baked into the shape's vertices with one soft light, as the browser game bakes them.

const LIGHT: Vector3 = Vector3(0.4303, 0.7651, 0.4782)

var _v: PackedVector3Array = PackedVector3Array()
var _c: PackedColorArray = PackedColorArray()

func _mesh() -> ArrayMesh:
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = _v
	arr[Mesh.ARRAY_COLOR] = _c
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


func _tri(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	_v.append(a)
	_v.append(b)
	_v.append(c)
	for i: int in 3:
		_c.append(col)


## Adds a solid moved by xf in one colour: each face lo dark, hi brighter toward the light (flat: the plain colour).
func _put(src: PrimitiveMesh, xf: Transform3D, hex: String, lo: float = 0.62, hi: float = 0.5, flat: bool = false) -> void:
	var arr: Array = src.get_mesh_arrays()
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var cen: Vector3 = Vector3.ZERO
	for p: Vector3 in v:
		cen += p
	cen = xf * (cen / maxf(1.0, float(v.size())))
	var base: Color = Color.html(hex)
	for k: int in range(0, idx.size() - 2, 3):
		var a: Vector3 = xf * v[idx[k]]
		var b: Vector3 = xf * v[idx[k + 1]]
		var c: Vector3 = xf * v[idx[k + 2]]
		var n: Vector3 = (b - a).cross(c - a)
		if n.length_squared() < 1.0e-12:
			continue
		n = n.normalized()
		if n.dot((a + b + c) / 3.0 - cen) < 0.0:
			n = -n
		var sh: float = 1.0 if flat else lo + hi * maxf(0.0, n.dot(LIGHT))
		_tri(a, b, c, _lit(base, sh))


## A colour times sh in linear light, as the browser game bakes it.
static func _lit(col: Color, sh: float) -> Color:
	var l: Color = col.srgb_to_linear()
	return Color(minf(1.0, l.r * sh), minf(1.0, l.g * sh), minf(1.0, l.b * sh)).linear_to_srgb()


static func _at(x: float, y: float, z: float) -> Transform3D:
	return Transform3D(Basis.IDENTITY, Vector3(x, y, z))


## r3x0PinGeo: a needle-sword standing point down, its point 3 under the ground, its pommel at 37.5.
static func needle(blade: String, guard: String, grip: String, pommel: String) -> ArrayMesh:
	var m: ArmsMesh = ArmsMesh.new()
	var down: Transform3D = Transform3D(Basis(Vector3.RIGHT, PI), Vector3.ZERO)
	m._put(HeldDraw._cyl(0.0, 2.4, 30.0, 4), _at(0.0, 12.0, 0.0) * Transform3D(Basis.from_scale(Vector3(1.0, 1.0, 0.42)), Vector3.ZERO) * down, blade)
	m._put(HeldDraw._cyl(0.0, 0.9, 29.0, 4), _at(0.0, 12.4, 0.0) * Transform3D(Basis.from_scale(Vector3(1.0, 1.0, 1.2)), Vector3.ZERO) * down, "#ffffff",
			0.62, 0.5, true)
	m._put(HeldDraw._box(10.0, 1.8, 3.0), _at(0.0, 27.6, 0.0), guard)
	m._put(HeldDraw._cyl(1.0, 1.15, 8.0, 6), _at(0.0, 32.5, 0.0), grip)
	m._put(HeldDraw._sph(1.9, 6, 3), _at(0.0, 37.4, 0.0), pommel)
	return m._mesh()


## r3x0ParGeo: an oil-paper parasol one wide: ten scalloped rose panels, a pale sheen ring, dark ribs, a plum branch
## in blossom, a crown knob, the shaft and its handle.
static func parasol() -> ArrayMesh:
	var m: ArmsMesh = ArmsMesh.new()
	var rr: Array[float] = [0.0, 0.12, 0.3, 0.38, 0.44, 0.6, 0.8, 0.93, 1.0]
	for pn: int in 10:
		for j: int in rr.size() - 1:
			var r0: float = rr[j]
			var r1: float = rr[j + 1]
			var hex: String = "#e891a6" if pn % 2 == 1 else "#f7a8b8"
			if r0 >= 0.38 and r1 <= 0.44:
				hex = "#ffe3ea"
			elif r1 <= 0.12:
				hex = "#8a3646"
			elif j == rr.size() - 2:
				hex = "#d97a92"
			var mid: float = (r0 + r1) / 2.0
			var sh: float = 0.78 + 0.28 / sqrt(1.0 + pow(0.54 * pow(mid, 0.8), 2.0))
			var col: Color = _lit(Color.html(hex), sh)
			for i: int in 4:
				var f0: float = float(i) / 4.0
				var f1: float = float(i + 1) / 4.0
				var a0: float = (float(pn) + f0) * TAU / 10.0
				var a1: float = (float(pn) + f1) * TAU / 10.0
				var a: Vector3 = _paper(a0, r0, f0)
				var b: Vector3 = _paper(a1, r0, f1)
				var d: Vector3 = _paper(a0, r1, f0)
				var e: Vector3 = _paper(a1, r1, f1)
				m._tri(a, d, b, col)
				m._tri(b, d, e, col)
	var rib: Color = Color.html("#6b2434")
	for k: int in 10:
		var a: float = float(k) * TAU / 10.0
		var out: Vector3 = Vector3(cos(a), 0.0, sin(a))
		var side: Vector3 = Vector3(-sin(a), 0.0, cos(a)) * 0.014
		for j: int in 8:
			var r0: float = 0.08 + 0.89 * float(j) / 8.0
			var r1: float = 0.08 + 0.89 * float(j + 1) / 8.0
			var p0: Vector3 = out * r0 + Vector3(0.0, _paper_y(r0) + 0.008, 0.0)
			var p1: Vector3 = out * r1 + Vector3(0.0, _paper_y(r1) + 0.008, 0.0)
			m._tri(p0 + side, p1 + side, p0 - side, rib)
			m._tri(p0 - side, p1 + side, p1 - side, rib)
	m._branch(Vector2(-0.78, 0.35), Vector2(-0.2, 0.1), Vector2(0.15, -0.55), 0.024, 10)
	m._branch(Vector2(-0.3, 0.15), Vector2(-0.2, 0.3), Vector2(-0.1, 0.45), 0.018, 4)
	var bl: Array[Vector2] = [Vector2(-0.55, 0.24), Vector2(-0.12, 0.02), Vector2(0.08, -0.42), Vector2(-0.1, 0.43)]
	for b: Vector2 in bl:
		for j: int in 5:
			var a: float = float(j) * TAU / 5.0
			m._dot(b + Vector2(cos(a), sin(a)) * 0.055, 0.055, 0.02, "#fff4f6")
		m._dot(b, 0.0385, 0.026, "#d0344e")
	m._put(HeldDraw._sph(0.06, 6, 3), _at(0.0, 0.31, 0.0), "#5a2430")
	m._put(HeldDraw._cyl(0.022, 0.022, 0.95, 5), _at(0.0, -0.175, 0.0), "#6a4430")
	m._put(HeldDraw._sph(0.045, 6, 3), _at(0.0, -0.66, 0.0), "#7a2c3c")
	return m._mesh()


static func _paper_y(r: float) -> float:
	return 0.3 * (1.0 - pow(r, 1.8)) - 0.02


static func _paper(a: float, r: float, ph: float) -> Vector3:
	var s: float = 1.0 - 0.12 * sin(PI * ph) * r
	return Vector3(cos(a) * r * s, _paper_y(r), sin(a) * r * s)


func _branch(p0: Vector2, mid: Vector2, p1: Vector2, w: float, n: int) -> void:
	var col: Color = Color.html("#4a2a22")
	var p: Vector2 = p0
	for i: int in range(1, n + 1):
		var t: float = float(i) / float(n)
		var q: Vector2 = p0 * (1.0 - t) * (1.0 - t) + mid * 2.0 * (1.0 - t) * t + p1 * t * t
		var s: Vector2 = (q - p).orthogonal().normalized() * w
		var a: Vector3 = Vector3(p.x, _paper_y(p.length()) + 0.014, p.y)
		var b: Vector3 = Vector3(q.x, _paper_y(q.length()) + 0.014, q.y)
		var o: Vector3 = Vector3(s.x, 0.0, s.y)
		_tri(a + o, b + o, a - o, col)
		_tri(a - o, b + o, b - o, col)
		p = q


func _dot(at: Vector2, r: float, up: float, hex: String) -> void:
	var col: Color = Color.html(hex)
	var y: float = _paper_y(at.length()) + up
	for i: int in 6:
		var a0: float = float(i) * TAU / 6.0
		var a1: float = float(i + 1) * TAU / 6.0
		_tri(Vector3(at.x, y, at.y), Vector3(at.x + cos(a1) * r, y, at.y + sin(a1) * r),
				Vector3(at.x + cos(a0) * r, y, at.y + sin(a0) * r), col)


## r3x1LampGeo: the iron lantern hanging from the top of its chain (the origin).
static func lantern() -> ArrayMesh:
	var m: ArmsMesh = ArmsMesh.new()
	var iron: String = "#34323a"
	var dark: String = "#24232a"
	m._put(HeldDraw._box(0.8, 9.0, 0.8), _at(0.0, -4.5, 0.0), "#5a5650", 0.5, 0.62)
	m._put(HeldDraw._torus(1.6, 0.45, 4, 8), _at(0.0, -0.6, 0.0) * Transform3D(Basis(Vector3.RIGHT, PI / 2.0), Vector3.ZERO), "#5a5650", 0.5, 0.62)
	m._put(HeldDraw._cyl(0.0, 6.6, 4.4, 4), _at(0.0, -11.2, 0.0) * Transform3D(Basis(Vector3.UP, PI / 4.0), Vector3.ZERO), iron, 0.5, 0.62)
	m._put(HeldDraw._sph(1.1, 6, 3), _at(0.0, -8.8, 0.0), "#8a6a3a", 0.5, 0.62)
	m._put(HeldDraw._box(9.0, 1.2, 9.0), _at(0.0, -13.8, 0.0), dark, 0.5, 0.62)
	m._put(HeldDraw._box(6.8, 8.8, 6.8), _at(0.0, -18.8, 0.0), "#ffd27a", 0.5, 0.62, true)
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			m._put(HeldDraw._box(1.3, 10.0, 1.3), _at(sx * 3.7, -18.8, sz * 3.7), iron, 0.5, 0.62)
	m._put(HeldDraw._box(7.4, 0.8, 7.4), _at(0.0, -18.6, 0.0), dark, 0.5, 0.62)
	m._put(HeldDraw._box(9.4, 1.6, 9.4), _at(0.0, -24.0, 0.0), iron, 0.5, 0.62)
	m._put(HeldDraw._box(5.6, 1.2, 5.6), _at(0.0, -25.4, 0.0), dark, 0.5, 0.62)
	return m._mesh()


## The Incense Censer: a bronze hill censer (boshan lu) on three feet, about 36 high, its foot at the origin: a round
## bowl with two ears and jade studs, a glowing gap, and a lid like peaks one behind another under a gold knob.
static func censer() -> ArrayMesh:
	var m: ArmsMesh = ArmsMesh.new()
	var bronze: String = "#6f5a3a"
	var dark: String = "#3b3226"
	var gold: String = "#c79a4c"
	for i: int in 3:
		var a: float = float(i) * TAU / 3.0 + PI / 6.0
		var turn: Transform3D = Transform3D(Basis(Vector3.UP, -a), Vector3.ZERO)
		m._put(HeldDraw._cyl(2.6, 1.5, 9.0, 6), turn * _at(7.0, 4.5, 0.0) * Transform3D(Basis(Vector3.BACK, 0.2), Vector3.ZERO), dark, 0.55, 0.7)
		m._put(HeldDraw._sph(2.2, 6, 4), turn * _at(8.0, 1.6, 0.0), gold, 0.55, 0.6)
		m._put(HeldDraw._sph(1.7, 6, 4), turn * Transform3D(Basis(Vector3.UP, PI / 3.0), Vector3.ZERO) * _at(11.4, 14.0, 0.0), "#6fd6ae", 0.6, 0.6)
	var squash: Transform3D = Transform3D(Basis.from_scale(Vector3(1.0, 0.68, 1.0)), Vector3(0.0, 13.0, 0.0))
	m._put(HeldDraw._sph(11.6, 14, 8), squash, bronze, 0.5, 0.75)
	m._put(HeldDraw._torus(11.6, 0.9, 5, 18), _at(0.0, 13.6, 0.0), gold, 0.55, 0.6)
	m._put(HeldDraw._cyl(9.4, 9.4, 3.2, 14), _at(0.0, 20.6, 0.0), "#ffb45c", 1.0, 0.0, true)
	m._put(HeldDraw._torus(10.8, 1.3, 5, 18), _at(0.0, 19.0, 0.0), bronze, 0.55, 0.7)
	for sx: float in [-1.0, 1.0]:
		m._put(HeldDraw._box(1.8, 8.0, 3.4), _at(sx * 13.2, 20.0, 0.0) * Transform3D(Basis(Vector3.BACK, -0.22 * sx), Vector3.ZERO), dark, 0.55, 0.7)
		m._put(HeldDraw._box(3.6, 1.8, 4.4), _at(sx * 13.8, 24.2, 0.0), gold, 0.55, 0.6)
	m._put(HeldDraw._torus(10.0, 1.1, 5, 18), _at(0.0, 22.2, 0.0), gold, 0.55, 0.6)
	m._put(HeldDraw._cyl(6.0, 9.6, 4.6, 14), _at(0.0, 24.8, 0.0), bronze, 0.5, 0.75)
	for i: int in 6:
		var a: float = float(i) * TAU / 6.0
		m._put(HeldDraw._cyl(0.0, 3.4, 8.0, 5), _at(cos(a) * 6.0, 28.0, sin(a) * 6.0), bronze if i % 2 == 0 else "#4f7a66", 0.5, 0.75)
	m._put(HeldDraw._cyl(0.8, 4.2, 9.0, 6), _at(0.0, 30.4, 0.0), bronze, 0.5, 0.75)
	m._put(HeldDraw._sph(1.9, 8, 5), _at(0.0, 35.6, 0.0), gold, 0.6, 0.6)
	return m._mesh()


## A four-sided thorn one high, its foot at the origin (r3artx1's pin spike and briar mark).
static func thorn(hex: String, flat: bool) -> ArrayMesh:
	var m: ArmsMesh = ArmsMesh.new()
	m._put(HeldDraw._cyl(0.0, 1.0, 1.0, 4), _at(0.0, 0.5, 0.0), hex, 0.55, 0.6, flat)
	return m._mesh()


## Flat rings and discs one in another facing +z (each: inner radius, outer radius, colour, how far forward).
static func _plate(rings: Array) -> ArrayMesh:
	var m: ArmsMesh = ArmsMesh.new()
	for rv: Variant in rings:
		var r: Array = rv
		var r0: float = r[0]
		var r1: float = r[1]
		var hex: String = r[2]
		var z: float = r[3]
		var col: Color = Color.html(hex)
		for i: int in 20:
			var a0: float = float(i) * TAU / 20.0
			var a1: float = float(i + 1) * TAU / 20.0
			var a: Vector3 = Vector3(cos(a0) * r0, sin(a0) * r0, z)
			var b: Vector3 = Vector3(cos(a1) * r0, sin(a1) * r0, z)
			var c: Vector3 = Vector3(cos(a0) * r1, sin(a0) * r1, z)
			var d: Vector3 = Vector3(cos(a1) * r1, sin(a1) * r1, z)
			m._tri(a, c, d, col)
			if r0 > 0.0:
				m._tri(a, d, b, col)
	return m._mesh()


## r3x4Shields: a bronze ring-shield, 14 in radius.
static func shield() -> ArrayMesh:
	return _plate([[0.0, 14.0, "#8a6a3a", 0.0], [12.3, 15.7, "#f0d9a6", 0.5], [7.5, 9.5, "#b9d6a0", 0.5],
		[0.0, 4.6, "#2b2218", 0.8]])


## r3x4Wall: a bronze medallion with a jade heart, one in radius.
static func medal() -> ArrayMesh:
	return _plate([[0.0, 1.32, "#311c11", 0.0], [0.76, 1.24, "#b88026", 0.06], [0.0, 0.5, "#03755b", 0.08]])


## r3x1BeamGeo: the fan's grid, 40 across (UV.x -1 to 1) and 10 along (UV.y 0 to 1).
static func fan() -> ArrayMesh:
	var v: PackedVector3Array = PackedVector3Array()
	var uv: PackedVector2Array = PackedVector2Array()
	var idx: PackedInt32Array = PackedInt32Array()
	for j: int in 11:
		for i: int in 41:
			uv.append(Vector2(-1.0 + 2.0 * float(i) / 40.0, float(j) / 10.0))
			v.append(Vector3(float(i), 0.0, float(j)))
	for j: int in 10:
		for i: int in 40:
			var a: int = j * 41 + i
			idx.append_array(PackedInt32Array([a, a + 41, a + 1, a + 1, a + 41, a + 42]))
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.custom_aabb = AABB(Vector3(-1.0e4, -10.0, -1.0e4), Vector3(2.0e4, 20.0, 2.0e4))
	return m


## A paper kite two long, nose to +x: a swallow's spread of cream paper with red wing tips, on two dark spars.
static func kite() -> ArrayMesh:
	var m: ArmsMesh = ArmsMesh.new()
	var paper: Color = Color.html("#f6e7c4")
	var red: Color = Color.html("#d2452f")
	var gold: Color = Color.html("#f0c25a")
	var nose: Vector3 = Vector3(0.75, 0.0, 0.0)
	var tail: Vector3 = Vector3(-0.95, -0.06, 0.0)
	for s: float in [-1.0, 1.0]:
		var tip: Vector3 = Vector3(-0.1, 0.2, s * 1.05)
		var inner: Vector3 = Vector3(0.18, 0.07, s * 0.55)
		var back: Vector3 = Vector3(-0.42, 0.05, s * 0.5)
		var heart: Vector3 = Vector3(-0.1, 0.0, 0.0)
		m._tri(nose, inner, heart, paper)
		m._tri(heart, inner, back, _lit(paper, 0.82))
		m._tri(heart, back, tail, gold)
		m._tri(inner, tip, back, red)
		var side: Vector3 = Vector3(0.035, 0.0, 0.0)
		m._tri(Vector3(-0.1, 0.02, 0.0) + side, tip + side + Vector3(0.0, 0.02, 0.0), Vector3(-0.1, 0.02, 0.0) - side,
				Color.html("#4a2a1c"))
	var up: Vector3 = Vector3(0.0, 0.03, 0.0)
	m._tri(nose + up, tail + up + Vector3(0.0, 0.0, 0.035), tail + up - Vector3(0.0, 0.0, 0.035), Color.html("#4a2a1c"))
	return m._mesh()


## A half shell one high and one in radius (the domes are scaled from it).
static func half_shell() -> ArrayMesh:
	# Built here: Godot's own half sphere also closes its underside.
	const AROUND: int = 48
	const UP: int = 10
	var v: PackedVector3Array = PackedVector3Array()
	var idx: PackedInt32Array = PackedInt32Array()
	for j: int in UP + 1:
		var b: float = PI / 2.0 * float(j) / float(UP)
		for i: int in AROUND + 1:
			var a: float = TAU * float(i) / float(AROUND)
			v.append(Vector3(cos(a) * sin(b), cos(b), sin(a) * sin(b)))
			if j < UP and i < AROUND:
				var k: int = j * (AROUND + 1) + i
				idx.append_array(PackedInt32Array([k, k + 1, k + AROUND + 1, k + 1, k + AROUND + 2, k + AROUND + 1]))
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = v
	arr[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m
