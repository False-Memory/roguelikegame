class_name PickupView
extends RefCounted
## What lies on the ground to be picked up, as the browser game draws it (src/view3d/effects/r3fx.js r3xDrops): qi
## crystals, a jade ring on its edge, spirit stones, hero shards, manual pages on their rollers, steamed buns, the qi
## vortex, thunder talismans and chests, bobbing and turning, each with its glow and the rarer ones with a beam of
## light. Two things differ: a scroll's rollers lie across it at its ends, and its parts and the bun's knob are set as
## far apart as they are scaled. A merit seal, which the browser game does not have, is drawn as its dropped gear is:
## a framed tablet.
## It fills the world's batches; it keeps nothing and reads only the drop.

## r3xU: the pieces' and the halos' scale, but not the beams' and rings'.
const SCALE: float = 1.4
const GOLD: Color = Color("#e8bf62")
const C_QI: Color = Color("#81ffe1")
const C_QI_HALO: Color = Color("#60ffcd")
const C_JADE_OUT: Color = Color("#4fae86")
const C_JADE_IN: Color = Color("#173f31")
const C_JADE_HALO: Color = Color("#86dfbd")
const C_STONE_OUT: Color = Color("#8fc8ff")
const C_STONE_IN: Color = Color("#eaf6ff")
const C_STONE_HALO: Color = Color("#9fd8ff")
const C_SHARD: Color = Color("#c582ff")
const C_SHARD_IN: Color = Color(0.8, 0.8, 0.8)
const C_BUN_BODY: Color = Color("#f4ead4")
const C_BUN_KNOB: Color = Color("#e0cfae")
const C_BUN_HALO: Color = Color("#fff3d3")
const C_TALI_RED: Color = Color("#c33a2a")
const C_TALI_GOLD: Color = Color("#f6d27e")
const C_TALI_DARK: Color = Color("#8a1c12")
const C_TALI_HALO: Color = Color("#ffcf7a")
const C_TALI_BEAM: Color = Color("#ff8a5a")
const C_MERIT: Color = Color("#ff9a3a")
const C_MERIT_IN: Color = Color("#14282b")
const C_MERIT_CORE: Color = Color(0.9, 0.5435294, 0.20470588, 1.0) # C_MERIT * 0.9 with a=1
const C_PAGE_LEAF: Color = Color("#efe2bf")
const C_PAGE_INK: Color = Color("#5a3a1a")
const C_PAGE_ROLL: Color = Color("#8b5a2b")
const C_PAGE_HALO: Color = Color("#f4d48f")
const C_VORTEX: Color = Color("#7ffed6")
const C_VORTEX_MOTE: Color = Color("#e2fff4")
const C_CHEST_BASE: Color = Color("#5b2c1c")
const C_CHEST_LID: Color = Color("#8a4526")
const C_CHEST_LINE: Color = Color("#ffe39a")
const C_CHEST_HALO: Color = Color("#ffd27a")
const C_CHEST_BEAM: Color = Color("#ffda79")
const C_CHEST_SPARK: Color = Color("#ffeaa8")


func draw(w: WorldView, d: Drop, t: float, lite: bool) -> void:
	var phase: float = d.x * 0.05 + d.y * 0.03
	var bob: float = sin(t * 3.0 + phase) * 2.5
	var spin: float = t * 2.2 + phase
	var x: float = d.x
	var z: float = d.y
	match d.type:
		"qi":
			_qi(w, d, 13.0 + bob, spin, lite)
		"jade":
			var k: float = 1.35 if d.value >= 5.0 else 1.0
			var edge: Basis = Basis.from_euler(Vector3(0.0, spin, PI * 0.5))
			_piece(w.cyl, edge, x, 15.0 + bob, z, Vector3(8.5, 2.2, 8.5) * k, C_JADE_OUT)
			_piece(w.cyl, edge, x, 15.0 + bob, z, Vector3(3.2, 2.7, 3.2) * k, C_JADE_IN)
			w.art.halo(x, 15.0 + bob, z, 34.0 * k * SCALE, C_JADE_HALO, 0.5)
		"stone":
			_crystal(w, x, 15.0 + bob, z, Vector3(5.5, 8.0, 5.5), spin, C_STONE_OUT)
			_crystal(w, x, 15.0 + bob, z, Vector3(2.6, 4.0, 2.6), spin, C_STONE_IN)
			w.art.halo(x, 15.0 + bob, z, 32.0 * SCALE, C_STONE_HALO, 0.55)
		"shard":
			# In the colour of the hero played when it is theirs.
			var c: Color = w.hero_color if d.item.get("own", false) == true else C_SHARD
			_crystal(w, x, 19.0 + bob, z, Vector3(5.5, 12.0, 5.5), spin, c)
			_crystal(w, x, 19.0 + bob, z, Vector3(2.4, 6.0, 2.4), spin, C_SHARD_IN)
			w.art.halo(x, 19.0 + bob, z, 44.0 * SCALE, c, 0.6)
			w.art.beam(x, 0.0, z, 1.8, 70.0, c, 0.4)
		"page":
			_page(w, x, 20.0 + bob, z, sin(t * 1.6 + phase) * 0.7)
		"bun":
			var h: float = 10.0 + bob * 0.6
			_piece(w.orb, Basis.IDENTITY, x, h, z, Vector3(10.0, 8.0, 10.0), C_BUN_BODY)
			_piece(w.orb, Basis.IDENTITY, x, h + 6.5 * SCALE, z, Vector3(3.0, 2.2, 3.0), C_BUN_KNOB)
			w.art.halo(x, h, z, 38.0 * SCALE, C_BUN_HALO, 0.35)
		"vortex":
			_vortex(w, x, z, t)
		"talisman":
			var b: Basis = Basis.from_euler(Vector3(0.0, sin(t * 2.0 + phase) * 0.8, sin(t * 3.0 + phase) * 0.15))
			var h: float = 22.0 + bob
			_piece(w.box, b, x, h, z, Vector3(14.0, 25.0, 0.9), C_TALI_RED)
			_piece(w.box, b, x, h, z, Vector3(11.0, 21.0, 1.2), C_TALI_GOLD)
			_piece(w.box, b, x, h, z, Vector3(4.0, 10.0, 1.5), C_TALI_DARK)
			w.art.halo(x, h, z, 46.0 * SCALE, C_TALI_HALO, 0.5)
			w.art.beam(x, 0.0, z, 2.0, 80.0, C_TALI_BEAM, 0.35)
		"chest":
			_chest(w, x, z, phase, t, lite)
		_:
			var b: Basis = Basis(Vector3.UP, spin)
			var h: float = 20.0 + bob
			_piece(w.box, b, x, h, z, Vector3(19.0, 19.0, 4.0), C_MERIT)
			_piece(w.box, b, x, h, z, Vector3(14.0, 14.0, 5.2), C_MERIT_IN)
			_piece(w.box, b, x, h, z, Vector3(6.0, 6.0, 5.8), C_MERIT_CORE)
			w.art.halo(x, h, z, (52.0 + sin(t * 5.0 + phase) * 5.0) * SCALE, C_MERIT, 0.7)


# r3xPut: a piece turned and scaled about its middle.
static func _piece(to: ViewBatch, turn: Basis, x: float, y: float, z: float, size: Vector3, c: Color) -> void:
	to.add_basis(turn.scaled_local(size * SCALE), x, y, z, Color(c, 1.0), Color.WHITE)


static func _crystal(w: WorldView, x: float, y: float, z: float, size: Vector3, yaw: float, c: Color) -> void:
	w.crystal.add(x, y, z, size.x * SCALE, size.y * SCALE, size.z * SCALE, yaw, c)


static func _qi(w: WorldView, d: Drop, h: float, spin: float, lite: bool) -> void:
	var s: float = (4.6 + minf(4.0, d.value * 0.45)) * SCALE
	w.crystal.add(d.x, h, d.y, s * 0.62, s * 1.2, s * 0.62, spin, C_QI)
	w.crystal.add(d.x, h + s * 0.35, d.y, s * 0.28, s * 0.5, s * 0.28, spin, Color.WHITE)
	if not lite or d.value > 3.0:
		w.art.halo(d.x, h, d.y, s * 2.0, C_QI_HALO, 0.35)


## A scroll's leaf between its two rollers, swinging.
static func _page(w: WorldView, x: float, h: float, z: float, yaw: float) -> void:
	var b: Basis = Basis(Vector3.UP, yaw)
	var roller: Basis = Basis.from_euler(Vector3(0.0, yaw, PI * 0.5))
	_piece(w.box, b, x, h, z, Vector3(12.0, 18.0, 1.6), C_PAGE_LEAF)
	_piece(w.box, b, x, h, z, Vector3(8.0, 1.0, 1.9), C_PAGE_INK)
	for side: float in [-9.6, 9.6]:
		_piece(w.cyl, roller, x, h + side * SCALE, z, Vector3(1.9, 16.0, 1.9), C_PAGE_ROLL)
	w.art.halo(x, h, z, 48.0 * SCALE, C_PAGE_HALO, 0.65)
	w.art.beam(x, 0.0, z, 2.0, 90.0, C_PAGE_HALO, 0.35)


## Rings closing in on the ground and motes winding up out of the middle.
static func _vortex(w: WorldView, x: float, z: float, t: float) -> void:
	w.art.halo(x, 18.0, z, (60.0 + sin(t * 5.0) * 8.0) * SCALE, C_VORTEX, 0.5)
	for j: int in 3:
		var u: float = fmod(t * 1.1 + j / 3.0, 1.0)
		var r: float = 34.0 * (1.0 - u) + 4.0
		w.art.ring(ArtDraw.A, x, z, 3.0 + j * 0.2, r * 0.95, r * 0.1, C_VORTEX, minf(u * 1.1 + 0.1, 1.0))
	for j: int in 8:
		var u: float = fmod(t * 0.9 + j / 8.0, 1.0)
		var a: float = t * 5.0 + j * 0.785
		var r: float = 26.0 - u * 20.0
		var s: float = 2.6 + (1.0 - u) * 1.2
		var c: Color = C_VORTEX_MOTE * (0.4 + 0.6 * (1.0 - u))
		_crystal(w, x + cos(a) * r, 3.0 + u * 36.0, z + sin(a) * r, Vector3(s * 0.7, s * 1.3, s * 0.7), a, Color(c, 1.0))


static func _chest(w: WorldView, x: float, z: float, phase: float, t: float, lite: bool) -> void:
	var u: float = SCALE
	var pulse: float = sin(t * 5.0 + phase)
	# Scale the offsets with the pieces so that the lid stays on its back hinge and the gold lining shows.
	var hinge: Vector3 = Vector3(x, 16.0 * u, z - 11.0 * u)
	var tilt: Basis = Basis(Vector3.RIGHT, -0.62 - sin(t * 2.0 + phase) * 0.07)
	var lid: Vector3 = hinge + tilt * Vector3(0.0, 3.5 * u, 11.0 * u)
	w.box.add(x, 8.0 * u, z, 30.0 * u, 16.0 * u, 22.0 * u, 0.0, C_CHEST_BASE)
	w.box.add_basis(tilt.scaled_local(Vector3(30, 7, 22) * u), x, lid.y, lid.z, C_CHEST_LID, Color.WHITE)
	for side: float in [-10.0, 10.0]:
		var bx: float = x + side * u
		w.box.add(bx, 8.0 * u, z, 3.6 * u, 16.6 * u, 22.6 * u, 0.0, GOLD)
		w.box.add_basis(tilt.scaled_local(Vector3(3.6, 7.6, 22.6) * u), bx, lid.y, lid.z, GOLD, Color.WHITE)
	w.box.add(x, 16.4 * u, z + 10.5 * u, 30.4 * u, 1.6 * u, 1.6 * u, 0.0, GOLD)
	w.box.add(x, 16.6 * u, z, 25.0 * u, 0.8 * u, 17.0 * u, 0.0, C_CHEST_LINE)
	w.art.halo(x, 22.0 * u, z, (92.0 + pulse * 8.0) * u, C_CHEST_HALO, 0.8)
	w.art.beam(x, hinge.y, z, 4.5, 200.0, C_CHEST_BEAM, 0.35 + 0.06 * pulse)
	if not lite:
		for j: int in 4:
			var rise: float = fmod(t * 0.7 + j * 0.25, 1.0)
			var a: float = j * 1.9 + t
			w.crystal.add(x + cos(a) * 9.0 * (1.0 - rise * 0.4), 18.0 * u + rise * 50.0, z + sin(a) * 5.0,
					1.8 * u, 2.8 * u, 1.8 * u, a, C_CHEST_SPARK * (1.0 - rise))
