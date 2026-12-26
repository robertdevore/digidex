import {createCanvas, loadImage, GlobalFonts} from '@napi-rs/canvas'
import {once} from 'node:events'
import fs from 'node:fs'
const W=1920,H=1080, fps=24
const screen=createCanvas(W,H), c=screen.getContext('2d')
const plate=await loadImage('shots.png'), logo=await loadImage('icon.svg')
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
function plateAt(i,x,y,w,h,zoom=1,dx=0,dy=0){
 const pw=plate.width/2,ph=plate.height/2
 const sw=Math.min(pw-10,(ph-10)*w/h)/zoom,sh=sw*h/w
 c.drawImage(plate,pw*(i%2+.5)-sw/2+dx,ph*(Math.floor(i/2)+.5)-sh/2+dy,sw,sh,x,y,w,h)
}
function shade(){
 let g=c.createLinearGradient(0,0,1360,0)
 g.addColorStop(0,'#100306eb');g.addColorStop(1,'#11070900');box(0,0,W,H,g)
}
const ui={},meta=JSON.parse(fs.readFileSync('ui/boxes.json'))
for(const key of ['companies','A','Al','Ald','Alde','Alden','profile','map','connection','park','opened','note'])ui[key]=await loadImage('ui/'+key+'.png')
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
function useApp(t){
 const intro=meta.lines.find(l=>l.intro),[ex,ey]=intro.points[1]
 const rx=meta.map.x+75,ry=meta.map.y+30
 const key=t<6.75?'companies':t<6.88?'A':t<7.01?'Al':t<7.15?'Ald':t<7.28?'Alde':t<8.35?'Alden':t<10.65?'profile':t<14.25?'map':t<15.9?'connection':t<17.5?'park':t<22?'opened':'note'
 let [x,y,w]=pathAt(t,[
 [6,720,360,1440],[6.9,450,167,650],[7.55,445,155,544],[8.36,445,155,544],
 [8.96,765,329,853],[10.65,763,329,760],
 [10.66,832,600,570],[11.7,832,590,1195],[12.55,832,590,1195],
 [13.9,ex,ey,525],[15.95,ex,ey,480],[16.54,768,665,1150],[17.42,471,749,650],[17.5,471,749,650],
 [18.13,799,585,927],[19,828,521,899],
 [22,583,448,1010],[22.65,418,505,475],[25,403,509,393]])
 const z=W/w
 x=Math.max(w/2,Math.min(1440-w/2,x));y=Math.max(445/z,Math.min(900-445/z,y))
 c.save();c.translate(960,540);c.scale(z,z);c.translate(-x,-y)
 c.drawImage(ui[key],0,0,1440,900)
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
  const [px,py]=pathAt(t,[[6,525,259],[6.62,291,140],[7.3,310,144],[8.15,415,209],[8.5,415,209],[9.25,570,394],[10.38,720,337],[10.7,720,337],[11.5,823,604],[12.6,823,604],[14.08,ex,ey],[14.49,ex+12,ey+42],[14.87,ex+20,ey+42],[15.72,rx,ry],[16.05,rx,ry],[17.26,330,850]])
  pointer(960+(px-x)*z,540+(py-y)*z,t)
 }
}

GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Georgia.ttf','Novel')
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Georgia Italic.ttf','Aside')
function dialogue(u,place,a,b,size=83){
 const k=ease(u/.68)
 fade(k,()=>{
  box(132,370,67*k,3,gold)
  type(place,225,379,25,gold,'Menlo','left',4)
  type(a,127,517+28*(1-k),size,white,'Novel','left',-2)
 })
 const j=ease((u-.48)/.8)
 fade(j,()=>type(b,128,625+24*(1-j),size,white,'Aside','left',-2))
}
const preview=process.argv.includes('--preview')
for(let f=0;f<864;f++){
 const t=f/fps
 if(preview && ![72,162,249,295,348,419,480,564,630,710,806].includes(f))continue
 box(0,0,W,H,black)
 c.save()
 if(t<4.5){
  plateAt(0,0,0,W,H,1.26+t*.024,-42+t*8,23)
  shade()
  dialogue(t,'MAYFAIR   /   21:10','Alden took our biggest','client to dinner.',76)
 }else if(t<8.5){
  const u=t-4.5
  plateAt(1,0,0,W,H,1.04+u*.035,5+u*9);shade()
  dialogue(u,'PRIVATE OFFICE   /   21:12','Remind me.','Who advises Alden?',80)
 }else if(t<21.5){
  useApp(t-2.5)
 }else if(t<24.5){
  const u=t-21.5
  plateAt(2,0,0,W,H,1.30-u*.085,-10);shade()
  dialogue(u,'CALDER HOTELS','The contract?','Still unsigned.',83)
 }else if(t<27.5){
  useApp(t-2.5)
 }else if(t<31.5){
  const u=t-27.5
  plateAt(3,0,0,W,H,1.17-u*.025,12,-13);shade()
  dialogue(u,'THE NEXT MORNING   /   08:00','I’ve always preferred','breakfast.',77)
 }else{
  let u=t-31.5
  plateAt(0,0,0,W,H,1.27-u*.035);box(0,0,W,H,'#140608e0')
  fade(ease(u*3),()=>{
   c.drawImage(logo,865,177,190,190)
   type('DIGIDEX',960,579,199,white,'Novel','center',14)
  })
  fade((u-.28)*3,()=>type('Know your competitors. Remember who connects you.',960,695,52,white,'Aside','center',0))
  fade((u-.87)*3,()=>type('DOWNLOAD FOR macOS',960,838,37,gold,'Menlo','center',6))
 }
 c.restore()
 for(let start of [4.5,8.5,13.15,21.5,24.5,27.5,31.5]){
  let u=t-start
  if(u>=0&&u<.2)box(0,0,W,H,'rgba(255,213,157,'+(.16*(1-ease(u*5)))+')')
  if(u<0&&u>-.14)fade(1+u/.14,()=>box(0,0,W,H,'#100608'))
 }
 box(0,0,W,95,'#050203');box(0,985,W,95,'#050203')
 fade(Math.max(1-t*5,(t-35.45)*2),()=>box(0,0,W,H,'black'))
 if(preview)fs.writeFileSync('still'+String(f).padStart(3,'0')+'.jpg',screen.toBuffer('image/jpeg',90))
 else if(!process.stdout.write(screen.data()))await once(process.stdout,'drain')
}
