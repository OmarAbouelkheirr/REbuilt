/** The loading screen: the city at night, which the visitor lights building by building while the real one downloads. */
const TEASERS = [
  'المدينة ضلمة. دوس على مبنى ونوّره.',
  'هتكتب أمر، والعربية هتتحرك بيه.',
  'هتغلط؟ عادي. HUB هيديك تلميح، مش الحل.',
  'كروت، بلوكات، أو كود. ابدأ من مستواك.',
  '9 فصول، من أول أمر لمدينة بتشتغل لوحدها.',
];
/** Long enough to read, short enough not to be in the way when everything is cached. */
const LEAST = 1800;
const PATIENCE = 9000;

export function mountBoot(still: boolean) {
  const root = document.querySelector<HTMLElement>('#boot')!;
  const lots = [...root.querySelectorAll<HTMLButtonElement>('.lot')];
  const line = root.querySelector('#boot-line')!;
  const count = root.querySelector('#boot-count')!;
  const bar = root.querySelector('[role="progressbar"]')!;
  const began = performance.now();
  let teaser = 0;
  let gone = false;

  function light(lot: HTMLButtonElement) {
    if (lot.classList.contains('on')) return;
    lot.classList.add('on');
    lot.setAttribute('aria-pressed', 'true');
    // Only the newest building keeps its command above it.
    lots.forEach((l) => l.classList.toggle('last', l === lot));
    if (lots.every((l) => l.classList.contains('on'))) {
      root.classList.add('full');
      line.textContent = 'نوّرت المدينة كلها! ثواني وهتفتح.';
    }
  }
  root.addEventListener('click', (e) => {
    const lot = (e.target as Element).closest<HTMLButtonElement>('.lot');
    if (lot) light(lot);
  });
  const talk = setInterval(() => {
    if (lots.every((l) => l.classList.contains('on'))) return;
    teaser = (teaser + 1) % TEASERS.length;
    line.textContent = TEASERS[teaser];
  }, 2800);
  line.textContent = TEASERS[0];

  function leave() {
    if (gone) return;
    gone = true;
    clearInterval(talk);
    clearTimeout(late);
    document.documentElement.classList.remove('booting');
    root.classList.add('leave');
    root.inert = true;
    setTimeout(() => root.remove(), still ? 0 : 900);
  }
  const skip = root.querySelector<HTMLButtonElement>('#boot-skip')!;
  skip.addEventListener('click', leave);
  const late = setTimeout(() => (skip.hidden = false), PATIENCE);

  return {
    /** How much has arrived, 0..1. It never goes back. */
    progress(part: number) {
      const p = Math.max(Number(bar.getAttribute('aria-valuenow')), Math.round(Math.min(1, part) * 100));
      root.style.setProperty('--p', String(p / 100));
      bar.setAttribute('aria-valuenow', String(p));
      count.textContent = `${p}%`;
      // The city keeps lighting up by itself for anyone who only watches.
      lots.forEach((l, i) => p >= ((i + 1) / lots.length) * 96 && light(l));
    },
    done() {
      setTimeout(leave, Math.max(0, LEAST - (performance.now() - began)));
    },
  };
}
