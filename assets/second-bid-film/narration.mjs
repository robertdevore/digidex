// Natural pauses in the continuous Brian / Eleven v4 take, placed on picture cues.
// Each pair is [source boundary in seconds, destination in milliseconds].
const edits = [
  [0, 650], [4.06, 5530], [6.22, 9820], [8.70, 13600],
  [10.14, 16800], [11.78, 19500], [13.63, 24550], [15, 27300],
  [19.32, 33100], [21.66, 37000], [23.66, 41000],
  [25.65, 45400], [27.45, 50000]
]

export function voice(input) {
  const tracks = edits.map(([start, delay], i) => {
    const end = edits[i+1]?.[0] ?? 28.56
    return `[${input}:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,` +
      `afade=in:d=0.004,afade=out:st=${end-start-.012}:d=0.012,` +
      `adelay=${delay}:all=1[line${i}]`
  })
  const inputs = edits.map((_, i)=>`[line${i}]`).join('')
  tracks.push(inputs + `amix=inputs=${edits.length}:normalize=0,apad=whole_dur=53,` +
    'highpass=f=65,acompressor=threshold=0.13:ratio=2.2:attack=7:release=100:makeup=1.35,volume=5dB[vo]')
  return tracks.join(';')
}

export function mix(n) {
  return [
    voice(n),
    `[${n+1}:a]volume=0.92[mu]`,
    `[${n+2}:a]volume=0.40[fx]`,
    `[${n+3}:a]adelay=21500:all=1,volume=0.55[ui]`,
    '[vo][mu][fx][ui]amix=inputs=4:normalize=0:duration=first,volume=2.3dB,alimiter=limit=0.81:level=0:latency=1,atrim=duration=53,afade=t=out:st=52.5:d=0.5[a]'
  ].join(';')
}
