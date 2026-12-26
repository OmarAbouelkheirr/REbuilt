import { useState } from 'react';
import { play } from '../../audio/sfx';
import { useI18n } from '../../i18n';
import type { GameWorld, RadioSignal } from '../../sim/world';
import { useGame } from '../../store';
import { closeMiniGame } from '../actions';
import { Icon } from '../Icons';
import { PowerPathMiniGame } from './PowerPathMiniGame';
import { ScrapPickingMiniGame } from './ScrapPickingMiniGame';
import { SignalMatchMiniGame } from './SignalMatchMiniGame';

/** Playable CS-themed mini-games: Binary Encoding (Central Hub), Logic Gates (Generator), Radio Encoding (Comm Tower), plus Hackathon Demo mini-games. */
export function MiniGameModal({ world }: { world: GameWorld }) {
  const { t } = useI18n();
  const kind = useGame((s) => s.minigame);
  const nodeId = useGame((s) => s.minigameNodeId);
  if (!kind) return null;
  const close = () => {
    closeMiniGame();
    play('click');
  };
  const finish = () => {
    if (kind === 'radio') {
      world.completeRadioDecode();
    } else if (kind === 'signal-match') {
      world.completeSignalMatch();
    } else if (kind === 'power-path') {
      world.completePowerPath();
    } else if (kind === 'hub' || kind === 'generator') {
      world.completeMinigame(kind);
    }
    closeMiniGame();
  };
  return (
    <div className="minigame-backdrop" role="dialog" aria-modal="true" aria-label={t('mg.aria')}>
      <div className="card minigame-card">
        {kind === 'hub' ? (
          <BinaryEncoderMiniGame onFinish={finish} onClose={close} />
        ) : kind === 'generator' ? (
          <LogicGatesMiniGame onFinish={finish} onClose={close} />
        ) : kind === 'radio' ? (
          <RadioDecoderMiniGame signal={world.radioSignal()} onFinish={finish} onClose={close} />
        ) : kind === 'scrap' && nodeId ? (
          (() => {
            const pileNode = world.node(nodeId);
            return (
              <ScrapPickingMiniGame
                items={world.getOrCreateScrapPile(nodeId)}
                pileKind={pileNode?.kind === 'supplies' ? 'supplies' : 'materials'}
                remainingAmount={pileNode?.amount}
                maxAmount={pileNode?.max}
                onGrab={(totalMaterials, pickedCount) => {
                  world.completeScrapPicking(nodeId, totalMaterials, pickedCount);
                  closeMiniGame();
                }}
                onClose={close}
              />
            );
          })()
        ) : kind === 'signal-match' ? (
          <SignalMatchMiniGame onFinish={finish} onClose={close} />
        ) : (
          <PowerPathMiniGame onFinish={finish} onClose={close} />
        )}
      </div>
    </div>
  );
}

// ───────────────────── Mini-Game 1: Binary Signal Decoder (Central Hub) ─────────────────────
// Two stages:
//   Stage 1 (4-bit): weights [8, 4, 2, 1], target = 11 (1011)
//   Stage 2 (5-bit): weights [16, 8, 4, 2, 1], target = 22 (10110)
// Player flips switches and presses "Transmit Code" so they must reason through the sum.

interface BinaryStage {
  title: string;
  weights: number[];
  target: number;
  hint: string;
}

const BINARY_STAGES: BinaryStage[] = [
  {
    title: 'Stage 1 of 2 · Emergency Handshake (4-bit)',
    weights: [8, 4, 2, 1],
    target: 11,
    hint: 'Pick the switches whose top numbers add up to 11: start with the biggest one that fits (8), then see what is left (3 = 2 + 1).',
  },
  {
    title: 'Stage 2 of 2 · Core Unlock Frequency (5-bit)',
    weights: [16, 8, 4, 2, 1],
    target: 22,
    hint: 'Start with 16. That leaves 6 to go — which two switches add up to 6?',
  },
];

function BinaryEncoderMiniGame({ onFinish, onClose }: { onFinish: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const [stageIdx, setStageIdx] = useState(0);
  const stage = BINARY_STAGES[stageIdx];
  const [bits, setBits] = useState<number[]>(() => stage.weights.map(() => 0));
  const [feedback, setFeedback] = useState<{
    tone: 'info' | 'warn' | 'good';
    key: string;
    vars?: Record<string, string | number>;
  }>({
    tone: 'info',
    key: 'mg.bin.init',
  });
  const [showHint, setShowHint] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const sum = bits.reduce((acc, b, i) => acc + (b ? stage.weights[i] : 0), 0);
  const maxVal = stage.weights.reduce((a, b) => a + b, 0);
  const binaryStr = bits.join(' ');

  const toggleBit = (i: number) => {
    if (unlocked) return;
    setBits((prev) => prev.map((v, j) => (j === i ? (v ? 0 : 1) : v)));
    play('click');
  };

  const transmit = () => {
    if (sum === stage.target) {
      play('complete');
      if (stageIdx + 1 < BINARY_STAGES.length) {
        const next = BINARY_STAGES[stageIdx + 1];
        setStageIdx(stageIdx + 1);
        setBits(next.weights.map(() => 0));
        setShowHint(false);
        setFeedback({
          tone: 'good',
          key: 'mg.bin.stage1Done',
          vars: { target: stage.target, bits: bits.join(''), next: next.target },
        });
      } else {
        setUnlocked(true);
        setFeedback({
          tone: 'good',
          key: 'mg.bin.allDone',
          vars: { target: stage.target, bits: bits.join('') },
        });
      }
      return;
    }
    play('error');
    const diff = stage.target - sum;
    setFeedback({
      tone: 'warn',
      key: diff > 0 ? 'mg.bin.tooLow' : 'mg.bin.tooHigh',
      vars: { sum, diff: diff > 0 ? diff : -diff },
    });
  };

  return (
    <>
      <div className="minigame-head">
        <Icon name="hub" size={26} />
        <h2>{t('mg.bin.title')}</h2>
        <button className="kit-sq kit-cream" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>
      <div className="minigame-body">
        <div className="mg-stage-bar">
          <span className="label">{t(`mg.bin.stage${stageIdx + 1}`, undefined, stage.title)}</span>
          <div className="mg-dots" aria-hidden="true">
            {BINARY_STAGES.map((_, i) => (
              <span
                key={i}
                className={`mg-dot ${i < stageIdx || unlocked ? 'is-done' : i === stageIdx ? 'is-cur' : ''}`}
              />
            ))}
          </div>
        </div>

        <div
          className={`minigame-guide ${feedback.tone === 'good' ? 'is-done' : feedback.tone === 'warn' ? 'is-warn' : ''}`}
        >
          <span className="guide-badge">{t(`mg.bin.badge.${feedback.tone}`)}</span>
          <span>{t(feedback.key, feedback.vars)}</span>
        </div>

        {/* Dark PCB Signal Scope */}
        <div className="bin-panel">
          <div className="bin-readouts">
            <div className="bin-meter-box">
              <small>{t('mg.bin.targetFreq')}</small>
              <strong className="bin-target-num">{stage.target}</strong>
            </div>
            <div className="bin-meter-box">
              <small>{t('mg.bin.yourSignal')}</small>
              <strong className={`bin-cur-num ${sum === stage.target ? 'is-match' : ''}`}>{sum}</strong>
            </div>
            <div className="bin-meter-box">
              <small>{t('mg.bin.binaryCode')}</small>
              <code className="bin-code">{binaryStr}</code>
            </div>
          </div>

          {/* Visual frequency bar with target tick */}
          <div className="bin-bar-wrap" aria-hidden="true">
            <div className="bin-bar-fill" style={{ width: `${Math.min(100, (sum / maxVal) * 100)}%` }} />
            <div className="bin-bar-target" style={{ left: `${(stage.target / maxVal) * 100}%` }} />
          </div>

          {/* Interactive Bit Switches */}
          <div className="bin-switches" role="group" aria-label={t('mg.bin.switchesAria')}>
            {stage.weights.map((w, i) => {
              const on = bits[i] === 1;
              return (
                <button
                  key={`${stageIdx}-${w}`}
                  className={`bin-bit ${on ? 'is-on' : ''}`}
                  onClick={() => toggleBit(i)}
                  disabled={unlocked}
                  aria-pressed={on}
                >
                  <span className="bit-weight">+{w}</span>
                  <span className="bit-led" />
                  <span className="bit-val">{on ? '1' : '0'}</span>
                </button>
              );
            })}
          </div>

          <div className="bin-equation">
            {stage.weights.map((w, i) => (
              <span key={w} className={bits[i] ? 'eq-on' : 'eq-off'}>
                {i > 0 ? ' + ' : ''}
                {bits[i] ? w : 0}
              </span>
            ))}
            <span className="eq-sum"> = {sum}</span>
          </div>
        </div>

        {showHint && (
          <div className="minigame-hint">
            <b>{t('mg.hintLabel')}</b> {t(`mg.bin.hint${stageIdx + 1}`, undefined, stage.hint)}
          </div>
        )}

        <div className="minigame-foot">
          <button
            className="kit kit-cream"
            onClick={() => {
              setShowHint((h) => !h);
              play('click');
            }}
          >
            {showHint ? t('mg.hideHint') : t('mg.needHint')}
          </button>
          {!unlocked ? (
            <button className="kit kit-teal" onClick={transmit}>
              {t('mg.bin.transmit')}
            </button>
          ) : (
            <button className="kit kit-amber kit-lg" onClick={onFinish}>
              {t('mg.bin.bootHub')}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

// ───────────────────── Mini-Game 2: SVG Logic Gates Circuit (Generator) ─────────────────────
// Two stages on a real SVG PCB board with animated glowing traces and real gate symbols.
// Player clicks a broken chip slot (Slot 1 / Slot 2) and chooses which Logic Gate chip (AND / OR / XOR)
// to install so BOTH power coils receive a "1" signal!
//   Stage 1: A=1, B=0, C=1.
//     Slot 1(A, B) -> NOT -> Coil 1 (needs 1) => Slot 1 must output 0 => AND(1, 0) = 0!
//     Slot 2(B, C) -> Coil 2 (needs 1)        => Slot 2 must output 1 => OR(0, 1) = 1!
//   Stage 2: A=1, B=1, C=1.
//     Slot 1(A, B) -> NOT -> Coil 1 (needs 1) => Slot 1 must output 0 => XOR(1, 1) = 0!
//     Slot 2(NOT(Slot1), C) -> Coil 2 (needs 1) with Slot 2 needing 1 from (1, 1) => AND or OR (not XOR)!

type GateKind = 'AND' | 'OR' | 'XOR';

function evalGate(g: GateKind | null, a: number, b: number): number {
  if (!g) return 0;
  if (g === 'AND') return a && b ? 1 : 0;
  if (g === 'OR') return a || b ? 1 : 0;
  return a !== b ? 1 : 0;
}

interface LogicStage {
  title: string;
  inputs: { A: number; B: number; C: number };
  /** Whether Coil 1 has a fixed NOT gate inverting Slot 1's output. */
  useNot: boolean;
  chips: GateKind[];
  hint: string;
}

const LOGIC_STAGES: LogicStage[] = [
  {
    title: 'Stage 1 of 2 · Basic Gates (AND & OR)',
    inputs: { A: 1, B: 0, C: 1 },
    useNot: false,
    chips: ['AND', 'OR'],
    hint: 'Slot 1 gets (1, 0) and needs to output 1 — pick OR (either is 1). Slot 2 gets (0, 1) and also needs 1 — pick OR!',
  },
  {
    title: 'Stage 2 of 2 · Inverter Relay (AND, OR & NOT)',
    inputs: { A: 1, B: 0, C: 1 },
    useNot: true,
    chips: ['AND', 'OR'],
    hint: 'Top Coil sits after a NOT gate (flips 0 ↔ 1), so Slot 1 must output 0 from (1, 0) → pick AND! Bottom Coil needs 1 from (0, 1) → pick OR!',
  },
];

function LogicGatesMiniGame({ onFinish, onClose }: { onFinish: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const [stageIdx, setStageIdx] = useState(0);
  const stage = LOGIC_STAGES[stageIdx];
  const [slot1, setSlot1] = useState<GateKind | null>(null);
  const [slot2, setSlot2] = useState<GateKind | null>(null);
  const [activeSlot, setActiveSlot] = useState<1 | 2>(1);
  const [showHint, setShowHint] = useState(false);
  const [solvedAll, setSolvedAll] = useState(false);

  const { A, B, C } = stage.inputs;
  const s1Out = evalGate(slot1, A, B);
  const topOut = !slot1 ? 0 : stage.useNot ? (s1Out ? 0 : 1) : s1Out;
  const s2Out = evalGate(slot2, B, C);

  const coil1 = topOut === 1;
  const coil2 = s2Out === 1;
  const stageWon = Boolean(slot1 && slot2 && coil1 && coil2);

  const installChip = (g: GateKind) => {
    if (solvedAll) return;
    if (activeSlot === 1) {
      setSlot1(g);
      if (!slot2) setActiveSlot(2);
    } else {
      setSlot2(g);
    }
    play('click');
  };

  const advance = () => {
    play('complete');
    if (stageIdx + 1 < LOGIC_STAGES.length) {
      setStageIdx(stageIdx + 1);
      setSlot1(null);
      setSlot2(null);
      setActiveSlot(1);
      setShowHint(false);
    } else {
      setSolvedAll(true);
    }
  };

  return (
    <>
      <div className="minigame-head">
        <Icon name="power" size={26} />
        <h2>{t('mg.logic.title')}</h2>
        <button className="kit-sq kit-cream" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>
      <div className="minigame-body">
        <div className="mg-stage-bar">
          <span className="label">{t(`mg.logic.stage${stageIdx + 1}`, undefined, stage.title)}</span>
          <div className="mg-dots" aria-hidden="true">
            {LOGIC_STAGES.map((_, i) => (
              <span
                key={i}
                className={`mg-dot ${i < stageIdx || solvedAll ? 'is-done' : i === stageIdx ? 'is-cur' : ''}`}
              />
            ))}
          </div>
        </div>

        <div className={`minigame-guide ${stageWon || solvedAll ? 'is-done' : ''}`}>
          <span className="guide-badge">
            {solvedAll ? '60 kW' : stageWon ? t('mg.logic.badge.powered') : t('mg.logic.badge.repair')}
          </span>
          <span>
            {solvedAll ? t('mg.logic.done') : stageWon ? t('mg.logic.stageWon') : t('mg.logic.prompt')}
          </span>
        </div>

        {/* Real SVG PCB Circuit Board */}
        <div className="pcb-wrap">
          <svg className="pcb-svg" viewBox="0 0 600 220" role="img" aria-label={t('mg.logic.pcbAria')}>
            {/* Input wires: A -> Slot 1 top, B -> Slot 1 bottom */}
            <path d="M 68 48 H 148 V 56 H 178" className={`pcb-wire ${A ? 'is-hot' : ''}`} />
            <path d="M 68 112 H 126 V 82 H 178" className={`pcb-wire ${B ? 'is-hot' : ''}`} />

            {/* Slot 1 output -> optional NOT gate -> Coil 1 */}
            {stage.useNot ? (
              <>
                <path d="M 262 69 H 322" className={`pcb-wire ${s1Out ? 'is-hot' : ''}`} />
                <path d="M 382 69 H 504" className={`pcb-wire ${topOut ? 'is-hot' : ''}`} />
              </>
            ) : (
              <path d="M 262 69 H 504" className={`pcb-wire ${topOut ? 'is-hot' : ''}`} />
            )}

            {/* Input B -> Slot 2 top */}
            <path d="M 68 112 H 126 V 146 H 312" className={`pcb-wire ${B ? 'is-hot' : ''}`} />

            {/* Input C -> Slot 2 bottom */}
            <path d="M 68 176 H 312" className={`pcb-wire ${C ? 'is-hot' : ''}`} />

            {/* Slot 2 output -> Coil 2 */}
            <path d="M 396 161 H 504" className={`pcb-wire ${s2Out ? 'is-hot' : ''}`} />

            {/* Input nodes A, B, C */}
            {[
              { name: 'A', val: A, y: 48 },
              { name: 'B', val: B, y: 112 },
              { name: 'C', val: C, y: 176 },
            ].map((inp) => (
              <g key={inp.name} transform={`translate(18, ${inp.y - 16})`}>
                <rect width="50" height="32" rx="7" className={`pcb-node ${inp.val ? 'is-hot' : ''}`} />
                <text x="25" y="21" textAnchor="middle" className="pcb-label">
                  {inp.name}={inp.val}
                </text>
              </g>
            ))}

            {/* Interactive Slot 1 */}
            <g
              transform="translate(172, 43)"
              role="button"
              tabIndex={0}
              aria-pressed={activeSlot === 1}
              aria-label={
                slot1
                  ? `${t('mg.logic.slot', { n: 1 }, 'SLOT 1')}: ${slot1}, ${t('mg.logic.outVal', { val: s1Out }, 'out: {val}')}`
                  : `${t('mg.logic.slot', { n: 1 }, 'SLOT 1')} (${t('mg.logic.selectSlot', undefined, 'select slot')})`
              }
              className={`pcb-slot ${activeSlot === 1 ? 'is-selected' : ''} ${slot1 ? 'is-filled' : ''}`}
              onClick={() => {
                setActiveSlot(1);
                play('click');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveSlot(1);
                  play('click');
                }
              }}
            >
              <rect width="96" height="52" rx="10" />
              <text x="48" y="22" textAnchor="middle" className="pcb-slot-title">
                {slot1 ?? t('mg.logic.slot', { n: 1 }, 'SLOT 1')}
              </text>
              <text x="48" y="40" textAnchor="middle" className="pcb-slot-sub">
                {slot1
                  ? t('mg.logic.outVal', { val: s1Out }, 'out: {val}')
                  : t('mg.logic.selectSlot', undefined, 'select slot')}
              </text>
            </g>

            {/* Fixed NOT gate (Stage 2 only: triangle + inversion bubble) */}
            {stage.useNot && (
              <g transform="translate(322, 47)" className={`pcb-not ${topOut ? 'is-hot' : ''}`}>
                <polygon points="0,0 44,22 0,44" />
                <circle cx="51" cy="22" r="7" />
                <text x="16" y="26" textAnchor="middle" className="pcb-not-txt">
                  NOT
                </text>
              </g>
            )}

            {/* Interactive Slot 2 */}
            <g
              transform="translate(306, 135)"
              role="button"
              tabIndex={0}
              aria-pressed={activeSlot === 2}
              aria-label={
                slot2
                  ? `${t('mg.logic.slot', { n: 2 }, 'SLOT 2')}: ${slot2}, ${t('mg.logic.outVal', { val: s2Out }, 'out: {val}')}`
                  : `${t('mg.logic.slot', { n: 2 }, 'SLOT 2')} (${t('mg.logic.selectSlot', undefined, 'select slot')})`
              }
              className={`pcb-slot ${activeSlot === 2 ? 'is-selected' : ''} ${slot2 ? 'is-filled' : ''}`}
              onClick={() => {
                setActiveSlot(2);
                play('click');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveSlot(2);
                  play('click');
                }
              }}
            >
              <rect width="96" height="52" rx="10" />
              <text x="48" y="22" textAnchor="middle" className="pcb-slot-title">
                {slot2 ?? t('mg.logic.slot', { n: 2 }, 'SLOT 2')}
              </text>
              <text x="48" y="40" textAnchor="middle" className="pcb-slot-sub">
                {slot2
                  ? t('mg.logic.outVal', { val: s2Out }, 'out: {val}')
                  : t('mg.logic.selectSlot', undefined, 'select slot')}
              </text>
            </g>

            {/* Output Coils */}
            {[
              { n: 1, lit: coil1, y: 47 },
              { n: 2, lit: coil2, y: 139 },
            ].map((coil) => (
              <g key={coil.n} transform={`translate(500, ${coil.y})`}>
                <rect width="88" height="44" rx="9" className={`pcb-coil ${coil.lit ? 'is-lit' : ''}`} />
                <text x="44" y="20" textAnchor="middle" className="pcb-coil-title">
                  {t('mg.logic.coil', { n: coil.n }, `COIL ${coil.n}`)}
                </text>
                <text x="44" y="35" textAnchor="middle" className="pcb-coil-sub">
                  {coil.lit
                    ? t('mg.logic.coilOn', undefined, '⚡ ON (1)')
                    : t('mg.logic.coilOff', undefined, 'OFF (0)')}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* Chip Tray + Mini Legend */}
        <div className="chip-tray">
          <div className="chip-tray-head">
            <span className="label">{t('mg.logic.installInto', { slot: activeSlot })}</span>
            <div className="chip-buttons">
              {stage.chips.map((g) => (
                <button
                  key={g}
                  className={`kit ${(activeSlot === 1 ? slot1 : slot2) === g ? 'kit-amber' : 'kit-cream'}`}
                  disabled={solvedAll}
                  onClick={() => installChip(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          <div className="gate-legend">
            <span>
              <b>AND</b>: {t('mg.logic.andDesc')}
            </span>
            <span>
              <b>OR</b>: {t('mg.logic.orDesc')}
            </span>
            {stage.chips.includes('XOR') && (
              <span>
                <b>XOR</b>: {t('mg.logic.xorDesc')}
              </span>
            )}
            {stage.useNot && (
              <span>
                <b>NOT</b>: {t('mg.logic.notDesc')}
              </span>
            )}
          </div>
        </div>

        {showHint && (
          <div className="minigame-hint">
            <b>{t('mg.hintLabel')}</b> {t(`mg.logic.hint${stageIdx + 1}`, undefined, stage.hint)}
          </div>
        )}

        <div className="minigame-foot">
          <button
            className="kit kit-cream"
            onClick={() => {
              setShowHint((h) => !h);
              play('click');
            }}
          >
            {showHint ? t('mg.hideHint') : t('mg.needHint')}
          </button>
          {!solvedAll ? (
            <button className="kit kit-teal" disabled={!stageWon} onClick={advance}>
              {stageIdx + 1 < LOGIC_STAGES.length ? t('mg.logic.nextCircuit') : t('mg.logic.lockCircuit')}
            </button>
          ) : (
            <button className="kit kit-amber kit-lg" onClick={onFinish}>
              {t('mg.logic.startGen')}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

// ───────────────────── Mini-Game 3: Night Radio Encoding Decoder (Comm Tower) ─────────────────────
// Teaches Encoding (computers store letters as numbers, and ciphers shift those numbers).
// Each night brings a new message from world.radioSignal():
//   Stage 1: word 1 arrives as numbers in the letter code (A=1 … Z=26) -> letters.
//   Stage 2: word 2 arrives shifted (Caesar). Turn the wheel until it reads; it names who is coming.
//   Stage 3: the survivor's position is decoded -> they walk in at dawn.
// Hints explain the method; the answer itself only shows after 3 wrong tries.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Letter code: A=1, B=2 ... Z=26 (the Encoding page in the Library uses the same table).
const SHOW_ANSWER_AFTER = 3;

/** Shifts letters back by `shift` (decoding). */
function shiftText(text: string, shift: number): string {
  return [...text]
    .map((ch) => {
      const idx = ALPHABET.indexOf(ch);
      if (idx < 0) return ch;
      return ALPHABET[(idx - shift + 26) % 26];
    })
    .join('');
}

/** Encodes a word in the letter code (A=1 … Z=26). */
function toReversedNumbers(word: string): number[] {
  return [...word].map((ch) => ALPHABET.indexOf(ch) + 1);
}

function RadioDecoderMiniGame({
  signal,
  onFinish,
  onClose,
}: {
  signal: RadioSignal;
  onFinish: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const nums = toReversedNumbers(signal.first);
  const cipher = shiftText(signal.second, -signal.shift);
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [word, setWord] = useState('');
  const [shift, setShift] = useState(0);
  const [misses, setMisses] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'info' | 'warn' | 'good';
    key: string;
    vars?: Record<string, string | number>;
    emptyWord?: boolean;
    professionKey?: string;
  }>({
    tone: 'info',
    key: 'mg.radio.init',
    vars: { nums: nums.join(' · ') },
  });

  const decodedCaesar = shiftText(cipher, shift);

  const checkStage1 = () => {
    if (word.trim().toUpperCase() === signal.first) {
      play('complete');
      setStage(1);
      setMisses(0);
      setShowHint(false);
      setFeedback({
        tone: 'good',
        key: 'mg.radio.s1Good',
        vars: { word: signal.first },
      });
    } else {
      play('error');
      setMisses((m) => m + 1);
      const trimmed = word.trim().toUpperCase();
      setFeedback({
        tone: 'warn',
        key: 'mg.radio.s1Warn',
        vars: trimmed ? { word: trimmed } : undefined,
        emptyWord: !trimmed,
      });
    }
  };

  const checkStage2 = () => {
    if (decodedCaesar === signal.second) {
      play('complete');
      setStage(2);
      setShowHint(false);
      setFeedback({
        tone: 'good',
        key: 'mg.radio.s2Good',
        vars: { shift: signal.shift, word: signal.second },
        professionKey: signal.profession,
      });
    } else {
      play('error');
      setMisses((m) => m + 1);
      setFeedback({
        tone: 'warn',
        key: 'mg.radio.s2Warn',
        vars: { word: decodedCaesar },
      });
    }
  };

  const feedbackText = t(feedback.key, {
    ...(feedback.vars ?? {}),
    ...(feedback.emptyWord ? { word: t('mg.radio.emptyWord') } : {}),
    ...(feedback.professionKey
      ? { prof: t(`profession.${feedback.professionKey}.label`, undefined, feedback.professionKey) }
      : {}),
  });

  const hintText =
    stage === 0
      ? misses >= SHOW_ANSWER_AFTER
        ? t('mg.radio.hint1Ans', {
            pairs: nums.map((n) => `${n}=${ALPHABET[n - 1]}`).join(', '),
            word: signal.first,
          })
        : t('mg.radio.hint1')
      : stage === 1
        ? misses >= SHOW_ANSWER_AFTER
          ? t('mg.radio.hint2Ans', { shift: signal.shift, word: signal.second })
          : t('mg.radio.hint2')
        : t('mg.radio.hint3');

  return (
    <>
      <div className="minigame-head">
        <Icon name="target" size={26} />
        <h2>{t('mg.radio.title')}</h2>
        <button className="kit-sq kit-cream" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>
      <div className="minigame-body">
        <div className="mg-stage-bar">
          <span className="label">
            {stage === 0 ? t('mg.radio.stage1') : stage === 1 ? t('mg.radio.stage2') : t('mg.radio.stage3')}
          </span>
          <div className="mg-dots" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`mg-dot ${i < stage ? 'is-done' : i === stage ? 'is-cur' : ''}`} />
            ))}
          </div>
        </div>

        <div
          className={`minigame-guide ${feedback.tone === 'good' ? 'is-done' : feedback.tone === 'warn' ? 'is-warn' : ''}`}
        >
          <span className="guide-badge">{t(`mg.radio.badge.${feedback.tone}`)}</span>
          <span>{feedbackText}</span>
        </div>

        {stage === 0 && (
          <div className="bin-panel">
            <div className="bin-readouts">
              <div className="bin-meter-box">
                <small>{t('mg.radio.incomingNums')}</small>
                <strong className="bin-target-num">{nums.join(' · ')}</strong>
              </div>
              <div className="bin-meter-box">
                <small>{t('mg.radio.yourWord')}</small>
                <input
                  type="text"
                  maxLength={signal.first.length + 2}
                  value={word}
                  onChange={(e) => setWord(e.target.value.toUpperCase())}
                  placeholder={t('mg.radio.typeLetters', { len: signal.first.length })}
                  className="radio-word-input"
                />
              </div>
            </div>
            <div className="bin-equation radio-letters">
              {[...ALPHABET].map((ch, i) => (
                <button
                  key={ch}
                  type="button"
                  className="kit kit-cream kit-sm"
                  onClick={() => {
                    if (word.length < signal.first.length) setWord((w) => w + ch);
                    play('click');
                  }}
                >
                  {i + 1}={ch}
                </button>
              ))}
              <button
                type="button"
                className="kit kit-rust kit-sm"
                onClick={() => {
                  setWord((w) => w.slice(0, -1));
                  play('click');
                }}
              >
                ⌫
              </button>
            </div>
          </div>
        )}

        {stage === 1 && (
          <div className="bin-panel">
            <div className="bin-readouts">
              <div className="bin-meter-box">
                <small>{t('mg.radio.shiftedSignal')}</small>
                <strong className="bin-target-num">{cipher}</strong>
              </div>
              <div className="bin-meter-box">
                <small>{t('mg.radio.shift')}</small>
                <strong className="bin-cur-num">{shift}</strong>
              </div>
              <div className="bin-meter-box">
                <small>{t('mg.radio.decodedText')}</small>
                <code className="bin-code">{decodedCaesar}</code>
              </div>
            </div>
            <div className="radio-wheel">
              <button
                type="button"
                className="kit kit-cream kit-sm"
                onClick={() => {
                  setShift((s) => (s + 25) % 26);
                  play('click');
                }}
              >
                −1
              </button>
              <input
                type="range"
                min={0}
                max={25}
                value={shift}
                onChange={(e) => setShift(Number(e.target.value))}
              />
              <button
                type="button"
                className="kit kit-cream kit-sm"
                onClick={() => {
                  setShift((s) => (s + 1) % 26);
                  play('click');
                }}
              >
                +1
              </button>
            </div>
          </div>
        )}

        {stage === 2 && (
          <div className="bin-panel">
            <div className="bin-readouts">
              <div className="bin-meter-box">
                <small>{t('mg.radio.fullMessage')}</small>
                <strong className="bin-cur-num is-match">
                  {signal.first} · {signal.second}
                </strong>
              </div>
              <div className="bin-meter-box">
                <small>{t('mg.radio.arrives')}</small>
                <code className="bin-code">{t('mg.radio.arrivesVal')}</code>
              </div>
            </div>
          </div>
        )}

        {showHint && (
          <div className="minigame-hint">
            <b>{t('mg.hintLabel')}</b> {hintText}
          </div>
        )}

        <div className="minigame-foot">
          <button
            className="kit kit-cream"
            onClick={() => {
              setShowHint((h) => !h);
              play('click');
            }}
          >
            {showHint ? t('mg.hideHint') : t('mg.needHint')}
          </button>
          {stage === 0 ? (
            <button className="kit kit-teal" onClick={checkStage1}>
              {t('mg.radio.decodeWord')}
            </button>
          ) : stage === 1 ? (
            <button className="kit kit-teal" onClick={checkStage2}>
              {t('mg.radio.lockShift')}
            </button>
          ) : (
            <button className="kit kit-amber kit-lg" onClick={onFinish}>
              {t('mg.radio.guideSurvivor')}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
