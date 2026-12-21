# Arabic programming mode

Goal: a child who reads no English can write, read, run and fix REBOOT Script fully in Arabic.
When the interface is Arabic, Settings shows one more row: the programming language, Arabic or English.

## Rules that must hold

1. **English stays the stored language.** Programs, saves, grading, HUB, the vault and the parent report keep
   English REBOOT Script. Arabic is a view and an input method over it, through one pure translator.
   Never store Arabic keywords in `source`, `codeSource`, `ordersSource`, drafts or the vault.
2. **English is untouched.** English UI, and Arabic UI with English code, look and behave exactly as before.
3. **No lost code.** Switching the setting, reopening an editor or saving never changes what a program does.
   A line the learner did not edit keeps its exact original English text (spacing, synonyms, comments).
   Words the translator does not know pass through unchanged in both directions.
4. **Same line numbers.** Line N in Arabic is line N in English. Execution arrows, errors and hints rely on it.
5. **No Latin letters** in Arabic code, except names the player typed in Latin.
6. Panels, buttons and toolbars keep their places. Only the code itself runs right to left.

## Setting

`codeLanguage: 'en' | 'ar'` in the settings store, default `'en'`. The effective value is `'ar'` only when the
locale is `ar-EG`. The row sits right under the language row and is not rendered in English.
Label: «لغة البرمجة». Options: «عربي» and «English (إنجليزي)». It applies live, without a reload.

## Vocabulary (canonical form first, then other accepted forms)

| English | Arabic shown | Also accepted |
|---|---|---|
| `go to X` | `روح X` | روح إلى، روح لـ، اذهب إلى، اتحرك إلى |
| `pick up materials` | `شيل مواد` | خد، حمّل، اجمع |
| `pick up 4 materials` | `شيل 4 مواد` | |
| `pick up food` | `شيل أكل` | طعام |
| `drop all` | `نزّل الكل` | نزّل كله، فرّغ الكل |
| `drop 2 materials` | `نزّل 2 مواد` | |
| `wait 2 seconds` | `استنى 2 ثانية` | انتظر |
| `say X` | `قول X` | اكتب، اعرض |
| `send "X"` | `ابعت "X"` | أرسل |
| `craft repair kit` | `اصنع طقم تصليح` | صنّع |
| `grow` / `pump` / `produce` / `make` | `ازرع` / `ضخ` / `أنتج` / `اعمل` | |
| `route output to X` | `ودّي الإنتاج إلى X` | وجّه الإنتاج إلى |
| `turn on` / `turn off` | `شغّل` / `اطفي` | نوّر / اقفل |
| `explore next` | `استكشف المكان الجاي` | استكشف |
| `repeat 3 times:` | `كرّر 3 مرات:` | مرة |
| `repeat forever:` | `كرّر على طول:` | للأبد، دايماً |
| `while C:` | `طول ما C:` | طالما |
| `if C:` | `لو C:` | إذا |
| `else if C:` | `غير كده لو C:` | وإلا لو، وإلا إذا |
| `else:` | `غير كده:` | وإلا |
| `set x to V` | `خلّي x يبقى V` or `خلّي x تبقى V` | تساوي، يساوي، = |
| `stop` | `اقف` | وقّف، توقف |
| `function f(a, b):` | `دالة f(a، b):` | |
| `return V` | `رجّع V` | |
| `for each x in L:` | `لكل x في L:` | |
| `try:` | `جرّب:` | حاول |
| `on error:` | `لو حصلت مشكلة:` | عند الخطأ |
| `when message "X":` | `لما توصل رسالة "X":` | عند وصول رسالة |
| `when nadia returns:` | `لما نادية ترجع:` | |
| `nadia.explore("X")` | `نادية.استكشفي("X")` | |
| `nadia.bring("X")` | `نادية.هاتي("X")` | |
| `nadia.found` | `نادية.لقت_إيه` | |
| `X is full` / `X is not full` | `X مليان` / `X مش مليان` | مليانة |
| `X is empty` / `X is not empty` | `X فاضي` / `X مش فاضي` | فاضية |
| `and` / `or` / `not` | `وكمان` / `أو` / `مش` | و |
| `cargo` | `الحمولة` | حمولة |
| `materials in X` | `المواد في X` | مواد في |
| `materials` as a value | `المواد` | |
| `battery_percent` | `نسبة البطارية` | |
| `is_night` / `is_day` | `الدنيا ليل` / `الدنيا نهار` | |
| `not is_night` | `الدنيا مش ليل` | |
| `is greater than` / `is less than` | `أكبر من` / `أقل من` | أصغر من |
| `x is 3` | `x هو 3` | |
| `true` / `false` | `صح` / `غلط` | |

Grammar details, because wrong agreement reads like a machine translation:
- Count words: 3 to 10 take the plural (`3 مرات`, `5 ثواني`); every other number takes the singular
  (`2 ثانية`, `20 مرة`). A variable count takes the plural. Both are always accepted.
- `مليان/فاضي` agree with the place: كومة، ورشة، مزرعة، مضخة، حمولة are feminine. Both are accepted.
- `يبقى/تبقى` agree with a known name; an unknown name takes `تبقى` when it ends in ة or ات. Both are accepted.
- `لو حصلت مشكلة:` must be recognised before `لو`.

### Places

Use the terms the interface already uses. With a definite article, except where a number or `site` follows.

`hub`, `central hub` المركز، المركز الرئيسي · `warehouse` المخزن · `warehouse 2` مخزن 2 · `workshop` الورشة ·
`generator` المولّد · `shelter` المأوى · `water pump` مضخة المياه · `hydro farm` المزرعة المائية · solar الألواح الشمسية ·
battery bank بنك البطاريات · radio tower: the interface term · floodlight الكشّاف · `garage` الجراج ·
`scrap pile` كومة الخردة · `east/north/south/west scrap pile` كومة الخردة الشرقية/الشمالية/الجنوبية/الغربية ·
`roadside scrap` خردة الطريق · `ridge scrap` خردة التل · `scraps` أقرب خردة · `building site` موقع البناء ·
`supply cache`, `food cache` مخزن الأكل المدفون (two distinct forms) · `X site` موقع X · `rail yard` ساحة القطر ·
`depot` المستودع القديم · `convoy` القافلة · `far valley` الوادي البعيد.

Read the real names from the world and the building definitions; this list is not complete. Each English name has
exactly one Arabic display form and no two names share one. Player-given names stay as typed.

### Names used by the lessons

`trips` المشاوير · `done` الخلصان · `pile` كومة · `piles` الأكوام · `site` موقع · `sites` المواقع ·
`source` من_فين · `dest` على_فين · `target` الهدف · `bring_scrap` هات_الخردة · `haul` انقل · `pick_dest` اختار_المكان.
Collect every other name used in shipped code and give it a natural name the same way. Compound names use `_`.
Names the player types in Arabic are stored as typed, so the lexer and every identifier pattern must accept them.

### Text in quotes

`say` and `send` text stays as typed. The shipped messages ("Trip done!", "need food", "Kit ready" and the rest) and
place names inside quotes go through a fixed two-way table, so a child sees Arabic and grading still sees English.
Translate a place in quotes only where a place is expected or when it matches a known name exactly.
Text shown in the world by `say` uses the same table when Arabic code is on.

### Typing forgiveness

Ignore tashkeel and tatweel; treat أ إ آ ا as one letter, ى and ي as one, ة and ه as one. Accept the place names with or
without ال. Accept `،` and `,`, `؛` is an error, Arabic-Indic digits, `«»` and curly quotes, and the Arabic
percent and decimal signs. Show Western digits, `،` between items and straight quotes.
Accept English commands typed in Arabic mode as well.

## Right to left

- The editor content, gutters and indentation run from the right. Arrow keys, selection, Home/End, auto-indent after
  `:` and Tab must feel right. Use CodeMirror's own direction and bidi isolate support, not visual tricks.
- Isolate every Latin name, number expression and string so punctuation stays with its owner.
  `كرّر 3 مرات:` ends with the colon on the left; `انقل(كومة، على_فين)` keeps both brackets around the arguments.
- `<` and `>` mirror with the text, so the comparison reads right to left with the same meaning.
- Never insert invisible control characters into the document or into copied text.

## Errors

Errors are computed on the English source and shown in Arabic at the right Arabic columns. Quoted code inside the
message, and the quick fix, are Arabic too. A misspelled Arabic word gets an Arabic suggestion ("تقصد «شيل»؟").
