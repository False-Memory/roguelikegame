# Held weapon 3D models

Runtime GLBs for the orbiting flying sword (**Sword Spirit**, **Sovereign Spirit**, **Myriad Swords**) and ball-and-chain (**Meteor Hammer**, **Falling Star**, **Iron Tempest**) weapons, loaded by `src/view3d/effects/r3held.js`.

| File | Weapon | Triangles | Open Edges |
| --- | --- | --- | --- |
| `flying-sword-jade.glb` | Sword Spirit (unawakened) | 7,000 | 0 |
| `flying-sword-sovereign.glb` | Sovereign Spirit / Myriad Swords | 7,000 | 0 |
| `meteor-hammer-iron.glb` | Meteor Hammer / Iron Tempest | 7,997 | 0 |
| `meteor-hammer-star.glb` | Falling Star (awakened Meteor Hammer) | 8,000 | 0 |

## Generation & processing

- Generated from original wuxia prop concept art using AssetFurnace 0.7.0 (`pixal3d`, MIT code/weights, DINOv3 bundled encoder) on Google Colab L4.
- Normalized, voxel-remeshed to watertight manifold geometry, decimated, and baked in Blender 5.2.1 LTS with 1024×1024 WebP Base Color, ORM (Roughness/Metallic), tangent-space Normal, and selective Emissive maps.
- Flying swords are aligned along `+X` (tip `+0.55`, pommel `-0.45`, crossguard along `±Z`, thickness along `±Y`).
- Meteor hammer heads are centered on the spiked core with the chain shackle ring pointing along `-X` so the articulated forged chain attaches directly to the shackle.
- Use `?weaponModels=classic` to compare against the procedural fallback geometry.
