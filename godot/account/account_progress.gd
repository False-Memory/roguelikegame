class_name AccountProgress
extends RefCounted
## Hero levels and stars, ranks and what they open (meta.js xpNeed, levelCap, starCost, rankIndex, stageUnlocked,
## isUnlocked, learned). Reads a clean account (SaveClean) and changes nothing.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _p(key: String) -> float:
	return AccountContent.num(_c().progress, key)


## XP a hero needs to go from this level to the next.
static func xp_need(level: float) -> float:
	return _p("xp_base") + level * _p("xp_per_level")


## The highest level a hero record can reach with its stars.
static func level_cap(h: Dictionary) -> float:
	return AccountNum.f(h.get("stars", null)) * _p("level_per_star")


## The cost of the next star from `stars`: {shards, jade}; empty past the last star (the JavaScript game gives
## {shards: undefined, jade: undefined} there).
static func star_cost(stars: float) -> Dictionary:
	var sh: Array = _c().progress["star_shards"]
	var jd: Array = _c().progress["star_jade"]
	var i: int = int(stars) - 1
	if float(i) + 1.0 != stars or i < 0 or i >= sh.size():
		return {}
	return {"shards": sh[i], "jade": jd[i]}


## realms.findLastIndex(r => fame >= r.need): -1 below the first.
static func rank_index(acc: Dictionary) -> int:
	var fame: float = AccountNum.f(acc.get("fame", null))
	var realms: Array = _c().realms
	for i: int in range(realms.size() - 1, -1, -1):
		var r: Dictionary = realms[i]
		if fame >= AccountContent.num(r, "need"):
			return i
	return -1


## Stage i is open (0, 1, 2, ... without end; the owner, 21 December 2026: "players must clear the previous stage
## before continuing on"): the first always; every other needs the stage before it cleared (its master beaten once,
## peril[i - 1] >= 1), and the first ranked stages a rank above i as well, as before. A stage whose own master has
## fallen stays open (a save from before this rule keeps every stage it has cleared).
static func stage_unlocked(acc: Dictionary, i: int) -> bool:
	if i == 0:
		return true
	if i < 0 or float(i) >= AccountContent.num(_c().clean, "stage_max"):
		return false
	if float(i) < _p("ranked") and not (rank_index(acc) > i):
		return false
	var peril: Array = acc.get("peril", [])
	return AccountNum.or0(AccountNum.item(peril, i - 1)) >= 1.0 or AccountNum.or0(AccountNum.item(peril, i)) >= 1.0


## How many stages the account can name: the six, or one past the last stage with a Tribulation saved (the next to
## open), up to clean.stage_max.
static func stage_count(acc: Dictionary) -> int:
	var peril: Array = acc.get("peril", [])
	return mini(maxi(_c().stages.size(), peril.size() + 1), int(AccountContent.num(_c().clean, "stage_max")))


## The highest open stage.
static func top_stage(acc: Dictionary) -> int:
	var top: int = 0
	for i: int in stage_count(acc):
		if stage_unlocked(acc, i):
			top = i
	return top


## Hero i can be played: the first two always, Shen Wu (2) from the second rank, the others once recruited.
static func is_unlocked(acc: Dictionary, i: int) -> bool:
	if float(i) < _p("free_heroes"):
		return true
	if float(i) == _p("rank_hero"):
		return float(rank_index(acc)) >= _p("rank_hero_at")
	var hs: Array = acc.get("heroes", [])
	return AccountNum.truthy(AccountNum.at(AccountNum.item(hs, i), "recruited"))


## Whether manual id is learned (enough pages found).
static func learned(acc: Dictionary, id: String) -> bool:
	var pages: Dictionary = AccountNum.meta_obj(acc.get("pages", null))
	return AccountNum.f(pages.get(id, null)) >= _c().pages_per_manual
