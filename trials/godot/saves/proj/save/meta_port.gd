## meta_port.gd - the save reader of today's game, ported line by line to typed GDScript (Godot 4.8).
## Source (snapshot of 17 Dec 2026, see ../snap): meta.js metaUp / metaSteps / metaVer / metaRestore and what it calls
## (metaFresh, metaObj, metaInt, metaCounts, metaHero, metaItem, metaBag, metaDaily, metaRankRefund, metaOldRanks), and
## the five feature cleaners registered through metaExt: arts.js 'arsenal', ranks.js 'renown', vows.js 'vows'
## (+ vowTrim), ascent.js 'ascent', saves.js 'sav'. Content tables (slots, uniques, rolled stats, bounty types, vows)
## are copied from data.js / vows.js; in a real port they would come from the game's data files.
## JSON values are Variant (Dictionary / Array / float / String / bool / null): every number is a float, as JSON gives.
extends RefCounted

const META_V: int = 1
const MAX_SAFE: float = 9007199254740991   # an int literal: the float literal 9007199254740991.0 reads as ...990 in GDScript
const KEEP: Array[String] = ["spirit", "ribbon", "quake", "shade", "thread", "rhythm", "goldbell", "mark", "myriad",
	"vermilion", "pillar", "eclipse"]
const HERO_COUNT: int = 7          # data.js heroes (all 7 pass the portrait gate in the page)
const STAGE_COUNT: int = 6         # data.js stages
const REALM_COUNT: int = 30        # data.js realms
const RANK_FIRST_PAID: float = 6.0 # ranks.js rankFirstPaid
const SLOT_IDS: Array[String] = ["charm", "robe", "boots", "pendant"]
const SLOT_BASE0: Dictionary = {"charm": "Red Tassel", "robe": "Hemp Robe", "boots": "Straw Sandals",
	"pendant": "Jade Pendant"}
const UNIQUES: Dictionary = {"charm": ["dragon", "ember"], "robe": ["phoenix", "turtle"], "boots": ["cloud", "swallow"],
	"pendant": ["toad", "moon"]}
# STATS keys that have `roll` (the only stats gear can carry)
const ROLLED: Array[String] = ["dmg", "hp", "speed", "crit", "critDmg", "haste", "armor", "regen", "pickup", "jade",
	"luck", "dash"]
const BOUNTY_IDS: Array[String] = ["kills", "elites", "seconds", "wins", "items", "level", "forge", "events", "awakens",
	"unions"]
# vows.js vowDefs: id -> pts per degree, in vowIds order
const VOW_PTS: Dictionary = {"iron": [1, 2, 4], "silk": [1, 2, 4], "thunder": [1, 3], "swift": [2, 4], "beggar": [2, 4],
	"twin": [2, 3], "bowl": [2, 4], "rain": [2, 3], "pond": [2, 4], "wrath": [2, 4], "incense": [2, 4], "blade": [2, 4],
	"hunted": [2, 4], "breath": [3]}
# meta.js metaOldRanks: [highest rank, price base, price step] (price(r) = base + r*step)
const OLD_RANKS: Array = [[5, 10, 30], [5, 10, 30], [5, 10, 30], [5, 10, 30], [3, 80, 90], [5, 40, 45], [5, 30, 40]]


# ---------------------------------------------------------------- JavaScript semantics the port needs
## JavaScript truthiness (!!v). Godot's own bool(v) differs: an empty Array or Dictionary is false in Godot, true in JS.
static func truthy(v: Variant) -> bool:
	match typeof(v):
		TYPE_NIL:
			return false
		TYPE_BOOL:
			return v
		TYPE_INT:
			return v != 0
		TYPE_FLOAT:
			var f: float = v
			return f != 0.0 and not is_nan(f)
		TYPE_STRING:
			var s: String = v
			return not s.is_empty()
	return true


static func is_num(v: Variant) -> bool:
	return typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT


static func is_finite_num(v: Variant) -> bool:
	if not is_num(v):
		return false
	var f: float = v
	return is_finite(f)


## o?.[k] for a JSON value: a Dictionary's key; an Array's element when k is an index; otherwise null (undefined).
static func get_k(o: Variant, k: String) -> Variant:
	if o is Dictionary:
		var d: Dictionary = o
		return d.get(k, null)
	if o is Array and k.is_valid_int():
		var a: Array = o
		var i: int = k.to_int()
		return a[i] if i >= 0 and i < a.size() else null
	return null


static func get_i(o: Variant, i: int) -> Variant:
	return get_k(o, str(i))


# ---------------------------------------------------------------- meta.js helpers
## metaObj
static func obj(v: Variant) -> Dictionary:
	if v is Dictionary:
		return v
	return {}


## metaInt(v, fallback, min, max)
static func int_of(v: Variant, fallback: float = 0.0, mn: float = 0.0, mx: float = MAX_SAFE) -> float:
	if is_finite_num(v):
		var f: float = v
		return floorf(minf(mx, maxf(mn, f)))
	return fallback


## metaCounts
static func counts(raw: Variant) -> Dictionary:
	var out: Dictionary = {}
	var d: Dictionary = obj(raw)
	for k: Variant in d.keys():
		var v: Variant = d[k]
		if is_finite_num(v) and float(v) >= 0.0:
			out[k] = v
	return out


## metaHero
static func hero(raw: Variant) -> Dictionary:
	var o: Dictionary = obj(raw)
	var stars: float = int_of(o.get("stars"), 1.0, 1.0, 5.0)
	var h: Dictionary = o.duplicate()
	h["level"] = int_of(o.get("level"), 1.0, 1.0, stars * 10.0)
	h["xp"] = int_of(o.get("xp"))
	h["stars"] = stars
	h["shards"] = int_of(o.get("shards"))
	h["recruited"] = truthy(o.get("recruited"))
	return h


## metaItem: null when the slot is unknown
static func item(raw: Variant) -> Variant:
	var o: Dictionary = obj(raw)
	var slot_v: Variant = o.get("slot")
	if not (slot_v is String) or not SLOT_IDS.has(slot_v):
		return null
	var slot: String = slot_v
	var affixes: Array = []
	var src: Variant = o.get("affixes")
	if src is Array:
		for a: Variant in src:
			if a is Array:
				var arr: Array = a
				var k: Variant = arr[0] if arr.size() > 0 else null
				var f: Variant = arr[1] if arr.size() > 1 else null
				if k is String and ROLLED.has(k) and is_finite_num(f):
					affixes.append([k, minf(2.0, maxf(0.1, float(f)))])
	var it: Dictionary = o.duplicate()
	it["id"] = int_of(o.get("id"))
	it["rarity"] = int_of(o.get("rarity"), 0.0, 0.0, 4.0)
	it["tier"] = int_of(o.get("tier"), 1.0, 1.0, 99.0)
	it["plus"] = int_of(o.get("plus"), 0.0, 0.0, 10.0)
	it["spent"] = int_of(o.get("spent"))
	it["affixes"] = affixes
	var nm: Variant = o.get("name")
	it["name"] = nm if nm is String and not String(nm).is_empty() else SLOT_BASE0[slot]
	it["locked"] = truthy(o.get("locked"))
	it["fresh"] = truthy(o.get("fresh"))
	var uq: Variant = it.get("unique")
	var uniques: Array = UNIQUES[slot]
	if not (uq is String and uniques.has(uq)):
		it.erase("unique")
	return it


## metaBag -> {"bag": Array, "next": float}
static func bag_of(raw: Variant, saved_next: Variant) -> Dictionary:
	var bag: Array = []
	if raw is Array:
		for x: Variant in raw:
			var it: Variant = item(x)
			if it != null:
				bag.append(it)
	var top: float = 0.0
	for it: Dictionary in bag:
		top = maxf(top, float(it["id"]))
	var next: float = maxf(int_of(saved_next, 1.0, 1.0), 1.0 + top)
	var ids: Dictionary = {}
	for it: Dictionary in bag:
		var id: float = it["id"]
		if id == 0.0 or ids.has(id):
			it["id"] = next
			next += 1.0
		ids[float(it["id"])] = true
	return {"bag": bag, "next": next}


## metaDaily
static func daily_of(raw: Variant) -> Variant:
	var d: Dictionary = obj(raw)
	var day: Variant = d.get("day")
	var list_v: Variant = d.get("list")
	if not (day is String) or not (list_v is Array) or (list_v as Array).is_empty():
		return null
	var list: Array = []
	for b: Variant in list_v:
		list.append(obj(b))
	for b: Dictionary in list:
		var t: Variant = b.get("type")
		if not (t is String and BOUNTY_IDS.has(t)) or int_of(b.get("goal")) <= 0.0:
			return null
	var out_list: Array = []
	for b: Dictionary in list:
		out_list.append({"type": b["type"], "goal": b["goal"], "claimed": truthy(b.get("claimed"))})
	return {"day": day, "list": out_list, "stats": counts(d.get("stats")), "bonus": truthy(d.get("bonus"))}


## metaRankRefund
static func rank_refund(ranks: Variant) -> float:
	var jade: float = 0.0
	for i: int in OLD_RANKS.size():
		var row: Array = OLD_RANKS[i]
		var top: float = row[0]
		var n: float = int_of(get_i(ranks, i), 0.0, 0.0, top)
		for r: int in int(n):
			jade += float(row[1]) + float(r) * float(row[2])
	return jade


# ---------------------------------------------------------------- version
## metaVer: a whole number >= 0, anything else is 0
static func ver(o: Variant) -> float:
	var v: Variant = get_k(o, "v") if o is Dictionary else null
	if is_finite_num(v):
		var f: float = v
		if f == floorf(f) and f >= 0.0:
			return f
	return 0.0


## metaSteps[0]: 0 -> 1, saves from before wave 8 keep the 12 arts they already had.
static func step0(o: Dictionary) -> void:
	var ars: Variant = o.get("arsenal")
	if not (get_k(ars, "keep") is Array):
		var fr: Variant = get_k(ars, "fresh")
		o["arsenal"] = {"v": 1.0, "keep": KEEP.duplicate(), "fresh": fr if fr is Array else []}


## metaUp: a shallow copy with v the first key, every step from its version up to META_V applied; v never lowered.
static func up(old: Dictionary) -> Dictionary:
	var o: Dictionary = {"v": 0.0}
	for k: Variant in old.keys():
		o[k] = old[k]
	var n: float = ver(o)
	while n < float(META_V):
		if n == 0.0:
			step0(o)
		n += 1.0
	o["v"] = maxf(float(META_V), ver(old))
	return o


# ---------------------------------------------------------------- feature cleaners (metaExt), in page load order
const EXT_KEYS: Array[String] = ["arsenal", "renown", "vows", "ascent", "sav"]


static func ext_fresh(key: String) -> Variant:
	match key:
		"arsenal":
			return {"v": 1.0, "keep": null, "fresh": []}
		"renown":
			return {"paid": RANK_FIRST_PAID, "echo": 0.0}
		"vows":
			return {"on": {}, "best": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0], "seals": {}}
		"ascent":
			return asc_fresh()
		"sav":
			return {"id": "", "n": 0.0, "at": 0.0, "play": 0.0}
	return null


static func asc_fresh() -> Dictionary:
	var hero: Array = []
	for i: int in HERO_COUNT:
		hero.append(0.0)
	return {"best": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0], "hero": hero, "climbs": 0.0, "floors": 0.0}


## arts.js artArsIds: unique strings, at most 64; null when not an array
static func ars_ids(raw: Variant) -> Variant:
	if not (raw is Array):
		return null
	var out: Array = []
	for x: Variant in raw:
		if x is String and not out.has(x):
			out.append(x)
	return out.slice(0, 64)


static func ext_clean(key: String, raw: Variant) -> Variant:
	match key:
		"arsenal":
			var fr: Variant = ars_ids(get_k(raw, "fresh"))
			return {"v": 1.0, "keep": ars_ids(get_k(raw, "keep")), "fresh": fr if fr != null else []}
		"renown":
			return {"paid": int_of(get_k(raw, "paid"), RANK_FIRST_PAID, RANK_FIRST_PAID, float(REALM_COUNT - 1)),
				"echo": int_of(get_k(raw, "echo"), 0.0, 0.0)}
		"vows":
			var on: Dictionary = {}
			var seals: Dictionary = {}
			var src: Dictionary = obj(get_k(raw, "on"))
			var sl: Dictionary = obj(get_k(raw, "seals"))
			for id: String in VOW_PTS.keys():
				var mx: float = float((VOW_PTS[id] as Array).size())
				var d: float = int_of(src.get(id), 0.0, 0.0, mx)
				if d != 0.0:
					on[id] = d
				var s: float = int_of(sl.get(id), 0.0, 0.0, mx)
				if s != 0.0:
					seals[id] = s
			var b: Variant = get_k(raw, "best")
			var best: Array = []
			for i: int in 6:
				best.append(int_of(get_i(b, i) if b is Array else null, 0.0, 0.0, 60.0))
			vow_trim(on, 30.0)
			return {"on": on, "best": best, "seals": seals}
		"ascent":
			var o: Dictionary = obj(raw)
			return {"best": asc_list(o.get("best"), maxi(6, STAGE_COUNT)), "hero": asc_list(o.get("hero"), HERO_COUNT),
				"climbs": int_of(o.get("climbs"), 0.0), "floors": int_of(o.get("floors"), 0.0)}
		"sav":
			var id_v: Variant = get_k(raw, "id")
			return {"id": id_v if id_v is String and sav_id_ok(id_v) else "", "n": int_of(get_k(raw, "n")),
				"at": int_of(get_k(raw, "at")), "play": int_of(get_k(raw, "play"))}
	return null


static func asc_list(a: Variant, n: int) -> Array:
	var out: Array = []
	for i: int in n:
		out.append(int_of(get_i(a, i) if a is Array else 0.0, 0.0, 0.0, 9999.0))
	return out


## saves.js /^[a-z0-9]{1,24}$/ - checked by hand: Godot's RegEx (PCRE2) lets "$" match before a final "\n".
static func sav_id_ok(s: String) -> bool:
	if s.is_empty() or s.length() > 24:
		return false
	for c: String in s:
		if not ((c >= "a" and c <= "z") or (c >= "0" and c <= "9")):
			return false
	return true


static func vow_pts(id: String, d: float) -> float:
	if d == 0.0:
		return 0.0
	var pts: Array = VOW_PTS[id]
	return float(pts[int(d) - 1])


static func vow_trim(on: Dictionary, cap: float) -> void:
	while true:
		var sum: float = 0.0
		for id: String in on.keys():
			sum += vow_pts(id, on[id])
		if sum <= cap:
			return
		var worst: String = ""
		for id: String in on.keys():
			if worst == "" or vow_pts(id, on[id]) > vow_pts(worst, on[worst]):
				worst = id
		on.erase(worst)


## metaExtAll
static func ext_all(a: Dictionary) -> Dictionary:
	for key: String in EXT_KEYS:
		a[key] = ext_clean(key, a[key]) if a.has(key) else ext_fresh(key)
	return a


# ---------------------------------------------------------------- metaFresh / metaRestore
static func fresh() -> Dictionary:
	var heroes: Array = []
	for i: int in HERO_COUNT:
		heroes.append({"level": 1.0, "xp": 0.0, "stars": 1.0, "shards": 0.0, "recruited": false})
	var equip: Dictionary = {}
	for s: String in SLOT_IDS:
		equip[s] = 0.0
	var peril: Array = []
	for i: int in STAGE_COUNT:
		peril.append(0.0)
	return ext_all({"v": float(META_V), "jade": 0.0, "best": 0.0, "fame": 0.0, "wins": 0.0, "stones": 0.0,
		"heroes": heroes, "bag": [], "equip": equip, "pages": {}, "nextId": 1.0, "peril": peril, "daily": null,
		"totals": {"runs": 0.0, "kills": 0.0, "elites": 0.0, "items": 0.0, "bosses": 0.0}, "tree": [], "seen": {},
		"refund": 0.0, "arsenal": {"v": 1.0, "keep": [], "fresh": []}})


## metaRestore: any parsed save object -> a clean account of today's shape. Unknown fields pass through.
static func restore(old_in: Dictionary) -> Dictionary:
	var old: Dictionary = up(old_in)
	var fr: Dictionary = fresh()
	var a: Dictionary = old.duplicate()
	var bn: Dictionary = bag_of(old.get("bag"), old.get("nextId"))
	var bag: Array = bn["bag"]
	for k: String in ["jade", "best", "fame", "wins", "stones"]:
		a[k] = int_of(old.get(k))
	var old_heroes: Array = old.get("heroes") if old.get("heroes") is Array else []
	var heroes: Array = []
	var fresh_heroes: Array = fr["heroes"]
	for i: int in fresh_heroes.size():
		heroes.append(hero(old_heroes[i] if i < old_heroes.size() else null))
	for i: int in range(fresh_heroes.size(), old_heroes.size()):
		heroes.append(hero(old_heroes[i]))
	a["heroes"] = heroes
	a["bag"] = bag
	a["nextId"] = bn["next"]
	var equip: Dictionary = {}
	var old_equip: Variant = old.get("equip")
	for s: String in SLOT_IDS:
		var want: Variant = get_k(old_equip, s)
		var found: bool = false
		if is_num(want):
			for it: Dictionary in bag:
				if it["slot"] == s and float(it["id"]) == float(want):
					found = true
					break
		equip[s] = want if found else 0.0
	a["equip"] = equip
	a["pages"] = counts(old.get("pages"))
	var peril: Array = []
	for i: int in (fr["peril"] as Array).size():
		peril.append(int_of(get_i(old.get("peril"), i), 0.0, 0.0, 10.0))
	a["peril"] = peril
	a["daily"] = daily_of(old.get("daily"))
	var totals: Dictionary = fr["totals"]
	totals.merge(counts(old.get("totals")), true)
	a["totals"] = totals
	var tree: Array = []
	var old_tree: Variant = old.get("tree")
	if old_tree is Array:
		for id: Variant in old_tree:
			if id is String and not tree.has(id):
				tree.append(id)
	a["tree"] = tree
	var seen: Dictionary = {}
	var old_seen: Dictionary = obj(old.get("seen"))
	for k: Variant in old_seen.keys():
		if truthy(old_seen[k]):
			seen[k] = true
	a["seen"] = seen
	var refund: float = rank_refund(old.get("ranks")) if old.get("ranks") is Array else 0.0
	a.erase("ranks")
	a["jade"] = float(a["jade"]) + refund
	a["refund"] = int_of(old.get("refund")) + refund
	a["v"] = old["v"]
	return ext_all(a)
