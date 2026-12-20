import { useState } from 'react';
import type { Task } from '../learningPath';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import {
  ORDER_ITEMS,
  ORDER_SITES,
  addWhenReturnsSection,
  appendMainOrder,
  appendReturnOrder,
  swapOrderLines,
} from './ordersProgram';
import './pilot.css';

const EXPLORE_OPTIONS = ORDER_SITES.map((s) => `nadia.explore("${s}")`);
const BRING_OPTIONS = ORDER_ITEMS.map((i) => `nadia.bring("${i}")`);
const REPORT_OPTIONS = ['say nadia.found', 'say "Checking camp"', 'wait 2'];

export function OrdersGuidedEditor({
  world,
  task,
  preview = true,
  onSourceChange,
}: {
  world: GameWorld;
  task: Task;
  preview?: boolean;
  onSourceChange?: (source: string) => void;
}) {
  const [history, setHistory] = useState<string[]>([]);
  const source = world.ordersSource;
  const rows = source.replace(/\r\n/g, '\n').split('\n');
  const rt = world.ordersRuntime;
  const active = rt?.error?.line ?? (rt && !rt.finished ? rt.currentLine : 0);
  const hasWhen = rows.some((l) => l.trim() === 'when nadia returns:');
  const whenIdx = rows.findIndex((l) => l.trim() === 'when nadia returns:');

  const commit = (next: string) => {
    if (next === source) return;
    setHistory((h) => [...h.slice(-29), source]);
    world.setOrders(next);
    onSourceChange?.(next);
    useGame.getState().bump();
  };

  const replace = (i: number, line: string) => commit(rows.map((l, j) => (i === j ? line : l)).join('\n'));

  const mainChoices =
    task === 'order-explore'
      ? [...EXPLORE_OPTIONS, 'wait 2']
      : task === 'order-bring'
        ? [...BRING_OPTIONS, ...EXPLORE_OPTIONS, 'wait 2']
        : [...BRING_OPTIONS, ...EXPLORE_OPTIONS, ...REPORT_OPTIONS];

  const returnChoices = [...REPORT_OPTIONS, ...BRING_OPTIONS, ...EXPLORE_OPTIONS];

  return (
    <div className="pilot-work guided orders-guided" aria-label="Nadia orders guided editor">
      <div className="pilot-tools">
        {task !== 'order-explore' && task !== 'order-bring' && !hasWhen && (
          <button type="button" onClick={() => commit(addWhenReturnsSection(source))}>
            + Add when nadia returns:
          </button>
        )}
        <button
          type="button"
          disabled={!history.length}
          onClick={() => {
            const prev = history[history.length - 1];
            setHistory(history.slice(0, -1));
            world.setOrders(prev);
            onSourceChange?.(prev);
            useGame.getState().bump();
          }}
        >
          ↺ Undo
        </button>
      </div>

      {rows.map((raw, i) => {
        const line = raw.trim();
        const indent = raw.slice(0, raw.length - line.length);
        if (!line || line.startsWith('#')) return <small key={i}>{line}</small>;
        const header = line === 'when nadia returns:';
        const isExplore = line.startsWith('nadia.explore(');
        const isBring = line.startsWith('nadia.bring(');
        const choices = isExplore
          ? [...new Set([...EXPLORE_OPTIONS, line])]
          : isBring
            ? [...new Set([...BRING_OPTIONS, line])]
            : [...new Set([...(whenIdx >= 0 && i > whenIdx ? returnChoices : mainChoices), line])];
        const kind = header ? 'flow' : line.startsWith('say ') ? 'memory' : 'action';
        return (
          <div
            key={i}
            className={'pilot-row ' + kind + (active === i + 1 ? ' current' : '')}
            style={{ marginLeft: indent.length * 4 }}
          >
            <span>{i + 1}</span>
            {header ? (
              line
            ) : (
              <>
                <select
                  aria-label={'Order step ' + (i + 1)}
                  value={line}
                  onChange={(e) => replace(i, indent + e.target.value)}
                >
                  {choices.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                {[-1, 1].map((d) => (
                  <button
                    type="button"
                    key={d}
                    aria-label={'Move order step ' + (i + 1) + (d < 0 ? ' up' : ' down')}
                    disabled={swapOrderLines(source, i, i + d) === source}
                    onClick={() => commit(swapOrderLines(source, i, i + d))}
                  >
                    {d < 0 ? '↑' : '↓'}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={'Remove order step ' + (i + 1)}
                  onClick={() => commit(rows.filter((_, j) => j !== i).join('\n'))}
                >
                  ×
                </button>
              </>
            )}
          </div>
        );
      })}

      <div className="pilot-tools">
        <select
          aria-label="Add order step"
          value=""
          onChange={(e) => {
            if (!e.target.value) return;
            commit(appendMainOrder(source, e.target.value));
          }}
        >
          <option value="" disabled>
            + Add order step
          </option>
          {mainChoices.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {hasWhen && (
          <select
            aria-label="Add return step"
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              commit(appendReturnOrder(source, e.target.value));
            }}
          >
            <option value="" disabled>
              + Add inside when returns
            </option>
            {returnChoices.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>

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
