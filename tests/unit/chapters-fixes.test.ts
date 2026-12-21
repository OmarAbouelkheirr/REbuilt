import { describe, expect, it } from 'vitest';
import { CampVoiceRuntime, type VoiceObservation } from '../../src/game/content/campVoices';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { buildTerrainOracle } from '../../src/game/terrain';
import { useGame } from '../../src/game/store';
import { detectConceptLines } from '../../src/game/ui/concepts/ConceptCard';
import { isExpertProfile, resolveShowCardsTab, resolveTextMode } from '../../src/game/ui/terminals/Terminal';

function makeWorld() {
  return createCampaignWorld(buildTerrainOracle());
}

describe('1.3 Programmer never flashes Cards/Blocks', () => {
  it('forces Code mode synchronously for programmer/knows_language profiles even before task resolves', () => {
    const coder = { age_band: '14_17', experience: 'programmer' };
    const knows = { age_band: '10_13', experience: 'knows_language' };
    const novice = { age_band: 'under_10', experience: 'first_time' };

    expect(isExpertProfile(coder)).toBe(true);
    expect(isExpertProfile(knows)).toBe(true);
    expect(isExpertProfile(novice)).toBe(false);

    // Even in Ch4 (missionIdx=3) with hasCards=true, textUnlocked=false, textPref=false, mode=null:
    expect(resolveShowCardsTab(coder, false, 3, true)).toBe(false);
    expect(
      resolveTextMode({
        profile: coder,
        incompatible: false,
        mode: null,
        hasProgram: true,
        readOnly: false,
        showCardsTab: true,
        textUnlocked: false,
        textPref: false,
      }),
    ).toBe(true);

    // Novice still gets Cards when unlocked conditions allow it.
    expect(resolveShowCardsTab(novice, false, 3, true)).toBe(true);
    expect(
      resolveTextMode({
        profile: novice,
        incompatible: false,
        mode: null,
        hasProgram: true,
        readOnly: false,
        showCardsTab: true,
        textUnlocked: false,
        textPref: false,
      }),
    ).toBe(false);
  });
});

describe('1.6 Single message channel per type', () => {
  it('emits settler problem lines only as world bubbles, never duplicating into SpeechCard dialogue', () => {
    const w = makeWorld();
    w.addSettler('Teo', 'teo', 'p3-worker-technician', 4, 4);
    const voices = new CampVoiceRuntime();
    const obs: VoiceObservation = {
      id: 'test-dark',
      speaker: 'teo',
      tier: 'talk',
      cooldownSeconds: 60,
      when: () => true,
      text: { en: 'The workshop is dark!', ar: 'الورشة ضلمة!' },
    };

    const emitted = voices.evaluate(w, { locale: 'en' }, [obs]);
    expect(emitted).not.toBeNull();
    const teo = w.settlers.find((s) => s.name === 'Teo')!;
    expect(teo.bubble?.text).toBe('The workshop is dark!');
    // Must NOT also appear in SpeechCard queue (world.dialogue)
    expect(w.dialogue.some((d) => d.text === 'The workshop is dark!')).toBe(false);
  });

  it('keeps at most 1 toast visible and deduplicates repeated active toast text', () => {
    useGame.setState({ toasts: [] });
    useGame.getState().toast('Saved!', 'good');
    useGame.getState().toast('Saved!', 'good');
    expect(useGame.getState().toasts).toHaveLength(1);
    useGame.getState().toast('No materials left', 'warn');
    expect(useGame.getState().toasts).toHaveLength(1);
    expect(useGame.getState().toasts[0].text).toBe('No materials left');
  });
});

describe('1.1 Outcome-based objectives (Variables & Conditions)', () => {
  it('rejects constant `say 1` for variables objective and accepts strictly increasing delivery counts', () => {
    const w = makeWorld();
    const cart = w.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1');
    if (!cart) throw new Error('expected starter hauler');
    cart.state = 'idle';
    cart.name = 'Cart-1';

    // Simulate a constant `say 1` across two real deliveries -> must NOT set machine_counted_deliveries
    const constProg = w.addProgram('Const', 'say 1', [cart.id]);
    w.assignProgram(cart.id, constProg.id);
    cart.stats.trips = 1;
    w.runProgram(constProg.id);
    for (let i = 0; i < 40; i++) w.tick();
    cart.stats.trips = 2;
    w.runProgram(constProg.id);
    for (let i = 0; i < 40; i++) w.tick();
    expect(w.flags.has('machine_said_number')).toBe(true);
    expect(w.flags.has('machine_counted_deliveries')).toBe(false);

    // Simulate strictly increasing counts tied to real deliveries -> MUST set machine_counted_deliveries
    const incProg = w.addProgram('Inc', 'set trips to 2\nsay trips', [cart.id]);
    w.assignProgram(cart.id, incProg.id);
    cart.stats.trips = 3;
    w.runProgram(incProg.id);
    for (let i = 0; i < 40; i++) w.tick();
    expect(w.flags.has('machine_counted_deliveries')).toBe(true);
  });

  it('requires checking a full hub and continuing without crash for conditions objective', () => {
    const w = makeWorld();
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    const cart = w.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1');
    if (!cart) throw new Error('expected starter hauler');
    cart.state = 'idle';
    cart.name = 'Cart-1';

    // Hub NOT full -> checking `if hub is full:` must NOT complete cond_handled_full_hub
    hub.state = 'operational';
    hub.stock.materials = 10;
    const p = w.addProgram('Cond', 'if hub is full:\n    wait 1 seconds\nelse:\n    wait 1 seconds', [
      cart.id,
    ]);
    w.assignProgram(cart.id, p.id);
    w.runProgram(p.id);
    for (let i = 0; i < 40; i++) w.tick();
    expect(w.flags.has('cond_handled_full_hub')).toBe(false);

    // Hub IS full -> checking `if hub is full:` and continuing without crash MUST complete cond_handled_full_hub
    hub.stock.materials = 80;
    w.runProgram(p.id);
    for (let i = 0; i < 40; i++) w.tick();
    expect(w.flags.has('cond_handled_full_hub')).toBe(true);
  });
});

describe('1.7 ConceptCard AST line detection', () => {
  it('detects the right target lines for each concept', () => {
    expect(
      detectConceptLines('repeat 4 times:\n    go to scrap pile\n    pick up materials', 'loop'),
    ).toEqual([1]);

    expect(
      detectConceptLines(
        'set trips to 0\nrepeat 2 times:\n    set trips to trips + 1\n    say trips',
        'variables',
      ),
    ).toEqual([1, 4]);

    expect(
      detectConceptLines('if hub is full:\n    wait 2 seconds\nelse:\n    drop all', 'conditions'),
    ).toEqual([1]);

    expect(
      detectConceptLines('function bring_scrap():\n    go to scrap pile\nbring_scrap()', 'func-define'),
    ).toEqual([1]);

    expect(
      detectConceptLines('set piles to ["scrap pile"]\nfor each pile in piles:\n    go to pile', 'use-lists'),
    ).toEqual([2]);

    expect(
      detectConceptLines('try:\n    go to scrap pile\non error:\n    wait 1 seconds', 'catch-error'),
    ).toEqual([1]);
  });
});
