class_name EmblemView
extends Node3D
## The carved medallion on the ground where the fight starts (the browser game's r3wEmblem, from land.js
## makeCourt): a stone disc, gold rings and the eight trigrams, drawn by a shader (SceneShader) the way the browser game paints
## its canvas (in the canvas's units: the disc is 158 across a 360-unit square), and the stage's glyph in the
## heading font. Lit as the browser game lights it (a Lambert surface whose gold glows at 0.35, LookShader).

const SIZE: float = 360.0
const GLOW: float = 0.35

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
	mat = SceneShader.material(SceneShader.Kind.EMBLEM)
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
