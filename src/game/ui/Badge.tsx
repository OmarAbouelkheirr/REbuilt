export interface BadgeProps {
  value?: number | string;
  className?: string;
}

/**
 * High-contrast red notification badge for buttons needing immediate player attention.
 */
export function Badge({ value = '!', className = '' }: BadgeProps) {
  return <span className={`ui-badge ${className}`}>{value}</span>;
}
