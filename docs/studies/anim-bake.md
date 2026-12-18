**Animation bake trial (label anim-bake): can a script carry Mistbound's animation and look into Godot?**

**Answer: yes for the animation, no for the look.** I tested the full chain on one hero, one foe and one boss. A script ran the game's own animation code, recorded it, exported it to .glb files with animation clips and loaded them back. At every recorded keyframe the played-back pose matches the live game to within 0.00004 world units, which is effectively exact.

The errors that remain sit between keyframes, in very fast moves and in instant "pops". At 30 frames per second the largest is 6.7 units (9.4% of the hero's height). At 60 frames per second it falls to 2.5 units (3.5%). Steady loops (idle, run, walk, move) stay under 1% even at 30.

Two things do not carry over this way:
- **Reactions to the live game:** blending between states, real cloth physics, facing, hit and death "pops", flashes. These must be rebuilt in Godot, mostly with stock parts.
- **The look:** it is lost on export, as this morning's study found. I wrote the Godot shader files that should bring it back. They have never been run.

Godot was not installed or run. Everything Godot-side below is marked as a guess or cited.

Labels: **measured** came from my scripts, **cited** has a link, **guessed** is an estimate.

---

## 1. How each kind of character moves (read from the code)

**Heroes** (`r3hero0`–`6.js`, kit in `r3kit.js`, frame logic in `r3heroes.js` `r3hFrame`)
- Each hero has a real 19-bone skeleton (`r3rRig`). The robe and body are skinned to it.
- Every frame, `poseSelf(t, mode, dt)` computes a target rotation for each bone and eases toward it (`base()`, `cut()`, `pose()` in `r3h0Build2`).
- The sword is a separate node placed every frame from the hand bone. It slides into the scabbard on victory and is planted point-down on defeat.
- Hair, sash and cords are a small cloth simulation (`r3rCloth` / `r3rClothUpdate`). It runs per vertex and uses the game's wind and body colliders.
- Values that come from the live game:
  - which state is playing (`p.moving`, `p.dash`, the weapon cooldown that triggers a strike, the end of the run)
  - facing, smoothed in `r3hFrame`
  - hit flash, which is a shader setting
  - invulnerability shimmer (rim strength + sin(t·38))
  - the sword's glow during a strike (emissive intensity 0.15·a)
- **States per hero:** idle, run, dash, attack (loops), strike (played over idle or run, legs kept while running), victory, defeat, and a lobby pose (showcase or stance). That is **8**, the same in all seven hero files (from grep).

**Foes** (`r3foes.js` `r3fFrameFn`, shader `r3fGLSL`)
- Foes have no bones. Each foe kind is one instanced mesh.
- A vertex shader bends limbs using codes stored on each vertex (pivot and knee) and 12 numbers sent per foe each frame: 4 swings, 4 bends, and elite / variant / phase / bow-draw.
- Code numbers 5 and 6 mean "cloth wave" and "bow draw".
- Values that come from the live game:
  - stride phase, from the distance walked
  - lean and bob, from speed
  - turning toward the target
  - spawn rise, varied by seed
  - hit pop (70 ms squash plus a white flash colour)
  - stun wobble, frost tint, death topple and dissolve
- **States per kind:** spawn, idle, walk (gallop for the rider), hit, stun, death. That is **6**; the archer has 7 (bow draw). There are 7 kinds.

**Bosses** (`r3bosses.js` `r3bUpdate` / `r3bApply` / `r3bDie`; art in `r3boss0`–`5.js`)
- A boss is a tree of plain nodes: model > body > chest > head / armR > weapon / armL / skirt.
- 16 pose channels are computed from the boss's mode and eased toward their targets.
- The art files add their own per-frame updates. For Qing that is the elbows, the sleeve, a head turn when hit, five instanced spirit swords and a cloth mantle.
- Effects (aura, wisps, trail, motes, stun stars) are sprites.
- **States:** idle/move (blended by speed), charge, lunge, cast, release, hit, death, appear. That is **8–9 per boss**; all of `r3boss1`–`5` use the same four attack modes (from grep).

**The rival duelist** is a hero model in its dark palette, so it reuses the hero clips.

## 2. The trial (all measured)

**Scripts.** `bake.js` is the generic baker and `chars.js` holds the three drivers. They run inside the game page in headless Edge, the way the morning's `export.cjs` did.

**How it ran:**
1. Each clip drives the game's own code at a fixed 1/120 s step: `poseSelf` for the hero, `r3fFrameFn` with a stand-in foe in the real foe list, `r3bUpdate` / `r3bDie` for the boss.
2. Every moving node is recorded at 30 per second.
3. Code-moved vertices become one bone per vertex: the hero's hair and cloth ribbons, and the boss's mantle and cords.
4. Instanced spirit swords become 5 separate nodes.
5. For the foe, the vertex-shader limbs are converted into a real 29-bone skeleton.
6. The result is exported with GLTFExporter's `animations` option, loaded back with GLTFLoader and played with AnimationMixer.

**How it was checked.** Every vertex is compared:
- at 20 moments per clip that fall **between** keyframes, on the 1/120 s grid
- plus up to 10 moments that fall **on** keyframes

For the foe, the live side is a line-for-line CPU copy of the game's vertex shader.

| Character | Clips | Height (units) | Error on keyframes | Largest error between keyframes, 30 fps | Same at 60 fps |
|---|---|---|---|---|---|
| Hero 0, Lin Yue (run model, 10,198 vertices) | idle, run, dash, attack, strike, victory, defeat | 70.8 | ≤0.00003 | idle 0.002, run 0.52 (0.7%), dash 0.23, attack 3.6 (5.1%), **strike 6.7 (9.4%, sword)**, victory 1.3 (1.9%), defeat 2.5 (3.5%) | worst 2.5 (3.5%), strike |
| Bandit foe (1,405 vertices) | spawn, idle, walk, hit, stun, death | 43.5 | ≤0.00001 | spawn 0.05, idle 0.03, walk 0.43 (1.0%), **hit 11.8 (27%)**, stun 0.13, death 0.70 (1.6%) | hit 7.9 (18%), everything else ≤0.5% |
| Boss, Summit Master Qing (15,066 vertices) | idle, move, charge, lunge, cast, release, hit, death | ~132 | ≤0.00004 | idle 0.01, move 2.8 (2.2%), charge 0.26, **lunge 23.6 (17.9%)**, cast 9.6 (7.3%), **release 21.0 (16%)**, hit 0.16, death 3.2 (2.4%) | lunge 9.4 (7%), **release 40 (30%)**, the rest ≤1.1% |

**What the large errors are:**
- They are not pipeline errors: on-keyframe errors are zero.
- The hero strike is a sword flick that is too fast for 30 keys a second.
- The foe hit is an instant 70 ms squash.
- The boss release is the spirit swords jumping from "flown away" back to "resting fan" in a single frame.
- Linear blending between keys smears these. The fixes are 60 fps keys or curve fitting for attack clips, and step keys or code for the pops.

**File sizes** (measured; animation stored as plain floats with no compression; ink shells removed):

| File | Without clips | With clips at 30 fps | With clips at 60 fps |
|---|---|---|---|
| hero0.glb | 2,293,696 B | 3,239,240 B (+0.95 MB, +41%; 92 tracks) | +1.56 MB |
| foe_bandit.glb | 101,544 B | 290,636 B (+0.19 MB, +186%; 31 tracks) | +0.28 MB |
| boss_qing.glb | 4,985,024 B | 6,476,340 B (+1.49 MB, +30%; 167 tracks) | +2.29 MB |

On the hero, 70 of the 92 tracks are the per-vertex cloth bones. On the boss, 137 of the 167 are.

**Bake time** (measured, recording plus building the clips, then export):

| Character | Record and build | Export |
|---|---|---|
| Hero | 0.8–1.1 s | 0.3 s |
| Foe | 0.04 s | 0.02 s |
| Boss | 1.0 s | 0.5 s |

A whole run, including page load, entering a run and all the comparisons, takes 20 s.

**What the conversion did** (measured):
- **Hero:** 19 moving nodes (19 rotate, 3 move). 2 cloth meshes became 70 per-vertex bones. 1 ink shell was dropped. The sword's emissive glow was detected but not baked.
- **Foe:** 3 limb bones, 3 knee bones, 22 cloth-wave point bones (merged from 49 vertices) and 1 root. 12 elite-only triangles were dropped.
- **Boss:** 16 moving nodes. 7 cloth meshes became 137 point bones. 5 instanced spirit swords became nodes. 10 ink shells were dropped. Four materials have animated emissive or opacity that is not baked.

This morning's report guessed that converting foe limb codes into bones would take 1–2 days of agent work. That is now done, in about 90 lines (`BKC.foe`).

**Not checked:**
- no pictures were rendered of the played-back clips
- the per-vertex cloth bones keep their rest normals, so shading on cloth will be slightly wrong
- heroes 1–6, the lobby high-detail models, bosses 1–5, elite foes and the other 6 foe kinds were not baked
- no glTF validator was run
- Godot import was not tried

## 3. What cannot be baked, and the plain Godot way to get it back

The Godot solutions here are guessed unless cited, because Godot was not run.

1. **Switching and blending between states.**
   - In the game: the hero eases between run and dash at rates of 8 and 20 per second and settles each pose at 10–30 per second; the boss eases at 13 or 26 per second; foes blend idle and walk by speed.
   - In Godot: an AnimationTree state machine with crossfades of about 0.1–0.25 s. Use a 1D blend space for idle/walk and idle/move, and scale the walk speed by actual movement so stride matches distance (the foe stride length is in `def.cyc`).
2. **Strike played over a run with the legs kept.** An AnimationTree OneShot or Blend2 node with a bone filter that lets only the upper body through.
3. **Cloth and hair.**
   - In the game: Verlet simulation with gravity 420, damping 0.90–0.94, 3 solver passes, wind 55 with gusts 0.7, and capsule colliders.
   - The baked cloth is exact for the recorded moves, but it will not react to real turns and stops.
   - In Godot: `SpringBoneSimulator3D`, which arrived in Godot 4.4 and has sphere, capsule and plane colliders (cited: [PR #101409](https://github.com/godotengine/godot/pull/101409), [GameFromScratch](https://gamefromscratch.com/godot-4-4-gets-jiggle-physics/), [forum](https://forum.godotengine.org/t/cloth-physics-simulation-with-springbonesimulator3d/117695)). The alternative is a small GDScript port of `r3rClothUpdate`, about 60 lines.
   - That change also removes about 75–80% of the clip data (the point-bone tracks).
4. **Facing, turning, lean from speed and movement across the ground.** Game code that rotates and moves the character node. These stay out of the clips.
5. **Hit flash, invulnerability shimmer, fade, frost tint and emissive pulses.** Shader settings changed by script, using the uniforms in the shader files below.
   - Godot 4.4+ imports `KHR_animation_pointer`, which can animate material values from inside a clip (cited: [PR #94165](https://github.com/godotengine/godot/pull/94165)).
   - The three.js r149 exporter cannot write it, so pulses are a few lines of script per character.
6. **The 220-foe crowd.** This is the main open question; the answer below is a guess.
   - Giving each foe a Skeleton3D and AnimationPlayer is the simplest port. It is likely too heavy for the web build at 220 foes.
   - The cheaper route ports the game's vertex shader to a MultiMesh. Godot gives only **one 4-number custom slot per instance plus a colour**, and in the Compatibility renderer it is **packed to 16 bits** (cited: [MultiMesh docs](https://docs.godotengine.org/en/stable/classes/class_multimesh.html)).
   - The game sends 12 numbers plus a colour. So the shader would receive phase, speed, flags and draw, and compute the swings itself.
   - Another option is a vertex-animation texture filled from this bake.
   - **Experiment:** in Godot, compare frame times at 220 foes for (a) skinned instances playing the clips and (b) a MultiMesh with the ported shader.
7. **Foe hit pop, stun wobble, spawn rise (seed offsets), death topple and sink.** Short clips with step keys, plus a random offset per foe. Or keep them in the MultiMesh shader, which costs nothing extra.
8. **Boss effects.** Spirit-sword launch, orbiting blades, wisps, aura, dash trail, death motes, stun stars: GPUParticles3D and small scripts. The sword launch should be an effect, not a clip.
9. **Hand anchor for held weapons, and dash afterimages.**
   - Hand anchor: a BoneAttachment3D.
   - Afterimages: a script that copies the pose with a ghost material.
   - Values: ghost colour #81ffe1, opacity 0.42, fading over 0.25 s, one snapshot every 45 ms.

## 4. Estimate for the whole game (guessed from the measured trial)

- **Clips:**

  | Group | Count |
  |---|---|
  | Heroes (7 × 8; the rival reuses them) | 56 |
  | Bosses (6 × 8–9) | about 51 |
  | Foes (7 kinds × 6, plus the archer's draw) | 43, or about 86 if elite figures need their own |
  | **Total** | **about 150–190** |

- **Size at 30 fps, uncompressed:**
  - heroes about 7 MB, bosses about 9 MB, foes 1.3–2.6 MB
  - **about 18–25 MB in total**
  - about 4–6 MB if cloth moves to spring bones
  - Godot's import-time compression will shrink this further (guessed, not measured)
- **Bake time for everything:** under about 1 minute of machine time with the scripts as they are. Adding the lobby high-detail heroes might take it to about 2 minutes.
- **What carries over by script:**
  - all hand-written pose content, meaning what every bone and part does over time in every state
  - this is about 21 of the ~23 distinct motions on the three tested characters
  - by count of moving parts: 100% of bone and node motion, cloth only as a recording
  - **Must be rebuilt:** state switching and blending (item 3.1), cloth reaction, live reactions, all effects and all materials
  - By lines of per-frame code, I would guess a third to a half carries. I did not measure this.

## 5. The look: what each hero material loses on export, and the shader files

These are hero 0's numbers from `r3h0Build2` (run model) and `r3kit.js` `r3rPatch` / `r3rSkinMat` / `r3rInkMat`. The render had ACES tone mapping at exposure 1.05 with sRGB-correct colours (`r3core.js`).

**Lost from every kit material (the `onBeforeCompile` patch):**
- **Rim light**, added as emissive: rimC · (1−N·V)^3.2 · strength · rimK · (0.6 + 0.4·clamp(n.y)).
  - rim colour #fff1dc; strength 0.3 on the run model (0.2 in the lobby); the dark rival uses #a8302a.
  - rimK per material: 1 by default, 0.4 on skin, 0 on glow and eye materials.
  - Invulnerability adds up to +1.0 · (0.5 + 0.5·sin(t·38)).
- **Wrap lighting:** diffuse becomes clamp((N·L + w·sss)/(1 + w·sss)).
  - w is 0.3 on matte and linen, 0.85 on jade (sss #c8ffd8).
- **Hit flash:** mixed into the final colour after tone mapping. Colour #ff5a4a, strength min(1, flashT/0.03)·0.75, flashT = 0.085 s.
- **Dithered fade:** fract(52.9829189·fract(dot(fragcoord, (0.06711056, 0.00583715)))).

**Lost from the skin material:**
- It is not physically lit: smoothstep(−0.45, 0.6, N·L) on the sum of the lights, a tint of 0.3, and an exposure curve smoothstep(0.16, 0.9, 1−e^(−2S)).
- Shadow colour #e2b8b0, skin #e2c09e. Tone mapping is switched off for skin.

**Lost elsewhere:**
- **Ink outline:** colour #2a2420, pushed out 0.3 model units, on the body only.
- **Sword emissive pulse:** #9fd6bd at 0.15·a during a strike.
- **Sheen and clearcoat:** they export, but Godot has no exact sheen.
- **Toon steps:** the hero has none. They are on foes and the built-in bosses: 3 nearest-filtered steps at 70/150/255, foe rim exponent 2.6.

**Shader files written (never run, every uncertain part commented):**
- `godot/mistbound_kit.gdshader`: the full preset table, rim, wrap lighting, flash and fade.
- `godot/mistbound_skin.gdshader`: unshaded, with key and ambient lights passed in from a script. Skin needs this because its curve works on the sum of all lights.
- `godot/mistbound_ink.gdshader`: the outline as a `cull_front` next pass.

**Biggest doubts in those files:**
- the light units (three.js r149 used legacy light units)
- skin skipping tone mapping
- the flash happening after tone mapping in the browser
- how sheen maps onto Godot's RIM
- the Compatibility renderer's limit of 8 omni + 8 spot lights per mesh (cited: [docs](https://docs.godotengine.org/en/stable/tutorials/3d/lights_and_shadows.html))

## 6. Pipeline: keep the JavaScript builders plus the bake, or make characters in Godot?

**Recommendation: keep them, for now.** After a port, agents would keep writing characters as JavaScript builders, as today. The bake (about 1 minute) turns them into .glb files with clips. A Godot import script then applies the look on top: the shader files, the outline, spring-bone chains on the cloth bones and the AnimationTree.

**Why:**
- It keeps about 18,000 lines of working builders (the morning's count) and the 2,700-line kit that agents already use well.
- The alternatives are rewriting that as procedural meshes in GDScript (months of agent work, guessed) or moving to Blender. Blender is scriptable by agents but would be another full rewrite, and the owner is not an artist.

**Cost and risks:**
- three.js r149 lives on as an offline tool, so there are two worlds to keep working.
- Every new character needs both a browser check and a Godot check.
- The look is defined in Godot, not in the builder, so builder previews will not match exactly.
- The exporter's limits stay in place (instanced copies, ShaderMaterial, no material animation). The bake works around the first; the other two are handled in Godot.
- Anything reactive is always written in Godot.

**Revisit** after a year, or once most characters are made in Godot.

**The hands-on experiment, once Godot is allowed** (latest stable is 4.8, released 10 December 2026, cited: [download page](https://godotengine.org/download/archive/4.8-stable/)):
1. Create a new project with the Compatibility renderer and import `hero0.glb`, `foe_bandit.glb` and `boss_qing.glb` (the 30 fps and 60 fps versions).
2. Check that it imports without errors and the clip counts are 7, 6 and 8.
3. Check that the per-vertex skins (joints placed under the mesh node) come through.
4. Play "strike" and "release" beside browser screenshots.
5. Apply the three shader files and compare stills with the browser.
6. Make a web export with 220 foes, both as skinned instances and as a MultiMesh, and measure frame time.

Files are in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/anim-bake:
- bake.cjs
- bake.js
- chars.js
- sum.cjs
- GLTFExporter.global.js (copied from this morning's trial)
- GLTFLoader.global.js (copied from this morning's trial)
- godot/
  - mistbound_kit.gdshader
  - mistbound_skin.gdshader
  - mistbound_ink.gdshader
- out/
  - hero0.glb, hero0_noclips.glb, hero0_60fps.glb, hero0_60fps_noclips.glb
  - foe_bandit.glb, foe_bandit_noclips.glb, foe_bandit_60fps.glb, foe_bandit_60fps_noclips.glb
  - boss_qing.glb, boss_qing_noclips.glb, boss_qing_60fps.glb, boss_qing_60fps_noclips.glb
  - bake-results-hero-foe-boss.json, bake-results-hero-foe-boss_60fps.json, bake-results-boss.json, bake-results-hero.json

Nothing in the game folder was changed and nothing was installed.