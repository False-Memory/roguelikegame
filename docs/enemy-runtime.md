# Enemy models and animation coverage

The 3D game loads baked Pixal bodies for all seven grunt kinds and their elites by default over HTTP. Use `?enemyModels=classic` to switch to the procedural models. Direct file opening uses the procedural models. If either download for a kind fails, its ordinary and elite batches stay procedural.

## Runtime assets

| Kind | Source in `character-references/models/rigged` | Runtime pair in `assets/enemies` | High / low triangles |
| --- | --- | --- | ---: |
| Bandit | `grunt-bandit-pixal-run_b.glb` | `bandit-hi.ef`, `bandit-lo.ef` | 1086 / 546 |
| Scout | `grunt-scout-pixal-run_b.glb` | `scout-hi.ef`, `scout-lo.ef` | 1059 / 464 |
| Guard | `grunt-guard-pixal-run_b.glb` | `guard-hi.ef`, `guard-lo.ef` | 1135 / 527 |
| Archer | `grunt-archer-pixal-run_b.glb` | `archer-hi.ef`, `archer-lo.ef` | 1107 / 489 |
| Rider | `grunt-rider-pixal-rigged.glb` | `rider-hi.ef`, `rider-lo.ef` | 1082 / 457 |
| Thief | `grunt-thief-pixal-run_b.glb` | `thief-hi.ef`, `thief-lo.ef` | 1156 / 557 |
| Warden | `grunt-warden-pixal-run_b.glb` | `warden-hi.ef`, `warden-lo.ef` | 1097 / 547 |

Regenerate from the repository root with `blender -b -t 2 --python-exit-code 1 --python tools/bake-enemy-poses.py`. Add `-- archer rider` to rebuild just those pairs. The table counts body triangles before the bow and officer kit. Both LODs store 16 half-float locomotion frames with positions and normals. The Archer also stores half-draw, full-draw and recoil poses, and the Rider has a separate mounted rest pose. The shader blends movement by distance traveled and applies the same pose to the body and ink shell. The shadow pass uses the procedural proxy.

## Grunts and mounted Rider

All batches retain seeded scale and tint, spawn rise, hit squash and flash, frost, daze, and death topple, sink and ink splat. Expiry and offscreen culling remove the foe without a corpse. Elites share the high-detail atlas and retain their larger scale, gold aura and a separate instance batch. Purple clothing, gold officer trim and a fluttering pennant distinguish them from ordinary foes. The original procedural facial hair, accessories and horse markings are available in the classic models. The Pixal models use one source silhouette per kind.

| Kind | State or pose driven by the encounter | Runtime coverage |
| --- | --- | --- |
| Bandit | Chases with sabre. | Baked locomotion. |
| Scout | Fast chase. | Baked locomotion. |
| Guard | Heavy chase with shield and weapon. | Baked locomotion. |
| Archer | Approaches beyond 340, retreats inside 250 and holds between the two. Within 560, the string and draw hand pull back over the final 0.7 s of cooldown. Stun pauses the cooldown and suppresses draw. | The bow, two string halves and nocked arrow share the body batch. The same AI tick that launches the projectile starts recoil, returns the string to rest and hides the nocked arrow for 0.24 s. The projectile timing, speed, damage and origin follow the existing AI. |
| Rider | Stampede and Marshal cavalry travel along their assigned lane and expire at its end. | Four offset leg chains fold through their knees and hocks. The saddle and rider rise with the horse through suspension. The head and tail have their own motion. The baked gait follows actual distance traveled, including slows, and the existing dust trail follows the lane. |
| Warden | Moves to its slot in the shrinking Encircle ring, then resumes pursuit. | Both movement cases use the baked locomotion with the original facing. |
| Thief | Flees with a weave, faces away, slows when far and sheds gold sparks. | Baked locomotion uses the original flee facing, lean and effects. |

Bandit, Scout, Guard, Warden and Rider deal contact damage. The Thief has zero contact damage. Most baked bodies blend to a compact passing pose while stationary. Hit, spawn and death use the shared instance transforms. The standalone review still provides the classic rig choreography and reference clips.

## Six original bosses

The live boss driver uses movement/idle, charge wind-up (last 0.6 s), direction-locked lunge (0.45 s), per-special wind-up and a 0.5 s release pose. The rig also handles emergence, hit/frost tint, flowing cloth and death. The death clock continues after the run ends. The following are the detailed art rigs reached by the original boss keys. Their builders choose geometry and effect density by graphics quality. The legacy or generic boss rigs remain available through the existing art fallback.

| Boss and live rig | Special wind-up and release | Death and other variations |
| --- | --- | --- |
| Summit Master Qing, `boss0` / `qing` | 0.6 s **Volley**. Sword fingers rise and spirit swords fan toward the locked aim. Finger flick and sword flight accompany seven leaf shots. | Kneels, sword props sink and fade. A replacement needs the jian, finger gesture and seven independently driven sword props. |
| Ember Warlord Chiyan, `boss1` / `chiyan` | 0.8 s **Quake**. Overhead weapon and rise lead into the slam and expanding shockwave. | Heating seams, shoulder flames, embers and a brief death flare. A replacement needs the weapon, seam masks and flame attachment points. |
| Moonveil Abbess, `boss2` / `abbess` | 0.9 s **Blink**. Rotates and narrows, beads charge, then she reappears at the queued destination with twelve shards and a burst. | Hover, halo, sleeves and ribbons vary with pose. Hat falls during death. A replacement needs detachable hat, sleeve controls and orbit/teleport anchors. |
| Lotus Tide Mistress Wan, `boss3` | 1 s **Whirl**. Circles the oar overhead, then slams toward the locked spot. Petals follow the oar and whirlpool. | Robe pools as she kneels, hat slips and petals disperse. A replacement needs a two-handed oar grip, hat release and compressible skirt. |
| Frostbell Abbot Huiyan, `boss4` | 1.1 s **Cross**. Spade and bell rise. The spade strikes and bell rings as four fissures fire, followed 0.7 s later by four interleaved fissures. | Settles into lotus posture. Bell lands over him and reveals a crack. A replacement needs the spade grip, bell and crack states, frost anchors and seated pose. |
| Iron Banner Marshal Yan Tieshan, `boss5` | 1.3 s **Cavalry**. Glaive rises, two drum beats play and spectral banners gather. The release sweeps the glaive down and sends Riders along the marked lanes. | Below half HP, calls speed up, a cloak panel disappears and banner flames/eyes intensify. Death plants the glaive and sends up sand, with banners fading late. A replacement needs glaive grips, banner and flame anchors, cloak variants and a death plant pose. |

There are no replacement models for these six bosses among the supplied GLBs. All six retain their procedural rigs, telegraphs, hazard timing and prop animation. The choreography in `character-references/enemy-review` remains a standalone review. Shadow rivals use the separate rival renderer and are outside this replacement set.
