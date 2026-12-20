import { useState } from 'react';
import { play } from '../audio/sfx';
import type { Machine, Program } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import {
  cardsToSource,
  lineToCardIndex,
  VERB_LABEL,
  type CardProgram,
  type CardStep,
  type CardVerb,
} from './cards';
import { Icon, type IconName } from './Icons';
import { checkCards, nudgeFor, type CardCoach } from './lessons';

const VERB_ICON: Record<CardVerb, IconName> = {
  go: 'goTo',
  pick: 'pickUp',
  drop: 'drop',
  wait: 'wait',
  say: 'say',
};

const NEW_STEP: Record<CardVerb, CardStep> = {
  go: { verb: 'go', place: 'hub' },
  pick: { verb: 'pick', resource: 'materials' },
  drop: { verb: 'drop' },
  wait: { verb: 'wait', seconds: 2 },
  say: { verb: 'say', text: 'Hello' },
};

/** Card program editor: pick steps, put them in order, wrap them in Repeat. Writes real code. */
export function CardEditor({
  world,
  machine,
  program,
  initial,
  preview = true,
  coach,
}: {
  world: GameWorld;
  machine: Machine;
  program: Program;
  initial: CardProgram;
  preview?: boolean;
  coach?: CardCoach | null;
}) {
  useGame((s) => s.version);
  const [cp, setCp] = useState<CardProgram>(initial);
  const places = world.placeNames();
  const verbs: CardVerb[] = world.library.has('commands')
    ? ['go', 'pick', 'drop', 'wait', 'say']
    : ['go', 'pick', 'drop'];
  const canLoop = world.library.has('loops');
  const canForever = world.flags.has('used_loops');
  const source = cardsToSource(cp);

  const update = (next: CardProgram) => {
    setCp(next);
    world.setProgramSource(program.id, cardsToSource(next));
    useGame.getState().bump();
  };
  const setStep = (i: number, patch: Partial<CardStep>) =>
    update({ ...cp, steps: cp.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= cp.steps.length) return;
    const steps = [...cp.steps];
    [steps[i], steps[j]] = [steps[j], steps[i]];
    update({ ...cp, steps });
    play('click');
  };
  const remove = (i: number) => {
    update({ ...cp, steps: cp.steps.filter((_s, j) => j !== i) });
    play('click');
  };
  const add = (v: CardVerb) => {
    update({ ...cp, steps: [...cp.steps, { ...NEW_STEP[v] }] });
    play('click');
  };

  const rt = machine.runtime;
  const live = rt && !rt.finished && machine.state === 'running' && program.source === source;
  const activeCard = live ? lineToCardIndex(cp, rt.currentLine) : -1;
  // In a lesson the red card clears as soon as the player changes something.
  const errorCard = coach ? coach.stuck : rt?.error ? lineToCardIndex(cp, rt.error.line) : -1;
  const check = coach?.showChecks ? checkCards(cp.steps) : null;
  const nudgeCard = coach?.showNudge ? (errorCard >= 0 ? errorCard : (check?.bad ?? -1)) : -1;
  const nudge = nudgeCard >= 0 ? nudgeFor(cp.steps) : 0;
  const repeatOn = cp.repeat !== 'off';
  const codeLines = source.split('\n');

  return (
    <div className="cards">
      {canLoop && (
        <div
          className={`repeat-bar ${repeatOn ? 'is-on' : ''} ${!repeatOn && !world.flags.has('used_loops') ? 'is-new' : ''} ${coach?.focus === 'repeat' ? 'is-coach' : ''}`}
        >
          <Icon name="repeat" size={26} />
          <b>Repeat</b>
          <div className="seg" role="radiogroup" aria-label="Repeat">
            <button
              className={cp.repeat === 'off' ? 'on' : ''}
              onClick={() => update({ ...cp, repeat: 'off' })}
              role="radio"
              aria-checked={cp.repeat === 'off'}
            >
              Off
            </button>
            <button
              className={cp.repeat === 'times' ? 'on' : ''}
              onClick={() => update({ ...cp, repeat: 'times' })}
              role="radio"
              aria-checked={cp.repeat === 'times'}
            >
              Times
            </button>
            {canForever && (
              <button
                className={cp.repeat === 'forever' ? 'on' : ''}
                onClick={() => update({ ...cp, repeat: 'forever' })}
                role="radio"
                aria-checked={cp.repeat === 'forever'}
              >
                Forever
              </button>
            )}
          </div>
          {cp.repeat === 'times' && (
            <span className="stepper">
              <button onClick={() => update({ ...cp, times: Math.max(1, cp.times - 1) })} aria-label="Fewer">
                −
              </button>
              <b>{cp.times}</b>
              <button onClick={() => update({ ...cp, times: Math.min(99, cp.times + 1) })} aria-label="More">
                +
              </button>
            </span>
          )}
        </div>
      )}
      <ol className={`card-list ${repeatOn ? 'is-looped' : ''}`} aria-label="Steps">
        {cp.steps.map((s, i) => (
          <li
            key={i}
            className={`step step-${s.verb} ${activeCard === i ? 'is-active' : ''} ${errorCard === i ? 'is-error' : ''} ${check?.marks[i] === 'bad' ? 'is-bad' : ''} ${check?.marks[i] === 'ok' ? 'is-ok' : ''}`}
          >
            <span className="step-no">
              {check?.marks[i] === 'ok' ? (
                <Icon name="check" size={16} />
              ) : check?.marks[i] === 'bad' || errorCard === i ? (
                '?'
              ) : (
                i + 1
              )}
            </span>
            <span className="step-icon">
              <Icon name={VERB_ICON[s.verb]} size={26} />
            </span>
            <b className="step-verb">{VERB_LABEL[s.verb]}</b>
            {s.verb === 'go' && (
              <select
                value={s.place}
                onChange={(e) => setStep(i, { place: e.target.value })}
                aria-label="Place"
              >
                {!places.includes(s.place ?? '') && <option value={s.place}>{s.place}</option>}
                {places.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
            {s.verb === 'pick' && (
              <select
                value={s.resource}
                onChange={(e) => setStep(i, { resource: e.target.value as CardStep['resource'] })}
                aria-label="What"
              >
                <option value="materials">Materials</option>
                <option value="supplies">Food</option>
              </select>
            )}
            {s.verb === 'wait' && (
              <select
                value={s.seconds}
                onChange={(e) => setStep(i, { seconds: Number(e.target.value) })}
                aria-label="Seconds"
              >
                {[1, 2, 3, 5, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} s
                  </option>
                ))}
              </select>
            )}
            {s.verb === 'say' && (
              <input
                value={s.text}
                maxLength={30}
                onChange={(e) => setStep(i, { text: e.target.value })}
                aria-label="Words"
              />
            )}
            <span className="step-tools">
              <button
                onClick={() => move(i, -1)}
                disabled={i === 0}
                className={nudgeCard === i && nudge === -1 ? 'is-coach' : ''}
                aria-label="Move up"
                title="Move up"
              >
                <Icon name="up" size={16} />
              </button>
              <button
                onClick={() => move(i, 1)}
                disabled={i === cp.steps.length - 1}
                className={nudgeCard === i && nudge === 1 ? 'is-coach' : ''}
                aria-label="Move down"
                title="Move down"
              >
                <Icon name="down" size={16} />
              </button>
              <button onClick={() => remove(i)} aria-label="Remove" title="Remove">
                <Icon name="trash" size={16} />
              </button>
            </span>
            {check && check.bad === i && <span className="step-why">{check.reason}</span>}
          </li>
        ))}
        {cp.steps.length === 0 && <li className="step step-empty">Add steps from below.</li>}
      </ol>
      <div className="palette" aria-label="Add a step">
        {verbs.map((v) => (
          <button key={v} className="kit kit-cream kit-sm" onClick={() => add(v)}>
            <Icon name="plus" size={14} />
            <Icon name={VERB_ICON[v]} size={20} />
            {VERB_LABEL[v]}
          </button>
        ))}
      </div>
      {preview && (
        <details className="code-peek">
          <summary>
            <Icon name="text" size={18} /> See it as code
          </summary>
          <pre>
            {codeLines.map((l, i) => (
              <span key={i} className={live && rt.currentLine === i + 1 ? 'is-on' : ''}>
                {l}
                {'\n'}
              </span>
            ))}
          </pre>
        </details>
      )}
    </div>
  );
}
