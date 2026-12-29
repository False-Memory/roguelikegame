class_name StageLook
extends RefCounted
## One stage's ground, light and air in the fight (data/view/stage_look.json), resolved into colours and numbers
## once per fight. A stage without data, or no data at all, gives the plain look (a grey-green ground, white sun).

const PATH: String = "res://data/view/stage_look.json"

## The ground's painting (null: none, the ground is its veil colour) and the veil laid over it.
var ground: Texture2D = null
var veil: Color = Color(0.17, 0.29, 0.27, 1.0)
var tile: float = 1024.0
var exposure: float = 1.05
var sky: Color = Color(0.36, 0.54, 0.53)
var fog: Color = Color(0.31, 0.45, 0.45)
var fog_near: float = 0.95
var fog_far: float = 2.2
var ambient: Color = Color(0.6, 0.7, 0.66)
var ambient_k: float = 0.8
## The hemisphere light's sky colour (what faces straight up gets).
var hemi_sky: Color = Color(0.8, 0.9, 0.85)
var hemi_ground: Color = Color(0.1, 0.17, 0.16)
var sun: Color = Color.WHITE
var sun_k: float = 1.3
## Where the sun shines from (x right, y up, z toward the camera).
var sun_from: Vector3 = Vector3(-0.55, 1.0, 0.35)
var rim: Color = Color(1.0, 0.85, 0.7)
var rim_k: float = 1.0
var shadow: Color = Color(0.05, 0.13, 0.14)
## The ground's worn patches (colour; threshold, softness, strength), its dark blots, its grade (gain, saturation).
var patch: Color = Color(0.16, 0.29, 0.25)
var patch_k: Vector3 = Vector3(0.56, 0.12, 0.0)
var dark: Color = Color(0.06, 0.14, 0.14)
var grade: Vector4 = Vector4(1.0, 1.0, 1.0, 1.0)
## The picture's grade after drawing (r3post.js): split tone, lift, gamma, gain, contrast, saturation, the
## vignette's ink and strength, the glow's strength.
var shadow_tone: Vector3 = Vector3.ONE
var high_tone: Vector3 = Vector3.ONE
var lift: Vector3 = Vector3.ZERO
var gamma: Vector3 = Vector3.ONE
var gain: Vector3 = Vector3.ONE
var contrast: float = 1.0
var sat: float = 1.0
var ink: Vector3 = Vector3(0.5, 0.6, 0.6)
var vig: float = 0.0
var bloom: float = 0.0
## The medallion where the fight starts: its disc, its gold, its glyph.
var emblem_disc: Color = Color(0.04, 0.12, 0.12, 0.42)
var emblem_gold: Color = Color(0.9, 0.8, 0.54)
var glyph: String = ""
var moon_sun: Color = Color(1.0, 0.45, 0.4)
var moon_ambient: Color = Color(0.9, 0.35, 0.35)


static func of(stage: int) -> StageLook:
	var s: StageLook = StageLook.new()
	var d: Dictionary = ViewData.read(PATH)
	var all: Array = ViewData.list(d, "stages")
	s.tile = maxf(ViewData.num(d, "tile", 1024.0), 1.0)
	s.exposure = ViewData.num(d, "exposure", s.exposure)
	var moon: Dictionary = ViewData.part(d, "moon")
	s.moon_sun = ViewData.col(moon, "sun", s.moon_sun)
	s.moon_ambient = ViewData.col(moon, "ambient", s.moon_ambient)
	if all.is_empty():
		return s
	var v: Variant = all[clampi(stage, 0, all.size() - 1)]
	if not (v is Dictionary):
		return s
	var st: Dictionary = v
	var path: String = str(st.get("ground", ""))
	if path != "" and ResourceLoader.exists(path):
		s.ground = load(path) as Texture2D
	s.veil = ViewData.col(st, "veil", s.veil)
	s.sky = ViewData.col(st, "sky", s.sky)
	s.fog = ViewData.col(st, "fog", s.fog)
	var fk: Array = ViewData.list(st, "fog_k")
	if fk.size() == 2:
		s.fog_near = ViewData.to_num(fk[0], s.fog_near)
		s.fog_far = ViewData.to_num(fk[1], s.fog_far)
	var hs: Color = ViewData.col(st, "hemi_sky", Color.WHITE)
	var hg: Color = ViewData.col(st, "hemi_ground", Color.BLACK)
	s.hemi_sky = hs
	s.hemi_ground = hg
	s.ambient = hg.lerp(hs, ViewData.num(d, "hemi_mix", 0.7))
	s.ambient_k = ViewData.num(st, "hemi", s.ambient_k)
	s.sun = ViewData.col(st, "sun", s.sun)
	s.sun_k = ViewData.num(st, "sun_i", s.sun_k)
	s.sun_from = ViewData.vec(st, "sun_dir", s.sun_from)
	s.rim = ViewData.col(st, "rim", s.rim)
	s.rim_k = ViewData.num(st, "rim_k", s.rim_k)
	s.shadow = ViewData.col(st, "shadow", s.shadow)
	var pd: Dictionary = ViewData.part(st, "patch")
	s.patch = ViewData.col(pd, "col", s.patch)
	s.patch_k = Vector3(ViewData.num(pd, "th", 0.56), ViewData.num(pd, "soft", 0.12), ViewData.num(pd, "str", 0.0))
	s.dark = ViewData.col(pd, "dark", s.dark)
	var gr: Array = ViewData.list(st, "grade")
	if gr.size() == 4:
		s.grade = Vector4(ViewData.to_num(gr[0], 1.0), ViewData.to_num(gr[1], 1.0), ViewData.to_num(gr[2], 1.0),
				ViewData.to_num(gr[3], 1.0))
	var em: Dictionary = ViewData.part(st, "emblem")
	s.emblem_disc = ViewData.col(em, "disc", s.emblem_disc)
	s.emblem_gold = ViewData.col(em, "gold", s.emblem_gold)
	s.glyph = str(em.get("glyph", ""))
	var po: Dictionary = ViewData.part(st, "post")
	s.shadow_tone = ViewData.vec(po, "shadow", s.shadow_tone)
	s.high_tone = ViewData.vec(po, "high", s.high_tone)
	s.lift = ViewData.vec(po, "lift", s.lift)
	s.gamma = ViewData.vec(po, "gamma", s.gamma)
	s.gain = ViewData.vec(po, "gain", s.gain)
	s.contrast = ViewData.num(po, "contrast", s.contrast)
	s.sat = ViewData.num(po, "sat", s.sat)
	s.ink = ViewData.vec(po, "ink", s.ink)
	s.vig = ViewData.num(po, "vig", s.vig)
	s.bloom = ViewData.num(po, "bloom", s.bloom)
	return s
