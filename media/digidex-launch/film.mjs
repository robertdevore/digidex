import {GlobalFonts,createCanvas,loadImage} from '@napi-rs/canvas'
import woff from 'wawoff2'
import {readFileSync,writeFileSync} from 'node:fs'
import {once} from 'node:events'
if(!GlobalFonts.register(Buffer.from(await woff.decompress(readFileSync('DepartureMono-Regular.woff2'))),'Departure Mono'))throw Error('Font')
const [icon,home,maya,network]=await Promise.all(['Digidex.svg','home.png','maya.png','network.png'].map(f=>loadImage(f)))
const {route,links}=JSON.parse(readFileSync('path.json'))
const canvas=createCanvas(1920,1080),c=canvas.getContext('2d')
const ink='#202420',paper='#f8faf5',sage='#a1af99',olive='#425940'
const clamp=x=>Math.min(1,Math.max(0,x)),s=x=>clamp(x)**2*(3-2*clamp(x)),out=x=>1-(1-clamp(x))**4
function rect(x,y,w,h,color=ink){c.fillStyle=color;c.fillRect(x,y,w,h)}
function text(t,x,y,size,color=ink,align='center'){
 c.font=size+"px 'Departure Mono'";c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;c.fillText(t,x,y);return c.measureText(t).width
}
function tag(t,x,y,size,bg=ink,fg=paper){
 c.font=size+"px 'Departure Mono'"
 let w=c.measureText(t).width
 rect(x-w/2-22,y-size*.78,w+44,size*1.56,bg);text(t,x,y,size,fg)
}
function fade(a,fn){c.save();c.globalAlpha*=clamp(a);fn();c.restore()}
function dot(x,y,r,col=ink){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
function line(x,y,X,Y,f,col=ink,w=6){
 if(f<=0)return
 c.beginPath();c.moveTo(x,y)
 let a,b
 for(let i=0;i<=70;i++){let u=i/70*clamp(f);a=x+(X-x)*u;b=y+(Y-y)*s(u);c.lineTo(a,b)}
 c.strokeStyle=col;c.lineWidth=w;c.stroke();dot(a,b,w*1.85,col)
}
// Rotating dot screen with a moving light source and orbital connections.
function globe(cx,cy,r,t,col){
 c.fillStyle=col
 for(let j=-48;j<49;j++){
   const lat=j*.031,dy=Math.sin(lat),rad=Math.cos(lat)
   for(let i=0;i<196;i++){
    const u=i*Math.PI/98+t*.3,dx=rad*Math.cos(u),z=rad*Math.sin(u)
    if(z<0)continue
    const a=dx*.92-dy*.392,b=dx*.392+dy*.92
    const wave=Math.sin(u*5+lat*8-t)*.15+Math.cos(lat*19+u*2)*.1
    const k=r*.021*clamp(.4+a*.44+b*.22+wave)
    if(k>.6)c.fillRect(cx+a*r-k/2,cy+b*r-k/2,k,k)
   }
 }
 for(let j=0;j<3;j++){
   c.save();c.translate(cx,cy);c.rotate(.5+j*.82)
   c.strokeStyle=col;c.lineWidth=2;c.beginPath();c.ellipse(0,0,r*1.19,r*.46,0,0,Math.PI*2);c.stroke()
   dot(r*1.19*Math.cos(t+j*2),r*.46*Math.sin(t+j*2),r*.037,col);c.restore()
 }
}
function frame(im,x,y,w,h,panX,panY,z){
 c.save();c.beginPath();c.roundRect(x,y,w,h,24);c.clip()
 const scale=w/im.width*z
 c.drawImage(im,x+w/2-panX*im.width*scale,y+h/2-panY*im.height*scale,im.width*scale,im.height*scale)
 c.restore();c.beginPath();c.roundRect(x,y,w,h,24);c.lineWidth=4;c.strokeStyle=ink;c.stroke()
}
function draw(t){
 rect(0,0,1920,1080,paper)
 if(t<3.65){
  c.save();c.translate(-1920*s((t-3)/.65),0)
  globe(1455,540,373,t,olive)
  c.drawImage(icon,103,242,155,155)
  text('Digidex',94,526,192,ink,'left')
  text('Your network, mapped',111,713,56,ink,'left')
  text('on your Mac.',111,796,56,ink,'left')
  line(112,872,542,872,out((t-.4)/1.5),olive,8)
  c.restore()
 }
 if(t>=3&&t<6.75){
  c.save();c.translate(1920*(1-s((t-3)/.65)), -1090*s((t-6.08)/.67))
  text('Who can introduce you',960,365,106)
  text('to',502,564,112)
  tag('Dev Weekly?',1097,565,117)
  line(748,708,1478,708,out((t-3.9)/.91),olive,9)
  line(1478,708,960,1080,s((t-4.86)/1.48),olive,9)
  c.restore()
 }
 if(t>=6.08&&t<14.7){
  const q=t-6.08,pan=s((q-3.8)/.69)
  c.save();c.translate(-1920*pan,1090*(1-s(q/.67))-1100*s((t-14)/.7))
  text('Start with someone you know.',960,147,76)
  const a=s((q-1.02)/1.54)
  frame(maya,126,265,1668,691,.5+.089*a,.337+.038*a,1+1.08*a)
  c.translate(1920,0)
  text('Explore their connections.',960,147,76)
  const z=s((q-4.64)/1.64)
  frame(network,126,265,1668,691,.5+.075*z,.593+.062*z,1+.52*z)
  c.restore()
 }
 if(t>=14&&t<19.42){
  const q=t-14
  c.save();c.translate(0,1080*(1-s(q/.7))-1090*s((q-4.78)/.64))
  rect(0,0,1920,1080,ink)
  text('Find the path to the editor.',960,208,77,paper)
  for(let j=0;j<2;j++){
   const x=316+j*645,f=s((q-.83-j*.85)/.91)
   line(x,553,x+645,553,f,sage,7)
   fade(f,()=>text(links[j],x+322,472,44,paper))
  }
  route.forEach((name,i)=>{
   const a=out((q-.49-i*.9)/.6),x=316+i*645
   fade(a,()=>{dot(x,553,49,ink);dot(x,553,34,sage);dot(x,553,14,paper);text(name,x,688+36*(1-a),64,paper)})
  })
  const cmd='digidex graph path "$MAYA" "$WEEKLY" --depth 2'
  text(cmd.slice(0,Math.floor(32*Math.max(0,q-1.86))),960,902,40,sage)
  c.restore()
 }
 if(t>=18.78&&t<22.77){
  const q=t-18.78
  c.save();c.translate(0,1090*(1-s(q/.64))-1090*s((q-3.36)/.63))
  text('Now you know who to ask.',960,227,85)
  frame(home,186,377,1548,257,.284,.421,3.16)
  tag('Keep your contacts local.',960,824,54)
  c.restore()
 }
 if(t>=22.14){
  const q=t-22.14
  c.save();c.translate(0,1090*(1-s(q/.63)))
  fade(.24,()=>{globe(-152,528,476,t,olive);globe(2072,528,476,-t,olive)})
  c.drawImage(icon,820,168,280,280)
  text('Digidex',960,565,154)
  fade(out((q-.65)/.77),()=>tag('for macOS',960,777,52))
  c.restore()
 }
}
if(process.argv[2]==='preview'){
 for(const [i,t] of [2,5.85,7,9.36,13.35,18.45,21,24.7].entries()){
  draw(t);writeFileSync('frame'+i+'.png',canvas.toBuffer('image/png'))
 }
}else for(let i=0;i<1530;i++){
 draw(i/60);if(!process.stdout.write(Buffer.from(canvas.data())))await once(process.stdout,'drain')
}
