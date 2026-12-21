class_name EmblemView
extends Node3D
## The carved medallion on the ground where the fight starts (the browser game's r3wEmblem, from land.js
## makeCourt): a stone disc, gold rings and the eight trigrams, drawn by a shader the way the browser game paints
## its canvas (in the canvas's units: the disc is 158 across a 360-unit square), and the stage's glyph in the
## heading font. Lit as the browser game lights it (a Lambert surface whose gold glows at 0.35, LookShader).

const SIZE: float = 360.0
const GLOW: float = 0.35

const SHADER: String = """shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
uniform vec4 disc_col;
uniform vec3 gold : source_color;
%s
float ring(float r, float radius, float lw) {
	return step(abs(r - radius), lw * 0.5);
}
float rect(vec2 q, vec2 a, vec2 b) {
	return step(a.x, q.x) * step(q.x, b.x) * step(a.y, q.y) * step(q.y, b.y);
}
void fragment() {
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
	ALBEDO = l_finish(hdr, -VERTEX.z);
	ALPHA = a;
}
"""

var plate: MeshInstance3D
var mat: ShaderMaterial
var text: Label3D


func _init() -> void:
	name = "Emblem"
	plate = MeshInstance3D.new()
	var pm: PlaneMesh = PlaneMesh.new()
	pm.size = Vector2(SIZE, SIZE)
	plate.mesh = pm
	plate.position = Vector3(0.0, 0.3, 0.0)
	mat = ShaderMaterial.new()
	var sh: Shader = Shader.new()
	sh.code = SHADER % LookShader.CHUNK
	mat.shader = sh
	plate.material_override = mat
	add_child(plate)
	text = Label3D.new()
	text.font = GameTheme.font("heading")
	text.font_size = 128
	# 74 canvas units tall, as the browser game's bold 74px serif.
	text.pixel_size = 74.0 / 128.0
	text.outline_size = 0
	text.rotation = Vector3(-PI * 0.5, 0.0, 0.0)
	text.position = Vector3(0.0, 0.5, 4.0)
	text.render_priority = 1
	add_child(text)


## The stage's medallion. The glyph is coloured here as the shader would light it (gold, lit and glowing, tone
## mapped), since the label is drawn by Godot.
func set_look(s: StageLook) -> void:
	var d: Color = s.emblem_disc
	mat.set_shader_parameter("disc_col", Vector4(d.r, d.g, d.b, d.a))
	mat.set_shader_parameter("gold", s.emblem_gold)
	text.text = GameFont.shown(s.glyph)
	var g: Color = s.emblem_gold.srgb_to_linear()
	var light: Vector3 = (LookShader.v(s.hemi_sky.srgb_to_linear()) * s.ambient_k
			+ LookShader.v(s.sun.srgb_to_linear()) * s.sun_k * maxf(s.sun_from.normalized().y, 0.0))
	var lin: Vector3 = LookShader.v(g)
	var hdr: Vector3 = lin * light + lin * lin * GLOW
	var out: Vector3 = LookShader.finish(hdr, s.exposure)
	text.modulate = Color(out.x, out.y, out.z, 0.9)
