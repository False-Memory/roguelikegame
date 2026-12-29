class_name StageDress
extends RefCounted
## Where the scenery one walks through stands: grass and pebbles, the shrine's pools, the ferry's reeds, lotus and
## boardwalks, the monastery's snow mounds, the desert's bones, tamarisks and dunes. The world is cut into tiles of
## 960 units, each filled the same way every time from its place alone (r3world.js r3wFill, with the garden islands
## of r3wIsland, r3s3Island, r3s4Island and r3s5Island), so a tile looks the same whenever the hero comes back.
##
## The recipes are the browser game's word for word, with the large things they once held (walls, trees, pavilions,
## lanterns): where the fight has its terrain those are left out (r3terKeep), but each draws its random numbers all the
## same, so that what is left stands where it stands there. Nothing here touches the fight or its random numbers.

const TILE: float = 960.0
const TURN: float = 6.28
## The numbers of one thing: x, z, yaw, scale, scale of its height, tint.
const NUMS: int = 6
const KEEP: PackedStringArray = ["grass", "pool", "s3reeds", "s3lotus", "s3walk", "fbmound", "s5bones", "s5tamarisk", "s5dune"]
## The types a stage has, of those kept (r3world.js r3wStageTypes, the stage art's types).
const HAS: PackedStringArray = ["grass rocks", "grass rocks", "grass rocks pool", "grass rocks s3reeds s3lotus s3walk",
	"grass rocks fbmound", "grass rocks s5bones s5tamarisk s5dune"]

## What stands on the tile: type -> its things' numbers, one after the other.
var things: Dictionary[String, PackedFloat32Array] = {}
var _stage: int = 0
var _has: PackedStringArray = PackedStringArray()
var _state: int = 0


func _init(stage: int, ti: int, tj: int) -> void:
	_stage = clampi(stage, 0, HAS.size() - 1)
	_has = HAS[_stage].split(" ")
	_state = hash3(ti, tj, _stage * 7 + 3)
	_fill(ti, tj)


## r3wHash: a number of 32 bits from a tile's place and a salt.
static func hash3(i: int, j: int, s: int) -> int:
	var h: int = (i * 374761393 + j * 668265263 + s * 1442695041) & 0xFFFFFFFF
	h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
	return h ^ (h >> 16)


## r3wRng: the next number from 0 to 1 (mulberry32).
func _r() -> float:
	_state = (_state + 0x6D2B79F5) & 0xFFFFFFFF
	var a: int = _state
	var t: int = ((a ^ (a >> 15)) * (1 | a)) & 0xFFFFFFFF
	t = ((t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) & 0xFFFFFFFF) ^ t
	return float((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0


func _turn() -> float:
	return _r() * TURN


func _jig(k: float) -> float:
	return (_r() - 0.5) * k


func _put(type: String, x: float, z: float, yaw: float, s: float, sy: float = -1.0, tint: float = 1.0) -> void:
	# r3terKeep: only what does not look like it would stop the hero; pebbles, but no rocks.
	if not (KEEP.has(type) or (type == "rocks" and s <= 0.5)) or not _has.has(type):
		return
	var row: PackedFloat32Array = things.get(type, PackedFloat32Array())
	row.append_array(PackedFloat32Array([x, z, yaw, s, s if sy < 0.0 else sy, tint]))
	things[type] = row


func _tuft(x: float, z: float, rad: float, n: float) -> void:
	var i: int = 0
	while i < n:
		var a: float = _turn()
		var d: float = sqrt(_r()) * rad
		_put("grass", x + cos(a) * d, z + sin(a) * d, _turn(), 0.75 + _r() * 0.6, 0.6 + _r() * 0.7, 0.85 + _r() * 0.3)
		i += 1


# r3wFill at the browser game's high quality.
func _fill(ti: int, tj: int) -> void:
	var cx: float = ti * TILE
	var cz: float = tj * TILE
	var spawn: bool = ti == 0 and tj == 0
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			if spawn or _r() < 0.6:
				# A lantern (the terrain's stand elsewhere): its place, its turn, its size.
				for k: int in 3 if spawn else 4:
					_r()
			_tuft(cx + sx * (372.0 + _r() * 30.0), cz + sz * 262.0, 36.0, 2.0 + _r() * 3.0)
	for i: int in 5:
		var x: float = cx + _jig(TILE)
		var z: float = cz + _jig(TILE)
		if _far(x - cx, z - cz, 230.0) and _r() < 0.55:
			_tuft(x, z, 22.0, 2.0 + _r() * 2.0)
	for i: int in 2:
		var x: float = cx + _jig(TILE)
		var z: float = cz + _jig(TILE)
		if _far(x - cx, z - cz, 230.0) and _r() < 0.45:
			_put("rocks", x, z, _turn(), 0.3 + _r() * 0.25, 0.25 + _r() * 0.2)
	if not spawn and _r() < 0.1:
		_r()
	var ix: float = cx + 480.0
	var iz: float = cz + 480.0
	match _stage:
		0:
			_bamboo(ix, iz)
		1:
			_ember(ix, iz)
		2:
			_shrine(ix, iz)
		3:
			_ferry(ix, iz, spawn)
		4:
			_frost(ix, iz, ti, tj)
		_:
			_gate(ix, iz, ti, tj)


static func _far(dx: float, dz: float, d: float) -> bool:
	return sqrt(dx * dx + dz * dz) > d


func _skip(n: int) -> void:
	for i: int in n:
		_r()


# r3wIsland's bamboo: each draws an angle, a distance, its turn, two sizes and a tint.
func _grove(n: int) -> void:
	_skip(n * 6)


func _bamboo(ix: float, iz: float) -> void:
	var roll: float = _r()
	if roll < 0.38:
		_grove(5 + int(_r() * 5.0))
		_put("rocks", ix + _jig(160.0), iz + 190.0 + _jig(40.0), _turn(), 0.7 + _r() * 0.4)
		_tuft(ix, iz, 170.0, 16.0)
	elif roll < 0.58:
		_skip(3 + 3 + 2)
		_tuft(ix, iz, 160.0, 14.0)
	elif roll < 0.72:
		_skip(3 + 2 + 1)
		_tuft(ix, iz, 150.0, 12.0)
	elif roll < 0.84:
		_skip(1)
		_grove(3)
		_tuft(ix, iz + 40.0, 200.0, 12.0)
	else:
		_grove(3)
		_tuft(ix, iz, 160.0, 12.0)


func _ember(ix: float, iz: float) -> void:
	var roll: float = _r()
	if roll < 0.3:
		var n: int = 2 + int(_r() * 3.0)
		_skip(n * 5)
		_tuft(ix, iz, 160.0, 10.0)
	elif roll < 0.55:
		_skip(3 + 2 + 2)
		_tuft(ix, iz, 150.0, 10.0)
	elif roll < 0.75:
		_skip(2 + 1 + 1 + 1 + 1)
	elif roll < 0.9:
		_skip(2 + 1)
		_tuft(ix, iz, 140.0, 8.0)
	else:
		_skip(2)


func _shrine(ix: float, iz: float) -> void:
	var roll: float = _r()
	if roll < 0.25:
		_skip(1 + 1 + 1)
		_tuft(ix, iz, 150.0, 8.0)
	elif roll < 0.48:
		_skip(3)
		_put("pool", ix + 20.0, iz + 90.0, _turn(), 1.0)
		_skip(1)
		_tuft(ix, iz, 150.0, 8.0)
	elif roll < 0.62:
		_skip(2 + 1)
		_put("pool", ix - 10.0, iz + 150.0, _turn(), 0.7)
		_tuft(ix, iz, 140.0, 8.0)
	elif roll < 0.78:
		_skip(1)
		_grove(3)
		_tuft(ix, iz, 150.0, 8.0)
	elif roll < 0.9:
		_skip(1)
		_put("pool", ix, iz + 190.0, _turn(), 0.8)
	else:
		_grove(4 + int(_r() * 3.0))
		_skip(1)
		_tuft(ix, iz, 150.0, 8.0)


func _lotus(x: float, z: float, n: int, rad: float) -> void:
	for i: int in n:
		var a: float = _turn()
		var d: float = sqrt(_r()) * rad
		_put("s3lotus", x + cos(a) * d, z + sin(a) * d, _turn(), 0.7 + _r() * 0.6, 1.0, 0.85 + _r() * 0.3)


func _reeds(x: float, z: float, n: int, rx: float, rz: float) -> void:
	for i: int in n:
		var a: float = _turn()
		var d: float = sqrt(_r())
		_put("s3reeds", x + cos(a) * d * rx, z + sin(a) * d * rz, _turn(), 0.8 + _r() * 0.4, 0.8 + _r() * 0.35, 0.85 + _r() * 0.3)


# r3s3Island.
func _ferry(ix: float, iz: float, spawn: bool) -> void:
	var cx: float = ix - 480.0
	var cz: float = iz - 480.0
	for i: int in 3:
		var x: float = cx + _jig(860.0)
		var z: float = cz + _jig(860.0)
		if _far(x - cx, z - cz, 330.0 if spawn else 200.0):
			_lotus(x, z, 2 + int(_r() * 3.0), 60.0)
	if spawn:
		_put("s3walk", cx, cz - 420.0, 0.0, 1.0)
		_reeds(ix - 20.0, iz - 40.0, 5, 110.0, 170.0)
		_lotus(ix + 40.0, iz + 150.0, 4, 80.0)
		_skip(1)
		_tuft(ix, iz, 160.0, 10.0)
		return
	var roll: float = _r()
	if roll < 0.04:
		_skip(1)
		_reeds(ix - 70.0, iz - 250.0, 2, 40.0, 30.0)
		_reeds(ix + 70.0, iz + 230.0, 2, 40.0, 30.0)
		_lotus(ix + 90.0, iz, 4, 70.0)
		_lotus(ix - 90.0, iz + 40.0, 3, 60.0)
		_tuft(ix, iz, 200.0, 8.0)
		return
	if roll < 0.075:
		_skip(1)
		_put("s3walk", ix, iz + 100.0, 0.0, 1.0)
		_reeds(ix - 110.0, iz - 200.0, 3, 40.0, 60.0)
		_lotus(ix - 90.0, iz + 120.0, 3, 60.0)
		return
	if roll < 0.11:
		_put("s3walk", ix, iz + 10.0, 0.0, 1.0)
		_put("s3walk", ix, iz - 330.0, 0.0, 1.0)
		_skip(2)
		_lotus(ix + 60.0, iz + 240.0, 3, 60.0)
		return
	var r2: float = (roll - 0.11) / 0.89
	if r2 < 0.35:
		_reeds(ix, iz - 30.0, 6 + int(_r() * 5.0), 120.0, 200.0)
		_lotus(ix + _jig(120.0), iz + 170.0, 4, 90.0)
		if _r() < 0.5:
			_put("rocks", ix + _jig(160.0), iz + 200.0 + _jig(40.0), _turn(), 0.6 + _r() * 0.4)
		_tuft(ix, iz, 170.0, 14.0)
	elif r2 < 0.55:
		_put("s3walk", ix, iz, _jig(0.5), 1.0)
		_skip(1)
		_reeds(ix - 100.0, iz - 170.0, 3, 60.0, 70.0)
		_lotus(ix + 90.0, iz - 120.0, 3, 60.0)
		_tuft(ix - 60.0, iz + 120.0, 60.0, 6.0)
	elif r2 < 0.7:
		_skip(1)
		_put("s3walk", ix, iz + 100.0, 0.0, 1.0)
		_skip(1)
		_reeds(ix + 110.0, iz - 210.0, 2, 40.0, 40.0)
		_lotus(ix + 80.0, iz + 220.0, 3, 60.0)
	elif r2 < 0.85:
		_skip(3 + 1 + 1)
		_reeds(ix - 70.0, iz + 120.0, 2, 50.0, 50.0)
		_lotus(ix + 60.0, iz + 180.0, 3, 70.0)
		_tuft(ix, iz, 150.0, 10.0)
	else:
		_skip(3 + 2)
		_lotus(ix, iz + 40.0, 6, 140.0)
		_reeds(ix + 100.0, iz + 200.0, 1, 20.0, 20.0)


# r3s4Island's pines: each draws its place, its turn, two sizes and a tint.
func _pines(n: int) -> void:
	_skip(n * 6)


func _mounds(n: int, x: float, z: float, sp: float) -> void:
	for i: int in n:
		_put("fbmound", x + _jig(sp), z + _jig(sp), _jig(0.8), 0.6 + _r() * 0.7, 0.7 + _r() * 0.8)


# r3s4Island.
func _frost(ix: float, iz: float, ti: int, tj: int) -> void:
	var lm: int = -1
	if ti == -1 and tj == -1:
		lm = 0
	elif ti == 0 and tj == -1:
		lm = 1
	elif not (ti == 0 and tj == 0) and hash3(ti, tj, 4441) % 9 == 0:
		lm = hash3(ti, tj, 977) % 3
	if lm == 0:
		_pines(2)
		_skip(1)
		_mounds(3, ix, iz + 230.0, 160.0)
		_tuft(ix, iz + 190.0, 200.0, 6.0)
		return
	if lm == 1:
		_skip(1)
		_pines(2)
		_skip(1 + 1)
		_mounds(2, ix - 110.0, iz + 150.0, 80.0)
		_tuft(ix, iz + 120.0, 180.0, 6.0)
		return
	if lm == 2:
		_pines(2)
		_skip(1 + 1)
		_mounds(2, ix, iz + 220.0, 120.0)
		_tuft(ix, iz + 160.0, 180.0, 6.0)
		return
	var roll: float = _r()
	if roll < 0.3:
		_skip(3 + 3)
		if _r() < 0.5:
			_skip(2)
		_skip(2 + 2)
		_mounds(2, ix, iz + 60.0, 200.0)
		_tuft(ix, iz, 160.0, 8.0)
	elif roll < 0.5:
		_skip(2 + 1 + 1 + 3)
		_mounds(2, ix - 60.0, iz - 150.0, 80.0)
		_tuft(ix, iz, 150.0, 8.0)
	elif roll < 0.65:
		_skip(1 + 2)
		if _r() < 0.6:
			_skip(1)
		_skip(1)
		_mounds(2, ix, iz + 20.0, 180.0)
		_tuft(ix, iz, 150.0, 8.0)
	elif roll < 0.8:
		_skip(2 + 1 + 1)
		_tuft(ix, iz, 150.0, 6.0)
	else:
		_mounds(4 + int(_r() * 3.0), ix, iz, 240.0)
		_skip(4 + 4)
		if _r() < 0.5:
			_skip(2)
		_tuft(ix, iz, 180.0, 6.0)


# r3s5Island.
func _gate(ix: float, iz: float, ti: int, tj: int) -> void:
	var roll: float = _r()
	if roll < 0.25:
		_skip(5 + 3)
		if _r() < 0.6:
			_skip(2)
		if _r() < 0.35:
			_skip(3)
		_skip(2)
		_tuft(ix, iz, 170.0, 6.0)
	elif roll < 0.45:
		_skip(3 + 3 + 2 + 1 + 1)
		_tuft(ix, iz, 150.0, 5.0)
	elif roll < 0.65:
		_skip(3)
		if _r() < 0.5:
			_skip(2)
		_put("s5tamarisk", ix + 70.0, iz + 20.0, _turn(), 0.9 + _r() * 0.3)
		_put("s5tamarisk", ix - 70.0, iz + 120.0, _turn(), 0.8 + _r() * 0.3)
		_put("s5tamarisk", ix + 30.0, iz + 170.0, _turn(), 0.7 + _r() * 0.3)
		_skip(1)
		_tuft(ix, iz, 150.0, 10.0)
	elif roll < 0.8:
		_skip(2)
		if _r() < 0.5:
			_skip(1)
		_put("s5bones", ix + 60.0, iz + 110.0, _turn(), 1.0)
		if _r() < 0.6:
			_put("s5bones", ix - 60.0, iz + 40.0, _turn(), 0.8)
		_skip(1)
		_tuft(ix, iz, 140.0, 4.0)
	else:
		_put("s5dune", ix + _jig(60.0), iz - 90.0 + _jig(60.0), _turn() * 0.2 - 0.1, 1.0 + _r() * 0.4, 0.7 + _r() * 0.6)
		_put("s5dune", ix + _jig(80.0), iz + 120.0 + _jig(60.0), _turn() * 0.2 + 3.0, 0.8 + _r() * 0.3, 0.6 + _r() * 0.5)
		if _r() < 0.6:
			_put("s5tamarisk", ix + 90.0, iz + 10.0, _turn(), 0.8 + _r() * 0.3)
		if _r() < 0.4:
			_skip(1)
		_skip(1)
		_tuft(ix, iz, 120.0, 4.0)
