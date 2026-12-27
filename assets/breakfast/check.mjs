import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const url=readFileSync('deploy.log','utf8').match(/https:\/\/digidex-breakfast-test\.[\w.-]+\.workers\.dev/)[0]
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 await page.goto(url)
 await page.waitForFunction(()=>document.querySelector('video').readyState>=2)
 const video=page.locator('video')
 assert.deepEqual(await video.evaluate(v=>[v.duration,v.videoWidth,v.videoHeight,v.loop]),[5,1280,720,true])
 await video.evaluate(async v=>{v.muted=true;await v.play();v.currentTime=4.6})
 await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused&&!v.seeking&&v.currentTime>.05&&v.currentTime<1})
 const response=await fetch(new URL('/Breakfast.mp4',url))
 assert.ok(response.ok && readFileSync('public/Breakfast.mp4').equals(Buffer.from(await response.arrayBuffer())))
 console.log(url,'Verified duration, loop, seek and full file')
}finally{await browser.close()}
