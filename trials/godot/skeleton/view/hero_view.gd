class_name HeroView
extends Node3D
## Placeholder hero: a capsule in the hero's colour with a small block showing which way it faces.
## Drawing only: main.gd calls place() with numbers read from the fight; this node never touches the fight.

@onready var body: MeshInstance3D = $Body
@onready var nose: MeshInstance3D = $Nose


func set_color(c: Color) -> void:
	var m: StandardMaterial3D = StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = 0.7
	body.material_override = m


## x, y: world position (game units; world y becomes Godot +Z). dx, dy: facing (unit vector).
func place(x: float, y: float, dx: float, dy: float) -> void:
	position = Vector3(x, 0.0, y)
	rotation = Vector3(0.0, atan2(-dy, dx), 0.0)
