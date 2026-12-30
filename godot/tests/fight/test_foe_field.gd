extends PortTest
## FoeField (godot/fight/foe_field.gd): its answers are those of a walk over every foe, in the same order, whatever
## the reach, on both sides of the middle, and for foes that came after it was taken.


func test_near_is_a_walk_over_all() -> void:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1e9]])
	var rng: RngStream = RngStream.new(77)
	for i: int in 180:
		f.spawn("bandit" if i % 9 else "guard", i % 9 == 0, NAN, false, (rng.next() - 0.5) * 2600.0, (rng.next() - 0.5) * 1800.0)
	f.field.take(f.foes)
	# These came after: the field does not know them, the searches still find them.
	for i: int in 12:
		f.spawn("bandit", false, NAN, false, (rng.next() - 0.5) * 900.0, (rng.next() - 0.5) * 900.0)
	f.foes[3].dead = true
	f.foes[40].hp = 0.0
	ok(f.foes.size() > f.field.n, "some foes came later")
	for k: int in 400:
		var x: float = (rng.next() - 0.5) * 2800.0
		var y: float = (rng.next() - 0.5) * 2000.0
		var r: float = rng.next() * [6.0, 40.0, 140.0, 900.0][k % 4]
		var want: Array[int] = []
		var best: int = -1
		var best_d: float = r * r
		for e: Foe in f.foes:
			if e.dead or not (e.hp > 0.0):
				continue
			var d: float = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y)
			if d < (r + e.r) * (r + e.r):
				want.append(e.id)
			if d < best_d:
				best_d = d
				best = e.id
		var got: Array[int] = []
		for e: Foe in Arms.within(f, x, y, r):
			got.append(e.id)
		eq(got, want, "within %.0f of (%.0f, %.0f)" % [r, x, y])
		var one: Foe = Arms.nearest(f, x, y, r)
		eq(one.id if one != null else -1, best, "the nearest within %.0f" % r)
		eq(Arms.any(f, x, y, r), not want.is_empty(), "any within %.0f" % r)
	f.field.drop()
	eq(Arms.within(f, 0.0, 0.0, 1e6).size(), f.foes.size() - 2, "without the field: every living foe")
