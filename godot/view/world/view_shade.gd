class_name ViewShade
extends RefCounted
## Materials for what the browser game draws without its tone mapping (r3core.js's paint planes and effects are
## toneMapped:false): pickups, telegraphs, the arts' effects. The world's Environment does no tone mapping (the
## lit surfaces do three.js's in their own shaders, LookShader), so these show their data colour as it is (Godot writes an unshaded ALBEDO to the screen unchanged: see
## LookShader.l_finish). Without
## fog, as in the browser game.

static var _opaque: Shader = null
static var _clear: Shader = null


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

