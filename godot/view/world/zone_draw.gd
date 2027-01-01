class_name ZoneDraw
extends Node3D
## The weapons' lingering ground and the hero's auras, as the browser game's r3zones.js draws them: the burning
## pools (wine, dragonfire, samadhi fire), vermilion embers, the scorch of a sun pillar, ribbon petals, the sun sigil
## and the brush's ink strokes, each a disc on the ground whose shader paints the look; the flames, sparks, petals,
## seals and ink drops over them (a fixed number of sprites per zone, made by their shader); the solar pillar aura
## (a ring on the ground and a curtain of light), the Golden Bell Body (a bell of light over the hero) and Dancer's
## Rhythm (petals circling the feet).
##
## Every zone gets a slot when it first shows, and keeps it to the end; a zone that vanishes early fades out of its
## slot instead of popping (r3zFrame). The view keeps what it needs about a zone (where its strokes point, whether it
## has struck yet) in its slot: it reads the fight and never writes to it, and takes no random number from it.
## Which fight look each look id draws, and the cap, are data/view/effects.json "zones"; a look not named there is
## left to the plain disc of WorldView.

const TAU_F: float = 6.2831853
## Particles per zone slot, and for the pillar aura, the bell and the rhythm (r3zPer, r3zAuraPer).
const PER: int = 16
const AURA_PER: Array[int] = [48, 10, 10]
const BELL_R: float = 44.0
const BELL_H: float = 86.0

const _NOISE: String = """
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.03 + 3.1) * 0.3 + vn(p * 4.11 + 7.7) * 0.15; }
float line(float x, float w) { return 1.0 - smoothstep(w * 0.45, w, abs(x)); }
"""

## r3zDiscVert / r3zDiscFrag, split into three focused shaders (fire/pools, sigils/auras, ink) so WebGL2/ANGLE compiles
## them without a multi-second stall, and without discard on depth_draw_never so depth passes stay stubbed.
const _DISC_HEAD: String = """shader_type spatial;
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, blend_premul_alpha;
uniform float time;
uniform sampler2D glyphs : filter_linear_mipmap;
varying vec2 v_p;
varying float v_look;
varying float v_a;
varying float v_r;
varying float v_spin;
varying float v_ph;
varying float v_seed;
%s
float glyph(vec2 q, float cell) {
	if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
	return texture(glyphs, vec2((cell + q.x) / 3.0, 1.0 - q.y)).a;
}
float spoke(float ang, float rot, float n, float dw) {
	float m = fract((ang - rot) / TAU * n);
	return min(m, 1.0 - m) * TAU / n * dw;
}
void over(inout vec4 acc, vec3 c, float a) {
	a = clamp(a, 0.0, 1.0);
	acc.rgb = c * a + acc.rgb * (1.0 - a);
	acc.a = a + acc.a * (1.0 - a);
}
void vertex() {
	mat4 m = MODEL_MATRIX;
	float look = m[0].z;
	v_look = look;
	v_a = m[0].y;
	v_r = m[0].x;
	v_spin = m[1].x;
	v_ph = m[1].y;
	v_seed = dot(m[3].xz, vec2(0.024, 0.041));
	float ext = look > 6.5 && look < 7.5 ? 1.06 : 1.3;
	v_p = UV * ext;
	VERTEX = vec3(m[3].x + v_p.x * v_r, m[3].y, m[3].z + v_p.y * v_r);
	if (v_a <= 0.002 || v_r <= 0.0 || (look > 8.5 && look < 9.5) || look > 12.5) {
		VERTEX = vec3(0.0, -100000.0, 0.0);
	}
}
void fragment() {
	int look = int(v_look + 0.5);
	vec2 vP = v_p;
	float vR = v_r;
	float vPh = v_ph;
	float vSpin = v_spin;
	float vSeed = v_seed;
	float uTime = time;
	float d = length(vP);
	float dw = d * vR;
	float ang = atan(vP.y, vP.x);
	float px = 1.0 / vR;
	vec4 acc = vec4(0.0);
	vec3 ad = vec3(0.0);
"""

const _DISC_TAIL: String = """
	acc *= v_a;
	ad *= v_a;
	if (acc.a < 0.003 && ad.r + ad.g + ad.b < 0.004) {
		acc = vec4(0.0);
		ad = vec3(0.0);
	}
	ALBEDO = acc.rgb + ad;
	ALPHA = acc.a;
}
"""

## Looks 0..4: burning pools (wine, dragonfire, samadhi), vermilion embers and sun-pillar scorch.
const _DISC_FIRE: String = """
	if (look <= 2) {
		if (!(d > 1.15 && look == 1)) {
			vec3 mid; vec3 core; vec3 edge; vec3 deep; float spd; float op;
			if (look == 0) { mid = vec3(1.0, 0.5608, 0.2275); core = vec3(1.0, 0.8471, 0.4784); edge = vec3(0.9098, 0.3922, 0.1176); deep = vec3(0.4314, 0.1490, 0.0627); spd = 0.8; op = 0.5; }
			else if (look == 1) { mid = vec3(1.0, 0.6980, 0.1216); core = vec3(1.0, 0.9451, 0.6588); edge = vec3(1.0, 0.4784, 0.1216); deep = vec3(0.4784, 0.1882, 0.0471); spd = 1.15; op = 0.5; }
			else { mid = vec3(0.2235, 0.7216, 1.0); core = vec3(0.9098, 0.9843, 1.0); edge = vec3(0.1647, 0.3725, 0.8157); deep = vec3(0.0549, 0.1216, 0.3333); spd = 0.6; op = 0.46; }
			float t = uTime * spd;
			vec2 q = vP * 2.3 + vPh * 17.0;
			float n = fbm(q + vec2(t * 0.5, -t * 0.8));
			float n2 = fbm(q * 1.8 + vec2(-t * 0.7, t * 0.45) + n * 1.6);
			float ed = d + (n - 0.5) * 0.3;
			float sheet = 1.0 - smoothstep(0.5, 0.72, ed);
			float body = 1.0 - smoothstep(0.66, 1.0, ed);
			float hot = smoothstep(0.5, 0.8, n2) * (1.0 - smoothstep(0.2, 0.7, d));
			float vein = line(n2 - 0.6, 0.08) * (1.0 - smoothstep(0.3, 0.7, d));
			vec3 base = mix(deep, edge, 1.0 - smoothstep(0.72, 0.98, ed));
			base = mix(base, mid, 1.0 - smoothstep(0.15, 0.78, ed));
			over(acc, base, (sheet * op + body * (1.0 - sheet) * 0.13) * (1.0 - 0.2 * d));
			ad += core * (hot * 0.36 + vein * 0.2) * sheet;
			float rim = line(ed - 0.86, 0.07) * (0.55 + 0.45 * vn(vec2(ang * 5.0, t * 3.0)));
			over(acc, mix(edge, mid, 0.35), rim * 0.4);
			ad += mix(mid, core, 0.35) * rim * 0.16;
			float rp = fract(t * 0.55 + vPh);
			ad += core * line(d - rp * 0.9, 4.0 * px) * (1.0 - rp) * 0.08 * body;
			if (look == 1) {
				float turn = uTime * 1.36 + vPh * TAU;
				float phase = fract((turn - ang) * 2.0 / TAU);
				float bend = 0.74 + 0.095 * sin(phase * 9.0 - t * 3.0);
				float spine = d - bend + (n2 - 0.5) * 0.06;
				float taper = (1.0 - phase) * smoothstep(0.0, 0.1, phase);
				float w = 0.175 * taper + 0.008;
				float wave = sin(phase * 55.0 - spine * 23.0 + t * 2.0);
				float body_mask = line(spine, w * (1.0 + 0.15 * wave)) * smoothstep(0.01, 0.12, phase);
				over(acc, mix(vec3(0.4039, 0.0784, 0.0549), vec3(1.0, 0.3843, 0.0667), smoothstep(-w, w, spine)), body_mask * 0.91);
				float scales = line(spine + w * (0.16 + 0.2 * wave), 2.3 * px) * body_mask;
				float fire = line(spine - w * 0.52, 3.0 * px) * taper;
				float tail = line(spine + w * 1.42, 2.1 * px) * taper;
				ad += core * (scales * 0.88 + tail) + mid * (fire + body_mask * 0.34);
				vec2 outward = vec2(cos(turn), sin(turn));
				vec2 head = vec2(dot(vP, vec2(-outward.y, outward.x)), dot(vP, outward));
				if (head.y < 0.0) head = -head;
				head.y -= 0.74 + 0.095 * sin(-t * 3.0);
				vec2 uv = head / 0.55 + 0.5;
				float face = glyph(uv, 2.0);
				float heat = exp(-dot(head, head) * 24.0);
				over(acc, vec3(0.4863, 0.0980, 0.0392), heat * 0.72);
				over(acc, core, face);
				ad += mid * (heat * 0.27 + face * 0.26);
				ad += mid * line(d - 0.24 - n * 0.08, 0.032) * 0.53 + core * exp(-d * d * 94.0) * 0.94;
			}
		}
	} else if (look == 3) {
		float dd = d / 1.2;
		float gl = exp(-dd * dd * 3.5) * (1.0 - smoothstep(0.85, 1.0, dd));
		over(acc, vec3(1.0, 0.5412, 0.2392), gl * 0.4);
		ad += vec3(1.0, 0.5412, 0.2392) * gl * 0.15;
		vec2 g = vP * 4.0 + vPh * 31.0;
		vec2 cell = floor(g);
		vec2 f = fract(g) - 0.5 - (vec2(h21(cell + 7.1), h21(cell + 3.3)) - 0.5) * 0.55;
		float on = step(0.74, h21(cell + floor(uTime * 8.0 + h21(cell) * 3.0)));
		float sp = on * (1.0 - smoothstep(0.05, 0.17, length(f))) * (1.0 - smoothstep(0.45, 0.95, d));
		ad += vec3(1.0, 0.8784, 0.5412) * sp * 0.8;
	} else {
		float ch = 1.0 - smoothstep(0.5, 0.95, d + (vn(vP * 5.0 + vPh * 9.0) - 0.5) * 0.25);
		over(acc, vec3(0.1647, 0.1020, 0.0627), ch * 0.42);
		float gl = exp(-d * d * 2.2) * (1.0 - smoothstep(0.95, 1.25, d));
		over(acc, vec3(1.0, 0.8118, 0.2902), gl * 0.2);
		ad += vec3(1.0, 0.8118, 0.2902) * gl * 0.12;
		float r1 = line(d - 0.9, 3.0 * px);
		over(acc, vec3(1.0, 0.9451, 0.6588), r1 * 0.5);
		ad += vec3(1.0, 0.8118, 0.2902) * r1 * 0.2;
		float s = ang / TAU * 9.0 + (vn(vP * 3.0 + vPh * 13.0) - 0.5) * 0.6;
		float cw = abs(fract(s + 0.5) - 0.5) * TAU / 9.0 * dw;
		float crack = (1.0 - smoothstep(0.6, 2.2, cw)) * smoothstep(0.12, 0.25, d) * (1.0 - smoothstep(0.6, 0.88, d));
		over(acc, vec3(1.0, 0.8275, 0.4196), crack * 0.45);
		ad += vec3(1.0, 0.9451, 0.6588) * crack * 0.35;
		float rp = fract(uTime * 0.9 + vPh);
		ad += vec3(1.0, 0.8118, 0.2902) * line(d - rp * 0.9, 3.0 * px) * (1.0 - rp) * 0.25;
	}
"""

## Looks 5..8: ribbon petals, sun sigil, solar pillar aura and Golden Bell ring.
const _DISC_SIGIL: String = """
	if (look == 5) {
		float arms = 0.5 + 0.5 * sin(ang * 3.0 - d * 7.0 + uTime * 1.5 + vSpin);
		float sw = arms * (1.0 - smoothstep(0.35, 1.0, d)) * smoothstep(0.05, 0.3, d) * 0.14 + line(d - 0.55, 2.0 * px) * 0.14;
		float sh = 0.0;
		for (int k = 0; k < 4; k++) {
			float pa = vSpin + uTime * 1.5 + float(k) * TAU * 0.25;
			vec2 o = (vP - vec2(cos(pa), sin(pa)) * 0.55) * vR - vec2(2.0, 3.0);
			sh = max(sh, exp(-dot(o, o) / 26.0));
		}
		float phase = fract((uTime * 1.5 + vSpin - ang) * 4.0 / TAU);
		float thread = d - 0.55 + 0.1 * sin(phase * 5.0) * phase;
		float silk = line(thread, 0.15) + line(thread + 0.16 * phase, 0.035);
		ad += mix(vec3(1.0, 0.4353, 0.5569), vec3(1.0, 0.8275, 0.4196), 0.5 + 0.5 * cos(2.0 * (ang - vSpin - uTime * 1.5))) * silk * (1.0 - phase) * 0.6;
		over(acc, vec3(0.1020, 0.0784, 0.0941), sh * 0.32);
		over(acc, vec3(1.0, 0.5608, 0.6588), sw);
		ad += vec3(1.0, 0.5608, 0.6588) * sw * 0.4;
	} else if (look == 6) {
		if (d <= 1.15) {
			vec3 gold = vec3(1.0, 0.7647, 0.2824);
			vec3 ivory = vec3(1.0, 0.9608, 0.6745);
			vec3 ember = vec3(0.9843, 0.3176, 0.0549);
			float ray = spoke(ang, uTime * 0.64, 8.0, dw);
			float pt = 0.72 + 0.047 * cos(4.0 * (ang - uTime * 0.64));
			float diamond = abs(d - pt) * 0.48 + ray * px;
			float points = 1.0 - smoothstep(0.081, 0.115, diamond);
			float ribs = line(diamond - 0.14, 1.6 * px) * smoothstep(0.5, 0.65, d);
			float ticks = line(spoke(ang, -uTime * 0.4, 32.0, dw), 1.4) * smoothstep(0.35, 0.40, d) * (1.0 - smoothstep(0.42, 0.48, d));
			float ring = line(d - 0.505, 2.0 * px) + line(d - 0.34, 2.2 * px);
			float corona = line(d - 0.92, 2.2 * px) + 0.52 * line(d - 0.98, 1.35 * px);
			float g = glyph(vec2(vP.x, -vP.y) / 0.59 + 0.5, 0.0);
			float pulse = fract(uTime * 0.95 + vPh);
			over(acc, vec3(0.3176, 0.0863, 0.0627), 0.69 * (1.0 - smoothstep(0.16, 0.56, d)) + 0.52 * points);
			over(acc, ember, 0.35 * exp(-d * d * 5.0) + 0.4 * line(d - 0.9, 0.11));
			over(acc, gold, 0.60 * (points + ring + corona) + ticks * 0.56);
			over(acc, ivory, g);
			ad += gold * (g * 0.4 + ring * 0.32 + corona * 0.32 + ribs * 0.76) + ivory * line(ray, 1.9) * points;
			ad += ember * (0.27 * exp(-abs(d - 0.49) * 13.0) + 0.54 * line(d - pulse * 0.98, 3.0 * px) * (1.0 - pulse));
		}
	} else if (look == 7) {
		float pul = 0.15 + 0.04 * sin(uTime * 4.0);
		over(acc, vec3(1.0, 0.8118, 0.2902), max(0.0, 1.0 - d) * pul * smoothstep(0.06, 0.3, d));
		float r1 = line(d - 1.0, 2.8 * px);
		float tk = line(spoke(ang, uTime * 0.8, 12.0, dw), 2.4) * step(0.895, d) * step(d, 1.0);
		float seg = TAU / 8.0;
		float an = ang + uTime * 0.2;
		float am = mod(an + seg * 0.5, seg) - seg * 0.5;
		float oct = d * cos(am);
		float o1 = line((oct - 0.62) * vR, 2.2) + line((oct - 0.585) * vR, 1.6) * 0.6;
		over(acc, vec3(1.0, 0.8275, 0.4196), r1 * 0.6);
		over(acc, vec3(1.0, 0.9137, 0.6275), tk * 0.75);
		over(acc, vec3(1.0, 0.9137, 0.6275), o1 * 0.2);
		float ray = line(spoke(ang, -uTime * 0.12, 24.0, dw), 5.0) * smoothstep(0.12, 0.3, d) * (1.0 - smoothstep(0.55, 0.85, d));
		float ph = vPh;
		float pr = line(d - (0.3 + 0.7 * ph), 6.0 * px) * (1.0 - ph) * smoothstep(0.0, 0.15, ph) * 0.2;
		float soft = exp(-abs(dw - vR) / 9.0) * (1.0 - r1);
		ad += vec3(1.0, 0.8118, 0.2902) * ray * 0.05 + vec3(1.0, 0.9137, 0.6275) * pr + vec3(1.0, 0.8275, 0.4196) * ((r1 + tk) * 0.18 + soft * 0.13);
	} else {
		float r1 = line(d - 0.97, 2.4 * px);
		float m2 = fract((ang - uTime * 0.4) / TAU * 16.0);
		float dots = 1.0 - smoothstep(1.0, 2.2, length(vec2(min(m2, 1.0 - m2) * TAU / 16.0 * dw, dw - 1.12 * vR)));
		over(acc, vec3(0.9686, 0.7882, 0.2824), r1 * (0.32 + 0.1 * sin(uTime * 3.0)));
		over(acc, vec3(1.0, 0.9137, 0.6275), dots * 0.3);
		ad += vec3(0.9686, 0.7882, 0.2824) * r1 * 0.05;
	}
"""

## Looks 10..12: brush ink strokes (plain, heavy, burning).
const _DISC_INK: String = """
	bool fire = look == 12;
	bool heavy = look == 11;
	vec2 dir = vec2(cos(vPh), sin(vPh));
	vec2 q = vec2(dot(vP, dir), dot(vP, vec2(-dir.y, dir.x)));
	float y = q.y - 0.09 * sin(2.0 * q.x + vSeed);
	float grain = vn(vec2(q.x * 2.0 + vSeed, y * 24.0));
	float wet = vn(vP * 5.0 + vSeed);
	float pressure = (heavy ? 0.62 : 0.47) + 0.094 * sin(1.5 * vSeed + q.x) + 0.11 * (wet - 0.5) + 0.12 * (grain - 0.5);
	float cap = 1.0 - smoothstep(0.37, 1.09, abs(q.x));
	float edge = abs(y) - pressure * sqrt(max(0.0, 1.0 - q.x * q.x));
	float stain = 1.0 - smoothstep(-0.12, 0.055, edge);
	vec3 gold = vec3(1.0, 0.8, 0.3843);
	vec3 cream = vec3(0.9765, 0.9059, 0.7529);
	vec3 red = vec3(0.9569, 0.2314, 0.0745);
	vec3 pigment = fire ? vec3(0.2078, 0.0588, 0.0863) : vec3(0.0510, 0.0627, 0.0980);
	over(acc, pigment, (stain * 0.87 + 0.32 * (1.0 - smoothstep(0.04, 0.26, edge))) * cap);
	float stroke = line(y + 0.11 * grain - 0.055, 0.035) + line(y - 0.18 + 0.055 * wet, 0.022);
	float thread = line(edge - 0.068, 0.065) + line(edge - 0.18, 0.024) * grain;
	float tip = cap * max(0.0, 1.0 - q.x * q.x);
	over(acc, fire ? red : cream, tip * (0.6 * thread + 0.22 * stain * stroke));
	ad += (fire ? red : cream) * tip * (thread * 0.37 + stroke * stain * 0.22) * grain;
	if (fire || heavy) {
		float flame = vn(vec2(q.x * 4.0 - uTime * 2.6, y * 8.0) + vSeed);
		float tongue = line(edge - 0.4 * (flame - 0.25), 0.17);
		ad += cap * (red * (0.4 * tongue + 0.44 * thread) + gold * (0.45 * stroke * stain + 0.4 * line(edge, 0.035)));
	}
	if (vSpin >= 0.0) {
		float rim = line(d + 0.09 * (wet - 0.5) - (0.36 + 0.74 * vSpin), 0.053);
		float burst = rim * (1.0 - vSpin) * smoothstep(0.24, 0.69, grain);
		over(acc, pigment, burst);
		ad += (fire ? gold : cream) * burst;
	}
"""

## r3zPartVert / r3zPartFrag: one zone's particle, a camera-facing sprite. Each particle's world position, size,
## turn and colours are placed by _emit_parts (so the vertex shader stays tiny for fast WebGL2/ANGLE compilation);
## solid particles go to part (blend_mix) and light particles go to part_add (blend_add).
const _PART: String = """shader_type spatial;
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled, cull_disabled, depth_draw_never, world_vertex_coords, %s;
uniform float time;
uniform sampler2D glyphs : filter_linear_mipmap;
varying vec2 v_uv;
varying vec3 v_col;
varying vec3 v_col2;
varying float v_a;
varying float v_type;
varying float v_seed;
void vertex() {
	vec3 wp = MODEL_MATRIX[3].xyz;
	vec2 sz = MODEL_MATRIX[0].xy;
	float rot = MODEL_MATRIX[0].z;
	vec2 corner = UV;
	v_uv = corner * 2.0;
	v_col = COLOR.rgb;
	v_col2 = MODEL_MATRIX[1].xyz;
	v_a = COLOR.a;
	v_type = INSTANCE_CUSTOM.x;
	v_seed = INSTANCE_CUSTOM.y;
	vec2 off = v_type < 0.5 ? vec2(corner.x * sz.x, (corner.y + 0.5) * sz.y) : corner * sz;
	float cr = cos(rot);
	float sr = sin(rot);
	vec2 o2 = vec2(off.x * cr - off.y * sr, off.x * sr + off.y * cr);
	VERTEX = wp + INV_VIEW_MATRIX[0].xyz * o2.x + INV_VIEW_MATRIX[1].xyz * o2.y;
}
void fragment() {
	vec2 vUv = v_uv;
	vec3 col = v_col;
	float a;
	if (v_type < 0.5) {
		float h = clamp(vUv.y * 0.5 + 0.5, 0.0, 1.0);
		float x = vUv.x + sin(h * 5.0 - time * 13.0 + v_seed) * 0.2 * h * h;
		float hw = 1.25 * pow(h, 0.4) * pow(1.0 - h, 0.85) + 0.001;
		float m = 1.0 - smoothstep(hw * 0.25, hw, abs(x));
		float core_m = (1.0 - smoothstep(0.0, hw * 0.6, abs(x))) * (1.0 - smoothstep(0.0, 0.55, h));
		col = mix(v_col2, v_col, core_m);
		a = m * (1.0 - pow(h, 1.6)) * (0.7 + 0.3 * core_m);
	} else if (v_type < 1.5) {
		float d = length(vUv);
		a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.75, 1.0, d));
		col = mix(v_col, vec3(1.0), exp(-d * d * 28.0) * 0.55);
	} else if (v_type < 2.5) {
		float d = length(vUv);
		vec2 hl = vUv - vec2(-0.32, 0.32);
		a = (1.0 - smoothstep(0.06, 0.2, abs(d - 0.7))) * 0.75 + exp(-dot(hl, hl) * 40.0) * 0.9 + 0.1 * (1.0 - smoothstep(0.55, 0.75, d));
	} else if (v_type > 3.5 && v_type < 4.5) {
		float d = length(vUv);
		a = exp(-d * d * 3.2) * (1.0 - smoothstep(0.7, 1.0, d));
	} else if (v_type > 5.5) {
		float d = length(vUv);
		a = 1.0 - smoothstep(0.74, 1.0, d);
		col = mix(v_col, v_col2, smoothstep(0.45, 0.81, d) * (0.52 + 0.4 * vUv.y));
	} else if (v_type > 4.5) {
		float d = max(abs(vUv.x), abs(vUv.y));
		vec2 q = vUv * 0.5 + 0.5;
		float mark = texture(glyphs, vec2((1.0 + q.x) / 3.0, 1.0 - q.y)).a;
		float rim = 1.0 - smoothstep(0.035, 0.095, abs(d - 0.80));
		col = mix(vec3(0.7451, 0.1333, 0.0627), vec3(1.0, 0.9294, 0.5725), max(rim, mark));
		a = 1.0 - smoothstep(0.91, 1.0, d);
	} else {
		float x = vUv.x;
		float y = vUv.y - 0.12 * (1.0 - x * x);
		float hw = sqrt(max(1.0 - x * x, 0.0)) * (0.72 + 0.26 * x) + 0.001;
		float e = abs(y) / hw;
		float cleft = smoothstep(0.51, 0.98, x - 0.05 - abs(y) * 0.86);
		a = (1.0 - smoothstep(0.84, 1.0, e)) * (1.0 - cleft);
		col = mix(v_col * 0.45, v_col, smoothstep(-0.92, 0.2, x));
		col = mix(col, vec3(1.0, 0.93, 0.9), smoothstep(-0.2, 0.87, x) * 0.62);
		col *= 0.82 + 0.24 * smoothstep(-0.1, 0.15, y) - 0.23 * smoothstep(0.74, 1.0, e);
		col += vec3(0.31, 0.16, 0.1) * (1.0 - smoothstep(0.0, 0.09, e)) * (1.0 - abs(x));
	}
	a *= v_a;
	if (a < 0.004) {
		col = vec3(0.0);
		a = 0.0;
	}
	ALBEDO = col;
	ALPHA = min(a, 1.0);
}
"""

## Falls to WorldView's plain discs when off.
var on: bool = true
var cap: int = 34
var disc: ViewBatch
var disc_sigil: ViewBatch
var disc_ink: ViewBatch
var part: ViewBatch
var part_add: ViewBatch
var bell: MeshInstance3D
var wall: MeshInstance3D
## Zones drawn by a slot this frame, and particles sent (for the tests and the probe).
var shown: int = 0
var particles: int = 0
var _time: float = 0.0

var _ids: Dictionary = {}
var _mats: Array[ShaderMaterial] = []
var _bell_mat: ShaderMaterial
var _wall_mat: ShaderMaterial
var _slot_of: Dictionary = {}
var _obj: Array[Attack] = []
var _seen: PackedByteArray = PackedByteArray()
var _shown_a: PackedFloat32Array = PackedFloat32Array()
var _x: PackedFloat32Array = PackedFloat32Array()
var _y: PackedFloat32Array = PackedFloat32Array()
var _r: PackedFloat32Array = PackedFloat32Array()
var _look: PackedFloat32Array = PackedFloat32Array()
var _z2z: PackedFloat32Array = PackedFloat32Array()
var _ph: PackedFloat32Array = PackedFloat32Array()
var _spin: PackedFloat32Array = PackedFloat32Array()
var _tick: PackedFloat32Array = PackedFloat32Array()
var _ticked: PackedByteArray = PackedByteArray()
## Four random numbers per particle (r3zInit's table: the same Park-Miller stream from 1234567), the view's own.
var _rnd: PackedFloat32Array = PackedFloat32Array()
var _pillar_a: float = 0.0
var _bell_a: float = 0.0
var _bell_flash: float = 0.0
var _rhythm_a: float = 0.0
var _warm: bool = false


func _init(table: Dictionary) -> void:
	name = "Zones"
	cap = clampi(int(ViewData.num(table, "cap", 34.0)), 1, 256)
	var looks: Variant = table.get("looks", {})
	if looks is Dictionary:
		var ld: Dictionary = looks
		for k: Variant in ld:
			_ids[str(k)] = int(ViewData.num(ld, str(k), -1.0))
	_shown_a.resize(cap)
	_x.resize(cap)
	_y.resize(cap)
	_r.resize(cap)
	_look.resize(cap)
	_z2z.resize(cap)
	_ph.resize(cap)
	_spin.resize(cap)
	_tick.resize(cap)
	_seen.resize(cap)
	_ticked.resize(cap)
	_obj.resize(cap)
	var slots: int = cap + 3
	var per_total: int = cap * PER + AURA_PER[0] + AURA_PER[1] + AURA_PER[2]
	_rnd.resize(per_total * 4)
	var sd: int = 1234567
	for i: int in per_total * 4:
		sd = (sd * 16807) % 2147483647
		_rnd[i] = float(sd - 1) / 2147483646.0
	var glyph_tex: ImageTexture = glyph_texture()
	var plane: ArrayMesh = _quad(1.0)
	var big_aabb: AABB = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
	disc = ViewBatch.new(self, plane, _material(_DISC_HEAD + _DISC_FIRE + _DISC_TAIL, 2, glyph_tex), slots, false)
	disc.limit = slots
	disc.mm.custom_aabb = big_aabb
	disc_sigil = ViewBatch.new(self, plane, _material(_DISC_HEAD + _DISC_SIGIL + _DISC_TAIL, 2, glyph_tex), slots, false)
	disc_sigil.limit = slots
	disc_sigil.mm.custom_aabb = big_aabb
	disc_ink = ViewBatch.new(self, plane, _material(_DISC_HEAD + _DISC_INK + _DISC_TAIL, 2, glyph_tex), slots, false)
	disc_ink.limit = slots
	disc_ink.mm.custom_aabb = big_aabb
	var quad: ArrayMesh = _quad(0.5)
	var solid: ShaderMaterial = _material(_PART % "blend_mix", 31, glyph_tex)
	part = ViewBatch.new(self, quad, solid, 64, true)
	part.limit = per_total
	part.mm.custom_aabb = big_aabb
	var light: ShaderMaterial = _material(_PART % "blend_add", 4, glyph_tex)
	part_add = ViewBatch.new(self, quad, light, 64, true)
	part_add.limit = per_total
	part_add.mm.custom_aabb = big_aabb
	_bell_mat = FxShader.shell(FxShader.Shell.BELL, 7)
	_mats.append(_bell_mat)
	bell = MeshInstance3D.new()
	bell.mesh = _bell_mesh()
	bell.material_override = _bell_mat
	bell.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	bell.visible = false
	add_child(bell)
	_wall_mat = FxShader.shell(FxShader.Shell.WALL, 3)
	_mats.append(_wall_mat)
	var cyl: CylinderMesh = CylinderMesh.new()
	cyl.top_radius = 1.0
	cyl.bottom_radius = 1.0
	cyl.height = 1.0
	cyl.radial_segments = 64
	cyl.rings = 1
	cyl.cap_top = false
	cyl.cap_bottom = false
	wall = MeshInstance3D.new()
	wall.mesh = FxShader.both_sides(cyl)
	wall.material_override = _wall_mat
	wall.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	wall.visible = false
	add_child(wall)


func _material(code: String, order: int, glyph_tex: Texture2D) -> ShaderMaterial:
	var sh: Shader = Shader.new()
	sh.code = code % _NOISE if code.contains("%s") else code
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = sh
	m.render_priority = order
	if glyph_tex != null:
		m.set_shader_parameter("glyphs", glyph_tex)
	_mats.append(m)
	return m


## Whether a zone of this look is drawn here (otherwise WorldView draws its plain disc).
func has_look(look: String) -> bool:
	return on and _ids.has(look)


## The Golden Bell rang (a "goldbell" picture): the bell flares (r3zBellFlash).
func flash_bell() -> void:
	_bell_flash = 1.0


## Total ground discs emitted across the three disc shaders this frame.
func disc_count() -> int:
	return disc.n + disc_sigil.n + disc_ink.n


## One frame: the zones of f (h's auras) at the view's clock t, dt after the last frame.
func draw(f: Fight, h: FightHero, t: float, dt: float) -> void:
	_time = t
	disc.begin()
	disc_sigil.begin()
	disc_ink.begin()
	part.begin()
	part_add.begin()
	shown = 0
	particles = 0
	for m: ShaderMaterial in _mats:
		m.set_shader_parameter("time", t)
	if not on:
		_clear()
		disc.end()
		disc_sigil.end()
		disc_ink.end()
		part.end()
		part_add.end()
		return
	if _warm:
		_draw_warm()
		return
	_seen.fill(0)
	var zs: Array[Attack] = f.hero_zones
	var last_ink: Attack = null
	for j: int in zs.size():
		var z: Attack = zs[j]
		if z.ended:
			continue
		var lv: Variant = _ids.get(z.look)
		if not (lv is int):
			continue
		var look: int = lv
		var ink: bool = look >= 10 and look <= 12
		var s: int = _slot_of.get(z, -1)
		if s < 0:
			s = _free_slot()
			if s < 0:
				continue
			_slot_of[z] = s
			_obj[s] = z
			_ticked[s] = 0
			_tick[s] = z.tick
			_spin[s] = atan2(z.y - h.y, z.x - h.x) if look == 5 else 0.0
			if ink:
				# The tangent is kept once, so an expiring neighbour cannot turn a dab; two extra turns mark the
				# dab that fires a shot.
				var dx: float = z.x - last_ink.x if last_ink != null else 0.0
				var dy: float = z.y - last_ink.y if last_ink != null else 0.0
				var heading: float = atan2(dy, dx) if dx * dx + dy * dy <= 625.0 else 0.0
				_ph[s] = heading + (4.0 * PI if z.flick else 0.0)
			else:
				_ph[s] = fposmod(z.x * 0.0137 + z.y * 0.0071, 1.0)
		_seen[s] = 1
		var mx: float = z.max_life if z.max_life > 0.0 else maxf(z.life, 0.001)
		var k: float = maxf(0.0, z.life / mx)
		var age: float = mx - z.life
		var a: float = alpha_of(look, k)
		# Volleys land in clusters: the youngest seal or pool stays legible, the older ones recede.
		if look == 1 or look == 5 or look == 6:
			var coverage: float = 0.0
			for i: int in range(j + 1, zs.size()):
				var o: Attack = zs[i]
				if o.look != z.look:
					continue
				var ox: float = o.x - z.x
				var oy: float = o.y - z.y
				var reach: float = 0.83 * (z.r + o.r)
				var overlap: float = 1.0 - (ox * ox + oy * oy) / (reach * reach)
				if overlap > 0.0:
					var omx: float = o.max_life if o.max_life > 0.0 else o.life
					coverage += overlap * minf(1.0, minf((omx - o.life) * 8.0, o.life * 3.0))
			a /= 1.0 + coverage
		var grow: float = minf(1.0, age / 0.15 + 0.3) if look <= 2 else minf(1.0, age / 0.18 + 0.55)
		_x[s] = z.x
		_y[s] = z.y
		_r[s] = z.r * grow
		_look[s] = 12.0 if look == 11 and z.burn > 0.0 else float(look)
		_z2z[s] = _spin[s]
		if ink:
			if z.tick > _tick[s] + 0.000001:
				_ticked[s] = 1
			_tick[s] = z.tick
			var fl: float = (z.every - z.tick) / 0.2 if _ticked[s] == 1 and z.every > 0.0 else 2.0
			_z2z[s] = fl if fl < 1.0 else -1.0
			last_ink = z
		_shown_a[s] = a
	# Zones that vanished early (the cap, a new fight) fade out instead of popping.
	for s: int in cap:
		if _seen[s] == 1:
			continue
		if _obj[s] != null:
			_slot_of.erase(_obj[s])
			_obj[s] = null
		if _shown_a[s] > 0.0:
			_shown_a[s] = maxf(0.0, _shown_a[s] - dt * 5.0)
	var p0: int = 0
	for s: int in cap:
		if _shown_a[s] <= 0.002:
			continue
		shown += 1
		_slot(_x[s], _y[s], _r[s], _shown_a[s], _look[s], _z2z[s], _ph[s], s * PER, PER, true)
	p0 = cap * PER
	_auras(f, h, t, dt, p0)
	disc.end()
	disc_sigil.end()
	disc_ink.end()
	part.end()
	part_add.end()


## The pillar aura, the bell and the rhythm around h (r3zFrame's auras).
func _auras(f: Fight, h: FightHero, t: float, dt: float, p0: int) -> void:
	var fade: float = minf(1.0, dt * 6.0)
	var alive: bool = h != null and h.alive()
	var pil: bool = alive and h.armory.fused.has("pillar")
	_pillar_a += ((1.0 if pil else 0.0) - _pillar_a) * (1.0 if pil else fade)
	if _pillar_a > 0.003 and h != null:
		var big: float = Arms._n(f, "pillar", "aura_r") * h.stats.get_stat("area")
		var w: WeaponState = h.ws.get("pillar")
		var per: float = Arms._n(f, "pillar", "aura") / maxf(0.05, h.haste())
		var ph: float = clampf(1.0 - w.t2 / per, 0.0, 1.0) if w != null and per > 0.0 else fmod(t * 2.5, 1.0)
		_slot(h.x, h.y, big, _pillar_a, 7.0, 0.0, ph, p0, AURA_PER[0], true)
		wall.visible = true
		wall.position = Vector3(h.x, 17.0, h.y)
		wall.scale = Vector3(big, 34.0, big)
		_wall_mat.set_shader_parameter("alpha", _pillar_a)
	else:
		wall.visible = false
	var rung: bool = alive and h.armory.passives.has("goldbell")
	_bell_a += ((1.0 if rung else 0.0) - _bell_a) * (minf(1.0, dt * 3.0) if rung else fade)
	_bell_flash = maxf(0.0, _bell_flash - dt * 3.5)
	if _bell_a > 0.003 and h != null:
		var pulse: float = 0.85 + 0.15 * sin(t * 3.0)
		_slot(h.x, h.y, BELL_R, _bell_a * (pulse + _bell_flash), 8.0, 0.0, 0.0, p0 + AURA_PER[0], AURA_PER[1], true)
		bell.visible = true
		bell.position = Vector3(h.x, 0.0, h.y)
		var sc: float = 1.0 + _bell_flash * 0.06
		bell.scale = Vector3(sc, 1.0 + _bell_flash * 0.03, sc)
		_bell_mat.set_shader_parameter("alpha", _bell_a * pulse)
		_bell_mat.set_shader_parameter("flash", _bell_flash * 0.5)
	else:
		bell.visible = false
	var flow: float = h.flow if alive and h.armory.passives.has("rhythm") else 0.0
	_rhythm_a = minf(1.0, 0.95 * flow) if flow > 0.05 else 0.0
	if _rhythm_a > 0.003:
		_slot(h.x, h.y, 30.0, _rhythm_a, 9.0, 0.0, 0.0, p0 + AURA_PER[0] + AURA_PER[1], AURA_PER[2], false)


## One slot's disc and its n particles (their random numbers from p).
func _slot(x: float, y: float, r: float, a: float, look: float, z2z: float, ph: float, p: int, n: int,
		ground: bool) -> void:
	var lift: float = 0.9 if look > 6.5 else 1.3
	var lk: int = int(look + 0.5)
	if ground:
		var db: ViewBatch = disc if lk <= 4 else (disc_ink if lk >= 10 else disc_sigil)
		db.add_basis(Basis(Vector3(r, a, look), Vector3(z2z, ph, 0.0), Vector3.ZERO), x, lift, y, Color.WHITE,
				Color.BLACK)
	particles += n
	if a <= 0.002:
		return
	var t: float = _time
	for ii: int in n:
		var i: float = float(ii)
		var o: int = (p + ii) * 4
		var rx: float = _rnd[o]
		var ry: float = _rnd[o + 1]
		var rz: float = _rnd[o + 2]
		var rw: float = _rnd[o + 3]
		var type: float = -1.0
		var al: float = 0.0
		var rot: float = 0.0
		var cr: float = 1.0
		var cg: float = 1.0
		var cb: float = 1.0
		var c2r: float = 1.0
		var c2g: float = 1.0
		var c2b: float = 1.0
		var sx: float = 4.0
		var sy: float = 4.0
		var wx: float = x
		var wy: float = 0.0
		var wz: float = y
		if lk <= 2:
			var blue: bool = lk == 2
			var n_t: float = 10.0
			if i > 14.5:
				wy = r * 0.22
				type = 4.0
				sx = r * 1.7
				sy = sx
				al = 0.08 if lk == 0 else 0.1
				if lk == 0:
					cr = 1.0; cg = 0.5412; cb = 0.2392
				elif blue:
					cr = 0.2235; cg = 0.7216; cb = 1.0
				else:
					cr = 1.0; cg = 0.6980; cb = 0.1216
			elif lk == 0 and i < 7.0:
				var per: float = 0.9 + rx * 0.8
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rr: float = r * 0.72 * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0))
				wx += cos(an) * rr
				wy = 1.5 + pph * 2.5
				wz += sin(an) * rr
				type = 2.0
				sx = 2.5 + pph * 5.5
				sy = sx
				al = smoothstep(0.0, 0.2, pph) * (1.0 - smoothstep(0.86, 1.0, pph)) * 0.85
				cr = 1.0; cg = 0.8235; cb = 0.4784
			elif (lk == 0 and i < 12.0) or (lk > 0 and i < n_t):
				var per: float = (0.75 if blue else 0.5) + rx * 0.35
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rr: float = r * (0.6 if lk == 0 else 0.68) * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0))
				var fl: float = 7.0 if blue else 11.0
				var hgt: float = (15.0 + 8.0 * rz) if lk == 0 else ((34.0 + 22.0 * rz) if blue else (26.0 + 18.0 * rz))
				var env: float = pow(maxf(sin(3.14159 * pph), 0.0), 0.6)
				hgt *= env * (0.8 + 0.28 * sin(t * fl + i * 1.9 + ry * 6.0)) * minf(1.0, a * 1.4)
				wx += cos(an) * rr
				wz += sin(an) * rr
				type = 0.0
				sx = hgt * (0.4 if blue else 0.55) + 3.0
				sy = hgt
				al = (0.66 if lk == 0 else 0.72) * env
				if lk == 0:
					cr = 1.0; cg = 0.8902; cb = 0.6039; c2r = 1.0; c2g = 0.5412; c2b = 0.2392
				elif lk == 1:
					cr = 1.0; cg = 0.9451; cb = 0.6588; c2r = 1.0; c2g = 0.6980; c2b = 0.1216
				else:
					cr = 0.9333; cg = 0.9804; cb = 1.0; c2r = 0.3725; c2g = 0.7216; c2b = 1.0
			elif i < (15.0 if lk == 0 else n_t + 5.0):
				var per: float = 1.1 + rx * 0.7
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rr: float = r * 0.6 * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0))
				var hgt: float = 6.0 + pph * ((70.0 + 30.0 * ry) if blue else (50.0 + 30.0 * ry))
				wx += cos(an) * rr + pph * 18.0 + sin(pph * 7.0 + rz * 6.0) * 5.0
				wy = hgt
				wz += sin(an) * rr + pph * 4.0
				type = 1.0
				sx = (3.6 + 1.6 * rz) if blue else (2.6 + 1.6 * rz)
				sy = sx
				al = pow(maxf(1.0 - pph, 0.0), 1.4) * smoothstep(0.0, 0.12, pph) * 0.9
				if blue:
					cr = 0.7882; cg = 0.9569; cb = 1.0
				elif lk == 0:
					cr = 1.0; cg = 0.8118; cb = 0.4784
				else:
					cr = 1.0; cg = 0.8275; cb = 0.4196
		elif lk == 3:
			if i < 7.0:
				var per: float = 0.5 + rx * 0.45
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rr: float = r * 0.85 * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0))
				wx += cos(an) * rr + pph * 10.0
				wy = 3.0 + pph * (20.0 + 18.0 * ry)
				wz += sin(an) * rr
				type = 1.0
				sx = 2.4 + 1.4 * rz
				sy = sx
				al = (1.0 - pph) * 0.95
				if i < 3.0:
					cr = 1.0; cg = 0.8784; cb = 0.5412
				else:
					cr = 1.0; cg = 0.7020; cb = 0.2784
			elif i < 10.0:
				var per: float = 0.4 + rx * 0.3
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rr: float = r * 0.5 * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0))
				var env: float = sin(3.14159 * pph)
				wx += cos(an) * rr
				wz += sin(an) * rr
				type = 0.0
				var hgt: float = (9.0 + 5.0 * rz) * env * minf(1.0, a * 1.5)
				sx = hgt * 0.45 + 2.0
				sy = hgt
				al = 0.55 * env
				cr = 1.0; cg = 0.8784; cb = 0.5412; c2r = 1.0; c2g = 0.5412; c2b = 0.2392
		elif lk == 4:
			if i < 12.0:
				var per: float = 1.4 + rx * 1.0
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rr: float = r * 0.88 * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0))
				wx += cos(an) * rr + sin(pph * 5.0 + rz * 6.0) * 4.0
				wy = 2.0 + pph * (40.0 + 34.0 * ry)
				wz += sin(an) * rr
				type = 1.0
				sx = 2.8 + 2.2 * rz
				sy = sx
				al = sin(3.14159 * pph) * 0.75
				if rz > 0.5:
					cr = 1.0; cg = 0.9451; cb = 0.6588
				else:
					cr = 1.0; cg = 0.8118; cb = 0.2902
		elif lk == 5:
			if i < 4.0:
				var an: float = z2z + t * 1.5 + i * TAU_F * 0.25
				wx += cos(an) * r * 0.55
				wy = 11.0 + 3.0 * sin(t * 3.0 + i * 1.7)
				wz += sin(an) * r * 0.55
				type = 3.0
				sx = 16.0
				sy = 8.1 + 2.0 * sin(an * 3.0)
				rot = 1.57 - an + 0.36 * sin(an * 2.0)
				al = minf(1.0, a * 1.2) * 0.95
				if (ii & 1) == 1:
					cr = 1.0; cg = 0.8275; cb = 0.4196
				else:
					cr = 1.0; cg = 0.4353; cb = 0.5569
			elif i < 11.0:
				var per: float = 1.5 + rx * 0.9
				var pph: float = fposmod(t / per + ry, 1.0)
				var an: float = TAU_F * rz + t * 0.8
				var rad: float = r * (0.3 + 0.55 * pph)
				wx += cos(an) * rad + pph * 10.0
				wy = 4.0 + pph * 30.0 + sin(pph * 9.0 + ry * 6.0) * 4.0
				wz += sin(an) * rad
				type = 3.0
				sx = 10.0
				sy = 5.2
				rot = t * 3.0 + ry * 6.0
				al = sin(3.14159 * pph) * 0.8
				if rx > 0.66:
					cr = 1.0; cg = 0.9412; cb = 0.9608
				elif rx > 0.33:
					cr = 1.0; cg = 0.6745; cb = 0.5725
				else:
					cr = 1.0; cg = 0.4353; cb = 0.5569
		elif lk == 6:
			if i < 12.0:
				var per: float = 1.2 + rx * 0.8
				var pph: float = fposmod(t / per + ry, 1.0)
				var an: float = TAU_F * rz + t * 0.4
				wx += cos(an) * r * 0.85
				wy = 2.0 + pph * (46.0 + 30.0 * ry)
				wz += sin(an) * r * 0.85
				type = 1.0
				sx = 2.6 + 1.6 * rx
				sy = sx
				al = (1.0 - pph) * smoothstep(0.0, 0.15, pph) * 0.85
				cr = 1.0; cg = 0.9137; cb = 0.6275
		elif lk == 7:
			if i < 38.0:
				var per: float = 1.7 + rx * 1.2
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rad: float = r * (0.35 + 0.65 * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0)))
				wx += cos(an) * rad + sin(pph * 4.0 + ry * 6.0) * 5.0
				wy = 2.0 + pph * (55.0 + 50.0 * ry)
				wz += sin(an) * rad
				type = 1.0
				sx = 2.8 + 2.4 * rz
				sy = sx
				al = sin(3.14159 * pph) * 0.55
				if rz > 0.5:
					cr = 1.0; cg = 0.9451; cb = 0.6588
				else:
					cr = 1.0; cg = 0.8118; cb = 0.2902
			else:
				var per: float = 0.6 + rx * 0.4
				var cy: float = t / per + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0) + t * 0.8
				var env: float = sin(3.14159 * pph)
				wx += cos(an) * r
				wz += sin(an) * r
				type = 0.0
				var hgt: float = (14.0 + 10.0 * ry) * env
				sx = hgt * 0.4 + 2.0
				sy = hgt
				al = 0.45 * env
				cr = 1.0; cg = 0.9451; cb = 0.6588; c2r = 1.0; c2g = 0.6980; c2b = 0.1216
		elif lk == 8:
			var per: float = 1.6 + rx
			var pph: float = fposmod(t / per + ry, 1.0)
			var an: float = TAU_F * rz + t * 0.5
			var hh: float = pph * 86.0
			var rr: float = 44.0 * (1.0 - 0.25 * smoothstep(0.55, 1.0, pph))
			wx += cos(an) * rr
			wy = hh
			wz += sin(an) * rr
			type = 1.0
			sx = 2.6 + 1.4 * rx
			sy = sx
			al = sin(3.14159 * pph) * 0.6
			cr = 1.0; cg = 0.9843; cb = 0.8784
		elif lk == 9:
			var k: float = float(ii % 5)
			var tr: float = 0.0 if ii < 5 else 1.0
			var an: float = t * 3.0 + k * TAU_F * 0.2 - tr * 0.42
			wx += cos(an) * 36.0
			wy = 12.0 + 4.0 * sin(an * 2.0 + k) - tr * 3.0
			wz += sin(an) * 36.0
			type = 3.0
			sx = 10.0 if tr > 0.5 else 15.0
			sy = 4.2 if tr > 0.5 else 7.6
			rot = an + 1.57 + 0.4 * sin(t * 5.0 + k)
			al = 0.6 if tr > 0.5 else 1.0
			if tr > 0.5:
				cr = 1.0; cg = 0.8275; cb = 0.8745
			else:
				cr = 1.0; cg = 0.6039; cb = 0.7216
		elif lk >= 10 and lk <= 12:
			var burst: float = z2z
			var fire: bool = lk == 12
			if fire and i > 14.5 and ph > 4.0:
				type = 5.0
				al = 0.97
				rot = -0.17
				var kick: float = 0.0 if burst < 0.0 else (1.0 - burst) * (1.0 - burst)
				sx = r * (0.55 + 0.21 * kick)
				sy = sx
				wy = r * (0.37 + 0.27 * kick)
			elif fire and i < 4.0:
				var cy: float = t * 1.52 + ry
				var pph: float = cy - floorf(cy)
				var fn: float = floorf(cy)
				var an: float = TAU_F * fposmod(rz + fn * 0.618, 1.0)
				var rr: float = 0.54 * r * sqrt(fposmod(rx * 3.7 + fn * 0.371, 1.0))
				type = 0.0
				al = 0.92 * sin(pph * 3.14159)
				sx = r * 0.35
				sy = r * (0.52 + 0.45 * pph)
				wx += cos(an) * rr
				wy = 1.0 + pph * 4.0
				wz += sin(an) * rr
				cr = 1.0; cg = 0.7922; cb = 0.3373; c2r = 1.0; c2g = 0.2; c2b = 0.0431
			elif i < 6.0 or burst >= 0.0:
				var pph: float = 0.0 if i < 6.0 else burst
				var an: float = rz * TAU_F
				var rad: float = r * ((0.4 + 0.57 * rw) if i < 6.0 else (0.24 + (0.54 + rw * 0.61) * pph))
				wx += rad * cos(an)
				wy = 2.0 + pph * (1.0 - pph) * r * (1.3 + 3.0 * rx)
				wz += rad * sin(an)
				type = 6.0 if (ii & 3) > 0 else 1.0
				rot = an + pph * 3.0
				al = (1.0 - pph) * 0.95
				var sm: float = 0.52 if i < 6.0 else 1.0
				sx = (2.0 + 3.0 * ry) * sm
				sy = (2.5 + 6.0 * ry) * sm
				if type == 1.0:
					cr = 1.0; cg = 0.8706; cb = 0.5098
				else:
					cr = 0.0667; cg = 0.0784; cb = 0.1333
				if fire:
					c2r = 1.0; c2g = 0.4627; c2b = 0.1529
				else:
					c2r = 1.0; c2g = 0.9176; c2b = 0.7647
		var final_a: float = al * a
		if type < 0.0 or final_a <= 0.003:
			continue
		var target: ViewBatch = part if ((type > 2.5 and type < 3.5) or type > 4.5) else part_add
		target.add_raw(sx, c2r, 0.0, wx, sy, c2g, 0.0, wy, rot, c2b, 0.0, wz, cr, cg, cb, final_a,
				type, ry * 6.28 + i, 0.0, 0.0)


func _free_slot() -> int:
	var best: int = -1
	var best_a: float = 2.0
	for s: int in cap:
		if _obj[s] != null:
			continue
		if _shown_a[s] <= 0.0:
			return s
		if _shown_a[s] < best_a:
			best_a = _shown_a[s]
			best = s
	return best


func _clear() -> void:
	_slot_of.clear()
	for s: int in cap:
		_obj[s] = null
		_shown_a[s] = 0.0
	_pillar_a = 0.0
	_bell_a = 0.0
	_bell_flash = 0.0
	_rhythm_a = 0.0
	bell.visible = false
	wall.visible = false


## A new fight: every slot is free and nothing fades in from the last one.
func reset() -> void:
	_clear()


## Alpha envelope per look (r3zAlpha): the pools fade late, the rest with their life.
static func alpha_of(look: int, k: float) -> float:
	if look <= 2:
		return minf(1.0, k * 2.5)
	if look == 5 or look == 6:
		return minf(1.0, k * 2.0)
	if look >= 10:
		return minf(1.0, k * 3.0)
	return k


## The warm-up: every look's disc and particles once, the bell and the wall, so no shader compiles mid-fight.
func warm(yes: bool) -> void:
	_warm = yes
	if yes:
		disc.begin()
		disc_sigil.begin()
		disc_ink.begin()
		part.begin()
		part_add.begin()
		_draw_warm()
	else:
		_clear()
		disc.begin()
		disc_sigil.begin()
		disc_ink.begin()
		part.begin()
		part_add.begin()
		disc.end()
		disc_sigil.end()
		disc_ink.end()
		part.end()
		part_add.end()


## For the warm-up: which of the three disc shaders are drawn this frame.
func show_discs(fire: bool, sigil: bool, ink: bool) -> void:
	disc.node.visible = fire and disc.shown() > 0
	disc_sigil.node.visible = sigil and disc_sigil.shown() > 0
	disc_ink.node.visible = ink and disc_ink.shown() > 0


## For the warm-up: whether the particles' light and their solid show, which are two shaders.
func show_grains(light: bool, solid: bool) -> void:
	part_add.node.visible = light and part_add.shown() > 0
	part.node.visible = solid and part.shown() > 0


func _draw_warm() -> void:
	var looks: Array[float] = [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 10.0, 11.0, 12.0]
	for i: int in looks.size():
		_slot(-300.0 + 50.0 * i, 0.0, 30.0, 1.0, looks[i], 0.5, 4.5 if looks[i] > 11.5 else 0.3, i * PER, PER, true)
	_slot(0.0, 60.0, 30.0, 1.0, 9.0, 0.0, 0.0, 0, AURA_PER[2], false)
	bell.visible = true
	bell.position = Vector3(150.0, 0.0, 0.0)
	_bell_mat.set_shader_parameter("alpha", 1.0)
	_bell_mat.set_shader_parameter("flash", 0.0)
	wall.visible = true
	wall.position = Vector3(-150.0, 17.0, 0.0)
	wall.scale = Vector3(60.0, 34.0, 60.0)
	_wall_mat.set_shader_parameter("alpha", 1.0)
	shown = looks.size()
	disc.end()
	disc_sigil.end()
	disc_ink.end()
	part.end()
	part_add.end()


## A square of half-size e whose UV is its own corner (-e to e): the shaders place it, from its UV.
static func _quad(e: float) -> ArrayMesh:
	var v: PackedVector3Array = PackedVector3Array([Vector3(-e, 0.0, -e), Vector3(e, 0.0, -e), Vector3(e, 0.0, e),
		Vector3(-e, 0.0, e)])
	var uv: PackedVector2Array = PackedVector2Array([Vector2(-e, -e), Vector2(e, -e), Vector2(e, e), Vector2(-e, e)])
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.custom_aabb = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
	return m


## The bell's lathe (r3zBell's profile, 40 sides).
static func _bell_mesh() -> ArrayMesh:
	var prof: Array[Vector2] = [Vector2(BELL_R + 3.0, 0.0), Vector2(BELL_R, 3.0), Vector2(BELL_R - 3.0, 12.0),
		Vector2(BELL_R - 7.0, 34.0), Vector2(BELL_R - 10.0, 58.0), Vector2(BELL_R - 12.0, 72.0),
		Vector2(BELL_R - 17.0, 80.0), Vector2(BELL_R - 26.0, BELL_H - 2.0), Vector2(BELL_R - 38.0, BELL_H),
		Vector2(0.0, BELL_H + 0.5)]
	var st: SurfaceTool = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var sides: int = 40
	for i: int in sides:
		var a0: float = TAU_F * float(i) / float(sides)
		var a1: float = TAU_F * float(i + 1) / float(sides)
		for j: int in prof.size() - 1:
			var p0: Vector2 = prof[j]
			var p1: Vector2 = prof[j + 1]
			var v00: Vector3 = Vector3(sin(a0) * p0.x, p0.y, cos(a0) * p0.x)
			var v01: Vector3 = Vector3(sin(a1) * p0.x, p0.y, cos(a1) * p0.x)
			var v10: Vector3 = Vector3(sin(a0) * p1.x, p1.y, cos(a0) * p1.x)
			var v11: Vector3 = Vector3(sin(a1) * p1.x, p1.y, cos(a1) * p1.x)
			st.add_vertex(v00)
			st.add_vertex(v10)
			st.add_vertex(v01)
			st.add_vertex(v01)
			st.add_vertex(v10)
			st.add_vertex(v11)
	st.generate_normals()
	return st.commit()


static var _glyphs: ImageTexture = null


## The sun, fire and dragon signs of r3zGlyphs, filled from the same outlines (no font needed), white with
## the shape in alpha: three 64-pixel cells side by side.
static func glyph_texture() -> ImageTexture:
	if _glyphs != null:
		return _glyphs
	var img: Image = Image.create(192, 64, false, Image.FORMAT_RGBA8)
	img.fill(Color(1.0, 1.0, 1.0, 0.0))
	_fill(img, 0, "M13 5L52 6L51 59L44 59L44 55L20 55L20 60L13 60Z M20 12V27H44V12Z M20 33V49H44V33Z", [])
	_fill(img, 1, "M28 6L37 8Q30 42 6 55Q31 31 28 6 M12 15Q23 23 19 34L14 32Z M51 12Q50 22 37 29L46 11Z "
			+ "M32 26Q42 44 58 49L48 56Q36 45 32 26", [])
	_fill(img, 2, "M3 44Q18 39 21 27L10 19L19 20L7 5L26 18L23 8L38 23L43 21L42 28Q48 34 58 32L61 42L45 41L46 48L39 41"
			+ "L27 39L50 52L55 49L54 57L23 49L10 54L14 47L3 51L12 41Z M29 25L41 32L34 34Z M52 36L56 35L58 39Z",
			_flatten("M26 25Q18 16 3 16M19 19L12 10M56 36Q50 17 36 14Q14 8 21 3M45 39Q25 52 7 32Q3 24 11 27"))
	img.generate_mipmaps()
	_glyphs = ImageTexture.create_from_image(img)
	return _glyphs


## An SVG-style path (M, L, H, V, Q, Z, absolute) as polylines: each an Array of Vector2.
static func _flatten(path: String) -> Array[PackedVector2Array]:
	var out: Array[PackedVector2Array] = []
	var toks: PackedStringArray = PackedStringArray()
	var cur: String = ""
	for ch: String in path:
		if "MLHVQZ".contains(ch):
			if cur != "":
				toks.append(cur)
			toks.append(ch)
			cur = ""
		elif ch == " " or ch == ",":
			if cur != "":
				toks.append(cur)
			cur = ""
		else:
			cur += ch
	if cur != "":
		toks.append(cur)
	var line: PackedVector2Array = PackedVector2Array()
	var p: Vector2 = Vector2.ZERO
	var start: Vector2 = Vector2.ZERO
	var cmd: String = "M"
	var i: int = 0
	while i < toks.size():
		var tk: String = toks[i]
		if "MLHVQZ".contains(tk):
			cmd = tk
			i += 1
			if cmd == "Z":
				line.append(start)
				out.append(line)
				line = PackedVector2Array()
				p = start
			continue
		if cmd == "M":
			if line.size() > 1:
				out.append(line)
			line = PackedVector2Array()
			p = Vector2(float(toks[i]), float(toks[i + 1]))
			start = p
			line.append(p)
			i += 2
			cmd = "L"
		elif cmd == "L":
			p = Vector2(float(toks[i]), float(toks[i + 1]))
			line.append(p)
			i += 2
		elif cmd == "H":
			p = Vector2(float(tk), p.y)
			line.append(p)
			i += 1
		elif cmd == "V":
			p = Vector2(p.x, float(tk))
			line.append(p)
			i += 1
		elif cmd == "Q":
			var c: Vector2 = Vector2(float(toks[i]), float(toks[i + 1]))
			var e: Vector2 = Vector2(float(toks[i + 2]), float(toks[i + 3]))
			for k: int in range(1, 9):
				var u: float = float(k) / 8.0
				line.append(p.lerp(c, u).lerp(c.lerp(e, u), u))
			p = e
			i += 4
		else:
			i += 1
	if line.size() > 1:
		out.append(line)
	return out


## Fills path even-odd into cell (64 pixels from cell * 64), 4 x 4 samples a pixel, and strokes the lines 2 wide.
static func _fill(img: Image, cell: int, path: String, strokes: Array[PackedVector2Array]) -> void:
	var polys: Array[PackedVector2Array] = _flatten(path)
	var mask: PackedByteArray = PackedByteArray()
	mask.resize(256 * 256)
	var xs: PackedFloat32Array = PackedFloat32Array()
	for sy: int in 256:
		var y: float = (float(sy) + 0.5) / 4.0
		xs.clear()
		for pl: PackedVector2Array in polys:
			for k: int in pl.size():
				var a: Vector2 = pl[k]
				var b: Vector2 = pl[(k + 1) % pl.size()]
				if (a.y <= y) != (b.y <= y):
					xs.append(a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x))
		xs.sort()
		var q: int = 0
		while q + 1 < xs.size():
			var x0: int = clampi(int(ceilf(xs[q] * 4.0 - 0.5)), 0, 256)
			var x1: int = clampi(int(ceilf(xs[q + 1] * 4.0 - 0.5)), 0, 256)
			for sx: int in range(x0, x1):
				mask[sy * 256 + sx] = 1
			q += 2
	for pl: PackedVector2Array in strokes:
		for k: int in pl.size() - 1:
			var a: Vector2 = pl[k]
			var b: Vector2 = pl[k + 1]
			var lo_x: int = clampi(int((minf(a.x, b.x) - 1.5) * 4.0), 0, 255)
			var hi_x: int = clampi(int((maxf(a.x, b.x) + 1.5) * 4.0), 0, 255)
			var lo_y: int = clampi(int((minf(a.y, b.y) - 1.5) * 4.0), 0, 255)
			var hi_y: int = clampi(int((maxf(a.y, b.y) + 1.5) * 4.0), 0, 255)
			for sy: int in range(lo_y, hi_y + 1):
				for sx: int in range(lo_x, hi_x + 1):
					var pt: Vector2 = Vector2((float(sx) + 0.5) / 4.0, (float(sy) + 0.5) / 4.0)
					if Geometry2D.get_closest_point_to_segment(pt, a, b).distance_squared_to(pt) <= 1.0:
						mask[sy * 256 + sx] = 1
	for py: int in 64:
		for px: int in 64:
			var c: float = 0.0
			for k: int in 16:
				c += float(mask[(py * 4 + (k >> 2)) * 256 + px * 4 + (k & 3)]) / 16.0
			if c > 0.0:
				img.set_pixel(cell * 64 + px, py, Color(1.0, 1.0, 1.0, c))
