class_name FxShader
extends RefCounted
## The few shaders behind the fight's many plain looks. Godot compiles five or six programs for every Shader object
## when it is first drawn (four of them general ones that are never used), and a web page stops while it does, so two
## Shader objects that draw nearly the same thing cost twice. Everything here is therefore drawn by one of a few
## shaders, and what tells the looks apart is a uniform (kind) of their material:
##   SPRITE  see-through, both sides, no depth written: pickups' rings and discs, blobs, glows, sparks, smoke, blots
##   RIBBON  the same state; the art effects' sheets, segments, quads and ribbons, shaped by their vertex code
##   SHELL   light added to the picture by outer sides only: the ward's bubble, the bell, the solar wall, a clone's rim
##   SOLID   opaque, outer sides only: flat colours, and three fixed lights from above
## A shape that needs its inner side drawn (an ink outline, a rim) is a mesh turned inside out (inside_out), and one
## that needs both sides holds both (both_sides), so neither needs a shader of its own.
##
## SPRITE and RIBBON are two Shader objects each, one that adds light to the picture (blend_add) and one that lays
## colour over it (blend_mix). One premultiplied blend for both would save two more, but the picture would change:
## Godot takes ALBEDO through its rough sRGB curves before it writes it, so a colour multiplied by its alpha there
## comes out up to 15 of 255 darker, and the web renderer does not compile PREMUL_ALPHA_FACTOR (Godot 4.8).

enum Sprite { PLAIN, SOFT, SOFT_FULL, GLOW, SPARK, TRAIL, FAN, SPIKE, BLOT, HALO, SMOKE, LAMP, DISC, RIB, OUTER, BEAM }
enum Ribbon { SHEET, SEG, QUAD, POLY }
enum Shell { RIM, WARD, BELL, WALL }
enum Solid { FLAT, LIT, TOON, LAMP }

## The alpha k of a kind times the copy's colour. Halo, lamp, rib and beam are strengths, not alphas: they scale the colour.
##   SOFT       a blob: full in the middle, 0.7 halfway out, none at the edge (ViewShade.soft)
##   SOFT_FULL  the same without the copy's alpha (the elites' glow)
##   GLOW       r3Glow's falloff: full, 0.45 a third of the way out, none at the edge
##   SPARK      a shot's glow; TRAIL a shot's trail along UV.x
##   FAN        ArtDraw's billboards: a fan, a glow or a four-rayed spark by INSTANCE_CUSTOM.z
##   SPIKE      r3vSpike's faces, each lit by its way round
##   BLOT       an ink blot from its picture
##   HALO       GLOW facing the camera, MODEL_MATRIX[0].x across; SMOKE the same laid over at half strength
##   LAMP       the stone lantern's glow facing the camera, size across, in col
##   DISC       a round shadow, MODEL_MATRIX[0] and [2] its half-axes
##   RIB        one piece of a held weapon's ribbon: from MODEL_MATRIX[3] along [0]; [1] and [2] hold the half-width
##              across the path (x, z) and the brightness (y) at its two ends
##   OUTER      the outer side alone, at col's alpha (a clone's afterimage)
##   BEAM       the copy's colour times its alpha, as a strength (the telegraphs' light trails)
const SPRITE_CODE: String = """uniform int kind = 0;
uniform vec4 col = vec4(1.0);
uniform float size = 100.0;
uniform sampler2D blot : filter_linear;
varying vec4 v_d;
void vertex() {
	v_d = vec4(0.0);
	if (kind == K_FAN) {
		v_d = INSTANCE_CUSTOM;
	} else if (kind == K_SPIKE) {
		v_d.xyz = VERTEX;
	} else if (kind == K_HALO || kind == K_SMOKE || kind == K_LAMP) {
		float across = kind == K_LAMP ? size : MODEL_MATRIX[0].x;
		VERTEX = MODEL_MATRIX[3].xyz + (INV_VIEW_MATRIX[0].xyz * UV.x + INV_VIEW_MATRIX[1].xyz * UV.y) * across;
	} else if (kind == K_DISC) {
		VERTEX = MODEL_MATRIX[3].xyz + MODEL_MATRIX[0].xyz * (UV.x * 2.0) + MODEL_MATRIX[2].xyz * (UV.y * 2.0);
	} else if (kind == K_RIB) {
		float u = UV.x + 0.5;
		vec3 l0 = MODEL_MATRIX[1].xyz;
		vec3 l1 = MODEL_MATRIX[2].xyz;
		v_d.x = mix(l0.y, l1.y, u);
		VERTEX = MODEL_MATRIX[3].xyz + MODEL_MATRIX[0].xyz * u + vec3(mix(l0.x, l1.x, u), 0.0, mix(l0.z, l1.z, u)) * (UV.y * 2.0);
	}
}
float soft(float d) {
	return clamp(d < 0.55 ? mix(1.0, 0.7, d / 0.55) : mix(0.7, 0.0, (d - 0.55) / 0.45), 0.0, 1.0);
}
float glow(float d) {
	return clamp(d < 0.35 ? mix(1.0, 0.45, (d - 0.03) / 0.32) : mix(0.45, 0.0, (d - 0.35) / 0.65), 0.0, 1.0);
}
void fragment() {
	vec3 c = COLOR.rgb * col.rgb;
	float a = COLOR.a * col.a;
	float d = length(UV - 0.5) * 2.0;
	if (kind == K_SOFT) {
		a *= soft(d);
	} else if (kind == K_SOFT_FULL) {
		a = soft(d);
	} else if (kind == K_GLOW) {
		a *= glow(d);
	} else if (kind == K_SPARK) {
		a *= clamp(d < 0.25 ? mix(1.0, 0.55, d / 0.25) : mix(0.55, 0.0, (d - 0.25) / 0.75), 0.0, 1.0);
	} else if (kind == K_TRAIL) {
		a *= UV.x < 0.6 ? 0.4 * UV.x / 0.6 : mix(0.4, 1.0, (UV.x - 0.6) / 0.4);
	} else if (kind == K_FAN) {
		if (v_d.z < 0.5) {
			a *= d < 1.0 ? mix(v_d.x, v_d.y, d) : 0.0;
		} else if (v_d.z < 1.5) {
			a *= glow(d) * v_d.x;
		} else {
			vec2 s = (UV - 0.5) * 2.8;
			float h = abs(s.x) < 1.0 && abs(s.y) < 0.15 * (1.0 - abs(s.x)) ? 1.0 - abs(s.x) : 0.0;
			float w = abs(s.y) < 1.4 && abs(s.x) < 0.12 * (1.0 - abs(s.y) / 1.4) ? 1.0 - abs(s.y) / 1.4 : 0.0;
			a *= max(h, w) * v_d.x;
		}
	} else if (kind == K_SPIKE) {
		vec3 n = cross(dFdx(v_d.xyz), dFdy(v_d.xyz));
		if (!FRONT_FACING) n = -n;
		c = min(c * (0.55 + 0.55 * max(0.0, cos(atan(n.z, n.x) + 0.9))), vec3(1.0));
	} else if (kind == K_BLOT) {
		a *= textureLod(blot, UV, 0.0).a;
	} else if (kind == K_HALO) {
		c *= a * glow(length(UV * 2.0));
		a = 1.0;
	} else if (kind == K_SMOKE) {
		c *= a;
		a = glow(length(UV * 2.0)) * 0.5;
	} else if (kind == K_LAMP) {
		float g = 1.0 - smoothstep(0.0, 1.0, length(UV * 2.0));
		c = col.rgb * g * g * col.a;
		a = 1.0;
	} else if (kind == K_DISC) {
		if (dot(UV * 2.0, UV * 2.0) > 1.0) discard;
	} else if (kind == K_RIB) {
		float e = abs(UV.y) * 2.0;
		c *= max(v_d.x, 0.0) * clamp(e < 0.4 ? mix(1.0, 0.7, e / 0.4) : mix(0.7, 0.0, (e - 0.4) / 0.6), 0.0, 1.0);
		a = 1.0;
	} else if (kind == K_OUTER) {
		if (!FRONT_FACING) discard;
		a = col.a;
	} else if (kind == K_BEAM) {
		c *= a;
		a = 1.0;
	}
	a = clamp(a, 0.0, 1.0);
	ALBEDO = c;
	ALPHA = a;
}
"""

## Each copy of a strip is one shape of the art effects (what its numbers mean: ArtDraw).
##   SHEET  a band along a curve around a centre: at u the angle MODEL_MATRIX[0].x + .y u + .z u(1-u), the distance
##          [1].x + .y u, the height [2].x u + .y u(1-u); [1].z wide, [2].z higher at v = 1; [3] the centre.
##          INSTANCE_CUSTOM: its profile (plus 8 when it faces the camera), alpha at its start and end, times at v = 1
##   SEG    a ribbon between the points MODEL_MATRIX[0] and [1], [2].x wide at the first, .y at the second, flat on
##          the ground when [2].z is 1; INSTANCE_CUSTOM.xy the alpha at the ends
##   QUAD   two triangles a b c and b d c (r3vQ): MODEL_MATRIX's columns a, b, c and its origin d; INSTANCE_CUSTOM
##          the alpha at each
##   POLY   a ribbon through up to 96 points (r3vStrip) of the texture pts (one a texel, 1024 a row), from
##          MODEL_MATRIX[0].x on, [0].y of them, [0].z wide; INSTANCE_CUSTOM: alpha at its start and its end, its
##          profile (plus 8 when it lies flat: the other way round from a sheet, as r3vStrip's flat)
const RIBBON_CODE: String = """uniform int kind = 0;
uniform sampler2D pts : filter_nearest;
varying float v_a;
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
vec3 pt(int i) {
	return texelFetch(pts, ivec2(i % 1024, i / 1024), 0).xyz;
}
void vertex() {
	mat4 m = MODEL_MATRIX;
	vec4 cu = INSTANCE_CUSTOM;
	if (kind == K_QUAD) {
		VERTEX = mix(mix(m[0].xyz, m[1].xyz, UV.y), mix(m[2].xyz, m[3].xyz, UV.y), UV.x);
		v_a = mix(mix(cu.x, cu.y, UV.y), mix(cu.z, cu.w, UV.y), UV.x);
	} else {
		float u = UV.x;
		vec3 p;
		vec3 t;
		float wide;
		vec3 up = vec3(0.0);
		bool flat_on;
		if (kind == K_SHEET) {
			p = s_at(u, m);
			t = s_at(min(u + 0.01, 1.0), m) - s_at(max(u - 0.01, 0.0), m);
			flat_on = cu.x < 7.5;
			wide = m[1].z * s_prof(flat_on ? cu.x : cu.x - 8.0, u);
			up.y = m[2].z * UV.y;
			v_a = mix(cu.y, cu.z, u) * mix(1.0, cu.w, UV.y);
		} else if (kind == K_SEG) {
			p = mix(m[0].xyz, m[1].xyz, u);
			t = m[1].xyz - m[0].xyz;
			flat_on = m[2].z > 0.5;
			wide = mix(m[2].x, m[2].y, u);
			v_a = mix(cu.x, cu.y, u);
		} else {
			int s = int(m[0].x + 0.5);
			int n = max(int(m[0].y + 0.5), 2);
			int i = min(int(u * 95.0 + 0.5), n - 1);
			p = pt(s + i);
			t = pt(s + min(i + 1, n - 1)) - pt(s + max(i - 1, 0));
			u = float(i) / float(n - 1);
			flat_on = cu.z >= 7.5;
			wide = m[0].z * s_prof(flat_on ? cu.z - 8.0 : cu.z, u);
			v_a = mix(cu.x, cu.y, u);
		}
		vec3 side = flat_on ? vec3(t.z, 0.0, -t.x) : cross(t, INV_VIEW_MATRIX[3].xyz - p);
		float l = length(side);
		side = l > 0.00001 ? side / l : vec3(1.0, 0.0, 0.0);
		VERTEX = p + side * ((UV.y - 0.5) * wide) + up;
	}
}
void fragment() {
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(v_a * COLOR.a, 0.0, 1.0);
}
"""

##   RIM    the copy's colour
##   WARD   the ward's bubble (HeroFigure)
##   BELL   r3zBellVert / r3zBellFrag, without the rune band's characters (the game's font lacks five of the seven)
##   WALL   r3zWallVert / r3zWallFrag: the low curtain of light on the solar aura's rim
const SHELL_CODE: String = """uniform int kind = 0;
uniform float alpha = 1.0;
uniform float time = 0.0;
uniform float flash = 0.0;
varying vec3 v_p;
float line(float x, float w) { return 1.0 - smoothstep(w * 0.45, w, abs(x)); }
void vertex() {
	v_p = VERTEX;
}
void fragment() {
	vec3 c = COLOR.rgb;
	float a = 1.0;
	if (kind == K_WARD) {
		float f = 1.0 - abs(dot(normalize(NORMAL), normalize(VIEW)));
		float r = pow(f, 2.6);
		float band = 0.5 + 0.5 * sin(v_p.y * 0.28 - time * 3.0);
		c = vec3(0.62, 0.9, 1.0) * (r * 0.95 + 0.05 + band * 0.05 * r) * (r * 0.75 + 0.06) * alpha;
	} else if (kind == K_BELL) {
		float h = v_p.y / 86.0;
		float fres = pow(max(1.0 - abs(dot(NORMAL, VIEW)), 0.0), 2.0);
		a = 0.02 + fres * 0.34;
		float u = fract(atan(v_p.z, v_p.x) / TAU + time * 0.025);
		float lo = 0.3;
		float hi = 0.54;
		a += step(lo - 0.02, h) * step(h, hi + 0.02) * 0.04;
		a += line(h - (lo - 0.02), 0.016) * 0.55 + line(h - (hi + 0.02), 0.016) * 0.55 + line(h - 0.09, 0.02) * 0.45
				+ line(h - 0.84, 0.02) * 0.4;
		float su = fract(u * 32.0);
		float sv = (h - 0.6) / 0.2;
		if (sv > 0.0 && sv < 1.0) {
			vec2 st = vec2(su - 0.5, fract(sv * 3.0) - 0.5);
			a += (1.0 - smoothstep(0.16, 0.3, length(st))) * 0.35 * step(mod(floor(u * 8.0), 2.0), 0.5);
		}
		a += (1.0 - smoothstep(0.0, 0.05, h)) * 0.32;
		float sw = fract(time * 0.42);
		a += line(h - sw, 0.06) * 0.14 * (1.0 - sw);
		a = a * alpha + flash * (0.2 + fres * 0.7);
		c = mix(vec3(1.0, 0.8118, 0.2902), vec3(1.0, 0.9843, 0.8784), clamp(fres * 0.7, 0.0, 1.0));
		if (a < 0.003) discard;
	} else if (kind == K_WALL) {
		float v = v_p.y + 0.5;
		float ang = atan(v_p.z, v_p.x);
		float fall = pow(clamp(1.0 - v, 0.0, 1.0), 1.6);
		float m = fract((ang - time * 0.8) / TAU * 12.0);
		float post = 1.0 - smoothstep(0.0, 0.035, min(m, 1.0 - m));
		float st = 0.5 + 0.5 * sin(ang * 40.0 + time * 2.0) * sin(v * 9.0 - time * 3.0 + ang * 7.0);
		a = (fall * (0.07 + 0.06 * st) + post * pow(clamp(1.0 - v, 0.0, 1.0), 0.9) * 0.4) * alpha;
		c = mix(vec3(1.0, 0.8118, 0.2902), vec3(1.0, 0.9451, 0.6588), post);
		if (a < 0.003) discard;
	}
	a = clamp(a, 0.0, 1.0);
	ALBEDO = c;
	ALPHA = a;
}
"""

##   FLAT  the copy's colour
##   LIT   lit by a fixed light from above (r3fx.js' toon-lit shells and spikes)
##   TOON  the same light in steps (the held hammers and their chains)
##   LAMP  the stone lantern: LIT where its colour's alpha is 1, unlit where it is 0 (the lamp)
const SOLID_CODE: String = """uniform int kind = 0;
varying vec3 v_col;
void vertex() {
	v_col = COLOR.rgb;
	if (kind != K_FLAT) {
		vec3 n = kind == K_LAMP ? normalize(NORMAL) : normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
		float d = max(0.0, dot(n, normalize(vec3(0.35, 0.85, 0.4))));
		if (kind == K_LIT) {
			v_col *= 0.55 + 0.45 * d;
		} else if (kind == K_TOON) {
			v_col *= 0.5 + 0.5 * smoothstep(0.1, 0.6, d);
		} else {
			v_col *= mix(1.0, 0.55 + 0.45 * d, COLOR.a);
		}
	}
}
void fragment() {
	ALBEDO = v_col;
}
"""

const _FLAT_STATE: String = "unshaded, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, "
const _SHELL_STATE: String = "unshaded, fog_disabled, cull_back, depth_draw_never, blend_add"
const _SOLID_STATE: String = "unshaded, fog_disabled, cull_back, depth_draw_opaque"

static var _shaders: Dictionary = {}


## A SPRITE material: add for light added to the picture, else colour laid over it; order: its render priority.
static func sprite(kind: Sprite, add: bool, order: int = 0) -> ShaderMaterial:
	return _material(_FLAT_STATE + _blend(add), SPRITE_CODE, Sprite, kind, order)


static func ribbon(kind: Ribbon, add: bool, order: int) -> ShaderMaterial:
	return _material(_FLAT_STATE + _blend(add), RIBBON_CODE, Ribbon, kind, order)


static func shell(kind: Shell, order: int = 0) -> ShaderMaterial:
	return _material(_SHELL_STATE, SHELL_CODE, Shell, kind, order)


static func solid(kind: Solid = Solid.FLAT) -> ShaderMaterial:
	return _material(_SOLID_STATE, SOLID_CODE, Solid, kind, 0)


static func _blend(add: bool) -> String:
	return "blend_add" if add else "blend_mix"


## The Shader object is made once for a state and a code; kinds: the code's own, by name (K_GLOW).
static func _material(state: String, code: String, kinds: Dictionary, kind: int, order: int) -> ShaderMaterial:
	var key: String = state + str(code.hash())
	var sh: Shader = _shaders.get(key, null)
	if sh == null:
		var defs: String = ""
		for k: String in kinds:
			defs += "const int K_%s = %d;\n" % [k, kinds[k]]
		sh = Shader.new()
		sh.code = "shader_type spatial;\nrender_mode %s;\n%s%s" % [state, defs, code]
		_shaders[key] = sh
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = sh
	m.render_priority = order
	m.set_shader_parameter("kind", kind)
	return m


## The mesh with every triangle turned round, so that a shader which draws outer sides draws its inner ones.
static func inside_out(mesh: Mesh) -> ArrayMesh:
	return _turned(mesh, false)


## The mesh with a turned copy of every triangle beside it: both its sides show.
static func both_sides(mesh: Mesh) -> ArrayMesh:
	return _turned(mesh, true)


static func _turned(mesh: Mesh, keep: bool) -> ArrayMesh:
	var arr: Array = mesh.surface_get_arrays(0)
	var idx: PackedInt32Array = PackedInt32Array()
	if arr[Mesh.ARRAY_INDEX] != null:
		idx = arr[Mesh.ARRAY_INDEX]
	if idx.is_empty():
		idx = PackedInt32Array(range((arr[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()))
	var out: PackedInt32Array = idx.duplicate() if keep else PackedInt32Array()
	for i: int in range(0, idx.size() - 2, 3):
		out.append_array(PackedInt32Array([idx[i], idx[i + 2], idx[i + 1]]))
	arr[Mesh.ARRAY_INDEX] = out
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m
