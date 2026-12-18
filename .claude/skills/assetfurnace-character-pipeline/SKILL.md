---
name: assetfurnace-character-pipeline
description: Produce or refine a stylized adult game character from matched bald and haired ImageGen views through local AssetFurnace Pixal3D, GameReady figure processing, and a contour-guided Blender rebuild by Astra. Use for complete character-model runs and face/body contour correction, not wardrobe, props, or deployment.
---

# AssetFurnace character pipeline

Use one isolated run, one character, a recorded artifact chain, and immutable references. For a new character use this order: ImageGen bald + haired plates → local AssetFurnace body → rig → GameReady figure → Astra bald head rebuild and contour gate → hair, body correction, and assembly → verified export → owner visual review. For revisions on an approved model, route directly to the relevant local correction in Astra contour and rebuild; do not rerun a generator or replace approved features unless asked.

Use the pipeline acceptance checklist at each handoff. It records defects seen in local AssetFurnace/Pixal3D, rigging, GameReady and sculpt runs, and the evidence needed to distinguish them. Record pass, revise, or not observable per check; don't skip a check because the model opens or a metric is close.

**Make and verify the art.** Generate matched whole-body front, rear, true side, and three-quarter views of the same clearly adult character with a neutral expression, relaxed A-pose, fixed proportions and scale, full hands/feet, even diffuse light and clean silhouette. Make one set completely bald (all views, no scalp stubble or cap), then edit that exact plate to add hair only. Keep face, gaze, body, pose, cuffs, camera, and coverage fixed between sets. Use only the necessary base coverage: a short fully opaque matte chest band (not a longline crop top) and very short square-cut opaque boyshorts with continuous full seat and crotch coverage, at the natural or slightly lower waist; no bikini cut. Stay barefoot. Coverage is flush with the body like a color region: no cups, padding, straps, sleeves, footwear, fabric relief or wardrobe details. When the owner approves a plate, lock that exact file and use its coverage boundaries unchanged in the bald companion and 3D base. No nudity; outerwear stays separate until the owner reviews the initial model. Inspect both sets for viewpoint/identity consistency, divide them into exact named single views, keep original plates and hashes, and identify any ambiguous occluded feature. Never make a side by flipping the front.

**Generate the base locally.** Check the existing AssetFurnace/Pixal3D engine and supported input roles. Send only the bald individual files, using the named roles the installed engine supports; if it supports fewer than four, record the exact subset (normally front/back) and retain the others as artist references. Never label a side or collage as a supported front/back input. Do not send the haired references to AssetFurnace, download a second engine, or use a paid remote generator without authorization. Save the raw output and command/options. Obtain a valid rigged GLB from AssetFurnace Rig/Finish or an already installed local rigging route; verify actual skin, a deform skeleton, and a usable rest pose.

**Run actual GameReady figure before handoff.** A static prop or Finish alone does not count. Use the installed GameReady figure add-on on the exact rigged file. Save the unmodified GameReady GLB, report, log, settings, counts, and render evidence. Start at measured height, a reasonable budget (e.g. 50k triangles), 2048–4096 atlas, clean look, glow off, fingers and bones retained. Compare the raw, rigged and GameReady bodies at matched scale. In installed version 0.1.16, “as rigged” skips decimation and hidden-face removal and does not qualify a target budget. If GameReady fails, say so and do not call the raw result a pipeline pass.

**Hand off to Astra 6.3.** On a new run, authorize only isolated edit copies. The bald head and body-only cleanup can be independent; one owner assembles and verifies. For the head, discard AssetFurnace skull, face, eyes, brows, and generated head surface, not just their texture; retain only the body, rest skeleton, scale, and neck boundary. Build a new editable head with separate curved eyes and facial details. Do not start modeling hair until the bald scalp, both ears, and every reliably visible facial contour pass the registered bald reference check. This includes internal feature borders such as nostril flare and cheek transitions, not just the outer silhouette. Save the bald proof before adding independent hair from the matched haired plates. Do not use hair to conceal a failed contour. Keep hair clear of ears, neck, and shoulders; motion needs its own test. See the bald contour gate.

**Verify and pause before outfits.** Reopen the exact final editable .blend and skinned GLB; test head/neck and representative limb bends. No unweighted vertices, excess influences, see-through eye/neck seams, new body clipping, or hidden concessions on the face. Report version, hashes, geometry/rig/pose checks, and contour residuals, including tradeoffs. Show same-scale front/side/three-quarter model, true back as needed and cropped facial before/after traces in clay and textured light. Include reference sheets clearly labeled as art, alongside measured model proof. Ask the owner to approve the initial model; no wardrobe, game edits, publishing or devices are implied.

## Local GameReady CLI mirror

Verify the installed manifest/options first.

```
./lab addon run game-ready figure --output-dir "$run/game-ready" --run-stem figure \
  --input "model=$rigged_glb" --input height=1.65 --input triangles=50000 \
  --input atlas=2048 --input bones=keep --input fingers=keep --input look=clean \
  --input "glow_where=body lines" --input glow=none --input large_glow=false
```
