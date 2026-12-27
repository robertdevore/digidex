import {size, step} from './length.js'
export default {
 async fetch(request,env,ctx){
  if(new URL(request.url).pathname!=='/Digidex.mp4')return env.ASSETS.fetch(request)
  const r=request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/i)
  const start=r?Number(r[1]):0,end=r?.[2]?Math.min(Number(r[2]),size-1):size-1
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
  const headers=new Headers({'Accept-Ranges':'bytes','Content-Type':'video/mp4','Cache-Control':'public, max-age=600','Content-Length':String(end-start+1)})
  if(r)headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
  const options={status:r?206:200,headers}
  if(request.method==='HEAD')return new Response(null,options)
  const stream=new FixedLengthStream(end-start+1)
  const writer=stream.writable.getWriter()
  ctx.waitUntil((async()=>{
   try{
    for(let i=Math.floor(start/step);i<=Math.floor(end/step);i++){
     const url=new URL('/part'+i+'.bin',request.url)
     const res=await env.ASSETS.fetch(new Request(url))
     if(!res.ok)throw Error('Missing video chunk')
     const data=new Uint8Array(await res.arrayBuffer())
     await writer.write(data.subarray(Math.max(0,start-i*step),end+1-i*step))
    }
    await writer.close()
   }catch(e){await writer.abort(e)}
  })())
  return new Response(stream.readable,options)
 }
}
