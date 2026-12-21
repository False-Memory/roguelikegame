class_name TeleDraw
extends Node3D
## The fight's warnings on the ground, as the browser game's r3tele.js draws them: the storms' danger circles and
## the quake's ring, every master's wind-up (the volley fan, the quake ring, the blink mark, the whirlpool, the frost
## cross, the cavalry lanes), the stage events' marks (ambush arrows, stampede lanes, the encircling ring, the thief's
## and the rival's glints, the spirit shrine's circle and its rising stone lantern, the rival's dash lane), and the
## desert gust's streaks and blown sand. The whirlpool and the frost fissures, once they strike, are drawn as
## r3fx.js r3xWhirlFissure draws them.
##
## One batch of flat shapes on the ground (a circle, a segment, an arrow or a glow per copy, each a signed distance
## in one shader: r3tlFrag), with flowing dashes, a shimmer, a soft halo and a white core; a batch of small crystal
## spikes; the lantern; and the wind, a fixed set of streaks moved by its shader. It reads the fight and never writes
## to it, and takes no random number from it. Its colours are data/view/effects.json "tele".

const CIRCLE: float = 0.0
const SEG: float = 1.0
const CHEV: float = 2.0
const GLOW: float = 3.0
## The streaks and grains of the gust (r3tlWindN).
const WIND_N: int = 720
## The 2D game's runZig: the fissures' crack, side offsets along the length.
const ZIG: Array[float] = [0.0, 8.0, -6.0, 7.0, -8.0, 5.0, -7.0, 8.0, -5.0, 6.0, -8.0, 7.0, 0.0]

const _SDF: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, blend_mix;
uniform float time;
varying vec2 v_l;
varying vec4 v_c;
varying vec4 v_d;
varying vec4 v_e;
varying vec2 v_s;
float tri(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
	vec2 e0 = p1 - p0;
	vec2 e1 = p2 - p1;
	vec2 e2 = p0 - p2;
	vec2 v0 = p - p0;
	vec2 v1 = p - p1;
	vec2 v2 = p - p2;
	vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
	vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
	vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
	float s = sign(e0.x * e2.y - e0.y * e2.x);
	vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
			vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
			vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
	return -sqrt(d.x) * sign(d.y);
}
float dash(float s, float on, float off, float px) {
	if (off <= 0.0) return 1.0;
	float m = mod(s, on + off);
	return clamp(min(on - m, m) / px + 0.5, 0.0, 1.0);
}
void vertex() {
	mat4 m = MODEL_MATRIX;
	vec2 l = UV * 2.0 * vec2(m[0].z, m[1].x);
	vec2 w = vec2(l.x * m[1].y - l.y * m[1].z, l.x * m[1].z + l.y * m[1].y) + m[0].xy;
	v_l = l;
	v_c = COLOR;
	v_d = vec4(m[2].xyz, m[3].x);
	v_e = INSTANCE_CUSTOM;
	v_s = m[3].yz;
	VERTEX = vec3(w.x, 1.1, w.y);
}
void fragment() {
	float shape = v_s.x;
	float px = max(length(fwidth(v_l)), 0.001);
	float a = 0.0;
	float halo = 0.0;
	float core = 0.0;
	if (shape < 0.5) {
		float r = length(v_l);
		float R = v_d.x;
		if (v_d.y <= 0.0) {
			a = clamp((R - r) / px + 0.5, 0.0, 1.0);
		} else {
			float hw = max(v_d.y * 0.5, px * 0.8);
			float dd = abs(r - R);
			a = clamp((hw - dd) / px + 0.5, 0.0, 1.0);
			core = 1.0 - clamp(dd / hw, 0.0, 1.0);
			float ang = atan(v_l.y, v_l.x);
			if (v_e.y < 0.999) {
				float t = mod(ang + 1.5707963, 6.2831853) / 6.2831853;
				a *= clamp((v_e.y - t) * 6.2831853 * R / px + 0.5, 0.0, 1.0);
			}
			float ds = dash((ang + 3.1415927) * R - time * v_e.x, v_d.z, v_d.w, px);
			a *= ds;
			if (v_e.z > 0.0) a *= 1.0 - v_e.z + v_e.z * (0.5 + 0.5 * sin(ang * 7.0 + time * 5.0));
			if (v_s.y > 0.0) halo = exp(-dd * dd / (v_s.y * v_s.y)) * ds;
		}
	} else if (shape < 1.5) {
		float L = v_d.x;
		float d = v_l.x + L * 0.5;
		float dy = abs(v_l.y);
		float hw = max(v_d.y * 0.5, px * 0.8);
		float lenA = clamp(min(d, L * v_e.y - d) / px + 0.5, 0.0, 1.0);
		a = clamp((hw - dy) / px + 0.5, 0.0, 1.0) * lenA;
		core = 1.0 - clamp(dy / hw, 0.0, 1.0);
		float ds = dash(d - time * v_e.x, v_d.z, v_d.w, px);
		a *= ds;
		if (v_e.z > 0.0) a *= 1.0 - v_e.z + v_e.z * (0.5 + 0.5 * sin(d * 0.05 - time * 9.0));
		if (v_s.y > 0.0) {
			float o = max(dy - hw, 0.0);
			halo = exp(-o * o / (v_s.y * v_s.y)) * lenA * ds * step(hw, dy);
		}
	} else if (shape < 2.5) {
		vec2 A = vec2(v_d.x, 0.0);
		vec2 B = vec2(v_d.y, v_d.w);
		vec2 C = vec2(v_d.z, 0.0);
		vec2 D = vec2(v_d.y, -v_d.w);
		float sd = min(tri(v_l, A, B, C), tri(v_l, A, C, D));
		a = clamp(-sd / px + 0.5, 0.0, 1.0);
		core = clamp(-sd / 4.0, 0.0, 1.0);
		if (v_s.y > 0.0) {
			float o = max(sd, 0.0);
			halo = exp(-o * o / (v_s.y * v_s.y)) * step(0.0, sd);
		}
	} else {
		float g = clamp((length(v_l) / v_d.x - 0.0625) / 0.9375, 0.0, 1.0);
		a = 0.6 * (1.0 - g);
	}
	float alpha = v_c.a * max(a, halo * 0.45);
	if (alpha < 0.004) discard;
	ALBEDO = mix(v_c.rgb, vec3(1.0), v_e.w * core * a);
	ALPHA = alpha;
}
"""

## r3fx.js' unlit crystals and shafts: flat colour.
const _SOLID: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_back, depth_draw_opaque;
void fragment() {
	ALBEDO = COLOR.rgb;
}
"""

## r3fx.js' toon-lit shells and spikes: flat colour lit by a fixed light from above.
const _LIT: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_back, depth_draw_opaque;
varying vec3 v_col;
void vertex() {
	vec3 n = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	v_col = COLOR.rgb * (0.55 + 0.45 * max(0.0, dot(n, normalize(vec3(0.35, 0.85, 0.4)))));
}
void fragment() {
	ALBEDO = v_col;
}
"""

## r3fx.js' added-on boxes (trails): colour times its strength.
const _ADD: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, blend_add;
void fragment() {
	ALBEDO = COLOR.rgb * COLOR.a;
}
"""

## r3fx.js' halo (added on) and smoke (blended at half strength) sprites: the r3Glow gradient, facing the camera.
## MODEL_MATRIX[0].x is the size across, [3] the centre.
const _SPRITE: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, %s;
uniform float add = 1.0;
varying vec2 v_uv;
varying vec4 v_col;
void vertex() {
	float size = MODEL_MATRIX[0].x;
	vec3 c = MODEL_MATRIX[3].xyz;
	v_uv = UV * 2.0;
	v_col = COLOR;
	VERTEX = c + (INV_VIEW_MATRIX[0].xyz * UV.x + INV_VIEW_MATRIX[1].xyz * UV.y) * size;
}
void fragment() {
	float r = length(v_uv);
	float g = r < 0.35 ? mix(1.0, 0.45, (r - 0.03) / 0.32) : mix(0.45, 0.0, (r - 0.35) / 0.65);
	g = clamp(g, 0.0, 1.0);
	if (add > 0.5) {
		ALBEDO = v_col.rgb * v_col.a * g;
	} else {
		ALBEDO = v_col.rgb * v_col.a;
		ALPHA = g * 0.5;
	}
}
"""

## The stone lantern: its colours from the vertices, a fixed light from above (alpha 0: the lit lamp, unshaded).
const _LAMP: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_back;
varying vec3 v_col;
void vertex() {
	float sh = 0.55 + 0.45 * max(0.0, dot(normalize(NORMAL), normalize(vec3(0.35, 0.85, 0.4))));
	v_col = COLOR.rgb * mix(1.0, sh, COLOR.a);
}
void fragment() {
	ALBEDO = v_col;
}
"""

## The lantern's glow: a soft round sprite facing the camera (r3Glow).
const _GLOW: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, blend_add;
uniform vec3 col = vec3(0.53, 0.87, 0.74);
uniform float size = 100.0;
uniform float alpha = 0.8;
varying vec2 v_uv;
void vertex() {
	vec3 c = MODEL_MATRIX[3].xyz;
	v_uv = UV * 2.0;
	VERTEX = c + (INV_VIEW_MATRIX[0].xyz * UV.x + INV_VIEW_MATRIX[1].xyz * UV.y) * size;
}
void fragment() {
	float r = length(v_uv);
	float g = 1.0 - smoothstep(0.0, 1.0, r);
	ALBEDO = col * g * g * alpha;
}
"""

## r3tlWindVert / r3tlWindFrag: each copy's four random numbers in its matrix ([0].xyz and [1].x).
const _WIND: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, blend_mix;
uniform float time;
uniform vec2 dir = vec2(1.0, 0.0);
uniform vec2 centre;
uniform float alpha;
uniform vec3 sand = vec3(0.77, 0.6, 0.36);
uniform vec3 streak_col = vec3(1.0, 0.96, 0.88);
varying vec2 v_uv;
varying float v_k;
varying float v_a;
void vertex() {
	vec4 s = vec4(MODEL_MATRIX[0].xyz, MODEL_MATRIX[1].x);
	vec2 area = vec2(3000.0, 2600.0);
	float streak = step(s.w, 0.4);
	float speed = mix(420.0 + 320.0 * s.z, 980.0 + 520.0 * s.z, streak);
	vec2 pos = s.xy * area + dir * time * speed;
	pos = mod(pos - centre + area * 0.5, area) - area * 0.5 + centre;
	vec2 perp = vec2(-dir.y, dir.x);
	float ln = mix(5.0 + 5.0 * s.z, 110.0 + 170.0 * s.z, streak);
	float wid = mix(4.0 + 3.0 * s.z, 3.0 + 3.0 * s.z, streak);
	float h = mix(2.0 + 18.0 * fract(s.z * 7.31) + abs(sin(time * 7.0 + s.x * 50.0)) * 10.0,
			10.0 + 70.0 * fract(s.z * 3.7), streak);
	float life = fract(time * mix(0.9, 0.55, streak) + s.y * 5.0 + s.x * 3.0);
	v_a = alpha * sin(life * 3.1415927) * mix(0.9, 0.8, streak);
	vec2 w = pos + dir * UV.x * ln + perp * UV.y * wid;
	v_uv = UV * 2.0;
	v_k = streak;
	VERTEX = vec3(w.x, h, w.y);
}
void fragment() {
	float a;
	vec3 c;
	if (v_k > 0.5) {
		float t = v_uv.x * 0.5 + 0.5;
		a = (1.0 - abs(v_uv.y)) * smoothstep(0.0, 0.35, t) * (1.0 - t * t);
		c = streak_col;
	} else {
		a = 1.0 - smoothstep(0.55, 1.0, length(v_uv));
		c = sand;
	}
	a *= v_a;
	if (a < 0.004) discard;
	ALBEDO = c;
	ALPHA = a;
}
"""

## Falls back to WorldView's plain rings and bars when off.
var on: bool = true
var cap: int = 640
var sdf: ViewBatch
var spikes: ViewBatch
## The falling storm shells (r3xStorms): lit spheres, unlit crystals and shafts, added-on trails, halos and smoke.
var sph: ViewBatch
var oct_b: ViewBatch
var seg_s: ViewBatch
var seg_a: ViewBatch
var halo: ViewBatch
var smoke: ViewBatch
## Set by the world from FightFx.lite (a large crowd): the shells draw fewer trail steps and smoke puffs.
var lite: bool = false
var lamp: MeshInstance3D
var lamp_glow: MeshInstance3D
var wind: MultiMeshInstance3D
## How strongly the gust shows (eased in real time, as r3tlGust).
var wind_a: float = 0.0
## Shapes drawn this frame (for the tests and the probe).
var shown: int = 0
## Whether the filled circles show. The browser game passes no width to them, so they come out the size of nothing
## there and only their rims show; effects.json "tele" "fills" draws them as they were meant.
var fills: bool = false
## Whether each warning is drawn at the size the fight hurts at (read from the fight's data and state): the frost
## cross's lanes as wide as they hit, the second set of fissures as bands, not dashes, the quake's wind-up out to
## where its ring stops, the ring as wide as its band, the rival's dash lane as wide as his touch. False: the
## browser game's look (effects.json "tele_true_size"; its numbers in "tele" "js_look").
var true_size: bool = true
## The browser game's look numbers (r3tele.js) where it does not follow the fight: the cross's lane width, the
## quake wind-up's fill and rim past the master, and the ambush arrows' ring (a share of the view's shorter side)
## and how far out they start.
var js_cross_w: float = 52.0
var js_quake_fill: float = 40.0
var js_quake_rim: float = 60.0
var ambush_view_k: float = 0.46
var ambush_slide: float = 60.0

var _c: Dictionary = {}
## Per shell look (fire, spout, ice, arrows): its colours by part.
var _shell: Dictionary = {}
var _h_rise: float = 1.15
var _sdf_mat: ShaderMaterial
var _wind_mat: ShaderMaterial
var _glow_mat: ShaderMaterial
var _basis: Basis = Basis()
var _t: float = 0.0
var _lamp_seen: bool = false
var _warm: bool = false


func _init(table: Dictionary) -> void:
	name = "Tele"
	cap = clampi(int(ViewData.num(table, "cap", 640.0)), 16, 4096)
	fills = table.get("fills", false) == true
	var js: Variant = table.get("js_look", {})
	if js is Dictionary:
		var jd: Dictionary = js
		js_cross_w = ViewData.num(jd, "cross_w", 52.0)
		js_quake_fill = ViewData.num(jd, "quake_fill", 40.0)
		js_quake_rim = ViewData.num(jd, "quake_rim", 60.0)
		ambush_view_k = ViewData.num(jd, "ambush_view_k", 0.46)
		ambush_slide = ViewData.num(jd, "ambush_slide", 60.0)
	var cols: Variant = table.get("colors", {})
	if cols is Dictionary:
		var cd: Dictionary = cols
		for k: Variant in cd:
			_c[str(k)] = ViewData.col(cd, str(k), Color.MAGENTA)
	var shells: Variant = table.get("shells", {})
	if shells is Dictionary:
		var sd: Dictionary = shells
		for look: Variant in sd:
			var parts: Variant = sd[look]
			if parts is Dictionary:
				var pd: Dictionary = parts
				var cols_of: Dictionary = {}
				for k: Variant in pd:
					cols_of[str(k)] = ViewData.col(pd, str(k), Color.MAGENTA)
				_shell[str(look)] = cols_of
	var big: AABB = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
	_sdf_mat = _material(_SDF, 2)
	sdf = ViewBatch.new(self, ZoneDraw._quad(0.5), _sdf_mat, 64, true)
	sdf.limit = cap
	sdf.mm.custom_aabb = big
	var oct: SphereMesh = SphereMesh.new()
	oct.radius = 1.0
	oct.height = 2.0
	oct.radial_segments = 4
	oct.rings = 1
	var lit: ShaderMaterial = _material(_LIT, 0)
	spikes = ViewBatch.new(self, oct, lit, 16, false)
	spikes.limit = 256
	spikes.mm.custom_aabb = big
	var ball: SphereMesh = SphereMesh.new()
	ball.radius = 1.0
	ball.height = 2.0
	ball.radial_segments = 12
	ball.rings = 6
	sph = ViewBatch.new(self, ball, lit, 16, false)
	sph.limit = 128
	var unlit: ShaderMaterial = _material(_SOLID, 0)
	oct_b = ViewBatch.new(self, oct, unlit, 16, false)
	oct_b.limit = 384
	var cube: BoxMesh = BoxMesh.new()
	seg_s = ViewBatch.new(self, cube, unlit, 16, false)
	seg_s.limit = 256
	seg_a = ViewBatch.new(self, cube, _material(_ADD, 9), 16, false)
	seg_a.limit = 256
	var sprite: ArrayMesh = ZoneDraw._quad(0.5)
	halo = ViewBatch.new(self, sprite, _material(_SPRITE % "blend_add", 10), 16, false)
	halo.limit = 128
	var sm: ShaderMaterial = _material(_SPRITE % "blend_mix", 7)
	sm.set_shader_parameter("add", 0.0)
	smoke = ViewBatch.new(self, sprite, sm, 16, false)
	smoke.limit = 384
	var made: Array[ViewBatch] = [sph, oct_b, seg_s, seg_a, halo, smoke]
	for b: ViewBatch in made:
		b.mm.custom_aabb = big
	lamp = MeshInstance3D.new()
	lamp.mesh = _lamp_mesh()
	lamp.material_override = _material(_LAMP, 0)
	lamp.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	lamp.visible = false
	add_child(lamp)
	_glow_mat = _material(_GLOW, 8)
	_glow_mat.set_shader_parameter("col", _rgb("shrine"))
	lamp_glow = MeshInstance3D.new()
	lamp_glow.mesh = ZoneDraw._quad(0.5)
	lamp_glow.material_override = _glow_mat
	lamp_glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	lamp_glow.visible = false
	add_child(lamp_glow)
	_wind_mat = _material(_WIND, 6)
	_wind_mat.set_shader_parameter("sand", _rgb("sand"))
	_wind_mat.set_shader_parameter("streak_col", _rgb("streak"))
	var mm: MultiMesh = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = ZoneDraw._quad(0.5)
	mm.instance_count = WIND_N
	var buf: PackedFloat32Array = PackedFloat32Array()
	buf.resize(WIND_N * 12)
	var q: int = 1234567
	for i: int in WIND_N:
		var s: Array[float] = [0.0, 0.0, 0.0, 0.0]
		for j: int in 4:
			q = (q * 16807) % 2147483647
			s[j] = float(q) / 2147483647.0
		buf[i * 12] = s[0]
		buf[i * 12 + 4] = s[1]
		buf[i * 12 + 8] = s[2]
		buf[i * 12 + 1] = s[3]
	mm.buffer = buf
	mm.custom_aabb = big
	wind = MultiMeshInstance3D.new()
	wind.multimesh = mm
	wind.material_override = _wind_mat
	wind.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	wind.visible = false
	add_child(wind)


func _material(code: String, order: int) -> ShaderMaterial:
	var sh: Shader = Shader.new()
	sh.code = code
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = sh
	m.render_priority = order
	return m


func _col(k: String) -> Color:
	return _c.get(k, Color.MAGENTA)


func _rgb(k: String) -> Vector3:
	var c: Color = _col(k)
	return Vector3(c.r, c.g, c.b)


## A new frame at fight time t: nothing drawn yet.
func begin(t: float) -> void:
	_begin_all()
	shown = 0
	_t = t
	_lamp_seen = false


## The end of a frame: the gust (real time dt, view clock clock_t), the lantern if no shrine showed, the batches.
func finish(f: Fight, clock_t: float, dt: float, cam_x: float, cam_y: float) -> void:
	if _warm:
		return
	_gust(f, clock_t, dt, cam_x, cam_y)
	if not _lamp_seen:
		lamp.visible = false
		lamp_glow.visible = false
	_sdf_mat.set_shader_parameter("time", _t)
	shown = sdf.n
	_end_all()


func _begin_all() -> void:
	sdf.begin()
	spikes.begin()
	sph.begin()
	oct_b.begin()
	seg_s.begin()
	seg_a.begin()
	halo.begin()
	smoke.begin()


func _end_all() -> void:
	sdf.end()
	spikes.end()
	sph.end()
	oct_b.end()
	seg_s.end()
	seg_a.end()
	halo.end()
	smoke.end()


# ---------- the shapes (r3tlPut and its helpers) ----------

func _put(shape: float, x: float, z: float, hx: float, hz: float, cs: float, sn: float, c: Color, alpha: float,
		d0: float, d1: float, d2: float, d3: float, e0: float, e1: float, e2: float, e3: float, glow: float) -> void:
	if sdf.n >= cap or alpha <= 0.003:
		return
	_basis.x = Vector3(x, z, hx)
	_basis.y = Vector3(hz, cs, sn)
	_basis.z = Vector3(d0, d1, d2)
	sdf.add_basis(_basis, d3, shape, glow, Color(c.r, c.g, c.b, minf(1.0, alpha)), Color(e0, e1, e2, e3))


## A circle of radius r: width 0 fills it; dashes on/off flowing at flow, the share arc of it drawn, a shimmer, a
## white core and a halo glow wide (r3tlCircle).
func circle(x: float, y: float, r: float, c: Color, alpha: float, width: float, glow: float = 0.0, on_l: float = 0.0,
		off_l: float = 0.0, flow: float = 0.0, arc: float = 1.0, shim: float = 0.0, white: float = 0.0) -> void:
	if r <= 0.5 or (width <= 0.0 and not fills):
		return
	var h: float = r + width * 0.5 + glow * 2.2 + 3.0
	_put(CIRCLE, x, y, h, h, 1.0, 0.0, c, alpha, r, width, on_l, off_l, flow, arc, shim, white, glow)


## A line from (x, y) along angle a for ln, the share of it from the start drawn (r3tlSeg).
func seg(x: float, y: float, a: float, ln: float, width: float, c: Color, alpha: float, glow: float = 0.0,
		on_l: float = 0.0, off_l: float = 0.0, flow: float = 0.0, share: float = 1.0, shim: float = 0.0,
		white: float = 0.0) -> void:
	if ln <= 0.5:
		return
	var cs: float = cos(a)
	var sn: float = sin(a)
	var h: float = ln / 2.0
	_put(SEG, x + cs * h, y + sn * h, h + 2.0, width * 0.5 + glow * 2.2 + 3.0, cs, sn, c, alpha, ln, width, on_l,
			off_l, flow, share, shim, white, glow)


## A piece of a polyline from (x0, y0) to (x1, y1), stretched by half its width so the pieces join (r3tlSegTo).
func seg_to(x0: float, y0: float, x1: float, y1: float, width: float, c: Color, alpha: float, glow: float = 0.0,
		white: float = 0.0) -> void:
	var dx: float = x1 - x0
	var dy: float = y1 - y0
	var ln: float = sqrt(dx * dx + dy * dy)
	if ln <= 0.01:
		return
	var cs: float = dx / ln
	var sn: float = dy / ln
	var h: float = ln / 2.0
	_put(SEG, x0 + cs * h, y0 + sn * h, h + width * 0.5 + 2.0, width * 0.5 + glow * 2.2 + 3.0, cs, sn, c, alpha,
			ln + width * 0.6, width, 0.0, 0.0, 0.0, 1.0, 0.0, white, glow)


## An arrow along a: its tip, back, notch and half width (r3tlChev).
func chev(x: float, y: float, a: float, tip: float, back: float, notch: float, hw: float, c: Color, alpha: float,
		glow: float = 0.0, white: float = 0.0) -> void:
	var h: float = maxf(maxf(absf(tip), absf(back)), hw) + glow * 2.2 + 3.0
	_put(CHEV, x, y, h, h, cos(a), sin(a), c, alpha, tip, back, notch, hw, 0.0, 0.0, 0.0, white, glow)


## A lane's two side edges, thin glowing dashes flowing along it (r3tlEdges).
func edges(x: float, y: float, a: float, ln: float, w: float, c: Color, alpha: float, flow: float,
		share: float = 1.0) -> void:
	var ox: float = -sin(a) * w * 0.5
	var oy: float = cos(a) * w * 0.5
	seg(x + ox, y + oy, a, ln, 2.0, c, alpha, 3.0, 26.0, 14.0, flow, share)
	seg(x - ox, y - oy, a, ln, 2.0, c, alpha, 3.0, 26.0, 14.0, flow, share)


## A soft round glow of radius r (r3tlGlow).
func glow_at(x: float, y: float, r: float, c: Color, alpha: float = 1.0) -> void:
	_put(GLOW, x, y, r, r, 1.0, 0.0, c, alpha, r, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)


func _pulse(s: float) -> float:
	return 0.55 + 0.45 * sin(_t * s)


# ---------- the hazards ----------

## One of the fight's attacks on the hero side of the ground: true when it was drawn here.
func hazard(f: Fight, a: Attack) -> bool:
	if not on:
		return false
	match a.shape:
		Attack.Shape.STORM:
			_storm(a)
			_shell_of(f, a)
		Attack.Shape.RING:
			if a.delay <= 0.0:
				var q: float = maxf(0.0, 1.0 - a.r / maxf(a.max_r, 0.001))
				if true_size and a.band > 0.0:
					circle(a.x, a.y, a.r, _col("quake"), q * 0.35, a.band * 2.0)
				circle(a.x, a.y, a.r, _col("quake"), q, 5.0, 8.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.2)
				circle(a.x, a.y, a.r, _col("quake_edge"), q, 1.5)
		Attack.Shape.AREA:
			_whirl(a)
		Attack.Shape.SPOKES:
			_fissure(f, a)
		_:
			return false
	return true


## r3tlHazards storm: the danger circle fills in as the shell nears, and a pip closes on the landing point.
func _storm(a: Attack) -> void:
	var k: float = clampf(1.0 - a.life / (a.max_life if a.max_life > 0.0 else 1.35), 0.0, 1.0)
	var c: Color = _col("storm")
	circle(a.x, a.y, a.r, c, 0.24, 0.0)
	circle(a.x, a.y, a.r * k, c, 0.14, 0.0)
	circle(a.x, a.y, a.r, c, 1.0, 3.0, 5.0, 0.0, 0.0, 0.0, 1.0, 0.25, 0.35)
	circle(a.x, a.y, a.r * k, c, 0.69, 2.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.3)
	circle(a.x, a.y, maxf(7.0, a.r * (1.0 - k) * 0.32), _col("storm_pip"), 0.65, 2.0)


## r3xWhirlFissure whirl: the rim, a breathing inner rim, the core, its glow, and three arms spiralling in.
func _whirl(a: Attack) -> void:
	var fade: float = clampf(a.life / 0.4, 0.0, 1.0)
	var c: Color = _col("whirl")
	var pale: Color = _col("whirl_pale")
	var core: float = a.core if a.core > 0.0 else a.r * 0.3
	# r3x's rings are bands from .9 to 1 of the radius, added on (so paler): here a whitened band.
	var rb: float = a.r * (0.9 + 0.1 * sin(_t * 8.0))
	circle(a.x, a.y, a.r * 0.95, c, 0.55 * fade, a.r * 0.1, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.6)
	circle(a.x, a.y, rb * 0.95, pale, 0.3 * fade, rb * 0.1, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.6)
	circle(a.x, a.y, core * 0.95, pale, 0.6 * fade, core * 0.1, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.6)
	glow_at(a.x, a.y, core * 1.2, c, 0.45 * fade / 0.6)
	for j: int in 3:
		var a0: float = _t * 5.0 + j * 2.094
		var px: float = a.x + cos(a0) * a.r
		var py: float = a.y + sin(a0) * a.r
		for i: int in range(1, 11):
			var u: float = i / 10.0
			var r: float = a.r - (a.r - core * 0.5) * u
			var an: float = a0 + u * 2.4
			var nx: float = a.x + cos(an) * r
			var ny: float = a.y + sin(an) * r
			seg_to(px, py, nx, ny, 3.2, c, 0.85 * fade, 0.0, 0.5)
			px = nx
			py = ny


## r3xWhirlFissure fissure: dashed warnings while it waits, then zigzag cracks with crystal spikes.
func _fissure(f: Fight, a: Attack) -> void:
	var m: Dictionary = f.data.moves.get("cross", {})
	var band: float = (a.width + _spoke_reach(f)) * 2.0
	if a.delay > 0.0:
		var k: float = clampf(1.0 - a.delay / maxf(FightData.num(m, "then") if m.has("then") else 0.7, 0.001), 0.0,
				1.0)
		for j: int in a.n:
			var an: float = a.angle + j * TAU / a.n
			if true_size:
				seg(a.x, a.y, an, a.length, band, _col("fissure_warn"), 0.12 + 0.2 * k)
				edges(a.x, a.y, an, a.length, band, _col("fissure_warn"), 0.3 + 0.5 * k, 90.0)
			seg(a.x, a.y, an, a.length, 2.2, _col("fissure_warn"), 0.35 + 0.5 * k, 0.0, 24.0, 20.0)
		return
	var life: float = a.max_life if a.max_life > 0.0 else (FightData.num(m, "life") if m.has("life") else 0.3)
	var fl: float = maxf(0.0, a.life / maxf(life, 0.001))
	var fk: float = 0.4 + 0.6 * fl
	var c: Color = _col("cross")
	var white: Color = _col("fissure_white")
	var step: float = a.length / (ZIG.size() - 1)
	for j: int in a.n:
		var an: float = a.angle + j * TAU / a.n
		if true_size:
			seg(a.x, a.y, an, a.length, band, c, 0.2 * fk)
		var ca: float = cos(an)
		var sa: float = sin(an)
		var px: float = a.x
		var py: float = a.y
		for i: int in range(1, ZIG.size()):
			var d: float = i * step
			var o: float = ZIG[i]
			var x: float = a.x + ca * d - sa * o
			var y: float = a.y + sa * d + ca * o
			seg_to(px, py, x, y, 10.0, c, 0.55 * fk)
			seg_to(px, py, x, y, 3.0, white, fk)
			px = x
			py = y
		var d2: float = 40.0
		while d2 < a.length:
			spikes.add(a.x + ca * d2, 7.0 * fl, a.y + sa * d2, 5.0 * fl + 1.0, 14.0 * fl + 1.0, 5.0 * fl + 1.0, 0.0,
					Color(white, 0.9))
			d2 += 60.0


# ---------- the falling storm shells (r3fx.js r3xStorms) ----------

## Where shell a is at u (0 at its launch, 1 at impact): Storms.pos, worked out here so a frame allocates nothing.
func _shell_pos(a: Attack, u: float) -> Vector3:
	var inv: float = 1.0 - u
	return Vector3(a.x + a.ox * inv, maxf(0.0, a.peak * inv * (1.0 + _h_rise * u)), a.y + a.oy * inv)


## A shell in flight: its arc of trail and smoke, its shadow below, the shell of its look and its halo.
func _shell_of(f: Fight, a: Attack) -> void:
	if not (a.life > 0.0) or a.max_life <= 0.0:
		return
	var path: Variant = f.data.storms.get("path", {})
	if path is Dictionary:
		var pd: Dictionary = path
		_h_rise = FightData.num(pd, "h_rise") if pd.has("h_rise") else 1.15
	var u: float = clampf(1.0 - a.life / a.max_life, 0.0, 1.0)
	var p: Vector3 = _shell_pos(a, u)
	var d: Vector3 = p - _shell_pos(a, maxf(0.0, u - 0.01))
	if d.length_squared() < 0.000001:
		d = Vector3(0.0, -1.0, 0.0)
	d = d.normalized()
	var look: String = a.look if _shell.has(a.look) else "fire"
	var col: Dictionary = _shell.get(look, {})
	var trail: Color = _part(col, "trail")
	var smoke_c: Color = _part(col, "smoke")
	var prev: Vector3 = p
	var prev_u: float = u
	# Under a large crowd (lite) three trail steps and a puff on every other, as the browser game's low setting.
	var steps: int = 3 if lite else 5
	for i: int in range(1, steps + 1):
		var pu: float = maxf(0.0, u - i * 0.048)
		if pu >= prev_u - 0.001:
			break
		var q: Vector3 = _shell_pos(a, pu)
		var fk: float = 1.0 - float(i) / float(steps + 1)
		_seg3(seg_a, prev, q, 1.8 + 6.2 * fk, trail, 0.72 * fk)
		if not lite or (i & 1) == 1:
			smoke.add(q.x, q.y, q.z, 16.0 + i * 6.5, 1.0, 1.0, 0.0, smoke_c)
		prev = q
		prev_u = pu
	var sh: float = 28.0 * (1.25 - 0.55 * u)
	glow_at(p.x, p.z, sh * 0.5, _col("shadow"), 0.8)
	var yaw: float = atan2(d.x, d.z)
	var pitch: float = -asin(clampf(d.y, -1.0, 1.0))
	var glow: Color = _part(col, "glow")
	var hl: Color = _part(col, "halo")
	match look:
		"spout":
			_put3(sph, p, Vector3(11.5, 11.5, 16.0), pitch, yaw, 0.0, _part(col, "shell"))
			_put3(oct_b, p + d * 10.0, Vector3(6.5, 6.5, 10.0), pitch, yaw, 0.0, glow)
			halo.add(p.x, p.y, p.z, 62.0 + 18.0 * u, 1.0, 1.0, 0.0, Color(hl, 0.85))
		"ice":
			var spin: float = _t * 4.5 + a.x * 0.05
			_put3(spikes, p, Vector3(13.5, 18.0, 12.5), spin * 0.7, spin, spin * 0.4, _part(col, "shell"))
			_put3(oct_b, p, Vector3(8.5, 12.0, 8.5), spin * 0.7, spin, spin * 0.4, glow)
			halo.add(p.x, p.y, p.z, 64.0 + 16.0 * u, 1.0, 1.0, 0.0, Color(hl, 0.85))
		"arrows":
			# Five war-arrows riding the arc, one in the middle and four around it.
			var side: Vector3 = Vector3(-d.z, 0.0, d.x)
			if side.length_squared() > 0.000001:
				side = side.normalized()
			else:
				side = Vector3(1.0, 0.0, 0.0)
			var up: Vector3 = Vector3(-side.z * d.y, side.z * d.x - side.x * d.z, side.x * d.y)
			var shaft: Color = _part(col, "shell")
			for j: int in 5:
				var ang: float = j * 1.5708
				var rad: float = 11.0 if j > 0 else 0.0
				var o: Vector3 = p + side * (cos(ang) * rad) + up * (sin(ang) * rad)
				_seg3(seg_s, o - d * 24.0, o + d * 10.0, 2.2, shaft, 1.0)
				_put3(oct_b, o + d * 12.0, Vector3(3.4, 3.4, 7.5), pitch, yaw, 0.0, glow)
			halo.add(p.x, p.y, p.z, 54.0 + 14.0 * u, 1.0, 1.0, 0.0, Color(hl, 0.75))
		_:
			# A cast-iron shell with a glowing ember head and a hot flare.
			_put3(sph, p, Vector3(11.5, 11.5, 15.5), pitch, yaw, 0.0, _part(col, "shell"))
			_put3(spikes, p - d * 10.0, Vector3(7.0, 7.0, 8.0), pitch, yaw, 0.0, _part(col, "tail"))
			_put3(oct_b, p + d * 11.0, Vector3(7.5, 7.5, 10.0), pitch, yaw, 0.0, glow)
			_put3(oct_b, p + d * 13.0, Vector3(4.2, 4.2, 6.0), pitch, yaw, 0.0, _part(col, "hot"))
			halo.add(p.x, p.y, p.z, 66.0 + 20.0 * u, 1.0, 1.0, 0.0, Color(hl, 0.9))


func _part(col: Dictionary, k: String) -> Color:
	return col.get(k, Color.MAGENTA)


## A copy in batch b at p, scaled by s and turned by pitch, yaw and roll (three.js' YXZ order, r3xPut).
func _put3(b: ViewBatch, p: Vector3, s: Vector3, rx: float, ry: float, rz: float, c: Color) -> void:
	var r: Basis = Basis.from_euler(Vector3(rx, ry, rz), EULER_ORDER_YXZ)
	_basis.x = r.x * s.x
	_basis.y = r.y * s.y
	_basis.z = r.z * s.z
	b.add_basis(_basis, p.x, p.y, p.z, c, Color(0.0, 0.0, 0.0, 0.0))


## A box from p to q, w thick, in batch b (r3xSeg), with strength k.
func _seg3(b: ViewBatch, p: Vector3, q: Vector3, w: float, c: Color, k: float) -> void:
	var d: Vector3 = q - p
	var ln: float = d.length()
	if ln < 0.001:
		return
	d /= ln
	var side: Vector3 = d.cross(Vector3.UP)
	if side.length_squared() < 0.000001:
		side = Vector3(1.0, 0.0, 0.0)
	side = side.normalized()
	var up: Vector3 = side.cross(d)
	_basis.x = side * w
	_basis.y = up * w
	_basis.z = d * ln
	var m: Vector3 = (p + q) * 0.5
	b.add_basis(_basis, m.x, m.y, m.z, Color(c, k), Color(0.0, 0.0, 0.0, 0.0))


# ---------- the masters' wind-ups (r3tlCasts) ----------

## Master e winding up a move: true when it was drawn here.
func cast(f: Fight, e: Foe) -> bool:
	if not on:
		return false
	if not (e.wind > 0.0):
		return true
	var k: float = 1.0 - e.wind / maxf(e.wind_max, 0.001)
	var move: String = str(e.spec.get("attack", ""))
	var m: Dictionary = f.data.moves.get(move, {})
	match move:
		"volley":
			var side: int = int(FightData.num(m, "side"))
			var spread: float = FightData.num(m, "spread")
			var c: Color = _col("volley")
			var al: float = 0.8 if k > 0.6 else 0.4
			for i: int in range(-side, side + 1):
				seg(e.x, e.y, e.move_a + i * spread, 420.0, 2.0, c, al, 4.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.3)
			for i: int in range(-side, side + 1):
				seg(e.x, e.y, e.move_a + i * spread, 420.0 * k, 6.0, c, 0.18)
		"quake":
			if true_size:
				# The ring grows from the master's edge to max and hurts a band either side of its front.
				var reach: float = FightData.num(m, "max") + FightData.num(m, "band")
				circle(e.x, e.y, e.r + (reach - e.r) * k, _col("cast_quake"), 0.2, 0.0)
				circle(e.x, e.y, e.r + (reach - e.r) * k, _col("cast_quake"), 0.45, 2.0)
				circle(e.x, e.y, reach, _col("cast_quake_edge"), 1.0, 3.0, 5.0, 0.0, 0.0, 0.0, 1.0, 0.25, 0.3)
			else:
				circle(e.x, e.y, e.r + js_quake_fill * k, _col("cast_quake"), 0.33, 0.0)
				circle(e.x, e.y, e.r + js_quake_rim, _col("cast_quake_edge"), 1.0, 3.0, 5.0, 0.0, 0.0, 0.0, 1.0, 0.25,
						0.3)
		"whirl":
			var x: float = e.move_x
			var y: float = e.move_y
			var r: float = FightData.num(m, "r") if m.has("r") else 150.0
			var core: float = FightData.num(m, "core") if m.has("core") else 46.0
			var c: Color = _col("whirl")
			circle(x, y, r, c, 0.17, 0.0)
			circle(x, y, r * k, c, 0.12, 0.0)
			if k <= 0.7:
				circle(x, y, r, c, 1.0, 2.0, 4.0, 14.0, 10.0, -40.0, 1.0, 0.0, 0.3)
			else:
				circle(x, y, r, c, 1.0, 3.0, 6.0, 0.0, 0.0, 0.0, 1.0, 0.3, 0.4)
			circle(x, y, core, c, 0.8, 2.0, 0.0, 6.0, 6.0, 30.0)
			for j: int in 3:
				var a0: float = _t * 4.0 + j * 2.094
				var px: float = x + cos(a0) * r
				var py: float = y + sin(a0) * r
				for i: int in range(1, 9):
					var u: float = i / 8.0
					var rr: float = r - r * 0.8 * u
					var a: float = a0 + u * (0.9 + 1.6 * k)
					var nx: float = x + cos(a) * rr
					var ny: float = y + sin(a) * rr
					seg_to(px, py, nx, ny, 2.5, c, 0.67, 2.0)
					px = nx
					py = ny
		"cross":
			var ln: float = FightData.num(m, "len") if m.has("len") else 620.0
			var n: int = int(FightData.num(m, "n")) if m.has("n") else 4
			var c: Color = _col("cross")
			# True size: each lane as wide as it hurts (its half width plus the reach a hero is caught at).
			var cw: float = (FightData.num(m, "w") + _spoke_reach(f)) * 2.0 if true_size else js_cross_w
			for j: int in n:
				var a: float = e.move_a + j * TAU / n
				seg(e.move_x, e.move_y, a, ln, maxf(1.0, cw * k), c, 0.33, 0.0, 0.0, 0.0, 0.0, 1.0, 0.2)
				if k > 0.15:
					edges(e.move_x, e.move_y, a, ln, cw * k, c, 0.45 * k, 90.0)
				seg(e.move_x, e.move_y, a, ln, 2.0, c, 1.0, 4.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.35)
			for j: int in n:
				var a2: float = e.move_a + PI / 4.0 + j * TAU / n
				if true_size:
					seg(e.move_x, e.move_y, a2, ln, cw, c, 0.1)
					edges(e.move_x, e.move_y, a2, ln, cw, c, 0.3, 60.0)
				seg(e.move_x, e.move_y, a2, ln, 2.0, c, 0.4, 0.0, 14.0, 10.0, 60.0)
		"cavalry":
			var c: Color = _col("cavalry")
			var lanes: int = floori(e.lanes.size() / 5.0)
			for l: int in lanes:
				var lx: float = e.lanes[l * 5]
				var ly: float = e.lanes[l * 5 + 1]
				var ldx: float = e.lanes[l * 5 + 2]
				var ldy: float = e.lanes[l * 5 + 3]
				var llen: float = e.lanes[l * 5 + 4]
				var a: float = atan2(ldy, ldx)
				seg(lx, ly, a, llen, 60.0, c, 0.12 * (0.5 + 0.5 * k))
				seg(lx, ly, a, llen * k, 60.0, c, 0.08, 0.0, 0.0, 0.0, 0.0, 1.0, 0.3)
				edges(lx, ly, a, llen, 60.0, c, 0.3 + 0.5 * k, 320.0)
				var al: float = 0.35 + 0.65 * k
				var d: float = fmod(_t * 320.0, 140.0)
				while d < llen:
					chev(lx + ldx * d, ly + ldy * d, a, 16.0, -10.0, -4.0, 14.0, c, al, 3.0, 0.2)
					d += 140.0
		"blink":
			var c: Color = _col("blink")
			circle(e.move_x, e.move_y, 50.0, c, 0.2, 0.0)
			circle(e.move_x, e.move_y, 50.0 * k, c, 0.18, 0.0)
			circle(e.move_x, e.move_y, 50.0 * k, _col("blink_core"), 1.0, 2.0, 3.0)
			circle(e.move_x, e.move_y, 50.0, c, 1.0, 2.0, 4.0, 0.0, 0.0, 0.0, 1.0, 0.3, 0.3)
		_:
			return false
	return true


# ---------- the stage events (r3tlEvents) ----------

## The stage event's marks around hero h: true when it was drawn here.
func event(f: Fight, h: FightHero) -> bool:
	var s: StageEvent = f.ev
	if not on or s == null:
		return false
	var warn: bool = s.phase == "warn"
	match s.id:
		"ambush":
			if warn:
				var k: float = 1.0 - s.t / maxf(s.len, 0.001)
				var al: float = 0.35 + 0.5 * _pulse(10.0)
				var c: Color = _col("ambush")
				for i: int in 20:
					var a: float = i / 20.0 * TAU + _t * 0.2
					var r: float = minf(f.view_w(), f.view_h()) * ambush_view_k + (1.0 - k) * ambush_slide
					chev(h.x + cos(a) * r, h.y + sin(a) * r, a + PI, 26.0, -14.0, -5.0, 18.0, c, al, 4.0, 0.25)
		"stampede":
			if not s.lanes.is_empty():
				var k: float = 1.0 - maxf(0.0, s.lane_t) / 3.0
				var ca: float = 0.35 + 0.5 * k * _pulse(12.0)
				var gold: Color = _col("stampede")
				var ink: Color = _col("stampede_ink")
				var edge: Color = _col("stampede_edge")
				var n: int = floori(s.lanes.size() / 5.0)
				for l: int in n:
					var lx: float = s.lanes[l * 5]
					var ly: float = s.lanes[l * 5 + 1]
					var ldx: float = s.lanes[l * 5 + 2]
					var ldy: float = s.lanes[l * 5 + 3]
					var llen: float = s.lanes[l * 5 + 4]
					var a: float = atan2(ldy, ldx)
					seg(lx, ly, a, llen, 70.0, gold, 0.12 + 0.22 * k)
					var ox: float = -sin(a) * 35.0
					var oy: float = cos(a) * 35.0
					seg(lx + ox, ly + oy, a, llen, 7.0, ink, 0.4 + 0.3 * k)
					seg(lx - ox, ly - oy, a, llen, 7.0, ink, 0.4 + 0.3 * k)
					edges(lx, ly, a, llen, 70.0, edge, 0.3 + 0.5 * k, 260.0)
					var d: float = fmod(_t * 260.0, 140.0)
					while d < llen:
						chev(lx + ldx * d, ly + ldy * d, a, 20.0, -13.0, -4.0, 18.0, ink, ca * 0.7)
						chev(lx + ldx * d, ly + ldy * d, a, 16.0, -10.0, -4.0, 14.0, edge, ca, 3.0, 0.2)
						d += 140.0
		"encircle":
			var c: Color = _col("encircle")
			if warn:
				var al: float = 0.4 + 0.5 * _pulse(9.0)
				for i: int in 16:
					var a: float = i / 16.0 * TAU
					circle(h.x + cos(a) * 360.0, h.y + sin(a) * 360.0, 16.0, c, al, 3.0, 4.0, 0.0, 0.0, 0.0, 1.0, 0.0,
							0.25)
			elif s.ring_r > 0.0:
				circle(s.cx, s.cy, s.ring_r, c, 0.6, 3.0, 5.0, 14.0, 12.0, -50.0)
		"thief":
			var c: Color = _col("thief")
			if warn:
				var r: float = 44.0 * (0.85 + 0.15 * _pulse(8.0))
				circle(s.spot_x, s.spot_y, r, c, 0.16, 0.0)
				circle(s.spot_x, s.spot_y, r, c, 1.0, 2.5, 5.0, 0.0, 0.0, 0.0, 1.0, 0.3, 0.35)
				_glint(s.spot_x, s.spot_y, c)
			else:
				var e: Foe = s.thief
				if e != null and not e.dead and not e.gone:
					var stun: bool = e.statuses != null and e.statuses.has("stun")
					var r: float = e.r + 18.0 + sin(_t * 8.0) * 3.0
					var cc: Color = _col("thief_stun") if stun else c
					glow_at(e.x, e.y, r * 1.6, cc, 0.9 if stun else 0.55)
					circle(e.x, e.y, r, cc, 0.22 if stun else 0.12, 0.0)
					circle(e.x, e.y, r, cc, 1.0, 3.2 if stun else 2.4, 5.0, 12.0, 8.0, 0.0 if stun else 65.0, 1.0, 0.25,
							0.6 if stun else 0.3)
		"shrine":
			var r: float = FightData.num(s.def, "r") if s.def.has("r") else 95.0
			var need: float = FightData.num(s.def, "hold") if s.def.has("hold") else 3.0
			var c: Color = _col("shrine")
			circle(s.spot_x, s.spot_y, r, c, 0.1 if warn else 0.2, 0.0)
			circle(s.spot_x, s.spot_y, r, c, 1.0, 2.0, 5.0, 0.0, 0.0, 0.0, 1.0, 0.3, 0.3)
			if not warn and s.hold > 0.0:
				circle(s.spot_x, s.spot_y, r - 6.0, _col("shrine_core"), 1.0, 6.0, 4.0, 0.0, 0.0, 0.0,
						minf(1.0, s.hold / maxf(need, 0.001)), 0.0, 0.2)
			_lamp_at(s.spot_x, s.spot_y, 1.0 - s.t / maxf(s.len, 0.001) if warn else 1.0)
		"rival":
			if warn:
				_glint(s.spot_x, s.spot_y, _col("rival_glint"))
			else:
				var e: Foe = s.rival
				if e != null and not e.dead and not e.gone and e.phase == Foe.Duel.AIM:
					var aim: float = FightData.num(f.data.rival, "aim") if f.data.rival.has("aim") else 0.75
					var k: float = 1.0 - e.phase_t / maxf(aim, 0.001)
					var a: float = atan2(e.aim_y, e.aim_x)
					var c: Color = _col("rival")
					# His dash: dash seconds at dash_speed; as wide as his touch reaches a hero when true to size.
					var rv: Dictionary = f.data.rival
					var dl: float = FightData.num(rv, "dash") * FightData.num(rv, "dash_speed")
					var rw: float = (e.r + FightData.num(f.data.hero, "r")) * 2.0 if true_size else e.r * 2.0
					seg(e.x, e.y, a, dl, rw, c, 0.18 + 0.4 * k)
					edges(e.x, e.y, a, dl, rw, c, 0.3 + 0.5 * k, 200.0)
					seg(e.x, e.y, a, dl, 2.0, _col("rival_line"), 1.0, 3.0, 0.0, 0.0, 0.0, k, 0.0, 0.3)
		_:
			return false
	return true


## How far past a fissure's half width a hero is still caught (masters.json "shot" "spoke_reach").
static func _spoke_reach(f: Fight) -> float:
	return FightData.num(f.data.shot, "spoke_reach") if f.data.shot.has("spoke_reach") else 0.0


## A spot that glints: a glow and a cross of light (r3tlGlint).
func _glint(x: float, y: float, c: Color) -> void:
	var k: float = _pulse(8.0)
	glow_at(x, y, 40.0 + 20.0 * k, c)
	seg(x - 18.0 * k, y, 0.0, 36.0 * k, 2.0, c, 1.0, 3.0)
	seg(x, y - 26.0 * k, PI / 2.0, 52.0 * k, 2.0, c, 1.0, 3.0)


## The shrine's stone lantern at (x, y), risen by rise (0 to 1), its glow breathing (r3tlLampAt).
func _lamp_at(x: float, y: float, rise: float) -> void:
	_lamp_seen = true
	var up: float = maxf(0.02, rise)
	lamp.visible = true
	lamp.position = Vector3(x, 0.0, y)
	lamp.scale = Vector3(1.0, up, 1.0)
	lamp_glow.visible = true
	lamp_glow.position = Vector3(x, 40.0 * up, y)
	_glow_mat.set_shader_parameter("size", (100.0 + 16.0 * _pulse(4.0)) * maxf(0.05, rise))


## The desert gust: the wind's strength eases to its target in real time (r3tlGust).
func _gust(f: Fight, clock_t: float, dt: float, cam_x: float, cam_y: float) -> void:
	var target: float = 0.0
	if on and f.gust_on:
		var g: Dictionary = f.data.storms.get("gust", {})
		var secs: float = FightData.num(g, "secs") if g.has("secs") else 5.0
		target = minf(1.0, minf(maxf(0.0, (secs - f.gust_t) / 0.5), maxf(0.0, f.gust_t / 0.8)))
	wind_a += (target - wind_a) * minf(1.0, dt * 8.0)
	if wind_a < 0.01 and target <= 0.0:
		wind_a = 0.0
		wind.visible = false
		return
	wind.visible = true
	if f.gust_on:
		_wind_mat.set_shader_parameter("dir", Vector2(f.gust_dx, f.gust_dy))
	_wind_mat.set_shader_parameter("alpha", wind_a)
	_wind_mat.set_shader_parameter("centre", Vector2(cam_x, cam_y))
	_wind_mat.set_shader_parameter("time", clock_t)


## A new fight: no wind, no lantern.
func reset() -> void:
	wind_a = 0.0
	wind.visible = false
	lamp.visible = false
	lamp_glow.visible = false


## The warm-up: one of every shape, a spike, the lantern, its glow and the wind, so nothing compiles mid-fight.
func warm(yes: bool) -> void:
	_warm = yes
	_begin_all()
	if yes:
		_t = 0.0
		circle(-200.0, 0.0, 30.0, Color.WHITE, 1.0, 3.0, 4.0, 10.0, 6.0, 20.0, 0.7, 0.3, 0.3)
		seg(-150.0, 0.0, 0.0, 60.0, 4.0, Color.WHITE, 1.0, 3.0, 10.0, 6.0, 20.0, 0.8, 0.3, 0.3)
		chev(-60.0, 0.0, 0.0, 16.0, -10.0, -4.0, 14.0, Color.WHITE, 1.0, 3.0, 0.2)
		glow_at(0.0, 0.0, 30.0, Color.WHITE)
		spikes.add(60.0, 10.0, 0.0, 6.0, 14.0, 6.0, 0.0, Color.WHITE)
		sph.add(80.0, 10.0, 0.0, 6.0, 6.0, 6.0, 0.0, Color.WHITE)
		oct_b.add(100.0, 10.0, 0.0, 6.0, 6.0, 6.0, 0.0, Color.WHITE)
		seg_s.add(-100.0, 10.0, 20.0, 6.0, 6.0, 6.0, 0.0, Color.WHITE)
		seg_a.add(-80.0, 10.0, 20.0, 6.0, 6.0, 6.0, 0.0, Color.WHITE)
		halo.add(-60.0, 10.0, 20.0, 20.0, 1.0, 1.0, 0.0, Color.WHITE)
		smoke.add(-40.0, 10.0, 20.0, 20.0, 1.0, 1.0, 0.0, Color.WHITE)
		lamp.visible = true
		lamp.position = Vector3(120.0, 0.0, 0.0)
		lamp.scale = Vector3.ONE
		lamp_glow.visible = true
		lamp_glow.position = Vector3(120.0, 40.0, 0.0)
		wind.visible = true
		_wind_mat.set_shader_parameter("alpha", 1.0)
	else:
		reset()
	_end_all()


## The lantern (r3tlLampMake): a base, a post, the lit lamp, a four-sided roof and its knob, in one mesh.
static func _lamp_mesh() -> ArrayMesh:
	var stone: Color = Color(0.165, 0.239, 0.231, 1.0)
	var roof: Color = Color(0.235, 0.341, 0.325, 1.0)
	var light: Color = Color(0.788, 1.0, 0.914, 0.0)
	var v: PackedVector3Array = PackedVector3Array()
	var nrm: PackedVector3Array = PackedVector3Array()
	var col: PackedColorArray = PackedColorArray()
	var idx: PackedInt32Array = PackedInt32Array()
	var parts: Array[PrimitiveMesh] = []
	var where: Array[Vector3] = []
	var tint: Array[Color] = []
	var turn: Array[float] = []
	var box: Array[Vector3] = [Vector3(32.0, 8.0, 32.0), Vector3(14.0, 36.0, 14.0), Vector3(16.0, 10.0, 16.0)]
	var box_y: Array[float] = [4.0, 26.0, 40.0]
	var box_c: Array[Color] = [stone, stone, light]
	for i: int in 3:
		var b: BoxMesh = BoxMesh.new()
		b.size = box[i]
		parts.append(b)
		where.append(Vector3(0.0, box_y[i], 0.0))
		tint.append(box_c[i])
		turn.append(0.0)
	var cone: CylinderMesh = CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 25.0
	cone.height = 18.0
	cone.radial_segments = 4
	cone.rings = 1
	cone.cap_top = false
	parts.append(cone)
	where.append(Vector3(0.0, 54.0, 0.0))
	tint.append(roof)
	turn.append(PI / 4.0)
	var knob: BoxMesh = BoxMesh.new()
	knob.size = Vector3(5.0, 6.0, 5.0)
	parts.append(knob)
	where.append(Vector3(0.0, 66.0, 0.0))
	tint.append(roof)
	turn.append(0.0)
	for i: int in parts.size():
		var arr: Array = parts[i].get_mesh_arrays()
		var pv: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var pn: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
		var pidx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
		var base: int = v.size()
		var rot: Basis = Basis(Vector3.UP, turn[i])
		for j: int in pv.size():
			v.append(rot * pv[j] + where[i])
			nrm.append(rot * pn[j])
			col.append(tint[i])
		for j: int in pidx.size():
			idx.append(pidx[j] + base)
	var out: Array = []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = v
	out[Mesh.ARRAY_NORMAL] = nrm
	out[Mesh.ARRAY_COLOR] = col
	out[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, out)
	return m
