extends PortTest
## The cloud save's rules (CloudRules): the player's title, the body sent to the server and the checks the server
## makes on it, the server's answers read through the project's own save reading, and when a page load may carry
## on without asking (the mark of what the cloud last confirmed). The page, the server and the sign-in are checked
## by tests/godot/cloud-check.cjs in a headless browser.


func _acc(id: String, n: float, jade: float) -> Dictionary:
	var a: Dictionary = SaveClean.new().fresh()
	a["jade"] = jade
	a["sav"] = {"id": id, "n": n}
	return a


func test_a_title_and_body() -> void:
	eq(CloudRules.title(11.0), "Player #000011", "the player's number, six digits")
	eq(CloudRules.title(1234567.0), "Player #1234567", "more digits stay")
	eq(CloudRules.title(-1.0), "Cloud save", "no number yet")
	var text: String = JsJson.write(SaveClean.new().fresh())
	var body: String = CloudRules.put_body(3.0, text)
	eq(body, "{\"revision\":3,\"progress\":" + text + "}", "the save text is sent as it is, after the revision")
	eq(CloudRules.put_body(-1.0, text), "", "no body without a revision")
	eq(CloudRules.put_body(1.5, text), "", "nor with a revision that is not whole")
	eq(CloudRules.refused(text), "", "a fresh account passes the server's checks")
	ok(CloudRules.refused("{bad") != "", "an unreadable text is refused")
	ok(CloudRules.refused(text.replace("\"heroes\":", "\"heroez\":")) != "", "a save without heroes is refused")
	ok(CloudRules.refused("{\"v\":1.5,\"fame\":0,\"jade\":0,\"heroes\":[]}") != "", "a version that is not whole is refused")
	ok(CloudRules.refused("{\"v\":2,\"fame\":\"x\",\"jade\":0,\"heroes\":[]}") != "", "Renown that is not a number is refused")
	eq(CloudRules.refused("{\"v\":2,\"fame\":0,\"jade\":0,\"heroes\":[]}"), "", "the least the server takes")
	ok(CloudRules.refused("{\"v\":2,\"fame\":0,\"jade\":0,\"heroes\":[],\"x\":\"" + "a".repeat(CloudRules.MAX_BODY) + "\"}") != "",
			"a save too large for the server is refused")


func test_b_server_answers() -> void:
	var text: String = JsJson.write(SaveClean.new().fresh())
	var r: CloudRules.Reply = CloudRules.read_get("{\"number\":11,\"revision\":4,\"progress\":" + text + "}")
	ok(r.ok, "a save read")
	eq(r.number, 11.0, "the number")
	eq(r.revision, 4.0, "the revision")
	ok(r.checked != null and r.checked.ok, "the save checked as a save file is")
	eq(r.version, AccountContent.shared().meta_v, "its version")
	eq(r.text, text, "the cloud save's text as the server holds it")
	var e: CloudRules.Reply = CloudRules.read_get("{\"number\":12,\"revision\":0,\"progress\":null}")
	ok(e.ok and e.checked == null, "an empty cloud save")
	eq(e.number, 12.0, "with its number")
	ok(not CloudRules.read_get("{bad").ok, "an unreadable answer")
	ok(not CloudRules.read_get("{\"number\":11,\"revision\":-1,\"progress\":null}").ok, "a bad revision")
	var bad: CloudRules.Reply = CloudRules.read_get("{\"number\":11,\"revision\":1,\"progress\":{\"v\":999,\"fame\":0,\"jade\":0,\"heroes\":[]}}")
	ok(bad.ok and bad.checked != null and not bad.checked.ok, "a cloud save from a newer version is told apart")
	eq(CloudRules.read_put("{\"revision\":5}"), 5.0, "a write's new revision")
	eq(CloudRules.read_put("{}"), -1.0, "an answer without one")


func test_c_resume() -> void:
	var marked: Dictionary = _acc("a1", 5.0, 10.0)
	var text: String = JsJson.write(marked)
	var mark: Dictionary = CloudRules.mark_read(CloudRules.mark_text(11.0, marked, text))
	eq(mark, {"number": 11.0, "id": "a1", "n": 5.0, "sum": text.md5_text()}, "the mark read back")
	eq(CloudRules.mark_read("{bad"), {}, "an unreadable mark is none")
	eq(CloudRules.mark_read("{\"number\":11,\"id\":\"a1\",\"n\":5}"), {}, "a mark without its digest is none")
	eq(CloudRules.mark_text(11.0, SaveClean.new().fresh(), "{}"), "", "no mark for a save without a stamp")
	eq(CloudRules.mark_text(11.0, marked, ""), "", "nor without its text")
	eq(CloudRules.resume(_acc("a1", 5.0, 10.0), _acc("a1", 5.0, 10.0), {}, 11.0), "same", "the same save")
	eq(CloudRules.resume(_acc("a1", 5.0, 10.0), _acc("a1", 7.0, 30.0), mark, 11.0), "take", "the cloud went on")
	eq(CloudRules.resume(_acc("a1", 8.0, 40.0), _acc("a1", 5.0, 10.0), mark, 11.0), "send", "this browser went on")
	eq(CloudRules.resume(_acc("a1", 8.0, 40.0), _acc("a1", 7.0, 30.0), mark, 11.0), "ask", "both went on")
	eq(CloudRules.resume(_acc("a1", 5.0, 10.0), _acc("a1", 7.0, 30.0), mark, 12.0), "ask", "another account")
	eq(CloudRules.resume(_acc("b2", 5.0, 10.0), _acc("a1", 7.0, 30.0), mark, 11.0), "ask", "another save")
	eq(CloudRules.resume(_acc("a1", 5.0, 10.0), _acc("a1", 7.0, 30.0), {}, 11.0), "ask", "no mark")
	ok(CloudRules.confirmed(marked, text, mark, 11.0), "the marked save is confirmed")
	ok(not CloudRules.confirmed(_acc("a1", 6.0, 10.0), JsJson.write(_acc("a1", 6.0, 10.0)), mark, 11.0), "a later write is not")
	var other: Dictionary = _acc("a1", 5.0, 99.0)
	ok(not CloudRules.confirmed(other, JsJson.write(other), mark, 11.0), "nor other progress with the same stamp")
	ok(not CloudRules.confirmed(marked, text, mark, 12.0), "nor for another account")
	ok(not CloudRules.confirmed(marked, text, mark, -1.0), "nor when the player's number is not known")


## The developers' test build lets in the player numbers of data/web/cloud.json dev_numbers (0 to 10), whole
## numbers only; an unknown number (-1) or a broken range lets nobody in.
func test_the_developers_numbers() -> void:
	var d: Variant = CloudLink.data().get("dev_numbers", null)
	eq(d, [0.0, 10.0], "the developers are players 0 to 10, as the owner asked")
	for n: float in [0.0, 1.0, 10.0]:
		ok(CloudRules.is_dev(n, d), "player %s is a developer" % JsNum.num_text(n))
	for n: float in [-1.0, 11.0, 2.5, 1000.0]:
		ok(not CloudRules.is_dev(n, d), "player %s is not" % JsNum.num_text(n))
	ok(not CloudRules.is_dev(NAN, d), "nor a number that is not one")
	ok(not CloudRules.is_dev(1.0, null) and not CloudRules.is_dev(1.0, [0.0]) and not CloudRules.is_dev(1.0, ["0", 10.0]),
			"a missing or broken range lets nobody in")
