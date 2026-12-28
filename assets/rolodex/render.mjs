import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createCanvas, loadImage, GlobalFonts, Path2D } = require(process.env.CANVAS_MODULE || '@napi-rs/canvas');
const file = name => new URL(name, import.meta.url);
const fontPath = process.env.DEPARTURE_MONO_FONT || path.join(os.homedir(), 'Library/Fonts/DepartureMono-Regular.otf');
if (!GlobalFonts.registerFromPath(fontPath, 'Departure')) throw new Error('Departure Mono font is required');

const width = 1920;
const height = 1080;
const canvas = createCanvas(width, height);
const ctx = canvas.getContext('2d');
const black = '#0c0d0e';
const ink = '#f1f1ed';
const gray = '#a9aaab';
const plates = Object.fromEntries(await Promise.all(['people', 'search', 'dossier', 'history', 'network'].map(async name => [
  name, await loadImage(file('plates/' + name + '.png').pathname),
])));
const edges = JSON.parse(fs.readFileSync(file('plates/edges.json')));
const motion = fs.readFileSync(file('motion.tsv'), 'utf8').trim().split('\n').map(line => line.split(/\s+/).map(Number));
if (motion.length !== 930 || motion.some((row, index) => row.length !== 10 || row[0] !== index || row.some(value => !Number.isFinite(value)))) {
  throw new Error('Expected all 930 ordered Bloodshot motion frames');
}

function rect(x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function label(text, x, y, size, color = ink, align = 'left') {
  ctx.font = size + 'px Departure';
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function headline(lines, x, y, size) {
  for (const [index, line] of lines.entries()) label(line, x, y + index * size * 1.16, size);
}

function logo(x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 1024, size / 1024);
  rect(44, 44, 936, 936, 195, '#161819', '#45464a');
  ctx.fillStyle = '#ffffff';
  ctx.fill(new Path2D('M285 255h200c178 0 275 99 275 257S663 769 485 769H285zm110 100v314h83c112 0 167-57 167-157s-55-157-167-157z'));
  ctx.fill(new Path2D('M658 200h170v170h-50V285L666 397l-36-36 112-111h-84z'));
  ctx.restore();
}

function atmosphere() {
  ctx.fillStyle = black;
  ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(1380, 508, 50, 1380, 508, 960);
  light.addColorStop(0, '#1b1d20');
  light.addColorStop(1, black);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#26272a';
  for (let y = 40; y < height; y += 40) {
    for (let x = 40; x < width; x += 40) ctx.fillRect(x, y, 1.4, 1.4);
  }
  rect(72, 72, 1776, 936, 27, null, '#282a2d');
}

function wordmark() {
  logo(110, 104, 52);
  label('DIGIDEX', 175, 139, 23);
}

function graphLine(points, progress, x, y, scale) {
  if (progress <= 0 || points.length < 2) return;
  const steps = progress * (points.length - 1);
  const last = Math.min(points.length - 1, Math.ceil(steps));
  ctx.beginPath();
  ctx.moveTo(x + points[0][0] * scale, y + points[0][1] * scale);
  for (let i = 1; i <= last; i += 1) {
    const f = Math.min(1, steps - i + 1);
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    ctx.lineTo(x + (ax + (bx - ax) * f) * scale, y + (ay + (by - ay) * f) * scale);
  }
  ctx.strokeStyle = '#ededed';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#eeeeee';
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function panel(plate, x, y, w, h, crop, route = 0) {
  ctx.save();
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 24;
  rect(x, y, w, h, 24, '#17181a');
  ctx.restore();
  ctx.save();
  rect(x, y, w, h, 24, '#161719', '#525356');
  ctx.clip();
  ctx.fillStyle = '#202124';
  ctx.fillRect(x, y, w, 39);
  for (let i = 0; i < 3; i += 1) rect(x + 23 + i * 18, y + 16, 8, 8, 4, ['#77787a', '#5f6062', '#474849'][i]);
  label('Digidex', x + w / 2, y + 25, 14, gray, 'center');
  const [sx, sy, sw, sh] = crop;
  ctx.drawImage(plate, sx * 2, sy * 2, sw * 2, sh * 2, x, y + 39, w, h - 39);
  if (route > 0) {
    const introduced = edges.find(edge => edge.label?.includes('introduced'));
    if (introduced) {
      ctx.save();
      ctx.translate(x, y + 39);
      ctx.scale(w / sw, (h - 39) / sh);
      graphLine(introduced.points, route, -sx, -sy, 1);
      ctx.restore();
    }
  }
  ctx.restore();
  rect(x, y, w, h, 24, null, '#54565a');
}

function card(x, y, title, type, abbreviation, opacity, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = opacity;
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 15;
  const material = ctx.createLinearGradient(0, 0, 520, 146);
  material.addColorStop(0, '#2d2e30');
  material.addColorStop(1, '#17181b');
  rect(0, 0, 515, 146, 23, material, '#6c6d71');
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  rect(25, 27, 89, 91, 15, '#191a1d', '#4b4c50');
  label(abbreviation, 69, 82, 27, ink, 'center');
  label(title, 142, 69, 32);
  label(type, 142, 106, 18, gray);
  ctx.restore();
}

function opening(enter, a, b, c) {
  headline(['Your digital', 'Rolodex.'], 118, 464, 90);
  graphLine([[1010, 745], [1192, 745], [1320, 664], [1600, 664]], c * 0.94, 0, 0, 1);
  card(1154 + (1 - a) * 270, 293 + (1 - a) * 105, 'Field Kit', 'PRODUCT', 'FK', a, 0.12 - a * 0.026);
  card(1084 + (1 - b) * 282, 441 + (1 - b) * 95, 'Alder Studio', 'ORGANIZATION', 'AS', b, 0.05 - b * 0.035);
  card(1023 + (1 - c) * 300, 593 + (1 - c) * 45, 'Mara Chen', 'PERSON', 'MC', c, -0.06);
  ctx.globalAlpha = enter;
  label('People. Projects. Connections.', 122, 686, 28, gray);
  ctx.globalAlpha = 1;
}

function appShowcase(shot, frame, camera, route, enter) {
  const left = 118;
  const y = 440 - (1 - enter) * 24;
  const slide = (1 - enter) * 65;
  let crop;
  if (shot === 1) {
    headline(['Find the', 'right person.'], left, y, 57);
    const name = frame < 174 ? 'people' : frame < 225 ? 'search' : 'dossier';
    crop = [225 + camera * 14, 5 + camera * 18, 1175 - camera * 34, 772 - camera * 22];
    panel(plates[name], 625 + slide, 155, 1192, 822, crop);
    if (name === 'search') {
      rect(663 + slide, 277, 348, 45, 9, null, '#bababb');
    }
  } else if (shot === 2) {
    headline(['Pick up where', 'you left off.'], left, y, 60);
    crop = [520 + camera * 12, 310 + camera * 30, 640 - camera * 16, 644 - camera * 16];
    panel(plates.history, 820 + slide, 122, 850, 895, crop);
  } else {
    headline(['See who’s', 'connected.'], left, y, 64);
    crop = [367 + camera * 52, 313 + camera * 14, 880 - camera * 56, 500 - camera * 32];
    panel(plates.network, 612 + slide, 192, 1205, 724, crop, route);
  }
}

function audience(a, b, c) {
  label('For work. For life.', 960, 384, 81, ink, 'center');
  const cells = [
    { text: 'Clients', subtitle: 'Projects and follow-ups', x: 166, progress: a },
    { text: 'Investments', subtitle: 'People and companies', x: 702, progress: b },
    { text: 'Community', subtitle: 'Groups and shared plans', x: 1238, progress: c },
  ];
  for (const { text, subtitle, x, progress } of cells) {
    const y = 487 - (1 - progress) * 59;
    ctx.globalAlpha = progress;
    rect(x, y, 510, 196, 24, '#202124', '#535458');
    ctx.strokeStyle = '#dedede';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 44, y + 54);
    ctx.lineTo(x + 60, y + 38);
    ctx.lineTo(x + 76, y + 54);
    ctx.stroke();
    label(text, x + 40, y + 108, 40);
    label(subtitle, x + 40, y + 154, 23, gray);
  }
  ctx.globalAlpha = c;
  label('Your records stay on your Mac.', 960, 829, 34, gray, 'center');
  ctx.globalAlpha = 1;
}

function closing(enter, focus) {
  const offset = (1 - enter) * 45;
  logo(865, 245 + offset, 190);
  label('Digidex', 960, 581 + offset, 140, ink, 'center');
  rect(730, 654 + offset, 460, 78, 17, '#ededed');
  label('Download for macOS', 960, 704 + offset, 30, '#111214', 'center');
  label('github.com/robertdevore/digidex', 960, 796 + offset, 26, gray, 'center');
  if (focus > 0) {
    ctx.globalAlpha = focus;
    label('v0.1.0', 960, 865 + offset, 19, gray, 'center');
    ctx.globalAlpha = 1;
  }
}

function draw(row) {
  const [frame, shot, enter, a, b, c, camera, focus, route, show] = row;
  atmosphere();
  if (shot !== 5) wordmark();
  ctx.save();
  ctx.globalAlpha = Math.max(0.25, show);
  if (shot === 0) opening(enter, a, b, c);
  else if (shot <= 3) appShowcase(shot, frame, camera, route, enter);
  else if (shot === 4) audience(a, b, c);
  else closing(enter, focus);
  ctx.restore();
}

const stills = process.argv.includes('--stills');
if (stills) {
  fs.mkdirSync(file('build/'), { recursive: true });

  for (const i of [89, 160, 230, 430, 580, 730, 909]) {
    draw(motion[i]);
    fs.writeFileSync(file('build/frame-' + i + '.png'), canvas.toBuffer('image/png'));
  }
} else {
  const ffmpeg = spawn('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', width + 'x' + height, '-framerate', '30', '-i', 'pipe:0',
    '-i', file('audio/voice.mp3').pathname, '-i', file('audio/score.flac').pathname,
    '-filter_complex', "[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=180:all=1,highpass=f=70,acompressor=threshold=0.09:ratio=3:attack=6:release=115:makeup=2.8,apad[v];[2:a]aresample=48000,volume=0.25,afade=t=out:st=28.65:d=2.15[m];[v][m]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.88:level=0[a]",
    '-map', '0:v', '-map', '[a]', '-t', '31', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17',
    '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', file('Digidex-Rolodex.mp4').pathname,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = once(ffmpeg, 'close');
  for (const row of motion) {
    draw(row);
    if (!ffmpeg.stdin.write(canvas.data())) await once(ffmpeg.stdin, 'drain');
  }
  ffmpeg.stdin.end();
  const [status] = await closed;
  if (status !== 0) throw new Error('FFmpeg exited ' + status);
}
