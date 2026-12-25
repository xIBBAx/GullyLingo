import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// A small, original stage. Bake fixed props into vertex-coloured geometry to
// keep draw calls independent of the number of biscuit tins and windows.
export function street(host, onFrame){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'})
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.needsUpdate=true
 host.replaceChildren(renderer.domElement)
 const scene=new T.Scene()
 scene.background=new T.Color('#ffe6b1')
 scene.fog=new T.FogExp2('#ffe2ad',.036)
 const camera=new T.PerspectiveCamera(33,1,.08,70)
 const light=new T.DirectionalLight('#ffe0aa',2.45)
 light.position.set(-5,8,5);light.castShadow=true
 Object.assign(light.shadow.camera,{left:-5,right:5,top:5,bottom:-4,near:.2,far:24})
 light.shadow.mapSize.set(1536,1536);light.shadow.bias=-.00025;light.shadow.normalBias=.012
 const bounce=new T.DirectionalLight('#fff3d6',.84)
 bounce.position.set(1,2,6)
 scene.add(light,bounce,new T.HemisphereLight('#fff4dd','#e4b993',1.85))
 const ink=0x212b29,teal=0x146256,leaf=0x3d7955,deep=0x183e36,clay=0xc04a27,
   sun=0xe98a3e,oat=0xe9b97c,ivory=0xffedc4,milk=0xfff6da,walnut=0x774128,
   skin=0xbd683f,metal=0xbfc5af,tea=0xa64b24
 const vec=(...p)=>new T.Vector3(...p)
 let seed=71
 const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const group=(parent,x=0,y=0,z=0)=>{
  const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o
 }
 const set=group(scene),mats=new Map()
 function put(parent,geo,col,x,y,z){
  if(!mats.has(col))mats.set(col,new T.MeshStandardMaterial({color:col,roughness:col===metal?.38:.87,metalness:col===metal?.27:0}))
  const o=new T.Mesh(geo,mats.get(col));parent.add(o);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;return o
 }
 const box=(p,c,x,y,z,w,h,d,r=0)=>put(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)
 const tube=(p,c,x,y,z,r,h,r2=r,n=18)=>put(p,new T.CylinderGeometry(r,r2,h,n),c,x,y,z)
 const ball=(p,c,x,y,z,w,h=w,d=w)=>{const o=put(p,new T.SphereGeometry(1,18,12),c,x,y,z);o.scale.set(w,h,d);return o}
 const blob=(p,c,x,y,z,w,h,d)=>{const o=put(p,new T.DodecahedronGeometry(1,0),c,x,y,z);o.scale.set(w,h,d);o.rotation.y=random()*4;return o}
 const bar=(p,c,a,b,r,r2=r)=>{const A=vec(...a),B=vec(...b),m=A.clone().lerp(B,.5),o=tube(p,c,...m.toArray(),r,A.distanceTo(B),r2,10);o.quaternion.setFromUnitVectors(vec(0,1,0),B.sub(A).normalize());return o}
 const arc=(p,c,pts,r)=>put(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>vec(...v))),15,r,7,false),c,0,0,0)
 function bake(g){
  g.updateWorldMatrix(true,true)
  const inverse=g.matrixWorld.clone().invert(),geos=[]
  g.traverse(o=>{
   if(!o.isMesh)return
   const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
   geo.applyMatrix4(inverse.clone().multiply(o.matrixWorld))
   const n=geo.attributes.position.count,colors=new Float32Array(n*3)
   for(let j=0;j<n;j++)o.material.color.toArray(colors,j*3)
   geo.setAttribute('color',new T.BufferAttribute(colors,3))
   for(let key of Object.keys(geo.attributes))if(!['position','normal','color'].includes(key))geo.deleteAttribute(key)
   geos.push(geo);o.geometry.dispose()
  })
  const geo=mergeGeometries(geos);geos.forEach(v=>v.dispose())
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.82}))
  mesh.castShadow=true;mesh.receiveShadow=true;g.clear();g.add(mesh)
 }
 function board(p,x,y,z,w,h,bg,fg,words,sub='',rotation=0){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=Math.round(1024*h/w)
  const ctx=canvas.getContext('2d'),ch=canvas.height
  ctx.fillStyle=bg;ctx.fillRect(0,0,1024,ch)
  ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='700 '+Math.round(ch*(sub?.48:.65))+'px "Nirmala UI", Figtree, sans-serif'
  ctx.fillText(words,512,ch*(sub?.398:.55),937)
  if(sub){ctx.font='700 '+Math.round(ch*.205)+'px Figtree, Arial, sans-serif';ctx.fillText(sub,512,ch*.795,930)}
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}))
  p.add(o);o.position.set(x,y,z);o.rotation.y=rotation;return o
 }
 // A receding lane with shaded balconies, rain chajjas and timber windows.
 box(set,oat,0,-.09,-3,32,.16,30)
 for(let side of [-1,1]){
  for(let i=0;i<4;i++){
   const cx=side*(4.7+random()*.4)-1.4,cz=-2.8-i*3.7
   const h=5+random()*2.2,c=[0xf2c485,0xdb7852,0xe4a969,0xf1d5a9][(i+(side>0?1:0))%4]
   box(set,c,cx,h*.5,cz,3.7,h,3.65)
   box(set,teal,cx,1,cz+1.83,2.2,2,.08)
   for(let floor=1;floor<=2;floor++){
    let y=1.05+floor*1.97
    box(set,ivory,cx,y-.81,cz,4.06,.13,4.05)
    for(let j=-1;j<2;j++){
     const x=cx+j*1.12
     box(set,deep,x,y,cz+1.85,.73,1.22,.08)
     box(set,ivory,x,y+.63,cz+1.94,.85,.09,.28)
     for(const a of [-1,1])box(set,teal,x+a*.29,y,cz+1.93,.2,1.12,.07)
     box(set,deep,cx-side*1.87,y,cz+j*1.12,.07,1.23,.8)
    }
    for(let j=0;j<16;j++)box(set,walnut,cx-1.8+j*.24,y-.42,cz+2,.035,.66,.035)
    box(set,walnut,cx,y-.1,cz+2,3.8,.05,.05)
    box(set,walnut,cx-side*1.97,y-.1,cz,.05,.05,4)
    for(let j=0;j<12;j++)box(set,walnut,cx-side*1.97,y-.42,cz-1.85+j*.33,.03,.68,.03)
   }
  }
 }
 for(let i=0;i<7;i++)box(set,i%2?oat:ivory,-3+i*.8,2.8+random()*1.5,-15,.83,6,2)
 for(let i=0;i<22;i++)box(set,0xd69d64,-2.75,.009,2-i*.72,.41,.024,.68)
 for(let i=0;i<3;i++)arc(set,ink,[[-5,4.45+i*.2,-3-i*1.3],[-1.5,3.75+i*.18,-3-i*1.3],[4,5.3,-3-i*1.3]],.009)
 function tree(x,z,s){
  const t=group(set,x,0,z);t.scale.setScalar(s)
  tube(t,walnut,0,1.47,0,.086,3,.16,8)
  bar(t,walnut,[0,1.37,0],[.81,2.9,.06],.055,.13)
  for(let i=0;i<32;i++)blob(t,[deep,leaf,0x66874b,0x81974b][Math.floor(random()*4)],random()*2.6-1.1,2.85+random()*.95,random()*1.6-.8,.4+random()*.38,.35+random()*.3,.53)
 }
 tree(-2.65,-1.9,1.22);tree(-.49,-6.9,1.06);tree(3,-1.6,1.17)
 const auto=group(set,-1.85,0,-3.05);auto.rotation.y=.23
 box(auto,ink,0,.36,0,1.16,.4,1.75,.12)
 box(auto,ink,0,.88,-.39,1.25,1.29,.99,.16)
 box(auto,0xffae28,0,1.42,.02,1.28,.28,1.83,.12)
 box(auto,0x31504b,0,1.05,.56,1.08,.62,.33,.06).rotation.x=-.19
 box(auto,0xffad28,0,.66,.78,1.15,.42,.4,.10)
 for(const i of [-1,1]){
  box(auto,ink,i*.53,1.014,.73,.036,.75,.06).rotation.x=-.2
  ball(auto,ivory,.38*i,.56,1,.09,.09,.05)
  tube(auto,ink,i*.5,.23,-.53,.225,.135).rotation.z=Math.PI/2
 }
 tube(auto,ink,0,.23,.88,.24,.14).rotation.z=Math.PI/2
 box(auto,sun,0,.44,.95,.32,.11,.33,.035)
 // Shop enclosure, awning and hand-painted signs.
 const shop=group(scene,.3,0,0)
 box(shop,teal,.26,1.27,-.94,3.32,2.52,.16)
 box(shop,deep,.22,1.62,-.82,2.99,1.68,.06)
 for(let y of [.99,1.53,2.04]){
  box(shop,walnut,.2,y,-.71,3.17,.065,.46)
  for(let i=0;i<9;i++){
   if(random()<.25) continue
   const x=-1.03+i*.31,h=.18+random()*.18
   tube(shop,[metal,ivory,clay,oat][i%4],x,y+h/2+.03,-.71,.112,h)
   tube(shop,i%2?ink:clay,x,y+h+.05,-.71,.116,.05)
   tube(shop,i%2?oat:teal,x,y+h/2+.02,-.71,.114,h*.36)
  }
 }
 for(const x of [-1.4,1.93]){
  box(shop,teal,x,1.31,.5,.074,2.62,.074)

 }
 box(shop,deep,.26,2.68,-.1,3.79,.09,2.11)
 for(let i=0;i<15;i++){
  const col=i%2?ivory:clay,x=-1.5+i*.25
  box(shop,col,x,2.805,-.08,.252,.048,2.33).rotation.x=.125
  box(shop,col,x,2.59,1.063,.251,.18,.035)
  tube(shop,col,x,2.50,1.064,.125,.036,.125,16).rotation.x=Math.PI/2
 }
 box(shop,clay,.26,3.19,-.48,2.38,.72,.09,.035)
 board(scene,.56,3.2,-.424,2.29,.64,'#af3b18','#fff1cc','मोहन चाय','M O H A N   C H A I')
 box(shop,walnut,1.192,1.85,-.4,.7,.84,.08)
 board(scene,1.492,1.85,-.355,.635,.774,'#f6dfae','#9f3619','चाय','₹ 10')
 box(shop,teal,.26,.477,.49,3.48,.95,.69,.04)
 for(let i=0;i<16;i++)box(shop,i%2?teal:0x165a4d,-1.35+i*.214,.473,.847,.204,.84,.035)
 box(shop,walnut,.26,.966,.52,3.66,.13,.98,.032)
 box(shop,oat,.26,1.041,.514,3.65,.038,.97)
 box(shop,clay,.27,.53,.885,1.99,.54,.026)
 board(scene,.57,.53,.904,1.96,.52,'#f4cf89','#903817','कटिंग चाय  ₹१०')
 for(let i of [-1,1])for(let j=0;j<3;j++)box(shop,ivory,.26+i*(1.14+j*.16),.53,.879,.056,.19,.03).rotation.z=i*.4

 // Vendor, clay-like silhouette and a movable head with simple facial rig.
 const body=group(scene,.38,0,.036)
 box(body,ivory,0,1.22,0,.776,.97,.47,.22)
 box(body,clay,0,1.17,.199,.64,.62,.120,.07)
 for(const s of [-1,1]){
   box(body,clay,s*.218,1.495,.174,.084,.29,.038,.014).rotation.x=-.38
   bar(body,skin,[s*.451,1.398,.09],[s*.555,1.19,.28],.113,.12)
   bar(body,ivory,[s*.296,1.56,.018],[s*.473,1.342,.145],.152,.16)
   ball(body,ivory,s*.307,1.536,.015,.157,.176,.168)
   ball(body,skin,s*.555,1.19,.28,.115)
   bar(body,skin,[s*.555,1.19,.28],[s*.355,1.17,.55],.09,.113)
   ball(body,skin,s*.33,1.152,.584,.136,.093,.12)
   for(let j=0;j<3;j++)ball(body,skin,s*(.245+.065*j),1.127,.66,.039,.045,.076)
   box(body,milk,s*.117,1.614,.178,.124,.168,.066,.022).rotation.z=s*-.61
 }
 tube(body,skin,0,1.669,0,.134,.268)
 bake(body)
 const head=group(scene,.38,1.953,.066)
 ball(head,skin,0,0,.02,.325,.363,.3)
 ball(head,skin,0,-.091,.04,.303,.269,.291)
 ball(head,ink,-.014,.179,-.034,.348,.26,.308)
 for(let i=0;i<8;i++){
   const a=i*.42
   ball(head,ink,.263*Math.cos(a),.255+.043*Math.sin(a*2),.15*Math.sin(a)+.042,.107,.103,.101)
 }
 ball(head,ink,-.074,.263,.179,.238,.115,.128).rotation.z=.14
 for(const s of [-1,1]){
  ball(head,skin,s*.316,-.017,0,.068,.089,.056)
  ball(head,0x9a472c,s*.338,-.019,.042,.035,.047,.02)
  ball(head,ink,s*.295,.09,-.014,.044,.128,.149)
  ball(head,ink,s*.067,-.112,.328,.102,.037,.046).rotation.z=-s*.225
 }
 ball(head,0xcb7247,0,-.044,.343,.061,.055,.071)
 bake(head)
 const brows=[]
 for(const s of [-1,1]){
  const brow=group(head,s*.123,.085,.29)
  ball(brow,ink,0,0,0,.083,.024,.026)
  brow.rotation.z=-.08*s
  brows.push({g:brow,s})
 }
 const eyes=[]
 for(const s of [-1,1]){
  let eye=group(head,s*.119,.012,.300)
  ball(eye,ink,0,0,0,.031,.047,.025)
  ball(eye,milk,.006,.011,.024,.009,.01,.004)
  bake(eye);eyes.push(eye)
 }
 const mouth=group(head,0,-.172,.306)
 ball(mouth,0x63281c,0,0,0,.051,.011,.018)
 arc(head,0x63281c,[[-.068,-.155,.293],[0,-.179,.3],[.068,-.155,.293]],.009)
 // Steel kettle, stove, jars, stacked cutting glasses and the served chai.
 const kettle=group(set,-.56,1.068,.52)
 tube(kettle,deep,0,.045,0,.28,.09,.30)
 tube(kettle,ink,0,.109,0,.245,.052)
 ball(kettle,metal,0,.291,0,.247,.192,.247)
 tube(kettle,metal,0,.42,0,.159,.10,.192)
 tube(kettle,ink,0,.47,0,.17,.024)
 ball(kettle,metal,0,.49,0,.167,.037,.167)
 ball(kettle,ink,0,.55,0,.05)
 arc(kettle,ink,[[.178,.384,0],[.198,.664,0],[0,.745,0],[-.197,.665,0],[-.183,.396,0]],.026)
 bar(kettle,metal,[-.14,.24,.05],[-.34,.385,.064],.055,.105)
 bar(kettle,metal,[-.34,.38,.064],[-.413,.531,.064],.04,.064)
 tube(kettle,ink,-.417,.528,.064,.04,.023)
 for(let i=0;i<3;i++){
  const x=1.18+i*.339,h=[.43,.565,.33][i]
  tube(set,metal,x,1.066+h/2,.445,.151,h)
  tube(set,clay,x,1.079+h,.445,.155,.067)
  tube(set,i===1?teal:ivory,x,1.06+h/2,.445,.152,h*.47)
  if(i===1)board(scene,x,1.06+h/2,.608,.21,.141,'#165b4b','#f7dfb5','चाय')
 }
 function glass(g,x,z,full=false){
   tube(g,metal,x,.104,z,.086,.19,.057,10)
   tube(g,milk,x,.2,z,.091,.018,.088,14)
   tube(g,full?tea:deep,x,.212,z,.078,.012)
   tube(g,deep,x,.01,z,.065,.019)
   if(full)tube(g,tea,x,.109,z,.082,.112,.064,10)
 }
 const tray=group(shop,.10,1.061,0)
 for(let i=0;i<3;i++)glass(tray,.675+i*.184, .82)
 const saucer=group(scene,.4,1.063,.831)
 tube(saucer,ivory,0,.01,0,.181,.028,.15)
 const cup=group(saucer,0,.024,0);glass(cup,0,0,true)
 const pot=group(set,-1.07,1.066,.335)
 tube(pot,clay,0,.103,0,.14,.201,.104)
 tube(pot,walnut,0,.209,0,.124,.022)
 for(let i=0;i<12;i++)blob(pot, i%2?leaf:teal,Math.sin(i*3)*.11,.233+random()*.16,Math.cos(i*3)*.08,.079,.112,.056)
 // Strings of marigolds (pivoted at awning for gentle breeze sway) and pendant lamps.
 const garlands=[]
 for(let x of [-1.046,2.12]){
   const g=group(scene,x,2.48,.948)
   for(let j=0;j<9;j++){
     const y=-.04-j*.063
     blob(g,j%3?sun:clay,0,y,0,.047,.056,.043)
   }
   blob(g,leaf,0,-.62,-.002,.053,.105,.04)
   bake(g)
   garlands.push(g)
 }
 for(let x of [-.609,1.079]){
   tube(set,ink,x,2.493,.39,.009,.384)
   tube(set,teal,x,2.331,.39,.079,.122,.143)
   ball(set,milk,x,2.249,.39,.056,.072,.056)
 }
 bake(shop);bake(set);bake(cup)

 // Lightweight rising steam puffs from the kettle spout and served cutting chai glass
 const steamGeo=new T.SphereGeometry(.052,8,6)
 const steamPuffs=[]
 for(let i=0;i<10;i++){
   const isCup=i>=6
   const mat=new T.MeshBasicMaterial({color:0xfff9ec,transparent:true,opacity:0,depthWrite:false})
   const mesh=new T.Mesh(steamGeo,mat)
   scene.add(mesh)
   steamPuffs.push({mesh,mat,isCup,offset:(i%6)/(isCup?4:6),drift:((i%3)-1)*.032})
 }

 // Glass becomes visible after the sugar choice and slides forward across the counter.
 let servings=0, talking=false, listening=false, nod=0, confused=0, camFocus=0, cupSlide=0
 cup.visible=false
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 let on=true, dirty=true
 const baseCam=new T.Vector3(-1.44,2.28,6.5), baseLook=new T.Vector3(.32,1.71,0)
 const curLook=new T.Vector3()
 const resize=()=>{
   let w=host.clientWidth,h=host.clientHeight
   if(!w||!h)return
   camera.aspect=w/h
   const dist=Math.max(6.50,5.55/camera.aspect)
   baseCam.set(-1.44,2.28,dist)
   baseLook.set(camera.aspect<1.25?.32:-.07,1.71,0)
   camera.position.copy(baseCam)
   camera.lookAt(baseLook);camera.updateProjectionMatrix()
   renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.55,Math.sqrt(1750000/(w*h))))
   renderer.setSize(w,h,false);dirty=true;render(performance.now())
 }
 const ro=new ResizeObserver(resize);ro.observe(host);resize()
 const io=new IntersectionObserver(([e])=>{on=e.isIntersecting;dirty=true});io.observe(host)
 function render(ms){
   if(!on||document.hidden)return
   const t=ms/1000,animate=!reduce.matches
   if(!animate&&!dirty)return

   // Subtle Mohan idle breathing + periodic natural eye blink
   const breathe=animate?Math.sin(t*1.65):0
   body.position.y=breathe*.007
   head.position.y=1.953+breathe*.01
   const blink=animate&&t%4.6<.12
   for(let eye of eyes)eye.scale.y=blink?.09:1

   // Approving nod on pass, confused tilt & eyebrow raise on wrong order
   const nodAmt=animate&&nod>ms?Math.sin((nod-ms)*.008)*.13:0
   const confFrac=animate&&confused>ms?Math.sin(((confused-ms)/1250)*Math.PI):0
   head.rotation.x=nodAmt
   head.rotation.y=-.10+confFrac*.09
   head.rotation.z=confFrac*.11
   for(const {g,s} of brows){
     g.position.y=.085+(s<0?confFrac*.022:-confFrac*.008)
     g.rotation.z=-.08*s+(s<0?confFrac*.22:-confFrac*.18)
   }
   mouth.scale.y=animate&&talking?1.4+Math.abs(Math.sin(t*14))*1.8:1

   // Gentle marigold garland breeze sway
   for(let i=0;i<garlands.length;i++){
     garlands[i].rotation.z=animate?Math.sin(t*1.12+i*1.9)*.032:0
   }

   // Cutting chai glass slides smoothly forward when served
   const targetSlide=servings>=2?1:0
   cupSlide=animate?cupSlide+(targetSlide-cupSlide)*.11:targetSlide
   saucer.position.z=.64+cupSlide*.20

   // Rising steam particles (kettle spout + served cutting chai glass)
   for(const p of steamPuffs){
     if(!animate||(p.isCup&&!cup.visible)){p.mesh.visible=false;continue}
     p.mesh.visible=true
     const phase=(t*(p.isCup?.42:.52)+p.offset)%1
     const bx=p.isCup?.4:-.977
     const by=p.isCup?1.30:1.63
     const bz=p.isCup?saucer.position.z:.584
     p.mesh.position.set(bx+Math.sin(phase*5.2+p.offset*8)*.045+p.drift*phase,by+phase*(p.isCup?.42:.62),bz)
     p.mesh.scale.setScalar(.48+phase*.92)
     p.mat.opacity=Math.sin(phase*Math.PI)*(p.isCup?.22:.28)
   }

   // Subtle camera focus shift while speaking or listening
   const targetFocus=animate&&(talking||listening)?1:0
   camFocus+=(targetFocus-camFocus)*.06
   camera.position.set(baseCam.x+camFocus*.12,baseCam.y-camFocus*.03,baseCam.z-camFocus*.26)
   curLook.set(baseLook.x,baseLook.y+camFocus*.06,baseLook.z)
   camera.lookAt(curLook)

   renderer.render(scene,camera);onFrame?.(renderer.domElement);dirty=false
 }
 renderer.setAnimationLoop(render);render(0)
 return {
   paintCard(ctx){
     const postcard=camera.clone()
     postcard.aspect=1
     postcard.position.set(-1.44,2.28,6.5)
     postcard.lookAt(.31,1.71,0)
     postcard.updateProjectionMatrix()
     renderer.setPixelRatio(1)
     renderer.setSize(960,960,false)
     eyes.forEach(eye=>eye.scale.y=1)
     head.rotation.set(0,-.10,0)
     head.position.y=1.953
     body.position.y=0
     mouth.scale.y=1
     saucer.position.z=.831
     steamPuffs.forEach(p=>{p.mesh.visible=false})
     renderer.render(scene,postcard)
     ctx.drawImage(renderer.domElement,0,0,630,630)
     resize()
     renderer.render(scene,camera)
   },
   speak(active){talking=active;dirty=true},
   setListening(active){listening=active;dirty=true},
   reactWrong(){confused=performance.now()+1250;dirty=true},
   setStep(n){if(n>servings)nod=performance.now()+820;servings=n;cup.visible=n>=2;if(n<2)cupSlide=0;dirty=true},
   destroy(){on=false;renderer.setAnimationLoop(null);ro.disconnect();io.disconnect();renderer.dispose()}
 }
}
