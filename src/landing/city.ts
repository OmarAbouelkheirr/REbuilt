/** «مدينتي», the read-only half of the game's My Journey: look around a saved city and open any part to see its code. */
import { paint } from './play';
import type { Place } from './world';

interface Thing {
  at: Place;
  name: string;
  state: string;
  facts: [string, string][];
  code?: string;
  note?: string;
}
const THINGS: Thing[] = [
  {
    at: 'cart',
    name: 'العربية',
    state: 'شغّالة',
    facts: [
      ['رحلات', '24'],
      ['مواد وصّلتها', '96'],
    ],
    code: 'repeat forever:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
  },
  {
    at: 'hub',
    name: 'المركز الرئيسي',
    state: 'شغّال',
    facts: [
      ['المخزون', '140 من 320'],
      ['السكان', '3'],
    ],
    note: 'المركز بيخزّن بس، فمفيش كود هنا.',
  },
  { at: 'water', name: 'مضخة المياه', state: 'شغّالة', facts: [['الحالة', 'بتسحب مياه']], code: 'pump water' },
  {
    at: 'farm',
    name: 'المزرعة',
    state: 'شغّالة',
    facts: [['الإنتاج بيروح', 'المركز']],
    code: 'grow food\nroute output to hub',
  },
  {
    at: 'workshop',
    name: 'الورشة',
    state: 'شغّالة',
    facts: [['أطقم تصليح', '3']],
    code: 'if materials > 10:\n    craft repair kit\n    route output to warehouse',
  },
  {
    at: 'site',
    name: 'المأوى',
    state: 'شغّال',
    facts: [['سراير', '3 من 4']],
    note: 'اتبنى بمواد العربية نقلتها.',
  },
];

export function mountCity(root: HTMLElement) {
  const view = root.querySelector<HTMLElement>('#city-view')!;
  const card = root.querySelector<HTMLElement>('#city-card')!;
  const list = root.querySelector<HTMLElement>('#city-list')!;
  const all = root.querySelector<HTMLButtonElement>('#city-all')!;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  let focus: Place | null = null;
  let turn = 0;
  let open = true;

  list.innerHTML = THINGS.map(
    (t) => `<button type="button" data-at="${t.at}" aria-pressed="false">${t.name}</button>`,
  ).join('');
  const pins = THINGS.map((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pin';
    b.dataset.at = t.at;
    b.tabIndex = -1; // the list below is the keyboard's way in
    b.setAttribute('aria-hidden', 'true');
    b.innerHTML = `<span>${t.name}</span>`;
    view.append(b);
    return { at: t.at, el: b };
  });

  function show(at: Place | null) {
    focus = at;
    turn = 0;
    all.hidden = !at;
    for (const b of root.querySelectorAll<HTMLElement>('[data-at]')) {
      b.classList.toggle('on', b.dataset.at === at);
      if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(b.dataset.at === at));
    }
    const t = THINGS.find((x) => x.at === at);
    card.innerHTML = t
      ? `<div class="who"><h4>${t.name}</h4><span class="pill">${t.state}</span></div>
<dl>${t.facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
${t.code ? `<h5>الكود المطبّق</h5><pre dir="ltr" tabindex="0" aria-label="كود ${t.name}">${t.code.split('\n').map(paint).join('\n')}</pre>` : `<p>${t.note}</p>`}`
      : `<div class="who"><h4>ملخّص المدينة</h4><span class="pill">فصل 5</span></div>
<dl><div><dt>الفصول</dt><dd>4 من 9</dd></div><div><dt>المباني</dt><dd>8</dd></div><div><dt>العربيات</dt><dd>1</dd></div><div><dt>برامج كتبها</dt><dd>4</dd></div></dl>
<p>دوس على أي حاجة في المدينة وشوف الكود اللي بيشغّلها.</p>`;
  }
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-at]');
    if (b) show(b.dataset.at === focus ? null : (b.dataset.at as Place));
  });
  all.addEventListener('click', () => {
    show(null);
    list.querySelector('button')!.focus({ preventScroll: true });
  });

  // Drag sideways to look around. Vertical drags still scroll the page.
  let from: number | null = null;
  view.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button')) return;
    from = e.clientX;
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    if (from === null) return;
    turn = Math.max(-1.1, Math.min(1.1, turn - (e.clientX - from) * 0.005));
    from = e.clientX;
  });
  for (const k of ['pointerup', 'pointercancel'] as const) view.addEventListener(k, () => (from = null));

  function pick(i: number, move = false) {
    open = i === 0;
    root.classList.toggle('shows-city', open);
    tabs.forEach((t, j) => {
      t.setAttribute('aria-selected', String(i === j));
      t.tabIndex = i === j ? 0 : -1;
      root.querySelector<HTMLElement>(`#${t.getAttribute('aria-controls')}`)!.hidden = i !== j;
      if (move && i === j) t.focus();
    });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(i));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      pick(1 - i, true);
    });
  });
  pick(0);
  show(null);

  return {
    view,
    pins,
    /** What the camera looks at while this window is on screen, or null when the city tab is closed. */
    tour: () => (open ? { at: focus, turn } : null),
  };
}
