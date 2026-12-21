class_name ShotView
extends Node3D
## The hero's shots, the foes' shots and the marks of the foes' statuses, drawn as the browser game draws them:
## src/view3d/effects/r3shots.js (each weapon's shot: a blade with its ink outline, hilt, trail and glow, petals,
## talismans, feathers, wave crests, crescents, ink dots, dragons, a lobbed gourd), r3fx.js r3xMissiles (a foe's
## arrow, a master's leaf and shard) and r3status.js (flames over a burning foe, venom drops, the frost of a frozen
## or chilled foe, the Assassin's Mark ticks). What each looks like is data: data/view/shot_look.json.
##
## It reads the fight and never writes to it. Its own batches (blades, solids, flames, trails, glows) are drawn in
## a few instanced draws; the rest goes through the world's batches (balls, discs, rings, bars), between their begin
## and end. Some of the browser game's shapes are its own meshes with wave shaders (the silk ribbons, crests,
## dragons and ink strokes): here they are made of the plain shapes, a gap the look work after the port can close.

const DATA: String = "res://data/view/shot_look.json"


## One look of a hero's shot, read once from the table.
class Look:
	extends RefCounted
	var kind: String = "b"
	var len: float = 15.0
	var w: float = 4.0
	var col: Color = Color.WHITE
	var tr: Color = Color.WHITE
	var trl: float = 40.0
	var trw: float = 5.0
	var glow: Color = Color.WHITE
	var has_glow: bool = false
	var gs: float = 30.0
	var hilt: Color = Color.WHITE
	var has_hilt: bool = false
	var paper: Color = Color.WHITE
	var mark: Color = Color.WHITE
	var spine: Color = Color.WHITE
	var fire: bool = false
	var owner: String = ""
	var by_source: Dictionary = {}


var on: bool = true
## What the last draw showed: shots and status marks.
var shown_shots: int = 0
var shown_marks: int = 0

var blade: ViewBatch
var solid: ViewBatch
var flame: ViewBatch
var shard: ViewBatch
var trail: ViewBatch
var glow: ViewBatch

var _data: Dictionary = {}
var _looks: Dictionary = {}
var _fallback: Look = null
var _silk: PackedStringArray = PackedStringArray()
var _sc: float = 2.0
var _h: float = 24.0
var _ink: Color = Color.BLACK
var _gourd: Array[Color] = []
var _lob_arc: float = 85.0
var _lob_shadow: Color = Color.BLACK
var _foe: Dictionary = {}
var _foe_by: Dictionary = {}
var _st: Dictionary = {}
## The colours of _foe's looks and _st read once (section/key), not parsed from their text every frame.
var _cols: Dictionary = {}
var _wild: PackedStringArray = PackedStringArray(["wildfire"])
var _tilt: Basis = Basis.IDENTITY
var _t: float = 0.0
var _w: WorldView = null


func _init(data: Dictionary = {}) -> void:
	name = "Shots"
	_data = data if not data.is_empty() else ViewData.read(DATA)
	_sc = ViewData.num(_data, "sc", 2.0)
	_h = ViewData.num(_data, "height", 24.0)
	_ink = ViewData.col(_data, "ink", Color(0.04, 0.09, 0.1))
	var shots: Dictionary = ViewData.part(_data, "shots")
	for id: String in shots:
		_looks[id] = _read_look(ViewData.part(shots, id))
	_fallback = _looks.get("blade", Look.new())
	for s: Variant in ViewData.list(_data, "silk_sources"):
		_silk.append(str(s))
	var lob: Dictionary = ViewData.part(_data, "lob")
	_lob_arc = ViewData.num(lob, "arc", 85.0)
	_lob_shadow = ViewData.col(lob, "shadow", Color(0.03, 0.1, 0.11))
	for c: Variant in ViewData.list(lob, "gourd"):
		_gourd.append(ViewData.to_col(c, Color(0.78, 0.48, 0.23)))
	while _gourd.size() < 4:
		_gourd.append(Color(0.78, 0.48, 0.23))
	_foe = ViewData.part(_data, "foe_shots")
	_foe_by = ViewData.part(_foe, "by_source")
	_st = ViewData.part(_data, "status")
	var quad: PlaneMesh = PlaneMesh.new()
	quad.size = Vector2(1.0, 1.0)
	var cone: CylinderMesh = CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 0.5
	cone.height = 1.0
	cone.radial_segments = 5
	cone.rings = 1
	var spike: CylinderMesh = CylinderMesh.new()
	spike.top_radius = 0.0
	spike.bottom_radius = 0.3
	spike.height = 1.0
	spike.radial_segments = 4
	spike.rings = 1
	blade = ViewBatch.new(self, _arrow_mesh(), ViewShade.unlit(false), 64)
	solid = ViewBatch.new(self, BoxMesh.new(), ViewShade.unlit(false), 64)
	shard = ViewBatch.new(self, spike, ViewShade.unlit(false), 32)
	flame = ViewBatch.new(self, cone, ViewShade.additive(), 32)
	trail = ViewBatch.new(self, _trail_mesh(), ViewShade.trail(), 64)
	glow = ViewBatch.new(self, quad, ViewShade.spark(), 64)


static func _read_look(d: Dictionary) -> Look:
	var k: Look = Look.new()
	k.kind = str(d.get("kind", "b"))
	k.len = ViewData.num(d, "len", 15.0)
	k.w = ViewData.num(d, "w", 4.0)
	k.col = ViewData.col(d, "col", Color.WHITE)
	k.tr = ViewData.col(d, "tr", k.col)
	k.trl = ViewData.num(d, "trl", 40.0)
	k.trw = ViewData.num(d, "trw", 5.0)
	k.has_glow = d.has("glow")
	k.glow = ViewData.col(d, "glow", k.col)
	k.gs = ViewData.num(d, "gs", 30.0)
	k.has_hilt = d.has("hilt")
	k.hilt = ViewData.col(d, "hilt", Color.WHITE)
	k.paper = ViewData.col(d, "paper", Color.WHITE)
	k.mark = ViewData.col(d, "mark", Color.RED)
	k.spine = ViewData.col(d, "spine", Color(1.0, 0.83, 0.42))
	k.fire = d.get("fire", false) == true
	k.owner = str(d.get("owner", ""))
	var by: Dictionary = ViewData.part(d, "by_source")
	for src: String in by:
		k.by_source[src] = _read_look(ViewData.part(by, src))
	return k


## The look a hero's shot is drawn with: its look name's (blade when unknown), or that look's for its weapon.
func look_of(a: Attack) -> Look:
	var k: Look = _looks.get(a.look, _fallback)
	var by: Variant = k.by_source.get(a.source, null)
	return by if by is Look else k


## The look name of a foe's shot (leaf, shard or arrow).
func foe_look_of(a: Attack) -> String:
	return str(_foe_by.get(a.source, _foe_by.get("_", "arrow")))


# r3shots.js's blade: a swallow-tailed arrow, flat, a unit thick, its point at +x.
static func _arrow_mesh() -> ArrayMesh:
	var top: PackedVector2Array = PackedVector2Array([Vector2(1.0, 0.0), Vector2(-1.4, 1.0), Vector2(-0.8, 0.0),
			Vector2(-1.4, -1.0)])
	var v: PackedVector3Array = PackedVector3Array()
	for y: float in [0.5, -0.5]:
		for tri: PackedInt32Array in [PackedInt32Array([0, 1, 2]), PackedInt32Array([0, 2, 3])]:
			for i: int in tri:
				v.append(Vector3(top[i].x, y, top[i].y))
	for i: int in 4:
		var p: Vector2 = top[i]
		var q: Vector2 = top[(i + 1) % 4]
		v.append_array(PackedVector3Array([Vector3(p.x, 0.5, p.y), Vector3(q.x, 0.5, q.y), Vector3(q.x, -0.5, q.y),
				Vector3(p.x, 0.5, p.y), Vector3(q.x, -0.5, q.y), Vector3(p.x, -0.5, p.y)]))
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


# r3shots.js's trail: a ribbon full width at its head (x 0) narrowing to a point at its tail (x -1).
static func _trail_mesh() -> ArrayMesh:
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(0.0, 0.0, -0.5), Vector3(0.0, 0.0, 0.5), Vector3(-1.0, 0.0, 0.0)])
	arr[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(1.0, 0.0), Vector2(1.0, 1.0), Vector2(0.0, 0.5)])
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


## Draws this frame's shots and marks: t the fight's clock, pitch the camera's (the glows face it). The world's
## batches must be between their begin and end.
func draw(f: Fight, w: WorldView, t: float, pitch: float) -> void:
	_w = w
	_t = t
	_tilt = Basis(Vector3.RIGHT, PI / 2.0 - pitch)
	for b: ViewBatch in [blade, solid, shard, flame, trail, glow]:
		b.begin()
	shown_shots = 0
	shown_marks = 0
	if on:
		var fl: float = 0.94 + 0.06 * sin(t * 14.0)
		for a: Attack in f.hero_shots:
			if not a.ended:
				shown_shots += 1
				_hero_shot(a, fl)
		for a: Attack in f.attacks:
			if not a.ended and a.shape == Attack.Shape.SHOT:
				shown_shots += 1
				_foe_shot(a)
		_marks(f)
	for b: ViewBatch in [blade, solid, shard, flame, trail, glow]:
		b.end()


## The colour key of d (the foe look section, or "" for the statuses), parsed the first time it is asked for.
func _col(section: String, d: Dictionary, key: String, fallback: Color) -> Color:
	var at: String = section + "/" + key
	var c: Variant = _cols.get(at, null)
	if c == null:
		c = ViewData.col(d, key, fallback)
		_cols[at] = c
	return c as Color


func _glow(x: float, y: float, z: float, size: float, col: Color, k: float) -> void:
	if k <= 0.0:
		return
	var b: Basis = _tilt
	glow.add_basis(Basis(b.x * size, b.y, b.z * size), x, y, z, Color(col, minf(k, 1.0)), Color())


# ---------------------------------------------------------------- the hero's shots (r3sFrame)

func _hero_shot(s: Attack, fl: float) -> void:
	var x: float = s.x
	var z: float = s.y
	var a: float = s.a
	var ca: float = cos(a)
	var sa: float = sin(a)
	var hh: float = _h
	var sc: float = _sc
	if s.lob:
		var k: float = clampf(s.age / maxf(s.age + s.life, 0.001), 0.0, 1.0)
		var up: float = sin(PI * k) * _lob_arc
		var sh: float = 11.0 * (1.0 - up / 260.0)
		_w.disc.add(x, 1.0, z, sh, 0.5, sh, 0.0, Color(_lob_shadow, 0.4))
		var g: float = 1.3
		var y: float = 16.0 + up
		_w.ball.add(x, y - 2.0 * g, z, 8.0 * g, 8.0 * g, 8.0 * g, 0.0, _gourd[0])
		_w.ball.add(x, y + 7.0 * g, z, 5.2 * g, 5.2 * g, 5.2 * g, 0.0, _gourd[1])
		_w.ball.add(x, y + 3.2 * g, z, 6.0 * g, 1.3 * g, 6.0 * g, 0.0, _gourd[2])
		_w.ball.add(x, y + 12.5 * g, z, 2.4 * g, 2.4 * g, 2.4 * g, 0.0, _gourd[3])
		return
	var k: Look = look_of(s)
	match k.kind:
		"p":
			if _silk.has(s.source):
				# The fan's and parasol's silk: a ribbon behind, a blossom turning, a glow.
				var scale: float = minf(1.3, (s.r if s.r > 0.0 else 11.0) / 11.0) * (0.78 if s.source == "parasol" else 1.0)
				var travel: float = s.age - s.out if s.back else s.age
				var stretch: float = clampf(travel * 0.01 * (s.v if s.v > 0.0 else 420.0), 0.01, 1.0)
				trail.add(x, hh, z, 60.0 * stretch * scale, 1.0, 16.0 * scale, -a, Color(k.glow, 0.5))
				_petals(x, hh + 3.0, z, a + s.age * 7.0, 1.6 * scale, k.col)
				_glow(x, hh + 3.0, z, 48.0 if k.fire else 36.0, k.glow, (0.32 if k.fire else 0.22) * fl)
			else:
				_petals(x, hh + 4.0, z, s.age * 14.0, 1.5, k.col)
				_glow(x, hh + 4.0, z, k.gs * 1.15, k.glow, 0.36 * fl)
		"t":
			var roll: float = 1.0 - 0.25 * absf(sin(s.age * 12.0))
			# The paper 12 along its way and 18 across, a mark down its middle and one across it (the roll narrows it).
			solid.add(x, hh + 3.0, z, 12.0 * sc, 0.4, 18.0 * sc * roll, -a, k.paper)
			solid.add(x, hh + 3.4, z, 3.0 * sc, 0.4, 12.0 * sc * roll, -a, k.mark)
			solid.add(x + sa * 3.0 * sc * roll, hh + 3.4, z - ca * 3.0 * sc * roll, 8.0 * sc, 0.4, 2.0 * sc * roll, -a, k.mark)
			if k.has_glow:
				_glow(x, hh + 4.0, z, k.gs * 1.1, k.glow, 0.34 * fl)
		"w", "c":
			var crest: bool = k.kind == "c"
			var r: float = (maxf(12.0, s.r if s.r > 0.0 else 16.0) * 1.05) if not crest \
					else (s.r if s.r > 0.0 else 22.0) * 1.5
			var al: float = minf(1.0, s.life * (8.0 if crest else 3.0))
			_crest(x, hh, z, a, r, k.col, al)
			_glow(x + ca * r * 0.35, hh + 3.0, z + sa * r * 0.35, r * (1.12 if crest else 1.08),
					k.glow if crest else k.col, (0.2 if crest else 0.18) * fl * al)
		"i":
			var scale: float = (s.r if s.r > 0.0 else 9.0) / 9.0
			var alpha: float = minf(1.0, s.life * 16.0)
			var c: Color = k.glow.lerp(Color.WHITE, 0.3) if s.burn > 0.0 else k.col
			_w.ball.add(x, hh, z, 9.0 * scale, 2.5 * scale, 5.0 * scale, -a, Color(c, alpha))
			if s.burn > 0.0:
				_glow(x, hh + 2.0, z, 31.0, k.glow, 0.26 * fl * alpha)
		"f":
			_w.ball.add(x, hh + 2.0, z, 13.0 * sc, 0.8, 4.5 * sc, -a, k.col)
			solid.add(x, hh + 2.6, z, 25.0 * sc, 0.6 * sc, 1.2 * sc, -a, k.spine)
			_glow(x, hh + 3.0, z, k.gs * 1.15, k.glow, 0.36 * fl)
			trail.add(x - ca * 8.0 * sc, hh - 1.0, z - sa * 8.0 * sc, 30.0 * sc, 1.0, 7.0 * sc, -a, Color(k.glow, 0.58))
		"d":
			var scale: float = (s.r if s.r > 0.0 else 30.0) / 30.0
			var alpha: float = minf(1.0, s.life * 9.0)
			for j: int in 6:
				var back: float = float(j) * 9.0 * scale
				var side: float = sin(s.age * 7.1 - float(j) * 0.9) * 6.0 * scale * float(j) / 5.0
				var r: float = (7.0 - float(j) * 0.8) * scale
				_w.ball.add(x - ca * back - sa * side, hh + 3.0, z - sa * back + ca * side, r, r * 0.8, r, -a,
						Color(k.col, alpha))
			trail.add(x, hh + 2.0, z, 70.0 * scale, 1.0, 14.0 * scale, -a, Color(k.glow, 0.45 * alpha))
			_glow(x + ca * 6.0 * scale, hh + 6.0, z + sa * 6.0 * scale, 58.0 * scale, k.glow, 0.24 * fl * alpha)
		_ when k.owner != "" and k.owner == s.source:
			# The weapon's own blade (r3sEdge's crest): a bright edge and its wake, no ink outline.
			var size: float = k.len * sc
			var opacity: float = minf(1.0, s.life * 20.0)
			blade.add(x, hh, z, size, k.w * 0.5, k.w * sc * 0.8, -a, k.col)
			trail.add(x - ca * size * 0.8, hh - 0.5, z - sa * size * 0.8, size * 2.0, 1.0, k.w * sc * 1.6, -a,
					Color(k.tr, 0.7 * opacity))
			trail.add(x - ca * size * 0.8, hh - 0.2, z - sa * size * 0.8, size * 1.4, 1.0, k.w * sc * 0.5, -a,
					Color(1.0, 1.0, 1.0, 0.5 * opacity))
			_glow(x, hh + 3.0, z, k.gs * sc * 0.82, k.glow, 0.2 * fl * opacity)
		_:
			blade.add(x, hh - 0.8, z, k.len * sc * 1.12, k.w * 0.9, k.w * sc * 1.35, -a, _ink)
			blade.add(x, hh, z, k.len * sc, k.w * 0.7, k.w * sc, -a, k.col)
			if k.has_hilt:
				solid.add(x - ca * 8.5 * sc, hh + 1.2, z - sa * 8.5 * sc, 5.0 * sc, 2.5 * sc, 3.0 * sc, -a, k.hilt)
			var tl: float = clampf(k.trl, 30.0, 40.0) * sc
			trail.add(x - ca * 3.0 * sc, hh - 0.5, z - sa * 3.0 * sc, tl, 1.0, k.trw * sc * 1.1, -a, Color(k.tr, 0.62))
			trail.add(x - ca * 3.0 * sc, hh - 0.2, z - sa * 3.0 * sc, tl * 0.7, 1.0, k.trw * sc * 0.36, -a,
					Color(1.0, 1.0, 1.0, 0.48))
			if k.has_glow:
				_glow(x, hh + 3.0, z, k.gs * sc * 0.72, k.glow, 0.26 * fl)


# Five flat petals around (x, y, z), turned by spin.
func _petals(x: float, y: float, z: float, spin: float, scale: float, col: Color) -> void:
	for j: int in 5:
		var b: float = spin + float(j) * TAU / 5.0
		_w.ball.add(x + cos(b) * 8.0 * scale, y, z + sin(b) * 8.0 * scale, 8.0 * scale, 0.6, 3.0 * scale, -b, col)


# A crest (a wave or a crescent) bowed forward along a: bars on an arc behind the shot, thinning to its tips.
func _crest(x: float, y: float, z: float, a: float, r: float, col: Color, al: float) -> void:
	var cx: float = x - cos(a) * r * 0.4
	var cz: float = z - sin(a) * r * 0.4
	var rad: float = r * 0.75
	for j: int in 9:
		var u: float = float(j - 4) / 4.0
		var b: float = a + u * 1.05
		var thick: float = maxf(1.5, r * 0.16 * (1.0 - absf(u) * 0.75))
		_w.bar.add(cx + cos(b) * rad, y, cz + sin(b) * rad, thick, 1.5, rad * 0.3, -b, Color(col, al * 0.9))


# ---------------------------------------------------------------- the foes' shots (r3xMissiles)

func _foe_shot(s: Attack) -> void:
	var sp: float = sqrt(s.vx * s.vx + s.vy * s.vy)
	var dx: float = s.vx / sp if sp > 0.0 else 1.0
	var dz: float = s.vy / sp if sp > 0.0 else 0.0
	var a: float = atan2(dz, dx)
	var hh: float = ViewData.num(_foe, "height", 26.0)
	var x: float = s.x
	var z: float = s.y
	var id: String = foe_look_of(s)
	var d: Dictionary = ViewData.part(_foe, id)
	var tl: float = ViewData.num(d, "trail", 40.0)
	match id:
		"leaf":
			var c: Color = _col(id, d, "col", Color(0.61, 0.89, 0.48))
			_w.ball.add(x, hh, z, 11.0, 1.2, 3.2, -a, c)
			trail.add(x, hh, z, tl, 1.0, 4.4, -a, Color(c, 0.4))
		"shard":
			var c: Color = _col(id, d, "col", Color(0.9, 0.96, 1.0))
			var g: Color = _col(id, d, "glow", Color(0.61, 0.86, 1.0))
			_w.ball.add(x, hh, z, 10.0, 3.2, 3.2, -a, c)
			_glow(x, hh, z, 30.0, g, 0.8)
			trail.add(x, hh, z, tl, 1.0, 5.2, -a, Color(g, 0.5))
		_:
			var tx: float = x - dx * 16.0
			var tz: float = z - dz * 16.0
			_w.bar.add(x - dx * 5.0, hh, z - dz * 5.0, 22.0, 1.7, 1.7, -a, _col(id, d, "shaft", Color(1.0, 0.84, 0.63)))
			_w.ball.add(x + dx * 9.0, hh, z + dz * 9.0, 6.0, 2.9, 2.9, -a, _col(id, d, "head", Color(1.0, 0.48, 0.31)))
			var fc: Color = _col(id, d, "fletch", Color(1.0, 0.91, 0.78))
			solid.add(tx, hh, tz, 5.0, 0.7, 5.0, -a, fc)
			solid.add(tx, hh, tz, 5.0, 5.0, 0.7, -a, fc)
			trail.add(x, hh, z, tl, 1.0, 4.8, -a, Color(_col(id, d, "trail_col", Color(1.0, 0.6, 0.35)), 0.45))
			_glow(x + dx * 9.0, hh, z + dz * 9.0, 22.0, _col(id, d, "glow", Color(1.0, 0.54, 0.31)), 0.7)


# ---------------------------------------------------------------- the marks of statuses (r3tFrame)

func _marks(f: Fight) -> void:
	var most: int = int(ViewData.num(_st, "most", 260.0))
	var per: float = ViewData.num(_st, "drops_per", 4.0)
	var drops_most: int = int(ViewData.num(_st, "drops_most", 3.0))
	var mark_on: bool = false
	var h: FightHero = f.heroes[0]
	if h.armory != null:
		var lv: int = h.armory.passives.get("mark", 0)
		mark_on = lv > 0
	var t: float = _t
	for e: Foe in f.sick:
		if shown_marks >= most:
			break
		if e.dead or e.gone or not (e.hp > 0.0) or e.statuses == null:
			continue
		if absf(e.x - h.x) > 900.0 or absf(e.y - h.y) > 620.0:
			continue
		var st: StatusList = e.statuses
		var r: float = e.r
		var x: float = e.x
		var z: float = e.y
		var hh: float = (3.42 if e.boss else 2.72) * r
		var any: bool = false
		if st.has("ice"):
			any = true
			_w.disc.add(x, 0.7, z, 1.1 * r, 0.2, 1.1 * r, 0.0, Color(_col("", _st, "frost_disc", Color.WHITE), 0.3))
			_w.ring.add(x, 0.8, z, 1.1 * r, 1.0, 1.1 * r, 0.0, Color(_col("", _st, "frost_ring", Color.WHITE), 0.8))
			var sc: Color = _col("", _st, "shard", Color.WHITE)
			for i: int in (1 if shown_marks > 40 else 3):
				var b: float = float(i) * 2.094 + x * 0.01
				var rr: float = 0.62 * r
				var y: float = (0.36 + 0.1 * float(i & 1)) * hh
				var sh: float = 0.95 * r * (0.85 + 0.15 * sin(t * 2.0 + float(i)))
				shard.add(x + cos(b) * rr, y + sh / 2.0, z + sin(b) * rr, 0.22 * r, sh, 0.22 * r, 0.0, sc)
		elif st.has("chill"):
			any = true
			_w.ring.add(x, 0.75, z + 0.6 * r, 0.9 * r, 1.0, 0.9 * r, 0.0,
					Color(_col("", _st, "chill", Color.WHITE), 0.8))
		if st.has("burn"):
			any = true
			var flick: float = 1.0 + 0.22 * sin(t * 10.0 + x) + 0.08 * sin(t * 17.0 + z)
			var sway: float = sin(t * 7.0 + x) * 0.08 * r
			var sy: float = 1.15 * r * flick
			var wild: bool = _wild.has(e.burn_src)
			var c: Color = _col("", _st, "wild" if wild else "flame", Color.ORANGE)
			var cc: Color = _col("", _st, "wild_core" if wild else "flame_core", Color.WHITE)
			flame.add(x + sway, hh * 0.9 + sy / 2.0, z, 0.62 * r, sy, 0.62 * r, 0.0, Color(c, 0.9))
			flame.add(x + sway, hh * 0.9 + sy * 0.35, z, 0.32 * r, sy * 0.7, 0.32 * r, 0.0, Color(cc, 0.95))
		if st.has("venom"):
			any = true
			var n: int = mini(drops_most, 1 + int(floorf(st.power("venom") / per)))
			var dc: Color = _col("", _st, "drop", Color.GREEN)
			var hc: Color = _col("", _st, "drop_hi", Color.WHITE)
			for i: int in n:
				var frac: float = fposmod(t * 20.0 + float(i) * 7.0 + x, 10.0) / 10.0
				var y: float = hh + 0.2 * r + frac * 0.6 * r
				var dd: float = 0.27 * r
				var bx: float = x + float(i - 1) * 0.42 * r
				_w.ball.add(bx, y, z, dd, dd * 1.15, dd, 0.0, dc)
				_w.ball.add(bx - dd * 0.3, y + dd * 0.35, z + dd * 0.5, dd * 0.32, dd * 0.32, dd * 0.32, 0.0, hc)
		if mark_on and (e.elite or e.boss):
			any = true
			var mc: Color = Color(_col("", _st, "mark", Color.PURPLE), 0.85)
			var rad: float = r + 14.0
			for i: int in 4:
				var b: float = t * 2.0 + float(i) * PI / 2.0
				_w.bar.add(x + cos(b) * rad, 0.9, z + sin(b) * rad, 0.65 * r, 1.0, 0.2 * r, -b, mc)
		if any:
			shown_marks += 1


## Draws (or stops drawing) one of each of its own shapes, for the warm-up behind the lobby (WorldView.prewarm).
func warm(yes: bool) -> void:
	for b: ViewBatch in [blade, solid, shard, flame, trail, glow]:
		b.begin()
		if yes:
			b.add(0.0, -50.0, 0.0, 1.0, 1.0, 1.0, 0.0, Color(1.0, 1.0, 1.0, 0.01))
		b.end()
