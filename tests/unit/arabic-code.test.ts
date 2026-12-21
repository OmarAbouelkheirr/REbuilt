import { describe, expect, it } from 'vitest';
import {
  ARABIC_KEYWORDS_NORM,
  NAME_ENTRIES,
  PLACE_ENTRIES,
  QUOTED_MESSAGE_ENTRIES,
  analyzeProgram,
  hasErrors,
  mapEnRangeToAr,
  normalizeArabic,
  parseProgram,
  suggestArabicCommand,
  toArabic,
  toArabicWithMap,
  toEnglish,
  toEnglishWithMap,
  translateNameToArabic,
  translateNameToEnglish,
  translatePlaceToArabic,
  translatePlaceToEnglish,
  translateQuotedTextToArabic,
  translateQuotedTextToEnglish,
} from '../../src/script';
import { LIBRARY } from '../../src/game/content/library';
import { CART1_SHUFFLED, MERIDIAN_SUPPLY_ROUTE, PROLOGUE_HAULER_CODE } from '../../src/game/content/scenario';
import { TOOLBOX, toolExample } from '../../src/game/content/toolbox';
import { WORK_ORDER_TEMPLATES } from '../../src/game/content/workOrders';
import { readProgram, writeProgram } from '../../src/game/ui/editors/blockProgram';
import { readOrdersProgram, writeOrdersProgram } from '../../src/game/ui/editors/ordersProgram';
import {
  getEffectiveCodeLanguage,
  setCodeLanguage,
  setLocale,
  t,
} from '../../src/game/i18n';
import { arEG } from '../../src/game/i18n/locales/ar-EG';
import {
  localizeQuickFixLabel,
  localizeQuickFixReplacement,
  localizeScriptError,
} from '../../src/game/ui/editors/scriptErrorI18n';

/** Strips `# ...` comments outside quotes so we can verify no Latin leaks into Arabic code. */
function stripComments(src: string): string {
  return src
    .split('\n')
    .map((line) => {
      let quote: string | null = null;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '#') {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');
}

/** Strips line-number / span differences for AST equivalence checks. */
function normalizeAst(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(normalizeAst);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (k === '__from' || k === '__to') continue;
      out[k] = normalizeAst(v);
    }
    return out;
  }
  return val;
}

/** Collects every shipped program & snippet across toolbox, library, lessons, scenario, work orders, blocks, and orders. */
function collectShippedPrograms(): Array<{ name: string; code: string; allowErrors?: boolean }> {
  const items: Array<{ name: string; code: string; allowErrors?: boolean }> = [
    { name: 'scenario:PROLOGUE_HAULER_CODE', code: PROLOGUE_HAULER_CODE },
    { name: 'scenario:CART1_SHUFFLED', code: CART1_SHUFFLED },
    { name: 'scenario:MERIDIAN_SUPPLY_ROUTE', code: MERIDIAN_SUPPLY_ROUTE },
  ];

  for (const item of TOOLBOX) {
    items.push({ name: `toolbox:example:${item.id}`, code: toolExample(item) });
  }

  for (const page of LIBRARY) {
    if (page.example) {
      items.push({ name: `library:${page.id}:example`, code: page.example.code });
    }
  }

  for (const tpl of WORK_ORDER_TEMPLATES) {
    for (const blk of tpl.blocks) {
      if (blk.code && !blk.code.includes('{threshold}')) {
        items.push({ name: `workOrder:${tpl.id}:${blk.id}`, code: blk.code });
      }
    }
  }

  // Representative programs from blocks / orders / building defaults
  const samples: Array<[string, string]> = [
    [
      'blocks:loop-if',
      `set trips to 0
repeat 3 times:
    go to scrap pile
    pick up materials
    if hub is full:
        go to warehouse
    else:
        go to hub
    drop all
    set trips to trips + 1`,
    ],
    [
      'blocks:function-list-try',
      `function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

set piles to ["scrap pile", "east scrap pile"]
for each pile in piles:
    try:
        haul(pile, "hub")
    on error:
        say "Skipping empty pile"`,
    ],
    [
      'orders:nadia',
      `nadia.bring("scrap")
nadia.explore("rail yard")

when nadia returns:
    say nadia.found`,
    ],
    [
      'building:lamp',
      `if is_night and battery_percent >= 20:
    turn on
else:
    turn off`,
    ],
    [
      'building:workshop',
      `if materials >= 10:
    craft repair kit
    route output to warehouse`,
    ],
    [
      'messages:radio',
      `if food < 10:
    send "need food"

when message "need food":
    go to supply cache
    pick up food
    go to hub
    drop all`,
    ],
  ];
  for (const [name, code] of samples) {
    items.push({ name, code });
  }

  // Verify blockProgram & ordersProgram round-tripped outputs too
  const bp = readProgram(samples[0][1]);
  if (bp.root) {
    const blocksSrc = writeProgram(bp.root, bp.defs).source;
    items.push({ name: 'blockProgram:composed', code: blocksSrc });
  }
  const op = readOrdersProgram(samples[2][1]);
  if (op.root) {
    const ordersSrc = writeOrdersProgram(op.root, op.events).source;
    items.push({ name: 'ordersProgram:composed', code: ordersSrc });
  }

  return items;
}

describe('Arabic programming mode — bijective tables', () => {
  it('has unique Arabic display forms for all places', () => {
    const seen = new Map<string, string>();
    for (const p of PLACE_ENTRIES) {
      const norm = normalizeArabic(p.ar);
      expect(seen.has(norm), `Place collision: "${p.en}" and "${seen.get(norm)}" both map to "${p.ar}"`).toBe(false);
      seen.set(norm, p.en);
      expect(translatePlaceToEnglish(translatePlaceToArabic(p.en))).toBe(p.en);
    }
  });

  it('has unique Arabic display forms for all known names and no collisions with keywords or places', () => {
    const seen = new Map<string, string>();
    const placeNorms = new Set(PLACE_ENTRIES.map((p) => normalizeArabic(p.ar)));
    for (const n of NAME_ENTRIES) {
      const norm = normalizeArabic(n.ar);
      expect(seen.has(norm), `Name collision: "${n.en}" and "${seen.get(norm)}" both map to "${n.ar}"`).toBe(false);
      expect(ARABIC_KEYWORDS_NORM.has(norm), `Name "${n.en}" -> "${n.ar}" collides with an Arabic keyword`).toBe(false);
      expect(placeNorms.has(norm), `Name "${n.en}" -> "${n.ar}" collides with a place`).toBe(false);
      seen.set(norm, n.en);
      expect(translateNameToEnglish(translateNameToArabic(n.en))).toBe(n.en);
    }
  });

  it('has unique Arabic display forms for all shipped quoted messages', () => {
    const seen = new Map<string, string>();
    for (const m of QUOTED_MESSAGE_ENTRIES) {
      const norm = normalizeArabic(m.ar);
      expect(seen.has(norm), `Message collision: "${m.en}" and "${seen.get(norm)}" both map to "${m.ar}"`).toBe(false);
      seen.set(norm, m.en);
      expect(translateQuotedTextToEnglish(translateQuotedTextToArabic(m.en))).toBe(m.en);
    }
  });

  it('handles numbered places and construction sites bijectively', () => {
    expect(translatePlaceToArabic('warehouse 2')).toBe('مخزن 2');
    expect(translatePlaceToEnglish('مخزن 2')).toBe('warehouse 2');
    expect(translatePlaceToArabic('workshop 3')).toBe('ورشة 3');
    expect(translatePlaceToEnglish('ورشة 3')).toBe('workshop 3');
    expect(translatePlaceToArabic('warehouse site')).toBe('موقع مخزن');
    expect(translatePlaceToEnglish('موقع مخزن')).toBe('warehouse site');
    expect(translatePlaceToArabic('building site')).toBe('موقع البناء');
    expect(translatePlaceToEnglish('موقع البناء')).toBe('building site');
  });
});

describe('Arabic programming mode — shipped program round-trip', () => {
  const shipped = collectShippedPrograms();

  it('collects a substantial corpus of shipped programs', () => {
    expect(shipped.length).toBeGreaterThan(40);
  });

  for (const { name, code } of shipped) {
    it(`round-trips ${name}`, () => {
      const ar = toArabic(code);
      // Line count must match 1:1
      expect(ar.split('\n').length).toBe(code.split('\n').length);

      // With previousEnglish: exact string identity
      expect(toEnglish(ar, code)).toBe(code);

      // Without previousEnglish: parsed AST is equivalent
      const enBack = toEnglish(ar);
      const pOrig = parseProgram(code);
      const pBack = parseProgram(enBack);
      if (!hasErrors(pOrig.diagnostics)) {
        expect(pBack.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
        expect(normalizeAst(pBack.program.body)).toEqual(normalizeAst(pOrig.program.body));
      }

      // No Latin letters in Arabic code (outside comments)
      const arCodeOnly = stripComments(ar);
      expect(arCodeOnly, `Latin letters remained in Arabic for ${name}:\n${arCodeOnly}`).not.toMatch(/[A-Za-z]/);
    });
  }
});

describe('Arabic programming mode — grammar, agreement, and typing forgiveness', () => {
  it('enforces count agreement (3-10 and variables take plural, others singular)', () => {
    expect(toArabic('wait 1 second')).toBe('استنى 1 ثانية');
    expect(toArabic('wait 2 seconds')).toBe('استنى 2 ثانية');
    expect(toArabic('wait 3 seconds')).toBe('استنى 3 ثواني');
    expect(toArabic('wait 5 seconds')).toBe('استنى 5 ثواني');
    expect(toArabic('wait 10 seconds')).toBe('استنى 10 ثواني');
    expect(toArabic('wait 11 seconds')).toBe('استنى 11 ثانية');
    expect(toArabic('wait 20 seconds')).toBe('استنى 20 ثانية');

    expect(toArabic('repeat 2 times:')).toBe('كرّر 2 مرة:');
    expect(toArabic('repeat 3 times:')).toBe('كرّر 3 مرات:');
    expect(toArabic('repeat 10 times:')).toBe('كرّر 10 مرات:');
    expect(toArabic('repeat 20 times:')).toBe('كرّر 20 مرة:');
    expect(toArabic('set trips to 3\nrepeat trips times:')).toContain('كرّر المشاوير مرات:');

    // Both singular and plural accepted on input
    expect(toEnglish('كرّر 3 مرة:')).toBe('repeat 3 times:');
    expect(toEnglish('كرّر 2 مرات:')).toBe('repeat 2 times:');
    expect(toEnglish('استنى 5 ثانية')).toBe('wait 5 seconds');
    expect(toEnglish('استنى 2 ثواني')).toBe('wait 2 seconds');
  });

  it('enforces gender agreement for مليان/فاضي and يبقى/تبقى', () => {
    expect(toArabic('if hub is full:')).toBe('لو المركز مليان:');
    expect(toArabic('if hub is not full:')).toBe('لو المركز مش مليان:');
    expect(toArabic('if scrap pile is empty:')).toBe('لو كومة الخردة فاضية:');
    expect(toArabic('if scrap pile is not empty:')).toBe('لو كومة الخردة مش فاضية:');
    expect(toArabic('if workshop is full:')).toBe('لو الورشة مليانة:');
    expect(toArabic('if farm is empty:')).toBe('لو المزرعة فاضية:');
    expect(toArabic('if water pump is empty:')).toBe('لو مضخة المياه فاضية:');
    expect(toArabic('if cargo is full:')).toBe('لو الحمولة مليانة:');

    expect(toArabic('set done to 0')).toBe('خلّي الخلصان يبقى 0');
    expect(toArabic('set pile to "hub"')).toBe('خلّي كومة تبقى "المركز"');
    expect(toArabic('set محطة to 1')).toBe('خلّي محطة تبقى 1');
    expect(toArabic('set محطات to 2')).toBe('خلّي محطات تبقى 2');
    expect(toArabic('set عداد to 0')).toBe('خلّي عداد يبقى 0');

    // Both masculine and feminine accepted
    expect(toEnglish('لو المركز مليانة:')).toBe('if hub is full:');
    expect(toEnglish('لو كومة الخردة فاضي:')).toBe('if scrap pile is empty:');
    expect(toEnglish('خلّي عداد تبقى 5')).toBe('set عداد to 5');
  });

  it('recognizes لو حصلت مشكلة: before لو', () => {
    expect(toEnglish('لو حصلت مشكلة:')).toBe('on error:');
    expect(toEnglish('عند الخطأ:')).toBe('on error:');
    expect(toEnglish('لو الدنيا ليل:')).toBe('if is_night:');
    expect(toArabic('if not is_night:')).toBe('لو الدنيا مش ليل:');
    expect(toEnglish('لو الدنيا مش ليل:')).toBe('if not is_night:');
  });

  it('accepts all documented alternative forms', () => {
    const cases: Array<[string, string]> = [
      ['روح إلى المركز', 'go to hub'],
      ['روح لـ المخزن', 'go to warehouse'],
      ['اذهب إلى الورشة', 'go to workshop'],
      ['اتحرك إلى كومة الخردة', 'go to scrap pile'],
      ['خد مواد', 'pick up materials'],
      ['حمّل أكل', 'pick up food'],
      ['اجمع طعام', 'pick up food'],
      ['نزّل كله', 'drop all'],
      ['فرّغ الكل', 'drop all'],
      ['انتظر 4 ثواني', 'wait 4 seconds'],
      ['اكتب "أهلاً"', 'say "Hello"'],
      ['اعرض "تمام"', 'say "ok"'],
      ['أرسل "محتاجين أكل"', 'send "need food"'],
      ['صنّع طقم تصليح', 'craft repair kit'],
      ['ازرع', 'grow'],
      ['ضخ', 'pump'],
      ['أنتج', 'produce'],
      ['اعمل', 'make'],
      ['وجّه الإنتاج إلى المخزن', 'route output to warehouse'],
      ['نوّر', 'turn on'],
      ['اقفل', 'turn off'],
      ['استكشف', 'explore next'],
      ['كرّر للأبد:', 'repeat forever:'],
      ['كرّر دايماً:', 'repeat forever:'],
      ['طالما المركز مش مليان:', 'while hub is not full:'],
      ['إذا الحمولة > 0:', 'if cargo > 0:'],
      ['وإلا لو الحمولة > 0:', 'else if cargo > 0:'],
      ['وإلا إذا الدنيا ليل:', 'else if is_night:'],
      ['وإلا:', 'else:'],
      ['خلّي المشاوير تساوي 3', 'set trips to 3'],
      ['خلّي الخلصان يساوي 0', 'set done to 0'],
      ['خلّي الخلصان = 0', 'set done to 0'],
      ['وقّف', 'stop'],
      ['توقف', 'stop'],
      ['حاول:', 'try:'],
      ['عند وصول رسالة "محتاجين أكل":', 'when message "need food":'],
      ['لو المركز مش مليان و حمولة > 0:', 'if hub is not full and cargo > 0:'],
      ['لو مواد في المركز أصغر من 20:', 'if materials in hub is less than 20:'],
      ['لو الخلصان أكبر من 3:', 'if done is greater than 3:'],
      ['لو الخلصان هو 3:', 'if done is 3:'],
    ];
    for (const [ar, expectedEn] of cases) {
      expect(toEnglish(ar), `Input: ${ar}`).toBe(expectedEn);
    }
  });

  it('forgives hamza, ya, ta marbuta, tashkeel, tatweel, Arabic digits, ،, and «»', () => {
    expect(toEnglish('كَرِّرْ ٣ مَرَّات:')).toBe('repeat 3 times:');
    expect(toEnglish('رُوحْ مخزن 2')).toBe('go to warehouse 2');
    expect(toEnglish('اذا كومه الخرده فاضيه:')).toBe('if scrap pile is empty:');
    expect(toEnglish('استني ٥ ثواني')).toBe('wait 5 seconds');
    expect(toEnglish('قول «المشوار خلص!»')).toBe('say "Trip done!"');
    expect(toEnglish('دالة انقل(من_فين، على_فين):')).toBe('function haul(source, dest):');
    expect(toEnglish('خلّي المشاوير تبقى ١٠')).toBe('set trips to 10');
  });

  it('treats Arabic semicolon ؛ as an error instead of converting it', () => {
    const en = toEnglish('روح المركز؛');
    expect(en).toContain('؛');
    const parsed = parseProgram(en);
    expect(hasErrors(parsed.diagnostics)).toBe(true);
  });

  it('handles half-typed lines, unknown words, mixed Arabic/English, Arabic variables, and quoted keywords', () => {
    // Half-typed
    expect(toEnglish('كرّر 3')).toBe('repeat 3');
    expect(toEnglish('روح')).toBe('go to');
    expect(toArabic('repeat 3')).toBe('كرّر 3');

    // Unknown words pass through untouched
    expect(toEnglish('foobar 123')).toBe('foobar 123');
    expect(toArabic('foobar 123')).toBe('foobar 123');
    expect(toEnglish('كلمة_غريبة')).toBe('كلمة_غريبة');

    // Mixed Arabic & English
    expect(toEnglish('go to المخزن')).toBe('go to warehouse');
    expect(toEnglish('repeat 3 times:\n    روح المركز')).toBe('repeat 3 times:\n    go to hub');

    // Arabic variable names parse & work in English parser
    const arVarProg = `خلّي عدد_اللفات يبقى 0
كرّر 3 مرات:
    خلّي عدد_اللفات يبقى عدد_اللفات + 1`;
    const enVarProg = toEnglish(arVarProg);
    expect(enVarProg).toContain('set عدد_اللفات to 0');
    const parsed = parseProgram(enVarProg);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.program.variables.has('عدد_اللفات')).toBe(true);

    // Quoted text equal to a keyword stays untouched
    expect(toEnglish('قول "لو"')).toBe('say "لو"');
    expect(toArabic('say "if"')).toBe('قول "if"');

    // Comments are never translated as code
    expect(toArabic('# repeat 3 times')).toBe('# repeat 3 times');
    expect(toEnglish('# كرّر 3 مرات')).toBe('# كرّر 3 مرات');
  });

  it('preserves unedited English lines verbatim when previousEnglish is supplied', () => {
    const prevEn = 'move to the scrap pile  # keep me\npick up scrap\ngo to hub\ndrop all';
    const ar = toArabic(prevEn);
    const editedAr = ar.replace('روح المركز', 'روح المخزن');
    const nextEn = toEnglish(editedAr, prevEn);
    const lines = nextEn.split('\n');
    expect(lines[0]).toBe('move to the scrap pile  # keep me');
    expect(lines[1]).toBe('pick up scrap');
    expect(lines[2]).toBe('go to warehouse');
    expect(lines[3]).toBe('drop all');
  });
});

describe('Arabic programming mode — column mapping & diagnostics', () => {
  it('maps English diagnostic columns to the exact Arabic columns', () => {
    const arCode = 'روح مكان_غلط';
    const res = toEnglishWithMap(arCode);
    const analysis = analyzeProgram(res.text, { places: ['hub', 'warehouse', 'scrap pile'] });
    expect(analysis.diagnostics.length).toBeGreaterThan(0);
    const d = analysis.diagnostics[0];
    const mapped = mapEnRangeToAr(res.lines[d.line - 1], d.from, d.to);
    expect(arCode.slice(mapped.from, mapped.to)).toBe('مكان_غلط');
  });

  it('maps toArabicWithMap columns accurately', () => {
    const enCode = 'if hub is full:';
    const res = toArabicWithMap(enCode);
    expect(res.text).toBe('لو المركز مليان:');
    const hubFrom = enCode.indexOf('hub');
    const mapped = mapEnRangeToAr(res.lines[0], hubFrom, hubFrom + 3);
    expect(res.text.slice(mapped.from, mapped.to)).toBe('المركز');
  });

  it('suggests the closest Arabic command for misspelled Arabic words', () => {
    expect(suggestArabicCommand('شل')).toBe('شيل');
    expect(suggestArabicCommand('رووح')).toBe('روح');
    expect(suggestArabicCommand('كررر')).toBe('كرّر');
    expect(suggestArabicCommand('hello')).toBeNull();
  });

  it('localizes diagnostics and applies quick fixes at the right Arabic columns to produce valid code', () => {
    setLocale('ar-EG');
    setCodeLanguage('ar');
    try {
      // 1. Missing colon on Arabic repeat line
      const badRepeat = 'كرّر 3 مرات\n    روح المركز';
      const res1 = toEnglishWithMap(badRepeat);
      const a1 = analyzeProgram(res1.text, { places: ['hub'] });
      const d1 = a1.diagnostics.find((d) => d.fix);
      expect(d1).toBeDefined();
      const mapped1 = mapEnRangeToAr(res1.lines[d1!.line - 1], d1!.from, d1!.to);
      const arLine1 = badRepeat.split('\n')[d1!.line - 1];
      const repl1 = localizeQuickFixReplacement(d1!.fix!.replacement, arLine1.slice(mapped1.from, mapped1.to));
      const fixedLine1 = arLine1.slice(0, mapped1.from) + repl1 + arLine1.slice(mapped1.to);
      const fixedDoc1 = [fixedLine1, '    روح المركز'].join('\n');
      expect(hasErrors(analyzeProgram(toEnglish(fixedDoc1), { places: ['hub'] }).diagnostics)).toBe(false);

      // 2. Misspelled Arabic command suggestion
      const badCmdMsg = localizeScriptError('"شل" is not a command this machine knows. Check the Library for commands.');
      expect(badCmdMsg).toContain('تقصد «شيل»؟');

      // 3. Unknown place quick fix
      const badPlace = 'روح المخز';
      const res2 = toEnglishWithMap(badPlace);
      const a2 = analyzeProgram(res2.text, { places: ['hub', 'warehouse'] });
      expect(a2.diagnostics.length).toBeGreaterThan(0);
      expect(localizeQuickFixLabel('Change to "warehouse"')).toContain('المخزن');
    } finally {
      setCodeLanguage('en');
      setLocale('en');
    }
  });
});

describe('Arabic programming mode — t() sweep & English lock', () => {
  /**
   * Short justified allow-list of non-code Latin words that legitimately appear in Arabic UI:
   * - Proper nouns / game brands / machine names: REBOOT, HUB, MERIDIAN, Cart, R
   * - Units & technical acronyms: kW, kWh, FPS, GPU, AI, USB, ON, OFF, Script
   * - Keyboard shortcut letters & key names: W, A, S, D, E, F, V, K, I, B, L, P, M, H, C, G, N, Q, R, T, X, Z, Ctrl, Alt, Shift, Tab, Esc, Space, Enter, WASD, Arrow
   * - The Settings language label itself: English, Language
   * - Template interpolation variables that only exist when un-interpolated (passed as {var})
   */
  const ALLOWED_LATIN = new Set([
    'REBOOT',
    'HUB',
    'MERIDIAN',
    'Cart',
    'AI',
    'JSON',
    'PDF',
    'GPS',
    'AND',
    'OR',
    'NOT',
    'Slot',
    // Encoding / Caesar-cipher lesson examples
    'ASCII',
    'Unicode',
    'HI',
    'IJ',
    'kW',
    'kWh',
    'FPS',
    'GPU',
    'UI',
    'ID',
    'ON',
    'OFF',
    'OK',
    'Script',
    'English',
    'Language',
    'WASD',
    'Ctrl',
    'Alt',
    'Shift',
    'Tab',
    'Esc',
    'Space',
    'Enter',
    'Shift',
    'Backspace',
    'Delete',
    'Home',
    'End',
    'PageUp',
    'PageDown',
    's',
    'm',
    'L',
    'x',
    'X',
    'N',
    'W',
    'A',
    'S',
    'D',
    'E',
    'F',
    'V',
    'K',
    'I',
    'B',
    'P',
    'M',
    'H',
    'C',
    'G',
    'Q',
    'R',
    'T',
    'Y',
    'U',
    'O',
    'J',
    'Z',
    'a',
    'b',
    'c',
  ]);

  it('leaves no un-allowed Latin code words in t() output when Arabic code mode is on', () => {
    setLocale('ar-EG');
    setCodeLanguage('ar');
    try {
      const leftovers: Array<{ key: string; words: string[]; text: string }> = [];
      for (const key of Object.keys(arEG)) {
        const rendered = t(key);
        // Strip {placeholder} tokens before checking for Latin words
        const withoutVars = rendered.replace(/\{[A-Za-z0-9_]+\}/g, '');
        const latinWords = withoutVars.match(/[A-Za-z][A-Za-z0-9_-]*/g) ?? [];
        const bad = latinWords.filter((w) => !ALLOWED_LATIN.has(w) && !/^Cart-\d+$/.test(w) && !/^R-\d+$/.test(w));
        if (bad.length > 0) {
          leftovers.push({ key, words: [...new Set(bad)], text: rendered });
        }
      }
      expect(
        leftovers,
        `Found ${leftovers.length} keys with leftover Latin words:\n` +
          leftovers
            .slice(0, 25)
            .map((x) => `  ${x.key}: [${x.words.join(', ')}] => ${x.text}`)
            .join('\n'),
      ).toEqual([]);
    } finally {
      setCodeLanguage('en');
      setLocale('en');
    }
  });

  it('enforces English lock: English UI and Arabic UI with English code are unchanged', () => {
    // 1. English UI with codeLanguage='ar' still has effective code language 'en'
    setLocale('en');
    setCodeLanguage('ar');
    expect(getEffectiveCodeLanguage()).toBe('en');
    expect(t('blocks.drop', undefined, 'drop all')).toBe('drop all');

    // 2. Arabic UI with codeLanguage='en' keeps English code and dual labels untouched
    setLocale('ar-EG');
    setCodeLanguage('en');
    expect(getEffectiveCodeLanguage()).toBe('en');
    expect(t('blocks.drop')).toBe(arEG['blocks.drop'] as string);
    expect(t('scriptErr.ifWhat')).toContain('if storage is full:');

    // 3. Arabic UI with codeLanguage='ar' translates code & drops dual parentheticals
    setCodeLanguage('ar');
    expect(getEffectiveCodeLanguage()).toBe('ar');
    expect(t('blocks.drop')).not.toContain('drop all');
    expect(t('scriptErr.ifWhat')).not.toContain('if storage is full:');

    // Restore defaults
    setCodeLanguage('en');
    setLocale('en');
  });
});
