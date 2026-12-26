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
## Lu Mo's weapons (ArmsHero3). The cinnabar path (Cinnabar Circle, Encircling Sea of Ink; has_pos, px, py and d are
## its start, last position and distance since the last point): its points, oldest first (x, y, when laid, 1 if laid
## by Wind Step), and the seconds it pauses after a circle closes. The awakened brush's trail in the unions: started,
## last position, distance since the last dot (still and heavy are its standing time and heavy stroke). Encircling Sea
## of Ink: whether the first sea flooded, and the seas standing. Writ of Judgment and the Ledger: the open cases, the
## seconds to the next charge and the convictions in a row (Writ), each slot's wait and the convictions (Ledger).
var pts_x: PackedFloat64Array = PackedFloat64Array()
var pts_y: PackedFloat64Array = PackedFloat64Array()
var pts_t: PackedFloat64Array = PackedFloat64Array()
var pts_dash: PackedByteArray = PackedByteArray()
var hold: float = 0.0
var trail_on: bool = false
var tx: float = 0.0
var ty: float = 0.0
var td: float = 0.0
var flooded: bool = false
var seas: Array[Attack] = []
var cases: Array[Case] = []
var wait: float = 0.0
var streak: int = 0
var waits: PackedFloat64Array = PackedFloat64Array()
var tally: int = 0
## Yan Zhaoxue's weapons (ArmsHero4). Started: the first step ran (the JavaScript game's w.hx / w.rings / w.up still
## undefined before it). Momentum (Road-Opening Charge, Nine Rings Open the Road; hold and beat are shared with the
## fields above): 0..1, the heading, where she was last step and how far she really moved, foes trampled in this full
## charge and whether it lit a ring; dist and surge: distance at full speed toward the next ring and seconds of the
## roar's surge. Road-Barring Guard: whether the guard is up and the blocks it has left. One Blade Holds the Pass: the
## guards (g), the rings lit in all (lit_n), seconds of fury and to the echo cleave, and the echo's angle. ring_crit:
## a cleave was critical (the JavaScript game's artRun.ringCrit).
var started: bool = false
var mom: float = 0.0
var hx: float = 1.0
var hy: float = 0.0
var lx: float = 0.0
var ly: float = 0.0
var mv: float = 0.0
var hits: int = 0
var lit: bool = false
var dist: float = 0.0
var surge: float = 0.0
var up: bool = false
var left: int = 0
var g: int = 0
var lit_n: int = 0
var fury: float = 0.0
var echo: float = 0.0
var ea: float = 0.0
var ring_crit: bool = false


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


## A case of Writ of Judgment or the Ledger: the accused, seconds left of big_t, the health it must lose from hp0,
## whether Wind Step's heavy stroke convicted it at once, and the Ledger's slot.
class Case:
	var foe: Foe = null
	var t: float = 0.0
	var big_t: float = 0.0
	var need: float = 0.0
	var hp0: float = 0.0
	var now: bool = false
	var slot: int = 0
