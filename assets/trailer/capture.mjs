import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import os from 'node:os'
const profile=fs.mkdtempSync(os.tmpdir()+'/last-train-')
function run(request){
 const file=profile+'/request.json'
 fs.writeFileSync(file,JSON.stringify(request))
 return JSON.parse(execFileSync('digidex',['--profile',profile,'command','--input',file],{encoding:'utf8'})).data
}
const names=['Mara Voss','Elias Reed','Meridian Rail','Iris Chen','Leon Fischer','Nora Weiss','Vienna Central','Jonas Berg','Eva Lind','Felix Maas','Petra Klein','Night Express','Platform 7','Boarding pass']
const notes=['Courier at Meridian Rail. Last train from Vienna.','If Mara hands you a ticket, call me. Before the train leaves.','Night service from Vienna.','Dispatch supervisor.','Station manager.','Travel desk.','Main station.','Route planner.','Cross-border operations.','Transit liaison.','Operations director.','Overnight service.','Departure at 23:50.','Vienna Central. Platform 7.']
const records=names.map((name,i)=>run({action:'mutate',args:{record:{name,kind:({2:'organization',6:'organization',11:'product',12:'resource',13:'evidence'})[i]||'person',notes:notes[i],fields:i===13?{claim:'Travel manifest',source_document:'manifest.pdf'}:{},classification:'reported_claim',confidence:96-i,tags:i<2?['vienna','night-train']:[]}}}))
for(const [i,j,relationship] of [[1,0,'introduced'],[0,2,'works_for'],[0,3,'reports_to'],[0,4,'contact'],[0,5,'contact'],[0,6,'based_at'],[0,7,'contact'],[0,8,'contact'],[0,9,'contact'],[0,10,'reports_to'],[0,11,'assigned_to'],[0,12,'departs_from'],[0,13,'carries'],[3,2,'works_for'],[5,6,'works_for'],[1,13,'issued'],[11,2,'operated_by'],[4,6,'works_for'],[9,8,'contact']]){
 run({action:'mutate',args:{edge:{source:records[i].id,target:records[j].id,relationship,confidence:93,status:'active',verified:i!==0||j<7,evidence:[records[13].id],notes:i===1?'Elias introduced Mara at Vienna Central.':'Vienna night service.'}}})
}
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2,colorScheme:'dark'})
p.setDefaultTimeout(8000)
p.on('pageerror',e=>console.log(e.message))
await p.exposeFunction('readFixture',req=>{
 if(req.action==='dossier_conversations')return []
 if(req.action==='runtime_status')return {warnings:[]}
 if(req.action==='graph_benchmark')return {enabled:false}
 if(!['list','graph','dashboard','proposals','runtime_status','settings_get','history','edges','dossier_conversations','show','graph_benchmark'].includes(req.action))throw Error('Unexpected action '+req.action)
 return run(req)
})
await p.addInitScript(()=>{localStorage.setItem('theme','dark');window.__TAURI_INTERNALS__={invoke:(key,{request})=>window.readFixture(request)}})
await p.goto('http://127.0.0.1:1420')
const wait=ms=>p.waitForTimeout(ms)
const info={}
const shot=async(name,sel)=>{
 await wait(230)
 await p.screenshot({path:'ui/'+name+'.png'})
 if(sel)info[name]=await sel.boundingBox()
 fs.writeFileSync('ui/boxes.json',JSON.stringify(info,null,2))
}
const btn=name=>p.getByRole('button',{name,exact:true}).first()
await wait(1100)
console.log((await p.locator('body').innerText()).slice(0,350))
await p.locator('nav button').filter({hasText:'People'}).click()
await wait(900)
const search=p.getByPlaceholder('Search names and notes…')
await search.click()
await shot('people',search)
for (const q of ['M','Ma','Mar','Mara']){await search.fill(q);await wait(500);await shot(q,q!=='Mara'?null:p.locator('.entity-list button').filter({hasText:'Mara Voss'}).first())}
await p.locator('.entity-list button').filter({hasText:'Mara Voss'}).click()
await shot('profile',btn('Explore network'))
await btn('Explore network').click()
const card=n=>p.locator('.react-flow__node').filter({hasText:n})
await card('Elias Reed').waitFor()
await wait(750)
info.lines=await p.locator('.react-flow__edge-path').evaluateAll(paths=>paths.map(path=>{
 const points=[0,.5,1].map(q=>{const v=path.getPointAtLength(q*path.getTotalLength()).matrixTransform(path.getScreenCTM());return [v.x,v.y]})
 return {points,intro:path.closest('.react-flow__edge').getAttribute('aria-label')?.includes('introduced')}
}))
await shot('map',card('Elias Reed'))
const [x,y]=info.lines.find(l=>l.intro).points[1]
await p.mouse.click(x,y)
await shot('connection',card('Elias Reed'))
console.log(await p.locator('.react-flow__node').evaluateAll(ns=>ns.map(n=>[n.innerText,n.getBoundingClientRect().x,n.getBoundingClientRect().y])))
await card('Elias Reed').click()
await shot('reed',btn('Open dossier'))
await btn('Open dossier').click()
await wait(900);await shot('opened',p.locator('.graph-dossier h2'))
await p.locator('.graph-dossier').evaluate(n=>n.scrollIntoView())
await shot('note',p.locator('.graph-dossier p').first())
await browser.close()
fs.rmSync(profile,{recursive:true})
