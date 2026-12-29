class_name StageEvent
extends RefCounted
## One stage event under way (Fight.ev; StageEvents runs it, the view reads it). The JavaScript original is the
## object run.ev in src/fight/game.js (evBegin). Plain data: what the warning and the event's own rule need.

## Which event (events.json order: ambush, stampede, encircle, thief, shrine, moon, rival) and its entry in defs.
var id: String = ""
var def: Dictionary = {}
## "warn" while it is announced, then "active".
var phase: String = "warn"
## Seconds left in this phase, and the phase's whole length (the HUD's bar).
var t: float = 0.0
var len: float = 0.0
## How it ended: "done" (its own rule), "timeout" or "boss" (the master came); "" while it runs.
var why: String = ""
## What the announcement and the banner say when the event's own text replaces the defs' (the rival's name).
var text: String = ""
var desc: String = ""
## Ambush: how many foes in all, the foes it brought, waves sent, seconds to the next wave.
var size: int = 0
var band: Array[Foe] = []
var wave: int = 0
var next: float = 0.0
## Stampede: the marked lanes (x, y, dx, dy, length for each; empty when none is marked), seconds until they charge,
## and packs sent.
var lanes: PackedFloat64Array = PackedFloat64Array()
var lane_t: float = 0.0
var volleys: int = 0
## Encirclement: the ring's centre and radius (shrinking), and its wardens.
var cx: float = 0.0
var cy: float = 0.0
var ring_r: float = 0.0
var ring: Array[Foe] = []
## Thief, shrine and rival: the spot where he appears or the shrine stands.
var spot_x: float = 0.0
var spot_y: float = 0.0
## Jade Thief.
var thief: Foe = null
## Spirit Shrine: seconds channelled inside its circle (3 to win a blessing; it fades at half speed outside).
var hold: float = 0.0
## Rival Duelist: the rival foe and who he is ({name, hero}).
var rival: Foe = null
var who: Dictionary = {}
