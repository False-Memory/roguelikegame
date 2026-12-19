// r3artfx.js (prefix r3v): arts.js visual effects (artRun.vfx) rendered natively in 3D.
// Pooled vertex-colour batches for light, solid and ink, a shared brush shader for cuts,
// and two pooled point lights for flashes.
const r3vTau=Math.PI*2
// Effect detail from .5 (Low) to 1 (High). It follows the quality setting. While the game has lowered quality by
// itself on a slow computer to level 4 or further (r3core.js r3GovSteps: no multisampling of the post target from
// there), effects draw what Low draws. They stay there until the level is back at 2 or better, so that a level that
// swings between 3 and 4 does not switch the effects back and forth.
let r3vThin=false
function r3vDetail(){
 const level=typeof r3Gov==='object'?r3Gov.level:0
 if(level>=4)r3vThin=true
 else if(level<=2)r3vThin=false
 return r3vThin||r3Gfx.quality==='low'?.5:r3Gfx.quality==='medium'?.75:1
}
const r3vCap={add:44000,sol:30000,dark:12000}
let r3vA=null,r3vD=null,r3vS=null,r3vAs=1,r3vDual=true,r3vLit=[],r3vQm=1
let r3vCr=1,r3vCg=1,r3vCb=1
const r3vCols=new Map()
let r3vCx=0,r3vCy=0,r3vCz=0,r3vRx=1,r3vRy=0,r3vRz=0,r3vUx=0,r3vUy=1,r3vUz=0
const r3vPX=new Float32Array(80),r3vPY=new Float32Array(80),r3vPZ=new Float32Array(80)
const r3vL=new Float32Array(240),r3vR=new Float32Array(240)
const r3vTmpC=window.THREE?new THREE.Color():null

r3Native.artfx=true

function r3vC(s){
 let v=r3vCols.get(s)
 if(!v){r3vTmpC.set(s);v=[r3vTmpC.r,r3vTmpC.g,r3vTmpC.b];r3vCols.set(s,v)}
 r3vCr=v[0];r3vCg=v[1];r3vCb=v[2]
}
function r3vH(i,seed){const s=Math.sin(i*127.1+seed*311.7)*43758.5453;return s-Math.floor(s)}
function r3vSeg(r){return Math.max(r3vQm<.6?32:48,Math.min(96,(r>150?64:48)+((r*.12*r3vQm)|0)))}

// ---- batch primitives ----
function r3vV(B,x,y,z,a){
 const i=B.n++,j=i*3,k=i*4
 B.pos[j]=x;B.pos[j+1]=y;B.pos[j+2]=z
 B.col[k]=r3vCr;B.col[k+1]=r3vCg;B.col[k+2]=r3vCb;B.col[k+3]=a*r3vAs
}
function r3vQ(B,ax,ay,az,aa,bx,by,bz,ba,cx,cy,cz,ca,dx,dy,dz,da){
 if(B.n+6>B.max)return
 r3vV(B,ax,ay,az,aa);r3vV(B,bx,by,bz,ba);r3vV(B,cx,cy,cz,ca)
 r3vV(B,bx,by,bz,ba);r3vV(B,dx,dy,dz,da);r3vV(B,cx,cy,cz,ca)
}
function r3vT(B,ax,ay,az,aa,bx,by,bz,ba,cx,cy,cz,ca){
 if(B.n+3>B.max)return
 r3vV(B,ax,ay,az,aa);r3vV(B,bx,by,bz,ba);r3vV(B,cx,cy,cz,ca)
}
// Ribbon through the scratch points r3vPX/Y/Z[0..n-1]. flat: lies in the XZ plane, else faces the camera.
// prof: 0 constant, 1 soft ends, 2 wide->point, 3 point->wide, 4 leaf.
function r3vStrip(B,n,w,prof,flat,a0,a1,dual=r3vDual){
 if(B===r3vA&&dual){r3vAs=.8;r3vStrip(r3vS,n,w,prof,flat,a0,a1);r3vAs=1}
 if(B.n+(n-1)*6>B.max)return
 for(let i=0;i<n;i++){
  const i0=i>0?i-1:0,i1=i<n-1?i+1:n-1
  const tx=r3vPX[i1]-r3vPX[i0],ty=r3vPY[i1]-r3vPY[i0],tz=r3vPZ[i1]-r3vPZ[i0]
  let sx,sy,sz
  if(flat){sx=-tz;sy=0;sz=tx}
  else{
   const vx=r3vCx-r3vPX[i],vy=r3vCy-r3vPY[i],vz=r3vCz-r3vPZ[i]
   sx=ty*vz-tz*vy;sy=tz*vx-tx*vz;sz=tx*vy-ty*vx
  }
  let l=Math.sqrt(sx*sx+sy*sy+sz*sz)
  if(l<1e-4){sx=1;sy=0;sz=0;l=1}
  const u=n>1?i/(n-1):0
  let m
  switch(prof){
   case 1:m=.25+.75*Math.sin(Math.PI*u);break
   case 2:m=Math.max(.03,1-u);break
   case 3:m=.03+u*.97;break
   case 4:m=Math.max(.03,Math.sin(Math.PI*u));break
   default:m=1
  }
  const h=w*m*.5/l,j=i*3
  r3vL[j]=r3vPX[i]+sx*h;r3vL[j+1]=r3vPY[i]+sy*h;r3vL[j+2]=r3vPZ[i]+sz*h
  r3vR[j]=r3vPX[i]-sx*h;r3vR[j+1]=r3vPY[i]-sy*h;r3vR[j+2]=r3vPZ[i]-sz*h
 }
 const da=n>1?(a1-a0)/(n-1):0
 for(let i=0;i<n-1;i++){
  const j=i*3,k=j+3,aa=a0+da*i,ab=aa+da
  r3vQ(B,r3vL[j],r3vL[j+1],r3vL[j+2],aa,r3vR[j],r3vR[j+1],r3vR[j+2],aa,r3vL[k],r3vL[k+1],r3vL[k+2],ab,r3vR[k],r3vR[k+1],r3vR[k+2],ab)
 }
}
function r3vLine(B,x0,y0,z0,x1,y1,z1,w,prof,flat,a0,a1){
 r3vPX[0]=x0;r3vPY[0]=y0;r3vPZ[0]=z0;r3vPX[1]=x1;r3vPY[1]=y1;r3vPZ[1]=z1
 r3vStrip(B,2,w,prof,flat,a0,a1)
}
// Band along a circle arc (radial width w, outer edge raised by lift); alpha ramps al0 -> al1 along the arc.
function r3vArc(B,x,z,y,r,a0,a1,w,lift,al0,al1,segs){
 if(B===r3vA&&r3vDual){r3vAs=.8;r3vArc(r3vS,x,z,y,r,a0,a1,w,lift,al0,al1,segs);r3vAs=1}
 if(B.n+segs*6>B.max)return
 const ri=Math.max(.5,r-w*.5),ro=r+w*.5
 let pa=a0,pc=Math.cos(pa),ps=Math.sin(pa),pal=al0
 for(let i=1;i<=segs;i++){
  const t=i/segs,a=a0+(a1-a0)*t,cc=Math.cos(a),ss=Math.sin(a),al=al0+(al1-al0)*t
  r3vQ(B,x+pc*ri,y,z+ps*ri,pal,x+pc*ro,y+lift,z+ps*ro,pal,x+cc*ri,y,z+ss*ri,al,x+cc*ro,y+lift,z+ss*ro,al)
  pc=cc;ps=ss;pal=al
 }
}
// Crisp ring band plus a soft additive falloff just outside it (no fat solid bands).
function r3vRing(B,x,z,y,r,w,a){
 const s=r3vSeg(r)
 r3vArc(B,x,z,y,r,0,r3vTau,w,0,a,a,s)
 if(B===r3vA&&w>2.5){
  const fw=Math.min(20,w*2.2),ri=r+w*.5
  if(B.n+s*6>B.max)return
  let pc=1,ps=0
  for(let i=1;i<=s;i++){
   const an=i/s*r3vTau,cc=Math.cos(an),ss=Math.sin(an)
   r3vQ(B,x+pc*ri,y,z+ps*ri,a*.3,x+pc*(ri+fw),y,z+ps*(ri+fw),0,x+cc*ri,y,z+ss*ri,a*.3,x+cc*(ri+fw),y,z+ss*(ri+fw),0)
   pc=cc;ps=ss
  }
 }
}
// Soft disc (alpha aC centre -> aE edge) in the plane spanned by (u, v).
function r3vFan(B,cx,cy,cz,ux,uy,uz,vx,vy,vz,r,aC,aE,segs){
 if(B.n+segs*3>B.max)return
 let pc=1,ps=0
 for(let i=1;i<=segs;i++){
  const a=i/segs*r3vTau,cc=Math.cos(a),ss=Math.sin(a)
  r3vT(B,cx,cy,cz,aC,
   cx+(ux*pc+vx*ps)*r,cy+(uy*pc+vy*ps)*r,cz+(uz*pc+vz*ps)*r,aE,
   cx+(ux*cc+vx*ss)*r,cy+(uy*cc+vy*ss)*r,cz+(uz*cc+vz*ss)*r,aE)
  pc=cc;ps=ss
 }
}
function r3vGlowFlat(B,x,z,y,r,aC){r3vFan(B,x,y,z,1,0,0,0,0,1,r,aC,0,r3vSeg(r)>24?24:r3vSeg(r))}
function r3vGlowBill(B,x,y,z,r,aC,aE){r3vFan(B,x,y,z,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,r,aC,aE||0,14)}
// Open cylinder / cone wall: radius r0 at y0, r1 at y0+h; alpha aB (bottom) -> aT (top).
function r3vWall(B,x,z,y0,r0,r1,h,aB,aT,segs){
 if(B.n+segs*6>B.max)return
 let pc=1,ps=0
 for(let i=1;i<=segs;i++){
  const a=i/segs*r3vTau,cc=Math.cos(a),ss=Math.sin(a)
  r3vQ(B,x+pc*r0,y0,z+ps*r0,aB,x+pc*r1,y0+h,z+ps*r1,aT,x+cc*r0,y0,z+ss*r0,aB,x+cc*r1,y0+h,z+ss*r1,aT)
  pc=cc;ps=ss
 }
}
// Hemisphere shell (shock dome).
function r3vDome(B,x,z,r,h,aB,aT,lat,lon){
 for(let j=0;j<lat;j++){
  const p0=j/lat*Math.PI/2,p1=(j+1)/lat*Math.PI/2
  r3vWall2(B,x,z,Math.sin(p0)*h,Math.cos(p0)*r,Math.sin(p1)*h,Math.cos(p1)*r,aB+(aT-aB)*j/lat,aB+(aT-aB)*(j+1)/lat,lon)
 }
}
function r3vWall2(B,x,z,y0,r0,y1,r1,aB,aT,segs){
 if(B.n+segs*6>B.max)return
 let pc=1,ps=0
 for(let i=1;i<=segs;i++){
  const a=i/segs*r3vTau,cc=Math.cos(a),ss=Math.sin(a)
  r3vQ(B,x+pc*r0,y0,z+ps*r0,aB,x+pc*r1,y1,z+ps*r1,aT,x+cc*r0,y0,z+ss*r0,aB,x+cc*r1,y1,z+ss*r1,aT)
  pc=cc;ps=ss
 }
}
// Jagged 3D lightning bolt (glow ribbon + hot core); optional forks.
function r3vBolt(B,x0,y0,z0,x1,y1,z1,segs,jit,seed,w,a,forks,coreCol,glowCol){
 const n=segs+1
 let dx=x1-x0,dy=y1-y0,dz=z1-z0
 for(let i=0;i<n;i++){
  const t=i/segs,e=(i===0||i===segs)?0:1,j=jit*e
  r3vPX[i]=x0+dx*t+(r3vH(i,seed)-.5)*2*j
  r3vPY[i]=y0+dy*t+(r3vH(i+40,seed)-.5)*j
  r3vPZ[i]=z0+dz*t+(r3vH(i+80,seed)-.5)*2*j
 }
 r3vC(glowCol);r3vStrip(B,n,w*2.2,1,false,a*.5,a*.5)
 r3vC(coreCol);r3vStrip(B,n,w,1,false,a,a)
 for(let f=0;f<forks;f++){
  const m=1+((r3vH(f,seed+9)*(segs-2))|0)
  const sx=r3vPX[m],sy=r3vPY[m],sz=r3vPZ[m]
  const side=(r3vH(f+5,seed)<.5?-1:1)
  r3vBolt(B,sx,sy,sz,sx+dx*.18+side*jit*2.2,sy+dy*.22,sz+dz*.18+(r3vH(f+7,seed)-.5)*jit*3,3,jit*.6,seed+f+3,w*.6,a*.8,0,coreCol,glowCol)
 }
}
// Faceted spike (pyramid) with painted-toon face shading.
function r3vSpike(B,x,z,y0,br,h,col,sides,a,tilt){
 r3vC(col)
 const br0=r3vCr,bg=r3vCg,bb=r3vCb
 let pc=Math.cos(tilt),ps=Math.sin(tilt)
 for(let i=1;i<=sides;i++){
  const an=tilt+i/sides*r3vTau,cc=Math.cos(an),ss=Math.sin(an)
  const mid=an-Math.PI/sides,sh=.55+.55*Math.max(0,Math.cos(mid+.9))
  r3vCr=Math.min(1,br0*sh);r3vCg=Math.min(1,bg*sh);r3vCb=Math.min(1,bb*sh)
  r3vT(B,x+pc*br,y0,z+ps*br,a,x+cc*br,y0,z+ss*br,a,x,y0+h,z,a)
  pc=cc;ps=ss
 }
}
function r3vFlash(x,y,z,col,I){
 if(!r3vLit.length||r3vQm<.6)return
 let best=r3vLit[0]
 for(const l of r3vLit)if(l.intensity<best.intensity)best=l
 if(I<=best.intensity)return
 // cached colour lookup (no string parse per call); keep the current draw colour
 const r0=r3vCr,g0=r3vCg,b0=r3vCb
 r3vC(col);best.intensity=I;best.position.set(x,y,z);best.color.setRGB(r3vCr,r3vCg,r3vCb)
 r3vCr=r0;r3vCg=g0;r3vCb=b0
}

// ---- looks ----
// The blade, the torn wash behind it and the gold threads share a single
// curved surface. Each vertex carries distance along/across, age and palette.
let r3vCuts=null
const r3vJade=0,r3vSun=1,r3vSilk=2,r3vAurora=3
function r3vMakeCuts(){
 // Tileable noise for the long dry-brush streaks. Keep it off the gameplay RNG.
 const size=128,bytes=new Uint8Array(size*size*4)
 for(let i=0;i<bytes.length;i++)bytes[i]=r3vH(i,3)*256
 const noise=new THREE.DataTexture(bytes,size,size)
 noise.wrapS=noise.wrapT=THREE.RepeatWrapping
 noise.magFilter=noise.minFilter=THREE.LinearFilter
 noise.needsUpdate=true
 const mat=new THREE.ShaderMaterial({
  uniforms:{grain:{value:noise}},transparent:true,depthWrite:false,
  side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,premultipliedAlpha:true,
  vertexShader:`
   attribute vec4 color;
   varying vec4 brush;
   void main(){
    // Radius weighting keeps the filaments smooth across the diagonal
    // of each trapezoid, especially near the inside of the arc.
    brush=vec4(color.x*(1.-.35*color.y),color.yzw);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec4 brush;
   uniform sampler2D grain;
   float line(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,abs(d));}
   void main(){
    float y=brush.y,t=brush.x/(1.-.35*y),u=brush.z,style=brush.w;
    float arc=max(0.,sin(3.141593*t));
    float pressure=arc*(.48+1.06*t);
    float fade=smoothstep(0.,.55,1.-u)*smoothstep(0.,.14,t)*(1.-smoothstep(.94,1.,t));
    float aa=clamp(.66*fwidth(y),.006,.14);
    // Flow lengthwise through the brush. Only the inner edge frays.
    float s=t-.48*u;
    float v=y+.11*sin(8.*t-4.*u)-.23*pressure;
    vec3 wide=texture2D(grain,vec2(s*.087,v*.044)).rgb-.5;
    vec3 dry=texture2D(grain,vec2(s*.18,v*.58+wide.r*.024)).rgb-.5;
    float bristle=wide.g*.46+dry.r*.34+dry.g*.14;
    float width=pressure*(.77+.14*sin(12.*t+u*6.)+bristle);
    float wash=smoothstep(-aa,.10,y)*(1.-smoothstep(.33*width,width+.05,y));
    float spill=smoothstep(.13,.5,y)*(1.-smoothstep(.54*pressure,1.38*pressure+.01,y));
    spill*=smoothstep(-.21,.41,bristle+.12*sin(v*47.+t*8.));
    float edge=y+(.075*sin(5.*t+u*2.)-.06)*arc;
    float cut=line(edge,.032*pressure+.008,aa);
    float bevel=line(edge-.078*pressure,.111*pressure,aa);
    float halo=exp(-abs(edge)*7.)*arc*smoothstep(-.47,-.2,y);
    float rift=y-pressure*(.35+.14*sin(9.*t-3.*u)+.08*wide.r);
    float split=line(rift,.046*arc,aa)*smoothstep(.14,.34,t);
    float hair=line(rift-.125*arc,.012*arc,aa)*(.54+dry.b);
    // Two fine, independently curving strokes cross the blade.
    float thread=y+arc*(.18+.09*cos(8.*t+u*3.))-.12*(1.-t);
    float foil=line(thread,.016*arc,aa)+line(thread+.055*arc,.005,aa)*.46;
    float silk=line(y-pressure*(.81+.18*cos(8.*t-4.*u)),.012*arc,aa);
    float trace=line(y-pressure*(1.04+.21*sin(7.*t+u*3.)),.012*arc,aa);
    float sparks=smoothstep(.20,.53,bristle)*wash;
    vec3 ink=vec3(.016,.16,.145),body=vec3(.14,.88,.58),light=vec3(.80,1.,.39);
    vec3 gold=vec3(1.,.74,.27);
    if(style>.5){
     ink=vec3(.29,.065,.024);body=vec3(1.,.34,.04);light=vec3(1.,.83,.23);
    }
    if(style>1.5){
     ink=vec3(.26,.014,.12);body=vec3(1.,.09,.31);light=vec3(1.,.55,.75);
     gold=style>2.5?vec3(.27,1.,.82):vec3(1.,.71,.36);
    }
    // Premultiplied ink masks bright ground. Keep highlights rich so cuts don't clip to flat white.
    float pigment=clamp(wash*(.81+bristle)+bevel*.95+foil*.64+spill*.72,0.,1.);
    vec3 rgb=ink*pigment+body*(wash*(.54+bristle*.85)+halo*.32+sparks*.30+spill*.58+trace*.44);
    rgb=mix(rgb,ink*.68,split*.86);
    rgb+=light*(.38*bevel+.28*halo+.32*hair)+vec3(.92,.91,.80)*cut*.74;
    rgb+=gold*(foil*.78+silk*(.42+wide.b*.7)+.18*exp(-abs(thread)*35.));
    if(style>2.5){
     float band=y-pressure*(.77+.21*sin(8.*t+u*4.));
     rgb+=vec3(.14,.84,.60)*line(band,.085*pressure,aa);
     rgb+=vec3(.92,.58,.12)*line(rift,.068*pressure,aa);
    }
    float strength=fade*(.58+.36*t);
    gl_FragColor=vec4(rgb*strength,pigment*fade);
   }`
 })
 return r3vMakeBatch(8192,false,5.5,mat)
}

// Ink flecks turn into gold sparks as they peel off the edge. Each has
// a stable launch point so the same stroke can also be played in reverse.
function r3vFlecks(f,u,from,span,r,palette){
 const n=r3vQm<.6?6:16,sign=Math.sign(span),silk=palette>=r3vSilk
 for(let i=0;i<n;i++){
  const seed=r3vH(i,1),t=.08+.90*r3vH(i,2),age=u*(1.06-.52*t)
  const a=from+span*t+sign*age*(.1+seed*.47)
  const c=Math.cos(a),s=Math.sin(a),d=r+(r3vH(i,5)-.35)*(24+age*64)
  const x=f.x+c*d,z=f.y+s*d,y=20+17*(1-t)+age*(seed*42-10)
  const long=(2.6+seed*seed*10)*sign,short=(silk?1.7:1.15)*(.42+seed)
  const alpha=Math.min(1,(1-u)*2)*Math.min(1,Math.abs(span)*.9)*(.28+seed*.42)
  r3vC(i%3===0?(silk?'#e86488':'#091d22'):i%3===1?'#e8a83e':'#f0e49e')
  r3vQ(i%3===0?r3vS:r3vA,x+s*long,y-1,z-c*long,0,
   x+c*short,y+short,z+s*short,alpha,x-c*short,y-short,z-s*short,alpha,
   x-s*long*.45,y+1,z+c*long*.45,alpha*.5)
 }
}
// The extra attribute on a cut encodes the local brush coordinates in
// place of vertex colour. The caller reserves all six vertices at once.
function r3vBrushPoint(B,x,y,z,t,offset,u,palette){
 const i=B.n++,p=i*3,q=i*4
 B.pos[p]=x;B.pos[p+1]=y;B.pos[p+2]=z
 B.col[q]=t;B.col[q+1]=offset;B.col[q+2]=u;B.col[q+3]=palette
}
function r3vCut(f,k,from,to,r,width,palette){
 const B=r3vCuts,u=1-k,span=to-from
 if(!B||!k||Math.abs(span)<.02)return
 const n=Math.max(10,Math.ceil(Math.abs(span)*(9+9*r3vQm)))
 if(B.n+6*n>B.max)return
 // A fast release followed by a slower curl back towards the tip.
 from+=span*u*u*u*.8
 const radius=r*(.94+.06*Math.min(1,u*3))
 let ox,oz,ix,iz,h
 for(let i=0;i<=n;i++){
  const t=i/n,a=from+(to-from)*t,c=Math.cos(a),s=Math.sin(a)
  const d=radius*(1-.09*(1-t)*(1-t)+.022*Math.sin(t*5+u*4))
  const y=17+21*(1-t)+7*Math.sin(t*4+u*3)
  const outside=d+.48*width,inside=d-1.49*width
  const x=f.x+c*outside,z=f.y+s*outside,bx=f.x+c*inside,bz=f.y+s*inside
  if(i){
   const prev=(i-1)/n
   r3vBrushPoint(B,ox,h,oz,prev,-.48,u,palette)
   r3vBrushPoint(B,ix,h-9,iz,prev,1.49,u,palette)
   r3vBrushPoint(B,x,y,z,t,-.48,u,palette)
   r3vBrushPoint(B,ix,h-9,iz,prev,1.49,u,palette)
   r3vBrushPoint(B,bx,y-9,bz,t,1.49,u,palette)
   r3vBrushPoint(B,x,y,z,t,-.48,u,palette)
  }
  ox=x;oz=z;ix=bx;iz=bz;h=y
 }
 r3vFlecks(f,u,from,to-from,radius,palette)
 // A crisp, restrained glint rides the leading edge.
 const a=to-(to-from)*.065,x=f.x+Math.cos(a)*radius,z=f.y+Math.sin(a)*radius
 const flash=Math.min(1,k*2)*Math.min(1,Math.abs(span))*(.42+.58*Math.sin(Math.PI*Math.min(1,u*1.5)))
 r3vC(palette===r3vJade?'#8ce052':palette===r3vSun?'#e69e22':'#e86688')
 r3vGlowBill(r3vA,x,h,z,18,.18*flash)
 if(palette===r3vJade)r3vFlash(x,h+12,z,'#9ce06c',.55*flash)
 r3vC('#f2e8b8')
 r3vGlowBill(r3vA,x,h,z,5.5,.48*flash)
 for(let j=0;j<4;j++){
  const b=a+.33+Math.PI*j*.5,len=(j%2?15:9)*flash,c=Math.cos(b),s=Math.sin(b)
  const dx=c*r3vRx+s*r3vUx,dy=c*r3vRy+s*r3vUy,dz=c*r3vRz+s*r3vUz
  r3vLine(r3vA,x,h,z,x+dx*len,h+dy*len,z+dz*len,2.0,2,false,.62*flash,.06*flash)
 }
}
function r3vLash(f,k,u,aurora){
 const t=Math.min(1,u*2.2),from=f.a-f.spin*f.half,to=from+f.spin*2*f.half*t
 r3vCut(f,k,from,to,f.r*.92,aurora?46:35,aurora?r3vAurora:r3vSilk)
}
function r3vQuake(f,k,u,col,crack,n){
 const A=r3vA,r=f.r*(1-k*.6)
 r3vC(col);r3vGlowFlat(A,f.x,f.y,2,r,.3*k);r3vRing(A,f.x,f.y,3,r,9,k*.9)
 r3vWall(A,f.x,f.y,0,r,r*1.04,16*k,.32*k,0,r3vSeg(r))
 for(let i=0;i<n;i++){
  const b=f.seed+i*r3vTau/n,mid=b+Math.sin(i*3.1)*.15
  r3vPX[0]=f.x+Math.cos(b)*20;r3vPY[0]=2.2;r3vPZ[0]=f.y+Math.sin(b)*20
  r3vPX[1]=f.x+Math.cos(mid)*f.r*.5;r3vPY[1]=2.2;r3vPZ[1]=f.y+Math.sin(mid)*f.r*.5
  r3vPX[2]=f.x+Math.cos(b)*f.r*.85*(.5+.5*Math.min(1,u*3));r3vPY[2]=2.2;r3vPZ[2]=f.y+Math.sin(b)*f.r*.85*(.5+.5*Math.min(1,u*3))
  r3vC(crack);r3vStrip(r3vD,3,6,1,true,k*.9,k*.9)
  r3vC(col);r3vStrip(A,3,2.5,1,true,k*.7,k*.7)
 }
}
function r3vSpear(f,k,u,col,width){
 const A=r3vA,reach=f.r*Math.min(1,u*3+.25),ca=Math.cos(f.a),sa=Math.sin(f.a)
 const x0=f.x,z0=f.y,y=24
 r3vC(col);r3vLine(A,x0,y,z0,x0+ca*reach,y,z0+sa*reach,width*1.2,2,true,.6*k,.6*k)
 r3vLine(A,x0,y+6,z0,x0+ca*reach,y+6,z0+sa*reach,width*.8,2,false,.25*k,.25*k)
 r3vC('#f2fbff');r3vLine(A,x0,y,z0,x0+ca*(reach-14),y,z0+sa*(reach-14),5,1,true,k,k)
 const hx=x0+ca*(reach+12),hz=z0+sa*(reach+12),bx=x0+ca*(reach-14),bz=z0+sa*(reach-14)
 r3vT(A,hx,y,hz,k,bx-sa*8,y,bz+ca*8,k,bx+sa*8,y,bz-ca*8,k)
 r3vC(col);r3vGlowBill(A,hx,y,hz,30,.7*k)
 r3vFlash(hx,40,hz,col,k*1.4)
}
function r3vBoltFx(f,k,glow,core,w,segs,heavy){
 const A=r3vA,sd=(f.seed||0)+Math.floor(time*26)*.37
 r3vBolt(A,f.x+24,400,f.y,f.x,1,f.y,segs,24,sd,w*1.05,k,heavy?3:1,core,glow)
 r3vC(glow);r3vGlowFlat(A,f.x,f.y,2,50,.7*k);r3vGlowBill(A,f.x,16,f.y,48,.55*k)
 r3vC(core);r3vRing(A,f.x,f.y,3,38*(1.3-k*.6),4,k*.8)
 r3vC(glow);r3vWall(A,f.x,f.y,0,34,40,30*k,.4*k,0,14)
 r3vFlash(f.x,70,f.y,glow,k*(heavy?2.6:2))
}
// Raised ornaments use the same three batches as all the other effects.
// Four tapered rays share a point of light facing the camera.
function r3vSpark(x,y,z,r,a){
 const dx=r3vRx*r,dz=r3vRz*r,dy=r3vRy*r
 const ux=r3vUx*r,uy=r3vUy*r,uz=r3vUz*r
 for(let i=-1;i<=1;i+=2){
  r3vT(r3vA,x+ux*.15,y+uy*.15,z+uz*.15,a,x-ux*.15,y-uy*.15,z-uz*.15,a,x+i*dx,y+i*dy,z+i*dz,0)
  r3vT(r3vA,x+dx*.12,y+dy*.12,z+dz*.12,a,x-dx*.12,y-dy*.12,z-dz*.12,a,x+i*ux*1.4,y+i*uy*1.4,z+i*uz*1.4,0)
 }
}
// Solar Wheel. Each gilt spoke curls into a tapered tongue of fire. A second
// set of short, counter-rotating tips surrounds the central sun.
function r3vWheel(f,k,u){
 const A=r3vA,x=f.x,z=f.y,r=f.r*(.8+.25*u),a=Math.min(1,k*1.7)
 const rot=f.spin+u*(4.5-1.7*u),n=r3vQm<.6?6:11
 r3vC('#e85012');r3vGlowFlat(A,x,z,2,r,.16*k)
 r3vC('#7c220c');r3vArc(r3vS,x,z,3,r*.91,0,r3vTau,r*.11,5,.72*a,.72*a,56)
 r3vC('#e87016');r3vWall(A,x,z,5,r*.94,r,38*k,.48*a,0,56)
 r3vC('#f0d478');r3vArc(A,x,z,6,r*.95,0,r3vTau,3.2,2,.68*a,.68*a,64)
 r3vC('#e88a24');r3vArc(A,x,z,4,r*.84,0,r3vTau,1.8,0,.62*a,.62*a,56)
 for(let i=0;i<8;i++){
  const b=rot+i*r3vTau/8
  for(let j=0;j<=n;j++){
   const t=j/n,d=r*(.23+.71*t),q=b+.9*t*t-.32*t
   r3vPX[j]=x+Math.cos(q)*d;r3vPY[j]=5+20*t*(1-t);r3vPZ[j]=z+Math.sin(q)*d
  }
  r3vC('#bf3009');r3vStrip(r3vS,n+1,.145*r,4,true,.12*a,.80*a)
  r3vC('#e86a10');r3vStrip(A,n+1,.09*r,4,true,.02*a,.58*a,false)
  r3vC('#f0d888');r3vStrip(A,n+1,2.6,4,true,.16*a,.65*a,false)
  // A crescent of flame folds back over each spoke, then scatters.
  for(let j=0;j<=n;j++){
   const t=j/n,d=r*(.91+.14*t),q=b+.6-.56*t
   r3vPX[j]=x+Math.cos(q)*d;r3vPY[j]=9+k*(40*t+9*Math.sin(6*t+4*u));r3vPZ[j]=z+Math.sin(q)*d
  }
  r3vC('#e8540e');r3vStrip(A,n+1,r*.10,4,true,.62*a,.24*a)
  r3vC('#f0c44a');r3vStrip(A,n+1,r*.032,2,true,.65*a,.40*a)
  r3vC('#f2e2a6');r3vSpark(r3vPX[0],r3vPY[0],r3vPZ[0],r*.062,.62*a)
  const q=i*r3vTau/8-u*1.6,c=Math.cos(q),s=Math.sin(q)
  r3vC('#ffbd34');r3vT(A,x+(c*.22-s*.05)*r,3,z+(s*.22+c*.05)*r,a,
    x+(c*.22+s*.05)*r,3,z+(s*.22-c*.05)*r,a,x+c*r*.51,7,z+s*r*.51,0)
 }
 r3vC('#fff39b');r3vRing(A,x,z,4,r*.23,3,a)
 r3vFlash(x,50,z,'#ff9a3c',k*2.2)
}
// Flowing Water. The four notes keep their original strike radii and timing.
// A blue trough, a foaming edge and a small spray travel around each crest.
function r3vQin(f,k,u){
 const A=r3vA,x=f.x,z=f.y,n=r3vQm<.6?32:64
 for(let i=0;i<4;i++){
  const t=(4*u-i)*.4
  if(t<0||t>=1)continue
  const r=f.r*(i+1)/4,phase=i*1.9-t*5,a=Math.min(1,(1-t)*1.55,k*9)
  const h=(10+20*(1-t))*Math.min(1,r/110)
  r3vC('#2c6ce0');r3vWall(A,x,z,2,r,r*.88,h,.30*a,0,n)
  r3vC('#70d4e8');r3vArc(A,x,z,3,r,0,r3vTau,1.8,0,a*.55,a*.55,n)
  for(let j=0;j<=n;j++){
   const b=j*r3vTau/n,w=Math.sin(4*b+phase),d=r-11+Math.min(7,r*.065)*w
   r3vPX[j]=x+Math.cos(b)*d;r3vPZ[j]=z+Math.sin(b)*d
   r3vPY[j]=8+h*(.53+.32*Math.cos(4*b+phase)+.15*Math.sin(8*b+phase*3))
  }
  r3vC('#102588');r3vStrip(r3vS,n+1,13,0,true,a*.82,a*.82)
  r3vC('#1c8ee0');r3vStrip(A,n+1,8.5,0,true,a*.52,a*.52,false)
  r3vC('#a8e4f5');r3vStrip(A,n+1,2.4,0,true,a*.68,a*.68,false)
  for(let j=0;j<4;j++){
   const b=(j*r3vTau-phase)/4,c=Math.cos(b),s=Math.sin(b)
   const px=x+c*(r-11),pz=z+s*(r-11),y=8+h*(.85+.15*Math.sin(phase))
   r3vC('#58bce8');r3vGlowBill(A,px,y,pz,13,.28*a)
   r3vC('#cceeff');r3vSpark(px,y,pz,8,.62*a)
   if(r3vQm<.6)continue
   for(let l=0;l<2;l++){
    const d=r-6+Math.sin(j+l)*11,angle=b-.12*(1+l),q=t*2.2+l*.35
    const spray=q-Math.floor(q),sx=x+d*Math.cos(angle),sz=z+d*Math.sin(angle)
    r3vSpark(sx,y+28*spray,sz,4.5,(1-spray)*.55*a)
   }
  }
 }
}
// Heaven's Chime. Eight jade petals fold open as the bell pulse expands.
// The pearl at each tip then drifts back to the caster with the gathered qi.
function r3vChime(f,k,u){
 const A=r3vA,r=f.r*(1-k*.85),x=f.x,z=f.y,a=Math.min(1,k*1.65)
 const n=r3vQm<.6?6:10
 r3vC('#f3be44');r3vGlowFlat(A,x,z,2,r,.15*k)
 r3vC('#1c6559');r3vArc(r3vS,x,z,3,r*.94,0,r3vTau,.11*r,3,a*.78,a*.78,56)
 r3vC('#ffd264');r3vArc(A,x,z,5,r,0,r3vTau,5,0,a,a,56)
 r3vWall(A,x,z,5,r,r*.96,42*k,.46*a,0,56)
 r3vC('#ffeda3');r3vArc(A,x,z,4,r*.87,0,r3vTau,1.8,0,a,a,56)
 for(let i=0;i<8;i++){
  const b=i*r3vTau/8+.73*u
  for(let side=-1;side<=1;side+=2){
   for(let j=0;j<=n;j++){
    const t=j/n,lobe=Math.sin(t*Math.PI),d=r*(.17+.72*t)
    const angle=b+side*lobe*(.53-.26*t)
    r3vPX[j]=x+d*Math.cos(angle);r3vPZ[j]=z+d*Math.sin(angle)
    r3vPY[j]=5+lobe*27*k+13*t
   }
   r3vC('#0a6753');r3vStrip(r3vS,n+1,r*.12,4,true,.62*a,.5*a)
   r3vC('#19bb92');r3vStrip(A,n+1,r*.09,4,true,.10*a,.56*a,false)
   r3vC('#aaffd5');r3vStrip(A,n+1,2.3,1,true,.27*a,a)
  }
  const d=r*.89*(1-Math.max(0,(u-.42)/.58)),px=x+d*Math.cos(b),pz=z+d*Math.sin(b)
  r3vC('#fff2a7');r3vSpark(px,18,pz,15,a)
  r3vGlowBill(A,px,18,pz,19,a*.55)
  const q=b+Math.PI/8,c=Math.cos(q),s=Math.sin(q)
  r3vC('#ffb74c');r3vQ(A,x+c*r*.83,12,z+s*r*.83,0,
   x+(c*.94-s*.04)*r,11,z+(s*.94+c*.04)*r,a,
   x+(c*.94+s*.04)*r,11,z+(s*.94-c*.04)*r,a,
   x+c*r*1.08,18,z+s*r*1.08,a*.55)
 }
 r3vFlash(x,50,z,'#ffda79',k*2)
}
// Azure Dragon Lunge. A pair of scaled streamers winds round the shaft and
// converges on the spearhead. The whiskers sweep backwards from the point.
function r3vAzure(f,k,u){
 const A=r3vA,reach=f.r*Math.min(1,u*3+.25),c=Math.cos(f.a),s=Math.sin(f.a)
 const a=Math.min(1,1.6*k),n=r3vQm<.6?14:26
 r3vSpear(f,k,u,'#085af6',28)
 for(let side=-1;side<=1;side+=2){
  for(let i=0;i<=n;i++){
   const t=i/n,b=13*t-10*u,w=side*Math.sin(t*Math.PI)*25
   const off=w*Math.sin(b)
   r3vPX[i]=f.x+c*reach*t-s*off;r3vPZ[i]=f.y+s*reach*t+c*off
   r3vPY[i]=24+w*.76*Math.cos(b)
   if(i%3===1){
    r3vC('#54d9ff')
    r3vT(A,r3vPX[i],r3vPY[i],r3vPZ[i],a,r3vPX[i]-c*12,r3vPY[i],r3vPZ[i]-s*12,a*.63,
     r3vPX[i]-c*25-s*w*.55,r3vPY[i]+7,r3vPZ[i]-s*25+c*w*.55,0)
   }
  }
  r3vC('#1242ad');r3vStrip(r3vS,n+1,14,4,false,a,a)
  r3vC('#18c6ff');r3vStrip(A,n+1,10,4,false,.18*a,a,false)
  r3vC('#cdfafa');r3vStrip(A,n+1,3,1,false,.54*a,a,false)
  for(let i=0;i<=9;i++){
   const t=i/9,w=side*(4+19*Math.sin(t*4)+19*t),d=reach*(1-.43*t)
   r3vPX[i]=f.x+c*d-s*w;r3vPZ[i]=f.y+s*d+c*w;r3vPY[i]=24+9*Math.sin(5*t+6*u)
  }
  r3vC('#ffcc5a');r3vStrip(A,10,4,2,true,a,0)
 }
 r3vC('#fff6d2');r3vSpark(f.x+c*reach,24,f.y+s*reach,22,a)
}
// Nine Heavens. Two charged filaments coil around the main lightning bolt.
// A fractured corona scatters nine outward shards at the point of impact.
function r3vHeavens(f,k,u){
 const x=f.x,z=f.y,A=r3vA,r=48*(1.2-k*.4),a=Math.min(1,k*1.7),seed=f.seed||0
 r3vC('#290867');r3vGlowFlat(r3vS,x,z,3,r*1.45,.98*a)
 r3vBoltFx(f,k,f.color||'#a283ff','#ffffff',4.2,8,true)
 if(r3vQm>=.6)for(let side=-1;side<=1;side+=2){
  for(let i=0;i<=18;i++){
   const t=i/18,b=t*14+seed-u*9,w=side*Math.sin(t*Math.PI)*(19+12*k)
   r3vPX[i]=x+t*24+w*Math.cos(b);r3vPZ[i]=z+w*Math.sin(b);r3vPY[i]=2+t*386
  }
  r3vC('#250c63');r3vStrip(r3vS,19,13,4,false,a,.66*a)
  r3vC(side>0?'#b84fff':'#5681ff');r3vStrip(A,19,9,4,false,a,.39*a,false)
  r3vC('#fff4ff');r3vStrip(A,19,2,1,false,a,.33*a,false)
 }
 for(let i=0;i<9;i++){
  const b=i*r3vTau/9+seed,c=Math.cos(b),s=Math.sin(b)
  const d=r*(.98+r3vH(i,seed)*.63),h=12+Math.sin(u*3)*r3vH(i,42)*51
  r3vC('#866aff');r3vT(A,x+(c*.61-s*.11)*r,4,z+(s*.61+c*.11)*r,a,
   x+(c*.61+s*.11)*r,4,z+(s*.61-c*.11)*r,a,x+c*d,h,z+s*d,.15*a)
  r3vC('#ffec99');r3vLine(A,x+c*r*.7,4,z+s*r*.7,x+c*d,h,z+s*d,2.7,2,false,a,.32*a)
  if(i%3===1)r3vSpark(x+c*d,h,z+s*d,8,a)
 }
}
// Stone lifted by the eruption travels outwards along a ballistic arc.
function r3vShale(f,u,pal){
 const n=r3vQm<.6?4:8
 for(let i=0;i<n;i++){
  const t=u*(1.1+.37*r3vH(i,6))
  if(t>=1)continue
  const b=i*r3vTau/n+f.x,d=f.r*(.23+.82*t)
  const h=4*t*(1-t)*f.r*(.57+.65*r3vH(i,8)),size=2+4*r3vH(i,0)
  const x=f.x+Math.cos(b)*d,z=f.y+Math.sin(b)*d
  r3vSpike(r3vD,x,z,h,size,size*1.5,pal[1],4,1-t*t,b+u*5)
  r3vSpike(r3vD,x,z,h,size,-size*.8,'#ffba45',4,1-t*t,b+u*5)
 }
}
// The five outcrops are independent effects. Fractures travel up the faces
// before the cliffs break into falling shale and sink back into the floor.
function r3vPeak(f,k,u){
 const pal=r3vStone[r3StageNo]||r3vStone[0],a=Math.min(1,k*4)
 const lift=Math.sin(Math.PI*Math.min(1,u*1.31)),r=f.r,x=f.x,z=f.y
 const S=r3vD,h=r*1.74*lift
 r3vShale(f,u,pal)
 r3vC('#ff6919');r3vWall(r3vA,x,z,2,r*.69,r*.35,h,.96*k,0,12)
 r3vC('#ffe581');r3vArc(r3vA,x,z,3,r*.63,0,r3vTau,4,0,a*k,a*k,12)
 r3vC(pal[0]);r3vArc(S,x,z,1.5,r*.50,0,r3vTau,r*.34,0,.39*a,.39*a,12)
 for(let i=-1;i<=1;i++){
  const px=x+i*.34*r,pz=z+Math.abs(i)*r*.12
  const size=r*(i===0?.40:.28),height=h*(1-i*i*.33+i*.09),tilt=.57+i*.29
  r3vSpike(S,px,pz,0,size,height,pal[i===0?2:1],5,a,tilt)
  if(height<5)continue
  r3vSpike(S,px,pz,height*.68,size*.32,height*.32,pal[3],5,a,tilt)
  const split=size*(.55+.16*Math.cos(i*2.7))
  r3vPX[0]=px+size*.25;r3vPY[0]=1;r3vPZ[0]=pz+size*.9
  r3vPX[1]=px-split*.3;r3vPY[1]=height*.35;r3vPZ[1]=pz+size*.62
  r3vPX[2]=px+split*.21;r3vPY[2]=height*.57;r3vPZ[2]=pz+size*.4
  r3vPX[3]=px;r3vPY[3]=height;r3vPZ[3]=pz
  r3vC('#e85717');r3vStrip(S,4,5,2,false,a,.44*a)
  r3vC('#fff998');r3vStrip(S,4,2.4,2,false,a,.86*a)
 }
 r3vC('#ff9338');r3vGlowFlat(r3vA,x,z,2,r,.38*a)
}
const r3vStone=[['#2b3a3a','#5e6a64','#8a8f86','#c9cfc0'],['#24100e','#5a3428','#7a4a38','#c9a28a'],['#1a1e3a','#4a5078','#6f7594','#b9c0e0']]
const r3vLooks={
 bell(f,k){
  const A=r3vA,r=f.r*(1-k*.85),s=r3vSeg(r)
  r3vC('#dffef4');r3vRing(A,f.x,f.y,3,r,5,k*.75);r3vC('#a7fbe0');r3vGlowFlat(A,f.x,f.y,2,r,.14*k)
  r3vWall(A,f.x,f.y,0,r,r,26*k,.4*k,0,s)
  r3vC('#effff8');r3vArc(A,f.x,f.y,4,r*.9,0,r3vTau,1.6,0,k,k,s)
 },
 chime:r3vChime,
 tribulation(f,k){
  const A=r3vA,r=f.r*(1-k*.8),s=r3vSeg(r)
  r3vC('#8d6bff');r3vGlowFlat(A,f.x,f.y,2,r,.25*k)
  r3vC('#c3a6ff');r3vRing(A,f.x,f.y,3,r,7,k);r3vWall(A,f.x,f.y,0,r,r,44*k,.45*k,0,s)
  r3vC('#ffe9a0');r3vRing(A,f.x,f.y,4,r*.9,2.4,k)
  const sd=Math.floor(time*20)
  for(let i=0;i<10;i++){
   const b=i*r3vTau/10+time*.5,b2=b+.35
   r3vBolt(A,f.x+Math.cos(b)*r,10,f.y+Math.sin(b)*r,f.x+Math.cos(b2)*r,34,f.y+Math.sin(b2)*r,4,9,i+sd*.1,3.2,k,0,'#efe6ff','#8d6bff')
  }
  r3vFlash(f.x,60,f.y,'#a98bff',k*2.5)
 },
 sweep(f,k,u){
  const r=f.r,lead=f.spin+u*r3vTau*1.1
  r3vCut(f,k,lead-2.4,lead,r*.88,f.stun?48:37,r3vSun)
  const ca=Math.cos(lead),sa=Math.sin(lead)
  r3vC('#8a5a2b');r3vLine(r3vD,f.x,22,f.y,f.x+ca*r,22,f.y+sa*r,5,0,true,k,k)
 },
 wheel:r3vWheel,
 ribbon(f,k,u){r3vLash(f,k,u,false)},
 aurora(f,k,u){r3vLash(f,k,u,true)},
 stomp(f,k,u){r3vQuake(f,k,u,'#d9a066','#2c2218',8)},
 collapse(f,k,u){
  r3vQuake(f,k,u,'#ffcf6a','#3a2a10',10)
  const r=f.r*(1-k*.6)
  r3vC('#ff761e');r3vWall(r3vA,f.x,f.y,0,r*.96,r*.81,56*k,.76*k,0,44)
  for(let i=0;i<10;i++){
   const b=f.seed+i*r3vTau/10
   for(let j=0;j<7;j++){
    const d=f.r*(.13+j*.13),q=b+(r3vH(i*7+j,9)-.5)*.23
    r3vPX[j]=f.x+d*Math.cos(q);r3vPY[j]=3;r3vPZ[j]=f.y+d*Math.sin(q)
   }
   r3vC('#501905');r3vStrip(r3vD,7,10,4,true,k,k)
   r3vC('#ff7923');r3vStrip(r3vD,7,6,4,true,k,k)
   r3vC('#fffcb6');r3vStrip(r3vD,7,2.6,4,true,k,k)
  }
 },
 after(f,k){
  const r=f.r*(1-k*.3)
  r3vC('#d9a066');r3vRing(r3vA,f.x,f.y,3,r,5,k*.8)
  r3vC('#fff1d0');r3vRing(r3vA,f.x,f.y,4,r-6,1.8,k*.8)
 },
 peak:r3vPeak,
 thrust(f,k,u){r3vSpear(f,k,u,'#7fd4ff',26)},
 azure:r3vAzure,
 crescent(f,k,u){
  const r=f.r*(1.1-k*.2),a=f.spin+u*r3vTau
  r3vC('#ffd36b');r3vGlowFlat(r3vA,f.x,f.y,2,r,.2*k)
  r3vCut(f,k,a-2.6,a,r,51,r3vSun)
 },
 split(f,k){
  const A=r3vA,ca=Math.cos(f.a),sa=Math.sin(f.a),x1=f.x+ca*f.r,z1=f.y+sa*f.r
  r3vC('#ffd36b');r3vLine(A,f.x,3,f.y,x1,3,z1,40*k,1,true,.3*k,.3*k)
  r3vQ(A,f.x,0,f.y,.4*k,x1,0,z1,.4*k,f.x,70*k,f.y,0,x1,70*k,z1,0)
  r3vC('#fffbe0');r3vLine(A,f.x,26,f.y,x1,26,z1,5*k+1.5,1,true,k,k)
  r3vFlash(f.x+ca*f.r*.5,40,f.y+sa*f.r*.5,'#ffd36b',k*2)
 },
 bolt(f,k){r3vBoltFx(f,k,'#b48cff','#ffffff',3,7,false)},
 heavens:r3vHeavens,
 chain(f,k){
  const sd=f.x+Math.floor(time*28)*.41
  const dl=Math.hypot(f.x2-f.x,f.y2-f.y),jt=Math.max(5,Math.min(16,dl*.1))
  r3vBolt(r3vA,f.x,28,f.y,f.x2,28,f.y2,dl>140?7:5,jt,sd,3.4,k,dl>90?1:0,'#ffffff',f.color||'#9fd0ff')
  r3vC(f.color||'#9fd0ff');r3vGlowBill(r3vA,f.x2,28,f.y2,28,.55*k);r3vGlowBill(r3vA,f.x,28,f.y,18,.4*k)
  r3vC('#ffffff');r3vGlowBill(r3vA,f.x2,28,f.y2,10,.8*k)
  r3vFlash(f.x2,40,f.y2,f.color||'#9fd0ff',k*1.2)
 },
 leap(f,k){
  const A=r3vA,n=14
  for(let i=0;i<n;i++){
   const t=i/(n-1);r3vPX[i]=f.x+(f.x2-f.x)*t;r3vPZ[i]=f.y+(f.y2-f.y)*t;r3vPY[i]=14+4*t*(1-t)*70
  }
  r3vC('#7fe3ff');r3vStrip(A,n,9,1,false,.25*k,k)
  r3vC('#e8fbff');r3vStrip(A,n,3,1,false,.4*k,k)
  r3vGlowBill(A,f.x2,14,f.y2,30,.5*k)
 },
 boom(f,k){
  const A=r3vA,r=f.r*(1.1-k*.6),s=r3vSeg(r),col=f.color||'#ffe08a'
  r3vC(col);r3vGlowFlat(A,f.x,f.y,2,r,.55*k);r3vRing(A,f.x,f.y,3,r,5,k)
  r3vDome(A,f.x,f.y,r*.9,r*.55,.5*k,.04*k,5,Math.max(10,s>>1))
  r3vGlowBill(A,f.x,r*.22,f.y,r*.8,.6*k)
  r3vFlash(f.x,r*.4+10,f.y,col,k*1.8)
 },
 // Phoenix Bloom opens in two beats. A hot bud unfolds into five
 // curled petals, then the tips blow off as falling sparks.
 bloomBurst(f,k,u){
  const A=r3vA,r=f.r,open=1-k*k,rot=f.x*.1+open*.94
  const a=Math.min(1,1.6*k),col=f.color||'#ff692e',n=r3vQm<.6?5:8
  r3vC(col);r3vGlowFlat(A,f.x,f.y,2,r,.4*k)
  r3vC('#ffb339');r3vArc(A,f.x,f.y,3,r*(.26+.74*open),0,r3vTau,3,0,.67*k,.67*k,32)
  for(let i=0;i<5;i++){
   const b=rot+i*r3vTau/5
   for(let j=0;j<=n;j++){
    const t=j/n,d=r*(.07+t*(.21+.61*open)),q=b+.55*t*t
    r3vPX[j]=f.x+Math.cos(q)*d;r3vPZ[j]=f.y+Math.sin(q)*d
    r3vPY[j]=4+r*(.21*Math.sin(Math.PI*t)*k+.42*t*t*open)
   }
   r3vC('#c21845');r3vStrip(r3vS,n+1,r*.32,4,true,.92*a,.73*a)
   r3vC(col);r3vStrip(A,n+1,r*.285,4,true,.97*a,.82*a,false)
   r3vC('#fff39a');r3vStrip(A,n+1,r*.068,4,true,.95*a,.48*a,false)
   if(r3vQm>.6){
    const d=r*(.28+.76*u)
    r3vSpark(f.x+Math.cos(b+.55)*d,7+42*u,f.y+Math.sin(b+.55)*d,11,a)
   }
  }
  r3vC('#fff5c6');r3vGlowBill(A,f.x,13,f.y,r*.34,k)
  r3vFlash(f.x,30,f.y,col,k*1.8)
 },
 splash(f,k,u){
  const r=f.r*(1.2-k*.7),A=r3vA;r3vC(f.color||'#ff9b5e')
  for(let i=0;i<10;i++){
   const b=i*r3vTau/10+f.x,hh=4+16*Math.sin(Math.PI*u)*(.6+.4*r3vH(i,f.x))
   r3vGlowBill(A,f.x+Math.cos(b)*r,hh,f.y+Math.sin(b)*r*.9,6,.95*k,.35*k)
  }
  r3vGlowFlat(A,f.x,f.y,2,r,.25*k)
 },
 meteor(f,k,u){
  const A=r3vA,r=f.r*(1.1-k*.5),s=r3vSeg(r)
  r3vC('#ff7a2a');r3vGlowFlat(A,f.x,f.y,2,r,.65*k)
  r3vC('#ffd36b');r3vRing(A,f.x,f.y,3,r,7,k)
  r3vC('#ff7a2a');r3vDome(A,f.x,f.y,r*.85,r*.6,.55*k,.05*k,5,Math.max(10,s>>1))
  r3vC('#ffb040');r3vGlowBill(A,f.x,r*.3,f.y,r*.9,.8*k)
  r3vC('#ffe9a0');r3vGlowBill(A,f.x,r*.3,f.y,r*.35,.9*k)
  for(let i=0;i<6;i++){
   const b=i*r3vTau/6+f.y,ca=Math.cos(b),sa=Math.sin(b)
   r3vPX[0]=f.x+ca*r*.3;r3vPY[0]=2.2;r3vPZ[0]=f.y+sa*r*.3
   r3vPX[1]=f.x+ca*r*.55+sa*5;r3vPY[1]=2.2;r3vPZ[1]=f.y+sa*r*.55-ca*5
   r3vPX[2]=f.x+ca*r*.85;r3vPY[2]=2.2;r3vPZ[2]=f.y+sa*r*.85
   r3vC('#3a2316');r3vStrip(r3vD,3,6,1,true,k*.9,k*.9)
   r3vC('#ff8a3a');r3vStrip(A,3,2.2,1,true,k*.8,k*.8)
  }
  r3vFlash(f.x,r*.5,f.y,'#ff8a3a',k*2.6)
 },
 pillarFall(f,k,u){
  const A=r3vA
  r3vC('#ffe9a0');r3vRing(A,f.x,f.y,3,f.r*(.4+.6*u),3,.8)
  r3vWall(A,f.x,f.y,0,4.5,4.5,720,.55,.1,8)
 },
 pillar(f,k){
  const A=r3vA,w=f.r*.7*k,s=r3vSeg(f.r)
  r3vC('#ffd36b');r3vWall(A,f.x,f.y,0,w*.4,w*.3,560,.5*k,0,16)
  r3vC('#fff6d8');r3vWall(A,f.x,f.y,0,w*.16,w*.12,560,.7*k,0,10)
  r3vC('#ffcf4a');r3vGlowFlat(A,f.x,f.y,2,f.r*1.2,.6*k);r3vGlowBill(A,f.x,18,f.y,f.r*.9,.55*k)
  r3vC('#fff1a8');r3vRing(A,f.x,f.y,3,f.r*(1.2-k*.4),5,k)
  r3vWall(A,f.x,f.y,0,f.r*(1.2-k*.4),f.r*.7,60*k,.4*k,0,s)
  r3vFlash(f.x,60,f.y,'#ffd36b',k*2.4)
 },
 eclipse(f,k,u){
  const A=r3vA,S=r3vD,r=f.r,hy=64
  r3vC('#9a6bff');r3vGlowBill(A,f.x,hy,f.y,r*1.5,.55*k)
  r3vC('#07040d');r3vFan(S,f.x,hy,f.y,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,r*.55,k,k,20)
  for(let i=0;i<24;i++){
   const b=i/23*r3vTau,ca=Math.cos(b)*r*.6,sa=Math.sin(b)*r*.6
   r3vPX[i]=f.x+r3vRx*ca+r3vUx*sa;r3vPY[i]=hy+r3vRy*ca+r3vUy*sa;r3vPZ[i]=f.y+r3vRz*ca+r3vUz*sa
  }
  r3vC('#cbb2ff');r3vStrip(A,24,3,0,false,k,k)
  r3vC('#efe6ff');r3vArc(A,f.x,f.y,4,r,-.9+u*1.2,.9+u*1.2,4,0,k,k,16)
  r3vLine(A,f.x-r*.8,4,f.y-r*.8*u,f.x+r*.8,4,f.y+r*.8*u,4,1,true,k,k)
  r3vC('#9a6bff');r3vWall(A,f.x,f.y,0,5,3,hy,.0,.5*k,6)
  r3vFlash(f.x,hy,f.y,'#9a6bff',k*2.5)
 },
 goldbell(f,k){
  const A=r3vA
  r3vC('#f7c948');r3vArc(A,f.x,f.y,22,40,f.a-.7,f.a+.7,6,10,.5*k,k,12)
  r3vC('#fff3b0');r3vArc(A,f.x,f.y,26,40,f.a-.7,f.a+.7,1.8,4,.5*k,k,12)
 }
}

// Wave 7: broadsword cleave, nine-ring roar, guqin ring song.
r3vLooks.cleave=function(f,k,u){
 const t=Math.min(1,u*3),from=f.a-f.half,to=from+2*f.half*t
 if(to-from<.03)return
 r3vCut(f,k,from,to,f.r*.95,f.r*.44,r3vJade)
}
r3vLooks.roar=function(f,k,u){
 const A=r3vA,r=f.r*(1.05-k*.45)
 r3vC('#9ec252');r3vGlowFlat(A,f.x,f.y,2,r,.12*k)
 r3vC('#c4d89a');r3vRing(A,f.x,f.y,3,r,5.5,k*.62)
 r3vC('#6f8f2f');r3vRing(A,f.x,f.y,4,r*.86,2.2,k*.58)
 r3vWall(A,f.x,f.y,0,r,r,18*k,.22*k,0,r3vSeg(r))
 r3vC('#d4d0ba')
 for(let i=0;i<9;i++){
  const b=i*r3vTau/9+u*3,x=f.x+Math.cos(b)*r*.7,z=f.y+Math.sin(b)*r*.7
  r3vRing(A,x,z,12,5.5,1.8,k*.7)
 }
 r3vFlash(f.x,50,f.y,'#9ec252',k*1.1)
}
r3vLooks.qinring=r3vQin

// ---- layer ----
function r3vMakeBatch(max,additive,order,material){
 const geo=new THREE.BufferGeometry(),pos=new Float32Array(max*3),col=new Float32Array(max*4)
 const pa=new THREE.BufferAttribute(pos,3),ca=new THREE.BufferAttribute(col,4)
 pa.setUsage(THREE.DynamicDrawUsage);ca.setUsage(THREE.DynamicDrawUsage)
 geo.setAttribute('position',pa);geo.setAttribute('color',ca)
 geo.setDrawRange(0,0)
 const mat=material||new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
  blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,fog:false,toneMapped:false})
 const mesh=new THREE.Mesh(geo,mat)
 mesh.frustumCulled=false;mesh.renderOrder=order;mesh.visible=false
 r3Root.add(mesh)
 return {geo,pos,col,pa,ca,mesh,n:0,max}
}
function r3vFinish(B){
 B.geo.setDrawRange(0,B.n)
 B.pa.updateRange.offset=0;B.pa.updateRange.count=B.n*3;B.pa.needsUpdate=true
 B.ca.updateRange.offset=0;B.ca.updateRange.count=B.n*4;B.ca.needsUpdate=true
 B.mesh.visible=B.n>0
}
function r3vHideAll(){
 for(const l of r3vLit)l.intensity=0
 if(r3vCuts){r3vCuts.n=0;r3vCuts.mesh.visible=false}
 if(r3vA){r3vA.n=0;r3vA.mesh.visible=false}
 if(r3vD){r3vD.n=0;r3vD.mesh.visible=false}
 if(r3vS){r3vS.n=0;r3vS.mesh.visible=false}
}
r3Layer({
 name:'artfx',order:90,
 init(){
  r3vCuts=r3vMakeCuts()
  r3vA=r3vMakeBatch(r3vCap.add,true,6)
  r3vS=r3vMakeBatch(r3vCap.sol,false,5)
  r3vD=r3vMakeBatch(r3vCap.dark,false,8)
  for(let i=0;i<2;i++){
   const l=new THREE.PointLight(0xffffff,0,520,1.4)
   l.castShadow=false;r3Root.add(l);r3vLit.push(l)
  }
  // No render here: r3Prewarm (lobby warm-up / r3Begin) draws every hidden pool once, compiling and uploading them.
  r3vHideAll()
 },
 begin(){
  r3vQm=r3vDetail()
  r3vHideAll()
 },
 frame(dt,t){
  if(!r3vA)return
  r3vHideAll()
  if(typeof artRun==='undefined'||!artRun||!artRun.vfx||!p)return
  r3vQm=r3vDetail()
  r3Camera.updateMatrixWorld()
  const e=r3Camera.matrixWorld.elements
  r3vRx=e[0];r3vRy=e[1];r3vRz=e[2];r3vUx=e[4];r3vUy=e[5];r3vUz=e[6]
  r3vCx=r3Camera.position.x;r3vCy=r3Camera.position.y;r3vCz=r3Camera.position.z
  const list=artRun.vfx
  for(let i=0;i<list.length;i++){
   const f=list[i],fn=r3vLooks[f.look]
   if(!fn)continue
   if(f.follow){f.x=p.x;f.y=p.y}
   if(!artVisible(f.x,f.y,(f.r||0)+220))continue
   const k=Math.max(0,Math.min(1,f.life/f.max))
   try{fn(f,k,1-k)}catch(err){if(!r3vLooks.errs){r3vLooks.errs=1;console.error('r3v look '+f.look,err)}}
  }
  r3vFinish(r3vCuts);r3vFinish(r3vA);r3vFinish(r3vS);r3vFinish(r3vD)
 },
 end(){r3vHideAll()}
})
