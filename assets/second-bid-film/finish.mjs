import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const timeline=[
 // Source, in point, frame count, exposure
 [4331,2,48,.025],[42039,4,48,.015],[42775,5.6,84,.015],[41241,1.65,54,-.065],
 [247,5.8,66,.025],[4809,3,42,-.115],[151,1,48,.085],[1781,4,30,-.06],
 ['search',0,240],
 [4195,3,60,-.11],[4672,1,72,-.025],[4827,1,24,-.07],
 ['dossier',0,144],
 [4079,3,36,-.07],[151,6,48,.09],[4832,1,36,-.02],[43941,2,54,.085],[4813,7,42,-.065],['end',0,96]
]
const clock=s=>new Date(1000*s).toISOString().slice(11,23).replace('.',',')
const cues=JSON.parse(fs.readFileSync('script.json','utf8'))
cues.splice(0,1,{start:.6,end:2.85,text:'Last night, my biggest competitor'},{start:2.85,end:5.2,text:'took my best client to dinner.'})
cues.splice(8,1,{start:27.5,end:29.9,text:'Three years ago, I found her a table'},{start:29.9,end:32.7,text:'in a restaurant that was booked solid.'})
fs.writeFileSync('build/dialogue.srt',cues.slice(0,-1).map(({start,end,text},i)=>[i+1,clock(start)+' --> '+clock(end),text.replace(/^\[.*?\] /,'')].join('\n')).join('\n\n')+'\n')
let args=['-v','warning','-xerror','-y','-filter_complex_threads','3'],graph=[],sum=0
timeline.forEach(([src,start,count,exp],i)=>{
 const stock=typeof src==='number'
 const input=stock?src+'.mp4':'build/'+src+'.mp4'
 args.push('-threads','1','-ss',String(start),'-t',String(count/24+.09),'-i',input)
 const grade=stock?',eq=contrast=1.08:saturation=0.78:brightness='+exp+',colorbalance=rs=-0.024:bs=0.024:rh=0.05:bh=-0.055':''
 graph.push('['+i+':v]fps=24,trim=end_frame='+count+',setpts=N/(24*TB),setsar=1,format=yuv420p'+grade+'[s'+i+']')
 sum+=count
})
if(sum!==1272)throw Error(String(sum))
const n=timeline.length
graph.push(timeline.map((_,i)=>'[s'+i+']').join('')+'concat=n='+n+':v=1:a=0,drawbox=y=0:h=94:w=iw:c=black:t=fill,drawbox=y=986:h=94:w=iw:c=black:t=fill,subtitles=build/dialogue.srt:force_style=\'FontName=Georgia,FontSize=14,MarginV=6,Outline=0,Shadow=0,PrimaryColour=&H00E6F0FA\',fade=in:d=0.45,fade=out:st=52.55:d=0.45[v]')
for(let file of ['lead','noir','foley','trace'])args.push('-i',file+'.wav')
graph.push('['+n+':a]highpass=f=70,volume=22dB,acompressor=threshold=0.14:ratio=3:attack=5:release=100:makeup=1.4[vo]',
 '['+(n+1)+':a]volume=0.86[mu]',
 '['+(n+2)+':a]volume=0.40[fx]',
 '['+(n+3)+':a]adelay=21500:all=1,volume=0.55[ui]',
 '[vo][mu][fx][ui]amix=inputs=4:normalize=0:duration=first,alimiter=limit=0.89:level=0:latency=1,atrim=duration=53,afade=t=out:st=52.5:d=0.5[a]')
args.push('-filter_complex',graph.join(';'),'-map','[v]','-map','[a]','-c:v','libx264','-preset','veryfast','-crf','17','-threads','4','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-r','24','-c:a','aac','-b:a','256k','-ar','48000','-movflags','+faststart','-metadata','title=Digidex — The Second Bid | Short Film','Digidex.mp4')
execFileSync('ffmpeg',args,{stdio:'inherit'})
