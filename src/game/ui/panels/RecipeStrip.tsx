import { useI18n } from '../../i18n';
import type { BuildingType } from '../../sim/defs';
import { BUILDING_ICON } from '../iconMaps';
import { Icon } from '../Icons';
import { recipeFor, type RecipeItem } from './recipes';

/** In → building → out, as icons. `missing` marks inputs the camp lacks right now (by label). */
export function RecipeStrip({
  type,
  size = 'md',
  missing,
  showTag = true,
}: {
  type: BuildingType;
  size?: 'sm' | 'md';
  missing?: string[];
  showTag?: boolean;
}) {
  const { t } = useI18n();
  const r = recipeFor(type);
  const ico = size === 'sm' ? 16 : 22;
  const chip = (it: RecipeItem, off = false) => {
    const label = t(`recipe.item.${it.label}`, undefined, it.label);
    return (
      <span key={it.label} className={`rcp-chip ${off ? 'is-off' : ''}`} title={label}>
        <Icon name={it.icon} size={ico} />
        {it.n && <b>{it.n}</b>}
        {(size === 'md' || !it.n) && <small>{label}</small>}
      </span>
    );
  };
  return (
    <div className={`rcp rcp-${size}`}>
      {showTag && <span className="rcp-tag">{t(`recipe.tag.${type}`, undefined, r.tag)}</span>}
      <div className="rcp-row">
        {r.inputs.length > 0 && (
          <>
            <span className="rcp-side">{r.inputs.map((it) => chip(it, missing?.includes(it.label)))}</span>
            <span className="rcp-arrow">→</span>
          </>
        )}
        <span className="rcp-bld">
          <Icon name={BUILDING_ICON[type] ?? 'build'} size={ico + 6} />
        </span>
        <span className="rcp-out">
          <span className="rcp-arrow">→</span>
          <span className="rcp-side">{r.outputs.map((it) => chip(it))}</span>
        </span>
      </div>
    </div>
  );
}
