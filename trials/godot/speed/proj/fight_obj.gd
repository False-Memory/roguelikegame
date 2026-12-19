# Mistbound speed trial, variant (a): one object per foe with typed fields. Line for line the twin of FightObj in
# ../js/twin.js (same order of operations, same seeded generator), so both can reach the same state.
extends RefCounted

const DT: float = 1.0 / 60.0
const NF: int = 220
const SHOTS_PER_HERO: int = 64
const DROP_CAP: int = 600
const DROP_FILL: int = 380
const NFX: int = 400
const CELL: float = 48.0
const MARGIN: float = 12.0

class Hero:
	var x: float = 0.0
	var y: float = 0.0
	var tx: float = 0.0
	var ty: float = 0.0
	var hp: float = 100.0
	var grace: float = 0.0
	var cd: float = 0.0
	var aura_t: float = 0.0
	var xp: float = 0.0
	var level: int = 1
	var goal: float = 5.0
	var pickup: float = 120.0

class Foe:
	var x: float = 0.0
	var y: float = 0.0
	var r: float = 0.0
	var hp: float = 0.0
	var speed: float = 0.0
	var dmg: float = 0.0
	var dead: int = 1
	var sep_k: int = 0
	var sep_n: int = 0

class Shot:
	var x: float = 0.0
	var y: float = 0.0
	var vx: float = 0.0
	var vy: float = 0.0
	var life: float = 0.0
	var r: float = 0.0
	var dmg: float = 0.0
	var pierce: int = 0
	var last: int = -1
	var owner: int = 0

class Drop:
	var x: float = 0.0
	var y: float = 0.0
	var value: float = 0.0

class Fx:
	var x: float = 0.0
	var y: float = 0.0
	var vx: float = 0.0
	var vy: float = 0.0
	var life: float = 0.0

var nh: int = 1
var seed: int = 0
var kills: int = 0
var downs: int = 0
var ticks: int = 0
var heroes: Array[Hero] = []
var foes: Array[Foe] = []
var shots: Array[Shot] = []
var drops: Array[Drop] = []
var fx: Array[Fx] = []
var fx_next: int = 0
var head: PackedInt32Array = PackedInt32Array()
var next: PackedInt32Array = PackedInt32Array()
var items: PackedInt32Array = PackedInt32Array()
var near: PackedInt32Array = PackedInt32Array()
var sep_base: int = 0
var sep_n: int = 0
var sep_count: int = 0
var sep_max_r: float = 0.0


func _init(p_nh: int, p_seed: int) -> void:
	nh = p_nh
	seed = p_seed & 0xFFFFFFFF
	for i: int in nh:
		var h: Hero = Hero.new()
		h.x = i * 40.0
		h.tx = i * 40.0
		heroes.append(h)
	for i: int in NF:
		foes.append(Foe.new())
	for i: int in NFX:
		var f: Fx = Fx.new()
		f.life = rnd() * 6.0
		fx.append(f)
	head.resize(4096)
	next.resize(256)
	items.resize(256)
	near.resize(256)
	respawn()
	refill()


func rnd() -> float:
	seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
	return float(seed) / 4294967296.0


func tick() -> void:
	ticks += 1
	move_heroes()
	move_foes()
	weapons()
	step_shots()
	collect()
	age_fx()
	levels()
	respawn()
	refill()


func move_heroes() -> void:
	for i: int in nh:
		var h: Hero = heroes[i]
		var dx: float = h.tx - h.x
		var dy: float = h.ty - h.y
		var d: float = sqrt(dx * dx + dy * dy)
		if d < 5.0:
			h.tx = h.x + (rnd() * 2.0 - 1.0) * 600.0
			h.ty = h.y + (rnd() * 2.0 - 1.0) * 600.0
		else:
			var s: float = minf(d, 220.0 * DT)
			h.x += dx / d * s
			h.y += dy / d * s
		h.grace -= DT
		h.cd -= DT
		h.aura_t -= DT


func key(x: float, y: float) -> int:
	return (floori(x / CELL) & 63) * 64 + (floori(y / CELL) & 63)


func put(slot: int, k: int) -> void:
	next[slot] = head[k]
	head[k] = slot
	foes[items[slot]].sep_k = k


func move(oi: int, k: int) -> void:
	var o: Foe = foes[oi]
	var slot: int = o.sep_n - sep_base
	var j: int = head[o.sep_k]
	if j == slot:
		head[o.sep_k] = next[slot]
	else:
		while j >= 0 and next[j] != slot:
			j = next[j]
		if j >= 0:
			next[j] = next[slot]
	put(slot, k)


func pair(ei: int, oi: int) -> void:
	var e: Foe = foes[ei]
	var o: Foe = foes[oi]
	var gap: float = e.r + o.r
	var ax: float = e.x - o.x
	var ay: float = e.y - o.y
	if absf(ax) >= gap or absf(ay) >= gap:
		return
	var len: float = sqrt(ax * ax + ay * ay)
	if len == 0.0:
		len = 1.0
	if len < gap:
		var force: float = (gap - len) * 0.3 / len
		e.x += ax * force
		e.y += ay * force
		o.x -= ax * force
		o.y -= ay * force
		var k: int = key(o.x, o.y)
		if k != o.sep_k:
			move(oi, k)


func separate(ei: int) -> void:
	var e: Foe = foes[ei]
	var R: float = e.r + sep_max_r + MARGIN
	var x0: float = e.x
	var y0: float = e.y
	var cx0: int = floori((x0 - R) / CELL)
	var cx1: int = floori((x0 + R) / CELL)
	var cy0: int = floori((y0 - R) / CELL)
	var cy1: int = floori((y0 + R) / CELL)
	var reach: float = e.r + MARGIN + 1.0
	var nn: int = 0
	for cx: int in range(cx0, cx1 + 1):
		for cy: int in range(cy0, cy1 + 1):
			var i: int = head[(cx & 63) * 64 + (cy & 63)]
			while i >= 0:
				var o: Foe = foes[items[i]]
				if not (absf(o.x - x0) >= reach + o.r or absf(o.y - y0) >= reach + o.r):
					var j: int = nn
					nn += 1
					while j > 0 and near[j - 1] > i:
						near[j] = near[j - 1]
						j -= 1
					near[j] = i
				i = next[i]
	for k: int in nn:
		pair(ei, items[near[k]])
		if absf(e.x - x0) > MARGIN or absf(e.y - y0) > MARGIN:
			break
	if e.r > sep_max_r:
		sep_max_r = e.r
	sep_n += 1
	e.sep_n = sep_n
	var slot: int = sep_count
	sep_count += 1
	items[slot] = ei
	put(slot, key(e.x, e.y))


func move_foes() -> void:
	head.fill(-1)
	sep_base = sep_n + 1
	sep_count = 0
	sep_max_r = 0.0
	for i: int in NF:
		var e: Foe = foes[i]
		if e.dead == 1:
			continue
		var best: int = 0
		var bd: float = 1e18
		for k: int in nh:
			var hh: Hero = heroes[k]
			var dx: float = hh.x - e.x
			var dy: float = hh.y - e.y
			var dd: float = dx * dx + dy * dy
			if dd < bd:
				bd = dd
				best = k
		var h: Hero = heroes[best]
		var d: float = sqrt(bd)
		if d > 1600.0 and i != 0:
			e.dead = 1
			continue
		if d >= 0.001:
			var s: float = minf(d, e.speed * DT)
			e.x += (h.x - e.x) / d * s
			e.y += (h.y - e.y) / d * s
		separate(i)
		var tx: float = h.x - e.x
		var ty: float = h.y - e.y
		var touch: float = e.r + 14.0
		if tx * tx + ty * ty < touch * touch and h.grace <= 0.0:
			h.hp -= e.dmg
			h.grace = 0.4
			if h.hp <= 0.0:
				h.hp = 100.0
				downs += 1


func damage(i: int, n: float, hi: int) -> void:
	var e: Foe = foes[i]
	var crit: bool = rnd() < 0.2
	e.hp -= n * 2.0 if crit else n
	var f: Fx = fx[fx_next]
	f.x = e.x
	f.y = e.y
	f.vx = (rnd() - 0.5) * 40.0
	f.vy = -30.0
	f.life = 6.0
	fx_next += 1
	if fx_next == NFX:
		fx_next = 0
	if e.hp <= 0.0:
		e.dead = 1
		kills += 1
		if drops.size() < DROP_CAP:
			var o: Drop = Drop.new()
			o.x = e.x
			o.y = e.y
			o.value = 50.0 if i == 0 else 1.0
			drops.append(o)


func weapons() -> void:
	for hi: int in nh:
		var h: Hero = heroes[hi]
		if h.cd <= 0.0:
			h.cd += 0.1
			var best: int = -1
			var bd: float = 600.0 * 600.0
			for i: int in NF:
				var e: Foe = foes[i]
				if e.dead == 1:
					continue
				var dx: float = e.x - h.x
				var dy: float = e.y - h.y
				var dd: float = dx * dx + dy * dy
				if dd < bd:
					bd = dd
					best = i
			if best >= 0:
				var e: Foe = foes[best]
				var dx: float = e.x - h.x
				var dy: float = e.y - h.y
				var d: float = sqrt(dx * dx + dy * dy)
				if d == 0.0:
					d = 1.0
				for v: int in 8:
					if shots.size() >= SHOTS_PER_HERO * nh:
						break
					var vx: float = dx / d * 500.0 + (rnd() - 0.5) * 120.0
					var vy: float = dy / d * 500.0 + (rnd() - 0.5) * 120.0
					var s: Shot = Shot.new()
					s.x = h.x
					s.y = h.y
					s.vx = vx
					s.vy = vy
					s.life = 0.75
					s.r = 10.0
					s.dmg = 12.0
					s.pierce = 1
					s.last = -1
					s.owner = hi
					shots.append(s)
		if h.aura_t <= 0.0:
			h.aura_t += 0.5
			for i: int in NF:
				var e: Foe = foes[i]
				if e.dead == 1:
					continue
				var dx: float = e.x - h.x
				var dy: float = e.y - h.y
				var reach: float = 90.0 + e.r
				if dx * dx + dy * dy < reach * reach:
					damage(i, 8.0, hi)


func step_shots() -> void:
	for si: int in shots.size():
		var s: Shot = shots[si]
		s.life -= DT
		if s.life <= 0.0:
			continue
		s.x += s.vx * DT
		s.y += s.vy * DT
		for i: int in NF:
			var e: Foe = foes[i]
			if e.dead == 1:
				continue
			var dx: float = e.x - s.x
			var dy: float = e.y - s.y
			var reach: float = e.r + s.r
			if dx * dx + dy * dy >= reach * reach or s.last == i:
				continue
			s.last = i
			damage(i, s.dmg, s.owner)
			s.pierce -= 1
			if s.pierce < 0:
				s.life = 0.0
				break
	var n: int = 0
	for si: int in shots.size():
		var s: Shot = shots[si]
		if s.life > 0.0:
			shots[n] = s
			n += 1
	shots.resize(n)


func collect() -> void:
	var n: int = 0
	for i: int in drops.size():
		var o: Drop = drops[i]
		var best: int = 0
		var bd: float = 1e18
		for k: int in nh:
			var hh: Hero = heroes[k]
			var dx: float = hh.x - o.x
			var dy: float = hh.y - o.y
			var dd: float = dx * dx + dy * dy
			if dd < bd:
				bd = dd
				best = k
		var h: Hero = heroes[best]
		var d: float = sqrt(bd)
		if d < 24.0:
			h.xp += o.value
			continue
		if d < h.pickup:
			var s: float = minf(d, 460.0 * DT)
			o.x += (h.x - o.x) / d * s
			o.y += (h.y - o.y) / d * s
		if d < 2100.0:
			drops[n] = o
			n += 1
	drops.resize(n)


func age_fx() -> void:
	for i: int in NFX:
		var f: Fx = fx[i]
		if f.life > 0.0:
			f.life -= DT
			f.x += f.vx * DT
			f.y += f.vy * DT


func levels() -> void:
	for k: int in nh:
		var h: Hero = heroes[k]
		while h.xp >= h.goal:
			h.xp -= h.goal
			h.level += 1
			h.goal += 5.0


func respawn() -> void:
	for i: int in NF:
		var e: Foe = foes[i]
		if e.dead == 0:
			continue
		var h: Hero = heroes[floori(rnd() * nh)]
		var ax: float = rnd() * 2.0 - 1.0
		var ay: float = rnd() * 2.0 - 1.0
		var d: float = sqrt(ax * ax + ay * ay)
		if d < 0.000001:
			d = 1.0
		e.x = h.x + ax / d * 700.0
		e.y = h.y + ay / d * 700.0
		if i == 0:
			e.r = 40.0
			e.hp = 4000.0
			e.speed = 70.0
			e.dmg = 20.0
		else:
			e.r = 12.0 + rnd() * 8.0
			e.hp = 30.0 + heroes[0].level * 2.0
			e.speed = 60.0 + rnd() * 50.0
			e.dmg = 6.0
		e.dead = 0


func refill() -> void:
	while drops.size() < DROP_FILL:
		var h: Hero = heroes[floori(rnd() * nh)]
		var o: Drop = Drop.new()
		o.x = h.x + (rnd() * 2.0 - 1.0) * 900.0
		o.y = h.y + (rnd() * 2.0 - 1.0) * 900.0
		o.value = 1.0
		drops.append(o)


func state() -> PackedFloat64Array:
	var a: PackedFloat64Array = PackedFloat64Array()
	for h: Hero in heroes:
		a.append(h.x)
		a.append(h.y)
		a.append(h.hp)
		a.append(h.xp)
		a.append(float(h.level))
	for e: Foe in foes:
		a.append(e.x)
		a.append(e.y)
		a.append(e.hp)
	a.append(float(shots.size()))
	for s: Shot in shots:
		a.append(s.x)
		a.append(s.y)
	a.append(float(drops.size()))
	for o: Drop in drops:
		a.append(o.x)
		a.append(o.y)
	for f: Fx in fx:
		a.append(f.x)
		a.append(f.y)
		a.append(f.life)
	a.append(float(kills))
	a.append(float(downs))
	a.append(float(seed))
	return a


func counts() -> PackedInt32Array:
	var alive: int = 0
	for f: Fx in fx:
		if f.life > 0.0:
			alive += 1
	return PackedInt32Array([shots.size(), drops.size(), alive])


func hero_level() -> int:
	return heroes[0].level
