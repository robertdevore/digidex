import * as T from './three.module.js'
const S=new T.Scene(), C=new T.PerspectiveCamera(28,16/9,.1,40), R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
R.setSize(1280,720); R.shadowMap.enabled=true; R.shadowMap.type=T.PCFSoftShadowMap
R.toneMapping=T.ACESFilmicToneMapping; R.toneMappingExposure=1.07
const V=(...a)=>new T.Vector3(...a),pi=Math.PI,{sin,cos}=Math
const mat=(color,roughness=.7,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
const lit=color=>new T.MeshBasicMaterial({color,toneMapped:false})
const add=(p,m,x=0,y=0,z=0)=>{p.add(m);m.position.set(x,y,z);return m}
const group=(p,...xyz)=>add(p,new T.Group(),...xyz)
function mesh(p,g,m,...xyz){const o=add(p,new T.Mesh(g,m),...xyz);o.castShadow=o.receiveShadow=true;return o}
const ball=new T.SphereGeometry(1,36,24)
function oval(p,m,x,y,z,a,b,c){const o=mesh(p,ball,m,x,y,z);o.scale.set(a,b,c);return o}
function box(p,m,x,y,z,a,b,c){return mesh(p,new T.BoxGeometry(a,b,c),m,x,y,z)}
function tube(p,m,r,...pts){return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),24,r,10,false),m)}
function ring(p,m,x,y,z,a,b,r){const o=mesh(p,new T.TorusGeometry(a,r,10,64),m,x,y,z);o.scale.y=b/a;return o}
function lathe(p,m,profile,...xyz){return mesh(p,new T.LatheGeometry(profile.map(q=>new T.Vector2(...q)),60),m,...xyz)}
function patch(p,m,pts){let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));const ix=[];for(let i=2;i<pts.length;i++)ix.push(0,i-1,i);g.setIndex(ix);g.computeVertexNormals();return mesh(p,g,m)}
function rod(p,m,a,b,r1,r2){let A=V(...a),B=V(...b),o=mesh(p,new T.CylinderGeometry(r2,r1,A.distanceTo(B),32),m,...A.lerp(B,.5).toArray());o.quaternion.setFromUnitVectors(V(0,1,0),B.sub(V(...a)).normalize());return o}
const skin=mat(0x905039,.62), dark=mat(0x341b19), hair=mat(0x928982), gray=mat(0x494047), gold=mat(0xe7ab51,.22,.62), shirt=mat(0xffeacc), suit=mat(0x571a31), lapel=mat(0x78253c,.48), silk=mat(0x341321,.36), white=mat(0xfff3d6,.25), pupil=mat(0x140c0a,.22), lips=mat(0x743c34), walnut=mat(0x301a1b), trim=mat(0x855031), black=mat(0x1b1319)
let seed=184
function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
const body=group(S,.32,0,0),head=group(body,0,2.06,.07)
oval(body,suit,0,.63,-.18,1.02,.93,.54)
oval(body,skin,0,1.46,-.05,.31,.42,.31)
patch(body,shirt,[[-.38,1.49,.18],[0,1.35,.38],[.38,1.49,.18],[0,.52,.44]])
for(const k of [-1,1]){
 oval(body,suit,k*.73,.81,-.12,.41,.57,.43).rotation.z=k*.39
 patch(body,lapel,[[k*.34,1.5,.19],[k*.78,1.27,.26],[k*.53,1.17,.4],[k*.67,1.09,.39],[k*.01,.41,.48]])
 patch(body,shirt,[[k*.29,1.58,.24],[k*.41,1.34,.33],[k*.24,1.11,.46],[0,1.34,.43]])
}
oval(body,silk,0,1.24,.436,.119,.117,.076)
patch(body,silk,[[-.054,1.22,.46],[.05,1.22,.46],[.14,.8,.46],[0,.5,.47],[-.14,.8,.46]])
tube(body,lapel,.022,[.63,.89,.417],[.79,.91,.38],[.92,.94,.32])
patch(body,shirt,[[.69,.9,.407],[.8,1.04,.36],[.84,.93,.36]])
oval(body,gold,.055,.456,.476,.048,.048,.019)
oval(head,skin,0,.085,-.02,.606,.739,.565)
oval(head,skin,0,-.232,.046,.523,.532,.495)
oval(head,gray,0,.39,-.112,.628,.512,.56)
oval(head,hair,0,.542,-.085,.575,.379,.515)
const fuzz=document.createElement('canvas');fuzz.width=fuzz.height=512
const ctx=fuzz.getContext('2d'),noise=ctx.createImageData(512,512)
for(let i=0;i<noise.data.length;i+=4){const c=70+rnd()*180;noise.data.set([c,c,c,255],i)}
ctx.putImageData(noise,0,0)
const tex=new T.CanvasTexture(fuzz)
for(const m of [hair,gray,suit,lapel]){m.bumpMap=tex;m.bumpScale=m===hair?.007:.0015}
hair.map=tex;hair.color.set(0xc4bcb5)
const eyes=[],brows=[]
for(const k of [-1,1]){
 oval(head,skin,k*.587,-.056,-.01,.137,.204,.094)
 oval(head,lips,k*.599,-.06,.06,.077,.122,.033)
 oval(head,skin,k*.572,-.092,.083,.045,.078,.024)
 oval(head,hair,k*.536,.202,.05,.063,.277,.142).rotation.z=k*-.13
 const e=group(head,k*.233,.055,.493);e.rotation.y=k*.31
 const lid=group(e)
 oval(lid,shirt,0,0,0,.143,.070,.049)
 const iris=group(lid,0,0,.037)
 oval(iris,dark,0,0,0,.056,.056,.013)
 oval(iris,pupil,0,0,.011,.035,.048,.015)
 oval(iris,lit(0xffefcd),-.016,.028,.026,.013,.013,.007)
 tube(lid,dark,.012,[-.142,0,0],[-.07,.057,.029],[.03,.066,.036],[.143,.005,0])
 eyes.push({iris,lid})
 const brow=group(e,0,.15,.014);brows.push(brow)
 oval(brow,gray,0,0,0,.16,.031,.035).rotation.z=.085*k
 const specs=group(head,k*.256,.037,.614);specs.rotation.y=k*.21
 ring(specs,gold,0,0,0,.213,.181,.012)
 tube(head,gold,.013,[k*.46,.065,.572],[k*.535,.079,.475],[k*.627,.086,.025],[k*.642,.04,-.056])
 oval(head,gold,k*.47,.059,.572,.029,.019,.013)
}
tube(head,gold,.013,[-.058,.061,.653],[0,.088,.68],[.058,.061,.653])
oval(head,skin,0,-.02,.538,.086,.2,.108)
oval(head,skin,0,-.119,.603,.12,.093,.117)
for(const k of [-1,1]){
 oval(head,skin,.097*k,-.139,.567,.066,.055,.063)
 oval(head,dark,.084*k,-.174,.616,.031,.014,.014)
}
oval(head,gray,0,-.537,.325,.318,.219,.184)
oval(head,hair,0,-.599,.381,.244,.151,.136)
oval(head,skin,0,-.369,.448,.355,.216,.119)
const mouth=group(head,0,-.368,.557)
oval(mouth,lips,0,-.025,-.003,.165,.036,.027)
for(const k of [-1,1])oval(head,gray,k*.118,-.254,.552,.141,.048,.04).rotation.z=-k*.22
const line=tube(mouth,dark,.014,[-.25,0,-.035],[0,0,.02],[.25,0,-.035])
// Porcelain and articulated arm. Local origin sits at the foot of the cup.
const cup=group(S),hand=group(S), elbow=group(S)
lathe(cup,white,[[0,0],[.177,0],[.182,.04],[.23,.075],[.269,.16],[.294,.32],[.295,.398],[.28,.398],[.27,.25],[.21,.09],[0,.06]])
ring(cup,gold,0,.385,0,.294,.294,.009).rotation.x=pi/2
ring(cup,white,-.34,.207,0,.135,.135,.032)
oval(cup,mat(0x281710,.15),0,.339,0,.28,.004,.28)
oval(hand,skin,-.52,.177,0,.152,.168,.105)
const fingers=[];for(let j=0;j<4;j++){
 const y=.268-j*.068,finger=group(hand,-.56,y,-.035);fingers.push(finger);const digit=group(finger,.56,-y,.035)
 tube(digit,skin,.043,[-.56,y,-.035],[-.455,y,-.112],[-.365-j*.022,y,-.068],[-.36-j*.022,y-.012,.037])
 oval(digit,skin,-.36-j*.022,y-.012,.037,.044,.044,.044)
}
tube(hand,skin,.057,[-.59,.19,.045],[-.534,.289,.092],[-.433,.328,.079],[-.388,.32,.047])
oval(hand,skin,-.39,.32,.047,.057,.057,.057)
ring(hand,gold,-.47,.128,-.102,.049,.049,.01).rotation.y=pi/2
const fore=group(S)
rod(fore,suit,[0,0,0],[0,.815,0],.246,.167)
rod(fore,shirt,[0,.81,0],[0,.924,0],.156,.151)
oval(fore,gold,-.042,.867,.145,.032,.036,.016)
rod(fore,skin,[0,.895,0],[0,1.01,0],.126,.11)
oval(elbow,suit,0,0,0,.25,.245,.25)
const upper=group(S)
rod(upper,suit,[0,0,0],[0,1,0],.24,.245)
const aim=(obj,a,b)=>{let v=b.clone().sub(a);obj.position.copy(a);obj.scale.y=v.length();obj.quaternion.setFromUnitVectors(V(0,1,0),v.normalize())}
const table=mat(0x603425,.37)
box(S,table,0,.22,1.8,9,.18,2.62)
lathe(S,white,[[0,0],[.33,0],[.535,.073],[.54,.093],[.33,.044],[0,.044]],-.324,.311,1.21)
ring(S,gold,-.324,.403,1.21,.531,.531,.007).rotation.x=pi/2
const plate=group(S,.94,.31,1.15)
oval(plate,white,0,.035,0,.605,.046,.435)
for(let j=-4;j<=4;j++){
 const o=oval(plate,mat(j%2?0xb96026:0xdf8631),j*.103,.169-.006*j*j,.013*j*j,.122,.146-.005*j*j,.216-.007*j*j)
 o.rotation.y=-.23*j;o.rotation.z=-.16*j
}
// Dining room
S.background=new T.Color(0x563323)
box(S,walnut,0,2,-4,20,10,.15)
for(let k=-3;k<=1;k++){
 const x=-2.55+k*1.42
 box(S,lit(0xffedc9),x,2.79,-3.8,1.32,4.8,.04)
 for(let j=0;j<6;j++){
 const h=.58+rnd()*1.25
 box(S,lit(j%2?0xdcb58f:0xd2a985),x-.55+.215*j,.3+h/2,-3.69,.226,h,.05)
 }
 box(S,trim,x+.66,2.8,-3.55,.038,5,.19)
}
box(S,walnut,-2.5,2.55,-3.55,6.8,.075,.19)
const dome=group(S,-2.74,1.35,-3.51),stone=lit(0x95867e)
lathe(dome,stone,[[.62,0],[.62,.28],[.49,.29],[.49,.77],[.54,.79],[.54,.86],[.46,.89],[.44,1.08],[.34,1.32],[.15,1.5],[.1,1.52],[.09,1.67],[.02,1.83],[0,2]])
for(let j=0;j<9;j++)box(dome,lit(0xc4a888),-.4+.1*j,.55,.48,.045,.4,.08)
for(let j=0;j<12;j++)box(S,trim,1.04+j*.33,2.7,-3.7,.045,6,.09)
const lamp=group(S,2.53,.4,-2.3)
rod(lamp,gold,[0,-1,0],[0,1.66,0],.06,.026)
lathe(lamp,lit(0xffc774),[[.57,1.31],[.37,1.95],[0,1.95]])
ring(lamp,gold,0,1.31,0,.57,.57,.02).rotation.x=pi/2
add(lamp,new T.PointLight(0xff982e,7,6),0,1.3,.14)
for(let j=0;j<20;j++)oval(S,lit(j%2?0xffd689:0xf39c50),1.6+rnd()*3,.6+rnd()*.63,-2.65,.04,.04,.04)
oval(S,walnut,.22,.65,-.92,1.42,1.02,.27)
const guest=group(S,-1.97,1.83,2.34)
oval(guest,mat(0xb29473),0,-1.33,0,.98,.99,.68)
oval(guest,skin,0,-.48,0,.25,.4,.22)
oval(guest,skin,.055,.008,0,.55,.69,.55)
oval(guest,black,-.02,.21,.08,.603,.68,.574)
oval(guest,black,-.32,.38,.57,.417,.41,.413)
oval(guest,skin,.496,-.042,.229,.086,.147,.072)
ring(guest,gold,.516,-.231,.247,.077,.096,.02)
S.add(new T.HemisphereLight(0xffe8d1,0xc78f70,1.02))
const key=add(S,new T.DirectionalLight(0xffe4ba,3.45),-3,4,2.55)
key.castShadow=true;key.shadow.mapSize.set(1536,1536)
Object.assign(key.shadow.camera,{left:-3,right:3,bottom:-3,top:3,near:.1,far:14})
key.shadow.normalBias=.009;key.shadow.bias=-.00035;key.shadow.radius=3
add(S,new T.DirectionalLight(0xffd394,4.3),1,3,-4)
add(S,new T.DirectionalLight(0xb3d4ff,.48),3,1,2)
// Focus follows the actor. Render a thin-lens blur for the skyline and the listener.
const plateRT=new T.WebGLRenderTarget(1280,720,{samples:4,type:T.HalfFloatType})
plateRT.depthTexture=new T.DepthTexture(1280,720)
const finish=new T.Scene(), flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
const shader=new T.ShaderMaterial({
 uniforms:{pic:{value:plateRT.texture},depth:{value:plateRT.depthTexture},focus:{value:6},tick:{value:0}},
 vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 uniform sampler2D pic,depth;
 uniform float focus,tick;
 varying vec2 st;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
 void main(){
  float z=4./(40.-texture2D(depth,st).x*39.9);
  float coc=smoothstep(.8,2.5,abs(focus-z));
  vec3 col=texture2D(pic,st).rgb;
  if(coc>.01){
   float a=6.28*hash(gl_FragCoord.xy);
   vec2 v=vec2(cos(a),sin(a));
   for(int i=1;i<=28;i++){
    v=mat2(-.73737,.67549,-.67549,-.73737)*v;
    col+=texture2D(pic,st+v*sqrt(float(i))*coc*2.2/vec2(1280.,720.)).rgb;
   }
   col/=29.;
  }
  col*=1.04-.89*dot(st-.5,st-.5);
  col+=vec3(.006,.005,.009);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=.026*(hash(gl_FragCoord.xy+tick)-.5);
 }`
})
finish.add(new T.Mesh(new T.PlaneGeometry(2,2),shader))

window.draw=(i,[lower,glance,turn,nod,blink,smile,release])=>{
 const t=i/24, u=i/119,breath=sin(t*2.5)
 head.rotation.set(.135-.203*turn+.145*nod,-.16-.315*turn,.025+.112*smile,'YXZ')
 head.position.set(-.082*turn,2.06+.012*breath-.039*nod,.088+.066*turn)
 for(const {lid,iris} of eyes){lid.scale.y=(1-.962*blink)*(1-.22*smile);iris.position.x=-.008-.036*glance+.028*turn+.008*Math.tanh(19*(t-4.2));iris.position.y=-.012+.016*glance}
 brows[0].position.y=.15+.042*glance-.026*turn+.042*smile
 brows[1].position.y=.15+.036*glance-.03*turn
 line.geometry.dispose()
 line.geometry=new T.TubeGeometry(new T.CatmullRomCurve3([V(-.218,-.015+.069*smile,-.044),V(-.11,.006*smile,.008),V(0,0,.02),V(.11,.013*smile,.008),V(.218,-.015+.083*smile,-.044)]),36,.014,10,false)
 mouth.position.y=-.37+.012*smile
 cup.position.set(.17-.494*lower,1.249-.894*lower,.99+.22*lower+.18*sin(lower*pi))
 cup.rotation.x=-.21*(1-lower)
 hand.position.copy(cup.position);hand.rotation.copy(cup.rotation)
 fingers.forEach((g,j)=>g.rotation.z=release*(.23-j*.085));hand.rotation.y=.53*release;hand.rotation.z=-.12*release;hand.position.x-=.185*release;hand.position.z-=.153*release;hand.position.y+=.046*release
 elbow.position.set(-.89-.11*release,.48+.18*(1-lower),.54+.16*lower)
 aim(upper,V(-.445,1.005,-.079),elbow.position)
 aim(fore,elbow.position,hand.localToWorld(V(-.586,.165,.012)))
 guest.rotation.z=-.051*turn+.018*breath
 C.position.set(.12-.46*u,2.24-.16*u,6.94-1.14*u)
 C.lookAt(-.337+.255*u,1.412+.216*u,.12)
 R.setRenderTarget(plateRT);R.render(S,C)
 shader.uniforms.focus.value=C.position.z-.49
 shader.uniforms.tick.value=i
 R.setRenderTarget(null);R.render(finish,flat)
 return R.domElement.toDataURL('image/jpeg',.97)
}
