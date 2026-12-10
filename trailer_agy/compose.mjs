/**
 * Frame-accurate 1920x1080 @ 30fps Motion-Graphics Trailer Compositor.
 * 1. Extracts captured .webm clips into JPEG frame sequences in trailer_agy/frames/
 * 2. Renders all 1,620 frames (54.0s) through stage.html in headless Chromium
 * 3. Pipes frames directly to FFmpeg + mixes soundtrack_final.m4a -> trailer_agy/REBOOT_TRAILER.mp4
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const FPS = 30;
const DURATION = 54.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION);
const CLIPS_DIR = path.resolve('trailer_agy/clips');
const FRAMES_DIR = path.resolve('trailer_agy/frames');
const STAGE_URL = 'file:///' + path.resolve('trailer_agy/stage.html').replace(/\\/g, '/');
const AUDIO_PATH = path.resolve('trailer_agy/soundtrack_final.m4a');
const OUT_MP4 = path.resolve('trailer_agy/REBOOT_TRAILER.mp4');

function extractAllClips() {
  fs.mkdirSync(FRAMES_DIR, { recursive: true });
  const files = fs.readdirSync(CLIPS_DIR).filter((f) => f.endsWith('.webm'));
  const manifest = {};
  for (const file of files) {
    const name = file.replace(/\.webm$/, '');
    const outDir = path.join(FRAMES_DIR, name);
    const existing = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter((x) => x.endsWith('.jpg')).length : 0;
    if (existing > 60) {
      manifest[name] = { count: existing };
      continue;
    }
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });
    console.log(`🎞️  Extracting 30fps frames for ${name}...`);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        path.join(CLIPS_DIR, file),
        '-vf',
        'fps=30,scale=1920:1080',
        '-q:v',
        '3',
        path.join(outDir, '%04d.jpg'),
      ],
      { stdio: 'ignore' },
    );
    const count = fs.readdirSync(outDir).filter((x) => x.endsWith('.jpg')).length;
    manifest[name] = { count };
    console.log(`   -> ${count} frames (${(count / 30).toFixed(1)}s)`);
  }
  return manifest;
}

async function main() {
  const manifest = extractAllClips();
  console.log(`\n🚀 Rendering ${TOTAL_FRAMES} frames (1920x1080 @ ${FPS}fps) -> ${OUT_MP4}...`);

  const ffmpeg = spawn(
    'ffmpeg',
    [
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-framerate',
      String(FPS),
      '-i',
      '-',
      '-i',
      AUDIO_PATH,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'copy',
      '-shortest',
      '-movflags',
      '+faststart',
      OUT_MP4,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] },
  );

  let ffErr = '';
  ffmpeg.stderr.on('data', (chunk) => {
    ffErr += chunk.toString();
  });

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(STAGE_URL, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    const tStart = Date.now();
    for (let f = 0; f < TOTAL_FRAMES; f++) {
      const t = f / FPS;
      await page.evaluate(
        ([time, man]) => window.renderTrailerFrame(time, man),
        [t, manifest],
      );
      let buf = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          buf = await page.screenshot({ type: 'jpeg', quality: 92 });
          break;
        } catch (err) {
          if (attempt === 2) throw err;
          await new Promise((r) => setTimeout(r, 150));
        }
      }
      const ok = ffmpeg.stdin.write(buf);
      if (!ok) await new Promise((r) => ffmpeg.stdin.once('drain', r));
      if ((f + 1) % 150 === 0 || f === TOTAL_FRAMES - 1) {
        const pct = (((f + 1) / TOTAL_FRAMES) * 100).toFixed(0);
        const sec = ((Date.now() - tStart) / 1000).toFixed(1);
        console.log(`   Rendered ${f + 1}/${TOTAL_FRAMES} frames (${pct}%) in ${sec}s`);
      }
    }
  } finally {
    await browser.close();
  }

  ffmpeg.stdin.end();
  const code = await new Promise((resolve) => ffmpeg.on('close', resolve));
  if (code !== 0) {
    console.error('FFmpeg failed:\n', ffErr.slice(-1200));
    process.exit(1);
  }
  const mb = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(1);
  console.log(`\n🎉 FINAL TRAILER READY: ${OUT_MP4} (${mb} MB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
