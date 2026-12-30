class_name RunBank
extends RefCounted
## A finished run into the account (game.js end, runBank and runTrack, then the 'end' listeners of ranks.js,
## saves.js and arts.js), in the JavaScript game's order (inventory account.md, D4). The fight knows no account:
## it hands over a run summary (summary()), and its loot entries become items, shards and pages here, drawn from
## ctx.rng with the JavaScript game's makeItem, randomShardHero and nextPage, before anything is credited.
##
## The run summary (a Dictionary):
##   hero, stage, peril        who played where (ints)
##   won                       whether the master fell
##   time                      seconds played (float)
##   kills, elites, events     counts of the run
##   jade                      the run's Jade before the reward's multipliers (the win's 40 included)
##   stones                    spirit stones found (the master's included)
##   loot                      the fight's loot entries ({type: gear|shard|page, ...})
##   level                     the hero's level in the run
##   awakens, unions           weapons awakened and unions forged
##   seen                      ids the codex learns ("fus:", "awk:" for unions and awakenings)
##   jade_find, hero_xp_mul    the built hero's Jade find and hero XP factor
##   toad                      the Golden Toad legendary is worn
##   rank_start                the account's rank when the run began
##   tune                      the run-wide tunes the ranks and the Vows set at the start (Ranks.fresh_tune keys)
##   vows                      the Vows in force ({} or {deg, list, pts}: Vows.apply_start)
##   master_fell               the master fell (vows.js 'bossdown' raises the Vows' reward factors to the win's);
##                             missing: the same as won
##   sealed                    (only when the Ascent began) the trial as the master fell: {kills, elites, jade, time,
##                             loot_n (how many loot entries were found by then)};
##                             Renown, Jade and hero experience are paid from it (game.js runBank, jadeReward)
##   ascent                    (only when the climb began) {cleared, at, descended, pay: [[floor, bonus_jade,
##                             bonus_fame] per floor cleared], jade_find, hero_xp_mul (the hero's at the summit)};
##                             the purse is paid from it (ascent.js 'bank'); in the Ascent mode also mode: true and
##                             from (the checkpoint's floors), and stage is the look climbed
##   mode                      "ascent" for the Ascent mode (AscentMode): no trial, so no win, no Tribulation and no
##                             master; the run's own kills, time and Jade pay as a run that was not won, and the purse
##                             pays its shares of AscentMode.trial() as a won trial would; ascent.best[stage] keeps
##                             the highest floor cleared (the checkpoints)


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _b(key: String) -> float:
	return AccountContent.num(_c().bank, key)


static func _n(d: Dictionary, key: String) -> float:
	return AccountNum.f(d.get(key, null))


static func _i(d: Dictionary, key: String, fallback: int = 0) -> int:
	return int(AccountNum.f(d[key])) if AccountNum.is_num(d.get(key, null)) else fallback


static func _t(d: Dictionary, key: String) -> bool:
	return AccountNum.truthy(d.get(key, null))


## What merit (RunBank.merit) reads of a run result, in one place: {mode, stage_n, tribulation, seals, master,
## stage, floors, guardians, floor_bosses, skipped}. mode: the separate Ascent mode (run.mode "ascent"); stage_n: the stage by
## number; stage: the kills on the stage ({grunts, elites, rivals, secs}; empty in the Ascent mode); floors: one such
## Dictionary per Ascent floor played; guardians: the floor guardians felled; skipped: the floors below the checkpoint
## a climb started from, credited once a floor is cleared this run; seals: the merit seals picked up.
## The fields read (summary()): stage_number, tribulation, kills_grunts (rival duelists included: f.rivals are taken
## out), kills_elites, rivals, run_seconds, master_fell and, in the Ascent mode, ascent_from, ascent_floors_cleared
## and ascent_floors [{floor, guardian_down, seconds, boss}] (floor_bosses: the bosses of checkpoint floors felled, boss
## true; guardians: the other floors cleared). The result gives no kills per floor, so a climb's kills are
## shared over its floors by their seconds. A result without those fields (older summaries; a climb on from a
## stage's trial, which reads its stage from sealed and shares the rest evenly over its floors) falls back on stage,
## peril, kills, elites and time.
static func merit_input(run: Dictionary) -> Dictionary:
	var mode: bool = str(run.get("mode", "")) == "ascent"
	var rivals: float = JsNum.math_max(0.0, _n(run, "rivals"))
	var elites: float = JsNum.math_max(0.0, _n(run, "kills_elites") if run.has("kills_elites") else _n(run, "elites"))
	var grunts: float = JsNum.math_max(0.0, _n(run, "kills_grunts") - rivals) if run.has("kills_grunts") \
			else JsNum.math_max(0.0, _n(run, "kills") - elites - rivals)
	var secs: float = JsNum.math_max(0.0, _n(run, "run_seconds") if run.has("run_seconds") else _n(run, "time"))
	var seals: float = 0.0
	for e: Variant in run.get("loot", []):
		if e is Dictionary and str((e as Dictionary).get("type", "")) == "merit":
			seals += JsNum.math_max(0.0, _n(e as Dictionary, "n"))
	var out: Dictionary = {"mode": mode,
		"stage_n": JsNum.math_max(1.0, JsNum.math_floor(_n(run, "stage_number"))) if run.has("stage_number") else float(_i(run, "stage")) + 1.0,
		"tribulation": JsNum.math_max(0.0, _n(run, "tribulation")) if run.has("tribulation") else float(_i(run, "peril")),
		"seals": seals, "master": _t(run, "master_fell") if run.has("master_fell") else _t(run, "won"),
		"stage": {}, "floors": [], "guardians": 0.0, "floor_bosses": 0.0, "skipped": 0.0}
	var whole: Dictionary = {"grunts": grunts, "elites": elites, "rivals": rivals, "secs": secs}
	if mode:
		out["master"] = false
		var played: Array = []
		var total: float = 0.0
		var guardians: float = 0.0
		var bosses: float = 0.0
		for v: Variant in run.get("ascent_floors", []):
			if v is Dictionary:
				var t: float = JsNum.math_max(0.0, _n(v as Dictionary, "seconds"))
				played.append(t)
				total += t
				if _t(v as Dictionary, "guardian_down"):
					if _t(v as Dictionary, "boss"):
						bosses += 1.0
					else:
						guardians += 1.0
		var floors: Array = []
		for t: Variant in played:
			var share: float = AccountNum.f(t) / total if total > 0.0 else 1.0 / float(played.size())
			floors.append({"grunts": grunts * share, "elites": elites * share, "rivals": rivals * share, "secs": AccountNum.f(t)})
		out["floors"] = floors
		out["guardians"] = guardians
		out["floor_bosses"] = bosses
		if _n(run, "ascent_floors_cleared") > 0.0:
			out["skipped"] = JsNum.math_max(0.0, JsNum.math_floor(_n(run, "ascent_from")))
		return out
	if not (run.get("ascent", null) is Dictionary):
		out["stage"] = whole
		return out
	# A climb on from a stage's trial: the stage up to the trial sealed, the rest shared evenly over the floors.
	var sealed: Dictionary = AccountNum.meta_obj(run.get("sealed", null))
	var s_rivals: float = JsNum.math_max(0.0, _n(sealed, "rivals"))
	var s_elites: float = JsNum.math_max(0.0, _n(sealed, "elites"))
	var on_stage: Dictionary = {"grunts": JsNum.math_max(0.0, _n(sealed, "kills") - s_elites - s_rivals), "elites": s_elites,
		"rivals": s_rivals, "secs": JsNum.math_max(0.0, _n(sealed, "time"))}
	out["stage"] = on_stage
	var asc: Dictionary = run["ascent"]
	var cleared: float = JsNum.math_floor(JsNum.math_max(0.0, _n(asc, "cleared")))
	var n: float = cleared + (0.0 if _t(asc, "descended") else 1.0)
	var every: float = JsNum.math_max(1.0, AccountContent.num(_c().gear2["merit"] as Dictionary, "floor_boss_every"))
	out["guardians"] = JsNum.math_floor(cleared / every)
	var list: Array = []
	for i: int in int(n):
		var fl: Dictionary = {}
		for key: String in ["grunts", "elites", "rivals", "secs"]:
			fl[key] = JsNum.math_max(0.0, AccountNum.f(whole[key]) - AccountNum.f(on_stage[key])) / n
		list.append(fl)
	out["floors"] = list
	return out


## Kill points worth over secs seconds on one stage or floor ({grunts, elites, rivals, secs}: merit_input): grunts x
## grunt + elites x elite + rivals x rival (a rival duelist is neither a grunt nor an elite), times the time factor
## the average of each kill's 1 + time_growth x the minute it fell, at most time_cap: 1 + time_growth x minutes / 2 up
## to the minute the cap is reached, then time_cap - (time_cap - 1)^2 / (2 x time_growth x minutes).
static func _kill_worth(md: Dictionary, k: Dictionary) -> float:
	var raw: float = AccountNum.f(k["grunts"]) * AccountContent.num(md, "grunt") + AccountNum.f(k["elites"]) * AccountContent.num(md, "elite") \
			+ AccountNum.f(k["rivals"]) * AccountContent.num(md, "rival")
	return raw * time_factor(md, AccountNum.f(k["secs"]) / 60.0)


## The average time factor of the kills over m minutes (merit time_growth, time_cap; _kill_worth).
static func time_factor(md: Dictionary, m: float) -> float:
	var g: float = AccountContent.num(md, "time_growth")
	var top: float = AccountContent.num(md, "time_cap")
	if not (g > 0.0) or m * g <= top - 1.0:
		return 1.0 + g * m / 2.0
	return top - (top - 1.0) * (top - 1.0) / (2.0 * g * m)


## Kill points raw filling a cap of cap: in full up to knee x cap, then at slow, never past cap.
static func _fill(md: Dictionary, raw: float, cap: float) -> float:
	var knee: float = AccountContent.num(md, "knee") * cap
	if raw <= knee:
		return raw
	return JsNum.math_min(cap, knee + AccountContent.num(md, "slow") * (raw - knee))


## How many merit thresholds points reaches (at least 1).
static func _merit_level(md: Dictionary, points: float) -> float:
	var level: float = 0.0
	for t: Variant in md["levels"]:
		if points >= AccountNum.f(t):
			level += 1.0
	return JsNum.math_max(1.0, level)


## How many items points of merit at level level roll: the level's own (merit items), and one more for each of merit
## parts reached: shares of the way from its threshold to the next one. The last level is as wide as the one before.
static func _item_count(md: Dictionary, level: float, points: float) -> float:
	var levels: Array = md["levels"]
	var i: int = int(level) - 1
	var from: float = AccountNum.f(levels[i])
	var wide: float = AccountNum.f(levels[i + 1]) - from if i + 1 < levels.size() else from - AccountNum.f(levels[i - 1])
	var n: float = AccountNum.f((md["items"] as Array)[i])
	for p: Variant in md["parts"]:
		if points >= from + AccountNum.f(p) * wide:
			n += 1.0
	return n


## What Tribulation tribulation and vow_points points of vows sworn multiply a run's merit by (gear.json merit peril,
## vow: shares, added together).
static func merit_factor(tribulation: float, vow_points: float) -> float:
	var md: Dictionary = _c().gear2["merit"]
	return 1.0 + tribulation * AccountContent.num(md, "peril") + JsNum.math_max(0.0, vow_points) * AccountContent.num(md, "vow")


## The run's merit and what it rolls (the owner, 21 December 2026; data/account/gear.json merit about): {points,
## level, items, tier, boss, kills, floors}. kills: the merit of the kills (stage and floors, each filled against its
## cap, before the difficulty's factor); floors: the floors played this run. Seals count in full, outside the caps (on a stage or a floor alike).
## The Ascent mode's tier and cap growth follow the highest stage open (AccountProgress.top_stage), not the look climbed.
static func merit(acc: Dictionary, run: Dictionary) -> Dictionary:
	var md: Dictionary = _c().gear2["merit"]
	var inp: Dictionary = merit_input(run)
	var mode: bool = inp["mode"]
	var stage_n: float = float(AccountProgress.top_stage(acc) + 1) if mode else AccountNum.f(inp["stage_n"])
	var grow: float = 1.0 + AccountContent.num(md, "cap_growth") * (stage_n - 1.0)
	var cap: float = AccountContent.num(md, "cap_per_s") * _c().stage_secs * grow
	var floor_cap: float = AccountContent.num(md, "floor_cap_per_s") * _c().floor_secs * grow
	var on_stage: Dictionary = inp["stage"]
	var kills: float = 0.0 if on_stage.is_empty() else _fill(md, _kill_worth(md, on_stage), cap)
	var floors: Array = inp["floors"]
	for fl: Variant in floors:
		kills += _fill(md, _kill_worth(md, fl as Dictionary), floor_cap)
	var boss: bool = inp["master"]
	var guardians: float = AccountNum.f(inp["guardians"])
	var floor_bosses: float = AccountNum.f(inp["floor_bosses"])
	var points: float = kills + AccountNum.f(inp["seals"]) * AccountContent.num(md, "seal")
	points += AccountNum.f(inp["skipped"]) * AccountContent.num(md, "skip_credit") * AccountContent.num(md, "floor_boss") * floor_cap
	var factor: float = merit_factor(AccountNum.f(inp["tribulation"]), _n(AccountNum.meta_obj(run.get("vows", null)), "pts"))
	var before: float = _merit_level(md, points * factor)
	points += (AccountContent.num(md, "boss") * cap if boss else 0.0) + guardians * AccountContent.num(md, "floor_boss") * floor_cap \
			+ floor_bosses * AccountContent.num(md, "floor_master") * floor_cap
	points *= factor
	var level: float = _merit_level(md, points)
	var any_boss: bool = boss or guardians > 0.0 or floor_bosses > 0.0
	if any_boss and level <= before:
		level = JsNum.math_min(float((md["levels"] as Array).size()), before + 1.0)
	var n: float = 0.0
	if points >= AccountContent.num(md, "min"):
		n = _item_count(md, level, points)
	var tier: float = AccountGear.best_tier(acc) if mode or run.get("ascent", null) is Dictionary else AccountGear.stage_tier(stage_n)
	return {"points": points, "level": level, "items": n, "tier": tier, "boss": any_boss, "kills": kills,
		"floors": float(floors.size())}


## What a run starts from on the account's side (game.js start: buildHero, the run tunes reset, then ranks.js
## 'prestart' and 'start'): {p: the built hero, with the Vows' changes, tune: the run tunes, rank_start: the
## rank, ward: whether the hero starts with a ward up (Fight.start_ward), vows: the Vows in force (Vows.apply_start:
## {} or {deg, list, pts}), ascent: the rank perks the Ascent reads ({open, gifts, rest_heal, start_gift, life})}.
## The fight is made from p (HeroBuild.fight_mods), the tunes as world changes (world_mods), the Vows' degrees
## (Fight.set_vows) and the Ascent's perks (Fight.ascent_rules); the bank reads the rest back from summary().
## ascent_from: the Ascent mode from that checkpoint (AscentMode; stage is the look), or -1 for a stage run, which
## no longer offers the Ascent when its master falls (the owner, 21 December 2026: the Ascent is its own mode).
## swear false: no Vows (co-op).
static func start(acc: Dictionary, hero: int, stage: int, ascent_from: int = -1, swear: bool = true) -> Dictionary:
	# The Vows in force are picked once, on the hero built whole (what the Courtyard shows for this hero), and the
	# hero is built again without the pillars their peak vows leave out. Under Sealed Meridians the chart gives
	# nothing for the run: no stats, no run tunes, no Standing Ward and no Ascent perks.
	# A climb begins only from a checkpoint the account has reached (AscentMode.can_start): a later one asked for is
	# brought down to the highest reached at or below it, and a look not yet open to floor 0.
	if ascent_from > 0 and not AscentMode.can_start(acc, stage, ascent_from):
		@warning_ignore("integer_division")
		var asked: int = ascent_from / AscentMode.every() * AscentMode.every()
		ascent_from = mini(asked, AscentMode.top_checkpoint(acc, stage)) if AscentMode.look_open(acc, stage) else 0
	var q: Dictionary = HeroBuild.build(acc, hero)
	# Vows belong to stages, as the Tribulation does: the Ascent mode swears none (no handicap, no bonus).
	var deg: Dictionary = {} if ascent_from >= 0 or not swear else Vows.pick(acc, q, stage)
	var off: PackedStringArray = Vows.pillars_of(deg)
	var chart: bool = not off.has("chart")
	var p: Dictionary = q if off.is_empty() else HeroBuild.build(acc, hero, off)
	var tune: Dictionary = Ranks.fresh_tune()
	var ward: bool = Ranks.apply_run_perks(acc, tune) if chart else false
	var vows: Dictionary = Vows.apply_start(p, tune, deg)
	if vows.has("deg") and AccountNum.truthy((vows["deg"] as Dictionary).get("breath", null)):
		ward = false
	var asc: Dictionary = {"open": ascent_from >= 0 and AscentMode.can_start(acc, stage, ascent_from),
		"mode": ascent_from >= 0, "from": maxi(ascent_from, 0),
		"gifts": AccountNum.or0(Ranks.perk(acc, "gifts")),
		"rest_heal": AccountNum.or0(Ranks.perk(acc, "restHeal", chart)),
		"start_gift": AccountNum.truthy(Ranks.perk(acc, "startGift")),
		"life": AccountNum.truthy(Ranks.perk(acc, "ascLife", chart))}
	return {"p": p, "tune": tune, "rank_start": AccountProgress.rank_index(acc), "ward": ward, "vows": vows,
		"ascent": asc}


## The fight's world stats each run tune changes (game.js runTune keys; heroDmg and heroSpeed are not used).
const TUNE_STATS: Dictionary = {"foeHp": "foe_hp", "foeSpeed": "foe_speed", "foeDmg": "foe_dmg", "bossHp": "master_hp",
	"bossDmg": "master_dmg", "spawn": "spawn_rate", "elites": "elite_rate", "storm": "storm", "heal": "heal",
	"qi": "qi", "loot": "loot"}


## The world changes a run starts with from its tunes (the ranks' loot tune, the Vows' tunes), each tune that is
## not 1 as a "*" on its world stat.
static func world_mods(tune: Dictionary) -> Array:
	var out: Array = []
	for key: String in TUNE_STATS:
		var v: float = _n(tune, key) if tune.has(key) else 1.0
		if v != 1.0:
			out.append([TUNE_STATS[key], "*", v])
	return out


## The run summary of a finished fight, with st = start(acc, hero) as the run began. seat: which hero is this
## account's (co-op: every player banks the whole party's run for the hero played).
static func summary(f: Fight, hero: int, st: Dictionary, seat: int = 0) -> Dictionary:
	var h: FightHero = f.heroes[seat]
	# game.js end(): a run ended while the Ascent's gate is open (the master fell) is won, however it ends.
	var mode: bool = f.asc != null and f.asc.mode
	var won: bool = not mode and (f.result == "won" or (f.asc != null and f.asc.began))
	var run: Dictionary = {"hero": hero, "stage": f.stage_index, "peril": f.peril, "won": won,
		"time": f.time(), "kills": float(f.kills), "elites": float(f.elites), "rivals": float(f.rivals),
		"events": float(f.events_run), "jade": f.jade, "stones": float(f.stones), "loot": f.loot.duplicate(true), "level": float(h.level),
		"awakens": float(h.armory.awake.size()), "unions": float(h.armory.fused.size()), "seen": Array(f.seen)}
	fill(run, st)
	run["master_fell"] = f.master_fell
	# For what is paid at the run's end beyond the bank (gear drops): the stage and Tribulation by number, and the kills
	# by kind (grunts + elites + bosses = kills).
	run["run_seconds"] = f.time()
	run["stage_number"] = float(f.stage_index + 1)
	run["tribulation"] = float(f.peril)
	# The rival duelists are elites in the fight's count; here they are among the grunts' kills (merit_input takes
	# them out by rivals), never among the elites.
	run["kills_grunts"] = float(f.kills - f.elites - f.boss_kills + f.rival_elites)
	run["kills_elites"] = float(f.elites - f.rival_elites)
	run["kills_bosses"] = float(f.boss_kills)
	if mode:
		run["mode"] = "ascent"
		run["master_fell"] = false
		run["ascent"] = f.asc.record()
		# The climb: its start (the checkpoint: floors before it were not climbed this run, 0 = floor 1), the highest
		# floor cleared this run (ascent_from when none), how many were cleared, and floor by floor whether its
		# guardians fell.
		run["ascent_from"] = float(f.asc.from)
		run["ascent_top"] = float(f.asc.cleared)
		run["ascent_floors_cleared"] = float(f.asc.cleared - f.asc.from)
		run["ascent_floors"] = f.asc.floors_summary(f)
	elif f.asc != null and f.asc.began:
		run["sealed"] = f.asc.sealed.duplicate()
		if f.asc.on:
			run["ascent"] = f.asc.record()
	# What game.js reads from p at the run's end comes from the hero's stats as the run left them (the Golden Carp
	# raises jade_find during the run). The Golden Toad (uniques) is gear and does not change in a run.
	run["jade_find"] = h.stats.get_stat("jade_find")
	var hxm: float = h.stats.get_stat("hero_xp_mul")
	run["hero_xp_mul"] = hxm if AccountNum.truthy(hxm) else 1.0
	return run


## Adds what the bank reads from the run's start (start()) to a run summary: jade_find, hero_xp_mul, toad,
## rank_start, tune. Returns the summary.
static func fill(run: Dictionary, st: Dictionary) -> Dictionary:
	var p: Dictionary = st["p"]
	var u: Variant = p.get("uniques", PackedStringArray())
	var toad: bool = false
	if u is PackedStringArray:
		var ps: PackedStringArray = u
		toad = ps.has("toad")
	elif u is Array:
		var pa: Array = u
		toad = pa.has("toad")
	var hxm: float = _n(p, "heroXpMul")
	run["jade_find"] = _n(p, "jadeFind")
	run["hero_xp_mul"] = hxm if AccountNum.truthy(hxm) else 1.0
	run["toad"] = toad
	run["rank_start"] = st["rank_start"]
	run["tune"] = (st["tune"] as Dictionary).duplicate()
	run["vows"] = (st.get("vows", {}) as Dictionary).duplicate(true)
	return run


## Banks the run. value: the results screen's numbers {won, fame, jade, xp, levelBefore, levelAfter, capped,
## perilUnlocked, items, salvaged, salvageStones, stones, shards, pages, learned, rankUp, trialsOpened, ranks,
## arsenalNew}. writes: 2 when rank gifts were paid (ranks.js writes the save before the run's end does), else 1.
static func bank(acc_in: Dictionary, ctx: AccountCtx, run: Dictionary) -> AccountActions.Result:
	var acc: Dictionary = acc_in.duplicate(true)
	var c: AccountContent = _c()
	var hero: int = _i(run, "hero")
	var stage: int = _i(run, "stage")
	var peril: float = float(_i(run, "peril"))
	var mode: bool = str(run.get("mode", "")) == "ascent"
	var won: bool = _t(run, "won") and not mode
	var time: float = _n(run, "time")
	var kills: float = _n(run, "kills")
	var elites: float = _n(run, "elites")
	var tune: Dictionary = (run.get("tune", Ranks.fresh_tune()) as Dictionary).duplicate()
	var run_jade: float = _n(run, "jade")
	var vows: Dictionary = run.get("vows", {})
	if vows.has("pts") and (_t(run, "master_fell") if run.has("master_fell") else won):
		Vows.master_down(vows, tune)
	# The Ascent: the trial sealed as the master fell pays Renown, Jade and experience (game.js runBank, jadeReward).
	var sealed: Dictionary = run.get("sealed", {}) if not mode else {}
	var asc: Dictionary = run.get("ascent", {})
	var s_kills: float = _n(sealed, "kills") if not sealed.is_empty() else _n(run, "kills")
	var s_elites: float = _n(sealed, "elites") if not sealed.is_empty() else _n(run, "elites")
	var s_time: float = _n(sealed, "time") if not sealed.is_empty() else _n(run, "time")
	# What the JavaScript game does during the run: the codex marks, then each loot entry made real in the order found.
	for id: Variant in run.get("seen", []):
		AccountActions._mark(acc, str(id))
	var items: Array = []
	var shards: Array = []
	for i: int in c.heroes.size():
		shards.append(0.0)
	var pages: Dictionary = {}
	# A ground page with nothing left to learn is Jade at once in the JavaScript game, so one found before the
	# master fell is in the sealed trial's Jade (ascent.js: run.sealed.jade is run.jade + 40 then).
	var sealed_page_jade: float = 0.0
	var loot_n: int = _i(sealed, "loot_n", 0)
	var loot_list: Array = run.get("loot", [])
	for li: int in loot_list.size():
		var ed: Dictionary = loot_list[li]
		match str(ed.get("type", "")):
			"shard":
				var who: int = hero if _t(ed, "own") else AccountRolls.random_shard_hero(acc, ctx.rng)
				shards[who] = AccountNum.f(shards[who]) + _n(ed, "n")
			"page":
				var id: String = AccountRolls.next_page(acc, ctx.rng, pages)
				if id != "":
					pages[id] = AccountNum.or0(pages.get(id, null)) + 1.0
				elif _t(ed, "ground"):
					run_jade += _b("page_jade")
					if li < loot_n:
						sealed_page_jade += _b("page_jade")
	# Shards drop at a fifth now, and Bone-Tempering Pills where they dropped: one for each shard the old rules gave,
	# times the hero's pills found and the run's tune (the owner, 22 December 2026; account_ref.cjs portLevels).
	# What a fifth leaves over is kept on the hero's record (AccountActions.shard_give), so nothing is lost to rounding.
	var shard_n: float = 0.0
	for i: int in shards.size():
		var got: float = AccountNum.f(shards[i])
		shard_n += got
		var rec: Variant = AccountNum.item(acc["heroes"] as Array, i)
		if got > 0.0 and rec is Dictionary:
			shards[i] = AccountActions.shard_give(rec as Dictionary, got)
		else:
			shards[i] = AccountActions.shard_cut(got)
	var pills: float = JsNum.math_floor(shard_n * _n(run, "hero_xp_mul") * _n(tune, "heroXp"))
	# A hero at the most stars takes pills for its shards (AccountActions.spill_hero): the run's report shows them as
	# pills, not shards.
	var top: float = AccountNum.f(c.clean.get("stars_max", 5.0))
	for i: int in shards.size():
		var rec: Variant = AccountNum.item(acc["heroes"] as Array, i)
		if rec is Dictionary and AccountNum.f((rec as Dictionary).get("stars", null)) >= top:
			pills += AccountNum.f(shards[i]) * AccountContent.num(c.levels, "max_star_pills")
			shards[i] = 0.0
	# The run's gear, rolled once from its merit (the owner, 21 December 2026), at the tier of the stage played (the
	# Ascent: of the highest stage open), before anything else changes the account.
	var m: Dictionary = merit(acc, run)
	for k: int in int(AccountNum.f(m["items"])):
		items.append(AccountRolls.make_item(acc, ctx.rng, AccountNum.f(m["tier"]), AccountNum.f(m["level"])))
	var loot_stones: float = _n(run, "stones")
	var h: Dictionary = acc["heroes"][hero]
	var was_open: Array[bool] = []
	for i: int in AccountProgress.stage_count(acc) + 1:
		was_open.append(AccountProgress.stage_unlocked(acc, i))
	var totals: Dictionary = acc["totals"]
	if won:
		acc["wins"] = AccountNum.f(acc["wins"]) + 1.0
		totals["bosses"] = AccountNum.f(totals["bosses"]) + 1.0
	var r: Dictionary = {"won": won, "hero": hero, "stage": stage, "peril": peril, "time": time, "kills": kills,
		"elites": elites, "events": _n(run, "events"), "jade": 0.0, "fame": 0.0, "stones": loot_stones, "xp": 0.0,
		"levelBefore": 0.0, "levelAfter": 0.0, "capped": false, "shards": shards.duplicate(), "pages": pages.duplicate(),
		"learned": [], "items": items.duplicate(true), "salvaged": [], "salvageStones": 0.0, "perilUnlocked": false,
		"rankUp": false, "trialsOpened": [], "merit": m}
	var old_rank: int = AccountProgress.rank_index(acc)
	var fame: float = JsNum.math_round((s_kills + (_b("win_fame") if won else 0.0) + s_elites * _b("elite_fame")) * _n(tune, "fame"))
	if stage > int(_b("past_from")):
		fame = JsNum.math_round(fame * past_factor(stage, "fame_past"))
	r["fame"] = fame
	acc["fame"] = AccountNum.f(acc["fame"]) + fame
	var jade_base: float = _n(sealed, "jade") + sealed_page_jade if not sealed.is_empty() else run_jade
	# Once the climb began, the trial's Jade is the figure frozen at the summit (the hero's Jade find then).
	var jade: float = _jade_reward(run, tune, jade_base, _n(asc, "jade_find") if asc.has("jade_find") else _n(run, "jade_find"))
	r["jade"] = jade
	acc["jade"] = AccountNum.f(acc["jade"]) + jade
	acc["best"] = JsNum.math_max(AccountNum.f(acc["best"]), JsNum.math_floor(time))
	r["levelBefore"] = h["level"]
	var xp_base: float = s_time * _b("xp_time") + s_kills * _b("xp_kill") + (_b("xp_win") if won else 0.0)
	var xp: float = JsNum.math_floor(xp_base * (1.0 + _b("xp_peril") * peril) * _n(run, "hero_xp_mul") * _n(tune, "heroXp"))
	if stage > int(_b("past_from")):
		xp = JsNum.math_floor(xp * past_factor(stage, "xp_past"))
	r["xp"] = xp
	AccountActions.gain_hero_xp(acc, hero, xp)
	r["levelAfter"] = h["level"]
	r["capped"] = AccountNum.f(h["level"]) >= AccountProgress.level_cap(h)
	var perils: Array = acc["peril"]
	if won and peril >= AccountNum.or0(AccountNum.item(perils, stage)) and peril < _b("peril_max"):
		while perils.size() <= stage:
			perils.append(null if perils.size() < c.stages.size() else 0.0)
		perils[stage] = peril + 1.0
		r["perilUnlocked"] = true
	var stones_before: float = AccountNum.f(acc["stones"])
	var salvaged: Array = []
	for it: Variant in items:
		if not AccountRolls.store_item(acc, it as Dictionary):
			salvaged.append((it as Dictionary).duplicate(true))
	r["salvaged"] = salvaged
	r["salvageStones"] = JsNum.math_max(0.0, AccountNum.f(acc["stones"]) - stones_before)
	r["stones"] = loot_stones + AccountNum.f(r["salvageStones"])
	acc["stones"] = AccountNum.f(acc["stones"]) + loot_stones
	var hs: Array = acc["heroes"]
	for i: int in shards.size():
		var hv: Variant = AccountNum.item(hs, i)
		if AccountNum.truthy(hv):
			var hd: Dictionary = hv
			hd["shards"] = AccountNum.f(hd["shards"]) + AccountNum.f(shards[i])
	acc["pills"] = AccountNum.f(acc.get("pills", 0.0)) + pills
	r["pills"] = pills
	var acc_pages: Dictionary = acc["pages"]
	var learned: Array = []
	for id: Variant in pages:
		var key: String = str(id)
		var was: bool = AccountProgress.learned(acc, key)
		acc_pages[key] = AccountNum.or0(acc_pages.get(key, null)) + AccountNum.f(pages[id])
		if not was and AccountProgress.learned(acc, key):
			learned.append(key)
	r["learned"] = learned
	totals["runs"] = AccountNum.f(totals["runs"]) + 1.0
	totals["kills"] = AccountNum.f(totals["kills"]) + kills
	totals["elites"] = AccountNum.f(totals["elites"]) + elites
	totals["items"] = AccountNum.f(totals["items"]) + float(items.size())
	r["rankUp"] = AccountProgress.rank_index(acc) > old_rank
	r["trialsOpened"] = _opened(acc, was_open)
	# game.js runTrack: the day's bounty counts.
	var track: Array = [["kills", kills], ["elites", elites], ["seconds", time], ["items", float(items.size())],
		["level", _n(run, "level")], ["events", _n(run, "events")], ["awakens", _n(run, "awakens")],
		["unions", _n(run, "unions")]]
	if won:
		track.append(["wins", 1.0])
	for t: Variant in track:
		var ta: Array = t
		Bounties.track(acc, ctx.day, str(ta[0]), AccountNum.f(ta[1]))
	# The 'bank' listener: ascent.js pays the climb's purse.
	if mode:
		var mt: Dictionary = AscentMode.trial()
		var mj: float = _jade_reward(run, tune, _n(mt, "jade"), _n(asc, "jade_find") if asc.has("jade_find") else _n(run, "jade_find"))
		var mf: float = JsNum.math_round((_n(mt, "kills") + _b("win_fame") + _n(mt, "elites") * _b("elite_fame")) * _n(tune, "fame"))
		var mx_base: float = _n(mt, "time") * _b("xp_time") + _n(mt, "kills") * _b("xp_kill") + _b("xp_win")
		var mhxm: float = _n(asc, "hero_xp_mul") if asc.has("hero_xp_mul") else _n(run, "hero_xp_mul")
		var mx: float = JsNum.math_floor(mx_base * mhxm * _n(tune, "heroXp"))
		_ascent_bank(acc, r, asc, hero, stage, mj, mf, mx, _i(run, "rank_start", -1), was_open, Vows.chart_on(vows))
	elif not asc.is_empty():
		var x0_base: float = s_time * _b("xp_time") + s_kills * _b("xp_kill") + _b("xp_win")
		var hxm: float = _n(asc, "hero_xp_mul") if asc.has("hero_xp_mul") else _n(run, "hero_xp_mul")
		var x0: float = JsNum.math_floor(x0_base * (1.0 + _b("xp_peril") * peril) * hxm * _n(tune, "heroXp"))
		_ascent_bank(acc, r, asc, hero, stage, jade, fame, x0, _i(run, "rank_start", -1), was_open, Vows.chart_on(vows))
	# The 'end' listeners, in the order the JavaScript game binds them: ranks.js, vows.js, saves.js, arts.js.
	var notes: Array = Ranks.settle(acc, hero, ctx.rng)
	r["ranks"] = notes
	if _i(run, "rank_start", -1) >= 0:
		r["rankUp"] = AccountProgress.rank_index(acc) > _i(run, "rank_start", -1)
	if vows.has("pts"):
		r["vows"] = Vows.end_listener(acc, vows, won, stage)
	if acc.get("sav", null) is Dictionary:
		var sav: Dictionary = acc["sav"]
		sav["play"] = AccountNum.f(sav["play"]) + JsNum.math_round(time)
	var before: Dictionary = {"level": r["levelBefore"] if AccountNum.truthy(r["levelBefore"]) else h["level"],
		"stars": h["stars"]}
	var news: PackedStringArray = AccountArsenal.unlocks_between(acc, hero, before, h, ctx.stored)
	r["arsenalNew"] = Array(news)
	AccountArsenal.add_fresh(acc, news)
	return AccountActions._done(acc, r, 2 if not notes.is_empty() else 1)


## The stages newly open after the run: those not open before it (was_open) and open now.
static func _opened(acc: Dictionary, was_open: Array[bool]) -> Array:
	var opened: Array = []
	for i: int in AccountProgress.stage_count(acc) + 1:
		if not (i < was_open.size() and was_open[i]) and AccountProgress.stage_unlocked(acc, i):
			opened.append(i)
	return opened


## The endless stages' growth of Renown or hero experience past stage past_from + 1 (key: fame_past, xp_past):
## 1 + share x (stage - past_from); 1 up to the sixth stage.
static func past_factor(stage: int, key: String) -> float:
	return 1.0 + _b(key) * float(maxi(0, stage - int(_b("past_from"))))


## The stage's share of the run's Jade (jadeReward's stage x jade_stage): the first six stages as the JavaScript game
## pays them (stage 6: +125%); past them each stage adds jade_past (the owner, 21 December 2026: +50% of stage 1's).
static func stage_jade(stage: int) -> float:
	var top: int = int(_b("past_from"))
	if stage <= top:
		return float(stage) * _b("jade_stage")
	return float(top) * _b("jade_stage") + float(stage - top) * _b("jade_past")


## game.js jadeReward, multiplied left to right as there (Sect Elder's +10% is the chart's runJade, in tune).
static func _jade_reward(run: Dictionary, tune: Dictionary, base: float, jade_find: float) -> float:
	var jade: float = base * (1.0 + stage_jade(_i(run, "stage")) + float(_i(run, "peril")) * _b("jade_peril"))
	jade = jade * (1.0 + jade_find)
	jade = jade * (_b("toad") if _t(run, "toad") else 1.0)
	return JsNum.math_floor(jade * _n(tune, "jade"))


## game.js jadeReward() during a run (the HUD's and the pause's Jade): the run's Jade jade as it would be banked now,
## with st = start(acc, hero, stage), the hero's Jade find now, and the Vows' win bonus once the master fell.
static func jade_now(st: Dictionary, stage: int, peril: int, jade: float, jade_find: float, master_fell: bool) -> float:
	var run: Dictionary = fill({"stage": stage, "peril": peril}, st)
	var tune: Dictionary = run["tune"]
	var vows: Dictionary = run["vows"]
	if vows.has("pts") and master_fell:
		Vows.master_down(vows, tune)
	return _jade_reward(run, tune, jade, jade_find)


## The climb's purse so far, as RunBank.bank would pay it if the run ended now ({purse, kept, ...}: the value's
## "ascent"), or {} off the climb. Banks a copy: the account is not changed, and ctx's stream is only drawn from for
## the copy's loot, so pass one of its own.
static func purse_now(acc: Dictionary, ctx: AccountCtx, run: Dictionary) -> Dictionary:
	if not run.has("ascent"):
		return {}
	return sealed_now(acc, ctx, run)["ascent"]


## Once the Ascent began (the run has "sealed"): what RunBank.bank would pay if the run ended now, from a bank of a
## copy (same rules as purse_now): {trial_jade (the trial's Jade, game.js jadeReward: the sealed Jade with its pages
## and the win's +40, and the Jade find frozen at the summit once the climb is on), ascent (the purse, or {})}.
static func sealed_now(acc: Dictionary, ctx: AccountCtx, run: Dictionary) -> Dictionary:
	var r: AccountActions.Result = bank(acc, ctx, run)
	var v: Dictionary = r.value
	var asc: Dictionary = v.get("ascent", {})
	var kept: float = AccountNum.f(AccountNum.at(asc.get("kept", null), "jade")) if not asc.is_empty() else 0.0
	return {"trial_jade": AccountNum.f(v["jade"]) - kept, "ascent": asc}


## ascent.js ascShare(n): the share of the trial's reward floor n adds to the purse.
static func ascent_share(n: float) -> float:
	var a: Dictionary = _c().ascent_rules
	return JsNum.math_min(AccountContent.num(a, "share_max"), AccountContent.num(a, "share_base") + AccountContent.num(a, "share_step") * n)


## ascent.js 'bank': the purse (each floor cleared paid its share of the trial's reward j0, f0, x0, plus the Jade
## Abacus's and Chronicle Seal's bonus), kept whole after a descent and in part after a fall (the rank perk
## fallKeep, read after the trial's Renown is in, without the chart's share under Sealed Meridians), into the account;
## the climb's records.
static func _ascent_bank(acc: Dictionary, r: Dictionary, asc: Dictionary, hero: int, stage: int, j0: float, f0: float,
		x0: float, rank0: int, was_open: Array[bool], chart: bool = true) -> void:
	var c: AccountContent = _c()
	var pj: float = 0.0
	var pf: float = 0.0
	var px: float = 0.0
	for e: Variant in asc.get("pay", []):
		var row: Array = e
		var share: float = ascent_share(AccountNum.f(row[0]))
		pj += j0 * (share + AccountNum.f(row[1]))
		pf += f0 * (share + AccountNum.f(row[2]))
		px += x0 * share
	var descended: bool = _t(asc, "descended")
	var keep: float = 1.0
	if not descended:
		var fk: float = AccountNum.f(Ranks.perk(acc, "fallKeep", chart))
		var fb: float = AccountContent.num(c.ascent_rules, "keep_fallback")
		keep = JsNum.math_max(AccountContent.num(c.ascent_rules, "keep_least"), fk if AccountNum.truthy(fk) else fb)
	var kept: Dictionary = {"jade": JsNum.math_floor(pj * keep), "fame": JsNum.math_floor(pf * keep),
		"xp": JsNum.math_floor(px * keep)}
	acc["jade"] = AccountNum.f(acc["jade"]) + AccountNum.f(kept["jade"])
	acc["fame"] = AccountNum.f(acc["fame"]) + AccountNum.f(kept["fame"])
	AccountActions.gain_hero_xp(acc, hero, AccountNum.f(kept["xp"]))
	r["jade"] = AccountNum.f(r["jade"]) + AccountNum.f(kept["jade"])
	r["fame"] = AccountNum.f(r["fame"]) + AccountNum.f(kept["fame"])
	r["xp"] = AccountNum.f(r["xp"]) + AccountNum.f(kept["xp"])
	var h: Dictionary = acc["heroes"][hero]
	r["levelAfter"] = h["level"]
	r["capped"] = AccountNum.f(h["level"]) >= AccountProgress.level_cap(h)
	if AccountProgress.rank_index(acc) > rank0:
		r["rankUp"] = true
	r["trialsOpened"] = _opened(acc, was_open)
	var rec: Dictionary = acc["ascent"]
	var n: float = _n(asc, "cleared")
	# The Ascent mode: the floors climbed are the ones past the checkpoint; the record is the highest floor cleared.
	var climbed: float = n - _n(asc, "from") if _t(asc, "mode") else n
	var best: Array = rec["best"]
	var heroes: Array = rec["hero"]
	var old_best: float = AccountNum.or0(AccountNum.item(best, stage))
	var old_hero: float = AccountNum.or0(AccountNum.item(heroes, hero))
	rec["climbs"] = AccountNum.f(rec["climbs"]) + 1.0
	rec["floors"] = AccountNum.f(rec["floors"]) + climbed
	while best.size() <= stage:
		best.append(null)
	best[stage] = JsNum.math_max(old_best, n)
	while heroes.size() <= hero:
		heroes.append(null)
	heroes[hero] = JsNum.math_max(old_hero, n)
	r["ascent"] = {"floor": n, "fell": not descended, "at": _n(asc, "at"),
		"purse": {"jade": JsNum.math_floor(pj), "fame": JsNum.math_floor(pf), "xp": JsNum.math_floor(px)},
		"kept": kept, "record": n > old_best, "heroRecord": n > old_hero}
