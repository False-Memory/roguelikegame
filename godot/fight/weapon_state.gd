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
## Heron's Needle and Heaven's Loom: the needles standing in the ground, seconds with no needle standing, and when a
## tossed needle lands (-INF: none on its way).
var pins: Array[Pin] = []
var idle: float = 0.0
var toss_t: float = -INF
## Blossom Rain Waltz (its two parasols are orbs): seconds to the next petal exchange, pull and rain; which parasol
## hops next; whether the last exchange flew home.
var beat: float = 0.0
var pull_t: float = 0.0
var rain_t: float = 0.0
var turn: int = 0
var odd: bool = false
## Iron Lantern and Daybreak Vanguard: the beam's angle (NAN until it first turns), reach and half-width, the
## dawn sweep's reach and half-width, seconds to the next beam tick, flares left this second (NAN until it first
## fills; Night of Thorns keeps its burst blades here), and when the lantern may beat again (the fire event).
var a: float = NAN
var r: float = 0.0
var half: float = 0.0
var sweep_r: float = 0.0
var sweep_half: float = 0.0
var tick_t: float = 0.0
var flares: float = NAN
var beat_t: float = -INF
## Su Wanqing's weapons (ArmsHero2): Held Chord's charge (0..1); a dome's growth (0..1), radius, centre, seconds to
## its next tick and seconds of recovery after an overhead strike smashed it (Dome of Silence, Hall of Echoes); the
## notes gathered and burst waves sent (High Mountain, Flowing Water); seconds of real walking (Hall of Echoes).
var charge: float = 0.0
var grow: float = 0.0
var dome_r: float = 0.0
var dome_x: float = 0.0
var dome_y: float = 0.0
var dome_k: float = 0.0
var brk: float = 0.0
var notes: float = 0.0
var wn: int = 0
var walk: float = 0.0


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
	## A tossed parasol (Blossom Rain Waltz): where its flight began and the seconds of it left.
	var fx: float = 0.0
	var fy: float = 0.0
	var toss: float = 0.0
	## Foes struck on this flight (foe id -> true).
	var hits: Dictionary = {}


## A needle standing in the ground: where, seconds left, and its whole life.
class Pin:
	var x: float = 0.0
	var y: float = 0.0
	var t: float = 0.0
	var max_t: float = 0.0
