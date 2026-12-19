class_name FollowCamera
extends Camera3D
## The game's tilted follow camera, after r3core.js r3CamFit() (the "Far" step only) and r3UpdateCamera():
## the camera sits `dist` away from the focus at `pitch` radians above the ground, looks at the focus 18 units up,
## and the focus eases towards the hero with 1 - exp(-dt * 9) per frame. `dist` is chosen so the screen shows about
## as many world units across as the 2D view does (land.js resize()). Numbers come from res://data/view.json.
## Not ported yet: the Near/Close steps and mouse-wheel zoom, screen shake, the lead in front of the hero.

var pitch: float = 0.93
var look_height: float = 18.0
var follow_rate: float = 9.0
var dist_min: float = 650.0
var dist_max: float = 2200.0
var width_share: float = 0.92
var ref_width_px: float = 1250.0
var scale_min: float = 0.62
var scale_max: float = 1.25

var focus: Vector2 = Vector2.ZERO
var dist: float = 1200.0


func setup(cfg: Dictionary) -> void:
	var cam: Dictionary = cfg.get("camera", {})
	var scr: Dictionary = cfg.get("screen", {})
	fov = FightData.num(cam, "fov_deg", 38.0)
	near = FightData.num(cam, "near", 10.0)
	far = FightData.num(cam, "far", 12000.0)
	pitch = FightData.num(cam, "pitch", pitch)
	look_height = FightData.num(cam, "look_height", look_height)
	follow_rate = FightData.num(cam, "follow_rate", follow_rate)
	dist_min = FightData.num(cam, "dist_min", dist_min)
	dist_max = FightData.num(cam, "dist_max", dist_max)
	width_share = FightData.num(cam, "width_share", width_share)
	ref_width_px = FightData.num(scr, "ref_width_px", ref_width_px)
	scale_min = FightData.num(scr, "scale_min", scale_min)
	scale_max = FightData.num(scr, "scale_max", scale_max)
	keep_aspect = Camera3D.KEEP_HEIGHT # fov is vertical, as in three.js


## Jumps straight to the target (run start).
func snap_to(target: Vector2) -> void:
	focus = target
	_place()


## Eases towards the target; call once per drawn frame with the real frame time.
func follow(target: Vector2, dt: float) -> void:
	var k: float = 1.0 - exp(-maxf(dt, 0.0) * follow_rate)
	focus += (target - focus) * k
	_place()


## Far-step distance for the current window size (r3CamFit, z = 0).
func fit_distance() -> float:
	var size: Vector2 = get_viewport().get_visible_rect().size
	var w: float = maxf(1.0, size.x)
	var h: float = maxf(1.0, size.y)
	var screen_scale: float = clampf(w / ref_width_px, scale_min, scale_max)
	var world_w: float = w / screen_scale
	var aspect: float = w / h
	var tv: float = tan(deg_to_rad(fov) / 2.0)
	return clampf(world_w * width_share / (2.0 * tv * aspect), dist_min, dist_max)


func _place() -> void:
	dist = fit_distance()
	position = Vector3(focus.x, sin(pitch) * dist, focus.y + cos(pitch) * dist)
	look_at(Vector3(focus.x, look_height, focus.y), Vector3.UP)
