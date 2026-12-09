import { useEffect, useRef } from 'react';
import { sampleWorldHeight } from '../../world/mapTerrain';
import { labelView, projectToScreen } from '../scene/labelProjection';
import { BUILDING_DEFS } from '../sim/defs';
import type { EntityRef } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { describeBuilding } from './buildingInfo';
import { Icon } from './Icons';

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
  return (
    <div className="world-labels" aria-hidden>
      <Anchored key="hero-you" get={() => (world.rover.mounted ? world.rover : world.hero)} height={world.rover.mounted ? 2.75 : 3.25}>
        <div className="wl-pill wl-hero">
          <span className="wl-dot" />
          {world.rover.mounted ? 'You · Buggy' : 'You'}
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
        .map((b) => ({ b, why: b.state === 'operational' ? describeBuilding(world, b).why : undefined }))
        .filter(({ b, why }) => b.state !== 'operational' || why || selection?.id === b.id)
        .map(({ b, why }) => (
          <Anchored key={b.id} get={() => b} height={b.state === 'construction' ? 3 : 7}>
            <div className="wl-build">
              <div className="wl-build-title">
                {b.state === 'construction'
                  ? `${BUILDING_DEFS[b.type].label} site`
                  : BUILDING_DEFS[b.type].label}
              </div>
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
            </div>
          </Anchored>
        ))}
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
