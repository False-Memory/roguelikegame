class_name LookShader
extends RefCounted
## The browser game's light, tone and fog, computed in the fight's own shaders (they are unshaded to Godot, and
## the world's Environment does no tone mapping), so the picture follows three.js's maths rather than Godot's:
## a hemisphere light (sky above, ground below) and the sun, as three.js r149's legacy lights give them to a
## Lambert surface (albedo x colour x intensity); then three.js's ACES filmic tone mapping at the stage's exposure,
## the sRGB encoding, and the fog mixed in after it (three.js mixes its linear fog colour into the encoded colour,
## so the fog is darker than its hex value; this does the same). Every material made with a shader that holds
## CHUNK is given the stage's numbers by set_stage and the fog's distances by set_fog.

const CHUNK: String = """uniform vec3 l_sun_dir = vec3(0.0, 1.0, 0.0);
uniform vec3 l_sun = vec3(1.0);
uniform vec3 l_sky = vec3(0.6);
uniform vec3 l_ground = vec3(0.2);
uniform float l_expo = 1.05;
uniform vec3 l_fog = vec3(0.3);
uniform vec2 l_fog_range = vec2(900.0, 2200.0);
vec3 l_lin(vec3 c) {
	return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, vec3(lessThanEqual(c, vec3(0.04045))));
}
vec3 l_srgb(vec3 c) {
	c = clamp(c, 0.0, 1.0);
	return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, vec3(lessThan(c, vec3(0.0031308))));
}
vec3 l_aces(vec3 c) {
	c *= l_expo / 0.6;
	c = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777)) * c;
	vec3 a = c * (c + 0.0245786) - 0.000090537;
	vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
	c = a / b;
	c = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602)) * c;
	return clamp(c, 0.0, 1.0);
}
// The light a surface facing n (world space) gets.
vec3 l_light(vec3 n) {
	return mix(l_ground, l_sky, 0.5 * n.y + 0.5) + l_sun * max(dot(n, l_sun_dir), 0.0);
}
// The colour Godot must show (ALBEDO of an unshaded material) for a light-space colour at view depth d. Godot
// writes it to the screen as it is (measured in the web build: ALBEDO 0.214 shows as 54 of 255, not 128), so it is
// the encoded sRGB colour.
vec3 l_finish(vec3 hdr, float d) {
	vec3 s = l_srgb(l_aces(hdr));
	return mix(s, l_fog, smoothstep(l_fog_range.x, l_fog_range.y, d));
}
"""


static func set_stage(m: ShaderMaterial, s: StageLook) -> void:
	var from: Vector3 = s.sun_from.normalized() if s.sun_from.length() > 0.001 else Vector3.UP
	m.set_shader_parameter("l_sun_dir", from)
	m.set_shader_parameter("l_sun", v(s.sun.srgb_to_linear()) * s.sun_k)
	m.set_shader_parameter("l_sky", v(s.hemi_sky.srgb_to_linear()) * s.ambient_k)
	m.set_shader_parameter("l_ground", v(s.hemi_ground.srgb_to_linear()) * s.ambient_k)
	m.set_shader_parameter("l_expo", s.exposure)
	m.set_shader_parameter("l_fog", v(s.fog.srgb_to_linear()))


static func set_fog(m: ShaderMaterial, near: float, far: float) -> void:
	m.set_shader_parameter("l_fog_range", Vector2(near, maxf(far, near + 1.0)))


## The blood moon's light: the sun and the sky turned red.
static func set_moon(m: ShaderMaterial, s: StageLook, on: bool) -> void:
	m.set_shader_parameter("l_sun", v((s.moon_sun if on else s.sun).srgb_to_linear()) * s.sun_k)
	m.set_shader_parameter("l_sky", v((s.moon_ambient if on else s.hemi_sky).srgb_to_linear()) * s.ambient_k)


static func v(c: Color) -> Vector3:
	return Vector3(c.r, c.g, c.b)


## The shaders' l_srgb(l_aces(hdr)) without fog, for a colour Godot draws (a label): the encoded sRGB colour.
static func finish(hdr: Vector3, expo: float) -> Vector3:
	var c: Vector3 = hdr * (expo / 0.6)
	c = Vector3(0.59719 * c.x + 0.35458 * c.y + 0.04823 * c.z, 0.07600 * c.x + 0.90834 * c.y + 0.01566 * c.z,
			0.02840 * c.x + 0.13383 * c.y + 0.83777 * c.z)
	var out: Vector3 = Vector3.ZERO
	for i: int in 3:
		var x: float = c[i]
		out[i] = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081)
	c = Vector3(1.60475 * out.x - 0.53108 * out.y - 0.07367 * out.z, -0.10208 * out.x + 1.10813 * out.y - 0.00605 * out.z,
			-0.00327 * out.x - 0.07276 * out.y + 1.07602 * out.z)
	for i: int in 3:
		var x: float = clampf(c[i], 0.0, 1.0)
		c[i] = x * 12.92 if x < 0.0031308 else 1.055 * pow(x, 1.0 / 2.4) - 0.055
	return c
