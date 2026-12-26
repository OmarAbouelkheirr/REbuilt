import {
  newPath,
  evidenceFor,
  ordersTask,
  pilotTask,
  migratePath,
  recordCompletion,
  recordHelp,
  type HelpClass,
  type LearningPath,
} from '../learningPath';
import { hasErrors, parseProgram } from '../../script';
import { hasCommand } from '../sim/buildingEval';
import { noteHintUsed } from '../report/learningJournal';
import { BUILDING_DEFS } from '../sim/defs';
import type { DialogueLine, EntityRef, GameEvent, Profession } from '../sim/types';
import type { Director, GameWorld } from '../sim/world';
import { newcomer } from './cast';
import { CART1_SHUFFLED } from './scenario';
import { getMandatoryOrderForChapter, isCartWorkOrder } from './workOrders';

type BuildingKind = keyof typeof BUILDING_DEFS;

interface MissionCounters {
  suppliesByMachines: number;
  materialsByMachines: number;
  startTime: number;
}

/** A one-click shortcut on the goal card: the UI turns it into a button. */
export type ObjectiveAction =
  | { kind: 'gather-deliver'; building: 'hub' | 'generator'; label: string }
  | { kind: 'minigame'; building: 'hub' | 'generator'; label: string }
  | { kind: 'open-building-code'; building: BuildingKind; label: string }
  | { kind: 'fix'; building: BuildingKind; label: string }
  | { kind: 'build'; building: BuildingKind; label: string }
  | { kind: 'shutdown'; label: string }
  | { kind: 'repair-machine'; label: string }
  | { kind: 'repair-cart2'; label: string }
  | { kind: 'open-code'; label: string }
  | { kind: 'open-cart2'; label: string }
  | { kind: 'open-report'; label: string }
  | { kind: 'library'; entry: string; label: string };

/** HUD elements a goal can point at with a pulsing coach mark. */
export type HighlightId = 'build' | 'library' | 'code' | 'goal';

export interface ChapterBrief {
  problem: string;
  goal: string;
  learn: string;
}

interface ObjectiveDef {
  id: string;
  text: string;
  done(w: GameWorld, c: MissionCounters): boolean;
  progress?(w: GameWorld, c: MissionCounters): [number, number];
  /** Gradual hints: a nudge first, then stronger. */
  hints: string[];
  /** Clear one-line instruction on what to do and how to do it in the world. */
  howTo?: string;
  /** Where to point the "!" marker in the world. */
  target?(w: GameWorld): EntityRef | null;
  action?: ObjectiveAction;
  highlight?: HighlightId;
  /** Runs once, when this objective completes. */
  onDone?(w: GameWorld): void;
  /** This step only happens at night (or in the morning): the ⏭ button glows while it is the other time. */
  waitFor?: 'night' | 'morning';
}

interface MissionDef {
  id: string;
  number: string;
  act: string;
  title: string;
  giver: DialogueLine['speaker'];
  /** One-line pitch on the offer card. */
  pitch: string;
  brief: ChapterBrief;
  intro: DialogueLine[];
  /** Sequential objectives unless `parallel` is set. */
  objectives: ObjectiveDef[];
  parallel?: boolean;
  outro: DialogueLine[];
  onStart?(w: GameWorld, d?: CampaignDirector): void;
  onComplete?(w: GameWorld): void;
  /** Starts without an offer card. */
  autoStart?: boolean;
}

const cart1 = (w: GameWorld) => w.machines.find((m) => m.name === 'Cart-1' || m.name === 'Hauler')!;
/**
 * Gives Cart-1 a short "problem program" for the next lesson: running it shows the problem
 * the new idea solves. The player's own programs stay in the program list.
 */
interface PendingLesson {
  name: string;
  source: string;
  /** Fill the Hub to the brim first (Conditions lesson). */
  fillHub?: boolean;
  /** World time it was queued. */
  at?: number;
}
const queuedLessons = new WeakMap<GameWorld, PendingLesson>();

/**
 * Queues the next problem program. It is handed to Cart-1 once Cart-1 finishes what it is doing
 * (or after a minute, for programs that never end), so a lesson never cuts off the run that just
 * succeeded.
 */
function loadLesson(w: GameWorld, name: string, source: string, fillHub = false): void {
  queuedLessons.set(w, { name, source, fillHub, at: w.time });
}

function applyLesson(w: GameWorld, l: PendingLesson): void {
  const m = cart1(w);
  if (!m) return;
  if (l.fillHub) {
    // Fill the Hub completely so `if hub is full:` triggers before `drop all` overflows.
    const hub = w.buildings.find((b) => b.type === 'hub');
    if (hub) hub.stock.materials += w.freeSpace(hub);
    w.flags.add('cond_hub_drill');
  }
  if (m.state === 'running') w.stopMachine(m.id);
  // The player's own code is the starting point: never overwrite it with pre-written lesson code.
  // The lesson program is only a fallback when Cart-1 has no code of the player's own.
  const prev = m.programId ? w.program(m.programId) : undefined;
  if (prev && !prev.readOnly && !prev.isTemplate && prev.source.trim().length > 0) return;
  const p = w.addProgram(l.name, l.source, [], false, { scope: 'machine', isTemplate: true });
  w.assignProgram(m.id, p.id);
}

export const LESSON_PROGRAMS = {
  variables: `# Ruth: "How many trips has Cart-1 made?"
repeat 3 times:
    go to scrap pile
    pick up materials
    go to hub
    drop all
    say "Trip done!"`,
  conditions: `repeat 3 times:
    go to scrap pile
    pick up materials
    go to hub
    drop all`,
  functions: `# Old route: the same trip, copied 3 times
go to scrap pile
pick up materials
go to warehouse
drop all
go to scrap pile
pick up materials
go to warehouse
drop all
go to scrap pile
go to warehouse
drop all`,
  parameters: `function bring_scrap():
    go to scrap pile
    pick up materials
    go to warehouse
    drop all

function bring_east():
    go to east scrap pile
    go to warehouse
    drop all

bring_scrap()
bring_east()`,
};

const cartRef = (w: GameWorld): EntityRef => ({ kind: 'machine', id: cart1(w).id });
const buildingRef =
  (type: BuildingKind) =>
  (w: GameWorld): EntityRef | null => {
    const b = w.buildings.find((x) => x.type === type);
    return b ? { kind: 'building', id: b.id } : null;
  };
const operational = (w: GameWorld, type: BuildingKind) =>
  w.buildings.filter((b) => b.type === type && b.state === 'operational').length;
const programmed = (w: GameWorld, type: BuildingKind) =>
  w.buildings.some((b) => {
    if (b.type !== type || b.state !== 'operational' || !b.codeSource?.trim()) return false;
    const res = parseProgram(b.codeSource);
    if (hasErrors(res.diagnostics) || res.program.body.length === 0) return false;
    if (type === 'water') return hasCommand(res.program, ['craft', 'route', 'turnOn', 'turnOff']);
    if (type === 'farm') return hasCommand(res.program, ['craft', 'route']);
    if (type === 'warehouse') return hasCommand(res.program, ['route', 'send', 'say']);
    if (type === 'workshop') return hasCommand(res.program, ['craft', 'route']);
    return true;
  });
/** Construction progress of the first building of a type: [percent done, 100]. */
const buildProgress =
  (type: BuildingKind) =>
  (w: GameWorld): [number, number] => {
    const b = w.buildings.find((x) => x.type === type);
    if (!b) return [0, 100];
    if (b.state === 'operational') return [100, 100];
    return [Math.round(b.progress * 100), 100];
  };
const scrapNodeRef = (w: GameWorld): EntityRef | null => {
  const n = w.nodes.find((x) => x.name === 'scrap pile' && x.amount > 0) ?? w.nodes[0];
  return n ? { kind: 'node', id: n.id } : null;
};
const deliverProgress =
  (type: 'hub' | 'generator') =>
  (w: GameWorld): [number, number] => {
    const b = w.buildings.find((x) => x.type === type);
    return b ? [Math.min(b.delivered, b.required), b.required] : [0, 3];
  };
const deliveredEnough = (w: GameWorld, type: 'hub' | 'generator') => {
  const b = w.buildings.find((x) => x.type === type);
  return b ? b.state === 'operational' || b.delivered >= b.required : false;
};

const REQUEST_LABELS: Readonly<Record<string, string>> = {
  'pump-site': 'Deliver materials to the Water Pump site',
  'lamp-night': 'Program the Floodlight: ON at night, OFF by day',
  'farm-night-light': 'Light the Hydro Farm at night (≤ 24m Floodlight rule)',
  'two-carts': 'Share one function across both carts',
  'site-list': 'Supply the new building sites using a list and for each',
  'warehouse-full': 'Recover when the Warehouse is full (try / on error → hub)',
  'lamp-battery': 'Protect the battery: turn off the Floodlight when battery is low',
  'nadia-explore': 'Send Nadia to explore the far valley and handle when nadia returns',
};

const SPEAKER_NAMES: Readonly<Record<string, string>> = {
  mara: 'Mara',
  ruth: 'Ruth',
  teo: 'Teo',
  nadia: 'Nadia',
};

/** Final objective of each chapter: the chapter cannot finish until its mandatory settler request is solved. */
function mandatoryRequestObjective(chapterId: string): ObjectiveDef {
  const tpl = getMandatoryOrderForChapter(chapterId);
  if (!tpl) {
    throw new Error(`Missing mandatory work order for chapter ${chapterId}`);
  }
  const speakerName = SPEAKER_NAMES[tpl.speaker] ?? tpl.speaker;
  const label = REQUEST_LABELS[tpl.id] ?? tpl.reward.upgradeLabel.en;
  const action: ObjectiveAction | undefined =
    tpl.id === 'nadia-explore'
      ? undefined
      : isCartWorkOrder(tpl)
        ? { kind: 'open-code', label: 'Program Cart-1' }
        : BUILDING_DEFS[tpl.buildingType].programmable
          ? { kind: 'open-building-code', building: tpl.buildingType, label: 'Open Building Code' }
          : { kind: 'open-code', label: 'Open Request' };
  return {
    id: `request-${tpl.id}`,
    target: buildingRef(tpl.building),
    text: `${speakerName}'s request: ${label}`,
    howTo: tpl.fallback.adult.en,
    ...(action ? { action } : {}),
    done: (w) => w.workOrders.isSolved(tpl.id),
    hints: [tpl.fallback.kid.en, tpl.fallback.adult.en],
  };
}

export const MISSIONS: MissionDef[] = [
  {
    id: '1',
    number: '1',
    act: 'Chapter 1',
    title: 'Wake up the Camp',
    giver: 'hero',
    pitch: '',
    brief: {
      problem: 'The Central Hub and Generator are dark — you are alone in the valley.',
      goal: 'Gather scrap to boot the Central Hub and bring the Generator online (60 kW).',
      learn: 'Controls, Hand-Gathering, Binary & Logic Gates.',
    },
    intro: [
      {
        speaker: 'hero',
        text: 'Nobody is here yet, and the Central Hub is dark. Let’s gather scrap and bring it to the Hub.',
      },
      {
        speaker: 'hub',
        text: 'I’m still here on your wrist terminal. Bring 3 Materials to the Central Hub and I can move back in.',
      },
    ],
    objectives: [
      {
        id: 'gather-hub',
        target: (w) => (w.hero.carrying ? buildingRef('hub')(w) : scrapNodeRef(w)),
        text: 'Gather scrap and carry it to the Central Hub',
        howTo:
          'Left-click the scrap pile and press Gather (or right-click it), then deliver Materials to the Central Hub.',
        action: { kind: 'gather-deliver', building: 'hub', label: 'Gather / Deliver' },
        done: (w) => deliveredEnough(w, 'hub'),
        progress: deliverProgress('hub'),
        hints: [
          'Left-click the scrap pile and press Gather (or right-click it), then left-click the Central Hub and press Deliver (or right-click it).',
          'Or press Show on Map to see where the scrap pile is.',
        ],
      },
      {
        id: 'boot-hub',
        target: buildingRef('hub'),
        text: 'Boot the Central Hub (guided startup)',
        howTo: 'Click the Central Hub in the world and press Boot Hub to run the guided startup.',
        action: { kind: 'minigame', building: 'hub', label: 'Boot Hub' },
        done: (w) => w.flags.has('hub_powered'),
        hints: [
          'Press "Boot Hub" to open the guided startup sequence. Follow the glowing steps — no coding needed yet!',
        ],
        onDone: (w) => {
          w.flags.add('library_open');
        },
      },
      {
        id: 'gather-gen',
        target: (w) => (w.hero.carrying ? buildingRef('generator')(w) : scrapNodeRef(w)),
        text: 'Carry scrap to the Generator',
        howTo:
          'Left-click the scrap pile and press Gather (or right-click it), then deliver Materials to the Generator.',
        action: { kind: 'gather-deliver', building: 'generator', label: 'Gather / Deliver' },
        done: (w) => deliveredEnough(w, 'generator'),
        progress: deliverProgress('generator'),
        hints: [
          'Left-click the scrap pile and press Gather (or right-click it), then left-click the damaged Generator and press Deliver (or right-click it).',
        ],
      },
      {
        id: 'start-gen',
        target: buildingRef('generator'),
        text: 'Start the Generator (guided startup)',
        howTo: 'Click the Generator and press Start Generator to solve its logic gate circuit.',
        action: { kind: 'minigame', building: 'generator', label: 'Start Generator' },
        done: (w) => operational(w, 'generator') >= 1,
        hints: ['Press "Start Generator", then pick the right Logic Gate chip (AND / OR / XOR) for each broken slot so both coils get 1.'],
        onDone: (w) => {
          w.stabilizeGenerator();
          w.unlock('guide-power');
          w.unlock('construction');
          w.flags.add('hero_auto_deliver');
          const hub = w.buildings.find((b) => b.type === 'hub');
          if (hub) {
            hub.stock.materials += 14;
            hub.stock.supplies += 8;
          }
          if (w.settlers.length === 0) {
            w.addSettler('Mara', 'mara', 'p3-worker-builder-female', 2, 12);
            w.addSettler('Teo', 'teo', 'p3-worker-technician', 6, 14);
            w.addSettler('Ruth', 'ruth', 'p3-survivor-elder', 10, 12.5);
          }
        },
      },
    ],
    outro: [
      {
        speaker: 'mara',
        text: 'We saw the lights come on from the ridge! Glad someone got the Hub running.',
      },
      {
        speaker: 'teo',
        text: 'Wait — that hauler on the road is still looping! Let’s fix it so it can haul for us.',
      },
    ],
  },
  {
    id: '2',
    number: '2',
    act: 'Chapter 2',
    title: 'Fix the Hauler (Sequence)',
    giver: 'teo',
    pitch: '',
    brief: {
      problem: 'A runaway Hauler is stuck in an endless loop on the road and will not bring Materials.',
      goal: 'Stop and repair Cart-1, then fix its scrambled instructions so it delivers to the Hub.',
      learn: 'Sequence (putting commands in the exact order a machine needs).',
    },
    intro: [
      {
        speaker: 'teo',
        text: 'Stop the runaway hauler, repair it, and we’ll teach it its first job by putting steps in order.',
      },
    ],
    objectives: [
      {
        id: 'stop',
        target: cartRef,
        text: 'Stop the runaway hauler',
        howTo: 'Click the runaway Hauler on the road, then press Stop it in the inspector.',
        action: { kind: 'shutdown', label: 'Stop it' },
        done: (w) => w.flags.has('shutdown_hauler'),
        hints: ['Click the hauler on the road, then press Stop it.'],
        onDone: (w) => {
          w.unlock('infinite-loop');
          w.flags.add('library_open');
        },
      },
      {
        id: 'repair',
        target: cartRef,
        text: 'Repair the hauler',
        howTo: 'Click the stopped Hauler and press Repair (costs 2 Materials).',
        action: { kind: 'repair-machine', label: 'Repair' },
        done: (w) => w.flags.has('repaired_hauler'),
        hints: ['Click the hauler and press Repair. It takes 2 Materials.'],
        onDone: (w) => {
          cart1(w).name = 'Cart-1';
          w.unlock('sequence');
          w.unlock('commands');
          const p = w.addProgram('Cart-1 program', CART1_SHUFFLED, []);
          w.assignProgram(cart1(w).id, p.id);
          // Instruction lives in LessonCoach/tracker (no duplicate toast).
        },
      },
      {
        id: 'order',
        target: cartRef,
        text: 'Get Cart-1 to bring Materials to the Hub',
        howTo:
          'Click Cart-1, press Program, reorder its steps (Scrap → Pick up → Hub → Drop), and press Run.',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open program' },
        done: (w) => w.flags.has('machine_delivered_hub'),
        hints: [
          'Press Run and watch which step Cart-1 gets stuck on.',
          'Cart-1 has to be at the scrap pile and pick up before it can drop anything at the hub.',
        ],
        onDone: (w) => {
          w.unlock('loops');
          w.unlock('bp-water');
          w.flags.add('bp-water');
          w.workOrders.offer(w, 'pump-site');
        },
      },
      mandatoryRequestObjective('2'),
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Cart-1 delivered! Getting the steps in the right order is called a Sequence.',
      },
    ],
  },
  {
    id: '3',
    number: '3',
    act: 'Chapter 3',
    title: 'Routes, Counters & Decisions',
    giver: 'hub',
    pitch: '',
    brief: {
      problem:
        'Cart-1 only carries 4 Materials per trip, loses count of trips, and crashes when the Hub is full.',
      goal: 'Deliver 16 Materials, count trips out loud, and guard against a full Hub.',
      learn: 'Loops, Variables & Conditionals (repeat, set, and if / else in your program).',
    },
    intro: [
      {
        speaker: 'hub',
        text: 'The camp needs 16 Materials, but Cart-1 only carries 4 per trip. Let’s see how to make that easy.',
      },
    ],
    objectives: [
      {
        id: 'loop',
        target: cartRef,
        text: 'Fill the Central Hub: deliver 16 Materials to the Hub using a loop',
        howTo: 'Wrap your Hub delivery steps in "repeat 4 times:" so Cart-1 fills the Central Hub.',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open program' },
        done: (w, c) => w.flags.has('used_loops') && c.materialsByMachines >= 16,
        progress: (_w, c) => [Math.min(16, c.materialsByMachines), 16],
        hints: [
          'Press Run once and count how many Materials one trip brings to the Hub.',
          'Repeat the whole Hub route four times, then press Run.',
        ],
        onDone: (w) => {
          w.flags.add('text_editing');
          w.unlock('text-code');
          w.unlock('variables');
          loadLesson(w, 'Trip counter', LESSON_PROGRAMS.variables);
          // Instruction lives in LessonCoach/tracker (no duplicate toast).
        },
      },
      {
        id: 'variables',
        target: cartRef,
        text: 'Count Cart-1’s deliveries to the Central Hub out loud',
        howTo: 'Use a variable (set trips to 0, add 1 after each Hub drop, say trips).',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open program' },
        // Outcome-based: Cart-1 must say strictly increasing numbers tied to real deliveries (`say 1` constant fails).
        done: (w) => w.flags.has('used_variables') && w.flags.has('machine_counted_deliveries'),
        hints: [
          'Press Run and listen: Cart-1 says "Trip done!" but never which trip.',
          'Start a variable at 0 before the loop, add 1 after each drop ("set trips to trips + 1"), then "say trips".',
        ],
        onDone: (w) => {
          w.unlock('conditionals');
          loadLesson(w, 'Hub route', LESSON_PROGRAMS.conditions, true);
          // Instruction lives in LessonCoach/tracker (no duplicate toast).
        },
      },
      {
        id: 'conditions',
        target: cartRef,
        text: 'Stop Cart-1 crashing into a full Hub',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open program' },
        // Outcome-based: Cart-1 must actually meet a full Hub, handle it via an `if` check, and continue without crashing.
        done: (w) => w.flags.has('used_conditionals') && w.flags.has('cond_handled_full_hub'),
        hints: [
          'Press Run and watch what happens when the Hub has no room.',
          'Check before dropping: "if hub is full:" then wait or stop, "else:" drop all.',
        ],
        onDone: (w) => {
          w.flags.delete('cond_hub_drill');
          w.workOrders.offer(w, 'lamp-night');
        },
      },
      mandatoryRequestObjective('3'),
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Sequence, Loops, Variables, and Conditions — you are programming with real code!',
      },
    ],
  },
  {
    id: '4',
    number: '4',
    act: 'Chapter 4',
    title: 'Solve Camp Problems',
    giver: 'mara',
    pitch: 'Food is running low, storage is filling up, and the camp needs power and repair kits.',
    brief: {
      problem:
        'Settlers are getting hungry, the Hub fills up at 80 items, and power is nearing its 60 kW limit.',
      goal: 'Build Water Pump, Hydro Farm, Warehouse, Shelter, Solar Array, and Workshop.',
      learn: 'Building Dependencies & Logistics (programming each building so the camp runs itself).',
    },
    intro: [
      {
        speaker: 'mara',
        text: 'Our Food is running low — hungry settlers slow way down! Make sure the Water Pump is running, then build a Hydro Farm to grow Food.',
      },
    ],
    objectives: [
      {
        id: 'water',
        target: buildingRef('water'),
        text: 'Ruth: Food is low → build & program the Water Pump',
        howTo: 'Click your Water Pump (or build one from the Shop, B), then open Program and run its code.',
        highlight: 'build',
        action: { kind: 'build', building: 'water', label: 'Build' },
        done: (w) => programmed(w, 'water'),
        progress: buildProgress('water'),
        hints: [
          'Open the Shop (B) and place a Water Pump (18 Materials), or click your existing Water Pump.',
          'Once built, click the Water Pump → Program, write "pump water" (or a status rule), and press ▶ Run.',
        ],
        onDone: (w) => {
          w.flags.add('bp-farm');
        },
      },
      {
        id: 'farm',
        target: buildingRef('farm'),
        text: 'Ruth: Crops need to grow → build & program a Hydro Farm (Food)',
        howTo: 'Build a Hydro Farm from the Shop (B), then click it → Program (e.g. "route output to hub" or "grow food") and press Run.',
        highlight: 'build',
        action: { kind: 'build', building: 'farm', label: 'Build' },
        done: (w) => programmed(w, 'farm'),
        progress: buildProgress('farm'),
        hints: [
          'Open the Shop (B) and place a Hydro Farm (16 Materials). It depends on your powered Water Pump to grow Food.',
          'Once built, click the Hydro Farm → Program, write "grow food" or "route output to hub", and press ▶ Run.',
        ],
        onDone: (w) => {
          w.unlock('dependency');
          w.unlock('guide-food');
          w.flags.add('bp-warehouse');
        },
      },
      {
        id: 'warehouse',
        target: buildingRef('warehouse'),
        text: 'Mara: Hub is filling up → build & program a Warehouse (+240 storage)',
        howTo: 'Build a Warehouse from the Shop (B), then click it → Program (e.g. say "Warehouse ready") and press Run.',
        highlight: 'build',
        action: { kind: 'build', building: 'warehouse', label: 'Build' },
        done: (w) => programmed(w, 'warehouse'),
        progress: buildProgress('warehouse'),
        hints: [
          'A Warehouse takes 24 Materials. With "go to building site" + "drop all", Cart-1 automatically delivers to whichever site needs Materials next!',
          'Once built, click the Warehouse → Program, add a status/alert line like say "Warehouse ready", and press ▶ Run.',
        ],
        onDone: (w) => {
          w.flags.add('bp-shelter');
        },
      },
      {
        id: 'shelter',
        target: buildingRef('shelter'),
        text: 'Mara: Newcomers need beds → build a Shelter',
        highlight: 'build',
        action: { kind: 'build', building: 'shelter', label: 'Build' },
        done: (w) => operational(w, 'shelter') >= 1,
        progress: buildProgress('shelter'),
        hints: [
          'Open the Shop (B) and place a Shelter (14 Materials, 8 kW). More beds bring more newcomers — each arrives with a fixed job (👷 Worker, 🌾 Farmer or 🔧 Engineer).',
        ],
        onDone: (w) => {
          w.unlock('guide-homes');
          w.flags.add('bp-solar');
        },
      },
      {
        id: 'solar',
        target: buildingRef('solar'),
        text: `Teo: Power is near 60 kW → build a Solar Array (+${-BUILDING_DEFS.solar.powerKw} kW by day)`,
        highlight: 'build',
        action: { kind: 'build', building: 'solar', label: 'Build' },
        done: (w) => operational(w, 'solar') >= 1,
        progress: buildProgress('solar'),
        hints: [
          `Generator = 1 heavy main plant (60 kW). Solar Array = +${-BUILDING_DEFS.solar.powerKw} kW daytime power (${BUILDING_DEFS.solar.cost} Materials).`,
        ],
        onDone: (w) => {
          w.flags.add('bp-workshop');
        },
      },
      {
        id: 'workshop',
        target: buildingRef('workshop'),
        text: 'Teo: Cart-2 is broken → build a Workshop (makes Repair Kits)',
        highlight: 'build',
        action: { kind: 'build', building: 'workshop', label: 'Build' },
        done: (w) => operational(w, 'workshop') >= 1,
        progress: buildProgress('workshop'),
        hints: ['Shop (B) → Workshop.'],
      },
      {
        id: 'night-lamp',
        target: buildingRef('lamp'),
        text: 'Ruth: Night slows dark buildings by 50% → build a Floodlight and program it with if is_night:',
        highlight: 'build',
        action: { kind: 'build', building: 'lamp', label: 'Build Floodlight' },
        done: (w) => {
          const farm = w.buildings.find((b) => b.type === 'farm' && b.state === 'operational');
          return w.buildings.some(
            (b) =>
              b.type === 'lamp' &&
              b.state === 'operational' &&
              w.lampHasNightRule(b) &&
              (!farm || (b.x - farm.x) ** 2 + (b.z - farm.z) ** 2 <= 24 * 24),
          );
        },
        hints: [
          'Shop (B) → Floodlight (6 Materials, 6 kW) near your Farm or Workshop.',
          'Click the Floodlight → Program. Use the + buttons: "if is_night", "turn on", "else", "turn off", then ▶ Run.',
        ],
        onDone: (w) => {
          w.workOrders.offer(w, 'farm-night-light');
          // If the player already placed and programmed a Floodlight within 24m of the Hydro Farm, count it immediately.
          const farm = w.buildings.find((b) => b.type === 'farm' && b.state === 'operational');
          if (farm) {
            const litLamp = w.buildings.find(
              (b) =>
                b.type === 'lamp' &&
                b.state === 'operational' &&
                w.lampHasNightRule(b) &&
                (b.x - farm.x) ** 2 + (b.z - farm.z) ** 2 <= 24 * 24,
            );
            if (litLamp?.codeSource) {
              w.gradeWorkOrder(litLamp.codeSource);
            }
          }
        },
      },
      mandatoryRequestObjective('4'),
    ],
    onStart(w, d) {
      w.flags.add('bp-water');
      // Two Workers walk in: from now on goods only move when someone carries them.
      d?.arriveAs(w, ['worker', 'worker']);
    },
    outro: [
      {
        speaker: 'mara',
        text: 'Water, Food, Storage, Shelters, Solar power, and a Workshop. Home Valley is thriving!',
      },
      {
        speaker: 'hub',
        text: 'Now let’s learn how buildings and code share the same superpower: Functions (Inputs → Outputs)!',
      },
    ],
  },
  {
    id: '5',
    number: '5',
    act: 'Chapter 5',
    title: 'Buildings, Functions & Logs',
    giver: 'hub',
    pitch:
      'Program your Workshop’s Input/Output, master Functions/Parameters/Return, and monitor your camp with Report & Logs.',
    brief: {
      problem: "The Workshop is idle, Cart-2 is broken, Cart-1's route is copy-pasted, and you need live monitoring.",
      goal: "Craft a Repair Kit, fix Cart-2, refactor Cart-1 with functions, and inspect Report (I) & Logs (K).",
      learn: 'Building Orders, Functions, Parameters, Return Values & Live Monitoring.',
    },
    intro: [
      {
        speaker: 'teo',
        text: 'The Workshop is built, but it isn’t making anything. Cart-2 still needs a Repair Kit.',
      },
    ],
    objectives: [
      {
        id: 'program-workshop',
        target: buildingRef('workshop'),
        text: 'Give the Workshop an order: make a Repair Kit',
        highlight: 'code',
        action: { kind: 'open-building-code', building: 'workshop', label: 'Give order' },
        done: (w) => {
          const ws = w.buildings.find((b) => b.type === 'workshop');
          const c2 = w.machines.find((m) => m.name === 'Cart-2');
          return Boolean(
            ws &&
            w.flags.has('programmed_workshop') &&
            w.workshopHasOrder(ws) &&
            (w.totalStock('repairKits') >= 1 || (c2 && c2.state !== 'broken')),
          );
        },
        hints: ['Open the Workshop code, add "craft repair kit", press Run.'],
      },
      {
        id: 'fix-cart2',
        target: (w) => {
          const c2 = w.machines.find((m) => m.name === 'Cart-2');
          return c2 ? { kind: 'machine', id: c2.id } : null;
        },
        text: 'Use the kit: repair Cart-2',
        action: { kind: 'repair-cart2', label: 'Repair' },
        done: (w) => w.machines.some((m) => m.name === 'Cart-2' && m.state !== 'broken'),
        hints: ['Click Cart-2 (east of the Hub) → Repair.'],
        onDone: (w) => {
          w.unlock('building-code');
          w.unlock('functions');
          w.flags.delete('func_delivery');
          // Unlock shown via DiscoveryToast (no duplicate toast).
        },
      },
      {
        id: 'func-define',
        target: cartRef,
        text: 'Step 2 (Functions): Wrap your haul steps in "function bring_scrap():" and call it in Cart-1',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.flags.has('func_delivery') &&
          w.programs.some((p) => !p.readOnly && parseProgram(p.source).program.functions.size > 0),
        hints: [
          'Why a function instead of a loop? A function gives a name to a job so you can call it before & after other tasks (like say "Checking camp") and upgrade it in one place.',
          'Define "function bring_scrap():" with your 4 haul steps indented inside, then call bring_scrap() below it.',
        ],
        onDone: (w) => {
          w.unlock('parameters');
          w.flags.delete('picked_scrap_pile');
          w.flags.delete('picked_east_scrap_pile');
          // Unlock shown via DiscoveryToast (no duplicate toast).
        },
      },
      {
        id: 'func-params',
        target: cartRef,
        text: 'Step 3 (Parameters): Upgrade your function to haul(source, dest) so it serves BOTH scrap piles',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.flags.has('picked_scrap_pile') &&
          w.flags.has('picked_east_scrap_pile') &&
          w.programs.some((p) => {
            if (p.readOnly) return false;
            for (const fn of parseProgram(p.source).program.functions.values()) {
              if (fn.params.length >= 2) return true;
            }
            return false;
          }),
        hints: [
          'Problem: bring_scrap() is hardcoded to one pile & one store. Adding (source, dest) lets ONE function haul from any pile to any destination!',
          'Update your function to "function haul(source, dest):" with "go to source" and "go to dest", then call haul("scrap pile", "warehouse") AND haul("east scrap pile", "warehouse").',
        ],
        onDone: (w) => {
          w.unlock('return-values');
          w.flags.delete('func_delivery');
          w.flags.delete('return_delivery');
          // Unlock shown via DiscoveryToast (no duplicate toast).
        },
      },
      {
        id: 'func-return',
        target: cartRef,
        text: 'Step 4 (Return): Add pick_dest() returning "warehouse" or "hub", then pass its result into haul()',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => w.flags.has('return_delivery'),
        hints: [
          'Problem: Typing "warehouse" or "hub" by hand breaks when storage fills up. A helper function with "return" picks the right place automatically!',
          'Keep your haul(source, dest) function! Add "function pick_dest():" (if hub is full -> return "warehouse", else -> return "hub"), then write "set dest to pick_dest()" and "haul(\\"scrap pile\\", dest)".',
        ],
        onDone: (w) => {
          w.flags.add('logs_unlocked');
          w.flags.delete('opened_report');
          w.flags.delete('logged_machine');
          w.flags.delete('logged_building');
          w.addLog(
            'HUB',
            'system',
            'System Log Console online — use say "..." or print "..." in any script.',
            'info',
          );
        },
      },
      {
        id: 'open-report',
        text: 'Monitor: Food keeps disappearing → open the Report (I) and inspect Goods Movement',
        action: { kind: 'open-report', label: 'Open Report' },
        done: (w) => w.flags.has('opened_report'),
        hints: [
          'Click Report in the bottom bar (or press I) to see every building’s IN → OUT and economy status.',
        ],
      },
      {
        id: 'log-machine',
        target: cartRef,
        text: 'Monitor: Make Cart-1 log each trip with `say "Haul done"`, then open Logs (K)',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Cart-1' },
        done: (w) => w.flags.has('logged_machine') && w.flags.has('opened_console'),
        hints: [
          'Open Cart-1, add a line like `say "Haul done"` (or `print "Haul done"`), press Run, then click Logs (K) in the bottom bar.',
        ],
      },
      {
        id: 'log-building',
        target: buildingRef('workshop'),
        text: 'Monitor: Log Workshop crafting with `say "Kit ready"` in the Workshop code',
        highlight: 'code',
        action: { kind: 'open-building-code', building: 'workshop', label: 'Edit Workshop' },
        done: (w) => w.flags.has('logged_building'),
        hints: [
          'Open Workshop Code, add `say "Kit ready"` (or `print "Kit ready"`), and press Run Building Code to see it appear in the Log Console!',
        ],
      },
      mandatoryRequestObjective('5'),
    ],
    outro: [
      { speaker: 'hub', text: 'Building Code, Functions, Parameters, and Return Outputs — you actually ran all of them in the valley!' },
      {
        speaker: 'hub',
        text: 'Now you can monitor your entire camp in Report (I) and watch live script logs anytime in Logs (K)!',
      },
      { speaker: 'hub', text: 'Next up: Lists — visiting multiple scrap piles cleanly with one loop.' },
    ],
  },
  {
    id: '6',
    number: '6',
    act: 'Chapter 6',
    title: 'Supply Network (Lists)',
    giver: 'hub',
    pitch: 'Visit multiple scrap piles in one clean loop using Lists and "for each".',
    brief: {
      problem: 'The main scrap pile is almost gone and it does not grow back. Cart-1 only knows one pile.',
      goal: 'Make Cart-1 gather from 2 piles in one loop, add a 3rd pile to the same list, then feed 2 building sites from a list.',
      learn: 'Lists & "for each" Loops (handling multiple places with one clean loop).',
    },
    intro: [
      {
        speaker: 'hub',
        text: 'The main scrap pile is nearly empty, and scrap no longer grows back! Put 2 piles in a List [...] and use "for each" so Cart-1 visits both.',
      },
    ],
    onStart(w) {
      w.unlock('lists');
      w.flags.delete('list_delivery');
      w.flags.delete('picked_scrap_pile');
      w.flags.delete('picked_east_scrap_pile');
      w.flags.delete('picked_north_scrap_pile');
      // Real scarcity: scrap no longer grows back, while keeping enough for the lesson (F21).
      const main = w.nodes.find((n) => n.name === 'scrap pile');
      if (main) {
        main.amount = Math.max(main.amount, 24);
        main.regenPerDay = 0;
      }
      w.unlock('bp-solar');
      w.flags.add('bp-solar');
    },
    objectives: [
      {
        id: 'use-lists',
        target: cartRef,
        text: 'Problem 1: The main pile is running out → use a List + "for each" so Cart-1 gathers from 2 piles',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => {
          const pickedCount =
            Number(w.flags.has('picked_scrap_pile')) +
            Number(w.flags.has('picked_east_scrap_pile')) +
            Number(w.flags.has('picked_north_scrap_pile'));
          return w.flags.has('used_lists') && w.flags.has('list_delivery') && pickedCount >= 2;
        },
        howTo: 'Put two scrap piles in a list, then use a "for each" loop so Cart-1 visits both.',
        hints: [
          'Use a list of scrap piles and a "for each" loop so the same haul steps visit every pile in the list.',
          'Wait for Cart-1 to actually visit both piles and deliver.',
        ],
      },
      {
        id: 'grow-list',
        target: cartRef,
        text: 'Problem 2: One pile is not enough → add "north scrap pile" to the SAME list (no new loop)',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.flags.has('picked_north_scrap_pile') &&
          w.programs.some(
            (p) => !p.readOnly && /north scrap pile/.test(p.source) && /for each/.test(p.source),
          ),
        howTo: 'Add a third pile to your existing list without writing a second loop.',
        hints: [
          'Only update the list so it includes the new north scrap pile; keep your loop unchanged.',
        ],
      },
      {
        id: 'list-sites',
        target: cartRef,
        text: 'Problem 3: Two new buildings wait for Materials → a list of building sites, one loop',
        highlight: 'build',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => [...w.flags].filter((f) => f.startsWith('list_site_')).length >= 2,
        howTo: 'Place two buildings, put their site names in a list, and loop over them.',
        hints: [
          'Place 2 buildings (B). Each new site has a code name on its card.',
          'Store those site names in a list and use one "for each" loop to haul materials to each site.',
        ],
        onDone: (w) => {
          w.workOrders.offer(w, 'site-list');
        },
      },
      mandatoryRequestObjective('6'),
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'One list, one loop, multiple piles! Next: what happens when a pile runs completely empty?',
      },
    ],
  },
  {
    id: '7',
    number: '7',
    act: 'Chapter 7',
    title: 'Never Stop (Error Handling)',
    giver: 'teo',
    pitch:
      'Upgrade your evolving Cart-1 script with "try / on error" so it skips empty piles and serves every building automatically forever.',
    brief: {
      problem:
        'Roadside scrap just ran dry! If any pile in your list runs empty or a store fills up, an unprotected hauler crashes and stops serving the camp.',
      goal: 'Keep your haul() + pick_dest() + piles list, include "roadside scrap", and wrap haul() in "try / on error" so Cart-1 recovers and keeps delivering.',
      learn: 'Error Handling (try / on error) — finishing your self-sufficient Autonomous Camp Hauler!',
    },
    intro: [
      {
        speaker: 'teo',
        text: 'Heads up — "roadside scrap" just ran empty! Keep your own Cart-1 script, add "roadside scrap" to your piles list, and wrap your haul call in "try: / on error:" so Cart-1 skips empty piles and serves the whole camp automatically!',
      },
    ],
    onStart(w) {
      w.unlock('errors');
      w.flags.delete('saw_machine_error');
      w.flags.delete('caught_runtime_error');
      w.flags.delete('recovered_delivery');
      const road = w.nodes.find((n) => n.name === 'roadside scrap');
      if (road) road.amount = 0;
    },
    objectives: [
      {
        id: 'catch-error',
        target: cartRef,
        text: 'Wrap your haul in "try / on error" (testing empty "roadside scrap") so Cart-1 recovers & delivers automatically',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Cart-1' },
        done: (w) => w.flags.has('caught_runtime_error') && w.flags.has('recovered_delivery'),
        howTo: 'Include the empty "roadside scrap" pile in your list and protect your haul with try / on error.',
        hints: [
          'Put "roadside scrap" in your piles list so Cart-1 hits the empty pile first.',
          'Wrap the haul step in "try:", and put a recovery step (like say or wait) under "on error:".',
          'Think about how Cart-1 can recover and keep serving the camp instead of stopping on the first error.',
        ],
      },
      mandatoryRequestObjective('7'),
    ],
    outro: [
      {
        speaker: 'teo',
        text: 'It caught the failure and recovered all on its own! Now we are ready to reach survivors beyond the valley.',
      },
    ],
  },
  {
    id: '8',
    number: '8',
    act: 'Chapter 8',
    title: 'Radio Tower (Encoding)',
    giver: 'hub',
    pitch: 'Build a Comm Tower and decode a night radio signal to summon a Scout from beyond the ridge.',
    brief: {
      problem: 'We need a Scout to map the outer valley, and incoming radio signals are only clear at night.',
      goal: 'Build a powered Comm Tower and decode the night transmission (Numbers → Letters & Caesar Shift).',
      learn: 'Data Encoding (how computers turn numbers into letters and decode shifted ciphers).',
    },
    intro: [
      {
        speaker: 'hub',
        text: 'Weak transmissions are bouncing off the ridge after sunset! Build a Comm Tower, wait for night, and decode the signal to guide a Scout home.',
      },
    ],
    onStart(w) {
      w.flags.add('bp-comms');
      w.unlock('encoding');
      // Start Ch8 right before dusk so the radio signal arrives within ~1 minute with no fast-forward (F27).
      w.setClockTo(17.4);
    },
    objectives: [
      {
        id: 'build-comms',
        target: buildingRef('comms'),
        text: 'Step 1: Build and power a Comm Tower',
        highlight: 'build',
        action: { kind: 'build', building: 'comms', label: 'Build Comm Tower' },
        done: (w) => operational(w, 'comms') >= 1 && w.buildings.some((b) => b.type === 'comms' && b.powered),
        progress: buildProgress('comms'),
        howTo: 'Open the Shop (B) and build a powered Comm Tower (24 Materials, 12 kW).',
        hints: [
          'Open the Shop (B) → Comm Tower (24 Materials, 12 kW). Make sure your power grid can supply it.',
        ],
      },
      {
        id: 'decode-radio',
        target: buildingRef('comms'),
        text: 'Step 2: Wait for dusk, then decode the incoming signal at the Comm Tower',
        waitFor: 'night',
        done: (w) => w.flags.has('radio_decoded') && w.flags.has('scout_unlocked'),
        hints: [
          'Sunset arrives shortly after Chapter 8 begins. When "A radio signal is coming in" shows, click the Comm Tower → "📻 Decode signal".',
          'Stage 1: each number is one letter, counted from A (1=A, 2=B, 3=C…). The Library page "Encoding" has the table. Stage 2: every letter moved by the same amount: turn the wheel until it reads as a job.',
        ],
      },
      {
        id: 'nadia-dawn',
        text: 'Step 3: Nadia hears your signal and walks into camp',
        done: (w) => w.settlers.some((s) => s.profession === 'scout'),
        hints: ['Scout Nadia is on her way to the Hub. Watch for her arrival and welcome her to camp!'],
        onDone: (w) => {
          w.unlock('bp-solar');
          w.flags.add('bp-solar');
          w.workOrders.offer(w, 'lamp-battery');
        },
      },
      mandatoryRequestObjective('8'),
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Scout Nadia is here, and she knows the land beyond the ridge. Each night the radio may bring someone new.',
      },
    ],
  },
  {
    id: '9',
    number: '9',
    act: 'Chapter 9',
    title: 'Outer Valley (Delegation)',
    giver: 'mara',
    pitch: 'Give Nadia orders in code. She works on her own while your code goes on.',
    brief: {
      problem:
        'Five places beyond camp are unknown. Nadia can search them, but she only does what her orders say.',
      goal: 'Write orders for Nadia, get the results back when she returns, and reach the far valley.',
      learn: 'Delegation: give an order, keep going, and handle the answer later ("when nadia returns:").',
    },
    intro: [
      {
        speaker: 'mara',
        text: 'Nadia knows the land out there. Click her and press "Give orders". She goes where your code tells her.',
      },
    ],
    onStart(w) {
      w.flags.add('scout_unlocked');
      w.unlock('delegation');
    },
    objectives: [
      {
        id: 'order-explore',
        howTo: 'Select Nadia and open Give orders. Where should she scout first?',
        text: 'Problem 1: Nobody knows what is out there. Order Nadia to the rail yard',
        highlight: 'code',
        done: (w) => w.flags.has('nadia_explored_rail_yard'),
        hints: [
          'Click Nadia and press "Give orders". Drag a "send nadia to explore" block under When Run, pick "rail yard", and press Run orders.',
          'She walks slowly (slower at night with her torch).',
        ],
      },
      {
        id: 'order-bring',
        howTo: 'Nadia found scrap but returned empty-handed. What should she pack for the trip home?',
        text: 'Problem 2: She saw scrap but came back empty. Make her bring it',
        highlight: 'code',
        done: (w) => w.flags.has('nadia_brought'),
        hints: ['Snap a "tell nadia to bring" block set to "scrap" above your explore block.'],
      },
      {
        id: 'order-when',
        howTo: 'Watch when Nadia leaves and when her finding changes. When should she report it?',
        text: 'Problem 3: "say nadia.found" says "nothing". Hear her report when she is back',
        highlight: 'code',
        done: (w) => w.flags.has('nadia_when_returns'),
        hints: [
          'Your orders do not wait for Nadia, so what she found is still "nothing" right after explore.',
          'Drag out a "when nadia returns" block and snap "say what nadia found" inside it.',
        ],
      },
      {
        id: 'find-mechanic',
        howTo: 'Check the places in Give orders. Which one might have a mechanic?',
        text: 'Someone is stuck at the old garage. Send Nadia there',
        highlight: 'code',
        done: (w) => w.flags.has('mechanic_unlocked'),
        hints: ['Pick "garage" in your explore block and press Run orders.'],
      },
      {
        id: 'build-truck',
        text: 'The far valley is too far to walk. Build a Garage and the Scout Truck',
        highlight: 'build',
        action: { kind: 'build', building: 'garage', label: 'Build Garage' },
        done: (w) => w.flags.has('scout_vehicle'),
        hints: [
          'Build a Garage (Mechanic Jules works there), then click it and press "Build Scout Truck" (30 Materials + 4 Repair Kits).',
        ],
      },
      {
        id: 'far-valley',
        howTo: 'Nadia has a truck now. Can you reuse your orders for the new destination?',
        text: 'Same code, new place: send Nadia to the far valley',
        highlight: 'code',
        done: (w) => w.flags.has('discovered_poi-far-valley'),
        hints: ['Pick "far valley" in your explore block with your "when nadia returns" block in place.'],
        onDone: (w) => {
          w.flags.add('done_far-valley');
          w.workOrders.offer(w, 'nadia-explore');
        },
      },
      mandatoryRequestObjective('9'),
    ],
    outro: [
      {
        speaker: 'mara',
        text: 'The whole valley is on the map, and you never walked a step of it. That is delegation. The valley is yours!',
      },
    ],
  },
];
interface RequestDef {
  id: string;
  giver: DialogueLine['speaker'];
  title: string;
  text: string;
  reward: string;
  /** Mission id after which the request opens. */
  opensAfterStartOf: string;
  done(w: GameWorld, d: CampaignDirector): boolean;
  grant(w: GameWorld, d: CampaignDirector): void;
}

export const REQUESTS: RequestDef[] = [
  {
    id: 'cart2',
    giver: 'teo',
    title: 'The hauler by the scrap',
    text: 'Repair Cart-2, east of the Hub. It needs 1 Repair Kit.',
    reward: 'Library: Group programs',
    opensAfterStartOf: '4',
    done: (w) => w.machines.some((m) => m.name === 'Cart-2' && m.state !== 'broken'),
    grant: (w) => {
      w.unlock('group-programs');
      // World arrival/completion handled by celebration (no duplicate toast).
    },
  },
  {
    id: 'workshop',
    giver: 'ruth',
    title: 'Tools for the camp',
    text: 'Build a Workshop. It turns Materials into Repair Kits.',
    reward: '2 new settlers',
    opensAfterStartOf: '4',
    done: (w) => operational(w, 'workshop') >= 1,
    grant: (w, d) => d.arrive(w, 2),
  },
  {
    id: 'shelters',
    giver: 'mara',
    title: 'Room for the newcomers',
    text: 'Have 2 Shelters finished.',
    reward: '2 new settlers',
    opensAfterStartOf: 'free',
    done: (w) => operational(w, 'shelter') >= 2,
    grant: (w, d) => d.arrive(w, 2),
  },
  {
    id: 'efficient',
    giver: 'hub',
    title: 'Efficiency goal',
    text: 'Haulers deliver 30 resources in one in-game day.',
    reward: '2 Repair Kits',
    opensAfterStartOf: 'free',
    done: (_w, d) => d.dayDeliveries >= 30,
    grant: (w) => {
      w.depositAnywhere('repairKits', 2);
    },
  },
];

export interface DirectorView {
  mission: { number: string; act: string; title: string; brief: ChapterBrief } | null;
  objectives: Array<{
    id: string;
    text: string;
    done: boolean;
    current: boolean;
    howTo: string;
    target: EntityRef | null;
    progress?: [number, number];
    action?: ObjectiveAction;
    highlight?: HighlightId;
    waitFor?: 'night' | 'morning';
  }>;
  offer: {
    missionId: string;
    number: string;
    act: string;
    title: string;
    giver: DialogueLine['speaker'];
    pitch: string;
    brief: ChapterBrief;
  } | null;
  hints: string[];
  hasMoreHints: boolean;
  target: EntityRef | null;
  requests: Array<{
    id: string;
    giver: DialogueLine['speaker'];
    title: string;
    text: string;
    reward: string;
    done: boolean;
  }>;
  freePlay: boolean;
}

interface DirectorState {
  learningPath: LearningPath;
  missionIndex: number;
  phase: 'active' | 'offer' | 'waiting' | 'free';
  objectiveIndex: number;
  done: string[];
  counters: MissionCounters;
  hintLevel: number;
  stuckSeconds: number;
  requests: Record<string, 'open' | 'done'>;
  offerTimer: number;
  growthTimer: number;
  arrivals: number;
  dayDeliveries: number;
  day: number;
  nudged: boolean;
  /** Problem program waiting for Cart-1 to finish its current run. */
  pendingLesson?: PendingLesson;
}

/** Runs the opening chapters (1–4), settler requests and settlement growth. */
export class CampaignDirector implements Director {
  s: DirectorState = {
    learningPath: newPath(),
    missionIndex: 0,
    phase: 'active',
    objectiveIndex: 0,
    done: [],
    counters: { suppliesByMachines: 0, materialsByMachines: 0, startTime: 0 },
    hintLevel: 0,
    stuckSeconds: 0,
    requests: {},
    offerTimer: 0,
    growthTimer: 0,
    arrivals: 0,
    dayDeliveries: 0,
    day: 1,
    nudged: false,
  };
  private started = false;

  get dayDeliveries(): number {
    return this.s.dayDeliveries;
  }

  get mission(): MissionDef | null {
    return MISSIONS[this.s.missionIndex] ?? null;
  }

  arrive(w: GameWorld, n: number): void {
    const list = [];
    for (let i = 0; i < n; i++) {
      const k = this.s.arrivals;
      this.s.arrivals += 1;
      list.push(newcomer(k));
    }
    w.queueArrivals(list);
  }

  /** Newcomers with chosen professions (e.g. the two Workers who join at the start of Chapter 5). */
  arriveAs(w: GameWorld, professions: Profession[]): void {
    const list = professions.map((p) => {
      const k = this.s.arrivals;
      this.s.arrivals += 1;
      return newcomer(k, p);
    });
    w.queueArrivals(list);
  }

  private startMission(w: GameWorld, idx: number): void {
    const m = MISSIONS[idx];
    this.s.missionIndex = idx;
    this.s.phase = 'active';
    this.s.objectiveIndex = 0;
    this.s.done = [];
    this.s.counters = { suppliesByMachines: 0, materialsByMachines: 0, startTime: w.time };
    this.s.hintLevel = 0;
    this.s.stuckSeconds = 0;
    this.s.nudged = false;
    w.dialogue = m.intro.slice(0, 1).map((line, i) => ({ ...line, key: `mission.${m.id}.intro.${i}` }));
    w.resetMissionDialogueLog(w.dialogue);
    m.onStart?.(w, this);
    for (const r of REQUESTS)
      if (r.opensAfterStartOf === m.id && !this.s.requests[r.id]) this.s.requests[r.id] = 'open';
    w.emit({ type: 'mission-started', missionId: m.id });
  }

  /** Called by the UI when the player accepts an offered mission. */
  accept(w: GameWorld): void {
    if (this.s.phase !== 'offer') return;
    this.startMission(w, this.s.missionIndex);
  }

  private currentEvidence(editor?: 'cart' | 'orders') {
    if (this.s.phase !== 'active' || this.s.pendingLesson) return;
    const objId = this.mission?.objectives[this.s.objectiveIndex]?.id;
    const cart = pilotTask(this.mission?.id, objId);
    const orders = ordersTask(this.mission?.id, objId);
    const task = editor === 'cart' ? cart : editor === 'orders' ? orders : (cart ?? orders);
    if (task) return evidenceFor(this.s.learningPath, task);
  }

  notePilotHelp(cls: HelpClass = 'solution') {
    const row = this.currentEvidence();
    if (row) recordHelp(row, cls);
  }

  onCartRun(ok: boolean, loops: boolean) {
    const row = this.currentEvidence('cart');
    if (!row) return;
    row.runs++;
    if (!ok) row.errors++;
    else row.reused = loops;
  }

  onOrdersRun(ok: boolean, listenedReturns: boolean) {
    const row = this.currentEvidence('orders');
    if (!row) return;
    row.runs++;
    if (!ok) row.errors++;
    else row.reused = listenedReturns;
  }

  /** Reveals the next hint for the current objective. */
  requestHint(): void {
    const obj = this.currentObjectives()[0];
    if (obj && this.s.hintLevel < obj.hints.length) {
      this.notePilotHelp('solution');
      this.s.hintLevel += 1;
      const missionId = this.mission?.id;
      if (missionId) noteHintUsed(missionId);
    }
  }

  private currentObjectives(): ObjectiveDef[] {
    const m = this.mission;
    if (!m || this.s.phase !== 'active') return [];
    if (m.parallel) return m.objectives.filter((o) => !this.s.done.includes(o.id));
    const o = m.objectives[this.s.objectiveIndex];
    return o ? [o] : [];
  }

  tick(w: GameWorld, dt: number): void {
    const queued = queuedLessons.get(w);
    if (queued) {
      this.s.pendingLesson = queued;
      queuedLessons.delete(w);
    }
    const pending = this.s.pendingLesson;
    if (pending) {
      const m = cart1(w);
      const busy = m && m.state === 'running' && w.time - (pending.at ?? 0) < 60;
      if (!busy) {
        applyLesson(w, pending);
        this.s.pendingLesson = undefined;
      }
    }
    if (!this.started) {
      this.started = true;
      if (this.s.phase === 'active' && this.s.done.length === 0 && this.s.missionIndex === 0)
        this.startMission(w, 0);
    }
    // Daily efficiency tracking.
    if (w.day !== this.s.day) {
      this.s.day = w.day;
      this.s.dayDeliveries = 0;
    }
    // Requests
    for (const r of REQUESTS) {
      if (this.s.requests[r.id] === 'open' && r.done(w, this)) {
        this.s.requests[r.id] = 'done';
        r.grant(w, this);
        // Request completion shown in world celebration / summary (no duplicate toast).
      }
    }
    this.tickGrowth(w, dt);
    const m = this.mission;
    if (this.s.phase === 'offer') return;
    if (this.s.phase === 'waiting') {
      // The next chapter waits until the last one has finished talking.
      if (w.dialogue.length > 0) return;
      this.s.offerTimer -= dt;
      if (this.s.offerTimer <= 0) {
        const next = MISSIONS[this.s.missionIndex];
        if (!next) {
          this.s.phase = 'free';
          w.unlock('messages');
          for (const r of REQUESTS)
            if (r.opensAfterStartOf === 'free' && !this.s.requests[r.id]) this.s.requests[r.id] = 'open';
        } else if (next.autoStart) this.startMission(w, this.s.missionIndex);
        else this.s.phase = 'offer';
      }
      return;
    }
    if (this.s.phase !== 'active' || !m) return;
    let progressed = false;
    if (m.parallel) {
      for (const o of m.objectives) {
        if (!this.s.done.includes(o.id) && o.done(w, this.s.counters)) {
          this.s.done.push(o.id);
          w.flags.add(`done_${o.id}`);
          o.onDone?.(w);
          w.emit({ type: 'objective-done', text: o.text });
          progressed = true;
        }
      }
      if (this.s.done.length === m.objectives.length) this.completeMission(w);
    } else {
      // Sequential objectives may complete several at once (e.g. flags set early).
      while (this.s.objectiveIndex < m.objectives.length) {
        const o = m.objectives[this.s.objectiveIndex];
        if (!o.done(w, this.s.counters)) break;
        const task = pilotTask(m.id, o.id) ?? ordersTask(m.id, o.id);
        const row = task && !this.s.pendingLesson ? this.s.learningPath.evidence[task] : undefined;
        if (task && row && row.runs > 0) {
          // Sequence is demonstrated by an actual delivery. Later tasks
          // must reuse the loop in the program that reached the goal.
          if (o.id === 'order' || o.id === 'order-explore') row.reused = true;
          recordCompletion(this.s.learningPath, task);
        }
        this.s.done.push(o.id);
        this.s.objectiveIndex += 1;
        // Counters measure work done for the current objective only.
        this.s.counters.suppliesByMachines = 0;
        this.s.counters.materialsByMachines = 0;
        w.flags.add(`done_${o.id}`);
        o.onDone?.(w);
        w.emit({ type: 'objective-done', text: o.text });
        progressed = true;
      }
      if (this.s.objectiveIndex >= m.objectives.length) this.completeMission(w);
    }
    if (progressed) {
      this.s.hintLevel = 0;
      this.s.stuckSeconds = 0;
      this.s.nudged = false;
    } else {
      this.s.stuckSeconds += dt;
      // Opt-in hints; after a long time stuck, HUB offers a gentle nudge once.
      if (!this.s.nudged && this.s.stuckSeconds > 75 && w.flags.has('hub_powered')) {
        this.s.nudged = true;
        // Help lives in HUB proactive nudge (no "Press H" duplicate toast).
      }
    }
  }

  private completeMission(w: GameWorld): void {
    const m = this.mission!;
    w.dialogue = [];
    m.onComplete?.(w);
    w.emit({ type: 'mission-done', missionId: m.id });
    this.s.missionIndex += 1;
    this.s.phase = 'waiting';
    this.s.offerTimer = 1.5;
    // A breather before Mara's offer: the camp runs on its own for a moment.
    if (m.id === '2') this.s.offerTimer = 6;
  }

  private tickGrowth(w: GameWorld, dt: number): void {
    if (!w.flags.has('hub_powered') || this.s.missionIndex < 2) return;
    this.s.growthTimer += dt;
    if (this.s.growthTimer < 40) return;
    this.s.growthTimer = 0;
    const room = w.housingCapacity() - w.settlers.length - w.arrivalQueue.length;
    if (
      room > 0 &&
      w.averageMorale() >= 62 &&
      w.totalStock('supplies') >= w.settlers.length &&
      w.settlers.length < 16
    ) {
      this.arrive(w, 1);
      w.toast('A new settler heard about the valley and is on the way.', 'good', 'mission.newSettler');
    }
  }

  onEvent(w: GameWorld, e: GameEvent): void {
    if (e.type === 'delivered' && w.machine(e.by)) {
      if (e.kind === 'supplies') this.s.counters.suppliesByMachines += e.amount;
      if (e.kind === 'materials') this.s.counters.materialsByMachines += e.amount;
      this.s.dayDeliveries += e.amount;
    }
    if (e.type === 'machine-error' && w.machine(e.machineId)?.name === 'Cart-1') {
      const row = this.currentEvidence();
      if (row) row.errors++;
    }
    if (e.type === 'machine-error' && /is full/.test(e.message)) w.unlock('storage-full');
    if (e.type === 'tier' && e.tier === 'camp') w.toast('Settlement tier: Camp', 'good', 'mission.tierCamp');
  }

  view(w: GameWorld): DirectorView {
    const m = this.mission;
    const objs = this.currentObjectives();
    const first = objs[0];
    const requests = REQUESTS.filter((r) => this.s.requests[r.id]).map((r) => ({
      id: r.id,
      giver: r.giver,
      title: r.title,
      text: r.text,
      reward: r.reward,
      done: this.s.requests[r.id] === 'done',
    }));
    const showMission = m && (this.s.phase === 'active' || this.s.phase === 'offer');
    const firstUndoneIdx = m ? m.objectives.findIndex((o) => !this.s.done.includes(o.id)) : -1;
    return {
      mission:
        showMission && this.s.phase === 'active'
          ? { number: m.number, act: m.act, title: m.title, brief: m.brief }
          : null,
      objectives:
        this.s.phase === 'active' && m
          ? m.objectives.map((o, i) => {
              const done = this.s.done.includes(o.id);
              const current = !done && (m.parallel ? i === firstUndoneIdx : i === this.s.objectiveIndex);
              return {
                id: o.id,
                text: o.text,
                done,
                current,
                howTo: o.howTo ?? o.hints[0] ?? '',
                target: o.target?.(w) ?? null,
                progress: o.progress?.(w, this.s.counters),
                action: o.action,
                highlight: o.highlight,
                waitFor: o.waitFor,
              };
            })
          : [],
      offer:
        this.s.phase === 'offer' && m
          ? {
              missionId: m.id,
              number: m.number,
              act: m.act,
              title: m.title,
              giver: m.giver,
              pitch: m.pitch,
              brief: m.brief,
            }
          : null,
      hints: first ? first.hints.slice(0, this.s.hintLevel) : [],
      hasMoreHints: first ? this.s.hintLevel < first.hints.length : false,
      target: first?.target?.(w) ?? null,
      requests,
      freePlay: this.s.phase === 'free',
    };
  }

  serialize(): unknown {
    return JSON.parse(JSON.stringify(this.s));
  }

  restore(data: unknown, saveVersion = 1): void {
    const raw = data as Partial<DirectorState>;
    const migrated = migrateDirectorState(raw, saveVersion);
    this.s = {
      ...this.s,
      ...migrated,
      learningPath: migratePath(migrated.learningPath),
    };
    this.started = true;
  }
}

/**
 * Migrates v1 director state (11 missions: Ch1, Ch2, Ch3..Ch6, logs, Ch7, Ch8, radio, explore)
 * to v2 (9 missions: Ch1 merged intro, Ch2..Ch4, Ch5 with logs merged, Ch6..Ch9).
 */
export function migrateDirectorState(
  raw: Partial<DirectorState> | undefined,
  saveVersion = 1,
): Partial<DirectorState> {
  if (!raw || typeof raw !== 'object' || saveVersion >= 2) return raw ?? {};
  const oldMission = raw.missionIndex ?? 0;
  const oldObj = raw.objectiveIndex ?? 0;
  const oldDone = Array.isArray(raw.done) ? [...raw.done] : [];

  let missionIndex = oldMission;
  let objectiveIndex = oldObj;
  const done = oldDone;

  if (oldMission === 0) {
    // Old Ch1 (steps 1-2 of new Ch1)
    missionIndex = 0;
    objectiveIndex = Math.min(oldObj, 2);
  } else if (oldMission === 1) {
    // Old Ch2 (steps 3-4 of new Ch1)
    missionIndex = 0;
    objectiveIndex = oldObj + 2;
    for (const id of ['gather-hub', 'boot-hub']) {
      if (!done.includes(id)) done.unshift(id);
    }
  } else if (oldMission >= 2 && oldMission <= 5) {
    // Old Ch3..Ch6 -> New Ch2..Ch5 (index shifts down by 1)
    missionIndex = oldMission - 1;
  } else if (oldMission === 6) {
    // Old 'logs' -> merged into end of New Ch5 (missionIndex 4, after 5 function objectives)
    missionIndex = 4;
    objectiveIndex = oldObj + 5;
    for (const id of ['program-workshop', 'fix-cart2', 'func-define', 'func-params', 'func-return']) {
      if (!done.includes(id)) done.push(id);
    }
  } else if (oldMission >= 7 && oldMission <= 10) {
    // Old Ch7(7), Ch8(8), radio(9), explore(10) -> New Ch6(5), Ch7(6), Ch8(7), Ch9(8)
    missionIndex = oldMission - 2;
  } else if (oldMission >= 11) {
    // Free play
    missionIndex = MISSIONS.length;
  }

  return {
    ...raw,
    missionIndex,
    objectiveIndex,
    done,
  };
}
