import { useEffect, useRef, useState, type ReactNode } from 'react';
import { playUiSound } from './audio';

export interface ResourceBarProps {
  icon: ReactNode;
  value: number;
  capacity?: number;
  label: string;
  onAddClick?: () => void;
}

/**
 * Top-right dark pill resource bar with icon, smoothly animated rolling number counter,
 * optional max capacity readout, and green "+" action button.
 */
export function ResourceBar({ icon, value, capacity, label, onAddClick }: ResourceBarProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === value) return;
    const startTs = performance.now();
    const duration = 360;
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (value - startVal) * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <div className="ui-resource-bar" title={label} aria-label={label}>
      <div className="ui-resource-inner">
        <span className="ui-resource-icon">{icon}</span>
        <span className="ui-resource-val">
          {displayValue}
          {capacity !== undefined && <span className="ui-resource-cap">/{capacity}</span>}
        </span>
        {onAddClick && (
          <button
            type="button"
            className="ui-resource-plus"
            aria-label={`Get more ${label}`}
            onClick={() => {
              playUiSound('click');
              onAddClick();
            }}
          >
            +
          </button>
        )}
      </div>
    </div>
  );
}
