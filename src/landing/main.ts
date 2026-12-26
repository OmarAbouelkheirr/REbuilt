import './landing.css';
import type { Site, World } from './world';
import { mountBoot } from './boot';
import { mountCity } from './city';
import { mountJourney } from './journey';
import { mountPlay } from './play';
import { mountRail } from './rail';
import blocksShot from './media/blocks.jpg';
import blocksClip from './media/blocks.mp4';
import cardsShot from './media/cards.jpg';
import cardsClip from './media/cards.mp4';
import codeShot from './media/code.jpg';
import codeClip from './media/code.mp4';

// The published build serves the game at /play (vite.config.ts); the dev server has the plain page.
const PLAY_URL = import.meta.env.MODE === 'game' ? '/play' : '/game.html';
const TRAILER_ID = '527m196pvR4';
const NEED = 16;
const PER_TRIP = 4;

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const all = <T extends Element = HTMLElement>(q: string) => [...document.querySelectorAll<T>(q)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

for (const a of all<HTMLAnchorElement>('[data-play]')) a.href = PLAY_URL;

const boot = mountBoot(still);
mountJourney($('#progress'));
const city = mountCity($('#journey'));

// ── Trailer: nothing loads from YouTube before the visitor asks for it ──
const trailer = $<HTMLDialogElement>('#trailer');
const frame = $('#trailer div');
for (const b of all('[data-trailer]'))
  b.addEventListener('click', () => {
    frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${TRAILER_ID}?autoplay=1&rel=0" title="تريلر REBOOT" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`;
    trailer.showModal();
  });
trailer.addEventListener('close', () => frame.replaceChildren());
trailer.addEventListener('click', (e) => {
  if (e.target === trailer || (e.target as Element).closest('button')) trailer.close();
});

// ── Levels ──
const LEVELS = [
  {
    name: 'مبتدئ',
    how: 'رتّب كروت',
    tone: 'coral',
    clip: cardsClip,
    shot: cardsShot,
    alt: 'برنامج عربية متكوّن من كروت مترتبة، والعربية بتنفّذه في المدينة',
  },
  {
    name: 'متوسط',
    how: 'ركّب بلوكات',
    tone: 'amber',
    clip: blocksClip,
    shot: blocksShot,
    alt: 'برنامج عربية متركّب من بلوكات ملوّنة فيها تكرار وشرط',
  },
  {
    name: 'محترف',
    how: 'اكتب كود',
    tone: 'cyan',
    clip: codeClip,
    shot: codeShot,
    alt: 'برنامج عربية مكتوب كود، والسطر اللي شغال منوّر',
  },
];
const video = $<HTMLVideoElement>('#screen video');
const tabs = $('#tabs');
tabs.innerHTML = LEVELS.map(
  (l, i) =>
    `<button type="button" role="tab" id="tab-${i}" aria-controls="screen" class="${l.tone}"><b>${l.name}</b>${l.how}</button>`,
).join('');
// The loading screen fetches the clips; until then (or if that fails) they stream.
const local = new Map<string, string>();
let seen = false;
const playClip = () => {
  if (seen && !still) void video.play().catch(() => undefined);
  else video.pause();
};
function pick(i: number, focus = false) {
  all('#tabs button').forEach((b, j) => {
    b.setAttribute('aria-selected', String(i === j));
    b.tabIndex = i === j ? 0 : -1;
    if (focus && i === j) b.focus();
  });
  const l = LEVELS[i];
  $('#screen').className = `screen ${l.tone}`;
  $('#screen').setAttribute('aria-labelledby', `tab-${i}`);
  video.poster = l.shot;
  video.src = local.get(l.clip) ?? l.clip;
  video.controls = still;
  video.setAttribute('aria-label', l.alt);
  playClip();
}
tabs.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b) pick(all('#tabs button').indexOf(b));
});
tabs.addEventListener('keydown', (e) => {
  const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  pick((all('#tabs button').findIndex((b) => b.tabIndex === 0) + step + 3) % 3, true);
});
pick(0);
new IntersectionObserver(
  ([e]) => {
    seen = e.isIntersecting;
    playClip();
  },
  { threshold: 0.25 },
).observe(video);

// ── HUB: the game's own face (HubFace) and chat look (AssistantPanel) ──
const face = $('#face');
face.innerHTML = `<svg viewBox="0 0 100 94" fill="none" stroke="#202c34" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="head">
<path d="M54 24 65 9"/><circle class="sig" cx="66" cy="9" r="5.5"/><rect x="4" y="38" width="92" height="29" rx="10" fill="#e07a35"/><path d="M5 48h90" stroke="#ffc58f" stroke-width="2"/>
<rect x="13" y="20" width="74" height="61" rx="23" fill="#b2aaa1"/><rect x="13" y="17" width="74" height="58" rx="22" fill="#fff3d6"/><path d="M24 28Q29 22 39 22h19" stroke="white"/>
<rect x="20" y="29" width="60" height="40" rx="16" fill="#182831"/><path d="M25 44Q26 34 39 34h21" stroke="#354b55" stroke-width="3"/>
<g class="gaze" stroke="none"><g class="eyes"><rect class="sig" x="32" y="39" width="8" height="15" rx="4"/><rect class="sig" x="60" y="39" width="8" height="15" rx="4"/></g><path d="M27 56h5m36 0h5" stroke="#ff9b72" stroke-width="3"/><path class="sig" d="M43 56q7 6 14 0q-7 12-14 0"/></g>
<path d="M44 23h12" stroke="#987e66" stroke-width="2.5"/></g></svg>`;
if (!still)
  addEventListener('pointermove', (e) => {
    const r = face.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const dx = Math.max(-1, Math.min(1, (e.clientX - r.x - r.width / 2) / 500));
    const dy = Math.max(-1, Math.min(1, (e.clientY - r.y - r.height / 2) / 400));
    face.style.setProperty('--x', String(dx));
    face.style.setProperty('--y', String(dy));
  });
const chat = $('#chat');
function bubble(kind: 'me' | 'it', text: string) {
  const p = document.createElement('p');
  p.className = kind;
  p.textContent = text;
  chat.append(p);
  return p;
}
const ANSWER = 'قيس كل طريق لوحده، واحفظ أقصر رقم قابلك في متغيّر. أول طريق تقيسه، هتقارنه بإيه؟';
bubble('me', 'إزاي أخلّي العربية تختار أقصر طريق؟');
const reply = bubble('it', ANSWER);
// HUB thinks once, when the chat comes into view.
if (!still)
  new IntersectionObserver(
    ([e], me) => {
      if (!e.isIntersecting) return;
      me.disconnect();
      face.classList.add('thinking');
      reply.innerHTML = '<span class="bars"><i></i><i></i><i></i></span>همم بفكر…';
      setTimeout(() => {
        face.classList.remove('thinking');
        reply.textContent = ANSWER;
      }, 1800);
    },
    { threshold: 0.6 },
  ).observe(chat);

// ── Chapters ──
const CHAPTERS = [
  ['صحّي المخيم', 'الباينري والبوابات المنطقية'],
  ['صلّح العربية', 'ترتيب الأوامر'],
  ['الطرق والقرارات', 'التكرار والمتغيرات والشروط'],
  ['حل مشاكل المخيم', 'برمجة المباني'],
  ['المباني والدوال', 'الدوال وتتبّع الأخطاء'],
  ['شبكة الإمداد', 'القوائم و for each'],
  ['ما تقفش أبدًا', 'التعامل مع الأخطاء'],
  ['برج الراديو', 'التشفير'],
  ['الوادي اللي بره', 'التفويض والأحداث'],
  ['اللعب الحر', 'الوادي كله مفتوح ليك'],
];
$('#road').innerHTML = CHAPTERS.map(
  ([name, skill], i) => `<li><span>${i < 9 ? i + 1 : '∞'}</span><b>${name}</b>${skill}</li>`,
).join('');

// ── The city shows each idea by itself ──
let world: World | null = null;
const TRIPS = NEED / PER_TRIP;
let filled = 0;
const lines = all('#cart-code li');
const cells = $('#cells');
cells.innerHTML = '<i></i>'.repeat(NEED);
function stock(trips: number) {
  const got = Math.min(NEED, trips * PER_TRIP);
  filled = Math.max(filled, got);
  [...cells.children].forEach((c, i) => c.classList.toggle('on', i < got));
  $('#stock').textContent = `${got}/${NEED}`;
}
function onCart({ line, trips, done }: { line: number; trips: number; done: boolean }) {
  lines.forEach((l, i) => l.classList.toggle('now', i === line));
  stock(trips);
  $('#cart-say').textContent = done
    ? 'المركز اتملى بالظبط.'
    : `المشوار ${Math.min(trips + 1, TRIPS)} من ${TRIPS}`;
}
if (still) {
  stock(4);
  $('#cart-say').textContent = 'المركز اتملى بالظبط.';
}

/** Materials arrive at the workshop until its condition turns true, then it starts over. */
const LIMIT = 10;
const FULL = 14;
const ifCells = $('#if-cells');
ifCells.innerHTML = '<i></i>'.repeat(20);
const [ifLine, actLine] = all('#if-code li');
let materials = -1;
function checkIf(now: number) {
  const n = still ? FULL : 4 + Math.min(FULL - 4, Math.floor((now % 9000) / 450));
  if (n === materials) return;
  materials = n;
  const yes = n > LIMIT;
  [...ifCells.children].forEach((c, i) => c.classList.toggle('on', i < n));
  $('#if-count').textContent = String(n);
  ifLine.classList.toggle('now', !yes);
  actLine.classList.toggle('now', yes);
  actLine.classList.toggle('off', !yes);
  $('#if-say').textContent = yes
    ? `${n} أكبر من ${LIMIT}: الورشة بتصنّع.`
    : `${n} مش أكبر من ${LIMIT}: الورشة مستنية.`;
}
checkIf(0);

// ── The playground ──
const play = mountPlay(() => world);
const view = $('#view');
const railTick = mountRail([
  { el: $('#loop'), name: 'التكرار' },
  { el: $('#buildings'), name: 'المباني' },
  { el: $('#conditions'), name: 'الشروط' },
  { el: $('#playground'), name: 'الملعب' },
  { el: $('#levels'), name: 'المستويات' },
  { el: $('#hub'), name: 'HUB' },
  { el: $('#chapters'), name: 'الفصول' },
  { el: $('#journey'), name: 'رحلتي' },
  { el: $('#play'), name: 'العب' },
  { el: $('#team'), name: 'الفريق' },
]);

// ── Command chips that hang over the buildings ──
const CHIPS: { site: Site | 'site'; scene: number; code: string; live: () => boolean }[] = [
  { site: 'hub', scene: 1, code: '<b>drop all</b>', live: () => true },
  { site: 'water', scene: 2, code: '<b>pump</b> water', live: () => true },
  { site: 'farm', scene: 2, code: '<b>grow</b> food', live: () => true },
  { site: 'workshop', scene: 3, code: '<b>craft</b> repair kit', live: () => materials > LIMIT },
  { site: 'site', scene: 4, code: 'building site', live: () => (world?.site ?? 0) >= 1 },
  { site: 'farm', scene: 4, code: 'المزرعة', live: () => play.power.farm },
  { site: 'water', scene: 4, code: 'المضخة', live: () => play.power.water },
  { site: 'workshop', scene: 4, code: 'الورشة', live: () => play.power.workshop },
];
const chips = CHIPS.map((c, i) => {
  const el = document.createElement('code');
  el.dir = 'auto';
  el.innerHTML = c.code;
  el.style.zIndex = String(CHIPS.length - i); // nearer signs cover the poles of those behind
  $('#chips').append(el);
  return { ...c, el };
});

// What the visitor's program makes the cart say.
const cartSays = document.createElement('code');
cartSays.className = 'bubble';
cartSays.dir = 'auto';
$('#chips').append(cartSays);

// ── Scroll ──
const scenes = all('[data-scene]');
const solid = $('#solid');
const inside = (p: { x: number; y: number }, b: DOMRect) =>
  p.x > b.left + 24 && p.x < b.right - 24 && p.y > b.top + 44 && p.y < b.bottom;
// Phones held upright: the words stay at the bottom and change with the scroll, the city stays clear above them.
const upright = matchMedia('(max-aspect-ratio: 85/100)');
const sideways = matchMedia('(max-height: 480px) and (min-aspect-ratio: 85/100)');
const narrow = matchMedia('(max-width: 860px), (max-aspect-ratio: 85/100)');
const copies = scenes.slice(0, 4).map((s) => s.querySelector<HTMLElement>('.copy')!);
let telling = -2;
let shade = 0;
function follow() {
  const mid = innerHeight / 2;
  const pinned = upright.matches;
  const low = !pinned && !sideways.matches && narrow.matches;
  const at = scenes.map((s, i) => {
    const r = s.getBoundingClientRect();
    if (s.id === 'playground') {
      const v = view.getBoundingClientRect();
      return v.top + v.height / 2;
    }
    if (i === 0 || i === 5) return r.top + mid; // the hero and the finale start at their top
    return low ? r.bottom - mid : r.top + r.height / 2; // where the words are fully on screen
  });
  let pos = 0;
  for (let i = 0; i < at.length - 1; i++)
    if (at[i] <= mid) pos = i + Math.min(1, (mid - at[i]) / (at[i + 1] - at[i]));
  // Which words are up: none once the playground slides in, because its window shows what is behind the page.
  const told =
    scenes[4].getBoundingClientRect().top < innerHeight * 0.8 ? -1 : Math.min(3, Math.floor(pos + 0.5));
  if (told !== telling) {
    telling = told;
    scenes.slice(0, 4).forEach((x, n) => x.classList.toggle('on', n === told));
    document.body.classList.toggle('telling', told >= 0);
  }
  const words = pinned && told >= 0 ? copies[told].getBoundingClientRect().top : Infinity;
  // The shade behind the words is only as tall as the words.
  if (words < innerHeight && Math.abs(words - shade) > 8) {
    shade = words;
    $('#chips').style.setProperty('--words', `${Math.round(innerHeight - words)}px`);
  }
  const s = solid.getBoundingClientRect();
  const covered = s.top <= 0 && s.bottom >= innerHeight;
  const f = scenes[5].getBoundingClientRect();
  const dawn = Math.max(
    0,
    Math.min(1, (innerHeight * 0.75 - f.top) / Math.max(1, f.height - innerHeight * 0.35)),
  );
  const c = city.view.getBoundingClientRect();
  // The saved city owns the 3D view while its window is up and the finale is not.
  const touring =
    s.top < 0 && c.height > 0 && c.top < innerHeight && c.bottom > 0 && f.top > innerHeight * 0.8
      ? city.tour()
      : null;
  document.body.classList.toggle('scrolled', scrollY > 40);
  if (world) {
    world.visible = !covered || touring !== null;
    world.tour = touring;
    world.scroll = pos;
    world.dawn = dawn;
    const past = (n: number) => pos > n - 0.45;
    world.power.hub = past(2) ? 1 : past(1) ? 0.4 + 0.6 * (filled / NEED) : 0.28;
    // The visitor's own programs light the playground.
    const mine = past(4) && !past(5) && !touring;
    world.power.water = (mine ? play.power.water : past(2)) ? 1 : 0;
    world.power.farm = (mine ? play.power.farm : past(2)) ? 1 : 0;
    world.power.solar = past(3) ? 1 : 0;
    world.power.workshop =
      past(5) || touring || (mine ? play.power.workshop : past(3) && materials > LIMIT) ? 1 : 0;
    world.power.generator = world.power.warehouse = world.power.shelter = past(5) || touring ? 1 : 0;
    world.cart.running = past(1);
    world.cart.free = mine;
    if (mine) play.tick();
    if (Math.abs(pos - 3) < 0.6) checkIf(performance.now());
    const box = touring || pos > 4.5 ? c : view.getBoundingClientRect();
    world.view = { x: box.x, y: box.y, w: box.width, h: box.height };
    for (const pin of city.pins) {
      const p = touring ? world.above(pin.at) : null;
      const on = !!p && p.x > c.left + 30 && p.x < c.right - 30 && p.y > c.top + 50 && p.y < c.bottom - 10;
      pin.el.classList.toggle('show', on);
      if (on)
        pin.el.style.transform = `translate(${(p.x - c.left).toFixed(1)}px, ${(p.y - c.top).toFixed(1)}px) translate(-50%, -100%)`;
    }
    const placed: { x: number; y: number; w: number }[] = [];
    for (const c of chips) {
      if (c.site === 'site') c.el.textContent = play.arabic() ? 'موقع البناء' : 'building site';
      const p = Math.abs(pos - c.scene) < 0.3 && !covered ? world.above(c.site) : null;
      const on =
        !!p &&
        p.x > 40 &&
        p.x < innerWidth - 40 &&
        (c.scene === 4 ? inside(p, box) : p.y < words - 34 && (!pinned || told === c.scene));
      c.el.classList.toggle('show', on);
      c.el.classList.toggle('live', c.live());
      if (!p) continue;
      const x = c.scene === 4 ? Math.max(box.left + 72, Math.min(box.right - 72, p.x)) : p.x;
      let y = c.scene === 4 ? p.y : Math.max(p.y, pinned ? 122 : 150);
      const w = pinned && on ? c.el.offsetWidth : 0;
      // On a phone the signs are close together: lift this one above any it would cover.
      if (w) {
        for (const o of placed)
          if (Math.abs(o.x - x) < (o.w + w) / 2 + 4 && Math.abs(o.y - y) < 42)
            y = c.scene === 4 || o.y > 164 ? o.y - 42 : o.y + 42;
        placed.push({ x, y, w });
      }
      c.el.style.setProperty(
        '--stem',
        `${Math.round((c.scene === 4 ? p.y : Math.max(p.y, pinned ? 122 : 150)) - y)}px`,
      );
      c.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  if (world) {
    const says = world.cart.free && !covered ? play.saying() : null;
    const text = says?.text ?? '';
    const p = says ? world.above(says.at) : null;
    cartSays.classList.toggle('show', !!p);
    if (p) {
      if (cartSays.textContent !== text) cartSays.textContent = text;
      cartSays.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  railTick();
  requestAnimationFrame(follow);
}
requestAnimationFrame(follow);

// ── The 3D city ──
let cityPart = 0;
let mediaPart = 0;
const arrived = () => boot.progress(cityPart * 0.86 + mediaPart * 0.1);
const clips = LEVELS.map((l) => l.clip);
const media = Promise.all(
  [
    ...clips.map(async (url) => {
      const r = await fetch(url);
      if (r.ok) local.set(url, URL.createObjectURL(await r.blob()));
    }),
    document.fonts.ready,
  ].map((p) =>
    p
      .catch(() => undefined)
      .then(() => {
        mediaPart += 1 / (clips.length + 1);
        arrived();
      }),
  ),
);
const city3d = import('./world')
  .then(({ createWorld }) =>
    createWorld($<HTMLCanvasElement>('#world'), {
      still,
      onCart,
      onProgress: (p) => {
        cityPart = p;
        arrived();
      },
    }),
  )
  .then((w) => {
    world = w;
    world.cart.times = TRIPS;
    document.body.classList.add('ready');
  })
  .catch((e: unknown) => {
    console.error(e);
    document.body.classList.add('flat');
  });
void Promise.all([media, city3d]).then(() => {
  pick(all('#tabs button').findIndex((b) => b.tabIndex === 0)); // from now on the clips play from memory
  boot.progress(1);
  boot.done();
});
