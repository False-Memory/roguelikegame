class_name Attack
extends RefCounted
## Everything in a fight that hurts where it is, other than a body's touch: a master's arrows and quake rings, a
## whirlpool, frost fissures, and (next) the heroes' weapons. One type with a side, instead of the JavaScript game's
## four lists (architecture review, D2). Fight.add_attack puts one in; Fight steps them all.

enum Side { HERO, FOE }
## SHOT: a moving circle. RING: a growing ring whose front hurts. AREA: a circle that hurts every `every` seconds
## (once when every is 0) and may pull heroes in. SPOKES: n straight cracks from (x, y). STORM: a hazard storm's
## shell falling on (x, y) for max_life seconds and bursting there with radius r (Storms).
enum Shape { SHOT, RING, AREA, SPOKES, STORM }

var side: int = Side.FOE
var shape: int = Shape.SHOT
var x: float = 0.0
var y: float = 0.0
var vx: float = 0.0
var vy: float = 0.0
## SHOT and AREA: radius. RING: the front's distance from the centre.
var r: float = 0.0
## Seconds left; the attack ends at 0 (a RING ends at max_r instead).
var life: float = 0.0
## Seconds before it starts.
var delay: float = 0.0
var dmg: float = 0.0
## FOE side: the share of a hero's Armor it takes away, and whether it skips that Armor (from the foe that made it).
var pen: float = 0.0
var ignore_armor: bool = false
## AREA: seconds between hits (0: once). The AREA hurts inside `core` (0: inside r).
var every: float = 0.0
var core: float = 0.0
## AREA: pull toward the centre, world units a second at the core; at the rim it is pull_rim of that.
var pull: float = 0.0
var pull_rim: float = 0.0
## RING: growth a second, end, and how far either side of the front hurts.
var grow: float = 0.0
var max_r: float = 0.0
var band: float = 0.0
## SPOKES: count, first angle, length, half-width.
var n: int = 0
var angle: float = 0.0
var length: float = 0.0
var width: float = 0.0
## HERO side: how many more foes a SHOT passes through (0: stops at the first).
var pierce: int = 0
## HERO side: a status put on each foe hit, and a push away from the attack.
var status: String = ""
var status_secs: float = 0.0
var status_power: float = 0.0
var knock: float = 0.0
## What made it, for the damage record and the view ("arrow", "volley", "quake", a weapon's id...).
var source: String = ""
## Made by a master or guardian (FoeAi._fire): a paced stage's master's hits do not take Fight.hurt_time.
var boss: bool = false
## The hero whose attack it is (HERO side).
var hero: int = 0
var tick: float = 0.0
## HERO side, from a weapon (Arms): heading and speed of a SHOT (vx, vy follow them), seconds lived, a returning
## shot's time out and its damage on the way back, how it steers and what it does on a hit (Arms enums), petal
## bursts left, extra crit chance, ricochets left, the foe it homes on and its turn rate, how it looks.
var a: float = 0.0
var v: float = 0.0
var age: float = 0.0
var out: float = 0.0
var back: bool = false
var back_mul: float = 1.0
var steer: int = 0
var on_hit: int = 0
var bursts: int = 0
var crit: float = 0.0
var bounce: int = 0
var target: Foe = null
var turn: float = 0.0
var look: String = ""
## HERO AREA (a weapon's zone): a burn and a slow on each foe it touches, kept when the cap evicts, what it does on
## each tick, the per-foe cooldown key (look), and the zone's whole life.
var burn: float = 0.0
## "dragon": a foe burning from this zone spreads the fire when it falls.
var spread: String = ""
var slow: float = 0.0
var keep: bool = false
var flick: bool = false
var on_tick: int = 0
var max_life: float = 0.0
## A lob (gourd): flies to its spot without touching anything and lands there (pool_r, pool_life, splash: the wine
## pool it leaves, awake: dragon fire). boom: bursts on the first foe it touches (talisman) for blast around it.
var lob: bool = false
var pool_r: float = 0.0
var pool_life: float = 0.0
var splash: float = 0.0
var awake: bool = false
var boom: bool = false
var blast: float = 0.0
## Unions: a blue-fire talisman bursts into a leaping true-fire pool (wild); a true-fire pool's generation and the
## seconds gathered toward its next leap; a myriad sword's volley's claimed foes (shared by the volley, foe id ->
## true) and whether it has picked its foe.
var wild: bool = false
var gen: int = 0
var leap: float = 0.0
var claim: Dictionary = {}
var aimed: bool = false
## A Heaven's Loom shuttle: planted as a needle where its flight ended.
var pinned: bool = false
## A Shrike's thorn: the damage a leaping thorn starts from, the pin's seconds, leaps left, and whether it pins a foe
## still safe from pins.
var base_dmg: float = 0.0
var dur: float = 0.0
var leaps: int = 0
var fresh: bool = false
## A Hall of Echoes wave: rebounds off the dome's rim so far, and at most.
var bn: int = 0
var bmax: int = 0
## Lu Mo's zones (ArmsHero3): the closed circle's corners (x, y pairs) for the view; a sea of ink's drop damage.
var pts: PackedFloat64Array = PackedFloat64Array()
var drop: float = 0.0
## STORM: where the shell starts, as an offset from where it lands, and the height it falls from (Storms.pos).
var ox: float = 0.0
var oy: float = 0.0
var peak: float = 0.0
## Who it already hurt, when it hurts each one once: foe id or -(hero index + 1).
var hit: Dictionary = {}
var ended: bool = false
