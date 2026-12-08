/**
 * Card lessons: Sequence (Chapter 3) and Loops (Chapter 4) teach by letting the player see the
 * program fail first, then fix it with hints on the cards themselves, then naming the idea.
 * The guide only ever shows one short line; the coding word appears once the player has done it.
 */
import type { Machine, Program } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { sourceToCards, type CardStep } from './cards';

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
      if (!at) reason = 'Cart-1 isn’t at the scrap pile yet. Where does it go first?';
      else if (!isPile(at)) reason = `There’s nothing to pick up at the ${at}.`;
      else carrying = true;
    } else if (s.verb === 'drop') {
      if (!carrying) reason = 'Cart-1’s hands are empty here. It hasn’t picked anything up yet.';
      else if (isPile(at)) reason = 'This drops the load back on the pile. Drive to the hub first.';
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
    reason: delivers ? '' : 'Cart-1 never drops a load at the hub.',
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
  if (m.includes('nothing to drop')) return 'Drop all? But my hands are empty. I haven’t picked anything up!';
  if (m.includes('nothing here to pick up'))
    return 'Pick up? There’s nothing here. I have to be at the scrap pile first.';
  if (m.includes('full')) return 'There’s no room left here to drop my load!';
  if (m.includes('empty')) return 'This pile is empty. There’s nothing left to pick up!';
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
    const why =
      'Cart-1 does its cards one at a time, from the top down. If a card comes too early, Cart-1 gets stuck on it.';
    const base = { lesson: 'order' as const, why, stuck: -1, showChecks: false, showNudge: false };
    if (runs === 0)
      return {
        ...base,
        line: 'Cart-1 is back, but its cards got jumbled. Press ▶ Run and watch what it does.',
        focus: 'run',
      };
    if (live) return { ...base, line: 'Watch Cart-1…', focus: null };
    const check = checkCards(cards.steps);
    const slow = runs >= 2 || world.time - (log?.firstRunAt ?? world.time) > 30;
    if (failed)
      return {
        ...base,
        quote: machineSays(rt!.error!.message),
        line: 'Cart-1 got stuck on the red card. Use ↑ ↓ to move it so Cart-1 does it later.',
        focus: 'cards',
        stuck,
        showNudge: slow,
      };
    if (check.bad < 0 && check.delivers)
      return { ...base, line: 'That looks right! Press ▶ Run to try it.', focus: 'run', showChecks: true };
    return {
      ...base,
      line:
        check.bad < 0
          ? 'Cart-1 still never drops its load at the hub. Add or move a card.'
          : 'The card marked ? is still in the wrong spot. Use ↑ ↓ to move it.',
      focus: 'cards',
      showChecks: true,
      showNudge: slow,
    };
  }

  // Loops: one Run is one trip; the camp needs four.
  const why =
    'Repeat wraps your cards and runs them again and again, so you don’t have to press Run for every trip.';
  const base = { lesson: 'loop' as const, why, stuck, showChecks: false, showNudge: false };
  const repeatOn = cards.repeat !== 'off';
  if (failed)
    return {
      ...base,
      quote: machineSays(rt!.error!.message),
      line: 'Cart-1 got stuck on the red card. Fix it, then press ▶ Run.',
      focus: 'cards',
    };
  if (!repeatOn) {
    if (runs === 0)
      return {
        ...base,
        line: 'Cart-1 carries 4 Materials per trip, and the camp needs 16. Press ▶ Run and count the trips.',
        focus: 'run',
      };
    if (live) return { ...base, line: 'Count the trips…', focus: null };
    return {
      ...base,
      quote: 'Done! That was one trip. Press Run again for another…?',
      line: 'Pressing Run for every trip is slow. Turn on Repeat above the cards so Cart-1 keeps going by itself.',
      focus: 'repeat',
    };
  }
  if (live)
    return { ...base, line: 'Cart-1 is going round by itself. Watch the Materials add up!', focus: null };
  const times = cards.repeat === 'forever' ? Infinity : cards.times;
  if (times < 2)
    return {
      ...base,
      line: 'Press + to set how many trips Cart-1 should make, then ▶ Run.',
      focus: 'repeat',
    };
  return {
    ...base,
    line: `Cart-1 will do the cards ${cards.repeat === 'forever' ? 'forever' : `${times} times`}. Press ▶ Run!`,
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
    watch: 'Cart-1’s old route is one trip copied 3 times. Press ▶ Run and watch the third trip.',
    fix: 'One copy lost a line. Instead of fixing copies, write the trip once as a function, then call it 3 times.',
    why: 'A function saves steps under a name. Fix the steps in one place, and every call gets the fix.',
  },
  'func-params': {
    watch: 'Someone copied the function to reach the east pile. Press ▶ Run and see.',
    fix: 'Same trap, new copy! Make ONE function with inputs, haul(source, dest), and call it for both piles.',
    why: 'Parameters are input slots. haul("east scrap pile", "warehouse") puts those names into source and dest.',
  },
  'func-return': {
    fix: 'Write a function that returns "warehouse" when the Hub is full, else "hub". Save its answer and haul there.',
    why: '"return" sends a value back out of a function, so the caller can use the answer.',
  },
  'use-lists': {
    fix: 'Put two piles in a list, then use "for each" so Cart-1 visits every pile in it.',
    why: 'A list holds many values in one variable. "for each pile in piles:" runs once per item.',
  },
  'see-error': {
    watch: '“roadside scrap” is empty. Press ▶ Run on Cart-1’s route and watch what happens.',
    fix: 'Press ▶ Run and watch Cart-1 hit the empty pile.',
    why: 'Real systems fail for outside reasons: an empty pile, a full store. A program can plan for that.',
  },
  'catch-error': {
    fix: 'Put the route under "try:" and a backup route to "east scrap pile" under "on error:".',
    why: 'If any line under "try:" fails, Cart-1 jumps to "on error:" instead of stopping.',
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
  const base = { lesson: objectiveId, why: lesson.why, stuck: -1, showChecks: false, showNudge: false };
  if (lesson.watch && runs === 0 && !failed)
    return { ...base, line: lesson.watch, focus: 'run', starter: false };
  if (live) return { ...base, line: 'Watch Cart-1…', focus: null, starter: false };
  const quote = failed
    ? machineSays(rt!.error!.message)
    : rt?.finished && !edited && lesson.finishedQuote
      ? lesson.finishedQuote
      : undefined;
  return { ...base, quote, line: lesson.fix, focus: null, starter: !lesson.watch || runs > 0 || failed };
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
  'catch-error': {
    word: 'Error handling',
    text: '"try" and "on error" give a program a backup plan, so one failure doesn’t stop the whole job.',
  },
};

/** The flag set when an objective completes (CampaignDirector). */
export const doneFlag = (objectiveId: string) => `done_${objectiveId}`;
/** Set when the player dismisses the "You just used a …" card. */
export const seenFlag = (objectiveId: string) => `learned_seen_${objectiveId}`;
