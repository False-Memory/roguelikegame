class_name TutorialPlan
extends RefCounted
## What the tutorial tells a new player to take at a level-up: the arts that lead to the first awakening, then to a
## union. Worked out afresh from the arsenal each time, so it follows whatever the player really took or banished.
## Rules only: it reads an Armory and names arts; it draws no random numbers.

## Why an art is wanted (the words are data/view/tutorial.json "why").
const UNION: String = "union"
const AWAKEN_LEVEL: String = "awaken_level"
const AWAKEN_PASSIVE: String = "awaken_passive"
const UNION_PART: String = "union_part"
const UNION_LEVEL: String = "union_level"
const UNION_PASSIVE: String = "union_passive"
const STRONGER: String = "stronger"
## Hands of these kinds are never the plan's business (a shrine's blessing, the Ascent's choices).
const ARTS: Array[String] = ["weapon", "passive", "inscription", "union"]


## The arts wanted now, the most wanted first: {id, why, for}; for is the weapon or union it leads to.
static func wants(a: Armory) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for u: Dictionary in a.union_list():
		if a.forgeable(u) and a.unlocked(u) and not a.banned.has(str(u["id"])):
			_add(out, str(u["id"]), UNION, str(u["id"]))
	if a.awake.is_empty() and a.fused.is_empty():
		var first: String = _first_weapon(a)
		if first != "":
			_toward(a, out, first, first, false)
			return out
	var goal: Dictionary = union_goal(a)
	if not goal.is_empty():
		for v: Variant in _parts(a, goal):
			_toward(a, out, str(v), str(goal["id"]), true)
	for w: String in _by_level(a):
		_toward(a, out, w, w, false)
	return out


## The card of the hand the tutorial points at: {i, id, why, for}; {} when the hand holds nothing to advise on.
static func advise(a: Armory, hand: Array[Dictionary]) -> Dictionary:
	for want: Dictionary in wants(a):
		var i: int = _find(hand, str(want["id"]))
		if i >= 0:
			var got: Dictionary = want.duplicate()
			got["i"] = i
			return got
	# None of them came: a level for something already held, before anything that takes a new slot.
	for i: int in hand.size():
		var id: String = str(hand[i]["id"])
		if ARTS.has(str(hand[i]["kind"])) and a.level(id) > 0:
			return {"i": i, "id": id, "why": STRONGER, "for": id}
	return {}


## Puts the most wanted art in the last place of a hand that holds none of the wanted ones (Armory.guided).
static func seat(a: Armory, hand: Array[Dictionary]) -> void:
	if hand.is_empty():
		return
	var list: Array[Dictionary] = wants(a)
	for want: Dictionary in list:
		if _find(hand, str(want["id"])) >= 0:
			return
	for want: Dictionary in list:
		var id: String = str(want["id"])
		if a.data.arts.has(id) and a.offerable(id):
			var def: Dictionary = a.data.arts[id]
			hand[hand.size() - 1] = {"id": id, "kind": str(def["kind"]), "level": a.level(id) + 1}
			return


## The union nearest to being forged that this hero can still reach; {} when there is none.
static func union_goal(a: Armory) -> Dictionary:
	var best: Dictionary = {}
	var least: int = 0
	for u: Dictionary in a.union_list():
		if a.fused.has(str(u["id"])) or a.banned.has(str(u["id"])) or not a.for_hero(u) or not a.unlocked(u):
			continue
		var n: int = _picks_to(a, u)
		if n > 0 and (best.is_empty() or n < least):
			best = u
			least = n
	return best


## How many cards the union still takes, or -1 when a part or its passive can no longer be had or has no slot.
static func _picks_to(a: Armory, u: Dictionary) -> int:
	var n: int = 0
	var new_weapons: int = 0
	var new_passives: Dictionary = {}
	for v: Variant in _needs(u):
		var w: String = str(v)
		if a.awake.has(w):
			continue
		if not a.data.arts.has(w):
			return -1
		var lv: int = a.level(w)
		if lv < a.awaken_at(w) and not a.offerable(w):
			return -1
		n += maxi(0, a.awaken_at(w) - lv)
		if lv == 0:
			new_weapons += 1
		var p: String = passive_of(a, w)
		if p == "":
			return -1
		if a.level(p) == 0:
			if not a.offerable(p):
				return -1
			new_passives[p] = true
	if a.slots_used("weapon") + new_weapons > a.slot_cap("weapon"):
		return -1
	if a.slots_used("passive") + new_passives.size() > a.slot_cap("passive"):
		return -1
	return n + new_passives.size()


## The passive that awakens weapon w ("" when it has no awakening).
static func passive_of(a: Armory, w: String) -> String:
	var def: Dictionary = a.data.arts.get(w, {})
	if not def.has("awaken"):
		return ""
	var aw: Dictionary = def["awaken"]
	return str(aw["needs"])


# What weapon w still needs to awaken: its passive, and its levels (or itself, when it is not held yet).
static func _toward(a: Armory, out: Array[Dictionary], w: String, goal: String, union: bool) -> void:
	if a.awake.has(w):
		return
	var p: String = passive_of(a, w)
	if p == "":
		return
	var lv: int = a.level(w)
	if lv == 0:
		if a.offerable(w):
			_add(out, w, UNION_PART, goal)
	if a.level(p) == 0 and a.offerable(p):
		_add(out, p, UNION_PASSIVE if union else AWAKEN_PASSIVE, goal if union else w)
	if lv > 0 and lv < a.awaken_at(w) and a.offerable(w):
		_add(out, w, UNION_LEVEL if union else AWAKEN_LEVEL, goal)


# The weapon for the first awakening: the one the run began with, or, when its awakening is out of reach, the
# highest held whose passive is to be had.
static func _first_weapon(a: Armory) -> String:
	var list: Array[String] = _by_level(a)
	if a.start_id != "" and list.has(a.start_id):
		list.erase(a.start_id)
		list.push_front(a.start_id)
	for w: String in list:
		var p: String = passive_of(a, w)
		if p != "" and (a.level(p) > 0 or a.offerable(p)) and (a.level(w) >= a.awaken_at(w) or a.offerable(w)):
			return w
	return ""


# The weapons held and not awake, the highest first (ties in the order gained).
static func _by_level(a: Armory) -> Array[String]:
	var out: Array[String] = []
	for w: String in a.weapons.keys():
		if a.awake.has(w):
			continue
		var at: int = out.size()
		while at > 0 and a.level(out[at - 1]) < a.level(w):
			at -= 1
		out.insert(at, w)
	return out


# A union's parts, those held first (the highest first): one is finished before the next is begun.
static func _parts(a: Armory, u: Dictionary) -> Array[String]:
	var out: Array[String] = []
	for v: Variant in _needs(u):
		var w: String = str(v)
		var at: int = out.size()
		while at > 0 and a.level(out[at - 1]) < a.level(w):
			at -= 1
		out.insert(at, w)
	return out


static func _needs(u: Dictionary) -> Array:
	return u["needs"]


static func _add(out: Array[Dictionary], id: String, why: String, goal: String) -> void:
	for o: Dictionary in out:
		if str(o["id"]) == id:
			return
	out.append({"id": id, "why": why, "for": goal})


static func _find(hand: Array[Dictionary], id: String) -> int:
	for i: int in hand.size():
		if str(hand[i]["id"]) == id and ARTS.has(str(hand[i]["kind"])):
			return i
	return -1
