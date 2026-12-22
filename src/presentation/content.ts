/** Every word on screen that is not part of a drawing, and the data behind the marks on the map. */

export interface ChapterPin {
  n: number;
  x: number;
  z: number;
  title: string;
  concept: string;
  extra: string;
}

export const CHAPTER_PINS: ChapterPin[] = [
  {
    n: 1,
    x: 27,
    z: -17,
    title: 'صحّي المعسكر',
    concept: 'binary · logic gates',
    extra: 'ألغاز تشغيل المركز والمولد',
  },
  { n: 2, x: -46, z: 12, title: 'صلّح العربية', concept: 'sequence', extra: 'عربية مش بتقف' },
  {
    n: 3,
    x: -13,
    z: 1,
    title: 'الطرق والقرارات',
    concept: 'loop · variable · if',
    extra: 'العربية وعمود النور',
  },
  { n: 4, x: 14, z: 36, title: 'مشاكل المعسكر', concept: 'if في المباني', extra: 'برمجة المباني نفسها' },
  {
    n: 5,
    x: -27,
    z: 32,
    title: 'المباني والـfunctions',
    concept: 'function · parameter · return',
    extra: 'سجلات، وتوقّع قبل التشغيل',
  },
  { n: 6, x: 40, z: 13, title: 'شبكة الإمداد', concept: 'list · for each', extra: 'عربية واحدة لكذا مكان' },
  { n: 7, x: 48, z: 36, title: 'ماتقفش', concept: 'try / on error', extra: 'خطة بديلة لو حصلت مشكلة' },
  { n: 8, x: -22, z: -16, title: 'برج الراديو', concept: 'encoding', extra: 'فك إشارة بالليل' },
  {
    n: 9,
    x: -60,
    z: -30,
    title: 'الوادي البعيد',
    concept: 'delegation · events',
    extra: 'أوامر لناديا وهي بتستكشف',
  },
];

export const ONE_TRIP = `go to scrap pile
pick up materials
go to hub
drop all`;

export const LONG_WAY = Array.from({ length: 4 }, () => ONE_TRIP).join('\n');

export const LOOP = `repeat 4 times:
    go to scrap pile
    pick up materials
    go to hub
    drop all`;

export const WHILE = `while hub is not full:
    go to scrap pile
    pick up materials
    go to hub
    drop all`;

export const FUNCTION = `function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

haul("scrap pile", "hub")
haul("north scrap pile", "warehouse")`;

export const IF_CART = `go to hub
if hub is full:
    go to warehouse
drop all`;

/** The same rule as one full trip, so the cart on stage really makes the choice. */
export const IF_CART_TRIP = `go to scrap pile
pick up materials
if hub is full:
    go to warehouse
else:
    go to hub
drop all`;

export const IF_LAMP = `if is_night:
    turn on
else:
    turn off`;

export const AMBIENT = `repeat forever:
    go to scrap pile
    pick up materials
    go to hub
    drop all
    wait 2 seconds`;

/**
 * HUB's lines in the scripted version of the demo. They follow the server's hint ladder, but they are
 * drafts: replace them with replies recorded from the real HUB before the final.
 */
export const HUB_REPLIES = {
  ask: 'العربية وقفت ليه؟ اديني الحل.',
  kid: 'العربية عملت 3 رحلات وخلصت أوامرها. المركز وصله 12، وهو محتاج 16. فاضل كام؟',
  adult: 'الـloop خلصت بعد 3 لفات، يعني 12 من 16. راجع عدد اللفات قصاد الحمولة: 4 في الرحلة.',
  proactive: 'شغّلت نفس الكود مرتين ووقف عند نفس الرقم. تحب نبص على السطر ده سوا؟',
};

export const AI_DEFINITION =
  'الـparameter هو متغير يُعرَّف في توقيع الدالة، ويستقبل قيمة الـargument الممرَّرة وقت الاستدعاء، ويكون نطاقه محليًا داخل جسم الدالة...';

export const AI_CODE = `def greet(name):
    return f"Hello {name}"

print(greet("Sara"))`;
