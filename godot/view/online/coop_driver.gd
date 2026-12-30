class_name CoopDriver
extends FightDriver
## Runs a co-op fight by the server's turns instead of the local clock. Turns wait in a queue; each frame plays the
## steps that are due, a little faster or slower than real time so that a small store of steps is always waiting: a
## late message then does not stop the fight. A game far behind (a player coming back) plays through the missed turns
## as fast as it can. Nothing here decides the fight: when a step is played changes nothing in it (CoopRun).

## Steps kept waiting (three a turn: about a tenth of a second), and the store above which the game hurries.
const STORE: int = 6
const FAR_BEHIND: int = 30
## How long a dry store waits to fill.
const TURN_WAIT_US: int = 150000
## Real time a frame may spend on catching up.
const HURRY_US: int = 12000
## The stick's wish is sent at most this often (the server passes on one a turn).
const SEND_US: int = 50000

var run: CoopRun
## Sends a fight message to the server (OnlineLink.say).
var send: Callable
## The last turn taken from the server.
var taken: int = 0
var said_over: bool = false
## Real time since the last turn came: the connection stands when it grows.
var quiet_us: int = 0
var _turns: Array[Array] = []
var _sent: Vector2i = Vector2i.ZERO
var _since: int = 0
var _filling: bool = true


func _init(r: CoopRun, to: Callable) -> void:
	super(r.fight)
	run = r
	send = to


## Turn n from the server. One already taken (sent again after a broken connection) is left out.
func take(n: int, inputs: Array) -> void:
	if n <= taken:
		return
	# Turns with nothing pressed are not kept in the server's log.
	while taken + 1 < n:
		taken += 1
		_turns.append([])
	taken = n
	_turns.append(inputs)
	quiet_us = 0


## What a player coming back missed: the log's turns with something pressed, up to turn to.
func take_log(to: int, log: Array) -> void:
	for v: Variant in log:
		if v is Array and (v as Array).size() == 2 and (v as Array)[0] is float and (v as Array)[1] is Array:
			take(int((v as Array)[0] as float), (v as Array)[1] as Array)
	if to > taken:
		take(to, [])


## Fight steps waiting to be played.
func waiting_steps() -> int:
	return _turns.size() * run.turn_steps() + run.left_in_turn


## A card of the player's own hand is asked for, once: hand says which hand it was.
func act(what: String, hand: int, card: int = -1) -> void:
	send.call({"t": "i", "a": [what, hand, card] if card >= 0 else [what, hand]})


func advance(usec: int, mx: float, my: float, _stop_at_encounter: bool = false) -> int:
	frame_events.clear()
	quiet_us += maxi(usec, 0)
	_say(usec, mx, my)
	if slow_frames > 0:
		slow_frames -= 1
	var store: int = waiting_steps()
	var hurry: bool = store > FAR_BEHIND
	if store == 0:
		_filling = true
	if _filling:
		# Ran dry: the fight goes on when a few steps are waiting again (or no more come for now).
		if store == 0 or (store < STORE and quiet_us < TURN_WAIT_US and not run.over()):
			_acc = HALF_STEP
			return 0
		_filling = false
	# A tenth faster or slower at most, by how far the store is from what it should be.
	var pace: float = clampf(1.0 + 0.03 * float(store - STORE), 0.9, 1.15)
	_acc += int(float(maxi(usec, 0)) * 60.0 * pace)
	_acc = mini(_acc, MAX_STEPS * STEP_UNITS)
	var from: int = Time.get_ticks_usec()
	var n: int = 0
	while waiting_steps() > 0:
		if hurry:
			if waiting_steps() <= STORE or Time.get_ticks_usec() - from > HURRY_US:
				_acc = HALF_STEP
				break
		elif _acc < STEP_UNITS:
			break
		_acc -= STEP_UNITS * _go()
		n += 1
		if run.over():
			break
	return n


# One go of the run (CoopRun.go), and how many steps of time it stands for.
func _go() -> int:
	var t0: int = Time.get_ticks_usec()
	var cost: int = 1
	if run.left_in_turn <= 0:
		run.begin_turn(_turns.pop_front() as Array)
		frame_events.append_array(run.events)
	var held: int = run.left_in_turn
	run.go()
	frame_events.append_array(run.events)
	if run.left_in_turn <= 0:
		cost = maxi(1, held)
		if run.check_due() and not run.over():
			send.call({"t": "check", "turn": run.turns, "sum": run.checksum()})
	if run.over() and not said_over:
		said_over = true
		send.call({"t": "over"})
	var took: int = Time.get_ticks_usec() - t0
	step_us += took
	step_us_max = maxi(step_us_max, took)
	steps_run += 1
	return cost


# The player's wishes: the stick when it changed, the Wind Step at once.
func _say(usec: int, mx: float, my: float) -> void:
	_since += maxi(usec, 0)
	if run.over() or not fight.mine().alive():
		_dash = false
		return
	var way: Vector2 = Vector2(mx, my).limit_length(1.0)
	var to: Vector2i = Vector2i(roundi(way.x * 100.0), roundi(way.y * 100.0))
	var m: Dictionary = {"t": "i"}
	if to != _sent and _since >= SEND_US:
		_sent = to
		_since = 0
		m["m"] = [to.x, to.y]
	if _dash:
		_dash = false
		m["d"] = 1
	if m.size() > 1:
		send.call(m)


## The wish to move sent again (after the connection was broken the server let the hero stand).
func say_again() -> void:
	_sent = Vector2i(1000, 1000)
