class_name SaveClean
extends RefCounted
## Turns a parsed save of any version into a clean account: meta.js metaUp (with metaSteps), metaRestore and its
## helpers (metaHero, metaItem, metaBag, metaDaily, metaCounts, metaRankRefund), then the cleaners of the features
## that own a saved field, in the JavaScript game's order: arsenal (arts.js), renown (ranks.js), vows (vows.js),
## ascent (ascent.js) and sav (saves.js). The aim is exact equality with the JavaScript game, key order included
## (JsJson.write then gives the same text): fields of the save come first in the save's order, the missing ones
## after them in the order the JavaScript code adds them; unknown fields pass through untouched; the version is
## never lowered. Nothing here reads or writes a file.

## What reading a save's text gave (meta.js metaLoad without the storage): status is "fresh" (no text), "unreadable"
## (not a JSON object: the JavaScript game sets the text aside and starts a fresh account), "ok", or "newer" (the
## save's version is above this code's: the account is played but must never be written over the stored text).
class Read:
	extends RefCounted
	var status: String = ""
	var version: float = 0.0
	var account: Dictionary = {}


var c: AccountContent


func _init(content: AccountContent = null) -> void:
	c = content if content != null else AccountContent.shared()


func read(text: String) -> Read:
	var r: Read = Read.new()
	if text == "":
		r.status = "fresh"
		r.account = fresh()
		return r
	var parsed: JsJson.Parsed = JsJson.parse(text)
	if not parsed.ok or not (parsed.value is Dictionary):
		r.status = "unreadable"
		r.account = fresh()
		return r
	var old: Dictionary = parsed.value
	r.version = version_of(old)
	r.status = "newer" if r.version > c.meta_v else "ok"
	r.account = restore(old)
	return r


## meta.js metaVer: a whole number >= 0, else 0.
## The save version made by the step that moved gear upgrades to the slots (2->3; old_gear's refund).
const GEAR_STEP_V: float = 3.0
## The save version made by the step that reset the Meridian Chart a second time (4->5; reset_v2_chart).
const CHART_RESET_V: float = 5.0


static func version_of(o: Variant) -> float:
	var v: Variant = AccountNum.at(o, "v")
	if v is float:
		var x: float = v
		if not is_inf(x) and not is_nan(x) and JsNum.math_floor(x) == x and x >= 0.0:
			return x
	return 0.0


## meta.js metaFresh: a new account (with every feature's field).
func fresh() -> Dictionary:
	var zero: float = 0.0
	var one: float = 1.0
	var hs: Array = []
	for i: int in c.heroes.size():
		hs.append({"level": one, "xp": zero, "stars": one, "shards": zero, "recruited": false})
	var equip: Dictionary = {}
	for s: String in c.slot_ids:
		equip[s] = zero
	var peril: Array = []
	for i: int in c.stages.size():
		peril.append(zero)
	var a: Dictionary = {"v": c.meta_v, "jade": zero, "best": zero, "fame": zero, "wins": zero, "stones": zero,
		"heroes": hs, "bag": [], "equip": equip, "pages": {}, "nextId": one, "peril": peril, "daily": null,
		"totals": _fresh_totals(), "tree": [], "seen": {}, "refund": zero, "arsenal": {"v": one, "keep": [], "fresh": []}}
	_clean_exts(a)
	# Its chart is the new one from the start (old_chart), and its upgrades are the slots' (old_gear).
	a["chartRefund"] = zero
	a[AccountGear.SLOTS_KEY] = AccountGear.slot_clean({})
	a["pills"] = zero
	return a


func _fresh_totals() -> Dictionary:
	var zero: float = 0.0
	return {"runs": zero, "kills": zero, "elites": zero, "items": zero, "bosses": zero}


## meta.js metaUp: a shallow copy with v first, the upgrade steps run, v set (never lowered).
func upgrade(old: Dictionary) -> Dictionary:
	var o: Dictionary = {"v": 0.0}
	for k: Variant in old:
		o[k] = old[k]
	var n: float = version_of(o)
	while n < c.meta_v:
		_step(int(n), o)
		n += 1.0
	old_chart(o)
	o["v"] = JsNum.math_max(c.meta_v, version_of(old))
	return o


## metaSteps[n]: frozen once shipped, like the JavaScript ones.
func _step(n: int, o: Dictionary) -> void:
	match n:
		0:
			# 0->1: arts a pre-wave-8 save already had stay unlocked for good.
			var ars: Variant = o.get("arsenal", null)
			if not (AccountNum.at(ars, "keep") is Array):
				var fr: Variant = AccountNum.at(ars, "fresh")
				o["arsenal"] = {"v": 1.0, "keep": c.keep_arts.duplicate(), "fresh": fr if fr is Array else []}
		1:
			# 1->2 (the port's own step; tests/godot/ref/account_ref.cjs PORT_STEPS is its JavaScript twin): the
			# Meridian Chart and the Renown ranks were redrawn. Nothing is done here: old_chart, after the steps, refunds
			# the old chart and records the old rank for a save of any version, since the version alone cannot tell
			# whether a save comes from the JavaScript game.
			pass
		2:
			# 2->3 (the port's own step; account_ref.cjs PORT_STEPS): gear upgrades moved from the items to the
			# slots. Nothing is done here: old_gear, at the end of restore, makes the slot levels and the refund for
			# a save without slotPlus. The new number keeps an older build of the port from writing over such a save.
			pass
		3:
			# 3->4 (the port's own step; account_ref.cjs PORT_STEPS): the gear rules of 21 December 2026 (tiers,
			# substats, rarities, merit). Nothing is done here: restore converts every item without a subs list
			# (AccountGear.convert_old), whatever the version.
			pass
		4:
			# 4->5 (the port's own step; account_ref.cjs PORT_STEPS): the Meridian Chart was redrawn again (the
			# owner, 21 December 2026), with every point of the chart and every prestige layer paid back once.
			reset_v2_chart(o)
		5:
			# 5->6 (the port's own step; account_ref.cjs PORT_STEPS[5]): hero levels are bought with Jade and pills,
			# and every hero's level and stars are reset once, with the refund (reset_heroes).
			reset_heroes(o)
		6:
			# 6->7 (the port's own step; account_ref.cjs PORT_STEPS[6]): the shards every hero holds are converted
			# once (convert_shards).
			convert_shards(o)
		_:
			push_error("SaveClean: no upgrade step %d" % n)


## The Meridian Chart was redrawn (the port's chart; the old one is frozen in data/account/chart_v1.json). A save's
## chartRefund field says its points are the new chart's: fresh() writes it, and this writes it once, with the Jade
## it gave back. A save without it (any save of the JavaScript game, whatever its version: a later JavaScript save
## step may number the save 2 or more without knowing of the port) holds the old chart's points: each is refunded
## at its old price, the list is emptied, and the Jade goes to jade and to refund (the lobby's notice). A save with
## no points gets the field and the refund of nothing. Run by upgrade after its steps, for every version.
## The Renown ranks were redrawn with the chart, so the same save also gets legacyRank, the rank index its Renown
## gave (the Ascent and vows the old table gave there stay open: Ranks.perk, account.json ranks.legacy), and
## rankNotice 1 when that rank had stat bonuses (ranks.old_bonus, now points of the chart) for the lobby's notice,
## and portNotice 1: the lobby's welcome to a player of the browser game, told once (AccountActions.port_notice_ack).
## The one risk left: a save that holds new-chart points but lost its chartRefund field (edited by hand, or
## written by a future JavaScript game that copies the port's points without the field) is taken for an old one,
## and its points are refunded at the old prices.
static func old_chart(o: Dictionary) -> void:
	if AccountNum.is_num(o.get("chartRefund", null)):
		return
	var c: AccountContent = AccountContent.shared()
	var k: float = rank_of(AccountNum.meta_int(o.get("fame", null)))
	o["legacyRank"] = k
	o["portNotice"] = 1.0
	var told: bool = false
	for r: Variant in c.ranks.get("old_bonus", []):
		told = told or k >= AccountContent.num(r as Dictionary, "k")
	if told:
		o["rankNotice"] = 1.0
	var jade: float = 0.0
	var tree_v: Variant = o.get("tree", null)
	if tree_v is Array and not (tree_v as Array).is_empty():
		var cost: Dictionary = c.old_chart_cost
		var seen_ids: Dictionary = {}
		for id: Variant in tree_v as Array:
			if id is String and not seen_ids.has(id):
				seen_ids[id] = true
				if cost.has(id):
					jade += AccountNum.f(cost[id])
		o["tree"] = []
		if jade > 0.0:
			o["jade"] = AccountNum.meta_int(o.get("jade", null)) + jade
			o["refund"] = AccountNum.meta_int(o.get("refund", null)) + jade
	o["chartRefund"] = jade


## The save step 4->5: the Meridian Chart was redrawn a second time (the hexagon of 21 December 2026; the chart
## before it is frozen in data/account/chart_v2.json). The owner: "we can simply reset the tree again and refund the
## players affected ... we'll do it like we did before the last time we overhauled the skill tree". Only a save of the
## port (one with chartRefund: its points are the second chart's) is reset here; a save of the JavaScript game has
## its points refunded at the first chart's prices by old_chart, after the steps, so no point is paid twice. Paid
## back, at the second chart's prices: each of its points in the save's list once, and the prestige layers as they
## stood (ChartPrestige.clean with the second chart: a branch's layers count only when its base points were all
## owned; every completed layer whole, and the points of the layer under way that are reachable from its gate). The
## list is emptied (when it holds anything), the prestige field removed, and the Jade goes to jade, to refund (the
## lobby's notice, as in old_chart) and to chartRefund (the notice's share that came from the chart). The step runs
## once, because the version it makes is 5. account_ref.cjs PORT_STEPS[4] is its twin.
static func reset_v2_chart(o: Dictionary) -> void:
	if not AccountNum.is_num(o.get("chartRefund", null)):
		return
	var c: AccountContent = AccountContent.shared()
	var nodes: Dictionary = c.v2_chart_nodes
	var own: Dictionary = {}
	var jade: float = 0.0
	var tree_v: Variant = o.get("tree", null)
	if tree_v is Array:
		for id: Variant in tree_v as Array:
			if id is String and not own.has(id) and nodes.has(id):
				own[id] = true
				jade += AccountContent.num(nodes[id] as Dictionary, "cost")
	jade += _v2_prestige_paid(o.get(ChartPrestige.KEY, null), own)
	if tree_v is Array and not (tree_v as Array).is_empty():
		o["tree"] = []
	o.erase(ChartPrestige.KEY)
	if jade > 0.0:
		o["jade"] = AccountNum.meta_int(o.get("jade", null)) + jade
		o["refund"] = AccountNum.meta_int(o.get("refund", null)) + jade
		o["chartRefund"] = AccountNum.meta_int(o.get("chartRefund", null)) + jade


## What the prestige field v had cost at the second chart's prices (reset_v2_chart), own the second chart's points
## owned. The second chart's prestige rules, from its frozen file: ChartPrestige's, step for step.
static func _v2_prestige_paid(v: Variant, own: Dictionary) -> float:
	if not v is Dictionary:
		return 0.0
	var c: AccountContent = AccountContent.shared()
	var data: Dictionary = AccountNum.meta_obj(c.v2_chart.get("prestige", null))
	var rule: Dictionary = AccountNum.meta_obj(data.get("cost", null))
	var branches: Array = c.v2_chart.get("branches", [])
	var pbs: Array = data.get("branches", [])
	var base: float = 0.0
	for id: Variant in c.v2_chart_nodes:
		base += AccountContent.num(c.v2_chart_nodes[id] as Dictionary, "cost")
	var limit: float = (float(AccountNum.SAFE_MAX_INT) - base) / float(pbs.size())
	var jade: float = 0.0
	for pbv: Variant in pbs:
		var pb: Dictionary = pbv
		var bid: String = str(pb["id"])
		var e: Dictionary = AccountNum.meta_obj((v as Dictionary).get(bid, null))
		if e.is_empty():
			continue
		var b: int = -1
		for i: int in branches.size():
			if str((branches[i] as Dictionary).get("id", "")) == bid:
				b = i
		var dear: float = 0.0
		var whole: bool = b >= 0
		for id: Variant in c.v2_chart_nodes:
			var n: Dictionary = c.v2_chart_nodes[id]
			if int(AccountContent.num(n, "branch")) == b:
				dear = maxf(dear, AccountContent.num(n, "cost"))
				whole = whole and own.has(id)
		if not whole:
			continue
		var pts: Array = pb.get("points", [])
		# The first point's price of each layer, and each layer's price, up to the most layers counted.
		var firsts: Array = [ChartPrestige.nice(AccountContent.num(rule, "start") * dear)]
		var layers: Array = []
		var sum: float = 0.0
		while layers.size() < ChartPrestige.LAYER_GUARD:
			if firsts.size() <= layers.size():
				firsts.append(ChartPrestige.nice(AccountContent.num(rule, "step") * AccountNum.f(firsts[firsts.size() - 1])))
			var lc: float = 0.0
			for p: Variant in pts:
				lc += _v2_cost(AccountNum.f(firsts[layers.size()]), AccountContent.num(p as Dictionary, "tier"), rule)
			sum += lc
			if not (sum <= limit):
				break
			layers.append(lc)
		var top: float = float(layers.size())
		var done: float = AccountNum.meta_int(e.get("done", null), 0.0, 0.0, top)
		var cur: Array = _v2_reachable(pts, e.get("cur", null)) if done < top else []
		if cur.size() == pts.size():
			done += 1.0
			cur = []
		for l: int in int(done):
			jade += AccountNum.f(layers[l])
		for pid: Variant in cur:
			for p: Variant in pts:
				if str((p as Dictionary)["id"]) == str(pid):
					jade += _v2_cost(AccountNum.f(firsts[int(done)]), AccountContent.num(p as Dictionary, "tier"), rule)
	return jade


## ChartPrestige.cost_of with the second chart's growth.
static func _v2_cost(first_cost: float, tier: float, rule: Dictionary) -> float:
	var x: float = first_cost
	for i: int in int(tier):
		x *= AccountContent.num(rule, "growth")
	return ChartPrestige.nice(x)


## ChartPrestige._reachable over the second chart's points pts.
static func _v2_reachable(pts: Array, v: Variant) -> Array:
	var by: Dictionary = {}
	for p: Variant in pts:
		by[str((p as Dictionary)["id"])] = p
	var known: Array = []
	if v is Array:
		for id: Variant in (v as Array):
			if id is String and not known.has(id) and by.has(id):
				known.append(id)
	var reach: Dictionary = {}
	var todo: Array = []
	for id: Variant in known:
		if AccountContent.num(by[id] as Dictionary, "tier") == 0.0:
			reach[id] = true
			todo.append(id)
	while not todo.is_empty():
		var id: Variant = todo.pop_back()
		for o: Variant in (by[id] as Dictionary).get("links", []):
			if known.has(o) and not reach.has(o):
				reach[o] = true
				todo.append(o)
	var out: Array = []
	for id: Variant in known:
		if reach.has(id):
			out.append(id)
	return out


## The rank index Renown fame gives (the last realm whose need it reaches), -1 below the first.
static func rank_of(fame: float) -> float:
	var k: float = -1.0
	var realms: Array = AccountContent.shared().realms
	for i: int in realms.size():
		if fame >= AccountContent.num(realms[i] as Dictionary, "need"):
			k = float(i)
	return k


## Save step 5->6 (the owner, 22 December 2026): every hero back to level 1 and one star, keeping recruited and every
## other field. Paid back: 30% of what the new prices ask for the levels it had (Jade 57 L + 100 and pills 7 + floor(L /
## 3) for level L to L + 1, each share rounded down), 30% of the Jade its stars cost (rounded down), and of the shards
## its stars cost a fifth (rounded down) as shards and the rest as pills. The numbers are frozen here, not read from the
## rules. heroRefund {jade, pills, shards} and heroNotice 1 tell the lobby once, when anything was paid back.
## account_ref.cjs PORT_STEPS[5] is its twin.
static func reset_heroes(o: Dictionary) -> void:
	if not o.get("heroes", null) is Array:
		return
	var star_shards: Array[float] = [10.0, 20.0, 40.0, 80.0]
	var star_jade: Array[float] = [50.0, 150.0, 1500.0, 4000.0]
	var jade: float = 0.0
	var pills: float = 0.0
	var shards: float = 0.0
	var any: bool = false
	var out: Array = []
	for raw: Variant in o["heroes"] as Array:
		if not raw is Dictionary:
			out.append(raw)
			continue
		var r: Dictionary = raw
		var stars: float = AccountNum.meta_int(r.get("stars", null), 1.0, 1.0, 5.0)
		var level: float = AccountNum.meta_int(r.get("level", null), 1.0, 1.0, stars * 10.0)
		var lj: float = 0.0
		var lp: float = 0.0
		var ss: float = 0.0
		var sj: float = 0.0
		var lv: float = 1.0
		while lv < level:
			lj += 57.0 * lv + 100.0
			lp += 7.0 + floorf(lv / 3.0)
			lv += 1.0
		for k: int in int(stars) - 1:
			ss += star_shards[k]
			sj += star_jade[k]
		var back: float = floorf(ss / 5.0)
		jade += floorf(lj * 0.3) + floorf(sj * 0.3)
		pills += floorf(lp * 0.3) + ss - back
		shards += back
		if level > 1.0 or stars > 1.0:
			any = true
		var h: Dictionary = r.duplicate()
		h["level"] = 1.0
		h["xp"] = 0.0
		h["stars"] = 1.0
		h["shards"] = AccountNum.meta_int(r.get("shards", null)) + back
		out.append(h)
	o["heroes"] = out
	if not any:
		return
	o["jade"] = AccountNum.meta_int(o.get("jade", null)) + jade
	o["pills"] = AccountNum.meta_int(o.get("pills", null)) + pills
	o["heroRefund"] = {"jade": jade, "pills": pills, "shards": shards}
	o["heroNotice"] = 1.0


## Save step 6->7 (the owner, 23 December 2026: "10% of existing shards to new hero shards and 40% to the new pill
## currency and the rest just goes away"): every hero's shards, including those step 5->6 paid back for its stars,
## become a tenth (rounded down) as its shards and two fifths (rounded down) as the account's pills; the rest is gone.
## The numbers are frozen here. shardRefund {from, shards, pills} and shardNotice 1 tell the lobby once, when any hero
## held a shard. account_ref.cjs PORT_STEPS[6] is its twin.
static func convert_shards(o: Dictionary) -> void:
	if not o.get("heroes", null) is Array:
		return
	var from: float = 0.0
	var kept: float = 0.0
	var pills: float = 0.0
	var out: Array = []
	for raw: Variant in o["heroes"] as Array:
		if not raw is Dictionary:
			out.append(raw)
			continue
		var h: Dictionary = (raw as Dictionary).duplicate()
		var s: float = AccountNum.meta_int(h.get("shards", null))
		var keep: float = floorf(s * 0.1)
		from += s
		pills += floorf(s * 0.4)
		# A hero at five stars has no use for shards: its tenth is paid as two pills a shard (frozen here; later
		# shards follow account.json levels.max_star_pills, AccountActions.spill_max_shards).
		if AccountNum.meta_int(h.get("stars", null)) >= 5.0:
			pills += keep * 2.0
			keep = 0.0
		else:
			kept += keep
		h["shards"] = keep
		out.append(h)
	o["heroes"] = out
	if from <= 0.0:
		return
	o["pills"] = AccountNum.meta_int(o.get("pills", null)) + pills
	o["shardRefund"] = {"from": from, "shards": kept, "pills": pills}
	o["shardNotice"] = 1.0


## Whether old_chart refunds points in old (a parsed save, before its upgrade), or the step 4->5 resets its chart or
## its prestige layers (reset_v2_chart), so the store writes it back at once.
static func refunds_chart(old: Dictionary) -> bool:
	var t: Variant = old.get("tree", null)
	var has_points: bool = t is Array and not (t as Array).is_empty()
	if not AccountNum.is_num(old.get("chartRefund", null)):
		return has_points
	return version_of(old) < CHART_RESET_V and (has_points or old.has(ChartPrestige.KEY))


## meta.js metaRestore: any parsed save -> a clean account. old is not changed; fields this code does not know are
## the same values as in old (shared, as Object.assign shares them).
func restore(old_in: Dictionary) -> Dictionary:
	var old: Dictionary = upgrade(old_in)
	var fr: Dictionary = fresh()
	var a: Dictionary = old.duplicate()
	var bag: Array = []
	var next: float = _bag(old.get("bag", null), old.get("nextId", null), bag)
	for k: String in ["jade", "best", "fame", "wins", "stones"]:
		a[k] = AccountNum.meta_int(old.get(k, null))
	var old_heroes: Array = []
	if old.get("heroes", null) is Array:
		old_heroes = old["heroes"]
	var hs: Array = []
	var fresh_heroes: Array = fr["heroes"]
	for i: int in fresh_heroes.size():
		hs.append(hero(AccountNum.item(old_heroes, i)))
	for i: int in range(fresh_heroes.size(), old_heroes.size()):
		hs.append(hero(old_heroes[i]))
	a["heroes"] = hs
	a["bag"] = bag
	a["nextId"] = next
	var old_equip: Variant = old.get("equip", null)
	var equip: Dictionary = {}
	for s: String in c.slot_ids:
		var want: Variant = AccountNum.at(old_equip, s)
		var found: bool = false
		for it: Dictionary in bag:
			if it["slot"] == s and AccountNum.same(it["id"], want):
				found = true
				break
		equip[s] = want if found else 0.0
	a["equip"] = equip
	a["pages"] = counts(old.get("pages", null))
	var peril: Array = []
	var old_peril: Variant = old.get("peril", null)
	var fresh_peril: Array = fr["peril"]
	for i: int in fresh_peril.size():
		peril.append(AccountNum.meta_int(AccountNum.at(old_peril, str(i)), 0.0, 0.0, AccountContent.num(c.clean, "peril_max")))
	# The endless stages: the stages past the sixth keep their Tribulations while each is cleared, up to stage_max
	# (a save from before them has six, and loads as it was).
	if old_peril is Array:
		var op: Array = old_peril
		var most: int = mini(op.size(), int(AccountContent.num(c.clean, "stage_max")))
		for i: int in range(fresh_peril.size(), most):
			var v: float = AccountNum.meta_int(op[i], 0.0, 0.0, AccountContent.num(c.clean, "peril_max"))
			if not (v >= 1.0):
				break
			peril.append(v)
	a["peril"] = peril
	a["daily"] = daily(old.get("daily", null))
	var totals: Dictionary = fr["totals"]
	var extra: Dictionary = counts(old.get("totals", null))
	for k: Variant in extra:
		totals[k] = extra[k]
	a["totals"] = totals
	var tree: Array = []
	var seen_ids: Dictionary = {}
	if old.get("tree", null) is Array:
		var old_tree: Array = old["tree"]
		for id: Variant in old_tree:
			if id is String and not seen_ids.has(id):
				seen_ids[id] = true
				tree.append(id)
	a["tree"] = tree
	var seen: Dictionary = {}
	var old_seen: Dictionary = AccountNum.meta_obj(old.get("seen", null))
	for k: Variant in old_seen:
		if AccountNum.truthy(old_seen[k]):
			seen[k] = true
	a["seen"] = seen
	var refund: float = 0.0
	if old.get("ranks", null) is Array:
		var ranks: Array = old["ranks"]
		refund = rank_refund(ranks)
	a.erase("ranks")
	a["jade"] = AccountNum.f(a["jade"]) + refund
	a["refund"] = AccountNum.meta_int(old.get("refund", null)) + refund
	a["v"] = old["v"]
	# legacyRank is never above the rank the account's own Renown gives (account_ref.cjs, metaRestore).
	var lr: Variant = a.get("legacyRank", null)
	if AccountNum.is_num(lr) and AccountNum.f(lr) > rank_of(AccountNum.f(a["fame"])):
		a["legacyRank"] = rank_of(AccountNum.f(a["fame"]))
	_clean_exts(a)
	# The prestige layers (ChartPrestige.clean): one optional field, removed when nothing is left of it.
	if a.has(ChartPrestige.KEY):
		var pr: Variant = ChartPrestige.clean(a[ChartPrestige.KEY], a)
		if pr == null:
			a.erase(ChartPrestige.KEY)
		else:
			a[ChartPrestige.KEY] = pr
	# The slots' upgrade levels: cleaned when the save has them, made once from the items when it has not.
	if a.get(AccountGear.SLOTS_KEY, null) is Dictionary:
		a[AccountGear.SLOTS_KEY] = AccountGear.slot_clean(a[AccountGear.SLOTS_KEY])
	else:
		old_gear(a, version_of(old_in) < GEAR_STEP_V)
	# Items from before the gear rules of 21 December 2026 are made new once, at their slot's level (convert_old).
	var converted: bool = false
	for v: Variant in bag:
		var it: Dictionary = v
		if not AccountGear.is_new(it):
			AccountGear.convert_old(it, AccountGear.slot_level(a, str(it["slot"])))
			converted = true
	if converted:
		a["slotNotice"] = 1.0
	# Bone-Tempering Pills, the account's one pool (account_ref.cjs portLevels: cleaned last).
	a["pills"] = AccountNum.meta_int(a.get("pills", null))
	return a


## Gear upgrades moved from the items to the equipment slots (the owner, 21 December 2026; AccountGear). Run once, by
## restore, on a clean account a without the slotPlus field (every save made before the move: the JavaScript game's
## and the port's up to version 2); slotPlus is the record that it ran, and restore only cleans it afterwards, so it
## never runs twice on one account. Nobody loses their best upgrade, and nothing spent is lost:
##   - each slot's level is the highest plus among the bag's items of that slot (0 when none);
##   - the item that gave it counts as moved to the slot: the worn item when it has that plus, else the first such
##     item in the bag;
##   - every other item's enhancing is paid back at the old per-item prices (AccountGear.item_spent: meta.js
##     enhanceCost summed over its levels), Spirit Stones to stones and Jade to jade.
## Written: slotPlus, slotRefund {stones, jade} (what was paid back), and slotNotice 1 when any item had a plus (the
## lobby tells of the change once: AccountActions.slot_notice_ack). Items keep their plus and spent, which nothing
## else reads. The refund belongs to the save step 2->3 (refund: the save was read at a version below 3): a save of
## version 3 or more has been through it, so one whose slotPlus was lost or damaged gets its slot levels made again
## from its items and is paid nothing twice. account_ref.cjs __oldGear is its JavaScript twin.
static func old_gear(a: Dictionary, refund: bool = true) -> void:
	var c: AccountContent = AccountContent.shared()
	var levels: Dictionary = {}
	for s: String in c.slot_ids:
		levels[s] = 0.0
	var kept: Dictionary = {}
	var stones: float = 0.0
	var jade: float = 0.0
	var any: bool = false
	var equip: Dictionary = AccountNum.meta_obj(a.get("equip", null))
	for v: Variant in a.get("bag", []):
		var it: Dictionary = v
		var plus: float = AccountNum.f(it.get("plus", null))
		if not (plus > 0.0):
			continue
		any = true
		var spent: Dictionary = AccountGear.item_spent(it)
		stones += AccountNum.f(spent["stones"])
		jade += AccountNum.f(spent["jade"])
		var slot: String = str(it["slot"])
		var worn: bool = AccountNum.same(equip.get(slot, null), it["id"])
		var k: Dictionary = kept.get(slot, {})
		if k.is_empty() or plus > AccountNum.f(k["plus"]) or (plus == AccountNum.f(k["plus"]) and worn and not k["worn"]):
			kept[slot] = {"plus": plus, "spent": spent, "worn": worn}
	for s: String in c.slot_ids:
		if kept.has(s):
			var k: Dictionary = kept[s]
			levels[s] = k["plus"]
			stones -= AccountNum.f((k["spent"] as Dictionary)["stones"])
			jade -= AccountNum.f((k["spent"] as Dictionary)["jade"])
	if not refund:
		stones = 0.0
		jade = 0.0
		any = false
	a["stones"] = AccountNum.f(a.get("stones", null)) + stones
	a["jade"] = AccountNum.f(a.get("jade", null)) + jade
	a[AccountGear.SLOTS_KEY] = levels
	a["slotRefund"] = {"stones": stones, "jade": jade}
	if any:
		a["slotNotice"] = 1.0


## Whether restore runs old_gear on old (a parsed save, before its upgrade) or converts one of its items (an item
## with a slot and no subs list: convert_old), so the store writes the result at once.
static func moves_gear(old: Dictionary) -> bool:
	if not (old.get(AccountGear.SLOTS_KEY, null) is Dictionary):
		return true
	var bag: Variant = old.get("bag", null)
	if bag is Array:
		for e: Variant in bag:
			if e is Dictionary and (e as Dictionary).get("slot", null) is String \
					and not ((e as Dictionary).get("subs", null) is Array):
				return true
	return false


## meta.js metaHero
func hero(raw: Variant) -> Dictionary:
	var o: Dictionary = AccountNum.meta_obj(raw)
	var cl: Dictionary = c.clean
	var stars: float = AccountNum.meta_int(o.get("stars", null), AccountContent.num(cl, "stars_min"),
			AccountContent.num(cl, "stars_min"), AccountContent.num(cl, "stars_max"))
	var h: Dictionary = o.duplicate()
	h["level"] = AccountNum.meta_int(o.get("level", null), 1.0, 1.0, stars * AccountContent.num(cl, "level_per_star"))
	h["xp"] = AccountNum.meta_int(o.get("xp", null))
	h["stars"] = stars
	h["shards"] = AccountNum.meta_int(o.get("shards", null))
	h["recruited"] = AccountNum.truthy(o.get("recruited", null))
	return h


## meta.js metaItem: a clean item, or null when its slot is unknown.
func item(raw: Variant) -> Variant:
	var o: Dictionary = AccountNum.meta_obj(raw)
	var slot_v: Variant = o.get("slot", null)
	if not (slot_v is String) or not c.slot_by_id.has(slot_v):
		return null
	var slot: Dictionary = c.slot_by_id[slot_v]
	var cl: Dictionary = c.clean
	var affixes: Array = []
	if o.get("affixes", null) is Array:
		var list: Array = o["affixes"]
		for e: Variant in list:
			if not (e is Array):
				continue
			var a: Array = e
			var key: Variant = AccountNum.item(a, 0)
			var k: String = AccountNum.prop_key(key)
			if not c.stats.has(k):
				continue
			var st: Dictionary = c.stats[k]
			if not AccountNum.truthy(st.get("roll", null)) or not AccountGear.rolls_on(st, str(slot_v)):
				continue
			var fac: Variant = AccountNum.item(a, 1)
			if not AccountNum.is_num(fac):
				continue
			affixes.append([key, JsNum.math_min(AccountContent.num(cl, "factor_max"),
					JsNum.math_max(AccountContent.num(cl, "factor_min"), AccountNum.f(fac)))])
	var it: Dictionary = o.duplicate()
	it["id"] = AccountNum.meta_int(o.get("id", null))
	if o.get("subs", null) is Array:
		# An item of the gear rules of 21 December 2026 (data/account/gear.json): its rarity and tier from those
		# lists, its substats each a known gear stat that may be on this slot, with a number from 0 to sub_max, at
		# most subs_most of them. An item from before keeps the old limits here and is converted by restore.
		var g: Dictionary = c.gear2
		it["rarity"] = AccountNum.meta_int(o.get("rarity", null), 0.0, 0.0, float(c.rarities.size() - 1))
		it["tier"] = AccountNum.meta_int(o.get("tier", null), 1.0, 1.0, AccountContent.num(g, "tier_max"))
		it["subs"] = _subs(o["subs"] as Array, str(slot_v))
		affixes = []
	else:
		it["rarity"] = AccountNum.meta_int(o.get("rarity", null), 0.0, 0.0, AccountContent.num(cl, "rarity_max"))
		it["tier"] = AccountNum.meta_int(o.get("tier", null), AccountContent.num(cl, "tier_min"),
				AccountContent.num(cl, "tier_min"), AccountContent.num(cl, "tier_max"))
	it["plus"] = AccountNum.meta_int(o.get("plus", null), 0.0, 0.0, AccountContent.num(cl, "plus_max"))
	it["spent"] = AccountNum.meta_int(o.get("spent", null))
	it["affixes"] = affixes
	var name: Variant = o.get("name", null)
	var bases: Array = slot["bases"]
	it["name"] = name if name is String and str(name) != "" else bases[0]
	it["locked"] = AccountNum.truthy(o.get("locked", null))
	it["fresh"] = AccountNum.truthy(o.get("fresh", null))
	var known: bool = false
	var us: Array = c.uniques[slot_v]
	for u: Dictionary in us:
		if AccountNum.same(u["id"], it.get("unique", null)):
			known = true
	if not known:
		it.erase("unique")
	return it


## The clean substats of a saved list (item): [stat key, value] pairs whose key is one of gear.json subs that may be
## on slot slot_id and whose value is a finite number (clamped to 0..sub_max), at most subs_most of them.
func _subs(raw: Array, slot_id: String) -> Array:
	var g: Dictionary = c.gear2
	var ranges: Dictionary = g["subs"]
	var out: Array = []
	for e: Variant in raw:
		if float(out.size()) >= AccountContent.num(g, "subs_most"):
			break
		if not (e is Array):
			continue
		var a: Array = e
		var key: Variant = AccountNum.item(a, 0)
		if not (key is String) or not ranges.has(key) or not AccountGear.rolls_on(c.stats[key] as Dictionary, slot_id):
			continue
		var v: Variant = AccountNum.item(a, 1)
		if not AccountNum.is_num(v) or not is_finite(AccountNum.f(v)):
			continue
		out.append([key, JsNum.math_min(AccountContent.num(g, "sub_max"), JsNum.math_max(0.0, AccountNum.f(v)))])
	return out


## meta.js metaBag: fills bag with the clean items (unreadable ones dropped, missing or repeated ids renumbered) and
## returns the next free id.
func _bag(raw: Variant, saved_next: Variant, bag: Array) -> float:
	if raw is Array:
		var list: Array = raw
		for e: Variant in list:
			var it: Variant = item(e)
			if it != null:
				bag.append(it)
	var top: float = 0.0
	for it: Dictionary in bag:
		top = JsNum.math_max(top, AccountNum.f(it["id"]))
	var next: float = JsNum.math_max(AccountNum.meta_int(saved_next, 1.0, 1.0), 1.0 + top)
	var ids: Dictionary = {}
	for it: Dictionary in bag:
		var id: float = it["id"]
		if id == 0.0 or ids.has(id):
			it["id"] = next
			next += 1.0
		ids[it["id"]] = true
	return next


## meta.js metaCounts: the non-negative numbers of a saved {key: count} object.
static func counts(raw: Variant) -> Dictionary:
	var out: Dictionary = {}
	var o: Dictionary = AccountNum.meta_obj(raw)
	for k: Variant in o:
		var v: Variant = o[k]
		if AccountNum.is_num(v) and AccountNum.f(v) >= 0.0:
			out[k] = v
	return out


## meta.js metaDaily: the daily record when it is intact, else null.
func daily(raw: Variant) -> Variant:
	var d: Dictionary = AccountNum.meta_obj(raw)
	if not (d.get("day", null) is String) or not (d.get("list", null) is Array):
		return null
	var raw_list: Array = d["list"]
	if raw_list.is_empty():
		return null
	var list: Array = []
	for e: Variant in raw_list:
		var b: Dictionary = AccountNum.meta_obj(e)
		var t: Variant = b.get("type", null)
		if not (t is String and c.bounty_types.has(t)) or not (AccountNum.meta_int(b.get("goal", null)) > 0.0):
			return null
		list.append(b)
	var out_list: Array = []
	for b: Dictionary in list:
		out_list.append({"type": b["type"], "goal": b.get("goal", null), "claimed": AccountNum.truthy(b.get("claimed", null))})
	return {"day": d["day"], "list": out_list, "stats": counts(d.get("stats", null)), "bonus": AccountNum.truthy(d.get("bonus", null))}


## meta.js metaRankRefund: the Jade an old (v1/v2) `ranks` list is worth.
func rank_refund(ranks: Array) -> float:
	var jade: float = 0.0
	for i: int in c.old_ranks.size():
		var row: Dictionary = c.old_ranks[i]
		var prices: Array = row["prices"]
		var n: float = AccountNum.meta_int(AccountNum.item(ranks, i), 0.0, 0.0, AccountContent.num(row, "top"))
		var r: int = 0
		while float(r) < n:
			jade += AccountNum.f(prices[r])
			r += 1
	return jade


## meta.js metaExtAll with the five cleaners: a field that is missing gets its fresh value.
func _clean_exts(a: Dictionary) -> void:
	a["arsenal"] = _arsenal(a["arsenal"]) if a.has("arsenal") else {"v": 1.0, "keep": null, "fresh": []}
	a["renown"] = _renown(a["renown"]) if a.has("renown") else {"paid": c.renown_first_paid, "echo": 0.0}
	a["vows"] = _vows(a["vows"]) if a.has("vows") else _vows_fresh()
	a["ascent"] = _ascent(a["ascent"]) if a.has("ascent") else _ascent_fresh()
	a["sav"] = _sav(a["sav"]) if a.has("sav") else {"id": "", "n": 0.0, "at": 0.0, "play": 0.0}


## arts.js artArsIds: unique strings, at most 64; null when raw is not a list.
static func _ars_ids(raw: Variant) -> Variant:
	if not (raw is Array):
		return null
	var list: Array = raw
	var out: Array = []
	var seen: Dictionary = {}
	for id: Variant in list:
		if id is String and not seen.has(id):
			seen[id] = true
			out.append(id)
	return out.slice(0, 64)


func _arsenal(raw: Variant) -> Dictionary:
	var fr: Variant = _ars_ids(AccountNum.at(raw, "fresh"))
	return {"v": 1.0, "keep": _ars_ids(AccountNum.at(raw, "keep")), "fresh": fr if fr != null else []}


func _renown(raw: Variant) -> Dictionary:
	var first: float = c.renown_first_paid
	return {"paid": AccountNum.meta_int(AccountNum.at(raw, "paid"), first, first, float(c.realms.size() - 1)),
		"echo": AccountNum.meta_int(AccountNum.at(raw, "echo"), 0.0, 0.0)}


func _vows_fresh() -> Dictionary:
	var best: Array = []
	for i: int in int(AccountContent.num(c.clean, "vow_best")):
		best.append(0.0)
	return {"on": {}, "best": best, "seals": {}}


func _vows(raw: Variant) -> Dictionary:
	var on: Dictionary = {}
	var seals: Dictionary = {}
	var src: Dictionary = AccountNum.meta_obj(AccountNum.at(raw, "on"))
	var sl: Dictionary = AccountNum.meta_obj(AccountNum.at(raw, "seals"))
	for id: String in c.vow_pts:
		var pts: Array = c.vow_pts[id]
		var d: float = AccountNum.meta_int(src.get(id, null), 0.0, 0.0, float(pts.size()))
		if d != 0.0:
			on[id] = d
		var s: float = AccountNum.meta_int(sl.get(id, null), 0.0, 0.0, float(pts.size()))
		if s != 0.0:
			seals[id] = s
	var b: Array = []
	if AccountNum.at(raw, "best") is Array:
		b = AccountNum.at(raw, "best")
	var best: Array = []
	for i: int in int(AccountContent.num(c.clean, "vow_best")):
		best.append(AccountNum.meta_int(AccountNum.item(b, i), 0.0, 0.0, AccountContent.num(c.clean, "vow_best_max")))
	_vow_trim(on, AccountContent.num(c.clean, "vow_cap"))
	return {"on": on, "best": best, "seals": seals}


func _vow_cost(id: String, d: float) -> float:
	if d == 0.0:
		return 0.0
	var pts: Array = c.vow_pts[id]
	return AccountNum.f(pts[int(d) - 1])


## vows.js vowTrim: drops the most expensive vow (the first of equals) until the total fits the cap.
func _vow_trim(on: Dictionary, cap: float) -> void:
	while true:
		var sum: float = 0.0
		for id: String in on:
			sum += _vow_cost(id, AccountNum.f(on[id]))
		if not (sum > cap):
			return
		var worst: String = ""
		for id: String in on:
			if worst == "" or _vow_cost(id, AccountNum.f(on[id])) > _vow_cost(worst, AccountNum.f(on[worst])):
				worst = id
		on.erase(worst)


func _ascent_fresh() -> Dictionary:
	return _ascent({})


func _ascent(raw: Variant) -> Dictionary:
	var o: Dictionary = AccountNum.meta_obj(raw)
	var cl: Dictionary = c.clean
	var top: float = AccountContent.num(cl, "ascent_max")
	return {"best": _ascent_list(o.get("best", null), maxi(int(AccountContent.num(cl, "ascent_best")), c.stages.size()), top),
		"hero": _ascent_list(o.get("hero", null), c.heroes.size(), top),
		"climbs": AccountNum.meta_int(o.get("climbs", null)), "floors": AccountNum.meta_int(o.get("floors", null))}


static func _ascent_list(a: Variant, n: int, top: float) -> Array:
	var out: Array = []
	var list: Array = a if a is Array else []
	for i: int in n:
		out.append(AccountNum.meta_int(AccountNum.item(list, i), 0.0, 0.0, top))
	return out


func _sav(raw: Variant) -> Dictionary:
	var raw_id: Variant = AccountNum.at(raw, "id")
	var id: String = raw_id if raw_id is String else ""
	return {"id": id if _sav_id_ok(id) else "", "n": AccountNum.meta_int(AccountNum.at(raw, "n")),
		"at": AccountNum.meta_int(AccountNum.at(raw, "at")), "play": AccountNum.meta_int(AccountNum.at(raw, "play"))}


## /^[a-z0-9]{1,24}$/
func _sav_id_ok(id: String) -> bool:
	if id.length() < 1 or id.length() > int(AccountContent.num(c.clean, "sav_id_max")):
		return false
	for j: int in id.length():
		var ch: int = id.unicode_at(j)
		if not ((ch >= 97 and ch <= 122) or (ch >= 48 and ch <= 57)):
			return false
	return true
