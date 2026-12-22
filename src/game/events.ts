import { UI_THEME } from '../style/uiTheme';
import { play } from './audio/sfx';
import { requestSettlerLine } from './assistant/settlerLineClient';
import { libraryEntry } from './content/library';
import { MISSIONS } from './content/missions';
import { doneFlag, LEARNED, seenFlag } from './ui/concepts/lessons';
import { t } from './i18n';
import {
  displayMachineName,
  displaySettlerName,
  formatRepairedToast,
  professionLabel,
  professionRoleDesc,
  resourceLabel,
  translateSimText,
} from './i18n/content';
import { burst, pulseRing, shakeCamera } from './scene/effects/vfxQueue';
import { noteMissionCompleted, noteMissionStarted, noteRuntimeError } from './report/learningJournal';
import { saveGame } from './session';
import { BUILDING_DEFS, PROFESSION_META } from './sim/defs';
import type { GameEvent } from './sim/types';
import type { GameWorld } from './sim/world';
import { useGame } from './store';

const RESOURCE_COLOR = {
  materials: UI_THEME.wood,
  supplies: UI_THEME.teal,
  repairKits: UI_THEME.rust,
} as const;

/** Turns simulation events into sounds, effects, toasts and banners. */
export function handleGameEvents(world: GameWorld, events: GameEvent[]): void {
  const st = useGame.getState();
  for (const e of events) {
    switch (e.type) {
      case 'delivered':
        st.floater(e.x, e.z, `+${e.amount} ${resourceLabel(e.kind)}`, RESOURCE_COLOR[e.kind]);
        burst('sparkle', e.x, e.z);
        if (e.by === 'hero' || world.machine(e.by)) play('deliver');
        break;
      case 'picked':
        burst('dust', e.x, e.z);
        if (e.by === 'hero') play('pickup');
        break;
      case 'construction-started': {
        const b = world.building(e.buildingId);
        if (b) burst('build', b.x, b.z);
        play('place');
        break;
      }
      case 'construction-done': {
        const b = world.building(e.buildingId);
        if (b) {
          burst('build', b.x, b.z);
          burst('sparkle', b.x, b.z);
          pulseRing(b.x, b.z, 'amber', 11);
          shakeCamera(0.45);
        }
        play('complete');
        break;
      }
      case 'repaired':
        burst('sparks', e.x, e.z);
        pulseRing(e.x, e.z, 'amber', 9);
        shakeCamera(0.4);
        play('repair');
        st.toast(formatRepairedToast(e.label), 'good', undefined, undefined, () => formatRepairedToast(e.label));
        break;
      case 'machine-error': {
        noteRuntimeError(e.message);
        const m = world.machine(e.machineId);
        play('error');
        // With its code panel open, the panel already shows the stuck card and explains it.
        if (st.terminalMachineId !== e.machineId) {
          const machineName = m?.name;
          const renderError = () =>
            t(
              'events.machineStopped',
              {
                name: machineName ? displayMachineName(machineName) : t('events.aMachine', undefined, 'A machine'),
                line: e.line,
                msg: e.message,
              },
              '{name} stopped on line {line}: {msg}',
            );
          st.toast(renderError(), 'warn', undefined, undefined, renderError);
        }
        break;
      }
      case 'machine-done': {
        // Keep HUD quiet when a routine program finishes; status dot & inspector already show Idle.
        break;
      }
      case 'settler-arrived': {
        const s = world.settler(e.settlerId);
        if (s) {
          const meta = PROFESSION_META[s.profession];
          const canWork = s.canWork;
          const prof = s.profession;
          const rawName = s.name;
          const renderArrived = () => {
            const name = displaySettlerName(rawName);
            return canWork
              ? t(
                  'events.settlerArrivedWorker',
                  {
                    emoji: meta.emoji,
                    name,
                    role: professionLabel(prof),
                    desc: professionRoleDesc(prof),
                  },
                  '{emoji} {name} the {role} arrived · {desc}',
                )
              : t('events.settlerArrivedResident', { name }, '{name} has arrived in the valley.');
          };
          st.toast(renderArrived(), 'good', undefined, undefined, renderArrived);
        }
        break;
      }
      case 'hero-blocked':
        st.toast(translateSimText(e.message), 'warn', undefined, undefined, () => translateSimText(e.message));
        play('error');
        break;
      case 'unlock': {
        // Core concepts already show the single "New Concept Learned" modal upon completion —
        // skip the duplicate "New in your Library" banner so no concept pops up twice!
        if (e.entryId === 'messages') {
          const entry = libraryEntry(e.entryId);
          if (entry) {
            useGame.setState({ unlockBanner: { entryId: e.entryId, at: performance.now() } });
            play('unlock');
          }
        }
        break;
      }
      case 'objective-done':
        play('objective');
        saveGame(true);
        break;
      case 'mission-done': {
        noteMissionCompleted(e.missionId);
        play('complete');
        const idx = MISSIONS.findIndex((x) => x.id === e.missionId);
        // Retire unseen concept cards from strictly earlier chapters so they never leak into this chapter's completion card.
        if (idx > 0) {
          for (let i = 0; i < idx; i++) {
            for (const o of MISSIONS[i].objectives) {
              if (LEARNED[o.id] && world.flags.has(doneFlag(o.id))) world.flags.add(seenFlag(o.id));
            }
          }
        }
        saveGame(true);
        const hub = world.buildings.find((b) => b.type === 'hub');
        if (hub) {
          pulseRing(hub.x, hub.z, 'amber', 18);
          burst('sparkle', hub.x, hub.z);
        }
        const m = idx >= 0 ? MISSIONS[idx] : undefined;
        const next = idx >= 0 ? MISSIONS[idx + 1] : undefined;
        if (m) {
          useGame.setState({
            chapterComplete: {
              missionId: m.id,
              number: m.number,
              act: m.act,
              title: m.title,
              giver: m.giver,
              learn: m.brief.learn,
              objectives: m.objectives.map((o) => o.text),
              outro: m.outro,
              next: next ? { number: next.number, act: next.act, title: next.title } : undefined,
              completedAt: performance.now(),
            },
            briefOpen: false,
            offerDeferred: false,
          });
        }
        break;
      }
      case 'mission-started': {
        noteMissionStarted(e.missionId);
        const idx = MISSIONS.findIndex((x) => x.id === e.missionId);
        if (idx > 0) {
          for (let i = 0; i < idx; i++) {
            for (const o of MISSIONS[i].objectives) {
              if (LEARNED[o.id] && world.flags.has(doneFlag(o.id))) world.flags.add(seenFlag(o.id));
            }
          }
        }
        if (useGame.getState().chapterComplete?.missionId !== e.missionId) {
          useGame.setState({ chapterComplete: null });
        }
        break;
      }
      case 'tier':
        play('complete');
        break;
      case 'hub-boot': {
        const hub = world.buildings.find((b) => b.type === 'hub');
        if (hub) {
          burst('boot', hub.x, hub.z);
          pulseRing(hub.x, hub.z, 'cyan', 20);
          shakeCamera(0.75);
        }
        play('boot');
        useGame.setState({ cinematic: { kind: 'hub-boot', started: performance.now(), duration: 6 } });
        break;
      }
      case 'minigame-ready':
        play('unlock');
        useGame.setState({ minigame: e.kind });
        break;
      case 'toast':
        st.toast(e.text, e.tone, e.key, e.vars);
        break;
      case 'say':
        play('dialogue');
        break;
      case 'impact':
        burst('sparks', e.x, e.z);
        burst('dust', e.x, e.z);
        shakeCamera(Math.min(0.45, 0.14 + e.strength * 0.25));
        play('error');
        break;
      case 'hero-reached': {
        useGame.setState({ selection: e.target });
        if (e.target.kind === 'settler') {
          const s = world.settler(e.target.id);
          if (s) {
            const chat = settlerChat(world, s.id);
            world.say([{ speaker: s.role, text: chat.text, key: chat.key, vars: chat.vars }]);
          }
        }
        break;
      }
      case 'power-delta':
        st.floater(e.x, e.z, e.text, e.good ? UI_THEME.green : UI_THEME.rust);
        break;
      case 'work-order-offered': {
        const locale = world.voiceContext.locale ?? 'en';
        const ageBand = st.profile?.age_band ?? null;
        void requestSettlerLine({
          templateId: e.orderId,
          speaker: e.speaker,
          ageBand,
          locale,
          problemHint: e.fallbackText,
          fallbackText: e.fallbackText,
        }).then((res) => {
          world.workOrders.updateTraceLine(e.orderId, {
            lineSource: res.source,
            validationOk: res.validationOk,
            validationReason: res.reason,
            linePreview: res.text,
          });
          if (res.source === 'llm' && res.validationOk) {
            const settler = world.settlers.find((s) => s.role === e.speaker || s.name.toLowerCase() === e.speaker);
            if (settler?.bubble && world.time < settler.bubble.until) {
              settler.bubble = { ...settler.bubble, text: res.text };
            }
          }
          useGame.getState().bump();
        });
        break;
      }
      case 'work-order-completed': {
        burst('sparkle', e.x, e.z);
        burst('sparks', e.x, e.z);
        pulseRing(e.x, e.z, 'cyan', 12);
        shakeCamera(0.35);
        play('complete');
        if (world.workOrders.lastBeforeAfter) {
          useGame.setState({ beforeAfterCard: world.workOrders.lastBeforeAfter });
        }
        break;
      }
    }
  }
}

export function buildingLabel(world: GameWorld, id: string): string {
  const b = world.building(id);
  return b ? BUILDING_DEFS[b.type].label : '';
}

/** A short line from a settler that reflects how they are doing. */
function settlerChat(
  world: GameWorld,
  id: string,
): { text: string; key: string; vars?: Record<string, string> } {
  const s = world.settler(id)!;
  if (s.hungry) {
    return {
      text: 'I can\u2019t remember the last proper meal. Supplies, please.',
      key: 'events.settlerChat.hungry',
    };
  }
  if (!s.homeId) {
    return {
      text: 'Sleeping under the sky gets old fast. A shelter would help.',
      key: 'events.settlerChat.noHome',
    };
  }
  if (s.morale > 75) {
    return {
      text: 'Lights on, food in the store, a roof. Feels like a real place again.',
      key: 'events.settlerChat.happy',
    };
  }
  if (world.power.demand > world.power.produced) {
    return {
      text: 'The lights keep flickering. Do we have enough power?',
      key: 'events.settlerChat.powerLow',
    };
  }
  return {
    text: `${s.status}. Things are getting better, slowly.`,
    key: 'events.settlerChat.default',
    vars: { status: translateSimText(s.status) },
  };
}
