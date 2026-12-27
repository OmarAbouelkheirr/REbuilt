import type { Beat } from './beats';
import { SAY_SHORT } from './sayShort';

/** The short talk: presentation.html?short. The full one stays as it is without it. */
export const SHORT =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('short');

/**
 * The slides the short talk keeps, by title and in order: extra seconds beside the spoken words, and
 * what has to change once the slides around it are gone. The words are in docs/plans/presentation-script-short.md.
 */
const KEEP: Array<[title: string, pause?: number, patch?: Partial<Beat>]> = [
  ['ده عمرو', 2],
  ['عمرو والجاكيت'],
  ['عمرو والمحفظة'],
  ['عمرو والشاي'],
  ['كورس البرمجة'],
  ['نسخ ولصق'],
  ['ده الشاي بتاعك'],
  ['محتاجين حاجة تانية'],
  ['الدخول', 11],
  ['مدينة بتبنيها بالبرمجة'],
  ['والمدينة بتكبر', 5],
  ['الوضع دلوقتي', 6],
  ['المشكلة', 12],
  ['المطلوب'],
  ['يسأل HUB', 9],
  ['شايف اللي إنت شايفه'],
  ['درجة درجة'],
  ['عمرو اللي صلّحها', 7],
  ['كروت'],
  ['بلوكات والكود جنبها'],
  ['اللغة مش عائق'],
  ['اللغة مش عائق: إنجليزي', 5],
  ['كود كامل'],
  ['خريطة الفصول'],
  ['من معسكر لمدينة', 5],
  ['كل حاجة مربوطة', 7],
  ['وليهم طلبات'],
  ['يعرف منين إنه اتعلّم؟', 4],
  ['اعتمدت على المساعدة قد إيه؟', 3, { pin: 'شاشة «رحلتي»' }],
  ['ولو اللاعب طفل'],
  ['بيسمعك', 5],
  ['شايف كل حاجة'],
  ['فاهم إنت عايز إيه'],
  ['عارف يساعد قد إيه'],
  ['بيوريك، مش بس بيقولك'],
  ['بيراجع نفسه'],
  ['الـAI System من جوه', 5],
  ['إزاي بيعرف مستواك؟'],
  ['تعالوا نجرّب', 25],
  ['HUB بالأرقام', 5],
  ['الأمان والحدود', 5],
  ['موديل صغير بتاعنا'],
  ['اتعلّم إزاي؟'],
  ['قصاد Gemini'],
  ['نفس صفحة الكورس'],
  ['واللي جاي'],
  ['ماكانتش صعبة', 5],
  ['شكرًا', 3],
];

/**
 * Cuts the full talk down to the slides above. The slides about each part of the system move behind the
 * last one, for the questions.
 */
export function shorten(
  all: Beat[],
  parts: string[],
  backup: string,
  spoken: (l: string[]) => number,
): Beat[] {
  const talk = KEEP.map(([title, pause = 3, patch]): Beat => {
    const beat = all.find((b) => b.title === title);
    if (!beat) throw new Error(`Short talk: no slide called "${title}"`);
    const key = `${parts.indexOf(beat.part) + 1}/${title}`;
    const notes = SAY_SHORT[key];
    if (!notes) throw new Error(`Short talk: no words for "${key}"`);
    return { ...beat, ...patch, notes, seconds: Math.round(spoken(notes) / 2) + pause };
  });
  const system = all
    .filter((b) => b.scene === 'arch' && b.step > 0)
    .map((b): Beat => ({ ...b, part: backup, branch: undefined, seconds: 0 }));
  return [...talk, ...system, ...all.filter((b) => b.part === backup)];
}
