import type { HTMLAttributes, ReactNode } from 'react';

export type PanelTone = 'wood' | 'stone' | 'parchment';

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  tone?: PanelTone;
  children: ReactNode;
}

/**
 * Chunky rounded 9-slice panel (carved wood, stone, or parchment) with heavy cartoon outline
 * and soft bevel that scales cleanly across aspect ratios.
 */
export function Panel({ tone = 'wood', className = '', children, ...rest }: PanelProps) {
  return (
    <div className={`ui-panel ui-panel--${tone} ${className}`} {...rest}>
      <div className="ui-panel-inner">{children}</div>
    </div>
  );
}
