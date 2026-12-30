extends SceneTree
## Where a fight step's time goes with a big crowd, and a number that proves the fight did not change:
##   godot --headless --path godot -s res://tools/step_profile.gd [-- <heroes> [<seconds> [<seed> [<stage> [rich]]]]]
## rich: the heroes start from the seed's hero, learn eight times as fast and take varied cards (many weapons).
## The heroes cannot die, circle near one another and take their first card; the Swarm comes at 15 seconds. The
## times are of the steps with at least CROWD foes standing. The mark is a hash over the state after every step: a
## change that is only faster leaves it as it was. Run one alone: other work on the PC spoils the times.

const CROWD: int = 150
const HEROES: int = 7
const PARTS: PackedStringArray = ["before", "move foes", "push apart", "touch", "terrain", "attacks", "weapons", "after"]


class Timed extends Fight:
	var at: int = 0
	var spent: PackedInt64Array = PackedInt64Array()

	func lap(part: int) -> void:
		var now: int = Time.get_ticks_usec()
		spent[part] += now - at
		at = now

	func _move_foes(t: float) -> void:
		lap(0)
		super(t)
		lap(1)

	func _separate() -> void:
		super()
		lap(2)

	func _touch() -> void:
		super()
		lap(3)

	func _step_attacks() -> void:
		lap(4)
		super()
		lap(5)

	func _sweep() -> void:
		lap(6)
		super()


func _init() -> void:
	var a: PackedStringArray = OS.get_cmdline_user_args()
	_run(a[0].to_int() if a.size() > 0 else 4, a[1].to_int() if a.size() > 1 else 75,
			a[2].to_int() if a.size() > 2 else 4242, a[3].to_int() if a.size() > 3 else 3, a.size() > 4)
	quit()


func _run(n: int, secs: int, seed_n: int, stage: int, rich: bool) -> void:
	var mods: Array = [["max", "=", 1e9]]
	if rich:
		mods.append(["xp_mul", "=", 8.0])
	var lead: int = seed_n % HEROES if rich else 0
	var f: Timed = Timed.new(seed_n, stage, 0, mods, [], lead, 3 if rich else 1)
	f.spent.resize(PARTS.size())
	for i: int in range(1, n):
		f.join(mods, (lead + i) % HEROES, 3 if rich else 1)
	if n > 1:
		f.begin_coop(true)
	var total: PackedInt64Array = PackedInt64Array()
	total.resize(PARTS.size())
	var times: PackedInt64Array = PackedInt64Array()
	var foes: int = 0
	var mark: int = 0
	while f.result == "" and f.steps < 60 * secs:
		if f.steps == 15 * 60:
			f.swarm_at = f.time()
			f.ev_calm = 0.0
		for h: FightHero in f.heroes:
			var a: float = f.time() * 0.8 + float(h.seat)
			f.set_move(h.seat, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
			while not h.choices.is_empty() or not h.hand.is_empty():
				if h.hand.is_empty():
					f.next_choice(h.seat)
				f.pick(h.seat, (f.steps + h.level) % h.hand.size() if rich else 0)
		f.spent.fill(0)
		var t0: int = Time.get_ticks_usec()
		f.at = t0
		f.step()
		f.lap(7)
		var all: int = Time.get_ticks_usec() - t0
		if f.alive_count() >= CROWD:
			times.append(all)
			foes += f.alive_count()
			for i: int in PARTS.size():
				total[i] += f.spent[i]
		mark = hash([mark, _state(f)])
	print("%d heroes, stage %d, seed %d: mark %d, %d kills, level %d, %.0f s" % [n, stage, seed_n, mark, f.kills, f.heroes[0].level, f.time()])
	if times.is_empty():
		print("  never %d foes" % CROWD)
		return
	var sum: int = 0
	for t: int in times:
		sum += t
	times.sort()
	print("  %d steps with %.0f foes on average: %.2f ms average, %.2f ms p99" % [times.size(), float(foes) / times.size(),
			sum / 1000.0 / times.size(), times[int(times.size() * 0.99)] / 1000.0])
	for i: int in PARTS.size():
		print("  %-11s %.3f ms" % [PARTS[i], total[i] / 1000.0 / times.size()])


func _state(f: Fight) -> PackedFloat64Array:
	var n: PackedFloat64Array = PackedFloat64Array([float(f.rng.state), float(f.kills), float(f.spawned), f.damage_total,
			f.jade, float(f.drops.size()), float(f.events.size()), float(f.attacks.size()), float(f.hero_shots.size())])
	for h: FightHero in f.heroes:
		n.append_array([h.x, h.y, h.hp, h.xp, float(h.level)])
	for e: Foe in f.foes:
		n.append_array([float(e.id), e.x, e.y, e.hp, e.kx, e.ky])
	return n
