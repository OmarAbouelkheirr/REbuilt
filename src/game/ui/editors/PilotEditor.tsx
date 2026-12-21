import { useState } from 'react';
import { displayCode, displayInlineCode, t, useCodeLanguage, useLocale } from '../../i18n';
import { useGame } from '../../store';
import type { GameWorld } from '../../sim/world';
import type { Machine, Program } from '../../sim/types';
import {
  applyGuidedChoice,
  guardDrop,
  guidedChoice,
  repeatRoute,
  swapSteps,
  type GuidedHelperId,
  type Task,
} from './pilot';
import { constructionSites, isErrorTask, isFunctionTask, isListTask, toolTask } from './blockProgram';
import { localizeScriptError } from './scriptErrorI18n';
import '../styles/pilot.css';

const actions = ['go to scrap pile', 'pick up materials', 'go to hub', 'drop all'];
const siteActions = ['go to scraps', 'go to building site', ...actions];
const functionLines: Record<string, string[]> = {
  'func-define': ['bring_scrap()', 'go to warehouse', ...actions],
  'func-params': [
    'go to source',
    'go to dest',
    'haul("scrap pile", "warehouse")',
    'haul("east scrap pile", "warehouse")',
    'go to warehouse',
    ...actions,
  ],
  'func-return': [
    'set dest to pick_dest()',
    'haul("scrap pile", dest)',
    'haul("east scrap pile", dest)',
    'haul("scrap pile", "warehouse")',
    'go to source',
    'go to dest',
    ...actions,
  ],
};
const listLines: Record<string, string[]> = {
  'use-lists': [
    'set piles to ["scrap pile", "east scrap pile"]',
    'haul(pile, "warehouse")',
    'haul(pile, dest)',
    'go to pile',
    'go to warehouse',
    ...actions,
  ],
  'grow-list': [
    'set piles to ["scrap pile", "east scrap pile", "north scrap pile"]',
    'haul(pile, "warehouse")',
    'haul(pile, dest)',
    'go to pile',
    'go to north scrap pile',
    'go to warehouse',
    ...actions,
  ],
  'list-sites': [
    'haul("north scrap pile", site)',
    'go to north scrap pile',
    'go to site',
    ...actions,
  ],
};
const errorLines = [
  'set piles to ["roadside scrap", "scrap pile", "east scrap pile"]',
  'say "Skipping empty pile"',
  'haul(pile, "warehouse")',
  'haul(pile, dest)',
  'go to roadside scrap',
  'go to pile',
  'go to warehouse',
  'wait 2 seconds',
  ...actions,
];
const counters = [
  'set trips to 0',
  'set trips to 1',
  'set trips to trips + 1',
  'say trips',
  'say "Trip done!"',
];
export function PilotEditor({
  world,
  program,
  machine,
  task,
  preview = true,
}: {
  world: GameWorld;
  program: Program;
  machine: Machine;
  task: Task;
  preview?: boolean;
}) {
  useLocale();
  const codeLang = useCodeLanguage();
  const [history, setHistory] = useState<string[]>([]);
  const [activeChoice, setActiveChoice] = useState<GuidedHelperId | null>(null);
  const [choiceFeedback, setChoiceFeedback] = useState<string | null>(null);
  const source = program.source;
  const rows = source.split('\n');
  const rt = machine.runtime;
  const active = rt?.error?.line ?? (rt && !rt.finished ? rt.currentLine : 0);
  const commit = (next: string) => {
    if (next === source) return;
    setHistory((h) => [...h.slice(-29), source]);
    program.isTemplate = false;
    world.setProgramSource(program.id, next);
    useGame.getState().bump();
  };
  const replace = (i: number, line: string) => commit(rows.map((l, j) => (i === j ? line : l)).join('\n'));
  const hasLoop = rows.some((l) => l.trim().startsWith('repeat '));
  const hasForEach = rows.some((l) => l.trim().startsWith('for each '));
  const hasList = rows.some((l) => /^set [A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A\p{Mn}]* to \[/u.test(l.trim()));
  const hasTry = rows.some((l) => l.trim() === 'try:');
  const guard = rows.some((l) => l.trim() === 'if hub is full:');
  const fn = isFunctionTask(task);
  const list = isListTask(task);
  const err = isErrorTask(task);
  const hasFunction = rows.some((l) => l.startsWith('function '));
  // Requests borrow the lines of the lesson they build on; helpers below stay keyed on `task`.
  const base = toolTask(task);
  // Only sites the player has actually placed (F22): no made-up names.
  const sites = constructionSites(world);
  const siteList = 'set sites to [' + sites.map((s) => JSON.stringify(s)).join(', ') + ']';
  const commands = isFunctionTask(base)
    ? functionLines[base]
    : base === 'list-sites'
      ? [...(sites.length ? [siteList] : []), ...listLines['list-sites'], ...sites.map((s) => 'go to ' + s)]
      : isListTask(base)
        ? listLines[base]
      : isErrorTask(base)
        ? errorLines
        : task === 'variables'
          ? ['go to east scrap pile', ...actions, ...counters]
          : task === 'conditions'
            ? [...actions, 'stop', 'wait 2 seconds']
            : task === 'order' || task === 'loop'
              ? actions
              : siteActions;
  const openChoice = (id: GuidedHelperId) => {
    setActiveChoice((cur) => (cur === id ? null : id));
    setChoiceFeedback(null);
  };
  const pickOption = (id: GuidedHelperId, optionId: string) => {
    const res = applyGuidedChoice(id, optionId, source, sites);
    if (!res.ok) {
      setChoiceFeedback(res.reason);
      return;
    }
    setActiveChoice(null);
    setChoiceFeedback(null);
    commit(res.next);
  };
  const currentChoice = activeChoice ? guidedChoice(activeChoice, sites) : null;
  return (
    <div className="pilot-work guided">
      <div className="pilot-tools">
        {task === 'func-define' && !hasFunction && (
          <button
            className={activeChoice === 'func-define' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'func-define'}
            onClick={() => openChoice('func-define')}
          >
            {t('pilot.choice.func-define.btn', undefined, '+ Turn route into a function')}
          </button>
        )}
        {task === 'func-params' && hasFunction && !/^function \w+\(\w/m.test(source) && (
          <button
            className={activeChoice === 'func-params' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'func-params'}
            onClick={() => openChoice('func-params')}
          >
            {t('pilot.choice.func-params.btn', undefined, '+ Give the function inputs')}
          </button>
        )}
        {task === 'func-return' && !source.includes('function pick_dest') && (
          <button
            className={activeChoice === 'func-return' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'func-return'}
            onClick={() => openChoice('func-return')}
          >
            {t('pilot.choice.func-return.btn', undefined, '+ Add pick_dest()')}
          </button>
        )}
        {task === 'use-lists' && !hasList && (
          <button
            className={activeChoice === 'piles-list' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'piles-list'}
            onClick={() => openChoice('piles-list')}
          >
            {t('pilot.choice.piles-list.btn', undefined, '+ Add piles list')}
          </button>
        )}
        {task === 'use-lists' && !hasForEach && (
          <button
            className={activeChoice === 'piles-loop' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'piles-loop'}
            onClick={() => openChoice('piles-loop')}
          >
            {t('pilot.choice.piles-loop.btn', undefined, '+ Add for each loop')}
          </button>
        )}
        {task === 'grow-list' && !source.includes('north scrap pile') && (
          <button
            className={activeChoice === 'grow-list' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'grow-list'}
            onClick={() => openChoice('grow-list')}
          >
            {t('pilot.choice.grow-list.btn', undefined, '+ Add "north scrap pile" to list')}
          </button>
        )}
        {task === 'list-sites' && sites.length > 0 && !source.includes('set sites to [') && (
          <button
            className={activeChoice === 'sites-list' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'sites-list'}
            onClick={() => openChoice('sites-list')}
          >
            {t('pilot.choice.sites-list.btn', undefined, '+ Add sites list')}
          </button>
        )}
        {task === 'list-sites' && !source.includes('for each site in sites:') && (
          <button
            className={activeChoice === 'sites-loop' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'sites-loop'}
            onClick={() => openChoice('sites-loop')}
          >
            {t('pilot.choice.sites-loop.btn', undefined, '+ Add for each site loop')}
          </button>
        )}
        {err && !hasTry && (
          <button
            className={activeChoice === 'try-error' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'try-error'}
            onClick={() => openChoice('try-error')}
          >
            {t('pilot.choice.try-error.btn', undefined, '+ Wrap in try / on error')}
          </button>
        )}
        {err && !hasList && (
          <button
            className={activeChoice === 'piles-list' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'piles-list'}
            onClick={() => openChoice('piles-list')}
          >
            {t('pilot.choice.piles-list.btn', undefined, '+ Add piles list')}
          </button>
        )}
        {err && hasList && !hasForEach && (
          <button
            className={activeChoice === 'piles-loop' ? 'is-active' : undefined}
            aria-expanded={activeChoice === 'piles-loop'}
            onClick={() => openChoice('piles-loop')}
          >
            {t('pilot.choice.piles-loop.btn', undefined, '+ Add for each loop')}
          </button>
        )}
        {task !== 'order' && !fn && !list && !err && !hasLoop && (
          <button onClick={() => commit(repeatRoute(source, 2))}>
            {t('pilot.btn.repeatRoute', undefined, '+ Repeat route')}
          </button>
        )}
        {task === 'variables' && (
          <>
            <button onClick={() => commit('set trips to 0\n' + source)}>
              {t('pilot.btn.startCounter', undefined, '+ Start counter')}
            </button>
            <button
              onClick={() => {
                const lines = [...rows];
                const i = lines.findIndex((l) => l.trim() === 'drop all');
                lines.splice(
                  i < 0 ? lines.length : i + 1,
                  0,
                  (hasLoop ? '    ' : '') + 'set trips to trips + 1',
                );
                commit(lines.join('\n'));
              }}
            >
              {t('pilot.btn.countTrip', undefined, '+ Count trip')}
            </button>
          </>
        )}
        {task === 'conditions' && !guard && (
          <select
            aria-label={t('pilot.cond.aria', undefined, 'If Hub is full')}
            value=""
            disabled={!rows.some((l) => l.trim() === 'drop all')}
            onChange={(e) => {
              const i = rows.findIndex((l) => l.trim() === 'drop all');
              replace(
                i,
                guardDrop(rows[i].match(/^ */)![0], e.target.value === 'stop' ? 'stop' : 'wait 2 seconds'),
              );
            }}
          >
            <option value="" disabled>
              {t('pilot.cond.placeholder', undefined, 'If Hub is full, choose an action...')}
            </option>
            <option value="stop">{t('pilot.cond.stop', undefined, 'Stop, else drop')}</option>
            <option value="wait">{t('pilot.cond.wait', undefined, 'Wait 2 seconds, else drop')}</option>
          </select>
        )}
        <button
          disabled={!history.length}
          onClick={() => {
            world.setProgramSource(program.id, history[history.length - 1]);
            setHistory(history.slice(0, -1));
            setActiveChoice(null);
            setChoiceFeedback(null);
            useGame.getState().bump();
          }}
        >
          {t('pilot.btn.undo', undefined, '↶ Undo')}
        </button>
        {currentChoice && (
          <div className="pilot-choice" role="group" aria-label={currentChoice.prompt}>
            <div className="pilot-choice-head">
              <strong>{currentChoice.prompt}</strong>
              <button
                type="button"
                aria-label={t('pilot.choice.closeAria', undefined, 'Close choice')}
                onClick={() => {
                  setActiveChoice(null);
                  setChoiceFeedback(null);
                }}
              >
                &times;
              </button>
            </div>
            <div className="pilot-choice-options">
              {currentChoice.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => pickOption(currentChoice.id, opt.id)}
                >
                  {/[\u0621-\u064A]/.test(opt.label) ? opt.label : displayInlineCode(opt.label, codeLang)}
                </button>
              ))}
            </div>
            {choiceFeedback && (
              <p className="pilot-choice-feedback" role="status">
                {choiceFeedback}
              </p>
            )}
          </div>
        )}
      </div>
      {rows.map((raw, i) => {
        const line = raw.trim(),
          indent = raw.slice(0, raw.length - line.length);
        if (!line || line.startsWith('#')) return <small key={i}>{displayCode(line, codeLang)}</small>;
        const header = line.endsWith(':');
        const repeat = line.match(/^repeat (\d+)/);
        const options = [...new Set([...commands, line])];
        const move = (j: number) => commit(swapSteps(source, i, j));
        const remove = () => commit(rows.filter((_, j) => j !== i).join('\n'));
        const kind = header ? 'flow' : line.startsWith('set') || line.startsWith('say') ? 'memory' : 'action';
        const prefix = line.startsWith('set trips to ')
          ? 'set trips to '
          : line.startsWith('go to ')
            ? 'go to '
            : line.startsWith('say ')
              ? 'say '
              : '';
        return (
          <div
            key={i}
            className={'pilot-row ' + kind + (active === i + 1 ? ' current' : '')}
            style={codeLang === 'ar' ? { marginRight: indent.length * 4 } : { marginLeft: indent.length * 4 }}
          >
            <span>{i + 1}</span>
            {repeat ? (
              <>
                {codeLang === 'ar' ? 'كرّر ' : 'repeat '}
                <select
                  aria-label={t('pilot.tripCountAria', undefined, 'Trip count')}
                  value={repeat[1]}
                  onChange={(e) => replace(i, indent + 'repeat ' + e.target.value + ' times:')}
                >
                  {[...new Set(['1', '2', '3', '4', '5', '6', '8', repeat[1]])].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>{' '}
                {codeLang === 'ar'
                  ? Number(repeat[1]) >= 3 && Number(repeat[1]) <= 10
                    ? 'مرات:'
                    : 'مرة:'
                  : 'times:'}
              </>
            ) : header ? (
              displayCode(line, codeLang)
            ) : (
              <>
                {codeLang === 'ar' ? '' : prefix}
                <select
                  aria-label={t('pilot.stepAria', { n: i + 1 }, 'Step ' + (i + 1))}
                  value={line}
                  onChange={(e) => replace(i, indent + e.target.value)}
                >
                  {options
                    .filter((v) => v.startsWith(prefix))
                    .map((v) => (
                      <option key={v} value={v}>
                        {codeLang === 'ar' ? displayCode(v, codeLang) : v.slice(prefix.length)}
                      </option>
                    ))}
                </select>
                {[-1, 1].map((d) => (
                  <button
                    key={d}
                    aria-label={
                      d < 0
                        ? t('pilot.moveStepUpAria', { n: i + 1 }, 'Move step ' + (i + 1) + ' up')
                        : t('pilot.moveStepDownAria', { n: i + 1 }, 'Move step ' + (i + 1) + ' down')
                    }
                    disabled={swapSteps(source, i, i + d) === source}
                    onClick={() => move(i + d)}
                  >
                    {d < 0 ? '↑' : '↓'}
                  </button>
                ))}
                <button
                  aria-label={t('pilot.removeStepAria', { n: i + 1 }, 'Remove step ' + (i + 1))}
                  onClick={remove}
                >
                  &times;
                </button>
              </>
            )}
          </div>
        );
      })}
      <select
        aria-label={t('pilot.addStepAria', undefined, 'Add step')}
        value=""
        onChange={(e) =>
          commit(
            source +
              (source ? '\n' : '') +
              ((hasLoop || hasForEach || hasTry) && !fn ? '    ' : '') +
              e.target.value,
          )
        }
      >
        <option value="" disabled>
          {t('pilot.addStepOpt', undefined, '+ Add step')}
        </option>
        {commands.map((c) => (
          <option key={c} value={c}>
            {displayCode(c, codeLang)}
          </option>
        ))}
      </select>
      {rt?.error && <p role="alert">{localizeScriptError(rt.error.message)}</p>}
      {preview && (
        <details open className="code-peek">
          <summary>{t('blocks.liveCode', undefined, 'Live code')}</summary>
          <pre>
            {displayCode(source, codeLang)
              .split('\n')
              .map((line, i) => (
                <span key={i} className={active === i + 1 ? 'is-on' : ''}>
                  {line}
                  {'\n'}
                </span>
              ))}
          </pre>
        </details>
      )}
    </div>
  );
}
