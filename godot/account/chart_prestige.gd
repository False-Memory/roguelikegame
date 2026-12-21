class_name ChartPrestige
extends RefCounted
## The Meridian Chart's prestige layers (the owner, 21 December 2026): owning every point of a branch opens its first
## layer, owning every point of a layer the next, without end. Each layer is a small tree of its own (data/account/
## chart.json "prestige", written by tools/chart/make_chart.cjs), the same points every layer: the stats in a point's
## "stats" are given again by every layer, those in the data's "rise" grow by their factor each layer (flat attack, health and Armor:
## later layers give more), those in its "fade" halve each layer (floored to tenths, so they add up to
## at most twice the first layer's). Prices are worked out here: a layer's point of tier t costs first x growth^t
## (two significant figures), layer 1's first is start x the branch's dearest point, layer N + 1's is step x layer N's
## first (two significant figures again; the owner asked for a gentler rise, 21 December 2026). Wind has no layers.
## The save holds one optional field, "prestige": {branch id: {"done": layers completed, "cur": [the points of the
## layer under way, in the order bought]}}; an account without it has none (no version step). Reads a clean account
## and changes nothing; tests/godot/ref/account_ref.cjs is its JavaScript twin.

const KEY: String = "prestige"
## The most layers counted, whatever the prices: a guard for the loops.
const LAYER_GUARD: int = 1000

## first(branch, layer) worked out so far: branch id -> [first of layer 1, of layer 2, ...].
static var _firsts: Dictionary = {}
## max_layers by branch id.
static var _max: Dictionary = {}


static func _data() -> Dictionary:
	return AccountContent.shared().chart_prestige


## The branches that have layers, in the chart's order.
static func ids() -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for b: Variant in _data().get("branches", []):
		out.append(str((b as Dictionary)["id"]))
	return out


## A branch's layer data ({id, branch, points, ...}), or {} for a branch without layers.
static func branch(bid: String) -> Dictionary:
	for b: Variant in _data().get("branches", []):
		var d: Dictionary = b
		if str(d["id"]) == bid:
			return d
	return {}


## The base chart's branch index of branch id bid (-1 when unknown).
static func branch_index(bid: String) -> int:
	var bs: Array = AccountContent.shared().chart_branches
	for i: int in bs.size():
		if str((bs[i] as Dictionary).get("id", "")) == bid:
			return i
	return -1


static func points(bid: String) -> Array:
	return branch(bid).get("points", [])


static func point(bid: String, pid: String) -> Dictionary:
	for p: Variant in points(bid):
		var d: Dictionary = p
		if str(d["id"]) == pid:
			return d
	return {}


## Two significant figures (make_chart.cjs nice), without logarithms: x / p rounded, times p, p a power of ten that
## leaves x / p below 100.
static func nice(x: float) -> float:
	if not is_finite(x):
		return INF
	var p: float = 1.0
	while x / p >= 100.0:
		p *= 10.0
	return JsNum.math_round(x / p) * p


static func _cost_rule(key: String) -> float:
	return AccountContent.num(AccountNum.meta_obj(_data().get("cost", null)), key)


## The price of a layer's first point (tier 0).
static func first(bid: String, layer: int) -> float:
	if layer < 1 or branch(bid).is_empty():
		return INF
	if not _firsts.has(bid):
		var b: int = branch_index(bid)
		var dear: float = 0.0
		for id: Variant in AccountContent.shared().chart_nodes:
			var n: Dictionary = AccountContent.shared().chart_nodes[id]
			if int(AccountContent.num(n, "branch")) == b:
				dear = maxf(dear, AccountContent.num(n, "cost"))
		_firsts[bid] = [nice(_cost_rule("start") * dear)]
	var list: Array = _firsts[bid]
	while list.size() < layer:
		var last: float = list[list.size() - 1]
		list.append(nice(_cost_rule("step") * last))
	return list[layer - 1]


## first x growth^tier, two significant figures (the power by repeated multiplication).
static func cost_of(first_cost: float, tier: int) -> float:
	var x: float = first_cost
	for i: int in tier:
		x *= _cost_rule("growth")
	return nice(x)


## The price of point pid in the given layer.
static func cost(bid: String, layer: int, pid: String) -> float:
	return cost_of(first(bid, layer), int(AccountContent.num(point(bid, pid), "tier")))


## A whole layer's price.
static func layer_cost(bid: String, layer: int) -> float:
	var sum: float = 0.0
	var f0: float = first(bid, layer)
	for p: Variant in points(bid):
		sum += cost_of(f0, int(AccountContent.num(p as Dictionary, "tier")))
	return sum


## The most layers a branch counts: its layers up to it cost no more than an equal share (one for each branch with
## layers) of what the safe integer leaves over the whole base chart, so that the base chart and every branch's
## layers together, the Jade spent and refunded, stay exact.
static func max_layers(bid: String) -> int:
	if branch(bid).is_empty():
		return 0
	if not _max.has(bid):
		var base: float = 0.0
		for id: Variant in AccountContent.shared().chart_nodes:
			base += AccountContent.num(AccountContent.shared().chart_nodes[id] as Dictionary, "cost")
		var limit: float = (float(AccountNum.SAFE_MAX_INT) - base) / float(ids().size())
		var sum: float = 0.0
		var n: int = 0
		while n < LAYER_GUARD:
			sum += layer_cost(bid, n + 1)
			if not (sum <= limit):
				break
			n += 1
		_max[bid] = n
	return _max[bid]


## A fading stat in the given layer: v x fade^(layer - 1), floored to tenths.
static func fade_at(v: float, layer: int) -> float:
	var x: float = v
	var k: float = AccountNum.f(_data().get("fade", 0.5))
	for i: int in layer - 1:
		x *= k
	return JsNum.math_floor(x * 10.0) / 10.0


## The rising stats: stat -> its factor per layer (data "rise").
static func rises() -> Dictionary:
	return AccountNum.meta_obj(_data().get("rise", null))


## A rising stat in the given layer: v x rise^(layer - 1), floored to tenths.
static func rise_at(v: float, k: float, layer: int) -> float:
	var x: float = v
	for i: int in layer - 1:
		x *= k
	return JsNum.math_floor(x * 10.0) / 10.0


## A point's stats in the given layer: its stats (those in the data's "rise" grown for the layer), then its fading
## stats that are still above 0.
static func point_stats(p: Dictionary, layer: int) -> Dictionary:
	var out: Dictionary = (p.get("stats", {}) as Dictionary).duplicate()
	var rise: Dictionary = rises()
	for k: Variant in out.keys():
		if rise.has(k):
			out[k] = rise_at(AccountNum.f(out[k]), AccountNum.f(rise[k]), layer)
	var fd: Dictionary = AccountNum.meta_obj(p.get("fade", null))
	for k: Variant in fd:
		var v: float = fade_at(AccountNum.f(fd[k]), layer)
		if v > 0.0:
			out[k] = v
	return out


## Whether the account owns every point of the base chart's branch bid (the origin aside).
static func base_done(acc: Dictionary, bid: String, own: Dictionary = {}) -> bool:
	var b: int = branch_index(bid)
	if b < 0 or branch(bid).is_empty():
		return false
	var o: Dictionary = own if not own.is_empty() else MeridianChart.owned_set(acc)
	for id: Variant in AccountContent.shared().chart_nodes:
		var n: Dictionary = AccountContent.shared().chart_nodes[id]
		if int(AccountContent.num(n, "branch")) == b and not o.has(id):
			return false
	return true


## How many base points of branch bid are still to own.
static func base_left(acc: Dictionary, bid: String) -> int:
	var b: int = branch_index(bid)
	var o: Dictionary = MeridianChart.owned_set(acc)
	var left: int = 0
	for id: Variant in AccountContent.shared().chart_nodes:
		var n: Dictionary = AccountContent.shared().chart_nodes[id]
		if int(AccountContent.num(n, "branch")) == b and not o.has(id):
			left += 1
	return left


## The account's progress in branch bid: {"done": layers completed, "cur": the current layer's points}.
static func entry(acc: Dictionary, bid: String) -> Dictionary:
	var all: Dictionary = AccountNum.meta_obj(acc.get(KEY, null))
	var e: Dictionary = AccountNum.meta_obj(all.get(bid, null))
	var cur: Array = []
	if e.get("cur", null) is Array:
		cur = e["cur"]
	return {"done": AccountNum.or0(e.get("done", null)), "cur": cur}


## The layer under way (layers completed + 1).
static func layer(acc: Dictionary, bid: String) -> int:
	return int(AccountNum.f(entry(acc, bid)["done"])) + 1


## A point of the layer under way: "owned", "open" (the gate, or linked to an owned point) or "locked" (also when
## the branch's base points are not all owned, or every layer is done).
static func state(acc: Dictionary, bid: String, pid: String) -> String:
	var p: Dictionary = point(bid, pid)
	if p.is_empty() or not base_done(acc, bid):
		return "locked"
	var e: Dictionary = entry(acc, bid)
	if AccountNum.f(e["done"]) >= float(max_layers(bid)):
		return "locked"
	var cur: Array = e["cur"]
	if cur.has(pid):
		return "owned"
	if AccountContent.num(p, "tier") == 0.0:
		return "open"
	for o: Variant in p.get("links", []):
		if cur.has(o):
			return "open"
	return "locked"


## Adds every layer's stats to out (MeridianChart.totals), rounding to two decimals after every addition: for each
## branch in the chart's order, the completed layers in order, then the current layer's points in the order bought.
static func add_totals(acc: Dictionary, out: Dictionary) -> void:
	if not acc.get(KEY, null) is Dictionary:
		return
	for bid: String in ids():
		var e: Dictionary = entry(acc, bid)
		var done: int = int(AccountNum.f(e["done"]))
		for l: int in range(1, done + 1):
			for p: Variant in points(bid):
				_add(out, point_stats(p as Dictionary, l))
		for pid: Variant in (e["cur"] as Array):
			_add(out, point_stats(point(bid, str(pid)), done + 1))


static func _add(out: Dictionary, st: Dictionary) -> void:
	for k: Variant in st:
		out[k] = AccountNum.fixed2(AccountNum.or0(out.get(k, null)) + AccountNum.f(st[k]))


## Jade spent on prestige: every completed layer, then the current layer's points.
static func spent(acc: Dictionary) -> float:
	var jade: float = 0.0
	if not acc.get(KEY, null) is Dictionary:
		return jade
	for bid: String in ids():
		var e: Dictionary = entry(acc, bid)
		var done: int = int(AccountNum.f(e["done"]))
		for l: int in range(1, done + 1):
			jade += layer_cost(bid, l)
		for pid: Variant in (e["cur"] as Array):
			jade += cost(bid, done + 1, str(pid))
	return jade


## The saved field made clean, or null when nothing is left (the key is then removed). For each branch with layers,
## in the chart's order: only when the base branch is all owned; done a whole number from 0 to max_layers; cur the
## known points of the branch once each, in saved order, those reachable from the gate through cur; a full layer in
## cur counts as one more layer done. Entries with nothing done or bought are left out.
## Paid layers are dropped here with no Jade back. So a release that adds base points to a branch, or raises prices
## so that max_layers falls, needs its own save upgrade step that refunds the prestige it would drop.
static func clean(v: Variant, acc: Dictionary) -> Variant:
	if not v is Dictionary:
		return null
	var all: Dictionary = v
	var own: Dictionary = MeridianChart.owned_set(acc)
	var out: Dictionary = {}
	for bid: String in ids():
		var e: Dictionary = AccountNum.meta_obj(all.get(bid, null))
		if e.is_empty() or not base_done(acc, bid, own):
			continue
		var top: float = float(max_layers(bid))
		var done: float = AccountNum.meta_int(e.get("done", null), 0.0, 0.0, top)
		var cur: Array = _reachable(bid, e.get("cur", null)) if done < top else []
		if cur.size() == points(bid).size():
			done += 1.0
			cur = []
		if done > 0.0 or not cur.is_empty():
			out[bid] = {"done": done, "cur": cur}
	return out if not out.is_empty() else null


## The saved points of branch bid that are known, once each, and reachable from the gate through the saved points,
## in saved order.
static func _reachable(bid: String, v: Variant) -> Array:
	var known: Array = []
	if v is Array:
		for id: Variant in (v as Array):
			if id is String and not known.has(id) and not point(bid, str(id)).is_empty():
				known.append(id)
	var reach: Dictionary = {}
	var todo: Array = []
	for id: Variant in known:
		if AccountContent.num(point(bid, str(id)), "tier") == 0.0:
			reach[id] = true
			todo.append(id)
	while not todo.is_empty():
		var id: Variant = todo.pop_back()
		for o: Variant in point(bid, str(id)).get("links", []):
			if known.has(o) and not reach.has(o):
				reach[o] = true
				todo.append(o)
	var out: Array = []
	for id: Variant in known:
		if reach.has(id):
			out.append(id)
	return out


## The given layer of branch bid as chart points (the base chart's shape: id, branch, kind, name, desc, cost, stats,
## x, y, links), for the chart's view.
static func layer_nodes(bid: String, layer_n: int) -> Dictionary:
	var out: Dictionary = {}
	var b: float = float(branch_index(bid))
	var words: Dictionary = AccountNum.meta_obj(_data().get("words", null))
	for p: Variant in points(bid):
		var d: Dictionary = p
		var st: Dictionary = point_stats(d, layer_n)
		var desc: String = str(d.get("desc", ""))
		var fd: Dictionary = AccountNum.meta_obj(d.get("fade", null))
		for k: Variant in fd:
			if st.has(k):
				desc = desc.trim_suffix(".") + ", " + str(words.get(k, "+{v} " + str(k))).replace("{v}", JsNum.num_text(AccountNum.f(st[k]))) + "."
		out[d["id"]] = {"id": d["id"], "branch": b, "kind": d["kind"], "name": d["name"], "desc": desc,
			"cost": cost(bid, layer_n, str(d["id"])), "stats": st, "x": d["x"], "y": d["y"], "links": d["links"]}
	return out
