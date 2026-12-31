extends SceneTree
## Two whole games playing together over an online server, for tests/godot/coop-check.cjs (which starts the test server
## and reads the result): friends, a guild, the rankings, a party made and joined with the lobby's own buttons, a co-op
## fight, and the way back to the party. Saves are never read or written (--account names a file that is only read; without it the
## tool stops, so that the player's own save is never opened).
## Godot --headless --path godot -s res://tools/coop_games.gd -- --account=<file> --online=ws://127.0.0.1:<port>/api/online
##   --case=social | apart (the heroes walk apart until the bond kills both) | cut (one connection breaks and comes
##   back) | leave (one player leaves the fight) | reload (one player's page is loaded anew) | away (one player leaves
##   while the connection is gone) | twice (the same player in two
##   windows) | moved (a player opens a second window during the fight and plays on there)

const PATIENCE_MS: int = 30000

var games: Array[GameMain] = []
var case: String = "apart"
var step: int = 0
var since: int = 0
var fails: int = 0
var cut: bool = false
var turns_at_cut: int = 0
var jade: float = 0.0
var _urls: Array[Array] = []
var _url: String = ""
var _first: int = 0
var _rounds: int = 0
var _runs: float = 0.0
var _time: float = 0.0
var _was_off: GameMain = null


func _initialize() -> void:
	var url: String = ""
	var first: int = 11
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--case="):
			case = a.substr(7)
		elif a.begins_with("--online="):
			url = a.substr(9)
		elif a.begins_with("--first="):
			first = a.substr(8).to_int()
	if not Array(OS.get_cmdline_user_args()).any(func(a: String) -> bool: return a.begins_with("--account=")):
		_ok(false, "--account=<file> is given")
		quit(1)
		return
	for i: int in 2:
		games.append(_game())
		_urls.append([url, "player %d" % (first + (0 if case == "twice" else i))])
	_url = url
	_first = first
	since = Time.get_ticks_msec()


func _game() -> GameMain:
	var m: GameMain = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	m.settings = GameSettings.new()
	m.scripted = true
	root.add_child(m)
	return m


func _ok(cond: bool, what: String) -> void:
	print(("OK   " if cond else "FAIL ") + what)
	if not cond:
		fails += 1


func _next() -> void:
	step += 1
	since = Time.get_ticks_msec()


func _press(m: GameMain, text: String) -> void:
	var b: Button = m.menu.find_button(text)
	if b == null or b.disabled:
		_ok(false, "the button \"%s\" can be pressed (page: %s)" % [text, m.menu.page_text().left(400).replace("\n", " | ")])
		return
	b.pressed.emit()


func _process(_delta: float) -> bool:
	if games.is_empty():
		return true
	while not _urls.is_empty():
		var u: Array = _urls.pop_back()
		var o: Online = games[_urls.size()].online
		_ok(games[_urls.size()].store == null, "no save is open")
		o.link.url = u[0]
		o.fixed_token = u[1]
	if Time.get_ticks_msec() - since > PATIENCE_MS or fails > 0:
		if fails == 0:
			_ok(false, "step %d did not end in time" % step)
		return _end()
	var a: GameMain = games[0]
	var b: GameMain = games[1]
	var both: bool = _social(a, b) if case == "social" else _twice(a, b) if case == "twice" else _fight(a, b)
	return _end() if both else false


func _end() -> bool:
	print("COOP GAMES %s: %s" % [case, "FAILED" if fails > 0 else "PASSED"])
	for m: GameMain in games:
		m.online.link.stop()
	quit(1 if fails > 0 else 0)
	return true


func _in_lobby(m: GameMain) -> bool:
	return m.online.link.on() and not m.online.me.is_empty() and m._lobby_in <= 0 and m.world.warming <= 0


# One account in two windows: the newest sign-in has it, and the other stands still behind its screen until its player
# chooses to play there.
func _twice(a: GameMain, b: GameMain) -> bool:
	var on: GameMain = a if a.online.link.on() else b
	var off: GameMain = b if on == a else a
	var past: int = Time.get_ticks_msec() - since
	match step:
		0:
			if not _in_lobby(on) or off.away == null:
				return false
			_ok(on.away == null, "one window plays")
			_ok(off.away.text().contains(Online.word("away", "title")) and not off.away.text().contains(Online.word("away", "run")), "the other says that the account was signed in elsewhere")
			LobbyOnline.tab = "party"
			on.menu.open_page("party")
			_rounds = a.online.link._round + b.online.link._round
			on.start_fight(0, 0, 0)
			_next()
		1:
			if past < 3000 or on.fight == null or on.fight.time() < 1.0:
				return false
			_ok(a.online.link._round + b.online.link._round == _rounds and off.away != null, "two windows do not push each other out")
			_was_off = off
			off.away.play.pressed.emit()
			_next()
		2:
			if on != _was_off or off.away == null:
				return false
			_ok(on.away == null and off.state == GameMain.State.PAUSED and off.run_open, "the run in the window left behind is paused")
			_ok(off.away.text().contains(Online.word("away", "run")), "its screen says so")
			_time = off.fight.time()
			_runs = _runs_of(off)
			# It comes back by itself, as a phone that slept does.
			off.online.link.start()
			_next()
		3:
			if past < 1500:
				return false
			_ok(on == _was_off and off.online.link.why == "elsewhere" and off.away != null, "a window that comes back by itself does not take the account")
			_ok(off.fight.time() == _time and _runs_of(off) == _runs, "the run stands still and is not banked")
			off.away.play.pressed.emit()
			_next()
		4:
			if on == _was_off or off.away == null:
				return false
			_ok(on.away == null and on.state == GameMain.State.PAUSED and on.fight.time() == _time, "the run is still there when its player comes back")
			on.resume()
			_next()
		5:
			if on.fight.time() <= _time + 0.5:
				return false
			_ok(true, "and goes on")
			# A server that is gone: the game goes on, and the waits between the tries grow.
			_was_off = on
			on.online.link.url = _url.replace("/api/online", "/nowhere")
			on.online.link._ws.close()
			_next()
		6:
			if _was_off.online.link.tries < 3:
				return false
			_ok(_was_off.away == null, "a server that is gone is asked more and more seldom, and sends nobody away")
			return true
	return false


func _social(a: GameMain, b: GameMain) -> bool:
	var oa: Online = a.online
	var ob: Online = b.online
	match step:
		0:
			if not _in_lobby(a) or not _in_lobby(b):
				return false
			_ok(str(oa.me["name"]).begins_with("Wanderer"), "a player starts with a name")
			a.menu.open_page("party")
			b.menu.open_page("party")
			LobbyOnline._open(a.menu, "friends")
			oa.rename("Autumn Reed")
			oa.add_friend(Online.number(ob.me))
			_next()
		1:
			if (ob.friends.get("asks", []) as Array).is_empty():
				return false
			_ok(str(oa.me["name"]) == "Autumn Reed", "the new name is taken")
			LobbyOnline._open(b.menu, "friends")
			_ok(LobbyOnline.waiting(b.menu) == 1, "the request shows on the rail")
			_press(b, "Accept")
			_next()
		2:
			if (oa.friends.get("friends", []) as Array).is_empty() or (ob.friends.get("friends", []) as Array).is_empty():
				return false
			_ok(true, "both see their friend")
			oa.ask("guild.make", {"name": "Reed Pavilion", "tag": "RP", "open": false})
			_next()
		3:
			if oa.guild.is_empty():
				return false
			LobbyOnline._open(b.menu, "guild")
			_next()
		4:
			if ob.guilds.is_empty():
				return false
			b.menu.refresh()
			_press(b, "Ask to join")
			_next()
		5:
			if (oa.guild.get("asks", []) as Array).is_empty():
				return false
			LobbyOnline._open(a.menu, "guild")
			_press(a, "Accept")
			_next()
		6:
			if ob.guild.is_empty():
				return false
			LobbyOnline.tab = "guild"
			b.menu.refresh()
			_ok(b.menu.page_text().contains("Reed Pavilion"), "the guild's page shows")
			LobbyOnline._open(a.menu, "ranks")
			_next()
		7:
			if oa.board.is_empty():
				return false
			for id: String in ["trials", "guilds"]:
				LobbyOnline.board = id
				LobbyOnline._open(a.menu, "ranks")
			_next()
		8:
			if str(oa.board.get("board", "")) != "guilds":
				return false
			a.menu.refresh()
			_ok(a.menu.page_text().contains("Reed Pavilion"), "the guilds' ranking shows")
			LobbyOnline.tab = "party"
			a.menu.refresh()
			_press(a, "Gather a party")
			_next()
		9:
			if oa.room.is_empty():
				return false
			a.menu.refresh()
			_press(a, "Invite")
			_next()
		10:
			if ob.invites.is_empty():
				return false
			b.menu.refresh()
			_press(b, "Join")
			_next()
		11:
			if ob.room.is_empty():
				return false
			_ok((ob.room["players"] as Array).size() == 2, "the invited friend is in the party")
			oa.link._ws.close()
			_next()
		12:
			if not oa.link.on() or oa.room.is_empty():
				return false
			_ok(true, "a broken connection joins its party again")
			return true
	return false


func _fight(a: GameMain, b: GameMain) -> bool:
	var oa: Online = a.online
	var ob: Online = b.online
	match step:
		0:
			if not _in_lobby(a) or not _in_lobby(b):
				return false
			b.menu.select_hero(1 if b.menu.is_hero_open(1) else 0)
			LobbyOnline.tab = "party"
			a.menu.open_page("party")
			_press(a, "Gather a party")
			_next()
		1:
			if oa.room.is_empty():
				return false
			a.menu.refresh()
			ob.join(str(oa.room["code"]))
			_next()
		2:
			if ob.room.is_empty():
				return false
			b.menu.open_page("party")
			_press(b, "Ready")
			_next()
		3:
			if ((oa.room["players"] as Array)[1] as Dictionary)["ready"] != true:
				return false
			a.menu.refresh()
			jade = AccountNum.f(a.account.get("jade", 0.0))
			_press(a, "Begin together")
			_next()
		4:
			if a.fight == null or b.fight == null or a.coop.driver.taken < 5 or b.coop.driver.taken < 5:
				return false
			_ok(a.state == GameMain.State.RUNNING and b.state == GameMain.State.RUNNING, "both games fight")
			_ok(a.fight.mine().seat == 0 and b.fight.mine().seat == 1, "each plays its own hero")
			_ok(Online.build().length() == 32, "the rules have a number")
			_next()
		5:
			_play(a, Vector2(1.0, 0.3))
			_play(b, Vector2(-1.0, -0.3) if case == "apart" else Vector2(1.0, 0.3))
			if case == "cut" and not cut and b.coop != null and b.coop.driver.taken > 60:
				cut = true
				turns_at_cut = b.coop.driver.taken
				ob.link._ws.close()
			if case == "reload" and not cut and b.coop != null and b.coop.driver.taken > 60:
				cut = true
				turns_at_cut = b.coop.driver.taken
				ob.link.stop()
				b.free()
				b = _game()
				b.online.link.url = _url
				b.online.fixed_token = "player %d" % (_first + 1)
				games[1] = b
				return false
			if case == "moved" and not cut and b.coop != null and b.coop.driver.taken > 60:
				cut = true
				turns_at_cut = b.coop.driver.taken
				_was_off = b
				_runs = _runs_of(b)
				b = _game()
				b.online.link.url = _url
				b.online.fixed_token = "player %d" % (_first + 1)
				games[1] = b
				games.append(_was_off)
				return false
			if case == "away" and not cut and b.coop != null and b.coop.driver.taken > 60:
				cut = true
				turns_at_cut = b.coop.driver.taken
				ob.link._ws.close()
				ob.link._fail("unreachable")
				b.show_menu()
			if case == "away" and cut:
				if not ob.link.on() or not a.fight.coop.mates[1].gone:
					return false
				_ok(b.coop == null and ob.room.is_empty() and not ob._walked_out, "who left while cut off is not pulled back")
				return true
			if case == "leave" and not cut and b.coop != null and b.coop.driver.taken > 60:
				cut = true
				b.pause()
				_ok(b.state == GameMain.State.PAUSED, "the pause menu opens over the running fight")
				turns_at_cut = b.coop.driver.taken
			if case == "leave" and cut and b.coop != null and b.coop.driver.taken > turns_at_cut + 20:
				_ok(true, "the fight goes on behind the pause menu")
				b.show_menu()
				_ok(b.coop == null and ob.room.is_empty(), "leaving goes back to the hall")
				_ok(AccountNum.f((b.account.get("stats", {}) as Dictionary).get("runs", 1.0)) >= 1.0, "the run was banked")
			if case in ["cut", "reload", "moved"] and cut and b.coop != null and b.coop.driver.taken > turns_at_cut + 200:
				# Far enough to compare: both games' checksums went to the server and nobody was put out.
				_ok(ob.link.on() and not ob.room.is_empty() and not b.coop.out, "the cut player is back in the same fight")
				_ok((oa.room["players"] as Array).size() == 2, "nobody was put out")
				if case == "moved":
					_ok(_was_off.state == GameMain.State.MENU and _was_off.coop == null and _was_off.away != null, "the first window has stopped and says why")
					_ok(_runs_of(_was_off) == _runs, "the run is not banked twice")
				return true
			if case == "leave":
				if b.coop != null or a.coop.driver.taken < turns_at_cut + 100:
					return false
				_ok(a.state != GameMain.State.MENU and a.fight.coop.mates[1].gone, "the other fights on alone")
				return true
			if a.state != GameMain.State.RESULT or b.state != GameMain.State.RESULT:
				return false
			_ok(a.fight.result == "lost", "heroes who stray fall")
			if case == "apart":
				_ok(a.coop.run.checksum() == b.coop.run.checksum(), "both games ended the same")
				_ok(AccountNum.f(a.account.get("jade", 0.0)) >= jade, "the run was banked")
			print("fight of %.0f s" % a.fight.time())
			_next()
		6:
			if case == "apart" and oa.room.get("playing") == true:
				return false
			a.restart()
			_ok(a.state == GameMain.State.MENU and a.menu.page == "party", "back on the party's page")
			_ok(not oa.room.is_empty(), "the party is still there")
			return true
	return false


func _runs_of(m: GameMain) -> float:
	return AccountNum.f((m.account.get("stats", {}) as Dictionary).get("runs", 0.0))


# A simple player: walks one way and takes the first card.
func _play(m: GameMain, way: Vector2) -> void:
	if m.coop == null:
		return
	m.script_move = way.normalized()
	if m.state == GameMain.State.CHOOSING:
		m.choose(0)
