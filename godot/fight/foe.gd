class_name Foe
extends RefCounted
## One foe in a fight. Normal foes, elites, rivals, riders and masters are all this, with different data (FoeKind).

var kind: FightData.FoeKind
var elite: bool = false
var boss: bool = false
## Brought by an event or a master's move (riders): never culled, never vanishes for being far.
var ev: bool = false
## Which drop table it rolls when it dies (data/fight/loot.json): "elite" for an elite, else its kind's name. Vows
## and the Ascent change it later.
var loot: String = ""
## A name the view shows over it ("" for none): a Vow's hunter, the Ascent's echoes. look: the hero whose rival
## figure it wears (-1: its kind's own), and for an echo of a master, which stage's master.
var name: String = ""
var look: int = -1
var x: float = 0.0
var y: float = 0.0
var r: float = 0.0
var hp: float = 0.0
var max_hp: float = 0.0
## Damage taken is multiplied by this (venom stacks and freezing raise it: Afflict.vuln).
var vuln: float = 1.0
var speed: float = 0.0
## Contact damage.
var dmg: float = 0.0
## Armor against the heroes' hits (0 for most foes on the early stages, or with the fight's foe_armor off), the
## share of a hero's Armor its own hits take away, and whether its hits skip a hero's Armor (Fight.spawn sets them
## from its kind, its master's entry and the depth).
var armor: float = 0.0
var pen: float = 0.0
var ignore_armor: bool = false
## Out of the fight: killed (dead) or left without dying (gone, no kill and no drops).
var dead: bool = false
var gone: bool = false
var statuses: StatusList
## Per-foe cooldowns of the heroes' weapons (key -> fight time it may be struck again).
var cds: Dictionary = {}
## Afflict: on the fight's list of afflicted foes; damage over time built up and not yet dealt (burn, venom,
## Viper Venom); seconds to the next payout; when it may freeze again; what set it burning and whether that fire
## spreads; the hero whose afflictions these are (seat).
var sick: bool = false
var burn_acc: float = 0.0
var psn_acc: float = 0.0
var vip_acc: float = 0.0
var dot_t: float = 0.0
var thaw: float = 0.0
var burn_src: String = ""
## Blood Scripture shares a status and payout timer with Viper Venom.
var vip_src: String = "daggers"
var spread: String = ""
var sick_by: int = 0
## The hero-only weapons (ArmsHero1): beam ticks in a row in a lantern's light and the last one's time; when it may
## be pinned again; the thorn that leaps on when it dies (leaps left, damage, pin seconds); Night of Thorns' thorns.
var lit_n: int = 0
var lit_t: float = -INF
var pin_no: float = -INF
var thorn_l: int = 0
var thorn_d: float = 0.0
var thorn_dur: float = 0.0
var thorns: int = 0
## Spawn number in this fight, for the view and for tests.
var id: int = 0
## Knockback velocity; fades.
var kx: float = 0.0
var ky: float = 0.0
## Archer: seconds to the next arrow.
var cd: float = 0.0
## Rider: its lane's direction and the seconds it has left.
var lane_dx: float = 0.0
var lane_dy: float = 0.0
var life: float = 0.0
## Warden: holds its place on an encirclement's shrinking ring (the fight's event, StageEvent) at angle ring_a.
var ringed: bool = false
var ring_a: float = 0.0
## Thief: the seed of his weave.
var seed: float = 0.0
## Rival duel: phase (Duel), seconds left in it, and the locked dash direction.
var phase: int = 0
var phase_t: float = 0.0
var aim_x: float = 0.0
var aim_y: float = 0.0
## A rival by the paced stage's rule: when he came, his first speed and how much of it he gains a second (0: none).
var born: float = 0.0
var base_speed: float = 0.0
var grow: float = 0.0
## Brought by the Swarm (its speed and damage factors are in speed and dmg already).
var swarm: bool = false
## An Ascent echo floor's guardian (a rival duelist's echo): the floor's guardian, not one of the chasing rivals
## (not in Fight.rivals_alive), and an elite for kill merit, not a rival.
var echo: bool = false
## Master: its stage entry in masters.json, the charge clock and direction, the cast clock, the wind-up.
var spec: Dictionary = {}
var charge: float = 0.0
var charging: bool = false
var cvx: float = 0.0
var cvy: float = 0.0
var cast: float = 0.0
var wind: float = 0.0
var wind_max: float = 0.0
## Master move state: an aim angle, a point (blink target, whirl centre, fissure origin), lanes (5 numbers each).
var move_a: float = 0.0
var move_x: float = 0.0
var move_y: float = 0.0
var lanes: PackedFloat64Array = PackedFloat64Array()

enum Duel { CHASE, AIM, DASH, REST }


## Ordinary: may be culled to make room or vanish when far away.
func ordinary() -> bool:
	return not boss and not elite and not ev
