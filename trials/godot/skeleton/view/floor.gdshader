// Ground with a faint world-space grid, so movement can be seen on the plain placeholder floor.
shader_type spatial;

uniform vec4 base_color : source_color = vec4(0.133, 0.235, 0.243, 1.0);
uniform float cell = 120.0;
uniform float line_width = 2.0;

varying vec3 world_pos;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 g = abs(fract(world_pos.xz / cell - 0.5) - 0.5) * cell;
	float line = 1.0 - smoothstep(line_width * 0.5, line_width * 1.5, min(g.x, g.y));
	ALBEDO = mix(base_color.rgb, base_color.rgb * 1.45, line);
	ROUGHNESS = 1.0;
}
