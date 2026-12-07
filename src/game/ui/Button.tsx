import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { playUiSound, type UiSoundKind } from './audio';
import { Badge } from './Badge';

export type ButtonVariant = 'green' | 'red' | 'blue' | 'gold';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  badge?: number | string | null;
  sound?: UiSoundKind;
  children: ReactNode;
}

/**
 * Glossy, beveled 9-slice strategy button with press squish (0.92), spring bounce-back,
 * automatic click SFX, and optional red notification badge.
 */
export function Button({
  variant = 'blue',
  size = 'md',
  badge = null,
  sound,
  className = '',
  onClick,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const defaultSound: UiSoundKind =
    sound ?? (variant === 'green' ? 'confirm' : variant === 'red' ? 'cancel' : 'click');

  return (
    <button
      type={type}
      className={`ui-btn ui-btn--${variant} ui-btn--${size} ${className}`}
      onClick={(e) => {
        playUiSound(defaultSound);
        onClick?.(e);
      }}
      {...rest}
    >
      <span className="ui-btn-content">{children}</span>
      {badge !== null && badge !== undefined && badge !== 0 && <Badge value={badge} />}
    </button>
  );
}
