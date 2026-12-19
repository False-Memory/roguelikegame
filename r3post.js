// r3post.js: post-processing for the 3D view (prefix r3p), installed through r3Hooks.render (see r3core.js).
// high:   scene -> half-float render target (MSAA 4) -> bloom (bright pass at 1/2 res, dual-filter chain of 5 levels)
//         -> composite: bloom + per-stage grade + painted vignette + paper grain + tilt-shift edges (desktop).
// medium: bloom from 1/2 res (4 levels) + grade + vignette (no grain / tilt-shift). low, r3Gfx.post===false or no float targets: hook off.
//
// Tone mapping / encoding stay exactly as on screen: the scene target is flagged isXRRenderTarget with an sRGB texture,
// so r149 compiles every material with the same ACES + sRGB program it uses for the canvas (same program cache key) and
// blends in the same display space. The target only differs in that it does not clamp at 1, so additive magic keeps its
// energy for the bloom. The composite reads display values and writes display values (no extra tone mapping).
// Fog and clear colours are pre-encoded for the scene pass (r3pUnlitIn), so with every effect at 0 the picture matches
// the plain render (mean |diff| < 0.5/255; only MSAA edges of >1 additive pixels differ).
// r3cine's defeat grade (r3cMood) is applied in the composite while post draws (r3cMood.handled=true).
// r3Stats.calls/tris = the scene pass (counted like the plain render) + the post passes (8-11 calls).
// Targets live only while the hook draws; r3End, quality low, r3Gfx.post=false or 2D free them at once.
// Test/tuning knobs: r3pOpts (multipliers; 0 disables a part). r3pEnabled() says whether the hook is active.

const r3pOpts={bloom:1,grade:1,vignette:1,grain:1,tilt:1,threshold:0,force:false}
const r3p={
 ready:false,installed:false,fails:0,stage:0,
 rt:null,mips:[],w:0,h:0,levels:0,start:0,samples:-1,type:0,
 scene:null,cam:null,quad:null,mat:{},size:null,fresh:true
}
// Per-stage grade in display space. shadow/high: split-tone multipliers; lift/gamma/gain per channel; ink: vignette tint.
const r3pGrades=[
 // 0 Bamboo Court: cool jade-teal shadows, warm gold highlights.
 {shadow:[.93,1.03,1.04],high:[1.04,1.01,.95],lift:[-.004,.008,.010],gamma:[1.0,.99,.99],gain:[1.02,1.0,.98],
  sat:1.05,contrast:1.06,ink:[.50,.66,.66],vig:.42,bloom:.42},
 // 1 Ember Pass: charcoal shadows, deep red-orange highlights.
 {shadow:[1.02,.96,.94],high:[1.05,.98,.90],lift:[.006,-.002,-.006],gamma:[.99,1.0,1.02],gain:[1.03,.99,.95],
  sat:1.04,contrast:1.08,ink:[.62,.46,.42],vig:.42,bloom:.42},
 // 2 Moon Shrine: indigo shadows, silver highlights.
 {shadow:[.95,.97,1.07],high:[.99,1.01,1.04],lift:[-.002,.002,.014],gamma:[1.01,1.0,.98],gain:[.98,1.0,1.03],
  sat:.95,contrast:1.06,ink:[.42,.46,.66],vig:.45,bloom:.34}
]

const r3pVert=`varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`
// Bright pass: 4 bilinear taps (a 4x4 box) with a Karis average so single bright pixels do not flicker,
// then a soft-knee threshold on display LUMINANCE (> ~.9). Floor (~.2), figures (~.5), salmon enemy telegraphs
// (#ff7a5c, .58) and cream rings stay below it; stacked additive magic (> 1 in the float target) and white-hot cores
// pass. The extracted colour is pushed towards its own hue so the glow tints instead of washing to white.
const r3pPreFrag=`uniform sampler2D tSrc;uniform vec2 uTexel;uniform vec3 uThr;
varying vec2 vUv;
float r3pL(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec3 a=texture2D(tSrc,vUv+uTexel*vec2(-1.,-1.)).rgb,b=texture2D(tSrc,vUv+uTexel*vec2(1.,-1.)).rgb;
 vec3 c=texture2D(tSrc,vUv+uTexel*vec2(-1.,1.)).rgb,d=texture2D(tSrc,vUv+uTexel*vec2(1.,1.)).rgb;
 float wa=1./(1.+r3pL(a)),wb=1./(1.+r3pL(b)),wc=1./(1.+r3pL(c)),wd=1./(1.+r3pL(d));
 vec3 s=(a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd);
 float br=r3pL(s);
 float k=clamp(br-uThr.x+uThr.y,0.,2.*uThr.y);k=k*k/(4.*uThr.y+1e-4);
 float w=max(k,br-uThr.x)/max(br,1e-4);
 vec3 o=min(s*w,vec3(uThr.z));
 o=max(mix(vec3(r3pL(o)),o,1.35),0.);
 gl_FragColor=vec4(o,1.);
}`
// Dual-filter (Kawase) downsample: centre x4 + 4 diagonal taps.
const r3pDownFrag=`uniform sampler2D tSrc;uniform vec2 uTexel;
varying vec2 vUv;
void main(){
 vec3 s=texture2D(tSrc,vUv).rgb*4.;
 s+=texture2D(tSrc,vUv-uTexel).rgb;s+=texture2D(tSrc,vUv+uTexel).rgb;
 s+=texture2D(tSrc,vUv+vec2(uTexel.x,-uTexel.y)).rgb;s+=texture2D(tSrc,vUv-vec2(uTexel.x,-uTexel.y)).rgb;
 gl_FragColor=vec4(s*.125,1.);
}`
// Dual-filter upsample (8 taps, tent), added onto the next larger level with One/One blending.
const r3pUpFrag=`uniform sampler2D tSrc;uniform vec2 uTexel;uniform float uWeight;
varying vec2 vUv;
void main(){
 vec2 h=uTexel;
 vec3 s=texture2D(tSrc,vUv+vec2(-2.*h.x,0.)).rgb+texture2D(tSrc,vUv+vec2(2.*h.x,0.)).rgb;
 s+=texture2D(tSrc,vUv+vec2(0.,2.*h.y)).rgb+texture2D(tSrc,vUv+vec2(0.,-2.*h.y)).rgb;
 s+=(texture2D(tSrc,vUv+vec2(-h.x,h.y)).rgb+texture2D(tSrc,vUv+vec2(h.x,h.y)).rgb
   +texture2D(tSrc,vUv+vec2(h.x,-h.y)).rgb+texture2D(tSrc,vUv+vec2(-h.x,-h.y)).rgb)*2.;
 gl_FragColor=vec4(s*(uWeight/12.),1.);
}`
const r3pCompFrag=`uniform sampler2D tScene;uniform sampler2D tBloom;
uniform vec2 uTexel;uniform float uAspect;uniform float uPx;uniform float uBloom;
uniform vec3 uShadow;uniform vec3 uHigh;uniform vec3 uLift;uniform vec3 uGamma;uniform vec3 uGain;
uniform float uSat;uniform float uContrast;uniform float uGrade;
uniform vec3 uInk;uniform float uVig;uniform float uGrain;uniform float uTilt;
uniform float uMood;uniform vec3 uMoodTint;uniform float uMoodA;
varying vec2 vUv;
const vec3 LUMA=vec3(.2126,.7152,.0722);
float r3pHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float r3pNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(r3pHash(i),r3pHash(i+vec2(1.,0.)),f.x),mix(r3pHash(i+vec2(0.,1.)),r3pHash(i+vec2(1.,1.)),f.x),f.y);}
void main(){
 vec3 col=texture2D(tScene,vUv).rgb;
 // Tilt-shift: a soft lens blur in the top and bottom bands only (desktop, high quality).
 if(uTilt>0.){
  float t=max(smoothstep(.80,1.,vUv.y),smoothstep(.10,0.,vUv.y)*.6)*uTilt;
  if(t>.02){
   vec3 acc=col;float r=t*uPx;
   for(int i=0;i<8;i++){float fi=float(i),a=fi*2.39996,rr=r*sqrt((fi+.5)*.125);
    acc+=texture2D(tScene,vUv+vec2(cos(a),sin(a))*rr*uTexel).rgb;}
   col=acc/9.;
  }
 }
 // Screen-blend the glow (keeps hue; an already bright pixel is not pushed to flat white).
 col=min(col,vec3(1.));
 if(uBloom>0.){vec3 bl=min(texture2D(tBloom,vUv).rgb*uBloom,vec3(1.));col=col+bl-col*bl;}
 // Grade: split tone, lift/gamma/gain, contrast around the floor/figure pivot, saturation.
 if(uGrade>0.){
  vec3 g=col;float l=dot(g,LUMA);
  g*=mix(vec3(1.),uShadow,1.-smoothstep(0.,.45,l))*mix(vec3(1.),uHigh,smoothstep(.5,1.,l));
  g=g*uGain+uLift*(1.-g);
  g=pow(max(g,vec3(0.)),uGamma);
  g=(g-.32)*uContrast+.32;
  g=mix(vec3(dot(g,LUMA)),g,uSat);
  col=mix(col,clamp(g,0.,1.),uGrade);
 }
 // Defeat grade from r3cine (r3cMood): the same grayscale(.9) brightness(.9) contrast(1.08) + dark radial tint
 // its DOM backdrop-filter would apply, but only to the 3D view and without the backdrop-filter cost.
 if(uMood>0.){
  vec3 m=mix(col,vec3(dot(col,LUMA)),.9)*.9;
  m=(m-.5)*1.08+.5;
  col=mix(col,clamp(m,0.,1.),uMood);
  float md=length((vUv-vec2(.5,.54))/vec2(.5,.54))*.7071;
  col=mix(col,uMoodTint,clamp((md-.34)/.66,0.,1.)*uMoodA);
 }
 float lv=dot(col,LUMA);
 // Painted vignette: an irregular brush-edged falloff towards the stage ink, slightly desaturated.
 // (d is 0 at the centre, 1 in the corners; the brush noise only matters where the falloff can start.)
 float d=length((vUv-.5)*vec2(uAspect,1.))/length(vec2(uAspect,1.)*.5);
 if(uVig>0.&&d>.47){
  vec2 nq=vUv*vec2(uAspect,1.);
  float e=r3pNoise(nq*4.)*.14+r3pNoise(nq*11.)*.06;
  float v=smoothstep(.58,1.12,d+e-.1)*uVig;
  col=mix(col,mix(vec3(lv),col,.7)*uInk,v);
 }
 vec2 fc=gl_FragCoord.xy/uPx;
 // Paper grain: fine tooth + horizontal fibres + faint wash blotches, strongest in the light areas (like rice paper).
 if(uGrain>0.){
  float gr=(r3pHash(floor(fc))-.5)*.5+(r3pNoise(fc*vec2(.08,.33))-.5)*.8+(r3pNoise(fc*.021)-.5)*.7;
  col*=1.+gr*uGrain*(.3+.7*lv);
 }
 col+=(r3pHash(gl_FragCoord.xy+.37)-.5)/255.;
 gl_FragColor=vec4(col,1.);
}`

function r3pMat(frag,uniforms,blend){
 const m=new THREE.ShaderMaterial({vertexShader:r3pVert,fragmentShader:frag,uniforms,
  depthTest:false,depthWrite:false,toneMapped:false,fog:false})
 if(blend){m.blending=THREE.CustomBlending;m.blendEquation=THREE.AddEquation;m.blendSrc=THREE.OneFactor;m.blendDst=THREE.OneFactor}
 else m.blending=THREE.NoBlending
 return m
}
function r3pInit(){
 if(r3p.ready)return
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3))
 g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,0,2,0,0,2]),2))
 const V2=()=>new THREE.Vector2(),V3=()=>new THREE.Vector3()
 r3p.mat.pre=r3pMat(r3pPreFrag,{tSrc:{value:null},uTexel:{value:V2()},uThr:{value:V3()}})
 r3p.mat.down=r3pMat(r3pDownFrag,{tSrc:{value:null},uTexel:{value:V2()}})
 r3p.mat.up=r3pMat(r3pUpFrag,{tSrc:{value:null},uTexel:{value:V2()},uWeight:{value:1}},true)
 r3p.mat.comp=r3pMat(r3pCompFrag,{tScene:{value:null},tBloom:{value:null},uTexel:{value:V2()},uAspect:{value:1},
  uPx:{value:1},uBloom:{value:0},uShadow:{value:V3()},uHigh:{value:V3()},uLift:{value:V3()},uGamma:{value:V3()},
  uGain:{value:V3()},uSat:{value:1},uContrast:{value:1},uGrade:{value:1},uInk:{value:V3()},uVig:{value:0},
  uGrain:{value:0},uTilt:{value:0},uMood:{value:0},uMoodTint:{value:V3()},uMoodA:{value:0}})
 r3p.quad=new THREE.Mesh(g,r3p.mat.comp)
 r3p.quad.frustumCulled=false
 r3p.scene=new THREE.Scene()
 r3p.scene.add(r3p.quad)
 r3p.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
 r3p.size=new THREE.Vector2()
 r3p.ready=true
}
// Float colour targets are needed so additive light above 1 survives for the bloom.
function r3pFloatOk(renderer){
 if(r3p.floatOk===undefined){
  const gl=renderer.getContext()
  r3p.floatOk=!!renderer.capabilities.isWebGL2&&(renderer.extensions.has('EXT_color_buffer_float')||!!gl.getExtension('EXT_color_buffer_half_float'))
 }
 return r3p.floatOk
}
// True while the post pipeline is (or should be) drawing this run: 3D on, quality high/medium, r3Gfx.post!==false,
// float colour targets available and no repeated failures. r3pOpts.force skips the quality/post switches (tests).
function r3pEnabled(){
 if(!(r3On&&r3Renderer&&r3p.ready&&r3p.fails<3&&r3pFloatOk(r3Renderer)))return false
 if(r3pOpts.force)return true
 return r3Gfx.post!==false&&r3Gfx.mode==='3d'&&(r3Gfx.quality==='high'||r3Gfx.quality==='medium')
}
function r3pRT(w,h,opts){
 const rt=new THREE.WebGLRenderTarget(w,h,Object.assign({type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false,
  minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false},opts||{}))
 rt.texture.generateMipmaps=false
 return rt
}
// Creates or resizes the targets for the current drawing-buffer size and quality.
function r3pEnsure(renderer){
 const high=r3Gfx.quality!=='medium'
 renderer.getDrawingBufferSize(r3p.size)
 const w=Math.max(1,r3p.size.x|0),h=Math.max(1,r3p.size.y|0)
 // MSAA samples follow the pixel count and the adaptive governor (r3GovSamples in r3core.js; 4 at 1080p/1440p).
 const samples=typeof r3GovSamples==='function'?r3GovSamples():4,start=1,levels=high?5:4
 if(!r3p.rt){
  r3p.rt=r3pRT(w,h,{depthBuffer:true,samples})
  r3p.rt.texture.encoding=THREE.sRGBEncoding
  r3p.rt.isXRRenderTarget=true // r149: materials get renderer tone mapping + texture encoding (= screen look)
  r3p.samples=samples;r3p.w=w;r3p.h=h
 }
 if(r3p.samples!==samples){r3p.rt.samples=samples;r3p.samples=samples;r3p.rt.dispose()}
 if(r3p.w!==w||r3p.h!==h){r3p.rt.setSize(w,h);r3p.w=w;r3p.h=h;r3p.levels=-1}
 if(r3p.levels!==levels||r3p.start!==start){
  for(const m of r3p.mips)m.dispose()
  r3p.mips.length=0
  for(let i=0;i<levels;i++){
   const d=1<<(start+i)
   r3p.mips.push(r3pRT(Math.max(1,Math.round(w/d)),Math.max(1,Math.round(h/d))))
  }
  r3p.levels=levels;r3p.start=start
 }
}
function r3pRelease(){
 if(r3p.rt){r3p.rt.dispose();r3p.rt=null}
 for(const m of r3p.mips)m.dispose()
 r3p.mips.length=0;r3p.levels=0;r3p.w=r3p.h=0;r3p.samples=-1
}
function r3pPass(renderer,mat,target){
 r3p.quad.material=mat
 renderer.setRenderTarget(target)
 renderer.render(r3p.scene,r3p.cam)
}
// The stage's grade (stage contract, SPEC3D Wave 7): built-in for stages 0..2; later stages use art.post merged over
// their base stage's grade, whose vignette ink is hue-shifted like the rest of the inherited palette. Resolved once per run.
function r3pResolve(stage){
 if(typeof r3wStageLook!=='function'||(stage>=0&&stage<=2&&!r3wStageGet(stage,'post')))return r3pGrades[stage]||r3pGrades[0]
 const g=r3wStageLook(stage,'post',r3pGrades),sh=r3wStageShift(stage),ov=r3wStageGet(stage,'post')
 if(sh&&!(ov&&ov.ink)&&Array.isArray(g.ink)){
  const c=new THREE.Color().setRGB(g.ink[0],g.ink[1],g.ink[2]),h={h:0,s:0,l:0};c.getHSL(h)
  c.setHSL((((h.h+(sh.h||0)/360)%1)+1)%1,Math.min(1,h.s*(sh.s==null?1:sh.s)),h.l)
  return Object.assign({},g,{ink:[c.r,c.g,c.b]})
 }
 return g
}
function r3pStageUniforms(){
 const s=r3p.grade||r3pGrades[0],u=r3p.mat.comp.uniforms
 u.uShadow.value.fromArray(s.shadow);u.uHigh.value.fromArray(s.high);u.uLift.value.fromArray(s.lift)
 u.uGamma.value.fromArray(s.gamma);u.uGain.value.fromArray(s.gain);u.uInk.value.fromArray(s.ink)
 u.uSat.value=s.sat;u.uContrast.value=s.contrast
}
// r149 hands the fog colour and the clear/background colour to the GPU in sRGB when drawing to the canvas but in
// linear when drawing into any render target (getUnlitUniformColorSpace), while fog is still mixed after the sRGB
// encode. Pre-encode those two colours for the scene pass so fog and sky match the plain render exactly.
const r3pKeep={fog:null,bg:null,clr:null,alpha:1,on:false}
function r3pUnlitIn(renderer,scene){
 const k=r3pKeep
 if(!k.fog){k.fog=new THREE.Color();k.bg=new THREE.Color();k.clr=new THREE.Color()}
 k.on=true;k.hasFog=!!(scene.fog&&scene.fog.color);k.hasBg=!!(scene.background&&scene.background.isColor)
 if(k.hasFog){k.fog.copy(scene.fog.color);scene.fog.color.convertLinearToSRGB()}
 if(k.hasBg){k.bg.copy(scene.background);scene.background.convertLinearToSRGB()}
 else{renderer.getClearColor(k.clr);k.alpha=renderer.getClearAlpha();r3pTmpC.copy(k.clr).convertLinearToSRGB();renderer.setClearColor(r3pTmpC,k.alpha)}
}
function r3pUnlitOut(renderer,scene){
 const k=r3pKeep
 if(!k.on)return
 k.on=false
 if(k.hasFog&&scene.fog)scene.fog.color.copy(k.fog)
 if(k.hasBg&&scene.background&&scene.background.isColor)scene.background.copy(k.bg)
 if(!k.hasBg)renderer.setClearColor(k.clr,k.alpha)
}
let r3pTmpC=null
// r3cine's defeat grade (r3cMood {desat, tint, tintA, handled}): while post draws, it is applied in the composite and
// r3cMood.handled tells r3cine to keep its DOM backdrop-filter off.
const r3pMoodC={tint:null}
function r3pMood(u){
 const m=typeof r3cMood==='object'&&r3cMood?r3cMood:null
 if(!m){u.uMood.value=0;u.uMoodA.value=0;return}
 m.handled=true
 if(m.tint!==r3pMoodC.tint){
  r3pMoodC.tint=m.tint
  let h=String(m.tint||'#000').replace('#','')
  if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2]
  const n=parseInt(h,16)||0
  u.uMoodTint.value.set((n>>16&255)/255,(n>>8&255)/255,(n&255)/255)
 }
 u.uMood.value=Math.max(0,Math.min(.7,+m.desat||0)) // capped: a defeat never goes fully grey
 u.uMoodA.value=Math.max(0,Math.min(1,(+m.tintA||0)*1.13))
}
function r3pMoodOff(){if(typeof r3cMood==='object'&&r3cMood)r3cMood.handled=false}
// The render hook: scene into the float target, bloom chain, composite onto the canvas.
function r3pRender(renderer,scene,camera,dt){
 if(!r3pEnabled()){r3pUninstall();renderer.render(scene,camera);return}
 const info=renderer.info,auto=renderer.autoClear
 try{
  r3pEnsure(renderer)
  renderer.setRenderTarget(r3p.rt)
  if(!r3pTmpC)r3pTmpC=new THREE.Color()
  r3pUnlitIn(renderer,scene)
  try{renderer.render(scene,camera)}finally{r3pUnlitOut(renderer,scene)}
  // The scene pass counts exactly like the plain render (three resets info after the shadow pass); the post passes
  // are then added on top, so r3Stats.calls/tris = scene + post (about 8-11 extra calls, 1 triangle each).
  r3p.sceneCalls=info.render.calls;r3p.sceneTris=info.render.triangles
  info.autoReset=false
  renderer.autoClear=false
  // the governor's cheap-post levels drop grain and tilt-shift (uniforms only: no recompile)
  const st=r3p.grade||r3pGrades[0],high=r3Gfx.quality!=='medium'&&!(typeof r3GovCheapPost==='function'&&r3GovCheapPost()),mips=r3p.mips
  const bloom=st.bloom*r3pOpts.bloom
  if(bloom>0){
   let u=r3p.mat.pre.uniforms
   u.tSrc.value=r3p.rt.texture;u.uTexel.value.set(1/r3p.w,1/r3p.h)
   u.uThr.value.set(r3pOpts.threshold||.96,.08,3.2)
   r3pPass(renderer,r3p.mat.pre,mips[0])
   u=r3p.mat.down.uniforms
   for(let i=1;i<mips.length;i++){
    const src=mips[i-1]
    u.tSrc.value=src.texture;u.uTexel.value.set(1/src.width,1/src.height)
    r3pPass(renderer,r3p.mat.down,mips[i])
   }
   u=r3p.mat.up.uniforms
   for(let i=mips.length-1;i>0;i--){
    const src=mips[i],dst=mips[i-1]
    u.tSrc.value=src.texture;u.uTexel.value.set(.5/dst.width,.5/dst.height);u.uWeight.value=1
    r3pPass(renderer,r3p.mat.up,dst)
   }
  }
  const u=r3p.mat.comp.uniforms
  u.tScene.value=r3p.rt.texture;u.tBloom.value=mips[0].texture
  u.uTexel.value.set(1/r3p.w,1/r3p.h)
  const cw=renderer.domElement.clientWidth||r3p.w,ch=renderer.domElement.clientHeight||r3p.h
  u.uAspect.value=cw/Math.max(1,ch);u.uPx.value=renderer.getPixelRatio()
  // Narrow (phone) views pack gems and magic densely: half the glow there.
  u.uBloom.value=bloom>0?bloom/(mips.length)*(cw<500?.5:1):0
  u.uGrade.value=r3pOpts.grade
  u.uVig.value=st.vig*r3pOpts.vignette
  u.uGrain.value=high?.055*r3pOpts.grain:0
  u.uTilt.value=high&&cw>ch*1.15?2.6*r3pOpts.tilt:0
  r3pMood(u)
  r3pPass(renderer,r3p.mat.comp,null)
 }catch(err){
  r3p.fails++;r3p.runFail=true
  r3pUninstall()
  throw err // r3core logs it and draws the plain frame
 }finally{
  renderer.setRenderTarget(null)
  renderer.autoClear=auto
  info.autoReset=true // the totals of every pass stay in info.render until the next render call (r3Stats reads them)
 }
}
function r3pInstall(){
 if(r3p.installed)return
 if(r3Hooks.render&&r3Hooks.render!==r3pRender)return // someone else owns the slot
 r3Hooks.render=r3pRender;r3p.installed=true
}
function r3pUninstall(){
 if(r3Hooks.render===r3pRender)r3Hooks.render=null
 r3p.installed=false
 if(r3Renderer)r3Renderer.info.autoReset=true
 r3pMoodOff()
}
// Compiles the four post programs for the targets they draw into, so the first post frame does not hitch.
function r3pPrewarm(renderer){
 try{
  r3pEnsure(renderer)
  const keep=renderer.getRenderTarget()
  // r3Compile (r3core): issue the links without waiting on them (they finish during the run-start warm-up)
  const cmp=(typeof r3Compile==='function'&&renderer===r3Renderer)?(s,c)=>r3Compile(s,c):(s,c)=>renderer.compile(s,c)
  for(const k of ['pre','down','up']){r3p.quad.material=r3p.mat[k];renderer.setRenderTarget(r3p.mips[0]);cmp(r3p.scene,r3p.cam)}
  r3p.quad.material=r3p.mat.comp;renderer.setRenderTarget(null);cmp(r3p.scene,r3p.cam)
  renderer.setRenderTarget(keep)
 }catch(err){console.error('r3 post prewarm',err)}
}

r3Layer({name:'post',order:1000,
 init(){r3pInit()},
 begin(stage){
  r3p.stage=stage|0;r3p.runFail=false
  try{r3p.grade=r3pResolve(r3p.stage)}catch(err){console.error('r3p stage grade',err);r3p.grade=r3pGrades[0]}
  r3pStageUniforms()
  if(r3pEnabled()){r3pInstall();if(r3p.installed)r3pPrewarm(r3Renderer)}
 },
 frame(){
  // The core drops the hook after an error it did not see us count; count it and keep post off for this run.
  if(r3p.installed&&r3Hooks.render!==r3pRender){r3p.fails++;r3p.runFail=true;r3pUninstall()}
  if(r3pEnabled()){if(!r3p.installed&&!r3p.runFail)r3pInstall()}
  else if(r3p.installed)r3pUninstall()
  // Targets only live while the hook draws (quality low, post off, 2D or a failure frees them at once).
  if(!r3p.installed&&(r3p.rt||r3p.mips.length))r3pRelease()
 },
 end(){r3pUninstall();r3pRelease()}
})
