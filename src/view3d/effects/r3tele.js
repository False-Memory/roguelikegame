// r3tele.js (wave 8, prefix r3tl): native 3D telegraphs for everything that used to be painted on the 2D paint
// planes in normal play, so the planes stay idle (no canvas uploads):
//  - hazards: the trial storms (danger circles) and the Ember Warlord's quake ring  (r3Native.hazards storm, quake)
//  - every master's cast wind-up (runDrawBossCast: volley fan, quake ring, blink mark, whirl, frost cross, cavalry
//    lanes)                                                                           (r3Native.casts, per attack)
//  - the run events' world telegraphs (ambush chevrons, stampede lanes, encircle marks/ring, thief and rival glints,
//    the spirit shrine circle + a real rising stone lantern, the rival's dash lane)  (r3Native.events, per event id)
//  - the Jade Gate desert gust (run.gust): wind streaks and blown sand in its direction.
// Each shape reads the same game state as its 2D painter every frame, so shape, size, position and timing match;
// the 3D look adds a soft glow, flowing dashes / shimmering edges and a fill that grows as a wind-up completes.
// PERFORMANCE: one instanced ground-decal mesh (signed-distance shapes in one shader, a slot per circle / segment /
// chevron / glow), one GPU-animated wind mesh (uniforms only), one small lantern group. No canvas, no per-frame
// allocation, no material changes after init. Things this file does not know (new event ids, new master attacks)
// keep painting in 2D until they get a native version.
const r3tlCap=640
const r3tlShape={circle:0,seg:1,chev:2,glow:3}
let r3tlMesh=null,r3tlGeo=null,r3tlMat=null,r3tlN=0,r3tlA=null,r3tlB=null,r3tlC=null,r3tlD=null,r3tlE=null
let r3tlLamp=null,r3tlLampGlow=null,r3tlWind=null,r3tlWindMat=null,r3tlWindA=0
let r3tlOn=true
const r3tlCols=new Map(),r3tlAttrs=[]
const r3tlWindDir={x:1,y:0}

// '#rrggbb' -> linear [r,g,b] (cached; THREE.Color converts sRGB hex to the linear working space).
function r3tlCol(hex){
 let v=r3tlCols.get(hex)
 if(!v){const c=new THREE.Color(hex);v=[c.r,c.g,c.b];r3tlCols.set(hex,v)}
 return v
}

const r3tlVert=`
attribute vec4 aA; // centre x, centre z, half extent x, half extent z (world units)
attribute vec4 aB; // cos, sin, shape, glow width
attribute vec4 aC; // linear rgb, alpha
attribute vec4 aD; // shape params
attribute vec4 aE; // shape params
varying vec2 vL;varying vec4 vC;varying vec4 vD;varying vec4 vE;varying vec2 vS;
void main(){
 vec2 l=position.xy*2.0*aA.zw;
 vec2 w=vec2(l.x*aB.x-l.y*aB.y,l.x*aB.y+l.y*aB.x)+aA.xy;
 vL=l;vC=aC;vD=aD;vE=aE;vS=aB.zw;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(w.x,0.0,w.y,1.0);
}`
// Shapes (world units, local frame of the slot):
//  0 circle  D=(R, stroke width (0 = filled disc), dash on, dash off)  E=(dash flow speed, arc 0..1, shimmer, whiten)
//  1 segment D=(length, width, dash on, dash off)  E=(dash flow speed, drawn share of the length, shimmer, whiten)
//            local x runs -length/2 .. +length/2 (start at -length/2)
//  2 chevron D=(tip x, back x, notch x, half width)  (an arrow pointing +x, like the 2D lane / ambush arrows)
//  3 glow    D=(R) the 2D runGlow radial gradient (alpha .6 at the centre to 0 at R)
const r3tlFrag=`
uniform float uT;
varying vec2 vL;varying vec4 vC;varying vec4 vD;varying vec4 vE;varying vec2 vS;
float r3tlTri(vec2 p,vec2 p0,vec2 p1,vec2 p2){
 vec2 e0=p1-p0,e1=p2-p1,e2=p0-p2,v0=p-p0,v1=p-p1,v2=p-p2;
 vec2 pq0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.0,1.0);
 vec2 pq1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.0,1.0);
 vec2 pq2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.0,1.0);
 float s=sign(e0.x*e2.y-e0.y*e2.x);
 vec2 d=min(min(vec2(dot(pq0,pq0),s*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(pq1,pq1),s*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(pq2,pq2),s*(v2.x*e2.y-v2.y*e2.x)));
 return -sqrt(d.x)*sign(d.y);
}
float r3tlDash(float s,float on,float off,float px){
 if(off<=0.0)return 1.0;
 float m=mod(s,on+off);
 return clamp(min(on-m,m)/px+0.5,0.0,1.0);
}
void main(){
 int shape=int(vS.x+0.5);
 float px=max(length(fwidth(vL)),1e-3);
 float a=0.0,halo=0.0,core=0.0;
 if(shape==0){
  float r=length(vL),R=vD.x;
  if(vD.y<=0.0){a=clamp((R-r)/px+0.5,0.0,1.0);}
  else{
   float hw=max(vD.y*0.5,px*0.8),dd=abs(r-R);
   a=clamp((hw-dd)/px+0.5,0.0,1.0);
   core=1.0-clamp(dd/hw,0.0,1.0);
   float ang=atan(vL.y,vL.x);
   if(vE.y<0.999){float t=mod(ang+1.5707963,6.2831853)/6.2831853;a*=clamp((vE.y-t)*6.2831853*R/px+0.5,0.0,1.0);}
   float dash=r3tlDash((ang+3.1415927)*R-uT*vE.x,vD.z,vD.w,px);
   a*=dash;
   if(vE.z>0.0)a*=1.0-vE.z+vE.z*(0.5+0.5*sin(ang*7.0+uT*5.0));
   if(vS.y>0.0)halo=exp(-dd*dd/(vS.y*vS.y))*dash;
  }
 }else if(shape==1){
  float L=vD.x,d=vL.x+L*0.5,dy=abs(vL.y),hw=max(vD.y*0.5,px*0.8);
  float lenA=clamp(min(d,L*vE.y-d)/px+0.5,0.0,1.0);
  a=clamp((hw-dy)/px+0.5,0.0,1.0)*lenA;
  core=1.0-clamp(dy/hw,0.0,1.0);
  float dash=r3tlDash(d-uT*vE.x,vD.z,vD.w,px);
  a*=dash;
  if(vE.z>0.0)a*=1.0-vE.z+vE.z*(0.5+0.5*sin(d*0.05-uT*9.0));
  if(vS.y>0.0)halo=exp(-max(dy-hw,0.0)*max(dy-hw,0.0)/(vS.y*vS.y))*lenA*dash*step(hw,dy);
 }else if(shape==2){
  vec2 A=vec2(vD.x,0.0),B=vec2(vD.y,vD.w),C=vec2(vD.z,0.0),D=vec2(vD.y,-vD.w);
  float sd=min(r3tlTri(vL,A,B,C),r3tlTri(vL,A,C,D));
  a=clamp(-sd/px+0.5,0.0,1.0);
  core=clamp(-sd/4.0,0.0,1.0);
  if(vS.y>0.0)halo=exp(-max(sd,0.0)*max(sd,0.0)/(vS.y*vS.y))*step(0.0,sd);
 }else{
  float f=clamp((length(vL)/vD.x-0.0625)/0.9375,0.0,1.0);
  a=0.6*(1.0-f);
 }
 float alpha=vC.a*max(a,halo*0.45);
 if(alpha<0.004)discard;
 vec3 col=mix(vC.rgb,vec3(1.0),vE.w*core*a);
 gl_FragColor=vec4(col,alpha);
 #include <encodings_fragment>
}`

// The quads map local (x, y) to world (x, z), which mirrors their winding: seen from above they show their back face,
// so the materials are BackSide (single pass; DoubleSide + transparent would draw twice).
function r3tlInit(scene){
 const base=new THREE.PlaneGeometry(1,1)
 const geo=r3tlGeo=new THREE.InstancedBufferGeometry()
 geo.index=base.index
 geo.setAttribute('position',base.attributes.position)
 const mk=name=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(r3tlCap*4),4);a.setUsage(THREE.DynamicDrawUsage);geo.setAttribute(name,a);return a}
 r3tlA=mk('aA');r3tlB=mk('aB');r3tlC=mk('aC');r3tlD=mk('aD');r3tlE=mk('aE')
 r3tlAttrs.push(r3tlA,r3tlB,r3tlC,r3tlD,r3tlE)
 // one invisible slot so r3Prewarm compiles the shader before the first telegraph (no mid-run hitch)
 geo.instanceCount=1
 r3tlMat=new THREE.ShaderMaterial({uniforms:{uT:{value:0}},vertexShader:r3tlVert,fragmentShader:r3tlFrag,
  transparent:true,depthWrite:false,depthTest:true,toneMapped:false,fog:false,side:THREE.BackSide,
  extensions:{derivatives:true},polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6})
 const m=r3tlMesh=new THREE.Mesh(geo,r3tlMat)
 m.frustumCulled=false;m.renderOrder=2;m.position.y=1.1;m.name='r3tl';m.visible=false
 scene.add(m)
 r3tlLampMake(scene)
 r3tlWindMake(scene)
}

// ---------- slot writers (no allocation) ----------
function r3tlPut(shape,x,z,hx,hz,cs,sn,hex,alpha,d0,d1,d2,d3,e0,e1,e2,e3,glow){
 if(r3tlN>=r3tlCap||alpha<=.003)return
 const i=r3tlN++*4,c=r3tlCol(hex)
 let A=r3tlA.array;A[i]=x;A[i+1]=z;A[i+2]=hx;A[i+3]=hz
 A=r3tlB.array;A[i]=cs;A[i+1]=sn;A[i+2]=shape;A[i+3]=glow
 A=r3tlC.array;A[i]=c[0];A[i+1]=c[1];A[i+2]=c[2];A[i+3]=Math.min(1,alpha)
 A=r3tlD.array;A[i]=d0;A[i+1]=d1;A[i+2]=d2;A[i+3]=d3
 A=r3tlE.array;A[i]=e0;A[i+1]=e1;A[i+2]=e2;A[i+3]=e3
}
// The 2D circle(x,y,r,color,width): width 0 = a filled disc. opts: dash on/off, flow speed, arc share, shimmer,
// whiten (bright core), glow width.
function r3tlCircle(x,y,r,hex,alpha,width,glow=0,on=0,off=0,flow=0,arc=1,shim=0,white=0){
 if(r<=.5)return
 const h=r+width*.5+glow*2.2+3
 r3tlPut(0,x,y,h,h,1,0,hex,alpha,r,width,on,off,flow,arc,shim,white,glow)
}
// A stroked line from (x,y) along angle a for len (butt caps, like the 2D lines). share = drawn part from the start.
function r3tlSeg(x,y,a,len,width,hex,alpha,glow=0,on=0,off=0,flow=0,share=1,shim=0,white=0){
 if(len<=.5)return
 const cs=Math.cos(a),sn=Math.sin(a),h=len/2
 r3tlPut(1,x+cs*h,y+sn*h,h+2,width*.5+glow*2.2+3,cs,sn,hex,alpha,len,width,on,off,flow,share,shim,white,glow)
}
function r3tlSegTo(x0,y0,x1,y1,width,hex,alpha,glow=0,white=0){
 const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy)
 if(len<=.01)return
 const cs=dx/len,sn=dy/len,h=len/2,ext=width*.5
 // round-ish joins: extend each piece by half its width so polylines read as one stroke
 r3tlPut(1,x0+cs*h,y0+sn*h,h+ext+2,width*.5+glow*2.2+3,cs,sn,hex,alpha,len+width*.6,width,0,0,0,1,0,white,glow)
}
// An arrow pointing along a: tip, back, notch x and half width as in the 2D path (tip,0) (back,hw) (notch,0) (back,-hw).
function r3tlChev(x,y,a,tip,back,notch,hw,hex,alpha,glow=0,white=0){
 const h=Math.max(Math.abs(tip),Math.abs(back),hw)+glow*2.2+3
 r3tlPut(2,x,y,h,h,Math.cos(a),Math.sin(a),hex,alpha,tip,back,notch,hw,0,0,0,white,glow)
}
// The two side edges of a lane (3D only): thin glowing dashes flowing in the lane's direction, so a faint band stays
// readable on any ground colour.
function r3tlEdges(x,y,a,len,w,hex,alpha,flow,share=1){
 const ox=-Math.sin(a)*w*.5,oy=Math.cos(a)*w*.5
 r3tlSeg(x+ox,y+oy,a,len,2,hex,alpha,3,26,14,flow,share)
 r3tlSeg(x-ox,y-oy,a,len,2,hex,alpha,3,26,14,flow,share)
}
function r3tlGlow(x,y,r,hex,alpha=1){r3tlPut(3,x,y,r,r,1,0,hex,alpha,r,0,0,0,0,0,0,0,0)}

// ---------- hazards (runDrawHazard storm / quake, 3D branch) ----------
function r3tlHazards(){
 for(const h of hazards){
  if(h.type==='storm'){
   const k=Math.max(0,Math.min(1,1-h.life/(h.max||1.35)))
   r3tlCircle(h.x,h.y,h.r,'#ff7a5c',.24)
   r3tlCircle(h.x,h.y,h.r*k,'#ff7a5c',.14)                         // fills in as the mortar nears impact
   r3tlCircle(h.x,h.y,h.r,'#ff7a5c',1,3,5,0,0,0,1,.25,.35)
   r3tlCircle(h.x,h.y,h.r*k,'#ff7a5c',.69,2,0,0,0,0,1,0,.3)
   // Converging landing-point pip shrinks to lock onto the exact mortar strike spot.
   r3tlCircle(h.x,h.y,Math.max(7,h.r*(1-k)*.32),'#ffd4a3',.65,2)
  }else if(h.type==='quake'){
   const a=Math.max(0,1-h.r/h.max)
   r3tlCircle(h.x,h.y,h.r,'#ff7a5c',a,5,8,0,0,0,1,0,.2)
   r3tlCircle(h.x,h.y,h.r,'#ffb09c',a,1.5)
  }
 }
}

// ---------- master casts (runDrawBossCast) ----------
const r3tlCasts={
 volley(e,k){
  const al=k>.6?.8:.4
  for(let i=-3;i<=3;i++)r3tlSeg(e.x,e.y,e.aim+i*.15,420,2,'#9be37a',al,4,0,0,0,1,0,.3)
  // fills out along the fan as the volley gathers
  for(let i=-3;i<=3;i++)r3tlSeg(e.x,e.y,e.aim+i*.15,420*k,6,'#9be37a',.18)
 },
 quake(e,k){
  r3tlCircle(e.x,e.y,e.r+40*k,'#ff8a4a',.33)
  r3tlCircle(e.x,e.y,e.r+60,'#ffb070',1,3,5,0,0,0,1,.25,.3)
 },
 whirl(e,k){
  if(!e.to)return
  const x=e.to.x,y=e.to.y,col=e.special.color
  r3tlCircle(x,y,150,col,.17)
  r3tlCircle(x,y,150*k,col,.12)
  if(k<=.7)r3tlCircle(x,y,150,col,1,2,4,14,10,-40,1,0,.3)
  else r3tlCircle(x,y,150,col,1,3,6,0,0,0,1,.3,.4)
  r3tlCircle(x,y,46,col,.8,2,0,6,6,30)
  for(let j=0;j<3;j++){
   const a0=time*4+j*2.094
   let px=x+Math.cos(a0)*150,py=y+Math.sin(a0)*150
   for(let i=1;i<=8;i++){
    const u=i/8,r=150-120*u,a=a0+u*(.9+1.6*k),nx=x+Math.cos(a)*r,ny=y+Math.sin(a)*r
    r3tlSegTo(px,py,nx,ny,2.5,col,.67,2)
    px=nx;py=ny
   }
  }
 },
 cross(e,k){
  const o=e.org||e,col=e.special.color
  for(let j=0;j<4;j++){
   const a=e.aim+j*Math.PI/2
   r3tlSeg(o.x,o.y,a,620,Math.max(1,52*k),col,.33,0,0,0,0,1,.2)
   if(k>.15)r3tlEdges(o.x,o.y,a,620,52*k,col,.45*k,90)
   r3tlSeg(o.x,o.y,a,620,2,col,1,4,0,0,0,1,0,.35)
  }
  for(let j=0;j<4;j++)r3tlSeg(o.x,o.y,e.aim+Math.PI/4+j*Math.PI/2,620,2,col,.4,0,14,10,60)
 },
 cavalry(e,k){
  if(!e.lanes)return
  const col=e.special.color
  for(const l of e.lanes){
   const a=Math.atan2(l.dy,l.dx)
   r3tlSeg(l.x,l.y,a,l.len,60,col,.12*(.5+.5*k))
   r3tlSeg(l.x,l.y,a,l.len*k,60,col,.08,0,0,0,0,1,.3)               // the charge fills down the lane
   r3tlEdges(l.x,l.y,a,l.len,60,col,.3+.5*k,320)
   const al=.35+.65*k
   for(let d=(time*320)%140;d<l.len;d+=140)r3tlChev(l.x+l.dx*d,l.y+l.dy*d,a,16,-10,-4,14,col,al,3,.2)
  }
 },
 blink(e,k){
  if(!e.to)return
  r3tlCircle(e.to.x,e.to.y,50,'#9cdcff',.2)
  r3tlCircle(e.to.x,e.to.y,50*k,'#9cdcff',.18)
  r3tlCircle(e.to.x,e.to.y,50*k,'#e6f6ff',1,2,3)
  r3tlCircle(e.to.x,e.to.y,50,'#9cdcff',1,2,4,0,0,0,1,.3,.3)
 }
}
function r3tlCast(){
 const e=boss
 if(!e||!(e.wind>0)||!e.special)return
 const fn=r3tlCasts[e.special.attack]
 if(fn&&r3Native.casts.has(e.special.attack))fn(e,1-e.wind/e.windMax)
}

// ---------- run events (evDefs[id].draw) ----------
const r3tlEvents={
 ambush(s){
  if(s.phase!=='warn')return
  const k=1-s.t/evWarn,R=Math.min(W,H)*.46,al=.35+.5*evPulse(10)
  for(let i=0;i<20;i++){
   const a=i/20*Math.PI*2+time*.2,r=R+(1-k)*60
   r3tlChev(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,a+Math.PI,26,-14,-5,18,'#ff6a4a',al,4,.25)
  }
 },
 stampede(s){
  if(!s.lanes)return
  const k=1-Math.max(0,s.laneT)/3,ca=.35+.5*k*evPulse(12)
  for(const l of s.lanes){
   const a=Math.atan2(l.dy,l.dx)
   r3tlSeg(l.x,l.y,a,l.len,70,'#e0a050',.12+.22*k)
   // ink under the gold (review F1): the pale lanes vanished on Jade Gate's tan sand; a dark edge reads on any ground
   {const ox=-Math.sin(a)*35,oy=Math.cos(a)*35;r3tlSeg(l.x+ox,l.y+oy,a,l.len,7,'#2a1206',.4+.3*k);r3tlSeg(l.x-ox,l.y-oy,a,l.len,7,'#2a1206',.4+.3*k)}
   r3tlEdges(l.x,l.y,a,l.len,70,'#ffd28c',.3+.5*k,260)
   for(let d=(time*260)%140;d<l.len;d+=140){
    r3tlChev(l.x+l.dx*d,l.y+l.dy*d,a,20,-13,-4,18,'#2a1206',ca*.7)
    r3tlChev(l.x+l.dx*d,l.y+l.dy*d,a,16,-10,-4,14,'#ffd28c',ca,3,.2)
   }
  }
 },
 encircle(s){
  if(s.phase==='warn'){
   const al=.4+.5*evPulse(9)
   for(let i=0;i<16;i++){const a=i/16*Math.PI*2;r3tlCircle(p.x+Math.cos(a)*360,p.y+Math.sin(a)*360,16,'#b07cff',al,3,4,0,0,0,1,0,.25)}
   return
  }
  r3tlCircle(s.cx,s.cy,s.R,'#b07cff',.6,3,5,14,12,-50)
 },
 thief(s){
  if(s.phase==='warn'){
   const k=evPulse(8),R=44*(.85+.15*k)
   r3tlCircle(s.spot.x,s.spot.y,R,'#ffd27a',.16)
   r3tlCircle(s.spot.x,s.spot.y,R,'#ffd27a',1,2.5,5,0,0,0,1,.3,.35)
   r3tlGlint(s.spot,'#ffd27a')
   return
  }
  const e=s.thief
  if(!e||e.dead)return
  const stun=e.stun>0,R=e.r+18+Math.sin(time*8)*3,col=stun?'#fff3b0':'#ffd27a'
  r3tlGlow(e.x,e.y,R*1.6,col,stun?.9:.55)
  r3tlCircle(e.x,e.y,R,col,stun?.22:.12)
  r3tlCircle(e.x,e.y,R,col,1,stun?3.2:2.4,5,12,8,stun?0:65,1,.25,stun?.6:.3)
 },
 shrine(s){
  const x=s.spot.x,y=s.spot.y,warn=s.phase==='warn'
  r3tlCircle(x,y,evShrineR,'#86dfbd',warn?.1:.2)
  r3tlCircle(x,y,evShrineR,'#86dfbd',1,2,5,0,0,0,1,.3,.3)
  if(!warn&&s.hold>0)r3tlCircle(x,y,evShrineR-6,'#e9fff4',1,6,4,0,0,0,Math.min(1,s.hold/3),0,.2)
  r3tlLampAt(x,y,warn?1-s.t/evWarn:1)
 },
 rival(s){
  if(s.phase==='warn'){r3tlGlint(s.spot,'#ff7a6a');return}
  const e=s.rival
  if(!e||e.dead||!e.duel||e.duel.phase!=='aim')return
  const u=e.duel,len=390,k=1-u.t/.75,a=Math.atan2(u.ay,u.ax)
  r3tlSeg(e.x,e.y,a,len,e.r*2,'#ff5a46',.18+.4*k)
  r3tlEdges(e.x,e.y,a,len,e.r*2,'#ff5a46',.3+.5*k,200)
  r3tlSeg(e.x,e.y,a,len,2,'#ffd0c4',1,3,0,0,0,k,0,.3)
 }
}
function r3tlGlint(pos,hex){
 const k=evPulse(8)
 r3tlGlow(pos.x,pos.y,40+20*k,hex)
 r3tlSeg(pos.x-18*k,pos.y,0,36*k,2,hex,1,3)
 r3tlSeg(pos.x,pos.y-26*k,Math.PI/2,52*k,2,hex,1,3)
}
function r3tlEvent(){
 const s=run&&run.ev
 if(!s||!r3Native.events.has(s.id))return
 const fn=r3tlEvents[s.id]
 if(fn)fn(s)
}

// ---------- the spirit shrine's stone lantern (the 2D one is painted flat; here it really rises) ----------
function r3tlLampMake(scene){
 const g=r3tlLamp=new THREE.Group()
 const stone=r3Toon('#2a3d3b'),roof=r3Toon('#3c5753')
 const light=new THREE.MeshBasicMaterial({color:new THREE.Color('#c9ffe9'),toneMapped:false})
 const add=(geo,mat,y,ry)=>{const m=new THREE.Mesh(geo,mat);m.position.y=y;if(ry)m.rotation.y=ry;g.add(m);return m}
 add(new THREE.BoxGeometry(32,8,32),stone,4)
 add(new THREE.BoxGeometry(14,36,14),stone,26)
 add(new THREE.BoxGeometry(16,10,16),light,40)
 add(new THREE.ConeGeometry(25,18,4),roof,54,Math.PI/4)
 add(new THREE.BoxGeometry(5,6,5),roof,66)
 const gl=r3tlLampGlow=new THREE.Sprite(r3Glow('#86dfbd',.8))
 gl.position.y=40;gl.scale.set(100,100,1)
 g.add(gl)
 g.visible=false
 scene.add(g)
}
let r3tlLampSeen=false
function r3tlLampAt(x,y,rise){
 r3tlLampSeen=true
 const g=r3tlLamp
 g.visible=true
 g.position.set(x,0,y)
 g.scale.set(1,Math.max(.02,rise),1)
 const s=(100+16*evPulse(4))*Math.max(.05,rise)
 r3tlLampGlow.scale.set(s,s/Math.max(.02,rise),1)
}

// ---------- Jade Gate desert gust: wind streaks and blown sand (GPU animated, uniforms only) ----------
const r3tlWindN=720
const r3tlWindVert=`
uniform float uT;uniform vec2 uDir;uniform vec2 uC;uniform float uA;
attribute vec4 aS;
varying vec2 vUv;varying float vK;varying float vA;
void main(){
 vec2 area=vec2(3000.0,2600.0);
 float streak=step(aS.w,0.4);
 float speed=mix(420.0+320.0*aS.z,980.0+520.0*aS.z,streak);
 vec2 pos=aS.xy*area+uDir*uT*speed;
 pos=mod(pos-uC+area*0.5,area)-area*0.5+uC;
 vec2 perp=vec2(-uDir.y,uDir.x);
 float len=mix(5.0+5.0*aS.z,110.0+170.0*aS.z,streak),wid=mix(4.0+3.0*aS.z,3.0+3.0*aS.z,streak);
 float h=mix(2.0+18.0*fract(aS.z*7.31)+abs(sin(uT*7.0+aS.x*50.0))*10.0,10.0+70.0*fract(aS.z*3.7),streak);
 float life=fract(uT*mix(0.9,0.55,streak)+aS.y*5.0+aS.x*3.0);
 vA=uA*sin(life*3.1415927)*mix(0.9,0.8,streak);
 vec2 w=pos+uDir*position.x*len+perp*position.y*wid;
 vUv=position.xy*2.0;vK=streak;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(w.x,h,w.y,1.0);
}`
const r3tlWindFrag=`
uniform vec3 uSand;uniform vec3 uStreak;
varying vec2 vUv;varying float vK;varying float vA;
void main(){
 float a;vec3 col;
 if(vK>0.5){float t=vUv.x*0.5+0.5;a=(1.0-abs(vUv.y))*smoothstep(0.0,0.35,t)*(1.0-t*t);col=uStreak;}
 else{a=1.0-smoothstep(0.55,1.0,length(vUv));col=uSand;}
 a*=vA;
 if(a<0.004)discard;
 gl_FragColor=vec4(col,a);
 #include <encodings_fragment>
}`
function r3tlWindMake(scene){
 const base=new THREE.PlaneGeometry(1,1),geo=new THREE.InstancedBufferGeometry()
 geo.index=base.index;geo.setAttribute('position',base.attributes.position)
 const s=new Float32Array(r3tlWindN*4)
 let q=1234567
 const rnd=()=>{q=(q*16807)%2147483647;return q/2147483647}
 for(let i=0;i<s.length;i++)s[i]=rnd()
 geo.setAttribute('aS',new THREE.InstancedBufferAttribute(s,4))
 geo.instanceCount=r3tlWindN
 r3tlWindMat=new THREE.ShaderMaterial({uniforms:{uT:{value:0},uDir:{value:new THREE.Vector2(1,0)},uC:{value:new THREE.Vector2()},
  uA:{value:0},uSand:{value:new THREE.Color('#c49a5c')},uStreak:{value:new THREE.Color('#fff6e0')}},
  vertexShader:r3tlWindVert,fragmentShader:r3tlWindFrag,transparent:true,depthWrite:false,toneMapped:false,fog:false,side:THREE.BackSide})
 const m=r3tlWind=new THREE.Mesh(geo,r3tlWindMat)
 m.frustumCulled=false;m.renderOrder=6;m.visible=false;m.name='r3tlWind'
 scene.add(m)
}
function r3tlGust(realDt){
 const g=run&&run.gust
 let target=0
 if(g){
  r3tlWindDir.x=g.dx;r3tlWindDir.y=g.dy
  target=Math.min(1,Math.max(0,(5-g.t)/.5),Math.max(0,g.t/.8))
 }
 // ease (real time, so it settles while paused too)
 r3tlWindA+=(target-r3tlWindA)*Math.min(1,realDt*8)
 if(r3tlWindA<.01&&!g){r3tlWindA=0;r3tlWind.visible=false;return}
 const u=r3tlWindMat.uniforms
 r3tlWind.visible=true
 u.uA.value=r3tlWindA*(r3Gfx.quality==='low'?.7:1)
 u.uDir.value.set(r3tlWindDir.x,r3tlWindDir.y)
 u.uC.value.set(r3Cam.x,r3Cam.y)
 u.uT.value=r3Time
 r3tlWind.geometry.instanceCount=r3Gfx.quality==='low'?r3tlWindN>>1:r3tlWindN
}

// ---------- switch (tests / A-B comparisons): on = native telegraphs, off = the old 2D paint ----------
const r3tlHaz=['storm','quake']
function r3tlSet(on){
 r3tlOn=!!on
 const ev=Object.keys(r3tlEvents),cs=Object.keys(r3tlCasts)
 for(const k of r3tlHaz)on?r3Native.hazards.add(k):r3Native.hazards.delete(k)
 for(const k of ev)on?r3Native.events.add(k):r3Native.events.delete(k)
 for(const k of cs)on?r3Native.casts.add(k):r3Native.casts.delete(k)
 if(r3tlMesh&&!on){r3tlMesh.visible=false;r3tlLamp.visible=false}
}
if(window.THREE&&typeof r3Native==='object'){
 if(!r3Native.events)r3Native.events=new Set()
 if(!r3Native.casts)r3Native.casts=new Set()
}

let r3tlLast=0
// The flags are set only once the layer has built (a failed init keeps the 2D paint), and dropped again if frame()
// keeps failing, so a telegraph can never silently vanish.
const r3tlDef={name:'telegraphs',order:30,
 init(scene){r3tlInit(scene);r3tlSet(r3tlOn)},
 begin(){if(!r3tlGeo||!r3tlWind)return;r3tlN=0;r3tlGeo.instanceCount=1;r3tlLamp.visible=false;r3tlWindA=0;r3tlWind.visible=false;r3tlLast=r3PaceClock()},
 frame(dt,t){
  if(!r3tlGeo||!r3tlWind)return
  const now=r3PaceClock(),real=Math.min(.1,Math.max(0,now-r3tlLast)/1000);r3tlLast=now // one frame clock (r3core.js)
  if(r3tlDef.errors>2){if(r3tlOn){r3tlSet(false);r3tlGeo.instanceCount=0}return}
  r3tlGust(real)
  if(!r3tlOn||typeof hazards==='undefined'||!run){r3tlGeo.instanceCount=0;return}
  r3tlN=0;r3tlLampSeen=false
  for(const k of r3tlHaz)if(r3Native.hazards.has(k)){r3tlHazards();break}
  r3tlCast()
  r3tlEvent()
  if(!r3tlLampSeen)r3tlLamp.visible=false
  r3tlMat.uniforms.uT.value=time
  r3tlGeo.instanceCount=r3tlN
  r3tlMesh.visible=r3tlN>0
  if(r3tlN){
   const n=r3tlN*4
   for(const a of r3tlAttrs){a.updateRange.offset=0;a.updateRange.count=n;a.needsUpdate=true}
  }
 },
 end(){if(r3tlGeo)r3tlGeo.instanceCount=0;if(r3tlLamp)r3tlLamp.visible=false;if(r3tlWind)r3tlWind.visible=false}
}
r3Layer(r3tlDef)
