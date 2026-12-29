class_name WeaponModels
extends RefCounted
## The modelled flying swords and meteor hammers, as the browser game shows them when it is served over http
## (r3held.js r3mWepLoad): the body in the stage's light with the sun's shine on its metal and its glowing veins, a
## shell of qi round its outline (r3mAuraMat), and the metal links of the hammers' chains. The shapes and pictures in
## art/weapons are smaller copies of assets/weapons (tools/weapon_models.gd, tools/weapon_pictures.py).

const DIR: String = "res://art/weapons/"

## r3mWepLoad's specs: em, em_k: the glow's colour and strength; metal, rough: the means of the model's own picture
## of them; pow, rim, base, inflate: the shell.
const SPECS: Dictionary = {
	"jade": {"file": "flying-sword-jade", "em": "#6ceeff", "em_k": 0.62, "metal": 0.0, "rough": 0.51, "pow": 2.2,
		"rim": 0.95, "base": 0.03, "inflate": 0.004},
	"gold": {"file": "flying-sword-sovereign", "em": "#ffd870", "em_k": 0.68, "metal": 0.0, "rough": 0.54, "pow": 2.1,
		"rim": 1.05, "base": 0.03, "inflate": 0.004},
	"iron": {"file": "meteor-hammer-iron", "em": "#4a6c94", "em_k": 0.16, "metal": 0.74, "rough": 0.58, "pow": 2.35,
		"rim": 0.95, "base": 0.025, "inflate": 0.015},
	"star": {"file": "meteor-hammer-star", "em": "#ff9836", "em_k": 2.1, "metal": 0.82, "rough": 0.64, "pow": 2.0,
		"rim": 1.25, "base": 0.07, "inflate": 0.016},
}

const BODY: String = """shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_opaque;
uniform sampler2D base : source_color, hint_default_white, filter_linear_mipmap;
uniform sampler2D glow : source_color, hint_default_white, filter_linear_mipmap;
uniform vec3 em = vec3(0.0);
uniform float metal = 0.0;
uniform float rough = 0.5;
%s
void fragment() {
	vec3 a = texture(base, UV).rgb * COLOR.rgb;
	vec3 nv = FRONT_FACING ? NORMAL : -NORMAL;
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(nv, 0.0)).xyz);
	vec3 v = normalize((INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz);
	vec3 h = normalize(v + l_sun_dir);
	float nl = max(dot(n, l_sun_dir), 0.0);
	float nv1 = max(dot(n, v), 0.0);
	float nh = max(dot(n, h), 0.0);
	float al = rough * rough;
	float al2 = al * al;
	float dd = nh * nh * (al2 - 1.0) + 1.0;
	// three.js's GGX shine of the sun (its legacy lights give the 1 over PI back).
	float gv = nl * sqrt(al2 + (1.0 - al2) * nv1 * nv1) + nv1 * sqrt(al2 + (1.0 - al2) * nl * nl);
	vec3 f0 = mix(vec3(0.04), a, metal);
	vec3 f = f0 + (1.0 - f0) * pow(clamp(1.0 - dot(v, h), 0.0, 1.0), 5.0);
	vec3 spec = l_sun * nl * f * (al2 / (dd * dd)) * 0.5 / max(gv, 0.0001);
	vec3 hdr = a * (1.0 - metal) * l_light(n) + min(spec, vec3(4.0)) + em * texture(glow, UV).rgb;
	ALBEDO = l_finish(hdr, -VERTEX.z);
}
"""



## The model's mesh (for_shell: the coarser one its qi is drawn on), or null when it is not there (the drawn shapes stand
## in for it).
static func mesh(id: String, for_shell: bool = false) -> Mesh:
	var spec: Dictionary = SPECS[id]
	var path: String = "%s%s%s.res" % [DIR, spec["file"], "-shell" if for_shell else ""]
	return load(path) as Mesh if ResourceLoader.exists(path) else null


static func body(id: String) -> ShaderMaterial:
	var spec: Dictionary = SPECS[id]
	var m: ShaderMaterial = _metal()
	m.set_shader_parameter("base", _picture(spec, "base"))
	var g: Texture2D = _picture(spec, "glow")
	if g != null:
		m.set_shader_parameter("glow", g)
	m.set_shader_parameter("metal", spec["metal"])
	m.set_shader_parameter("rough", spec["rough"])
	return m


static func aura(id: String) -> ShaderMaterial:
	var spec: Dictionary = SPECS[id]
	var m: ShaderMaterial = FxShader.shell(FxShader.Shell.QI, 3)
	m.set_shader_parameter("power", spec["pow"])
	for k: String in ["rim", "base", "inflate"]:
		m.set_shader_parameter(k, spec[k])
	return m


## The chains' links: bare metal, glowing a little (r3mBuild's lkMat and lkHotMat).
static func link(hot: bool) -> ShaderMaterial:
	var m: ShaderMaterial = _metal()
	m.set_shader_parameter("metal", 0.72 if hot else 0.82)
	m.set_shader_parameter("rough", 0.4 if hot else 0.36)
	m.set_shader_parameter("em", LookShader.v(Color("#ff6a18" if hot else "#345880").srgb_to_linear()) * (1.05 if hot else 0.28))
	return m


## The glow's strength this frame, k added to the model's own (the swords' breath, the falling star's flicker).
static func pulse(m: ShaderMaterial, id: String, k: float) -> void:
	var spec: Dictionary = SPECS[id]
	var em: String = spec["em"]
	var em_k: float = spec["em_k"]
	m.set_shader_parameter("em", LookShader.v(Color(em).srgb_to_linear()) * (em_k + k))


static func _picture(spec: Dictionary, what: String) -> Texture2D:
	var path: String = "%s%s-%s.webp" % [DIR, spec["file"], what]
	return load(path) as Texture2D if ResourceLoader.exists(path) else null


# One Shader object for every model and chain: each costs the web build a stop of its own (FxShader).
static var _shader: Shader = null


static func _metal() -> ShaderMaterial:
	if _shader == null:
		_shader = Shader.new()
		_shader.code = BODY % LookShader.CHUNK
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _shader
	return m
