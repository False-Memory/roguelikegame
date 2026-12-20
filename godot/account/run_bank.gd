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
##   tune                      the run-wide tunes the ranks set at the start (Ranks.fresh_tune keys)
##
## Not here yet: the Ascent's purse (its 'bank' listener) and the Vows' records (their 'end' listener); a run with
## either is banked without them.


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


## What a run starts from on the account's side (game.js start: buildHero, the run tunes reset, then ranks.js
## 'prestart' and 'start'): {p: the built hero with the rank perks applied, tune: the run tunes, rank_start: the
## rank, ward: whether the hero starts with a ward up (Fight.start_ward)}. The fight is made from p
## (HeroBuild.fight_mods, the loot tune as a world change) and the bank reads the rest back from summary().
static func start(acc: Dictionary, hero: int) -> Dictionary:
	var p: Dictionary = HeroBuild.build(acc, hero)
	var tune: Dictionary = Ranks.fresh_tune()
	var ward: bool = Ranks.apply_run_perks(acc, p, tune)
	return {"p": p, "tune": tune, "rank_start": AccountProgress.rank_index(acc), "ward": ward}


## The world changes a run starts with from its tunes: the loot tune (rank 24) on the fight's loot odds.
static func world_mods(tune: Dictionary) -> Array:
	var loot: float = _n(tune, "loot")
	return [] if loot == 1.0 else [["loot", "*", loot]]


## The run summary of a finished fight (one hero), with st = start(acc, hero) as the run began.
static func summary(f: Fight, hero: int, st: Dictionary) -> Dictionary:
	var h: FightHero = f.heroes[0]
	var run: Dictionary = {"hero": hero, "stage": f.stage_index, "peril": f.peril, "won": f.result == "won",
		"time": f.time(), "kills": float(f.kills), "elites": float(f.elites), "events": float(f.events_run),
		"jade": f.jade, "stones": float(f.stones), "loot": f.loot.duplicate(true), "level": float(h.level),
		"awakens": float(h.armory.awake.size()), "unions": float(h.armory.fused.size()), "seen": Array(f.seen)}
	fill(run, st)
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
	var won: bool = _t(run, "won")
	var time: float = _n(run, "time")
	var kills: float = _n(run, "kills")
	var elites: float = _n(run, "elites")
	var tune: Dictionary = run.get("tune", Ranks.fresh_tune())
	var run_jade: float = _n(run, "jade")
	# What the JavaScript game does during the run: the codex marks, then each loot entry made real in the order found.
	for id: Variant in run.get("seen", []):
		AccountActions._mark(acc, str(id))
	var items: Array = []
	var shards: Array = []
	for i: int in c.heroes.size():
		shards.append(0.0)
	var pages: Dictionary = {}
	for e: Variant in run.get("loot", []):
		var ed: Dictionary = e
		match str(ed.get("type", "")):
			"gear":
				items.append(AccountRolls.make_item(acc, ctx.rng, _n(ed, "tier"), _n(ed, "luck"), _n(ed, "min")))
			"shard":
				var who: int = hero if _t(ed, "own") else AccountRolls.random_shard_hero(acc, ctx.rng)
				shards[who] = AccountNum.f(shards[who]) + _n(ed, "n")
			"page":
				var id: String = AccountRolls.next_page(acc, ctx.rng, pages)
				if id != "":
					pages[id] = AccountNum.or0(pages.get(id, null)) + 1.0
				elif _t(ed, "ground"):
					run_jade += _b("page_jade")
	var loot_stones: float = _n(run, "stones")
	var h: Dictionary = acc["heroes"][hero]
	var was_open: Array[bool] = []
	for i: int in c.stages.size():
		was_open.append(AccountProgress.stage_unlocked(acc, i))
	var totals: Dictionary = acc["totals"]
	if won:
		acc["wins"] = AccountNum.f(acc["wins"]) + 1.0
		totals["bosses"] = AccountNum.f(totals["bosses"]) + 1.0
	var r: Dictionary = {"won": won, "hero": hero, "stage": stage, "peril": peril, "time": time, "kills": kills,
		"elites": elites, "events": _n(run, "events"), "jade": 0.0, "fame": 0.0, "stones": loot_stones, "xp": 0.0,
		"levelBefore": 0.0, "levelAfter": 0.0, "capped": false, "shards": shards.duplicate(), "pages": pages.duplicate(),
		"learned": [], "items": items.duplicate(true), "salvaged": [], "salvageStones": 0.0, "perilUnlocked": false,
		"rankUp": false, "trialsOpened": []}
	var old_rank: int = AccountProgress.rank_index(acc)
	var fame: float = JsNum.math_round((kills + (_b("win_fame") if won else 0.0) + elites * _b("elite_fame")) * _n(tune, "fame"))
	r["fame"] = fame
	acc["fame"] = AccountNum.f(acc["fame"]) + fame
	# game.js jadeReward, multiplied left to right as there.
	var jade: float = run_jade * (1.0 + float(stage) * _b("jade_stage") + peril * _b("jade_peril"))
	jade = jade * (1.0 + _n(run, "jade_find"))
	jade = jade * (_b("toad") if _t(run, "toad") else 1.0)
	jade = jade * (_b("elder") if float(_i(run, "rank_start", -1)) >= _b("elder_rank") else 1.0)
	jade = JsNum.math_floor(jade * _n(tune, "jade"))
	r["jade"] = jade
	acc["jade"] = AccountNum.f(acc["jade"]) + jade
	acc["best"] = JsNum.math_max(AccountNum.f(acc["best"]), JsNum.math_floor(time))
	r["levelBefore"] = h["level"]
	var xp_base: float = time * _b("xp_time") + kills * _b("xp_kill") + (_b("xp_win") if won else 0.0)
	var xp: float = JsNum.math_floor(xp_base * (1.0 + _b("xp_peril") * peril) * _n(run, "hero_xp_mul") * _n(tune, "heroXp"))
	r["xp"] = xp
	AccountActions.gain_hero_xp(acc, hero, xp)
	r["levelAfter"] = h["level"]
	r["capped"] = AccountNum.f(h["level"]) >= AccountProgress.level_cap(h)
	var perils: Array = acc["peril"]
	if won and peril >= AccountNum.or0(AccountNum.item(perils, stage)) and peril < _b("peril_max"):
		while perils.size() <= stage:
			perils.append(null)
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
	var opened: Array = []
	for i: int in c.stages.size():
		if not was_open[i] and AccountProgress.stage_unlocked(acc, i):
			opened.append(i)
	r["trialsOpened"] = opened
	# game.js runTrack: the day's bounty counts.
	var track: Array = [["kills", kills], ["elites", elites], ["seconds", time], ["items", float(items.size())],
		["level", _n(run, "level")], ["events", _n(run, "events")], ["awakens", _n(run, "awakens")],
		["unions", _n(run, "unions")]]
	if won:
		track.append(["wins", 1.0])
	for t: Variant in track:
		var ta: Array = t
		Bounties.track(acc, ctx.day, str(ta[0]), AccountNum.f(ta[1]))
	# The 'end' listeners, in the order the JavaScript game binds them: ranks.js, saves.js, arts.js.
	var notes: Array = Ranks.settle(acc, hero, ctx.rng)
	r["ranks"] = notes
	if _i(run, "rank_start", -1) >= 0:
		r["rankUp"] = AccountProgress.rank_index(acc) > _i(run, "rank_start", -1)
	if acc.get("sav", null) is Dictionary:
		var sav: Dictionary = acc["sav"]
		sav["play"] = AccountNum.f(sav["play"]) + JsNum.math_round(time)
	var before: Dictionary = {"level": r["levelBefore"] if AccountNum.truthy(r["levelBefore"]) else h["level"],
		"stars": h["stars"]}
	var news: PackedStringArray = AccountArsenal.unlocks_between(acc, hero, before, h, ctx.stored)
	r["arsenalNew"] = Array(news)
	AccountArsenal.add_fresh(acc, news)
	return AccountActions._done(acc, r, 2 if not notes.is_empty() else 1)
