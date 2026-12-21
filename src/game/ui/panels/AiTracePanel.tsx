import { UI_THEME } from '../../../style/uiTheme';
import { play } from '../../audio/sfx';
import { t, useLocale } from '../../i18n';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';

/**
 * Compact toggleable AI Trace panel for judges and developers.
 * Shows per work order: eligibility rules, selection reason, LLM vs fallback + validation,
 * and confirms that grading is always performed by the simulation.
 */
export function AiTracePanel({ world }: { world: GameWorld }) {
  useLocale();
  const open = useGame((s) => s.aiTraceOpen);
  useGame((s) => s.version);
  if (!open) return null;

  const entries = world.workOrders.getTrace();

  return (
    <aside
      aria-label={t('hud.aiTrace', undefined, 'AI Trace')}
      style={{
        position: 'fixed',
        top: '64px',
        right: '14px',
        zIndex: 60,
        width: '320px',
        maxHeight: '55vh',
        overflowY: 'auto',
        padding: '12px',
        borderRadius: '10px',
        background: 'rgba(15, 23, 42, 0.94)',
        border: '1px solid rgba(45, 212, 191, 0.45)',
        color: UI_THEME.textLight,
        fontSize: '0.74rem',
        lineHeight: 1.45,
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', direction: 'ltr' }}>
        <strong style={{ fontSize: '0.82rem', color: UI_THEME.tealLight }}>
          {t('aiTrace.title', undefined, 'AI Trace (Judges)')}
        </strong>
        <button
          type="button"
          className="kit kit-rust kit-sm"
          onClick={() => {
            useGame.setState({ aiTraceOpen: false });
            play('click');
          }}
        >
          {t('common.close', undefined, 'Close')}
        </button>
      </div>
      <div style={{ opacity: 0.78, marginBottom: '8px' }}>
        {t(
          'aiTrace.desc',
          undefined,
          'Settlers report events only (no chat). Questions go to HUB. Grading is strictly deterministic in the simulation.',
        )}
      </div>
      {entries.length === 0 ? (
        <div style={{ opacity: 0.7, fontStyle: 'italic' }}>
          {t(
            'aiTrace.empty',
            undefined,
            'No work orders triggered yet. Progress to night or workshop debate to inspect traces.',
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[...entries].reverse().map((entry, idx) => (
            <div
              key={`${entry.orderId}-${idx}`}
              style={{
                padding: '8px',
                borderRadius: '8px',
                background: 'rgba(30, 41, 59, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <strong style={{ color: UI_THEME.textLight }}>{entry.orderId}</strong>
                <span
                  style={{
                    padding: '1px 6px',
                    borderRadius: '999px',
                    fontSize: '0.68rem',
                    background: entry.lineSource === 'llm' ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.2)',
                    color: entry.lineSource === 'llm' ? UI_THEME.green : UI_THEME.amber,
                  }}
                >
                  {entry.lineSource.toUpperCase()}
                </span>
              </div>
              <div>
                <span style={{ opacity: 0.72 }}>{t('aiTrace.rules', undefined, 'Rules:')}</span>{' '}
                {entry.eligibleRules.join(', ') || '—'}
              </div>
              <div>
                <span style={{ opacity: 0.72 }}>{t('aiTrace.chosen', undefined, 'Chosen:')}</span>{' '}
                {entry.chosenReason}
              </div>
              <div>
                <span style={{ opacity: 0.72 }}>{t('aiTrace.validation', undefined, 'Validation:')}</span>{' '}
                {entry.validationOk ? '✓' : '✗'} {entry.validationReason}
              </div>
              <div>
                <span style={{ opacity: 0.72 }}>{t('aiTrace.gradedBy', undefined, 'Graded by:')}</span>{' '}
                <strong style={{ color: UI_THEME.tealLight }}>{entry.gradedBy}</strong>
              </div>
              <div
                dir="auto"
                style={{ marginTop: '4px', opacity: 0.85, fontStyle: 'italic', wordBreak: 'break-word' }}
              >
                “{entry.linePreview}”
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
