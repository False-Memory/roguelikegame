class_name ArtDraw
extends Node3D
## The brush and light primitives the fight's effects are drawn with, as the browser game's r3artfx.js builds them
## (its pooled vertex batches: light added to the picture, solid colour over it, ink), and the glowing sprites of
## r3fx.js (halo, smoke, beams, ink blots). The browser game writes every vertex of every band, ring, wall and
## ribbon on the CPU each frame; here each of them is ONE copy in an instanced draw and its shader makes the shape,
## so a frame writes a few numbers per shape and nothing more (GDScript is too slow for the vertices).
##
## A sheet is a band along a curve around a centre (cx, cz): at u in [0, 1] the angle th0 + th1 u + th2 u(1-u), the
## distance d0 + d1 u, the height y0 + y1 u + y2 u(1-u); across it (v in [0, 1]) wn wide, flat on the ground or
## turned to the camera, and wl higher at v = 1 (a wall). Its alpha goes from a0 to a1 along it and is times av at
## v = 1. A ring, an arc band, a soft disc, a wall, a dome's layer and the browser game's ribbons are all sheets.
## A segment is a ribbon between two points (bolts, lines, the storms' trails); a sprite faces the camera (a soft
## fan, the glow texture, a four-rayed spark); a cut is the brush stroke of a sweep (r3vMakeCuts' shader).
## Every batch is capped (ViewBatch.limit); what passes the cap in a frame is not drawn.
##
## It reads nothing of the fight: its callers (FightFx) give it positions and colours.

## The shape of a sheet across its length (r3vStrip's prof): 0 constant, 1 soft ends, 2 wide to a point, 3 a point
## to wide, 4 a leaf. FACING (added) turns the band to the camera instead of laying it flat.
const FACING: float = 8.0
const SEGS: int = 48

const _SHEET_V: String = """
vec3 s_at(float u, mat4 m) {
	float th = m[0].x + m[0].y * u + m[0].z * u * (1.0 - u);
	float d = m[1].x + m[1].y * u;
	return vec3(m[3].x + cos(th) * d, m[3].y + m[2].x * u + m[2].y * u * (1.0 - u), m[3].z + sin(th) * d);
}
float s_prof(float p, float u) {
	if (p < 0.5) return 1.0;
	if (p < 1.5) return 0.25 + 0.75 * sin(3.14159265 * u);
	if (p < 2.5) return max(0.03, 1.0 - u);
	if (p < 3.5) return 0.03 + 0.97 * u;
	return max(0.03, sin(3.14159265 * u));
}
varying float v_a;
void vertex() {
	mat4 m = MODEL_MATRIX;
	float u = UV.x;
	float v = UV.y;
	vec3 p = s_at(u, m);
	vec3 t = s_at(min(u + 0.01, 1.0), m) - s_at(max(u - 0.01, 0.0), m);
	float mode = INSTANCE_CUSTOM.x;
	vec3 side = vec3(t.z, 0.0, -t.x);
	if (mode >= 7.5) {
		side = cross(t, INV_VIEW_MATRIX[3].xyz - p);
		mode -= 8.0;
	}
	float l = length(side);
	side = l > 0.00001 ? side / l : vec3(1.0, 0.0, 0.0);
	VERTEX = p + side * ((v - 0.5) * m[1].z * s_prof(mode, u)) + vec3(0.0, m[2].z * v, 0.0);
	v_a = mix(INSTANCE_CUSTOM.y, INSTANCE_CUSTOM.z, u) * mix(1.0, INSTANCE_CUSTOM.w, v);
}
void fragment() {
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(v_a * COLOR.a, 0.0, 1.0);
}
"""

const _SEG_V: String = """
varying float v_a;
void vertex() {
	mat4 m = MODEL_MATRIX;
	vec3 a = m[0].xyz;
	vec3 b = m[1].xyz;
	float u = UV.x;
	vec3 p = mix(a, b, u);
	vec3 t = b - a;
	vec3 side = m[2].z > 0.5 ? vec3(t.z, 0.0, -t.x) : cross(t, INV_VIEW_MATRIX[3].xyz - p);
	float l = length(side);
	side = l > 0.00001 ? side / l : vec3(1.0, 0.0, 0.0);
	VERTEX = p + side * ((UV.y - 0.5) * mix(m[2].x, m[2].y, u));
	v_a = mix(INSTANCE_CUSTOM.x, INSTANCE_CUSTOM.y, u);
}
void fragment() {
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(v_a * COLOR.a, 0.0, 1.0);
}
"""

## A sprite facing the camera: x a fan from INSTANCE_CUSTOM.x in the middle to .y at the edge (r3vGlowBill), the
## glow texture's falloff (r3core.js r3Glow: full, 0.45 a third out, none at the edge) or a four-rayed spark
## (r3vSpark: two rays across, two longer ones up and down), chosen by INSTANCE_CUSTOM.z (0, 1, 2).
const _BILL: String = """
varying vec4 v_c;
void vertex() {
	v_c = INSTANCE_CUSTOM;
}
void fragment() {
	vec2 q = (UV - 0.5) * 2.0;
	float d = length(q);
	float a = 0.0;
	if (v_c.z < 0.5) {
		a = d < 1.0 ? mix(v_c.x, v_c.y, d) : 0.0;
	} else if (v_c.z < 1.5) {
		a = d < 0.03 ? 1.0 : (d < 0.35 ? mix(1.0, 0.45, (d - 0.03) / 0.32) : mix(0.45, 0.0, min(1.0, (d - 0.35) / 0.65)));
		a *= v_c.x;
	} else {
		vec2 s = q * 1.4;
		float h = abs(s.x) < 1.0 && abs(s.y) < 0.15 * (1.0 - abs(s.x)) ? 1.0 - abs(s.x) : 0.0;
		float w = abs(s.y) < 1.4 && abs(s.x) < 0.12 * (1.0 - abs(s.y) / 1.4) ? 1.0 - abs(s.y) / 1.4 : 0.0;
		a = max(h, w) * v_c.x;
	}
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(a * COLOR.a, 0.0, 1.0);
}
"""

## r3vMakeCuts: the dry-brush cut of a sweep, its wash, gold threads and edge, drawn on one band. MODEL_MATRIX[0]:
## centre x, centre z, the angle it starts at; [1]: its span, radius and width; INSTANCE_CUSTOM: its age u (0 new,
## 1 gone) and its palette (0 jade, 1 sun, 2 silk, 3 aurora).
const _CUT: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, blend_premul_alpha;
uniform sampler2D grain : filter_linear, repeat_enable;
varying vec4 brush;
void vertex() {
	mat4 m = MODEL_MATRIX;
	float t = UV.x;
	float u = INSTANCE_CUSTOM.x;
	float a = m[0].z + m[1].x * t;
	float d = m[1].y * (1.0 - 0.09 * (1.0 - t) * (1.0 - t) + 0.022 * sin(t * 5.0 + u * 4.0));
	float y = 17.0 + 21.0 * (1.0 - t) + 7.0 * sin(t * 4.0 + u * 3.0);
	float off = mix(-0.48, 1.49, UV.y);
	float r = d - off * m[1].z;
	VERTEX = vec3(m[0].x + cos(a) * r, y - 9.0 * UV.y, m[0].y + sin(a) * r);
	brush = vec4(t * (1.0 - 0.35 * off), off, u, INSTANCE_CUSTOM.y);
}
float line(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
void fragment() {
	float y = brush.y;
	float t = brush.x / (1.0 - 0.35 * y);
	float u = brush.z;
	float style = brush.w;
	float arc = max(0.0, sin(3.141593 * t));
	float pressure = arc * (0.48 + 1.06 * t);
	float fade = smoothstep(0.0, 0.55, 1.0 - u) * smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.94, 1.0, t));
	float aa = clamp(0.66 * fwidth(y), 0.006, 0.14);
	float s = t - 0.48 * u;
	float v = y + 0.11 * sin(8.0 * t - 4.0 * u) - 0.23 * pressure;
	vec3 wide = texture(grain, vec2(s * 0.087, v * 0.044)).rgb - 0.5;
	vec3 dry = texture(grain, vec2(s * 0.18, v * 0.58 + wide.r * 0.024)).rgb - 0.5;
	float bristle = wide.g * 0.46 + dry.r * 0.34 + dry.g * 0.14;
	float width = pressure * (0.77 + 0.14 * sin(12.0 * t + u * 6.0) + bristle);
	float wash = smoothstep(-aa, 0.10, y) * (1.0 - smoothstep(0.33 * width, width + 0.05, y));
	float spill = smoothstep(0.13, 0.5, y) * (1.0 - smoothstep(0.54 * pressure, 1.38 * pressure + 0.01, y));
	spill *= smoothstep(-0.21, 0.41, bristle + 0.12 * sin(v * 47.0 + t * 8.0));
	float edge = y + (0.075 * sin(5.0 * t + u * 2.0) - 0.06) * arc;
	float cut = line(edge, 0.032 * pressure + 0.008, aa);
	float bevel = line(edge - 0.078 * pressure, 0.111 * pressure, aa);
	float halo = exp(-abs(edge) * 7.0) * arc * smoothstep(-0.47, -0.2, y);
	float rift = y - pressure * (0.35 + 0.14 * sin(9.0 * t - 3.0 * u) + 0.08 * wide.r);
	float split = line(rift, 0.046 * arc, aa) * smoothstep(0.14, 0.34, t);
	float hair = line(rift - 0.125 * arc, 0.012 * arc, aa) * (0.54 + dry.b);
	float thread = y + arc * (0.18 + 0.09 * cos(8.0 * t + u * 3.0)) - 0.12 * (1.0 - t);
	float foil = line(thread, 0.016 * arc, aa) + line(thread + 0.055 * arc, 0.005, aa) * 0.46;
	float silk = line(y - pressure * (0.81 + 0.18 * cos(8.0 * t - 4.0 * u)), 0.012 * arc, aa);
	float trace = line(y - pressure * (1.04 + 0.21 * sin(7.0 * t + u * 3.0)), 0.012 * arc, aa);
	float sparks = smoothstep(0.20, 0.53, bristle) * wash;
	vec3 ink = vec3(0.016, 0.16, 0.145);
	vec3 body = vec3(0.14, 0.88, 0.58);
	vec3 light = vec3(0.80, 1.0, 0.39);
	vec3 gold = vec3(1.0, 0.74, 0.27);
	if (style > 0.5) {
		ink = vec3(0.29, 0.065, 0.024);
		body = vec3(1.0, 0.34, 0.04);
		light = vec3(1.0, 0.83, 0.23);
	}
	if (style > 1.5) {
		ink = vec3(0.26, 0.014, 0.12);
		body = vec3(1.0, 0.09, 0.31);
		light = vec3(1.0, 0.55, 0.75);
		gold = style > 2.5 ? vec3(0.27, 1.0, 0.82) : vec3(1.0, 0.71, 0.36);
	}
	float pigment = clamp(wash * (0.81 + bristle) + bevel * 0.95 + foil * 0.64 + spill * 0.72, 0.0, 1.0);
	vec3 rgb = ink * pigment + body * (wash * (0.54 + bristle * 0.85) + halo * 0.32 + sparks * 0.30 + spill * 0.58
			+ trace * 0.44);
	rgb = mix(rgb, ink * 0.68, split * 0.86);
	rgb += light * (0.38 * bevel + 0.28 * halo + 0.32 * hair) + vec3(0.92, 0.91, 0.80) * cut * 0.74;
	rgb += gold * (foil * 0.78 + silk * (0.42 + wide.b * 0.7) + 0.18 * exp(-abs(thread) * 35.0));
	if (style > 2.5) {
		float band = y - pressure * (0.77 + 0.21 * sin(8.0 * t + u * 4.0));
		rgb += vec3(0.14, 0.84, 0.60) * line(band, 0.085 * pressure, aa);
		rgb += vec3(0.92, 0.58, 0.12) * line(rift, 0.068 * pressure, aa);
	}
	float strength = fade * (0.58 + 0.36 * t);
	ALBEDO = rgb * strength;
	ALPHA = clamp(pigment * fade, 0.0, 1.0);
}
"""

## An ink blot on the ground (r3fx.js r3xTexBlot: a round middle and sixteen drops around it), its alpha times
## the copy's. Normal blending, as the browser game's decals at half opacity.
const _BLOT: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never;
uniform sampler2D blot : filter_linear;
void fragment() {
	ALBEDO = COLOR.rgb;
	ALPHA = COLOR.a * texture(blot, UV).a;
}
"""

## The glow texture blended over the picture, not added (r3fx.js smoke: its glow map at half opacity).
const _SMOKE: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never;
void fragment() {
	float d = length(UV - 0.5) * 2.0;
	float a = d < 0.03 ? 1.0 : (d < 0.35 ? mix(1.0, 0.45, (d - 0.03) / 0.32) : mix(0.45, 0.0, min(1.0, (d - 0.35) / 0.65)));
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(COLOR.a * a, 0.0, 1.0);
}
"""

## Light added to the picture (the browser game's r3vA and additive pools), colour laid over it (r3vS) and ink
## over that (r3vD): one sheet and one segment batch of each, drawn in that order.
var sheet_add: ViewBatch
var sheet_mix: ViewBatch
var sheet_ink: ViewBatch
var seg_add: ViewBatch
var seg_mix: ViewBatch
var seg_ink: ViewBatch
var bill: ViewBatch
var smoke: ViewBatch
var cut: ViewBatch
var blot: ViewBatch
var spike: ViewBatch
var _all: Array[ViewBatch] = []
## The camera's right and up (sprites face it) and where it is.
var cam_basis: Basis = Basis.IDENTITY
var cam_pos: Vector3 = Vector3.ZERO
var _sprite: Basis = Basis.IDENTITY

static var _grain: ImageTexture = null
static var _blot: ImageTexture = null


func _init(caps: Dictionary = {}) -> void:
	name = "ArtDraw"
	var sheet: ArrayMesh = _strip_mesh(SEGS)
	var seg: ArrayMesh = _strip_mesh(1)
	var quad: PlaneMesh = PlaneMesh.new()
	quad.size = Vector2(1.0, 1.0)
	var cone: CylinderMesh = CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 1.0
	cone.height = 1.0
	cone.radial_segments = 5
	cone.rings = 1
	sheet_add = _batch(sheet, _shader("blend_add", _SHEET_V, 6), int(ViewData.num(caps, "sheets", 1200.0)))
	sheet_mix = _batch(sheet, _shader("blend_mix", _SHEET_V, 5), int(ViewData.num(caps, "sheets", 1200.0)))
	sheet_ink = _batch(sheet, _shader("blend_mix", _SHEET_V, 8), int(ViewData.num(caps, "ink", 400.0)))
	seg_add = _batch(seg, _shader("blend_add", _SEG_V, 6), int(ViewData.num(caps, "segments", 1200.0)))
	seg_mix = _batch(seg, _shader("blend_mix", _SEG_V, 5), int(ViewData.num(caps, "segments", 1200.0)))
	seg_ink = _batch(seg, _shader("blend_mix", _SEG_V, 8), int(ViewData.num(caps, "ink", 400.0)))
	bill = _batch(quad, _plain(_BILL, "blend_add", 10), int(ViewData.num(caps, "sprites", 1600.0)))
	smoke = _batch(quad, _plain(_SMOKE, "", 7), int(ViewData.num(caps, "smoke", 320.0)))
	cut = _batch(sheet, _cut_mat(), int(ViewData.num(caps, "cuts", 64.0)))
	blot = _batch(quad, _blot_mat(), int(ViewData.num(caps, "blots", 160.0)))
	spike = _batch(cone, _plain("", "", 8), int(ViewData.num(caps, "spikes", 200.0)))
	_all = [sheet_add, sheet_mix, sheet_ink, seg_add, seg_mix, seg_ink, bill, smoke, cut, blot, spike]


func _batch(mesh: Mesh, mat: Material, limit: int) -> ViewBatch:
	var b: ViewBatch = ViewBatch.new(self, mesh, mat, 32, true)
	b.limit = maxi(1, limit)
	# The shaders make the shapes from the copies' numbers (not a transform): Godot must not cull by them.
	b.mm.custom_aabb = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
	return b


## A strip n segments long and one across: UV.x along it, UV.y across.
static func _strip_mesh(n: int) -> ArrayMesh:
	var v: PackedVector3Array = PackedVector3Array()
	var uv: PackedVector2Array = PackedVector2Array()
	var idx: PackedInt32Array = PackedInt32Array()
	for i: int in n + 1:
		var u: float = float(i) / float(n)
		v.append(Vector3(u, 0.0, 0.0))
		v.append(Vector3(u, 0.0, 1.0))
		uv.append(Vector2(u, 0.0))
		uv.append(Vector2(u, 1.0))
		if i > 0:
			var o: int = (i - 1) * 2
			idx.append_array(PackedInt32Array([o, o + 1, o + 2, o + 1, o + 3, o + 2]))
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.custom_aabb = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
	return m


static var _shaders: Dictionary = {}


static func _shader(blend: String, body: String, order: int) -> ShaderMaterial:
	var key: String = blend + str(body.length())
	var sh: Shader = _shaders.get(key, null)
	if sh == null:
		sh = Shader.new()
		sh.code = "shader_type spatial;\nrender_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, " + \
				"world_vertex_coords, %s;\n%s" % [blend, body]
		_shaders[key] = sh
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = sh
	m.render_priority = order
	return m


## A sprite or plain material: body after its render mode (an empty body: the copy's colour).
static func _plain(body: String, blend: String, order: int) -> ShaderMaterial:
	var key: String = "plain" + blend + str(body.length())
	var sh: Shader = _shaders.get(key, null)
	if sh == null:
		sh = Shader.new()
		var mode: String = "unshaded, fog_disabled, cull_disabled, depth_draw_never" + (", " + blend if blend != "" else "")
		var code: String = body
		if code == "":
			code = "void fragment() {\n\tALBEDO = COLOR.rgb;\n\tALPHA = COLOR.a;\n}\n"
		elif code.begins_with("shader_type"):
			code = code.substr(code.find(";", code.find("render_mode")) + 1)
		sh.code = "shader_type spatial;\nrender_mode %s;\n%s" % [mode, code]
		_shaders[key] = sh
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = sh
	m.render_priority = order
	return m


static func _cut_mat() -> ShaderMaterial:
	var sh: Shader = _shaders.get("cut", null)
	if sh == null:
		sh = Shader.new()
		sh.code = _CUT
		_shaders["cut"] = sh
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = sh
	m.render_priority = 6
	m.set_shader_parameter("grain", grain_texture())
	return m


static func _blot_mat() -> ShaderMaterial:
	var sh: Shader = _shaders.get("blot", null)
	if sh == null:
		sh = Shader.new()
		sh.code = _BLOT
		_shaders["blot"] = sh
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = sh
	m.render_priority = 2
	m.set_shader_parameter("blot", blot_texture())
	return m


## r3vH: the browser game's hash of a whole number and a seed, in [0, 1) (a picture's own numbers, never the
## fight's).
static func hash01(i: float, seed: float) -> float:
	var s: float = sin(i * 127.1 + seed * 311.7) * 43758.5453
	return s - floorf(s)


## The brush's grain (r3vMakeCuts: 128 x 128 bytes of r3vH(i, 3)), made once.
static func grain_texture() -> ImageTexture:
	if _grain == null:
		var bytes: PackedByteArray = PackedByteArray()
		bytes.resize(128 * 128 * 4)
		for i: int in bytes.size():
			bytes[i] = int(hash01(float(i), 3.0) * 256.0) & 255
		_grain = ImageTexture.create_from_image(Image.create_from_data(128, 128, false, Image.FORMAT_RGBA8, bytes))
	return _grain


## r3xTexBlot: a disc of radius 15 in the middle of 64 x 64 and sixteen drops (seed 7, its own generator), made once.
static func blot_texture() -> ImageTexture:
	if _blot == null:
		var img: Image = Image.create(64, 64, false, Image.FORMAT_RGBA8)
		img.fill(Color(1.0, 1.0, 1.0, 0.0))
		var s: int = 7
		var blobs: PackedFloat32Array = PackedFloat32Array([32.0, 32.0, 15.0])
		for i: int in 16:
			s = (s * 16807) % 2147483647
			var a: float = float(s) / 2147483647.0 * 6.28
			s = (s * 16807) % 2147483647
			var d: float = 10.0 + float(s) / 2147483647.0 * 17.0
			s = (s * 16807) % 2147483647
			var r: float = 2.0 + float(s) / 2147483647.0 * 6.0
			blobs.append_array(PackedFloat32Array([32.0 + cos(a) * d, 32.0 + sin(a) * d, r]))
		for y: int in 64:
			for x: int in 64:
				var cov: float = 0.0
				for b: int in floori(blobs.size() / 3.0):
					var dx: float = float(x) + 0.5 - blobs[b * 3]
					var dy: float = float(y) + 0.5 - blobs[b * 3 + 1]
					cov = maxf(cov, clampf(blobs[b * 3 + 2] - sqrt(dx * dx + dy * dy) + 0.5, 0.0, 1.0))
				if cov > 0.0:
					img.set_pixel(x, y, Color(1.0, 1.0, 1.0, cov))
		_blot = ImageTexture.create_from_image(img)
	return _blot


## A new frame: every batch empties; cam: the camera whose sprites face it.
func begin(cam: Camera3D) -> void:
	if cam != null:
		cam_basis = cam.transform.basis
		cam_pos = cam.transform.origin
	# A 1 x 1 plane lies in x and z: its x goes along the camera's right, its z along the camera's up, and its
	# normal toward the camera.
	_sprite = Basis(cam_basis.x, cam_basis.z, cam_basis.y)
	for b: ViewBatch in _all:
		b.begin()


func end() -> void:
	for b: ViewBatch in _all:
		b.end()


## A sheet (see the class's note). mode: a profile 0 to 4, plus FACING to turn it to the camera.
func sheet(b: ViewBatch, cx: float, cz: float, th0: float, th1: float, th2: float, d0: float, d1: float, y0: float,
		y1: float, y2: float, wn: float, wl: float, mode: float, col: Color, a0: float, a1: float, av: float) -> void:
	if a0 <= 0.0 and a1 <= 0.0:
		return
	b.add_basis(Basis(Vector3(th0, th1, th2), Vector3(d0, d1, wn), Vector3(y1, y2, wl)), cx, y0, cz, col,
			Color(mode, a0, a1, av))


## r3vArc: a band along a circle of radius r from angle a0 to a1, w wide, its outer edge lift higher; alpha al0 to
## al1 along it.
func arc(b: ViewBatch, x: float, z: float, y: float, r: float, a0: float, a1: float, w: float, lift: float, col: Color,
		al0: float, al1: float) -> void:
	var ri: float = maxf(0.5, r - w * 0.5)
	var ro: float = r + w * 0.5
	sheet(b, x, z, a0, a1 - a0, 0.0, (ri + ro) * 0.5, 0.0, y, 0.0, 0.0, ro - ri, lift, 0.0, col, al0, al1, 1.0)


## r3vRing: a crisp band and, on the light batch, a soft falloff just outside it.
func ring(b: ViewBatch, x: float, z: float, y: float, r: float, w: float, col: Color, a: float) -> void:
	arc(b, x, z, y, r, 0.0, TAU, w, 0.0, col, a, a)
	if b == sheet_add and w > 2.5:
		var fw: float = minf(20.0, w * 2.2)
		var ri: float = r + w * 0.5
		sheet(b, x, z, 0.0, TAU, 0.0, ri + fw * 0.5, 0.0, y, 0.0, 0.0, fw, 0.0, 0.0, col, a * 0.3, a * 0.3, 0.0)


## r3vGlowFlat: a soft disc on the ground, aC in the middle and none at the edge.
func glow_flat(b: ViewBatch, x: float, z: float, y: float, r: float, col: Color, ac: float) -> void:
	sheet(b, x, z, 0.0, TAU, 0.0, r * 0.5, 0.0, y, 0.0, 0.0, r, 0.0, 0.0, col, ac, ac, 0.0)


## r3vWall: an open cylinder (or cone), radius r0 at y0 and r1 at y0 + h, alpha aB at the bottom and aT at the top.
func wall(b: ViewBatch, x: float, z: float, y0: float, r0: float, r1: float, h: float, col: Color, ab: float,
		at: float) -> void:
	var k: float = at / ab if ab > 0.0 else 0.0
	if ab <= 0.0 and at > 0.0:
		# Dark at the bottom, light at the top: drawn upside down.
		sheet(b, x, z, 0.0, TAU, 0.0, (r0 + r1) * 0.5, 0.0, y0 + h, 0.0, 0.0, r0 - r1, -h, 0.0, col, at, at, 0.0)
		return
	sheet(b, x, z, 0.0, TAU, 0.0, (r0 + r1) * 0.5, 0.0, y0, 0.0, 0.0, r1 - r0, h, 0.0, col, ab, ab, k)


## r3vDome: a half shell of radius r and height h in lat layers, alpha aB at its foot and aT at its top.
func dome(b: ViewBatch, x: float, z: float, r: float, h: float, col: Color, ab: float, at: float, lat: int) -> void:
	for j: int in lat:
		var p0: float = float(j) / float(lat) * PI / 2.0
		var p1: float = float(j + 1) / float(lat) * PI / 2.0
		var a0: float = ab + (at - ab) * float(j) / float(lat)
		var a1: float = ab + (at - ab) * float(j + 1) / float(lat)
		var y0: float = sin(p0) * h
		var r0: float = cos(p0) * r
		var r1: float = cos(p1) * r
		sheet(b, x, z, 0.0, TAU, 0.0, (r0 + r1) * 0.5, 0.0, y0, 0.0, 0.0, r1 - r0, sin(p1) * h - y0, 0.0, col, a0, a0,
				a1 / a0 if a0 > 0.0 else 0.0)


## A ribbon between two points w0 wide at a and w1 at b, alpha a0 to a1; flat on the ground or facing the camera.
func seg(b: ViewBatch, ax: float, ay: float, az: float, bx: float, by: float, bz: float, w0: float, w1: float,
		flat: bool, col: Color, a0: float, a1: float) -> void:
	if a0 <= 0.0 and a1 <= 0.0:
		return
	b.add_basis(Basis(Vector3(ax, ay, az), Vector3(bx, by, bz), Vector3(w0, w1, 1.0 if flat else 0.0)), 0.0, 0.0, 0.0,
			col, Color(a0, a1, 0.0, 0.0))


## r3vLine: a two-point ribbon w wide with r3vStrip's profile prof at its two ends.
func line(b: ViewBatch, x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, w: float, prof: int,
		flat: bool, col: Color, a0: float, a1: float) -> void:
	seg(b, x0, y0, z0, x1, y1, z1, w * prof_at(prof, 0.0), w * prof_at(prof, 1.0), flat, col, a0, a1)


static func prof_at(prof: int, u: float) -> float:
	match prof:
		1:
			return 0.25 + 0.75 * sin(PI * u)
		2:
			return maxf(0.03, 1.0 - u)
		3:
			return 0.03 + u * 0.97
		4:
			return maxf(0.03, sin(PI * u))
	return 1.0


## A ribbon through n points of px, py, pz (r3vStrip with its profile), one segment between each two.
func strip(b: ViewBatch, px: PackedFloat32Array, py: PackedFloat32Array, pz: PackedFloat32Array, n: int, w: float,
		prof: int, flat: bool, col: Color, a0: float, a1: float) -> void:
	if n < 2:
		return
	var da: float = (a1 - a0) / float(n - 1)
	for i: int in n - 1:
		var u0: float = float(i) / float(n - 1)
		var u1: float = float(i + 1) / float(n - 1)
		seg(b, px[i], py[i], pz[i], px[i + 1], py[i + 1], pz[i + 1], w * prof_at(prof, u0), w * prof_at(prof, u1), flat,
				col, a0 + da * float(i), a0 + da * float(i + 1))


## A sprite of the given kind (0 fan, 1 glow, 2 spark) size across at (x, y, z), facing the camera.
func sprite(kind: int, x: float, y: float, z: float, size: float, col: Color, a: float, edge: float = 0.0) -> void:
	if a <= 0.0 or size <= 0.0:
		return
	var s: Basis = _sprite
	bill.add_basis(Basis(s.x * size, s.y, s.z * size), x, y, z, col, Color(a, edge, float(kind), 0.0))


## r3vGlowBill: a soft fan of radius r facing the camera, aC in the middle and aE at its edge.
func glow_bill(x: float, y: float, z: float, r: float, col: Color, ac: float, ae: float = 0.0) -> void:
	sprite(0, x, y, z, r * 2.0, col, ac, ae / ac if ac > 0.0 else 0.0)


## r3vSpark: four tapered rays r long (the ones up and down 1.4 r) facing the camera.
func spark(x: float, y: float, z: float, r: float, col: Color, a: float) -> void:
	sprite(2, x, y, z, r * 2.8, col, a)


## r3fx.js r3xBill('halo'): the glow texture size across, times k.
func halo(x: float, y: float, z: float, size: float, col: Color, k: float) -> void:
	sprite(1, x, y, z, size, col, minf(k, 1.0))


## r3fx.js smoke: the glow texture size across, blended over the picture at half opacity.
func smoke_at(x: float, y: float, z: float, size: float, col: Color, k: float) -> void:
	if size <= 0.0:
		return
	var s: Basis = _sprite
	smoke.add_basis(Basis(s.x * size, s.y, s.z * size), x, y, z, Color(col, 0.5 * clampf(k, 0.0, 1.0)), Color())


## An ink blot s across on the ground, turned by rot.
func blot_at(x: float, z: float, s: float, rot: float, col: Color, a: float) -> void:
	blot.add(x, 2.0, z, s, 1.0, s, rot, Color(col, a))


## r3vSpike: a five-sided spike br wide at y0 and h high (h < 0 points down), turned by tilt.
func spike_at(x: float, z: float, y0: float, br: float, h: float, col: Color, a: float, tilt: float) -> void:
	spike.add_basis(Basis(Vector3.UP, -tilt).scaled(Vector3(br, h, br)), x, y0 + h * 0.5, z, Color(col, a), Color())


## r3fx.js beam: an open cylinder r wide and h high from y, bright at its foot and gone at its top.
func beam(x: float, y: float, z: float, r: float, h: float, col: Color, k: float) -> void:
	sheet(sheet_add, x, z, 0.0, TAU, 0.0, r, 0.0, y, 0.0, 0.0, 0.0, h, 0.0, col, 0.95 * k, 0.95 * k, 0.0)


## r3vCut: a brush cut around (x, z) from angle from to to, radius r, width w, at age u (0 new) with palette pal
## (0 jade, 1 sun, 2 silk, 3 aurora). The caller works out the start's curl (r3vCut's from).
func cut_at(x: float, z: float, from: float, span: float, r: float, w: float, u: float, pal: int) -> void:
	cut.add_basis(Basis(Vector3(x, z, from), Vector3(span, r, w), Vector3.ZERO), 0.0, 0.0, 0.0, Color.WHITE,
			Color(u, float(pal), 0.0, 0.0))


## One of each batch, for the warm-up behind the lobby (WorldView.prewarm): their shaders compile then.
func warm(yes: bool) -> void:
	for b: ViewBatch in _all:
		b.begin()
	if yes:
		var c: Color = Color(1.0, 1.0, 1.0, 0.01)
		ring(sheet_add, 0.0, 0.0, -50.0, 10.0, 4.0, c, 0.01)
		ring(sheet_mix, 0.0, 0.0, -50.0, 10.0, 4.0, c, 0.01)
		ring(sheet_ink, 0.0, 0.0, -50.0, 10.0, 4.0, c, 0.01)
		for sb: ViewBatch in [seg_add, seg_mix, seg_ink]:
			seg(sb, 0.0, -50.0, 0.0, 10.0, -50.0, 0.0, 2.0, 2.0, false, c, 0.01, 0.01)
		sprite(0, 0.0, -50.0, 0.0, 4.0, c, 0.01)
		smoke_at(0.0, -50.0, 0.0, 4.0, c, 0.01)
		cut_at(0.0, 0.0, 0.0, 1.0, 10.0, 4.0, 0.5, 0)
		blot.add(0.0, -50.0, 0.0, 1.0, 1.0, 1.0, 0.0, c)
		spike_at(0.0, 0.0, -50.0, 1.0, 1.0, c, 0.01, 0.0)
	for b: ViewBatch in _all:
		b.end()
