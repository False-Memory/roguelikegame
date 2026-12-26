extends PortTest


func test_claim_states_reserve_the_same_space() -> void:
	var l: Lobby = Lobby.new()
	var row: HBoxContainer = HBoxContainer.new()
	LobbyBooks._bounty_action(l, row, false, false, "Claim", func() -> void: pass)
	LobbyBooks._bounty_action(l, row, true, false, "Claim reward", func() -> void: pass)
	LobbyBooks._bounty_action(l, row, true, true, "Claim", func() -> void: pass)
	var button: Button = row.get_child(1) as Button
	ok(button != null and button.text == "Claim reward", "only a ready unclaimed reward is a button")
	for i: int in [0, 2]:
		var status: Label = row.get_child(i) as Label
		ok(status != null and status.get_combined_minimum_size() == button.get_combined_minimum_size(),
				"the status occupies the same space as the action")
	row.free()
	l.free()


func test_rank_history_follows_the_current_rank_and_next_unlock() -> void:
	var m: GameMain = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	m.account = SaveClean.new().fresh()
	m.account["fame"] = 44470.0
	m.setup()
	var before: String = JsJson.write(m.account)
	m.menu.open_page("records")
	m.menu.open_page("ranks")
	var text: String = m.menu.page_text()
	var rank: int = AccountProgress.rank_index(m.account)
	var current: int = text.find(LobbyText.realm_name(rank))
	var next: int = text.find(LobbyText.realm_name(rank + 1))
	var history: int = text.find("Earlier ranks reached")
	ok(current >= 0 and next > current and history > next, "current rank and next unlock precede the history")
	for k: int in rank:
		ok(text.find(LobbyText.realm_name(k), history) >= 0, "the reward history keeps rank %d" % (k + 1))
	eq(JsJson.write(m.account), before, "browsing progression leaves the account untouched")
	m.free()
