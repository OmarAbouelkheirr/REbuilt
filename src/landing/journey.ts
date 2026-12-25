/** «رحلتي» the way the game shows it: the chapter route, the skills, the help used and the parent summary, for a sample player. */
const CHAPTERS = [
  'صحّي المخيم',
  'صلّح العربية',
  'الطرق والقرارات',
  'حل مشاكل المخيم',
  'المباني والدوال',
  'شبكة الإمداد',
  'ما تقفش أبدًا',
  'برج الراديو',
  'الوادي اللي بره',
];
const HERE = 5;
const GOALS = [6, 9];

type State = 'again' | 'once' | 'later';
const SKILLS: [string, number, State][] = [
  ['الترتيب', 2, 'again'],
  ['التكرار', 3, 'again'],
  ['المتغيرات', 3, 'once'],
  ['الشروط', 3, 'again'],
  ['كود المباني', 5, 'once'],
  ['الدوال', 5, 'later'],
  ['القوائم', 6, 'later'],
  ['الأخطاء', 7, 'later'],
  ['التشفير', 8, 'later'],
  ['التفويض', 9, 'later'],
];
const MARK: Record<State, string> = { again: '★', once: '●', later: '○' };

const HELP: [string, number, string][] = [
  ['من غير مساعدة', 5, 'green'],
  ['شرح مفهوم', 2, 'blue'],
  ['اسم أمر', 1, 'amber'],
];

export function mountJourney(root: HTMLElement) {
  const tasks = HELP.reduce((n, [, v]) => n + v, 0);
  const got = SKILLS.filter(([, , s]) => s !== 'later').length;
  let from = 0;
  const ring = HELP.map(([, n, tone]) => {
    const arc = `<circle class="${tone}" cx="60" cy="60" r="47" pathLength="${tasks}" stroke-dasharray="${n} ${tasks}" stroke-dashoffset="${-from}"/>`;
    from += n;
    return arc;
  }).join('');
  root.innerHTML = `
<div class="card route">
  <h4>وصلت لفين؟</h4>
  <ol style="--at:${(HERE - 1) / (CHAPTERS.length - 1)}">${CHAPTERS.map((name, i) => {
    const state = i + 1 < HERE ? 'done' : i + 1 === HERE ? 'here' : 'next';
    return `<li class="${state}"${state === 'here' ? ' aria-current="step"' : ''}><span>${i + 1}</span>${name}</li>`;
  }).join('')}</ol>
  <div class="goal"><b>فصل ${HERE}: ${CHAPTERS[HERE - 1]}</b><div class="meter"><i style="width:${(GOALS[0] / GOALS[1]) * 100}%"></i></div><span>${GOALS[0]} من ${GOALS[1]} أهداف</span></div>
</div>
<div class="card skills">
  <h4>إيه اللي اتعلمته وطبّقته؟</h4>
  <ul>${SKILLS.map(([name, ch, s]) => `<li class="${s}"><b>${name}</b><small><i aria-hidden="true">${MARK[s]}</i> فصل ${ch}</small></li>`).join('')}</ul>
  <p class="key"><span><i class="again">★</i> طبّقها تاني في فصل بعده</span><span><i class="once">●</i> اتعلمها في درسها</span><span><i>○</i> لسه</span></p>
</div>
<div class="card help">
  <h4>استعنت بمساعدة قد إيه؟</h4>
  <div class="donut"><svg viewBox="0 0 120 120" aria-hidden="true">${ring}</svg><p><b>${tasks}</b>مهام</p></div>
  <ul>${HELP.map(([name, n, tone]) => `<li><i class="${tone}"></i>${name}<b>${n}</b></li>`).join('')}</ul>
</div>
<div class="card parent">
  <h4>ملخّص لولي الأمر</h4>
  <dl>
    <div class="amber"><dt>فصول</dt><dd>${HERE - 1} من ${CHAPTERS.length}</dd></div>
    <div class="teal"><dt>مهارات بدليل</dt><dd>${got} من ${SKILLS.length}</dd></div>
    <div class="green"><dt>مهام مكتملة</dt><dd>${tasks}</dd></div>
    <div class="blue"><dt>طلبات سكان اتحلّت</dt><dd>2</dd></div>
  </dl>
  <p>كل رقم وراه دليل: الكود اللي كتبه، والمهمة اللي خلصت بيه.</p>
</div>`;
  new IntersectionObserver(
    ([e], me) => {
      if (!e.isIntersecting) return;
      root.classList.add('seen');
      me.disconnect();
    },
    { threshold: 0.2 },
  ).observe(root);
}
