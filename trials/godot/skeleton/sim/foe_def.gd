class_name FoeDef
extends RefCounted
## One foe kind's fixed numbers (game.js runKinds), read from res://data/foes.json by FightData.

var id: String = ""
var display_name: String = ""
## Health at fight time 0 (grows x(1 + t/170) for foes spawned later). Not used until weapons arrive (step 3).
var hp: float = 0.0
## Body radius in world units.
var radius: float = 0.0
## World units per second at fight time 0; plus `growth` per second of fight time at spawn.
var speed: float = 0.0
var growth: float = 0.0
## Contact damage before the opening ramp (game.js runRamp).
var dmg: float = 0.0
## Qi orb value (drops come in a later step).
var qi: float = 0.0
## Solid foes push each other apart.
var solid: bool = true
## Drawing only (placeholder look).
var color: Color = Color.WHITE
var height: float = 40.0
