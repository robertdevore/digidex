import {execFileSync} from 'node:child_process'
import {mix} from './narration.mjs'
execFileSync('ffmpeg', ['-v','error','-xerror','-y','-i','Digidex.mp4',
  '-i','take-v4.mp3','-i','noir.wav','-i','foley.wav','-i','trace.wav',
  '-filter_complex',mix(1),'-map','0:v:0','-map','[a]','-c:v','copy',
  '-c:a','aac','-b:a','256k','-ar','48000','-ac','2','-movflags','+faststart',
  'build/review.mp4'],{stdio:'inherit'})
