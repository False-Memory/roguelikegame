class_name Armory
extends RefCounted
## One hero's arsenal in one run: the weapons, passives and inscriptions held and their levels, the weapons awakened,
## the unions forged, and the card deal at a level-up. The rules are the JavaScript game's arts.js (artInit,
## artGrant, artForge, artCheckAwaken, artWeight, artChoices); the definitions are data/fight/arts.json.
## No nodes and no clock. Random numbers come from the fight's stream, passed in. What the fight has to act on
## (healing, loot, announcements) is left in `events` for Fight to take.

var data: FightData
var stats: StatSheet
var hero_index: int = 0
var stars: int = 1
## id -> level, in the order gained (the order weapons fire in, and the order awakenings are checked in).
var weapons: Dictionary = {}
var passives: Dictionary = {}
var inscriptions: Dictionary = {}
## id -> true
var awake: Dictionary = {}
var fused: Dictionary = {}
var banned: Dictionary = {}
## weapons a union took
var consumed: Dictionary = {}
## unions already announced as ready
var told: Dictionary = {}
## What the account allows (artUnlocked, artOfferable): this hero's level and stars, the arts kept unlocked for good,
## the manuals learned, and whether a vow bars the ward arts. all_unlocked stands in until the account is ported.
var all_unlocked: bool = true
var hero_level: int = 1
var keep: PackedStringArray = PackedStringArray()
var learned: PackedStringArray = PackedStringArray()
var no_wards: bool = false
## The wider arsenal (rules.json wide_arsenal; FightData.wide_order, wide_unions): when on, the cards also deal its
## arts and unions, and the hero-only weapons not held and the eighteen first unions' hero ones are no longer dealt
## (the owner, 22 December 2026). Off (the default and every JavaScript comparison): exactly as before.
var wide: bool = false
var _wide_list: Array[Dictionary] = []
## The tutorial's run: a hand that holds no art the plan wants has its last card changed for one (TutorialPlan.seat).
## Off everywhere else; it draws nothing from the fight's stream.
var guided: bool = false
## {type, id, ...}: seen, awaken, union, union_ready, heal (amount), ward_clamp, boon (id)
var events: Array[Dictionary] = []


## The weapon the run started with (start): the one Signature Drills (start_dmg, start_haste) make stronger.
var start_id: String = ""


func _init(fight_data: FightData, hero_stats: StatSheet, hero_i: int, hero_stars: int) -> void:
	data = fight_data
	stats = hero_stats
	hero_index = hero_i
	stars = hero_stars
	var w: float = fight_data.rules.get("wide_arsenal", 0.0)
	wide = w != 0.0


## The run's start: the starting weapon at sig_start, then the arts the account starts with. pick is the weapon the
## player chose before the stage (one of this hero's own weapons; the account checks the stars it needs); empty,
## unknown or another hero's: the signature weapon.
func start(start_with: PackedStringArray = PackedStringArray(), pick: String = "") -> void:
	var chosen: String = ""
	var p: Dictionary = data.arts.get(pick, {})
	if not p.is_empty() and str(p.get("kind", "")) == "weapon" and _hero_of(p) == hero_index:
		chosen = pick
	else:
		for id: String in data.art_order:
			var a: Dictionary = data.arts[id]
			if a.get("signature", false) == true and _hero_of(a) == hero_index:
				chosen = id
				break
	if chosen != "":
		var ca: Dictionary = data.arts[chosen]
		var top: int = _int(ca, "max")
		weapons[chosen] = mini(top, maxi(1, int(stats.get_stat("sig_start"))))
		events.append({"type": "seen", "id": chosen})
		start_id = chosen
	for id: String in start_with:
		grant(id)
	check_awaken()


func level(id: String) -> int:
	var a: Dictionary = data.arts.get(id, {})
	if a.is_empty():
		return 0
	var lv: int = _bag(str(a["kind"])).get(id, 0)
	return lv


## One more level of an art, or the union of that id. False when it cannot be gained (no manual, banish or unlock
## check here, as in artGrant).
func grant(id: String) -> bool:
	var u: Dictionary = union_def(id)
	if not u.is_empty():
		return forge(u)
	if not can_gain(id):
		return false
	var a: Dictionary = data.arts[id]
	var kind: String = a["kind"]
	var bag: Dictionary = _bag(kind)
	var lv: int = bag.get(id, 0)
	lv += 1
	bag[id] = lv
	if kind == "passive":
		_passive_gain(id, lv)
	events.append({"type": "seen", "id": id})
	check_awaken()
	return true


func forge(u: Dictionary) -> bool:
	if u.is_empty() or not forgeable(u):
		return false
	var needs: Array = u["needs"]
	for v: Variant in needs:
		var w: String = v
		weapons.erase(w)
		consumed[w] = true
	var id: String = u["id"]
	fused[id] = true
	events.append({"type": "seen", "id": "fus:" + id})
	events.append({"type": "union", "id": id})
	return true


## Awakens every weapon that has reached its level and holds its passive, in the order gained; then announces each
## union that has become ready, once a run.
func check_awaken() -> void:
	for id: String in weapons.keys():
		var a: Dictionary = data.arts[id]
		if awake.has(id) or not a.has("awaken"):
			continue
		var aw: Dictionary = a["awaken"]
		var lv: int = weapons[id]
		if lv < awaken_at(id) or not passives.has(str(aw["needs"])):
			continue
		awake[id] = true
		events.append({"type": "seen", "id": "awk:" + id})
		events.append({"type": "awaken", "id": id})
	for u: Dictionary in union_list():
		var id: String = u["id"]
		if not told.has(id) and forgeable(u) and unlocked(u):
			told[id] = true
			events.append({"type": "union_ready", "id": id})


func banish(id: String) -> void:
	banned[id] = true


## How many upgrades this hero can still take (Loot.goal_for, the endless modes' last upgrades): the levels the arts
## held and still offerable (not banished, not locked) are short of their last, plus picks[kind] for every open slot of
## a kind that still has a new art to offer (data/fight/loot.json level_curve left_picks), plus 1 when a union can be
## forged; 0 when no card but a boon can be dealt any more.
func upgrades_left(picks: Dictionary) -> int:
	var n: int = 0
	var fresh: Dictionary = {}
	for id: String in (data.art_order + data.wide_order if wide else data.art_order):
		if not offerable(id):
			continue
		var def: Dictionary = data.arts[id]
		var lv: int = level(id)
		if lv > 0:
			n += maxi(0, _int(def, "max") - lv)
		else:
			fresh[str(def["kind"])] = true
	for kind: String in ["weapon", "passive", "inscription"]:
		if fresh.has(kind):
			n += maxi(0, slot_cap(kind) - slots_used(kind)) * int(FightData.num(picks, kind))
	for u: Dictionary in union_list():
		if forgeable(u) and unlocked(u) and not banned.has(str(u["id"])) and not _ward_barred(str(u["id"])):
			n += 1
			break
	return n


## A hand of boons only (the endless modes' chests once few upgrades are left): the first n boons.
func boon_hand(n: int = 3) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for b: int in mini(maxi(1, n), data.boons.size()):
		out.append({"id": str(data.boons[b]["id"]), "kind": "boon", "level": 0})
	return out


## A hand of n cards (artChoices): the unions ready first, then arts drawn by weight without repeats, then boons.
## A card is {id, kind, level}; kind is weapon, passive, inscription, union or boon.
func choices(rng: RngStream, n: int = 3) -> Array[Dictionary]:
	n = maxi(1, n)
	var out: Array[Dictionary] = []
	for u: Dictionary in union_list():
		if out.size() >= n:
			break
		var id: String = u["id"]
		if forgeable(u) and unlocked(u) and not banned.has(id) and not _ward_barred(id):
			out.append({"id": id, "kind": "union", "level": 1})
	var ids: Array[String] = []
	var ws: Array[float] = []
	for id: String in (data.art_order + data.wide_order if wide else data.art_order):
		if offerable(id):
			ids.append(id)
			ws.append(weight(id))
	while out.size() < n and not ids.is_empty():
		var total: float = 0.0
		for w: float in ws:
			total += w
		var r: float = rng.next() * total
		var i: int = 0
		while i < ids.size() - 1:
			r -= ws[i]
			if r < 0.0:
				break
			i += 1
		var id: String = ids[i]
		ids.remove_at(i)
		ws.remove_at(i)
		var a: Dictionary = data.arts[id]
		out.append({"id": id, "kind": str(a["kind"]), "level": level(id) + 1})
	var b: int = 0
	while out.size() < n and b < data.boons.size():
		out.append({"id": str(data.boons[b]["id"]), "kind": "boon", "level": 0})
		b += 1
	if guided:
		TutorialPlan.seat(self, out)
	return out


## Takes a card: an art gains a level, a union is forged, a boon is left in events for the fight to pay out.
func take(card: Dictionary) -> bool:
	var kind: String = card["kind"]
	var id: String = card["id"]
	if kind == "boon":
		events.append({"type": "boon", "id": id})
		return true
	if kind == "union":
		return forge(union_def(id))
	return grant(id)


func can_gain(id: String) -> bool:
	var a: Dictionary = data.arts.get(id, {})
	if a.is_empty() or not for_hero(a) or consumed.has(id):
		return false
	if not wide and a.get("wide", false) == true:
		return false
	if wide and a.has("hero") and str(a["kind"]) == "weapon" and level(id) == 0:
		return false
	var lv: int = level(id)
	var kind: String = a["kind"]
	return lv < _int(a, "max") and (lv > 0 or slots_used(kind) < slot_cap(kind))


func offerable(id: String) -> bool:
	if not can_gain(id) or banned.has(id):
		return false
	var a: Dictionary = data.arts[id]
	if a.get("manual", false) == true and not learned.has(id):
		return false
	return unlocked(a) and not _ward_barred(id)


## artUnlocked: an art for this hero with an unlock rule needs the hero's level and stars (or to be kept unlocked);
## a union also needs the passives that awaken its parts unlocked. The starting weapon the player chose is open
## whatever its old rule says (the account checked the stars it needs), so it can still level up and awaken.
func unlocked(def: Dictionary) -> bool:
	if not def.has("unlock") or all_unlocked or not def.has("hero"):
		return true
	var id: String = def["id"]
	if keep.has(id) or (id != "" and id == start_id):
		return true
	var u: Dictionary = def["unlock"]
	var need_level: float = u.get("level", 1.0)
	var need_stars: float = u.get("stars", 1.0)
	if hero_level < need_level or stars < need_stars:
		return false
	if def.has("needs"):
		var needs: Array = def["needs"]
		for v: Variant in needs:
			var pa: Dictionary = _awakener(str(v))
			if not pa.is_empty() and not unlocked(pa):
				return false
	return true


func forgeable(u: Dictionary) -> bool:
	if not for_hero(u) or fused.has(str(u["id"])):
		return false
	var needs: Array = u["needs"]
	for v: Variant in needs:
		var w: String = v
		if not weapons.has(w) or not awake.has(w):
			return false
	return true


## The level a weapon awakens at: its last, or one before for the hero's own signature at five stars.
func awaken_at(id: String) -> int:
	var a: Dictionary = data.arts[id]
	var early: bool = a.get("signature", false) == true and _hero_of(a) == hero_index and stars >= 5
	return _int(a, "max") - (1 if early else 0)


## A card's weight in the draw (artWeight).
func weight(id: String) -> float:
	var a: Dictionary = data.arts[id]
	var d: Dictionary = data.deal
	var kind: String = a["kind"]
	var lv: int = level(id)
	var w: float
	if lv > 0:
		w = FightData.num(d, "owned")
	elif kind == "inscription":
		w = FightData.num(d, "new_inscription")
	elif a.has("hero"):
		w = FightData.num(d, "new_hero_only")
	else:
		w = FightData.num(d, "new")
	if kind == "passive" and not waiting_on(id).is_empty():
		w += FightData.num(d, "awaits")
	if kind == "weapon" and a.has("awaken"):
		var aw: Dictionary = a["awaken"]
		if passives.has(str(aw["needs"])):
			w += FightData.num(d, "awakener_owned") if lv > 0 else FightData.num(d, "awakener_new")
	if kind == "weapon" and lv > 0 and _union_partner_held(id):
		w += FightData.num(d, "union_part")
	return w


## The weapons held and not yet awake that this passive awakens.
func waiting_on(passive_id: String) -> Array[String]:
	var out: Array[String] = []
	for w: String in weapons.keys():
		var a: Dictionary = data.arts[w]
		if awake.has(w) or not a.has("awaken"):
			continue
		var aw: Dictionary = a["awaken"]
		if aw["needs"] == passive_id:
			out.append(w)
	return out


func union_def(id: String) -> Dictionary:
	for u: Dictionary in union_list():
		if u["id"] == id:
			return u
	return {}


## The unions this armory may forge: the eighteen first; with wide on, the four any hero may forge and the wider
## arsenal's instead of the hero ones.
func union_list() -> Array[Dictionary]:
	if not wide:
		return data.unions
	if _wide_list.is_empty():
		for u: Dictionary in data.unions:
			if not u.has("hero"):
				_wide_list.append(u)
		_wide_list.append_array(data.wide_unions)
	return _wide_list


func for_hero(def: Dictionary) -> bool:
	return not def.has("hero") or _hero_of(def) == hero_index


func slots_used(kind: String) -> int:
	if kind == "weapon":
		return weapons.size() + fused.size()
	return _bag(kind).size()


func slot_cap(kind: String) -> int:
	var key: String = "weapon_slots" if kind == "weapon" else "passive_slots" if kind == "passive" else "inscription_slots"
	return int(stats.get_stat(key))


# A passive's change to the hero (artPassiveGain): a list at every level, one list per level, or the ward rule; then
# what it does besides (healing).
func _passive_gain(id: String, lv: int) -> void:
	var fx: Dictionary = data.passive_fx.get(id, {})
	if fx.is_empty():
		push_error("Armory: passive " + id + " has no entry in arts.json")
		return
	var source: String = "passive:" + id + " " + str(lv)
	if fx.has("each"):
		var each: Array = fx["each"]
		stats.apply(each, source)
	elif fx.has("levels"):
		var levels: Array = fx["levels"]
		var one: Array = levels[lv - 1]
		stats.apply(one, source)
	elif fx.has("ward"):
		var wr: Dictionary = fx["ward"]
		var had: float = stats.get_stat("ward_cd")
		if had == 0.0:
			had = FightData.num(wr, "none")
		var cd: float = minf(FightData.num(wr, "start") + FightData.num(wr, "per_level") * lv, had * FightData.num(wr, "keep"))
		stats.apply([["ward_cd", "=", JsNum.math_round(cd * 10.0) / 10.0]], source)
		events.append({"type": "ward_clamp", "id": id})
	if fx.has("heal"):
		events.append({"type": "heal", "id": id, "amount": FightData.num(fx, "heal")})


func _union_partner_held(id: String) -> bool:
	for u: Dictionary in union_list():
		if not for_hero(u) or not unlocked(u):
			continue
		var needs: Array = u["needs"]
		if not needs.has(id):
			continue
		for v: Variant in needs:
			var o: String = v
			if o != id and weapons.has(o):
				return true
	return false


func _awakener(w: String) -> Dictionary:
	var a: Dictionary = data.arts.get(w, {})
	if a.is_empty() or not a.has("awaken"):
		return {}
	var aw: Dictionary = a["awaken"]
	var pa: Dictionary = data.arts.get(str(aw["needs"]), {})
	return pa


func _ward_barred(id: String) -> bool:
	return no_wards and data.ward_arts.has(id)


func _bag(kind: String) -> Dictionary:
	if kind == "weapon":
		return weapons
	if kind == "passive":
		return passives
	return inscriptions


static func _hero_of(def: Dictionary) -> int:
	var h: float = def.get("hero", -1.0)
	return int(h)


static func _int(def: Dictionary, key: String) -> int:
	var v: float = def.get(key, 0.0)
	return int(v)
