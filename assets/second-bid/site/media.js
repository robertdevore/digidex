// Serve single byte ranges for players that probe the MP4 before starting.
export default {
 async fetch(request,env){
  const range=request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/i)
  const res=await env.ASSETS.fetch(new Request(request.url,{method:request.method}))
  if(!res.ok)return res
  const headers=new Headers(res.headers)
  headers.set('Accept-Ranges','bytes')
  if(!range||request.method!=='GET')return new Response(res.body,{status:res.status,headers})
  const data=await res.arrayBuffer(),size=data.byteLength
  const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),size-1):size-1
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
  headers.set('Content-Length',String(end-start+1))
  return new Response(data.slice(start,end+1),{status:206,headers})
 }
}
