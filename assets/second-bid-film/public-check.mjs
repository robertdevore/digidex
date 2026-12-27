import {chromium} from 'playwright-core'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const url=fs.readFileSync('deploy.log','utf8').match(/https:\/\/digidex-second-bid-film\.[\w.-]+\.workers\.dev/)[0]
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(90000)
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>document.querySelector('video').readyState>=1)
 console.log(url,await p.title(),await p.locator('video').evaluate(v=>[v.duration,v.videoWidth]))
 for(const [width,height] of [[390,844],[1280,720]]){
  await p.setViewportSize({width,height})
  assert.deepEqual(await p.locator("video").boundingBox(),{x:0,y:0,width,height})
 }
 await p.locator('video').evaluate(async v=>{v.muted=true;await v.play();v.currentTime=22.6})
 await p.waitForFunction(()=>{let v=document.querySelector('video');return !v.seeking&&v.currentTime>22.8&&v.readyState>=2})
 console.log('Playback and seek passed')
 assert.equal(await p.locator("a").evaluate(a=>getComputedStyle(a).opacity),"0")
 const link=new URL(await p.locator('a').getAttribute('href'),url)
 const partial=await fetch(link,{headers:{Range:'bytes=0-1'}})
 console.log('Range',partial.status,partial.headers.get('content-range'))
 assert.equal(partial.status,206)
 const res=await fetch(link)
 const hash=createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex')
 assert.equal(hash,createHash('sha256').update(fs.readFileSync('Digidex.mp4')).digest('hex'))
 console.log('Verified master',hash)
}finally{await browser.close()}
