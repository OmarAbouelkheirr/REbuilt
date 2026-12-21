# متابعة تنفيذ الـ Localization — المرحلة 1

## اللي اتعمل (المرحلة 1)

1. **نظام الترجمة (`src/game/i18n/`)**:
   - `types.ts` و`index.ts` للغتين فقط: `en` و`ar-EG`، والافتراضي دايماً `en` (مفيش كشف تلقائي للغة المتصفح، و`isValidLocale('ar') === false`).
   - قواميس `en` و`ar-EG` (`ui.ts` + `content.ts`) متسجّلين، وملفات الفصحى (`locales/ar.ts` و`locales/ar/*`) موجودة كملفات مصدر فقط من غير تسجيل أو استيراد.
   - قواميس `missions.ts` و`library.ts` اتسابت بره القواميس المسجّلة عشان أرقام الشباتر القديمة (11 شابتر مقابل 9 حالياً)؛ واتنقلت مفاتيح `codeExplainer.line.*` جوه `content.ts`.
   - دالة مساعدة `translateMessage` و`resolveI18nVars` لترجمة رسائل المحاكاة في الواجهة.

2. **الـ store و`GameApp` والملف الشخصي والمحاكاة**:
   - `src/game/store.ts`: `settings.locale` مع تحميل آمن للإعدادات القديمة ورفض أي لغة غير صالحة (بما فيها `ar`).
   - `src/game/GameApp.tsx`: تحديث `lang` وكلاس `is-rtl` على `<html>` في `ar-EG` فقط مع ثبات `dir="ltr"`، وبقاء `<html>` كما هو بالظبط في الإنجليزي، مع ترجمة شريط البناء وزر الإيقاف المؤقت.
   - `src/game/assistant/profile.ts`: ترجمة `castName`.
   - `src/game/sim/types.ts` و`src/game/sim/world.ts` و`src/game/events.ts`: المحاكاة بقت 100% مستقلة عن اللغة — بتحتفظ بالنص الإنجليزي زي ما هو وتبعت `key` و`vars` اختيارية للـ toasts والـ `DialogueLine`، و`Hud.tsx` (`Toasts` و`SpeechCard`) بتترجمهم وقت العرض مع الحفاظ على البحث الصوتي بالنص الإنجليزي (`voiceIdForText`).

3. **ملفات الواجهة الـ 11**:
   - `hud/FilmOverlay.tsx` (مع الحفاظ على `voiceIdForText` بالإنجليزي)
   - `hud/LogConsole.tsx`
   - `hud/Onboarding.tsx`
   - `panels/MiniGame.tsx` (تحديث شفرة الراديو `A=1…Z=26` لتطابق الكود الحالي)
   - `panels/RecipeStrip.tsx`
   - `panels/Replay.tsx`
   - `report/ReportPanel.tsx` (تحديث نص الألواح الشمسية `+25 kW by day` وحفظ `title` وDOM الإنجليزي)
   - `editors/Toolbox.tsx`
   - `terminals/buildingInfo.ts`
   - `editors/codeExplainer.ts`
   - `concepts/lessons.ts`

4. **الاختبارات**:
   - `tests/unit/i18n.test.ts` (تطابق المفاتيح والـ placeholders بين `en` و`ar-EG`، صيغ الجمع، الافتراضي إنجليزي، رفض `ar`، حفظ الإعدادات).
   - `tests/unit/i18n-english-lock.test.ts` (قفل النصوص الإنجليزية ضد `9e11cc5` في `codeExplainer` و`lessons` و`buildingInfo` و`world.ts` toasts، مع التأكد من تبديل اللغة ديناميكياً).

## اللي لسه ما اتعملش (المراحل الجاية)

- **المرحلة 2**: الشاشات الكبيرة (`Hud`, `Panels`, `TitleScreen` بدون الكريدتس, `Terminal`, `BuildingTerminal`, `OrdersTerminal`, `BuildingCard`, `WorldLabels`, `LearnedPopup`, `CardEditor`, `ConceptDiagram`, `ParentReportModal`, `AssistantPanel`) وبناء قواميس المهمات والمكتبة على الـ 9 شباتر الحاليين.
- **المرحلة 3**: الجديد (`Blocks`, `Guided`, `cartPrediction`, `ConceptCard`, طلبات السكان من `workOrderCatalog.ts`).
- **المرحلة 4**: `src/game/ui/styles/rtl.css` وخط Cairo المحلي.
- **المرحلة 5**: لغة ردود الـ HUB وتشغيل كليبات الصوت العربي، ثم إظهار زرار اختيار اللغة في الإعدادات.

## قرارات المرحلة 1

- **عدم تعديل أي CSS أو `game.html` أو الكريدتس**، وعدم إضافة `dir="ltr"` أو كلاس `num-ltr` في الـ JSX عشان الـ DOM يفضل مطابق 100% في الإنجليزي.
- **تعديل القاموس الإنجليزي ليتبع كودنا الحالي** (مثل `A=1…Z=26` في `MiniGame.tsx`، و`Paused · Click to Resume` في `GameApp.tsx`، و`+25 kW by day` في `ReportPanel.tsx`) وإعادة ترجمة المقابل المصري.
- **إضافة مفاتيح `*Key`** في `vars` الخاصة بـ `world.ts` (مثل `labelKey` و`resourceKey` و`professionKey`) عشان المحاكاة تفضل خالية تماماً من أي استيراد لـ `i18n`.

## مراجعة المرحلة 1

- اتقارن الـ HTML بتاع 886 لقطة من اللوحات (كل الشباتر، وبروفايل طفل ومبرمج) بين `9e11cc5` والكود الجديد: الإنجليزي متطابق كله، وتركيب الصفحة في العربي هو نفسه.
- المقارنة لقت نصوص إنجليزي اتغيرت في التقرير (زي `Vehicle Garage` بدل `Garage`). السبب إن قاموس `en` القديم كان بيغلب نص الكود. دلوقتي `t()` بتدي الأولوية للنص اللي في الكود.
- `tests/unit/i18n-source-sync.test.ts` بيقع لو نص في الكود اتغير والقاموس لأ، عشان الترجمة تتراجع.

## المرحلة 2A (محتوى الحملة والمكتبة فقط)

- **قواميس المهمات والمكتبة (`en` و`ar-EG`)**:
  - اتبنت `src/game/i18n/locales/en/missions.ts` و`src/game/i18n/locales/ar-EG/missions.ts` على الـ 9 فصول الحاليين (بما فيها كل `act`/`title`/`pitch`/`brief`/`intro`/`outro` والأهداف والـ `howTo` والتلميحات وأزرار الإجراءات والطلبات الجانبية والطلبات الإجبارية `request-*`، مع مفاتيح مبنية على `objective.id` مش رقم الفصل)، ومعاها توستات `session.ts` و`missions.ts` وافتراضيات `scriptVault.ts`.
  - اتبنت `src/game/i18n/locales/en/library.ts` و`src/game/i18n/locales/ar-EG/library.ts` لكل صفحات المكتبة (بما فيها صفحة التشفير `encoding` و`campPages` و`SECOND_EXAMPLES` و`BUILD_ON_EXAMPLES` وتصنيفات المكتبة)، واتحدثت `chapterPreset.1..9` و`free` في `content.ts` واتشالت المفاتيح القديمة (`logs`، `radio`، `explore`).
  - اتسجّلت `missions` و`library` في `en.ts` و`ar-EG.ts`، واتعمل `src/game/i18n/content.ts` بدوال مساعدة للبحث بـ `t(key, vars, ENGLISH_SOURCE)`.
- **توصيل أماكن العرض فقط (من غير كروم الواجهة)**:
  - `Hud.tsx` (`MissionTracker`، `GoalList`، `ChapterBriefCard`، `ChapterCompleteCard`، `IncomingRequestBanner` لهدف البناء)، و`ConceptCard.tsx` (عنوان وملخص الفصل عند الإتمام)، و`Panels.tsx` (`LibraryPanel`، `ManualPage`، `BuildOnDiff`، `ChapterSelectPanel`، و`ifStopped` في `BuildMenu`)، مع تمرير `key` في `missions.ts` و`session.ts` للـ `dialogue` والـ `toast` وإبقاء النص الإنجليزي الأصلي لـ `voiceIdForText` وملخصات HUB.
- **التحقق والاختبارات**:
  - اتوسّع `tests/unit/i18n-source-sync.test.ts` للتحقق من تطابق كل نص مصدر في المهمات والأهداف والطلبات والمكتبة و`campPages` و`CHAPTER_PRESETS` مع `en` و`ar-EG` بنفس الـ placeholders ومن غير مفاتيح يتيمة.
  - مقارنة الإنجليزي مع الأساس: `shots 886 886 different 0`، وتركيب العربي: `structure differs: 0` بدون أي نص محتوى إنجليزي متسرّب.

## مراجعة المرحلة 2A

- الإنجليزي متطابق في 886 لقطة، وتركيب الصفحة في العربي هو نفسه.
- `Scout` بقى "مستكشف"، عشان "كشّاف" هي ترجمة الـ Floodlight.
- `tests/unit/asset-publication.test.ts` بيقع أحياناً على ويندوز بـ `EPERM` وهو بيغيّر اسم ملف مؤقت. مالوش علاقة بالترجمة.

## المرحلة 2B (كروم الواجهة للشاشات الرئيسية)

- **الـ HUD وعلامات العالم**:
  - اتوصّل `Hud.tsx` (`TopBar`، `CrewChips`، `SkipTimeButton`، `MissionTracker`، `ChapterCompleteCard`، `ChapterBriefCard`، `IncomingRequestBanner`، `GoalList`، `Inspector`، `CommandBar`، `SpeechCard`)، و`LearnedPopup.tsx`، و`WorldLabels.tsx`، وكروم `HubVoiceButton.tsx` (من غير نصوص الكلام المنطوق) مع الحفاظ على `voiceIdForText` بالإنجليزي.
- **اللوحات والقائمة الرئيسية والمساعد**:
  - اتوصّل `TitleScreen.tsx` (القائمة الرئيسية وشاشة التحميل وتأكيد اللعبة الجديدة بس، والكريدتس فضلت إنجليزي زي ما هي واتشالت مفاتيح الكريدتس القديمة `title.credits*`/`title.teamRole`/`title.thirdParty` من القواميس).
  - اتوصّل `Panels.tsx` (`PanelFrame`، `BuildMenu`، `ProgramsPanel`، `LibraryPanel`، `ManualPage`، `BuildOnDiff`، `CodeBreakdown`، `Example`، `SettingsPanel`، `ChapterSelectPanel`، `PauseMenu`)، و`AssistantPanel.tsx`، و`AiTracePanel.tsx`.
- **الأفعال والأحداث والمشهد وحالات المحاكاة**:
  - اتوصّلت نصوص `actions.ts` و`events.ts` و`scene/effects/Overlays.tsx` و`scene/GameCanvas.tsx` و`assistant/assistantBridge.ts`.
  - اتضافت `translateSimText` ومساعدات المباني والموارد والوظائف في `src/game/i18n/content.ts` لترجمة حالات المحاكاة (`hero.status`، `settler.status`، أسباب البناء والنقل، `hero-blocked`، `b.codeStatus`) وقت العرض من غير ما نلمس إنجليزي المحاكاة.
  - اتحدثت القواميس (`en`/`ar-EG` لـ `ui.ts` و`content.ts`) لتطابق النصوص الإنجليزية الحالية (بما فيها أرقام الفصول الحالية ومواصفات المباني `BUILDING_DEFS.io`)، واتعدّل اقتباس زر الراديو في `mission.obj.decode-radio.hint.0` لـ «📻 فك شفرة الإشارة».
- **الاختبارات والتحقق**:
  - اتوسّع `tests/unit/i18n-source-sync.test.ts` ليشمل `CAST.role` و`RESOURCE_LABEL` و`BUILDING_DEFS.io.*` و`AGE_BAND_OPTIONS` و`EXPERIENCE_OPTIONS`، مع اختبار جديد يتأكد إن كل مفتاح ترجمة حرفي في `src/` موجود في `en` و`ar-EG`.
  - مقارنة الإنجليزي مع الأساس: `shots 886 886 different 0`، وتركيب العربي: `structure differs: 0` بدون أي تسريب إنجليزي غير المسموح (الكود والأسماء والكريدتس و`ConceptDiagram` الخاص بالمرحلة الموازية).

## مراجعة المرحلة 2B

- الإنجليزي متطابق في 886 لقطة، وتركيب الصفحة في العربي هو نفسه.
- زر الـ Shop في الشريط بقى "المتجر"، زي اسم الشاشة والتلميحات.
- "المضخوخة" بقت "المتاحة"، وزر Hush بقى "وقّف الصوت".
- الكريدتس زي ما هي على `main`. المترجم هو زرار القائمة بس.
- العربي لسه متجربش في متصفح حقيقي. ده في المرحلة 6.

## المرحلة 2C (المحررات وشاشات الكود والمفاهيم والطلبات) ومراجعتها

- اتترجمت الكروت والبلوكات والوضع الموجّه وشاشات الكود ورسايل الغلط وكروت المفاهيم وطلبات السكان. النصوص في `locales/*/editors.ts`، وترجمة رسايل الغلط في `src/game/ui/editors/scriptErrorI18n.ts`.
- كلمات REBOOT Script وأسماء الأماكن في الكود فضلت إنجليزي عن قصد. البلوكات جنبها الكلمة الإنجليزي بين قوسين.
- الإنجليزي متطابق في 886 لقطة، وتركيب الصفحة في العربي هو نفسه، والاختبارات 420 من 420.
- IN/OUT في كروت المباني بقوا "بياخد/بيطلّع" بدل "داخل/خارج".
- مفاتيح قديمة اتستبدلت ولسه في `ui.ts` و`content.ts`: `orders.tip.*` و`bterm.lesson.workshop.goal` و`codingLesson.func-*.problem` و`bterm.lamp.step*`. تتشال في التنضيف الأخير.

## المرحلة 4 (شكل النص العربي وخط Cairo المحلي)

- **خط Cairo محلي (Offline)**:
  - اتضاف ملف الخط المتغيّر `src/game/ui/fonts/cairo-arabic.woff2` (مجموعة حروف العربي فقط من `@fontsource-variable/cairo` بترخيص SIL OFL 1.1) ومعاه `src/game/ui/fonts/CAIRO_LICENSE.txt`، من غير أي dependency جديدة في `package.json` ومن غير أي طلبات شبكة وقت التشغيل.
  - الـ `@font-face` بيستخدم `unicode-range` للحروف العربية بس عشان الإنجليزي واللاتيني يفضلوا على `Nunito` و`Fredoka` من غير ما يتحمّل `Cairo` أصلاً في الإنجليزي.
- **ملف `src/game/ui/styles/rtl.css`**:
  - كل الـ rules محصورة تحت `html.is-rtl` (ما عدا `@font-face`) ومتستورد مرة واحدة بعد `game.css` في `src/game/GameApp.tsx` من غير أي تعديل على ملفات الـ CSS القديمة أو الـ DOM الإنجليزي.
  - أماكن اللوحات والأزرار والـ HUD فضلت زي الإنجليزي بالظبط (من غير mirroring، والصفحة فضلت `dir="ltr"`). النصوص العربية بس هي اللي بتتقري من اليمين للشمال مع `unicode-bidi: isolate` وعزل كامل لكود REBOOT Script (`CodeMirror` و`code`/`pre`/`kbd` و`.code-peek` و`.tbx-chip` والوضع الموجّه) عشان يفضل LTR وبخط mono.
  - اتشال `letter-spacing` و`text-transform: uppercase` عن كل النصوص العربية (بما فيها وضع القراءة السهلة `html.is-rtl.easy-read` وبلوكات Blockly وكروت المفاهيم) عشان الحروف المتصلة ما تتفكّش.
- **المراجعة البصرية في متصفح حقيقي (Playwright على 1366×768 و1920×1080)**:
  - اتصوّرت الشاشات الرئيسية بالإنجليزي (قبل وبعد) وبالعربي (القائمة الرئيسية، شاشة التحميل، الـ HUD والأهداف والتوست وعلامات العالم، بانر طلب السكان، المتجر وشّه وضهره، الإعدادات، الإيقاف المؤقت، اختيار الفصول، المكتبة، مخزن الأكواد، تيرمنال العربة في الكروت والبلوكات وBlockly والكود، أوامر نادية، تيرمنال المبنى، كارت المفهوم، حالة عدم اتصال HUB، الـ Inspector للسكان والمباني، وتقرير المخيم).
  - اتصلحت مشاكل ترتيب النص في شاشة التحميل، وخطوات الأهداف القادمة، وإعدادات HUB وملف اللاعب، وكروت المتجر المقلوبة، ورسايل التدريب في أوامر نادية وتيرمنال الورشة، ورسالة عدم اتصال HUB، وoverflow بسيط (8px) في كبسولة `HUB مش متصل` — فوصلت كل الشاشات لصفر overflow خاص بالعربي، وبقي الإنجليزي متطابقاً قبل وبعد.
- **الاختبارات**:
  - اتضاف `tests/unit/i18n-rtl-css.test.ts` عشان يتأكد إن خط `cairo-arabic.woff2` والترخيص موجودين، وإن كل `url()` في `rtl.css` محلي وموجود، وإن كل selector في `rtl.css` (حتى جوه `@media`) محصور تحت `html.is-rtl`، وإن `rtl.css` مستورد مرة واحدة بعد `game.css`.

## مراجعة المرحلة 4

المراجعة كانت على اللعبة نفسها في المتصفح، بالعربي والإنجليزي.

- `src/game/i18n/bidi.ts`: بيحط علامات اتجاه مخفية في الجمل العربي، عشان `haul()` و`+25 kW` و`"repeat 4 times:"` يظهروا بترتيبهم الصح.
- `rtl.css`: كل نص بيحدد اتجاهه لوحده، والصفوف فضلت بترتيب الإنجليزي (الأيقونة والزرار ما بيتنقلوش).
- خط Cairo بقى بنفس ارتفاع Nunito، عشان اللوحات ما تطولش في العربي.
- كلام السكان في الفقاعات بيتبع لغة الواجهة (`world.voiceContext.locale`).
- حالة كود المباني في شاشة الأكواد بقت مترجمة.
- اتصلح خطأ TypeScript في `content.ts` كان بيوقع `npm run build`. الفحص الصح هو `npx tsc -b`، لأن `tsc --noEmit -p .` ما بيفحصش حاجة في المشروع ده.

## المرحلة 5 (جزء منها بس)

- اتضاف اختيار اللغة في أول شاشة الإعدادات: English أو العربية (المصرية). الافتراضي إنجليزي.
- متأجل: رد الـ HUB بلغة الواجهة، والصوت العربي. في العربي الصوت لسه إنجليزي.
- المرحلة 6 (لعب الفصول كاملة بالعربي) متعملتش.
