import type { ReactNode } from 'react';

/**
 * REBOOT UI icons: chunky two-tone shapes with an ink outline, drawn on a 32 px grid to sit next to
 * the Kenney kit buttons. Colours come from the --ui-* theme variables only.
 */
const v = (name: string) => `var(--ui-${name})`;
const INK = v('ink');

/** Shared outline props. */
const o = { stroke: INK, strokeWidth: 2.2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
/** Highlight strokes (no outline). */
const hi = (color: string) =>
  ({ fill: 'none', stroke: v(color), strokeWidth: 2, strokeLinecap: 'round' }) as const;

const ICONS = {
  materials: (
    <>
      <rect x="4.5" y="9" width="23" height="17" rx="2.5" fill={v('wood')} {...o} />
      <path d="M4.5 15.5h23M4.5 20h23" {...o} fill="none" />
      <path d="M8 11.5h16" {...hi('wood-light')} />
      <path d="M10 9v17M22 9v17" {...o} fill="none" />
    </>
  ),
  food: (
    <>
      <path d="M15.5 12c-1-4 1-7 5-8 .5 4-1.5 7-5 8z" fill={v('green')} {...o} />
      <path d="M4 15h24c0 6.5-5.4 11-12 11S4 21.5 4 15z" fill={v('teal')} {...o} />
      <path d="M8 18.5c1.2 2.6 3.8 4.2 6.5 4.6" {...hi('teal-light')} />
    </>
  ),
  repairKits: (
    <>
      <path d="M12 9V6.5h8V9" fill="none" {...o} />
      <rect x="4.5" y="9" width="23" height="17" rx="3" fill={v('rust')} {...o} />
      <path d="M14 13h4v3.5h3.5v4H18V24h-4v-3.5h-3.5v-4H14z" fill={v('card')} {...o} strokeWidth={1.6} />
    </>
  ),
  power: <path d="M18.5 3 7 18h7.5L12 29l13-16h-7.5z" fill={v('amber')} {...o} />,
  people: (
    <>
      <circle cx="21.5" cy="10.5" r="4.2" fill={v('blue-light')} {...o} />
      <path d="M14.5 26c0-5 3-8 7-8s7 3 7 8z" fill={v('blue-light')} {...o} />
      <circle cx="11.5" cy="11.5" r="4.8" fill={v('blue')} {...o} />
      <path d="M3.5 27.5c0-5.6 3.4-9 8-9s8 3.4 8 9z" fill={v('blue')} {...o} />
    </>
  ),
  mood: (
    <>
      <circle cx="16" cy="16" r="11.5" fill={v('amber')} {...o} />
      <circle cx="12" cy="13.5" r="1.6" fill={INK} />
      <circle cx="20" cy="13.5" r="1.6" fill={INK} />
      <path d="M10.5 18.5c2.8 3.6 8.2 3.6 11 0" fill="none" {...o} />
    </>
  ),
  storage: (
    <>
      <path d="M3.5 13 16 5l12.5 8v14h-25z" fill={v('card-deep')} {...o} />
      <rect x="10" y="17" width="12" height="10" fill={v('wood')} {...o} />
      <path d="M10 21.5h12" {...o} fill="none" />
    </>
  ),
  build: (
    <>
      <path d="m15 15 11 11" {...o} strokeWidth={5.5} stroke={INK} />
      <path d="m15 15 11 11" stroke={v('wood')} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M6 9.5 12.5 3l9 9-3 3-3-3-3.5 3.5z" fill={v('slate')} {...o} />
      <path d="M10 7.5 12.5 5" {...hi('card')} />
    </>
  ),
  programs: (
    <>
      <rect x="3.5" y="5" width="25" height="19" rx="3" fill={v('frame')} {...o} />
      <path d="M8 10h7M8 14h10M11 18h8" {...hi('teal-light')} />
      <path d="M11 24v3.5h10V24" fill={v('card-deep')} {...o} />
    </>
  ),
  library: (
    <>
      <path
        d="M4 7c4-1.5 8-1.5 12 1 4-2.5 8-2.5 12-1v19c-4-1.5-8-1.5-12 1-4-2.5-8-2.5-12-1z"
        fill={v('violet')}
        {...o}
      />
      <path d="M16 8v19" {...o} fill="none" />
      <path d="M7.5 11c2-.5 4-.4 5.5.3M19 11.3c1.5-.7 3.5-.8 5.5-.3" {...hi('violet-light')} />
    </>
  ),
  hero: (
    <>
      <path d="M6 28c0-6 4.5-9.5 10-9.5S26 22 26 28z" fill={v('amber')} {...o} />
      <circle cx="16" cy="11" r="6.5" fill={v('card')} {...o} />
      <path d="M9.3 10.5a6.7 6.7 0 0 1 13.4 0z" fill={v('amber')} {...o} />
    </>
  ),
  clock: (
    <>
      <circle cx="16" cy="16" r="11.5" fill={v('card')} {...o} />
      <path d="M16 9v7l5 3" fill="none" {...o} />
    </>
  ),
  hint: (
    <>
      <path d="M16 3.5a9 9 0 0 0-5 16.5V23h10v-3A9 9 0 0 0 16 3.5z" fill={v('amber')} {...o} />
      <path d="M12 27h8" {...o} fill="none" />
      <path d="M12.5 9.5a4.5 4.5 0 0 1 3-2" {...hi('amber-light')} />
    </>
  ),
  pause: (
    <>
      <rect x="7" y="6" width="6.5" height="20" rx="1.5" fill={v('card')} {...o} />
      <rect x="18.5" y="6" width="6.5" height="20" rx="1.5" fill={v('card')} {...o} />
    </>
  ),
  play: <path d="M9 5.5v21L26 16z" fill={v('card')} {...o} />,
  fast: (
    <>
      <path d="M4 7v18l11-9z" fill={v('card')} {...o} />
      <path d="M16 7v18l11-9z" fill={v('card')} {...o} />
    </>
  ),
  menu: <path d="M6 9h20M6 16h20M6 23h20" fill="none" {...o} strokeWidth={3.2} stroke={v('card')} />,
  close: (
    <>
      <path d="m8 8 16 16M24 8 8 24" fill="none" {...o} strokeWidth={6} />
      <path d="m8 8 16 16M24 8 8 24" fill="none" stroke={v('card')} strokeWidth={2.6} strokeLinecap="round" />
    </>
  ),
  check: (
    <>
      <path d="m6 16.5 6.5 6.5L26 9.5" fill="none" {...o} strokeWidth={6.5} />
      <path d="m6 16.5 6.5 6.5L26 9.5" fill="none" stroke={v('card')} strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  target: (
    <>
      <circle cx="16" cy="16" r="10" fill={v('card')} {...o} />
      <circle cx="16" cy="16" r="4.2" fill={v('rust')} {...o} />
      <path d="M16 2.5v5M16 24.5v5M2.5 16h5M24.5 16h5" fill="none" {...o} />
    </>
  ),
  water: (
    <>
      <path d="M16 3.5S7 14 7 19.5a9 9 0 0 0 18 0C25 14 16 3.5 16 3.5z" fill={v('blue')} {...o} />
      <path d="M11.5 19.5a4.5 4.5 0 0 0 3 4" {...hi('blue-light')} />
    </>
  ),
  home: (
    <>
      <path d="M4 15 16 5l12 10" fill="none" {...o} />
      <path d="M7 13v14h18V13L16 5.5z" fill={v('card-deep')} {...o} />
      <path d="M4 15 16 5l12 10" fill="none" stroke={v('rust')} strokeWidth={2.6} strokeLinecap="round" />
      <rect x="13" y="18" width="6" height="9" fill={v('wood')} {...o} />
    </>
  ),
  gear: (
    <>
      <path
        d="M13.5 3.5h5l.8 3.4 2.4 1 3-1.8 3.5 3.5-1.8 3 1 2.4 3.4.8v5l-3.4.8-1 2.4 1.8 3-3.5 3.5-3-1.8-2.4 1-.8 3.4h-5l-.8-3.4-2.4-1-3 1.8-3.5-3.5 1.8-3-1-2.4-3.4-.8v-5l3.4-.8 1-2.4-1.8-3 3.5-3.5 3 1.8 2.4-1z"
        fill={v('slate')}
        {...o}
      />
      <circle cx="16" cy="16" r="4.5" fill={v('card')} {...o} />
    </>
  ),
  solar: (
    <>
      <path d="M5 8h22l-3 13H8z" fill={v('blue')} {...o} />
      <path
        d="M11.5 8 10.5 21M20.5 8l1 13M6.5 14.5h19"
        fill="none"
        stroke={v('blue-light')}
        strokeWidth={1.6}
      />
      <path d="M16 21v6M11 27h10" fill="none" {...o} />
    </>
  ),
  hub: (
    <>
      <path d="M4 27V17a12 10 0 0 1 24 0v10z" fill={v('card-deep')} {...o} />
      <path d="M16 7V3" fill="none" {...o} />
      <circle cx="16" cy="3.5" r="1.8" fill={v('cyan')} {...o} strokeWidth={1.5} />
      <rect x="12" y="18" width="8" height="9" fill={v('cyan')} {...o} />
    </>
  ),
  generator: (
    <>
      <rect x="4" y="8" width="24" height="18" rx="2.5" fill={v('slate')} {...o} />
      <path d="M17.5 10.5 11.5 18h4l-1.5 5.5 6.5-8h-4z" fill={v('amber')} {...o} strokeWidth={1.5} />
    </>
  ),
  hauler: (
    <>
      <path d="M3.5 10h17v11h-17z" fill={v('amber')} {...o} />
      <path d="M20.5 13h4.5l3.5 4v4h-8z" fill={v('card-deep')} {...o} />
      <circle cx="9" cy="23.5" r="3" fill={v('frame')} {...o} />
      <circle cx="23" cy="23.5" r="3" fill={v('frame')} {...o} />
    </>
  ),
  repeat: (
    <>
      <path d="M7 15V12a3 3 0 0 1 3-3h13" fill="none" {...o} strokeWidth={5} />
      <path d="M25 17v3a3 3 0 0 1-3 3H9" fill="none" {...o} strokeWidth={5} />
      <path
        d="M7 15V12a3 3 0 0 1 3-3h13M25 17v3a3 3 0 0 1-3 3H9"
        fill="none"
        stroke={v('card')}
        strokeWidth={2}
      />
      <path d="m20 4.5 5.5 4.5-5.5 4.5zM12 18.5 6.5 23l5.5 4.5z" fill={v('card')} {...o} strokeWidth={1.6} />
    </>
  ),
  text: (
    <>
      <rect x="4" y="5" width="24" height="22" rx="3" fill={v('inset')} {...o} />
      <path
        d="m9 12 4 4-4 4M15 21h7"
        fill="none"
        stroke={v('syn-command')}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  up: <path d="M16 7 5 19h7v6h8v-6h7z" fill={v('card')} {...o} />,
  down: <path d="M16 25 5 13h7V7h8v6h7z" fill={v('card')} {...o} />,
  trash: (
    <>
      <path d="M8 10h16l-1.5 17h-13z" fill={v('card')} {...o} />
      <path d="M5.5 10h21M12.5 10V6h7v4M13 14.5v8M19 14.5v8" fill="none" {...o} />
    </>
  ),
  plus: (
    <>
      <path d="M16 6v20M6 16h20" fill="none" {...o} strokeWidth={6.5} />
      <path d="M16 6v20M6 16h20" fill="none" stroke={v('card')} strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  step: (
    <>
      <path d="M8 6v20" fill="none" {...o} strokeWidth={5.5} />
      <path d="M8 6v20" fill="none" stroke={v('card')} strokeWidth={2} strokeLinecap="round" />
      <path d="M13 6.5v19L26 16z" fill={v('card')} {...o} />
    </>
  ),
  stop: <rect x="7" y="7" width="18" height="18" rx="2.5" fill={v('card')} {...o} />,
  goTo: (
    <>
      <path d="M16 28s-9-8.5-9-15a9 9 0 0 1 18 0c0 6.5-9 15-9 15z" fill={v('rust')} {...o} />
      <circle cx="16" cy="13" r="3.6" fill={v('card')} {...o} />
    </>
  ),
  pickUp: (
    <>
      <rect x="6" y="15" width="20" height="12" rx="2" fill={v('wood')} {...o} />
      <path d="M16 3.5v8.5M11.5 7.5 16 3l4.5 4.5" fill="none" {...o} strokeWidth={2.6} />
    </>
  ),
  drop: (
    <>
      <rect x="6" y="15" width="20" height="12" rx="2" fill={v('wood')} {...o} />
      <path d="M16 3v8.5M11.5 7.5 16 12l4.5-4.5" fill="none" {...o} strokeWidth={2.6} />
    </>
  ),
  wait: (
    <>
      <path d="M9 4h14M9 28h14" fill="none" {...o} />
      <path
        d="M10 4.5c0 6 6 7.5 6 11.5s-6 5.5-6 11.5h12c0-6-6-7.5-6-11.5s6-5.5 6-11.5z"
        fill={v('card')}
        {...o}
      />
      <path d="M12.5 26h7l-3.5-4z" fill={v('amber')} />
    </>
  ),
  say: (
    <>
      <path d="M5 6h22v15H14l-6 5v-5H5z" fill={v('card')} {...o} />
      <path d="M10 11.5h12M10 15.5h8" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  replay: (
    <>
      <circle cx="16" cy="16" r="12" fill={v('violet')} {...o} />
      <path d="M13 10.5v11l9-5.5z" fill={v('card')} {...o} strokeWidth={1.6} />
    </>
  ),
  star: (
    <path
      d="m16 3.5 3.8 7.8 8.5 1.2-6.2 6 1.5 8.5L16 23l-7.6 4 1.5-8.5-6.2-6 8.5-1.2z"
      fill={v('amber')}
      {...o}
    />
  ),
  tier: (
    <>
      <path d="M6 4.5h20v15.5L16 27 6 20z" fill={v('teal')} {...o} />
      <path
        d="m16 9 2 4.2 4.5.6-3.3 3.1.8 4.5-4-2.2-4 2.2.8-4.5-3.3-3.1 4.5-.6z"
        fill={v('card')}
        {...o}
        strokeWidth={1.5}
      />
    </>
  ),
  shop: (
    <>
      <rect x="5" y="13.5" width="22" height="14" rx="2" fill={v('card-deep')} {...o} />
      <rect x="12.5" y="18.5" width="7" height="9" rx="1" fill={v('wood')} {...o} />
      <path
        d="M3.5 13.5 6 6.5h20l2.5 7a3.2 3.2 0 0 1-6.2 0 3.2 3.2 0 0 1-6.3 0 3.2 3.2 0 0 1-6.3 0 3.2 3.2 0 0 1-6.2 0z"
        fill={v('amber')}
        {...o}
      />
      <path d="M10.5 6.5 9.8 13.5M16 6.5v7M21.5 6.5l.7 7" fill="none" {...o} strokeWidth={1.8} />
    </>
  ),
  roleWorker: (
    <>
      <path d="M6 20.5a10 10 0 0 1 20 0z" fill={v('amber')} {...o} />
      <rect x="3.5" y="19.5" width="25" height="4.5" rx="2.2" fill={v('amber-dark')} {...o} />
      <path d="M13 10.5h6v9h-6z" fill={v('amber-light')} {...o} strokeWidth={1.8} />
    </>
  ),
  roleEngineer: (
    <>
      <path
        d="M21.5 5.5a6.5 6.5 0 0 0-7.8 8.3l-7.5 7.5a2.6 2.6 0 0 0 3.7 3.7l7.5-7.5a6.5 6.5 0 0 0 8.3-7.8l-3.6 3.6-3.2-1-1-3.2z"
        fill={v('blue')}
        {...o}
      />
      <circle cx="8.3" cy="23.2" r="1.2" fill={v('card')} />
    </>
  ),
  roleFarmer: (
    <>
      <path d="M16 27V13" fill="none" {...o} strokeWidth={2.6} />
      <path d="M16 17c-6.5 0-9.5-3.5-9.5-8.5 5.5 0 9.5 3 9.5 8.5z" fill={v('green')} {...o} />
      <path d="M16 14c6.5 0 9.5-3.5 9.5-8.5-5.5 0-9.5 3-9.5 8.5z" fill={v('teal')} {...o} />
      <path d="M10 27h12" fill="none" {...o} strokeWidth={2.4} />
    </>
  ),
  roleScout: (
    <>
      <circle cx="16" cy="16" r="11" fill={v('card')} {...o} />
      <path d="m20.5 11.5-2.5 7-6.5 2 2.5-7z" fill={v('teal')} {...o} strokeWidth={1.8} />
      <path d="m20.5 11.5-2.5 7-4-4z" fill={v('rust')} {...o} strokeWidth={1.5} />
      <circle cx="16" cy="16" r="1.6" fill={v('card')} {...o} strokeWidth={1.5} />
    </>
  ),
  roleMechanic: (
    <>
      <path
        d="M13.5 4.5h5l.8 3.2 2.2.9 2.8-1.7 3.3 3.3-1.7 2.8.9 2.2 3.2.8v5l-3.2.8-.9 2.2 1.7 2.8-3.3 3.3-2.8-1.7-2.2.9-.8 3.2h-5l-.8-3.2-2.2-.9-2.8 1.7-3.3-3.3 1.7-2.8-.9-2.2-3.2-.8v-5l3.2-.8.9-2.2-1.7-2.8 3.3-3.3 2.8 1.7 2.2-.9z"
        fill={v('rust')}
        {...o}
        transform="scale(0.86) translate(2.6 2.6)"
      />
      <circle cx="16" cy="16" r="4.8" fill={v('amber')} {...o} />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={`icon ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}
