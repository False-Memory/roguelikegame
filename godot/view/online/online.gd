class_name Online
extends RefCounted
## The player's online side: who they are, their friends, guild, party and invitations, as the server tells them
## (OnlineLink). It connects once the player has signed in (CloudSync) and keeps the lobby's Fellowship page
## (LobbyOnline) and the co-op fight (CoopGame) up to date. The account is only read here: a standing for the rankings,
## and the hero brought to a party. Words: data/view/online.json.

const WORDS: String = "res://data/view/online.json"
## Where the fight's rules live: two games may play together only when all of it is the same (build()).
const RULES: Array[String] = ["res://core", "res://fight", "res://data/fight", "res://data/account"]
## A server never reached is not asked again after this many tries, until the page is opened.
const GIVE_UP: int = 3
## A party left by a broken connection is joined again when it is back within this time.
const REJOIN_MS: int = 60000

var main: GameMain
var link: OnlineLink = OnlineLink.new()
## The player's own card {number, name, hero, fame, floor, trials, tag, named}; {} until welcomed.
var me: Dictionary = {}
## The party as the server shows it ({} none), and the names by number of everybody met in one.
var room: Dictionary = {}
var names: Dictionary = {}
## {friends, asks, asked}, and the guild with its members ({} none).
var friends: Dictionary = {}
var guild: Dictionary = {}
var guilds: Array = []
## The ranking shown last: {board, friends, rows, place}.
var board: Dictionary = {}
## Invitations: {from (card), code}.
var invites: Array[Dictionary] = []
## The account's side of the loadout sent last (RunBank.start), which the run's bank reads.
var run_start: Dictionary = {}
var hero: int = 0
## Counts up with every change: the page builds itself again.
var version: int = 0
var started: bool = false
var gave_up: bool = false
## For trying it out without sign-in (--online-token): the token as it is.
var fixed_token: String = ""

var _waits: Dictionary = {}
var _req: int = 0
var _back_to: String = ""
var _back_until: int = 0
## The player left the party while the connection was gone: the server is told when it is back, and what it says of
## that party until then is not heard.
var _walked_out: bool = false

static var _words: Dictionary = {}
static var _build: String = ""


func _init(m: GameMain) -> void:
	main = m
	link.ask_token = _ask_token
	link.heard = _heard
	link.lost = _lost


static func words(part: String) -> Dictionary:
	if _words.is_empty():
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(WORDS))
		if p.ok and p.value is Dictionary:
			_words = p.value
		else:
			push_error("Online: data/view/online.json could not be read")
	var got: Variant = _words.get(part, {})
	return got if got is Dictionary else {}


static func list(part: String) -> Array:
	words("")
	var got: Variant = _words.get(part, [])
	return got if got is Array else []


static func word(part: String, id: String) -> String:
	return str(words(part).get(id, id))


## A number naming this build's fight rules: the same in two copies of the same export. Worked out at the first use.
static func build() -> String:
	if _build == "":
		var files: PackedStringArray = PackedStringArray()
		for d: String in RULES:
			_files(d, files)
		files.sort()
		var h: HashingContext = HashingContext.new()
		h.start(HashingContext.HASH_SHA256)
		for f: String in files:
			h.update(f.to_utf8_buffer())
			var bytes: PackedByteArray = FileAccess.get_file_as_bytes(f)
			if not bytes.is_empty():
				h.update(bytes)
		_build = h.finish().hex_encode().left(32)
	return _build


static func _files(dir: String, out: PackedStringArray) -> void:
	for f: String in DirAccess.get_files_at(dir):
		if f.ends_with(".gd") or f.ends_with(".gdc") or f.ends_with(".json"):
			out.append(dir + "/" + f)
	for d: String in DirAccess.get_directories_at(dir):
		_files(dir + "/" + d, out)


## Where the server is: the page's own site on the web; --online=ws://… (or ?online= in a build for the checks) for
## trying it out; "" when there is none.
static func server(args: PackedStringArray) -> String:
	for a: String in args:
		if a.begins_with("--online="):
			return a.substr(9)
	if not OS.has_feature("web"):
		return ""
	if WebProbe.checks_allowed():
		var q: Variant = JavaScriptBridge.eval("new URLSearchParams(location.search).get('online')||''", true)
		if q is String and q != "":
			return q
	var at: Variant = JavaScriptBridge.eval("location.origin.replace(/^http/,'ws')+'/api/online'", true)
	return str(at) if at is String else ""


static func _given_token(args: PackedStringArray) -> String:
	for a: String in args:
		if a.begins_with("--online-token="):
			return a.substr(15)
	if OS.has_feature("web") and WebProbe.checks_allowed():
		var q: Variant = JavaScriptBridge.eval("new URLSearchParams(location.search).get('token')||''", true)
		if q is String:
			return q
	return ""


func setup(args: PackedStringArray) -> void:
	link.url = server(args)
	fixed_token = _given_token(args)


## Whether there is somebody to be online as.
func may() -> bool:
	return link.url != "" and not main.dev_locked and (fixed_token != "" or (main.cloud != null and main.cloud.session != ""))


## Why there is no connection, in words; "" when there is one.
func why() -> String:
	if link.on():
		return ""
	if link.url == "" or (fixed_token == "" and main.cloud == null):
		return word("why", "desktop")
	if not may():
		return word("why", "guest")
	return word("why", "unreachable" if link.why == "" and link.tries > 0 else link.why)


## Every frame.
func poll() -> void:
	if may() != started:
		started = not started
		if started:
			gave_up = false
			link.start(true)
		else:
			link.stop()
			_forget()
			main.let_back()
	if not started:
		return
	link.poll()
	if link.why == "elsewhere" and main.away == null:
		_sent_away()
	if not link.reached and link.tries >= GIVE_UP and not gave_up:
		gave_up = true
		link.stop()
		link.why = "unreachable"
		_changed()


## The player opened the page: a server that was given up on, or is asked again later, is asked now. Never called when
## the page is only built again, which every lost connection does. An account signed in elsewhere stays there until
## the player chooses to play here (AwayScreen).
func wake() -> void:
	if started and link.state == OnlineLink.Is.OFF and link.why != "elsewhere":
		gave_up = false
		link.start()


## The player chose to play in this window again: the other one is sent away.
func play_here() -> void:
	gave_up = false
	link.stop()
	if started:
		link.start(true)


# The account was signed in elsewhere: the party and a running co-op fight went along with it, so nothing of them is
# banked here, and this window plays no further.
func _sent_away() -> void:
	room = {}
	invites.clear()
	_back_to = ""
	if main.coop != null and not main.coop.ended():
		main.coop.moved = true
		main.coop_left("")
	main.sent_away()
	_changed()


func _forget() -> void:
	me = {}
	room = {}
	friends = {}
	guild = {}
	guilds = []
	board = {}
	invites.clear()
	_back_to = ""
	if main.coop != null:
		main.coop_left("gone")
	_changed()


func _changed() -> void:
	version += 1


func _ask_token(done: Callable) -> void:
	if fixed_token != "":
		done.call(fixed_token)
		return
	_req += 1
	_waits[_req] = done
	main.cloud.link.token(_req)


## The page's answer to a token asked for (CloudSync passes it on).
func token_came(req: int, token: String) -> void:
	if not _waits.has(req):
		return
	var done: Callable = _waits[req]
	_waits.erase(req)
	done.call(token)


# ---------------------------------------------------------------- what the server says

func _heard(m: Dictionary) -> void:
	if _walked_out and str(m.get("t", "")) in ["room", "start", "turn", "left"]:
		return
	match str(m.get("t", "")):
		"welcome":
			_welcome(m)
		"room":
			_room(m.get("room"))
		"start":
			main.start_coop(m)
		"turn":
			if main.coop != null:
				main.coop.turn(m)
			return
		"left":
			room = {}
			main.coop_left(str(m.get("why", "")))
		"invite":
			_invite(m)
		"friend":
			for v: Variant in friends.get("friends", []):
				var f: Dictionary = v
				if f.get("number") == m.get("number"):
					for k: String in ["online", "room", "playing"]:
						f[k] = m.get(k)
		"news":
			if str(m.get("of", "")) == "guild":
				read_guild()
			else:
				read_friends()
	_changed()


func _welcome(m: Dictionary) -> void:
	me = m.get("me", {})
	if str(m.get("room", "")) != "":
		if _walked_out:
			link.ask("room.leave", {}, func(_r: Dictionary) -> void: _walked_out = false)
	else:
		_walked_out = false
		room = {}
		if main.coop != null and not main.coop.ended():
			main.coop_left("gone")
		elif _back_to != "" and Time.get_ticks_msec() < _back_until:
			join(_back_to, true)
	_back_to = ""
	report()
	read_friends()
	read_guild()


func _room(v: Variant) -> void:
	room = v if v is Dictionary else {}
	for p: Variant in room.get("players", []):
		var d: Dictionary = p
		names[number(d)] = str(d.get("name", ""))


func _lost() -> void:
	if not room.is_empty() and main.coop == null:
		_back_to = str(room.get("code", ""))
		_back_until = Time.get_ticks_msec() + REJOIN_MS
		room = {}
	_changed()


func _invite(m: Dictionary) -> void:
	var from: Dictionary = m.get("from", {})
	for i: int in range(invites.size() - 1, -1, -1):
		if number(invites[i]["from"] as Dictionary) == number(from):
			invites.remove_at(i)
	invites.append({"from": from, "code": str(m.get("code", ""))})
	if invites.size() > 5:
		invites.pop_front()
	var line: String = "%s invites you to a party" % str(from.get("name", ""))
	if main.state == GameMain.State.MENU:
		main.menu.flash(line)
	elif main.hud != null:
		main.hud.note(line, Color(0.6, 0.9, 0.8))


static func number(card: Dictionary) -> int:
	return int(AccountNum.f(card.get("number", 0.0)))


# ---------------------------------------------------------------- asking

## Asks the server; a refusal is told in words. done.call(answer) when it went through.
func ask(what: String, args: Dictionary = {}, done: Callable = Callable()) -> void:
	link.ask(what, args, func(r: Dictionary) -> void:
		if r.has("error"):
			# When another window took the connection, the page says so.
			if link.why != "elsewhere":
				main.menu.flash(word("errors", str(r["error"])))
		else:
			if r.has("guild"):
				guild = r["guild"] if r["guild"] is Dictionary else {}
			if r.has("room"):
				_room(r["room"])
			if done.is_valid():
				done.call(r)
		_changed())


func read_friends() -> void:
	ask("friends.list", {}, func(r: Dictionary) -> void: friends = r)


func read_guild() -> void:
	ask("guild.mine")


func find_guilds(text: String) -> void:
	ask("guild.list", {"find": text}, func(r: Dictionary) -> void: guilds = r.get("guilds", []))


func read_board(id: String, only_friends: bool) -> void:
	ask("rank.board", {"board": id, "friends": only_friends}, func(r: Dictionary) -> void: board = r)


func add_friend(who: Variant) -> void:
	ask("friends.add", {"who": who}, func(r: Dictionary) -> void:
		main.menu.flash("You and %s are friends now" % str(r.get("name", "")) if r.get("now") == true \
				else "%s was asked to be your friend" % str(r.get("name", "")))
		read_friends())


func drop_friend(who: int) -> void:
	ask("friends.drop", {"who": who}, func(_r: Dictionary) -> void: read_friends())


## Whether the game's font can draw a name; says so when it cannot.
func can_draw(text: String) -> bool:
	var not_drawn: String = GameFont.missing(text)
	if not_drawn != "":
		main.menu.flash("The game cannot show every letter of that name: please choose another")
	return not_drawn == ""


func rename(to: String) -> void:
	if not can_draw(to):
		return
	ask("me.name", {"name": to}, func(r: Dictionary) -> void: me = r.get("me", me))


## A name drawn from the lists in data/view/online.json: a family and a given name, or a wanderer's by-name. Always
## one the server takes (2 to 16 letters).
static func roll_name() -> String:
	var names: Dictionary = words("names")
	var pair: Array = ["family", "given"] if randf() < 0.5 else ["first", "last"]
	for i: int in 50:
		var a: Array = names[pair[0]]
		var b: Array = names[pair[1]]
		var got: String = "%s %s" % [a.pick_random(), b.pick_random()]
		if got.length() <= 16:
			return got
	return str((names["family"] as Array)[0]) + " " + str((names["given"] as Array)[0])


## The rankings' numbers of this account, told at every welcome and after every run.
func report() -> void:
	var acc: Dictionary = main.account
	var deepest: float = 0.0
	for s: int in AscentMode.looks():
		deepest = maxf(deepest, AscentMode.best(acc, s))
	ask("me.standing", {"hero": main.menu.hero, "fame": maxf(0.0, floorf(AccountNum.f(acc.get("fame", 0.0)))),
		"floor": deepest, "trials": float(maxi(0, AccountProgress.stage_count(acc) - 1))})


# ---------------------------------------------------------------- the party

func host() -> bool:
	return not room.is_empty() and int(AccountNum.f(room.get("host", 0.0))) == number(me)


func is_ready() -> bool:
	for v: Variant in room.get("players", []):
		var p: Dictionary = v
		if number(p) == number(me):
			return p.get("ready") == true
	return false


## The hero chosen in the lobby as the party's fight needs it.
func loadout(stage: int) -> Dictionary:
	if main.menu.is_hero_open(main.menu.hero):
		hero = main.menu.hero
	run_start = RunBank.start(main.account, hero, stage, -1, false)
	return CoopLoadout.make(main.account, hero, run_start, main.kept_arts(), main.learned_manuals())


func make_party(stage: int, peril: int, bond: bool) -> void:
	ask("room.make", {"stage": stage, "peril": peril, "bond": bond, "build": build(), "loadout": loadout(stage)})


func join(code: String, quiet: bool = false) -> void:
	for i: int in range(invites.size() - 1, -1, -1):
		if invites[i]["code"] == code:
			invites.remove_at(i)
	var args: Dictionary = {"code": code, "build": build(), "loadout": loadout(0)}
	if quiet:
		link.ask("room.join", args, func(r: Dictionary) -> void:
			if not r.has("error"):
				_room(r.get("room"))
			_changed())
	else:
		ask("room.join", args)


func leave() -> void:
	if link.on():
		link.ask("room.leave")
	elif not room.is_empty() or main.coop != null:
		_walked_out = true
	room = {}
	_changed()


func set_party(stage: int, peril: int, bond: bool) -> void:
	ask("room.set", {"stage": stage, "peril": peril, "bond": bond})


func set_ready(on: bool, then: Callable = Callable()) -> void:
	ask("room.ready", {"ready": on, "loadout": loadout(int(AccountNum.f(room.get("stage", 0.0))))},
			func(_r: Dictionary) -> void:
				if then.is_valid():
					then.call())


## The host begins: its own hero as it is now goes first.
func begin() -> void:
	set_ready(true, func() -> void: ask("room.start"))


## The chosen hero or its build may have changed: the party gets the new one, and a player who was ready is not any
## more. Called when the lobby's hero changes and when a run of one's own begins.
func unready() -> void:
	if not room.is_empty() and room.get("playing") != true and link.on():
		set_ready(false)


func invite(who: int) -> void:
	ask("room.invite", {"who": who}, func(_r: Dictionary) -> void: main.menu.flash("Invitation sent"))
