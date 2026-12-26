class_name ViewShade
extends RefCounted
## Materials for what the browser game draws without its tone mapping (r3core.js's paint planes and effects are
## toneMapped:false): pickups, telegraphs, the arts' effects. The world's Environment does no tone mapping (the
## lit surfaces do three.js's in their own shaders, LookShader), so these show their data colour as it is (Godot
## writes an unshaded ALBEDO to the screen unchanged: see LookShader.l_finish). Without fog, as in the browser game.
## The shaders are FxShader's, shared with the other effects.


## An unlit material coloured by its vertices' (and a batch's copies') sRGB colour, shown as that colour on screen;
## alpha: blended by the colour's alpha, both sides drawn.
static func unlit(alpha: bool) -> ShaderMaterial:
	return FxShader.sprite(FxShader.Sprite.PLAIN, false) if alpha else FxShader.solid()


## A soft round blob on a 1 x 1 plane (the browser game's blob shadows and soft glows, r3heroes.js r3hSoftTex): the
## copy's colour at full alpha in the middle, 0.7 of it halfway out, none at the edge.
static func soft() -> ShaderMaterial:
	return FxShader.sprite(FxShader.Sprite.SOFT, false)


## An additive glow on a 1 x 1 plane (r3core.js r3Glow, its radial texture: the copy's colour at full in the middle,
## 0.45 of it a third of the way out, none at the edge), times the copy's alpha.
static func glow() -> ShaderMaterial:
	return FxShader.sprite(FxShader.Sprite.GLOW, true)


## A shot's glow on a 1 x 1 plane (r3shots.js r3sTexGlow: full in the middle, 0.55 a quarter of the way out, none
## at the edge), added to the screen, times the copy's alpha.
static func spark() -> ShaderMaterial:
	return FxShader.sprite(FxShader.Sprite.SPARK, true)


## A shot's trail, added to the screen (r3shots.js r3sTexTrail): none at its tail (UV.x 0), 0.4 of the copy's
## alpha at 0.6 of the way, all of it at the head.
static func trail() -> ShaderMaterial:
	return FxShader.sprite(FxShader.Sprite.TRAIL, true)


## The copy's colour added to the screen, times its alpha (the browser game's additive flames).
static func additive() -> ShaderMaterial:
	return FxShader.sprite(FxShader.Sprite.PLAIN, true)
