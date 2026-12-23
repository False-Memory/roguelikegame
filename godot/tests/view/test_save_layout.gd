extends PortTest


func test_show_code_keeps_the_same_paste_field_and_file_controls() -> void:
	var main: GameMain = GameMain.new()
	main.account = SaveClean.new().fresh()
	main.setup()
	var l: Lobby = main.menu
	l.code_in = "unfinished paste"
	l.open_page("saves")
	var original: VBoxContainer = l.body
	var load_file: Button = l.find_button("Load from a file")
	var fields: Array[Node] = original.find_children("*", "TextEdit", true, false)
	eq(fields.size(), 2, "the two code fields have space before revealing a code")
	var copy: Button = l.find_button("Copy save code")
	ok(copy.disabled, "cannot copy an empty code")
	l.find_button("Show save code").pressed.emit()
	ok(l.body == original, "showing a code leaves page and scroll contents in place")
	ok(l.find_button("Load from a file") == load_file, "the file controls stay in place")
	ok(not copy.disabled, "copy is enabled once a code is ready")
	if fields.size() == 2:
		var out: TextEdit = fields[0] as TextEdit
		var inp: TextEdit = fields[1] as TextEdit
		ok(not out.editable and out.text.begins_with("W1"), "the export is read-only")
		ok(inp.editable and inp.text == "unfinished paste", "an unfinished import stays editable")
	main.free()
