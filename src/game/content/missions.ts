import { parseProgram } from '../../script';
import { BUILDING_DEFS } from '../sim/defs';
import type { DialogueLine, EntityRef, GameEvent } from '../sim/types';
import type { Director, GameWorld } from '../sim/world';
import { SETTLER_MODELS, SETTLER_NAMES } from './cast';
import { CART1_SHUFFLED } from './scenario';
import { saveToVault } from './scriptVault';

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
  onStart?(w: GameWorld): void;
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
  const prev = m.programId ? w.program(m.programId) : undefined;
  if (prev && !prev.readOnly && !prev.isTemplate && prev.source.trim().length > 0) {
    const saved = saveToVault({
      name: `${prev.name} (before ${l.name})`,
      source: prev.source,
      scope: prev.scope ?? 'machine',
      description: `Auto-saved before loading lesson "${l.name}"`,
    });
    w.toast(`Saved your previous code to Script Vault as "${saved.name}".`, 'info');
  }
  if (l.fillHub) {
    // Fill the Hub to the brim so the next run really hits a full store.
    const hub = w.buildings.find((b) => b.type === 'hub');
    if (hub) hub.stock.materials += Math.max(0, w.freeSpace(hub) - 1);
  }
  if (m.state === 'running') w.stopMachine(m.id);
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

export const MISSIONS: MissionDef[] = [
  {
    id: '1',
    number: '1',
    act: 'Chapter 1',
    title: 'Alone in the Dark',
    giver: 'hero',
    pitch: '',
    brief: {
      problem: 'The Central Hub is dark and out of power, and you are alone in the valley.',
      goal: 'Gather 3 Materials from the scrap pile, deliver them to the Hub, and boot its backup battery.',
      learn: 'Controls & Hand-Gathering (no coding yet — guided startup only).',
    },
    intro: [
      {
        speaker: 'hero',
        text: 'Nobody is here yet, and the Central Hub is dark. Let’s gather scrap and bring it to the Hub.',
      },
    ],
    objectives: [
      {
        id: 'gather-hub',
        target: (w) => (w.hero.carrying ? buildingRef('hub')(w) : scrapNodeRef(w)),
        text: 'Gather scrap and carry it to the Central Hub',
        howTo: 'Right-click the scrap pile to gather Materials, then right-click the Central Hub to deliver them.',
        action: { kind: 'gather-deliver', building: 'hub', label: 'Gather / Deliver' },
        done: (w) => deliveredEnough(w, 'hub'),
        progress: deliverProgress('hub'),
        hints: [
          'Click the scrap pile to pick up Materials, then click the Central Hub to deliver them.',
          'Or press the button on this card to walk there automatically.',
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
          w.toast('HUB online! Next, let’s power up the Generator.', 'good');
        },
      },
    ],
    outro: [{ speaker: 'hub', text: 'Backup battery is holding, but we need the Generator for full power.' }],
  },
  {
    id: '2',
    number: '2',
    act: 'Chapter 2',
    title: 'Power the Camp',
    giver: 'hub',
    pitch: '',
    brief: {
      problem: "The Hub's backup battery won't last — the Generator is damaged and needs 60 kW brought online.",
      goal: 'Carry 3 Materials to the Generator and pass its startup check so survivors can join.',
      learn: 'Power Grid & Logic Gates (bringing power online before building the camp).',
    },
    intro: [
      {
        speaker: 'hub',
        text: 'Same routine: gather scrap, carry it to the Generator, and run its startup check.',
      },
    ],
    objectives: [
      {
        id: 'gather-gen',
        target: (w) => (w.hero.carrying ? buildingRef('generator')(w) : scrapNodeRef(w)),
        text: 'Carry scrap to the Generator',
        howTo: 'Right-click the scrap pile to gather Materials, then right-click the Generator to deliver them.',
        action: { kind: 'gather-deliver', building: 'generator', label: 'Gather / Deliver' },
        done: (w) => deliveredEnough(w, 'generator'),
        progress: deliverProgress('generator'),
        hints: ['Pick up Materials from the scrap pile, then click the damaged Generator to deliver them.'],
      },
      {
        id: 'start-gen',
        target: buildingRef('generator'),
        text: 'Start the Generator (guided startup)',
        howTo: 'Click the Generator and press Start Generator to solve its logic gate circuit.',
        action: { kind: 'minigame', building: 'generator', label: 'Start Generator' },
        done: (w) => operational(w, 'generator') >= 1,
        hints: ['Press "Start Generator" and follow the 2 glowing switches to bring 60 kW online.'],
        onDone: (w) => {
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
    id: '3',
    number: '3',
    act: 'Chapter 3',
    title: 'Fix the Hauler (Sequence & Cards)',
    giver: 'teo',
    pitch: '',
    brief: {
      problem: 'A runaway Hauler is stuck in an endless loop on the road and will not bring Materials.',
      goal: 'Stop and repair Cart-1, then fix its scrambled Command Cards so it delivers to the Hub.',
      learn: 'Sequence (putting commands in the exact order a machine needs).',
    },
    intro: [
      {
        speaker: 'teo',
        text: 'Stop the runaway hauler, repair it, and we’ll teach it its first job using command cards.',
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
          w.toast('Cart-1 is fixed, but its cards got scrambled. Open its code and press Run.', 'info');
        },
      },
      {
        id: 'order',
        target: cartRef,
        text: 'Get Cart-1 to bring Materials to the Hub',
        howTo: 'Click Cart-1, press Program, reorder its cards (Scrap → Pick up → Hub → Drop), and press Run.',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open Cards' },
        done: (w) => w.flags.has('machine_delivered_hub'),
        hints: [
          'Press Run and watch which card Cart-1 gets stuck on.',
          'Cart-1 has to be at the scrap pile and pick up before it can drop anything at the hub.',
        ],
        onDone: (w) => {
          w.unlock('loops');
        },
      },
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Cart-1 delivered! Getting the steps in the right order is called a Sequence.',
      },
    ],
  },
  {
    id: '4',
    number: '4',
    act: 'Chapter 4',
    title: 'Cards to Real Code',
    giver: 'hub',
    pitch: '',
    brief: {
      problem: 'Cart-1 only carries 4 Materials per trip, loses count of trips, and crashes when the Hub is full.',
      goal: 'Deliver 16 Materials, count trips out loud, and guard against a full Hub.',
      learn: 'Loops, Variables & Conditionals (repeat, set, and if / else in real code).',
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
        text: 'Get 16 Materials delivered by Cart-1',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open Cards' },
        done: (w, c) => w.flags.has('used_loops') && c.materialsByMachines >= 16,
        progress: (_w, c) => [Math.min(16, c.materialsByMachines), 16],
        hints: [
          'Press Run once and count how many Materials one trip brings.',
          'Turn on Repeat above the cards, set it to 4 times, then press Run.',
        ],
        onDone: (w) => {
          w.flags.add('text_editing');
          w.unlock('text-code');
          w.unlock('variables');
          loadLesson(w, 'Trip counter', LESSON_PROGRAMS.variables);
          w.toast('Ruth: Open Cart-1’s code and press Run to see how it counts trips.', 'info');
        },
      },
      {
        id: 'variables',
        target: cartRef,
        text: 'Make Cart-1 count its trips out loud',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        // Done once Cart-1 actually reads a variable out loud, so the player hears it count.
        done: (w) => w.flags.has('used_variables') && w.flags.has('machine_said_number'),
        hints: [
          'Press Run and listen: Cart-1 says "Trip done!" but never which trip.',
          'Start a variable at 0 before the loop, add 1 after each drop ("set trips to trips + 1"), then "say trips".',
        ],
        onDone: (w) => {
          w.unlock('conditionals');
          loadLesson(w, 'Hub route', LESSON_PROGRAMS.conditions, true);
          w.toast('HUB: My storage is almost full! Run Cart-1’s route and see what happens.', 'info');
        },
      },
      {
        id: 'conditions',
        target: cartRef,
        text: 'Stop Cart-1 crashing into a full Hub',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => w.flags.has('used_conditionals'),
        hints: [
          'Press Run and watch what happens when the Hub has no room.',
          'Check before dropping: "if hub is full:" then wait or stop, "else:" drop all.',
        ],
      },
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Sequence, Loops, Variables, and Conditions — you are programming with real code!',
      },
    ],
  },
  {
    id: '5',
    number: '5',
    act: 'Chapter 5',
    title: 'Solve Camp Problems',
    giver: 'mara',
    pitch: 'Food is running low, storage is filling up, and the camp needs power and repair kits.',
    brief: {
      problem: 'Settlers are getting hungry, the Hub fills up at 80 items, and power is nearing its 60 kW limit.',
      goal: 'Build Water Pump, Hydro Farm, Warehouse, Shelter, Solar Array, and Workshop.',
      learn: 'Building Dependencies & Logistics (routing Cart-1 to supply building sites).',
    },
    intro: [
      {
        speaker: 'mara',
        text: 'Our Food is running low — hungry settlers slow way down! Farms need Water first, so I unlocked the Water Pump blueprint.',
      },
    ],
    objectives: [
      {
        id: 'water',
        target: buildingRef('water'),
        text: 'Problem: Need Food → first build a Water Pump (Water)',
        highlight: 'build',
        action: { kind: 'build', building: 'water', label: 'Build' },
        done: (w) => operational(w, 'water') >= 1,
        progress: buildProgress('water'),
        hints: [
          'Press Build (B) and place a Water Pump (18 Materials). Program Cart-1 to "go to scraps" → "pick up materials" → "go to building site" → "drop all" to supply it automatically!',
        ],
        onDone: (w) => {
          w.flags.add('bp-farm');
          w.toast('Water is flowing! Hydro Farm blueprint unlocked.', 'good');
        },
      },
      {
        id: 'farm',
        target: buildingRef('farm'),
        text: 'Build a Hydro Farm (depends on Water → grows Food)',
        highlight: 'build',
        action: { kind: 'build', building: 'farm', label: 'Build' },
        done: (w) => operational(w, 'farm') >= 1,
        progress: buildProgress('farm'),
        hints: [
          'Press Build (B) and place a Hydro Farm (16 Materials). It depends on your powered Water Pump to grow Food.',
        ],
        onDone: (w) => {
          w.unlock('dependency');
          w.unlock('guide-food');
          w.flags.add('bp-warehouse');
          w.toast('Hydro Farm online! Warehouse blueprint (+240 storage) unlocked.', 'good');
        },
      },
      {
        id: 'warehouse',
        target: buildingRef('warehouse'),
        text: 'Problem: Hub filling up → build a Warehouse (+240 storage)',
        highlight: 'build',
        action: { kind: 'build', building: 'warehouse', label: 'Build' },
        done: (w) => operational(w, 'warehouse') >= 1,
        progress: buildProgress('warehouse'),
        hints: [
          'A Warehouse takes 24 Materials. With "go to building site" + "drop all", Cart-1 automatically delivers to whichever site needs Materials next!',
        ],
        onDone: (w) => {
          w.flags.add('bp-shelter');
          w.toast('Warehouse online! Shelter blueprint (+3 beds) unlocked.', 'good');
        },
      },
      {
        id: 'shelter',
        target: buildingRef('shelter'),
        text: 'Problem: Need beds & workers → build a Shelter',
        highlight: 'build',
        action: { kind: 'build', building: 'shelter', label: 'Build' },
        done: (w) => operational(w, 'shelter') >= 1,
        progress: buildProgress('shelter'),
        hints: [
          'Press Build (B) and place a Shelter (14 Materials, 8 kW). Newcomers arrive with a 60% chance of being workers.',
        ],
        onDone: (w) => {
          w.unlock('guide-homes');
          w.flags.add('bp-solar');
          w.toast('Shelter built! Solar Array blueprint (+20 kW) unlocked.', 'good');
        },
      },
      {
        id: 'solar',
        target: buildingRef('solar'),
        text: 'Problem: Power near 60 kW → build a Solar Array (+20 kW)',
        highlight: 'build',
        action: { kind: 'build', building: 'solar', label: 'Build' },
        done: (w) => operational(w, 'solar') >= 1,
        progress: buildProgress('solar'),
        hints: [
          'Generator = 1 heavy main plant (60 kW). Solar Array = buildable +20 kW expansion power (20 Materials).',
        ],
        onDone: (w) => {
          w.flags.add('bp-workshop');
          w.toast('Solar Array online! Workshop blueprint unlocked.', 'good');
        },
      },
      {
        id: 'workshop',
        target: buildingRef('workshop'),
        text: 'Cart-2 is broken → build a Workshop (makes Repair Kits)',
        highlight: 'build',
        action: { kind: 'build', building: 'workshop', label: 'Build' },
        done: (w) => operational(w, 'workshop') >= 1,
        progress: buildProgress('workshop'),
        hints: [
          'Build (B) → Workshop.',
        ],
      },
    ],
    onStart(w) {
      w.flags.add('bp-water');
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
    id: '6',
    number: '6',
    act: 'Chapter 6',
    title: 'Buildings, Inputs & Functions',
    giver: 'hub',
    pitch:
      'Program your Workshop’s Input/Output, then master Functions, Parameters, and Return with real deliveries.',
    brief: {
      problem: "The Workshop is idle, Cart-2 is broken, and Cart-1's route is full of copy-pasted code.",
      goal: "Craft a Repair Kit, fix Cart-2, and refactor Cart-1's route using reusable functions.",
      learn: 'Building Orders, Functions, Parameters & Return Values.',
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
          loadLesson(w, 'Copy-paste route', LESSON_PROGRAMS.functions);
          w.toast('HUB: Loaded Cart-1’s copy-pasted route. Run it and watch the third trip.', 'info');
        },
      },
      {
        id: 'func-define',
        target: cartRef,
        text: 'Fix Cart-1’s copy-pasted route',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.flags.has('func_delivery') &&
          w.programs.some((p) => !p.readOnly && parseProgram(p.source).program.functions.size > 0),
        hints: [
          'Run the route and see which copy is broken.',
          'Write the trip once under "function bring_scrap():", then call bring_scrap() below it.',
        ],
        onDone: (w) => {
          w.unlock('parameters');
          w.flags.delete('picked_scrap_pile');
          w.flags.delete('picked_east_scrap_pile');
          loadLesson(w, 'Two pile functions', LESSON_PROGRAMS.parameters);
          w.toast('HUB: Loaded two pile functions — combine them with parameters.', 'info');
        },
      },
      {
        id: 'func-params',
        target: cartRef,
        text: 'Haul from both piles with one function',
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
          'Define "function haul(source, dest):" with "go to source" and "go to dest", then call haul("scrap pile", "warehouse") AND haul("east scrap pile", "warehouse")!',
        ],
        onDone: (w) => {
          w.unlock('return-values');
          w.flags.delete('func_delivery');
          w.toast('HUB: Last step — write pick_store() using "return" and complete a delivery.', 'info');
        },
      },
      {
        id: 'func-return',
        target: cartRef,
        text: 'Step 4 (Return / Output): Return a store name, call haul(), and complete a delivery',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.flags.has('func_delivery') &&
          w.programs.some(
            (p) =>
              !p.readOnly &&
              /\breturn\b/i.test(p.source) &&
              parseProgram(p.source).program.functions.size > 0,
          ),
        hints: [
          'Write "function pick_store():" that returns "warehouse" if hub is full else "hub". Then "set target to pick_store()" and "haul(\\"scrap pile\\", target)".',
        ],
      },
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Building Code, Functions, Parameters, and Return Outputs — you actually ran all of them in the valley!',
      },
      { speaker: 'hub', text: 'Next up: Logs & Monitoring — watch every truck and building in real time.' },
    ],
  },
  {
    id: 'logs',
    number: '6B',
    act: 'Logs & Monitoring',
    title: 'Logs & Monitoring',
    giver: 'hub',
    pitch: 'Monitor your camp economy in the Camp Report and stream live logs from trucks and buildings into the Log Console.',
    brief: {
      problem: 'Your camp now runs multiple trucks and buildings at once — without monitoring and logs, you cannot spot bottlenecks fast.',
      goal: 'Inspect the Camp Report (I), stream a live log from Cart-1 into the Log Console (K), and log from the Workshop.',
      learn: 'Monitoring & Logging (Camp Report dashboards + live say/print logs).',
    },
    intro: [
      {
        speaker: 'hub',
        text: 'Good engineers monitor their systems! Open the Camp Report (I) to inspect production, then print live logs from Cart-1 and your Workshop into the Log Console (K).',
      },
    ],
    onStart(w) {
      w.flags.delete('opened_report');
      w.flags.delete('logged_machine');
      w.flags.delete('logged_building');
      w.addLog('HUB', 'system', 'System Log Console online — use say "..." or print "..." in any script.', 'info');
    },
    objectives: [
      {
        id: 'open-report',
        text: 'Step 1 (Monitoring): Open the Camp Report (I) to inspect buildings, power, water, and crew',
        action: { kind: 'open-report', label: 'Open Report' },
        done: (w) => w.flags.has('opened_report'),
        hints: ['Click Report in the bottom bar (or press I) to see every building’s IN → OUT and economy status.'],
      },
      {
        id: 'log-machine',
        target: cartRef,
        text: 'Step 2 (Truck Logs): Add `say "Haul done"` to Cart-1, press Run, and open the Log Console (K)',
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
        text: 'Step 3 (Building Logs): Add `say "Kit ready"` inside Workshop code and press Run Building Code',
        highlight: 'code',
        action: { kind: 'open-building-code', building: 'workshop', label: 'Edit Workshop' },
        done: (w) => w.flags.has('logged_building'),
        hints: [
          'Open Workshop Code, add `say "Kit ready"` (or `print "Kit ready"`), and press Run Building Code to see it appear in the Log Console!',
        ],
      },
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Now you can monitor your entire camp in Report (I) and watch live script logs anytime in Logs (K)!',
      },
      { speaker: 'hub', text: 'Next up: Lists — visiting multiple scrap piles cleanly with one loop.' },
    ],
  },
  {
    id: '7',
    number: '7',
    act: 'Chapter 7',
    title: 'Supply Network (Lists)',
    giver: 'hub',
    pitch: 'Visit multiple scrap piles in one clean loop using Lists and "for each".',
    brief: {
      problem: 'The valley has three scrap piles, and writing separate code for each one does not scale.',
      goal: 'Make Cart-1 gather from at least 2 different scrap piles in one loop and deliver.',
      learn: 'Lists & "for each" Loops (handling multiple places with one clean loop).',
    },
    intro: [
      {
        speaker: 'hub',
        text: 'We have three scrap piles across the valley. Put at least 2 of them in a List [...] and use "for each" so Cart-1 actually gathers from both and delivers!',
      },
    ],
    onStart(w) {
      w.unlock('lists');
      w.flags.delete('list_delivery');
      w.flags.delete('picked_scrap_pile');
      w.flags.delete('picked_east_scrap_pile');
      w.flags.delete('picked_north_scrap_pile');
    },
    objectives: [
      {
        id: 'use-lists',
        target: cartRef,
        text: 'Lists: Use [...] + "for each" so Cart-1 gathers from 2 different piles & delivers',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => {
          const pickedCount =
            Number(w.flags.has('picked_scrap_pile')) +
            Number(w.flags.has('picked_east_scrap_pile')) +
            Number(w.flags.has('picked_north_scrap_pile'));
          return w.flags.has('used_lists') && w.flags.has('list_delivery') && pickedCount >= 2;
        },
        hints: [
          'Write: set piles to ["scrap pile", "east scrap pile"] then "for each pile in piles:" and inside it haul from pile to warehouse!',
          'Wait for Cart-1 to actually visit both piles and deliver.',
        ],
      },
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'One list, one loop, multiple piles! Next: what happens when a pile runs completely empty?',
      },
    ],
  },
  {
    id: '8',
    number: '8',
    act: 'Chapter 8',
    title: 'Never Stop (Error Handling)',
    giver: 'teo',
    pitch:
      'Watch a real empty-pile crash happen, then fix it with "try / on error" so Cart-1 recovers automatically.',
    brief: {
      problem: 'Roadside scrap just ran dry — when a pile empties, Cart-1 crashes and stops working.',
      goal: 'See the empty-pile crash happen, then catch it so Cart-1 switches to east scrap pile.',
      learn: 'Error Handling (try / on error so machines recover automatically).',
    },
    intro: [
      {
        speaker: 'teo',
        text: 'Uh oh — "roadside scrap" just ran completely empty! I loaded Cart-1’s old roadside route. Run it first to see how it crashes, then fix it with "try / on error"!',
      },
    ],
    onStart(w) {
      w.unlock('errors');
      w.flags.delete('saw_machine_error');
      w.flags.delete('caught_runtime_error');
      w.flags.delete('recovered_delivery');
      const road = w.nodes.find((n) => n.name === 'roadside scrap');
      if (road) road.amount = 0;
      const m = cart1(w);
      if (m) {
        const p = w.addProgram(
          'Broken roadside route',
          'go to roadside scrap\npick up materials\ngo to warehouse\ndrop all',
          [m.id],
        );
        w.assignProgram(m.id, p.id);
      }
    },
    objectives: [
      {
        id: 'see-error',
        target: cartRef,
        text: 'Step 1 (See the Problem): Run Cart-1’s roadside route and watch it hit the empty-pile error',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open Cart-1' },
        done: (w) => w.flags.has('saw_machine_error') || w.flags.has('caught_runtime_error'),
        hints: [
          'Open Cart-1 and press ▶ Run. Watch it drive to "roadside scrap" and stop with a red error because the pile is empty!',
        ],
      },
      {
        id: 'catch-error',
        target: cartRef,
        text: 'Step 2 (Fix with try / on error): Catch the empty pile and deliver from east scrap pile',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Fix Code' },
        done: (w) => w.flags.has('caught_runtime_error') && w.flags.has('recovered_delivery'),
        hints: [
          'Wrap the "roadside scrap" lines inside "try:", and put a fallback route to "east scrap pile" -> "warehouse" under "on error:".',
          'Press Run and watch Cart-1 catch the error at roadside scrap and automatically switch to east scrap pile!',
        ],
      },
    ],
    outro: [
      {
        speaker: 'teo',
        text: 'It caught the failure and recovered all on its own! Sequence, Loops, Variables, Conditions, Building Code, Functions, Lists, and Error Handling — you mastered the full valley toolkit!',
      },
      { speaker: 'mara', text: 'The entire valley is yours to expand and automate freely.' },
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

const REQUESTS: RequestDef[] = [
  {
    id: 'cart2',
    giver: 'teo',
    title: 'The hauler by the scrap',
    text: 'Repair Cart-2, east of the Hub. It needs 1 Repair Kit.',
    reward: 'Library: Group programs',
    opensAfterStartOf: '5',
    done: (w) => w.machines.some((m) => m.name === 'Cart-2' && m.state !== 'broken'),
    grant: (w) => {
      w.unlock('group-programs');
      w.toast('Teo: Two haulers, one program. Try "All haulers" in the code editor.', 'good');
    },
  },
  {
    id: 'workshop',
    giver: 'ruth',
    title: 'Tools for the camp',
    text: 'Build a Workshop. It turns Materials into Repair Kits.',
    reward: '2 new settlers',
    opensAfterStartOf: '5',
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
      list.push({
        name: SETTLER_NAMES[k % SETTLER_NAMES.length],
        role: 'settler' as const,
        model: SETTLER_MODELS[k % SETTLER_MODELS.length],
      });
    }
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
    w.dialogue = m.intro.slice(0, 1);
    m.onStart?.(w);
    for (const r of REQUESTS)
      if (r.opensAfterStartOf === m.id && !this.s.requests[r.id]) this.s.requests[r.id] = 'open';
    w.emit({ type: 'mission-started', missionId: m.id });
  }

  /** Called by the UI when the player accepts an offered mission. */
  accept(w: GameWorld): void {
    if (this.s.phase !== 'offer') return;
    this.startMission(w, this.s.missionIndex);
  }

  /** Reveals the next hint for the current objective. */
  requestHint(): void {
    const obj = this.currentObjectives()[0];
    if (obj && this.s.hintLevel < obj.hints.length) this.s.hintLevel += 1;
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
        w.toast(`Request done: ${r.title}. Reward: ${r.reward}`, 'good');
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
        w.toast('HUB: Stuck? Press H for a hint.', 'info');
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
    if (m.id === '3') this.s.offerTimer = 6;
  }

  private tickGrowth(w: GameWorld, dt: number): void {
    if (!w.flags.has('hub_powered') || this.s.missionIndex < 3) return;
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
      w.toast('A new settler heard about the valley and is on the way.', 'good');
    }
  }

  onEvent(w: GameWorld, e: GameEvent): void {
    if (e.type === 'delivered' && w.machine(e.by)) {
      if (e.kind === 'supplies') this.s.counters.suppliesByMachines += e.amount;
      if (e.kind === 'materials') this.s.counters.materialsByMachines += e.amount;
      this.s.dayDeliveries += e.amount;
    }
    if (e.type === 'machine-error' && /is full/.test(e.message)) w.unlock('storage-full');
    if (e.type === 'tier' && e.tier === 'camp') w.toast('Settlement tier: Camp', 'good');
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

  restore(data: unknown): void {
    this.s = { ...this.s, ...(data as DirectorState) };
    this.started = true;
  }
}
