/** Pen drawings for the notebook. Each stroke draws itself; `at` is its start in seconds. */

export function Pen({
  d,
  at = 0,
  len = 0.7,
  w = 5,
  color = 'var(--pen)',
  fill = 'none',
}: {
  d: string;
  at?: number;
  len?: number;
  w?: number;
  color?: string;
  fill?: string;
}) {
  return (
    <path
      className="pen"
      d={d}
      pathLength={1}
      stroke={color}
      strokeWidth={w}
      fill={fill}
      style={{ animationDelay: `${at}s`, animationDuration: `${len}s` }}
    />
  );
}

/** A soft shape under the pen lines: colouring pencil that fades in after the outline. */
export function Tint({
  d,
  at = 0.8,
  color,
  opacity = 0.28,
}: {
  d: string;
  at?: number;
  color: string;
  opacity?: number;
}) {
  return (
    <path
      className="tint"
      d={d}
      fill={color}
      style={{ animationDelay: `${at}s`, ['--o' as string]: opacity }}
    />
  );
}

export function Ink({
  x,
  y,
  size = 44,
  at = 0,
  color = 'var(--pen)',
  anchor = 'middle',
  children,
  rotate = 0,
}: {
  x: number;
  y: number;
  size?: number;
  at?: number;
  color?: string;
  anchor?: 'start' | 'middle' | 'end';
  children: React.ReactNode;
  rotate?: number;
}) {
  return (
    <text
      className="ink-text"
      x={x}
      y={y}
      fontSize={size}
      fill={color}
      textAnchor={anchor}
      direction="rtl"
      transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
      style={{ animationDelay: `${at}s` }}
    >
      {children}
    </text>
  );
}

const JACKET = 'M-70 118 C-78 60 -60 22 -26 14 L0 40 L26 14 C60 22 78 60 70 118 L66 236 L-66 236 Z';

/** A small stick-and-round figure; the origin is the middle of the neck. */
export function Kid({
  at = 0,
  jacket = false,
  jacketAt = 1.6,
  tall = 1,
  glasses = false,
  lost = false,
}: {
  at?: number;
  jacket?: boolean;
  jacketAt?: number;
  tall?: number;
  glasses?: boolean;
  /** Mouth of someone who does not get it. */ lost?: boolean;
}) {
  return (
    <g>
      {/* head and hair */}
      <Pen
        at={at}
        d="M0 6 C-58 4 -70 -46 -62 -78 C-54 -122 -22 -134 4 -134 C44 -134 66 -104 64 -70 C62 -28 40 6 0 6 Z"
      />
      <Pen
        at={at + 0.35}
        d="M-62 -84 C-66 -128 -34 -158 4 -158 C48 -158 74 -128 64 -78 C52 -100 38 -104 30 -112 C10 -96 -36 -96 -62 -84 Z"
        fill="var(--pen)"
      />
      <Pen at={at + 0.6} len={0.2} w={9} d="M-24 -62 v2 M24 -62 v2" />
      <Pen
        at={at + 0.7}
        len={0.3}
        d={lost ? 'M-18 -24 C-10 -34 -4 -18 4 -27 C10 -33 14 -28 20 -25' : 'M-16 -30 C-6 -20 10 -20 18 -32'}
      />
      {lost && <Pen at={at + 0.7} len={0.3} d="M-38 -86 L-16 -92 M38 -92 L18 -86" />}
      {glasses && (
        <Pen
          at={at + 0.8}
          len={0.5}
          w={4}
          d="M-42 -62 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0 M6 -62 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0 M-6 -62 h12"
        />
      )}
      {/* body */}
      <Tint
        at={at + 0.9}
        color={glasses ? 'var(--tint-1)' : 'var(--tint-2)'}
        opacity={0.5}
        d={`M-42 20 C-52 90 -46 150 -46 ${200 * tall} L46 ${200 * tall} C46 150 52 90 42 20 Z`}
      />
      <Pen
        at={at + 0.5}
        d={`M-42 20 C-52 90 -46 150 -46 ${200 * tall} L46 ${200 * tall} C46 150 52 90 42 20`}
      />
      <Pen
        at={at + 0.8}
        d={`M-24 ${200 * tall} L-26 ${320 * tall} L-54 ${322 * tall} M24 ${200 * tall} L26 ${320 * tall} L54 ${322 * tall}`}
      />
      {jacket ? (
        <>
          <Tint at={jacketAt + 0.8} color="var(--tint-3)" opacity={0.42} d={JACKET} />
          <Pen at={jacketAt} len={1} w={6} color="var(--red)" d={JACKET} />
          <Pen at={jacketAt + 0.6} len={0.5} color="var(--red)" d="M0 42 V234 M-52 170 h30 M24 170 h30" />
          <Pen
            at={jacketAt + 0.5}
            len={0.7}
            w={6}
            color="var(--red)"
            d="M-64 60 C-108 100 -118 150 -108 196 M64 60 C108 100 118 150 108 196"
          />
          <Pen at={jacketAt + 1} len={0.4} w={6} color="var(--red)" d="M-28 14 C-34 -4 34 -4 28 14" />
        </>
      ) : (
        <Pen at={at + 0.9} d="M-46 50 C-84 84 -92 130 -84 172 M46 50 C84 84 92 130 84 172" />
      )}
      <Pen at={at + 0.6} len={0.3} d="M-42 20 C-20 30 20 30 42 20" />
    </g>
  );
}

export function Window({ at = 0 }: { at?: number }) {
  return (
    <g>
      <Pen at={at} len={0.9} w={6} d="M0 0 H330 V400 H0 Z" />
      <Pen at={at + 0.4} d="M165 2 V398 M2 196 H328" />
      <Pen at={at + 0.6} w={6} d="M-24 402 H354 V424 H-24 Z" />
      <Tint at={at + 0.8} color="var(--tint-4)" opacity={0.3} d="M4 4 H326 V396 H4 Z" />
      <Pen at={at + 0.9} w={4} d="M28 70 C70 50 90 88 132 66 C150 56 146 34 128 40" />
      <Pen at={at + 1.1} w={4} d="M190 110 C226 92 250 128 296 104 C312 92 300 74 286 84" />
      <Pen at={at + 1.3} w={4} d="M30 262 C78 240 96 282 140 256 M196 300 C230 282 262 314 304 292" />
    </g>
  );
}

/** A list on its own sheet, ticked one by one. */
export function Names({
  list,
  at = 0,
  first = 1,
  gap = 0.5,
}: {
  list: string[];
  at?: number;
  first?: number;
  gap?: number;
}) {
  const sheet = `M-150 -270 H150 V${list.length * 100 - 230} H-150 Z`;
  return (
    <g>
      <Tint at={at + 0.2} d={sheet} color="var(--sheet, #fff)" opacity={1} />
      <Pen at={at} w={5} d={sheet} />
      {list.map((n, i) => (
        <g key={n} transform={`translate(0 ${-200 + i * 100})`}>
          <Ink x={124} y={18} size={48} at={at + 0.2 + i * 0.1} anchor="start">
            {n}
          </Ink>
          <Pen at={at + 0.3} w={3} d="M-130 46 H130" />
          <g transform="translate(-96 0) scale(.52)">
            <Tick at={first + i * gap} />
          </g>
        </g>
      ))}
    </g>
  );
}

export function Wallet({ at = 0 }: { at?: number }) {
  return (
    <g>
      <Tint
        at={at + 0.9}
        color="var(--tint-6)"
        opacity={0.36}
        d="M-220 0 H200 C224 0 232 14 232 34 V250 C232 272 218 282 200 282 H-200 C-222 282 -232 270 -232 250 V12 Z"
      />
      <Pen
        at={at}
        len={1}
        w={6}
        d="M-220 0 H200 C224 0 232 14 232 34 V250 C232 272 218 282 200 282 H-200 C-222 282 -232 270 -232 250 V20 C-232 4 -226 0 -210 0"
      />
      <Pen at={at + 0.6} w={6} d="M232 98 H138 C104 98 104 178 138 178 H232" />
      <Pen at={at + 0.8} len={0.3} w={6} d="M146 138 a8 8 0 1 0 0.1 0" />
      <Pen at={at + 0.8} w={3} d="M-210 24 H206" />
    </g>
  );
}

/** A glass of tea; the origin is its middle. The sugar goes in as cubes. */
export function Cup({ at = 0, sugar = 2 }: { at?: number; sugar?: number }) {
  return (
    <g>
      <Tint at={at + 0.7} color="var(--tint-tea, #b4552a)" opacity={0.62} d="M-66 -58 H66 L52 88 H-52 Z" />
      <Pen at={at} len={0.8} w={6} d="M-76 -96 L-56 96 H56 L76 -96" />
      <Pen at={at + 0.3} len={0.5} w={4} d="M-68 -58 C-30 -48 30 -68 68 -58" />
      <Pen at={at + 0.5} len={0.5} w={6} d="M70 -50 C124 -54 122 38 60 40" />
      <Pen at={at + 0.6} len={0.4} w={6} d="M-104 112 H104" />
      <Pen at={at + 1} w={4} d="M-22 -122 C-36 -144 -8 -152 -22 -176 M22 -122 C8 -144 36 -152 22 -176" />
      {Array.from({ length: sugar }, (_, i) => (
        <g key={i} transform={`translate(${(i - (sugar - 1) / 2) * 46} ${34})`}>
          <Tint at={at + 1.1 + i * 0.2} color="#fff" opacity={1} d="M-18 -18 H18 V18 H-18 Z" />
          <Pen at={at + 1.1 + i * 0.2} len={0.3} w={5} color="var(--red)" d="M-18 -18 H18 V18 H-18 Z" />
        </g>
      ))}
    </g>
  );
}

export function Sun({ at = 0 }: { at?: number }) {
  return (
    <g>
      <Tint
        at={at + 0.5}
        color="var(--tint-2)"
        opacity={0.7}
        d="M-44 0 a44 44 0 1 0 88 0 a44 44 0 1 0 -88 0"
      />
      <Pen at={at} d="M-44 0 a44 44 0 1 0 88 0 a44 44 0 1 0 -88 0" />
      <Pen
        at={at + 0.4}
        d="M0 -62 V-86 M44 -44 L62 -62 M62 0 H86 M44 44 L62 62 M0 62 V86 M-44 44 L-62 62 M-62 0 H-86 M-44 -44 L-62 -62"
      />
    </g>
  );
}

export function Moon({ at = 0 }: { at?: number }) {
  return (
    <g>
      <Tint
        at={at + 0.5}
        color="var(--tint-7)"
        opacity={0.7}
        d="M20 -50 C-46 -44 -58 44 8 56 C-14 30 -14 -22 20 -50 Z"
      />
      <Pen at={at} d="M20 -50 C-46 -44 -58 44 8 56 C-14 30 -14 -22 20 -50 Z" />
      <Pen at={at + 0.4} len={0.4} w={4} d="M58 -30 v16 M50 -22 h16 M80 24 v12 M74 30 h12" />
    </g>
  );
}

export function Question({ at = 0, size = 1, gone = false }: { at?: number; size?: number; gone?: boolean }) {
  return (
    <g className={gone ? 'q-gone' : 'q-float'}>
      <g transform={`scale(${size})`}>
        <Pen
          at={at}
          len={0.6}
          w={15 / Math.sqrt(size)}
          color="var(--red)"
          d="M46 -78 C34 -128 -46 -124 -44 -72 C-42 -34 4 -38 0 8"
        />
        <Pen at={at + 0.55} len={0.15} w={18 / Math.sqrt(size)} color="var(--red)" d="M0 42 v3" />
      </g>
    </g>
  );
}

export function Tick({ at = 0, color = 'var(--green)' }: { at?: number; color?: string }) {
  return <Pen at={at} len={0.35} w={11} color={color} d="M-34 2 L-8 32 L42 -34" />;
}
