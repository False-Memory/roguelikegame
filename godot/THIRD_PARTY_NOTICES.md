# Notices for code that comes from other projects

Some files of this project follow the source code of other projects closely, because the port has to give the
same numbers as the JavaScript engine does, bit for bit. Their licences allow this, and both ask that their notice
stays with the code. This file is that notice. Keep it, and add to it when code from another project comes in.

An exported build of the game has to carry these texts too (for example on a licences screen), next to the
licences Godot itself asks for. That is not done yet: it belongs to the first milestone that exports the game.

## V8 (the JavaScript engine of Chrome and Node.js)

Used in:
- `core/js/js_num.gd`, function `to_radix36`, and `../tests/godot/ref/js_ref.cjs`, function `toRadix36`: they follow
  `DoubleToRadixStringView` in `src/numbers/conversions.cc` of V8 13.6.233.10 statement by statement.
- `core/det_math_v8.gd`: `hypot_v8` follows V8's `Math.hypot`, and the other functions follow V8's copy of fdlibm
  (`src/base/ieee754.cc`), which carries V8's notice as well as the one below.

The text of V8's `LICENSE.v8`:

```
Copyright 2006-2011, the V8 project authors. All rights reserved.
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above
      copyright notice, this list of conditions and the following
      disclaimer in the documentation and/or other materials provided
      with the distribution.
    * Neither the name of Google Inc. nor the names of its
      contributors may be used to endorse or promote products derived
      from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## fdlibm (Freely Distributable LIBM, Sun Microsystems)

Used in:
- `core/det_math_v8.gd`: `sin_v8`, `cos_v8`, `atan_v8`, `atan2_v8`, `asin_v8`, `exp_v8` and their helpers are a port of
  fdlibm 5.3 as V8 ships it.

The text of V8's `LICENSE.fdlibm`:

```
Copyright (C) 1993-2004 by Sun Microsystems, Inc. All rights reserved.

Developed at SunSoft, a Sun Microsystems, Inc. business.
Permission to use, copy, modify, and distribute this
software is freely granted, provided that this notice
is preserved.
```

## Noto Sans SC (font)

Used in: `fonts/noto_sans_sc_game.ttf`, a cut of Noto Sans SC (weight 600) that holds only the characters the
game's scripts and data use. `../tools/font/subset.py` makes it from the full font (Google's `NotoSansSC[wght].ttf`,
which is not kept in this repository). `view/game_font.gd` puts it behind Godot's default font, so Chinese text and
marks such as ■ □ ◆ ★ can be drawn. Three marks the shared content uses are in neither font (◈ ✦ ✕); the game
draws ◇ ★ × in their place (`GameFont.SUBS`).

Licence: SIL Open Font License 1.1. The full text, with the font's copyright line, is `fonts/OFL-NotoSansSC.txt`
and goes with the font file. Its only Reserved Font Name is "Source", which the cut does not use.

## Noto Serif SC (font)

Used in: `fonts/noto_serif_sc_game.ttf`, a cut of Noto Serif SC (weight 500) holding only the characters the game's
scripts and data use, made by `../tools/font/subset.py` from Google's `NotoSerifSC[wght].ttf` (not kept in this
repository). It is the heading font (`data/view/theme.json`, `fonts.heading`); what it lacks is drawn by the
default font and the Noto Sans SC cut behind it (`view/game_theme.gd`).

Licence: SIL Open Font License 1.1. The full text, with the font's copyright line, is `fonts/OFL-NotoSerifSC.txt`
and goes with the font file. It names no Reserved Font Name.

## CMU Graphics Lab Motion Capture Database (hero animation)

Used in: the hero models `../assets/heroes/*.glb`, which the lobby's hero figure shows (`view/lobby/hero_models.gd`
reads them from beside the game; they are not packed into the build). Their Idle, run, knock-back, dash, victory
and defeat clips are adapted from captured motion; `../assets/heroes/SOURCES.md` lists which capture each clip
comes from.

Credit, as the database asks:

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF
EIA-0196217.

Terms: use in commercial products is allowed; selling the motion data itself, in any format, is not
(https://mocap.cs.cmu.edu/).

## The hero models themselves (meshes, rigs, props and pictures)

The terms above cover the captured motion only. `../assets/heroes/SOURCES.md` ("Models") says where the rest of each
model comes from, and names no licence or permission for it. Its words:

> The body meshes and skin bindings come from the project's Meshy rig exports. Blender simplified copies of the run
> files, using Lin Yue's corrected version. The generated Kimodo motion in those files was replaced by the captured
> stride above. The project’s Pixal props were simplified and aligned to the hands. The fan and guqin use the
> existing gear reference art for their surface detail. These motion permissions cover the capture data only.

So the bodies and skins were made with Meshy, the props with Pixal, and the fan's and the guqin's surfaces from the
project's own gear reference art; Blender was used to simplify them. The terms under which those tools' output may be
used are not recorded in this repository and are not stated here.

## The masters' models (fight)

Used in: the six masters and their props in the fight, `../assets/bosses/models/*.glb` with
`../assets/bosses/manifest.json` (`view/world/master_view.gd` reads them from beside the game; they are not packed
into the build). `../assets/bosses/SOURCES.md` says where they come from, and names no licence or permission for
them. Its words:

> Boss bodies were generated with Pixal3D, rigged with SkinTokens, and animated with authored pose scores. Props
> are separate Pixal3D assets.

and that the bodies were rebuilt with meshoptimizer 1.3.0 and their textures projected onto new xatlas layouts.
The terms under which those tools' output may be used are not recorded in this repository and are not stated here.

## The foes' models (fight)

Used in: `art/enemies/*.ef`, the ordinary foes in the fight (`view/world/foe_crowd.gd`). They are the browser
game's `../assets/enemies/*.ef` with their normals recomputed by `../tools/fix-enemy-normals.py`. The browser
game's files were baked by `../tools/bake-enemy-poses.py` from Pixal models (`../docs/enemy-runtime.md` lists the
source file of each kind; those files are not in this repository). Source of the models' terms: not recorded.

## The stage grounds (fight)

Used in: `art/grounds/*.webp`, the ground pictures of the six stages (`data/view/stage_look.json`), copies of the
browser game's `../assets/grounds/*.webp` ("ink-wash grounds", added by the collaborator on 19 December 2026). Who
made them and under what terms: source not recorded.
