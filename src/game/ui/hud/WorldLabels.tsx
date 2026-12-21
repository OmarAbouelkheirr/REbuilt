import { useEffect, useRef } from 'react';
import { UI_THEME } from '../../../style/uiTheme';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import { labelView, projectToScreen } from '../../scene/labelProjection';
import { castName } from '../../assistant/profile';
import { displayPlace, displayQuotedText, t, useCodeLanguage, useLocale } from '../../i18n';
import { buildingTypeLabel, displayMachineName, professionLabel } from '../../i18n/content';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { describeBuilding } from '../terminals/buildingInfo';
import {
  BADGE_ABOVE_ARROW,
  buildingLabels,
  objectiveArrowHeight,
  objectiveBadgePosition,
} from '../../scene/objectiveMarker';
import { PROFESSION_ICON } from '../iconMaps';
import { Icon, type IconName } from '../Icons';

/** A DOM element kept over a moving world point; positions update in the canvas frame loop. */
function Anchored({
  get,
  height,
  children,
  className,
  buildingId,
}: {
  get: () => { x: number; z: number } | null;
  height: number | (() => number);
  children: React.ReactNode;
  className?: string;
  /** Set on a building's own label, so the objective arrow can stay above it. */
  buildingId?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const getRef = useRef(get);
  const heightRef = useRef(height);
  useEffect(() => {
    getRef.current = get;
    heightRef.current = height;
    if (buildingId && el.current && typeof height === 'number') {
      buildingLabels.set(buildingId, { height, px: el.current.offsetHeight });
    }
  });
  useEffect(() => {
    if (!buildingId) return;
    return () => {
      buildingLabels.delete(buildingId);
    };
  }, [buildingId]);
  useEffect(() => {
    const update = () => {
      const node = el.current;
      if (!node) return;
      const p = getRef.current();
      const h = heightRef.current;
      const up = typeof h === 'number' ? h : h();
      const s = p ? projectToScreen(p.x, sampleWorldHeight(p.x, p.z) + up, p.z) : null;
      if (!s) {
        node.style.visibility = 'hidden';
        return;
      }
      node.style.visibility = 'visible';
      node.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    };
    labelView.updaters.add(update);
    update();
    return () => {
      labelView.updaters.delete(update);
    };
  }, []);
  return (
    <div ref={el} className={`wl-anchor ${className ?? ''}`} style={{ visibility: 'hidden' }}>
      {children}
    </div>
  );
}

/** Name pills, status dots, speech bubbles, "?" problem markers, construction progress and the objective "!". */
export function WorldLabels({ world }: { world: GameWorld }) {
  useLocale();
  const codeLang = useCodeLanguage();
  useGame((s) => s.version);
  const selection = useGame((s) => s.selection);
  const objectiveTarget = useGame((s) => s.objectiveTarget);
  const floaters = useGame((s) => s.floaters);
  const profile = useGame((s) => s.profile);
  const heroLabel = castName('hero', profile);
  return (
    <div className="world-labels" aria-hidden>
      <Anchored
        key="hero-you"
        get={() => (world.rover.mounted ? world.rover : world.hero)}
        height={world.rover.mounted ? 2.75 : 3.25}
      >
        <div className="wl-pill wl-hero">
          <span className="wl-dot" />
          {world.rover.mounted ? `${heroLabel} · ${t('wl.buggy', undefined, 'Buggy')}` : heroLabel}
          {world.hero.carrying ? ` · ${world.hero.carrying.amount}` : ''}
        </div>
      </Anchored>
      {!world.rover.mounted && (
        <Anchored key="rover-parked" get={() => world.rover} height={2.55}>
          <div className="wl-pill wl-idle">
            <span className="wl-dot" />
            {t('wl.scoutBuggyKey', undefined, 'Scout Buggy (V)')}
          </div>
        </Anchored>
      )}
      {world.settlers
        .filter(
          (s) =>
            s.hungry ||
            (s.bubble && s.bubble.until > world.time) ||
            (selection?.kind === 'settler' && selection.id === s.id),
        )
        .map((s) => {
          const sel = selection?.kind === 'settler' && selection.id === s.id;
          const hasBubble = Boolean(s.bubble && s.bubble.until > world.time);
          return (
            <Anchored key={s.id} get={() => s} height={2.45}>
              <div className="wl-stack">
                {hasBubble && s.bubble && (
                  <div className={`wl-bubble ${s.bubble.tier === 'mutter' ? 'wl-bubble-mutter' : ''}`}>
                    {s.bubble.text}
                  </div>
                )}
                {(s.hungry || sel) && (
                  <div className={`wl-pill ${s.hungry ? 'wl-error' : 'wl-idle'}`}>
                    <Icon
                      name={s.hungry ? 'food' : s.canWork ? PROFESSION_ICON[s.profession] : 'home'}
                      size={15}
                    />
                    {sel
                      ? `${s.role !== 'settler' ? castName(s.role) : s.name === 'Nadia' ? t('cast.nadia.name', undefined, s.name) : s.name} · ${s.canWork ? professionLabel(s.profession) : t('wl.resident', undefined, 'Resident')}`
                      : t('wl.hungry', undefined, 'Hungry')}
                  </div>
                )}
              </div>
            </Anchored>
          );
        })}
      {world.machines.map((m) => {
        const err = m.state === 'error' ? m.runtime?.error : null;
        return (
          <Anchored key={m.id} get={() => m} height={2.4}>
            <div className="wl-stack">
              {m.bubble && <div className="wl-bubble">{displayQuotedText(m.bubble.text, false, codeLang)}</div>}
              {err && <div className="wl-problem">?</div>}
              <div className={`wl-pill wl-${m.state}`}>
                <span className="wl-dot" />
                {displayMachineName(m.name)}
              </div>
            </div>
          </Anchored>
        );
      })}
      {world.buildings
        .map((b) => {
          const why = b.state === 'operational' ? describeBuilding(world, b).why : undefined;
          const waitingFood =
            world.logisticsEnabled() && b.type === 'farm' && b.stock.supplies >= 6 ? b.stock.supplies : 0;
          const waitingKit =
            world.logisticsEnabled() && b.type === 'workshop' && b.stock.repairKits >= 2
              ? b.stock.repairKits
              : 0;
          return { b, why, waitingFood, waitingKit };
        })
        .filter(
          ({ b, why, waitingFood, waitingKit }) =>
            b.state !== 'operational' ||
            why ||
            b.lastLiveWrong ||
            waitingFood > 0 ||
            waitingKit > 0 ||
            selection?.id === b.id,
        )
        .map(({ b, why, waitingFood, waitingKit }) => {
          const isSelected = selection?.kind === 'building' && selection.id === b.id;
          const showFullCard = isSelected || b.state === 'construction' || Boolean(b.lastLiveWrong);

          // Compact, unmistakable pulsing alert pin when stopped/damaged/waiting haul (never blocks buildings behind!)
          if (!showFullCard) {
            const alertIcon: IconName =
              b.state === 'damaged'
                ? 'repairKits'
                : why
                  ? why.icon
                  : waitingFood > 0
                    ? 'food'
                    : 'repairKits';
            const alertTone = b.state === 'damaged' || why ? 'is-urgent' : 'is-haul';
            const alertText =
              b.state === 'damaged'
                ? b.type === 'hub'
                  ? t('wl.offline', undefined, 'Offline')
                  : t('wl.broken', undefined, 'Broken')
                : why
                  ? why.short
                  : waitingFood > 0
                    ? t('wl.haul', { count: waitingFood }, 'Haul {count}')
                    : t('wl.haul', { count: waitingKit }, 'Haul {count}');
            const pinHeight =
              b.type === 'comms'
                ? 11
                : b.type === 'hub' || b.type === 'water'
                  ? 8.8
                  : b.type === 'lamp'
                    ? 7.8
                    : 7.2;
            return (
              <Anchored key={b.id} get={() => b} height={pinHeight} buildingId={b.id}>
                <div
                  className={`wl-alert-pin ${alertTone}`}
                  title={`${buildingTypeLabel(b.type)}: ${alertText}`}
                >
                  <span className="wl-alert-ring" aria-hidden />
                  <Icon name={alertIcon} size={18} />
                  <span className="wl-alert-bang" aria-hidden>
                    {alertTone === 'is-urgent' ? '!' : waitingFood || waitingKit}
                  </span>
                </div>
              </Anchored>
            );
          }

          const bLabel = buildingTypeLabel(b.type);
          return (
            <Anchored key={b.id} get={() => b} height={b.state === 'construction' ? 3 : 7} buildingId={b.id}>
              <div className="wl-build">
                <div className="wl-build-title">
                  {b.state === 'construction'
                    ? t('wl.site', { label: bLabel }, '{label} site')
                    : bLabel}
                </div>
                {isSelected && (
                  <div className="wl-build-sub">
                    {t('wl.codePrefix', undefined, 'code:')} <b>{displayPlace(b.name)}</b>
                  </div>
                )}
                {waitingFood > 0 && (
                  <div className="wl-build-sub wl-why">
                    <Icon name="food" size={13} /> {waitingFood}/14 · {t('wl.needsHaul', undefined, 'needs haul')}
                  </div>
                )}
                {waitingKit > 0 && (
                  <div className="wl-build-sub wl-why">
                    <Icon name="repairKits" size={13} /> {waitingKit}/14 ·{' '}
                    {t('wl.waitingHaul', undefined, 'waiting haul')}
                  </div>
                )}
                {b.state === 'damaged' && (
                  <div className="wl-build-sub wl-warn">
                    {b.type === 'hub' ? t('wl.offline', undefined, 'Offline') : t('wl.broken', undefined, 'Broken')}
                  </div>
                )}
                {b.state === 'construction' && (
                  <>
                    <div className="wl-bar">
                      <i
                        style={{ width: `${Math.round((b.delivered / Math.max(1, b.required)) * 100)}%` }}
                        className="wl-bar-mat"
                      />
                    </div>
                    <div className="wl-build-sub">
                      {t(
                        'wl.materialsCount',
                        { delivered: b.delivered, required: b.required },
                        '{delivered}/{required} Materials',
                      )}
                      {t('wl.builtPct', { pct: Math.round(b.progress * 100) }, ' · {pct}% built')}
                    </div>
                  </>
                )}
                {why && (
                  <div className="wl-build-sub wl-warn wl-why">
                    <Icon name={why.icon} size={14} /> {why.short}
                  </div>
                )}
                {b.lastLiveWrong && (
                  <div className="wl-build-sub wl-warn" style={{ color: UI_THEME.rustLight, fontWeight: 600 }}>
                    ✗{' '}
                    {b.type === 'lamp'
                      ? t('wl.onByDay', undefined, 'ON by day!')
                      : t('wl.ruleMismatch', undefined, 'Rule mismatch')}
                  </div>
                )}
                {!b.lastLiveWrong && b.state === 'operational' && b.codeSource && (
                  <div className="wl-build-sub" style={{ color: UI_THEME.green }}>
                    ● {t('wl.programmed', undefined, 'Programmed')}
                  </div>
                )}
              </div>
            </Anchored>
          );
        })}
      {objectiveTarget && (
        <Anchored
          key={`obj-${objectiveTarget.kind}-${objectiveTarget.id}`}
          get={() => objectiveBadgePosition(world, objectiveTarget)}
          height={() => objectiveArrowHeight(world, objectiveTarget) + BADGE_ABOVE_ARROW}
        >
          <div className="wl-objective">!</div>
        </Anchored>
      )}
      {floaters.map((f) => (
        <Anchored key={f.id} get={() => f} height={2.2}>
          <div className="wl-floater" style={{ color: f.color }}>
            {f.text}
          </div>
        </Anchored>
      ))}
    </div>
  );
}
