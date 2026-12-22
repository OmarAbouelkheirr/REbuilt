import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { parseProgram, type Stmt } from '../../../script';
import { voiceIdForText } from '../../audio/hubVoice';
import { play } from '../../audio/sfx';
import { useHubSpeech } from '../../audio/useHubSpeech';
import { profileRule } from '../../learningPath';
import { MISSIONS } from '../../content/missions';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { displayCode, t, useLocale } from '../../i18n';
import { missionBriefLearn, missionTitle } from '../../i18n/content';
import { openLibrary } from '../actions';
import { ConceptDiagram } from './ConceptDiagram';
import { Icon } from '../Icons';
import { doneFlag, LEARNED, seenFlag } from './lessons';
import '../styles/conceptCard.css';

/** Library page (and its diagram) for each concept: the same drawing the Docs show. */
export const CONCEPT_PAGE: Record<string, string> = {
  order: 'sequence',
  loop: 'loops',
  variables: 'variables',
  conditions: 'conditionals',
  'func-define': 'functions',
  'func-params': 'parameters',
  'func-return': 'return-values',
  'use-lists': 'lists',
  'catch-error': 'errors',
  'order-explore': 'delegation',
  'order-bring': 'delegation',
  'order-when': 'delegation',
  'program-workshop': 'building-code',
};

interface ChapterVisualSpec {
  diagramId?: string;
  customVisual?: 'ch1-binary-gates';
  docsPage: string;
  badges: string[];
  summary: string;
}

export const CHAPTER_VISUALS: Record<string, ChapterVisualSpec> = {
  '1': {
    customVisual: 'ch1-binary-gates',
    docsPage: 'guide-power',
    badges: ['Binary → Decimal', 'Logic Gates', 'Camp Power'],
    summary: 'You turned 0/1 switches into numbers and wired logic gates to bring 60 kW online.',
  },
  '2': {
    diagramId: 'sequence',
    docsPage: 'sequence',
    badges: ['Sequence', 'Commands'],
    summary: 'Machines run instructions one step at a time, top to bottom.',
  },
  '3': {
    diagramId: 'loops',
    docsPage: 'loops',
    badges: ['Loops', 'Variables', 'Conditions'],
    summary: 'Repeat trips automatically, count them in a variable, and check before acting.',
  },
  '4': {
    diagramId: 'dependency',
    docsPage: 'building-code',
    badges: ['Building Code', 'Dependencies'],
    summary: 'Each building runs its own code: the pump feeds the farm, power feeds everything, and the camp runs itself.',
  },
  '5': {
    diagramId: 'functions',
    docsPage: 'functions',
    badges: ['Functions', 'Parameters', 'Return Values'],
    summary: 'Package reusable jobs once and call them across multiple machines.',
  },
  '6': {
    diagramId: 'lists',
    docsPage: 'lists',
    badges: ['Lists', 'For-Each Loops'],
    summary: 'Store multiple targets in one list and supply every site with a single loop.',
  },
  '7': {
    diagramId: 'errors',
    docsPage: 'errors',
    badges: ['Try / On Error', 'Recovery'],
    summary: 'Catch full stores or empty piles gracefully so your camp never stalls.',
  },
  '8': {
    docsPage: 'encoding',
    badges: ['Encoding', 'Letters as Numbers', 'Shift Cipher'],
    summary: 'Letters are stored as numbers (A=1 … Z=26). You decoded numbers and undid a shift cipher.',
  },
  '9': {
    diagramId: 'delegation',
    docsPage: 'delegation',
    badges: ['Events', 'Delegation'],
    summary: 'Coordinate explorers and automated routes across the entire valley.',
  },
};

function Chapter1Visual() {
  const bits = [
    { place: 8, on: true },
    { place: 4, on: false },
    { place: 2, on: true },
    { place: 1, on: false },
  ];
  return (
    <div
      className="ch1-visual-grid"
      aria-label={t('concept.ch1.aria', undefined, 'Binary to Decimal and Logic Gates illustration')}
    >
      <div className="ch1-visual-box">
        <div className="ch1-visual-label">
          <span className="ch1-step-dot">1</span>
          <strong>{t('concept.ch1.binTitle', undefined, 'Binary → Decimal')}</strong>
        </div>
        <div className="ch1-bits-row">
          {bits.map((b) => (
            <div key={b.place} className={`ch1-bit ${b.on ? 'is-on' : ''}`}>
              <small>{b.place}</small>
              <b>{b.on ? '1' : '0'}</b>
            </div>
          ))}
          <span className="ch1-eq">=</span>
          <div className="ch1-result">
            <small>8 + 2</small>
            <b>10</b>
          </div>
        </div>
        <p className="ch1-caption">
          {t('concept.ch1.binCaption', undefined, 'ON (1) and OFF (0) switches add up by place value.')}
        </p>
      </div>

      <div className="ch1-visual-box">
        <div className="ch1-visual-label">
          <span className="ch1-step-dot">2</span>
          <strong>{t('concept.ch1.gatesTitle', undefined, 'Logic Gates')}</strong>
        </div>
        <svg
          className="ch1-gate-svg"
          viewBox="0 0 230 82"
          role="img"
          aria-label={t('concept.ch1.gateAria', undefined, 'AND logic gate: 1 and 1 equals ON')}
        >
          {/* Input wires */}
          <line x1="36" y1="24" x2="84" y2="24" stroke="var(--ui-ink)" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="36" y1="58" x2="84" y2="58" stroke="var(--ui-ink)" strokeWidth="3.5" strokeLinecap="round" />
          {/* Input badges */}
          <rect x="6" y="10" width="32" height="28" rx="7" fill="var(--ui-amber)" stroke="var(--ui-ink)" strokeWidth="2.5" />
          <text x="22" y="29" textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--ui-ink)">1</text>
          <rect x="6" y="44" width="32" height="28" rx="7" fill="var(--ui-amber)" stroke="var(--ui-ink)" strokeWidth="2.5" />
          <text x="22" y="63" textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--ui-ink)">1</text>
          {/* AND gate body */}
          <path
            d="M84 12 H118 A29 29 0 0 1 118 70 H84 Z"
            fill="var(--ui-card)"
            stroke="var(--ui-ink)"
            strokeWidth="3"
          />
          <text x="111" y="46" textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--ui-ink)">AND</text>
          {/* Output wire */}
          <line x1="147" y1="41" x2="174" y2="41" stroke="var(--ui-teal)" strokeWidth="4" strokeLinecap="round" />
          {/* Output badge */}
          <rect x="174" y="21" width="50" height="40" rx="10" fill="var(--ui-teal)" stroke="var(--ui-ink)" strokeWidth="2.5" />
          <text x="199" y="39" textAnchor="middle" fontSize="11" fontWeight="800" fill="var(--ui-card)">
            {t('concept.ch1.on', undefined, 'ON')}
          </text>
          <text x="199" y="53" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--ui-amber-light)">60 kW</text>
        </svg>
        <p className="ch1-caption">
          {t('concept.ch1.gatesCaption', undefined, 'Gates combine inputs into one power signal.')}
        </p>
      </div>
    </div>
  );
}

type ConceptFamily = 'flow' | 'logic' | 'data' | 'modular' | 'safety';

const CONCEPT_PROMPTS: Record<
  string,
  { name: string; prompt: string; realWorld: string; family: ConceptFamily; familyLabel: string }
> = {
  order: {
    name: 'Sequence',
    prompt: 'Tap the first step that runs.',
    realWorld: 'A recipe read top to bottom.',
    family: 'flow',
    familyLabel: 'Control Flow',
  },
  loop: {
    name: 'Loop',
    prompt: 'Tap the line that repeats your steps.',
    realWorld: 'Washing plates one after another.',
    family: 'flow',
    familyLabel: 'Control Flow',
  },
  variables: {
    name: 'Variable',
    prompt: 'Tap the lines that store and say the count.',
    realWorld: 'A scoreboard counter.',
    family: 'data',
    familyLabel: 'Memory & Data',
  },
  conditions: {
    name: 'Condition',
    prompt: 'Tap the line that makes Cart-1 decide.',
    realWorld: 'A hallway light sensor.',
    family: 'logic',
    familyLabel: 'Decision Logic',
  },
  'func-define': {
    name: 'Function',
    prompt: 'Tap the line that defines your reusable job.',
    realWorld: 'A saved recipe you reuse.',
    family: 'modular',
    familyLabel: 'Reusable Code',
  },
  'func-params': {
    name: 'Parameter',
    prompt: 'Tap the line that takes inputs.',
    realWorld: 'A blender jar for any fruit.',
    family: 'modular',
    familyLabel: 'Reusable Code',
  },
  'func-return': {
    name: 'Return',
    prompt: 'Tap the line that hands back an answer.',
    realWorld: 'A thermometer giving you a number.',
    family: 'modular',
    familyLabel: 'Reusable Code',
  },
  'use-lists': {
    name: 'List & Loop',
    prompt: 'Tap the line that loops through your list.',
    realWorld: 'A shopping list you tick off.',
    family: 'data',
    familyLabel: 'Memory & Data',
  },
  'catch-error': {
    name: 'Error Handling',
    prompt: 'Tap the line that catches a problem.',
    realWorld: 'A GPS rerouting around a closed road.',
    family: 'safety',
    familyLabel: 'Reliability',
  },
  'order-when': {
    name: 'Event',
    prompt: 'Tap the line that waits for a signal.',
    realWorld: 'Answering a doorbell when it rings.',
    family: 'logic',
    familyLabel: 'Decision Logic',
  },
};

const KEYWORDS = new Set([
  'if',
  'else',
  'elif',
  'repeat',
  'times',
  'forever',
  'while',
  'for',
  'each',
  'in',
  'function',
  'def',
  'return',
  'set',
  'to',
  'and',
  'or',
  'not',
  'try',
  'on',
  'error',
  'when',
  'is',
  'true',
  'false',
]);

const COMMANDS = new Set([
  'go',
  'pick',
  'up',
  'drop',
  'all',
  'wait',
  'say',
  'print',
  'craft',
  'route',
  'send',
  'turn',
  'off',
  'stop',
  'explore',
  'bring',
]);

/** Lightweight tokenizer matching REBOOT's CodeMirror syntax colors (from CSS variables). */
function renderHighlightedLine(line: string): ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return <span className="syn-comment">{line}</span>;
  }
  const tokens: ReactNode[] = [];
  const re = /("[^"]*"|'[^']*'|[0-9]+(?:\.[0-9]+)?|[A-Za-z_][A-Za-z0-9_'-]*|\s+|.)/g;
  let match: RegExpExecArray | null;
  let firstWordSeen = false;
  let i = 0;
  while ((match = re.exec(line)) !== null) {
    const tok = match[0];
    if (/^\s+$/.test(tok)) {
      tokens.push(tok);
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      tokens.push(
        <span key={i} className="syn-string">
          {tok}
        </span>,
      );
      firstWordSeen = true;
    } else if (/^[0-9]/.test(tok)) {
      tokens.push(
        <span key={i} className="syn-number">
          {tok}
        </span>,
      );
      firstWordSeen = true;
    } else if (/^[A-Za-z_]/.test(tok)) {
      const lower = tok.toLowerCase();
      if (KEYWORDS.has(lower)) {
        tokens.push(
          <span key={i} className="syn-keyword">
            {tok}
          </span>,
        );
      } else if (COMMANDS.has(lower) && !firstWordSeen) {
        tokens.push(
          <span key={i} className="syn-command">
            {tok}
          </span>,
        );
      } else if (COMMANDS.has(lower)) {
        tokens.push(
          <span key={i} className="syn-command">
            {tok}
          </span>,
        );
      } else {
        tokens.push(
          <span key={i} className="syn-ident">
            {tok}
          </span>,
        );
      }
      firstWordSeen = true;
    } else {
      tokens.push(
        <span key={i} className="syn-op">
          {tok}
        </span>,
      );
      firstWordSeen = true;
    }
    i++;
  }
  return tokens;
}

function walkStmts(stmts: readonly Stmt[], visit: (s: Stmt) => void): void {
  for (const s of stmts) {
    visit(s);
    if ('body' in s && Array.isArray(s.body)) walkStmts(s.body as readonly Stmt[], visit);
    if ('elseBody' in s && Array.isArray(s.elseBody)) walkStmts(s.elseBody as readonly Stmt[], visit);
    if ('handler' in s && Array.isArray(s.handler)) walkStmts(s.handler as readonly Stmt[], visit);
  }
}

/**
 * Pure AST line detector returning 1-based target line numbers for the concept interaction.
 * For `variables` in coder mode, returns both the `set` and `say` lines when present.
 */
export function detectConceptLines(source: string, conceptKey: string): number[] {
  const lines = source.split('\n');
  const firstNonEmpty = () => {
    const idx = lines.findIndex((l) => l.trim().length > 0 && !l.trim().startsWith('#'));
    return idx >= 0 ? [idx + 1] : [1];
  };
  const textLine = (re: RegExp) => {
    const idx = lines.findIndex((l) => !l.trim().startsWith('#') && re.test(l));
    return idx >= 0 ? [idx + 1] : firstNonEmpty();
  };
  if (conceptKey === 'order-explore') return textLine(/\bnadia\.explore\(/);
  if (conceptKey === 'order-bring') return textLine(/\bnadia\.bring\(/);
  if (conceptKey === 'program-workshop') return textLine(/^\s*(craft|make)\b/);
  let body: Stmt[];
  let functions: { line: number; body: Stmt[]; params: string[] }[];
  try {
    const parsed = parseProgram(source);
    body = parsed.program.body;
    functions = [...parsed.program.functions.values()];
  } catch {
    return firstNonEmpty();
  }

  const all: Stmt[] = [...body];
  for (const fn of functions) all.push(...fn.body);

  if (conceptKey === 'order') return firstNonEmpty();

  if (conceptKey === 'loop') {
    let found: number | null = null;
    walkStmts(all, (s) => {
      if (found === null && (s.kind === 'repeat' || s.kind === 'forever')) {
        found = s.line;
      }
    });
    return found !== null ? [found] : firstNonEmpty();
  }

  if (conceptKey === 'variables') {
    let setLine: number | null = null;
    let sayLine: number | null = null;
    walkStmts(all, (s) => {
      if (s.kind === 'set' && setLine === null) setLine = s.line;
      if (s.kind === 'command' && s.command === 'say' && sayLine === null) sayLine = s.line;
    });
    const out: number[] = [];
    if (setLine !== null) out.push(setLine);
    if (sayLine !== null && sayLine !== setLine) out.push(sayLine);
    return out.length > 0 ? out : firstNonEmpty();
  }

  if (conceptKey === 'conditions') {
    let found: number | null = null;
    walkStmts(all, (s) => {
      if (found === null && s.kind === 'if') found = s.line;
    });
    return found !== null ? [found] : firstNonEmpty();
  }

  if (conceptKey === 'func-define' || conceptKey === 'func-params') {
    if (functions.length > 0) return [functions[0].line];
    return firstNonEmpty();
  }

  if (conceptKey === 'func-return') {
    let found: number | null = null;
    walkStmts(all, (s) => {
      if (found === null && s.kind === 'return') found = s.line;
    });
    return found !== null ? [found] : firstNonEmpty();
  }

  if (conceptKey === 'use-lists') {
    let found: number | null = null;
    walkStmts(all, (s) => {
      if (found === null && s.kind === 'forEach') found = s.line;
    });
    return found !== null ? [found] : firstNonEmpty();
  }

  if (conceptKey === 'catch-error') {
    let found: number | null = null;
    walkStmts(all, (s) => {
      if (found === null && s.kind === 'try') found = s.line;
    });
    return found !== null ? [found] : firstNonEmpty();
  }

  if (conceptKey === 'order-when') {
    let found: number | null = null;
    walkStmts(all, (s) => {
      if (found === null && s.kind === 'when') found = s.line;
    });
    return found !== null ? [found] : firstNonEmpty();
  }

  return firstNonEmpty();
}

/** Where the learned code lives: Nadia's orders, the Workshop, or Cart-1 (F15/F32). */
function getConceptSource(world: GameWorld, key: string | null): { source: string; label: string } {
  if (key?.startsWith('order-') && world.ordersSource.trim()) {
    return { source: world.ordersSource, label: t('concept.src.nadia', undefined, 'Nadia · Your orders') };
  }
  if (key === 'program-workshop') {
    const shop = world.buildings.find((b) => b.type === 'workshop' && b.codeSource?.trim());
    if (shop?.codeSource)
      return { source: shop.codeSource, label: t('concept.src.workshop', undefined, 'Workshop · Your program') };
  }
  return { source: getPlayerSource(world), label: t('concept.src.cart1', undefined, 'Cart-1 · Your program') };
}

function getPlayerSource(world: GameWorld): string {
  const cart = world.machines.find((m) => m.name === 'Cart-1');
  if (cart?.programId) {
    const p = world.program(cart.programId);
    if (p && !p.readOnly && p.source.trim()) return p.source;
  }
  const any = world.programs.find((p) => !p.readOnly && p.source.trim());
  return any?.source ?? '';
}

/** Maps each LEARNED objective key to its owning campaign chapter id (`'1'`..`'9'`). */
const CONCEPT_CHAPTER: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const m of MISSIONS) {
    for (const o of m.objectives) out[o.id] = m.id;
  }
  return out;
})();

/**
 * Selects only unseen concepts that belong to the relevant chapter so an un-dismissed concept
 * from an earlier chapter (e.g. Ch 7 `catch-error`) can never hijack a later chapter card (e.g. Ch 8).
 */
export function selectActiveLearnedConcept(
  flags: ReadonlySet<string>,
  opts: { chapterCompleteMissionId?: string | null; activeMissionId?: string | null },
): { pendingAll: string[]; learnedKey: string | null } {
  const pendingAll = Object.keys(LEARNED).filter(
    (k) => flags.has(doneFlag(k)) && !flags.has(seenFlag(k)),
  );
  const scopeMissionId = opts.chapterCompleteMissionId ?? opts.activeMissionId ?? null;
  const scoped = scopeMissionId
    ? pendingAll.filter((k) => CONCEPT_CHAPTER[k] === scopeMissionId)
    : pendingAll;
  return { pendingAll, learnedKey: scoped[scoped.length - 1] ?? null };
}

/**
 * Collectible ConceptCard replacing LearnedPopup, ChapterCompleteCard, ChapterBriefCard, and mid-chapter BeforeAfterCard.
 * Waits ~2.2s after the success moment before appearing, never interrupts mid-run.
 */
export function ConceptCard({ world }: { world: GameWorld }) {
  const uiLocale = useLocale();
  const baLocale: 'ar' | 'en' = uiLocale === 'ar-EG' ? 'ar' : 'en';
  useGame((s) => s.version);
  const cinematic = useGame((s) => s.cinematic);
  const minigame = useGame((s) => s.minigame);
  const chapterComplete = useGame((s) => s.chapterComplete);
  const beforeAfter = useGame((s) => s.beforeAfterCard);
  const profile = useGame((s) => s.profile);
  const director = useGame((s) => s.director);
  const briefPref = useGame((s) => s.settings.briefConceptCards);

  const isChapterEnd = Boolean(chapterComplete);
  const { pendingAll: pending, learnedKey } = selectActiveLearnedConcept(world.flags, {
    chapterCompleteMissionId: chapterComplete?.missionId ?? null,
    activeMissionId: director?.mission?.id ?? null,
  });
  const activeKey = isChapterEnd
    ? `complete:${chapterComplete!.missionId}:${learnedKey ?? 'chapter'}`
    : learnedKey;

  // Wait ~2.2s after success moment so the player watches the result first, never mid-run.
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [unlockLeft, setUnlockLeft] = useState(0);

  const isCoder = profileRule(profile).freeSwitch;
  const isKid = !isCoder && profile.age_band === 'under_10';
  const { source, label: sourceLabel } = useMemo(
    () => (activeKey ? getConceptSource(world, learnedKey) : { source: '', label: '' }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeKey, learnedKey, world, uiLocale],
  );
  const lines = useMemo(() => (source ? source.split('\n') : []), [source]);
  const targetLines = useMemo(() => {
    if (!learnedKey || !source) return [];
    const all = detectConceptLines(source, learnedKey);
    // Variables requires both set + say for coders; single line for kids/blocks keeps it crisp.
    return learnedKey === 'variables' && !isCoder ? all.slice(0, 1) : all;
  }, [learnedKey, source, isCoder]);

  const waitSecs = isCoder && briefPref ? 2 : 3;

  useEffect(() => {
    if (!activeKey || cinematic || minigame) return;
    // Wait long enough for the player to watch their code actually run in the world before popping up the card.
    const delayMs = isCoder && briefPref ? 3000 : 4500;
    const t = window.setTimeout(() => {
      setUnlockLeft(waitSecs);
      setReadyKey(activeKey);
    }, delayMs);
    return () => window.clearTimeout(t);
  }, [activeKey, cinematic, minigame, isCoder, briefPref, waitSecs]);

  useEffect(() => {
    if (!readyKey || readyKey !== activeKey || unlockLeft <= 0) return;
    const t = window.setTimeout(() => setUnlockLeft((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [readyKey, activeKey, unlockLeft]);

  const isOpen = Boolean(activeKey && readyKey === activeKey && !cinematic && !minigame);

  useEffect(() => {
    useGame.setState({ conceptCardOpen: isOpen });
    return () => {
      if (useGame.getState().conceptCardOpen) useGame.setState({ conceptCardOpen: false });
    };
  }, [isOpen]);

  // The chapter outro is spoken while the chapter-end card is up (it replaced ChapterCompleteCard).
  const outroVisible = Boolean(chapterComplete && !learnedKey && isOpen);
  useHubSpeech(
    (chapterComplete?.outro ?? []).map((l) => voiceIdForText(l.text)),
    outroVisible && chapterComplete ? `${chapterComplete.missionId}@${chapterComplete.completedAt}` : null,
  );

  if (!isOpen) return null;

  const rawMeta = learnedKey ? CONCEPT_PROMPTS[learnedKey] : undefined;
  const meta = learnedKey
    ? rawMeta
      ? {
          name: t(`concept.prompt.${learnedKey}.name`, undefined, rawMeta.name),
          prompt: rawMeta.prompt,
          realWorld: t(`concept.prompt.${learnedKey}.realWorld`, undefined, rawMeta.realWorld),
          family: rawMeta.family,
          familyLabel: t(`concept.family.${rawMeta.family}`, undefined, rawMeta.familyLabel),
        }
      : {
          name: t(`learned.${learnedKey}.word`, undefined, LEARNED[learnedKey]?.word ?? learnedKey),
          prompt: '',
          realWorld: '',
          family: 'flow' as ConceptFamily,
          familyLabel: t('concept.family.default', undefined, 'Concept'),
        }
    : null;

  const familyClass = meta ? `family-${meta.family}` : 'family-complete';

  const page = learnedKey ? CONCEPT_PAGE[learnedKey] : undefined;
  const chapterVisual =
    isChapterEnd && chapterComplete?.number ? CHAPTER_VISUALS[chapterComplete.number] : undefined;
  const docsPage = page ?? chapterVisual?.docsPage;
  const openDocs = () => {
    if (!docsPage) return;
    finish();
    openLibrary(docsPage);
  };

  const locked = unlockLeft > 0;

  const finish = () => {
    for (const k of pending) world.flags.add(seenFlag(k));
    if (isChapterEnd) {
      if (director) {
        if (director.s.phase === 'waiting') {
          director.s.offerTimer = 0;
          director.tick(world, 0);
        }
        if (director.s.phase === 'offer') {
          director.accept(world);
        }
      }
      useGame.setState({
        chapterComplete: null,
        beforeAfterCard: null,
        offerDeferred: false,
        briefOpen: false,
      });
    } else {
      useGame.setState({ beforeAfterCard: null });
    }
    useGame.getState().bump();
    play('click');
  };

  // Derive collected concepts from the current world save (never leaked across saves via localStorage).
  const collected = Object.keys(LEARNED)
    .filter((k) => world.flags.has(doneFlag(k)))
    .map((k) =>
      CONCEPT_PROMPTS[k]
        ? t(`concept.prompt.${k}.name`, undefined, CONCEPT_PROMPTS[k].name)
        : t(`learned.${k}.word`, undefined, LEARNED[k]?.word ?? k),
    );
  const modeClass = isCoder ? 'is-code-view' : isKid ? 'is-card-view' : 'is-block-view';
  const totalCards = Object.keys(CONCEPT_PROMPTS).length;
  const cardIndex = learnedKey ? Math.max(1, Object.keys(CONCEPT_PROMPTS).indexOf(learnedKey) + 1) : 0;
  const chapterCompleteTitle = t(
    'concept.chapterCompleteTitle',
    { number: chapterComplete?.number ?? '' },
    `Chapter ${chapterComplete?.number ?? ''} Complete`,
  );

  return (
    <div
      className="concept-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={meta ? meta.name : t('concept.chapterCompleteAria', undefined, 'Chapter complete')}
    >
      <div className={`concept-card card ${familyClass} ${isCoder ? 'is-coder' : ''}`}>
        {/* Collectible card header banner */}
        <div className="concept-banner">
          <div className="concept-banner-left">
            <span className="concept-badge-star" aria-hidden>
              <Icon name="star" size={20} />
            </span>
            <div>
              <small className="concept-kicker">
                {isChapterEnd
                  ? chapterCompleteTitle
                  : t(
                      'concept.kicker',
                      { family: meta?.familyLabel ?? t('concept.unlocked', undefined, 'Unlocked') },
                      `Concept Card · ${meta?.familyLabel ?? 'Unlocked'}`,
                    )}
              </small>
              <h2 className="concept-heading">{meta ? meta.name : chapterCompleteTitle}</h2>
            </div>
          </div>
          {learnedKey && (
            <span className="concept-serial" title={t('concept.serialTitle', undefined, 'Concept deck number')}>
              #{String(cardIndex).padStart(2, '0')}/{totalCards}
            </span>
          )}
        </div>

        <div className="concept-body">
          {page ? (
            <div className="concept-hero">
              <ConceptDiagram id={page} />
            </div>
          ) : chapterVisual?.customVisual === 'ch1-binary-gates' ? (
            <div className="concept-hero">
              <Chapter1Visual />
            </div>
          ) : chapterVisual?.diagramId ? (
            <div className="concept-hero">
              <ConceptDiagram id={chapterVisual.diagramId} />
            </div>
          ) : null}

          {meta && lines.length > 0 && (
            <div className="concept-quiz-block">
              <div
                className="concept-code-frame"
                role="group"
                aria-label={t('concept.yourProgramAria', undefined, 'Your program')}
              >
                <div className="concept-code-bar">
                  <span className="concept-dot" />
                  <span className="concept-dot" />
                  <span className="concept-dot" />
                  <small>{sourceLabel}</small>
                </div>
                <div className="concept-lines">
                  {lines.map((txt, idx) => {
                    const ln = idx + 1;
                    if (!txt.trim()) return null;
                    const isTarget = targetLines.includes(ln);
                    const cls = ['concept-line', modeClass, isTarget ? 'is-correct' : '']
                      .filter(Boolean)
                      .join(' ');
                    const shown = displayCode(txt);
                    return (
                      <div key={ln} className={cls}>
                        <span className="concept-line-num">{ln}</span>
                        <code>{shown === txt ? renderHighlightedLine(txt) : shown}</code>
                        {isTarget && (
                          <span className="concept-line-check" aria-hidden>
                            ✓
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {meta && (
            <div className={`concept-reveal ${isKid ? 'is-kid' : ''}`} role="status">
              <div className="concept-sparkles" aria-hidden>
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="concept-reveal-copy">
                <strong>{t('concept.cardCollected', undefined, 'Card Collected!')}</strong>
                {meta.realWorld && (
                  <small>{t('concept.inRealLife', { text: meta.realWorld }, `In real life: ${meta.realWorld}`)}</small>
                )}
              </div>
              <span className="concept-reveal-star" aria-hidden>
                <Icon name="star" size={isKid ? 38 : 30} />
              </span>
            </div>
          )}

          {isChapterEnd && (
            <>
              {(chapterVisual?.badges.length || collected.length > 0) && (
                <div className="concept-deck">
                  {(chapterVisual
                    ? chapterVisual.badges.map((b) => t(`concept.badge.${b}`, undefined, b))
                    : collected.slice(-6)
                  ).map((c) => (
                    <span key={c} className="concept-chip">
                      <Icon name="star" size={14} /> {c}
                    </span>
                  ))}
                </div>
              )}
              {(chapterVisual?.summary || chapterComplete?.learn) && (
                <p className="concept-summary-line">
                  <strong>
                    {chapterComplete ? missionTitle(chapterComplete.missionId, chapterComplete.title) : ''}:
                  </strong>{' '}
                  {chapterVisual && chapterComplete?.number
                    ? t(`concept.ch.${chapterComplete.number}.summary`, undefined, chapterVisual.summary)
                    : chapterComplete
                      ? missionBriefLearn(chapterComplete.missionId, chapterComplete.learn)
                      : ''}
                </p>
              )}
              {beforeAfter && beforeAfter.metrics.length > 0 && (
                <div className="concept-stats">
                  {beforeAfter.metrics.slice(0, 2).map((s) => (
                    <div key={s.label.en} className="concept-stat">
                      <small>{s.label[baLocale] || s.label.en}</small>
                      <b>
                        {s.before} → {s.after}
                      </b>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="concept-actions">
          {docsPage && (
            <button type="button" className="kit kit-cream kit-sm concept-docs" onClick={openDocs}>
              <Icon name="library" size={16} />
              <span>{t('concept.openDocs', undefined, 'Open the Docs')}</span>
            </button>
          )}
          <div className="concept-actions-right">
            <button
              type="button"
              className={`concept-continue-btn ${locked ? 'is-filling' : 'is-ready'}`}
              style={{ '--fill-ms': `${waitSecs * 1000}ms` } as CSSProperties}
              disabled={locked}
              onClick={finish}
            >
              <span className="concept-continue-label">{t('concept.continue', undefined, 'Continue →')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
