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
const names=['Alden Group','Nina Park','Calder Hotels','Luca Bell','Iva Moss','Wren Price','Atlas Capital','Jon Lowe','Rhea Lane','Vic Grant','Pia Zhou','Linen supply','London office','Tender notice']
const notes=['Competitor. Bidding for the Calder Hotels contract.','Calder wants a second bid. Breakfast at eight.','Client since 2019.','Finance director.','Operations lead.','Buyer.','Investment partner.','Associate.','Regional director.','Advisor.','Analyst.','Supply agreement.','Mayfair.','Calder Hotels. Bids close Friday.']
const records=names.map((name,i)=>run({action:'mutate',args:{record:{name,kind:({0:'organization',2:'organization',6:'organization',11:'product',12:'resource',13:'evidence'})[i]||'person',notes:notes[i],fields:i===13?{claim:'Calder supply contract',source_document:'tender.pdf'}:{},classification:'reported_claim',confidence:96-i,tags:i<2?['calder','procurement']:[]}}}))
for(const [i,j,relationship] of [[1,0,'advises'],[0,2,'pitching'],[3,0,'works_for'],[0,4,'contact'],[0,5,'contact'],[0,6,'partner'],[0,7,'contact'],[0,8,'contact'],[0,9,'contact'],[10,0,'works_for'],[0,11,'assigned_to'],[0,12,'based_at'],[0,13,'bid'],[3,2,'works_for'],[5,6,'works_for'],[1,13,'reviewed'],[11,2,'operated_by'],[4,6,'works_for'],[9,8,'contact']]){
 run({action:'mutate',args:{edge:{source:records[i].id,target:records[j].id,relationship,confidence:93,status:'active',verified:i!==0||j<7,evidence:[records[13].id],notes:i===1?'Nina advises Alden on procurement.':'Calder Hotels supply contract.'}}})
}
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2,colorScheme:'dark'})
p.setDefaultTimeout(60000)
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
await p.locator('nav button').filter({hasText:'Organizations'}).click()
await wait(900)
const search=p.getByPlaceholder('Search names and notes…')
await search.click()
await shot('companies',search)
for (const q of ['A','Al','Ald','Alde','Alden']){await search.fill(q);await wait(500);await shot(q,q!=='Alden'?null:p.locator('.entity-list button').filter({hasText:'Alden Group'}).first())}
await p.locator('.entity-list button').filter({hasText:'Alden Group'}).click()
await shot('profile',btn('Explore network'))
await btn('Explore network').click()
const card=n=>p.locator('.react-flow__node').filter({hasText:n})
await card('Nina Park').waitFor({timeout:30000})
await wait(750)
info.lines=await p.locator('.react-flow__edge-path').evaluateAll(paths=>paths.map(path=>{
 const points=[0,.5,1].map(q=>{const v=path.getPointAtLength(q*path.getTotalLength()).matrixTransform(path.getScreenCTM());return [v.x,v.y]})
 return {points,intro:path.closest('.react-flow__edge').getAttribute('aria-label')?.includes('advises')}
}))
info.origin=await card('Alden Group').boundingBox()
await shot('map',card('Nina Park'))
const [x,y]=info.lines.find(l=>l.intro).points[1]
await p.mouse.click(x,y)
await shot('connection',card('Nina Park'))
const n=info.connection
const a=n.x+85,b=n.y+28
await p.mouse.move(a,b)
await p.mouse.down()
for(let i=0;i<=32;i++){
 const t=i/32,k=t*t*(3-2*t)
 await p.mouse.move(a+(500-a)*k,b+(590-b)*k-40*Math.sin(Math.PI*t))
 await wait(50)
 await p.screenshot({path:'ui/drag'+i+'.png',clip:{x:240,y:301,width:1180,height:599}})
}
await p.mouse.up()
await shot('moved',card('Nina Park'))
console.log(await p.locator('.react-flow__node').evaluateAll(ns=>ns.map(n=>[n.innerText,n.getBoundingClientRect().x,n.getBoundingClientRect().y])))
await card('Nina Park').click()
await shot('park',btn('Open dossier'))
await btn('Open dossier').click()
await wait(900);await shot('opened',p.locator('.graph-dossier h2'))
await p.locator('.graph-dossier').evaluate(n=>n.scrollIntoView())
await shot('note',p.locator('.graph-dossier p').first())
await browser.close()
fs.rmSync(profile,{recursive:true})
