extends PortTest
## The endless stages (data/fight/endless.json) keep the six stages' fights exactly as they were: fight digests of
## stages 1 to 6 taken with the code before stages became endless (origin/port ec41db4, with this file's _digest)
## must come out the same, foe Armor on, the master's arrival and fight included, at the JavaScript game's pace
## (Fight.use_js_pace: the 3:00 stage; the 5-minute pace is test_stage_pace's).

## [stage index, Tribulation, seconds, digest], measured on origin/port ec41db4.
const BEFORE: Array = [
	[0, 0, 240.0, "fd33f0585ab5fbe04056b2e2 k1091 rwon m1"],
	[1, 0, 240.0, "15d6d846af5d16dc0eb462a2 k998 rwon m1"],
	[2, 0, 240.0, "4e49b3c9a8e903c02cb07d2c k1073 rwon m1"],
	[3, 0, 240.0, "126b986c7d496596f58f41c1 k1150 rwon m1"],
	[4, 0, 240.0, "3128219c1bf22e60d959e1ca k1122 rwon m1"],
	[5, 0, 240.0, "59d2d17a2f32ab733b27f549 k1133 rwon m1"],
	[5, 6, 120.0, "b1ba4daf9f57d8987ca2ec57 k223 r m0"],
	[2, 3, 120.0, "07938269e3c7d495ccb89c66 k260 r m0"]]


## The hero cannot fall and walks a slow circle; everything the fight holds that a stage's numbers touch is hashed:
## the heroes, the damage, kills, spawns, Jade, every foe's place, health, speed, damage, Armor and id, the master.
static func _digest(stage_i: int, peril_n: int, secs: float) -> String:
	var f: Fight = Fight.new(77, stage_i, peril_n, [["max", "=", 1000000000.0], ["dmg_mul", "=", 3.0], ["haste", "=", 2.0]])
	# The JavaScript game's 3:00 pace (data/fight/rules.json pace is the 5-minute stage).
	f.use_js_pace()
	var n: int = int(secs * 60.0)
	for i: int in n:
		var a: float = float(f.steps) / 240.0
		f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
		f.step()
		_answer(f)
		if f.result != "":
			break
		# Kept whole (a stage's storms and events can still bring it down from a thousand million).
		f.heroes[0].hp = f.heroes[0].stats.get_stat("max")
	var nums: PackedFloat64Array = PackedFloat64Array()
	for h: FightHero in f.heroes:
		nums.append_array([h.x, h.y, h.hp, h.inv, float(h.level)])
	nums.append_array([f.damage_total, float(f.kills), float(f.spawned), f.jade, float(f.stones)])
	for e: Foe in f.foes:
		nums.append_array([e.x, e.y, e.hp, e.max_hp, e.speed, e.dmg, e.armor, float(e.id)])
	var ctx: HashingContext = HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(nums.to_byte_array())
	return "%s k%d r%s m%s" % [ctx.finish().hex_encode().substr(0, 24), f.kills, f.result,
			"1" if f.master_fell else "0"]


## Every choice waiting is dealt and its first card taken, as a player who always takes the first card would.
static func _answer(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	for k: int in 20:
		if h.hand.is_empty():
			if h.choices.is_empty():
				return
			f.next_choice(0)
		if h.hand.is_empty() or not f.pick(0, 0):
			h.hand = []


func test_stages_one_to_six_play_as_before() -> void:
	var runs: Array = [[0, 0, 240.0], [1, 0, 240.0], [2, 0, 240.0], [3, 0, 240.0], [4, 0, 240.0], [5, 0, 240.0],
		[5, 6, 120.0], [2, 3, 120.0]]
	for i: int in runs.size():
		var r: Array = runs[i]
		var st: int = r[0]
		var pe: int = r[1]
		var secs: float = r[2]
		var d: String = _digest(st, pe, secs)
		if BEFORE.is_empty():
			print("DIGEST ", r, " ", d)
		else:
			eq(d, str((BEFORE[i] as Array)[3]), "stage %d, Tribulation %d, %d s plays as before" % [st + 1, pe, roundi(secs)])
