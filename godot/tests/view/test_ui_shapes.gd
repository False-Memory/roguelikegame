extends PortTest


func test_shapes_join_into_one_mesh() -> void:
	var s: UiShapes = UiShapes.new()
	s.disc(Vector2(10.0, 10.0), 5.0, Color.RED)
	s.ring(Vector2(10.0, 10.0), 8.0, 2.0, Color.BLUE)
	s.convex(PackedVector2Array([Vector2.ZERO, Vector2(4.0, 0.0), Vector2(0.0, 4.0)]), Color.GREEN)
	eq(s.points.size(), UiShapes.SIDES + (UiShapes.SIDES + 1) * 4 + 3, "every shape's points")
	eq(s.colors.size(), s.points.size(), "a colour for each point")
	eq(s.indices.size(), ((UiShapes.SIDES - 2) + UiShapes.SIDES * 6 + 1) * 3, "every shape's triangles")
	var inside: bool = true
	for i: int in s.indices:
		inside = inside and i >= 0 and i < s.points.size()
	ok(inside, "no triangle points outside the mesh")
	eq(s.indices[s.indices.size() - 3], s.points.size() - 3, "the last shape's triangle uses its own points")


func test_a_ring_looks_as_wide_as_asked() -> void:
	# Its soft edges lie half inside the line: half the colour is reached w apart.
	for w: float in [2.0, 3.0]:
		var s: UiShapes = UiShapes.new()
		s.ring(Vector2.ZERO, 20.0, w, Color.WHITE)
		var inner: float = (s.points[0].length() + s.points[1].length()) * 0.5
		var outer: float = (s.points[2].length() + s.points[3].length()) * 0.5
		ok(absf(outer - inner - w) < 0.001, "a ring %.0f wide" % w)


func test_nothing_to_draw_adds_nothing() -> void:
	var s: UiShapes = UiShapes.new()
	s.disc(Vector2.ZERO, 0.0, Color.WHITE)
	s.disc(Vector2.ZERO, 4.0, Color(1.0, 1.0, 1.0, 0.0))
	s.ring(Vector2.ZERO, 4.0, 1.0, Color.WHITE, 0.0, 0.0)
	eq(s.points.size(), 0, "no points")
	eq(s.indices.size(), 0, "no triangles")
