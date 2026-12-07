import { parseProgram } from '../../script';
import { BUILDING_DEFS } from '../sim/defs';
import type { DialogueLine, EntityRef, GameEvent } from '../sim/types';
import type { Director, GameWorld } from '../sim/world';
import { SETTLER_MODELS, SETTLER_NAMES } from './cast';
import { CART1_SHUFFLED } from './scenario';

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
  | { kind: 'open-code'; label: string }
  | { kind: 'library'; entry: string; label: string };

/** HUD elements a goal can point at with a pulsing coach mark. */
export type HighlightId = 'build' | 'library' | 'code' | 'goal';

interface ObjectiveDef {
  id: string;
  text: string;
  done(w: GameWorld, c: MissionCounters): boolean;
  progress?(w: GameWorld, c: MissionCounters): [number, number];
  /** Gradual hints: a nudge first, then stronger. */
  hints: string[];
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
    autoStart: true,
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
        action: { kind: 'minigame', building: 'hub', label: 'Boot Hub' },
        done: (w) => w.flags.has('hub_powered'),
        hints: [
          'Press "Boot Hub" to open the guided startup sequence. Follow the glowing steps — no coding needed yet!',
        ],
        onDone: (w) => {
          w.flags.add('library_open');
          w.say([
            {
              speaker: 'hub',
              text: 'HUB online! You are not alone anymore. Next, let’s power up the Generator.',
            },
          ]);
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
    autoStart: true,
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
        action: { kind: 'gather-deliver', building: 'generator', label: 'Gather / Deliver' },
        done: (w) => deliveredEnough(w, 'generator'),
        progress: deliverProgress('generator'),
        hints: [
          'Pick up Materials from the scrap pile, then click the damaged Generator to deliver them.',
        ],
      },
      {
        id: 'start-gen',
        target: buildingRef('generator'),
        text: 'Start the Generator (guided startup)',
        action: { kind: 'minigame', building: 'generator', label: 'Start Generator' },
        done: (w) => operational(w, 'generator') >= 1,
        hints: [
          'Press "Start Generator" and follow the 2 glowing switches to bring 60 kW online.',
        ],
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
      { speaker: 'mara', text: 'We saw the lights come on from the ridge! Glad someone got the Hub running.' },
      { speaker: 'teo', text: 'Wait — that hauler on the road is still looping! Let’s fix it so it can haul for us.' },
    ],
  },
  {
    id: '3',
    number: '3',
    act: 'Chapter 3',
    title: 'Fix the Hauler (Sequence & Cards)',
    giver: 'teo',
    pitch: '',
    autoStart: true,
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
        action: { kind: 'repair-machine', label: 'Repair' },
        done: (w) => w.flags.has('repaired_hauler'),
        hints: ['Click the hauler and press Repair. It takes 2 Materials.'],
        onDone: (w) => {
          cart1(w).name = 'Cart-1';
          w.unlock('sequence');
          w.unlock('commands');
          const p = w.addProgram('Cart-1 program', CART1_SHUFFLED, []);
          w.assignProgram(cart1(w).id, p.id);
          w.say([
            {
              speaker: 'hub',
              text: 'A program is instructions in order (a Sequence). Cart-1’s cards got shuffled — put them in order!',
            },
          ]);
        },
      },
      {
        id: 'order',
        target: cartRef,
        text: 'Put Cart-1’s cards in order and Run',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open Cards' },
        done: (w) => w.flags.has('machine_delivered_hub'),
        hints: [
          'Cart-1 has to reach the scrap pile before it can pick up Materials.',
          'Order: go to scrap pile → pick up materials → go to hub → drop all. Then press Run!',
        ],
        onDone: (w) => w.unlock('loops'),
      },
    ],
    outro: [{ speaker: 'hub', text: 'You just wrote your first sequence! Next, let’s make Cart-1 repeat it and switch to real code.' }],
  },
  {
    id: '4',
    number: '4',
    act: 'Chapter 4',
    title: 'Cards to Real Code',
    giver: 'hub',
    pitch: '',
    autoStart: true,
    intro: [
      {
        speaker: 'hub',
        text: 'Let’s learn three big coding ideas one by one: Loops, Variables, and Conditions.',
      },
    ],
    objectives: [
      {
        id: 'loop',
        target: cartRef,
        text: 'Loops: make Cart-1 repeat 4 trips in a row',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Open Cards' },
        done: (w, c) => w.flags.has('used_loops') && c.materialsByMachines >= 16,
        progress: (_w, c) => [Math.min(16, c.materialsByMachines), 16],
        hints: [
          'Turn on Repeat above the cards and set it to 4, then press Run.',
          'Each trip brings 4 Materials. Four trips = 16 Materials.',
        ],
        onDone: (w) => {
          w.flags.add('text_editing');
          w.unlock('text-code');
          w.unlock('variables');
          w.say([
            {
              speaker: 'hub',
              text: 'Now press "Edit as text" to see real code! Try a Variable: "set trips to 3" then "repeat trips times:".',
            },
          ]);
        },
      },
      {
        id: 'variables',
        target: cartRef,
        text: 'Variables (Code): use "set trips to 2" and Run',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => w.flags.has('typed_program') && w.flags.has('used_variables'),
        hints: [
          'Press "Edit as text" in Cart-1’s terminal.',
          'Add "set trips to 2" at the top, change "repeat 4 times:" to "repeat trips times:", and press Run!',
        ],
        onDone: (w) => {
          w.unlock('conditionals');
          w.say([
            {
              speaker: 'hub',
              text: 'Nice variable! Last concept for now: Conditions. Add an "if" check so Cart-1 can make decisions.',
            },
          ]);
        },
      },
      {
        id: 'conditions',
        target: cartRef,
        text: 'Conditions (Code): add an "if" check and Run',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => w.flags.has('used_conditionals'),
        hints: [
          'Inside your loop, add a condition like:\nif hub is full:\n    wait 2 seconds',
          'Check the Library (L) → Conditions for a ready example you can insert!',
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
          'Press Build (B) and place a Water Pump (18 Materials). Program Cart-1 to "go to water pump" + "drop all" to supply it fast!',
        ],
        onDone: (w) => {
          w.flags.add('bp-farm');
          w.say([
            {
              speaker: 'mara',
              text: 'Water is flowing! Now I unlocked the Hydro Farm — build it to turn Water into Food before people go hungry.',
            },
          ]);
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
          w.say([
            {
              speaker: 'hub',
              text: 'Notice the Central Hub only holds 60 items and fills up fast! I unlocked the Warehouse (+80 storage) so Cart-1 never gets blocked.',
            },
          ]);
        },
      },
      {
        id: 'warehouse',
        target: buildingRef('warehouse'),
        text: 'Problem: Hub filling up → build a Warehouse (+80 storage)',
        highlight: 'build',
        action: { kind: 'build', building: 'warehouse', label: 'Build' },
        done: (w) => operational(w, 'warehouse') >= 1,
        progress: buildProgress('warehouse'),
        hints: [
          'A Warehouse takes 24 Materials. Program Cart-1 to "go to warehouse" + "drop all" so builders finish it fast!',
        ],
        onDone: (w) => {
          w.flags.add('bp-shelter');
          w.say([
            {
              speaker: 'mara',
              text: 'New survivors want to join and we need more workers! I unlocked Shelter (+3 beds) — more people means more Food & Power used, and a chance of new workers.',
            },
          ]);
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
          w.say([
            {
              speaker: 'teo',
              text: 'Watch the power meter — our 60 kW Generator is near its limit! We can’t build another Generator, so I unlocked Solar Array (+20 kW expansion power).',
            },
          ]);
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
          w.say([
            {
              speaker: 'teo',
              text: 'We still have 0 Repair Kits to fix machines like Cart-2! I unlocked the Workshop — it turns Materials into Repair Kits.',
            },
          ]);
        },
      },
      {
        id: 'workshop',
        target: buildingRef('workshop'),
        text: 'Problem: 0 Repair Kits → build a Workshop',
        highlight: 'build',
        action: { kind: 'build', building: 'workshop', label: 'Build' },
        done: (w) => operational(w, 'workshop') >= 1,
        progress: buildProgress('workshop'),
        hints: [
          'Press Build (B) and place a Workshop (28 Materials, 15 kW). Staffed and powered, it crafts Repair Kits from Materials!',
        ],
      },
    ],
    onStart(w) {
      w.flags.add('bp-water');
      w.say([
        {
          speaker: 'hub',
          text: 'Tip: Buildings now need more Materials — program Cart-1 to deliver straight to each construction site ("go to <name>" → "drop all") so builders work nonstop!',
        },
      ]);
    },
    outro: [
      { speaker: 'mara', text: 'Water, Food, Storage, Shelters, Solar power, and a Workshop. Home Valley is thriving!' },
      { speaker: 'hub', text: 'Now let’s learn how buildings and code share the same superpower: Functions (Inputs → Outputs)!' },
    ],
  },
  {
    id: '6',
    number: '6',
    act: 'Chapter 6',
    title: 'Buildings, Inputs & Functions',
    giver: 'hub',
    pitch: 'Program your Workshop’s Output, then learn Functions, Parameters, and Return values step by step.',
    autoStart: true,
    intro: [
      {
        speaker: 'hub',
        text: 'Every building works like a Function: Inputs go in, a job runs, and an Output comes out. Let’s program your Workshop first!',
      },
    ],
    objectives: [
      {
        id: 'program-workshop',
        target: buildingRef('workshop'),
        text: 'Step 1 (Building Code): Program the Workshop’s Input → Output',
        highlight: 'code',
        action: { kind: 'open-building-code', building: 'workshop', label: 'Program Workshop' },
        done: (w) => w.flags.has('programmed_workshop'),
        hints: [
          'Click the Workshop and press "Program Workshop", then press ▶ Run Building Code to control when it crafts and where it routes Repair Kits.',
        ],
        onDone: (w) => {
          w.unlock('building-code');
          w.unlock('functions');
          w.say([
            {
              speaker: 'hub',
              text: 'Awesome! Now let’s write a reusable Function on Cart-1 so you never repeat the same 4 haul lines again.',
            },
          ]);
        },
      },
      {
        id: 'func-define',
        target: cartRef,
        text: 'Step 2 (Define & Call): Write "function bring_scrap():" and call it',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.flags.has('used_functions') &&
          w.programs.some((p) => !p.readOnly && parseProgram(p.source).program.functions.size > 0),
        hints: [
          'Open Cart-1’s terminal and read the CONCEPT 5 · FUNCTIONS guide at the top. Define a function with "function bring_scrap():" and call it with "bring_scrap()".',
        ],
        onDone: (w) => {
          w.unlock('parameters');
          w.say([
            {
              speaker: 'hub',
              text: 'Nice! Next: add Parameters (Inputs) like "function haul(source, dest):" so ONE function works for any route!',
            },
          ]);
        },
      },
      {
        id: 'func-params',
        target: cartRef,
        text: 'Step 3 (Parameters): Upgrade to "function haul(source, dest):" and call it',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.programs.some((p) => {
            if (p.readOnly) return false;
            for (const fn of parseProgram(p.source).program.functions.values()) {
              if (fn.params.length >= 2) return true;
            }
            return false;
          }),
        hints: [
          'Add (source, dest) inside the parentheses: "function haul(source, dest):", use "go to source" and "go to dest", then call haul("scrap pile", "warehouse").',
        ],
        onDone: (w) => {
          w.unlock('return-values');
          w.say([
            {
              speaker: 'hub',
              text: 'Last step of Functions: Return values (Outputs)! Write a function that returns "warehouse" or "hub".',
            },
          ]);
        },
      },
      {
        id: 'func-return',
        target: cartRef,
        text: 'Step 4 (Return / Output): Use "return" in a function and Run',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) =>
          w.programs.some(
            (p) => !p.readOnly && /\breturn\b/i.test(p.source) && parseProgram(p.source).program.functions.size > 0,
          ),
        hints: [
          'Open Cart-1 and check the CONCEPT 7 · RETURN (OUTPUT) guide — you can even click "Load example" to see how "pick_store()" returns a store name!',
        ],
      },
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Building Code, Functions, Parameters, and Return Outputs — you’ve mastered modular programming!',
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
    autoStart: true,
    intro: [
      {
        speaker: 'hub',
        text: 'We have three scrap piles now. Instead of writing separate lines for each one, put them in a List and use "for each"!',
      },
    ],
    onStart(w) {
      w.unlock('lists');
    },
    objectives: [
      {
        id: 'use-lists',
        target: cartRef,
        text: 'Lists: Put places in [...] and loop with "for each" on Cart-1',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => w.flags.has('used_lists'),
        hints: [
          'Open Cart-1 and check the CONCEPT 8 · LISTS & FOR EACH guide at the top.',
          'Example: set piles to ["scrap pile", "east scrap pile"] then for each pile in piles:',
        ],
      },
    ],
    outro: [
      { speaker: 'hub', text: 'One list, one loop, any number of places! Next: keeping machines running even when something fails.' },
    ],
  },
  {
    id: '8',
    number: '8',
    act: 'Chapter 8',
    title: 'Never Stop (Error Handling)',
    giver: 'teo',
    pitch: 'Use "try / on error" so haulers switch to a backup plan instead of crashing.',
    autoStart: true,
    intro: [
      {
        speaker: 'teo',
        text: 'When a pile runs dry or a store fills up, Cart-1 stops with a red error. Wrap risky steps in "try:" and add a backup plan under "on error:"!',
      },
    ],
    onStart(w) {
      w.unlock('errors');
    },
    objectives: [
      {
        id: 'use-try',
        target: cartRef,
        text: 'Error Handling: Add "try:" and "on error:" on Cart-1 and Run',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => w.flags.has('used_errors'),
        hints: [
          'Open Cart-1 and read the CONCEPT 9 · ERROR HANDLING guide. Put your main route under "try:" and a fallback under "on error:".',
        ],
      },
    ],
    outro: [
      { speaker: 'teo', text: 'Resilient code! Now let’s connect the whole valley with a Comm Tower.' },
    ],
  },
  {
    id: '9',
    number: '9',
    act: 'Chapter 9',
    title: 'Connected Valley (Messages)',
    giver: 'hub',
    pitch: 'Build the Comm Tower and coordinate machines using "send" and "when message".',
    autoStart: true,
    intro: [
      {
        speaker: 'hub',
        text: 'Our machines still work alone. Build the Comm Tower so they can broadcast radio messages ("send" and "when message")!',
      },
    ],
    onStart(w) {
      w.flags.add('bp-comms');
      w.unlock('messages');
    },
    objectives: [
      {
        id: 'build-comms',
        target: buildingRef('comms'),
        text: 'Problem: Machines can’t talk → build a Comm Tower (12 kW)',
        highlight: 'build',
        action: { kind: 'build', building: 'comms', label: 'Build' },
        done: (w) => operational(w, 'comms') >= 1,
        progress: buildProgress('comms'),
        hints: ['Press Build (B) and place a Comm Tower (24 Materials, 12 kW). Program Cart-1 to supply it fast!'],
      },
      {
        id: 'use-messages',
        target: cartRef,
        text: 'Messages: Use "send" or "when message" on Cart-1 and Run',
        highlight: 'code',
        action: { kind: 'open-code', label: 'Edit Code' },
        done: (w) => w.flags.has('used_messages') || w.flags.has('sent_message'),
        hints: [
          'Open Cart-1 and check CONCEPT 10 · EVENTS & MESSAGES. Write send "need food" or when message "need food": and Run!',
        ],
      },
    ],
    outro: [
      {
        speaker: 'hub',
        text: 'Sequence, Loops, Variables, Conditions, Functions, Parameters, Return, Lists, Error Handling, and Messages — you rebuilt Home Valley with real code!',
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
    text: 'Repair Cart-2, east of the Hub (4 Materials).',
    reward: 'Library: Group programs',
    opensAfterStartOf: '5',
    done: (w) => w.machines.some((m) => m.name === 'Cart-2' && m.state !== 'broken'),
    grant: (w) => {
      w.unlock('group-programs');
      w.say([{ speaker: 'teo', text: 'Two haulers, one program. Try "All haulers" in the code editor.' }]);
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
  mission: { number: string; act: string; title: string } | null;
  objectives: Array<{
    id: string;
    text: string;
    done: boolean;
    progress?: [number, number];
    action?: ObjectiveAction;
    highlight?: HighlightId;
  }>;
  offer: {
    missionId: string;
    number: string;
    title: string;
    giver: DialogueLine['speaker'];
    pitch: string;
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
    w.say(m.intro);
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
    w.say(m.outro);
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
    return {
      mission:
        showMission && this.s.phase === 'active' ? { number: m.number, act: m.act, title: m.title } : null,
      objectives:
        this.s.phase === 'active' && m
          ? m.objectives
              .filter((_o, i) => m.parallel || i <= this.s.objectiveIndex)
              .map((o) => ({
                id: o.id,
                text: o.text,
                done: this.s.done.includes(o.id),
                progress: o.progress?.(w, this.s.counters),
                action: o.action,
                highlight: o.highlight,
              }))
          : [],
      offer:
        this.s.phase === 'offer' && m
          ? { missionId: m.id, number: m.number, title: m.title, giver: m.giver, pitch: m.pitch }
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
