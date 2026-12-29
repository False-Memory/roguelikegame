# The fight's look: JavaScript 3D view against the Godot view

What the browser game's 3D view (`src/view3d/`, on `main`) draws in a fight, what the Godot port draws today, and
the plan. Written 21 December 2026 when the port of the fight's graphics started; the "Godot now" column is updated
as parts land (see "Done" at the end).

The rules that shape the plan: the view only reads the fight; the game must run in a browser (Godot's web export,
the Compatibility renderer, WebGL2) at a stable 60 fps with up to 220 foes; what each foe, master and hero looks like
is data (`godot/data/view/`); randomness for looks comes from the view's own generator.

## Gap list

| Part | JavaScript 3D view | Godot before this work | Plan |
|---|---|---|---|
| Camera | 38 degree lens, pitch 0.93, follows the hero, shake and lens punch (`r3core.js`) | Same | Keep |
| Ground | The stage's painting (`assets/grounds/<stage>.webp`) tiled every 1024 units, darkened by a stage veil, with moss/ash/snow patches and lantern pools in its shader (`land.js`, `r3world.js`) | A two-colour check | Done: painting, veil, patches, lantern pools, glowing cracks, paved start, water |
| Sky, light, fog | Per stage: sky colour, fog near/far, hemisphere light, sun colour/strength/direction, ACES tone map (`r3core.js` r3Stages, stage art 3-5); a sky dome with mountains and mist (`r3sky.js`); weather particles (`r3weather.js`) | One sky colour, one sun, flat ambient | Stage table in data: sky, fog, ambient from the hemisphere, sun colour, strength and direction, tone mapping. Mountains, low sun, mist and what drifts in the air: done (`StageAir`). Weather later |
| Terrain solids | A modelled prop per type (lanterns, bamboo, walls, pavilions, braziers, pines...), toon shaded, one instanced draw per type (`r3terrain.js`) | Grey cylinders and brown boxes | Done: the browser game's own models (`StageScenery`, `art/world`), one MultiMesh per type |
| Breakables | Jars, crates, stands per stage, squash and flash on a hit, debris on a break | Coloured cylinders | Done: the browser game's own models, squash, flash and chips on a hit, pieces, dust and a flash on a break |
| Scenery off the field | Chunks of bamboo, rocks, grass, emblems around the camera (`r3world.js`) | None | Done: the plants, stones, pools, boardwalks, bones and dunes one walks through (`StageDress`). With its terrain on, the browser game shows no others |
| Player hero | The hero's animated GLB (`assets/heroes/`), clips Idle, Steady Run, Dash, Attacking 1-4, Running Attack 1-4, Knocked Back, Victory, Defeat; turns smoothly to its way; halo ring in its colour, blob shadow, hurt flash, ward bubble, dash afterimages (`r3heroes.js`, `r3hero-clips.js`) | A capsule with a nose | The GLB from the lobby's loader with the same clips and turning; capsule while it loads or when missing; halo, shadow, flash, ward |
| Held weapons | Flying swords and meteor hammers as GLBs orbiting the hero (`r3held.js`, `assets/weapons/`) | The same models, smaller, with their glow and shell of qi (`held_draw.gd`, `weapon_models.gd`) | Done |
| Foes | 7 kinds, each a baked vertex-animation model (`assets/enemies/<kind>-hi.ef` and `-lo.ef`: 14 files) drawn as one instanced draw per kind and detail level, a toon shader with a rim light and an ink outline; run cycle blended by speed, lean, bob, roll, hit squash, frost tint, spawn rise, a topple-and-sink death with an ink splash, blob shadows, stun stars, rider dust, elite purple and gold glow; the 30 nearest of a big crowd in the detailed model (`r3foes.js`) | Coloured cylinders | The same files and the same idea: one MultiMesh per kind and detail level, a shader that reads the baked poses from a texture; the motions, tints, deaths and shadows as JS |
| Elites, rivals | Elites recoloured purple with a gold glow; a rival is the dark hero model | A gold-tinted cylinder; rivals a cylinder | Elite recolour and glow; rival as a dark capsule first, the hero model later |
| Masters | Six rigged GLBs with props (`assets/bosses/`, manifest), clips Idle, Running, Charge Windup, Charge, Special Windup, Special Release, Defeat driven by the master's clocks; glow and wind-up tells (`r3bosses.js`, `r3boss-clips.js`) | A tall cylinder with a ring | The body GLB and its weapon in its hand, the same clip choice from the same clocks, fetched like the heroes; the cylinder while it loads |
| Telegraphs | Native 3D telegraphs for storms, quake, casts, events (`r3tele.js`) | The same shapes, one shader (`tele_draw.gd`) | Done (see below) |
| Effects | Projectiles with modelled parts (`r3shots.js`), zones with shaders (`r3zones.js`), art effects with brush shaders (`r3artfx.js`, `r3artx0-4.js`), status marks (`r3status.js`), decals (`r3decals.js`), sparks and splashes (`r3fx.js`), bloom and grade (`r3post.js`), cinematic moments (`r3cine.js`) | Balls, discs, rings and flat shapes (`fight_fx.gd`, `effects.json`) | Glowing additive sprites for shots and sparks, status marks on foes, kill ink splashes; bloom where the web build holds 60 fps |

## Where the models come from

- Ground paintings: copied into the Godot project (`godot/art/grounds/`, 1.6 MB), so they are in every build.
- Foes: the 14 `.ef` files are copied into `godot/art/enemies/` (1 MB) and packed into the build.
- Heroes: fetched by the lobby's loader (`view/lobby/hero_models.gd`) from `heroes/` beside the page; the fight
  copies the chosen hero's model from it.
- Masters: fetched the same way from `bosses/` beside the page (about 66 MB in all, never packed). The web host
  must copy `assets/bosses/` to `bosses/` beside the page, as it copies `assets/heroes/` to `heroes/` and
  `assets/music/` to `music/` (all three listed in `web-host.md`). On the desktop a folder `bosses` beside the program, else the repository's
  `assets/bosses`.


## Done

### Map (ground, light, props, grade)

- Ground: each stage's painting and veil, tiled in world space, with the browser game's noise shading, dark blots,
  worn patches and colour grade (`godot/view/world/stage_ground.gd`, numbers in
  `godot/data/view/stage_look.json`). In the same shader: the light and warm pools of the eight lamps nearest to the
  hero, the ember stage's glowing cracks and the lake's glitter, the paved start of stages 4 to 6, and the lake's
  moving sheen with the hero's wake.
- Light, tone and fog: done in the fight's own shaders (`godot/view/world/look_shader.gd`), not by Godot's lights.
  Measured in the web build (pixel samples of screenshots): Godot's sun gives about a third (1/PI) of three.js's
  legacy light, its ambient light did nothing until the sky's share was set to 0, changing the tone mapper at run
  time had no visible effect, and an unshaded colour reaches the screen as it is (no sRGB encoding with the linear
  tone mapper). So the ground, the props and the medallion are unshaded to Godot and compute three.js r149's
  hemisphere and sun light on a Lambert surface, three.js's ACES curve at exposure 1.05, the sRGB encoding and the
  fog mixed in after it. Effects (pickups, telegraphs, arts) show their data colour as it is, as in the browser
  game, where they are not tone mapped.
- Terrain and scenery: the browser game's own models, taken out of the running game. It builds them in code when a
  fight starts, so there were no files to copy, and until 24 December 2026 the port drew boxes and cylinders in
  their place. `godot/tools/world_models.cjs` runs the browser game and writes the shapes, the pictures and the
  numbers (`data/view/scenery.json`); `world_models.gd` packs the shapes into `art/world/*.res` (48 terrain types
  and 20 kinds of plants, stones and boards: 68 models, 40,144 triangles, 665 kB). `StageScenery` draws them, one
  MultiMesh per type and one shader for all: three-step toon light, sway, flutter, flames, and thinning out near
  the hero. A type with no model is drawn as a plain cylinder or box.
- Plants and stones stand where the browser game puts them: `StageDress` is its recipe with the same random
  numbers, and `test_the_scenery_stands_where_the_browser_game_puts_it` compares 64 tiles of every stage with
  sums taken from it (`tests/view/scenery_tiles.json`).
- Shadows of the scenery: each model drawn once more, pressed flat along the sun, in the ground's shader with the
  sun left out. A stencil test paints each pixel once however many blades of reed cross it (without it the lake
  took half as long again to draw). The ground and the shadows are therefore in the blended pass, drawn before
  everything else in it, and still write depth. All 48 terrain types throw a shadow; in the browser game four of
  each stage's eight do, to save draw calls.
- The far edge and the air (`StageAir`): four ridges, a low sun or moon, seven sheets of mist, and leaves, petals,
  embers, ash, snow, fireflies or sand; moved in the shader (`SceneShader`, shared with the medallion).
- Pickups (`PickupView`): the browser game's shapes for all ten. A merit seal, which only the port has, looks like
  the browser game's dropped gear.
- The medallion where the fight starts: disc, rings, trigrams and the stage's glyph (`view/world/emblem_view.gd`).
- The picture's grade after drawing: split tone, lift, gamma, gain, contrast, saturation and a painted vignette
  per stage (`view/world/post_grade.gd`); bloom is Godot's glow.
- Pixel comparison with the browser game at 1280x720 (measured, region means): stage 1 ground (71, 90, 80) against
  (75, 90, 81) in the browser game; stage 2 (82, 39, 28) against (91, 51, 37); stage 3 (54, 60, 110) against
  (57, 67, 110). Stages 4 to 6 come out 10 to 30 brighter at the edges and the bottom: the browser game darkens
  them more (vignette, tilt-shift, its scenery). Its camera also sits nearer by default (its zoom setting), which
  makes the ground's tiles and the medallion look larger there.
- Those region means were taken before the scenery came back and before two faults in the colours were found: the
  fog was too dark (three.js r149 mixes the fog's hex colour as it is) and the ground's patches were too bright
  (their colour was not turned into light). Both are mended; compared side by side by eye since, not measured.
  `godot/tools/world_shot.gd` takes the pictures: the same field and spots in both games, or every prop near by.
- Speed (24 December 2026, web build, 1280x720, 220 foes, frame rate not capped, RTX 5060 Ti, measured): stage 1
  averaged 6.2 to 7.2 ms a frame before and 6.6 to 9.3 after; the lake 6.9 before (one clean run) and 7.0 to 7.5
  after. No weaker machine was measured.
- Not ported (later): the weather (`r3weather.js`: rain, snowfall, fog banks, storms with the stage events), the
  lamps' light on foes and props (they light the ground only), paper grain and tilt-shift, the camera's zoom
  setting. The browser game's sky dome is never in the picture at the fight's camera angle, so it is left out.

### The hero

- The hero's animated model in the fight (`godot/view/world/hero_figure.gd`): a copy of the model the lobby has
  loaded (`HeroModels`), so nothing is downloaded twice; the capsule stands in until it has come (the fight asks
  the loader for nothing: the lobby shows the chosen hero, so it has normally loaded it before the fight starts).
- Clips as `r3hero-clips.js`: Idle, Steady Run, Dash (over 0.17 s), Knocked Back (0.25 s) when hurt, the four
  Attacking and Running Attack clips in turn when the hero's own weapon fires (over 0.65 of its wait, 0.36 to
  0.56 s), Victory or Defeat at the end; a strike or a knock plays out before running or standing takes over.
  The clips are set by the fight's time, so the figure stands still while a card is chosen.
- Turning as `r3heroes.js` (rate 14, 30 in a dash), the red hurt flash, four dash afterimages in the hero's
  colour, the ward's bubble and its pop, the motes of an awakened weapon, the blob shadow and the halo.
- Lit by the stage's light in its own shader. Not yet: the model's normal maps and the shine of its metal parts
  (the browser game's standard material reflects; here metal is kept at a quarter of its light), the rival's
  dark copy of the hero. The held weapons: see "The weapons around the hero" below.

### The foes

- The seven ordinary kinds (bandit, scout, guard, archer, rider, warden, thief) as their baked models
  (`godot/view/world/foe_crowd.gd`, numbers in `godot/data/view/foe_look.json`): the 14 `.ef` files read once,
  each pose picture a half-float texture the shader reads, one MultiMesh per kind and detail (detailed, plain,
  elite), so the whole crowd is at most 21 instanced draws plus their outlines.
- As `r3foes.js`: the stride set by how far the foe walked, blended toward the standing pose by its speed; the
  archer's draw and loose (seen from the fight's arrow wait); the turn toward the hero (a rider along its lane, a
  thief away), the rise out of the ground, bob, lean, sway, a stunned foe's sway and its three stars, the white
  flash and squash when struck, the frost tint, the topple-and-sink with an ink splash (96 kept), blob shadows,
  the elite's purple cloth and gold glow, the thief's glow, the rider's dust. The 30 nearest of more than 60 foes
  (and every elite) get the detailed model, foes off to the side the plain one, foes far off screen none.
- Lit like three.js's toon material: the sun in three steps, the sky and ground light, the stage's rim light.
- One difference on purpose: in the browser game the foes are speckled with dark triangles. The baking
  (`tools/bake-enemy-poses.py`) merges nearby vertices and averages their normals, and a merge often holds the
  front and the back of a thin part, so about two thirds of the triangles got normals pointing opposite ways; the
  triangles also face both ways. Lit, that looks like crumpled paper, and the dark outline (pushed out along those
  normals) shows through the body. The Godot copies in `godot/art/enemies/` are made from
  `assets/enemies/` by `tools/fix-enemy-normals.py` (needs numpy and scipy; it always starts from the originals,
  so a rerun gives the same files). It marks which cells of a grid around the standing model are outside it,
  turns each triangle to face the outside, recomputes every pose's normals from those triangles, and turns round
  any vertex normal that still points into the body. A thin part open on both sides cannot be settled that way
  and keeps its old facing (11 to 35% of the triangles, by model). Measured on a finer grid than the tool's own,
  the share of vertex normals that point out went from 26-54% to 34-71% and the share that point in from 8-17%
  to 0-3% (the rest point along a thin part, neither way). The first version of the tool (one facing per
  connected piece) made it worse and was replaced. The models are still folded in places, so the shader keeps a
  triangle's outward normal when it faces away, and the outline is sunk 3 world units behind the body
  (`ink.sink` in `foe_look.json`), so it shows only around the edges.
- The foes look lighter than the browser game's because its dark patches are gone, not because the light is
  stronger: the light and colour maths are the browser game's, and the brightest tenth of a foe's pixels measured
  146 to 199 (of 255) in the browser game, 210 in Godot with the original files and 171 to 205 now (screenshots
  of the stage-1 duel, measured).
- A kind whose file is missing is drawn as the old cylinder; an unknown kind as a bandit. The rival and the masters
  are drawn by the masters' view (below).
- Not ported: the archer's procedural bow and the elite's extra gear (banner, shoulder plates) that the browser
  game adds to the baked models (`r3fBakedKit`); the shadow-casting proxies (the browser game's real shadows on
  its high setting); the graphics-quality setting (the Godot view always draws as the browser game's high).
- Measured in the web build (headless Edge with its GPU on this PC, `tests/godot/look-check.cjs`), the crowd test
  (about 130 to 160 live foes and the master): frame average 16.67 ms, p99 17.1 ms, 0 frames over 20 ms; the
  view's own update 1.4 to 1.5 ms (it was 0.6 to 0.9 ms with the cylinders).

### The masters and the rival

- The six masters as their rigged models (`godot/view/world/master_view.gd`, numbers in
  `godot/data/view/master_look.json`: which model each master wears, its colour, height, clip names, the props and
  how the weapon sits in the hand). The body, its weapon and its props are fetched from `bosses/` by a second
  model loader, only the stage's master first; an Ascent master's body when it is called.
- Only two masters' models stay loaded (`keep_models` in `master_look.json`): the ones on the field, then the
  latest asked for. The rest are let go, so an Ascent that calls all six never holds them all (about 414 MB once
  built, estimated by the review). Back in the lobby every figure goes and only the last master's model stays.
  A model already loaded is taken without asking the loader again, so it never cuts off another download.
- As `r3bosses.js` and `r3boss-clips.js`: the clip chosen from the master's clocks (Idle, Running when it moves,
  Charge Windup in the last 0.6 s before a lunge, Charge during it, Special Windup over the wind-up, Special Release
  for half a second after it, Defeat when it falls), the head and hat following the head bone, Qing's orbiting
  swords, the bell, banner and drum props, the white hit flash, the fade after Defeat. Around it: the blob shadow,
  the aura and back glow in the master's colour, the charge rings before a lunge, the lunge streak, the burst of
  motes at a release, stun stars.
- The rival: the hero's own model from the lobby's loader (or fetched), tinted dark (#a96665) and with no
  afterimages, at the rival's height, with Dash while it dashes and Idle while it aims, and its dark wisps.
- A master whose model is missing or lacks a clip is drawn as the old tall cylinder with its ring, and so is a
  master while its model loads (in the web probe on this PC the stage-1 master was on screen 2.6 s into the fight,
  measured).
- The masters' pictures are WebP. Godot's own WebP reader would decode them all in one frame (and without
  mipmaps), and in the web build it made the body fail to load. The loader renames their type in the file it
  has read (`HeroModels.claim_webp`), so they are decoded by the loader's own picture step, one per frame.
- The masters' models are one-sided, and 6 to 18 % of their triangles are wound the wrong way. The browser game
  leaves those out (small holes); Godot drew them as back faces with their normal turned round, so they showed as
  dark triangles. The model shader keeps such a triangle's own normal for a one-sided material (`one_side`), so
  it is lit like the cloth around it. The heroes' models are two-sided and drawn as before.
- Not ported: the robe-floor trick in the browser game's shader (it keeps a master's robe from sinking into the
  ground on a slope; the Godot ground is flat); the shadow-casting proxy.
- Measured in the web build (headless Edge with its GPU on this PC, `tests/godot/look-check.cjs`): all 15 master
  files loaded with none failed; the worst single frame of the loading was 73 to 80 ms (one 5 to 9 MB model read
  in one frame; it happens as the fight opens or when an Ascent master is called). With the master drawn and a
  rival beside it, the crowd test (about 145 to 160 live foes) kept frame average 16.67 ms, p99 17.1 ms, 0 frames
  over 20 ms; the view's own update 1.7 to 1.8 ms.

### The shots and the status marks

- The hero's shots as the browser game's `r3shots.js` draws them (`godot/view/world/shot_view.gd`, numbers in
  `godot/data/view/shot_look.json`): each look's blade with its ink outline, hilt, tapering trail, white core and
  glow; a weapon's own blade (the sword's, the daggers', the shade's) as a bright edge and its wake; petals, the
  fan's and parasol's silk and blossom, talismans with their mark, feathers, wave crests, crescents, ink dots
  (glowing while they burn), dragons, the lobbed gourd and its shadow. Blades keep the browser game's sizes.
- The foes' shots as `r3fx.js` r3xMissiles: an archer's arrow (shaft, head, fletching, trail, glow), a master's
  leaves and shards.
- The marks of a foe's statuses as `r3status.js`: flames over a burning foe (blue for wildfire), venom drops by
  stacks, the frost disc, ring and shards of a frozen foe, a chilled foe's ring, the Assassin's Mark ticks on
  elites and masters.
- Six instanced draws of its own (blades, solids, ice shards, flames, trails, glows); the rest through the world's.
- The silk ribbons, the phoenix silk, wave and crescent crests, dragons, blossoms, ink strokes, the talisman's paper
  and the swords' and daggers' own edges are the browser game's meshes (`shot_mesh.gd`, r3shots.js r3sEdge to
  r3sDragon): baked once, each shot one copy, its wake rippling and unfurling in the shader from the shot's age.
- Measured in the web build (`tests/godot/look-check.cjs`, the same run as above): the crowd test kept frame
  average 16.67 ms, p99 17.1 ms, 0 frames over 20 ms; the view's own update 1.6 to 2.4 ms.

### Sparks, kill splashes and bursts

- `godot/view/world/art_draw.gd` (ArtDraw): the brush and light batches every ported effect draws with. Each band,
  ring, wall, ribbon, brush cut or sprite is ONE copy in an instanced draw whose shader makes the shape from a few
  numbers (GDScript is too slow to write the browser game's vertices each frame). Light added, colour over it, ink
  over that, sprites (soft fan, glow, four-rayed spark), smoke, the sweep's brush cut (`r3vMakeCuts`' shader),
  ink stains and spikes; every batch capped (`effects.json` "art_draw").
- Hit sparks and kill splashes as `r3fx.js` r3xHitFx and r3xKillFx (`fight_fx.gd`, numbers in `effects.json`
  "spark", "debris", "stain"): a glowing flash and four glowing sparks that fall and bounce on a hit; on a kill
  eleven ink balls (22 for a master), six rising jade wisps, a puff of smoke, a flash and an ink stain, with a stain
  now and then where an ink ball lands (96 stains kept, the oldest making room). From 120 foes alive
  (`effects.json` "lite", until fewer than 100 are left) a hit throws two sparks and a kill six ink balls and three wisps, the counts of the
  browser game's low-effects setting (`r3xLite`), so that a large crowd costs less.
- Bursts (game.js burst: wards, revives, chests, the vortex and talisman, elite kills, union and awakening) as
  `r3fx.js`' ring effect: a glowing ring widening, a pale ring inside it, a beam of light up from it and a flash.
- Side by side with the browser game: `tests/out/style/fx-side-hits.png`, `fx-side-kills.png`, `fx-side-bursts.png`
  (made by hand, not committed). The flashes are a little dimmer than the browser game's, which also lights the
  ground and the foes around a flash with a point light (not ported: the Godot view's lit surfaces use their own
  shaders).

### The art looks of swings, sweeps, bolts and quakes

- `godot/view/world/art_looks.gd` (ArtLooks): the 30 looks of `r3artfx.js` line for line (bell, chime, tribulation,
  sweep, wheel, ribbon, aurora, stomp, collapse, after, peak, thrust, azure, crescent, split, bolt, heavens, chain,
  leap, boom, bloomBurst, splash, meteor, pillarFall, pillar, eclipse, goldbell, cleave, roar, qinring), drawn on
  the three layers of the browser game (light added, colour over it, ink over that; a light band or ribbon also
  drawn as colour under it, `r3vDual`), with the brush cut's flecks and glint, bolts with forks, spikes with shaded
  faces. 38 entries of `effects.json` name one with `"draw"` (variants pass the browser game's `tint` or `stun`);
  their generic type stays as the fallback when the art batches are off. The spin of a sweep, wheel or crescent
  and the roll of a quake or bolt come from the view's own generator.
- A ribbon of more than two points is ONE copy: its points go up once a frame in a float texture (`effects.json`
  "art_draw" "points") and the shader builds it. The texture is the smallest of a few sizes (1, 2, 4 ... rows of
  1024 points) that holds the frame's points, so a frame with a few ribbons sends a few kilobytes instead of the
  whole 256 KB; it grows at once and shrinks after two quiet seconds. Measured in the web build with 124 foes and 200 art looks at once
  (the art looks' cap): the 3D view took 9.4 ms a frame (19.5 ms when every ribbon segment was a copy) and frames
  stayed at 16.7 ms on average.
- Side by side: `tests/out/style/fx-side-looks-1.png` to `-4.png` (12 looks of the table each, in a ring around the
  hero; the Godot camera is nearer, so the outer ones are cut off). Not ported: `r3vFlash`'s point lights, and the
  browser game's lower detail when its frame-time governor steps down (`r3vDetail`).

### The lingering ground and the auras

- `godot/view/world/zone_draw.gd` (ZoneDraw): `r3zones.js` ported. Every zone of a look named in `effects.json`
  "zones" (wine, dragonfire and samadhi pools, vermilion embers, the pillar's scorch, ribbon petals, the sun sigil,
  the brush's ink, heavy ink and burning ink) is a disc on the ground painted by one shader (the browser game's,
  line for line: noise flames, the dragons chasing the pearl, the sun compass, the wet brush dab with its tick
  ring), with 16 sprites over it made by a second shader drawn twice (flames, sparks, glows and bubbles added;
  petals, fire seals and ink drops over the picture). The sun, fire and dragon signs are filled from the browser
  game's own outlines into a small texture, so no font is needed.
- A zone keeps its slot to its end (34 slots, "cap"); one that vanishes early fades out of it. What the view keeps
  per slot (an ink dab's heading, whether it has struck yet, the petals' turn) it works out from what it sees: it
  takes no random number from the fight and writes nothing to it (`test_zone_looks`).
- The auras: the solar pillar's ring and its curtain of light, the Golden Bell Body (a bell of light over the hero
  that flares when it strikes back) and Dancer's Rhythm (five petals circling the feet).
- Measured in the web build: 108 foes, 30 zones and the three auras at once, frames 16.67 ms on average (the 3D view
  1.8 ms). Side by side: `tests/out/style/fx-side-zones.png`.
- `parasol`, `loopfire`, `inksea` and the Incense Censer's `smoke` are painted by ArmsDraw (below). Not ported: the bell's rune band (the game's
  font has two of its seven characters). The censer has no original: a bronze hill censer, smoke curling from its lid
  and creeping to the edge of its reach, is the game's own design (`ArmsDraw._censer`).

### The warnings on the ground

- `godot/view/world/tele_draw.gd` (TeleDraw): `r3tele.js` ported. One batch of flat shapes on the ground, each a
  circle, a line, an arrow or a glow worked out in one shader (the browser game's signed distances, line for line:
  flowing dashes, an arc drawn in, a shimmer, a soft halo and a white core). It draws the storms' danger circles
  with the pip closing on the landing point, the quake's ring, every master's wind-up (the volley fan filling out,
  the quake ring, the blink mark, the whirlpool and its arms, the frost cross with its flowing edges, the cavalry
  lanes with their running arrows), the stage events' marks (the ambush arrows closing in, the stampede lanes with
  their ink edges, the encircling marks and ring, the thief's and the rival's glints, the rival's dash lane, the
  shrine's circle with its hold filling and the stone lantern rising out of the ground) and the desert gust's
  streaks and blown sand (720 of them, moved by their shader only).
- The falling storm shells as `r3fx.js` r3xStorms, by the stage's look: the fire mortar (an iron shell with a
  glowing head), the water spout, the spinning ice crystal and the cluster of five war-arrows, each on its arc
  with a trail and puffs of smoke behind it, a halo and a shadow below. Not ported: the embers they shed, which the
  browser game throws with its own random numbers.
- The whirlpool and the frost fissures, once they strike, as `r3fx.js` r3xWhirlFissure: rims and a spiral of three
  arms, then the dashed fissure warnings and the zigzag cracks with crystal spikes.
- The browser game passes no width to its filled circles (the storm's danger fill, the wind-ups' fills, the
  thief's and the shrine's discs), so they come out the size of nothing there and only the rims show. The port does
  the same; `effects.json` "tele" "fills": true draws them as they were meant.
- True to size (`effects.json` "tele_true_size", true by default): the browser game draws some warnings smaller
  than what hurts. With the switch on, the frost cross's lanes are as wide as they hit (`w` plus the shot's
  `spoke_reach`, both sides), the second set of fissures shows as bands with flowing edges while it waits (and
  both sets keep a faint band while they strike), the quake's wind-up fills out to where its ring stops (`max`
  plus `band`) and the ring is drawn as wide as its band, and the rival's dash lane is as wide as his touch (his
  radius plus the hero's). Every size is read from the fight's data or state. Off, the browser game's look comes
  back (its own numbers in "tele" "js_look"). The rival's lane length (dash seconds times dash speed) and the
  ambush arrows' ring (a share of the view's shorter side) are read from the fight in both cases.
- Under a large crowd (FightFx's lite, see the sparks) the shells draw three trail steps and a smoke puff on every
  other step instead of five and five, as the browser game's low setting does.
- Off (`tele.on = false`), the plain rings and bars of before come back. The view takes no random number from the
  fight and writes nothing to it (`test_tele_warnings`). Colours: `effects.json` "tele".
- Measured in the web build: 104 foes on stage 6, a stampede, the cavalry wind-up, the hazards and the gust at once,
  frames 16.89 ms on average (the 3D view 1.8 ms). Side by side: `tests/out/style/fx-side-hazards.png`,
  `fx-side-casts.png`, `fx-side-events.png`, `fx-side-ambush.png`, `fx-side-shells.png`.

### The weapons around the hero

- `view/world/held_draw.gd` draws what `r3held.js` draws, from the hero's weapon state: the flying swords (jade, or
  gold with the sovereign's three arcs once Spirit Swords awakens, and Myriad Swords' spirit swords), the meteor
  hammers on their chains (iron, fiery with gold bands once awakened, and Iron Tempest's pale ones), the blade rings
  (Storm of Knives awakened with its icy arcs and glints, Iron Tempest's six with its three wind arcs), the
  Vermilion Bird with beating wings and three tail plumes, and the shadow clones (Shadow Clone, armoured once
  awakened, and Eclipse). Each has its ink outline, shadow, glow and trail ribbon, as in the browser game (four
  trailed swords or hammers at most, as there).
- The swords and hammers are the browser game's models (`weapon_models.gd`): the body in the stage's light with the
  sun's shine on its metal, its glowing veins breathing, and a shell of qi round its outline (`r3mAuraMat`).
  `godot/art/weapons/` holds smaller copies of `assets/weapons/` (0.6 MB for 2.9 MB: a quarter of the triangles, a
  coarser mesh still for the shell, pictures 512 wide, no normal map), made by `tools/weapon_models.gd` and `tools/weapon_pictures.py`. They are in the game's own
  file, so the server has nothing more to serve. The shapes the browser game builds itself (`r3mSwordGeo`, the
  spiked head) stand in where a model is missing. Myriad Swords Homecoming flies the same models (`ShotView._sword`):
  gold for the swords that come home, jade for Lin Yue's extra ring. The browser game has white darts there.
- The warm-up behind the lobby shrinks every piece to a speck. `ArmsDraw.warm(false)` gives them their size back;
  without that the lantern's beam and the chord's ring stayed tiny for the whole session
  (`test_full_size_after_the_warm_up`).
- The awakened weapons' painted strokes (`r3mPennant`, `r3mSquall`, `r3mComet`, `r3mMantle`): the gold swords' silk
  pennants, the gusts behind the ring of knives, the fiery hammers' split comet tails with their cinders, the dark
  clones' cloaks. One batch, a piece of a stroke a copy. The chains are metal links from the hero's hand.
- Off (`held.on = false`), nothing is drawn, as before. The view takes no random number from the fight and writes
  nothing to it (`test_held_weapons`). Colours and sizes: `effects.json` "held".
- Measured in the web build: stage 6, Spirit Swords, Meteor Hammer and Shadow Clone awakened, the awakened knives,
  Iron Tempest, Myriad Swords, the Vermilion Bird and Eclipse at once, with the fight's foes: frames 8.70 ms on
  average (the 3D view 2.8 ms). Side by side (browser game shown with its built shapes, `?weaponModels=classic`):
  `tests/out/style/fx-side-held.png`, `fx-side-held2.png`.

### The heroes' own later weapons

- Until 23 December 2026 the weapons of `r3artx0-4.js` had a generic ring or line for their moments and nothing at all
  for what they keep standing: the Dome of Silence had no dome, the Iron Lantern no beam, the parasol was a pink disc.
- `view/world/arms_draw.gd` (ArmsDraw, heroes 1 to 6) and `arms_road.gd` (ArmsRoad, Yan Zhaoxue) draw what stands: the
  needles and their threads, parasols and the waltzing pair, the lantern and its beam (its sun once awakened), the
  thorn marks, the Dome of Silence (its eight petals once awakened) and the Hall of Echoes, the held chord's ring, the
  circling notes, the cinnabar path, its fire and the sea of ink, the cases of the Writ and the Ledger, the wedge of a
  charge, the raised guard, shields, rings and the banner. `art_looks_hero.gd` (ArtLooksHero) draws the moments: 30
  entries of `effects.json` name a look of it with `"draw"`.
- The shapes are in `arms_mesh.gd`. The shaders are kinds of `FxShader`, ported line for line, so that the warm-up behind
  the lobby stays short. Three stand alone, each with its own part of `WorldView.WARM`: the bare metal of the swords, hammers
  and chains ("metal"), the painted wakes ("crest"), and the light with ink in it ("glass": domes, ring and beam). The browser game's own shaders write their
  colours without the sRGB encoding, so those colours are given here in linear light and shown as they are.
- An event of a picture may carry `more` (`Fight.vfx`): how a dome broke and where, the points of a closed circle, what
  a charge hit. It is for the picture only; the fight never reads it.
- `wielded.gd` (Wielded) answers what a hero has in hand. A union of the wider arsenal keeps both its weapons firing,
  but the armory no longer lists them, so six of them (Spirit Kites Ascending, Shadow Knife Swarm, Hook-and-Blade
  Whirl, Cymbal Chord Resonance, Sealed Ink Circle, Charging Dragon Ram) fought with unseen swords, clones, blade
  rings, paths and charges. The drawing asks Wielded, not the armory.
- The Paper Kite (the wider arsenal; the browser game has none) had only its embers: it now has a kite on a string.
- Tests: `tests/view/test_arms_draw.gd`, `test_fight_fx.gd` (`test_art_looks`, `test_held_weapons`).
- Side by side, moving, 82 scenes: `docs/reviews/2026-12-23-weapon-visuals/index.html`. Made by
  `godot/tools/weapon_reel.gd` (this version) and `weapon_reel_html.cjs` (the browser game) from the same list of
  scenes, `weapon_reel.json`.

### Not ported (the effects)

- The ground decals (`r3decals.js`: scorched and stamped ground left behind), the point lights of `r3vFlash`, the
  weapon models' normal maps, the weather.
