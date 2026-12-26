class_name PostGrade
extends CanvasLayer
## The picture's grade after the 3D world is drawn, as the browser game's r3post.js composite does it: split tone,
## lift, gamma and gain, contrast about the floor's brightness, saturation, then a painted vignette toward the
## stage's ink at the corners. It reads the screen and draws over the world, under the fight's 2D feedback and
## the HUD. (The glow of bright light is the Environment's; the paper grain and tilt-shift are not ported.)

const SHADER: String = """shader_type canvas_item;
uniform sampler2D screen : hint_screen_texture, filter_linear;
uniform vec3 shadow_tone = vec3(1.0);
uniform vec3 high_tone = vec3(1.0);
uniform vec3 lift = vec3(0.0);
uniform vec3 gamma = vec3(1.0);
uniform vec3 gain = vec3(1.0);
uniform float contrast = 1.0;
uniform float sat = 1.0;
uniform vec3 ink = vec3(0.5);
uniform float vig = 0.0;
uniform float aspect = 1.7777;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void fragment() {
	vec3 col = min(texture(screen, SCREEN_UV).rgb, vec3(1.0));
	vec3 g = col;
	float l = dot(g, LUMA);
	g *= mix(vec3(1.0), shadow_tone, 1.0 - smoothstep(0.0, 0.45, l)) * mix(vec3(1.0), high_tone, smoothstep(0.5, 1.0, l));
	g = g * gain + lift * (1.0 - g);
	g = pow(max(g, vec3(0.0)), gamma);
	g = (g - 0.32) * contrast + 0.32;
	g = mix(vec3(dot(g, LUMA)), g, sat);
	col = clamp(g, 0.0, 1.0);
	float lv = dot(col, LUMA);
	vec2 uv = vec2(SCREEN_UV.x, 1.0 - SCREEN_UV.y);
	float d = length((uv - 0.5) * vec2(aspect, 1.0)) / length(vec2(aspect, 1.0) * 0.5);
	if (vig > 0.0 && d > 0.47) {
		vec2 nq = uv * vec2(aspect, 1.0);
		float e = noise(nq * 4.0) * 0.14 + noise(nq * 11.0) * 0.06;
		float v = smoothstep(0.58, 1.12, d + e - 0.1) * vig;
		col = mix(col, mix(vec3(lv), col, 0.7) * ink, v);
	}
	COLOR = vec4(col, 1.0);
}
"""

var rect: ColorRect
var mat: ShaderMaterial


func _init() -> void:
	name = "PostGrade"
	layer = -1
	mat = ShaderMaterial.new()
	var sh: Shader = Shader.new()
	sh.code = SHADER
	mat.shader = sh
	rect = ColorRect.new()
	rect.material = mat
	rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(rect)


## The stage's grade.
func set_look(s: StageLook) -> void:
	mat.set_shader_parameter("shadow_tone", s.shadow_tone)
	mat.set_shader_parameter("high_tone", s.high_tone)
	mat.set_shader_parameter("lift", s.lift)
	mat.set_shader_parameter("gamma", s.gamma)
	mat.set_shader_parameter("gain", s.gain)
	mat.set_shader_parameter("contrast", s.contrast)
	mat.set_shader_parameter("sat", s.sat)
	mat.set_shader_parameter("ink", s.ink)
	mat.set_shader_parameter("vig", s.vig)


func set_aspect(a: float) -> void:
	mat.set_shader_parameter("aspect", a)
