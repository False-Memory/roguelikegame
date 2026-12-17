// Mistbound 3D core: renderer, scene, camera rig, stage lighting, layer registry, paint planes, settings.
// The simulation (game.js / arts.js) stays 2D. World (x, y) maps to three.js (x, height, y):
// 1 world unit = 1 three.js unit, up is +Y, larger world y = +Z (towards the camera).
// Other 3D modules (r3world, r3heroes, r3foes, r3shots, r3fx, r3lobby) register layers with r3Layer().

// r149 treats hex colours as sRGB and converts them to linear; with sRGB output the palette matches the 2D art.
if(window.THREE)THREE.ColorManagement.legacyMode=false

const r3Key='mistbound.gfx.v1'
// mode: '3d' | '2d'; quality: 'high' | 'medium' | 'low'; shadows: boolean; post: r3post.js effects (bloom, grade,
// vignette, grain, tilt-shift; high/medium only); cine: r3cine.js camera moments; camera: 'far' | 'near' | 'close' (the
// in-run framing step, Far = the original view); zoom: the exact framing 0 (Far) .. 2 (Close) — a step sets it to
// 0/1/2, the mouse wheel in-run anywhere between (camera then names the nearest step).
const r3CamSteps={far:0,near:1,close:2}
const r3Gfx=(()=>{
 let saved={}
 try{saved=JSON.parse(localStorage.getItem(r3Key)||'{}')||{}}catch{}
 const g=Object.assign({mode:'3d',quality:'high',shadows:true,post:true,cine:true,camera:'far'},saved)
 if(!saved.camera&&typeof saved.zoom!=='number'&&innerWidth<600)g.camera='near'
 if(!(g.camera in r3CamSteps))g.camera='far'
 if(!(typeof g.zoom==='number'&&g.zoom>=0&&g.zoom<=2))g.zoom=r3CamSteps[g.camera]
 // v (settings version) 2 = wave 8: the old auto-quality permanently lowered the SAVED quality whenever a run started
 // slowly (the paint-plane lag), so most players were left on medium/low. Reset that once to high; from now on the
 // adaptive governor (r3Gov) adapts at run time and never touches the saved choice.
 if(!(saved.v>=2)){g.quality='high';g.v=2;try{localStorage.setItem(r3Key,JSON.stringify(g))}catch{}}
 if(!(g.quality in {high:1,medium:1,low:1}))g.quality='high'
 return g
})()
// px: the most pixels the 3D view renders internally at that quality (the render scale drops below 1 beyond it;
// measured on an RTX 4060 Ti: 3840x2160 with 4x MSAA = 34 fps, so 4K screens render at ~2560x1440 and upscale).
const r3Quality={
 high:{dpr:2,shadow:2048,paint:2048,px:3.7e6},
 medium:{dpr:1.25,shadow:1024,paint:1536,px:2.4e6},
 low:{dpr:1,shadow:0,paint:1024,px:1.6e6}
}
// Per-stage look: 0 Bamboo Court (misty jade dusk), 1 Ember Pass (red sunset), 2 Moon Shrine (moonlit night).
const r3Stages=[
 {sky:'#5d8a86',fog:'#4f7472',fogNear:900,fogFar:3200,hemiSky:'#d4ece2',hemiGround:'#1c2d2b',hemi:.85,
  sun:'#ffe9c4',sunI:1.35,sunDir:[-.55,1,.35],floor:'#223c3e',lantern:'#ffb252'},
 {sky:'#c8643c',fog:'#7a3a2c',fogNear:800,fogFar:3000,hemiSky:'#ffd2a8',hemiGround:'#2a1512',hemi:.8,
  sun:'#ff9a5a',sunI:1.5,sunDir:[.75,.55,-.2],floor:'#422d2b',lantern:'#ff8a3d'},
 {sky:'#1b2547',fog:'#1f2a4a',fogNear:700,fogFar:2800,hemiSky:'#9fb8ff',hemiGround:'#0d1020',hemi:.7,
  sun:'#bcd4ff',sunI:1.05,sunDir:[.35,1,.5],floor:'#282842',lantern:'#9cdcff'}
]

let r3Renderer=null,r3Scene=null,r3Camera=null,r3Sun=null,r3Hemi=null,r3Root=null
let r3Ok=null,r3On=false,r3StageNo=0,r3Time=0,r3Last=0
const r3Layers=[]
// Hooks for whole-frame modules. camera: functions (realDt, simDt) run right after r3UpdateCamera has placed r3Camera
// (r3cine.js adjusts the camera there). render: one function (renderer, scene, camera, dt) that replaces the plain
// renderer.render call (r3post.js post-processing); it must render the scene itself. r3Stats.calls/tris read
// r3Renderer.info.render after it returns.
const r3Hooks={camera:[],render:null}
// High-detail character art registry (wave 6). heroes[i] = fn(opts) -> THREE.Group following the r3hModel contract
// (see SPEC3D "Character detail upgrade"); bosses[key] = fn(opts) -> group following the r3bosses rig contract.
// r3heroes.js / r3bosses.js use an entry when present and fall back to their own models otherwise.
const r3Art={heroes:[],bosses:{},kit:null,stages:[]}
// Paint planes: 2D canvases laid flat in the world. Painters draw with the normal 2D code in WORLD
// coordinates (the global `c` is swapped to the plane's context while they run).
// 'under' sits on the ground (zones, auras, telegraphs); 'over' floats at r3OverH (shots, held weapons, status).
const r3Painters={under:[],over:[]}
// Which things a 3D module already renders natively. Until a flag is set, game.js paints that thing's 2D art
// onto a paint plane, so the game stays complete in 3D while modules are being built.
// hero/foes/bosses/shots/drops: booleans (foes = every foe except bosses and rivals, which are 'bosses');
// effects: kinds from game.js effects (bolt, puff, spark, ghost, ring); hazards: game.js runDrawHazard types.
// arts.js parts (r3arts* modules): auras, zones, artfx (arts vfx list), held (weapon swings), status (burn/frost… marks).
// casts: master special attacks whose wind-up (runDrawBossCast) is native; events: run event ids whose world
// telegraph (evDefs[id].draw) is native (r3tele.js sets both).
const r3Native={hero:false,foes:false,bosses:false,shots:false,drops:false,auras:false,zones:false,artfx:false,held:false,status:false,
 effects:new Set(),hazards:new Set(),casts:new Set(),events:new Set()}
const r3OverH=24
const r3Planes={}
// x, y = view focus (the player, plus a small lead at Near/Close); pitch/dist = the live framing (r3UpdateCamera);
// zoom eases towards zoomT (0 Far .. 2 Close); lead = how far the focus sits in front of the player (world y).
const r3Cam={x:0,y:0,pitch:.93,fov:38,dist:1200,shakeX:0,shakeY:0,zoom:r3Gfx.zoom,zoomT:r3Gfx.zoom,lead:0,base:1200}
const r3Stats={fps:0,frameMs:0,calls:0,tris:0,gov:0}
const r3Tmp=new (window.THREE?THREE.Vector3:Object)(),r3Tmp2=new (window.THREE?THREE.Vector2:Object)()

function r3Available(){
 if(r3Ok===null){
  try{r3Ok=!!(window.THREE&&document.createElement('canvas').getContext('webgl2'))}catch{r3Ok=false}
 }
 return r3Ok
}
function r3Wanted(){return r3Gfx.mode==='3d'&&r3Available()}
function r3Active(){return r3On}
// Saves at once. Only quality/shadows rebuild render state (r3ApplyQuality recompiles every material); post, cine and
// camera are read live every frame by r3post / r3cine / r3UpdateCamera, so toggling them never hitches.
function r3SetGfx(patch){
 patch=Object.assign({},patch)
 if('camera' in patch){
  if(!(patch.camera in r3CamSteps))patch.camera='far'
  if(!('zoom' in patch))patch.zoom=r3CamSteps[patch.camera]
 }
 if('zoom' in patch){patch.zoom=Math.max(0,Math.min(2,+patch.zoom||0));r3Cam.zoomT=patch.zoom}
 Object.assign(r3Gfx,patch)
 r3SaveGfx()
 if(r3Renderer&&('quality' in patch||'shadows' in patch))r3ApplyQuality()
 if(r3On&&!r3Wanted())r3End()
}
function r3SaveGfx(){try{localStorage.setItem(r3Key,JSON.stringify(r3Gfx))}catch{}}
// def: {name, order=0, init(scene), begin(stage), frame(dt, t), end()}. init runs once, when 3D first starts
// (or at once if it already has); begin at every 3D run start; frame every rendered frame (dt is 0 while the
// game is paused or choosing, so animations freeze); end when the run's 3D view is torn down.
function r3Layer(def){
 r3Layers.push(def)
 r3Layers.sort((a,b)=>(a.order||0)-(b.order||0))
 if(r3Scene&&def.init){def.__r3i=true;r3Safe(def,'init',r3Scene)}
 if(r3On&&def.begin)r3Safe(def,'begin',r3StageNo)
}
function r3Paint(where,fn){r3Painters[where].push(fn)}
// One faulty layer must never take the renderer down.
function r3Safe(def,hook,...args){
 try{def[hook](...args)}catch(err){
  def.errors=(def.errors||0)+1
  if(def.errors<4)console.error('r3 layer '+(def.name||'?')+'.'+hook,err)
 }
}

// partial: only the renderer, scene and lights (the lobby warm-up, r3IdleStep, builds the layers one by one).
function r3Init(partial){
 if(r3Renderer){if(!partial)r3InitFinish();return true}
 if(!r3Available())return false
 const cv=document.getElementById('gl')
 if(!cv)return false
 r3Renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'})
 r3Renderer.outputEncoding=THREE.sRGBEncoding
 r3Renderer.toneMapping=THREE.ACESFilmicToneMapping
 r3Renderer.toneMappingExposure=1.05
 r3Renderer.shadowMap.type=THREE.PCFSoftShadowMap
 try{r3Warm.ext=r3Renderer.getContext().getExtension('KHR_parallel_shader_compile')}catch{r3Warm.ext=null}
 r3Scene=new THREE.Scene()
 r3Camera=new THREE.PerspectiveCamera(r3Cam.fov,1,10,12000)
 r3Hemi=new THREE.HemisphereLight(0xffffff,0x202020,.8)
 r3Sun=new THREE.DirectionalLight(0xffffff,1.3)
 r3Sun.castShadow=true
 const sc=r3Sun.shadow.camera
 sc.left=-1100;sc.right=1100;sc.top=1100;sc.bottom=-1100;sc.near=10;sc.far=4000
 r3Sun.shadow.bias=-.0006;r3Sun.shadow.normalBias=1.5
 r3Root=new THREE.Group()
 r3Scene.add(r3Hemi,r3Sun,r3Sun.target,r3Root)
 r3MakePlanes()
 r3ApplyQuality()
 new ResizeObserver(r3Resize).observe(cv)
 r3Resize()
 if(!partial)r3InitFinish()
 return true
}
function r3InitFinish(){
 for(const l of r3Layers)if(l.init&&!l.__r3i){l.__r3i=true;r3Safe(l,'init',r3Scene)}
 // r3Begin prewarms right after, with the run's fog and lights (a prewarm here compiled every program twice, cold).
 r3Idle.full=true
}
// Lobby warm-up (wave 8): the first Begin used to freeze for 3-6 s (r3Init builds every layer, then ~160 shader
// programs link one after another). While the player sits in the lobby with 3D on, build the renderer and then one
// layer per step (150 ms apart), then ISSUE every shader compile without waiting for it (checkShaderErrors off), so the
// driver links them in the background. r3Begin's r3Prewarm then finds them ready. Stops as soon as a run starts.
const r3Idle={full:false,timer:0}
function r3IdleArm(ms){if(!r3Idle.timer)r3Idle.timer=setTimeout(r3IdleStep,ms)}
function r3IdleStep(){
 r3Idle.timer=0
 if(r3Idle.full||r3On||!r3Wanted())return
 if(document.hidden||typeof state!=='undefined'&&state==='running')return r3IdleArm(1500)
 try{
  if(!r3Renderer){r3Init(true);return r3IdleArm(150)}
  const l=r3Layers.find(l=>l.init&&!l.__r3i)
  if(l){l.__r3i=true;r3Safe(l,'init',r3Scene);return r3IdleArm(150)}
  r3Idle.full=true
  r3Renderer.debug.checkShaderErrors=false
  // programs depend on fog and light counts: compile with the in-run fog (r3Begin sets the real one)
  const s0=r3Stages[0];if(!r3Scene.fog)r3Scene.fog=new THREE.Fog(s0.fog,s0.fogNear,s0.fogFar)
  const hid=[];r3Scene.traverse(o=>{if(!o.visible){hid.push(o);o.visible=true}})
  // + stand-ins for the lantern lights r3world adds at run start (6 high, 4 medium, 0 low: the light count is part of
  // every lit program's key; keep this in step with r3world's nL)
  const q=r3Gfx.quality,dum=[];for(let i=q==='high'?6:q==='medium'?4:0;i>0;i--){const d=new THREE.PointLight(0xffffff,0,330,2);dum.push(d);r3Scene.add(d)}
  try{r3Compile(r3Scene,r3Camera)}finally{for(const o of hid)o.visible=false;for(const d of dum)r3Scene.remove(d)}
 }catch(err){r3Idle.full=true;console.error('r3 lobby warm-up',err)}
}
addEventListener('load',()=>r3IdleArm(2500))
// Uploads every pooled geometry/texture once: layers keep pools hidden until first use, and three.js only uploads
// what it draws, so without this the GPU memory count creeps up mid-run (first shot of a weapon, first boss…).
// Renders one frame with everything visible and not culled, then restores; the next real frame overwrites it.
// Wave 8 (perf-final): the draw blocked the page until the driver had linked every program (8.5 s on a cold browser).
// At a run start (hold=true, r3Begin) the run is now held (runFrame ticks nothing) behind the "Entering the trial" veil
// while r3WarmWait does the work in slices of ~10 ms per frame: tasks layers queued in begin (r3WarmTask), then the
// compiles (r3Compile: links in parallel), a poll of KHR_parallel_shader_compile until all are linked, the texture
// uploads one by one, then the upload draw and two settling frames. Mid-run calls (Ascent's rest) only issue the
// compiles and upload textures: the links finish in the background before the new rig is drawn.
const r3Warm={on:false,t0:0,ext:null,veil:null,ms:0,q:[],inBegin:false,phase:0,list:null,i:0,tex:null,n:0}
const r3WarmTexKeys=['map','alphaMap','emissiveMap','normalMap','gradientMap','matcap','bumpMap','roughnessMap','aoMap','specularMap']
// A layer's begin() may hand heavy work (building a rig) to the run-start warm-up: true = queued (it runs, in order,
// before the compiles), false = do it now (no warm-up running: no KHR_parallel_shader_compile, or not in a begin).
function r3WarmTask(fn){if(!r3Warm.inBegin||!r3Warm.ext)return false;r3Warm.q.push(fn);return true}
function r3Prewarm(hold){
 if(!r3Renderer||!r3Scene||!r3Camera)return
 const W=r3Warm
 if(hold&&W.ext){r3Stats.warmPh=[];W.on=true;W.t0=performance.now();W.phase=0;W.list=W.tex=W.top=null;W.i=W.n=0;return}
 try{r3Compile(r3Scene,r3Camera)}catch(err){console.error('r3 prewarm',err)}
 if(W.ext&&r3On){ // (no status query: it would wait for the GPU process to translate them all)
  const seen=new Set()
  r3Scene.traverse(o=>{if(!o.visible)o.traverse(q=>{if(q.material)for(const m of [].concat(q.material))for(const k of r3WarmTexKeys){const t=m[k];if(t&&t.isTexture&&!seen.has(t)&&!r3WarmPlaneTex(t)){seen.add(t);try{r3Renderer.initTexture(t)}catch{}}}})})
  return
 }
 r3PrewarmDraw()
}
function r3WarmPlaneTex(t){for(const k in r3Planes)if(r3Planes[k].tex===t)return true;return false}
// Draws one frame with everything visible and not culled (uploads every pooled geometry and texture), then restores.
// The paint planes stay hidden: their 2048² canvases upload when a painter first draws (rare: telegraphs are native).
function r3PrewarmDraw(){
 const hid=[],cul=[],pl=[]
 for(const k in r3Planes)if(r3Planes[k].mesh)pl.push(r3Planes[k].mesh)
 r3Scene.traverse(o=>{if(!o.visible&&!pl.includes(o)){hid.push(o);o.visible=true}if(o.frustumCulled&&(o.isMesh||o.isPoints||o.isLine||o.isSprite)){cul.push(o);o.frustumCulled=false}})
 try{r3Renderer.render(r3Scene,r3Camera)}catch(err){console.error('r3 prewarm',err)}
 for(const o of hid)o.visible=false
 for(const o of cul)o.frustumCulled=true
 r3PwCheck()
}
// three r149's compile() reads each new program's uniform table at once (getProgram -> getUniforms), and that read waits
// for the program's link: the links ran strictly one after another (~0.05-0.3 s each, 8 s on a cold browser).
// r3Compile answers "no uniforms yet" for a program the driver is still linking, so every compile and link is issued
// at once and the driver links them in parallel. Such a program reads its real table lazily (getUniforms), and so does
// the material (its uniformsList, a self-replacing getter) the first time three needs them, after the link.
// list (optional): compile only these objects (a slice of the scene; lights and fog still come from the scene).
function r3Compile(scene,camera,list){
 const R=r3Renderer,gl=R.getContext(),ext=r3Warm.ext
 R.debug.checkShaderErrors=false
 if(list)scene.traverse=function(cb){for(let i=0;i<list.length;i++)cb(list[i])}
 try{
  if(!ext||window.r3NoLazyCompile){R.compile(scene,camera);return 0}
  // no status query here: any query is a round trip that waits for the GPU process to finish translating every shader
  // issued before it. A program created by this compile() is simply taken as not linked yet.
  const pend=new Set(),fresh=new Set(),gpp=gl.getProgramParameter,cp=gl.createProgram,AU=gl.ACTIVE_UNIFORMS
  const own=k=>Object.prototype.hasOwnProperty.call(gl,k),o1=own('getProgramParameter'),o2=own('createProgram') // (a test probe may wrap them)
  // r3Warm.unl: programs not yet known to be linked (another material may share one issued in an earlier slice)
  const unl=r3Warm.unl||(r3Warm.unl=new WeakSet())
  gl.createProgram=function(){const pr=cp.call(gl);fresh.add(pr);unl.add(pr);return pr}
  gl.getProgramParameter=function(pr,n){if(n===AU&&unl.has(pr)){pend.add(pr);return 0}return gpp.call(gl,pr,n)}
  r3Warm.issuing=true
  try{R.compile(scene,camera)}finally{r3Warm.issuing=false;if(o1)gl.getProgramParameter=gpp;else delete gl.getProgramParameter;if(o2)gl.createProgram=cp;else delete gl.createProgram}
  if(!pend.size)return fresh.size
  const lazy=new Set()
  for(const w of R.info.programs||[]){
   if(!pend.has(w.program))continue
   lazy.add(w)
   if(w.__r3lazy)continue
   const RS=w.getUniforms().constructor;let u=null
   r3Warm.RS=RS;w.__r3lazy=true
   // while issuing, a still-linking program answers with an empty table that is NOT kept
   w.getUniforms=function(){return u||(r3Warm.issuing&&unl.has(w.program)?new RS(gl,w.program):(u=new RS(gl,w.program)))}
  }
  const set=(pr,v)=>Object.defineProperty(pr,'uniformsList',{value:v,writable:true,configurable:true,enumerable:true})
  scene.traverse(o=>{
   if(o.material)for(const m of [].concat(o.material)){
    const pr=R.properties.get(m)
    if(!pr.currentProgram||!lazy.has(pr.currentProgram))continue
    Object.defineProperty(pr,'uniformsList',{configurable:true,enumerable:true,set(v){set(pr,v)},
     get(){const v=r3Warm.RS.seqWithValue(pr.currentProgram.getUniforms().seq,pr.uniforms);set(pr,v);return v}})
   }
  })
  return fresh.size
 }finally{if(list)delete scene.traverse}
}
function r3WarmReady(){ // W.k: programs before it are known to be linked (each is asked once)
 const gl=r3Renderer.getContext(),k=r3Warm.ext.COMPLETION_STATUS_KHR,P=r3Renderer.info.programs||[]
 for(;r3Warm.k<P.length;r3Warm.k++){const g=P[r3Warm.k].program;if(g&&!gl.getProgramParameter(g,k))return false;if(g&&r3Warm.unl)r3Warm.unl.delete(g)}
 return true
}
// Called by r3Frame while a run start warms up: true = still warming (nothing is drawn, the run is held).
function r3WarmWait(){
 const W=r3Warm,now=performance.now(),end=now+10
 if(now-W.t0<20000&&W.phase<6){
  if(typeof runLast==='number')runLast=now+1e7 // runFrame: no tick on the next frame (it resets runLast itself)
  r3WarmVeil(true)
  const ph0=W.phase
  try{
   if(W.phase===0){while(W.q.length&&performance.now()<end){const f=W.q.shift();try{f()}catch(err){console.error('r3 warm task',err)}}if(!W.q.length)W.phase=1}
   else if(W.phase===1){
    if(!W.list){W.list=[];r3Scene.traverse(o=>{if(o.material)W.list.push(o)});W.i=0}
    // at most ~3 new programs a frame: the GPU process translates each shader on its main thread (~10 ms a program),
    // and the page's frames wait on that thread
    let made=0
    while(W.i<W.list.length&&made<(window.r3WarmCap||999)&&performance.now()<end){const j=Math.min(W.list.length,W.i+6);made+=r3Compile(r3Scene,r3Camera,W.list.slice(W.i,j))|0;W.i=j}
    if(W.i>=W.list.length){
     W.list=null;W.phase=2;W.k=0
     // a fence after the last compile: until the GPU process has reached it (polled without waiting), any status
     // query would block the page until every shader is translated
     const gl=r3Renderer.getContext();try{W.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}catch{W.fence=null}
    }
   }
   else if(W.phase===2){
    const gl=r3Renderer.getContext()
    if(W.fence){if(gl.getSyncParameter(W.fence,gl.SYNC_STATUS)!==gl.SIGNALED)return true;gl.deleteSync(W.fence);W.fence=null}
    if(r3WarmReady())W.phase=3
   }
   else if(W.phase===3){
    if(!W.tex){const seen=new Set();W.tex=[];W.i=0;r3Scene.traverse(o=>{if(o.material)for(const m of [].concat(o.material))for(const k of r3WarmTexKeys){const t=m[k];if(t&&t.isTexture&&!seen.has(t)&&!r3WarmPlaneTex(t)&&!t.isRenderTargetTexture){seen.add(t);W.tex.push(t)}}})}
    while(W.i<W.tex.length&&performance.now()<end)try{r3Renderer.initTexture(W.tex[W.i++])}catch{}
    if(W.i>=W.tex.length){W.tex=null;W.phase=4}
   }
   else if(W.phase===4){ // the upload draw, a few hidden pools per frame (one draw of them all took ~0.45 s)
    if(!W.top){
     W.top=[];W.i=0
     const pl=[];for(const k in r3Planes)if(r3Planes[k].mesh)pl.push(r3Planes[k].mesh)
     const walk=o=>{for(const c of o.children){if(!c.visible){if(!pl.includes(c))W.top.push(c)}else walk(c)}}
     walk(r3Scene)
    }
    const hid=[],cul=[];let n=0
    while(W.i<W.top.length&&n<80){
     const t=W.top[W.i++]
     t.traverse(o=>{if(!o.visible){hid.push(o);o.visible=true}if(o.frustumCulled&&(o.isMesh||o.isPoints||o.isLine||o.isSprite)){cul.push(o);o.frustumCulled=false;n++}})
    }
    try{r3Renderer.render(r3Scene,r3Camera)}finally{for(const o of hid)o.visible=false;for(const o of cul)o.frustumCulled=true}
    if(W.i>=W.top.length){W.top=null;r3PwCheck();W.phase=5;W.n=0}
   }
   else{ // two real frames behind the veil: the GPU finishes the first use of every program (and post) here
    if(r3Hooks.render)r3Hooks.render(r3Renderer,r3Scene,r3Camera,0);else r3Renderer.render(r3Scene,r3Camera)
    if(++W.n>=2)W.phase=6
   }
  }catch(err){console.error('r3 warm',err);W.phase=W.phase>=4?6:4}
  if(W.phase!==ph0)(r3Stats.warmPh||(r3Stats.warmPh=[])).push(W.phase+'@'+Math.round(performance.now()-W.t0))
  return true
 }
 W.on=false
 if(W.fence){try{r3Renderer.getContext().deleteSync(W.fence)}catch{}W.fence=null}
 if(W.phase<5)r3PrewarmDraw()
 W.ms=r3Stats.warm=Math.round(performance.now()-W.t0)
 r3WarmVeil(false)
 r3Last=performance.now()
 if(typeof runLast==='number')runLast=r3Last
 return false
}
function r3WarmVeil(on){
 let v=r3Warm.veil
 if(on&&!v){v=r3Warm.veil=document.createElement('div');v.id='r3warm';v.innerHTML='<span>Entering the trial</span>';document.body.appendChild(v)}
 if(v)v.classList.toggle('on',on)
}
// Reports programs that failed to compile (three's own check is off, see r3Prewarm). Each program is checked once.
const r3PwChecked=new WeakSet()
function r3PwCheck(){
 const gl=r3Renderer.getContext()
 for(const p of r3Renderer.info.programs||[]){
  if(!p.program||r3PwChecked.has(p.program))continue
  r3PwChecked.add(p.program)
  if(!gl.getProgramParameter(p.program,gl.LINK_STATUS)&&!gl.isContextLost())console.error('r3 shader program '+(p.name||p.cacheKey&&p.cacheKey.slice(0,40))+' failed: '+gl.getProgramInfoLog(p.program))
 }
}
function r3ApplyQuality(){
 const q=r3Quality[r3Gfx.quality]||r3Quality.high
 r3GovSet(0) // a choice by the player starts the governor afresh at full detail
 const shadows=!!(r3Gfx.shadows&&q.shadow)
 r3Renderer.shadowMap.enabled=shadows
 r3Sun.castShadow=shadows
 if(shadows&&r3Sun.shadow.mapSize.x!==q.shadow){
  r3Sun.shadow.mapSize.set(q.shadow,q.shadow)
  if(r3Sun.shadow.map){r3Sun.shadow.map.dispose();r3Sun.shadow.map=null}
 }
 for(const k in r3Planes)r3SizePlane(r3Planes[k],q.paint)
 r3Scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>m.needsUpdate=true)})
 r3Resize()
}
function r3Resize(){
 if(!r3Renderer)return
 const cv=r3Renderer.domElement,w=cv.clientWidth||innerWidth,h=cv.clientHeight||innerHeight
 const pr=r3GovRatio(w,h)
 if(Math.abs(r3Renderer.getPixelRatio()-pr)>1e-3)r3Renderer.setPixelRatio(pr)
 r3Renderer.setSize(w,h,false)
 r3Camera.aspect=w/Math.max(1,h)
 r3Camera.updateProjectionMatrix()
}

// ---------- adaptive governor (wave 8, perf lead) ----------
// Holds 60 fps by lowering cost at run time, in this order: internal render scale, then cheaper post (fewer MSAA
// samples, no grain/tilt-shift), then shadow-map updates every 3rd frame, then lower scale again. Nothing here
// recompiles a shader or touches r3Gfx (the player's saved choice). Hysteresis: it steps down after two slow windows
// (or one very slow one) and steps up again when the display shows clear headroom (>= 90 Hz screens), or by probing:
// after a calm spell it tries one level up and, if that is slow again within 4 s, waits twice as long before the next try.
// r3GovOpts.on=false pins level 0 (tests, profiling). r3Stats.gov = current level.
const r3GovOpts={on:true,slowMs:18.5,headMs:11,pin:-1} // pin >= 0 forces that level (tests, A/B)
const r3GovSteps=[ // scale = share of the quality's pixel ratio; msaa = max samples of the post target; post 0 = cheap
 {scale:1,msaa:4,post:1,shadowEvery:1},
 {scale:.85,msaa:4,post:1,shadowEvery:1},
 {scale:.75,msaa:4,post:1,shadowEvery:1},
 {scale:.75,msaa:2,post:0,shadowEvery:1},
 {scale:.75,msaa:0,post:0,shadowEvery:1},
 {scale:.75,msaa:0,post:0,shadowEvery:3},
 {scale:.62,msaa:0,post:0,shadowEvery:3},
 {scale:.5,msaa:0,post:0,shadowEvery:3}
]
const r3Gov={level:0,step:r3GovSteps[0],win:[],winT:0,bad:0,good:0,settle:0,probeAt:0,probeWait:10,last:0,frame:0}
// The pixel ratio the renderer uses: quality dpr, capped to the quality's pixel budget, times the governor's scale.
function r3GovRatio(w,h){
 const q=r3Quality[r3Gfx.quality]||r3Quality.high
 let pr=Math.min(devicePixelRatio||1,q.dpr)
 const px=w*h*pr*pr
 if(px>q.px)pr*=Math.sqrt(q.px/px)
 return Math.max(.35,pr*r3Gov.step.scale)
}
// MSAA samples for the post target (r3post.js): 4 up to ~1440p internal, 2 above, then the governor's cap.
function r3GovSamples(){
 if(!r3Renderer)return 4
 const s=r3Renderer.getDrawingBufferSize(r3Tmp2)
 return Math.min(s.x*s.y>3.8e6?2:4,r3Gov.step.msaa)
}
function r3GovCheapPost(){return r3Gov.step.post===0}
function r3GovSet(level,resize){
 level=Math.max(0,Math.min(r3GovSteps.length-1,level|0))
 const was=r3Gov.step
 r3Gov.level=level;r3Gov.step=r3GovSteps[level];r3Stats.gov=level
 r3Gov.win.length=0;r3Gov.winT=0;r3Gov.bad=0;r3Gov.good=0;r3Gov.settle=1.2
 if(r3Renderer){
  if(r3Gov.step.shadowEvery===1)r3Renderer.shadowMap.autoUpdate=true
  if(resize&&was.scale!==r3Gov.step.scale)r3Resize()
 }
}
// Called by r3Frame with the real time since the last frame (ms, unclamped).
function r3GovTick(ms){
 const g=r3Gov,st=r3Gov.step
 // shadow maps: refreshed every shadowEvery-th frame at the cheap levels (no recompile, unlike switching shadows off)
 g.frame++
 if(g.frame%600===0)r3PwCheck() // programs compiled after the prewarm (a cheap WeakSet walk)
 if(st.shadowEvery>1&&r3Renderer.shadowMap.enabled){r3Renderer.shadowMap.autoUpdate=false;if(g.frame%st.shadowEvery===0)r3Renderer.shadowMap.needsUpdate=true}
 if(r3GovOpts.pin>=0){if(g.level!==r3GovOpts.pin)r3GovSet(r3GovOpts.pin,true);return}
 if(!r3GovOpts.on){if(g.level)r3GovSet(0,true);return}
 // only real play counts: not paused/choosing/cinematics, not a hidden tab or a one-off hitch (compiles, GC)
 if(typeof state!=='undefined'&&state!=='running'||ms>250||ms<=0){g.win.length=0;g.winT=0;return}
 if(g.settle>0){g.settle-=ms/1000;return}
 g.win.push(ms);g.winT+=ms
 if(g.winT<1000)return
 const a=g.win.sort((x,y)=>x-y),n=a.length,p10=a[n*.1|0],p90=a[n*.9|0]
 let slow=0;for(const v of a)if(v>r3GovOpts.slowMs)slow++
 g.win.length=0;g.winT=0
 const share=slow/n,now=r3Time
 // a steady frame rate below 60 with no jitter is a slower display (50 Hz), not a slow game
 const steady=p10>r3GovOpts.slowMs&&p90<p10*1.12
 if(share>.1&&!steady){
  g.good=0;g.bad++
  if(g.bad>=2||share>.4){
   if(now-g.probeAt<4&&g.probeAt>0)g.probeWait=Math.min(120,g.probeWait*2) // the last step up did not hold
   g.probeAt=0
   if(g.level<r3GovSteps.length-1)r3GovSet(g.level+1,true)
  }
  return
 }
 g.bad=0;g.good++
 if(!g.level)return
 // clear headroom on a fast display: step up at once; at 60 Hz probe after probeWait calm seconds
 if((p90<r3GovOpts.headMs&&g.good>=3)||g.good>=g.probeWait){g.probeAt=now;r3GovSet(g.level-1,true)}
}

// ---------- paint planes ----------
// PERFORMANCE (wave 8): uploading these canvases was the whole 3D frame cost (two 2048² uploads per frame took the
// game from 240 fps to 11 fps on an RTX 4060 Ti). Three rules keep them cheap; do not undo any of them:
//  1. A plane is uploaded only on frames where a painter really drew something (r3PlaneWatch sets pl.dirty);
//     an untouched plane is hidden and costs nothing.
//  2. The canvas is CPU-backed (willReadFrequently): a GPU-backed 2D canvas takes a slow read-back path into WebGL.
//  3. The upload needs no conversion: flipY false (the plane's uv is flipped instead), premultiplied alpha (the
//     shader undoes it, see r3PlaneShader), no mipmaps.
const r3PlaneOps=['fill','stroke','fillRect','strokeRect','drawImage','fillText','strokeText','putImageData']
function r3PlaneWatch(pl){
 const g=pl.g
 for(const op of r3PlaneOps){
  const fn=g[op]
  g[op]=function(){pl.dirty=true;return fn.apply(g,arguments)}
 }
}
// The canvas arrives premultiplied and still sRGB-encoded (the texture is LinearEncoding so nothing converts it on
// upload): turn it back into straight linear colour here, so blending and the look are the same as before.
function r3PlaneShader(sh){
 sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',
  '#ifdef USE_MAP\n vec4 r3pTex=texture2D(map,vUv);\n vec3 r3pC=min(vec3(1.),r3pTex.rgb/max(r3pTex.a,.004));\n'+
  ' r3pC=mix(pow(r3pC*.9478672986+.0521327014,vec3(2.4)),r3pC*.0773993808,vec3(lessThanEqual(r3pC,vec3(.04045))));\n'+
  ' diffuseColor*=vec4(r3pC,r3pTex.a);\n#endif')
}
function r3MakePlanes(){
 for(const [k,h] of [['under',.6],['over',r3OverH]]){
  const cv=document.createElement('canvas'),tex=new THREE.CanvasTexture(cv)
  tex.generateMipmaps=false
  tex.minFilter=tex.magFilter=THREE.LinearFilter
  tex.flipY=false
  tex.premultiplyAlpha=true
  const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false,fog:false})
  mat.onBeforeCompile=r3PlaneShader
  const geo=new THREE.PlaneGeometry(1,1),uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
  const mesh=new THREE.Mesh(geo,mat)
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=h
  mesh.renderOrder=k==='under'?1:5
  mesh.frustumCulled=false
  mesh.visible=false
  r3Scene.add(mesh)
  const pl={cv,g:cv.getContext('2d',{willReadFrequently:true}),tex,mesh,size:0,px:0,used:false,dirty:false}
  r3PlaneWatch(pl)
  r3Planes[k]=pl
 }
}
function r3SizePlane(pl,px){
 if(pl.px===px)return
 pl.px=px;pl.cv.width=pl.cv.height=px
 pl.tex.dispose()
}
// Draws every painter of one plane into its canvas, with `c` pointing at that canvas in world coordinates.
function r3PaintPlane(where){
 const pl=r3Planes[where],list=r3Painters[where]
 // Cover the visible ground: the far edge of a tilted view is wider than the screen.
 const span=Math.ceil(Math.max(W,H)*1.7/64)*64,px=pl.px,k=px/span
 // Snap the centre to whole texels so painted art does not shimmer while the camera moves.
 const cx=Math.round(r3Cam.x*k)/k,cy=Math.round(r3Cam.y*k)/k
 const g=pl.g
 g.setTransform(1,0,0,1,0,0)
 // Only a canvas that was drawn on last frame needs clearing; an untouched one is already empty.
 if(pl.used)g.clearRect(0,0,px,px)
 pl.dirty=false
 if(!list.length){pl.used=false;pl.mesh.visible=false;return}
 pl.mesh.position.x=cx;pl.mesh.position.z=cy
 pl.mesh.scale.set(span,span,1)
 g.setTransform(k,0,0,k,px/2-cx*k,px/2-cy*k)
 const prev=c
 c=g
 try{for(const fn of list){g.save();try{fn()}catch(err){if(!fn.errors){fn.errors=1;console.error('r3 painter',err)}}g.restore()}}
 finally{c=prev;g.globalAlpha=1}
 // Upload and show the plane only when a painter drew on it this frame (see the PERFORMANCE note above).
 pl.used=pl.dirty
 pl.mesh.visible=pl.used
 if(pl.used){pl.tex.needsUpdate=true;r3Stats.paints=(r3Stats.paints||0)+1}
}

// ---------- run lifecycle ----------
function r3Begin(stageNo){
 if(!r3Init())return false
 r3StageNo=stageNo
 const s=r3Stages[stageNo]||r3Stages[0]
 r3Scene.background=new THREE.Color(s.sky)
 r3Scene.fog=new THREE.Fog(s.fog,s.fogNear,s.fogFar)
 r3Hemi.color.set(s.hemiSky);r3Hemi.groundColor.set(s.hemiGround);r3Hemi.intensity=s.hemi
 r3Sun.color.set(s.sun);r3Sun.intensity=s.sunI
 if(p){r3Cam.x=p.x;r3Cam.y=p.y}
 r3Time=0;r3Last=performance.now()
 r3Gov.settle=2;r3Gov.probeAt=0;r3Gov.win.length=0;r3Gov.winT=0;r3Gov.bad=0;r3Gov.good=0
 r3On=true
 document.body.classList.add('r3')
 r3Warm.q.length=0;r3Warm.inBegin=true
 try{for(const l of r3Layers)if(l.begin)r3Safe(l,'begin',stageNo)}finally{r3Warm.inBegin=false}
 r3Prewarm(true)
 return true
}
function r3End(){
 if(!r3On)return
 r3On=false
 if(r3Warm.on){r3Warm.on=false;r3WarmVeil(false)}
 document.body.classList.remove('r3')
 for(const l of r3Layers)if(l.end)r3Safe(l,'end')
}
// ---------- camera ----------
// Framing per Camera step (index 0 Far, 1 Near, 2 Close; the wheel blends between them): k = share of the Far distance,
// pitch, reach = world distance that must stay on screen below and to each side of the player whatever the screen
// (it holds Close back on narrow phones; foes need ~1.5 s of warning), lead = how far the focus moves towards the
// camera as a share of what would centre the player between the bottom and top edges (the tilted view shows far more
// ground above the player than below). Far is the original framing exactly.
const r3CamFrame={k:[1,.8,.62],pitch:[.93,.9,.85],reach:[0,250,230],lead:[0,.35,.5],kPhone:[1,.72,.5],reachPhone:[0,190,150]}
function r3CamLerp(a,z){const i=z>=1?1:0,f=z-i;return a[i]+(a[i+1]-a[i])*f}
// Sets r3Cam.base/dist/pitch/lead from r3Cam.zoom and the screen shape (other layers read dist/pitch every frame).
function r3CamFit(){
 const vfov=r3Cam.fov*Math.PI/180,aspect=r3Camera.aspect||1.6,tv=Math.tan(vfov/2)
 // Far: the distance that shows about the same width of the world as the 2D view.
 const base=Math.max(650,Math.min(2200,W*.92/(2*tv*aspect)))
 const z=r3Cam.zoom,pitch=r3CamLerp(r3CamFrame.pitch,z)
 let dist=base,lead=0
 if(z>0){
  // Ground from the focus to the bottom / top screen edge, per unit of camera distance.
  const sp=Math.sin(pitch),cp=Math.cos(pitch),below=cp-sp/Math.tan(pitch+vfov/2),above=sp/Math.tan(pitch-vfov/2)-cp
  const lk=r3CamLerp(r3CamFrame.lead,z)*Math.min(1,aspect)*(above-below)/2
  const ph=aspect<.8
  dist=Math.min(base,Math.max(base*r3CamLerp(ph?r3CamFrame.kPhone:r3CamFrame.k,z),r3CamLerp(ph?r3CamFrame.reachPhone:r3CamFrame.reach,z)/Math.min(tv*aspect,below+lk)))
  lead=lk*dist
 }
 r3Cam.base=base;r3Cam.dist=dist;r3Cam.pitch=pitch;r3Cam.lead=lead
}
function r3UpdateCamera(dt){
 const target=p||{x:0,y:0},real=dt||1/60
 const follow=1-Math.exp(-real*9)
 if(r3Cam.zoom!==r3Cam.zoomT){
  r3Cam.zoom+=(r3Cam.zoomT-r3Cam.zoom)*(1-Math.exp(-real*7))
  if(Math.abs(r3Cam.zoomT-r3Cam.zoom)<.002)r3Cam.zoom=r3Cam.zoomT
 }
 r3CamFit()
 r3Cam.x+=(target.x-r3Cam.x)*follow
 r3Cam.y+=(target.y+r3Cam.lead-r3Cam.y)*follow
 {const fs=r3Stages[r3StageNo]||r3Stages[0],fg=r3Scene.fog // fog scales with camera distance (phone view sits much farther back)
  if(fg){fg.near=r3Cam.dist*(fs.fogK?fs.fogK[0]:.95);fg.far=r3Cam.dist*(fs.fogK?fs.fogK[1]:2.2)}}
 const shake=run?run.shake:0
 r3Cam.shakeX=Math.sin(r3Time*83)*shake*14;r3Cam.shakeY=Math.cos(r3Time*71)*shake*14
 const x=r3Cam.x+r3Cam.shakeX,z=r3Cam.y+r3Cam.shakeY
 r3Camera.fov=r3Cam.fov
 r3Camera.position.set(x,Math.sin(r3Cam.pitch)*r3Cam.dist,z+Math.cos(r3Cam.pitch)*r3Cam.dist)
 r3Camera.lookAt(x,18,z)
 r3Camera.updateProjectionMatrix()
 // The sun's shadow box follows the view.
 const s=r3Stages[r3StageNo]||r3Stages[0],d=s.sunDir
 r3Sun.position.set(x+d[0]*1400,d[1]*1400,z+d[2]*1400)
 r3Sun.target.position.set(x,0,z)
}
// A run starts at the saved framing at once (no zoom glide), with the lead already applied.
r3Layer({name:'camera',order:-1000,begin(){
 r3Cam.zoom=r3Cam.zoomT=r3Gfx.zoom
 if(r3Camera&&typeof W==='number'){r3CamFit();if(p)r3Cam.y=p.y+r3Cam.lead}
}})
// Mouse wheel over the battlefield during a run: zoom anywhere between Far and Close (one notch ≈ half a step). It is
// saved like the Camera setting, which then names the nearest step. Ctrl+wheel stays the browser's page zoom.
let r3WheelSave=0
function r3CamWheel(e){
 if(!r3On||typeof state==='undefined'||state!=='running'||e.ctrlKey)return
 const t=e.target,ov=document.getElementById('overlay')
 if(!t||t.tagName!=='CANVAS'||(ov&&ov.open))return
 e.preventDefault()
 const px=e.deltaMode===1?e.deltaY*40:e.deltaMode===2?e.deltaY*800:e.deltaY
 const z=Math.max(0,Math.min(2,r3Cam.zoomT-Math.max(-240,Math.min(240,px))/200))
 if(z===r3Cam.zoomT)return
 r3Cam.zoomT=z;r3Gfx.zoom=Math.round(z*1000)/1000;r3Gfx.camera=z<.5?'far':z<1.5?'near':'close'
 clearTimeout(r3WheelSave);r3WheelSave=setTimeout(r3SaveGfx,400)
}
addEventListener('wheel',r3CamWheel,{passive:false})
// Renders one 3D frame. Called by game.js draw() instead of the 2D world drawing.
function r3Frame(){
 if(!r3On)return
 if(r3Warm.on&&r3WarmWait())return
 const t0=performance.now(),raw=t0-r3Last,real=Math.min(.1,raw/1000)
 r3Last=t0
 r3GovTick(raw)
 const dt=state==='running'?real:0
 r3Time+=dt
 r3UpdateCamera(real)
 for(const h of r3Hooks.camera)try{h(real,dt)}catch(err){console.error('r3 camera hook',err)}
 r3PaintPlane('under');r3PaintPlane('over')
 for(const l of r3Layers)if(l.frame)r3Safe(l,'frame',dt,r3Time)
 if(r3Hooks.render){try{r3Hooks.render(r3Renderer,r3Scene,r3Camera,dt)}catch(err){console.error('r3 render hook',err);r3Hooks.render=null;r3Renderer.render(r3Scene,r3Camera)}}
 else r3Renderer.render(r3Scene,r3Camera)
 const info=r3Renderer.info.render
 r3Stats.calls=info.calls;r3Stats.tris=info.triangles
 r3Stats.frameMs=r3Stats.frameMs*.9+(performance.now()-t0)*.1
 if(real>0)r3Stats.fps=r3Stats.fps*.9+(1/real)*.1
}

// ---------- helpers for the other 3D modules ----------
function r3Pos(x,y,h=0,out=new THREE.Vector3()){return out.set(x,h,y)}
// World point → screen point in CSS pixels ({x, y, on}: on is false behind the camera or off screen).
function r3Project(x,y,h=0){
 if(!r3Camera)return {x:0,y:0,on:false}
 const v=r3Tmp.set(x,h,y).project(r3Camera),cv=r3Renderer.domElement
 const sx=(v.x+1)/2*cv.clientWidth,sy=(1-v.y)/2*cv.clientHeight
 return {x:sx,y:sy,on:v.z<1&&sx>-80&&sy>-80&&sx<cv.clientWidth+80&&sy<cv.clientHeight+80}
}
// Toon materials share one 3-step light ramp for the painted look. Cached per colour + options.
let r3GradTex=null
const r3MatCache=new Map()
function r3Ramp(){
 if(!r3GradTex){
  r3GradTex=new THREE.DataTexture(new Uint8Array([70,150,255]),3,1,THREE.RedFormat)
  r3GradTex.minFilter=r3GradTex.magFilter=THREE.NearestFilter
  r3GradTex.needsUpdate=true
 }
 return r3GradTex
}
function r3Toon(color,opts){
 const key='toon'+color+(opts?JSON.stringify(opts):'')
 let m=r3MatCache.get(key)
 if(!m){m=new THREE.MeshToonMaterial(Object.assign({color:new THREE.Color(color),gradientMap:r3Ramp()},opts||{}));r3MatCache.set(key,m)}
 return m
}
// Ink outline: a back-face shell drawn slightly larger than the mesh (add it as a child).
function r3Ink(color='#0b1719'){
 const key='ink'+color
 let m=r3MatCache.get(key)
 if(!m){m=new THREE.MeshBasicMaterial({color:new THREE.Color(color),side:THREE.BackSide});r3MatCache.set(key,m)}
 return m
}
// Soft round glow texture and additive sprite materials (cached per colour).
let r3GlowTex=null
function r3Glow(color,opacity=1){
 const key='glow'+color+opacity
 let m=r3MatCache.get(key)
 if(!m){
  if(!r3GlowTex){
   const cv=document.createElement('canvas');cv.width=cv.height=128
   const g=cv.getContext('2d'),grad=g.createRadialGradient(64,64,2,64,64,64)
   grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(.35,'rgba(255,255,255,.45)');grad.addColorStop(1,'rgba(255,255,255,0)')
   g.fillStyle=grad;g.fillRect(0,0,128,128)
   r3GlowTex=new THREE.CanvasTexture(cv)
  }
  m=new THREE.SpriteMaterial({map:r3GlowTex,color:new THREE.Color(color),transparent:true,opacity,
   blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false})
  r3MatCache.set(key,m)
 }
 return m
}
// Removes and disposes everything under a group (geometries and per-object materials, not cached ones).
function r3Dispose(obj){
 if(!obj)return
 obj.parent&&obj.parent.remove(obj)
 obj.traverse(o=>{
  if(o.geometry)o.geometry.dispose()
  for(const m of [].concat(o.material||[]))if(m&&![...r3MatCache.values()].includes(m))m.dispose()
 })
}
