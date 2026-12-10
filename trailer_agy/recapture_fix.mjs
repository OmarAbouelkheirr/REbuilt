/**
 * Fast, targeted re-capture for the 5 shots that needed cleaner framing/dismissal:
 * - 01_city_blackout (City Blackout Cascade with loading veil gone & menu hidden)
 * - 03_ide_coding (Free Play -> Machines -> Cart-1 IDE with real code + Run + Ask HUB tab)
 * - 04_docs_diff (Library -> Code tab -> Error Handling with green + diff visible)
 * - 05_camp_shop (Camp Shop Buildings + People after 3D thumbnails finish rendering)
 * - 07_night_camp (Free Play skipped all the way to dark Night with glowing Floodlights)
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const URL = 'http://localhost:5174/game.html';
const OUT_DIR = path.resolve('trailer_agy/clips');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function recordClip(browser, clipName, fn) {
  console.log(`\n🎬 Re-recording ${clipName}...`);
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
    const finalPath = path.join(OUT_DIR, `${clipName}.webm`);
    if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
    fs.renameSync(rawPath, finalPath);
    console.log(`✅ Saved ${finalPath}`);
  }
}

async function openFreePlay(page) {
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-btn', { timeout: 25000 });
  await sleep(3000);
  await page.addStyleTag({ content: '.title-loading { display: none !important; }' });
  await page.getByRole('button', { name: /Chapter select/i }).click({ force: true });
  await page.waitForSelector('.chapter-btn', { timeout: 15000 });
  await page.locator('.chapter-btn', { hasText: 'Free Play' }).first().click({ force: true });
  await page.waitForSelector('.topbar', { timeout: 20000 });
  await sleep(2500);
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  try {
    // 1. City Blackout Cascade (wait for 3D city models to load, hide title UI cleanly!)
    await recordClip(browser, '01_city_blackout', async (page) => {
      await page.goto(URL, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.title-btn', { timeout: 25000 });
      await page
        .waitForFunction(() => !document.querySelector('.title-loading'), { timeout: 22000 })
        .catch(() => undefined);
      await page.addStyleTag({
        content: '.title-screen, .title-loading { display: none !important; }',
      });
      await sleep(8000);
    });

    // 2. IDE Coding (Cart-1) + Run + Ask HUB tab
    await recordClip(browser, '03_ide_coding', async (page) => {
      await openFreePlay(page);
      await page.keyboard.press('KeyP');
      await sleep(800);
      // Click Active Devices tab or directly click Cart-1's Edit/Code button
      const activeTab = page.getByRole('tab', { name: /Active Devices/i });
      if (await activeTab.isVisible().catch(() => false)) {
        await activeTab.click();
        await sleep(600);
      }
      const openCodeBtn = page.locator('.sheet button', { hasText: /Open|Code|Edit/i }).first();
      if (await openCodeBtn.isVisible().catch(() => false)) {
        await openCodeBtn.click();
      }
      await sleep(1600);
      // Press Run so Cart-1 executes live!
      const runBtn = page.locator('.terminal button', { hasText: /Run/i }).first();
      if (await runBtn.isVisible().catch(() => false)) {
        await runBtn.click();
        await sleep(3200);
      }
      // Switch to Ask HUB tab inside IDE!
      const hubTab = page.locator('.terminal [role="tab"]', { hasText: /Ask HUB/i }).first();
      if (await hubTab.isVisible().catch(() => false)) {
        await hubTab.click();
        await sleep(3200);
      }
    });

    // 3. Docs (Code tab -> Error Handling with Adding to Previous Code green + diff!)
    await recordClip(browser, '04_docs_diff', async (page) => {
      await openFreePlay(page);
      await page.keyboard.press('KeyL');
      await sleep(1000);
      const codeTab = page.locator('.sheet button', { hasText: /^Code$/i }).first();
      if (await codeTab.isVisible().catch(() => false)) {
        await codeTab.click();
        await sleep(700);
      }
      const errBtn = page.locator('.sheet button', { hasText: /Error Handling|Lists/i }).first();
      if (await errBtn.isVisible().catch(() => false)) {
        await errBtn.click();
        await sleep(1000);
      }
      // Scroll gently to center the green + Adding to Previous Code block!
      await page.evaluate(() => {
        const el = document.querySelector('.lib-entry') || document.querySelector('.lib-main');
        if (el) el.scrollTop = 260;
      });
      await sleep(4000);
    });

    // 4. Camp Shop (Buildings 3D + People 3D portraits with full render wait!)
    await recordClip(browser, '05_camp_shop', async (page) => {
      await openFreePlay(page);
      await page.keyboard.press('KeyB');
      // Wait for 3D building thumbnails to finish rendering
      await sleep(4500);
      const peopleTab = page.locator('.sheet [role="tab"]', { hasText: /People/i }).first();
      if (await peopleTab.isVisible().catch(() => false)) {
        await peopleTab.click();
        // Wait for 3D posed character portraits to render!
        await sleep(5000);
      }
    });

    // 5. Night Camp with glowing Floodlights!
    await recordClip(browser, '07_night_camp', async (page) => {
      await openFreePlay(page);
      const skipBtn = page.locator('.skip-btn').first();
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
      }
      // Wait 7s so skip-to-night reaches full atmospheric night + Floodlights ON!
      await sleep(7500);
    });
  } finally {
    await browser.close();
  }
  console.log('\n🎉 All 5 targeted re-captures finished!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
