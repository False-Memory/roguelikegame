class_name StageGround
extends MeshInstance3D
## The ground of the fight (src/view3d/world/r3world.js r3wGroundMat): the stage's painting laid in world space (one
## picture every tile units, so it does not slide when the plane follows the camera) with the veil over it, mixed in
## sRGB as the browser game paints its canvas; then shaded by slow noise, worn by patches and dark blots, lit
## (LookShader) and graded per stage. Over it, in the same pass, what the browser game lays on it: the light of the
## lamps nearby (StageScenery.lamps), the glowing cracks of the ember stage and the glitter of the water, the paved
## place where the fight starts, and the water's moving sheen (r3stage3.js r3s3SheenF).
##
## shade: the same shader drawn with a prop's model pressed flat along the sun onto the ground, where the sun does not
## reach: the prop's shadow. It shows the ground's own colour, so shadows over each other are no darker than one.

const TILE: float = 240.0
const SHADER: String = """shader_type spatial;
render_mode unshaded, world_vertex_coords, cull_disabled, depth_draw_always;
stencil_mode read, write, compare_not_equal, 1;
uniform float shade = 0.0;
uniform sampler2D paint : filter_linear_mipmap, repeat_enable;
uniform vec4 veil;
uniform float tile = 1024.0;
uniform float has_paint = 1.0;
uniform vec3 base_col = vec3(0.02, 0.07, 0.06);
uniform vec3 patch_col = vec3(0.02, 0.07, 0.05);
uniform vec3 patch_k = vec3(0.56, 0.12, 0.0);
uniform vec3 dark = vec3(0.004, 0.017, 0.017);
uniform vec4 grade = vec4(1.0);
uniform sampler2D glow_map : filter_linear_mipmap, repeat_enable, hint_default_black;
uniform vec3 glow_col = vec3(0.0);
uniform sampler2D paved : filter_linear_mipmap, repeat_disable, hint_default_transparent;
uniform vec3 paved_tint = vec3(1.0);
uniform float paved_size = 0.0;
uniform vec4 lamps[8];
uniform int lamp_n = 0;
uniform vec3 lamp_col = vec3(1.0);
uniform vec2 lamp_k = vec2(0.0);
uniform vec4 water = vec4(0.0);
uniform vec3 water_col = vec3(1.0);
%s
varying vec2 wxz;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fb(vec2 p) { return 0.55 * n(p) + 0.3 * n(p * 2.07 + 7.1) + 0.15 * n(p * 4.13 - 3.7); }
// Rings spreading from a drop: one to a square of the grid, in some of them.
float rings(vec2 p, float cell, float pace, float s) {
	vec2 q = p / cell;
	vec2 id = floor(q);
	float t = fract(TIME * pace + h(id + s) * 7.3);
	float d = length(q - id - 0.3 - 0.4 * vec2(h(id + s + 1.7), h(id + s + 3.1)));
	return (1.0 - smoothstep(0.0, 0.008 + 0.016 * t, abs(d - t * 0.27))) * (1.0 - t) * step(0.4, h(id + s + 5.3));
}
void vertex() {
	if (shade > 0.5) {
		VERTEX.xz -= l_sun_dir.xz / l_sun_dir.y * max(VERTEX.y, 0.0);
		VERTEX.y = 0.25;
	}
	wxz = VERTEX.xz;
}
void fragment() {
	// The browser game's pictures stand on their heads in the world (a canvas texture's v runs up).
	vec2 uv = vec2(wxz.x, -wxz.y) / tile;
	vec3 c = mix(texture(paint, uv).rgb, veil.rgb, veil.a);
	vec3 t = has_paint > 0.5 ? l_lin(c) : base_col;
	float m1 = fb(wxz * 0.0014);
	float m2 = fb(wxz * 0.0042 + 13.7);
	float l = dot(t, vec3(0.3, 0.59, 0.11));
	t *= 0.82 + 0.32 * m1;
	t = mix(t, dark, smoothstep(0.62, 0.8, fb(wxz * 0.0021 - 5.3)) * 0.35);
	float p = smoothstep(patch_k.x, patch_k.x + patch_k.y, m2 * 0.72 + m1 * 0.28 + (0.08 - l) * 1.4);
	t = mix(t, patch_col * (0.9 + 0.2 * n(wxz * 0.05)), p * patch_k.z);
	vec3 light = l_sky + l_sun * l_sun_dir.y * (1.0 - shade);
	float pool = 0.0;
	for (int i = 0; i < lamp_n; i++) {
		vec4 a = lamps[i];
		vec2 d = wxz - a.xz;
		float q = dot(d, d);
		float r = 175.0 + 15.0 * a.w;
		float e = max(0.0, 1.0 - q / (r * r));
		pool += a.w * e * e;
		float far = sqrt(q + a.y * a.y);
		float k = max(0.0, 1.0 - far / 330.0);
		light += lamp_col * (lamp_k.x * a.w * k * k * a.y / far);
	}
	vec3 hdr = t * light;
	hdr = mix(vec3(dot(hdr, vec3(0.3, 0.59, 0.11))), hdr, grade.w) * grade.rgb;
	hdr += glow_col * l_lin(texture(glow_map, uv).rgb) * (1.0 - p * 0.9) * (0.7 + 0.3 * sin(TIME * 1.9 + m2 * 24.0));
	hdr += (t * 1.6 + 0.025) * lamp_col * lamp_k.y * min(pool, 1.4);
	vec3 s = l_srgb(l_aces(hdr));
	float bare = 1.0;
	if (paved_size > 0.0) {
		vec2 at = wxz / paved_size + 0.5;
		vec4 b = texture(paved, at);
		vec2 in_it = step(vec2(0.0), at) * step(at, vec2(1.0));
		b.a *= in_it.x * in_it.y;
		if (b.a > 0.0) {
			s = mix(s, l_srgb(l_aces(l_lin(b.rgb) * paved_tint * light)), b.a);
		}
		bare -= b.a;
	}
	if (water.x > 0.0) {
		float wet = rings(wxz, 260.0, 0.2, 0.0) + 0.8 * rings(wxz + vec2(130.0, 70.0), 190.0, 0.27, 11.0);
		float band = smoothstep(0.3, 0.62, n(wxz * 0.004 + vec2(TIME * 0.02, TIME * 0.012)) * 0.6
				+ n(wxz * 0.0013 - vec2(TIME * 0.008, 0.0)) * 0.4);
		float beat = fract(TIME * 1.3);
		float wake = water.w * (1.0 - smoothstep(0.0, 3.5, abs(length(wxz - water.yz) - 20.0 - beat * 46.0))) * (1.0 - beat);
		s = mix(s, water_col, clamp(wet * 0.2 + band * 0.06 + wake * 0.3, 0.0, 0.5) * bare);
	}
	ALBEDO = mix(s, l_fog, smoothstep(l_fog_range.x, l_fog_range.y, -VERTEX.z));
	ALPHA = 1.0;
}
"""

## The ground's own material and the shadows' (one shader); LookShader lights both.
var mat: ShaderMaterial
var shade_mat: ShaderMaterial
var _water: bool = false
var _wake: float = 0.0


func _init() -> void:
	name = "Ground"
	var plane: PlaneMesh = PlaneMesh.new()
	plane.size = Vector2(TILE * 50.0, TILE * 50.0)
	mesh = plane
	var sh: Shader = Shader.new()
	sh.code = SHADER % LookShader.CHUNK
	mat = ShaderMaterial.new()
	mat.shader = sh
	shade_mat = ShaderMaterial.new()
	shade_mat.shader = sh
	shade_mat.set_shader_parameter("shade", 1.0)
	mat.render_priority = -49
	shade_mat.render_priority = -50
	material_override = mat


func _give(key: String, v: Variant) -> void:
	mat.set_shader_parameter(key, v)
	shade_mat.set_shader_parameter(key, v)


## The stage's painting and numbers: look from stage_look.json, more from scenery.json (StageScenery.numbers).
func set_look(look: StageLook, more: Dictionary) -> void:
	_give("paint", look.ground)
	_give("has_paint", 1.0 if look.ground != null else 0.0)
	_give("veil", look.veil)
	_give("tile", look.tile)
	_give("base_col", LookShader.v(look.veil.srgb_to_linear()))
	_give("patch_col", LookShader.v(look.patch.srgb_to_linear()))
	_give("patch_k", look.patch_k)
	_give("dark", LookShader.v(look.dark.srgb_to_linear()))
	_give("grade", look.grade)
	var glow: Dictionary = ViewData.part(more, "glow")
	var gt: Texture2D = _picture(glow)
	_give("glow_map", gt)
	_give("glow_col", LookShader.v(ViewData.col(glow, "col", Color.BLACK).srgb_to_linear()) if gt != null else Vector3.ZERO)
	var paved: Dictionary = ViewData.part(more, "paved")
	var pt: Texture2D = _picture(paved)
	_give("paved", pt)
	_give("paved_size", ViewData.num(paved, "size", 0.0) if pt != null else 0.0)
	_give("paved_tint", ViewData.vec(paved, "tint", Vector3.ONE))
	var lamp: Dictionary = ViewData.part(more, "lamp")
	_give("lamp_col", LookShader.v(ViewData.col(lamp, "col", Color.WHITE).srgb_to_linear()))
	_give("lamp_k", Vector2(ViewData.num(lamp, "light", 0.0), ViewData.num(lamp, "pool", 0.0)))
	_give("lamp_n", 0)
	_water = ViewData.num(more, "water", 0.0) > 0.0
	_wake = 0.0
	_give("water", Vector4.ZERO)
	# The browser game turns this colour into light twice before it is tone mapped (r3stage3.js uCol).
	var wet: Vector3 = LookShader.finish(LookShader.v(Color("#e9f0ea").srgb_to_linear().srgb_to_linear()), look.exposure)
	_give("water_col", wet)


static func _picture(d: Dictionary) -> Texture2D:
	var path: String = str(d.get("file", ""))
	return load(path) as Texture2D if path != "" and ResourceLoader.exists(path) else null


## Follows the camera; the lamps near the hero; the rings the hero's feet leave on the water.
func update(cam_x: float, cam_y: float, h: FightHero, lamps: PackedVector4Array, dt: float) -> void:
	position = Vector3(floorf(cam_x / TILE / 2.0) * TILE * 2.0, 0.0, floorf(cam_y / TILE / 2.0) * TILE * 2.0)
	var n: int = 0
	while n < lamps.size() and lamps[n].w > 0.0:
		n += 1
	_give("lamps", lamps)
	_give("lamp_n", n)
	if _water:
		var going: float = 1.0 if h.moving or h.dash > 0.0 else 0.0
		_wake += (going - _wake) * minf(1.0, maxf(dt, 0.0) * 4.0)
		_give("water", Vector4(1.0, h.x, h.y, _wake))
