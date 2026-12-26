class_name ArmsRoad
extends RefCounted
## Yan Zhaoxue's weapons as the browser game draws them (src/view3d/effects/r3artx4.js): the wedge of her charge with
## its bow wave, wind and dust, the guard arc and the Wall of Nine Rings, the bronze shields that circle her, the row
## of lit rings at her feet, and the escort banner after a roar. ArmsDraw calls it once a frame, with ArtDraw's
## colour-under-light off as the browser game has it for most of these; it is turned on where the browser game does.

const A: int = ArtDraw.A
const S: int = ArtDraw.S
const DUST: int = 28

var arms: ArmsDraw
var _t: float = 0.0
## Dust puffs: x, z, speed x, speed z, age, life, size each.
var _dust: PackedFloat32Array = PackedFloat32Array()
var _emit: float = 0.0
var _seen: bool = false
var _lx: float = 0.0
var _ly: float = 0.0
var _seed: int = 0x1F123BB5
## The wedge's outline (x, z).
var _ox: PackedFloat32Array = PackedFloat32Array()
var _oz: PackedFloat32Array = PackedFloat32Array()


func _init(owner: ArmsDraw) -> void:
	arms = owner
	_dust.resize(DUST * 7)
	_ox.resize(20)
	_oz.resize(20)


func reset() -> void:
	_dust.fill(0.0)
	_emit = 0.0
	_seen = false


static func _c(hex: String) -> Color:
	return ArtDraw.col(hex)


# The picture's own small generator (the dust's scatter), never the fight's.
func _rand() -> float:
	_seed = (_seed * 1103515245 + 12345) & 0x7fffffff
	return float(_seed) / 2147483648.0


func draw(f: Fight, h: FightHero, dt: float, t: float) -> void:
	_t = t
	var art: ArtDraw = arms.art
	var ram: WeaponState = ArmsDraw.state(h, "ram")
	var gal: WeaponState = ArmsDraw.state(h, "gallop")
	var mover: WeaponState = gal if gal != null else ram
	if mover != null and _seen and dt > 0.0:
		var dx: float = h.x - _lx
		var dy: float = h.y - _ly
		if sqrt(dx * dx + dy * dy) / dt > 20.0 and mover.mom >= 0.5:
			_emit -= dt
			if _emit <= 0.0:
				_emit = 0.06 / (0.5 + mover.mom)
				_puff(h, mover)
	_seen = true
	_lx = h.x
	_ly = h.y
	art.dual_on = true
	if ram != null:
		var awake: bool = Wielded.awake(h.armory, "ram")
		_wedge(h, ram, ArmsHero4.ram_r(f, h, ram.mom, Wielded.level(h.armory, "ram"), awake), _c("#a8c95a"), _c("#dff0b0"),
				awake and ram.mom >= 0.95, false)
	if gal != null:
		_wedge(h, gal, ArmsHero4.gallop_r(f, h, gal.mom), _c("#d4f07a"), _c("#f4ffd0"), gal.mom >= 0.95, true)
	var par: WeaponState = ArmsDraw.state(h, "parry")
	if par != null and par.up:
		_guard(h, maxi(1, par.left), Wielded.awake(h.armory, "parry"))
	var gate: WeaponState = ArmsDraw.state(h, "gate")
	if gate != null:
		_shields(h, mini(2, gate.g))
		_rings(h, gate.rings, 9)
		if gate.fury > 0.0:
			var k: float = 0.6 * minf(1.0, gate.fury * 2.0)
			art.arc(A, h.x, h.y, 2.0, 36.0, 0.0, TAU, 3.0, 0.0, _c("#e3c58a"), k, k)
	if gal != null:
		_rings(h, gal.rings, 6)
		if gal.mom < 0.5:
			_orbit(h, gal.rings)
	var flag: int = h.armory.passives.get("banner", 0)
	if flag > 0:
		_banner(f, h)
	_draw_dust(dt)
	art.dual_on = false


# ---------- the wedge of a charge ----------

func _curve(at: int, a: Vector2, b: Vector2, e: Vector2) -> void:
	for i: int in range(1, 10):
		var t: float = float(i) / 9.0
		var u: float = 1.0 - t
		var p: Vector2 = a * (u * u) + b * (2.0 * u * t) + e * (t * t)
		_ox[at + i - 1] = p.x
		_oz[at + i - 1] = p.y


# A tinted wedge before her as wide as her trample, its edge, a standing bow wave, and streaks behind (r3x4Wedge).
# full: the awakened (or galloping) charge at its height, with wind; gallop: the union's plainer gusts.
func _wedge(h: FightHero, w: WeaponState, reach: float, body: Color, rim: Color, full: bool, gallop: bool) -> void:
	var m: float = w.mom
	if not (m > 0.05):
		return
	var art: ArtDraw = arms.art
	var hd: Vector2 = Vector2(w.hx, w.hy)
	hd = hd.normalized() if hd.length() > 0.001 else Vector2.RIGHT
	var nx: Vector2 = Vector2(-hd.y, hd.x)
	var at: Vector2 = Vector2(h.x, h.y)
	var r: float = reach * (0.45 + 0.55 * m) + 8.0
	var tip: float = r + 16.0
	var wings: bool = full and not gallop
	var tp: Vector2 = at + hd * tip
	var back_l: Vector2 = at - hd * 6.0 + nx * r * 0.8
	var back_r: Vector2 = at - hd * 6.0 - nx * r * 0.8
	_ox[0] = tp.x
	_oz[0] = tp.y
	_curve(1, tp, at + hd * r * 0.6 + nx * r, back_l)
	_ox[10] = back_r.x
	_oz[10] = back_r.y
	_curve(11, back_r, at + hd * r * 0.6 - nx * r, tp)
	var n: int = 20
	var cx: float = h.x + hd.x * r * 0.25
	var cz: float = h.y + hd.y * r * 0.25
	var y: float = 1.6
	for i: int in n - 1:
		# The awakened wedge's back edge fades to the ground beneath its wings.
		var a: float = maxf(0.0, 1.0 - float(mini(i, n - 1 - i)) / 9.0) if wings else 1.0
		var b: float = maxf(0.0, 1.0 - float(mini(i + 1, n - 2 - i)) / 9.0) if wings else 1.0
		art.tri(S, cx, y, cz, 0.05 + 0.1 * m, _ox[i], y, _oz[i], a * (0.14 + 0.26 * m), _ox[i + 1], y, _oz[i + 1],
				b * (0.14 + 0.26 * m), body)
		art.tri(A, cx, y + 0.1, cz, 0.04 + 0.06 * m, _ox[i], y + 0.1, _oz[i], a * (0.1 + 0.18 * m), _ox[i + 1], y + 0.1,
				_oz[i + 1], b * (0.1 + 0.18 * m), body)
	var edge_n: int = n - 1 if wings else n
	for i: int in edge_n:
		var j: int = (i + 10) % edge_n if wings else i
		art.px[i] = _ox[j]
		art.py[i] = y + 0.3
		art.pz[i] = _oz[j]
	art.strip(A, edge_n, 3.2, 4 if wings else 0, true, rim, 0.4 + 0.55 * m, 0.4 + 0.55 * m)
	if m > 0.25:
		var hi: float = (8.0 + 16.0 * m) * (1.5 if full else 1.0)
		var ab: float = 0.45 * m
		for i: int in 6:
			var fl: float = hi * (0.8 + 0.2 * sin(_t * 17.0 + float(i)))
			for s: int in 2:
				var j0: int = i if s == 0 else n - 1 - i
				var j1: int = i + 1 if s == 0 else n - 2 - i
				art.quad(A, _ox[j0], y, _oz[j0], ab, _ox[j0], fl, _oz[j0], 0.0, _ox[j1], y, _oz[j1], ab, _ox[j1], fl, _oz[j1], 0.0, rim)
		art.glow_bill(A, tp.x, 10.0, tp.y, 18.0 + 12.0 * m, body, 0.35 * m)
	if wings:
		_wind(h, hd, tip, r)
	elif full:
		for s: int in 2:
			var side: float = -1.0 if s == 0 else 1.0
			for i: int in 9:
				var t: float = float(i) / 8.0
				var d: float = tip * (1.0 - t) - 6.0 * t
				var lat: float = side * r * (0.15 + 0.75 * t)
				art.px[i] = h.x + hd.x * d + nx.x * lat
				art.py[i] = 14.0 + 10.0 * sin(t * 3.1 + _t * 9.0)
				art.pz[i] = h.y + hd.y * d + nx.y * lat
			art.strip(A, 9, 5.0, 4, false, _c("#f6fbe8"), 0.7, 0.1)
	if m >= 0.2:
		for i: int in range(-1, 2):
			var ln: float = (16.0 + 38.0 * m * (0.75 if i != 0 else 1.0) + 6.0 * sin(_t * 23.0 + float(i) * 2.0)) * 1.4
			var bx: float = h.x - hd.x * 14.0 + nx.x * float(i) * 10.0
			var bz: float = h.y - hd.y * 14.0 + nx.y * float(i) * 10.0
			var hh: float = 24.0 - 8.0 * float(i * i) + float(i) * 4.0
			if wings:
				var curl: float = 5.0 * sin(_t * 11.0 + float(i) * 3.0)
				for j: int in 7:
					var t: float = float(j) / 6.0
					var bend: float = float(i) * 12.0 * t * t + curl * sin(t * PI)
					art.px[j] = bx - hd.x * ln * t + nx.x * bend
					art.pz[j] = bz - hd.y * ln * t + nx.y * bend
					art.py[j] = hh + t * 6.0
				art.strip(A, 7, 3.7, 4, false, _c("#5ee8b6") if i != 0 else _c("#fff6bc"), 0.8, 0.0)
			else:
				art.line(A, bx, hh, bz, bx - hd.x * ln, hh + 2.0, bz - hd.y * ln, 4.0, 2, false, _c("#eef6dc"), 0.8 * m, 0.0)


# Thousand-Li Road: two painted, swept-back wings over the bow wave, strips of air shearing off behind (r3x4Wind).
func _wind(h: FightHero, hd: Vector2, tip: float, r: float) -> void:
	var art: ArtDraw = arms.art
	art.dual_on = false
	var steps: int = 20
	for s: int in 2:
		var side: float = -1.0 if s == 0 else 1.0
		for j: int in 5:
			var v: float = float(j) / 4.0
			var ln: float = tip * (1.79 - 0.5 * v)
			var ph: float = _t * 10.0 - v * 4.0
			for i: int in steps + 1:
				var t: float = float(i) / float(steps)
				var d: float = tip - t * ln
				var lat: float = side * r * (0.06 + (0.98 - 0.46 * v) * sin(2.12 * t) + 0.11 * t * sin(ph - 9.0 * t))
				art.px[i] = h.x + hd.x * d - hd.y * lat
				art.pz[i] = h.y + hd.y * d + hd.x * lat
				art.py[i] = 7.0 + (1.0 - v) * 30.0 * sin(t * PI * 0.83) + 7.0 * t * cos(ph - t * 5.0)
			art.strip(S, steps + 1, 16.0 - 6.0 * v, 4, false, _c("#064534") if j == 0 else _c("#164840"), 0.88, 0.4)
			art.strip(A, steps + 1, 9.0 - 4.0 * v, 4, false, _c("#ffac26") if j == 0 else _c("#23ebb2"), 0.76, 0.1)
			art.strip(A, steps + 1, 2.4, 4, false, _c("#fffdc5"), 0.95, 0.42)
		for j: int in 7:
			var t: float = fmod(_t * 1.55 + float(j) * 0.273, 1.0)
			var lat: float = side * r * (0.32 + 0.71 * t + 0.15 * cos(float(j) * 4.0))
			var d: float = tip * (0.79 - 1.65 * t)
			var x: float = h.x + hd.x * d - hd.y * lat
			var z: float = h.y + hd.y * d + hd.x * lat
			var y: float = 12.0 + 5.0 * float(j)
			art.line(A, x, y, z, x - hd.x * 23.0, y + 3.0, z - hd.y * 23.0, 3.0, 2, false,
					_c("#9fffe3") if j % 2 == 1 else _c("#ffdb82"), sin(t * PI), 0.0)
	art.dual_on = true


func _puff(h: FightHero, w: WeaponState) -> void:
	for i: int in DUST:
		var o: int = i * 7
		if _dust[o + 4] < _dust[o + 5]:
			continue
		var side: float = (_rand() - 0.5) * 22.0
		_dust[o] = h.x - w.hx * 10.0 - w.hy * side
		_dust[o + 1] = h.y - w.hy * 10.0 + w.hx * side
		_dust[o + 2] = -w.hx * (20.0 + 30.0 * w.mom) + (_rand() - 0.5) * 20.0
		_dust[o + 3] = -w.hy * (20.0 + 30.0 * w.mom) + (_rand() - 0.5) * 20.0
		_dust[o + 4] = 0.0
		_dust[o + 5] = 0.45 + _rand() * 0.35
		_dust[o + 6] = 7.0 + 6.0 * w.mom
		return


func _draw_dust(dt: float) -> void:
	for i: int in DUST:
		var o: int = i * 7
		if _dust[o + 4] >= _dust[o + 5]:
			continue
		_dust[o + 4] += dt
		var u: float = _dust[o + 4] / _dust[o + 5]
		if u >= 1.0:
			continue
		_dust[o] += _dust[o + 2] * dt
		_dust[o + 1] += _dust[o + 3] * dt
		arms.art.glow_bill(S, _dust[o], 5.0 + 12.0 * u, _dust[o + 1], _dust[o + 6] * (1.0 + 1.6 * u), _c("#c9bc96"),
				0.42 * (1.0 - u) * (u / 0.15 if u < 0.15 else 1.0))


# ---------- the guard, the shields, the rings, the banner ----------

# The guard raised before her: a curved sheet of blade light for each block left (r3x4Guard).
func _guard(h: FightHero, n: int, awake: bool) -> void:
	var art: ArtDraw = arms.art
	var a: float = atan2(h.dy, h.dx)
	var pulse: float = 0.75 + 0.25 * sin(_t * 6.0)
	art.glow_bill(A, h.x + cos(a) * 26.0, 26.0, h.y + sin(a) * 26.0, 34.0, _c("#d9e6a8"), 0.3 * pulse)
	var body: Color = _c("#118065") if awake else _c("#d9e6a8")
	for g: int in n:
		var r: float = 38.0 + float(g) * 10.0
		var y1: float = 54.0 + float(g) * 6.0
		# The sheet: 8 wider at its top edge, 0.12 bright at its foot and 0.6 there.
		art.sheet(A, h.x, h.y, a - 0.85, 1.7, 0.0, r + 4.0, 0.0, 4.0, 0.0, 0.0, 8.0, y1 - 4.0, 0.0, body, 0.12 * pulse, 0.12 * pulse, 5.0)
		for i: int in 15:
			var t: float = a - 0.85 + 1.7 * float(i) / 14.0
			art.px[i] = h.x + cos(t) * (r + 8.0)
			art.py[i] = y1 + sin(PI * float(i) / 14.0) * 8.0
			art.pz[i] = h.y + sin(t) * (r + 8.0)
		if awake:
			art.strip(S, 15, 10.0, 1, false, _c("#064a46"), 0.9, 0.9)
			art.strip(A, 15, 6.0, 1, false, _c("#5ff5ba"), 0.9, pulse)
			art.strip(A, 15, 2.0, 1, false, _c("#ffee9d"), pulse, 1.0)
		else:
			art.strip(A, 15, 7.0, 1, false, _c("#fbfff0"), pulse, pulse)
		art.arc(A, h.x, h.y, 1.8, r, a - 0.85, a + 0.85, 3.0 if awake else 7.0, 0.0, _c("#58ecb5") if awake else _c("#d9e6a8"),
				0.7 * pulse, 0.7 * pulse, false)
	if awake:
		_wall(h, n, a)
	if arms.has_hand:
		art.glow_bill(A, arms.hand.x, maxf(8.0, arms.hand.y), arms.hand.z, 9.0 + 2.0 * sin(_t * 8.0), _c("#f4ffd8"), 0.75)


# Wall of Nine Rings: nine bronze medallions with jade hearts along the outermost blade (r3x4Wall).
func _wall(h: FightHero, n: int, a: float) -> void:
	var art: ArtDraw = arms.art
	var r: float = 46.0 + float(n - 1) * 10.0
	var gleam: float = (sin(_t * 2.5) * 0.5 + 0.5) * 8.0
	for i: int in 17:
		var t: float = float(i - 8) * 0.125
		var b: float = a + t * 1.1
		art.px[i] = h.x + cos(b) * r
		art.pz[i] = h.y + sin(b) * r
		art.py[i] = 27.0 + 14.0 * (1.0 - t * t) + 1.2 * sin(_t * 5.0 + 0.5 * float(i))
	art.strip(S, 17, 5.0, 0, false, _c("#71441c"), 0.95, 0.95)
	art.strip(S, 17, 2.0, 0, false, _c("#f3bb69"), 1.0, 1.0)
	for i: int in 9:
		var t: float = float(i - 4) * 0.25
		var b: float = a + t * 1.1
		var ca: float = cos(b)
		var sa: float = sin(b)
		var at: Vector3 = Vector3(h.x + ca * r, 27.0 + 14.0 * (1.0 - t * t) + 1.2 * sin(_t * 5.0 + float(i)), h.y + sa * r)
		var size: float = 8.5 if i == 4 else (4.1 if i % 2 == 1 else 5.6)
		var pulse: float = maxf(0.0, 1.0 - absf(float(i) - gleam))
		arms.put_plate(arms.medal, at, size)
		var near: Vector3 = at + art.cam_basis.z * 2.0
		ArtLooksHero.bill_ring(art, A, near.x, near.y, near.z, size, 1.3, _c("#ffe9aa"), 0.49 + 0.51 * pulse, 16)
		art.glow_bill(A, near.x, near.y, near.z, size * 0.65, _c("#89ffca"), 0.43 + 0.57 * pulse)
		if i % 2 == 0:
			var base: float = at.y - size
			var tip: float = base - (26.0 if i == 4 else 18.0)
			var dx: float = 3.0 * sin(_t * 6.0 + float(i))
			art.line(S, at.x, base, at.z, at.x + dx, tip, at.z, 7.0, 2, false, _c("#084034"), 1.0, 0.4)
			art.line(A, at.x, base, at.z, at.x + dx, tip, at.z, 2.2, 2, false, _c("#97fac8"), 0.93, 0.17)
			var peak: float = (85.0 if i == 4 else 68.0) - t * t * 9.0
			art.line(S, at.x, at.y + size, at.z, at.x + ca * 5.0, peak, at.z + sa * 5.0, 7.0, 2, false, _c("#00634b"), 1.0, 0.9)
			art.line(A, at.x, at.y + size, at.z, at.x + ca * 5.0, peak, at.z + sa * 5.0, 2.5, 2, false, _c("#ffdd82"), 0.4, 1.0)
			art.glow_bill(A, at.x + ca * 5.0, peak, at.z + sa * 5.0, 6.0, _c("#ffdd82"), 0.66)


# One Blade Holds the Pass: the bronze ring-shields that circle her (r3x4Shields).
func _shields(h: FightHero, n: int) -> void:
	var art: ArtDraw = arms.art
	for i: int in n:
		var b: float = _t * 2.4 + float(i) * PI
		var at: Vector3 = Vector3(h.x + cos(b) * 46.0, 32.0 + 4.0 * sin(_t * 3.0 + float(i) * 2.0), h.y + sin(b) * 46.0)
		art.glow_bill(A, at.x, at.y, at.z, 22.0, _c("#e3c58a"), 0.45)
		arms.put_plate(arms.shield, at, 1.0)
		art.glow_flat(A, at.x, at.z, 1.6, 16.0, _c("#e3c58a"), 0.3)


# The row of rings at her feet: lit ones bright, the rest dark (r3x4Rings).
func _rings(h: FightHero, lit: int, total: int) -> void:
	var art: ArtDraw = arms.art
	var z: float = h.y + 34.0
	var x0: float = h.x - float(total - 1) * 6.5
	for i: int in total:
		var x: float = x0 + float(i) * 13.0
		if i < lit:
			art.arc(A, x, z, 2.1, 5.5, 0.0, TAU, 2.8, 0.0, _c("#f4ffc8"), 1.0, 1.0, false)
			art.glow_flat(A, x, z, 2.0, 11.0, _c("#d4f07a"), 0.45)
		else:
			art.arc(S, x, z, 2.1, 5.5, 0.0, TAU, 2.6, 0.0, _c("#4a5638"), 0.95, 0.95)


# Nine Rings Open the Road at rest: the nine rings circle her at her waist (r3x4Orbit).
func _orbit(h: FightHero, lit: int) -> void:
	var art: ArtDraw = arms.art
	art.arc(A, h.x, h.y, 3.0, 44.0, 0.0, TAU, 1.6, 0.0, _c("#d4f07a"), 0.35, 0.35)
	for i: int in 9:
		var a: float = _t * 1.6 + float(i) * TAU / 9.0
		var k: float = 1.0 if i < lit else 0.6
		art.arc(A, h.x + cos(a) * 44.0, h.y + sin(a) * 44.0, 26.0 + 4.0 * sin(_t * 3.2 + float(i)), 5.5, 0.0, TAU, 2.6, 0.0,
				_c("#f4ffc8") if i < lit else _c("#b8c98a"), k, k)


# The Escort Banner: a pennant on its pole behind her for four seconds after a roar (r3x4Banner).
func _banner(f: Fight, h: FightHero) -> void:
	var left: float = 4.0 - (f.time() - h.roared)
	if not (left > 0.0) or left > 4.0:
		return
	var art: ArtDraw = arms.art
	var k: float = minf(1.0, left * 2.0)
	var bx: float = h.x - h.dx * 14.0
	var bz: float = h.y - h.dy * 14.0
	var top: float = 84.0
	art.line(S, bx, 4.0, bz, bx, top, bz, 3.6, 0, false, _c("#5b4a2f"), k, k)
	art.glow_bill(S, bx, top + 1.0, bz, 2.6, _c("#d9c28a"), k, k)
	var sx: float = -signf(h.dx) if absf(h.dx) > 0.35 else -0.85
	var sz: float = -h.dy * 0.45
	var sl: float = sqrt(sx * sx + sz * sz)
	for i: int in 8:
		var t: float = float(i) / 7.0
		var d: float = t * 40.0 / sl
		art.px[i] = bx + sx * d
		art.py[i] = top - 7.0 + sin(_t * 11.0 - t * 4.0) * 3.0 * t - 3.0 * t
		art.pz[i] = bz + sz * d
	art.strip(S, 8, 20.0, 2, false, _c("#8fbf4a"), k, k)
	art.strip(A, 8, 4.0, 2, false, _c("#e4f5c0"), 0.6 * k, 0.25 * k, false)
	art.dual_on = false
	art.line(A, h.x - h.dx * 10.0, top - 14.0, h.y - h.dy * 10.0, h.x - h.dx * 44.0, top - 10.0 + sin(_t * 9.0) * 3.0,
			h.y - h.dy * 44.0, 5.0, 2, false, _c("#8fbf4a"), 0.45 * k, 0.0)
	art.dual_on = true
	art.arc(A, h.x, h.y, 1.5, 24.0, 0.0, TAU, 2.0, 0.0, _c("#8fbf4a"), 0.3 * k, 0.3 * k, false)
