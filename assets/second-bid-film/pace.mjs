// Keep each reveal on its picture cue. Shorten held vowels without pitch shift,
// and cut a few long mid-sentence gaps in the isolated Sound performance.
export function voice(input) {
 const lines=[
  [.36,5.38,.36,1.14],[5.86,9.46,5.70,1.23],
  [10.18,13.67,10.12,1.16],[13.88,16.2,13.45,1.16],
  [16.87,19.48,17.04,1.18],[19.92,23,19.44,1.13],
  [24.82,26.79,24.82,1.08],[27.30,32.78,27.40,1.08],
  [33.16,36.58,33.08,1.16],[36.98,40.6,36.83,1.15],
  [41,44,41.04,1.1],[45.16,49,45.64,1.22],[49.8,52,49.96,1.12]
 ]
 const cuts=[[11.29,11.49],[20.58,20.86],[34.34,34.57],[38.02,38.37],[42.15,42.49],[47.48,47.71]]
 const filters=lines.map(([a,b,t,tempo],i)=>{
  const cut=cuts.find(([x])=>x>a&&x<b)
  const trim=(s,e)=> 'atrim=start='+s+':end='+e+',asetpts=PTS-STARTPTS,afade=in:d=0.015,afade=out:st='+(e-s-.02)+':d=0.02'
  const src='['+input+':a]'
  const take=cut?src+trim(a,cut[0])+'[left];'+src+trim(cut[1],b)+'[right];[left][right]concat=n=2:v=0:a=1':src+trim(a,b)
  return take+',rubberband=tempo='+tempo+':pitch=1:window=short,adelay='+Math.round(t*1000)+':all=1[line'+i+']'
 })
 filters.push(lines.map((_,i)=>'[line'+i+']').join('')+'amix=inputs='+lines.length+':normalize=0,apad=whole_dur=53,highpass=f=75,equalizer=f=3200:t=q:w=1:g=1.6,volume=22dB,acompressor=threshold=0.14:ratio=3:attack=5:release=100:makeup=1.4[vo]')
 return filters.join(';')
}
