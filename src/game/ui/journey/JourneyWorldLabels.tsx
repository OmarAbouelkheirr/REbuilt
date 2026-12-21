import { useEffect, useRef } from 'react';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import {
  isBuildingProject,
  isMachineProject,
  type JourneyFilter,
} from '../../journey/snapshot';
import { buildingTypeLabel } from '../../i18n/content';
import { labelView, projectToScreen } from '../../scene/labelProjection';
import type { EntityRef } from '../../sim/types';
import type { GameWorld } from '../../sim/world';

function AnchoredPill({
  x,
  z,
  height,
  label,
  cls,
  onSelect,
}: {
  x: number;
  z: number;
  height: number;
  label: string;
  cls: string;
  onSelect: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => {
      const node = el.current;
      if (!node) return;
      const s = projectToScreen(x, sampleWorldHeight(x, z) + height, z);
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
  }, [x, z, height]);

  return (
    <div ref={el} className="wl-anchor" style={{ visibility: 'hidden' }}>
      <button type="button" className={`j-wl-pill ${cls}`} onClick={onSelect}>
        {label}
      </button>
    </div>
  );
}

/**
 * Clean read-only world labels for My City.
 * Shows only building/machine names and filter highlight states — zero alerts, bubbles, or gameplay prompts.
 */
export function JourneyWorldLabels({
  world,
  filter,
  selection,
  onSelect,
}: {
  world: GameWorld;
  filter: JourneyFilter;
  selection: EntityRef | null;
  onSelect: (ref: EntityRef) => void;
}) {
  return (
    <div className="j-world-labels">
      {world.machines.map((m) => {
        const selected = selection?.kind === 'machine' && selection.id === m.id;
        const match =
          filter === 'all' ||
          filter === 'machines' ||
          (filter === 'projects' && isMachineProject(world, m.id));
        const cls = selected
          ? 'is-selected'
          : filter === 'all'
            ? ''
            : match
              ? 'is-match'
              : 'is-dim';
        return (
          <AnchoredPill
            key={m.id}
            x={m.x}
            z={m.z}
            height={2.5}
            label={m.name}
            cls={cls}
            onSelect={() => onSelect({ kind: 'machine', id: m.id })}
          />
        );
      })}
      {world.buildings.map((b) => {
        const selected = selection?.kind === 'building' && selection.id === b.id;
        const isProj = isBuildingProject(world, b.id);
        const match =
          filter === 'all' ||
          filter === 'buildings' ||
          (filter === 'projects' && isProj);
        // Keep the city uncluttered: when filter is 'all', show pills for selected or project buildings;
        // when filtering by buildings or projects, highlight matching items cleanly.
        if (filter === 'all' && !selected && !isProj && b.type !== 'hub') return null;
        if (filter === 'machines' && !selected) return null;
        if (filter === 'projects' && !isProj && !selected) return null;
        const cls = selected ? 'is-selected' : match && filter !== 'all' ? 'is-match' : '';
        return (
          <AnchoredPill
            key={b.id}
            x={b.x}
            z={b.z}
            height={b.state === 'construction' ? 3.2 : 6.4}
            label={buildingTypeLabel(b.type)}
            cls={cls}
            onSelect={() => onSelect({ kind: 'building', id: b.id })}
          />
        );
      })}
    </div>
  );
}
