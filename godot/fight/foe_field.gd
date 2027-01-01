class_name FoeField
extends RefCounted
## Where the foes stand while the heroes' weapons strike: positions and sizes in packed arrays, and a grid over them,
## so a shot asks only about the foes near it. Taken once a step (Arms.step); no foe moves until the weapons are
## done, and one that arrives meanwhile is at the end of the fight's list, past n, where callers look at it directly.
## Whether a foe still lives is always asked of the foe. Outside the weapons' step n is 0 and every caller walks the
## fight's list. The answers are those of a walk over all foes, in the same order.

## Cells of the grid each way (a power of two; it wraps around) and their width.
const GRID: int = 32
const CELL: float = 64.0
## Exact in IEEE 754 (1/64 = 2^-6): multiplying by INV_CELL is bit-identical to dividing by CELL.
const INV_CELL: float = 1.0 / CELL
## A reach of more cells than this each way is quicker as a plain walk.
const MOST_CELLS: int = 4
static var _empty: PackedInt32Array = PackedInt32Array()

var n: int = 0
var xs: PackedFloat64Array = PackedFloat64Array()
var ys: PackedFloat64Array = PackedFloat64Array()
var rs: PackedFloat64Array = PackedFloat64Array()
var _big: float = 0.0
var _first: PackedInt32Array = PackedInt32Array()
var _next: PackedInt32Array = PackedInt32Array()
var _gridded: bool = false


func take(foes: Array[Foe]) -> void:
	n = foes.size()
	_gridded = false
	_big = 0.0
	if n > xs.size():
		xs.resize(n)
		ys.resize(n)
		rs.resize(n)
	for i: int in n:
		var e: Foe = foes[i]
		xs[i] = e.x
		ys[i] = e.y
		rs[i] = e.r
		if e.r > _big:
			_big = e.r


## The weapons are done: the foes may move again.
func drop() -> void:
	n = 0


func _fill() -> void:
	_gridded = true
	if _first.size() != GRID * GRID:
		_first.resize(GRID * GRID)
	_first.fill(-1)
	if n > _next.size():
		_next.resize(n)
	var lxs: PackedFloat64Array = xs
	var lys: PackedFloat64Array = ys
	for i: int in n:
		var at: int = (int(floorf(lxs[i] * INV_CELL)) & (GRID - 1)) * GRID + (int(floorf(lys[i] * INV_CELL)) & (GRID - 1))
		_next[i] = _first[at]
		_first[at] = i


## The places in the fight's list, in order, of the foes (among the first n) whose edge lies within r of (x, y).
func near(x: float, y: float, r: float) -> PackedInt32Array:
	if n == 0:
		return _empty
	var far: float = r + _big
	var x0: int = int(floorf((x - far) * INV_CELL))
	var x1: int = int(floorf((x + far) * INV_CELL))
	var y0: int = int(floorf((y - far) * INV_CELL))
	var y1: int = int(floorf((y + far) * INV_CELL))
	var lxs: PackedFloat64Array = xs
	var lys: PackedFloat64Array = ys
	var lrs: PackedFloat64Array = rs
	var out: PackedInt32Array = _empty
	if x1 - x0 >= MOST_CELLS or y1 - y0 >= MOST_CELLS:
		for i: int in n:
			var dx: float = lxs[i] - x
			var dy: float = lys[i] - y
			var reach: float = r + lrs[i]
			if dx * dx + dy * dy < reach * reach:
				if out.is_empty():
					out = PackedInt32Array()
				out.append(i)
		return out
	if not _gridded:
		_fill()
	var lfirst: PackedInt32Array = _first
	var lnext: PackedInt32Array = _next
	for gx: int in range(x0, x1 + 1):
		var row: int = (gx & (GRID - 1)) * GRID
		for gy: int in range(y0, y1 + 1):
			var i: int = lfirst[row + (gy & (GRID - 1))]
			while i >= 0:
				var dx: float = lxs[i] - x
				var dy: float = lys[i] - y
				var reach: float = r + lrs[i]
				if dx * dx + dy * dy < reach * reach:
					if out.is_empty():
						out = PackedInt32Array()
					out.append(i)
				i = lnext[i]
	if out.size() > 1:
		out.sort()
	return out
