import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { HubFace } from '../../game/ui/hud/HubVoiceButton';
import { useDeck } from '../deck';
import { stage } from '../stage/director';

/** Delay helper: `style={at(0.4)}` starts an entrance 0.4 s after the beat begins. */
export const at = (seconds: number): CSSProperties => ({ ['--at' as string]: `${seconds}s` });

export function Head({
  children,
  sub,
  className = '',
}: {
  children: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`pz-head ${className}`}>
      <h1>{children}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

export function Card({
  children,
  className = '',
  delay = 0,
  style,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  style?: CSSProperties;
}) {
  return (
    <section className={`pz-card ${className}`} style={{ ...at(delay), ...style }}>
      {children}
    </section>
  );
}

export function Hub({
  size = 150,
  mood,
  talking = false,
}: {
  size?: number;
  mood?: 'celebrate' | 'playful' | 'concern';
  talking?: boolean;
}) {
  return (
    <div
      className="hv-mini pz-hub"
      data-mood={mood}
      style={{ width: size, height: size * 0.94, ['--amplitude' as string]: talking ? 0.6 : 0 }}
    >
      <HubFace speaking={false} level={talking ? 0.6 : 0} />
    </div>
  );
}

/** Pins a label to something in the 3D city. */
export function Follow({
  to,
  children,
  className = '',
  dy = 0,
  delay = 0,
}: {
  to: string;
  children: ReactNode;
  className?: string;
  dy?: number;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const run = () => {
      const n = ref.current;
      const p = stage.track.get(to);
      if (n) {
        const { k, x, y } = useDeck.getState().fit;
        const on = Boolean(p?.on);
        n.style.opacity = on ? '1' : '0';
        if (p && on) n.style.transform = `translate(${(p.x - x) / k}px, ${(p.y - y) / k + dy}px)`;
      }
      id = requestAnimationFrame(run);
    };
    run();
    return () => cancelAnimationFrame(id);
  }, [to, dy]);
  return (
    <div className={`pz-follow ${className}`} ref={ref}>
      <div style={at(delay)}>{children}</div>
    </div>
  );
}
