class_name HeldDraw
extends Node3D
## The weapons that circle the hero, drawn in 3D as the browser game's r3held.js does: the flying swords (Spirit
## Swords, gold once awakened, and Myriad Swords' spirit swords), the meteor hammers on their chains (Meteor Hammer,
## fiery once awakened, and Iron Tempest's), the blade rings (Storm of Knives awakened, Iron Tempest) with the
## tempest's wind, the Vermilion Bird and the shadow clones (Shadow Clone, Eclipse). It reads the hero's weapon
## state and never writes it, and it uses no fight randomness. The swords and hammers are WeaponModels' (the shapes it
## builds itself, r3mSwordGeo and its kin, stand in where a model is missing). The awakened weapons have their painted
## silk, wind, fire and shadow (r3mPennant, r3mSquall, r3mComet, r3mMantle: _pennant and its kin, in ink rows).
## Colours and sizes: data/view/effects.json "held".

## Points kept in a trail and how often one is taken (seconds), r3mTrN and r3mTrStep.
const TR_N: int = 14
const TR_STEP: float = 1.0 / 45.0
## Points in one ribbon at most (r3mSMax), and the trails: four spirit swords, four of Myriad's, four hammers,
## four of the tempest's, the bird.
const S_MAX: int = 72
const TRAILS: int = 17
const TR_SPIRIT: int = 0
const TR_MYRIAD: int = 4
const TR_HAMMER: int = 8
const TR_TEMPEST: int = 12
const TR_BIRD: int = 16

## The strokes' colours: edge, rim, body.
enum { SILK_LONG, SILK_SHORT, WIND_OUT, WIND_IN, FIRE_MID, FIRE_SIDE, CLOAK_R, CLOAK_L, HEM }
const PAINTS: Array[String] = ["clInkD", "fire2", "scarlet", "clInkD", "goldRing", "fire1", "clInkD", "clEye", "clGlowD",
	"clInkD", "ice", "jade", "scarlet", "fierySp", "fire1", "scarlet", "fire2", "scarlet", "clInkD", "clScarfD", "clInk",
	"clInkD", "orchid", "clInk", "clInkD", "clGlow", "clInk"]
## Pieces along the painted strokes (the browser game's 18, 20, 26 and 19: a frame writes every piece, and past
## these the bends look the same).
const PENNANT: int = 13
const GUST: int = 14
const COMET: int = 19
const CLOAK: int = 13
## The swords' lengths as modelled (r3mSwords worldLen).
const JADE_LEN: float = 78.0
const GOLD_LEN: float = 92.0


## Where a moving thing was, newest first (r3mMkTrail).
class Trail:
	var x: PackedFloat64Array = PackedFloat64Array()
	var z: PackedFloat64Array = PackedFloat64Array()
	var h: PackedFloat64Array = PackedFloat64Array()
	var n: int = 0
	var acc: float = 0.0
	var stamp: int = -9

	func _init() -> void:
		x.resize(14)
		z.resize(14)
		h.resize(14)


var on: bool = true
## Copies drawn last frame (all batches), for the tests and the probe.
var shown: int = 0

var sword_j: ViewBatch
var sword_g: ViewBatch
var sword_ink_j: ViewBatch
var sword_ink_g: ViewBatch
var knife: ViewBatch
var knife_ink: ViewBatch
var ham_ink: ViewBatch
var ham_ball: ViewBatch
var ham_spike: ViewBatch
var hot: ViewBatch
var link: ViewBatch
var clone: ViewBatch
var clone_rim: ViewBatch
var clone_ghost: ViewBatch
var armour: ViewBatch
var dagger: ViewBatch
var bird_body: ViewBatch
var wing_l: ViewBatch
var wing_r: ViewBatch
var shadow: ViewBatch
var glow: ViewBatch
var rib: ViewBatch
var paint: ViewBatch
## The modelled weapons (null where a model is missing) and their shells of qi, by WeaponModels' names.
var model: Dictionary[String, ViewBatch] = {}
var shell: Dictionary[String, ViewBatch] = {}
var link_hot: ViewBatch
## The materials lit by the stage (WorldView gives them its light and fog).
var look_mats: Array[ShaderMaterial] = []
var _all: Array[ViewBatch] = []

var _c: Dictionary = {}
var _p: Dictionary = {}
var _sword_s: float = 1.25
var _knife_s: float = 1.9
var _clone_s: float = 1.12
var _bird_s: float = 1.45
var _knife_ring: float = 88.0
var _tempest_ring: float = 80.0
var _tempest_wind: float = 105.0
var _sovereign_r: float = 72.0

var _trs: Array[Trail] = []
var _frame: int = 0
var _sn: int = 0
var _sx: PackedFloat64Array = PackedFloat64Array()
var _sh: PackedFloat64Array = PackedFloat64Array()
var _sz: PackedFloat64Array = PackedFloat64Array()
var _sw: PackedFloat64Array = PackedFloat64Array()
var _sk: PackedFloat64Array = PackedFloat64Array()
var _slx: PackedFloat64Array = PackedFloat64Array()
var _slz: PackedFloat64Array = PackedFloat64Array()
var _bs: Basis = Basis()
# The last ink row put down: its place, its half-width and its strength.
var _ink_at: Vector3 = Vector3.ZERO
var _ink_w: Vector3 = Vector3.ZERO
var _ink_a: float = 0.0
# Where the hammers' chains start.
var _hand: Vector3 = Vector3.ZERO
var _area: float = 1.0
var _no: Color = Color(0.0, 0.0, 0.0, 0.0)
var _warm: bool = false
# Mesh building scratch.
var _mp: PackedVector3Array = PackedVector3Array()
var _mn: PackedVector3Array = PackedVector3Array()
var _mc: PackedColorArray = PackedColorArray()


func _init(table: Dictionary) -> void:
	name = "Held"
	on = table.get("on", true) != false
	var cols: Variant = table.get("colors", {})
	if cols is Dictionary:
		var cd: Dictionary = cols
		for k: Variant in cd:
			_c[str(k)] = ViewData.col(cd, str(k), Color.MAGENTA)
	var parts: Variant = table.get("parts", {})
	if parts is Dictionary:
		var pd: Dictionary = parts
		for k: Variant in pd:
			_p[str(k)] = ViewData.col(pd, str(k), Color.MAGENTA)
	var sz: Variant = table.get("sizes", {})
	if sz is Dictionary:
		var s: Dictionary = sz
		_sword_s = ViewData.num(s, "sword", _sword_s)
		_knife_s = ViewData.num(s, "knife", _knife_s)
		_clone_s = ViewData.num(s, "clone", _clone_s)
		_bird_s = ViewData.num(s, "bird", _bird_s)
		_knife_ring = ViewData.num(s, "knife_ring", _knife_ring)
		_tempest_ring = ViewData.num(s, "tempest_ring", _tempest_ring)
		_tempest_wind = ViewData.num(s, "tempest_wind", _tempest_wind)
		_sovereign_r = ViewData.num(s, "sovereign", _sovereign_r)
	for i: int in TRAILS:
		_trs.append(Trail.new())
	_sx.resize(S_MAX)
	_sh.resize(S_MAX)
	_sz.resize(S_MAX)
	_sw.resize(S_MAX)
	_sk.resize(S_MAX)
	_slx.resize(S_MAX)
	_slz.resize(S_MAX)
	var vc: ShaderMaterial = FxShader.solid()
	# The ink outlines are the swollen shape seen from inside (side: BackSide): the same shape turned inside out.
	var lit: ShaderMaterial = FxShader.solid(FxShader.Solid.TOON)
	var jade: Dictionary = {"edge": _pc("jade_edge"), "mid": _pc("jade_mid"), "guard": _pc("jade_guard"),
		"grip": _pc("jade_grip")}
	var gold: Dictionary = {"edge": _pc("gold_edge"), "mid": _pc("gold_mid"), "guard": _pc("gold_guard"),
		"grip": _pc("gold_grip"), "jewel": _pc("gold_jewel")}
	sword_ink_j = _batch(FxShader.inside_out(_sword_geo(24.0, jade, 1.3)), vc, 6)
	sword_ink_g = _batch(FxShader.inside_out(_sword_geo(30.0, gold, 1.3)), vc, 6)
	sword_j = _batch(_sword_geo(24.0, jade, 0.0), vc, 6)
	sword_g = _batch(_sword_geo(30.0, gold, 0.0), vc, 6)
	knife_ink = _batch(FxShader.inside_out(_knife_geo(1.0)), vc, 12)
	knife = _batch(_knife_geo(0.0), vc, 12)
	_m0()
	_mput(_sph(0.99, 10, 5), Transform3D.IDENTITY, Color.WHITE, _no, false)
	_spikes(0.07)
	ham_ink = _batch(FxShader.inside_out(_m1()), vc, 6)
	_m0()
	_mput(_sph(0.9, 10, 5), Transform3D.IDENTITY, Color.WHITE, _no, false)
	ham_ball = _batch(_m1(), lit, 6)
	_m0()
	_spikes(0.0)
	ham_spike = _batch(_m1(), lit, 6)
	_m0()
	for j: int in [-1, 1]:
		_mput(_torus(0.825, 0.07, 5, 16), Transform3D.IDENTITY.translated(Vector3(0.0, j * 0.34, 0.0)), _pc("hot_ring"),
			_no, false)
		_mput(_torus(0.5, 0.078, 4, 12), Transform3D.IDENTITY.translated(Vector3(0.0, j * 0.735, 0.0)), _pc("hot_boss"),
			_no, false)
	hot = _batch(_m1(), vc, 2)
	_m0()
	_mput(_torus(3.4, 1.15, 8, 16), Transform3D.IDENTITY.rotated(Vector3.RIGHT, PI * 0.5).scaled(Vector3(1.42, 1.0, 0.85)),
		Color.WHITE, _no, false)
	var link_mesh: ArrayMesh = _m1()
	link = _batch(link_mesh, _lit_by_stage(WeaponModels.link(false)), 150)
	link_hot = _batch(link_mesh, _lit_by_stage(WeaponModels.link(true)), 150)
	for id: String in WeaponModels.SPECS:
		var body: Mesh = WeaponModels.mesh(id)
		if body != null:
			model[id] = _batch(body, _lit_by_stage(WeaponModels.body(id)), 8)
			shell[id] = _batch(WeaponModels.mesh(id, true), WeaponModels.aura(id), 8)
	var cg: ArrayMesh = _clone_geo()
	clone = _batch(cg, FxShader.veil(0.92, 2), 6)
	clone_rim = _batch(FxShader.inside_out(cg), FxShader.shell(FxShader.Shell.RIM, 3), 6)
	var gm: ShaderMaterial = FxShader.sprite(FxShader.Sprite.OUTER, false, 2)
	gm.set_shader_parameter("col", Color(1.0, 1.0, 1.0, 0.26))
	clone_ghost = _batch(cg, gm, 6)
	armour = _batch(_armour_geo(), vc, 6)
	dagger = _batch(_dagger_geo(), vc, 6)
	bird_body = _batch(FxShader.both_sides(_bird_geo()), vc, 1)
	wing_l = _batch(FxShader.both_sides(_wing_geo(1.0)), vc, 1)
	wing_r = _batch(FxShader.both_sides(_wing_geo(-1.0)), vc, 1)
	var quad: ArrayMesh = ZoneDraw._quad(0.5)
	shadow = _batch(quad, FxShader.sprite(FxShader.Sprite.DISC, false, 2), 40)
	glow = _batch(quad, FxShader.sprite(FxShader.Sprite.HALO, true, 6), 96)
	rib = _batch(quad, FxShader.sprite(FxShader.Sprite.RIB, true, 6), 3200)
	var pm: ShaderMaterial = FxShader.sprite(FxShader.Sprite.PAINT, false, 4)
	var pal: PackedVector3Array = PackedVector3Array()
	for k: String in PAINTS:
		pal.append(LookShader.v(_col(k).srgb_to_linear()))
	pm.set_shader_parameter("pal", pal)
	paint = _batch(_paint_mesh(), pm, 1600)
	var big: AABB = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
	for b: ViewBatch in _all:
		b.mm.custom_aabb = big


func _batch(mesh: Mesh, mat: ShaderMaterial, lim: int) -> ViewBatch:
	var b: ViewBatch = ViewBatch.new(self, mesh, mat, mini(lim, 64), false)
	b.limit = lim
	_all.append(b)
	return b


func _lit_by_stage(m: ShaderMaterial) -> ShaderMaterial:
	look_mats.append(m)
	return m


# A piece of a stroke: two rows of four points (UV: along, which point).
static func _paint_mesh() -> ArrayMesh:
	var v: PackedVector3Array = PackedVector3Array()
	var uv: PackedVector2Array = PackedVector2Array()
	var idx: PackedInt32Array = PackedInt32Array()
	for u: int in 2:
		for row: int in 4:
			v.append(Vector3.ZERO)
			uv.append(Vector2(u, row))
	for j: int in 3:
		idx.append_array(PackedInt32Array([j, j + 4, j + 1, j + 1, j + 4, j + 5]))
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_INDEX] = idx
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


func _col(k: String) -> Color:
	return _c.get(k, Color.MAGENTA)


func _pc(k: String) -> Color:
	return _p.get(k, Color.MAGENTA)


## Colour c made k times as strong as three.js does it (in linear light).
static func _lin(c: Color, k: float) -> Color:
	var l: Color = c.srgb_to_linear()
	return Color(l.r * k, l.g * k, l.b * k, 1.0).linear_to_srgb()


# Colour c at strength k for a shell of qi: the browser game's own shader writes it unencoded.
static func _raw(c: Color, k: float) -> Color:
	var l: Color = c.srgb_to_linear()
	return Color(l.r * k, l.g * k, l.b * k)


# ---------- the frame (r3mFrame) ----------

## Draws hero h's held weapons at fight time t; dt: the fight time since the last frame (the trails' clock); hand:
## the model's right hand (ZERO: none), where the hammers' chains start.
func draw(h: FightHero, dt: float, t: float, hand: Vector3 = Vector3.ZERO) -> void:
	if _warm:
		return
	_frame += 1
	for b: ViewBatch in _all:
		b.begin()
	if on and h != null and h.armory != null:
		_hand = Vector3(hand.x, clampf(hand.y, 8.0, 90.0), hand.z) if hand != Vector3.ZERO else Vector3(h.x, 34.0, h.y)
		_frame_of(h, dt, t)
	shown = 0
	for b: ViewBatch in _all:
		shown += b.n
		b.end()


func _frame_of(h: FightHero, dt: float, t: float) -> void:
	var arm: Armory = h.armory
	var area: float = h.stats.get_stat("area") if h.stats != null else 1.0
	if area <= 0.0:
		area = 1.0
	_area = area
	var w: WeaponState = null
	if Wielded.has(arm, "spirit"):
		w = h.ws.get("spirit")
		if w != null:
			_swords(h, w.orbs, Wielded.awake(arm, "spirit"), TR_SPIRIT, dt, t, area)
	if arm.fused.has("myriad"):
		w = h.ws.get("myriad")
		if w != null and w.sub != null:
			_swords(h, w.sub.orbs, true, TR_MYRIAD, dt, t, area)
	if Wielded.has(arm, "hammer"):
		w = h.ws.get("hammer")
		if w != null:
			if Wielded.awake(arm, "hammer"):
				_hammers(h, w.orbs, 2, _col("fiery"), _col("fierySp"), TR_HAMMER, dt, t)
			else:
				_hammers(h, w.orbs, 0, _col("iron"), _col("ironSp"), TR_HAMMER, dt, t)
	if arm.fused.has("tempest"):
		w = h.ws.get("tempest")
		if w != null:
			_hammers(h, w.orbs, 1, _col("temp"), _col("ironSp"), TR_TEMPEST, dt, t)
			_blade_ring(h, w.spin2, 6, _tempest_ring * area, _col("tempBlade"), _col("tempGlow"), t, false)
			for i: int in 3:
				var a: float = t * 5.0 + i * 2.1
				_arc(h.x, h.y, 18.0 + i * 13.0, _tempest_wind * area, a, a + 1.2, 7.0, 7.0, 0.5, 0.5, _col("wind"), 8, true)
	if Wielded.has(arm, "knives") and Wielded.awake(arm, "knives"):
		w = h.ws.get("knives")
		if w != null:
			_blade_ring(h, w.spin2, 4, _knife_ring * area, _col("knBlade"), _col("knGlow"), t, true)
	if arm.fused.has("vermilion"):
		w = h.ws.get("vermilion")
		if w != null and not w.orbs.is_empty():
			_bird(w.orbs[0], dt, t)
	if Wielded.has(arm, "shade"):
		w = h.ws.get("shade")
		if w != null:
			_clones(h, w.orbs, Wielded.awake(arm, "shade"), t)
	if arm.fused.has("eclipse"):
		w = h.ws.get("eclipse")
		if w != null:
			_clones(h, w.orbs, true, t)


# ---------- placing copies (r3mAt, r3mGlowAt, r3mShadow) ----------

## A copy at (x, height hh, z), heading a, rolled about its length, tip pitched up, scaled s (three.js' YZX order).
func _at(b: ViewBatch, x: float, hh: float, z: float, a: float, roll: float, pitch: float, s: float, c: Color) -> void:
	var r: Basis = Basis.from_euler(Vector3(roll, -a, pitch), EULER_ORDER_YZX)
	_bs.x = r.x * s
	_bs.y = r.y * s
	_bs.z = r.z * s
	b.add_basis(_bs, x, hh, z, c, _no)


func _glow(x: float, hh: float, z: float, size: float, c: Color, k: float) -> void:
	glow.add(x, hh, z, size, 1.0, 1.0, 0.0, Color(c.r, c.g, c.b, k))


func _shadow(x: float, z: float, a: float, sx: float, sz: float) -> void:
	var c: Color = _col("shadow")
	shadow.add(x, 1.1, z, sx, 1.0, sz, -a, Color(c.r, c.g, c.b, 0.34))


# ---------- ribbons (r3mS0, r3mSP, r3mS1, r3mArc, r3mStar, the trails) ----------

func _s0() -> void:
	_sn = 0


func _sp(x: float, hh: float, z: float, w: float, k: float) -> void:
	if _sn >= S_MAX:
		return
	_sx[_sn] = x
	_sh[_sn] = hh
	_sz[_sn] = z
	_sw[_sn] = w * 0.5
	_sk[_sn] = k
	_sn += 1


func _s1(c: Color) -> void:
	var n: int = _sn
	if n < 2:
		return
	var lx: float = 0.0
	var lz: float = 0.0
	for i: int in n:
		var ia: int = i - 1 if i > 0 else 0
		var ib: int = i + 1 if i < n - 1 else n - 1
		var tx: float = _sx[ib] - _sx[ia]
		var tz: float = _sz[ib] - _sz[ia]
		var d: float = sqrt(tx * tx + tz * tz)
		if d > 0.0001:
			lx = -tz / d
			lz = tx / d
		_slx[i] = lx * _sw[i]
		_slz[i] = lz * _sw[i]
	for i: int in range(1, n):
		var j: int = i - 1
		_bs.x = Vector3(_sx[i] - _sx[j], _sh[i] - _sh[j], _sz[i] - _sz[j])
		_bs.y = Vector3(_slx[j], _sk[j], _slz[j])
		_bs.z = Vector3(_slx[i], _sk[i], _slz[i])
		rib.add_basis(_bs, _sx[j], _sh[j], _sz[j], c, _no)


## An arc of a circle about (cx, cz) from a0 to a1; width and brightness run w0 to w1 and k0 to k1 (bell-shaped
## when bell).
func _arc(cx: float, cz: float, hh: float, r: float, a0: float, a1: float, w0: float, w1: float, k0: float, k1: float,
		c: Color, segs: int, bell: bool) -> void:
	_s0()
	for i: int in segs + 1:
		var u: float = float(i) / float(segs)
		var a: float = a0 + (a1 - a0) * u
		var m: float = sin(PI * u) if bell else 1.0
		_sp(cx + cos(a) * r, hh, cz + sin(a) * r, (w0 + (w1 - w0) * u) * (0.4 + 0.6 * m if bell else 1.0),
			(k0 + (k1 - k0) * u) * m)
	_s1(c)


## Two crossed lozenges: a four-point glint.
func _star(x: float, hh: float, z: float, a: float, r: float, c: Color) -> void:
	for j: int in 2:
		var cs: float = cos(a + j * PI * 0.5)
		var sn: float = sin(a + j * PI * 0.5)
		var d: float = r * 0.52 if j == 1 else r
		_s0()
		_sp(x - cs * d, hh, z - sn * d, 0.0, 0.0)
		_sp(x, hh, z, minf(4.0, r * 0.44), 1.2)
		_sp(x + cs * d, hh, z + sn * d, 0.0, 0.0)
		_s1(c)


## Records where a moving thing was, a point every TR_STEP seconds; a trail not drawn last frame starts again.
func _tr_push(tr: Trail, x: float, z: float, hh: float, dt: float) -> void:
	if tr.stamp != _frame - 1:
		tr.n = 0
	tr.stamp = _frame
	if tr.n > 0 and Vector2(x - tr.x[0], z - tr.z[0]).length() > 240.0:
		tr.n = 0
	if tr.n == 0:
		tr.x[0] = x
		tr.z[0] = z
		tr.h[0] = hh
		tr.n = 1
		tr.acc = 0.0
		return
	if dt <= 0.0:
		return
	tr.acc += dt
	if tr.acc < TR_STEP:
		return
	tr.acc = minf(tr.acc - TR_STEP, TR_STEP)
	var n: int = mini(tr.n, TR_N - 1)
	for i: int in range(n, 0, -1):
		tr.x[i] = tr.x[i - 1]
		tr.z[i] = tr.z[i - 1]
		tr.h[i] = tr.h[i - 1]
	tr.x[0] = x
	tr.z[0] = z
	tr.h[0] = hh
	tr.n = n + 1


## A tapering ribbon from the live position back along the trail.
func _tr_draw(tr: Trail, x: float, z: float, hh: float, w: float, k: float, c: Color, pw: float) -> void:
	if tr.n < 2:
		return
	_s0()
	_sp(x, hh, z, w, k)
	var n: int = tr.n
	for i: int in n:
		var g: float = 1.0 - float(i + 1) / float(n)
		_sp(tr.x[i], tr.h[i], tr.z[i], w * (0.25 + 0.75 * g), k * pow(g, pw))
	_s1(c)


# ---------- the awakened weapons' painted strokes (r3mInkRow) ----------

## One more row of a stroke (first: a new stroke): its place, its half-width, its strength.
func _ink(first: bool, at: Vector3, w: Vector3, look: int, a: float) -> void:
	if not first:
		paint.add_basis(Basis(at - _ink_at, _ink_w, w), _ink_at.x, _ink_at.y, _ink_at.z, Color(_ink_a, a, float(look)), _no)
	_ink_at = at
	_ink_w = w
	_ink_a = a


## Two long silk pennants from a golden sword's pommel, curling after its circle and streaming straight in a lunge.
func _pennant(x: float, hh: float, z: float, c: float, s: float, lunge: bool, t: float, i: int) -> void:
	for j: int in 2:
		_s0()
		for k: int in PENNANT + 1:
			var u: float = float(k) / PENNANT
			var v: float = sin(u * 8.0 - t * 7.0 + i + j)
			var back: float = u * (45.0 if j == 1 else 65.0) * (1.35 if lunge else 1.0)
			var side: float = u * ((10.0 if j == 1 else -5.0) + v * 7.0) + (0.0 if lunge else back * back * 0.005)
			var at: Vector3 = Vector3(x - c * back - s * side, hh - u * (8.0 if j == 1 else 14.0) + u * v * 6.0,
					z - s * back + c * side)
			var w: Vector3 = Vector3(-s, -c * 0.23, c) * ((4.2 if j == 1 else 6.9) * sin(0.42 + 2.72 * u))
			_ink(k == 0, at, w, SILK_SHORT if j == 1 else SILK_LONG, 0.9 - 0.45 * u)
			_sp(at.x + w.x, at.y + w.y, at.z + w.z, 1.4 * (1.0 - u), 0.8 * (1.0 - u))
		_s1(_col("goldGlow"))


## Two gusts sweeping back from a circling blade, bowed apart.
func _squall(h: FightHero, a: float, hh: float, r: float, sg: float, t: float) -> void:
	for j: int in 2:
		var way: float = -1.0 if j == 1 else 1.0
		_s0()
		for k: int in GUST + 1:
			var u: float = float(k) / GUST
			var b: float = a - sg * (0.1 + u * (1.04 if j == 1 else 1.29))
			var s: float = sin(b)
			var c: float = cos(b)
			var bow: float = sin(u * PI)
			var d: float = r + way * (9.0 * bow + u * 6.0)
			var w: Vector3 = Vector3(c, -s * 0.23, s) * (bow * (7.0 if j == 1 else 13.0) * (0.95 - 0.3 * u))
			var at: Vector3 = Vector3(h.x + c * d, hh + way * (bow * 7.0 + 3.0 * sin(5.0 * u - t * 4.0) * u), h.y + s * d)
			_ink(k == 0, at, w, WIND_IN if j == 1 else WIND_OUT, 0.97 - 0.4 * u)
			_sp(at.x + w.x * 0.7, at.y + w.y * 0.7, at.z + w.z * 0.7, 2.6 * bow, 0.9 * (1.0 - u))
		_s1(_col("ice") if j == 1 else _col("clEye"))
	_arc(h.x, h.y, hh + 5.0, r + 18.0, a - sg * 0.4, a - sg * 1.53, 2.8, 1.0, 0.7, 0.15, _col("ice"), 12, true)


## The falling star's split tail of torn flame, and its drifting cinders. While it lashes out it follows the path the
## head took instead of the circle it rests on.
func _comet(hd: WeaponState.Orb, hh: float, t: float, tr: Trail) -> void:
	var r: float = hd.r
	var c: float = cos(hd.a)
	var s: float = sin(hd.a)
	var orbit: float = 115.0 * _area
	var flown: bool = hd.mode != 0 and tr.n >= 3
	for j: int in range(-1, 2):
		_s0()
		for k: int in COMET + 1:
			var u: float = float(k) / COMET
			var q: float = 1.0 - u
			var b: float = u * (0.88 if j == 1 else (0.7 if j == -1 else 1.23))
			var w: float = r * (0.94 if j == 0 else 0.42) * q
			var ripple: float = sin(u * 11.0 - t * 10.0 + j * 2.0) * 0.52 + sin(u * 18.0 - t * 7.0 + j) * 0.28
			var side: float = r * (j * 0.65 + ripple * u * 0.66)
			var ca: float = cos(hd.a - b)
			var sa: float = sin(hd.a - b)
			var x: float = hd.x + ca * (orbit + side) - orbit * c
			var z: float = hd.y + sa * (orbit + side) - orbit * s
			if flown:
				var f: float = u * (tr.n - 2)
				var k0: int = floori(f)
				x = lerpf(tr.x[k0], tr.x[k0 + 1], f - k0) + ca * side
				z = lerpf(tr.z[k0], tr.z[k0 + 1], f - k0) + sa * side
			var y: float = hh + u * (16.0 if j == 0 else 11.0) + u * ripple * 10.0
			_ink(k == 0, Vector3(x, y, z), Vector3(ca, -sa * 0.16, sa) * w, FIRE_MID if j == 0 else FIRE_SIDE,
					0.96 - u * 0.35)
			_sp(x, y, z, w * 1.15, (0.42 if j == 0 else 0.12) * q * q)
		_s1(_col("fire2") if j == 0 else _col("fire1"))
	for j: int in 9:
		var u: float = fmod(t * 1.45 + j * 0.618, 1.0)
		var b: float = hd.a - u * 1.47
		var d: float = r * (1.4 + 0.51 * cos(j * 4.0)) * (1.0 if j % 2 == 1 else -1.0)
		var ca: float = cos(b)
		var sa: float = sin(b)
		var x: float = hd.x + (ca - c) * orbit + ca * d
		var z: float = hd.y + (sa - s) * orbit + sa * d
		if flown:
			var k: int = floori(u * tr.n)
			x = tr.x[k] + ca * d
			z = tr.z[k] + sa * d
		var w: float = 2.0 * sin(u * PI)
		_s0()
		_sp(x, hh + u * 32.0, z, w * 2.0, 0.96)
		_sp(x + sa * w * 6.0, hh + u * 33.0 + w * 2.0, z - ca * w * 6.0, 0.0, 0.0)
		_s1(_col("fire1") if j % 2 == 1 else _col("fierySp"))


## A dark clone's cloak: two wing-like streamers, shadow spiralling from its hem, shards rising, a glint at the hood
## and, as it echoes a throw, a crescent cut that way.
func _mantle(h: FightHero, cl: WeaponState.Orb, hh: float, fa: float, t: float, i: int) -> void:
	var c: float = cos(fa)
	var s: float = sin(fa)
	var flash: float = clampf(cl.flash / 0.15, 0.0, 1.0)
	var reach: float = 26.0 if h.moving else 19.0
	_star(cl.x + reach * c, hh + 6.0, cl.y + reach * s, fa, 5.0 + flash * 10.0, _col("orchid"))
	for j: int in [-1, 1]:
		_s0()
		for k: int in CLOAK + 1:
			var u: float = float(k) / CLOAK
			var v: float = sin(9.0 * u - 6.0 * t + 2.0 * i + j)
			var back: float = u * (63.0 if j == 1 else 76.0)
			var side: float = j * (7.0 + 18.0 * sin(u * 2.38) + v * u * 6.0)
			var at: Vector3 = Vector3(cl.x - c * back - s * side, hh - u * 10.0 + v * u * 12.0, cl.y - s * back + c * side)
			var w: Vector3 = Vector3(-s, -c * 0.13, c) * ((2.0 * (1.0 - u) + 8.0 * sin(PI * u)) * j)
			_ink(k == 0, at, w, CLOAK_R if j > 0 else CLOAK_L, 0.94 - u * 0.37)
			_sp(at.x + w.x, at.y + w.y, at.z + w.z, 1.8, 1.0 - u)
		_s1(_col("clGlow") if j > 0 else _col("orchid"))
		for k: int in CLOAK + 1:
			var u: float = float(k) / CLOAK
			var b: float = t * 3.0 + i + u * 2.44 + j * PI * 0.5
			var r: float = 12.0 + 22.0 * u
			_ink(k == 0, Vector3(cl.x + cos(b) * r, 1.0 + 20.0 * u * u, cl.y + sin(b) * r),
					Vector3(cos(b), 1.0, sin(b)) * (4.5 * sin(u * PI)), HEM, 0.87 * (1.0 - u * u))
	for j: int in 5:
		var u: float = fmod(j * 0.37 + t * 0.89 + i * 0.53, 1.0)
		var b: float = fa + u * 1.25 + j * 3.5
		var x: float = cl.x + cos(b) * (25.0 + u * 11.0)
		var z: float = cl.y + sin(b) * (25.0 + u * 11.0)
		var w: float = sin(u * PI)
		_s0()
		_sp(x, 4.0 + u * 33.0, z, 3.3 * w, 0.53 * w)
		_sp(x - sin(b) * 6.0, 7.0 + u * 33.0, z + cos(b) * 6.0, 0.0, 0.02)
		_s1(_col("orchid") if j % 2 == 1 else _col("clGlow"))
	if flash > 0.0:
		var r: float = 32.0 + (1.0 - flash) * 21.0
		_arc(cl.x, cl.y, hh - 11.0, r, fa - 1.02, fa + 0.83, 2.0, 6.0, 0.12, flash, _col("orchid"), 15, true)
		_arc(cl.x, cl.y, hh - 9.0, r + 4.0, fa - 0.92, fa + 0.63, 1.0, 3.0, 0.08, flash, _col("clEye"), 13, true)


# ---------- the weapons ----------

## Flying swords (r3mSwords): jade, or gold (Spirit Swords awakened, Myriad Swords) with the sovereign's arcs.
func _swords(h: FightHero, orbs: Array[WeaponState.Orb], gold: bool, tr0: int, dt: float, t: float, area: float) -> void:
	var gl: Color = _col("goldGlow") if gold else _col("jadeGlow")
	var body: ViewBatch = sword_g if gold else sword_j
	var ink: ViewBatch = sword_ink_g if gold else sword_ink_j
	var ln: float = 30.0 if gold else 24.0
	var s: float = _sword_s
	var id: String = "gold" if gold else "jade"
	var made: bool = model.has(id)
	var long: float = GOLD_LEN if gold else JADE_LEN
	if made:
		WeaponModels.pulse(model[id].node.material_override as ShaderMaterial, id, 0.16 * sin(t * 4.5))
	for i: int in mini(orbs.size(), 4):
		var b: WeaponState.Orb = orbs[i]
		var lunge: bool = b.mode != 0
		var ca: float = cos(b.a)
		var sa: float = sin(b.a)
		var hh: float = 31.0 if lunge else 37.0 + 3.0 * sin(t * 3.1 + i * 2.1)
		var roll: float = t * 24.0 + i if lunge else (0.18 if gold else 0.24) + 0.12 * sin(t * 2.3 + i * 1.7)
		var pitch: float = 0.0 if lunge else -0.08
		if made:
			_at(model[id], b.x, hh, b.y, b.a, roll, pitch, long, Color.WHITE)
			_at(shell[id], b.x, hh, b.y, b.a, roll, pitch, long,
					_raw(gl, 1.25 if lunge else 0.68 + 0.14 * sin(t * 5.5 + i * 2.1)))
		else:
			_at(ink, b.x, hh, b.y, b.a, roll, pitch, s, _col("ink"))
			_at(body, b.x, hh, b.y, b.a, roll, pitch, s, Color.WHITE)
		_shadow(b.x, b.y, b.a, long * 0.46 if made else ln * s * 0.75, 6.5)
		_glow(b.x + ca * 8.0, hh + 3.0, b.y + sa * 8.0, ln * s * (3.6 if lunge else 2.8), gl,
			0.46 if lunge else (0.2 if gold else 0.24))
		var tr: Trail = _trs[tr0 + i]
		_tr_push(tr, b.x, b.y, hh, dt)
		_tr_draw(tr, b.x, b.y, hh - 1.0, 11.0 if lunge else 8.0, 0.6 if lunge else 0.42, gl, 1.5 if lunge else 1.7)
		_tr_draw(tr, b.x, b.y, hh - 0.5, 3.4 if lunge else 2.4, 0.5 if lunge else 0.28, Color.WHITE, 2.4)
		var pom: float = long * 0.44 if made else (ln * 0.35 + 18.0) * s
		var tip: float = long * 0.54 if made else ln * s
		var bx: float = b.x - ca * pom
		var bz: float = b.y - sa * pom
		if gold:
			_pennant(bx, hh, bz, ca, sa, lunge, t, i)
			_star(b.x + ca * tip, hh + 1.0, b.y + sa * tip, b.a, (13.0 if lunge else 9.0) + 4.0 * sin(t * 8.0 + i * 2),
				_col("goldGlow"))
			continue
		_star(b.x + ca * tip, hh + 1.0, b.y + sa * tip, b.a, (11.0 if lunge else 6.5) + 2.5 * sin(t * 7.0 + i * 2),
			_col("jadeGlow"))
		_s0()
		for j: int in 5:
			var off: float = sin(t * 9.0 + j * 1.25 + i) * j * 1.9
			_sp(bx - ca * j * 7.0 - sa * off, hh - j * 1.5, bz - sa * j * 7.0 + ca * off, 4.6 - j * 0.7, 0.9 - j * 0.14)
		_s1(_col("jadeTassel"))
	if gold:
		var r: float = _sovereign_r * area
		var gr: Color = _col("goldRing")
		for j: int in 3:
			var a: float = j * TAU / 3.0 - t * 0.63
			_arc(h.x, h.y, 3.0, r, a - 0.95, a + 0.95, 2.1, 2.1, 0.35, 0.35, gr, 18, true)
			_arc(h.x, h.y, 3.0, r * 0.93, a - 0.61, a + 0.61, 1.1, 1.1, 0.25, 0.25, gr, 12, true)
			_star(h.x + cos(a) * r, 3.0, h.y + sin(a) * r, a, 10.0, gr)


## Hammer heads on chains from the hero's hand (r3mHammers); kind 0 iron, 1 the tempest's, 2 fiery.
func _hammers(_h: FightHero, heads: Array[WeaponState.Orb], kind: int, ball: Color, spike: Color, tr0: int, dt: float,
		t: float) -> void:
	var fiery: bool = kind == 2
	var temp: bool = kind == 1
	var id: String = "star" if fiery else "iron"
	var made: bool = model.has(id)
	if made:
		WeaponModels.pulse(model[id].node.material_override as ShaderMaterial, id,
				0.55 * sin(t * 8.5) if fiery else 0.06 * sin(t * 4.5))
	var links: ViewBatch = link_hot if fiery else link
	for i: int in mini(heads.size(), 4):
		var hd: WeaponState.Orb = heads[i]
		var r: float = hd.r
		var hy: float = maxf(30.0, r + 8.0)
		var lash: bool = hd.mode != 0
		var dx: float = hd.x - _hand.x
		var dz: float = hd.y - _hand.z
		var d: float = sqrt(dx * dx + dz * dz)
		var ang: float = atan2(dz, dx)
		var ux: float = dx / d if d > 0.0001 else 1.0
		var uz: float = dz / d if d > 0.0001 else 0.0
		# The chain ends at the model's shackle.
		var len: float = maxf(0.0, d - r * 1.18) if made else d
		var n: int = mini(30, floori(len / 8.4))
		var slope: float = atan2(hy - _hand.y, d if d > 0.0 else 1.0)
		# Every other link is a quarter turn round: two turns and two colours serve the whole chain.
		var flat_link: Basis = Basis.from_euler(Vector3(0.0, -ang, slope), EULER_ORDER_YZX)
		var up_link: Basis = Basis.from_euler(Vector3(PI / 2.0, -ang, slope), EULER_ORDER_YZX)
		var ca_col: Color = (_col("fire1") if fiery else (_col("tempTint") if temp else _col("chain"))).srgb_to_linear()
		var cb_col: Color = _col("chainHot").srgb_to_linear() if fiery else ca_col
		for j: int in n:
			var u: float = (j + 0.6) / (n + 0.4)
			var odd: bool = j % 2 == 1
			links.add_basis(up_link if odd else flat_link, _hand.x + ux * len * u, _hand.y + (hy - _hand.y) * u - sin(PI * u) * 6.0,
					_hand.z + uz * len * u, cb_col if odd else ca_col, _no)
		if made:
			var turn: Basis = Basis.from_euler(Vector3(-hd.a * 2.1 + i * 1.7, -ang, slope), EULER_ORDER_YZX) * (r * 1.08)
			model[id].add_basis(turn, hd.x, hy, hd.y, _col("tempTint").srgb_to_linear() if temp else Color.WHITE, _no)
			var k: float
			if fiery:
				k = 1.45 if lash else 0.95 + 0.22 * sin(t * 11.0 + i)
			else:
				k = 1.15 if lash else (0.72 if temp else 0.52) + 0.12 * sin(t * 6.0 + i)
			shell[id].add_basis(turn, hd.x, hy, hd.y,
					_raw(_col("fireAura") if fiery else (_col("tempAura") if temp else _col("ironAura")), k), _no)
		else:
			var rb: Basis = Basis.from_euler(Vector3(0.35, -hd.a * 2.2, 0.2), EULER_ORDER_YZX) * r
			ham_ink.add_basis(rb, hd.x, hy, hd.y, _col("ink"), _no)
			ham_ball.add_basis(rb, hd.x, hy, hd.y, ball, _no)
			ham_spike.add_basis(rb, hd.x, hy, hd.y, spike, _no)
			if fiery:
				hot.add_basis(rb, hd.x, hy, hd.y, Color.WHITE, _no)
		_shadow(hd.x, hd.y, 0.0, r * 1.05, r * 1.05)
		var tr: Trail = _trs[tr0 + i]
		_tr_push(tr, hd.x, hd.y, hy, dt)
		if fiery:
			_comet(hd, hy, t, tr)
			_tr_draw(tr, hd.x, hd.y, hy, r * 1.5, 0.42, _col("fire1"), 1.7)
			_tr_draw(tr, hd.x, hd.y, hy + 1.0, r * 0.5, 0.3, _col("fierySp"), 2.6)
			_glow(hd.x, hy + 4.0, hd.y, r * (4.4 if lash else 3.9), _col("fire2"),
				(0.34 if lash else 0.24) + 0.06 * sin(t * 31.0 + i))
			var k: int = 2
			while k < tr.n and k < 9:
				_glow(tr.x[k], tr.h[k] + 3.0 + k, tr.z[k], r * (2.4 - k * 0.2), _col("fire1"), 0.26 - k * 0.025)
				k += 3
		else:
			var tc: Color = _col("tempAura") if temp else _col("steelTr")
			_tr_draw(tr, hd.x, hd.y, hy, r * 1.3, 0.42 if lash else 0.28, tc, 1.5)
			_glow(hd.x, hy + 3.0, hd.y, r * (3.4 if lash else 2.7), _col("tempAura") if temp else _col("ironAura"),
				(0.36 if lash else (0.24 if temp else 0.18)) + 0.04 * sin(t * 14.0 + i))


## Blades circling the hero (r3mBladeRing); squall: Storm of Knives awakened, with its icy arcs and glints.
func _blade_ring(h: FightHero, spin: float, n: int, r: float, c: Color, gl: Color, t: float, squall: bool) -> void:
	var sg: float = signf(spin) if spin != 0.0 else 1.0
	for j: int in n:
		var a: float = spin + j * TAU / n
		var x: float = h.x + cos(a) * r
		var z: float = h.y + sin(a) * r
		var hh: float = 34.0 + 4.0 * sin(t * 4.0 + j * 1.7)
		var head: float = a + PI / 2.0 * sg
		var roll: float = (0.24 if squall else 0.75) * sg
		_at(knife_ink, x, hh, z, head, roll, 0.0, _knife_s, _col("ink"))
		_at(knife, x, hh, z, head, roll, 0.0, _knife_s, c)
		_shadow(x, z, head, 16.0, 4.5)
		_glow(x, hh + 2.0, z, 46.0, gl, 0.32)
		if squall:
			_squall(h, a, hh, r, sg, t)
			_star(x - sin(a) * sg * 28.0, hh + 2.0, z + cos(a) * sg * 28.0, a, 7.0 + 4.0 * sin(t * 8.0 + j * 3),
				_col("ice"))
		else:
			_arc(h.x, h.y, hh - 1.0, r, a, a - sg * 0.95, 8.0, 1.0, 0.62, 0.0, gl, 7, false)


## The Vermilion Bird (r3mBirdDraw): beating wings, a trail of fire and three long tail plumes.
func _bird(b: WeaponState.Orb, dt: float, t: float) -> void:
	var s: float = _bird_s
	var hh: float = 54.0 + 5.0 * sin(t * 2.6)
	var flap: float = sin(t * 14.0)
	var g: Basis = Basis.from_euler(Vector3(-0.16, -b.a, 0.05 * flap), EULER_ORDER_YZX)
	g.x *= s
	g.y *= s
	g.z *= s
	bird_body.add_basis(g, b.x, hh, b.y, Color.WHITE, _no)
	var up: Vector3 = g * Vector3(0.0, 2.0, 0.0)
	wing_l.add_basis(g * Basis(Vector3.RIGHT, -0.2 - flap * 0.6), b.x + up.x, hh + up.y, b.y + up.z, Color.WHITE, _no)
	wing_r.add_basis(g * Basis(Vector3.RIGHT, 0.2 + flap * 0.6), b.x + up.x, hh + up.y, b.y + up.z, Color.WHITE, _no)
	var ca: float = cos(b.a)
	var sa: float = sin(b.a)
	_shadow(b.x, b.y, b.a, 30.0, 22.0)
	_glow(b.x, hh + 4.0, b.y, 110.0, _col("birdGlow"), 0.4)
	var tx: float = b.x - ca * 26.0 * s
	var tz: float = b.y - sa * 26.0 * s
	var tr: Trail = _trs[TR_BIRD]
	_tr_push(tr, tx, tz, hh, dt)
	_tr_draw(tr, tx, tz, hh - 1.0, 22.0, 0.5, _col("birdTr"), 1.6)
	for j: int in range(-1, 2):
		_s0()
		for k: int in 7:
			var off: float = j * (3.0 + k * 3.2) + sin(t * 9.0 - k * 0.8 + j) * k * 1.3
			var back: float = k * 11.0
			_sp(tx - ca * back - sa * off, hh - k * 1.2 + sin(t * 6.0 - k) * 1.5, tz - sa * back + ca * off, 7.0 - k * 0.7,
				0.95 - k * 0.12)
		_s1(_col("birdHot") if j == 0 else _col("birdTr"))
	var k2: int = 1
	while k2 < tr.n and k2 < 11:
		_glow(tr.x[k2], tr.h[k2] + sin(t * 10.0 - k2) * 4.0, tr.z[k2], 40.0 - k2 * 2.6, _col("birdTr"), 0.3 - k2 * 0.025)
		k2 += 2


## The shadow clones (r3mClones): dark for Shadow Clone awakened and Eclipse, with armour.
func _clones(h: FightHero, list: Array[WeaponState.Orb], dark: bool, t: float) -> void:
	var s: float = _clone_s
	var ink: Color = _col("clInkD") if dark else _col("clInk")
	var gl: Color = _col("clGlowD") if dark else _col("clGlow")
	var fa: float = atan2(h.dy, h.dx) if (h.dx != 0.0 or h.dy != 0.0) else 0.0
	var ca: float = cos(fa)
	var sa: float = sin(fa)
	var mv: bool = h.moving
	for i: int in mini(list.size(), 6):
		var cl: WeaponState.Orb = list[i]
		var fl: bool = cl.flash > 0.0
		var bob: float = 1.6 * sin(t * 2.2 + i * 2.4)
		var r: Basis = Basis.from_euler(Vector3(0.0, -fa, -0.24 if mv else -0.1), EULER_ORDER_YZX)
		_bs.x = r.x * s
		_bs.y = r.y * s
		_bs.z = r.z * s
		clone.add_basis(_bs, cl.x, bob + 2.0, cl.y, _lin(ink, 2.6 if dark else 2.4), _no)
		if dark:
			armour.add_basis(_bs, cl.x, bob + 2.0, cl.y, Color.WHITE, _no)
		dagger.add_basis(_bs, cl.x, bob + 2.0, cl.y, _lin(_col("clSteel"), 1.5 if fl else 1.0), _no)
		if mv:
			clone_ghost.add_basis(_bs, cl.x - h.dx * 20.0, bob + 2.0, cl.y - h.dy * 20.0, _lin(gl, 0.6), _no)
		_bs.x = r.x * s * 1.075
		_bs.y = r.y * s * 1.035
		_bs.z = r.z * s * 1.075
		clone_rim.add_basis(_bs, cl.x, bob + 2.0, cl.y, _lin(gl, 1.6 if fl else (1.1 if dark else 0.8)), _no)
		_shadow(cl.x, cl.y, 0.0, 19.0, 15.0)
		_glow(cl.x, 30.0, cl.y, 92.0 if dark else (180.0 if fl else 120.0), gl, 0.5 if fl else 0.16)
		var eye: float = 22.0 if dark and mv else 10.0
		_glow(cl.x + ca * eye * s, (54.0 + bob) * s, cl.y + sa * eye * s, 15.0, _col("clEyeD") if dark else _col("clEye"),
			1.0)
		if dark:
			_mantle(h, cl, (48.0 + bob) * s, fa, t, i)
			continue
		var nx: float = cl.x - ca * 4.0
		var nz: float = cl.y - sa * 4.0
		var nh: float = (48.0 + bob) * s
		_s0()
		for j: int in 6:
			var off: float = sin(t * 8.0 + j * 1.1 + i * 2) * j * (1.4 if mv else 2.1)
			_sp(nx - ca * j * 8.0 - sa * off, nh + sin(t * 5.0 + j) * 1.5 + (j * 0.8 if mv else -j * 2.2),
				nz - sa * j * 8.0 + ca * off, 8.0 - j * 0.9, 1.0 - j * 0.12)
		_s1(_col("clScarf"))


# ---------- the shapes (r3mSwordGeo and its kin) ----------

func _m0() -> void:
	_mp = PackedVector3Array()
	_mn = PackedVector3Array()
	_mc = PackedColorArray()


func _m1() -> ArrayMesh:
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = _mp
	arr[Mesh.ARRAY_NORMAL] = _mn
	arr[Mesh.ARRAY_COLOR] = _mc
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


## Adds mesh src moved by xf, flat-shaded: colour col, or shade on faces leaning to +z (a blade's ridge); lit bakes
## a soft light from above into the colours (r3mMerge).
func _mput(src: PrimitiveMesh, xf: Transform3D, col: Color, shade: Color, lit: bool) -> void:
	var arr: Array = src.get_mesh_arrays()
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var cen: Vector3 = Vector3.ZERO
	for p: Vector3 in v:
		cen += p
	cen = xf * (cen / maxf(1.0, float(v.size())))
	var cnt: int = idx.size() if idx.size() > 0 else v.size()
	for k: int in range(0, cnt - 2, 3):
		var a: Vector3 = xf * v[idx[k] if idx.size() > 0 else k]
		var b: Vector3 = xf * v[idx[k + 1] if idx.size() > 0 else k + 1]
		var c: Vector3 = xf * v[idx[k + 2] if idx.size() > 0 else k + 2]
		var n: Vector3 = (b - a).cross(c - a)
		if n.length_squared() < 1.0e-12:
			continue
		if n.dot((a + b + c) / 3.0 - cen) < 0.0:
			n = -n
		var cc: Color = shade if shade.a > 0.0 and n.z > 0.0 else col
		if lit:
			var li: float = 0.5 + 0.5 * maxf(0.0, (n.x * 0.25 + n.y * 0.85 + n.z * 0.45) / n.length())
			cc = Color(cc.r * li, cc.g * li, cc.b * li)
		n = n.normalized()
		for p: Vector3 in [a, b, c]:
			_mp.append(p)
			_mn.append(n)
			_mc.append(cc)


## A flat shape (points in its own x, y) moved by xf, coloured col.
func _mpoly(pts: PackedVector2Array, xf: Transform3D, col: Color) -> void:
	var tri: PackedInt32Array = Geometry2D.triangulate_polygon(pts)
	var n: Vector3 = (xf.basis * Vector3(0.0, 0.0, 1.0)).normalized()
	for i: int in tri.size():
		var p: Vector2 = pts[tri[i]]
		_mp.append(xf * Vector3(p.x, p.y, 0.0))
		_mn.append(n)
		_mc.append(col)


static func _cyl(top: float, bottom: float, height: float, seg: int) -> CylinderMesh:
	var m: CylinderMesh = CylinderMesh.new()
	m.top_radius = top
	m.bottom_radius = bottom
	m.height = height
	m.radial_segments = seg
	m.rings = 0
	return m


static func _sph(r: float, seg: int, rings: int) -> SphereMesh:
	var m: SphereMesh = SphereMesh.new()
	m.radius = r
	m.height = r * 2.0
	m.radial_segments = seg
	m.rings = rings
	return m


static func _box(x: float, y: float, z: float) -> BoxMesh:
	var m: BoxMesh = BoxMesh.new()
	m.size = Vector3(x, y, z)
	return m


## three.js' TorusGeometry turned flat (its ring about the vertical), as the hammer's bands are.
static func _torus(r: float, tube: float, radial: int, tubular: int) -> TorusMesh:
	var m: TorusMesh = TorusMesh.new()
	m.inner_radius = r - tube
	m.outer_radius = r + tube
	m.rings = tubular
	m.ring_segments = radial
	return m


static func _rot(axis: Vector3, a: float) -> Transform3D:
	return Transform3D.IDENTITY.rotated(axis, a)


## A diamond-section blade along +x: body from x0 to x1, point at xt; half width w (z), half thickness th (y).
func _blade(x0: float, x1: float, xt: float, w: float, th: float, light: Color, dark: Color, xf: Transform3D) -> void:
	_mput(_cyl(1.0, 1.0, x1 - x0, 4), xf * _rot(Vector3.BACK, -PI / 2.0).scaled(Vector3(1.0, th, w))
		.translated(Vector3((x0 + x1) / 2.0, 0.0, 0.0)), light, dark, false)
	_mput(_cyl(0.0, 1.0, xt - x1, 4), xf * _rot(Vector3.BACK, -PI / 2.0).scaled(Vector3(1.0, th, w))
		.translated(Vector3((x1 + xt) / 2.0, 0.0, 0.0)), light, dark, false)


func _sword_geo(ln: float, pal: Dictionary, e: float) -> ArrayMesh:
	_m0()
	var x0: float = -ln * 0.35
	var edge: Color = pal["edge"]
	var mid: Color = pal["mid"]
	var guard: Color = pal["guard"]
	var grip: Color = pal["grip"]
	_blade(x0 - e, ln - 8.0, ln + e * 1.6, 4.0 + e, 1.7 + e, edge, mid, Transform3D.IDENTITY)
	_mput(_box(4.0 + e * 2.0, 3.6 + e * 2.0, 19.0 + e * 2.0), Transform3D.IDENTITY.translated(Vector3(x0 - 1.0, 0.0, 0.0)),
		guard, _no, false)
	_mput(_cyl(2.1 + e, 2.1 + e, 12.0 + e, 6), _rot(Vector3.BACK, PI / 2.0).translated(Vector3(x0 - 9.0, 0.0, 0.0)), grip,
		_no, false)
	_mput(_sph(3.1 + e, 6, 2), Transform3D.IDENTITY.translated(Vector3(x0 - 16.0, 0.0, 0.0)), guard, _no, false)
	if pal.has("jewel"):
		var jewel: Color = pal["jewel"]
		for j: int in [-1, 1]:
			_mput(_cyl(0.0, 3.4 + e, 14.0 + e, 4), _rot(Vector3.RIGHT, j * PI * 0.5).rotated(Vector3.UP, j * 0.57)
				.translated(Vector3(x0 + 1.0, 0.0, j * 8.0)), _pc("gold_wing"), _pc("gold_wing_shade"), false)
			_mput(_sph(1.0, 4, 1), Transform3D.IDENTITY.scaled(Vector3(11.0, 1.24, 1.33))
				.translated(Vector3(2.0, j * 1.36, 0.0)), _pc("gold_inlay"), _no, false)
		_mput(_sph(4.2 + e, 4, 1), Transform3D.IDENTITY.translated(Vector3(x0, 0.0, 0.0)), jewel, _pc("gold_jewel_shade"),
			false)
	return _m1()


func _knife_geo(e: float) -> ArrayMesh:
	_m0()
	_blade(-6.0 - e, 6.0, 15.0 + e * 1.6, 3.6 + e, 1.3 + e, _pc("knife_edge"), _pc("knife_mid"), Transform3D.IDENTITY)
	_mput(_box(8.0 + e, 2.0 + e * 2.0, 2.6 + e * 2.0), Transform3D.IDENTITY.translated(Vector3(-10.0, 0.0, 0.0)),
		_pc("knife_grip"), _no, false)
	_mput(_torus(2.6 + e * 0.5, 0.9 + e * 0.6, 4, 6), Transform3D.IDENTITY.translated(Vector3(-15.5, 0.0, 0.0)),
		_pc("knife_ring"), _no, false)
	return _m1()


## Eight spikes around a hammer head (six about its middle, one up, one down), e swollen for the outline.
func _spikes(e: float) -> void:
	for i: int in 8:
		var xf: Transform3D = Transform3D.IDENTITY.translated(Vector3(0.0, 0.9 + 0.31, 0.0))
		if i < 6:
			xf = xf.rotated(Vector3.BACK, -PI / 2.0).rotated(Vector3.UP, i * TAU / 6.0)
		elif i == 7:
			xf = xf.rotated(Vector3.BACK, PI)
		_mput(_cyl(0.0, 0.3 + e, 0.62 + e, 5), xf, Color.WHITE, _no, false)


## A hooded shadow figure facing +x, feet at 0, about 62 tall (r3mCloneGeo), lit from above.
func _clone_geo() -> ArrayMesh:
	_m0()
	var w: Color = Color.WHITE
	_mput(_cyl(7.0, 18.0, 30.0, 7), Transform3D.IDENTITY.translated(Vector3(0.0, 15.0, 0.0)).scaled(Vector3(1.0, 1.0, 0.9)),
		w, _no, true)
	_mput(_cyl(0.0, 8.0, 30.0, 4), _rot(Vector3.BACK, 1.05).rotated(Vector3.UP, 0.35).translated(Vector3(-15.0, 11.0, -5.0)),
		w, _no, true)
	_mput(_cyl(0.0, 7.0, 26.0, 4), _rot(Vector3.BACK, 1.0).rotated(Vector3.UP, -0.4).translated(Vector3(-13.0, 10.0, 6.0)),
		w, _no, true)
	_mput(_cyl(8.5, 7.0, 17.0, 6), Transform3D.IDENTITY.translated(Vector3(1.0, 37.0, 0.0)), w, _no, true)
	_mput(_box(10.0, 5.5, 27.0), Transform3D.IDENTITY.translated(Vector3(1.0, 44.0, 0.0)), w, _no, true)
	_mput(_sph(7.6, 10, 5), Transform3D.IDENTITY.translated(Vector3(3.0, 53.0, 0.0)), w, _no, true)
	_mput(_cyl(0.0, 7.8, 16.0, 5), _rot(Vector3.BACK, 1.2).translated(Vector3(-4.5, 57.5, 0.0)), w, _no, true)
	_mput(_box(19.0, 4.6, 4.6), _rot(Vector3.BACK, -0.3).rotated(Vector3.UP, -0.75).translated(Vector3(8.0, 40.0, 18.0)),
		w, _no, true)
	_mput(_box(17.0, 4.6, 4.6), _rot(Vector3.BACK, 0.25).rotated(Vector3.UP, 0.95).translated(Vector3(-4.0, 40.0, -18.0)),
		w, _no, true)
	return _m1()


## The dark clones' armour: swept temple blades, a brass brow and feather-shaped shoulder guards (r3mShadeArmour).
func _armour_geo() -> ArrayMesh:
	_m0()
	_mput(_cyl(8.7, 10.0, 3.0, 8), Transform3D.IDENTITY.translated(Vector3(0.0, 30.0, 0.0)), _pc("belt"),
		_pc("belt_shade"), false)
	_mput(_cyl(8.5, 10.0, 4.0, 8), Transform3D.IDENTITY.translated(Vector3(1.0, 47.0, 0.0)), _pc("collar"),
		_pc("collar_shade"), false)
	_mput(_torus(7.45, 1.1, 4, 10), _rot(Vector3.BACK, 0.29).translated(Vector3(3.0, 54.0, 0.0)), _pc("crown"), _no, false)
	_mput(_sph(2.6, 4, 1), Transform3D.IDENTITY.scaled(Vector3(1.0, 1.6, 1.0)).translated(Vector3(9.0, 57.0, 0.0)),
		_pc("stone"), _pc("stone_shade"), false)
	for j: int in [-1, 1]:
		_mput(_cyl(0.0, 2.8, 15.0, 4), _rot(Vector3.RIGHT, j * 0.37).rotated(Vector3.BACK, 0.89)
			.translated(Vector3(0.0, 59.0, j * 8.5)), _pc("horn"), _pc("horn_shade"), false)
		_mput(_sph(1.0, 4, 1), Transform3D.IDENTITY.scaled(Vector3(9.0, 3.8, 5.4)).rotated(Vector3.BACK, -0.28)
			.translated(Vector3(0.0, 45.0, j * 11.6)), _pc("plate"), _pc("plate_shade"), false)
		_mput(_sph(1.0, 4, 1), Transform3D.IDENTITY.scaled(Vector3(1.4, 1.0, 3.5)).rotated(Vector3.RIGHT, -j * 0.23)
			.rotated(Vector3.UP, -j * 0.5).translated(Vector3(9.2, 53.0, j * 3.8)), _pc("eye"), _no, false)
	return _m1()


## The clones' two pale daggers (r3mDaggerGeo).
func _dagger_geo() -> ArrayMesh:
	_m0()
	_blade(0.0, 13.0, 22.0, 3.0, 1.2, _pc("dag_edge"), _pc("dag_mid"),
		Transform3D.IDENTITY.translated(Vector3(15.0, 37.0, 24.0)) * _rot(Vector3.UP, -0.45) * _rot(Vector3.BACK, 0.1))
	_blade(0.0, 12.0, 20.0, 2.8, 1.2, _pc("dag_edge"), _pc("dag_mid"),
		Transform3D.IDENTITY.translated(Vector3(-10.0, 41.0, -25.0)) * _rot(Vector3.UP, PI - 0.55) * _rot(Vector3.BACK, -0.15))
	return _m1()


## The Vermilion Bird's body, neck, head, beak, crest and tail (r3mBuildBird).
func _bird_geo() -> ArrayMesh:
	_m0()
	_mput(_sph(1.0, 4, 1), Transform3D.IDENTITY.scaled(Vector3(16.0, 6.5, 7.5)), _pc("bird_body"), _pc("bird_body_shade"),
		false)
	_mput(_cyl(0.0, 5.0, 16.0, 5), _rot(Vector3.BACK, -PI / 2.0 + 0.35).translated(Vector3(15.0, 3.0, 0.0)),
		_pc("bird_body"), _no, false)
	_mput(_sph(5.0, 6, 2), Transform3D.IDENTITY.translated(Vector3(22.0, 7.0, 0.0)), _pc("bird_head"), _no, false)
	_mput(_cyl(0.0, 2.4, 9.0, 4), _rot(Vector3.BACK, -PI / 2.0).translated(Vector3(29.0, 6.5, 0.0)), _pc("bird_beak"),
		_no, false)
	_mput(_cyl(0.0, 2.4, 14.0, 4), _rot(Vector3.BACK, 1.15).translated(Vector3(15.0, 12.0, 0.0)), _pc("bird_crest"),
		_no, false)
	var tail: PackedVector2Array = PackedVector2Array([Vector2(-10.0, 0.0), Vector2(-44.0, -11.0), Vector2(-30.0, -2.0),
		Vector2(-50.0, 0.0), Vector2(-30.0, 2.0), Vector2(-44.0, 11.0)])
	_mpoly(tail, _rot(Vector3.RIGHT, PI / 2.0), _pc("bird_tail"))
	return _m1()


## One wing (s: 1 or -1 for the side), its outer and inner feathers.
func _wing_geo(s: float) -> ArrayMesh:
	_m0()
	var outer: PackedVector2Array = PackedVector2Array([Vector2(9.0, 0.0)])
	for i: int in range(1, 9):
		var u: float = float(i) / 8.0
		outer.append(_quad_pt(Vector2(9.0, 0.0), Vector2(6.0, s * 30.0), Vector2(-20.0, s * 50.0), u))
	outer.append_array(PackedVector2Array([Vector2(-16.0, s * 36.0), Vector2(-24.0, s * 30.0), Vector2(-15.0, s * 20.0),
		Vector2(-20.0, s * 12.0), Vector2(-10.0, 0.0)]))
	var inner: PackedVector2Array = PackedVector2Array([Vector2(7.0, 0.0)])
	for i: int in range(1, 9):
		inner.append(_quad_pt(Vector2(7.0, 0.0), Vector2(4.0, s * 20.0), Vector2(-9.0, s * 30.0), float(i) / 8.0))
	for i: int in range(1, 9):
		inner.append(_quad_pt(Vector2(-9.0, s * 30.0), Vector2(-6.0, s * 10.0), Vector2(-6.0, 0.0), float(i) / 8.0))
	_mpoly(outer, _rot(Vector3.RIGHT, PI / 2.0), _pc("bird_wing"))
	_mpoly(inner, Transform3D.IDENTITY.translated(Vector3(0.0, 0.8, 0.0)) * _rot(Vector3.RIGHT, PI / 2.0), _pc("bird_wing_in"))
	return _m1()


static func _quad_pt(a: Vector2, c: Vector2, b: Vector2, u: float) -> Vector2:
	var q: float = 1.0 - u
	return a * q * q + c * 2.0 * q * u + b * u * u


# ---------- a new fight and the warm-up ----------

func reset() -> void:
	for tr: Trail in _trs:
		tr.n = 0
		tr.stamp = -9
	for b: ViewBatch in _all:
		b.begin()
		b.end()
	shown = 0


## The warm-up: one copy in every batch, so nothing compiles mid-fight.
func warm(yes: bool) -> void:
	_warm = yes
	for b: ViewBatch in _all:
		b.begin()
	if yes:
		var x: float = -240.0
		for b: ViewBatch in _all:
			b.add(x, 30.0, 40.0, 1.0, 1.0, 1.0, 0.0, Color(1.0, 1.0, 1.0, 0.5))
			x += 22.0
	for b: ViewBatch in _all:
		b.end()


## Of what warm() drew only the bare metal, whose shader is its own.
func show_metal() -> void:
	for b: ViewBatch in _all:
		var sm: ShaderMaterial = b.node.material_override as ShaderMaterial
		b.node.visible = look_mats.has(sm)
