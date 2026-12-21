import { useEffect, useRef, useState } from 'react';
import { play } from '../../audio/sfx';
import { displayInlineCode, displayQuotedText, translateMessage, useCodeLanguage, useI18n } from '../../i18n';
import { localizeScriptError } from '../editors/scriptErrorI18n';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { Icon } from '../Icons';

type LogFilter = 'all' | 'machine' | 'building' | 'error';

/**
 * Toggleable global system log console showing live `say` / `print` output and errors
 * from every running machine and programmable building in the valley.
 */
export function LogConsole({ world }: { world: GameWorld }) {
  const { t } = useI18n();
  const codeLang = useCodeLanguage();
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
    <aside className="log-console" role="log" aria-label={t('logConsole.aria')}>
      <header className="log-head">
        <div className="log-title">
          <Icon name="text" size={16} />
          <b>{t('logConsole.title')}</b>
          <small>{world.logs.length}</small>
        </div>
        <div className="log-filters" role="tablist">
          {(['all', 'machine', 'building', 'error'] as const).map((id) => (
            <button
              key={id}
              type="button"
              className={`log-fbtn ${filter === id ? 'on' : ''}`}
              onClick={() => {
                setFilter(id);
                play('click');
              }}
            >
              {t(`logConsole.filter.${id}`)}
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
          {t('logConsole.clear')}
        </button>
        <button
          type="button"
          className="kit-sq kit-rust log-close"
          onClick={() => {
            useGame.setState({ consoleOpen: false });
            play('click');
          }}
          aria-label={t('logConsole.closeAria')}
          title={t('logConsole.closeTitle')}
        >
          <Icon name="close" size={14} />
        </button>
      </header>

      <div className="log-body" ref={listRef}>
        {entries.length === 0 ? (
          <div className="log-empty">
            {t('logConsole.emptyPre')} <code>{displayInlineCode('say "..."', codeLang)}</code> {t('logConsole.emptyOr')}{' '}
            <code>{codeLang === 'ar' ? 'اكتب "..."' : 'print "..."'}</code> {t('logConsole.emptyPost')}
          </div>
        ) : (
          entries.map((e) => (
            <div key={e.id} className={`log-line is-${e.level} is-${e.sourceKind}`}>
              <span className="log-ts">
                D{e.day} {e.clock}
              </span>
              <span className="log-src">{e.source}</span>
              <span className="log-msg">
                {!e.key && (e.level === 'error' || e.level === 'warn')
                  ? localizeScriptError(e.message)
                  : displayQuotedText(translateMessage(e.message, e.key, e.vars), false, codeLang)}
              </span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
