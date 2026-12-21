# بلان توحيد المحتوى والـ Docs والـ HUB

**الهدف:** كل حاجة بتوصف اللعبة تقول نفس الكلام اللي اللعبة بتعمله دلوقتي:
- الـ README
- مرجع الـ HUB
- الـ Docs جوه اللعبة
- ملفات التصميم
- التعليقات في الكود

وده على أساس **9 شابترات + Free Play**، والمحررات الأربعة، وطلبات السكان.

**العلاقة بالبلان التاني:** البلان ده منفصل عن [review-fixes-plan.md](/D:/Nour%20Eldeen/Study/Self%20Study/Projects/Reboot/docs/plans/review-fixes-plan.md) اللي Gemini Helium شغال عليه.
- **ملفات مشتركة مع Gemini:** الحاجات اللي بتتكتب في نفس ملفات الكود بتاعته (`library.ts` و`missions.ts` و`Panels.tsx` و`ConceptCard.tsx` و`BuildingTerminal.tsx`) مش هتتلمس هنا. هي في المرحلتين 5 و7 من بلانه.
- **ملفات مش بيلمسها:** هنا بنشتغل في الـ README، والـ `ai-server/app/prompts/`، والـ docs، والتعليقات. Gemini مش بيلمس الحاجات دي، فمفيش تعارض.

**المصدر الوحيد للحقيقة:** الكود نفسه:
- `src/game/content/missions.ts`: الشابترات والأهداف.
- `src/script/` (الـ parser والـ interpreter): أوامر اللغة.
- `src/game/learningPath.ts`: السلم والمحررات.
- `src/game/content/workOrderCatalog.ts` و`workOrders.ts`: الطلبات.

أي حاجة هتتكتب، هتتنقل من هناك ومتتألفش.

---

## المرحلة 1: الـ README 🔴
أول حاجة المحكّمين بيقروها.

| المشكلة | التصليح |
|---|---|
| جدول **"11 chapters"** بالترتيب القديم | جدول **9 شابترات + Free Play** بالعناوين اللي في `missions.ts`: Wake up the Camp، وFix the Hauler، وRoutes Counters & Decisions، وSolve Camp Problems، وBuildings Functions & Logs، وSupply Network، وNever Stop، وRadio Tower، وOuter Valley. وجنب كل شابتر المفهوم بتاعه |
| مكتوب `try / error` | `try:` / `on error:` |
| مفيش كلام عن **السلم** (Cards ← Blocks ← Guided ← Code حسب السن والخبرة)، وده أقوى حاجة مبتكرة في اللعبة | فقرة قصيرة: كل لاعب بيبدأ على حسب سنه وخبرته، وبيطلع درجة لما يثبت إنه فاهم |
| مفيش كلام عن **طلبات السكان** ولا **برمجة المباني** | سطرين: كل شابتر بيخلص بطلب من حد في الكامب مربوط بمبنى، والمحاكاة هي اللي بتصحح |
| فقرة "Later chapters" بتذكر الحاجات بترتيب مختلف | تتظبط على الترتيب الحقيقي: Report/Logs في Ch5، والـ Errors في Ch7، والـ Encoding في Ch8، والـ Delegation في Ch9 |

**مش هنغيّر:** الصور، والتصميم بتاع الصفحة، وأي حاجة تانية في الـ README غير اللي في الجدول.

> ⚠️ الـ README واجهة المشروع في التحكيم. هبعتلك النص الجديد تشوفه قبل ما أحطه.

---

## المرحلة 2: مرجع الـ HUB (`ai-server/app/prompts/`) 🔴

الـ HUB بيكتب أي كود للاعب من `syntax.md`، فلازم الملف ده يبقى نفس اللغة بالظبط.

| المشكلة | التصليح |
|---|---|
| مفيش **أوامر نادية** | سطر Delegation: `nadia.explore("rail yard")` · `nadia.bring(...)` · `say nadia.found` · `when nadia returns:` |
| **أوامر المباني** ناقصة | كل أوامر المباني اللي الـ parser بيقبلها: `pump water` · `grow food` · `craft repair kit` · `craft supplies` · `route output to …`، وأوامر الكشاف. هنقراها من الكود، مش من الذاكرة |
| **Messages** (`send` و`when message`) موجودة ومفيش شابتر بيعلّمها | تتعلّم "Free Play / advanced"، ومتتقترحش غير لو اللاعب استخدمها |
| **Encoding** (Ch8) مش مذكور | سطر إن Ch8 لغز فك شفرة من غير كود، فالـ HUB يشرح الفكرة ومايكتبش كود |
| الـ sensors والأماكن | نتأكد إن كل sensor ومكان مكتوب موجود فعلاً في الـ interpreter، ونضيف الناقص (زي `rail yard` و`far valley` و`depot`) |

**كمان:**
- **مراجعة باقي الـ prompts** (`guard.md` و`mode_*.md` و`teaching_rules.md`): أي كلام عن شابتر أو مفهوم يكون ماشي مع الـ 9 شابترات.
- **تست جديد في `ai-server/tests/`:** كل keyword في `syntax.md` يكون موجود في قايمة كلمات بتتولّد من الـ parser. كده لو اللغة اتغيّرت والمرجع متغيّرش، التست يفشل.
- **التأكد:** `pytest` في `ai-server` لازم يعدّي كله.

---

## المرحلة 3: الـ HUB يعرف المحرر المفتوح 🟠

**بعد ما Gemini يخلّص المرحلة 2 بتاعته**، لأنها بتغيّر نفس الحتة.

- في `src/game/assistant/summarize.ts`، الـ HUB بيعرف المحرر (Cards أو Blocks أو Guided أو Code) في دروس العربية وأوامر نادية بس.
- بعد ما الطلبات وأهداف الـ logs وCart-2 يدخلوا السلم، نتأكد إن `open_editor` بيقول المحرر الصح في كل خطوة، عشان الـ HUB ميكلّمش طفل عن "سطور كود" وهو فاتح Blocks.
- **تست:** لكل نوع خطوة، الـ snapshot اللي بيروح للـ HUB فيه المحرر الصح.

---

## المرحلة 4: التعليقات في الكود 🟡

تعليقات بتقول "Chapter 10" و"Chapter 11" تتصلّح للرقم الصح، ومن غير أي تغيير في الكود نفسه:

| الملف | الصح |
|---|---|
| `src/game/learningPath.ts` (`ordersTask`) | Chapter 9 |
| `src/game/sim/world.ts` (Nadia's orders) | Chapter 9 |
| `src/game/store.ts` (orders editor) | Chapter 9 |
| `src/game/ui/terminals/OrdersTerminal.tsx` | Chapter 9 |
| `src/script/parser.ts` (delegation) | Chapter 9 |
| `src/game/ui/terminals/towerPresentation.ts` | Chapter 8 |
| `src/game/scene/effects/Overlays.tsx` (Scout) | Chapter 9 |

> لو Gemini بيعدّل في نفس الملف ساعتها، التعليق يستنى لحد ما يخلّص.

---

## المرحلة 5: ملفات التصميم القديمة في `docs/` 🟡

**الفكرة:** نحدّث الملفات اللي حد هيقراها أو هيشتغل منها، والباقي نعلّمه إنه تاريخ ومنضيعش وقت نعيد كتابته.

| الملف | آخر تعديل | الاقتراح |
|---|---|---|
| `docs/design/REBOOT_SCRIPT_SPEC.md` | 8 ديسمبر | **تحديث:** مرجع اللغة الرسمي، ولازم يبقى فيه أوامر نادية والمباني وكل المفاهيم بالشابترات الحالية، ونشيل كلمة "acts" |
| `docs/design/GAME_DESIGN_PLAN.md` | 10 ديسمبر | ملاحظة فوق: "التصميم الحالي في `docs/chapter-authoring.md` و`missions.ts`؛ الملف ده تاريخ" |
| `docs/production/NARRATIVE_AND_CONTENT.md` | 10 ديسمبر | نفس الملاحظة |
| `docs/tech/ARCHITECTURE.md` | 7 ديسمبر | **تحديث خفيف:** أماكن الفولدرات بعد تنظيم عمر (`ui/terminals` و`ui/editors` وغيرهم) |
| `docs/tech/ai-assistant/AI_PLAN.md` و`GAME_PLAN.md` | 8 و10 ديسمبر | ملاحظة "تاريخ"، والمرجع الحالي هو `docs/tech/ai-assistant/README.md` |
| `docs/production/TRAILER_SHOTLIST.md` | — | تصليح أرقام الشابترات بس |
| `START.md` | 6 ديسمبر | بيشاور على فولدر `REbuilt` اللي مش موجود. نصلّح المسار، أو نشيله لو مش مستخدم |

---

## المرحلة 6: اسم Ch8 والمحتوى اللي مش بيتعلّم 🟡

- عنوان Ch8 "Radio Tower (Encoding & Messages)"، والـ Messages مش بتتعلّم فيه.
  - **الاقتراح:** يبقى "Radio Tower (Encoding)" في العنوان والـ README والـ Chapter Select.
  - ⚠️ ده في `missions.ts`، فيستنى لحد ما Gemini يخلّص.
- صفحة Messages في المكتبة بتتفتح في Ch8.
  - **الاقتراح:** تتفتح في الـ Free Play بدل Ch8.
  - ده جزء من المرحلة 5 في بلان Gemini (جدول المفاهيم الواحد)، فهنسيبه هناك.

---

## تست يمنع المشكلة دي تتكرر

**تست في `tests/unit/`:** ممنوع أي نص يظهر للاعب يذكر شابتر رقمه أكبر من 9. هيدوّر في `missions.ts` و`library.ts` و`Panels.tsx` و`session.ts` والـ voice catalogs.

لو اتعمل إعادة ترقيم تاني، التست ده يمسكها.

---

## الترتيب ومين يعمل

| المرحلة | ممكن تبدأ إمتى | مين |
|---|---|---|
| 1 (الـ README) | دلوقتي، بعد ما تشوف النص | أنا |
| 2 (مرجع الـ HUB) | دلوقتي | أنا |
| 4 (التعليقات) | دلوقتي، للملفات اللي Gemini مش فيها | أنا |
| 5 (ملفات التصميم) | دلوقتي | أنا |
| 3 (المحرر في الـ HUB) | بعد المرحلة 2 بتاعة Gemini | أنا، أو Gemini في نفس شغله |
| 6 + التست | بعد ما Gemini يخلّص `missions.ts` و`library.ts` | أنا |

**التأكد:**
- `npm run typecheck` و`npx vitest run` و`pytest` في `ai-server`.
- نسأل الـ HUB (لو السيرفر شغال) سؤال في Ch9، ونشوف هيكتب أوامر نادية صح ولا لأ.
