import {
  ADAPTIVE_CHAPTERS,
  editorPath,
  pilotTask,
  profileRule,
  respond,
  supportsCards,
  syncAutoPromotion,
  type AutoPromotion,
  type Offer,
} from '../../learningPath';
import { PilotEditor } from '../editors/PilotEditor';
import {
  canStructure,
  lessonGoal,
  lessonInstruction,
  lessonTip,
  modeLabel,
  visibleEditor,
  type Mode,
  type Task,
} from '../editors/pilot';
import { localizeQuickFixLabel, localizeScriptError } from '../editors/scriptErrorI18n';
import { displayCode, displayInlineCode, displayPlace, t, tp, useCodeLanguage, useLocale } from '../../i18n';
import { displayMachineName, displayProgramName } from '../../i18n/content';
import { buildCartPrediction, shouldPredictBeforeRun } from '../editors/cartPrediction';
import { cardsToSource } from '../editors/cards';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import { hasErrors, type Diagnostic } from '../../../script';
import { play } from '../../audio/sfx';
import { RESOURCE_LABEL } from '../../sim/defs';
import type { Machine, Program } from '../../sim/types';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { CardEditor } from '../editors/CardEditor';
import { sourceToCards } from '../editors/cards';
import {
  applyEditorQuickFix,
  createRebootEditor,
  insertEditorSnippet,
  setExecLine,
  syncAssistantLineHighlight,
  syncEditorDoc,
} from '../editors/rebootEditor';
import { Icon } from '../Icons';
import '../styles/editorWindow.css';
import { Toolbox } from '../editors/Toolbox';
import { assistantEnabled } from '../../assistant/assistantBridge';
import { isSavedInVault, saveToVault, scheduleVaultAutoSave } from '../../content/scriptVault';
import { closeTerminal, openLibrary } from '../actions';
import { notifyProactiveRun } from '../../assistant/proactiveHooks';
import { AssistantChatBody } from '../panels/AssistantPanel';
import { pageOpen } from '../../content/library';
import { cardCoach, recordRun, textCoach, type CardCoach } from '../concepts/lessons';
import { watchName, watchResult, watchValue } from './watchText';

const BlockWorkspace = lazy(() => import('../editors/BlockWorkspace'));

interface CodingLesson {
  badge: string;
  title: string;
  problem: string;
  concept: string;
  goal: string;
  syntaxTip: string;
  /** Progressive # Hint comments inserted one by one when the player clicks the lightbulb Hint button. */
  hints?: string[];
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
      'Writing "set trips to 0" stores 0 in a named box. Inside the loop, "set trips to trips + 1" counts up, and "say trips" reads it out loud!',
    goal: 'Start a variable at 0 before the loop, add 1 after each drop, and say it.',
    syntaxTip: 'Syntax: set trips to 0  |  set trips to trips + 1  |  say trips',
    hints: [
      '# Hint 1: Before the loop, create a variable starting at 0:  set trips to 0',
      '# Hint 2: Inside the loop after "drop all", add 1:  set trips to trips + 1',
      '# Hint 3: Right below that, print the count out loud:  say trips',
    ],
  },
  conditions: {
    badge: 'CONCEPT 4 · CONDITIONS (IF / ELSE)',
    title: 'Conditions let a machine check the world and decide',
    problem: 'If the Hub fills up, "drop all" crashes Cart-1. It needs to check the world before acting!',
    concept:
      '"if hub is not full:" asks a true/false question. The indented lines underneath ONLY run when the answer is true.',
    goal: 'Add an "if" check before "drop all" so Cart-1 waits when the Hub is full instead of crashing.',
    syntaxTip: 'Syntax: if hub is full: / wait 2 seconds / else: / drop all',
    hints: [
      '# Hint 1: Right before "drop all", check if the Hub is full:  if hub is full:',
      '# Hint 2: Indent 4 spaces under "if hub is full:" and write:  wait 2 seconds',
      '# Hint 3: Add "else:" at the same indent as "if", then indent "drop all" under it',
    ],
  },
  'func-define': {
    badge: 'CONCEPT 5 · FUNCTIONS (REUSABLE JOBS)',
    title: 'Give a job a name so you can call it anywhere and upgrade it later',
    problem:
      'A "repeat" loop can only repeat identical lines back-to-back. When Cart-1 needs to haul between different tasks (or when we want to upgrade hauling across the whole camp), we need a named Function.',
    concept:
      '1) DEFINE ("function bring_scrap():") saves a named job — it does NOT run yet!  2) CALL ("bring_scrap()") runs it whenever you need it.',
    goal: 'Wrap your haul steps inside "function bring_scrap():", call it below (e.g. with a "say" in between), and complete a delivery!',
    syntaxTip: 'Define: function bring_scrap():  |  Call: bring_scrap()',
    hints: [
      '# Hint 1: At the top of your script, define:  function bring_scrap():',
      '# Hint 2: Indent your 4 haul steps (go to scrap pile / pick up materials / go to warehouse / drop all) by 4 spaces',
      '# Hint 3: Below the function (0 indent), call it:  bring_scrap()  then  say "Trip complete"  then  bring_scrap()',
    ],
  },
  'func-params': {
    badge: 'CONCEPT 6 · PARAMETERS (FUNCTION INPUTS)',
    title: 'One Function, any pile & any destination',
    problem:
      'bring_scrap() is hardcoded to ONE pile ("scrap pile") and ONE store ("warehouse"). Now the camp needs Materials from BOTH "scrap pile" AND "east scrap pile" without duplicating functions!',
    concept:
      'Parameters (source, dest) are Input slots. Calling haul("east scrap pile", "warehouse") plugs those names into source and dest inside your ONE function.',
    goal: 'Upgrade your function to "function haul(source, dest):", use "go to source" and "go to dest", and call it for both piles!',
    syntaxTip: 'Define: function haul(source, dest):  |  Call: haul("east scrap pile", "warehouse")',
    hints: [
      '# Hint 1: Rename your function to take 2 inputs:  function haul(source, dest):',
      '# Hint 2: Inside it, replace hardcoded names with:  go to source  and  go to dest',
      '# Hint 3: Below it, call it twice:  haul("scrap pile", "warehouse")  and  haul("east scrap pile", "warehouse")',
    ],
  },
  'func-return': {
    badge: 'CONCEPT 7 · RETURN (SMART DESTINATION)',
    title: 'Let a helper function choose the destination and return it',
    problem:
      'Typing "hub" or "warehouse" by hand in every haul() call breaks when storage fills up or a new building site opens. We want a helper function that picks the right destination automatically!',
    concept:
      '"return" sends an answer back to whoever called the function. Keep your haul(source, dest) function, add pick_dest(), save its answer ("set dest to pick_dest()"), and pass dest into haul()!',
    goal: 'Keep haul(source, dest), add "function pick_dest():" returning "warehouse" if hub is full else "hub", then run haul("scrap pile", dest).',
    syntaxTip:
      'function pick_dest(): -> return "warehouse"  |  set dest to pick_dest()  |  haul("scrap pile", dest)',
    hints: [
      '# Hint 1: Keep your haul(source, dest) function! Above it, add:  function pick_dest():',
      '# Hint 2: Inside pick_dest():  if hub is full: -> return "warehouse"  else: -> return "hub"  (or "building site"!)',
      '# Hint 3: At the bottom:  set dest to pick_dest()  then  haul("scrap pile", dest)',
    ],
  },
  'use-lists': {
    badge: 'CONCEPT 8 · LISTS & FOR EACH',
    title: 'Build on your functions: visit every pile in a List automatically',
    problem:
      'Your valley has 3+ scrap piles! Calling haul() on separate lines for each pile doesn’t scale — keep your functions and drive them with a List.',
    concept:
      'A List ["a", "b", "c"] holds multiple piles in one variable. "for each pile in piles:" calls your haul(pile, pick_dest()) once for every pile automatically!',
    goal: 'Keep your haul() & pick_dest() functions, create a List of 2+ piles, and loop with "for each pile in piles:" so Cart-1 visits both piles!',
    syntaxTip:
      'set piles to ["scrap pile", "east scrap pile"]  |  for each pile in piles:  haul(pile, pick_dest())',
    hints: [
      '# Hint 1: Keep your haul(source, dest) and pick_dest() functions at the top — no need to erase them!',
      '# Hint 2: Below them, list your piles:  set piles to ["scrap pile", "east scrap pile"]',
      '# Hint 3: Loop through them:  for each pile in piles:  ->  set dest to pick_dest()  ->  haul(pile, dest)',
    ],
  },
  'catch-error': {
    badge: 'CONCEPT 9 · AUTONOMOUS HAULER (TRY / ON ERROR)',
    title: 'Never crash: skip empty piles and serve the whole camp forever',
    problem:
      '"roadside scrap" just ran empty! Without error handling, one empty pile or full store crashes your entire autonomous hauler loop.',
    concept:
      'Wrap your haul(pile, dest) call in "try:". If a pile is empty or a store is full, Cart-1 jumps to "on error:" (e.g. say "Skipping empty pile") and moves right on to the next pile!',
    goal: 'Add "roadside scrap" to your piles list, wrap haul() in "try: / on error:", and watch Cart-1 skip the empty pile and deliver from the next one!',
    syntaxTip: 'for each pile in piles: -> try: -> haul(pile, pick_dest()) / on error: -> say "Next pile"',
    hints: [
      '# Hint 1: Keep your functions & list, and add empty "roadside scrap" first:  set piles to ["roadside scrap", "scrap pile", "east scrap pile"]',
      '# Hint 2: Inside "for each pile in piles:", wrap your call in "try:" (indented) and add "on error:" -> say "Pile empty, skipping!"',
      '# Hint 3: Bonus — wrap the whole "for each" inside "repeat forever:" and return "building site" in pick_dest() so Cart-1 serves the camp forever!',
    ],
  },
};

function explainRuntimeError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('full'))
    return t(
      'term.err.full',
      undefined,
      'Why: The Hub’s storage is full, so there was no room to drop. Make Cart-1 check for room first, or build a Warehouse.',
    );
  if (m.includes('empty') || m.includes('carrying') || m.includes('nothing'))
    return t(
      'term.err.empty',
      undefined,
      'Why: Cart-1 tried to unload or pick up when nothing was there. Fix: Check the order (go to scrap pile → pick up → go to hub → drop all).',
    );
  if (m.includes('place') || m.includes('where'))
    return t(
      'term.err.place',
      undefined,
      'Why: That place name was not found. Fix: Use an exact name like "scrap pile", "east scrap pile", or "hub".',
    );
  return t('term.err.default', undefined, 'Tip: Check the highlighted red line above, fix it, then press Run again.');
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
  if (!c || c.focus === 'run' || c.line === t('lessons.watchCart', undefined, 'Watch Cart-1…'))
    return c && { ...c, starter: false };
  return {
    ...c,
    starter: false,
    line: t(
      'term.cardsNeedText',
      { line: c.line },
      'This needs real code. Press “Edit as text” above, then: ' + c.line,
    ),
  };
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

function stateLabel(state: Machine['state']): string {
  if (state === 'error') return t('term.state.error', undefined, STATE_LABEL.error);
  return t(`sim.machineState.${state}`, undefined, STATE_LABEL[state]);
}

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

function promotedNotice(promoted: AutoPromotion, choices: readonly Mode[]): string {
  if (promoted.label === 'Preview') {
    return t(
      'term.promoted.preview',
      undefined,
      '🎉 Level up! Live code preview is now unlocked alongside your blocks!',
    );
  }
  const prev = promoted.previousMode && choices.includes(promoted.previousMode) ? promoted.previousMode : null;
  if (prev) {
    return t(
      'term.promoted.withFallback',
      { mode: modeLabel(promoted.mode), prev: modeLabel(prev) },
      `🎉 Level up! You unlocked ${promoted.mode} — and you can switch back to ${prev} anytime above.`,
    );
  }
  return t(
    'term.promoted.noFallback',
    { mode: modeLabel(promoted.mode) },
    `🎉 Level up! You unlocked ${promoted.mode}!`,
  );
}

function offerPrompt(offer: Offer): string {
  if (offer.direction === 'down') {
    if (offer.label === 'Cards')
      return t(
        'term.offer.down.Cards',
        undefined,
        'Want to try Cards for this step? Your program stays safe and you can switch back anytime.',
      );
    if (offer.label === 'Blocks')
      return t(
        'term.offer.down.Blocks',
        undefined,
        'Want to snap this together with Blocks for a bit? Your work stays safe and you can switch back anytime.',
      );
    if (offer.label === 'Preview')
      return t(
        'term.offer.down.Preview',
        undefined,
        'Want to use Blocks with live code preview for a bit? Your work stays safe and you can switch back anytime.',
      );
    return t(
      'term.offer.down.Guided',
      undefined,
      'Want to try Guided choices for this step? Your work stays safe and you can switch back anytime.',
    );
  }
  if (offer.label === 'Blocks')
    return t(
      'term.offer.up.Blocks',
      undefined,
      'You are cruising through these routes! Want to try building with blocks?',
    );
  if (offer.label === 'Preview')
    return t('term.offer.up.Preview', undefined, 'Nice work! Want to see the live code behind your blocks?');
  if (offer.label === 'Guided')
    return t(
      'term.offer.up.Guided',
      undefined,
      'You are solving these smoothly! Want to try filling in parts of the code?',
    );
  return t('term.offer.up.Code', undefined, 'Ready to edit the whole program yourself?');
}

/** Synchronously determines whether the terminal should render text Code mode (prevents any Cards/Blocks flash for programmers). */
export function isExpertProfile(profile: { age_band?: string | null; experience?: string | null }): boolean {
  return profileRule(profile as Parameters<typeof profileRule>[0]).freeSwitch;
}

export function resolveShowCardsTab(
  profile: { age_band?: string | null; experience?: string | null },
  freePlay: boolean,
  missionIdx: number,
  hasCards: boolean,
): boolean {
  if (isExpertProfile(profile)) return false;
  return !freePlay && missionIdx < 4 && hasCards;
}

export function resolveTextMode(params: {
  profile: { age_band?: string | null; experience?: string | null };
  incompatible: boolean;
  mode: Mode | null;
  hasProgram: boolean;
  readOnly: boolean;
  showCardsTab: boolean;
  textUnlocked: boolean;
  textPref: boolean;
}): boolean {
  if (params.incompatible) return false;
  if (isExpertProfile(params.profile)) return true;
  if (params.mode) return params.mode === 'Code';
  return (
    !params.hasProgram ||
    params.readOnly ||
    !params.showCardsTab ||
    (params.textUnlocked && params.textPref)
  );
}

export function resolveCartTask(params: {
  isCart: boolean;
  hasEditableProgram: boolean;
  freePlay: boolean;
  missionId?: string;
  objectiveId?: string;
}): Task | null {
  if (!params.isCart || !params.hasEditableProgram) return null;
  if (params.freePlay) return 'free-play';
  const exact = pilotTask(params.missionId, params.objectiveId);
  if (exact) return exact;
  if (params.missionId && ADAPTIVE_CHAPTERS[params.missionId]) return 'free-play';
  return null;
}

export function Terminal({ world }: { world: GameWorld }) {
  useLocale();
  const machineId = useGame((s) => s.terminalMachineId);
  const version = useGame((s) => s.version);
  const rewindIndex = useGame((s) => s.rewindIndex);
  const textPref = useGame((s) => s.codeTextMode);
  const toolboxOpen = useGame((s) => s.toolboxOpen);
  const editorInsert = useGame((s) => s.editorInsert);
  const machine = machineId ? world.machine(machineId) : undefined;
  const program = machine?.programId ? world.program(machine.programId) : undefined;
  const textUnlocked = world.flags.has('text_editing');
  const director = useGame((s) => s.director);
  const assistantOpen = useGame((s) => s.assistantOpen);
  const profile = useGame((s) => s.profile);
  const objectiveId = director?.view(world).objectives.find((o) => o.current)?.id;
  const freePlay = director?.s.phase === 'free';
  const isCart = Boolean(machine && (machine.kind === 'hauler' || machine.name.startsWith('Cart-')));
  const task = resolveCartTask({
    isCart,
    hasEditableProgram: Boolean(program && !program.readOnly),
    freePlay,
    missionId: director?.mission?.id,
    objectiveId,
  });
  const key = [task, program?.id, profile.age_band, profile.experience].join('/');
  const [choice, choose] = useState<{ key: string; mode: Mode; world: GameWorld } | null>(null);
  const editableSource = program && !program.readOnly ? program.source : null;
  const cards = editableSource === null ? null : sourceToCards(editableSource);
  const simple = !!task && supportsCards(task);
  const allowCards = !!cards && simple && cardsToSource(cards) === program?.source.trimEnd();
  const structured = !!program && canStructure(program.source);
  const path = director?.s.learningPath;
  const route = task && path ? editorPath(profile, task, path) : null;
  const promoted = route?.promoted && !director?.s.pendingLesson ? route.promoted : undefined;
  const [dismissedPromo, setDismissedPromo] = useState<string | null>(null);
  const promoKey = promoted ? `${key}/${promoted.level}` : null;
  useEffect(() => {
    if (!task || !path || !promoted) return;
    if (syncAutoPromotion(path, profile, task)) {
      useGame.getState().bump();
    }
  }, [task, path, profile, promoted]);
  const unlocked = route?.available ?? [];
  const fits = (m: Mode) => m === 'Code' || (m === 'Cards' ? allowCards : structured);
  const allowed = unlocked.filter(fits);
  // Only the learner's current editor is shown. If the program can no longer be shown as cards
  // (e.g. edited elsewhere), fall back to Blocks rather than leaving no editor.
  const choices: Mode[] = allowed.length > 0 || !unlocked.includes('Cards') || !structured ? allowed : ['Blocks'];
  const preview = !task || !!route?.preview;
  const wanted = task ? (choice?.key === key && choice.world === world ? choice.mode : route?.start) : null;
  const mode = wanted && choices.includes(wanted) ? wanted : (choices[0] ?? null);
  const incompatible = task && !mode;
  useEffect(() => {
    if (!task || !mode || !machine) return;
    visibleEditor.set(world, { machine: machine.id, task, mode });
    return () => {
      visibleEditor.delete(world);
    };
  }, [world, machine, mode, task]);
  if (!machine) return null;
  const missionIdx = director?.s.missionIndex ?? 0;
  const showCardsTab = resolveShowCardsTab(profile, freePlay, missionIdx, Boolean(cards));
  const showHubTab = assistantEnabled();
  // Outside a cart lesson the old Cards/Text view shows. Text only appears once the learner's rung
  // on the ladder reaches Code, so a young learner never gets a text editor by accident.
  const textAllowed = textUnlocked && (!path || editorPath(profile, 'cart-free', path).available.includes('Code'));
  const textMode = resolveTextMode({
    profile,
    incompatible: Boolean(incompatible),
    mode,
    hasProgram: Boolean(program),
    readOnly: Boolean(program?.readOnly),
    showCardsTab,
    textUnlocked: textAllowed,
    textPref,
  });
  const select = (m: Mode) => {
    if (!choices.includes(m)) return;
    choose({ world, key, mode: m });
    useGame.setState({ assistantOpen: false, toolboxOpen: false });
    play('click');
  };
  const attempts = task ? (path?.evidence[task]?.runs ?? 0) : 0;
  const needsHelp = attempts >= 3 || !!machine.runtime?.error;
  const suggestion = needsHelp ? (mode === 'Guided' ? 'Blocks' : mode === 'Code' ? 'Guided' : null) : null;
  const rawOffer = route?.offer;
  const offer =
    rawOffer &&
    !director?.s.pendingLesson &&
    (rawOffer.mode === 'Code' || (rawOffer.mode === 'Cards' ? allowCards : structured))
      ? rawOffer
      : undefined;
  const canReopen = Boolean(!offer && route?.canReopen && !director?.s.pendingLesson);
  const answer = (action: 'accept' | 'later' | 'reopen') => {
    if (!task || !path) return;
    if (action === 'reopen') {
      if (!canReopen) return;
      respond(path, profile, task, 'reopen');
    } else {
      if (!offer) return;
      respond(path, profile, task, action);
      if (action === 'accept') choose({ world, key, mode: offer.mode });
    }
    useGame.getState().bump();
    play('click');
  };
  const showModeTabs = Boolean(
    program && !program.readOnly && ((showCardsTab && textAllowed) || showHubTab),
  );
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
        .toast(
          t(
            'term.cardsCantShow',
            undefined,
            'This code uses words the cards can’t show yet. Keep editing it as text.',
          ),
          'info',
        );
      return;
    }
    useGame.setState({ codeTextMode: toText });
    play('click');
  };
  return (
    <aside className="terminal editor-window" aria-label={t('term.aria', { name: machine.name }, `${machine.name} code`)}>
      {toolboxOpen && textMode && program && !program.readOnly && (
        <Toolbox world={world} context="machine" onInsert={editorInsert} />
      )}
        <TerminalHeader world={world} machine={machine} program={program} />
        {task &&
          mode &&
          !assistantOpen &&
          (mode !== 'Code' || offer || canReopen || suggestion || wanted !== mode || (promoted && dismissedPromo !== promoKey)) && (
          <div className="pilot-coach">
            {mode !== 'Code' && (
              <>
                <strong>{lessonGoal(task, mode)}</strong>{' '}
                {needsHelp || director?.s.hintLevel ? lessonTip(task) : lessonInstruction(mode)}
              </>
            )}
            {promoted && dismissedPromo !== promoKey && (
              <div
                className="pilot-invite"
                role="status"
                aria-label={t('term.promoted.aria', undefined, 'Editor level up')}
              >
                <strong>HUB{profile.name ? '  /  ' + profile.name : ''}</strong>
                {promotedNotice(promoted, choices)}
                <div>
                  <button type="button" onClick={() => setDismissedPromo(promoKey)}>
                    {t('learned.gotIt', undefined, 'Got it')}
                  </button>
                </div>
              </div>
            )}
            {suggestion && choices.includes(suggestion) && (
              <button onClick={() => select(suggestion)}>
                {t('term.getMoreHelp', { mode: modeLabel(suggestion) }, `Get more help · ${suggestion}`)}
              </button>
            )}
            {offer ? (
              <div
                className="pilot-invite"
                role="group"
                aria-label={t('term.hubSuggestionAria', undefined, 'HUB suggestion')}
              >
                <strong>HUB{profile.name ? '  /  ' + profile.name : ''}</strong>
                {offerPrompt(offer)}
                <div>
                  <button onClick={() => answer('accept')}>{t('term.tryIt', undefined, 'Try it')}</button>
                  <button onClick={() => answer('later')}>{t('term.maybeLater', undefined, 'Maybe later')}</button>
                </div>
              </div>
            ) : canReopen ? (
              <button onClick={() => answer('reopen')}>
                {t('term.reviewSuggestion', undefined, 'Review HUB suggestion')}
              </button>
            ) : null}
            {mode === 'Code' && wanted !== mode && (
              <small>{t('term.needsCodeNote', undefined, ' This script needs Code. Your work is preserved.')}</small>
            )}
          </div>
        )}
        {program && !program.readOnly && (!task || mode === 'Code') && (
          <LessonCoach
            world={world}
            program={program}
            coach={coach}
            onInsertHint={(hintLine) => {
              world.flags.add('typed_program');
              const cur = program.source.trimEnd();
              const next = cur ? `${cur}\n${hintLine}\n` : `${hintLine}\n`;
              world.setProgramSource(program.id, next);
              useGame.setState({ codeTextMode: true });
              useGame.getState().bump();
              play('click');
            }}
          />
        )}
        {!incompatible && (mode || showModeTabs) && (
          <div
            className={mode ? 'mode-tabs pilot-tabs' : 'mode-tabs'}
            role="tablist"
            aria-label={t('term.ideViewAria', undefined, 'IDE view')}
          >
            {mode ? (
              choices.map((m) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={!assistantOpen && mode === m}
                  key={m}
                  title={lessonInstruction(m)}
                  className={!assistantOpen && mode === m ? 'on' : ''}
                  onClick={() => select(m)}
                >
                  {modeLabel(m)}
                </button>
              ))
            ) : (
              <>
                {showCardsTab && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!assistantOpen && !textMode}
                    className={!assistantOpen && !textMode ? 'on' : ''}
                    onClick={() => {
                      useGame.setState({ assistantOpen: false });
                      switchMode(false);
                    }}
                  >
                    <Icon name="programs" size={18} /> {t('term.tabCards', undefined, 'Cards')}
                  </button>
                )}
                {(!showCardsTab || textAllowed) && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!assistantOpen && (textMode || !showCardsTab)}
                    className={`${!assistantOpen && (textMode || !showCardsTab) ? 'on' : ''} ${!textPref && textAllowed && showCardsTab ? 'is-new' : ''}`}
                    onClick={() => {
                      useGame.setState({ assistantOpen: false });
                      if (showCardsTab) switchMode(true);
                      else play('click');
                    }}
                  >
                    <Icon name="text" size={18} />{' '}
                    {showCardsTab ? t('term.tabEditText', undefined, 'Edit as text') : t('term.tabCode', undefined, 'Code')}
                  </button>
                )}
              </>
            )}{' '}
            {showHubTab && (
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
            )}
          </div>
        )}
        {incompatible ? (
          <div className="term-empty">
            {t(
              'term.incompatible',
              undefined,
              'This program needs a later editor. Choose another program above. Your work is safe.',
            )}
          </div>
        ) : assistantOpen && showHubTab ? (
          <AssistantChatBody world={world} embedded />
        ) : program ? (
          <>
            {task && mode === 'Blocks' ? (
              <Suspense
                fallback={
                  <div className="term-empty">{t('term.openingBlocks', undefined, 'Opening blocks...')}</div>
                }
              >
                <BlockWorkspace
                  key={key}
                  world={world}
                  program={program}
                  machine={machine}
                  task={task}
                  preview={preview}
                />
              </Suspense>
            ) : task && mode === 'Guided' ? (
              <PilotEditor
                key={key}
                world={world}
                machine={machine}
                program={program}
                task={task}
                preview={preview}
              />
            ) : textMode || !cards ? (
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
                key={key}
                world={world}
                machine={machine}
                program={program}
                preview={preview}
                initial={cards}
                coach={coach}
              />
            )}
            <Controls
              world={world}
              machine={machine}
              program={program}
              task={task}
              mode={mode}
              isExpert={isExpertProfile(profile)}
            />
            {textMode && <Watch world={world} machine={machine} rewindIndex={rewindIndex} />}
          </>
        ) : (
          <div className="term-empty">
            <p>{t('term.noProgramYet', { name: machine.name }, `${machine.name} has no program yet.`)}</p>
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
    useGame.getState().toast(
      t('term.savedToVault', { name: program.name }, `Saved "${program.name}" to Script Vault.`),
      'good',
    );
    useGame.getState().bump();
    play('click');
  };
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const saveAs = () => {
    if (!program || program.readOnly) return;
    setSaveAsName(`${program.name} copy`);
    setSaveAsOpen(true);
    play('click');
  };
  const commitSaveAs = () => {
    if (!program || program.readOnly) return;
    const trimmed = saveAsName.trim();
    if (!trimmed) return;
    program.name = trimmed;
    program.isTemplate = false;
    saveToVault({
      name: program.name,
      source: program.source,
      scope: 'machine',
      isTemplate: false,
    });
    useGame.getState().toast(
      t('term.savedToVault', { name: program.name }, `Saved "${program.name}" to Script Vault.`),
      'good',
    );
    setSaveAsOpen(false);
    useGame.getState().bump();
    play('click');
  };
  return (
    <header className="term-head">
      <div className="term-head-top">
        <div className="term-title">
          <span className={`state-dot sd-${machine.state}`} />
          <div>
            <strong>{displayMachineName(machine.name)}</strong>
            <small>{stateLabel(machine.state)}</small>
          </div>
        </div>
        <button
          className="kit-sq kit-rust"
          onClick={close}
          aria-label={t('term.closeCodeAria', undefined, 'Close code panel')}
          title={t('panel.closeEsc', undefined, 'Close (Esc)')}
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      {program && !program.readOnly && (
        <div className="term-head-tools">
          <ProgramPicker world={world} machine={machine} />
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
          <div className="term-save-bar">
            <span className={`save-pill ${saved ? 'is-saved' : 'is-unsaved'}`}>
              {saved ? t('term.saved', undefined, 'Saved') : t('term.unsaved', undefined, 'Unsaved')}
            </span>
            <button type="button" className="kit kit-cream kit-sm" onClick={saveNow}>
              {t('term.save', undefined, 'Save')}
            </button>
            <button type="button" className="kit kit-cream kit-sm" onClick={saveAs}>
              {t('term.saveAs', undefined, 'Save As')}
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
        t('term.newProgramName', { n: world.programs.length + 1 }, `Program ${world.programs.length + 1}`),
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
    useGame.getState().toast(
      t('term.allHaulersToast', { count: haulers.length }, `All ${haulers.length} haulers now share this program.`),
      'good',
    );
    useGame.getState().bump();
  };
  return (
    <div className="term-program">
      <select
        value={current}
        onChange={(e) => onChange(e.target.value)}
        aria-label={t('term.programAria', undefined, 'Program')}
      >
        {!current && <option value="">{t('term.chooseProgram', undefined, 'Choose a program…')}</option>}
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {displayProgramName(p.name)}
            {p.machineIds.length > 1
              ? t('term.machinesCount', { count: p.machineIds.length }, ` (${p.machineIds.length} machines)`)
              : ''}
          </option>
        ))}
        <option value="__new">{t('term.newProgramOpt', undefined, '+ New program')}</option>
      </select>
      {groupUnlocked && haulers.length > 1 && machine.programId && (
        <button
          className="kit kit-cream kit-sm"
          onClick={assignAll}
          title={t('term.allHaulersTitle', undefined, 'Every working hauler runs this program')}
        >
          {t('term.allHaulersBtn', undefined, 'All haulers')}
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
  'explore-while': 'loops',
};

function LessonCoach({
  world,
  program,
  coach,
  onInsertHint,
}: {
  world: GameWorld;
  program: Program;
  coach: CardCoach | null;
  onInsertHint: (hintLine: string) => void;
}) {
  const director = useGame((s) => s.director);
  const [whyOpen, setWhyOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const view = director?.view(world);
  const activeObj = view?.objectives.find((o) => !o.done);
  if (program.readOnly) return null;

  const objId = activeObj?.id;
  const rawLesson = objId ? CODING_LESSONS[objId] : undefined;
  const lesson =
    rawLesson && objId
      ? {
          ...rawLesson,
          badge: t(`codingLesson.${objId}.badge`, undefined, rawLesson.badge),
          problem:
            objId === 'order' ||
            objId === 'loop' ||
            objId === 'func-define' ||
            objId === 'func-params' ||
            objId === 'func-return'
              ? t(`term.lesson.${objId}.problem`, undefined, rawLesson.problem)
              : t(`codingLesson.${objId}.problem`, undefined, rawLesson.problem),
          concept:
            objId === 'order' || objId === 'loop'
              ? t(`term.lesson.${objId}.concept`, undefined, rawLesson.concept)
              : t(`codingLesson.${objId}.concept`, undefined, rawLesson.concept),
          goal:
            objId === 'order' || objId === 'loop'
              ? t(`term.lesson.${objId}.goal`, undefined, rawLesson.goal)
              : t(`codingLesson.${objId}.goal`, undefined, rawLesson.goal),
          syntaxTip:
            objId === 'order' || objId === 'loop'
              ? t(`term.lesson.${objId}.syntaxTip`, undefined, rawLesson.syntaxTip)
              : t(`codingLesson.${objId}.syntaxTip`, undefined, rawLesson.syntaxTip),
        }
      : undefined;
  const page = objId ? LESSON_PAGE[objId] : undefined;
  const hints = lesson?.hints ?? [];
  const nextHintIdx = hints.findIndex((h) => !program.source.includes(h));
  const hintsUsed = nextHintIdx === -1 ? hints.length : nextHintIdx;

  const whyButton = (
    <button
      className={`coach-why ${whyOpen ? 'on' : ''}`}
      onClick={() => {
        setWhyOpen((o) => !o);
        play('click');
      }}
      aria-expanded={whyOpen}
    >
      {t('term.whyBtn', undefined, 'Why?')}
    </button>
  );

  const docsButton =
    page && pageOpen(world, page) ? (
      <button
        type="button"
        className="coach-docs-btn"
        onClick={() => {
          openLibrary(page, true);
          play('click');
        }}
      >
        <Icon name="library" size={16} />
        <span>{t('term.docsExamples', undefined, 'Docs & Examples')}</span>
      </button>
    ) : null;

  const hintButton =
    hints.length > 0 ? (
      <button
        type="button"
        className="coach-hint-btn"
        disabled={nextHintIdx === -1}
        onClick={() => {
          if (nextHintIdx !== -1) onInsertHint(hints[nextHintIdx]);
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
            ? t('term.allHintsAdded', { total: hints.length }, `All hints added (${hints.length}/${hints.length})`)
            : hintsUsed === 0
              ? t('term.hintBtn', undefined, 'Hint')
              : t(
                  'term.nextHintBtn',
                  { used: hintsUsed, total: hints.length },
                  `Next Hint (${hintsUsed}/${hints.length})`,
                )}
        </span>
      </button>
    ) : null;

  if (coach) {
    return (
      <div
        className={`term-coach coach-${coach.focus ?? 'watch'} ${collapsed ? 'is-collapsed' : ''}`}
        aria-live="polite"
      >
        <div className="coach-head-row">
          <small className="coach-badge">{lesson?.badge ?? t('term.coachFallback', undefined, 'COACH')}</small>
          <button
            type="button"
            className="coach-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
          >
            {collapsed ? t('term.showTip', undefined, 'Show tip ▾') : t('term.hideTip', undefined, 'Hide tip ▴')}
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
            {(docsButton || hintButton) && (
              <div className="term-coach-ex coach-actions-row">
                {docsButton}
                {hintButton}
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
          {collapsed ? t('term.showTip', undefined, 'Show tip ▾') : t('term.hideTip', undefined, 'Hide tip ▴')}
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
          {(docsButton || hintButton) && (
            <div className="term-coach-ex coach-actions-row">
              {docsButton}
              {hintButton}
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
  const assistantLine = useGame((s) => s.assistantHighlightLine);
  const codeLang = useCodeLanguage();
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
      codeLanguage: codeLang,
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
      insertEditorSnippet(v, text);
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
  }, [program.id, program.readOnly, world, codeLang]);

  // Sync external updates (e.g. clicking "Load example" in LessonCoach).
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    syncEditorDoc(v, program.source);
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

  // Assistant highlight: visual only, cleared after a few seconds inside the editor.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const mine = assistantLine !== null && assistantLine.machineId === machine.id;
    if (!mine || !assistantLine) return syncAssistantLineHighlight(v, null, null);
    return syncAssistantLineHighlight(v, assistantLine.line, assistantLine.ts);
  }, [assistantLine, machine.id, program.id, program.readOnly, world]);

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
    insertEditorSnippet(v, snippet);
    play('click');
  };

  const applyQuickFix = (d: Diagnostic) => {
    const v = view.current;
    if (!v || !d.fix) return;
    applyEditorQuickFix(v, d);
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
          <strong>{t('term.legacyCode', undefined, 'Old MERIDIAN code')}</strong>
          {t('term.readOnlyTag', undefined, ' · read only')}
        </div>
      )}
      {!program.readOnly && (
        <div className="term-snippets" aria-label={t('term.snippetsAria', undefined, 'Quick code snippets')}>
          <span className="snip-label">{t('term.learnedLabel', undefined, 'Learned:')}</span>
          {snippets.map((s) => (
            <button
              key={s.label}
              className={`snip-btn ${s.isNew ? 'is-new' : ''}`}
              onClick={() => insertSnippet(s.code)}
            >
              + {codeLang === 'ar' ? (s.label === 'set var' ? 'خلّي متغيّر' : s.label === 'try / error' ? 'جرّب / مشكلة' : s.label === 'function(a, b)' ? 'دالة(أ، ب)' : displayInlineCode(s.label, codeLang)) : s.label}
            </button>
          ))}
          <button
            className={`snip-btn tb-toggle ${useGame.getState().toolboxOpen ? 'is-on' : ''}`}
            onClick={() => {
              useGame.setState({ toolboxOpen: !useGame.getState().toolboxOpen });
              play('click');
            }}
            aria-expanded={useGame.getState().toolboxOpen}
            title={t('term.toolboxTitle', undefined, 'Every command and code word you can use')}
          >
            {t('term.toolbox', undefined, 'Toolbox')}
          </button>
        </div>
      )}
      <div className="term-editor" ref={host} />
      <div className="term-status">
        {program.readOnly ? (
          <span className="ts-warn">
            {t('term.readOnlyMsg', undefined, 'Read only: this is the program the hauler is still following.')}
          </span>
        ) : diagInfo.firstError ? (
          <div className="term-err-box">
            <strong>
              {t(
                'term.syntaxError',
                {
                  line: diagInfo.firstError.line,
                  msg: localizeScriptError(diagInfo.firstError.message),
                },
                `Syntax error on line ${diagInfo.firstError.line}: ${diagInfo.firstError.message}`,
              )}
            </strong>
            <div className="term-err-actions">
              {diagInfo.firstError.fix && (
                <button className="kit kit-amber kit-sm" onClick={() => applyQuickFix(diagInfo.firstError!)}>
                  {t(
                    'term.fixPrefix',
                    { label: localizeQuickFixLabel(diagInfo.firstError.fix.label) },
                    `Fix: ${diagInfo.firstError.fix.label}`,
                  )}
                </button>
              )}
              {diagInfo.errors > 1 && (
                <small>
                  {t(
                    'term.moreIssues',
                    { count: diagInfo.errors - 1 },
                    `+${diagInfo.errors - 1} more issue(s) to fix.`,
                  )}
                </small>
              )}
            </div>
          </div>
        ) : err ? (
          <div className="term-err-box">
            <strong>
              {t(
                'term.stoppedOnLine',
                { line: err.line, msg: localizeScriptError(err.message) },
                `Stopped on line ${err.line}: ${err.message}`,
              )}
            </strong>
            <small>{explainRuntimeError(err.message)}</small>
            {useGame.getState().hubDebugLine?.machineId === machine.id && (
              <small className="hub-dbg-line">
                <b>HUB:</b> {useGame.getState().hubDebugLine!.text}
              </small>
            )}
            {pageForError(world, err.message) && (
              <button
                className="kit kit-cream kit-sm"
                onClick={() => {
                  openLibrary(pageForError(world, err.message)!, true);
                  play('click');
                }}
              >
                <Icon name="library" size={16} /> {t('term.learnWhy', undefined, 'Learn why')}
              </button>
            )}
          </div>
        ) : stale ? (
          <span className="ts-warn">
            {t('term.changedCodeWarn', undefined, 'You changed the code. Press Run to use the new version.')}
          </span>
        ) : diagInfo.warnings > 0 ? (
          <span className="ts-warn">{tp('term.readyWithWarnings', diagInfo.warnings)}</span>
        ) : (
          <span className="ts-ok">{t('term.readyToRun', undefined, 'Ready to run.')}</span>
        )}
      </div>
    </div>
  );
}

function Controls({
  world,
  machine,
  program,
  task,
  mode,
  isExpert,
}: {
  world: GameWorld;
  machine: Machine;
  program: Program;
  task: Task | null;
  mode: Mode | null;
  isExpert: boolean;
}) {
  const rt = machine.runtime;
  const running = machine.state === 'running' && rt && !rt.finished;
  const incomplete =
    visibleEditor.get(world)?.mode === 'Blocks' &&
    program.blockDraft?.source === program.source &&
    program.blockDraft.incomplete;
  const canRun =
    !incomplete && !program.readOnly && machine.state !== 'broken' && machine.state !== 'malfunction';
  const paused = world.paused;
  const needsPredict = shouldPredictBeforeRun(task, mode, isExpert);
  const predictKey = `${task ?? ''}|${program.id}|${program.source}`;
  const [predictOpen, setPredictOpen] = useState(false);
  const [answeredKey, setAnsweredKey] = useState<string | null>(null);
  const [predictNote, setPredictNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [prevPredictKey, setPrevPredictKey] = useState(predictKey);
  if (prevPredictKey !== predictKey) {
    setPrevPredictKey(predictKey);
    setPredictOpen(false);
    setPredictNote(null);
  }
  const executeRun = () => {
    const res = world.runProgram(program.id);
    notifyProactiveRun(world, machine.name, program.source, res.diagnostics);
    if (!res.ok) {
      if (visibleEditor.has(world)) recordRun(world, program);
      useGame
        .getState()
        .toast(
          hasErrors(res.diagnostics)
            ? t('term.fixHighlightedToast', undefined, 'Fix the highlighted lines first.')
            : t('term.cannotRunToast', undefined, 'This machine cannot run right now.'),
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
  const run = () => {
    // No question when the answer is not certain: Run just runs.
    if (needsPredict && task && answeredKey !== predictKey && buildCartPrediction(task, program.source)) {
      setPredictOpen(true);
      setPredictNote(null);
      play('click');
      return;
    }
    executeRun();
  };
  const prediction = predictOpen && task ? buildCartPrediction(task, program.source) : null;
  const answerPrediction = (optionId: string) => {
    if (!prediction) return;
    const picked = prediction.options.find((o) => o.id === optionId);
    const right = prediction.options.find((o) => o.correct);
    setAnsweredKey(predictKey);
    setPredictOpen(false);
    if (picked?.correct) {
      setPredictNote({
        ok: true,
        text: t('term.predict.right', { label: picked.label }, `✓ Right! ${picked.label}`),
      });
    } else {
      setPredictNote({
        ok: false,
        text: t(
          'term.predict.reveal',
          { label: right?.label ?? '' },
          `Actually: ${right?.label ?? ''}. Running so you can watch!`,
        ),
      });
    }
    executeRun();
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
    <>
      {prediction && (
        <div
          className="pilot-predict"
          role="group"
          aria-label={t('term.predict.aria', undefined, 'Predict before running')}
        >
          <div className="pilot-predict-head">
            <strong>{t('term.predict.head', undefined, 'Before you run — what will the cart do?')}</strong>
          </div>
          <p className="pilot-predict-note">{prediction.prompt}</p>
          <div className="bt-chip-row">
            {prediction.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="snip-btn"
                onClick={() => answerPrediction(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!prediction && predictNote && (
        <div className="pilot-predict" role="status">
          <p className={`pilot-predict-note ${predictNote.ok ? 'is-ok' : 'is-reveal'}`}>
            {predictNote.text}
          </p>
        </div>
      )}
      <div
        className="term-controls"
        role="toolbar"
        aria-label={t('term.controlsAria', undefined, 'Program controls')}
      >
        <button
          className="kit kit-teal run-btn"
          onClick={run}
          disabled={!canRun}
          title={t('term.runTitle', undefined, 'Run from the first line')}
        >
          <Icon name={running ? 'repeat' : 'play'} size={20} />
          {running ? t('term.restart', undefined, 'Restart') : t('term.run', undefined, 'Run')}
        </button>
        <button
          className="kit kit-cream"
          onClick={togglePause}
          title={t('term.pauseTitle', undefined, 'Pause or resume the world (Space)')}
        >
          <Icon name={paused ? 'play' : 'pause'} size={18} />
          {paused ? t('term.resume', undefined, 'Resume') : t('term.pause', undefined, 'Pause')}
        </button>
        <button
          className="kit kit-cream"
          onClick={step}
          disabled={!canRun}
          title={t('term.stepTitle', undefined, 'Run one line, then pause')}
        >
          <Icon name="step" size={18} />
          {t('term.step', undefined, 'Step')}
        </button>
        <button
          className="kit kit-cream"
          onClick={stop}
          disabled={!rt}
          title={t('term.stopTitle', undefined, 'Stop this machine')}
        >
          <Icon name="stop" size={18} />
          {t('term.stop', undefined, 'Stop')}
        </button>
      </div>
    </>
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
  const codeLang = useCodeLanguage();
  const rt = machine.runtime;
  const history = rt?.history ?? [];
  const entry = rewindIndex !== null ? history[rewindIndex] : undefined;
  const listRef = useRef<HTMLOListElement>(null);
  const source = (machine.programId ? world.program(machine.programId)?.source : undefined) ?? '';
  const sourceLines = useMemo(() => displayCode(source, codeLang).split('\n'), [source, codeLang]);
  const recent = useMemo(() => history.slice(-6).reverse(), [history, history.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const vars: Array<[string, string]> = entry
    ? Object.entries(entry.vars).map(([k, v]) => [watchName(k, codeLang), watchValue(v, codeLang)])
    : rt
      ? [...rt.vars.entries()].map(([k, v]) => [watchName(k, codeLang), watchValue(v, codeLang)])
      : [];
  const cargo = entry ? entry.object.cargo : machine.cargo;
  const cargoKind = entry ? entry.object.cargoKind : machine.cargoKind;
  const target = entry ? entry.object.target : machine.target;

  const onRewind = (value: number) => {
    if (!world.paused) world.paused = true;
    useGame.setState({ rewindIndex: value >= history.length - 1 ? null : value });
    world.flags.add('used_rewind');
  };

const ARABIC_RUN_RE =
  /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF][\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF0-9_\u0640\u0660-\u0669]*)/g;

/** Isolates Arabic runs in LTR Watch code/values without mutating the underlying source text. */
function renderBidiIsolated(text: string): React.ReactNode {
  if (!ARABIC_RUN_RE.test(text)) return text;
  ARABIC_RUN_RE.lastIndex = 0;
  return text.split(ARABIC_RUN_RE).map((part, idx) =>
    idx % 2 === 1 ? (
      <bdi key={idx} dir="rtl">
        {part}
      </bdi>
    ) : (
      part
    ),
  );
}

  return (
    <section className="term-watch" aria-label={t('term.watch.aria', undefined, 'Watch')}>
      <div className="watch-grid">
        <div>
          <label>{t('term.watch.line', undefined, 'Line')}</label>
          <b>{entry ? entry.line : rt?.currentLine || '–'}</b>
        </div>
        <div>
          <label>{t('term.watch.cargo', undefined, 'Cargo')}</label>
          <b>
            {cargo}/{machine.capacity}{' '}
            {cargoKind ? t(`resource.${cargoKind}`, undefined, RESOURCE_LABEL[cargoKind]) : ''}
          </b>
        </div>
        <div>
          <label>{t('term.watch.headingTo', undefined, 'Heading to')}</label>
          <b>{target ? displayPlace(target, codeLang) : '–'}</b>
        </div>
        <div>
          <label>{t('term.watch.trips', undefined, 'Trips')}</label>
          <b>{machine.stats.trips}</b>
        </div>
      </div>
      {vars.length > 0 && (
        <div className="watch-vars">
          {vars.map(([k, v]) => (
            <span key={k} className="var-chip">
              <bdi>{k}</bdi> = <b>{renderBidiIsolated(v)}</b>
            </span>
          ))}
        </div>
      )}
      {history.length > 1 && (
        <div className="rewind">
          <label htmlFor="rewind-slider">
            {entry
              ? t(
                  'term.watch.rewindStep',
                  { step: rewindIndex! + 1, total: history.length },
                  `Rewind · step ${rewindIndex! + 1} of ${history.length}`,
                )
              : t('term.watch.rewindLive', undefined, 'Rewind · live')}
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
      <ol className="history" ref={listRef} aria-label={t('term.watch.recentAria', undefined, 'Recent lines')}>
        {(entry ? [entry] : recent).map((h) => (
          <li key={h.seq}>
            <span className="h-line">{h.line}</span>
            <code className="h-code">{renderBidiIsolated(sourceLines[h.line - 1]?.trim() ?? '')}</code>
            {h.result !== 'done' && (
              <span className="h-result">{renderBidiIsolated(watchResult(h.result, codeLang))}</span>
            )}
          </li>
        ))}
        {history.length === 0 && (
          <li className="muted">
            {t('term.watch.empty', undefined, 'Run or Step the program to see each line here.')}
          </li>
        )}
      </ol>
    </section>
  );
}
