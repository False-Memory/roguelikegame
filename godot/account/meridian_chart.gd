class_name MeridianChart
extends RefCounted
## The Meridian Chart (tree.js): 79 nodes from data/account/account.json (their links in both directions, written
## from the JavaScript game's treeBuild), what an account owns, each node's state, the Jade spent and the stats the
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
	var nodes: Dictionary = AccountContent.shared().chart_nodes
	var out: PackedStringArray = PackedStringArray([ROOT])
	var saved: Variant = acc.get("tree", null)
	if saved is Array:
		var list: Array = saved
		for v: Variant in list:
			if not (v is String):
				continue
			var id: String = v
			if nodes.has(id) and not out.has(id):
				out.append(id)
	return out


## "owned", "open" (touches an owned node) or "locked".
static func state(acc: Dictionary, id: String) -> String:
	var n: Dictionary = node(id)
	if n.is_empty():
		return "locked"
	var own: PackedStringArray = owned(acc)
	if own.has(id):
		return "owned"
	var links: Array = n["links"]
	for link: Variant in links:
		if own.has(str(link)):
			return "open"
	return "locked"


## Jade the owned nodes cost at today's prices.
static func spent(acc: Dictionary) -> float:
	var jade: float = 0.0
	for id: String in owned(acc):
		jade += AccountContent.num(node(id), "cost")
	return jade


## tree.js treeTotals: the owned nodes' stats summed in owned order, rounded to two decimals after every addition.
static func totals(acc: Dictionary) -> Dictionary:
	var out: Dictionary = {}
	for id: String in owned(acc):
		var st: Dictionary = node(id)["stats"]
		for k: Variant in st:
			out[k] = AccountNum.fixed2(AccountNum.or0(out.get(k, null)) + AccountNum.f(st[k]))
	return out
