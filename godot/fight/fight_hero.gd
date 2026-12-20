class_name FightHero
extends RefCounted
## One hero in a fight. A fight holds a list of them, even when it holds one.

var stats: StatSheet
var x: float = 0.0
var y: float = 0.0
## Facing (a unit vector); kept while standing still.
var dx: float = 1.0
var dy: float = 0.0
var hp: float = 0.0
## Seconds of not being hurt.
var inv: float = 0.0
var lives: int = 0
## What the player asks for this step (any length; only the direction counts). Set through Fight.set_move.
var want_x: float = 0.0
var want_y: float = 0.0
var moving: bool = false


func alive() -> bool:
	return hp > 0.0
