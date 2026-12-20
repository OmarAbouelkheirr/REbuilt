import { useState } from 'react';
import { useGame } from '../store';
import type { GameWorld } from '../sim/world';
import type { Machine, Program } from '../sim/types';
import {
  addInputs,
  addList,
  addPickDest,
  addToList,
  guardDrop,
  repeatRoute,
  routeToFunction,
  swapSteps,
  wrapInForEach,
  wrapInTry,
  type Task,
} from './pilot';
import { isErrorTask, isFunctionTask, isListTask } from './blockProgram';
import './pilot.css';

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
    'set sites to ["solar 2 site", "shelter 3 site"]',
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
  const [history, setHistory] = useState<string[]>([]);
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
  const hasList = rows.some((l) => /^set [A-Za-z_]\w* to \[/.test(l.trim()));
  const hasTry = rows.some((l) => l.trim() === 'try:');
  const guard = rows.some((l) => l.trim() === 'if hub is full:');
  const fn = isFunctionTask(task);
  const list = isListTask(task);
  const err = isErrorTask(task);
  const hasFunction = rows.some((l) => l.startsWith('function '));
  const commands = fn
    ? functionLines[task]
    : list
      ? listLines[task]
      : err
        ? errorLines
        : task === 'variables'
          ? ['go to east scrap pile', ...actions, ...counters]
          : task === 'conditions'
            ? [...actions, 'stop', 'wait 2 seconds']
            : task === 'order' || task === 'loop'
              ? actions
              : siteActions;
  return (
    <div className="pilot-work guided">
      <div className="pilot-tools">
        {task === 'func-define' && !hasFunction && (
          <button onClick={() => commit(routeToFunction(source))}>+ Turn route into a function</button>
        )}
        {task === 'func-params' && hasFunction && !/^function \w+\(\w/m.test(source) && (
          <button onClick={() => commit(addInputs(source))}>+ Give the function inputs</button>
        )}
        {task === 'func-return' && !source.includes('function pick_dest') && (
          <button onClick={() => commit(addPickDest(source))}>+ Add pick_dest()</button>
        )}
        {task === 'use-lists' && !hasList && (
          <button onClick={() => commit(addList(source, 'piles', ['scrap pile', 'east scrap pile']))}>
            + Add piles list
          </button>
        )}
        {task === 'use-lists' && !hasForEach && (
          <button onClick={() => commit(wrapInForEach(source, 'pile', 'piles'))}>+ Add for each loop</button>
        )}
        {task === 'grow-list' && !source.includes('north scrap pile') && (
          <button onClick={() => commit(addToList(source, 'north scrap pile'))}>
            + Add &quot;north scrap pile&quot; to list
          </button>
        )}
        {task === 'list-sites' && !source.includes('set sites to [') && (
          <button onClick={() => commit(addList(source, 'sites', ['solar 2 site', 'shelter 3 site']))}>
            + Add sites list
          </button>
        )}
        {task === 'list-sites' && !source.includes('for each site in sites:') && (
          <button onClick={() => commit(wrapInForEach(source, 'site', 'sites'))}>
            + Add for each site loop
          </button>
        )}
        {err && !hasTry && (
          <select
            aria-label="Choose a recovery action"
            value=""
            onChange={(e) =>
              commit(
                wrapInTry(source, e.target.value === 'wait' ? 'wait 2 seconds' : 'say "Skipping empty pile"'),
              )
            }
          >
            <option value="" disabled>
              Wrap in try / on error...
            </option>
            <option value="say">On error, say ?Skipping empty pile?</option>
            <option value="wait">On error, wait 2 seconds</option>
          </select>
        )}
        {err && !hasList && (
          <button onClick={() => commit(addList(source, 'piles', ['scrap pile', 'east scrap pile']))}>
            + Add piles list
          </button>
        )}
        {err && hasList && !hasForEach && (
          <button onClick={() => commit(wrapInForEach(source, 'pile', 'piles'))}>+ Add for each loop</button>
        )}
        {task !== 'order' && !fn && !list && !err && !hasLoop && (
          <button onClick={() => commit(repeatRoute(source, 2))}>+ Repeat route</button>
        )}
        {task === 'variables' && (
          <>
            <button onClick={() => commit('set trips to 0\n' + source)}>+ Start counter</button>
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
              + Count trip
            </button>
          </>
        )}
        {task === 'conditions' && !guard && (
          <select
            aria-label="If Hub is full"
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
              If Hub is full, choose an action...
            </option>
            <option value="stop">Stop, else drop</option>
            <option value="wait">Wait 2 seconds, else drop</option>
          </select>
        )}
        <button
          disabled={!history.length}
          onClick={() => {
            world.setProgramSource(program.id, history[history.length - 1]);
            setHistory(history.slice(0, -1));
            useGame.getState().bump();
          }}
        >
          ↶ Undo
        </button>
      </div>
      {rows.map((raw, i) => {
        const line = raw.trim(),
          indent = raw.slice(0, raw.length - line.length);
        if (!line || line.startsWith('#')) return <small key={i}>{line}</small>;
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
            style={{ marginLeft: indent.length * 4 }}
          >
            <span>{i + 1}</span>
            {repeat ? (
              <>
                repeat{' '}
                <select
                  aria-label="Trip count"
                  value={repeat[1]}
                  onChange={(e) => replace(i, indent + 'repeat ' + e.target.value + ' times:')}
                >
                  {[...new Set(['1', '2', '3', '4', '5', '6', '8', repeat[1]])].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>{' '}
                times:
              </>
            ) : header ? (
              line
            ) : (
              <>
                {prefix}
                <select
                  aria-label={'Step ' + (i + 1)}
                  value={line}
                  onChange={(e) => replace(i, indent + e.target.value)}
                >
                  {options
                    .filter((v) => v.startsWith(prefix))
                    .map((v) => (
                      <option key={v} value={v}>
                        {v.slice(prefix.length)}
                      </option>
                    ))}
                </select>
                {[-1, 1].map((d) => (
                  <button
                    key={d}
                    aria-label={'Move step ' + (i + 1) + (d < 0 ? ' up' : ' down')}
                    disabled={swapSteps(source, i, i + d) === source}
                    onClick={() => move(i + d)}
                  >
                    {d < 0 ? '↑' : '↓'}
                  </button>
                ))}
                <button aria-label={'Remove step ' + (i + 1)} onClick={remove}>
                  &times;
                </button>
              </>
            )}
          </div>
        );
      })}
      <select
        aria-label="Add step"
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
          + Add step
        </option>
        {commands.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      {rt?.error && <p role="alert">{rt.error.message}</p>}
      {preview && (
        <details open className="code-peek">
          <summary>Live code</summary>
          <pre>
            {rows.map((line, i) => (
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
