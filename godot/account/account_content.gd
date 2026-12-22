class_name AccountContent
extends RefCounted
## The account's content: data/account/account.json, written from the JavaScript game by
## tests/godot/ref/account_data.cjs (--check tells when they drift apart). Read through JsJson, so every number is
## exactly the one written there; numbers in the account rules come from here, never from .gd text. The Meridian
## Chart is the port's own (data/account/chart.json, written by tools/chart/make_chart.cjs), and the prices of the
## old chart come from its frozen copy (data/account/chart_v1.json) for the save step that refunds it; the chart that
## followed it is frozen too (data/account/chart_v2.json), for the save step 4->5 that refunds it. The gear rules
## are the port's own too (data/account/gear.json, the owner, 21 December 2026): its rarities, bag size and slot main
## stats replace the JavaScript game's; account.json's tier_mul, stats' roll sizes and rules.gear stay, for reading
## items from before (SaveClean.restore, AccountGear.convert_old).
## Read once and shared: nothing in here changes.

const FILE: String = "res://data/account/account.json"
const CHART_FILE: String = "res://data/account/chart.json"
const OLD_CHART_FILE: String = "res://data/account/chart_v1.json"
const V2_CHART_FILE: String = "res://data/account/chart_v2.json"
const GEAR_FILE: String = "res://data/account/gear.json"

var meta_v: float = 0.0
var heroes: Array = []
var recruit_cost: float = 0.0
var pages_per_manual: float = 0.0
var bag_cap: float = 0.0
var realms: Array = []
var stages: Array = []
## STATS: key -> {name, pct, roll, ...}
var stats: Dictionary = {}
var slots: Array = []
## slot id -> slot record
var slot_by_id: Dictionary = {}
var slot_ids: PackedStringArray = PackedStringArray()
var rarities: Array = []
## slot id -> Array of {id, name, desc}
var uniques: Dictionary = {}
## bounty type id -> record
var bounty_types: Dictionary = {}
var bounty_reward: Dictionary = {}
## The Meridian Chart: node id -> node {id, branch, kind, name, desc, cost, stats, x, y, links}, in the game's order.
var chart_nodes: Dictionary = {}
var chart_branches: Array = []
## The prestige layers (chart.json "prestige": cost, fade, words, branches; ChartPrestige reads them).
var chart_prestige: Dictionary = {}
## The hexagon the base chart is drawn in ({x, y, r, corner}: its centre, the distance to a corner, the first
## corner's angle in degrees), for the chart's view.
var chart_frame: Dictionary = {}
## The old chart's prices (chart_v1.json, frozen): node id -> Jade, for the save step 1->2.
var old_chart_cost: Dictionary = {}
## The second chart (chart_v2.json, frozen), for the save step 4->5: its "nodes" by id and its "branches" and
## "prestige" as saved.
var v2_chart_nodes: Dictionary = {}
var v2_chart: Dictionary = {}
## old v1/v2 `ranks`: Array of {top, prices}
var old_ranks: Array = []
var keep_arts: Array = []
var renown_first_paid: float = 0.0
## vow id -> points per degree (Array), in the game's order
var vow_pts: Dictionary = {}
## the Vows in the game's order: {id, set, name, full, glyph, deg (texts), pts}
var vow_defs: Array = []
var vow_by_id: Dictionary = {}
## vows.js's numbers: the reward per point, the ranks that open each set, the run tunes and hero changes by degree
var vow_rules: Dictionary = {}
## ascent.js's purse numbers (share per floor, what a fall keeps)
var ascent_rules: Dictionary = {}
## tier_mul[t - 1] for t = 1 .. tier_mul.size()
var tier_mul: PackedFloat64Array = PackedFloat64Array()
var clean: Dictionary = {}
var progress: Dictionary = {}
var gear: Dictionary = {}
var build: Dictionary = {}
var power: Dictionary = {}
## The manuals, in the order nextPage picks from (arts.js manualIds).
var manual_ids: PackedStringArray = PackedStringArray()
## Per hero: its arts and unions in artArsenal's order, each {id, unlock (null or {level?, stars?}), hero (null for
## none), union, awakeners: [{id, unlock, hero}]}.
var arsenal: Array = []
## The Renown ranks (ranks.js as the port has them: unlocks and gifts only): {defaults, table: [{k, perk, gifts}],
## first_paid, echo_at, echo_step, echo_pay, chart: the chart's stats that do what the ranks' bonuses did ({perks,
## tunes, ward, sig, bell}: Ranks, HeroBuild)}.
var ranks: Dictionary = {}
## Rank index -> its table entry.
var rank_by_k: Dictionary = {}
var rolls: Dictionary = {}
var actions: Dictionary = {}
var daily: Dictionary = {}
var bank: Dictionary = {}
## Hero levels bought with Jade and pills, the shards' cut (account_ref.cjs PORT_LEVELS) and the starting weapon
## (PORT_START: per hero [{id, stars}], rank_cap, rank_at, sig_dmg, sig_haste).
var levels: Dictionary = {}
var start: Dictionary = {}
## data/account/gear.json: the gear rules (rarities, main stats, tiers, substats, merit).
var gear2: Dictionary = {}
## The fight's run lengths merit's caps are made from (gear.json merit about): a stage's seconds before its master
## (data/fight/rules.json run_length) and an Ascent floor's before its guardian (data/fight/ascent.json wave).
var stage_secs: float = 0.0
var floor_secs: float = 0.0
## tier_up[t - 1]: tier t's main stat factor, tier_growth^(t - 1), made by repeated multiplication (no pow).
var tier_up: PackedFloat64Array = PackedFloat64Array()
## Reasons the file could not be read; empty when all is well.
var errors: PackedStringArray = PackedStringArray()

static var _shared: AccountContent = null


static func shared() -> AccountContent:
	if _shared == null:
		_shared = AccountContent.new()
		_shared._load(FILE)
		_shared._load_chart(CHART_FILE, OLD_CHART_FILE)
		_shared._load_gear(GEAR_FILE)
	return _shared


## A number from a record (0 when missing or not a number).
static func num(d: Dictionary, key: String) -> float:
	var v: Variant = d.get(key, 0.0)
	if v is float:
		var f: float = v
		return f
	return 0.0


func _load(path: String) -> void:
	var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(path))
	if not parsed.ok or not (parsed.value is Dictionary):
		errors.append("%s: %s" % [path, parsed.error])
		return
	var d: Dictionary = parsed.value
	meta_v = num(d, "meta_v")
	heroes = d.get("heroes", [])
	recruit_cost = num(d, "recruit_cost")
	pages_per_manual = num(d, "pages_per_manual")
	bag_cap = num(d, "bag_cap")
	realms = d.get("realms", [])
	stages = d.get("stages", [])
	stats = d.get("stats", {})
	slots = d.get("slots", [])
	for s: Dictionary in slots:
		var sid: String = s["id"]
		slot_by_id[sid] = s
		slot_ids.append(sid)
	rarities = d.get("rarities", [])
	uniques = d.get("uniques", {})
	for b: Dictionary in d.get("bounty_types", []):
		bounty_types[b["id"]] = b
	bounty_reward = d.get("bounty_reward", {})
	old_ranks = d.get("old_ranks", [])
	keep_arts = d.get("keep_arts", [])
	renown_first_paid = num(d, "renown_first_paid")
	for v: Dictionary in d.get("vows", []):
		vow_pts[v["id"]] = v["pts"]
		vow_defs.append(v)
		vow_by_id[v["id"]] = v
	for t: Variant in d.get("tier_mul", []):
		var f: float = t
		tier_mul.append(f)
	var rules: Dictionary = d.get("rules", {})
	clean = rules.get("clean", {})
	progress = rules.get("progress", {})
	gear = rules.get("gear", {})
	build = rules.get("build", {})
	power = rules.get("power", {})
	rolls = rules.get("rolls", {})
	actions = rules.get("actions", {})
	daily = rules.get("daily", {})
	bank = rules.get("bank", {})
	levels = rules.get("levels", {})
	start = rules.get("start", {})
	vow_rules = rules.get("vows", {})
	ascent_rules = rules.get("ascent", {})
	for m: Variant in d.get("manual_ids", []):
		manual_ids.append(str(m))
	arsenal = d.get("arsenal", [])
	ranks = d.get("ranks", {})
	for r: Dictionary in ranks.get("table", []):
		rank_by_k[int(num(r, "k"))] = r
	if not ranks.get("chart", null) is Dictionary:
		errors.append(path + ": ranks.chart is missing")
		ranks["chart"] = {"perks": [], "tunes": {}, "ward": "", "sig": "", "bell": ""}
	if heroes.is_empty() or realms.is_empty() or tier_mul.is_empty() or rank_by_k.is_empty() \
			or manual_ids.is_empty() or arsenal.is_empty() or rolls.is_empty() or bank.is_empty() \
			or vow_rules.is_empty() or ascent_rules.is_empty():
		errors.append(path + ": a table is missing")


## The port's gear rules: the rarities and the bag size replace the JavaScript game's, each slot's main stat is the
## one gear.json names, and the tiers' factors are made.
func _load_gear(path: String) -> void:
	var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(path))
	if not parsed.ok or not (parsed.value is Dictionary):
		errors.append("%s: %s" % [path, parsed.error])
		return
	gear2 = parsed.value
	rarities = gear2.get("rarities", [])
	bag_cap = num(gear2, "bag_cap")
	var mains: Dictionary = gear2.get("main", {})
	for s: Dictionary in slots:
		var m: Array = mains.get(s["id"], [])
		if m.size() != 2:
			errors.append(path + ": no main stat for slot " + str(s["id"]))
			continue
		s["main"] = m[0]
	var x: float = 1.0
	for i: int in int(num(gear2, "tier_max")):
		tier_up.append(x)
		x *= num(gear2, "tier_growth")
	if rarities.is_empty() or tier_up.is_empty() or not (gear2.get("merit", null) is Dictionary):
		errors.append(path + ": a gear table is missing")
	# The highest stage's tier (one every stages_per_tier stages, up to clean.stage_max) must have a main stat factor,
	# or an item rolled there would be clamped to a lower tier when the save is read again.
	var per: float = num(gear2, "stages_per_tier")
	if not (per >= 1.0) or 1.0 + floorf((num(clean, "stage_max") - 1.0) / per) > float(tier_up.size()):
		errors.append(path + ": the highest stage's tier is past tier_max")
	# The stage's length (rules.json pace.run_length when the pace is on, else run_length) and the Ascent mode's
	# floor (ascent.json mode.wave), up to the master and the guardian.
	var pace: Dictionary = _fight_obj("res://data/fight/rules.json", "pace")
	stage_secs = num(pace, "run_length") if AccountNum.truthy(pace.get("on", null)) \
			else _fight_num("res://data/fight/rules.json", "run_length")
	floor_secs = num(_fight_obj("res://data/fight/ascent.json", "mode"), "wave")
	if not (stage_secs > 0.0 and floor_secs > 0.0):
		errors.append("the fight's run lengths are missing (rules.json pace, ascent.json mode.wave)")


## One number of a fight table, read for the account's rules (an error when it is missing).
func _fight_obj(path: String, key: String) -> Dictionary:
	var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(path))
	if not parsed.ok or not (parsed.value is Dictionary) or not ((parsed.value as Dictionary).get(key, null) is Dictionary):
		errors.append("%s: no %s" % [path, key])
		return {}
	return (parsed.value as Dictionary)[key]


func _fight_num(path: String, key: String) -> float:
	var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(path))
	if not parsed.ok or not (parsed.value is Dictionary) or not AccountNum.is_num((parsed.value as Dictionary).get(key, null)):
		errors.append("%s: no %s" % [path, key])
		return 0.0
	return AccountNum.f((parsed.value as Dictionary)[key])


## The chart and the old chart's prices.
func _load_chart(path: String, old_path: String) -> void:
	var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(path))
	if not parsed.ok or not (parsed.value is Dictionary):
		errors.append("%s: %s" % [path, parsed.error])
		return
	var chart: Dictionary = parsed.value
	chart_branches = chart.get("branches", [])
	for n: Dictionary in chart.get("nodes", []):
		chart_nodes[n["id"]] = n
	chart_prestige = AccountNum.meta_obj(chart.get("prestige", null))
	chart_frame = AccountNum.meta_obj(chart.get("frame", null))
	var old: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(old_path))
	if not old.ok or not (old.value is Dictionary):
		errors.append("%s: %s" % [old_path, old.error])
		return
	for n: Dictionary in (old.value as Dictionary).get("nodes", []):
		old_chart_cost[n["id"]] = num(n, "cost")
	var v2: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(V2_CHART_FILE))
	if not v2.ok or not (v2.value is Dictionary):
		errors.append("%s: %s" % [V2_CHART_FILE, v2.error])
		return
	v2_chart = v2.value
	for n: Dictionary in v2_chart.get("nodes", []):
		v2_chart_nodes[n["id"]] = n
	if v2_chart_nodes.is_empty():
		errors.append(V2_CHART_FILE + ": the chart is missing")
	if chart_nodes.is_empty() or chart_branches.is_empty() or old_chart_cost.is_empty():
		errors.append(path + ": the chart is missing")
