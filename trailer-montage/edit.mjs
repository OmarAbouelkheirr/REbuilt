import { spawn } from 'node:child_process';
import { access, mkdir, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import sharp from 'sharp';
import { writeScore } from './music.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const work = join(root, 'work');
const capture = join(root, 'capture');
const output = join(root, 'export');
await Promise.all([mkdir(work, { recursive: true }), mkdir(output, { recursive: true })]);
const tools = join(root, 'tools');
const release = (await readdir(tools, { withFileTypes: true })).find((item) => item.isDirectory() && item.name.startsWith('ffmpeg'));
const ffmpeg = join(tools, release.name, 'bin', 'ffmpeg.exe');
const W = 1920;
const H = 1080;
const fps = 30;
const teal = '#73ffe0';
const amber = '#ffbb64';

// Frames are the edit timebase. A framing value of 0.5 centers a digital push on the image.
const timeline = [
  { source: 'traffic', start: 6, frames: 50, tag: 'MERIDIAN  /  SIGNAL ACQUIRED', title: 'EVERYTHING RAN', emphasis: 'ON CODE.', tone: teal, enter: 'scan' },
  { source: 'blackout', frames: 68, tag: 'GRID STATUS  /  OFFLINE', title: 'THEN THE GRID', emphasis: 'WENT DARK.', tone: '#ff806a', enter: 'crash' },
  { source: 'arrival', frames: 77, tag: 'HOME VALLEY', title: 'ONE CAMP', emphasis: 'STILL STANDS.', tone: amber, enter: 'dip' },
  { source: 'cards', second: 'cards-fixed', frames: 96, tag: 'CART-1  /  COMMAND SEQUENCE', title: 'REORDER THE COMMANDS', tone: teal, enter: 'scan' },
  { source: 'code', frames: 84, tag: 'REBOOT SCRIPT', title: 'TURN CARDS INTO CODE', tone: teal, focus: [0.82, 0.46], enter: 'sweep' },
  { source: 'code-run', frames: 43, tag: 'CART-1  /  LIVE PROGRAM', title: 'RUN IT.', tone: teal, focus: [0.88, 0.73], enter: 'hit' },
  { source: 'hauler', frames: 64, tag: 'SALVAGE ROUTE', title: 'WATCH IT', emphasis: 'WORK.', tone: amber, enter: 'sweep' },
  { source: 'manual', frames: 74, tag: 'REFERENCE  /  FIELD MANUAL', title: 'LOOK UP THE LOGIC', tone: amber, side: 'right', focus: [0.63, 0.49], enter: 'scan' },
  { source: 'fleet', frames: 65, tag: 'CAMP REPORT  /  FLEET & CODE', title: 'TRACE YOUR AUTOMATION', tone: teal, side: 'right', focus: [0.49, 0.43], enter: 'sweep' },
  { source: 'build', frames: 74, tag: 'BUILD MENU', title: 'BUILD WHAT THE CAMP NEEDS', tone: amber, side: 'right', focus: [0.5, 0.46], enter: 'hit' },
  { source: 'construction', frames: 68, tag: 'HOME VALLEY  /  CONSTRUCTION', title: 'FROM SCRAP TO SOLAR', tone: amber, enter: 'sweep' },
  { source: 'solar', frames: 68, tag: 'ENERGY INFRASTRUCTURE', title: 'POWER THE VALLEY', tone: amber, enter: 'sweep' },
  { source: 'economy', frames: 94, tag: 'CAMP REPORT  /  ECONOMY', title: 'BALANCE POWER AND WATER', tone: teal, side: 'right', focus: [0.55, 0.47], enter: 'scan' },
  { source: 'camp', frames: 74, tag: 'HOME VALLEY  /  FREE PLAY', title: 'KEEP THE CAMP ALIVE', tone: teal, enter: 'sweep' },
  { source: 'drive', start: 6, frames: 84, tag: 'SCOUT BUGGY', title: 'SCOUT BEYOND THE CAMP', tone: amber, enter: 'hit' },
  { source: 'hub', frames: 108, endCard: true, tone: amber, enter: 'dip' },
  { source: 'handoff', frames: 65, handoff: true, tone: teal, enter: 'dip' },
];

const escapes = new Map([['&', '&amp;'], ['<', '&lt;'], ['>', '&gt;'], ['"', '&quot;']]);
const xml = (s) => s.replace(/[&<>"]/g, (char) => escapes.get(char));
const rect = (x, y, width, height, fill, alpha = 1) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" opacity="${alpha}"/>`;
function type(text, x, y, size, fill, options = {}) {
  const { align = 'start', tracking = 0, mono = false, outline = false } = options;
  return `<text x="${x}" y="${y}" text-anchor="${align}" fill="${fill}" font-family="${mono ? 'Consolas, monospace' : 'Bahnschrift, Arial, sans-serif'}" font-size="${size}" font-weight="${mono ? '600' : '800'}" letter-spacing="${tracking}"${outline ? ' paint-order="stroke" stroke="#081319" stroke-opacity=".35" stroke-width="4"' : ''}>${xml(text)}</text>`;
}
function sheet(inner, width = W, height = H) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inner}</svg>`);
}
async function graphic(shot, index) {
  const color = shot.tone ?? teal;
  let g;
  if (shot.endCard) {
    g = `<defs><radialGradient id="shade"><stop offset="0" stop-color="#101915" stop-opacity=".62"/><stop offset="1" stop-color="#071019" stop-opacity=".10"/></radialGradient></defs>`
      + rect(0, 0, W, H, 'url(#shade)')
      + '<path d="M535 644H1385 M535 642v-25 M1385 642v-25" fill="none" stroke="#ffbb64" stroke-width="2" opacity=".86"/>'
      + type('REBOOT', 960, 600, 174, '#fff5e5', { align: 'middle', tracking: 16, outline: true })
      + type('CODE THE REBUILD', 960, 704, 34, amber, { align: 'middle', tracking: 8, mono: true });
  } else if (shot.handoff) {
    g = rect(638, 835, 644, 79, '#091519', 0.94)
      + rect(638, 835, 644, 3, teal)
      + type('GAMEPLAY', 960, 888, 32, '#eafff9', { align: 'middle', tracking: 7, mono: true });
  } else if (shot.second) {
    g = rect(957, 0, 6, H, '#122228', 0.87)
      + rect(62, 76, 370, 47, '#222525', 0.94) + rect(62, 76, 5, 47, '#ff8d75')
      + type('01   SHUFFLED ORDER', 82, 108, 22, '#ffe5da', { mono: true, tracking: 2 })
      + rect(1486, 76, 372, 47, '#142e2a', 0.95) + rect(1853, 76, 5, 47, teal)
      + type('02   CORRECTED ORDER', 1837, 108, 22, '#e4fff6', { align: 'end', mono: true, tracking: 2 })
      + rect(448, 914, 1024, 103, '#0a181d', 0.92)
      + rect(448, 914, 1024, 3, color)
      + type(shot.title, 960, 980, 55, '#f5f8f2', { align: 'middle', tracking: 1.5 });
  } else {
    const right = shot.side === 'right';
    const ui = Boolean(shot.focus);
    const x = right ? 1855 : 85;
    const align = right ? 'end' : 'start';
    const short = shot.title.length < 18;
    const label = type(shot.tag, x, shot.emphasis ? 798 : 886, 23, color, { align, mono: true, tracking: 3 });
    const shade = `<defs><linearGradient id="lower" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#091217" stop-opacity="0"/><stop offset=".63" stop-color="#091217" stop-opacity="${ui ? '.36' : '.72'}"/><stop offset="1" stop-color="#091217" stop-opacity=".91"/></linearGradient></defs>`;
    g = shade + rect(0, ui ? 845 : 693, W, ui ? 235 : 387, 'url(#lower)')
      + rect(right ? 1773 : 85, shot.emphasis ? 754 : 850, 82, 3, color)
      + label
      + type(shot.title, x, shot.emphasis ? 897 : 970, short ? 83 : 68, '#f4f4e8', { align, outline: true })
      + (shot.emphasis ? type(shot.emphasis, x, 987, 96, color, { align, outline: true }) : '');
  }
  const file = join(work, `graphic-${index}.png`);
  await sharp(sheet(g)).png().toFile(file);
  return file;
}

const wipeFile = join(work, 'wipe.png');
await sharp(sheet(
  '<path d="M66 0H220L156 1080H2Z" fill="#14272f" opacity=".47"/>'
  + '<path d="M222 0H265L201 1080H158Z" fill="#4ac5bb" opacity=".62"/>'
  + '<path d="M267 0H277L213 1080H203Z" fill="#d5fff3" opacity=".92"/>'
  + '<path d="M278 0H334L270 1080H214Z" fill="#b3f5e3" opacity=".17"/>',
  336, H,
)).png().toFile(wipeFile);

async function command(args) {
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', ...args], { stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (status) => status === 0 ? resolve() : reject(new Error(`FFmpeg exited with ${status}`)));
  });
}

async function video(shot, index) {
  const file = join(work, `cut-${String(index).padStart(2, '0')}.mp4`);
  const args = ['-y', '-filter_complex_threads', '3'];
  const timelineFrames = shot.frames;
  const secs = timelineFrames / fps;
  const art = await graphic(shot, index);
  let filter = [];
  const grade = shot.focus || shot.handoff || shot.second
    ? 'eq=contrast=1.022:saturation=1.055:brightness=-0.012'
    : 'eq=contrast=1.12:saturation=1.14:brightness=-0.018:gamma=1.06,colorbalance=bs=0.025:rs=-0.012:rh=0.028';
  let artIndex = 1;
  if (shot.second) {
    args.push('-loop', '1', '-framerate', '30', '-i', join(capture, `${shot.source}.png`));
    args.push('-loop', '1', '-framerate', '30', '-i', join(capture, `${shot.second}.png`));
    artIndex = 2;
    filter = [
      '[0:v]crop=600:674:829:55,scale=960:1080:flags=lanczos,setsar=1,eq=brightness=-0.03:saturation=0.94[l]',
      '[1:v]crop=600:674:829:55,scale=960:1080:flags=lanczos,setsar=1[r]',
      '[l][r]hstack,setsar=1[base]',
    ];
  } else if (shot.focus) {
    args.push('-i', join(capture, `${shot.source}.png`));
    const [cx, cy] = shot.focus ?? [0.5, 0.5];
    const zoom = shot.handoff ? '1' : `1.01+0.057*on/${timelineFrames}`;
    filter.push(`[0:v]scale=3840:2160:flags=lanczos,zoompan=z='${zoom}':x='(iw-iw/zoom)*${cx}':y='(ih-ih/zoom)*${cy}':d=${timelineFrames}:s=${W}x${H}:fps=${fps},${grade},setsar=1[base]`);
  } else {
    const sequence = join(capture, shot.source);
    const start = shot.start ?? 0;
    const frames = (await readdir(sequence)).filter((name) => /^\d{4}\.jpg$/.test(name) && Number(name.slice(0, 4)) >= start).length;
    if (frames < 10) throw new Error(`Too few frames in ${sequence}`);
    const rate = (frames - 1) / (secs - 0.1);
    args.push('-framerate', String(rate), '-start_number', String(start), '-i', join(sequence, '%04d.jpg'));
    filter.push(`[0:v]tpad=stop_mode=clone:stop_duration=0.20,framerate=fps=30:interp_start=0:interp_end=255:scene=100,scale=${W}:${H}:flags=lanczos,${grade},setsar=1[base]`);
  }
  args.push('-loop', '1', '-framerate', '30', '-i', art);
  const showAt = shot.endCard ? 0.36 : shot.handoff ? 0.0 : 0.16;
  const hideAt = shot.handoff ? 0.9 : secs + 1;
  filter.push(`[${artIndex}:v]format=rgba,fade=t=in:st=${showAt}:d=0.24:alpha=1,fade=t=out:st=${hideAt}:d=0.24:alpha=1[art]`);
  const fly = shot.endCard || shot.handoff || shot.second ? '0' : `if(lt(t,${showAt + 0.42}),-92*pow(1-max(0,(t-${showAt})/0.42),3),0)`;
  filter.push(`[base][art]overlay=x='${fly}':y=0[captioned]`);
  let end = 'captioned';
  if (['sweep', 'scan'].includes(shot.enter)) {
    args.push('-loop', '1', '-framerate', '30', '-i', wipeFile);
    filter.push(`[${end}][${artIndex + 1}:v]overlay=x='if(lte(t,0.25),-335+(W+335)*t/0.25,-336)':y=0:enable='lte(t,0.25)'[swept]`);
    end = 'swept';
  }
  if (shot.enter === 'crash') {
    filter.push(`[${end}]negate=enable='between(n,1,2)',rgbashift=rh=15:bh=-16:enable='between(n,1,6)',drawbox=color=#ff583a@0.17:t=fill:enable='between(n,3,6)'[crashed]`);
    end = 'crashed';
  } else if (shot.enter === 'hit') {
    filter.push(`[${end}]drawbox=color=#fff3d8@0.35:t=fill:enable='between(n,0,1)',drawbox=color=#8ef1dc@0.13:t=fill:enable='eq(n,2)'[hit]`);
    end = 'hit';
  } else if (shot.enter === 'dip') {
    filter.push(`[${end}]fade=t=in:st=0:d=${shot.endCard ? 0.28 : 0.17}[dipped]`);
    end = 'dipped';
  }
  filter.push(`[${end}]format=yuv420p[out]`);
  await command([...args, '-filter_complex', filter.join(';'), '-map', '[out]', '-an',
    '-frames:v', String(timelineFrames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17',
    '-threads', '5', '-r', '30', file]);
  console.log(`Cut ${index + 1}/${timeline.length} — ${shot.source}`);
  return file;
}

const cutsOnly = process.argv.includes('--cuts-only');
const selected = process.argv.slice(2).filter((word) => word !== '--cuts-only');
const allFiles = [];
for (const [index, shot] of timeline.entries()) {
  const filename = join(work, `cut-${String(index).padStart(2, '0')}.mp4`);
  if (!selected.length || selected.includes(shot.source)) {
    allFiles.push(await video(shot, index));
  } else if (!cutsOnly) {
    await access(filename);
    allFiles.push(filename);
  }
}
if (cutsOnly) process.exit(0);
const cuts = [];
let frame = 0;
for (const shot of timeline) {
  cuts.push(frame / fps);
  frame += shot.frames;
}
const duration = frame / fps;
const playlist = join(work, 'edit.ffconcat');
await writeFile(playlist, 'ffconcat version 1.0\n' + allFiles.map((file) => `file '${file.replaceAll('\\', '/').replaceAll("'", "'\\''")}'`).join('\n') + '\n');
const audio = join(work, 'score.wav');
await writeScore(audio, duration, cuts);
const destination = join(output, 'REBOOT-Hackathon-Trailer.mp4');
await command(['-y', '-f', 'concat', '-safe', '0', '-i', playlist, '-i', audio, '-map', '0:v:0', '-map', '1:a:0',
  '-c:v', 'copy', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=8', '-ar', '48000', '-c:a', 'aac', '-b:a', '256k',
  '-t', String(duration), '-movflags', '+faststart', '-metadata', 'title=REBOOT — Hackathon Trailer', destination]);
await command(['-y', '-ss', String(cuts.at(-2) + 1.15), '-i', destination, '-frames:v', '1', '-update', '1', join(output, 'REBOOT-Trailer-Cover.jpg')]);
console.log(destination, `${duration.toFixed(2)} seconds`);
