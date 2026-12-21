import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { setLocale, translateMessage } from '../../src/game/i18n';
import { buildTerrainOracle } from '../../src/game/terrain';
import {
  cardCoach,
  checkCards,
  machineSays,
  resetLessonRuns,
  TEXT_LESSONS,
  textCoach,
} from '../../src/game/ui/concepts/lessons';
import { explainCodeLine } from '../../src/game/ui/editors/codeExplainer';
import { describeBuilding } from '../../src/game/ui/terminals/buildingInfo';

/**
 * Locks exact English output of Phase-1 ported modules against commit 9e11cc5,
 * and verifies that switching to ar-EG at runtime updates output dynamically
 * (no module-load language freeze).
 */
describe('Phase 1 English-lock regression tests (vs 9e11cc5)', () => {
  beforeEach(() => {
    setLocale('en');
    resetLessonRuns();
  });

  afterEach(() => {
    setLocale('en');
    resetLessonRuns();
  });

  it('locks explainCodeLine English output for all REBOOT Script constructs', () => {
    const cases: Array<[string, string]> = [
      ['', 'Blank spacing line'],
      ['# hello', 'Comment — note for humans (ignored by the machine)'],
      ['repeat 3 times:', 'Repeats the indented lines below 3 times'],
      ['repeat forever:', 'Loops the indented lines endlessly until stopped'],
      ['while hub is not full:', 'Keeps looping as long as "hub is not full" is true'],
      ['for each pile in piles:', 'Steps through every item in "piles", naming it "pile"'],
      ['function haul(src, dst):', 'Defines reusable function "haul" taking input(s): src, dst'],
      ['function bring():', 'Defines reusable function "bring" (no inputs)'],
      ['return "hub"', 'Sends "hub" back to whoever called this function'],
      ['if hub is full:', 'Checks "hub is full" — runs indented block only if true'],
      ['else if warehouse is full:', 'Otherwise checks "warehouse is full"'],
      ['else:', 'Fallback branch — runs when the "if" check above was false'],
      ['try:', 'Protected block — tries running the risky lines safely'],
      ['on error:', 'Safety net — runs automatically if anything in "try:" fails'],
      ['when message "go":', 'Listens on radio and runs when "go" arrives'],
      ['send "go"', 'Broadcasts "go" over radio to all machines'],
      ['set piles to ["a", "b"]', 'Creates a list named "piles" holding ["a", "b"]'],
      ['set trips to 0', 'Stores 0 inside variable "trips"'],
      ['go to scrap pile', 'Drives to scrap pile'],
      ['pick up materials', 'Loads materials into the truck bed'],
      ['drop all', 'Unloads all cargo at the current store or site'],
      ['wait 2 seconds', 'Pauses execution for 2 seconds'],
      ['say "hi"', 'Shows speech bubble & logs "hi" to Log Console (K)'],
      ['craft repair kit', 'Orders this building to produce repair kit'],
      ['route output to hub', 'Routes building output automatically to hub'],
      ['turn on', 'Switches this Floodlight ON (6 kW, lights nearby buildings at night)'],
      ['turn off', 'Switches this Floodlight OFF (0 kW, saves power during the day)'],
      ['explore next', 'Drives to the nearest undiscovered exploration site in the outer valley'],
      ['haul("a", "b")', 'Calls function "haul" with input(s): "a", "b"'],
      ['bring()', 'Calls function "bring"'],
      ['something_else', 'Executes this instruction'],
    ];

    for (const [code, expected] of cases) {
      expect(explainCodeLine(code), `EN explainCodeLine(${code})`).toBe(expected);
    }

    // Dynamic locale switch works without re-importing module.
    setLocale('ar-EG');
    expect(explainCodeLine('drop all')).not.toBe('Unloads all cargo at the current store or site');
    setLocale('en');
    expect(explainCodeLine('drop all')).toBe('Unloads all cargo at the current store or site');
  });

  it('locks lessons.ts English output (checkCards, machineSays, cardCoach, textCoach)', () => {
    expect(checkCards([{ verb: 'pick', resource: 'materials' }]).reason).toBe(
      'Cart-1 isn’t at the scrap pile yet. Where does it go first?',
    );
    expect(
      checkCards([
        { verb: 'go', place: 'hub' },
        { verb: 'pick', resource: 'materials' },
      ]).reason,
    ).toBe('There’s nothing to pick up at the hub.');
    expect(checkCards([{ verb: 'drop' }]).reason).toBe(
      'Cart-1’s hands are empty here. It hasn’t picked anything up yet.',
    );
    expect(
      checkCards([
        { verb: 'go', place: 'scrap pile' },
        { verb: 'pick', resource: 'materials' },
        { verb: 'drop' },
      ]).reason,
    ).toBe('This drops the load back on the pile. Drive to the hub first.');
    expect(
      checkCards([
        { verb: 'go', place: 'scrap pile' },
        { verb: 'pick', resource: 'materials' },
      ]).reason,
    ).toBe('Cart-1 never drops a load at the hub.');

    expect(machineSays('Nothing to drop')).toBe(
      'Drop all? But my hands are empty. I haven’t picked anything up!',
    );
    expect(machineSays('Nothing here to pick up')).toBe(
      'Pick up? There’s nothing here. I have to be at the scrap pile first.',
    );
    expect(machineSays('Storage is full')).toBe('There’s no room left here to drop my load!');
    expect(machineSays('Pile is empty')).toBe('This pile is empty. There’s nothing left to pick up!');

    const world = createCampaignWorld(buildTerrainOracle());
    const cart = world.machines[0];
    const prog = world.program(cart.programId!)!;
    prog.source = 'go to scrap pile\npick up materials\ngo to hub\ndrop all';

    const orderCoach = cardCoach(world, cart, prog, 'order');
    expect(orderCoach?.line).toBe(
      'Cart-1 is back, but its cards got jumbled. Press ▶ Run and watch what it does.',
    );
    expect(orderCoach?.why).toBe(
      'Cart-1 does its cards one at a time, from the top down. If a card comes too early, Cart-1 gets stuck on it.',
    );

    const loopCoach = cardCoach(world, cart, prog, 'loop');
    expect(loopCoach?.line).toBe(
      'Cart-1 carries 4 Materials per trip, and the camp needs 16. Press ▶ Run and count the trips.',
    );
    expect(loopCoach?.why).toBe(
      'Repeat wraps your cards and runs them again and again, so you don’t have to press Run for every trip.',
    );

    for (const [objId, expected] of Object.entries(TEXT_LESSONS)) {
      const coach = textCoach(world, cart, prog, objId);
      expect(coach?.why).toBe(expected.why);
      expect(coach?.line).toBe(expected.watch ?? expected.fix);
    }

    // Dynamic switch to ar-EG works without frozen constants.
    setLocale('ar-EG');
    expect(machineSays('Nothing to drop')).not.toBe(
      'Drop all? But my hands are empty. I haven’t picked anything up!',
    );
  });

  it('locks buildingInfo.ts English output across building states', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    const hub = world.buildings.find((b) => b.type === 'hub')!;
    const damagedHub = describeBuilding(world, hub);
    expect(damagedHub.statusLabel).toBe('Broken');

    hub.state = 'construction';
    expect(describeBuilding(world, hub).statusLabel).toBe('Being built');

    hub.state = 'operational';
    hub.powered = true;
    const opHub = describeBuilding(world, hub);
    expect(opHub.statusLabel).toBe('Working');
    expect(opHub.makes[0]).toMatch(/^Storage: \d+\/\d+ used$/);

    const farm = world.addBuilding('farm', 20, 20, 0, 'operational');
    const farmInfo = describeBuilding(world, farm);
    expect(farmInfo.statusLabel).toBe('Stopped');
    expect(farmInfo.chain?.map((c) => c.label)).toEqual(['Power', 'Water Pump', 'Hydro Farm']);
    expect(farmInfo.needs.some((n) => n.short === 'No water')).toBe(true);

    setLocale('ar-EG');
    expect(describeBuilding(world, hub).statusLabel).not.toBe('Working');
  });

  it('locks world.ts toast English text and verifies locale-free sim emission + UI translation', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    world.drainEvents();

    // Emitting while locale is ar-EG must still store exact English in the sim event!
    setLocale('ar-EG');
    // Find a valid flat spot for placing a Solar Array.
    let placed = null;
    for (let x = -40; x <= 40 && !placed; x += 4) {
      for (let z = -40; z <= 40 && !placed; z += 4) {
        if (world.canPlace('solar', x, z, 0).ok) {
          placed = world.placeConstruction('solar', x, z, 0);
        }
      }
    }
    expect(placed).not.toBeNull();
    const events = world.drainEvents();
    const toastEv = events.find((e) => e.type === 'toast');
    expect(toastEv).toBeDefined();
    if (toastEv && toastEv.type === 'toast') {
      expect(toastEv.text).toBe(`Solar Array site placed: needs ${placed!.required} Materials.`);
      expect(toastEv.key).toBe('world.toast.sitePlaced');
      // UI renders Egyptian Arabic in ar-EG
      expect(translateMessage(toastEv.text, toastEv.key, toastEv.vars)).not.toBe(toastEv.text);
      // UI renders exact English in en
      setLocale('en');
      expect(translateMessage(toastEv.text, toastEv.key, toastEv.vars)).toBe(toastEv.text);
    }
  });
});
