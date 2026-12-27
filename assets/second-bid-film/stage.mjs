import fs from 'node:fs'
const file=fs.readFileSync('Digidex.mp4')
const step=8*1024*1024
for(let pos=0;pos<file.length;pos+=step)fs.writeFileSync('site/public/part'+(pos/step)+'.bin',file.subarray(pos,pos+step))
fs.writeFileSync('site/length.js','export const size='+file.length+', step='+step+'\n')
