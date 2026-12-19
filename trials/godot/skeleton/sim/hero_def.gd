class_name HeroDef
extends RefCounted
## One hero's fixed numbers, read from res://data/heroes.json by FightData. Never changed during a fight.

var id: String = ""
var display_name: String = ""
var weapon_id: String = ""
var color: Color = Color.WHITE
## World units per second while moving (base speed times the hero's own multiplier).
var speed: float = 0.0
## Body radius in world units.
var radius: float = 0.0
## Seconds between Wind Steps (dash). Read now, used by a later step.
var dash_cd: float = 0.0
## Health at the start of a fight (meta.js buildHero for a fresh hero: 100 + metaHeroBase hp).
var max_hp: float = 100.0
