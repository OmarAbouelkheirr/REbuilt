/**
 * Proactive camp voices ("أصوات الكامب").
 * Settlers observe the live simulation and speak on their own — the player never has to click a settler
 * to learn about a problem, and never chats back (questions go to the HUB assistant).
 * Pure TypeScript: no React or Three.js.
 */
import type { AgeBand } from '../assistant/profile';
import { WORK_ORDER_AGE_TONES } from './workOrderAgeTones';
import { gradeLampBatteryProgram, gradeWorkshopProgram } from '../sim/buildingEval';
import { BALANCE } from '../sim/defs';
import type { Building, CharacterClip, Settler } from '../sim/types';
import type { GameWorld } from '../sim/world';

export type SpeechTier = 'mutter' | 'talk' | 'debate';
export type VoiceSpeaker = 'teo' | 'ruth' | 'mara' | 'nadia';
export type VoiceLocale = 'ar' | 'en';

export interface VoiceContext {
  editorOpen?: boolean;
  lessonRunning?: boolean;
  locale?: VoiceLocale;
  ageBand?: AgeBand | null;
}

export interface DebateTurn {
  speaker: VoiceSpeaker;
  text: { ar: string; en: string };
  clip?: CharacterClip;
}

export interface VoiceObservation {
  id: string;
  speaker: VoiceSpeaker;
  tier: SpeechTier;
  /** Minimum seconds between firing this observation again. */
  cooldownSeconds: number;
  /** Maximum reminders after the initial observation (capped at 1 by anti-spam rules). */
  maxReminders?: number;
  /** Seconds after initial fire before the single reminder may fire. */
  reminderAfterSeconds?: number;
  /** Work order template id to offer when this observation fires (if eligible). */
  workOrderId?: string;
  /** Optional clip to play on the settler briefly when this triggers. */
  clip?: CharacterClip;
  /** Optional target building to approach/point at. */
  findBuilding?: (w: GameWorld) => Building | undefined;
  /** Optional two-settler sequential turns for `tier === 'debate'`. */
  debateLines?: readonly DebateTurn[];
  /** Condition checked against the live sim. */
  when: (w: GameWorld) => boolean;
  /** Fallback text (text-only, no voice). */
  text: { ar: string; en: string };
  reminderText?: { ar: string; en: string };
}

export interface VoiceEmission {
  observationId: string;
  speaker: VoiceSpeaker;
  tier: SpeechTier;
  text: string;
  isReminder: boolean;
  workOrderId?: string;
  buildingId?: string;
  debateTurns?: { speaker: VoiceSpeaker; text: string }[];
}

export const CAMP_VOICE_OBSERVATIONS: readonly VoiceObservation[] = [
  {
    id: 'gen-overload',
    speaker: 'mara',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    clip: 'Idle_FoldArms_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'generator' && b.state === 'operational'),
    when: () => false,
    text: {
      ar: 'المولّد بيفصل! لازم نشغّل الحاجات بالترتيب: الـ Hub الأول، بعده النور، بعده باقي الكامب.',
      en: 'The generator is tripping! Start loads in order: Hub first, then lights, then the rest.',
    },
    reminderText: {
      ar: 'لسه عدّاد الكهربا بيقع — رتّب تشغيل الأحمال.',
      en: 'The power meter is still tripping — order the startup loads.',
    },
  },
  {
    id: 'pump-site-needed',
    speaker: 'ruth',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'pump-site',
    clip: 'Idle_Talking_Loop',
    findBuilding: (w) =>
      w.buildings.find((b) => b.type === 'water') ?? w.buildings.find((b) => b.type === 'hub'),
    when: (w) =>
      w.flags.has('machine_delivered_hub') && !w.workOrders.isSolved('pump-site'),
    text: {
      ar: 'قريب هنزرع، والزرع محتاج مية! ابني طلمبة من المحل ووصّل خامات للموقع ده.',
      en: 'Soon we will farm, and crops need water! Place a Water Pump from the Shop, then deliver materials there.',
    },
    reminderText: {
      ar: 'لسه موقع الطلمبة مستني خامات يا بطل.',
      en: 'The Water Pump site is still waiting for materials.',
    },
  },
  {
    id: 'warehouse-full-obs',
    speaker: 'teo',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'warehouse-full',
    clip: 'Idle_FoldArms_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'warehouse' && b.state === 'operational'),
    when: (w) => {
      const wh = w.buildings.find((b) => b.type === 'warehouse' && b.state === 'operational');
      return Boolean(
        wh &&
          !w.workOrders.isSolved('warehouse-full') &&
          (w.freeSpace(wh) <= 0 || w.flags.has('done_catch-error')),
      );
    },
    text: {
      ar: 'المخزن اتملى والعربية واقفة ومش عارفة تعمل إيه! استخدم try وحوّد على الـ Hub.',
      en: 'The Warehouse is full and Cart-1 is stuck! Use try / on error to reroute to the Hub.',
    },
    reminderText: {
      ar: 'لسه المخزن مليان والعربية محتاجة try / on error.',
      en: 'Warehouse is still full — Cart-1 needs try / on error.',
    },
  },
  {
    id: 'warehouse-low-obs',
    speaker: 'nadia',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'warehouse-call',
    clip: 'Idle_Talking_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'warehouse' && b.state === 'operational'),
    when: (w) => {
      const wh = w.buildings.find((b) => b.type === 'warehouse' && b.state === 'operational');
      const comms = w.buildings.some((b) => b.type === 'comms' && b.state === 'operational');
      return Boolean(comms && wh && wh.stock.materials <= 4 && !w.workOrders.isCompleted('warehouse-call'));
    },
    text: {
      ar: 'حوّل! المخزن بيفضى ومحدش واخد باله — خلّيه يبعت رسالة والعربية ترد.',
      en: 'Copy! Warehouse stock is low — make it send a radio message so Cart-1 responds.',
    },
  },
  {
    id: 'nadia-ready-obs',
    speaker: 'nadia',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'nadia-explore',
    clip: 'Idle_Talking_Loop',
    when: (w) =>
      w.flags.has('scout_unlocked') &&
      !w.workOrders.isSolved('nadia-explore') &&
      (w.flags.has('done_far-valley') || w.workOrders.isSolved('lamp-battery')),
    text: {
      ar: 'ابعتني أستكشف الوادي البعيد! لما أرجع هنفتح ورشة الميكانيكي.',
      en: 'Send me to explore the Outer Valley! When I return we can unlock the Mechanic Garage.',
    },
  },
  {
    id: 'two-carts-obs',
    speaker: 'mara',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'two-carts',
    clip: 'Idle_Talking_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'workshop' && b.state === 'operational'),
    when: (w) =>
      w.flags.has('done_log-building') &&
      w.machines.some((m) => m.name === 'Cart-2') &&
      !w.workOrders.isSolved('two-carts'),
    text: {
      ar: 'كل عربية ليها كود وواحدة بتغلط! اعمل دالة واحدة تشغّل العربيتين 🚚🚚',
      en: 'Each cart has separate code and one keeps messing up! Make one shared function for both.',
    },
    reminderText: {
      ar: 'لسه مستنيين دالة واحدة تشتغل للعربيتين.',
      en: 'Still waiting on one shared function for both carts.',
    },
  },
  {
    id: 'site-list-obs',
    speaker: 'mara',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'site-list',
    clip: 'Idle_Talking_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'substation'),
    when: (w) =>
      w.flags.has('done_list-sites') &&
      w.flags.has('used_functions') &&
      !w.workOrders.isSolved('site-list'),
    text: {
      ar: 'حطيت موقع شيلتر وموقع بنك بطارية! حطهم في قايمة وfor each عشان العربية تلف عليهم 📋',
      en: 'We need a Battery Bank and Shelter — place them from the Shop and supply them with a list + for each.',
    },
    reminderText: {
      ar: 'لسه المواقع مستنية قايمة وfor each.',
      en: 'The building sites are still waiting on a list with for each.',
    },
  },
  {
    id: 'dark-workshop',
    speaker: 'teo',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'lamp-night',
    clip: 'Idle_FoldArms_Loop',
    findBuilding: (w) =>
      w.buildings.find((b) => b.type === 'lamp' && b.state === 'operational') ??
      w.buildings.find((b) => b.type === 'workshop') ??
      w.buildings.find((b) => b.type === 'hub'),
    when: (w) => {
      if (w.workOrders.isSolved('lamp-night')) return false;
      const lamp = w.buildings.find((b) => b.type === 'lamp' && b.state === 'operational');
      if (w.flags.has('done_conditions')) return !lamp || !w.lampHasNightRule(lamp);
      if (!lamp) return false;
      if (!w.isNightNow()) return false;
      const workshop = w.buildings.find((b) => b.type === 'workshop' && b.state === 'operational');
      return Boolean(workshop) && !w.lampHasNightRule(lamp);
    },
    text: {
      ar: 'يا هندسة! الكشاف بيولّع الضهر ويسيبنا في الضلمة بالليل 😩 الشغل نايم.',
      en: 'Hey chief! The floodlight burns power at noon and leaves us in the dark at night — work is crawling.',
    },
    reminderText: {
      ar: 'لسه مستنيين الكشاف يشتغل بالليل لوحده يا هندسة.',
      en: 'Still waiting on that floodlight rule for night shift.',
    },
  },
  {
    id: 'lamp-battery-low',
    speaker: 'teo',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'lamp-battery',
    clip: 'Idle_FoldArms_Loop',
    findBuilding: (w) =>
      w.buildings.find((b) => b.type === 'lamp' && b.state === 'operational') ??
      w.buildings.find((b) => b.type === 'hub'),
    when: (w) => {
      if (!w.workOrders.isSolved('lamp-night')) return false;
      if (w.workOrders.isSolved('lamp-battery')) return false;
      if (w.flags.has('done_nadia-dawn')) return true;
      const lamp = w.buildings.find((b) => b.type === 'lamp' && b.state === 'operational');
      if (!lamp) return false;
      if (!w.isNightNow()) return false;
      if (w.power.batteryCap <= 0) return false;
      const pct = (w.power.batteryStored / w.power.batteryCap) * 100;
      if (pct >= 20) return false;
      if (!lamp.codeSource) return false;
      return !gradeLampBatteryProgram(lamp.codeSource).ok;
    },
    text: {
      ar: 'الكشاف شغّال طول الليل والبطارية قربت تخلص! لو خلصت كل حاجة هتقف 😱',
      en: 'The floodlight ran all night and the battery dropped under 20%! If it dies, everything stops.',
    },
    reminderText: {
      ar: 'يا هندسة، البطارية لسه بتفضى من الكشاف بالليل.',
      en: 'Chief, the battery is still draining from the floodlight at night.',
    },
  },
  {
    id: 'dark-farm',
    speaker: 'ruth',
    tier: 'talk',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    workOrderId: 'farm-night-light',
    clip: 'Idle_FoldArms_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'farm' && b.state === 'operational'),
    when: (w) => {
      if (!w.workOrders.isSolved('lamp-night')) return false;
      if (w.workOrders.isSolved('farm-night-light')) return false;
      const farm = w.buildings.find((b) => b.type === 'farm' && b.state === 'operational');
      if (!farm) return false;
      if (w.flags.has('done_night-lamp')) return true;
      if (!w.isNightNow()) return false;
      return !w.isBuildingLit(farm);
    },
    text: {
      ar: 'يا بطل، الزرع بيقف بالليل… المزرعة شغّالة بنص طاقتها والناس هتجوع 🥺',
      en: 'Hey chief, crops are stalling in the dark — the farm only runs at 50% at night!',
    },
    reminderText: {
      ar: 'لسه المزرعة ضلمة بالليل يا بطل.',
      en: 'The farm is still dark at night, chief.',
    },
  },
  {
    id: 'workshop-debate',
    speaker: 'mara',
    tier: 'debate',
    cooldownSeconds: BALANCE.dayNightSeconds,
    maxReminders: 1,
    reminderAfterSeconds: 120,
    workOrderId: 'workshop-materials',
    clip: 'Idle_Talking_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'workshop' && b.state === 'operational'),
    debateLines: [
      {
        speaker: 'mara',
        text: {
          ar: 'الورشة بتاكل كل الخامات ومش عارفة أبني الشيلتر!',
          en: 'The workshop eats all our materials — I cannot build the shelter!',
        },
        clip: 'Idle_FoldArms_Loop',
      },
      {
        speaker: 'teo',
        text: {
          ar: 'ومن غير عُدد التصليح العربيات هتعطل! إنت احكم يا هندسة.',
          en: 'And without repair kits the carts break down! You decide, chief.',
        },
        clip: 'Idle_Talking_Loop',
      },
    ],
    when: (w) => {
      const learnedIf =
        w.flags.has('used_conditionals') || w.library.has('conditionals') || w.flags.has('taught_conditions');
      if (!learnedIf) return false;
      const ws = w.buildings.find((b) => b.type === 'workshop' && b.state === 'operational');
      if (!ws) return false;
      if (w.workOrders.isCompleted('workshop-materials')) return false;
      return !ws.codeSource || !gradeWorkshopProgram(ws.codeSource).ok;
    },
    text: {
      ar: 'الورشة بتاكل كل الخامات ومش عارفة أبني الشيلتر!',
      en: 'The workshop eats all our materials — I cannot build the shelter!',
    },
    reminderText: {
      ar: 'لسه مستنيين قرارك بين الخامات وعُدد التصليح في الورشة.',
      en: 'Still waiting on your materials threshold rule for the workshop.',
    },
  },
  {
    id: 'low-food',
    speaker: 'ruth',
    tier: 'talk',
    cooldownSeconds: 120,
    maxReminders: 1,
    reminderAfterSeconds: 90,
    clip: 'Idle_FoldArms_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'farm' && b.state === 'operational') ?? w.buildings.find((b) => b.type === 'hub'),
    when: (w) => {
      if (w.settlers.length === 0) return false;
      const food = w.totalStock('supplies');
      return food <= Math.max(3, w.settlers.length);
    },
    text: {
      ar: 'الأكل قرب يخلص يا بطل! ابنوا مزرعة أو وصّلوا أكل قبل ما الناس تجوع 🥺',
      en: 'Food is running low! Build a Hydro Farm or haul supplies before the camp goes hungry.',
    },
    reminderText: {
      ar: 'يا بطل، مخزون الأكل لسه قليل جداً.',
      en: 'Chief, food reserves are still critically low.',
    },
  },
  {
    id: 'lamp-wrong-day',
    speaker: 'teo',
    tier: 'mutter',
    cooldownSeconds: 90,
    maxReminders: 0,
    clip: 'Idle_FoldArms_Loop',
    findBuilding: (w) => w.buildings.find((b) => b.type === 'lamp' && b.state === 'operational'),
    when: (w) => {
      if (w.isNightNow()) return false;
      return w.buildings.some(
        (b) => b.type === 'lamp' && b.state === 'operational' && Boolean(b.codeSource) && !b.switchedOff,
      );
    },
    text: {
      ar: 'النور ولّع الضهر 🙈',
      en: 'The light is ON in broad daylight!',
    },
  },
] as const;

export interface CampVoiceState {
  activeUntil: number;
  activeSpeaker: VoiceSpeaker | null;
  lastFiredAt: Record<string, number>;
  remindersSent: Record<string, number>;
}

/**
 * Evaluates camp voice observations with anti-spam rules:
 * - Only one settler talks at a time (a `debate` plays two sequential turns as one event).
 * - While an editor is open or a lesson is running, only `'mutter'` bubbles are allowed.
 * - Per-observation cooldown.
 * - At most one reminder per observation.
 */
export class CampVoiceRuntime {
  private state: CampVoiceState = {
    activeUntil: -Infinity,
    activeSpeaker: null,
    lastFiredAt: {},
    remindersSent: {},
  };

  reset(): void {
    this.state = {
      activeUntil: -Infinity,
      activeSpeaker: null,
      lastFiredAt: {},
      remindersSent: {},
    };
  }

  getActiveSpeaker(now: number): VoiceSpeaker | null {
    return now < this.state.activeUntil ? this.state.activeSpeaker : null;
  }

  /** Clear expired bubbles on settlers. */
  clearExpiredBubbles(world: GameWorld): void {
    for (const s of world.settlers) {
      if (s.bubble && world.time >= s.bubble.until) {
        s.bubble = undefined;
      }
    }
  }

  /** Finds a settler matching `speaker` (falls back to any settler if story NPC is not spawned). */
  private findSettler(world: GameWorld, speaker: VoiceSpeaker): Settler | undefined {
    return (
      world.settlers.find((s) => s.role === speaker) ??
      world.settlers.find((s) => s.name.toLowerCase() === speaker)
    );
  }

  /** Emits a one-off reaction (e.g. solved in preview or real night celebration). */
  emitDirect(
    world: GameWorld,
    speaker: VoiceSpeaker,
    tier: SpeechTier,
    text: string,
    ctx: VoiceContext = {},
    clip?: CharacterClip,
  ): boolean {
    const blockedByUi = Boolean(ctx.editorOpen || ctx.lessonRunning);
    if (tier !== 'mutter' && blockedByUi) return false;
    if (tier !== 'mutter' && world.time < this.state.activeUntil) return false;

    const duration = tier === 'mutter' ? 3.5 : 6.0;
    const settler = this.findSettler(world, speaker);
    if (settler) {
      settler.bubble = { text, until: world.time + duration, tier };
      if (clip && tier !== 'mutter') settler.clip = clip;
    }
    if (tier !== 'mutter') {
      // Settler lines live only in world bubbles (never duplicated into SpeechCard).
      this.state.activeUntil = world.time + duration;
      this.state.activeSpeaker = speaker;
    }
    return true;
  }

  /** Checks observations against the live world and fires at most one emission per tick. */
  evaluate(
    world: GameWorld,
    ctx: VoiceContext = {},
    observations: readonly VoiceObservation[] = CAMP_VOICE_OBSERVATIONS,
  ): VoiceEmission | null {
    this.clearExpiredBubbles(world);
    const locale: VoiceLocale = ctx.locale ?? 'en';
    const blockedByUi = Boolean(ctx.editorOpen || ctx.lessonRunning);

    for (const obs of observations) {
      // Anti-spam: while editor is open or lesson is running, only mutters are allowed.
      if (obs.tier !== 'mutter' && blockedByUi) continue;
      // Anti-spam: one settler talking at a time.
      if (obs.tier !== 'mutter' && world.time < this.state.activeUntil) continue;
      if (!obs.when(world)) continue;

      const last = this.state.lastFiredAt[obs.id];
      const sentReminders = this.state.remindersSent[obs.id] ?? 0;
      const maxRem = Math.min(1, obs.maxReminders ?? 0);

      let isReminder = false;
      if (last !== undefined) {
        const elapsed = world.time - last;
        if (elapsed < obs.cooldownSeconds) {
          // Check if a single reminder is allowed after reminderAfterSeconds.
          const after = obs.reminderAfterSeconds ?? Infinity;
          if (sentReminders < maxRem && elapsed >= after) {
            isReminder = true;
          } else {
            continue;
          }
        }
      }

      const building = obs.findBuilding?.(world);

      // Two-settler sequential debate (no reply buttons — player just decides via code).
      if (obs.tier === 'debate' && obs.debateLines && obs.debateLines.length >= 2 && !isReminder) {
        const turns = obs.debateLines.map((t) => ({ speaker: t.speaker, text: t.text[locale] }));
        const duration = 8.0;
        for (const t of obs.debateLines) {
          const s = this.findSettler(world, t.speaker);
          if (s) {
            s.bubble = { text: t.text[locale], until: world.time + duration, tier: 'debate' };
            if (t.clip) s.clip = t.clip;
          }
        }
        // Debate lines live only in world bubbles (never duplicated into SpeechCard).
        this.state.activeUntil = world.time + duration;
        this.state.activeSpeaker = obs.speaker;
        this.state.lastFiredAt[obs.id] = world.time;
        this.state.remindersSent[obs.id] = 0;

        return {
          observationId: obs.id,
          speaker: obs.speaker,
          tier: obs.tier,
          text: turns[0].text,
          isReminder: false,
          workOrderId: obs.workOrderId,
          buildingId: building?.id,
          debateTurns: turns,
        };
      }

      const agedOrderText =
        !isReminder && obs.workOrderId && ctx.ageBand
          ? WORK_ORDER_AGE_TONES[obs.workOrderId]?.[ctx.ageBand]?.[locale]
          : undefined;
      const text =
        isReminder && obs.reminderText
          ? obs.reminderText[locale]
          : (agedOrderText ?? obs.text[locale]);
      const duration = obs.tier === 'mutter' ? 3.5 : 6.5;
      const settler = this.findSettler(world, obs.speaker);

      if (settler) {
        settler.bubble = { text, until: world.time + duration, tier: obs.tier };
        if (obs.clip && obs.tier !== 'mutter') {
          settler.clip = obs.clip;
        }
        // Walk gently toward the hero when speaking (without hijacking carrying/building jobs).
        if (obs.tier === 'talk' && !settler.carrying && settler.task.kind === 'wander') {
          const hero = world.rover.mounted ? world.rover : world.hero;
          settler.path = [{ x: hero.x + 1.8, z: hero.z + 1.2 }];
          settler.clip = 'Walk_Loop';
        }
      }

      if (obs.tier !== 'mutter') {
        // Settler problem/request lines live only in world bubbles (never duplicated into SpeechCard).
        this.state.activeUntil = world.time + duration;
        this.state.activeSpeaker = obs.speaker;
      }

      if (isReminder) {
        this.state.remindersSent[obs.id] = sentReminders + 1;
      } else {
        this.state.lastFiredAt[obs.id] = world.time;
        this.state.remindersSent[obs.id] = 0;
      }

      return {
        observationId: obs.id,
        speaker: obs.speaker,
        tier: obs.tier,
        text,
        isReminder,
        workOrderId: obs.workOrderId,
        buildingId: building?.id,
      };
    }

    return null;
  }
}
