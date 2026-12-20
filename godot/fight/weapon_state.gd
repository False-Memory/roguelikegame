class_name WeaponState
extends RefCounted
## One held weapon's own state in a run (the JavaScript game's artRun.ws entry): its cooldown and counters, and what
## a few weapons remember between steps (where the hero was, how long it stood still, ink laid, rings gathered).

## Seconds until it may fire again.
var t: float = 0.0
## Strikes counted (every fourth, every third...).
var n: int = 0
var m: int = 0
## Fired this step without a new cooldown (the 'fire' event).
var fire: bool = false
## Where the hero was last step (has_pos: known).
var has_pos: bool = false
var px: float = 0.0
var py: float = 0.0
var still: float = 0.0
## Brush: ink distance laid since the last dot, seconds of the heavy stroke left.
var d: float = 0.0
var heavy: float = 0.0
## Nine-Ring Dao: rings gathered.
var rings: int = 0
