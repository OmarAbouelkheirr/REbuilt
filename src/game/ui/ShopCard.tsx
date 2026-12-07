import { useState } from 'react';
import type { BuildingBlueprint } from '../../sim/game/types';
import { playUiSound } from './audio';
import { Button } from './Button';
import { IconElectronics, IconScrap, IconStone, IconTimber } from './GameIcons';
import { ModelThumbnail } from './ModelThumbnail';
import { getBuildingCopy, UI_STRINGS } from './strings';

export interface ShopCardProps {
  blueprint: BuildingBlueprint;
  builtCount: number;
  locked: boolean;
  affordable: boolean;
  onBuild: () => void;
}

/**
 * Clash-style flippable Build Shop card:
 * - Front face: centered title + built count, top-right blue "i" flip icon, centered 3D building render, bottom price & icons.
 * - Back face (on "i" click): 3D Y-axis flip revealing stats, CS concept, terrain modifiers, and Build button.
 */
export function ShopCard({
  blueprint,
  builtCount,
  locked,
  affordable,
  onBuild,
}: ShopCardProps) {
  const [flipped, setFlipped] = useState(false);
  const copy = getBuildingCopy(blueprint.id);

  const canBuy = !locked && affordable;

  return (
    <div className={`shop-flip-scene ${flipped ? 'is-flipped' : ''}`}>
      <div className="shop-flip-inner">
        {/* ==================== FRONT FACE ==================== */}
        <div
          role="button"
          tabIndex={0}
          aria-label={`Select ${copy.shortName} to build`}
          className={`shop-card-face shop-card-front ${!canBuy ? 'is-disabled' : ''}`}
          onClick={() => {
            if (flipped) return;
            if (!canBuy) {
              playUiSound('error');
              return;
            }
            playUiSound('confirm');
            onBuild();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (!flipped && canBuy) {
                playUiSound('confirm');
                onBuild();
              }
            }
          }}
        >
          <button
            type="button"
            className="shop-info-btn"
            aria-label={`Details for ${copy.shortName}`}
            title={UI_STRINGS.tooltips.flipCard}
            onClick={(e) => {
              e.stopPropagation();
              playUiSound('click');
              setFlipped(true);
            }}
          >
            i
          </button>

          <div className="shop-front-head">
            <div className="shop-front-title">{copy.shortName}</div>
            <div className="shop-front-count">
              {locked
                ? `${UI_STRINGS.shop.stagePrefix} ${blueprint.unlockedAtPhase}`
                : `${UI_STRINGS.shop.builtPrefix}: ${builtCount}`}
            </div>
          </div>

          <div className="shop-front-art">
            <div className="shop-art-glow" />
            <ModelThumbnail
              modelUrl={blueprint.modelUrl}
              alt={copy.name}
              fallbackLabel={copy.shortName.slice(0, 3).toUpperCase()}
            />
          </div>

          <div className="shop-front-price">
            {locked ? (
              <span className="shop-locked-pill">
                {UI_STRINGS.shop.stagePrefix} {blueprint.unlockedAtPhase}
              </span>
            ) : (
              <>
                {blueprint.cost.scrap > 0 && (
                  <span className="shop-price-chip">
                    <span className="shop-price-num">{blueprint.cost.scrap}</span>
                    <IconScrap />
                  </span>
                )}
                {blueprint.cost.timber > 0 && (
                  <span className="shop-price-chip">
                    <span className="shop-price-num">{blueprint.cost.timber}</span>
                    <IconTimber />
                  </span>
                )}
                {blueprint.cost.stone > 0 && (
                  <span className="shop-price-chip">
                    <span className="shop-price-num">{blueprint.cost.stone}</span>
                    <IconStone />
                  </span>
                )}
                {blueprint.cost.electronics > 0 && (
                  <span className="shop-price-chip">
                    <span className="shop-price-num">{blueprint.cost.electronics}</span>
                    <IconElectronics />
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* ==================== BACK FACE (DETAILS ON FLIP) ==================== */}
        <div className="shop-card-face shop-card-back">
          <button
            type="button"
            className="shop-info-btn shop-info-btn--back"
            aria-label={`Flip ${copy.shortName} back`}
            title={UI_STRINGS.tooltips.flipBack}
            onClick={(e) => {
              e.stopPropagation();
              playUiSound('click');
              setFlipped(false);
            }}
          >
            ↩
          </button>

          <div className="shop-back-head">
            <div className="shop-back-title">{copy.name}</div>
            <span className="shop-cs-pill">{copy.tag}</span>
          </div>

          <div className="shop-back-stats">
            <span>
              {UI_STRINGS.shop.sizeLabel}: <strong>{blueprint.width}×{blueprint.depth}m</strong>
            </span>
            {blueprint.powerKw !== 0 && (
              <span>
                {UI_STRINGS.shop.powerLabel}:{' '}
                <strong>{blueprint.powerKw > 0 ? `+${blueprint.powerKw}` : blueprint.powerKw}</strong>
              </span>
            )}
            {blueprint.powerRadius > 0 && (
              <span>
                {UI_STRINGS.shop.reachLabel}: <strong>{blueprint.powerRadius}m</strong>
              </span>
            )}
            {blueprint.waterSupply !== 0 && (
              <span>
                {UI_STRINGS.shop.waterLabel}:{' '}
                <strong>{blueprint.waterSupply > 0 ? `+${blueprint.waterSupply}` : blueprint.waterSupply}</strong>
              </span>
            )}
            {blueprint.storageBonus > 0 && (
              <span>
                {UI_STRINGS.shop.storageLabel}: <strong>+{blueprint.storageBonus}</strong>
              </span>
            )}
            {(blueprint.foodStorageBonus ?? 0) > 0 && (
              <span>
                Food Space: <strong>+{blueprint.foodStorageBonus}</strong>
              </span>
            )}
            {blueprint.housingSlots > 0 && (
              <span>
                {UI_STRINGS.shop.homesLabel}: <strong>+{blueprint.housingSlots}</strong>
              </span>
            )}
          </div>

          <div className="shop-back-desc">{copy.description}</div>

          <div className="shop-back-actions">
            <Button
              variant={canBuy ? 'green' : locked ? 'red' : 'blue'}
              size="sm"
              disabled={!canBuy}
              onClick={() => {
                setFlipped(false);
                onBuild();
              }}
            >
              {locked
                ? `${UI_STRINGS.shop.stagePrefix} ${blueprint.unlockedAtPhase}`
                : affordable
                  ? UI_STRINGS.buttons.build
                  : UI_STRINGS.buttons.needMore}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
