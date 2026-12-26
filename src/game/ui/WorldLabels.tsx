import { useEffect, useRef } from 'react';
import { UI_THEME } from '../../style/uiTheme';
import { sampleWorldHeight } from '../../world/mapTerrain';
import { labelView, projectToScreen } from '../scene/labelProjection';
import { BUILDING_DEFS, PROFESSION_META } from '../sim/defs';
import type { EntityRef } from '../sim/types';
import { castName } from '../assistant/profile';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { describeBuilding } from './buildingInfo';
import { PROFESSION_ICON } from './iconMaps';
import { Icon, type IconName } from './Icons';

/** A DOM element kept over a moving world point; positions update in the canvas frame loop. */
function Anchored({
  get,
  height,
  children,
  className,
}: {
  get: () => { x: number; z: number } | null;
  height: number;
  children: React.ReactNode;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const getRef = useRef(get);
  useEffect(() => {
    getRef.current = get;
  });
  useEffect(() => {
    const update = () => {
      const node = el.current;
      if (!node) return;
      const p = getRef.current();
      const s = p ? projectToScreen(p.x, sampleWorldHeight(p.x, p.z) + height, p.z) : null;
      if (!s) {
        node.style.visibility = 'hidden';
        node.style.opacity = '0';
        return;
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const x = Math.max(24, Math.min(vw - 24, s.x));
      const y = Math.max(16, Math.min(vh - 16, s.y));

      // Fade labels smoothly when entering the top-bar or left-side .quest-dock safe zones.
      const topFadeEnd = vw <= 760 ? 92 : 76;
      const topFadeStart = topFadeEnd + 36;
      const topAlpha =
        y < topFadeStart ? Math.max(0, Math.min(1, (y - topFadeEnd) / (topFadeStart - topFadeEnd))) : 1;

      const dockRight = 96;
      const dockFade = 36;
      const inDockY = y >= 56 && y <= 260;
      const dockAlpha =
        inDockY && x < dockRight + dockFade
          ? Math.max(0, Math.min(1, (x - dockRight) / dockFade))
          : 1;

      const alpha = Math.min(topAlpha, dockAlpha);
      if (alpha <= 0.02) {
        node.style.visibility = 'hidden';
        node.style.opacity = '0';
        return;
      }

      node.style.visibility = 'visible';
      node.style.opacity = alpha.toFixed(2);
      node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    };
    labelView.updaters.add(update);
    update();
    return () => {
      labelView.updaters.delete(update);
    };
  }, [height]);
  return (
    <div ref={el} className={`wl-anchor ${className ?? ''}`} style={{ visibility: 'hidden' }}>
      {children}
    </div>
  );
}

function refPos(w: GameWorld, ref: EntityRef): { x: number; z: number } | null {
  return w.entityPosition(ref);
}

/** Name pills, status dots, speech bubbles, "?" problem markers, construction progress and the objective "!". */
export function WorldLabels({ world }: { world: GameWorld }) {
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
          {world.rover.mounted ? `${heroLabel} · Buggy` : heroLabel}
          {world.hero.carrying ? ` · ${world.hero.carrying.amount}` : ''}
        </div>
      </Anchored>
      {!world.rover.mounted && (
        <Anchored key="rover-parked" get={() => world.rover} height={2.55}>
          <div className="wl-pill wl-idle">
            <span className="wl-dot" />
            Scout Buggy (V)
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
          const meta = PROFESSION_META[s.profession];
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
                    {sel ? `${s.name} · ${s.canWork ? meta.label : 'Resident'}` : 'Hungry'}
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
              {m.bubble && <div className="wl-bubble">{m.bubble.text}</div>}
              {err && <div className="wl-problem">?</div>}
              <div className={`wl-pill wl-${m.state}`}>
                <span className="wl-dot" />
                {m.name}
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
                  ? 'Offline'
                  : 'Broken'
                : why
                  ? why.short
                  : waitingFood > 0
                    ? `Haul ${waitingFood}`
                    : `Haul ${waitingKit}`;
            const pinHeight =
              b.type === 'comms'
                ? 11
                : b.type === 'hub' || b.type === 'water'
                  ? 8.8
                  : b.type === 'lamp'
                    ? 7.8
                    : 7.2;
            return (
              <Anchored key={b.id} get={() => b} height={pinHeight}>
                <div className={`wl-alert-pin ${alertTone}`} title={`${BUILDING_DEFS[b.type].label}: ${alertText}`}>
                  <span className="wl-alert-ring" aria-hidden />
                  <Icon name={alertIcon} size={18} />
                  <span className="wl-alert-bang" aria-hidden>
                    {alertTone === 'is-urgent' ? '!' : waitingFood || waitingKit}
                  </span>
                </div>
              </Anchored>
            );
          }

          return (
            <Anchored key={b.id} get={() => b} height={b.state === 'construction' ? 3 : 7}>
              <div className="wl-build">
                <div className="wl-build-title">
                  {b.state === 'construction'
                    ? `${BUILDING_DEFS[b.type].label} site`
                    : BUILDING_DEFS[b.type].label}
                </div>
                {isSelected && (
                  <div className="wl-build-sub">
                    code: <b>{b.name}</b>
                  </div>
                )}
                {waitingFood > 0 && (
                  <div className="wl-build-sub wl-why">
                    <Icon name="food" size={13} /> {waitingFood}/14 · needs haul
                  </div>
                )}
                {waitingKit > 0 && (
                  <div className="wl-build-sub wl-why">
                    <Icon name="repairKits" size={13} /> {waitingKit}/14 · waiting haul
                  </div>
                )}
                {b.state === 'damaged' && (
                  <div className="wl-build-sub wl-warn">{b.type === 'hub' ? 'Offline' : 'Broken'}</div>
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
                      {b.delivered}/{b.required} Materials
                      {` · ${Math.round(b.progress * 100)}% built`}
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
                    ✗ {b.type === 'lamp' ? 'ON by day!' : 'Rule mismatch'}
                  </div>
                )}
                {!b.lastLiveWrong && b.state === 'operational' && b.codeSource && (
                  <div className="wl-build-sub" style={{ color: UI_THEME.green }}>
                    ● Programmed
                  </div>
                )}
              </div>
            </Anchored>
          );
        })}
      {objectiveTarget && (
        <Anchored
          key={`obj-${objectiveTarget.kind}-${objectiveTarget.id}`}
          get={() => refPos(world, objectiveTarget)}
          height={objectiveTarget.kind === 'building' ? 9 : 3.6}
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
