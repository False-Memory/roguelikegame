class_name Foe
extends RefCounted
## One foe in a fight. Normal foes, elites, rivals and masters are all this, with different data (FoeKind).

var kind: FightData.FoeKind
var elite: bool = false
var boss: bool = false
var x: float = 0.0
var y: float = 0.0
var r: float = 0.0
var hp: float = 0.0
var max_hp: float = 0.0
var speed: float = 0.0
## Contact damage.
var dmg: float = 0.0
## Out of the fight: killed (dead) or left without dying (gone, no kill and no drops).
var dead: bool = false
var gone: bool = false
var statuses: StatusList
## Spawn number in this fight, for the view and for tests.
var id: int = 0


## Ordinary: may be culled to make room or vanish when far away.
func ordinary() -> bool:
	return not boss and not elite
