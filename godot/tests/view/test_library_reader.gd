extends PortTest


func test_library_selection_keeps_the_list_and_hides_unseen_levels() -> void:
	var l: Lobby = Lobby.new()
	var acc: Dictionary = SaveClean.new().fresh()
	(acc["seen"] as Dictionary)["sword"] = true
	l.set_account(acc)
	l.open_page("library")
	var sword: Button = l.find_button(LobbyText.art_name("sword"))
	var hidden: Button = l.find_button("Undiscovered")
	ok(sword != null and hidden != null, "seen and unseen weapons are listed")
	if sword != null and hidden != null:
		var list: Node = sword.get_parent()
		ok(list.get_parent() is ScrollContainer, "only the list scrolls when browsing entries")
		ok(sword.button_pressed and l.page_text().contains("Level progression"), "a known weapon starts selected")
		hidden.pressed.emit()
		ok(hidden == l.find_button("Undiscovered") and sword.get_parent() == list, "selecting an entry preserves the list and focus targets")
		ok(hidden.button_pressed and not sword.button_pressed, "only the newly selected entry is highlighted")
		ok(not l.page_text().contains("Level progression"), "an undiscovered weapon hides levels")
		sword.pressed.emit()
		ok(sword.button_pressed and l.page_text().contains("Level progression"), "returning restores levels")
		sword.pressed.emit()
		ok(sword.button_pressed, "reselecting does not collapse the reader")
	for tab: Array in LobbyBooks.LIB_TABS:
		LobbyBooks.set_tab(l, str(tab[0]))
		ok(not l.lib_open.is_empty(), "%s has an initial selection" % str(tab[1]))
		if l.lib_tab == "union":
			ok(l.page_text().contains("both awakened"), "unknown unions keep their recipes")
		elif l.lib_tab == "manual":
			ok(l.page_text().contains("Pages drop"), "manuals show page sources")
	l.free()
