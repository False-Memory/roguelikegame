class_name LobbyBooks
extends RefCounted
## The lobby's reading pages: the Library (hall.js hallLibrary, hallLibCard, hallUnionHtml, hallManuals), the
## Bounties (hallBounties, hallClaim, hallClaimBonus), the Records (hallRecords) and the Ranks (ranks.js rankPage).

const LIB_TABS: Array = [["weapon", "Weapons"], ["passive", "Passives"], ["inscription", "Inscriptions"], ["union", "Unions"],
	["manual", "Manuals"]]
## The Library's glyphs (hall.js hallLibCard's .glyph).
const LIB_ICON: float = 44.0
## The bounty cards' glyphs (style.css #hall .bounty .glyph.lg: 52 px).
const BOUNTY_ICON: float = 52.0


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _seen(acc: Dictionary, key: String) -> bool:
	return AccountNum.truthy(AccountNum.meta_obj(acc.get("seen", null)).get(key, null))


static func _head(l: Lobby, body: VBoxContainer, kicker: String, title: String) -> bool:
	l.page_head(body, kicker, title)
	if l.account.is_empty():
		l.para(body, "No account is open.")
		return false
	return true


# ---------------------------------------------------------------- Library

static func library(l: Lobby, body: VBoxContainer) -> void:
	if not _head(l, body, "Codex of the martial arts", "Scripture Hall"):
		return
	var acc: Dictionary = l.account
	var arts: Dictionary = FightData.shared().arts
	var unions: Array[Dictionary] = codex_unions()
	var known: int = 0
	for id: Variant in arts:
		if _seen(acc, str(id)):
			known += 1
	for u: Dictionary in unions:
		if _seen(acc, "fus:" + str(u.get("id", ""))):
			known += 1
	var tabs: HFlowContainer = l.flow(body, 6)
	for t: Variant in LIB_TABS:
		var id: String = (t as Array)[0]
		var b: Button = l.button(tabs, "%s  %s" % [(t as Array)[1], _count(acc, id)], func() -> void: set_tab(l, id))
		b.toggle_mode = true
		b.set_pressed_no_signal(l.lib_tab == id)
	var total: Label = l.label(tabs, "   Discovered %d / %d" % [known, arts.size() + unions.size()], 15, Lobby.GOLD)
	total.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	# The two scrollers share the space below the filters. Selecting a button
	# replaces only the reader's children, leaving the list and its focus intact.
	var split: HBoxContainer = l.row(body, 14)
	split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var list: VBoxContainer = _pane(l, split, 0.43)
	var reader: VBoxContainer = _pane(l, split, 0.57)
	var entries: Array[Entry] = []
	match l.lib_tab:
		"union":
			for u: Dictionary in unions:
				entries.append(_union(l, u))
		"manual":
			_manuals(l, entries)
		_:
			for id: Variant in arts:
				var a: Dictionary = arts[id]
				if str(a.get("kind", "")) == l.lib_tab:
					entries.append(_card(l, a))
	if entries.is_empty():
		return
	var selected: Entry = entries[0]
	for entry: Entry in entries:
		if entry.id == l.lib_open or (l.lib_open == "" and selected.look == "locked" and entry.look != "locked"):
			selected = entry
		var brief: String = entry.brief if entry.brief != "" else entry.tag
		var b: Button = l.button(list, entry.title + "   [" + brief + "]", func() -> void: _read(l, list, reader, entry))
		b.toggle_mode = true
		b.set_meta("library_id", entry.id)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.clip_text = true
		b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		b.custom_minimum_size.y = 60.0
		b.add_theme_constant_override("h_separation", 12)
		l.with_art(b, GlyphIcon.make(entry.art, LIB_ICON, entry.look), false)
		if entry.look == "locked":
			l.tint(b, Lobby.DIM)
		else:
			l.tint(b, GlyphIcon.parse_color(entry.art.get("color"), Lobby.GOLD).lerp(Color.WHITE, 0.5))
	_read(l, list, reader, selected)
	# A saved selection can be far down the list when the Library reopens.
	list.sort_children.connect(func() -> void:
		for b: Button in list.get_children():
			if b.button_pressed:
				(list.get_parent() as ScrollContainer).ensure_control_visible.call_deferred(b)
				break
	, CONNECT_ONE_SHOT)


class Entry:
	var art: Dictionary
	var id: String
	var look: String
	var title: String
	var brief: String
	var tag: String
	var description: String
	var note: String
	var progress: float = -1.0

	func _init(a: Dictionary) -> void:
		art = a
		id = str(a.get("id", ""))


static func _pane(l: Lobby, split: HBoxContainer, ratio: float) -> VBoxContainer:
	var frame: VBoxContainer = l.panel(split)
	(frame.get_parent() as Control).size_flags_stretch_ratio = ratio
	var scroll: ScrollContainer = ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	frame.add_child(scroll)
	var col: VBoxContainer = VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 8)
	scroll.add_child(col)
	return col


static func _read(l: Lobby, list: VBoxContainer, reader: VBoxContainer, entry: Entry) -> void:
	l.lib_open = entry.id
	for b: Button in list.get_children():
		b.set_pressed_no_signal(str(b.get_meta("library_id")) == entry.id)
	for child: Node in reader.get_children():
		child.free()
	(reader.get_parent() as ScrollContainer).scroll_vertical = 0
	var heading: VBoxContainer = l.glyph_row(reader, entry.art, 72.0, entry.look)
	l.para(heading, entry.title, 25, Lobby.GOLD)
	l.para(heading, entry.tag, 14, Lobby.DIM)
	l.rule(reader, false)
	l.para(reader, entry.description, 17)
	if entry.progress >= 0.0:
		l.bar(reader, entry.progress, 240.0, Lobby.GOOD if entry.progress == 1.0 else Lobby.GOLD)
	if entry.note != "":
		l.para(reader, entry.note, 15, Lobby.GOOD)
	if entry.look == "locked" or l.lib_tab == "manual" or l.lib_tab == "union":
		return
	var levels: Array = entry.art.get("levels", [])
	if not levels.is_empty():
		l.rule(reader, false)
		l.kicker(reader, "Level progression")
		for i: int in levels.size():
			l.para(reader, "  %d. %s" % [i + 1, levels[i]], 15)
	if l.lib_tab == "passive":
		var cat: PackedStringArray = PackedStringArray()
		for w: Dictionary in FightData.shared().arts.values():
			if w.get("awaken", null) is Dictionary and str((w["awaken"] as Dictionary).get("needs", "")) == entry.id:
				cat.append(str(w.get("name", "")))
		if not cat.is_empty():
			l.para(reader, "Awakens " + ", ".join(cat), 15, Lobby.GOOD)


## The unions a run can forge (Armory.union_list): with the wider arsenal on, the ones any hero may forge and the wider
## arsenal's, not the retired hero unions.
static func codex_unions() -> Array[Dictionary]:
	var d: FightData = FightData.shared()
	if AccountNum.f(d.rules.get("wide_arsenal", 0.0)) == 0.0:
		return d.unions
	var out: Array[Dictionary] = []
	for u: Dictionary in d.unions:
		if not u.has("hero"):
			out.append(u)
	out.append_array(d.wide_unions)
	return out


static func _count(acc: Dictionary, tab: String) -> String:
	var n: int = 0
	var of: int = 0
	match tab:
		"union":
			for u: Dictionary in codex_unions():
				of += 1
				if _seen(acc, "fus:" + str(u.get("id", ""))):
					n += 1
		"manual":
			for id: String in _c().manual_ids:
				of += 1
				if AccountProgress.learned(acc, id):
					n += 1
		_:
			var arts: Dictionary = FightData.shared().arts
			for id: Variant in arts:
				if str((arts[id] as Dictionary).get("kind", "")) == tab:
					of += 1
					if _seen(acc, str(id)):
						n += 1
	return "%d / %d" % [n, of]


static func set_tab(l: Lobby, id: String) -> void:
	l.lib_tab = id
	l.lib_open = ""
	l.refresh()


## arts.js artUnlocked / artUnlockText for an art of a hero's arsenal: "" when it is open (or no hero's).
static func _lock(l: Lobby, a: Dictionary) -> String:
	if not a.has("hero"):
		return ""
	var hero: int = int(AccountNum.f(a["hero"]))
	for rv: Variant in AccountArsenal.rows(hero):
		var r: Dictionary = rv
		if str(r["id"]) == str(a.get("id", "")):
			return "" if AccountArsenal.unlocked(l.account, r, l.stored()) else LobbyText.unlock_text(r).replace("Hero", "hero")
	return ""


static func _owner(a: Dictionary) -> String:
	if not a.has("hero"):
		return ""
	var i: int = int(AccountNum.f(a["hero"]))
	return TestAccount.hero_name(i) if i >= 0 and i < TestAccount.heroes().size() else ""


## hall.js hallLibCard: a seen art opens to its levels; an unseen one shows a hint.
static func _card(l: Lobby, a: Dictionary) -> Entry:
	var acc: Dictionary = l.account
	var id: String = str(a.get("id", ""))
	var seen: bool = _seen(acc, id)
	var owner: String = _owner(a)
	var sig: bool = a.get("signature", false) == true
	var manual: bool = a.get("manual", false) == true
	var hint: String = "Offered among the arts during runs."
	if manual:
		hint = "A secret manual: collect %s pages to learn it." % LobbyText.num(_c().pages_per_manual)
	elif sig and owner != "":
		hint = "Revealed in %s’s first run." % owner
	elif owner != "":
		hint = "Only %s can learn this art." % owner
	var lock: String = _lock(l, a)
	if lock != "" and not seen:
		hint = "Only %s can learn this art · unlocks at %s." % [owner, lock]
	var tags: PackedStringArray = PackedStringArray()
	if sig:
		tags.append("Signature")
	if owner != "":
		tags.append(owner + " only")
	if manual:
		tags.append("Manual")
	if lock != "":
		tags.append("Locked")
	if seen:
		tags.append("max " + JsNum.num_text(AccountNum.f(a.get("max", 0.0))))
	var e: Entry = Entry.new(a)
	e.title = str(a.get("name", "")) if seen else "Undiscovered"
	e.brief = owner if owner != "" else ("Manual" if manual else "")
	e.tag = " · ".join(tags) if not tags.is_empty() else str(a.get("kind", "")).capitalize()
	e.description = str(a.get("desc", "")) if seen else hint
	if seen and lock != "":
		e.description += "\nLocked · unlocks at " + lock
	if seen:
		e.note = LobbyHeroes._awaken_line(acc, a).strip_edges()
	e.look = "locked" if not seen else ("awake" if _seen(acc, "awk:" + id) else "")
	return e


## hall.js hallUnionHtml.
static func _union(l: Lobby, f: Dictionary) -> Entry:
	var e: Entry = Entry.new(f)
	var seen: bool = _seen(l.account, "fus:" + e.id)
	var parts: PackedStringArray = PackedStringArray()
	for n: Variant in f.get("needs", []):
		parts.append(LobbyText.art_name(str(n)))
	var owner: String = _owner(f)
	e.title = str(f.get("name", "")) if seen else "Unknown union"
	e.tag = "Union · %s only" % owner if owner != "" else "Union"
	e.description = str(f.get("desc", "")) if seen else "Awaken both weapons in one run to forge it."
	e.brief = " + ".join(parts)
	e.note = e.brief + " · both awakened"
	var lock: String = _lock(l, f)
	if lock != "":
		e.note += "\nSealed until " + lock
	e.look = "fused" if seen else "locked"
	return e


## hall.js hallManuals.
static func _manuals(l: Lobby, entries: Array[Entry]) -> void:
	var acc: Dictionary = l.account
	var per: float = _c().pages_per_manual
	var pages: Dictionary = AccountNum.meta_obj(acc.get("pages", null))
	for id: String in _c().manual_ids:
		var a: Dictionary = LobbyText.art(id)
		var n: float = JsNum.math_min(per, AccountNum.or0(pages.get(id, null)))
		var done: bool = AccountProgress.learned(acc, id)
		var e: Entry = Entry.new(a)
		e.title = str(a.get("name", "")) if n > 0.0 else "Unknown manual"
		e.tag = "Learned · offered in runs" if done else "%s / %s pages" % [LobbyText.num(n), LobbyText.num(per)]
		e.description = str(a.get("desc", "")) if n > 0.0 else "Pages drop from elite chests, events, masters and, very rarely, any foe."
		e.note = "Collect %s pages of a secret manual to add its art to your level-up choices." % LobbyText.num(per)
		e.progress = n / per
		e.look = "locked" if n <= 0.0 else ""
		entries.append(e)


# ---------------------------------------------------------------- Bounties

## The day's list as the page shows it (dealt by Lobby.open_page through daily_rollover; {} when it is another day's).
static func _today(l: Lobby) -> Dictionary:
	var d: Variant = l.account.get("daily", null)
	var day: String = l.main.account_ctx().day if l.main != null else ""
	if d is Dictionary and AccountNum.same(AccountNum.at(d, "day"), day):
		return d
	return {}


static func bounties(l: Lobby, body: VBoxContainer) -> void:
	var now: Dictionary = Time.get_time_dict_from_system()
	var hour: int = now["hour"]
	var minute: int = now["minute"]
	var left: int = 24 * 60 - hour * 60 - minute
	@warning_ignore("integer_division")
	var hours: int = left / 60
	if not _head(l, body, "New contracts every day · renew in %dh %dm" % [hours, left % 60], "Bounties"):
		return
	var d: Dictionary = _today(l)
	if d.is_empty():
		l.para(body, "Today's contracts are dealt when the game knows the day.", 14, Lobby.DIM)
		return
	var pay: Dictionary = _c().bounty_reward
	var reward: String = "◆ %s Jade · ◇ %s Spirit Stones\n%s hero shards" % [LobbyText.num(AccountContent.num(pay, "jade")),
			LobbyText.num(AccountContent.num(pay, "stones")), LobbyText.num(AccountContent.num(pay, "shards"))]
	var list: Array = d.get("list", [])
	var claimed: int = 0
	for k: int in list.size():
		var b: Dictionary = list[k]
		var n: float = Lobby._progress(d, b)
		var goal: float = AccountNum.f(b.get("goal", 0.0))
		var done: bool = n >= goal
		var is_claimed: bool = AccountNum.truthy(b.get("claimed", null))
		if is_claimed:
			claimed += 1
		# hall.js hallBounties: the contract's glyph (icons.json "bounties"), jade once done.
		var row: HBoxContainer = l.row(l.panel(body), 24)
		var ic: Dictionary = GlyphIcon.icons()
		var goals: VBoxContainer = VBoxContainer.new()
		goals.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(goals)
		var col: VBoxContainer = l.glyph_row(goals, {"glyph": str((ic.get("bounties", {}) as Dictionary).get(str(b.get("type", "")),
				ic.get("bounty_default", ""))), "color": "#86dfbd" if done else "#deb978"}, BOUNTY_ICON)
		l.label(col, LobbyText.bounty(b), 19, Lobby.GOOD if done else Lobby.TEXT)
		var shown: String = "%s / %s min" % [LobbyText.num(JsNum.math_floor(n / 60.0)), LobbyText.num(goal / 60.0)] \
				if str(b.get("type", "")) == "seconds" else "%s / %s" % [LobbyText.num(n), LobbyText.num(goal)]
		var progress: HBoxContainer = l.row(col, 12)
		var meter: VBoxContainer = VBoxContainer.new()
		meter.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		progress.add_child(meter)
		l.bar(meter, n / goal if goal > 0.0 else 0.0, 300.0, Lobby.GOOD if done else Lobby.GOLD)
		l.label(progress, shown, 15, Lobby.GOOD if done else Lobby.DIM)
		var payment: Label = l.label(row, reward, 15, Lobby.DIM)
		payment.custom_minimum_size.x = 240.0
		payment.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		_bounty_action(l, row, done, is_claimed, "Claim", func() -> void: claim(l, k))
	var all: bool = claimed == list.size()
	var bonus: bool = AccountNum.truthy(d.get("bonus", null))
	var bonus_row: HBoxContainer = l.row(l.panel(body), 24)
	var summary: VBoxContainer = VBoxContainer.new()
	summary.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bonus_row.add_child(summary)
	var bc: VBoxContainer = l.glyph_row(summary, GlyphIcon.icons().get("bounty_bonus", {}) as Dictionary, BOUNTY_ICON, "awake" if all and not bonus else "")
	l.label(bc, "Complete all three   ·   %d / %d claimed" % [claimed, list.size()], 19, Lobby.GOLD)
	l.para(bc, "An Epic or better piece of equipment and %s hero shards." % LobbyText.num(AccountContent.num(_c().actions, "bonus_shards")), 15)
	_bounty_action(l, bonus_row, all, bonus, "Claim reward", func() -> void: claim_bonus(l))
	l.para(body, "Progress counts across every run you play today, win or lose.", 15, Lobby.DIM)


## Reserve the same space before, during and after claiming so the next target stays put.
static func _bounty_action(l: Lobby, row: HBoxContainer, ready: bool, paid: bool, title: String, action: Callable) -> void:
	var cell: Control
	if ready and not paid:
		cell = l.role(l.button(row, title, action), "primary")
	else:
		var status: Label = l.label(row, "✓ Claimed" if paid else "In progress", 16, Lobby.GOOD if paid else Lobby.DIM)
		status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		status.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		cell = status
	cell.custom_minimum_size = Vector2(164.0, 44.0)
	cell.size_flags_vertical = Control.SIZE_SHRINK_CENTER


## hall.js hallClaimFailed: a claim on a page of another day, or of an unfinished bounty, is refused and says so.
static func _failed(l: Lobby, day: Variant) -> void:
	l.refresh()
	var d: Variant = l.account.get("daily", null)
	if not (d is Dictionary) or not AccountNum.same(AccountNum.at(d, "day"), day):
		l.flash("New contracts have arrived")
	else:
		l.flash("That bounty cannot be claimed yet")


static func claim(l: Lobby, k: int) -> void:
	var day: Variant = AccountNum.at(l.account.get("daily", null), "day")
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.claim_bounty(a, c, k))
	l.say("claim" if r.ok else "error")
	if not r.ok:
		_failed(l, day)
		return
	var pay: Dictionary = _c().bounty_reward
	l.flash("+%s Jade · +%s Spirit Stones · +%s %s shards" % [LobbyText.num(AccountContent.num(pay, "jade")),
			LobbyText.num(AccountContent.num(pay, "stones")), LobbyText.num(AccountContent.num(pay, "shards")),
			TestAccount.hero_name(int(AccountNum.f(r.value)))])


static func claim_bonus(l: Lobby) -> void:
	var day: Variant = AccountNum.at(l.account.get("daily", null), "day")
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.claim_bonus(a, c))
	l.say("claim" if r.ok else "error")
	if not r.ok:
		_failed(l, day)
		return
	var got: Dictionary = r.value
	var it: Dictionary = got["item"]
	var stored: bool = got.get("stored", true) != false
	var rar: Dictionary = _c().rarities[clampi(int(AccountNum.f(it.get("rarity", 0.0))), 0, _c().rarities.size() - 1)]
	var s: Dictionary = _c().slot_by_id.get(it.get("slot", ""), {})
	var id: float = AccountNum.f(it.get("id", 0.0))
	var actions: Array = []
	if stored:
		actions.append(["View in the armory", func() -> void:
				l.open_page("armory")
				LobbyArmory.open_item(l, id), "primary"])
	actions.append(["Close", null, "ghost"])
	l.open_dialog("All bounties complete", "The sect’s reward", "%s\n%s %s · Tier %s%s\n+%s %s shards" % [it.get("name", ""), rar["name"],
			s.get("name", ""), LobbyText.num(AccountNum.f(it.get("tier", 1.0))), "" if stored else " · your bag was full, so it was salvaged",
			LobbyText.num(AccountContent.num(_c().actions, "bonus_shards")), TestAccount.hero_name(int(AccountNum.f(got["hero"])))], actions)


# ---------------------------------------------------------------- Records

static func records(l: Lobby, body: VBoxContainer) -> void:
	if not _head(l, body, "Path of cultivation", "Chronicles"):
		return
	var acc: Dictionary = l.account
	var rank: int = AccountProgress.rank_index(acc)
	var realms: Array = _c().realms
	var fame: float = AccountNum.f(acc.get("fame", 0.0))
	var cols: HBoxContainer = l.row(body, 12)
	var progress: VBoxContainer = VBoxContainer.new()
	progress.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	progress.add_theme_constant_override("separation", 12)
	cols.add_child(progress)
	var left: VBoxContainer = l.panel(progress, "Ranks · " + LobbyText.realm_name(rank))
	if rank + 1 < realms.size():
		var next: Dictionary = realms[rank + 1]
		var prev: float = AccountContent.num(realms[rank] as Dictionary, "need")
		l.para(left, "%s / %s Renown to %s" % [LobbyText.num(fame), LobbyText.num(AccountContent.num(next, "need")), next["name"]], 14, Lobby.DIM)
		l.bar(left, (fame - prev) / (AccountContent.num(next, "need") - prev))
	else:
		l.para(left, "The highest rank of the sect is yours.", 14, Lobby.DIM)
	for k: int in realms.size():
		if absi(k - rank) > 2:
			continue
		var r: Dictionary = realms[k]
		var tone: Color = Lobby.GOOD if k < rank else (Lobby.GOLD if k == rank else Lobby.DIM)
		var heading: HBoxContainer = l.row(left)
		l.para(heading, "%s  %s" % ["✓" if k <= rank else "◇", r["name"]], 16, tone).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.label(heading, "%s Renown" % LobbyText.num(AccountContent.num(r, "need")), 15, tone)
		if str(r.get("reward", "")) != "":
			l.para(left, str(r["reward"]), 15, Lobby.TEXT if k == rank else Lobby.DIM)
	l.role(l.button(left, "All %d ranks →" % realms.size(), func() -> void: l.open_page("ranks")), "ghost")
	l.para(left, "Renown: 1 per foe, 5 per elite, 50 per master defeated.", 13, Lobby.DIM)
	var right: VBoxContainer = VBoxContainer.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right.add_theme_constant_override("separation", 12)
	cols.add_child(right)
	var life: VBoxContainer = l.panel(right, "Lifetime")
	var t: Dictionary = AccountNum.meta_obj(acc.get("totals", null))
	var cells: Array = [["Renown", LobbyText.num(fame)], ["Runs", LobbyText.num(AccountNum.or0(t.get("runs", null)))],
		["Victories", LobbyText.num(AccountNum.or0(acc.get("wins", null)))], ["Best time", LobbyText.clock(AccountNum.or0(acc.get("best", null)))],
		["Foes defeated", LobbyText.num(AccountNum.or0(t.get("kills", null)))], ["Elites", LobbyText.num(AccountNum.or0(t.get("elites", null)))],
		["Masters slain", LobbyText.num(AccountNum.or0(t.get("bosses", null)))], ["Gear found", LobbyText.num(AccountNum.or0(t.get("items", null)))]]
	var grid: GridContainer = GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 8)
	life.add_child(grid)
	for c: Variant in cells:
		l.label(grid, str((c as Array)[0]), 15, Lobby.DIM).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.label(grid, str((c as Array)[1]), 17).horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var trials: VBoxContainer = l.panel(right, "Trials and tribulations")
	var perils: Array = acc.get("peril", [])
	for k: int in TestAccount.stages().size():
		var open: bool = AccountProgress.stage_unlocked(acc, k)
		var best: float = AccountNum.or0(AccountNum.item(perils, k))
		var state: String = ("Tribulation %s open" % LobbyText.num(best) if best > 0.0 else "Master undefeated") if open else "Locked"
		var trial: HBoxContainer = l.row(trials)
		l.para(trial, TestAccount.stage_name(k), 16, Lobby.TEXT if open else Lobby.DIM).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.label(trial, state, 15, Lobby.GOOD if open else Lobby.DIM)
		var hint: String = LobbyText.stage_lock(acc, k, true)
		l.para(trials, TestAccount.stage_info(k) if open else "Opens when you " + hint.left(1).to_lower() + hint.substr(1), 15, Lobby.DIM)
	l.para(trials, "Defeat a trial’s master to open its next tribulation: tougher foes, better gear, more Jade.", 13, Lobby.DIM)
	_vow_records(l, progress)
	_ascent_records(l, right)
	if l.main != null and l.main.store != null and not l.main.store.writable:
		l.para(right, "Saving is unavailable: progress lasts only for this session.", 14, Lobby.BAD)


## vows.js hallExt.records: the highest points with which each master fell, and the seals of each vow.
static func _vow_records(l: Lobby, parent: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var a: Dictionary = AccountNum.meta_obj(acc.get("vows", null))
	var best: Array = a.get("best", []) if a.get("best", null) is Array else []
	var any: bool = false
	for v: Variant in best:
		any = any or AccountNum.truthy(v)
	if Vows.perk(acc, "vows") == 0.0 and not any:
		return
	var col: VBoxContainer = l.panel(parent, "Vows")
	l.label(col, "Highest points with which each master fell", 13, Lobby.DIM)
	var bests: PackedStringArray = PackedStringArray()
	for k: int in TestAccount.stages().size():
		bests.append("%s %s" % [TestAccount.stage_name(k), LobbyText.num(AccountNum.or0(AccountNum.item(best, k)))])
	l.para(col, "\n".join(bests), 15)
	l.label(col, "Seals", 13, Lobby.DIM)
	var seals: Dictionary = AccountNum.meta_obj(a.get("seals", null))
	var marks: PackedStringArray = PackedStringArray()
	for v: Variant in _c().vow_defs:
		var def: Dictionary = v
		var s: int = int(AccountNum.or0(seals.get(def["id"], null)))
		marks.append("%s %s %s" % [def["glyph"], def["name"], FightText.pips(s, (def["pts"] as Array).size())])
	l.para(col, "\n".join(marks), 15)


## ascent.js hallExt.records: the climbs, the floors, the best floor per trial and per wanderer.
static func _ascent_records(l: Lobby, parent: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var r: Dictionary = AccountNum.meta_obj(acc.get("ascent", null))
	var climbs: float = AccountNum.or0(r.get("climbs", null))
	var col: VBoxContainer = l.panel(parent, "Ascent")
	if not AccountNum.truthy(Ranks.perk(acc, "ascent")) and climbs == 0.0:
		l.para(col, "Opens at %s." % LobbyVows.ascent_rank(), 14, Lobby.DIM)
		return
	l.label(col, "%s climb%s · %s floors cleared" % [LobbyText.num(climbs), "" if climbs == 1.0 else "s",
			LobbyText.num(AccountNum.or0(r.get("floors", null)))], 14)
	var best: Array = r.get("best", []) if r.get("best", null) is Array else []
	var trials: PackedStringArray = PackedStringArray()
	for k: int in TestAccount.stages().size():
		var b: float = AccountNum.or0(AccountNum.item(best, k))
		var none: String = "—" if Ranks.ascent_open(acc, k) else "opens at " + LobbyVows.rank_line(Ranks.ascent_rank(k))
		trials.append("%s  %s" % [TestAccount.stage_name(k), "floor %d" % int(b) if b > 0.0 else none])
	l.para(col, "\n".join(trials), 14)
	var hero: Array = r.get("hero", []) if r.get("hero", null) is Array else []
	var hs: PackedStringArray = PackedStringArray()
	for i: int in TestAccount.heroes().size():
		var b: float = AccountNum.or0(AccountNum.item(hero, i))
		if b > 0.0:
			hs.append("%s  floor %d" % [TestAccount.hero_name(i), int(b)])
	if not hs.is_empty():
		l.label(col, "Best floor per wanderer", 13, Lobby.DIM)
		l.para(col, "\n".join(hs), 14)


# ---------------------------------------------------------------- Ranks

static func ranks(l: Lobby, body: VBoxContainer) -> void:
	if not _head(l, body, "Path of cultivation", "Renown"):
		return
	var acc: Dictionary = l.account
	var top: int = AccountProgress.rank_index(acc)
	var realms: Array = _c().realms
	var fame: float = AccountNum.f(acc.get("fame", 0.0))
	var rk: Dictionary = _c().ranks
	var echo_at: float = AccountContent.num(rk, "echo_at")
	var echo_step: float = AccountContent.num(rk, "echo_step")
	var echoes: float = Ranks.echoes(acc)
	# ranks.js rankProgress: toward the next rank, or the next Echo past the last.
	var have: float
	var need: float
	var to: String
	if top + 1 < realms.size():
		var lo: float = AccountContent.num(realms[top] as Dictionary, "need")
		need = AccountContent.num(realms[top + 1] as Dictionary, "need") - lo
		have = fame - lo
		to = str((realms[top + 1] as Dictionary)["name"])
	else:
		var base: float = echo_at + echoes * echo_step
		have = fame - base
		need = echo_step
		to = "Echo " + LobbyText.num(echoes + 1.0)
	var head: VBoxContainer = l.panel(body, "Rank %d · %s%s" % [top + 1, LobbyText.realm_name(top), " · Echo " + LobbyText.num(echoes) if echoes > 0.0 else ""])
	l.label(head, "%s / %s Renown to %s" % [LobbyText.num(have), LobbyText.num(need), to], 14, Lobby.DIM)
	l.bar(head, have / need if need > 0.0 else 1.0, 360.0)
	if top + 1 < realms.size():
		var next: Dictionary = realms[top + 1]
		l.para(head, "Next reward · %s" % next.get("reward", ""), 16, Lobby.GOOD)
	else:
		var pay: Dictionary = AccountNum.meta_obj(rk.get("echo_pay", null))
		l.para(head, "Echoes: every %s Renown past %s is an Echo: %s Jade, %s Spirit Stones and %s shards for the hero of that run." % [
				LobbyText.num(echo_step), LobbyText.num(echo_at), LobbyText.num(AccountNum.or0(pay.get("jade", null))),
				LobbyText.num(AccountNum.or0(pay.get("stones", null))), LobbyText.num(AccountNum.or0(pay.get("shards", null)))], 15)
	# Keep the next rewards near the top, with the history below them even at the Echo cap.
	var ladder: VBoxContainer = l.panel(body)
	_rank_row(l, ladder, "Rank", "Title", "Reward", "Renown", Lobby.GOLD)
	for k: int in range(top, realms.size()):
		var r: Dictionary = realms[k]
		l.rule(ladder, false)
		_rank_row(l, ladder, str(k + 1), str(r["name"]), str(r.get("reward", "")), LobbyText.num(AccountContent.num(r, "need")),
				Lobby.GOLD if k == top else (Lobby.TEXT if k == top + 1 else Lobby.DIM))
	if top > 0:
		var history: VBoxContainer = l.panel(body, "Earlier ranks reached")
		for k: int in range(top - 1, -1, -1):
			var r: Dictionary = realms[k]
			_rank_row(l, history, str(k + 1), str(r["name"]), str(r.get("reward", "")), LobbyText.num(AccountContent.num(r, "need")), Lobby.GOOD)


static func _rank_row(l: Lobby, parent: VBoxContainer, number: String, title: String, reward: String, renown: String, ink: Color) -> void:
	var row: HBoxContainer = l.row(parent, 14)
	l.label(row, number, 16, ink).custom_minimum_size.x = 56.0
	l.para(row, title, 16, ink).custom_minimum_size.x = 228.0
	l.para(row, reward, 15, ink).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var goal: Label = l.label(row, renown, 16, ink)
	goal.custom_minimum_size.x = 118.0
	goal.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
