extends SceneTree
## Benchmark (step 2): time of one Fight.step() with 220 foes alive, mean over 3,000 steps, repeated 3 times,
## for the grid separation (the game's) and the plain scan (game.js runSeparateAll) for comparison.
## Run: Godot --headless --path <slice> --script res://tools/bench_foes.gd
## The hero walks a slow circle and cannot fall (test-only health); foes are topped up to 220 between steps,
## outside the timed part, so every timed step has exactly 220 foes.

const STEPS: int = 3000
const ROUNDS: int = 3


func _round(data: FightData, use_grid: bool, round_no: int) -> float:
	var f: Fight = Fight.new(data, 100 + round_no, PackedInt32Array([0]), false)
	f.spawning = false
	f.sep_use_grid = use_grid
	f.hero_hp[0] = 1e12
	var total: int = 0
	var cmd: Array[HeroCommand] = [null]
	for s: int in STEPS + 300:
		while f.foe_count() < 220:
			f.spawn_foe(f.rng.randi_range(0, 2), 0, f.rng.randf() * TAU, f.rng.randf() < 0.5)
		var a: float = float(s) * 0.004
		cmd[0] = HeroCommand.from_vector(Vector2(cos(a), sin(a)))
		var t0: int = Time.get_ticks_usec()
		f.step(cmd)
		if s >= 300:   # the first 5 s let the crowd form; not timed
			total += Time.get_ticks_usec() - t0
	return float(total) / float(STEPS)


func _init() -> void:
	var data: FightData = FightData.load_default()
	print("BENCH foes=220 steps=%d rounds=%d debug_build=%s" % [STEPS, ROUNDS, OS.is_debug_build()])
	for use_grid: bool in [true, false]:
		var means: PackedFloat64Array = PackedFloat64Array()
		for r: int in ROUNDS:
			means.append(_round(data, use_grid, r))
		print("BENCH %s: mean step %s usec" % ["grid      " if use_grid else "plain scan", ", ".join(Array(means).map(func(v: float) -> String: return "%.0f" % v))])
	print("BENCH DONE")
	quit()
