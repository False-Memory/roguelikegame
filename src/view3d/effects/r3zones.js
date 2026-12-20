// r3zones.js: arts.js ground zones (artRun.zones, looks from artZoneLooks) and the player auras (artDrawAuras),
// rendered natively in 3D. Prefix r3z.
// Zones: wine / dragonfire / samadhi burning pools, vermilion embers, sunlight scorch, ribbon petals, sun sigils, brush strokes.
// Auras: the fused solar pillar aura, the Golden Bell Body dome and Dancer's Rhythm petals.
// Everything lives in a few draw calls: one instanced ground-disc shader (a slot per zone), one instanced
// billboard particle shader drawn twice (additive fire/motes, normal-blend petals/seals/ink), the bell dome and the solar wall.
// Two small uniform arrays carry the per-slot data, capped at 34 zones plus three player auras.
const r3zZoneCap=34                       // artCaps.zones
const r3zSlotPillar=34,r3zSlotBell=35,r3zSlotRhythm=36,r3zSlots=37
const r3zPer=16                           // particles per zone slot
const r3zAuraPer=[48,10,10]               // particles for the pillar aura, bell and rhythm slots
const r3zLookId={wine:0,dragonfire:1,samadhi:2,embers:3,scorch:4,petals:5,sigil:6,ink:10,inkheavy:11,inkfire:12}
const r3zBellR=44,r3zBellH=86
let r3zG=null,r3zU=null,r3zDisc=null,r3zPartAdd=null,r3zPartNorm=null,r3zBell=null,r3zWall=null,r3zGlyphTex=null
const r3zSlotOf=new Map()
const r3zObj=new Array(r3zSlots).fill(null)
const r3zShown=new Float32Array(r3zSlots)
const r3zSeen=new Uint8Array(r3zSlots)
let r3zBellA=0,r3zBellFlash=0,r3zPillarA=0,r3zRhythmA=0

// '#rrggbb' -> GLSL vec3 literal in sRGB (these shaders write display values directly, like toneMapped:false).
function r3zV(hex){
 const n=parseInt(hex.slice(1),16)
 return 'vec3('+((n>>16&255)/255).toFixed(4)+','+((n>>8&255)/255).toFixed(4)+','+((n&255)/255).toFixed(4)+')'
}

// The bell uses cells 1..7. The sun, rising fire seal and dragon silhouette
// are drawn by hand so their thin strokes survive even without a CJK font.
function r3zGlyphs(){
 const cv=document.createElement('canvas');cv.width=512;cv.height=128
 const g=cv.getContext('2d')
 g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle'
 g.font='bold 50px "Noto Serif SC","Songti SC","SimSun",serif'
 g.shadowColor='rgba(255,255,255,.9)';g.shadowBlur=4
 const chars='日金钟罩不坏身佛'
 for(let i=1;i<8;i++)g.fillText(chars[i],i*64+32,34)
 g.shadowBlur=0
 const fill=path=>g.fill(new Path2D(path),'evenodd')
 // 日
 fill('M13 5L52 6L51 59L44 59L44 55L20 55L20 60L13 60Z M20 12V27H44V12Z M20 33V49H44V33Z')
 g.translate(0,64)
 // 火, in four tapered strokes.
 fill('M28 6L37 8Q30 42 6 55Q31 31 28 6 M12 15Q23 23 19 34L14 32Z M51 12Q50 22 37 29L46 11Z M32 26Q42 44 58 49L48 56Q36 45 32 26')
 g.translate(64,0)
 // Gilded dragon in profile, facing along the positive X axis.
 fill('M3 44Q18 39 21 27L10 19L19 20L7 5L26 18L23 8L38 23L43 21L42 28Q48 34 58 32L61 42L45 41L46 48L39 41L27 39L50 52L55 49L54 57L23 49L10 54L14 47L3 51L12 41Z M29 25L41 32L34 34Z M52 36L56 35L58 39Z')
 g.strokeStyle='#fff';g.lineWidth=2
 g.stroke(new Path2D('M26 25Q18 16 3 16M19 19L12 10M56 36Q50 17 36 14Q14 8 21 3M45 39Q25 52 7 32Q3 24 11 27'))
 const tex=new THREE.CanvasTexture(cv)
 tex.minFilter=THREE.LinearMipmapLinearFilter;tex.anisotropy=4
 return tex
}

const r3zNoise=`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.03+3.1)*.3+vn(p*4.11+7.7)*.15;}
`

// ---------- ground discs ----------
const r3zDiscVert=`
attribute float aSlot;
uniform vec4 uZ[${r3zSlots}];
uniform vec4 uZ2[${r3zSlots}];
varying vec2 vP;varying float vLook;varying float vA;varying float vR;varying float vSpin;varying float vPh;varying float vSeed;
void main(){
 int s=int(aSlot+.5);
 vec4 z=uZ[s];vec4 z2=uZ2[s];
 float look=z2.x;
 if(z.w<=.002||z.z<=0.||(look>8.5&&look<9.5)||look>12.5){gl_Position=vec4(2.,2.,2.,1.);return;}
 vLook=look;vA=z.w;vR=z.z*z2.y;vSpin=z2.z;vPh=z2.w;vSeed=dot(z.xy,vec2(.024,.041));
 float ext=look>6.5&&look<7.5?1.06:1.3;
 vP=position.xz*ext;
 vec3 wp=vec3(z.x+vP.x*vR,look>6.5?.9:1.3,z.y+vP.y*vR);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const r3zDiscFrag=`
uniform float uTime;uniform sampler2D uGlyph;
varying vec2 vP;varying float vLook;varying float vA;varying float vR;varying float vSpin;varying float vPh;varying float vSeed;
const float TAU=6.2831853;
${r3zNoise}
float line(float x,float w){return 1.-smoothstep(w*.45,w,abs(x));}
float glyph(vec2 q,float cell,float row){
 if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 0.;
 return texture2D(uGlyph,vec2((cell+q.x)/8.,(row+q.y)*.5)).a;
}
// distance (world units) to the nearest of n spokes rotating with angle offset rot
float spoke(float ang,float rot,float n,float dw){
 float m=fract((ang-rot)/TAU*n);
 return min(m,1.-m)*TAU/n*dw;
}
// premultiplied 'over' inside the fragment: base layers composite like 2D source-over
void over(inout vec4 acc,vec3 c,float a){a=clamp(a,0.,1.);acc.rgb=c*a+acc.rgb*(1.-a);acc.a=a+acc.a*(1.-a);}
void main(){
 int look=int(vLook+.5);
 float d=length(vP),dw=d*vR,ang=atan(vP.y,vP.x),px=1./vR;
 if(d>1.15&&(look==1||look==6))discard;
 vec4 acc=vec4(0.);vec3 ad=vec3(0.);
 if(look<=2){
  // burning pools: wine (amber), dragonfire (gold), samadhi true fire (blue)
  vec3 mid,core,edge,deep;float spd,op;
  if(look==0){mid=${r3zV('#ff8f3a')};core=${r3zV('#ffd87a')};edge=${r3zV('#e8641e')};deep=${r3zV('#6e2610')};spd=.8;op=.5;}
  else if(look==1){mid=${r3zV('#ffb21f')};core=${r3zV('#fff1a8')};edge=${r3zV('#ff7a1f')};deep=${r3zV('#7a300c')};spd=1.15;op=.5;}
  else{mid=${r3zV('#39b8ff')};core=${r3zV('#e8fbff')};edge=${r3zV('#2a5fd0')};deep=${r3zV('#0e1f55')};spd=.6;op=.46;}
  float t=uTime*spd;
  vec2 q=vP*2.3+vPh*17.;
  float n=fbm(q+vec2(t*.5,-t*.8));
  float n2=fbm(q*1.8+vec2(-t*.7,t*.45)+n*1.6);
  float ed=d+(n-.5)*.3;
  // readability: the flame sheet fills only the inner ~70% at <= .5; the outer 30% is a faint wash plus the rim
  float sheet=1.-smoothstep(.5,.72,ed);
  float body=1.-smoothstep(.66,1.,ed);
  float hot=smoothstep(.5,.8,n2)*(1.-smoothstep(.2,.7,d));
  float vein=line(n2-.6,.08)*(1.-smoothstep(.3,.7,d));
  // a burnt deep rim, saturated fire towards the middle, hot veins and spots glowing on top
  vec3 base=mix(deep,edge,1.-smoothstep(.72,.98,ed));
  base=mix(base,mid,1.-smoothstep(.15,.78,ed));
  over(acc,base,(sheet*op+body*(1.-sheet)*.13)*(1.-.2*d));
  ad+=core*(hot*.36+vein*.2)*sheet;
  float rim=line(ed-.86,.07)*(.55+.45*vn(vec2(ang*5.,t*3.)));
  over(acc,mix(edge,mid,.35),rim*.4);
  ad+=mix(mid,core,.35)*rim*.16;
  float rp=fract(t*.55+vPh);
  ad+=core*line(d-rp*.9,4.*px)*(1.-rp)*.08*body;
  if(look==1){
   // Two counterposed dragons chasing a pearl. Each tapered, serrated
   // wake has a dark spine, copper scales and an incandescent belly.
   float turn=uTime*1.36+vPh*TAU;
   float phase=fract((turn-ang)*2./TAU);
   float bend=.74+.095*sin(phase*9.-t*3.);
   float spine=d-bend+(n2-.5)*.06;
   float taper=(1.-phase)*smoothstep(.0,.1,phase);
   float w=.175*taper+.008;
   float wave=sin(phase*55.-spine*23.+t*2.);
   float bodyMask=line(spine,w*(1.+.15*wave))*smoothstep(.01,.12,phase);
   over(acc,mix(${r3zV('#67140e')},${r3zV('#ff6211')},smoothstep(-w,w,spine)),bodyMask*.91);
   float scales=line(spine+w*(.16+.2*wave),2.3*px)*bodyMask;
   float fire=line(spine-w*.52,3.*px)*taper;
   float tail=line(spine+w*1.42,2.1*px)*taper;
   ad+=core*(scales*.88+tail)+mid*(fire+bodyMask*.34);
   vec2 outward=vec2(cos(turn),sin(turn));
   vec2 head=vec2(dot(vP,vec2(-outward.y,outward.x)),dot(vP,outward));
   if(head.y<0.)head=-head;
   head.y-=.74+.095*sin(-t*3.);
   vec2 uv=head/.55+.5;
   float face=glyph(uv,1.,0.);
   float heat=exp(-dot(head,head)*24.);
   over(acc,${r3zV('#7c190a')},heat*.72);
   over(acc,core,face);ad+=mid*(heat*.27+face*.26);
   ad+=mid*line(d-.24-n*.08,.032)*.53+core*exp(-d*d*94.)*.94;
  }
 }else if(look==3){
  // vermilion ember trail: a soft glow pocked with flickering ember specks
  float dd=d/1.2;
  float gl=exp(-dd*dd*3.5)*(1.-smoothstep(.85,1.,dd));
  over(acc,${r3zV('#ff8a3d')},gl*.4);
  ad+=${r3zV('#ff8a3d')}*gl*.15;
  vec2 g=vP*4.+vPh*31.;vec2 cell=floor(g);
  vec2 f=fract(g)-.5-(vec2(h21(cell+7.1),h21(cell+3.3))-.5)*.55;
  float on=step(.74,h21(cell+floor(uTime*8.+h21(cell)*3.)));
  float sp=on*(1.-smoothstep(.05,.17,length(f)))*(1.-smoothstep(.45,.95,d));
  ad+=${r3zV('#ffe08a')}*sp*.8;
 }else if(look==4){
  // scorch left by a pillar of sunlight: charred ground, golden glow, glowing radial cracks, a heat pulse
  float ch=1.-smoothstep(.5,.95,d+(vn(vP*5.+vPh*9.)-.5)*.25);
  over(acc,${r3zV('#2a1a10')},ch*.42);
  float gl=exp(-d*d*2.2)*(1.-smoothstep(.95,1.25,d));
  over(acc,${r3zV('#ffcf4a')},gl*.2);
  ad+=${r3zV('#ffcf4a')}*gl*.12;
  float r1=line(d-.9,3.*px);
  over(acc,${r3zV('#fff1a8')},r1*.5);ad+=${r3zV('#ffcf4a')}*r1*.2;
  float s=ang/TAU*9.+(vn(vP*3.+vPh*13.)-.5)*.6;
  float cw=abs(fract(s+.5)-.5)*TAU/9.*dw;
  float crack=(1.-smoothstep(.6,2.2,cw))*smoothstep(.12,.25,d)*(1.-smoothstep(.6,.88,d));
  over(acc,${r3zV('#ffd36b')},crack*.45);ad+=${r3zV('#fff1a8')}*crack*.35;
  float rp=fract(uTime*.9+vPh);ad+=${r3zV('#ffcf4a')}*line(d-rp*.9,3.*px)*(1.-rp)*.25;
 }else if(look==5){
  // ribbon petals: a faint rose swirl and the petals' orbit path
  float arms=.5+.5*sin(ang*3.-d*7.+uTime*1.5+vSpin);
  float sw=arms*(1.-smoothstep(.35,1.,d))*smoothstep(.05,.3,d)*.14+line(d-.55,2.*px)*.14;
  // soft shadows of the four petals floating above (match the particle orbit: radius .55, angle spin+1.5t)
  float sh=0.;
  for(int k=0;k<4;k++){
   float pa=vSpin+uTime*1.5+float(k)*TAU*.25;
   vec2 o=(vP-vec2(cos(pa),sin(pa))*.55)*vR-vec2(2.,3.);
   sh=max(sh,exp(-dot(o,o)/26.));
  }
  float phase=fract((uTime*1.5+vSpin-ang)*4./TAU);
  float thread=d-.55+.1*sin(phase*5.)*phase;
  float silk=line(thread,.15)+line(thread+.16*phase,.035);
  ad+=mix(${r3zV('#ff6f8e')},${r3zV('#ffd36b')},.5+.5*cos(2.*(ang-vSpin-uTime*1.5)))*silk*(1.-phase)*.6;
  over(acc,${r3zV('#1a1418')},sh*.32);
  over(acc,${r3zV('#ff8fa8')},sw);ad+=${r3zV('#ff8fa8')}*sw*.4;
 }else if(look==6){
  // A lacquer and gold solar compass. The character stays upright as
  // the corona turns, with eight diamond points and a second fine dial.
  vec3 gold=${r3zV('#ffc348')},ivory=${r3zV('#fff5ac')},ember=${r3zV('#fb510e')};
  float ray=spoke(ang,uTime*.64,8.,dw);
  float point=.72+.047*cos(4.*(ang-uTime*.64));
  float diamond=abs(d-point)*.48+ray*px;
  float points=1.-smoothstep(.081,.115,diamond);
  float ribs=line(diamond-.14,1.6*px)*smoothstep(.5,.65,d);
  float ticks=line(spoke(ang,-uTime*.4,32.,dw),1.4)*smoothstep(.35,.40,d)*(1.-smoothstep(.42,.48,d));
  float ring=line(d-.505,2.*px)+line(d-.34,2.2*px);
  float corona=line(d-.92,2.2*px)+.52*line(d-.98,1.35*px);
  float g=glyph(vec2(vP.x,-vP.y)/.59+.5,0.,1.);
  float pulse=fract(uTime*.95+vPh);
  over(acc,${r3zV('#511610')},.69*(1.-smoothstep(.16,.56,d))+.52*points);
  over(acc,ember,.35*exp(-d*d*5.)+.4*line(d-.9,.11));
  over(acc,gold,.60*(points+ring+corona)+ticks*.56);
  over(acc,ivory,g);
  ad+=gold*(g*.4+ring*.32+corona*.32+ribs*.76)+ivory*line(ray,1.9)*points;
  ad+=ember*(.27*exp(-abs(d-.49)*13.)+.54*line(d-pulse*.98,3.*px)*(1.-pulse));
 }else if(look==7){
  // solar pillar aura (fused staff): breathing glow, rim, 12 rotating ticks, bagua octagon, damage pulse
  float pul=.15+.04*sin(uTime*4.);
  over(acc,${r3zV('#ffcf4a')},max(0.,1.-d)*pul*smoothstep(.06,.3,d));
  float r1=line(d-1.,2.8*px);
  float tk=line(spoke(ang,uTime*.8,12.,dw),2.4)*step(.895,d)*step(d,1.);
  float seg=TAU/8.,an=ang+uTime*.2;
  float am=mod(an+seg*.5,seg)-seg*.5;
  float oct=d*cos(am);
  float o1=line((oct-.62)*vR,2.2)+line((oct-.585)*vR,1.6)*.6;
  over(acc,${r3zV('#ffd36b')},r1*.6);over(acc,${r3zV('#ffe9a0')},tk*.75);over(acc,${r3zV('#ffe9a0')},o1*.2);
  float ray=line(spoke(ang,-uTime*.12,24.,dw),5.)*smoothstep(.12,.3,d)*(1.-smoothstep(.55,.85,d));
  float ph=vPh;
  float pr=line(d-(.3+.7*ph),6.*px)*(1.-ph)*smoothstep(0.,.15,ph)*.2;
  float soft=exp(-abs(dw-vR)/9.)*(1.-r1);
  ad+=${r3zV('#ffcf4a')}*ray*.05+${r3zV('#ffe9a0')}*pr+${r3zV('#ffd36b')}*((r1+tk)*.18+soft*.13);
 }else if(look>=10){
  // Each dab follows the tangent of the walking path. Fading ends
  // overlap like a wet nib, while the separated bristles leave gold lines.
  bool fire=look==12,heavy=look==11;
  vec2 dir=vec2(cos(vPh),sin(vPh));
  vec2 q=vec2(dot(vP,dir),dot(vP,vec2(-dir.y,dir.x)));
  float y=q.y-.09*sin(2.*q.x+vSeed);
  float grain=vn(vec2(q.x*2.+vSeed,y*24.));
  float wet=vn(vP*5.+vSeed);
  float pressure=(heavy?.62:.47)+.094*sin(1.5*vSeed+q.x)+.11*(wet-.5)+.12*(grain-.5);
  float cap=1.-smoothstep(.37,1.09,abs(q.x));
  float edge=abs(y)-pressure*sqrt(max(0.,1.-q.x*q.x));
  float stain=1.-smoothstep(-.12,.055,edge);
  vec3 gold=${r3zV('#ffcc62')},cream=${r3zV('#f9e7c0')},red=${r3zV('#f43b13')};
  vec3 pigment=fire?${r3zV('#350f16')}:${r3zV('#0d1019')};
  over(acc,pigment,(stain*.87+.32*(1.-smoothstep(.04,.26,edge)))*cap);
  float stroke=line(y+.11*grain-.055,.035)+line(y-.18+.055*wet,.022);
  float thread=line(edge-.068,.065)+line(edge-.18,.024)*grain;
  float tip=cap*max(.0,1.-q.x*q.x);
  over(acc,fire?red:cream,tip*(.6*thread+.22*stain*stroke));
  ad+=(fire?red:cream)*tip*(thread*.37+stroke*stain*.22)*grain;
  if(fire||heavy){
   float flame=vn(vec2(q.x*4.-uTime*2.6,y*8.)+vSeed);
   float tongue=line(edge-.4*(flame-.25),.17);
   ad+=cap*(red*(.4*tongue+.44*thread)+gold*(.45*stroke*stain+.4*line(edge,.035)));
  }
  // A broken expanding wash marks each damage tick, including on dash ink.
  if(vSpin>=0.){
   float rim=line(d+.09*(wet-.5)-(.36+.74*vSpin),.053);
   float burst=rim*(1.-vSpin)*smoothstep(.24,.69,grain);
   over(acc,pigment,burst);
   ad+=(fire?gold:cream)*burst;
  }
 }else{
  // golden bell: the bell's mouth on the ground, a breathing gold ring and a slow ring of studs
  float r1=line(d-.97,2.4*px);
  float m2=fract((ang-uTime*.4)/TAU*16.);
  float dots=1.-smoothstep(1.,2.2,length(vec2(min(m2,1.-m2)*TAU/16.*dw,dw-1.12*vR)));
  over(acc,${r3zV('#f7c948')},r1*(.32+.1*sin(uTime*3.)));over(acc,${r3zV('#ffe9a0')},dots*.3);
  ad+=${r3zV('#f7c948')}*r1*.05;
 }
 acc*=vA;ad*=vA;
 if(acc.a<.003&&ad.r+ad.g+ad.b<.004)discard;
 // premultiplied output (blend ONE, ONE_MINUS_SRC_ALPHA): source-over base plus additive glow
 gl_FragColor=vec4(acc.rgb+ad,acc.a);
}`

// ---------- particles (camera-facing quads) ----------
// type 0 flame, 1 spark, 2 bubble, 3 petal, 4 glow, 5 fire seal, 6 ink droplet.
const r3zPartVert=`
attribute float aSlot;attribute float aIdx;attribute vec4 aRnd;
uniform vec4 uZ[${r3zSlots}];
uniform vec4 uZ2[${r3zSlots}];
uniform float uTime;uniform float uPass;uniform float uDensity;
varying vec2 vUv;varying vec3 vCol;varying vec3 vCol2;varying float vA;varying float vType;varying float vSeed;
const float TAU=6.2831853;
// a point in a disc of radius r, re-rolled each cycle n
vec2 inDisc(float n,vec4 r,float rad){
 float an=TAU*fract(r.z+n*.618);
 float rr=rad*sqrt(fract(r.x*3.7+n*.371));
 return vec2(cos(an),sin(an))*rr;
}
void main(){
 int s=int(aSlot+.5);
 vec4 z=uZ[s];vec4 z2=uZ2[s];
 int look=int(z2.x+.5);
 float R=z.z*z2.y,A=z.w,t=uTime,i=aIdx;
 vec4 r=aRnd;
 float type=-1.,al=0.,rot=0.;
 vec3 c=vec3(1.),c2=vec3(1.);
 vec2 sz=vec2(4.);
 vec3 wp=vec3(z.x,0.,z.y);
 bool keep=i<4.||i>14.5||r.w<uDensity;
 if(A>.002&&keep){
  if(look<=2){
   // burning pools
   bool blue=look==2;
   float nT=10.;
   vec3 mid=look==0?${r3zV('#ff8a3d')}:(blue?${r3zV('#39b8ff')}:${r3zV('#ffb21f')});
   if(i>14.5){
    // the pool's own light: a soft glow hanging over it, lighting whoever stands in the fire
    wp+=vec3(0.,R*.22,0.);
    type=4.;sz=vec2(R*1.7);
    al=look==0?.08:.1;c=mid;
   }else if(look==0&&i<7.){
    // wine: lazy bubbles rising and popping on the surface
    float per=.9+r.x*.8,cy=t/per+r.y,ph=fract(cy),n=floor(cy);
    vec2 o=inDisc(n,r,R*.72);
    wp+=vec3(o.x,1.5+ph*2.5,o.y);
    type=2.;sz=vec2(2.5+ph*5.5);
    al=smoothstep(0.,.2,ph)*(1.-smoothstep(.86,1.,ph))*.85;
    c=${r3zV('#ffd27a')};
   }else if((look==0&&i<12.)||(look>0&&i<nT)){
    // flame tongues licking up (lower and lazier on wine, tall on dragonfire, tall and thin on samadhi)
    float per=(blue?.75:.5)+r.x*.35,cy=t/per+r.y,ph=fract(cy),n=floor(cy);
    vec2 o=inDisc(n,r,R*(look==0?.6:.68));
    float fl=blue?7.:11.;
    float hgt=look==0?15.+8.*r.z:(blue?34.+22.*r.z:26.+18.*r.z);
    float env=pow(max(sin(3.14159*ph),0.),.6);
    hgt*=env*(.8+.28*sin(t*fl+i*1.9+r.y*6.))*min(1.,A*1.4);
    wp+=vec3(o.x,0.,o.y);
    type=0.;sz=vec2(hgt*(blue?.4:.55)+3.,hgt);
    al=(look==0?.66:.72)*env;
    if(look==0){c=${r3zV('#ffe39a')};c2=${r3zV('#ff8a3d')};}
    else if(look==1){c=${r3zV('#fff1a8')};c2=${r3zV('#ffb21f')};}
    else{c=${r3zV('#eefaff')};c2=${r3zV('#5fb8ff')};}
   }else if(i<(look==0?15.:nT+5.)){
    // embers / pale wisps drifting up on the wind
    float per=1.1+r.x*.7,cy=t/per+r.y,ph=fract(cy),n=floor(cy);
    vec2 o=inDisc(n,r,R*.6);
    float hgt=6.+ph*(blue?70.+30.*r.y:50.+30.*r.y);
    wp+=vec3(o.x+ph*18.+sin(ph*7.+r.z*6.)*5.,hgt,o.y+ph*4.);
    type=1.;sz=vec2(blue?3.6+1.6*r.z:2.6+1.6*r.z);
    al=pow(max(1.-ph,0.),1.4)*smoothstep(0.,.12,ph)*.9;
    c=blue?${r3zV('#c9f4ff')}:(look==0?${r3zV('#ffcf7a')}:${r3zV('#ffd36b')});
   }
  }else if(look==3){
   // vermilion embers: sparks spitting up from a small patch
   if(i<7.){
    float per=.5+r.x*.45,cy=t/per+r.y,ph=fract(cy),n=floor(cy);
    vec2 o=inDisc(n,r,R*.85);
    wp+=vec3(o.x+ph*10.,3.+ph*(20.+18.*r.y),o.y);
    type=1.;sz=vec2(2.4+1.4*r.z);
    al=(1.-ph)*.95;
    c=i<3.?${r3zV('#ffe08a')}:${r3zV('#ffb347')};
   }else if(i<10.){
    float per=.4+r.x*.3,ph=fract(t/per+r.y),n=floor(t/per+r.y);
    vec2 o=inDisc(n,r,R*.5);
    float env=sin(3.14159*ph);
    wp+=vec3(o.x,0.,o.y);
    type=0.;float hgt=(9.+5.*r.z)*env*min(1.,A*1.5);sz=vec2(hgt*.45+2.,hgt);
    al=.55*env;c=${r3zV('#ffe08a')};c2=${r3zV('#ff8a3d')};
   }
  }else if(look==4){
   // scorch: golden motes of sunlight rising slowly
   if(i<12.){
    float per=1.4+r.x*1.,cy=t/per+r.y,ph=fract(cy),n=floor(cy);
    vec2 o=inDisc(n,r,R*.88);
    wp+=vec3(o.x+sin(ph*5.+r.z*6.)*4.,2.+ph*(40.+34.*r.y),o.y);
    type=1.;sz=vec2(2.8+2.2*r.z);
    al=sin(3.14159*ph)*.75;
    c=r.z>.5?${r3zV('#fff1a8')}:${r3zV('#ffcf4a')};
   }
  }else if(look==5){
   // ribbon petals: the four orbiting petals of the 2D art, plus loose petals fluttering up
   if(i<4.){
    float an=z2.z+t*1.5+i*TAU/4.;
    wp+=vec3(cos(an)*R*.55,11.+3.*sin(t*3.+i*1.7),sin(an)*R*.55);
    type=3.;sz=vec2(16.,8.1+2.*sin(an*3.));rot=1.57-an+.36*sin(an*2.);
    al=min(1.,A*1.2)*.95;
    c=mod(i,2.)>.5?${r3zV('#ffd36b')}:${r3zV('#ff6f8e')};
   }else if(i<11.){
    float per=1.5+r.x*.9,ph=fract(t/per+r.y);
    float an=TAU*r.z+t*.8;
    float rad=R*(.3+.55*ph);
    wp+=vec3(cos(an)*rad+ph*10.,4.+ph*30.+sin(ph*9.+r.y*6.)*4.,sin(an)*rad);
    type=3.;sz=vec2(10.,5.2);rot=t*3.+r.y*6.;
    al=sin(3.14159*ph)*.8;
    c=r.x>.66?${r3zV('#fff0f5')}:(r.x>.33?${r3zV('#ffac92')}:${r3zV('#ff6f8e')});
   }
  }else if(look==6){
   // sun sigil: motes rising off the outer ring
   if(i<12.){
    float per=1.2+r.x*.8,ph=fract(t/per+r.y);
    float an=TAU*r.z+t*.4;
    wp+=vec3(cos(an)*R*.85,2.+ph*(46.+30.*r.y),sin(an)*R*.85);
    type=1.;sz=vec2(2.6+1.6*r.x);
    al=(1.-ph)*smoothstep(0.,.15,ph)*.85;
    c=${r3zV('#ffe9a0')};
   }
  }else if(look==7){
   // solar aura: motes of sunlight rising inside the ring (denser towards the rim) and heat licks on the rim
   if(i<38.){
    float per=1.7+r.x*1.2,cy=t/per+r.y,ph=fract(cy),n=floor(cy);
    float an=TAU*fract(r.z+n*.618);
    float rad=R*(.35+.65*sqrt(fract(r.x*3.7+n*.371)));
    wp+=vec3(cos(an)*rad+sin(ph*4.+r.y*6.)*5.,2.+ph*(55.+50.*r.y),sin(an)*rad);
    type=1.;sz=vec2(2.8+2.4*r.z);
    al=sin(3.14159*ph)*.55;
    c=r.z>.5?${r3zV('#fff1a8')}:${r3zV('#ffcf4a')};
   }else{
    float per=.6+r.x*.4,cy=t/per+r.y,ph=fract(cy),n=floor(cy);
    float an=TAU*fract(r.z+n*.618)+t*.8;
    float env=sin(3.14159*ph);
    wp+=vec3(cos(an)*R,0.,sin(an)*R);
    type=0.;float hgt=(14.+10.*r.y)*env;sz=vec2(hgt*.4+2.,hgt);
    al=.45*env;c=${r3zV('#fff1a8')};c2=${r3zV('#ffb21f')};
   }
  }else if(look==8){
   // golden bell: small sparks of gold climbing the bell's skin
   float per=1.6+r.x,ph=fract(t/per+r.y);
   float an=TAU*r.z+t*.5;
   float hh=ph*${r3zBellH}.;
   float rr=${r3zBellR}.*(1.-.25*smoothstep(.55,1.,ph));
   wp+=vec3(cos(an)*rr,hh,sin(an)*rr);
   type=1.;sz=vec2(2.6+1.4*r.x);
   al=sin(3.14159*ph)*.6;
   c=${r3zV('#fffbe0')};
  }else if(look==9){
   // Dancer's Rhythm: five pink petals circling the feet, each trailed by a fainter one
   float k=mod(i,5.),tr=i<5.?0.:1.;
   float an=t*3.+k*TAU/5.-tr*.42;
   wp+=vec3(cos(an)*36.,12.+4.*sin(an*2.+k)-tr*3.,sin(an)*36.);
   type=3.;sz=tr>.5?vec2(10.,4.2):vec2(15.,7.6);rot=an+1.57+.4*sin(t*5.+k);
   al=tr>.5?.6:1.;
   c=tr>.5?${r3zV('#ffd3df')}:${r3zV('#ff9ab8')};
  }else if(look>=10&&look<=12){
   float burst=z2.z;
   bool fire=look==12;
   if(fire&&i>14.5&&z2.w>4.){
    // A seal on every fourth dab, where the awakened brush fires a shot.
    type=5.;al=.97;rot=-.17;
    float kick=burst<0.?0.:(1.-burst)*(1.-burst);
    sz=vec2(R*(.55+.21*kick));
    wp.y=R*(.37+.27*kick);
   }else if(fire&&i<4.){
    float ph=fract(t*1.52+r.y);
    vec2 o=inDisc(floor(t*1.52+r.y),r,.54*R);
    type=0.;al=.92*sin(ph*3.14159);
    sz=vec2(R*.35,R*(.52+.45*ph));
    wp+=vec3(o.x,1.+ph*4.,o.y);
    c=${r3zV('#ffca56')};c2=${r3zV('#ff330b')};
   }else if(i<6.||burst>=0.){
    // Small deposits at the margins. Larger drops spray upwards at a tick.
    float ph=i<6.?0.:burst;
    float an=r.z*TAU,rad=R*(i<6.?.4+.57*r.w:.24+(.54+r.w*.61)*ph);
    wp+=vec3(rad*cos(an),2.+ph*(1.-ph)*R*(1.3+3.*r.x),rad*sin(an));
    type=mod(i,4.)>.5?6.:1.;rot=an+ph*3.;
    al=(1.-ph)*.95;
    sz=vec2(2.+3.*r.y,2.5+6.*r.y)*(i<6.?.52:1.);
    c=type==1.?${r3zV('#ffde82')}:${r3zV('#111422')};
    c2=fire?${r3zV('#ff7627')}:${r3zV('#ffeac3')};
   }
  }
 }
 bool opaque=(type>2.5&&type<3.5)||type>4.5;
 if(type<0.||al*A<=.003||opaque!=(uPass>.5)){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec4 mv=viewMatrix*vec4(wp,1.);
 vec2 corner=position.xy;
 vec2 off=type<.5?vec2(corner.x*sz.x,(corner.y+.5)*sz.y):corner*sz;
 float cr=cos(rot),sr=sin(rot);
 mv.xy+=vec2(off.x*cr-off.y*sr,off.x*sr+off.y*cr);
 gl_Position=projectionMatrix*mv;
 vUv=corner*2.;vCol=c;vCol2=c2;vA=al*A;vType=type;vSeed=r.y*6.28+i;
}`
const r3zPartFrag=`
uniform float uTime;uniform sampler2D uGlyph;
varying vec2 vUv;varying vec3 vCol;varying vec3 vCol2;varying float vA;varying float vType;varying float vSeed;
void main(){
 vec3 col=vCol;float a;
 if(vType<.5){
  // teardrop flame tongue: wide hot base, wavering pointed tip
  float h=clamp(vUv.y*.5+.5,0.,1.);
  float x=vUv.x+sin(h*5.-uTime*13.+vSeed)*.2*h*h;
  float hw=1.25*pow(h,.4)*pow(1.-h,.85)+.001;
  float m=1.-smoothstep(hw*.25,hw,abs(x));
  float coreM=(1.-smoothstep(0.,hw*.6,abs(x)))*(1.-smoothstep(.0,.55,h));
  col=mix(vCol2,vCol,coreM);
  a=m*(1.-pow(h,1.6))*(.7+.3*coreM);
 }else if(vType<1.5){
  float d=length(vUv);
  a=exp(-d*d*5.)*(1.-smoothstep(.75,1.,d));
  col=mix(vCol,vec3(1.),exp(-d*d*28.)*.55);
 }else if(vType<2.5){
  float d=length(vUv);
  vec2 hl=vUv-vec2(-.32,.32);
  a=(1.-smoothstep(.06,.2,abs(d-.7)))*.75+exp(-dot(hl,hl)*40.)*.9+.1*(1.-smoothstep(.55,.75,d));
 }else if(vType>3.5&&vType<4.5){
  float d=length(vUv);
  a=exp(-d*d*3.2)*(1.-smoothstep(.7,1.,d));
 }else if(vType>5.5){
  float d=length(vUv);
  a=1.-smoothstep(.74,1.,d);
  col=mix(vCol,vCol2,smoothstep(.45,.81,d)*(.52+.4*vUv.y));
 }else if(vType>4.5){
  // Stamped cinnabar, rim and carved character 火.
  float d=max(abs(vUv.x),abs(vUv.y));
  float mark=texture2D(uGlyph,(vUv*.5+.5)/vec2(8.,2.)).a;
  float rim=1.-smoothstep(.035,.095,abs(d-.80));
  col=mix(${r3zV('#be2210')},${r3zV('#ffed92')},max(rim,mark));
  a=1.-smoothstep(.91,1.,d);
 }else{
  // Plum petal with a cleft, folded midrib and translucent rose edge.
  float x=vUv.x,y=vUv.y-.12*(1.-x*x);
  float hw=sqrt(max(1.-x*x,0.))*(.72+.26*x)+.001;
  float e=abs(y)/hw;
  float cleft=smoothstep(.51,.98,x-.05-abs(y)*.86);
  a=(1.-smoothstep(.84,1.,e))*(1.-cleft);
  col=mix(vCol*.45,vCol,smoothstep(-.92,.2,x));
  col=mix(col,vec3(1.,.93,.9),smoothstep(-.2,.87,x)*.62);
  col*=.82+.24*smoothstep(-.1,.15,y)-.23*smoothstep(.74,1.,e);
  col+=vec3(.31,.16,.1)*(1.-smoothstep(0.,.09,e))*(1.-abs(x));
 }
 a*=vA;
 if(a<.004)discard;
 gl_FragColor=vec4(col,min(a,1.));
}`

// ---------- Golden Bell Body dome ----------
const r3zBellVert=`
varying vec3 vN;varying vec3 vV;varying vec2 vUv;varying float vH;varying vec2 vXZ;
void main(){
 vec4 mv=modelViewMatrix*vec4(position,1.);
 vN=normalize(normalMatrix*normal);vV=mv.xyz;vUv=uv;vH=position.y/${r3zBellH}.;vXZ=position.xz;
 gl_Position=projectionMatrix*mv;
}`
const r3zBellFrag=`
uniform float uTime;uniform float uA;uniform float uFlash;uniform sampler2D uGlyph;
varying vec3 vN;varying vec3 vV;varying vec2 vUv;varying float vH;varying vec2 vXZ;
const float TAU=6.2831853;
float line(float x,float w){return 1.-smoothstep(w*.45,w,abs(x));}
void main(){
 vec3 n=normalize(vN);
 float fres=pow(max(1.-abs(dot(n,normalize(-vV))),0.),2.);
 float a=.02+fres*.34;
 float ang=atan(vXZ.y,vXZ.x);
 // rune band: 金钟罩 不坏身 佛, slowly turning
 float u=fract(ang/TAU+uTime*.025);
 float cells=10.,cu=u*cells,cell=floor(cu),lu=fract(cu);
 float lo=.3,hi=.54,lv=(vH-lo)/(hi-lo);
 float g=0.;
 if(lv>0.&&lv<1.){
  float gi=1.+mod(cell,7.);
  g=texture2D(uGlyph,vec2((gi+1.-lu)/8.,(1.+lv)*.5)).a;
 }
 float band=step(lo-.02,vH)*step(vH,hi+.02);
 a+=band*.04+g*.5;
 // cast bronze-bell bands and a field of studs (the bell's mei) on the shoulder
 a+=line(vH-(lo-.02),.016)*.55+line(vH-(hi+.02),.016)*.55+line(vH-.09,.02)*.45+line(vH-.84,.02)*.4;
 float su=fract(u*32.),sv=(vH-.6)/.2;
 if(sv>0.&&sv<1.){vec2 st=vec2(su-.5,fract(sv*3.)-.5);a+=(1.-smoothstep(.16,.3,length(st)))*.35*step(mod(floor(u*8.),2.),.5);}
 a+=(1.-smoothstep(0.,.05,vH))*.32;
 // a sweep of light climbing the bell
 float sw=fract(uTime*.42);
 a+=line(vH-sw,.06)*.14*(1.-sw);
 a=a*uA+uFlash*(.2+fres*.7+g*.5);
 vec3 col=mix(${r3zV('#ffcf4a')},${r3zV('#fffbe0')},clamp(fres*.7+g*.7,0.,1.));
 if(a<.003)discard;
 gl_FragColor=vec4(col,min(a,1.));
}`

// ---------- solar pillar aura wall (a low curtain of light on the aura's rim) ----------
const r3zWallVert=`
varying float vV;varying vec2 vXZ;
void main(){
 vV=position.y;vXZ=position.xz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const r3zWallFrag=`
uniform float uTime;uniform float uA;
varying float vV;varying vec2 vXZ;
const float TAU=6.2831853;
void main(){
 float ang=atan(vXZ.y,vXZ.x);
 float fall=pow(clamp(1.-vV,0.,1.),1.6);
 float m=fract((ang-uTime*.8)/TAU*12.);
 float col12=1.-smoothstep(.0,.035,min(m,1.-m));
 float st=.5+.5*sin(ang*40.+uTime*2.)*sin(vV*9.-uTime*3.+ang*7.);
 float a=fall*(.07+.06*st)+col12*pow(clamp(1.-vV,0.,1.),.9)*.4;
 a*=uA;
 if(a<.003)discard;
 gl_FragColor=vec4(mix(${r3zV('#ffcf4a')},${r3zV('#fff1a8')},col12),a);
}`

function r3zInit(scene){
 if(r3zG||!window.THREE)return
 r3zG=new THREE.Group();r3zG.name='r3zZones';scene.add(r3zG)
 r3zGlyphTex=r3zGlyphs()
 const uZ=[],uZ2=[]
 for(let i=0;i<r3zSlots;i++){uZ.push(new THREE.Vector4(0,0,0,0));uZ2.push(new THREE.Vector4(0,1,0,0))}
 r3zU={uZ:{value:uZ},uZ2:{value:uZ2},uTime:{value:0},uGlyph:{value:r3zGlyphTex},uDensity:{value:1}}
 // ground discs: one instance per slot
 {
  const base=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2)
  const g=new THREE.InstancedBufferGeometry()
  g.index=base.index;g.setAttribute('position',base.getAttribute('position'))
  const sl=new Float32Array(r3zSlots);for(let i=0;i<r3zSlots;i++)sl[i]=i
  g.setAttribute('aSlot',new THREE.InstancedBufferAttribute(sl,1))
  g.instanceCount=r3zSlots
  const m=new THREE.ShaderMaterial({uniforms:r3zU,vertexShader:r3zDiscVert,fragmentShader:r3zDiscFrag,
   transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,
   blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor})
  r3zDisc=new THREE.Mesh(g,m);r3zDisc.frustumCulled=false;r3zDisc.renderOrder=2
  r3zG.add(r3zDisc)
 }
 // particles: fixed per-slot budget, both passes share one geometry
 {
  const per=[];for(let s=0;s<r3zSlots;s++)per.push(s<r3zZoneCap?r3zPer:r3zAuraPer[s-r3zZoneCap])
  const n=per.reduce((x,y)=>x+y,0)
  const base=new THREE.PlaneGeometry(1,1)
  const g=new THREE.InstancedBufferGeometry()
  g.index=base.index;g.setAttribute('position',base.getAttribute('position'))
  const sl=new Float32Array(n),ix=new Float32Array(n),rn=new Float32Array(n*4)
  let k=0,seed=1234567
  const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646}
  for(let s=0;s<r3zSlots;s++)for(let i=0;i<per[s];i++,k++){
   sl[k]=s;ix[k]=i
   for(let j=0;j<4;j++)rn[k*4+j]=rnd()
  }
  g.setAttribute('aSlot',new THREE.InstancedBufferAttribute(sl,1))
  g.setAttribute('aIdx',new THREE.InstancedBufferAttribute(ix,1))
  g.setAttribute('aRnd',new THREE.InstancedBufferAttribute(rn,4))
  g.instanceCount=n
  const mk=(pass,blend)=>new THREE.ShaderMaterial({uniforms:Object.assign({},r3zU,{uPass:{value:pass}}),
   vertexShader:r3zPartVert,fragmentShader:r3zPartFrag,transparent:true,depthWrite:false,blending:blend})
  r3zPartNorm=new THREE.Mesh(g,mk(1,THREE.NormalBlending));r3zPartNorm.frustumCulled=false;r3zPartNorm.renderOrder=31
  r3zPartAdd=new THREE.Mesh(g,mk(0,THREE.AdditiveBlending));r3zPartAdd.frustumCulled=false;r3zPartAdd.renderOrder=4
  r3zG.add(r3zPartNorm,r3zPartAdd)
 }
 // Golden Bell Body: a Chinese bronze bell (zhong) of light over the hero
 {
  const prof=[[r3zBellR+3,0],[r3zBellR,3],[r3zBellR-3,12],[r3zBellR-7,34],[r3zBellR-10,58],[r3zBellR-12,72],
   [r3zBellR-17,80],[r3zBellR-26,r3zBellH-2],[r3zBellR-38,r3zBellH],[0,r3zBellH+.5]]
  const geo=new THREE.LatheGeometry(prof.map(q=>new THREE.Vector2(q[0],q[1])),40)
  const m=new THREE.ShaderMaterial({uniforms:{uTime:r3zU.uTime,uGlyph:r3zU.uGlyph,uA:{value:0},uFlash:{value:0}},
   vertexShader:r3zBellVert,fragmentShader:r3zBellFrag,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})
  r3zBell=new THREE.Mesh(geo,m);r3zBell.frustumCulled=false;r3zBell.renderOrder=7;r3zBell.visible=false
  r3zG.add(r3zBell)
 }
 // solar aura wall: unit open cylinder, scaled to the aura radius
 {
  const geo=new THREE.CylinderGeometry(1,1,1,64,1,true).translate(0,.5,0)
  const m=new THREE.ShaderMaterial({uniforms:{uTime:r3zU.uTime,uA:{value:0}},vertexShader:r3zWallVert,fragmentShader:r3zWallFrag,
   transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,forceSinglePass:true})
  r3zWall=new THREE.Mesh(geo,m);r3zWall.frustumCulled=false;r3zWall.renderOrder=3;r3zWall.visible=false
  r3zG.add(r3zWall)
 }
}

function r3zClear(){
 r3zSlotOf.clear()
 r3zObj.fill(null);r3zShown.fill(0)
 r3zBellA=r3zBellFlash=r3zPillarA=r3zRhythmA=0
 if(!r3zU)return
 for(const v of r3zU.uZ.value)v.w=0
 if(r3zBell)r3zBell.visible=false
 if(r3zWall)r3zWall.visible=false
}
function r3zBegin(){r3zClear();if(r3zG)r3zG.visible=true}
function r3zEnd(){r3zClear();if(r3zG)r3zG.visible=false}

function r3zFreeSlot(){
 let best=-1,bestA=2
 for(let s=0;s<r3zZoneCap;s++){
  if(r3zObj[s])continue
  if(r3zShown[s]<=0)return s
  if(r3zShown[s]<bestA){bestA=r3zShown[s];best=s}
 }
 return best
}
// Alpha envelope per look, as in the 2D art (pools fade late, the rest fade with life).
function r3zAlpha(look,k){
 if(look<=2)return Math.min(1,k*2.5)
 if(look===5||look===6)return Math.min(1,k*2)
 if(look>=10)return Math.min(1,k*3)
 return k
}

function r3zFrame(dt,t){
 if(!r3zG)return
 const uZ=r3zU.uZ.value,uZ2=r3zU.uZ2.value
 r3zU.uTime.value=t
 r3zU.uDensity.value=r3Gfx.quality==='low'?.45:r3Gfx.quality==='medium'?.75:1
 const live=typeof artRun!=='undefined'&&artRun&&p&&p.weapons
 r3zSeen.fill(0)
 if(live){
  const zs=artRun.zones
  let lastInk=null
  for(let j=0;j<zs.length;j++){
   const z=zs[j]
   if(r3zLookId[z.look]===-1)continue   // wave 8: a look drawn by its own r3artx* layer (e.g. parasol, r3artx0.js)
   const look=r3zLookId[z.look]??4
   const ink=look>=10&&look<=12
   let s=r3zSlotOf.get(z)
   if(s===undefined){
    s=r3zFreeSlot()
    if(s<0)continue
    r3zSlotOf.set(z,s);r3zObj[s]=z
    if(ink){
     // Store the tangent once, so an expiring neighbour cannot turn a dab.
     // Two extra turns mark the fourth dab without changing its direction.
     const dx=lastInk?z.x-lastInk.x:0,dy=lastInk?z.y-lastInk.y:0
     const heading=dx*dx+dy*dy<=25*25?Math.atan2(dy,dx):0
     uZ2[s].w=heading+(z.flick?4*Math.PI:0)
    }else uZ2[s].w=((z.x*.0137+z.y*.0071)%1+1)%1
   }
   r3zSeen[s]=1
   const k=Math.max(0,z.life/z.max),age=z.max-z.life
   let a=r3zAlpha(look,k)
   // Volleys land in clusters. Keep the youngest seal or pool legible
   // and let each older layer recede as its neighbour opens.
   if(look===1||look===5||look===6){
    let coverage=0
    for(let i=j+1;i<zs.length;i++){
     const other=zs[i]
     if(other.look!==z.look)continue
     const dx=other.x-z.x,dy=other.y-z.y,reach=.83*(z.r+other.r)
     const overlap=1-(dx*dx+dy*dy)/(reach*reach)
     if(overlap>0)coverage+=overlap*Math.min(1,(other.max-other.life)*8,other.life*3)
    }
    a/=1+coverage
   }
   const grow=look<=2?Math.min(1,age/.15+.3):Math.min(1,age/.18+.55)
   uZ[s].set(z.x,z.y,z.r,a)
   uZ2[s].x=look===11&&z.burn?12:look;uZ2[s].y=grow;uZ2[s].z=z.spin||0
   if(ink){
    const since=age-(z.fuse||0),f=since>=0&&z.every>0?(since%z.every)/.2:2
    uZ2[s].z=f<1?f:-1
    lastInk=z
   }
   r3zShown[s]=a
  }
 }
 // Zones that vanished early (cap shift, run reset) fade out instead of popping.
 for(let s=0;s<r3zZoneCap;s++){
  if(r3zSeen[s])continue
  if(r3zObj[s]){r3zSlotOf.delete(r3zObj[s]);r3zObj[s]=null}
  if(r3zShown[s]>0){r3zShown[s]=Math.max(0,r3zShown[s]-dt*5);uZ[s].w=r3zShown[s]}
 }
 // ----- auras -----
 const fade=Math.min(1,dt*6)
 const px=live?p.x:0,py=live?p.y:0
 // solar pillar aura (fused staff + quake)
 const pil=live&&p.fused&&p.fused.pillar
 r3zPillarA+=((pil?1:0)-r3zPillarA)*(pil?1:fade)
 if(r3zPillarA>.003){
  const R=250*(live?p.area||1:1)
  const w=live&&artRun.ws&&artRun.ws.pillar
  const per=.4/Math.max(.05,(live&&p.haste)||1)
  const ph=w&&typeof w.aura==='number'?Math.max(0,Math.min(1,1-w.aura/per)):(t*2.5)%1
  uZ[r3zSlotPillar].set(px,py,R,r3zPillarA);uZ2[r3zSlotPillar].set(7,1,0,ph)
  r3zWall.visible=true
  r3zWall.position.set(px,0,py);r3zWall.scale.set(R,34,R)
  r3zWall.material.uniforms.uA.value=r3zPillarA
 }else{uZ[r3zSlotPillar].w=0;r3zWall.visible=false}
 // Golden Bell Body
 const bell=live&&p.passives&&p.passives.goldbell
 r3zBellA+=((bell?1:0)-r3zBellA)*(bell?Math.min(1,dt*3):fade)
 if(bell&&artRun.vfx){
  for(let j=0;j<artRun.vfx.length;j++){const f=artRun.vfx[j];if(f.look==='goldbell'&&f.max>0)r3zBellFlash=Math.max(r3zBellFlash,f.life/f.max)}
 }
 r3zBellFlash=Math.max(0,r3zBellFlash-dt*3.5)
 if(r3zBellA>.003){
  const pulse=.85+.15*Math.sin(t*3)
  uZ[r3zSlotBell].set(px,py,r3zBellR,r3zBellA*(pulse+r3zBellFlash));uZ2[r3zSlotBell].set(8,1,0,0)
  r3zBell.visible=true;r3zBell.position.set(px,0,py)
  const sc=1+r3zBellFlash*.06;r3zBell.scale.set(sc,1+r3zBellFlash*.03,sc)
  const mu=r3zBell.material.uniforms
  mu.uA.value=r3zBellA*pulse;mu.uFlash.value=r3zBellFlash*.5
 }else{uZ[r3zSlotBell].w=0;r3zBell.visible=false}
 // Dancer's Rhythm
 const flow=live&&p.passives&&p.passives.rhythm?(artRun.flow||0):0
 r3zRhythmA=flow>.05?Math.min(1,.95*flow):0
 if(r3zRhythmA>.003){uZ[r3zSlotRhythm].set(px,py,30,r3zRhythmA);uZ2[r3zSlotRhythm].set(9,1,0,0)}
 else uZ[r3zSlotRhythm].w=0
}

r3Layer({name:'zones',order:15,init:r3zInit,begin:r3zBegin,frame:r3zFrame,end:r3zEnd})
// Every artZoneLooks look (wine, dragonfire, samadhi, embers, scorch, petals, sigil) and every artDrawAuras aura
// (solar pillar, golden bell, rhythm) is rendered here, so game.js stops painting their 2D versions.
r3Native.zones=true
r3Native.auras=true
