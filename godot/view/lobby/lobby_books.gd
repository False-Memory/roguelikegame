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
	if not _head(l, body, "Codex of the martial arts", "Library"):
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
	l.label(body, "Discovered %d / %d" % [known, arts.size() + unions.size()], 16)
	var tabs: HFlowContainer = l.flow(body, 4)
	for t: Variant in LIB_TABS:
		var id: String = (t as Array)[0]
		var b: Button = l.button(tabs, "%s  %s" % [(t as Array)[1], _count(acc, id)], func() -> void: set_tab(l, id))
		b.toggle_mode = true
		b.set_pressed_no_signal(l.lib_tab == id)
	var col: VBoxContainer = l.panel(body)
	match l.lib_tab:
		"union":
			for u: Dictionary in unions:
				_union(l, col, u)
		"manual":
			_manuals(l, col)
		_:
			for id: Variant in arts:
				var a: Dictionary = arts[id]
				if str(a.get("kind", "")) == l.lib_tab:
					_card(l, col, a)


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


static func toggle_open(l: Lobby, id: String) -> void:
	l.lib_open = "" if l.lib_open == id else id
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
static func _card(l: Lobby, col: VBoxContainer, a: Dictionary) -> void:
	var acc: Dictionary = l.account
	var id: String = str(a.get("id", ""))
	var seen: bool = _seen(acc, id)
	var open: bool = seen and l.lib_open == id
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
	var text: String = "%s   [%s]\n%s" % [a.get("name", "") if seen else "Undiscovered",
			" · ".join(tags) if not tags.is_empty() else str(a.get("kind", "")), a.get("desc", "") if seen else hint]
	if seen and lock != "":
		text += "\nLocked · unlocks at " + lock
	if seen:
		text += LobbyHeroes._awaken_line(acc, a)
	if open:
		var k: int = 1
		for lv: Variant in a.get("levels", []):
			text += "\n  %d. %s" % [k, lv]
			k += 1
		if str(a.get("kind", "")) == "passive":
			var cat: PackedStringArray = PackedStringArray()
			for wid: Variant in FightData.shared().arts:
				var w: Dictionary = FightData.shared().arts[wid]
				if w.get("awaken", null) is Dictionary and str((w["awaken"] as Dictionary).get("needs", "")) == id:
					cat.append(str(w.get("name", "")))
			if not cat.is_empty():
				text += "\nAwakens " + ", ".join(cat)
	var b: Button = l.button(col, text, func() -> void: toggle_open(l, id), true, not seen)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	b.custom_minimum_size = Vector2(600.0, 0.0)
	# hall.js hallLibCard: the art's glyph in its ring, grey until discovered, ringed in gold once seen awakened.
	var awoke: bool = AccountNum.truthy(AccountNum.meta_obj(acc.get("seen", null)).get("awk:" + id, null))
	l.with_art(b, GlyphIcon.make(a, LIB_ICON, "locked" if not seen else ("awake" if awoke else "")), false)
	if seen:
		l.tint(b, Color.html(str(a.get("color", "#ffffff"))).lerp(Color.WHITE, 0.5))


## hall.js hallUnionHtml.
static func _union(l: Lobby, col: VBoxContainer, f: Dictionary) -> void:
	var acc: Dictionary = l.account
	var seen: bool = _seen(acc, "fus:" + str(f.get("id", "")))
	var parts: PackedStringArray = PackedStringArray()
	for n: Variant in f.get("needs", []):
		parts.append(LobbyText.art_name(str(n)))
	var owner: String = _owner(f)
	var text: String = "%s   [Union%s]\n%s\n%s · both awakened" % [f.get("name", "") if seen else "Unknown union",
			" · %s only" % owner if owner != "" else "", f.get("desc", "") if seen else "Awaken both weapons in one run to forge it.",
			" + ".join(parts)]
	var lock: String = _lock(l, f)
	if lock != "":
		text += "\nSealed until " + lock
	l.para(l.glyph_row(col, f, LIB_ICON, "fused" if seen else "locked"), text, 14, Color(0.92, 0.92, 0.9) if seen else Lobby.DIM)


## hall.js hallManuals.
static func _manuals(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var per: float = _c().pages_per_manual
	l.para(col, "Collect %s pages of a secret manual to add its art to your level-up choices." % LobbyText.num(per), 13, Lobby.DIM)
	var pages: Dictionary = AccountNum.meta_obj(acc.get("pages", null))
	for id: String in _c().manual_ids:
		var a: Dictionary = LobbyText.art(id)
		var n: float = JsNum.math_min(per, AccountNum.or0(pages.get(id, null)))
		var done: bool = AccountProgress.learned(acc, id)
		l.label(col, "Learned · offered in runs" if done else "%s / %s pages" % [LobbyText.num(n), LobbyText.num(per)], 13, Lobby.GOOD if done else Lobby.DIM)
		l.para(col, "%s %s — %s" % [a.get("glyph", ""), a.get("name", "") if n > 0.0 else "Unknown manual",
				a.get("desc", "") if n > 0.0 else "Pages drop from elite chests, events, masters and, very rarely, any foe."], 14,
				Color(0.92, 0.92, 0.9) if n > 0.0 else Lobby.DIM)
		l.bar(col, n / per, 240.0, Lobby.GOOD if done else Lobby.GOLD)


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
	var reward: String = "◆ %s Jade · ◇ %s Spirit Stones · %s hero shards" % [LobbyText.num(AccountContent.num(pay, "jade")),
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
		var ic: Dictionary = GlyphIcon.icons()
		var col: VBoxContainer = l.glyph_row(l.panel(body), {"glyph": str((ic.get("bounties", {}) as Dictionary).get(str(b.get("type", "")),
				ic.get("bounty_default", ""))), "color": "#86dfbd" if done else "#deb978"}, BOUNTY_ICON)
		l.label(col, LobbyText.bounty(b), 17, Lobby.GOOD if done else Color(0.92, 0.92, 0.9))
		l.bar(col, n / goal if goal > 0.0 else 0.0, 300.0, Lobby.GOOD if done else Lobby.GOLD)
		var shown: String = "%s / %s min" % [LobbyText.num(JsNum.math_floor(n / 60.0)), LobbyText.num(goal / 60.0)] \
				if str(b.get("type", "")) == "seconds" else "%s / %s" % [LobbyText.num(n), LobbyText.num(goal)]
		l.label(col, shown + "   ·   " + reward, 14, Lobby.DIM)
		if is_claimed:
			l.label(col, "✓ Claimed", 15, Lobby.GOOD)
		elif done:
			l.role(l.button(col, "Claim", func() -> void: claim(l, k)), "primary")
		else:
			l.label(col, "In progress", 15, Lobby.DIM)
	var all: bool = claimed == list.size()
	var bonus: bool = AccountNum.truthy(d.get("bonus", null))
	var bc: VBoxContainer = l.glyph_row(l.panel(body), GlyphIcon.icons().get("bounty_bonus", {}) as Dictionary, BOUNTY_ICON, "awake" if all and not bonus else "")
	l.label(bc, "Complete all three", 17, Color(1.0, 0.71, 0.29))
	l.para(bc, "An Epic or better piece of equipment and 5 hero shards.  (%d / %d claimed)" % [claimed, list.size()], 14)
	if bonus:
		l.label(bc, "✓ Claimed", 15, Lobby.GOOD)
	elif all:
		l.role(l.button(bc, "Claim reward", func() -> void: claim_bonus(l)), "primary")
	else:
		l.label(bc, "In progress", 15, Lobby.DIM)
	l.para(body, "Progress counts across every run you play today, win or lose.", 13, Lobby.DIM)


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
	l.open_dialog("All bounties complete", "The guild’s reward", "%s\n%s %s · Tier %s%s\n+%s %s shards" % [it.get("name", ""), rar["name"],
			s.get("name", ""), LobbyText.num(AccountNum.f(it.get("tier", 1.0))), "" if stored else " · your bag was full, so it was salvaged",
			LobbyText.num(AccountContent.num(_c().actions, "bonus_shards")), TestAccount.hero_name(int(AccountNum.f(got["hero"])))], actions)


# ---------------------------------------------------------------- Records

static func records(l: Lobby, body: VBoxContainer) -> void:
	if not _head(l, body, "Path of cultivation", "Records"):
		return
	var acc: Dictionary = l.account
	var rank: int = AccountProgress.rank_index(acc)
	var realms: Array = _c().realms
	var fame: float = AccountNum.f(acc.get("fame", 0.0))
	var cols: HBoxContainer = l.row(body, 12)
	var left: VBoxContainer = l.panel(cols, "Ranks · " + LobbyText.realm_name(rank))
	if rank + 1 < realms.size():
		var next: Dictionary = realms[rank + 1]
		var prev: float = AccountContent.num(realms[rank] as Dictionary, "need")
		l.label(left, "%s / %s Renown to %s" % [LobbyText.num(fame), LobbyText.num(AccountContent.num(next, "need")), next["name"]], 14, Lobby.DIM)
		l.bar(left, (fame - prev) / (AccountContent.num(next, "need") - prev))
	else:
		l.para(left, "The highest rank of the sect is yours.", 14, Lobby.DIM)
	for k: int in realms.size():
		if absi(k - rank) > 2:
			continue
		var r: Dictionary = realms[k]
		l.para(left, "%s  %s — %s   (%s Renown)" % ["✓" if k <= rank else "◇", r["name"], r.get("reward", ""), LobbyText.num(AccountContent.num(r, "need"))],
				14, Lobby.GOOD if k < rank else (Lobby.GOLD if k == rank else Lobby.DIM))
	l.role(l.button(left, "All %d ranks →" % realms.size(), func() -> void: l.open_page("ranks")), "ghost")
	l.para(left, "Renown: 1 per foe, 5 per elite, 50 per master defeated.", 13, Lobby.DIM)
	var right: VBoxContainer = VBoxContainer.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cols.add_child(right)
	var life: VBoxContainer = l.panel(right, "Lifetime")
	var t: Dictionary = AccountNum.meta_obj(acc.get("totals", null))
	var cells: Array = [["Renown", LobbyText.num(fame)], ["Runs", LobbyText.num(AccountNum.or0(t.get("runs", null)))],
		["Victories", LobbyText.num(AccountNum.or0(acc.get("wins", null)))], ["Best time", LobbyText.clock(AccountNum.or0(acc.get("best", null)))],
		["Foes defeated", LobbyText.num(AccountNum.or0(t.get("kills", null)))], ["Elites", LobbyText.num(AccountNum.or0(t.get("elites", null)))],
		["Masters slain", LobbyText.num(AccountNum.or0(t.get("bosses", null)))], ["Gear found", LobbyText.num(AccountNum.or0(t.get("items", null)))]]
	var grid: GridContainer = GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 18)
	life.add_child(grid)
	for c: Variant in cells:
		l.label(grid, str((c as Array)[0]), 14, Lobby.DIM)
		l.label(grid, str((c as Array)[1]), 16)
	var trials: VBoxContainer = l.panel(right, "Trials and tribulations")
	var perils: Array = acc.get("peril", [])
	for k: int in TestAccount.stages().size():
		var open: bool = AccountProgress.stage_unlocked(acc, k)
		var best: float = AccountNum.or0(AccountNum.item(perils, k))
		var state: String = ("Tribulation %s open" % LobbyText.num(best) if best > 0.0 else "Master undefeated") if open else "Locked"
		l.para(trials, "%s — %s\n%s" % [TestAccount.stage_name(k), state, TestAccount.stage_info(k) if open
				else "Opens when you " + LobbyText.stage_lock(acc, k, true).left(1).to_lower() + LobbyText.stage_lock(acc, k, true).substr(1)],
				14, Color(0.92, 0.92, 0.9) if open else Lobby.DIM)
	l.para(trials, "Defeat a trial’s master to open its next tribulation: tougher foes, better gear, more Jade.", 13, Lobby.DIM)
	_vow_records(l, right)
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
	l.para(col, "   ·   ".join(bests), 14)
	l.label(col, "Seals", 13, Lobby.DIM)
	var seals: Dictionary = AccountNum.meta_obj(a.get("seals", null))
	var marks: PackedStringArray = PackedStringArray()
	for v: Variant in _c().vow_defs:
		var def: Dictionary = v
		var s: int = int(AccountNum.or0(seals.get(def["id"], null)))
		marks.append("%s %s %s" % [def["glyph"], def["name"], FightText.pips(s, (def["pts"] as Array).size())])
	l.para(col, "   ".join(marks), 14)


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
	if not _head(l, body, "Path of cultivation", "Ranks"):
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
		l.para(head, "Next · %s  %s" % [next["name"], next.get("reward", "")], 15)
	else:
		var pay: Dictionary = AccountNum.meta_obj(rk.get("echo_pay", null))
		l.para(head, "Echoes: every %s Renown past %s is an Echo: %s Jade, %s Spirit Stones and %s shards for the hero of that run." % [
				LobbyText.num(echo_step), LobbyText.num(echo_at), LobbyText.num(AccountNum.or0(pay.get("jade", null))),
				LobbyText.num(AccountNum.or0(pay.get("stones", null))), LobbyText.num(AccountNum.or0(pay.get("shards", null)))], 15)
	var ladder: VBoxContainer = l.panel(body)
	var fold: int = maxi(0, top - 1)
	if fold > 0:
		l.label(ladder, "%d earlier ranks reached" % fold, 14, Lobby.DIM)
	for k: int in range(fold, realms.size()):
		var r: Dictionary = realms[k]
		var mark: String = "✓" if k <= top else str(k + 1)
		l.para(ladder, "%s  %s — %s   (%s)" % [mark, r["name"], r.get("reward", ""), LobbyText.num(AccountContent.num(r, "need"))], 14,
				Lobby.GOOD if k < top else (Lobby.GOLD if k == top else (Color(0.9, 0.9, 0.88) if k == top + 1 else Lobby.DIM)))
