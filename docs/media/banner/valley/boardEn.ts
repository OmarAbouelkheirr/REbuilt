import * as THREE from 'three';
// The three editors of the game with English commands, drawn large enough to read from a few steps away.
const INK = '#24272B', LEVEL = { cards: 'مبتدئ', blocks: 'متوسط', code: 'محترف' };
const PIN = 'M16 29C9 20 6 16 6 12a10 10 0 0 1 20 0c0 4-3 8-10 17zM16 9a3 3 0 1 0 .01 0', UP = 'M5 17h22v11H5zM16 13V3m-5 5 5-5 5 5';
const HEAD = 190;
export function boardEn(kind: keyof typeof LEVEL, W: number, H: number, drop = 0) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#3B4148'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#E09F2D'; g.fillRect(0, 0, W, HEAD); g.fillStyle = INK; g.fillRect(0, HEAD - 4, W, 9);
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.direction = 'rtl'; g.font = '900 148px BannerArabic'; g.fillText(LEVEL[kind], W / 2, 90 + drop);
  g.direction = 'ltr'; g.textAlign = 'left';
  const top = HEAD + 34, room = H - top - 34;
  if (kind === 'cards') {
    const h = (room + 22) / 3;
    [[PIN, 'Go to pile', '#B85D3B'], [UP, 'Pick up', '#C98A2B'], [PIN, 'Go to hub', '#B85D3B']].forEach(([d, t, col], i) => {
      const x = 36, y = top + i * h, w = W - 72, hh = h - 32, round = () => { g.beginPath(); g.roundRect(x, y, w, hh, 28); };
      g.fillStyle = INK; g.beginPath(); g.roundRect(x, y + 11, w, hh, 28); g.fill(); round(); g.fillStyle = '#F6F0E2'; g.fill();
      g.save(); g.clip(); g.fillStyle = col; g.fillRect(x, y, 34, hh); g.restore(); round(); g.strokeStyle = INK; g.lineWidth = 8; g.stroke();
      const k = 116 / 32; g.save(); g.translate(x + 74, y + hh / 2 - 58); g.scale(k, k); const p = new Path2D(d); g.fillStyle = col; g.fill(p, 'evenodd'); g.strokeStyle = INK; g.lineWidth = 2.8; g.lineCap = g.lineJoin = 'round'; g.stroke(p); g.restore();
      g.fillStyle = INK; g.font = '600 116px BannerLatin'; g.fillText(t, x + 226, y + hh / 2 + 6);
    });
  } else if (kind === 'blocks') {
    g.fillStyle = '#F2EDE1'; g.beginPath(); g.roundRect(24, top - 12, W - 48, room + 24, 22); g.fill();
    const L = 46, foot = 52, h = (room - foot - 10) / 4, y0 = top + 2, arm = 58, r = 14;
    const notch = (x: number, y: number, dir: 1 | -1) => { const p = [[x, 0], [x + 14, 18], [x + 58, 18], [x + 72, 0]]; for (const [px, d] of dir === 1 ? p : p.reverse()) g.lineTo(px, y + d); };
    const ink = (col: string) => { g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(20,24,28,.42)'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke(); };
    const w = W - 2 * L, end = y0 + 4 * h + foot;
    g.beginPath(); g.moveTo(L + r, y0); notch(L + 42, y0, 1); g.lineTo(L + w - r, y0); g.quadraticCurveTo(L + w, y0, L + w, y0 + r); g.lineTo(L + w, y0 + h); g.lineTo(L + arm, y0 + h); g.lineTo(L + arm, end - foot); g.lineTo(L + w, end - foot); g.lineTo(L + w, end - r); g.quadraticCurveTo(L + w, end, L + w - r, end); g.lineTo(L + r, end); g.quadraticCurveTo(L, end, L, end - r); g.lineTo(L, y0 + r); g.quadraticCurveTo(L, y0, L + r, y0); g.closePath(); ink('#B45A08');
    const word = (t: string, x: number, y: number) => { g.font = '600 108px BannerLatin'; g.fillStyle = '#fff'; g.fillText(t, x, y); return x + g.measureText(t).width; };
    let x = word('repeat', L + 34, y0 + h / 2 + 5); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x + 28, y0 + 24, 108, h - 40, 16); g.fill(); g.fillStyle = INK; g.fillText('4', x + 52, y0 + h / 2 + 5); word('times', x + 164, y0 + h / 2 + 5);
    ([['go to pile', '#2563AE', 690], ['pick up', '#007565', 560], ['go to hub', '#2563AE', 690]] as const).forEach(([t, col, bw], i) => {
      const bx = L + arm, y = y0 + h * (i + 1); g.beginPath(); g.moveTo(bx, y); notch(bx + 42, y, 1); g.lineTo(bx + bw - r, y); g.quadraticCurveTo(bx + bw, y, bx + bw, y + r); g.lineTo(bx + bw, y + h - r); g.quadraticCurveTo(bx + bw, y + h, bx + bw - r, y + h); notch(bx + 42, y + h, -1); g.lineTo(bx, y + h); g.closePath(); ink(col); word(t, bx + 34, y + h / 2 + 5);
    });
  } else {
    g.fillStyle = '#14191F'; g.beginPath(); g.roundRect(24, top - 12, W - 48, room + 24, 22); g.fill();
    const lh = room / 4;
    ([[['repeat ', '#7FE0D0'], ['4', '#FF9F7A'], [' times:', '#7FE0D0']], [['  go to ', '#FFD27A'], ['pile', '#fff']], [['  pick up', '#FFD27A']], [['  go to ', '#FFD27A'], ['hub', '#fff']]] as [string, string][][]).forEach((l, i) => {
      g.font = '800 94px BannerMono'; let px = 60; for (const [t, col] of l) { g.fillStyle = col; g.fillText(t, px, top + lh * (i + 0.5) + 4); px += g.measureText(t).width; } });
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
