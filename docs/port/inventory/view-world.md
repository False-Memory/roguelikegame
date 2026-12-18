**Summary**
- **What this part is:** the 3D world around the fight: ground, terrain models, sky, weather, post-processing, cinematic camera and title cards, and the hall's hero showcase. It also covers the Classic 2D world drawing (land.js, peaks.js and `draw()` in game.js).
- **Size:** 5,246 lines of 3D world code, all drawing; none of it holds rules (measured, `wc`). land.js and peaks.js add 325 lines of 2D drawing. Inside them, land.js `resize()` (about 6 lines) produces values that the rules read.
- **Most likely to go wrong:** the rules read the window size. `W` and `H` come from land.js `resize()` and set the spawn ring, the foe despawn distance, the master's catch-up speed, the talisman's hit area and event lane length. If Godot takes them from its viewport, the same seed plays differently on every screen. Close second: the terrain stand-ins must use the collision footprints from `ter.solids`, because every r3world prop is decoration only.

---

## A. Drawn elements that carry gameplay information

| Element | File, function | Fight state read (exact fields) | Why the player needs it | Godot stand-in |
|---|---|---|---|---|
| Ground plane, 9000×9000, follows the camera, texture fixed in world space | r3world `r3wBuild`, layer `frame` | `r3Cam.x/y` (follows `p`); `p.x`, `p.y` for the fade focus | Sense of movement on a plane with no edges. Without a world-fixed pattern, moving cannot be seen. | Large plane that follows the camera, with a world-space grid or checker shader in the stage floor colour |
| Spawn emblem: disc R=180 at the origin, y .3, glyph per stage | r3world `r3wEmblem` | none (stage only) | Marks the run's origin. No solids within `terClear`=400 of it (terrain.js). | Flat disc with a label. T1. |
| Terrain solids | r3terrain `r3terSolids`, `r3terPlace`, `r3terBuild`, `r3terFit` | `ter.on`, `ter.stage`, `ter.rev`, `ter.solids[]`: `.x .y .type .yaw .shatterT .shape .r .hw .hh .h`; `terTypes[trial].solids[]`: `.type .shape .r .w .d .h` | Obstacles that block the hero and foes (`terPushOne`). This is the only place in the 3D view where colliders appear. | Per type: a cylinder (radius `r`, height `h`) or a box (`2hw × h × 2hh`, axis-aligned; `yaw` is 0 or π/2 for boxes, random for circles). Hide when `shatterT>0`. |
| Breakables | r3terrain `r3terBreaks` | `ter.breaks[]`: `.x .y .type .id .hp .max .hitT .deadT .size`; global `time` | Things to smash. The hero breaks them by touching them (`terHeroR`=14); they drop loot. The special one (size 2) also triggers fire/steel/mind/bell. | Small shapes by size: r16 h34, r20 h40, r20 h74. Darken by `.78+.22*hp/max`. White flash and squash for 0.32 s after `hitT`. Hide when `deadT>0`. Mark the size-2 one with its effect colour. |
| Fire pools | r3terrain `r3terStepPools` | `ter.pools[]`: `.x .y .r .t` (drawn while `t>0`; at most 6; `r`=70, `t` starts at 4) | Zone that hurts foes standing in it (`p.damage*.6` every 0.5 s, terrain.js) | Orange disc of radius `r`, opacity `min(1, t*2)`. The 3D glow is drawn 3.1r × 2.8r wide, larger than the damage radius. |
| Hit, break and shatter bursts | r3terrain `gameOn('terrain', …)` → `r3terBurst` | event `what` ∈ hit, break, shatter; object `.x .y .r .h .hp .size .type .def.effect` | Shows the object broke or was hit | One-shot particles. T1. |
| Fade of props near the hero (dither down to 20% opacity) | r3world `r3wVertPatch` (uniform `uFocus`), also used by r3terrain `r3terMat` | `p.x`, `p.y` | Keeps the hero visible behind tall solids. Fade radius = def `fade`, or for terrain `[min(90,h*.5), min(220,h+60)]`. The centre is offset by 0.33h on z. | Make solids between the camera and the hero see-through. T1. |
| Stage environment: sky colour, fog, hemisphere light, sun | r3core `r3Begin` + r3world layer `stageenv` | stage only | Contrast between foes, ground and solids | `WorldEnvironment` plus a `DirectionalLight` from the table in section C |
| Fog distance | r3core camera (not my file); r3weather `r3eFrame`; r3cine `r3cHook` | `r3Cam.dist`; weather `cur[fog]` | Sets how far ahead the player can read. near = dist×fogK[0], far = dist×fogK[1]. Weather multiplies these by (1−0.22·fog) and (1−0.3·fog). | Fog from the stage table. T0 if fog is used at all. |
| Weather | r3weather `r3eKindNow`, `r3eFrame` | `run.ev` (identity, `.id`, `.phase`: `'warn'` gives half weight), `boss`, `boss.dead`, stage | Mood cue that an event or master is under way. It also darkens the light (down to ×0.78) and shortens the fog. | T2. The HUD should carry the event itself. |
| Title cards (boss, rival, event, awakening, union) | r3cine `r3cDetect`, `r3cBossMoment`, `r3cRivalMoment`, `r3cEventMoment`, `r3cArtMoment`, `r3cCardShow` | `boss` (identity, `.dead .name .special.color .x .y .r .hp`); `run.ev` (`.id .def.name .def.color .rival`); `p.awake` and `p.fused` (keys); `p.level`; `run.shake`; `state`; `p.hp`; `run.won`; `arts[id].awaken.name/.glyph/.name/.color`; `artFusion(id)` → `name, glyph, needs, color`; `stages[st]` | Names the master, rival, event, awakening or union. Cards still show when Cinematics is off. | A Control label card. T1 (whether the HUD shows the same was not checked). |
| Boss arrival framing (hero and master both in frame) | r3cine `r3cFit` | `p.x/y`, `boss.x/y/r` | Shows where the master is | T2 |
| Overlay drawn by game.js on top of the 3D view (game.js is another agent's file; listed so it is not lost) | game.js `runDrawOverlay3d`, `runDrawVignette`, `run.ev.def.screen` (`evPointer`, `evDrawEdges`, `evDrawMoon`), `runDrawStick` | foes: `.hp .max .elite .kind .name .boss .r .x .y .dead`; `p.hp/p.max`; `effects[]` `.damage .crit .text .color .life .max .x .y`; `run.hurtT`; `runMod.vig`; event `.thief`, `.spot`, `.rival`, `.phase` | Health bars, damage numbers, hurt flash, off-screen arrows to the thief, shrine or rival, touch stick | Handled by the HUD/overlay package |
| Hall showcase | r3lobby `r3lMount`, `r3lSetHero`, `r3lDress`, `r3lDraw` | `chosen`, `heroes[i].color`, `hallUi.page`, `r3Gfx` | Shows the chosen hero | See section E |

## B. Where this drawing code writes rule state, calls rules, or uses Math.random

| File | Function | Effect |
|---|---|---|
| land.js | `resize()` (runs on load, through a ResizeObserver, and from game.js `start()` just before the first spawns) | **Sets the globals `W`, `H` and `scale` that the rules read** (read, and grep measured): game.js spawn ring (`edge=min(W/2/|dx|, H/2/|dy|)`, about line 234), master catch-up threshold `min(W,H)*.47` (about line 385), foe despawn distance `hypot(W,H)*.8+160` (`runMoveFoes`, about line 451), the talisman hitting every foe within ±W/2 × ±H/2 (about line 858), event lane length `hypot(W,H)+400` (`evLanesAt`, about line 1086). Formula: `scale=clamp(clientWidth/1250, .62, 1.25)`, `W=clientWidth/scale`, `H=clientHeight/scale`. Measured under the Node harness at 1280×760: W=1250, H=742.19. Computed by hand from the formula: at 1920×1080 W=1536, H=864; on a 390×844 phone W≈629, H≈1361. |
| terrain.js (2D drawing, called from game.js `draw()`) | `terDrawUnder` | `b.x+=shake; terBlit; b.x-=shake` for 0.15 s after a hit. This writes into a breakable's rule position. Floating-point rounding can leave `b.x` changed. It runs in Classic 2D, and in 3D only until r3terrain sets `r3Native.terrain` (read). |
| r3core.js (not my file; this is the start-of-run hand-over) | `r3WarmWait` | Writes game.js `runLast=now+1e7`, so `runFrame` runs no ticks while the "Entering the trial" veil is up. This is the view pausing the fight. |
| r3lobby | `r3lGfxClick` → `r3SetGfx` | Writes `r3Gfx` to localStorage key `mistbound.gfx.v1` (fields mode, quality, shadows, camera, zoom, post, cine). saves.js packs this key into the save file, but it is not account state. |
| r3cine | `r3cArtMoment` | Calls `artFusion(id)`, a pure lookup (`fusions.find`). Also reads `arts`, `stages`, `runBosses`, `evDefs`, `foes.find` (the last two only in the `r3cTest` test path). No writes. |
| r3world | `r3wFill` | Calls `r3terKeep(name, scale)` and reads `ter.on`. No writes. |
| r3terrain | `gameOn('terrain', …)` subscriber | Read-only listener |
| r3terrain | `r3terRand()` = `Math.random` (debris and dust bursts) | Look only. Today it draws from the same global `Math.random` stream as the rules. Once the rules use a seeded stream, the view must keep its own generator. |
| r3weather | `r3eBegin` (`seed=Date.now()^Math.random()*1e9`), `r3eFrame` (lightning interval `4+Math.random()*7`), `r3eStrike` (`rnd=Math.random`) | Look only, with the same shared-stream note as above |
| r3world, r3stage3–5, r3sky, r3lobby, peaks.js, land.js | own seeded generators (`r3wRng` mulberry-style, `r3kRng` LCG, 16807 LCG, sine hash) | Look only; never touch rule state |
| r3cine, r3post, r3sky, r3stage3–5 | none | No writes (read). `r3cMood` is a view-only object shared by r3cine and r3post. |
| r3world layer `stageenv` | `begin` | Writes view table `r3Stages[stage]` for stages 3 to 5. View only. |

## C. Stages

**Bounds and colliders**
- The world has no edges. I found no clamp on `p.x`/`p.y` in game.js, arts.js, terrain.js or ascent.js (grep, measured).
- All colliders come from the rules: terrain.js `ter.solids` streams a window of 11×11 cells of 240 units around the hero (`terCell`=240, `terReach`=5), holding at most 36 solids and 26 breakables.
- `ter.on` is never set to false outside tests (grep, measured). So r3world only places walk-through dressing: `r3terKeepSet` = grass, pool, s3reeds, s3lotus, s3walk, fbmound, s5bones, s5tamarisk, s5dune, plus rocks with scale ≤ 0.5.
- The view's ground is a 9000×9000 plane, recentred on the camera every frame.

**Fog note.** r3core recomputes fog every frame as `fog.near = dist × fogK[0]` and `fog.far = dist × fogK[1]`; the default fogK is 0.95 and 2.2. This replaces the `fogNear`/`fogFar` values below. Weather then shortens the fog; the cinematic camera lengthens it.

| Stage | Base / colour shift | sky | fog | fogK | hemisphere sky / ground / intensity | sun colour / intensity / direction | floor | lantern | glyph | Collider types (terTypes: type, shape, r or w×d, h) | Breakables (r, h, hp, effect) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 Bamboo Court | built in | #5d8a86 | #4f7472 (900/3200) | default | #d4ece2 / #1c2d2b / .85 | #ffe9c4 / 1.35 / [-.55,1,.35] | #223c3e | #ffb252 | 道 | lantern circle r18 h118; bamboo r34 h330; boulder r40 h95; wall box 150×36 h80; pavilion r70 h240 | clayjar 16/34/8; teacrate 20/40/30; lanternstand 20/74/45, fire |
| 1 Ember Pass | built in | #c8643c | #7a3a2c (800/3000) | default | #ffd2a8 / #2a1512 / .8 | #ff9a5a / 1.5 / [.75,.55,-.2] | #422d2b | #ff8a3d | 火 | brazier r20 h80; basalt r42 h95; cpine r22 h340; palisade box 150×36 h90; banner r12 h180 | ashurn 16/34/8; supplycrate 20/40/30; weaponrack 20/74/45, steel |
| 2 Moon Shrine | built in | #1b2547 | #1f2a4a (700/2800) | default | #9fb8ff / #0d1020 / .7 | #bcd4ff / 1.05 / [.35,1,.5] | #282842 | #9cdcff | 月 | stele box 64×30 h140; lantern r18 h118; spine r22 h340; swall box 150×36 h80; mpav r70 h240 | offerjar 16/34/8; offertable 20/40/30; incense 20/74/45, mind |
| 3 Reedmist Ferry | base 0, shift {h22, s.55, l1.12} | #c9cfc8 | #aab6b2 (900/3200, inherited) | [1, 2.6] | #eef2ea / #2a3432 / .9 | #ffd9b8 / 1.15 / [-.7,.62,-.4] | #46585a | #ffb070 | 渡 | perch r14 h110; sampan box 148×44 h60; willow r24 h300; flamp r16 h160; hut box 110×100 h200 | fishbasket; winecask; reedlantern, fire |
| 4 Frostbell Monastery | base 2, default shift {h-14, s.55, l1.15} | #dfe6ee | #c8d2de (700/2900) | [1.2, 2.8] | #f4f8ff / #4a5468 / .9 | #f4f6ff / 1.15 / [.3,.9,.45] | #8d9bab | #ffcf8a | 雪 | fpine r22 h360; stupa r30 h170; flagpole r12 h280; fwall box 150×36 h120; bellframe box 110×60 h240 | frostjar; sutrabox; handbell, bell |
| 5 Jade Gate Frontier | base 1, shift null | #9cc4dc | #d8c098 (900/3400) | [1.5, 3.6] | #fff0d0 / #5a3e22 / .75 | #fff2d6 / 1.3 / [.3,1,.32] | #9c8058 | #ffb050 | 关 | rampart box 150×40 h150; cheval box 120×40 h60; cart box 110×60 h70; cairn r26 h75; poplar r20 h280 | waterjar; rationcrate; spearrack, steel |
| Ascent | Same stage as the run (`stage` is unchanged). Masters are echoes from other stages: ascent.js `ascEchoBoss`, `runBosses[(stage+floor(n/3)) % 6]`. World, weather and cinematic lore stay those of the run's stage. | | | | | | | | | | |

All stages share the breakable sizes: size 0 r16 h34 hp 8; size 1 r20 h40 hp 30; size 2 r20 h74 hp 45 (measured via load.cjs).

**Other per-stage values**
- **Breakable look colours:** `terLooks[trial]` holds stone, stoneD, wood, woodD, roof, roofD, leaf, accent, glow, snow and debris (dumped in full; see the scratch script).
- **Light floors (stages 3 to 5):** the art darkens foes through `foes.tint`: #f2f4f6 (stage 3), #c2c6d2 (stage 4), #e8dcc8 (stage 5). A stand-in on a light floor needs dark foe colours.
- **Spawn decals (look only):**

| Stage | Decal |
|---|---|
| All | emblem R180 |
| 3 | stone platform circle r262 at y .2, plus a water sheen plane 7000×7000 |
| 4 | disc 600×600 |
| 5 | parade disc 660×660 |

- **Prop and ground patch tables:** palettes (`r3wPal`, `r3s3Pal`, `r3s4Pal`, `r3s5Pal`), ground patches, grades and post settings are all T2.

## D. Cinematics and weather: do they change the fight?

**No.** Read: no file here changes the time step or pauses the sim. The one hold is r3core `r3WarmWait`, which writes `runLast` during the start-of-run warm-up (see sections B and E).

**r3cine timings** (all in `r3cPush` calls; they run on real seconds and advance only while `state==='running'`):

| Moment | Camera time | Letterbox | Card | Queue rule |
|---|---|---|---|---|
| boss | 2.1 s | 0.95 s | 2.1 s | clears the queue; framing fits hero and master |
| rival | 0.75 s | 0.9 s | 1.9 s | clears the queue |
| event | 0.85 s | 0 | 1.8 s | queued (at most 2 waiting) |
| awakening / union | 0.85 s | 0 | 2 s | queued; light burst lasts 1.05 s, scale 1 or 1.25 |

Card mechanics:
- The card fades out 0.42 s after its time ends.
- Its backing thins after 1.1 s.
- If the previous camera move ended less than 2.5 s ago and the new moment is not a boss, the camera does not move.

Moments outside the cards:
- **Level-up:** a 0.5 s camera bob of 16 units, then a 0.55 s glint once play resumes.
- **Big hit:** when `run.shake` rises by more than 0.08, the FOV kicks by `min(3.6, shake*7)` degrees and decays at `e^(-8t)`.

End of run (`state==='over'`), as decided by r3cine itself:
- **Victory** when `p.hp>0 && (run.won || boss dead or boss.hp<=0)`. The camera orbits at 0.13 rad/s.
- **Defeat** otherwise. The camera drifts at 0.018 rad/s and the screen desaturates over 2.2 s, capped at 0.7.
- With Cinematics off (`r3Gfx.cine===false`) or prefers-reduced-motion, there are no camera moves and cards last at most 1.7 s.

**r3weather:**
- Per-run ambient weather is picked at random (not reproducible) from the weight tables `r3eAmb` or `art.weather.amb`.
- Event weather comes from `r3eEv`: ambush → storm/ashstorm/blizzard; stampede → gale/ashstorm/gale; encircle → dread; thief → glitter; shrine → spirit/spirit/blizzard; moon → blood; rival → drizzle/ashfall/snowfall. Stages 3 to 5 use `art.weather.ev` instead.
- A live boss gives `bossdread`.
- Changes blend in at the rate `1-e^(-2.4·dt)`.
- Weather changes lighting and fog only.

## E. The hall scene, start of run, return to hall

**What the menus need from the hall:**
- On the hall and heroes pages (`hallUi.page` = `court` or `heroes`), a turntable model of the chosen hero (`chosen`). The rim light, halo, qi motes and leaf colours follow `heroes[i].color` and `r3lLeafLooks[i]`.
- The model can be dragged to rotate. On the heroes page it spins at 0.38 rad/s when idle; on the hall page it sways and eases back to its pose.
- The fallback is the SVG portrait.
- The backdrop is not part of r3lobby. When `state==='ready'`, game.js `draw()` calls peaks.js `vista()`: an ink panorama made once per viewport size, plus 58 falling leaves.
- Port: a `SubViewport` with a stand-in hero mesh in the hero's colour, over a static backdrop. T1.

**Graphics rows in the Settings dialog** (`r3lGfxRows`): mode 3d/2d, quality, shadows, camera far/near/close (the mouse wheel zooms between them), post, cine.
- Camera far/near/close changes how much of the battlefield the player sees. r3core keeps a minimum reach (`r3CamFrame.reach`) so foes have "~1.5 s of warning".
- Saves made by the JS game carry `mode:'2d'`; Godot must accept that value.

**Start of run:**
1. hall.js (about line 91) calls `r3lHide`. It keeps its WebGL context; freeing it cost about 150 ms at the click and about 430 ms on the way back to the hall.
2. game.js `start()` runs `makeCourt`, then `resize()`, sets `state='running'` and spawns the first foes.
3. The next `runFrame` may run one tick of up to 0.06 s **before** `draw()` calls `r3Begin(stage)`. That runs every layer's `begin`: r3world builds the ground canvas (2048 px) and the instanced props; r3terrain builds the 16 meshes for the stage.
4. The warm-up then holds the sim behind the "Entering the trial" veil for at most 20 s (`r3Warm`, `r3WarmWait`, `runLast` hold).
5. Earlier, while the player sits in the hall, r3core `r3Idle` builds the layers and issues shader compiles in the background.

Mid-run, ascent.js (about lines 202 to 207) calls `r3bPrebuild` and `r3Prewarm` for the next echo master, without holding the sim.

**Port impact:**
- The Godot web build has no ubershaders, so a warm-up step is needed again (code-map.md section 2).
- The fight must not be stepped while loading.
- The one-tick-before-hold order is an accident in the JS game.

**Return to hall:** `draw()` sees `state==='ready'` and calls `r3End()`. The layers' `end` functions then run: `r3wFree` disposes the world; r3terrain `r3terHideAll`; r3weather restores the stage lights; r3cine hides its DOM. hall.js then calls `r3lMount`.

## F. Classic 2D: what it shows that the 3D view does not

None of this is rule state that only the 2D view exposes. Three items are shown in 3D only through poses, which a stand-in will not have:

| 2D (game.js) | 3D equivalent | Stand-in must show |
|---|---|---|
| Master charge wind-up ring: `circle(e.x, e.y, 55, '#ff955d', 4)` when `e.charge<.6 && !(e.wind>0)` (`runDrawFoe`) | Crouch pose only: r3bosses `rig.mode=1` (grep for `.charge` in r3*.js found nothing else; measured) | **Yes, T0:** ring or marker under the master |
| Stun stars (3 dots) when `e.stun>0` | Roll and lean pose in r3foes (about line 780) and r3bosses `stunned` | Yes, T0: icon over the foe |
| 7 orbit dots in the hero's colour when any art is awakened (`p.awake`) | None found (grep, measured); only the cinematic card | T1 |
| Ward ring (`p.ward`) and invulnerability ring (`p.inv>0`) | r3heroes ward mesh, invulnerability shimmer | Yes (hero package) |

Other 2D drawing:
- `court()` and `makeCourt` / `landCourt`: ground tiles, emblem, lantern props (only when `!ter.on`, so never in play). Decoration only.
- `leaves()` and `vista()`: decoration.
- `terDrawUnder` / `terDrawOver`: terrain shown with equal information; solids in front of the hero fade to 0.45 opacity.
- The 3D view shows more than 2D for slow (frost tint in r3foes); 2D shows nothing.

## G. Tiers

| Tier | Item | GDScript lines (guessed) |
|---|---|---|
| T0 | Ground plane that follows the camera, world-space grid shader, stage floor colour | 50 |
| T0 | Stage environment table (6 rows: sky, fog, fogK, hemisphere, sun, floor) and `WorldEnvironment` setup per stage | 80 |
| T0 | Terrain view: read `ter.solids` / `ter.breaks` / `ter.pools`, one MultiMesh per type (cylinder or box sized from terTypes), hide shattered and dead ones, hp darkening and hit flash on breakables, rebuild when `ter.rev` changes or the camera moves 80 or more units | 170 |
| T0 | Fire pool discs | 25 |
| T0 | Master charge ring and stun marker (missing in 3D except as poses) | 40 |
| T0 | Fixed `W`, `H` given to the rules (a rule input, not view work; noted here because land.js is the source) | 10 |
| T1 | See-through solids near the hero | 30 |
| T1 | Spawn emblem disc and stage glyph | 20 |
| T1 | Title cards for boss, rival, event, awakening and union, with the lore table (`r3cBossLore`, `r3cEventLore`, `art.cine`) | 110 |
| T1 | Break, shatter and hit bursts (from the event list) | 50 |
| T1 | Hall showcase SubViewport with a stand-in hero in the hero's colour, drag to rotate; static backdrop | 90 |
| T1 | Event weather tint (lighting only) | 40 |
| T1 | Awakened-hero orbit dots | 15 |
| T2 | r3world prop library and stage 3–5 props, islands and painted ground canvases; lantern lights and halos; sky dome, mountains, motes; full weather particles and lightning; post grade, bloom, vignette, grain, tilt-shift; cinematic camera moves, letterbox, victory orbit, defeat desaturation, level-up glint, light bursts; stage 3 water sheen and wake; defeat mood; quality and governor scaling; shader warm-up veil (needed again once real shaders exist) | — |

## H. Oddities (copy, do not fix)

- The rules depend on window size through `W` and `H` (section B). In 3D the camera shows more than `W×H`, yet spawning and despawning still use `W×H`.
- `ter.on` is always true, so these props are built (InstancedMesh with geometry) but never placed: every r3world lantern slot, the gate, pavilion and wall props, the stage 3 bridge, watch-tower, sampans and huts, the stage 4 hall, pagoda and bell, and the Jade Gate. The stage 3 mooring posts are hidden. (grep, measured)
- Ascent echo masters get the title card of the **current** stage (`r3cLore(stage)`), so the subtitle names the wrong place.
- `terDrawUnder` temporarily shifts a breakable's `b.x` (`+=` then `-=` a shake offset), which can leave a rounding error in rule state.
- One tick of up to 0.06 s can run before the warm-up hold starts.
- r3cine decides victory or defeat by itself from `p.hp`, `run.won` and `boss`, separately from the rules' end-of-run outcome.
- Fog: r3core resets near and far every frame from `dist×fogK`, then weather and r3cine multiply them in the same frame. The stage `fogNear`/`fogFar` values only apply at `r3Begin`.
- Weather is seeded from `Date.now()`, so it differs on every run.
- The fire pool glow (3.1r × 2.8r) is drawn larger than the damage radius r.
- Prop density changes with quality (`low` ×0.55, `medium` ×0.8). Look only.
- Stage 4 has no `shift` key, so it falls back to `r3wDefShift[4]`; stage 5 sets `shift:null` on purpose.
- `r3w.lightI` is only updated when quality is not low.
- The r3world chunk cache is cleared when it holds more than 200 entries.

## I. Not read / not checked

- **Skimmed only:** r3world about lines 615 to 684 (stage 1 and 2 ground painters); the prop builders, islands and ground painters in r3stage3 to r3stage5; r3terrain's custom model builders; r3sky lines 22 to 240; r3weather shaders (about lines 60 to 195); r3post shaders and render chain (about lines 36 to 340). r3post was checked only for which state it reads.
- **Read only in parts:** r3core (camera, warm-up, `r3Begin`).
- **Not checked:** whether the HUD repeats the title cards; whether r3tele draws a charge telegraph (only a grep for `.charge`); whether r3foes shows the thief, elite and rival glows.
- **Not run:** no browser was started.

Scratch script: `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/view-world/dump.cjs`. It dumps the stage names, `W`/`H` under the harness, terTypes, terLooks and stageMods.