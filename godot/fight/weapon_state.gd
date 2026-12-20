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
## Flying swords, shadow clones, hammer heads: where each is and what it is doing.
var orbs: Array[Orb] = []
## The orbit's turn (spirit swords, hammers) and the knife ring's; seconds to the next hammer fling.
var spin: float = 0.0
var spin2: float = 0.0
var fling: float = 0.0
## Unions: a second timer (a fire bird's trail, a solar aura, a shadow volley) and the weapon's own inner part
## (Myriad Swords' spirit swords).
var t2: float = 0.0
var sub: WeaponState = null


## One orbiting thing: mode 0 in orbit (or following), 1 flying out to (tx, ty), 2 coming back.
class Orb:
	var x: float = 0.0
	var y: float = 0.0
	var a: float = 0.0
	var r: float = 0.0
	var mode: int = 0
	var tx: float = 0.0
	var ty: float = 0.0
	var flash: float = 0.0
	## Foes struck on this flight (foe id -> true).
	var hits: Dictionary = {}
