/**
 * Card lessons: Sequence (Chapter 3) and Loops (Chapter 4) teach by letting the player see the
 * program fail first, then fix it with hints on the cards themselves, then naming the idea.
 * The guide only ever shows one short line; the coding word appears once the player has done it.
 */
import { t } from '../../i18n';
import type { Machine, Program } from '../../sim/types';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { sourceToCards, type CardStep } from '../editors/cards';

export type CardLessonId = 'order' | 'loop';
export const CARD_LESSONS: readonly string[] = ['order', 'loop'];

/** What the player has done in the current lesson. Kept outside React so closing the panel keeps it. */
interface RunLog {
  runs: number;
  firstRunAt: number;
  lastSource: string;
}
const runLog = new Map<string, RunLog>();

function activeObjectiveId(world: GameWorld): string | undefined {
  const view = useGame.getState().director?.view(world);
  return view?.objectives.find((o) => !o.done)?.id;
}

/** Called by the Run and Step buttons. */
export function recordRun(world: GameWorld, program: Program): void {
  const key = `${activeObjectiveId(world) ?? '-'}:${program.id}`;
  const log = runLog.get(key) ?? { runs: 0, firstRunAt: world.time, lastSource: '' };
  log.runs += 1;
  log.lastSource = program.source;
  runLog.set(key, log);
}

export function resetLessonRuns(): void {
  runLog.clear();
}

// ---------------------------------------------------------------- card checks

const isPile = (place: string | undefined) => !!place && /scrap|pile|cache/i.test(place);

export interface CardCheck {
  /** One mark per card: ok, bad, or not judged (after the first bad card). */
  marks: Array<'ok' | 'bad' | null>;
  bad: number;
  reason: string;
  /** True when the cards would bring a load to a store. */
  delivers: boolean;
}

/** Walks the cards the way Cart-1 would: where is it, and is it carrying anything? */
export function checkCards(steps: CardStep[]): CardCheck {
  let at: string | undefined;
  let carrying = false;
  let delivers = false;
  const marks: CardCheck['marks'] = steps.map(() => null);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    let reason = '';
    if (s.verb === 'go') at = s.place;
    else if (s.verb === 'pick') {
      if (!at) reason = t('lessons.check.notAtPile');
      else if (!isPile(at)) reason = t('lessons.check.nothingHere', { at });
      else carrying = true;
    } else if (s.verb === 'drop') {
      if (!carrying) reason = t('lessons.check.handsEmpty');
      else if (isPile(at)) reason = t('lessons.check.dropOnPile');
      else {
        carrying = false;
        delivers = true;
      }
    }
    if (reason) {
      marks[i] = 'bad';
      return { marks, bad: i, reason, delivers: false };
    }
    marks[i] = 'ok';
  }
  return {
    marks,
    bad: -1,
    reason: delivers ? '' : t('lessons.check.neverDrops'),
    delivers,
  };
}

/** Which way to move the first bad card so more of the program works: -1 up, 1 down, 0 unknown. */
export function nudgeFor(steps: CardStep[]): -1 | 0 | 1 {
  const now = checkCards(steps);
  if (now.bad < 0) return 0;
  const score = (c: CardCheck) => (c.bad < 0 ? (c.delivers ? 1000 : 500) : c.bad);
  let best: -1 | 0 | 1 = 0;
  let bestScore = score(now);
  for (const d of [1, -1] as const) {
    const j = now.bad + d;
    if (j < 0 || j >= steps.length) continue;
    const moved = [...steps];
    [moved[now.bad], moved[j]] = [moved[j], moved[now.bad]];
    const sc = score(checkCards(moved));
    if (sc > bestScore) {
      best = d;
      bestScore = sc;
    }
  }
  // Moving a card that needs something before it: down is the honest default.
  return best || 1;
}

/** Cart-1 explains its own runtime error in plain words. */
export function machineSays(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('nothing to drop')) return t('lessons.says.nothingToDrop');
  if (m.includes('nothing here to pick up')) return t('lessons.says.nothingToPickUp');
  if (m.includes('full')) return t('lessons.says.full');
  if (m.includes('empty')) return t('lessons.says.empty');
  return message;
}

// ---------------------------------------------------------------- lesson state

export type CoachFocus = 'run' | 'repeat' | 'cards' | null;

export interface CardCoach {
  lesson: string;
  /** The one instruction the guide shows. */
  line: string;
  /** Cart-1 speaking, after something went wrong or right. */
  quote?: string;
  /** Short background, folded behind "Why?". */
  why: string;
  focus: CoachFocus;
  /** Mark cards ✓ / ? while the player rearranges them. */
  showChecks: boolean;
  /** Pulse the arrow that fixes the first bad card. */
  showNudge: boolean;
  /** The card Cart-1 stopped on, while the cards are unchanged since that run. */
  stuck: number;
  /** Text lessons: offer starter code (only once the player has seen the problem). */
  starter?: boolean;
}

export function cardCoach(
  world: GameWorld,
  machine: Machine,
  program: Program,
  objectiveId: string | undefined,
): CardCoach | null {
  if (objectiveId !== 'order' && objectiveId !== 'loop') return null;
  const cards = sourceToCards(program.source);
  if (!cards) return null;
  const log = runLog.get(`${objectiveId}:${program.id}`);
  const runs = log?.runs ?? 0;
  const edited = !log || log.lastSource !== program.source;
  const rt = machine.runtime;
  const live = !!rt && !rt.finished && machine.state === 'running' && !edited;
  const failed = !!rt?.error && !edited;
  const stuckLine = failed && rt?.error ? rt.error.line : 0;
  const stuck = stuckLine ? (cards.repeat === 'off' ? stuckLine - 1 : stuckLine - 2) : -1;

  if (objectiveId === 'order') {
    const why = t('lessons.order.why');
    const base = { lesson: 'order' as const, why, stuck: -1, showChecks: false, showNudge: false };
    if (runs === 0)
      return {
        ...base,
        line: t('lessons.order.run0'),
        focus: 'run',
      };
    if (live) return { ...base, line: t('lessons.watchCart'), focus: null };
    const check = checkCards(cards.steps);
    const slow = runs >= 2 || world.time - (log?.firstRunAt ?? world.time) > 30;
    if (failed)
      return {
        ...base,
        quote: machineSays(rt!.error!.message),
        line: t('lessons.order.stuckRed'),
        focus: 'cards',
        stuck,
        showNudge: slow,
      };
    if (check.bad < 0 && check.delivers)
      return { ...base, line: t('lessons.order.looksRight'), focus: 'run', showChecks: true };
    return {
      ...base,
      line: check.bad < 0 ? t('lessons.order.stillNeverDrops') : t('lessons.order.wrongSpot'),
      focus: 'cards',
      showChecks: true,
      showNudge: slow,
    };
  }

  // Loops: one Run is one trip; the camp needs four.
  const why = t('lessons.loop.why');
  const base = { lesson: 'loop' as const, why, stuck, showChecks: false, showNudge: false };
  const repeatOn = cards.repeat !== 'off';
  if (failed)
    return {
      ...base,
      quote: machineSays(rt!.error!.message),
      line: t('lessons.loop.stuckRed'),
      focus: 'cards',
    };
  if (!repeatOn) {
    if (runs === 0)
      return {
        ...base,
        line: t('lessons.loop.need16'),
        focus: 'run',
      };
    if (live) return { ...base, line: t('lessons.loop.countTrips'), focus: null };
    return {
      ...base,
      quote: t('lessons.loop.oneTripQuote'),
      line: t('lessons.loop.turnOnRepeat'),
      focus: 'repeat',
    };
  }
  if (live) return { ...base, line: t('lessons.loop.goingRound'), focus: null };
  const times = cards.repeat === 'forever' ? Infinity : cards.times;
  if (times < 2)
    return {
      ...base,
      line: t('lessons.loop.setTimes'),
      focus: 'repeat',
    };
  return {
    ...base,
    line:
      cards.repeat === 'forever'
        ? t('lessons.loop.willDoForever')
        : t('lessons.loop.willDoTimes', { times }),
    focus: 'run',
  };
}

// ---------------------------------------------------------------- text lessons

interface TextLesson {
  /** Shown before the first Run: what to watch for. Omit when there is nothing to see fail. */
  watch?: string;
  /** What Cart-1 says when the problem program finishes without an error (the problem isn't a crash). */
  finishedQuote?: string;
  /** The task, once the problem has been seen. */
  fix: string;
  why: string;
}

/** Code lessons, keyed by objective id. Each problem program comes from LESSON_PROGRAMS in missions. */
export const TEXT_LESSONS: Record<string, TextLesson> = {
  variables: {
    watch: 'Ruth wants to know how many trips Cart-1 has made. Press ▶ Run and listen to what it says.',
    finishedQuote: 'Trip done! …but which trip? I can’t remember numbers.',
    fix: 'Give Cart-1 a memory: a variable. Start it at 0 before the loop, add 1 after each drop, and say it.',
    why: 'A variable is a named box. "set trips to 0" puts 0 in it; "set trips to trips + 1" takes what’s inside and adds 1.',
  },
  conditions: {
    watch: 'The Hub is almost full. Press ▶ Run and see what happens when Cart-1 tries to drop.',
    fix: 'Cart-1 drops without looking. Make it check first: "if hub is full:" wait or stop, "else:" drop all.',
    why: 'An "if" asks a yes/no question about the world. Its indented lines only run when the answer is yes.',
  },
  'func-define': {
    fix: 'A loop can only repeat identical lines back-to-back. Wrap your haul steps in "function bring_scrap():" so you can call it by name before & after other tasks (and upgrade it later!).',
    why: 'A function gives a reusable name to a job. Unlike a loop, you can call it anywhere in your script (even with different steps in between) and upgrade it in one place.',
  },
  'func-params': {
    fix: 'Problem: bring_scrap() only knows ONE hardcoded pile. Upgrade YOUR function to take inputs — "function haul(source, dest):" — and call it for both "scrap pile" and "east scrap pile".',
    why: 'Parameters are input slots! Instead of writing a separate function for every pile & building, haul(source, dest) works for ANY pile and ANY destination.',
  },
  'func-return': {
    fix: 'Problem: Typing "hub" or "warehouse" by hand breaks when storage fills up. Keep haul(source, dest), add "function pick_dest():" that returns "warehouse" if hub is full else "hub", then pass its result into haul().',
    why: '"return" hands an answer back out of a function so your script decides where to deliver automatically (even "building site" when constructing!).',
  },
  'use-lists': {
    fix: 'Keep your haul(source, dest) and pick_dest() functions! Put your piles in a list ["scrap pile", "east scrap pile"] and loop through them with "for each pile in piles:".',
    why: 'Lists + "for each" build right on top of your functions — add a new pile to the list and Cart-1 visits it automatically with zero extra lines.',
  },
  'catch-error': {
    fix: '"roadside scrap" is empty! Add it to your piles list and wrap your haul() call in "try: / on error:" so Cart-1 skips empty piles and serves the whole camp automatically forever.',
    why: 'With functions + return + lists + try/on error (+ repeat forever:), Cart-1 becomes a fully autonomous camp hauler that never crashes or needs manual edits.',
  },
};

export function textCoach(
  _world: GameWorld,
  machine: Machine,
  program: Program,
  objectiveId: string | undefined,
): CardCoach | null {
  const lesson = objectiveId ? TEXT_LESSONS[objectiveId] : undefined;
  if (!lesson || !objectiveId) return null;
  const log = runLog.get(`${objectiveId}:${program.id}`);
  const runs = log?.runs ?? 0;
  const edited = !log || log.lastSource !== program.source;
  const rt = machine.runtime;
  const live = !!rt && !rt.finished && machine.state === 'running' && !edited;
  const failed = !!rt?.error && !edited;
  const base = {
    lesson: objectiveId,
    why: t(`lessons.text.${objectiveId}.why`, undefined, lesson.why),
    stuck: -1,
    showChecks: false,
    showNudge: false,
  };
  const watch = lesson.watch ? t(`lessons.text.${objectiveId}.watch`, undefined, lesson.watch) : undefined;
  const fix = t(`lessons.text.${objectiveId}.fix`, undefined, lesson.fix);
  const finishedQuote = lesson.finishedQuote
    ? t(`lessons.text.${objectiveId}.finishedQuote`, undefined, lesson.finishedQuote)
    : undefined;
  if (watch && runs === 0 && !failed)
    return { ...base, line: watch, focus: 'run', starter: false };
  if (live) return { ...base, line: t('lessons.watchCart'), focus: null, starter: false };
  const quote = failed
    ? machineSays(rt!.error!.message)
    : rt?.finished && !edited && finishedQuote
      ? finishedQuote
      : undefined;
  return { ...base, quote, line: fix, focus: null, starter: !watch || runs > 0 || failed };
}

/** Named after the player has done it: shown once, in the guide. Keyed by objective id. */
export const LEARNED: Record<string, { word: string; text: string }> = {
  'program-workshop': {
    word: 'Input → Output',
    text: '2 Materials went in, your order ran, 1 Repair Kit came out. Every building works this way, and so do functions.',
  },
  order: {
    word: 'Sequence',
    text: 'Steps that run one after another, top to bottom. Order matters: Cart-1 has to pick up before it can drop.',
  },
  loop: {
    word: 'Loop',
    text: 'A Repeat runs the same steps again and again. You set the steps once, and Cart-1 does every trip by itself.',
  },
  variables: {
    word: 'Variable',
    text: 'A named box that remembers a value. It can change while the program runs, like a trip counter.',
  },
  conditions: {
    word: 'Condition',
    text: 'An "if" checks the world before acting. The machine makes a decision instead of crashing.',
  },
  'func-define': {
    word: 'Function',
    text: 'Steps written once under a name and called whenever you need them. One fix fixes every call.',
  },
  'func-params': {
    word: 'Parameter',
    text: 'An input slot in a function, so one recipe works for many places.',
  },
  'func-return': {
    word: 'Return value',
    text: 'A function can answer a question: "return" hands a value back to whoever called it.',
  },
  'use-lists': {
    word: 'List & for each',
    text: 'Many values in one variable, and a loop that visits each of them.',
  },
  'order-explore': {
    word: 'Delegation',
    text: 'You gave Nadia an order and your code kept going. She did the walking; you only said where.',
  },
  'order-bring': {
    word: 'Order details',
    text: 'One more line told her what to carry. Orders can say what to do, not only where to go.',
  },
  'order-when': {
    word: 'Callback',
    text: '"when nadia returns:" runs later, when her answer is ready. Code that waits for news goes there.',
  },
  'catch-error': {
    word: 'Error handling',
    text: '"try" and "on error" give a program a backup plan, so one failure doesn’t stop the whole job.',
  },
};

/** The flag set when an objective completes (CampaignDirector). */
export const doneFlag = (objectiveId: string) => `done_${objectiveId}`;
/** Set when the player dismisses the "You just used a …" card. */
export const seenFlag = (objectiveId: string) => `learned_seen_${objectiveId}`;
