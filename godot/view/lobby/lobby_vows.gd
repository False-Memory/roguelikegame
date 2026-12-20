class_name LobbyVows
extends RefCounted
## The Courtyard's Vows and Ascent (vows.js and ascent.js, their lobby halves): the two chips under the trial, the
## Vows dialog (each vow's degrees with - and +, its points, why it is locked, the points against the cap, the
## bonus, "Clear all", the note that vows sleep in a trial whose master never fell) and the Ascent's information
## dialog. Every change goes through the account's actions (Vows.vow_step, Vows.vow_clear).

const ROMAN: Array[String] = ["", "I", "II", "III"]


static func _c() -> AccountContent:
	return AccountContent.shared()


## vowPct: a factor as "+12%".
static func pct(x: float) -> String:
	return "+%d%%" % roundi((x - 1.0) * 100.0)


## vowBonusText(P, won).
static func bonus_text(points: float, won: bool) -> String:
	var b: Array = Vows.bonus(points, won)
	var names: Array[String] = ["Jade", "Renown", "Hero experience", "Loot"]
	var out: PackedStringArray = PackedStringArray()
	for i: int in 4:
		var x: float = AccountNum.f(b[i])
		if x != 1.0 or points == 0.0:
			out.append(names[i] + " " + pct(x))
	return " · ".join(out)


## vowRankName(r): the rank r's title.
static func rank_name(r: int) -> String:
	var realms: Array = _c().realms
	if r >= 1 and r - 1 < realms.size():
		return str((realms[r - 1] as Dictionary)["name"])
	return "rank %d" % r


## The chips under the Courtyard's trial: Vows (with the vows sworn, asleep or not) and the Ascent.
static func court(l: Lobby, col: VBoxContainer) -> void:
	if l.account.is_empty():
		return
	var acc: Dictionary = l.account
	var r: HFlowContainer = l.flow(col)
	if Vows.perk(acc, "vows") == 0.0:
		l.button(r, "誓 Vows: reach " + rank_name(9), open_vows.bind(l), false)
	else:
		var on: Dictionary = Vows.sworn(acc, HeroBuild.build(acc, l.hero))
		var p: float = Vows.sum(on)
		l.button(r, "誓 Vows · %d pts · %s" % [roundi(p), pct(AccountNum.f(Vows.bonus(p, true)[0]))],
				open_vows.bind(l), false)
	var best: float = _asc_best(acc, l.stage)
	if AccountNum.truthy(Ranks.perk(acc, "ascent")):
		l.button(r, "登 Ascent · " + ("best floor %d" % roundi(best) if best > 0.0 else "no climb yet"),
				open_ascent.bind(l), false)
	else:
		l.button(r, "登 Ascent: reach Summit Seeker", open_ascent.bind(l), false)
	for c: Node in r.get_children():
		(c as Button).theme_type_variation = "ChipButton"
	if Vows.perk(acc, "vows") != 0.0:
		var on2: Dictionary = Vows.sworn(acc, HeroBuild.build(acc, l.hero))
		if not on2.is_empty():
			var sleep: bool = Vows.sleeps(acc, l.stage)
			var names: PackedStringArray = PackedStringArray()
			for v: Variant in _c().vow_defs:
				var def: Dictionary = v
				var id: String = def["id"]
				if on2.has(id):
					names.append("%s %s %s" % [def["glyph"], def["name"], ROMAN[int(AccountNum.f(on2[id]))]])
			l.para(col, "   ".join(names) + ("   ·   Vows sleep until this master has fallen once" if sleep else ""),
					14, Lobby.DIM)


static func _asc_best(acc: Dictionary, stage: int) -> float:
	var rec: Dictionary = acc.get("ascent", {})
	return AccountNum.or0(AccountNum.item(rec.get("best", []) as Array, stage))


## vowDialog.
static func open_vows(l: Lobby) -> void:
	var acc: Dictionary = l.account
	var sets: float = Vows.perk(acc, "vowSets")
	var cap: float = Vows.perk(acc, "vowCap")
	var q: Dictionary = HeroBuild.build(acc, l.hero)
	var on: Dictionary = (acc["vows"] as Dictionary)["on"]
	var p: float = Vows.sum(Vows.sworn(acc, q))
	var open: bool = sets > 0.0
	var head: String
	if open:
		head = "%d of %d points · %s\nIf the master does not fall: only the loot bonus (%s)." % [roundi(p), roundi(cap),
				bonus_text(p, true), pct(AccountNum.f(Vows.bonus(p, false)[3]))]
		if Vows.sleeps(acc, l.stage):
			head += "\nVows sleep in %s until its master has fallen once." % TestAccount.stage_name(l.stage)
	else:
		head = "Vows open at rank 9 · %s. Earn Renown to reach it." % rank_name(9)
	l.open_dialog("Courtyard", "Vows", head, [["Done", null, "primary"]])
	if not open:
		return
	var x: VBoxContainer = l.dialog_extra
	l.role(l.button(x, "Clear all", clear_vows.bind(l), true, p == 0.0), "ghost")
	for v: Variant in _c().vow_defs:
		var def: Dictionary = v
		var id: String = def["id"]
		var pts: Array = def["pts"]
		var locked: bool = AccountNum.f(def["set"]) > sets
		var free: bool = not Vows.allowed(id, q)
		var d: int = 0 if locked else int(AccountNum.or0(on.get(id, null)))
		var next_cost: float = (AccountNum.f(pts[d]) - Vows.pts_of(id, float(d))) if d < pts.size() else 0.0
		var can_up: bool = not locked and not free and d < pts.size() and p + next_cost <= cap
		var r: HBoxContainer = l.row(x)
		var pips: String = ""
		for i: int in pts.size():
			pips += "●" if i < d else "○"
		l.label(r, "%s  %s  %s" % [def["glyph"], def["full"], pips], 16, Lobby.GOLD if d > 0 else Color(0.92, 0.92, 0.9))
		l.button(r, "−", step_vow.bind(l, id, -1.0), true, locked or d == 0).tooltip_text = "Lower " + str(def["name"])
		l.button(r, "+", step_vow.bind(l, id, 1.0), true, not can_up).tooltip_text = "Raise " + str(def["name"])
		l.label(r, "%d pts" % roundi(Vows.pts_of(id, float(d))), 15)
		var degs: Array = def["deg"]
		var lines: PackedStringArray = PackedStringArray()
		for i: int in degs.size():
			lines.append("%s%s %s (%d pt%s)" % ["→ " if i + 1 == d else "   ", ROMAN[i + 1], degs[i],
					roundi(AccountNum.f(pts[i])), "s" if AccountNum.f(pts[i]) > 1.0 else ""])
		if locked:
			var sr: int = Vows.set_rank(int(AccountNum.f(def["set"])))
			lines.append("Opens at rank %d · %s" % [sr, rank_name(sr)])
		elif free:
			lines.append("This wanderer has no revive or ward to give up")
		l.para(x, "\n".join(lines), 13, Lobby.DIM)


## hallActs.vowStep: one degree up or down, then the dialog again.
static func step_vow(l: Lobby, id: String, delta: float) -> void:
	var hero: int = l.hero
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return Vows.vow_step(a, c, hero, id, delta))
	if not r.ok:
		l.flash("That vow cannot be raised now")
	open_vows(l)


## hallActs.vowClear.
static func clear_vows(l: Lobby) -> void:
	l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return Vows.vow_clear(a, c))
	open_vows(l)


## hallActs.ascInfo.
static func open_ascent(l: Lobby) -> void:
	var acc: Dictionary = l.account
	var open: bool = AccountNum.truthy(Ranks.perk(acc, "ascent"))
	var best: float = _asc_best(acc, l.stage)
	var text: String = ("When a trial’s master falls you may bank the trial, or ascend." if open
			else "Reach the rank Summit Seeker (10,000 Renown) to open it.")
	text += "\n\nEach floor is a 50 s wave and a guardian: Gate Wardens, a Duel of Echoes, or the echo of a master. Foes grow stronger every floor."
	text += "\n\nEvery floor cleared adds a share of the trial’s reward to a purse. Descend at a rest and keep it all; fall, and you keep the trial and half the purse. Items, shards and stones found are always kept."
	text += "\n\nBest for %s: %s" % [TestAccount.stage_name(l.stage), ("floor %d" % roundi(best)) if best > 0.0 else "none yet"]
	l.open_dialog("Endless mode", "The Ascent", text, [["Close", null, "primary"]])
