// r3kit.js — Mistbound 3D shared high-detail character kit (wave 6, fidelity upgrade wave 7). Prefix r3r. Sets r3Art.kit.
// Everything is procedural (file://, no loaders). Works with any renderer (game r3Renderer AND the lobby renderer):
// materials carry an equirect env texture that three.js PMREM-converts per renderer by itself.
//
// API (r3Art.kit = K) — stable; new things are only ever added.
// ---- quality / lod ----------------------------------------------------------------------------------------------
//  K.quality()                 'high'|'medium'|'low' (r3Gfx.quality)
//  K.texSize(lod)              1024|512|256 by quality ('lo' lod halves it)
//  K.lod(lod)                  {tex, seg, plates, strands, chain, cloth, skin, ink} multipliers/flags for 'hi'|'run'|'lo'
//  K.seg(n, lod)               segment count n scaled for the lod (min 3)
//  K.lodSwitch(levels)         levels=[{obj, dist}] -> {g, update(camera)} shows the first level with camDist<dist
// ---- environment ------------------------------------------------------------------------------------------------
//  K.env()                     equirect CanvasTexture (soft sky, warm key softbox, cool rim, dark ground). Used by presets.
//  K.envFor(renderer)          explicit PMREM texture of the same sky for that renderer (cached per renderer); for
//                              scene.environment in a private scene (lobby).
// ---- materials --------------------------------------------------------------------------------------------------
//  const S=K.set({rim:'#cfe6ff', lod, rimStrength, rimPower:2.5})  rimStrength defaults .9 (run/lo) / .55 (lod 'hi');
//                              rim = pow(1-N.V, power) * colour * strength * (0.6+0.4*N.y), per-material x opts.rim.   one material set per MODEL INSTANCE. All of its
//                              materials share uniforms: S.flash(f, colour) (0..1 mix to colour, default white),
//                              S.fade(a) (dithered screen-door fade, no sorting), S.rim(colour, strength, power).
//  S.mat(preset, opts)         cached in the set by preset+opts. presets: 'silk' 'brocade' 'lacquer' 'metal' 'leather'
//                              'skin' 'hair' 'cloth' 'gem' 'glow' 'eye' 'basic'.
//      opts: color, color2 (motif / thread / lacing colour), color3, motif ('clouds'|'waves'|'flames'|'cranes'|'moon'|
//      'fret'), finish (metal: 'polished'|'hammered'|'engraved'; lacquer: 'plain'|'gold'), rough, metal, sheen (colour),
//      repeat (number or [u,v]), normal (normal strength 0..2), env (envMapIntensity), glow (emissive intensity),
//      emissive (colour), side ('double'|'front'), flat (flat shading), cards (hair alpha cards), vc (vertex colours),
//      rim (false = no rim; number = per-material rim multiplier), tex:false (no textures, cheap), lod.
//  S.ink(colour, thickness)    outline material (back faces, normal extrusion; skinning-safe; fades with the set)
//  S.ghost(colour, opacity)    unlit single material (additive) for silhouettes
//  S.dispose()                 disposes every material of the set (textures are shared kit caches: kept)
//  K.mat(preset, opts)         same as S.mat on the shared set (never flashes/fades; protected from r3Dispose)
// ---- textures (cached, sized by quality) ------------------------------------------------------------------------
//  K.tex(kind, opts) -> {map, normalMap, roughnessMap, alphaMap?}. kinds: 'silk' 'cloth' 'brocade' 'border' 'leather'
//      'metal' (opts.finish hammered|engraved|polished) 'plate' (one lamella) 'lamellar' (sheet of scales) 'hair' 'skin'
//      'lacquer'. Grey detail maps (silk/cloth/leather/metal/hair/skin) are tinted by material.color; brocade, border,
//      plate, lamellar, lacquer maps are coloured from opts.color/color2/color3. roughnessMap packs G=rough, B=metal.
//  K.normalFromHeight(h Float32Array, N, strength) -> canvas;  K.canvasTex(canvas, srgb)
// ---- geometry (all return NEW BufferGeometry owned by the caller) -------------------------------------------------
//  K.lathe(profile [[r,y],...], segs, {sx, sz, phi0, phiLen})
//  K.sweep(points [[x,y,z]|Vector3...], {radius:number|fn(t), sides, shape:[[x,y]..], width, thick, segs, closed, caps,
//      twist, scaleX:fn(t), scaleY:fn(t)})        K.tube(points, radius, opts)   K.strap(points, width, thick, opts)
//  K.plates({rows, cols, rTop, rBot, h, a0, a1, pw, ph, t, tilt, bulge, detail, sx, sz, stagger})  lamellar rows
//      (around +Y, front = +Z, top at y=0 hanging down; uv 0..1 per plate -> use K.tex('plate'))
//  K.panel({w, h, sw, sh, folds, depth, flare, radius, jag, jagN, phase})   folded cloth panel, top edge at y=0
//  K.skirt({rTop, rBot, h, segs, rows, folds, depth, open, jag, jagN, bell, sx, sz})  pleated cone (front +Z)
//  K.strands({roots:[{p:[x,y,z], d:[x,y,z], len, w}], center:[x,y,z], segs, gravity, curl, taper})  hair cards
//  K.head({w, h, d, jaw, chin, cheek, brow, nose, seg})   sculpted head (face toward +Z, base of skull at y=0)
//  K.merge(list [geometry | [geometry, Matrix4]], {dispose})   merge into one geometry (position/normal/uv[/color/skin])
//  K.compact(root)             merges static meshes per (bone/anchor, material): cuts draw calls. Call before outline.
//  K.outline(root, S, colour, thickness)  adds ink shells to every mesh under root (skinned-safe). Call last.
//  K.measure(root) -> {meshes, tris, mats, skinned, textures}
//  K.faceTex({skin, shade, blush, iris, lip, lip2, brow, lid, female, eyeGlow, stubble, mask, mark, jaw}) -> {map,
//      emissiveMap|null}: painted face (eyes, brows, lips, blush) in K.head uv space. Use: S.mat('skin',{color:'#ffffff',
//      map:F.map, emissiveMap:F.emissiveMap, emissive:F.emissiveMap?'#ff3b30':undefined}) on the K.head mesh.
//  K.eye({set, r, iris, glow}) -> Mesh eyeball (painted iris, glossy); place at K.head geometry.userData.eyes[i]
//  K.free(root, S, R, ...) disposes a kit model: all geometries under root, non-shared materials, then each owner's
//      dispose() (material set, rig incl. skeleton + cloth meshes, ghosts). Use it in the model's dispose().
// ---- secondary motion -------------------------------------------------------------------------------------------
//  K.wind                      {x,y,z,str,gust} shared wind (from -X to +X, slightly to camera)
//  K.cloth({anchor, parent, cols, rows, seg, pins:[[x,y,z]..] (anchor-local), dir:[x,y,z], rest(c,r,out), width,
//      taper, gravity, damp, iters, stiff, bend, wind, colliders:[{obj, r, a:[x,y,z], b:[x,y,z]}], material, snap})
//      -> C with C.mesh (ribbon when cols==1, grid sheet when cols>=2), C.update(dt, fresh), C.reset(), C.point(i,out),
//      C.dispose(). Verlet, fixed-ish substeps, dt-stable, dt 0 freezes, zero allocation per update.
//  K.chain(o)                  = K.cloth with cols 1 (hair, scarf, tassel, ribbon)
// ---- rig + animation --------------------------------------------------------------------------------------------
//  const R=K.rig({height:70, heads:7.5, shoulders:1, hips:1, legs:1, arms:1})
//      R.root (Group, feet at y=0, faces +Z), R.j.<name> (THREE.Bone): hips spine chest neck head clavL armL foreL handL
//      clavR armR foreR handR thighL shinL footL thighR shinR footR   (L = character's left = +X)
//      R.len.<name> segment lengths, R.attach(name, obj, [x,y,z]), R.skin(geometry, material, {bones:[names], power})
//      -> SkinnedMesh weighted to the nearest bone segments (robes/skirts deform with the legs),
//      R.colliders (body capsules for cloth), R.cloth(o) (cloth with R.colliders default, updated by R.update),
//      R.animate(mode, t, dt, {weapon, attack, speed, lean, k}) modes idle|run|dash|attack|victory|defeat; weapons
//      sword|fan|staff|daggers|heavy|polearm|palm|none. R.update(dt) (matrices + cloth), R.set(name,x,y,z) /
//      R.add(name,x,y,z) to tweak joints after animate, R.hipsOff (Vector3 added to hips rest), R.dispose().
//  K.makeGhost(root, {color, opacity, additive, cloth}) -> {g, mat, sync(), dispose()}  single-material copy (shares
//      geometry: free with ghost.dispose(), NEVER r3Dispose(ghost.g)); K.syncGhost(ghost) copies the pose.
// ---- colour helpers ---------------------------------------------------------------------------------------------
//  K.shade(hex, k) lighten (k>0) / darken (k<0) in HSL -> '#rrggbb';  K.mix(hexA, hexB, t) -> '#rrggbb'
//
// ==== WAVE 7 — fidelity kit for traditional wuxia characters (K.version 2). Everything above still works unchanged. ====
// Fixes: K.lathe now orients any profile outward (top-to-bottom profiles used to render inside-out; o.orient:false
//   keeps the raw order); cloth/chain RIBBONS (cols 1) write normals matching their winding (scarves no longer pale).
// ---- materials (all lit presets accept opts.wrap 0..1 = soft wrap lighting, opts.scatter = wrap tint colour) ----
//  'skin'   now matte + wrap .5 with a warm scatter tint (subsurface-like); opts.wrap:0 restores the old look.
//  'matte'  matte/raw silk: broad soft sheen, no gloss (robes).   'linen'  coarse plant-fibre weave, fully matte.
//  'jade'   waxy nephrite: wrap .85 + green scatter, faint self light, soft clearcoat.   'lacquer' opts.satin:true = soft.
//  opts.dye: desaturate the albedo 15% (or dye:0..1 amount).  K.set({style:'wuxia', lod}) = neutral warm rim #fff1dc
//  at strength .2, power 3.2 (EXPANSION-HEROES §5.8). Ink: no K.outline on 'hi'; 'run' K.outline(root,S,'#2a2420',.35).
// ---- heads ----
//  K.headKit({set, lod, sex:'m'|'f', age 0..1, build 0..1, skin, iris, brow (colour), lip, blush, browThick, beard,
//      stubble 0..1, beardColor, mark, mask, eyeGlow (rival), eyes:'mesh'|'paint' (default mesh on 'hi', paint else),
//      lidColor, wrap, seed, + any K.headParams override}) -> {group, head, eyes, lids, geo, anchors, tex}
//      group origin = base of skull, face +Z, crown at anchors.P.h (~9.3 m / 8.9 f). Add group to the head bone.
//      Draw calls: 1 (paint) or 3 (mesh: head, eyeballs, lids+lash line). Tris hi ~16k, run ~2k, lo ~0.8k.
//  K.head2(o) -> BufferGeometry: sculpted ovoid skull, brow ridge, eye sockets, nose bridge/tip/wings, lips, chin,
//      cheekbones, jaw by sex/age/build, ears (o.ears:false to omit); dense grid only on the face.
//      geometry.userData: P (params), eyes [[x,y,z]x2] (eyeball centres), eyeN, eyeR, ears, nose, mouth, chin, brow,
//      crown, neck {y,z,r}, surf(a, fy, out[3], normal[3]?) -> point on the skin at angle a (0 = front, + = character's
//      left) and height fy (0 chin .. 1 crown) — use it to root hair, place crowns, beards, masks, earrings.
//  K.headParams(o) -> P: {w,h,d,jaw,chin,nose,nw,brow,cheek,lips,hollow,square,eyeA,eyeY,eyeR,tilt,open} from sex/
//      age/build (m 7.0 x 8.75 x 8.0, f 6.5 x 8.4 x 7.6); override any key in o. Design-doc aliases: browH (= ridge,
//      brow-ridge strength; o.brow is the brow COLOUR), eyeTilt (= tilt), noseW (= nw), lipFull (= lips).
//  K.faceTex2(o) -> {map, emissiveMap|null} painted for head2 uv (u = .5 + a/2pi, v = fy): mottled skin, blush,
//      socket shading, fine-stroke brows (sword brows m / willow brows f), soft lips, stubble/beard shadow, age lines
//      (age > .45), mark|marks (forehead), scar (true|colour: left-cheek scar), beardShadow (= stubble), mask (lower
//      face); eyes:'paint' paints calm almond eyes.   K.eyeTex2(iris, glow).
// ---- hands ----
//  K.hand({side:'L'|'R', pose, len (default 7), female, lod, wrist}) -> geometry (attach to the rig hand bone: wrist at
//      the origin, fingers -Y, palm toward the body, thumb +Z). Separate 3-phalanx fingers + thumb + thenar pad.
//      pose: 'open' 'relaxed' 'fist' 'grip' 'sword' (jianjue sword fingers) 'fan' 'palm'|'palmSalute' 'pinch' 'claw'
//      or {f,sp,th} (K.handPoses). gripR (with pose 'grip'): handle radius the fingers wrap (staff ~.9, jian ~.5).
//      userData: grip {p, axis, r?} (weapon handle line in hand space), tips [thumb..little], palm.
// ---- smooth bodies (rest-pose lofts, skinned across joints: no cylinder gaps) ----
//  K.limb(R, {chain:['armL','foreL','handL'], r:[r per joint] | [[t,r]..], bulge:[[t,amp,width]], sx, sz, pre, post,
//      segs, sides, material, bones, power:4, caps, lod}) -> SkinnedMesh. Legs: ['thighL','shinL','footL'];
//      neck: ['chest','neck','head'] with post to tuck into the head.
//  K.loft(points, ring(t, theta, i, out) -> [a, b, c?], {cols, ref, capA, capB, phase}) generic ring loft (frame per
//      ring: U = tangent x ref(+Z), V = U x tangent; a vertical path going down has U = -X, V = +Z).
//  K.band(path, normals, width, thick, {shift, taper}) flat trim band lying on a surface (collars, hems, straps).
//  K.roundBox(w,h,d,r,segs) rounded box with analytic normals.  K.flipX(geo) mirror keeping faces outward.
//  K.rest(R, fn) runs fn with the rig in rest pose at the origin;  K.restPos(R, joint) -> rest world Vector3.
// ---- hanfu garments (skinned to the rig; rebuild per model instance) ----
//  K.robe(R, {material, hem (y/H, default ankle), folds, depth, layer (units outward, stack an outer robe over an
//      inner one), shoulders, chest, waist, flare, lap (lapel step), tie (y), collar (material), collarW (/H),
//      inner (material: inner-robe collar line), rows, cols, repeatU/V, lod}) -> {body, collar, inner, shape, surf,
//      edge}. Crossed collar (jiaoling), RIGHT-OVER-LEFT (the 'y' read from the front); sets R.robe.
//  K.robeShape(R, o) -> {rx(y), rz(y), zc(y), neck, chest, hips, knee, ank, tie} body section used by robe/sash.
//  K.sleeve(R, {side, material, r0, cuff, drop (pouch depth /H), post, folds, sides, lod}) -> SkinnedMesh: wide
//      hanging sleeve (guangxiu) from the shoulder past the wrist, pouch on the arm's local -Z (hangs when raised).
//  K.sash(R, {material, tailMat, knotMat, y, w (/H), thick, knot, knotAng, tails 0..2, tailLen, tailW, lod})
//      -> {band, knot, tails:[cloth]} waist sash on R.robe (or o.rx/o.rz) with a bow knot and verlet tails.
//  K.pendant(R, {anchor, at, len (/H), cordW, cordMat, obj, rows}) -> {cord, obj}: verlet cord with a rigid ornament
//      following its end (updated by R.update via R.follow).  K.jadeDisc(r, hole, thick, seg) (bi disc hanging from
//      y=0)  K.tassel(len, r, n) (knot cap + strand cards).  R.follow: [fn(dt)] run by R.update after the cloth.
// ---- hair ----
//  K.hairCap(head2geo, {thick, line:'high'|'mid'|'low'|fn(a)->fy, peak, grooves, depth, repeat, lod}) scalp shell,
//      thin at the hairline, combed grooves, uv v from the hairline up (use S.mat('hair')).
//  K.hairFlow(head2geo, {count, len, w, spread, from, gravity, curl, taper, segs, seed, lod}) static long loose strand
//      cards down the back (attach to the head; S.mat('hair',{cards:true})).
//  K.hairSheet(R, {cols, rows, len, y, r, arc, z, anchor:'head', material}) dynamic hair curtain (cloth sheet).
//  K.topknot({r, h, style:'knot'|'bun', twist, grooves, segs})  K.crown({r, h, sx, sz}) (guan, use side:'double')
//  K.hairpin({len, r, head:'bead'|'cloud'|'flower'|'plain'}) rod along +X, ornament at -X. All base at y=0.
//
// ==== WAVE 8 — faces (K.version 3). Art direction + per-character settings: mistcheck/r3/w8/FACES.md ====
// The head is now a smooth stylised head with every feature PAINTED into one cached texture (clean guofeng look):
// no eyeballs, no sockets, no brow ridge; shading normals are eased towards the featureless base and an ellipsoid so
// light falls softly; skin uses its own soft-lit material. Existing K.headKit callers get all of this unchanged.
// ---- skin material ----
//  S.mat('skin', {color, map, emissiveMap, emissive, glow, vc, side, shadow:'#e2b8b0' (shadow-tone multiplier), wrap .45,
//      edge .6, expo 2, tint .3 (how much of the stage's light colour the skin takes), rim (number|false), offset})
//      soft ramp from a warm shadow tone to the plain albedo, NOT tone-mapped (the colour you give is the colour you see
//      in full light), never darker than the shadow tone, never grey. Keeps the set's fade / flash / rim.
//      classic:true = the wave-7 physical skin.  K.skinTones = {porcelain, fair, light, warm, tan, bronze, deep}.
// ---- K.headKit(o) -> {group, head, geo, anchors, tex, eyes:null, lids:null, blinkMesh, setEyes(mode), hairline(a),
//      matOpts}   (style:'classic' = the wave-7 sculpted head with mesh eyes, unchanged) ----
//  as before:  set, lod, sex:'m'|'f', age 0..1, build 0..1, skin, iris, brow (colour), lip, blush, browThick, stubble,
//      beardColor, mark, mask, scar, eyeGlow, seed, w h d jaw chin nose noseW cheek lipFull square eyeA eyeY open eyeTilt.
//  new:  eye:'almond'|'phoenix'|'round'|'narrow'|'peach'|'sharp' (default f almond / m sharp), eyeSize, irisSize, wing,
//      lash, lashes (0 = none), lid (lash colour);  browStyle:'willow'|'sword'|'straight'|'thick'|'arched'|'soft',
//      browUp, browTilt;  expr:'calm'|'gentle'|'stern'|'smirk'|'grin'|'serene'|'fierce';  lipA (lip colour strength),
//      mouthW;  makeup:'none'|'soft'|'rose'|'red'|'plum'|'smoke'|'#hex';  blushK;  mark + markStyle:'petal'|'plum'|
//      'flame'|'dot'|'moon';  scar:true|'brow'|'cheek'|'chin'|'#hex';  mole:'L'|'R';  beard:'mustache'|'goatee'|'full'
//      (painted; true = stubble .7);  scale (whole head);  eyeY / browY / noseY / mouthY (feature heights, fy);
//      hair:'#hex' paints the scalp, a soft hairline with fine hairs and sideburns under the 3D hair;
//      hairline:'round'|'peak'|'square'|'high'|'low'|fn(a)->fy, hairlineY (shift), sideburns 0..1,
//      fringe:'curtain'|'whiskers'|'wispy'|'full'|'side'|'sideR'|'none' (flat under-fringe; K.fringe builds the locks);
//      neck:true|{r, len, lean, flare, shade} merges a slim rigid neck into the head mesh (same material, no extra
//      draw call; drop or shorten the hero's own neck limb);  shadow (skin shadow tone);  blink:false;  eyesClosed.
//  Blink: blinkMesh is a 2-patch lid mesh showing closed eyes cut from the same canvas; it is visible ~110 ms every
//      3.4-5.8 s, driven by the head mesh's onBeforeRender (no caller code, no upload, no material change).
//      HK.setEyes('closed'|'open'|'auto').  If you bake HK.geo into your own mesh the blink is simply absent.
//  Draw calls: 1 (+1 only while the eyes are closed). Tris: hi ~11k, run ~2.3k, lo ~0.9k (neck included).
//  Face texture (drawn once per option set, cached): hi 2048x1024 (quality high) / 1024x512, run 1024x512, lo 512x256.
//  K.faceTex3(o) -> {map, emissiveMap, lid, rect, eye}   K.eyeShapes / K.browStyles / K.expressions (tables, add yours)
// ---- front hair (geometry in head space; merge into the hero's hair mesh, material S.mat('hair')) ----
//  K.hairCap(HK.geo, {..}) with no `line` now follows the head's painted hairline (inset .014).
//  K.fringe(HK.geo, {style (default: the head's fringe option), lod, len, w, lift, seed})   locks over the forehead
//  K.sideLocks(HK.geo, {len:5, w:.62, a:1.13, fy, n:1, curl:.3, drift:[x,z], side:'L'|'R', lod})  long locks before the ears
//  K.templeHair(HK.geo, {n, w, lod})   short locks swept from the hairline corner back over the temple
//  K.sideburns(HK.geo, {len:1, w:.6, a:1.3, lod})   3D sideburns (the painted ones: headKit `sideburns`)
//  K.hairLock(HK.geo, {pts:[[a, fy, lift]..], hang, drift:[x,z], curl, w0, w1, thick, belly, taper, segs, sides})  one
//      lock: control points on the skin (a = angle, 0 front, + = character's left; fy 0 chin .. 1 crown; lift = units
//      off the skin), then `hang` units of free fall.   K.lock(path, normals, {w0, w1, thick, sides})  raw lock.
//  K.hairline(P, o) -> fn(a)->fy.   Budget for all front hair together: hi <= 900 tris, run <= 300, lo <= 60.
//  K.neck(R, {sex, r, material, lod, post})  slim SKINNED neck (chest-neck-head) for heroes that keep a limb neck.

const r3rOk=!!(window.THREE&&typeof r3Art==='object')

// ---------- quality / lod ----------
function r3rQ(){return (typeof r3Gfx==='object'&&r3Gfx.quality)||'high'}
function r3rTexSize(lod){
 const q=r3rQ();let n=q==='low'?256:q==='medium'?512:1024
 if(lod==='lo')n>>=1
 return Math.max(128,n)
}
const r3rLods={
 hi:{tex:1,seg:1.5,plates:1,strands:1,chain:1,cloth:1,skin:true,ink:true},
 run:{tex:1,seg:1,plates:.6,strands:.5,chain:.75,cloth:.7,skin:true,ink:true},
 lo:{tex:.5,seg:.6,plates:.35,strands:.25,chain:.5,cloth:.5,skin:false,ink:true}
}
function r3rLod(l){return r3rLods[l]||r3rLods.run}
function r3rSeg(n,l){return Math.max(3,Math.round(n*r3rLod(l).seg))}
function r3rLodSwitch(levels){
 const g=new THREE.Group(),v=new THREE.Vector3()
 for(const L of levels){g.add(L.obj);L.obj.visible=false}
 if(levels[0])levels[0].obj.visible=true
 return {g,levels,update(cam){
  g.getWorldPosition(v);const d=v.distanceTo(cam.position)
  let pick=levels.length-1
  for(let i=0;i<levels.length;i++)if(d<levels[i].dist){pick=i;break}
  for(let i=0;i<levels.length;i++)levels[i].obj.visible=i===pick
 }}
}

// ---------- colour helpers ----------
const r3rC1=r3rOk?new THREE.Color():null,r3rC2=r3rOk?new THREE.Color():null,r3rHSL={h:0,s:0,l:0}
function r3rShade(hex,k){
 r3rC1.set(hex).getHSL(r3rHSL)
 const l=k>0?r3rHSL.l+(1-r3rHSL.l)*k:r3rHSL.l*(1+k)
 r3rC1.setHSL(r3rHSL.h,r3rHSL.s,Math.max(0,Math.min(1,l)))
 return '#'+r3rC1.getHexString()
}
function r3rMix(a,b,t){r3rC1.set(a);r3rC2.set(b);r3rC1.lerp(r3rC2,t);return '#'+r3rC1.getHexString()}
function r3rRgb(hex){r3rC1.set(hex);r3rC1.convertLinearToSRGB();return [r3rC1.r*255,r3rC1.g*255,r3rC1.b*255]}

// ---------- seeded random + tileable noise ----------
function r3rRng(seed){
 let s=((seed||1)*2654435761)>>>0||1
 return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}
}
function r3rNoise(N,cells,rnd,out,amp){
 const L=new Float32Array(cells*cells)
 for(let i=0;i<L.length;i++)L[i]=rnd()
 const k=cells/N
 for(let y=0;y<N;y++){
  const fy=y*k,y0=fy|0,ty=fy-y0,sy=ty*ty*(3-2*ty),r0=(y0%cells)*cells,r1=((y0+1)%cells)*cells
  for(let x=0;x<N;x++){
   const fx=x*k,x0=fx|0,tx=fx-x0,sx=tx*tx*(3-2*tx),c0=x0%cells,c1=(x0+1)%cells
   const a=L[r0+c0],b=L[r0+c1],c=L[r1+c0],d=L[r1+c1],top=a+(b-a)*sx
   out[y*N+x]+=(top+((c+(d-c)*sx)-top)*sy)*amp
  }
 }
 return out
}
function r3rFbm(N,base,oct,rnd){
 const out=new Float32Array(N*N);let amp=1,tot=0
 for(let o=0;o<oct;o++){r3rNoise(N,Math.min(N,base<<o),rnd,out,amp);tot+=amp;amp*=.5}
 for(let i=0;i<out.length;i++)out[i]/=tot
 return out
}
function r3rCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h||w;return c}
function r3rCanvasTex(cv,srgb){
 const t=new THREE.CanvasTexture(cv)
 t.wrapS=t.wrapT=THREE.RepeatWrapping
 if(srgb)t.encoding=THREE.sRGBEncoding
 t.anisotropy=8
 return t
}
// Height (0..1, tileable) -> tangent-space normal map canvas (Sobel-like central differences, wraps at the edges).
function r3rNormalFromHeight(h,N,strength,M){
 M=M||N
 const cv=r3rCanvas(N,M),g=cv.getContext('2d'),img=g.createImageData(N,M),d=img.data,s=strength*N/256
 for(let y=0;y<M;y++){
  const yu=((y-1+M)%M)*N,yd=((y+1)%M)*N,yc=y*N
  for(let x=0;x<N;x++){
   const xl=(x-1+N)%N,xr=(x+1)%N
   // 3x3 Sobel
   const tl=h[yu+xl],tc=h[yu+x],tr=h[yu+xr],ml=h[yc+xl],mr=h[yc+xr],bl=h[yd+xl],bc=h[yd+x],br=h[yd+xr]
   const nx=((tl+2*ml+bl)-(tr+2*mr+br))*s*.25,ny=((bl+2*bc+br)-(tl+2*tc+tr))*s*.25
   const il=1/Math.sqrt(nx*nx+ny*ny+1),i=(yc+x)*4
   d[i]=(nx*il*.5+.5)*255;d[i+1]=(ny*il*.5+.5)*255;d[i+2]=(il*.5+.5)*255;d[i+3]=255
  }
 }
 g.putImageData(img,0,0)
 return cv
}
// Roughness (G) + metalness (B) packed canvas from per-pixel functions of the pattern.
function r3rRoughCanvas(N,M,fn){
 const cv=r3rCanvas(N,M),g=cv.getContext('2d'),img=g.createImageData(N,M),d=img.data,o=[0,0]
 for(let i=0,n=N*M;i<n;i++){fn(i,o);d[i*4]=255;d[i*4+1]=o[0]*255;d[i*4+2]=o[1]*255;d[i*4+3]=255}
 g.putImageData(img,0,0)
 return cv
}
function r3rGreyCanvas(N,M,fn,alpha){
 const cv=r3rCanvas(N,M),g=cv.getContext('2d'),img=g.createImageData(N,M),d=img.data
 for(let i=0,n=N*M;i<n;i++){const v=fn(i)*255;d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=alpha?alpha(i)*255:255}
 g.putImageData(img,0,0)
 return cv
}
// Coloured map: mix of up to 3 colours by two masks, modulated by a shade term.
function r3rColorCanvas(N,M,c0,c1,c2,m1,m2,shade){
 const a=r3rRgb(c0),b=r3rRgb(c1||c0),c=r3rRgb(c2||c1||c0)
 const cv=r3rCanvas(N,M),g=cv.getContext('2d'),img=g.createImageData(N,M),d=img.data
 for(let i=0,n=N*M;i<n;i++){
  const t1=m1?m1[i]:0,t2=m2?m2[i]:0,s=shade?shade(i):1
  for(let k=0;k<3;k++){let v=a[k]+(b[k]-a[k])*t1;v+=(c[k]-v)*t2;d[i*4+k]=Math.min(255,v*s)}
  d[i*4+3]=255
 }
 g.putImageData(img,0,0)
 return cv
}
// Draws with the 2D API into a grey mask and reads it back as Float32 0..1.
function r3rMask(N,M,draw){
 const cv=r3rCanvas(N,M),g=cv.getContext('2d',{willReadFrequently:true})
 g.fillStyle='#000';g.fillRect(0,0,N,M);g.fillStyle=g.strokeStyle='#fff';g.lineCap=g.lineJoin='round'
 draw(g,N,M)
 const d=g.getImageData(0,0,N,M).data,out=new Float32Array(N*M)
 for(let i=0;i<out.length;i++)out[i]=d[i*4]/255
 return out
}
function r3rBlur(a,N,M,r){
 // separable box blur (wrapping), r px
 const t=new Float32Array(a.length),w=1/(2*r+1)
 for(let y=0;y<M;y++){let s=0;const o=y*N;for(let k=-r;k<=r;k++)s+=a[o+((k+N)%N)]
  for(let x=0;x<N;x++){t[o+x]=s*w;s+=a[o+((x+r+1)%N)]-a[o+((x-r+N)%N)]}}
 for(let x=0;x<N;x++){let s=0;for(let k=-r;k<=r;k++)s+=t[((k+M)%M)*N+x]
  for(let y=0;y<M;y++){a[y*N+x]=s*w;s+=t[((y+r+1)%M)*N+x]-t[((y-r+M)%M)*N+x]}}
 return a
}

// ---------- motif drawing (tileable: each motif is drawn at its lattice point and wrapped copies) ----------
function r3rTile(g,N,M,cells,rows,fn,rnd){
 for(let r=0;r<rows;r++)for(let c=0;c<cells;c++){
  const x=(c+(r%2)*.5)*N/cells,y=(r+.5)*M/rows,s=N/cells,j=rnd()
  for(const ox of [-N,0,N])for(const oy of [-M,0,M]){g.save();g.translate(x+ox,y+oy);fn(g,s,j,r,c);g.restore()}
 }
}
function r3rCloud(g,s){ // xiangyun auspicious cloud: three spiral curls on a tail
 g.lineWidth=s*.07
 const curl=(x,y,r,dir)=>{g.beginPath();for(let a=0;a<=Math.PI*3.2;a+=.25){const rr=r*(1-a/(Math.PI*3.6));g.lineTo(x+Math.cos(a*dir)*rr,y+Math.sin(a*dir)*rr)}g.stroke()}
 curl(0,0,s*.2,1);curl(-s*.24,s*.06,s*.13,-1);curl(s*.22,s*.07,s*.12,1)
 g.beginPath();g.moveTo(-s*.37,s*.1);g.quadraticCurveTo(-s*.1,s*.26,s*.34,s*.12);g.stroke()
 g.beginPath();g.moveTo(s*.3,s*.16);g.quadraticCurveTo(s*.45,s*.3,s*.2,s*.38);g.stroke()
}
function r3rWave(g,s){ // haishui: stacked arcs
 g.lineWidth=s*.045
 for(let k=0;k<4;k++){g.beginPath();g.arc(0,s*.2,s*(.44-k*.1),Math.PI,0);g.stroke()}
 g.beginPath();g.arc(s*.12,-s*.18,s*.06,0,Math.PI*1.6);g.stroke()
}
function r3rFlame(g,s){
 g.lineWidth=s*.06
 for(const k of [-1,0,1]){g.beginPath();g.moveTo(k*s*.16,s*.35);g.bezierCurveTo(k*s*.3-s*.15,s*.05,k*s*.1+s*.15,-s*.1,k*s*.12,-s*(.4-Math.abs(k)*.1));g.stroke()}
 g.beginPath();g.arc(0,s*.25,s*.12,0,Math.PI*2);g.stroke()
}
function r3rCrane(g,s,j){
 g.rotate((j-.5)*.6);g.lineWidth=s*.05
 g.beginPath();g.ellipse(0,0,s*.16,s*.07,0,0,Math.PI*2);g.fill()
 g.beginPath();g.moveTo(-s*.05,-s*.02);g.quadraticCurveTo(-s*.2,-s*.35,-s*.42,-s*.2);g.quadraticCurveTo(-s*.25,-s*.12,-s*.08,0);g.fill()
 g.beginPath();g.moveTo(s*.05,-s*.02);g.quadraticCurveTo(s*.2,-s*.36,s*.4,-s*.28);g.quadraticCurveTo(s*.22,-s*.1,s*.08,0);g.fill()
 g.beginPath();g.moveTo(s*.14,0);g.quadraticCurveTo(s*.3,s*.02,s*.32,-s*.12);g.stroke()
 g.beginPath();g.moveTo(-s*.14,s*.02);g.lineTo(-s*.32,s*.14);g.moveTo(-s*.12,s*.04);g.lineTo(-s*.28,s*.2);g.stroke()
}
function r3rMoon(g,s){
 g.beginPath();g.arc(0,0,s*.22,0,Math.PI*2);g.fill()
 g.globalCompositeOperation='destination-out';g.beginPath();g.arc(s*.09,-s*.05,s*.19,0,Math.PI*2);g.fill()
 g.globalCompositeOperation='source-over';g.lineWidth=s*.03
 for(let k=0;k<5;k++){const a=k/5*Math.PI*2;g.beginPath();g.arc(Math.cos(a)*s*.36,Math.sin(a)*s*.36,s*.025,0,Math.PI*2);g.fill()}
}
function r3rFret(g,s){ // 回 key-fret square spiral
 g.lineWidth=s*.07;g.lineCap='square';g.beginPath()
 const p=[[-.4,.4],[-.4,-.4],[.4,-.4],[.4,.25],[-.22,.25],[-.22,-.22],[.22,-.22],[.22,.08],[-.05,.08]]
 p.forEach((q,i)=>i?g.lineTo(q[0]*s,q[1]*s):g.moveTo(q[0]*s,q[1]*s));g.stroke();g.lineCap='round'
}
const r3rMotifs={clouds:r3rCloud,waves:r3rWave,flames:r3rFlame,cranes:r3rCrane,moon:r3rMoon,fret:r3rFret}

// ---------- texture library ----------
const r3rTexCache=new Map(),r3rPatCache=new Map()
function r3rWeave(N,M,period,twill,rnd){ // woven thread height field
 const h=new Float32Array(N*M),p=Math.max(2,period),jit=new Float32Array(512)
 for(let i=0;i<512;i++)jit[i]=rnd()
 for(let y=0;y<M;y++){const v=y/p,cv=Math.floor(v),fv=v-cv
  for(let x=0;x<N;x++){const u=x/p,cu=Math.floor(u),fu=u-cu
   const over=((cu+cv*twill)&3)<2
   const e=over?Math.sin(Math.PI*fv):Math.sin(Math.PI*fu)
   const j=over?jit[(cv*7)&511]:jit[(cu*13)&511]
   h[y*N+x]=.35+.5*e*(.8+.2*j)+.15*(over?1:0)
  }}
 return h
}
function r3rPattern(kind,o,N,M){
 const key=kind+'|'+(o.motif||'')+'|'+(o.finish||'')+'|'+N+'|'+(o.seed||1)
 let P=r3rPatCache.get(key);if(P)return P
 const rnd=r3rRng((o.seed||1)*7+kind.length*131),per=Math.max(3,Math.round(N/(o.threads||110)))
 P={N,M}
 if(kind==='silk'||kind==='cloth'){
  const h=r3rWeave(N,M,kind==='silk'?per:Math.round(per*1.6),kind==='silk'?1:0,rnd)
  const n=r3rFbm(N,8,3,rnd)
  for(let i=0;i<h.length;i++)h[i]=h[i]*.8+n[i]*.2
  P.h=h;P.shade=i=>.84+.16*h[i];P.rough=kind==='silk'?(i=>.38+.25*(1-h[i])):(i=>.75+.2*(1-h[i]))
 }else if(kind==='brocade'){
  const mot=r3rMotifs[o.motif||'clouds']||r3rCloud,cells=o.cells||3
  const m=r3rMask(N,M,(g,W,H)=>r3rTile(g,W,H,cells,Math.max(1,Math.round(cells*H/W)),mot,rnd))
  const w=r3rWeave(N,M,per,1,rnd),sm=r3rBlur(Float32Array.from(m),N,M,Math.max(1,N>>8))
  P.m1=m;P.h=new Float32Array(N*M);for(let i=0;i<P.h.length;i++)P.h[i]=w[i]*.35+sm[i]*.65
  P.shade=i=>.82+.18*w[i];P.rough=(i,out)=>{out[0]=.62-.3*m[i];out[1]=m[i]*.55}
 }else if(kind==='border'){
  // embroidery strip: gold edge bands + fret/cloud motif in satin stitch; N x N/4
  const mot=r3rMotifs[o.motif||'fret']||r3rFret
  const edge=r3rMask(N,M,(g,W,H)=>{g.fillRect(0,H*.04,W,H*.1);g.fillRect(0,H*.86,W,H*.1)})
  const m=r3rMask(N,M,(g,W,H)=>{const n=Math.round(W/H*1.25);for(let c=0;c<n;c++)for(const ox of [-W,0,W]){g.save();g.translate((c+.5)*W/n+ox,H*.5);mot(g,H*.62,rnd());g.restore()}})
  const st=new Float32Array(N*M) // satin stitch direction lines
  for(let y=0;y<M;y++)for(let x=0;x<N;x++)st[y*N+x]=.5+.5*Math.sin((x+y*.6)*Math.PI*2/Math.max(2,per*.6))
  P.m1=m;P.m2=edge;P.h=new Float32Array(N*M)
  const sm=r3rBlur(Float32Array.from(m),N,M,1),se=r3rBlur(Float32Array.from(edge),N,M,1)
  for(let i=0;i<P.h.length;i++)P.h[i]=Math.max(sm[i],se[i])*(.75+.25*st[i])
  P.shade=i=>.8+.2*st[i];P.rough=(i,out)=>{const k=Math.max(m[i],edge[i]);out[0]=.7-.35*k;out[1]=edge[i]*.6}
 }else if(kind==='leather'){
  const n=r3rFbm(N,16,4,rnd),c=r3rFbm(N,48,2,rnd)
  const h=new Float32Array(N*M)
  for(let i=0;i<h.length;i++){const cr=1-Math.min(1,Math.abs(c[i]-.5)*9);h[i]=n[i]*.7-cr*.35+.3}
  P.h=h;P.shade=i=>.72+.36*h[i];P.rough=i=>.55+.35*(1-h[i])
 }else if(kind==='metal'){
  const fin=o.finish||'polished'
  const br=new Float32Array(N*M);r3rNoise(N,N>>1,rnd,br,1) // brushed micro streaks
  for(let y=0;y<M;y++){let s=0;for(let x=0;x<N;x++){s=s*.9+br[y*N+x]*.1;br[y*N+x]=s}}
  let m=null
  if(fin==='hammered'){
   m=r3rMask(N,M,(g,W,H)=>{g.fillStyle='#808080';g.fillRect(0,0,W,H)
    const k=Math.round(W*H/1400)
    for(let i=0;i<k;i++){const x=rnd()*W,y=rnd()*H,r=W*(.012+rnd()*.02)
     for(const ox of [-W,0,W])for(const oy of [-H,0,H]){if(x+ox<-r||x+ox>W+r||y+oy<-r||y+oy>H+r)continue;const gr=g.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,r)
      gr.addColorStop(0,'rgba(0,0,0,.5)');gr.addColorStop(.7,'rgba(60,60,60,.2)');gr.addColorStop(1,'rgba(160,160,160,0)');g.fillStyle=gr;g.fillRect(x+ox-r,y+oy-r,2*r,2*r)}}})
  }else if(fin==='engraved'){
   const grooves=r3rMask(N,M,(g,W,H)=>{g.lineWidth=W/180;g.strokeRect(W*.03,H*.03,W*.94,H*.94);r3rTile(g,W,H,2,2,(gg,s,j)=>{gg.rotate(j*6.28);r3rCloud(gg,s*.9)},rnd)})
   m=new Float32Array(N*M);for(let i=0;i<m.length;i++)m[i]=1-grooves[i]
   P.m1=grooves
  }
  const h=new Float32Array(N*M)
  for(let i=0;i<h.length;i++)h[i]=(m?m[i]*.85:.5)+br[i]*.15
  P.h=h
  P.shade=P.m1?(i=>1-P.m1[i]*.55):(i=>.9+.1*h[i])
  P.rough=P.m1?((i,out)=>{out[0]=.28+.4*P.m1[i]+.1*br[i];out[1]=1-P.m1[i]*.6}):((i,out)=>{out[0]=(fin==='hammered'?.3:.22)+.2*br[i]+(m?(1-m[i])*.15:0);out[1]=1})
 }else if(kind==='plate'||kind==='lamellar'){
  // one lamella (plate) or a staggered sheet of them; raised dome, bevelled edge, lacing holes + cord
  const rows=kind==='plate'?1:(o.rows||6),cols=kind==='plate'?1:(o.cols||8)
  const body=r3rMask(N,M,(g,W,H)=>{
   const pw=W/cols,ph=H/rows
   for(let r=0;r<rows;r++)for(let c=-1;c<=cols;c++){
    const x=(c+(r%2&&kind!=='plate'?.5:0))*pw,y=r*ph,inset=pw*.06
    const gr=g.createLinearGradient(x,0,x+pw,0);gr.addColorStop(0,'#666');gr.addColorStop(.5,'#fff');gr.addColorStop(1,'#666')
    g.fillStyle=gr;g.beginPath();const rr=pw*.35
    g.moveTo(x+inset,y+inset);g.lineTo(x+pw-inset,y+inset);g.lineTo(x+pw-inset,y+ph-rr);g.quadraticCurveTo(x+pw-inset,y+ph-inset,x+pw/2,y+ph-inset)
    g.quadraticCurveTo(x+inset,y+ph-inset,x+inset,y+ph-rr);g.closePath();g.fill()
   }})
  const lace=r3rMask(N,M,(g,W,H)=>{const pw=W/cols,ph=H/rows;g.lineWidth=pw*.035
   for(let r=0;r<rows;r++)for(let c=-1;c<=cols;c++){const x=(c+(r%2&&kind!=='plate'?.5:0))*pw,y=r*ph
    for(const hx of [.32,.68])for(const hy of [.12,.3]){g.beginPath();g.arc(x+pw*hx,y+ph*hy,pw*.03,0,6.283);g.fill()}
    g.beginPath();g.moveTo(x+pw*.32,y+ph*.12);g.lineTo(x+pw*.32,y+ph*.3);g.moveTo(x+pw*.68,y+ph*.12);g.lineTo(x+pw*.68,y+ph*.3);g.moveTo(x+pw*.32,y+ph*.21);g.lineTo(x+pw*.68,y+ph*.21);g.stroke()}})
  const sm=r3rBlur(Float32Array.from(body),N,M,Math.max(1,N>>7)),n=r3rFbm(N,12,3,rnd)
  P.m1=lace;P.h=new Float32Array(N*M)
  for(let i=0;i<P.h.length;i++)P.h[i]=sm[i]*.8+lace[i]*.25+n[i]*.05
  P.shade=i=>(.45+.55*sm[i])*(.92+.08*n[i]);P.rough=(i,out)=>{out[0]=.3+.25*(1-sm[i])+.4*lace[i]+.1*n[i];out[1]=lace[i]>.5?0:.0}
 }else if(kind==='hair'){
  const h=new Float32Array(N*M),col=new Float32Array(N),len=new Float32Array(N)
  for(let x=0;x<N;x++){col[x]=0;len[x]=0}
  const cn=new Float32Array(N);r3rNoise(N,N>>1,rnd,cn,.6);r3rNoise(N,N>>3,rnd,cn,.4)
  for(let x=0;x<N;x++){col[x]=cn[x];len[x]=.75+.25*rnd()}
  for(let y=0;y<M;y++)for(let x=0;x<N;x++){const xx=(x+Math.round(Math.sin(y/M*6.28*2+x*.01)*N*.004)+N)%N;h[y*N+x]=.25+.75*col[xx]}
  P.h=h;P.shade=i=>.55+.45*h[i];P.rough=i=>.3+.25*(1-h[i])
  P.alpha=i=>{const x=i%N,y=(i/N)|0,t=y/M;const e=len[x];return t<e-.12?1:t>e?0:(e-t)/.12}
 }else if(kind==='skin'){
  const n=r3rFbm(N,32,3,rnd);P.h=n;P.shade=i=>.95+.05*n[i];P.rough=i=>.48+.12*n[i]
 }else if(kind==='lacquer'){
  // red/black lacquer with gold line work (cloud scroll border) for armour pieces / scabbards
  const m=r3rMask(N,M,(g,W,H)=>{g.lineWidth=W/120;g.strokeRect(W*.05,H*.05,W*.9,H*.9);g.lineWidth=W/200;g.strokeRect(W*.09,H*.09,W*.82,H*.82)
   if(o.finish==='gold')r3rTile(g,W,H,2,2,(gg,s)=>r3rCloud(gg,s*.8),rnd)})
  const n=r3rFbm(N,8,3,rnd)
  P.m1=m;P.h=new Float32Array(N*M);for(let i=0;i<P.h.length;i++)P.h[i]=m[i]*.4+n[i]*.05
  P.shade=i=>.94+.06*n[i];P.rough=(i,out)=>{out[0]=.3+.2*m[i];out[1]=m[i]*.8}
 }else{P.h=new Float32Array(N*M).fill(.5);P.shade=()=>1;P.rough=i=>.6}
 r3rPatCache.set(key,P)
 return P
}
// texture size per kind as a fraction of K.texSize(): tiling detail maps are small, motif sheets large
const r3rTexK={brocade:1,border:1,lacquer:.5,lamellar:.5,plate:.25,silk:.5,cloth:.5,leather:.5,metal:.5,hair:.5,skin:.25}
const r3rNormK={silk:.6,cloth:.8,brocade:1.4,border:1.6,leather:1.2,metal:1,plate:2.2,lamellar:2.2,hair:.8,skin:.25,lacquer:.6}
function r3rTex(kind,o={}){
 const N=o.size||Math.max(64,Math.round(r3rTexSize(o.lod)*(r3rTexK[kind]||.5)/(o.small?2:1)))
 const M=kind==='border'?N>>2:N
 const coloured=kind==='brocade'||kind==='border'||kind==='plate'||kind==='lamellar'||kind==='lacquer'
 const key=kind+'|'+(o.motif||'')+'|'+(o.finish||'')+'|'+N+'|'+(o.seed||1)+'|'+(coloured?(o.color||'')+(o.color2||'')+(o.color3||''):'')
 let T=r3rTexCache.get(key);if(T)return T
 const P=r3rPattern(kind,o,N,M)
 const base=r3rTexCache.get('n|'+kind+'|'+(o.motif||'')+'|'+(o.finish||'')+'|'+N+'|'+(o.seed||1))
 let normalMap,roughnessMap
 if(base){normalMap=base.normalMap;roughnessMap=base.roughnessMap}
 else{
  normalMap=r3rCanvasTex(r3rNormalFromHeight(P.h,N,r3rNormK[kind]||1,M),false)
  roughnessMap=r3rCanvasTex(r3rRoughCanvas(N,M,P.rough.length>1?P.rough:((i,out)=>{out[0]=P.rough(i);out[1]=0})),false)
  r3rTexCache.set('n|'+kind+'|'+(o.motif||'')+'|'+(o.finish||'')+'|'+N+'|'+(o.seed||1),{normalMap,roughnessMap})
 }
 let map
 if(coloured){
  const c0=o.color||(kind==='plate'||kind==='lamellar'?'#2a2622':kind==='lacquer'?'#7a1f1a':'#3a2a4a')
  const c1=o.color2||'#c9a14a',c2=o.color3||o.color2||'#e0c27a'
  map=r3rCanvasTex(r3rColorCanvas(N,M,c0,c1,c2,P.m1,P.m2,P.shade),true)
 }else map=r3rCanvasTex(r3rGreyCanvas(N,M,P.shade,kind==='hair'&&o.cards?P.alpha:null),true)
 T={map,normalMap,roughnessMap,N,M}
 r3rTexCache.set(key,T)
 return T
}
function r3rRepeat(T,rep){
 if(!rep||rep===1)return T
 const ru=Array.isArray(rep)?rep[0]:rep,rv=Array.isArray(rep)?rep[1]:rep,key='rep|'+T.map.uuid+'|'+ru+'|'+rv
 let R=r3rTexCache.get(key);if(R)return R
 R={N:T.N,M:T.M}
 for(const k of ['map','normalMap','roughnessMap']){const t=T[k].clone();t.repeat.set(ru,rv);t.needsUpdate=true;R[k]=t}
 r3rTexCache.set(key,R)
 return R
}

// ---------- environment ----------
let r3rEnvT=null
const r3rEnvPM=new WeakMap()
function r3rEnvTex(){
 if(r3rEnvT)return r3rEnvT
 const W=512,H=256,cv=r3rCanvas(W,H),g=cv.getContext('2d')
 const gr=g.createLinearGradient(0,0,0,H)
 gr.addColorStop(0,'#6f8a9a');gr.addColorStop(.3,'#a9bcbc');gr.addColorStop(.47,'#efe0c0');gr.addColorStop(.5,'#cdbb9a')
 gr.addColorStop(.53,'#4a443c');gr.addColorStop(.75,'#2a2622');gr.addColorStop(1,'#181614')
 g.fillStyle=gr;g.fillRect(0,0,W,H)
 const blob=(x,y,rx,ry,col,a)=>{for(const ox of [-W,0,W]){const r=g.createRadialGradient(x+ox,y,0,x+ox,y,rx);r.addColorStop(0,col);r.addColorStop(.45,col.replace('1)',a+')'));r.addColorStop(1,col.replace('1)','0)'))
  g.save();g.translate(x+ox,y);g.scale(1,ry/rx);g.translate(-x-ox,-y);g.fillStyle=r;g.fillRect(x+ox-rx,y-rx,2*rx,2*rx);g.restore()}}
 blob(W*.62,H*.22,70,40,'rgba(255,246,224,1)',.55)   // warm key softbox (upper front)
 blob(W*.12,H*.3,55,26,'rgba(200,226,255,1)',.45)    // cool rim softbox behind
 blob(W*.88,H*.36,90,18,'rgba(255,214,170,1)',.25)   // low warm bounce strip
 g.fillStyle='rgba(255,255,255,.06)';for(let i=0;i<6;i++)g.fillRect(i*W/6,H*.38,W/14,H*.06)
 const t=new THREE.CanvasTexture(cv)
 t.mapping=THREE.EquirectangularReflectionMapping
 t.encoding=THREE.sRGBEncoding
 r3rEnvT=t
 return t
}
function r3rEnvFor(renderer){
 let rt=r3rEnvPM.get(renderer)
 if(!rt){const pm=new THREE.PMREMGenerator(renderer);rt=pm.fromEquirectangular(r3rEnvTex());pm.dispose();r3rEnvPM.set(renderer,rt)}
 return rt.texture
}

// ---------- materials ----------
let r3rSetN=0
function r3rMatKey(o){
 let s=''
 for(const k of Object.keys(o).sort()){const v=o[k];s+=k+':'+(v&&v.isTexture?v.uuid:v&&v.isColor?v.getHexString():Array.isArray(v)?v.join(','):v)+';'}
 return s
}
// Shader patch shared by every kit material: dithered fade, rim light (lit presets), flash mix.
const r3rFadeGLSL='\n if(r3rFade<0.999){ float r3rN=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(r3rN>=r3rFade) discard; }\n'
function r3rPatch(m,S,rimK,wrap,sss){
 const rim=rimK>0&&!m.isMeshBasicMaterial,wr=wrap>0&&!!m.isMeshStandardMaterial
 const wu={value:wrap||0},su={value:new THREE.Color(sss||'#ffffff')}
 m.userData.r3rWrap=wu;m.userData.r3rSss=su
 const ku={value:rimK}
 m.userData.r3rRimK=ku
 m.onBeforeCompile=sh=>{
  const u=S.u
  sh.uniforms.r3rFlash=u.flash;sh.uniforms.r3rFlashC=u.flashC;sh.uniforms.r3rFade=u.fade
  let f=sh.fragmentShader
  let head='uniform float r3rFlash;\nuniform vec3 r3rFlashC;\nuniform float r3rFade;\n'
  if(rim){sh.uniforms.r3rRimC=u.rimC;sh.uniforms.r3rRimP=u.rimP;sh.uniforms.r3rRimS=u.rimS;sh.uniforms.r3rRimK=ku
   head+='uniform vec3 r3rRimC;\nuniform float r3rRimP;\nuniform float r3rRimS;\nuniform float r3rRimK;\n'
   f=f.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{ vec3 r3rV=normalize(vViewPosition); float r3rR=pow(1.0-clamp(dot(normal,r3rV),0.0,1.0),r3rRimP);\n totalEmissiveRadiance+=r3rRimC*(r3rR*r3rRimS*r3rRimK*(0.6+0.4*clamp(normal.y,0.0,1.0))); }')}
  // soft wrap lighting (subsurface-like): diffuse wraps past the terminator, per channel (r3rSss tints the wrap)
  if(wr){sh.uniforms.r3rWrap=wu;sh.uniforms.r3rSss=su
   f=f.replace('#include <lights_physical_pars_fragment>','uniform float r3rWrap;\nuniform vec3 r3rSss;\n'+THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
    '{ float r3rNL=dot( geometry.normal, directLight.direction ); vec3 r3rW=r3rWrap*r3rSss; vec3 r3rD=clamp((vec3(r3rNL)+r3rW)/(1.0+r3rW),0.0,1.0); reflectedLight.directDiffuse += r3rD*directLight.color*BRDF_Lambert( material.diffuseColor ); }'))}
  f=f.replace('void main() {',head+'void main() {'+r3rFadeGLSL)
  f=f.replace('#include <dithering_fragment>','#include <dithering_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(r3rFlashC,1.0)).rgb,r3rFlash);')
  sh.fragmentShader=f
 }
 m.customProgramCacheKey=()=>'r3r'+(rim?'R':'')+(wr?'W':'')
 return m
}
function r3rSet(o={}){
 if(o.style==='wuxia')o=Object.assign({rim:'#fff1dc',rimStrength:.2,rimPower:3.2},o)
 const S={id:++r3rSetN,mats:new Map(),
  u:{flash:{value:0},flashC:{value:new THREE.Color('#ffffff')},fade:{value:1},
   rimC:{value:new THREE.Color(o.rim||'#cfe6ff')},rimP:{value:o.rimPower||2.5},rimS:{value:o.rimStrength!=null?o.rimStrength:o.lod==='hi'?.55:.9}}}
 S.mat=(preset,opts)=>r3rMat(preset,opts||{},S)
 S.ink=(color,thick)=>r3rInkMat(S,color||'#101c21',thick==null?.6:thick)
 S.ghost=(color,op)=>r3rMat('ghost',{color:color||'#ffffff',opacity:op==null?.5:op},S)
 S.flash=(f,col)=>{S.u.flash.value=f||0;if(col)S.u.flashC.value.set(col);else if(f>0)S.u.flashC.value.setRGB(1,1,1)}
 S.fade=a=>{S.u.fade.value=a==null?1:a}
 S.rim=(col,str,pow)=>{if(col)S.u.rimC.value.set(col);if(str!=null)S.u.rimS.value=str;if(pow!=null)S.u.rimP.value=pow}
 S.dispose=()=>{for(const m of S.mats.values())m.dispose();S.mats.clear()}
 return S
}
function r3rInkMat(S,color,thick){
 const key='ink|'+color+'|'+thick
 let m=S.mats.get(key);if(m)return m
 m=new THREE.MeshBasicMaterial({color:new THREE.Color(color),side:THREE.BackSide})
 const th={value:thick}
 m.userData.r3rInk=th
 m.onBeforeCompile=sh=>{
  sh.uniforms.r3rInkT=th;sh.uniforms.r3rFade=S.u.fade
  sh.vertexShader=sh.vertexShader.replace('void main() {','uniform float r3rInkT;\nvoid main() {')
   .replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=normalize(objectNormal)*r3rInkT;')
  sh.fragmentShader=sh.fragmentShader.replace('void main() {','uniform float r3rFade;\nvoid main() {'+r3rFadeGLSL)
 }
 m.customProgramCacheKey=()=>'r3rInk'
 S.mats.set(key,m)
 return m
}
function r3rMat(preset,o,S){
 if(preset==='skin'&&!o.classic){const k3='skin3|'+r3rMatKey(o);return S.mats.get(k3)||r3rSkinMat(k3,o,S)}   // wave 8: soft skin
 const key=preset+'|'+r3rMatKey(o)
 let m=S.mats.get(key);if(m)return m
 const lod=o.lod,useTex=o.tex!==false&&!(lod==='lo'&&o.tex!=='force'),env=r3rEnvTex()
 const col=new THREE.Color(o.color||'#808080'),rep=o.repeat||1
 if(o.dye){col.getHSL(r3rHSL);col.setHSL(r3rHSL.h,r3rHSL.s*(typeof o.dye==='number'?1-o.dye:.85),r3rHSL.l)}
 const side=o.side==='double'?THREE.DoubleSide:o.side==='back'?THREE.BackSide:THREE.FrontSide
 const ns=o.normal==null?1:o.normal
 const common={color:col,side,flatShading:!!o.flat,vertexColors:!!o.vc,envMap:env}
 const T=(kind,extra)=>useTex?r3rRepeat(r3rTex(kind,Object.assign({lod},extra||{})),rep):null
 let rimK=o.rim===false?0:typeof o.rim==='number'?o.rim:1,wrapK=o.wrap||0,sssC=o.scatter||'#ffffff'
 switch(preset){
  case 'silk':{
   const t=T('silk')
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:o.rough==null?(t?1:.5):o.rough,metalness:0,sheen:o.sheenK==null?.75:o.sheenK,
    sheenColor:new THREE.Color(o.sheen||r3rShade(o.color||'#808080',.22)),sheenRoughness:.38,envMapIntensity:o.env==null?.55:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.5*ns,.5*ns);m.roughnessMap=t.roughnessMap;if(o.rough==null)m.roughness=1.15}
   break}
  case 'cloth':{
   const t=T('cloth')
   m=new THREE.MeshStandardMaterial(Object.assign(common,{roughness:o.rough==null?1:o.rough,metalness:0,envMapIntensity:o.env==null?.35:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.7*ns,.7*ns);m.roughnessMap=t.roughnessMap}
   break}
  case 'brocade':{
   const t=T('brocade',{motif:o.motif||'clouds',color:o.color||'#3a2a4a',color2:o.color2||'#c9a14a',color3:o.color3,cells:o.cells})
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{color:new THREE.Color(t?'#ffffff':o.color||'#808080'),roughness:1,metalness:t?1:0,
    sheen:.8,sheenColor:new THREE.Color(o.sheen||r3rShade(o.color2||'#c9a14a',.2)),sheenRoughness:.4,envMapIntensity:o.env==null?.7:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.8*ns,.8*ns);m.roughnessMap=t.roughnessMap;m.metalnessMap=t.roughnessMap}
   break}
  case 'border':{
   const t=T('border',{motif:o.motif||'fret',color:o.color||'#2a1a2a',color2:o.color2||'#d8b25a',color3:o.color3})
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{color:new THREE.Color(t?'#ffffff':o.color||'#808080'),roughness:1,metalness:t?1:0,
    sheen:.6,sheenColor:new THREE.Color(o.color2||'#d8b25a'),sheenRoughness:.4,envMapIntensity:o.env==null?.8:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(ns,ns);m.roughnessMap=t.roughnessMap;m.metalnessMap=t.roughnessMap}
   break}
  case 'lacquer':{
   const t=o.finish&&o.finish!=='plain'||o.color2?T('lacquer',{finish:o.finish||'line',color:o.color||'#7a1f1a',color2:o.color2||'#c9a14a'}):null
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{color:new THREE.Color(t?'#ffffff':o.color||'#7a1f1a'),roughness:o.rough==null?.38:o.rough,metalness:t?1:0,
    clearcoat:o.satin?.5:1,clearcoatRoughness:o.satin?.3:.07,envMapIntensity:o.env==null?(o.satin?.6:.9):o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.4*ns,.4*ns);m.roughnessMap=t.roughnessMap;m.metalnessMap=t.roughnessMap;m.roughness=1}
   break}
  case 'metal':{
   const t=T('metal',{finish:o.finish||'polished'})
   m=new THREE.MeshStandardMaterial(Object.assign(common,{roughness:o.rough==null?1:o.rough,metalness:o.metal==null?1:o.metal,envMapIntensity:o.env==null?1.1:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.6*ns,.6*ns);m.roughnessMap=t.roughnessMap;m.metalnessMap=t.roughnessMap}
   else if(o.rough==null)m.roughness=.32
   break}
  case 'leather':{
   const t=T('leather')
   m=new THREE.MeshStandardMaterial(Object.assign(common,{roughness:o.rough==null?1:o.rough,metalness:0,envMapIntensity:o.env==null?.4:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.8*ns,.8*ns);m.roughnessMap=t.roughnessMap}else if(o.rough==null)m.roughness=.7
   break}
  case 'skin':{
   // wave 7: soft wrap lighting with a red-tinted scatter (o.wrap 0 = the old look), matte, low sheen
   const t=T('skin')
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:o.rough==null?(t?1.12:.58):o.rough,metalness:0,sheen:o.sheenK||0,
    sheenColor:new THREE.Color(o.sheen||'#ffc6a8'),sheenRoughness:.7,envMapIntensity:o.env==null?.35:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.3*ns,.3*ns);m.roughnessMap=t.roughnessMap}
   m.emissive=new THREE.Color(o.sss||'#5a1e10');m.emissiveIntensity=o.wrap===0?.12:.05
   if(typeof o.rim!=='number'&&o.rim!==false)rimK=.6
   wrapK=o.wrap==null?.45:o.wrap;sssC=o.scatter||'#ffcab8'
   break}
  case 'linen':{ // coarse plant-fibre weave, fully matte
   const t=T('cloth')
   m=new THREE.MeshStandardMaterial(Object.assign(common,{roughness:o.rough==null?1:o.rough,metalness:0,envMapIntensity:o.env==null?.25:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.95*ns,.95*ns);m.roughnessMap=t.roughnessMap}
   wrapK=o.wrap==null?.3:o.wrap
   break}
  case 'matte':{ // matte (raw / brushed) silk: soft broad sheen, no gloss
   const t=T('silk')
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:o.rough==null?(t?1.2:.75):o.rough,metalness:0,sheen:o.sheenK==null?.4:o.sheenK,
    sheenColor:new THREE.Color(o.sheen||r3rShade(o.color||'#808080',.15)),sheenRoughness:.62,envMapIntensity:o.env==null?.3:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.45*ns,.45*ns);m.roughnessMap=t.roughnessMap}
   wrapK=o.wrap==null?.3:o.wrap
   break}
  case 'jade':{ // nephrite: waxy, translucent-looking (wrap + green scatter + faint self light), soft clearcoat
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:o.rough==null?.38:o.rough,metalness:0,clearcoat:.45,clearcoatRoughness:.3,
    sheen:.3,sheenColor:new THREE.Color(r3rShade(o.color||'#9fc9a8',.3)),sheenRoughness:.5,envMapIntensity:o.env==null?.7:o.env,
    emissive:new THREE.Color(o.emissive||o.color||'#9fc9a8'),emissiveIntensity:o.glow==null?.07:o.glow}))
   wrapK=o.wrap==null?.85:o.wrap;sssC=o.scatter||'#c8ffd8'
   break}
  case 'hair':{
   const t=T('hair',{cards:!!o.cards})
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:o.rough==null?1:o.rough,metalness:0,sheen:.9,
    sheenColor:new THREE.Color(o.sheen||r3rShade(o.color||'#1a1614',.35)),sheenRoughness:.35,envMapIntensity:o.env==null?.6:o.env,
    side:o.side==='front'?THREE.FrontSide:THREE.DoubleSide}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.6*ns,.6*ns);m.roughnessMap=t.roughnessMap}else if(o.rough==null)m.roughness=.42
   if(o.cards&&t){m.alphaTest=.45}
   break}
  case 'gem':
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:o.rough==null?.12:o.rough,metalness:0,clearcoat:1,clearcoatRoughness:.04,
    emissive:new THREE.Color(o.emissive||o.color||'#81ffe1'),emissiveIntensity:o.glow==null?.35:o.glow,envMapIntensity:o.env==null?1.2:o.env}))
   break
  case 'glow':
   m=new THREE.MeshStandardMaterial(Object.assign(common,{roughness:.5,metalness:0,emissive:new THREE.Color(o.emissive||o.color||'#ffaa55'),
    emissiveIntensity:o.glow==null?1.6:o.glow,envMap:null}))
   rimK=0
   break
  case 'eye':
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:.15,metalness:0,clearcoat:1,clearcoatRoughness:.02,
    emissive:new THREE.Color(o.emissive||'#000000'),emissiveIntensity:o.glow==null?1:o.glow,envMapIntensity:1}))
   rimK=0
   break
  case 'ghost':
   m=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:o.opacity==null?.5:o.opacity,depthWrite:false,fog:false,
    blending:o.additive===false?THREE.NormalBlending:THREE.AdditiveBlending,side})
   rimK=0
   break
  default:
   m=new THREE.MeshStandardMaterial(Object.assign(common,{roughness:o.rough==null?.7:o.rough,metalness:o.metal||0,envMapIntensity:o.env==null?.5:o.env}))
 }
 if(o.emissive&&m.emissive&&preset!=='gem'&&preset!=='glow'&&preset!=='eye'){m.emissive.set(o.emissive);m.emissiveIntensity=o.glow==null?1:o.glow}
 for(const k of ['map','normalMap','roughnessMap','metalnessMap','alphaMap','emissiveMap'])if(o[k]&&o[k].isTexture&&k in m)m[k]=o[k]
 if(o.transparent){m.transparent=true;m.opacity=o.opacity==null?1:o.opacity;m.depthWrite=o.depthWrite!==false}
 m.name='r3r:'+preset
 if(preset!=='ghost')r3rPatch(m,S,rimK,wrapK,sssC)
 S.mats.set(key,m)
 // the shared set's materials outlive any model: keep them out of r3Dispose's reach
 if(S===r3rShared&&typeof r3MatCache==='object')r3MatCache.set('r3r|'+key,m)
 return m
}
const r3rShared=r3rOk?r3rSet({}):null

// ---------- geometry builders ----------
const r3rV1=r3rOk?new THREE.Vector3():null,r3rV2=r3rOk?new THREE.Vector3():null,r3rV3=r3rOk?new THREE.Vector3():null
const r3rV4=r3rOk?new THREE.Vector3():null,r3rM1=r3rOk?new THREE.Matrix4():null,r3rM3=r3rOk?new THREE.Matrix3():null
const r3rQ1=r3rOk?new THREE.Quaternion():null,r3rE1=r3rOk?new THREE.Euler():null
function r3rLathe(profile,segs=16,o={}){
 let pts=profile.map(p=>new THREE.Vector2(Math.max(0,p[0]),p[1]))
 // LatheGeometry faces outward only for a bottom-to-top profile: orient by the signed swept area (sum r*dy) so
 // top-to-bottom profiles no longer render inside-out (black / see-through). v is flipped back to the caller's order.
 let area=0;for(let i=1;i<pts.length;i++)area+=(pts[i].x+pts[i-1].x)*(pts[i].y-pts[i-1].y)
 const flip=area<0&&o.orient!==false;if(flip)pts=pts.reverse()
 const g=new THREE.LatheGeometry(pts,segs,o.phi0||0,o.phiLen||Math.PI*2)
 if(flip){const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))}
 if(o.sx||o.sz)g.scale(o.sx||1,1,o.sz||1)
 return g
}
function r3rVec(p){return p.isVector3?p.clone():new THREE.Vector3(p[0],p[1],p[2])}
function r3rSweep(points,o={}){
 const P=points.map(r3rVec)
 const curve=P.length>2?new THREE.CatmullRomCurve3(P,!!o.closed,'centripetal'):new THREE.LineCurve3(P[0],P[1])
 const n=o.segs||Math.max(4,(P.length-1)*6)
 let prof=o.shape
 if(!prof){
  if(o.width){const w=o.width/2,t=(o.thick||o.width*.15)/2;prof=[[w,-t],[w,t],[-w,t],[-w,-t]]}
  else{const s=o.sides||8;prof=[];for(let i=0;i<s;i++){const a=i/s*Math.PI*2;prof.push([Math.cos(a),Math.sin(a)])}}
 }
 const rad=typeof o.radius==='function'?o.radius:(()=>o.radius==null?1:o.radius)
 const sxf=o.scaleX||null,syf=o.scaleY||null
 const fr=curve.computeFrenetFrames(n,!!o.closed),m=prof.length
 const pos=[],uv=[],idx=[]
 for(let i=0;i<=n;i++){
  const t=i/n,p=curve.getPointAt(t),N=fr.normals[i],B=fr.binormals[i],s=rad(t),tw=(o.twist||0)*t
  const kx=sxf?sxf(t):1,ky=syf?syf(t):1,ct=Math.cos(tw),st=Math.sin(tw)
  for(let j=0;j<=m;j++){
   const q=prof[j%m],px=(q[0]*ct-q[1]*st)*s*kx,py=(q[0]*st+q[1]*ct)*s*ky
   pos.push(p.x+N.x*px+B.x*py,p.y+N.y*px+B.y*py,p.z+N.z*px+B.z*py)
   uv.push(j/m,t)
  }
 }
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=i*(m+1)+j,b=a+m+1;idx.push(a,b,a+1,b,b+1,a+1)}
 if(o.caps!==false&&!o.closed){
  for(const end of [0,n]){
   const c=pos.length/3,p=curve.getPointAt(end/n)
   pos.push(p.x,p.y,p.z);uv.push(.5,end/n)
   for(let j=0;j<m;j++){const a=end*(m+1)+j;end?idx.push(c,a,a+1):idx.push(c,a+1,a)}
  }
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
function r3rTube(points,radius,o={}){return r3rSweep(points,Object.assign({radius},o))}
function r3rStrap(points,width,thick,o={}){return r3rSweep(points,Object.assign({width,thick:thick||width*.12},o))}
// Lamellar plate rows around +Y (front +Z), hanging down from y=0. Plates overlap like scales; uv 0..1 per plate.
function r3rPlates(o={}){
 const rows=o.rows||5,cols=o.cols||24,rTop=o.rTop==null?10:o.rTop,rBot=o.rBot==null?rTop*1.15:o.rBot,h=o.h||20
 const a0=o.a0==null?-Math.PI:o.a0,a1=o.a1==null?Math.PI:o.a1,full=Math.abs(a1-a0)>=Math.PI*2-1e-3
 const t=o.t||Math.max(.15,rTop*.03),rowH=h/rows,ph=o.ph||rowH*1.45
 const span=a1-a0,nC=full?cols:Math.max(1,Math.round(cols*Math.abs(span)/(Math.PI*2))),da=span/(full?nC:nC)
 const detail=o.detail==null?1:o.detail
 const base=detail?new THREE.BoxGeometry(1,1,1,2,3,1):new THREE.BoxGeometry(1,1,1)
 if(detail){ // dome the outer face and round the bottom corners
  const p=base.attributes.position
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   if(z>0)p.setZ(i,z+(o.bulge==null?.6:o.bulge)*(1-4*x*x)*(1-4*y*y)*.5)
   if(y<0)p.setX(i,x*(1-.25*(-y*2)**2))}
  base.computeVertexNormals()
 }
 const flare=Math.atan2(rBot-rTop,h)+(o.tilt||.12),list=[]
 for(let r=0;r<rows;r++){
  const v=rows>1?r/(rows-1):0,R=rTop+(rBot-rTop)*v,y=-r*rowH-ph/2
  const pw=o.pw?o.pw:Math.abs(da)*R*1.18
  const odd=r%2===1,count=full?nC:(odd?nC+1:nC)
  for(let c=0;c<count;c++){
   const a=a0+(full?c+(odd?.5:0):c+(odd?0:.5))*da
   r3rE1.set(-flare,a,0,'YXZ');r3rQ1.setFromEuler(r3rE1)
   r3rV1.set(Math.sin(a)*R*(o.sx||1),y,Math.cos(a)*R*(o.sz||1));r3rV2.set(pw,ph,t)
   list.push([base,new THREE.Matrix4().compose(r3rV1,r3rQ1,r3rV2)])
  }
 }
 const g=r3rMerge(list)
 base.dispose()
 return g
}
// Folded cloth panel (tabard, apron, sleeve, cape): top edge at y=0, hangs to -h; folds deepen toward the hem.
function r3rPanel(o={}){
 const w=o.w||20,h=o.h||30,sw=o.sw||12,sh=o.sh||10,folds=o.folds==null?3:o.folds,dep=o.depth==null?1.2:o.depth
 const g=new THREE.PlaneGeometry(w,h,sw,sh);g.translate(0,-h/2,0)
 const p=g.attributes.position
 for(let i=0;i<p.count;i++){
  let x=p.getX(i),y=p.getY(i),z=0
  const u=x/w+.5,v=-y/h
  x*=1+(o.flare||0)*v
  z+=Math.sin(u*folds*Math.PI*2+(o.phase||0))*dep*(.25+.75*v)
  if(o.jag)y-=o.jag*h*(.5+.5*Math.cos(u*(o.jagN||3)*Math.PI*2))*v**4
  if(o.radius){const R=o.radius,a=x/R;x=Math.sin(a)*(R+z);z=Math.cos(a)*(R+z)-R}
  p.setXYZ(i,x,y,z)
 }
 g.computeVertexNormals()
 return g
}
// Pleated cone (skirt / robe hem / sleeve): top ring at y=0 radius rTop, bottom at -h radius rBot; front = +Z.
function r3rSkirt(o={}){
 const rTop=o.rTop||8,rBot=o.rBot||14,h=o.h||25,segs=o.segs||32,rows=o.rows||8,folds=o.folds==null?10:o.folds,dep=o.depth==null?.8:o.depth
 const open=o.open||0,a0=open/2,a1=Math.PI*2-open/2,bell=o.bell||1
 const pos=[],uv=[],idx=[]
 for(let r=0;r<=rows;r++){
  const v=r/rows
  for(let s=0;s<=segs;s++){
   const u=s/segs,a=a0+(a1-a0)*u
   const R=rTop+(rBot-rTop)*Math.pow(v,bell)+Math.sin(a*folds)*dep*v
   const y=-v*h-(o.jag?o.jag*h*(.5+.5*Math.cos(a*(o.jagN||3)))*v**4:0)
   pos.push(Math.sin(a)*R*(o.sx||1),y,Math.cos(a)*R*(o.sz||1));uv.push(u,1-v)
  }
 }
 for(let r=0;r<rows;r++)for(let s=0;s<segs;s++){const a=r*(segs+1)+s,b=a+segs+1;idx.push(a,b,a+1,b,b+1,a+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 if(!open){ // weld the seam normals
  const nr=g.attributes.normal
  for(let r=0;r<=rows;r++){const a=r*(segs+1),b=a+segs
   r3rV1.fromBufferAttribute(nr,a).add(r3rV2.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,r3rV1.x,r3rV1.y,r3rV1.z);nr.setXYZ(b,r3rV1.x,r3rV1.y,r3rV1.z)}
 }
 return g
}
// Hair strands as tapered cards that droop under gravity; cards face away from `center` (head centre).
function r3rStrands(o={}){
 const segs=o.segs||5,grav=o.gravity==null?.35:o.gravity,curl=o.curl||0,taper=o.taper==null?.15:o.taper
 const ctr=o.center?r3rVec(o.center):new THREE.Vector3()
 const pos=[],uv=[],idx=[],p=new THREE.Vector3(),d=new THREE.Vector3(),out=new THREE.Vector3(),side=new THREE.Vector3()
 for(const s of o.roots||[]){
  p.set(s.p[0],s.p[1],s.p[2]);d.set(s.d?s.d[0]:0,s.d?s.d[1]:-1,s.d?s.d[2]:0).normalize()
  const len=s.len||10,w=s.w||1.5,base=pos.length/3,step=len/segs
  for(let i=0;i<=segs;i++){
   const t=i/segs
   out.copy(p).sub(ctr);if(out.lengthSq()<1e-6)out.set(0,0,1);out.normalize()
   side.crossVectors(d,out);if(side.lengthSq()<1e-6)side.set(1,0,0);side.normalize()
   const ww=w*(1-(1-taper)*t)*.5
   pos.push(p.x-side.x*ww,p.y-side.y*ww,p.z-side.z*ww,p.x+side.x*ww,p.y+side.y*ww,p.z+side.z*ww)
   uv.push(0,1-t,1,1-t)
   if(i<segs){
    const a=base+i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)
    p.addScaledVector(d,step)
    d.y-=grav*step/len*2;if(curl)d.applyAxisAngle(out,curl*step/len)
    d.normalize()
   }
  }
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
// Sculpted head: a deformed sphere with jaw, chin, cheekbones, brow ridge, nose and eye sockets. Face toward +Z,
// base of skull/jaw at y=0, crown at y=h. Smooth normals (use flat:false materials for skin).
function r3rHead(o={}){
 const w=o.w||7,h=o.h||9.3,d=o.d||8,seg=o.seg||28
 // phiStart -PI/2 puts the uv seam at the back: u = angle around Y (front u=.5), v = height -> K.faceTex space
 const g=new THREE.SphereGeometry(.5,seg,Math.round(seg*.8),-Math.PI/2)
 const p=g.attributes.position,uvA=g.attributes.uv,jaw=o.jaw==null?.72:o.jaw,chin=o.chin==null?1:o.chin,cheek=o.cheek==null?1:o.cheek
 const brow=o.brow==null?1:o.brow,nose=o.nose==null?1:o.nose,sq=o.square==null?2.5:o.square,lips=o.lips==null?1:o.lips
 const G=(v,c,s)=>Math.exp(-((v-c)*(v-c))/(2*s*s)),band=(v,a,b,c,e)=>r3rSS(a,b,v)*(1-r3rSS(c,e,v))
 const faceZ=x=>.5*(1-.6*(x/.5)*(x/.5))
 for(let i=0;i<p.count;i++){
  let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const fy=y+.5 // 0 chin .. 1 crown
  uvA.setY(i,fy)
  // squarer horizontal section (broad face, flatter sides) - superellipse
  const r=Math.hypot(x,z)
  if(r>1e-6){const ca=Math.abs(z/r),sa=Math.abs(x/r),k=Math.pow(Math.pow(ca,sq)+Math.pow(sa,sq),-1/sq)/Math.pow(2,.5-1/sq);const kk=1+(k-1)*.75;x*=kk;z*=kk}
  // vertical face plane from brow to chin
  if(z>0){const fm=band(fy,.02,.16,.66,.8),fz=faceZ(Math.max(-.5,Math.min(.5,x)));if(fz>z)z+=(fz-z)*fm*.9}
  // jaw taper toward the chin, cranium stays round; pull the back of the lower head in (neck)
  if(fy<.52){const t=fy/.52;x*=jaw+(1-jaw)*Math.pow(t,1.3)}
  if(z<0&&fy<.5)z*=.5+.5*r3rSS(0,.5,fy)
  if(fy<.12&&z>0)y+=.03*(1-fy/.12)
  const front=r3rSS(.05,.32,z),ax=Math.abs(x)
  // brow ridge, eye sockets, cheekbones, temples
  z+=.035*brow*front*G(fy,.635,.03)*G(x,0,.2)
  z-=.045*front*G(fy,.545,.035)*G(ax,.165,.06)
  x+=Math.sign(x)*.03*cheek*G(fy,.44,.06)*G(ax,.3,.07)*front;z+=.02*cheek*G(fy,.44,.05)*G(ax,.27,.06)
  x-=Math.sign(x)*.02*G(fy,.66,.07)*G(ax,.46,.06)
  // nose: ridge from the brow down to the tip, wings beside the tip
  const nx=G(x,0,.05+.035*r3rSS(.5,.36,fy))
  z+=.125*nose*front*nx*r3rSS(.6,.37,fy)*(1-r3rSS(.36,.31,fy))*(.45+.55*r3rSS(.58,.4,fy))
  z+=.035*nose*front*G(fy,.35,.025)*G(ax,.06,.025)
  // philtrum, lips, mouth line, chin
  z+=.025*lips*front*G(fy,.275,.02)*G(x,0,.07)
  z+=.022*lips*front*G(fy,.215,.018)*G(x,0,.06)
  z-=.018*front*G(fy,.245,.008)*G(x,0,.08)
  z+=.05*chin*front*G(fy,.1,.05)*G(x,0,.11)
  p.setXYZ(i,x*w,fy*h,z*d)
 }
 g.computeVertexNormals()
 {const nr=g.attributes.normal,cols=seg+1 // weld the back seam normals
  for(let r=0;r<nr.count/cols;r++){const a=r*cols,b=a+seg;r3rV1.fromBufferAttribute(nr,a).add(r3rV2.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,r3rV1.x,r3rV1.y,r3rV1.z);nr.setXYZ(b,r3rV1.x,r3rV1.y,r3rV1.z)}}
 // eye anchors (centre of each eyeball) and suggested eyeball radius for K.eye
 const ez=(faceZ(.165)-.045-.02)*d,er=.085*w
 g.userData.eyes=[[.165*w,.545*h,ez-er*.2],[-.165*w,.545*h,ez-er*.2]];g.userData.eyeR=er
 return g
}
// Face canvas for K.head (uv: u = angle around Y with the seam at the back, front at u=.5; v = original height 0..1).
// Paints skin shading, blush, almond eyes (white, iris, pupil, catch-light, upper lid with flicked tail), brows, lips.
// o: skin, shade, blush, iris, lip, lip2, brow ('#1a1210'), lid, female, eyeGlow (colour: irises also go to
// emissiveMap), stubble (0..1), mask (colour: lower face covered, Gu Feng), mark (colour: forehead mark), size.
// -> {map, emissiveMap|null}. Cached by opts.
function r3rFaceTex(o={}){
 const key='face|'+r3rMatKey(o)+'|'+r3rTexSize(o.lod)
 let T=r3rTexCache.get(key);if(T)return T
 const H=o.size||Math.max(128,r3rTexSize(o.lod)>>1),W=H*2,cv=r3rCanvas(W,H),g=cv.getContext('2d')
 const skin=o.skin||'#d9ad82',shade=o.shade||r3rShade(skin,-.25),blush=o.blush||'#d98f78',jaw=o.jaw==null?.72:o.jaw
 // normalised head coords (x -.5...5 of the head width, fy 0 chin..1 crown) -> canvas px
 const toPx=(x,fy)=>{const js=fy<.52?jaw+(1-jaw)*Math.pow(fy/.52,1.3):1,x0=Math.max(-.49,Math.min(.49,x/(js*.96))),y0=fy-.5
  const rr=Math.sqrt(Math.max(1e-4,.25-y0*y0)),z0=Math.sqrt(Math.max(1e-4,rr*rr-Math.min(rr*rr,x0*x0)))
  return [(.5+Math.atan2(x0,z0)/(Math.PI*2))*W,(1-fy)*H]}
 const poly=(pts,close)=>{g.beginPath();pts.forEach((q,i)=>{const p=toPx(q[0],q[1]);i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])});if(close)g.closePath()}
 const ell=(cx,cy,rx,ry,n=20)=>{const pts=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2;pts.push([cx+Math.cos(a)*rx,cy+Math.sin(a)*ry])}poly(pts,true)}
 const soft=(cx,cy,r,col,a)=>{const p=toPx(cx,cy),R=r*W*.34,gr=g.createRadialGradient(p[0],p[1],0,p[0],p[1],R);r3rC1.set(col)
  const c=r3rRgb(col).map(Math.round).join(',');gr.addColorStop(0,'rgba('+c+','+a+')');gr.addColorStop(1,'rgba('+c+',0)');g.fillStyle=gr;g.fillRect(p[0]-R,p[1]-R,2*R,2*R)}
 g.fillStyle=skin;g.fillRect(0,0,W,H)
 // form shading baked lightly: under the jaw, eye sockets, hairline; warm blush on cheeks/nose/ears
 const gr=g.createLinearGradient(0,H,0,0);gr.addColorStop(0,shade);gr.addColorStop(.12,skin);gr.addColorStop(.86,skin);gr.addColorStop(1,shade)
 g.globalAlpha=.6;g.fillStyle=gr;g.fillRect(0,0,W,H);g.globalAlpha=1
 for(const s of [-1,1]){soft(s*.17,.55,.12,shade,.28);soft(s*.27,.42,.12,blush,.25);soft(s*.46,.53,.08,blush,.25)}
 soft(0,.37,.06,blush,.22)
 if(o.stubble){g.globalAlpha=o.stubble*.55;g.fillStyle=o.stubbleColor||r3rShade(o.brow||'#1a1210',.15);poly([[-.36,.42],[-.3,.2],[-.12,.04],[.12,.04],[.3,.2],[.36,.42],[.2,.3],[.1,.3],[0,.32],[-.1,.3],[-.2,.3]],true);g.fill();g.globalAlpha=1}
 // lips
 const lip=o.lip||(o.female?'#b84a4a':'#a8584a'),lip2=o.lip2||(o.female?'#c85a58':'#c06a58'),lw=o.female?.125:.135
 g.fillStyle=lip;poly([[-lw,.255],[-.05,.268],[0,.262],[.05,.268],[lw,.255],[.06,.247],[-.06,.247]],true);g.fill()
 g.fillStyle=lip2;poly([[-lw*.92,.252],[-.06,.247],[.06,.247],[lw*.92,.252],[.07,.225],[0,.218],[-.07,.225]],true);g.fill()
 g.strokeStyle=r3rShade(lip,-.45);g.lineWidth=Math.max(1,H/256);poly([[-lw,.252],[0,.25],[lw,.252]]);g.stroke()
 // eyes
 const ex=.165,ey=.545,ew=.115,eh=o.female?.04:.034
 for(const s of [-1,1]){
  const cx=s*ex,almond=[];for(let i=0;i<=16;i++){const t=i/16,a=t*Math.PI;almond.push([cx+s*Math.cos(a)*ew*(-1),ey+Math.sin(a)*eh*(t>.5?1.05:.9)+(t<.3?-(.3-t)*.02:0)])}
  for(let i=16;i>=0;i--){const t=i/16,a=t*Math.PI;almond.push([cx+s*Math.cos(a)*ew*(-1),ey-Math.sin(a)*eh*.75])}
  g.fillStyle=o.eyeGlow?'#2a0c0c':'#efe6d8';poly(almond,true);g.fill()
  g.save();poly(almond,true);g.clip()
  const ip=toPx(cx+s*.005,ey+.004),IR=.04*W*.34
  const ig=g.createRadialGradient(ip[0],ip[1],0,ip[0],ip[1],IR);const ic=o.eyeGlow||o.iris||'#3a2616'
  ig.addColorStop(0,'#000');ig.addColorStop(.38,r3rShade(ic,-.3));ig.addColorStop(.7,ic);ig.addColorStop(1,r3rShade(ic,-.5))
  g.fillStyle=ig;g.beginPath();g.ellipse(ip[0],ip[1],IR*.85,IR,0,0,6.283);g.fill()
  g.fillStyle='#050302';g.beginPath();g.ellipse(ip[0],ip[1],IR*.32,IR*.36,0,0,6.283);g.fill()
  g.restore()
  g.fillStyle='rgba(255,255,255,.95)';g.beginPath();g.arc(ip[0]-IR*.35,ip[1]-IR*.4,Math.max(1,IR*.2),0,6.283);g.fill()
  // upper lid line with a tail flicked up at the outer corner, faint lower lid
  g.strokeStyle=o.lid||'#1a1210';g.lineCap='round';g.lineWidth=Math.max(1.5,H*.012)
  const lid=[];for(let i=0;i<=12;i++){const t=i/12,a=t*Math.PI;lid.push([cx-s*Math.cos(a)*ew*1.02,ey+Math.sin(a)*eh*1.08])}lid.push([cx+s*ew*1.18,ey+eh*.55])
  poly(lid);g.stroke()
  g.globalAlpha=.35;g.lineWidth=Math.max(1,H*.005);const low=[];for(let i=0;i<=10;i++){const a=i/10*Math.PI;low.push([cx-s*Math.cos(a)*ew*.9,ey-Math.sin(a)*eh*.8])}poly(low);g.stroke();g.globalAlpha=1
  // brow: inner end lower, tapering stroke
  g.fillStyle=o.brow||'#1a1210'
  poly([[s*.06,.6],[s*.16,.628],[s*.3,.632],[s*.36,.618],[s*.3,.622],[s*.16,.612],[s*.07,.592]],true);g.fill()
 }
 if(o.mark){g.fillStyle=o.mark;ell(0,.66,.018,.03);g.fill()}
 if(o.mask){g.fillStyle=o.mask;poly([[-.5,.47],[-.2,.44],[0,.43],[.2,.44],[.5,.47],[.5,0],[-.5,0]],true);g.fill()}
 const map=new THREE.CanvasTexture(cv);map.encoding=THREE.sRGBEncoding;map.anisotropy=4
 let emissiveMap=null
 if(o.eyeGlow){const ec=r3rCanvas(W,H),eg=ec.getContext('2d');eg.fillStyle='#000';eg.fillRect(0,0,W,H);eg.fillStyle='#fff'
  for(const s of [-1,1]){const p=toPx(s*(ex+.005),ey+.004);eg.beginPath();eg.ellipse(p[0],p[1],.04*W*.3,.04*W*.36,0,0,6.283);eg.fill()}
  emissiveMap=new THREE.CanvasTexture(ec);emissiveMap.encoding=THREE.sRGBEncoding}
 T={map,emissiveMap}
 r3rTexCache.set(key,T)
 return T
}
// Eyeball: sclera + iris + pupil painted on a small sphere (front +Z), glossy. Returns a Mesh owned by the caller.
function r3rEye(o={}){
 const S=o.set||r3rShared,r=o.r||.6
 const t=r3rEyeTex(o.iris||'#3a2616',o.glow?1:0)
 const m=S.mat('eye',{color:'#ffffff',emissive:o.glow||'#000000',glow:o.glow?1.2:0,map:t})
 const e=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),m)
 return e
}
function r3rEyeTex(iris,glow){
 const key='eye|'+iris+'|'+glow
 let t=r3rTexCache.get(key);if(t)return t
 const cv=r3rCanvas(128,64),g=cv.getContext('2d')
 g.fillStyle=glow?'#2a0a0a':'#efe6dc';g.fillRect(0,0,128,64)
 const cx=32,cy=32,ri=13
 const gr=g.createRadialGradient(cx,cy,2,cx,cy,ri);gr.addColorStop(0,'#000');gr.addColorStop(.35,iris);gr.addColorStop(.85,r3rShade(iris,.25));gr.addColorStop(1,'#120c08')
 g.fillStyle=gr;g.beginPath();g.arc(cx,cy,ri,0,6.283);g.fill()
 g.fillStyle='#050302';g.beginPath();g.arc(cx,cy,ri*.36,0,6.283);g.fill()
 g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(cx-4,cy-4,2.2,0,6.283);g.fill()
 t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding
 r3rTexCache.set(key,t)
 return t
}
function r3rMerge(list,o={}){
 const items=list.map(it=>Array.isArray(it)?{g:it[0],m:it[1]}:{g:it,m:null})
 if(!items.length)return new THREE.BufferGeometry()
 const names=['position','normal','uv','color','skinIndex','skinWeight'].filter(n=>n==='position'||items.some(it=>it.g.attributes[n]))
 let nv=0,ni=0
 for(const it of items){const c=it.g.attributes.position.count;nv+=c;ni+=it.g.index?it.g.index.count:c}
 const out={},sizes={}
 for(const n of names){const s=n==='uv'?2:n==='skinIndex'||n==='skinWeight'?4:n==='color'?(items.find(it=>it.g.attributes.color).g.attributes.color.itemSize):3;sizes[n]=s;out[n]=new Float32Array(nv*s)}
 const index=nv>65535?new Uint32Array(ni):new Uint16Array(ni)
 let vo=0,io=0
 for(const it of items){
  const g=it.g,c=g.attributes.position.count
  if(it.m)r3rM3.getNormalMatrix(it.m)
  for(const n of names){
   let A=g.attributes[n]
   if(!A&&n==='normal'){g.computeVertexNormals();A=g.attributes.normal}
   const s=sizes[n],dst=out[n]
   if(!A){
    if(n==='color')dst.fill(1,vo*s,(vo+c)*s)
    else if(n==='skinWeight')for(let i=0;i<c;i++)dst[(vo+i)*4]=1
    continue
   }
   for(let i=0;i<c;i++){
    const o3=(vo+i)*s
    if(n==='position'&&it.m){r3rV1.fromBufferAttribute(A,i).applyMatrix4(it.m);dst[o3]=r3rV1.x;dst[o3+1]=r3rV1.y;dst[o3+2]=r3rV1.z}
    else if(n==='normal'&&it.m){r3rV1.fromBufferAttribute(A,i).applyMatrix3(r3rM3).normalize();dst[o3]=r3rV1.x;dst[o3+1]=r3rV1.y;dst[o3+2]=r3rV1.z}
    else for(let k=0;k<s;k++)dst[o3+k]=k===0?A.getX(i):k===1?A.getY(i):k===2?A.getZ(i):A.getW(i)
   }
  }
  if(g.index)for(let i=0;i<g.index.count;i++)index[io+i]=g.index.getX(i)+vo
  else for(let i=0;i<c;i++)index[io+i]=vo+i
  io+=g.index?g.index.count:c;vo+=c
 }
 const r=new THREE.BufferGeometry()
 for(const n of names)r.setAttribute(n,new THREE.BufferAttribute(out[n],sizes[n]))
 r.setIndex(new THREE.BufferAttribute(index,1))
 if(o.dispose)for(const it of items)it.g.dispose()
 return r
}
// Merges static meshes that share a material under the same anchor (a Bone, the root, or userData.r3rAnchor).
function r3rCompact(root){
 root.updateMatrixWorld(true)
 const groups=new Map()
 const isAnchor=o=>o===root||o.isBone||o.userData.r3rAnchor
 root.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||o.userData.r3rKeep||o.userData.r3rCloth||o.userData.r3rInk||o.children.length||Array.isArray(o.material))return
  let a=o.parent;while(a&&!isAnchor(a))a=a.parent
  if(!a)return
  const k=a.id+'|'+o.material.id+'|'+o.castShadow+'|'+o.receiveShadow+'|'+o.renderOrder+'|'+o.visible
  let L=groups.get(k);if(!L){L={a,list:[]};groups.set(k,L)}
  L.list.push(o)
 })
 const inv=new THREE.Matrix4()
 for(const L of groups.values()){
  if(L.list.length<2)continue
  inv.copy(L.a.matrixWorld).invert()
  const parts=L.list.map(o=>[o.geometry,new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)])
  const g=r3rMerge(parts),m0=L.list[0]
  const mesh=new THREE.Mesh(g,m0.material)
  mesh.castShadow=m0.castShadow;mesh.receiveShadow=m0.receiveShadow;mesh.renderOrder=m0.renderOrder
  mesh.name='r3rMerged'
  for(const o of L.list){o.parent.remove(o);o.geometry.dispose()}
  L.a.add(mesh)
 }
 return root
}
function r3rOutline(root,S,color,thick){
 const m=(S||r3rShared).ink(color||'#101c21',thick==null?.5:thick),list=[]
 root.traverse(o=>{if(o.isMesh&&!o.userData.r3rInk&&!o.userData.noInk&&!o.isInstancedMesh&&o.material&&!o.material.transparent)list.push(o)})
 for(const o of list){
  const sh=o.isSkinnedMesh?new THREE.SkinnedMesh(o.geometry,m):new THREE.Mesh(o.geometry,m)
  if(o.isSkinnedMesh)sh.bind(o.skeleton,o.bindMatrix)
  sh.userData.r3rInk=true;sh.userData.r3rShared=true;sh.frustumCulled=o.frustumCulled;sh.renderOrder=o.renderOrder
  sh.castShadow=false;sh.receiveShadow=false
  o.add(sh)
 }
 return root
}
function r3rMeasure(root){
 const r={meshes:0,tris:0,mats:new Set(),skinned:0,textures:new Set()}
 root.traverse(o=>{if(!o.isMesh)return;r.meshes++;if(o.isSkinnedMesh)r.skinned++
  const g=o.geometry;r.tris+=(g.index?g.index.count:g.attributes.position.count)/3
  for(const m of [].concat(o.material)){r.mats.add(m);for(const k of ['map','normalMap','roughnessMap','metalnessMap','alphaMap'])if(m[k])r.textures.add(m[k].source||m[k])}})
 return {meshes:r.meshes,tris:Math.round(r.tris),mats:r.mats.size,skinned:r.skinned,textures:r.textures.size}
}

// ---------- verlet cloth / chains ----------
// World-space simulation (so cloth lags the body when it moves), written back into the mesh parent's space.
const r3rWind={x:1,y:0,z:.3,str:55,gust:.7,t:0}
const r3rCV=r3rOk?{a:new THREE.Vector3(),b:new THREE.Vector3(),c:new THREE.Vector3(),d:new THREE.Vector3(),s:new THREE.Vector3(),
 n:new THREE.Vector3(),m:new THREE.Matrix4()}:null
function r3rCloth(o){
 const cols=Math.max(1,o.cols||1),rows=Math.max(1,o.rows||6),n=cols*(rows+1)
 const anchor=o.anchor,parent=o.parent||anchor
 const seg=o.seg||(o.len||20)/rows,width=o.width==null?4:o.width
 const C={cols,rows,n,anchor,parent,seg,width,taper:o.taper==null?.5:o.taper,
  gravity:o.gravity==null?420:o.gravity,damp:o.damp==null?.94:o.damp,iters:o.iters||3,stiff:o.stiff||0,bend:o.bend==null?.25:o.bend,
  windK:o.wind==null?1:o.wind,snap:o.snap||160,colliders:[],t:Math.random()*10,hPrev:1/60,init:false,
  pos:new Float32Array(n*3),prev:new Float32Array(n*3),rest:new Float32Array(n*3),goal:o.stiff?new Float32Array(n*3):null,
  pin:new Float32Array(cols*3),pin0:new Float32Array(cols*3),inv:new THREE.Matrix4(),side:new THREE.Vector3(o.side?o.side[0]:1,o.side?o.side[1]:0,o.side?o.side[2]:0)}
 // rest shape in anchor space
 const out=[0,0,0],dir=o.dir||[0,-1,0]
 for(let c=0;c<cols;c++){
  const pin=o.pins?o.pins[Math.min(c,o.pins.length-1)]:[cols>1?(c/(cols-1)-.5)*(o.spread||width*cols):0,0,0]
  for(let r=0;r<=rows;r++){
   const i=r*cols+c
   if(o.rest){o.rest(c,r,out);C.rest[i*3]=out[0];C.rest[i*3+1]=out[1];C.rest[i*3+2]=out[2]}
   else{C.rest[i*3]=pin[0]+dir[0]*seg*r;C.rest[i*3+1]=pin[1]+dir[1]*seg*r;C.rest[i*3+2]=pin[2]+dir[2]*seg*r}
  }
 }
 // constraints: structural (vertical + horizontal), bend (skip one), shear for sheets
 const cons=[]
 const dist=(a,b)=>Math.hypot(C.rest[a*3]-C.rest[b*3],C.rest[a*3+1]-C.rest[b*3+1],C.rest[a*3+2]-C.rest[b*3+2])
 for(let r=0;r<=rows;r++)for(let c=0;c<cols;c++){
  const i=r*cols+c
  if(r<rows)cons.push(i,i+cols,dist(i,i+cols),1)
  if(c<cols-1)cons.push(i,i+1,dist(i,i+1),1)
  if(r<rows-1&&C.bend>0)cons.push(i,i+2*cols,dist(i,i+2*cols),C.bend)
  if(c<cols-1&&r<rows)cons.push(i,i+cols+1,dist(i,i+cols+1),.5),cons.push(i+1,i+cols,dist(i+1,i+cols),.5)
 }
 C.cA=new Int32Array(cons.length/4);C.cB=new Int32Array(cons.length/4);C.cL=new Float32Array(cons.length/4);C.cK=new Float32Array(cons.length/4)
 for(let k=0;k<C.cA.length;k++){C.cA[k]=cons[k*4];C.cB[k]=cons[k*4+1];C.cL[k]=cons[k*4+2];C.cK[k]=cons[k*4+3]}
 // colliders (sphere: a only; capsule: a + b), in their object's local space
 for(const k of o.colliders||[])r3rClothAddCollider(C,k)
 // mesh
 if(o.material!==false){
  const nv=cols===1?(rows+1)*2:n,geo=new THREE.BufferGeometry()
  const P=new Float32Array(nv*3),N=new Float32Array(nv*3),U=new Float32Array(nv*2),idx=[]
  if(cols===1){for(let r=0;r<=rows;r++){U[r*4]=0;U[r*4+1]=1-r/rows;U[r*4+2]=1;U[r*4+3]=1-r/rows;if(r<rows){const a=r*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}}}
  else{for(let r=0;r<=rows;r++)for(let c=0;c<cols;c++){const i=r*cols+c;U[i*2]=c/(cols-1);U[i*2+1]=1-r/rows
   if(r<rows&&c<cols-1)idx.push(i,i+cols,i+1,i+1,i+cols,i+cols+1)}}
  geo.setAttribute('position',new THREE.BufferAttribute(P,3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('normal',new THREE.BufferAttribute(N,3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('uv',new THREE.BufferAttribute(U,2))
  geo.setIndex(idx)
  C.mesh=new THREE.Mesh(geo,o.material||r3rShared.mat('cloth',{color:'#af3224',side:'double'}))
  C.mesh.frustumCulled=false;C.mesh.userData.r3rCloth=true;C.mesh.castShadow=!!o.castShadow
  parent.add(C.mesh)
 }
 C.update=(dt,fresh)=>r3rClothUpdate(C,dt,fresh)
 C.reset=()=>{C.init=false}
 C.point=(i,v)=>v.set(C.pos[i*3],C.pos[i*3+1],C.pos[i*3+2])
 C.addCollider=k=>r3rClothAddCollider(C,k)
 C.dispose=()=>{if(C.mesh){C.mesh.parent&&C.mesh.parent.remove(C.mesh);C.mesh.geometry.dispose()}}
 return C
}
function r3rClothAddCollider(C,k){
 C.colliders.push({obj:k.obj,r:k.r||3,a:new THREE.Vector3(...(k.a||[0,0,0])),b:k.b?new THREE.Vector3(...k.b):null,
  wa:new THREE.Vector3(),wb:new THREE.Vector3()})
}
function r3rChain(o){return r3rCloth(Object.assign({},o,{cols:1}))}
function r3rClothUpdate(C,dt,fresh){
 if(!(dt>0)&&C.init)return
 const V=r3rCV,an=C.anchor,P=C.pos,Q=C.prev,cols=C.cols,n=C.n
 if(!fresh){an.updateWorldMatrix(true,false);if(C.parent!==an)C.parent.updateWorldMatrix(true,false)}
 const mw=an.matrixWorld
 // pins (top row) now
 for(let c=0;c<cols;c++){V.a.set(C.rest[c*3],C.rest[c*3+1],C.rest[c*3+2]).applyMatrix4(mw);C.pin0[c*3]=C.init?C.pin[c*3]:V.a.x;C.pin0[c*3+1]=C.init?C.pin[c*3+1]:V.a.y;C.pin0[c*3+2]=C.init?C.pin[c*3+2]:V.a.z
  C.pin[c*3]=V.a.x;C.pin[c*3+1]=V.a.y;C.pin[c*3+2]=V.a.z}
 let jump=0
 if(C.init){const dx=C.pin[0]-C.pin0[0],dy=C.pin[1]-C.pin0[1],dz=C.pin[2]-C.pin0[2];jump=dx*dx+dy*dy+dz*dz}
 const needGoal=C.goal||!C.init||jump>C.snap*C.snap
 if(needGoal){
  const G=C.goal||P
  for(let i=0;i<n;i++){V.a.set(C.rest[i*3],C.rest[i*3+1],C.rest[i*3+2]).applyMatrix4(mw);G[i*3]=V.a.x;G[i*3+1]=V.a.y;G[i*3+2]=V.a.z}
  if(!C.init||jump>C.snap*C.snap){if(C.goal)P.set(C.goal);Q.set(P);C.init=true;C.hPrev=1/60;for(let c=0;c<cols*3;c++)C.pin0[c]=C.pin[c]}
 }
 for(const k of C.colliders){k.obj.updateWorldMatrix(false,false);k.wa.copy(k.a).applyMatrix4(k.obj.matrixWorld);if(k.b)k.wb.copy(k.b).applyMatrix4(k.obj.matrixWorld)}
 if(dt>0){
  const steps=Math.min(4,Math.max(1,Math.ceil(dt*60-.01))),h=Math.min(dt,.1)/steps
  const W=r3rWind,wx=W.x,wy=W.y,wz=W.z
  for(let s=0;s<steps;s++){
   C.t+=h
   const f=(s+1)/steps,damp=Math.pow(C.damp,h*60),corr=h/C.hPrev,h2=h*h,stiff=C.stiff?1-Math.pow(1-C.stiff,h*60):0
   for(let c=0;c<cols;c++){P[c*3]=C.pin0[c*3]+(C.pin[c*3]-C.pin0[c*3])*f;P[c*3+1]=C.pin0[c*3+1]+(C.pin[c*3+1]-C.pin0[c*3+1])*f;P[c*3+2]=C.pin0[c*3+2]+(C.pin[c*3+2]-C.pin0[c*3+2])*f
    Q[c*3]=P[c*3];Q[c*3+1]=P[c*3+1];Q[c*3+2]=P[c*3+2]}
   for(let i=cols;i<n;i++){
    const i3=i*3,g=Math.sin(C.t*1.7+i*.37)*Math.sin(C.t*.63+i*.11),ws=W.str*C.windK*(1+W.gust*g)*(.4+.6*(((i/cols)|0)/C.rows))
    const vx=(P[i3]-Q[i3])*damp*corr,vy=(P[i3+1]-Q[i3+1])*damp*corr,vz=(P[i3+2]-Q[i3+2])*damp*corr
    Q[i3]=P[i3];Q[i3+1]=P[i3+1];Q[i3+2]=P[i3+2]
    P[i3]+=vx+wx*ws*h2;P[i3+1]+=vy+(wy*ws-C.gravity)*h2;P[i3+2]+=vz+wz*ws*h2
    if(stiff){const G=C.goal;P[i3]+=(G[i3]-P[i3])*stiff;P[i3+1]+=(G[i3+1]-P[i3+1])*stiff;P[i3+2]+=(G[i3+2]-P[i3+2])*stiff}
   }
   C.hPrev=h
   for(let it=0;it<C.iters;it++){
    for(let k=0;k<C.cA.length;k++){
     const a=C.cA[k],b=C.cB[k],a3=a*3,b3=b*3
     const dx=P[b3]-P[a3],dy=P[b3+1]-P[a3+1],dz=P[b3+2]-P[a3+2],L=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-6
     const diff=(L-C.cL[k])/L*C.cK[k],pa=a<cols,pb=b<cols
     if(pa&&pb)continue
     const wa=pa?0:pb?1:.5,wb=pb?0:pa?1:.5
     P[a3]+=dx*diff*wa;P[a3+1]+=dy*diff*wa;P[a3+2]+=dz*diff*wa
     P[b3]-=dx*diff*wb;P[b3+1]-=dy*diff*wb;P[b3+2]-=dz*diff*wb
    }
    for(const k of C.colliders){
     const r=k.r,r2=r*r
     for(let i=cols;i<n;i++){
      const i3=i*3
      let cx=k.wa.x,cy=k.wa.y,cz=k.wa.z
      if(k.b){const ex=k.wb.x-cx,ey=k.wb.y-cy,ez=k.wb.z-cz,ll=ex*ex+ey*ey+ez*ez||1e-6
       let t=((P[i3]-cx)*ex+(P[i3+1]-cy)*ey+(P[i3+2]-cz)*ez)/ll;t=t<0?0:t>1?1:t;cx+=ex*t;cy+=ey*t;cz+=ez*t}
      const dx=P[i3]-cx,dy=P[i3+1]-cy,dz=P[i3+2]-cz,d2=dx*dx+dy*dy+dz*dz
      if(d2<r2){const d=Math.sqrt(d2)||1e-4,k2=r/d;P[i3]=cx+dx*k2;P[i3+1]=cy+dy*k2;P[i3+2]=cz+dz*k2}
     }
    }
   }
  }
 }
 if(C.mesh)r3rClothWrite(C)
}
function r3rClothWrite(C){
 const V=r3rCV,P=C.pos,cols=C.cols,rows=C.rows,geo=C.mesh.geometry,A=geo.attributes.position.array,Nn=geo.attributes.normal.array
 C.inv.copy(C.parent.matrixWorld).invert()
 const inv=C.inv
 if(cols===1){
  // ribbon: width along the anchor's side axis, kept perpendicular to each segment
  V.s.copy(C.side).transformDirection(C.anchor.matrixWorld)
  for(let r=0;r<=rows;r++){
   const i3=r*3,j=r<rows?r+1:r,k=r<rows?r:r-1
   V.d.set(P[j*3]-P[k*3],P[j*3+1]-P[k*3+1],P[j*3+2]-P[k*3+2]).normalize()
   V.c.copy(V.s).addScaledVector(V.d,-V.s.dot(V.d));if(V.c.lengthSq()<1e-8)V.c.set(1,0,0);V.c.normalize()
   const w=C.width*.5*(1-(1-C.taper)*r/rows)
   V.n.crossVectors(V.d,V.c).normalize().transformDirection(inv) // matches the d x c triangle winding
   V.a.set(P[i3]-V.c.x*w,P[i3+1]-V.c.y*w,P[i3+2]-V.c.z*w).applyMatrix4(inv)
   V.b.set(P[i3]+V.c.x*w,P[i3+1]+V.c.y*w,P[i3+2]+V.c.z*w).applyMatrix4(inv)
   const o=r*6
   A[o]=V.a.x;A[o+1]=V.a.y;A[o+2]=V.a.z;A[o+3]=V.b.x;A[o+4]=V.b.y;A[o+5]=V.b.z
   Nn[o]=Nn[o+3]=V.n.x;Nn[o+1]=Nn[o+4]=V.n.y;Nn[o+2]=Nn[o+5]=V.n.z
  }
 }else{
  for(let r=0;r<=rows;r++)for(let c=0;c<cols;c++){
   const i=r*cols+c,i3=i*3
   const cl=c>0?i-1:i,cr=c<cols-1?i+1:i,ru=r>0?i-cols:i,rd=r<rows?i+cols:i
   V.a.set(P[cr*3]-P[cl*3],P[cr*3+1]-P[cl*3+1],P[cr*3+2]-P[cl*3+2])
   V.b.set(P[rd*3]-P[ru*3],P[rd*3+1]-P[ru*3+1],P[rd*3+2]-P[ru*3+2])
   V.n.crossVectors(V.b,V.a);if(V.n.lengthSq()<1e-10)V.n.set(0,0,1);V.n.normalize().transformDirection(inv)
   V.c.set(P[i3],P[i3+1],P[i3+2]).applyMatrix4(inv)
   A[i3]=V.c.x;A[i3+1]=V.c.y;A[i3+2]=V.c.z;Nn[i3]=V.n.x;Nn[i3+1]=V.n.y;Nn[i3+2]=V.n.z
  }
 }
 geo.attributes.position.needsUpdate=true;geo.attributes.normal.needsUpdate=true
}

// ---------- humanoid rig ----------
// [name, parent, x, y, z] in fractions of height, relative to the parent joint (7.5-head heroic proportions).
const r3rJoints=[
 ['hips',null,0,.52,0],['spine','hips',0,.06,0],['chest','spine',0,.10,0],['neck','chest',0,.15,0],['head','neck',0,.045,.005],
 ['clavL','chest',.025,.12,0],['armL','clavL',.125,-.005,0],['foreL','armL',0,-.19,0],['handL','foreL',0,-.16,0],
 ['clavR','chest',-.025,.12,0],['armR','clavR',-.125,-.005,0],['foreR','armR',0,-.19,0],['handR','foreR',0,-.16,0],
 ['thighL','hips',.065,-.03,0],['shinL','thighL',0,-.225,0],['footL','shinL',0,-.22,0],
 ['thighR','hips',-.065,-.03,0],['shinR','thighR',0,-.225,0],['footR','shinR',0,-.22,0]
]
const r3rJI={};r3rJoints.forEach((j,i)=>{r3rJI[j[0]]=i})
function r3rRig(o={}){
 const H=o.height||70,hd=(o.heads||7.5)/7.5
 const R={H,root:new THREE.Group(),j:{},bones:[],len:{},cloths:[],colliders:[],tgt:new Float32Array(r3rJoints.length*3),
  cur:new Float32Array(r3rJoints.length*3),restPos:[],hipsOff:new THREE.Vector3(),hipsTgt:new THREE.Vector3(),hipsCur:new THREE.Vector3(),
  posed:false,skeleton:null,mode:'idle',follow:[]}
 R.root.name='r3rRig'
 const sh=o.shoulders||1,hp=o.hips||1,lg=o.legs||1,am=o.arms||1
 for(const [name,par,x,y,z] of r3rJoints){
  const b=new THREE.Bone();b.name=name
  let px=x,py=y,pz=z
  if(name.startsWith('arm'))px*=sh
  if(name.startsWith('thigh'))px*=hp
  if(name.startsWith('fore')||name.startsWith('hand'))py*=am
  if(name.startsWith('shin')||name.startsWith('foot'))py*=lg
  if(name==='head')py*=hd
  b.position.set(px*H,py*H,pz*H)
  R.restPos.push(b.position.clone())
  R.j[name]=b;R.bones.push(b)
  ;(par?R.j[par]:R.root).add(b)
 }
 if(lg!==1)R.restPos[0].y=R.j.hips.position.y=(.03+.225*lg+.22*lg+.045)*H
 const L=R.len
 L.upper=R.j.foreL.position.length();L.fore=R.j.handL.position.length();L.hand=.1*H
 L.thigh=R.j.shinL.position.length();L.shin=R.j.footL.position.length();L.foot=.14*H
 L.spine=.06*H;L.chest=.15*H;L.neck=.045*H*hd;L.head=H/7.5;L.shoulder=Math.abs(R.j.armL.position.x+R.j.clavL.position.x)
 // body colliders for cloth (sphere: a only; capsule: a->b), sizes as fractions of H
 const cap=(bone,len,r)=>({obj:R.j[bone],a:[0,0,0],b:[0,-len,0],r:r*H})
 R.colliders.push(cap('thighL',L.thigh,.06),cap('thighR',L.thigh,.06),cap('shinL',L.shin,.045),cap('shinR',L.shin,.045),
  {obj:R.j.hips,a:[0,.02*H,0],r:.11*H},{obj:R.j.chest,a:[0,.06*H,.01*H],r:.12*H})
 R.attach=(name,obj,at)=>{R.j[name].add(obj);if(at)obj.position.set(at[0],at[1],at[2]);return obj}
 R.skin=(geo,mat,so)=>r3rRigSkin(R,geo,mat,so||{})
 R.cloth=co=>{const C=r3rCloth(Object.assign({colliders:R.colliders,parent:R.root},co,{anchor:typeof co.anchor==='string'?R.j[co.anchor]:co.anchor}));R.cloths.push(C);return C}
 R.animate=(mode,t,dt,a)=>r3rAnimate(R,mode,t,dt,a||{})
 R.set=(name,x,y,z)=>{const b=R.j[name];b.rotation.set(x,y,z)}
 R.add=(name,x,y,z)=>{const b=R.j[name];b.rotation.x+=x;b.rotation.y+=y;b.rotation.z+=z}
 R.update=dt=>{R.root.updateMatrixWorld(true);for(const C of R.cloths)C.update(dt,true);for(let i=0;i<R.follow.length;i++)R.follow[i](dt)}
 R.resetCloth=()=>{for(const C of R.cloths)C.reset()}
 R.dispose=()=>{for(const C of R.cloths)C.dispose();R.cloths.length=0;if(R.skeleton){R.skeleton.dispose()}}
 return R
}
// rest-pose world segment of each bone (start, end) used for automatic skin weights
function r3rBoneSeg(R,name,a,b){
 const bone=R.j[name]
 bone.getWorldPosition(a)
 const kid={hips:'spine',spine:'chest',chest:'neck',neck:'head',clavL:'armL',armL:'foreL',foreL:'handL',clavR:'armR',armR:'foreR',foreR:'handR',
  thighL:'shinL',shinL:'footL',thighR:'shinR',shinR:'footR'}[name]
 if(kid)R.j[kid].getWorldPosition(b)
 else if(name==='head')b.copy(a).y+=R.H/7.5
 else if(name.startsWith('foot'))b.copy(a).add(r3rV4.set(0,-.04*R.H,.12*R.H))
 else if(name.startsWith('hand'))b.copy(a).y-=.1*R.H
 else b.copy(a)
}
function r3rRigSkin(R,geo,mat,o){
 // bind in the rest pose
 const saved=R.bones.map(b=>b.rotation.clone()),savedH=R.j.hips.position.clone(),savedRoot=R.root.matrix.clone(),sp=R.root.position.clone(),sq=R.root.quaternion.clone(),ss=R.root.scale.clone()
 for(const b of R.bones)b.rotation.set(0,0,0)
 R.j.hips.position.copy(R.restPos[0])
 R.root.position.set(0,0,0);R.root.quaternion.identity();R.root.scale.set(1,1,1)
 R.root.updateMatrixWorld(true)
 if(!R.skeleton)R.skeleton=new THREE.Skeleton(R.bones)
 const names=o.bones||['hips','spine','thighL','shinL','thighR','shinR'],pw=o.power||3
 const segs=names.map(nm=>{const a=new THREE.Vector3(),b=new THREE.Vector3();r3rBoneSeg(R,nm,a,b);return {i:r3rJI[nm],a,b}})
 const pos=geo.attributes.position,cnt=pos.count,SI=new Float32Array(cnt*4),SW=new Float32Array(cnt*4),w=new Float32Array(segs.length)
 const v=r3rV1,ab=r3rV2,pt=r3rV3
 for(let i=0;i<cnt;i++){
  v.fromBufferAttribute(pos,i)
  for(let s=0;s<segs.length;s++){
   const S=segs[s];ab.subVectors(S.b,S.a);const ll=ab.lengthSq()
   let t=ll>0?pt.subVectors(v,S.a).dot(ab)/ll:0;t=t<0?0:t>1?1:t
   pt.copy(S.a).addScaledVector(ab,t)
   // lateral distance counts more than vertical so a skirt follows the leg on its own side
   const dx=v.x-pt.x,dy=(v.y-pt.y)*.6,dz=v.z-pt.z
   w[s]=1/(Math.pow(Math.sqrt(dx*dx+dy*dy+dz*dz)+.02*R.H,pw))
  }
  // top 4
  for(let k=0;k<4;k++){
   let best=-1,bw=0
   for(let s=0;s<segs.length;s++)if(w[s]>bw){bw=w[s];best=s}
   if(best<0)break
   SI[i*4+k]=segs[best].i;SW[i*4+k]=bw;w[best]=0
  }
  const tot=SW[i*4]+SW[i*4+1]+SW[i*4+2]+SW[i*4+3]||1
  for(let k=0;k<4;k++)SW[i*4+k]/=tot
 }
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(SI,4))
 geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(SW,4))
 const m=new THREE.SkinnedMesh(geo,mat)
 R.root.add(m)
 m.updateMatrixWorld(true)
 m.bind(R.skeleton,m.matrixWorld)
 m.frustumCulled=false
 // restore pose
 R.bones.forEach((b,i)=>b.rotation.copy(saved[i]));R.j.hips.position.copy(savedH)
 R.root.position.copy(sp);R.root.quaternion.copy(sq);R.root.scale.copy(ss);R.root.updateMatrixWorld(true)
 return m
}

// ---------- procedural animation ----------
// Rotations are relative to the rest pose (limbs hang along -Y, spine along +Y). Limb forward swing = -X,
// knee bend = +X, spine forward lean = +X, arm out to the side: L +Z, R -Z.
const r3rHold={ // weapon carry poses: [joint, x, y, z]
 sword:[['armR',-.4,0,-.18],['foreR',-.75,0,0],['handR',.1,0,0],['armL',.15,0,.22],['foreL',-.55,0,0]],
 fan:[['armR',-.55,.2,-.35],['foreR',-1.05,0,0],['handR',-.2,0,0],['armL',.05,0,.18],['foreL',-.4,0,0]],
 staff:[['armR',-.5,0,-.12],['foreR',-1.2,0,0],['armL',-.75,0,.35],['foreL',-1.05,0,0]],
 daggers:[['armR',-.3,0,-.55],['foreR',-.9,0,0],['armL',-.3,0,.55],['foreL',-.9,0,0]],
 heavy:[['armR',-.65,0,-.1],['foreR',-1.0,0,0],['armL',-.6,0,.12],['foreL',-1.2,0,0]],
 polearm:[['armR',-.35,0,-.15],['foreR',-1.1,0,0],['armL',-.7,0,.3],['foreL',-.9,0,0]],
 palm:[['armR',-.2,0,-.15],['foreR',-.9,0,0],['armL',-.2,0,.15],['foreL',-.9,0,0]],
 none:[['armR',0,0,-.12],['foreR',-.2,0,0],['armL',0,0,.12],['foreL',-.2,0,0]]
}
const r3rAtk={ // [wind-up joints, strike joints, lunge]
 sword:[[['chest',0,.6,0],['armR',-1.7,0,-1.0],['foreR',-.6,0,0],['spine',-.05,.2,0]],[['chest',.1,-.75,0],['armR',-1.25,0,.55],['foreR',-.15,0,0],['spine',.2,-.2,0],['armL',.4,0,.5]],1],
 fan:[[['chest',0,.8,0],['armR',-1.0,0,-1.4],['foreR',-.3,0,0]],[['chest',0,-.8,0],['armR',-1.2,0,.35],['foreR',-.2,0,0],['armL',-.2,0,.9]],.6],
 staff:[[['spine',-.2,0,0],['armR',-2.6,0,-.2],['armL',-2.4,0,.2],['foreR',-.3,0,0],['foreL',-.3,0,0]],[['spine',.45,0,0],['chest',.2,0,0],['armR',-.9,0,-.1],['armL',-.9,0,.1],['foreR',-.2,0,0],['foreL',-.2,0,0]],.8],
 daggers:[[['armR',.45,0,-.3],['armL',.45,0,.3],['foreR',-1.8,0,0],['foreL',-1.8,0,0],['spine',-.05,0,0]],[['armR',-1.5,0,-.15],['armL',-1.45,0,.15],['foreR',-.1,0,0],['foreL',-.1,0,0],['spine',.3,0,0]],1.2],
 heavy:[[['spine',-.25,.3,0],['armR',-2.7,0,-.1],['armL',-2.6,0,.1],['foreR',-.4,0,0],['foreL',-.4,0,0]],[['spine',.55,-.2,0],['chest',.25,0,0],['armR',-.8,0,0],['armL',-.8,0,0],['foreR',-.1,0,0],['foreL',-.1,0,0]],.7],
 polearm:[[['chest',0,.7,0],['armR',-.4,0,-.5],['armL',-.9,0,.6]],[['chest',0,-.6,0],['spine',.25,0,0],['armR',-1.3,0,-.1],['armL',-1.5,0,.2],['foreR',-.2,0,0],['foreL',-.3,0,0]],1.1],
 palm:[[['armR',.35,0,-.3],['foreR',-2.0,0,0],['chest',0,.4,0]],[['armR',-1.55,0,-.05],['foreR',-.05,0,0],['handR',-.9,0,0],['chest',.1,-.45,0],['spine',.15,0,0]],1],
 none:[[['armR',.35,0,-.3],['foreR',-2.0,0,0],['chest',0,.4,0]],[['armR',-1.55,0,-.05],['foreR',-.05,0,0],['chest',.1,-.45,0]],1]
}
function r3rSS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function r3rAnimate(R,mode,t,dt,a){
 const T=R.tgt,H=R.H,J=r3rJI
 T.fill(0)
 const set=(n,x,y,z)=>{const i=J[n]*3;T[i]=x;T[i+1]=y;T[i+2]=z}
 const add=(n,x,y,z,k=1)=>{const i=J[n]*3;T[i]+=x*k;T[i+1]+=y*k;T[i+2]+=z*k}
 const wp=r3rHold[a.weapon]?a.weapon:'none'
 let hy=0,hz=0,hx=0
 const hold=k=>{for(const q of r3rHold[wp])add(q[0],q[1],q[2],q[3],k)}
 const breath=Math.sin(t*Math.PI)
 if(mode==='run'){
  const sp=a.speed==null?1:a.speed,ph=t*(a.freq||2.7)*Math.PI*2,s=Math.sin(ph),c=Math.cos(ph),lean=(a.lean==null?.24:a.lean)*sp
  set('thighL',(-.75*s-.12)*sp,0,.03);set('thighR',(.75*s-.12)*sp,0,-.03)
  set('shinL',(.2+1.15*Math.max(0,c))*sp,0,0);set('shinR',(.2+1.15*Math.max(0,-c))*sp,0,0)
  set('footL',(-.25*s)*sp,0,0);set('footR',(.25*s)*sp,0,0)
  hy=(-.02+.03*Math.abs(s))*H*sp
  set('hips',0,.16*s*sp,0);set('spine',lean,0,0);set('chest',.05,-.2*s*sp,0);set('neck',-lean*.5,.06*s*sp,0);set('head',-lean*.4,0,0)
  hold(1)
  if(wp==='none'||wp==='palm'){add('armL',.55*s*sp,0,0);add('armR',-.55*s*sp,0,0)}
  else if(wp==='sword'||wp==='fan')add('armL',.35*s*sp+.3,0,.1)
  else{add('armR',-.08*s*sp,0,0);add('armL',.08*s*sp,0,0)}
 }else if(mode==='dash'){
  set('spine',.5,0,0);set('chest',.15,0,0);set('neck',-.3,0,0);set('head',-.25,0,0)
  set('thighL',-.95,0,.05);set('shinL',.55,0,0);set('thighR',.75,0,-.05);set('shinR',.9,0,0);set('footR',.4,0,0)
  hy=-.06*H;hz=.03*H
  if(wp==='staff'||wp==='heavy'||wp==='polearm')hold(1)
  else{set('armL',.95,0,.35);set('armR',.95,0,-.35);set('foreL',-.25,0,0);set('foreR',-.25,0,0)}
 }else if(mode==='attack'){
  const ph=a.attack==null?(t*1.6)%1:a.attack,A=r3rAtk[wp]
  const wind=r3rSS(0,.22,ph)*(1-r3rSS(.22,.34,ph)),strike=r3rSS(.22,.34,ph)*(1-r3rSS(.55,1,ph))
  hold(1-Math.max(wind,strike)*.7)
  for(const q of A[0])add(q[0],q[1],q[2],q[3],wind)
  for(const q of A[1])add(q[0],q[1],q[2],q[3],strike)
  const lg=A[2]*strike
  add('thighL',-.55*lg,0,.05);add('shinL',.35*lg,0,0);add('thighR',.4*lg,0,-.08);add('shinR',.3*lg,0,0)
  hz=.05*H*lg;hy=-.03*H*Math.max(lg,wind*.5)
  add('thighL',-.1,0,.06);add('thighR',.05,0,-.06)
 }else if(mode==='victory'){
  set('spine',-.08,0,0);set('chest',-.06+.02*breath,.15,0);set('head',-.15,-.1,0)
  set('armR',-2.75,0,-.25);set('foreR',-.25,0,0);set('armL',-.55,0,.35);set('foreL',-1.7,0,0);set('handL',0,0,-.3)
  set('thighL',-.05,0,.1);set('thighR',.05,0,-.1);hy=.004*H*breath
 }else if(mode==='defeat'){
  set('thighL',-1.45,0,.12);set('shinL',1.5,0,0);set('footL',-.05,0,0)
  set('thighR',-.15,0,-.1);set('shinR',1.75,0,0);set('footR',.6,0,0)
  hy=-.24*H;hz=-.02*H
  set('spine',.5,0,0);set('chest',.25,0,0);set('neck',.3,0,0);set('head',.35,0,0)
  set('armL',-.25,0,.15);set('foreL',-.4,0,0);set('armR',-.35,0,-.1);set('foreR',-.5,0,0)
 }else{ // idle
  set('chest',.03*breath,0,0);set('spine',.02,0,0);set('head',-.02*breath,.08*Math.sin(t*.37),0)
  set('hips',0,.05*Math.sin(t*.45),.025*Math.sin(t*.7))
  set('thighL',-.06,0,.09);set('thighR',.04,0,-.09);set('shinL',.1,0,0);set('shinR',.08,0,0);set('footL',-.04,0,0);set('footR',-.04,0,0)
  hold(1);add('armL',0,0,.03*breath);add('armR',0,0,-.03*breath)
  hy=.012*H*breath-.005*H
 }
 R.hipsTgt.set(hx,hy,hz)
 R.mode=mode
 const k=a.k!=null?a.k:!R.posed?1:dt>0?1-Math.exp(-dt*(a.blend||(mode==='attack'?22:13))):0
 R.posed=true
 const C=R.cur
 for(let i=0;i<C.length;i++)C[i]+=(T[i]-C[i])*k
 R.hipsCur.lerp(R.hipsTgt,k)
 for(let i=0;i<R.bones.length;i++)R.bones[i].rotation.set(C[i*3],C[i*3+1],C[i*3+2])
 R.j.hips.position.copy(R.restPos[0]).add(R.hipsCur).add(R.hipsOff)
}

// ---------- ghosts (single-material silhouette copies) ----------
function r3rMakeGhost(root,o={}){
 const mat=new THREE.MeshBasicMaterial({color:new THREE.Color(o.color||'#ffffff'),transparent:true,opacity:o.opacity==null?.5:o.opacity,
  depthWrite:false,fog:false,blending:o.additive===false?THREE.NormalBlending:THREE.AdditiveBlending})
 const pairs=[],boneMap=new Map(),skins=[],skeletons=[]
 const mirror=(src,dst)=>{
  for(const ch of src.children){
   const ud=ch.userData
   if(ud.r3rInk||ud.noGhost||ch.isSprite||ch.isPoints||ch.isLine||ch.isInstancedMesh||ch.isLight||ch.isCamera)continue
   if(ud.r3rCloth&&!o.cloth)continue
   if(ch.isMesh&&ch.material&&ch.material.transparent&&!o.transparent)continue
   let d
   if(ch.isSkinnedMesh){skins.push([ch,dst]);continue}
   else if(ch.isMesh)d=new THREE.Mesh(ch.geometry,mat)
   else if(ch.isBone)d=new THREE.Bone()
   else d=new THREE.Object3D()
   d.position.copy(ch.position);d.quaternion.copy(ch.quaternion);d.scale.copy(ch.scale);d.visible=ch.visible
   dst.add(d);pairs.push(ch,d)
   if(ch.isBone)boneMap.set(ch,d)
   mirror(ch,d)
  }
 }
 const g=new THREE.Group()
 mirror(root,g)
 for(const [src,dst] of skins){
  const sk=new THREE.Skeleton(src.skeleton.bones.map(b=>boneMap.get(b)||new THREE.Bone()),src.skeleton.boneInverses)
  skeletons.push(sk)
  const d=new THREE.SkinnedMesh(src.geometry,mat)
  d.position.copy(src.position);d.quaternion.copy(src.quaternion);d.scale.copy(src.scale)
  dst.add(d);d.bind(sk,src.bindMatrix);d.frustumCulled=false
 }
 g.userData.r3rShared=true
 // callers often free only gh.mat: release the ghost skeletons' bone textures with it
 const freeSk=()=>{for(const s of skeletons)s.dispose();skeletons.length=0}
 mat.addEventListener('dispose',freeSk)
 const gh={g,mat,pairs,skeletons,sync:()=>r3rSyncGhost(gh),dispose:()=>{g.parent&&g.parent.remove(g);mat.dispose();freeSk()}}
 return gh
}
function r3rSyncGhost(gh){
 const P=gh.pairs
 for(let i=0;i<P.length;i+=2){const s=P[i],d=P[i+1];d.position.copy(s.position);d.quaternion.copy(s.quaternion);d.scale.copy(s.scale);d.visible=s.visible}
}

// Frees a kit-built model: every geometry under root once (shared ink shells included), every material that is not
// a shared/core-cached one, then each owner's dispose() (material sets, rigs, cloths, ghosts).
function r3rFree(root,...owners){
 if(root){
  root.parent&&root.parent.remove(root)
  const geos=new Set(),mats=new Set()
  root.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of [].concat(o.material||[]))if(m)mats.add(m)
   if(o.isSkinnedMesh&&o.skeleton&&!o.userData.r3rInk)owners.push(o.skeleton)})
  const keep=new Set(r3rShared?r3rShared.mats.values():[])
  if(typeof r3MatCache==='object')for(const m of r3MatCache.values())keep.add(m)
  for(const g of geos)g.dispose()
  for(const m of mats)if(!keep.has(m))m.dispose()
 }
 for(const w of new Set(owners))if(w&&typeof w.dispose==='function')w.dispose()
}

// ======================= wave 7: fidelity kit (traditional wuxia, less toy-like) =======================
function r3rGs(v,c,s){const d=v-c;return Math.exp(-d*d/(2*s*s))}
function r3rBand(v,a,b,c,e){return r3rSS(a,b,v)*(1-r3rSS(c,e,v))}
// non-uniform samples of [lo,hi]: step `fine` inside [f0,f1], `coarse` outside (smooth blend over `bl`)
function r3rSteps(lo,hi,fine,coarse,f0,f1,bl){
 const out=[lo];let v=lo
 let it=0
 while(v<hi-1e-9&&it++<5000){let k=fine===coarse||!(bl>0)?0:r3rBand(v,f0-bl,f0,f1,f1+bl);if(!(k>=0))k=0;v+=Math.max(1e-4,coarse+(fine-coarse)*k);out.push(v)}
 const s=(hi-lo)/(out[out.length-1]-lo);for(let i=1;i<out.length;i++)out[i]=lo+(out[i]-lo)*s
 return out
}
// weld the normals of a duplicated seam (columns 0 and cols) in a (rows+1)x(cols+1) grid
function r3rWeld(g,rows,cols){
 const nr=g.attributes.normal
 for(let r=0;r<=rows;r++){const a=r*(cols+1),b=a+cols;r3rV1.fromBufferAttribute(nr,a).add(r3rV2.fromBufferAttribute(nr,b)).normalize()
  nr.setXYZ(a,r3rV1.x,r3rV1.y,r3rV1.z);nr.setXYZ(b,r3rV1.x,r3rV1.y,r3rV1.z)}
}
function r3rFlipX(g){ // mirror a geometry across X (keeps faces outward)
 g.scale(-1,1,1);const ix=g.index
 if(ix)for(let i=0;i<ix.count;i+=3){const t=ix.getX(i+1);ix.setX(i+1,ix.getX(i+2));ix.setX(i+2,t)}
 g.computeVertexNormals();return g
}
// Rounded box (centred): analytic normals, no faceted seams.
function r3rRoundBox(w,h,d,r,s){
 s=s||3;r=Math.min(r,w/2,h/2,d/2)
 const g=new THREE.BoxGeometry(w,h,d,s,s,s),p=g.attributes.position,n=g.attributes.normal
 const hx=w/2-r,hy=h/2-r,hz=d/2-r,v=r3rV1,q=r3rV2
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);q.set(Math.max(-hx,Math.min(hx,v.x)),Math.max(-hy,Math.min(hy,v.y)),Math.max(-hz,Math.min(hz,v.z)))
  v.sub(q);const L=v.length();if(L>1e-9)v.multiplyScalar(1/L);else v.set(0,0,1);n.setXYZ(i,v.x,v.y,v.z);p.setXYZ(i,q.x+v.x*r,q.y+v.y*r,q.z+v.z*r)}
 return g
}
// Ring loft along a polyline: pts [[x,y,z]|Vector3], ring(t, theta, i) -> [a, b] (a along U, b along V). Frame per ring:
// T = path tangent, U = T x ref (ref default +Z), V = U x T  (a vertical path going down: U = -X... see header).
// o: cols, ref, capA, capB (close the ends), phase. uv: u = theta/2pi, v = t. Normals face outward; seam welded.
// o.domeA / o.domeB (depth as a fraction of the end ring's mean radius, 1 = hemisphere): close that end with a
// rounded capsule dome (smooth normals, part of the same grid) instead of a flat fan cap; o.domeRings (default 4).
function r3rLoft(points,ring,o={}){
 const P=points.map(r3rVec),n=P.length,cols=o.cols||16,ref=o.ref?r3rVec(o.ref):new THREE.Vector3(0,0,1)
 const pos=[],uv=[],idx=[],T=new THREE.Vector3(),U=new THREE.Vector3(),V=new THREE.Vector3(),ab=[0,0]
 let len=0;const acc=[0];for(let i=1;i<n;i++){len+=P[i].distanceTo(P[i-1]);acc.push(len)}
 const dA=o.domeA>0?o.domeA:0,dB=o.domeB>0?o.domeB:0,dm=Math.max(2,o.domeRings||4),ph=o.phase||0,rows=[]
 const endR=(i,t)=>{let s=0;for(let j=0;j<8;j++){const r=ring(t,j/8*Math.PI*2+ph,i,ab);s+=Math.hypot(r[0],r[1])}return s/8}
 if(dA){const R=endR(0,0)*dA;for(let k=dm;k>=1;k--){const f=k/dm*Math.PI/2;rows.push([0,Math.cos(f),-R*Math.sin(f)])}}
 for(let i=0;i<n;i++)rows.push([i,1,0])
 if(dB){const R=endR(n-1,len>0?1:0)*dB;for(let k=1;k<=dm;k++){const f=k/dm*Math.PI/2;rows.push([n-1,Math.cos(f),R*Math.sin(f)])}}
 const N=rows.length
 for(const rw of rows){const i=rw[0],sc=rw[1],off=rw[2]
  T.subVectors(P[Math.min(i+1,n-1)],P[Math.max(i-1,0)]).normalize()
  U.crossVectors(T,ref);if(U.lengthSq()<1e-8)U.crossVectors(T,r3rV4.set(1,0,0));U.normalize();V.crossVectors(U,T).normalize()
  const t=len>0?acc[i]/len:0
  for(let j=0;j<=cols;j++){
   const th=j/cols*Math.PI*2+ph,r=ring(t,th,i,ab)
   const a=r[0]*sc,b=r[1]*sc,c=(r[2]||0)*sc+off
   pos.push(P[i].x+U.x*a+V.x*b+T.x*c,P[i].y+U.y*a+V.y*b+T.y*c,P[i].z+U.z*a+V.z*b+T.z*c);uv.push(j/cols,t)
  }
 }
 for(let i=0;i<N-1;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;idx.push(a,b,a+1,a+1,b,b+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();r3rWeld(g,N-1,cols)
 if(dA||dB){const nr=g.attributes.normal // dome poles: one shared outward normal
  for(const end of [0,N-1]){if(end===0&&!dA||end===N-1&&!dB)continue
   T.subVectors(P[end?n-1:Math.min(1,n-1)],P[end?Math.max(n-2,0):0]).normalize();if(!end)T.negate()
   for(let j=0;j<=cols;j++)nr.setXYZ(end*(cols+1)+j,T.x,T.y,T.z)}}
 if(o.capA&&!dA||o.capB&&!dB){ // fan caps (flat normals)
  const pos2=Array.from(g.attributes.position.array),nor2=Array.from(g.attributes.normal.array),uv2=Array.from(g.attributes.uv.array),idx2=idx.slice()
  for(const end of [0,N-1]){if(end===0&&(!o.capA||dA)||end===N-1&&(!o.capB||dB))continue
   const pe=end?n-1:0;T.subVectors(P[Math.min(pe+1,n-1)],P[Math.max(pe-1,0)]).normalize();if(end===0)T.negate()
   const c0=pos2.length/3;let cx=0,cy=0,cz=0
   for(let j=0;j<cols;j++){const k=(end*(cols+1)+j)*3;cx+=pos2[k];cy+=pos2[k+1];cz+=pos2[k+2]}
   pos2.push(cx/cols,cy/cols,cz/cols);nor2.push(T.x,T.y,T.z);uv2.push(.5,end?1:0)
   for(let j=0;j<=cols;j++){const k=(end*(cols+1)+j)*3;pos2.push(pos2[k],pos2[k+1],pos2[k+2]);nor2.push(T.x,T.y,T.z);uv2.push(j/cols,end?1:0)}
   for(let j=0;j<cols;j++)end?idx2.push(c0,c0+1+j+1,c0+1+j):idx2.push(c0,c0+1+j,c0+1+j+1)}
  const g2=new THREE.BufferGeometry()
  g2.setAttribute('position',new THREE.Float32BufferAttribute(pos2,3));g2.setAttribute('normal',new THREE.Float32BufferAttribute(nor2,3))
  g2.setAttribute('uv',new THREE.Float32BufferAttribute(uv2,2));g2.setIndex(idx2);g.dispose();return g2
 }
 return g
}
// Flat band lying on a surface: path [[x,y,z]], normals [[x,y,z]] (surface normal per point), width, thick.
// Rounded 6-sided section, width axis = tangent x normal. o.shift moves the centreline sideways; o.segs resamples.
function r3rBand3(path,normals,width,thick,o={}){
 const n=path.length,sh=o.shift||0,w=width/2,t=thick||width*.12
 const prof=[[-1,0],[-1,.6],[-.6,1],[.6,1],[1,.6],[1,0]],m=prof.length
 const pos=[],uv=[],idx=[],T=new THREE.Vector3(),N=new THREE.Vector3(),S=new THREE.Vector3(),P=new THREE.Vector3()
 for(let i=0;i<n;i++){
  const a=path[Math.max(0,i-1)],b=path[Math.min(n-1,i+1)];T.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
  N.set(normals[i][0],normals[i][1],normals[i][2]).normalize();S.crossVectors(T,N).normalize();N.crossVectors(S,T).normalize()
  P.set(path[i][0],path[i][1],path[i][2]).addScaledVector(S,sh)
  const ww=w*(o.taper?1-(1-o.taper)*i/(n-1):1)
  for(let j=0;j<=m;j++){const q=prof[j%m];pos.push(P.x+S.x*q[0]*ww+N.x*q[1]*t,P.y+S.y*q[0]*ww+N.y*q[1]*t,P.z+S.z*q[0]*ww+N.z*q[1]*t);uv.push(j/m,i/(n-1))}
 }
 for(let i=0;i<n-1;i++)for(let j=0;j<m;j++){const a=i*(m+1)+j,b=a+m+1;idx.push(a,a+1,b,a+1,b+1,b)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}

// ---------- sculpted head v2 ----------
// Parameters from sex / age / build (+ any explicit override of the returned keys).
function r3rHeadPW7(o){
 const f=o.sex==='f'||o.female?1:0,age=o.age==null?.3:o.age,b=o.build==null?.5:o.build
 const AL={ridge:'browH',tilt:'eyeTilt',lips:'lipFull',nw:'noseW'},pk=(k,v)=>o[k]!=null?o[k]:AL[k]&&o[AL[k]]!=null?o[AL[k]]:v
 return {f,age,build:b,nw:pk('nw',1),
  w:pk('w',(f?6.5:7.0)*(1+(b-.5)*.06)),h:pk('h',f?8.4:8.75),d:pk('d',f?7.6:8.0),
  jaw:pk('jaw',(f?.7:.86)+(b-.5)*.1),chin:pk('chin',f?.75:1),nose:pk('nose',f?.8:1),
  brow:pk('ridge',(f?.4:1)+age*.35),cheek:pk('cheek',f?.9:1),lips:pk('lips',f?1.15:.85),
  hollow:pk('hollow',Math.max(0,.45-b*.6)+age*.7),sq:pk('square',f?2.0:2.15),
  eyeA:pk('eyeA',.47),eyeY:pk('eyeY',.53),eyeR:pk('eyeR',.07),tilt:pk('tilt',f?.17:.11),open:pk('open',f?.5:.4)}
}
// Surface of the head at (a = angle around Y, 0 = front +Z; fy 0 chin .. 1 crown). Normalised feature space ->
// head units (x*w, fy*h, z*d). noSock skips the eye sockets (for eyeball placement).
function r3rSculpt(P,a,fy,out,noSock){
 const y=fy-.5,rr=Math.sqrt(Math.max(0,.25-y*y)),G=r3rGs,ca=Math.cos(a),sa=Math.sin(a),aa=Math.abs(a)
 let x=rr*sa,z=rr*ca
 const sq=P.sq,k=Math.pow(Math.pow(Math.abs(ca),sq)+Math.pow(Math.abs(sa),sq),-1/sq)/Math.pow(2,.5-1/sq),kk=1+(k-1)*.5;x*=kk;z*=kk
 if(z<0)z*=1+.08*r3rBand(fy,.35,.6,.82,.98)                 // fuller occiput
 if(fy<.56){const t=fy/.56;x*=P.jaw+(1-P.jaw)*Math.pow(t,.85)} // jaw taper (curved, not a straight shield line)
 if(z<0&&fy<.5)z*=.5+.5*r3rSS(0,.5,fy)                       // nape / neck pulled in
 const F=r3rSS(-.1,.6,ca)
 if(z>0){const xx=x/.5,fz=.5*(1-.5*xx*xx),fm=r3rBand(fy,.05,.22,.62,.84);if(fz>z)z+=(fz-z)*fm*.28} // broad face curve (kept soft: a flat front plane reads as a mask)
 let dz=.13*r3rSS(.34,.03,fy)*G(a,0,.6)*(fy>.01?1:0)          // lower face forward (chin under the mouth)
 let dx=0
 dz+=.036*P.brow*G(fy,.615,.03)*G(aa,.36,.24)+.014*P.brow*G(fy,.6,.03)*G(a,0,.12)
 if(!noSock)dz-=.074*G(fy,P.eyeY,.042)*G(aa,P.eyeA,.15)+.018*G(fy,P.eyeY+.035,.025)*G(aa,P.eyeA+.04,.17)
 dz+=.024*P.cheek*G(fy,.43,.045)*G(aa,.62,.18);dx+=.02*P.cheek*G(fy,.45,.06)*G(aa,1.05,.3)
 dz-=.03*P.hollow*G(fy,.31,.05)*G(aa,.78,.16)
 dx-=.016*G(fy,.66,.07)*G(aa,1.35,.3)
 const nb=r3rBand(fy,.25,.33,.575,.6)*(.18+.82*r3rSS(.57,.35,fy))   // nose bridge -> tip
 dz+=.085*P.nose*nb*G(a,0,(.065+.06*r3rSS(.48,.33,fy))*P.nw)
 dz+=.03*P.nose*G(fy,.325,.024)*G(a,0,.11*P.nw)+.018*P.nose*G(fy,.31,.02)*G(aa,.15*P.nw,.055)
 dz+=.025*P.lips*G(fy,.235,.016)*G(a,0,.24)-.017*G(fy,.212,.0065)*G(a,0,.3)+.027*P.lips*G(fy,.19,.014)*G(a,0,.2)
 dz-=.014*G(fy,.155,.014)*G(a,0,.22)+.012*G(fy,.21,.02)*G(aa,.3,.05)
 dz+=.04*P.chin*G(fy,.075,.045)*G(a,0,.3)
 x+=Math.sign(x)*dx;z+=dz*F
 out[0]=x*P.w;out[1]=fy*P.h;out[2]=z*P.d
 return out
}
function r3rSurfN(P,a,fy,p,n,noSock){ // point + outward normal
 const A=[0,0,0],B=[0,0,0],e=.004
 r3rSculpt(P,a,fy,p,noSock);r3rSculpt(P,a+e,fy,A,noSock);r3rSculpt(P,a,Math.min(1,fy+e),B,noSock)
 const ux=A[0]-p[0],uy=A[1]-p[1],uz=A[2]-p[2],vx=B[0]-p[0],vy=B[1]-p[1],vz=B[2]-p[2]
 let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const L=Math.hypot(nx,ny,nz)||1;n[0]=nx/L;n[1]=ny/L;n[2]=nz/L
}
function r3rEarGeo(P,seg){
 const g=new THREE.SphereGeometry(1,seg,Math.round(seg*1.2)),p=g.attributes.position
 for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  if(x>0)x-=x*.75*r3rGs(y,.02,.42)*r3rGs(z,.05,.36)                 // concha
  x*=.24;z*=.56;if(y<-.55)z*=1-.25*(-y-.55);p.setXYZ(i,x,y,z)}
 g.computeVertexNormals();return g
}
// Sculpted head (wave 7): ovoid skull, brow ridge, eye sockets, nose bridge/tip/wings, lips, cheekbones, jaw by
// sex/age/build, ears. Base of skull at y=0, crown at y=h, face +Z. Dense grid only where the face is.
function r3rHead2W7(o={}){
 const P=r3rHeadP(o),lod=o.lod||'run',D={hi:[.009,.035,.034,.11],run:[.03,.08,.1,.25],lo:[.05,.12,.18,.4]}[lod]||[.03,.08,.1,.25]
 const fys=r3rSteps(0,1,D[0],D[1],.04,.7,.08),half=r3rSteps(0,Math.PI,D[2],D[3],0,1.15,.25)
 const as=half.slice(1).reverse().map(v=>-v).concat(half),cols=as.length-1,rows=fys.length-1
 const pos=new Float32Array((rows+1)*(cols+1)*3),uv=new Float32Array((rows+1)*(cols+1)*2),q=[0,0,0],idx=[]
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const i=r*(cols+1)+c;r3rSculpt(P,as[c],fys[r],q);pos[i*3]=q[0];pos[i*3+1]=q[1];pos[i*3+2]=q[2];uv[i*2]=.5+as[c]/(Math.PI*2);uv[i*2+1]=fys[r]}
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,a+1,b+1,b)}
 let g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();r3rWeld(g,rows,cols)
 const ud={P,eyes:[],eyeN:[],eyeR:P.eyeR*P.w,ears:[]},p=[0,0,0],n=[0,0,0]
 for(const s of [1,-1]){r3rSurfN(P,s*P.eyeA,P.eyeY,p,n,true);const er=ud.eyeR
  ud.eyes.push([p[0]-n[0]*er*1.12,p[1]-n[1]*er*1.12,p[2]-n[2]*er*1.12]);ud.eyeN.push(n.slice())}
 if(o.ears!==false){
  const eg=r3rEarGeo(P,lod==='hi'?10:lod==='run'?7:5),es=P.h*.15,list=[g]
  for(const s of [1,-1]){r3rSurfN(P,s*(Math.PI/2+.1),.455,p,n);const e=eg.clone()
   const u=e.attributes.uv;for(let i=0;i<u.count;i++){const lp=e.attributes.position;u.setXY(i,.5+s*.25+lp.getZ(i)*.02*s,.455+lp.getY(i)*.04)}
   r3rE1.set(-.22,-s*.3,s*.05,'YXZ');r3rQ1.setFromEuler(r3rE1);r3rV1.set(p[0]+n[0]*.05*es,p[1],p[2]+n[2]*.05*es);r3rV2.set(es,es,es)
   const M=new THREE.Matrix4().compose(r3rV1,r3rQ1,r3rV2);if(s<0){r3rFlipX(e)}
   list.push([e,M]);ud.ears.push([r3rV1.x,r3rV1.y,r3rV1.z])}
  g=r3rMerge(list);list.forEach(it=>(Array.isArray(it)?it[0]:it).dispose());eg.dispose()
 }
 r3rSculpt(P,0,.325,p);ud.nose=p.slice();r3rSculpt(P,0,.212,p);ud.mouth=p.slice();r3rSculpt(P,0,.075,p);ud.chin=p.slice()
 r3rSculpt(P,0,.62,p);ud.brow=p.slice();ud.crown=[0,P.h,0];ud.neck={y:P.h*.06,z:-P.d*.08,r:P.w*.3}
 ud.surf=(a,fy,out,nrm)=>{if(nrm)r3rSurfN(P,a,fy,out,nrm);else r3rSculpt(P,a,fy,out);return out}
 g.userData=ud
 return g
}
// eyeball texture v2: calm dark iris (smaller), soft limbal ring, warm sclera shading toward the corners
function r3rEyeTex2(iris,glow){
 const key='eye2|'+iris+'|'+glow
 let t=r3rTexCache.get(key);if(t)return t
 const cv=r3rCanvas(256,128),g=cv.getContext('2d')
 const sg=g.createLinearGradient(0,0,256,0);for(const [k,c] of [[0,'#b9a898'],[.12,'#e8ddd0'],[.25,'#f1e8dc'],[.38,'#e8ddd0'],[.5,'#b9a898'],[1,'#b9a898']])sg.addColorStop(k,glow?'#2a0a0a':c)
 g.fillStyle=sg;g.fillRect(0,0,256,128)
 const cx=64,cy=64,ri=22
 const gr=g.createRadialGradient(cx,cy,3,cx,cy,ri);gr.addColorStop(0,'#000');gr.addColorStop(.3,r3rShade(iris,-.35));gr.addColorStop(.62,iris);gr.addColorStop(.86,r3rShade(iris,-.2));gr.addColorStop(1,'#0c0806')
 g.fillStyle=gr;g.beginPath();g.arc(cx,cy,ri,0,6.283);g.fill()
 g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=.8;for(let i=0;i<40;i++){const a=i/40*6.283;g.beginPath();g.moveTo(cx+Math.cos(a)*ri*.36,cy+Math.sin(a)*ri*.36);g.lineTo(cx+Math.cos(a)*ri*.9,cy+Math.sin(a)*ri*.9);g.stroke()}
 g.fillStyle='#030202';g.beginPath();g.arc(cx,cy,ri*.33,0,6.283);g.fill()
 t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding
 r3rTexCache.set(key,t)
 return t
}
// Face texture v2 in K.head2 uv space (u = .5 + angle/2pi, v = fy). Painted: skin mottling, blush (cheeks, nose, ears),
// soft socket shadow, lash line with an upward outer flick, fine-stroke brows (sword brows m / willow brows f), soft
// lips, optional beard/stubble, age lines, forehead mark, mask. eyes:'paint' also paints calm almond eyes.
function r3rFaceTex2(o={}){
 const P=r3rHeadP(o),lod=o.lod||'run'
 const key='face2|'+r3rMatKey(Object.assign({},o,{set:undefined,S:undefined}))+'|'+r3rTexSize(lod)
 let T=r3rTexCache.get(key);if(T)return T
 const H=o.size||Math.max(128,r3rTexSize(lod)>>1),W=H*2,cv=r3rCanvas(W,H),g=cv.getContext('2d'),rnd=r3rRng(o.seed||7)
 const skin=o.skin||'#d9ad82',shade=o.shade||r3rMix(r3rShade(skin,-.25),'#5a4a44',.12),blush=o.blush||(P.f?'#e08c80':'#cf8a74')
 const X=a=>(.5+a/(Math.PI*2))*W,Y=fy=>(1-fy)*H,ppa=W/(Math.PI*2),ppy=H
 const rgba=(c,a)=>{const v=r3rRgb(c).map(Math.round);return 'rgba('+v[0]+','+v[1]+','+v[2]+','+a+')'}
 const soft=(a,fy,ra,rf,col,al)=>{const x=X(a),y=Y(fy),R=Math.max(ra*ppa,rf*ppy);g.save();g.translate(x,y);g.scale(ra*ppa/R,rf*ppy/R)
  const gr=g.createRadialGradient(0,0,0,0,0,R);gr.addColorStop(0,rgba(col,al));gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(-R,-R,2*R,2*R);g.restore()}
 const path=(pts)=>{g.beginPath();pts.forEach((q,i)=>i?g.lineTo(X(q[0]),Y(q[1])):g.moveTo(X(q[0]),Y(q[1])))}
 g.fillStyle=skin;g.fillRect(0,0,W,H)
 for(let i=0;i<70;i++)soft((rnd()-.5)*6.2,rnd(),.05+rnd()*.15,.02+rnd()*.05,rnd()<.5?blush:shade,.025+rnd()*.03)
 const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,rgba(shade,.25));gr.addColorStop(.12,rgba(shade,0));gr.addColorStop(.9,rgba(shade,0));gr.addColorStop(1,rgba(shade,.45))
 g.fillStyle=gr;g.fillRect(0,0,W,H)
 for(const s of [1,-1]){
  soft(s*.6,.37,.27,.075,blush,P.f?.11:.06);soft(s*(Math.PI/2+.1),.46,.12,.05,blush,.45)
  soft(s*.13,.42,.045,.075,shade,.3);soft(s*.1,.33,.05,.022,shade,.28)             // nose sides + wings
  soft(s*.95,.55,.2,.12,shade,.14)                                                   // temples
  soft(s*(Math.PI/2+.1),.46,.04,.02,shade,.5)                       // ear concha
  soft(s*P.eyeA,P.eyeY+.005,.2,.04,shade,.22);soft(s*(P.eyeA+.05),P.eyeY+.03,.15,.018,shade,.1) // socket + lid
  soft(s*.9,.42,.25,.08,shade,.12)}
 soft(0,.325,.08,.03,blush,.35);soft(0,.6,.1,.03,blush,.12)
 soft(0,.292,.07,.012,shade,.3);soft(0,.163,.1,.016,shade,.26)                     // under the nose tip, under the lower lip
 soft(0,.45,.025,.1,'#ffffff',.08)                                                    // nose-bridge highlight
 // beard shadow / stubble
 const stub=o.stubble!=null?o.stubble:o.beardShadow!=null?o.beardShadow:(o.beard?.7:0)
 if(stub>0){const bc=o.beardColor||o.brow||'#1a1210';for(let i=0;i<900*stub;i++){const a=(rnd()-.5)*1.9,fy=.03+rnd()*.25
   const k=r3rBand(fy,0,.04,.2+.1*(Math.abs(a)>.5?1:0),.3)*(1-r3rGs(fy,.2,.025)*r3rGs(a,0,.25))*(Math.abs(a)<1.05?1:0)*(fy>.27&&Math.abs(a)>.32&&Math.abs(a)<.9?0:1)
   if(k<=0)continue;g.fillStyle=rgba(bc,.06*k*stub+.04);g.fillRect(X(a),Y(fy),1.2*W/1024,2.2*H/512)}}
 // lips
 const lc=o.lip||(P.f?'#b9524f':'#a8605a'),lw=P.f?.22:.25
 g.save();g.filter='blur('+Math.max(.6,H/400)+'px)'
 g.fillStyle=r3rShade(lc,-.08);path([[-lw,.212],[-.12,.226],[-.04,.24],[0,.232],[.04,.24],[.12,.226],[lw,.212],[0,.209]]);g.closePath();g.fill()
 g.fillStyle=lc;path([[-lw*.96,.211],[0,.208],[lw*.96,.211],[.12,.19],[0,.178],[-.12,.19]]);g.closePath();g.fill()
 g.fillStyle=rgba('#ffffff',.12);path([[-.08,.195],[0,.19],[.08,.195],[0,.186]]);g.closePath();g.fill()
 g.strokeStyle=r3rShade(lc,-.5);g.lineWidth=Math.max(1,H/300);path([[-lw,.212],[-.1,.211],[0,.209],[.1,.211],[lw,.212]]);g.stroke()
 g.restore()
 // eyes: lash line + outer flick (mesh eyes sit in the sockets); painted calm almond eyes if eyes:'paint'
 const ew=.16,eh=.022*(.6+P.open)
 for(const s of [1,-1]){
  const cx=s*P.eyeA,cy=P.eyeY,tilt=P.tilt*.12
  if(o.eyes==='paint'){
   g.fillStyle=o.eyeGlow?'#2a0c0c':'#e6dccd';path([[cx-s*ew,cy-tilt],[cx-s*ew*.4,cy+eh],[cx+s*ew*.5,cy+eh*.9+tilt],[cx+s*ew,cy+tilt*1.5],[cx+s*ew*.4,cy-eh*.7],[cx-s*ew*.4,cy-eh*.7]]);g.closePath();g.fill()
   g.fillStyle=o.eyeGlow||o.iris||'#2a1a10';g.beginPath();g.ellipse(X(cx),Y(cy+eh*.1),ew*.33*ppa,eh*1.05*ppy,0,0,6.283);g.fill()
   g.fillStyle='#060404';g.beginPath();g.ellipse(X(cx),Y(cy+eh*.1),ew*.13*ppa,eh*.45*ppy,0,0,6.283);g.fill()}
  g.strokeStyle=o.lid||'#160e0c';g.lineCap='round';g.lineWidth=Math.max(1.2,H*.011)
  if(o.eyes==='paint'){g.save();g.globalAlpha=.3;g.lineWidth=Math.max(1,H*.005);path([[cx-s*ew*.7,cy+eh*1.5],[cx,cy+eh*2.1],[cx+s*ew*.85,cy+eh*1.75+tilt]]);g.stroke();g.restore()}
  if(o.eyes==='paint')path([[cx-s*ew*.95,cy-tilt+eh*.2],[cx-s*ew*.4,cy+eh*1.05],[cx+s*ew*.5,cy+eh*.95+tilt],[cx+s*ew*1.05,cy+tilt*1.5+eh*.3],[cx+s*ew*1.28,cy+tilt*2+eh*.9]]),g.stroke()
  // brows: many fine tapered strokes along the brow path
  const bc=o.brow||'#1a1210',thick=(o.browThick==null?1:o.browThick)*(P.f?.6:1)
  const b0=[s*.1,P.f?.6:.598],b1=[s*.36,P.f?.638:.632],b2=[s*.64,P.f?.616:.648] // inner, peak, outer (sword brows rise to the temple)
  g.lineCap='round'
  g.save();g.filter='blur('+Math.max(.8,H/260)+'px)';g.strokeStyle=rgba(bc,.42);g.lineWidth=Math.max(1.5,H*.016*thick)
  path([[b0[0],b0[1]-.004],[b1[0],b1[1]-.002],[b2[0],b2[1]+.004]]);g.stroke();g.restore()
  for(let i=0;i<(lod==='hi'?340:lod==='run'?160:60);i++){const t=rnd(),u=t<.5?t*2:(t-.5)*2
   const ax=t<.5?b0[0]+(b1[0]-b0[0])*u:b1[0]+(b2[0]-b1[0])*u,ay=t<.5?b0[1]+(b1[1]-b0[1])*u:b1[1]+(b2[1]-b1[1])*u
   const wdt=.014*thick*(1-.7*t),oy=(rnd()-.5)*wdt,dir=t<.15?.9:.25
   g.strokeStyle=rgba(bc,.5+.45*rnd());g.lineWidth=Math.max(.8,H*.0036)
   g.beginPath();g.moveTo(X(ax),Y(ay+oy));g.lineTo(X(ax+s*.035*(1-dir*.5)),Y(ay+oy+.006+dir*.01));g.stroke()}
 }
 // age lines
 const ag=Math.max(0,(P.age-.45)/.55)
 if(ag>0){g.save();g.filter='blur('+Math.max(.5,H/600)+'px)';g.strokeStyle=rgba(shade,.45*ag);g.lineWidth=Math.max(1,H/350)
  for(const s of [1,-1]){path([[s*.16,.31],[s*.24,.27],[s*.29,.22],[s*.3,.18]]);g.stroke()
   for(let k=0;k<3;k++){path([[s*(P.eyeA+.17),P.eyeY+.012-k*.012],[s*(P.eyeA+.26),P.eyeY+.02-k*.02]]);g.stroke()}
   path([[s*(P.eyeA-.12),P.eyeY-.03],[s*P.eyeA,P.eyeY-.04],[s*(P.eyeA+.12),P.eyeY-.028]]);g.stroke()}
  for(let k=0;k<3;k++){path([[-.42,.7+k*.03],[0,.71+k*.03],[.42,.7+k*.03]]);g.stroke()}
  g.restore()}
 if(o.scar){g.save();g.filter='blur('+Math.max(.5,H/700)+'px)';g.strokeStyle=rgba(typeof o.scar==='string'?o.scar:r3rMix(skin,'#8a4a44',.5),.7);g.lineWidth=Math.max(1,H/220)
  path([[.78,.66],[.68,.56],[.6,.46]]);g.stroke();g.strokeStyle=rgba('#ffffff',.18);g.lineWidth=Math.max(1,H/500);path([[.775,.655],[.675,.555],[.595,.455]]);g.stroke();g.restore()}
 const mk=o.mark||o.marks
 if(mk){g.fillStyle=mk;g.beginPath();g.ellipse(X(0),Y(.69),.025*ppa,.02*ppy,0,0,6.283);g.fill()
  path([[0,.73],[.015,.705],[0,.69],[-.015,.705]]);g.closePath();g.fill()}
 if(o.mask){g.fillStyle=o.mask;path([[-1.3,.47],[-.5,.44],[0,.43],[.5,.44],[1.3,.47],[1.3,0],[-1.3,0]]);g.closePath();g.fill()}
 const map=new THREE.CanvasTexture(cv);map.encoding=THREE.sRGBEncoding;map.anisotropy=4
 let emissiveMap=null
 if(o.eyeGlow&&o.eyes==='paint'){const ec=r3rCanvas(W,H),eg=ec.getContext('2d');eg.fillStyle='#000';eg.fillRect(0,0,W,H);eg.fillStyle='#fff'
  for(const s of [1,-1]){eg.beginPath();eg.ellipse(X(s*P.eyeA),Y(P.eyeY),ew*.35*ppa,eh*1.1*ppy,0,0,6.283);eg.fill()}
  emissiveMap=new THREE.CanvasTexture(ec);emissiveMap.encoding=THREE.sRGBEncoding}
 T={map,emissiveMap}
 r3rTexCache.set(key,T)
 return T
}
// Complete head: sculpted mesh + face texture + (eyes:'mesh') eyeballs and upper/lower lids with a lash line.
function r3rHeadKitW7(o={}){
 const S=o.set||o.S||r3rShared,lod=o.lod||'run',eyes=o.eyes||(lod==='hi'?'mesh':'paint')
 const geo=r3rHead2(Object.assign({},o,{lod})),ud=geo.userData,P=ud.P
 const F=r3rFaceTex2(Object.assign({},o,{eyes,lod,set:undefined,S:undefined}))
 const grp=new THREE.Group();grp.name='r3rHead'
 const head=new THREE.Mesh(geo,S.mat('skin',{color:'#ffffff',map:F.map,emissiveMap:F.emissiveMap||undefined,emissive:F.emissiveMap?(o.eyeGlow||'#ff3b30'):undefined,lod,wrap:o.wrap}))
 head.castShadow=true;grp.add(head)
 const out={group:grp,head,geo,eyes:null,lids:null,anchors:ud,tex:F}
 if(eyes==='mesh'){
  const er=ud.eyeR,ws=lod==='hi'?18:12,list=[],lid=[]
  const th=1.02+P.open*.5,tl=2.02-P.open*.15
  for(let k=0;k<2;k++){const s=k?-1:1,c=ud.eyes[k],n=ud.eyeN[k]
   const eb=new THREE.SphereGeometry(er,ws,Math.round(ws*.7));list.push([eb,new THREE.Matrix4().makeTranslation(c[0],c[1],c[2])])
   r3rE1.set(0,s*.28,s*P.tilt,'YXZ');r3rQ1.setFromEuler(r3rE1);r3rV1.set(c[0],c[1],c[2]);r3rV2.set(1,1,1)
   const M=new THREE.Matrix4().compose(r3rV1,r3rQ1,r3rV2)
   const up=new THREE.SphereGeometry(er*1.07,ws,6,-.35,Math.PI+.7,0,th),lo=new THREE.SphereGeometry(er*1.05,ws,4,-.35,Math.PI+.7,tl,Math.PI-tl)
   const ring=[];for(let i=0;i<=12;i++){const ph=.05+i/12*(Math.PI-.1),R=er*1.07;ring.push([-R*Math.cos(ph)*Math.sin(th),R*Math.cos(th),R*Math.sin(ph)*Math.sin(th)])}
   const lash=r3rTube(ring,er*.11,{sides:5,segs:16,caps:false})
   const cA=new Float32Array(lash.attributes.position.count*3).fill(.07);lash.setAttribute('color',new THREE.BufferAttribute(cA,3))
   lid.push([up,M],[lo,M],[lash,M])}
  const eg=r3rMerge(list,{dispose:true}),lg=r3rMerge(lid,{dispose:true})
  out.eyes=new THREE.Mesh(eg,S.mat('eye',{color:'#ffffff',map:r3rEyeTex2(o.iris||'#2a1a10',o.eyeGlow?1:0),emissive:o.eyeGlow||'#000000',glow:o.eyeGlow?1.2:0}))
  out.lids=new THREE.Mesh(lg,S.mat('skin',{color:o.lidColor||r3rMix(r3rShade(o.skin||'#d9ad82',-.08),o.blush||'#cf8a74',.15),vc:true,tex:false,lod}))
  // uv of the eyeballs: SphereGeometry puts u=.25 at +Z, the eye texture's iris is at u=.25
  out.eyes.userData.noInk=true;out.lids.userData.noInk=true
  grp.add(out.eyes,out.lids)
 }
 return out
}

// ======================= wave 8: face kit v3 (soft stylised heads, painted features) =======================
// Owner: faces lead. Documented in the header (WAVE 8) and in mistcheck/r3/w8/FACES.md.

// ---------- soft skin material ----------
// Display colour = albedo mixed from a warm shadow tone to the plain albedo by a soft exposure of the summed light.
// Not tone-mapped (ACES greys and bleaches skin), never darker than the shadow tone, only partly tinted by the stage.
function r3rSkinMat(key,o,S){
 const side=o.side==='double'?THREE.DoubleSide:o.side==='back'?THREE.BackSide:THREE.FrontSide
 const m=new THREE.MeshStandardMaterial({color:new THREE.Color(o.color||'#eccbb0'),side,vertexColors:!!o.vc,roughness:1,metalness:0,envMapIntensity:0,flatShading:!!o.flat})
 m.toneMapped=false
 m.emissive=new THREE.Color(o.emissive||'#000000');m.emissiveIntensity=o.emissive?(o.glow==null?1:o.glow):0
 for(const k of ['map','alphaMap','emissiveMap'])if(o[k]&&o[k].isTexture)m[k]=o[k]
 if(o.transparent){m.transparent=true;m.opacity=o.opacity==null?1:o.opacity;m.depthWrite=o.depthWrite!==false}
 if(o.offset){m.polygonOffset=true;m.polygonOffsetFactor=-o.offset;m.polygonOffsetUnits=-o.offset}
 const rimK=o.rim===false?0:typeof o.rim==='number'?o.rim:.4
 const U={sk:{value:new THREE.Vector4(o.wrap==null?.45:o.wrap,o.edge==null?.6:o.edge,o.expo==null?2:o.expo,o.tint==null?.3:o.tint)},
  shc:{value:new THREE.Color(o.shadow||'#e2b8b0')},rk:{value:rimK}}
 m.userData.r3rSkin=U;m.userData.r3rRimK=U.rk
 m.onBeforeCompile=sh=>{
  const u=S.u
  sh.uniforms.r3rFlash=u.flash;sh.uniforms.r3rFlashC=u.flashC;sh.uniforms.r3rFade=u.fade
  sh.uniforms.r3rRimC=u.rimC;sh.uniforms.r3rRimP=u.rimP;sh.uniforms.r3rRimS=u.rimS;sh.uniforms.r3rRimK=U.rk
  sh.uniforms.r3rSk=U.sk;sh.uniforms.r3rShC=U.shc
  let f=sh.fragmentShader
  const head='uniform float r3rFlash;\nuniform vec3 r3rFlashC;\nuniform float r3rFade;\nuniform vec3 r3rRimC;\nuniform float r3rRimP;\nuniform float r3rRimS;\nuniform float r3rRimK;\n'
  f=f.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{ vec3 r3rV=normalize(vViewPosition); float r3rR=pow(1.0-clamp(dot(normal,r3rV),0.0,1.0),r3rRimP);\n totalEmissiveRadiance+=r3rRimC*(r3rR*r3rRimS*r3rRimK*(0.6+0.4*clamp(normal.y,0.0,1.0))); }')
  f=f.replace('#include <lights_physical_pars_fragment>','uniform vec4 r3rSk;\nuniform vec3 r3rShC;\n'+THREE.ShaderChunk.lights_physical_pars_fragment
   .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );','reflectedLight.directDiffuse += directLight.color*smoothstep(-r3rSk.x,r3rSk.y,dot(geometry.normal,directLight.direction));')
   .replace('reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );','reflectedLight.indirectDiffuse += irradiance;'))
  f=f.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
   'vec3 r3rL=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*RECIPROCAL_PI;\n float r3rS=dot(r3rL,vec3(0.3,0.59,0.11));\n vec3 r3rH=mix(vec3(1.0),r3rL/max(r3rS,0.001),r3rSk.w);\n float r3rT=smoothstep(0.16,0.9,1.0-exp(-r3rSk.z*r3rS));\n vec3 outgoingLight=min(mix(diffuseColor.rgb*r3rShC,diffuseColor.rgb,r3rT)*r3rH,vec3(1.0))+totalEmissiveRadiance;')
  f=f.replace('void main() {',head+'void main() {'+r3rFadeGLSL)
  f=f.replace('#include <dithering_fragment>','#include <dithering_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(r3rFlashC,1.0)).rgb,r3rFlash);')
  sh.fragmentShader=f
 }
 m.customProgramCacheKey=()=>'r3rSkin3'
 m.name='r3r:skin'
 S.mats.set(key,m)
 if(S===r3rShared&&typeof r3MatCache==='object')r3MatCache.set('r3r|'+key,m)
 return m
}

// ---------- head parameters ----------
// v3 (default): softer, shorter face — eyes just under the middle of the skull, features closer together, a small
// tapered chin. style:'classic' keeps the wave-7 sculpt and paint.
function r3rHeadP(o){
 if(o.style==='classic')return r3rHeadPW7(o)
 const f=o.sex==='f'||o.female?1:0,age=o.age==null?.3:o.age,b=o.build==null?.5:o.build,v3=o.style!=='classic'
 const AL={ridge:'browH',tilt:'eyeTilt',lips:'lipFull',nw:'noseW'},pk=(k,v)=>o[k]!=null?o[k]:AL[k]&&o[AL[k]]!=null?o[AL[k]]:v
 const sc=v3&&o.scale?o.scale:1
 const P={f,age,build:b,nw:pk('nw',1),
  w:pk('w',(f?(v3?6.6:6.5):(v3?7.1:7.0))*(1+(b-.5)*.06))*sc,h:pk('h',f?8.4:8.75)*sc,d:pk('d',f?(v3?7.3:7.6):(v3?7.7:8.0))*sc,
  jaw:pk('jaw',(f?.7:.86)+(b-.5)*.1),chin:pk('chin',f?.75:1),nose:pk('nose',f?.8:1),
  brow:pk('ridge',(f?.4:1)+age*.35),cheek:pk('cheek',f?.9:1),lips:pk('lips',f?1.15:.85),
  hollow:pk('hollow',Math.max(0,.45-b*.6)+age*.7),sq:pk('square',f?2.0:2.15),
  eyeA:pk('eyeA',v3?(f?.435:.445):.47),eyeY:pk('eyeY',v3?(f?.472:.48)+Math.max(0,age-.3)*.02:.53),eyeR:pk('eyeR',.07),tilt:pk('tilt',f?.17:.11),open:pk('open',f?.5:.4)}
 if(v3){P.v3=1
  P.browY=pk('browY',P.eyeY+(f?.097:.086));P.noseY=pk('noseY',P.eyeY-(f?.16:.168));P.mouthY=pk('mouthY',P.noseY-(f?.09:.097))
  P.soft=o.soft==null?.85:o.soft}
 return P
}
function r3rSculpt3(P,a,fy,out,base){
 const G=r3rGs,SS=r3rSS,y=fy-.5,rr=Math.sqrt(Math.max(0,.25-y*y)),ca=Math.cos(a),sa=Math.sin(a),aa=Math.abs(a)
 let x=rr*sa,z=rr*ca
 const sq=P.sq,k=Math.pow(Math.pow(Math.abs(ca),sq)+Math.pow(Math.abs(sa),sq),-1/sq)/Math.pow(2,.5-1/sq),kk=1+(k-1)*.5;x*=kk;z*=kk
 if(z<0)z*=1+.07*r3rBand(fy,.3,.6,.82,.98)                      // full round occiput
 const jw=.6+(P.jaw-.7)*.7
 if(fy<.42)x*=(jw+(1-jw)*Math.pow(fy/.42,.45))*(1+.16*G(fy,.03,.035))                       // cheeks taper to a small chin
 if(z<0&&fy<.5)z*=.5+.5*SS(0,.5,fy)                              // nape pulled in
 const F=SS(-.15,.55,ca)
 let dz=.175*Math.pow(SS(.3,.03,fy),1.3)*SS(0,.03,fy)*G(a,0,.66)   // lower face carried forward (the pole stays on the neck axis)
 dz+=.024*P.chin*G(fy,.075,.045)*G(a,0,.3)
 dz+=.012*P.cheek*G(fy,P.eyeY-.075,.06)*G(aa,.6,.22)
 dz+=.012*G(fy,.72,.1)*G(a,0,.5)                                 // rounded forehead
 if(!base){
  const ny=P.noseY,my=P.mouthY,rise=SS(P.browY-.02,ny+.02,fy)
  dz+=.082*P.nose*r3rBand(fy,ny-.012,ny+.02,P.browY-.06,P.browY-.01)*(.16+.84*rise)*G(a,0,(.05+.03*rise)*P.nw)   // low bridge to a small tip
  dz+=.024*P.nose*G(fy,ny+.012,.02)*G(a,0,.085*P.nw)+.007*P.nose*G(fy,ny+.004,.016)*G(aa,.12*P.nw,.04)
  dz-=.006*G(fy,P.eyeY,.035)*G(aa,P.eyeA-.02,.17)                // a whisper of socket and brow
  dz+=.006*P.brow*G(fy,P.browY+.005,.03)*G(aa,.34,.26)
  dz+=.01*P.lips*G(fy,my+.022,.014)*G(a,0,.2)-.006*G(fy,my,.006)*G(a,0,.24)+.011*P.lips*G(fy,my-.022,.015)*G(a,0,.17)
  dz-=.006*G(fy,my-.055,.016)*G(a,0,.2)
 }
 z+=dz*F
 out[0]=x*P.w;out[1]=fy*P.h;out[2]=z*P.d
 return out
}
function r3rSurfN3(P,a,fy,p,n,base){
 const A=[0,0,0],B=[0,0,0],e=.004,f1=Math.min(1,fy+e),sg=f1>fy?1:-1
 r3rSculpt3(P,a,fy,p,base);r3rSculpt3(P,a+e,fy,A,base);r3rSculpt3(P,a,f1>fy?f1:fy-e,B,base)
 const ux=A[0]-p[0],uy=A[1]-p[1],uz=A[2]-p[2],vx=(B[0]-p[0])*sg,vy=(B[1]-p[1])*sg,vz=(B[2]-p[2])*sg
 let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const L=Math.hypot(nx,ny,nz)
 if(L<1e-9){n[0]=0;n[1]=fy>.5?1:-1;n[2]=0}else{n[0]=nx/L;n[1]=ny/L;n[2]=nz/L}
}
// hairline (fy of the hair edge at angle a): 'round' (soft oval), 'peak' (widow's peak), 'square' (straight with
// squared temples), 'high' / 'low' shift it; a function is used as is. o.hairlineY shifts any of them.
function r3rHairline(P,o){
 const st=o.hairline||(P.f?'round':'square')
 if(typeof st==='function')return st
 const c0=(P.f?.785:.795)+(o.hairlineY||0)+(st==='high'?.035:st==='low'?-.03:0),SS=r3rSS,G=r3rGs
 return a=>{const aa=Math.abs(a)
  let y=c0-.03*SS(.1,.62,aa)
  if(st==='peak')y+=-.03*G(a,0,.085)+.012*G(aa,.32,.16)
  if(st==='square')y+=.02*G(aa,.6,.15)
  return y-.27*SS(.8,1.2,aa)+.07*G(aa,1.72,.16)-.17*SS(1.85,2.7,aa)}
}
// Sculpted head. v3: smooth planes, shading normals eased towards the featureless base and an ellipsoid (no cavity
// shadows); o.neck merges a slim rigid neck into the same mesh (vertex colours carry its soft under-chin shade).
function r3rHead2(o={}){
 if(o.style==='classic')return r3rHead2W7(o)
 const P=r3rHeadP(o),lod=o.lod||'run',v3=!!P.v3
 const D=v3?({hi:[.014,.04,.045,.12],run:[.03,.08,.1,.25],lo:[.05,.12,.18,.4]}[lod]||[.03,.08,.1,.25]):({hi:[.009,.035,.034,.11],run:[.03,.08,.1,.25],lo:[.05,.12,.18,.4]}[lod]||[.03,.08,.1,.25])
 const sc=v3?r3rSculpt3:r3rSculpt,sn=v3?r3rSurfN3:r3rSurfN
 const fys=r3rSteps(0,1,D[0],D[1],.04,.7,.08),half=r3rSteps(0,Math.PI,D[2],D[3],0,1.15,.25)
 const as=half.slice(1).reverse().map(v=>-v).concat(half),cols=as.length-1,rows=fys.length-1
 const pos=new Float32Array((rows+1)*(cols+1)*3),uv=new Float32Array((rows+1)*(cols+1)*2),q=[0,0,0],idx=[]
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const i=r*(cols+1)+c;sc(P,as[c],fys[r],q);pos[i*3]=q[0];pos[i*3+1]=q[1];pos[i*3+2]=q[2];uv[i*2]=.5+as[c]/(Math.PI*2);uv[i*2+1]=fys[r]}
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,a+1,b+1,b)}
 let g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();r3rWeld(g,rows,cols)
 if(v3){const nr=g.attributes.normal,n=[0,0,0],k=P.soft
  for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const i=r*(cols+1)+c,a=as[c],fy=fys[r]
   sn(P,a,Math.max(.002,Math.min(.998,fy)),q,n,true)
   // ellipsoid normal of the skull, mixed in on the face front for an even light falloff
   let ex=q[0]/(P.w*P.w),ey=(q[1]-P.h*.5)/(P.h*P.h)*(q[1]<P.h*.5?.3:1),ez=q[2]/(P.d*P.d);const el=Math.hypot(ex,ey,ez)||1;ex/=el;ey/=el;ez/=el
   const fw=r3rSS(-.1,.6,Math.cos(a))*r3rBand(fy,.0,.03,.8,.95)*(.4+.45*r3rSS(.3,.1,fy))
   let bx=n[0]+(ex-n[0])*fw,by=n[1]+(ey-n[1])*fw,bz=n[2]+(ez-n[2])*fw
   let x=nr.getX(i),y=nr.getY(i),z=nr.getZ(i)
   if(r===0){x=0;y=-1;z=0;bx=0;by=-1;bz=0}else if(r===rows){x=0;y=1;z=0;bx=0;by=1;bz=0}
   x+=(bx-x)*k;y+=(by-y)*k;z+=(bz-z)*k;const L=Math.hypot(x,y,z)||1;nr.setXYZ(i,x/L,y/L,z/L)}}
 const ud={P,eyes:[],eyeN:[],eyeR:P.eyeR*P.w,ears:[]},p=[0,0,0],n=[0,0,0]
 for(const s of [1,-1]){sn(P,s*P.eyeA,P.eyeY,p,n,true);const er=ud.eyeR
  ud.eyes.push([p[0]-n[0]*er*1.12,p[1]-n[1]*er*1.12,p[2]-n[2]*er*1.12]);ud.eyeN.push(n.slice())}
 const earY=v3?(P.browY+P.noseY)/2+.005:.455,list=[g]
 if(o.ears!==false){
  const eg=r3rEarGeo(P,lod==='hi'?10:lod==='run'?7:5),es=P.h*(v3?.1:.15),ea=Math.PI/2+(v3?.2:.1)
  for(const s of [1,-1]){sn(P,s*ea,earY,p,n);const e=eg.clone()
   const u=e.attributes.uv;for(let i=0;i<u.count;i++){const lp=e.attributes.position;u.setXY(i,.5+s*.25+lp.getZ(i)*.02*s,earY+lp.getY(i)*.04)}
   r3rE1.set(-.22,-s*(v3?.12:.3),s*.05,'YXZ');r3rQ1.setFromEuler(r3rE1);r3rV1.set(p[0]+n[0]*.05*es,p[1],p[2]+n[2]*.05*es);r3rV2.set(es,es,es)
   const M=new THREE.Matrix4().compose(r3rV1,r3rQ1,r3rV2);if(s<0){r3rFlipX(e)}
   list.push([e,M]);ud.ears.push([r3rV1.x,r3rV1.y,r3rV1.z])}
  eg.dispose()
 }
 // slim rigid neck (part of the head mesh): from inside the skull down and slightly back, flaring into the shoulders
 const nk=v3&&o.neck?(typeof o.neck==='object'?o.neck:{}):null
 if(nk){
  const r=nk.r||P.w*(P.f?.195:.228),len=nk.len||P.h*.52,lean=nk.lean==null?.16:nk.lean,fl=nk.flare==null?1.22:nk.flare
  const nc=lod==='hi'?16:lod==='run'?10:6,rw=lod==='hi'?6:lod==='run'?4:2,np=[],nn=[],nu=[],nc3=[],ni=[]
  const y0=P.h*.13,z0=-P.d*.075,sh=new THREE.Color(nk.shade||'#e6c4bc')
  for(let i=0;i<=rw;i++){const t=i/rw,yy=y0-(y0+len)*t,zz=z0-(len*t)*lean,k=1+(fl-1)*Math.pow(t,2.2),rx=r*k*(1+.12*Math.pow(t,3)),rz=r*.94*(1+(k-1)*.5)
   const cs=1-(1-r3rSS(.2,.95,t))*1   // under-chin shade fades out towards the collar
   for(let c=0;c<=nc;c++){const a=-Math.PI+c/nc*Math.PI*2,sa=Math.sin(a),ca=Math.cos(a)
    np.push(sa*rx,yy,zz+ca*rz);const L=Math.hypot(sa/rx,ca/rz);nn.push(sa/rx/L,.12,ca/rz/L);nu.push(.004,.004)
    nc3.push(sh.r+(1-sh.r)*cs,sh.g+(1-sh.g)*cs,sh.b+(1-sh.b)*cs)}}
  for(let i=0;i<rw;i++)for(let c=0;c<nc;c++){const a=i*(nc+1)+c,b=a+nc+1;ni.push(a,b,a+1,a+1,b,b+1)}
  const ng=new THREE.BufferGeometry()
  ng.setAttribute('position',new THREE.Float32BufferAttribute(np,3));ng.setAttribute('normal',new THREE.Float32BufferAttribute(nn,3))
  ng.setAttribute('uv',new THREE.Float32BufferAttribute(nu,2));ng.setAttribute('color',new THREE.Float32BufferAttribute(nc3,3));ng.setIndex(ni)
  list.push(ng);ud.neckGeo={r,len,lean,y0,z0,bottom:[0,-len,z0-len*lean]}
 }
 if(list.length>1){g=r3rMerge(list);list.forEach(it=>(Array.isArray(it)?it[0]:it).dispose())}
 sc(P,0,v3?P.noseY+.012:.325,p);ud.nose=p.slice();sc(P,0,v3?P.mouthY:.212,p);ud.mouth=p.slice();sc(P,0,.075,p);ud.chin=p.slice()
 sc(P,0,v3?P.browY:.62,p);ud.brow=p.slice();ud.crown=[0,P.h,0];ud.neck={y:P.h*.06,z:-P.d*.08,r:P.w*.3}
 ud.surf=(a,fy,out,nrm)=>{if(nrm)sn(P,a,fy,out,nrm);else sc(P,a,fy,out);return out}
 if(v3)ud.hairline=r3rHairline(P,o)
 ud.fringe=o.fringe||null
 g.userData=ud
 return g
}

// ---------- painted face v3 ----------
// eye shapes: w/h multipliers, tilt (outer corner lift), peak (<0: the lid peaks towards the nose), wing (lash tail),
// lash (line weight), hook (inner corner dip), iris (size)
const r3rEyeShapes={
 almond:{w:1,h:1,tilt:.1,peak:-.06,wing:.13,lash:1,hook:.03,iris:1},
 phoenix:{w:1.1,h:.8,tilt:.19,peak:-.2,wing:.26,lash:1,hook:.09,iris:.98},
 round:{w:.94,h:1.16,tilt:.04,peak:0,wing:.06,lash:.9,hook:.02,iris:1.02},
 narrow:{w:1.05,h:.66,tilt:.13,peak:-.08,wing:.16,lash:1.05,hook:.05,iris:.98},
 peach:{w:1.04,h:.94,tilt:.07,peak:.1,wing:.2,lash:1,hook:.04,iris:1},
 sharp:{w:1.02,h:.76,tilt:.15,peak:-.22,wing:.09,lash:1.1,hook:.05,iris:.98}
}
// brows: len (x eye width), thick, arch, peak (0..1 along the brow), rise (outer end above the inner), gap (extra height)
const r3rBrowStyles={
 willow:{len:1.24,thick:.92,arch:.1,peak:.6,rise:.05,gap:0},
 sword:{len:1.26,thick:1,arch:.04,peak:.78,rise:.11,gap:.005},
 straight:{len:1.12,thick:.9,arch:.03,peak:.5,rise:.03,gap:-.01},
 thick:{len:1.08,thick:1.4,arch:.06,peak:.45,rise:-.01,gap:0},
 arched:{len:1.16,thick:.7,arch:.19,peak:.52,rise:.02,gap:.02},
 soft:{len:1.1,thick:.72,arch:.07,peak:.5,rise:0,gap:.01}
}
// expressions: browIn (inner brow end up + / down -), browUp, eye (openness), smile (corner lift), mw (mouth width),
// asym (one corner higher), open (parted lips / grin), lower (lids lowered)
const r3rExprs={
 calm:{browIn:0,browUp:0,eye:1,smile:.02,mw:1,asym:0,open:0},
 gentle:{browIn:.035,browUp:.01,eye:.93,smile:.085,mw:1.06,asym:0,open:0},
 stern:{browIn:-.075,browUp:-.02,eye:.9,smile:-.025,mw:.95,asym:0,open:0},
 smirk:{browIn:-.02,browUp:0,eye:.94,smile:.045,mw:1,asym:.07,open:0},
 grin:{browIn:.02,browUp:.02,eye:.84,smile:.11,mw:1.22,asym:0,open:.6},
 serene:{browIn:.02,browUp:.01,eye:.7,smile:.04,mw:.98,asym:0,open:0},
 fierce:{browIn:-.12,browUp:-.03,eye:.86,smile:-.05,mw:1,asym:0,open:0}
}
const r3rSkinTones={porcelain:'#f7e0cf',fair:'#f4d6c0',light:'#efcaae',warm:'#e6b996',tan:'#d6a07a',bronze:'#bf845c',deep:'#96623f'}
function r3rKey3(o){
 let s=''
 for(const k of Object.keys(o).sort()){const v=o[k];if(k==='set'||k==='S'||v===undefined)continue
  s+=k+':'+(typeof v==='function'?v.toString():v&&typeof v==='object'?JSON.stringify(v):v)+';'}
 return s
}
function r3rBez(p0,c1,c2,p3,t,out){const i=1-t,a=i*i*i,b=3*i*i*t,c=3*i*t*t,d=t*t*t;out[0]=a*p0[0]+b*c1[0]+c*c2[0]+d*p3[0];out[1]=a*p0[1]+b*c1[1]+c*c2[1]+d*p3[1];return out}
// One eye in a local frame (head units, +x = outer corner, +y = up). hl = +1/-1: side of the catch-light.
function r3rEyeDraw(g,E,C,closed,hl,fine){
 const hw=E.hw,eh=E.eh,rise=hw*E.tilt,up=eh*.58,low=eh*.42
 const I=[-hw,-rise-eh*E.hook],O=[hw,rise],ch=x=>I[1]+(O[1]-I[1])*(x+hw)/(2*hw)
 const x1=-hw+2*hw*.27,x2=-hw+2*hw*.74
 const u1=[x1,ch(x1)+up/.75*(1-1.3*E.peak)],u2=[x2,ch(x2)+up/.75*(1+1.3*E.peak)]
 const l1=[x1,ch(x1)-low/.75*.92],l2=[x2,ch(x2)-low/.75*1.06]
 const T=eh*.2*E.lash,N=16
 const U=t=>r3rBez(I,u1,u2,O,t,[0,0]),Lw=t=>r3rBez(I,l1,l2,O,t,[0,0])
 const nrm=(fn,t)=>{const a=fn(Math.max(0,t-.02)),b=fn(Math.min(1,t+.02)),dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;return [-dy/L,dx/L]}
 const wingTip=[O[0]+E.wing*2*hw*Math.cos(Math.atan(E.tilt*1.6+.22)),O[1]+E.wing*2*hw*Math.sin(Math.atan(E.tilt*1.6+.22))]
 if(!closed){
  g.save();g.beginPath();g.moveTo(I[0],I[1]);g.bezierCurveTo(u1[0],u1[1],u2[0],u2[1],O[0],O[1]);g.bezierCurveTo(l2[0],l2[1],l1[0],l1[1],I[0],I[1]);g.closePath();g.clip()
  g.fillStyle=C.white;g.fillRect(-hw*1.3,-eh*1.4,hw*2.6,eh*2.8)
  const top=Math.max(u1[1],u2[1])
  let gr=g.createLinearGradient(0,top*.8,0,top*.8-eh*.62);gr.addColorStop(0,C.shadeA(.62));gr.addColorStop(1,C.shadeA(0));g.fillStyle=gr;g.fillRect(-hw*1.3,-eh*1.4,hw*2.6,eh*2.8)
  for(const c of [I,O]){gr=g.createRadialGradient(c[0],c[1],0,c[0],c[1],hw*.55);gr.addColorStop(0,C.shadeA(.3));gr.addColorStop(1,C.shadeA(0));g.fillStyle=gr;g.fillRect(-hw*1.3,-eh*1.4,hw*2.6,eh*2.8)}
  // iris: sits on the lower lid, its top under the upper lid (calm, never a staring ring of white)
  const ri=eh*.6*E.iris,ix=E.gaze||0,iy=ch(ix)-low*1.0+ri-eh*.02-(E.lower||0)*eh*.1
  gr=g.createRadialGradient(ix,iy-ri*.5,ri*.05,ix,iy,ri);gr.addColorStop(0,C.irisHi);gr.addColorStop(.55,C.iris);gr.addColorStop(.9,C.irisLo);gr.addColorStop(1,C.ring)
  g.fillStyle=gr;g.beginPath();g.arc(ix,iy,ri,0,6.2832);g.fill()
  gr=g.createRadialGradient(ix,iy,0,ix,iy,ri*.46);gr.addColorStop(0,C.pupil);gr.addColorStop(.78,C.pupil);gr.addColorStop(1,C.pupil0);g.fillStyle=gr;g.beginPath();g.arc(ix,iy,ri*.46,0,6.2832);g.fill()
  gr=g.createLinearGradient(0,iy+ri,0,iy-ri*.1);gr.addColorStop(0,'rgba(8,4,6,.72)');gr.addColorStop(1,'rgba(8,4,6,0)');g.fillStyle=gr;g.beginPath();g.arc(ix,iy,ri,0,6.2832);g.fill()
  if(C.glow){g.fillStyle=C.glow;g.globalAlpha=.55;g.beginPath();g.arc(ix,iy,ri*.8,0,6.2832);g.fill();g.globalAlpha=1}
  g.fillStyle='rgba(255,255,255,.96)';g.beginPath();g.ellipse(ix+hl*ri*.36,iy+ri*.34,ri*.27,ri*.21,hl*.5,0,6.2832);g.fill()
  g.fillStyle='rgba(255,250,240,.5)';g.beginPath();g.arc(ix-hl*ri*.4,iy-ri*.42,ri*.13,0,6.2832);g.fill()
  g.restore()
 }
 // lash line: tapered band on the upper lid, thickest two thirds out, ending in a short wing
 const upc=closed?t=>{const p=r3rBez(I,[x1,ch(x1)-low/.75*.8],[x2,ch(x2)-low/.75*.95],O,t,[0,0]);return p}:U
 const A=[],B=[]
 for(let i=0;i<=N;i++){const t=i/N,p=upc(t),n=nrm(upc,t),th=T*(.28+.72*r3rSS(0,.62,t))*(closed?1.05:1)
  A.push([p[0]-n[0]*T*.12,p[1]-n[1]*T*.12]);B.push([p[0]+n[0]*th,p[1]+n[1]*th])}
 g.fillStyle=C.lid;g.beginPath();g.moveTo(A[0][0],A[0][1]);for(let i=1;i<=N;i++)g.lineTo(A[i][0],A[i][1])
 g.lineTo(wingTip[0],wingTip[1]);for(let i=N;i>=0;i--)g.lineTo(B[i][0],B[i][1]);g.closePath();g.fill()
 if(fine&&E.lashes>0){for(const t of [.7,.82,.93]){const p=upc(t),n=nrm(upc,t),L=T*1.5*E.lashes
   g.beginPath();g.moveTo(p[0]-T*.3,p[1]+T*.5);g.lineTo(p[0]+n[0]*L+L*.55,p[1]+n[1]*L+T);g.lineTo(p[0]+T*.45,p[1]+T*.5);g.closePath();g.fill()}}
 g.lineCap='round'
 // crease (double lid) and a soft outer lower lid; no hard lower outline
 g.strokeStyle=C.creaseA(closed?.26:.4);g.lineWidth=eh*.045;g.beginPath()
 for(let i=0;i<=10;i++){const t=.14+.78*i/10,p=U(t),n=nrm(U,t),d=T+eh*(.1+.05*Math.sin(t*3.14));i?g.lineTo(p[0]+n[0]*d,p[1]+n[1]*d):g.moveTo(p[0]+n[0]*d,p[1]+n[1]*d)}
 g.stroke()
 if(!closed){
  g.strokeStyle=C.lidA(.5);g.lineWidth=eh*.045;g.beginPath();for(let i=0;i<=6;i++){const p=Lw(.62+.38*i/6);i?g.lineTo(p[0],p[1]-eh*.01):g.moveTo(p[0],p[1]-eh*.01)}g.stroke()
  g.strokeStyle=C.creaseA(.2);g.lineWidth=eh*.04;g.beginPath();for(let i=0;i<=6;i++){const p=Lw(.12+.5*i/6);i?g.lineTo(p[0],p[1]-eh*.02):g.moveTo(p[0],p[1]-eh*.02)}g.stroke()
 }
}
function r3rBrowDraw(g,B,col,rgba,pxu,fine,rnd){
 const N=20,up=[],dn=[],len=B.len,pk=B.peak
 for(let i=0;i<=N;i++){const t=i/N,x=(t-.5)*len,sh=1-Math.pow((t-pk)/(t<pk?pk:1-pk),2)
  const y=B.rise*len*(t-.5)+B.arch*len*sh+B.inY*(1-t)*(1-t),th=B.th*(t<.1?.62+.38*t/.1:1-.93*Math.pow((t-.1)/.9,1.3))
  up.push([x,y+th*.55]);dn.push([x,y-th*.45])}
 const poly=()=>{g.beginPath();g.moveTo(up[0][0],up[0][1]);for(let i=1;i<=N;i++)g.lineTo(up[i][0],up[i][1]);for(let i=N;i>=0;i--)g.lineTo(dn[i][0],dn[i][1]);g.closePath()}
 g.save();g.filter='blur('+Math.max(.5,B.th*.2*pxu).toFixed(2)+'px)';g.fillStyle=rgba(col,.6);poly();g.fill();g.restore()
 g.save();g.filter='blur('+Math.max(.3,B.th*.06*pxu).toFixed(2)+'px)';g.fillStyle=rgba(col,.9);poly();g.fill();g.restore()
 if(fine){g.lineCap='round';g.lineWidth=B.th*.11
  for(let i=0;i<70;i++){const t=rnd(),k=Math.min(N-1,(t*N)|0),u=t*N-k,x=up[k][0]+(up[k+1][0]-up[k][0])*u,y0=dn[k][1]+(dn[k+1][1]-dn[k][1])*u,y1=up[k][1]+(up[k+1][1]-up[k][1])*u,v=rnd()
   g.strokeStyle=rgba(col,.25+.3*rnd());g.beginPath();g.moveTo(x,y0+(y1-y0)*v);g.lineTo(x+B.th*(.5+.4*t),y0+(y1-y0)*v+B.th*(.32-.5*t));g.stroke()}}
}
// Face texture v3 in head2 uv space (u = .5 + angle/2pi, v = fy). Clean skin, soft blush, painted eyes with a lash
// line and catch-light, shaped brows, gradient lips, nose hints, optional scalp hair + hairline + sideburns, marks.
// Also returns .lid (closed-eye crops for the blink mesh) and .rect (their place on the head).
function r3rFaceTex3(o={}){
 const P=r3rHeadP(o),lod=o.lod||'run',q=r3rQ()
 const key='face3|'+r3rKey3(o)+'|'+q
 let T=r3rTexCache.get(key);if(T)return T
 const H=o.size||(lod==='hi'?(q==='high'?1024:q==='medium'?512:256):lod==='lo'?(q==='high'?256:128):(q==='low'?256:512)),W=H*2
 const cv=r3rCanvas(W,H),g=cv.getContext('2d'),rnd=r3rRng(o.seed||7),fine=H>=512,G=r3rGs,SS=r3rSS
 const skin=o.skin||'#eccbb0',shade=o.shade||r3rMix(r3rShade(skin,-.3),'#a8564a',.3),blush=o.blush||(P.f?'#ee9a8c':'#dc9480')
 const X=a=>(.5+a/(Math.PI*2))*W,Y=fy=>(1-fy)*H,ppa=W/(Math.PI*2),ppy=H
 const rgba=(c,a)=>{const v=r3rRgb(c).map(Math.round);return 'rgba('+v[0]+','+v[1]+','+v[2]+','+a+')'}
 const soft=(a,fy,ra,rf,col,al)=>{const x=X(a),y=Y(fy),R=Math.max(ra*ppa,rf*ppy);g.save();g.translate(x,y);g.scale(ra*ppa/R,rf*ppy/R)
  const gr=g.createRadialGradient(0,0,0,0,0,R);gr.addColorStop(0,rgba(col,al));gr.addColorStop(.5,rgba(col,al*.5));gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(-R,-R,2*R,2*R);g.restore()}
 const path=pts=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(X(p[0]),Y(p[1])):g.moveTo(X(p[0]),Y(p[1])))}
 const p0=[0,0,0],p1=[0,0,0],p2=[0,0,0]
 const met=(a,fy)=>{r3rSculpt3(P,a,fy,p0,true);r3rSculpt3(P,a+.02,fy,p1,true);r3rSculpt3(P,a,fy+.01,p2,true)
  return [Math.hypot(p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2])/.02,Math.hypot(p2[0]-p0[0],p2[1]-p0[1],p2[2]-p0[2])/.01]}
 // local frame in head units at (a,fy): +x towards +a (mirrored by mir), +y up. fn(pxPerUnit)
 const frame=(a,fy,mir,fn,ctx)=>{const m=met(a,fy),c=ctx||g;c.save();c.translate(X(a),Y(fy));c.scale(mir*ppa/m[0],-ppy/m[1]);fn(ppy/m[1]);c.restore()}
 const EX=r3rExprs[o.expr||o.expression]||r3rExprs.calm,age=P.age,ag=Math.max(0,(age-.42)/.58)
 const eyY=P.eyeY,brY=P.browY,noY=P.noseY,moY=P.mouthY
 // ---- skin ----
 g.fillStyle=skin;g.fillRect(0,0,W,H)
 soft(0,.66,.5,.12,'#fff6ea',.1)                                              // forehead light
 for(const s of [1,-1]){
  soft(s*.62,eyY-.105,.3,.075,blush,(o.blushK==null?1:o.blushK)*(P.f?.3:.15))  // cheeks
  soft(s*(Math.PI/2+.1),(brY+noY)/2,.13,.06,blush,.4);soft(s*(Math.PI/2+.1),(brY+noY)/2,.04,.022,shade,.45)   // ears
  soft(s*P.eyeA,eyY+.012,.3,.07,shade,.13)                                    // the eye sits in a faint warm shadow
  soft(s*1.12,eyY+.02,.24,.2,shade,.12)                                       // temples / side planes
  soft(s*1.2,.17,.3,.1,shade,.09)}                                            // jaw, well back
 soft(0,noY+.01,.1,.03,blush,.18);soft(0,.07,.16,.035,blush,.12)
 {const gr=g.createLinearGradient(0,Y(.05),0,Y(0));gr.addColorStop(0,rgba(shade,0));gr.addColorStop(.6,rgba(shade,.22));gr.addColorStop(1,rgba(shade,.4));g.fillStyle=gr;g.fillRect(0,Y(.075),W,H-Y(.075))
  g.fillStyle=skin;g.fillRect(0,Y(.012),W*.012,H-Y(.012))}   // a plain skin corner (back seam, under the nape): the merged neck samples it
 // ---- nose: hints only ----
 frame(0,noY,1,pu=>{const nw=P.nw
  let gr=g.createRadialGradient(0,-.06,0,0,-.06,.34*nw);gr.addColorStop(0,rgba(shade,.42));gr.addColorStop(1,rgba(shade,0));g.save();g.scale(1,.36);g.fillStyle=gr;g.fillRect(-.5,-.6,1,1.2);g.restore()
  for(const s of [1,-1]){g.save();g.translate(s*.2*nw,.0);g.rotate(s*.35);g.scale(1,.5);gr=g.createRadialGradient(0,0,0,0,0,.1);gr.addColorStop(0,rgba(r3rShade(shade,-.25),P.f?.4:.5));gr.addColorStop(1,rgba(shade,0));g.fillStyle=gr;g.fillRect(-.2,-.2,.4,.4);g.restore()}
  gr=g.createRadialGradient(-.03,.17,0,-.03,.17,.17);gr.addColorStop(0,'rgba(255,250,240,.26)');gr.addColorStop(1,'rgba(255,250,240,0)');g.fillStyle=gr;g.fillRect(-.3,-.1,.6,.5)
  // one soft side plane of the bridge
  gr=g.createLinearGradient(.05*nw,0,.3*nw,0);gr.addColorStop(0,rgba(shade,0));gr.addColorStop(.45,rgba(shade,.15));gr.addColorStop(1,rgba(shade,0))
  g.fillStyle=gr;g.fillRect(.02,.12,.34*nw,(brY-noY)*P.h*.78)
 })
 // ---- stubble / beard (smooth tone, a few fine dots when close) ----
 const stub=o.stubble!=null?o.stubble:o.beardShadow!=null?o.beardShadow:(o.beard===true?.7:0),bc=o.beardColor||o.brow||'#241815'
 if(stub>0){for(const s of [1,-1]){soft(s*.5,.1,.5,.085,bc,.13*stub);soft(s*.2,moY+.05,.2,.022,bc,.15*stub);soft(s*.95,.2,.25,.09,bc,.09*stub)}
  soft(0,.05,.3,.05,bc,.16*stub)
  if(fine)for(let i=0;i<700*stub;i++){const a=(rnd()-.5)*2,fy=.02+rnd()*(moY+.06)
   const k=(1-G(fy,moY,.03)*G(a,0,.24))*(Math.abs(a)<.3||fy<.2+.1*rnd()?1:0);if(k<=0)continue
   g.fillStyle=rgba(bc,.1*k*stub+.03);g.fillRect(X(a),Y(fy),W/1024,2*H/512)}}
 const beard=typeof o.beard==='string'?o.beard:null
 if(beard){g.save();g.filter='blur('+(H/170).toFixed(2)+'px)';g.fillStyle=rgba(bc,.86)
  if(beard==='mustache'||beard==='goatee'||beard==='full'){for(const s of [1,-1]){path([[s*.02,moY+.048],[s*.14,moY+.05],[s*.3,moY+.02],[s*.36,moY-.02],[s*.26,moY+.012],[s*.1,moY+.026],[s*.02,moY+.03]]);g.closePath();g.fill()}}
  if(beard==='goatee'||beard==='full'){path([[-.12,moY-.05],[0,moY-.04],[.12,moY-.05],[.17,.06],[0,.015],[-.17,.06]]);g.closePath();g.fill()}
  if(beard==='full'){for(const s of [1,-1]){path([[s*.3,moY+.01],[s*.52,moY-.02],[s*.86,.2],[s*1.22,.36],[s*1.3,.44],[s*1.12,.3],[s*.8,.1],[s*.4,.03],[s*.15,.05],[s*.2,moY-.05]]);g.closePath();g.fill()}}
  g.restore()}
 // ---- lips ----
 const lc=o.lip||(P.f?'#cf6a6c':'#b97a70'),lipA=(o.lipA==null?(P.f?.88:.42):o.lipA),lf=(o.lipFull||o.lips||1)*(P.f?1:.86)
 const mw=P.w*(P.f?.094:.104)*EX.mw*(o.mouthW||1)
 frame(0,moY,1,pu=>{
  const sm=EX.smile*mw*2,as=EX.asym*mw*2,ln=x=>sm*(x/mw)*(x/mw)+as*(x/mw)*.5-.012*mw*G(x,0,mw*.22),uh=.21*mw*lf,lh=.3*mw*lf,op=EX.open*.2*mw
  const N=16,top=[],bot=[],line=[]
  for(let i=0;i<=N;i++){const x=-mw+2*mw*i/N,u=Math.abs(x/mw),e=Math.pow(Math.max(0,1-u*u),.75)
   line.push([x,ln(x)]);top.push([x,ln(x)+uh*e*(.72+.28*G(u,.3,.16)-.1*G(u,0,.1))]);bot.push([x*.94,ln(x)-op*e-lh*Math.pow(Math.max(0,1-u*u*1.15),.85)])}
  const poly=(A,B)=>{g.beginPath();g.moveTo(A[0][0],A[0][1]);for(let i=1;i<=N;i++)g.lineTo(A[i][0],A[i][1]);for(let i=N;i>=0;i--)g.lineTo(B[i][0],B[i][1]);g.closePath()}
  g.save();g.filter='blur('+Math.max(.6,.035*pu).toFixed(2)+'px)'
  if(op>0){const mouth=line.map((p,i)=>[p[0]*.9,p[1]-op*Math.pow(Math.max(0,1-Math.pow(p[0]/mw,2)),.75)]);g.fillStyle='#5b2a2a';poly(line,mouth);g.fill()
   g.fillStyle='#f4ece2';poly(line.map(p=>[p[0]*.8,p[1]-.01]),mouth.map((p,i)=>[p[0]*.8,line[i][1]-(line[i][1]-p[1])*.5]));g.fill()}
  let gr=g.createLinearGradient(0,uh,0,0);gr.addColorStop(0,rgba(lc,lipA*.55));gr.addColorStop(1,rgba(r3rShade(lc,-.14),lipA));g.fillStyle=gr;poly(top,line);g.fill()
  const lo=op>0?line.map((p,i)=>[p[0]*.9,p[1]-op*Math.pow(Math.max(0,1-Math.pow(p[0]/mw,2)),.75)]):line
  gr=g.createLinearGradient(0,-op,0,-op-lh);gr.addColorStop(0,rgba(r3rShade(lc,-.06),lipA));gr.addColorStop(.55,rgba(lc,lipA*.8));gr.addColorStop(1,rgba(r3rMix(lc,skin,.45),lipA*.35));g.fillStyle=gr;poly(lo,bot);g.fill()
  g.restore()
  gr=g.createRadialGradient(0,-op-lh*.42,0,0,-op-lh*.42,mw*.4);gr.addColorStop(0,'rgba(255,246,240,'+(P.f?.3:.14)+')');gr.addColorStop(1,'rgba(255,246,240,0)');g.save();g.scale(1,.5);g.fillStyle=gr;g.fillRect(-mw,-2,2*mw,4);g.restore()
  // mouth line: soft, a little heavier in the middle, fading at the corners
  g.lineCap='round';g.strokeStyle=rgba(r3rMix(r3rShade(lc,-.55),'#3a1c1a',.5),.8);g.lineWidth=.045*mw*2;g.beginPath();line.forEach((p,i)=>{if(i<1||i>N-1)return;i===1?g.moveTo(p[0],p[1]):g.lineTo(p[0],p[1])});g.stroke()
  g.lineWidth=.03*mw*2;g.strokeStyle=rgba(r3rMix(r3rShade(lc,-.55),'#3a1c1a',.5),.5);g.beginPath();line.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke()
  for(const s of [1,-1]){gr=g.createRadialGradient(s*mw*1.04,ln(s*mw),0,s*mw*1.04,ln(s*mw),mw*.2);gr.addColorStop(0,rgba(shade,.3));gr.addColorStop(1,rgba(shade,0));g.fillStyle=gr;g.fillRect(s*mw*1.04-mw*.2,ln(s*mw)-mw*.2,mw*.4,mw*.4)}
  gr=g.createRadialGradient(0,0,0,0,0,mw*.7);gr.addColorStop(0,rgba(shade,.26));gr.addColorStop(1,rgba(shade,0));g.save();g.translate(0,-op-lh-.1*mw);g.scale(1,.3);g.fillStyle=gr;g.fillRect(-mw,-mw,2*mw,2*mw);g.restore()
 })
 // ---- age lines (kept light: they should read as kind, not worn) ----
 if(ag>0){g.save();g.filter='blur('+Math.max(.5,H/520).toFixed(2)+'px)';g.strokeStyle=rgba(shade,.38*ag+.08);g.lineWidth=Math.max(1,H/380);g.lineCap='round'
  for(const s of [1,-1]){path([[s*.19,noY+.012],[s*.27,noY-.03],[s*.31,moY+.02],[s*.31,moY-.015]]);g.stroke()
   for(let k=0;k<2;k++){path([[s*(P.eyeA+.3),eyY+.008-k*.016],[s*(P.eyeA+.38),eyY+.014-k*.026]]);g.stroke()}}
  if(ag>.5)for(let k=0;k<2;k++){path([[-.36,brY+.075+k*.032],[0,brY+.083+k*.032],[.36,brY+.075+k*.032]]);g.stroke()}
  g.restore()}
 // ---- forehead mark (huadian), scar, mole ----
 const mk=o.mark||o.marks
 if(mk)frame(0,brY+.075,1,pu=>{const st=o.markStyle||'petal';g.fillStyle=mk;g.save();g.filter='blur('+Math.max(.3,.012*pu).toFixed(2)+'px)'
  if(st==='dot'){g.beginPath();g.arc(0,0,.13,0,6.2832);g.fill()}
  else if(st==='flame'){g.beginPath();g.moveTo(0,.34);g.bezierCurveTo(.2,.1,.17,-.12,0,-.16);g.bezierCurveTo(-.17,-.12,-.2,.1,0,.34);g.fill()}
  else if(st==='plum'){for(let i=0;i<5;i++){const a=i/5*6.2832+1.5708;g.beginPath();g.ellipse(Math.cos(a)*.13,Math.sin(a)*.13,.09,.065,a,0,6.2832);g.fill()};g.fillStyle='rgba(255,236,200,.8)';g.beginPath();g.arc(0,0,.035,0,6.2832);g.fill()}
  else if(st==='moon'){g.beginPath();g.arc(0,0,.16,.6,5.7);g.arc(.08,0,.13,5.5,.8,true);g.fill()}
  else{for(const a of [1.5708,1.5708+.95,1.5708-.95]){g.beginPath();g.ellipse(Math.cos(a)*.14,Math.sin(a)*.14-.05,.15,.06,a,0,6.2832);g.fill()}}
  g.restore()})
 if(o.scar){const kind=typeof o.scar==='string'&&o.scar[0]!=='#'?o.scar:'brow',sc=typeof o.scar==='string'&&o.scar[0]==='#'?o.scar:r3rMix(skin,'#b06a62',.6)
  const pts=kind==='chin'?[[.22,.115],[.3,.085],[.36,.05]]:kind==='cheek'?[[.75,eyY-.07],[.62,eyY-.12],[.52,eyY-.16]]:[[P.eyeA+.2,brY+.07],[P.eyeA+.13,brY+.005],[P.eyeA+.08,brY-.045]]
  g.save();g.filter='blur('+Math.max(.4,H/800).toFixed(2)+'px)';g.lineCap='round';g.strokeStyle=rgba(sc,.75);g.lineWidth=Math.max(1,H/230);path(pts);g.stroke()
  g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=Math.max(.7,H/560);path(pts.map(p=>[p[0]-.006,p[1]]));g.stroke();g.restore()}
 // ---- brows ----
 const ES0=r3rEyeShapes[o.eye||o.eyeShape]||r3rEyeShapes[P.f?'almond':'sharp']
 const ehw=P.w*(P.f?.114:.108)*ES0.w*(o.eyeSize||1)
 const E={hw:ehw,eh:ehw*2*(P.f?.385:.37)*ES0.h*(.76+.48*P.open)*EX.eye*(1-ag*.1),tilt:ES0.tilt+(P.tilt-(P.f?.17:.11))*.9,peak:ES0.peak,wing:ES0.wing*(P.f?1:.55)*(o.wing==null?1:o.wing),
  lash:ES0.lash*(P.f?1:.8)*(o.lash==null?1:o.lash),hook:ES0.hook,iris:ES0.iris*(o.irisSize||1),lashes:o.lashes==null?(P.f?1:0):o.lashes,gaze:0,lower:o.expr==='serene'?1:0}
 const BS=r3rBrowStyles[o.browStyle]||r3rBrowStyles[P.f?'willow':'sword'],bcol=o.brow||'#241815'
 const BT=(o.browThick==null?1:o.browThick)*BS.thick*ehw*(P.f?.2:.25)
 for(const s of [1,-1])frame(s*(P.eyeA+.035),brY+BS.gap+EX.browUp+(o.browUp||0),s,pu=>{
  r3rBrowDraw(g,{len:BS.len*2*ehw,th:BT,arch:BS.arch,peak:BS.peak,rise:BS.rise+(o.browTilt||0),inY:EX.browIn*2*ehw},r3rMix(bcol,skin,.08),rgba,pu,fine&&lod==='hi',rnd)})
 // ---- make-up: soft colour at the outer eye ----
 const mu=o.makeup==null?(P.f?'soft':'none'):o.makeup
 if(mu&&mu!=='none'){const mc=typeof mu==='string'&&mu[0]==='#'?mu:mu==='red'?'#d0453c':mu==='rose'?'#e07a86':mu==='smoke'?'#5a4048':mu==='plum'?'#a05a78':blush,ma=mu==='soft'?.3:mu==='smoke'?.42:.5
  for(const s of [1,-1]){soft(s*(P.eyeA+.14),eyY+.02,.2,.04,mc,ma);if(mu==='red')soft(s*(P.eyeA+.25),eyY+.012,.1,.02,mc,.5)}}
 // ---- scalp hair, hairline, sideburns (painted under the 3D hair so no bare skin ever shows through it) ----
 const hl=r3rHairline(P,o)
 if(o.hair){const hc=o.hair,hpts=[];for(let i=0;i<=160;i++){const a=-Math.PI+i/160*Math.PI*2;hpts.push([a,hl(a)])}
  const fill=(dy,al,bl)=>{g.save();g.filter='blur('+bl.toFixed(2)+'px)';g.fillStyle=rgba(hc,al);g.beginPath();g.moveTo(-W*.1,-H*.1);g.lineTo(-W*.1,Y(hpts[0][1]+dy))
   for(const p of hpts)g.lineTo(X(p[0]),Y(p[1]+dy));g.lineTo(W*1.1,Y(hpts[160][1]+dy));g.lineTo(W*1.1,-H*.1);g.closePath();g.fill();g.restore()}
  fill(-.03,.2,H/36);fill(-.006,.5,H/90);fill(.008,1,H/260)
  // sideburns and the wisps in front of the ear
  const sb=o.sideburns==null?(P.f?.5:.6):o.sideburns
  if(sb>0)for(const s of [1,-1]){const a0=1.33,y0=hl(a0)+.02,y1=y0-.04-.14*sb
   g.save();g.filter='blur('+(H/150).toFixed(2)+'px)';g.fillStyle=rgba(hc,.9);path([[s*(a0-.16),y0+.05],[s*(a0+.14),y0+.04],[s*(a0+.12),y0-.05],[s*(a0+.05),y1],[s*(a0-.06),y0-.05]]);g.closePath();g.fill();g.restore()}
  // fine hairs along the front hairline
  if(fine){g.lineCap='round';const n=lod==='hi'?150:70
   for(let i=0;i<n;i++){const a=(rnd()-.5)*2.9,y=hl(a)+.004+rnd()*.012,L=.006+rnd()*rnd()*.03,dx=(a*.6+(rnd()-.5)*1.6)*.03
    g.strokeStyle=rgba(hc,.12+.3*rnd());g.lineWidth=Math.max(.7,H/700*(.7+rnd()));g.beginPath();g.moveTo(X(a),Y(y));g.quadraticCurveTo(X(a+dx*.3),Y(y-L*.6),X(a+dx),Y(y-L));g.stroke()}
   // comb lines on the scalp
   for(let i=0;i<(lod==='hi'?150:60);i++){const a=(rnd()-.5)*6.2,y=hl(a)+.015+rnd()*.06;g.strokeStyle='rgba(255,255,255,'+(.02+.04*rnd()).toFixed(3)+')';g.lineWidth=Math.max(.7,H/600);g.beginPath();g.moveTo(X(a),Y(y));g.lineTo(X(a*.97),Y(y+.06+rnd()*.1));g.stroke()}}
  // flat under-fringe so no forehead gap shows between the 3D locks
  const fr=o.fringe
  if(fr&&fr!=='none'){g.save();g.filter='blur('+(H/240).toFixed(2)+'px)';g.fillStyle=rgba(hc,.96)
   if(fr==='curtain'||fr==='whiskers')for(const s of [1,-1]){const d=fr==='curtain'?1:.45
    path([[s*.02,hl(0)+.02],[s*.16,hl(.16)-.03*d],[s*.4,hl(.4)-.075*d],[s*.66,hl(.66)-.11*d],[s*.9,hl(.9)-.1*d],[s*1.05,hl(1.05)-.03],[s*1.05,hl(1.05)+.05],[s*.4,hl(.4)+.04]]);g.closePath();g.fill()}
   else if(fr==='full'||fr==='wispy'){const d=fr==='full'?1:.5;g.globalAlpha=fr==='full'?1:.55
    const pts=[[-.72,hl(.72)+.03]];for(let i=0;i<=12;i++){const a=-.7+1.4*i/12;pts.push([a,brY+.05+(i%2?.012:0)+(1-d)*.06+.05*Math.pow(Math.abs(a)/.7,3)])}pts.push([.72,hl(.72)+.03]);path(pts);g.closePath();g.fill()}
   else if(fr==='side'||fr==='sideR'){const s=fr==='side'?1:-1
    path([[-s*.3,hl(.3)+.03],[-s*.2,hl(.2)-.02],[s*.1,hl(.1)-.085],[s*.5,hl(.5)-.14],[s*.86,hl(.86)-.12],[s*1.05,hl(1.05)-.03],[s*1.05,hl(1.05)+.05]]);g.closePath();g.fill()
    path([[-s*.3,hl(.3)+.03],[-s*.55,hl(.55)-.05],[-s*.9,hl(.9)-.08],[-s*1.05,hl(1.05)-.03],[-s*1.05,hl(1.05)+.05]]);g.closePath();g.fill()}
   g.restore()}
  // a soft cast shadow under the hair edge seats it on the forehead
  {g.save();g.globalCompositeOperation='multiply';g.filter='blur('+(H/70).toFixed(2)+'px)';g.strokeStyle=rgba(r3rMix(skin,shade,.75),.55);g.lineWidth=H*.03;g.beginPath()
   for(let i=30;i<=130;i++){const p=hpts[i];i===30?g.moveTo(X(p[0]),Y(p[1]-.012)):g.lineTo(X(p[0]),Y(p[1]-.012))}g.stroke();g.restore()
   fill(.012,1,H/300)}
 }
 // ---- eyes (painted last); the closed-eye crops for the blink mesh are cut from the canvas just before ----
 const eC={white:o.eyeGlow?'#3a1414':'#f6efe8',iris:o.iris||'#3a2418',lid:o.lid||r3rMix(bcol,'#140a0a',.55),pupil:'rgba(10,6,6,.96)',pupil0:'rgba(10,6,6,0)',
  shadeA:a=>rgba(r3rMix(shade,'#5a3038',.5),a),creaseA:a=>rgba(r3rMix(shade,'#7a3c34',.45),a),lidA:a=>rgba(r3rMix(bcol,'#3a1c1a',.5),a),glow:o.eyeGlow?rgba(o.eyeGlow,1):null}
 {const ic=o.eyeGlow||eC.iris;eC.iris=ic;eC.irisHi=r3rMix(r3rShade(ic,.42),'#c98a5a',o.eyeGlow?0:.3);eC.irisLo=r3rShade(ic,-.35);eC.ring=r3rShade(ic,-.7)}
 const da0=.34*E.hw/(P.w*.114)+.05,da1=.44*E.hw/(P.w*.114)+.12,df0=E.eh/P.h*.9+.012,df1=E.eh/P.h*1.15+.02
 const rw=Math.ceil((da0+da1)*ppa)+2,rh=Math.ceil((df0+df1)*ppy)+2
 let lid=null,rect=null
 if(o.blink!==false&&lod!=='lo'){
  const lc2=r3rCanvas(rw*2,rh),lg=lc2.getContext('2d')
  rect=[]
  for(let k=0;k<2;k++){const s=k?-1:1,aL=s>0?P.eyeA-da0:-P.eyeA-da1,x0=Math.round(X(aL)),y0=Math.round(Y(eyY+df1))
   lg.drawImage(cv,x0,y0,rw,rh,k*rw,0,rw,rh)
   rect.push({a0:(x0/W-.5)*Math.PI*2,a1:((x0+rw)/W-.5)*Math.PI*2,f1:1-y0/H,f0:1-(y0+rh)/H,u0:k*.5,u1:k*.5+.5})
   const m=met(s*P.eyeA,eyY);lg.save();lg.beginPath();lg.rect(k*rw,0,rw,rh);lg.clip();lg.translate(k*rw+X(s*P.eyeA)-x0,Y(eyY)-y0);lg.scale(s*ppa/m[0],-ppy/m[1]);r3rEyeDraw(lg,E,eC,true,-s,fine);lg.restore()}
  lid=new THREE.CanvasTexture(lc2);lid.encoding=THREE.sRGBEncoding;lid.generateMipmaps=false;lid.minFilter=THREE.LinearFilter
 }
 for(const s of [1,-1])frame(s*P.eyeA,eyY,s,pu=>r3rEyeDraw(g,E,eC,false,-s,fine))
 if(o.mole)frame((o.mole==='R'?-1:1)*(P.eyeA+.2),eyY-.05,1,()=>{g.fillStyle=rgba('#3a1e18',.8);g.beginPath();g.arc(0,0,.05,0,6.2832);g.fill()})
 if(o.mask){g.fillStyle=o.mask;path([[-1.4,noY+.11],[-.5,noY+.09],[0,noY+.085],[.5,noY+.09],[1.4,noY+.11],[1.4,0],[-1.4,0]]);g.closePath();g.fill()}
 const map=new THREE.CanvasTexture(cv);map.encoding=THREE.sRGBEncoding;map.anisotropy=4
 let emissiveMap=null
 if(o.eyeGlow){const ec=r3rCanvas(W>>1,H>>1),eg=ec.getContext('2d');eg.fillStyle='#000';eg.fillRect(0,0,W>>1,H>>1);eg.fillStyle='#fff';eg.scale(.5,.5)
  for(const s of [1,-1]){const m=met(s*P.eyeA,eyY),ri=E.eh*.5;eg.beginPath();eg.ellipse(X(s*P.eyeA),Y(eyY),ri*ppa/m[0],ri*ppy/m[1],0,0,6.2832);eg.fill()}
  emissiveMap=new THREE.CanvasTexture(ec);emissiveMap.encoding=THREE.sRGBEncoding}
 T={map,emissiveMap,lid,rect,eye:E}
 r3rTexCache.set(key,T)
 return T
}
// Complete head. v3: one mesh (head + ears + optional neck) with the painted face; a tiny lid mesh that is only drawn
// while the eyes are closed gives the blink (no texture upload, no material change).
function r3rHeadKit(o={}){
 const S=o.set||o.S||r3rShared,lod=o.lod||'run',v3=o.style!=='classic'
 if(!v3)return r3rHeadKitW7(o)
 const geo=r3rHead2(Object.assign({},o,{lod})),ud=geo.userData,P=ud.P
 const to=Object.assign({},o,{lod,set:undefined,S:undefined,neck:undefined,eyes:undefined,wrap:undefined,soft:undefined});delete to.set;delete to.S
 const F=r3rFaceTex3(to)
 const grp=new THREE.Group();grp.name='r3rHead'
 const mo={color:'#ffffff',map:F.map,emissiveMap:F.emissiveMap||undefined,emissive:F.emissiveMap?(o.eyeGlow||'#ff3b30'):undefined,glow:F.emissiveMap?1.1:undefined,lod,vc:!!ud.neckGeo||undefined,shadow:o.shadow}
 const head=new THREE.Mesh(geo,S.mat('skin',mo))
 head.castShadow=true;grp.add(head)
 const out={group:grp,head,geo,eyes:null,lids:null,anchors:ud,tex:F,matOpts:mo,blinkMesh:null,hairline:ud.hairline,setEyes:()=>{}}
 if(F.lid){
  const cols=lod==='hi'?8:5,rows=lod==='hi'?4:3,pos=[],nor=[],uv=[],idx=[],p=[0,0,0],n=[0,0,0]
  F.rect.forEach((R,k)=>{const b=pos.length/3
   for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const a=R.a0+(R.a1-R.a0)*c/cols,fy=R.f0+(R.f1-R.f0)*r/rows;r3rSurfN3(P,a,fy,p,n)
    pos.push(p[0]+n[0]*.03,p[1]+n[1]*.03,p[2]+n[2]*.03);uv.push(R.u0+(R.u1-R.u0)*c/cols,r/rows)
    r3rSurfN3(P,a,fy,p,n,true);nor.push(n[0],n[1],n[2])}
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=b+r*(cols+1)+c,d=a+cols+1;idx.push(a,a+1,d,a+1,d+1,d)}})
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));lg.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));lg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));lg.setIndex(idx)
  const lm=new THREE.Mesh(lg,S.mat('skin',{color:'#ffffff',map:F.lid,lod,offset:2,shadow:o.shadow}))
  lm.visible=false;lm.userData.noInk=true;lm.userData.noGhost=true;lm.userData.r3rKeep=true;lm.name='r3rBlink';grp.add(lm);out.blinkMesh=lm
  // blink: closed ~110 ms every 3-6 s (sometimes twice). Driven from the head's own render callback: no caller code.
  const st={mode:o.eyesClosed?'closed':'auto',ph:((o.seed||7)*.731)%5,per:3.4+(((o.seed||7)*.377)%1)*2.4}
  if(st.mode==='closed')lm.visible=true
  head.onBeforeRender=()=>{if(st.mode!=='auto')return;const t=((typeof r3PaceClock==='function'?r3PaceClock():performance.now())*.001+st.ph)%st.per;const c=t<.11||(st.per>4.6&&t>.3&&t<.4);if(c!==lm.visible)lm.visible=c}
  out.setEyes=m=>{st.mode=m==='closed'||m==='open'?m:'auto';lm.visible=st.mode==='closed'}
 }
 return out
}

// ---------- front hair ----------
// One tapered lock: path (Vector3[]), outward normals (Vector3[]), o: w0, w1 (root / tip width), thick, belly, sides.
// An open arc section (hair materials are double sided), uv: u across, v root -> tip.
function r3rLock(path,nrm,o={}){
 const n=path.length,sides=Math.max(1,o.sides||3),w0=o.w0==null?.8:o.w0,w1=o.w1==null?.06:o.w1,th=o.thick==null?.3:o.thick,bel=o.belly==null?.25:o.belly
 const pos=[],nor=[],uv=[],idx=[],T=new THREE.Vector3(),S=new THREE.Vector3(),N=new THREE.Vector3()
 for(let i=0;i<n;i++){const t=i/(n-1),a=path[Math.max(0,i-1)],b=path[Math.min(n-1,i+1)]
  T.subVectors(b,a).normalize();N.copy(nrm[i]).addScaledVector(T,-nrm[i].dot(T));if(N.lengthSq()<1e-8)N.set(0,0,1);N.normalize();S.crossVectors(T,N).normalize()
  const w=(w0+(w1-w0)*Math.pow(t,o.taper||1.25))*(1+bel*Math.sin(Math.PI*Math.min(1,t*1.15)))*(.3+.7*r3rSS(0,.22,t))*.5,h=th*(1-.75*t)*(w/(w0*.5+1e-6))**.5
  for(let j=0;j<=sides;j++){const ph=Math.PI*(j/sides),c=Math.cos(ph),s=Math.sin(ph)
   pos.push(path[i].x+S.x*c*w+N.x*s*h,path[i].y+S.y*c*w+N.y*s*h,path[i].z+S.z*c*w+N.z*s*h)
   const nx=S.x*c*.55+N.x*(.45+s),ny=S.y*c*.55+N.y*(.45+s),nz=S.z*c*.55+N.z*(.45+s),L=Math.hypot(nx,ny,nz)||1;nor.push(nx/L,ny/L,nz/L);uv.push(j/sides*.5,t)}}
 for(let i=0;i<n-1;i++)for(let j=0;j<sides;j++){const a=i*(sides+1)+j,b=a+sides+1;idx.push(a,b,a+1,a+1,b,b+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx)
 return g
}
// Lock path on a head: control points [a, fy, lift] on the skin (lift = units off the surface), then o.hang units of
// free fall from the last one (o.drift [x,z] pushes the fall, o.curl bends its tip inward). -> {path, nrm}
function r3rLockPath(head,cp,o={}){
 const U=head.userData,pts=[],nr=[],p=[0,0,0],n=[0,0,0]
 for(const c of cp){U.surf(c[0],Math.max(.002,Math.min(.998,c[1])),p,n);const l=c[2]==null?.15:c[2];pts.push(new THREE.Vector3(p[0]+n[0]*l,p[1]+n[1]*l,p[2]+n[2]*l));nr.push(new THREE.Vector3(n[0],n[1],n[2]))}
 if(o.hang>0){const k=o.hangSegs||3,last=pts[pts.length-1],dir=last.clone().sub(pts[pts.length-2]).normalize(),nl=nr[nr.length-1].clone(),dr=o.drift||[0,0],dn=new THREE.Vector3(dr[0],-1,dr[1]).normalize()
  let q=last
  for(let i=1;i<=k;i++){dir.lerp(dn,.6).normalize();q=q.clone().addScaledVector(dir,o.hang/k)
   if(o.curl)q.addScaledVector(nl,-o.curl*Math.pow(i/k,2)*o.hang*.25)
   pts.push(q);nr.push(new THREE.Vector3(nl.x,.05,nl.z).normalize())}}
 const N=o.segs||8,crv=new THREE.CatmullRomCurve3(pts,false,'centripetal'),path=[],nrm=[],m=pts.length-1
 for(let i=0;i<=N;i++){const t=i/N;path.push(crv.getPoint(t));const f=t*m,i0=Math.min(m-1,Math.floor(f));nrm.push(nr[i0].clone().lerp(nr[i0+1],f-i0).normalize())}
 return {path,nrm}
}
function r3rHairLock(head,o={}){const L=r3rLockPath(head,o.pts,o);return r3rLock(L.path,L.nrm,o)}
// Fringe / front hair as merged lock geometry (use the hero's hair material; merge it into the hair mesh).
// style: 'curtain' (centre part sweeping to the temples), 'whiskers' (two long thin locks framing the face),
// 'wispy' (thin air bangs), 'full' (straight bangs to the brow), 'side' / 'sideR' (swept to one side), 'none'.
function r3rFringe(head,o={}){
 const U=head.userData,P=U.P,lod=o.lod||'run',st=o.style||U.fringe||'curtain',hl=U.hairline||(a=>.78),rnd=r3rRng(o.seed||5)
 const hi=lod==='hi',lo=lod==='lo',segs=hi?9:lo?3:5,sides=hi?4:lo?1:2,L=[],k=o.len==null?1:o.len,wk=o.w==null?1:o.w,lf=o.lift==null?1:o.lift,eY=P.eyeY,bY=P.browY
 const add=(pts,w0,w1,ex)=>L.push(r3rHairLock(head,Object.assign({pts,w0:w0*wk,w1,segs,sides,thick:.34*lf},ex||{})))
 if(st==='curtain'){for(const s of [1,-1]){
   add([[s*.03,hl(0)+.06,.1],[s*.2,hl(.2)+.0,.3*lf],[s*.5,hl(.5)-.075*k,.34*lf],[s*.82,hl(.82)-.1*k,.26*lf],[s*1.02,eY+.075,.16]],1.35,.12,{hang:1.5*k,drift:[s*.02,.12],curl:.5})
   add([[s*.1,hl(.1)+.1,.12],[s*.36,hl(.36)+.03,.36*lf],[s*.7,hl(.7)-.03*k,.34*lf],[s*1.0,hl(1.0)-.04,.25*lf],[s*1.16,eY+.1,.18]],1.5,.14,{hang:.9*k,drift:[0,.05]})
   if(!lo)add([[s*.02,hl(0)+.03,.06],[s*.12,hl(.12)-.035*k,.2*lf],[s*.3,hl(.3)-.1*k,.24*lf],[s*.47,hl(.47)-.17*k,.2*lf]],.5,.04)}}
 else if(st==='whiskers'){for(const s of [1,-1]){
   add([[s*.3,hl(.3)+.04,.05],[s*.42,hl(.42)-.04,.2*lf],[s*.62,bY+.03,.3*lf],[s*.8,eY+.0,.3*lf]],.4,.04,{hang:3.0*k,drift:[s*.02,.08],curl:.3,hangSegs:4,thick:.2})
   add([[s*.62,hl(.62)+.05,.06],[s*.82,hl(.82)-.02,.18*lf],[s*1.02,hl(1.02)-.04,.2*lf],[s*1.14,eY+.1,.16]],.7,.07,{hang:1.0*k,thick:.2})
   if(!lo)add([[s*.36,hl(.36)+.03,.05],[s*.5,hl(.5)-.04,.16*lf],[s*.7,bY+.06,.2*lf]],.22,.03,{thick:.14})}}
 else if(st==='wispy'||st==='full'){const n=st==='full'?(hi?11:lo?4:7):(hi?7:lo?3:5),full=st==='full'
  for(let i=0;i<n;i++){const u=n>1?i/(n-1):.5,a=(u-.5)*(full?1.5:1.1)+(rnd()-.5)*.04,end=bY+(full?.035:.06)+(rnd()-.5)*.03+.05*Math.pow(Math.abs(a)/.75,2)
   add([[a*1.0,hl(a)+.05,.1],[a*1.02,hl(a)-.03,(full?.34:.26)*lf],[a,(hl(a)+end)/2-.01,(full?.36:.28)*lf],[a*.96,end,.2*lf]],full?.95:.42,full?.2:.04)}
  for(const s of [1,-1])add([[s*.5,hl(.5)+.08,.12],[s*.8,hl(.8)+.0,.32*lf],[s*1.05,hl(1.05)-.03,.26*lf],[s*1.18,eY+.09,.18]],1.4,.12,{hang:1.1*k,drift:[0,.05]})}
 else if(st==='side'||st==='sideR'){const s=st==='side'?1:-1,pa=-s*.3
  add([[pa,hl(pa)+.07,.1],[pa+s*.25,hl(.05)-.02,.32*lf],[s*.35,hl(.35)-.1*k,.36*lf],[s*.75,hl(.75)-.12*k,.28*lf],[s*1.02,eY+.08,.16]],1.5,.12,{hang:1.4*k,drift:[s*.02,.1],curl:.4})
  add([[pa+s*.06,hl(pa)+.11,.12],[s*.2,hl(.2)+.03,.38*lf],[s*.62,hl(.62)-.03*k,.36*lf],[s*1.0,hl(1)-.04,.26*lf],[s*1.16,eY+.1,.18]],1.6,.14,{hang:.8*k})
  add([[pa-s*.04,hl(pa)+.07,.1],[-s*.55,hl(.55)-.03,.3*lf],[-s*.9,hl(.9)-.07,.26*lf],[-s*1.1,eY+.09,.16]],1.3,.12,{hang:1.0*k})}
 if(!L.length)return new THREE.BufferGeometry()
 return r3rMerge(L,{dispose:true})
}
// Side locks (bin fa): a long lock from each temple down in front of the ear. o: len (free length), w, a, fy, curl,
// drift [x,z], side ('L'|'R'|both), n (locks per side).
function r3rSideLocks(head,o={}){
 const U=head.userData,P=U.P,lod=o.lod||'run',hi=lod==='hi',lo=lod==='lo',L=[],a0=o.a==null?1.13:o.a,fy=o.fy==null?P.eyeY+.14:o.fy,len=o.len==null?5:o.len
 for(const s of [1,-1]){if(o.side&&(o.side==='L')!==(s>0))continue
  for(let i=0;i<(o.n||1);i++){const da=i*.1,dl=1-i*.22
   L.push(r3rHairLock(head,{pts:[[s*(a0+da),fy+.03,.12],[s*(a0+da+.04),fy-.07,.24],[s*(a0+da+.05),P.eyeY-.02,.26],[s*(a0+da+.03),P.eyeY-.14,.2]],hang:len*dl,drift:o.drift||[s*.03,.06],curl:o.curl==null?.3:o.curl,
    hangSegs:hi?5:3,segs:hi?12:lo?4:7,sides:hi?4:lo?1:2,w0:(o.w||.62)*(1-i*.2),w1:.05,thick:.26,belly:.12}))}}
 return r3rMerge(L,{dispose:true})
}
// Temple hair: short flat locks from the hairline corner swept back over the temple to the ear (hides the cap edge).
function r3rTempleHair(head,o={}){
 const U=head.userData,P=U.P,lod=o.lod||'run',hi=lod==='hi',lo=lod==='lo',hl=U.hairline||(a=>.78),L=[],n=o.n||(hi?3:lo?1:2),eY=P.eyeY
 for(const s of [1,-1])for(let i=0;i<n;i++){const d=i*.07
  L.push(r3rHairLock(head,{pts:[[s*(.66+d),hl(.66+d)+.06,.06],[s*(.92+d),hl(.92+d)+.0,.2],[s*(1.2+d*.6),eY+.14-d*.3,.2],[s*(1.5+d*.5),eY+.1-d*.4,.1]],w0:(o.w||.85)*(1-i*.12),w1:.1,thick:.2,belly:.2,segs:hi?8:lo?3:5,sides:hi?3:lo?1:2}))}
 return r3rMerge(L,{dispose:true})
}
// Sideburns as geometry (the painted ones are the headKit option `sideburns`): a short tapered lock before each ear.
function r3rSideburns(head,o={}){
 const U=head.userData,P=U.P,lod=o.lod||'run',hi=lod==='hi',lo=lod==='lo',hl=U.hairline||(a=>.78),L=[],len=o.len==null?1:o.len,a0=o.a==null?1.3:o.a
 for(const s of [1,-1])L.push(r3rHairLock(head,{pts:[[s*a0,hl(a0)+.05,.05],[s*(a0+.02),hl(a0)-.03,.14],[s*(a0+.02),P.eyeY-.01*len,.14],[s*(a0-.02),P.eyeY-.085*len,.06]],w0:o.w||.6,w1:.05,thick:.16,belly:.1,segs:hi?6:lo?2:4,sides:hi?3:lo?1:2}))
 return r3rMerge(L,{dispose:true})
}
// Slim skinned neck (alternative to the rigid headKit neck): chest -> neck -> head, tucked into the skull.
function r3rNeck(R,o={}){
 const f=o.sex==='f'||o.female,r=o.r||(f?1.36:1.68)
 return r3rLimb(R,{chain:['chest','neck','head'],r:[[0,r*1.55],[.4,r*1.08],[.72,r],[1,r*1.02]],sz:.94,post:o.post==null?1.6:o.post,material:o.material,bones:['chest','neck','head'],lod:o.lod,caps:false})
}


// ---------- hands ----------
// Finger curls per pose: [mcp, pip, dip] for index, middle, ring, little; spread; thumb [abduction 0..1, c1, c2, c3].
const r3rHandPoses={
 open:{f:[[.08,.06,.04],[.06,.05,.03],[.08,.06,.04],[.12,.08,.05]],sp:.14,th:[.95,.1,.1,.1]},
 relaxed:{f:[[.3,.4,.25],[.38,.48,.3],[.45,.55,.32],[.55,.6,.35]],sp:.05,th:[.5,.25,.25,.2]},
 fist:{f:[[1.45,1.75,1.0],[1.5,1.75,1.0],[1.55,1.75,1.0],[1.6,1.7,1.0]],sp:0,th:[.2,.75,.8,.5]},
 grip:{f:[[1.05,1.5,.85],[1.15,1.5,.85],[1.25,1.5,.85],[1.35,1.45,.85]],sp:0,th:[.35,.6,.55,.35]},
 sword:{f:[[0,.03,.02],[0,.03,.02],[1.55,1.8,1.0],[1.6,1.75,1.0]],sp:-.02,th:[.2,.85,.85,.5]},
 fan:{f:[[.5,.5,.3],[.8,.85,.45],[1.0,1.0,.5],[1.15,1.05,.5]],sp:.04,th:[.65,.35,.15,.1]},
 palm:{f:[[0,0,0],[0,0,0],[0,0,0],[0,0,0]],sp:0,th:[.15,.1,.05,.05]},
 claw:{f:[[.2,.9,.7],[.2,.9,.7],[.25,.9,.7],[.3,.9,.7]],sp:.15,th:[.8,.3,.5,.5]},
 pinch:{f:[[.75,.7,.35],[.45,.5,.3],[.5,.55,.3],[.6,.6,.35]],sp:.04,th:[.6,.55,.35,.25]}
}
r3rHandPoses.palmSalute=r3rHandPoses.palm
// Hand geometry (static, attach to the rig's hand bone): wrist at the origin, fingers along -Y, palm faces the body
// (left hand: palm -X, thumb +Z). o: side 'L'|'R', pose (name or {f,sp,th}), len (hand length, default 7), female,
// lod, wrist (stub that overlaps the forearm, default true). userData: grip {p, axis}, tips [[x,y,z] x5], palm [x,y,z].
function r3rHand(o={}){
 const L=o.len||7,lod=o.lod||'run'
 let P=typeof o.pose==='object'?o.pose:r3rHandPoses[o.pose||'relaxed']||r3rHandPoses.relaxed
 if(P===r3rHandPoses.grip&&o.gripR){const k=Math.max(.65,Math.min(1.3,.09*L/o.gripR));P={f:P.f.map(f=>[f[0]*(.7+.3*k),f[1]*k,f[2]*k]),sp:0,th:P.th,grip:true}}
 const fem=o.female||o.sex==='f'?1:0,rk=fem?.84:1,cs=lod==='hi'?3:lod==='run'?2:1,rs=lod==='hi'?8:lod==='run'?6:5
 const list=[],ud={tips:[],grip:{p:[-.13*L,-.6*L,0],axis:[0,0,1]},palm:[-.08*L,-.3*L,0]}
 const add=(g,pos,q)=>{list.push([g,new THREE.Matrix4().compose(pos,q||r3rQ1.identity(),r3rV4.set(1,1,1))])}
 // palm: rounded slab tapering toward the wrist + thenar pad
 const palm=r3rRoundBox(.15*L*rk,.52*L,.42*L*rk,.065*L*rk,lod==='lo'?1:3),pp=palm.attributes.position
 for(let i=0;i<pp.count;i++){const y=pp.getY(i),t=.5-y/(.52*L);pp.setZ(i,pp.getZ(i)*(.82+.18*Math.min(1,t*1.4)));if(pp.getX(i)<0)pp.setX(i,pp.getX(i)*(1-.25*r3rGs(y,0,.12*L)))}
 palm.computeVertexNormals()
 add(palm,new THREE.Vector3(0,-.26*L,0))
 {const th=new THREE.SphereGeometry(1,rs,rs-2);th.scale(.07*L*rk,.15*L,.09*L*rk);add(th,new THREE.Vector3(-.045*L,-.2*L,.12*L*rk))}
 if(o.wrist!==false){const w=new THREE.CapsuleGeometry(.1*L*rk,.12*L,cs,rs);w.scale(.75,1,1);add(w,new THREE.Vector3(0,.02*L,0))}
 const fl=[.42,.46,.43,.35],fz=[.15,.05,-.05,-.145],fy=[0,-.015,-.005,.035],fr=[.05,.052,.048,.042],ph=[.45,.31,.24],spk=[-1.2,-.3,.5,1.3]
 const d=new THREE.Vector3(),p=new THREE.Vector3(),c=new THREE.Vector3(),Y=new THREE.Vector3(0,1,0),q=new THREE.Quaternion(),ax=new THREE.Vector3(),k3=new THREE.Vector3()
 const lo=lod==='lo'
 for(let f=0;f<4;f++){
  const len=fl[f]*L*(fem?1.04:1),rad=fr[f]*L*rk
  p.set(-.01*L,(-.5+fy[f])*L,fz[f]*L*rk);let th=0
  for(let j=0;j<3;j++){
   th+=P.f[f][j]
   d.set(0,-1,0).applyAxisAngle(r3rV4.set(1,0,0),spk[f]*P.sp).applyAxisAngle(r3rV4.set(0,0,1),-th)
   const l=len*ph[j],r=rad*(1-.1*j)
   if(!lo||j===0){const cap=new THREE.CapsuleGeometry(r,Math.max(.01,lo?len-2*r:l-r*.6),cs,rs);c.copy(p).addScaledVector(d,lo?len/2:l/2);q.setFromUnitVectors(Y,d);add(cap,c.clone(),q.clone())}
   p.addScaledVector(d,l)
  }
  ud.tips.push([p.x,p.y,p.z])
 }
 {const th=P.th,dAd=new THREE.Vector3(-.15,-.9,.4).normalize(),dAb=new THREE.Vector3(-.3,-.35,.88).normalize(),n=new THREE.Vector3(-.62,-.25,-.75).normalize()
  d.copy(dAd).lerp(dAb,th[0]).normalize();p.set(-.03*L,-.1*L,.15*L*rk)
  const tl=[.2,.17,.14]
  for(let j=0;j<3;j++){
   ax.crossVectors(d,n);if(ax.lengthSq()>1e-8){ax.normalize();d.applyAxisAngle(ax,th[j+1])}
   const l=tl[j]*L,r=(.068-.008*j)*L*rk
   if(!lo||j<2){const cap=new THREE.CapsuleGeometry(r,Math.max(.01,l-r*.6),cs,rs);c.copy(p).addScaledVector(d,l/2);q.setFromUnitVectors(Y,d);add(cap,c.clone(),q.clone())}
   p.addScaledVector(d,l)}
  ud.tips.unshift([p.x,p.y,p.z])}
 if(P.grip&&o.gripR)ud.grip={p:[-(.04*L+o.gripR),-.6*L,0],axis:[0,0,1],r:o.gripR}
 if(P===r3rHandPoses.fan)ud.grip={p:[-.08*L,-.52*L,.16*L],axis:[0,-.5,.85]}
 if(P===r3rHandPoses.sword)ud.grip={p:ud.tips[1].slice(),axis:[0,-1,0]}
 const g=r3rMerge(list,{dispose:true})
 if(o.side==='R'){r3rFlipX(g);for(const t of ud.tips)t[0]=-t[0];ud.grip.p[0]=-ud.grip.p[0];ud.palm[0]=-ud.palm[0]}
 g.userData=ud
 return g
}

// ---------- rig-based builders (rest pose, skinned) ----------
function r3rRest(R,fn){ // run fn with the rig in its rest pose at the origin, then restore
 const saved=R.bones.map(b=>b.rotation.clone()),sh=R.j.hips.position.clone(),sp=R.root.position.clone(),sq=R.root.quaternion.clone(),ss=R.root.scale.clone()
 for(const b of R.bones)b.rotation.set(0,0,0)
 R.j.hips.position.copy(R.restPos[0]);R.root.position.set(0,0,0);R.root.quaternion.identity();R.root.scale.set(1,1,1);R.root.updateMatrixWorld(true)
 let r;try{r=fn()}finally{R.bones.forEach((b,i)=>b.rotation.copy(saved[i]));R.j.hips.position.copy(sh);R.root.position.copy(sp);R.root.quaternion.copy(sq);R.root.scale.copy(ss);R.root.updateMatrixWorld(true)}
 return r
}
function r3rRestPos(R,name){return r3rRest(R,()=>R.j[name].getWorldPosition(new THREE.Vector3()))}
function r3rInterp(keys,t){ // keys [[t, v], ...] sorted -> smooth piecewise value
 if(t<=keys[0][0])return keys[0][1]
 for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],u=(t-a[0])/((b[0]-a[0])||1),s=u*u*(3-2*u);return a[1]+(b[1]-a[1])*s}
 return keys[keys.length-1][1]
}
// Smooth limb: ONE skinned tube across the joints (no cylinder gaps). o: chain ['armL','foreL','handL'] (joint names
// along the path; the last one is the end point), r: per-joint radii [..] or keys [[t,r]..], bulge [[t, amp, width]],
// sx/sz (cross-section scale along U/V), pre/post (extend the ends, units), segs (rings per bone), sides, material,
// power (skin falloff, default 4), caps (default: a rounded capsule dome at the proximal end, depth o.domeA x radius,
// and a flat fan at the distal end unless o.domeB; 'flat' = flat fans at both; false = open). -> SkinnedMesh.
// Joint polyline -> loft path: every sharp bend (shoulder, elbow) is rounded by a quadratic arc of radius ~rr so the
// tube rolls round the corner (no chamfered peak on the outside of the bend); straight runs get ~per rings per bone.
function r3rBendPath(J,rr,per,lod){
 const K=[J[0].clone()],n=J.length,m=lod==='hi'?8:lod==='lo'?3:5,u=new THREE.Vector3(),w=new THREE.Vector3()
 for(let k=1;k<n-1;k++){const a=J[k-1],b=J[k],c=J[k+1],la=a.distanceTo(b),lc=b.distanceTo(c)
  u.subVectors(b,a).normalize();w.subVectors(c,b).normalize()
  if(la<1e-6||lc<1e-6||u.dot(w)>.95){K.push(b.clone());continue}
  const d1=Math.min(la*.5,rr),d2=Math.min(lc*.5,rr),P1=b.clone().addScaledVector(u,-d1),P2=b.clone().addScaledVector(w,d2)
  for(let q=0;q<=m;q++){const t=q/m,i=1-t;K.push(new THREE.Vector3(P1.x*i*i+2*b.x*t*i+P2.x*t*t,P1.y*i*i+2*b.y*t*i+P2.y*t*t,P1.z*i*i+2*b.z*t*i+P2.z*t*t))}}
 K.push(J[n-1].clone())
 let L=0;for(let i=0;i<n-1;i++)L+=J[i].distanceTo(J[i+1])
 const step=L/Math.max(1,per*(n-1)),pts=[K[0]]
 for(let i=1;i<K.length;i++){const d=K[i-1].distanceTo(K[i]);if(d<1e-6)continue;const st=Math.max(1,Math.ceil(d/step-.25))
  for(let q=1;q<=st;q++)pts.push(K[i-1].clone().lerp(K[i],q/st))}
 return pts
}
function r3rLimb(R,o){
 const lod=o.lod||'run',ch=o.chain,sides=o.sides||(lod==='hi'?16:lod==='run'?12:7),per=o.segs||(lod==='hi'?9:lod==='run'?5:3)
 const J=r3rRest(R,()=>ch.map(n=>R.j[n].getWorldPosition(new THREE.Vector3())))
 const keys=Array.isArray(o.r&&o.r[0])?o.r:(o.r||[2,1.5,1.2]).map((r,i,a)=>[i/(a.length-1),r])
 const sx=o.sx||1,sz=o.sz||1,bul=o.bulge||[],cp=o.caps!==false,fl=o.caps==='flat',r0=r3rInterp(keys,0)*Math.max(sx,sz)
 // an arm chain gets a shoulder lead-in: the tube arrives from the clavicle, below the shoulder line, and rolls over
 // the shoulder (the old vertical stub ended in a flat lid / dome that stood proud of the robe like a pauldron)
 const sd=o.shoulder!==false&&/^arm([LR])$/.exec(ch[0]),cn=sd?'clav'+sd[1]:null,lead=cn&&R.j[cn]?r3rRestPos(R,cn):null
 let leadL=0
 if(lead){const S=lead.lerp(J[0],o.leadAt==null?.42:o.leadAt);S.y=Math.min(S.y,J[0].y)-r0*(o.leadDrop==null?.3:o.leadDrop);leadL=S.distanceTo(J[0]);J.unshift(S)}
 else if(o.pre)J.unshift(J[0].clone().addScaledVector(r3rV1.subVectors(J[0],J[1]).normalize(),o.pre))
 if(o.post){const n=J.length;J.push(J[n-1].clone().addScaledVector(r3rV1.subVectors(J[n-1],J[n-2]).normalize(),o.post))}
 const pts=r3rBendPath(J,r0*1.3,per,lod)
 let L=0;for(let i=1;i<pts.length;i++)L+=pts[i].distanceTo(pts[i-1])
 const lk=leadL>0&&L>leadL?leadL*.9:0 // the radius keys keep their meaning along the original chain
 const g=r3rLoft(pts,(t,th)=>{if(lk)t=Math.max(0,(t*L-lk)/(L-lk));let r=r3rInterp(keys,t);for(const b of bul)r+=b[1]*r3rGs(t,b[0],b[2]||.08)*Math.max(0,Math.sin(th+(b[3]||0)))**.5;return [Math.cos(th)*r*sx,Math.sin(th)*r*sz]},
  {cols:sides,capA:cp,capB:cp,domeA:cp&&!fl?(o.domeA==null?.8:o.domeA):0,domeB:cp&&!fl&&o.domeB?o.domeB:0,domeRings:lod==='lo'?2:lod==='hi'?5:4})
 return R.skin(g,o.material,{bones:o.bones||(lead?[cn].concat(ch):ch),power:o.power||4})
}
// Robe body profile (rest pose, units) from the rig: rx/rz half widths and front offset at height y.
function r3rRobeShape(R,o={}){
 const H=R.H,Y=n=>r3rRestPos(R,n).y,neck=Y('neck'),chest=Y('chest'),hips=Y('hips'),knee=Y('shinL'),ank=Y('footL')
 const sw=o.shoulders||1,ws=o.waist||1,fl=o.flare||1,ch=o.chest||1,lay=o.layer||0
 const kx=[[neck+.004*H,.042],[neck-.016*H,.075*sw],[neck-.045*H,.118*sw],[chest+.075*H,.125*sw*ch],[chest,.118*ch],[hips+.07*H,.1*ws],[hips,.116],[knee,.15*fl],[ank+.01*H,.18*fl],[0,.19*fl]]
 const kz=[[neck+.004*H,.04],[neck-.016*H,.058],[neck-.045*H,.07],[chest+.075*H,.08*ch],[chest,.076*ch],[hips+.07*H,.07*ws],[hips,.08],[knee,.1*fl],[ank+.01*H,.12*fl],[0,.125*fl]]
 const rev=a=>a.slice().reverse()
 const KX=rev(kx),KZ=rev(kz)
 return {H,neck,chest,hips,knee,ank,tie:o.tie==null?hips+.085*H:o.tie,
  rx:y=>r3rInterp(KX,y)*H+lay,rz:y=>r3rInterp(KZ,y)*H+lay,zc:y=>.01*H*r3rBand(y,hips,chest,neck-.02*H,neck)}
}
// Crossed-collar (jiaoling, right-over-left) robe: skinned body from the neck to o.hem (y fraction of H, default
// ankle), pleats below the waist, the outer (left) lapel raised along the diagonal y-line and down the right side.
// o: hem, folds, depth, layer (outward offset, for an outer layer over an inner one), shoulders, chest, waist, flare,
// material, collar (material for the collar band), collarW, inner (material: inner robe collar peeking out), lod,
// open (front opening angle at the hem, 0 closed). -> {body, collar, inner, shape, surf(ang,y,out,n)}; sets R.robe.
function r3rRobe(R,o={}){
 const lod=o.lod||'run',Sh=r3rRobeShape(R,o),H=R.H,cols=o.cols||(lod==='hi'?56:lod==='run'?32:18)
 const hem=(o.hem==null?Sh.ank/H-.005:o.hem)*H,folds=o.folds||14,dep=(o.depth==null?.006:o.depth)*H,lapT=o.lap==null?.0035*H:o.lap*H
 const edge=y=>y>Sh.tie?.35+(-1.25-.35)*r3rSS(Sh.neck-.01*H,Sh.tie,y):-1.25 // outer lapel edge angle (front 0, wearer's left +)
 const rad=(ang,y,out)=>{ // radial offset at (ang,y): pleats + lapel step
  let k=0
  if(y<Sh.hips){const v=r3rSS(Sh.hips,Sh.hips-.12*H,y)*(.4+.6*(Sh.hips-y)/(Sh.hips-hem+1e-6));k+=Math.sin(ang*folds)*dep*v}
  ang=((ang+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI
  const e=edge(y),inLap=r3rSS(e-.05,e+.05,ang)*(ang<1.9?1:r3rSS(2.3,1.9,ang));k+=lapT*inLap
  return k
 }
 const surf=(ang,y,out,n)=>{const rx=Sh.rx(y),rz=Sh.rz(y),k=rad(ang,y),s=Math.sin(ang),c=Math.cos(ang)
  out[0]=s*(rx+k);out[1]=y;out[2]=Sh.zc(y)+c*(rz+k)
  if(n){const nx=s/(rx||1),nz=c/(rz||1),L=Math.hypot(nx,nz)||1;n[0]=nx/L;n[1]=0;n[2]=nz/L}
  return out}
 const top=Sh.neck+.004*H,nr=o.rows||(lod==='hi'?44:lod==='run'?26:14),ys=[];for(let i=0;i<=nr;i++)ys.push(hem+(top-hem)*i/nr)
 const pos=[],uv=[],idx=[],q=[0,0,0]
 for(let r=0;r<ys.length;r++)for(let c=0;c<=cols;c++){const ang=-Math.PI+c/cols*Math.PI*2;surf(ang,ys[r],q);pos.push(q[0],q[1],q[2]);uv.push(c/cols*(o.repeatU||3),(ys[r]-hem)/(top-hem)*(o.repeatV||3))}
 for(let r=0;r<ys.length-1;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,a+1,b+1,b)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();r3rWeld(g,ys.length-1,cols)
 const bones=['hips','spine','chest','neck','thighL','shinL','thighR','shinR']
 const body=R.skin(g,o.material,{bones,power:3})
 const out={body,collar:null,inner:null,shape:Sh,surf,edge}
 R.robe=out
 if(o.collar){
  const cw=(o.collarW||.034)*H,nk=Sh.neck,T2=Math.PI*2
  // unwrapped angle path: inner lapel (from where it disappears under the outer lapel) up the wearer's right side of
  // the neck, round the back, down the left side of the neck, then along the outer lapel edge to the tie (y shape)
  const pts2=[[-.1,nk-.088*H],[-.5,nk-.045*H],[-.92,nk-.014*H],[-1.7,nk-.003*H],[-Math.PI,nk+.006*H],[-T2+1.7,nk-.003*H],[-T2+.92,nk-.014*H]]
  const yA=nk-.035*H;for(let i=0;i<=8;i++){const y=yA+(Sh.tie-yA)*i/8;pts2.push([edge(y)-T2-.03,y])}
  const crv=new THREE.CatmullRomCurve3(pts2.map(p=>new THREE.Vector3(p[0],p[1],0)),false,'centripetal')
  const N=lod==='hi'?90:lod==='run'?48:24,path=[],nrm=[],pth2=[],n=[0,0,0]
  for(let i=0;i<=N;i++){const v=crv.getPointAt(i/N);const p=surf(v.x,v.y,[0,0,0],n);p[0]+=n[0]*.15;p[2]+=n[2]*.15;path.push(p);nrm.push(n.slice())}
  const cg=r3rBand3(path,nrm,cw,cw*.16)
  out.collar=R.skin(cg,o.collar,{bones,power:3})
  if(o.inner){const ig=r3rBand3(path,nrm,cw*.55,cw*.1,{shift:cw*.62});out.inner=R.skin(ig,o.inner,{bones,power:3})}
 }
 return out
}
// Wide hanging sleeve (guangxiu): ONE skinned loft from the shoulder to past the wrist; the cuff opens wide and the
// lower sleeve (mei) drops into a deep pouch on the arm's local -Z side (it hangs below the forearm when the arm is
// raised forward). o: side 'L'|'R', r0 (shoulder radius), cuff (cuff radius), drop (pouch depth), post (past the wrist),
// material, lod. -> SkinnedMesh
function r3rSleeve(R,o={}){
 const s=o.side==='R'?'R':'L',H=R.H,lod=o.lod||'run',r0=(o.r0||.048)*H,rc=(o.cuff||.075)*H,drop=(o.drop||.1)*H
 const ch=['clav'+s,'arm'+s,'fore'+s,'hand'+s]
 const J=r3rRest(R,()=>ch.map(n=>R.j[n].getWorldPosition(new THREE.Vector3())))
 J[0].lerp(J[1],.5);J[0].y-=.014*H
 const post=(o.post==null?.02:o.post)*H,n=J.length;J.push(J[n-1].clone().addScaledVector(r3rV1.subVectors(J[n-1],J[n-2]).normalize(),post))
 const per=lod==='hi'?8:lod==='run'?5:3,pts=r3rBendPath(J,r0*1.3,per,lod)
 const sides=o.sides||(lod==='hi'?28:lod==='run'?16:10),fold=o.folds==null?5:o.folds,hd=o.head==null?.78:o.head
 // sleeve head: narrower where it leaves the shoulder and closed by a capsule dome tucked into the body (no open ring
 // or peaked rim standing proud of the shoulder line)
 const g=r3rLoft(pts,(t,th)=>{const r=r0*(hd+(1-hd)*r3rSS(0,.16,t))+(rc-r0)*r3rSS(.1,1,t),b=Math.sin(th),pouch=drop*r3rSS(.35,1,t)*Math.max(0,-b)**1.6
  const f=1+.05*Math.sin(th*fold+t*3)*r3rSS(.3,1,t);return [Math.cos(th)*r*f,(b*r-pouch)*f]},{cols:sides,domeA:o.dome==null?1:o.dome,domeRings:lod==='lo'?2:4})
 return R.skin(g,o.material,{bones:['clav'+s,'arm'+s,'fore'+s,'hand'+s],power:4})
}
// Waist sash (yaodai) around the robe (or o.rx/o.rz): skinned band + knot at the front; tails & pendants are cloth.
// o: y (centre, default just above the hips), w (band height), material, knot (true), tails (count 0..2), tailLen,
// tailW, tailMat, lod. -> {band, knot, tails:[cloth]}
function r3rSash(R,o={}){
 const H=R.H,lod=o.lod||'run',rb=R.robe,hipsY=r3rRestPos(R,'hips').y,y0=o.y==null?hipsY+.07*H:o.y,w=(o.w||.045)*H,t=o.thick==null?.4:o.thick
 const sh=rb?rb.shape:null,rx=y=>o.rx?o.rx*H:sh?sh.rx(y):.1*H,rz=y=>o.rz?o.rz*H:sh?sh.rz(y):.07*H,zc=y=>sh?sh.zc(y):0
 const cols=lod==='hi'?48:lod==='run'?28:16,pts=[]
 for(let i=0;i<=4;i++)pts.push([0,y0+w/2-i*w/4,0])
 const g=r3rLoft(pts,(tt,th)=>{const y=y0+w/2-tt*w,b=1+.06*Math.sin(tt*Math.PI);return [Math.cos(th)*0,0]},{cols})
 // rebuild positions on the robe ellipse (loft ring frame is around the vertical axis)
 {const p=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<p.count;i++){const tt=uv.getY(i),th=uv.getX(i)*Math.PI*2,y=y0+w/2-tt*w,b=t+.02*H*Math.sin(tt*Math.PI)*.3
   const ang=Math.atan2(-Math.cos(th),Math.sin(th));p.setXYZ(i,Math.sin(ang)*(rx(y)+b),y,zc(y)+Math.cos(ang)*(rz(y)+b))}
  g.computeVertexNormals();r3rWeld(g,4,cols)}
 const bones=['hips','spine','thighL','thighR']
 const out={band:R.skin(g,o.material,{bones,power:3}),knot:null,tails:[]}
 const ka=o.knotAng==null?-.35:o.knotAng,kp=[Math.sin(ka)*(rx(y0)+t),y0,zc(y0)+Math.cos(ka)*(rz(y0)+t)]
 if(o.knot!==false){const parts=[],seg=lod==='lo'?6:10
  const c=new THREE.SphereGeometry(w*.38,seg,seg-2);c.scale(1,1,.6);parts.push([c,new THREE.Matrix4().makeTranslation(kp[0],kp[1],kp[2]+w*.1)])
  for(const s of [1,-1]){const l=new THREE.TorusGeometry(w*.42,w*.16,6,seg);l.scale(1,.6,.5)
   r3rE1.set(0,ka,s*.25);r3rQ1.setFromEuler(r3rE1);parts.push([l,new THREE.Matrix4().compose(r3rV1.set(kp[0]+Math.cos(ka)*s*w*.55,kp[1]+w*.05,kp[2]-Math.sin(ka)*s*w*.55+w*.05),r3rQ1,r3rV2.set(1,1,1))])}
  out.knot=R.skin(r3rMerge(parts,{dispose:true}),o.knotMat||o.material,{bones:['hips','spine'],power:3})}
 const nt=o.tails==null?2:o.tails
 for(let i=0;i<nt;i++){const s=i?-1:1
  const pin=[kp[0]+Math.cos(ka)*s*w*.25,kp[1]-w*.2,kp[2]+w*.2]
  const loc=r3rRest(R,()=>{const v=new THREE.Vector3(pin[0],pin[1],pin[2]);return R.j.hips.worldToLocal(v)})
  out.tails.push(R.cloth({anchor:'hips',rows:lod==='hi'?10:lod==='run'?7:4,len:(o.tailLen||.24)*H*(i?.85:1),width:(o.tailW||.03)*H,taper:.8,
   pins:[[loc.x,loc.y,loc.z]],material:o.tailMat||o.material,side:[1,0,0]}))}
 return out
}
// Pendant on a cord (yupei / tassel): a verlet cord from the anchor + a rigid ornament that follows the cord's end.
// o: anchor (bone name or Object3D), at [x,y,z] (anchor-local), len, cordW, cordMat, obj (Object3D to hang, e.g.
// K.jadeDisc mesh / tassel), rows. -> {cord, obj}. The ornament is updated by R.update (after the cloth).
function r3rPendant(R,o={}){
 const H=R.H,obj=o.obj,len=(o.len||.12)*H
 const cord=R.cloth({anchor:o.anchor||'hips',rows:o.rows||5,len,width:o.cordW||.35,taper:1,pins:[o.at||[0,0,0]],material:o.cordMat})
 if(obj){R.root.add(obj);const v=new THREE.Vector3(),w=new THREE.Vector3(),inv=new THREE.Matrix4(),last=cord.n-1
  R.follow.push(()=>{cord.point(last,v);cord.point(last-1,w);inv.copy(R.root.matrixWorld).invert();v.applyMatrix4(inv);w.applyMatrix4(inv);obj.position.copy(v)
   const dx=v.x-w.x,dz=v.z-w.z;obj.rotation.set(Math.atan2(dz,(w.y-v.y)||1e-3)*.8,0,-Math.atan2(dx,(w.y-v.y)||1e-3)*.8)})}
 return {cord,obj}
}
// Ornament geometries (centred / hanging from y=0): jade bi disc, tassel (strand cards bundle with a knot cap).
function r3rJadeDisc(r,hole,thick,seg){
 r=r||1.6;hole=hole==null?r*.38:hole;thick=thick||r*.22;seg=seg||20
 const g=new THREE.LatheGeometry([new THREE.Vector2(hole,-thick*.3),new THREE.Vector2(hole+thick*.25,-thick*.5),new THREE.Vector2(r-thick*.25,-thick*.5),
  new THREE.Vector2(r,0),new THREE.Vector2(r-thick*.25,thick*.5),new THREE.Vector2(hole+thick*.25,thick*.5),new THREE.Vector2(hole,thick*.3),new THREE.Vector2(hole,-thick*.3)],seg)
 g.rotateX(Math.PI/2);g.translate(0,-r,0);return g
}
function r3rTassel(len,r,n){
 len=len||4;r=r||.5;n=n||10;const roots=[]
 for(let i=0;i<n;i++){const a=i/n*Math.PI*2;roots.push({p:[Math.cos(a)*r*.4,-r*.8,Math.sin(a)*r*.4],d:[Math.cos(a)*.12,-1,Math.sin(a)*.12],len,w:r*.7})}
 const s=r3rStrands({roots,center:[0,-r,0],segs:3,gravity:.05,taper:.5}),cap=new THREE.SphereGeometry(r,8,6);cap.scale(1,1.2,1);cap.translate(0,-r*.7,0)
 return r3rMerge([s,cap],{dispose:true})
}

// ---------- hair ----------
// Hair cap shell on a K.head2 geometry: follows the skull above a hairline, thicker at the crown, combed grooves
// running from the hairline to o.to (crown point the strands converge on). uv: u around, v from the hairline (0) up.
// o: thick (default .05*h), line 'high'|'mid'|'low'|fn(a)->fy, grooves (count), depth, segs, lod.
function r3rHairCap(head,o={}){
 if(o.line==null&&head.userData.hairline){const hl0=head.userData.hairline,ins=o.inset==null?.014:o.inset;o=Object.assign({},o,{line:a=>hl0(a)+ins})}   // wave 8: follow the painted hairline
 const U=head.userData,P=U.P,lod=o.lod||'run',th=o.thick==null?P.h*.05:o.thick
 const line=typeof o.line==='function'?o.line:(a=>{const aa=Math.abs(a),f=o.line==='low'?-.03:o.line==='high'?.035:0
  return (.745+f)-.045*r3rSS(.15,.6,aa)-.17*r3rSS(.8,1.35,aa)+.06*r3rGs(aa,1.62,.1)-.14*r3rSS(1.7,2.6,aa)+(o.peak?.02*r3rGs(a,0,.08)*-1:0)})
 const cols=lod==='hi'?64:lod==='run'?36:20,rows=lod==='hi'?18:lod==='run'?10:6,gr=o.grooves||(lod==='lo'?0:28),gd=(o.depth==null?.25:o.depth)*th
 const pos=[],uv=[],idx=[],p=[0,0,0],n=[0,0,0]
 for(let r=0;r<=rows;r++){const t=r/rows
  for(let c=0;c<=cols;c++){const a=-Math.PI+c/cols*Math.PI*2,f0=line(a),fy=f0+(1-f0)*Math.pow(t,.85)
   U.surf(a,Math.min(.999,fy),p,n);const k=th*(.06+.94*Math.pow(t,.45))-(gr?gd*Math.pow(Math.abs(Math.sin(a*gr/2)),.6)*(1-t*.6):0)
   pos.push(p[0]+n[0]*k,p[1]+n[1]*k,p[2]+n[2]*k);uv.push(c/cols*(o.repeat||4),t)}}
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,a+1,b+1,b)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();r3rWeld(g,rows,cols)
 g.userData={line}
 return g
}
// Long loose hair (static cards) falling from the back of a K.head2 down the back. o: count, len, w, spread (angle
// half-range around the back), from (fy of the roots), gravity, curl, lod. Attach to the head bone; use with
// S.mat('hair',{cards:true}) for tapered strand ends.
function r3rHairFlow(head,o={}){
 const U=head.userData,P=U.P,lod=o.lod||'run',n=Math.round((o.count||40)*(lod==='hi'?1:lod==='run'?.5:.25)),roots=[],p=[0,0,0],nn=[0,0,0],rnd=r3rRng(o.seed||3)
 const sp=o.spread||1.35,len=o.len||P.h*2.2,w=o.w||P.w*.22
 for(let i=0;i<n;i++){const u=n>1?i/(n-1):.5,a=Math.PI+(u-.5)*2*sp,fy=(o.from||.62)+(rnd()-.5)*.08
  U.surf(a,fy,p,nn);roots.push({p:[p[0]+nn[0]*P.h*.05,p[1],p[2]+nn[2]*P.h*.05],d:[nn[0]*.35,-1,nn[2]*.35-.25],len:len*(.85+.15*rnd()),w:w*(.8+.4*rnd())})}
 return r3rStrands({roots,center:[0,P.h*.5,0],segs:o.segs||(lod==='hi'?8:5),gravity:o.gravity==null?.12:o.gravity,curl:o.curl||0,taper:o.taper==null?.3:o.taper})
}
// Topknot / bun (base at y=0, up +Y): lathe with spiral twist grooves. o: r, h, style 'knot' (tall, wound) | 'bun'
// (round) | 'flat', twist, grooves, segs.
function r3rTopknot(o={}){
 const r=o.r||1.6,h=o.h||(o.style==='bun'?r*1.4:r*2),seg=o.segs||20,gv=o.grooves||9,tw=o.twist==null?2.2:o.twist
 const prof=o.style==='bun'?[[r*.75,0],[r*1.02,h*.22],[r,h*.55],[r*.75,h*.86],[r*.3,h],[0,h*1.01]]:[[r*.8,0],[r,h*.12],[r*.9,h*.4],[r*.95,h*.62],[r*.7,h*.88],[r*.3,h],[0,h*1.01]]
 const g=r3rLathe(prof,seg),p=g.attributes.position
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),rr=Math.hypot(x,z);if(rr<1e-4)continue
  const a=Math.atan2(x,z),k=1-.08*Math.pow(Math.abs(Math.sin((a+y/h*tw*Math.PI)*gv/2)),.7);p.setX(i,x*k);p.setZ(i,z*k)}
 g.computeVertexNormals();return g
}
// Hair crown (guan): small open cup that sleeves the topknot, elongated front-back, a raised ridge. Base at y=0.
function r3rCrown(o={}){
 const r=o.r||1.9,h=o.h||2.4,seg=o.segs||24
 const g=r3rLathe([[r*.92,0],[r,h*.1],[r*1.02,h*.55],[r*.86,h*.95],[r*.8,h],[r*.72,h*.98]],seg,{sx:o.sx||.78,sz:o.sz||1.2})
 const rid=r3rRoundBox(r*.22,h*.5,r*2.5,r*.1,2);rid.translate(0,h*.95,0)
 return r3rMerge([g,rid],{dispose:true})
}
// Hairpin (zan): tapered rod along +X, ornament head at -X end: 'bead' | 'cloud' | 'flower' | 'plain'.
function r3rHairpin(o={}){
 const len=o.len||7,r=o.r||.14,seg=o.segs||8
 const rod=r3rLathe([[0,0],[r*.35,len*.05],[r,len*.85],[r*1.1,len],[0,len*1.01]],seg);rod.rotateZ(Math.PI/2);rod.translate(len*.5,0,0)
 const parts=[rod],hd=o.head||'bead'
 if(hd==='bead'){const b=new THREE.SphereGeometry(r*3,10,8);b.translate(-len*.5-r*2,0,0);parts.push(b)}
 else if(hd==='cloud'||hd==='flower'){const n=hd==='flower'?5:3;for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=new THREE.SphereGeometry(r*2.2,8,6);b.scale(1,1,.45)
  b.translate(-len*.5-r*3+Math.cos(a)*r*2.4,Math.sin(a)*r*2.4,0);parts.push(b)}const c=new THREE.SphereGeometry(r*1.6,8,6);c.translate(-len*.5-r*3,0,r*.6);parts.push(c)}
 return r3rMerge(parts,{dispose:true})
}
// Dynamic hair curtain: a cloth SHEET pinned in an arc behind the head (long loose hair that swings and collides
// with the back). o: cols, rows, len, y (pin height in head space), r (arc radius), arc (radians), material, width.
function r3rHairSheet(R,o={}){
 const cols=o.cols||5,rows=o.rows||8,arc=o.arc||2,rr=o.r||R.H/7.5*.52,y=o.y==null?R.H/7.5*.62:o.y,pins=[]
 for(let c=0;c<cols;c++){const a=Math.PI+(c/(cols-1)-.5)*arc;pins.push([Math.sin(a)*rr,y,Math.cos(a)*rr+(o.z||0)])}
 return R.cloth({anchor:o.anchor||'head',cols,rows,len:o.len||R.H*.3,pins,dir:[0,-1,-.15],material:o.material,width:o.width,bend:.4,damp:.95})
}

// ---------- publish ----------
if(r3rOk){
 r3Art.kit={
  version:3,
  quality:r3rQ,texSize:r3rTexSize,lod:r3rLod,seg:r3rSeg,lodSwitch:r3rLodSwitch,
  env:r3rEnvTex,envFor:r3rEnvFor,
  set:r3rSet,mat:(p,o)=>r3rMat(p,o||{},r3rShared),shared:r3rShared,
  tex:r3rTex,normalFromHeight:r3rNormalFromHeight,canvasTex:r3rCanvasTex,
  lathe:r3rLathe,sweep:r3rSweep,tube:r3rTube,strap:r3rStrap,plates:r3rPlates,panel:r3rPanel,skirt:r3rSkirt,strands:r3rStrands,
  head:r3rHead,faceTex:r3rFaceTex,eye:r3rEye,free:r3rFree,merge:r3rMerge,compact:r3rCompact,outline:r3rOutline,measure:r3rMeasure,
  wind:r3rWind,cloth:r3rCloth,chain:r3rChain,
  rig:r3rRig,joints:r3rJoints.map(j=>j[0]),makeGhost:r3rMakeGhost,syncGhost:r3rSyncGhost,
  shade:r3rShade,mix:r3rMix,rng:r3rRng,
  // wave 7 (fidelity)
  head2:r3rHead2,headKit:r3rHeadKit,faceTex2:r3rFaceTex2,eyeTex2:r3rEyeTex2,headParams:r3rHeadP,
  hand:r3rHand,handPoses:r3rHandPoses,roundBox:r3rRoundBox,loft:r3rLoft,band:r3rBand3,flipX:r3rFlipX,
  rest:r3rRest,restPos:r3rRestPos,limb:r3rLimb,robeShape:r3rRobeShape,robe:r3rRobe,sleeve:r3rSleeve,sash:r3rSash,
  pendant:r3rPendant,jadeDisc:r3rJadeDisc,tassel:r3rTassel,
  hairCap:r3rHairCap,hairFlow:r3rHairFlow,topknot:r3rTopknot,crown:r3rCrown,hairpin:r3rHairpin,hairSheet:r3rHairSheet,
  // wave 8 (faces)
  faceTex3:r3rFaceTex3,eyeShapes:r3rEyeShapes,browStyles:r3rBrowStyles,expressions:r3rExprs,skinTones:r3rSkinTones,hairline:r3rHairline,
  lock:r3rLock,hairLock:r3rHairLock,fringe:r3rFringe,sideLocks:r3rSideLocks,templeHair:r3rTempleHair,sideburns:r3rSideburns,neck:r3rNeck
 }
}
