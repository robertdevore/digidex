import {createCanvas, loadImage, GlobalFonts} from '@napi-rs/canvas'
import {once} from 'node:events'
import fs from 'node:fs'
const W=1920,H=1080, fps=24
const screen=createCanvas(W,H), c=screen.getContext('2d')
const plate=await loadImage('shots.png'), logo=await loadImage('icon.svg')
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf','Title')
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Arial Bold.ttf','Body')
const gold='#ffb151', white='#f1eee4', dim='#a3b9b7', black='#061012'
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
 g.addColorStop(0,'#020909ed');g.addColorStop(1,'#02121200');box(0,0,W,H,g)
}
function header(s){
 c.drawImage(logo,134,145,65,65);type('DIGIDEX',218,194,43,white,'Title','left',5)
 label(s,465,191,dim);box(140,239,1640,2,'#47605f')
}
function rain(t){
 for(let i=1;i<440;i++){
 const y=(i*7919+t*(320+i%17*40))%1150
 box((i*3571-y*.08)%1980,y,1+i%2,i%32+5,'#b8dcd921')
 }
}
function reveal(s,x,y,t,size=132){
 fade(t*6,()=>type(s,x,y+50*(1-ease(t*2)),size))
}
const preview=process.argv.includes('--preview')
for(let f=0;f<768;f++){
 const t=f/fps
 if(preview && ![50,120,195,262,360,432,492,575,630,720].includes(f))continue
 box(0,0,W,H,black)
 c.save()
 if((t>=6&&t<12)||(t>=16&&t<19)||(t>=22&&t<25)){
  let u=t-(t<9?6:t<12?9:t<19?16:22)
  c.translate(960,540);c.scale(1+u*.021,1+u*.021);c.translate(-960,-540)
 }
 if(t<3.5){
  plateAt(0,0,0,W,H,1.06+t*.038,12+t*6);shade();rain(t)
  label('VIENNA   /   23:48',145,445)
  reveal('YOU KNOW HER.',140,608,t-.45,134)
 }else if(t<6){
  let u=t-3.5
  plateAt(1,0,0,W,H,1.24-u*.065);shade();rain(t)
  reveal('WHO MADE',140,500,u,126);reveal('THE INTRO?',140,640,u-.18,126)
 }else if(t<9){
  let u=t-6
  header('SEARCH')
  label('SEARCH YOUR RECORDS',247,392)
  let query='Mara Voss'.slice(0,Math.floor(u*8))
  type(query,240,558,116,white,'Body')
  if(u%0.6<.4)box(252+c.measureText(query).width,456,5,112,gold)
  box(245,612,1430*ease(u*3),3,gold)
  fade((u-1.2)*5,()=>{
   plateAt(0,245,665,197,157,1.1,145)
   type('Mara Voss',490,737,55,white,'Body');label('PERSON    /    MERIDIAN RAIL',491,796,dim)
   label('OPEN DOSSIER  →',1362,758)
  })
 }else if(t<12){
  let u=t-9
  header('DOSSIER    /    PERSON')
  plateAt(0,140,310,610,550,1.03+u*.033,145)
  label('MERIDIAN RAIL',855,382);reveal('MARA VOSS',850,535,u,145)
  box(855,600,903*ease(u*2),2,dim)
  fade((u-.32)*4,()=>{label('LAST CONVERSATION',855,688);type('“Take the last train.”',850,791,68,white,'Body')})
 }else if(t<16){
  const u=t-12
  c.drawImage(await loadImage('frames/'+(f-288)+'.png'),0,0,W,H)
  header('NETWORK    /    INTRODUCTIONS')
  ;['YOU','ELIAS REED','MARA VOSS'].forEach((name,i)=>{
   fade(.38+.62*ease((u-[0,1.2,2.3][i])*4),()=>type(name,360+i*600,705,72,white,'Title','center',3))
  })
  fade((u-2.3)*5,()=>type('INTRODUCED YOU',960,774,26,gold,'Menlo','center',3))
 }else if(t<19){
  let u=t-16
  header('COMMUNICATION HISTORY    /    ELIAS REED')
  label('YESTERDAY     19:04',230,402)
  reveal('“IF SHE HANDS YOU A TICKET…',220,553,u,109)
  fade((u-.75)*4,()=>{type('CALL ME.”',221,724,155,gold)})
 }else if(t<22){
  let u=t-19
  plateAt(2,0,0,W,H,1.32-u*.095)
  fade((u-.35)*4,()=>{box(140,757,574,83,black);label('EVIDENCE   /   TICKET  07',171,809)})
 }else if(t<25){
  let u=t-22
  header('DAILY BRIEFING')
  label('FOLLOW-UP DUE    /    23:50',200,395)
  reveal('CALL ELIAS.',195,605,u,182)
  fade((u-.45)*4,()=>type('Before the train leaves.',201,740,58,white,'Body'))
 }else if(t<27){
  plateAt(3,0,0,W,H,1.05+.12*(t-25),15);shade();rain(t)
  label('LAST TRAIN',158,387);reveal('23:50',150,625,t-25,220)
 }else{
  let u=t-27
  plateAt(1,0,0,W,H,1.35-u*.04);box(0,0,W,H,'#020a0ce6')
  c.save();c.translate(960,532);c.scale(1+.09*(1-ease(u)),1+.09*(1-ease(u)));c.translate(-960,-532)
  c.drawImage(logo,873,163,174,174)
  center('DIGIDEX',592,270,white,23);c.restore()
  fade((u-.28)*3,()=>type('Every contact. Every conversation. Stored on your Mac.',960,696,49,white,'Body','center',0))
  fade((u-.9)*3,()=>center('DOWNLOAD FOR macOS',855,65,gold,5))
 }
 c.restore()
 for(let start of [6,9,12,16,19,22,25,27]){
  let u=t-start
  if(u>=0&&u<.2)box(0,0,W,H,'rgba(255,206,147,'+(.24*(1-ease(u*5)))+')')
  if(u<0&&u>-.125)box(0,0,W*ease((u+.125)*8),H,'#020707')
 }
 box(0,0,W,95,'#010404');box(0,985,W,95,'#010404')
 fade(Math.max(1-t*4,(t-31.55)*2.4),()=>box(0,0,W,H,'black'))
 if(preview)fs.writeFileSync('still'+f+'.jpg',screen.toBuffer('image/jpeg',90))
 else if(!process.stdout.write(screen.data()))await once(process.stdout,'drain')
}
