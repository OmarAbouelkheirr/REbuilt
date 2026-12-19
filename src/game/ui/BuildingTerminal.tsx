import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../script';
import { assistantEnabled } from '../assistant/assistantBridge';
import { play } from '../audio/sfx';
import { notifyProactiveRun } from '../assistant/proactiveHooks';
import { AssistantChatBody } from './AssistantPanel';
import { BUILDING_DEFS, type BuildingType } from '../sim/defs';
import type { Building } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { isSavedInVault, saveToVault, scheduleVaultAutoSave } from '../content/scriptVault';
import { closeTerminal, focusOn, openLibrary } from './actions';
import { describeBuilding } from './buildingInfo';
import { createRebootEditor, syncAssistantLineHighlight } from './editor/rebootEditor';
import { BUILDING_ICON } from './iconMaps';
import { Icon } from './Icons';
import { Toolbox } from './Toolbox';

interface BuildingLessonSpec {
  badge: string;
  quote: string;
  goal: string;
  why: string;
  docsPage: string;
  hints: string[];
}

const BUILDING_LESSONS: Partial<Record<BuildingType, BuildingLessonSpec>> = {
  workshop: {
    badge: 'BUILDING CODE · WORKSHOP',
    quote: 'I turn 2 Materials into 1 Repair Kit — but I only craft when your code orders me to.',
    goal: 'Write "craft repair kit" (or guard it with "if materials >= 4:") and press Run.',
    why: 'Input: 2 Materials + 15 kW + Engineer. Output: 1 Repair Kit (used to repair broken haulers like Cart-2). You can also route output to "warehouse" or "hub".',
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Tell the Workshop to craft a kit:  craft repair kit',
      '# Hint 2: Send finished kits to storage:  route output to warehouse',
      '# Hint 3: Optional safety check:  if materials >= 4:  (then indent "craft repair kit" 4 spaces)',
    ],
  },
  farm: {
    badge: 'BUILDING CODE · HYDRO FARM',
    quote: 'I grow Food from powered Water — tell me where to send my harvest.',
    goal: 'Route output to "warehouse" or "hub", or log batches with "say".',
    why: 'Input: Powered Water Pump + 15 kW + Farmer. Output: Food (kept in the Farm buffer from Chapter 5+ until workers or trucks haul it).',
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Route Food output to storage:  route output to warehouse',
      '# Hint 2: Grow a batch on demand:  grow food',
      '# Hint 3: Log to Console (K):  say "Harvest ready"',
    ],
  },
  lamp: {
    badge: 'BUILDING CODE · FLOODLIGHT',
    quote:
      'I draw 6 kW when ON and 0 kW when OFF. Switch me on at night to prevent the 50% darkness penalty!',
    goal: 'Use "if is_night:" to "turn on", and "else:" to "turn off" during the day.',
    why: 'Buildings working in the dark at night run at 50% speed. A Floodlight lights everything within 24m, and turning it off in daytime saves 6 kW.',
    docsPage: 'conditionals',
    hints: [
      '# Hint 1: Check for night:  if is_night:',
      '# Hint 2: Indent 4 spaces and write:  turn on',
      '# Hint 3: Add "else:" at 0 indent, then indent 4 spaces and write:  turn off',
    ],
  },
  water: {
    badge: 'BUILDING CODE · WATER PUMP',
    quote: 'I supply pressurized Water to settlers and Hydro Farms.',
    goal: 'Run "pump water" or log status updates with "say".',
    why: 'Input: 10 kW Power. Output: Pressurized Water required by every Hydro Farm.',
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Keep the pump active:  pump water',
      '# Hint 2: Log water status:  say "Water pressure nominal"',
    ],
  },
};

/** True when a line of the code (not a comment) says "craft". */
function asksToCraft(doc: string): boolean {
  return doc.split('\n').some((l) => !l.trim().startsWith('#') && /\bcraft\b/.test(l));
}

/** Unified code terminal for programmable buildings (Workshop, Hydro Farm, Floodlight, Water Pump). */
export function BuildingTerminal({ world }: { world: GameWorld }) {
  const buildingId = useGame((s) => s.terminalBuildingId);
  useGame((s) => s.version);
  const assistantLine = useGame((s) => s.assistantHighlightLine);
  const assistantOpen = useGame((s) => s.assistantOpen);
  const toolboxOpen = useGame((s) => s.toolboxOpen);
  const b = buildingId ? world.building(buildingId) : undefined;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [diag, setDiag] = useState<Diagnostic | null>(null);
  const [runMsg, setRunMsg] = useState<string | null>(null);
  const [doc, setDoc] = useState('');
  const [coachOpen, setCoachOpen] = useState(true);
  const [whyOpen, setWhyOpen] = useState(false);

  const initialSource = b ? (b.codeDraft ?? b.codeSource ?? world.defaultBuildingCode(b)) : '';

  useEffect(() => {
    if (!b || !host.current) return;
    const analyze = (src: string) => world.analyze(src, false);
    const v = createRebootEditor(host.current, {
      doc: initialSource,
      readOnly: false,
      onChange: (src) => {
        // A draft: the building only follows code after Run.
        b.codeDraft = src;
        setDoc(src);
        const errs = analyze(src).filter((d) => d.severity === 'error');
        setDiag(errs[0] ?? null);
        scheduleVaultAutoSave(
          `bld-${b.id}`,
          { id: `bld-${b.id}`, name: `${b.name} script`, source: src, scope: 'building', isTemplate: false },
          () => useGame.getState().bump(),
        );
      },
      analyze,
      completions: () => {
        if (b.type === 'lamp') {
          return {
            commands: ['turn on', 'turn off', 'say "Light toggled"'],
            keywords: ['if ', 'else:'],
            conditions: ['is_night:', 'is_day:'],
            places: [],
          };
        }
        const ownCmd =
          b.type === 'farm' ? 'grow food' : b.type === 'water' ? 'pump water' : 'craft repair kit';
        return {
          commands: [ownCmd, 'route output to warehouse', 'route output to hub', 'say "Status OK"'],
          keywords: ['if ', 'else:'],
          conditions: ['materials >= 2:', 'materials > 10:'],
          places: ['warehouse', 'hub'],
        };
      },
    });
    view.current = v;
    setDoc(initialSource);
    const errs = analyze(initialSource).filter((d) => d.severity === 'error');
    setDiag(errs[0] ?? null);
    setRunMsg(b.codeStatus ?? null);
    return () => {
      v.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.id, world, assistantOpen]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const mine = !!b && !!assistantLine && assistantLine.buildingId === b.id;
    if (!mine || !assistantLine) return syncAssistantLineHighlight(v, null, null);
    return syncAssistantLineHighlight(v, assistantLine.line, assistantLine.ts);
  }, [assistantLine, b, world]);

  if (!b) return null;
  const def = BUILDING_DEFS[b.type];
  const info = describeBuilding(world, b);
  const spec = BUILDING_LESSONS[b.type] ?? BUILDING_LESSONS.workshop!;

  const close = () => {
    closeTerminal();
    play('click');
  };

  const insertSnippet = (snippet: string) => {
    const v = view.current;
    if (!v) return;
    const sel = v.state.selection.main;
    v.dispatch({
      changes: { from: sel.from, to: sel.to, insert: snippet },
      selection: { anchor: sel.from + snippet.length },
    });
    v.focus();
    play('click');
  };

  /** Adds a line at the end of the code, on its own line. */
  const appendLine = (line: string) => {
    const v = view.current;
    if (!v) return;
    const text = v.state.doc.toString();
    const insert = (text.length > 0 && !text.endsWith('\n') ? '\n' : '') + line + '\n';
    v.dispatch({
      changes: { from: text.length, insert },
      selection: { anchor: text.length + insert.length },
    });
    v.focus();
    play('click');
  };

  const runCode = () => {
    const src = view.current?.state.doc.toString() ?? b.codeDraft ?? initialSource;
    const res = world.runBuildingCode(b.id, src);
    notifyProactiveRun(world, b.name, src, res.diagnostics);
    if (res.ok) b.codeDraft = undefined;
    setRunMsg(res.status);
    setDiag(res.diagnostics.find((d) => d.severity === 'error') ?? null);
    play(res.ok ? 'objective' : 'error');
    useGame.getState().bump();
  };

  const snippets =
    b.type === 'lamp'
      ? [
          { label: 'if is_night', code: 'if is_night:\n    ' },
          { label: 'turn on', code: 'turn on\n' },
          { label: 'else', code: 'else:\n    ' },
          { label: 'turn off', code: 'turn off\n' },
        ]
      : b.type === 'workshop'
        ? [
            { label: 'craft repair kit', code: 'craft repair kit\n' },
            { label: 'if materials >= 2', code: 'if materials >= 2:\n    ' },
            { label: 'route → warehouse', code: 'route output to warehouse\n' },
          ]
        : [
            {
              label: b.type === 'farm' ? 'grow food' : 'pump water',
              code: b.type === 'farm' ? 'grow food\n' : 'pump water\n',
            },
            { label: 'if stock', code: 'if materials >= 2:\n    ' },
            { label: 'route → warehouse', code: 'route output to warehouse\n' },
            { label: 'route → hub', code: 'route output to hub\n' },
          ];

  const unsent = (b.codeSource ?? world.defaultBuildingCode(b)) !== doc;
  const coach =
    b.type === 'workshop'
      ? workshopStep(world, b, doc, unsent)
      : b.type === 'lamp'
        ? lampStep(world, b, doc, unsent)
        : null;
  const bScriptName = `${b.name} script`;
  const saved = isSavedInVault(bScriptName, doc, 'building');
  const nextHintIdx = spec.hints.findIndex((h) => !doc.includes(h));
  const hintsUsed = nextHintIdx === -1 ? spec.hints.length : nextHintIdx;

  const saveNow = () => {
    saveToVault({ id: `bld-${b.id}`, name: bScriptName, source: doc, scope: 'building', isTemplate: false });
    useGame.getState().toast(`Saved "${bScriptName}" to Script Vault.`, 'good');
    useGame.getState().bump();
    play('click');
  };
  const saveAs = () => {
    const name = window.prompt('Save building script as:', `${b.name} custom`);
    if (!name || !name.trim()) return;
    saveToVault({ name: name.trim(), source: doc, scope: 'building', isTemplate: false });
    useGame.getState().toast(`Saved "${name.trim()}" to Script Vault.`, 'good');
    useGame.getState().bump();
    play('click');
  };

  const c2 = world.machines.find((m) => m.name === 'Cart-2');
  const kits = world.totalStock('repairKits');
  const quoteText =
    b.type === 'workshop' && c2 && c2.state === 'broken' && c2.repairKits > 0
      ? kits >= c2.repairKits
        ? `Repair Kit ready (${kits}/${c2.repairKits})! Send the Hero to repair Cart-2.`
        : `Cart-2 is broken (needs ${c2.repairKits} Repair Kit, you have ${kits}). ${spec.quote}`
      : info.why
        ? info.why.fix
        : spec.quote;

  const showHubTab = assistantEnabled();

  return (
    <>
      {toolboxOpen && !assistantOpen && <Toolbox world={world} context="building" onInsert={insertSnippet} />}
      <aside className="terminal" aria-label={`${def.label} code`}>
        <div className="term-head">
          <div className="term-head-top">
            <span className="term-title">
              <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={24} />
              <div>
                <strong>{def.label}</strong>
                <small>Building code · {info.statusLabel}</small>
              </div>
            </span>
            <button className="kit-sq kit-rust" onClick={close} aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="term-head-tools">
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
        </div>

        {showHubTab && (
          <div className="mode-tabs" role="tablist" aria-label="IDE view">
            <button
              type="button"
              role="tab"
              aria-selected={!assistantOpen}
              className={!assistantOpen ? 'on' : ''}
              onClick={() => {
                useGame.setState({ assistantOpen: false });
                play('click');
              }}
            >
              <Icon name="text" size={18} /> Code
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={assistantOpen}
              className={assistantOpen ? 'on' : ''}
              onClick={() => {
                useGame.setState({ assistantOpen: true });
                play('click');
              }}
            >
              <Icon name="hub" size={18} /> Ask HUB
            </button>
          </div>
        )}

        {assistantOpen && showHubTab ? (
          <AssistantChatBody world={world} embedded />
        ) : (
          <>
        {/* Unified Coach Card — exact same clean layout as Machine Terminal */}
        <div className={`term-coach ${!coachOpen ? 'is-collapsed' : ''}`} aria-live="polite">
          <div className="coach-head-row">
            <small className="coach-badge">{spec.badge}</small>
            <button
              type="button"
              className="coach-collapse-btn"
              onClick={() => setCoachOpen((o) => !o)}
              aria-expanded={coachOpen}
            >
              {coachOpen ? 'Hide tip ▴' : 'Show tip ▾'}
            </button>
          </div>
          {coachOpen && (
            <>
              <div className="coach-quote">
                <span className="coach-avatar">
                  <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={24} />
                </span>
                <p>
                  <b>{def.label}:</b> “{quoteText}”
                </p>
              </div>
              <div className="coach-line">
                <p>{coach ? coach.text : spec.goal}</p>
                <button
                  type="button"
                  className={`coach-why ${whyOpen ? 'on' : ''}`}
                  onClick={() => {
                    setWhyOpen((o) => !o);
                    play('click');
                  }}
                  aria-expanded={whyOpen}
                >
                  Why?
                </button>
              </div>
              {whyOpen && (
                <div className="coach-why-text">
                  <p>{spec.why}</p>
                </div>
              )}
              <div className="term-coach-ex coach-actions-row">
                <button
                  type="button"
                  className="coach-docs-btn"
                  onClick={() => {
                    openLibrary(spec.docsPage, true);
                    play('click');
                  }}
                >
                  <Icon name="library" size={16} />
                  <span>Docs &amp; Examples</span>
                </button>
                <button
                  type="button"
                  className="coach-hint-btn"
                  disabled={nextHintIdx === -1}
                  onClick={() => {
                    if (nextHintIdx !== -1) appendLine(spec.hints[nextHintIdx]);
                  }}
                  title={
                    nextHintIdx === -1
                      ? 'All hints added to your code'
                      : 'Insert a helpful # comment hint into your code'
                  }
                >
                  <Icon name="hint" size={16} />
                  <span>
                    {nextHintIdx === -1
                      ? `All hints added (${spec.hints.length}/${spec.hints.length})`
                      : hintsUsed === 0
                        ? 'Hint'
                        : `Next Hint (${hintsUsed}/${spec.hints.length})`}
                  </span>
                </button>
                {coach?.kind === 'repair' && c2 && (
                  <button
                    type="button"
                    className="kit kit-amber kit-sm bt-pulse"
                    onClick={() => {
                      useGame.setState({
                        terminalBuildingId: null,
                        selection: { kind: 'machine', id: c2.id },
                      });
                      focusOn(world, { kind: 'machine', id: c2.id });
                      world.heroInteract({ kind: 'machine', id: c2.id });
                      play('order');
                    }}
                  >
                    <Icon name="repairKits" size={16} /> Repair Cart-2
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="term-snippets">
          <span className="snip-label">Insert:</span>
          {snippets.map((s) => (
            <button key={s.label} className="snip-btn" onClick={() => insertSnippet(s.code)}>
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

        <div className="term-code">
          <div className="term-editor" ref={host} />
          <div className="term-status">
            {diag ? (
              <div className="term-err-box">
                <strong>
                  Syntax error on line {diag.line}: {diag.message}
                </strong>
              </div>
            ) : unsent ? (
              <span className="ts-ok">Not running yet: press Run.</span>
            ) : runMsg ? (
              <span className="ts-ok">{runMsg}</span>
            ) : (
              <span className="ts-ok">Ready to run.</span>
            )}
          </div>
        </div>

        <div className="term-controls">
          <button className={`kit kit-teal ${coach?.kind === 'run' ? 'bt-pulse' : ''}`} onClick={runCode}>
            ▶ Run
          </button>
          <button
            className="kit kit-cream"
            onClick={() => {
              const defCode = world.defaultBuildingCode(b);
              const v = view.current;
              if (v) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: defCode } });
              play('click');
            }}
          >
            Reset
          </button>
        </div>
          </>
        )}
      </aside>
    </>
  );
}

interface WorkshopStep {
  kind: 'add' | 'run' | 'repair' | 'wait' | 'done';
  tone: 'go' | 'warn' | 'ok';
  text: string;
}

/** Code lines that are not comments. */
function codeLines(doc: string): string[] {
  return doc.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
}

/** The one thing to do next in the Floodlight: write the night rule, then Run it. */
function lampStep(world: GameWorld, b: Building, doc: string, unsent: boolean): WorkshopStep {
  const lines = codeLines(doc).join('\n');
  const hasIf = /\bis[_ ](night|day)\b/.test(lines);
  const on = /\bturn on\b/.test(lines);
  const off = /\bturn off\b/.test(lines);
  if (!hasIf)
    return {
      kind: 'add',
      tone: 'go',
      text: 'Step 1: press "+ if is_night" (the light should only be ON when it is dark).',
    };
  if (!on) return { kind: 'add', tone: 'go', text: 'Step 2: under the "if", press "+ turn on".' };
  if (!off)
    return {
      kind: 'add',
      tone: 'go',
      text: 'Step 3: press "+ else", then "+ turn off" (daytime: save 6 kW).',
    };
  if (unsent) return { kind: 'run', tone: 'go', text: 'Rule written! Press ▶ Run so the light follows it.' };
  return {
    kind: 'done',
    tone: 'ok',
    text: `✓ The light switches itself. Now: ${b.switchedOff ? 'OFF · 0 kW' : 'ON · 6 kW'} (${world.clockHours < 6 || world.clockHours >= 18 ? 'night' : 'day'}).`,
  };
}

/** The one thing to do next in the Workshop, from what the code and the camp look like now. */
function workshopStep(world: GameWorld, b: Building, doc: string, unsent: boolean): WorkshopStep {
  const c2 = world.machines.find((m) => m.name === 'Cart-2');
  const c2Broken = c2?.state === 'broken' && c2.repairKits > 0;
  const kits = world.totalStock('repairKits');
  if (c2Broken && c2 && kits >= c2.repairKits)
    return { kind: 'repair', tone: 'ok', text: '✓ Kit made! Click Repair Cart-2 to send the Hero.' };
  if (!asksToCraft(doc))
    return {
      kind: 'add',
      tone: 'go',
      text: 'Write "craft repair kit" in the editor below, then press ▶ Run.',
    };
  if (unsent) return { kind: 'run', tone: 'go', text: 'Order written! Press ▶ Run below to activate it.' };
  if (world.totalStock('materials') < 2)
    return {
      kind: 'wait',
      tone: 'warn',
      text: 'Order active, but Workshop needs 2 Materials. Haul some scrap.',
    };
  if (!world.workshopHasOrder(b))
    return { kind: 'wait', tone: 'warn', text: 'Your "if" condition is false right now, so it is waiting.' };
  return { kind: 'done', tone: 'ok', text: '✓ Order running. Workers keep making Repair Kits.' };
}
