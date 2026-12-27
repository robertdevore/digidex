import {createCanvas, loadImage, GlobalFonts} from '@napi-rs/canvas'
import {once} from 'node:events'
import fs from 'node:fs'
const W=1920,H=1080, fps=24
const screen=createCanvas(W,H), c=screen.getContext('2d')
const logo=await loadImage('icon.svg')
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf','Title')
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Arial Bold.ttf','Body')
const gold='#ebbf78', white='#f1eee4', dim='#a3b9b7', black='#061012'
const clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>1-(1-clamp(x))**4
function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function type(s,x,y,size,color=white,font='Title',align='left',spacing=1){
 c.font=size+'px '+font;c.fillStyle=color;c.textAlign=align;c.letterSpacing=spacing+'px';c.fillText(s,x,y)
}
function label(s,x,y,col=gold){type(s,x,y,26,col,'Menlo','left',3)}
function center(s,y,size,col=white,spacing=2){type(s,960,y,size,col,'Title','center',spacing)}
function fade(a,fn){c.save();c.globalAlpha*=clamp(a);fn();c.restore()}
const ui={},meta=JSON.parse(fs.readFileSync('ui/boxes.json'))
for(const key of ['companies','A','Al','Ald','Alde','Alden','profile','map','connection','moved','park','opened','note'])ui[key]=await loadImage('ui/'+key+'.png')
const mix=(a,b,k)=>a+(b-a)*k
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const pathAt=(t,keys)=>{
 const j=keys.findIndex(row=>row[0]>t)
 if(j<=0)return keys[j===0?0:keys.length-1].slice(1)
 let a=keys[j-1],b=keys[j]
 return a.slice(1).map((v,i)=>mix(v,b[i+1],smooth((t-a[0])/(b[0]-a[0]))))
}
function pointer(x,y,t){
 c.save();c.translate(x,y)
 for(const at of [8.35,10.65,14.25,15.9,17.5]){
  const d=(t-at)/.42
  if(d>=0&&d<1)fade(1-d,()=>{c.strokeStyle=gold;c.lineWidth=4;c.beginPath();c.arc(0,0,12+42*ease(d),0,7);c.stroke()})
 }
 c.beginPath();c.moveTo(0,0)
 for(const [a,b] of [[2,40],[13,30],[22,48],[29,44],[20,27],[35,26]])c.lineTo(a,b)
 c.closePath();c.lineWidth=4;c.lineJoin='round';c.strokeStyle='#030504';c.stroke();c.fillStyle=white;c.fill()
 c.restore()
}
async function useApp(t){
 const intro=meta.lines.find(l=>l.intro),[ex,ey]=intro.points[1]
 const rx=meta.map.x+75,ry=meta.map.y+30
 const key=t<6.75?'companies':t<6.88?'A':t<7.01?'Al':t<7.15?'Ald':t<7.28?'Alde':t<8.35?'Alden':t<10.65?'profile':t<14.25?'map':t<15.9?'connection':t<17.5?'park':t<22?'opened':'note'
 let [x,y,w]=pathAt(t,[
 [6,720,360,1440],[6.9,450,167,650],[7.55,445,155,544],[8.36,445,155,544],
 [8.96,765,329,853],[10.65,763,329,760],
 [10.66,832,600,570],[11.7,832,590,1195],[12.55,832,590,1195],
 [13.9,ex,ey,645],[15.95,ex,ey,610],[16.54,808,600,1050],[17,806,600,1040],[17.42,471,749,650],[17.5,471,749,650],
 [18.13,799,585,927],[19,828,521,899],
 [22,583,448,1010],[22.65,418,505,475],[25,403,509,393]])
 const z=W/w
 x=Math.max(w/2,Math.min(1440-w/2,x));y=Math.max(445/z,Math.min(900-445/z,y))
 c.save();c.translate(960,540);c.scale(z,z);c.translate(-x,-y)
 c.drawImage(ui[key],0,0,1440,900)
 if(t>=16&&t<17){
  const i=Math.round((t-16)*32)
  const layer=await loadImage('ui/drag'+i+'.png')
  c.drawImage(layer,240,301,1180,599)
 }
 if(key==='map'||key==='connection'){
  c.save();c.beginPath();c.rect(241,302,1178,598);c.clip()
  for(const [i,line] of meta.lines.entries()){
   const d=(t-(line.intro?13:10.85+i*.085))/(line.intro?.95:.54)
   if(d<0||d>1&&!line.intro)continue
   const [a,,b]=line.intro?[...line.points].reverse():line.points
   const xx=mix(a[0],b[0],clamp(d)),yy=mix(a[1],b[1],clamp(d))
   fade(line.intro?(key==='connection'?.18:1):Math.sin(d*Math.PI),()=>{
    c.strokeStyle=gold;c.lineWidth=2.1;c.beginPath();c.moveTo(...a);c.lineTo(xx,yy);c.stroke()
    if(d<1){c.fillStyle=white;c.beginPath();c.arc(xx,yy,3,0,7);c.fill()}
   })
  }
  c.restore()
 }
 if(key==='note'){
  const q=clamp((t-22.48)/1.08)
  box(249,528,276*q,1.8,gold)
 }
 c.restore()
 if(t<17.6){
  let [px,py]=pathAt(t,[[6,525,259],[6.62,291,140],[7.3,310,144],[8.15,415,209],[8.5,415,209],[9.25,570,394],[10.38,720,337],[10.7,720,337],[11.5,823,604],[12.6,823,604],[14.08,ex,ey],[14.49,ex+12,ey+42],[14.87,ex+20,ey+42],[15.72,rx,ry],[16.05,rx,ry],[17.26,330,850]])
  if(t>=16&&t<17){
   const u=Math.round((t-16)*32)/32
   px=mix(rx+10,500,smooth(u));py=mix(ry-2,590,smooth(u))-40*Math.sin(Math.PI*u)
  }else if(t>=17){[px,py]=pathAt(t,[[17,500,590],[17.42,330,850]])}
  pointer(960+(px-x)*z,540+(py-y)*z,t)
 }
}

GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Georgia.ttf','Novel')
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Georgia Italic.ttf','Aside')
const section=process.argv[2]
const frames={search:240,dossier:144,end:96}[section]
for(let f=0;f<frames;f++){
 const u=f/24
 box(0,0,W,H,'#080605')
 if(section==='search'){
  const [t]=pathAt(u,[[0,6],[1.65,8.35],[2.2,9],[3.95,10.65],[4.8,11.7],[5.3,12.55],[6.55,14.25],[8.1,15.89],[8.6,16],[9.99,17]])
  await useApp(t)
 }else if(section==='dossier'){
  let t=pathAt(u,[[0,17],[1.2,17.48],[1.6,18.3],[2.45,19],[2.51,22],[3.6,22.7],[6,25]])[0]
  await useApp(t)
 }else{
  let g=c.createRadialGradient(960,400,1,960,420,1150)
  g.addColorStop(0,'#391c1b');g.addColorStop(1,'#050303');box(0,0,W,H,g)
  for(let i=0;i<32;i++){
   let a=i*2.3999,r=515+i*26-u*9
   let x=960+Math.cos(a)*r*1.3,y=540+Math.sin(a)*r*.74
   c.strokeStyle='#efb97519';c.lineWidth=1;c.beginPath()
   c.moveTo(x,y);c.lineTo(x+Math.sin(a+1)*450,y+Math.cos(a+1)*350);c.stroke()
   box(x-2,y-2,4,4,gold)
  }
  fade(ease(u*2.4),()=>{c.drawImage(logo,880,175,160,160);type('DIGIDEX',960,555,180,white,'Novel','center',14+u)})
  fade((u-.4)*3,()=>type('Know who connects you.',960,682,62,white,'Aside','center',0))
  fade((u-.8)*3,()=>type('DOWNLOAD FOR macOS',960,820,35,gold,'Menlo','center',6))
 }
 if(!process.stdout.write(screen.data()))await once(process.stdout,'drain')
}
