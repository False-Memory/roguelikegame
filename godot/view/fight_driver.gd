class_name FightDriver
extends RefCounted
## Runs a fight at exactly 60 steps for every second of real time. Real time comes in as microseconds (the view
## reads the clock; the fight never does) and is counted exactly in an accumulator of microseconds x 60, so no
## rounding drifts. At most MAX_STEPS steps run in one frame: after a long stall the fight slows down instead of
## jumping. Stepping stops while hero 0 has a choice waiting (the fight does not pause itself), and the events of
## every step are kept in frame_events, because the fight clears its own list at each step.

const MAX_STEPS: int = 4
const STEP_UNITS: int = 1000000

var fight: Fight
var frame_events: Array[Dictionary] = []
var steps_run: int = 0
var _acc: int = 0
var _dash: bool = false


func _init(f: Fight) -> void:
	fight = f


## Wind Step on the next step.
func press_dash() -> void:
	_dash = true


## Hero 0 has a hand out or a choice queued.
func waiting() -> bool:
	var h: FightHero = fight.heroes[0]
	return not h.choices.is_empty() or not h.hand.is_empty()


## Forgets time not yet stepped (after a pause or a choice, so the fight does not rush to catch up).
func reset_clock() -> void:
	_acc = 0
	_dash = false


## Steps the fight for usec microseconds of real time with the player's wish to move (mx, my). Returns the steps run.
func advance(usec: int, mx: float, my: float) -> int:
	frame_events.clear()
	if fight.result != "" or waiting():
		_acc = 0
		return 0
	_acc = mini(_acc + maxi(usec, 0) * 60, MAX_STEPS * STEP_UNITS)
	var n: int = 0
	while _acc >= STEP_UNITS and n < MAX_STEPS:
		fight.set_move(0, mx, my)
		if _dash:
			_dash = false
			fight.dash(0)
		fight.step()
		frame_events.append_array(fight.events)
		n += 1
		steps_run += 1
		_acc -= STEP_UNITS
		if fight.result != "" or waiting():
			_acc = 0
			break
	return n
