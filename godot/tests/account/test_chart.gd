extends PortTest
## The port's Meridian Chart (data/account/chart.json, written by tools/chart/make_chart.cjs), the save step 1->2
## that refunds the first one (SaveClean.old_chart, at the frozen prices of data/account/chart_v1.json) and the save
## step 4->5 that refunds the second one and its prestige layers (SaveClean.reset_v2_chart, data/account/chart_v2.json).
## The data: every point is reachable from the root, the links go both ways, no id is used twice, no two points
## stand on each other, the whole chart gives the totals of the hexagon of 21 December 2026 (NOW, at most a quarter
## above the chart before it, BEFORE), crit chance only
## on a few Blade majors, each rank bonus whole on one rare point. The step: an old save with points gets their Jade back and an empty chart, a save
## without points changes only its version, and loading the result again refunds nothing more.

const GEN: String = "res://tests/account/gen/chart-store/"
## Stats that cannot be split: their totals must stay exactly the old chart's.
const WHOLE: Array[String] = ["count", "pierce", "weaponSlots", "dashCharges", "lives", "passiveSlots",
	"inscriptionSlots", "startLevel", "rerolls", "banishes", "ward", "atk", "enemyHp", "sigStart", "bell", "wardStart",
	"ascLife"]
## Each rank bonus whole on one rare point (tools/chart/make_chart.cjs RANK_POINTS).
const RANK_POINTS: Dictionary = {"rank_sig": {"sigStart": 1.0}, "rank_bell": {"weaponSlots": 1.0, "bell": 1.0},
	"rank_elder": {"runJade": 10.0}, "rank_reroll": {"rerolls": 1.0}, "rank_rest": {"restHeal": 15.0},
	"rank_jade": {"runJade": 6.0}, "rank_ward": {"wardStart": 1.0}, "rank_tutor": {"runHeroXp": 10.0},
	"rank_start": {"startLevel": 1.0}, "rank_banner": {"runFame": 5.0}, "rank_banish": {"banishes": 1.0},
	"rank_loot": {"runLoot": 8.0}, "rank_fall": {"fallKeep": 10.0}, "rank_vessel": {"hp": 22.0, "dmg": 10.0},
	"rank_dash": {"dash": 8.0}, "rank_revive": {"ascLife": 1.0},
	"rank_crown": {"runJade": 10.0, "runFame": 10.0, "runHeroXp": 10.0}}
## The whole chart's totals in the hexagon of 21 December 2026 (tools/chart/make_chart.cjs: the balanced points of
## the chart before, the smaller new points that fill each branch's shape (FILL) and the points two branches share
## (SHARED)).
const NOW: Dictionary = {"dmg": 101.0, "critDmg": 237.0, "haste": 35.1, "atk": 10.0, "crit": 9.0, "armorPen": 22.0,
	"weaponSlots": 2.0, "bell": 1.0, "count": 1.0, "pierce": 1.0, "speed": 65.0, "dash": 45.0, "pickup": 200.0,
	"dashCharges": 1.0, "runJade": 102.0, "luck": 105.0, "heroXp": 158.0, "rerolls": 4.0, "banishes": 4.0,
	"runLoot": 8.0, "runFame": 15.0, "runHeroXp": 20.0, "enemyHp": 25.0, "jade": 20.0, "xp": 131.0, "hp": 265.5,
	"sigStart": 1.0, "startLevel": 3.0, "armor": 13.8, "passiveSlots": 1.0, "regen": 4.0, "wardStart": 1.0,
	"ward": 20.0, "lives": 1.0, "area": 69.5, "restHeal": 15.0, "fallKeep": 10.0, "ascLife": 1.0, "inscriptionSlots": 1.0}
## The totals of the chart before (chart_v2.json, the balance of 21 December 2026: minor points give +5% damage,
## +15% crit damage, no crit chance). The owner's limit: a whole chart at most 20-25% stronger, so no stat may rise
## by more than a quarter.
const BEFORE: Dictionary = {"dmg": 85.0, "critDmg": 195.0, "haste": 30.0, "atk": 10.0, "crit": 9.0, "weaponSlots": 2.0,
	"bell": 1.0, "count": 1.0, "pierce": 1.0, "speed": 55.0, "dash": 41.0, "pickup": 180.0, "dashCharges": 1.0,
	"runJade": 92.0, "luck": 90.0, "heroXp": 138.0, "rerolls": 4.0, "banishes": 4.0, "runLoot": 8.0, "runFame": 15.0,
	"runHeroXp": 20.0, "enemyHp": 25.0, "jade": 20.0, "xp": 117.0, "hp": 217.0, "sigStart": 1.0, "startLevel": 3.0,
	"armor": 12.0, "passiveSlots": 1.0, "regen": 3.4, "wardStart": 1.0, "ward": 20.0, "lives": 1.0, "area": 60.0,
	"restHeal": 15.0, "fallKeep": 10.0, "ascLife": 1.0, "inscriptionSlots": 1.0, "armorPen": 22.0}
## The least distance between two points, in chart units (the largest point is drawn 40 across).
const MIN_GAP: float = 48.0


func _c() -> AccountContent:
	return AccountContent.shared()


func _old() -> Dictionary:
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(AccountContent.OLD_CHART_FILE))
	ok(p.ok and p.value is Dictionary, "chart_v1.json reads")
	return p.value if p.value is Dictionary else {}


## The stats of a list of points summed as tree.js treeTotals sums them.
func _totals(nodes: Array) -> Dictionary:
	var out: Dictionary = {}
	for n: Dictionary in nodes:
		var st: Dictionary = n["stats"]
		for k: Variant in st:
			out[k] = AccountNum.fixed2(AccountNum.or0(out.get(k, null)) + AccountNum.f(st[k]))
	return out


func test_a_every_point_is_reachable_and_linked_both_ways() -> void:
	var nodes: Dictionary = _c().chart_nodes
	ok(nodes.has(MeridianChart.ROOT), "the chart has its root")
	ok(_c().errors.is_empty(), "the account content read without errors: " + ", ".join(_c().errors))
	var bad: PackedStringArray = PackedStringArray()
	for id: Variant in nodes:
		var n: Dictionary = nodes[id]
		var links: Array = n.get("links", [])
		var seen: Dictionary = {}
		for o: Variant in links:
			if not nodes.has(o):
				bad.append("%s links to %s, which is not on the chart" % [id, o])
			elif o == id:
				bad.append("%s links to itself" % id)
			elif seen.has(o):
				bad.append("%s links to %s twice" % [id, o])
			elif not ((nodes[o] as Dictionary)["links"] as Array).has(id):
				bad.append("%s links to %s, but not back" % [id, o])
			seen[o] = true
		if str(n.get("kind", "")) not in ["root", "minor", "major", "keystone"]:
			bad.append("%s is of no known kind" % id)
		var b: int = int(AccountContent.num(n, "branch"))
		var two: Variant = n.get("between", null)
		if two is Array:
			# A point two branches share: on neither (-1), between two neighbouring branches.
			var p: int = int(AccountNum.f((two as Array)[0])) if (two as Array).size() == 2 else -1
			if b != -1 or p < 0 or p >= _c().chart_branches.size() or int(AccountNum.f((two as Array)[1])) != (p + 1) % _c().chart_branches.size():
				bad.append("%s is shared but not between two neighbouring branches" % id)
		elif id != MeridianChart.ROOT and (b < 0 or b >= _c().chart_branches.size()):
			bad.append("%s is in no branch" % id)
	var reached: Dictionary = {MeridianChart.ROOT: true}
	var todo: Array = [MeridianChart.ROOT]
	while not todo.is_empty():
		var id: Variant = todo.pop_back()
		for o: Variant in ((nodes[id] as Dictionary)["links"] as Array):
			if not reached.has(o) and nodes.has(o):
				reached[o] = true
				todo.append(o)
	for id: Variant in nodes:
		if not reached.has(id):
			bad.append("%s cannot be reached from the root" % id)
	eq(", ".join(bad), "", "every point is reachable and its links go both ways")


func test_b_no_two_points_share_an_id_or_a_place() -> void:
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(AccountContent.CHART_FILE))
	ok(p.ok and p.value is Dictionary, "chart.json reads")
	var list: Array = (p.value as Dictionary).get("nodes", []) if p.value is Dictionary else []
	eq(list.size(), _c().chart_nodes.size(), "no id stands twice in chart.json")
	var least: float = INF
	var pair: String = ""
	for i: int in list.size():
		var a: Dictionary = list[i]
		for j: int in range(i + 1, list.size()):
			var b: Dictionary = list[j]
			var dx: float = AccountContent.num(a, "x") - AccountContent.num(b, "x")
			var dy: float = AccountContent.num(a, "y") - AccountContent.num(b, "y")
			var d: float = sqrt(dx * dx + dy * dy)
			if d < least:
				least = d
				pair = "%s and %s" % [a["id"], b["id"]]
	ok(least >= MIN_GAP, "the closest points (%s) are %.1f apart, at least %.0f" % [pair, least, MIN_GAP])


func test_c_the_whole_chart_gives_the_balanced_totals() -> void:
	var old: Dictionary = _old()
	var now: Dictionary = _totals(_c().chart_nodes.values())
	var bad: PackedStringArray = PackedStringArray()
	for k: Variant in NOW:
		if AccountNum.or0(now.get(k, null)) != AccountNum.f(NOW[k]):
			bad.append("%s: %s, should be %s" % [k, now.get(k, null), NOW[k]])
	for k: Variant in now:
		if not NOW.has(k):
			bad.append("%s is new" % k)
	eq(", ".join(bad), "", "each stat of the whole chart")
	for k: Variant in BEFORE:
		if AccountNum.or0(now.get(k, null)) > AccountNum.f(BEFORE[k]) * 1.25:
			bad.append("%s: %s, above %s x 1.25" % [k, now.get(k, null), BEFORE[k]])
	eq(", ".join(bad), "", "no stat more than a quarter above the chart before")
	# Crit chance is scarce: on Blade's major points only.
	for n: Dictionary in _c().chart_nodes.values():
		if (n["stats"] as Dictionary).has("crit") and (str(n["kind"]) != "major" or int(AccountContent.num(n, "branch")) != 0):
			bad.append(str(n["id"]))
	eq(", ".join(bad), "", "crit chance only on Blade's major points")
	# Armor penetration too (the owner, 21 December 2026: Blade's major points and attack gear, no prestige layers).
	for n: Dictionary in _c().chart_nodes.values():
		if (n["stats"] as Dictionary).has("armorPen") and (str(n["kind"]) != "major" or int(AccountContent.num(n, "branch")) != 0):
			bad.append(str(n["id"]))
	eq(", ".join(bad), "", "armor penetration only on Blade's major points")
	ok(not JsJson.write(_c().chart_prestige).contains("armorPen"), "and in no prestige layer")
	ok(AccountNum.f(now["crit"]) <= 11.0, "crit chance from the whole chart at most 11%")
	eq(AccountNum.f(now["weaponSlots"]), 2.0, "the whole chart: 2 more weapon slots (5 in all)")
	eq(AccountNum.f(now["passiveSlots"]), 1.0, "and 1 more passive slot (5 in all)")
	for id: String in RANK_POINTS:
		var n: Dictionary = _c().chart_nodes.get(id, {})
		eq(str(n.get("kind", "")), "major", id + " is a rare point")
		eq(JsJson.write(n.get("stats", {})), JsJson.write(RANK_POINTS[id]), id + " holds its rank bonus whole")
	# The Ascent points say what changes, from the Ascent's own defaults (ranks.defaults) to the default plus the point.
	var dft: Dictionary = _c().ranks["defaults"]
	for pair: Array in [["rank_rest", "restHeal"], ["rank_fall", "fallKeep"]]:
		var base: int = roundi(AccountNum.f(dft[pair[1]]) * 100.0)
		var add: int = roundi(AccountNum.f((_c().chart_nodes[pair[0]]["stats"] as Dictionary)[pair[1]]))
		var desc: String = _c().chart_nodes[pair[0]]["desc"]
		ok(desc.contains("+%d%%" % add) and desc.contains("(%d%% → %d%%)" % [base, base + add]), str(pair[0]) + " says what changes: " + desc)
	var cost: float = 0.0
	var rank_cost: float = 0.0
	var kinds: Dictionary = {}
	for n: Dictionary in _c().chart_nodes.values():
		if RANK_POINTS.has(n["id"]):
			rank_cost += AccountContent.num(n, "cost")
			continue
		cost += AccountContent.num(n, "cost")
		var kind: String = str(n.get("kind", ""))
		kinds[kind] = AccountNum.or0(kinds.get(kind, null)) + 1.0
	var old_cost: float = 0.0
	for n: Dictionary in old.get("nodes", []):
		old_cost += AccountContent.num(n, "cost")
	print("INFO chart: %d points (%d minor, %d major, %d keystones, %d rank bonuses, the root); the points of the old chart cost %s Jade (the old one %s for %d points), the rank bonuses %s more" % [
		_c().chart_nodes.size(), int(AccountNum.or0(kinds.get("minor", null))), int(AccountNum.or0(kinds.get("major", null))), int(AccountNum.or0(kinds.get("keystone", null))),
		RANK_POINTS.size(), JsNum.num_text(cost), JsNum.num_text(old_cost), (old.get("nodes", []) as Array).size(), JsNum.num_text(rank_cost)])
	ok(cost >= old_cost * 4.0 and cost <= old_cost * 5.5, "the whole chart costs four to five and a half times the first chart")
	check("chart_rank_cost", JsNum.num_text(rank_cost))
	check("chart_points", str(_c().chart_nodes.size()))
	check("chart_cost", JsNum.num_text(cost))
	check("chart_minor", str(int(AccountNum.or0(kinds.get("minor", null)))))
	check("chart_major", str(int(AccountNum.or0(kinds.get("major", null)))))
	check("chart_keystones", str(int(AccountNum.or0(kinds.get("keystone", null)))))
	# The frozen copy the refund reads: its points and prices never change.
	check("old_chart_points", str((old.get("nodes", []) as Array).size()))
	check("old_chart_cost", JsNum.num_text(old_cost))
	eq(_c().old_chart_cost.size(), (old.get("nodes", []) as Array).size(), "every old point has its price for the refund")


func test_d_a_point_costs_more_the_deeper_it_lies() -> void:
	# Depth: the fewest links from the root. Prices never fall on the way out: each minor point's first minor
	# ancestor on its shortest way back to the root (its parent: the first of its links one step nearer; rare points
	# between are passed over) costs no more than it.
	var nodes: Dictionary = _c().chart_nodes
	var depth: Dictionary = {MeridianChart.ROOT: 0.0}
	var todo: Array = [MeridianChart.ROOT]
	while not todo.is_empty():
		var id: Variant = todo.pop_front()
		for o: Variant in ((nodes[id] as Dictionary)["links"] as Array):
			if not depth.has(o):
				depth[o] = AccountNum.f(depth[id]) + 1.0
				todo.append(o)
	var bad: PackedStringArray = PackedStringArray()
	for id: Variant in nodes:
		var n: Dictionary = nodes[id]
		if str(n["kind"]) != "minor":
			continue
		var p: Dictionary = n
		while true:
			var up: Variant = null
			for o: Variant in (p["links"] as Array):
				if up == null and AccountNum.f(depth[o]) == AccountNum.f(depth[p["id"]]) - 1.0:
					up = o
			p = nodes[up] if up != null else {}
			if p.is_empty() or str(p["kind"]) in ["root", "minor"]:
				break
		if not p.is_empty() and str(p["kind"]) == "minor" and AccountContent.num(p, "cost") > AccountContent.num(n, "cost"):
			bad.append(str(id))
	eq(", ".join(bad), "", "prices rise on the way out")
	for id: Variant in nodes:
		var n: Dictionary = nodes[id]
		var whole: bool = false
		for k: Variant in (n["stats"] as Dictionary):
			whole = whole or WHOLE.has(str(k))
		if whole and str(n["kind"]) == "minor":
			bad.append("%s gives a whole stat but is a minor point" % id)
		if not ((n["desc"] as String).length() > 0 and (n["name"] as String).length() > 0):
			bad.append("%s has no name or text" % id)
	eq(", ".join(bad), "", "whole stats are on rare points; every point has a name and a text")


func _read(text: String) -> SaveClean.Read:
	return SaveClean.new().read(text)


func test_e_an_old_chart_is_refunded_and_emptied() -> void:
	# blade_t1 15, blade_t2 40, wind_t1 15 at the old prices; the root, a repeat and an unknown id give nothing.
	var r: SaveClean.Read = _read("{\"v\":1,\"jade\":1000,\"refund\":0,\"tree\":[\"blade_t1\",\"blade_t2\",\"root\",\"wind_t1\",\"blade_t1\",\"nowhere\"]}")
	eq(r.status, "ok", "an old save is read")
	eq(r.account["v"], AccountContent.shared().meta_v, "and upgraded to the current version")
	eq(r.account["jade"], 1070.0, "the old points' Jade is back")
	eq(r.account["refund"], 70.0, "and told as a refund")
	eq(r.account["tree"], [], "the chart is empty")
	# Loaded again (as written), nothing more is refunded.
	var again: SaveClean.Read = _read(JsJson.write(r.account))
	eq(again.account["jade"], 1070.0, "a second load refunds nothing more")
	eq(again.account["refund"], 70.0, "and the refund to tell is the same")
	# Once told, it is gone for good.
	var told: AccountActions.Result = AccountActions.refund_ack(r.account, AccountCtx.new())
	ok(told.ok and AccountNum.f(told.value) == 70.0, "the notice tells 70 Jade")
	var after: SaveClean.Read = _read(JsJson.write(told.account))
	eq(after.account["jade"], 1070.0, "after the notice: the Jade stays")
	eq(after.account["refund"], 0.0, "and nothing is told again")
	# A whole old chart: its full price.
	var all: Array = []
	var full: float = 0.0
	for id: Variant in _c().old_chart_cost:
		all.append(id)
		full += AccountNum.f(_c().old_chart_cost[id])
	var whole: SaveClean.Read = _read(JsJson.write({"v": 1.0, "jade": 0.0, "tree": all}))
	eq(whole.account["jade"], 99390.0, "a full old chart gives back 99,390 Jade")
	eq(full, 99390.0, "which is what the old chart cost")


func test_f_a_save_without_points_changes_only_its_version() -> void:
	for text: String in ["{\"v\":1,\"jade\":500,\"refund\":0,\"tree\":[]}", "{\"v\":1,\"jade\":500}", "{\"v\":1,\"jade\":7,\"tree\":\"x\"}"]:
		var r: SaveClean.Read = _read(text)
		# Without chartRefund either is the JavaScript game's: both get the rank they had kept (legacyRank 0).
		var same: SaveClean.Read = _read(text.replace("\"v\":1", "\"v\":2"))
		eq(JsJson.write(r.account), JsJson.write(same.account), "as version 2: " + text)
		eq(r.account["v"], AccountContent.shared().meta_v, "upgraded: " + text)
	# A save of version 5 marked with chartRefund keeps its points of the new chart.
	var now: SaveClean.Read = _read("{\"v\":5,\"jade\":5,\"chartRefund\":0,\"tree\":[\"blade_t2_1\",\"blade_t1\"]}")
	eq(now.account["tree"], ["blade_t2_1", "blade_t1"], "a version 5 save keeps its points")
	eq(now.account["jade"], 5.0, "and its Jade")
	eq(MeridianChart.owned(now.account), PackedStringArray(["root", "blade_t2_1", "blade_t1"]), "which the new chart knows")
	# A save numbered 2 or more without the mark (a later JavaScript save step) holds the old chart's points: refunded.
	for v: String in ["2", "3"]:
		var js: SaveClean.Read = _read("{\"v\":%s,\"jade\":5,\"tree\":[\"body_t1\",\"body_t2\"]}" % v)
		eq(js.account["tree"], [], "version %s without chartRefund: the old points are cleared" % v)
		eq(js.account["jade"], 5.0 + 15.0 + 40.0, "and refunded at the old prices")
		eq(js.account["chartRefund"], 55.0, "and the refund is kept as the mark")
	# A fresh account is marked, so its points (of the new chart) survive a save and a load.
	var fresh: Dictionary = SaveClean.new().fresh()
	eq(fresh["chartRefund"], 0.0, "a fresh account is marked")
	fresh["tree"] = ["blade_t2_1"]
	var back: SaveClean.Read = _read(JsJson.write(fresh))
	eq(back.account["tree"], ["blade_t2_1"], "and keeps its new points through a save and a load")


func _wipe(dir: String) -> void:
	for name: String in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir.path_join(name))
	DirAccess.remove_absolute(dir)


func test_g_the_store_banks_the_refund_at_once() -> void:
	var dir: String = GEN
	DirAccess.make_dir_recursive_absolute(dir)
	var text: String = "{\"v\":1,\"jade\":10,\"tree\":[\"body_t1\",\"body_t2\"]}"
	var f: FileAccess = FileAccess.open(dir.path_join(SaveStore.FILE), FileAccess.WRITE)
	f.store_string(text)
	f.close()
	var store: SaveStore = SaveStore.new(dir)
	var acc: Dictionary = store.load_account(AccountCtx.new(RngStream.new(3), "2026-12-21", 1797529479998.0))
	eq(acc["jade"], 10.0 + 15.0 + 40.0, "the store reads the refund")
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(dir.path_join(SaveStore.FILE)))
	ok(p.ok and AccountNum.f((p.value as Dictionary).get("v", null)) == AccountContent.shared().meta_v and AccountNum.f((p.value as Dictionary).get("jade", null)) == 65.0,
			"and writes it back at once at the current version")
	eq(FileAccess.get_file_as_string(dir.path_join(SaveStore.FILE + ".v1")), text, "the version 1 save is kept once")
	var again: Dictionary = SaveStore.new(dir).load_account(AccountCtx.new(RngStream.new(3), "2026-12-21", 1797529479998.0))
	eq(again["jade"], 65.0, "loaded again: no second refund")
	_wipe(dir)


## The save step 4->5 (SaveClean.reset_v2_chart): a port save holding the whole Blade branch of the second chart
## (62,566 Jade at its prices) and two finished Blade prestige layers (514,000 and 927,000) and two points of the
## third (49,000 and 88,000; an unreachable point and an unknown one pay nothing), and Fortune layers without
## Fortune's base points (nothing: ChartPrestige.clean would have dropped them).
func test_h_the_second_chart_and_its_prestige_are_paid_back_once() -> void:
	var tree: Array = []
	for id: Variant in _c().v2_chart_nodes:
		if int(AccountContent.num(_c().v2_chart_nodes[id] as Dictionary, "branch")) == 0:
			tree.append(id)
	tree.append_array(["blade_t1", "root", "nowhere", "shared_blade_wind"])
	var save: Dictionary = {"v": 4.0, "jade": 100.0, "refund": 5.0, "chartRefund": 0.0, "tree": tree,
		"prestige": {"blade": {"done": 2.0, "cur": ["blade_p1", "blade_p2", "blade_p10", "nowhere"]}, "fortune": {"done": 1.0, "cur": []}}}
	ok(SaveClean.refunds_chart(save), "the store sees the reset and writes it back at once")
	var r: SaveClean.Read = _read(JsJson.write(save))
	var paid: float = 62566.0 + 514000.0 + 927000.0 + 49000.0 + 88000.0
	eq(r.account["v"], 7.0, "the save is now of version 7 (the heroes' reset and the shards' conversion came after)")
	eq(r.account["jade"], 100.0 + paid, "the points and the prestige layers are paid back: %s Jade" % JsNum.num_text(paid))
	eq(r.account["refund"], 5.0 + paid, "and told in the lobby's notice")
	eq(r.account["tree"], [], "the chart is empty")
	ok(not r.account.has(ChartPrestige.KEY), "the prestige layers are gone")
	eq(r.account["chartRefund"], paid, "the notice's chart share holds it (the first chart's refund is not run again)")
	# The same prices from the rules of today (the third chart keeps the prestige data and each branch's dearest point).
	eq(ChartPrestige.layer_cost("blade", 1) + ChartPrestige.layer_cost("blade", 2) + ChartPrestige.cost("blade", 3, "blade_p1")
			+ ChartPrestige.cost("blade", 3, "blade_p2"), 514000.0 + 927000.0 + 49000.0 + 88000.0, "the layers' prices agree with ChartPrestige")
	# Loaded again, nothing more is paid; the notice, once told, is gone.
	ok(not SaveClean.refunds_chart(r.account), "the store sees nothing more to do")
	var again: SaveClean.Read = _read(JsJson.write(r.account))
	eq(again.account["jade"], 100.0 + paid, "a second load pays nothing more")
	eq(again.account["refund"], 5.0 + paid, "and the notice is the same")
	var told: AccountActions.Result = AccountActions.refund_ack(again.account, AccountCtx.new())
	var after: SaveClean.Read = _read(JsJson.write(told.account))
	eq(after.account["jade"], 100.0 + paid, "after the notice: the Jade stays")
	eq(after.account["refund"], 0.0, "and nothing is told again")
	# A JavaScript save (no chartRefund) is refunded once, by the first chart's step, at its prices; its prestige
	# field (which the JavaScript game never writes) is dropped by the cleaner, as before.
	var js: SaveClean.Read = _read("{\"v\":1,\"jade\":3,\"tree\":[\"blade_t1\",\"blade_t2\"],\"prestige\":{\"blade\":{\"done\":2}}}")
	eq(js.account["jade"], 3.0 + 15.0 + 40.0, "a JavaScript save: the first chart's prices, once")
	eq(js.account["chartRefund"], 55.0, "marked by the first chart's step")
	ok(not js.account.has(ChartPrestige.KEY), "and no prestige")
	# A save of version 5 is not touched.
	var v5: SaveClean.Read = _read("{\"v\":5,\"jade\":1,\"chartRefund\":0,\"tree\":[\"blade_t1\"]}")
	eq(v5.account["tree"], ["blade_t1"], "a version 5 save keeps its points")
	eq(v5.account["jade"], 1.0, "and its Jade")
