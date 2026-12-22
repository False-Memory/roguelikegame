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


## hud.js hudBuild: the bar of slots along the bottom, one group per kind (its mark, then each art's glyph and
## level, ★ when awakened, unions as their glyph alone, · for an empty slot).
static func build_bar(f: Fight) -> String:
	var ar: Armory = f.heroes[0].armory
	var marks: Dictionary = {"weapons": "武", "passives": "心", "inscriptions": "符"}
	var groups: PackedStringArray = PackedStringArray()
	for kind: Variant in SLOT_KINDS:
		var k: Array = kind
		var group: Dictionary = ar.get(str(k[0]))
		var slots: PackedStringArray = PackedStringArray()
		for id: Variant in group:
			var lv: int = group[id]
			slots.append("%s%d%s" % [glyph(f, str(id)), lv, "★" if ar.awake.has(str(id)) else ""])
		if str(k[0]) == "weapons":
			for id: Variant in ar.fused:
				slots.append(glyph(f, str(id)))
		for i: int in range(slots.size(), ar.slot_cap(str(k[1]))):
			slots.append("·")
		groups.append("%s  %s" % [marks.get(str(k[0]), ""), " ".join(slots)])
	return "    ".join(groups)


## hud.js hudBuildList: each kind with its slots, every art with its level pips, Awakened or Union.
static func build_list(f: Fight) -> String:
	var ar: Armory = f.heroes[0].armory
	var lines: PackedStringArray = PackedStringArray()
	for kind: Variant in SLOT_KINDS:
		var k: Array = kind
		var group: Dictionary = ar.get(str(k[0]))
		var rows: PackedStringArray = PackedStringArray()
		for id: Variant in group:
			var sid: String = str(id)
			var a: Dictionary = f.data.arts.get(sid, {})
			var lv: int = group[id]
			rows.append("  %s  %s%s" % [art_label(f, sid), pips(lv, int(FightData.num(a, "max"))),
					"  Awakened" if ar.awake.has(sid) else ""])
		var n: int = group.size()
		if str(k[0]) == "weapons":
			for id: Variant in ar.fused:
				rows.append("  %s  Union" % FightHud.art_name(f, str(id)))
				n += 1
		lines.append("%s %d / %d" % [str(k[2]), n, ar.slot_cap(str(k[1]))])
		if rows.is_empty():
			lines.append("  None yet")
		lines.append_array(rows)
	return "\n".join(lines)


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
## December 2026): the merit seals picked up are counted here.
static func loot_so_far(f: Fight, jade: float) -> String:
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
	var out: PackedStringArray = PackedStringArray(["◆ %d Jade" % int(jade), "◈ %d Spirit Stones" % f.stones])
	if shards > 0:
		out.append("%d hero shard%s" % [shards, "s" if shards > 1 else ""])
	if pages > 0:
		out.append("%d manual page%s" % [pages, "s" if pages > 1 else ""])
	if seals > 0:
		out.append("%d merit seal%s" % [seals, "s" if seals > 1 else ""])
	out.append("gear at the end")
	return GameFont.shown(" · ".join(out))


## hud.js hudStats: the hero's numbers now.
static func stats(f: Fight) -> String:
	var h: FightHero = f.heroes[0]
	var s: StatSheet = h.stats
	var charges: float = s.get_stat("dash_charges")
	var rows: Array = [
		["Damage", str(int(JsNum.math_round(s.get_stat("damage") * s.get_stat("dmg_mul"))))],
		["Attack speed", "+" + pct(s.get_stat("haste") - 1.0)],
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
	var out: PackedStringArray = PackedStringArray()
	for r: Variant in rows:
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
	return ["Ascent · floor %d" % f.asc.n, GameFont.shown("%s ◆ %s · ✦ %s · %s experience of the purse. Descend at a rest to keep all of it." % [
			head, asc_num(AccountNum.or0(k.get("jade", null))), asc_num(AccountNum.or0(k.get("fame", null))),
			asc_num(AccountNum.or0(k.get("xp", null)))])]


## The pause's sections, in hud.js hudPauseParts's order.
static func pause_sections(f: Fight, st: Dictionary, purse: Dictionary, jade: float) -> Array:
	var out: Array = [["Your build", build_list(f)]]
	var rec: Array = recipes(f)
	if not rec.is_empty():
		var lines: PackedStringArray = PackedStringArray()
		for r: Variant in rec:
			var row: Array = r
			lines.append(("✓ " if row[1] == true else "  ") + str(row[0]))
		out.append(["Recipes", "\n".join(lines)])
	out.append(["Loot so far", loot_so_far(f, jade)])
	out.append(["Stats", stats(f)])
	for s: Array in [vows_pause(f, st), ascent_pause(f, purse)]:
		if not s.is_empty():
			out.append(s)
	return out


# ---------------------------------------------------------------- results

## ranks.js rankNoteHtml, from Ranks.settle's notes.
static func rank_note(n: Dictionary) -> String:
	if n.has("echo"):
		var e: float = AccountNum.f(n["echo"])
		var from: float = AccountNum.or0(n.get("from", null))
		var who: int = int(AccountNum.or0(n.get("hero", null)))
		return "%s — %s Jade · %s Spirit Stones · %s shards for %s" % [
				("Echoes %s–%s" % [LobbyText.num(from), LobbyText.num(e)]) if from > 0.0 and from < e else "Echo " + LobbyText.num(e),
				LobbyText.num(AccountNum.f(n["jade"])), LobbyText.num(AccountNum.f(n["stones"])),
				LobbyText.num(AccountNum.f(n["shards"])), TestAccount.hero_name(who)]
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
				gifts.append("%s shards for each of %d heroes" % [LobbyText.num(amount), int(AccountNum.or0(gd.get("heroes", null)))])
			"item":
				var it: Dictionary = gd.get("item", {})
				gifts.append("%s %s%s" % ["a Legendary" if amount >= 4.0 else "an Epic", str(it.get("name", "item")),
						"" if gd.get("kept", true) == true else " (bag full: salvaged into Spirit Stones)"])
	var line: String = "Rank %d · %s — %s" % [int(AccountNum.f(n["rank"])) + 1, str(n.get("name", "")), str(n.get("reward", ""))]
	return line + ("\n    Received: " + " · ".join(gifts) if not gifts.is_empty() else "")


## hud.js hudTally.
static func tally(r: Dictionary) -> String:
	return "Time %s  ·  Defeated %d  ·  Elites %d  ·  Events %d" % [FightHud.clock_text(AccountNum.or0(r.get("time", null))),
		int(AccountNum.or0(r.get("kills", null))), int(AccountNum.or0(r.get("elites", null))),
		int(AccountNum.or0(r.get("events", null)))]


## hud.js hudRewards: Jade, Renown, Spirit Stones, the shards and the manual pages.
static func rewards(r: Dictionary, acc: Dictionary) -> String:
	var out: PackedStringArray = PackedStringArray(["◆ +%s Jade" % LobbyText.num(AccountNum.or0(r.get("jade", null))),
		"✦ +%s Renown" % LobbyText.num(AccountNum.or0(r.get("fame", null))),
		"◈ +%s Spirit Stones" % LobbyText.num(AccountNum.or0(r.get("stones", null)))])
	var shards: Array = r.get("shards", [])
	for i: int in shards.size():
		var n: float = AccountNum.or0(shards[i])
		if n > 0.0:
			out.append("+%s %s shard%s" % [LobbyText.num(n), TestAccount.hero_name(i), "s" if n > 1.0 else ""])
	var pages: Dictionary = r.get("pages", {})
	var per: float = _c().pages_per_manual
	var have_all: Dictionary = AccountNum.meta_obj(acc.get("pages", null))
	for id: Variant in pages:
		var n: float = AccountNum.f(pages[id])
		var have: float = minf(per, AccountNum.or0(have_all.get(id, null)))
		out.append("+%s %s page%s · %s/%s" % [LobbyText.num(n), LobbyText.art_name(str(id)), "s" if n > 1.0 else "",
				LobbyText.num(have), LobbyText.num(per)])
	return GameFont.shown("   ".join(out))


## hud.js hudHeroXp.
static func hero_xp(r: Dictionary) -> String:
	var hero: int = int(AccountNum.or0(r.get("hero", null)))
	var before: float = AccountNum.or0(r.get("levelBefore", null))
	var after: float = AccountNum.or0(r.get("levelAfter", null))
	var ups: int = int(after - before)
	var t: String = "%s  ·  %s" % [TestAccount.hero_name(hero),
			("Level %d → %d" % [int(before), int(after)]) if ups > 0 else "Level %d" % int(after)]
	if ups > 0:
		t += "  ·  Level up" + (" ×%d" % ups if ups > 1 else "")
	t += "  ·  +%s XP" % LobbyText.num(AccountNum.or0(r.get("xp", null)))
	if r.get("capped", false) == true:
		t += "\nLevel cap reached · ascend in Wanderers to keep growing"
	return t


## hud.js hudNews: unlocks and other news of the run.
static func news(r: Dictionary, acc: Dictionary) -> String:
	var out: PackedStringArray = PackedStringArray()
	var stage: int = int(AccountNum.or0(r.get("stage", null)))
	if r.get("perilUnlocked", false) == true:
		out.append("Tribulation %d unlocked for %s" % [int(AccountNum.or0(r.get("peril", null))) + 1, TestAccount.stage_name(stage)])
	for i: Variant in r.get("trialsOpened", []):
		out.append("New trial opened · " + TestAccount.stage_name(int(AccountNum.f(i))))
	var ranks: Array = r.get("ranks", [])
	if r.get("rankUp", false) == true and ranks.is_empty():
		var k: int = AccountProgress.rank_index(acc)
		var realm: Dictionary = _c().realms[k]
		out.append("New rank · %s — %s" % [realm.get("name", ""), realm.get("reward", "")])
	for id: Variant in r.get("learned", []):
		out.append("Manual learned · %s now appears in level-ups" % LobbyText.art_name(str(id)))
	for id: Variant in r.get("arsenalNew", []):
		out.append("Arsenal · %s unlocked" % LobbyText.art_name(str(id)))
	return "\n".join(out)


## vows.js's results section.
static func vows_result(r: Dictionary) -> Array:
	var v: Dictionary = r.get("vows", {})
	if not v.has("pts"):
		return []
	var pts: float = AccountNum.f(v["pts"])
	var won: bool = v.get("won", false) == true
	var names: PackedStringArray = PackedStringArray()
	for e: Variant in v.get("list", []):
		var pair: Array = e
		names.append("%s %s" % [(_c().vow_by_id[str(pair[0])] as Dictionary)["name"], ROMAN[int(AccountNum.f(pair[1]))]])
	var lines: PackedStringArray = PackedStringArray([", ".join(names), "Bonus applied: " + LobbyVows.bonus_text(pts, won)])
	if v.get("record", false) == true:
		lines.append("New record for %s: %d points" % [TestAccount.stage_name(int(AccountNum.or0(r.get("stage", null)))), int(pts)])
	var seals: Array = v.get("seals", [])
	if not seals.is_empty():
		var s: PackedStringArray = PackedStringArray()
		for e: Variant in seals:
			var pair: Array = e
			s.append("%s %s" % [(_c().vow_by_id[str(pair[0])] as Dictionary)["name"], ROMAN[int(AccountNum.f(pair[1]))]])
		lines.append("New seals: " + ", ".join(s))
	return [("Vows kept: " if won else "Vows sworn: ") + "%d points" % int(pts), "\n".join(lines)]


## ascent.js's results section.
static func ascent_result(r: Dictionary) -> Array:
	var a: Dictionary = r.get("ascent", {})
	if a.is_empty():
		return []
	var fell: bool = a.get("fell", false) == true
	var floor_n: float = AccountNum.or0(a.get("floor", null))
	var lines: PackedStringArray = PackedStringArray()
	lines.append(("Fell on floor %d · %d cleared" % [int(AccountNum.or0(a.get("at", null))), int(floor_n)]) if fell
			else "Descended after floor %d" % int(floor_n))
	lines.append("Purse earned: " + _purse(a.get("purse", {}) as Dictionary))
	lines.append("Purse kept%s: %s" % [" (fall)" if fell else "", _purse(a.get("kept", {}) as Dictionary)])
	if a.get("record", false) == true and floor_n > 0.0:
		lines.append("New record for %s: floor %d" % [TestAccount.stage_name(int(AccountNum.or0(r.get("stage", null)))), int(floor_n)])
	elif a.get("heroRecord", false) == true and floor_n > 0.0:
		lines.append("New best for %s: floor %d" % [TestAccount.hero_name(int(AccountNum.or0(r.get("hero", null)))), int(floor_n)])
	return ["Ascent", GameFont.shown("\n".join(lines))]


static func _purse(x: Dictionary) -> String:
	return "◆ %s · ✦ %s · %s XP" % [asc_num(AccountNum.or0(x.get("jade", null))), asc_num(AccountNum.or0(x.get("fame", null))),
		asc_num(AccountNum.or0(x.get("xp", null)))]


## The results' sections on the left (hud.js hudResultParts's gains), in its order: the rewards, the hero's
## experience, the news, the parts of ranks.js, vows.js and ascent.js, the equipment found and salvaged.
static func result_gains(r: Dictionary, acc: Dictionary) -> Array:
	var out: Array = [["", rewards(r, acc)], ["", hero_xp(r)]]
	var n: String = news(r, acc)
	if n != "":
		out.append(["", n])
	var ranks: Array = r.get("ranks", [])
	if not ranks.is_empty():
		var lines: PackedStringArray = PackedStringArray()
		for e: Variant in ranks:
			lines.append(rank_note(e as Dictionary))
		out.append(["Renown ranks", "\n".join(lines)])
	for s: Array in [vows_result(r), ascent_result(r)]:
		if not s.is_empty():
			out.append(s)
	var lost: Array = r.get("salvaged", [])
	var lost_ids: Dictionary = {}
	for it: Variant in lost:
		lost_ids[AccountNum.or0((it as Dictionary).get("id", null))] = true
	var kept: PackedStringArray = PackedStringArray()
	for it: Variant in r.get("items", []):
		var d: Dictionary = it
		if not lost_ids.has(AccountNum.or0(d.get("id", null))):
			kept.append(LobbyText.item_line(d))
	var m: Dictionary = AccountNum.meta_obj(r.get("merit", null))
	if not m.is_empty():
		kept.insert(0, "Merit %s · level %s%s" % [LobbyText.num(JsNum.math_floor(AccountNum.or0(m.get("points", null)))),
				LobbyText.num(AccountNum.or0(m.get("level", null))), " · tier %s" % LobbyText.num(AccountNum.or0(m.get("tier", null)))
				if AccountNum.or0(m.get("items", null)) > 0.0 else " · too little for gear"])
	if not kept.is_empty():
		out.append(["Equipment found", "\n".join(kept)])
	if not lost.is_empty():
		var names: PackedStringArray = PackedStringArray()
		for it: Variant in lost:
			names.append(LobbyText.item_line(it as Dictionary))
		var stones: float = AccountNum.or0(r.get("salvageStones", null))
		names.append(GameFont.shown(("Broken down for ◈ %s Spirit Stones · " % LobbyText.num(stones) if stones > 0.0 else "") +
				"free space in the Armory to keep future finds"))
		out.append(["Salvaged · bag full", "\n".join(names)])
	return out


## hud.js hudDamage: the eight largest sources, the rest summed, with their shares.
static func damage(f: Fight) -> String:
	var all: Array = []
	var total: float = 0.0
	for k: Variant in f.damage_by:
		var v: float = f.damage_by[k]
		if v > 0.0:
			all.append([v, str(k)])
			total += v
	all.sort_custom(func(a: Array, b: Array) -> bool: return AccountNum.f(a[0]) > AccountNum.f(b[0]))
	if all.is_empty():
		return "No damage dealt"
	var rows: Array = all.slice(0, 8)
	var rest: float = 0.0
	for i: int in range(8, all.size()):
		rest += AccountNum.f((all[i] as Array)[0])
	var lines: PackedStringArray = PackedStringArray()
	for r: Variant in rows:
		var row: Array = r
		lines.append(_dmg_line(_source(f, str(row[1])), AccountNum.f(row[0]), total))
	if rest > 0.0:
		lines.append(_dmg_line("Everything else", rest, total))
	return "\n".join(lines)


static func _dmg_line(name: String, n: float, total: float) -> String:
	var share: float = n / total
	return "%s  %s  %s" % [name, compact(n), "<1%" if share < 0.005 else pct(share)]


## hud.js hudSource: an art, a union, gear or "Other".
static func _source(f: Fight, id: String) -> String:
	var name: String = FightHud.art_name(f, id)
	if name != id or f.data.arts.has(id):
		return name
	return "Equipment" if id == "gear" else "Other"


## hud.js hudFinalBuild: every art with its level, Awakened or Union.
static func final_build(f: Fight) -> String:
	var ar: Armory = f.heroes[0].armory
	var out: PackedStringArray = PackedStringArray()
	for kind: Variant in SLOT_KINDS:
		var group: Dictionary = ar.get(str((kind as Array)[0]))
		for id: Variant in group:
			var lv: int = group[id]
			out.append("%s · Level %d%s" % [art_label(f, str(id)), lv, " · Awakened" if ar.awake.has(str(id)) else ""])
		if str((kind as Array)[0]) == "weapons":
			for id: Variant in ar.fused:
				out.append(FightHud.art_name(f, str(id)) + " · Union")
	return "\n".join(out) if not out.is_empty() else "No arts learned"
