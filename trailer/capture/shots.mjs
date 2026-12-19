// Shot recipes for capture.mjs. Each: name, seconds, optional keepHud/css/setup(page).

async function chapter(page, label) {
  await page.getByRole('button', { name: /Chapter select/ }).click();
  await page.getByText(label, { exact: false }).first().click();
  // Wait for the world to be live and any intro dialogue to settle.
  await page.waitForTimeout(3500);
  // Wait for any chapter-intro camera move to end, then close briefing cards.
  await page
    .waitForFunction(() => !window.__reboot?.getState().cinematic, null, { timeout: 20000 })
    .catch(() => {});
  for (let i = 0; i < 4; i++) await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(600);
}

const hold = (page, key, ms) => page.keyboard.down(key).then(() => page.waitForTimeout(ms)).then(() => page.keyboard.up(key));

export const SHOTS = [
  { name: 'title_reel', seconds: 38 },
  {
    name: 'film',
    seconds: 72,
    css: '.film-captions{display:none!important}',
    setup: async (page) => {
      await page.getByRole('button', { name: /New game/ }).click();
      const confirm = page.locator('.title-confirm button').first();
      if (await confirm.isVisible().catch(() => false)) await confirm.click();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'free_orbit',
    seconds: 14,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      setTimeout(() => page.keyboard.press('e').catch(() => {}), 1500);
      setTimeout(() => page.keyboard.press('e').catch(() => {}), 7500);
    },
  },
  {
    name: 'free_zoomout',
    seconds: 10,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      for (let i = 0; i < 4; i++) await page.keyboard.press('-');
      setTimeout(() => hold(page, 'x', 6000).catch(() => {}), 200);
    },
  },
  {
    name: 'free_hud',
    seconds: 10,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      setTimeout(() => page.keyboard.press('q').catch(() => {}), 1500);
    },
  },
  {
    name: 'shop',
    seconds: 8,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      setTimeout(() => page.keyboard.press('b').catch(() => {}), 800);
    },
  },
  {
    name: 'report',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      setTimeout(() => page.keyboard.press('i').catch(() => {}), 800);
    },
  },
  {
    name: 'logs',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      setTimeout(() => page.keyboard.press('k').catch(() => {}), 800);
    },
  },
  {
    name: 'library',
    seconds: 8,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      setTimeout(() => page.keyboard.press('l').catch(() => {}), 800);
    },
  },
  {
    name: 'machines',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      setTimeout(() => page.keyboard.press('p').catch(() => {}), 800);
    },
  },
  {
    name: 'code_ch4',
    seconds: 10,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Cards to Code');
      await page.keyboard.press('3');
      setTimeout(() => page.evaluate(() => {
        const st = window.__reboot.getState();
        const m = st.world.machines.find((x) => x.name === 'Cart-1') ?? st.world.machines[0];
        window.__reboot.setState({ panel: null, briefOpen: false, terminalMachineId: m.id, selection: { kind: 'machine', id: m.id } });
      }).catch(() => {}), 600);
    },
  },
  {
    name: 'buggy',
    seconds: 12,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('v');
      await page
        .waitForFunction(() => window.__reboot.getState().world.rover.mounted, null, { timeout: 20000 })
        .catch(() => {});
      await page.waitForTimeout(800);
      await page.keyboard.press('n');
      setTimeout(async () => {
        await page.keyboard.down('ArrowUp').catch(() => {});
        await page.keyboard.down('Shift').catch(() => {});
        await page.waitForTimeout(4000);
        await page.keyboard.down('ArrowRight').catch(() => {});
        await page.waitForTimeout(1400);
        await page.keyboard.up('ArrowRight').catch(() => {});
        await page.keyboard.press('g').catch(() => {});
        await page.waitForTimeout(4500);
        await page.keyboard.up('Shift').catch(() => {});
        await page.keyboard.up('ArrowUp').catch(() => {});
      }, 300);
    },
  },
];

// ── Draft 2 shots ──
async function openMachineCode(page, pick) {
  await page.evaluate((pick) => {
    const st = window.__reboot.getState();
    const w = st.world;
    const withSrc = w.machines
      .map((m) => ({ m, src: (m.programId && w.program(m.programId)?.source) || '' }))
      .sort((a, b) => b.src.length - a.src.length);
    const m = pick === 'longest' ? withSrc[0].m : (w.machines.find((x) => x.name === pick) ?? w.machines[0]);
    window.__reboot.setState({ panel: null, briefOpen: false, terminalMachineId: m.id, selection: { kind: 'machine', id: m.id } });
  }, pick);
  await page.waitForTimeout(700);
  const asText = page.getByRole('button', { name: /Edit as text/ });
  if (await asText.isVisible().catch(() => false)) await asText.click();
}

export const SHOTS2 = [
  {
    name: 'code_text',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Cards to Code');
      await page.keyboard.press('3');
      await openMachineCode(page, 'Cart-1');
    },
  },
  {
    name: 'code_big',
    seconds: 8,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      await openMachineCode(page, 'longest');
    },
  },
  {
    name: 'building_code',
    seconds: 8,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Buildings & Functions');
      await page.keyboard.press('3');
      await page.evaluate(() => {
        const w = window.__reboot.getState().world;
        const b = w.buildings.find((x) => x.type === 'workshop') ?? w.buildings.find((x) => x.type !== 'hub');
        window.__reboot.setState({ panel: null, briefOpen: false, selection: { kind: 'building', id: b.id }, terminalBuildingId: b.id, terminalMachineId: null });
      });
      await page.waitForTimeout(600);
    },
  },
  {
    name: 'carts_auto',
    seconds: 10,
    setup: async (page) => {
      await chapter(page, 'Supply Network');
      await page.keyboard.press('3');
      await hold(page, '=', 700);
    },
  },
  {
    name: 'camp_small',
    seconds: 7,
    setup: async (page) => {
      await chapter(page, 'Power the Camp');
      await page.keyboard.press('2');
      await hold(page, '-', 500);
    },
  },
  {
    name: 'camp_big',
    seconds: 7,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('2');
      await hold(page, '-', 500);
    },
  },
  {
    name: 'buggy_close',
    seconds: 12,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('v');
      await page
        .waitForFunction(() => window.__reboot.getState().world.rover.mounted, null, { timeout: 20000 })
        .catch(() => {});
      await hold(page, '=', 1100);
      await page.waitForTimeout(900);
      await page.keyboard.press('n');
      setTimeout(async () => {
        await page.keyboard.down('ArrowUp').catch(() => {});
        await page.keyboard.down('Shift').catch(() => {});
        await page.waitForTimeout(3500);
        await page.keyboard.down('ArrowRight').catch(() => {});
        await page.waitForTimeout(1500);
        await page.keyboard.up('ArrowRight').catch(() => {});
        await page.keyboard.press('g').catch(() => {});
        await page.waitForTimeout(2500);
        await page.keyboard.down('ArrowLeft').catch(() => {});
        await page.waitForTimeout(1200);
        await page.keyboard.up('ArrowLeft').catch(() => {});
        await page.waitForTimeout(3000);
        await page.keyboard.up('Shift').catch(() => {});
        await page.keyboard.up('ArrowUp').catch(() => {});
      }, 200);
    },
  },
  {
    name: 'docs_loops',
    seconds: 7,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.evaluate(() => window.__reboot.setState({ panel: 'library', briefOpen: false, libraryEntry: 'loops' }));
    },
  },
  {
    name: 'docs_functions',
    seconds: 7,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.evaluate(() => window.__reboot.setState({ panel: 'library', briefOpen: false, libraryEntry: 'functions' }));
    },
  },
];

// ── Draft 2b: real code typed on camera ──
const BIG_PROGRAM = `# Supply network: keeps the camp running
function haul(source, dest):
    try:
        go to source
        pick up materials
        go to dest
        drop all
    on error:
        say "Route blocked, rerouting"
        go to warehouse
        drop all

function pick_store():
    if hub is full:
        return "warehouse"
    else:
        return "hub"

set piles to ["scrap pile", "east scrap pile"]
repeat forever:
    for each pile in piles:
        haul(pile, pick_store())`;

const WORKSHOP_PROGRAM = `# Workshop: never waste the stockpile
repeat forever:
    if materials > 10:
        craft repair kit
        route output to warehouse
    else:
        say "Waiting for materials"
        wait 5 seconds`;

/** Replaces the editor text and types `code` line by line (insertText skips auto-indent). */
async function typeProgram(page, code, lineMs) {
  const ed = page.locator('.cm-content').last();
  await ed.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  for (const line of code.split('\n')) {
    await page.keyboard.insertText(line + '\n');
    await page.waitForTimeout(lineMs);
  }
}

export const SHOTS3 = [
  {
    name: 'code_type',
    seconds: 14,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      await openMachineCode(page, 'longest');
      await page.waitForTimeout(400);
      // Recording starts on the short 4-line program; typing begins ~2 s in.
      setTimeout(() => typeProgram(page, BIG_PROGRAM, 260).catch(() => {}), 2000);
    },
  },
  {
    name: 'building_type',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      await page.evaluate(() => {
        const w = window.__reboot.getState().world;
        const b = w.buildings.find((x) => x.type === 'workshop') ?? w.buildings.find((x) => x.type !== 'hub');
        window.__reboot.setState({ panel: null, briefOpen: false, selection: { kind: 'building', id: b.id }, terminalBuildingId: b.id, terminalMachineId: null });
      });
      await page.waitForTimeout(700);
      setTimeout(() => typeProgram(page, WORKSHOP_PROGRAM, 300).catch(() => {}), 1200);
    },
  },
];

// ── Draft 3: cards → text progression, mini-games, docs diagrams ──
const P_SEQ = `go to scrap pile
pick up materials
go to hub
drop all`;
const P_FIX = `# Hub keeps filling up: send the rest to the warehouse
repeat forever:
    go to scrap pile
    pick up materials
    if hub is full:
        go to warehouse
    else:
        go to hub
    drop all`;

async function clickSeq(page, selector, n, gap) {
  for (let i = 0; i < n; i++) {
    const els = page.locator(selector);
    const c = await els.count();
    if (!c) return;
    await els.nth(i % c).click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(gap);
  }
}

export const SHOTS4 = [
  {
    name: 'cards',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Cards to Code');
      await openMachineCode(page, 'Cart-1').catch(() => {});
      // openMachineCode clicks "Edit as text" — go back to the cards tab.
      const cardsTab = page.getByRole('button', { name: /^Cards$/ });
      if (await cardsTab.isVisible().catch(() => false)) await cardsTab.click();
      setTimeout(async () => {
        for (const label of ['Go to', 'Pick up', 'Go to', 'Drop all']) {
          await page.getByRole('button', { name: new RegExp(`^\\+?\\s*${label}`) }).last().click({ timeout: 2000 }).catch(() => {});
          await page.waitForTimeout(900);
        }
      }, 1500);
    },
  },
  {
    name: 'code_t1',
    seconds: 6,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await openMachineCode(page, 'longest');
      setTimeout(() => typeProgram(page, P_SEQ, 420).catch(() => {}), 900);
    },
  },
  {
    name: 'code_t2',
    seconds: 8,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.keyboard.press('3');
      await openMachineCode(page, 'longest');
      setTimeout(() => typeProgram(page, P_FIX, 380).catch(() => {}), 900);
    },
  },
  {
    name: 'mg_binary',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Alone in the Dark');
      await page.evaluate(() => window.__reboot.setState({ minigame: 'hub', briefOpen: false }));
      setTimeout(() => clickSeq(page, '.bin-switches button', 8, 450), 1200);
    },
  },
  {
    name: 'mg_gates',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Power the Camp');
      await page.evaluate(() => window.__reboot.setState({ minigame: 'generator', briefOpen: false }));
      setTimeout(() => clickSeq(page, '.minigame-backdrop button:not([aria-label="Close"]):not(:disabled)', 6, 700), 1500);
    },
  },
  {
    name: 'mg_radio',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Radio Tower');
      await page.evaluate(() => window.__reboot.setState({ minigame: 'radio', briefOpen: false }));
      setTimeout(() => clickSeq(page, '.minigame-backdrop button:not([aria-label="Close"]):not(:disabled)', 6, 700), 1500);
    },
  },
  {
    name: 'docs_diagram',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.evaluate(() => window.__reboot.setState({ panel: 'library', briefOpen: false, libraryEntry: 'loops' }));
      setTimeout(() => page.evaluate(() => {
        const h = [...document.querySelectorAll('.doc-sec-head')].find((e) => /Step-by-Step/.test(e.textContent ?? ''));
        h?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch(() => {}), 1500);
    },
  },
];

// ── Demo video: longer gameplay ──
export const SHOTS5 = [
  {
    name: 'g_run',
    seconds: 18,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await openMachineCode(page, 'longest');
      setTimeout(async () => {
        await typeProgram(page, P_FIX, 120).catch(() => {});
        await page.waitForTimeout(600);
        await page.getByRole('button', { name: /^Run$/ }).click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(5000);
        for (let i = 0; i < 6; i++) {
          await page.getByRole('button', { name: /^Step$/ }).click({ timeout: 2000 }).catch(() => {});
          await page.waitForTimeout(900);
        }
      }, 800);
    },
  },
  {
    name: 'g_brief',
    seconds: 9,
    keepHud: true,
    setup: async (page) => {
      await chapter(page, 'Solve Camp Problems');
      await page.evaluate(() => window.__reboot.setState({ briefOpen: true }));
    },
  },
];

// ── HUB AI assistant (live server) ──
const HUB_WS = '?assistantWs=wss://reboot-hub.3mora-tech.workers.dev/ws';

async function askHub(page, chapterLabel, question) {
  await chapter(page, chapterLabel);
  await page.getByRole('button', { name: /^Got it$/ }).click({ timeout: 3000 }).catch(() => {});
  await page.evaluate(() => {
    const s = window.__reboot.getState();
    const id = (s.world?.machines ?? [])[0]?.id;
    window.__reboot.setState({ briefOpen: false, terminalMachineId: id, assistantOpen: true });
  });
  await page.waitForTimeout(800);
  setTimeout(async () => {
    const input = page.locator('.asst-input').first();
    await input.click().catch(() => {});
    await input.pressSequentially(question, { delay: 45 }).catch(() => {});
    await input.press('Enter').catch(() => {});
  }, 900);
}

export const SHOTS6 = [
  {
    name: 'hub_en',
    seconds: 24,
    keepHud: true,
    query: HUB_WS,
    setup: (page) => askHub(page, 'Fix the Hauler', 'Why does my cart stop before it reaches the hub?'),
  },
  {
    name: 'hub_ar',
    seconds: 45,
    keepHud: true,
    query: HUB_WS,
    setup: (page) => askHub(page, 'Cards to Code', 'يعني ايه loop؟ واستخدمها هنا ازاي؟'),
  },
];

export const SHOTS7 = [
  {
    name: 'parent_report',
    seconds: 14,
    keepHud: true,
    query: HUB_WS,
    setup: async (page) => {
      await chapter(page, 'Free Play');
      await page.evaluate(() => window.__reboot.setState({ briefOpen: false, panel: 'parent-report' }));
      setTimeout(async () => {
        for (let i = 0; i < 12; i++) {
          await page.mouse.move(960, 600);
          await page.mouse.wheel(0, 140);
          await page.waitForTimeout(500);
        }
      }, 5000);
    },
  },
];
