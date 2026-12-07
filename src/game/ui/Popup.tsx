import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { playUiSound } from './audio';
import { Button } from './Button';
import { Panel, type PanelTone } from './Panel';

export interface PopupProps {
  open: boolean;
  title: string;
  tone?: PanelTone;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Modal popup featuring a dimmed backdrop, gold title ribbon at top, round/chunky red X button,
 * ease-out-back scale-in (0.8 -> 1.0), and quick scale-out on close.
 */
export function Popup({ open, title, tone = 'wood', onClose, children }: PopupProps) {
  const [closing, setClosing] = useState(false);

  const handleClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 145);
  }, [closing, onClose]);

  useEffect(() => {
    if (!open) return;
    playUiSound('open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  if (!open) return null;

  return (
    <div
      className={`ui-popup-backdrop ${closing ? 'closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          playUiSound('cancel');
          handleClose();
        }
      }}
    >
      <div className={`ui-popup-frame ${closing ? 'closing' : ''}`}>
        <div className="ui-popup-ribbon">
          <span className="ui-popup-ribbon-title">{title}</span>
        </div>

        <Button
          variant="red"
          size="icon"
          sound="cancel"
          aria-label="Close popup"
          className="ui-popup-close"
          onClick={handleClose}
        >
          ✕
        </Button>

        <Panel tone={tone}>
          <div className="ui-popup-body">{children}</div>
        </Panel>
      </div>
    </div>
  );
}
