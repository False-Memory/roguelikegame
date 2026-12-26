class_name PropModels
extends RefCounted
## The terrain's solids and breakables as models (data/view/props.json): each type's parts merged into one mesh
## with its colours in the vertices, drawn as one batch per type (PropModels.batch) with one shader, so a stage
## of a hundred props costs a few draw calls. A type the data has no model for is drawn as a plain cylinder or box.

const PATH: String = "res://data/view/props.json"

## The props' shader: lit by the sun and the sky (LookShader); a vertex colour's alpha under 1 glows (paper lanterns, fire);
## INSTANCE_CUSTOM.x flashes a struck breakable white.
const SHADER: String = """shader_type spatial;
render_mode unshaded;
%s
varying float v_glow;
varying float v_flash;
void vertex() {
	v_glow = 1.0 - COLOR.a;
	v_flash = INSTANCE_CUSTOM.x;
}
void fragment() {
	vec3 c = COLOR.rgb;
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vec3 hdr = mix(c, vec3(1.0), v_flash * 0.6) * l_light(n) + c * v_glow * 2.5 + vec3(v_flash * 0.3);
	ALBEDO = l_finish(hdr, -VERTEX.z);
}
"""

static var _shader: Shader = null
static var _units: Dictionary = {}

## type -> Mesh, for every type the data has a model for.
var meshes: Dictionary = {}
var material: ShaderMaterial
var stone: Color = Color(0.48, 0.46, 0.42)
var wood: Color = Color(0.42, 0.33, 0.24)


func _init() -> void:
	material = ShaderMaterial.new()
	material.shader = shader()
	var d: Dictionary = ViewData.read(PATH)
	var fb: Dictionary = ViewData.part(d, "fallback")
	stone = ViewData.col(fb, "stone", stone)
	wood = ViewData.col(fb, "wood", wood)
	var models: Dictionary = ViewData.part(d, "models")
	for type: Variant in models:
		var parts: Variant = models[type]
		if parts is Array:
			var m: ArrayMesh = build(parts as Array)
			if m != null:
				meshes[str(type)] = m
	# The plain shapes for types without a model: a unit cylinder and box in the fallback colours.
	meshes[":cyl"] = build([["cyl", "#" + stone.to_html(false), 0, 0.5, 0, 2, 1, 2]])
	meshes[":box"] = build([["box", "#" + wood.to_html(false), 0, 0.5, 0, 2, 1, 2]])


static func shader() -> Shader:
	if _shader == null:
		_shader = Shader.new()
		_shader.code = SHADER % LookShader.CHUNK
	return _shader


## The mesh for a type (its model, else the plain shape for a round or a box one).
func mesh_for(type: String, boxed: bool) -> Mesh:
	var m: Variant = meshes.get(type, null)
	if m is Mesh:
		return m
	return meshes[":box"] if boxed else meshes[":cyl"]


## One merged mesh from a list of parts [shape, colour, x, y, z, sx, sy, sz, (rx, ry, rz)]; null when no part is
## usable.
static func build(parts: Array) -> ArrayMesh:
	var verts: PackedVector3Array = PackedVector3Array()
	var norms: PackedVector3Array = PackedVector3Array()
	var cols: PackedColorArray = PackedColorArray()
	var idx: PackedInt32Array = PackedInt32Array()
	for pv: Variant in parts:
		if not (pv is Array) or (pv as Array).size() < 8:
			continue
		var p: Array = pv
		var unit: Array = _unit(str(p[0]))
		if unit.is_empty():
			continue
		var c: Color = ViewData.to_col(p[1], Color.MAGENTA)
		var lin: Color = c.srgb_to_linear()
		lin.a = c.a
		var size: Vector3 = Vector3(ViewData.to_num(p[5], 1.0), ViewData.to_num(p[6], 1.0), ViewData.to_num(p[7], 1.0))
		var turn: Vector3 = Vector3.ZERO
		if p.size() >= 11:
			turn = Vector3(ViewData.to_num(p[8], 0.0), ViewData.to_num(p[9], 0.0), ViewData.to_num(p[10], 0.0))
		var b: Basis = Basis.from_euler(turn) * Basis.from_scale(size)
		var nb: Basis = b.inverse().transposed()
		var at: Vector3 = Vector3(ViewData.to_num(p[2], 0.0), ViewData.to_num(p[3], 0.0), ViewData.to_num(p[4], 0.0))
		var uv: PackedVector3Array = unit[Mesh.ARRAY_VERTEX]
		var un: PackedVector3Array = unit[Mesh.ARRAY_NORMAL]
		var ui: PackedInt32Array = unit[Mesh.ARRAY_INDEX]
		var base: int = verts.size()
		for i: int in uv.size():
			verts.append(b * uv[i] + at)
			norms.append((nb * un[i]).normalized())
			cols.append(lin)
		for i: int in ui.size():
			idx.append(base + ui[i])
	if verts.is_empty():
		return null
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


## A unit shape's arrays (one across, one high, centred): empty for an unknown shape.
static func _unit(shape: String) -> Array:
	var u: Variant = _units.get(shape, null)
	if u is Array:
		return u
	var pm: PrimitiveMesh = null
	match shape:
		"box":
			pm = BoxMesh.new()
		"cyl", "cone", "pyr":
			var cm: CylinderMesh = CylinderMesh.new()
			cm.bottom_radius = 0.5
			cm.top_radius = 0.5 if shape == "cyl" else 0.0
			cm.height = 1.0
			cm.radial_segments = 4 if shape == "pyr" else 10
			cm.rings = 0
			cm.cap_top = shape == "cyl"
			pm = cm
		"ball":
			var sm: SphereMesh = SphereMesh.new()
			sm.radius = 0.5
			sm.height = 1.0
			sm.radial_segments = 10
			sm.rings = 5
			pm = sm
	var out: Array = []
	if pm != null:
		out = pm.get_mesh_arrays()
	_units[shape] = out
	return out
