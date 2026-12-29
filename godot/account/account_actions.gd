class_name AccountActions
extends RefCounted
## The account's named actions (inventory account.md, "Future named actions"): each takes an account and its
## arguments and gives back a Result holding a new account (the one given is never changed) or a refusal with the
## reason in a word. No node, clock, page or global randomness inside: the world comes in as an AccountCtx. Each
## follows the JavaScript game's own function (meta.js, tree.js, hall.js, ranks.js, arts.js) step by step, so the
## same account, arguments, random values and day give the same save text.
##
## Not here yet: the Vows' set and clear (they come with the Vows slice) and the Ascent's banking.


class Result extends RefCounted:
	## Whether the action happened. A refusal keeps the account it was given.
	var ok: bool = false
	var account: Dictionary = {}
	## Why it was refused, in one word ("" when it happened).
	var reason: String = ""
	## What the action hands back (a hero, an item, a refund, notes...), or null.
	var value: Variant = null
	## How many times the JavaScript game writes the save for this action (each write stamps it once).
	var writes: int = 1


static func _done(acc: Dictionary, value: Variant = null, writes: int = 1) -> Result:
	var r: Result = Result.new()
	r.ok = true
	r.account = acc
	r.value = value
	r.writes = writes
	return r


static func _no(acc: Dictionary, reason: String) -> Result:
	var r: Result = Result.new()
	r.account = acc
	r.reason = reason
	r.writes = 0
	return r


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _a(key: String) -> float:
	return AccountContent.num(_c().actions, key)


static func _hero(acc: Dictionary, i: int) -> Dictionary:
	var hs: Array = acc.get("heroes", [])
	var h: Variant = AccountNum.item(hs, i)
	if h is Dictionary:
		var d: Dictionary = h
		return d
	return {}


## meta.js itemById: the bag's item with this id (empty when none).
static func _item(acc: Dictionary, id: float) -> Dictionary:
	var bag: Array = acc.get("bag", [])
	for v: Variant in bag:
		if v is Dictionary and AccountNum.same(AccountNum.at(v, "id"), id):
			var it: Dictionary = v
			return it
	return {}


static func _is_equipped(acc: Dictionary, it: Dictionary) -> bool:
	var eq: Dictionary = AccountNum.meta_obj(acc.get("equip", null))
	return AccountNum.same(eq.get(str(it["slot"]), null), it["id"])


# ---- Heroes ----

## meta.js gainHeroXp(i, xp) once added the XP and the levels it paid for. Runs give no hero experience now (the
## owner, 22 December 2026: levels are bought, level_buy; account_ref.cjs portLevels), so it does nothing. Returns 0.
static func gain_hero_xp(_acc: Dictionary, _i: int, _xp: float) -> int:
	return 0


## What level L to L + 1 costs: {jade, pills} (account.json rules.levels; account_ref.cjs __lvJade, __lvPills).
static func level_cost(level: float) -> Dictionary:
	var lv: Dictionary = _c().levels
	return {"jade": AccountContent.num(lv, "jade_per") * level + AccountContent.num(lv, "jade_base"),
		"pills": AccountContent.num(lv, "pills_base") + JsNum.math_floor(level / AccountContent.num(lv, "pills_div"))}


## Whether hero i can buy its next level: below its level cap (10 a star), with the Jade and the pills.
static func can_level(acc: Dictionary, i: int) -> bool:
	var h: Dictionary = _hero(acc, i)
	if h.is_empty() or AccountNum.f(h.get("level", null)) >= AccountProgress.level_cap(h):
		return false
	var cost: Dictionary = level_cost(AccountNum.f(h["level"]))
	return AccountNum.f(acc.get("jade", null)) >= AccountNum.f(cost["jade"]) \
			and AccountNum.f(acc.get("pills", null)) >= AccountNum.f(cost["pills"])


## The hero page's level buy (account_ref.cjs __levelBuy): one level for its Jade and Bone-Tempering Pills.
static func level_buy(acc_in: Dictionary, ctx: AccountCtx, i: int) -> Result:
	if not can_level(acc_in, i):
		return _no(acc_in, "cannot")
	var acc: Dictionary = acc_in.duplicate(true)
	var h: Dictionary = _hero(acc, i)
	var before: Dictionary = {"level": h["level"], "stars": h["stars"]}
	var cost: Dictionary = level_cost(AccountNum.f(h["level"]))
	acc["jade"] = AccountNum.f(acc["jade"]) - AccountNum.f(cost["jade"])
	acc["pills"] = AccountNum.f(acc["pills"]) - AccountNum.f(cost["pills"])
	h["level"] = AccountNum.f(h["level"]) + 1.0
	# The arts the new level opens are marked New on the hero page, as a star's are (ascend).
	var got: PackedStringArray = AccountArsenal.unlocks_between(acc, i, before, h, ctx.stored)
	if not got.is_empty():
		AccountArsenal.add_fresh(acc, got)
	return _done(acc)


## The hero's starting weapons (rules.start heroes[i]): [{id, stars}], the stars each opens at.
static func start_row(i: int) -> Array:
	var hs: Array = _c().start.get("heroes", [])
	var row: Variant = AccountNum.item(hs, i)
	if row is Array:
		var r: Array = row
		return r
	return []


## The weapon hero i starts a run with: the one chosen on the hero page while its stars still open it, else the
## first of the row (the signature). stars_in >= 0: the stars the run counts (a vow's peak may leave them out).
static func start_weapon(acc: Dictionary, i: int, stars_in: float = -1.0) -> String:
	var row: Array = start_row(i)
	if row.is_empty():
		return ""
	var h: Dictionary = _hero(acc, i)
	var pick: Variant = h.get("start", null)
	var stars: float = AccountNum.f(h.get("stars", 1.0)) if stars_in < 0.0 else stars_in
	for w: Variant in row:
		var d: Dictionary = w
		if pick is String and str(d["id"]) == str(pick) and stars >= AccountNum.f(d["stars"]):
			return str(pick)
	var first: Dictionary = row[0]
	return str(first["id"])


## The starting weapon is chosen on the hero page: one of the hero's three, open at its stars (account_ref.cjs
## __startPick). Kept in the hero's start field.
static func start_pick(acc_in: Dictionary, _ctx: AccountCtx, i: int, id: String) -> Result:
	var h0: Dictionary = _hero(acc_in, i)
	if h0.is_empty():
		return _no(acc_in, "no hero")
	var ok: bool = false
	for w: Variant in start_row(i):
		var d: Dictionary = w
		if str(d["id"]) == id and AccountNum.f(h0.get("stars", 1.0)) >= AccountNum.f(d["stars"]):
			ok = true
	var cur: Variant = h0.get("start", null)
	if not ok or (cur is String and str(cur) == id):
		return _no(acc_in, "cannot")
	var acc: Dictionary = acc_in.duplicate(true)
	_hero(acc, i)["start"] = id
	return _done(acc)


## A dropped shard count after the cut (rules.levels shard_div: a fifth, rounded down), for a hero with no record.
static func shard_cut(n: float) -> float:
	return JsNum.math_floor(n / AccountContent.num(_c().levels, "shard_div"))


## The whole shards hero record h gets for n dropped ones after the cut to a fifth: the old shards left over are kept
## in h.shardPart (0 to shard_div - 1) and count towards the next, so nothing is lost to rounding (account_ref.cjs
## __shardGive is its twin).
static func shard_give(h: Dictionary, n: float) -> float:
	var d: float = AccountContent.num(_c().levels, "shard_div")
	var t: float = AccountNum.meta_int(h.get("shardPart", null), 0.0, 0.0, d - 1.0) + n
	var g: float = JsNum.math_floor(t / d)
	h["shardPart"] = t - g * d
	return g


## The owner, 23 December 2026: a hero at the most stars has no use for shards, so every shard such a hero holds
## becomes account.json levels.max_star_pills Bone-Tempering Pills. Called wherever shards are given or a hero
## reaches the top star. Returns the pills paid (account_ref.cjs __spill).
static func spill_max_shards(acc: Dictionary) -> float:
	if not acc.get("heroes", null) is Array:
		return 0.0
	var paid: float = 0.0
	for hv: Variant in acc["heroes"] as Array:
		if hv is Dictionary:
			paid += spill_hero(hv as Dictionary)
	if paid > 0.0:
		acc["pills"] = AccountNum.f(acc.get("pills", 0.0)) + paid
	return paid


## The pills hero record h's shards are worth when it is at the most stars (its shards then set to 0), else 0.
## The account's pills are the caller's to pay.
static func spill_hero(h: Dictionary) -> float:
	var s: float = AccountNum.f(h.get("shards", null))
	if s <= 0.0 or AccountNum.f(h.get("stars", null)) < AccountNum.f(_c().clean.get("stars_max", 5.0)):
		return 0.0
	h["shards"] = 0.0
	return s * AccountContent.num(_c().levels, "max_star_pills")


## The one-time welcome to a player whose account came from the browser game (portNotice, SaveClean.old_chart) is
## marked told.
static func port_notice_ack(acc_in: Dictionary, _ctx: AccountCtx) -> Result:
	if not AccountNum.truthy(acc_in.get("portNotice", null)):
		return _no(acc_in, "nothing")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["portNotice"] = 0.0
	return _done(acc, null)


## The one-time notice of the heroes' reset (save step 5->6) is marked told. value: heroRefund {jade, pills, shards}.
static func hero_notice_ack(acc_in: Dictionary, _ctx: AccountCtx) -> Result:
	if not AccountNum.truthy(acc_in.get("heroNotice", null)):
		return _no(acc_in, "nothing")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["heroNotice"] = 0.0
	var paid: Dictionary = AccountNum.meta_obj(acc.get("heroRefund", null))
	return _done(acc, {"jade": AccountNum.meta_int(paid.get("jade", null)), "pills": AccountNum.meta_int(paid.get("pills", null)),
		"shards": AccountNum.meta_int(paid.get("shards", null))})


## The one-time notice of the shards' conversion (save step 6->7) is marked told. value: shardRefund {from, shards, pills}.
static func shard_notice_ack(acc_in: Dictionary, _ctx: AccountCtx) -> Result:
	if not AccountNum.truthy(acc_in.get("shardNotice", null)):
		return _no(acc_in, "nothing")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["shardNotice"] = 0.0
	var paid: Dictionary = AccountNum.meta_obj(acc.get("shardRefund", null))
	return _done(acc, {"from": AccountNum.meta_int(paid.get("from", null)), "shards": AccountNum.meta_int(paid.get("shards", null)),
		"pills": AccountNum.meta_int(paid.get("pills", null))})


## meta.js canAscend(i).
static func can_ascend(acc: Dictionary, i: int) -> bool:
	var h: Dictionary = _hero(acc, i)
	if h.is_empty() or AccountNum.f(h.get("stars", null)) >= AccountNum.f(_c().clean.get("stars_max", 0.0)):
		return false
	var cost: Dictionary = AccountProgress.star_cost(AccountNum.f(h.get("stars", null)))
	return not cost.is_empty() and AccountNum.f(h.get("shards", null)) >= AccountNum.f(cost["shards"]) \
			and AccountNum.f(acc.get("jade", null)) >= AccountNum.f(cost["jade"])


## meta.js canRecruit(i).
static func can_recruit(acc: Dictionary, i: int) -> bool:
	var h: Dictionary = _hero(acc, i)
	return not h.is_empty() and not AccountProgress.is_unlocked(acc, i) \
			and float(i) != AccountContent.num(_c().progress, "rank_hero") \
			and AccountNum.f(h.get("shards", null)) >= _c().recruit_cost


## hall.js hallAscend (meta.js ascend): the next star for its shards and Jade, then the arts the new star unlocks
## are marked New. value: the ids unlocked.
static func ascend(acc_in: Dictionary, ctx: AccountCtx, i: int) -> Result:
	if not can_ascend(acc_in, i):
		return _no(acc_in, "cannot")
	var acc: Dictionary = acc_in.duplicate(true)
	var h: Dictionary = _hero(acc, i)
	var before: Dictionary = {"level": h["level"], "stars": h["stars"]}
	var cost: Dictionary = AccountProgress.star_cost(AccountNum.f(h["stars"]))
	h["shards"] = AccountNum.f(h["shards"]) - AccountNum.f(cost["shards"])
	acc["jade"] = AccountNum.f(acc["jade"]) - AccountNum.f(cost["jade"])
	h["stars"] = AccountNum.f(h["stars"]) + 1.0
	gain_hero_xp(acc, i, 0.0)
	spill_max_shards(acc)
	var got: PackedStringArray = AccountArsenal.unlocks_between(acc, i, before, h, ctx.stored)
	if not got.is_empty():
		AccountArsenal.add_fresh(acc, got)
	return _done(acc, got, 2 if not got.is_empty() else 1)


## meta.js recruit(i).
static func recruit(acc_in: Dictionary, _ctx: AccountCtx, i: int) -> Result:
	if not can_recruit(acc_in, i):
		return _no(acc_in, "cannot")
	var acc: Dictionary = acc_in.duplicate(true)
	var h: Dictionary = _hero(acc, i)
	h["shards"] = AccountNum.f(h["shards"]) - _c().recruit_cost
	h["recruited"] = true
	return _done(acc)


# ---- Gear ----

## One more level for equipment slot slot_id (AccountGear: upgrades belong to the slot, the owner, 21 December 2026),
## for AccountGear.slot_cost of its level in Spirit Stones and Jade, up to plus_max; then the day's forge bounty
## counts it. Whatever item is worn there, or put there later, counts at the new level. value: the slot's new level.
## tests/godot/ref/account_ref.cjs __slotEnhance is the JavaScript twin.
static func enhance_slot(acc_in: Dictionary, ctx: AccountCtx, slot_id: String) -> Result:
	if not _c().slot_by_id.has(slot_id):
		return _no(acc_in, "missing")
	var level: float = AccountGear.slot_level(acc_in, slot_id)
	var c: Dictionary = AccountGear.slot_cost(level)
	if level >= AccountGear.plus_max() or AccountNum.f(acc_in.get("stones", null)) < AccountNum.f(c["stones"]) \
			or AccountNum.f(acc_in.get("jade", null)) < AccountNum.f(c["jade"]):
		return _no(acc_in, "cannot")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["stones"] = AccountNum.f(acc["stones"]) - AccountNum.f(c["stones"])
	acc["jade"] = AccountNum.f(acc["jade"]) - AccountNum.f(c["jade"])
	if not (acc.get(AccountGear.SLOTS_KEY, null) is Dictionary):
		acc[AccountGear.SLOTS_KEY] = AccountGear.slot_clean({})
	var levels: Dictionary = acc[AccountGear.SLOTS_KEY]
	levels[slot_id] = level + 1.0
	Bounties.track(acc, ctx.day, "forge", 1.0)
	return _done(acc, level + 1.0)


## meta.js salvage(it): the item breaks into Spirit Stones (its rarity's, AccountRolls.salvage_value); a worn or
## locked item is refused. value: the stones.
static func salvage(acc_in: Dictionary, _ctx: AccountCtx, id: float) -> Result:
	var it0: Dictionary = _item(acc_in, id)
	if it0.is_empty():
		return _no(acc_in, "missing")
	if _is_equipped(acc_in, it0) or AccountNum.truthy(it0.get("locked", null)):
		return _no(acc_in, "kept")
	var acc: Dictionary = acc_in.duplicate(true)
	var it: Dictionary = _item(acc, id)
	var bag: Array = acc["bag"]
	var rest: Array = []
	for v: Variant in bag:
		if not is_same(v, it):
			rest.append(v)
	acc["bag"] = rest
	var n: float = AccountRolls.salvage_value(it)
	acc["stones"] = AccountNum.f(acc["stones"]) + n
	return _done(acc, n)


## meta.js equip(it): wears the item, or takes it off when it is worn. value: whether it is worn afterwards.
static func equip(acc_in: Dictionary, _ctx: AccountCtx, id: float) -> Result:
	if _item(acc_in, id).is_empty():
		return _no(acc_in, "missing")
	var acc: Dictionary = acc_in.duplicate(true)
	var it: Dictionary = _item(acc, id)
	var eq: Dictionary = acc["equip"]
	eq[str(it["slot"])] = 0.0 if _is_equipped(acc, it) else it["id"]
	return _done(acc, _is_equipped(acc, it))


## hall.js hallBulkSalvage, one of its three choices: every item that is not worn and not locked, of rarity max or
## below (0 Common only, 1 Fine and below, 2 Rare and below), is salvaged in bag order (meta.js salvage, which
## writes the save once for each). Refused when no item qualifies, as the dialog's button is. value: {items, stones}.
static func bulk_salvage(acc_in: Dictionary, ctx: AccountCtx, rarity_max: int) -> Result:
	var ids: Array[float] = []
	for v: Variant in acc_in.get("bag", []):
		if not (v is Dictionary):
			continue
		var it: Dictionary = v
		if not _is_equipped(acc_in, it) and not AccountNum.truthy(it.get("locked", null)) \
				and AccountNum.f(it.get("rarity", null)) <= float(rarity_max):
			ids.append(AccountNum.f(it["id"]))
	if ids.is_empty():
		return _no(acc_in, "nothing")
	var acc: Dictionary = acc_in
	var stones: float = 0.0
	var writes: int = 0
	for id: float in ids:
		var r: Result = salvage(acc, ctx, id)
		if r.ok:
			acc = r.account
			stones += AccountNum.f(r.value)
			writes += r.writes
	return _done(acc, {"items": float(ids.size()), "stones": stones}, writes)


## hall.js lock: the item's lock is turned over (a locked item is never salvaged). value: locked afterwards.
static func lock(acc_in: Dictionary, _ctx: AccountCtx, id: float) -> Result:
	if _item(acc_in, id).is_empty():
		return _no(acc_in, "missing")
	var acc: Dictionary = acc_in.duplicate(true)
	var it: Dictionary = _item(acc, id)
	it["locked"] = not AccountNum.truthy(it.get("locked", null))
	return _done(acc, it["locked"])


## hall.js hallOpenItem: opening an item takes its New mark off (written only when it had one).
static func open_item(acc_in: Dictionary, _ctx: AccountCtx, id: float) -> Result:
	var it0: Dictionary = _item(acc_in, id)
	if it0.is_empty():
		return _no(acc_in, "missing")
	if not AccountNum.truthy(it0.get("fresh", null)):
		return _done(acc_in, null, 0)
	var acc: Dictionary = acc_in.duplicate(true)
	_item(acc, id)["fresh"] = false
	return _done(acc)


## hall.js seenAll: every item in the bag gets fresh = false (also those that never had the mark).
static func seen_all(acc_in: Dictionary, _ctx: AccountCtx) -> Result:
	var acc: Dictionary = acc_in.duplicate(true)
	for v: Variant in acc["bag"]:
		if v is Dictionary:
			var it: Dictionary = v
			it["fresh"] = false
	return _done(acc)


# ---- The Meridian Chart ----

## tree.js treeBuy(id): an open point for its Jade. The saved list becomes the owned points without the origin,
## then the new one.
static func tree_buy(acc_in: Dictionary, _ctx: AccountCtx, id: String) -> Result:
	var n: Dictionary = MeridianChart.node(id)
	if n.is_empty() or MeridianChart.state(acc_in, id) != "open" \
			or AccountNum.f(acc_in.get("jade", null)) < AccountContent.num(n, "cost"):
		return _no(acc_in, "cannot")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["jade"] = AccountNum.f(acc["jade"]) - AccountContent.num(n, "cost")
	var list: Array = []
	for o: String in MeridianChart.owned(acc):
		if o != MeridianChart.ROOT:
			list.append(o)
	list.append(id)
	acc["tree"] = list
	return _done(acc)


## hall.js hallRespec (tree.js treeRespec): every point but the origin closes and its Jade comes back, the prestige
## layers' too (they close with it); refused when nothing was spent, as the button is. value: the Jade returned.
static func tree_respec(acc_in: Dictionary, _ctx: AccountCtx) -> Result:
	var jade: float = MeridianChart.spent(acc_in)
	if not AccountNum.truthy(jade):
		return _no(acc_in, "nothing")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["jade"] = AccountNum.f(acc["jade"]) + jade
	acc["tree"] = []
	acc.erase(ChartPrestige.KEY)
	return _done(acc, jade)


## A point of branch bid's prestige layer under way, for its Jade: refused unless it is open (the branch's base
## points all owned, the gate or linked to an owned point of the layer) and the Jade is there. The layer's last point
## completes it: the next layer starts empty. value: the layers completed in the branch.
static func prestige_buy(acc_in: Dictionary, _ctx: AccountCtx, bid: String, pid: String) -> Result:
	if ChartPrestige.state(acc_in, bid, pid) != "open":
		return _no(acc_in, "cannot")
	var e: Dictionary = ChartPrestige.entry(acc_in, bid)
	var cost: float = ChartPrestige.cost(bid, int(AccountNum.f(e["done"])) + 1, pid)
	if AccountNum.f(acc_in.get("jade", null)) < cost:
		return _no(acc_in, "cannot")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["jade"] = AccountNum.f(acc["jade"]) - cost
	var done: float = AccountNum.f(e["done"])
	var cur: Array = (e["cur"] as Array).duplicate()
	cur.append(pid)
	if cur.size() == ChartPrestige.points(bid).size():
		done += 1.0
		cur = []
	if not acc.get(ChartPrestige.KEY, null) is Dictionary:
		acc[ChartPrestige.KEY] = {}
	var all: Dictionary = acc[ChartPrestige.KEY]
	all[bid] = {"done": done, "cur": cur}
	acc[ChartPrestige.KEY] = ChartPrestige.clean(all, acc)
	return _done(acc, done)


# ---- Daily bounties ----

## meta.js daily(): today's bounties dealt when the day changed (claims and counts start again). value: the day.
## The JavaScript game deals them when the lobby shows them and writes them with the next save (writes 0).
static func daily_rollover(acc_in: Dictionary, ctx: AccountCtx) -> Result:
	var acc: Dictionary = acc_in.duplicate(true)
	Bounties.daily(acc, ctx.day)
	return _done(acc, ctx.day, 0)


## hall.js hallClaim (meta.js claimBounty): a finished bounty pays Jade, stones and shards of a random hero.
## value: that hero.
static func claim_bounty(acc_in: Dictionary, ctx: AccountCtx, k: int) -> Result:
	var acc: Dictionary = acc_in.duplicate(true)
	var d: Dictionary = Bounties.daily(acc, ctx.day)
	var list: Array = d["list"]
	var b: Variant = AccountNum.item(list, k)
	if not (b is Dictionary):
		return _no(acc_in, "missing")
	var bd: Dictionary = b
	if AccountNum.truthy(bd.get("claimed", null)) or Bounties.progress(acc, ctx.day, bd) < AccountNum.f(bd.get("goal", null)):
		return _no(acc_in, "cannot")
	bd["claimed"] = true
	var hero: int = AccountRolls.random_shard_hero(acc, ctx.rng)
	var pay: Dictionary = _c().bounty_reward
	acc["jade"] = AccountNum.f(acc["jade"]) + AccountContent.num(pay, "jade")
	acc["stones"] = AccountNum.f(acc["stones"]) + AccountContent.num(pay, "stones")
	var h: Dictionary = _hero(acc, hero)
	# The shards cut to a fifth, and the pills paid where the shards were (account_ref.cjs portLevels).
	h["shards"] = AccountNum.f(h["shards"]) + shard_give(h, AccountContent.num(pay, "shards"))
	acc["pills"] = AccountNum.f(acc.get("pills", 0.0)) + AccountContent.num(pay, "shards")
	spill_max_shards(acc)
	return _done(acc, hero)


## meta.js claimBonus: with all three claimed, an Epic or better item (or its stones when the bag is full) of the tier
## of the highest stage open, rolled at merit level gear.json merit.bonus_level, and five shards of a random hero.
## value: {item, hero, stored}.
static func claim_bonus(acc_in: Dictionary, ctx: AccountCtx) -> Result:
	var acc: Dictionary = acc_in.duplicate(true)
	var d: Dictionary = Bounties.daily(acc, ctx.day)
	if AccountNum.truthy(d.get("bonus", null)):
		return _no(acc_in, "claimed")
	for b: Variant in d["list"]:
		if not AccountNum.truthy(AccountNum.at(b, "claimed")):
			return _no(acc_in, "cannot")
	d["bonus"] = true
	var merit: Dictionary = _c().gear2["merit"]
	var it: Dictionary = AccountRolls.make_item(acc, ctx.rng, AccountGear.best_tier(acc), AccountContent.num(merit, "bonus_level"), _a("bonus_min"))
	var hero: int = AccountRolls.random_shard_hero(acc, ctx.rng)
	var kept: bool = AccountRolls.store_item(acc, it)
	var h: Dictionary = _hero(acc, hero)
	h["shards"] = AccountNum.f(h["shards"]) + shard_give(h, _a("bonus_shards"))
	acc["pills"] = AccountNum.f(acc.get("pills", 0.0)) + _a("bonus_shards")
	spill_max_shards(acc)
	return _done(acc, {"item": it.duplicate(true), "hero": hero, "stored": kept})


# ---- Notices, the codex, ranks ----

## hall.js hallRefundNotice: the one-time notice of the old upgrades' refund is shown, and the refund cleared; with
## it the notice of the Renown ranks' stat bonuses moved into the chart (rankNotice, written by save step 1->2) is
## marked told (0). value: the Jade the notice tells of (0 when only the ranks' part is told).
static func refund_ack(acc_in: Dictionary, _ctx: AccountCtx) -> Result:
	var jade: Variant = acc_in.get("refund", null)
	var owed: bool = AccountNum.is_num(jade) and AccountNum.f(jade) > 0.0
	if not owed and not AccountNum.truthy(acc_in.get("rankNotice", null)):
		return _no(acc_in, "nothing")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["refund"] = 0.0
	if acc.has("rankNotice"):
		acc["rankNotice"] = 0.0
	return _done(acc, jade if owed else 0.0)


## The one-time notice that gear upgrades moved to the slots (slotNotice, written by SaveClean.old_gear) is marked
## told (0). value: {stones, jade}, what the move paid back (slotRefund).
static func slot_notice_ack(acc_in: Dictionary, _ctx: AccountCtx) -> Result:
	if not AccountNum.truthy(acc_in.get("slotNotice", null)):
		return _no(acc_in, "nothing")
	var acc: Dictionary = acc_in.duplicate(true)
	acc["slotNotice"] = 0.0
	var paid: Dictionary = AccountNum.meta_obj(acc.get("slotRefund", null))
	return _done(acc, {"stones": AccountNum.meta_int(paid.get("stones", null)), "jade": AccountNum.meta_int(paid.get("jade", null))})


## hall.js hallHeroArts: hero i's arts page shows its New unlocks once, and they are cleared. value: the ids shown
## as New (nothing is written when there were none).
static func arsenal_seen(acc_in: Dictionary, ctx: AccountCtx, i: int) -> Result:
	var acc: Dictionary = acc_in.duplicate(true)
	var got: PackedStringArray = AccountArsenal.seen(acc, i, ctx.stored)
	return _done(acc, got, 1 if not got.is_empty() else 0)


## ranks.js rankSettle(hero): every rank gift and Echo owed is paid once (hero: who gets the Echoes' shards).
## value: the notes. Written only when something was paid.
static func rank_settle(acc_in: Dictionary, ctx: AccountCtx, hero: int) -> Result:
	var acc: Dictionary = acc_in.duplicate(true)
	var notes: Array = Ranks.settle(acc, hero, ctx.rng)
	return _done(acc, notes, 1 if not notes.is_empty() else 0)


## meta.js markSeen(id): the codex knows the art (ids, "fus:<union>", "awk:<art>"). Written with the run's end.
static func mark_seen(acc_in: Dictionary, _ctx: AccountCtx, id: String) -> Result:
	var acc: Dictionary = acc_in.duplicate(true)
	_mark(acc, id)
	return _done(acc, null, 0)


static func _mark(acc: Dictionary, id: String) -> void:
	if not (acc.get("seen", null) is Dictionary):
		acc["seen"] = {}
	var seen: Dictionary = acc["seen"]
	seen[id] = true
