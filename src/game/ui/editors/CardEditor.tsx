import { useState } from 'react';
import { play } from '../../audio/sfx';
import { displayCode, displayInlineCode, type CodeLanguage, displayPlace, displayQuotedText, t, useCodeLanguage, useLocale } from '../../i18n';
import type { Machine, Program } from '../../sim/types';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import {
  cardsToSource,
  lineToCardIndex,
  VERB_LABEL,
  type CardProgram,
  type CardStep,
  type CardVerb,
} from './cards';
import { Icon, type IconName } from '../Icons';
import { checkCards, nudgeFor, type CardCoach } from '../concepts/lessons';

/** With Arabic code on, a card shows the exact words the code editor uses. */
const verbLabel = (verb: CardVerb, codeLang: CodeLanguage) =>
  codeLang === 'ar'
    ? displayInlineCode(VERB_LABEL[verb].toLowerCase(), codeLang)
    : t(`cardEditor.verb.${verb}`, undefined, VERB_LABEL[verb]);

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
  useLocale();
  const codeLang = useCodeLanguage();
  useGame((s) => s.version);
  const [cp, setCp] = useState<CardProgram>(initial);
  // Deduplicate pure aliases ("construction site" == "building site", "central hub" == "hub")
  // so each actual destination appears once in the "go to" picker while distinct sites stay separate.
  const places = world.placeNames().filter((p) => p !== 'construction site' && p !== 'central hub');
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
  const codeLines = displayCode(source, codeLang).split('\n');

  return (
    <div className="cards">
      {canLoop && (
        <div
          className={`repeat-bar ${repeatOn ? 'is-on' : ''} ${!repeatOn && !world.flags.has('used_loops') ? 'is-new' : ''} ${coach?.focus === 'repeat' ? 'is-coach' : ''}`}
        >
          <Icon name="repeat" size={26} />
          <b>{t('cardEditor.repeat', undefined, 'Repeat')}</b>
          <div className="seg" role="radiogroup" aria-label={t('cardEditor.repeat', undefined, 'Repeat')}>
            <button
              className={cp.repeat === 'off' ? 'on' : ''}
              onClick={() => update({ ...cp, repeat: 'off' })}
              role="radio"
              aria-checked={cp.repeat === 'off'}
            >
              {t('cardEditor.off', undefined, 'Off')}
            </button>
            <button
              className={cp.repeat === 'times' ? 'on' : ''}
              onClick={() => update({ ...cp, repeat: 'times' })}
              role="radio"
              aria-checked={cp.repeat === 'times'}
            >
              {t('cardEditor.times', undefined, 'Times')}
            </button>
            {canForever && (
              <button
                className={cp.repeat === 'forever' ? 'on' : ''}
                onClick={() => update({ ...cp, repeat: 'forever' })}
                role="radio"
                aria-checked={cp.repeat === 'forever'}
              >
                {t('cardEditor.forever', undefined, 'Forever')}
              </button>
            )}
          </div>
          {cp.repeat === 'times' && (
            <span className="stepper">
              <button
                onClick={() => update({ ...cp, times: Math.max(1, cp.times - 1) })}
                aria-label={t('cardEditor.fewer', undefined, 'Fewer')}
              >
                −
              </button>
              <b>{cp.times}</b>
              <button
                onClick={() => update({ ...cp, times: Math.min(99, cp.times + 1) })}
                aria-label={t('cardEditor.more', undefined, 'More')}
              >
                +
              </button>
            </span>
          )}
        </div>
      )}
      <ol className={`card-list ${repeatOn ? 'is-looped' : ''}`} aria-label={t('cardEditor.stepsAria', undefined, 'Steps')}>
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
            <b className="step-verb">{verbLabel(s.verb, codeLang)}</b>
            {s.verb === 'go' && (
              <select
                value={s.place}
                onChange={(e) => setStep(i, { place: e.target.value })}
                aria-label={t('cardEditor.placeAria', undefined, 'Place')}
              >
                {!places.includes(s.place ?? '') && (
                  <option value={s.place}>{displayPlace(s.place ?? '', codeLang)}</option>
                )}
                {places.map((p) => (
                  <option key={p} value={p}>
                    {displayPlace(p, codeLang)}
                  </option>
                ))}
              </select>
            )}
            {s.verb === 'pick' && (
              <select
                value={s.resource}
                onChange={(e) => setStep(i, { resource: e.target.value as CardStep['resource'] })}
                aria-label={t('cardEditor.whatAria', undefined, 'What')}
              >
                <option value="materials">{t('resource.materials', undefined, 'Materials')}</option>
                <option value="supplies">{t('resource.supplies', undefined, 'Food')}</option>
              </select>
            )}
            {s.verb === 'wait' && (
              <select
                value={s.seconds}
                onChange={(e) => setStep(i, { seconds: Number(e.target.value) })}
                aria-label={t('cardEditor.secondsAria', undefined, 'Seconds')}
              >
                {[1, 2, 3, 5, 10].map((n) => (
                  <option key={n} value={n}>
                    {t('cardEditor.secondsUnit', { n }, `${n} s`)}
                  </option>
                ))}
              </select>
            )}
            {s.verb === 'say' && (
              <input
                value={displayQuotedText(s.text ?? '', false, codeLang)}
                maxLength={30}
                onChange={(e) => setStep(i, { text: e.target.value })}
                aria-label={t('cardEditor.wordsAria', undefined, 'Words')}
              />
            )}
            <span className="step-tools">
              <button
                onClick={() => move(i, -1)}
                disabled={i === 0}
                className={nudgeCard === i && nudge === -1 ? 'is-coach' : ''}
                aria-label={t('cardEditor.moveUp', undefined, 'Move up')}
                title={t('cardEditor.moveUp', undefined, 'Move up')}
              >
                <Icon name="up" size={16} />
              </button>
              <button
                onClick={() => move(i, 1)}
                disabled={i === cp.steps.length - 1}
                className={nudgeCard === i && nudge === 1 ? 'is-coach' : ''}
                aria-label={t('cardEditor.moveDown', undefined, 'Move down')}
                title={t('cardEditor.moveDown', undefined, 'Move down')}
              >
                <Icon name="down" size={16} />
              </button>
              <button
                onClick={() => remove(i)}
                aria-label={t('cardEditor.remove', undefined, 'Remove')}
                title={t('cardEditor.remove', undefined, 'Remove')}
              >
                <Icon name="trash" size={16} />
              </button>
            </span>
            {check && check.bad === i && <span className="step-why">{check.reason}</span>}
          </li>
        ))}
        {cp.steps.length === 0 && (
          <li className="step step-empty">{t('cardEditor.empty', undefined, 'Add steps from below.')}</li>
        )}
      </ol>
      <div className="palette" aria-label={t('cardEditor.addStepAria', undefined, 'Add a step')}>
        {verbs.map((v) => (
          <button key={v} className="kit kit-cream kit-sm" onClick={() => add(v)}>
            <Icon name="plus" size={14} />
            <Icon name={VERB_ICON[v]} size={20} />
            {verbLabel(v, codeLang)}
          </button>
        ))}
      </div>
      {preview && (
        <details className="code-peek">
          <summary>
            <Icon name="text" size={18} /> {t('cardEditor.seeAsCode', undefined, 'See it as code')}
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
