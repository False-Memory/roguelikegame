class_name MeridianChart
extends RefCounted
## The Meridian Chart (tree.js): its points from data/account/chart.json (249 today, made by tools/chart/make_chart.cjs;
## their links in both directions), what an account owns, each node's state, the Jade spent and the stats the
## owned nodes add up to. Reads a clean account and changes nothing.

const ROOT: String = "root"


static func node(id: String) -> Dictionary:
	var nodes: Dictionary = AccountContent.shared().chart_nodes
	if nodes.has(id):
		var n: Dictionary = nodes[id]
		return n
	return {}


## tree.js treeOwned: "root", then the saved ids the chart knows, each once, in saved order.
static func owned(acc: Dictionary) -> PackedStringArray:
	return PackedStringArray(owned_set(acc).keys())


## The owned ids as a set (id -> true), in owned order: built once and handed to state_in for many points.
static func owned_set(acc: Dictionary) -> Dictionary:
	var nodes: Dictionary = AccountContent.shared().chart_nodes
	var out: Dictionary = {ROOT: true}
	var saved: Variant = acc.get("tree", null)
	if saved is Array:
		var list: Array = saved
		for v: Variant in list:
			if v is String and nodes.has(v):
				out[v] = true
	return out


## "owned", "open" (touches an owned node) or "locked".
static func state(acc: Dictionary, id: String) -> String:
	return state_in(owned_set(acc), id)


## state with the owned set already built (owned_set).
static func state_in(own: Dictionary, id: String) -> String:
	var n: Dictionary = node(id)
	if n.is_empty():
		return "locked"
	if own.has(id):
		return "owned"
	var links: Array = n["links"]
	for link: Variant in links:
		if own.has(str(link)):
			return "open"
	return "locked"


## Jade the owned nodes cost at today's prices, and the prestige layers (ChartPrestige.spent).
static func spent(acc: Dictionary) -> float:
	var jade: float = 0.0
	for id: String in owned(acc):
		jade += AccountContent.num(node(id), "cost")
	return jade + ChartPrestige.spent(acc)


## tree.js treeTotals: the owned nodes' stats summed in owned order, rounded to two decimals after every addition;
## then the prestige layers' (ChartPrestige.add_totals).
static func totals(acc: Dictionary) -> Dictionary:
	var out: Dictionary = {}
	for id: String in owned(acc):
		var st: Dictionary = node(id)["stats"]
		for k: Variant in st:
			out[k] = AccountNum.fixed2(AccountNum.or0(out.get(k, null)) + AccountNum.f(st[k]))
	ChartPrestige.add_totals(acc, out)
	return out
