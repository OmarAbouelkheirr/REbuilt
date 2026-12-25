/** The page's scrollbar: a road down the side, driven by the game's cart. Wheel, keys and touch scroll as usual. */
export function mountRail(stops: { el: Element; name: string }[]) {
  const rail = document.createElement('div');
  rail.id = 'rail';
  rail.setAttribute('aria-hidden', 'true');
  rail.innerHTML = `<i></i>${stops.map((s) => `<b title="${s.name}"></b>`).join('')}
<svg viewBox="0 0 30 48"><path class="beam" d="M7 44 0 74h30l-7-30z"/><g stroke="#24272b" stroke-width="2.4" stroke-linejoin="round">
<path d="M2 9h5v9H2zM23 9h5v9h-5zM2 31h5v9H2zM23 31h5v9h-5z" fill="#24272b"/><rect x="5" y="2" width="20" height="43" rx="5" fill="#2f8f83"/><rect x="8" y="5" width="14" height="16" rx="2" fill="#b68952"/><path d="M8 25h14v5H8z" fill="#24272b"/><path d="M8 31h14l-1 5H9z" fill="#bfeaf0"/></g><path d="M8 42h4M18 42h4" stroke="#fff3c4" stroke-width="3" stroke-linecap="round"/></svg>`;
  document.body.append(rail);
  document.documentElement.classList.add('has-rail');
  const cart = rail.querySelector('svg')!;
  const done = rail.querySelector('i')!;
  const marks = [...rail.querySelectorAll('b')];
  const PAD = 30;
  let was = scrollY;
  let up = false;
  const max = () => document.documentElement.scrollHeight - innerHeight;
  const jump = (clientY: number) => {
    const r = rail.getBoundingClientRect();
    const f = (clientY - r.top - PAD) / (r.height - PAD * 2);
    scrollTo({ top: Math.max(0, Math.min(1, f)) * max(), behavior: 'instant' });
  };
  rail.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    rail.setPointerCapture(e.pointerId);
    rail.classList.add('held');
    jump(e.clientY);
  });
  rail.addEventListener('pointermove', (e) => {
    if (rail.hasPointerCapture(e.pointerId)) jump(e.clientY);
  });
  for (const k of ['pointerup', 'pointercancel'])
    rail.addEventListener(k, () => rail.classList.remove('held'));

  /** Called every frame. */
  return function tick() {
    const h = rail.clientHeight - PAD * 2;
    if (h <= 0) return;
    const y = PAD + (scrollY / Math.max(1, max())) * h;
    if (Math.abs(scrollY - was) > 1) up = scrollY < was;
    was = scrollY;
    cart.style.transform = `translate(-50%, -50%) translateY(${y.toFixed(1)}px) rotate(${up ? 180 : 0}deg)`;
    done.style.height = `${y.toFixed(1)}px`;
    marks.forEach((m, i) => {
      const at =
        PAD + Math.min(1, (stops[i].el.getBoundingClientRect().top + scrollY) / Math.max(1, max())) * h;
      m.style.top = `${at.toFixed(1)}px`;
      m.classList.toggle('on', at <= y + 1);
    });
  };
}
