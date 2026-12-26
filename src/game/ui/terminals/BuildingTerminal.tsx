import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../../script';
import { displayCode, displayInlineCode, t, useCodeLanguage, useLocale } from '../../i18n';
import { visibleBuildingEditor } from '../../assistant/summarize';
import { assistantEnabled } from '../../assistant/assistantBridge';
import { play } from '../../audio/sfx';
import { notifyProactiveRun } from '../../assistant/proactiveHooks';
import { AssistantChatBody } from '../panels/AssistantPanel';
import { BUILDING_DEFS, type BuildingType } from '../../sim/defs';
import { gradeLampProgram, gradeWorkshopProgram, type BuildingGradeResult } from '../../sim/buildingEval';
import {
  composeBlocksToSource,
  getActiveOrderForBuilding,
  getWorkOrderFallbackText,
  resolveBuildingDifficulty,
  type WorkOrderBlock,
} from '../../content/workOrders';
import type { Building } from '../../sim/types';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import {
  isSavedInVault,
  loadVault,
  saveToVault,
  scheduleVaultAutoSave,
} from '../../content/scriptVault';
import { closeTerminal, focusOn, openLibrary } from '../actions';
import { BuildingIntroCard } from './BuildingIntroCard';
import { describeBuilding } from './buildingInfo';
import {
  appendEditorLine,
  createRebootEditor,
  getEditorEnglishDoc,
  insertEditorSnippet,
  syncAssistantLineHighlight,
  syncEditorDoc,
} from '../editors/rebootEditor';
import { localizeScriptError } from '../editors/scriptErrorI18n';
import { BUILDING_ICON } from '../iconMaps';
import '../styles/editorWindow.css';
import { Icon } from '../Icons';
import { Toolbox } from '../editors/Toolbox';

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
    why: `Input: 2 Materials + ${BUILDING_DEFS.workshop.powerKw} kW + Engineer. Output: 1 Repair Kit (used to repair broken haulers like Cart-2). You can also route output to "warehouse" or "hub".`,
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
    why: `Input: Powered Water Pump + ${BUILDING_DEFS.farm.powerKw} kW + Farmer. Output: Food (kept in the Farm buffer from Chapter 5+ until workers or trucks haul it).`,
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Route Food output to storage:  route output to warehouse',
      '# Hint 2: Grow a batch on demand:  grow food',
      '# Hint 3: Log to Console (K):  say "Harvest ready"',
    ],
  },
  lamp: {
    badge: 'BUILDING CODE · FLOODLIGHT',
    quote: `I draw ${BUILDING_DEFS.lamp.powerKw} kW when ON and 0 kW when OFF. Switch me on at night to prevent the 50% darkness penalty!`,
    goal: 'Use "if is_night:" to "turn on", and "else:" to "turn off" during the day.',
    why: `Buildings working in the dark at night run at 50% speed. A Floodlight lights everything within 24m, and turning it off in daytime saves ${BUILDING_DEFS.lamp.powerKw} kW.`,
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
    why: `Input: ${BUILDING_DEFS.water.powerKw} kW Power. Output: Pressurized Water required by every Hydro Farm.`,
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Keep the pump active:  pump water',
      '# Hint 2: Log water status:  say "Water pressure nominal"',
    ],
  },
  warehouse: {
    badge: 'BUILDING CODE · WAREHOUSE',
    quote: 'I store extra camp stock and can report how much is left.',
    goal: 'Use "say" to log storage status, and "if" to warn when stock is low.',
    why: 'Input: Stored Materials & Food. Output: Status lines in the Console (K). Later, with a Comm Tower, it can send radio alerts.',
    docsPage: 'building-code',
    hints: [
      '# Hint 1: Log stock status to Console (K):  say "Warehouse ready"',
      '# Hint 2: Warn when low:  if materials < 10:  then  say "Low on materials"',
    ],
  },
  solar: {
    badge: 'BUILDING CODE · SOLAR ARRAY',
    quote: 'I generate clean daytime power for the camp grid.',
    goal: 'Control power output with "turn on" / "turn off" or log with "say".',
    why: `Produces +${-BUILDING_DEFS.solar.powerKw} kW during daylight to keep camp machines and buildings running smoothly.`,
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
    quote: `I power the camp grid with ${-BUILDING_DEFS.generator.powerKw} kW of steady electricity.`,
    goal: 'Log generator status with "say" or follow any active camp request.',
    why: 'The main camp generator supplies base power to the Hub, lights, pumps, and workshops.',
    docsPage: 'building-code',
    hints: [`# Hint 1: Log power status:  say "Generator steady at ${-BUILDING_DEFS.generator.powerKw} kW"`],
  },
};

function getLessonForBuilding(type: BuildingType): BuildingLessonSpec {
  const existing = BUILDING_LESSONS[type];
  if (existing) {
    const goalKey = type === 'workshop' ? 'bterm.v2.workshop.goal' : `bterm.lesson.${type}.goal`;
    const vars =
      type === 'solar'
        ? { kw: -BUILDING_DEFS.solar.powerKw }
        : type === 'generator'
          ? { kw: -BUILDING_DEFS.generator.powerKw }
          : undefined;
    return {
      ...existing,
      badge: t(`bterm.lesson.${type}.badge`, undefined, existing.badge),
      quote: t(`bterm.lesson.${type}.quote`, vars, existing.quote),
      goal: t(goalKey, undefined, existing.goal),
      why: t(`bterm.lesson.${type}.why`, vars, existing.why),
    };
  }
  const def = BUILDING_DEFS[type];
  const label = t(`building.${type}.label`, undefined, def.label);
  const inputs = t(`building.${type}.io.inputs`, undefined, def.io.inputs);
  const outputs = t(`building.${type}.io.outputs`, undefined, def.io.outputs);
  return {
    badge: t('bterm.lesson.generic.badge', { label: label.toUpperCase() }, `BUILDING CODE · ${def.label.toUpperCase()}`),
    quote: t('bterm.lesson.generic.quote', { label }, `Configure ${def.label} behavior with short REBOOT Script commands.`),
    goal: t('bterm.lesson.generic.goal', { label }, `Write commands supported by ${def.label} and press Run.`),
    why: t('bterm.lesson.generic.why', { inputs, outputs }, `Inputs: ${def.io.inputs}. Outputs: ${def.io.outputs}.`),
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
      commands: ['say "Warehouse stock check"', 'say "Low on materials"', 'send "low"'],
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

  const uiLocale = useLocale();
  const director = world.director as { s?: { learningPath?: import('../../learningPath').LearningPath } } | null;
  const difficulty = resolveBuildingDifficulty(profile, director?.s?.learningPath);
  const orderTpl = b ? getActiveOrderForBuilding(world.workOrders, b.type) : undefined;
  const locale: 'ar' | 'en' = uiLocale === 'ar-EG' ? 'ar' : (world.voiceContext.locale ?? 'en');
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

  const codeLang = useCodeLanguage();
  useEffect(() => {
    if (!b || !host.current) return;
    const analyze = (src: string) => world.analyze(src, false);
    const v = createRebootEditor(host.current, {
      doc: b.codeDraft ?? initialSource,
      readOnly: false,
      codeLanguage: codeLang,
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
    const currentEn = b.codeDraft ?? initialSource;
    setDoc(currentEn);
    const errs = analyze(currentEn).filter((d) => d.severity === 'error');
    setDiag(errs[0] ?? null);
    setRunMsg(b.codeStatus ?? null);
    world.voiceContext = { ...world.voiceContext, editorOpen: true };
    return () => {
      world.voiceContext = { ...world.voiceContext, editorOpen: false };
      v.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.id, world, assistantOpen, codeLang]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const mine = !!b && !!assistantLine && assistantLine.buildingId === b.id;
    if (!mine || !assistantLine) return syncAssistantLineHighlight(v, null, null);
    return syncAssistantLineHighlight(v, assistantLine.line, assistantLine.ts);
  }, [assistantLine, b, world]);

  const canUseCards = Boolean(
    difficulty !== 'coder' &&
      ((orderTpl && orderTpl.blocks.length > 0) || getSnippetsForBuilding(b?.type ?? 'water').length > 0),
  );
  useEffect(() => {
    if (!b) return;
    visibleBuildingEditor.set(world, { id: b.id, mode: canUseCards && editorMode === 'cards' ? 'Cards' : 'Code' });
    return () => { visibleBuildingEditor.delete(world); };
  }, [world, b, canUseCards, editorMode]);

  if (!b) return null;
  const def = BUILDING_DEFS[b.type];
  const buildingLabel = t(`building.${b.type}.label`, undefined, def.label);
  const info = describeBuilding(world, b);
  const spec = getLessonForBuilding(b.type);

  const syncSourceToEditor = (src: string) => {
    b.codeDraft = src;
    setDoc(src);
    const v = view.current;
    if (v) syncEditorDoc(v, src);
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
    insertEditorSnippet(v, snippet);
    play('click');
  };

  /** Adds a line at the end of the code, on its own line. */
  const appendLine = (line: string) => {
    const v = view.current;
    if (!v) return;
    appendEditorLine(v, line);
    play('click');
  };

  const runCode = () => {
    const src =
      editorMode === 'cards'
        ? doc
        : view.current
          ? getEditorEnglishDoc(view.current)
          : (b.codeDraft ?? initialSource);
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
        ? lampStep(world, b, doc, unsent, gradeResult, locale)
        : null;
  const bScriptName = `${b.name} script`;
  const saved = isSavedInVault(bScriptName, doc, 'building');
  const nextHintIdx = spec.hints.findIndex((h) => !doc.includes(h));
  const hintsUsed = nextHintIdx === -1 ? spec.hints.length : nextHintIdx;

  const saveNow = () => {
    saveToVault({ id: `bld-${b.id}`, name: bScriptName, source: doc, scope: 'building', isTemplate: false });
    useGame.getState().toast(
      t('term.savedToVault', { name: bScriptName }, `Saved "${bScriptName}" to Script Vault.`),
      'good',
    );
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
    useGame.getState().toast(
      t('term.savedToVault', { name: trimmed }, `Saved "${trimmed}" to Script Vault.`),
      'good',
    );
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
      items.push({
        id: `bld:${other.id}`,
        label: t('bterm.copyFrom', { name: other.name }, `Copy from ${other.name}`),
        source: other.codeSource,
      });
    }
    const labelLower = def.label.toLowerCase();
    for (const vs of loadVault()) {
      if (vs.scope !== 'building' || !vs.source.trim()) continue;
      const n = vs.name.toLowerCase();
      if (!n.includes(b.type) && !n.includes(labelLower) && !n.includes(def.scriptName)) continue;
      const src = vs.source.trim();
      if (seen.has(src)) continue;
      seen.add(src);
      items.push({
        id: `vault:${vs.id}`,
        label: t('bterm.savedPrefix', { name: vs.name }, `Saved: ${vs.name}`),
        source: vs.source,
      });
    }
    return items;
  })();

  const c2 = world.machines.find((m) => m.name === 'Cart-2');
  const kits = world.totalStock('repairKits');
  const quoteText = orderTpl
    ? getWorkOrderFallbackText(orderTpl, difficulty, locale, profile.age_band)
    : b.type === 'workshop' && c2 && c2.state === 'broken' && c2.repairKits > 0
      ? kits >= c2.repairKits
        ? t(
            'bterm.kitReady',
            { kits, need: c2.repairKits },
            `Repair Kit ready (${kits}/${c2.repairKits})! Send the Hero to repair Cart-2.`,
          )
        : t(
            'bterm.kitNeeded',
            { need: c2.repairKits, kits, quote: spec.quote },
            `Cart-2 is broken (needs ${c2.repairKits} Repair Kit, you have ${kits}). ${spec.quote}`,
          )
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
    <aside className="terminal editor-window" aria-label={t('bterm.aria', { label: buildingLabel }, `${def.label} code`)}>
      {toolboxOpen && !assistantOpen && editorMode === 'code' && (
        <Toolbox world={world} context="building" onInsert={insertSnippet} />
      )}
        <div className="term-head">
          <div className="term-head-top">
            <span className="term-title">
              <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={24} />
              <div>
                <strong>{buildingLabel}</strong>
                <small>
                  {t('bterm.sub', { status: info.statusLabel }, `Building code · ${info.statusLabel}`)}
                  {orderTpl ? ` · ${orderTpl.id}` : ''}
                </small>
              </div>
            </span>
            <button
              className="kit-sq kit-rust"
              onClick={close}
              aria-label={t('common.close', undefined, 'Close')}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="term-head-tools">
            {reusablePrograms.length > 0 && (
              <select
                className="reuse-select"
                aria-label={t('bterm.reuseAria', undefined, 'Reuse existing program')}
                defaultValue=""
                onChange={(e) => {
                  const picked = reusablePrograms.find((p) => p.id === e.target.value);
                  if (!picked) return;
                  syncSourceToEditor(picked.source);
                  const res = world.runBuildingCode(b.id, picked.source);
                  setRunMsg(res.status);
                  useGame
                    .getState()
                    .toast(t('bterm.appliedToast', { label: picked.label }, `Applied "${picked.label}"`), 'good');
                  useGame.getState().bump();
                  play('run');
                  e.currentTarget.value = '';
                }}
              >
                <option value="" disabled>
                  {t(
                    'bterm.reusePlaceholder',
                    { count: reusablePrograms.length },
                    `Reuse program (${reusablePrograms.length})…`,
                  )}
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
                    <Icon name="programs" size={14} /> {t('term.tabCards', undefined, 'Cards')}
                  </button>
                  <button
                    type="button"
                    className={`kit kit-sm ${editorMode === 'code' ? 'kit-teal' : 'kit-cream'}`}
                    onClick={() => {
                      setEditorMode('code');
                      play('click');
                    }}
                  >
                    &lt;/&gt; {t('term.tabCode', undefined, 'Code')}
                  </button>
                </>
              )}
              <span className={`save-pill ${saved ? 'is-saved' : 'is-unsaved'}`}>
                {saved ? t('term.saved', undefined, 'Saved') : t('term.unsaved', undefined, 'Unsaved')}
              </span>
              <button type="button" className="kit kit-cream kit-sm" onClick={saveNow}>
                {t('term.save', undefined, 'Save')}
              </button>
              <button type="button" className="kit kit-cream kit-sm" onClick={openSaveAs}>
                {t('term.saveAs', undefined, 'Save As')}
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
                  placeholder={t('term.scriptNamePlaceholder', undefined, 'Script name…')}
                  autoFocus
                />
                <button type="submit" className="kit kit-teal kit-sm">
                  {t('term.save', undefined, 'Save')}
                </button>
                <button
                  type="button"
                  className="kit kit-cream kit-sm"
                  onClick={() => setSaveAsOpen(false)}
                >
                  {t('common.cancel', undefined, 'Cancel')}
                </button>
              </form>
            )}
          </div>
        </div>

        {showHubTab && (
          <div className="mode-tabs" role="tablist" aria-label={t('term.ideViewAria', undefined, 'IDE view')}>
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
              <Icon name="text" size={18} /> {t('bterm.tabEditor', undefined, 'Editor')}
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
              <Icon name="hub" size={18} /> {t('term.tabAskHub', undefined, 'Ask HUB')}
            </button>
          </div>
        )}

        {assistantOpen && showHubTab ? (
          <AssistantChatBody world={world} embedded />
        ) : (
          <>
            <div className="bt-scroll-body">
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
                  {coachOpen ? t('term.hideTip', undefined, 'Hide tip ▴') : t('term.showTip', undefined, 'Show tip ▾')}
                </button>
              </div>
              {coachOpen && (
                <>
                  <div className="coach-quote">
                    <span className="coach-avatar">
                      <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={24} />
                    </span>
                    <p>
                      <b>
                        {orderTpl
                          ? t(`cast.${orderTpl.speaker}.name`, undefined, orderTpl.speaker.toUpperCase())
                          : buildingLabel}
                        :
                      </b>{' '}
                      “{quoteText}”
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
                      {t('term.whyBtn', undefined, 'Why?')}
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
                      <span>{t('term.docsExamples', undefined, 'Docs & Examples')}</span>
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
                          ? t('term.allHintsAddedTitle', undefined, 'All hints added to your code')
                          : t('term.insertHintTitle', undefined, 'Insert a helpful # comment hint into your code')
                      }
                    >
                      <Icon name="hint" size={16} />
                      <span>
                        {nextHintIdx === -1
                          ? t(
                              'term.allHintsAdded',
                              { total: spec.hints.length },
                              `All hints added (${spec.hints.length}/${spec.hints.length})`,
                            )
                          : hintsUsed === 0
                            ? t('term.hintBtn', undefined, 'Hint')
                            : t(
                                'term.nextHintBtn',
                                { used: hintsUsed, total: spec.hints.length },
                                `Next Hint (${hintsUsed}/${spec.hints.length})`,
                              )}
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
                        <Icon name="repairKits" size={16} /> {t('bterm.repairCart2', undefined, 'Repair Cart-2')}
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

            {/* Clean cream field-kit card composer */}
            {canUseCards && editorMode === 'cards' && orderTpl && (
              <div
                className="bt-cards-panel"
                aria-label={t('bterm.cardsComposerAria', undefined, 'Block card composer')}
              >
                {sensorBlocks.length > 0 && (
                  <div className="bt-card-step">
                    <div className="bt-card-label">
                      {t('bterm.step1Cond', undefined, '1) Choose the condition:')}
                    </div>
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
                    <div className="bt-card-label">
                      {t('bterm.chooseThreshold', undefined, 'Choose the threshold value:')}
                    </div>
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
                      {sensorBlocks.length > 0
                        ? t('bterm.step2IfTrue', undefined, '2) If true, do:')
                        : t('bterm.step1Action', undefined, '1) Choose an action:')}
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
                    <div className="bt-card-label">
                      {t('bterm.step3Else', undefined, '3) Otherwise (else), do:')}
                    </div>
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

            {/* Clean cream field-kit card composer for building lessons without a work order */}
            {canUseCards && editorMode === 'cards' && !orderTpl && (
              <div
                className="bt-cards-panel"
                aria-label={t('bterm.cmdCardsAria', undefined, 'Building command cards')}
              >
                <div className="bt-card-step">
                  <div className="bt-card-label">
                    {t('bterm.chooseCmdsFor', { label: buildingLabel }, `Choose commands to add to ${def.label}:`)}
                  </div>
                  <div className="bt-chip-row">
                    {snippets.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        className={`snip-btn ${doc.includes(s.code.trim()) ? 'is-on' : ''}`}
                        onClick={() => {
                          const trimmed = s.code.trim();
                          const next = doc.trim().startsWith('#') && !doc.split('\n').some((l) => l.trim() && !l.trim().startsWith('#'))
                            ? `${doc.trimEnd()}\n${trimmed}\n`
                            : doc.includes(trimmed)
                              ? doc
                              : `${doc.trimEnd()}\n${trimmed}\n`;
                          syncSourceToEditor(next);
                          play('click');
                        }}
                      >
                        + {displayInlineCode(s.label, codeLang)}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="snip-btn"
                      onClick={() => {
                        syncSourceToEditor(world.defaultBuildingCode(b));
                        play('click');
                      }}
                    >
                      {t('bterm.clear', undefined, 'Clear')}
                    </button>
                  </div>
                </div>
                {doc.trim() && <pre className="bt-cards-preview">{displayCode(doc, codeLang)}</pre>}
              </div>
            )}

            {editorMode === 'code' && (
              <div className="term-snippets">
                <span className="snip-label">{t('term.insertLabel', undefined, 'Insert:')}</span>
                {snippets.map((s) => (
                  <button key={s.label} className="snip-btn" onClick={() => insertSnippet(s.code)}>
                    + {displayInlineCode(s.label, codeLang)}
                  </button>
                ))}
                <button
                  className={`snip-btn tb-toggle ${toolboxOpen ? 'is-on' : ''}`}
                  onClick={() => {
                    useGame.setState({ toolboxOpen: !useGame.getState().toolboxOpen });
                    play('click');
                  }}
                  aria-expanded={toolboxOpen}
                  title={t('term.toolboxTitle', undefined, 'Every command and code word you can use')}
                >
                  {t('term.toolbox', undefined, 'Toolbox')}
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
                <div className="bt-preview-grid" aria-label={t('bterm.checksAria', undefined, 'Checks')}>
                  <div className="bt-preview-title">
                    {b.type === 'lamp' || b.type === 'workshop'
                      ? t('bterm.liveTest', undefined, 'Live Test')
                      : t('bterm.checks', undefined, 'Checks')}
                  </div>
                  <div className="bt-chip-row">
                    {gradeResult.fixtures.map((f) => {
                      const showState = b.type === 'lamp' || f.expectedCrafted !== undefined;
                      const out =
                        f.expectedCrafted !== undefined
                          ? f.actualCrafted === null
                            ? '?'
                            : f.actualCrafted
                              ? t('bterm.state.CRAFT', undefined, 'CRAFT')
                              : t('bterm.state.SKIP', undefined, 'SKIP')
                          : f.actualOn === null
                            ? '?'
                            : f.actualOn
                              ? t('bterm.state.ON', undefined, 'ON')
                              : t('bterm.state.OFF', undefined, 'OFF');
                      return (
                        <span key={f.id} className={`bt-fixture-pill ${f.pass ? 'is-pass' : 'is-fail'}`}>
                          {f.pass ? '✓' : '○'} {f.label[locale] || f.label.en}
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
                      {t(
                        'term.syntaxError',
                        { line: diag.line, msg: localizeScriptError(diag.message) },
                        `Syntax error on line ${diag.line}: ${diag.message}`,
                      )}
                    </strong>
                  </div>
                ) : unsent ? (
                  <span className="ts-ok">{t('bterm.notRunning', undefined, 'Not running yet: press Run.')}</span>
                ) : b.type === 'workshop' && info.why && (!b.powered || b.workers.length === 0) ? (
                  <span className="ts-warn">{info.why.fix ?? info.why.label}</span>
                ) : runMsg ? (
                  <span className="ts-ok">{localizeScriptError(runMsg)}</span>
                ) : (
                  <span className="ts-ok">{t('term.readyToRun', undefined, 'Ready to run.')}</span>
                )}
              </div>
            </div>
            </div>

            <div className="term-controls">
              <button className="kit kit-teal" onClick={runCode}>
                {t('term.runBtn', undefined, '▶ Run')}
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
                {t('term.resetBtn', undefined, 'Reset')}
              </button>
            </div>
          </>
        )}
      </aside>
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
  locale: 'ar' | 'en',
): WorkshopStep {
  const grade = gradeOverride ?? gradeLampProgram(doc);
  if (grade.unsupportedCommands.length > 0) {
    return {
      kind: 'add',
      tone: 'warn',
      text: t(
        'bterm.lamp.unsupported',
        { cmds: grade.unsupportedCommands.join(', ') },
        `Floodlight only supports turn on / turn off / say (remove: ${grade.unsupportedCommands.join(', ')}).`,
      ),
    };
  }
  if (grade.syntaxError) {
    return { kind: 'add', tone: 'warn', text: localizeScriptError(grade.syntaxError) };
  }
  if (!grade.ok) {
    const failed = grade.fixtures.filter((f) => !f.pass);
    const first = failed[0];
    return {
      kind: 'add',
      tone: 'go',
      text: first
        ? t(
            'bterm.lamp.previewFailed',
            {
              failed: failed.length,
              total: grade.fixtures.length,
              label: first.label[locale] || first.label.en,
              expected: first.expectedOn
                ? t('bterm.state.ON', undefined, 'ON')
                : t('bterm.state.OFF', undefined, 'OFF'),
            },
            `Preview failed (${failed.length}/${grade.fixtures.length}): ${first.label.en} should be ${first.expectedOn ? 'ON' : 'OFF'}.`,
          )
        : t(
            'bterm.lamp.composeRule',
            undefined,
            'Compose a rule using the blocks below (if / turn on / else / turn off).',
          ),
    };
  }
  if (unsent)
    return {
      kind: 'run',
      tone: 'go',
      text: t('bterm.lamp.allPassUnsent', undefined, 'All preview cases ✓! Press ▶ Run so the light follows it.'),
    };
  const power = b.switchedOff
    ? t('bterm.lamp.offPower', undefined, 'OFF · 0 kW')
    : t('bterm.lamp.onPower', undefined, `ON · ${BUILDING_DEFS.lamp.powerKw} kW`);
  const time = world.isNightNow()
    ? t('bterm.lamp.night', undefined, 'night')
    : t('bterm.lamp.day', undefined, 'day');
  return {
    kind: 'done',
    tone: 'ok',
    text: t(
      'bterm.lamp.done',
      { power, time },
      `✓ The light switches itself. Now: ${b.switchedOff ? 'OFF · 0 kW' : `ON · ${BUILDING_DEFS.lamp.powerKw} kW`} (${world.isNightNow() ? 'night' : 'day'}).`,
    ),
  };
}

/** The one thing to do next in the Workshop, from what the code and the camp look like now. */
function workshopStep(world: GameWorld, b: Building, doc: string, unsent: boolean): WorkshopStep {
  const c2 = world.machines.find((m) => m.name === 'Cart-2');
  const c2Broken = c2?.state === 'broken' && c2.repairKits > 0;
  const kits = world.totalStock('repairKits');
  if (c2Broken && c2 && kits >= c2.repairKits)
    return {
      kind: 'repair',
      tone: 'ok',
      text: t('bterm.workshop.repairCart2', undefined, '✓ Kit made! Click Repair Cart-2 to send the Hero.'),
    };
  if (!asksToCraft(doc))
    return {
      kind: 'add',
      tone: 'go',
      text: t(
        'bterm.workshop.writeCraft',
        undefined,
        'Write "craft repair kit" in the editor below, then press ▶ Run.',
      ),
    };
  if (unsent)
    return {
      kind: 'run',
      tone: 'go',
      text: t('bterm.workshop.unsent', undefined, 'Order written! Press ▶ Run below to activate it.'),
    };
  if (world.totalStock('materials') < 2)
    return {
      kind: 'wait',
      tone: 'warn',
      text: t(
        'bterm.workshop.needMaterials',
        undefined,
        'Order active, but Workshop needs 2 Materials. Haul some scrap.',
      ),
    };
  if (!world.workshopHasOrder(b))
    return {
      kind: 'wait',
      tone: 'warn',
      text: t(
        'bterm.workshop.condFalse',
        undefined,
        'Your "if" condition is false right now, so it is waiting.',
      ),
    };
  if (!b.powered)
    return {
      kind: 'wait',
      tone: 'warn',
      text: t(
        'bterm.workshop.noPower',
        undefined,
        'Order active, but Workshop has no power. Build a Solar Array or free up grid power.',
      ),
    };
  if (b.workers.length === 0)
    return {
      kind: 'wait',
      tone: 'warn',
      text: t(
        'bterm.workshop.noWorkers',
        undefined,
        'Order active, but no Engineer is working at the Workshop yet.',
      ),
    };
  if (world.storageUsed() >= world.storageCapacity())
    return {
      kind: 'wait',
      tone: 'warn',
      text: t(
        'bterm.workshop.storageFull',
        undefined,
        'Order active, but camp storage is full. Build a Warehouse.',
      ),
    };
  return {
    kind: 'done',
    tone: 'ok',
    text: t('bterm.workshop.done', undefined, '✓ Order running. Workers keep making Repair Kits.'),
  };
}
