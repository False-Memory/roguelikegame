# Playable hero animation sources

The seven GLBs face +Z and use Y up. Each includes a textured body, the character's signature gear, and 16 named clips. The default pose and `Still` show the original unarmed stance. Movement clips are in place. The game controls travel. Defeat holds the fallen pose for the last part of the clip. Play it once and hold the final frame in game. The review page replays the fall automatically.

## Motion

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

[CMU Graphics Lab](https://mocap.cs.cmu.edu/) permits use in commercial products and prohibits direct resale of the motion data, including format conversions. [Bruce Hahne's BVH conversion](https://github.com/una-dinosauria/cmu-mocap/blob/master/READMEFIRST.txt#L169-L185) adds no further restrictions. The [motion index](https://github.com/una-dinosauria/cmu-mocap/blob/master/cmu-mocap-index-text.txt) lists the original performances. Frame numbers below are zero-based samples at 120 Hz before editing.

| Clip | Source | Adaptation |
| --- | --- | --- |
| Still | Rig bind pose | Static, with gear hidden |
| Idle | [77_02](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/077/77_02.bvh), 12–277 | Captured head and weight shifts with added breathing and individual guards |
| Steady Run | [09_01](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/009/09_01.bvh), 10–99 | One stride, aligned to +Z, with foot placement, robe clearance and weapon grips adjusted |
| Running | Same stride as Steady Run | Seven strides in 5.08 seconds. Cadence, reach, foot lift, arm swing and torso lean increase, then ease down to close the loop. |
| Attacking, Attacking 2–4 | Original poses and timing | Four weapon-specific attacks with a common guard, lasting 0.45–0.76 seconds each |
| Running Attack, Running Attack 2–4 | CMU 09_01 plus the corresponding signature attacks | One full stride each. Arms and props follow the strike while the legs continue to run. |
| Knocked Back | [90_18](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/090/90_18.bvh), 59–134 | Backward fall adapted into upper-body recoil with an authored backstep and recovery |
| Dash | [104_53](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/104/104_53.bvh), 82–212 | Sprint start retimed for Wind Step, with stronger lean and return to guard |
| Victory | [79_69](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/079/79_69.bvh), 80–236 | Raised-arm celebration adapted to each weapon |
| Defeat | [90_18](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/090/90_18.bvh), 40–230 | Backward fall with an authored impact, grip release, weapon drop and ground contact |

## Attack variants

The first clip in each set has no numeric suffix. The remaining clips use a space and the number 2, 3 or 4. The same variant number selects the same move standing or running. Each clip stores its move name in `extras.variant`.

| Hero | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- |
| Lin Yue | Diagonal cut | Straight thrust | Rising cut | Backhand sweep |
| Mei Lan | Fan flick | Downward gust | Rising arc | Cross-body sweep |
| Shen Wu | Staff sweep | Reverse sweep | Shaft push | Rising strike |
| Gu Feng | Alternating cuts | Twin thrust | Cross slash | Left riposte |
| Su Wanqing | Double pluck | Left-hand flourish | Two-hand strum | String rake |
| Lu Mo | Hook stroke | Ink dot | Upstroke | Broad stroke |
| Yan Zhaoxue | Overhead cleave | Low sweep | Rising cleave | Reverse cut |

## Models

The runtime bodies use the original Meshy surfaces simplified with meshoptimizer 1.3.0, preserving texture seams at a maximum of 29,000 triangles per body. Skin weights were transferred from the animated exports, including Lin Yue's corrected version. Vertices split for texture coordinates share identical positions and skin weights. The generated Kimodo motion in those files was replaced by the captured stride above. The project’s Pixal props were simplified and aligned to the hands. The fan and guqin use the existing gear reference art for their surface detail. These motion permissions cover the capture data only.

Cloth uses skeletal deformation. Wide cuffs, long hems, fingers and weapon contacts can still intersect at some angles. The guqin floats in front of Su Wanqing as she plays. Props have separate baked transform tracks, so changing the body animation independently requires updating the prop animation too.

The runtime and review exports add per-attack whole-body motion with distinct load, drive, and recovery. The drive is reduced for moving attacks to retain the captured stride. These accents move the body and baked prop tracks together.
