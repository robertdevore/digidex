import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import path from 'node:path'
const dir=path.dirname(createRequire(import.meta.url).resolve('three'))
const poses=fs.readFileSync('poses.txt','utf8').trim().split('\n').map(x=>x.trim().split(/ +/).map(Number))
if(poses.length!==120||poses.some(x=>x.length!==7||!x.every(Number.isFinite)))throw Error('Invalid Bloodshot data')
const server=createServer((req,res)=>{
 const file={'/scene.js':'scene.js','/three.module.js':dir+'/three.module.js','/three.core.js':dir+'/three.core.js'}[req.url]
 if (!file) return res.end('<body><script type="module" src="/scene.js"></script>')
 res.setHeader('Content-Type','application/javascript')
 res.end(fs.readFileSync(file))
}).listen(0,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 page.on('pageerror',console.error)
 page.on('console',x=>console.log(x.text().slice(0,200)))
 await page.goto('http://127.0.0.1:'+server.address().port)
 await page.waitForFunction(()=>window.draw!==undefined)
 fs.mkdirSync('frames',{recursive:true})
 const args=process.argv.slice(2).map(Number)
 for(const i of args.length?args:poses.keys()){
 const frame=await page.evaluate(([i,p])=>window.draw(i,p),[i,poses[i]])
 fs.writeFileSync('frames/'+i+'.jpg',Buffer.from(frame.split(',')[1],'base64'))
 if(i%10===0)console.log(i,new Date())
 }
}finally{await browser.close();server.close()}
