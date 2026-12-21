# Boss models

The runtime uses the six V2 boss rigs and thirteen prop GLBs from the
Mistbound boss animation review. Boss bodies were generated with Pixal3D,
rigged with SkinTokens, and animated with authored pose scores. Props are
separate Pixal3D assets. The manifest records their hand and head sockets,
mesh-space grips, model scaling, and ground offsets.

The runtime bodies were rebuilt from the original Pixal3D surfaces with
meshoptimizer 1.3.0 at a maximum of 42,000 triangles each. The original
textures were projected onto new xatlas layouts. Skin weights and hand
adjustments were transferred from the V2 rigs. Run `node tools/check-model-seams.cjs`
to check both bosses and heroes for open edges and mismatched seam weights.

[Boss animation review](https://michaelyklam.me/preview/mistbound-boss-animation-v2-P9qtsrGHP0ch/)

The new models load in the 3D game served over HTTP. Use
`?bossModels=classic` to compare with the procedural rigs.
