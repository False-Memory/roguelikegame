class_name Vows
extends RefCounted
## The Vows (vows.js): opt-in run changes that make a run harder and raise its rewards. The account side: which vows
## are open (the rank perk vowOpen along ranks.vow_order, or an old set kept by legacyRank: vowSets) and sworn and may
## be used (vowSworn, with the rank perk vowCap), the lobby's two actions (vow_step,
## vow_clear: hall.js hallActs.vowStep and vowClear), what a run starts with ('prestart': the run tunes and the
## hero's stat changes, apply_start), the reward per point (bonus: vowBonus) and the records a won run leaves
## ('end': end_listener). The peak vows change no rule: each leaves one pillar of the hero's growth out of the
## built hero (rules.vows "off", pillars, HeroBuild.build). The fight's side (twins, rain, hunters, the master's wrath) is fight/fight_vows.gd. The
## list and the numbers are data/account/account.json ("vows" and rules.vows), written from vows.js.

## The order in which vows.js's 'prestart' makes its changes (the hunters and the fight's rules have none here).
const START_ORDER: PackedStringArray = ["iron", "silk", "thunder", "swift", "beggar", "bowl", "pond", "wrath",
	"incense", "blade", "breath"]


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _r() -> Dictionary:
	return _c().vow_rules


## vowPtsOf(id, d): the points of vow id at degree d (0 for 0).
static func pts_of(id: String, d: float) -> float:
	if not AccountNum.truthy(d):
		return 0.0
	var pts: Array = _c().vow_pts[id]
	return AccountNum.f(pts[int(d) - 1])


## vowSum(on)
static func sum(on: Dictionary) -> float:
	var n: float = 0.0
	for id: Variant in on:
		n += pts_of(str(id), AccountNum.f(on[id]))
	return n


## vowTrim(on, cap): drops the most expensive vow (the first one on a tie) until the total fits. Changes on.
static func trim(on: Dictionary, cap: float) -> Dictionary:
	while sum(on) > cap:
		var worst: String = ""
		for id: Variant in on:
			var k: String = str(id)
			if worst == "" or pts_of(k, AccountNum.f(on[k])) > pts_of(worst, AccountNum.f(on[worst])):
				worst = k
		on.erase(worst)
	return on


## vowAllowed(id, q): Single Breath needs a revive or a ward to give up.
static func allowed(id: String, q: Dictionary) -> bool:
	if id != "breath":
		return true
	return AccountNum.or0(q.get("lives", null)) > 0.0 or AccountNum.or0(q.get("wardCd", null)) > 0.0


## vowPerk(key): the rank perk as a number (true is 1).
static func perk(acc: Dictionary, key: String) -> float:
	var v: Variant = Ranks.perk(acc, key)
	if v is float or v is int:
		return AccountNum.f(v)
	return 1.0 if AccountNum.truthy(v) else 0.0


## Vow id is open to the account (account_ref.cjs __portVowOpen): among the first vowOpen of ranks.vow_order, or in
## an old set the account kept (vowSets, legacyRank).
static func is_open(acc: Dictionary, id: String) -> bool:
	var i: int = (_c().ranks["vow_order"] as Array).find(id)
	return (i >= 0 and float(i) < perk(acc, "vowOpen")) \
			or AccountNum.f((_c().vow_by_id[id] as Dictionary)["set"]) <= perk(acc, "vowSets")


## The rank index that opens vow id (ranks.vow_order and the perk vowOpen), or -1.
static func open_rank(id: String) -> int:
	var i: int = (_c().ranks["vow_order"] as Array).find(id)
	return Ranks.reaches_at("vowOpen", float(i + 1)) if i >= 0 else -1


## Every vow at its highest degree: the most points there are (the last rank's limit, and the reward's cap).
static func full_total() -> float:
	var n: float = 0.0
	for v: Variant in _c().vow_defs:
		var top: float = 0.0
		for x: Variant in (v as Dictionary)["pts"]:
			top = JsNum.math_max(top, AccountNum.f(x))
		n += top
	return n


## The account's vow limit has no limit left: it holds every vow at its highest degree.
static func no_limit(acc: Dictionary) -> bool:
	return perk(acc, "vowCap") >= full_total()


## vowSworn(q): the sworn vows the account may use now (open, allowed for the hero q, within the cap), in the game's
## order.
static func sworn(acc: Dictionary, q: Dictionary) -> Dictionary:
	var on: Dictionary = (acc["vows"] as Dictionary)["on"]
	var out: Dictionary = {}
	for v: Variant in _c().vow_defs:
		var def: Dictionary = v
		var id: String = def["id"]
		var d: Variant = on.get(id, null)
		if AccountNum.truthy(d) and is_open(acc, id) and allowed(id, q):
			out[id] = d
	return trim(out, perk(acc, "vowCap"))


## The saved vows that are open to the account, for every hero ({id: degree} in the game's order, not trimmed):
## what the limit is checked against when a vow is raised, so the total never passes it whichever hero is chosen.
static func saved(acc: Dictionary) -> Dictionary:
	var on: Dictionary = (acc["vows"] as Dictionary)["on"]
	var out: Dictionary = {}
	for v: Variant in _c().vow_defs:
		var id: String = (v as Dictionary)["id"]
		var d: Variant = on.get(id, null)
		if AccountNum.truthy(d) and is_open(acc, id):
			out[id] = d
	return out


## The vows in force for a run in stage ({id: degree}, in the game's order), picked once on the hero built whole (q)
## and trimmed to the limit: {} while the Vows are closed or asleep. The Courtyard shows the same pick
## (sworn on the lobby's hero), and the run start makes its pillars, its tunes and its points from this one pick.
static func pick(acc: Dictionary, q: Dictionary, stage: int) -> Dictionary:
	if not AccountNum.truthy(perk(acc, "vows")) or sleeps(acc, stage):
		return {}
	return sworn(acc, q)


## The pillars of the hero's growth the peak vows of a pick leave out (rules.vows "off": "stars", "talents", "gear",
## "chart"; account_ref.cjs __portOff), in the vows' order.
static func pillars_of(deg: Dictionary) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	var off: Dictionary = _r().get("off", {})
	for v: Variant in _c().vow_defs:
		var id: String = (v as Dictionary)["id"]
		if AccountNum.truthy(deg.get(id, null)) and off.has(id):
			out.append(str(off[id]))
	return out


## The pillars the peak vows in force leave out of a run in stage, for the hero built whole (q).
static func pillars(acc: Dictionary, q: Dictionary, stage: int) -> PackedStringArray:
	return pillars_of(pick(acc, q, stage))


## Whether the Meridian Chart counts in a run whose Vows in force are vows ({} or {deg, ...}: apply_start's value):
## not under Sealed Meridians, which leaves out its stats, its run tunes and its Ascent perks.
static func chart_on(vows: Dictionary) -> bool:
	return not pillars_of(vows.get("deg", {}) as Dictionary).has("chart")


## vowSleeps(stage): the vows sleep in a trial whose master has never fallen.
static func sleeps(acc: Dictionary, stage: int) -> bool:
	return not (AccountNum.or0(AccountNum.item(acc["peril"] as Array, stage)) >= 1.0)


## vowBonus(P, won): the reward factors [Jade, Renown, hero experience, loot] for P points. A lost run gets only the
## loot's.
static func bonus(points: float, won: bool) -> Array:
	var b: Array = _r()["bonus"]
	var pc: float = JsNum.math_min(AccountContent.num(_r(), "bonus_cap"), JsNum.math_max(0.0, points))
	var loot: float = 1.0 + AccountNum.f(b[3]) * pc
	if not won:
		return [1.0, 1.0, 1.0, loot]
	return [1.0 + AccountNum.f(b[0]) * pc, 1.0 + AccountNum.f(b[1]) * pc, 1.0 + AccountNum.f(b[2]) * pc, loot]


## vows.js 'prestart' (and 'start'), after the ranks' run perks: the vows picked for the run (deg: pick, made on the
## hero built whole, so a peak vow that takes away a revive or a ward does not change what is in force), their run
## tunes multiplied into tune and their stat changes made on the built hero p. Returns {} when none are in force,
## else {deg: {id: degree}, list: [[id, degree]], pts}. Single Breath's "no ward" is the caller's (the ward at the
## start is RunBank.start's).
static func apply_start(p: Dictionary, tune: Dictionary, deg_in: Dictionary) -> Dictionary:
	var deg: Dictionary = deg_in.duplicate()
	var points: float = sum(deg)
	if not AccountNum.truthy(points):
		return {}
	var list: Array = []
	for v: Variant in _c().vow_defs:
		var id: String = (v as Dictionary)["id"]
		if AccountNum.truthy(deg.get(id, null)):
			list.append([id, deg[id]])
	var tunes: Dictionary = _r()["tune"]
	var heroes: Dictionary = _r()["hero"]
	for id: String in START_ORDER:
		var d: int = int(AccountNum.or0(deg.get(id, null)))
		if d == 0:
			continue
		if tunes.has(id):
			var t: Dictionary = (tunes[id] as Array)[d - 1]
			for key: Variant in t:
				tune[key] = AccountNum.f(tune[key]) * AccountNum.f(t[key])
		if heroes.has(id):
			var rows: Array = heroes[id]
			if d <= rows.size():
				var mods: Array = (rows[d - 1] as Array).duplicate(true)
				HeroBuild.apply(p, mods, "vow:breath" if id == "breath" else "vow:%s %d" % [id, d])
	if p.get("startWith", null) is Array:
		p["startWith"] = PackedStringArray(p["startWith"] as Array)
	var b: Array = bonus(points, false)
	tune["jade"] = AccountNum.f(tune["jade"]) * AccountNum.f(b[0])
	tune["fame"] = AccountNum.f(tune["fame"]) * AccountNum.f(b[1])
	tune["heroXp"] = AccountNum.f(tune["heroXp"]) * AccountNum.f(b[2])
	tune["loot"] = AccountNum.f(tune["loot"]) * AccountNum.f(b[3])
	return {"deg": deg, "list": list, "pts": points}


## vows.js 'bossdown': the first fallen master raises the "run lost" reward factors to the win's.
static func master_down(vows: Dictionary, tune: Dictionary) -> void:
	var w: Array = bonus(AccountNum.f(vows["pts"]), true)
	var l: Array = bonus(AccountNum.f(vows["pts"]), false)
	tune["jade"] = AccountNum.f(tune["jade"]) * (AccountNum.f(w[0]) / AccountNum.f(l[0]))
	tune["fame"] = AccountNum.f(tune["fame"]) * (AccountNum.f(w[1]) / AccountNum.f(l[1]))
	tune["heroXp"] = AccountNum.f(tune["heroXp"]) * (AccountNum.f(w[2]) / AccountNum.f(l[2]))


## vows.js 'end': a won run's records (the highest points per trial, the seals per vow). Returns what the results
## screen shows: {pts, list, won, bonus, record, seals: [[id, degree]]}.
static func end_listener(acc: Dictionary, vows: Dictionary, won: bool, stage: int) -> Dictionary:
	var points: float = AccountNum.f(vows["pts"])
	var out: Dictionary = {"pts": points, "list": (vows["list"] as Array).duplicate(true), "won": won,
		"bonus": bonus(points, won), "record": false, "seals": []}
	if won:
		var a: Dictionary = acc["vows"]
		var best: Array = a["best"]
		# The six trials keep a record (clean.vow_best); the endless stages past them do not.
		if points > AccountNum.or0(AccountNum.item(best, stage)) and float(stage) < AccountContent.num(_c().clean, "vow_best"):
			while best.size() <= stage:
				best.append(null)
			best[stage] = points
			out["record"] = true
		var seals: Dictionary = a["seals"]
		for e: Variant in vows["list"]:
			var pair: Array = e
			var id: String = pair[0]
			if AccountNum.f(pair[1]) > AccountNum.or0(seals.get(id, null)):
				seals[id] = pair[1]
				(out["seals"] as Array).append([id, pair[1]])
	return out


## hall.js hallActs.vowStep(id + ":" + delta) for the lobby's hero: raises or lowers vow id by one degree. A raise is
## refused when the vow is not open, the hero cannot swear it, or the total of every open vow saved (saved: whatever
## the hero, so switching heroes never lets the total pass it) would pass the cap. writes: 1 (the
## game saves even when nothing changed); an unknown vow is refused with none.
static func vow_step(acc_in: Dictionary, _ctx: AccountCtx, hero: int, id: String, delta: float) -> AccountActions.Result:
	if not _c().vow_by_id.has(id):
		return AccountActions._no(acc_in, "unknown")
	var def: Dictionary = _c().vow_by_id[id]
	var on_in: Dictionary = (acc_in["vows"] as Dictionary)["on"]
	var cur: float = AccountNum.or0(on_in.get(id, null))
	var next: float = JsNum.math_max(0.0, JsNum.math_min(float((def["pts"] as Array).size()), cur + delta))
	var q: Dictionary = HeroBuild.build(acc_in, hero)
	var trial: Dictionary = saved(acc_in)
	if AccountNum.truthy(next):
		trial[id] = next
	else:
		trial.erase(id)
	if next > cur and (not is_open(acc_in, id) or not allowed(id, q)
			or sum(trial) > perk(acc_in, "vowCap")):
		return AccountActions._no(acc_in, "closed")
	var acc: Dictionary = acc_in.duplicate(true)
	var on: Dictionary = (acc["vows"] as Dictionary)["on"]
	if AccountNum.truthy(next):
		on[id] = next
	else:
		on.erase(id)
	return AccountActions._done(acc, next, 1)


## hall.js hallActs.vowClear: every vow unsworn (saved even when none was sworn).
static func vow_clear(acc_in: Dictionary, _ctx: AccountCtx) -> AccountActions.Result:
	var acc: Dictionary = acc_in.duplicate(true)
	(acc["vows"] as Dictionary)["on"] = {}
	return AccountActions._done(acc, null, 1)
