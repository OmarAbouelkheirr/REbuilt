/**
 * Standalone 1920x1080 gameplay & UI capture script for the REBOOT trailer.
 * Runs completely inside trailer_agy/ without modifying any game source files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const URL = 'http://localhost:5174/game.html';
const OUT_DIR = path.resolve('trailer_agy/clips');
fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withRecording(browser, clipName, fn) {
  const finalPath = path.join(OUT_DIR, `${clipName}.webm`);
  if (fs.existsSync(finalPath) && fs.statSync(finalPath).size > 200_000) {
    console.log(`⏭️  Skipping existing clip: ${clipName}`);
    return;
  }
  console.log(`\n🎬 Recording clip: ${clipName}...`);
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: OUT_DIR, size: { width: 1920, height: 1080 } },
  });
  const page = await context.newPage();
  const video = page.video();
  try {
    await fn(page);
  } finally {
    await context.close();
    const rawPath = await video.path();
    if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
    fs.renameSync(rawPath, finalPath);
    console.log(`✅ Saved ${finalPath}`);
  }
}

async function waitForTitleReady(page) {
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-btn', { timeout: 25000 });
  await sleep(3500);
  // Ensure loading veil never blocks automated chapter jumps
  await page.addStyleTag({ content: '.title-loading { display: none !important; }' }).catch(() => undefined);
  await sleep(400);
}

async function jumpToChapter(page, labelSubstring) {
  await waitForTitleReady(page);
  await page.getByRole('button', { name: /Chapter select/i }).click({ force: true });
  await page.waitForSelector('.chapter-btn', { timeout: 15000 });
  await page.locator('.chapter-btn', { hasText: labelSubstring }).first().click({ force: true });
  await page.waitForSelector('.topbar', { timeout: 20000 });
  await sleep(1600);
  // Dismiss chapter brief or onboarding if open
  for (let i = 0; i < 3; i++) {
    const startBtn = page.locator('button', { hasText: /Start chapter|Let's go|Begin|Got it|Skip/i }).first();
    if (await startBtn.isVisible().catch(() => false)) {
      await startBtn.click({ force: true }).catch(() => undefined);
      await sleep(400);
    }
  }
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  try {
    // 1. City Blackout Cascade (Start Menu reel — clean backdrop with UI hidden via CSS injection only on this page)
    await withRecording(browser, '01_city_blackout', async (page) => {
      await waitForTitleReady(page);
      await page.addStyleTag({ content: '.title-screen { opacity: 0 !important; pointer-events: none !important; }' });
      await sleep(7500);
    });

    // 2. Bustling Colony Wide View (Free Play — sunlit camp with haulers, buildings, crew, slow camera pan)
    await withRecording(browser, '02_valley_colony', async (page) => {
      await jumpToChapter(page, 'Free Play');
      // Zoom out slightly for majestic colony shot
      await page.keyboard.down('KeyX');
      await sleep(700);
      await page.keyboard.up('KeyX');
      // Speed 2x so haulers & workers move briskly
      await page.keyboard.press('Digit2');
      await sleep(500);
      // Smooth slow pan across camp
      await page.keyboard.down('KeyD');
      await sleep(2200);
      await page.keyboard.up('KeyD');
      await page.keyboard.down('KeyW');
      await sleep(1800);
      await page.keyboard.up('KeyW');
      await sleep(1500);
    });

    // 3. IDE Coding + Run + Live Hauler Movement + Ask HUB Tab (Ch 8 / Free Play)
    await withRecording(browser, '03_ide_coding', async (page) => {
      await jumpToChapter(page, 'Ch 8');
      await sleep(600);
      // Open Machines -> Cart-1 IDE
      await page.keyboard.press('KeyP');
      await sleep(600);
      const openBtn = page.locator('button', { hasText: /Open code|Edit|Program/i }).first();
      if (await openBtn.isVisible().catch(() => false)) {
        await openBtn.click();
      } else {
        await page.keyboard.press('Escape');
        await page.keyboard.press('KeyC');
      }
      await sleep(1200);
      // Click Run to show code executing live!
      const runBtn = page.locator('button', { hasText: /^Run$/i }).first();
      if (await runBtn.isVisible().catch(() => false)) {
        await runBtn.click();
        await sleep(3200);
      } else {
        await sleep(2500);
      }
      // Switch to Ask HUB tab inside IDE if present
      const hubTab = page.getByRole('tab', { name: /Ask HUB/i });
      if (await hubTab.isVisible().catch(() => false)) {
        await hubTab.click();
        await sleep(2500);
      }
    });

    // 4. Docs (Adding to Previous Code green + diff)
    await withRecording(browser, '04_docs_diff', async (page) => {
      await jumpToChapter(page, 'Free Play');
      await page.keyboard.press('KeyL');
      await sleep(800);
      // Click Error Handling or Lists in Library
      const errEntry = page.locator('.lib-nav button, .lib-list button', { hasText: /Error Handling|Lists/i }).first();
      if (await errEntry.isVisible().catch(() => false)) {
        await errEntry.click();
        await sleep(800);
      }
      // Smooth scroll down through the Full Code -> Adding to Previous Code -> Visual Diagram
      const body = page.locator('.lib-main, .lib-entry').first();
      for (let i = 0; i < 6; i++) {
        await body.evaluate((el) => el.scrollBy({ top: 140, behavior: 'smooth' })).catch(() => undefined);
        await sleep(650);
      }
      await sleep(1000);
    });

    // 5. Camp Shop (3D Buildings + People 3D Character Portraits & Silhouettes)
    await withRecording(browser, '05_camp_shop', async (page) => {
      await jumpToChapter(page, 'Ch 6');
      await page.keyboard.press('KeyB');
      await sleep(2200);
      // Flip one building card to show specs
      const infoBtn = page.locator('.bstore-info-btn').first();
      if (await infoBtn.isVisible().catch(() => false)) {
        await infoBtn.click();
        await sleep(1400);
        await infoBtn.click();
        await sleep(600);
      }
      // Switch to People tab to show 3D characters + silhouettes!
      const peopleTab = page.getByRole('tab', { name: /People/i });
      if (await peopleTab.isVisible().catch(() => false)) {
        await peopleTab.click();
        await sleep(3000);
      }
    });

    // 6. Camp Report + Log Console
    await withRecording(browser, '06_report_logs', async (page) => {
      await jumpToChapter(page, 'Free Play');
      await page.keyboard.press('KeyI');
      await sleep(2400);
      // Click Buildings tab in report if present
      const bldTab = page.getByRole('tab', { name: /Buildings/i });
      if (await bldTab.isVisible().catch(() => false)) {
        await bldTab.click();
        await sleep(2000);
      }
      await page.keyboard.press('Escape');
      await sleep(400);
      await page.keyboard.press('KeyK');
      await sleep(2200);
    });

    // 7. Day vs Night + Floodlights
    await withRecording(browser, '07_day_night', async (page) => {
      await jumpToChapter(page, 'Free Play');
      await page.keyboard.press('Digit3');
      // Capture bright day first
      await sleep(2200);
      // Click Skip to Night button in TopBar
      const skipBtn = page.locator('.skip-btn').first();
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await sleep(4500);
      } else {
        await sleep(3500);
      }
    });

    // 8. Scout Buggy Driving + Shift Boost + Radar Scan + Fog of War
    await withRecording(browser, '08_scout_buggy', async (page) => {
      await jumpToChapter(page, 'Free Play');
      await page.keyboard.press('KeyV');
      await sleep(700);
      await page.keyboard.press('KeyG'); // Radar scan pulse!
      await sleep(900);
      await page.keyboard.down('ShiftLeft');
      await page.keyboard.down('KeyD');
      await page.keyboard.down('KeyW');
      await sleep(2200);
      await page.keyboard.press('KeyG'); // Second scan pulse while driving!
      await sleep(1600);
      await page.keyboard.up('KeyW');
      await page.keyboard.down('KeyS');
      await sleep(1400);
      await page.keyboard.up('KeyD');
      await page.keyboard.up('KeyS');
      await page.keyboard.up('ShiftLeft');
      await sleep(600);
    });

    // 9. Radio Tower Decoding Mini-Game (Ch 10)
    await withRecording(browser, '09_radio_tower', async (page) => {
      await jumpToChapter(page, 'Radio');
      await sleep(1200);
      // Open Radio decoder via Show on Map or clicking comms if available, otherwise capture Ch 10 camp at night
      const skipBtn = page.locator('.skip-btn').first();
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await sleep(3200);
      } else {
        await sleep(3000);
      }
    });
  } finally {
    await browser.close();
  }
  console.log('\n🎉 All 9 gameplay clips captured cleanly!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
