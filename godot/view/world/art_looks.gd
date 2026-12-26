class_name ArtLooks
extends RefCounted
## The fight's art looks as the browser game draws them (src/view3d/effects/r3artfx.js, r3vLooks): brush cuts for
## sweeps and lashes, fire wheels, water crests, jade petals, spears, bolts, quakes, stone peaks, blooms and the rest,
## built from ArtDraw's primitives. Which look an effect of the fight uses, and its tint, is data
## (effects.json, a look's "draw"); the shapes and their colours are the browser game's, line for line.
##
## It reads nothing of the fight: FightFx hands each effect over as an Fx (its place, size, angle, the picture's own
## spin and seed) with k (1 new, 0 gone) and u = 1 - k.

## The effect being drawn (one, reused: a frame makes none).
class Fx:
	extends RefCounted
	var x: float = 0.0
	var y: float = 0.0
	var r: float = 0.0
	var a: float = 0.0
	var half: float = 0.0
	var spin: float = 0.0
	var roll: float = 0.0
	var x2: float = 0.0
	var y2: float = 0.0
	var tint: Color = Color.WHITE
	var tinted: bool = false
	var stun: bool = false
	## The view's clock in seconds (bolts flicker with it) and the stage's number (a peak's stone).
	var time: float = 0.0
	var stage: int = 0
	## For the heroes' own weapons (ArtLooksHero): which form of the look it is, whether its weapon is awakened, the
	## event's extra fields, the foe it marks, and the seconds it has left and lasts in all.
	var variant: String = ""
	var awake: bool = false
	var more: Dictionary = {}
	var foe: Foe = null
	var left: float = 0.0
	var max_life: float = 1.0


enum {
	NONE, BELL, CHIME, TRIBULATION, SWEEP, WHEEL, RIBBON, AURORA, STOMP, COLLAPSE, AFTER, PEAK, THRUST, AZURE, CRESCENT,
	SPLIT, BOLT, HEAVENS, CHAIN, LEAP, BOOM, BLOOM, SPLASH, METEOR, PILLAR_FALL, PILLAR, ECLIPSE, GOLDBELL, CLEAVE, ROAR,
	QIN,
}
const NAMES: Dictionary = {
	"bell": BELL, "chime": CHIME, "tribulation": TRIBULATION, "sweep": SWEEP, "wheel": WHEEL, "ribbon": RIBBON,
	"aurora": AURORA, "stomp": STOMP, "collapse": COLLAPSE, "after": AFTER, "peak": PEAK, "thrust": THRUST,
	"azure": AZURE, "crescent": CRESCENT, "split": SPLIT, "bolt": BOLT, "heavens": HEAVENS, "chain": CHAIN,
	"leap": LEAP, "boom": BOOM, "bloomBurst": BLOOM, "splash": SPLASH, "meteor": METEOR, "pillarFall": PILLAR_FALL,
	"pillar": PILLAR, "eclipse": ECLIPSE, "goldbell": GOLDBELL, "cleave": CLEAVE, "roar": ROAR, "qinring": QIN,
}
## How a look's spin is made: the picture rolls an angle, or it is the way round the fight gives (its x2).
const SPIN_ROLLED: Array[int] = [SWEEP, WHEEL, CRESCENT, ArtLooksHero.HUSH_BREAK, ArtLooksHero.MORTAR]

const A: int = ArtDraw.A
const S: int = ArtDraw.S
const D: int = ArtDraw.D
const JADE: int = 0
const SUN: int = 1
const SILK: int = 2
const AURORA_PAL: int = 3

## r3vStone: each stage's stone, dark to light (the browser game's first three stages; the rest use the first).
const STONE: Array = [
	["#2b3a3a", "#5e6a64", "#8a8f86", "#c9cfc0"],
	["#24100e", "#5a3428", "#7a4a38", "#c9a28a"],
	["#1a1e3a", "#4a5078", "#6f7594", "#b9c0e0"],
]

var d: ArtDraw
var own: ArtLooksHero


func _init(art: ArtDraw, arms: ArmsDraw = null) -> void:
	d = art
	own = ArtLooksHero.new(art, arms)


## Which drawing a name is (NONE: not one of these).
static func id_of(name: String) -> int:
	var v: Variant = NAMES.get(name, ArtLooksHero.NAMES.get(name, NONE))
	return v if v is int else NONE


static func c(hex: String) -> Color:
	return ArtDraw.col(hex)


func draw(id: int, f: Fx, k: float, u: float) -> void:
	if id >= ArtLooksHero.PLANT:
		own.draw(id, f, k, u)
		return
	match id:
		BELL:
			_bell(f, k)
		CHIME:
			_chime(f, k, u)
		TRIBULATION:
			_tribulation(f, k)
		SWEEP:
			var lead: float = f.spin + u * TAU * 1.1
			d.cut_arc(f.x, f.y, k, lead - 2.4, lead, f.r * 0.88, 48.0 if f.stun else 37.0, SUN)
			d.line(D, f.x, 22.0, f.y, f.x + cos(lead) * f.r, 22.0, f.y + sin(lead) * f.r, 5.0, 0, true, c("#8a5a2b"), k, k)
		WHEEL:
			_wheel(f, k, u)
		RIBBON:
			_lash(f, k, u, false)
		AURORA:
			_lash(f, k, u, true)
		STOMP:
			_quake(f, k, u, c("#d9a066"), c("#2c2218"), 8)
		COLLAPSE:
			_collapse(f, k, u)
		AFTER:
			var r: float = f.r * (1.0 - k * 0.3)
			d.ring(A, f.x, f.y, 3.0, r, 5.0, c("#d9a066"), k * 0.8)
			d.ring(A, f.x, f.y, 4.0, r - 6.0, 1.8, c("#fff1d0"), k * 0.8)
		PEAK:
			_peak(f, k, u)
		THRUST:
			_spear(f, k, u, c("#7fd4ff"), 26.0)
		AZURE:
			_azure(f, k, u)
		CRESCENT:
			var r: float = f.r * (1.1 - k * 0.2)
			var a: float = f.spin + u * TAU
			d.glow_flat(A, f.x, f.y, 2.0, r, c("#ffd36b"), 0.2 * k)
			d.cut_arc(f.x, f.y, k, a - 2.6, a, r, 51.0, SUN)
		SPLIT:
			_split(f, k)
		BOLT:
			_bolt_fx(f, k, c("#b48cff"), Color.WHITE, 3.0, 7, false)
		HEAVENS:
			_heavens(f, k, u)
		CHAIN:
			_chain(f, k)
		LEAP:
			_leap(f, k)
		BOOM:
			var r: float = f.r * (1.1 - k * 0.6)
			var col: Color = f.tint if f.tinted else c("#ffe08a")
			d.glow_flat(A, f.x, f.y, 2.0, r, col, 0.55 * k)
			d.ring(A, f.x, f.y, 3.0, r, 5.0, col, k)
			d.dome(A, f.x, f.y, r * 0.9, r * 0.55, col, 0.5 * k, 0.04 * k, 5)
			d.glow_bill(A, f.x, r * 0.22, f.y, r * 0.8, col, 0.6 * k)
		BLOOM:
			_bloom(f, k, u)
		SPLASH:
			var r: float = f.r * (1.2 - k * 0.7)
			var col: Color = f.tint if f.tinted else c("#ff9b5e")
			for i: int in 10:
				var b: float = float(i) * TAU / 10.0 + f.x
				var hh: float = 4.0 + 16.0 * sin(PI * u) * (0.6 + 0.4 * ArtDraw.hash01(i, f.x))
				d.glow_bill(A, f.x + cos(b) * r, hh, f.y + sin(b) * r * 0.9, 6.0, col, 0.95 * k, 0.35 * k)
			d.glow_flat(A, f.x, f.y, 2.0, r, col, 0.25 * k)
		METEOR:
			_meteor(f, k)
		PILLAR_FALL:
			d.ring(A, f.x, f.y, 3.0, f.r * (0.4 + 0.6 * u), 3.0, c("#ffe9a0"), 0.8)
			d.wall(A, f.x, f.y, 0.0, 4.5, 4.5, 720.0, c("#ffe9a0"), 0.55, 0.1)
		PILLAR:
			_pillar(f, k)
		ECLIPSE:
			_eclipse(f, k, u)
		GOLDBELL:
			d.arc(A, f.x, f.y, 22.0, 40.0, f.a - 0.7, f.a + 0.7, 6.0, 10.0, c("#f7c948"), 0.5 * k, k)
			d.arc(A, f.x, f.y, 26.0, 40.0, f.a - 0.7, f.a + 0.7, 1.8, 4.0, c("#fff3b0"), 0.5 * k, k)
		CLEAVE:
			var t: float = minf(1.0, u * 3.0)
			var from: float = f.a - f.half
			var to: float = from + 2.0 * f.half * t
			if to - from >= 0.03:
				d.cut_arc(f.x, f.y, k, from, to, f.r * 0.95, f.r * 0.44, JADE)
		ROAR:
			_roar(f, k, u)
		QIN:
			_qin(f, k, u)


func _bell(f: Fx, k: float) -> void:
	var r: float = f.r * (1.0 - k * 0.85)
	d.ring(A, f.x, f.y, 3.0, r, 5.0, c("#dffef4"), k * 0.75)
	d.glow_flat(A, f.x, f.y, 2.0, r, c("#a7fbe0"), 0.14 * k)
	d.wall(A, f.x, f.y, 0.0, r, r, 26.0 * k, c("#a7fbe0"), 0.4 * k, 0.0)
	d.arc(A, f.x, f.y, 4.0, r * 0.9, 0.0, TAU, 1.6, 0.0, c("#effff8"), k, k)


func _tribulation(f: Fx, k: float) -> void:
	var r: float = f.r * (1.0 - k * 0.8)
	d.glow_flat(A, f.x, f.y, 2.0, r, c("#8d6bff"), 0.25 * k)
	d.ring(A, f.x, f.y, 3.0, r, 7.0, c("#c3a6ff"), k)
	d.wall(A, f.x, f.y, 0.0, r, r, 44.0 * k, c("#c3a6ff"), 0.45 * k, 0.0)
	d.ring(A, f.x, f.y, 4.0, r * 0.9, 2.4, c("#ffe9a0"), k)
	var sd: float = floorf(f.time * 20.0)
	for i: int in 10:
		var b: float = float(i) * TAU / 10.0 + f.time * 0.5
		var b2: float = b + 0.35
		d.bolt(A, f.x + cos(b) * r, 10.0, f.y + sin(b) * r, f.x + cos(b2) * r, 34.0, f.y + sin(b2) * r, 4, 9.0,
				float(i) + sd * 0.1, 3.2, k, 0, c("#efe6ff"), c("#8d6bff"))


func _lash(f: Fx, k: float, u: float, aurora: bool) -> void:
	var t: float = minf(1.0, u * 2.2)
	var from: float = f.a - f.spin * f.half
	var to: float = from + f.spin * 2.0 * f.half * t
	d.cut_arc(f.x, f.y, k, from, to, f.r * 0.92, 46.0 if aurora else 35.0, AURORA_PAL if aurora else SILK)


func _quake(f: Fx, k: float, u: float, col: Color, crack: Color, n: int) -> void:
	var r: float = f.r * (1.0 - k * 0.6)
	d.glow_flat(A, f.x, f.y, 2.0, r, col, 0.3 * k)
	d.ring(A, f.x, f.y, 3.0, r, 9.0, col, k * 0.9)
	d.wall(A, f.x, f.y, 0.0, r, r * 1.04, 16.0 * k, col, 0.32 * k, 0.0)
	var reach: float = f.r * 0.85 * (0.5 + 0.5 * minf(1.0, u * 3.0))
	for i: int in n:
		var b: float = f.roll + float(i) * TAU / float(n)
		var mid: float = b + sin(float(i) * 3.1) * 0.15
		_pt(0, f.x + cos(b) * 20.0, 2.2, f.y + sin(b) * 20.0)
		_pt(1, f.x + cos(mid) * f.r * 0.5, 2.2, f.y + sin(mid) * f.r * 0.5)
		_pt(2, f.x + cos(b) * reach, 2.2, f.y + sin(b) * reach)
		d.strip(D, 3, 6.0, 1, true, crack, k * 0.9, k * 0.9)
		d.strip(A, 3, 2.5, 1, true, col, k * 0.7, k * 0.7)


func _pt(i: int, x: float, y: float, z: float) -> void:
	d.px[i] = x
	d.py[i] = y
	d.pz[i] = z


func _collapse(f: Fx, k: float, u: float) -> void:
	_quake(f, k, u, c("#ffcf6a"), c("#3a2a10"), 10)
	var r: float = f.r * (1.0 - k * 0.6)
	d.wall(A, f.x, f.y, 0.0, r * 0.96, r * 0.81, 56.0 * k, c("#ff761e"), 0.76 * k, 0.0)
	for i: int in 10:
		var b: float = f.roll + float(i) * TAU / 10.0
		for j: int in 7:
			var dd: float = f.r * (0.13 + float(j) * 0.13)
			var q: float = b + (ArtDraw.hash01(i * 7 + j, 9.0) - 0.5) * 0.23
			_pt(j, f.x + dd * cos(q), 3.0, f.y + dd * sin(q))
		d.strip(D, 7, 10.0, 4, true, c("#501905"), k, k)
		d.strip(D, 7, 6.0, 4, true, c("#ff7923"), k, k)
		d.strip(D, 7, 2.6, 4, true, c("#fffcb6"), k, k)


func _spear(f: Fx, k: float, u: float, col: Color, width: float) -> void:
	var reach: float = f.r * minf(1.0, u * 3.0 + 0.25)
	var ca: float = cos(f.a)
	var sa: float = sin(f.a)
	var x0: float = f.x
	var z0: float = f.y
	var y: float = 24.0
	d.line(A, x0, y, z0, x0 + ca * reach, y, z0 + sa * reach, width * 1.2, 2, true, col, 0.6 * k, 0.6 * k)
	d.line(A, x0, y + 6.0, z0, x0 + ca * reach, y + 6.0, z0 + sa * reach, width * 0.8, 2, false, col, 0.25 * k, 0.25 * k)
	var white: Color = c("#f2fbff")
	d.line(A, x0, y, z0, x0 + ca * (reach - 14.0), y, z0 + sa * (reach - 14.0), 5.0, 1, true, white, k, k)
	var hx: float = x0 + ca * (reach + 12.0)
	var hz: float = z0 + sa * (reach + 12.0)
	var bx: float = x0 + ca * (reach - 14.0)
	var bz: float = z0 + sa * (reach - 14.0)
	d.tri(A, hx, y, hz, k, bx - sa * 8.0, y, bz + ca * 8.0, k, bx + sa * 8.0, y, bz - ca * 8.0, k, white)
	d.glow_bill(A, hx, y, hz, 30.0, col, 0.7 * k)


func _bolt_fx(f: Fx, k: float, glow: Color, core: Color, w: float, segs: int, heavy: bool) -> void:
	var sd: float = f.roll + floorf(f.time * 26.0) * 0.37
	d.bolt(A, f.x + 24.0, 400.0, f.y, f.x, 1.0, f.y, segs, 24.0, sd, w * 1.05, k, 3 if heavy else 1, core, glow)
	d.glow_flat(A, f.x, f.y, 2.0, 50.0, glow, 0.7 * k)
	d.glow_bill(A, f.x, 16.0, f.y, 48.0, glow, 0.55 * k)
	d.ring(A, f.x, f.y, 3.0, 38.0 * (1.3 - k * 0.6), 4.0, core, k * 0.8)
	d.wall(A, f.x, f.y, 0.0, 34.0, 40.0, 30.0 * k, glow, 0.4 * k, 0.0)


func _wheel(f: Fx, k: float, u: float) -> void:
	var x: float = f.x
	var z: float = f.y
	var r: float = f.r * (0.8 + 0.25 * u)
	var a: float = minf(1.0, k * 1.7)
	var rot: float = f.spin + u * (4.5 - 1.7 * u)
	var n: int = 11
	d.glow_flat(A, x, z, 2.0, r, c("#e85012"), 0.16 * k)
	d.arc(S, x, z, 3.0, r * 0.91, 0.0, TAU, r * 0.11, 5.0, c("#7c220c"), 0.72 * a, 0.72 * a)
	d.wall(A, x, z, 5.0, r * 0.94, r, 38.0 * k, c("#e87016"), 0.48 * a, 0.0)
	d.arc(A, x, z, 6.0, r * 0.95, 0.0, TAU, 3.2, 2.0, c("#f0d478"), 0.68 * a, 0.68 * a)
	d.arc(A, x, z, 4.0, r * 0.84, 0.0, TAU, 1.8, 0.0, c("#e88a24"), 0.62 * a, 0.62 * a)
	for i: int in 8:
		var b: float = rot + float(i) * TAU / 8.0
		for j: int in n + 1:
			var t: float = float(j) / float(n)
			var dd: float = r * (0.23 + 0.71 * t)
			var q: float = b + 0.9 * t * t - 0.32 * t
			_pt(j, x + cos(q) * dd, 5.0 + 20.0 * t * (1.0 - t), z + sin(q) * dd)
		d.strip(S, n + 1, 0.145 * r, 4, true, c("#bf3009"), 0.12 * a, 0.80 * a)
		d.strip(A, n + 1, 0.09 * r, 4, true, c("#e86a10"), 0.02 * a, 0.58 * a, false)
		d.strip(A, n + 1, 2.6, 4, true, c("#f0d888"), 0.16 * a, 0.65 * a, false)
		# A crescent of flame folds back over each spoke, then scatters.
		for j: int in n + 1:
			var t: float = float(j) / float(n)
			var dd: float = r * (0.91 + 0.14 * t)
			var q: float = b + 0.6 - 0.56 * t
			_pt(j, x + cos(q) * dd, 9.0 + k * (40.0 * t + 9.0 * sin(6.0 * t + 4.0 * u)), z + sin(q) * dd)
		d.strip(A, n + 1, r * 0.10, 4, true, c("#e8540e"), 0.62 * a, 0.24 * a)
		d.strip(A, n + 1, r * 0.032, 2, true, c("#f0c44a"), 0.65 * a, 0.40 * a)
		d.spark(d.px[0], d.py[0], d.pz[0], r * 0.062, c("#f2e2a6"), 0.62 * a)
		var q2: float = float(i) * TAU / 8.0 - u * 1.6
		var cq: float = cos(q2)
		var sq: float = sin(q2)
		d.tri(A, x + (cq * 0.22 - sq * 0.05) * r, 3.0, z + (sq * 0.22 + cq * 0.05) * r, a,
				x + (cq * 0.22 + sq * 0.05) * r, 3.0, z + (sq * 0.22 - cq * 0.05) * r, a, x + cq * r * 0.51, 7.0,
				z + sq * r * 0.51, 0.0, c("#ffbd34"))
	d.ring(A, x, z, 4.0, r * 0.23, 3.0, c("#fff39b"), a)


func _qin(f: Fx, k: float, u: float) -> void:
	var x: float = f.x
	var z: float = f.y
	var n: int = 64
	for i: int in 4:
		var t: float = (4.0 * u - float(i)) * 0.4
		if t < 0.0 or t >= 1.0:
			continue
		var r: float = f.r * float(i + 1) / 4.0
		var phase: float = float(i) * 1.9 - t * 5.0
		var a: float = minf(minf(1.0, (1.0 - t) * 1.55), k * 9.0)
		var h: float = (10.0 + 20.0 * (1.0 - t)) * minf(1.0, r / 110.0)
		d.wall(A, x, z, 2.0, r, r * 0.88, h, c("#2c6ce0"), 0.30 * a, 0.0)
		d.arc(A, x, z, 3.0, r, 0.0, TAU, 1.8, 0.0, c("#70d4e8"), a * 0.55, a * 0.55)
		var amp: float = minf(7.0, r * 0.065)
		for j: int in n + 1:
			var b: float = float(j) * TAU / float(n)
			var dd: float = r - 11.0 + amp * sin(4.0 * b + phase)
			_pt(j, x + cos(b) * dd, 8.0 + h * (0.53 + 0.32 * cos(4.0 * b + phase) + 0.15 * sin(8.0 * b + phase * 3.0)),
					z + sin(b) * dd)
		d.strip(S, n + 1, 13.0, 0, true, c("#102588"), a * 0.82, a * 0.82)
		d.strip(A, n + 1, 8.5, 0, true, c("#1c8ee0"), a * 0.52, a * 0.52, false)
		d.strip(A, n + 1, 2.4, 0, true, c("#a8e4f5"), a * 0.68, a * 0.68, false)
		for j: int in 4:
			var b: float = (float(j) * TAU - phase) / 4.0
			var cb: float = cos(b)
			var sb: float = sin(b)
			var px: float = x + cb * (r - 11.0)
			var pz: float = z + sb * (r - 11.0)
			var y: float = 8.0 + h * (0.85 + 0.15 * sin(phase))
			d.glow_bill(A, px, y, pz, 13.0, c("#58bce8"), 0.28 * a)
			d.spark(px, y, pz, 8.0, c("#cceeff"), 0.62 * a)
			for l: int in 2:
				var dd: float = r - 6.0 + sin(float(j + l)) * 11.0
				var angle: float = b - 0.12 * float(1 + l)
				var q: float = t * 2.2 + float(l) * 0.35
				var spray: float = q - floorf(q)
				d.spark(x + dd * cos(angle), y + 28.0 * spray, z + dd * sin(angle), 4.5, c("#cceeff"),
						(1.0 - spray) * 0.55 * a)


func _chime(f: Fx, k: float, u: float) -> void:
	var r: float = f.r * (1.0 - k * 0.85)
	var x: float = f.x
	var z: float = f.y
	var a: float = minf(1.0, k * 1.65)
	var n: int = 10
	d.glow_flat(A, x, z, 2.0, r, c("#f3be44"), 0.15 * k)
	d.arc(S, x, z, 3.0, r * 0.94, 0.0, TAU, 0.11 * r, 3.0, c("#1c6559"), a * 0.78, a * 0.78)
	d.arc(A, x, z, 5.0, r, 0.0, TAU, 5.0, 0.0, c("#ffd264"), a, a)
	d.wall(A, x, z, 5.0, r, r * 0.96, 42.0 * k, c("#ffd264"), 0.46 * a, 0.0)
	d.arc(A, x, z, 4.0, r * 0.87, 0.0, TAU, 1.8, 0.0, c("#ffeda3"), a, a)
	for i: int in 8:
		var b: float = float(i) * TAU / 8.0 + 0.73 * u
		for si: int in 2:
			var side: int = si * 2 - 1
			for j: int in n + 1:
				var t: float = float(j) / float(n)
				var lobe: float = sin(t * PI)
				var dd: float = r * (0.17 + 0.72 * t)
				var angle: float = b + float(side) * lobe * (0.53 - 0.26 * t)
				_pt(j, x + dd * cos(angle), 5.0 + lobe * 27.0 * k + 13.0 * t, z + dd * sin(angle))
			d.strip(S, n + 1, r * 0.12, 4, true, c("#0a6753"), 0.62 * a, 0.5 * a)
			d.strip(A, n + 1, r * 0.09, 4, true, c("#19bb92"), 0.10 * a, 0.56 * a, false)
			d.strip(A, n + 1, 2.3, 1, true, c("#aaffd5"), 0.27 * a, a)
		var dd2: float = r * 0.89 * (1.0 - maxf(0.0, (u - 0.42) / 0.58))
		var px: float = x + dd2 * cos(b)
		var pz: float = z + dd2 * sin(b)
		d.spark(px, 18.0, pz, 15.0, c("#fff2a7"), a)
		d.glow_bill(A, px, 18.0, pz, 19.0, c("#fff2a7"), a * 0.55)
		var q: float = b + PI / 8.0
		var cq: float = cos(q)
		var sq: float = sin(q)
		d.quad(A, x + cq * r * 0.83, 12.0, z + sq * r * 0.83, 0.0,
				x + (cq * 0.94 - sq * 0.04) * r, 11.0, z + (sq * 0.94 + cq * 0.04) * r, a,
				x + (cq * 0.94 + sq * 0.04) * r, 11.0, z + (sq * 0.94 - cq * 0.04) * r, a,
				x + cq * r * 1.08, 18.0, z + sq * r * 1.08, a * 0.55, c("#ffb74c"))


func _azure(f: Fx, k: float, u: float) -> void:
	var reach: float = f.r * minf(1.0, u * 3.0 + 0.25)
	var ca: float = cos(f.a)
	var sa: float = sin(f.a)
	var a: float = minf(1.0, 1.6 * k)
	var n: int = 26
	_spear(f, k, u, c("#085af6"), 28.0)
	for si: int in 2:
		var side: int = si * 2 - 1
		for i: int in n + 1:
			var t: float = float(i) / float(n)
			var b: float = 13.0 * t - 10.0 * u
			var w: float = float(side) * sin(t * PI) * 25.0
			var off: float = w * sin(b)
			_pt(i, f.x + ca * reach * t - sa * off, 24.0 + w * 0.76 * cos(b), f.y + sa * reach * t + ca * off)
			if i % 3 == 1:
				var px: float = d.px[i]
				var py: float = d.py[i]
				var pz: float = d.pz[i]
				d.tri(A, px, py, pz, a, px - ca * 12.0, py, pz - sa * 12.0, a * 0.63, px - ca * 25.0 - sa * w * 0.55,
						py + 7.0, pz - sa * 25.0 + ca * w * 0.55, 0.0, c("#54d9ff"))
		d.strip(S, n + 1, 14.0, 4, false, c("#1242ad"), a, a)
		d.strip(A, n + 1, 10.0, 4, false, c("#18c6ff"), 0.18 * a, a, false)
		d.strip(A, n + 1, 3.0, 1, false, c("#cdfafa"), 0.54 * a, a, false)
		for i: int in 10:
			var t: float = float(i) / 9.0
			var w: float = float(side) * (4.0 + 19.0 * sin(t * 4.0) + 19.0 * t)
			var dd: float = reach * (1.0 - 0.43 * t)
			_pt(i, f.x + ca * dd - sa * w, 24.0 + 9.0 * sin(5.0 * t + 6.0 * u), f.y + sa * dd + ca * w)
		d.strip(A, 10, 4.0, 2, true, c("#ffcc5a"), a, 0.0)
	d.spark(f.x + ca * reach, 24.0, f.y + sa * reach, 22.0, c("#fff6d2"), a)


func _heavens(f: Fx, k: float, u: float) -> void:
	var x: float = f.x
	var z: float = f.y
	var r: float = 48.0 * (1.2 - k * 0.4)
	var a: float = minf(1.0, k * 1.7)
	var sd: float = f.roll
	d.glow_flat(S, x, z, 3.0, r * 1.45, c("#290867"), 0.98 * a)
	_bolt_fx(f, k, f.tint if f.tinted else c("#a283ff"), Color.WHITE, 4.2, 8, true)
	for si: int in 2:
		var side: int = si * 2 - 1
		for i: int in 19:
			var t: float = float(i) / 18.0
			var b: float = t * 14.0 + sd - u * 9.0
			var w: float = float(side) * sin(t * PI) * (19.0 + 12.0 * k)
			_pt(i, x + t * 24.0 + w * cos(b), 2.0 + t * 386.0, z + w * sin(b))
		d.strip(S, 19, 13.0, 4, false, c("#250c63"), a, 0.66 * a)
		d.strip(A, 19, 9.0, 4, false, c("#b84fff") if side > 0 else c("#5681ff"), a, 0.39 * a, false)
		d.strip(A, 19, 2.0, 1, false, c("#fff4ff"), a, 0.33 * a, false)
	for i: int in 9:
		var b: float = float(i) * TAU / 9.0 + sd
		var cb: float = cos(b)
		var sb: float = sin(b)
		var dd: float = r * (0.98 + ArtDraw.hash01(i, sd) * 0.63)
		var h: float = 12.0 + sin(u * 3.0) * ArtDraw.hash01(i, 42.0) * 51.0
		d.tri(A, x + (cb * 0.61 - sb * 0.11) * r, 4.0, z + (sb * 0.61 + cb * 0.11) * r, a,
				x + (cb * 0.61 + sb * 0.11) * r, 4.0, z + (sb * 0.61 - cb * 0.11) * r, a, x + cb * dd, h, z + sb * dd, 0.15 * a,
				c("#866aff"))
		d.line(A, x + cb * r * 0.7, 4.0, z + sb * r * 0.7, x + cb * dd, h, z + sb * dd, 2.7, 2, false, c("#ffec99"), a,
				0.32 * a)
		if i % 3 == 1:
			d.spark(x + cb * dd, h, z + sb * dd, 8.0, c("#ffec99"), a)


func _shale(f: Fx, u: float, pal: Array) -> void:
	for i: int in 8:
		var t: float = u * (1.1 + 0.37 * ArtDraw.hash01(i, 6.0))
		if t >= 1.0:
			continue
		var b: float = float(i) * TAU / 8.0 + f.x
		var dd: float = f.r * (0.23 + 0.82 * t)
		var h: float = 4.0 * t * (1.0 - t) * f.r * (0.57 + 0.65 * ArtDraw.hash01(i, 8.0))
		var size: float = 2.0 + 4.0 * ArtDraw.hash01(i, 0.0)
		var x: float = f.x + cos(b) * dd
		var z: float = f.y + sin(b) * dd
		d.spike_at(x, z, h, size, size * 1.5, c(str(pal[1])), 1.0 - t * t, b + u * 5.0)
		d.spike_at(x, z, h, size, -size * 0.8, c("#ffba45"), 1.0 - t * t, b + u * 5.0)


func _peak(f: Fx, k: float, u: float) -> void:
	var pal: Array = STONE[f.stage] if f.stage >= 0 and f.stage < STONE.size() else STONE[0]
	var a: float = minf(1.0, k * 4.0)
	var lift: float = sin(PI * minf(1.0, u * 1.31))
	var r: float = f.r
	var x: float = f.x
	var z: float = f.y
	var h: float = r * 1.74 * lift
	_shale(f, u, pal)
	d.wall(A, x, z, 2.0, r * 0.69, r * 0.35, h, c("#ff6919"), 0.96 * k, 0.0)
	d.arc(A, x, z, 3.0, r * 0.63, 0.0, TAU, 4.0, 0.0, c("#ffe581"), a * k, a * k)
	d.arc(D, x, z, 1.5, r * 0.50, 0.0, TAU, r * 0.34, 0.0, c(str(pal[0])), 0.39 * a, 0.39 * a)
	for ii: int in 3:
		var i: int = ii - 1
		var fi: float = float(i)
		var px: float = x + fi * 0.34 * r
		var pz: float = z + absf(fi) * r * 0.12
		var size: float = r * (0.40 if i == 0 else 0.28)
		var height: float = h * (1.0 - fi * fi * 0.33 + fi * 0.09)
		var tilt: float = 0.57 + fi * 0.29
		d.spike_at(px, pz, 0.0, size, height, c(str(pal[2] if i == 0 else pal[1])), a, tilt)
		if height < 5.0:
			continue
		d.spike_at(px, pz, height * 0.68, size * 0.32, height * 0.32, c(str(pal[3])), a, tilt)
		var split: float = size * (0.55 + 0.16 * cos(fi * 2.7))
		_pt(0, px + size * 0.25, 1.0, pz + size * 0.9)
		_pt(1, px - split * 0.3, height * 0.35, pz + size * 0.62)
		_pt(2, px + split * 0.21, height * 0.57, pz + size * 0.4)
		_pt(3, px, height, pz)
		d.strip(D, 4, 5.0, 2, false, c("#e85717"), a, 0.44 * a)
		d.strip(D, 4, 2.4, 2, false, c("#fff998"), a, 0.86 * a)
	d.glow_flat(A, x, z, 2.0, r, c("#ff9338"), 0.38 * a)


func _split(f: Fx, k: float) -> void:
	var ca: float = cos(f.a)
	var sa: float = sin(f.a)
	var x1: float = f.x + ca * f.r
	var z1: float = f.y + sa * f.r
	var gold: Color = c("#ffd36b")
	d.line(A, f.x, 3.0, f.y, x1, 3.0, z1, 40.0 * k, 1, true, gold, 0.3 * k, 0.3 * k)
	d.quad(A, f.x, 0.0, f.y, 0.4 * k, x1, 0.0, z1, 0.4 * k, f.x, 70.0 * k, f.y, 0.0, x1, 70.0 * k, z1, 0.0, gold)
	d.line(A, f.x, 26.0, f.y, x1, 26.0, z1, 5.0 * k + 1.5, 1, true, c("#fffbe0"), k, k)


func _chain(f: Fx, k: float) -> void:
	var sd: float = f.x + floorf(f.time * 28.0) * 0.41
	var dl: float = sqrt((f.x2 - f.x) * (f.x2 - f.x) + (f.y2 - f.y) * (f.y2 - f.y))
	var jt: float = maxf(5.0, minf(16.0, dl * 0.1))
	var col: Color = f.tint if f.tinted else c("#9fd0ff")
	d.bolt(A, f.x, 28.0, f.y, f.x2, 28.0, f.y2, 7 if dl > 140.0 else 5, jt, sd, 3.4, k, 1 if dl > 90.0 else 0,
			Color.WHITE, col)
	d.glow_bill(A, f.x2, 28.0, f.y2, 28.0, col, 0.55 * k)
	d.glow_bill(A, f.x, 28.0, f.y, 18.0, col, 0.4 * k)
	d.glow_bill(A, f.x2, 28.0, f.y2, 10.0, Color.WHITE, 0.8 * k)


func _leap(f: Fx, k: float) -> void:
	var n: int = 14
	for i: int in n:
		var t: float = float(i) / float(n - 1)
		_pt(i, f.x + (f.x2 - f.x) * t, 14.0 + 4.0 * t * (1.0 - t) * 70.0, f.y + (f.y2 - f.y) * t)
	d.strip(A, n, 9.0, 1, false, c("#7fe3ff"), 0.25 * k, k)
	d.strip(A, n, 3.0, 1, false, c("#e8fbff"), 0.4 * k, k)
	d.glow_bill(A, f.x2, 14.0, f.y2, 30.0, c("#e8fbff"), 0.5 * k)


func _bloom(f: Fx, k: float, u: float) -> void:
	var r: float = f.r
	var open: float = 1.0 - k * k
	var rot: float = f.x * 0.1 + open * 0.94
	var a: float = minf(1.0, 1.6 * k)
	var col: Color = f.tint if f.tinted else c("#ff692e")
	var n: int = 8
	d.glow_flat(A, f.x, f.y, 2.0, r, col, 0.4 * k)
	d.arc(A, f.x, f.y, 3.0, r * (0.26 + 0.74 * open), 0.0, TAU, 3.0, 0.0, c("#ffb339"), 0.67 * k, 0.67 * k)
	for i: int in 5:
		var b: float = rot + float(i) * TAU / 5.0
		for j: int in n + 1:
			var t: float = float(j) / float(n)
			var dd: float = r * (0.07 + t * (0.21 + 0.61 * open))
			var q: float = b + 0.55 * t * t
			_pt(j, f.x + cos(q) * dd, 4.0 + r * (0.21 * sin(PI * t) * k + 0.42 * t * t * open), f.y + sin(q) * dd)
		d.strip(S, n + 1, r * 0.32, 4, true, c("#c21845"), 0.92 * a, 0.73 * a)
		d.strip(A, n + 1, r * 0.285, 4, true, col, 0.97 * a, 0.82 * a, false)
		d.strip(A, n + 1, r * 0.068, 4, true, c("#fff39a"), 0.95 * a, 0.48 * a, false)
		var dd2: float = r * (0.28 + 0.76 * u)
		d.spark(f.x + cos(b + 0.55) * dd2, 7.0 + 42.0 * u, f.y + sin(b + 0.55) * dd2, 11.0, c("#fff39a"), a)
	d.glow_bill(A, f.x, 13.0, f.y, r * 0.34, c("#fff5c6"), k)


func _meteor(f: Fx, k: float) -> void:
	var r: float = f.r * (1.1 - k * 0.5)
	var fire: Color = c("#ff7a2a")
	d.glow_flat(A, f.x, f.y, 2.0, r, fire, 0.65 * k)
	d.ring(A, f.x, f.y, 3.0, r, 7.0, c("#ffd36b"), k)
	d.dome(A, f.x, f.y, r * 0.85, r * 0.6, fire, 0.55 * k, 0.05 * k, 5)
	d.glow_bill(A, f.x, r * 0.3, f.y, r * 0.9, c("#ffb040"), 0.8 * k)
	d.glow_bill(A, f.x, r * 0.3, f.y, r * 0.35, c("#ffe9a0"), 0.9 * k)
	for i: int in 6:
		var b: float = float(i) * TAU / 6.0 + f.y
		var ca: float = cos(b)
		var sa: float = sin(b)
		_pt(0, f.x + ca * r * 0.3, 2.2, f.y + sa * r * 0.3)
		_pt(1, f.x + ca * r * 0.55 + sa * 5.0, 2.2, f.y + sa * r * 0.55 - ca * 5.0)
		_pt(2, f.x + ca * r * 0.85, 2.2, f.y + sa * r * 0.85)
		d.strip(D, 3, 6.0, 1, true, c("#3a2316"), k * 0.9, k * 0.9)
		d.strip(A, 3, 2.2, 1, true, c("#ff8a3a"), k * 0.8, k * 0.8)


func _pillar(f: Fx, k: float) -> void:
	var w: float = f.r * 0.7 * k
	d.wall(A, f.x, f.y, 0.0, w * 0.4, w * 0.3, 560.0, c("#ffd36b"), 0.5 * k, 0.0)
	d.wall(A, f.x, f.y, 0.0, w * 0.16, w * 0.12, 560.0, c("#fff6d8"), 0.7 * k, 0.0)
	d.glow_flat(A, f.x, f.y, 2.0, f.r * 1.2, c("#ffcf4a"), 0.6 * k)
	d.glow_bill(A, f.x, 18.0, f.y, f.r * 0.9, c("#ffcf4a"), 0.55 * k)
	var rr: float = f.r * (1.2 - k * 0.4)
	d.ring(A, f.x, f.y, 3.0, rr, 5.0, c("#fff1a8"), k)
	d.wall(A, f.x, f.y, 0.0, rr, f.r * 0.7, 60.0 * k, c("#fff1a8"), 0.4 * k, 0.0)


func _eclipse(f: Fx, k: float, u: float) -> void:
	var r: float = f.r
	var hy: float = 64.0
	var violet: Color = c("#9a6bff")
	d.glow_bill(A, f.x, hy, f.y, r * 1.5, violet, 0.55 * k)
	d.glow_bill(D, f.x, hy, f.y, r * 0.55, c("#07040d"), k, k)
	var rx: Vector3 = d.rx
	var ux: Vector3 = d.ux
	for i: int in 24:
		var b: float = float(i) / 23.0 * TAU
		var ca: float = cos(b) * r * 0.6
		var sa: float = sin(b) * r * 0.6
		_pt(i, f.x + rx.x * ca + ux.x * sa, hy + rx.y * ca + ux.y * sa, f.y + rx.z * ca + ux.z * sa)
	d.strip(A, 24, 3.0, 0, false, c("#cbb2ff"), k, k)
	var pale: Color = c("#efe6ff")
	d.arc(A, f.x, f.y, 4.0, r, -0.9 + u * 1.2, 0.9 + u * 1.2, 4.0, 0.0, pale, k, k)
	d.line(A, f.x - r * 0.8, 4.0, f.y - r * 0.8 * u, f.x + r * 0.8, 4.0, f.y + r * 0.8 * u, 4.0, 1, true, pale, k, k)
	d.wall(A, f.x, f.y, 0.0, 5.0, 3.0, hy, violet, 0.0, 0.5 * k)


func _roar(f: Fx, k: float, u: float) -> void:
	var r: float = f.r * (1.05 - k * 0.45)
	d.glow_flat(A, f.x, f.y, 2.0, r, c("#9ec252"), 0.12 * k)
	d.ring(A, f.x, f.y, 3.0, r, 5.5, c("#c4d89a"), k * 0.62)
	d.ring(A, f.x, f.y, 4.0, r * 0.86, 2.2, c("#6f8f2f"), k * 0.58)
	d.wall(A, f.x, f.y, 0.0, r, r, 18.0 * k, c("#6f8f2f"), 0.22 * k, 0.0)
	for i: int in 9:
		var b: float = float(i) * TAU / 9.0 + u * 3.0
		d.ring(A, f.x + cos(b) * r * 0.7, f.y + sin(b) * r * 0.7, 12.0, 5.5, 1.8, c("#d4d0ba"), k * 0.7)
