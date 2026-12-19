// r3kit.js — Mistbound 3D shared high-detail character kit (wave 6). Prefix r3r. Sets r3Art.kit.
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
function r3rPatch(m,S,rimK){
 const rim=rimK>0&&!m.isMeshBasicMaterial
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
  f=f.replace('void main() {',head+'void main() {'+r3rFadeGLSL)
  f=f.replace('#include <dithering_fragment>','#include <dithering_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(r3rFlashC,1.0)).rgb,r3rFlash);')
  sh.fragmentShader=f
 }
 m.customProgramCacheKey=()=>'r3r'+(rim?'R':'')
 return m
}
function r3rSet(o={}){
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
 const key=preset+'|'+r3rMatKey(o)
 let m=S.mats.get(key);if(m)return m
 const lod=o.lod,useTex=o.tex!==false&&!(lod==='lo'&&o.tex!=='force'),env=r3rEnvTex()
 const col=new THREE.Color(o.color||'#808080'),rep=o.repeat||1
 const side=o.side==='double'?THREE.DoubleSide:o.side==='back'?THREE.BackSide:THREE.FrontSide
 const ns=o.normal==null?1:o.normal
 const common={color:col,side,flatShading:!!o.flat,vertexColors:!!o.vc,envMap:env}
 const T=(kind,extra)=>useTex?r3rRepeat(r3rTex(kind,Object.assign({lod},extra||{})),rep):null
 let rimK=o.rim===false?0:typeof o.rim==='number'?o.rim:1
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
    clearcoat:1,clearcoatRoughness:.07,envMapIntensity:o.env==null?.9:o.env}))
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
   const t=T('skin')
   m=new THREE.MeshPhysicalMaterial(Object.assign(common,{roughness:o.rough==null?(t?1.05:.52):o.rough,metalness:0,sheen:.35,
    sheenColor:new THREE.Color(o.sheen||'#ffc6a8'),sheenRoughness:.6,envMapIntensity:o.env==null?.45:o.env}))
   if(t){m.map=t.map;m.normalMap=t.normalMap;m.normalScale.set(.3*ns,.3*ns);m.roughnessMap=t.roughnessMap}
   // a touch of warm self-light fakes subsurface scattering in the shadow side
   m.emissive=new THREE.Color(o.sss||'#5a1e10');m.emissiveIntensity=.12
   if(typeof o.rim!=='number'&&o.rim!==false)rimK=.8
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
 if(preset!=='ghost')r3rPatch(m,S,rimK)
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
 const pts=profile.map(p=>new THREE.Vector2(Math.max(0,p[0]),p[1]))
 const g=new THREE.LatheGeometry(pts,segs,o.phi0||0,o.phiLen||Math.PI*2)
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
   V.n.crossVectors(V.c,V.d).normalize().transformDirection(inv)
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
  posed:false,skeleton:null,mode:'idle'}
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
 R.update=dt=>{R.root.updateMatrixWorld(true);for(const C of R.cloths)C.update(dt,true)}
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

// ---------- publish ----------
if(r3rOk){
 r3Art.kit={
  version:1,
  quality:r3rQ,texSize:r3rTexSize,lod:r3rLod,seg:r3rSeg,lodSwitch:r3rLodSwitch,
  env:r3rEnvTex,envFor:r3rEnvFor,
  set:r3rSet,mat:(p,o)=>r3rMat(p,o||{},r3rShared),shared:r3rShared,
  tex:r3rTex,normalFromHeight:r3rNormalFromHeight,canvasTex:r3rCanvasTex,
  lathe:r3rLathe,sweep:r3rSweep,tube:r3rTube,strap:r3rStrap,plates:r3rPlates,panel:r3rPanel,skirt:r3rSkirt,strands:r3rStrands,
  head:r3rHead,faceTex:r3rFaceTex,eye:r3rEye,free:r3rFree,merge:r3rMerge,compact:r3rCompact,outline:r3rOutline,measure:r3rMeasure,
  wind:r3rWind,cloth:r3rCloth,chain:r3rChain,
  rig:r3rRig,joints:r3rJoints.map(j=>j[0]),makeGhost:r3rMakeGhost,syncGhost:r3rSyncGhost,
  shade:r3rShade,mix:r3rMix,rng:r3rRng
 }
}
