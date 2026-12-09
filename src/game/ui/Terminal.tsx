import { useEffect, useMemo, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import { formatValue, hasErrors, type Diagnostic } from '../../script';
import { play } from '../audio/sfx';
import { RESOURCE_LABEL } from '../sim/defs';
import type { Machine, Program } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { CardEditor } from './CardEditor';
import { sourceToCards } from './cards';
import { createRebootEditor, setExecLine } from './editor/rebootEditor';
import { Icon } from './Icons';
import { Toolbox } from './Toolbox';
import { isSavedInVault, saveToVault, scheduleVaultAutoSave } from '../content/scriptVault';
import { closeTerminal, openLibrary } from './actions';
import { pageOpen } from '../content/library';
import { cardCoach, recordRun, textCoach, type CardCoach } from './lessons';

interface CodingLesson {
  badge: string;
  title: string;
  problem: string;
  concept: string;
  goal: string;
  syntaxTip: string;
  /** Starter skeleton with # TODO comments — teaches without giving away the full answer! */
  skeleton?: string;
}

const CODING_LESSONS: Record<string, CodingLesson> = {
  order: {
    badge: 'CONCEPT 1 · SEQUENCE',
    title: 'Steps run in order, top to bottom',
    problem: 'Cart-1’s command cards got shuffled, so it tries to drop cargo before picking anything up.',
    concept:
      'A program is a list of instructions. The machine follows line 1, then line 2, then line 3 — order matters!',
    goal: 'Reorder the 4 cards so Cart-1 drives to scrap pile, picks up materials, drives to hub, and drops all. Then press Run.',
    syntaxTip: 'Order: 1) Go to scrap pile → 2) Pick up materials → 3) Go to hub → 4) Drop all.',
  },
  loop: {
    badge: 'CONCEPT 2 · LOOPS',
    title: 'Repeat avoids doing the same thing over and over',
    problem: 'One trip only brings 4 Materials, and clicking Run again and again is slow.',
    concept:
      'Instead of repeating the same 4 steps manually, a Loop wraps your steps and repeats them automatically.',
    goal: 'Turn on Repeat above the cards, set it to 4 times, and press Run to deliver 16 Materials.',
    syntaxTip: 'Click "Times" in the Repeat bar above the cards, set it to 4, then press Run.',
  },
  variables: {
    badge: 'CONCEPT 3 · VARIABLES (REAL CODE)',
    title: 'A variable is a named box that stores a value',
    problem: 'Numbers hardcoded inside code are hard to change later. We want to name our trip count.',
    concept:
      'Writing "set trips to 2" stores the number 2 in a box named "trips". Then "repeat trips times:" reads that box!',
    goal: 'Switch to "Edit as text", create a variable with "set trips to 2", use "repeat trips times:", and press Run.',
    syntaxTip: 'Syntax: set <name> to <number>  (example: set trips to 2)',
    skeleton:
      '# TODO: make a variable named trips that starts at 0\n\nrepeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\n    # TODO: add 1 to trips, then say trips',
  },
  conditions: {
    badge: 'CONCEPT 4 · CONDITIONS (IF / ELSE)',
    title: 'Conditions let a machine check the world and decide',
    problem: 'If the Hub fills up, "drop all" crashes Cart-1. It needs to check the world before acting!',
    concept:
      '"if hub is not full:" asks a true/false question. The indented lines underneath ONLY run when the answer is true.',
    goal: 'Add an "if" check (like "if hub is not full:" or "if hub is full:") to Cart-1’s code and press Run.',
    syntaxTip: 'Syntax: if <place> is not full:  (always name a place or "cargo" before "is"!)',
    skeleton:
      'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    # TODO: if hub is full, wait 2 seconds\n    # TODO: else, drop all\n    drop all',
  },
  'func-define': {
    badge: 'CONCEPT 5 · FUNCTIONS (DEFINE vs CALL)',
    title: 'Write a recipe once, call it by name as many times as you want',
    problem:
      'You need Cart-1 to make multiple deliveries, and copying the same 4 lines everywhere makes messy code.',
    concept:
      '1) DEFINE ("function bring_scrap():") saves a recipe under a name — it does NOT run yet!  2) CALL ("bring_scrap()") actually runs those indented steps.',
    goal: 'Define "function bring_scrap():", CALL it at least twice at the bottom, and watch Cart-1 complete 2 real deliveries!',
    syntaxTip: 'Define: function bring_scrap():  |  Call: bring_scrap()',
    skeleton:
      '# 1. DEFINE the function (put the 4 haul steps indented inside)\nfunction bring_scrap():\n    # TODO: go to scrap pile, pick up materials, go to warehouse, drop all\n    go to scrap pile\n\n# 2. CALL your function twice below:\n',
  },
  'func-params': {
    badge: 'CONCEPT 6 · PARAMETERS (FUNCTION INPUTS)',
    title: 'One Function, different Inputs each time you call it',
    problem:
      'bring_scrap() only visits one pile! Now we need Materials from BOTH "scrap pile" AND "east scrap pile".',
    concept:
      'Parameters inside (source, dest) are Input slots — just like Inputs to a building! Calling haul("east scrap pile", "warehouse") plugs those names into source and dest.',
    goal: 'Write "function haul(source, dest):", use "go to source" and "go to dest", and call it to haul from BOTH "scrap pile" AND "east scrap pile"!',
    syntaxTip: 'Define: function haul(source, dest):  |  Call: haul("east scrap pile", "warehouse")',
    skeleton:
      '# Add parameters (source, dest) so this function works for ANY route\nfunction haul(source, dest):\n    # TODO: go to source, pick up materials, go to dest, drop all\n    go to source\n\n# TODO: call haul(...) once for "scrap pile" and once for "east scrap pile"\n',
  },
  'func-return': {
    badge: 'CONCEPT 7 · RETURN (FUNCTION OUTPUT)',
    title: 'A Function can calculate a value and send it back as Output',
    problem:
      'How can Cart-1 automatically decide whether to deliver to "hub" or "warehouse" without repeating "if" everywhere?',
    concept:
      '"return" sends an Output value back to the caller! Save it in a variable ("set target to pick_store()") and pass that variable into haul("scrap pile", target).',
    goal: 'Write a function that returns "warehouse" or "hub" using "return", save its output, call haul(), and complete a real delivery!',
    syntaxTip: 'Inside function: return "warehouse"  |  Outside: set target to pick_store()',
    skeleton:
      '# 1. Write a function that RETURNS "warehouse" if hub is full, else "hub"\nfunction pick_store():\n    if hub is full:\n        # TODO: return "warehouse"\n    else:\n        # TODO: return "hub"\n\nfunction haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\n# 2. Save the returned Output in target, then call haul("scrap pile", target)\n',
  },
  'use-lists': {
    badge: 'CONCEPT 8 · LISTS & FOR EACH',
    title: 'Store multiple places in a List and visit every one automatically',
    problem:
      'You have 3 scrap piles across the valley. Calling haul() separately for each one doesn’t scale!',
    concept:
      'A List ["a", "b", "c"] holds multiple items in one variable. "for each pile in piles:" runs the indented block once for EVERY item in the list.',
    goal: 'Create a List with at least 2 scrap piles, loop with "for each", and watch Cart-1 actually pick up from 2 different piles and deliver!',
    syntaxTip: 'set piles to ["scrap pile", "east scrap pile"]  |  for each pile in piles:',
    skeleton:
      '# 1. Create a List of at least 2 scrap piles\nset piles to ["scrap pile", "east scrap pile"]\n\n# 2. Loop through every pile in the list\nfor each pile in piles:\n    # TODO: go to pile, pick up materials, go to warehouse, drop all\n',
  },
  'see-error': {
    badge: 'CONCEPT 9 · STEP 1: SEE THE FAILURE',
    title: 'Why programs crash in the real world',
    problem:
      'Roadside scrap is almost empty! Cart-1 is running a route to "roadside scrap" — watch what happens when it runs dry.',
    concept:
      'In real systems, external things fail (empty piles, full warehouses). Press Run on Cart-1 and watch it stop with a red error when roadside scrap runs out!',
    goal: 'Run Cart-1’s current route to "roadside scrap" until it hits the real runtime error.',
    syntaxTip: 'Press ▶ Run below and watch the red error appear when "roadside scrap" empties.',
  },
  'catch-error': {
    badge: 'CONCEPT 9 · STEP 2: TRY / ON ERROR',
    title: 'Catch failures and switch to a backup plan automatically',
    problem:
      'Cart-1 crashed because "roadside scrap" is empty! We want it to recover automatically instead of stopping.',
    concept:
      'Put the risky steps under "try:". When any line fails, instead of crashing, the machine jumps straight to "on error:" and runs your backup route!',
    goal: 'Wrap the "roadside scrap" route in "try:", put a backup route to "east scrap pile" under "on error:", and watch Cart-1 recover and deliver!',
    syntaxTip: 'try: (indented main route)  |  on error: (indented backup route)',
    skeleton:
      'try:\n    go to roadside scrap\n    pick up materials\n    go to warehouse\n    drop all\non error:\n    # TODO: fallback route to "east scrap pile" -> pick up -> "warehouse" -> drop all\n',
  },
};

function explainRuntimeError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('full'))
    return 'Why: The Hub’s storage is full. Fix: Add "if hub is not full:" before "drop all", or build a Warehouse.';
  if (m.includes('empty') || m.includes('carrying') || m.includes('nothing'))
    return 'Why: Cart-1 tried to unload or pick up when nothing was there. Fix: Check the order (go to scrap pile → pick up → go to hub → drop all).';
  if (m.includes('place') || m.includes('where'))
    return 'Why: That place name was not found. Fix: Use an exact name like "scrap pile", "east scrap pile", or "hub".';
  return 'Tip: Check the highlighted red line above, fix it, then press Run again.';
}

/** The Library page that explains a runtime error, if the player has it. */
function pageForError(world: GameWorld, message: string): string | null {
  const m = message.toLowerCase();
  const order = m.includes('full')
    ? ['storage-full', 'conditionals']
    : m.includes('nothing') || m.includes('carrying')
      ? ['sequence', 'commands']
      : m.includes('empty')
        ? ['errors', 'conditionals']
        : m.includes('place') || m.includes('where')
          ? ['commands']
          : [];
  return order.find((id) => pageOpen(world, id)) ?? null;
}

/** A code lesson while the cards are showing: watch first, then switch to text to fix it. */
function cardsModeTextCoach(
  world: GameWorld,
  machine: Machine,
  program: Program,
  objectiveId: string | undefined,
): CardCoach | null {
  const c = textCoach(world, machine, program, objectiveId);
  if (!c || c.focus === 'run' || c.line === 'Watch Cart-1…') return c && { ...c, starter: false };
  return { ...c, starter: false, line: 'This needs real code. Press “Edit as text” above, then: ' + c.line };
}

/** Source each program was last started with, to tell the player when edits aren't running yet. */
const ranSource = new Map<string, string>();

const STATE_LABEL: Record<Machine['state'], string> = {
  malfunction: 'Malfunctioning',
  broken: 'Broken',
  idle: 'Idle',
  running: 'Running',
  error: 'Stopped with a problem',
};

function learnedCompletions(world: GameWorld) {
  const freePlay = useGame.getState().director?.s.phase === 'free';
  const commands = ['go to ', 'pick up materials', 'drop all'];
  const keywords: string[] = [];
  const resources = ['materials'];
  const conditions: string[] = [];

  if (world.library.has('loops')) keywords.push('repeat 4 times:');
  if (world.library.has('variables')) keywords.push('set trips to 2');
  if (world.library.has('conditionals') || world.library.has('storage-full')) {
    commands.push('wait 2 seconds');
    keywords.push('if ', 'else:');
    conditions.push('hub is full:', 'hub is not full:');
  }
  if (world.flags.has('bp-water') || world.flags.has('bp-farm') || freePlay) {
    commands.push('pick up food');
    resources.push('food');
    keywords.push('repeat forever:');
  }
  if (world.library.has('functions')) keywords.push('function bring_scrap():');
  if (world.library.has('parameters')) keywords.push('function haul(source, dest):');
  if (world.library.has('return-values')) keywords.push('return ');
  if (world.library.has('lists')) keywords.push('for each pile in piles:');
  if (world.library.has('errors')) keywords.push('try:', 'on error:');
  if (freePlay) {
    commands.push('say "Hello"');
    keywords.push('while ');
  }

  // Only show clean, relevant place names (no noisy aliases like "central hub" or untaught far piles).
  const places: string[] = ['scraps', 'building site'];
  for (const b of world.buildings) {
    if (b.state === 'operational' || b.state === 'construction') places.push(b.name);
  }
  places.push('scrap pile', 'east scrap pile');
  if (world.library.has('lists') || freePlay) places.push('north scrap pile');
  if (world.library.has('errors') || freePlay) places.push('roadside scrap');
  if (world.flags.has('bp-farm') || freePlay) places.push('supply cache');

  return { commands, keywords, places: [...new Set(places)], conditions, resources };
}

export function Terminal({ world }: { world: GameWorld }) {
  const machineId = useGame((s) => s.terminalMachineId);
  const version = useGame((s) => s.version);
  const rewindIndex = useGame((s) => s.rewindIndex);
  const textPref = useGame((s) => s.codeTextMode);
  const toolboxOpen = useGame((s) => s.toolboxOpen);
  const editorInsert = useGame((s) => s.editorInsert);
  const machine = machineId ? world.machine(machineId) : undefined;
  const program = machine?.programId ? world.program(machine.programId) : undefined;
  const textUnlocked = world.flags.has('text_editing');
  // Cards are read from the source when the program opens or the mode changes.
  const cards = useMemo(
    () => (program && !program.readOnly ? sourceToCards(program.source) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [program?.id, textPref],
  );

  const director = useGame((s) => s.director);
  if (!machine) return null;
  const objectiveId = director?.view(world).objectives.find((o) => !o.done)?.id;
  const textMode = !program || program.readOnly || !cards || (textUnlocked && textPref);
  const coach =
    program && !program.readOnly
      ? textMode
        ? textCoach(world, machine, program, objectiveId)
        : (cardCoach(world, machine, program, objectiveId) ??
          cardsModeTextCoach(world, machine, program, objectiveId))
      : null;
  const switchMode = (toText: boolean) => {
    if (!toText && program && !sourceToCards(program.source)) {
      useGame
        .getState()
        .toast('This code uses words the cards can’t show yet. Keep editing it as text.', 'info');
      return;
    }
    useGame.setState({ codeTextMode: toText });
    play('click');
  };
  return (
    <>
      {toolboxOpen && textMode && program && !program.readOnly && (
        <Toolbox world={world} context="machine" onInsert={editorInsert} />
      )}
      <aside className="terminal" aria-label={`${machine.name} code`}>
        <TerminalHeader world={world} machine={machine} program={program} />
        {program && !program.readOnly && (
          <LessonCoach
            world={world}
            program={program}
            textMode={textMode}
            coach={coach}
            onLoadExample={(code) => {
              world.flags.add('typed_program');
              world.setProgramSource(program.id, code);
              useGame.setState({ codeTextMode: true });
              useGame.getState().bump();
              play('click');
            }}
          />
        )}
        {program && !program.readOnly && (textUnlocked || !cards) && (
          <div className="mode-tabs" role="tablist" aria-label="Edit as">
            <button
              role="tab"
              aria-selected={!textMode}
              className={!textMode ? 'on' : ''}
              onClick={() => switchMode(false)}
            >
              <Icon name="programs" size={18} /> Cards
            </button>
            <button
              role="tab"
              aria-selected={textMode}
              className={`${textMode ? 'on' : ''} ${!textPref && textUnlocked ? 'is-new' : ''}`}
              onClick={() => switchMode(true)}
            >
              <Icon name="text" size={18} /> Edit as text
            </button>
          </div>
        )}
        {program ? (
          <>
            {textMode || !cards ? (
              <CodePane
                key={program.id}
                world={world}
                machine={machine}
                program={program}
                version={version}
                rewindIndex={rewindIndex}
              />
            ) : (
              <CardEditor
                key={program.id}
                world={world}
                machine={machine}
                program={program}
                initial={cards}
                coach={coach}
              />
            )}
            <Controls world={world} machine={machine} program={program} pulseRun={coach?.focus === 'run'} />
            {textMode && <Watch world={world} machine={machine} rewindIndex={rewindIndex} />}
          </>
        ) : (
          <div className="term-empty">
            <p>{machine.name} has no program yet.</p>
            <ProgramPicker world={world} machine={machine} />
          </div>
        )}
      </aside>
    </>
  );
}

function TerminalHeader({
  world,
  machine,
  program,
}: {
  world: GameWorld;
  machine: Machine;
  program?: Program;
}) {
  const close = () => {
    closeTerminal();
    play('click');
  };
  const saved = program ? isSavedInVault(program.name, program.source, 'machine') : false;
  const saveNow = () => {
    if (!program || program.readOnly) return;
    program.isTemplate = false;
    saveToVault({
      id: program.id,
      name: program.name,
      source: program.source,
      scope: 'machine',
      isTemplate: false,
    });
    useGame.getState().toast(`Saved "${program.name}" to Script Vault.`, 'good');
    useGame.getState().bump();
    play('click');
  };
  const saveAs = () => {
    if (!program || program.readOnly) return;
    const name = window.prompt('Save script as:', `${program.name} copy`);
    if (!name || !name.trim()) return;
    program.name = name.trim();
    program.isTemplate = false;
    saveToVault({
      name: program.name,
      source: program.source,
      scope: 'machine',
      isTemplate: false,
    });
    useGame.getState().toast(`Saved "${program.name}" to Script Vault.`, 'good');
    useGame.getState().bump();
    play('click');
  };
  return (
    <header className="term-head">
      <div className="term-head-top">
        <div className="term-title">
          <span className={`state-dot sd-${machine.state}`} />
          <div>
            <strong>{machine.name}</strong>
            <small>{STATE_LABEL[machine.state]}</small>
          </div>
        </div>
        <button className="kit-sq kit-rust" onClick={close} aria-label="Close code panel" title="Close (Esc)">
          <Icon name="close" size={18} />
        </button>
      </div>
      {program && !program.readOnly && (
        <div className="term-head-tools">
          <ProgramPicker world={world} machine={machine} />
          <div className="term-save-bar">
            <span className={`save-pill ${saved ? 'is-saved' : 'is-unsaved'}`}>
              {saved ? 'Saved' : 'Unsaved'}
            </span>
            <button type="button" className="kit kit-cream kit-sm" onClick={saveNow}>
              Save
            </button>
            <button type="button" className="kit kit-cream kit-sm" onClick={saveAs}>
              Save As
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

function ProgramPicker({ world, machine }: { world: GameWorld; machine: Machine }) {
  const programs = world.programs.filter((p) => !p.readOnly);
  const haulers = world.machines.filter((m) => m.state !== 'broken' && m.state !== 'malfunction');
  const groupUnlocked = world.library.has('group-programs');
  const current = machine.programId ?? '';
  const onChange = (value: string) => {
    if (value === '__new') {
      const p = world.addProgram(
        `Program ${world.programs.length + 1}`,
        'go to scrap pile\npick up materials\ngo to hub\ndrop all\n',
        [],
      );
      world.assignProgram(machine.id, p.id);
    } else if (value) {
      world.assignProgram(machine.id, value);
    }
    useGame.getState().bump();
    play('click');
  };
  const assignAll = () => {
    if (!machine.programId) return;
    for (const m of haulers)
      if (m.programId !== machine.programId) world.assignProgram(m.id, machine.programId);
    world.flags.add('group_program');
    useGame.getState().toast(`All ${haulers.length} haulers now share this program.`, 'good');
    useGame.getState().bump();
  };
  return (
    <div className="term-program">
      <select value={current} onChange={(e) => onChange(e.target.value)} aria-label="Program">
        {!current && <option value="">Choose a program…</option>}
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.machineIds.length > 1 ? ` (${p.machineIds.length} machines)` : ''}
          </option>
        ))}
        <option value="__new">+ New program</option>
      </select>
      {groupUnlocked && haulers.length > 1 && machine.programId && (
        <button
          className="kit kit-cream kit-sm"
          onClick={assignAll}
          title="Every working hauler runs this program"
        >
          All haulers
        </button>
      )}
    </div>
  );
}

/** Library page that explains each code lesson. */
const LESSON_PAGE: Record<string, string> = {
  variables: 'variables',
  conditions: 'conditionals',
  'func-define': 'functions',
  'func-params': 'parameters',
  'func-return': 'return-values',
  'use-lists': 'lists',
  'see-error': 'errors',
  'catch-error': 'errors',
};

function LessonCoach({
  world,
  program,
  textMode,
  coach,
  onLoadExample,
}: {
  world: GameWorld;
  program: Program;
  textMode: boolean;
  coach: CardCoach | null;
  onLoadExample: (code: string) => void;
}) {
  const director = useGame((s) => s.director);
  const [whyOpen, setWhyOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const view = director?.view(world);
  const activeObj = view?.objectives.find((o) => !o.done);
  if (program.readOnly) return null;

  const objId = activeObj?.id;
  const lesson = objId ? CODING_LESSONS[objId] : undefined;
  const page = objId ? LESSON_PAGE[objId] : undefined;
  const whyButton = (
    <button
      className={`coach-why ${whyOpen ? 'on' : ''}`}
      onClick={() => {
        setWhyOpen((o) => !o);
        play('click');
      }}
      aria-expanded={whyOpen}
    >
      Why?
    </button>
  );

  const docsButton =
    page && pageOpen(world, page) ? (
      <button
        type="button"
        className="kit kit-teal kit-sm coach-docs-btn"
        onClick={() => {
          openLibrary(page, true);
          play('click');
        }}
      >
        <Icon name="library" size={14} /> Read Docs &amp; Examples
      </button>
    ) : null;

  if (coach) {
    const showStarter = Boolean(coach.starter && lesson?.skeleton);
    return (
      <div className={`term-coach coach-${coach.focus ?? 'watch'} ${collapsed ? 'is-collapsed' : ''}`} aria-live="polite">
        <div className="coach-head-row">
          <small className="coach-badge">{lesson?.badge ?? 'COACH'}</small>
          <button
            type="button"
            className="coach-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
          >
            {collapsed ? 'Show tip ▾' : 'Hide tip ▴'}
          </button>
        </div>
        {!collapsed && (
          <>
            {coach.quote && (
              <div className="coach-quote">
                <span className="coach-avatar">
                  <Icon name="hauler" size={26} />
                </span>
                <p>
                  <b>Cart-1:</b> “{coach.quote}”
                </p>
              </div>
            )}
            <div className="coach-line">
              <p>{coach.line}</p>
              {whyButton}
            </div>
            {whyOpen && (
              <div className="coach-why-text">
                <p>{coach.why}</p>
              </div>
            )}
            {(docsButton || showStarter) && (
              <div className="term-coach-ex coach-actions-row">
                {docsButton}
                {showStarter && (
                  <button className="kit kit-cream kit-sm" onClick={() => onLoadExample(lesson!.skeleton!)}>
                    {textMode ? 'Start from a skeleton' : 'Switch to code & skeleton'}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  if (!lesson) return null;
  return (
    <div className={`term-coach ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="coach-head-row">
        <small className="coach-badge">{lesson.badge}</small>
        <button
          type="button"
          className="coach-collapse-btn"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
        >
          {collapsed ? 'Show tip ▾' : 'Hide tip ▴'}
        </button>
      </div>
      {!collapsed && (
        <>
          <div className="coach-line">
            <p>{lesson.goal}</p>
            {whyButton}
          </div>
          {whyOpen && (
            <div className="coach-why-text">
              <p>{lesson.problem}</p>
              <p>{lesson.concept}</p>
              <p className="coach-syntax">{lesson.syntaxTip}</p>
            </div>
          )}
          {(docsButton || lesson.skeleton) && (
            <div className="term-coach-ex coach-actions-row">
              {docsButton}
              {lesson.skeleton && (
                <button className="kit kit-cream kit-sm" onClick={() => onLoadExample(lesson.skeleton!)}>
                  {textMode ? 'Start from a skeleton' : 'Switch to code & skeleton'}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CodePane({
  world,
  machine,
  program,
  version,
  rewindIndex,
}: {
  world: GameWorld;
  machine: Machine;
  program: Program;
  version: number;
  rewindIndex: number | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [diagInfo, setDiagInfo] = useState<{
    errors: number;
    warnings: number;
    firstError: Diagnostic | null;
  }>({
    errors: 0,
    warnings: 0,
    firstError: null,
  });

  useEffect(() => {
    if (!host.current) return;
    const summarize = (diags: Diagnostic[]) => {
      const errs = diags.filter((d) => d.severity === 'error');
      setDiagInfo({
        errors: errs.length,
        warnings: diags.filter((d) => d.severity === 'warning').length,
        firstError: errs[0] ?? null,
      });
    };
    const v = createRebootEditor(host.current, {
      doc: program.source,
      readOnly: Boolean(program.readOnly),
      onChange: (doc) => {
        if (!program.readOnly) {
          program.isTemplate = false;
          world.flags.add('typed_program');
          scheduleVaultAutoSave(
            program.id,
            { id: program.id, name: program.name, source: doc, scope: 'machine', isTemplate: false },
            () => useGame.getState().bump(),
          );
        }
        summarize(world.setProgramSource(program.id, doc));
        useGame.getState().bump();
      },
      analyze: (doc) => world.analyze(doc, Boolean(program.readOnly)),
      completions: () => learnedCompletions(world),
    });
    view.current = v;
    const insert = (text: string) => {
      const sel = v.state.selection.main;
      v.dispatch({
        changes: { from: sel.from, to: sel.to, insert: text },
        selection: { anchor: sel.from + text.length },
      });
      v.focus();
    };
    useGame.setState({ editorInsert: program.readOnly ? null : insert });
    summarize(world.analyze(program.source, Boolean(program.readOnly)));
    return () => {
      v.destroy();
      view.current = null;
      useGame.setState({ editorInsert: null });
    };
    // The editor owns the text after mount, so source edits must not recreate it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program.id, program.readOnly, world]);

  // Sync external updates (e.g. clicking "Load example" in LessonCoach).
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (v.state.doc.toString() !== program.source) {
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: program.source },
      });
    }
  }, [program.source, version]);

  // Execution arrow: live line, rewind line, or error line.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const rt = machine.runtime;
    let exec: { line: number; kind: 'exec' | 'error' | 'rewind' } | null = null;
    if (rt && rewindIndex !== null && rt.history[rewindIndex])
      exec = { line: rt.history[rewindIndex].line, kind: 'rewind' };
    else if (rt?.error) exec = { line: rt.error.line, kind: 'error' };
    else if (rt && !rt.finished && rt.currentLine > 0) exec = { line: rt.currentLine, kind: 'exec' };
    v.dispatch({ effects: setExecLine.of(exec) });
  }, [version, rewindIndex, machine]);

  const stale = Boolean(
    machine.runtime &&
    !machine.runtime.finished &&
    ranSource.get(program.id) !== undefined &&
    ranSource.get(program.id) !== program.source,
  );
  const err = machine.runtime?.error;

  const insertSnippet = (snippet: string) => {
    const v = view.current;
    if (!v || program.readOnly) return;
    const sel = v.state.selection.main;
    v.dispatch({
      changes: { from: sel.from, to: sel.to, insert: snippet },
      selection: { anchor: sel.from + snippet.length },
    });
    v.focus();
    play('click');
  };

  const applyQuickFix = (d: Diagnostic) => {
    const v = view.current;
    if (!v || !d.fix) return;
    const lineObj = v.state.doc.line(Math.max(1, Math.min(d.line, v.state.doc.lines)));
    const from = lineObj.from + Math.min(d.from, lineObj.length);
    const to = lineObj.from + Math.min(d.to, lineObj.length);
    v.dispatch({
      changes: { from, to, insert: d.fix.replacement },
      selection: { anchor: from + d.fix.replacement.length },
    });
    v.focus();
    play('objective');
  };

  const snippets: Array<{ label: string; code: string; isNew?: boolean }> = [
    { label: 'go to', code: 'go to scrap pile\n' },
    { label: 'pick up', code: 'pick up materials\n' },
    { label: 'drop all', code: 'drop all\n' },
  ];
  if (world.library.has('loops')) snippets.push({ label: 'repeat', code: 'repeat 3 times:\n    ' });
  if (world.library.has('variables')) snippets.push({ label: 'set var', code: 'set trips to 2\n' });
  if (world.library.has('conditionals') || world.library.has('storage-full'))
    snippets.push({ label: 'if', code: 'if hub is full:\n    ' });
  if (world.library.has('functions') && !world.library.has('parameters'))
    snippets.push({ label: 'function', code: 'function bring_scrap():\n    ' });
  if (world.library.has('parameters'))
    snippets.push({ label: 'function(a, b)', code: 'function haul(source, dest):\n    ' });
  if (world.library.has('return-values')) snippets.push({ label: 'return', code: 'return "warehouse"\n' });
  if (world.library.has('lists')) snippets.push({ label: 'for each', code: 'for each pile in piles:\n    ' });
  if (world.library.has('errors'))
    snippets.push({ label: 'try / error', code: 'try:\n    \non error:\n    ' });
  if (snippets.length > 3) snippets[snippets.length - 1].isNew = true;

  return (
    <div className="term-code">
      {program.readOnly && (
        <div className="term-note term-legacy">
          <strong>Old MERIDIAN code</strong> · read only
        </div>
      )}
      {!program.readOnly && (
        <div className="term-snippets" aria-label="Quick code snippets">
          <span className="snip-label">Learned:</span>
          {snippets.map((s) => (
            <button
              key={s.label}
              className={`snip-btn ${s.isNew ? 'is-new' : ''}`}
              onClick={() => insertSnippet(s.code)}
            >
              + {s.label}
            </button>
          ))}
          <button
            className={`snip-btn tb-toggle ${useGame.getState().toolboxOpen ? 'is-on' : ''}`}
            onClick={() => {
              useGame.setState({ toolboxOpen: !useGame.getState().toolboxOpen });
              play('click');
            }}
            title="Every command and code word you can use"
          >
            Toolbox
          </button>
        </div>
      )}
      <div className="term-editor" ref={host} />
      <div className="term-status">
        {program.readOnly ? (
          <span className="ts-warn">Read only: this is the program the hauler is still following.</span>
        ) : diagInfo.firstError ? (
          <div className="term-err-box">
            <strong>
              Syntax error on line {diagInfo.firstError.line}: {diagInfo.firstError.message}
            </strong>
            <div className="term-err-actions">
              {diagInfo.firstError.fix && (
                <button className="kit kit-amber kit-sm" onClick={() => applyQuickFix(diagInfo.firstError!)}>
                  Fix: {diagInfo.firstError.fix.label}
                </button>
              )}
              {diagInfo.errors > 1 && <small>+{diagInfo.errors - 1} more issue(s) to fix.</small>}
            </div>
          </div>
        ) : err ? (
          <div className="term-err-box">
            <strong>
              Stopped on line {err.line}: {err.message}
            </strong>
            <small>{explainRuntimeError(err.message)}</small>
            {pageForError(world, err.message) && (
              <button
                className="kit kit-cream kit-sm"
                onClick={() => {
                  openLibrary(pageForError(world, err.message)!, true);
                  play('click');
                }}
              >
                <Icon name="library" size={16} /> Learn why
              </button>
            )}
          </div>
        ) : stale ? (
          <span className="ts-warn">You changed the code. Press Run to use the new version.</span>
        ) : diagInfo.warnings > 0 ? (
          <span className="ts-warn">
            Ready to run, with {diagInfo.warnings} suggestion{diagInfo.warnings > 1 ? 's' : ''}.
          </span>
        ) : (
          <span className="ts-ok">Ready to run.</span>
        )}
      </div>
    </div>
  );
}

function Controls({
  world,
  machine,
  program,
  pulseRun,
}: {
  world: GameWorld;
  machine: Machine;
  program: Program;
  pulseRun?: boolean;
}) {
  const rt = machine.runtime;
  const running = machine.state === 'running' && rt && !rt.finished;
  const canRun = !program.readOnly && machine.state !== 'broken' && machine.state !== 'malfunction';
  const paused = world.paused;
  const run = () => {
    const res = world.runProgram(program.id);
    if (!res.ok) {
      useGame
        .getState()
        .toast(
          hasErrors(res.diagnostics)
            ? 'Fix the highlighted lines first.'
            : 'This machine cannot run right now.',
          'warn',
        );
      play('error');
      return;
    }
    ranSource.set(program.id, program.source);
    recordRun(world, program);
    world.resume();
    useGame.setState({ rewindIndex: null });
    play('run');
  };
  const togglePause = () => {
    if (paused) world.resume();
    else world.paused = true;
    useGame.setState({ rewindIndex: null });
    useGame.getState().bump();
    play('click');
  };
  const step = () => {
    if (!rt || rt.finished) {
      if (!canRun) return;
      const res = world.runProgram(program.id);
      if (!res.ok) return;
      ranSource.set(program.id, program.source);
      recordRun(world, program);
      world.paused = true;
      useGame.getState().bump();
      play('step');
      return;
    }
    world.stepMachine(machine.id);
    useGame.setState({ rewindIndex: null });
    play('step');
  };
  const stop = () => {
    world.stopMachine(machine.id);
    world.resume();
    useGame.getState().bump();
    play('click');
  };
  return (
    <div className="term-controls" role="toolbar" aria-label="Program controls">
      <button
        className={`kit kit-teal run-btn ${pulseRun && !running ? 'is-coach' : ''}`}
        onClick={run}
        disabled={!canRun}
        title="Run from the first line"
      >
        <Icon name={running ? 'repeat' : 'play'} size={20} />
        {running ? 'Restart' : 'Run'}
      </button>
      <button className="kit kit-cream" onClick={togglePause} title="Pause or resume the world (Space)">
        <Icon name={paused ? 'play' : 'pause'} size={18} />
        {paused ? 'Resume' : 'Pause'}
      </button>
      <button className="kit kit-cream" onClick={step} disabled={!canRun} title="Run one line, then pause">
        <Icon name="step" size={18} />
        Step
      </button>
      <button className="kit kit-cream" onClick={stop} disabled={!rt} title="Stop this machine">
        <Icon name="stop" size={18} />
        Stop
      </button>
    </div>
  );
}

function Watch({
  world,
  machine,
  rewindIndex,
}: {
  world: GameWorld;
  machine: Machine;
  rewindIndex: number | null;
}) {
  const rt = machine.runtime;
  const history = rt?.history ?? [];
  const entry = rewindIndex !== null ? history[rewindIndex] : undefined;
  const listRef = useRef<HTMLOListElement>(null);
  const sourceLines =
    (machine.programId ? world.program(machine.programId)?.source : undefined)?.split('\n') ?? [];
  const recent = useMemo(() => history.slice(-6).reverse(), [history, history.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const vars: Array<[string, string]> = entry
    ? Object.entries(entry.vars).map(([k, v]) => [k, formatValue(v)])
    : rt
      ? [...rt.vars.entries()].map(([k, v]) => [k, formatValue(v)])
      : [];
  const cargo = entry ? entry.object.cargo : machine.cargo;
  const cargoKind = entry ? entry.object.cargoKind : machine.cargoKind;
  const target = entry ? entry.object.target : machine.target;

  const onRewind = (value: number) => {
    if (!world.paused) world.paused = true;
    useGame.setState({ rewindIndex: value >= history.length - 1 ? null : value });
    world.flags.add('used_rewind');
  };

  return (
    <section className="term-watch" aria-label="Watch">
      <div className="watch-grid">
        <div>
          <label>Line</label>
          <b>{entry ? entry.line : rt?.currentLine || '–'}</b>
        </div>
        <div>
          <label>Cargo</label>
          <b>
            {cargo}/{machine.capacity} {cargoKind ? RESOURCE_LABEL[cargoKind] : ''}
          </b>
        </div>
        <div>
          <label>Heading to</label>
          <b>{target ?? '–'}</b>
        </div>
        <div>
          <label>Trips</label>
          <b>{machine.stats.trips}</b>
        </div>
      </div>
      {vars.length > 0 && (
        <div className="watch-vars">
          {vars.map(([k, v]) => (
            <span key={k} className="var-chip">
              {k} = <b>{v}</b>
            </span>
          ))}
        </div>
      )}
      {history.length > 1 && (
        <div className="rewind">
          <label htmlFor="rewind-slider">
            Rewind {entry ? `· step ${rewindIndex! + 1} of ${history.length}` : '· live'}
          </label>
          <input
            id="rewind-slider"
            type="range"
            min={0}
            max={history.length - 1}
            value={rewindIndex ?? history.length - 1}
            onChange={(e) => onRewind(Number(e.target.value))}
          />
        </div>
      )}
      <ol className="history" ref={listRef} aria-label="Recent lines">
        {(entry ? [entry] : recent).map((h) => (
          <li key={h.seq}>
            <span className="h-line">{h.line}</span>
            <code className="h-code">{sourceLines[h.line - 1]?.trim() ?? ''}</code>
            {h.result !== 'done' && <span className="h-result">{h.result}</span>}
          </li>
        ))}
        {history.length === 0 && <li className="muted">Run or Step the program to see each line here.</li>}
      </ol>
    </section>
  );
}
