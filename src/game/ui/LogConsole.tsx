import { useEffect, useRef, useState } from 'react';
import { play } from '../audio/sfx';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { Icon } from './Icons';

type LogFilter = 'all' | 'machine' | 'building' | 'error';

/**
 * Toggleable global system log console showing live `say` / `print` output and errors
 * from every running machine and programmable building in the valley.
 */
export function LogConsole({ world }: { world: GameWorld }) {
  const open = useGame((s) => s.consoleOpen);
  useGame((s) => s.version);
  const [filter, setFilter] = useState<LogFilter>('all');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      world.flags.add('opened_console');
    }
  }, [open, world]);

  const entries = world.logs.filter((l) => {
    if (filter === 'all') return true;
    if (filter === 'error') return l.level === 'error' || l.level === 'warn';
    return l.sourceKind === filter;
  });

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, entries.length]);

  if (!open) return null;

  return (
    <aside className="log-console" role="log" aria-label="System Log Console">
      <header className="log-head">
        <div className="log-title">
          <Icon name="text" size={16} />
          <b>Log Console</b>
          <small>{world.logs.length}</small>
        </div>
        <div className="log-filters" role="tablist">
          {(
            [
              ['all', 'All'],
              ['machine', 'Trucks'],
              ['building', 'Buildings'],
              ['error', 'Errors'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`log-fbtn ${filter === id ? 'on' : ''}`}
              onClick={() => {
                setFilter(id);
                play('click');
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="log-clear"
          onClick={() => {
            world.clearLogs();
            useGame.getState().bump();
            play('click');
          }}
        >
          Clear
        </button>
        <button
          type="button"
          className="kit-sq kit-rust log-close"
          onClick={() => {
            useGame.setState({ consoleOpen: false });
            play('click');
          }}
          aria-label="Close Log Console"
          title="Close (K)"
        >
          <Icon name="close" size={14} />
        </button>
      </header>

      <div className="log-body" ref={listRef}>
        {entries.length === 0 ? (
          <div className="log-empty">
            No logs yet. Use <code>say &quot;...&quot;</code> or <code>print &quot;...&quot;</code> in any
            truck or building script to stream live output here.
          </div>
        ) : (
          entries.map((e) => (
            <div key={e.id} className={`log-line is-${e.level} is-${e.sourceKind}`}>
              <span className="log-ts">
                D{e.day} {e.clock}
              </span>
              <span className="log-src">{e.source}</span>
              <span className="log-msg">{e.message}</span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
