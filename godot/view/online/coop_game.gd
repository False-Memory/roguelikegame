class_name CoopGame
extends RefCounted
## One co-op fight on this player's screen: from the server's "start" to the results. GameMain keeps the world, the HUD
## and the states; this feeds the fight the server's turns (CoopDriver), sends what the player does, shows the player's
## own cards while the fight waits for everybody's, and tells the server what it must know. The fight cannot be paused
## or restarted: the pause menu opens over the running fight.

## A card sent and not taken by then is offered again.
const CARD_AGAIN_US: int = 3000000

var main: GameMain
var online: Online
var run: CoopRun
var driver: CoopDriver
var seat: int = 0
## The players' numbers by seat.
var seats: PackedInt32Array = PackedInt32Array()
var error: String = ""
var begun: bool = false
## The server has put this player out of the fight already.
var out: bool = false
## The account went to another window, which plays this fight on and banks it.
var moved: bool = false
var hud: CoopHud = null
var seed_value: float = 0.0
## The hand last answered (or taken by the clock), and the real time since.
var _done_n: int = -1
var _since: int = 0
## The hand on screen, -1 none.
var _shown_n: int = -1


func _init(m: GameMain, o: Online, start: Dictionary) -> void:
	main = m
	online = o
	if not start.get("setup") is Dictionary or not start.get("seats") is Array:
		error = "bad start"
		return
	var setup: Dictionary = start["setup"]
	seed_value = AccountNum.f(setup.get("seed", 0.0))
	seat = int(AccountNum.f(start.get("seat", 0.0)))
	for v: Variant in start["seats"] as Array:
		seats.append(int(AccountNum.f(v)))
	run = CoopRun.new(setup)
	error = run.error
	if error == "" and (seat < 0 or seat >= run.fight.heroes.size()):
		error = "no such seat"
	if error != "":
		return
	run.fight.view_seat = seat
	driver = CoopDriver.new(run, func(msg: Dictionary) -> void: online.link.say(msg))
	_missed(start)


func same(start: Dictionary) -> bool:
	return start.get("setup") is Dictionary and AccountNum.f((start["setup"] as Dictionary).get("seed", 0.0)) == seed_value


## The connection is back in the same fight: what was missed, and whatever was not answered yet is asked again.
func back(start: Dictionary) -> void:
	_missed(start)
	driver.say_again()
	_done_n = -1


func _missed(start: Dictionary) -> void:
	if start.get("log") is Array:
		driver.take_log(int(AccountNum.f(start.get("turn", 0.0))), start["log"] as Array)


func turn(m: Dictionary) -> void:
	driver.take(int(AccountNum.f(m.get("n", 0.0))), m["i"] as Array if m.get("i") is Array else [])


func ended() -> bool:
	return run.over()


func heroes() -> PackedInt32Array:
	var out_list: PackedInt32Array = PackedInt32Array()
	for h: FightHero in run.fight.heroes:
		if h.seat != seat:
			out_list.append(h.index)
	return out_list


func name_of(s: int) -> String:
	if s == seat:
		return "You"
	return str(online.names.get(seats[s] if s < seats.size() else 0, TestAccount.hero_name(run.fight.heroes[s].index)))


## The world is ready: the fight may begin.
func begin() -> void:
	begun = true
	hud = CoopHud.new(self)
	main.hud.set_coop(true)
	main.hud.root.add_child(hud)
	online.link.say({"t": "loaded"})


## The fight is off this player's screen. left early: the server is told.
func close() -> void:
	if not run.over() and not out:
		online.leave()
	main.hud.set_coop(false)
	if hud != null:
		hud.queue_free()
		hud = null


## A frame of the running fight.
func frame(usec: int) -> void:
	var mv: Vector2 = main.player_move() if main.state == GameMain.State.RUNNING else Vector2.ZERO
	driver.advance(usec, mv.x, mv.y)
	_since += usec
	var f: Fight = run.fight
	var evs: Array[Dictionary] = driver.frame_events
	main.world.note_events(f, evs)
	var own: Array[Dictionary] = own_events(f, evs)
	main.hud.take_events(f, own)
	hud.hear(evs)
	if main.cues != null:
		main.cues.hear(f, own)
		main.music.hear(own)
	if run.over():
		main.coop_over()
		return
	_cards()


## The events that concern this player: what happened to another hero alone is left out.
static func own_events(f: Fight, evs: Array[Dictionary]) -> Array[Dictionary]:
	var out_list: Array[Dictionary] = []
	for ev: Dictionary in evs:
		if ev["hero"] == null or ev["hero"] == f.mine() or not PERSONAL.has(str(ev["type"])):
			out_list.append(ev)
	return out_list


const PERSONAL: Array[String] = ["hurt", "heal", "dash", "levelup", "picked", "awaken", "union", "union_ready", "pickup",
	"chest", "ward", "revive", "fire"]


# The player's cards: shown when a hand is dealt, gone when it is answered (by the player or the clock).
func _cards() -> void:
	var h: FightHero = run.fight.mine()
	var open: bool = not h.hand.is_empty() and run.choosing.has(seat)
	if open and h.hand_n == _done_n and _since > CARD_AGAIN_US:
		_done_n = -1
	if not open or h.hand_n == _done_n:
		if main.state == GameMain.State.CHOOSING:
			main.back_to_fight()
		_shown_n = -1
		return
	if h.hand_n == _shown_n and main.state == GameMain.State.CHOOSING:
		return
	main.choice = run.titles[seat]
	var auto: int = main.auto_index()
	if auto >= 0:
		main.note_auto(h.hand[auto])
		_answer("pick", auto)
		return
	_shown_n = h.hand_n
	main.show_hand()


func _answer(what: String, card: int) -> void:
	var h: FightHero = run.fight.mine()
	driver.act(what, h.hand_n, card)
	if what == "pick":
		_done_n = h.hand_n
		_since = 0


## Card i chosen: taken, or banished.
func choose(i: int, banish: bool) -> void:
	if not online.link.on():
		return
	_answer("banish" if banish else "pick", i)
	if not banish:
		main.back_to_fight()


func reroll() -> void:
	if run.fight.mine().rerolls > 0:
		_answer("reroll", -1)
