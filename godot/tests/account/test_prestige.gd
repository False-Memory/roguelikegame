extends PortTest
## The Meridian Chart's prestige layers (account/chart_prestige.gd, data/account/chart.json "prestige"): the data
## (each layer a small tree of its own, linked both ways, every point reachable from its gate, no two points on each
## other, a layer giving its share of the branch's own totals, only the stats that may grow), the prices (the first
## point half the branch's dearest, x1.8 a tier, each layer's first x1.8 the last one's, every price whole, every
## branch's layers together never past the safe integer), the named action (buy, refuse, a full layer opening the next, the chart's reset refunding every layer),
## the save (the one optional field through the cleaner and the file store, bad values cleaned) and the built hero
## (layers adding up, Armor, Sealed Meridians switching them off). The JavaScript twin is compared in test_account
## and the bank suite.

const GEN: String = "res://tests/account/gen/prestige-store/"
## The stats a layer may give (the owner, 21 December 2026: damage, crit damage, health, Armor, Jade, experience,
## Fortune).
const MAY_GROW: Array[String] = ["dmg", "critDmg", "atk", "hp", "armorFlat", "runJade", "luck", "heroXp", "xp"]
## The least distance between two points of a layer.
const MIN_GAP: float = 48.0


func _c() -> AccountContent:
	return AccountContent.shared()


func _near(a: float, b: float, tol: float, what: String) -> void:
	ok(absf(a - b) <= tol, "%s (got %s, expected %s)" % [what, JsNum.num_text(a), JsNum.num_text(b)])


func _ctx() -> AccountCtx:
	return AccountCtx.new(RngStream.new(5), "2026-12-21", 1797529479998.0)


## The base points of the branches named (all of them for every branch).
func _base_ids(bids: Array) -> Array:
	var out: Array = []
	for id: Variant in _c().chart_nodes:
		var n: Dictionary = _c().chart_nodes[id]
		var b: int = int(AccountContent.num(n, "branch"))
		if bids.has(str((_c().chart_branches[b] as Dictionary)["id"])):
			out.append(id)
	return out


## A clean account owning the base branches named, with jade, and the prestige field given (none for null).
func _acc(bids: Array, jade: float, prestige: Variant = null) -> Dictionary:
	var raw: Dictionary = {"v": 5.0, "chartRefund": 0.0, "jade": jade, "tree": _base_ids(bids)}
	if prestige != null:
		raw["prestige"] = prestige
	return SaveClean.new().restore(raw)


## The base chart's own total of stat k in branch bid (positive values only, as make_chart.cjs counts them), without
## the small points that fill the branch's shape in the hexagon: the layers are made from the branch's points as
## they were before them (chart_v2.json; make_chart.cjs prestige()).
func _base_total(bid: String, k: String) -> float:
	var b: int = ChartPrestige.branch_index(bid)
	var sum: float = 0.0
	for id: Variant in _c().v2_chart_nodes:
		var n: Dictionary = _c().v2_chart_nodes[id]
		if int(AccountContent.num(n, "branch")) == b:
			var v: float = AccountNum.or0((n["stats"] as Dictionary).get(k, null))
			if v > 0.0:
				sum += v
	return sum


func test_a_each_layer_is_a_small_tree_of_its_own() -> void:
	var ids: PackedStringArray = ChartPrestige.ids()
	eq(ids, PackedStringArray(["blade", "fortune", "sect", "body", "spirit"]), "every branch but Wind has layers")
	ok(ChartPrestige.branch("wind").is_empty() and ChartPrestige.max_layers("wind") == 0, "Wind has none")
	var seen: Dictionary = {}
	for bid: String in ids:
		var pts: Array = ChartPrestige.points(bid)
		ok(pts.size() >= 8, bid + ": a layer has points")
		var own: Dictionary = {}
		var gates: int = 0
		for p: Variant in pts:
			var d: Dictionary = p
			ok(not seen.has(d["id"]), bid + ": id " + str(d["id"]) + " used once")
			seen[d["id"]] = true
			own[d["id"]] = d
			if AccountContent.num(d, "tier") == 0.0:
				gates += 1
		eq(gates, 1, bid + ": one gate")
		var linked: bool = true
		var inside: bool = true
		var allowed: bool = true
		for p: Variant in pts:
			var d: Dictionary = p
			for o: Variant in d["links"]:
				if not own.has(o):
					inside = false
				elif not ((own[o] as Dictionary)["links"] as Array).has(d["id"]):
					linked = false
			for k: Variant in (d["stats"] as Dictionary):
				if not MAY_GROW.has(str(k)):
					allowed = false
			for k: Variant in AccountNum.meta_obj(d.get("fade", null)):
				if not MAY_GROW.has(str(k)):
					allowed = false
		ok(inside, bid + ": no link leaves the layer (no other branch, no base point)")
		ok(linked, bid + ": every link goes both ways")
		ok(allowed, bid + ": only damage, crit damage, health, Armor, Jade, experience and Fortune")
		# Reachable from the gate.
		var reach: Dictionary = {}
		var todo: Array = []
		for p: Variant in pts:
			if AccountContent.num(p as Dictionary, "tier") == 0.0:
				reach[(p as Dictionary)["id"]] = true
				todo.append((p as Dictionary)["id"])
		while not todo.is_empty():
			var id: Variant = todo.pop_back()
			for o: Variant in (own[id] as Dictionary)["links"]:
				if not reach.has(o):
					reach[o] = true
					todo.append(o)
		eq(reach.size(), pts.size(), bid + ": every point reachable from the gate")
		var least: float = INF
		for i: int in pts.size():
			for j: int in range(i + 1, pts.size()):
				var a: Dictionary = pts[i]
				var c: Dictionary = pts[j]
				least = minf(least, Vector2(AccountNum.f(a["x"]) - AccountNum.f(c["x"]), AccountNum.f(a["y"]) - AccountNum.f(c["y"])).length())
		ok(least >= MIN_GAP, "%s: no two points closer than %d (closest %.1f)" % [bid, int(MIN_GAP), least])


func test_b_a_layer_gives_its_share_of_the_branch() -> void:
	for bid: String in ChartPrestige.ids():
		var br: Dictionary = ChartPrestige.branch(bid)
		var sums: Dictionary = {}
		for p: Variant in ChartPrestige.points(bid):
			var st: Dictionary = ChartPrestige.point_stats(p as Dictionary, 1)
			for k: Variant in st:
				sums[k] = AccountNum.or0(sums.get(k, null)) + AccountNum.f(st[k])
		var grow: Dictionary = br["grow"]
		for k: Variant in grow:
			var want: float = _base_total(bid, str(k)) * AccountNum.f(grow[k])
			ok(absf(AccountNum.f(sums.get(k, 0.0)) - want) <= 0.51, "%s: a layer's %s %s is its share of the branch's %s (%s)"
					% [bid, k, JsNum.num_text(AccountNum.f(sums.get(k, 0.0))), JsNum.num_text(_base_total(bid, str(k))), JsNum.num_text(want)])
		for k: Variant in (br["fixed"] as Dictionary):
			_near(AccountNum.f(sums.get(k, 0.0)), AccountNum.f((br["fixed"] as Dictionary)[k]), 1e-9, bid + ": a layer's " + str(k))
		var fade: Dictionary = br["fade_share"]
		for k: Variant in fade:
			var first: float = _base_total(bid, str(k)) * AccountNum.f(fade[k])
			_near(AccountNum.f(sums.get(k, 0.0)), first, 0.051, bid + ": the first layer's " + str(k))
			# It halves each layer and so never adds up to more than twice the first layer's.
			var total: float = 0.0
			var last: float = INF
			var shrinks: bool = true
			for l: int in range(1, 41):
				var v: float = 0.0
				for p: Variant in ChartPrestige.points(bid):
					v += AccountNum.or0(ChartPrestige.point_stats(p as Dictionary, l).get(k, null))
				shrinks = shrinks and (v < last or v == 0.0)
				last = v
				total += v
			ok(shrinks, bid + ": " + str(k) + " shrinks every layer")
			ok(total <= 2.0 * first + 1e-9, "%s: %s over 40 layers %s, bound %s" % [bid, k, JsNum.num_text(total), JsNum.num_text(2.0 * first)])
	var heart: Dictionary = ChartPrestige.point("fortune", "fortune_p14")
	eq(ChartPrestige.point_stats(heart, 1).get("luck", null), 45.0, "Fortune's heart: +45% Fortune in layer 1")
	eq(ChartPrestige.point_stats(heart, 2).get("luck", null), 22.5, "then 22.5")
	eq(ChartPrestige.point_stats(heart, 3).get("luck", null), 11.2, "then 11.2 (floored to tenths)")
	ok(not ChartPrestige.point_stats(heart, 12).has("luck"), "and nothing once below a tenth")


func test_c_prices() -> void:
	eq(ChartPrestige.first("blade", 1), 15000.0, "Blade's first point: half of its dearest (30000)")
	eq(ChartPrestige.first("body", 1), 14000.0, "Body's: half of 28000")
	var tiers: Array = []
	for t: int in 4:
		tiers.append(ChartPrestige.cost_of(15000.0, t))
	eq(tiers, [15000.0, 27000.0, 49000.0, 87000.0], "x1.8 a tier, two significant figures")
	eq(ChartPrestige.layer_cost("blade", 1), 514000.0, "Blade's first layer in all")
	eq(ChartPrestige.first("blade", 2), 27000.0, "the second layer starts at 1.8 times the first one's first point")
	eq(ChartPrestige.layer_cost("blade", 2), 927000.0, "Blade's second layer in all")
	eq(ChartPrestige.first("blade", 3), 49000.0, "the third at 1.8 times the second's (48600, two figures)")
	eq(ChartPrestige.first("body", 5), 150000.0, "Body's fifth")
	eq(ChartPrestige.layer_cost("blade", 10), 105900000.0, "Blade's tenth layer in all")
	eq(ChartPrestige.first("wind", 1), INF, "Wind: no price")
	var base: float = 0.0
	for id: Variant in _c().chart_nodes:
		base += AccountContent.num(_c().chart_nodes[id] as Dictionary, "cost")
	var all: float = base
	for bid: String in ChartPrestige.ids():
		var top: int = ChartPrestige.max_layers(bid)
		eq(top, 37, bid + ": 37 layers counted")
		var rising: bool = true
		var whole: bool = true
		var sum: float = 0.0
		for l: int in range(1, top + 1):
			sum += ChartPrestige.layer_cost(bid, l)
			if l > 1 and not (ChartPrestige.layer_cost(bid, l) > ChartPrestige.layer_cost(bid, l - 1)):
				rising = false
			for p: Variant in ChartPrestige.points(bid):
				var c: float = ChartPrestige.cost(bid, l, str((p as Dictionary)["id"]))
				if c != floorf(c):
					whole = false
		ok(rising, bid + ": every layer costs more than the last")
		ok(whole, bid + ": every price a whole number")
		var share: float = (float(AccountNum.SAFE_MAX_INT) - base) / float(ChartPrestige.ids().size())
		ok(sum <= share, bid + ": its layers stay within its share of the safe integer")
		ok(sum + ChartPrestige.layer_cost(bid, top + 1) > share, bid + ": one more would not")
		all += sum
	ok(all <= float(AccountNum.SAFE_MAX_INT), "the base chart and every branch's every layer together stay a safe integer")


func test_d_buy_complete_and_reset() -> void:
	var ctx: AccountCtx = _ctx()
	var part: Dictionary = _acc(["wind"], 1e7)
	var base: Array = _base_ids(["blade"])
	part["tree"] = (part["tree"] as Array) + base.slice(0, base.size() - 2)
	part = SaveClean.new().restore(part)
	ok(ChartPrestige.base_left(part, "blade") > 0, "a branch not all owned")
	eq(ChartPrestige.state(part, "blade", "blade_p1"), "locked", "has its layers locked")
	ok(not AccountActions.prestige_buy(part, ctx, "blade", "blade_p1").ok, "and refuses to sell them")
	ok(not AccountActions.prestige_buy(part, ctx, "wind", "wind_p1").ok, "Wind has nothing to sell")
	var poor: Dictionary = _acc(["blade"], 14999.0)
	eq(AccountActions.prestige_buy(poor, ctx, "blade", "blade_p1").reason, "cannot", "too little Jade: refused")
	var acc: Dictionary = _acc(["blade", "body"], 3e6)
	var jade0: float = AccountNum.f(acc["jade"])
	var spent0: float = MeridianChart.spent(acc)
	ok(not AccountActions.prestige_buy(acc, ctx, "blade", "blade_p2").ok, "a point not linked to the gate: refused")
	var r: AccountActions.Result = AccountActions.prestige_buy(acc, ctx, "blade", "blade_p1")
	ok(r.ok, "the gate sells")
	eq(AccountNum.f(r.account["jade"]), jade0 - 15000.0, "for 15000")
	eq(ChartPrestige.entry(r.account, "blade")["cur"], ["blade_p1"], "and is saved under way")
	ok(not AccountActions.prestige_buy(r.account, ctx, "blade", "blade_p1").ok, "an owned point: refused")
	ok(not AccountActions.prestige_buy(r.account, ctx, "blade", "body_p1").ok, "another branch's id: refused")
	# Buy every open point until the layer is done.
	acc = r.account
	var bought: int = 1
	while ChartPrestige.layer(acc, "blade") == 1 and bought < 100:
		var next: String = ""
		for p: Variant in ChartPrestige.points("blade"):
			if ChartPrestige.state(acc, "blade", str((p as Dictionary)["id"])) == "open":
				next = str((p as Dictionary)["id"])
				break
		r = AccountActions.prestige_buy(acc, ctx, "blade", next)
		ok(r.ok, "open point " + next + " sells")
		acc = r.account
		bought += 1
	eq(bought, ChartPrestige.points("blade").size(), "every point of the layer bought once")
	eq(r.value, 1.0, "the last one completes it")
	eq(ChartPrestige.entry(acc, "blade"), {"done": 1.0, "cur": []}, "the next layer starts empty")
	eq(AccountNum.f(acc["jade"]), jade0 - 514000.0, "the layer cost 514000 in all")
	eq(ChartPrestige.state(acc, "blade", "blade_p1"), "open", "layer 2's gate opens")
	r = AccountActions.prestige_buy(acc, ctx, "blade", "blade_p1")
	eq(AccountNum.f(r.account["jade"]), jade0 - 514000.0 - 27000.0, "at layer 2's price")
	acc = r.account
	r = AccountActions.prestige_buy(acc, ctx, "body", "body_p1")
	acc = r.account
	eq(MeridianChart.spent(acc), spent0 + 514000.0 + 27000.0 + 14000.0, "the chart's Jade spent counts every layer")
	r = AccountActions.tree_respec(acc, ctx)
	ok(r.ok, "the chart's reset")
	eq(r.value, spent0 + 555000.0, "refunds the base points and every layer")
	eq(AccountNum.f(r.account["jade"]), jade0 + spent0, "to the Jade")
	ok(not r.account.has(ChartPrestige.KEY), "and the layers close with the base points")
	# The last layer counted: nothing more to buy.
	var top: Dictionary = _acc(["blade"], 9e15, {"blade": {"done": float(ChartPrestige.max_layers("blade")), "cur": []}})
	eq(ChartPrestige.state(top, "blade", "blade_p1"), "locked", "after the last layer counted nothing opens")


func test_e_the_save_field() -> void:
	var full: Array = ["blade", "fortune", "body", "spirit"]
	var acc: Dictionary = _acc(full, 0.0, {"blade": {"done": 2.0, "cur": ["blade_p1"]}, "body": {"done": 0.0, "cur": []}})
	eq(acc[ChartPrestige.KEY], {"blade": {"done": 2.0, "cur": ["blade_p1"]}}, "an empty entry is left out")
	var text: String = JsJson.write(acc)
	var back: Dictionary = SaveClean.new().read(text).account
	eq(JsJson.write(back), text, "the field reads back as written")
	eq(JsJson.write(SaveClean.new().restore(back)), text, "and cleaning it again changes nothing")
	eq(_acc(full, 0.0, {}).has(ChartPrestige.KEY), false, "an empty field is removed")
	eq(_acc(full, 0.0, "x").has(ChartPrestige.KEY), false, "so is one that is not an object")
	eq(_acc(["fortune"], 0.0, {"blade": {"done": 3.0, "cur": []}}).has(ChartPrestige.KEY), false,
			"layers of a branch whose base is not all owned are dropped")
	var odd: Dictionary = _acc(full, 0.0, {"blade": {"done": 1.5, "cur": ["blade_p1", "blade_p1", "zz", 3, "blade_p14", "blade_p2"]},
		"fortune": {"done": -2.0, "cur": ChartPrestige.points("fortune").map(func(p: Variant) -> Variant: return (p as Dictionary)["id"])},
		"body": {"done": 1e15, "cur": ["body_p1"]}, "wind": {"done": 4.0}})
	var want: Dictionary = {"blade": {"done": 1.0, "cur": ["blade_p1", "blade_p2"]}, "fortune": {"done": 1.0, "cur": []},
		"body": {"done": float(ChartPrestige.max_layers("body")), "cur": []}}
	eq(odd[ChartPrestige.KEY], want, "whole layers, known points once, reachable ones only, a full layer counted done, Wind dropped")
	# The file store keeps it.
	DirAccess.make_dir_recursive_absolute(GEN)
	var store: SaveStore = SaveStore.new(GEN)
	ok(store.write(acc, _ctx()), "the store writes the account")
	var loaded: Dictionary = SaveStore.new(GEN).load_account(_ctx())
	eq(loaded.get(ChartPrestige.KEY, null), acc[ChartPrestige.KEY], "and loads the layers back")
	for name: String in DirAccess.get_files_at(GEN):
		DirAccess.remove_absolute(GEN.path_join(name))
	DirAccess.remove_absolute(GEN)


func test_f_the_built_hero() -> void:
	var full: Array = ["blade", "fortune", "sect", "body", "spirit", "wind"]
	var bare: Dictionary = _acc(full, 0.0)
	var deep: Dictionary = _acc(full, 0.0, {"blade": {"done": 3.0, "cur": []}, "body": {"done": 3.0, "cur": ["body_p1"]},
		"fortune": {"done": 2.0, "cur": []}})
	var t0: Dictionary = MeridianChart.totals(bare)
	var t3: Dictionary = MeridianChart.totals(deep)
	var layer_dmg: float = 0.0
	var layer_hp: float = 0.0
	for p: Variant in ChartPrestige.points("blade"):
		layer_dmg += AccountNum.or0(ChartPrestige.point_stats(p as Dictionary, 1).get("dmg", null))
	var layer_armor: float = 0.0
	# Health and Armor are rising stats: each layer gives more (data "rise"), so layers 1 to 3 are summed one by one.
	for n: int in [1, 2, 3]:
		for p: Variant in ChartPrestige.points("body"):
			layer_hp += AccountNum.or0(ChartPrestige.point_stats(p as Dictionary, n).get("hp", null))
			layer_armor += AccountNum.or0(ChartPrestige.point_stats(p as Dictionary, n).get("armorFlat", null))
	_near(AccountNum.f(t3["dmg"]) - AccountNum.f(t0["dmg"]), 3.0 * layer_dmg, 1e-9, "three Blade layers add three times a layer's damage")
	var gate_hp: float = AccountNum.or0(ChartPrestige.point_stats(ChartPrestige.point("body", "body_p1"), 4).get("hp", null))
	_near(AccountNum.f(t3["hp"]) - AccountNum.f(t0["hp"]), layer_hp + gate_hp, 1e-9, "Body: three layers and the fourth's gate")
	ok(not t0.has("armorFlat"), "the base chart gives no Armor")
	var a0: float = AccountNum.f(ChartPrestige.point_stats(ChartPrestige.point("body", "body_p1"), 4).get("armorFlat", 0.0))
	_near(AccountNum.f(t3["armorFlat"]), layer_armor + a0, 1e-9, "Armor: three Body layers and the fourth's gate")
	ok(layer_armor > 60.0, "each Body layer gives more Armor than the one before (20 in the first)")
	_near(AccountNum.f(t3["luck"]) - AccountNum.f(t0["luck"]), 45.0 + 22.5, 1e-9, "Fortune: 45 then 22.5")
	var p0: Dictionary = HeroBuild.build(bare, 0)
	var p3: Dictionary = HeroBuild.build(deep, 0)
	ok(not p0.has("armorFlat"), "a hero without Armor is built as before (no armorFlat)")
	_near(AccountNum.f(p3["armorFlat"]), AccountNum.f(t3["armorFlat"]), 1e-9, "the built hero carries the Armor")
	# Armor, then the Blade points' armor penetration, come after every older stat.
	eq(JsJson.write((p3.keys() as Array).slice(-2)), JsJson.write(["armorFlat", "armorPen"]), "last")
	ok(AccountNum.f(p3["max"]) > AccountNum.f(p0["max"]) and AccountNum.f(p3["dmgMul"]) > AccountNum.f(p0["dmgMul"]), "more health and damage")
	ok(HeroBuild.power(p3) > HeroBuild.power(p0), "and a higher Power figure")
	var flat: float = AccountNum.f(p3["armorFlat"])
	var p3a: Dictionary = p3.duplicate()
	p3a.erase("armorFlat")
	var w: Dictionary = _c().power
	# The Power figure's copy of Armor's constants is the fight's own (data/fight/rules.json).
	for k: String in ["armor_flat_k", "armor_flat_cap"]:
		eq(AccountNum.f(w[k]), FightData.shared().rule(k), "the Power figure's " + k + " is the fight's")
	var cut: float = minf(AccountNum.f(w["armor_flat_cap"]), flat / (flat + AccountNum.f(w["armor_flat_k"]) * AccountNum.f(w["armor_flat_hit"])))
	p3a["max"] = AccountNum.f(p3["max"]) / (1.0 - cut)
	eq(HeroBuild.power(p3), HeroBuild.power(p3a), "Armor counts in Power as the health it saves on a hit of " + JsNum.num_text(AccountNum.f(w["armor_flat_hit"])))
	# Sealed Meridians: the chart left out, its layers with it.
	var sealed: PackedStringArray = PackedStringArray(["chart"])
	eq(JsJson.write(HeroBuild.build(deep, 0, sealed)), JsJson.write(HeroBuild.build(bare, 0, sealed)),
			"under Sealed Meridians the layers give nothing")
	eq(JsJson.write(HeroBuild.build(deep, 0, sealed)), JsJson.write(HeroBuild.build(_acc([], 0.0), 0, sealed)),
			"as the base chart gives nothing")


func test_g_flat_stats_rise_each_layer() -> void:
	# The owner, 21 December 2026: flat attack, health and Armor give more in every higher layer.
	var rise: Dictionary = ChartPrestige.rises()
	eq((rise.keys() as Array).size(), 3, "three rising stats")
	for k: String in ["atk", "hp", "armorFlat"]:
		ok(AccountNum.f(rise.get(k, 0.0)) > 1.0, k + " rises")
	eq(ChartPrestige.rise_at(8.0, 1.25, 1), 8.0, "layer 1: as written")
	eq(ChartPrestige.rise_at(8.0, 1.25, 2), 10.0, "layer 2: 1.25 times")
	eq(ChartPrestige.rise_at(8.0, 1.25, 3), 12.5, "layer 3")
	eq(ChartPrestige.rise_at(8.0, 1.25, 10), 59.6, "layer 10, floored to tenths")
	var atk: Array[float] = [0.0, 0.0]
	var dmg: Array[float] = [0.0, 0.0]
	for n: int in [1, 2]:
		for p: Variant in ChartPrestige.points("blade"):
			atk[n - 1] += AccountNum.or0(ChartPrestige.point_stats(p as Dictionary, n).get("atk", null))
			dmg[n - 1] += AccountNum.or0(ChartPrestige.point_stats(p as Dictionary, n).get("dmg", null))
	ok(atk[1] > atk[0], "Blade's flat attack grows from layer 1 to 2")
	_near(dmg[1], dmg[0], 1e-9, "its damage % does not")
