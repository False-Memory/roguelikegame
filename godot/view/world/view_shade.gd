class_name ViewShade
extends RefCounted
## Materials for what the browser game draws without its tone mapping (r3core.js's paint planes and effects are
## toneMapped:false): pickups, telegraphs, the arts' effects. The world's Environment does no tone mapping (the
## lit surfaces do three.js's in their own shaders, LookShader), so these show their data colour as it is (Godot
## writes an unshaded ALBEDO to the screen unchanged: see LookShader.l_finish). Without fog, as in the browser game.

static var _opaque: Shader = null
static var _clear: Shader = null
static var _soft: Shader = null
static var _glow: Shader = null


## An unlit material coloured by its vertices' (and a batch's copies') sRGB colour, shown as that colour on screen;
## alpha: blended by the colour's alpha, both sides drawn.
static func unlit(alpha: bool) -> ShaderMaterial:
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _shader(alpha)
	return m


static func _shader(alpha: bool) -> Shader:
	if alpha and _clear != null:
		return _clear
	if not alpha and _opaque != null:
		return _opaque
	var sh: Shader = Shader.new()
	var mode: String = "unshaded, fog_disabled, cull_disabled, depth_draw_never" if alpha else "unshaded, fog_disabled"
	sh.code = "shader_type spatial;\nrender_mode %s;\nvoid fragment() {\n\tALBEDO = COLOR.rgb;\n%s}\n" % [
			mode, "\tALPHA = COLOR.a;\n" if alpha else ""]
	if alpha:
		_clear = sh
	else:
		_opaque = sh
	return sh


## A soft round blob on a 1 x 1 plane (the browser game's blob shadows and soft glows, r3heroes.js r3hSoftTex): the
## copy's colour at full alpha in the middle, 0.7 of it halfway out, none at the edge.
static func soft() -> ShaderMaterial:
	if _soft == null:
		_soft = Shader.new()
		_soft.code = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never;
void fragment() {
	float d = length(UV - 0.5) * 2.0;
	float a = d < 0.55 ? mix(1.0, 0.7, d / 0.55) : mix(0.7, 0.0, (d - 0.55) / 0.45);
	ALBEDO = COLOR.rgb;
	ALPHA = COLOR.a * clamp(a, 0.0, 1.0);
}
"""
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _soft
	return m


## An additive glow on a 1 x 1 plane (r3core.js r3Glow, its radial texture: the copy's colour at full in the middle,
## 0.45 of it a third of the way out, none at the edge), times the copy's alpha.
static func glow() -> ShaderMaterial:
	if _glow == null:
		_glow = Shader.new()
		_glow.code = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, blend_add;
void fragment() {
	float d = length(UV - 0.5) * 2.0;
	float a = d < 0.03 ? 1.0 : (d < 0.35 ? mix(1.0, 0.45, (d - 0.03) / 0.32) : mix(0.45, 0.0, (d - 0.35) / 0.65));
	ALBEDO = COLOR.rgb;
	ALPHA = COLOR.a * clamp(a, 0.0, 1.0);
}
"""
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _glow
	return m


static var _spark: Shader = null
static var _trail: Shader = null
static var _add: Shader = null


## A shot's glow on a 1 x 1 plane (r3shots.js r3sTexGlow: full in the middle, 0.55 a quarter of the way out, none
## at the edge), added to the screen, times the copy's alpha.
static func spark() -> ShaderMaterial:
	if _spark == null:
		_spark = Shader.new()
		_spark.code = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, blend_add;
void fragment() {
	float d = length(UV - 0.5) * 2.0;
	float a = d < 0.25 ? mix(1.0, 0.55, d / 0.25) : mix(0.55, 0.0, (d - 0.25) / 0.75);
	ALBEDO = COLOR.rgb;
	ALPHA = COLOR.a * clamp(a, 0.0, 1.0);
}
"""
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _spark
	return m


## A shot's trail, added to the screen (r3shots.js r3sTexTrail): none at its tail (UV.x 0), 0.4 of the copy's
## alpha at 0.6 of the way, all of it at the head.
static func trail() -> ShaderMaterial:
	if _trail == null:
		_trail = Shader.new()
		_trail.code = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, blend_add;
void fragment() {
	float u = UV.x;
	float a = u < 0.6 ? 0.4 * u / 0.6 : mix(0.4, 1.0, (u - 0.6) / 0.4);
	ALBEDO = COLOR.rgb;
	ALPHA = COLOR.a * a;
}
"""
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _trail
	return m


## The copy's colour added to the screen, times its alpha (the browser game's additive flames).
static func additive() -> ShaderMaterial:
	if _add == null:
		_add = Shader.new()
		_add.code = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, blend_add;
void fragment() {
	ALBEDO = COLOR.rgb;
	ALPHA = COLOR.a;
}
"""
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _add
	return m
