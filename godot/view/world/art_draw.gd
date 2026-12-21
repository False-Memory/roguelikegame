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

## A quad (two triangles a b c and b d c, as r3vQ) from four corners: MODEL_MATRIX's columns a, b, c and its origin
## d; INSTANCE_CUSTOM the alpha at each. A triangle is a quad whose d is its c.
const _QUAD: String = """
varying float v_a;
void vertex() {
	mat4 m = MODEL_MATRIX;
	vec3 ab = mix(m[0].xyz, m[1].xyz, UV.y);
	vec3 cd = mix(m[2].xyz, m[3].xyz, UV.y);
	VERTEX = mix(ab, cd, UV.x);
	v_a = mix(mix(INSTANCE_CUSTOM.x, INSTANCE_CUSTOM.y, UV.y), mix(INSTANCE_CUSTOM.z, INSTANCE_CUSTOM.w, UV.y), UV.x);
}
void fragment() {
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(v_a * COLOR.a, 0.0, 1.0);
}
"""

## A ribbon through up to PMAX points (r3vStrip) as ONE copy: its points are in the texture pts (one point a texel,
## PW a row), from MODEL_MATRIX[0].x on, [0].y of them, [0].z wide; INSTANCE_CUSTOM: alpha at its start and its end,
## its profile (plus FACING when it lies flat; the other way round from a sheet, as r3vStrip's flat).
const PMAX: int = 96
const PW: int = 1024
const _POLY: String = """
uniform sampler2D pts : filter_nearest;
varying float v_a;
vec3 pt(int i) {
	return texelFetch(pts, ivec2(i % 1024, i / 1024), 0).xyz;
}
float s_prof(float p, float u) {
	if (p < 0.5) return 1.0;
	if (p < 1.5) return 0.25 + 0.75 * sin(3.14159265 * u);
	if (p < 2.5) return max(0.03, 1.0 - u);
	if (p < 3.5) return 0.03 + 0.97 * u;
	return max(0.03, sin(3.14159265 * u));
}
void vertex() {
	mat4 m = MODEL_MATRIX;
	int s = int(m[0].x + 0.5);
	int n = max(int(m[0].y + 0.5), 2);
	int i = min(int(UV.x * 95.0 + 0.5), n - 1);
	vec3 p = pt(s + i);
	vec3 t = pt(s + min(i + 1, n - 1)) - pt(s + max(i - 1, 0));
	float u = float(i) / float(n - 1);
	float mode = INSTANCE_CUSTOM.z;
	vec3 side;
	if (mode >= 7.5) {
		side = vec3(t.z, 0.0, -t.x);
		mode -= 8.0;
	} else {
		side = cross(t, INV_VIEW_MATRIX[3].xyz - p);
	}
	float l = length(side);
	side = l > 0.00001 ? side / l : vec3(1.0, 0.0, 0.0);
	VERTEX = p + side * ((UV.y - 0.5) * m[0].z * s_prof(mode, u));
	v_a = mix(INSTANCE_CUSTOM.x, INSTANCE_CUSTOM.y, u);
}
void fragment() {
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(v_a * COLOR.a, 0.0, 1.0);
}
"""

## r3vSpike's faces: each lit by its way round (0.55 to 1.1 of the colour, brightest toward the light).
const _SPIKE: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never;
varying vec3 v_w;
void vertex() {
	v_w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	vec3 n = cross(dFdx(v_w), dFdy(v_w));
	if (!FRONT_FACING) n = -n;
	float sh = 0.55 + 0.55 * max(0.0, cos(atan(n.z, n.x) + 0.9));
	ALBEDO = min(COLOR.rgb * sh, vec3(1.0));
	ALPHA = COLOR.a;
}
"""

## The three layers of the browser game's effects (r3vA light added to the picture, r3vS colour over it, r3vD ink
## over that): every drawing call names one.
const A: int = 0
const S: int = 1
const D: int = 2
## An additive band or ribbon is drawn twice, the second time as colour under it at this share of its alpha
## (r3vDual), so that it reads on a light ground too.
const DUAL: float = 0.8

var sheets: Array[ViewBatch] = []
var segs: Array[ViewBatch] = []
var polys: Array[ViewBatch] = []
## The ribbons' points this frame (x, y, z and a spare, one texel each, PW a row) and the texture they go up in.
## The texture is the smallest of a few sizes (1, 2, 4 ... rows) that holds the frame's points, so a frame with
## few ribbons sends a few kilobytes, not the whole cap. It grows at once and shrinks after SHRINK_FRAMES quieter
## frames. The points are written straight as bytes into one of two buffers taken in turn (the picture keeps the
## one it was last given), so no frame makes a new array.
var n_pts: int = 0
var cap_pts: int = PW
const SHRINK_FRAMES: int = 120
var _pts_img: Image
var _pts_tex: ImageTexture
var _tiers: Array[ImageTexture] = []
var _tier_rows: PackedInt32Array = PackedInt32Array()
var _tier: int = 0
var _tier_pts: int = PW
var _quiet: int = 0
var _ba: PackedByteArray = PackedByteArray()
var _bb: PackedByteArray = PackedByteArray()
var _flip: int = 0
var _poly_mats: Array[ShaderMaterial] = []
## Bytes sent up in the last frame (for the probe).
var sent_bytes: int = 0
var quads: Array[ViewBatch] = []
var bill: ViewBatch
var bill_ink: ViewBatch
var smoke: ViewBatch
var cut: ViewBatch
var blot: ViewBatch
var spike: ViewBatch
var _all: Array[ViewBatch] = []
## The camera's right and up (sprites face it) and where it is.
var cam_basis: Basis = Basis.IDENTITY
var cam_pos: Vector3 = Vector3.ZERO
var rx: Vector3 = Vector3.RIGHT
var ux: Vector3 = Vector3.UP
var _sprite: Basis = Basis.IDENTITY
## Scratch points of a ribbon (r3vPX, r3vPY, r3vPZ).
var px: PackedFloat32Array = PackedFloat32Array()
var py: PackedFloat32Array = PackedFloat32Array()
var pz: PackedFloat32Array = PackedFloat32Array()

static var _grain: ImageTexture = null
static var _blot: ImageTexture = null
static var _cols: Dictionary = {}


func _init(caps: Dictionary = {}) -> void:
	name = "ArtDraw"
	px.resize(96)
	py.resize(96)
	pz.resize(96)
	var sheet_mesh: ArrayMesh = _strip_mesh(SEGS)
	var seg_mesh: ArrayMesh = _strip_mesh(1)
	var plane: PlaneMesh = PlaneMesh.new()
	plane.size = Vector2(1.0, 1.0)
	var cone: CylinderMesh = CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 1.0
	cone.height = 1.0
	cone.radial_segments = 5
	cone.rings = 1
	var n_sheet: int = int(ViewData.num(caps, "sheets", 1200.0))
	var n_seg: int = int(ViewData.num(caps, "segments", 2400.0))
	var n_quad: int = int(ViewData.num(caps, "quads", 1200.0))
	var n_ink: int = int(ViewData.num(caps, "ink", 600.0))
	var rows: int = maxi(1, ceili(ViewData.num(caps, "points", 16384.0) / float(PW)))
	cap_pts = rows * PW
	var r: int = 1
	while true:
		var rr: int = mini(r, rows)
		_tier_rows.append(rr)
		_tiers.append(ImageTexture.create_from_image(Image.create_empty(PW, rr, false, Image.FORMAT_RGBAF)))
		if rr >= rows:
			break
		r *= 2
	_pts_img = Image.create_empty(PW, 1, false, Image.FORMAT_RGBAF)
	_set_tier(0)
	var poly_mesh: ArrayMesh = _strip_mesh(PMAX - 1)
	var n_poly: int = int(ViewData.num(caps, "ribbons", 1200.0))
	var blends: PackedStringArray = PackedStringArray(["blend_add", "blend_mix", "blend_mix"])
	var orders: PackedInt32Array = PackedInt32Array([6, 5, 8])
	for i: int in 3:
		var n_sh: int = n_ink if i == D else n_sheet
		sheets.append(_batch(sheet_mesh, _shader(blends[i], _SHEET_V, orders[i]), n_sh))
		segs.append(_batch(seg_mesh, _shader(blends[i], _SEG_V, orders[i]), n_ink if i == D else n_seg))
		quads.append(_batch(seg_mesh, _shader(blends[i], _QUAD, orders[i]), n_ink if i == D else n_quad))
		var pm: ShaderMaterial = _shader(blends[i], _POLY, orders[i])
		pm.set_shader_parameter("pts", _pts_tex)
		_poly_mats.append(pm)
		polys.append(_batch(poly_mesh, pm, n_ink if i == D else n_poly))
	bill = _batch(plane, _plain(_BILL, "blend_add", 10), int(ViewData.num(caps, "sprites", 1600.0)))
	bill_ink = _batch(plane, _plain(_BILL, "blend_mix", 8), int(ViewData.num(caps, "ink_sprites", 64.0)))
	smoke = _batch(plane, _plain(_SMOKE, "", 7), int(ViewData.num(caps, "smoke", 320.0)))
	cut = _batch(sheet_mesh, _cut_mat(), int(ViewData.num(caps, "cuts", 64.0)))
	blot = _batch(plane, _blot_mat(), int(ViewData.num(caps, "blots", 160.0)))
	spike = _batch(cone, _plain(_SPIKE, "", 8), int(ViewData.num(caps, "spikes", 200.0)))
	_all.append_array(sheets)
	_all.append_array(segs)
	_all.append_array(quads)
	_all.append_array(polys)
	_all.append_array([bill, bill_ink, smoke, cut, blot, spike])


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
	var key: String = blend + str(body.hash())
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
	var key: String = "plain" + blend + str(body.hash())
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


## A colour from its "#rrggbb", read once (r3vC's cache).
static func col(hex: String) -> Color:
	var c: Variant = _cols.get(hex)
	if c is Color:
		return c
	var out: Color = Color.html(hex)
	_cols[hex] = out
	return out


## r3vH: the browser game's hash of a whole number and a seed, in [0, 1) (a picture's own numbers, never the
## fight's).
static func hash01(i: float, sd: float) -> float:
	var s: float = sin(i * 127.1 + sd * 311.7) * 43758.5453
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
		var nb: int = floori(blobs.size() / 3.0)
		for y: int in 64:
			for x: int in 64:
				var cov: float = 0.0
				for b: int in nb:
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
	rx = cam_basis.x
	ux = cam_basis.y
	# A 1 x 1 plane lies in x and z: its x goes along the camera's right, its z along the camera's up, and its
	# normal toward the camera.
	_sprite = Basis(cam_basis.x, cam_basis.z, cam_basis.y)
	for b: ViewBatch in _all:
		b.begin()
	n_pts = 0


func end() -> void:
	for b: ViewBatch in _all:
		b.end()
	sent_bytes = 0
	if n_pts > 0:
		_pts_img.set_data(PW, _tier_rows[_tier], false, Image.FORMAT_RGBAF, _ba if _flip == 0 else _bb)
		_pts_tex.update(_pts_img)
		sent_bytes = _tier_rows[_tier] * PW * 16
		_flip = 1 - _flip
	var need: int = 0
	while _tier_rows[need] * PW < n_pts:
		need += 1
	if need < _tier:
		_quiet += 1
		if _quiet > SHRINK_FRAMES:
			_set_tier(need)
	else:
		_quiet = 0


## Takes texture size t (its rows _tier_rows[t]): both byte buffers keep the points written so far this frame.
func _set_tier(t: int) -> void:
	_tier = t
	_quiet = 0
	_tier_pts = _tier_rows[t] * PW
	_ba.resize(_tier_pts * 16)
	_bb.resize(_tier_pts * 16)
	_pts_tex = _tiers[t]
	for pm: ShaderMaterial in _poly_mats:
		pm.set_shader_parameter("pts", _pts_tex)


## A sheet (see the class's note) on layer l. mode: a profile 0 to 4, plus FACING to turn it to the camera.
func sheet(l: int, cx: float, cz: float, th0: float, th1: float, th2: float, d0: float, d1: float, y0: float,
		y1: float, y2: float, wn: float, wl: float, mode: float, c: Color, a0: float, a1: float, av: float) -> void:
	if a0 <= 0.0 and a1 <= 0.0:
		return
	sheets[l].add_basis(Basis(Vector3(th0, th1, th2), Vector3(d0, d1, wn), Vector3(y1, y2, wl)), cx, y0, cz, c,
			Color(mode, a0, a1, av))


## r3vArc: a band along a circle of radius r from angle a0 to a1, w wide, its outer edge lift higher; alpha al0 to
## al1 along it. On the light layer it is drawn as colour under it too (r3vDual).
func arc(l: int, x: float, z: float, y: float, r: float, a0: float, a1: float, w: float, lift: float, c: Color,
		al0: float, al1: float, dual: bool = true) -> void:
	var ri: float = maxf(0.5, r - w * 0.5)
	var ro: float = r + w * 0.5
	if l == A and dual:
		sheet(S, x, z, a0, a1 - a0, 0.0, (ri + ro) * 0.5, 0.0, y, 0.0, 0.0, ro - ri, lift, 0.0, c, al0 * DUAL, al1 * DUAL,
				1.0)
	sheet(l, x, z, a0, a1 - a0, 0.0, (ri + ro) * 0.5, 0.0, y, 0.0, 0.0, ro - ri, lift, 0.0, c, al0, al1, 1.0)


## r3vRing: a crisp band and, on the light layer, a soft falloff just outside it.
func ring(l: int, x: float, z: float, y: float, r: float, w: float, c: Color, a: float) -> void:
	arc(l, x, z, y, r, 0.0, TAU, w, 0.0, c, a, a)
	if l == A and w > 2.5:
		var fw: float = minf(20.0, w * 2.2)
		var ri: float = r + w * 0.5
		sheet(A, x, z, 0.0, TAU, 0.0, ri + fw * 0.5, 0.0, y, 0.0, 0.0, fw, 0.0, 0.0, c, a * 0.3, a * 0.3, 0.0)


## r3vGlowFlat: a soft disc on the ground, aC in the middle and none at the edge.
func glow_flat(l: int, x: float, z: float, y: float, r: float, c: Color, ac: float) -> void:
	sheet(l, x, z, 0.0, TAU, 0.0, r * 0.5, 0.0, y, 0.0, 0.0, r, 0.0, 0.0, c, ac, ac, 0.0)


## r3vWall: an open cylinder (or cone), radius r0 at y0 and r1 at y0 + h, alpha aB at the bottom and aT at the top.
func wall(l: int, x: float, z: float, y0: float, r0: float, r1: float, h: float, c: Color, ab: float,
		at: float) -> void:
	if ab <= 0.0:
		if at > 0.0:
			# Clear at the bottom, seen at the top: drawn from the top down.
			sheet(l, x, z, 0.0, TAU, 0.0, (r0 + r1) * 0.5, 0.0, y0 + h, 0.0, 0.0, r0 - r1, -h, 0.0, c, at, at, 0.0)
		return
	sheet(l, x, z, 0.0, TAU, 0.0, (r0 + r1) * 0.5, 0.0, y0, 0.0, 0.0, r1 - r0, h, 0.0, c, ab, ab, at / ab)


## r3vDome: a half shell of radius r and height h in lat layers, alpha aB at its foot and aT at its top.
func dome(l: int, x: float, z: float, r: float, h: float, c: Color, ab: float, at: float, lat: int) -> void:
	for j: int in lat:
		var p0: float = float(j) / float(lat) * PI / 2.0
		var p1: float = float(j + 1) / float(lat) * PI / 2.0
		var a0: float = ab + (at - ab) * float(j) / float(lat)
		var a1: float = ab + (at - ab) * float(j + 1) / float(lat)
		var y0: float = sin(p0) * h
		var r0: float = cos(p0) * r
		var r1: float = cos(p1) * r
		wall(l, x, z, y0, r0, r1, sin(p1) * h - y0, c, a0, a1)


## A ribbon between two points w0 wide at the first and w1 at the second, alpha a0 to a1; flat on the ground or
## facing the camera.
func seg(l: int, ax: float, ay: float, az: float, bx: float, by: float, bz: float, w0: float, w1: float,
		flat: bool, c: Color, a0: float, a1: float) -> void:
	if a0 <= 0.0 and a1 <= 0.0:
		return
	segs[l].add_basis(Basis(Vector3(ax, ay, az), Vector3(bx, by, bz), Vector3(w0, w1, 1.0 if flat else 0.0)), 0.0, 0.0,
			0.0, c, Color(a0, a1, 0.0, 0.0))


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


## r3vStrip: a ribbon through the first n scratch points (px, py, pz), w wide with the profile prof, alpha a0 to
## a1 along it; flat on the ground or facing the camera. On the light layer it is drawn as colour under it too
## unless dual is false.
func strip(l: int, n: int, w: float, prof: int, flat: bool, c: Color, a0: float, a1: float, dual: bool = true) -> void:
	if n < 2:
		return
	if n == 2:
		if l == A and dual:
			_strip(S, n, w, prof, flat, c, a0 * DUAL, a1 * DUAL)
		_strip(l, n, w, prof, flat, c, a0, a1)
		return
	if a0 <= 0.0 and a1 <= 0.0:
		return
	# Longer ribbons: their points go up in the texture once and one copy per layer draws them.
	n = mini(n, PMAX)
	if n_pts + n > cap_pts:
		return
	while n_pts + n > _tier_pts:
		_set_tier(_tier + 1)
	var at: int = n_pts
	var o: int = at * 16
	if _flip == 0:
		for i: int in n:
			_ba.encode_float(o, px[i])
			_ba.encode_float(o + 4, py[i])
			_ba.encode_float(o + 8, pz[i])
			o += 16
	else:
		for i: int in n:
			_bb.encode_float(o, px[i])
			_bb.encode_float(o + 4, py[i])
			_bb.encode_float(o + 8, pz[i])
			o += 16
	n_pts += n
	var basis: Basis = Basis(Vector3(float(at), float(n), w), Vector3.ZERO, Vector3.ZERO)
	var mode: float = float(prof) + (FACING if flat else 0.0)
	if l == A and dual:
		polys[S].add_basis(basis, 0.0, 0.0, 0.0, c, Color(a0 * DUAL, a1 * DUAL, mode, 0.0))
	polys[l].add_basis(basis, 0.0, 0.0, 0.0, c, Color(a0, a1, mode, 0.0))


func _strip(l: int, n: int, w: float, prof: int, flat: bool, c: Color, a0: float, a1: float) -> void:
	var da: float = (a1 - a0) / float(n - 1)
	var b: ViewBatch = segs[l]
	var fl: float = 1.0 if flat else 0.0
	var w0: float = w * prof_at(prof, 0.0)
	for i: int in n - 1:
		var u1: float = float(i + 1) / float(n - 1)
		var w1: float = w * prof_at(prof, u1)
		var al0: float = a0 + da * float(i)
		if al0 > 0.0 or al0 + da > 0.0:
			b.add_basis(Basis(Vector3(px[i], py[i], pz[i]), Vector3(px[i + 1], py[i + 1], pz[i + 1]), Vector3(w0, w1, fl)),
					0.0, 0.0, 0.0, c, Color(al0, al0 + da, 0.0, 0.0))
		w0 = w1


## r3vLine: a two-point ribbon.
func line(l: int, x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, w: float, prof: int,
		flat: bool, c: Color, a0: float, a1: float) -> void:
	px[0] = x0
	py[0] = y0
	pz[0] = z0
	px[1] = x1
	py[1] = y1
	pz[1] = z1
	strip(l, 2, w, prof, flat, c, a0, a1)


## r3vQ: a quad of the corners a, b, c, d (triangles a b c and b d c) with an alpha at each.
func quad(l: int, ax: float, ay: float, az: float, aa: float, bx: float, by: float, bz: float, ba: float, cx: float,
		cy: float, cz: float, ca: float, dx: float, dy: float, dz: float, da: float, c: Color) -> void:
	if aa <= 0.0 and ba <= 0.0 and ca <= 0.0 and da <= 0.0:
		return
	quads[l].add_basis(Basis(Vector3(ax, ay, az), Vector3(bx, by, bz), Vector3(cx, cy, cz)), dx, dy, dz, c,
			Color(aa, ba, ca, da))


## r3vT: a triangle.
func tri(l: int, ax: float, ay: float, az: float, aa: float, bx: float, by: float, bz: float, ba: float, cx: float,
		cy: float, cz: float, ca: float, c: Color) -> void:
	quad(l, ax, ay, az, aa, bx, by, bz, ba, cx, cy, cz, ca, cx, cy, cz, ca, c)


## A sprite of the given kind (0 fan, 1 glow, 2 spark) size across at (x, y, z), facing the camera; light added
## (ink: laid over the picture).
func sprite(kind: int, x: float, y: float, z: float, size: float, c: Color, a: float, edge: float = 0.0,
		ink: bool = false) -> void:
	if a <= 0.0 or size <= 0.0:
		return
	var s: Basis = _sprite
	(bill_ink if ink else bill).add_basis(Basis(s.x * size, s.y, s.z * size), x, y, z, c, Color(a, edge, float(kind), 0.0))


## r3vGlowBill: a soft fan of radius r facing the camera, aC in the middle and aE at its edge (on the ink layer:
## r3vFan on r3vD).
func glow_bill(l: int, x: float, y: float, z: float, r: float, c: Color, ac: float, ae: float = 0.0) -> void:
	sprite(0, x, y, z, r * 2.0, c, ac, ae / ac if ac > 0.0 else 0.0, l != A)


## r3vSpark: four tapered rays r long (the ones up and down 1.4 r) facing the camera.
func spark(x: float, y: float, z: float, r: float, c: Color, a: float) -> void:
	sprite(2, x, y, z, r * 2.8, c, a)


## r3fx.js r3xBill('halo'): the glow texture size across, times k.
func halo(x: float, y: float, z: float, size: float, c: Color, k: float) -> void:
	sprite(1, x, y, z, size, c, minf(k, 1.0))


## r3fx.js smoke: the glow texture size across, blended over the picture at half opacity.
func smoke_at(x: float, y: float, z: float, size: float, c: Color, k: float) -> void:
	if size <= 0.0:
		return
	var s: Basis = _sprite
	smoke.add_basis(Basis(s.x * size, s.y, s.z * size), x, y, z, Color(c, 0.5 * clampf(k, 0.0, 1.0)), Color())


## An ink blot s across on the ground, turned by rot.
func blot_at(x: float, z: float, s: float, rot: float, c: Color, a: float) -> void:
	blot.add(x, 2.0, z, s, 1.0, s, rot, Color(c, a))


## r3vSpike: a five-sided spike br wide at y0 and h high (h < 0 points down), turned by tilt, its faces shaded.
func spike_at(x: float, z: float, y0: float, br: float, h: float, c: Color, a: float, tilt: float) -> void:
	if a <= 0.0:
		return
	spike.add_basis(Basis(Vector3.UP, -tilt).scaled(Vector3(br, h, br)), x, y0 + h * 0.5, z, Color(c, a), Color())


## r3fx.js beam: an open cylinder r wide and h high from y, bright at its foot and gone at its top.
func beam(x: float, y: float, z: float, r: float, h: float, c: Color, k: float) -> void:
	sheet(A, x, z, 0.0, TAU, 0.0, r, 0.0, y, 0.0, 0.0, 0.0, h, 0.0, c, 0.95 * k, 0.95 * k, 0.0)


## r3vBolt: a jagged bolt from one point to another through segs segments (jit: how far they stray, sd: which
## way), a glow ribbon and a hot core, and forks off it.
func bolt(l: int, x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, n_seg: int, jit: float,
		sd: float, w: float, a: float, forks: int, core: Color, glow: Color) -> void:
	var n: int = mini(n_seg + 1, px.size())
	var dx: float = x1 - x0
	var dy: float = y1 - y0
	var dz: float = z1 - z0
	for i: int in n:
		var t: float = float(i) / float(n - 1)
		var j: float = 0.0 if i == 0 or i == n - 1 else jit
		px[i] = x0 + dx * t + (hash01(i, sd) - 0.5) * 2.0 * j
		py[i] = y0 + dy * t + (hash01(i + 40, sd) - 0.5) * j
		pz[i] = z0 + dz * t + (hash01(i + 80, sd) - 0.5) * 2.0 * j
	strip(l, n, w * 2.2, 1, false, glow, a * 0.5, a * 0.5)
	strip(l, n, w, 1, false, core, a, a)
	for fk: int in forks:
		var m: int = 1 + int(hash01(fk, sd + 9.0) * float(n - 3))
		var sx: float = px[m]
		var sy: float = py[m]
		var sz: float = pz[m]
		var side: float = -1.0 if hash01(fk + 5, sd) < 0.5 else 1.0
		bolt(l, sx, sy, sz, sx + dx * 0.18 + side * jit * 2.2, sy + dy * 0.22,
				sz + dz * 0.18 + (hash01(fk + 7, sd) - 0.5) * jit * 3.0, 3, jit * 0.6, sd + fk + 3.0, w * 0.6, a * 0.8, 0,
				core, glow)


## r3vCut: the brush cut of a sweep around (x, z) from angle from to to, radius r and width w at strength k (1 new,
## 0 gone) with palette pal (0 jade, 1 sun, 2 silk, 3 aurora): the cut, flecks of paint thrown off it and a glint
## on its leading edge.
func cut_arc(x: float, z: float, k: float, from: float, to: float, r: float, w: float, pal: int) -> void:
	var u: float = 1.0 - k
	var span: float = to - from
	if k <= 0.0 or absf(span) < 0.02:
		return
	# A fast release followed by a slower curl back towards the tip.
	from += span * u * u * u * 0.8
	var radius: float = r * (0.94 + 0.06 * minf(1.0, u * 3.0))
	cut.add_basis(Basis(Vector3(x, z, from), Vector3(to - from, radius, w), Vector3.ZERO), 0.0, 0.0, 0.0, Color.WHITE,
			Color(u, float(pal), 0.0, 0.0))
	_flecks(x, z, u, from, to - from, radius, pal)
	var a: float = to - (to - from) * 0.065
	var gx: float = x + cos(a) * radius
	var gz: float = z + sin(a) * radius
	var h: float = 17.0 + 7.0 * sin(4.0 + u * 3.0)
	var flash: float = minf(1.0, k * 2.0) * minf(1.0, absf(span)) * (0.42 + 0.58 * sin(PI * minf(1.0, u * 1.5)))
	glow_bill(A, gx, h, gz, 18.0, col("#8ce052") if pal == 0 else (col("#e69e22") if pal == 1 else col("#e86688")),
			0.18 * flash)
	glow_bill(A, gx, h, gz, 5.5, col("#f2e8b8"), 0.48 * flash)
	for j: int in 4:
		var b: float = a + 0.33 + PI * float(j) * 0.5
		var ln: float = (15.0 if j % 2 == 1 else 9.0) * flash
		var d: Vector3 = rx * cos(b) + ux * sin(b)
		line(A, gx, h, gz, gx + d.x * ln, h + d.y * ln, gz + d.z * ln, 2.0, 2, false, col("#f2e8b8"), 0.62 * flash,
				0.06 * flash)


func _flecks(x: float, z: float, u: float, from: float, span: float, r: float, pal: int) -> void:
	var sgn: float = signf(span)
	var silk: bool = pal >= 2
	for i: int in 16:
		var sd: float = hash01(i, 1.0)
		var t: float = 0.08 + 0.9 * hash01(i, 2.0)
		var age: float = u * (1.06 - 0.52 * t)
		var a: float = from + span * t + sgn * age * (0.1 + sd * 0.47)
		var c: float = cos(a)
		var s: float = sin(a)
		var d: float = r + (hash01(i, 5.0) - 0.35) * (24.0 + age * 64.0)
		var fx: float = x + c * d
		var fz: float = z + s * d
		var y: float = 20.0 + 17.0 * (1.0 - t) + age * (sd * 42.0 - 10.0)
		var long: float = (2.6 + sd * sd * 10.0) * sgn
		var short: float = (1.7 if silk else 1.15) * (0.42 + sd)
		var alpha: float = minf(1.0, (1.0 - u) * 2.0) * minf(1.0, absf(span) * 0.9) * (0.28 + sd * 0.42)
		var cl: Color = col("#e8a83e")
		var l: int = A
		if i % 3 == 0:
			cl = col("#e86488") if silk else col("#091d22")
			l = S
		elif i % 3 == 2:
			cl = col("#f0e49e")
		quad(l, fx + s * long, y - 1.0, fz - c * long, 0.0, fx + c * short, y + short, fz + s * short, alpha,
				fx - c * short, y - short, fz - s * short, alpha, fx - s * long * 0.45, y + 1.0, fz + c * long * 0.45,
				alpha * 0.5, cl)


## One of each batch, for the warm-up behind the lobby (WorldView.prewarm): their shaders compile then.
func warm(yes: bool) -> void:
	for b: ViewBatch in _all:
		b.begin()
	n_pts = 0
	if yes:
		var c: Color = Color(1.0, 1.0, 1.0, 0.01)
		for l: int in 3:
			glow_flat(l, 0.0, 0.0, -50.0, 10.0, c, 0.01)
			seg(l, 0.0, -50.0, 0.0, 10.0, -50.0, 0.0, 2.0, 2.0, false, c, 0.01, 0.01)
			tri(l, 0.0, -50.0, 0.0, 0.01, 10.0, -50.0, 0.0, 0.01, 0.0, -50.0, 10.0, 0.01, c)
			for i: int in 3:
				px[i] = float(i) * 5.0
				py[i] = -50.0
				pz[i] = 0.0
			strip(l, 3, 2.0, 0, l == S, c, 0.01, 0.01, false)
		sprite(0, 0.0, -50.0, 0.0, 4.0, c, 0.01)
		sprite(0, 0.0, -50.0, 0.0, 4.0, c, 0.01, 0.0, true)
		smoke_at(0.0, -50.0, 0.0, 4.0, c, 0.01)
		cut.add_basis(Basis(Vector3(0.0, 0.0, 0.0), Vector3(1.0, 10.0, 4.0), Vector3.ZERO), 0.0, 0.0, 0.0, Color.WHITE,
				Color(0.99, 0.0, 0.0, 0.0))
		blot.add(0.0, -50.0, 0.0, 1.0, 1.0, 1.0, 0.0, c)
		spike_at(0.0, 0.0, -50.0, 1.0, 1.0, c, 0.01, 0.0)
	end()
