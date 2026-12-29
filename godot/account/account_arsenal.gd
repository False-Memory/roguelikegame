class_name AccountArsenal
extends RefCounted
## What the account unlocks of each hero's arts (arts.js artArsKeep, artUnlocked, artArsenal, artUnlocksBetween,
## artArsFresh, artArsEnd, and hall.js hallHeroArts's clearing of the New marks). account.arsenal = {v, keep, fresh}:
## keep = arts unlocked for good (a save from before the unlock rules keeps the twelve it had), fresh = unlocks the
## player has not seen yet. The rows are data/account/account.json "arsenal", in artArsenal's order.


static func _c() -> AccountContent:
	return AccountContent.shared()


## arts.js artArsKeep: the arts kept unlocked for good. A save whose keep is not a list gets one here, written into
## the account: the twelve old arts when a save is stored on the device (stored), else none.
static func keep(acc: Dictionary, stored: bool) -> Array:
	if not (acc.get("arsenal", null) is Dictionary):
		acc["arsenal"] = {"v": 1.0, "keep": null, "fresh": []}
	var a: Dictionary = acc["arsenal"]
	if not (a.get("keep", null) is Array):
		a["keep"] = _c().keep_arts.duplicate() if stored else []
	var k: Array = a["keep"]
	return k


## arts.js artArsMet: a hero at {level, stars} meets an unlock rule (each missing part counts as 1).
static func met(u: Variant, level: float, stars: float) -> bool:
	var ud: Dictionary = AccountNum.meta_obj(u)
	var need_level: float = AccountNum.f(ud.get("level", null)) if AccountNum.truthy(ud.get("level", null)) else 1.0
	var need_stars: float = AccountNum.f(ud.get("stars", null)) if AccountNum.truthy(ud.get("stars", null)) else 1.0
	var lv: float = level if AccountNum.truthy(level) else 1.0
	var st: float = stars if AccountNum.truthy(stars) else 1.0
	return lv >= need_level and st >= need_stars


## arts.js artUnlocked for a row of the arsenal (or an awakener): open when it has no rule or no hero, when kept,
## or when its hero meets the rule (and, for a union, every awakener of its parts is open too).
static func unlocked(acc: Dictionary, row: Dictionary, stored: bool) -> bool:
	var u: Variant = row.get("unlock", null)
	if u == null or row.get("hero", null) == null:
		return true
	if keep(acc, stored).has(row["id"]):
		return true
	var hs: Array = acc.get("heroes", [])
	var h: Variant = AccountNum.item(hs, int(AccountNum.f(row["hero"])))
	if not (h is Dictionary):
		return false
	var hd: Dictionary = h
	if not met(u, AccountNum.f(hd.get("level", null)), AccountNum.f(hd.get("stars", null))):
		return false
	for pa: Variant in row.get("awakeners", []):
		if not unlocked(acc, pa as Dictionary, stored):
			return false
	return true


## Hero i's arsenal rows.
static func rows(i: int) -> Array:
	var all: Array = _c().arsenal
	return all[i] if i >= 0 and i < all.size() else []


## The ids of hero i's arts and unions the account has open (what the fight's armory may offer).
static func open_ids(acc: Dictionary, i: int, stored: bool) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for r: Dictionary in rows(i):
		if unlocked(acc, r, stored):
			out.append(str(r["id"]))
	return out


## arts.js artUnlocksBetween(i, before, after): ids of hero i's rows that the step from {level, stars} before to
## after unlocked (kept ones never count).
static func unlocks_between(acc: Dictionary, i: int, before: Dictionary, after: Dictionary, stored: bool) -> PackedStringArray:
	var k: Array = keep(acc, stored)
	var out: PackedStringArray = PackedStringArray()
	for r: Dictionary in rows(i):
		var u: Variant = r.get("unlock", null)
		if u == null or k.has(r["id"]):
			continue
		if not met(u, AccountNum.f(before.get("level", null)), AccountNum.f(before.get("stars", null))) \
				and met(u, AccountNum.f(after.get("level", null)), AccountNum.f(after.get("stars", null))):
			out.append(str(r["id"]))
	return out


## arts.js artArsFresh(ids): marks the ids New once (at most 64 kept, the oldest dropped first).
static func add_fresh(acc: Dictionary, ids: PackedStringArray) -> void:
	if not (acc.get("arsenal", null) is Dictionary):
		return
	var a: Dictionary = acc["arsenal"]
	if not (a.get("fresh", null) is Array):
		a["fresh"] = []
	var fresh: Array = a["fresh"]
	for id: String in ids:
		if not fresh.has(id):
			fresh.append(id)
	var cap: int = int(AccountContent.num(_c().actions, "fresh_cap"))
	if fresh.size() > cap:
		a["fresh"] = fresh.slice(fresh.size() - cap)


## hall.js hallHeroArts: the New marks of hero i's open arts are shown once and cleared. Returns the ids cleared.
static func seen(acc: Dictionary, i: int, stored: bool) -> PackedStringArray:
	var open: PackedStringArray = open_ids(acc, i, stored)
	var a: Variant = acc.get("arsenal", null)
	var fresh: Array = []
	if a is Dictionary and AccountNum.at(a, "fresh") is Array:
		fresh = AccountNum.at(a, "fresh")
	var mine: PackedStringArray = PackedStringArray()
	for v: Variant in fresh:
		if v is String and open.has(str(v)):
			mine.append(str(v))
	if not mine.is_empty():
		var rest: Array = []
		for v: Variant in fresh:
			if not (v is String and mine.has(str(v))):
				rest.append(v)
		var ad: Dictionary = a
		ad["fresh"] = rest
	return mine
