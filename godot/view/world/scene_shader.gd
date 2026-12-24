class_name SceneShader
extends RefCounted
## The one shader of what lies on or hangs over the stage's ground and is seen through: the medallion where the fight
## starts (EmblemView), the backdrop at the far edge of the ground with its low sun, ridges and sheets of mist, and what
## drifts in the air (StageAir). One Shader object for the three: each costs a web page a stop of its own (FxShader).
##   EMBLEM  the browser game's r3wEmblem: a stone disc, gold rings, eight trigrams, in its canvas's units (360 across),
##           lit as a Lambert surface whose gold glows at 0.35
##   BACK    r3sky.js: UV2.x is the layer. 0 the sun or moon, a disc held in one place of the picture; 1 to 4 the ridges,
##           rings round the camera (ridge: across, tall, deep, turn); from 5 the sheets of mist lying over the ground
##   MOTE    r3sky.js r3kPartV / r3kPartF: leaves, petals, glows and discs that drift through a box round the camera and
##           come in again at its other side. MODEL_MATRIX holds a copy's start (0 to 1), its speed, its box and (sway,
##           shape, plus 8 when it blinks, alpha); INSTANCE_CUSTOM its phase, size, spin and pace
## A pixel is written with its colour already times its alpha, so that the glows can add their light instead of covering.

enum Kind { EMBLEM, BACK, MOTE }

const SHEETS: int = 7

const CODE: String = """shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, blend_premul_alpha;
uniform int kind = 0;
uniform vec4 disc_col;
uniform vec3 gold : source_color;
uniform vec2 centre;
uniform vec4 sun_at;
uniform vec4 sun_col;
uniform vec4 ridge[4];
uniform vec4 sheet[7];
uniform vec4 sheet_way[7];
uniform vec3 mist;
%s
varying vec3 v_c;
varying float v_a;
varying vec3 v_s;
varying float v_d;
float ring(float r, float radius, float lw) {
	return step(abs(r - radius), lw * 0.5);
}
float rect(vec2 q, vec2 a, vec2 b) {
	return step(a.x, q.x) * step(q.x, b.x) * step(a.y, q.y) * step(q.y, b.y);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void vertex() {
	v_c = COLOR.rgb;
	v_a = COLOR.a;
	v_s = vec3(0.0);
	v_d = 0.0;
	if (kind == 0) {
		POSITION = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0));
	} else {
		vec3 p;
		if (kind == 1) {
			int layer = int(UV2.x + 0.5);
			v_s = vec3(UV * 2.0 - 1.0, float(layer));
			if (layer == 0) {
				p = sun_at.xyz + (INV_VIEW_MATRIX[0].xyz * v_s.x + INV_VIEW_MATRIX[1].xyz * v_s.y) * sun_at.w;
			} else if (layer < 5) {
				vec4 r = ridge[layer - 1];
				float c = cos(r.w);
				float s = sin(r.w);
				p = vec3((c * VERTEX.x + s * VERTEX.z) * r.x, VERTEX.y * r.y, (c * VERTEX.z - s * VERTEX.x) * r.z);
				p.xz += centre;
			} else {
				vec4 q = sheet[layer - 5];
				vec4 w = sheet_way[layer - 5];
				vec2 d = mod(w.xy + w.zw * TIME - centre + 900.0, 1800.0) - 900.0;
				float turn = q.z + (fract(q.z * 7.0) - 0.5) * 0.02 * TIME;
				vec2 e = v_s.xy * q.x * 0.5;
				p = vec3(centre.x + d.x + cos(turn) * e.x - sin(turn) * e.y, q.y, centre.y + d.y + sin(turn) * e.x + cos(turn) * e.y);
				v_a = q.w * clamp((1.0 - max(abs(d.x), abs(d.y)) / 900.0) * 3.0, 0.0, 1.0) * clamp((length(d) - 420.0) / 380.0, 0.0, 1.0);
			}
		} else {
			vec3 box = MODEL_MATRIX[2].xyz;
			vec3 more = MODEL_MATRIX[3].xyz;
			vec4 q = INSTANCE_CUSTOM;
			float t = TIME * (0.65 + q.w * 0.7);
			p = MODEL_MATRIX[0].xyz * box + MODEL_MATRIX[1].xyz * t;
			p.x += sin(t * 0.7 + q.x * 6.283) * more.x;
			p.z += cos(t * 0.6 + q.x * 5.1) * more.x;
			p.xz = mod(p.xz - centre + box.xz * 0.5, box.xz) - box.xz * 0.5;
			float up = mod(p.y, box.y) / box.y;
			v_a = (1.0 - smoothstep(0.34, 0.5, max(abs(p.x) / box.x, abs(p.z) / box.z))) * smoothstep(0.0, 0.08, up)
					* (1.0 - smoothstep(0.82, 1.0, up)) * more.z;
			float shape = more.y;
			if (shape > 7.5) {
				shape -= 8.0;
				v_a *= 0.1 + 0.9 * pow(0.5 + 0.5 * sin(t * 2.6 * q.z + q.x * 40.0), 2.0);
			}
			p.xz += centre;
			p.y = up * box.y;
			float far = -(VIEW_MATRIX * vec4(p, 1.0)).z;
			vec2 e = UV - 0.5;
			p += (INV_VIEW_MATRIX[0].xyz * e.x + INV_VIEW_MATRIX[1].xyz * e.y) * min(q.y, far * 0.0435);
			v_d = shape;
			v_s = vec3(q.x * 6.283 + t * q.z * 1.6, 0.25 + 0.75 * abs(cos(t * q.z * 1.3 + q.x * 9.0)), 0.0);
		}
		vec4 view = VIEW_MATRIX * vec4(p, 1.0);
		if (kind == 1) {
			v_d = -view.z;
		}
		POSITION = PROJECTION_MATRIX * view;
	}
}
void fragment() {
	if (kind == 0) {
		// Canvas units, y down the picture (toward the camera), as the browser game's canvas.
		vec2 p = (UV - 0.5) * 360.0;
		float r = length(p);
		float g = 0.0;
		g = max(g, ring(r, 116.0, 2.4));
		g = max(g, ring(r, 123.0, 1.4));
		g = max(g, ring(r, 146.0, 1.4));
		g = max(g, ring(r, 152.0, 3.2));
		for (int i = 0; i < 8; i++) {
			float a = float(i + 1) * 0.78539816;
			vec2 q = vec2(cos(a) * p.x + sin(a) * p.y, -sin(a) * p.x + cos(a) * p.y);
			for (int j = 0; j < 3; j++) {
				float y = 85.0 + float(j) * 8.0;
				g = max(g, rect(q, vec2(-24.0, y), vec2(-4.0, y + 4.4)));
				g = max(g, rect(q, vec2(4.0, y), vec2(24.0, y + 4.4)));
				if (((i >> j) & 1) == 1) {
					g = max(g, rect(q, vec2(-4.0, y), vec2(4.0, y + 4.4)));
				}
			}
		}
		float da = disc_col.a * step(r, 158.0);
		// The gold drawn at 0.75 over the disc (source over).
		float ga = 0.75 * g;
		float a = ga + da * (1.0 - ga);
		if (a <= 0.001) {
			discard;
		}
		vec3 c = (gold * ga + disc_col.rgb * da * (1.0 - ga)) / a;
		vec3 lin = l_lin(c);
		vec3 hdr = lin * l_light(vec3(0.0, 1.0, 0.0)) + l_lin(gold) * 0.35 * lin;
		ALBEDO = l_finish(hdr, -VERTEX.z) * a;
		ALPHA = a;
	} else if (kind == 1) {
		float d = length(v_s.xy);
		vec3 c;
		float a;
		if (v_s.z < 0.5) {
			c = sun_col.rgb;
			a = sun_col.a * (d < 0.23 ? mix(1.0, 0.55, clamp((d - 0.2) / 0.03, 0.0, 1.0))
					: (d < 0.4 ? mix(0.55, 0.2, (d - 0.23) / 0.17) : mix(0.2, 0.0, clamp((d - 0.4) / 0.6, 0.0, 1.0))));
		} else if (v_s.z < 4.5) {
			c = l_finish(l_lin(v_c), v_d);
			a = v_a;
		} else {
			c = l_finish(mist, v_d);
			a = v_a * (d < 0.6 ? 1.0 - d / 3.0 : clamp(0.8 - (d - 0.6) * 2.0, 0.0, 1.0)) * (0.45 + 0.55 * noise(v_s.xy * 2.6 + v_s.z * 9.0));
		}
		ALBEDO = c * a;
		ALPHA = a;
	} else {
		vec2 q = (UV - 0.5) * 2.0;
		q = vec2(cos(v_s.x) * q.x - sin(v_s.x) * q.y, sin(v_s.x) * q.x + cos(v_s.x) * q.y);
		vec3 c = l_lin(v_c);
		float a;
		float cover = 1.0;
		if (v_d < 0.5) {
			q.x /= max(v_s.y, 0.3);
			float w = 0.34 * (1.0 - q.y * q.y) + 0.001;
			a = (1.0 - smoothstep(0.75, 1.0, abs(q.x) / w)) * step(abs(q.y), 0.98);
			c *= 0.78 + 0.3 * step(abs(q.x), 0.07);
		} else if (v_d < 1.5) {
			q.x /= max(v_s.y, 0.3);
			a = 1.0 - smoothstep(0.7, 1.0, q.x * q.x / 0.38 + q.y * q.y / 0.9);
		} else if (v_d < 2.5) {
			a = clamp(1.0 - length(q), 0.0, 1.0);
			a *= a;
			cover = 0.0;
			c = mix(c, vec3(1.0, 0.95, 0.8), smoothstep(0.55, 0.95, a) * 0.7);
		} else {
			a = 1.0 - smoothstep(0.35, 1.0, length(q));
		}
		a *= v_a;
		if (a < 0.01) {
			discard;
		}
		ALBEDO = l_srgb(l_aces(c)) * a;
		ALPHA = a * cover;
	}
}
"""

static var _shader: Shader = null


static func material(kind: Kind, order: int = 0) -> ShaderMaterial:
	if _shader == null:
		_shader = Shader.new()
		_shader.code = CODE % LookShader.CHUNK
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _shader
	m.render_priority = order
	m.set_shader_parameter("kind", kind)
	return m
