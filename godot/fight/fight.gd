class_name Fight
extends RefCounted
## A whole fight with no screen, no input device and no clock of its own: the view calls step() 60 times a second,
## passes what the players ask through set_move() and dash(), and reads heroes, foes, attacks and events. It never
## writes to the fight. Randomness comes from one seeded stream (rng), time from the step count. Same seed and same
## inputs, same fight.
##
## So far: heroes move and Wind Step; foes enter at the edge of the fight's fixed view (1280 x 720 world units, the
## same on every screen), move in their kind's way (FoeAi), push each other apart and hurt by touch; archers and the
## six masters attack through Attack; one damage call for heroes' hits (deal); the spawn director sends ordinary
## foes, elites and the master; each hero's Armory (weapons, passives, inscriptions, unions) and the card deal
## (offer, pick, reroll, banish_card); every weapon, union and passive firing (Arms); drops, pick-ups, XP, level-ups
## and the loot of a win (Loot); hazard storms and the desert wind (Storms); the stage events on the director's
## timeline, the Blood Moon among them (StageEvents, ev); the stage's terrain, solids and breakables (Terrain,
## terrain). Not yet: the gear uniques, the account (gear, shards and pages are recorded in loot, not made).
## The numbers are in data/fight/; the JavaScript original is src/fight/game.js on main.

var data: FightData
var rng: RngStream
var stage: FightData.StageRules
var stage_index: int = 0
## The original stage (0 to 5) whose ground, terrain, master, music and storm stage_index wears (FightData.look_of:
## stages go on without end, and stage 7 looks like stage 1).
var look: int = 0
## Tribulation level, 0 to 10.
var peril: int = 0
var steps: int = 0
## Seconds per step.
var dt: float = 0.0
var heroes: Array[FightHero] = []
## Foes in the fight. A foe that died or left this step stays in the list (dead = true) until the step ends.
var foes: Array[Foe] = []
var attacks: Array[Attack] = []
## The heroes' weapon shots and ground zones (Arms moves them, in the order they were made), and the weapons'
## delayed strikes.
var hero_shots: Array[Attack] = []
var hero_zones: Array[Attack] = []
var hero_later: Array[Dictionary] = []
## Whether the last hit deal() made was critical (the Nine-Ring Broadsword's Ring Song reads it).
var last_crit: bool = false
## Afflict: the foes with damage over time or frost on them, Thunder Verse's arcs left this step, and the
## Assassin's Mark multiplier of the hit now running (Arms.hit sets it).
var sick: Array[Foe] = []
var volts: int = 0
var mark_now: float = 1.0
## The stage's master once it has arrived, else null.
var master: Foe = null
## Rules of this fight that modes and vows change through modifiers: foe_hp, foe_speed, foe_dmg, master_hp,
## master_dmg, hero_dmg, heal, qi (XP from qi), loot (odds of merit seals, chests, shards and pages), spawn_rate,
## elite_rate (all 1 at first) and hurt (what damage to a hero is multiplied by).
var world: StatSheet
var kills: int = 0
var spawned: int = 0
## Damage the heroes dealt, by source, and in all.
var damage_by: Dictionary = {}
var damage_total: float = 0.0
## Run totals keep the original source even after a weapon is fused. Support is separate
## from damage so a buff or a control effect never double-counts another weapon's hits.
var hits_by: Dictionary = {}
var kills_by: Dictionary = {}
var support_by: Dictionary = {}
## Loot found this run that is not a drop on the ground: Jade and spirit stones (kills, pick-ups, boons, the win).
var jade: float = 0.0
var stones: int = 0
## Drops on the ground (Loot moves and picks them up), and the run-loot entries for the account to make into items
## later: {type: "merit", n} (a merit seal), {type: "shard", n, own (the hero played, else a random one)}, {type: "page"}.
var drops: Array[Drop] = []
var loot: Array[Dictionary] = []
## Loot.collect's reused lists of the drops picked up this step and by whom (empty between steps).
var _got: Array[Drop] = []
## Where the foes stand while the weapons strike (Arms.step).
var field: FoeField = FoeField.new()
var _got_by: Array[FightHero] = []
var elites: int = 0
## Rival duelists felled, whenever they fall (the run's merit counts them apart from grunts and elites), and how many
## of them were elites (all rivals but a test's are: they are in elites too, as the JavaScript game counts them).
var rivals: int = 0
var rival_elites: int = 0
## Rival duelists standing now (any: the paced rule's, an event's, a Vow's hunter, the Ascent's echoes).
var rivals_alive: int = 0
## Masters killed (foes with boss: the trial's master, the Ascent's master guardians); counted only, read by the run's
## summary (kills = grunts + elites + boss_kills).
var boss_kills: int = 0
## The Blood Moon is up (StageEvents switches it on while the event runs): double qi, triple drop odds, ordinary
## foes 1.2 times as fast and coming 1.6 times as often.
var moon: bool = false
## The stage event under way (StageEvent; null when none), the timeline's slots still to come (seconds), the events
## seen this run (id -> true), when the calm after the last one ends, and how many began.
var ev: StageEvent = null
var ev_slots: PackedFloat64Array = PackedFloat64Array()
var ev_seen: Dictionary = {}
var ev_calm: float = 0.0
var events_run: int = 0
## The paced stage's own event rules (events.json paced; StageEvents.start): on, whether its slots' jitter and the
## Swarm's moment are drawn yet (at the first step), when the Swarm comes (INF: not this stage) and whether it came;
## the events a slot picks from. The rival duelists' rule (paced.rivals): on, the next check, the seconds the chance
## has been rising (only while the window is open and fewer than alive_max rivals stand; 0 when one comes), the
## rule's rivals standing and how many came.
var ev_paced: bool = false
var ev_rolled: bool = false
var swarm_at: float = INF
var swarm_came: bool = false
var ev_pool: Array = []
var rivals_on: bool = false
var rival_next: float = INF
var rival_wait: float = 0.0
var rivals_up: Array[Foe] = []
var rivals_came: int = 0
## The Ascent mode: foe health at spawn keeps growing with the run's clock, with no cap, at one more base health
## every _hp_secs seconds (ascent_growth; 0: the stage's rule, capped at the stage's length).
var _hp_secs: float = 0.0
## Storms: when the next falls; stage 6's desert wind: whether it blows, its direction, seconds left, the next one.
var storm_next: float = 0.0
var gust_on: bool = false
var gust_dx: float = 0.0
var gust_dy: float = 0.0
var gust_t: float = 0.0
var gust_next: float = 0.0
## When the last mercy bun dropped.
var mercy_t: float = 0.0
## "" while it goes on, then "won" or "lost".
var result: String = ""
## Arts, unions ("fus:<id>") and awakenings ("awk:<id>") met this run, in the order first met, for the account's
## codex (meta.js markSeen, which the JavaScript game calls during the run).
var seen: PackedStringArray = PackedStringArray()
## What happened in the last step, for the view and sound: {type, foe, hero, amount, source}. Cleared at each step.
var events: Array[Dictionary] = []
## The stage's solids and breakables (Terrain). Tests of an empty field call terrain.set_on(false) before the first step.
var terrain: Terrain
## The Vows in force (FightVows; null without: set_vows), the Ascent (FightAscent; null unless its rank was reached:
## ascent_rules), and whether a master has fallen this run (the Vows' rewards and the Ascent read it).
var vows: FightVows = null
var asc: FightAscent = null
var master_fell: bool = false
## Damage to heroes is multiplied by this as well, at the moment of the hit: on a paced stage 1 + pace dmg_per_min x
## the run's minutes (step), in the Ascent mode FightAscent.time_hurt (the longer a run and a floor last, the more a
## hit hurts); 1 with use_js_pace. A foe's health is fixed when it spawns and never grows.
var hurt_time: float = 1.0
## The stage master's rage on a paced stage (data/fight/rules.json pace rage_every, rage_step): one more for every
## rage_every seconds it has lived, each adding rage_step to its damage; its hits never take hurt_time. 0 with
## use_js_pace and in the Ascent mode (its guardians keep the floor's growth). The HUD reads it.
var master_rage: int = 0
var _master_t: float = 0.0
## Whether foes' Armor cuts the heroes' hits (data/fight/rules.json foe_armor_on). The JavaScript game has no foe
## Armor, so the tests that compare a fight with it switch this off before the first step; deal() reads it at every
## hit, so the opening bandits made in _init follow it too.
var foe_armor: bool = true
## The stage's own length (data/fight/rules.json pace): the master at pace run_length and the director's schedule
## stretched to it, getting hit growing with the minutes (hurt_time). use_js_pace() switches it off for the tests that
## compare a fight with the JavaScript game (3:00, no growth of the hits), before the first step.
var paced: bool = false

## Co-op's rules (scaling, the Sworn Bond, rescues); null with one hero.
var coop: Coop = null
## Whose screen this is (a seat), for the view alone: no rule may read it, or the games of a party would differ.
var view_seat: int = 0

var _hz: float = 60.0
var _alive: int = 0
var _spawn_in: float = 0.0
var _next_elite: float = 0.0
var _master_at: float = 0.0
# The stage's length (rules run_length, or pace run_length when paced), the director's stretch (that over rules
# run_length; exactly 1 when not paced, so the JavaScript game's numbers are untouched) and the hits' growth a minute.
var _run_len: float = 0.0
var _stretch: float = 1.0
# Seconds the director's schedule runs ahead of the clock (0; the Ascent mode: schedule_full).
var _ahead: float = 0.0
var _pace_dmg: float = 0.0
var _diff_dmg: float = 1.0
# The Blood Moon's spawn rate and foe pace (data/fight/events.json).
var _moon_spawn: float = 1.0
var _moon_pace: float = 1.0
var _vanish_at: float = 0.0
var _cell: float = 64.0
var _view_w: float = 0.0
var _view_h: float = 0.0
var _hero_r: float = 0.0
var _knock_keep: float = 1.0
# How many cells the grid that pushes foes apart has each way (a power of two).
const GRID: int = 32
var _sep_xs: PackedFloat64Array = PackedFloat64Array()
var _sep_ys: PackedFloat64Array = PackedFloat64Array()
var _sep_rs: PackedFloat64Array = PackedFloat64Array()
var _sep_first: PackedInt32Array = PackedInt32Array()
var _sep_last: PackedInt32Array = PackedInt32Array()
var _sep_next: PackedInt32Array = PackedInt32Array()
var _sep_moved: PackedByteArray = PackedByteArray()
var _sep_push: float = 0.0
var _slow_pace: float = 0.0
var _knock_stop: float = 0.0
var _crit_cap: float = 0.0
var _hero_pen_cap: float = 0.0
var _foe_armor_k: float = 0.0
var _foe_armor_cap: float = 0.0
var _afflict_base_floor: float = 0.0
var _dps_ring: PackedFloat64Array = PackedFloat64Array()
var _dps_n: int = 0
var _dps_at: float = 0.0


## The account's foe health factor (hero stat enemy_hp), set at the start.
var _enemy_hp: float = 1.0


## world_mods change the fight's own rules (see world) before anything reads them, as a vow or the Ascent would.
## hero_i and stars: which hero, and the account's stars for them (the signature weapon and the hero-only arts).
## start_weapon: the hero's own weapon the player chose to start with (empty: the signature).
## start_with: arts held from the start (buildHero's startWith). The account gives none: a run begins with the starting
## weapon alone (the owner, 24 December 2026).
func _init(seed32: int, stage_i: int = 0, peril_n: int = 0, hero_mods: Array = [], world_mods: Array = [],
		hero_i: int = 0, stars: int = 1, start_with: PackedStringArray = PackedStringArray(),
		start_weapon: String = "") -> void:
	data = FightData.shared()
	rng = RngStream.new(seed32)
	stage_index = stage_i
	look = data.look_of(stage_i)
	stage = data.stage_rules(stage_i)
	peril = peril_n
	_hz = data.rule("steps_per_second")
	dt = 1.0 / _hz
	_view_w = data.rule("view_w")
	_view_h = data.rule("view_h")
	_hero_r = data.hero.get("r", 14.0)
	_knock_keep = DetMathV8.exp_v8(-data.rule("knock_fade") * dt)
	foe_armor = data.rule("foe_armor_on") > 0.0
	_dps_ring.resize(32)
	world = StatSheet.new({"foe_hp": 1.0, "foe_speed": 1.0, "foe_dmg": 1.0, "master_hp": 1.0, "master_dmg": 1.0, "hero_dmg": 1.0, "heal": 1.0, "qi": 1.0, "loot": 1.0,
		"spawn_rate": 1.0, "elite_rate": 1.0, "storm": 1.0, "hurt": stage.dmg * _power(data.rule("peril_dmg"), peril)})
	world.apply(world_mods, "start")
	# The field's layout comes from the stage and the fight's seed (a hash per cell), not from the random stream.
	terrain = Terrain.new(data.terrain)
	terrain.reset(look, terrain.seed_part_of(seed32))
	mercy_t = FightData.num(data.loot, "mercy_first")
	# The pace first: the level curve reads it (Loot.goal_at), also for the levels a hero starts with.
	var pace: Dictionary = data.rules.get("pace", {})
	paced = FightData.num(pace, "on") > 0.0
	_run_len = FightData.num(pace, "run_length") if paced else data.rule("run_length")
	_stretch = _run_len / data.rule("run_length") if paced else 1.0
	_pace_dmg = FightData.num(pace, "dmg_per_min") if paced else 0.0
	# The account's foe health (the Meridian Chart's wagers, buildHero's enemyHp); in co-op the highest of the party's.
	_add_hero(hero_mods, hero_i, stars, start_with, start_weapon)
	_next_elite = data.rule("elite_first") * _stretch / world.get_stat("elite_rate")
	_master_at = _run_len
	_diff_dmg = stage.dmg * _power(data.rule("peril_dmg"), peril)
	var moon_rules: Dictionary = data.events["moon"]
	_moon_spawn = FightData.num(moon_rules, "spawn")
	_moon_pace = FightData.num(moon_rules, "pace")
	Storms.start(self)
	StageEvents.start(self)
	_vanish_at = sqrt(_view_w * _view_w + _view_h * _view_h) * data.rule("vanish_view") + data.rule("vanish_extra")
	# Separation looks at the 3 x 3 cells around a foe, so a cell is as wide as the widest pair of foes can reach.
	var big: float = 0.0
	for k: FightData.FoeKind in data.kinds.values():
		big = maxf(big, k.r * (1.0 if k.boss else data.rule("elite_r")))
	# Foes are filed in their cell before the pushes start and not filed again when pushed: the margin covers that.
	_cell = ceilf(big * 2.0 + data.rule("separate_margin"))
	_sep_push = data.rule("separate_push")
	_slow_pace = data.rule("slow_pace")
	_knock_stop = data.rule("knock_stop")
	_crit_cap = data.rule("crit_cap")
	_hero_pen_cap = data.rule("hero_pen_cap")
	_foe_armor_k = data.rule("foe_armor_k")
	_foe_armor_cap = data.rule("foe_armor_cap")
	_afflict_base_floor = Afflict._n(self, "base_floor")
	_sep_first.resize(GRID * GRID)
	_sep_last.resize(GRID * GRID)
	# Every fight opens with six bandits just inside the view, three on each side.
	var opening: Array = data.rules.get("opening_angles", [])
	for v: Variant in opening:
		var a: float = v
		spawn("bandit", false, a, true)
		spawn("bandit", false, PI + a, true)


func _add_hero(hero_mods: Array, hero_i: int, stars: int, start_with: PackedStringArray, start_weapon: String) -> FightHero:
	var h: FightHero = FightHero.new()
	h.stats = StatSheet.new(data.hero)
	h.stats.apply(hero_mods, "start")
	h.hp = h.stats.get_stat("max")
	_enemy_hp = h.stats.get_stat("enemy_hp") if heroes.is_empty() else maxf(_enemy_hp, h.stats.get_stat("enemy_hp"))
	h.lives = int(h.stats.get_stat("lives"))
	h.charges = int(h.stats.get_stat("dash_charges"))
	h.index = hero_i
	h.seat = heroes.size()
	h.stars = stars
	h.rerolls = int(h.stats.get_stat("rerolls"))
	h.banishes = int(h.stats.get_stat("banishes"))
	h.ward_t = h.stats.get_stat("ward_cd")
	h.ward = h.ward_t > 0.0
	h.goal = Loot.goal_at(self, 1)
	h.haste_cap = data.rule("haste_cap")
	heroes.append(h)
	h.armory = Armory.new(data, h.stats, hero_i, stars)
	h.armory.start(start_with, start_weapon)
	_armory_events(h)
	# The hero-only weapons' start hooks (the JavaScript game's artX.init).
	ArmsHero2.init(h)
	ArmsHero4.init(h)
	# Levels a hero starts with (start_level, from outside the fight), each queuing its choice.
	for i: int in int(h.stats.get_stat("start_level")):
		Loot.level_up(self, h)
	return h


## Another player's hero joins (co-op): called after the fight is made and before begin_coop. Returns its seat, or -1
## when the party is full or the fight has begun.
func join(hero_mods: Array, hero_i: int, stars: int, start_weapon: String = "") -> int:
	if steps > 0 or coop != null or heroes.size() >= Coop.most(data):
		return -1
	return _add_hero(hero_mods, hero_i, stars, PackedStringArray(), start_weapon).seat


## Everybody is here: the co-op rules begin (Coop). Called once before the first step; nothing with one hero.
func begin_coop(bond: bool) -> void:
	if steps == 0 and coop == null and heroes.size() > 1:
		coop = Coop.new(self, bond)
		for h: FightHero in heroes:
			h.goal = Loot.goal_for(self, h)
		_next_elite = data.rule("elite_first") * _stretch / world.get_stat("elite_rate")


## The wider arsenal on or off for every hero's cards (rules.json wide_arsenal sets it at the start; a test or a
## mode may change it before the first step).
func use_wide_arsenal(on: bool) -> void:
	for h: FightHero in heroes:
		h.armory.wide = on


## ranks.js 'start': from the 15th rank on, every hero starts the run with a ward up, even one with no recharge
## for it. Called once, right after the fight is made and before its first step.
func start_ward() -> void:
	for h: FightHero in heroes:
		if not h.ward:
			h.ward = true
			h.ward_source = ""


## What the account allows hero i's armory (arts.js artUnlocked and artOfferable read the account): the hero's
## level on the account, the arts kept unlocked for good, and the manuals learned. Until this is called every art
## is open (the fight tests' default). Called once, right after the fight is made and before its first step.
func account_arts(hero_i: int, level: int, keep: PackedStringArray, learned: PackedStringArray) -> void:
	var a: Armory = heroes[hero_i].armory
	a.all_unlocked = false
	a.hero_level = level
	a.keep = keep
	a.learned = learned


## vows.js 'prestart': the Vows in force (deg: {id: degree}, pts: their points; Vows.apply_start on the account
## made their run tunes and hero changes already). Called once, right after the fight is made and before its first
## step; nothing when deg is empty.
func set_vows(deg: Dictionary, pts: float) -> void:
	if deg.is_empty():
		return
	vows = FightVows.new(self, deg, pts)


## The Ascent for this fight, with the account's rank perks (Ranks.perk: the ranks' unlocks and the chart's Ascent
## points): open (the climb is offered when the master falls), gifts at a rest, the rest's heal, a gift before floor 1, a revive once per climb. Called
## once before the first step; a fight without it ends when the master falls.
func ascent_rules(open: bool, gifts: float, rest_heal: float, start_gift: bool, life: bool) -> void:
	asc = FightAscent.new(self)
	asc.open = open
	asc.gifts_n = gifts
	asc.rest_heal = rest_heal
	asc.start_gift = start_gift
	asc.life_perk = life


## The Ascent mode (FightAscent.start_mode): the climb in this stage's look begins at once, after from floors (a
## checkpoint). Called once before the first step, after ascent_rules.
func ascent_mode(from: int) -> void:
	if asc == null:
		ascent_rules(true, 3.0, 0.0, false, false)
	asc.start_mode(self, from)


## The Ascent's buttons at the summit and the rests: "bank", "ascend", "descend" (FightAscent.act).
func ascent_act(what: String) -> bool:
	return asc != null and asc.act(self, what)


## Moves the master's arrival (Burning Incense; the Ascent: never).
func set_master_at(t: float) -> void:
	_master_at = t


## The JavaScript game's pace for the tests that compare with it: the master at 3:00, the schedule unstretched, no
## growth of the hits, no limit on attack speed (FightHero.haste_cap), the linear level curve. Called before the
## first step and before set_vows (it sets the master's time back).
func use_js_pace() -> void:
	for h: FightHero in heroes:
		h.armory.wide = false
	paced = false
	_run_len = data.rule("run_length")
	_stretch = 1.0
	_pace_dmg = 0.0
	hurt_time = 1.0
	master_rage = 0
	_master_at = _run_len
	_next_elite = data.rule("elite_first") / world.get_stat("elite_rate")
	# The JavaScript game has no limit on attack speed.
	for h: FightHero in heroes:
		h.haste_cap = 0.0
	StageEvents.start(self)
	# The JavaScript game's level curve (Loot.goal_at): 5 more qi for every level.
	for h: FightHero in heroes:
		h.goal = Loot.goal_at(self, h.level)


## The Ascent mode's schedule (FightAscent.start_mode): the director as it stands after the JavaScript game's 3:00,
## unstretched, as the old Ascent began after its master fell: spawns at full speed, every kind of foe, full touch
## damage, foe health and speed fully grown. Only the climb's own hit growth (FightAscent.time_hurt) starts at 0.
func schedule_full() -> void:
	_stretch = 1.0
	_ahead = data.rule("run_length")
	_next_elite = minf(_next_elite, time() + data.rule("elite_first") / world.get_stat("elite_rate"))


## The Ascent mode's foe health (FightAscent.start_mode): at spawn 1 + (the schedule's clock) / hp_secs times the
## base, growing with the whole run's time and never capped (a stage's stops at its length).
func ascent_growth(hp_secs: float) -> void:
	_hp_secs = hp_secs


## The stage's length in seconds (when the master is due unless a vow or the Ascent moves it).
func run_length() -> float:
	return _run_len


## The director's stretch: the stage's length over the JavaScript game's 3:00 (1 when not paced). The event timeline
## and Burning Incense are timed by it too.
func pace_stretch() -> float:
	return _stretch


## The field cleared for the Ascent (ascClearField): every foe leaves, the foes' attacks and storms end, and the
## next foes, elite and storm wait at least spawn_wait, elite_wait and storm_wait seconds.
func clear_field(spawn_wait: float, elite_wait: float, storm_wait: float) -> void:
	for e: Foe in foes:
		if not e.dead:
			vanish(e)
	for a: Attack in attacks:
		a.ended = true
	var t: float = time()
	_spawn_in = maxf(_spawn_in, spawn_wait)
	_next_elite = maxf(_next_elite, t + elite_wait)
	storm_next = maxf(storm_next, t + storm_wait)


## The run ends as a win now (the Ascent's bank or descent, or a fall after the master fell): the master's loot.
func end_won() -> void:
	if result != "":
		return
	result = "won"
	_emit("won")
	if asc != null and asc.mode:
		# The Ascent mode has no trial and no master of its own: no win's Jade or master's loot; the field's
		# valuables are still gathered.
		Loot.sweep_field(self)
	else:
		Loot.win(self)


func time() -> float:
	return float(steps) / _hz


## When the master is due (seconds).
func master_at() -> float:
	return _master_at


## What damage to a hero is multiplied by for the stage and the Tribulation alone (the JavaScript game's diff.dmg;
## the world's hurt starts there and vows may change it).
func diff_dmg() -> float:
	return _diff_dmg


## Foes in the fight now (not counting those that died or left this step).
func alive_count() -> int:
	return _alive


## The hero of the player at this screen (view_seat): for the view, never for a rule.
func mine() -> FightHero:
	return heroes[view_seat]


func set_move(hero_i: int, x: float, y: float) -> void:
	heroes[hero_i].want_x = x
	heroes[hero_i].want_y = y


## Wind Step: a short burst the way the hero faces, with a moment of not being hurt. Safe moments never chain: a new
## one needs dash_inv_gap seconds since the last. Returns false when no charge is ready.
func dash(hero_i: int) -> bool:
	var h: FightHero = heroes[hero_i]
	if result != "" or not h.alive() or h.charges <= 0:
		return false
	var cd: float = maxf(data.rule("dash_inv_gap"), h.stats.get_stat("dash_cd"))
	if h.charges >= int(h.stats.get_stat("dash_charges")):
		h.cool = cd
	h.charges -= 1
	h.dash = data.rule("dash_secs")
	var t: float = time()
	var safe: float = data.rule("dash_inv")
	if h.inv < safe and t - h.dash_inv_at >= data.rule("dash_inv_gap") - 1e-6:
		h.inv = safe
		h.dash_inv_at = t
	Arms.on_dash(self, h)
	_emit("dash", null, h)
	return true


## Wind Step toward (x, y) (a unit vector) whichever way the hero faces: the auto-dodge's (AutoDodge).
func dash_toward(hero_i: int, x: float, y: float) -> bool:
	var h: FightHero = heroes[hero_i]
	if result != "" or not h.alive() or h.charges <= 0:
		return false
	h.dx = x
	h.dy = y
	return dash(hero_i)


## Deals a hand of cards to a hero (a level-up). The fight waits for pick() before it means anything; the deal
## draws from the fight's stream, so when it happens is part of the fight.
func offer(hero_i: int) -> Array[Dictionary]:
	var h: FightHero = heroes[hero_i]
	h.hand = h.armory.choices(rng, int(FightData.num(data.deal, "hand")))
	_emit("offer", null, h)
	return h.hand


## Takes the oldest choice waiting for the hero (a level-up or a chest) and deals its hand; {} when none waits.
## The fight does not pause itself: the caller stops stepping while a hand is out, as the JavaScript game does.
func next_choice(hero_i: int) -> Dictionary:
	var h: FightHero = heroes[hero_i]
	if h.choices.is_empty():
		return {}
	var c: Dictionary = h.choices.pop_front()
	if c.has("hand"):
		# A shrine's blessings were drawn when it was won.
		var cards: Array = c["hand"]
		h.hand = []
		for v: Variant in cards:
			var card: Dictionary = v
			h.hand.append(card)
		_emit("offer", null, h)
	elif str(c.get("kind", "")) == "chest" and Loot.chest_filler(self, h):
		# The endless modes' last upgrades come from levels alone: a chest offers boons.
		h.hand = h.armory.boon_hand(int(FightData.num(data.deal, "hand")))
		_emit("offer", null, h)
	else:
		offer(hero_i)
	return c


## Takes card i of the hand.
func pick(hero_i: int, i: int) -> bool:
	var h: FightHero = heroes[hero_i]
	if i < 0 or i >= h.hand.size():
		return false
	var card: Dictionary = h.hand[i]
	h.hand = []
	if str(card["kind"]) == "ascent":
		_emit("picked", null, h, 0.0, str(card["id"]))
		return asc != null and asc.act(self, str(card["act"]))
	if str(card["kind"]) == "gift":
		_emit("picked", null, h, 0.0, str(card["id"]))
		var gifted: bool = asc != null and asc.pick_gift(self, h, card)
		Loot.refresh_goal(self, h)
		return gifted
	if str(card["kind"]) == "blessing":
		var blessed: bool = StageEvents.bless(self, h, str(card["boon"]))
		Loot.refresh_goal(self, h)
		_emit("picked", null, h, 0.0, str(card["id"]))
		return blessed
	var ok: bool = h.armory.take(card)
	_armory_events(h)
	Loot.refresh_goal(self, h)
	_emit("picked", null, h, 0.0, str(card["id"]))
	return ok


## A whole new hand, for one reroll.
func reroll(hero_i: int) -> bool:
	var h: FightHero = heroes[hero_i]
	if h.hand.is_empty() or h.rerolls <= 0 or ["blessing", "ascent", "gift", "boon"].has(str(h.hand[0]["kind"])):
		return false
	h.rerolls -= 1
	offer(hero_i)
	return true


## Banishes card i for the rest of the run (weapons, passives and inscriptions only) and puts the first card of a
## new deal that is not in the hand already in its place.
func banish_card(hero_i: int, i: int) -> bool:
	var h: FightHero = heroes[hero_i]
	if i < 0 or i >= h.hand.size() or h.banishes <= 0:
		return false
	var card: Dictionary = h.hand[i]
	var kind: String = card["kind"]
	if kind != "weapon" and kind != "passive" and kind != "inscription":
		return false
	h.armory.banish(str(card["id"]))
	h.banishes -= 1
	h.hand.remove_at(i)
	var held: Dictionary = {}
	for c: Dictionary in h.hand:
		held[str(c["kind"]) + str(c["id"])] = true
	for c: Dictionary in h.armory.choices(rng, int(FightData.num(data.deal, "hand"))):
		if not held.has(str(c["kind"]) + str(c["id"])):
			h.hand.insert(i, c)
			break
	if h.armory.guided:
		TutorialPlan.seat(h.armory, h.hand)
	return true


## Measured effects by art, with one counter per unit (e.g. freezes or HP restored).
func record_support(source: String, effect: String, amount: float = 1.0) -> void:
	if not support_by.has(source):
		support_by[source] = {}
	var row: Dictionary = support_by[source]
	var before: float = row.get(effect, 0.0)
	row[effect] = before + amount


## Heals a living hero, at most to full.
func heal(h: FightHero, n: float, source: String = "") -> void:
	if not (n > 0.0) or not h.alive() or (coop != null and coop.broken(h)):
		return
	var before: float = h.hp
	h.hp = minf(h.stats.get_stat("max"), h.hp + n * world.get_stat("heal"))
	if h.hp > before:
		if source != "":
			record_support(source, "HP restored", h.hp - before)
		_emit("heal", null, h, h.hp - before)


# What the armory asks of the fight: healing, the ward's time, boons' loot, and the announcements, passed on.
func _armory_events(h: FightHero) -> void:
	for ev: Dictionary in h.armory.events:
		var type: String = ev["type"]
		match type:
			"heal":
				heal(h, FightData.num(ev, "amount"), str(ev["id"]))
			"ward_clamp":
				h.ward_recharge_source = str(ev["id"])
				var cd: float = h.stats.get_stat("ward_cd")
				if h.ward_t > cd:
					h.ward_t = cd
			"boon":
				var gain: Dictionary = data.boon_gain.get(str(ev["id"]), {})
				if gain.has("heal"):
					heal(h, FightData.num(gain, "heal"))
				if gain.has("jade"):
					jade += FightData.num(gain, "jade")
				if gain.has("stones"):
					stones += int(FightData.num(gain, "stones"))
			"seen":
				if not seen.has(str(ev["id"])):
					seen.append(str(ev["id"]))
				_emit(type, null, h, 0.0, str(ev["id"]))
			_:
				_emit(type, null, h, 0.0, str(ev["id"]))
	h.armory.events.clear()


func step() -> void:
	if result != "":
		return
	events.clear()
	steps += 1
	var t: float = time()
	# Getting hit grows more lethal with the minutes of a paced stage (the Ascent mode sets its own in asc.tick).
	if paced and (asc == null or not asc.mode):
		hurt_time = 1.0 + _pace_dmg * t / 60.0
		if master != null and not master.dead:
			master_rage = floori((t - _master_t) / FightData.num(data.rules["pace"] as Dictionary, "rage_every"))
	_sample_dps(t)
	_direct(t)
	StageEvents.tick(self, t)
	for h: FightHero in heroes:
		_move_hero(h)
	_move_foes(t)
	_separate()
	_touch()
	terrain.step(self)
	_step_attacks()
	Arms.step(self)
	if coop != null:
		coop.tick(self)
	_sweep()
	# The win gate (the Ascent) may keep the run going past the master; the victory is banked when the run ends.
	if master != null and master.dead and not master.gone and asc != null and asc.gate(self, master):
		if master != null and master.dead:
			master = null
	if master != null and master.dead and not master.gone:
		end_won()
	elif not _any_hero_alive():
		# A fall after the master fell is still a won trial.
		if asc != null and asc.began:
			end_won()
		else:
			result = "lost"
			_emit("lost")
	else:
		Loot.collect(self)
		Loot.check_levels(self)
		if vows != null:
			vows.tick(self, t)
		if asc != null and asc.phase != "":
			asc.tick(self, t)


# ---------- damage ----------

## A hero's hit on a foe: the one damage call. Rolls a critical hit from the hero's crit chance (crit 1: always,
## 0: never, -1: roll), multiplies by the hero's dmg_mul, rounds, records the damage by source, and kills at 0.
## proc: the hit may set off the hero's inscriptions (Afflict.on_hit); damage over time and arcs pass false.
## quiet: the view shows no number for it (damage over time, beam ticks; the JavaScript game's quiet hits).
## Returns the damage dealt.
func deal(e: Foe, n: float, source: String = "other", hero_i: int = 0, crit: int = -1, proc: bool = true,
		quiet: bool = false) -> float:
	if e.dead or not (e.hp > 0.0) or not (n > 0.0):
		return 0.0
	var h: FightHero = heroes[hero_i]
	var hs: StatSheet = h.stats
	var is_crit: bool = crit == 1
	if crit < 0:
		is_crit = rng.next() < minf(_crit_cap, hs.crit)
	var vuln_was: float = e.vuln
	var dmg_mul: float = hs.dmg_mul
	var raw: float = n * dmg_mul * (hs.crit_dmg if is_crit else 1.0) * vuln_was
	var tune: float = world.hero_dmg
	# The foe's Armor (0 for most foes on the early stages, and for all with foe_armor off), less the hero's
	# penetration, takes its share of the hit; the inscriptions below still work from the whole hit.
	var cut: float = ArmorMath.share(raw, e.armor, hs.armor_pen, _hero_pen_cap, _foe_armor_k, _foe_armor_cap) if foe_armor and e.armor > 0.0 else 0.0
	var dmg: float = maxf(1.0, JsNum.math_round(raw * (1.0 - cut) * tune)) if cut > 0.0 else maxf(1.0, JsNum.math_round(raw * tune))
	var dealt: float = minf(dmg, e.hp)
	damage_by[source] = damage_by.get(source, 0.0) + dealt
	hits_by[source] = hits_by.get(source, 0) + 1
	damage_total += dealt
	h.dealt += dealt
	e.hp -= dmg
	if proc:
		# The inscriptions work from the damage before the world's hero_dmg tune (their own hits get it then),
		# with the hero's damage multiplier, the foe's vulnerability and the Mark taken back out.
		var pre: float = dmg if tune == 1.0 and cut == 0.0 else maxf(1.0, JsNum.math_round(raw))
		Afflict.on_hit(self, h, e, pre / (maxf(_afflict_base_floor, dmg_mul) * vuln_was * mark_now), is_crit)
	# Set after the inscriptions, whose arcs are hits of their own (never critical).
	last_crit = is_crit
	# The hero-only weapons' hit hooks (the JavaScript game's artX.struck, run on its "hit" event): the Ledger's ink.
	ArmsHero3.struck(self, h, e, source)
	if quiet:
		events.append({"type": "hit", "foe": e, "hero": h, "amount": dmg, "source": source, "quiet": true})
	else:
		events.append({"type": "hit", "foe": e, "hero": h, "amount": dmg, "source": source})
	# The hit also lands on the breakables near the foe (the JavaScript game's terrain 'hit' hook).
	terrain.on_hit(self, e, dmg)
	if is_crit:
		events.append({"type": "crit", "foe": e, "hero": h, "amount": dmg, "source": source})
	if e.hp <= 0.0:
		_kill(e, source, h, is_crit)
	return dmg


## Damage to a foe with nothing added (tests, scripted moments). Returns the health it really lost.
func strike(e: Foe, amount: float, source: String = "other") -> float:
	if e.dead or not (amount > 0.0):
		return 0.0
	var dealt: float = minf(amount, e.hp)
	e.hp -= amount
	if e.hp <= 0.0:
		_kill(e, source)
	return dealt


## Pushes a foe away from (from_x, from_y): force is about how far it slides. Masters do not move; elites half.
func knock(e: Foe, from_x: float, from_y: float, force: float) -> void:
	if e.boss or e.dead or not (force > 0.0):
		return
	var ax: float = e.x - from_x
	var ay: float = e.y - from_y
	var d: float = sqrt(ax * ax + ay * ay)
	if d == 0.0:
		d = 1.0
	var v: float = force * data.rule("knock_fade") * (data.rule("knock_elite") if e.elite else 1.0)
	var cap: float = data.rule("knock_max")
	e.kx = clampf(e.kx + ax / d * v, -cap, cap)
	e.ky = clampf(e.ky + ay / d * v, -cap, cap)


## Damage to a hero: armour takes up to armor_cap percent off, then a moment of not being hurt. An extra life
## brings a fallen hero back at half health and strikes the foes around. pen and ignore: the attacker's penetration
## of the hero's Armor and whether it skips that Armor (damage reduction counts either way).
## What a master's (or guardian's) hit is multiplied by for its rage on a paced stage: (1 + rage_step) ^ master_rage
## (rage_mode "compound"), or 1 + rage_step x master_rage ("add"); 1 otherwise.
func rage_mul(boss: bool) -> float:
	if not boss or master_rage == 0:
		return 1.0
	var pace: Dictionary = data.rules["pace"]
	var step: float = FightData.num(pace, "rage_step")
	if str(pace.get("rage_mode", "add")) == "compound":
		return _power(1.0 + step, master_rage)
	return 1.0 + step * master_rage


## Whether a hit takes hurt_time: not a paced stage's master's (it rages instead).
func timed_hit(boss: bool) -> bool:
	if asc != null and asc.mode:
		return not (boss and asc.boss_rage())
	return not (boss and paced)


## timed false: the hit does not take hurt_time (a paced stage's master: timed_hit).
func hurt(h: FightHero, n: float, source: String = "", pen: float = 0.0, ignore: bool = false, timed: bool = true,
		fixed: float = 0.0) -> void:
	if h.inv > 0.0 or not (n > 0.0 or fixed > 0.0) or not h.alive():
		return
	if h.ward:
		if h.ward_source != "":
			record_support(h.ward_source, "Ward blocks")
		h.ward_source = ""
		h.ward = false
		h.ward_t = h.stats.get_stat("ward_cd")
		h.inv = data.rule("ward_inv")
		_emit("ward", null, h, n, source)
		# The hero-only weapons' ward hooks (the JavaScript game's artX.ward, run on its "ward" event): Yan
		# Zhaoxue's riposte and counter-roar.
		ArmsHero4.ward(self, h)
		return
	var armor: float = clampf(h.stats.get_stat("armor") + (ArmsWide.armor_add(self, h) if h.armory.wide else 0.0), 0.0,
		data.rule("armor_cap"))
	var raw: float = n * world.get_stat("hurt") * (1.0 - armor / 100.0)
	if hurt_time != 1.0 and timed:
		raw *= hurt_time
	if coop != null:
		raw *= coop.hurt_mul(h)
	# fixed: damage no growth scales (a storm burst's share of max health), cut by the same armor.
	if fixed > 0.0:
		raw += fixed * (1.0 - armor / 100.0)
	# Armor (armor_flat, from the chart's prestige layers) after damage reduction; 0 for every hero by default.
	var flat: float = h.stats.get_stat("armor_flat")
	if flat > 0.0 and not ignore:
		raw *= 1.0 - armor_cut(raw, flat, pen)
	var amount: float = maxf(1.0, JsNum.math_round(raw))
	h.hp = maxf(0.0, h.hp - amount)
	h.inv = data.rule("hurt_inv")
	h.hit_inv = time() + h.inv
	_emit("hurt", null, h, amount, source)
	_last_breath(h)


## Health taken with no armour, ward or moment of safety in the way (the Sworn Bond).
func drain(h: FightHero, n: float, source: String) -> void:
	if not h.alive():
		return
	h.hp = maxf(0.0, h.hp - n)
	_emit("drain", null, h, n, source)
	_last_breath(h)


# A hero at 0 health with a life left gets up at once and strikes the foes around.
func _last_breath(h: FightHero) -> void:
	if h.hp == 0.0 and h.lives > 0:
		h.lives -= 1
		h.hp = JsNum.math_round(h.stats.get_stat("max") * data.rule("revive_hp"))
		h.inv = data.rule("revive_inv")
		_emit("revive", null, h)
		var reach: float = data.rule("revive_reach")
		var hit_n: float = h.stats.get_stat("damage") * data.rule("revive_hit")
		var hi: int = heroes.find(h)
		for e: Foe in foes:
			# Measured to the foe's edge, as foesWithin does in the JavaScript game.
			if not e.dead and sqrt(_d2(e.x, e.y, h.x, h.y)) - e.r <= reach:
				deal(e, hit_n, "revive", hi)


## A hero's Armor's share of a foe's hit (ArmorMath.share): the foe's penetration at most pen_cap, then
## armor / (armor + armor_flat_k x hit), at most armor_flat_cap, so at least half of every hit always lands.
func armor_cut(hit: float, armor: float, pen: float) -> float:
	return ArmorMath.share(hit, armor, pen, data.rule("pen_cap"), data.rule("armor_flat_k"), data.rule("armor_flat_cap"))


## A foe's Armor's share of a hero's hit (ArmorMath.share): the hero's penetration at most hero_pen_cap, then
## armor / (armor + foe_armor_k x hit), at most foe_armor_cap.
func foe_armor_cut(hit: float, armor: float, pen: float) -> float:
	return ArmorMath.share(hit, armor, pen, data.rule("hero_pen_cap"), data.rule("foe_armor_k"), data.rule("foe_armor_cap"))


## A new foe's Armor: its kind's armor times the depth, which is the stage's armor (0 on the first two stages) plus
## foe_armor_peril for each Tribulation level and foe_armor_floor for each Ascent floor; elites have elite_armor
## times as much.
func foe_armor_at(k: FightData.FoeKind, elite: bool) -> float:
	var floor_n: float = float(asc.n) if asc != null else 0.0
	var depth: float = stage.armor + peril * data.rule("foe_armor_peril") + floor_n * data.rule("foe_armor_floor")
	return k.armor * depth * (data.rule("elite_armor") if elite else 1.0)


## The share of a hero's Armor foe e's hits take away: a master's own entry in masters.json ("pen"), else its kind's.
func foe_pen(e: Foe) -> float:
	if e.boss and e.spec.has("pen"):
		return FightData.num(e.spec, "pen")
	return e.pen


## Gives a foe's attack the foe's way through Armor (its penetration, and ignoreArmor from the foe's kind or from
## the move's own entry, move: {} for none).
func arm_attack(a: Attack, e: Foe, move: Dictionary = {}) -> void:
	a.pen = foe_pen(e)
	a.ignore_armor = e.ignore_armor or move.get("ignoreArmor", false) == true


## Hero damage a second over the last dps_secs seconds (the master's health is raised to match it).
func dps30() -> float:
	var t: float = time()
	if _dps_n < 2:
		return damage_total / t if t > 0.0 else 0.0
	var span: int = mini(int(data.rule("dps_secs")), _dps_n - 1)
	return (_dps_ring[(_dps_n - 1) % 32] - _dps_ring[(_dps_n - 1 - span) % 32]) / float(span)


func _sample_dps(t: float) -> void:
	if t >= _dps_at:
		_dps_at = floorf(t) + 1.0
		_dps_ring[_dps_n % 32] = damage_total
		_dps_n += 1


## A foe falls. by: the hero whose hit killed it (null for strike()), whose kill effects then run (Afflict.on_kill).
func _kill(e: Foe, source: String, by: FightHero = null, crit: bool = false) -> void:
	if e.dead:
		return
	e.dead = true
	e.hp = minf(0.0, e.hp)
	_alive -= 1
	if e.kind.ai_id == FightData.Ai.RIVAL and not e.echo:
		rivals_alive -= 1
	kills += 1
	var count: int = kills_by.get(source, 0)
	kills_by[source] = count + 1
	if e.boss:
		master_fell = true
		boss_kills += 1
		# His rage goes with him: a later master or guardian starts calm.
		master_rage = 0
	Loot.on_kill(self, e, by)
	if by != null:
		by.felled += 1
		Afflict.on_kill(self, by, e, crit)
	_emit("kill", e, by, 0.0, source)


# ---------- foes in and out ----------

## Puts a foe in the fight. kind "" picks one the way the director does. Without at_x/at_y it enters just outside
## the fixed view around the first hero, along angle (random when NAN); near: just inside the view's edge.
## Returns null when the fight is full and nobody can be culled to make room.
func spawn(kind_name: String = "", elite: bool = false, angle: float = NAN, near: bool = false,
		at_x: float = NAN, at_y: float = NAN, spread: float = 0.0) -> Foe:
	if _alive >= most_foes("foe_cap") and not _cull():
		return null
	var t: float = time()
	if kind_name == "":
		kind_name = _pick_kind(t + _ahead)
	var k: FightData.FoeKind = data.kind(kind_name)
	if k == null:
		return null
	var x: float = at_x
	var y: float = at_y
	if is_nan(at_x) or is_nan(at_y):
		var a: float = angle if not is_nan(angle) else rng.next() * TAU
		var ux: float = DetMathV8.cos_v8(a)
		var uy: float = DetMathV8.sin_v8(a)
		var edge: float = minf(_view_w / 2.0 / absf(ux), _view_h / 2.0 / absf(uy))
		var d: float = edge * data.rule("near_edge") if near else edge + data.rule("spawn_margin")
		# spread: up to that much further out, at random (an ambush's wave).
		if not near and spread > 0.0:
			d += rng.next() * spread
		var at: FightHero = heroes[0] if coop == null else coop.spawn_hero(self)
		x = at.x + ux * d
		y = at.y + uy * d
		# Another hero may be looking at that spot: further out along the same line, until nobody sees it.
		if coop != null and not near:
			for i: int in 60:
				if not coop.seen(self, x, y, data.rule("spawn_margin") - 1.0):
					break
				x += ux * 40.0
				y += uy * 40.0
	# Health grows until the stage's length and is fixed now; speed follows the stretched schedule to the same top.
	var g: float = t + _ahead if _hp_secs > 0.0 else minf(t + _ahead, _run_len)
	var gs: float = minf((t + _ahead) / _stretch, data.rule("run_length"))
	var hp: float
	if k.boss:
		hp = _master_hp(k)
	else:
		hp = (k.hp * (1.0 if k.fixed else 1.0 + g / (_hp_secs if _hp_secs > 0.0 else data.rule("growth_hp_secs"))) * stage.hp
			* _power(data.rule("peril_hp"), peril) * (data.rule("elite_hp") if elite else 1.0) * _enemy_hp * world.get_stat("foe_hp"))
	var e: Foe = Foe.new()
	e.kind = k
	e.elite = elite
	e.boss = k.boss
	e.loot = "elite" if elite else k.name
	e.x = x
	e.y = y
	e.r = k.r * (data.rule("elite_r") if elite else 1.0)
	e.hp = maxf(1.0, JsNum.math_ceil(hp))
	e.max_hp = e.hp
	e.speed = ((k.speed + gs * k.growth) * (data.rule("elite_speed") if elite else 1.0) * stage.speed
		* (1.0 if k.boss else world.get_stat("foe_speed")))
	# foe_dmg and master_dmg are applied at the touch, so a change mid-fight reaches every foe.
	e.dmg = k.dmg if k.boss else k.dmg * (data.rule("elite_dmg") if elite else 1.0) * _ramp(t + _ahead)
	e.statuses = StatusList.new(data.status_on_master if k.boss else {}, data.status_own_clock)
	e.armor = foe_armor_at(k, elite)
	e.pen = k.pen
	e.ignore_armor = k.ignore_armor
	FoeAi.on_spawn(self, e)
	spawned += 1
	_alive += 1
	if k.ai_id == FightData.Ai.RIVAL:
		rivals_alive += 1
	e.id = spawned
	foes.append(e)
	_emit("spawn", e)
	if elite:
		_emit("elite", e)
		if vows != null:
			vows.on_elite(self, e)
	return e


## Master health: its base for the stage and tribulation, raised toward master_dps times the heroes' recent damage a
## second, at most master_cap times the base, so a strong build still gets a real fight.
func _master_hp(k: FightData.FoeKind) -> float:
	var base: float = k.hp * stage.hp * _power(data.rule("peril_master_hp"), peril) * _enemy_hp * (coop.master_mul if coop != null else 1.0)
	var cap: float = base * minf(data.rule("master_cap"), data.rule("master_cap_base") + data.rule("master_cap_peril") * peril)
	return maxf(base, minf(data.rule("master_dps") * dps30(), cap)) * world.get_stat("master_hp")


## A limit on the foes standing at once (rules.json foe_cap, spawn_cap); a party's field holds more.
func most_foes(key: String) -> int:
	return int(data.rule(key) * (coop.crowd if coop != null else 1.0))


## Culls until n more foes fit (a master's riders, an event's wave).
func make_room(n: int) -> void:
	var over: int = _alive + n - most_foes("foe_cap")
	while over > 0 and _cull():
		over -= 1


## Touch damage is halved at 0:00 and grows to full at 1:30, so the opening is gentle.
func _ramp(t: float) -> float:
	var from: float = data.rule("ramp_from")
	return from + (1.0 - from) * minf(1.0, t / (data.rule("ramp_secs") * _stretch))


func _pick_kind(t: float) -> String:
	var roll: float = rng.next()
	var m: PackedFloat64Array = stage.mix
	if t > data.rule("guard_after") * _stretch and roll < m[0]:
		return "guard"
	if t > stage.archer_after * _stretch and roll < m[0] + m[1]:
		return "archer"
	if t > data.rule("scout_after") * _stretch and roll > 1.0 - m[2]:
		return "scout"
	return "bandit"


## The spawn director: the master at the end of the stage's time, elites on their own timer, and ordinary foes
## faster and faster, two at a time once the first minute is behind.
func _direct(t: float) -> void:
	# Tried every step until there is room for the master.
	if t >= _master_at and master == null:
		StageEvents.wind_up(self)
		master = spawn("master", false, 0.0)
		if master != null:
			_master_t = t
			Storms.on_master(self, t)
			if vows != null:
				vows.on_master(master)
			_emit("master", master)
	# The schedule's clock (ahead of t in the Ascent mode).
	var s: float = t + _ahead
	# An elite never arrives while an event is announced, so the two announcements do not collide.
	if master == null and t >= _next_elite and not StageEvents.warning(self):
		_next_elite += (maxf(data.rule("elite_every_min"), data.rule("elite_every") - peril * data.rule("elite_every_peril"))
			* _stretch / world.get_stat("elite_rate"))
		spawn("guard" if s > data.rule("elite_guard_after") * _stretch else "bandit", true)
	Storms.direct(self, t)
	_spawn_in -= dt
	if _spawn_in <= 0.0:
		_spawn_in = (maxf(data.rule("spawn_every_min"), data.rule("spawn_every") - s / _stretch * data.rule("spawn_every_drop"))
			/ (1.0 + peril * data.rule("spawn_peril")) / (_moon_spawn if moon else 1.0)
			/ world.get_stat("spawn_rate"))
		if _alive < most_foes("spawn_cap"):
			spawn()
			var from: float = data.rule("double_from") * _stretch
			var full: float = data.rule("double_full") * _stretch
			if master == null and s > from and (s >= full or rng.next() < (s - from) / (full - from)):
				spawn()


## Makes room at the cap: the ordinary foe farthest from the first hero leaves.
func _cull() -> bool:
	var worst: Foe = null
	var far: float = 0.0
	var h: FightHero = heroes[0]
	for e: Foe in foes:
		if e.dead or not e.ordinary():
			continue
		if coop != null:
			h = nearest_hero(e.x, e.y)
		var d: float = _d2(e.x, e.y, h.x, h.y)
		if d > far:
			far = d
			worst = e
	if worst == null:
		return false
	vanish(worst)
	return true


## Leaves the fight without dying: no kill, no drops.
func vanish(e: Foe) -> void:
	if e.dead:
		return
	e.gone = true
	e.dead = true
	e.hp = 0.0
	_alive -= 1
	if e.kind.ai_id == FightData.Ai.RIVAL and not e.echo:
		rivals_alive -= 1
	_emit("vanish", e)


func _sweep() -> void:
	var w: int = 0
	var n: int = foes.size()
	while w < n and not foes[w].dead:
		w += 1
	if w < n:
		for i: int in range(w + 1, n):
			var e: Foe = foes[i]
			if not e.dead:
				foes[w] = e
				w += 1
		foes.resize(w)
	w = 0
	for i: int in attacks.size():
		var a: Attack = attacks[i]
		if not a.ended:
			attacks[w] = a
			w += 1
	attacks.resize(w)


# ---------- moving ----------

func _move_hero(h: FightHero) -> void:
	if not h.alive():
		return
	var m: float = sqrt(h.want_x * h.want_x + h.want_y * h.want_y)
	h.moving = m > 0.0
	if h.moving and h.dash <= 0.0:
		h.dx = h.want_x / m
		h.dy = h.want_y / m
	var s: float = 0.0
	if h.dash > 0.0:
		s = data.rule("dash_speed") * dt
	elif h.moving:
		s = h.stats.get_stat("speed") * dt
	h.x += h.dx * s
	h.y += h.dy * s
	h.inv -= dt
	h.dash -= dt
	# Wind Step charges come back one at a time.
	var most: int = int(h.stats.get_stat("dash_charges"))
	if h.charges >= most:
		h.cool = 0.0
	else:
		h.cool -= dt
		if h.cool <= 0.0:
			h.charges += 1
			h.cool = h.cool + maxf(data.rule("dash_inv_gap"), h.stats.get_stat("dash_cd")) if h.charges < most else 0.0
	# Regeneration: health a second, paid out in whole points.
	var regen: float = h.stats.get_stat("regen")
	if regen > 0.0:
		h.regen_acc += regen * dt
		if h.regen_acc >= 1.0:
			var n: float = floorf(h.regen_acc)
			h.regen_acc -= n
			heal(h, n)
	# The ward comes back ward_cd seconds after it took a hit.
	if h.stats.get_stat("ward_cd") > 0.0 and not h.ward:
		h.ward_t -= dt
		if h.ward_t <= 0.0:
			h.ward = true
			h.ward_source = h.ward_recharge_source


## This loop and the two after it run for every foe every step: the helpers are written inline (docs/godot/speed.md).
func _move_foes(t: float) -> void:
	var slow_pace: float = _slow_pace
	var frenzy: float = _moon_pace if moon else 1.0
	var stop: float = _knock_stop
	var solo: bool = heroes.size() == 1
	var h: FightHero = heroes[0]
	var h0x: float = h.x
	var h0y: float = h.y
	var live_h: Array[FightHero] = []
	var live_x: PackedFloat64Array = PackedFloat64Array()
	var live_y: PackedFloat64Array = PackedFloat64Array()
	var ln: int = 0
	if not solo:
		for o: FightHero in heroes:
			if o.hp > 0.0:
				live_h.append(o)
				live_x.append(o.x)
				live_y.append(o.y)
		ln = live_h.size()
	var vanish_at: float = _vanish_at
	var ldt: float = dt
	var knock_keep: float = _knock_keep
	var flist: Array[Foe] = foes
	# By index over the foes there at the start: a master's move may add riders, which move from the next step.
	var n: int = flist.size()
	for i: int in n:
		var e: Foe = flist[i]
		if e.dead:
			continue
		var x: float = e.x
		var y: float = e.y
		var ax: float
		var ay: float
		if solo:
			ax = h0x - x
			ay = h0y - y
		else:
			# nearest_hero(e.x, e.y) against hoisted living hero coords.
			h = heroes[0]
			ax = h0x - x
			ay = h0y - y
			var best: float = INF
			for k: int in ln:
				var ox: float = live_x[k] - x
				var oy: float = live_y[k] - y
				var od: float = ox * ox + oy * oy
				if od < best:
					best = od
					ax = ox
					ay = oy
					h = live_h[k]
		var d: float = sqrt(ax * ax + ay * ay)
		if d > vanish_at and e.ordinary():
			vanish(e)
			continue
		if d == 0.0:
			d = 0.01
		var pace: float = frenzy
		if e.boss:
			e.kx = 0.0
			e.ky = 0.0
			pace = 1.0
		var st: StatusList = e.statuses
		if not st.is_empty():
			st.tick(ldt)
			if st.has("stun"):
				pace = 0.0
			elif st.has("slow"):
				pace *= slow_pace
		if e.kind.ai_id == FightData.Ai.CHASE:
			# walk_to(e, h.x, h.y, e.speed * pace).
			if d >= 1e-3 and (ax != 0.0 or ay != 0.0):
				var s: float = minf(d, e.speed * pace * ldt)
				e.x = x + ax / d * s
				e.y = y + ay / d * s
		else:
			FoeAi.move(self, e, h, d, pace, t)
		var kx: float = e.kx
		var ky: float = e.ky
		if kx != 0.0 or ky != 0.0:
			e.x += kx * ldt
			e.y += ky * ldt
			kx *= knock_keep
			ky *= knock_keep
			if absf(kx) + absf(ky) < stop:
				kx = 0.0
				ky = 0.0
			e.kx = kx
			e.ky = ky


## Moves e toward (tx, ty) by speed * dt, without overshooting.
func walk_to(e: Foe, tx: float, ty: float, speed: float) -> void:
	var ax: float = tx - e.x
	var ay: float = ty - e.y
	var d: float = sqrt(ax * ax + ay * ay)
	if d < 1e-3:
		return
	var s: float = minf(d, speed * dt)
	e.x += ax / d * s
	e.y += ay / d * s


## Solid foes push apart, each touching pair once, the later foe in the list against the earlier one. A grid of
## cells as wide as the widest pair keeps it to the foes nearby. The grid wraps around every GRID cells: foes that
## share a place in it without being neighbours are far more than a pair's width apart, so they never touch.
func _separate() -> void:
	var n: int = foes.size()
	if n > _sep_xs.size():
		_sep_xs.resize(n)
		_sep_ys.resize(n)
		_sep_rs.resize(n)
		_sep_next.resize(n)
		_sep_moved.resize(n)
	# Mutate member Packed*Arrays directly (local aliases trigger COW copies on write in GDScript).
	_sep_first.fill(-1)
	var push: float = _sep_push
	var cell: float = _cell
	for i: int in n:
		_sep_moved[i] = 0
		var e: Foe = foes[i]
		if e.dead or not e.kind.solid:
			continue
		# A pair only ever moves this foe and earlier ones, so this one still stands where it walked to.
		var x: float = e.x
		var y: float = e.y
		var r: float = e.r
		var cx: int = int(floorf(x / cell))
		var cy: int = int(floorf(y / cell))
		var touched: bool = false
		for gx: int in range(cx - 1, cx + 2):
			var row: int = (gx & (GRID - 1)) * GRID
			for gy: int in range(cy - 1, cy + 2):
				var j: int = _sep_first[row + (gy & (GRID - 1))]
				while j >= 0:
					var gap: float = r + _sep_rs[j]
					var ax: float = x - _sep_xs[j]
					if ax < gap and ax > -gap:
						var ay: float = y - _sep_ys[j]
						if ay < gap and ay > -gap:
							var d2: float = ax * ax + ay * ay
							if d2 < gap * gap:
								var len: float = sqrt(d2)
								if len == 0.0:
									len = 1.0
								if len < gap:
									var force: float = (gap - len) * push / len
									x += ax * force
									y += ay * force
									_sep_xs[j] -= ax * force
									_sep_ys[j] -= ay * force
									_sep_moved[j] = 1
									touched = true
					j = _sep_next[j]
		_sep_xs[i] = x
		_sep_ys[i] = y
		_sep_rs[i] = r
		_sep_next[i] = -1
		if touched:
			_sep_moved[i] = 1
		var at: int = (cx & (GRID - 1)) * GRID + (cy & (GRID - 1))
		if _sep_first[at] < 0:
			_sep_first[at] = i
		else:
			_sep_next[_sep_last[at]] = i
		_sep_last[at] = i
	for i: int in n:
		if _sep_moved[i] != 0:
			var e: Foe = foes[i]
			e.x = _sep_xs[i]
			e.y = _sep_ys[i]


func _touch() -> void:
	var foe_mul: float = world.foe_dmg
	var master_mul: float = world.master_dmg
	var hero_r: float = _hero_r
	var live_h: Array[FightHero] = []
	var live_x: PackedFloat64Array = PackedFloat64Array()
	var live_y: PackedFloat64Array = PackedFloat64Array()
	for h: FightHero in heroes:
		if h.hp > 0.0:
			live_h.append(h)
			live_x.append(h.x)
			live_y.append(h.y)
	var ln: int = live_h.size()
	if ln == 0:
		return
	var flist: Array[Foe] = foes
	var n: int = flist.size()
	for i: int in n:
		var e: Foe = flist[i]
		var x: float = e.x
		var y: float = e.y
		var reach: float = e.r + hero_r
		var reach2: float = reach * reach
		for k: int in ln:
			# Where they stand first: hardly any foe touches a hero, so the other questions are rarely asked.
			var dx: float = live_x[k] - x
			if dx >= reach or dx <= -reach:
				continue
			var dy: float = live_y[k] - y
			if dx * dx + dy * dy >= reach2:
				continue
			var h: FightHero = live_h[k]
			if e.dead or not h.alive() or e.statuses.has("stun"):
				continue
			var tn: float = FoeAi.touch_damage(self, e)
			if tn > 0.0:
				hurt(h, tn * (master_mul * rage_mul(true) if e.boss else foe_mul), e.kind.name, foe_pen(e), e.ignore_armor,
						timed_hit(e.boss))


# ---------- attacks ----------

func add_attack(a: Attack) -> Attack:
	attacks.append(a)
	_emit("attack", null, null, 0.0, a.source)
	return a


## A foe's shot (an arrow, a master's leaf or shard) from (x, y) along angle a.
func shoot(x: float, y: float, a: float, speed: float, dmg: float, source: String) -> Attack:
	var s: Attack = Attack.new()
	s.side = Attack.Side.FOE
	s.shape = Attack.Shape.SHOT
	s.x = x
	s.y = y
	s.vx = DetMathV8.cos_v8(a) * speed
	s.vy = DetMathV8.sin_v8(a) * speed
	s.r = FightData.num(data.shot, "hits_within")
	s.life = FightData.num(data.shot, "life")
	s.dmg = dmg
	s.source = source
	return add_attack(s)


func _step_attacks() -> void:
	var n: int = attacks.size()
	for i: int in n:
		var a: Attack = attacks[i]
		if a.ended:
			continue
		if a.delay > 0.0:
			a.delay -= dt
			continue
		match a.shape:
			Attack.Shape.SHOT:
				a.x += a.vx * dt
				a.y += a.vy * dt
				a.life -= dt
				if a.side == Attack.Side.FOE:
					for h: FightHero in heroes:
						if h.alive() and _d2(h.x, h.y, a.x, a.y) < a.r * a.r:
							hurt(h, a.dmg, a.source, a.pen, a.ignore_armor, timed_hit(a.boss))
							a.ended = true
							break
				else:
					for e: Foe in foes:
						if a.ended:
							break
						if e.dead or a.hit.has(e.id) or _d2(e.x, e.y, a.x, a.y) >= (a.r + e.r) * (a.r + e.r):
							continue
						_hero_hits(a, e)
						if a.pierce <= 0:
							a.ended = true
						else:
							a.pierce -= 1
				if a.life <= 0.0:
					a.ended = true
			Attack.Shape.RING:
				a.r += a.grow * dt
				if a.side == Attack.Side.FOE:
					for hi: int in heroes.size():
						var h: FightHero = heroes[hi]
						# Hurts once as its front passes; a Wind Step slips through it.
						if h.alive() and not a.hit.has(-(hi + 1)) and h.inv <= 0.0 \
								and absf(sqrt(_d2(h.x, h.y, a.x, a.y)) - a.r) < a.band:
							a.hit[-(hi + 1)] = true
							hurt(h, a.dmg, a.source, a.pen, a.ignore_armor, timed_hit(a.boss))
				else:
					for e: Foe in foes:
						if not e.dead and not a.hit.has(e.id) and absf(sqrt(_d2(e.x, e.y, a.x, a.y)) - a.r) < a.band + e.r:
							_hero_hits(a, e)
				if a.r >= a.max_r:
					a.ended = true
			Attack.Shape.AREA:
				a.life -= dt
				if a.side == Attack.Side.FOE:
					_area_on_heroes(a)
				else:
					_area_on_foes(a)
				if a.life <= 0.0:
					a.ended = true
			Attack.Shape.STORM:
				Storms.step_shell(self, a)
			Attack.Shape.SPOKES:
				if a.side == Attack.Side.FOE:
					for hi: int in heroes.size():
						var h: FightHero = heroes[hi]
						if h.alive() and not a.hit.has(-(hi + 1)) and h.inv <= 0.0 and _on_spokes(a, h.x, h.y, FightData.num(data.shot, "spoke_reach")):
							a.hit[-(hi + 1)] = true
							hurt(h, a.dmg, a.source, a.pen, a.ignore_armor, timed_hit(a.boss))
				else:
					for e: Foe in foes:
						if not e.dead and not a.hit.has(e.id) and _on_spokes(a, e.x, e.y, e.r):
							_hero_hits(a, e)
				a.life -= dt
				if a.life <= 0.0:
					a.ended = true


## A whirlpool: pulls heroes toward its centre (faster near the core; a Wind Step ignores it), and its core hurts
## every `every` seconds.
func _area_on_heroes(a: Attack) -> void:
	for hi: int in heroes.size():
		var h: FightHero = heroes[hi]
		if not h.alive():
			continue
		var ax: float = a.x - h.x
		var ay: float = a.y - h.y
		var d: float = sqrt(ax * ax + ay * ay)
		if a.pull > 0.0 and d < a.r and d > 0.5 and h.dash <= 0.0:
			var s: float = minf(d, a.pull * dt * (a.pull_rim + (1.0 - a.pull_rim) * (1.0 - d / a.r)))
			h.x += ax / d * s
			h.y += ay / d * s
		var core: float = a.core if a.core > 0.0 else a.r
		if d < core:
			a.tick -= dt
			if a.tick <= 0.0:
				hurt(h, a.dmg, a.source, a.pen, a.ignore_armor, timed_hit(a.boss))
				a.tick = a.every


func _area_on_foes(a: Attack) -> void:
	var once: bool = a.every <= 0.0
	if not once:
		a.tick -= dt
		if a.tick > 0.0:
			return
		a.tick += a.every
	for e: Foe in foes:
		if e.dead or (once and a.hit.has(e.id)):
			continue
		if _d2(e.x, e.y, a.x, a.y) < (a.r + e.r) * (a.r + e.r):
			_hero_hits(a, e)


func _on_spokes(a: Attack, px: float, py: float, extra: float) -> bool:
	var dx: float = px - a.x
	var dy: float = py - a.y
	for j: int in a.n:
		var ang: float = a.angle + j * TAU / a.n
		var ca: float = DetMathV8.cos_v8(ang)
		var sa: float = DetMathV8.sin_v8(ang)
		var along: float = dx * ca + dy * sa
		if along > 0.0 and along < a.length and absf(dy * ca - dx * sa) < a.width + extra:
			return true
	return false


func _hero_hits(a: Attack, e: Foe) -> void:
	a.hit[e.id] = true
	deal(e, a.dmg, a.source, a.hero)
	if e.dead:
		return
	if a.status != "":
		e.statuses.afflict(a.status, a.status_secs, a.status_power)
	if a.knock > 0.0:
		knock(e, a.x, a.y, a.knock)


# ---------- helpers ----------

func nearest_hero(x: float, y: float) -> FightHero:
	var best: FightHero = heroes[0]
	if heroes.size() == 1:
		return best
	var bd: float = INF
	for h: FightHero in heroes:
		if not h.alive():
			continue
		var d: float = _d2(h.x, h.y, x, y)
		if d < bd:
			bd = d
			best = h
	return best


## Lanes across the view through the hero at angle a, offsets lanes apart (rider charges): x, y, dx, dy, length each.
func lanes_at(h: FightHero, a: float, offsets: Array[int]) -> PackedFloat64Array:
	var ux: float = DetMathV8.cos_v8(a)
	var uy: float = DetMathV8.sin_v8(a)
	var cav: Dictionary = data.moves["cavalry"]
	var len: float = sqrt(_view_w * _view_w + _view_h * _view_h) + FightData.num(cav, "lane_extra")
	var apart: float = FightData.num(cav, "lane_apart")
	var out: PackedFloat64Array = PackedFloat64Array()
	for o: int in offsets:
		out.append_array([h.x - ux * len / 2.0 - uy * o * apart, h.y - uy * len / 2.0 + ux * o * apart, ux, uy, len])
	return out


func view_w() -> float:
	return _view_w


func view_h() -> float:
	return _view_h


static func _d2(ax: float, ay: float, bx: float, by: float) -> float:
	return (ax - bx) * (ax - bx) + (ay - by) * (ay - by)


func _any_hero_alive() -> bool:
	for h: FightHero in heroes:
		if h.alive():
			return true
	return false


## A weapon fired this step (the view's sound and swing).
func emit_fire(h: FightHero, id: String) -> void:
	_emit("fire", null, h, 0.0, id)


## A picture for the view (the JavaScript game's artVfx): look names it in data/view/effects.json; (x, y) is where
## it stands, r its reach, a its turn, half the half-width of an arc, (x2, y2) the far end of a line, e the foe it
## marks. more: what a few looks need besides (a chord's strength c, a circle's points pts, where a shell struck a
## dome ix, iy, ih, how high it was caught h). The fight only tells: nothing reads it back and it takes no random number.
func vfx(look: String, h: FightHero, x: float, y: float, r: float = 0.0, a: float = 0.0, half: float = 0.0,
		x2: float = 0.0, y2: float = 0.0, e: Foe = null, more: Dictionary = {}) -> void:
	var ev: Dictionary = {"type": "vfx", "foe": e, "hero": h, "amount": r, "source": look, "x": x, "y": y, "a": a,
		"half": half, "x2": x2, "y2": y2}
	if not more.is_empty():
		ev["more"] = more
	events.append(ev)


## Something the co-op rules want shown ("fallen", "rescued", "bond_far", "bond_broken", "bond_back", "left").
func tell(type: String, h: FightHero) -> void:
	_emit(type, null, h)


func _emit(type: String, foe: Foe = null, hero: FightHero = null, amount: float = 0.0, source: String = "") -> void:
	events.append({"type": type, "foe": foe, "hero": hero, "amount": amount, "source": source})


## b to the power n for a whole n >= 0, by repeated multiplication (V8's Math.pow differs between machines).
static func _power(b: float, n: int) -> float:
	var out: float = 1.0
	for i: int in n:
		out *= b
	return out
