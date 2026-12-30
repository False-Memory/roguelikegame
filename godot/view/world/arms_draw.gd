class_name ArmsDraw
extends Node3D
## What the heroes' own later weapons keep standing in the fight while they are held, as the browser game draws it
## (src/view3d/effects/r3artx0.js to r3artx4.js, their own layers): the needles in the ground and the threads tied to
## the hero's hand, the open parasols and the waltzing pair, the iron lantern with its beam, the pins and thorn marks,
## the Dome of Silence and the Hall of Echoes, the ring of the held chord and Quiet Mind, the circling notes, the
## cinnabar path, its fire and the sea of ink, the cases of the Writ and the Ledger; and through ArmsRoad Yan
## Zhaoxue's wedge, guard, shields, rings and banner. The one-moment looks (a dome shattering, a seal stamped) are
## ArtLooksHero's, and use this class's solid pieces.
##
## Solid pieces have their own batches here; light, ribbons and ink go through ArtDraw's. It reads the fight and never
## writes to it, and its flicker comes from the fight's clock and the copies' places, not from random numbers.

const A: int = ArtDraw.A
const S: int = ArtDraw.S
const D: int = ArtDraw.D
## How a pin leans (r3x1Lean).
const LEAN: Vector3 = Vector3(0.50508, 0.80812, -0.30305)
## The cells of the card picture (r3x3Atlas).
enum { TABLET_PAN, TABLET_BU, SEAL_GOU, SEAL_MO, SEAL_PAN, SEAL_BU, TAG, COVER }
const CARDS: String = "res://art/fx/verdict_cards.png"
const PINS: int = 32
const PARASOLS: int = 16
const SPIKES: int = 96
const MARKS: int = 480
const CARD_MOST: int = 288
const NOTES: int = 32
## The zones it paints (ZoneDraw leaves them to it).
const ZONES: Array[String] = ["parasol", "loopfire", "inksea", "smoke"]
const SPARKS: int = 16

var on: bool = true
var art: ArtDraw
var road: ArmsRoad
var pin_jade: ViewBatch
var pin_gold: ViewBatch
var parasol: ViewBatch
var spike: ViewBatch
var mark: ViewBatch
var cards: ViewBatch
var shield: ViewBatch
var kite: ViewBatch
var medal: ViewBatch
var notes: ViewBatch
var censer: ViewBatch
var haze: ViewBatch
var _all: Array[ViewBatch] = []
var dome_hush: MeshInstance3D
var dome_echo: MeshInstance3D
var aura: MeshInstance3D
var beam: MeshInstance3D
var beam_dawn: MeshInstance3D
var lamp: MeshInstance3D
var _single: Array[MeshInstance3D] = []
var _hush_mat: ShaderMaterial
var _echo_mat: ShaderMaterial
var _aura_mat: ShaderMaterial
var _beam_mat: ShaderMaterial
var _dawn_mat: ShaderMaterial
## The hero's right hand (has_hand: the model is on), else about where it would be.
var hand: Vector3 = Vector3.ZERO
var has_hand: bool = false
var _t: float = 0.0
## The lantern's flash (seconds left of 0.3); when a needle's thread last cut, and where its last cuts were (x, z,
## when), a ring of SPARKS.
var _flash: float = 0.0
var _cut_at: float = -9.0
var _cuts: PackedFloat32Array = PackedFloat32Array()
var _cut_next: int = 0


func _init(draw_with: ArtDraw = null) -> void:
	name = "ArmsDraw"
	art = draw_with
	road = ArmsRoad.new(self)
	_cuts.resize(SPARKS * 3)
	var solid: ShaderMaterial = FxShader.solid()
	pin_jade = _batch(FxShader.both_sides(ArmsMesh.needle("#effff8", "#4f9a80", "#2c5a50", "#9fe7c8")), solid, PINS)
	pin_gold = _batch(FxShader.both_sides(ArmsMesh.needle("#fffaf0", "#e0b04a", "#8a5a1a", "#ffd98a")), solid, PINS)
	parasol = _batch(FxShader.both_sides(ArmsMesh.parasol()), FxShader.veil(0.86, 3), PARASOLS)
	spike = _batch(FxShader.both_sides(ArmsMesh.thorn("#5d6180", false)), solid, SPIKES)
	mark = _batch(FxShader.both_sides(ArmsMesh.thorn("#d08cff", true)), solid, MARKS)
	shield = _batch(FxShader.both_sides(ArmsMesh.shield()), solid, 4)
	kite = _batch(FxShader.both_sides(ArmsMesh.kite()), solid, 4)
	medal = _batch(FxShader.both_sides(ArmsMesh.medal()), solid, 16)
	var quad: QuadMesh = QuadMesh.new()
	quad.size = Vector2.ONE
	var card_mat: ShaderMaterial = FxShader.sprite(FxShader.Sprite.CARD, false, 9)
	card_mat.set_shader_parameter("atlas", load(CARDS) as Texture2D)
	cards = _batch(quad, card_mat, CARD_MOST, true)
	notes = _batch(ZoneDraw._quad(0.5), FxShader.sprite(FxShader.Sprite.NOTE, true, 9), NOTES)
	censer = _batch(FxShader.both_sides(ArmsMesh.censer()), solid, 8)
	var ground: PlaneMesh = PlaneMesh.new()
	ground.size = Vector2(2.0, 2.0)
	haze = _batch(ground, FxShader.sprite(FxShader.Sprite.HAZE, false, 2), 8, true)
	var shell: ArrayMesh = ArmsMesh.half_shell()
	_hush_mat = _dome_mat("#9fbde6", "#eef5ff")
	_echo_mat = _dome_mat("#8fb2f0", "#f2f7ff")
	dome_hush = _one(shell, _hush_mat)
	dome_echo = _one(shell, _echo_mat)
	var floor_quad: PlaneMesh = PlaneMesh.new()
	floor_quad.size = Vector2(120.0, 120.0)
	_aura_mat = FxShader.glass(FxShader.Glass.AURA, 5)
	aura = _one(floor_quad, _aura_mat)
	var fan: ArrayMesh = ArmsMesh.fan()
	_beam_mat = _beam_of("#fff2c4", "#ffb347", "#ffd27a")
	_dawn_mat = _beam_of("#fffaf0", "#ffd9a0", "#fff1c0")
	beam = _one(fan, _beam_mat)
	beam_dawn = _one(fan, _dawn_mat)
	lamp = _one(FxShader.both_sides(ArmsMesh.lantern()), solid)
	reset()


func _batch(mesh: Mesh, mat: Material, most: int, custom: bool = false) -> ViewBatch:
	var b: ViewBatch = ViewBatch.new(self, mesh, mat, mini(16, most), custom)
	b.limit = most
	# With a box of its own Godot does not measure every copy again each frame.
	b.mm.custom_aabb = AABB(Vector3(-1.0e6, -1.0e6, -1.0e6), Vector3(2.0e6, 2.0e6, 2.0e6))
	_all.append(b)
	return b


func _one(mesh: Mesh, mat: Material) -> MeshInstance3D:
	var m: MeshInstance3D = MeshInstance3D.new()
	m.mesh = mesh
	m.material_override = mat
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.visible = false
	add_child(m)
	_single.append(m)
	return m


# The browser game's own shaders write their colours unencoded, so a colour given to them shows as its linear value.
static func _raw(hex: String) -> Vector3:
	var l: Color = Color.html(hex).srgb_to_linear()
	return Vector3(l.r, l.g, l.b)


static func _dome_mat(col: String, rim: String) -> ShaderMaterial:
	var m: ShaderMaterial = FxShader.glass(FxShader.Glass.DOME, 6)
	m.set_shader_parameter("col", _raw(col))
	m.set_shader_parameter("rim_col", _raw(rim))
	return m


static func _beam_of(inner: String, mid: String, edge: String) -> ShaderMaterial:
	var m: ShaderMaterial = FxShader.glass(FxShader.Glass.BEAM, 4)
	m.set_shader_parameter("c_in", _raw(inner))
	m.set_shader_parameter("c_mid", _raw(mid))
	m.set_shader_parameter("c_edge", _raw(edge))
	return m


static func _c(hex: String) -> Color:
	return ArtDraw.col(hex)


## A parasol's first turn (the browser game rolls it): the same for a zone and for its closing, from its place.
static func turn_of(x: float, y: float) -> float:
	return ArtDraw.hash01(floorf(x), floorf(y) * 0.01) * TAU


## Whether it paints this zone (else the plain disc).
func has_look(look: String) -> bool:
	return on and art != null and ZONES.has(look)


## A new fight.
func reset() -> void:
	_flash = 0.0
	_cut_at = -9.0
	_cuts.fill(-9.0)
	_cut_next = 0
	road.reset()
	begin()
	finish()


## A new frame: every batch empties, the single pieces hide.
func begin() -> void:
	for b: ViewBatch in _all:
		b.begin()
	for m: MeshInstance3D in _single:
		m.visible = false


## After the fight's effects have added their pieces.
func finish() -> void:
	for b: ViewBatch in _all:
		b.end()


## Copies drawn last frame, with the single pieces (tests and the probe read it).
func shown() -> int:
	var n: int = 0
	for b: ViewBatch in _all:
		n += b.n
	for m: MeshInstance3D in _single:
		n += 1 if m.visible else 0
	return n


## The hits and shots it shows something for: a thread that cuts a foe, the lantern's ninth beat.
func hear(f: Fight, evs: Array[Dictionary]) -> void:
	if not on:
		return
	var h: FightHero = f.mine()
	for ev: Dictionary in evs:
		var type: String = ev["type"]
		if type == "hit":
			var src: String = ev["source"]
			if src != "needle" and src != "loom":
				continue
			var e: Foe = ev["foe"]
			var w: WeaponState = h.ws.get(src)
			if e == null or w == null or not _on_thread(h, w, e, src == "needle" and Wielded.awake(h.armory, "needle")):
				continue
			_cut_at = float(f.steps) * f.dt
			_cuts[_cut_next * 3] = e.x
			_cuts[_cut_next * 3 + 1] = e.y
			_cuts[_cut_next * 3 + 2] = _cut_at
			_cut_next = (_cut_next + 1) % SPARKS
		elif type == "fire" and ev["source"] == "lantern" and ev["hero"] == h:
			var w: WeaponState = h.ws.get("lantern")
			if w != null and h.index == 2 and h.stars >= 3 and w.n > 0 and w.n % 9 == 0:
				_flash = 0.3


static func _near_line(e: Foe, ax: float, ay: float, bx: float, by: float) -> bool:
	var dx: float = bx - ax
	var dy: float = by - ay
	var u: float = clampf(((e.x - ax) * dx + (e.y - ay) * dy) / maxf(1.0, dx * dx + dy * dy), 0.0, 1.0)
	var qx: float = e.x - ax - dx * u
	var qy: float = e.y - ay - dy * u
	var lim: float = e.r + 12.0
	return qx * qx + qy * qy <= lim * lim


static func _on_thread(h: FightHero, w: WeaponState, e: Foe, between: bool) -> bool:
	for i: int in w.pins.size():
		var p: WeaponState.Pin = w.pins[i]
		if _near_line(e, h.x, h.y, p.x, p.y):
			return true
		if between:
			for j: int in range(i + 1, w.pins.size()):
				if _near_line(e, p.x, p.y, w.pins[j].x, w.pins[j].y):
					return true
	return false


## Everything the hero's weapons keep up this frame (between art's begin and end). at: the model's hand (ZERO: none).
func draw(f: Fight, h: FightHero, at: Vector3, dt: float, t: float) -> void:
	if not on or art == null:
		return
	_t = t
	var dual: bool = art.dual_on
	art.dual_on = false
	for z: Attack in f.hero_zones:
		if z.ended:
			continue
		match z.look:
			"parasol":
				_open_parasol(h, z)
			"loopfire":
				_loop_fire(z)
			"inksea":
				_ink_sea(z)
			"smoke":
				_censer(z)
	art.dual_on = dual
	draw_kept(f, h, at, dt, t)


## What hero h's own weapons keep up, without the ground all heroes' weapons leave behind (a companion's: Companions).
func draw_kept(f: Fight, h: FightHero, at: Vector3, dt: float, t: float) -> void:
	if not on or art == null:
		return
	_t = t
	has_hand = at != Vector3.ZERO
	hand = at if has_hand else Vector3(h.x, 30.0, h.y)
	var dual: bool = art.dual_on
	art.dual_on = false
	_needles(h, "needle", pin_jade)
	_needles(h, "loom", pin_gold)
	_waltz(h)
	_lantern(h, dt)
	_kites(h)
	_leaps(f, h)
	_thorn_marks(f, h)
	_sound(h)
	_cinnabar(f, h)
	road.draw(f, h, dt, t)
	art.dual_on = dual


# The state of a weapon held as itself or a forged union (null: not held).
static func state(h: FightHero, id: String) -> WeaponState:
	if h.armory == null or (not Wielded.has(h.armory, id) and not h.armory.fused.has(id)):
		return null
	return h.ws.get(id)


# ---------- the solid pieces ----------

func put_pin(at: Vector3, turn: Basis, s: float, gold: bool) -> void:
	(pin_gold if gold else pin_jade).add_basis(turn.scaled_local(Vector3(s, s, s)), at.x, at.y, at.z, Color.WHITE, Color())


## An open parasol (fold 1; 0 shut) of canopy radius rad (r3x0PutPar). Returns where it stands, for its fringe.
func put_parasol(x: float, y: float, z: float, rad: float, rot: float, fold: float, tilt: float) -> Transform3D:
	var fo: float = maxf(0.06, fold)
	var b: Basis = Basis.from_euler(Vector3(tilt * sin(rot * 0.7), -rot, tilt * cos(rot * 0.7)), EULER_ORDER_XZY)
	b = b.scaled_local(Vector3(rad * fo, rad * (1.0 + 0.9 * (1.0 - fo)), rad * fo))
	parasol.add_basis(b, x, y, z, Color.WHITE, Color())
	return Transform3D(b, Vector3(x, y, z))


## A pin through a foe: its foot, its thickness and its height along LEAN.
func put_spike(foot: Vector3, thick: float, high: float) -> void:
	if high <= 0.0:
		return
	spike.add_basis(Basis(Quaternion(Vector3.UP, LEAN)).scaled_local(Vector3(thick, high, thick)), foot.x, foot.y, foot.z,
			Color.WHITE, Color())


## A card of the picture, w by h, flat on the ground turned by rot or facing the camera (r3x3Card).
func card(cell: int, at: Vector3, w: float, h: float, a: float, flat: bool, rot: float) -> void:
	if a <= 0.01:
		return
	var b: Basis
	if flat:
		var ca: float = cos(rot)
		var sa: float = sin(rot)
		b = Basis(Vector3(ca * w, 0.0, sa * w), Vector3(sa * h, 0.0, -ca * h), Vector3.UP)
	else:
		b = Basis(art.rx * w, art.ux * h, art.cam_basis.z)
	cards.add_basis(b, at.x, at.y, at.z, Color.WHITE, Color(float(cell % 4) * 0.25, 0.5 if cell >= 4 else 0.0, minf(1.0, a), 0.0))


# A plate facing the camera, r times its size.
func put_plate(b: ViewBatch, at: Vector3, r: float) -> void:
	b.add_basis(Basis(art.rx * r, art.ux * r, art.cam_basis.z * r), at.x, at.y, at.z, Color.WHITE, Color())


# ---------- needle, loom, parasol, waltz (r3artx0.js) ----------

func _needles(h: FightHero, id: String, batch: ViewBatch) -> void:
	var w: WeaponState = state(h, id)
	if w == null or w.pins.is_empty():
		return
	var gold: bool = id == "loom"
	var awake: bool = not gold and Wielded.awake(h.armory, "needle")
	_threads(w, awake, gold)
	var s: float = 0.9 if gold else 1.25
	for p: WeaponState.Pin in w.pins:
		if batch.n >= PINS:
			break
		var age: float = p.max_t - p.t
		var a: float = clampf(minf(p.t / 0.3, age / 0.12 + 0.3), 0.0, 1.0)
		var drop: float = maxf(0.0, 1.0 - age / 0.12)
		put_pin(Vector3(p.x, 70.0 * drop * drop, p.y), Basis.from_euler(Vector3(0.05 * sin(_t * 5.0 + p.x), p.x * 0.1,
				0.05 * cos(_t * 4.0 + p.y)), EULER_ORDER_XZY), s, gold)
		_pin_ground(p.x, p.y, a, gold, s)
		if awake:
			_pin_seal(p.x, p.y, a)


# The mark round a standing needle (r3x0PinDeco): its shadow, a soft glow, a thin ring and a glint on the pommel.
func _pin_ground(x: float, z: float, a: float, gold: bool, s: float) -> void:
	art.glow_flat(D, x, z, 0.8, 10.0, _c("#07191c"), 0.38 * a)
	var col: Color = _c("#ffd98a") if gold else _c("#9fe7c8")
	art.glow_bill(A, x, 37.5 * s, z, 5.0 + 1.5 * sin(_t * 6.0 + x), col, 0.6 * a)
	art.line(A, x, 0.0, z, x, 30.0 * s, z, 9.0 * s, 1, false, col, 0.35 * a, 0.15 * a)
	var ground: Color = Color(1.0, 0.935, 0.77) if gold else Color(0.81, 1.0, 0.935)
	art.glow_flat(A, x, z, 1.3, 20.0, ground, 0.3 * a)
	art.arc(A, x, z, 1.4, 16.9, 0.0, TAU, 1.4, 0.0, ground, 0.85 * a, 0.85 * a)


# A split jade-and-gold seal under each awakened needle (r3x0Seal).
func _pin_seal(x: float, z: float, a: float) -> void:
	for i: int in 3:
		var b: float = _t * 0.92 + float(i) * TAU / 3.0
		var ca: float = cos(b)
		var sa: float = sin(b)
		art.arc(S, x, z, 2.0, 22.0, b + 0.14, b + 1.98, 5.0, 0.0, _c("#075253"), a * 0.86, a * 0.86)
		art.arc(A, x, z, 2.3, 22.0, b + 0.14, b + 1.98, 2.5, 0.0, _c("#63ffdf"), a, a * 0.4)
		art.quad(S, x + ca * 16.0, 2.0, z + sa * 16.0, a, x + ca * 22.0 - sa * 3.0, 3.0, z + sa * 22.0 + ca * 3.0, a,
				x + ca * 22.0 + sa * 3.0, 3.0, z + sa * 22.0 - ca * 3.0, a, x + ca * 30.0, 4.0, z + sa * 30.0, a, _c("#ffcb68"))
	art.line(A, x, 17.0, z, x, 72.0, z, 13.0, 2, false, _c("#69e7dc"), 0.61 * a, 0.0)
	art.line(A, x - 8.0, 47.0, z, x + 8.0, 47.0, z, 1.5, 0, false, _c("#ffdc78"), 0.7 * a, 0.7 * a)
	art.line(A, x, 42.0, z, x, 62.0, z, 2.4, 2, false, _c("#ffdc78"), a, 0.0)


func _threads(w: WeaponState, between: bool, gold: bool) -> void:
	var fl: float = clampf(1.0 - (_t - _cut_at) / 0.25, 0.0, 1.0)
	var glow: Color = _c("#ffd98a") if gold else _c("#81ffe1")
	var core: Color = _c("#fffaf0") if gold else _c("#eafff6")
	var hy: float = 21.0 if gold else 26.0
	var al: float = minf(1.0, 2.2 / sqrt(maxf(1.0, float(w.pins.size())))) if gold else 1.0
	var from: Vector3 = Vector3(hand.x, clampf(hand.y, 14.0, 60.0), hand.z)
	for i: int in w.pins.size():
		var p: WeaponState.Pin = w.pins[i]
		if p.max_t - p.t < 0.1:
			continue
		_thread(from, Vector3(p.x, hy, p.y), glow, core, fl, float(i) * 2.1, al, between)
	if between:
		for i: int in w.pins.size():
			for j: int in range(i + 1, w.pins.size()):
				_thread(Vector3(w.pins[i].x, hy, w.pins[i].y), Vector3(w.pins[j].x, hy, w.pins[j].y), glow, core, fl,
						float(i) + float(j) * 1.7, al, true)
	art.glow_bill(A, from.x, from.y, from.z, 5.0 + 4.0 * fl, glow, 0.6 + 0.3 * fl)
	for i: int in SPARKS:
		var age: float = _t - _cuts[i * 3 + 2]
		if age < 0.0 or age > 0.2:
			continue
		var k: float = 1.0 - age / 0.2
		var x: float = _cuts[i * 3]
		var z: float = _cuts[i * 3 + 1]
		var r: float = 10.0 * k
		art.glow_bill(A, x, 16.0, z, 14.0 * k, glow, 0.6 * k)
		art.line(A, x - r, 16.0, z, x + r, 16.0, z, 2.2, 2, false, Color.WHITE, k, k)
		art.line(A, x, 16.0 - r, z, x, 16.0 + r, z, 2.2, 1, false, Color.WHITE, k, k)


# A thread of sword light: a soft glow, a bright core, its trace on the ground (r3x0Thread); stitched: awakened.
func _thread(a: Vector3, b: Vector3, glow: Color, core: Color, fl: float, ph: float, al: float, stitched: bool) -> void:
	for i: int in 6:
		var u: float = float(i) / 5.0
		art.px[i] = lerpf(a.x, b.x, u)
		art.py[i] = lerpf(a.y, b.y, u) + sin(PI * u) * 1.3 * sin(_t * 13.0 + ph + u * 9.0)
		art.pz[i] = lerpf(a.z, b.z, u)
	if stitched:
		art.strip(S, 6, 5.0, 0, false, _c("#043e49"), 0.92, 0.92)
	art.strip(A, 6, 7.0 + 4.0 * fl, 1, false, glow, (0.32 + 0.3 * fl) * al, (0.32 + 0.3 * fl) * al)
	art.strip(S, 6, 1.7 + 0.9 * fl, 0, false, core, 0.9 * al, 0.9 * al)
	art.line(A, a.x, 1.3, a.z, b.x, 1.3, b.z, 6.0, 1, true, glow, (0.1 + 0.1 * fl) * al, (0.1 + 0.1 * fl) * al)
	if stitched:
		_stitch(a, b, ph, fl)


# Heaven-Stitching Needle: a gold shuttle sews a loose helix round the taut thread (r3x0Stitch).
func _stitch(a: Vector3, b: Vector3, phase: float, fl: float) -> void:
	var dx: float = b.x - a.x
	var dz: float = b.z - a.z
	var dd: float = sqrt(dx * dx + dz * dz)
	if dd < 15.0:
		return
	var n: int = 26
	var r: float = minf(8.0, dd * 0.063)
	for i: int in n + 1:
		var u: float = float(i) / float(n)
		var w: float = sin(u * PI) * r
		var q: float = u * 4.0 * PI - phase - _t * 4.0
		var bend: float = w * sin(q) / dd
		art.px[i] = a.x + u * dx - dz * bend
		art.py[i] = lerpf(a.y, b.y, u) + w * cos(q)
		art.pz[i] = a.z + u * dz + dx * bend
	art.strip(S, n + 1, 2.6, 1, false, _c("#8d5118"), 0.84, 0.84)
	art.strip(A, n + 1, 1.55, 1, false, _c("#ffd989"), 0.86, 0.86)
	var u: float = fmod(_t * 0.74 + phase, 1.0)
	var y: float = lerpf(a.y, b.y, u)
	var w: float = 3.0 + fl * 1.7
	var ln: float = minf(dd * 0.15, 13.0)
	var x: float = a.x + u * dx
	var z: float = a.z + u * dz
	var nx: float = dx / dd
	var nz: float = dz / dd
	art.glow_bill(A, x, y, z, 14.0 + fl * 9.0, _c("#45fff1"), 0.45)
	art.quad(A, x - nx * ln, y, z - nz * ln, 0.2, x - nz * w, y + 2.0, z + nx * w, 1.0, x + nz * w, y - 2.0, z - nx * w, 1.0,
			x + nx * ln, y, z + nz * ln, 0.8, _c("#ffef9e"))


func _open_parasol(h: FightHero, z: Attack) -> void:
	var age: float = z.max_life - z.life
	var open: float = minf(1.0, age / 0.15)
	var fa: float = clampf(z.life / maxf(z.max_life, 0.001) * 4.0, 0.0, 1.0)
	var rot: float = turn_of(z.x, z.y) + age * 2.4
	var awake: bool = Wielded.awake(h.armory, "parasol")
	_swirl(z.x, z.y, z.r, fa, _c("#f7a8b8"))
	if awake:
		ArtLooksHero.bloom(art, z.x, z.y, z.r, fa * open, rot, -1.0)
	art.glow_flat(D, z.x, z.y, 0.9, z.r * 0.5 * (0.6 + 0.4 * open), _c("#2a0f18"), 0.4 * fa)
	_rain(z.x, z.y, z.r * 0.85, 50.0, 0.85 * fa, z.x * 0.01, 12)
	if parasol.n < PARASOLS:
		var at: Transform3D = put_parasol(z.x, 56.0, z.y, z.r * 0.55 * (0.6 + 0.4 * open), rot, 1.0, 0.08)
		if awake:
			_fringe(at, rot, fa * open)


# Blossom Rain Waltz: two parasols that never close and a faint path to each.
func _waltz(h: FightHero) -> void:
	var w: WeaponState = state(h, "waltz")
	if w == null:
		return
	var r: float = 150.0 * h.stats.get_stat("area")
	for i: int in w.orbs.size():
		var o: WeaponState.Orb = w.orbs[i]
		if o.toss > 0.0:
			continue
		art.line(A, h.x, 1.2, h.y, o.x, 1.2, o.y, 16.0, 1, true, _c("#ff8fb5"), 0.12, 0.12)
		_swirl(o.x, o.y, r, 1.0, _c("#ff8fb5"))
		art.glow_flat(D, o.x, o.y, 0.9, r * 0.42, _c("#2a0f18"), 0.35)
		_rain(o.x, o.y, r * 0.85, 54.0, 0.8, float(i) * 3.3, 14)
		if parasol.n < PARASOLS:
			put_parasol(o.x, 60.0, o.y, r * 0.45, float(i) * PI + _t * 1.6, 1.0, 0.07)


# The pull under a parasol: a ring, a soft disc and two ribbons winding inward (r3x0Swirl).
func _swirl(x: float, z: float, r: float, al: float, col: Color) -> void:
	art.glow_flat(A, x, z, 1.0, r, col, 0.1 * al)
	art.arc(A, x, z, 1.5, r, 0.0, TAU, 1.6, 0.0, col, 0.22 * al, 0.22 * al)
	for k: int in 2:
		for i: int in 12:
			var s: float = float(i) / 11.0
			var a: float = -_t * 2.2 + float(k) * PI + s * 2.2
			var d: float = r * (0.95 - 0.55 * s)
			art.px[i] = x + cos(a) * d
			art.py[i] = 2.0 + 3.0 * s
			art.pz[i] = z + sin(a) * d
		art.strip(A, 12, 6.0, 4, true, col, 0.05 * al, 0.55 * al)


# Needle rain under a parasol: short strokes falling from the canopy, a small ring where each lands (r3x0Rain).
func _rain(x: float, z: float, r: float, top: float, al: float, sd: float, n: int) -> void:
	var col: Color = _c("#ffe9f0")
	for i: int in n:
		var ph: float = _t * 2.4 + float(i) * 0.37 + sd
		var cyc: float = floorf(ph)
		var f: float = ph - cyc
		var a: float = float(i) * 2.4 + cyc * 1.7
		var d: float = r * (0.2 + 0.75 * fposmod(float(i) * 0.61 + cyc * 0.29, 1.0))
		var px: float = x + cos(a) * d
		var pz: float = z + sin(a) * d
		var y: float = top * (1.0 - f)
		art.line(A, px, y + 11.0, pz, px, y, pz, 1.7, 0, false, col, 0.15 * al, 0.9 * al)
		if f > 0.8:
			var k: float = 0.6 * al * (1.0 - f) / 0.2
			art.arc(A, px, pz, 1.0, 2.0 + 9.0 * (f - 0.8) / 0.2, 0.0, TAU, 1.2, 0.0, col, k, k)


# Gold piping and silk pendants along the awakened canopy's rim, on its own ribs (r3x0Fringe).
func _fringe(at: Transform3D, rot: float, al: float) -> void:
	for i: int in 10:
		var p: Vector3 = Vector3.ZERO
		for j: int in 5:
			var a: float = (float(i) + float(j) * 0.25) * TAU / 10.0
			var r: float = 1.0 - 0.12 * sin(float(j) * PI * 0.25)
			p = at * Vector3(cos(a) * r, -0.01, sin(a) * r)
			art.px[j] = p.x
			art.py[j] = p.y
			art.pz[j] = p.z
		art.strip(S, 5, 2.9, 0, true, _c("#8b381e"), al, 0.88 * al)
		art.strip(A, 5, 1.7, 0, true, _c("#ffda79"), 0.95 * al, 0.7 * al)
		var q: float = float(i + 1) * TAU / 10.0 + rot
		var dx: float = 6.0 * sin(q)
		var dz: float = -6.0 * cos(q)
		var l: float = p.y - 11.0 - sin(2.0 * rot + float(i)) * 1.5
		art.glow_bill(A, p.x, p.y, p.z, 6.0, _c("#ffdf8f"), al * 0.8)
		if i % 2 == 0:
			art.line(A, p.x, p.y, p.z, p.x + dx, l, p.z + dz, 1.45, 0, false, _c("#ffdf8f"), al, 0.76 * al)
			art.line(S, p.x + dx, l, p.z + dz, p.x + 2.0 * dx, l - 12.0, p.z + 2.0 * dz, 5.0, 3, false, _c("#ad1045"), al, 0.91 * al)
			art.line(A, p.x + dx, l, p.z + dz, p.x + 2.0 * dx, l - 12.0, p.z + 2.0 * dz, 3.6, 3, false, _c("#ff6982"), al, 0.68 * al)
			art.glow_bill(A, p.x + dx, l, p.z + dz, 4.0, _c("#ffe1a7"), al)


# ---------- lantern, dawn, thorn, briar (r3artx1.js) ----------

func _lantern(h: FightHero, dt: float) -> void:
	_flash = maxf(0.0, _flash - dt)
	var w: WeaponState = state(h, "dawn")
	var dawn: bool = w != null and w.r > 0.0
	if not dawn:
		w = state(h, "lantern")
	if w == null or not (w.r > 0.0) or is_nan(w.a):
		return
	var m: MeshInstance3D = beam_dawn if dawn else beam
	var mat: ShaderMaterial = _dawn_mat if dawn else _beam_mat
	mat.set_shader_parameter("sun", 1.0 if not dawn and Wielded.awake(h.armory, "lantern") else 0.0)
	mat.set_shader_parameter("turn", w.a)
	mat.set_shader_parameter("half_w", w.half)
	mat.set_shader_parameter("reach", w.r)
	mat.set_shader_parameter("alpha", 0.26 if dawn else 0.34)
	mat.set_shader_parameter("time", _t)
	mat.set_shader_parameter("flash", _flash / 0.3)
	m.transform = Transform3D(Basis.IDENTITY, Vector3(h.x, 1.4, h.y))
	m.visible = true
	# The iron lantern hangs from the hand and swings.
	var ca: float = cos(w.a)
	var sa: float = sin(w.a)
	var at: Vector3 = Vector3(hand.x, clampf(hand.y, 30.0, 70.0), hand.z) if has_hand \
			else Vector3(h.x + ca * 6.0 - sa * 20.0, 36.0, h.y + sa * 6.0 + ca * 20.0)
	var s: float = 1.45 if dawn else 1.3
	at.y = maxf(at.y, 26.0 * s + 3.0)
	var walk: float = 0.12 * sin(_t * 9.0) if h.moving else 0.0
	var turn: Basis = Basis.from_euler(Vector3(sin(_t * 5.0) * 0.16, -w.a, sin(_t * 3.1) * 0.1 + walk), EULER_ORDER_YXZ)
	lamp.transform = Transform3D(turn.scaled_local(Vector3(s, s, s)), at)
	lamp.visible = true
	var pulse: float = 1.0 + 0.06 * sin(_t * 7.0) + _flash * 2.0
	art.sprite(1, at.x, at.y - 19.0 * s, at.z + 2.0, (46.0 if dawn else 38.0) * pulse, _c("#9a8a60") if dawn else _c("#a0682a"), 1.0)


# The awakened thorn's leap from a kill: a serrated afterimage of the dart (r3x1Leap).
func _leaps(f: Fight, h: FightHero) -> void:
	if not Wielded.awake(h.armory, "thorn"):
		return
	for s: Attack in f.hero_shots:
		if s.ended or s.source != "thorn" or not s.fresh:
			continue
		var ca: float = cos(s.a)
		var sa: float = sin(s.a)
		var d: float = minf(1.0, s.age * 18.0)
		var al: float = clampf(s.life * 8.0, 0.0, 1.0)
		for i: int in 2:
			var side: float = -1.0 if i == 0 else 1.0
			var tx: float = s.x - ca * 57.0 * d - sa * side * 8.0
			var tz: float = s.y - sa * 57.0 * d + ca * side * 8.0
			var mx: float = s.x - ca * 16.0 * d - sa * side * 13.0
			var mz: float = s.y - sa * 16.0 * d + ca * side * 13.0
			var nx: float = s.x + ca * 18.0
			var nz: float = s.y + sa * 18.0
			art.tri(S, nx, 24.0, nz, al, s.x - ca * 4.0, 24.0, s.y - sa * 4.0, al, mx, 24.0, mz, al, _c("#371848"))
			art.line(A, mx, 24.0, mz, nx, 24.0, nz, 2.7, 2, true, _c("#e371ff"), al, al)
			art.tri(A, s.x, 24.0, s.y, al, mx, 24.0, mz, al * 0.2, tx, 24.0, tz, 0.0, _c("#ff437f"))


# Night of Thorns: a small violet thorn over a riddled foe for each it carries (six at most).
func _thorn_marks(f: Fight, h: FightHero) -> void:
	if not h.armory.fused.has("briar"):
		return
	for e: Foe in f.foes:
		if e.thorns <= 0 or e.dead or not (e.hp > 0.0):
			continue
		var n: int = mini(6, e.thorns)
		var y: float = _head(e) + 5.0 + sin(_t * 4.0 + e.x * 0.05)
		for j: int in n:
			mark.add(e.x - float(n - 1) * 5.0 + float(j) * 10.0, y, e.y, 3.4, 13.0, 3.4, 0.0, Color.WHITE)


static func _head(e: Foe) -> float:
	return (3.42 if e.boss else 2.72) * e.r


# The Paper Kite (the wider arsenal; the browser game has none): the kite itself high on its circle, banking as it
# turns, its two tails and the string to the hero's hand.
func _kites(h: FightHero) -> void:
	var w: WeaponState = state(h, "kite")
	if w == null:
		return
	for i: int in w.orbs.size():
		var o: WeaponState.Orb = w.orbs[i]
		var y: float = 78.0 + 6.0 * sin(_t * 2.3 + i * 2.0)
		var turn: Basis = Basis.from_euler(Vector3(0.0, -o.a, 0.0)) * Basis(Vector3.RIGHT, 0.5 + 0.1 * sin(_t * 3.1 + i)) \
				* Basis(Vector3.BACK, 0.42)
		kite.add_basis(turn.scaled_local(Vector3(27.0, 27.0, 27.0)), o.x, y, o.y, Color.WHITE, Color())
		var ca: float = cos(o.a)
		var sa: float = sin(o.a)
		for j: int in [-1, 1]:
			for k: int in 11:
				var u: float = k / 10.0
				var off: float = j * (4.0 + u * 5.0) + sin(u * 7.0 - _t * 8.0 + j) * 6.0 * u
				var back: float = 25.0 + u * 56.0
				# On its circle the tail curls after it.
				var bend: float = back * back * 0.003
				art.px[k] = o.x - ca * back - sa * (off + bend)
				art.py[k] = y - 12.0 - u * 15.0 + 4.0 * sin(u * 6.0 - _t * 6.0)
				art.pz[k] = o.y - sa * back + ca * (off + bend)
			art.strip(S, 11, 5.0, 0, false, _c("#d2452f") if j > 0 else _c("#f0c25a"), 0.95, 0.35)
		art.line(S, hand.x, maxf(8.0, hand.y), hand.z, o.x, y - 3.0, o.y, 1.1, 0, false, _c("#efe6d2"), 0.55, 0.75)
		art.glow_flat(D, o.x, o.y, 1.1, 20.0, _c("#07191c"), 0.4)


# ---------- chord, hush, calm, duet, echo (r3artx2.js) ----------

func _sound(h: FightHero) -> void:
	_dome(dome_hush, _hush_mat, state(h, "hush"), Wielded.awake(h.armory, "hush"))
	_dome(dome_echo, _echo_mat, state(h, "echo"), false)
	var w: WeaponState = state(h, "chord")
	var chord: float = minf(1.0, w.charge) if w != null else 0.0
	var calm: float = 0.0
	var quiet: int = h.armory.passives.get("calm", 0)
	if quiet > 0:
		calm = 1.0 if h.still >= 0.5 else clampf(h.calm / 0.25, 0.0, 1.0)
	if chord > 0.0 or calm > 0.0:
		aura.visible = true
		aura.transform = Transform3D(Basis.IDENTITY, Vector3(h.x, 2.5, h.y))
		_aura_mat.set_shader_parameter("time", _t)
		_aura_mat.set_shader_parameter("calm", calm)
		_aura_mat.set_shader_parameter("chord", 1.0 if chord > 0.0 else 0.0)
		_aura_mat.set_shader_parameter("charge", chord)
		_aura_mat.set_shader_parameter("full", 1.0 if chord >= 1.0 else 0.0)
		if chord > 0.0 and has_hand:
			art.glow_bill(A, hand.x, maxf(8.0, hand.y), hand.z, 6.0 + 8.0 * chord, _c("#ffe9a0") if chord >= 1.0 else _c("#a8ccff"),
					0.35 + 0.45 * chord)
	w = state(h, "duet")
	if w != null and w.notes >= 1.0:
		var n: int = mini(NOTES, int(w.notes))
		var r: float = 40.0 + float(n) * 1.5
		var col: Color = (_c("#ffe9a0") if n >= 12 else _c("#a8ccff")).srgb_to_linear()
		for i: int in n:
			var a: float = _t * 2.6 + float(i) * TAU / float(n)
			var x: Vector3 = Vector3(cos(a), sin(a), 0.0) * 26.0
			notes.add_basis(Basis(x, Vector3(-x.y, x.x, 0.0), Vector3(0.0, 0.0, 26.0)), h.x + cos(a) * r,
					30.0 + 5.0 * sin(_t * 3.0 + float(i) * 1.7), h.y + sin(a) * r, col, Color())


# A dome of sound over her: a low half shell that brightens as it grows (r3x2Dome); awake: its eight petals.
func _dome(m: MeshInstance3D, mat: ShaderMaterial, w: WeaponState, awake: bool) -> void:
	if w == null or not (w.grow > 0.0) or not (w.dome_r > 0.0):
		return
	var g: float = minf(1.0, w.grow)
	m.visible = true
	m.position = Vector3(w.dome_x, 0.0, w.dome_y)
	m.scale = Vector3(w.dome_r, w.dome_r * ArtLooksHero.DOME_H, w.dome_r)
	mat.set_shader_parameter("time", _t)
	mat.set_shader_parameter("alpha", minf(1.0, g * 3.0))
	mat.set_shader_parameter("grown", g)
	mat.set_shader_parameter("full", 1.0 if g >= 1.0 else 0.0)
	mat.set_shader_parameter("petal", g if awake else 0.0)


# ---------- loop, writ, inksea, ledger (r3artx3.js) ----------

func _cinnabar(f: Fight, h: FightHero) -> void:
	_path(h, state(h, "loop"))
	_path(h, state(h, "inksea"))
	var w: WeaponState = state(h, "writ")
	if w != null:
		_cases(w, false, Wielded.awake(h.armory, "writ"))
	w = state(h, "ledger")
	if w != null:
		for e: Foe in f.foes:
			if e.dead or not (e.hp > 0.0) or e.statuses == null or not e.statuses.has("indicted"):
				continue
			card(TAG, Vector3(e.x + e.r * 0.6, _head(e) + 4.0, e.y), 11.0, 11.0, 0.95, false, 0.0)
		_cases(w, true, false)


# The line she draws: its last points to the brush at her feet, and a glint in her brush hand (r3x3Path).
func _path(h: FightHero, w: WeaponState) -> void:
	if w == null or w.pts_x.is_empty():
		return
	var n: int = w.pts_x.size()
	var m: int = mini(n, 78)
	for i: int in m:
		art.px[i] = w.pts_x[n - m + i]
		art.py[i] = 1.6
		art.pz[i] = w.pts_y[n - m + i]
	art.px[m] = h.x
	art.py[m] = 1.6
	art.pz[m] = h.y
	art.strip(S, m + 1, 5.0, 0, true, _c("#b8200e"), 0.3, 1.0)
	var j: int = 0
	for i: int in range(0, m, 2):
		art.px[j] = w.pts_x[n - m + i]
		art.py[j] = 1.4
		art.pz[j] = w.pts_y[n - m + i]
		j += 1
	art.px[j] = h.x
	art.py[j] = 1.4
	art.pz[j] = h.y
	art.strip(A, j + 1, 16.0, 0, true, _c("#ff7a4a"), 0.06, 0.45)
	art.glow_flat(A, h.x, h.y, 2.0, 16.0, _c("#ff6a3d"), 0.5)
	art.glow_bill(A, h.x, 4.0, h.y, 5.0, _c("#ffe0c8"), 0.9)
	if has_hand:
		art.glow_bill(A, hand.x, maxf(8.0, hand.y), hand.z, 7.0 + 2.0 * sin(_t * 10.0), _c("#ff6a3d"), 0.65)


# The accused: the ring that fills with the harm done to them, the time left round it, the tablet over them.
func _cases(w: WeaponState, ledger: bool, awake: bool) -> void:
	for i: int in w.cases.size():
		var k: WeaponState.Case = w.cases[i]
		var e: Foe = k.foe
		if e == null or e.dead or not (e.hp > 0.0):
			continue
		var r: float = e.r + 12.0
		var f: float = clampf((k.hp0 - e.hp) / maxf(k.need, 0.001), 0.0, 1.0)
		var top: float = -PI / 2.0
		art.arc(D, e.x, e.y, 1.8, r, 0.0, TAU, 5.0, 0.0, _c("#2a1d14"), 0.5, 0.5)
		if f > 0.0:
			art.arc(S, e.x, e.y, 2.2, r, top, top + TAU * f, 4.5, 0.0, _c("#e0402a"), 0.95, 0.95)
		var left: float = clampf(k.t / (k.big_t if k.big_t > 0.0 else 4.0), 0.0, 1.0)
		if left > 0.0:
			art.arc(A, e.x, e.y, 2.4, r + 7.0, top, top + TAU * left, 1.8, 0.0, _c("#f4e6b8"), 0.7, 0.7)
		var y: float = _head(e) + 20.0 + sin(_t * 4.0 + float(i)) * 2.5
		if f > 0.75:
			art.glow_bill(A, e.x, y, e.y, 24.0, _c("#e0402a"), 0.5 + 0.3 * sin(_t * 18.0))
		if awake:
			for s: int in 2:
				var side: float = -1.0 if s == 0 else 1.0
				for j: int in 6:
					var t: float = float(j) * 0.2
					art.px[j] = e.x + side * (10.0 + 10.0 * t) + 5.0 * t * sin(_t * 8.0 - t * 5.0 + float(i))
					art.py[j] = y - 3.0 - 26.0 * t
					art.pz[j] = e.y - t * 4.0
				art.strip(S, 6, 7.0, 2, false, _c("#c12a13"), 1.0, 0.66)
				art.strip(A, 6, 2.0, 2, false, _c("#ffbd52"), 0.95, 0.4)
		card(TABLET_BU if ledger else TABLET_PAN, Vector3(e.x, y + 6.0, e.y), 46.0, 46.0, 1.0, false, 0.0)


# Sentence Without Appeal: the closed circle burns, with flames along the line that was drawn (r3x3LoopFire).
func _loop_fire(z: Attack) -> void:
	var a: float = clampf(z.life / maxf(z.max_life, 0.001) * 3.0, 0.0, 1.0)
	var pts: PackedFloat64Array = z.pts
	art.dual_on = true
	art.glow_flat(A, z.x, z.y, 1.5, z.r * 1.1, _c("#ff6a3d"), 0.09 * a)
	if pts.size() < 6:
		art.ring(A, z.x, z.y, 2.0, z.r, 3.0, _c("#ff8a3a"), 0.6 * a)
		art.dual_on = false
		return
	var fl: float = 0.13 + 0.045 * sin(_t * 11.0)
	ArtLooksHero.fill(art, S, pts, z.x, z.y, 1.1, _c("#380612"), 0.7 * a, 0.79 * a)
	ArtLooksHero.fill(art, A, pts, z.x, z.y, 1.3, _c("#ff2b0f"), fl * 0.15 * a, fl * 3.4 * a)
	ArtLooksHero.curtain(art, A, pts, 34.0, _c("#ff7218"), 0.46 * a, true, _t)
	ArtLooksHero.edge(art, A, pts, 1.6, 4.0, _c("#ff9230"), 0.79 * a)
	var n: int = pts.size() >> 1
	var step: int = maxi(1, ceili(float(n) / 20.0))
	for i: int in range(0, n, step):
		var j: int = (i + 1) % n
		var x: float = pts[2 * i]
		var q: float = pts[2 * i + 1]
		var dx: float = pts[2 * j] - x
		var dz: float = pts[2 * j + 1] - q
		var ln: float = maxf(1.0, sqrt(dx * dx + dz * dz))
		dx /= ln
		dz /= ln
		var ph: float = _t * 8.0 + float(i) * 2.4
		var h: float = 35.0 + 16.0 * sin(ph * 0.72) + 8.0 * cos(float(i) * 27.0)
		for l: int in 9:
			var t: float = float(l) / 8.0
			var sw: float = t * (24.0 * t + 9.0 * sin(ph - t * 7.0))
			art.px[l] = x + dx * sw
			art.py[l] = 1.0 + t * h
			art.pz[l] = q + dz * sw
		art.strip(S, 9, 14.0, 4, false, _c("#b71607"), 0.82 * a, 0.36 * a)
		art.strip(A, 9, 10.0, 4, false, _c("#ff660f"), 0.95 * a, 0.14 * a)
		art.strip(A, 7, 5.0, 2, false, _c("#ffe576"), a, 0.14 * a)
		var t: float = fmod(_t * 1.4 + float(i) * 0.717, 1.0)
		var bx: float = x + dx * (6.0 + t * 21.0)
		var bz: float = q + dz * (6.0 + t * 21.0)
		art.line(A, bx, 12.0 + t * 43.0, bz, bx + dx * 5.0, 22.0 + t * 43.0, bz + dz * 5.0, 3.0, 2, false, _c("#ffe576"), (1.0 - t) * a, 0.0)
	var turn: int = int(floorf(_t * 6.0))
	for i: int in n:
		if (i + turn) % 4 == 0:
			continue
		var j: int = (i + 1) % n
		art.line(A, pts[2 * i] * 0.87 + z.x * 0.13, 2.0, pts[2 * i + 1] * 0.87 + z.y * 0.13, pts[2 * j] * 0.87 + z.x * 0.13, 2.0,
				pts[2 * j + 1] * 0.87 + z.y * 0.13, 2.1, 0, true, _c("#ffbd67"), 0.54 * a, 0.72 * a)
	var r: float = minf(56.0, z.r * 0.42)
	for i: int in 4:
		var b: float = float(i) * PI / 2.0 + _t * 0.95
		art.arc(A, z.x, z.y, 2.0, r, b - 1.4, b, 7.0, 1.0, _c("#ff3817"), 0.0, 0.65 * a)
		art.arc(A, z.x, z.y, 3.0, r + 3.0, b - 1.3, b, 2.0, 2.0, _c("#ffbf51"), 0.03, a)
		art.glow_bill(A, z.x + cos(b) * (r + 3.0), 4.0, z.y + sin(b) * (r + 3.0), 7.0, _c("#ffbf51"), a * 0.82)
	art.dual_on = false


# Encircling Sea of Ink: the shape flooded with ink, a crawling cinnabar rim, embers rising (r3x3InkSea).
func _ink_sea(z: Attack) -> void:
	var a: float = clampf(minf(z.life / maxf(z.max_life, 0.001) * 3.0, (z.max_life - z.life) / 0.25), 0.0, 1.0)
	var pts: PackedFloat64Array = z.pts
	if pts.size() < 6:
		art.glow_flat(D, z.x, z.y, 1.2, z.r, _c("#120f0d"), 0.6 * a)
		return
	art.dual_on = true
	ArtLooksHero.fill(art, D, pts, z.x, z.y, 1.2, _c("#120f0d"), 0.7 * a, 0.6 * a)
	var ph: float = fposmod(_t * 0.6 + z.x * 0.003, 1.0)
	art.ring(D, z.x, z.y, 1.4, z.r * (0.2 + 0.6 * ph), 2.5, _c("#5a4a40"), 0.45 * a * (1.0 - ph))
	var n: int = pts.size() >> 1
	var sh: int = int(floorf(_t * 6.0))
	for i: int in n:
		if (i + sh) % 2 != 0:
			continue
		var j: int = (i + 1) % n
		art.line(A, pts[2 * i], 1.8, pts[2 * i + 1], pts[2 * j], 1.8, pts[2 * j + 1], 3.4, 0, true, _c("#e0704a"), 0.85 * a, 0.85 * a)
	var ea: float = (0.6 + 0.3 * sin(_t * 9.0)) * a
	for i: int in range(0, n, 3):
		var rise: float = fmod(_t * 18.0 + float(i) * 3.0, 14.0) * 2.0
		art.glow_bill(A, pts[2 * i], 3.0 + rise, pts[2 * i + 1], 4.5, _c("#ff8a3a"), ea * (1.0 - rise / 30.0))
	art.dual_on = false


# Incense Censer: a bronze hill censer set down beside the hero, breathing incense. The smoke climbs from its lid in
# three curling threads, sinks and creeps outward along the ground to the edge of its reach; awakened (it burns) the
# lid glows and embers rise. The browser game has no such weapon: this is the game's own design.
func _censer(z: Attack) -> void:
	var age: float = maxf(0.0, z.max_life - z.life)
	var a: float = clampf(minf(z.life / 0.5, age / 0.3), 0.0, 1.0)
	if a <= 0.0:
		return
	var hot: bool = z.burn > 0.0
	var ph: float = ArtDraw.hash01(floorf(z.x), floorf(z.y) * 0.01) * TAU
	haze.add_basis(Basis.from_scale(Vector3(z.r, 1.0, z.r)), z.x, 1.2, z.y, Color.WHITE, Color(_t + ph, a, 1.0 if hot else 0.0, 0.0))
	# It lands with a small bounce, and sinks away with its smoke.
	var fall: float = maxf(0.0, 1.0 - age / 0.22)
	var land: float = 0.12 * sin(clampf((age - 0.22) / 0.2, 0.0, 1.0) * PI)
	var s: float = 1.25 * clampf(z.life / 0.3, 0.0, 1.0)
	var x: float = z.x - 30.0
	var q: float = z.y - 16.0
	var y: float = fall * fall * 60.0
	censer.add_basis(Basis.from_scale(Vector3(s * (1.0 + land), s * (1.0 - land), s * (1.0 + land))), x, y, q, Color.WHITE,
			Color())
	var top: float = y + 36.0 * s
	var pulse: float = 0.75 + 0.25 * sin(_t * 5.0 + ph)
	art.sprite(1, x, y + 21.0 * s, q + 4.0, 40.0 if hot else 26.0, _c("#ff7a2a") if hot else _c("#b8622a"), (0.7 if hot else 0.4) * pulse * a)
	var pale: Color = _c("#efe3d2") if hot else _c("#e6dcf4")
	for i: int in 3:
		var p: float = ph + float(i) * TAU / 3.0
		for k: int in 13:
			var u: float = float(k) / 12.0
			var curl: float = u * u * 20.0 + u * 5.0
			art.px[k] = x + sin(u * 7.0 - _t * 1.9 + p) * curl + u * 10.0
			art.py[k] = top + u * (82.0 + 14.0 * float(i))
			art.pz[k] = q + cos(u * 5.0 - _t * 1.5 + p) * curl * 0.6
		art.strip(S, 13, 19.0 + 4.0 * float(i), 3, false, pale, 0.62 * a, 0.0)
		art.strip(A, 13, 3.0, 1, false, pale, 0.34 * a, 0.0)
	# Thin threads of smoke creeping out along the ground to the edge.
	for i: int in 6:
		var u0: float = fmod(_t * 0.2 + float(i) * 0.618, 1.0)
		var b0: float = float(i) * TAU / 6.0 + ph + _t * 0.1
		for k: int in 15:
			var u: float = u0 * 0.55 + float(k) * 0.03
			var b: float = b0 + u * 2.2 + 0.12 * sin(u * 14.0 + _t * 1.3)
			var d: float = z.r * (0.12 + 0.82 * u)
			art.px[k] = z.x + cos(b) * d
			art.py[k] = 7.0 + 3.0 * sin(u * 9.0 + _t * 1.6 + float(i))
			art.pz[k] = z.y + sin(b) * d
		art.strip(S, 15, 8.0, 4, false, pale, 0.12 * sin(u0 * PI) * a, 0.5 * sin(u0 * PI) * a)
	for i: int in (9 if hot else 4):
		var u: float = fmod(_t * 0.55 + float(i) * 0.382, 1.0)
		var b: float = ph + float(i) * 2.4 + u * 3.0
		art.glow_bill(A, x + cos(b) * (4.0 + 16.0 * u), top - 8.0 + 62.0 * u, q + sin(b) * (4.0 + 9.0 * u), 3.4 if hot else 2.4,
				_c("#ff9a45") if hot else _c("#ffd59a"), (1.0 - u) * a)


## One of each piece, for the warm-up behind the lobby (WorldView.prewarm): their shaders compile then.
func warm(yes: bool) -> void:
	begin()
	if yes:
		var tiny: Basis = Basis.from_scale(Vector3(0.05, 0.05, 0.05))
		for b: ViewBatch in _all:
			b.add_basis(tiny, 0.0, -20.0, 0.0, Color(0.0, 0.0, 0.0), Color(0.0, 0.0, 0.02, 0.0))
		for m: MeshInstance3D in _single:
			m.transform = Transform3D(tiny, Vector3(0.0, -20.0, 0.0))
			m.visible = true
	else:
		# Back to their own size, or whatever only moves a piece would show it tiny for the whole session.
		for m: MeshInstance3D in _single:
			m.transform = Transform3D.IDENTITY
	finish()
