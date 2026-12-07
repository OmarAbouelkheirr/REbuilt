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

interface CodingLesson {
  badge: string;
  title: string;
  concept: string;
  goal: string;
  howTo: string;
  example?: string;
}

const CODING_LESSONS: Record<string, CodingLesson> = {
  order: {
    badge: 'CONCEPT 1 · SEQUENCE',
    title: 'Steps run in order, top to bottom',
    concept:
      'A program is a list of instructions. The machine follows line 1, then line 2, then line 3 — order matters!',
    goal: 'Drag/move the 4 cards into the right order so Cart-1 picks up scrap and drops it at the Hub, then press Run.',
    howTo: 'Correct order: 1) Go to scrap pile → 2) Pick up materials → 3) Go to hub → 4) Drop all.',
  },
  loop: {
    badge: 'CONCEPT 2 · LOOPS',
    title: 'Repeat avoids doing the same thing over and over',
    concept:
      'Instead of writing the same 4 steps four times, a Loop wraps your steps and repeats them automatically.',
    goal: 'Turn on Repeat above the cards, set it to 4 times, and press Run to deliver 16 Materials.',
    howTo: 'Click "Times" in the Repeat bar above the cards, set the number to 4, then press Run.',
  },
  variables: {
    badge: 'CONCEPT 3 · VARIABLES (REAL CODE)',
    title: 'A variable is a named box that stores a value',
    concept:
      'Writing "set trips to 2" saves the number 2 under the name "trips". Then "repeat trips times:" uses that saved number!',
    goal: 'Switch to "Edit as text", add "set trips to 2" at the top, use "repeat trips times:", and press Run.',
    howTo: 'Press "Edit as text" above, or click the button below to see a clean variable example.',
    example:
      '# 1. Save a number in a variable\nset trips to 2\n# 2. Use the variable in your loop\nrepeat trips times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
  },
  conditions: {
    badge: 'CONCEPT 4 · CONDITIONS (IF / ELSE)',
    title: 'Conditions let a machine check the world and decide',
    concept:
      '"if hub is not full:" checks whether the Hub still has room before dropping cargo — so Cart-1 never crashes when storage fills up!',
    goal: 'Add an "if" check to Cart-1’s code (for example "if hub is not full:") and press Run.',
    howTo: 'Remember: always name what you check before "is" (like "hub is not full" or "cargo is empty"), and indent the lines under it.',
    example:
      'set trips to 3\nrepeat trips times:\n    if hub is full:\n        wait 2 seconds\n    else:\n        go to scrap pile\n        pick up materials\n        go to hub\n        drop all',
  },
  'func-define': {
    badge: 'CONCEPT 5 · FUNCTIONS (DEFINE vs CALL)',
    title: 'Write a recipe once, run it anytime by name',
    concept:
      'DEFINE ("function bring_scrap():") saves a group of steps under a name — it does NOT run yet! CALL ("bring_scrap()") actually runs those steps.',
    goal: 'Define "function bring_scrap():" with the 4 haul steps, then call "bring_scrap()" underneath and press Run.',
    howTo: 'Notice the two parts: 1) Define the function at the top, 2) Call it by writing its name with () at the bottom.',
    example:
      'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all\n\nbring_scrap()\nbring_scrap()',
  },
  'func-params': {
    badge: 'CONCEPT 6 · PARAMETERS (FUNCTION INPUTS)',
    title: 'Pass different Inputs into the same Function',
    concept:
      'Parameters inside (source, dest) are empty input slots — just like Inputs to a building! When you call haul("east scrap pile", "hub"), source becomes "east scrap pile" and dest becomes "hub".',
    goal: 'Write "function haul(source, dest):", use "go to source" and "go to dest", and call it with 2 different routes.',
    howTo: 'Watch the Watch panel below while running — you will see source and dest change live with each call!',
    example:
      'function haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\nhaul("scrap pile", "warehouse")\nhaul("east scrap pile", "hub")',
  },
  'func-return': {
    badge: 'CONCEPT 7 · RETURN (FUNCTION OUTPUT)',
    title: 'A Function can send an Output value back to you',
    concept:
      '"return" sends an Output back from a function (just like a building outputs Food or Repair Kits). Save it with "set target to pick_store()" and pass it into haul()!',
    goal: 'Write a function that uses "return" (like pick_store()), save its output in a variable, and pass it to haul().',
    howTo: 'Inputs (Parameters) → Process (Function Body) → Output (return) → Function Calling!',
    example:
      '# 1. Function that RETURNS an output\nfunction pick_store():\n    if hub is full:\n        return "warehouse"\n    else:\n        return "hub"\n\n# 2. Reusable haul function\nfunction haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\n# 3. Save output, then pass it as input!\nset target to pick_store()\nhaul("scrap pile", target)',
  },
  'use-lists': {
    badge: 'CONCEPT 8 · LISTS & FOR EACH',
    title: 'Store multiple places in one List and loop over them',
    concept:
      'A List ["a", "b"] holds several items in order. "for each pile in piles:" runs your steps once for every item in the list!',
    goal: 'Create a List of scrap piles and use "for each pile in piles:" on Cart-1, then press Run.',
    howTo: 'Put place names inside [ ... ] separated by commas, then loop with "for each <name> in <list>:".',
    example:
      'set piles to ["scrap pile", "east scrap pile"]\nfor each pile in piles:\n    go to pile\n    pick up materials\n    go to warehouse\n    drop all',
  },
  'use-try': {
    badge: 'CONCEPT 9 · ERROR HANDLING (TRY / ON ERROR)',
    title: 'Recover from problems automatically without stopping',
    concept:
      'Put your normal plan inside "try:". If any step fails (like a full Hub), the machine jumps straight to "on error:" instead of halting!',
    goal: 'Wrap a delivery in "try:" and add a backup store under "on error:", then press Run.',
    howTo: 'Notice "try:" and "on error:" sit at the same indent level, just like "if:" and "else:".',
    example:
      'try:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\non error:\n    go to warehouse\n    drop all',
  },
  'use-messages': {
    badge: 'CONCEPT 10 · EVENTS & MESSAGES',
    title: 'Coordinate machines over radio via the Comm Tower',
    concept:
      '"send" broadcasts a message to every machine in the valley. "when message ...:" listens for that signal and reacts automatically!',
    goal: 'Write a program using "send" or "when message" (requires a powered Comm Tower) and press Run.',
    howTo: 'Example: send "need food" broadcasts over the Comm Tower; another machine with when message "need food": reacts!',
    example:
      'send "need food"\n\nwhen message "need food":\n    go to supply cache\n    pick up food\n    go to hub\n    drop all',
  },
};

function explainRuntimeError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('full'))
    return 'Why: The Hub’s storage is full (60/60). Fix: Add "if hub is not full:" before "drop all", or build a Warehouse.';
  if (m.includes('empty') || m.includes('carrying') || m.includes('nothing'))
    return 'Why: Cart-1 tried to unload or pick up when nothing was there. Fix: Check the order (go to scrap pile → pick up → go to hub → drop all).';
  if (m.includes('place') || m.includes('where'))
    return 'Why: That place name was not found. Fix: Use an exact name like "scrap pile", "east scrap pile", or "hub".';
  return 'Tip: Check the highlighted red line above, fix it, then press Run again.';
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
  const commands = [
    'go to ',
    'pick up materials',
    'pick up food',
    'drop all',
    'wait 2 seconds',
    'say "Hello"',
  ];
  const keywords: string[] = [];
  if (world.library.has('loops')) keywords.push('repeat 4 times:');
  if (world.flags.has('used_loops')) keywords.push('repeat forever:', 'while ');
  if (world.library.has('variables')) keywords.push('set trips to 3');
  if (world.library.has('conditionals') || world.library.has('storage-full'))
    keywords.push('if ', 'else:', ' is full', ' is empty');
  if (world.library.has('functions')) keywords.push('function name():', 'function haul(source, dest):');
  if (world.library.has('return-values')) keywords.push('return ');
  return { commands, keywords, places: world.placeNames() };
}

export function Terminal({ world }: { world: GameWorld }) {
  const machineId = useGame((s) => s.terminalMachineId);
  const version = useGame((s) => s.version);
  const rewindIndex = useGame((s) => s.rewindIndex);
  const textPref = useGame((s) => s.codeTextMode);
  const machine = machineId ? world.machine(machineId) : undefined;
  const program = machine?.programId ? world.program(machine.programId) : undefined;
  const textUnlocked = world.flags.has('text_editing');
  // Cards are read from the source when the program opens or the mode changes.
  const cards = useMemo(
    () => (program && !program.readOnly ? sourceToCards(program.source) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [program?.id, textPref],
  );

  if (!machine) return null;
  const textMode = !program || program.readOnly || !cards || (textUnlocked && textPref);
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
    <aside className="terminal" aria-label={`${machine.name} code`}>
      <TerminalHeader world={world} machine={machine} program={program} />
      {program && !program.readOnly && (
        <LessonCoach
          world={world}
          program={program}
          textMode={textMode}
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
              key={`${program.id}-${program.source.length === 0 ? 'empty' : 'doc'}`}
              world={world}
              machine={machine}
              program={program}
              version={version}
              rewindIndex={rewindIndex}
            />
          ) : (
            <CardEditor key={program.id} world={world} machine={machine} program={program} initial={cards} />
          )}
          <Controls world={world} machine={machine} program={program} />
          {textMode && <Watch world={world} machine={machine} rewindIndex={rewindIndex} />}
        </>
      ) : (
        <div className="term-empty">
          <p>{machine.name} has no program yet.</p>
          <ProgramPicker world={world} machine={machine} />
        </div>
      )}
    </aside>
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
    useGame.setState({ terminalMachineId: null, rewindIndex: null, editorInsert: null });
    play('click');
  };
  return (
    <header className="term-head">
      <div className="term-title">
        <span className={`state-dot sd-${machine.state}`} />
        <div>
          <strong>{machine.name}</strong>
          <small>{STATE_LABEL[machine.state]}</small>
        </div>
      </div>
      {program && !program.readOnly && <ProgramPicker world={world} machine={machine} />}
      <button className="kit-sq kit-rust" onClick={close} aria-label="Close code panel" title="Close (Esc)">
        <Icon name="close" size={18} />
      </button>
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

function LessonCoach({
  world,
  program,
  textMode,
  onLoadExample,
}: {
  world: GameWorld;
  program: Program;
  textMode: boolean;
  onLoadExample: (code: string) => void;
}) {
  const director = useGame((s) => s.director);
  const [collapsed, setCollapsed] = useState(false);
  const view = director?.view(world);
  const activeObj = view?.objectives.find((o) => !o.done);
  const lesson = activeObj ? CODING_LESSONS[activeObj.id] : undefined;
  if (!lesson || program.readOnly) return null;

  return (
    <div className="term-coach">
      <div className="term-coach-head">
        <span className="guide-badge">{lesson.badge}</span>
        <strong>{lesson.title}</strong>
        <button
          className="term-coach-toggle"
          onClick={() => {
            setCollapsed((c) => !c);
            play('click');
          }}
        >
          {collapsed ? 'Show guide' : 'Hide'}
        </button>
      </div>
      {!collapsed && (
        <div className="term-coach-body">
          <p className="term-coach-concept">{lesson.concept}</p>
          <p className="term-coach-goal">
            <b>Goal:</b> {lesson.goal}
          </p>
          <p className="term-coach-how">{lesson.howTo}</p>
          {lesson.example && (
            <div className="term-coach-ex">
              <pre>{lesson.example}</pre>
              <button className="kit kit-amber kit-sm" onClick={() => onLoadExample(lesson.example!)}>
                {textMode ? 'Load example into editor' : 'Switch to code & load example'}
              </button>
            </div>
          )}
        </div>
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
  const [diagInfo, setDiagInfo] = useState<{ errors: number; warnings: number; firstError: Diagnostic | null }>({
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
        if (!program.readOnly) world.flags.add('typed_program');
        summarize(world.setProgramSource(program.id, doc));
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

  const snippets: Array<{ label: string; code: string }> = [
    { label: 'go to', code: 'go to scrap pile\n' },
    { label: 'pick up', code: 'pick up materials\n' },
    { label: 'drop all', code: 'drop all\n' },
  ];
  if (world.library.has('loops')) snippets.push({ label: 'repeat', code: 'repeat 3 times:\n    ' });
  if (world.library.has('variables')) snippets.push({ label: 'set var', code: 'set trips to 3\n' });
  if (world.library.has('conditionals') || world.library.has('storage-full'))
    snippets.push({ label: 'if', code: 'if hub is not full:\n    ' });
  if (world.library.has('functions'))
    snippets.push({ label: 'function', code: 'function haul(source, dest):\n    ' });
  if (world.library.has('return-values')) snippets.push({ label: 'return', code: 'return "warehouse"\n' });
  if (world.library.has('lists'))
    snippets.push({ label: 'for each', code: 'set piles to ["scrap pile", "east scrap pile"]\nfor each p in piles:\n    ' });
  if (world.library.has('errors')) snippets.push({ label: 'try / error', code: 'try:\n    \non error:\n    ' });
  if (world.library.has('messages')) snippets.push({ label: 'send msg', code: 'send "need food"\n' });

  return (
    <div className="term-code">
      {program.readOnly && (
        <div className="term-note term-legacy">
          <strong>Old MERIDIAN code</strong> · read only
        </div>
      )}
      {!program.readOnly && (
        <div className="term-snippets" aria-label="Quick code snippets">
          <span className="snip-label">Insert:</span>
          {snippets.map((s) => (
            <button key={s.label} className="snip-btn" onClick={() => insertSnippet(s.code)}>
              + {s.label}
            </button>
          ))}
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

function Controls({ world, machine, program }: { world: GameWorld; machine: Machine; program: Program }) {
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
        className="kit kit-teal run-btn"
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
