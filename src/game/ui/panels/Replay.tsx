import { useEffect, useMemo, useState } from 'react';
import { play } from '../../audio/sfx';
import { displayCode, displayPlace, useCodeLanguage, useI18n } from '../../i18n';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { Icon } from '../Icons';
import { traceProgram } from './replayTrace';

/** Library replay: the program plays line by line while a little machine follows it on a map. */
export function ProgramReplay({ world, code, machine }: { world: GameWorld; code: string; machine: string }) {
  const { t } = useI18n();
  const codeLang = useCodeLanguage();
  const steps = useMemo(() => traceProgram(code), [code]);
  const places = useMemo(() => [...new Set(steps.map((s) => s.place).filter(Boolean) as string[])], [steps]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [passes, setPasses] = useState(0);
  const lines = code.split('\n');
  const displayLines = displayCode(code, codeLang).split('\n');
  const step = steps[Math.min(index, steps.length - 1)];

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => advance(), 900);
    return () => window.clearTimeout(id);
  });

  function advance() {
    const next = index + 1 >= steps.length ? 0 : index + 1;
    if (steps[next]?.loopBack) {
      setPasses((p) => p + 1);
      if (passes + 1 >= 2 && !world.flags.has('watched_replay')) {
        world.flags.add('watched_replay');
        useGame.getState().bump();
        play('objective');
      }
    }
    setIndex(next);
  }

  // Where the machine is: the last place a line sent it to.
  let at: string | undefined;
  for (let i = 0; i <= index && i < steps.length; i++) if (steps[i].place) at = steps[i].place;
  const slot = at ? places.indexOf(at) : 0;
  const pct = places.length > 1 ? 12 + (slot / (places.length - 1)) * 76 : 50;
  const isLoopLine = /^\s*repeat\b/i.test(lines[step.line - 1] ?? '');

  return (
    <div className="replay">
      <div className="replay-screen" aria-label={t('replay.programAria')}>
        {displayLines.map((l, i) => (
          <div key={i} className={`replay-line ${step.line === i + 1 ? 'is-on' : ''}`}>
            <span className="replay-no">{i + 1}</span>
            <code>{l || ' '}</code>
          </div>
        ))}
      </div>
      <div className="replay-map" aria-hidden>
        <span className="replay-road" />
        {places.map((p, i) => (
          <span
            key={p}
            className="replay-place"
            style={{ left: `${places.length > 1 ? 12 + (i / (places.length - 1)) * 76 : 50}%` }}
          >
            <Icon name="goTo" size={22} />
            <small>{displayPlace(p, codeLang)}</small>
          </span>
        ))}
        <span className="replay-machine" style={{ left: `${pct}%` }}>
          <Icon name="hauler" size={30} />
          <small>{machine}</small>
        </span>
      </div>
      <div className="replay-caption">
        {isLoopLine ? (
          <p>
            <b className="tag tag-loop">{t('replay.loopTag')}</b>
            {step.loopBack ? t('replay.loopBack') : t('replay.loopIndent')}
          </p>
        ) : (
          <p>
            <b className="tag tag-seq">{t('replay.seqTag')}</b>
            {t('replay.seqDesc')}
          </p>
        )}
        <span className="replay-passes">{t('replay.loopsCount', { count: passes })}</span>
      </div>
      <div className="replay-controls">
        <button
          className="kit-sq kit-cream"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? t('replay.pause') : t('replay.play')}
          title={playing ? t('replay.pause') : t('replay.play')}
        >
          <Icon name={playing ? 'pause' : 'play'} size={20} />
        </button>
        <button
          className="kit-sq kit-cream"
          onClick={() => {
            setPlaying(false);
            advance();
          }}
          aria-label={t('replay.step')}
          title={t('replay.stepTitle')}
        >
          <Icon name="step" size={20} />
        </button>
        {world.flags.has('watched_replay') && (
          <p className="replay-verdict">
            <Icon name="check" size={16} /> {t('replay.verdict')}
          </p>
        )}
      </div>
    </div>
  );
}
