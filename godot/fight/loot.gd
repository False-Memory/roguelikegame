class_name Loot
extends RefCounted
## Drops, pick-ups, XP and level-ups: what a kill leaves on the ground (Fight.drops), how heroes pick it up, the qi
## that fills a hero's XP toward the next level, the choices a level-up or a chest queues, and the loot of a win.
## The JavaScript original is in src/fight/game.js (kill, runRollDrops, runDrop, runPickups, runChestLoot,
## runCollect, runBossLoot, runSweepField, runLevelUp); the numbers and drop tables are in data/fight/loot.json.
##
## The fight has no account: gear, hero shards and manual pages are rolled with the JavaScript game's odds and
## recorded in Fight.loot as entries ({type: "gear", tier, luck, min}, {type: "shard", n, own}, {type: "page"}) for
## the account slice to turn into real items (makeItem, randomShardHero and nextPage are not ported, and draw
## nothing here). Jade and spirit stones go to Fight.jade and Fight.stones.
## Not here yet: the gear uniques (moon, ember, dragon, toad) wait for the gear slice; the Blood Moon is the flag
## Fight.moon (false until the events slice sets it); a thief's run for the pick-ups waits for its AI.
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
		drop(f, "qi", e.x, e.y, e.kind.qi * (_n(f, "moon_qi") if f.moon else 1.0), 0.0, 0.0, h)
	roll_drops(f, e, h)
	if e.elite:
		f.elites += 1
		f.jade += _n(f, "elite_jade")
	# Mercy bun (Tribulation 0): a hero under 40% health makes a kill drop a bun, at most once every 20 s.
	if f.peril == 0:
		var t: float = f.time()
		if t - f.mercy_t >= _n(f, "mercy_every"):
			for o: FightHero in f.heroes:
				if o.hp > 0.0 and o.hp < o.stats.get_stat("max") * _n(f, "mercy_hp"):
					f.mercy_t = t
					drop(f, "bun", e.x, e.y, 0.0, 0.0, 0.0, h)
					break


## The foe's drop table, each roll on its own: chance times (1 + luck), times 3 under the Blood Moon, times the
## world's loot tune for gear, chests, shards and pages; a certain roll stays certain unless the loot tune is below 1.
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
			drop(f, r.type, e.x, e.y, r.value, spread, r.min, h)


## Puts a drop on the ground around (x, y), within spread each way. value 0: the type's own (a pouch of 3 Jade, else
## 1). With drop_cap drops down, new qi is added to the last qi orb instead (returned) and nothing is drawn.
static func drop(f: Fight, type: String, x: float, y: float, value: float = 0.0, spread: float = 0.0,
		gear_min: float = 0.0, h: FightHero = null) -> Drop:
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
	var who: FightHero = h if h != null else f.heroes[0]
	if type == "gear":
		d.item = _gear(f, who, float(tier(f)), gear_min)
	elif type == "shard":
		d.item = {"type": "shard", "n": 1.0, "own": f.rng.next() < _n(f, "shard_own")}
	f.drops.append(d)
	return d


## The run's item tier: 1 + stage x 2 + Tribulation.
static func tier(f: Fight) -> int:
	return 1 + f.stage_index * 2 + f.peril


static func _gear(f: Fight, h: FightHero, t: float, rarity_min: float) -> Dictionary:
	return {"type": "gear", "tier": t, "luck": h.stats.get_stat("luck"), "min": rarity_min}


## Moves the drops each step (after the foes and weapons): one within pickup_at of its nearest living hero is picked
## up; inside that hero's pickup range, or pulled, it drifts toward them at drift units a second; qi left more than
## qi_far away is dropped. The pick-ups are applied after the list is filtered, so a talisman's kills drop new loot
## into the kept list.
static func collect(f: Fight) -> void:
	var n: int = f.drops.size()
	if n == 0:
		return
	var at: float = _n(f, "pickup_at")
	var step: float = _n(f, "drift") * f.dt
	var far: float = _n(f, "qi_far")
	# Reused lists (as the JavaScript game's runGot), emptied after use; with one hero, its place and pickup range
	# are read once a step.
	var got: Array[Drop] = f._got
	var by: Array[FightHero] = f._got_by
	var solo: bool = f.heroes.size() == 1
	var h: FightHero = f.heroes[0]
	var reach: float = h.stats.get_stat("pickup")
	var w: int = 0
	for i: int in n:
		var o: Drop = f.drops[i]
		if not solo:
			h = f.nearest_hero(o.x, o.y)
			reach = h.stats.get_stat("pickup")
		var ax: float = h.x - o.x
		var ay: float = h.y - o.y
		var d: float = sqrt(ax * ax + ay * ay)
		if d < at:
			got.append(o)
			by.append(h)
			continue
		if o.pull or d < reach:
			var s: float = minf(d, step)
			o.x += ax / d * s
			o.y += ay / d * s
		if d < far or o.type != "qi":
			f.drops[w] = o
			w += 1
	f.drops.resize(w)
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
			var mul: float = h.stats.get_stat("xp_mul")
			h.xp += o.value * (mul if mul != 0.0 else 1.0) * f.world.get_stat("qi")
		"gear", "shard":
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
			queue_choice(f, h, "chest")
			f._emit("chest", null, h)


## Spirit stones in one stone: 1 + floor(stage / 2 + Tribulation / 3).
static func stone_count(f: Fight) -> int:
	return 1 + int(floorf(f.stage_index / _n(f, "stone_stage") + f.peril / _n(f, "stone_peril")))


## A chest's goods without the free art: a gear piece (rarity 1 or better), 1 to 2 shards (more with Tribulation),
## and a page at chest_page times the loot tune.
static func chest_loot(f: Fight, h: FightHero) -> void:
	f.loot.append(_gear(f, h, float(tier(f)), _n(f, "chest_min")))
	var n: float = 1.0 + floorf(f.rng.next() * _n(f, "chest_shards_roll") + f.peril / _n(f, "chest_shards_peril"))
	var own: bool = f.rng.next() < _n(f, "shard_own")
	f.loot.append({"type": "shard", "n": n, "own": own})
	if f.rng.next() < _n(f, "chest_page") * f.world.get_stat("loot"):
		f.loot.append({"type": "page"})


## A level gained: goal up by goal_step, a small heal, and a choice queued.
static func level_up(f: Fight, h: FightHero) -> void:
	h.level += 1
	h.goal += _n(f, "goal_step")
	f.heal(h, _n(f, "level_heal"))
	queue_choice(f, h, "level")
	f._emit("levelup", null, h, float(h.level))


## Queues a choice of cards for hero h: kind "level" or "chest", with its title and kicker (what the HUD shows).
static func queue_choice(f: Fight, h: FightHero, kind: String) -> void:
	var all: Dictionary = f.data.loot["choices"]
	var c: Dictionary = all[kind]
	var kicker: String = str(c["kicker"]).replace("{level}", str(h.level))
	h.choices.append({"kind": kind, "title": str(c["title"]), "kicker": kicker})


## Once a step, after the pick-ups: a hero whose XP reached the goal gains one level.
static func check_levels(f: Fight) -> void:
	for h: FightHero in f.heroes:
		if h.xp >= h.goal:
			h.xp -= h.goal
			level_up(f, h)


## The master fell and the fight is won: the win's Jade, the master's loot, and the valuables still lying around.
static func win(f: Fight) -> void:
	f.jade += _n(f, "win_jade")
	boss_loot(f)
	sweep_field(f)


## The master's loot: 2 gear pieces a tier up (3 from Tribulation 3; rarity 2 or better, 3 from Tribulation 6),
## 5 + Tribulation shards of the hero played, 20 + 5 per Tribulation stones and a page.
static func boss_loot(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	var rarity_min: float = _n(f, "boss_min_high") if f.peril >= int(_n(f, "boss_min_peril")) else _n(f, "boss_min")
	var count: int = int(_n(f, "boss_items")) + (1 if f.peril >= int(_n(f, "boss_items_peril")) else 0)
	for i: int in count:
		f.loot.append(_gear(f, h, float(tier(f) + 1), rarity_min))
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
