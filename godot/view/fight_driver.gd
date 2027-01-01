class_name FightDriver
extends RefCounted
## Runs a fight at exactly 60 steps for every second of real time. Real time comes in as microseconds (the view
## reads the clock; the fight never does) and is counted exactly in an accumulator of microseconds x 60, so no
## rounding drifts. At most MAX_STEPS steps run in one frame: after a long stall the fight slows down instead of
## jumping. Stepping stops while hero 0 has a choice waiting (the fight does not pause itself), and the events of
## every step are kept in frame_events, because the fight clears its own list at each step.

const MAX_STEPS: int = 4
const STEP_UNITS: int = 1000000
## Where the accumulator starts after a reset: half a step, so frames of a steady 60 Hz screen fall in the middle of
## a step and jitter of a few hundred microseconds does not flip them between 0 and 2 steps.
const HALF_STEP: int = 500000
## Real time the fight could not keep up with (more than MAX_STEPS steps owed in a frame): it then plays slower than
## real time. slow_frames counts down from SLOW_SHOW after each such frame, so the HUD can say so.
const SLOW_SHOW: int = 60

var fight: Fight
## The developers' auto-dodge (null: off). dodge_on false: it only gathers what threatens, to be drawn.
var dodge: AutoDodge = null
var dodge_on: bool = false
var frame_events: Array[Dictionary] = []
var steps_run: int = 0
var slow_frames: int = 0
## Real time spent inside fight.step(), in microseconds: the sum and the longest one (read by WebProbe).
var step_us: int = 0
var step_us_max: int = 0
var _acc: int = HALF_STEP
var _dash: bool = false


func _init(f: Fight) -> void:
	fight = f


## Wind Step on the next step.
func press_dash() -> void:
	_dash = true


## Hero 0 has a hand out or a choice queued.
func waiting() -> bool:
	var h: FightHero = fight.mine()
	return not h.choices.is_empty() or not h.hand.is_empty()


## Forgets time not yet stepped (after a pause or a choice, so the fight does not rush to catch up).
func reset_clock() -> void:
	_acc = HALF_STEP
	_dash = false


## Steps the fight for usec microseconds of real time with the player's wish to move (mx, my). Returns the steps run.
func advance(usec: int, mx: float, my: float, stop_at_encounter: bool = false) -> int:
	frame_events.clear()
	if fight.result != "" or waiting():
		_acc = HALF_STEP
		return 0
	_acc += maxi(usec, 0) * 60
	if slow_frames > 0:
		slow_frames -= 1
	if _acc > MAX_STEPS * STEP_UNITS:
		_acc = MAX_STEPS * STEP_UNITS
		slow_frames = SLOW_SHOW
	var n: int = 0
	while _acc >= STEP_UNITS and n < MAX_STEPS:
		var by_dodge: bool = false
		if dodge != null:
			dodge.steer(fight, mx, my, dodge_on)
			by_dodge = dodge.dash_now
			fight.set_move(0, dodge.move_x, dodge.move_y)
		else:
			fight.set_move(0, mx, my)
		if _dash or by_dodge:
			# The step clears the fight's events first: the Wind Step's own (its sound, the tutorial) are kept here.
			var before: int = fight.events.size()
			if by_dodge:
				fight.dash_toward(0, dodge.dash_x, dodge.dash_y)
			else:
				fight.dash(0)
			_dash = false
			frame_events.append_array(fight.events.slice(before))
		var t0: int = Time.get_ticks_usec()
		fight.step()
		var took: int = Time.get_ticks_usec() - t0
		step_us += took
		if took > step_us_max:
			step_us_max = took
		frame_events.append_array(fight.events)
		n += 1
		steps_run += 1
		_acc -= STEP_UNITS
		if fight.result != "" or waiting():
			_acc = HALF_STEP
			break
		# Give the view the spawn frame before any catch-up steps can move the foe.
		if stop_at_encounter and _acc >= STEP_UNITS:
			for event: Dictionary in fight.events:
				if event["type"] == "spawn" and MasterView.draws(event["foe"] as Foe):
					return n
	return n
