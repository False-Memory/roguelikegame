extends SceneTree
## How long a fight step takes with 1 to 4 heroes, and how a co-op stage goes for simple bots:
##   godot --headless --path godot -s res://tools/coop_speed.gd [-- <heroes> [<seconds of fight>]]
## One hero count at a time can be run side by side with the others.
## The heroes cannot die, walk in circles near one another and take their first card, for a whole stage. Times are
## of this PC and this build; the web build is slower (docs/godot/speed.md).


func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var secs: int = args[1].to_int() if args.size() > 1 else 480
	for n: int in [1, 2, 3, 4]:
		if args.is_empty() or args[0].to_int() == n:
			_run(n, secs)
	quit()


func _run(n: int, secs: int) -> void:
	var f: Fight = Fight.new(4242, 3, 0, [["max", "=", 1e9]])
	for i: int in range(1, n):
		f.join([["max", "=", 1e9]], i, 1)
	f.begin_coop(true)
	var times: PackedInt64Array = PackedInt64Array()
	var foes: float = 0.0
	var levels: int = 0
	while f.result == "" and f.steps < 60 * secs:
		for h: FightHero in f.heroes:
			var a: float = f.time() * 0.8 + float(h.seat)
			f.set_move(h.seat, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
			while not h.choices.is_empty() or not h.hand.is_empty():
				if h.hand.is_empty():
					f.next_choice(h.seat)
				f.pick(h.seat, 0)
				levels += 1
		var t0: int = Time.get_ticks_usec()
		f.step()
		times.append(Time.get_ticks_usec() - t0)
		foes += f.alive_count()
	var last: PackedInt64Array = times.slice(maxi(0, times.size() - 60 * 60))
	last.sort()
	var sum: int = 0
	for t: int in last:
		sum += t
	print("%d heroes: %s at %.0f s, level %d, %d cards, %d kills, %.0f foes on average; last minute's step %.2f ms average, %.2f ms p99, %.2f ms worst" % [n,
		f.result if f.result != "" else "still going", f.time(), f.heroes[0].level, levels, f.kills, foes / f.steps,
		sum / 1000.0 / last.size(), last[int(last.size() * 0.99)] / 1000.0, last[last.size() - 1] / 1000.0])
