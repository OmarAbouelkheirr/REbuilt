import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../script';
import { play } from '../audio/sfx';
import { BUILDING_DEFS } from '../sim/defs';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { createRebootEditor } from './editor/rebootEditor';
import { BUILDING_ICON } from './iconMaps';
import { Icon } from './Icons';
import { Toolbox } from './Toolbox';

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

  const initialSource = b ? (b.codeSource ?? world.defaultBuildingCode(b)) : '';

  useEffect(() => {
    if (!b || !host.current) return;
    const analyze = (doc: string) => world.analyze(doc, false);
    const v = createRebootEditor(host.current, {
      doc: initialSource,
      readOnly: false,
      onChange: (doc) => {
        b.codeSource = doc;
        const errs = analyze(doc).filter((d) => d.severity === 'error');
        setDiag(errs[0] ?? null);
      },
      analyze,
      completions: () => {
        const ownCmd =
          b.type === 'farm' ? 'grow food' : b.type === 'water' ? 'pump water' : 'craft repair kit';
        return {
          commands: [ownCmd, 'route output to warehouse', 'route output to hub'],
          keywords: ['if ', 'else:'],
          conditions: ['materials >= 2:', 'materials > 10:'],
          places: ['warehouse', 'hub'],
        };
      },
    });
    view.current = v;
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

  const close = () => {
    useGame.setState({ terminalBuildingId: null });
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

  const runCode = () => {
    const doc = view.current?.state.doc.toString() ?? b.codeSource ?? initialSource;
    const res = world.runBuildingCode(b.id, doc);
    setRunMsg(res.status);
    setDiag(res.diagnostics.find((d) => d.severity === 'error') ?? null);
    play(res.ok ? 'objective' : 'error');
    useGame.getState().bump();
  };

  const snippets = [
    { label: 'if stock', code: 'if materials >= 2:\n    ' },
    {
      label: b.type === 'farm' ? 'grow food' : b.type === 'water' ? 'pump water' : 'craft kit',
      code: b.type === 'farm' ? 'grow food\n' : b.type === 'water' ? 'pump water\n' : 'craft repair kit\n',
    },
    { label: 'route → warehouse', code: 'route output to warehouse\n' },
    { label: 'route → hub', code: 'route output to hub\n' },
  ];

  return (
    <>
      {toolboxOpen && <Toolbox world={world} context="building" onInsert={insertSnippet} />}
      <aside className="terminal" aria-label={`${def.label} code`}>
        <div className="term-head">
          <span className="term-title">
            <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={24} />
            <div>
              <strong>{def.label}</strong>
              <small>Building code · Output → {b.outputTarget ?? def.io.routeTo}</small>
            </div>
          </span>
          <button className="kit-sq kit-rust" onClick={close} aria-label="Close">
            ×
          </button>
        </div>

        {/* Visual Input -> Process -> Output -> Route banner (bridges real buildings to Functions!) */}
        <div className="term-coach">
          <div className="term-coach-head">
            <span className="guide-badge">INPUT → OUTPUT</span>
            <strong>A building works just like a Function!</strong>
          </div>
          <div className="term-coach-body">
            <div className="io-grid">
              <span>
                <b>Inputs:</b> {def.io.inputs}
              </span>
              <span>
                <b>Process:</b> {def.io.process}
              </span>
              <span>
                <b>Outputs:</b> {def.io.outputs}
              </span>
              <span>
                <b>Routes to:</b> {b.outputTarget ?? def.io.routeTo}
              </span>
            </div>
            <p className="term-coach-how">
              Control when this building produces and where it sends its output, then press{' '}
              <b>Run Building Code</b>.
            </p>
          </div>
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
            ) : runMsg ? (
              <span className="ts-ok">{runMsg}</span>
            ) : (
              <span className="ts-ok">Ready to run.</span>
            )}
          </div>
        </div>

        <div className="term-controls">
          <button className="kit kit-teal" onClick={runCode}>
            ▶ Run Building Code
          </button>
          <button
            className="kit kit-cream"
            onClick={() => {
              const defCode = world.defaultBuildingCode(b);
              const v = view.current;
              if (v) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: defCode } });
              b.codeSource = defCode;
              play('click');
            }}
          >
            Reset example
          </button>
        </div>
      </aside>
    </>
  );
}
