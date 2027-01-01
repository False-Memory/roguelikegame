class_name Companions
extends Node3D
## The other heroes of a co-op fight as this screen shows them: each its animated model (or a capsule until it has
## come), the marks under it, and the weapons it holds or that circle it. The player's own hero is the world's
## (WorldView). It is made when a co-op fight begins and goes with it. It only reads the fight.
##
## Their models come from a loader of its own (the lobby's keeps only what the lobby shows): asked for one after the
## other before the fight begins (WorldView.want_party), and one that comes later is put on when it is there.

const NODE: String = "Companions"

class Mate:
	extends RefCounted
	var hero: FightHero = null
	var color: Color = Color.WHITE
	var figure: HeroFigure = null
	var body: Node3D = null
	var held: HeldDraw = null
	var arms: ArmsDraw = null
	var sig: String = ""
	var strike: float = 0.0


var mates: Array[Mate] = []
var _world: WorldView


func _init(world: WorldView, f: Fight) -> void:
	name = NODE
	_world = world
	var held_table: Dictionary = {}
	var ht: Variant = FightFx.table().get("held", {})
	if ht is Dictionary:
		held_table = ht
	for h: FightHero in f.heroes:
		if h == f.mine():
			continue
		var m: Mate = Mate.new()
		m.hero = h
		m.color = TestAccount.hero_color(h.index)
		m.sig = WorldView.signature(f, h.index)
		m.figure = HeroFigure.new()
		add_child(m.figure)
		m.body = _capsule(m.color)
		add_child(m.body)
		m.held = HeldDraw.new(held_table)
		add_child(m.held)
		m.arms = ArmsDraw.new(world.art)
		add_child(m.arms)
		mates.append(m)


static func _capsule(c: Color) -> Node3D:
	var n: Node3D = Node3D.new()
	var b: MeshInstance3D = MeshInstance3D.new()
	var cap: CapsuleMesh = CapsuleMesh.new()
	cap.radius = 14.0
	cap.height = 58.0
	b.mesh = cap
	b.position = Vector3(0.0, 29.0, 0.0)
	var mat: ShaderMaterial = HeroModels.plain_lit()
	mat.set_shader_parameter("albedo_color", c)
	b.material_override = mat
	n.add_child(b)
	return n


## The materials the stage lights (WorldView gives them its light and fog with its own).
func look_mats() -> Array[ShaderMaterial]:
	var out: Array[ShaderMaterial] = []
	for m: Mate in mates:
		out.append_array(m.held.look_mats)
	return out


func set_look(look: StageLook) -> void:
	for m: Mate in mates:
		m.figure.reset(m.color, look)
		m.figure.set_look(look)


func set_moon(on: bool) -> void:
	for m: Mate in mates:
		m.figure.set_moon(on)


func set_fog(near: float, far: float) -> void:
	for m: Mate in mates:
		m.figure.set_fog(near, far)


## Puts on the models that have come. true when one was put on.
func take_models() -> bool:
	var any: bool = false
	for m: Mate in mates:
		if m.figure.has_model():
			continue
		var src: HeroModels.Model = _world.party_model(m.hero.index)
		if src != null and m.figure.set_model(src):
			any = true
	return any


## What a step told: their own weapon's strikes, and what their weapons show for a hit.
func hear(evs: Array[Dictionary]) -> void:
	for ev: Dictionary in evs:
		if str(ev["type"]) != "fire":
			continue
		for m: Mate in mates:
			if ev["hero"] == m.hero and str(ev["source"]) == m.sig and m.sig != "":
				m.strike = WorldView.strike_secs(m.hero, m.sig)


func draw(f: Fight, dt: float, real_dt: float, t: float) -> void:
	for m: Mate in mates:
		var h: FightHero = m.hero
		var here: bool = not f.coop.mates[h.seat].gone
		m.figure.visible = here
		m.arms.begin()
		if not here:
			m.body.visible = false
			m.held.reset()
			m.arms.finish()
			continue
		m.figure.pose(f, h, dt, real_dt, t, m.strike)
		m.strike = 0.0
		m.body.visible = not m.figure.has_model()
		m.body.position = Vector3(h.x, 0.0 if h.alive() else 14.0, h.y)
		m.body.rotation = Vector3(0.0, 0.0, 0.0 if h.alive() else PI / 2.0)
		if h.alive():
			var hand: Vector3 = m.figure.hand(h.index)
			_world.draw_hero_marks(f, h, m.color)
			m.held.draw(h, dt, t, hand)
			m.arms.draw_kept(f, h, hand, dt, t)
		else:
			m.held.reset()
		m.arms.finish()
