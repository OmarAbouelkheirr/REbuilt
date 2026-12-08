# بلان اللعبة (TypeScript / React)

> البلان المقابل: [AI_PLAN.md](AI_PLAN.md). الأرقام نفس الأرقام: `GAME-N` بيتعمل مع `AI-N`.
> النظرة العامة والقرارات والعقد المشترك في [README.md](README.md).

## دور اللعبة

اللعبة هي اللي **عندها الداتا**: بتنفذ الـ tools اللي السيرفر بيطلبها على حالة اللعبة الحقيقية، وبتعرض الشات والشخصية. ولو سيرفر الـ AI مش شغال، كل حاجة في اللعبة تفضل شغالة عادي.

## الحاجات الموجودة اللي هنبني عليها

| الموجود | فين | هنستخدمه في |
|---|---|---|
| المهام والـ objectives والتلميحات (`hints`) | `src/game/content/missions.ts` | `get_current_objective` و`get_objective_hints` |
| `director.view(world)` → `hints` و`hasMoreHints` | `missions.ts` (`DirectorView`) | التلميحات المفتوحة لحد دلوقتي |
| `director.requestHint()` | `missions.ts:1026` | زرار "وضّح أكتر" (نفس اللي الـ HUD بيعمله في `Hud.tsx:371`) |
| صفحات المكتبة + صفحات الـ Camp (`allPages()`) + `pageOpen(world, id)` | `src/game/content/library.ts` | فهرس المكتبة في `get_player_progress` و`get_library_entry` (المفتوحة بس) |
| `analyzeProgram()` → `Diagnostic[]` (`severity`، و`line` من 1، و`from`/`to` من 0) | `src/script/index.ts` و`src/script/ast.ts` | `get_code_diagnostics` |
| `RuntimeStatus` (`ready/running/waiting/done/error`) و`error {line, message}` و`HistoryEntry` (آخر 200 خطوة) | `src/script/interpreter.ts` | `get_runtime_trace` |
| `terminalMachineId` و`terminalBuildingId` | `src/game/store.ts` | `get_player_code` (البرنامج المفتوح) |
| `cameraFocus {x, z, ts}` و`panel` و`libraryEntry` و`HighlightId` (`build/library/code/goal`) | `store.ts` و`missions.ts` و`coach.ts` | أوامر الإشارة (مرحلة 3) |
| `TEXT_LESSONS` (دروس الكود بالـ objective id: `watch` و`fix` و`why`) | `src/game/ui/lessons.ts` | `context.in_code_lesson` و`lesson` في `get_current_objective` |
| `world.dialogue` + `say()` (السطر بيتمسح بعد ما يتعرض) | `src/game/sim/world.ts:93` و`:453` و`:2165` | سجل حوار الميشن (جديد في GAME-1) |
| الحلول المرجعية لدروس الكود | `tests/unit/game-campaign.test.ts` | الـ evals بس (مش وقت اللعب) |
| الشخصيات | `src/game/content/cast.ts` | شخصية المساعد + اسم البطل |
| `saveGame()` / `loadGame()` | `src/game/session.ts` | حفظ الـ profile |

## هيكل الملفات الجديدة

```
src/game/assistant/
├── assistantBridge.ts      # WebSocket client: اتصال، وreconnect، وتوجيه الرسائل
├── toolHandlers.ts         # handler لكل tool في shared/assistant-tools.json
├── summarize.ts            # تحويل world/runtime لملخصات صغيرة
└── profile.ts              # الـ profile + castName() (مرحلة 2)
src/game/ui/
├── AssistantPanel.tsx      # الشات + بورتريه الشخصية
└── Onboarding.tsx          # أسئلة التعارف (مرحلة 2)
```

---

## GAME-1 — الأساس: (أ) قراءة بس 🚀 MVP

**المقابل:** `AI-1` (السيرفر والـ agent).

### المهام
1. **`assistantBridge.ts`**: اتصال WebSocket بالسيرفر المحلي، و`hello`، وreconnect، وتوجيه `tool_request` للـ handlers، واستقبال الـ stream. ولما يوصل `assistant_reset`، يمسح نص الرد الحالي من الشات ويستنى النسخة الجديدة.
   - للتجربة من غير مفتاح API: `ASSISTANT_MODEL=fake` في السيرفر بيطلب `get_current_objective` ويرد بالـ objective. ده ينفع للـ E2E.
2. **`toolHandlers.ts`**: handler لكل tool قراءة في `shared/assistant-tools.json`:

| Tool | بيقرأ من |
|---|---|
| `get_current_objective` | `director.view(world)` + سجل حوار الميشن + `TEXT_LESSONS[objective.id]` |
| `get_objective_hints` | `view.hints` + `view.hasMoreHints` |
| `get_player_code` | world programs + `terminalMachineId` / `terminalBuildingId` |
| `get_code_diagnostics` | `analyzeProgram(source)` |
| `get_runtime_trace` | حالة الـ interpreter + آخر N من الـ history |
| `get_world_summary` | `GameWorld` (عبر `summarize.ts`) |
| `get_player_progress` | director + session + `allPages()` / `pageOpen` (id + title للمفتوحة بس) |
| `get_library_entry` | `allPages()` + `pageOpen` (لو الصفحة مقفولة: error) |

3. **`context` مع كل `user_message`** (عبر `summarize.ts`): نص الـ objective، والتلميحات المفتوحة، و`hasMoreHints`، وأخطاء الكود المفتوح، و`in_code_lesson` (لو الـ objective الحالي في `TEXT_LESSONS`). صغير، عشان الموديل ما يحتاجش tool calls للأساسيات.
4. **`AssistantPanel.tsx`**:
   - زرار ثابت في الـ HUD + اختصار كيبورد (مثلاً `?`).
   - بورتريه الشخصية من `cast.ts`.
   - عرض الرد وهو بيتكتب (streaming).
   - أزرار سريعة: "أعمل إيه دلوقتي؟" (`intent: what_now`)، و"وضّح أكتر" (`explain_more`، وبينادي `director.requestHint()` قبل ما يبعت)، و"اشرحلي الكونسبت" (`explain_concept`).
   - دعم RTL للعربي، والكود جوه الرسائل يفضل LTR.
5. **لما السيرفر مش شغال**: الزرار disabled ومعاه رسالة واضحة، ومفيش errors في الكونسول بتعطل اللعبة.
6. **حماية**: الـ handlers ما ترجعش أبداً صفحات مقفولة أو تلميحات لسه ما اتفتحتش. (`LESSON_PROGRAMS` مش حل، ده الكود المكسور اللي الدرس بيبدأ بيه، فعادي يرجع في `get_player_code`.)
7. **Snapshots للـ evals** (dev بس): زرار أو أمر في الـ dev build يسجل نتايج كل الـ tools + الـ `context` في ملف JSON. الـ evals في `AI-1` بتستخدم الملفات دي كلعبة وهمية. ما يظهرش في الـ production build.
8. **Reconnect**: الـ `session_id` يفضل ثابت طول الجلسة، فلو الاتصال قطع ورجع المحادثة بتكمل على السيرفر.
9. **سجل حوار الميشن**: دلوقتي كل سطر حوار بيتمسح بعد ما يتعرض، فاللاعب اللي عمل skip أو نسي مالوش طريقة يرجع. الحل:
   - `say()` تضيف السطور كمان لسجل (`speaker` + `text`)، والسجل يتصفّر لما ميشن جديدة تبدأ، ويحتفظ بآخر 20 سطر.
   - السجل يتحفظ مع الـ save، عشان بعد `loadGame()` المساعد يفضل عارف الميشن قالت إيه.
   - **اختياري (من غير المساعد):** زرار "اعرض الحوار تاني" في لوحة الهدف بيقرأ من نفس السجل. ده بيفيد اللاعب حتى لو سيرفر الـ AI مقفول. يتقرر وقت التنفيذ.

### الاختبارات
- Unit (vitest): كل tool في `assistant-tools.json` ليها handler، وكل handler بيرجع الشكل اللي في الـ schema.
- Unit: `get_library_entry` بترفض الصفحات المقفولة.
- Unit: الـ `context` بيطابق شكل `TurnContext` في `ai-server/app/protocol.py`.
- Unit: سجل الحوار بيحتفظ بسطور الميشن الحالية بس (آخر 20)، وبيتصفّر مع ميشن جديدة، وبيرجع بعد save/load.
- E2E (Playwright): مع السيرفر بالموديل الوهمي، السؤال بيوصل، والـ tool بتتنفذ، والرد بيظهر. ومن غير السيرفر، اللعبة شغالة والزرار disabled.

### تبقى خلصانة لما
لاعب يفتح الشات في أي شابتر ويسأل، فالرد يوصل بناءً على حالته الحقيقية.

---

## GAME-2 — التعارف واسم البطل 🚀 MVP

**المقابل:** `AI-2` (تغيير الأسلوب حسب الـ profile).

### المهام
1. **`Onboarding.tsx`**: في أول لعبة جديدة (من `newGame()` في `session.ts`)، شخصية المساعد تعرّف نفسها وتسأل:

| السؤال | الإجابة |
|---|---|
| اسمك إيه؟ | نص، حد أقصى ~20 حرف |
| عندك كام سنة؟ | فئة: أقل من 10 / 10-13 / 14-17 / 18+ |
| خبرتك في البرمجة؟ | أول مرة / جربت Scratch أو بلوكات / بعرف لغة / مبرمج |

   - بشكل dialogue من نظام اللعبة بأزرار، **من غير LLM**، عشان يشتغل حتى لو سيرفر الـ AI مقفول.
   - كل سؤال فيه "تخطي".
   - **ليه فئة عمرية مش رقم؟** بتكفي لتغيير الأسلوب، وأخف كبيانات شخصية.
2. **الحفظ**: الـ profile بيتحفظ مع الـ save (`saveGame()` / `loadGame()`)، وبيتبعت في `hello`.
3. **تعديل من الإعدادات**: اللاعب يقدر يغير الإجابات بعدين.
4. **اسم اللاعب = اسم البطل**:
   - `castName(speaker)` في `profile.ts`: بترجع اسم اللاعب لو `speaker === 'hero'` وفيه اسم، وإلا `CAST[speaker].name`.
   - الأماكن اللي هتتحول للدالة: `Hud.tsx:397` و`Hud.tsx:782` (متحدث الحوار)، و`Hud.tsx:472` (عنوان "You" مكتوب مباشرة)، و`Hud.tsx:291`، و`Hud.tsx:501`.
   - لو اللاعب تخطى سؤال الاسم: يفضل "You".
   - مراجعة نصوص الحوار في `missions.ts`: لو فيه مكان مناسب ينادي البطل باسمه، نستخدم `{hero}` ويتبدل وقت العرض.
   - تنظيف الاسم من الرموز الغريبة عشان ما يبوظش الـ UI، مع دعم الحروف العربي.

### الاختبارات
- Unit: `castName` (اسم موجود / متخطي)، وتنظيف الاسم، وحفظ وتحميل الـ profile.
- E2E: لعبة جديدة → تعارف → الاسم يظهر في الحوار.

### تبقى خلصانة لما
لاعب جديد يعدي التعارف، واسمه يظهر كاسم البطل، والـ profile يوصل للسيرفر.

### 🚀 هنا بتطلع أول نسخة

---

## GAME-3 — (ب) تنفيذ أوامر الإشارة

**المقابل:** `AI-3` (tools الإشارة).

### المهام
Handlers جديدة، كلها بصرية ومش بتغير حالة اللعبة:

| Tool | التنفيذ |
|---|---|
| `highlight_code_line` | decoration جديدة في الـ CodeMirror editor تنوّر السطر لكام ثانية |
| `focus_camera` | `useGame.set({ cameraFocus: {x, z, ts} })`: الـ id بيتحول لمكان زي ما `actions.ts:22` بيعمل |
| `open_library_page` | `panel='library'` + `libraryEntry` (لو الصفحة مقفولة: error) |
| `point_at_hud` | نفس الـ coach marks اللي بتستخدم `HighlightId`، يعني 4 عناصر بس: `build` و`library` و`code` و`goal` |

- لو الـ editor مقفول، `highlight_code_line` يفتحه الأول أو يرجع error واضح للموديل.
- Unit: كل handler جديد + إن مفيش handler بيغير حالة الـ world.

---

## GAME-4 — ID ثابت للاعب + مسح الذاكرة

**المقابل:** `AI-4` (الذاكرة).

### المهام
1. `player_id` ثابت (UUID) بيتعمل مرة واحدة وبيتحفظ، وبيتبعت في `hello`.
2. زرار "امسح ذاكرة المساعد" في الإعدادات → رسالة `forget_me`.
3. توضيح بسيط في الإعدادات إن المساعد بيفتكر ملخص عن طريقة لعبه.

---

## GAME-5 — المراجع (Guard)

**المقابل:** `AI-5`.

**مفيش تعديلات في اللعبة.** لو المراجعة زودت وقت الرد بشكل ملحوظ، نضيف مؤشر "بيفكر..." في `AssistantPanel`.

---

## GAME-6 — أونلاين

**المقابل:** `AI-6` (الاستضافة والموجّه).

### المهام
1. عنوان السيرفر من الإعدادات أو الـ build config بدل localhost، وWSS.
2. هوية اللاعب أو تسجيل دخول، حسب قرار `AI-6`.
3. رسائل واضحة لما اللاعب يوصل لحد الأسئلة، أو لما الاتصال يقطع.
4. لو فيه سن أدنى أو موافقة ولي أمر مطلوبة قانونياً، تتضاف في التعارف.

---

## GAME-7 (اختيارية) — عرض اقتراح التعديل

**المقابل:** `AI-7` (tool اقتراح الـ diff).

### المهام
1. عرض الـ diff جوه الـ editor، وزرارين Apply / Reject.
2. اللعبة هي اللي بتقرر الـ tool متاحة ولا لأ: بعد ما الدرس يخلص بس، أو لكود شغال أصلاً.
3. قبل ما الـ diff يتعرض، يعدي من `analyzeProgram()`، ولو فيه أخطاء يترفض.
4. Apply بيتسجل في الـ history عشان اللاعب يقدر يرجع.
