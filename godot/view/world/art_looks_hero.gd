class_name ArtLooksHero
extends RefCounted
## The looks of the seven heroes' own later weapons and their unions, as the browser game draws them
## (src/view3d/effects/r3artx0.js to r3artx4.js, their r3vLooks): needles planted and tossed, the parasol closing, the
## lantern's flares, the pins of the Shrike's Thorns, chords, the Dome of Silence shattering, the cinnabar seals,
## verdicts and the guard's riposte. ArtLooks hands them over with the same Fx; the browser game's point lights
## (r3vFlash) are not drawn. What stands on or around the hero while a weapon is held is ArmsDraw's.

enum {
	PLANT = 100, NEEDLE_TOSS, PARASOL_TOSS, SNAP, FLARE, DAWN_SWEEP, BURST, PIN, CHORD, HUSH_BREAK, HUSH_POP, MORTAR,
	ECHO_FLASH, SEAL, VERDICT, ACQUIT, BOOK, RIPOSTE, RAM_HIT,
}
const NAMES: Dictionary = {
	"needleplant": PLANT, "needletoss": NEEDLE_TOSS, "parasoltoss": PARASOL_TOSS, "parasnap": SNAP,
	"lanternflare": FLARE, "dawnsweep": DAWN_SWEEP, "briarburst": BURST, "thornpin": PIN, "chordring": CHORD,
	"hushbreak": HUSH_BREAK, "hushpop": HUSH_POP, "mortarcatch": MORTAR, "echoflash": ECHO_FLASH, "loopseal": SEAL,
	"verdict": VERDICT, "acquit": ACQUIT, "bookclose": BOOK, "riposte": RIPOSTE, "ramhit": RAM_HIT,
}
const A: int = ArtDraw.A
const S: int = ArtDraw.S
const D: int = ArtDraw.D
## A dome's height for its radius (r3x2DomeH).
const DOME_H: float = 0.45

var d: ArtDraw
## The solid pieces (needles, parasols, spikes, seals) go into ArmsDraw's batches (null: they are left out).
var arms: ArmsDraw


func _init(art: ArtDraw, held: ArmsDraw = null) -> void:
	d = art
	arms = held


static func c(hex: String) -> Color:
	return ArtDraw.col(hex)


func draw(id: int, f: ArtLooks.Fx, k: float, u: float) -> void:
	match id:
		PLANT:
			_plant(f, k, u)
		NEEDLE_TOSS:
			_toss_needle(f, u)
		PARASOL_TOSS:
			_toss_parasol(f, u)
		SNAP:
			_snap(f, k, u)
		FLARE:
			_flare(f, k, u)
		DAWN_SWEEP:
			_sweep(f, k, u)
		BURST:
			_burst(f, k, u)
		PIN:
			_pin(f)
		CHORD:
			_chord(f, k, u)
		HUSH_BREAK:
			_hush_break(f, k, u)
		HUSH_POP:
			var r: float = 5.0 + 14.0 * u
			d.glow_bill(A, f.x, 22.0, f.y, r * 1.2, Color.WHITE, 0.7 * k)
			d.ring(A, f.x, f.y, 20.0, r, 2.0, c("#cfe0f5"), k)
		MORTAR:
			_mortar(f, k, u)
		ECHO_FLASH:
			_echo_flash(f, k)
		SEAL:
			_loop_seal(f, k, u)
		VERDICT:
			_verdict(f, k, u)
		ACQUIT:
			var r: float = f.r * (0.6 + 1.2 * u)
			for i: int in 6:
				var a: float = float(i) * TAU / 6.0 + f.x * 0.01
				d.glow_bill(S, f.x + cos(a) * r * 0.7, 10.0 + 14.0 * u + sin(a) * r * 0.3, f.y + sin(a) * r * 0.5, r * 0.5,
						c("#cfcac0"), 0.55 * k, 0.05 * k)
		BOOK:
			_book(f, k, u)
		RIPOSTE:
			_riposte(f, k, u)
		RAM_HIT:
			_ram_hit(f, k)


## A number of the event's extra fields.
static func _more(f: ArtLooks.Fx, key: String, def: float) -> float:
	var v: Variant = f.more.get(key)
	return FightFx._fv(v) if v is float or v is int else def


## A point t of the way along a toss: from (x, y) at height h0 to (x2, y2) at h1, lifted in the middle (r3x0Arc).
static func _arc_at(f: ArtLooks.Fx, t: float, h0: float, h1: float, lift: float) -> Vector3:
	return Vector3(f.x + (f.x2 - f.x) * t, h0 + (h1 - h0) * t + sin(PI * t) * lift, f.y + (f.y2 - f.y) * t)


# ---------- needle, loom, parasol, waltz (r3artx0.js) ----------

func _plant(f: ArtLooks.Fx, k: float, u: float) -> void:
	var warm: bool = f.variant == "warm"
	var r: float = f.r * (0.45 + 0.65 * u)
	var col: Color = c("#ffe7a0") if warm else c("#c9f2dc")
	d.glow_flat(A, f.x, f.y, 1.5, r * 1.1, col, 0.3 * k)
	d.ring(A, f.x, f.y, 2.5, r, 3.0, col, k)
	d.wall(A, f.x, f.y, 0.0, r, r * 1.02, 16.0 * k, col, 0.35 * k, 0.0)
	d.arc(A, f.x, f.y, 3.0, r * 0.8, 0.0, TAU, 1.2, 0.0, Color.WHITE, k, k)
	d.line(A, f.x, 0.0, f.y, f.x, (22.0 if warm else 44.0) * k + 6.0, f.y, 3.0 * k + 1.0, 2, false, Color.WHITE, 0.6 * k, 0.0)


func _toss_needle(f: ArtLooks.Fx, u: float) -> void:
	for i: int in range(1, 6):
		var v: float = u - float(i) * 0.06
		if v <= 0.0:
			break
		var p: Vector3 = _arc_at(f, v, 30.0, 4.0, 55.0)
		d.glow_bill(A, p.x, p.y, p.z, 3.2 - float(i) * 0.4, c("#c9f2dc"), 0.55)
	if arms != null:
		var at: Vector3 = _arc_at(f, u, 30.0, 4.0, 55.0)
		var way: Vector3 = _arc_at(f, minf(1.0, u + 0.05), 30.0, 4.0, 55.0) - at
		if way.length_squared() < 1.0e-6:
			way = Vector3.DOWN
		arms.put_pin(at, Basis(Quaternion(Vector3.DOWN, way.normalized())), 0.8, false)


func _toss_parasol(f: ArtLooks.Fx, u: float) -> void:
	d.glow_flat(D, f.x + (f.x2 - f.x) * u, f.y + (f.y2 - f.y) * u, 0.8, f.r * 0.45 * u + 8.0, c("#07191c"), 0.35)
	for i: int in range(1, 5):
		var v: float = u - float(i) * 0.07
		if v <= 0.0:
			break
		var p: Vector3 = _arc_at(f, v, 30.0, 56.0, 80.0)
		d.glow_bill(A, p.x, p.y, p.z, 7.0 - float(i), c("#ff8fb5"), 0.4 - 0.07 * float(i))
	if arms != null:
		var at: Vector3 = _arc_at(f, u, 30.0, 56.0, 80.0)
		arms.put_parasol(at.x, at.y, at.z, f.r * 0.55 * (0.4 + 0.6 * u), f.time * 9.0, 1.0, 0.25)


func _snap(f: ArtLooks.Fx, k: float, u: float) -> void:
	var land: bool = f.variant == "land"
	var rr: float = f.r * 0.8
	var r1: float = rr * (0.55 + 0.6 * u)
	var rot: float = f.a + (0.0 if land else ArmsDraw.turn_of(f.x, f.y))
	d.glow_flat(A, f.x, f.y, 1.5, rr * 1.1, c("#ff8fb5"), 0.22 * k)
	d.ring(A, f.x, f.y, 3.0, r1, 6.0 * k + 1.0, c("#ff8fb5"), k)
	d.wall(A, f.x, f.y, 0.0, r1, r1 * 1.03, 26.0 * k, c("#ff8fb5"), 0.35 * k, 0.0)
	d.arc(A, f.x, f.y, 3.5, rr * (0.45 + 0.6 * u), 0.0, TAU, 2.0, 0.0, c("#fff4f6"), k, k)
	if not land and f.awake:
		bloom(d, f.x, f.y, f.r, k, rot + u * 3.0, u)
	var dd: float = f.r * (0.3 + 0.7 * u)
	var h: float = 6.0 + 34.0 * sin(PI * minf(1.0, u * 1.2))
	for i: int in 10:
		var a: float = float(i) * TAU / 10.0 + rot + u * 0.8
		var px: float = f.x + cos(a) * dd
		var pz: float = f.y + sin(a) * dd
		var ca: float = cos(a * 3.0 + u * 9.0)
		var sa: float = sin(a * 3.0 + u * 9.0)
		d.glow_bill(A, px, h, pz, 7.0, c("#ffd0da"), 0.6 * k)
		d.quad(S, px + ca * 4.0, h, pz + sa * 4.0, k, px - sa * 2.4, h + 1.0, pz + ca * 2.4, k, px + sa * 2.4, h - 1.0,
				pz - ca * 2.4, k, px - ca * 4.0, h, pz - sa * 4.0, k, c("#ff9fbb"))
	if not land and u < 0.45 and arms != null:
		arms.put_parasol(f.x, 56.0, f.y, f.r * 0.55, rot, 1.0 - u / 0.45, 0.05)


## Blossoms After Rain (r3x0Bloom): eight curling silk streamers wind under the parasol, and unfurl as it closes
## (u from 0 to 1; below 0: it stands open).
static func bloom(art: ArtDraw, x: float, z: float, r: float, alpha: float, rot: float, u: float) -> void:
	var snap: bool = u >= 0.0
	var n: int = 16
	for j: int in 8:
		var base: float = float(j) * PI / 4.0
		var turn: float = base + (1.0 - u) * 0.39 if snap else base + rot * 0.42
		for i: int in n + 1:
			var s: float = float(i) / float(n)
			var a: float = turn + (s - 1.0) * (1.0 - u * 0.7 if snap else 1.22)
			var dd: float = r * (0.14 + 0.56 * s + u * (0.27 + 0.24 * s) if snap else 0.45 + 0.5 * s)
			art.px[i] = x + cos(a) * dd
			art.pz[i] = z + sin(a) * dd
			art.py[i] = 9.0 + s * 55.0 * sin(u * PI) if snap else 12.0 + 19.0 * (1.0 - s) + 8.0 * sin(rot + float(j) * 2.0 + s * 4.0)
		art.strip(S, n + 1, 13.0 if snap else 7.0, 4, true, c("#b5235e"), 0.08 * alpha, 0.82 * alpha)
		art.strip(A, n + 1, 6.0 if snap else 2.8, 1, true, c("#ffe6ab") if j % 2 == 1 else c("#ff6b9f"), 0.16 * alpha, 0.94 * alpha)
		_petal(art, art.px[n], art.py[n], art.pz[n], turn + 1.05, (14.0 if snap else 9.0) * (0.8 if j % 2 == 1 else 1.0),
				sin(float(j) + rot) * 1.24, alpha)
		var m: int = int(float(n) * 0.61)
		_petal(art, art.px[m], art.py[m] + 10.0, art.pz[m], turn + 0.6, 6.0, float(j) + rot, 0.91 * alpha)


## A folded petal, its halves catching the light apart (r3x0Petal; its gilt line keeps the scratch points safe).
static func _petal(art: ArtDraw, x: float, y: float, z: float, a: float, size: float, tilt: float, alpha: float) -> void:
	var dx: float = cos(a) * size
	var dz: float = sin(a) * size
	var w: float = cos(tilt) * 0.51
	var h: float = sin(tilt) * size * 0.52
	for i: int in 2:
		var sd: float = -1.0 if i == 0 else 1.0
		art.quad(S, x - dx, y, z - dz, alpha, x + dx * 0.24 - dz * w * sd, y + h * sd, z + dz * 0.24 + dx * w * sd, alpha,
				x + dx * 0.56, y + size * 0.22, z + dz * 0.56, alpha, x + dx * 0.93 - dz * w * sd * 0.58,
				y + size * 0.26 + h * sd * 0.58, z + dz * 0.93 + dx * w * sd * 0.58, alpha, c("#e63e79") if i == 0 else c("#ff9ca8"))
	art.seg(S, x - dx * 0.82, y, z - dz * 0.82, x + dx * 0.58, y + size * 0.22, z + dz * 0.58, 1.7, 0.05, false,
			c("#ffe7bf"), alpha * 0.8, 0.13 * alpha)
	art.seg(A, x - dx * 0.82, y, z - dz * 0.82, x + dx * 0.58, y + size * 0.22, z + dz * 0.58, 1.7, 0.05, false,
			c("#ffe7bf"), alpha, 0.16 * alpha)


# ---------- lantern, dawn, thorn, briar (r3artx1.js) ----------

func _flare(f: ArtLooks.Fx, k: float, u: float) -> void:
	var dawn: bool = f.variant == "dawn"
	var r: float = f.r * (1.15 - k * 0.6)
	var q: float = 0.6 if dawn else 1.0
	var warm: Color = c("#ffc070") if dawn else c("#ff9a3c")
	var pale: Color = c("#fff4d8") if dawn else c("#ffe2a0")
	d.glow_flat(A, f.x, f.y, 2.0, r * 1.25, warm, 0.5 * k * q)
	d.glow_bill(A, f.x, 20.0, f.y, r * 0.85, warm, 0.45 * k * q)
	d.ring(A, f.x, f.y, 3.0, r, 4.0, pale, k * q)
	d.wall(A, f.x, f.y, 0.0, r * 0.96, r, 28.0 * k, pale, 0.3 * k * q, 0.0)
	for i: int in 8:
		var b: float = f.x * 0.01 + float(i) * TAU / 8.0
		var cb: float = cos(b)
		var sb: float = sin(b)
		d.line(A, f.x + cb * r * 0.3, 6.0, f.y + sb * r * 0.3, f.x + cb * r * 0.8, 10.0 + 26.0 * u, f.y + sb * r * 0.8, 3.2, 2,
				false, pale, k * q, k * 0.5 * q)
	d.glow_bill(A, f.x, 18.0, f.y, 8.0 + 10.0 * k, Color.WHITE, k * q)


func _sweep(f: ArtLooks.Fx, k: float, u: float) -> void:
	var r: float = f.r * (0.75 + 0.3 * u)
	var from: float = f.a - f.half
	var to: float = f.a + f.half
	d.arc(A, f.x, f.y, 2.0, r * 0.5, from, to, r, 0.0, c("#fff6c0") if f.stun else c("#ffc878"), 0.12 * k, 0.12 * k)
	# A wall of light standing on the arc's edge (r3x1ArcWall).
	d.sheet(A, f.x, f.y, from, to - from, 0.0, r, 0.0, 1.0, 0.0, 0.0, 0.0, 8.0 + 30.0 * k, 0.0,
			c("#fff6c0") if f.stun else c("#ffc878"), 0.3 * k, 0.3 * k, 0.0)
	d.arc(A, f.x, f.y, 3.0, r, from, to, 6.0, 2.0, c("#fff0d0"), 0.8 * k, 0.8 * k)
	d.arc(A, f.x, f.y, 3.0, r * 0.8, from + 0.15, to - 0.15, 2.6, 0.0, c("#ffb347"), 0.6 * k, 0.6 * k)


func _burst(f: ArtLooks.Fx, k: float, u: float) -> void:
	var r: float = f.r * (0.3 + 0.9 * u)
	var n: int = clampi(int(f.half), 3, 24)
	d.glow_flat(A, f.x, f.y, 2.0, r * 1.15, c("#d08cff"), 0.38 * k)
	d.ring(A, f.x, f.y, 3.0, r, 5.0, c("#d08cff"), k)
	d.wall(A, f.x, f.y, 0.0, r, r * 1.05, 22.0 * k, c("#d08cff"), 0.35 * k, 0.0)
	for i: int in n:
		var b: float = f.a + float(i) * TAU / float(n)
		var cb: float = cos(b)
		var sb: float = sin(b)
		var bx: float = f.x + cb * r * 0.9
		var bz: float = f.y + sb * r * 0.9
		var tx: float = bx + cb * 14.0
		var tz: float = bz + sb * 14.0
		d.tri(D, tx, 14.0, tz, k, bx - sb * 3.6, 14.0, bz + cb * 3.6, k, bx + sb * 3.6, 14.0, bz - cb * 3.6, k, c("#2a1838"))
		d.line(A, bx, 14.5, bz, tx, 14.5, tz, 1.6, 2, true, c("#ecd2ff"), k, k)
	d.glow_bill(A, f.x, 18.0, f.y, 16.0 + 16.0 * k, c("#e9c8ff"), 0.7 * k)


func _pin(f: ArtLooks.Fx) -> void:
	# The pin stands on its foe while it lives; without one (a look shown alone) where the effect is.
	var e: Foe = f.foe
	var x: float = e.x if e != null else f.x
	var z: float = e.y if e != null else f.y
	var rr: float = e.r if e != null else 14.0
	if e != null and not (e.hp > 0.0):
		return
	var fade: float = minf(1.0, f.left / 0.2)
	var grow: float = minf(1.0, maxf(0.0, f.max_life - f.left) / 0.08) * fade
	var hs: float = maxf(22.0, rr * 2.5) * grow
	var lean: Vector3 = ArmsDraw.LEAN
	var foot: Vector3 = Vector3(x - rr * 0.2, -2.0, z + rr * 0.75)
	var top: Vector3 = foot + lean * hs
	d.glow_flat(D, x, z + rr * 0.2, 1.2, rr * 1.15, c("#07060a"), 0.55 * fade)
	if arms != null:
		arms.put_spike(foot, maxf(4.2, rr * 0.3), hs)
	if f.awake:
		d.arc(A, x, z, 2.0, rr * 1.25, 0.0, TAU, 2.0, 0.0, c("#b061ff"), 0.68 * fade, 0.68 * fade)
		_cage(x, z, maxf(10.0, rr), grow, fade, f.time)
		d.glow_bill(A, top.x, top.y, top.z, 16.0 * grow, c("#ff4d94"), fade)
		d.glow_bill(A, top.x, top.y, top.z, 5.0 * grow, c("#fff2ff"), fade)
		return
	d.ring(A, x, z, 2.0, rr * 0.95, 2.2, c("#b9a2ff"), 0.8 * fade)
	var ring: float = rr + 9.0
	for i: int in 4:
		var b: float = f.time * 1.5 + float(i) * PI / 2.0
		var cb: float = cos(b)
		var sb: float = sin(b)
		d.line(A, x + cb * ring, 2.5, z + sb * ring, x + cb * (ring + 10.0), 2.5, z + sb * (ring + 10.0), 4.0, 1, true,
				c("#c9b8ff"), 0.95 * fade, 0.95 * fade)
	d.glow_bill(A, top.x, top.y, top.z, 9.0 + 3.0 * sin(f.time * 9.0), c("#efe6ff"), 0.9 * fade)


## Shrike's Larder (r3x1Cage): six barbs rise round the pinned foe and hook back over it.
func _cage(x: float, z: float, rr: float, grow: float, alpha: float, time: float) -> void:
	var segs: int = 7
	var pulse: float = 0.7 + 0.25 * cos(time * 7.0 + x)
	d.glow_flat(S, x, z, 1.2, rr * 1.68, c("#4e124a"), 0.66 * alpha)
	for i: int in 6:
		var a: float = float(i) * TAU / 6.0 + 0.46 + x * 0.04
		var ca: float = cos(a)
		var sa: float = sin(a)
		var h: float = rr * grow * (1.98 if i % 2 == 1 else 2.85)
		var w: float = rr * 0.27 * grow
		var p: Vector3 = Vector3.ZERO
		var l: Vector3 = Vector3.ZERO
		for j: int in segs + 1:
			var u: float = float(j) / float(segs)
			var bend: float = sin(u * PI)
			var dd: float = rr * (0.85 + 0.75 * bend - 0.15 * u)
			var twist: float = w * (1.1 * sin(u * 5.0 + 1.2) - 0.55 * u)
			var b: Vector3 = Vector3(x + dd * ca - twist * sa, 1.0 + u * h, z + dd * sa + twist * ca)
			var thick: float = w * (1.0 - u) * (0.9 + 1.2 * bend)
			var q: Vector3 = b + Vector3(sa * thick, thick * 0.35, -ca * thick)
			if j > 0:
				d.quad(S, p.x, p.y, p.z, alpha, l.x, l.y, l.z, alpha, b.x, b.y, b.z, alpha, q.x, q.y, q.z, alpha, c("#231034"))
				d.tri(S, p.x, p.y, p.z, alpha, l.x, l.y, l.z, 0.15 * alpha, b.x, b.y, b.z, alpha, c("#b34dde"))
				if j == 4:
					d.tri(S, l.x, l.y, l.z, alpha, b.x, b.y, b.z, alpha, b.x + ca * rr * 0.58, b.y - h * 0.22,
							b.z + sa * rr * 0.58, alpha, c("#591a70"))
			d.px[j] = b.x
			d.py[j] = b.y
			d.pz[j] = b.z
			p = b
			l = q
		d.strip(A, segs + 1, 1.9, 1, false, c("#ff4992"), alpha * 0.25, alpha)
		d.glow_bill(A, p.x, p.y, p.z, w * 1.62, c("#f764d5"), alpha * pulse)


# ---------- chord, hush, duet, echo (r3artx2.js) ----------

func _chord(f: ArtLooks.Fx, k: float, u: float) -> void:
	var inv: bool = f.variant == "inv"
	var gold: bool = f.variant == "gold"
	var strength: float = _more(f, "c", 1.0)
	var e: float = 1.0 - (1.0 - u) * (1.0 - u)
	var r: float = f.r * (1.0 - 0.8 * e) if inv else f.r * (0.2 + 0.8 * e)
	var a: float = (0.6 if f.variant == "echo" else 1.0) * (0.65 + 0.35 * minf(1.0, strength))
	var col: Color = c("#ffd36b") if gold else c("#7fb0ff")
	d.glow_flat(A, f.x, f.y, 2.0, r, col, 0.1 * k * a)
	d.ring(A, f.x, f.y, 3.0, r, 9.0, col, 0.45 * k * a)
	d.wall(A, f.x, f.y, 0.0, r, r * 1.02, (30.0 if gold else 20.0) * k, col, 0.32 * k * a, 0.0)
	d.arc(A, f.x, f.y, 4.0, r, 0.0, TAU, 3.0, 0.0, c("#fff4d0") if gold else c("#eef5ff"), k * a, k * a)
	var pale: Color = c("#fff1c0") if gold else c("#dce9ff")
	for i: int in 7:
		var b: float = f.x * 0.013 + float(i) * TAU / 7.0
		var cb: float = cos(b)
		var sb: float = sin(b)
		var x: float = f.x + cb * r
		var z: float = f.y + sb * r
		d.line(A, f.x + cb * (r - 18.0), 4.0, f.y + sb * (r - 18.0), f.x + cb * (r + 8.0), 4.0, f.y + sb * (r + 8.0), 2.6, 1,
				true, pale, k * a, k * a)
		var q: float = sin(u * 40.0 + float(i)) * 3.0 * k
		d.line(A, x, 2.0, z, x + q * sb, 16.0 + 10.0 * k, z - q * cb, 2.0, 2, false, pale, 0.8 * k * a, 0.8 * k * a)
	if not gold and not inv and f.awake:
		_mountain(f, u, r, k * a, strength)


## High Mountain (r3x2Mountain): the wave lifts seven snow-lit ridges, each on a string.
func _mountain(f: ArtLooks.Fx, u: float, r: float, a: float, strength: float) -> void:
	var step: float = TAU / 7.0
	var lift: float = minf(1.0, u * 6.0) * (1.0 - u * u)
	var height: float = minf(88.0, f.r * 0.32) * lift * (0.35 + 0.65 * strength)
	var n: int = 8
	var al: float = a * minf(1.0, u * 9.0)
	for j: int in 7:
		var angle: float = f.x * 0.013 + float(j) * step
		var h: float = height * (0.65 + 0.45 * ArtDraw.hash01(j, 7.0))
		var p: Vector3 = Vector3.ZERO
		for i: int in n + 1:
			var t: float = float(i) / float(n) - 0.5
			var b: float = angle + t * step
			var reach: float = r * (0.94 + 0.04 * cos(t * TAU))
			var y: float = 4.0 + h * (1.0 - 2.0 * absf(t)) * (1.0 if i == 4 else 0.55 + 0.48 * ArtDraw.hash01(j * n + i, 4.0))
			var q: Vector3 = Vector3(f.x + cos(b) * reach, y, f.y + sin(b) * reach)
			if i > 0:
				d.quad(S, p.x, 2.0, p.z, al * 0.31, p.x, p.y, p.z, minf(1.0, al * 1.12), q.x, 2.0, q.z, al * 0.31, q.x, q.y, q.z,
						minf(1.0, al * 1.12), c("#173575") if i <= 4 else c("#126999"))
				d.quad(A, p.x, 2.0, p.z, 0.0, p.x, p.y, p.z, al * 0.5, q.x, 2.0, q.z, 0.0, q.x, q.y, q.z, al * 0.5, c("#3ac6ff"))
			d.px[i] = q.x
			d.py[i] = q.y
			d.pz[i] = q.z
			p = q
		d.strip(S, n + 1, 8.5, 1, false, c("#132e65"), al * 0.69, al)
		d.strip(A, n + 1, 3.3, 1, false, c("#a0ffff"), al * 0.6, al)
		var top: Vector3 = Vector3(d.px[4], d.py[4], d.pz[4])
		d.glow_bill(A, top.x, top.y, top.z, 14.0, c("#ffda85"), al * 0.84)
		d.line(A, top.x, top.y - 6.0, top.z, top.x, top.y + 12.0, top.z, 3.0, 2, false, c("#ffda85"), al, 0.0)
		var span: float = step * 0.46
		d.arc(A, f.x, f.y, 4.0, r * 0.79, angle - span, angle + span, 3.0, 4.0, c("#75baff"), 0.0, al)
		d.arc(A, f.x, f.y, 3.0, r * 1.045, angle - span, angle + span, 2.0, 0.0, c("#ffcc74"), al, 0.0)


## A dome shatters: a fading shell, a white ring and twelve shards; a small one only fades. A shell that smashed it
## leaves a flash and cracks where it struck; awakened, eight seams of the canopy uncurl.
func _hush_break(f: ArtLooks.Fx, k: float, u: float) -> void:
	var big: bool = f.variant == "big"
	var col: Color = c("#e0ecff") if big else c("#cfe0f5")
	if f.variant == "weak":
		d.ring(A, f.x, f.y, 3.0, f.r * (1.0 + 0.15 * u), 2.0, col, 0.4 * k)
		d.wall(A, f.x, f.y, 0.0, f.r, f.r * 1.05, 10.0 * k, col, 0.18 * k, 0.0)
		return
	var rr: float = f.r / 1.2
	d.dome(A, f.x, f.y, rr * (1.0 + 0.35 * u), rr * DOME_H * (1.0 - 0.5 * u), col, 0.22 * k, 0.04 * k, 3)
	d.ring(A, f.x, f.y, 3.0, f.r * (0.8 + 0.3 * u), 4.0, Color.WHITE, 0.6 * k)
	d.glow_flat(A, f.x, f.y, 2.0, f.r, col, 0.12 * k)
	for i: int in 12:
		var b: float = f.spin + float(i) * TAU / 12.0
		var ph: float = 0.15 + 1.1 * ArtDraw.hash01(i, 3.1)
		var cb: float = cos(b)
		var sb: float = sin(b)
		var dd: float = rr * (0.85 + 0.55 * u) * (0.7 + 0.3 * cos(ph))
		var h: float = rr * DOME_H * sin(ph) * (1.0 - u * u) + 6.0
		var ln: float = maxf(14.0, rr * 0.09)
		var hl: float = h + 4.0 + ln * 0.3 * (1.0 - u)
		var lx: float = f.x + cos(b - 0.12) * dd
		var lz: float = f.y + sin(b - 0.12) * dd
		var qx: float = f.x + cos(b + 0.12) * dd
		var qz: float = f.y + sin(b + 0.12) * dd
		var tx: float = f.x + cb * (dd + ln)
		var tz: float = f.y + sb * (dd + ln)
		var bx: float = f.x + cb * (dd - ln * 0.4)
		var bz: float = f.y + sb * (dd - ln * 0.4)
		d.quad(S, lx, h, lz, 0.85 * k, tx, hl, tz, 0.85 * k, bx, h - 2.0, bz, 0.85 * k, qx, h, qz, 0.85 * k, col)
		d.line(A, lx, h, lz, tx, hl, tz, 2.2, 0, false, Color.WHITE, k, k)
		d.line(A, tx, hl, tz, qx, h, qz, 2.2, 0, false, Color.WHITE, k, k)
	if f.more.get("smashed", false) == true:
		var ix: float = _more(f, "ix", f.x)
		var iz: float = _more(f, "iy", f.y)
		var y: float = maxf(12.0, _more(f, "ih", maxf(24.0, rr * DOME_H)) * (1.0 - 0.3 * u))
		d.glow_bill(A, ix, y + 4.0, iz, (36.0 + rr * 0.35) * k, Color.WHITE, 0.9 * k)
		d.ring(A, ix, iz, y, 14.0 + rr * 0.55 * u, 4.5 * k + 1.0, Color.WHITE, 0.85 * k)
		for i: int in 6:
			var b: float = f.spin + float(i) * TAU / 6.0 + 0.25
			var dd: float = rr * (0.35 + 0.5 * u)
			d.line(A, ix, y, iz, ix + cos(b) * dd, maxf(4.0, y * (1.0 - 0.6 * u) - 8.0), iz + sin(b) * dd, 2.6 * k + 0.8, 1, false,
					col, 0.85 * k, 0.2 * k)
	if not big and f.awake and f.more.get("no_waves", false) != true:
		for i: int in 8:
			var b: float = float(i) * TAU / 8.0 + f.spin
			for j: int in 11:
				var t: float = float(j) / 10.0
				var az: float = b + (1.0 - t) * (0.46 + 0.38 * u)
				var dd: float = rr * (0.48 + 0.56 * t + 0.35 * u)
				d.px[j] = f.x + cos(az) * dd
				d.pz[j] = f.y + sin(az) * dd
				d.py[j] = 4.0 + rr * (0.42 - 0.40 * t * t) * k
			d.strip(S, 11, 11.0, 4, false, c("#6148ff"), 0.22 * k, 0.7 * k)
			d.strip(A, 11, 4.0, 4, false, c("#82f5ff"), 0.2 * k, k)


## A falling shell caught on the dome: a ring in the air and its burst thrown outward and up.
func _mortar(f: ArtLooks.Fx, k: float, u: float) -> void:
	var h: float = maxf(12.0, _more(f, "h", 44.0))
	var rr: float = f.r * (0.35 + 0.85 * u)
	var kind: String = str(f.more.get("kind", "fire"))
	var col: Color = c("#ff8a42")
	var hot: Color = c("#ffe399")
	match kind:
		"spout":
			col = c("#8ee6ff")
			hot = c("#e8fbff")
		"ice":
			col = c("#d8f0ff")
			hot = Color.WHITE
		"arrows":
			col = c("#e6c07b")
			hot = c("#fff1c4")
	d.glow_bill(A, f.x, h + 2.0, f.y, (30.0 + rr * 0.65) * k, Color.WHITE, 0.95 * k)
	d.ring(A, f.x, f.y, h, rr, 4.0 * k + 1.2, Color.WHITE, 0.9 * k)
	d.ring(A, f.x, f.y, h + 2.0, rr * 1.18, 2.5 * k + 0.6, c("#cfe0f5"), 0.65 * k)
	d.glow_bill(A, f.x, h + 6.0 * u, f.y, (22.0 + rr * 0.55) * k, col, 0.75 * k)
	for i: int in 8:
		var b: float = f.spin + float(i) * TAU / 8.0
		var cb: float = cos(b)
		var sb: float = sin(b)
		var d0: float = rr * 0.22
		var d1: float = rr * (0.65 + 0.65 * u)
		var lift: float = (14.0 + 24.0 * ArtDraw.hash01(i, 5.7)) * u * (1.0 - 0.35 * u)
		d.line(A, f.x + cb * d0, h + 2.0, f.y + sb * d0, f.x + cb * d1, h + lift, f.y + sb * d1, 3.0 * k + 0.8, 1, false,
				hot if i % 2 == 1 else col, 0.9 * k, 0.15 * k)


func _echo_flash(f: ArtLooks.Fx, k: float) -> void:
	d.arc(A, f.x, f.y, 3.0, f.r, f.a - 0.28, f.a + 0.28, 5.0, 2.0, Color.WHITE, k, k)
	d.arc(A, f.x, f.y, 3.0, f.r + 6.0, f.a - 0.42, f.a + 0.42, 4.0, 0.0, c("#bcd4ff"), 0.5 * k, 0.5 * k)
	var ca: float = cos(f.a)
	var sa: float = sin(f.a)
	for i: int in 6:
		var ph: float = float(i) / 5.0 * 1.1
		d.px[i] = f.x + ca * f.r * cos(ph)
		d.py[i] = f.r * DOME_H * sin(ph) + 1.0
		d.pz[i] = f.y + sa * f.r * cos(ph)
	d.strip(A, 6, 7.0 * k + 2.0, 2, false, c("#e0ecff"), k, 0.1 * k)
	d.glow_bill(A, f.x + ca * f.r, 10.0, f.y + sa * f.r, 26.0, c("#e0ecff"), 0.7 * k)


# ---------- loop, writ, inksea, ledger (r3artx3.js) ----------

static func _pop(t: float, big: bool) -> float:
	if t >= 0.15:
		return 1.0
	return 1.8 - t * 5.3 if big else 1.7 - t * 4.7


func _loop_seal(f: ArtLooks.Fx, k: float, u: float) -> void:
	var ink: bool = f.variant == "ink"
	var fire: bool = f.variant == "fire"
	var a2: float = minf(1.0, k * 2.0)
	var closed: bool = not ink and not fire and f.awake
	var pv: Variant = f.more.get("pts")
	if not closed and pv is PackedFloat64Array:
		var pts: PackedFloat64Array = pv
		if ink:
			fill(d, D, pts, f.x, f.y, 1.2, c("#2a120c"), 0.55 * a2, 0.4 * a2)
		else:
			fill(d, A, pts, f.x, f.y, 1.2, c("#d8553a"), 0.1 * a2, 0.4 * a2)
		var col: Color = c("#ffb070") if fire else c("#ff7a52")
		edge(d, A, pts, 1.6, 3.0 + 4.0 * k, col, k)
		curtain(d, A, pts, 30.0 * k, col, 0.45 * k, false, 0.0)
	d.glow_flat(A, f.x, f.y, 2.0, 46.0, c("#ff6a3d"), 0.4 * k)
	if arms != null:
		var s: float = _pop(u, false) * (26.0 if closed else 19.0) * 2.2
		arms.card(ArmsDraw.SEAL_MO if ink else ArmsDraw.SEAL_GOU, Vector3(f.x, 2.4, f.y), s, s, a2, true, 0.12)


## A closed shape's face, a fan from (cx, cz): alpha ac in the middle and ae at its edge (r3x3Fill). pts: x, y pairs.
static func fill(art: ArtDraw, l: int, pts: PackedFloat64Array, cx: float, cz: float, y: float, col: Color, ac: float,
		ae: float) -> void:
	var n: int = pts.size() >> 1
	if n < 3:
		return
	var px: float = pts[2 * n - 2]
	var pz: float = pts[2 * n - 1]
	for i: int in n:
		var x: float = pts[2 * i]
		var z: float = pts[2 * i + 1]
		art.tri(l, cx, y, cz, ac, px, y, pz, ae, x, y, z, ae, col)
		px = x
		pz = z


static func edge(art: ArtDraw, l: int, pts: PackedFloat64Array, y: float, w: float, col: Color, a: float) -> void:
	var n: int = mini(79, pts.size() >> 1)
	if n < 3:
		return
	for i: int in n + 1:
		var j: int = (i % n) * 2
		art.px[i] = pts[j]
		art.py[i] = y
		art.pz[i] = pts[j + 1]
	art.strip(l, n + 1, w, 0, true, col, a, a)


## A curtain of light h high standing on the shape's edge (fl: each side flickers) (r3x3Curtain).
static func curtain(art: ArtDraw, l: int, pts: PackedFloat64Array, h: float, col: Color, ab: float, fl: bool,
		time: float) -> void:
	var n: int = pts.size() >> 1
	if n < 3:
		return
	var px: float = pts[2 * n - 2]
	var pz: float = pts[2 * n - 1]
	var ph: float = h * (0.7 + 0.3 * sin(time * 13.0 + float(n)) if fl else 1.0)
	for i: int in n:
		var x: float = pts[2 * i]
		var z: float = pts[2 * i + 1]
		var hh: float = h * (0.7 + 0.3 * sin(time * 13.0 + float(i) * 1.9) if fl else 1.0)
		art.quad(l, px, 1.0, pz, ab, px, ph, pz, 0.0, x, 1.0, z, ab, x, hh, z, 0.0, col)
		px = x
		pz = z
		ph = hh


func _verdict(f: ArtLooks.Fx, k: float, u: float) -> void:
	var ledger: bool = f.variant == "ledger"
	var e: float = minf(1.0, u * 2.5)
	var rr: float = f.r
	var r: float = rr * (0.25 + 0.75 * e)
	if not ledger and f.awake:
		_docket(f.x, f.y, r, u, k)
	d.glow_flat(A, f.x, f.y, 2.0, rr * 0.7, c("#d8553a"), 0.3 * k)
	d.ring(A, f.x, f.y, 2.5, r, 1.0 + 5.0 * k, c("#e0402a"), 0.9 * k)
	d.wall(A, f.x, f.y, 0.0, r, r, 26.0 * k, c("#e0402a"), 0.35 * k, 0.0)
	d.arc(S, f.x, f.y, 2.6, rr * (0.15 + 0.75 * e), 0.0, TAU, 2.0, 0.0, c("#f4e6b8"), 0.5 * k, 0.5 * k)
	if u < 0.3:
		var g: float = 1.0 - u / 0.3
		d.line(A, f.x, 2.0, f.y, f.x, 70.0 * g + 10.0, f.y, 14.0 * g, 1, false, c("#ffd9b0"), 0.8 * g, 0.0)
	if arms != null:
		var s: float = _pop(u, true) * 24.0 * 2.2
		arms.card(ArmsDraw.SEAL_BU if ledger else ArmsDraw.SEAL_PAN, Vector3(f.x, 2.8, f.y), s, s, minf(1.0, k * 1.8), true, 0.12)


## Double Docket (r3x3Docket): eight trigrams spin out of the stamped verdict on red lacquer.
func _docket(x: float, z: float, r: float, u: float, k: float) -> void:
	var angle: float = 0.12 + 0.92 * k * k
	var o: float = minf(1.0, 2.0 * k)
	d.glow_flat(S, x, z, 1.8, r, c("#39111a"), 0.65 * o, 0.43 * o)
	d.arc(S, x, z, 2.0, r * 0.66, 0.0, TAU, r * 0.23, 0.0, c("#bf3014"), o, o)
	d.arc(A, x, z, 3.0, r * 0.49, 0.0, TAU, 2.0, 0.0, c("#ffbd5f"), o, o)
	for i: int in 8:
		var b: float = angle + float(i) * TAU / 8.0
		var cb: float = cos(b)
		var sb: float = sin(b)
		var gold: Color = c("#ffc45e")
		for j: int in 3:
			var dd: float = r * (0.58 + float(j) * 0.077)
			var w: float = dd * 0.19
			var cx: float = x + cb * dd
			var cz: float = z + sb * dd
			if ((i >> j) & 1) == 1:
				var g: float = w * 0.23
				d.line(A, cx - sb * w, 3.0, cz + cb * w, cx - sb * g, 3.0, cz + cb * g, r * 0.035, 0, true, gold, o, o)
				d.line(A, cx + sb * w, 3.0, cz - cb * w, cx + sb * g, 3.0, cz - cb * g, r * 0.035, 0, true, gold, o, o)
			else:
				d.line(A, cx - sb * w, 3.0, cz + cb * w, cx + sb * w, 3.0, cz - cb * w, r * 0.035, 0, true, gold, o, o)
		d.arc(A, x, z, 3.0, r * 0.82, b - 0.31, b + 0.31, 2.5, 1.0, c("#ff8f3d"), o, 0.3 * o)
		var dd: float = r * 0.92
		var h: float = (38.0 + 12.0 * cos(float(i) * 4.0)) * sin(u * PI)
		for j: int in 7:
			var t: float = float(j) / 6.0
			var a: float = b + t * t * 0.44
			var dist: float = dd + 6.0 * sin(t * 4.0)
			d.px[j] = x + cos(a) * dist
			d.pz[j] = z + sin(a) * dist
			d.py[j] = 1.0 + h * t
		d.strip(A, 7, 11.0, 4, false, c("#ff4722"), 0.76 * o, 0.22 * o)
		d.strip(A, 7, 3.0, 2, false, c("#ffdd76"), o, 0.25 * o)
		d.glow_bill(A, x + cb * dd, 2.0, z + sb * dd, 11.0, c("#ffdd76"), 0.87 * o)


## The ledger's two covers swing shut over her head (r3x3Book).
func _book(f: ArtLooks.Fx, k: float, u: float) -> void:
	var sh: float = minf(1.0, u / 0.35)
	var ct: float = cos(sh * PI / 2.0)
	var st: float = sin(sh * PI / 2.0)
	var paper: Color = c("#f4e6b8")
	d.ring(A, f.x, f.y, 2.0, f.r * minf(1.0, 0.4 + u * 1.5), 3.0, paper, 0.3 * k)
	var fwd: Vector3 = d.cam_basis.z
	var mid: Vector3 = Vector3(f.x, 92.0, f.y)
	var a: float = minf(1.0, k * 2.0)
	d.glow_bill(A, mid.x, mid.y, mid.z, 64.0, paper, 0.35 * k)
	var b: Vector3 = mid - d.ux * 22.0
	var t: Vector3 = mid + d.ux * 22.0
	for i: int in 2:
		var s: float = -1.0 if i == 0 else 1.0
		var o: Vector3 = (d.rx * s * ct + fwd * st) * 34.0 + d.ux * 6.0 * (1.0 - sh)
		d.quad(S, b.x, b.y, b.z, a, t.x, t.y, t.z, a, b.x + o.x, b.y + o.y, b.z + o.z, a, t.x + o.x, t.y + o.y, t.z + o.z, a, paper)
		d.line(S, t.x + o.x, t.y + o.y, t.z + o.z, b.x + o.x, b.y + o.y, b.z + o.z, 2.0, 0, false, c("#5a4630"), a, a)
	d.line(S, b.x, b.y, b.z, t.x, t.y, t.z, 2.5, 0, false, c("#5a4630"), a, a)
	if sh >= 1.0 and arms != null:
		arms.card(ArmsDraw.COVER, mid + fwd * 4.0, 48.0, 48.0, a, false, 0.0)


# ---------- ram, parry, gallop, gate (r3artx4.js) ----------

func _riposte(f: ArtLooks.Fx, k: float, u: float) -> void:
	var r: float = f.r * (1.05 - k * 0.3)
	d.glow_flat(A, f.x, f.y, 2.0, r, c("#d9e6a8"), 0.25 * k)
	d.ring(A, f.x, f.y, 2.6, r, 1.0 + 6.0 * k, c("#fbfff0"), k)
	d.ring(A, f.x, f.y, 2.4, r * 0.9, 2.2, c("#8fbf4a"), 0.8 * k)
	d.wall(A, f.x, f.y, 0.0, r, r * 1.02, 28.0 * k, c("#d9e6a8"), 0.4 * k, 0.0)
	for i: int in 9:
		var b: float = float(i) * TAU / 9.0 - (1.0 - k) * 2.0
		var gx: float = f.x + cos(b) * r * 0.78
		var gz: float = f.y + sin(b) * r * 0.78
		bill_ring(d, A, gx, 16.0, gz, 6.0, 2.0, c("#f6f0c8"), k, 8)
		d.glow_bill(A, gx, 16.0, gz, 5.0, Color.WHITE, k * k)
	if u < 0.25:
		d.glow_bill(A, f.x, 36.0, f.y, 60.0, c("#f4ffd8"), 0.5 * (1.0 - u / 0.25))


## A ring facing the camera (r3x4BRing).
static func bill_ring(art: ArtDraw, l: int, x: float, y: float, z: float, r: float, w: float, col: Color, a: float,
		segs: int) -> void:
	for i: int in segs + 1:
		var t: float = float(i) / float(segs) * TAU
		var o: Vector3 = art.rx * (cos(t) * r) + art.ux * (sin(t) * r)
		art.px[i] = x + o.x
		art.py[i] = y + o.y
		art.pz[i] = z + o.z
	art.strip(l, segs + 1, w, 0, false, col, a, a, false)


func _ram_hit(f: ArtLooks.Fx, k: float) -> void:
	var s: float = (1.0 + (1.0 - k) * 0.7) * 1.35
	var ca: float = cos(f.a)
	var sa: float = sin(f.a)
	var col: Color = c("#f2ffc0") if str(f.more.get("by", "")) == "gallop" else c("#e6f2c8")
	for j: int in 2:
		var ax: float = (-8.0 + float(j) * 9.0) * s
		var bx: float = (2.0 + float(j) * 9.0) * s
		var ay: float = 9.0 * s
		for low: int in 2:
			var y: float = 16.0 if low == 0 else 2.0
			_pt(0, f.x + ax * ca + ay * sa, y, f.y + ax * sa - ay * ca)
			_pt(1, f.x + bx * ca, y, f.y + bx * sa)
			_pt(2, f.x + ax * ca - ay * sa, y, f.y + ax * sa + ay * ca)
			if low == 0:
				d.strip(A, 3, 4.0, 0, false, col, k, k)
			else:
				d.strip(A, 3, 3.0, 0, true, col, 0.6 * k, 0.6 * k)
	d.glow_bill(A, f.x, 14.0, f.y, 14.0, col, 0.35 * k)


func _pt(i: int, x: float, y: float, z: float) -> void:
	d.px[i] = x
	d.py[i] = y
	d.pz[i] = z
