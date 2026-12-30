extends PortTest
## The lobby (view/lobby/), headless: its buttons are pressed by code and its keys fed to the main node. Each change
## is checked against the named action it stands for (the same action played on a copy of the account), refusals
## must show and change nothing, and the save is written only to a folder of the test's own under gen/ (never the
## real user folder), removed at the end.

const GEN: String = "res://tests/view/gen/"


## The main node outside the tree (as test_view.gd's), with acc (a fresh account when empty) and, when dir is given,
## a save store in that folder.
func _main(acc: Dictionary = {}, dir: String = "") -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = acc
	m.account_rng = RngStream.new(4242)
	# Settings in memory: the tests never read or write the player's own settings files.
	m.settings = GameSettings.new()
	if dir != "":
		_clear(dir)
		DirAccess.make_dir_recursive_absolute(dir)
		m.store = SaveStore.new(dir)
	m.setup()
	m.scripted = true
	return m


func _done(m: GameMain, dir: String = "") -> void:
	m.free()
	if dir != "":
		_clear(dir)
		ok(not DirAccess.dir_exists_absolute(dir), "the test's folder is removed")


func _clear(dir: String) -> void:
	if not DirAccess.dir_exists_absolute(dir):
		return
	for name: String in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir.path_join(name))
	DirAccess.remove_absolute(dir)


func _key(m: GameMain, code: Key) -> void:
	var down: InputEventKey = InputEventKey.new()
	down.keycode = code
	down.physical_keycode = code
	down.pressed = true
	m._unhandled_input(down)


func _press(b: Button, what: String) -> void:
	ok(b != null, what + ": the button is there")
	if b == null:
		return
	ok(not b.disabled, what + ": the button can be pressed")
	b.pressed.emit()


## The Upgrade button on slot sid's row of the Armory (found by its tooltip, which names the slot).
func _slot_button(l: Lobby, sid: String) -> Button:
	var name: String = str((AccountContent.shared().slot_by_id[sid] as Dictionary)["name"])
	for n: Node in l.find_children("*", "Button", true, false):
		var b: Button = n
		if b.tooltip_text.begins_with("Upgrades the %s slot" % name):
			return b
	return null


func _fresh() -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	return acc


## The account's text without its save stamps (sav), to compare what an action made.
func _text(acc: Dictionary) -> String:
	var a: Dictionary = acc.duplicate(true)
	a.erase("sav")
	return JsJson.write(a)


## A fresh account with fame Renown.
func _fresh_at(fame: float) -> Dictionary:
	var acc: Dictionary = _fresh()
	acc["fame"] = fame
	return acc


## A version 1 save (the JavaScript game's) with fame Renown and no chart points.
func _old_at(fame: float) -> Dictionary:
	var acc: Dictionary = _fresh_at(fame)
	acc.erase("chartRefund")
	acc["v"] = 1.0
	return acc


func _ctx() -> AccountCtx:
	# The lobby acts on today's date (its bounties refresh by day), so the copy it is compared with must too.
	return AccountCtx.new(RngStream.new(1), SaveStore.today(), SaveStore.now_ms())


## A fresh account rich enough to enhance, with gear in the bag: one item of each rarity 0 to 4 (made by the game's
## own roll, then the rarity set), the first two marked New.
func _geared() -> Dictionary:
	var acc: Dictionary = _fresh()
	acc["stones"] = 5000.0
	acc["jade"] = 5000.0
	var rng: RngStream = RngStream.new(99)
	for r: int in 5:
		var it: Dictionary = AccountRolls.make_item(acc, rng, 3.0)
		it["rarity"] = float(r)
		AccountRolls.store_item(acc, it)
		((acc["bag"] as Array).back() as Dictionary)["fresh"] = r < 2
	return acc


func _bag_ids(acc: Dictionary) -> Array[float]:
	var out: Array[float] = []
	for v: Variant in acc["bag"]:
		out.append(AccountNum.f((v as Dictionary)["id"]))
	return out


func _stored(m: GameMain) -> String:
	return FileAccess.get_file_as_string(m.store.path())


# ---------------------------------------------------------------- Courtyard and top bar

func test_top_bar_and_pages() -> void:
	var m: GameMain = _main()
	var l: Lobby = m.menu
	eq(l.page, "court", "the lobby opens on the Courtyard")
	ok(l.jade_label.text.ends_with("Jade"), "the top bar shows Jade")
	ok(l.stones_label.text.ends_with("stones"), "the top bar shows Spirit Stones")
	ok(l.shards_label.text.contains("shards"), "the top bar shows the chosen hero's shards")
	eq(l.nav_buttons.size(), 10, "ten pages in the nav")
	eq((l.nav_buttons["armory"] as Button).text, "ARMORY", "the rail names the page")
	eq((l.nav_keys["armory"] as Label).text, "3", "the rail shows the page's key")
	for k: int in Lobby.PAGES.size():
		_key(m, (KEY_0 + (k + 1) % 10) as Key)
		eq(l.page, Lobby.PAGES[k], "key %d opens %s" % [k + 1, Lobby.PAGES[k]])
		ok(l.page_text() != "", Lobby.PAGES[k] + " shows something")
		ok((l.nav_buttons[Lobby.PAGES[k]] as Button).button_pressed, Lobby.PAGES[k] + " is marked in the nav")
	_key(m, KEY_E)
	eq(l.page, "court", "E after the last page wraps to the first")
	_key(m, KEY_Q)
	eq(l.page, "party", "Q goes back")
	(l.nav_buttons["armory"] as Button).pressed.emit()
	eq(l.page, "armory", "a click on the nav opens its page")
	l.rank_button.pressed.emit()
	eq(l.page, "ranks", "the rank opens the Ranks page")
	_key(m, KEY_1)
	_key(m, KEY_ENTER)
	eq(m.state, GameMain.State.RUNNING, "Enter on the Courtyard begins a run")
	_done(m)


func test_badges() -> void:
	var acc: Dictionary = _geared()
	var heroes: Array = acc["heroes"]
	(heroes[3] as Dictionary)["shards"] = AccountContent.shared().recruit_cost
	var m: GameMain = _main(acc)
	var b: Dictionary = m.menu.badges()
	eq(b.get("armory", 0), 2, "two new items")
	eq(b.get("heroes", 0), 1, "one hero ready to recruit")
	eq(b.get("tree", ""), "•", "Jade for an open point of the chart")
	eq((m.menu.nav_badges["armory"] as Label).text, "2", "the rail shows the Armory's badge")
	ok(((m.menu.nav_badges["armory"] as Label).get_parent() as Control).visible, "the Armory's badge is shown")
	ok(((m.menu.nav_badges["tree"] as Label).get_parent() as Control).visible, "the Meridians' dot is shown")
	eq((m.menu.nav_badges["tree"] as Label).text, "", "a dot has no text")
	ok(not ((m.menu.nav_badges["library"] as Label).get_parent() as Control).visible, "a page with nothing new has no badge")
	ok(m.menu.hero_buttons[3].text.begins_with("• "), "the ready hero is marked in the Courtyard")
	_done(m)


func test_recruit_from_the_courtyard() -> void:
	var dir: String = GEN + "recruit"
	var acc: Dictionary = _fresh()
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	l.select_hero(3)
	ok(l.go_button.disabled, "a locked hero without shards cannot be recruited")
	var before: String = JsJson.write(m.account)
	l.start()
	eq(JsJson.write(m.account), before, "Begin with a locked hero changes nothing")
	eq(m.state, GameMain.State.MENU, "and starts nothing")
	ok(not FileAccess.file_exists(m.store.path()), "nothing was written")
	var heroes: Array = m.account["heroes"]
	(heroes[3] as Dictionary)["shards"] = AccountContent.shared().recruit_cost
	l.set_account(m.account)
	ok(not l.go_button.disabled, "with the shards the button recruits")
	var want: AccountActions.Result = AccountActions.recruit(m.account, _ctx(), 3)
	_press(l.go_button, "recruit")
	eq(_text(m.account), _text(want.account), "the account is as recruit() makes it")
	ok(l.is_hero_open(3), "the hero is open")
	ok(l.dialog_open(), "a dialog welcomes the hero")
	eq(_stored(m), JsJson.write(m.account), "the save was written as the account is")
	_key(m, KEY_ESCAPE)
	ok(not l.dialog_open(), "Esc closes the dialog")
	_done(m, dir)


# ---------------------------------------------------------------- Armory

func test_armory_item_actions() -> void:
	var dir: String = GEN + "armory"
	var m: GameMain = _main(_geared(), dir)
	var l: Lobby = m.menu
	_key(m, KEY_3)
	var ids: Array[float] = _bag_ids(m.account)
	ok(l.page_text().contains("Bag 5 / "), "the bag's count")
	# Open the first item: its New mark goes, and the save is written.
	var want: AccountActions.Result = AccountActions.open_item(m.account, _ctx(), ids[0])
	LobbyArmory.open_item(l, ids[0])
	eq(l.item_id, ids[0], "the item is open")
	eq(_text(m.account), _text(want.account), "opening takes the New mark off")
	eq(_stored(m), JsJson.write(m.account), "and is saved")
	# Equip it.
	want = AccountActions.equip(m.account, _ctx(), ids[0])
	_press(l.find_button("Equip"), "equip")
	eq(_text(m.account), _text(want.account), "equip as equip() does")
	ok(l.find_button("Unequip") != null, "the open item can be taken off")
	ok(l.page_text().contains("Combined bonuses"), "the worn column lists the bonuses")
	# Compare another item of the same slot with it.
	var it: Dictionary = AccountGear.item_by_id(m.account, ids[0])
	var other: Dictionary = AccountRolls.make_item(m.account, RngStream.new(5), 3.0)
	other["slot"] = it["slot"]
	AccountRolls.store_item(m.account, other)
	var cmp: PackedStringArray = LobbyArmory.compare(m.account, other)
	ok(cmp.size() >= 2 and cmp[0].begins_with("Compared with "), "a bag item is compared with the worn one")
	eq(LobbyArmory.compare(m.account, it).size(), 0, "the worn item is not compared with itself")
	# Upgrade its slot: the button is on the slot's row, the item counts at the slot's level, and the open item
	# shows its base stats and the upgraded ones.
	var sid: String = str(it["slot"])
	ok(l.find_button("Enhance") == null, "an item has no Enhance button of its own")
	ok(not l.page_text().contains("→"), "at +0 the item shows its base stats only")
	want = AccountActions.enhance_slot(m.account, _ctx(), sid)
	ok(_slot_button(l, sid).text.begins_with("Upgrade +1"), "the slot's row offers +1: " + _slot_button(l, sid).text)
	_press(_slot_button(l, sid), "upgrade the slot")
	eq(_text(m.account), _text(want.account), "upgrade as enhance_slot() does")
	eq(AccountGear.slot_level(m.account, sid), 1.0, "the slot is at +1")
	ok(l.flash_label.text.ends_with("+1"), "the flash says so")
	ok(l.page_text().contains("+1 · %s" % LobbyArmory._name(AccountGear.item_by_id(m.account, ids[0]))), "the slot's row shows its level")
	ok(l.page_text().contains("→") and l.page_text().contains("at +1"), "the open item shows its stats at the slot's level")
	ok(_slot_button(l, sid).text.begins_with("Upgrade +2"), "the next level is offered")
	# Swap a different item into the slot: the level stays on the slot and the new item gets it.
	var main: String = str((AccountContent.shared().slot_by_id[sid] as Dictionary)["main"])
	var before_swap: float = AccountNum.f((AccountGear.totals(m.account)["t"] as Dictionary).get(main, 0.0))
	LobbyArmory.equip(l, AccountNum.f(other["id"]))
	eq(AccountGear.slot_level(m.account, sid), 1.0, "a swap keeps the slot's level")
	var worn_now: Dictionary = AccountGear.equipped(m.account)[0]
	eq(worn_now["id"], other["id"], "the other item is worn")
	eq(AccountNum.f((AccountGear.totals(m.account)["t"] as Dictionary).get(main, 0.0)),
			AccountNum.f(AccountGear.item_stats(other, 1.0)[main]), "and counts at +1")
	ok(before_swap > 0.0, "the first item counted too")
	LobbyArmory.equip(l, ids[0])
	LobbyArmory.open_item(l, ids[0])
	# Lock and the salvage it refuses.
	LobbyArmory.open_item(l, ids[1])
	_press(l.find_button("Lock"), "lock")
	ok(AccountNum.truthy(AccountGear.item_by_id(m.account, ids[1]).get("locked", null)), "the item is locked")
	ok(l.find_button("Salvage  (").disabled, "a locked item's salvage is off")
	var before: String = _stored(m)
	LobbyArmory.salvage(l, ids[1])
	ok(not AccountGear.item_by_id(m.account, ids[1]).is_empty(), "a locked item is not salvaged")
	eq(_stored(m), before, "the refusal writes nothing")
	ok(l.flash_label.text.contains("kept"), "the refusal shows")
	_press(l.find_button("锁 Unlock"), "unlock")
	# Salvage a Fine item at once, an Epic one after the question.
	want = AccountActions.salvage(m.account, _ctx(), ids[1])
	_press(l.find_button("Salvage  ("), "salvage fine")
	eq(_text(m.account), _text(want.account), "a Fine item is salvaged at once")
	eq(l.item_id, 0.0, "and closed")
	LobbyArmory.open_item(l, ids[3])
	_press(l.find_button("Salvage  ("), "salvage epic")
	ok(l.dialog_open(), "an Epic item asks first")
	# The roles hall.js gives these buttons: the item's Salvage and the dialog's Salvage are danger, Keep it is the
	# ghost button and takes the focus, so Enter never breaks the item down.
	eq(str(l.find_button("Salvage  (").theme_type_variation), "DangerButton", "the item's Salvage is a danger button")
	eq(str(l.dialog_button("Salvage for").theme_type_variation), "DangerButton", "so is the dialog's Salvage")
	eq(str(l.dialog_button("Keep it").theme_type_variation), "GhostButton", "Keep it is the ghost button")
	ok(l.dialog_focus() == l.dialog_button("Keep it"), "and the focus is on Keep it")
	ok(not l.dialog_button("Keep it").is_inside_tree() or l.dialog_button("Keep it").has_focus(), "the focus is given")
	ok(not AccountGear.item_by_id(m.account, ids[3]).is_empty(), "and stays until the answer")
	_press(l.dialog_button("Keep it"), "keep it")
	ok(not AccountGear.item_by_id(m.account, ids[3]).is_empty(), "Keep it keeps it")
	_press(l.find_button("Salvage  ("), "salvage epic again")
	want = AccountActions.salvage(m.account, _ctx(), ids[3])
	_press(l.dialog_button("Salvage for"), "confirm")
	eq(_text(m.account), _text(want.account), "the answer salvages it")
	_key(m, KEY_ESCAPE)
	_done(m, dir)


func test_armory_refusals_and_bulk() -> void:
	var dir: String = GEN + "bulk"
	var acc: Dictionary = _geared()
	acc["stones"] = 0.0
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	_key(m, KEY_3)
	var ids: Array[float] = _bag_ids(m.account)
	LobbyArmory.open_item(l, ids[2])
	var b: Button = l.find_button("Upgrade +1")
	ok(b != null and b.disabled, "no stones: Upgrade is off")
	var before: String = JsJson.write(m.account)
	var file: String = _stored(m)
	LobbyArmory.enhance_slot(l, "charm")
	eq(JsJson.write(m.account), before, "a refused upgrade changes nothing")
	eq(_stored(m), file, "and writes nothing")
	ok(l.flash_label.text.begins_with("Cannot upgrade"), "the refusal shows")
	# Mark all as seen.
	var want: AccountActions.Result = AccountActions.seen_all(m.account, _ctx())
	_press(l.find_button("Mark 2 new as seen"), "seen all")
	eq(_text(m.account), _text(want.account), "every New mark goes")
	# Filters and sorts change what the bag shows, not the account.
	before = JsJson.write(m.account)
	_press(l.find_button("Newest"), "sort newest")
	eq(l.bag_sort, "newest", "sorted by newest")
	var shown: Array[Dictionary] = LobbyArmory.bag_items(l)
	ok(AccountNum.f(shown[0]["id"]) > AccountNum.f(shown[shown.size() - 1]["id"]), "newest first")
	l.bag_slot = str(AccountGear.item_by_id(m.account, ids[0])["slot"])
	for it: Dictionary in LobbyArmory.bag_items(l):
		eq(it["slot"], l.bag_slot, "the filter keeps one slot")
	eq(JsJson.write(m.account), before, "sorting and filtering change nothing")
	# Bulk salvage, Uncommon and below, with one of them equipped and none locked.
	l.bag_slot = "all"
	LobbyArmory.equip(l, ids[0])
	_press(l.find_button("Salvage…"), "bulk")
	ok(l.dialog_open(), "the bulk salvage asks")
	want = AccountActions.bulk_salvage(m.account, _ctx(), 1)
	_press(l.dialog_button("Uncommon and below"), "fine and below")
	eq(_text(m.account), _text(want.account), "as bulk_salvage() does")
	ok(not AccountGear.item_by_id(m.account, ids[0]).is_empty(), "the worn item is kept")
	ok(AccountGear.item_by_id(m.account, ids[1]).is_empty(), "the Uncommon item is gone")
	ok(l.flash_label.text.begins_with("Salvaged 1 item for"), "the flash counts it")
	_press(l.find_button("Salvage…"), "bulk again")
	ok(l.dialog_button("Common only").disabled, "nothing Common left: that choice is off")
	before = _stored(m)
	LobbyArmory.bulk(l, 0)
	eq(_stored(m), before, "a refused bulk salvage writes nothing")
	_done(m, dir)


# ---------------------------------------------------------------- Wanderers

func test_wanderers_ascend() -> void:
	var dir: String = GEN + "heroes"
	var m: GameMain = _main(_fresh(), dir)
	var l: Lobby = m.menu
	_key(m, KEY_2)
	eq(l.page, "heroes", "2 opens the Wanderers")
	var text: String = l.page_text()
	for want: String in ["Attributes", "Power", "Level track", "Star track", "Arsenal", "Ascend to ★★"]:
		ok(text.contains(want), "the page shows " + want)
	var b: Button = l.find_button("Ascend to ★★")
	ok(b != null and b.disabled, "no shards: Ascend is off")
	var before: String = JsJson.write(m.account)
	LobbyHeroes.ascend(l, 0)
	eq(JsJson.write(m.account), before, "a refused ascent changes nothing")
	ok(not FileAccess.file_exists(m.store.path()), "and writes nothing")
	ok(l.flash_label.text.begins_with("Not enough"), "the refusal shows")
	var heroes: Array = m.account["heroes"]
	(heroes[0] as Dictionary)["shards"] = 1000.0
	m.account["jade"] = 100000.0
	l.set_account(m.account)
	var want: AccountActions.Result = AccountActions.ascend(m.account, _ctx(), 0)
	var seen: AccountActions.Result = AccountActions.arsenal_seen(want.account, _ctx(), 0)
	_press(l.find_button("Ascend to ★★"), "ascend")
	eq(_text(m.account), _text(seen.account), "the account is as ascend() and arsenal_seen() make it")
	eq(AccountNum.f((m.account["heroes"][0] as Dictionary)["stars"]), 2.0, "two stars")
	eq(_stored(m), JsJson.write(m.account), "the save was written")
	for id: String in (want.value as PackedStringArray):
		ok(l.ars_now.has(id), id + " is marked New this visit")
	ok(l.find_button("Ascend to ★★★") != null, "the next star is offered")
	l.select_hero(4)
	ok(l.page_text().contains("Recruit "), "a locked hero offers recruiting")
	_done(m, dir)


# ---------------------------------------------------------------- Meridians

func test_meridians_buy_and_respec() -> void:
	var dir: String = GEN + "chart"
	var acc: Dictionary = _fresh()
	acc["jade"] = 1000.0
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	_key(m, KEY_4)
	eq(l.page, "tree", "4 opens the Meridians")
	ok(l.page_text().contains("Total bonuses · 0 / "), "nothing opened yet")
	ok(l.find_button("Reset the chart").disabled, "nothing to reset")
	# A sealed point: its button is off, and buying it is refused.
	LobbyChart.select(l, "blade_t3_1")
	ok(l.find_button("Sealed").disabled, "a sealed point cannot be bought")
	LobbyChart.buy(l, "blade_t3_1")
	eq(JsJson.write(m.account), JsJson.write(acc), "a refused purchase changes nothing")
	ok(not FileAccess.file_exists(m.store.path()), "and writes nothing")
	ok(l.flash_label.text.begins_with("Cannot open"), "the refusal shows")
	# Replacing the selection must leave only the new description, without a second stat row.
	LobbyChart.select(l, "wind_b1_2")
	eq(l.page_text().to_lower().count("+2 move speed"), 1, "Tailwind II shows its speed bonus once")
	LobbyChart.select(l, "blade_t2_1")
	ok(not l.page_text().contains("Tailwind II"), "switching points removes the previous detail")
	# What the point gives is said once: its words, not its words and then the stat list again.
	var pt: Dictionary = AccountContent.shared().chart_nodes["blade_t2_1"]
	eq(l.page_text().count(str(pt["desc"])), 1, "the point's words show once")
	for line: String in LobbyText.stat_lines(AccountNum.meta_obj(pt.get("stats", null))):
		eq(l.page_text().count(line), 0, "no stat list under the words: " + line)
	var want: AccountActions.Result = AccountActions.tree_buy(m.account, _ctx(), "blade_t2_1")
	_press(l.find_button("Open for"), "open")
	eq(_text(m.account), _text(want.account), "as tree_buy() does")
	ok(l.page_text().contains("✓ Opened"), "the point shows opened")
	ok(l.page_text().contains("Total bonuses · 1 / "), "one opened")
	eq(_stored(m), JsJson.write(m.account), "the save was written")
	# The reset asks, and refunds.
	_press(l.find_button("Reset the chart"), "reset")
	ok(l.dialog_open(), "the reset asks first")
	_press(l.dialog_button("Keep my meridians"), "keep")
	eq(_text(m.account), _text(want.account), "keeping changes nothing")
	_press(l.find_button("Reset the chart"), "reset again")
	var back: AccountActions.Result = AccountActions.tree_respec(m.account, _ctx())
	_press(l.dialog_button("Reset and refund"), "refund")
	eq(_text(m.account), _text(back.account), "as tree_respec() does")
	eq(AccountNum.f(m.account["jade"]), 1000.0, "all the Jade is back")
	_done(m, dir)


# ---------------------------------------------------------------- Bounties, Library, Records, Ranks

func test_bounties_claim_and_bonus() -> void:
	var dir: String = GEN + "bounties"
	var day: String = SaveStore.today()
	var acc: Dictionary = _fresh()
	var list: Array = Bounties.daily(acc, day)["list"]
	var first: Dictionary = list[0]
	Bounties.track(acc, day, str(first["type"]), AccountNum.f(first["goal"]))
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	eq(l.badges().get("bounties", 0), 1, "one bounty to claim")
	_key(m, KEY_6)
	eq(l.page, "bounties", "6 opens the Bounties")
	ok(l.page_text().contains(LobbyText.bounty(first)), "the bounty is described")
	# An unfinished one is refused.
	var before: String = JsJson.write(m.account)
	LobbyBooks.claim(l, 1)
	eq(JsJson.write(m.account), before, "an unfinished bounty changes nothing")
	ok(not FileAccess.file_exists(m.store.path()), "and writes nothing")
	ok(l.flash_label.text.contains("cannot be claimed"), "the refusal shows")
	m.account_rng = RngStream.new(7)
	var want: AccountActions.Result = AccountActions.claim_bounty(m.account, AccountCtx.new(RngStream.new(7), day, 0.0), 0)
	_press(l.find_button("Claim"), "claim")
	eq(_text(m.account), _text(want.account), "as claim_bounty() does")
	ok(l.page_text().contains("✓ Claimed"), "the bounty shows claimed")
	eq(_stored(m), JsJson.write(m.account), "the save was written")
	# The bonus, once all three are claimed.
	for b: Variant in (m.account["daily"] as Dictionary)["list"]:
		(b as Dictionary)["claimed"] = true
	l.set_account(m.account)
	m.account_rng = RngStream.new(8)
	want = AccountActions.claim_bonus(m.account, AccountCtx.new(RngStream.new(8), day, 0.0))
	_press(l.find_button("Claim reward"), "bonus")
	eq(_text(m.account), _text(want.account), "as claim_bonus() does")
	ok(l.dialog_open(), "the reward is shown")
	_press(l.dialog_button("View in the armory"), "view it")
	eq(l.page, "armory", "the Armory opens")
	eq(l.item_id, AccountNum.f(((want.value as Dictionary)["item"] as Dictionary)["id"]), "on the new item")
	_done(m, dir)


func test_library_records_and_ranks() -> void:
	var acc: Dictionary = _fresh()
	acc["fame"] = 2000.0
	(acc["seen"] as Dictionary)["sword"] = true
	var m: GameMain = _main(acc)
	var l: Lobby = m.menu
	_key(m, KEY_5)
	eq(l.page, "library", "5 opens the Library")
	var sword: String = str((FightData.shared().arts["sword"] as Dictionary)["name"])
	ok(l.page_text().contains(sword), "a seen art is named")
	ok(l.page_text().contains("Undiscovered"), "unseen ones are not")
	var before: String = JsJson.write(m.account)
	var card: Button = l.find_button(sword + "   [")
	_press(card, "open the card")
	eq(l.lib_open, "sword", "the card opens to its levels")
	ok(l.page_text().contains("\n  1. "), "the levels are listed")
	# The codex lists the unions a run can forge: with the wider arsenal on, not the retired hero unions.
	var cu: Array[Dictionary] = LobbyBooks.codex_unions()
	var data: FightData = FightData.shared()
	eq(cu.size(), data.unions.filter(func(u: Dictionary) -> bool: return not u.has("hero")).size() + data.wide_unions.size(),
			"the codex has the unions any hero forges and the wider arsenal's")
	ok(l.find_button("Unions  0 / %d" % cu.size()) != null, "and its Unions tab counts them")
	_press(l.find_button("Manuals"), "manuals tab")
	ok(l.page_text().contains("pages"), "the manuals count their pages")
	eq(JsJson.write(m.account), before, "reading changes nothing")
	_key(m, KEY_7)
	for want: String in ["Lifetime", "Renown", "Trials and tribulations", "Master undefeated"]:
		ok(l.page_text().contains(want), "Records show " + want)
	_press(l.find_button("All "), "all ranks")
	eq(l.page, "ranks", "the Records lead to the Ranks")
	var rank: int = AccountProgress.rank_index(m.account)
	ok(l.page_text().contains("Rank %d · " % (rank + 1)), "the Ranks page names the rank")
	ok(l.page_text().contains("Renown to "), "and the way to the next")
	_done(m)


# ---------------------------------------------------------------- Save page

func test_save_page_export_and_code() -> void:
	var dir: String = GEN + "save_export"
	var m: GameMain = _main(_fresh(), dir)
	var l: Lobby = m.menu
	_key(m, KEY_9)
	eq(l.page, "saves", "9 opens the Save page")
	ok(l.page_text().contains("Rank 1 · "), "the page sums the progress up")
	var home: String = ProjectSettings.globalize_path(dir)
	ok(l.export_path.begins_with(home.path_join("wuxia-save-")), "the file goes beside the save by default")
	var stored: String = _stored(m)
	l.export_path = home.path_join("out.json")
	_press(l.find_button("Save to a file"), "save to a file")
	eq(l.dialog_title.text, "Progress saved to a file", "the save to a file is confirmed")
	var r: SaveImport.Checked = SaveImport.check(FileAccess.get_file_as_string(dir.path_join("out.json")))
	ok(r.ok, "the file written passes the import's checks: " + r.err)
	eq(_text(r.account), _text(m.account), "and holds the progress now")
	eq(_stored(m), stored, "saving to a file leaves the save alone")
	l.close_dialog()
	l.export_path = home.path_join("no-such-folder").path_join("out.json")
	_press(l.find_button("Save to a file"), "save into a missing folder")
	eq(l.dialog_title.text, "Not saved", "a folder that is not there is refused")
	l.close_dialog()
	_press(l.find_button("Show save code"), "show the save code")
	ok(l.code_out.begins_with("W1"), "the save code is shown")
	var u: SaveImport.Uncoded = SaveImport.uncode(l.code_out)
	ok(u.ok, "the code reads back")
	var rc: SaveImport.Checked = SaveImport.check(u.text)
	ok(rc.ok and _text(rc.account) == _text(m.account), "the code holds the progress now")
	ok(l.page_text().contains("Paste a save code"), "the page still offers to paste one")
	_done(m, dir)


func test_save_page_import() -> void:
	var dir: String = GEN + "save_import"
	var m: GameMain = _main(_fresh(), dir)
	var l: Lobby = m.menu
	_key(m, KEY_9)
	ok(m.store.write(m.account, m.account_ctx()), "a save is stored first")
	var stored: String = _stored(m)
	var before: String = JsJson.write(m.account)
	l.code_in = "not a code"
	_press(l.find_button("Load this code"), "load a bad code")
	eq(l.dialog_title.text, "Not loaded", "a bad code is refused")
	ok(l.dialog_body.text.contains("Nothing was changed"), "and says nothing changed")
	l.close_dialog()
	l.import_path = ProjectSettings.globalize_path(dir).path_join("none.json")
	_press(l.find_button("Load from a file"), "load a missing file")
	eq(l.dialog_title.text, "Not loaded", "a missing file is refused")
	l.close_dialog()
	FileAccess.open(dir.path_join("junk.json"), FileAccess.WRITE).store_string("{\"hello\":1}")
	l.import_path = ProjectSettings.globalize_path(dir).path_join("junk.json")
	_press(l.find_button("Load from a file"), "load a file that is no save")
	eq(l.dialog_title.text, "Not loaded", "a file that is not a save is refused")
	l.close_dialog()
	eq(JsJson.write(m.account), before, "refusals change nothing")
	eq(_stored(m), stored, "and write nothing")
	var other: Dictionary = _fresh()
	other["jade"] = 777.0
	other["fame"] = 2000.0
	var text: String = SaveImport.file_text(other, SaveImport.iso_text(1766200000000.0))
	FileAccess.open(dir.path_join("other.json"), FileAccess.WRITE).store_string(text)
	l.import_path = ProjectSettings.globalize_path(dir).path_join("other.json")
	_press(l.find_button("Load from a file"), "load a save file")
	eq(l.dialog_title.text, "Load this progress?", "a good file is compared and asked about")
	ok(l.dialog_body.text.contains("The file is ahead"), "the comparison says which is ahead")
	_press(l.dialog_button("Cancel"), "cancel")
	eq(JsJson.write(m.account), before, "Cancel changes nothing")
	eq(_stored(m), stored, "and writes nothing")
	_press(l.find_button("Load from a file"), "load it again")
	_press(l.dialog_button("Load it"), "load it")
	eq(AccountNum.f(m.account["jade"]), 777.0, "the loaded progress is played")
	eq(l.account, m.account, "and shown")
	var now: JsJson.Parsed = JsJson.parse(_stored(m))
	ok(now.ok and now.value is Dictionary and AccountNum.f((now.value as Dictionary).get("jade", 0.0)) == 777.0,
			"the save holds the loaded progress")
	var kept: String = ""
	for name: String in DirAccess.get_files_at(dir):
		if name.begins_with("account.json.before-load-"):
			kept = dir.path_join(name)
	ok(kept != "", "the progress replaced is kept beside the save")
	eq(FileAccess.get_file_as_string(kept), stored, "byte for byte")
	_done(m, dir)


func test_save_page_export_guards() -> void:
	var dir: String = GEN + "save_guard"
	var m: GameMain = _main(_fresh(), dir)
	var l: Lobby = m.menu
	_key(m, KEY_9)
	ok(m.store.write(m.account, m.account_ctx()), "a save is stored first")
	var stored: String = _stored(m)
	var home: String = ProjectSettings.globalize_path(dir)
	var guarded: Array[String] = ["account.json", home.path_join("account.json"), "account.json.v3",
		"account.json.before-load-1", "account.json.unreadable", "./sub/../account.json"]
	if OS.get_name() == "Windows":
		guarded.append(home.path_join("ACCOUNT.JSON"))
		guarded.append(home.replace("/", "\\").path_join("Account.Json.tmp"))
	for p: String in guarded:
		l.export_path = p
		_press(l.find_button("Save to a file"), "save over " + p)
		eq(l.dialog_title.text, "Not saved", p + " is the save or a copy of it: refused")
		l.close_dialog()
		eq(_stored(m), stored, "the save is untouched by " + p)
	eq(DirAccess.get_files_at(dir).size(), 1, "and no copy was written")
	l.export_path = "out.json"
	_press(l.find_button("Save to a file"), "a new file")
	eq(l.dialog_title.text, "Progress saved to a file", "a new name is written at once")
	l.close_dialog()
	FileAccess.open(dir.path_join("out.json"), FileAccess.WRITE).store_string("mine")
	_press(l.find_button("Save to a file"), "the same name again")
	eq(l.dialog_title.text, "Replace that file?", "an existing file is asked about")
	_press(l.dialog_button("Cancel"), "cancel")
	eq(FileAccess.get_file_as_string(dir.path_join("out.json")), "mine", "Cancel keeps the file")
	_press(l.find_button("Save to a file"), "and again")
	_press(l.dialog_button("Replace it"), "replace it")
	ok(SaveImport.check(FileAccess.get_file_as_string(dir.path_join("out.json"))).ok, "Replace writes the save file")
	eq(_stored(m), stored, "the save itself is never touched")
	_done(m, dir)


func test_save_page_held_save() -> void:
	var dir: String = GEN + "save_held"
	var m: GameMain = _main(_fresh(), dir)
	var l: Lobby = m.menu
	var held: Dictionary = _fresh()
	held["v"] = AccountContent.shared().meta_v + 1.0
	var held_text: String = JsJson.write(held)
	FileAccess.open(dir.path_join("account.json"), FileAccess.WRITE).store_string(held_text)
	m.store = SaveStore.new(dir)
	m.account = m.store.load_account(_ctx())
	eq(m.store.held, "newer", "the save is held as newer")
	l.set_account(m.account)
	l.set_notice(m.store.notice())
	_key(m, KEY_9)
	ok(l.page_text().contains("Loading a file or code is not possible"), "the page says loading cannot work")
	var other: Dictionary = _fresh()
	other["jade"] = 777.0
	FileAccess.open(dir.path_join("other.json"), FileAccess.WRITE).store_string(
			SaveImport.file_text(other, SaveImport.iso_text(1766200000000.0)))
	l.import_path = "other.json"
	_press(l.find_button("Load from a file"), "load over a held save")
	eq(l.dialog_title.text, "Not loaded", "it is refused before asking")
	ok(l.dialog_body.text.contains("held"), "and says why")
	ok(l.dialog_button("Load it") == null, "no Load it is offered")
	l.close_dialog()
	eq(FileAccess.get_file_as_string(dir.path_join("account.json")), held_text, "the held save is untouched")
	var err: String = m.load_save(other, JsJson.write(other))
	ok(err != "", "the game itself refuses too")
	ok(not err.contains("newer version"), "with only this attempt's reason, not the notes from loading: " + err)
	eq(FileAccess.get_file_as_string(dir.path_join("account.json")), held_text, "still untouched")
	_done(m, dir)


func test_refund_notice() -> void:
	var dir: String = GEN + "refund"
	var acc: Dictionary = _fresh()
	acc["refund"] = 1200.0
	var want: AccountActions.Result = AccountActions.refund_ack(acc.duplicate(true), _ctx())
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	ok(l.dialog_open(), "the lobby opens with the refund notice")
	eq(l.dialog_title.text, "The Meridian Chart has changed", "it is the chart's notice")
	ok(l.dialog_body.text.contains("1,200 Jade refunded") or l.dialog_body.text.contains("1200 Jade refunded"), "it names the Jade: " + l.dialog_body.text)
	eq(_text(m.account), _text(want.account), "the refund is cleared as refund_ack does")
	var p: JsJson.Parsed = JsJson.parse(_stored(m))
	ok(p.ok and AccountNum.f((p.value as Dictionary).get("refund", null)) == 0.0, "and saved")
	_press(l.dialog_button("Open the Meridian Chart"), "open the chart")
	eq(l.page, "tree", "the notice leads to the chart")
	var file: String = _stored(m)
	m.show_menu()
	ok(not l.dialog_open(), "the notice shows once")
	eq(_stored(m), file, "and writes nothing more")
	_done(m, dir)


## A save of the browser game (no chartRefund): the lobby opens with the welcome once, and its button leads on to
## the notices of what changed. A new account is never welcomed.
func test_welcome_notice() -> void:
	ok(not _fresh().has("portNotice"), "a new account has no welcome")
	var dir: String = GEN + "welcome"
	var old: Dictionary = _fresh()
	old.erase("chartRefund")
	old["fame"] = 3000.0
	var acc: Dictionary = SaveClean.new().read(JsJson.write(old)).account
	eq(AccountNum.f(acc["portNotice"]), 1.0, "a browser-game save marks the welcome")
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	ok(l.dialog_open(), "the lobby opens with the welcome")
	eq(l.dialog_title.text, "The game has been rebuilt", "it is the welcome")
	ok(l.dialog_body.text.contains("came with you"), "it says the progress came along: " + l.dialog_body.text)
	eq(AccountNum.f(m.account["portNotice"]), 0.0, "it is marked told")
	var p: JsJson.Parsed = JsJson.parse(_stored(m))
	ok(p.ok and AccountNum.f((p.value as Dictionary).get("portNotice", null)) == 0.0, "and saved")
	_press(l.dialog_button("Close"), "close the welcome")
	ok(l.dialog_open(), "the notices of what changed follow")
	eq(l.dialog_title.text, "The Meridian Chart has changed", "the chart's first")
	l.close_dialog()
	m.show_menu()
	ok(not l.dialog_open() or l.dialog_title.text != "The game has been rebuilt", "the welcome shows once")
	_done(m, dir)


## A save from before the move of the upgrades to the slots: the lobby opens with the gear notice once, naming each
## slot's level and what was paid back, and leads to the Armory.
func test_gear_notice() -> void:
	var dir: String = GEN + "gearnotice"
	var old: Dictionary = _fresh()
	old.erase("slotPlus")
	old["v"] = 2.0
	old["bag"] = [{"id": 1.0, "slot": "charm", "rarity": 2.0, "tier": 3.0, "plus": 3.0, "affixes": []},
		{"id": 2.0, "slot": "charm", "rarity": 2.0, "tier": 3.0, "plus": 7.0, "affixes": []},
		{"id": 3.0, "slot": "charm", "rarity": 2.0, "tier": 3.0, "plus": 10.0, "affixes": []}]
	old["nextId"] = 4.0
	var acc: Dictionary = SaveClean.new().read(JsJson.write(old)).account
	eq(acc["slotNotice"], 1.0, "the move marks the notice")
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	ok(l.dialog_open(), "the lobby opens with the gear notice")
	eq(l.dialog_title.text, "Gear has new rules", "it is the gear notice")
	ok(l.dialog_body.text.contains("Charm +10"), "it names the slot's level: " + l.dialog_body.text)
	ok(l.dialog_body.text.contains("408 Spirit Stones") and l.dialog_body.text.contains("510 Jade"), "and what was paid back")
	eq(AccountNum.f(m.account["slotNotice"]), 0.0, "it is marked told")
	_press(l.dialog_button("Open the Armory"), "open the armory")
	eq(l.page, "armory", "the notice leads to the Armory")
	var file: String = _stored(m)
	m.show_menu()
	ok(not l.dialog_open(), "the notice shows once")
	eq(_stored(m), file, "and writes nothing more")
	_done(m, dir)


## A save from before heroes were levelled with Jade and pills (version 5): the lobby opens with the hero notice
## once, naming what was paid back, and leads to the hero page, whose every hero shows the level price and the
## starting-weapon row; a pick there is kept.
func test_hero_notice_and_page() -> void:
	var dir: String = GEN + "heronotice"
	var old: Dictionary = _fresh()
	old["v"] = 5.0
	var hs: Array = old["heroes"]
	var h0: Dictionary = hs[0]
	h0["level"] = 20.0
	h0["stars"] = 5.0
	var acc: Dictionary = SaveClean.new().read(JsJson.write(old)).account
	eq(AccountNum.f(acc["heroNotice"]), 1.0, "the reset marks the notice")
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	ok(l.dialog_open(), "the lobby opens with the hero notice")
	eq(l.dialog_title.text, "Heroes grow in a new way", "it is the hero notice")
	ok(l.dialog_body.text.contains("Jade") and l.dialog_body.text.contains("Bone-Tempering Pills"), "it names what was paid back: " + l.dialog_body.text)
	_press(l.dialog_button("Open the heroes"), "open the heroes")
	eq(l.page, "heroes", "the notice leads to the hero page")
	eq(AccountNum.f(m.account["heroNotice"]), 0.0, "it is marked told")
	ok(l.dialog_open(), "the stars paid back as shards were converted too, and the lobby says so next")
	eq(l.dialog_title.text, "Star shards were converted", "it is the shard notice")
	_press(l.dialog_button("Close"), "close the shard notice")
	eq(AccountNum.f(m.account["shardNotice"]), 0.0, "the shard notice is marked told")
	for j: int in TestAccount.heroes().size():
		l.hero = j
		l.open_page("heroes")
		eq(l.page, "heroes", "hero %d's page is built" % j)
	l.hero = 0
	l.open_page("heroes")
	var picks: int = 0
	for n: Node in l.find_children("*", "Button", true, false):
		if (n as Button).text.contains("Opens at"):
			picks += 1
	eq(picks, 2, "hero 0 at its starting stars has the second and third weapons locked")
	var words: PackedStringArray = PackedStringArray()
	for n: Node in l.find_children("*", "", true, false):
		if n is Label:
			words.append((n as Label).text)
		elif n is RichTextLabel:
			words.append((n as RichTextLabel).get_parsed_text())
	var page: String = "\n".join(words)
	ok(page.contains("can be the starting weapon") and page.contains("one rank higher"), "the star track tells the starting weapon's stars")
	ok(not page.contains("hero level 3") and not page.contains("one level higher") and not page.contains("Unknown union"),
			"and nothing of the old weapon unlocks, signature levels or hero unions")
	m.show_menu()
	ok(not l.dialog_open(), "the notice shows once")
	_done(m, dir)


## Save step 6->7 converts the shards the heroes hold, and the lobby says so once, after the hero notice (here a
## save of the beta build, already at version 6, so the shard notice comes alone).
func test_shard_notice() -> void:
	var dir: String = GEN + "shardnotice"
	var old: Dictionary = _fresh()
	old["v"] = 6.0
	old["pills"] = 2.0
	var h0: Dictionary = (old["heroes"] as Array)[0]
	h0["shards"] = 187.0
	var acc: Dictionary = SaveClean.new().read(JsJson.write(old)).account
	eq(AccountNum.f(((acc["heroes"] as Array)[0] as Dictionary)["shards"]), 18.0, "a tenth of 187 shards is kept")
	eq(AccountNum.f(acc["pills"]), 2.0 + 74.0, "two fifths became pills")
	eq(AccountNum.f(acc["shardNotice"]), 1.0, "the conversion marks the notice")
	ok(not AccountNum.truthy(acc.get("heroNotice", null)), "a version 6 save is not reset again")
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	ok(l.dialog_open(), "the lobby opens with the shard notice")
	eq(l.dialog_title.text, "Star shards were converted", "it is the shard notice")
	ok(l.dialog_body.text.contains("◇ 187") and l.dialog_body.text.contains("◇ 18") and l.dialog_body.text.contains("◇ 74"),
			"it names the shards, those kept and the pills: " + l.dialog_body.text)
	_press(l.dialog_button("Close"), "close")
	eq(AccountNum.f(m.account["shardNotice"]), 0.0, "it is marked told")
	m.show_menu()
	ok(not l.dialog_open(), "the notice shows once")
	_done(m, dir)


## The notice names what was refunded (the old paths, the old chart, or both), the rank bonuses the player had and
## what the old ranks had opened that stays; its words are data (notices.json).
func test_refund_text() -> void:
	var w: Dictionary = Lobby.notices()["chart_change"]
	var paths: Array = Lobby.chart_notice_text({"refund": 1200.0}, 1200.0)
	eq(str(paths[0]), "The Meridian Chart has changed", "the title is data: " + str(w["title"]))
	ok(str(paths[1]).contains("seven cultivation paths") and not str(paths[1]).contains("old chart was cleared"), "paths only: " + str(paths[1]))
	var chart: Array = Lobby.chart_notice_text({"chartRefund": 900.0}, 900.0)
	ok(str(chart[1]).contains("larger web of smaller steps") and str(chart[1]).contains("◆ 900.")
			and not str(chart[1]).contains("paths"), "chart only: " + str(chart[1]))
	var both: Array = Lobby.chart_notice_text({"chartRefund": 900.0}, 2100.0)
	ok(str(both[1]).contains("◆ 1,200.") and str(both[1]).contains("◆ 900.")
			and str(both[1]).contains("2,100 Jade refunded"), "both, with each part: " + str(both[1]))
	ok(not str(chart[1]).contains("Renown ranks") and not str(chart[1]).contains("You keep"), "no rank part without the mark")


## A save of the port with points of the second chart (version 4): the step 4->5 pays them back, and the notice
## says the chart was cleared, not that the old paths were.
func test_chart_notice_for_the_second_chart() -> void:
	var acc: Dictionary = _fresh()
	acc["v"] = 4.0
	acc["tree"] = ["blade_t1", "blade_t2_1"]
	var r: SaveClean.Read = SaveClean.new().read(JsJson.write(acc))
	var a: Dictionary = r.account
	var paid: float = AccountNum.f(a["refund"])
	ok(paid > 0.0, "the points are paid back")
	eq(a["chartRefund"], paid, "all of it from the chart")
	var body: String = Lobby.chart_notice_text(a, paid)[1]
	ok(body.contains("old chart was cleared") and not body.contains("cultivation paths"), "chart only: " + body)


## A save from the JavaScript game at rank 10 with old chart points: the step marks it (legacyRank 9, rankNotice 1),
## refunds the chart, and the notice names the bonuses ranks 5 to 10 gave and what the old table had opened.
func test_chart_notice_for_an_old_rank() -> void:
	var acc: Dictionary = _fresh()
	acc.erase("chartRefund")
	acc["v"] = 1.0
	acc["fame"] = 18000.0
	acc["tree"] = ["body_t1"]
	var r: SaveClean.Read = SaveClean.new().read(JsJson.write(acc))
	var a: Dictionary = r.account
	eq(a["legacyRank"], 9.0, "the step keeps the rank index (rank 10)")
	eq(a["rankNotice"], 1.0, "and marks the notice")
	eq(a["chartRefund"], 15.0, "the old chart is refunded")
	var t: Array = Lobby.chart_notice_text(a, AccountNum.f(a["refund"]))
	var body: String = t[1]
	for b: String in ["The signature weapon started one level higher", "Jade Bell", "+10% Jade from every run", "+1 reroll every run"]:
		ok(body.contains(b), "names the bonus: " + b)
	ok(not body.contains("Ascent rests healed 40%"), "and not one of a rank it never reached")
	ok(body.contains("The Ascent on every trial"), "what it keeps: " + body)
	for st: int in 6:
		ok(Ranks.ascent_open(a, st), "the Ascent stays open on trial %d (the new table opens 3 at rank 10)" % (st + 1))
	for id: String in ["iron", "silk", "thunder", "swift", "beggar"]:
		ok(Vows.is_open(a, id), "the old first set stays open: " + id)
	ok(not Vows.is_open(a, "incense"), "a vow neither table gives at rank 10 stays closed")
	ok(not Ranks.ascent_open(_fresh_at(18000.0), 3), "a new save at rank 10 has the Ascent on three trials only")
	# At rank 11 the old second set had Empty Bowl, which the new table opens at rank 12.
	var need11: float = AccountNum.f((AccountContent.shared().realms[10] as Dictionary)["need"])
	var r11: Dictionary = SaveClean.new().read(JsJson.write(_old_at(need11))).account
	ok(Vows.is_open(r11, "bowl") and not Vows.is_open(_fresh_at(need11), "bowl"), "Empty Bowl is kept at rank 11")
	var said11: String = Lobby.chart_notice_text(r11, 0.0)[1]
	ok(said11.contains("The vows Empty Bowl"), "and named as kept")
	# At rank 17 the old fourth set had Single Breath, which the new table opens at rank 18.
	var r17: Dictionary = SaveClean.new().read(JsJson.write(_old_at(80000.0))).account
	ok(Vows.is_open(r17, "breath") and not Vows.is_open(_fresh_at(80000.0), "breath"), "Single Breath is kept at rank 17")
	var said17: String = Lobby.chart_notice_text(r17, 0.0)[1]
	ok(said17.contains("The vows Single Breath"), "and named as kept")
	ok(body.contains("◆ 15 Jade refunded"), "and the Jade")
	var told: AccountActions.Result = AccountActions.refund_ack(a, _ctx())
	ok(told.ok and AccountNum.f(told.account["rankNotice"]) == 0.0 and AccountNum.f(told.account["refund"]) == 0.0, "told once")
	ok(not AccountActions.refund_ack(told.account, _ctx()).ok, "and not again")
	# A JavaScript save numbered 2 (no chartRefund: the port's step never ran on it) is marked the same way.
	var js2: Dictionary = _old_at(18000.0)
	js2["v"] = 2.0
	var r2: Dictionary = SaveClean.new().read(JsJson.write(js2)).account
	eq(r2["legacyRank"], 9.0, "a JavaScript save numbered 2 keeps its rank too")
	eq(r2["rankNotice"], 1.0, "and gets the notice")
	ok(Ranks.ascent_open(r2, 5), "and the Ascent on every trial")
	# legacyRank is never above the rank the account's Renown gives.
	var high: Dictionary = _fresh_at(18000.0)
	high["legacyRank"] = 25.0
	eq(SaveClean.new().read(JsJson.write(high)).account["legacyRank"], 9.0, "a legacyRank above the Renown's rank is lowered")
	var under: Dictionary = _fresh_at(80000.0)
	under["legacyRank"] = 9.0
	eq(SaveClean.new().read(JsJson.write(under)).account["legacyRank"], 9.0, "one below it is kept")
	# A rank-4 save with no points: nothing was affected, so no notice.
	var low: Dictionary = _fresh()
	low.erase("chartRefund")
	low["v"] = 1.0
	low["fame"] = 1200.0
	var lr: Dictionary = SaveClean.new().read(JsJson.write(low)).account
	ok(not lr.has("rankNotice") and AccountNum.f(lr["refund"]) == 0.0, "an unaffected save gets no notice")
	ok(not AccountActions.refund_ack(lr, _ctx()).ok, "and refund_ack has nothing to tell")


## Without notices.json (or with a text missing or holding the wrong number of %s) the notice still has every text.
func test_notice_texts_fall_back() -> void:
	var none: Dictionary = Lobby.notice_texts({})["chart_change"]
	for k: Variant in Lobby.NOTICE_FALLBACK:
		ok(none.get(k, null) is String and str(none[k]) != "", "no file: the text %s is there" % k)
	var part: Dictionary = Lobby.notice_texts({"chart_change": {"title": "T", "chart": "no number"}})["chart_change"]
	eq(part["title"], "T", "a text the file gives is used")
	eq(part["chart"], Lobby.NOTICE_FALLBACK["chart"], "one without its %s is not")
	eq(part["close"], "Close", "and one it lacks falls back")
	var file: Dictionary = Lobby.notices()["chart_change"]
	eq(file["title"], "The Meridian Chart has changed", "the file's own texts are read")
	var hero_w: Dictionary = Lobby.notices()["hero_change"]
	for k: Variant in Lobby.HERO_FALLBACK:
		ok(str(hero_w.get(k, "")) != "", "the hero notice's text %s is there" % k)

func test_bulk_salvage_keeps_locked() -> void:
	var dir: String = GEN + "bulk_lock"
	var m: GameMain = _main(_geared(), dir)
	var l: Lobby = m.menu
	_key(m, KEY_3)
	var ids: Array[float] = _bag_ids(m.account)
	LobbyArmory.lock(l, ids[1])
	ok(AccountNum.truthy(AccountGear.item_by_id(m.account, ids[1]).get("locked", null)), "the Fine item is locked")
	_press(l.find_button("Salvage…"), "bulk")
	var tier: Button = l.dialog_button("Rare and below")
	ok(tier != null and tier.text.contains("(2 items"), "the locked item is not counted")
	var want: AccountActions.Result = AccountActions.bulk_salvage(m.account, _ctx(), 2)
	_press(tier, "rare and below")
	eq(_text(m.account), _text(want.account), "as bulk_salvage() does")
	ok(not AccountGear.item_by_id(m.account, ids[1]).is_empty(), "the locked item is kept")
	ok(AccountGear.item_by_id(m.account, ids[0]).is_empty(), "the Common item is gone")
	ok(AccountGear.item_by_id(m.account, ids[2]).is_empty(), "the Rare item is gone")
	ok(not AccountGear.item_by_id(m.account, ids[3]).is_empty(), "finer ones are kept")
	_done(m, dir)


# ---------------------------------------------------------------- Vows and the Ascent

func _extra_button(l: Lobby, prefix: String) -> Button:
	return l._find(l.dialog_extra, prefix)


func test_vows_dialog_and_ascent_info() -> void:
	var low: GameMain = _main(_fresh())
	var ll: Lobby = low.menu
	# The port's ranks open the Vows at rank 6 (Grandmaster) and the Ascent at rank 5 (Master, 2,500 Renown).
	_press(ll.find_button("誓 Vows: reach Grandmaster"), "the Vows chip before rank 6")
	ok(ll.dialog_open() and ll.dialog_body.text.contains("Vows open at rank 6 · Grandmaster"), "the dialog says where Vows open")
	ll.close_dialog()
	_press(ll.find_button("登 Ascent: reach Master"), "the Ascent chip before rank 5")
	ok(ll.dialog_body.text.contains("Reach the rank Master (2,500 Renown)"), "the dialog says where the Ascent opens")
	_done(low)
	var acc: Dictionary = _fresh()
	acc["fame"] = 2000000.0
	(acc["peril"] as Array)[0] = 1.0
	var m: GameMain = _main(acc)
	var l: Lobby = m.menu
	_press(l.find_button("誓 Vows ·"), "the Vows chip")
	eq(l.dialog_title.text, "Vows", "the Vows dialog")
	ok(l.dialog_body.text.begins_with("0 points · no limit"), "no points yet, and no limit at the last rank")
	var first: String = (AccountContent.shared().vow_defs[0] as Dictionary)["id"]
	var want: AccountActions.Result = Vows.vow_step(m.account, _ctx(), l.hero, first, 1.0)
	_press(_extra_button(l, "+"), "raise the first vow")
	eq(_text(m.account), _text(want.account), "the account is as vow_step() makes it")
	ok(l.dialog_open() and l.dialog_body.text.begins_with("1 point · no limit"), "the dialog shows the points (one point)")
	ok(l.find_button("誓 Vows ·").text.contains("pts"), "the chip too")
	# The themed look (w8.css vow-row, vow-step, vow-chip, vow-mini), from theme.json's roles.
	var plus: Button = _extra_button(l, "+")
	var box: PanelContainer = plus.get_parent().get_parent().get_parent() as PanelContainer
	ok(box != null and box.theme_type_variation == &"VowRowSworn", "the sworn vow's row is boxed in the vow colour")
	ok(plus.custom_minimum_size == Vector2(34, 34) and _extra_button(l, "−").theme_type_variation == &"GhostButton",
			"with 34 px steppers, the lower one a ghost")
	eq(GameTheme.theme().get_type_variation_base(&"VowRowSworn"), &"PanelContainer", "a role of the theme")
	eq(l.find_button("誓 Vows ·").theme_type_variation, &"VowChipButton", "the chip is lit while points are sworn")
	var tag: String = "%s %s I" % [(AccountContent.shared().vow_defs[0] as Dictionary)["glyph"], (AccountContent.shared().vow_defs[0] as Dictionary)["name"]]
	var mini: bool = false
	for n: Node in l.find_children("*", "PanelContainer", true, false):
		var pc: PanelContainer = n as PanelContainer
		if String(pc.theme_type_variation).begins_with("VowMini") and pc.get_child_count() > 0 and (pc.get_child(0) as Label).text == GameFont.shown(tag):
			mini = true
	ok(mini, "and the Courtyard tags the sworn vow")
	_press(_extra_button(l, "Clear all"), "Clear all")
	eq((m.account["vows"] as Dictionary)["on"], {}, "every vow unsworn")
	l.close_dialog()
	_press(l.find_button("登 Ascent ·"), "the Ascent chip")
	eq(l.dialog_title.text, "The Ascent", "the Ascent's dialog")
	var look_b: Button = _extra_button(l, TestAccount.stage_name(0))
	ok(look_b != null and look_b.text.contains("no climb yet"), "no climb yet")
	var start_said: bool = false
	for n: Node in l.dialog_extra.find_children("*", "Label", true, false):
		start_said = start_said or (n as Label).text.begins_with("Start  ·  no checkpoint yet")
	ok(start_said, "and no checkpoint yet")
	_done(m)


## At rank 10 the Vows dialog shows the vows still closed with the rank that opens each, and the Ascent's dialog
## lists every trial, open or with its rank.
func test_locked_vows_and_trials_name_their_rank() -> void:
	var c: AccountContent = AccountContent.shared()
	var acc: Dictionary = _fresh_at(AccountNum.f((c.realms[9] as Dictionary)["need"]))
	(acc["peril"] as Array)[0] = 1.0
	var m: GameMain = _main(acc)
	var l: Lobby = m.menu
	_press(l.find_button("誓 Vows ·"), "the Vows chip")
	ok(l.dialog_body.text.begins_with("0 of 12 points"), "the limit at rank 10: " + l.dialog_body.text.left(40))
	var said: PackedStringArray = PackedStringArray()
	for n: Node in l.dialog_extra.find_children("*", "Label", true, false):
		said.append((n as Label).text)
	var all: String = "\n".join(said)
	for id: String in ["incense", "bowl", "sealed"]:
		var k: int = Vows.open_rank(id)
		ok(not Vows.is_open(m.account, id) and all.contains("Opens at rank %d · " % (k + 1)), id + " is closed and names rank %d" % (k + 1))
	ok(Vows.is_open(m.account, "rain"), "the rain vow is open at rank 10")
	l.close_dialog()
	_press(l.find_button("登 Ascent ·"), "the Ascent chip")
	# The Ascent mode's looks (LobbyAscent): open, or the rank that opens them.
	var third: Button = _extra_button(l, TestAccount.stage_name(2))
	var fourth: Button = _extra_button(l, TestAccount.stage_name(3))
	ok(third != null and not third.disabled and third.text.contains("no climb yet"), "the third look's Ascent is open at rank 10")
	ok(fourth != null and fourth.disabled and fourth.text.contains("Opens at rank %d · " % (Ranks.ascent_rank(3) + 1)), "the fourth names its rank")
	_done(m)


## The Records page's Vows and Ascent panels (vows.js and ascent.js hallExt.records) and the hero page's best floor.
func test_records_vows_and_ascent() -> void:
	var low: GameMain = _main(_fresh())
	_key(low, KEY_7)
	var t0: String = low.menu.page_text()
	ok(not t0.contains("Highest points"), "no Vows panel before rank 6 and before any record")
	ok(t0.contains("Opens at the rank Master (2,500 Renown)"), "the Ascent panel says where it opens")
	_done(low)
	var acc: Dictionary = _fresh()
	acc["fame"] = 2000000.0
	(acc["peril"] as Array)[0] = 1.0
	var v: Dictionary = acc["vows"]
	(v["best"] as Array)[0] = 7.0
	var first: Dictionary = AccountContent.shared().vow_defs[0]
	(v["seals"] as Dictionary)[str(first["id"])] = 2.0
	var r: Dictionary = acc["ascent"]
	r["climbs"] = 3.0
	r["floors"] = 8.0
	(r["best"] as Array)[0] = 5.0
	(r["hero"] as Array)[0] = 5.0
	var m: GameMain = _main(acc)
	var l: Lobby = m.menu
	_key(m, KEY_7)
	var t: String = l.page_text()
	ok(t.contains("Highest points with which each master fell"), "the Vows panel")
	ok(t.contains(TestAccount.stage_name(0) + " 7"), "the trial's best points")
	ok(t.contains("%s %s %s" % [first["glyph"], first["name"], FightText.pips(2, (first["pts"] as Array).size())]), "the first vow's seals")
	ok(t.contains("3 climbs · 8 floors cleared"), "the climbs and floors")
	ok(t.contains(TestAccount.stage_name(0) + "  floor 5"), "the trial's best floor")
	ok(t.contains(TestAccount.stage_name(1) + "  —"), "a trial with no climb")
	ok(t.contains("Best floor per wanderer") and t.contains(TestAccount.hero_name(0) + "  floor 5"), "the best floor per wanderer")
	_key(m, KEY_2)
	ok(l.page_text().contains("Best Ascent: floor 5"), "the hero page shows the best floor")
	l.select_hero(1)
	ok(not l.page_text().contains("Best Ascent"), "not for a hero who never climbed")
	_done(m)


func test_meridians_double_click_buys() -> void:
	var dir: String = GEN + "chart2"
	var acc: Dictionary = _fresh()
	acc["jade"] = 1000.0
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	_key(m, KEY_4)
	var first: String = "blade_t2_1"
	var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage
	var pulse: LobbyChart.Pulse = st.pulse as LobbyChart.Pulse
	var can: int = 0
	for id: Variant in AccountContent.shared().chart_nodes:
		if LobbyChart.buyable(m.account, str(id)):
			can += 1
	eq(can, 6, "the six points next to the origin can be bought")
	eq(pulse.rings.size(), can, "each has a pulsing ring")
	eq(pulse.colors[0].a, 1.0, "in its branch's colour")
	# One click chooses; a second soon after buys, as the Open button does.
	LobbyChart.tap(l, first, 1000)
	eq(l.node_id, first, "a click chooses the point")
	eq(AccountNum.f(m.account["jade"]), 1000.0, "and buys nothing")
	var want: AccountActions.Result = AccountActions.tree_buy(m.account, _ctx(), first)
	LobbyChart.tap(l, first, 1400)
	eq(_text(m.account), _text(want.account), "a second click within half a second buys it, as tree_buy() does")
	eq(MeridianChart.state(m.account, first), "owned", "the point is opened")
	eq(_stored(m), JsJson.write(m.account), "the save was written")
	var b: Button = _chart_button(l, first)
	ok(b != null and (b.get_theme_stylebox("normal") as StyleBoxFlat).bg_color == LobbyChart.branch_color(MeridianChart.node(first)),
			"an opened point is filled with its branch's colour")
	var c: Button = _chart_button(l, "wind_t1_1")
	ok(c != null and (c.get_theme_stylebox("normal") as StyleBoxFlat).border_color == LobbyChart.dim(LobbyChart.branch_color(MeridianChart.node("wind_t1_1"))),
			"a point not opened is edged in its colour greyed")
	LobbyChart.tap(l, first, 1600)
	eq(_text(m.account), _text(want.account), "a third click buys nothing more")
	# Too slow: two clicks.
	var next: String = "blade_t2_2"
	var jade: float = AccountNum.f(m.account["jade"])
	LobbyChart.tap(l, next, 5000)
	LobbyChart.tap(l, next, 5000 + LobbyChart.DOUBLE_MS + 1)
	eq(AccountNum.f(m.account["jade"]), jade, "two clicks far apart buy nothing")
	LobbyChart.tap(l, next, 5000 + LobbyChart.DOUBLE_MS + 200)
	eq(MeridianChart.state(m.account, next), "owned", "the click after the second, soon enough, buys it")
	# A sealed point: a double click only chooses it.
	var before: String = _text(m.account)
	LobbyChart.tap(l, "blade_k", 9000)
	LobbyChart.tap(l, "blade_k", 9100)
	eq(_text(m.account), before, "a sealed point is not bought")
	eq(l.node_id, "blade_k", "but chosen")
	# The point's own button, pressed twice at once (a double click; a double tap comes as the same presses).
	var third: String = "wind_t1_1"
	var target: Button = _chart_button(l, third)
	var sealed: Button = _chart_button(l, "blade_k")
	target.pressed.emit()
	ok(target == _chart_button(l, third), "the second press lands on the same live button, even within one frame")
	ok(target.button_pressed and not sealed.button_pressed, "only the new choice stays selected")
	ok(l.find_button("Open for") != null, "the new point's details update immediately")
	target.pressed.emit()
	eq(MeridianChart.state(m.account, third), "owned", "a double click on a point's button buys it")
	_done(m, dir)


## The chart's prestige layers on the page: the base chart's tab shows only the base chart and lists every branch's
## layers, the Prestige tab (or a branch's chip in that list) shows a branch's layer alone with its points drawn
## larger, a branch not all owned shows what opens it, Wind has none, a double click buys a layer's point (as
## prestige_buy() does), the last point of a layer opens the next, and the total bonuses count the layers.
func test_meridians_prestige_layers() -> void:
	var dir: String = GEN + "chart3"
	var acc: Dictionary = _fresh()
	var blade: Array = []
	for id: Variant in AccountContent.shared().chart_nodes:
		if int(AccountContent.num(AccountContent.shared().chart_nodes[id] as Dictionary, "branch")) == ChartPrestige.branch_index("blade"):
			blade.append(id)
	acc["tree"] = blade
	acc["jade"] = 2.0e6
	var m: GameMain = _main(acc, dir)
	var l: Lobby = m.menu
	_key(m, KEY_4)
	eq(l.chart_layer, "", "the page opens on the base chart")
	ok(_chart_button(l, "blade_t2_1") != null and _chart_button(l, "blade_p1") == null, "which shows no prestige layer")
	ok(l.page_text().contains("风 Wind · no prestige"), "Wind has no prestige")
	ok(l.page_text().contains("体 Body · own every point to open ("), "a branch not all owned shows what opens it")
	ok(l.page_text().contains("刃 Blade · Prestige 1 · 0 / 14"), "an owned branch shows its first layer")
	ok(str(l.badges().get("tree", "")) == "•", "the page is marked: something can be bought")
	ok(l.find_button("Prestige  •") != null, "and so is the Prestige tab")
	_press(l.find_button("Prestige"), "the Prestige tab")
	eq(l.chart_layer, "blade", "the Prestige tab opens on the first branch whose base is all owned")
	ok(l.page_text().contains("刃 Blade · Prestige 1"), "named over the side panel")
	ok(l.find_button("刃 Blade  •") != null, "its chip marked: a point can be bought")
	var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage
	eq((st.pulse as LobbyChart.Pulse).rings.size(), 1, "only the gate can be bought")
	ok(_chart_button(l, "blade_p1") != null and _chart_button(l, "blade_t2_1") == null, "the layer is drawn alone")
	eq(_chart_button(l, "blade_p1").text, "", "a minor point is a plain circle")
	eq(_chart_button(l, "blade_p10").text, "刃", "a major point carries its branch's character")
	eq((st.view.get_child(0) as LobbyChart.Lines).rings.size(), 1, "the keystone has its second ring")
	ok(is_equal_approx(_chart_button(l, "blade_p1").size.x, LobbyChart.SIDE_MINOR * LobbyChart.LAYER_SIDE_K), "a layer's points are drawn larger")
	eq(LobbyChart.fit_k(l), 1.0, "and the layer fills its window at zoom 1")
	var want: AccountActions.Result = AccountActions.prestige_buy(m.account, _ctx(), "blade", "blade_p1")
	LobbyChart.tap(l, "blade_p1", 1000)
	ok(st == l.chart_stage and _chart_button(l, "blade_p1").button_pressed, "prestige selection keeps the chart and marks the point")
	LobbyChart.tap(l, "blade_p1", 1300)
	eq(_text(m.account), _text(want.account), "a double click buys the point, as prestige_buy() does")
	eq(_stored(m), JsJson.write(m.account), "the save was written")
	ok(l.page_text().contains("Layer 1: 1 / 14 opened"), "the layer's progress shows")
	ok(l.page_text().contains("layer 2 starts at ◆ 27,000 a point"), "and the next layer's first price")
	# The whole layer.
	var guard: int = 0
	while ChartPrestige.layer(m.account, "blade") == 1 and guard < 30:
		guard += 1
		for p: Variant in ChartPrestige.points("blade"):
			var pid: String = str((p as Dictionary)["id"])
			if ChartPrestige.state(m.account, "blade", pid) == "open":
				LobbyChart.select(l, pid)
				_press(l.find_button("Open for"), "open " + pid)
				break
	eq(ChartPrestige.layer(m.account, "blade"), 2, "the last point of the layer opens the next")
	ok(l.page_text().contains("刃 Blade · Prestige 2"), "the title shows layer 2")
	ok(l.flash_label.text.begins_with("Prestige 1 complete"), "and says so")
	ok(l.page_text().contains("Blade's prestige gives"), "the branch's layers are added up")
	# Another branch's layer, sealed.
	_press(l.find_button("福 Fortune"), "the Fortune chip")
	eq(l.chart_layer, "fortune", "the next branch")
	ok(l.page_text().contains("Sealed. Own every point of the Fortune branch"), "a sealed layer says what opens it")
	ok(((l.chart_stage as LobbyChart.Stage).pulse as LobbyChart.Pulse).rings.is_empty(), "and nothing on it can be bought")
	# Back to the base chart: its totals count the layer; a chip in its list opens that branch's layer.
	_press(l.find_button("Meridian Chart"), "the base chart's tab")
	eq(l.chart_layer, "", "the base chart again")
	var dmg: float = AccountNum.f(MeridianChart.totals(m.account)["dmg"])
	ok(l.page_text().contains(JsNum.num_text(dmg)), "the total bonuses count the layer (damage %s)" % JsNum.num_text(dmg))
	_press(l.find_button("刃 Blade · Prestige 2"), "Blade's chip in the list")
	eq(l.chart_layer, "blade", "opens Blade on the Prestige tab")
	_press(l.find_button("Meridian Chart"), "the base chart's tab")
	_press(l.find_button("Prestige"), "the Prestige tab again")
	eq(l.chart_layer, "blade", "opens on the branch shown last")
	_press(l.find_button("Meridian Chart"), "the base chart's tab")
	# The reset refunds the layers too.
	var spent: float = MeridianChart.spent(m.account)
	var jade: float = AccountNum.f(m.account["jade"])
	_press(l.find_button("Reset the chart"), "reset")
	_press(l.dialog_button("Reset and refund"), "confirm")
	eq(AccountNum.f(m.account["jade"]), jade + spent, "the reset refunds the base points and the layers")
	ok(not m.account.has(ChartPrestige.KEY), "and closes the layers")
	eq(l.chart_layer, "", "and shows the base chart again")
	_done(m, dir)


## One redraw of the Meridians page with the whole chart opened (every point owned, so every state and line is the
## owned kind): timed, for the record (headless desktop), and held to a generous bound.
func test_chart_redraw_time() -> void:
	var acc: Dictionary = _fresh()
	var all: Array = []
	for id: Variant in AccountContent.shared().chart_nodes:
		if str(id) != MeridianChart.ROOT:
			all.append(str(id))
	acc["tree"] = all
	acc["jade"] = 1.0e6
	var m: GameMain = _main(acc)
	var l: Lobby = m.menu
	_key(m, KEY_4)
	eq(l.page, "tree", "the chart is open")
	eq(MeridianChart.owned_set(l.account).size(), AccountContent.shared().chart_nodes.size(), "every point is owned")
	var times: Array[float] = []
	for i: int in 5:
		var t0: int = Time.get_ticks_usec()
		l.refresh()
		times.append((Time.get_ticks_usec() - t0) / 1000.0)
	times.sort()
	print("INFO chart redraw, whole chart owned (%d points): median %.1f ms, best %.1f ms, worst %.1f ms (headless desktop)" % [
		AccountContent.shared().chart_nodes.size(), times[2], times[0], times[4]])
	ok(times[2] < 1000.0, "a redraw takes well under a second: %.1f ms" % times[2])
	_done(m)


## The chart's button for point id, or null.
func _chart_button(l: Lobby, id: String) -> Button:
	var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage
	if st == null:
		return null
	for ch: Node in st.view.get_children():
		if ch is Button and ch.get_meta("chart_id", "") == id:
			return ch as Button
	return null


func test_meridians_zoom_and_pan() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	_key(m, KEY_4)
	var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage
	ok(st != null, "the chart has its window")
	var fit: float = LobbyChart.fit_k()
	ok(fit < 1.0 and fit >= LobbyChart.K_MIN, "the window is shorter than the chart: it shows whole at %s" % fit)
	var home: Vector2 = LobbyChart.view_size() / 2.0 - LobbyChart._centre() * fit
	eq(st.view.scale.x, Vector2(fit, 0.0).x, "the whole chart shows at first")
	ok(st.view.position.is_equal_approx(home), "centred: %s" % st.view.position)
	var minor: Button = _chart_button(l, "blade_t2_1")
	ok(LobbyChart.SIDE_MINOR * minor.scale.x * fit >= float(LobbyChart.MIN_PX["minor"]) - 0.01, "at Fit a minor point is still %s pixels across" % (LobbyChart.SIDE_MINOR * minor.scale.x * fit))
	ok(minor.scale.x > 1.0 and minor.pivot_offset.is_equal_approx(minor.size / 2.0), "grown about its centre")
	ok((minor.position + minor.size / 2.0).is_equal_approx(st.centres[st.buttons.find(minor)]), "which is its place")
	_press(l.find_button("+"), "zoom in")
	ok(is_equal_approx(st.view.scale.x, fit * LobbyChart.STEP), "+ zooms in by 1.35")
	_press(l.find_button("−"), "zoom out")
	ok(is_equal_approx(st.view.scale.x, fit), "− zooms back out")
	for i: int in 3:
		_press(l.find_button("−"), "zoom out more")
	ok(is_equal_approx(st.view.scale.x, LobbyChart.K_MIN), "no further out than K_MIN")
	for i: int in 16:
		_key(m, KEY_EQUAL)
	ok(is_equal_approx(st.view.scale.x, LobbyChart.K_MAX), "= zooms in, no further than K_MAX")
	ok(minor.scale.x == 1.0, "zoomed in, a point is its own size (%s)" % minor.size)
	var before: Vector2 = st.view.position
	_key(m, KEY_LEFT)
	ok(st.view.position.is_equal_approx(before + Vector2(LobbyChart.KEY_PAN, 0.0)), "the left arrow moves the chart 60 pixels right")
	_key(m, KEY_MINUS)
	ok(st.view.scale.x < LobbyChart.K_MAX, "- zooms out")
	_press(l.find_button("Fit"), "fit")
	eq(st.view.scale.x, Vector2(fit, 0.0).x, "Fit shows the whole chart")
	ok(is_equal_approx(LobbyChart.SIDE_MINOR * minor.scale.x * fit, float(LobbyChart.MIN_PX["minor"])), "and the minor points grow back to their least size")
	ok(st.view.position.is_equal_approx(home), "and centres it")
	# The wheel zooms about the pointer: the chart point under it stays put.
	var at: Vector2 = Vector2(150.0, 200.0)
	var wheel: InputEventMouseButton = InputEventMouseButton.new()
	wheel.button_index = MOUSE_BUTTON_WHEEL_UP
	wheel.pressed = true
	var under: Vector2 = st.view.get_transform().affine_inverse() * at
	ok(st.handle(wheel, at), "the wheel is used")
	ok(st.view.scale.x > fit, "the wheel up zooms in")
	ok(at.distance_to(st.view.get_transform() * under) < 0.001, "the point under the pointer stays")
	# A drag pans, and a press that moved picks no point.
	_press(l.find_button("Fit"), "fit again")
	var down: InputEventMouseButton = InputEventMouseButton.new()
	down.button_index = MOUSE_BUTTON_LEFT
	down.pressed = true
	st.handle(down, at)
	var move: InputEventMouseMotion = InputEventMouseMotion.new()
	move.relative = Vector2(-30.0, 0.0)
	st.handle(move, at)
	ok(st.view.position.is_equal_approx(home + Vector2(-30.0, 0.0)), "a drag of 30 pixels moves the chart 30 pixels")
	LobbyChart._pick(l, st, "blade_t2_1")
	eq(l.node_id, "", "a drag picks no point")
	st.handle(down, at)
	move.relative = Vector2(3.0, 3.0)
	st.handle(move, at)
	move.relative = Vector2(-3.0, -3.0)
	st.handle(move, at)
	ok(st.moved < LobbyChart.DRAG, "a finger wobbling around the same point can still tap")
	move.relative = Vector2(-30.0, 0.0)
	LobbyChart._pick(l, st, "blade_t2_1")
	eq(l.node_id, "blade_t2_1", "a plain press picks it")
	ok(l.chart_tap_ms >= 0, "the next tap can confirm this point")
	st.handle(down, at)
	st.handle(move, at)
	ok(l.chart_tap_ms < 0, "panning cancels the first tap even if the drag releases outside the point")
	_press(l.find_button("Fit"), "reset the view")
	LobbyChart.pan(l, Vector2(-30.0, 0.0))
	l.refresh()
	# The view stays when the page is built again; a branch chip centres on its branch.
	st = l.chart_stage as LobbyChart.Stage
	ok(st.view.position.is_equal_approx(home + Vector2(-30.0, 0.0)), "the view is kept across a refresh")
	var br: Dictionary = AccountContent.shared().chart_branches[0]
	_press(l.find_button("%s %s" % [br["glyph"], br["name"]]), "branch chip")
	ok(is_equal_approx(st.view.scale.x, LobbyChart.FOCUS_K), "a branch chip zooms to FOCUS_K")
	_key(m, KEY_ESCAPE)
	eq(l.node_id, "", "Esc still lets go of the point")
	_done(m)


## The folder's files and their text, to show that nothing was written.
func _files(dir: String) -> String:
	var out: PackedStringArray = PackedStringArray()
	for name: String in DirAccess.get_files_at(dir):
		out.append(name + "=" + FileAccess.get_file_as_string(dir.path_join(name)))
	return "\n".join(out)


func _load_file(m: GameMain, dir: String, jade: float) -> void:
	var l: Lobby = m.menu
	var acc: Dictionary = _fresh()
	acc["jade"] = jade
	acc["fame"] = 2000.0
	FileAccess.open(dir.path_join("other.json"), FileAccess.WRITE).store_string(SaveImport.file_text(acc, SaveImport.iso_text(1766200000000.0)))
	l.import_path = ProjectSettings.globalize_path(dir).path_join("other.json")
	OS.delay_msec(3)
	_press(l.find_button("Load from a file"), "load a save file")
	_press(l.dialog_button("Load it"), "load it")


func test_save_page_undo() -> void:
	var dir: String = GEN + "save_undo"
	var start: Dictionary = _fresh()
	start["jade"] = 5.0
	var m: GameMain = _main(start, dir)
	var l: Lobby = m.menu
	_key(m, KEY_9)
	ok(l.find_button("Undo") == null, "no Undo before a load")
	ok(m.store.write(m.account, m.account_ctx()), "a save is stored first")
	var first: String = _stored(m)
	_load_file(m, dir, 777.0)
	eq(AccountNum.f(m.account["jade"]), 777.0, "loaded")
	eq(l.dialog_title.text, "Progress loaded", "the load says so, with an Undo")
	_press(l.dialog_button("Undo"), "Undo from the notice")
	eq(l.dialog_title.text, "Undo the last load?", "the Undo asks first")
	ok(l.dialog_body.text.contains("Before the load") and l.dialog_body.text.contains("This puts back the progress"), "with the comparison")
	_press(l.dialog_button("Cancel"), "cancel")
	eq(AccountNum.f(m.account["jade"]), 777.0, "Cancel changes nothing")
	ok(l.page_text().contains("You loaded a save on "), "the Save page offers the Undo")
	# A second load before playing keeps the first Undo.
	_load_file(m, dir, 888.0)
	_press(l.dialog_button("OK"), "OK")
	eq(AccountNum.f(m.account["jade"]), 888.0, "the second load is played")
	var loaded: String = _stored(m)
	OS.delay_msec(3)
	_press(l.find_button("Undo"), "Undo on the page")
	_press(l.dialog_button("Undo"), "Undo")
	eq(AccountNum.f(m.account["jade"]), 5.0, "the progress from before the first load is back")
	eq(_stored(m), first, "the save holds it byte for byte")
	eq(l.account, m.account, "and the page shows it")
	# The Undo can itself be undone.
	OS.delay_msec(3)
	_press(l.find_button("Undo"), "undo the Undo")
	_press(l.dialog_button("Undo"), "Undo again")
	eq(_stored(m), loaded, "the progress the Undo replaced is back")
	# A held store writes nothing.
	var files: String = _files(dir)
	m.store.writable = false
	m.store.held = "newer"
	_press(l.find_button("Undo"), "Undo while held")
	_press(l.dialog_button("Undo"), "Undo")
	ok(l.flash_label.text.begins_with("Could not undo"), "a held save refuses the Undo")
	eq(_files(dir), files, "and nothing was written")
	m.store.writable = true
	m.store.held = ""
	# A run played since a load ends the offer (an Undo's own Undo stays for the week, as in saves.js).
	_load_file(m, dir, 999.0)
	_press(l.dialog_button("OK"), "OK")
	ok(l.find_button("Undo") != null, "a fresh load offers its Undo")
	var totals: Dictionary = m.account["totals"]
	totals["runs"] = AccountNum.f(totals.get("runs", 0.0)) + 1.0
	l.refresh()
	ok(l.find_button("Undo") == null, "after a run no Undo is offered")
	_done(m, dir)


## The Undo record (saves.js savApply and savUndo) is kept beside the save as sworntotheend.saves.undo, with saves.js's
## layout, so it is still offered after the program is closed and opened again; it ends after a week.
func test_the_undo_survives_a_restart() -> void:
	var dir: String = GEN + "undo_restart"
	var start: Dictionary = _fresh()
	start["jade"] = 5.0
	var m: GameMain = _main(start, dir)
	var l: Lobby = m.menu
	_key(m, KEY_9)
	ok(m.store.write(m.account, m.account_ctx()), "a save is stored first")
	var first: String = _stored(m)
	_load_file(m, dir, 777.0)
	_press(l.dialog_button("OK"), "OK")
	var file: String = dir.path_join(SaveStore.UNDO_KEY + ".json")
	ok(FileAccess.file_exists(file), "the Undo is kept as sworntotheend.saves.undo")
	ok(not FileAccess.file_exists(file + ".tmp"), "written through a temporary file that is gone")
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(file))
	ok(p.ok and p.value is Dictionary, "as save text")
	var rec: Dictionary = p.value
	eq(rec.keys(), ["at", "keys", "after"], "with saves.js's fields in its order")
	var keys: Dictionary = rec["keys"]
	eq(keys.keys(), ["mistbound.survival.v1", "mistbound.gfx.v1", "mistbound.audio.v1", "mistbound.survival.v1.unreadable"],
			"each of saves.js's keys")
	eq(keys["mistbound.survival.v1"], first, "the progress from before the load, byte for byte")
	eq(keys["mistbound.survival.v1.unreadable"], null, "no unreadable save was set aside")
	eq(keys["mistbound.audio.v1"], null, "no sound setting was stored before the load")
	eq(JsJson.write(rec["after"]), JsJson.write(GameMain.undo_after(m.account)), "and what the load put in place")
	# The program is closed and opened again: a new store over the same folder.
	m.store = SaveStore.new(dir)
	m.account = m.store.load_account(_ctx())
	l.account = m.account
	l.refresh()
	ok(m.undo_shown(), "the Undo is still offered after a restart")
	ok(l.page_text().contains("You loaded a save on "), "on the Save page")
	eq(m.undo_text(), first, "with the progress from before the load")
	# A sound setting stored since the load: the record holds none, so the Undo removes it (saves.js savUndo).
	var snd: String = "{\"master\":0.2,\"music\":0.55,\"effects\":0.7,\"mute\":true}"
	m.settings.apply_loaded_audio(snd)
	OS.delay_msec(3)
	_press(l.find_button("Undo"), "Undo after the restart")
	_press(l.dialog_button("Undo"), "Undo")
	eq(AccountNum.f(m.account["jade"]), 5.0, "the progress from before the load is back")
	eq(_stored(m), first, "byte for byte")
	eq(m.settings.read(GameSettings.AUDIO_KEY), "", "the sound setting the record did not hold is removed")
	ok(m.settings.master == 0.7 and not m.settings.mute, "and the default sound is played")
	p = JsJson.parse(FileAccess.get_file_as_string(file))
	rec = p.value
	eq(rec.keys(), ["at", "keys"], "the Undo's own record has no after (saves.js savUndo)")
	ok(m.undo_shown(), "so the Undo can be undone")
	eq(str((rec["keys"] as Dictionary)["mistbound.audio.v1"]), snd, "holding the sound setting it removed")
	eq(m.undo_load(), "", "undo the Undo")
	eq(m.settings.read(GameSettings.AUDIO_KEY), snd, "which puts the sound setting back")
	ok(m.settings.master == 0.2 and m.settings.mute, "and plays it")
	p = JsJson.parse(FileAccess.get_file_as_string(file))
	rec = p.value
	# A week after the load the offer ends; before that it stays.
	var now: float = SaveStore.now_ms()
	rec["at"] = now - 7.0 * 864e5 - 1000.0
	eq(m.store.undo_write(JsJson.write(rec)), "", "an old record")
	ok(not m.undo_shown(), "is no longer offered after seven days")
	l.refresh()
	ok(not l.page_text().contains("You loaded a save on "), "and the page has no Undo")
	rec["at"] = now - 6.0 * 864e5
	m.store.undo_write(JsJson.write(rec))
	ok(m.undo_shown(), "six days on it still is")
	# A record that does not hold a readable account is not offered (saves.js savUndoRead).
	(rec["keys"] as Dictionary)["mistbound.survival.v1"] = "{not a save"
	m.store.undo_write(JsJson.write(rec))
	ok(not m.undo_shown() and m.undo_text() == "", "a broken record is not offered")
	_done(m, dir)


## On the web the record is kept in the browser's storage under this build's own key, never the browser game's.
func test_the_undo_on_the_web() -> void:
	var mem: WebStorage = WebStorage.new()
	var start: Dictionary = _fresh()
	start["jade"] = 5.0
	var m: GameMain = _main(start)
	m.store = WebSaveStore.new(mem)
	ok(m.store.write(m.account, m.account_ctx()), "a save is stored first")
	var first: String = str(mem.items[WebSaveStore.KEY])
	var acc: Dictionary = _fresh()
	acc["jade"] = 777.0
	eq(m.load_save(acc, JsJson.write(acc)), "", "a save is loaded")
	ok(mem.items.has(WebSaveStore.KEY + ".saves.undo"), "the Undo is kept under this build's key")
	ok(not mem.items.has("mistbound.saves.undo"), "not the browser game's mistbound.saves.undo")
	m.store = WebSaveStore.new(mem)
	m.account = m.store.load_account(_ctx())
	ok(m.undo_shown(), "after the page is opened again the Undo is offered")
	eq(m.undo_load(), "", "and works")
	eq(AccountNum.f(m.account["jade"]), 5.0, "the progress from before the load is back")
	eq(str(mem.items[WebSaveStore.KEY]), first, "byte for byte")
	# A failed write of the record refuses the load and changes nothing.
	mem.fail_writes = true
	eq(m.load_save(acc, JsJson.write(acc)).begins_with("The save could not be written"), true, "a full storage refuses the load")
	eq(str(mem.items[WebSaveStore.KEY]), first, "and the save is as it was")
	mem.fail_writes = false
	_done(m)


## saves.js hallExt.court: a held save puts a "Not saving" chip in the Courtyard that opens the Save page.
func test_the_not_saving_chip() -> void:
	var mem: WebStorage = WebStorage.new()
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	m.store = WebSaveStore.new(mem)
	l.open_page("court")
	ok(l.find_button("存 Not saving") == null, "no chip while the save is written")
	m.store.writable = false
	m.store.held = "newer"
	l.open_page("court")
	_press(l.find_button("存 Not saving"), "the chip while the save is held")
	eq(l.page, "saves", "it opens the Save page")
	ok(l.page_text().contains("Your progress is not being saved"), "which says why")
	_done(m)


func test_rank_rewards_notice() -> void:
	var dir: String = GEN + "rank_notice"
	var m: GameMain = _main(_fresh(), dir)
	var l: Lobby = m.menu
	var acc: Dictionary = _fresh()
	acc["fame"] = 60000.0
	FileAccess.open(dir.path_join("account.json"), FileAccess.WRITE).store_string(JsJson.write(acc))
	m.store = SaveStore.new(dir)
	m.account = m.store.load_account(_ctx())
	ok(not m.store.rank_notes.is_empty(), "reading the save paid rank gifts")
	m.show_menu()
	eq(l.dialog_title.text, "Rewards of your Renown", "the lobby tells them")
	ok(l.dialog_body.text.contains("Your Renown has earned these ranks and gifts:") and l.dialog_body.text.contains("Rank "), "listing each rank: " + l.dialog_body.text)
	_press(l.dialog_button("View ranks"), "view ranks")
	eq(l.page, "ranks", "the notice leads to the ranks")
	m.show_menu()
	ok(not l.dialog_open(), "the notice shows once")
	_done(m, dir)


func test_how_to_play() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	l.help()
	eq(l.dialog_title.text, "How to play", "the ? button opens How to play")
	eq(l.dialog_kicker.text, "SURVIVE 5:00 · DEFEAT THE MASTER", "with the run's length")
	for t: Variant in Lobby.HELP_TOPICS:
		var a: Array = t
		ok(l.dialog_body.text.contains(str(a[2])) and l.dialog_body.text.contains(str(a[3])), "topic " + str(a[2]))
	_press(l.dialog_button("Close"), "close")
	ok(not l.dialog_open(), "Close shuts it")
	_done(m)


func test_load_wording_on_the_web_store() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	var mem: WebStorage = WebStorage.new()
	var browser: Dictionary = _fresh()
	browser["jade"] = 3.0
	mem.items[WebSaveStore.BROWSER_KEY] = JsJson.write(browser)
	m.store = WebSaveStore.new(mem)
	m.account = m.store.load_account(_ctx())
	l.set_account(m.account)
	_key(m, KEY_9)
	var other: Dictionary = _fresh()
	other["jade"] = 777.0
	l.code_in = SaveImport.code(SaveImport.file_text(other, SaveImport.iso_text(1766200000000.0)))
	_press(l.find_button("Load this code"), "load a code over the browser game's save")
	eq(l.dialog_title.text, "Load this progress?", "asked")
	ok(l.dialog_body.text.contains("You can undo it afterwards.") and not l.dialog_body.text.contains("before-load"),
			"no copy is promised when only the browser game's save is there, but the Undo is: " + l.dialog_body.text)
	_press(l.dialog_button("Load it"), "load it")
	ok(l.dialog_button("Undo") != null, "and offered")
	eq(str(mem.items[WebSaveStore.BROWSER_KEY]), JsJson.write(browser), "the browser game's save is untouched")
	l.close_dialog()
	l.code_in = SaveImport.code(SaveImport.file_text(browser, SaveImport.iso_text(1766200000000.0)))
	_press(l.find_button("Load this code"), "load again, over this build's own save")
	ok(l.dialog_body.text.contains("Undo will go back to the progress you had before your last load") and l.dialog_body.text.contains(WebSaveStore.KEY + ".before-load-<time>"),
			"now a copy is kept, and the dialog says so, with the first load's Undo kept: " + l.dialog_body.text)
	l.close_dialog()
	_done(m)


func test_rank_notice_after_a_load_and_an_undo() -> void:
	var dir: String = GEN + "rank_load"
	var m: GameMain = _main(_fresh(), dir)
	var l: Lobby = m.menu
	_key(m, KEY_9)
	ok(m.store.write(m.account, m.account_ctx()), "a save is stored first")
	var rich: Dictionary = _fresh()
	rich["fame"] = 60000.0
	FileAccess.open(dir.path_join("rich.json"), FileAccess.WRITE).store_string(SaveImport.file_text(rich, SaveImport.iso_text(1766200000000.0)))
	l.import_path = ProjectSettings.globalize_path(dir).path_join("rich.json")
	_press(l.find_button("Load from a file"), "load a save with rank gifts owed")
	_press(l.dialog_button("Load it"), "load it")
	eq(l.dialog_title.text, "Progress loaded", "the load says so first")
	_press(l.dialog_button("OK"), "OK")
	eq(l.dialog_title.text, "Rewards of your Renown", "then the rank gifts the loaded save paid")
	ok(m.store.rank_notes.is_empty(), "told once")
	l.close_dialog()
	m.show_menu()
	ok(not l.dialog_open(), "not again at the next lobby")
	_done(m, dir)


func test_chart_ignores_the_mouse_under_a_dialog() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	_key(m, KEY_4)
	var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage
	l.help()
	var wheel: InputEventMouseButton = InputEventMouseButton.new()
	wheel.button_index = MOUSE_BUTTON_WHEEL_UP
	wheel.pressed = true
	ok(not st.handle(wheel, Vector2(100.0, 100.0)), "the wheel is left to the dialog")
	var down: InputEventMouseButton = InputEventMouseButton.new()
	down.button_index = MOUSE_BUTTON_LEFT
	down.pressed = true
	st.handle(down, Vector2(100.0, 100.0))
	var move: InputEventMouseMotion = InputEventMouseMotion.new()
	move.relative = Vector2(-40.0, 0.0)
	st.handle(move, Vector2.ZERO)
	_key(m, KEY_EQUAL)
	eq(st.view.scale.x, Vector2(LobbyChart.fit_k(), 0.0).x, "no zoom under a dialog (the scale is kept in 32 bits)")
	ok(st.view.position.is_equal_approx(LobbyChart.view_size() / 2.0 - LobbyChart._centre() * LobbyChart.fit_k()), "and no pan")
	_done(m)
