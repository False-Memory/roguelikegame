# Mistbound speed trial, way A: the twin with the crowd in Godot's 2D physics (PhysicsServer2D, no nodes).
# Foes are server bodies (circles). GDScript only steers them; the engine's solver keeps them apart.
# Shot hits, aura hits and drop pick-up come from shape queries on the physics space.
# Everything else (damage, kills, respawn to hold 220, effects, experience) is the twin's GDScript.
# setup: "rigid" = RIGID_LINEAR bodies whose velocity is set every step (solver pushes apart);
#        "kin"   = KINEMATIC bodies moved by GDScript with body_test_motion (move-and-collide + one slide).
# tick() must be called inside _physics_process (queries need the space unlocked); the engine then steps the space.
extends RefCounted

const DT: float = 1.0 / 60.0
const NF: int = 220
const SHOTS_PER_HERO: int = 64
const DROP_CAP: int = 600
const DROP_FILL: int = 380
const NFX: int = 400
const FOE_LAYER: int = 1
const DROP_LAYER: int = 2
const ID_BASE: int = 1000

var setup: String = "rigid"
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
# foes: positions are a copy of what the physics server holds (32-bit), read at the start of each tick
var fx_: PackedFloat64Array = PackedFloat64Array()
var fy: PackedFloat64Array = PackedFloat64Array()
var fr: PackedFloat64Array = PackedFloat64Array()
var fhp: PackedFloat64Array = PackedFloat64Array()
var fspeed: PackedFloat64Array = PackedFloat64Array()
var fdmg: PackedFloat64Array = PackedFloat64Array()
var fdead: PackedInt32Array = PackedInt32Array()
var fbody: Array[RID] = []
var fshape: Array[RID] = []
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
# drops: a fixed pool of DROP_CAP slots, each with its own physics area; dlive[i] = 1 when in use
var dx: PackedFloat64Array = PackedFloat64Array()
var dy: PackedFloat64Array = PackedFloat64Array()
var dval: PackedFloat64Array = PackedFloat64Array()
var dlive: PackedInt32Array = PackedInt32Array()
var dfree: PackedInt32Array = PackedInt32Array()
var darea: Array[RID] = []
var nd: int = 0
var ex: PackedFloat64Array = PackedFloat64Array()
var ey: PackedFloat64Array = PackedFloat64Array()
var evx: PackedFloat64Array = PackedFloat64Array()
var evy: PackedFloat64Array = PackedFloat64Array()
var elife: PackedFloat64Array = PackedFloat64Array()
var fx_next: int = 0
# physics objects
var space: RID
var shot_shape: RID
var aura_shape: RID
var pick_shape: RID
var drop_shape: RID
var q_shot: PhysicsShapeQueryParameters2D = PhysicsShapeQueryParameters2D.new()
var q_aura: PhysicsShapeQueryParameters2D = PhysicsShapeQueryParameters2D.new()
var q_pick: PhysicsShapeQueryParameters2D = PhysicsShapeQueryParameters2D.new()
var res_small: PhysicsIntersectShapeResult2D = PhysicsIntersectShapeResult2D.new()
var res_big: PhysicsIntersectShapeResult2D = PhysicsIntersectShapeResult2D.new()
var tm_par: PhysicsTestMotionParameters2D = PhysicsTestMotionParameters2D.new()
var tm_res: PhysicsTestMotionResult2D = PhysicsTestMotionResult2D.new()
var hits: PackedInt32Array = PackedInt32Array()
# time split (microseconds, summed): read positions, steer foes, weapons + shots, drops, rest
var us_read: int = 0
var us_foes: int = 0
var us_shots: int = 0
var us_drops: int = 0
var us_rest: int = 0
var far_every: int = 30


func _init(p_nh: int, p_seed: int, p_setup: String, iters: int, bias: float) -> void:
	setup = p_setup
	nh = p_nh
	seed = p_seed & 0xFFFFFFFF
	space = PhysicsServer2D.space_create()
	PhysicsServer2D.space_set_active(space, true)
	if iters > 0:
		PhysicsServer2D.space_set_param(space, PhysicsServer2D.SPACE_PARAM_SOLVER_ITERATIONS, iters)
	if bias > 0.0:
		PhysicsServer2D.space_set_param(space, PhysicsServer2D.SPACE_PARAM_CONTACT_DEFAULT_BIAS, bias)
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
	fdead.resize(NF)
	fdead.fill(1)
	for i: int in NF:
		var sh: RID = PhysicsServer2D.circle_shape_create()
		PhysicsServer2D.shape_set_data(sh, 16.0)
		var b: RID = PhysicsServer2D.body_create()
		if setup == "kin":
			PhysicsServer2D.body_set_mode(b, PhysicsServer2D.BODY_MODE_KINEMATIC)
		else:
			PhysicsServer2D.body_set_mode(b, PhysicsServer2D.BODY_MODE_RIGID_LINEAR)
			PhysicsServer2D.body_set_param(b, PhysicsServer2D.BODY_PARAM_GRAVITY_SCALE, 0.0)
			PhysicsServer2D.body_set_param(b, PhysicsServer2D.BODY_PARAM_LINEAR_DAMP_MODE, PhysicsServer2D.BODY_DAMP_MODE_REPLACE)
			PhysicsServer2D.body_set_param(b, PhysicsServer2D.BODY_PARAM_LINEAR_DAMP, 0.0)
			PhysicsServer2D.body_set_param(b, PhysicsServer2D.BODY_PARAM_FRICTION, 0.0)
			PhysicsServer2D.body_set_param(b, PhysicsServer2D.BODY_PARAM_BOUNCE, 0.0)
			PhysicsServer2D.body_set_state(b, PhysicsServer2D.BODY_STATE_CAN_SLEEP, false)
		PhysicsServer2D.body_add_shape(b, sh)
		PhysicsServer2D.body_set_collision_layer(b, FOE_LAYER)
		PhysicsServer2D.body_set_collision_mask(b, FOE_LAYER)
		PhysicsServer2D.body_attach_object_instance_id(b, ID_BASE + i)
		PhysicsServer2D.body_set_space(b, space)
		fbody.append(b)
		fshape.append(sh)
	var sc: int = SHOTS_PER_HERO * nh
	sx.resize(sc); sy.resize(sc); svx.resize(sc); svy.resize(sc); slife.resize(sc); sr.resize(sc); sdmg.resize(sc)
	spierce.resize(sc); slast.resize(sc); sowner.resize(sc)
	dx.resize(DROP_CAP); dy.resize(DROP_CAP); dval.resize(DROP_CAP); dlive.resize(DROP_CAP)
	drop_shape = PhysicsServer2D.circle_shape_create()
	PhysicsServer2D.shape_set_data(drop_shape, 0.5)
	for i: int in DROP_CAP:
		var a: RID = PhysicsServer2D.area_create()
		PhysicsServer2D.area_add_shape(a, drop_shape, Transform2D.IDENTITY, true)
		PhysicsServer2D.area_set_collision_layer(a, DROP_LAYER)
		PhysicsServer2D.area_set_collision_mask(a, 0)
		PhysicsServer2D.area_attach_object_instance_id(a, ID_BASE + i)
		PhysicsServer2D.area_set_space(a, space)
		darea.append(a)
	for i: int in DROP_CAP:
		dfree.append(DROP_CAP - 1 - i)
	ex.resize(NFX); ey.resize(NFX); evx.resize(NFX); evy.resize(NFX); elife.resize(NFX)
	for i: int in NFX:
		elife[i] = rnd() * 6.0
	shot_shape = PhysicsServer2D.circle_shape_create()
	PhysicsServer2D.shape_set_data(shot_shape, 10.0)
	aura_shape = PhysicsServer2D.circle_shape_create()
	PhysicsServer2D.shape_set_data(aura_shape, 90.0)
	pick_shape = PhysicsServer2D.circle_shape_create()
	PhysicsServer2D.shape_set_data(pick_shape, 120.0)
	for q: PhysicsShapeQueryParameters2D in [q_shot, q_aura]:
		q.collision_mask = FOE_LAYER
		q.collide_with_bodies = true
		q.collide_with_areas = false
	q_shot.shape_rid = shot_shape
	q_aura.shape_rid = aura_shape
	q_pick.shape_rid = pick_shape
	q_pick.collision_mask = DROP_LAYER
	q_pick.collide_with_bodies = false
	q_pick.collide_with_areas = true
	res_small.max_intersections = 16
	res_big.max_intersections = 256
	tm_par.margin = 0.08
	hits.resize(256)
	respawn()
	refill()


func free_all() -> void:
	for b: RID in fbody:
		PhysicsServer2D.free_rid(b)
	for s: RID in fshape:
		PhysicsServer2D.free_rid(s)
	for a: RID in darea:
		PhysicsServer2D.free_rid(a)
	for s: RID in [shot_shape, aura_shape, pick_shape, drop_shape]:
		PhysicsServer2D.free_rid(s)
	PhysicsServer2D.free_rid(space)


func rnd() -> float:
	seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
	return float(seed) / 4294967296.0


func tick() -> void:
	ticks += 1
	var t0: int = Time.get_ticks_usec()
	if setup != "kin":
		for i: int in NF:
			var o: Vector2 = (PhysicsServer2D.body_get_state(fbody[i], PhysicsServer2D.BODY_STATE_TRANSFORM) as Transform2D).origin
			fx_[i] = o.x
			fy[i] = o.y
	var t1: int = Time.get_ticks_usec()
	move_heroes()
	move_foes()
	var t2: int = Time.get_ticks_usec()
	var st: PhysicsDirectSpaceState2D = PhysicsServer2D.space_get_direct_state(space)
	weapons(st)
	step_shots(st)
	var t3: int = Time.get_ticks_usec()
	collect(st)
	var t4: int = Time.get_ticks_usec()
	age_fx()
	levels()
	respawn()
	refill()
	var t5: int = Time.get_ticks_usec()
	us_read += t1 - t0
	us_foes += t2 - t1
	us_shots += t3 - t2
	us_drops += t4 - t3
	us_rest += t5 - t4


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


# Steer every foe toward its nearest hero; contact damage. Rigid: set velocity, the engine moves and separates.
# Kinematic: move now with a collision test (stops at other foes, slides once along the contact).
func move_foes() -> void:
	var kin: bool = setup == "kin"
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
		var mx: float = 0.0
		var my: float = 0.0
		if d >= 0.001:
			var s: float = minf(d, fspeed[i] * DT)
			mx = (hx[best] - fx_[i]) / d * s
			my = (hy[best] - fy[i]) / d * s
		if kin:
			var from: Transform2D = Transform2D(0.0, Vector2(fx_[i], fy[i]))
			tm_par.from = from
			tm_par.motion = Vector2(mx, my)
			var pos: Vector2 = from.origin
			if PhysicsServer2D.body_test_motion(fbody[i], tm_par, tm_res):
				pos += tm_res.get_travel()
				var n: Vector2 = tm_res.get_collision_normal()
				var rem: Vector2 = tm_res.get_remainder().slide(n)
				if rem.length_squared() > 0.0001:
					tm_par.from = Transform2D(0.0, pos)
					tm_par.motion = rem
					if PhysicsServer2D.body_test_motion(fbody[i], tm_par, tm_res):
						pos += tm_res.get_travel()
					else:
						pos += rem
			else:
				pos += tm_res.get_travel()
			PhysicsServer2D.body_set_state(fbody[i], PhysicsServer2D.BODY_STATE_TRANSFORM, Transform2D(0.0, pos))
			fx_[i] = pos.x
			fy[i] = pos.y
		else:
			PhysicsServer2D.body_set_state(fbody[i], PhysicsServer2D.BODY_STATE_LINEAR_VELOCITY, Vector2(mx / DT, my / DT))
			# where the foe will be after the step, for the contact test (as the twin tests after moving)
		var tx: float = hx[best] - (fx_[i] + (0.0 if kin else mx))
		var ty: float = hy[best] - (fy[i] + (0.0 if kin else my))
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
		add_drop(fx_[i], fy[i], 50.0 if i == 0 else 1.0)
	assert(hi >= 0)


func add_drop(x: float, y: float, v: float) -> void:
	if dfree.is_empty():
		return
	var s: int = dfree[dfree.size() - 1]
	dfree.resize(dfree.size() - 1)
	dx[s] = x
	dy[s] = y
	dval[s] = v
	dlive[s] = 1
	PhysicsServer2D.area_set_transform(darea[s], Transform2D(0.0, Vector2(x, y)))
	PhysicsServer2D.area_set_shape_disabled(darea[s], 0, false)
	nd += 1


func remove_drop(s: int) -> void:
	dlive[s] = 0
	PhysicsServer2D.area_set_shape_disabled(darea[s], 0, true)
	dfree.append(s)
	nd -= 1


# Sorted foe indices that a query found (the twin visits foes in index order).
func query_foes(st: PhysicsDirectSpaceState2D, q: PhysicsShapeQueryParameters2D, res: PhysicsIntersectShapeResult2D) -> int:
	var n: int = 0
	if st.intersect_shape_into(q, res):
		n = res.get_intersection_count()
		for k: int in n:
			var v: int = res.get_collider_id(k) - ID_BASE
			var j: int = k
			while j > 0 and hits[j - 1] > v:
				hits[j] = hits[j - 1]
				j -= 1
			hits[j] = v
	return n


func weapons(st: PhysicsDirectSpaceState2D) -> void:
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
			q_aura.transform = Transform2D(0.0, Vector2(px, py))
			var n: int = query_foes(st, q_aura, res_big)
			for k: int in n:
				var i: int = hits[k]
				if fdead[i] == 0:
					damage(i, 8.0, hi)


func step_shots(st: PhysicsDirectSpaceState2D) -> void:
	for s: int in ns:
		slife[s] -= DT
		if slife[s] <= 0.0:
			continue
		sx[s] += svx[s] * DT
		sy[s] += svy[s] * DT
		q_shot.transform = Transform2D(0.0, Vector2(sx[s], sy[s]))
		var n: int = query_foes(st, q_shot, res_small)
		for k: int in n:
			var i: int = hits[k]
			if fdead[i] == 1 or slast[s] == i:
				continue
			slast[s] = i
			damage(i, sdmg[s], sowner[s])
			spierce[s] -= 1
			if spierce[s] < 0:
				slife[s] = 0.0
				break
	var n2: int = 0
	for s: int in ns:
		if slife[s] > 0.0:
			sx[n2] = sx[s]
			sy[n2] = sy[s]
			svx[n2] = svx[s]
			svy[n2] = svy[s]
			slife[n2] = slife[s]
			sr[n2] = sr[s]
			sdmg[n2] = sdmg[s]
			spierce[n2] = spierce[s]
			slast[n2] = slast[s]
			sowner[n2] = sowner[s]
			n2 += 1
	ns = n2


# One query around each hero finds the drops inside the magnet; the far-away clean-up runs every far_every steps.
func collect(st: PhysicsDirectSpaceState2D) -> void:
	for h: int in nh:
		q_pick.transform = Transform2D(0.0, Vector2(hx[h], hy[h]))
		if not st.intersect_shape_into(q_pick, res_big):
			continue
		var n: int = res_big.get_intersection_count()
		for k: int in n:
			var s: int = res_big.get_collider_id(k) - ID_BASE
			if dlive[s] == 0:
				continue
			var ox: float = dx[s]
			var oy: float = dy[s]
			var best: int = 0
			var bd: float = 1e18
			for kk: int in nh:
				var ddx: float = hx[kk] - ox
				var ddy: float = hy[kk] - oy
				var dd: float = ddx * ddx + ddy * ddy
				if dd < bd:
					bd = dd
					best = kk
			if best != h:
				continue
			var d: float = sqrt(bd)
			if d < 24.0:
				hxp[best] += dval[s]
				remove_drop(s)
				continue
			if d < hpick[best]:
				var sp: float = minf(d, 460.0 * DT)
				dx[s] = ox + (hx[best] - ox) / d * sp
				dy[s] = oy + (hy[best] - oy) / d * sp
				PhysicsServer2D.area_set_transform(darea[s], Transform2D(0.0, Vector2(dx[s], dy[s])))
	if ticks % far_every == 0:
		for s: int in DROP_CAP:
			if dlive[s] == 0:
				continue
			var bd: float = 1e18
			for kk: int in nh:
				var ddx: float = hx[kk] - dx[s]
				var ddy: float = hy[kk] - dy[s]
				bd = minf(bd, ddx * ddx + ddy * ddy)
			if bd >= 2100.0 * 2100.0:
				remove_drop(s)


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
		PhysicsServer2D.shape_set_data(fshape[i], fr[i])
		PhysicsServer2D.body_set_state(fbody[i], PhysicsServer2D.BODY_STATE_TRANSFORM, Transform2D(0.0, Vector2(fx_[i], fy[i])))
		if setup != "kin":
			PhysicsServer2D.body_set_state(fbody[i], PhysicsServer2D.BODY_STATE_LINEAR_VELOCITY, Vector2.ZERO)
		var o: Vector2 = Vector2(fx_[i], fy[i])
		fx_[i] = o.x
		fy[i] = o.y


func refill() -> void:
	while nd < DROP_FILL:
		var h: int = floori(rnd() * nh)
		var x: float = hx[h] + (rnd() * 2.0 - 1.0) * 900.0
		var y: float = hy[h] + (rnd() * 2.0 - 1.0) * 900.0
		add_drop(x, y, 1.0)


func state() -> PackedFloat64Array:
	var a: PackedFloat64Array = PackedFloat64Array()
	for i: int in nh:
		a.append(hx[i])
		a.append(hy[i])
		a.append(hhp[i])
		a.append(hxp[i])
		a.append(float(hlevel[i]))
	for i: int in NF:
		var o: Vector2 = (PhysicsServer2D.body_get_state(fbody[i], PhysicsServer2D.BODY_STATE_TRANSFORM) as Transform2D).origin
		a.append(o.x)
		a.append(o.y)
		a.append(fhp[i])
	a.append(float(ns))
	for i: int in ns:
		a.append(sx[i])
		a.append(sy[i])
	a.append(float(nd))
	for i: int in DROP_CAP:
		if dlive[i] == 1:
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
