extends RefCounted
## A stand-in player for measuring the level-up pace (tests/levels and tools/xp_probe.gd). It walks toward the
## nearest qi or chest and away from foes close by, and at every hand takes the card that brings an awakening
## nearest: a union first, then levels for a weapon it holds (the highest first), the passive a held weapon is
## waiting on, a new weapon (one whose passive is held first), then passives, inscriptions and last boons. A
## shrine's, the climb's or a gift's hand: its first card. Reads the fight and calls only its input and choice API.


## The direction the hero walks this step (set_move).
static func steer(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	var mx: float = 0.0
	var my: float = 0.0
	var best: float = 600.0 * 600.0
	for o: Drop in f.drops:
		if o.type != "qi" and o.type != "chest":
			continue
		var dx: float = o.x - h.x
		var dy: float = o.y - h.y
		# A chest counts as twice as near as qi: a player goes for it.
		var d2: float = (dx * dx + dy * dy) * (0.25 if o.type == "chest" else 1.0)
		if d2 < best:
			best = d2
			mx = dx
			my = dy
	var ml: float = sqrt(mx * mx + my * my)
	if ml > 0.0:
		mx /= ml
		my /= ml
	else:
		# No qi near: a slow circle.
		var a: float = float(f.steps) / 300.0
		mx = DetMathV8.cos_v8(a)
		my = DetMathV8.sin_v8(a)
	for e: Foe in f.foes:
		if e.dead:
			continue
		var ex: float = h.x - e.x
		var ey: float = h.y - e.y
		var d: float = sqrt(ex * ex + ey * ey)
		if d > 0.0 and d < 130.0:
			var push: float = (130.0 - d) / 130.0 * 2.0
			mx += ex / d * push
			my += ey / d * push
	var l: float = sqrt(mx * mx + my * my)
	if l > 0.0:
		f.set_move(0, mx / l, my / l)
	else:
		f.set_move(0, 0.0, 0.0)


## Every choice waiting is dealt and answered with pick_index. tally (if given) counts the choices by kind.
static func answer(f: Fight, tally: Dictionary = {}) -> void:
	var h: FightHero = f.heroes[0]
	for k: int in 60:
		if h.hand.is_empty():
			if h.choices.is_empty():
				return
			var c: Dictionary = f.next_choice(0)
			var kind: String = str(c.get("kind", ""))
			var had: int = tally.get(kind, 0)
			tally[kind] = had + 1
		if h.hand.is_empty() or not f.pick(0, pick_index(f)):
			h.hand = []


## The card of the hand the bot takes.
static func pick_index(f: Fight) -> int:
	var h: FightHero = f.heroes[0]
	var best: int = 0
	var best_score: float = -1.0
	for i: int in h.hand.size():
		var s: float = score(h.armory, h.hand[i])
		if s > best_score:
			best_score = s
			best = i
	return best


static func score(a: Armory, card: Dictionary) -> float:
	var kind: String = str(card.get("kind", ""))
	var id: String = str(card.get("id", ""))
	match kind:
		"union":
			return 100.0
		"weapon":
			var def: Dictionary = a.data.arts[id]
			var lv: int = a.level(id)
			var held_passive: bool = def.has("awaken") and a.passives.has(str((def["awaken"] as Dictionary)["needs"]))
			if lv > 0:
				return 50.0 + float(lv) * 2.0 + (5.0 if held_passive else 0.0)
			return 30.0 + (10.0 if held_passive else 0.0)
		"passive":
			if a.level(id) == 0 and not a.waiting_on(id).is_empty():
				return 60.0
			return 15.0 if a.level(id) > 0 else 20.0
		"inscription":
			return 10.0
	return 0.0


## Whether every slot is filled and everything held is at its last level.
static func all_maxed(a: Armory) -> bool:
	for kind: String in ["weapon", "passive", "inscription"]:
		if a.slots_used(kind) < a.slot_cap(kind):
			return false
	for bag: Dictionary in [a.weapons, a.passives, a.inscriptions]:
		for id: Variant in bag:
			var def: Dictionary = a.data.arts[str(id)]
			var lv: int = bag[id]
			if lv < int(FightData.num(def, "max")):
				return false
	return true


## Whether every slot is filled.
static func all_full(a: Armory) -> bool:
	for kind: String in ["weapon", "passive", "inscription"]:
		if a.slots_used(kind) < a.slot_cap(kind):
			return false
	return true


## One run of the bot: the hero kept alive (its health topped up every step), up to secs seconds or the master's
## fall. Returns the level at 1, 3 and 5 minutes, when the master fell (-1: not), when every slot was full and
## every slot maxed (-1: never), the awakenings at 5:00 and at the end, the level at the end, the times it would
## have fallen, the level and time of each awakening, and the choices by kind (chests at 5:00 and in all).
static func run(seed32: int, stage_i: int, hero_i: int, secs: float, js_pace: bool = false) -> Dictionary:
	var f: Fight = Fight.new(seed32, stage_i, 0, [], [], hero_i)
	if js_pace:
		f.use_js_pace()
	f.account_arts(0, 10, PackedStringArray(), PackedStringArray())
	var l60: int = 0
	var l180: int = 0
	var l300: int = 0
	var awk300: int = 0
	var fell: float = -1.0
	var full: float = -1.0
	var maxed: float = -1.0
	var full_lv: int = 0
	var maxed_lv: int = 0
	var falls: int = 0
	var awk_at: PackedStringArray = PackedStringArray()
	var tally: Dictionary = {}
	var chests300: int = 0
	var h: FightHero = f.heroes[0]
	var n: int = int(secs * 60.0)
	for i: int in n:
		steer(f)
		f.step()
		answer(f, tally)
		if h.hp <= 0.0:
			falls += 1
		h.hp = h.stats.get_stat("max")
		var t: int = f.steps
		if t == 3600:
			l60 = h.level
		elif t == 10800:
			l180 = h.level
		elif t == 18000:
			l300 = h.level
			awk300 = h.armory.awake.size()
			chests300 = tally.get("chest", 0)
		if h.armory.awake.size() > awk_at.size():
			awk_at.append("L%d@%d" % [h.level, int(f.time())])
		if full < 0.0 and all_full(h.armory):
			full = f.time()
			full_lv = h.level
		if maxed < 0.0 and all_maxed(h.armory):
			maxed = f.time()
			maxed_lv = h.level
		if f.master_fell and fell < 0.0:
			fell = f.time()
		if f.result != "":
			break
	var chests: int = tally.get("chest", 0)
	if f.steps < 18000:
		chests300 = chests
		l300 = h.level
		awk300 = h.armory.awake.size()
	return {"l60": l60, "l180": l180, "l300": l300, "fell": fell, "full": full, "maxed": maxed, "awk300": awk300,
		"awk": h.armory.awake.size(), "level": h.level, "falls": falls, "steps": f.steps,
		"awk_at": ",".join(awk_at), "full_lv": full_lv, "maxed_lv": maxed_lv,
		"chests300": chests300, "chests": chests, "tally": str(tally).replace(" ", "")}


## The Ascent mode from a checkpoint (from floors behind it) with the bot, kept alive, for secs seconds: the level
## the climb starts at and the level at each floor cleared.
static func run_ascent(seed32: int, stage_i: int, hero_i: int, from: int, secs: float) -> Dictionary:
	var f: Fight = Fight.new(seed32, stage_i, 0, [], [], hero_i)
	f.account_arts(0, 10, PackedStringArray(), PackedStringArray())
	f.ascent_rules(true, 3.0, 0.0, false, false)
	f.ascent_mode(from)
	var h: FightHero = f.heroes[0]
	var start: int = h.level
	var at: PackedStringArray = PackedStringArray()
	var seen: int = f.asc.cleared
	var n: int = int(secs * 60.0)
	for i: int in n:
		steer(f)
		f.step()
		answer(f)
		h.hp = h.stats.get_stat("max")
		if f.asc.cleared > seen:
			seen = f.asc.cleared
			at.append("F%d:L%d@%d" % [seen, h.level, int(f.time())])
		if f.result != "":
			break
	return {"start": start, "floors": ",".join(at), "level": h.level, "awk": h.armory.awake.size()}
