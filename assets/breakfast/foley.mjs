// Stereo room tone, cloth movement and a double ceramic contact at set-down.
import fs from 'node:fs'
const rate=48000, out=Buffer.alloc(5*rate*4)
let seed=91452
const rand=()=>(seed=seed*16807%2147483647)/1073741824-1
const {sin,exp,PI}=Math
function clink(t){
 if(t<0)return 0
 let value=0
 for(const [hz,level,decay] of [[459,.28,63],[1328,.52,16],[2567,.22,11],[3739,.13,33],[5282,.19,42]]){
  value+=level*sin(2*PI*hz*t)*exp(-decay*t)
 }
 return value+.46*rand()*exp(-360*t)
}
for(let channel=0;channel<2;channel++){
 let room=0,cloth=0,air=0
 for(let i=0;i<5*rate;i++){
  const t=i/rate,d=t-1.896-.00014*channel
  room=.984*room+.016*rand();cloth=.88*cloth+.12*rand();air=.55*air+.45*rand()
  const flutter=exp(-(((t-1.18)*4)**2))+.55*exp(-(((t-2.53)*5)**2))
  const hit=clink(d)+.38*clink(d-.066)+.09*clink(d-.112-channel*.011)
  const a=.073*room+.006*air+.067*flutter*cloth+.365*hit+.035*clink(t-.45)+.024*clink(t-3.87)
  out.writeInt16LE(Math.round(32767*Math.tanh(a)*Math.min(1,t*9,(5-t)*6)),4*i+channel*2)
 }
}
fs.writeFileSync('frames/room.pcm',out)
