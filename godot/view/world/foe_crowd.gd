class_name FoeCrowd
extends RefCounted
## The ordinary foes as the fight draws them, after the browser game's r3foes.js: each kind a baked model (every
## vertex's position and normal for each pose of its walk, in a half-float picture the shader reads), drawn as one
## MultiMesh per kind and detail (hi, lo, and the elite's recoloured hi), so 220 foes cost a few draw calls. The
## crowd keeps its own state per foe (where it was, its stride, its facing, when it appeared, when it loosed an
## arrow) and per fallen foe (the topple and the ink splash), and reads the fight without writing to it. The kinds,
## sizes and looks are data (data/view/foe_look.json); a kind whose model cannot be read is left to the plain
## cylinder (add returns false).

const PATH: String = "res://data/view/foe_look.json"
const ART: String = "res://art/enemies/%s-%s.ef"
## The .ef header: "EF01" (big-endian) and six little-endian counts.
const MAGIC: int = 0x45463031

## The foes' shader: the pose read from the picture (the stride's two nearest poses blended by the movement, an
## archer's draw and loose), lit like three.js's toon material (the sun in three steps, the sky and ground light,
## a rim light toward the sky), toned and fogged by LookShader. Both sides are drawn, as in the browser game.
## The copy's colour is half its real value (a flash is 1.8, more than a colour holds); INSTANCE_CUSTOM: the
## stride (0-1), the movement (0-1), the archer's draw (0 none, up to 6 drawn, below 0 loosing).
const SHADER: String = """shader_type spatial;
render_mode unshaded, cull_disabled;
%s
%s
uniform vec3 rim = vec3(1.0, 0.85, 0.7);
varying vec3 v_col;
void vertex() {
	float vi = UV.x;
	VERTEX = f_pose(0.0, vi, INSTANCE_CUSTOM);
	NORMAL = normalize(f_pose(1.0, vi, INSTANCE_CUSTOM));
	v_col = COLOR.rgb * 2.0;
}
void fragment() {
	// The baked models are folded in places, so a triangle facing away can lie on the side seen: it keeps its
	// vertices' outward normal (Godot turns a back face's normal round), else it shows as a dark fleck.
	vec3 n = normalize(FRONT_FACING ? NORMAL : -NORMAL);
	vec3 wn = normalize((INV_VIEW_MATRIX * vec4(n, 0.0)).xyz);
	float k = dot(wn, l_sun_dir) * 0.5 + 0.5;
	float ramp = k < 1.0 / 3.0 ? 0.2745 : (k < 2.0 / 3.0 ? 0.5882 : 1.0);
	vec3 lit = mix(l_ground, l_sky, 0.5 * wn.y + 0.5) + l_sun * ramp;
	float fres = pow(1.0 - clamp(dot(n, VIEW), 0.0, 1.0), 2.6);
	vec3 hdr = v_col * lit + rim * fres * (0.2 + 0.4 * max(wn.y, 0.0)) * v_col;
	ALBEDO = l_finish(hdr, -VERTEX.z);
}
"""

## The dark outline: the back faces pushed out along the posed normal (r3foes.js's ink pass), and sunk away from
## the camera by sink world units, so a fold's back face in front of the body stays hidden behind the body's own
## surface and the outline shows only around the edges (in the browser game it shows through as dark flecks).
const INK_SHADER: String = """shader_type spatial;
render_mode unshaded, cull_front;
%s
%s
uniform vec3 ink = vec3(0.004, 0.008, 0.009);
uniform float push = 0.144;
uniform float sink = 3.0;
void vertex() {
	float vi = UV.x;
	VERTEX = f_pose(0.0, vi, INSTANCE_CUSTOM) + normalize(f_pose(1.0, vi, INSTANCE_CUSTOM)) * push;
	vec4 at = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	at.xyz += normalize(at.xyz) * sink;
	POSITION = PROJECTION_MATRIX * at;
}
void fragment() {
	ALBEDO = l_finish(ink, -VERTEX.z);
}
"""

## The pose from the picture: texel (frame * count + vertex) * 2 + channel (0 position, 1 normal), row by row.
const POSE: String = """uniform sampler2D pose_tex : filter_nearest;
uniform vec4 pose_layout = vec4(1.0, 16.0, 0.0, 1024.0);
uniform float action = 0.0;
vec3 f_at(float frame, float ch, float vi) {
	int index = int((frame * pose_layout.x + vi) * 2.0 + ch);
	int w = int(pose_layout.w);
	return texelFetch(pose_tex, ivec2(index % w, index / w), 0).xyz;
}
vec3 f_pose(float ch, float vi, vec4 cu) {
	float frame = fract(cu.x) * pose_layout.y;
	float from = floor(frame);
	float to = mod(from + 1.0, pose_layout.y);
	vec3 rest = f_at(pose_layout.z, ch, vi);
	vec3 value = mix(rest, mix(f_at(from, ch, vi), f_at(to, ch, vi), fract(frame)), cu.y);
	if (action > 0.5 && cu.z != 0.0) {
		float first = pose_layout.y;
		if (cu.z < 0.0) {
			value += -cu.z * (f_at(first + 2.0, ch, vi) - rest);
		} else {
			float draw = clamp(cu.z / 3.0, 0.0, 2.0);
			vec3 half_draw = f_at(first, ch, vi);
			value += draw < 1.0 ? mix(rest, half_draw, draw) - rest
					: mix(half_draw, f_at(first + 1.0, ch, vi), draw - 1.0) - rest;
		}
	}
	return value;
}
"""

const HI: int = 0
const LO: int = 1
const ELITE: int = 2


## One kind of foe: its numbers and its three batches (null: its model could not be read).
class Kind:
	var name: String = ""
	var base_r: float = 18.0
	var s: float = 1.0
	var h: float = 52.0
	var cyc: float = 70.0
	var lean: float = 0.2
	var bob: float = 1.5
	var gallop: bool = false
	var action: int = 0
	var archer: bool = false
	var thief: bool = false
	var batches: Array[ViewBatch] = []
	var mats: Array[ShaderMaterial] = []
	## Their outlines (each the next pass of the material at its place).
	var inks: Array[ShaderMaterial] = []

	func ok() -> bool:
		return batches.size() == 3


## What the crowd remembers of a foe between frames.
class Slot:
	var foe: Foe = null
	var kind: Kind = null
	var x: float = 0.0
	var y: float = 0.0
	var t0: float = 0.0
	var start_x: float = 0.0
	var start_y: float = 0.0
	var seed: float = 0.0
	var v_col: float = 1.0
	var sy_base: float = 1.0
	var ph: float = 0.0
	var sp: float = 0.0
	var ang: float = NAN
	var cd: float = 0.0
	var loosed: float = -INF
	var frame: int = 0


## A fallen foe: it topples, sinks and leaves an ink splash.
class Corpse:
	var on: bool = false
	var kind: Kind = null
	var x: float = 0.0
	var y: float = 0.0
	var ang: float = 0.0
	var t: float = 0.0
	var sc: float = 1.0
	var seed: float = 0.0
	var r: float = 1.0
	var cycle: float = 0.0
	var sp: float = 0.0
	var elite: bool = false
	var side: float = 1.0
	var frost: bool = false
	var lo: bool = false


## A baked file read once: its mesh, its elite mesh (the hi file's) and its pose picture.
class Baked:
	var mesh: ArrayMesh = null
	var elite_mesh: ArrayMesh = null
	var tex: ImageTexture = null
	var layout: Vector4 = Vector4.ZERO


static var _baked: Dictionary = {}
static var _shader: Shader = null
static var _ink_shader: Shader = null

## kind name -> Kind, for every kind the data lists.
var kinds: Dictionary = {}
var fallback: Kind = null
## Every material lit by LookShader (the world gives them the stage's light and fog).
var mats: Array[ShaderMaterial] = []
var glow: ViewBatch
## What the last frame drew: foes as models, foes left out for being far off screen, fallen foes.
var drawn: int = 0
var culled: int = 0
var fallen: int = 0

var _many: int = 60
## The most copies of one kind and detail drawn in a frame (crowd.cap; r3foes.js r3fCap).
var _cap: int = 300
var _near: int = 30
var _far_x: float = 0.34
var _far_y: float = 0.45
var _cull: float = 1.15
## The ground the camera sees, with room for a foe at its edge (WorldView.seen): foes outside it are not drawn.
## Empty (a test without a camera): the square of _lim around the camera.
var seen: Rect2 = Rect2()
var _elite_col: Color = Color("#814a94")
var _elite_mix: float = 0.7
var _band: Vector2 = Vector2(0.24, 0.84)
var _ride_band: Vector2 = Vector2(0.63, 0.9)
var _ride_x: float = 9.0
var _elite_glow: Color = Color("#ffd16b")
var _elite_glow_k: float = 0.11
var _elite_glow_size: float = 3.4
var _thief_glow: Color = Color("#ffd66b")
var _thief_glow_k: float = 0.34
var _thief_glow_size: float = 5.0
var _frost: Vector3 = Vector3(0.55, 0.85, 1.45)
var _hit_secs: float = 0.07
var _hit_light: float = 1.8
var _squash: float = 0.77
var _grow: float = 1.1
var _topple: float = 0.18
var _sink: float = 0.27
var _splash: Color = Color("#0c1114")
var _splash_frost: Color = Color("#4d6f8a")
var _rise: float = 0.16
var _catch_up: float = 0.14
var _heroes: Array[FightHero] = []
var _ink: Color = Color("#0b1719")
var _ink_w: float = 0.8
var _ink_sink: float = 3.0
var _shadow_k: float = 0.5
var _shadow: float = 2.7
var _ride_shadow: Vector2 = Vector2(3.6, 2.2)

var _slots: Dictionary = {}
var _corpses: Array[Corpse] = []
var _next_corpse: int = 0
var _frame: int = 0
var _t: float = 0.0
var _dt: float = 0.0
var _px: float = 0.0
var _py: float = 0.0
var _cx: float = 0.0
var _cy: float = 0.0
var _lim: float = 1472.0
var _lod_x: float = 435.0
var _lod_y: float = 324.0
var _cut: float = INF
var _tilt: Basis = Basis.IDENTITY
var _dist: PackedFloat64Array = PackedFloat64Array()
var _soft: ViewBatch = null
var _ball: ViewBatch = null
var _seen: int = 0
var _has_seen: bool = false
var _sx0: float = 0.0
var _sy0: float = 0.0
var _sx1: float = 0.0
var _sy1: float = 0.0


## The crowd's batches under parent; data: foe_look.json's contents (empty: read the file).
func _init(parent: Node3D, data: Dictionary = {}) -> void:
	var d: Dictionary = data if not data.is_empty() else ViewData.read(PATH)
	_read(d)
	var quad: PlaneMesh = PlaneMesh.new()
	quad.size = Vector2(1.0, 1.0)
	# Additive soft glows facing the camera (the elites' and thieves' glow, the riders' dust).
	glow = ViewBatch.new(parent, quad, FxShader.sprite(FxShader.Sprite.SOFT_FULL, true), 32)
	var ks: Dictionary = ViewData.part(d, "kinds")
	for kv: Variant in ks:
		var kd: Dictionary = ViewData.part(ks, str(kv))
		var k: Kind = Kind.new()
		k.name = str(kv)
		k.base_r = ViewData.num(kd, "base_r", k.base_r)
		k.s = ViewData.num(kd, "s", k.s)
		k.h = ViewData.num(kd, "h", k.h)
		k.cyc = maxf(ViewData.num(kd, "cyc", k.cyc), 1.0)
		k.lean = ViewData.num(kd, "lean", k.lean)
		k.bob = ViewData.num(kd, "bob", k.bob)
		k.gallop = kd.get("gallop", false) == true
		k.action = int(ViewData.num(kd, "action", 0.0))
		k.archer = k.action > 0
		k.thief = k.name == "thief"
		var file: String = str(kd.get("file", ""))
		var frames: int = int(ViewData.num(kd, "frames", 16.0))
		var hi: Baked = _load(file, "hi", frames, k)
		var lo: Baked = _load(file, "lo", frames, k)
		if hi != null and lo != null:
			var mh: ShaderMaterial = _material(hi, k.action)
			var ml: ShaderMaterial = _material(lo, k.action)
			k.mats = [mh, ml]
			k.inks = [_ink_of(mh), _ink_of(ml)]
			k.batches = [ViewBatch.new(parent, hi.mesh, mh, 16, true), ViewBatch.new(parent, lo.mesh, ml, 32, true),
					ViewBatch.new(parent, hi.elite_mesh, mh, 4, true)]
			for bb: ViewBatch in k.batches:
				bb.limit = _cap
			mats.append(mh)
			mats.append(ml)
			mats.append_array(k.inks)
		kinds[k.name] = k
	fallback = kinds.get(str(d.get("fallback_kind", "bandit")), null)
	var keep: int = int(ViewData.num(ViewData.part(d, "death"), "keep", 96.0))
	for i: int in maxi(keep, 1):
		_corpses.append(Corpse.new())


func _read(d: Dictionary) -> void:
	var c: Dictionary = ViewData.part(d, "crowd")
	_many = int(ViewData.num(c, "many", 60.0))
	_near = int(ViewData.num(c, "near", 30.0))
	_cap = maxi(int(ViewData.num(c, "cap", 300.0)), 1)
	_far_x = ViewData.num(c, "far_x", _far_x)
	_far_y = ViewData.num(c, "far_y", _far_y)
	_cull = ViewData.num(c, "cull", _cull)
	var el: Dictionary = ViewData.part(d, "elite")
	_elite_col = ViewData.col(el, "color", _elite_col)
	_elite_mix = ViewData.num(el, "mix", _elite_mix)
	_band = _pair(el, "band", _band)
	_ride_band = _pair(el, "ride_band", _ride_band)
	_ride_x = ViewData.num(el, "ride_x", _ride_x)
	_elite_glow = ViewData.col(el, "glow", _elite_glow)
	_elite_glow_k = ViewData.num(el, "glow_k", _elite_glow_k)
	_elite_glow_size = ViewData.num(el, "glow_size", _elite_glow_size)
	var th: Dictionary = ViewData.part(d, "thief")
	_thief_glow = ViewData.col(th, "glow", _thief_glow)
	_thief_glow_k = ViewData.num(th, "glow_k", _thief_glow_k)
	_thief_glow_size = ViewData.num(th, "glow_size", _thief_glow_size)
	var fr: Array = ViewData.list(d, "frost")
	if fr.size() >= 3:
		_frost = Vector3(ViewData.to_num(fr[0], 1.0), ViewData.to_num(fr[1], 1.0), ViewData.to_num(fr[2], 1.0))
	var hit: Dictionary = ViewData.part(d, "hit")
	_hit_secs = ViewData.num(hit, "secs", _hit_secs)
	_hit_light = ViewData.num(hit, "light", _hit_light)
	_squash = ViewData.num(hit, "squash", _squash)
	_grow = ViewData.num(hit, "grow", _grow)
	var de: Dictionary = ViewData.part(d, "death")
	_topple = maxf(ViewData.num(de, "topple", _topple), 0.01)
	_sink = maxf(ViewData.num(de, "sink", _sink), 0.01)
	_splash = ViewData.col(de, "splash", _splash)
	_splash_frost = ViewData.col(de, "splash_frost", _splash_frost)
	var sp: Dictionary = ViewData.part(d, "spawn")
	_rise = maxf(ViewData.num(sp, "rise", _rise), 0.01)
	_catch_up = maxf(ViewData.num(sp, "catch_up", _catch_up), 0.01)
	var ink: Dictionary = ViewData.part(d, "ink")
	_ink = ViewData.col(ink, "color", _ink)
	_ink_w = ViewData.num(ink, "width", _ink_w)
	_ink_sink = ViewData.num(ink, "sink", _ink_sink)
	var sh: Dictionary = ViewData.part(d, "shadow")
	_shadow_k = ViewData.num(sh, "opacity", _shadow_k)
	_shadow = ViewData.num(sh, "size", _shadow)
	_ride_shadow = _pair(sh, "ride", _ride_shadow)


static func _pair(d: Dictionary, key: String, fallback_v: Vector2) -> Vector2:
	var a: Array = ViewData.list(d, key)
	if a.size() < 2:
		return fallback_v
	return Vector2(ViewData.to_num(a[0], fallback_v.x), ViewData.to_num(a[1], fallback_v.y))


func _material(b: Baked, action: int) -> ShaderMaterial:
	if _shader == null:
		_shader = Shader.new()
		_shader.code = SHADER % [LookShader.CHUNK, POSE]
		_ink_shader = Shader.new()
		_ink_shader.code = INK_SHADER % [LookShader.CHUNK, POSE]
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _shader
	var ink: ShaderMaterial = ShaderMaterial.new()
	ink.shader = _ink_shader
	for x: ShaderMaterial in [m, ink]:
		x.set_shader_parameter("pose_tex", b.tex)
		x.set_shader_parameter("pose_layout", b.layout)
		x.set_shader_parameter("action", float(action))
	var lin: Color = _ink.srgb_to_linear()
	ink.set_shader_parameter("ink", Vector3(lin.r, lin.g, lin.b))
	ink.set_shader_parameter("push", _ink_w * 0.18)
	ink.set_shader_parameter("sink", _ink_sink)
	m.set_meta("ink", ink)
	if _ink_w > 0.0:
		m.next_pass = ink
	return m


static func _ink_of(m: ShaderMaterial) -> ShaderMaterial:
	return m.get_meta("ink") as ShaderMaterial


## Reads one baked file (cached for every crowd); null when it is missing or not what the data says.
func _load(file: String, lod: String, frames: int, k: Kind) -> Baked:
	var path: String = ART % [file, lod]
	var key: String = "%s|%d|%s" % [path, frames, k.name]
	if _baked.has(key):
		return _baked[key]
	var out: Baked = _parse(path, frames, k) if file != "" else null
	if out == null:
		# Told once, quietly (a test leaves a model out on purpose): the kind is drawn plain.
		print("FoeCrowd: %s could not be read; %s is drawn plain" % [path, k.name])
	_baked[key] = out
	return out


func _parse(path: String, frames_want: int, k: Kind) -> Baked:
	if not FileAccess.file_exists(path):
		return null
	var b: PackedByteArray = FileAccess.get_file_as_bytes(path)
	if b.size() < 28:
		return null
	var magic: int = (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]
	if magic != MAGIC:
		return null
	var count: int = b.decode_u32(4)
	var indices: int = b.decode_u32(8)
	var frames: int = b.decode_u32(12)
	var idle: int = b.decode_u32(16)
	var width: int = b.decode_u32(20)
	var rows: int = b.decode_u32(24)
	var col_at: int = 28 + 2 * indices
	var atlas_at: int = col_at + 3 * count
	if count == 0 or indices == 0 or indices % 3 != 0 or frames != frames_want or idle >= frames or width == 0 \
			or rows == 0 or count * 2 * frames > width * rows or atlas_at + width * rows * 8 != b.size():
		return null
	var img: Image = Image.create_from_data(width, rows, false, Image.FORMAT_RGBAH, b.slice(atlas_at))
	var out: Baked = Baked.new()
	out.tex = ImageTexture.create_from_image(img)
	var cut: int = 3 if k.action > 0 else (1 if k.action < 0 else 0)
	out.layout = Vector4(count, frames - cut, idle, width)
	var verts: PackedVector3Array = PackedVector3Array()
	var norms: PackedVector3Array = PackedVector3Array()
	var uvs: PackedVector2Array = PackedVector2Array()
	var cols: PackedColorArray = PackedColorArray()
	var ecols: PackedColorArray = PackedColorArray()
	verts.resize(count)
	norms.resize(count)
	uvs.resize(count)
	cols.resize(count)
	ecols.resize(count)
	var purple: Color = _elite_col.srgb_to_linear()
	for i: int in count:
		var at: int = (idle * count + i) * 2
		var p: Color = img.get_pixel(at % width, floori(float(at) / width))
		var nc: Color = img.get_pixel((at + 1) % width, floori(float(at + 1) / width))
		verts[i] = Vector3(p.r, p.g, p.b)
		norms[i] = Vector3(nc.r, nc.g, nc.b).normalized()
		uvs[i] = Vector2(float(i), 0.0)
		# The colours are used as they are (three.js takes a vertex colour as linear).
		var c: Color = Color(b[col_at + i * 3] / 255.0, b[col_at + i * 3 + 1] / 255.0, b[col_at + i * 3 + 2] / 255.0)
		cols[i] = c
		var cloth: bool = (p.g > k.h * _ride_band.x and p.g < k.h * _ride_band.y and p.r < _ride_x) if k.gallop \
				else (p.g > k.h * _band.x and p.g < k.h * _band.y)
		if cloth:
			var light: float = 0.55 + c.r * 0.6 + c.g * 0.6 + c.b * 0.3
			var e: Color = c.lerp(Color(purple.r * light, purple.g * light, purple.b * light), _elite_mix)
			ecols[i] = e
		else:
			ecols[i] = c
	var idx: PackedInt32Array = PackedInt32Array()
	idx.resize(indices)
	for t: int in floori(indices / 3.0):
		var i0: int = b.decode_u16(28 + t * 6)
		var i1: int = b.decode_u16(28 + t * 6 + 2)
		var i2: int = b.decode_u16(28 + t * 6 + 4)
		if i0 >= count or i1 >= count or i2 >= count:
			return null
		# Each triangle is turned to face the way its vertices' normals point (tools/fix-enemy-normals.py made
		# them point out of the body), so the outline only draws behind: Godot's front faces wind clockwise seen
		# from the front.
		var cr: Vector3 = (verts[i1] - verts[i0]).cross(verts[i2] - verts[i0])
		var out_ccw: bool = cr.dot(norms[i0] + norms[i1] + norms[i2]) > 0.0
		idx[t * 3] = i0
		idx[t * 3 + 1] = i2 if out_ccw else i1
		idx[t * 3 + 2] = i1 if out_ccw else i2
	out.mesh = _mesh(verts, norms, uvs, cols, idx)
	out.elite_mesh = _mesh(verts, norms, uvs, ecols, idx)
	return out


static func _mesh(verts: PackedVector3Array, norms: PackedVector3Array, uvs: PackedVector2Array,
		cols: PackedColorArray, idx: PackedInt32Array) -> ArrayMesh:
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = norms
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	# The poses move a foe a little outside its standing shape (a stride, a topple).
	m.custom_aabb = AABB(m.get_aabb().position - Vector3(30.0, 30.0, 30.0), m.get_aabb().size + Vector3(60.0, 60.0, 60.0))
	return m


## The kind a foe is drawn as (its own, else the fallback); null: none (drawn plain).
func kind_of(e: Foe) -> Kind:
	var k: Kind = kinds.get(e.kind.name, fallback)
	if k == null:
		k = fallback
	return k if k != null and k.ok() else null


## Gives the shaders the stage's rim light (LookShader's numbers come from the world).
func set_look(look: StageLook) -> void:
	var rim: Color = look.rim.srgb_to_linear()
	var v: Vector3 = Vector3(rim.r, rim.g, rim.b) * look.rim_k
	for k: Variant in kinds:
		var kd: Kind = kinds[k]
		for m: ShaderMaterial in kd.mats:
			m.set_shader_parameter("rim", v)


## Forgets every foe and fallen foe (a new fight).
func reset() -> void:
	_slots.clear()
	_heroes = []
	for c: Corpse in _corpses:
		c.on = false


## Starts a frame at fight time t, dt after the last (0 while the fight stands still), the hero at (px, py), the
## camera over (cx, cy) with a view w x h across; soft and ball: the world's batches for shadows, splashes and stars.
func begin(f: Fight, t: float, dt: float, px: float, py: float, cx: float, cy: float, w: float, h: float,
		soft: ViewBatch, ball: ViewBatch, pitch: float) -> void:
	_frame += 1
	_t = t
	_dt = dt
	_heroes = f.heroes
	_px = px
	_py = py
	_cx = cx
	_cy = cy
	_lim = maxf(w, h) * _cull
	_lod_x = w * _far_x
	_lod_y = h * _far_y
	_soft = soft
	_ball = ball
	_tilt = Basis(Vector3.RIGHT, PI / 2.0 - pitch)
	_has_seen = seen.has_area()
	if _has_seen:
		_sx0 = seen.position.x
		_sy0 = seen.position.y
		_sx1 = _sx0 + seen.size.x
		_sy1 = _sy0 + seen.size.y
	_seen = 0
	drawn = 0
	culled = 0
	fallen = 0
	for kv: Variant in kinds:
		var k: Kind = kinds[kv]
		for bb: ViewBatch in k.batches:
			bb.begin()
	glow.begin()
	_cut = INF
	if f.foes.size() > _many:
		# Written straight into the one buffer, cut to the count and sorted there: no new array a frame (a packed
		# array keeps its memory while its size stays in the same power of two).
		_dist.resize(f.foes.size())
		var n: int = 0
		for e: Foe in f.foes:
			if e.boss or e.elite or e.dead or e.gone:
				continue
			var dx: float = e.x - px
			var dy: float = e.y - py
			_dist[n] = dx * dx + dy * dy
			n += 1
		if n > _near:
			_dist.resize(n)
			_dist.sort()
			_cut = _dist[_near - 1]


## The rules move foes from the first step. End the entrance early wherever contact, hits
## or archery would otherwise show at a different position from the model.
func _reveal(e: Foe, hit_secs: float, stunned: bool, drawing: bool) -> bool:
	if hit_secs < _hit_secs or stunned or drawing:
		return true
	var margin: float = e.r + 120.0
	for h: FightHero in _heroes:
		var dx: float = h.x - e.x
		var dy: float = h.y - e.y
		if dx * dx + dy * dy < margin * margin:
			return true
	return false


## Draws one live foe; false when its kind has no model (the world draws it plain).
func add(e: Foe, hit_secs: float, stunned: bool, slowed: bool) -> bool:
	var s: Slot = _slots.get(e.id, null)
	var k: Kind
	if s == null:
		k = kind_of(e)
		if k == null:
			return false
		s = Slot.new()
		s.kind = k
		s.x = e.x
		s.y = e.y
		s.start_x = e.x
		s.start_y = e.y
		s.t0 = _t
		s.seed = _seed(e.id)
		s.v_col = 0.92 + fposmod(s.seed, 1.0) * 0.16
		s.sy_base = 1.0 + (fposmod(s.seed * 7.3, 1.0) - 0.5) * 0.1
		s.ph = s.seed * 5.0
		s.cd = e.cd
		_slots[e.id] = s
	else:
		k = s.kind
		if k == null:
			k = kind_of(e)
			if k == null:
				return false
			s.kind = k
	_seen += 1
	s.frame = _frame
	s.foe = e
	# Derive stride from the displayed displacement. The feet stay planted during the
	# rise, then the stride follows the same blend as the body and shadow.
	var age: float = _t - s.t0
	var x: float = e.x
	var y: float = e.y
	var progress: float = 1.0
	if age < _rise + _catch_up:
		if _reveal(e, hit_secs, stunned, k.archer and (e.cd < 0.7 or e.cd > s.cd + 0.001)):
			s.t0 = -INF
		else:
			progress = clampf(age / _rise, 0.0, 1.0)
			var follow: float = smoothstep(_rise, _rise + _catch_up, age)
			x = lerpf(s.start_x, e.x, follow)
			y = lerpf(s.start_y, e.y, follow)
	var mx: float = x - s.x
	var my: float = y - s.y
	var moved: float = sqrt(mx * mx + my * my)
	s.x = x
	s.y = y
	if _dt > 0.0:
		if moved > e.speed * _dt * 3.0 + 6.0:
			moved = 0.0
		s.sp += (moved / _dt - s.sp) * minf(1.0, _dt * 9.0)
		s.ph += moved * TAU / k.cyc
	if k.archer:
		# The fight sets the wait anew when an arrow flies.
		if e.cd > s.cd + 0.001:
			s.loosed = _t
		s.cd = e.cd
	var ex: float = e.x
	var ey: float = e.y
	var ox: float = ex - _cx
	var oy: float = ey - _cy
	if (ex < _sx0 or ex > _sx1 or ey < _sy0 or ey > _sy1) if _has_seen else (absf(ox) > _lim or absf(oy) > _lim):
		culled += 1
		return true
	var ddx: float = ex - _px
	var ddy: float = ey - _py
	var lo: bool = absf(ox) > _lod_x or absf(oy) > _lod_y or (not e.elite and ddx * ddx + ddy * ddy > _cut)
	var fx: float = _px - ex
	var fy: float = _py - ey
	if e.lane_dx != 0.0 or e.lane_dy != 0.0:
		fx = e.lane_dx
		fy = e.lane_dy
	elif k.thief:
		fx = mx if moved > 1.0 else ddx
		fy = my if moved > 1.0 else ddy
	var ta: float = -atan2(fy, fx)
	if is_nan(s.ang):
		s.ang = ta
	elif _dt > 0.0 and not stunned:
		s.ang += wrapf(ta - s.ang, -PI, PI) * minf(1.0, _dt * 11.0)
	var sc: float = e.r / k.base_r * k.s
	var mv: float = minf(1.0, s.sp / (k.cyc * 1.4))
	var w: float = sin(s.ph)
	var rise: float = 0.0
	var sy: float = s.sy_base
	if progress < 1.0:
		rise = -(1.0 - progress) * (1.0 - progress) * k.h * sc
	var bob: float = absf(w) * k.bob * mv * sc + sin(_t * 2.6 + s.seed * 7.0) * 0.5 * sc * (1.0 - mv)
	if k.gallop:
		bob = absf(sin(s.ph * 0.5 + 0.6)) * k.bob * mv * sc
	var lean: float = k.lean * minf(1.0, s.sp / (e.speed * 0.8 + 10.0)) * (-0.6 if k.thief else 1.0)
	var roll: float = sin(s.ph * 0.5) * 0.07 * mv + sin(_t * 1.7 + s.seed * 3.0) * 0.02
	var hit: bool = hit_secs < _hit_secs
	if stunned:
		roll += 0.22 * sin(_t * 7.0 + s.seed) + 0.18
		lean -= 0.1
	if hit:
		lean -= 0.18
		sy *= _squash
		sc *= _grow
	if k.gallop:
		lean += sin(s.ph) * 0.06 * mv
	var dr: float = 0.0
	if k.archer:
		if e.cd < 0.7 and not stunned and ddx * ddx + ddy * ddy < 560.0 * 560.0:
			dr = 6.0 * minf(1.0, 1.0 - e.cd / 0.7)
		var release: float = _t - s.loosed
		if release >= 0.0 and release < 0.24:
			dr = -maxf(0.001, 1.0 - release / 0.24)
	var v: float = s.v_col
	var cr: float = v
	var cg: float = v
	var cb: float = v
	if slowed:
		cr = v * _frost.x
		cg = v * _frost.y
		cb = v * _frost.z
	if hit:
		cr = _hit_light
		cg = _hit_light
		cb = _hit_light
	var bi: int = ELITE if e.elite else (LO if lo else HI)
	_emit_rgb(k.batches[bi], x, rise + bob * 0.35, y, s.ang, lean, roll, sc, sy, cr, cg, cb, fposmod(s.ph / TAU, 1.0), mv, dr)
	drawn += 1
	var cy_h: float = k.h * sc
	if _soft != null and progress > 0.0:
		var sx_sh: float = e.r * (_ride_shadow.x if k.gallop else _shadow)
		var sz_sh: float = e.r * (_ride_shadow.y if k.gallop else _shadow)
		var sa_sh: float = _shadow_k if progress >= 1.0 else _shadow_k * smoothstep(0.0, 1.0, progress)
		_soft.add_raw(sx_sh, 0.0, 0.0, x, 0.0, 1.0, 0.0, 1.4, 0.0, 0.0, sz_sh, y, 0.0, 0.0, 0.0, sa_sh)
	if progress > 0.0 and (e.elite or k.thief):
		var pul: float = 0.75 + 0.25 * sin(_t * 4.0 + s.seed * 5.0)
		var size: float = e.r * (_thief_glow_size if k.thief else _elite_glow_size)
		var g: float = (_thief_glow_k if k.thief else _elite_glow_k) * pul * progress
		var gc: Color = _thief_glow if k.thief else _elite_glow
		_billboard(x, cy_h * 0.55 + rise, y + e.r * 0.3, size, Color(gc.r * g, gc.g * g, gc.b * g))
	if k.gallop and mv > 0.25:
		var dx: float = cos(s.ang)
		var dz: float = -sin(s.ang)
		for j: int in 3:
			var q3: float = fposmod(_t * 1.8 + j / 3.0 + s.seed, 1.0)
			var dd: float = e.r * (1.2 + q3 * 2.4)
			var f3: float = 0.2 * (1.0 - q3) * mv
			_billboard(x - dx * dd, 3.0 + q3 * 9.0, y - dz * dd, (10.0 + q3 * 22.0) * sc,
					Color(f3 * 0.9, f3 * 0.75, f3 * 0.5))
	if stunned and _ball != null:
		for j: int in 3:
			var a: float = _t * 6.0 + j * 2.094 + s.seed
			_ball.add(x + cos(a) * e.r * 0.75, cy_h + 4.0 * sc + sin(a * 2.0) * 1.5 + rise, y + sin(a) * e.r * 0.45,
					1.6 * sc, 1.6 * sc, 1.6 * sc, a * 1.3, Color(1.0, 0.945, 0.627))
	return true


func _billboard(x: float, y: float, z: float, size: float, c: Color) -> void:
	var b: Basis = _tilt
	glow.add_basis(Basis(b.x * size, b.y, b.z * size), x, y, z, c, Color())


func _emit(b: ViewBatch, x: float, y: float, z: float, yaw: float, lean: float, roll: float, sc: float, sy: float,
		col: Color, cycle: float, mv: float, dr: float) -> void:
	_emit_rgb(b, x, y, z, yaw, lean, roll, sc, sy, col.r, col.g, col.b, cycle, mv, dr)


## Closed-form Basis(UP, yaw) * Basis(BACK, -lean) * Basis(RIGHT, roll) scaled by (sc, sc * sy, sc),
## written straight into ViewBatch without Basis/Vector3/Color allocations.
static func _emit_rgb(b: ViewBatch, x: float, y: float, z: float, yaw: float, lean: float, roll: float,
		sc: float, sy: float, cr: float, cg: float, cb: float, cycle: float, mv: float, dr: float) -> void:
	var cy: float = cos(yaw)
	var sy_a: float = sin(yaw)
	var cl: float = cos(lean)
	var sl: float = -sin(lean)
	var cr_r: float = cos(roll)
	var sr_r: float = sin(roll)
	var sys: float = sc * sy
	var b00: float = (cy * cl) * sc
	var b10: float = sl * sc
	var b20: float = (-sy_a * cl) * sc
	var b01: float = (-cy * sl * cr_r + sy_a * sr_r) * sys
	var b11: float = (cl * cr_r) * sys
	var b21: float = (sy_a * sl * cr_r + cy * sr_r) * sys
	var b02: float = (cy * sl * sr_r + sy_a * cr_r) * sc
	var b12: float = (-cl * sr_r) * sc
	var b22: float = (-sy_a * sl * sr_r + cy * cr_r) * sc
	b.add_raw(b00, b01, b02, x, b10, b11, b12, y, b20, b21, b22, z,
			cr * 0.5, cg * 0.5, cb * 0.5, 1.0, cycle, mv, dr, 0.0)


## A view-only number per foe (its spawn number hashed), in place of the browser game's random seed (0-100).
static func _seed(id: int) -> float:
	var hsh: int = (id * 2654435761 + 40503) & 0xffffffff
	hsh = ((hsh ^ (hsh >> 15)) * 2246822519) & 0xffffffff
	hsh = hsh ^ (hsh >> 13)
	return float(hsh & 0xffffff) / 16777216.0 * 100.0


## Ends the frame: foes not seen fell (a topple and a splash) or left; then the fallen are drawn.
func finish() -> void:
	if _slots.size() > _seen:
		var gone: Array[int] = []
		for id: int in _slots:
			var s: Slot = _slots[id]
			if s.frame == _frame:
				continue
			gone.append(id)
			var e: Foe = s.foe
			if e != null and e.dead and not e.gone:
				var c: Corpse = _corpses[_next_corpse % _corpses.size()]
				_next_corpse += 1
				c.on = true
				c.kind = s.kind
				c.x = e.x
				c.y = e.y
				c.ang = 0.0 if is_nan(s.ang) else s.ang
				c.t = _t
				c.sc = e.r / s.kind.base_r * s.kind.s
				c.seed = s.seed
				c.r = e.r
				c.cycle = fposmod(s.ph / TAU, 1.0)
				c.sp = minf(1.0, s.sp / 80.0)
				c.elite = e.elite
				c.side = 1.0 if fposmod(s.seed * 13.0, 1.0) > 0.5 else -1.0
				c.frost = e.statuses != null and (e.statuses.has("slow") or e.statuses.has("ice"))
				c.lo = absf(e.x - _cx) > _lod_x or absf(e.y - _cy) > _lod_y
		for id: int in gone:
			_slots.erase(id)
	var splats: int = 0
	for i: int in _corpses.size():
		var c: Corpse = _corpses[i]
		if not c.on:
			continue
		var a: float = _t - c.t
		if a > 0.5 or a < 0.0:
			c.on = false
			continue
		if _has_seen and (c.x < _sx0 or c.x > _sx1 or c.y < _sy0 or c.y > _sy1):
			continue
		if splats < 40 and _soft != null:
			var grow: float = minf(1.0, a / 0.12)
			var fade: float = 1.0 if a < 0.25 else maxf(0.0, 1.0 - (a - 0.25) / 0.25)
			var rs: float = minf(24.0, c.r * (1.5 if c.elite else 1.15)) * grow * (0.4 + 0.6 * fade)
			if rs > 0.1:
				splats += 1
				var sc_col: Color = _splash_frost if c.frost else _splash
				for j: int in 3:
					_soft.add(c.x, 1.7 + (i % 5) * 0.02, c.y, rs * 2.0, 1.0, rs * 2.0 * (0.55 + j * 0.08),
							c.seed * 6.0 + j * 1.047 + 0.3, Color(sc_col, 0.4))
		var ff: float = minf(1.0, a / _topple)
		var fall: float = (1.0 - pow(1.0 - ff, 2.0)) * 1.55
		var sc: float = c.sc
		var sink: float = 0.0
		if a > _topple:
			var q2: float = minf(1.0, (a - _topple) / _sink)
			sink = -q2 * c.kind.h * sc * 0.3
			sc *= maxf(0.01, 1.0 - q2 * q2)
		if a >= _topple + _sink:
			continue
		var cv: float = _hit_light if a < _hit_secs else 0.6
		var bi: int = ELITE if c.elite else (LO if c.lo else HI)
		_emit_rgb(c.kind.batches[bi], c.x, sink + sin(ff * PI) * 3.0, c.y, c.ang, -fall, c.side * 0.25 * ff, sc, 1.0,
				cv, cv, cv * (1.4 if c.frost else 1.0), c.cycle, c.sp * (1.0 - ff), 0.0)
		fallen += 1
	for kv: Variant in kinds:
		var k: Kind = kinds[kv]
		for bb: ViewBatch in k.batches:
			bb.end()
	glow.end()


## One copy of each kind's models and a glow (the warm-up behind the lobby compiles their shaders); off: none.
## outlined: with their ink outlines, which have a shader of their own.
func warm(on: bool, outlined: bool = true) -> void:
	var x: float = -200.0
	for kv: Variant in kinds:
		var k: Kind = kinds[kv]
		for i: int in k.mats.size():
			k.mats[i].next_pass = k.inks[i] if _ink_w > 0.0 and (outlined or not on) else null
		for bb: ViewBatch in k.batches:
			bb.begin()
			if on:
				_emit(bb, x, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, Color.WHITE, 0.0, 0.0, 0.0)
				x += 20.0
			bb.end()
	glow.begin()
	if on:
		glow.add(0.0, 30.0, 0.0, 20.0, 1.0, 20.0, 0.0, Color(0.2, 0.2, 0.2))
	glow.end()
