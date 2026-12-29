class_name ShotMesh
extends RefCounted
## The hero's shots as the browser game's own meshes (src/view3d/effects/r3shots.js r3sEdge, r3sCrest, r3sBlossom,
## r3sSilk, r3sInkStroke, r3sDragon): a sword, a dart, a wave, a crescent, a ribbon of silk, an ink stroke or a dragon
## with its whole wake, painted as strips from dark ink to a bright ridge and baked once. Local +x is the way it
## flies, z across it, y up; a copy scales it to its size. The shader ripples the wake, unfurls it as the weapon
## leaves the hand and sheds the flecks of foil, from the shot's age alone, so a frame writes one copy a shot.
##
## Each vertex carries its colour and CUSTOM0: how far the ripple moves it (x, z), the ripple's phase, and how much
## its light pulses (negative: a fleck that drifts back and fades). A copy's INSTANCE_CUSTOM: the shot's age, its
## opacity, 1 when its wake unfurls.

const CREST: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, blend_mix;
varying vec4 v_ink;
void vertex() {
	float age = INSTANCE_CUSTOM.x;
	float wave = sin(11.0 * age + CUSTOM0.z);
	vec3 p = VERTEX;
	p.xz += wave * CUSTOM0.xy;
	float light = 1.0 - CUSTOM0.w * 0.45 * (1.0 - wave);
	if (CUSTOM0.w < 0.0) {
		float u = fract(3.4 * age + CUSTOM0.z);
		p.x -= 0.07 + 1.96 * u;
		light = 4.0 * u * (1.0 - u);
	}
	if (INSTANCE_CUSTOM.z > 0.0 && p.x < -0.98 && CUSTOM0.w != 0.0) {
		float stretch = smoothstep(0.0, 0.135, age);
		p.x = -0.98 + (p.x + 0.98) * stretch;
		light *= stretch;
	}
	v_ink = vec4(COLOR.rgb, COLOR.a * INSTANCE_CUSTOM.y * light);
	VERTEX = p;
}
void fragment() {
	ALBEDO = v_ink.rgb;
	ALPHA = clamp(v_ink.a, 0.0, 1.0);
}
"""

static var _made: Dictionary = {}
static var _shader: Shader = null

var _v: PackedVector3Array = PackedVector3Array()
var _c: PackedColorArray = PackedColorArray()
var _f: PackedFloat32Array = PackedFloat32Array()
var _i: PackedInt32Array = PackedInt32Array()


## The painted wakes' material (its shader moves the mesh by CUSTOM0, so it is not one of FxShader's).
static func crest(order: int) -> ShaderMaterial:
	if _shader == null:
		_shader = Shader.new()
		_shader.code = CREST
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _shader
	m.render_priority = order
	return m


## The mesh of a name (blade, heaven, dagger, lotus, shadow; wave, crescent, cymbal; silk, phoenix, blossom, flame; stroke,
## script; dragon; petals, paper, mark, feather, gourd), made once.
static func of(id: String) -> ArrayMesh:
	var m: ArrayMesh = _made.get(id, null)
	if m != null:
		return m
	var b: ShotMesh = ShotMesh.new()
	match id:
		"wave":
			b._wave()
		"crescent", "cymbal":
			b._crescent()
			if id == "cymbal":
				b._gild()
		"silk", "phoenix":
			b._silk(id == "phoenix")
		"blossom", "flame":
			b._blossom(id == "flame")
		"stroke", "script":
			b._ink(id == "script")
		"dragon":
			b._dragon()
		"petals", "paper", "mark", "feather", "gourd":
			m = _plain(id)
			_made[id] = m
			return m
		_:
			b._edge(id)
	m = b._mesh()
	_made[id] = m
	return m


# ---------------------------------------------------------------- strips and glints (r3sStrips)

static func _hex(c: int) -> Color:
	return Color8((c >> 16) & 255, (c >> 8) & 255, c & 255)


## What a strip is at one point of its length: the place, the way across (x, z), its opacity, how the ripple moves it
## (x, z), the ripple's phase and the light's pulse.
static func _s(x: float, y: float, z: float, dx: float, dz: float, op: float, wx: float, wz: float, phase: float,
		pulse: float) -> PackedFloat32Array:
	return PackedFloat32Array([x, y, z, dx, dz, op, wx, wz, phase, pulse])


func _point(p: Vector3, col: Color, alpha: float, wx: float, wz: float, phase: float, pulse: float) -> void:
	_v.append(p)
	_c.append(Color(col.r, col.g, col.b, clampf(alpha, 0.0, 1.0)))
	_f.append_array(PackedFloat32Array([wx, wz, phase, pulse]))


## A strip n steps long. profile: rows across it, each its offset (in the sample's way across), its colour, its
## alpha and, if given, how much higher it stands.
func _strip(n: int, profile: Array, sample: Callable) -> void:
	var rows: int = profile.size()
	var at: PackedFloat32Array = PackedFloat32Array()
	var col: PackedColorArray = PackedColorArray()
	var up: PackedFloat32Array = PackedFloat32Array()
	for rv: Variant in profile:
		var r: Array = rv
		var d: float = r[0]
		var a: float = r[2]
		var hex: int = r[1]
		var c: Color = _hex(hex)
		c.a = a
		var h: float = 0.0
		if r.size() > 3:
			h = r[3]
		at.append(d)
		col.append(c)
		up.append(h)
	for i: int in n + 1:
		var s: PackedFloat32Array = sample.call(float(i) / float(n))
		for j: int in rows:
			var v: int = _v.size()
			_point(Vector3(s[0] + s[3] * at[j], s[1] + up[j] * s[5], s[2] + s[4] * at[j]), col[j], col[j].a * s[5], s[6],
					s[7], s[8], s[9])
			if i > 0 and j > 0:
				var b: int = v - rows
				_i.append_array(PackedInt32Array([b - 1, b, v - 1, v - 1, b, v]))


## A four-pointed glint: a tinted middle and narrow, unequal rays.
func _glint(x: float, z: float, size: float, phase: float, hex: int, wx: float, wz: float) -> void:
	var base: int = _v.size()
	var col: Color = _hex(hex)
	var hi: Color = col.srgb_to_linear().lerp(_hex(0xebf2f5).srgb_to_linear(), 0.45).linear_to_srgb()
	_point(Vector3(x, 0.08, z), hi, 0.72, wx, wz, phase, 0.16)
	for i: int in 8:
		var a: float = float(i) * PI / 4.0
		var d: float = size * (0.22 if i % 2 == 1 else 0.78)
		_point(Vector3(x + 1.3 * d * cos(a), 0.08, z + d * sin(a)), col, 0.62 if i % 2 == 1 else 0.08, wx, wz, phase, 0.22)
		_i.append_array(PackedInt32Array([base, base + i + 1, base + (i + 1) % 8 + 1]))


func _mesh() -> ArrayMesh:
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = _v
	arr[Mesh.ARRAY_COLOR] = _c
	arr[Mesh.ARRAY_CUSTOM0] = _f
	arr[Mesh.ARRAY_INDEX] = _i
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {},
			Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	return m


# ---------------------------------------------------------------- the crescent and the wave (r3sCrest)

## Yan Zhaoxue's Nine-Ring Broadsword: a jade and gold crescent with two plumes swept back.
func _crescent() -> void:
	var plume: Array = [[-1.0, 0x006640, 0.0], [-0.32, 0x008e62, 0.46], [-0.12, 0x3cc26b, 0.72], [0.0, 0xd2ec96, 0.88],
		[0.11, 0x8cdd54, 0.78], [1.0, 0x127350, 0.0]]
	for side: float in [-1.0, 1.0]:
		var length: float = 2.46 if side < 0.0 else 1.96
		_strip(24, plume, func(t: float) -> PackedFloat32Array:
			var bend: float = sin(PI * t)
			var w: float = 0.047 * (1.0 - t) + 0.26 * bend
			return _s(0.24 - length * t, 0.0, side * (0.49 + 0.33 * bend + 0.16 * t), 0.0, w, (1.0 - t * t) * 0.9, 0.0,
					0.10 * side * t, side - 7.0 * t, 0.08))
		_strip(18, [[-1.0, 0x2dd49a, 0.0], [0.0, 0xe8d580, 0.82], [1.0, 0xb9de4a, 0.0]],
			func(t: float) -> PackedFloat32Array:
				return _s(0.21 - length * 0.87 * t, 0.018, side * (0.44 + 0.17 * sin(5.0 * t) + 0.12 * t), 0.0,
						0.048 * (1.0 - t * t), (1.0 - t * t) * 0.85, 0.0, 0.12 * t, side - 6.0 * t, 0.09))
	var jade: Array = [[-1.42, 0x00c974, 0.0], [-1.0, 0x064234, 0.86], [-0.89, 0x086e4e, 0.96], [-0.72, 0x16a460, 0.98],
		[-0.51, 0x87d83d, 0.96, 0.03], [-0.4, 0xbde66a, 0.95, 0.04], [-0.24, 0xdff2a8, 0.94, 0.055],
		[-0.09, 0xe6f5b8, 0.94, 0.055], [0.0, 0xaee04c, 0.94, 0.04], [0.08, 0x0c5e47, 0.84, 0.03], [0.34, 0x8ae05a, 0.0]]
	_strip(36, jade, func(u: float) -> PackedFloat32Array:
		var t: float = 2.0 * u - 1.0
		var w: float = 1.0 - t * t
		return _s(0.64 - t * t - 0.15 * pow(t, 4.0), 0.0, t * 1.025, 0.48 * w, 0.0, minf(1.0, 6.0 * w), 0.018 * w, 0.0,
				t * 5.0, 0.025))
	_strip(24, [[-1.0, 0xe6981e, 0.0], [0.0, 0xeed36a, 0.86], [1.0, 0xe6b830, 0.0]], func(u: float) -> PackedFloat32Array:
		var t: float = 1.43 * u - 0.8
		var w: float = 1.0 - t * t
		return _s(0.64 - t * t - 0.15 * pow(t, 4.0) - 0.42 * w, 0.012, t * 1.025, 0.025 * sin(PI * u), 0.0, 0.9, 0.018 * w, 0.0,
				t * 5.0, 0.09))
	for i: int in 5:
		var z: float = (1.0 if i % 2 == 1 else -1.0) * (0.14 + 0.14 * float(i % 4))
		var size: float = 0.016 + 0.010 * float(i % 3)
		_strip(2, [[-1.0, 0xe69a24, 0.82], [1.0, 0xf0e4a0, 0.88]], func(t: float) -> PackedFloat32Array:
			return _s(t * size * 4.0, 0.03, z - size * t * sin(float(i) * 2.0), 0.0, size * sin(PI * t), 0.85, 0.0, 0.08,
					float(i) * 0.38, -1.0))
	_strip(32, [[-1.0, 0xe0b93e, 0.0], [0.0, 0xecd67c, 0.82], [1.0, 0xf0e6a8, 0.0]], func(u: float) -> PackedFloat32Array:
		var t: float = 2.0 * u - 1.0
		var w: float = 1.0 - t * t
		return _s(-0.13 - 0.71 * t * t + 0.16 * t, 0.018, t * 0.87, 0.02 * w, 0.0, 0.82, 0.04 * w, 0.0, t * 4.0, 0.12))
	_glint(-0.53, -0.45, 0.08, 2.3, 0xebd078, 0.08, 0.04)
	_glint(0.53, -0.16, 0.14, 0.58, 0xe6dc8a, 0.014, 0.0)


## The crescent in gold for the cymbals (a weapon the browser game does not have): its greens turned to brass.
func _gild() -> void:
	for i: int in _c.size():
		var c: Color = _c[i]
		_c[i] = Color.from_hsv(0.085 + 0.05 * c.v, minf(1.0, c.s * 0.95), minf(1.0, c.v * 1.12), c.a)


## Su Wanqing's Pine-Wind Guqin: three moonlit sound waves, one behind the other, joined by thin strings.
func _wave() -> void:
	var string: Array = [[-1.0, 0x3a42c4, 0.0], [-0.43, 0x27329c, 0.58], [-0.13, 0x4eaef2, 0.88], [0.0, 0xbee8ff, 0.92],
		[0.15, 0x58c8f5, 0.82], [1.0, 0x1962d4, 0.0]]
	for i: int in 3:
		var k: float = float(i)
		var z: float = 0.73 + 0.09 * k
		_strip(32, string, func(u: float) -> PackedFloat32Array:
			var t: float = 2.0 * u - 1.0
			var w: float = 1.0 - t * t
			return _s(-0.74 + (0.36 + 0.25 * k) * w, 0.02, t * z, (0.062 + 0.02 * k) * w, 0.0, 0.58 + 0.12 * k, 0.042 * w, 0.0,
					7.0 * t - 2.1 * k, 0.09))
	for i: int in 3:
		var k: float = float(i)
		_strip(28, [[-1.0, 0x4f56cc, 0.0], [0.0, 0x8cd8f5, 0.62], [1.0, 0x3596e0, 0.0]], func(u: float) -> PackedFloat32Array:
			var t: float = 2.0 * u - 1.0
			var w: float = 1.0 - t * t
			return _s(-0.74 + (0.47 + 0.255 * k) * w, 0.01, t * (0.79 + 0.09 * k), 0.018 * w, 0.0, 0.64, 0.062 * w, 0.0,
					5.0 * t + 2.3 * k, 0.14))
	var blue: Array = [[-1.5, 0x2b3cd4, 0.0], [-0.96, 0x1b2e9c, 0.46], [-0.6, 0x122266, 0.86], [-0.46, 0x2155d6, 0.90, 0.01],
		[-0.27, 0x16a4e6, 0.92, 0.025], [-0.16, 0x7cd8f5, 0.92, 0.04], [-0.04, 0xcceeff, 0.94, 0.045],
		[0.06, 0x8ae0f7, 0.90, 0.045], [0.18, 0x3ab6e8, 0.82, 0.025], [0.3, 0x143382, 0.68], [0.81, 0x137cd4, 0.0]]
	_strip(40, blue, func(u: float) -> PackedFloat32Array:
		var t: float = 2.0 * u - 1.0
		var w: float = 1.0 - t * t
		return _s(0.55 - 0.88 * t * t - 0.29 * pow(t, 4.0), 0.0, t, 0.25 * w, 0.0, minf(1.0, 6.0 * w), 0.024 * w, 0.0, t * 5.0,
				0.02))
	_strip(24, [[-1.0, 0x2496d8, 0.0], [0.0, 0x9ee2f7, 0.84], [1.0, 0x5ec6eb, 0.0]], func(u: float) -> PackedFloat32Array:
		var t: float = 1.61 * u - 0.91
		var w: float = 1.0 - t * t
		return _s(0.55 - 0.88 * t * t - 0.29 * pow(t, 4.0) + 0.18 * w, 0.0, t, 0.026 * sin(PI * u), 0.0, 0.75, 0.03 * w, 0.0,
				t * 5.0, 0.09))
	_glint(0.68, -0.09, 0.09, -0.5, 0x7ad6f5, 0.028, 0.0)
	for i: int in 3:
		var t: float = float(i - 1) * 0.46
		var w: float = 1.0 - t * t
		_glint(-0.74 + (0.36 + 0.25 * float(i)) * w, t * (0.73 + 0.09 * float(i)), 0.072 if i == 1 else 0.048,
				7.0 * t - 2.1 * float(i), 0x6ecff2, 0.04 * w, 0.0)


# ---------------------------------------------------------------- the weapons' own blades (r3sEdge)

## A tapered curved facet from (x, z) to (tx, tz), w wide; bend: how far it bows to its side.
func _leaf(profile: Array, x: float, z: float, tx: float, tz: float, w: float, bend: float = 0.0, alpha: float = 1.0,
		steps: int = 7, sway: float = 0.0) -> void:
	var dx: float = tx - x
	var dz: float = tz - z
	var ln: float = maxf(sqrt(dx * dx + dz * dz), 0.0001)
	var nx: float = -dz / ln
	var nz: float = dx / ln
	_strip(steps, profile, func(t: float) -> PackedFloat32Array:
		var q: float = 4.0 * t * (1.0 - t)
		var h: float = w * (q if steps == 2 else q * (1.25 - 0.5 * t))
		return _s(x + dx * t + nx * bend * q, 0.04 * q, z + dz * t + nz * bend * q, nx * h, nz * h, alpha, 0.0, t * sway,
				3.0 * t, 0.0 if sway == 0.0 else 0.09))


## A flying sword (blade, heaven) or a dart (dagger, lotus, shadow) and its wake; its tip at x 1.
func _edge(id: String) -> void:
	var gold: bool = id == "heaven"
	var jian: bool = gold or id == "blade"
	var lotus: bool = id == "lotus"
	var shade: bool = id == "shadow"
	var ink: int = 0x092733 if jian else 0x180f36
	var rim: int = 0xe8cc78 if gold else (0x7ee6cb if jian else (0xe894c0 if lotus else (0x8a7ee6 if shade else 0xbca0eb)))
	var deep: int = 0x8c2a08 if gold else (0x004a4f if jian else (0x5c145c if lotus else (0x1e123d if shade else 0x341073)))
	var mid: int = 0xe6840c if gold else (0x00be98 if jian else (0xe02c7c if lotus else (0x613bd4 if shade else 0x8838e8)))
	var pearl: int = 0xf2e4b0 if gold else (0xd8f5ec if jian else (0xf0d6e8 if lotus else (0x8f79d4 if shade else 0xd8cef0)))
	var brass: Array = [[-1.2, ink, 0.0], [-0.97, ink, 1.0], [-0.72, 0xa8601e, 1.0], [-0.35, 0xeed992, 1.0, 0.04],
		[0.06, 0xebba46, 1.0, 0.06], [0.68, 0x9e4f12, 1.0], [0.99, ink, 1.0], [1.2, ink, 0.0]]
	var crystal: Array = [[-1.2, ink, 0.0], [-1.02, deep, 0.99], [-0.8, pearl, 1.0], [-0.42, rim, 1.0, 0.035],
		[0.0, mid, 1.0, 0.07], [0.66, deep, 1.0], [0.92, rim, 1.0], [1.2, mid, 0.0]]
	var vapor: Array = [[-1.0, mid, 0.0], [-0.45, deep, 0.42], [-0.21, mid, 0.89], [0.0, rim, 0.97], [0.12, mid, 0.85],
		[1.0, deep, 0.0]]
	var wire: Array = [[-1.0, mid, 0.0], [0.0, pearl, 0.96], [1.0, rim, 0.0]]
	if jian:
		_coils(vapor, wire)
		if gold:
			_strip(32, [[-1.0, 0xf5ab23, 0.0], [-0.51, 0xff8623, 0.81], [0.0, pearl, 0.97], [1.0, 0xf6ba12, 0.0]],
				func(t: float) -> PackedFloat32Array:
					var c: float = cos(TAU * t)
					var s: float = sin(TAU * t)
					return _s(-0.49 + 0.312 * c, 0.013, 0.495 * s, 0.043 * c, 0.04 * s, 1.0, 0.0, 0.0, 0.0, 0.16))
			for side: float in [-1.0, 1.0]:
				_leaf(crystal, 0.05, 0.0, -1.43, 0.42 * side, 0.095, -0.116 * side, 0.86)
				_leaf(brass, -0.28, 0.0, -1.20, 0.55 * side, 0.055, -0.065 * side, 0.97)
				_glint(-1.2, side * 0.54, 0.093, side, 0xffbf24, 0.0, 0.0)
	else:
		# Two broken silhouettes behind each dagger, like split reflections in obsidian.
		for i: int in [2, 1]:
			var side: float = -1.0 if i == 2 else 1.0
			var base: float = -1.03 * float(i)
			_leaf(crystal, base - 0.78, side * 0.07, base + 0.76, side * 0.36, 0.176, -side * 0.23, 0.82 - float(i) * 0.21, 6,
					side * 0.105)
			_leaf(wire, base - 0.55, side * 0.31, base + 0.76, side * 0.36, 0.044, -0.25 * side, 0.81, 6, side * 0.105)
		_strip(14, vapor, func(t: float) -> PackedFloat32Array:
			return _s(-0.15 - 2.79 * t, 0.0, 0.0, 0.0, 0.28 * (1.0 - t * t), 1.0 - t, 0.0, 0.1 * t, 6.0 * t, 0.09))
		if lotus:
			for side: float in [-1.0, 1.0]:
				_leaf(crystal, -0.55, 0.0, -1.56, 0.35 * side, 0.097, 0.075 * side, 0.85, 7, side * 0.078)
				_leaf(crystal, -0.49, 0.0, -1.1, 0.57 * side, 0.148, 0.043 * side, 1.0, 8, side * 0.055)
				_leaf(crystal, -0.51, 0.0, -0.42, 0.52 * side, 0.12, -0.14 * side)
				_leaf(wire, -0.49, 0.0, -1.02, 0.48 * side, 0.03, 0.0, 1.0, 6, side * 0.055)
				_glint(-1.12, side * 0.57, 0.09, 3.0, 0xff86be, 0.02, side * 0.055)
	# Shed chips of jade, gold leaf or amethyst.
	for i: int in 8:
		var z: float = (1.0 if i % 2 == 1 else -1.0) * (0.18 + 0.082 * float(i % 5))
		var size: float = 0.022 + 0.013 * float(i % 3)
		_strip(2, [[-1.0, mid if i % 3 != 0 else 0xffbd43, 0.88], [1.0, rim if i % 3 != 0 else pearl, 1.0]],
			func(t: float) -> PackedFloat32Array:
				return _s(-0.74 + t * size * 4.0, 0.0, z + t * size * 1.45 * sin(float(i) * 4.0), 0.0, size * sin(t * PI), 1.0, 0.0,
						0.075, float(i) * 0.37, -1.0))
	# A faint halo, a dark border, a white edge, a tinted bevel and a raised spine.
	var steel: Array = [[-1.9, mid, 0.0], [-1.16, mid, 0.39], [-1.05, ink, 1.0], [-0.93, pearl, 1.0], [-0.74, rim, 1.0],
		[-0.24, mid, 1.0, 0.08], [-0.07, pearl, 1.0, 0.103], [0.08, pearl, 1.0, 0.103], [0.22, deep, 1.0, 0.084],
		[0.73, mid, 1.0, 0.034], [0.93, pearl, 1.0], [1.06, ink, 1.0], [1.18, mid, 0.34], [1.9, mid, 0.0]]
	var edge: PackedVector2Array = PackedVector2Array([Vector2(-0.48, 0.166), Vector2(-0.18, 0.176), Vector2(0.67, 0.115),
		Vector2(1.12, 0.0)])
	if not jian:
		edge = PackedVector2Array([Vector2(-0.58, 0.11), Vector2(-0.24, 0.27), Vector2(0.25, 0.19), Vector2(0.48, 0.177),
			Vector2(1.04, 0.0)])
	var last: int = edge.size() - 1
	_strip(last, steel, func(t: float) -> PackedFloat32Array:
		var e: Vector2 = edge[roundi(t * float(last))]
		return _s(e.x, 0.0, 0.0 if jian else 0.17 * t * (1.0 - t), 0.0, e.y, 1.0, 0.0, 0.0, 0.0, 0.0))
	_leaf([[-1.0, ink, 1.0], [0.0, mid, 1.0], [1.0, ink, 1.0]], -1.08, 0.0, -0.25, 0.0, 0.104, 0.0, 1.0, 4)
	if jian:
		for i: int in 4:
			_leaf(brass, -0.91 + 0.105 * float(i), -0.074, -0.87 + 0.105 * float(i), 0.074, 0.023, 0.0, 1.0, 2)
		for side: float in [-1.0, 1.0]:
			_leaf(brass, -0.58, 0.03 * side, -0.24, 0.4 * side, 0.094, 0.087 * side)
			_leaf(brass, -0.48, 0.08 * side, -0.67, 0.31 * side, 0.066, -0.05 * side)
		_leaf(brass, -1.17, 0.0, -0.85, 0.0, 0.147, 0.0, 1.0, 2)
		_leaf(crystal, -1.11, 0.0, -0.92, 0.0, 0.084, 0.0, 1.0, 2)
	else:
		_strip(14, brass if lotus else crystal, func(t: float) -> PackedFloat32Array:
			var c: float = cos(t * TAU)
			var s: float = sin(t * TAU)
			return _s(-1.0 + 0.133 * c, 0.01, 0.133 * s, 0.042 * c, 0.042 * s, 1.0, 0.0, 0.0, 0.0, 0.0))
		if not lotus:
			for side: float in [-1.0, 1.0]:
				_leaf(crystal, -0.44, 0.0, -0.76, 0.314 * side, 0.092, 0.045 * side)
		_leaf(crystal, -0.32, 0.115, 0.28, -0.127, 0.055, 0.0, 1.0, 2)
		_leaf(crystal, -0.06, 0.196, 0.47, -0.09, 0.035, 0.0, 1.0, 2)
	_leaf(brass if jian or lotus else crystal, -0.71, 0.0, -0.14, 0.0, 0.168, 0.0, 1.0, 2)
	_leaf(crystal, -0.55, 0.0, -0.23, 0.0, 0.105, 0.0, 1.0, 2)
	_glint(-0.405, 0.0, 0.085, 0.0, rim, 0.0, 0.0)
	_glint(0.72 if jian else 0.54, -0.092, 0.105, 2.4, pearl, 0.0, 0.0)
	# The ridge comes down to a single point.
	var tip: float = edge[last].x
	for i: int in _v.size():
		if _v[i].x > 0.6:
			_v[i].y *= (tip - _v[i].x) / (tip - 0.6)


# Silk coils and gold whiskers weaving through a flying sword's wake.
func _coils(vapor: Array, wire: Array) -> void:
	for side: float in [-1.0, 1.0]:
		var length: float = 2.62 if side < 0.0 else 2.05
		_strip(22, vapor, func(t: float) -> PackedFloat32Array:
			var arch: float = sin(t * PI)
			return _s(-0.63 - length * t, 0.0, side * (0.19 * arch + 0.08 * t), 0.0, 0.31 * arch + 0.067 * (1.0 - t),
					1.0 - t * t, 0.0, side * (0.045 + 0.21 * t), side - 8.0 * t, 0.08))
		_strip(18, wire, func(t: float) -> PackedFloat32Array:
			return _s(-0.54 - length * t, 0.0, side * (0.195 + 0.125 * sin(t * 7.0)), 0.0, 0.036 * (1.0 - t * t), 1.0 - t, 0.0,
					side * 0.145, side - 9.0 * t, 0.12))
		_strip(18, [[-1.0, 0xffbb21, 0.0], [0.0, 0xffefaa, 0.97], [1.0, 0xffb834, 0.0]], func(t: float) -> PackedFloat32Array:
			var w: float = sin(PI * t)
			return _s(-0.63 - length * t, 0.015, side * (0.148 * w + 0.08 * t), 0.0, 0.017 * w, 1.0 - t * t, 0.0,
					side * (0.045 + 0.21 * t), side - 8.0 * t, 0.11))


# ---------------------------------------------------------------- the fan's silk and blossoms (r3sBlossom, r3sSilk)

## Five petals, each folded along a keel (fire: Phoenix Bloom's).
func _blossom(fire: bool) -> void:
	var outer: int = 0xe66b14 if fire else 0xe04682
	var inner: int = 0xebb632 if fire else 0xeb92ac
	var edge: int = 0xf2d98c if fire else 0xf2d4d2
	var base: int = 0xb31a24 if fire else 0x9e1240
	var face: Array = [[-1.0, edge, 0.96, 1.4], [-0.82, outer, 0.98, 0.8], [-0.32, inner, 0.98, 0.3], [0.0, edge, 0.95, 0.0],
		[0.09, base, 0.98, 0.0], [0.77, outer, 0.98, 1.0], [1.0, edge, 0.96, 1.7]]
	for i: int in 5:
		var c: float = cos(float(i) * PI * 0.4)
		var s: float = sin(float(i) * PI * 0.4)
		_strip(14, face, func(t: float) -> PackedFloat32Array:
			var arch: float = maxf(0.0, sin(t * PI))
			var w: float = 7.7 * pow(arch, 0.62) * (0.48 + 0.83 * t)
			var d: float = 19.0 * t
			var z: float = 2.1 * arch
			return _s(c * d - s * z, 1.0 + 4.0 * t * t, s * d + c * z, -s * w, c * w, 1.0, c * t, s * t, float(i), 0.025))
	_glint(0.0, 0.0, 3.2, 0.0, 0xf0cb6a if fire else 0xf2c6d4, 0.0, 0.0)


## Two curling streamers and loose petals behind a blossom; on fire, a fan of feathers either side.
func _silk(fire: bool) -> void:
	var rose: int = 0xe04814 if fire else 0xdf2e6a
	var peach: int = 0xeba426 if fire else 0xeb78ad
	var ribbon: Array = [[-1.0, rose, 0.0], [-0.63, rose, 0.45], [-0.19, peach, 0.78], [0.1, 0xf0d29c if fire else 0xf0ced8, 0.85],
		[0.32, peach, 0.6], [1.0, rose, 0.0]]
	var thread: Array = [[-1.0, peach, 0.0], [0.0, 0xedd27c if fire else 0xf0c2d4, 0.82], [1.0, peach, 0.0]]
	for side: float in [-1.0, 1.0]:
		var phase: float = side * 1.4
		var ln: float = 95.0 if side > 0.0 else 80.0
		_strip(28, ribbon, func(t: float) -> PackedFloat32Array:
			var b: float = sin(PI * t)
			return _s(-ln * t, 2.0 + side * 3.0 * b, side * (6.0 + 5.0 * b + 4.0 * sin(7.0 * t)), 0.0, 7.0 * b + 4.0 * (1.0 - t),
					1.0 - t * t, 0.0, 8.0 * t, phase - 8.0 * t, 0.08))
		_strip(21, thread, func(t: float) -> PackedFloat32Array:
			return _s(-ln * t, 3.0, side * (4.0 + 12.0 * sin(3.0 * t)), 0.0, 1.25, 1.0 - t * t, 0.0, 6.0 * t, phase - 5.0 * t, 0.1))
		if fire:
			for j: int in 3:
				var l: float = 24.0 + 11.0 * float(j)
				_strip(14, ribbon, func(t: float) -> PackedFloat32Array:
					var b: float = sin(t * PI)
					return _s(-l * t, 3.0 + 9.0 * b, side * (5.0 + (23.0 - 5.0 * float(j)) * t + 9.0 * b), side * b * 4.0, 5.0 * b,
							1.0 - 0.45 * t, 0.0, 3.0 * t, float(j) + side * 2.0 - 4.0 * t, 0.11))
	for j: int in 7:
		var side: float = 1.0 if j % 2 == 1 else -1.0
		var z: float = side * (7.0 + 6.0 * float(j % 3))
		_strip(5, [[-1.0, rose, 0.6], [0.0, peach, 1.0], [1.0, 0xffedd3, 0.92]], func(t: float) -> PackedFloat32Array:
			return _s(-20.0 - 10.0 * float(j) + 7.0 * t, 3.0 + float(j % 3), z + side * 4.0 * t, -side * sin(t * PI),
					1.9 * sin(t * PI), 1.0, 3.0, 5.0, float(j) * 1.86, 0.28))


# ---------------------------------------------------------------- the brush's ink (r3sInkStroke)

## Three slipping brush hairs behind a wet bead of ink, on a verge of bare paper (fire: the burning script).
func _ink(fire: bool) -> void:
	var shell: int = 0xe65e28 if fire else 0xe6cfa4
	var ink: int = 0x0d101b
	var gold: int = 0xe6b44a
	var wash: Array = [[-1.0, shell, 0.0], [-0.76, shell, 0.93], [-0.6, ink, 1.0], [0.0, ink, 1.0],
		[0.33, 0xd92e16 if fire else 0x424250, 1.0], [0.6, ink, 0.93], [1.0, shell, 0.0]]
	_strip(34, wash, func(t: float) -> PackedFloat32Array:
		return _s(-98.0 * t, 0.0, 8.0 * sin(7.0 * t) * t, 0.0, (1.0 - t) * (10.0 + 4.0 * sin(t * 29.0)), 1.0 - t * t, 0.0, 8.0 * t,
				1.0 - 6.0 * t, 0.02))
	for side: float in [-1.0, 1.0]:
		_strip(22, [[-1.0, ink, 0.25], [0.0, gold if fire else ink, 1.0], [1.0, shell, 0.7]],
			func(t: float) -> PackedFloat32Array:
				return _s(-81.0 * t, 1.0, side * (4.0 + 7.0 * sin(4.0 * t)), 0.0, 3.0 * (1.0 - t), 1.0 - t * t, 0.0, 7.0 * t,
						side - 7.0 * t, 0.05))
	for j: int in 13:
		var z: float = (1.0 if j % 2 == 1 else -1.0) * (7.0 + 8.0 * pow(sin(float(j) * 8.0), 2.0))
		var r: float = 0.65 + float(j % 3) * 0.71
		_strip(5, [[-1.0, shell, 0.8], [0.0, ink, 1.0], [1.0, ink, 1.0]], func(t: float) -> PackedFloat32Array:
			return _s(-8.0 - float(j) * 5.3 - r * 4.0 * t, 1.0, z, 0.0, r * sin(t * PI), 0.94, 2.0, 4.0, float(j), 0.2))
	var tip: Array = [[-1.0, shell, 0.85], [-0.8, ink, 1.0], [-0.17, ink, 1.0], [0.12, 0xe53713 if fire else 0x282a35, 1.0],
		[0.75, ink, 1.0], [1.0, gold, 1.0]]
	_strip(32, tip, func(t: float) -> PackedFloat32Array:
		var w: float = (1.0 - t * t) * 6.0
		var c: float = cos(t * 6.6)
		var s: float = sin(t * 6.6)
		var r: float = 5.0 + 7.0 * t
		return _s(c * r, 2.0 + t, s * r, c * w, s * w, 1.0, 0.0, 0.0, 0.0, 0.0))
	_glint(6.0, -5.0, 2.0, 0.0, gold, 0.0, 0.0)


# ---------------------------------------------------------------- Azure Dragon Lunge (r3sDragon)

# A point of the dragon: everything behind the head swims with one wave, so scales and fins stay on its spine.
static func _curl(x: float, y: float, z: float, dx: float, dz: float, a: float, pulse: float) -> PackedFloat32Array:
	var d: float = maxf(0.0, -x / 158.0)
	return _s(x, y, z, dx, dz, a, 0.0, 18.0 * minf(1.0, 2.0 * d), -11.0 * d, pulse)


func _dragon() -> void:
	var navy: int = 0x091b54
	var blue: int = 0x006cee
	var ice: int = 0x6dfaff
	var pearl: int = 0xfffce1
	var gold: int = 0xffae26
	var fin: Array = [[-1.0, navy, 0.0], [-0.56, blue, 0.9], [0.0, ice, 1.0, 2.0], [0.54, pearl, 0.98], [1.0, ice, 0.0]]
	var foil: Array = [[-1.0, navy, 0.6], [-0.72, gold, 1.0], [0.0, pearl, 1.0, 1.5], [0.8, gold, 1.0], [1.0, navy, 0.7]]
	var spine: Array = [[-1.38, blue, 0.0], [-1.0, ice, 1.0], [-0.83, navy, 1.0], [-0.46, blue, 1.0, 3.0],
		[0.0, ice, 1.0, 7.0], [0.23, blue, 1.0, 4.0], [0.76, navy, 1.0], [1.0, ice, 1.0], [1.5, blue, 0.0]]
	for s: float in [-1.0, 1.0]:
		_strip(40, fin, func(t: float) -> PackedFloat32Array:
			return _curl(-158.0 * t, 0.0, s * (7.0 + 14.0 * sin(t * 5.0)), 0.0, 7.0 + 6.0 * sin(t * 8.0), 1.0 - t * t, 0.19))
		_strip(36, foil, func(t: float) -> PackedFloat32Array:
			return _curl(-152.0 * t, 2.0, s * (17.0 + 5.0 * cos(t * 13.0)), 0.0, 1.4, 0.9 * (1.0 - t * t), 0.1))
	_strip(56, spine, func(t: float) -> PackedFloat32Array:
		return _curl(-158.0 * t, 0.0, 0.0, 0.0, 15.0 * (1.0 - t * t) * (0.91 - 0.37 * t), 1.0 - pow(t, 5.0), 0.05))
	for s: float in [-1.0, 1.0]:
		for i: int in range(9, -1, -1):
			var x: float = -17.0 - 12.0 * float(i)
			var k: float = 1.0 - float(i) * 0.082
			_strip(6, foil if i % 3 == 0 else fin, func(t: float) -> PackedFloat32Array:
				return _curl(x - (8.0 * t + 4.0 * t * t) * k, 6.0 - 4.0 * t, s * 12.0 * t * k, 3.0 * k, 0.0, 0.91, 0.1))
		for j: int in 3:
			var fj: float = float(j)
			_strip(12, fin, func(t: float) -> PackedFloat32Array:
				return _curl(7.0 - (65.0 - 10.0 * fj) * t, 3.0, s * (8.0 + 8.0 * fj * t + 12.0 * sin(3.5 * t)), 0.0,
						7.0 * (1.0 - t * t), 1.0, 0.07))
		_strip(10, foil, func(t: float) -> PackedFloat32Array:
			return _curl(2.0 - 41.0 * t, 10.0, s * (7.0 + t * 18.0 + 4.0 * sin(t * 5.0)), 0.0, 4.0 * (1.0 - t * t), 1.0, 0.0))
		_strip(5, foil, func(t: float) -> PackedFloat32Array:
			return _curl(-12.0 - 12.0 * t, 10.0, s * (17.0 + 14.0 * t), 0.0, 2.6 * (1.0 - t * t), 1.0, 0.0))
	_strip(16, spine, func(t: float) -> PackedFloat32Array:
		return _s(-12.0 + t * 39.0, 5.0, 0.0, 0.0, 9.0 + 9.0 * sin(t * 5.0) * (1.0 - t), 1.0, 0.0, 0.0, 0.0, 0.0))
	for s: float in [-1.0, 1.0]:
		_strip(6, foil, func(t: float) -> PackedFloat32Array:
			return _s(14.0 - t * 16.0, 11.0, s * (4.0 + 8.0 * t), 0.0, 3.0 * sin(t * PI), 1.0, 0.0, 0.0, 0.0, 0.0))
		_glint(9.0, s * 6.0, 3.2, 0.0, gold, 0.0, 0.0)
		_strip(24, foil, func(t: float) -> PackedFloat32Array:
			return _s(24.0 - 87.0 * t, 6.0, s * (6.0 + 29.0 * sin(t * 3.5) + 19.0 * t), 0.0, 1.6 * (1.0 - t * t), 1.0 - t * t, 0.0,
					9.0 * t, 4.0 * t, 0.06))
	_strip(4, foil, func(t: float) -> PackedFloat32Array:
		return _s(16.0 - 22.0 * t, 13.0, 0.0, 0.0, 4.0 * sin(t * PI), 1.0, 0.0, 0.0, 0.0, 0.0))
	_glint(3.0, 0.0, 4.0, 2.0, ice, 0.0, 0.0)


# ---------------------------------------------------------------- the plain shapes (r3sBuild)

static func _plain(id: String) -> ArrayMesh:
	var v: PackedVector3Array = PackedVector3Array()
	var c: PackedColorArray = PackedColorArray()
	match id:
		"petals":
			for i: int in 5:
				_oval(v, c, Vector2(8.0, 0.0), Vector2(8.0, 3.0), float(i) * TAU / 5.0, 0.0, Color.WHITE)
		"paper":
			_rect(v, c, -6.0, 6.0, -9.0, 9.0, 0.0, Color.WHITE)
		"mark":
			_rect(v, c, -1.5, 1.5, -6.0, 6.0, 0.35, Color.WHITE)
			_rect(v, c, -4.0, 4.0, -4.0, -2.0, 0.35, Color.WHITE)
		"feather":
			_oval(v, c, Vector2.ZERO, Vector2(13.0, 4.5), 0.0, 0.0, _hex(0xff6a3d))
			_rect(v, c, -12.5, 12.5, -0.6, 0.6, 0.7, _hex(0xffd36b))
		_:
			_solid(v, c, HeldDraw._sph(8.0, 12, 8), -2.0, _hex(0xc77a3a))
			_solid(v, c, HeldDraw._sph(5.2, 12, 8), 7.0, _hex(0xd98d47))
			_solid(v, c, HeldDraw._cyl(6.0, 6.0, 2.6, 10), 3.2, _hex(0xa3282a))
			_solid(v, c, HeldDraw._sph(2.4, 8, 5), 12.5, _hex(0x6b3b1a))
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_COLOR] = c
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


static func _rect(v: PackedVector3Array, c: PackedColorArray, x0: float, x1: float, z0: float, z1: float, y: float,
		col: Color) -> void:
	v.append_array(PackedVector3Array([Vector3(x0, y, z0), Vector3(x1, y, z0), Vector3(x1, y, z1), Vector3(x0, y, z0),
		Vector3(x1, y, z1), Vector3(x0, y, z1)]))
	for i: int in 6:
		c.append(col)


static func _oval(v: PackedVector3Array, c: PackedColorArray, at: Vector2, size: Vector2, turn: float, y: float,
		col: Color) -> void:
	for i: int in 16:
		for p: Vector2 in [at, at + size * Vector2.from_angle(float(i) * TAU / 16.0),
				at + size * Vector2.from_angle(float(i + 1) * TAU / 16.0)]:
			var q: Vector2 = p.rotated(turn)
			v.append(Vector3(q.x, y, q.y))
			c.append(col)


static func _solid(v: PackedVector3Array, c: PackedColorArray, src: PrimitiveMesh, up: float, col: Color) -> void:
	var arr: Array = src.get_mesh_arrays()
	var sv: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	for k: int in idx:
		v.append(sv[k] + Vector3(0.0, up, 0.0))
		c.append(col)
