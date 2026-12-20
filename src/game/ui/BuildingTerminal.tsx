import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../script';
import { visibleBuildingEditor } from '../assistant/summarize';
import { assistantEnabled } from '../assistant/assistantBridge';
import { play } from '../audio/sfx';
import { notifyProactiveRun } from '../assistant/proactiveHooks';
import { AssistantChatBody } from './AssistantPanel';
import { BUILDING_DEFS, type BuildingType } from '../sim/defs';
import { gradeLampProgram, gradeWorkshopProgram, type BuildingGradeResult } from '../sim/buildingEval';
import {
  composeBlocksToSource,
  getActiveOrderForBuilding,
  getWorkOrderFallbackText,
  resolveBuildingDifficulty,
  type WorkOrderBlock,
} from '../content/workOrders';
import type { Building } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import {
  isSavedInVault,
  loadVault,
  saveToVault,
  scheduleVaultAutoSave,
} from '../content/scriptVault';
import { closeTerminal, focusOn, openLibrary } from './actions';
import { BuildingIntroCard } from './BuildingIntroCard';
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
    goal: 'Write "craft repair kit" (or guard it with "if materials > 10:") and press Run.',
    why: 'Input: 2 Materials + 15 kW + Engineer. Output: 1 Repair Kit (used to repair broken haulers like Cart-2). You can also route output to "warehouse" or "hub".',
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Tell the Workshop to craft a kit:  craft repair kit',
      '# Hint 2: Send finished kits to storage:  route output to warehouse',
      '# Hint 3: Optional safety check:  if materials > 10:  (then indent "craft repair kit" 4 spaces)',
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
  warehouse: {
    badge: 'BUILDING CODE · WAREHOUSE',
    quote: 'I store extra camp stock and can broadcast alerts to your machines.',
    goal: 'Use "send" to alert haulers or "say" to log storage status.',
    why: 'Input: Stored Materials & Food. Output: Signals like send "low" so carts can respond automatically.',
    docsPage: 'messages',
    hints: [
      '# Hint 1: Send a signal message:  send "low"',
      '# Hint 2: Log stock status to Console (K):  say "Warehouse ready"',
    ],
  },
  solar: {
    badge: 'BUILDING CODE · SOLAR ARRAY',
    quote: 'I generate clean daytime power for the camp grid.',
    goal: 'Control power output with "turn on" / "turn off" or log with "say".',
    why: 'Produces +20 kW during daylight to keep camp machines and buildings running smoothly.',
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Keep the array online:  turn on',
      '# Hint 2: Log power status:  say "Solar online"',
    ],
  },
  substation: {
    badge: 'BUILDING CODE · BATTERY BANK',
    quote: 'I store surplus daytime energy to power the camp through the night.',
    goal: 'Control power routing with "turn on" / "turn off" or check "battery_percent".',
    why: 'Stores energy during peak solar output and discharges at night when power demand exceeds supply.',
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Check charge:  if battery_percent >= 20:',
      '# Hint 2: Indent 4 spaces and write:  turn on',
    ],
  },
  generator: {
    badge: 'BUILDING CODE · GENERATOR',
    quote: 'I power the camp grid with 60 kW of steady electricity.',
    goal: 'Log generator status with "say" or follow any active camp request.',
    why: 'The main camp generator supplies base power to the Hub, lights, pumps, and workshops.',
    docsPage: 'building-code',
    hints: ['# Hint 1: Log power status:  say "Generator steady at 60 kW"'],
  },
};

function getLessonForBuilding(type: BuildingType): BuildingLessonSpec {
  const existing = BUILDING_LESSONS[type];
  if (existing) return existing;
  const def = BUILDING_DEFS[type];
  return {
    badge: `BUILDING CODE · ${def.label.toUpperCase()}`,
    quote: `Configure ${def.label} behavior with short REBOOT Script commands.`,
    goal: `Write commands supported by ${def.label} and press Run.`,
    why: `Inputs: ${def.io.inputs}. Outputs: ${def.io.outputs}.`,
    docsPage: 'building-code',
    hints: [`# Hint 1: Log status to Console (K):  say "${def.label} ready"`],
  };
}

function getCompletionsForBuilding(type: BuildingType) {
  if (type === 'lamp' || type === 'solar' || type === 'substation') {
    return {
      commands: ['turn on', 'turn off', `say "${BUILDING_DEFS[type].label} updated"`],
      keywords: ['if ', 'else:'],
      conditions: ['is_night:', 'is_day:', 'battery_percent >= 20:'],
      places: [],
    };
  }
  if (type === 'warehouse') {
    return {
      commands: ['send "low"', 'say "Warehouse stock check"'],
      keywords: ['if ', 'else:'],
      conditions: ['materials < 10:', 'supplies < 10:'],
      places: [],
    };
  }
  if (type === 'workshop') {
    return {
      commands: ['craft repair kit', 'route output to warehouse', 'route output to hub', 'say "Kit ready"'],
      keywords: ['if ', 'else:'],
      conditions: ['materials > 10:', 'kits < 4:'],
      places: ['warehouse', 'hub'],
    };
  }
  if (type === 'farm') {
    return {
      commands: ['grow food', 'route output to warehouse', 'route output to hub', 'say "Harvest ready"'],
      keywords: ['if ', 'else:'],
      conditions: ['supplies < 10:', 'materials >= 2:'],
      places: ['warehouse', 'hub'],
    };
  }
  if (type === 'water') {
    return {
      commands: ['pump water', 'route output to warehouse', 'route output to hub', 'say "Pump nominal"'],
      keywords: ['if ', 'else:'],
      conditions: ['is_day:', 'battery_percent >= 20:'],
      places: ['warehouse', 'hub'],
    };
  }
  return {
    commands: [`say "${BUILDING_DEFS[type].label} OK"`],
    keywords: ['if ', 'else:'],
    conditions: ['is_day:', 'is_night:'],
    places: [],
  };
}

function getSnippetsForBuilding(type: BuildingType): Array<{ label: string; code: string }> {
  if (type === 'lamp' || type === 'solar' || type === 'substation') {
    return [
      { label: 'if is_night', code: 'if is_night:\n    ' },
      { label: 'if is_day', code: 'if is_day:\n    ' },
      { label: 'battery_percent >= 20', code: 'battery_percent >= 20' },
      { label: 'turn on', code: 'turn on\n' },
      { label: 'else', code: 'else:\n    ' },
      { label: 'turn off', code: 'turn off\n' },
    ];
  }
  if (type === 'workshop') {
    return [
      { label: 'craft repair kit', code: 'craft repair kit\n' },
      { label: 'if materials > 10', code: 'if materials > 10:\n    ' },
      { label: 'and kits < 4', code: ' and kits < 4' },
      { label: 'route → warehouse', code: 'route output to warehouse\n' },
    ];
  }
  if (type === 'farm') {
    return [
      { label: 'grow food', code: 'grow food\n' },
      { label: 'if supplies < 10', code: 'if supplies < 10:\n    ' },
      { label: 'route → warehouse', code: 'route output to warehouse\n' },
      { label: 'route → hub', code: 'route output to hub\n' },
    ];
  }
  if (type === 'water') {
    return [
      { label: 'pump water', code: 'pump water\n' },
      { label: 'if is_day', code: 'if is_day:\n    ' },
      { label: 'say "Pump OK"', code: 'say "Pump OK"\n' },
    ];
  }
  if (type === 'warehouse') {
    return [
      { label: 'send "low"', code: 'send "low"\n' },
      { label: 'say "Stock check"', code: 'say "Stock check"\n' },
    ];
  }
  return [{ label: 'say "Status OK"', code: `say "${BUILDING_DEFS[type].label} OK"\n` }];
}

/** True when a line of the code (not a comment) says "craft". */
function asksToCraft(doc: string): boolean {
  return doc.split('\n').some((l) => !l.trim().startsWith('#') && /\bcraft\b/.test(l));
}

/** Unified code terminal for programmable buildings (Workshop, Hydro Farm, Floodlight, Water Pump, Warehouse). */
export function BuildingTerminal({ world }: { world: GameWorld }) {
  const buildingId = useGame((s) => s.terminalBuildingId);
  useGame((s) => s.version);
  const assistantLine = useGame((s) => s.assistantHighlightLine);
  const assistantOpen = useGame((s) => s.assistantOpen);
  const toolboxOpen = useGame((s) => s.toolboxOpen);
  const profile = useGame((s) => s.profile);
  const b = buildingId ? world.building(buildingId) : undefined;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [diag, setDiag] = useState<Diagnostic | null>(null);
  const [runMsg, setRunMsg] = useState<string | null>(null);
  const [doc, setDoc] = useState('');
  const [coachOpen, setCoachOpen] = useState(true);
  const [whyOpen, setWhyOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');

  const director = world.director as { s?: { learningPath?: import('../learningPath').LearningPath } } | null;
  const difficulty = resolveBuildingDifficulty(profile, director?.s?.learningPath);
  const orderTpl = b ? getActiveOrderForBuilding(world.workOrders, b.type) : undefined;
  const locale = world.voiceContext.locale ?? 'en';
  const [editorMode, setEditorMode] = useState<'cards' | 'code'>(difficulty === 'coder' ? 'code' : 'cards');
  const [sensorId, setSensorId] = useState<string | null>(null);
  const [thenActionId, setThenActionId] = useState<string | null>(null);
  const [elseActionId, setElseActionId] = useState<string | null>(null);
  const [threshold, setThreshold] = useState<number>(20);

  const initialSource = b ? (b.codeDraft ?? b.codeSource ?? world.defaultBuildingCode(b)) : '';

  // Reset the composer when the building, order or difficulty changes (render-time reset, no effect).
  const resetKey = `${b?.id ?? ''}|${orderTpl?.id ?? ''}|${difficulty}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setEditorMode(difficulty === 'coder' ? 'code' : 'cards');
    setSensorId(null);
    setThenActionId(null);
    setElseActionId(null);
    const firstThresh = orderTpl?.blocks.find((bl) => bl.thresholdOptions?.length)?.thresholdOptions?.[0];
    setThreshold(firstThresh ?? (b?.type === 'workshop' ? 10 : 20));
  }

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
      completions: () => getCompletionsForBuilding(b.type),
    });
    view.current = v;
    setDoc(initialSource);
    const errs = analyze(initialSource).filter((d) => d.severity === 'error');
    setDiag(errs[0] ?? null);
    setRunMsg(b.codeStatus ?? null);
    world.voiceContext = { ...world.voiceContext, editorOpen: true };
    return () => {
      world.voiceContext = { ...world.voiceContext, editorOpen: false };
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

  const canUseCards = Boolean(orderTpl && orderTpl.blocks.length > 0 && difficulty !== 'coder');
  useEffect(() => {
    if (!b) return;
    visibleBuildingEditor.set(world, { id: b.id, mode: canUseCards && editorMode === 'cards' ? 'Cards' : 'Code' });
    return () => { visibleBuildingEditor.delete(world); };
  }, [world, b, canUseCards, editorMode]);

  if (!b) return null;
  const def = BUILDING_DEFS[b.type];
  const info = describeBuilding(world, b);
  const spec = getLessonForBuilding(b.type);

  const syncSourceToEditor = (src: string) => {
    b.codeDraft = src;
    setDoc(src);
    const v = view.current;
    if (v && v.state.doc.toString() !== src) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: src } });
    }
    const errs = world.analyze(src, false).filter((d) => d.severity === 'error');
    setDiag(errs[0] ?? null);
  };

  const applyBlocks = (
    nextSensorId: string | null,
    nextThenId: string | null,
    nextElseId: string | null,
    nextThresh: number,
  ) => {
    if (!orderTpl) return;
    const s = orderTpl.blocks.find((x) => x.id === nextSensorId);
    const t = orderTpl.blocks.find((x) => x.id === nextThenId);
    const e = orderTpl.blocks.find((x) => x.id === nextElseId);
    if (s && t) {
      const code = composeBlocksToSource(b.type, s.code, t.code, e?.code, nextThresh);
      syncSourceToEditor(code);
    }
  };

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
    const src =
      editorMode === 'cards' ? doc : (view.current?.state.doc.toString() ?? b.codeDraft ?? initialSource);
    const res = world.runBuildingCode(b.id, src);
    notifyProactiveRun(world, b.name, src, res.diagnostics);
    setRunMsg(res.status);
    setDiag(res.diagnostics.find((d) => d.severity === 'error') ?? null);
    play(res.ok ? 'objective' : 'error');
    useGame.getState().bump();
  };

  const snippets = getSnippetsForBuilding(b.type);

  const unsent = (b.codeSource ?? world.defaultBuildingCode(b)) !== doc;
  const gradeResult: BuildingGradeResult | null = orderTpl
    ? orderTpl.grade(doc, difficulty)
    : b.type === 'lamp'
      ? gradeLampProgram(doc, { includeExpert: difficulty === 'coder' })
      : b.type === 'workshop'
        ? gradeWorkshopProgram(doc, { includeExpert: difficulty === 'coder' })
        : null;

  const coach =
    b.type === 'workshop'
      ? workshopStep(world, b, doc, unsent)
      : b.type === 'lamp'
        ? lampStep(world, b, doc, unsent, gradeResult)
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
  const openSaveAs = () => {
    setSaveAsName(`${b.name} custom`);
    setSaveAsOpen(true);
    play('click');
  };
  const commitSaveAs = () => {
    const trimmed = saveAsName.trim();
    if (!trimmed) return;
    saveToVault({ name: trimmed, source: doc, scope: 'building', isTemplate: false });
    useGame.getState().toast(`Saved "${trimmed}" to Script Vault.`, 'good');
    setSaveAsOpen(false);
    useGame.getState().bump();
    play('click');
  };

  // Reusable programs from other buildings of the same type or saved building vault scripts.
  const reusablePrograms = (() => {
    const seen = new Set<string>();
    const items: Array<{ id: string; label: string; source: string }> = [];
    for (const other of world.buildings) {
      if (other.id === b.id || other.type !== b.type || !other.codeSource?.trim()) continue;
      const src = other.codeSource.trim();
      if (seen.has(src)) continue;
      seen.add(src);
      items.push({ id: `bld:${other.id}`, label: `Copy from ${other.name}`, source: other.codeSource });
    }
    const labelLower = def.label.toLowerCase();
    for (const vs of loadVault()) {
      if (vs.scope !== 'building' || !vs.source.trim()) continue;
      const n = vs.name.toLowerCase();
      if (!n.includes(b.type) && !n.includes(labelLower) && !n.includes(def.scriptName)) continue;
      const src = vs.source.trim();
      if (seen.has(src)) continue;
      seen.add(src);
      items.push({ id: `vault:${vs.id}`, label: `Saved: ${vs.name}`, source: vs.source });
    }
    return items;
  })();

  const c2 = world.machines.find((m) => m.name === 'Cart-2');
  const kits = world.totalStock('repairKits');
  const quoteText = orderTpl
    ? getWorkOrderFallbackText(orderTpl, difficulty, locale)
    : b.type === 'workshop' && c2 && c2.state === 'broken' && c2.repairKits > 0
      ? kits >= c2.repairKits
        ? `Repair Kit ready (${kits}/${c2.repairKits})! Send the Hero to repair Cart-2.`
        : `Cart-2 is broken (needs ${c2.repairKits} Repair Kit, you have ${kits}). ${spec.quote}`
      : info.why
        ? info.why.fix
        : spec.quote;

  const showHubTab = assistantEnabled();
  const canSwitchMode = canUseCards && difficulty === 'blocks';
  const sensorBlocks: readonly WorkOrderBlock[] = orderTpl
    ? orderTpl.blocks.filter((x) => x.kind === 'sensor')
    : [];
  const actionBlocks: readonly WorkOrderBlock[] = orderTpl
    ? orderTpl.blocks.filter((x) => x.kind === 'action')
    : [];
  const selectedSensor = sensorBlocks.find((x) => x.id === sensorId);

  return (
    <>
      {toolboxOpen && !assistantOpen && editorMode === 'code' && (
        <Toolbox world={world} context="building" onInsert={insertSnippet} />
      )}
      <aside className="terminal" aria-label={`${def.label} code`}>
        <div className="term-head">
          <div className="term-head-top">
            <span className="term-title">
              <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={24} />
              <div>
                <strong>{def.label}</strong>
                <small>
                  Building code · {info.statusLabel}
                  {orderTpl ? ` · ${orderTpl.id}` : ''}
                </small>
              </div>
            </span>
            <button className="kit-sq kit-rust" onClick={close} aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="term-head-tools">
            {reusablePrograms.length > 0 && (
              <select
                className="reuse-select"
                aria-label="Reuse existing program"
                defaultValue=""
                onChange={(e) => {
                  const picked = reusablePrograms.find((p) => p.id === e.target.value);
                  if (!picked) return;
                  syncSourceToEditor(picked.source);
                  const res = world.runBuildingCode(b.id, picked.source);
                  setRunMsg(res.status);
                  useGame.getState().toast(`Applied "${picked.label}"`, 'good');
                  useGame.getState().bump();
                  play('run');
                  e.currentTarget.value = '';
                }}
              >
                <option value="" disabled>
                  Reuse program ({reusablePrograms.length})…
                </option>
                {reusablePrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
            <div className="term-save-bar">
              {canSwitchMode && (
                <>
                  <button
                    type="button"
                    className={`kit kit-sm ${editorMode === 'cards' ? 'kit-teal' : 'kit-cream'}`}
                    onClick={() => {
                      setEditorMode('cards');
                      play('click');
                    }}
                  >
                    <Icon name="programs" size={14} /> Cards
                  </button>
                  <button
                    type="button"
                    className={`kit kit-sm ${editorMode === 'code' ? 'kit-teal' : 'kit-cream'}`}
                    onClick={() => {
                      setEditorMode('code');
                      play('click');
                    }}
                  >
                    &lt;/&gt; Code
                  </button>
                </>
              )}
              <span className={`save-pill ${saved ? 'is-saved' : 'is-unsaved'}`}>
                {saved ? 'Saved' : 'Unsaved'}
              </span>
              <button type="button" className="kit kit-cream kit-sm" onClick={saveNow}>
                Save
              </button>
              <button type="button" className="kit kit-cream kit-sm" onClick={openSaveAs}>
                Save As
              </button>
            </div>
            {saveAsOpen && (
              <form
                className="inline-saveas-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  commitSaveAs();
                }}
              >
                <input
                  type="text"
                  className="inline-text-input"
                  value={saveAsName}
                  onChange={(e) => setSaveAsName(e.target.value)}
                  placeholder="Script name…"
                  autoFocus
                />
                <button type="submit" className="kit kit-teal kit-sm">
                  Save
                </button>
                <button
                  type="button"
                  className="kit kit-cream kit-sm"
                  onClick={() => setSaveAsOpen(false)}
                >
                  Cancel
                </button>
              </form>
            )}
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
              <Icon name="text" size={18} /> Editor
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
            {/* Unified Coach Card */}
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
                      <b>{orderTpl ? orderTpl.speaker.toUpperCase() : def.label}:</b> “{quoteText}”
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
                      <p>{orderTpl ? orderTpl.realWorld[locale] || orderTpl.realWorld.en : spec.why}</p>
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

            {/* Cream field-kit Building Overview & contract pills (shown once, no duplication) */}
            {orderTpl && (
              <div className="bt-intro-wrap">
                <BuildingIntroCard
                  building={orderTpl.building}
                  kind={orderTpl.kind}
                  difficulty={difficulty}
                  locale={locale}
                  contractPills={orderTpl.contractPills}
                />
              </div>
            )}

            {/* Clean cream field-kit card composer (English-only) */}
            {canUseCards && editorMode === 'cards' && orderTpl && (
              <div className="bt-cards-panel" aria-label="Block card composer">
                {sensorBlocks.length > 0 && (
                  <div className="bt-card-step">
                    <div className="bt-card-label">1) Choose the condition:</div>
                    <div className="bt-chip-row">
                      {sensorBlocks.map((bl) => (
                        <button
                          key={bl.id}
                          type="button"
                          className={`snip-btn ${sensorId === bl.id ? 'is-on' : ''}`}
                          onClick={() => {
                            setSensorId(bl.id);
                            const t = bl.thresholdOptions?.[0] ?? threshold;
                            setThreshold(t);
                            world.workOrders.recordThreshold(t);
                            applyBlocks(bl.id, thenActionId, elseActionId, t);
                            play('click');
                          }}
                        >
                          {bl.label[locale] || bl.label.en}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedSensor?.thresholdOptions && (
                  <div className="bt-card-step">
                    <div className="bt-card-label">Choose the threshold value:</div>
                    <div className="bt-chip-row">
                      {selectedSensor.thresholdOptions.map((val) => (
                        <button
                          key={val}
                          type="button"
                          className={`snip-btn ${threshold === val ? 'is-on' : ''}`}
                          onClick={() => {
                            setThreshold(val);
                            world.workOrders.recordThreshold(val);
                            applyBlocks(sensorId, thenActionId, elseActionId, val);
                            play('click');
                          }}
                        >
                          {val}
                          {b.type === 'lamp' ? '%' : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {actionBlocks.length > 0 && (
                  <div className="bt-card-step">
                    <div className="bt-card-label">
                      {sensorBlocks.length > 0 ? '2) If true, do:' : '1) Choose an action:'}
                    </div>
                    <div className="bt-chip-row">
                      {actionBlocks.map((bl) => (
                        <button
                          key={bl.id}
                          type="button"
                          className={`snip-btn ${thenActionId === bl.id ? 'is-on' : ''}`}
                          onClick={() => {
                            setThenActionId(bl.id);
                            applyBlocks(sensorId, bl.id, elseActionId, threshold);
                            play('click');
                          }}
                        >
                          {bl.label[locale] || bl.label.en}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {b.type === 'lamp' && actionBlocks.length > 0 && (
                  <div className="bt-card-step">
                    <div className="bt-card-label">3) Otherwise (else), do:</div>
                    <div className="bt-chip-row">
                      {actionBlocks.map((bl) => (
                        <button
                          key={`else-${bl.id}`}
                          type="button"
                          className={`snip-btn ${elseActionId === bl.id ? 'is-on' : ''}`}
                          onClick={() => {
                            setElseActionId(bl.id);
                            applyBlocks(sensorId, thenActionId, bl.id, threshold);
                            play('click');
                          }}
                        >
                          {bl.label[locale] || bl.label.en}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {doc.trim() && <pre className="bt-cards-preview">{doc}</pre>}
              </div>
            )}

            {editorMode === 'code' && (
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
            )}

            <div className="term-code">
              <div
                className="term-editor"
                ref={host}
                style={{ display: canUseCards && editorMode === 'cards' ? 'none' : undefined }}
              />
              {gradeResult && (
                <div className="bt-preview-grid" aria-label="Checks">
                  <div className="bt-preview-title">
                    {b.type === 'lamp' || b.type === 'workshop' ? 'Live Test' : 'Checks'}
                  </div>
                  <div className="bt-chip-row">
                    {gradeResult.fixtures.map((f) => {
                      const showState = b.type === 'lamp' || f.expectedCrafted !== undefined;
                      const out =
                        f.expectedCrafted !== undefined
                          ? f.actualCrafted === null
                            ? '?'
                            : f.actualCrafted
                              ? 'CRAFT'
                              : 'SKIP'
                          : f.actualOn === null
                            ? '?'
                            : f.actualOn
                              ? 'ON'
                              : 'OFF';
                      return (
                        <span key={f.id} className={`bt-fixture-pill ${f.pass ? 'is-pass' : 'is-fail'}`}>
                          {f.pass ? '✓' : '○'} {f.label.en}
                          {showState ? ` → ${out}` : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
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
              <button className="kit kit-teal" onClick={runCode}>
                ▶ Run
              </button>
              <button
                className="kit kit-cream"
                onClick={() => {
                  const defCode = world.defaultBuildingCode(b);
                  syncSourceToEditor(defCode);
                  setSensorId(null);
                  setThenActionId(null);
                  setElseActionId(null);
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

/** The one thing to do next in the Floodlight: judged by real isolated fixture grading. */
function lampStep(
  world: GameWorld,
  b: Building,
  doc: string,
  unsent: boolean,
  gradeOverride: BuildingGradeResult | null,
): WorkshopStep {
  const grade = gradeOverride ?? gradeLampProgram(doc);
  if (grade.unsupportedCommands.length > 0) {
    return {
      kind: 'add',
      tone: 'warn',
      text: `Floodlight only supports turn on / turn off / say (remove: ${grade.unsupportedCommands.join(', ')}).`,
    };
  }
  if (grade.syntaxError) {
    return { kind: 'add', tone: 'warn', text: grade.syntaxError };
  }
  if (!grade.ok) {
    const failed = grade.fixtures.filter((f) => !f.pass);
    const first = failed[0];
    return {
      kind: 'add',
      tone: 'go',
      text: first
        ? `Preview failed (${failed.length}/${grade.fixtures.length}): ${first.label.en} should be ${first.expectedOn ? 'ON' : 'OFF'}.`
        : 'Compose a rule using the blocks below (if / turn on / else / turn off).',
    };
  }
  if (unsent)
    return { kind: 'run', tone: 'go', text: 'All preview cases ✓! Press ▶ Run so the light follows it.' };
  return {
    kind: 'done',
    tone: 'ok',
    text: `✓ The light switches itself. Now: ${b.switchedOff ? 'OFF · 0 kW' : 'ON · 6 kW'} (${world.isNightNow() ? 'night' : 'day'}).`,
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
