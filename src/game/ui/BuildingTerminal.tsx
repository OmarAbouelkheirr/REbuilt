import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../script';
import { play } from '../audio/sfx';
import { BUILDING_DEFS } from '../sim/defs';
import type { Building } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { isSavedInVault, saveToVault, scheduleVaultAutoSave } from '../content/scriptVault';
import { closeTerminal, focusOn } from './actions';
import { describeBuilding } from './buildingInfo';
import { createRebootEditor } from './editor/rebootEditor';
import { BUILDING_ICON } from './iconMaps';
import { Icon } from './Icons';
import { RecipeStrip } from './RecipeStrip';
import { Toolbox } from './Toolbox';

/** True when a line of the code (not a comment) says "craft". */
function asksToCraft(doc: string): boolean {
  return doc.split('\n').some((l) => !l.trim().startsWith('#') && /\bcraft\b/.test(l));
}

/** Code terminal for programmable functional buildings (Workshop, Hydro Farm, Water Pump). */
export function BuildingTerminal({ world }: { world: GameWorld }) {
  const buildingId = useGame((s) => s.terminalBuildingId);
  useGame((s) => s.version);
  const toolboxOpen = useGame((s) => s.toolboxOpen);
  const b = buildingId ? world.building(buildingId) : undefined;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [diag, setDiag] = useState<Diagnostic | null>(null);
  const [runMsg, setRunMsg] = useState<string | null>(null);
  const [doc, setDoc] = useState('');
  const [coachOpen, setCoachOpen] = useState(true);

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
  }, [b?.id, world]);

  if (!b) return null;
  const def = BUILDING_DEFS[b.type];
  const info = describeBuilding(world, b);
  const missing = info.needs.flatMap((n) => (!n.ok && n.recipe ? [n.recipe] : []));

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
    v.dispatch({ changes: { from: text.length, insert }, selection: { anchor: text.length + insert.length } });
    v.focus();
    play('click');
  };

  const runCode = () => {
    const src = view.current?.state.doc.toString() ?? b.codeDraft ?? initialSource;
    const res = world.runBuildingCode(b.id, src);
    if (res.ok) b.codeDraft = undefined;
    setRunMsg(res.status);
    setDiag(res.diagnostics.find((d) => d.severity === 'error') ?? null);
    play(res.ok ? 'objective' : 'error');
    useGame.getState().bump();
  };

  const snippets =
    b.type === 'workshop'
      ? [
          { label: 'craft repair kit', code: 'craft repair kit\n' },
          { label: 'if materials >= 2', code: 'if materials >= 2:\n    ' },
          { label: 'route → warehouse', code: 'route output to warehouse\n' },
        ]
      : [
          { label: b.type === 'farm' ? 'grow food' : 'pump water', code: b.type === 'farm' ? 'grow food\n' : 'pump water\n' },
          { label: 'if stock', code: 'if materials >= 2:\n    ' },
          { label: 'route → warehouse', code: 'route output to warehouse\n' },
          { label: 'route → hub', code: 'route output to hub\n' },
        ];

  const unsent = (b.codeSource ?? world.defaultBuildingCode(b)) !== doc;
  const coach = b.type === 'workshop' ? workshopStep(world, b, doc, unsent) : null;
  const bScriptName = `${b.name} script`;
  const saved = isSavedInVault(bScriptName, doc, 'building');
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

  return (
    <>
      {toolboxOpen && <Toolbox world={world} context="building" onInsert={insertSnippet} />}
      <aside className="terminal" aria-label={`${def.label} code`}>
        <div className="term-head">
          <div className="term-head-top">
            <span className="term-title">
              <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={24} />
              <div>
                <strong>{def.label}</strong>
                <small>Building code</small>
              </div>
            </span>
            <button className="kit-sq kit-rust" onClick={close} aria-label="Close">
              ×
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

        <div className="bt-top">
          <div className="coach-head-row">
            <RecipeStrip type={b.type} missing={missing} />
            <button
              type="button"
              className="coach-collapse-btn"
              onClick={() => setCoachOpen((o) => !o)}
              aria-expanded={coachOpen}
            >
              {coachOpen ? 'Hide tip ▴' : 'Show tip ▾'}
            </button>
          </div>
          {coachOpen && b.type === 'workshop' && <WorkshopProblem world={world} />}
          {coachOpen && (coach ? (
            <div className={`bt-step is-${coach.tone}`}>
              <span className="bt-step-text">{coach.text}</span>
              {coach.kind === 'add' && (
                <button className="kit kit-amber bt-pulse" onClick={() => appendLine('craft repair kit')}>
                  + craft repair kit
                </button>
              )}
              {coach.kind === 'repair' && (
                <button
                  className="kit kit-amber bt-pulse"
                  onClick={() => {
                    const c2 = world.machines.find((m) => m.name === 'Cart-2');
                    if (!c2) return;
                    useGame.setState({ terminalBuildingId: null, selection: { kind: 'machine', id: c2.id } });
                    focusOn(world, { kind: 'machine', id: c2.id });
                    world.heroInteract({ kind: 'machine', id: c2.id });
                    play('order');
                  }}
                >
                  <Icon name="repairKits" size={18} /> Repair Cart-2
                </button>
              )}
            </div>
          ) : (
            info.why && (
              <div className="bt-step is-warn">
                <span className="bt-step-text">{info.why.fix}</span>
              </div>
            )
          ))}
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
      </aside>
    </>
  );
}

/** Cart-2 is broken and needs a kit: the reason the Workshop exists, shown as one picture row. */
function WorkshopProblem({ world }: { world: GameWorld }) {
  const c2 = world.machines.find((m) => m.name === 'Cart-2');
  const kits = world.totalStock('repairKits');
  if (!c2 || c2.state !== 'broken' || c2.repairKits <= 0) return null;
  return (
    <div className="bt-problem" aria-label="Problem">
      <span className="bt-prob-tag">Problem</span>
      <span className="bt-prob-item is-off">
        <Icon name="hauler" size={22} /> Cart-2 broken
      </span>
      <span className="bt-prob-sep">needs</span>
      <span className="bt-prob-item">
        <Icon name="repairKits" size={22} /> <b>{c2.repairKits}</b>
      </span>
      <span className="bt-prob-sep">you have</span>
      <span className={`bt-prob-item ${kits >= c2.repairKits ? 'is-ok' : 'is-off'}`}>
        <Icon name="repairKits" size={22} /> <b>{kits}</b>
      </span>
    </div>
  );
}

interface WorkshopStep {
  kind: 'add' | 'run' | 'repair' | 'wait' | 'done';
  tone: 'go' | 'warn' | 'ok';
  text: string;
}

/** The one thing to do next in the Workshop, from what the code and the camp look like now. */
function workshopStep(world: GameWorld, b: Building, doc: string, unsent: boolean): WorkshopStep {
  const c2 = world.machines.find((m) => m.name === 'Cart-2');
  const c2Broken = c2?.state === 'broken' && c2.repairKits > 0;
  const kits = world.totalStock('repairKits');
  if (c2Broken && c2 && kits >= c2.repairKits)
    return { kind: 'repair', tone: 'ok', text: '✓ Kit made. Use it:' };
  if (!asksToCraft(doc))
    return { kind: 'add', tone: 'go', text: 'It makes nothing without an order. Add one:' };
  if (unsent) return { kind: 'run', tone: 'go', text: 'Order written. Press ▶ Run to send it.' };
  if (world.totalStock('materials') < 2)
    return { kind: 'wait', tone: 'warn', text: 'Order sent, but it needs 2 Materials. Haul some scrap.' };
  if (!world.workshopHasOrder(b))
    return { kind: 'wait', tone: 'warn', text: 'Your "if" says no right now, so it waits.' };
  return { kind: 'done', tone: 'ok', text: '✓ Order running. Workers keep making kits.' };
}
