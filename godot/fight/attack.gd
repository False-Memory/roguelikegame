class_name Attack
extends RefCounted
## Everything in a fight that hurts where it is, other than a body's touch: a master's arrows and quake rings, a
## whirlpool, frost fissures, and (next) the heroes' weapons. One type with a side, instead of the JavaScript game's
## four lists (architecture review, D2). Fight.add_attack puts one in; Fight steps them all.

enum Side { HERO, FOE }
## SHOT: a moving circle. RING: a growing ring whose front hurts. AREA: a circle that hurts every `every` seconds
## (once when every is 0) and may pull heroes in. SPOKES: n straight cracks from (x, y).
enum Shape { SHOT, RING, AREA, SPOKES }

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
## The hero whose attack it is (HERO side).
var hero: int = 0
var tick: float = 0.0
## Who it already hurt, when it hurts each one once: foe id or -(hero index + 1).
var hit: Dictionary = {}
var ended: bool = false
