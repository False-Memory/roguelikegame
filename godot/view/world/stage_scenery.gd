class_name StageScenery
extends Node3D
## The stage's scenery as the browser game builds it (src/view3d/world/r3terrain.js, r3world.js): the solids and
## breakables of the fight's terrain, their shadows on the ground, and between them the plants, stones and boards one
## walks through (StageDress). The models are art/world/<stage>-<type>.res, the browser game's own shapes and colours
## (tools/world_models.cjs, tools/world_models.gd), with their numbers in data/view/scenery.json. One MultiMesh per
## type and one shader for all; a type without a model is a plain cylinder or box. It reads the fight and never writes
## to it.

const PATH: String = "res://data/view/scenery.json"
const MODEL: String = "res://art/world/s%d-%s.res"
## The lamps the ground is lit by at a time: the nearest to the hero (r3world.js r3wPoolN).
const LAMPS: int = 8
## The box the engine is told of for everything whose shader moves it (a shadow falls outside its model's own box).
const EVERYWHERE: AABB = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
const STRUCK: float = 0.32
const BITS: int = 128
## Numbers kept for each piece of debris: x y z, speed, turn, its speed, size, life, age.
const BN: int = 15
const PUFFS: int = 48
## Numbers kept for each puff of dust or flash: x y z, its rise, size, life, age, 1 for a flash.
const PN: int = 8

## The models' shader: the stage's light in the browser game's three steps (r3core.js r3Ramp, a MeshToonMaterial), its
## sway, flutter and flames (r3world.js r3wVertPatch), and its thinning out in a 4 x 4 pattern near the hero
## (r3wFragPatch). A point's COLOR is its encoded sRGB colour and, in its alpha, what it does: (glow + 1) / 3, where
## glow -1 is a leaf that flutters, 0 lit, 1 glowing, over 1 a flame, and alpha 1 the ink outline.
## INSTANCE_CUSTOM.x is the copy's tint: its colour is multiplied by it. prop: sway, height, and the hero's distances
## at which the copy is thinnest and whole.
const SHADER: String = """shader_type spatial;
render_mode unshaded;
uniform vec4 prop = vec4(0.0, 100.0, 0.0, 1.0);
uniform vec2 focus;
%s
const float BAYER[16] = float[](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
varying vec3 v_col;
varying vec3 v_n;
varying float v_glow;
varying float v_ink;
varying float v_whole;
void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	vec3 p = VERTEX;
	float g = COLOR.a * 3.0 - 1.0;
	v_ink = step(1.95, g);
	float h = max(p.y, 0.0) / prop.y;
	float s = sin(TIME * 1.5 + at.x * 0.011 + at.z * 0.007) + 0.45 * sin(TIME * 2.6 + at.z * 0.019 + at.x * 0.005);
	VERTEX.xz += vec2(1.0, 0.45) * s * prop.x * h * h;
	if (g < -0.5) {
		float f = sin(TIME * 3.7 + p.x * 0.09 + p.z * 0.07 + at.x * 0.013);
		VERTEX += vec3(f * 1.8, f * 1.1, cos(TIME * 3.1 + p.y * 0.05 + at.z * 0.011) * 1.5);
	} else if (g > 1.05 && v_ink < 0.5) {
		float y = max(p.y - 62.0, 0.0) / 30.0;
		VERTEX.x += sin(TIME * 11.0 + p.y * 0.3 + at.x) * 2.5 * y;
		VERTEX.z += cos(TIME * 8.3 + p.y * 0.2 + at.z) * 2.0 * y;
		VERTEX.y += (p.y - 62.0) * 0.14 * sin(TIME * 9.7 + at.z * 0.1 + at.x * 0.07);
	}
	v_glow = clamp(g, 0.0, 1.0);
	v_col = l_lin(COLOR.rgb) * INSTANCE_CUSTOM.x;
	mat3 m = mat3(MODEL_MATRIX);
	v_n = m * (NORMAL / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])));
	vec2 d = (at.xz - focus - vec2(0.0, prop.y * 0.33)) * vec2(1.0, 0.8);
	v_whole = 0.2 + 0.8 * smoothstep(prop.z, prop.w, length(d));
}
void fragment() {
	if (v_whole < 0.995) {
		ivec2 q = ivec2(mod(FRAGCOORD.xy, 4.0));
		if (v_whole * 16.0 < BAYER[q.x + q.y * 4] + 0.5) {
			discard;
		}
	}
	vec3 n = normalize(v_n);
	float d = dot(n, l_sun_dir);
	float ramp = d < -0.3333 ? 0.2745 : (d < 0.3333 ? 0.5882 : 1.0);
	vec3 lit = v_col * (mix(l_ground, l_sky, 0.5 * n.y + 0.5) + l_sun * ramp);
	vec3 hdr = v_ink > 0.5 ? v_col : mix(lit, v_col * 1.25, v_glow);
	ALBEDO = l_finish(hdr, -VERTEX.z);
}
"""


## One type of thing: its model, its batch, its shadow's batch (null: none) and its numbers.
class Kind:
	var type: String = ""
	var mat: ShaderMaterial = null
	var batch: ViewBatch = null
	var shade: ViewBatch = null
	## Its lamp (x, y, z, strength) and the halos round its lights ([x, y, z, size, strength] each).
	var light: PackedFloat32Array = PackedFloat32Array()
	var glows: Array[PackedFloat32Array] = []
	var bits: PackedColorArray = PackedColorArray([Color("#4d5d5a"), Color("#4d5d5a")])


## The stage's solids and breakables, and what one walks through: type -> Kind. plain: ":cyl" and ":box".
var kinds: Dictionary[String, Kind] = {}
var dress: Dictionary[String, Kind] = {}
var plain: Dictionary[String, Kind] = {}
## The materials LookShader lights, for the stage's light and fog (WorldView.look_mats).
var mats: Array[ShaderMaterial] = []
var stage: int = -1
var shown_solids: int = 0
var shown_breaks: int = 0
var shown_dress: int = 0
## The lamps near the hero (x, height, z, strength with its flicker) for the ground's shader, and their colour.
var lamps: PackedVector4Array = PackedVector4Array()
var lamp_col: Color = Color.WHITE

static var _shader: Shader = null
var _ground: ShaderMaterial
var _tiles: Dictionary[Vector2i, StageDress] = {}
var _window: Rect2i = Rect2i()
## How far, and which way, a thing one unit high throws its shadow.
var _throw: Vector2 = Vector2.ZERO
var _bit_mat: ShaderMaterial
var _bits: ViewBatch
var _flames: ViewBatch
var _bit: PackedFloat32Array = PackedFloat32Array()
var _bit_col: PackedColorArray = PackedColorArray()
var _bit_next: int = 0
var _puff: PackedFloat32Array = PackedFloat32Array()
var _puff_next: int = 0
var _dust: Color = Color("#b8a88a")
var _spark: Color = Color("#ffae54")
## Of each breakable that was struck: the step whose chips have flown.
var _chipped: Dictionary[int, int] = {}
var _rng: RandomNumberGenerator = RandomNumberGenerator.new()
var _near: Array[Vector4] = []
var _near_d: PackedFloat32Array = PackedFloat32Array()


## ground_shade: the ground's material as the shadows lie on it (WorldView: its shader with shade on).
func _init(ground_shade: ShaderMaterial) -> void:
	name = "Scenery"
	_ground = ground_shade
	_rng.seed = 11
	lamps.resize(LAMPS)
	for shape: String in [":cyl", ":box"]:
		var k: Kind = Kind.new()
		k.type = shape
		_dress_kind(k, _plain_mesh(shape == ":box"), Vector4(0.0, 1.0, 0.0, 1.0), true)
		plain[shape] = k
	_bit_mat = material()
	mats.append(_bit_mat)
	_bits = ViewBatch.new(self, _bit_mesh(), _bit_mat, 32, true)
	_bits.limit = BITS
	_bit.resize(BITS * BN)
	_bit_col.resize(BITS)
	_puff.resize(PUFFS * PN)
	var cone: CylinderMesh = CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 1.0
	cone.height = 1.0
	cone.radial_segments = 5
	cone.rings = 0
	cone.cap_bottom = false
	_flames = ViewBatch.new(self, cone, ViewShade.additive(), 16)


static func shader() -> Shader:
	if _shader == null:
		_shader = Shader.new()
		_shader.code = SHADER % LookShader.CHUNK
	return _shader


static func material() -> ShaderMaterial:
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = shader()
	return m


## The model of a stage's type, or null.
static func model(of_stage: int, type: String) -> Mesh:
	var path: String = MODEL % [of_stage + 1, type]
	return load(path) as Mesh if ResourceLoader.exists(path) else null


## The stage's numbers (an Ascent's stages past the last have the last one's look, as StageLook.of).
static func numbers(of_stage: int) -> Dictionary:
	var all: Array = ViewData.list(ViewData.read(PATH), "stages")
	if all.is_empty():
		return {}
	var v: Variant = all[clampi(of_stage, 0, all.size() - 1)]
	return v if v is Dictionary else {}


## Puts up the stage's models (the ones before go). The caller lights the new materials (mats). sun: where it shines from.
func set_stage(to: int, sun: Vector3 = Vector3.UP) -> void:
	reset()
	_throw = -Vector2(sun.x, sun.z) / maxf(sun.y, 0.1)
	if to == stage:
		return
	stage = to
	for of: Dictionary[String, Kind] in [kinds, dress]:
		for type: String in of:
			var k: Kind = of[type]
			mats.erase(k.mat)
			k.batch.node.queue_free()
			if k.shade != null:
				k.shade.node.queue_free()
		of.clear()
	var last: int = maxi(ViewData.list(ViewData.read(PATH), "stages").size() - 1, 0)
	var st: Dictionary = numbers(to)
	for part: String in ["types", "dress"]:
		var d: Dictionary = ViewData.part(st, part)
		for type: String in d:
			var mesh: Mesh = model(mini(to, last), type)
			if mesh != null:
				(kinds if part == "types" else dress)[type] = _kind(type, d[type] as Dictionary, mesh, part == "types")
	var l: Dictionary = ViewData.part(st, "lamp")
	lamp_col = ViewData.col(l, "col", Color.WHITE)
	var dust: Array = ViewData.list(st, "dust")
	if dust.size() == 2:
		_dust = ViewData.to_col(dust[0], _dust)
		_spark = ViewData.to_col(dust[1], _spark)


## A new fight: nothing of the last one's is left lying.
func reset() -> void:
	_window = Rect2i()
	_tiles.clear()
	_bit.fill(0.0)
	_puff.fill(0.0)
	_chipped.clear()


# The browser game gives four of a stage's eight types a shadow, to save draw calls; here a shadow is a cheap flat copy,
# so all have one (stands: a solid or a breakable).
func _kind(type: String, d: Dictionary, mesh: Mesh, stands: bool) -> Kind:
	var k: Kind = Kind.new()
	k.type = type
	var fade: Array = ViewData.list(d, "fade")
	var from: float = ViewData.to_num(fade[0], 0.0) if fade.size() == 2 else 0.0
	var to: float = ViewData.to_num(fade[1], 1.0) if fade.size() == 2 else 1.0
	_dress_kind(k, mesh, Vector4(ViewData.num(d, "sway", 0.0), ViewData.num(d, "h", 100.0), from, to), stands or d.has("shadow"))
	k.light = _floats(ViewData.list(d, "light"))
	for g: Variant in ViewData.list(d, "glows"):
		k.glows.append(_floats(g as Array))
	var bits: Array = ViewData.list(d, "bits")
	for i: int in mini(bits.size(), 2):
		k.bits[i] = ViewData.to_col(bits[i], k.bits[i])
	return k


func _dress_kind(k: Kind, mesh: Mesh, prop: Vector4, shaded: bool) -> void:
	k.mat = material()
	k.mat.set_shader_parameter("prop", prop)
	mats.append(k.mat)
	k.batch = ViewBatch.new(self, mesh, k.mat, 8, true)
	if shaded:
		k.shade = ViewBatch.new(self, mesh, _ground, 8)
		k.shade.mm.custom_aabb = EVERYWHERE


static func _floats(a: Array) -> PackedFloat32Array:
	var out: PackedFloat32Array = PackedFloat32Array()
	for v: Variant in a:
		out.append(ViewData.to_num(v, 0.0))
	return out


## Draws the terrain, the stage's plants and stones round the camera, the debris and the burning pools. t, dt: the
## picture's clock (it runs on while a card is chosen).
func draw(f: Fight, h: FightHero, cam_x: float, cam_y: float, dist: float, aspect: float, t: float, dt: float, art: ArtDraw,
		fog: Vector2, eye: Vector3) -> void:
	for of: Dictionary[String, Kind] in [kinds, plain]:
		for type: String in of:
			of[type].batch.begin()
			if of[type].shade != null:
				of[type].shade.begin()
	shown_solids = 0
	shown_breaks = 0
	_near.clear()
	_near_d.clear()
	if f.terrain.on:
		_terrain(f, h, cam_x, cam_y, dist, aspect, t, art, fog, eye)
	for of: Dictionary[String, Kind] in [kinds, plain]:
		for type: String in of:
			of[type].batch.end()
			if of[type].shade != null:
				of[type].shade.end()
	_pools(f, t, art)
	_step_bits(dt)
	_step_puffs(dt, art)
	_light(h, t)
	_place_dress(cam_x, cam_y, dist, aspect)
	var at: Vector2 = Vector2(h.x, h.y)
	for m: ShaderMaterial in mats:
		m.set_shader_parameter("focus", at)


# r3terSolids, r3terBreaks: what stands in or near the picture (r3terView's box, tall things below its lower edge too).
func _terrain(f: Fight, h: FightHero, cx: float, cy: float, dist: float, aspect: float, t: float, art: ArtDraw,
		fog: Vector2, eye: Vector3) -> void:
	var hx: float = 1.45 * dist * tan(deg_to_rad(WorldView.FOV * 0.5)) * aspect + 180.0
	var y0: float = cy - 0.75 * dist - 380.0
	var y1: float = cy + 0.42 * dist + 200.0
	for s: Terrain.Solid in f.terrain.solids:
		if s.shattered:
			continue
		# Drawn when its foot or the tip of its shadow is near the picture, so that no long shadow comes and goes in it.
		var tip: Vector2 = Vector2(s.x, s.y) + _throw * s.h
		if maxf(s.x, tip.x) < cx - hx or minf(s.x, tip.x) > cx + hx or maxf(s.y, tip.y) < y0 or minf(s.y, tip.y) > y1:
			continue
		shown_solids += 1
		var tint: float = _tint(s.x, s.y)
		var k: Kind = kinds.get(s.type, null)
		var turn: Basis = Basis(Vector3.UP, s.yaw)
		if k == null:
			# A plain shape as large as the solid (one unit is its radius, or half its length and depth).
			k = plain[":box"] if s.shape == 1 else plain[":cyl"]
			turn = turn.scaled_local(Vector3(s.hw, s.h, s.hh) if s.shape == 1 and absf(sin(s.rot)) < 0.5
					else (Vector3(s.hh, s.h, s.hw) if s.shape == 1 else Vector3(s.r, s.h, s.r)))
		k.batch.add_basis(turn, s.x, 0.0, s.y, Color.WHITE, Color(tint, 0.0, 0.0, 0.0))
		if k.shade != null:
			k.shade.add_basis(turn, s.x, 0.0, s.y, Color.WHITE, Color())
		if k.light.size() == 4:
			var at: Vector3 = turn * Vector3(k.light[0], k.light[1], k.light[2])
			_lamp(h, Vector4(s.x + at.x, at.y, s.y + at.z, k.light[3]))
		_halos(k, turn, s.x, s.y, t, art, fog, eye)
	for b: Terrain.Breakable in f.terrain.breaks:
		if b.dead or absf(b.x - cx) > hx or b.y < y0 or b.y > y1:
			continue
		shown_breaks += 1
		var tint: float = _tint(b.x, b.y) * (0.78 + 0.22 * clampf(b.hp / maxf(b.max_hp, 0.001), 0.0, 1.0))
		var k: Kind = kinds.get(b.type, null)
		var turn: Basis = Basis(Vector3.UP, float(b.id % 16) * 0.39)
		if k != null:
			_halos(k, turn, b.x, b.y, t, art, fog, eye)
		var since: float = float(f.steps - b.hit_step) * f.dt if b.hit_step >= 0 else INF
		if since < STRUCK:
			# Struck: it squashes, wobbles and flashes, and two chips fly.
			if _chipped.get(b.id, -1) != b.hit_step:
				_chipped[b.id] = b.hit_step
				burst(b.type, b.x, b.y, b.r, b.h, 2, 0.4)
			var u: float = 1.0 - since / STRUCK
			var w: float = sin(since * 48.0) * u
			turn = turn * Basis(Vector3.BACK, w * 0.16) * Basis.from_scale(Vector3(1.0 + 0.16 * u, 1.0 - 0.18 * u + 0.06 * w, 1.0 + 0.16 * u))
			tint *= 1.0 + 1.4 * u * u
		if k == null:
			k = plain[":cyl"]
			turn = turn.scaled_local(Vector3(b.r, b.h, b.r))
		k.batch.add_basis(turn, b.x, 0.0, b.y, Color.WHITE, Color(tint, 0.0, 0.0, 0.0))
		if k.shade != null:
			k.shade.add_basis(turn, b.x, 0.0, b.y, Color.WHITE, Color())


## Each copy a little lighter or darker than the next, by its place.
static func _tint(x: float, y: float) -> float:
	return 0.9 + 0.16 * fposmod(x * 0.37 + y * 0.71, 1.0)


# r3wGlowMesh: the halo of a lamp's light, flickering, gone in the fog.
func _halos(k: Kind, turn: Basis, x: float, z: float, t: float, art: ArtDraw, fog: Vector2, eye: Vector3) -> void:
	for g: PackedFloat32Array in k.glows:
		var p: Vector3 = Vector3(x, 0.0, z) + turn * Vector3(g[0], g[1], g[2])
		var ph: float = fposmod(p.x * 0.37 + p.z * 0.71, 7.0)
		var fl: float = 0.86 + 0.14 * sin(t * 7.3 + ph * 17.0) * sin(t * 3.1 + ph * 5.0)
		var way: Vector3 = eye - p
		var seen: float = 1.0 - smoothstep(fog.x, fog.y, way.length())
		p += way.normalized() * minf(g[3] * 0.05, 12.0)
		art.halo(p.x, p.y, p.z, g[3] * fl, lamp_col, 0.6 * g[4] * fl * seen)


# Keeps the lamps nearest to a little in front of the hero, in order.
func _lamp(h: FightHero, l: Vector4) -> void:
	var d: float = Vector2(l.x - h.x, l.z - h.y - 60.0).length()
	var i: int = _near.size()
	while i > 0 and _near_d[i - 1] > d:
		i -= 1
	if i <= LAMPS:
		_near.insert(i, l)
		_near_d.insert(i, d)
		if _near.size() > LAMPS + 1:
			_near.resize(LAMPS + 1)
			_near_d.resize(LAMPS + 1)


# r3wLights: each lamp fades as it nears the distance at which another takes its place, so that none pops.
func _light(_h: FightHero, t: float) -> void:
	var cut: float = _near_d[LAMPS] if _near.size() > LAMPS else 1.0e6
	for i: int in LAMPS:
		if i >= _near.size():
			lamps[i] = Vector4(0.0, 1.0, 0.0, 0.0)
			continue
		var l: Vector4 = _near[i]
		var ph: float = l.x * 0.013 + l.z * 0.007
		var fl: float = 0.93 + 0.07 * sin(t * 7.3 + ph) * sin(t * 2.9 + ph * 0.7)
		lamps[i] = Vector4(l.x, l.y, l.z, l.w * fl * clampf((cut - _near_d[i]) / 200.0, 0.0, 1.0))


# r3terStepPools: burning oil, a glow on the ground and eight tongues of flame.
func _pools(f: Fight, t: float, art: ArtDraw) -> void:
	_flames.begin()
	if f.terrain.on:
		for q: Terrain.Pool in f.terrain.pools:
			if q.t <= 0.0:
				continue
			var a: float = minf(1.0, q.t * 2.0)
			var fl: float = 0.85 + 0.15 * sin(t * 13.0 + q.x)
			art.glow_flat(ArtDraw.A, q.x, q.y, 1.2, q.r * 1.45 * a, Color("#ff8a3a"), 0.55 * a * fl)
			for m: int in 8:
				var ang: float = m * 2.399 + q.x * 0.01
				var d: float = q.r * (0.15 + 0.75 * fposmod(m * 0.618, 1.0))
				var tall: float = maxf(1.0, (26.0 + 18.0 * sin(t * 9.0 + m * 1.7 + q.y)) * a * fl)
				var w: float = (6.0 + 3.0 * fposmod(m * 0.37, 1.0)) * a
				_flames.add(q.x + cos(ang) * d, tall * 0.5, q.y + sin(ang) * d * 0.9, w, tall, w, 0.0, Color("#c8561e"))
	_flames.end()


## Something broke or was struck: it throws pieces of itself (r3terBurst). power: 1 a breakable, 1.6 a shattered solid,
## 0.4 a chip. dust: how many puffs rise; flash: how large a flash, in its radii (0: none), in the lamps' colour if lit.
func burst(type: String, x: float, z: float, r: float, tall: float, n: int, power: float, dust: int = 0,
		flash: float = 0.0, lit: bool = false) -> void:
	var k: Kind = kinds.get(type, null)
	var cols: PackedColorArray = k.bits if k != null else plain[":cyl"].bits
	var h: float = minf(tall, 90.0 if power > 1.0 else 50.0)
	for i: int in n:
		var o: int = _bit_next * BN
		var a: float = _rng.randf() * TAU
		var sp: float = (50.0 + _rng.randf() * 120.0) * power
		_bit[o] = x + cos(a) * r * 0.4
		_bit[o + 1] = h * (0.25 + _rng.randf() * 0.6)
		_bit[o + 2] = z + sin(a) * r * 0.4
		_bit[o + 3] = cos(a) * sp
		_bit[o + 4] = (140.0 + _rng.randf() * 200.0) * minf(1.3, power)
		_bit[o + 5] = sin(a) * sp
		for j: int in 3:
			_bit[o + 6 + j] = _rng.randf() * 6.0
			_bit[o + 9 + j] = (_rng.randf() - 0.5) * 16.0
		_bit[o + 12] = 4.0 + _rng.randf() * 9.0 if power > 1.0 else (1.6 + _rng.randf() * 1.8 if power < 0.5
				else 3.4 + _rng.randf() * 4.6)
		_bit[o + 13] = 0.45 if power < 0.5 else 0.9 + _rng.randf() * 0.5
		_bit[o + 14] = 0.0
		_bit_col[_bit_next] = cols[1 if i % 3 == 2 else 0]
		_bit_next = (_bit_next + 1) % BITS
	for i: int in dust:
		var a: float = float(i) / dust * TAU + _rng.randf()
		var d: float = r * (0.3 + _rng.randf() * 0.7)
		_add_puff(x + cos(a) * d, 4.0 + _rng.randf() * 8.0, z + sin(a) * d, 12.0 + _rng.randf() * 20.0,
				r * (0.9 if power > 1.0 else 0.95) * (0.7 + _rng.randf() * 0.6), 0.7 + _rng.randf() * 0.4,
				0.0 if power > 1.0 else 1.0)
	if flash > 0.0:
		_add_puff(x, minf(60.0, tall * 0.5), z, 0.0, r * flash, 0.36, 3.0 if lit else 2.0)


# what: 0 dust, 1 pale dust, 2 a flash, 3 a flash in the lamps' colour.
func _add_puff(x: float, y: float, z: float, up: float, size: float, life: float, what: float) -> void:
	var o: int = _puff_next * PN
	_puff_next = (_puff_next + 1) % PUFFS
	var row: PackedFloat32Array = PackedFloat32Array([x, y, z, up, size, life, 0.0, what])
	for i: int in PN:
		_puff[o + i] = row[i]


# r3terStepFx: the dust rises, swells and thins away; the flash widens as it fades.
func _step_puffs(dt: float, art: ArtDraw) -> void:
	var d: float = clampf(dt, 0.0, 0.05)
	for i: int in PUFFS:
		var o: int = i * PN
		var life: float = _puff[o + 5]
		if _puff[o + 6] >= life:
			continue
		_puff[o + 6] += d
		var u: float = minf(_puff[o + 6] / life, 1.0)
		var what: float = _puff[o + 7]
		if what > 1.5:
			art.halo(_puff[o], _puff[o + 1], _puff[o + 2], _puff[o + 4] * (1.0 + u * 1.4), _spark if what > 2.5 else Color("#fff0d0"),
					(1.0 - u) * (1.0 - u))
		else:
			_puff[o + 1] += _puff[o + 3] * d
			var k: float = _puff[o + 4] * (0.5 + u * 0.9) * minf(1.0, (1.0 - u) * 3.0)
			art.smoke_at(_puff[o], _puff[o + 1], _puff[o + 2], k * 2.4, _dust.lerp(Color.WHITE, 0.45) if what > 0.5 else _dust, 0.84)


# r3terStepFx: the pieces fall, bounce, tumble and shrink away.
func _step_bits(dt: float) -> void:
	_bits.begin()
	var d: float = clampf(dt, 0.0, 0.05)
	for i: int in BITS:
		var o: int = i * BN
		var life: float = _bit[o + 13]
		if _bit[o + 14] >= life:
			continue
		_bit[o + 14] += d
		var size: float = _bit[o + 12]
		_bit[o + 4] -= 760.0 * d
		for j: int in 3:
			_bit[o + j] += _bit[o + 3 + j] * d
		if _bit[o + 1] < size * 0.6:
			_bit[o + 1] = size * 0.6
			if _bit[o + 4] < 0.0:
				_bit[o + 4] *= -0.32
			_bit[o + 3] *= 0.55
			_bit[o + 5] *= 0.55
			_bit[o + 9] *= 0.6
			_bit[o + 11] *= 0.6
		for j: int in 3:
			_bit[o + 6 + j] += _bit[o + 9 + j] * d
		var k: float = size * clampf((life - _bit[o + 14]) / 0.25, 0.0, 1.0)
		if k > 0.0:
			_bits.add_basis(Basis.from_euler(Vector3(_bit[o + 6], _bit[o + 7], _bit[o + 8])).scaled_local(Vector3(1.3, 0.7, 1.0) * k),
					_bit[o], _bit[o + 1], _bit[o + 2], _bit_col[i], Color(1.0, 0.0, 0.0, 0.0))
	_bits.end()


# The plants and stones of the tiles round the picture (r3wRebuild): laid out again only when another tile comes near.
func _place_dress(cx: float, cy: float, dist: float, aspect: float) -> void:
	if dress.is_empty():
		return
	var hx: float = 1.45 * dist * tan(deg_to_rad(WorldView.FOV * 0.5)) * aspect + 60.0
	var from: Vector2i = Vector2i(ceili((cx - hx - 700.0) / StageDress.TILE), ceili((cy - 0.7 * dist - 960.0) / StageDress.TILE))
	var to: Vector2i = Vector2i(floori((cx + hx + 400.0) / StageDress.TILE), floori((cy + 0.38 * dist + 600.0) / StageDress.TILE))
	var window: Rect2i = Rect2i(from, to - from + Vector2i.ONE)
	if window == _window:
		return
	_window = window
	for type: String in dress:
		dress[type].batch.begin()
		if dress[type].shade != null:
			dress[type].shade.begin()
	if _tiles.size() > 200:
		_tiles.clear()
	shown_dress = 0
	for tj: int in range(from.y, to.y + 1):
		for ti: int in range(from.x, to.x + 1):
			var key: Vector2i = Vector2i(ti, tj)
			var tile: StageDress = _tiles.get(key, null)
			if tile == null:
				tile = StageDress.new(stage, ti, tj)
				_tiles[key] = tile
			for type: String in tile.things:
				var k: Kind = dress.get(type, null)
				if k != null:
					_lay(k, tile.things[type])
	for type: String in dress:
		shown_dress += dress[type].batch.n
		dress[type].batch.end()
		if dress[type].shade != null:
			dress[type].shade.end()


func _lay(k: Kind, a: PackedFloat32Array) -> void:
	for o: int in range(0, a.size(), StageDress.NUMS):
		var b: Basis = Basis(Vector3.UP, a[o + 2]).scaled_local(Vector3(a[o + 3], a[o + 4], a[o + 3]))
		k.batch.add_basis(b, a[o], 0.0, a[o + 1], Color.WHITE, Color(a[o + 5], 0.0, 0.0, 0.0))
		if k.shade != null:
			k.shade.add_basis(b, a[o], 0.0, a[o + 1], Color.WHITE, Color())


## Draws one of the stage's models, a plain shape, a shadow of each and a flame, so that their shaders are compiled
## before a fight (WorldView.WARM).
func warm(models: bool, shadows: bool) -> void:
	var some: Array[Kind] = [plain[":cyl"]]
	if not kinds.is_empty():
		some.append(kinds.values()[0] as Kind)
	for k: Kind in some:
		_warm_one(k.batch, models)
		_warm_one(k.shade, shadows)
	_warm_one(_flames, models)


static func _warm_one(b: ViewBatch, yes: bool) -> void:
	b.begin()
	if yes:
		b.add_basis(Basis.from_scale(Vector3(20.0, 30.0, 20.0) if b.mm.mesh.get_aabb().size.y < 3.0 else Vector3.ONE), 120.0, 0.0, 0.0,
				Color.WHITE, Color(1.0, 0.0, 0.0, 0.0))
	b.end()


# The plain shapes: a cylinder one unit in radius and one high, a box two units long and deep.
static func _plain_mesh(boxed: bool) -> ArrayMesh:
	var pm: PrimitiveMesh = null
	if boxed:
		var bm: BoxMesh = BoxMesh.new()
		bm.size = Vector3(2.0, 1.0, 2.0)
		pm = bm
	else:
		var cm: CylinderMesh = CylinderMesh.new()
		cm.top_radius = 1.0
		cm.bottom_radius = 1.0
		cm.height = 1.0
		cm.radial_segments = 10
		cm.rings = 0
		pm = cm
	return _painted(pm, Color("#7a756b") if not boxed else Color("#6b543d"), 0.5)


# A piece of debris: a small ball of twenty faces, coloured by its copy.
static func _bit_mesh() -> ArrayMesh:
	var sm: SphereMesh = SphereMesh.new()
	sm.radius = 1.0
	sm.height = 2.0
	sm.radial_segments = 5
	sm.rings = 2
	return _painted(sm, Color.WHITE, 0.0)


# The shape in one colour, coded as the models are (alpha 1/3: lit), lifted by up.
static func _painted(pm: PrimitiveMesh, c: Color, up: float) -> ArrayMesh:
	var arr: Array = pm.get_mesh_arrays()
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var col: PackedColorArray = PackedColorArray()
	for i: int in v.size():
		v[i].y += up
		col.append(Color(c, 1.0 / 3.0))
	var out: Array = []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = v
	out[Mesh.ARRAY_NORMAL] = arr[Mesh.ARRAY_NORMAL]
	out[Mesh.ARRAY_COLOR] = col
	out[Mesh.ARRAY_INDEX] = arr[Mesh.ARRAY_INDEX]
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, out)
	return m
