class_name FightAscent
extends RefCounted
## The Ascent (ascent.js) in a fight.

## The trial's master fell and the climb's gate opened (the trial is sealed); the climb began at the summit.
var began: bool = false
var on: bool = false
## The trial as the master fell: {kills, elites, jade, time}.
var sealed: Dictionary = {}


## What the bank reads of the climb (RunBank's run summary "ascent").
func record() -> Dictionary:
	return {}
