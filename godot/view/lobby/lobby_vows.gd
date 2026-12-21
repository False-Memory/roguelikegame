class_name LobbyVows
extends RefCounted
## The Courtyard's Vows and Ascent (vows.js and ascent.js, their lobby halves): the two chips under the trial, the
## Vows dialog (each vow's degrees with - and +, its points, why it is locked, the points against the cap, the
## bonus, "Clear all", the note that vows sleep in a trial whose master never fell) and the Ascent's information
## dialog. Every change goes through the account's actions (Vows.vow_step, Vows.vow_clear).

const ROMAN: Array[String] = ["", "I", "II", "III"]
## The Vows dialog's glyph column and its - and + steppers (w8.css .vow-g, .vow-step).
const GLYPH_W: int = 24
const STEP: int = 34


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


## Where the Ascent of stage s opens: "the rank <name> (<need> Renown)" (Ranks.ascent_rank).
static func ascent_rank(s: int = 0) -> String:
	return rank_words(Ranks.ascent_rank(s))


## Rank index k as "the rank <name> (<need> Renown)", or "a higher rank" for none.
static func rank_words(k: int) -> String:
	if k < 0 or k >= _c().realms.size():
		return "a higher rank"
	var r: Dictionary = _c().realms[k]
	return "the rank %s (%s Renown)" % [r["name"], LobbyText.num(AccountContent.num(r, "need"))]


## Rank index k as "rank <number> · <name>" (the vows' and Ascent maps' locked lines).
static func rank_line(k: int) -> String:
	return "rank %d · %s" % [k + 1, rank_name(k + 1)] if k >= 0 else "a higher rank"


## Points in words: "1 point", "N points".
static func points_text(n: float) -> String:
	return "%d point%s" % [roundi(n), "" if roundi(n) == 1 else "s"]


## The vow limit in words: "N points", or "no limit" once it holds every vow at its highest degree.
static func cap_text(acc: Dictionary) -> String:
	return "no limit" if Vows.no_limit(acc) else "%d points" % roundi(Vows.perk(acc, "vowCap"))


## vowRankName(r): the rank r's title.
static func rank_name(r: int) -> String:
	var realms: Array = _c().realms
	if r >= 1 and r - 1 < realms.size():
		return str((realms[r - 1] as Dictionary)["name"])
	return "rank %d" % r


## The vow tags the Courtyard shows on its one line before "+n more".
const COURT_TAGS: int = 3


## The chips under the Courtyard's trial: Vows (with the vows sworn, asleep or not) and the Ascent.
static func court(l: Lobby, col: Container, tags_col: Container = null) -> void:
	if l.account.is_empty():
		return
	var acc: Dictionary = l.account
	var r: HFlowContainer = l.flow(col)
	# In a heading's row (the Courtyard's Trial): the chips take the row's room, at its right.
	if col is HBoxContainer:
		r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		r.alignment = FlowContainer.ALIGNMENT_END
	if Vows.perk(acc, "vows") == 0.0:
		l.button(r, "誓 Vows: reach " + rank_name(Ranks.opens_at("vows") + 1), open_vows.bind(l), false)
	else:
		var on: Dictionary = Vows.sworn(acc, HeroBuild.build(acc, l.hero))
		var p: float = Vows.sum(on)
		l.button(r, "誓 Vows · %d pts · %s" % [roundi(p), pct(AccountNum.f(Vows.bonus(p, true)[0]))],
				open_vows.bind(l), false)
	var best: float = _asc_best(acc, l.stage)
	if Ranks.ascent_open(acc, l.stage):
		l.button(r, "登 Ascent · " + ("best floor %d" % roundi(best) if best > 0.0 else "no climb yet"),
				open_ascent.bind(l), false)
	else:
		l.button(r, "登 Ascent: reach " + rank_name(Ranks.ascent_rank(l.stage) + 1), open_ascent.bind(l), false)
	for c: Node in r.get_children():
		(c as Button).theme_type_variation = "ChipButton"
	# w8.css vow-chip: lit in the vow colour while points are sworn, dimmed while Vows are locked.
	var chip: Button = r.get_child(0) as Button
	if Vows.perk(acc, "vows") == 0.0:
		chip.modulate = Color(1, 1, 1, 0.75)
	elif Vows.sum(Vows.sworn(acc, HeroBuild.build(acc, l.hero))) > 0.0:
		chip.theme_type_variation = "VowChipButton"
	if Vows.perk(acc, "vows") != 0.0:
		var on2: Dictionary = Vows.sworn(acc, HeroBuild.build(acc, l.hero))
		if not on2.is_empty():
			# vow-mini: one small tag per sworn vow, faded (with a fainter edge) while the trial's master never fell.
			var sleep: bool = Vows.sleeps(acc, l.stage)
			var tags: HFlowContainer = l.flow(tags_col if tags_col != null else col)
			# On the Courtyard the tags keep to one line: the first COURT_TAGS, then "+n more" (all named in its tip).
			var shown: int = 0
			var rest: PackedStringArray = PackedStringArray()
			for v: Variant in _c().vow_defs:
				var def: Dictionary = v
				var id: String = def["id"]
				if on2.has(id) and tags_col != null and shown >= COURT_TAGS:
					rest.append("%s %s" % [def["name"], ROMAN[int(AccountNum.f(on2[id]))]])
				elif on2.has(id):
					shown += 1
					var pc: PanelContainer = PanelContainer.new()
					pc.theme_type_variation = "VowMiniSleep" if sleep else "VowMini"
					if sleep:
						pc.modulate = Color(1, 1, 1, 0.5)
					tags.add_child(pc)
					l.label(pc, "%s %s %s" % [def["glyph"], def["name"], ROMAN[int(AccountNum.f(on2[id]))]], 12,
							GameTheme.color("vow_mini"))
			if not rest.is_empty():
				var more: Label = l.label(tags, "+%d more" % rest.size(), 12, GameTheme.color("vow_mini"))
				more.tooltip_text = ", ".join(rest)
				more.mouse_filter = Control.MOUSE_FILTER_STOP
			if sleep:
				l.label(tags, "Vows sleep until this master has fallen once", 12, Lobby.DIM)


static func _asc_best(acc: Dictionary, stage: int) -> float:
	var rec: Dictionary = acc.get("ascent", {})
	return AccountNum.or0(AccountNum.item(rec.get("best", []) as Array, stage))


## vowDialog.
static func open_vows(l: Lobby) -> void:
	var acc: Dictionary = l.account
	var cap: float = Vows.perk(acc, "vowCap")
	var q: Dictionary = HeroBuild.build(acc, l.hero)
	var on: Dictionary = (acc["vows"] as Dictionary)["on"]
	var in_force: Dictionary = Vows.sworn(acc, q)
	var p: float = Vows.sum(in_force)
	var total: float = Vows.sum(Vows.saved(acc))
	var open: bool = Vows.perk(acc, "vows") != 0.0
	var head: String
	if open:
		var of: String = ("%s · no limit" % points_text(p)) if Vows.no_limit(acc) else "%d of %d points" % [roundi(p), roundi(cap)]
		head = "%s · %s\nIf the master does not fall: only the loot bonus (%s)." % [of,
				bonus_text(p, true), pct(AccountNum.f(Vows.bonus(p, false)[3]))]
		if Vows.sleeps(acc, l.stage):
			head += "\nVows sleep in %s until its master has fallen once." % TestAccount.stage_name(l.stage)
	else:
		head = "Vows open at %s. Earn Renown to reach it." % rank_line(Ranks.opens_at("vows"))
	l.open_dialog("Courtyard", "Vows", head, [["Done", null, "primary"]])
	if not open:
		return
	var x: VBoxContainer = l.dialog_extra
	# vow-tools: "Clear all" on the right, then one boxed row per vow (vow-row: sworn rows in the vow colour, locked
	# ones dimmed), its glyph, name, pips, the - and + steppers (vow-step, 34 px) and its points, then its degrees
	# indented under it with the current one lit (vow-degs li.cur) and why it is locked (vow-why).
	var tools: HBoxContainer = l.row(x)
	tools.alignment = BoxContainer.ALIGNMENT_END
	l.role(l.button(tools, "Clear all", clear_vows.bind(l), true, total == 0.0), "ghost")
	var vow: Color = GameTheme.color("vow")
	for v: Variant in _c().vow_defs:
		var def: Dictionary = v
		var id: String = def["id"]
		var pts: Array = def["pts"]
		var locked: bool = not Vows.is_open(acc, id)
		var free: bool = not Vows.allowed(id, q)
		var d: int = 0 if locked else int(AccountNum.or0(on.get(id, null)))
		var next_cost: float = (AccountNum.f(pts[d]) - Vows.pts_of(id, float(d))) if d < pts.size() else 0.0
		var can_up: bool = not locked and not free and d < pts.size() and total + next_cost <= cap
		var box: PanelContainer = PanelContainer.new()
		box.theme_type_variation = "VowRowSworn" if d > 0 else "VowRow"
		box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if locked or free:
			box.modulate = Color(1, 1, 1, 0.55)
		x.add_child(box)
		var col: VBoxContainer = VBoxContainer.new()
		col.add_theme_constant_override("separation", 3)
		box.add_child(col)
		var r: HBoxContainer = l.row(col)
		var g: Label = l.label(r, str(def["glyph"]), 20, vow)
		g.custom_minimum_size.x = GLYPH_W
		g.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		g.add_theme_font_override("font", GameTheme.font("heading"))
		var nm: Label = l.label(r, str(def["full"]), 15, Lobby.TEXT)
		nm.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		nm.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		var pips: String = ""
		for i: int in pts.size():
			pips += "●" if i < d else "○"
		l.label(r, pips, 12, vow).tooltip_text = "Degree %d of %d" % [d, pts.size()]
		var down: Button = l.role(l.button(r, "−", step_vow.bind(l, id, -1.0), true, locked or d == 0), "ghost")
		down.tooltip_text = "Lower " + str(def["name"])
		var up: Button = l.button(r, "+", step_vow.bind(l, id, 1.0), true, not can_up)
		up.tooltip_text = "Raise " + str(def["name"])
		for b: Button in [down, up]:
			b.custom_minimum_size = Vector2(STEP, STEP)
			b.add_theme_font_size_override("font_size", 18)
		var n: Label = l.label(r, "%d" % roundi(Vows.pts_of(id, float(d))), 16, GameTheme.color("vow_text"))
		n.custom_minimum_size.x = 22
		n.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		n.tooltip_text = "points"
		var degs: Array = def["deg"]
		for i: int in degs.size():
			var dr: HBoxContainer = l.row(col, 4)
			var pad: Control = Control.new()
			pad.custom_minimum_size.x = GLYPH_W + 2
			dr.add_child(pad)
			var rn: Label = l.label(dr, ROMAN[i + 1], 13, vow)
			rn.custom_minimum_size.x = 22
			var cur: bool = i + 1 == d
			var t: Label = l.label(dr, "%s  (%d pt%s)" % [degs[i], roundi(AccountNum.f(pts[i])), "s" if AccountNum.f(pts[i]) > 1.0 else ""],
					13, GameTheme.color("vow_cur") if cur else Lobby.DIM)
			t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			t.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		if locked:
			l.para(col, "Opens at " + rank_line(Vows.open_rank(id)), 12, Lobby.DIM)
		elif free:
			l.para(col, "This wanderer has no revive or ward to give up", 12, Lobby.DIM)
		elif d > 0 and not in_force.has(id):
			l.para(col, "Over the vow limit: not in force for this wanderer", 12, Lobby.DIM)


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


## One line per trial: open, or the rank that opens its Ascent (a trial must be open itself to be climbed).
static func ascent_maps(acc: Dictionary) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for s: int in TestAccount.stages().size():
		out.append("%s  %s" % [TestAccount.stage_name(s), "open" if Ranks.ascent_open(acc, s)
				else "opens at " + rank_line(Ranks.ascent_rank(s))])
	return out


## hallActs.ascInfo.
static func open_ascent(l: Lobby) -> void:
	var acc: Dictionary = l.account
	var open: bool = Ranks.ascent_open(acc, l.stage)
	var best: float = _asc_best(acc, l.stage)
	var text: String = ("When a trial’s master falls you may bank the trial, or ascend." if open
			else "Reach %s to open it in %s." % [ascent_rank(l.stage), TestAccount.stage_name(l.stage)])
	text += "\n\nEach floor is a 50 s wave and a guardian: Gate Wardens, a Duel of Echoes, or the echo of a master. Foes grow stronger every floor."
	text += "\n\nEvery floor cleared adds a share of the trial’s reward to a purse. Descend at a rest and keep it all; fall, and you keep the trial and half the purse. Items, shards and stones found are always kept."
	text += "\n\nBest for %s: %s" % [TestAccount.stage_name(l.stage), ("floor %d" % roundi(best)) if best > 0.0 else "none yet"]
	text += "\n\nThe Ascent opens one trial at a time:\n" + "\n".join(ascent_maps(acc))
	l.open_dialog("Endless mode", "The Ascent", text, [["Close", null, "primary"]])
