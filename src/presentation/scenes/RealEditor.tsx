import type { WorkspaceSvg } from 'blockly/core';
import { useEffect, useLayoutEffect } from 'react';
import type { LearnerProfile } from '../../game/assistant/profile';
import { setCodeLanguage } from '../../game/i18n';
import { routeKey, type Level } from '../../game/learningPath';
import type { BuildingType } from '../../game/sim/defs';
import type { GameWorld } from '../../game/sim/world';
import { useGame } from '../../game/store';
import { BuildingTerminal } from '../../game/ui/terminals/BuildingTerminal';
import { Terminal } from '../../game/ui/terminals/Terminal';
import { Kid } from '../paper/Doodles';
import { useDeck } from '../deck';
import { buildingOf, cartOf, stage } from '../stage/director';
import { at } from './kit';

export const WHO = {
  kid: { name: 'عمرو', age_band: 'under_10', experience: 'first_time' },
  adult: { name: 'أحمد', age_band: '18_plus', experience: 'first_time' },
  pro: { name: 'أحمد', age_band: '18_plus', experience: 'programmer' },
} satisfies Record<string, LearnerProfile>;

type Director = NonNullable<ReturnType<typeof useGame.getState>['director']>;

/** The stage is a Free Play city; for the 16-material job the terminal must know it is in chapter 3. */
function inLesson(director: Director, objective: string): Director {
  return Object.create(director, {
    s: {
      value: { ...director.s, phase: 'mission', missionIndex: 2, hintLevel: 0, pendingLesson: undefined },
    },
    mission: { value: { id: '3' } },
    view: {
      value: (w: GameWorld) => ({
        ...director.view(w),
        objectives: [{ id: objective, current: true, text: '' }],
      }),
    },
  }) as Director;
}

/**
 * The game's own code terminal, open on the cart that is driving behind it. Nothing here is drawn for
 * the talk: the learner and their level pick the editor exactly as they do in the game, the running
 * step lights up, and the presenter can edit and press Run.
 */
export interface EditorProps {
  who: keyof typeof WHO;
  /** 0 cards, 1 blocks, 2 blocks with code, 3 guided code, 4 code. */
  level: Level;
  arabic?: boolean;
  /** The program turns over line by line when it appears. */
  flip?: boolean;
  /** The line to look at, before and after the program is replaced on the slide. */
  lit?: [number, number];
  /** More lines than fit at the usual size. */
  long?: boolean;
  /** Objective id of the chapter 3 lesson the program belongs to; without it, Free Play. */
  lesson?: 'loop';
  /** Opens the code of this building instead of the cart's. */
  building?: BuildingType;
}

const LOOK = [
  'direction',
  'unicode-bidi',
  'text-align',
  'padding',
  'font',
  'color',
  'display',
  'white-space',
] as const;

/** A still copy of the open program, taken while the page is still set for Arabic. */
function copyCode(): HTMLElement | null {
  const now = document.querySelector<HTMLElement>('.pz-real .cm-content');
  if (!now) return null;
  const { k, x, y } = useDeck.getState().fit;
  const r = now.getBoundingClientRect();
  const old = now.cloneNode(true) as HTMLElement;
  const from = [now, ...now.querySelectorAll<HTMLElement>('*')];
  [old, ...old.querySelectorAll<HTMLElement>('*')].forEach((n, i) => {
    const c = getComputedStyle(from[i]);
    for (const p of LOOK) n.style.setProperty(p, c.getPropertyValue(p));
  });
  old.className = 'pz-old';
  old.removeAttribute('contenteditable');
  Object.assign(old.style, {
    left: `${(r.left - x) / k}px`,
    top: `${(r.top - y) / k}px`,
    width: `${r.width / k}px`,
  });
  return old;
}
let arabicCode: HTMLElement | null = null;

/** The Arabic lines leave one by one while the English ones come in: a move made for the slide. */
function foldAway(): void {
  const old = arabicCode;
  if (!old) return;
  document.querySelector('.pz-window')?.append(old);
  window.setTimeout(() => old.remove(), 4200);
}

export function RealEditor({
  who,
  level,
  arabic = false,
  lesson,
  building,
  flip = false,
  lit,
  long,
}: EditorProps) {
  const edits = useDeck((s) => s.edits);
  const open = useGame((s) => s.terminalMachineId !== null || s.terminalBuildingId !== null);
  useLayoutEffect(() => {
    const w = stage.world;
    if (!w) return;
    if (flip) foldAway();
    arabicCode = null;
    useDeck.setState({ edits: 0 });
    const { director, settings } = useGame.getState();
    const profile = WHO[who];
    const path = director?.s.learningPath;
    if (path) {
      // `handledTask`: a brand new idea normally starts one rung lower; the talk shows the rung it names.
      const key = routeKey(profile);
      path.decisions[key] = { ...path.decisions[key], level, handledTask: lesson ?? 'cart-free' };
    }
    w.flags.add('text_editing');
    w.flags.add('cart_block_intro');
    w.library.add('loops');
    setCodeLanguage(arabic ? 'ar' : 'en');
    document.documentElement.style.setProperty('--ui-scale', '1.55');
    document.documentElement.classList.toggle('is-ar-code', arabic);
    useGame.setState({
      profile,
      terminalMachineId: building ? null : cartOf(w).id,
      terminalBuildingId: building ? (buildingOf(building)?.id ?? null) : null,
      assistantOpen: false,
      toolboxOpen: false,
      director: director && lesson ? inLesson(director, lesson) : director,
      codeTextMode: level === 4,
      settings: { ...settings, codeLanguage: arabic ? 'ar' : 'en' },
    });
    return () => {
      // Moving on before the lines finish turning must not leave them over the next slide.
      document.querySelectorAll('.pz-old').forEach((n) => n.remove());
      if (arabic) arabicCode = copyCode();
      setCodeLanguage('en');
      document.documentElement.classList.remove('is-ar-code');
      document.documentElement.style.setProperty('--ui-scale', '1');
      useGame.setState((s) => ({
        terminalMachineId: null,
        terminalBuildingId: null,
        director,
        toolboxOpen: false,
        assistantOpen: false,
        settings: { ...s.settings, codeLanguage: 'en' },
      }));
    };
  }, [who, level, arabic, lesson, building, flip]);
  // Blocks open at a size made for a desk; the back row needs them bigger.
  useEffect(() => {
    if (level < 1 || level > 3) return;
    const id = window.setInterval(() => {
      void import('blockly/core').then((B) => {
        const ws = B.getMainWorkspace() as WorkspaceSvg | null;
        const top = ws?.getTopBlocks(true)[0];
        if (!ws?.rendered || !top) return;
        window.clearInterval(id);
        // As large as possible with the whole program in view.
        const view = ws.getMetricsManager().getViewMetrics();
        const b = ws.getBlocksBoundingBox();
        ws.setScale(Math.min(1.2, (view.height - 24) / (b.bottom - b.top)));
        ws.centerOnBlock(top.id);
        ws.scroll(ws.scrollX, 12 - b.top * ws.scale);
      });
    }, 150);
    return () => window.clearInterval(id);
  }, [level]);
  if (!open || !stage.world) return null;
  return (
    <div className={`pz-real is-l${level} ${flip || edits ? 'is-flip' : ''} ${long ? 'is-long' : ''}`}>
      {lit && (
        <style>{`.pz-real .cm-line:nth-child(${lit[edits ? 1 : 0]}) { box-shadow: inset 0 0 0 4px var(--ui-amber); border-radius: 8px; }`}</style>
      )}
      {building ? <BuildingTerminal world={stage.world} /> : <Terminal key={edits} world={stage.world} />}
    </div>
  );
}

/** The same jacket from the first slide, next to the line of code that says the same thing. */
export function Jacket() {
  return (
    <div className="pz-note is-jacket" style={at(0.5)}>
      <svg viewBox="-140 -170 280 510">
        <Kid at={-5} jacket jacketAt={0.9} />
      </svg>
      <p>
        <mark>لو</mark> الدنيا برد،
        <br />
        البس الجاكيت
      </p>
    </div>
  );
}
