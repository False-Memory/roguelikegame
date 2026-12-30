class_name LobbyOnline
extends RefCounted
## The Fellowship page: the party for a co-op fight, friends, the guild and the rankings. It shows what Online knows
## and asks the server through it; it changes nothing by itself. Built again whenever Online.version moves (poll()),
## except while a text is being typed.

const TABS: Array[Array] = [["party", "Party"], ["friends", "Friends"], ["guild", "Sect"], ["ranks", "Hero Roll"]]

static var tab: String = "party"
## What is typed in the page's fields, by field.
static var typed: Dictionary = {}
static var board: String = "fame"
static var only_friends: bool = false
## The choice for a party to be made: the stage and Tribulation (-1: the Courtyard's), and the Sworn Bond.
static var pick_stage: int = -1
static var pick_peril: int = 0
static var bond: bool = true
static var _shown: int = -1
static var _name_asked: bool = false


## Every frame of the lobby: the page again when something came from the server; on other pages the badge.
static func poll(l: Lobby) -> void:
	var o: Online = _online(l)
	if o == null or o.version == _shown or not l.visible or l.dialog_open():
		return
	if l.page != "party":
		_shown = o.version
		l._top_bar()
		return
	var f: Control = l.get_viewport().gui_get_focus_owner() if l.is_inside_tree() else null
	if f is LineEdit:
		return
	l.refresh()


static func _online(l: Lobby) -> Online:
	return l.main.online if l.main != null else null


## Requests, invitations and guild requests waiting for the player.
static func waiting(l: Lobby) -> int:
	var o: Online = _online(l)
	if o == null:
		return 0
	return (o.friends.get("asks", []) as Array).size() + o.invites.size() + (o.guild.get("asks", []) as Array).size()


static func build(l: Lobby, body: VBoxContainer) -> void:
	var o: Online = _online(l)
	l.page_head(body, "Side by side", "Fellowship")
	if o == null:
		return
	_shown = o.version
	o.wake()
	if not o.link.on():
		_offline(l, body, o)
		return
	var bar: HBoxContainer = l.row(body, 8)
	for t: Array in TABS:
		var id: String = t[0]
		var b: Button = l.button(bar, str(t[1]), func() -> void: _open(l, id))
		b.toggle_mode = true
		b.set_pressed_no_signal(tab == id)
	var gap: Control = Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bar.add_child(gap)
	var own: Label = l.label(bar, "%s  ·  No. %d" % [str(o.me.get("name", "")), Online.number(o.me)], 15, Lobby.DIM)
	own.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	l.role(l.button(bar, "Change name", func() -> void: _name_dialog(l, o)), "ghost")
	if o.me.get("named") == false:
		_ask_name.call_deferred(l, o)
	for v: Dictionary in o.invites:
		_invite_row(l, body, o, v)
	match tab:
		"party":
			_party(l, body, o)
		"friends":
			_friends(l, body, o)
		"guild":
			_guild(l, body, o)
		"ranks":
			_ranks(l, body, o)


static func _open(l: Lobby, id: String) -> void:
	tab = id
	var o: Online = _online(l)
	if o != null and o.link.on():
		if id == "ranks":
			o.read_board(board, only_friends)
		elif id == "guild" and o.guild.is_empty():
			o.find_guilds("")
		elif id == "friends":
			o.read_friends()
	l.refresh()


static func _offline(l: Lobby, body: VBoxContainer, o: Online) -> void:
	var p: VBoxContainer = l.panel(body, "Not connected")
	l.para(p, o.why())
	if l.main.cloud != null and not o.may() and o.link.url != "" and not l.main.cloud.off:
		l.role(l.button(l.row(p), "Sign in", func() -> void: l.main.cloud.sign_in()), "primary")
	elif o.gave_up or o.link.why == "elsewhere":
		l.button(l.row(p), "Try again", func() -> void:
			o.gave_up = false
			o.link.start()
			l.refresh())


# ---------------------------------------------------------------- shared pieces

## One player: portrait, name, a line of words and room for buttons (returned).
static func _card(l: Lobby, parent: Control, p: Dictionary, words: String, color: Color = Lobby.DIM) -> HBoxContainer:
	var r: HBoxContainer = l.row(parent, 10)
	var hero: int = clampi(int(AccountNum.f(p.get("hero", 0.0))), 0, TestAccount.heroes().size() - 1)
	var pic: HeroPortrait = HeroPortrait.make(hero, 44.0, 44.0)
	pic.border = TestAccount.hero_color(hero)
	r.add_child(pic)
	var col: VBoxContainer = VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 0)
	r.add_child(col)
	l.label(col, _name(p), 16)
	l.label(col, words, 13, color)
	return r


static func _name(p: Dictionary) -> String:
	var tag: String = str(p["tag"]) if p.get("tag") is String else ""
	return ("[%s] " % tag if tag != "" else "") + str(p.get("name", ""))


static func _small(l: Lobby, parent: Control, text: String, fn: Callable, kind: String = "", off: bool = false) -> Button:
	var b: Button = l.role(l.button(parent, text, fn, true, off), kind)
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return b


## A one-line field with a button; send.call(text) on Enter or the button. On a touch screen of the web game a tap asks
## with the browser's own box, since the page has no keyboard of its own.
static func _ask_line(l: Lobby, parent: Control, id: String, hint: String, go: String, most: int, send: Callable) -> LineEdit:
	var r: HBoxContainer = l.row(parent, 8)
	var e: LineEdit = LineEdit.new()
	e.text = str(typed.get(id, ""))
	e.placeholder_text = hint
	e.max_length = most
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.custom_minimum_size = Vector2(200.0, 0.0)
	r.add_child(e)
	e.text_changed.connect(func(t: String) -> void: typed[id] = t)
	var done: Callable = func() -> void:
		var t: String = e.text.strip_edges()
		if e.has_focus():
			e.release_focus()
		if t != "":
			send.call(t)
			if go != "":
				typed.erase(id)
	e.text_submitted.connect(func(_t: String) -> void: done.call())
	if go != "":
		_small(l, r, go, func() -> void: done.call())
	if OS.has_feature("web") and l.touch_on:
		e.focus_entered.connect(func() -> void: _browser_line.call_deferred(e, id, hint))
	return e


static func _browser_line(e: LineEdit, id: String, hint: String) -> void:
	if not is_instance_valid(e):
		return
	e.release_focus()
	var got: Variant = JavaScriptBridge.eval("prompt(%s,%s)" % [JSON.stringify(hint), JSON.stringify(e.text)], true)
	if got is String:
		e.text = str(got).left(e.max_length)
		typed[id] = e.text


static func _name_dialog(l: Lobby, o: Online) -> void:
	var first: bool = o.me.get("named") == false
	typed["name"] = Online.roll_name() if first else str(o.me.get("name", ""))
	l.open_dialog("Fellowship", "What does the jianghu call you?",
			"The name other players see. 2 to 16 letters or digits; it can be changed again.",
			[["Take this name", func() -> void: o.rename(str(typed.get("name", "")).strip_edges()), "primary"],
			["Later" if first else "Cancel", null]])
	var e: LineEdit = _ask_line(l, l.dialog_extra, "name", "Name", "", 16, func(t: String) -> void:
		l.close_dialog()
		o.rename(t))
	_small(l, e.get_parent() as Control, "Roll a name", func() -> void:
		e.text = Online.roll_name()
		typed["name"] = e.text)


# A player who has no name of their own yet is asked once a visit.
static func _ask_name(l: Lobby, o: Online) -> void:
	if _name_asked or o.me.get("named") != false or l.dialog_open() or l.page != "party" or not l.visible:
		return
	_name_asked = true
	_name_dialog(l, o)


static func _sure(l: Lobby, title: String, text: String, go: String, fn: Callable) -> void:
	l.open_dialog("Fellowship", title, text, [[go, fn, "danger"], ["Cancel", null]])


static func _invite_row(l: Lobby, body: VBoxContainer, o: Online, v: Dictionary) -> void:
	var r: HBoxContainer = _card(l, l.panel(body), v["from"] as Dictionary, "invites you to a party", Lobby.GOLD)
	var code: String = v["code"]
	_small(l, r, "Join", func() -> void:
		tab = "party"
		if not o.room.is_empty():
			o.leave()
		o.join(code), "primary")
	_small(l, r, "No", func() -> void:
		o.invites.erase(v)
		o.version += 1, "ghost")


# ---------------------------------------------------------------- the party

static func _party(l: Lobby, body: VBoxContainer, o: Online) -> void:
	if o.room.is_empty():
		_no_party(l, body, o)
		return
	var cols: HBoxContainer = l.row(body, 14)
	var room: Dictionary = o.room
	var host: bool = o.host()
	var playing: bool = room.get("playing", false) == true
	var with_bond: bool = room.get("bond", false) == true
	var players: Array = room.get("players", [])
	var people: VBoxContainer = l.panel(cols, "Party  ·  %d of 4" % players.size())
	var all_ready: bool = players.size() > 1
	for v: Variant in players:
		var p: Dictionary = v
		var own: bool = Online.number(p) == Online.number(o.me)
		var chief: bool = Online.number(p) == int(AccountNum.f(room.get("host", 0.0)))
		var ready: bool = p.get("ready") == true
		all_ready = all_ready and (ready or chief)
		var hero: int = int(AccountNum.f(p.get("hero", 0.0)))
		var state: String = "away" if p.get("away") == true else "host" if chief else "ready" if ready else "not ready"
		var r: HBoxContainer = _card(l, people, p, "%s  ·  %s level %d  ·  %s" % [TestAccount.hero_name(hero),
				"★".repeat(int(AccountNum.f(p.get("stars", 0.0)))), int(AccountNum.f(p.get("level", 1.0))), state],
				Lobby.GOOD if ready or chief else Lobby.DIM)
		if own:
			_small(l, r, "‹", func() -> void: _turn_hero(l, -1))
			_small(l, r, "›", func() -> void: _turn_hero(l, 1))
		elif host and room.get("playing") != true:
			var n: int = Online.number(p)
			_small(l, r, "Remove", func() -> void: o.ask("room.kick", {"who": n}), "ghost")
	var code: String = str(room.get("code", ""))
	var cr: HBoxContainer = l.row(people, 8)
	l.label(cr, "Party code  " + code, 18, Lobby.GOLD).size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_small(l, cr, "Copy", func() -> void:
		if DisplayServer.get_name() != "headless":
			DisplayServer.clipboard_set(code)
			l.flash("Party code copied"), "ghost")
	var trial: VBoxContainer = l.panel(cols, "The trial")
	_trial(l, trial, o, _n(room, "stage"), _n(room, "peril"), with_bond, host and not playing)
	var go: HBoxContainer = l.row(trial, 8)
	if room.get("playing") == true:
		l.label(go, "The party is in a fight.", 15, Lobby.DIM)
	elif host:
		_small(l, go, "Begin together", func() -> void: o.begin(), "primary", not all_ready)
		if not all_ready:
			l.label(go, "Waiting for a second player" if players.size() < 2 else "Waiting until everybody is ready", 14, Lobby.DIM)
	else:
		var on: bool = o.is_ready()
		_small(l, go, "Not ready" if on else "Ready", func() -> void: o.set_ready(not on), "" if on else "primary")
	_small(l, go, "Leave the party", func() -> void: o.leave(), "danger")
	if players.size() < 4:
		var here: VBoxContainer = l.panel(body, "Invite a friend")
		var some: bool = false
		for v: Variant in o.friends.get("friends", []):
			var f: Dictionary = v
			var n: int = Online.number(f)
			if f.get("online") != true or players.any(func(p: Dictionary) -> bool: return Online.number(p) == n):
				continue
			some = true
			_small(l, _card(l, here, f, _state(f)), "Invite", func() -> void: o.invite(n))
		if not some:
			l.para(here, "No other friend is online. Anybody who enters the party code can join too.", 14, Lobby.DIM)


static func _n(d: Dictionary, k: String) -> int:
	return int(AccountNum.f(d.get(k, 0.0)))


static func _turn_hero(l: Lobby, dir: int) -> void:
	var i: int = l.hero
	for k: int in l.hero_open.size():
		i = posmod(i + dir, l.hero_open.size())
		if l.hero_open[i]:
			break
	l.select_hero(i)


static func _no_party(l: Lobby, body: VBoxContainer, o: Online) -> void:
	if pick_stage < 0 or pick_stage >= l.stage_open.size() or not l.stage_open[pick_stage]:
		pick_stage = l.stage
		pick_peril = l.peril
	pick_peril = clampi(pick_peril, 0, l.peril_max[pick_stage]) if pick_stage < l.peril_max.size() else 0
	var cols: HBoxContainer = l.row(body, 14)
	var make: VBoxContainer = l.panel(cols, "Gather a party")
	_trial(l, make, o, pick_stage, pick_peril, bond, true)
	_small(l, l.row(make), "Gather a party", func() -> void: o.make_party(pick_stage, pick_peril, bond), "primary")
	var join: VBoxContainer = l.panel(cols, "Join a party")
	l.para(join, "Enter the code the host sees, or wait for a friend's invitation.")
	_ask_line(l, join, "code", "Party code", "Join", 6, func(t: String) -> void: o.join(t.to_upper()))
	l.para(join, Online.word("party", "rules"), 14, Lobby.DIM)


## The stage, the Tribulation and the bond; the host changes them.
static func _trial(l: Lobby, col: VBoxContainer, o: Online, stage: int, peril: int, on: bool, may: bool) -> void:
	var set_to: Callable = func(s: int, p: int, b: bool) -> void:
		p = clampi(p, 0, l.peril_max[s]) if s < l.peril_max.size() else 0
		if o.room.is_empty():
			pick_stage = s
			pick_peril = p
			bond = b
			l.refresh()
		else:
			o.set_party(s, p, b)
	var prev: int = l._open_stage(stage, -1)
	var next: int = l._open_stage(stage, 1)
	_stepper(l, col, TestAccount.stage_name(stage), may, prev >= 0, next >= 0,
			func() -> void: set_to.call(prev, peril, on), func() -> void: set_to.call(next, peril, on))
	var top: int = l.peril_max[stage] if stage >= 0 and stage < l.peril_max.size() else 0
	_stepper(l, col, LobbyText.peril_title(peril, true), may, peril > 0, peril < top,
			func() -> void: set_to.call(stage, peril - 1, on), func() -> void: set_to.call(stage, peril + 1, on))
	var r: HBoxContainer = l.row(col, 8)
	l.label(r, "%s: %s" % [Online.word("party", "bond"), "on" if on else "off"], 16, Lobby.GOLD if on else Lobby.DIM) \
			.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	if may:
		_small(l, r, "Turn off" if on else "Turn on", func() -> void: set_to.call(stage, peril, not on))
	l.para(col, Online.word("party", "bond_text"), 14, Lobby.DIM)


static func _stepper(l: Lobby, col: VBoxContainer, text: String, may: bool, down: bool, up: bool, less: Callable, more: Callable) -> void:
	var r: HBoxContainer = l.row(col, 8)
	if may:
		_small(l, r, "‹", less, "", not down)
	var t: Label = l.label(r, text, 17)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	t.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	if may:
		t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_small(l, r, "›", more, "", not up)


# ---------------------------------------------------------------- friends

static func _state(f: Dictionary) -> String:
	if f.get("online") != true:
		return "offline"
	return "in a co-op fight" if f.get("playing") == true else "in a party" if AccountNum.truthy(f.get("room", null)) else "online"


static func _friends(l: Lobby, body: VBoxContainer, o: Online) -> void:
	var add: VBoxContainer = l.panel(body, "Add a friend")
	_ask_line(l, add, "friend", "A player's name or number", "Ask", 16, func(t: String) -> void:
		o.add_friend(float(int(t)) if t.is_valid_int() else t))
	for v: Variant in o.friends.get("asks", []):
		var p: Dictionary = v
		var n: int = Online.number(p)
		var r: HBoxContainer = _card(l, add, p, "asks to be your friend", Lobby.GOLD)
		_small(l, r, "Accept", func() -> void: o.add_friend(n), "primary")
		_small(l, r, "Decline", func() -> void: o.drop_friend(n), "ghost")
	var all: Array = o.friends.get("friends", [])
	var box: VBoxContainer = l.panel(body, "Friends  ·  %d" % all.size())
	if all.is_empty():
		l.para(box, "Nobody yet. Ask a player by name or number; yours stand at the top of this page.", 14, Lobby.DIM)
	var sorted: Array = all.duplicate()
	sorted.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		if (a.get("online") == true) != (b.get("online") == true):
			return a.get("online") == true
		return str(a.get("name", "")).naturalnocasecmp_to(str(b.get("name", ""))) < 0)
	for v: Variant in sorted:
		var p: Dictionary = v
		var n: int = Online.number(p)
		var on: bool = p.get("online") == true
		var r: HBoxContainer = _card(l, box, p, "%s  ·  Renown %s" % [_state(p), LobbyText.num(AccountNum.f(p.get("fame", 0.0)))],
				Lobby.GOOD if on else Lobby.DIM)
		if on and not o.room.is_empty():
			_small(l, r, "Invite", func() -> void: o.invite(n))
		_small(l, r, "Remove", func() -> void: _sure(l, "Remove %s?" % str(p.get("name", "")), "You will no longer be friends.",
				"Remove", func() -> void: o.drop_friend(n)), "ghost")
	for v: Variant in o.friends.get("asked", []):
		var p: Dictionary = v
		var n: int = Online.number(p)
		_small(l, _card(l, box, p, "has not answered yet"), "Take back", func() -> void: o.drop_friend(n), "ghost")


# ---------------------------------------------------------------- the guild

static func _guild(l: Lobby, body: VBoxContainer, o: Online) -> void:
	if o.guild.is_empty():
		_no_guild(l, body, o)
		return
	var g: Dictionary = o.guild
	var role: int = _n(g, "role")
	var members: Array = g.get("members", [])
	var head: VBoxContainer = l.panel(body, "[%s] %s" % [str(g.get("tag", "")), str(g.get("name", ""))])
	l.label(head, "%d disciples  ·  %s Renown together  ·  %s" % [members.size(), LobbyText.num(AccountNum.f(g.get("fame", 0.0))),
			"open to everybody" if AccountNum.truthy(g.get("open", null)) else "joining by request"], 14, Lobby.DIM)
	if str(g.get("notice", "")) != "":
		l.para(head, str(g["notice"]))
	if role > 0:
		var open: bool = AccountNum.truthy(g.get("open", null))
		_ask_line(l, head, "notice", "A notice for the disciples", "Post", 200, func(t: String) -> void:
			o.ask("guild.set", {"notice": t, "open": open}))
		_small(l, l.row(head), "Ask before joining" if open else "Let everybody join", func() -> void:
			o.ask("guild.set", {"notice": str(g.get("notice", "")), "open": not open}))
		for v: Variant in g.get("asks", []):
			var p: Dictionary = v
			var n: int = Online.number(p)
			var r: HBoxContainer = _card(l, head, p, "asks to join", Lobby.GOLD)
			_small(l, r, "Accept", func() -> void: o.ask("guild.answer", {"who": n, "yes": true}), "primary")
			_small(l, r, "Decline", func() -> void: o.ask("guild.answer", {"who": n, "yes": false}), "ghost")
	var box: VBoxContainer = l.panel(body, "Disciples")
	var roles: Array = Online.list("roles")
	for v: Variant in members:
		var p: Dictionary = v
		var n: int = Online.number(p)
		var their: int = _n(p, "role")
		var on: bool = p.get("online") == true
		var r: HBoxContainer = _card(l, box, p, "%s  ·  Renown %s  ·  %s" % [str(roles[clampi(their, 0, 2)]),
				LobbyText.num(AccountNum.f(p.get("fame", 0.0))), "online" if on else "offline"], Lobby.GOOD if on else Lobby.DIM)
		if n == Online.number(o.me):
			continue
		if on and not o.room.is_empty():
			_small(l, r, "Invite", func() -> void: o.invite(n))
		if role == 2:
			_small(l, r, "Make disciple" if their == 1 else "Make elder", func() -> void: o.ask("guild.role", {"who": n, "role": 1 - their}))
			_small(l, r, "Make sect master", func() -> void: _sure(l, "Hand the sect to %s?" % str(p.get("name", "")),
					"They become the sect master, and you an elder.", "Hand it over", func() -> void: o.ask("guild.role", {"who": n, "role": 2})), "ghost")
		if role > their:
			_small(l, r, "Remove", func() -> void: _sure(l, "Remove %s from the sect?" % str(p.get("name", "")), "", "Remove",
					func() -> void: o.ask("guild.kick", {"who": n})), "ghost")
	_small(l, l.row(body), "Leave the sect", func() -> void: _sure(l, "Leave the sect?",
			"The last disciple to leave closes the sect. A sect master who leaves is followed by the next in rank.", "Leave",
			func() -> void: o.ask("guild.leave", {}, func(_r: Dictionary) -> void:
				o.guild = {}
				o.find_guilds(""))), "danger")


static func _no_guild(l: Lobby, body: VBoxContainer, o: Online) -> void:
	var cols: HBoxContainer = l.row(body, 14)
	var find: VBoxContainer = l.panel(cols, "Find a sect")
	_ask_line(l, find, "find", "A sect's name or tag", "Search", 16, func(t: String) -> void: o.find_guilds(t))
	if o.guilds.is_empty():
		l.para(find, "No sect found.", 14, Lobby.DIM)
	for v: Variant in o.guilds:
		var g: Dictionary = v
		var id: Variant = g.get("id")
		var open: bool = AccountNum.truthy(g.get("open", null))
		var asked: bool = AccountNum.truthy(g.get("asked", null))
		var r: HBoxContainer = l.row(find, 10)
		var t: Label = l.label(r, "[%s] %s  ·  %d disciples  ·  %s Renown" % [str(g.get("tag", "")), str(g.get("name", "")), _n(g, "size"),
				LobbyText.num(AccountNum.f(g.get("fame", 0.0)))], 15)
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_small(l, r, "Join" if open else "Asked" if asked else "Ask to join", func() -> void:
			o.ask("guild.join", {"guild": id}, func(_r: Dictionary) -> void:
				if o.guild.is_empty():
					o.find_guilds("")), "", asked and not open)
	var make: VBoxContainer = l.panel(cols, "Found a sect")
	l.para(make, "Up to 30 disciples. The tag stands before every disciple's name.", 14, Lobby.DIM)
	_ask_line(l, make, "g_name", "Sect name", "", 16, _found.bind(l, o))
	_ask_line(l, make, "g_tag", "Tag (2 to 4 letters)", "", 4, _found.bind(l, o))
	_small(l, l.row(make), "Found the sect", func() -> void: _found("", l, o), "primary")


static func _found(_t: String, l: Lobby, o: Online) -> void:
	var name: String = str(typed.get("g_name", "")).strip_edges()
	var tag: String = str(typed.get("g_tag", "")).strip_edges()
	if name == "" or tag == "":
		l.flash("A sect needs a name and a tag")
		return
	if not o.can_draw(name + tag):
		return
	o.ask("guild.make", {"name": name, "tag": tag, "open": true}, func(_r: Dictionary) -> void:
		typed.erase("g_name")
		typed.erase("g_tag"))


# ---------------------------------------------------------------- the rankings

static func _ranks(l: Lobby, body: VBoxContainer, o: Online) -> void:
	var bar: HBoxContainer = l.row(body, 8)
	var what: String = ""
	for v: Variant in Online.list("boards"):
		var d: Dictionary = v
		var id: String = str(d["id"])
		if id == board:
			what = str(d["what"])
		var b: Button = l.button(bar, str(d["name"]), func() -> void:
			board = id
			_open(l, "ranks"))
		b.toggle_mode = true
		b.set_pressed_no_signal(id == board)
	if board != "guilds":
		var f: Button = l.button(bar, "Friends only", func() -> void:
			only_friends = not only_friends
			_open(l, "ranks"))
		f.toggle_mode = true
		f.set_pressed_no_signal(only_friends)
	var box: VBoxContainer = l.panel(body, what)
	if str(o.board.get("board", "")) != board:
		l.label(box, "…", 15, Lobby.DIM)
		return
	var rows: Array = o.board.get("rows", [])
	if rows.is_empty():
		l.para(box, "Nobody stands here yet.", 14, Lobby.DIM)
	var place: int = 0
	for v: Variant in rows:
		var p: Dictionary = v
		place += 1
		if board == "guilds":
			l.label(box, "%d.  [%s] %s  ·  %d disciples  ·  %s" % [place, str(p.get("tag", "")), str(p.get("name", "")), _n(p, "size"),
					LobbyText.num(AccountNum.f(p.get("fame", 0.0)))], 16)
			continue
		var own: bool = Online.number(p) == Online.number(o.me)
		_card(l, box, p, "%d.  %s %s" % [place, what, LobbyText.num(AccountNum.f(p.get(board, 0.0)))], Lobby.GOLD if own else Lobby.DIM)
	var at: int = _n(o.board, "place")
	if at > rows.size():
		l.label(box, "You stand at place %d." % at, 15, Lobby.GOLD)
