import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const text = fs.readFileSync(new URL('./narration.txt', import.meta.url), 'utf8').trim();
const build = new URL('./build/', import.meta.url);
fs.mkdirSync(build, { recursive: true });
const key = process.env.ELEVENLABS_API_KEY || execFileSync('security', [
  'find-generic-password', '-s', 'kujo-videoops-elevenlabs', '-a', 'videoops', '-w',
], { encoding: 'utf8' }).trim();
const voice = 'nPczCjzI2devNBz1zQrb';
const response = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + voice + '/with-timestamps?output_format=mp3_44100_192', {
  method: 'POST',
  headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
  body: JSON.stringify({ model_id: 'eleven_v4', text }),
});
if (!response.ok) throw new Error('ElevenLabs HTTP ' + response.status);
const { audio_base64: audio, alignment } = await response.json();
if (!audio || !alignment) throw new Error('Narration or alignment missing');
fs.writeFileSync(new URL('voice.mp3', build), Buffer.from(audio, 'base64'));
fs.writeFileSync(new URL('alignment.json', build), JSON.stringify(alignment));
const joined = alignment.characters.join('');
for (const paragraph of text.split('\n\n')) {
  const prefix = paragraph.split('. ')[0];
  const offset = joined.indexOf(prefix);
  if (offset < 0) throw new Error('Could not find narration timing for ' + prefix);
  console.log(alignment.character_start_times_seconds[offset].toFixed(2), paragraph);
}
console.log('Narration ends at', alignment.character_end_times_seconds.at(-1));
