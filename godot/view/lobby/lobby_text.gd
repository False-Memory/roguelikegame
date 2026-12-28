class_name LobbyText
extends RefCounted
## The hall's words and numbers as the player reads them (hall.js hallHeroAction, hallLevel, hallStageLock,
## hallTrial's line, meta.js fmtStat, data.js bountyTypes' texts and starPerks). Reads the account and the content,
## changes nothing. Display only: numbers are shown with Godot's own formatting (the save never sees them).

## data.js starPerks for ★2, ★4 and ★5 (★3 is the hero's own signature technique), without what the stars do for the
## starting weapon: the hero page adds that from account.json rules.start (its ranks and the weapons each star opens).
const STAR_PERKS: Dictionary = {
	2: ["Battle-tested", ""],
	4: ["Second Wind", "Revive once per run with 50% health"],
	5: ["Awakened", "The signature weapon awakens one level early · its awakened form deals 25% more damage"],
}

## data.js bountyTypes' texts (%s is the goal; seconds are shown in minutes).
const BOUNTY_TEXT: Dictionary = {
	"kills": "Defeat %s enemies", "elites": "Defeat %s elite foes", "seconds": "Survive %s minutes in total",
	"wins": "Defeat the master of any trial", "items": "Find %s pieces of equipment",
	"level": "Reach level %s in a single run", "forge": "Enhance equipment %s times",
	"events": "Face %s events during your runs", "awakens": "Awaken %s weapons", "unions": "Forge a union weapon",
}


static func _c() -> AccountContent:
	return AccountContent.shared()


## A whole number with commas (saves.js savNum); other numbers as they are.
static func num(x: float) -> String:
	if is_nan(x) or is_inf(x):
		return "0"
	if x != floorf(x):
		return String.num(x, 2)
	var s: String = str(int(absf(x)))
	var out: String = ""
	while s.length() > 3:
		out = "," + s.substr(s.length() - 3) + out
		s = s.substr(0, s.length() - 3)
	return ("-" if x < 0.0 else "") + s + out


static func stars(n: int, of: int = 5) -> String:
	return "★".repeat(clampi(n, 0, of)) + "☆".repeat(maxi(0, of - n))


## m:ss
static func clock(t: float) -> String:
	var s: int = int(maxf(0.0, t))
	@warning_ignore("integer_division")
	var m: int = s / 60
	return "%d:%02d" % [m, s % 60]


static func realm_name(k: int) -> String:
	var r: Array = _c().realms
	return str((r[clampi(k, 0, r.size() - 1)] as Dictionary)["name"]) if not r.is_empty() else ""


static func _hero_rec(acc: Dictionary, i: int) -> Dictionary:
	var h: Variant = AccountNum.item(acc.get("heroes", []) as Array, i)
	return h as Dictionary if h is Dictionary else {}


## hall.js hallHeroAction: what hero i's main button does next. {kind: locked|recruit|max|ascend, ready, label, note}.
static func hero_action(acc: Dictionary, i: int) -> Dictionary:
	var h: Dictionary = _hero_rec(acc, i)
	var name: String = TestAccount.hero_name(i)
	var shards: float = AccountNum.f(h.get("shards", 0.0))
	if not AccountProgress.is_unlocked(acc, i):
		if float(i) == AccountContent.num(_c().progress, "rank_hero"):
			var r1: Dictionary = _c().realms[1]
			return {"kind": "locked", "ready": false, "label": "Reach %s rank · %s Renown" % [str(r1["name"]),
					num(AccountContent.num(r1, "need"))], "note": "Earn Renown by defeating foes."}
		return {"kind": "recruit", "ready": AccountActions.can_recruit(acc, i), "label": "Recruit " + name,
			"note": "%s / %s shards · shards come from runs, bounties and rank gifts" % [num(shards), num(_c().recruit_cost)]}
	var st: float = AccountNum.f(h.get("stars", 1.0))
	if st >= AccountNum.f(_c().clean.get("stars_max", 5.0)):
		return {"kind": "max", "ready": false, "label": "★★★★★ Fully ascended",
			"note": "Shards for this hero become %s Bone-Tempering Pills each" % num(AccountContent.num(_c().levels, "max_star_pills"))}
	var cost: Dictionary = AccountProgress.star_cost(st)
	return {"kind": "ascend", "ready": AccountActions.can_ascend(acc, i), "cost": cost,
		"label": "Ascend to " + "★".repeat(int(st) + 1),
		"note": "%s / %s shards · ◆ %s" % [num(shards), num(AccountNum.f(cost.get("shards", 0.0))), num(AccountNum.f(cost.get("jade", 0.0)))]}


## hall.js hallLevel: {text, xp, frac}.
static func level(acc: Dictionary, i: int) -> Dictionary:
	var h: Dictionary = _hero_rec(acc, i)
	var lv: float = AccountNum.f(h.get("level", 1.0))
	var cap: float = AccountProgress.level_cap(h)
	var capped: bool = lv >= cap
	# Levels are bought with Jade and Bone-Tempering Pills (AccountActions.level_cost); "xp" is the next one's price.
	var cost: Dictionary = AccountActions.level_cost(lv)
	return {"text": "Level %s / %s" % [num(lv), num(cap)], "frac": lv / cap if cap > 0.0 else 1.0,
		"xp": "Level cap reached · ascend to raise it" if capped else "Next level ◆ %s · %s pills" % [num(AccountNum.f(cost["jade"])),
			num(AccountNum.f(cost["pills"]))]}


## The Courtyard's card of the chosen hero.
static func hero_card(acc: Dictionary, i: int) -> String:
	var h: Dictionary = TestAccount.hero(i)
	var out: String = "%s  ·  %s\n%s" % [str(h.get("name", "")), str(h.get("weapon", "")), str(h.get("trait", ""))]
	if acc.is_empty():
		return out
	var rec: Dictionary = _hero_rec(acc, i)
	var lv: Dictionary = level(acc, i)
	out += "\n%s   %s   %s" % [stars(int(AccountNum.f(rec.get("stars", 1.0)))), str(lv["text"]), str(lv["xp"])]
	out += "   ·   Power %s" % num(HeroBuild.power(HeroBuild.build(acc, i)))
	if not AccountProgress.is_unlocked(acc, i):
		out += "   ·   Locked"
	return out


static func master_name(i: int) -> String:
	var ms: Array[Dictionary] = FightData.shared().masters
	return str(ms[i].get("name", "the previous master")) if i >= 0 and i < ms.size() else "the previous master"


## hall.js hallStageLock(i): why stage i is shut, short (the card) or full (the tooltip and records). "" when open.
## The endless stages (AccountProgress.stage_unlocked): every stage needs the one before it cleared, the first six a
## rank above them as well.
static func stage_lock(acc: Dictionary, i: int, full: bool) -> String:
	if AccountProgress.stage_unlocked(acc, i):
		return ""
	var rank: bool = float(i) >= AccountContent.num(_c().progress, "ranked") or AccountProgress.rank_index(acc) > i
	var perils: Array = acc.get("peril", [])
	var beat: bool = not (AccountNum.or0(AccountNum.item(perils, i - 1)) >= 1.0)
	var realms: Array = _c().realms
	var reach: String = "Reach " + (str((realms[i + 1] as Dictionary)["name"]) if i + 1 < realms.size() else "a higher rank")
	var who: String = master_name(FightData.shared().look_of(i - 1))
	var foe: String = "%s in %s" % [who, TestAccount.stage_name(i - 1)]
	if not full:
		var words: PackedStringArray = who.split(" ")
		return "Defeat " + " ".join(words.slice(maxi(0, words.size() - 2))) if rank else reach
	return "Defeat " + foe if rank else (reach + " and defeat " + foe if beat else reach)


## The trial card's second line (hall.js hallTrial; the lock is the card's glyph, Lobby.stage_look).
static func stage_line(acc: Dictionary, i: int) -> String:
	if not AccountProgress.stage_unlocked(acc, i):
		return stage_lock(acc, i, false)
	var best: float = AccountNum.or0(AccountNum.item(acc.get("peril", []) as Array, i))
	return "Tribulation %s open" % num(best) if best > 0.0 else "Master undefeated"


## The Tribulation line under the trials (game.js runPerilHp 1.4^n and runPerilDmg 1.22^n, shown rounded),
## with what the level adds to the run's merit and the stage's gear tier.
static func peril_line(acc: Dictionary, stage: int, peril: int) -> String:
	var info: String = TestAccount.stage_info(stage)
	var tier: int = int(AccountGear.stage_tier(float(stage + 1)))
	if peril > 0:
		var hp: float = 1.0
		var dmg: float = 1.0
		for k: int in peril:
			hp *= 1.4
			dmg *= 1.22
		return "Tribulation %d · %s\nFoes ×%s health, ×%s damage · +%d%% merit · gear tier %d" % [peril, info, String.num(hp, 1), String.num(dmg, 2),
				roundi((RunBank.merit_factor(float(peril), 0.0) - 1.0) * 100.0), tier]
	var top: float = 10.0 if acc.is_empty() else AccountNum.or0(AccountNum.item(acc.get("peril", []) as Array, stage))
	if top > 0.0:
		return "No tribulation · %s\nGear tier %d" % [info, tier]
	return "No tribulation · %s\nDefeat this trial's master to unlock tribulations" % info


## The Tribulation selector's title: "No tribulation", "Tribulation 3", or "Tribulation 4 · LOCKED".
static func peril_title(peril: int, open: bool) -> String:
	var t: String = "Tribulation %d" % peril if peril > 0 else "No tribulation"
	return t if open else t + " · LOCKED"


## What opens Tribulation peril on a stage whose highest open one is top (game.js: a win on the stage at its highest
## Tribulation, below 10, opens the next one).
static func peril_lock(stage: int, peril: int, top: int) -> String:
	var need: String = "Tribulation %d" % (peril - 1) if peril > 1 else "no tribulation"
	if peril == top + 1:
		return "Locked · %s\nDefeat this trial's master on %s to open it" % [TestAccount.stage_name(stage), need]
	return "Locked · %s\nOpen the levels below it first: defeat this trial's master on %s, then on each level above" \
			% [TestAccount.stage_name(stage), "Tribulation %d" % top if top > 0 else "no tribulation"]


## meta.js fmtStat(k, v): "+12% Damage", "+1 Projectile", "−4% Wind Step cooldown".
static func stat(k: String, v_in: float) -> String:
	var stats: Dictionary = _c().stats
	var s: Dictionary = stats.get(k, {"name": k})
	var v: float = v_in if not (is_nan(v_in) or is_inf(v_in)) else 0.0
	var pct: bool = s.get("pct", false) == true
	var dec: bool = s.get("dec", false) == true
	# +Math.abs(v).toFixed(1 or 0), printed as JavaScript prints the number
	var n: String = JsNum.to_fixed(absf(v), 1 if pct or dec else 0)
	if n.ends_with(".0"):
		n = n.left(n.length() - 2)
	var neg: bool = (-v if s.get("minus", false) == true else v) < 0.0
	var name: String = str(s.get("plural", s["name"])) if n != "1" and s.has("plural") else str(s["name"])
	return "%s%s%s %s" % ["−" if neg else "+", n, "%" if pct else "", name]


## A {stat: value} list in STATS order (keys STATS lacks go last): hall.js hallStatList.
static func stat_lines(t: Dictionary) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for k: Variant in _c().stats:
		if t.has(k):
			out.append(stat(str(k), AccountNum.f(t[k])))
	for k: Variant in t:
		if not _c().stats.has(k):
			out.append(stat(str(k), AccountNum.f(t[k])))
	return out


## The bounty's words (data.js bountyTypes text(goal)).
static func bounty(b: Dictionary) -> String:
	var t: String = str(b.get("type", ""))
	var goal: float = AccountNum.f(b.get("goal", 0.0))
	var words: String = str(BOUNTY_TEXT.get(t, t))
	if not words.contains("%s"):
		return words
	return words % (num(goal / 60.0) if t == "seconds" else num(goal))


## An art or union definition from the fight's data (arts.json), or {} for an unknown id.
static func art(id: String) -> Dictionary:
	var d: FightData = FightData.shared()
	if d.arts.has(id):
		var a: Dictionary = d.arts[id]
		return a
	for u: Dictionary in d.all_unions():
		if str(u.get("id", "")) == id:
			return u
	return {}


static func art_name(id: String) -> String:
	return str(art(id).get("name", id))


## arts.js artUnlockText for an arsenal row: "★3" or "Hero level 6".
static func unlock_text(row: Dictionary) -> String:
	var u: Variant = row.get("unlock", null)
	if not (u is Dictionary):
		return ""
	var ud: Dictionary = u
	if AccountNum.truthy(ud.get("stars", null)):
		return "★%d" % int(AccountNum.f(ud["stars"]))
	return "Hero level %d" % int(AccountNum.f(ud.get("level", 1.0)))


## arts.js artArsSlot for an arsenal row.
static func slot_name(row: Dictionary) -> String:
	var a: Dictionary = art(str(row.get("id", "")))
	if a.get("signature", false) == true:
		return "Signature weapon"
	var u: Dictionary = row["unlock"] if row.get("unlock", null) is Dictionary else {}
	if row.get("union", false) == true:
		return "Second union" if AccountNum.truthy(u.get("stars", null)) else ("First union" if AccountNum.truthy(u.get("level", null)) else "Union")
	if str(a.get("kind", "")) == "passive":
		return "Exclusive passive"
	return "Third weapon" if AccountNum.truthy(u.get("stars", null)) else ("Second weapon" if AccountNum.truthy(u.get("level", null)) else "Weapon")


## An item's one-line name: "Bronze Charm · Epic · T2" (upgrades belong to the slot, not the item).
static func item_line(it: Dictionary) -> String:
	var rar: Dictionary = _c().rarities[clampi(int(AccountNum.f(it.get("rarity", 0.0))), 0, _c().rarities.size() - 1)]
	return "%s · %s · T%s" % [str(it.get("name", "")), str(rar["name"]), num(AccountNum.f(it.get("tier", 1.0)))]


static func rarity_name(it: Dictionary) -> String:
	return str(_c().rarities[clampi(int(AccountNum.f(it.get("rarity", 0.0))), 0, _c().rarities.size() - 1)]["name"])


static func rarity_color(it: Dictionary) -> Color:
	var rar: Dictionary = _c().rarities[clampi(int(AccountNum.f(it.get("rarity", 0.0))), 0, _c().rarities.size() - 1)]
	return Color.html(str(rar.get("color", "#ffffff")))


## The legendary effect of a unique id: {name, desc} or {}.
static func unique(id: String) -> Dictionary:
	for slot: Variant in _c().uniques:
		for u: Variant in (_c().uniques[slot] as Array):
			var ud: Dictionary = u
			if str(ud.get("id", "")) == id:
				return ud
	return {}
