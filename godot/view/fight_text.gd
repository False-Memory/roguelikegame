class_name FightText
extends RefCounted
## The words the fight's screens show (hud.js, with the parts vows.js, ascent.js and ranks.js add to the HUD, the
## pause and the results through hudExt): the clock and its line, the chips, the pause's sections and the results'
## sections. Plain functions of the fight, the run's start (RunBank.start) and what the bank returned; FightHud only
## puts them on screen. A section is [title, text]; a title of "" is text with no heading.

const ROMAN: Array[String] = ["", "I", "II", "III"]
## hud.js hudSlotKinds: the kinds of arts, their Armory slot kind and the headings.
const SLOT_KINDS: Array = [["weapons", "weapon", "Weapons"], ["passives", "passive", "Passives"],
	["inscriptions", "inscription", "Inscriptions"]]


static func _c() -> AccountContent:
	return AccountContent.shared()


## hud.js hudTrial: "Bamboo Grove · Tribulation 2".
static func trial(stage: int, peril: int) -> String:
	return TestAccount.stage_name(stage) + (" · Tribulation %d" % peril if peril > 0 else "")


## The fight's trial, or "The Ascent · <look>" in the Ascent mode.
static func trial_of(f: Fight) -> String:
	if f.asc != null and f.asc.mode:
		return "The Ascent · " + TestAccount.stage_name(f.look)
	return trial(f.stage_index, f.peril)


## hudPct: a share as a whole percentage.
static func pct(v: float) -> String:
	return "%d%%" % int(JsNum.math_round(v * 100.0))


## ascNum: a whole number with spaces between thousands.
static func asc_num(n: float) -> String:
	var s: String = str(int(absf(floorf(n))))
	var out: String = ""
	while s.length() > 3:
		out = " " + s.substr(s.length() - 3) + out
		s = s.substr(0, s.length() - 3)
	return ("-" if n < 0.0 else "") + s + out


## hudCompact: 1.2k, 340k, 1.5M.
static func compact(n: float) -> String:
	if n >= 1e6:
		return "%.1fM" % (n / 1e6)
	if n >= 1e3:
		return ("%.0fk" if n >= 1e5 else "%.1fk") % (n / 1e3)
	return str(int(JsNum.math_round(n)))


## pips: ●●○○ for level on of max.
static func pips(on: int, of: int) -> String:
	return "●".repeat(clampi(on, 0, of)) + "○".repeat(maxi(0, of - on))


## hud.js hudClock with ascent.js ascHudClock: {timer, wave, progress, final}.
static func clock(f: Fight) -> Dictionary:
	var a: FightAscent = f.asc
	var now: float = f.time()
	if a != null and a.phase != "":
		if not a.on and a.mode:
			# The Ascent mode's opening breath: the first floor is about to begin.
			return {"timer": FightHud.clock_text(now), "wave": "FLOOR %d · ASCENT" % (a.n + 1), "progress": 0.0, "final": false}
		if not a.on:
			return {"timer": FightHud.clock_text(now), "wave": "MASTER DEFEATED", "progress": 1.0, "final": false}
		var wave: float = a.wave_secs()
		match a.phase:
			"wave":
				return {"timer": FightHud.clock_text(maxf(0.0, wave - a.t)), "wave": "FLOOR %d · ASCENT" % a.n,
					"progress": a.t / maxf(wave, 0.001), "final": false}
			"guardian":
				return {"timer": FightHud.clock_text(now), "wave": "FLOOR %d · GUARDIAN" % a.n, "progress": 1.0,
					"final": true}
			_:
				return {"timer": FightHud.clock_text(now), "wave": "FLOOR %d CLEARED" % a.cleared, "progress": 1.0,
					"final": false}
	var at: float = f.master_at()
	var waves: int = maxi(1, int(JsNum.math_round(at / 30.0)))
	var final: bool = f.master != null or now >= at
	var line: String = "FINAL DUEL" if final else "WAVE %d / %d" % [mini(waves, 1 + floori(now / 30.0)), waves]
	return {"timer": FightHud.clock_text(now), "wave": line, "progress": clampf(now / maxf(at, 0.001), 0.0, 1.0),
		"final": final}


## The chips beside the HUD (hudExt.chips): the Vows in force (vows.js), the guardians left and the purse
## (ascent.js). purse: RunBank.bank's "ascent" for the climb so far ({} when there is none).
static func chips(f: Fight, st: Dictionary, purse: Dictionary) -> String:
	var out: PackedStringArray = PackedStringArray()
	var vows: Dictionary = st.get("vows", {})
	if vows.has("pts"):
		out.append("誓 %d" % int(AccountNum.f(vows["pts"])))
	var a: FightAscent = f.asc
	if a != null and a.on:
		if a.phase == "guardian" and not a.guards.is_empty():
			var k: int = 0
			for e: Foe in a.guards:
				if not e.dead:
					k += 1
			out.append("登Guardians · %d left" % k)
		var p: Dictionary = purse.get("purse", {})
		out.append(GameFont.shown("◆ %s · ✦ %s" % [asc_num(AccountNum.or0(p.get("jade", null))),
				asc_num(AccountNum.or0(p.get("fame", null)))]))
	return "   ".join(out)


## The name an art shows: its awakened name once awake (arts.js artSummary).
static func art_label(f: Fight, id: String) -> String:
	var ar: Armory = f.heroes[0].armory
	var a: Dictionary = f.data.arts.get(id, {})
	if ar.awake.has(id) and a.has("awaken"):
		return str((a["awaken"] as Dictionary).get("name", id))
	return FightHud.art_name(f, id)


## A fight's art or union glyph.
static func glyph(f: Fight, id: String) -> String:
	var a: Dictionary = f.data.arts.get(id, {})
	if a.has("glyph"):
		return str(a["glyph"])
	for u: Dictionary in f.data.all_unions():
		if str(u.get("id")) == id:
			return str(u.get("glyph", "?"))
	return "?"


## A fight's art or union colour (null for one with none).
static func color_of(f: Fight, id: String) -> Variant:
	var a: Dictionary = f.data.arts.get(id, {})
	if a.has("color"):
		return a["color"]
	for u: Dictionary in f.data.all_unions():
		if str(u.get("id")) == id:
			return u.get("color", null)
	return null


## arts.js artArsMet(u, h): the unlock u is met by a hero of h's level and stars.
static func _met(u: Dictionary, h: Dictionary) -> bool:
	var need_level: float = FightData.num(u, "level") if u.has("level") else 1.0
	var need_stars: float = FightData.num(u, "stars") if u.has("stars") else 1.0
	var level: float = FightData.num(h, "level") if h.has("level") else 1.0
	var stars: float = FightData.num(h, "stars") if h.has("stars") else 1.0
	return level >= need_level and stars >= need_stars


## arts.js artUnlockText for a fight's art or union, with the awakening passives it waits for.
static func unlock_text(f: Fight, def: Dictionary) -> String:
	if not (def.get("unlock", null) is Dictionary):
		return ""
	var u: Dictionary = def["unlock"]
	var t: String = LobbyText.unlock_text(def)
	var ar: Armory = f.heroes[0].armory
	for w: Variant in def.get("needs", []):
		var pa: Dictionary = ar._awakener(str(w))
		if pa.has("unlock") and not ar.unlocked(pa) and not _met(pa["unlock"] as Dictionary, u):
			var s: String = unlock_text(f, pa)
			if not t.contains(s):
				t += " · " + s
	return t


## arts.js artRecipes: the awakening of each weapon held, then the unions this hero can still reach. [text, done].
static func recipes(f: Fight) -> Array:
	var ar: Armory = f.heroes[0].armory
	var out: Array = []
	for id: Variant in ar.weapons:
		var sid: String = str(id)
		var a: Dictionary = f.data.arts.get(sid, {})
		if not a.has("awaken"):
			continue
		var aw: Dictionary = a["awaken"]
		var need: String = str(aw["needs"])
		var at: int = ar.awaken_at(sid)
		var lv: int = ar.weapons[id]
		out.append(["%s %d/%d + %s%s → %s" % [str(a.get("name", sid)), mini(lv, at), at, FightHud.art_name(f, need),
				" ✓" if ar.passives.has(need) else "", str(aw.get("name", sid))], ar.awake.has(sid)])
	for u: Dictionary in f.data.all_unions():
		if not ar.for_hero(u):
			continue
		var needs: Array = u.get("needs", [])
		var names: PackedStringArray = PackedStringArray()
		var held: bool = false
		var reach: bool = true
		for v: Variant in needs:
			var w: String = str(v)
			var wa: Dictionary = f.data.arts.get(w, {})
			names.append(str((wa.get("awaken", {}) as Dictionary).get("name", w)))
			held = held or ar.weapons.has(w)
			var ok: bool = ar.weapons.has(w) or (not ar.consumed.has(w) and (not wa.has("manual") or ar.learned.has(w)))
			reach = reach and ok
		var name: String = str(u.get("name", u.get("id", "")))
		if ar.fused.has(str(u["id"])):
			out.append([" + ".join(names) + " → " + name, true])
			continue
		if not ar.unlocked(u):
			if held:
				out.append([" + ".join(names) + " → sealed until " + unlock_text(f, u).replace("Hero", "hero"), false])
			continue
		if not held or not reach:
			continue
		var parts: PackedStringArray = PackedStringArray()
		for i: int in needs.size():
			parts.append(names[i] + (" ✓" if ar.awake.has(str(needs[i])) else ""))
		out.append([" + ".join(parts) + " → " + name, false])
	return out


## hud.js hudLoot: what the run has found so far. Gear is rolled from the run's merit when it ends (the owner, 21
## December 2026): the merit seals picked up are counted here. Each {name, n, mark (icons.json marks)}.
static func loot_so_far(f: Fight, jade: float) -> Array[Dictionary]:
	var shards: int = 0
	var pages: int = 0
	var seals: int = 0
	for e: Dictionary in f.loot:
		match str(e.get("type", "")):
			"shard":
				shards += int(FightData.num(e, "n"))
			"page":
				pages += 1
			"merit":
				seals += int(FightData.num(e, "n"))
	var out: Array[Dictionary] = [{"name": "Jade", "n": floorf(jade), "mark": "jade"},
			{"name": "Spirit Stones", "n": float(f.stones), "mark": "stones"}]
	if shards > 0:
		out.append({"name": "Hero shards", "n": float(shards), "mark": "shard"})
	if pages > 0:
		out.append({"name": "Manual pages", "n": float(pages), "mark": "guide"})
	if seals > 0:
		out.append({"name": "Merit seals", "n": float(seals), "mark": "merit"})
	return out


## hud.js hudStats: the hero's numbers now.
static func stat_rows(f: Fight) -> Array:
	var h: FightHero = f.heroes[0]
	var s: StatSheet = h.stats
	var charges: float = s.get_stat("dash_charges")
	var rows: Array = [
		["Damage", str(int(JsNum.math_round(s.get_stat("damage") * s.get_stat("dmg_mul"))))],
		["Attack speed", "+" + pct(h.haste() - 1.0)],
		["Crit", pct(minf(0.75, s.get_stat("crit"))) + " ×%.2f" % s.get_stat("crit_dmg")],
		["Area", "+" + pct(s.get_stat("area") - 1.0)],
		["Health", "%d / %d" % [ceili(maxf(h.hp, 0.0)), int(JsNum.math_round(s.get_stat("max")))]],
		["Reduction", "%d%%" % int(JsNum.math_round(minf(60.0, s.get_stat("armor"))))],
		["Regen", "%.1f / s" % s.get_stat("regen")],
		["Revives", str(h.lives)],
		["Speed", str(int(JsNum.math_round(s.get_stat("speed"))))],
		["Wind Step", "%.1fs%s" % [s.get_stat("dash_cd"), " ×%d" % int(charges) if charges > 1.0 else ""]],
		["Qi gain", "+" + pct(s.get_stat("xp_mul") - 1.0)],
		["Fortune", "+" + pct(s.get_stat("luck"))]]
	# Armor (the chart's prestige layers), after Reduction, only for a hero who has some.
	if s.get_stat("armor_flat") > 0.0:
		rows.insert(6, ["Armor", str(int(JsNum.math_round(s.get_stat("armor_flat"))))])
	# Armor penetration (a charm's roll, Blade's major points), after the crit row, only when there is some; shown
	# as the fight takes it, at most hero_pen_cap.
	if s.get_stat("armor_pen") > 0.0:
		rows.insert(3, ["Armor pen", pct(minf(f.data.rule("hero_pen_cap"), s.get_stat("armor_pen")))])
	return rows


static func stats(f: Fight) -> String:
	var out: PackedStringArray = PackedStringArray()
	for r: Variant in stat_rows(f):
		var row: Array = r
		out.append("%s  %s" % [row[0], row[1]])
	return "\n".join(out)


## vows.js's pause section: the vows in force and the bonus. st: the run's start.
static func vows_pause(f: Fight, st: Dictionary) -> Array:
	var v: Dictionary = st.get("vows", {})
	if not v.has("pts"):
		return []
	var lines: PackedStringArray = PackedStringArray()
	for e: Variant in v["list"]:
		var pair: Array = e
		var id: String = str(pair[0])
		var d: int = int(AccountNum.f(pair[1]))
		var def: Dictionary = _c().vow_by_id[id]
		lines.append("%s %s %s  %s" % [def["glyph"], def["name"], ROMAN[d], (def["deg"] as Array)[d - 1]])
	lines.append(("Master defeated: " if f.master_fell else "If the master falls: ") +
			LobbyVows.bonus_text(AccountNum.f(v["pts"]), true))
	return ["Vows · %d points" % int(AccountNum.f(v["pts"])), "\n".join(lines)]


## ascent.js's pause section: what ending the run now keeps. purse: RunBank.bank's "ascent" for the climb so far.
static func ascent_pause(f: Fight, purse: Dictionary) -> Array:
	if f.asc == null or not f.asc.on:
		return []
	var k: Dictionary = purse.get("kept", {})
	var head: String = "Ending the climb here counts as a fall: you keep what you found and" if f.asc.mode \
			else "Ending the run here counts as a fall: you keep the trial and"
	# Runs give no hero experience any more (the owner, 22 December 2026): the purse's xp is not shown.
	return ["Ascent · floor %d" % f.asc.n, GameFont.shown("%s ◆ %s · ✦ %s of the purse. Descend at a rest to keep all of it." % [
			head, asc_num(AccountNum.or0(k.get("jade", null))), asc_num(AccountNum.or0(k.get("fame", null)))])]


# ---------------------------------------------------------------- results

## What shards given to a five-star hero become (AccountActions.spill_max_shards), told beside a rank's shards.
static func _top_note() -> String:
	return " (a five-star hero takes %s pills a shard)" % LobbyText.num(AccountContent.num(AccountContent.shared().levels, "max_star_pills"))


## ranks.js rankNoteHtml, from Ranks.settle's notes.
static func rank_note(n: Dictionary) -> String:
	if n.has("echo"):
		var e: float = AccountNum.f(n["echo"])
		var from: float = AccountNum.or0(n.get("from", null))
		var who: int = int(AccountNum.or0(n.get("hero", null)))
		return "%s — %s Jade · %s Spirit Stones · %s shards for %s" % [
				("Echoes %s–%s" % [LobbyText.num(from), LobbyText.num(e)]) if from > 0.0 and from < e else "Echo " + LobbyText.num(e),
				LobbyText.num(AccountNum.f(n["jade"])), LobbyText.num(AccountNum.f(n["stones"])),
				LobbyText.num(AccountNum.f(n["shards"])), TestAccount.hero_name(who)] + _top_note()
	var gifts: PackedStringArray = PackedStringArray()
	for g: Variant in n.get("gifts", []):
		var gd: Dictionary = g
		var amount: float = AccountNum.or0(gd.get("n", null))
		match str(gd.get("type", "")):
			"jade":
				gifts.append(LobbyText.num(amount) + " Jade")
			"stones":
				gifts.append(LobbyText.num(amount) + " Spirit Stones")
			"shards":
				gifts.append("%s shards for each of %d heroes%s" % [LobbyText.num(amount), int(AccountNum.or0(gd.get("heroes", null))), _top_note()])
			"item":
				var it: Dictionary = gd.get("item", {})
				gifts.append("%s %s%s" % ["a Legendary" if amount >= 4.0 else "an Epic", str(it.get("name", "item")),
						"" if gd.get("kept", true) == true else " (bag full: salvaged into Spirit Stones)"])
	var line: String = "Rank %d · %s — %s" % [int(AccountNum.f(n["rank"])) + 1, str(n.get("name", "")), str(n.get("reward", ""))]
	return line + ("\n    Received: " + " · ".join(gifts) if not gifts.is_empty() else "")


## hud.js hudNews: unlocks and other news of the run, each {text, mark (icons.json) or id (an art's painting)}.
static func news(r: Dictionary, acc: Dictionary) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var stage: int = int(AccountNum.or0(r.get("stage", null)))
	if r.get("perilUnlocked", false) == true:
		out.append({"mark": "master", "text": "Tribulation %d unlocked for %s" % [int(AccountNum.or0(r.get("peril", null))) + 1, TestAccount.stage_name(stage)]})
	for i: Variant in r.get("trialsOpened", []):
		out.append({"mark": "trial", "text": "New trial opened · " + TestAccount.stage_name(int(AccountNum.f(i)))})
	var ranks: Array = r.get("ranks", [])
	if r.get("rankUp", false) == true and ranks.is_empty():
		var realm: Dictionary = _c().realms[AccountProgress.rank_index(acc)]
		out.append({"mark": "rank", "text": "New rank · %s — %s" % [realm.get("name", ""), realm.get("reward", "")]})
	for id: Variant in r.get("learned", []):
		out.append({"id": str(id), "text": "Manual learned · %s now appears in level-ups" % LobbyText.art_name(str(id))})
	for id: Variant in r.get("arsenalNew", []):
		out.append({"id": str(id), "text": "Arsenal · %s unlocked" % LobbyText.art_name(str(id))})
	return out


## A vow and its degree: "Iron Tide II" ([id, degree]).
static func vow_name(pair: Array) -> String:
	return "%s %s" % [(_c().vow_by_id[str(pair[0])] as Dictionary)["name"], ROMAN[int(AccountNum.f(pair[1]))]]


## hud.js hudDamage: the eight largest sources and the rest summed, largest first: {id ("" for the rest), name,
## value, share}.
static func damage_rows(f: Fight) -> Array[Dictionary]:
	var all: Array[Dictionary] = []
	var total: float = 0.0
	for k: Variant in f.damage_by:
		var v: float = f.damage_by[k]
		if v > 0.0:
			all.append({"id": str(k), "name": _source(f, str(k)), "value": v})
			total += v
	all.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return AccountNum.f(a["value"]) > AccountNum.f(b["value"]))
	var out: Array[Dictionary] = all.slice(0, 8)
	var rest: float = 0.0
	for i: int in range(8, all.size()):
		rest += AccountNum.f(all[i]["value"])
	if rest > 0.0:
		out.append({"id": "", "name": "Everything else", "value": rest})
	for row: Dictionary in out:
		row["share"] = AccountNum.f(row["value"]) / total
	return out


## A share as the results show it: "<1%" rather than 0%.
static func share_text(share: float) -> String:
	return "<1%" if share < 0.005 else pct(share)


## hud.js hudSource: an art, a union, gear or "Other".
static func _source(f: Fight, id: String) -> String:
	var name: String = FightHud.art_name(f, id)
	if name != id or f.data.arts.has(id):
		return name
	return "Equipment" if id == "gear" else "Other"
