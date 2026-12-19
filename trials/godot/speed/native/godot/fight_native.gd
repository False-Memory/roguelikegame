# Mistbound speed trial, way B: the packed-array twin with move_foes and step_shots in C (TwinNative GDExtension).
# Copied from fight_soa.gd, variant (b): structure of arrays in PackedFloat64Array / PackedInt32Array, typed.
# Line for line the twin of FightSoa in ../js/twin.js. Packed arrays are copy-on-write values in GDScript, so the
# member arrays are written directly (a local alias would be a copy once written).
extends RefCounted

const DT: float = 1.0 / 60.0
const NF: int = 220
const SHOTS_PER_HERO: int = 64
const DROP_CAP: int = 600
const DROP_FILL: int = 380
const NFX: int = 400
const CELL: float = 48.0
const MARGIN: float = 12.0

var nh: int = 1
var seed: int = 0
var kills: int = 0
var downs: int = 0
var ticks: int = 0
var hx: PackedFloat64Array = PackedFloat64Array()
var hy: PackedFloat64Array = PackedFloat64Array()
var htx: PackedFloat64Array = PackedFloat64Array()
var hty: PackedFloat64Array = PackedFloat64Array()
var hhp: PackedFloat64Array = PackedFloat64Array()
var hgrace: PackedFloat64Array = PackedFloat64Array()
var hcd: PackedFloat64Array = PackedFloat64Array()
var haura: PackedFloat64Array = PackedFloat64Array()
var hxp: PackedFloat64Array = PackedFloat64Array()
var hlevel: PackedInt32Array = PackedInt32Array()
var hgoal: PackedFloat64Array = PackedFloat64Array()
var hpick: PackedFloat64Array = PackedFloat64Array()
var fx_: PackedFloat64Array = PackedFloat64Array()
var fy: PackedFloat64Array = PackedFloat64Array()
var fr: PackedFloat64Array = PackedFloat64Array()
var fhp: PackedFloat64Array = PackedFloat64Array()
var fspeed: PackedFloat64Array = PackedFloat64Array()
var fdmg: PackedFloat64Array = PackedFloat64Array()
var fdead: PackedInt32Array = PackedInt32Array()
var fsep_k: PackedInt32Array = PackedInt32Array()
var fsep_n: PackedInt32Array = PackedInt32Array()
var sx: PackedFloat64Array = PackedFloat64Array()
var sy: PackedFloat64Array = PackedFloat64Array()
var svx: PackedFloat64Array = PackedFloat64Array()
var svy: PackedFloat64Array = PackedFloat64Array()
var slife: PackedFloat64Array = PackedFloat64Array()
var sr: PackedFloat64Array = PackedFloat64Array()
var sdmg: PackedFloat64Array = PackedFloat64Array()
var spierce: PackedInt32Array = PackedInt32Array()
var slast: PackedInt32Array = PackedInt32Array()
var sowner: PackedInt32Array = PackedInt32Array()
var ns: int = 0
var dx: PackedFloat64Array = PackedFloat64Array()
var dy: PackedFloat64Array = PackedFloat64Array()
var dval: PackedFloat64Array = PackedFloat64Array()
var nd: int = 0
var ex: PackedFloat64Array = PackedFloat64Array()
var ey: PackedFloat64Array = PackedFloat64Array()
var evx: PackedFloat64Array = PackedFloat64Array()
var evy: PackedFloat64Array = PackedFloat64Array()
var elife: PackedFloat64Array = PackedFloat64Array()
var fx_next: int = 0
var head: PackedInt32Array = PackedInt32Array()
var next: PackedInt32Array = PackedInt32Array()
var items: PackedInt32Array = PackedInt32Array()
var near: PackedInt32Array = PackedInt32Array()
var sep_base: int = 0
var sep_n: int = 0
var sep_count: int = 0
var sep_max_r: float = 0.0
var arrs: Array = []
var scal: PackedFloat64Array = PackedFloat64Array()


func _init(p_nh: int, p_seed: int) -> void:
	nh = p_nh
	seed = p_seed & 0xFFFFFFFF
	hx.resize(nh); hy.resize(nh); htx.resize(nh); hty.resize(nh); hhp.resize(nh); hgrace.resize(nh)
	hcd.resize(nh); haura.resize(nh); hxp.resize(nh); hlevel.resize(nh); hgoal.resize(nh); hpick.resize(nh)
	for i: int in nh:
		hx[i] = i * 40.0
		htx[i] = i * 40.0
		hhp[i] = 100.0
		hlevel[i] = 1
		hgoal[i] = 5.0
		hpick[i] = 120.0
	fx_.resize(NF); fy.resize(NF); fr.resize(NF); fhp.resize(NF); fspeed.resize(NF); fdmg.resize(NF)
	fdead.resize(NF); fsep_k.resize(NF); fsep_n.resize(NF)
	fdead.fill(1)
	var sc: int = SHOTS_PER_HERO * nh
	sx.resize(sc); sy.resize(sc); svx.resize(sc); svy.resize(sc); slife.resize(sc); sr.resize(sc); sdmg.resize(sc)
	spierce.resize(sc); slast.resize(sc); sowner.resize(sc)
	dx.resize(DROP_CAP); dy.resize(DROP_CAP); dval.resize(DROP_CAP)
	ex.resize(NFX); ey.resize(NFX); evx.resize(NFX); evy.resize(NFX); elife.resize(NFX)
	for i: int in NFX:
		elife[i] = rnd() * 6.0
	head.resize(4096)
	next.resize(256)
	items.resize(256)
	near.resize(256)
	arrs = [hx, hy, hhp, hgrace, fx_, fy, fr, fhp, fspeed, fdmg, sx, sy, svx, svy, slife, sr, sdmg, dx, dy, dval, ex, ey, evx, evy, elife,
		fdead, fsep_k, fsep_n, head, next, items, near, spierce, slast, sowner]
	scal.resize(12)
	respawn()
	refill()


func native(op: int) -> void:
	scal[0] = nh
	scal[1] = ns
	scal[2] = nd
	scal[3] = fx_next
	scal[4] = seed
	scal[5] = kills
	scal[6] = downs
	scal[7] = sep_base
	scal[8] = sep_n
	scal[9] = sep_count
	scal[10] = sep_max_r
	scal[11] = NF
	TwinNative.run(op, arrs, scal)
	ns = int(scal[1])
	nd = int(scal[2])
	fx_next = int(scal[3])
	seed = int(scal[4])
	kills = int(scal[5])
	downs = int(scal[6])
	sep_base = int(scal[7])
	sep_n = int(scal[8])
	sep_count = int(scal[9])
	sep_max_r = scal[10]


func rnd() -> float:
	seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
	return float(seed) / 4294967296.0


func tick() -> void:
	ticks += 1
	move_heroes()
	native(1)
	weapons()
	native(2)
	collect()
	age_fx()
	levels()
	respawn()
	refill()


func move_heroes() -> void:
	for i: int in nh:
		var ddx: float = htx[i] - hx[i]
		var ddy: float = hty[i] - hy[i]
		var d: float = sqrt(ddx * ddx + ddy * ddy)
		if d < 5.0:
			htx[i] = hx[i] + (rnd() * 2.0 - 1.0) * 600.0
			hty[i] = hy[i] + (rnd() * 2.0 - 1.0) * 600.0
		else:
			var s: float = minf(d, 220.0 * DT)
			hx[i] += ddx / d * s
			hy[i] += ddy / d * s
		hgrace[i] -= DT
		hcd[i] -= DT
		haura[i] -= DT


func key(x: float, y: float) -> int:
	return (floori(x / CELL) & 63) * 64 + (floori(y / CELL) & 63)


func put(slot: int, k: int) -> void:
	next[slot] = head[k]
	head[k] = slot
	fsep_k[items[slot]] = k


func move(oi: int, k: int) -> void:
	var slot: int = fsep_n[oi] - sep_base
	var j: int = head[fsep_k[oi]]
	if j == slot:
		head[fsep_k[oi]] = next[slot]
	else:
		while j >= 0 and next[j] != slot:
			j = next[j]
		if j >= 0:
			next[j] = next[slot]
	put(slot, k)


func pair(ei: int, oi: int) -> void:
	var gap: float = fr[ei] + fr[oi]
	var ax: float = fx_[ei] - fx_[oi]
	var ay: float = fy[ei] - fy[oi]
	if absf(ax) >= gap or absf(ay) >= gap:
		return
	var len: float = sqrt(ax * ax + ay * ay)
	if len == 0.0:
		len = 1.0
	if len < gap:
		var force: float = (gap - len) * 0.3 / len
		fx_[ei] += ax * force
		fy[ei] += ay * force
		fx_[oi] -= ax * force
		fy[oi] -= ay * force
		var k: int = key(fx_[oi], fy[oi])
		if k != fsep_k[oi]:
			move(oi, k)


func separate(ei: int) -> void:
	var R: float = fr[ei] + sep_max_r + MARGIN
	var x0: float = fx_[ei]
	var y0: float = fy[ei]
	var cx0: int = floori((x0 - R) / CELL)
	var cx1: int = floori((x0 + R) / CELL)
	var cy0: int = floori((y0 - R) / CELL)
	var cy1: int = floori((y0 + R) / CELL)
	var reach: float = fr[ei] + MARGIN + 1.0
	var nn: int = 0
	for cx: int in range(cx0, cx1 + 1):
		for cy: int in range(cy0, cy1 + 1):
			var i: int = head[(cx & 63) * 64 + (cy & 63)]
			while i >= 0:
				var o: int = items[i]
				if not (absf(fx_[o] - x0) >= reach + fr[o] or absf(fy[o] - y0) >= reach + fr[o]):
					var j: int = nn
					nn += 1
					while j > 0 and near[j - 1] > i:
						near[j] = near[j - 1]
						j -= 1
					near[j] = i
				i = next[i]
	for k: int in nn:
		pair(ei, items[near[k]])
		if absf(fx_[ei] - x0) > MARGIN or absf(fy[ei] - y0) > MARGIN:
			break
	if fr[ei] > sep_max_r:
		sep_max_r = fr[ei]
	sep_n += 1
	fsep_n[ei] = sep_n
	var slot: int = sep_count
	sep_count += 1
	items[slot] = ei
	put(slot, key(fx_[ei], fy[ei]))


func move_foes() -> void:
	head.fill(-1)
	sep_base = sep_n + 1
	sep_count = 0
	sep_max_r = 0.0
	for i: int in NF:
		if fdead[i] == 1:
			continue
		var best: int = 0
		var bd: float = 1e18
		for k: int in nh:
			var ddx: float = hx[k] - fx_[i]
			var ddy: float = hy[k] - fy[i]
			var dd: float = ddx * ddx + ddy * ddy
			if dd < bd:
				bd = dd
				best = k
		var d: float = sqrt(bd)
		if d > 1600.0 and i != 0:
			fdead[i] = 1
			continue
		if d >= 0.001:
			var s: float = minf(d, fspeed[i] * DT)
			fx_[i] += (hx[best] - fx_[i]) / d * s
			fy[i] += (hy[best] - fy[i]) / d * s
		separate(i)
		var tx: float = hx[best] - fx_[i]
		var ty: float = hy[best] - fy[i]
		var touch: float = fr[i] + 14.0
		if tx * tx + ty * ty < touch * touch and hgrace[best] <= 0.0:
			hhp[best] -= fdmg[i]
			hgrace[best] = 0.4
			if hhp[best] <= 0.0:
				hhp[best] = 100.0
				downs += 1


func damage(i: int, n: float, hi: int) -> void:
	var crit: bool = rnd() < 0.2
	fhp[i] -= n * 2.0 if crit else n
	var f: int = fx_next
	ex[f] = fx_[i]
	ey[f] = fy[i]
	evx[f] = (rnd() - 0.5) * 40.0
	evy[f] = -30.0
	elife[f] = 6.0
	fx_next += 1
	if fx_next == NFX:
		fx_next = 0
	if fhp[i] <= 0.0:
		fdead[i] = 1
		kills += 1
		if nd < DROP_CAP:
			dx[nd] = fx_[i]
			dy[nd] = fy[i]
			dval[nd] = 50.0 if i == 0 else 1.0
			nd += 1


func weapons() -> void:
	for hi: int in nh:
		var px: float = hx[hi]
		var py: float = hy[hi]
		if hcd[hi] <= 0.0:
			hcd[hi] += 0.1
			var best: int = -1
			var bd: float = 600.0 * 600.0
			for i: int in NF:
				if fdead[i] == 1:
					continue
				var ddx: float = fx_[i] - px
				var ddy: float = fy[i] - py
				var dd: float = ddx * ddx + ddy * ddy
				if dd < bd:
					bd = dd
					best = i
			if best >= 0:
				var ddx: float = fx_[best] - px
				var ddy: float = fy[best] - py
				var d: float = sqrt(ddx * ddx + ddy * ddy)
				if d == 0.0:
					d = 1.0
				for v: int in 8:
					if ns >= SHOTS_PER_HERO * nh:
						break
					var vx: float = ddx / d * 500.0 + (rnd() - 0.5) * 120.0
					var vy: float = ddy / d * 500.0 + (rnd() - 0.5) * 120.0
					var s: int = ns
					sx[s] = px
					sy[s] = py
					svx[s] = vx
					svy[s] = vy
					slife[s] = 0.75
					sr[s] = 10.0
					sdmg[s] = 12.0
					spierce[s] = 1
					slast[s] = -1
					sowner[s] = hi
					ns += 1
		if haura[hi] <= 0.0:
			haura[hi] += 0.5
			for i: int in NF:
				if fdead[i] == 1:
					continue
				var ddx: float = fx_[i] - px
				var ddy: float = fy[i] - py
				var reach: float = 90.0 + fr[i]
				if ddx * ddx + ddy * ddy < reach * reach:
					damage(i, 8.0, hi)


func step_shots() -> void:
	for s: int in ns:
		slife[s] -= DT
		if slife[s] <= 0.0:
			continue
		sx[s] += svx[s] * DT
		sy[s] += svy[s] * DT
		var px: float = sx[s]
		var py: float = sy[s]
		var pr: float = sr[s]
		for i: int in NF:
			if fdead[i] == 1:
				continue
			var ddx: float = fx_[i] - px
			var ddy: float = fy[i] - py
			var reach: float = fr[i] + pr
			if ddx * ddx + ddy * ddy >= reach * reach or slast[s] == i:
				continue
			slast[s] = i
			damage(i, sdmg[s], sowner[s])
			spierce[s] -= 1
			if spierce[s] < 0:
				slife[s] = 0.0
				break
	var n: int = 0
	for s: int in ns:
		if slife[s] > 0.0:
			sx[n] = sx[s]
			sy[n] = sy[s]
			svx[n] = svx[s]
			svy[n] = svy[s]
			slife[n] = slife[s]
			sr[n] = sr[s]
			sdmg[n] = sdmg[s]
			spierce[n] = spierce[s]
			slast[n] = slast[s]
			sowner[n] = sowner[s]
			n += 1
	ns = n


func collect() -> void:
	var n: int = 0
	for i: int in nd:
		var ox: float = dx[i]
		var oy: float = dy[i]
		var best: int = 0
		var bd: float = 1e18
		for k: int in nh:
			var ddx: float = hx[k] - ox
			var ddy: float = hy[k] - oy
			var dd: float = ddx * ddx + ddy * ddy
			if dd < bd:
				bd = dd
				best = k
		var d: float = sqrt(bd)
		if d < 24.0:
			hxp[best] += dval[i]
			continue
		var nx: float = ox
		var ny: float = oy
		if d < hpick[best]:
			var s: float = minf(d, 460.0 * DT)
			nx = ox + (hx[best] - ox) / d * s
			ny = oy + (hy[best] - oy) / d * s
		if d < 2100.0:
			dx[n] = nx
			dy[n] = ny
			dval[n] = dval[i]
			n += 1
	nd = n


func age_fx() -> void:
	for i: int in NFX:
		if elife[i] > 0.0:
			elife[i] -= DT
			ex[i] += evx[i] * DT
			ey[i] += evy[i] * DT


func levels() -> void:
	for k: int in nh:
		while hxp[k] >= hgoal[k]:
			hxp[k] -= hgoal[k]
			hlevel[k] += 1
			hgoal[k] += 5.0


func respawn() -> void:
	for i: int in NF:
		if fdead[i] == 0:
			continue
		var h: int = floori(rnd() * nh)
		var ax: float = rnd() * 2.0 - 1.0
		var ay: float = rnd() * 2.0 - 1.0
		var d: float = sqrt(ax * ax + ay * ay)
		if d < 0.000001:
			d = 1.0
		fx_[i] = hx[h] + ax / d * 700.0
		fy[i] = hy[h] + ay / d * 700.0
		if i == 0:
			fr[i] = 40.0
			fhp[i] = 4000.0
			fspeed[i] = 70.0
			fdmg[i] = 20.0
		else:
			fr[i] = 12.0 + rnd() * 8.0
			fhp[i] = 30.0 + hlevel[0] * 2.0
			fspeed[i] = 60.0 + rnd() * 50.0
			fdmg[i] = 6.0
		fdead[i] = 0


func refill() -> void:
	while nd < DROP_FILL:
		var h: int = floori(rnd() * nh)
		dx[nd] = hx[h] + (rnd() * 2.0 - 1.0) * 900.0
		dy[nd] = hy[h] + (rnd() * 2.0 - 1.0) * 900.0
		dval[nd] = 1.0
		nd += 1


func state() -> PackedFloat64Array:
	var a: PackedFloat64Array = PackedFloat64Array()
	for i: int in nh:
		a.append(hx[i])
		a.append(hy[i])
		a.append(hhp[i])
		a.append(hxp[i])
		a.append(float(hlevel[i]))
	for i: int in NF:
		a.append(fx_[i])
		a.append(fy[i])
		a.append(fhp[i])
	a.append(float(ns))
	for i: int in ns:
		a.append(sx[i])
		a.append(sy[i])
	a.append(float(nd))
	for i: int in nd:
		a.append(dx[i])
		a.append(dy[i])
	for i: int in NFX:
		a.append(ex[i])
		a.append(ey[i])
		a.append(elife[i])
	a.append(float(kills))
	a.append(float(downs))
	a.append(float(seed))
	return a


func counts() -> PackedInt32Array:
	var alive: int = 0
	for i: int in NFX:
		if elife[i] > 0.0:
			alive += 1
	return PackedInt32Array([ns, nd, alive])


func hero_level() -> int:
	return hlevel[0]
