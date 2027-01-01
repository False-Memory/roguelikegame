class_name Loot
extends RefCounted
## Drops, pick-ups, XP and level-ups: what a kill leaves on the ground (Fight.drops), how heroes pick it up, the qi
## that fills a hero's XP toward the next level, the choices a level-up or a chest queues, and the loot of a win.
## The JavaScript original is in src/fight/game.js (kill, runRollDrops, runDrop, runPickups, runChestLoot,
## runCollect, runBossLoot, runSweepField, runLevelUp); the numbers and drop tables are in data/fight/loot.json.
##
## The fight has no account: hero shards and manual pages are rolled with the JavaScript game's odds and recorded in
## Fight.loot as entries ({type: "shard", n, own}, {type: "page"}) for the account to make real (randomShardHero and
## nextPage draw nothing here). Gear is not found in a run any more (the owner, 21 December 2026): what was a gear
## drop is a merit seal, with the same odds and the same draws, recorded as {type: "merit", n}; the run's gear is
## rolled from its merit when it is banked (account/run_bank.gd merit). Jade and spirit stones go to Fight.jade and
## Fight.stones.
## The Blood Moon (Fight.moon, set by StageEvents) doubles qi and triples drop odds; the Jade Thief's hoard is his drop
## table. Not here yet: the gear uniques (moon, ember, dragon, toad) wait for the gear slice.
## More than one hero: a drop drifts toward and is picked up by the nearest living hero (for one hero, the
## JavaScript game's rule); each hero has its own XP, level, goal, pickup range and queue of choices.


static func _n(f: Fight, key: String) -> float:
	return FightData.num(f.data.loot, key)


## A foe falls (Fight._kill, before the kill hooks): the kill's Jade, then, unless a master, its qi, its drop
## table, an elite's Jade and the mercy bun. by: the hero whose hit killed it (null: the first hero's luck counts).
static func on_kill(f: Fight, e: Foe, by: FightHero) -> void:
	if f.kills % int(_n(f, "kill_jade_every")) == 1 or e.kind.jade:
		f.jade += 1.0
	if e.boss:
		return
	var h: FightHero = by if by != null else f.heroes[0]
	if e.kind.qi != 0.0:
		drop(f, "qi", e.x, e.y, e.kind.qi * (_n(f, "moon_qi") if f.moon else 1.0))
	roll_drops(f, e, h)
	if e.elite:
		f.elites += 1
		f.jade += _n(f, "elite_jade")
	# A rival duelist counts as one whenever he falls (also after the master or a guardian came), elite or not.
	if e.kind.ai_id == FightData.Ai.RIVAL and not e.echo:
		f.rivals += 1
		if e.elite:
			f.rival_elites += 1
	# Mercy bun (Tribulation 0): a hero under 40% health makes a kill drop a bun, at most once every 20 s.
	if f.peril == 0:
		var t: float = f.time()
		if t - f.mercy_t >= _n(f, "mercy_every"):
			for o: FightHero in f.heroes:
				if o.hp > 0.0 and o.hp < o.stats.get_stat("max") * _n(f, "mercy_hp"):
					f.mercy_t = t
					drop(f, "bun", e.x, e.y)
					break


## The foe's drop table, each roll on its own: chance times (1 + luck), times 3 under the Blood Moon, times the
## world's loot tune for merit seals, chests, shards and pages; a certain roll stays certain unless the loot tune is below 1.
static func roll_drops(f: Fight, e: Foe, h: FightHero) -> void:
	var table: Array = f.data.drop_tables.get(e.loot, [])
	if table.is_empty():
		return
	var luck: float = 1.0 + maxf(0.0, h.stats.get_stat("luck"))
	var frenzy: float = _n(f, "moon_odds") if f.moon else 1.0
	var tune: float = f.world.get_stat("loot")
	var spread: float = _n(f, "thief_spread") if e.loot == "thief" else _n(f, "spread")
	for v: Variant in table:
		var r: FightData.LootRoll = v
		var k: float = tune if r.loot_kind else 1.0
		var odds: float = minf(1.0, k) if r.chance >= 1.0 else r.chance * luck * frenzy * k
		if f.rng.next() < odds:
			drop(f, r.type, e.x, e.y, r.value, spread)


## Puts a drop on the ground around (x, y), within spread each way. value 0: the type's own (a pouch of 3 Jade, else
## 1). With drop_cap drops down, new qi is added to the last qi orb instead (returned) and nothing is drawn.
static func drop(f: Fight, type: String, x: float, y: float, value: float = 0.0, spread: float = 0.0) -> Drop:
	if type == "qi" and f.drops.size() >= int(_n(f, "drop_cap")):
		for i: int in range(f.drops.size() - 1, -1, -1):
			var orb: Drop = f.drops[i]
			if orb.type == "qi":
				orb.value += value
				return orb
	var d: Drop = Drop.new()
	d.type = type
	d.x = x + (f.rng.next() - 0.5) * spread * 2.0
	d.y = y + (f.rng.next() - 0.5) * spread * 2.0
	if value != 0.0 and not is_nan(value):
		d.value = value
	else:
		d.value = _n(f, "pouch") if type == "jade" else _n(f, "value")
	if type == "merit":
		d.item = {"type": "merit", "n": _n(f, "merit_seal")}
	elif type == "shard":
		d.item = {"type": "shard", "n": 1.0, "own": f.rng.next() < _n(f, "shard_own")}
	f.drops.append(d)
	return d


## Moves the drops each step (after the foes and weapons): one within pickup_at of its nearest living hero is picked
## up; inside that hero's pickup range, or pulled, it drifts toward them at drift units a second; qi left more than
## qi_far away is dropped. The pick-ups are applied after the list is filtered, so a talisman's kills drop new loot
## into the kept list.
static func collect(f: Fight) -> void:
	var drops: Array[Drop] = f.drops
	var n: int = drops.size()
	if n == 0:
		return
	var at: float = _n(f, "pickup_at")
	var at2: float = at * at
	var step: float = _n(f, "drift") * f.dt
	var far: float = _n(f, "qi_far")
	var far2: float = far * far
	# Reused lists (as the JavaScript game's runGot), emptied after use; with one hero, its place and pickup range
	# are read once a step.
	var got: Array[Drop] = f._got
	var by: Array[FightHero] = f._got_by
	var heroes: Array[FightHero] = f.heroes
	var hcount: int = heroes.size()
	var w: int = 0
	if hcount == 1:
		var h: FightHero = heroes[0]
		var hx: float = h.x
		var hy: float = h.y
		var reach: float = h.stats.pickup
		var reach2: float = reach * reach
		var check2: float = maxf(at2, reach2)
		for i: int in n:
			var o: Drop = drops[i]
			var ax: float = hx - o.x
			var ay: float = hy - o.y
			var d2: float = ax * ax + ay * ay
			if d2 < check2 or o.pull:
				var d: float = sqrt(d2)
				if d < at:
					got.append(o)
					by.append(h)
					continue
				if o.pull or d < reach:
					var s: float = minf(d, step)
					o.x += ax / d * s
					o.y += ay / d * s
				if d < far or o.type != "qi":
					drops[w] = o
					w += 1
			else:
				if d2 < far2 or o.type != "qi":
					drops[w] = o
					w += 1
	else:
		# Hoist living heroes' positions and pickup ranges once per step (co-op has <= 4 heroes).
		var live_h: Array[FightHero] = []
		var live_x: PackedFloat64Array = PackedFloat64Array()
		var live_y: PackedFloat64Array = PackedFloat64Array()
		var live_r: PackedFloat64Array = PackedFloat64Array()
		var live_c2: PackedFloat64Array = PackedFloat64Array()
		for k: int in hcount:
			var m: FightHero = heroes[k]
			if m.hp > 0.0:
				live_h.append(m)
				live_x.append(m.x)
				live_y.append(m.y)
				var rr: float = m.stats.pickup
				live_r.append(rr)
				live_c2.append(maxf(at2, rr * rr))
		var ln: int = live_h.size()
		var h0: FightHero = heroes[0]
		var r0: float = h0.stats.pickup
		for i: int in n:
			var o: Drop = drops[i]
			var ox: float = o.x
			var oy: float = o.y
			var h: FightHero = h0
			var reach: float = r0
			var check2: float = maxf(at2, r0 * r0)
			var ax: float = h0.x - ox
			var ay: float = h0.y - oy
			var d2: float = ax * ax + ay * ay
			if ln > 0:
				var best: float = INF
				for k: int in ln:
					var mx: float = live_x[k] - ox
					var my: float = live_y[k] - oy
					var md: float = mx * mx + my * my
					if md < best:
						best = md
						ax = mx
						ay = my
						h = live_h[k]
						reach = live_r[k]
						check2 = live_c2[k]
				d2 = best
			if d2 < check2 or o.pull:
				var d: float = sqrt(d2)
				if d < at:
					got.append(o)
					by.append(h)
					continue
				if o.pull or d < reach:
					var s: float = minf(d, step)
					o.x = ox + ax / d * s
					o.y = oy + ay / d * s
				if d < far or o.type != "qi":
					drops[w] = o
					w += 1
			else:
				if d2 < far2 or o.type != "qi":
					drops[w] = o
					w += 1
	drops.resize(w)
	var g: int = got.size()
	for j: int in g:
		pick(f, by[j], got[j])
		f._emit("pickup", null, by[j], got[j].value, got[j].type)
	got.clear()
	by.clear()


## What picking up o does for hero h.
static func pick(f: Fight, h: FightHero, o: Drop) -> void:
	match o.type:
		"qi":
			if f.coop != null:
				_share_qi(f, o.value)
				return
			var mul: float = h.stats.get_stat("xp_mul")
			h.xp += o.value * (mul if mul != 0.0 else 1.0) * f.world.get_stat("qi")
		"merit", "shard":
			f.loot.append(o.item.duplicate())
		"page":
			# The account decides which manual (nextPage); a page picked up from the ground when every manual is
			# complete is 5 Jade there (a chest's or the master's page is then nothing), so it is marked.
			f.loot.append({"type": "page", "ground": true})
		"jade":
			f.jade += o.value
		"stone":
			f.stones += stone_count(f)
		"bun":
			f.heal(h, _n(f, "bun_heal"))
		"vortex":
			for d: Drop in f.drops:
				if f.data.valuable.has(d.type):
					d.pull = true
		"talisman":
			# Strikes every foe in the fixed view around the hero (a foe its kills add is struck too, as in the
			# JavaScript game's loop over the live list).
			var dmg: float = _n(f, "talisman") + h.stats.get_stat("damage") * _n(f, "talisman_damage")
			var hw: float = f.view_w() / 2.0
			var hh: float = f.view_h() / 2.0
			var i: int = 0
			while i < f.foes.size():
				var e: Foe = f.foes[i]
				if absf(e.x - h.x) < hw and absf(e.y - h.y) < hh:
					f.deal(e, dmg, "item", h.seat, -1, false)
				i += 1
		"chest":
			chest_loot(f, h)
			if f.coop != null:
				# A party opens a chest together.
				for m: FightHero in f.heroes:
					if m != h and not f.coop.mates[m.seat].gone:
						queue_choice(f, m, "chest")
			queue_choice(f, h, "chest")
			f._emit("chest", null, h)


## A party shares its qi: every hero gets all of it, at the party's average gain, so the players level up together
## and the fight stops for everybody's cards at once instead of once for each.
static func _share_qi(f: Fight, value: float) -> void:
	var sum: float = 0.0
	var n: int = 0
	for h: FightHero in f.heroes:
		if not f.coop.mates[h.seat].gone:
			var mul: float = h.stats.get_stat("xp_mul")
			sum += mul if mul != 0.0 else 1.0
			n += 1
	if n == 0:
		return
	var got: float = value * (sum / float(n)) * f.world.get_stat("qi")
	for h: FightHero in f.heroes:
		if not f.coop.mates[h.seat].gone:
			h.xp += got


## Spirit stones in one stone: 1 + floor(stage / 2 + Tribulation / 3).
static func stone_count(f: Fight) -> int:
	return 1 + int(floorf(f.stage_index / _n(f, "stone_stage") + f.peril / _n(f, "stone_peril")))


## A chest's goods without the free art: 1 to 2 shards (more with Tribulation) and a page at chest_page times the
## loot tune (the gear piece it gave is the elite's merit now, counted when the run is banked).
static func chest_loot(f: Fight, _h: FightHero) -> void:
	var n: float = 1.0 + floorf(f.rng.next() * _n(f, "chest_shards_roll") + f.peril / _n(f, "chest_shards_peril"))
	var own: bool = f.rng.next() < _n(f, "shard_own")
	f.loot.append({"type": "shard", "n": n, "own": own})
	if f.rng.next() < _n(f, "chest_page") * f.world.get_stat("loot"):
		f.loot.append({"type": "page"})


## A level gained: the next goal (goal_at), a small heal, and a choice queued.
static func level_up(f: Fight, h: FightHero) -> void:
	h.level += 1
	h.goal = goal_for(f, h)
	f.heal(h, _n(f, "level_heal"))
	queue_choice(f, h, "level")
	f._emit("levelup", null, h, float(h.level))


## The qi a hero at this level needs for the next one. The JavaScript game's line (use_js_pace, or the curve off):
## goal + goal_step x (level - 1), 5 more for every level. A paced stage (data/fight/loot.json level_curve):
## floor((base + step x (level - 1)) x growth^(level - 1) x wall^(level - wall_from + 1)), the wall only from level
## wall_from on (the steep climb past level 20); the powers taken by repeated products so that every build gets the
## same bits. In the endless modes (endless_plateau: a stage from plateau_stage on, or the Ascent mode) the jump into
## wall_from stays and the climb past it is flat: each level after wall_from costs as much more than the last as
## wall_from cost more than the level before it (the owner, 22 December 2026).
## A party's levels need more (Coop.goal).
static func goal_at(f: Fight, level: int) -> float:
	var g: float = _goal_alone(f, level)
	return g if f.coop == null else floorf(g * f.coop.goal)


static func _goal_alone(f: Fight, level: int) -> float:
	var c: Dictionary = f.data.loot.get("level_curve", {})
	if not f.paced or FightData.num(c, "on") <= 0.0:
		return _n(f, "goal") + _n(f, "goal_step") * float(maxi(1, level) - 1)
	var wf: int = int(FightData.num(c, "wall_from"))
	if wf > 1 and level > wf and endless_plateau(f):
		var top: float = _curve_goal(c, wf)
		return top + (top - _curve_goal(c, wf - 1)) * float(level - wf)
	return _curve_goal(c, level)


## The qi hero h needs for its next level: goal_at, and in the endless modes (endless_plateau) times
## level_curve left_mul[upgrades left] once the hero has left_last upgrades or fewer left (Armory.upgrades_left; the
## owner, 22 December 2026: every weapon and passive can be maxed in an endless run, but the last 2 or 3 upgrades
## take a lot of effort and anything past them is difficult). Worked out again after every card taken (refresh_goal).
static func goal_for(f: Fight, h: FightHero) -> float:
	var g: float = goal_at(f, h.level)
	var left: int = last_left(f, h)
	if left < 0:
		return g
	var muls: Array = (f.data.loot.get("level_curve", {}) as Dictionary).get("left_mul", [])
	if left < muls.size():
		var m: float = muls[left]
		return floorf(g * m)
	return g


## The upgrades hero h has left when the endless modes' last-upgrades rule is on for it and it has left_last or
## fewer (Armory.upgrades_left); -1 otherwise.
static func last_left(f: Fight, h: FightHero) -> int:
	var c: Dictionary = f.data.loot.get("level_curve", {})
	if not f.paced or FightData.num(c, "on") <= 0.0 or FightData.num(c, "left_on") <= 0.0 or not endless_plateau(f) or h.armory == null:
		return -1
	var picks: Dictionary = c.get("left_picks", {})
	var left: int = h.armory.upgrades_left(picks)
	return left if left <= int(FightData.num(c, "left_last")) else -1


## Whether a chest of hero h offers boons only: the endless modes' last upgrades come from levels alone.
static func chest_filler(f: Fight, h: FightHero) -> bool:
	return last_left(f, h) >= 0


## The goal again after the hero's cards changed (a card taken; a level's goal was set before its card).
static func refresh_goal(f: Fight, h: FightHero) -> void:
	if endless_plateau(f) and f.paced:
		h.goal = goal_for(f, h)


## Whether the level curve is flat past its wall in this fight (level_curve endless_plateau): an endless stage
## (stage_index from plateau_stage on, the stages past the sixth) or the Ascent mode.
static func endless_plateau(f: Fight) -> bool:
	var c: Dictionary = f.data.loot.get("level_curve", {})
	if FightData.num(c, "endless_plateau") <= 0.0:
		return false
	return f.stage_index >= int(FightData.num(c, "plateau_stage")) or (f.asc != null and f.asc.mode)


## The paced curve itself at this level: floor((base + step x (level - 1)) x growth^(level - 1) x wall^w).
static func _curve_goal(c: Dictionary, level: int) -> float:
	var lv: float = float(maxi(1, level) - 1)
	var g: float = FightData.num(c, "growth")
	var m: float = 1.0
	for i: int in maxi(1, level) - 1:
		m *= g
	var wf: int = int(FightData.num(c, "wall_from"))
	if wf > 0:
		var w: float = FightData.num(c, "wall")
		for i: int in maxi(0, level - wf + 1):
			m *= w
	return floorf((FightData.num(c, "base") + FightData.num(c, "step") * lv) * m)


## Queues a choice of cards for hero h: kind "level" or "chest", with its title and kicker (what the HUD shows).
static func queue_choice(f: Fight, h: FightHero, kind: String) -> void:
	var all: Dictionary = f.data.loot["choices"]
	var c: Dictionary = all[kind]
	var kicker: String = str(c["kicker"]).replace("{level}", str(h.level))
	h.choices.append({"kind": kind, "title": str(c["title"]), "kicker": kicker})


## Once a step, after the pick-ups: a hero whose XP reached the goal gains one level.
static func check_levels(f: Fight) -> void:
	for h: FightHero in f.heroes:
		if h.xp >= h.goal and (f.coop == null or not f.coop.mates[h.seat].gone):
			h.xp -= h.goal
			level_up(f, h)


## The master fell and the fight is won: the win's Jade, the master's loot, and the valuables still lying around.
static func win(f: Fight) -> void:
	f.jade += _n(f, "win_jade")
	boss_loot(f)
	sweep_field(f)


## The master's loot: 5 + Tribulation shards of the hero played, 20 + 5 per Tribulation stones and a page (the gear
## pieces it gave are the master's merit now, counted when the run is banked).
static func boss_loot(f: Fight) -> void:
	f.loot.append({"type": "shard", "n": _n(f, "boss_shards") + f.peril, "own": true})
	f.stones += int(_n(f, "boss_stones")) + f.peril * int(_n(f, "boss_stones_peril"))
	f.loot.append({"type": "page"})


## After a win the valuables on the field are gathered (a chest gives its goods but no art); qi, buns, vortices and
## talismans are left. Then the field is empty.
static func sweep_field(f: Fight) -> void:
	for o: Drop in f.drops:
		var h: FightHero = f.nearest_hero(o.x, o.y)
		if o.type == "chest":
			chest_loot(f, h)
		elif f.data.swept.has(o.type):
			pick(f, h, o)
	f.drops.clear()


## The awakened Jade Bell and Heavenly Tribulation: qi orbs within r of the hero each way are pulled to them.
static func pull_qi(f: Fight, h: FightHero, r: float) -> void:
	for o: Drop in f.drops:
		if o.type == "qi" and absf(o.x - h.x) < r and absf(o.y - h.y) < r:
			o.pull = true
