class_name Lobby
extends CanvasLayer
## The Sect Hall (the JavaScript game's hall.js and the page halves of ranks.js and saves.js) with plain Controls:
## a top bar (Jade, Spirit Stones, the chosen hero's shards, the rank, the nav with its badges), nine pages and one
## dialog. Every button that changes the account calls a named action (AccountActions) through GameMain.account_action,
## which writes the save through the store as the JavaScript game writes it; the lobby itself only reads the
## account. Pages are built again after every change (hall.js hallRefresh does the same).
##
## Keys: 1 to 9 open the pages, Q and E (or Page Up and Page Down) the previous and next page, Esc closes the dialog
## or the open item. The Courtyard keeps the start menu's keys: Left/Right hero, Up/Down stage, - and + (or [ and ])
## Tribulation, Enter or Space Begin. On the other pages Tab and the arrows move between buttons and Enter or Space
## presses one (Godot's own focus). The mouse works everywhere.

signal start_pressed

const MAX_PERIL: int = 10
const PAGES: Array[String] = ["court", "heroes", "armory", "tree", "library", "bounties", "records", "ranks", "saves"]
const PAGE_NAMES: Array[String] = ["Courtyard", "Wanderers", "Armory", "Meridians", "Library", "Bounties", "Records",
	"Ranks", "Save"]
const FLASH_S: float = 2.6
const GOLD: Color = Color(0.87, 0.73, 0.47)
const DIM: Color = Color(0.62, 0.62, 0.6)
const BAD: Color = Color(1.0, 0.55, 0.45)
const GOOD: Color = Color(0.55, 0.9, 0.6)

## The game that holds the account and the store (account_action, load_save, account_ctx). Null in a lobby made on
## its own: then the buttons change nothing.
var main: GameMain = null
var account: Dictionary = {}
var page: String = "court"

# ---- the Courtyard's choice (hall.js chosen, stage, peril) and its controls ----
var hero: int = 0
var stage: int = 0
var peril: int = 0
var hero_buttons: Array[Button] = []
var stage_buttons: Array[Button] = []
var peril_buttons: Array[Button] = []
var hero_info: Label
var stage_info: Label
var go_button: Button
var hero_open: Array[bool] = []
var stage_open: Array[bool] = []
var peril_max: PackedInt32Array = PackedInt32Array()

# ---- the shell ----
var root: Control
var jade_label: Label
var stones_label: Label
var shards_label: Label
var rank_button: Button
## page id -> its nav button
var nav_buttons: Dictionary = {}
var flash_label: Label
var notice_label: Label
var notice_text: String = ""
var scroll: ScrollContainer
## The page on screen (built again by refresh()).
var body: VBoxContainer

# ---- the dialog (hall.js hallDialog) ----
var dialog: Control
var dialog_kicker: Label
var dialog_title: Label
var dialog_body: Label
var dialog_row: HBoxContainer
var dialog_buttons: Array[Button] = []
var dialog_extra: VBoxContainer

# ---- what the pages remember between builds (hall.js hallUi) ----
## The item open in the Armory (its id), 0 for none.
var item_id: float = 0.0
var bag_slot: String = "all"
var bag_sort: String = "rarity"
## The Meridian Chart's chosen point.
var node_id: String = ""
## The chart's view (LobbyChart): centre x, y in chart pixels and zoom z (0: not set, the whole chart).
var chart_view: Vector3 = Vector3.ZERO
## The chart's window on the page now, or null.
var chart_stage: Control
var lib_tab: String = "weapon"
## The Library card open to its levels (an art id), "" for none.
var lib_open: String = ""
## Arts shown New on the Wanderers page this session (hall.js hallArsNow).
var ars_now: PackedStringArray = PackedStringArray()
## The Save page's fields.
var export_path: String = ""
var import_path: String = ""
var code_in: String = ""
var code_out: String = ""

var _flash_t: float = 0.0
## Nodes taken off the screen; freed at the next frame (a button may still be inside its own signal) or with the lobby.
var _trash: Array[Node] = []


func _init() -> void:
	name = "Menu"
	layer = 2
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(root)
	var back: ColorRect = ColorRect.new()
	back.color = Color(0.07, 0.09, 0.1)
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(back)
	var frame: VBoxContainer = VBoxContainer.new()
	frame.set_anchors_preset(Control.PRESET_FULL_RECT)
	frame.offset_left = 18.0
	frame.offset_right = -18.0
	frame.offset_top = 10.0
	frame.offset_bottom = -10.0
	frame.add_theme_constant_override("separation", 6)
	root.add_child(frame)
	_build_top(frame)
	notice_label = label(frame, "", 16, BAD)
	notice_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	notice_label.visible = false
	scroll = ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	frame.add_child(scroll)
	_build_dialog()
	set_account({})


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		_free_trash()


## Frees what the builds took off the screen. Only between frames (or when the lobby goes): a button whose press
## built the page again is still inside its own signal until then.
func _free_trash() -> void:
	for n: Node in _trash:
		if is_instance_valid(n):
			n.free()
	_trash.clear()


func _process(delta: float) -> void:
	_free_trash()
	if _flash_t > 0.0:
		_flash_t -= delta
		if _flash_t <= 0.0:
			flash_label.text = ""


func _build_top(frame: VBoxContainer) -> void:
	var top: HBoxContainer = row(frame, 14)
	label(top, "山 Sworn to the End 生死与共 · Sect Hall", 20, GOLD)
	jade_label = label(top, "", 18, Color(0.55, 0.9, 0.75))
	stones_label = label(top, "", 18, Color(0.6, 0.8, 1.0))
	shards_label = label(top, "", 18)
	rank_button = button(top, "", func() -> void: open_page("ranks"), false)
	button(top, "?", help, false).tooltip_text = "How to play"
	flash_label = label(top, "", 17, GOLD)
	flash_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	flash_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var nav: HBoxContainer = row(frame, 4)
	for k: int in PAGES.size():
		var id: String = PAGES[k]
		var b: Button = button(nav, "", func() -> void: open_page(id), false)
		b.toggle_mode = true
		nav_buttons[id] = b


func _build_dialog() -> void:
	dialog = Control.new()
	dialog.set_anchors_preset(Control.PRESET_FULL_RECT)
	dialog.visible = false
	root.add_child(dialog)
	var scrim: ColorRect = ColorRect.new()
	scrim.color = Color(0.0, 0.0, 0.0, 0.6)
	scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dialog.add_child(scrim)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	dialog.add_child(center)
	var pc: PanelContainer = PanelContainer.new()
	pc.custom_minimum_size = Vector2(640.0, 0.0)
	center.add_child(pc)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	pc.add_child(col)
	dialog_kicker = label(col, "", 14, DIM)
	dialog_title = label(col, "", 24, GOLD)
	dialog_body = label(col, "", 16)
	dialog_body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dialog_body.custom_minimum_size = Vector2(600.0, 0.0)
	dialog_extra = VBoxContainer.new()
	col.add_child(dialog_extra)
	dialog_row = row(col, 8)


# ---------------------------------------------------------------- building blocks

func label(parent: Control, text: String, size: int = 16, color: Color = Color(0.92, 0.92, 0.9)) -> Label:
	var l: Label = Label.new()
	l.text = GameFont.shown(text)
	l.add_theme_font_size_override("font_size", size)
	l.modulate = color
	parent.add_child(l)
	return l


## A paragraph that wraps.
func para(parent: Control, text: String, size: int = 15, color: Color = Color(0.82, 0.82, 0.8)) -> Label:
	var l: Label = label(parent, text, size, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(200.0, 0.0)
	return l


func row(parent: Control, gap: int = 6) -> HBoxContainer:
	var r: HBoxContainer = HBoxContainer.new()
	r.add_theme_constant_override("separation", gap)
	parent.add_child(r)
	return r


## A row that wraps onto more lines when it is full.
func flow(parent: Control, gap: int = 6) -> HFlowContainer:
	var r: HFlowContainer = HFlowContainer.new()
	r.add_theme_constant_override("h_separation", gap)
	r.add_theme_constant_override("v_separation", gap)
	parent.add_child(r)
	return r


## A framed box with a heading (empty: none); returns the column inside.
func panel(parent: Control, heading: String = "") -> VBoxContainer:
	var pc: PanelContainer = PanelContainer.new()
	pc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	parent.add_child(pc)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 6)
	pc.add_child(col)
	if heading != "":
		label(col, heading, 19, GOLD)
	return col


## A button; focus: whether Tab, the arrows and Enter reach it (the Courtyard's and the nav's buttons leave the arrows
## to the lobby's own keys).
func button(parent: Control, text: String, on_press: Callable, focus: bool = true, disabled: bool = false) -> Button:
	var b: Button = Button.new()
	b.text = GameFont.shown(text)
	b.focus_mode = Control.FOCUS_ALL if focus else Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 16)
	b.disabled = disabled
	b.pressed.connect(on_press)
	parent.add_child(b)
	return b


## A bar of width w filled to frac (0 to 1).
func bar(parent: Control, frac: float, w: float = 240.0, color: Color = GOLD) -> void:
	var back: ColorRect = ColorRect.new()
	back.color = Color(0.0, 0.0, 0.0, 0.5)
	back.custom_minimum_size = Vector2(w, 10.0)
	parent.add_child(back)
	var fill: ColorRect = ColorRect.new()
	fill.color = color
	fill.size = Vector2(w * clampf(frac, 0.0, 1.0), 10.0)
	back.add_child(fill)


func flash(text: String) -> void:
	flash_label.text = text
	_flash_t = FLASH_S


# ---------------------------------------------------------------- the dialog

## hall.js hallDialog: actions is a list of [label, Callable or null, disabled?]. Each button closes the dialog and
## then runs its action. The first enabled button gets the focus.
func open_dialog(kicker: String, title: String, text: String, actions: Array) -> void:
	for b: Button in dialog_buttons:
		dialog_row.remove_child(b)
		_trash.append(b)
	dialog_buttons.clear()
	for n: Node in dialog_extra.get_children():
		dialog_extra.remove_child(n)
		_trash.append(n)
	dialog_kicker.text = kicker
	dialog_title.text = title
	dialog_body.text = GameFont.shown(text)
	for a: Variant in actions:
		var spec: Array = a
		var fn: Variant = spec[1] if spec.size() > 1 else null
		var off: bool = spec.size() > 2 and spec[2] == true
		var b: Button = button(dialog_row, str(spec[0]), func() -> void: _dialog_press(fn), true, off)
		dialog_buttons.append(b)
	dialog.visible = true
	for b: Button in dialog_buttons:
		if not b.disabled:
			if b.is_inside_tree():
				b.grab_focus()
			break


func _dialog_press(fn: Variant) -> void:
	close_dialog()
	if fn is Callable:
		(fn as Callable).call()


func close_dialog() -> void:
	dialog.visible = false


func dialog_open() -> bool:
	return dialog.visible


## The dialog's button whose text begins with prefix (tests press it), or null.
func dialog_button(prefix: String) -> Button:
	for b: Button in dialog_buttons:
		if b.text.begins_with(prefix):
			return b
	return null


# ---------------------------------------------------------------- the account

## Reads what the account opens and builds the page again. An empty account opens everything.
func set_account(acc: Dictionary) -> void:
	account = acc
	hero_open.clear()
	stage_open.clear()
	peril_max.clear()
	var n_heroes: int = TestAccount.heroes().size()
	var perils: Array = acc.get("peril", [])
	for i: int in n_heroes:
		hero_open.append(acc.is_empty() or AccountProgress.is_unlocked(acc, i))
	for i: int in TestAccount.stages().size():
		stage_open.append(acc.is_empty() or AccountProgress.stage_unlocked(acc, i))
		var top: int = MAX_PERIL if acc.is_empty() else clampi(int(AccountNum.f(AccountNum.item(perils, i))), 0, MAX_PERIL)
		peril_max.append(top)
	hero = clampi(hero, 0, n_heroes - 1)
	if not stage_open[stage]:
		stage = 0
	peril = mini(peril, peril_max[stage])
	if item_id != 0.0 and AccountGear.item_by_id(account, item_id).is_empty():
		item_id = 0.0
	refresh()


## hall.js hallRefundNotice: once, when the lobby opens with Jade refunded from the old cultivation paths, the
## refund is cleared through refund_ack (saved, as the JavaScript game saves) and told.
func refund_notice() -> void:
	if not (AccountNum.f(account.get("refund", null)) > 0.0):
		return
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.refund_ack(a, c))
	if not r.ok:
		return
	open_dialog("The Meridian Chart", "Your cultivation was refunded",
			"The seven cultivation paths have become the Meridian Chart, a web of permanent upgrades. Every piece of Jade you spent on them has been returned.\n\n◆ %s Jade refunded" % LobbyText.num(AccountNum.f(r.value)),
			[["Open the Meridian Chart", func() -> void: open_page("tree")], ["Later", null]])


## hud.js hudHelp: the topics of How to play (glyph, colour, title, text).
const HELP_TOPICS: Array = [
	["行", "#86dfbd", "Move", "WASD or the arrow keys, or drag anywhere on the courtyard. Your weapons strike on their own."],
	["风", "#f4d48f", "Wind Step", "Space or the Wind Step button dashes straight through foes unharmed, then recharges."],
	["气", "#58dfb3", "Qi and arts", "Gather green qi to level up and choose an art. Weapons fight for you, passives strengthen you, and inscriptions add an effect to every weapon."],
	["醒", "#ffd27a", "Awakening", "Raise a weapon to its highest level while holding its catalyst passive and it awakens. Two awakened weapons can merge into a union."],
	["劫", "#df705a", "Trials", "Ambushes, stampedes, shrines and thieves arrive at set moments, and golden elites drop treasure chests. Outlast the waves, then defeat the master."],
	["宝", "#8fc8ff", "Spoils", "Jade, Spirit Stones, shards, manual pages and gear are banked win or lose. Spend them in the Sect Hall on meridians, equipment and your wanderers."]]


## hud.js hudHelp, from the lobby's ? button: what the run asks and how to play it.
func help() -> void:
	if dialog_open():
		return
	var parts: PackedStringArray = PackedStringArray()
	for t: Variant in HELP_TOPICS:
		var a: Array = t
		parts.append("%s  %s\n%s" % [a[0], a[2], a[3]])
	open_dialog("SURVIVE %s · DEFEAT THE MASTER" % FightHud.clock_text(FightData.shared().rule("run_length")), "How to play",
			"\n\n".join(parts), [["Close", null]])


## ranks.js at the lobby: the ranks and gifts the Renown earned that were paid when the save was read ("Rewards of
## your Renown"), unless another notice is up (then it waits for the next lobby). True when shown.
func rank_notice(notes: Array) -> bool:
	if dialog_open() or notes.is_empty():
		return false
	var lines: PackedStringArray = PackedStringArray()
	for n: Variant in notes:
		if n is Dictionary:
			lines.append("• " + FightText.rank_note(n as Dictionary))
	open_dialog("Path of cultivation", "Rewards of your Renown", "Your Renown has earned these ranks and gifts:\n" + "\n".join(lines),
			[["View ranks", func() -> void: open_page("ranks")], ["Close", null]])
	return true


func set_notice(text: String) -> void:
	notice_text = text
	notice_label.text = text
	notice_label.visible = text != ""


## Runs a named action (f(account, ctx) -> AccountActions.Result) through the game, which keeps the new account and
## writes the save; then the lobby is built again. Without a game nothing changes.
func act(f: Callable) -> AccountActions.Result:
	if main == null:
		var none: AccountActions.Result = AccountActions.Result.new()
		none.account = account
		none.reason = "no game"
		return none
	var r: AccountActions.Result = main.account_action(f)
	set_account(main.account)
	return r


## Whether a save was stored when the game opened (arts.js artArsKeep: what the arsenal keeps for good).
func stored() -> bool:
	return main != null and main.store != null and main.store.stored


func is_hero_open(i: int) -> bool:
	return i >= 0 and i < hero_open.size() and hero_open[i]


func open_page(id: String) -> void:
	if not PAGES.has(id):
		return
	page = id
	if id == "bounties" and main != null and not account.is_empty():
		# hall.js hallBounties calls daily(): a new day deals new contracts (written with the next save).
		act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.daily_rollover(a, c))
		return
	if id == "heroes":
		_heroes_seen()
		return
	refresh()


## hall.js hallHeroArts: the chosen hero's New unlocks are shown this session and cleared from the save.
func _heroes_seen() -> void:
	if main == null or account.is_empty():
		refresh()
		return
	var i: int = hero
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.arsenal_seen(a, c, i))
	if r.ok and r.value is PackedStringArray:
		var got: PackedStringArray = r.value
		if not got.is_empty():
			ars_now.append_array(got)
			refresh()


func select_hero(i: int) -> void:
	hero = posmod(i, maxi(1, hero_open.size()))
	if page == "heroes":
		_heroes_seen()
	else:
		refresh()


# ---------------------------------------------------------------- building the page

## Builds the top bar, the badges and the page again from the account.
func refresh() -> void:
	if body != null:
		scroll.remove_child(body)
		_trash.append(body)
	body = VBoxContainer.new()
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 10)
	scroll.add_child(body)
	hero_buttons.clear()
	stage_buttons.clear()
	peril_buttons.clear()
	_top_bar()
	match page:
		"court":
			_court()
		"heroes":
			LobbyHeroes.build(self, body)
		"armory":
			LobbyArmory.build(self, body)
		"tree":
			LobbyChart.build(self, body)
		"library":
			LobbyBooks.library(self, body)
		"bounties":
			LobbyBooks.bounties(self, body)
		"records":
			LobbyBooks.records(self, body)
		"ranks":
			LobbyBooks.ranks(self, body)
		"saves":
			LobbySaves.build(self, body)


func _top_bar() -> void:
	var empty: bool = account.is_empty()
	jade_label.text = "◆ %s Jade" % LobbyText.num(AccountNum.f(account.get("jade", 0.0)))
	stones_label.text = "◇ %s stones" % LobbyText.num(AccountNum.f(account.get("stones", 0.0)))
	var ah: Variant = AccountNum.item(account.get("heroes", []) as Array, hero)
	shards_label.text = "%s %s shards" % [LobbyText.num(AccountNum.f(AccountNum.at(ah, "shards"))), TestAccount.hero_name(hero)]
	var rank: int = AccountProgress.rank_index(account) if not empty else 0
	rank_button.text = "★ " + LobbyText.realm_name(rank)
	var badges: Dictionary = {} if empty else badges()
	for k: int in PAGES.size():
		var id: String = PAGES[k]
		var b: Button = nav_buttons[id]
		var mark: String = ""
		var v: Variant = badges.get(id, null)
		if v is int and (v as int) > 0:
			mark = " (%d)" % (v as int)
		elif v is String:
			mark = " " + str(v)
		b.text = "%d %s%s" % [k + 1, PAGE_NAMES[k], mark]
		b.set_pressed_no_signal(id == page)


## hall.js hallBadges (and the Save page's): Wanderers = heroes ready to recruit or ascend; Armory = new items;
## Meridians = a dot when an open point is affordable; Bounties = claimable contracts (+1 for the bonus); Save = "!"
## while the session is not saved. Reads the day's list without dealing it (the JavaScript game deals it here; the
## Bounties page does).
func badges() -> Dictionary:
	var out: Dictionary = {}
	var ready: int = 0
	for i: int in TestAccount.heroes().size():
		if LobbyText.hero_action(account, i)["ready"] == true:
			ready += 1
	out["heroes"] = ready
	var fresh: int = 0
	for v: Variant in account.get("bag", []):
		if AccountNum.truthy(AccountNum.at(v, "fresh")):
			fresh += 1
	out["armory"] = fresh
	var jade: float = AccountNum.f(account.get("jade", 0.0))
	for id: Variant in AccountContent.shared().chart_nodes:
		var n: Dictionary = AccountContent.shared().chart_nodes[id]
		if jade >= AccountContent.num(n, "cost") and MeridianChart.state(account, str(id)) == "open":
			out["tree"] = "•"
			break
	var day: String = main.account_ctx().day if main != null else ""
	var d: Variant = account.get("daily", null)
	if d is Dictionary and AccountNum.same(AccountNum.at(d, "day"), day):
		var dd: Dictionary = d
		var n: int = 0
		var all: bool = true
		for b: Variant in dd.get("list", []):
			var bd: Dictionary = b
			var claimed: bool = AccountNum.truthy(bd.get("claimed", null))
			all = all and claimed
			if not claimed and _progress(dd, bd) >= AccountNum.f(bd.get("goal", null)):
				n += 1
		if all and not AccountNum.truthy(dd.get("bonus", null)):
			n += 1
		out["bounties"] = n
	if main != null and main.store != null and main.store.held != "":
		out["saves"] = "!"
	return out


## Bounties.progress without dealing the list (the badge only reads).
static func _progress(d: Dictionary, b: Dictionary) -> float:
	var stats: Dictionary = AccountNum.meta_obj(d.get("stats", null))
	return JsNum.math_min(AccountNum.f(b.get("goal", null)), JsNum.math_floor(AccountNum.or0(stats.get(str(b.get("type", "")), null))))


# ---------------------------------------------------------------- the Courtyard

func _court() -> void:
	var col: VBoxContainer = body
	if notice_text == "" and main != null and main.store == null and main.read_only:
		para(col, "This account was opened from a file named on the command line: it is played and never written.", 14, DIM)
	label(col, "Choose a wanderer  (Left / Right)", 18, GOLD)
	var hr: HFlowContainer = flow(col)
	for i: int in hero_open.size():
		var ah: Variant = AccountNum.item(account.get("heroes", []) as Array, i)
		var txt: String = TestAccount.hero_name(i)
		if not hero_open[i]:
			txt += "  (locked)"
		elif not account.is_empty():
			txt += "  ★%d Lv%d" % [int(AccountNum.f(AccountNum.at(ah, "stars"))), int(AccountNum.f(AccountNum.at(ah, "level")))]
		if not account.is_empty() and LobbyText.hero_action(account, i)["ready"] == true:
			txt = "• " + txt
		var b: Button = button(hr, txt, select_hero.bind(i), false)
		b.toggle_mode = true
		b.set_pressed_no_signal(i == hero)
		b.modulate = TestAccount.hero_color(i) if i == hero else Color(0.8, 0.8, 0.8)
		hero_buttons.append(b)
	hero_info = para(col, LobbyText.hero_card(account, hero), 16, TestAccount.hero_color(hero))
	label(col, "Trial  (Up / Down)", 18, GOLD)
	var sr: HFlowContainer = flow(col)
	for i: int in stage_open.size():
		var sub: String = LobbyText.stage_line(account, i) if not account.is_empty() else ""
		var b: Button = button(sr, "%d  %s%s" % [i + 1, TestAccount.stage_name(i), "\n" + sub if sub != "" else ""],
				_set_stage.bind(i), false, not stage_open[i])
		b.toggle_mode = true
		b.set_pressed_no_signal(i == stage)
		b.tooltip_text = LobbyText.stage_lock(account, i, true) if not stage_open[i] else TestAccount.stage_info(i)
		stage_buttons.append(b)
	stage_info = para(col, "", 15)
	label(col, "Tribulation  (- / +)", 18, GOLD)
	var pr: HBoxContainer = row(col)
	for i: int in MAX_PERIL + 1:
		var b: Button = button(pr, str(i), _set_peril.bind(i), false, i > peril_max[stage])
		b.custom_minimum_size = Vector2(44.0, 0.0)
		b.toggle_mode = true
		b.set_pressed_no_signal(i == peril)
		peril_buttons.append(b)
	stage_info.text = LobbyText.peril_line(account, stage, peril)
	LobbyVows.court(self, col)
	var act_info: Dictionary = LobbyText.hero_action(account, hero) if not account.is_empty() else {}
	var go_text: String = "Enter the courtyard  (Enter)"
	var note: String = "Survive 3:00, then defeat the master."
	var off: bool = false
	if not is_hero_open(hero):
		go_text = str(act_info.get("label", "Locked"))
		note = str(act_info.get("note", ""))
		off = act_info.get("ready", false) != true
	go_button = button(col, go_text, start, false, off)
	go_button.add_theme_font_size_override("font_size", 24)
	if note != "":
		para(col, note, 14, DIM)
	para(col, "In the fight: WASD or arrows move  ·  Space Wind Step  ·  Esc or P pause  ·  1-4 pick a card  ·  R reroll  ·  B banish", 14, DIM)
	para(col, "In the hall: 1-9 open the pages (or click them above)  ·  Q / E previous and next page  ·  Esc closes a window", 14, DIM)


## Begin (hall.js hallBegin): a run with an unlocked hero; a locked hero that can be recruited is recruited.
func start() -> void:
	if is_hero_open(hero):
		start_pressed.emit()
	elif not account.is_empty() and AccountActions.can_recruit(account, hero):
		recruit(hero)


## hall.js hallRecruit.
func recruit(i: int) -> void:
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.recruit(a, c, i))
	if not r.ok:
		flash("Not enough shards to recruit " + TestAccount.hero_name(i))
		return
	open_dialog("New wanderer recruited", TestAccount.hero_name(i) + " joins the sect", str(TestAccount.hero(i).get("trait", "")),
			[["Wonderful", null]])


func _set_stage(i: int) -> void:
	var to: int = posmod(i, maxi(1, stage_open.size()))
	if not stage_open[to]:
		return
	stage = to
	peril = mini(peril, peril_max[stage])
	refresh()


func _set_peril(i: int) -> void:
	peril = clampi(i, 0, peril_max[stage])
	refresh()


# ---------------------------------------------------------------- keys

## The lobby's keys. Returns true when the key was used.
func key(code: Key) -> bool:
	if dialog_open():
		if code == KEY_ESCAPE:
			close_dialog()
			return true
		return false
	if code >= KEY_1 and code <= KEY_9:
		open_page(PAGES[code - KEY_1])
		return true
	var at: int = PAGES.find(page)
	match code:
		KEY_Q, KEY_PAGEUP:
			open_page(PAGES[posmod(at - 1, PAGES.size())])
			return true
		KEY_E, KEY_PAGEDOWN:
			open_page(PAGES[posmod(at + 1, PAGES.size())])
			return true
	if code == KEY_ESCAPE:
		if page == "armory" and item_id != 0.0:
			item_id = 0.0
			refresh()
			return true
		if page == "tree" and node_id != "":
			node_id = ""
			refresh()
			return true
		return false
	if page == "tree":
		return LobbyChart.key(self, code)
	if page != "court":
		return false
	match code:
		KEY_LEFT, KEY_A:
			select_hero(hero - 1)
		KEY_RIGHT, KEY_D:
			select_hero(hero + 1)
		KEY_UP, KEY_W:
			_set_stage(stage - 1)
		KEY_DOWN, KEY_S:
			_set_stage(stage + 1)
		KEY_MINUS, KEY_KP_SUBTRACT, KEY_BRACKETLEFT:
			_set_peril(peril - 1)
		KEY_EQUAL, KEY_PLUS, KEY_KP_ADD, KEY_BRACKETRIGHT:
			_set_peril(peril + 1)
		KEY_ENTER, KEY_KP_ENTER, KEY_SPACE:
			start()
		_:
			return false
	return true


## The button on the page whose text begins with prefix (tests press buttons by their words), or null.
func find_button(prefix: String) -> Button:
	return _find(body, prefix)


func _find(n: Node, prefix: String) -> Button:
	if n is Button and (n as Button).text.begins_with(prefix):
		return n as Button
	for c: Node in n.get_children():
		var b: Button = _find(c, prefix)
		if b != null:
			return b
	return null


## Every text on the page, one per line (tests read what the page says).
func page_text() -> String:
	var out: PackedStringArray = PackedStringArray()
	_texts(body, out)
	return "\n".join(out)


func _texts(n: Node, out: PackedStringArray) -> void:
	if n is Label:
		out.append((n as Label).text)
	elif n is Button:
		out.append((n as Button).text)
	elif n is TextEdit:
		out.append((n as TextEdit).text)
	for c: Node in n.get_children():
		_texts(c, out)
