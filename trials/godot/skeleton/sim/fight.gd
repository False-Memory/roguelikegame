class_name Fight
extends RefCounted
## The fight: rules only, no nodes, no drawing, no input devices, no clock. It can run on a server.
##
## - It advances only through step(commands), by exactly STEP seconds (1/60 s) each call.
## - No sin()/cos()/atan2() here: they differ in the last bit between builds. Use DetMath (see det_math.gd).
## - All randomness comes from `rng`, seeded once in _init and part of the state (and of state_hash()).
## - It holds a LIST of heroes from the start; hero i is slot i in every hero_* array.
## - State lives in packed arrays (one entry per hero, per foe, later per shot / drop) plus a few typed values.
##   The drawing layer (res://view/) reads these arrays and must never write to them.
##
## One step follows game.js tick(): runDirector (spawning), runPlayer (heroes), runMoveFoes (foes chase, push
## apart, touch heroes), runKeep (removed foes leave the list).
##
## Movement follows game.js runPlayer(): a non-zero command turns the hero to face its direction (normalised, so
## diagonals and analog sticks move at full speed, as in the JS game) and moves it speed * STEP; an empty command
## stops it but keeps the facing. A fallen hero (hp 0) ignores commands, is not chased and takes no damage.

const STEP: float = 1.0 / 60.0
## Distance from the first hero at which the other heroes start (world units). Slice choice; the JS game has one hero.
const SPAWN_RING: float = 60.0
## The separation grid wraps every 64 cells, as game.js runSepKey.
const SEP_WRAP: int = 64

var data: FightData
var rules: FoeRules
var rng: RandomNumberGenerator = RandomNumberGenerator.new()
var seed_value: int = 0
var step_no: int = 0
## Seconds until the next ambient spawn (game.js run.spawnIn).
var spawn_in: float = 0.0
## Which hero the next ambient spawn appears around (round robin over standing heroes; JS has one hero).
var spawn_turn: int = 0
## When false the director spawns nothing (tests and benchmarks place foes themselves).
var spawning: bool = true
## Foes removed to stay under the cap (game.js runCull) and foes left too far behind (runVanish); counters.
var culled: int = 0
var vanished: int = 0
## false = push apart by the plain scan over every earlier foe (game.js runSeparateAll) instead of the grid.
## Only for comparisons in tests and tools/bench_foes.gd; the game uses the grid.
var sep_use_grid: bool = true

# ---- heroes, one entry per hero slot ----
var hero_kind: PackedInt32Array = PackedInt32Array()   # index into data.heroes
var hero_x: PackedFloat64Array = PackedFloat64Array()
var hero_y: PackedFloat64Array = PackedFloat64Array()
var hero_dx: PackedFloat64Array = PackedFloat64Array()   # facing, unit length (JS p.dx)
var hero_dy: PackedFloat64Array = PackedFloat64Array()   # facing, unit length (JS p.dy)
var hero_speed: PackedFloat64Array = PackedFloat64Array()
var hero_moving: PackedByteArray = PackedByteArray()     # 1 while the hero's command moves it
var hero_hp: PackedFloat64Array = PackedFloat64Array()
var hero_max_hp: PackedFloat64Array = PackedFloat64Array()
var hero_inv: PackedFloat64Array = PackedFloat64Array()  # seconds of invulnerability left after a hit (JS p.inv)
var hero_fell_step: PackedInt32Array = PackedInt32Array() # step number at which the hero fell, -1 while standing

# ---- foes, one entry per foe, in spawn order (the order matters for pushing apart, as in JS) ----
var foe_kind: PackedInt32Array = PackedInt32Array()      # index into data.foes
var foe_x: PackedFloat64Array = PackedFloat64Array()
var foe_y: PackedFloat64Array = PackedFloat64Array()
var foe_px: PackedFloat64Array = PackedFloat64Array()    # position at the start of the last step (for drawing)
var foe_py: PackedFloat64Array = PackedFloat64Array()
var foe_r: PackedFloat64Array = PackedFloat64Array()
var foe_speed: PackedFloat64Array = PackedFloat64Array()
var foe_dmg: PackedFloat64Array = PackedFloat64Array()   # contact damage, fixed at spawn (runRamp)
var foe_hp: PackedFloat64Array = PackedFloat64Array()
var foe_gone: PackedByteArray = PackedByteArray()        # 1 = leaves the list at the end of this step

# ---- separation grid scratch (rebuilt every step; not part of the state) ----
var _sep_head: PackedInt32Array = PackedInt32Array()
var _sep_next: PackedInt32Array = PackedInt32Array()
var _sep_cell: PackedInt32Array = PackedInt32Array()
var _sep_seen: PackedInt32Array = PackedInt32Array()
var _sep_max_r: float = 0.0


## kinds: which hero (index into data.heroes) each player plays, in player order.
## opening: place game.js start()'s six opening bandits (tests turn it off to place foes themselves).
func _init(fight_data: FightData, fight_seed: int, kinds: PackedInt32Array, opening: bool = true) -> void:
	data = fight_data
	rules = data.foe_rules
	seed_value = fight_seed
	rng.seed = fight_seed
	var ring_angle: float = rng.randf() * TAU
	for i: int in kinds.size():
		var x: float = 0.0
		var y: float = 0.0
		if i > 0:
			var a: float = ring_angle + TAU * float(i - 1) / float(maxi(1, kinds.size() - 1))
			x = DetMath.cos_d(a) * SPAWN_RING
			y = DetMath.sin_d(a) * SPAWN_RING
		_add_hero(kinds[i], x, y)
	_sep_head.resize(SEP_WRAP * SEP_WRAP)
	if opening:
		# game.js start(): six bandits just inside the view, three on each side of the first hero.
		var bandit: int = maxi(0, data.foe_index("bandit"))
		for a: float in rules.opening_angles:
			spawn_foe(bandit, 0, a, true)
			spawn_foe(bandit, 0, PI + a, true)


func hero_count() -> int:
	return hero_kind.size()


func hero_def(slot: int) -> HeroDef:
	return data.heroes[hero_kind[slot]]


func hero_alive(slot: int) -> bool:
	return hero_hp[slot] > 0.0


func heroes_alive() -> int:
	var n: int = 0
	for i: int in hero_count():
		if hero_hp[i] > 0.0:
			n += 1
	return n


func foe_count() -> int:
	return foe_kind.size()


## Fight time in seconds.
func fight_time() -> float:
	return step_no * STEP


## Advances the fight by one STEP. commands[i] is hero slot i's command; missing or null entries mean "no input".
func step(commands: Array[HeroCommand]) -> void:
	var t: float = float(step_no + 1) * STEP   # game.js tick(): time += dt comes first
	if spawning:
		_director(t)
	for i: int in hero_count():
		var c: HeroCommand = commands[i] if i < commands.size() else null
		_step_hero(i, c)
	_move_foes()
	_drop_gone_foes()
	step_no += 1


## A short fingerprint of the whole fight state. Equal hashes = equal states (used by tests, later by the server).
func state_hash() -> String:
	var ctx: HashingContext = HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(PackedInt64Array([seed_value, step_no, rng.state, hero_count(), foe_count(), spawn_turn,
		culled, vanished, 1 if spawning else 0]).to_byte_array())
	ctx.update(PackedFloat64Array([spawn_in]).to_byte_array())
	ctx.update(hero_kind.to_byte_array())
	ctx.update(hero_x.to_byte_array())
	ctx.update(hero_y.to_byte_array())
	ctx.update(hero_dx.to_byte_array())
	ctx.update(hero_dy.to_byte_array())
	ctx.update(hero_speed.to_byte_array())
	ctx.update(hero_moving)
	ctx.update(hero_hp.to_byte_array())
	ctx.update(hero_max_hp.to_byte_array())
	ctx.update(hero_inv.to_byte_array())
	ctx.update(hero_fell_step.to_byte_array())
	ctx.update(foe_kind.to_byte_array())
	ctx.update(foe_x.to_byte_array())
	ctx.update(foe_y.to_byte_array())
	ctx.update(foe_px.to_byte_array())
	ctx.update(foe_py.to_byte_array())
	ctx.update(foe_r.to_byte_array())
	ctx.update(foe_speed.to_byte_array())
	ctx.update(foe_dmg.to_byte_array())
	ctx.update(foe_hp.to_byte_array())
	return ctx.finish().hex_encode()


## game.js spawn(): a foe of `kind` just outside the view of hero `around` along `angle` (near: inside the view
## edge). Makes room under the cap by removing the farthest foe (runCull). Returns the foe's index, or -1.
func spawn_foe(kind: int, around: int, angle: float, near: bool = false) -> int:
	if foe_count() >= rules.foe_cap and not _cull():
		return -1
	var dx: float = DetMath.cos_d(angle)
	var dy: float = DetMath.sin_d(angle)
	var edge: float = minf(rules.view_w * 0.5 / maxf(absf(dx), 1e-9), rules.view_h * 0.5 / maxf(absf(dy), 1e-9))
	var d: float = edge * rules.near_share if near else edge + rules.spawn_margin
	return add_foe(kind, hero_x[around] + dx * d, hero_y[around] + dy * d)


## Places a foe of `kind` at (x, y) with the numbers game.js spawn() gives it at the current fight time.
## Does not check the cap (spawn_foe does). Returns its index.
func add_foe(kind: int, x: float, y: float) -> int:
	var k: FoeDef = data.foes[kind]
	var t: float = fight_time()
	var g: float = minf(t, rules.growth_clock_max)
	var ramp: float = rules.ramp_start + (1.0 - rules.ramp_start) * minf(1.0, t / rules.ramp_time)
	foe_kind.append(kind)
	foe_x.append(x)
	foe_y.append(y)
	foe_px.append(x)
	foe_py.append(y)
	foe_r.append(k.radius)
	foe_speed.append(k.speed + g * k.growth)
	foe_dmg.append(k.dmg * ramp)
	foe_hp.append(maxf(1.0, ceilf(k.hp * (1.0 + g / rules.hp_growth_time))))
	foe_gone.append(0)
	return foe_count() - 1


## Index of the nearest standing hero to (x, y), or -1 when every hero has fallen. Ties go to the lower slot.
func nearest_hero(x: float, y: float) -> int:
	var best: int = -1
	var best_d2: float = INF
	for i: int in hero_count():
		if hero_hp[i] <= 0.0:
			continue
		var ax: float = hero_x[i] - x
		var ay: float = hero_y[i] - y
		var d2: float = ax * ax + ay * ay
		if d2 < best_d2:
			best_d2 = d2
			best = i
	return best


func _add_hero(kind: int, x: float, y: float) -> void:
	if kind < 0 or kind >= data.heroes.size():
		push_error("Fight: no hero kind %d" % kind)
		kind = 0
	hero_kind.append(kind)
	hero_x.append(x)
	hero_y.append(y)
	hero_dx.append(1.0)
	hero_dy.append(0.0)
	hero_speed.append(data.heroes[kind].speed)
	hero_moving.append(0)
	hero_hp.append(data.heroes[kind].max_hp)
	hero_max_hp.append(data.heroes[kind].max_hp)
	hero_inv.append(0.0)
	hero_fell_step.append(-1)


func _step_hero(i: int, c: HeroCommand) -> void:
	hero_inv[i] -= STEP   # game.js runPlayer: p.inv -= dt
	if hero_hp[i] <= 0.0:
		hero_moving[i] = 0
		return
	var mx: float = 0.0
	var my: float = 0.0
	if c != null:
		mx = float(c.move_x)
		my = float(c.move_y)
	var mag: float = sqrt(mx * mx + my * my)
	if mag > 0.0:
		hero_dx[i] = mx / mag
		hero_dy[i] = my / mag
		hero_moving[i] = 1
		var d: float = hero_speed[i] * STEP
		hero_x[i] += d * hero_dx[i]
		hero_y[i] += d * hero_dy[i]
	else:
		hero_moving[i] = 0


## game.js runDirector, ambient part only (no elites, storms, events or boss in the slice).
func _director(t: float) -> void:
	spawn_in -= STEP
	if spawn_in > 0.0:
		return
	spawn_in = maxf(rules.spawn_every_min, rules.spawn_every_max - t * rules.spawn_every_drop)
	if foe_count() >= rules.spawn_cap or heroes_alive() == 0:
		return
	_spawn_ambient(t)
	if t > rules.second_spawn_from:
		var share: float = (t - rules.second_spawn_from) / (rules.second_spawn_full - rules.second_spawn_from)
		if t >= rules.second_spawn_full or rng.randf() < share:
			_spawn_ambient(t)


func _spawn_ambient(t: float) -> void:
	# Round robin over the standing heroes, so co-op players each get their share of foes.
	var around: int = -1
	for n: int in hero_count():
		var slot: int = (spawn_turn + n) % hero_count()
		if hero_hp[slot] > 0.0:
			around = slot
			break
	if around < 0:
		return
	spawn_turn = (around + 1) % hero_count()
	var kind: int = _pick_kind(t)
	spawn_foe(kind, around, rng.randf() * TAU)


## game.js runPickKind with stageMods[0].mix. Archers are not in the slice yet: their share spawns bandits.
func _pick_kind(t: float) -> int:
	var roll: float = rng.randf()
	var m: PackedFloat64Array = rules.mix
	var id: String = "bandit"
	if t > rules.guard_after and roll < m[0]:
		id = "guard"
	elif t > rules.archer_after and roll < m[0] + m[1]:
		id = "bandit"   # an archer in the JS game
	elif t > rules.scout_after and roll > 1.0 - m[2]:
		id = "scout"
	return maxi(0, data.foe_index(id))


## game.js runCull: removes the foe farthest from its nearest standing hero to make room. False if there is none.
func _cull() -> bool:
	var worst: int = -1
	var far: float = -1.0
	for i: int in foe_count():
		if foe_gone[i] == 1:
			continue
		var h: int = nearest_hero(foe_x[i], foe_y[i])
		var d: float = 0.0
		if h >= 0:
			var ax: float = foe_x[i] - hero_x[h]
			var ay: float = foe_y[i] - hero_y[h]
			d = sqrt(ax * ax + ay * ay)
		if d > far:
			far = d
			worst = i
	if worst < 0:
		return false
	_remove_foe_at(worst)
	culled += 1
	return true


## game.js runMoveFoes for 'chase' foes: vanish when far behind, step toward the nearest standing hero, push apart
## from the foes already moved this step (through the grid), hurt every standing hero they touch.
func _move_foes() -> void:
	var n: int = foe_count()
	foe_px = foe_x.duplicate()
	foe_py = foe_y.duplicate()
	_sep_head.fill(-1)
	_sep_next.resize(n)
	_sep_cell.resize(n)
	_sep_cell.fill(-1)
	_sep_seen.resize(n)
	_sep_seen.fill(-1)
	_sep_max_r = 0.0
	var far: float = sqrt(rules.view_w * rules.view_w + rules.view_h * rules.view_h) * rules.despawn_share + rules.despawn_extra
	for e: int in n:
		var h: int = nearest_hero(foe_x[e], foe_y[e])
		if h >= 0:
			var dx: float = hero_x[h] - foe_x[e]
			var dy: float = hero_y[h] - foe_y[e]
			var d: float = sqrt(dx * dx + dy * dy)
			if d > far:
				foe_gone[e] = 1
				vanished += 1
				continue
			# game.js runStep: toward the target by speed*dt without overshooting.
			if d >= 1e-3:
				var s: float = minf(d, foe_speed[e] * STEP)
				foe_x[e] += dx / d * s
				foe_y[e] += dy / d * s
		if data.foes[foe_kind[e]].solid:
			if sep_use_grid:
				_separate(e)
			else:
				_separate_all(e)
		var dmg: float = foe_dmg[e]
		if dmg <= 0.0:
			continue
		var reach: float = foe_r[e] + rules.hero_touch
		for i: int in hero_count():
			if hero_hp[i] <= 0.0:
				continue
			var ax: float = foe_x[e] - hero_x[i]
			var ay: float = foe_y[e] - hero_y[i]
			if ax * ax + ay * ay < reach * reach:
				_hurt(i, dmg)


## game.js hurt() without ward, armour or second wind (none exist in the slice yet).
func _hurt(i: int, n: float) -> void:
	if hero_inv[i] > 0.0 or not (n > 0.0):
		return
	var dealt: float = maxf(1.0, roundf(n))
	hero_hp[i] = maxf(0.0, hero_hp[i] - dealt)
	hero_inv[i] = rules.hurt_inv
	if hero_hp[i] <= 0.0:
		hero_fell_step[i] = step_no + 1


func _sep_key(x: float, y: float) -> int:
	return (floori(x / rules.sep_cell) & (SEP_WRAP - 1)) * SEP_WRAP + (floori(y / rules.sep_cell) & (SEP_WRAP - 1))


## Pushes foe e apart from the solid foes already moved this step (game.js runSeparate / runSepPair), then files e
## in the grid. Simplified: candidates are taken in grid order, not sorted back into list order, and there is no
## fallback to the plain scan when e is pushed past the margin (see AGENTS.md).
func _separate(e: int) -> void:
	var cell: float = rules.sep_cell
	var er: float = foe_r[e]
	var reach: float = er + _sep_max_r + rules.sep_margin
	var x0: float = foe_x[e]
	var y0: float = foe_y[e]
	var cx0: int = floori((x0 - reach) / cell)
	var cx1: int = floori((x0 + reach) / cell)
	var cy0: int = floori((y0 - reach) / cell)
	var cy1: int = floori((y0 + reach) / cell)
	var push: float = rules.sep_push
	for cx: int in range(cx0, cx1 + 1):
		for cy: int in range(cy0, cy1 + 1):
			var o: int = _sep_head[(cx & (SEP_WRAP - 1)) * SEP_WRAP + (cy & (SEP_WRAP - 1))]
			while o >= 0:
				var next_o: int = _sep_next[o]   # read first: a push may move o into another cell's list
				if _sep_seen[o] != e:
					_sep_seen[o] = e
					var gap: float = er + foe_r[o]
					var ax: float = foe_x[e] - foe_x[o]
					var ay: float = foe_y[e] - foe_y[o]
					if absf(ax) < gap and absf(ay) < gap:
						var len: float = sqrt(ax * ax + ay * ay)
						if len == 0.0:
							len = 1.0
						if len < gap:
							var force: float = (gap - len) * push / len
							foe_x[e] += ax * force
							foe_y[e] += ay * force
							foe_x[o] -= ax * force
							foe_y[o] -= ay * force
							var k: int = _sep_key(foe_x[o], foe_y[o])
							if k != _sep_cell[o]:
								_sep_unlink(o)
								_sep_link(o, k)
				o = next_o
	if er > _sep_max_r:
		_sep_max_r = er
	_sep_link(e, _sep_key(foe_x[e], foe_y[e]))


## game.js runSeparateAll: the plain scan over every earlier foe in list order (for comparison with the grid).
func _separate_all(e: int) -> void:
	var er: float = foe_r[e]
	var push: float = rules.sep_push
	for o: int in e:
		if foe_gone[o] == 1 or not data.foes[foe_kind[o]].solid:
			continue
		var gap: float = er + foe_r[o]
		var ax: float = foe_x[e] - foe_x[o]
		var ay: float = foe_y[e] - foe_y[o]
		if absf(ax) >= gap or absf(ay) >= gap:
			continue
		var len: float = sqrt(ax * ax + ay * ay)
		if len == 0.0:
			len = 1.0
		if len < gap:
			var force: float = (gap - len) * push / len
			foe_x[e] += ax * force
			foe_y[e] += ay * force
			foe_x[o] -= ax * force
			foe_y[o] -= ay * force


func _sep_link(i: int, k: int) -> void:
	_sep_next[i] = _sep_head[k]
	_sep_head[k] = i
	_sep_cell[i] = k


func _sep_unlink(i: int) -> void:
	var k: int = _sep_cell[i]
	var j: int = _sep_head[k]
	if j == i:
		_sep_head[k] = _sep_next[i]
		return
	while j >= 0 and _sep_next[j] != i:
		j = _sep_next[j]
	if j >= 0:
		_sep_next[j] = _sep_next[i]


func _remove_foe_at(i: int) -> void:
	foe_kind.remove_at(i)
	foe_x.remove_at(i)
	foe_y.remove_at(i)
	foe_px.remove_at(i)
	foe_py.remove_at(i)
	foe_r.remove_at(i)
	foe_speed.remove_at(i)
	foe_dmg.remove_at(i)
	foe_hp.remove_at(i)
	foe_gone.remove_at(i)


## game.js runKeep(foes, runAlive): removed foes leave, the others keep their order.
func _drop_gone_foes() -> void:
	var n: int = foe_count()
	var w: int = 0
	for r: int in n:
		if foe_gone[r] == 1:
			continue
		if w != r:
			foe_kind[w] = foe_kind[r]
			foe_x[w] = foe_x[r]
			foe_y[w] = foe_y[r]
			foe_px[w] = foe_px[r]
			foe_py[w] = foe_py[r]
			foe_r[w] = foe_r[r]
			foe_speed[w] = foe_speed[r]
			foe_dmg[w] = foe_dmg[r]
			foe_hp[w] = foe_hp[r]
			foe_gone[w] = 0
		w += 1
	if w == n:
		return
	foe_kind.resize(w)
	foe_x.resize(w)
	foe_y.resize(w)
	foe_px.resize(w)
	foe_py.resize(w)
	foe_r.resize(w)
	foe_speed.resize(w)
	foe_dmg.resize(w)
	foe_hp.resize(w)
	foe_gone.resize(w)
