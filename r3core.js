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
 // fps: frame-rate cap (r3Pace below): 'auto' | 'display' | frames per second; fpsShow: the corner readout
 if(!(g.fps==='auto'||g.fps==='display'||typeof g.fps==='number'&&g.fps>=29&&g.fps<=400))g.fps='auto'
 g.fpsShow=g.fpsShow===true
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
 r3Renderer.capabilities.getMaxAnisotropy() // a sync query: ask now, while the GPU process is idle (later it waited 0.37 s)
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
  if(!r3Renderer){r3Init(true);r3PmremIssue();return r3IdleArm(150)}
  const l=r3Layers.find(l=>l.init&&!l.__r3i)
  if(l){l.__r3i=true;r3Safe(l,'init',r3Scene);return r3IdleArm(150)}
  if(!r3PmremReady())return r3IdleArm(150)
  r3Idle.full=true
  r3Renderer.debug.checkShaderErrors=false
  // programs depend on fog and light counts: compile with the in-run fog (r3Begin sets the real one)
  const s0=r3Stages[0];if(!r3Scene.fog)r3Scene.fog=new THREE.Fog(s0.fog,s0.fogNear,s0.fogFar)
  const hid=[];r3Scene.traverse(o=>{if(!o.visible){hid.push(o);o.visible=true}})
  // + stand-ins for the lantern lights r3world adds at run start (6 high, 4 medium, 0 low: the light count is part of
  // every lit program's key; keep this in step with r3world's nL)
  const q=r3Gfx.quality,dum=[];for(let i=q==='high'?6:q==='medium'?4:0;i>0;i--){const d=new THREE.PointLight(0xffffff,0,330,2);dum.push(d);r3Scene.add(d)}
  try{r3Compile(r3Scene,r3Camera);const cs=[];r3Scene.traverse(o=>{if(o.castShadow&&o.material)cs.push(o)});r3CompileShadow(cs)}finally{for(const o of hid)o.visible=false;for(const d of dum)r3Scene.remove(d)}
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
 if(hold&&W.ext){r3Stats.warmPh=[];W.on=true;W.t0=performance.now();W.phase=0;W.list=W.tex=W.top=null;W.sh=false;W.i=W.n=0;W.skip=true;r3PmremIssue();return}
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
// Shadow-pass programs (cold start, wave 8): three's compile() skips the depth materials the shadow map draws the casters
// with, so those programs were first made by the upload draw behind the veil and linked one by one there (one frame of
// 240-370 ms on a cold browser, GetProgramiv waiting). This compiles them in parallel with the rest: each caster gets,
// for the compile only, a stand-in MeshDepthMaterial set up exactly as WebGLShadowMap's getDepthMaterial would (same
// program key: side, map, alphaMap, alphaTest, displacement; its own customDepthMaterial if it has one), rendered "into"
// a render target with no fog (no tone mapping, linear output, no fog: as in the shadow pass). Stand-ins are kept: they hold the programs.
const r3ShadowPw={rt:null,mats:new Map(),side:{0:1,1:0,2:2}}
function r3CompileShadow(list){
 const R=r3Renderer
 if(!R||!R.shadowMap.enabled||!r3Sun||!r3Sun.castShadow||!list.length)return 0
 const S=r3ShadowPw,objs=[],saved=[]
 const pick=(o,m)=>{
  const side=m.shadowSide!==null&&m.shadowSide!==undefined?m.shadowSide:S.side[m.side]
  let d=o.customDepthMaterial
  if(!d){
   const k=side+'|'+!!m.map+'|'+!!m.alphaMap+'|'+(m.alphaTest>0)+'|'+!!(m.displacementMap&&m.displacementScale!==0)+'|'+!!m.wireframe
   d=S.mats.get(k);if(!d){d=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});S.mats.set(k,d)}
  }
  d.side=side;d.wireframe=m.wireframe;d.map=m.map;d.alphaMap=m.alphaMap;d.alphaTest=m.alphaTest
  d.displacementMap=m.displacementMap;d.displacementScale=m.displacementScale;d.displacementBias=m.displacementBias
  return d
 }
 for(const o of list){
  if(!o.castShadow||!(o.isMesh||o.isLine||o.isPoints)||!o.material)continue
  saved.push(o,o.material);objs.push(o)
  o.material=Array.isArray(o.material)?o.material.map(m=>pick(o,m)):pick(o,o.material)
 }
 if(!objs.length)return 0
 if(!S.rt)S.rt=new THREE.WebGLRenderTarget(1,1)
 const prev=R.getRenderTarget(),fog=r3Scene.fog
 R.setRenderTarget(S.rt);r3Scene.fog=null // the shadow pass draws with no scene (no fog in the program key)
 try{return r3Compile(r3Scene,r3Camera,objs)}
 finally{r3Scene.fog=fog;R.setRenderTarget(prev);for(let i=0;i<saved.length;i+=2)saved[i].material=saved[i+1]}
}
// Env map converter (cold start, wave 8): the kit's materials carry an equirect env map (r3kit r3rEnvTex), and three
// turns it into a cube-UV map the first time a compile meets it: it builds its two converter programs (equirect ->
// cube UV, blur) and draws with them at once (useProgram waited 195 + 63 ms in the first compile slice, cold).
// This issues the same two programs early, in parallel (same key: same shaders, defines from the same texture size,
// drawn into a render target with no lights or fog), so that conversion later finds them linked. Uses r149 internals
// of PMREMGenerator (_setSize, _allocateTargets, _lodPlanes, _blurMaterial, _equirectMaterial); the generator is kept
// (it holds the programs). Safe to call more than once; does nothing without KHR_parallel_shader_compile.
function r3PmremIssue(){
 const R=r3Renderer
 if(r3ShadowPw.pm||!R||!r3Warm.ext||typeof r3rEnvTex!=='function'||window.r3NoPmWarm)return // (r3NoPmWarm: test switch)
 try{
  const tex=r3rEnvTex(),img=tex.image;if(!img||!img.width)return
  const c=R.compile;R.compile=function(){} // the generator's own compiles wait for each link: only build the materials
  let pm
  try{pm=new THREE.PMREMGenerator(R);pm.compileEquirectangularShader();pm._setSize(img.width/4);const t=pm._allocateTargets();if(t&&t.dispose)t.dispose()}
  finally{R.compile=c}
  r3ShadowPw.pm=pm
  if(!pm._blurMaterial||!pm._equirectMaterial||!pm._lodPlanes||!pm._lodPlanes[0])return
  const g=pm._lodPlanes[0],cam=new THREE.OrthographicCamera(),prev=R.getRenderTarget()
  if(!r3ShadowPw.rt)r3ShadowPw.rt=new THREE.WebGLRenderTarget(1,1)
  R.setRenderTarget(r3ShadowPw.rt)
  try{r3Compile(new THREE.Scene(),cam,[new THREE.Mesh(g,pm._equirectMaterial),new THREE.Mesh(g,pm._blurMaterial)])}finally{R.setRenderTarget(prev)}
  r3ShadowPw.pmP=[pm._equirectMaterial,pm._blurMaterial].map(m=>{const p=R.properties.get(m).currentProgram;return p&&p.program}).filter(Boolean)
 }catch(err){console.error('r3 pmrem warm',err)}
}
// true once those two programs are linked (then they leave r3Warm.unl: a compile that meets the env map must not
// convert it with a still-linking program's empty uniform table). Ask before the first compile of the scene.
function r3PmremReady(){
 const P=r3ShadowPw.pmP;if(!P||!P.length)return true
 const gl=r3Renderer.getContext(),k=r3Warm.ext.COMPLETION_STATUS_KHR
 while(P.length){if(!gl.getProgramParameter(P[0],k))return false;if(r3Warm.unl)r3Warm.unl.delete(P[0]);P.shift()}
 return true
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
   // GPU-process pacing: the next slice of compiles / uploads / upload draws waits until the GPU process has finished
   // the last one (its fence, polled without waiting). Piled-up work there blocked the page's frames for 100-370 ms
   // (attachShader / linkProgram / a getParameter waiting on that thread).
   if(W.pf){const gl=r3Renderer.getContext();if(gl.getSyncParameter(W.pf,gl.SYNC_STATUS)!==gl.SIGNALED)return true;gl.deleteSync(W.pf);W.pf=null}
   if(W.skip){W.skip=false;return true} // the click's frame (r3Begin) does no warm-up work of its own
   if(W.phase===0){while(W.q.length&&performance.now()<end){const f=W.q.shift();try{f()}catch(err){console.error('r3 warm task',err)}}if(!W.q.length)W.phase=1}
   else if(W.phase===1){
    if(!W.list&&!r3PmremReady())return true // the env map converter's programs first (r3PmremIssue)
    if(!W.list){W.list=[];r3Scene.traverse(o=>{if(o.material)W.list.push(o)});W.i=0}
    let made=0
    // Chunks of 4 objects (one object per call cost 0.2 s on a warm start: each call walks the scene for lights); a frame
    // stops at a weight of 4 new programs (Physical 4, Standard 3, others 1): the GPU process translates each shader on
    // its main thread and the page waits once its command buffer is full (a frame with ~8 kit programs took 220-360 ms;
    // 1 Physical program takes ~40-60 ms there on a cold browser).
    while(W.i<W.list.length&&made<(window.r3WarmCap||4)&&performance.now()<end){
     const j=Math.min(W.list.length,W.i+(window.r3WarmChunk||4)),sl=W.list.slice(W.i,j);W.i=j
     const f=(W.sh?r3CompileShadow(sl):r3Compile(r3Scene,r3Camera,sl))|0
     if(f){let w=1;if(!W.sh)for(const o of sl){const m=[].concat(o.material)[0];if(m)w=Math.max(w,m.isMeshPhysicalMaterial?4:m.isMeshStandardMaterial?3:1)}made+=f*w}
    }
    // then the same objects once more for the shadow pass's depth programs (r3CompileShadow)
    if(made)r3WarmFence()
    if(W.i>=W.list.length&&!W.sh){W.sh=true;W.i=0;W.list=W.list.filter(o=>o.castShadow)}
    if(W.i>=W.list.length){
     W.list=null;W.sh=false;W.phase=2;W.k=0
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
    // at most ~1.5 MPx a frame: the upload (and mipmaps) runs in the GPU process; 46 textures in one frame held it 0.3 s
    let px=0
    while(W.i<W.tex.length&&performance.now()<end&&px<(window.r3WarmPx||1.5e6)){const t=W.tex[W.i++],im=t.image;px+=im&&im.width?im.width*im.height:65536;try{r3Renderer.initTexture(t)}catch{}}
    r3WarmFence()
    if(W.i>=W.tex.length){W.tex=null;W.phase=4}
   }
   else if(W.phase===4){ // the upload draw: in slices of a few programs' first draws
    // (one draw of everything took ~0.45 s; even the visible scene's first draw alone held the GPU process 290-360 ms on
    // a cold browser: each program's first draw costs there). Only the slice is drawn: it and the lights go on layer 31,
    // the one the camera and the sun's shadow camera look at for this frame. Hidden pools are shown for it (uploads).
    if(!W.top){
     W.top=[];W.i=0;W.lit=[];W.pw=W.pw0||(W.pw0=new WeakSet()) // programs drawn once already (kept across runs)
     const pl=[];for(const k in r3Planes)if(r3Planes[k].mesh)pl.push(r3Planes[k].mesh)
     const walk=o=>{for(const c of o.children){if(pl.includes(c))continue;if(c.isLight)W.lit.push(c);else if(c.isMesh||c.isPoints||c.isLine||c.isSprite)W.top.push(c);walk(c)}}
     walk(r3Scene)
    }
    const R=r3Renderer,on=[],hid=[],cul=[],cm=r3Camera.layers.mask,sc=r3Sun.shadow.camera,sm=sc.layers.mask
    let n=0,fresh=0
    while(W.i<W.top.length&&n<(window.r3WarmDraw||80)&&fresh<(window.r3WarmNew||6)){
     const o=W.top[W.i++];n++
     for(const m of [].concat(o.material)){const pr=m&&R.properties.get(m).currentProgram;if(pr&&!W.pw.has(pr)){W.pw.add(pr);fresh++}}
     o.layers.enable(31);on.push(o)
     if(o.frustumCulled){o.frustumCulled=false;cul.push(o)}
     for(let q=o;q&&q!==r3Scene;q=q.parent)if(!q.visible){q.visible=true;hid.push(q)}
    }
    for(const l of W.lit)l.layers.enable(31)
    r3Camera.layers.set(31);sc.layers.set(31)
    try{R.render(r3Scene,r3Camera)}finally{
     r3Camera.layers.mask=cm;sc.layers.mask=sm
     for(const l of W.lit)l.layers.disable(31)
     for(const o of on)o.layers.disable(31)
     for(const o of hid)o.visible=false
     for(const o of cul)o.frustumCulled=true
    }
    r3WarmFence()
    if(W.i>=W.top.length){W.top=W.lit=null;r3PwCheck();W.phase=5;W.n=0}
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
 if(W.pf){try{r3Renderer.getContext().deleteSync(W.pf)}catch{}W.pf=null}
 if(W.phase<5)r3PrewarmDraw()
 W.ms=r3Stats.warm=Math.round(performance.now()-W.t0)
 r3WarmVeil(false)
 r3Last=r3PaceClock()
 if(typeof runLast==='number')runLast=r3Last
 return false
}
function r3WarmFence(){
 const W=r3Warm;if(W.pf||window.r3WarmNoPace)return // (r3WarmNoPace: test switch)
 const gl=r3Renderer.getContext();try{W.pf=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}catch{W.pf=null}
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
const r3Gov={level:0,step:r3GovSteps[0],win:[],wk:[],winT:0,bad:0,good:0,settle:0,probeAt:0,probeWait:10,last:0,frame:0}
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
 r3Gov.win.length=0;r3Gov.wk.length=0;r3Gov.winT=0;r3Gov.bad=0;r3Gov.good=0;r3Gov.settle=1.2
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
 if(typeof state!=='undefined'&&state!=='running'||ms>250||ms<=0){g.win.length=0;g.wk.length=0;g.winT=0;return}
 if(g.settle>0){g.settle-=ms/1000;return}
 g.win.push(ms);g.wk.push(r3Pace.work);g.winT+=ms
 if(g.winT<1000)return
 // Under a frame-rate cap (r3Pace, div > 1) every interval is the cap's, so the signals are: slow = a missed slot
 // (interval over 1.5 x the cap's, and never stricter than slowMs: quality is never lowered for a rate above 60);
 // headroom = the work time p90 (CPU of the frame callback, or the GPU timer when it is larger) under headMs, scaled
 // up for caps under 60. Uncapped (Display) keeps the interval signals.
 // At the lowest cap of 60 fps or more (Auto's floor, or a fixed 60 on 240 Hz) a missed slot is already under 60 fps
 // and Auto cannot go lower, so any missed slot (interval over I + half a refresh) counts as slow there.
 const P=r3Pace,I=P.ref*P.div,capped=P.div>1&&I>0,floor=capped&&P.div===Math.max(1,Math.floor(P.hz/59))
 const slowAt=floor?I+P.ref*.5:capped?Math.max(r3GovOpts.slowMs,1.5*I):r3GovOpts.slowMs
 const a=g.win.sort((x,y)=>x-y),n=a.length,p10=a[n*.1|0],p90=a[n*.9|0]
 const wk=g.wk.sort((x,y)=>x-y),w90=wk[wk.length*.9|0]||0
 let slow=0;for(const v of a)if(v>slowAt)slow++
 g.win.length=0;g.wk.length=0;g.winT=0
 const share=slow/n,now=r3Time
 // a steady frame rate below 60 with no jitter is a slower display (50 Hz), not a slow game; once the display rate is
 // measured, only when that steady interval is one refresh (a steady 2 or 3 refreshes is a slow game on 60/120 Hz)
 const steady=!capped&&p10>slowAt&&p90<p10*1.12&&(!P.ref||Math.abs(p10-P.ref)<P.ref*.15)
 if(share>.1&&!steady){
  g.good=0
  if(r3PaceAutoHigh()){g.bad=0;return} // Auto first lowers the frame rate (down to 60); quality only after that
  g.bad++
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
 // capped: without the GPU timer the work time cannot see every cost, so after one failed step up only probing remains
 const head=capped?w90<r3GovOpts.headMs*Math.max(1,I/16.667)&&(r3PaceGq.ext||g.probeWait<=10):p90<r3GovOpts.headMs
 if((head&&g.good>=3)||g.good>=g.probeWait){g.probeAt=now;r3GovSet(g.level-1,true)}
}

// ---------- frame pacing (wave 8, pacer) ----------
// An uncapped loop on a 240 Hz screen lands frames on 1, 2 or 3 refreshes (4.2 / 8.3 / 12.5 ms): uneven motion that
// reads as lag even at over 100 fps. game.js runFrame and the lobby loop (r3lobby.js) ask r3PaceGate(rafNow) on every
// refresh and render only on every div-th one, so frames are evenly spaced. The simulation needs nothing: tick() takes
// the real time since the last rendered frame in sub-steps of at most 1/60 s.
// - r3Pace.hz: the display rate: the mean of 60 rAF deltas (within 25% of their median) taken only after a skipped
//   callback or a rendered frame whose CPU and GPU time were both small (after a heavy frame the delta is the frame
//   rate, not the refresh; before the first measurement a heavy frame is followed by one skipped refresh to get a
//   clean sample), snapped to a common rate within 4%. Measured again all the time; a new rate is taken after two
//   batches in a row agree on it, or after one batch of a common rate following a resize or a shown tab.
// - Late frames: a frame one or more whole refreshes after its due refresh moves the slot onto its own refresh and
//   counts as a missed slot, so one late or dropped refresh gives one long interval, not a long and a short one.
// - Gate: render when rafNow - slot >= interval - refresh/2; slot advances by whole intervals (never slot = now, which
//   drifts); a gap over 1 s (hidden tab, long stall) resynchronises. A skipped refresh only reschedules. While the run
//   start warms up (r3Warm) every refresh renders.
// - Setting r3Gfx.fps: 'auto' (default), 'display' (every refresh) or frames per second, mapped to the nearest offered
//   rate of this display (refresh / 2, 3, 4 when 30 fps or more; under 40 only 30 itself: 240 Hz offers 120, 80, 60;
//   144 Hz 72, 48; 165 Hz 82, 55, 41; 120 Hz 60, 40, 30; 60 Hz 30).
// - Auto, judged only while a run is running: starts at the lowest rate of 60 fps or more (refresh / floor(hz / 59));
//   goes up to the highest rate whose interval x 0.7 is above the work-time p95 of each of the last 3 one-second
//   windows (governor at level 0, under 1% missed slots); goes down one rate when over 5% of the slots of a 1 s window
//   were missed (one late frame counts at most 2). A rate left within 5 s of going up to it is barred for 30 s (then
//   60, 120, 240 s). r3GovTick never lowers quality while Auto is above its lowest rate.
// - r3PaceOpts.pin: -1 = the setting, 'auto', 0 = Display, N > 0 = a cap near N fps (tools force 0 to measure raw
//   work; window.r3PacePin = 0 before load does the same from the first frame). r3PaceOpts.rec: an array that gets
//   each rendered frame's rAF time (pace.cjs). r3Pace.log: Auto's changes.
const r3PaceRates=[48,50,60,72,75,90,100,120,144,165,180,240,360]
// window.r3PacePin set before the page loads (playwright addInitScript) is the starting pin, so the lobby obeys it too
const r3PaceOpts={pin:typeof window.r3PacePin==='number'||window.r3PacePin==='auto'?window.r3PacePin:-1,rec:null}
const r3Pace={hz:0,ref:0,div:1,mode:'display',autoDiv:0,pinWas:null,fpsWas:null,
 now:-1,go:true,slot:0,lastGo:0,missNow:0,cheap:true,cd:new Float32Array(60),cs:new Float32Array(60),cdN:0,odd:0,quick:true,
 work:0,gpu:0,aT:0,aN:0,aMiss:0,wk:new Float32Array(1024),wn:0,ok:0,okP:new Float32Array(3),upAt:-1e9,upTo:0,bar:{},barWait:{},
 showAt:0,showN:0,showMax:[0,0,0,0],showI:0,el:null,log:[]}
// The time animation runs on: the rAF time of the frame being drawn (game.js runNow), or performance.now() outside
// a frame (a test calling draw() directly).
function r3PaceClock(){
 const t=performance.now()
 return typeof runNow==='number'&&runNow>0&&t-runNow<250?runNow:t
}
// The common display rate nearest to a measured frame interval when one lies within 4%, else the rate rounded.
// The nearest, not the first found: 48 and 72 Hz lie on the edge of the 4% around 50 and 75.
function r3PaceSnap(ms){
 const hz=1000/ms;let best=0
 for(const r of r3PaceRates)if(Math.abs(hz-r)<r*.04&&(!best||Math.abs(hz-r)<Math.abs(hz-best)))best=r
 return best||Math.round(hz)
}
function r3PaceMeasure(){
 const P=r3Pace;P.cdN=0
 P.cs.set(P.cd);P.cs.sort()
 // the mean of the deltas within 25% of the median (timestamp jitter averages out)
 const cs=P.cs,base=cs[30];let i=0,j=59
 while(cs[i]<base*.75)i++
 while(cs[j]>base*1.25)j--
 let sum=0;for(let k=i;k<=j;k++)sum+=cs[k]
 const hz=r3PaceSnap(sum/(j-i+1)),known=r3PaceRates.includes(hz)
 if(hz===P.hz){P.odd=0;P.quick=false;return}
 // a new rate needs two batches in a row that agree on it (one after a resize or a shown tab, if it is a common
 // rate); the first measurement takes a common rate at once, any other after two batches agree
 if(P.hz?!P.quick||!known:!known){if(P.odd!==hz){P.odd=hz;return}}
 P.quick=false;P.odd=0;P.hz=hz;P.ref=1000/hz;P.autoDiv=0;P.fpsWas=null
 r3PaceNote('display '+hz+' Hz')
 // the "Frame rate" row of an open settings panel offers other rates now (hud.js)
 if(typeof hudSetRefresh==='function')try{hudSetRefresh()}catch(err){console.error('Settings refresh failed',err)}
}
function r3PaceRemeasure(){r3Pace.cdN=0;r3Pace.quick=true}
addEventListener('resize',r3PaceRemeasure)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)r3PaceRemeasure()})
function r3PaceNote(why){const P=r3Pace;P.log.push({t:Math.round(P.now)/1000,fps:P.hz?Math.round(P.hz/P.div*10)/10:0,why});if(P.log.length>60)P.log.shift()}
// Rates the setting offers on this display (frames per second, under 1 refresh).
function r3PaceOffer(){
 const hz=r3Pace.hz||60,out=[]
 for(let d=2;d<=4;d++){const f=hz/d;if(f>=39.5||Math.abs(f-30)<.5)out.push(f)}
 return out
}
function r3PaceLabel(f){return Math.floor(f+.01)}
// [[value, text]] for the Frame rate settings row (hud.js).
function r3PaceChoices(){
 const hz=r3Pace.hz||60
 return [['auto','Auto'],['display','Display ('+Math.round(hz)+')'],...r3PaceOffer().map(f=>[r3PaceLabel(f),String(r3PaceLabel(f))])]
}
// The divisor a number of frames per second maps to: the nearest offered rate (or every refresh). A cap saved on
// another display never maps more than 2 fps under min(v, 60) when this display offers a rate at or above it
// (60 on 165 Hz gives 82, not 55; on 90 Hz every refresh, not 45).
function r3PaceDivFor(v){
 const P=r3Pace,ok=d=>{const f=P.hz/d;return f>=39.5||Math.abs(f-30)<.5};let best=1,bd=Math.abs(P.hz-v)
 for(let d=2;d<=4;d++){if(!ok(d))continue;const e=Math.abs(P.hz/d-v);if(e<bd){bd=e;best=d}}
 const want=Math.min(v,59.5)
 if(P.hz/best<want-2){best=1;for(let d=4;d>=2;d--)if(ok(d)&&P.hz/d>=want-.5){best=d;break}}
 return best
}
// The setting's current value as one of r3PaceChoices' values.
function r3PaceValue(){
 const v=r3Gfx.fps
 if(v==='auto'||v==='display'||!r3Pace.hz)return v
 const d=r3PaceDivFor(v);return d===1?'display':r3PaceLabel(r3Pace.hz/d)
}
function r3PaceApply(){
 const P=r3Pace,pin=r3PaceOpts.pin
 P.pinWas=pin;P.fpsWas=r3Gfx.fps
 const v=pin==='auto'?'auto':pin===0?'display':pin>0?pin:r3Gfx.fps
 if(!P.hz){P.mode='display';P.div=1;return}
 if(v==='auto'){
  const lo=Math.max(1,Math.floor(P.hz/59))
  if(P.mode!=='auto'||!P.autoDiv||P.autoDiv>lo){P.autoDiv=lo;P.ok=0}
  P.mode='auto';P.div=P.autoDiv;return
 }
 P.mode=v==='display'?'display':'cap';P.div=v==='display'?1:r3PaceDivFor(+v||60)
}
function r3PaceAutoHigh(){const P=r3Pace;return P.mode==='auto'&&P.hz>0&&P.div<Math.max(1,Math.floor(P.hz/59))}
function r3PaceCapFps(){const P=r3Pace;return P.hz?P.hz/P.div:0}
// Called by game.js runFrame (and r3lLoop) on every display refresh with the rAF time: true = render this one.
function r3PaceGate(now){
 const P=r3Pace
 if(now===P.now)return P.go
 const dt=now-P.now;P.now=now
 // a delta measures the refresh only after a skipped callback or a cheap rendered frame (CPU and GPU): after a heavy
 // one it is the frame rate (a multiple of the refresh), which would switch the limiter off
 if(P.cheap&&dt>0&&dt<50){P.cd[P.cdN++]=dt;if(P.cdN===60)r3PaceMeasure()}
 const cheapWas=P.cheap
 P.cheap=true // a skipped refresh costs nothing; r3PaceDone (and r3PaceCost) judge a rendered one
 if(P.pinWas!==r3PaceOpts.pin||P.fpsWas!==r3Gfx.fps)r3PaceApply()
 P.missNow=0
 let go=true
 const ref=P.ref,I=P.div*ref
 // before the first measurement: after a heavy frame skip one refresh, so the next delta is a clean sample
 if(!ref){P.slot=now;if(!cheapWas&&P.go&&!r3Warm.on)go=false}
 else if(r3Warm.on)P.slot=now
 else{
  const d=now-P.slot
  if(d>1000||d<-I)P.slot=now
  else if(d<I-ref*.5)go=false
  else{
   // a frame one or more whole refreshes after its due refresh (late work, a dropped callback) moves the slot onto
   // its own refresh and counts as missed (at most 2), instead of catching up with a short interval next
   const k=Math.round((d-I)/ref)
   if(k>=1){P.slot+=I+k*ref;P.missNow=Math.min(2,Math.ceil(k/P.div))}else P.slot+=I
   // phase lock: pull the slot half-way onto this refresh's phase (only the part under one refresh, never whole
   // refreshes), so a slot that sits half a refresh off the vsync grid (after a re-measure) cannot flicker
   const e=now-P.slot;P.slot+=(e-ref*Math.round(e/ref))*.5
  }
 }
 return P.go=go
}
// Another loop that renders in the same refresh (the lobby showcase) reports its CPU ms: a heavy one is no sample.
function r3PaceCost(cpu){const P=r3Pace;if(cpu>=Math.max(1.5,P.ref*.3))P.cheap=false}
// Called by runFrame after a rendered frame: cpu = ms of work in the frame callback.
function r3PaceDone(now,cpu){
 const P=r3Pace,work=cpu>P.gpu?cpu:P.gpu,lim=Math.max(1.5,P.ref*.3)
 P.work=work
 P.cheap=P.cheap&&cpu<lim&&P.gpu<lim
 const iv=P.lastGo?now-P.lastGo:0
 P.lastGo=now
 if(r3PaceOpts.rec)r3PaceOpts.rec.push(now)
 if(r3Gfx.fpsShow)r3PaceShow(now,iv)
 else if(P.el&&!P.el.hidden)P.el.hidden=true
 if(P.mode==='auto')r3PaceAuto(now,iv,work)
}
function r3PaceTo(d,why){const P=r3Pace;P.div=P.autoDiv=d;P.ok=0;r3PaceNote(why)}
function r3PaceAuto(now,iv,work){
 const P=r3Pace
 if(typeof state==='undefined'||state!=='running'||r3Warm.on||iv<=0||iv>250){P.aT=P.aN=P.aMiss=P.wn=0;return}
 P.aT+=iv;P.aN++;P.aMiss+=P.missNow;if(P.wn<1024)P.wk[P.wn++]=work
 if(P.aT<1000)return
 const share=P.aMiss/(P.aN+P.aMiss),w=P.wk.subarray(0,P.wn).sort(),p95=w[Math.min(P.wn-1,P.wn*.95|0)]
 P.aT=P.aN=P.aMiss=P.wn=0
 const lo=Math.max(1,Math.floor(P.hz/59))
 if(share>.05){
  P.ok=0
  if(P.div<lo){
   if(P.div===P.upTo&&now-P.upAt<5000){P.barWait[P.div]=Math.min(240000,(P.barWait[P.div]||15000)*2);P.bar[P.div]=now+P.barWait[P.div]}
   r3PaceTo(P.div+1,'missed '+Math.round(share*100)+'% of slots')
  }
  return
 }
 if(share>=.01||(r3On&&r3Gov.level>0)){P.ok=0;return} // a level left from a 3D run does not hold back Classic 2D
 P.okP[P.ok%3]=p95;P.ok++
 if(P.ok<3)return
 const top=Math.max(P.okP[0],P.okP[1],P.okP[2])
 let to=P.div
 for(let d=P.div-1;d>=1;d--)if(top<.7*d*P.ref&&!(now<(P.bar[d]||0)))to=d
 if(to<P.div){P.upAt=now;P.upTo=to;r3PaceTo(to,'work p95 '+top.toFixed(1)+' ms')}
}
function r3PaceCapText(){
 const P=r3Pace,f=P.hz?String(r3PaceLabel(P.hz/P.div)):'?'
 return P.mode==='auto'?'auto '+f:P.mode==='display'?'off ('+f+' Hz)':f
}
// The corner readout (Show frame rate): written twice a second, nothing else per frame.
function r3PaceShow(now,iv){
 const P=r3Pace
 if(!P.el){P.el=document.createElement('div');P.el.id='r3fps';P.el.setAttribute('aria-hidden','true');document.body.appendChild(P.el);P.showAt=now;P.showN=0}
 P.showN++;if(iv<1000&&iv>P.showMax[P.showI])P.showMax[P.showI]=iv
 if(now-P.showAt<500)return
 const m=P.showMax,fps=P.showN*1000/(now-P.showAt)
 P.el.textContent=Math.round(fps)+' fps · worst '+Math.round(Math.max(m[0],m[1],m[2],m[3]))+' ms · cap '+r3PaceCapText()
 P.showAt=now;P.showN=0;P.showI=(P.showI+1)&3;m[P.showI]=0
 if(P.el.hidden)P.el.hidden=false
}
// GPU time of the 3D render (EXT_disjoint_timer_query_webgl2, when the browser offers it): four reused queries,
// read a few frames later into r3Pace.gpu. Skipped while another timer query runs (a profiler wrapping r3Frame).
const r3PaceGq={ext:undefined,q:[],live:null}
function r3PaceGpu(on){
 const G=r3PaceGq,gl=r3Renderer.getContext()
 if(G.ext===undefined){G.ext=null;try{G.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');if(G.ext)for(let i=0;i<4;i++)G.q.push({q:gl.createQuery(),busy:false})}catch{G.ext=null}}
 if(!G.ext)return
 if(!on){if(G.live){gl.endQuery(G.ext.TIME_ELAPSED_EXT);G.live.busy=true;G.live=null}return}
 let free=null
 for(const s of G.q){
  if(s.busy&&gl.getQueryParameter(s.q,gl.QUERY_RESULT_AVAILABLE)){const ms=gl.getQueryParameter(s.q,gl.QUERY_RESULT)/1e6;s.busy=false;if(ms>0&&ms<100)r3Pace.gpu=ms}
  if(!s.busy&&!free)free=s
 }
 if(!free||gl.getQuery(G.ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return
 gl.beginQuery(G.ext.TIME_ELAPSED_EXT,free.q);G.live=free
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
 // Begin pressed before the lobby warm-up had built every layer: the click's frame builds only the renderer; the
 // layers' init() and then every begin() run as warm-up tasks behind the veil, a few per frame (cold start, wave 8:
 // all of them in the click's frame made it 0.5-0.8 s long). Without parallel compiles: the old way, all at once.
 if(!r3Init(true))return false
 if(!r3Warm.ext||window.r3NoLazyInit)r3InitFinish()
 const lazy=!r3Idle.full
 r3StageNo=stageNo
 const s=r3Stages[stageNo]||r3Stages[0]
 r3Scene.background=new THREE.Color(s.sky)
 r3Scene.fog=new THREE.Fog(s.fog,s.fogNear,s.fogFar)
 r3Hemi.color.set(s.hemiSky);r3Hemi.groundColor.set(s.hemiGround);r3Hemi.intensity=s.hemi
 r3Sun.color.set(s.sun);r3Sun.intensity=s.sunI
 if(p){r3Cam.x=p.x;r3Cam.y=p.y}
 r3Time=0;r3Last=r3PaceClock()
 r3Gov.settle=2;r3Gov.probeAt=0;r3Gov.probeWait=10;r3Gov.win.length=0;r3Gov.wk.length=0;r3Gov.winT=0;r3Gov.bad=0;r3Gov.good=0
 r3On=true
 document.body.classList.add('r3')
 r3Warm.q.length=0
 // each layer's begin() is a task of its own too (all of them in one frame: ~150 ms); same order, nothing is drawn
 // or ticked in between (the run is held)
 const one=l=>{r3Warm.inBegin=true;try{r3Safe(l,'begin',stageNo)}finally{r3Warm.inBegin=false}}
 if(r3Warm.ext&&!window.r3NoLazyInit){
  if(lazy){for(const l of r3Layers)if(l.init&&!l.__r3i)r3Warm.q.push(()=>{if(!l.__r3i){l.__r3i=true;r3Safe(l,'init',r3Scene)}})
   r3Warm.q.push(()=>{r3Idle.full=true})}
  for(const l of r3Layers)if(l.begin)r3Warm.q.push(()=>one(l))
 }else for(const l of r3Layers)if(l.begin)one(l)
 r3Prewarm(true)
 return true
}
function r3End(){
 if(!r3On)return
 r3On=false;r3Pace.gpu=0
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
 // one frame clock: motion advances by the rAF time of the frame (r3PaceClock); t0 only measures work time
 const t0=performance.now(),fn=r3PaceClock(),raw=fn-r3Last,real=Math.min(.1,Math.max(0,raw)/1000)
 r3Last=fn
 r3GovTick(raw)
 const dt=state==='running'?real:0
 r3Time+=dt
 r3UpdateCamera(real)
 for(const h of r3Hooks.camera)try{h(real,dt)}catch(err){console.error('r3 camera hook',err)}
 r3PaintPlane('under');r3PaintPlane('over')
 for(const l of r3Layers)if(l.frame)r3Safe(l,'frame',dt,r3Time)
 r3PaceGpu(true)
 if(r3Hooks.render){try{r3Hooks.render(r3Renderer,r3Scene,r3Camera,dt)}catch(err){console.error('r3 render hook',err);r3Hooks.render=null;r3Renderer.render(r3Scene,r3Camera)}}
 else r3Renderer.render(r3Scene,r3Camera)
 r3PaceGpu(false)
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
