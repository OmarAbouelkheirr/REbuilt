# دليل الديمو: REBOOT

كل الأكواد هنا اتجرّبت في محاكاة اللعبة ونجحت. الأوقات بسرعة 1، وبسرعة 3 بتبقى التلت.

## قبل العرض

### 1. اختار "مبرمج" في ملف اللاعب

الإعدادات ← **ملف اللاعب** ← **مبرمج**. كده تبويب **الكود** بيبقى مفتوح وتلصق على طول. ولو عايز توري الكروت، خليها **أقل من 10 سنين** و**أول مرة**.

### 2. نُط لأي فصل

`Esc` ← **اختار فصل**. المخيم بيبقى جاهز. أول ما اللعبة تحفظ، الحفظ القديم بيتبدّل.

### 3. فصل "اللعب الحر" هو ملعبك

كل المباني مفتوحة، وتقدر تجرّب فيه أي كود من غير مهمات. شغّل فيه أكواد "حد طلب حاجة".

### 4. بعد كل مهمة بيظهر كارت

دوس **كمّل** عشان يقفل وتكمّل لعب. وقت العرض، ممكن تسيبه ثانيتين: فيه شرح الفكرة والكود اللي اتكتب.

### 5. خلي لغة البرمجة نفس لغة الكود اللي بتلصقه

الإعدادات ← **لغة البرمجة**. الأكواد هنا إنجليزي، فخليها **English**.

### الزراير

- `1` `2` `3` السرعة
- `Space` وقّف مؤقت
- `B` المتجر
- `P` الماكينات
- `C` كود العربية اللي مختارها
- `I` التقرير
- `K` السجلات
- `L` المكتبة
- `F` لاقي نفسك
- `R` لف المبنى قبل ما تحطه
- `V` عربية الاستكشاف
- `Esc` اقفل

## فصل 1: صحّي المخيم

**binary والبوابات المنطقية**. مفيهوش كود. لعبتين صغيرين بس.

### 1. جمّع خردة للمركز

كليك يمين على كومة الخردة، وبعدها كليك يمين على المركز.

### 2. شغّل المركز (لغز الـbinary)

دوس على المركز ← **شغّل المركز**. نوّر المفاتيح دي ودوس **ابعت الكود**:

> **ملحوظة:** **المرحلة 1 (الرقم 11):** نوّر 8 و2 و1، يعني `1011`.
>
> **المرحلة 2 (الرقم 22):** نوّر 16 و4 و2، يعني `10110`.

### 3. جمّع خردة للمولّد

كليك يمين على كومة الخردة، وبعدها كليك يمين على المولّد.

### 4. شغّل المولّد (البوابات المنطقية)

دوس على المولّد ← **شغّل المولد**. اختار الشريحة، وبعدها البوابة:

> **ملحوظة:** **الدايرة 1:** شريحة 1 = `OR`، وشريحة 2 = `OR`.
>
> **الدايرة 2:** شريحة 1 = `AND`، وشريحة 2 = `OR`.

## فصل 2: صلّح العربية

**الترتيب (Sequence)**. أحسن بداية لو حد عايز يشوف أول درس بالكروت.

### 1. وقّف العربية السايبة

*حوالي 30 ثانية*

دوس على العربية اللي بتلف على الطريق ← **وقّفها**.

### 2. صلّحها

*حوالي 3 ثواني*

دوس عليها ← **صلّح**. بتاخد مادتين.

### 3. رتّب الخطوات

*حوالي 12 ثانية*

بالكروت: رتّبهم **روح الخردة ← شيل ← روح المركز ← نزّل** ودوس شغّل. أو بالكود:

```text
go to scrap pile
pick up materials
go to hub
drop all
```

### 4. طلب روث: موقع مضخة المياه

*حوالي ثانية*

نفس المكان: Cart-1 ← الكود ← الصق ← **شغّل**.

```text
go to scrap pile
pick up materials
go to building site
drop all
go to hub
```

## فصل 3: الطرق والقرارات

**التكرار، المتغيّر، الشرط**. الفصل اللي فيه الـ`if` بتاعة البريزنتيشن.

### 1. التكرار: وصّل 16 مادة

*حوالي 40 ثانية*

دوس على Cart-1 (العربة 1) ← **برمجة** ← تبويب **الكود**، امسح اللي موجود، الصق، ودوس **شغّل**.

```text
repeat 4 times:
    go to scrap pile
    pick up materials
    go to hub
    drop all
```

### 2. المتغيّر: عدّ المشاوير

*حوالي 20 ثانية*

نفس المكان: Cart-1 ← الكود ← الصق ← **شغّل**.

```text
set trips to 0
repeat 2 times:
    go to scrap pile
    pick up materials
    go to hub
    drop all
    set trips to trips + 1
    say trips
```

### 3. الشرط: المركز مليان

*حوالي 15 ثانية*

نفس المكان: Cart-1 ← الكود ← الصق ← **شغّل**.

```text
repeat 2 times:
    go to scrap pile
    pick up materials
    go to hub
    if hub is full:
        wait 2 seconds
    else:
        drop all
```

> **ملحوظة:** المركز بيتملي لوحده في الخطوة دي عشان المشكلة تبان. لو شغّلت كود من غير `if`، العربية هتقف قدام المركز، وده اللي عايزين نوريه.

### 4. طلب تيو: الكشّاف

ابني كشّاف من المتجر (`B`، 6 مواد) وابعت Cart-1 تجيبله مواد بكود "البناء" اللي في فصل 4. لما يخلص: دوس عليه ← **برمجة** ← الصق ← شغّل.

```text
if is_night and battery_percent >= 20:
    turn on
else:
    turn off
```

> **ملحوظة:** بيتقبل على طول، مش محتاج تستنى الليل.

## فصل 4: حل مشاكل المخيم

**المباني وبرمجتها**. أطول فصل: حوالي 10 دقايق بسرعة 1، وحوالي 3 ونص بسرعة 3. بلاش تعمله كله لايف.

### 1. مضخة المياه

موجودة جاهزة. دوس عليها ← **برمجة** ← شغّل:

```text
pump water
```

### 2. كود البناء (شغّله قبل ما تبني)

حطه في Cart-1 مرة واحدة، وهي هتودّي المواد لأي مبنى بتبنيه لحد آخر الفصل.

```text
repeat forever:
    try:
        go to scraps
        pick up materials
        go to building site
        drop all
    on error:
        wait 2 seconds
```

> **ملحوظة:** الـ`try` هنا مهمة: من غيرها العربية ممكن تقف لما المركز يتملي، والبناء بيطوّل.

### 3. المزرعة

*حوالي دقيقة*

المتجر (`B`) ← مزرعة مائية (16 مادة) ← حطها ← استنى تتبني ← دوس عليها ← **برمجة**:

```text
route output to hub
```

### 4. المخزن

*حوالي دقيقة ونص*

المتجر ← مخزن (24 مادة)، وبعدها برمجة:

```text
say "Warehouse ready"
```

### 5. المأوى

*حوالي دقيقة ونص*

المتجر ← مأوى (14 مادة). من غير كود.

### 6. الألواح الشمسية

*حوالي دقيقة وربع*

المتجر ← ألواح شمسية (20 مادة). من غير كود.

### 7. الورشة

*حوالي دقيقتين وربع*

المتجر ← ورشة (28 مادة). من غير كود في الخطوة دي.

### 8. كشّاف جنب المزرعة

*حوالي نص دقيقة*

المتجر ← كشّاف، وحطه **لازق في المزرعة** (أقل من 24 متر)، وبعدها برمجة:

```text
if is_night and battery_percent >= 20:
    turn on
else:
    turn off
```

### 9. طلب روث: نوّر المزرعة

غالبًا بيتحل لوحده بالكشّاف اللي فات. لو لأ، افتح نفس الكشّاف ودوس شغّل تاني.

## فصل 5: المباني والدوال

**function، parameter، return**. كل خطوة فيه أقل من دقيقة، فمناسب للايف.

### 1. الورشة تعمل طقم تصليح

دوس على الورشة ← **برمجة** ← الصق ← شغّل:

```text
route output to hub
if materials >= 4:
    craft repair kit
```

### 2. صلّح Cart-2 (العربة 2)

*حوالي 20 ثانية*

دوس على العربة 2 نفسها، شرق المركز. هيفتح كارت صغير فيه زرار **صلّح**، دوسه.

> **ملحوظة:** **خد بالك:** لو دخلت الفصل من "اختار فصل"، اللاعب بيقف قبل العربة بشوية ومابيكمّلش. استنى لحد ما يقف، ودوس **صلّح** مرة تانية، وهيصلّحها على طول.

### 3. الدالة

*حوالي 20 ثانية*

دوس على Cart-1 (العربة 1) ← **برمجة** ← تبويب **الكود**، امسح اللي موجود، الصق، ودوس **شغّل**.

```text
function bring_scrap():
    go to scrap pile
    pick up materials
    go to warehouse
    drop all

bring_scrap()
```

### 4. الـparameters

*حوالي نص دقيقة*

نفس المكان: Cart-1 ← الكود ← الصق ← **شغّل**.

```text
function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

haul("scrap pile", "warehouse")
haul("east scrap pile", "warehouse")
```

### 5. الـreturn

*حوالي 17 ثانية*

نفس المكان: Cart-1 ← الكود ← الصق ← **شغّل**.

```text
function pick_dest():
    if hub is full:
        return "warehouse"
    else:
        return "hub"

function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

set dest to pick_dest()
haul("scrap pile", dest)
```

### 6. افتح التقرير

دوس `I`.

### 7. السجلات مع العربية

*حوالي 16 ثانية*

الصق وشغّل، وبعدها دوس `K` عشان السجلات تفتح.

```text
function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

haul("scrap pile", "warehouse")
say "Haul done"
```

### 8. السجلات مع الورشة

الورشة ← برمجة:

```text
route output to hub
if materials >= 4:
    craft repair kit
say "Kit ready"
```

### 9. طلب مارا: دالة للعربيتين

نفس المكان: Cart-1 ← الكود ← الصق ← **شغّل**.

```text
function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

haul("scrap pile", "warehouse")
haul("east scrap pile", "warehouse")
```

## فصل 6: شبكة الإمداد

**القوائم وfor each**

### 1. قايمة بكومتين

*حوالي نص دقيقة*

دوس على Cart-1 (العربة 1) ← **برمجة** ← تبويب **الكود**، امسح اللي موجود، الصق، ودوس **شغّل**.

```text
set piles to ["scrap pile", "east scrap pile"]
for each pile in piles:
    go to pile
    pick up materials
    go to warehouse
    drop all
```

### 2. زوّد كومة تالتة

*حوالي دقيقة*

نفس الكود، اسم زيادة في القايمة بس. دي أحسن لقطة في الفصل.

```text
set piles to ["scrap pile", "east scrap pile", "north scrap pile"]
for each pile in piles:
    go to pile
    pick up materials
    go to warehouse
    drop all
```

### 3. مبنيين جداد من قايمة

*حوالي دقيقة*

ابني **مأوى** و**بنك بطاريات** من المتجر (`B`)، وبعدها حط الكود في Cart-1.

```text
set sites to ["shelter 2 site", "battery bank site"]
for each site in sites:
    go to north scrap pile
    pick up materials
    go to site
    drop all
```

> **ملحوظة:** اسم كل موقع مكتوب على الكارت بتاعه. لو الاسم عندك مختلف عن اللي في الكود، غيّره في أول سطر.

### 4. طلب مارا: قايمة المواقع

نفس الكود اللي فات، دوس شغّل تاني.

## فصل 7: ما تقفش أبدًا

**try / on error**. أقصر فصل: دقيقة واحدة. أحسن اختيار لو حد طلب فصل كامل.

### 1. عدّي الكومة الفاضية

*حوالي 20 ثانية*

دوس على Cart-1 (العربة 1) ← **برمجة** ← تبويب **الكود**، امسح اللي موجود، الصق، ودوس **شغّل**.

```text
set piles to ["roadside scrap", "scrap pile", "east scrap pile"]
for each pile in piles:
    try:
        go to pile
        pick up materials
        go to warehouse
        drop all
    on error:
        say "Pile empty, skipping!"
```

> **ملحوظة:** قبل الحل، دوس شغّل على الكود الموجود: العربية بتقف عند `roadside scrap` لأنها فاضية. وبعدها حط الحل.

### 2. طلب تيو: المخزن المليان

نفس المكان: Cart-1 ← الكود ← الصق ← **شغّل**.

```text
go to scrap pile
pick up materials
try:
    go to warehouse
    drop all
on error:
    say "Warehouse is full"
    go to hub
    drop all
```

## فصل 8: برج الراديو

**التشفير**. بيبدأ قبل المغرب بشوية، فمناسب كمان لو حد عايز يشوف الليل.

### 1. ابني برج الاتصالات

*حوالي دقيقتين وربع*

المتجر (`B`) ← برج الاتصالات (24 مادة)، وحط كود البناء ده في Cart-1:

```text
repeat forever:
    try:
        go to scraps
        pick up materials
        go to building site
        drop all
    on error:
        wait 2 seconds
```

### 2. فك الإشارة

لما تيجي رسالة إن فيه إشارة، دوس على البرج ← فك الإشارة. الكلمة والإزاحة **بتتغيّر كل مرة**:

> **ملحوظة:** **المرحلة 1:** كل رقم حرف (A=1، B=2...). الكلمة واحدة من دول: `HELP` (8 5 12 16)، `SAFE` (19 1 6 5)، `COME` (3 15 13 5)، `FOOD` (6 15 15 4)، `CAMP` (3 1 13 16)، `SOON` (19 15 15 14).
>
> **المرحلة 2:** لف العجلة من 1 لـ5 لحد ما تقرا `SCOUT`.
>
> **المرحلة 3:** دوس **وجّه الناجي للمخيم**.

### 3. نادية توصل

استنى ثواني.

### 4. طلب تيو: حماية البطارية

دوس على أي كشّاف ← برمجة:

```text
if is_night and battery_percent >= 20:
    turn on
else:
    turn off
```

## فصل 9: الوادي اللي بره

**التفويض**. فيه انتظار كتير، نادية بتمشي دقيقتين في كل مشوار. وريهم أول أمر بس.

### 1. ابعت نادية لساحة القطر

*حوالي دقيقتين*

دوس على نادية ← **ادّي أوامر** ← الصق ← **نفّذ الأوامر**.

```text
nadia.explore("rail yard")
```

### 2. خليها تجيب خردة

*حوالي دقيقتين*

نفس المكان:

```text
nadia.bring("scrap")
nadia.explore("rail yard")
```

### 3. اسمع تقريرها لما ترجع

*حوالي دقيقة و45 ثانية*

نفس المكان:

```text
nadia.explore("depot")

when nadia returns:
    say nadia.found
```

### 4. هات الميكانيكي

*حوالي دقيقة ونص*

نفس المكان:

```text
nadia.explore("garage")

when nadia returns:
    say nadia.found
```

### 5. الجراج وعربية الاستكشاف

*حوالي 3 دقايق*

شغّل الورشة بالكود ده، وابني جراج (28 مادة) وكود البناء في Cart-1. لما يخلص، دوس على الجراج ← **ابني عربية الاستكشاف** (30 مادة و4 أطقم).

```text
route output to hub
if materials >= 4:
    craft repair kit
```

### 6. الوادي البعيد

نادية ← ادّي أوامر:

```text
nadia.explore("far valley")

when nadia returns:
    say nadia.found
```

### 7. طلب نادية

نفس الكود، دوس **نفّذ الأوامر** تاني.

## حد طلب حاجة

شغّلها في اللعب الحر: Cart-1 ← **الكود** ← الصق ← **شغّل**.

### "خلي العربية تقول حاجة"

*ثانية*

```text
say "أهلاً بيكم"
```

### "وريني loop"

*35 ثانية*

```text
repeat 3 times:
    go to scraps
    pick up materials
    go to warehouse
    drop all
```

### "اعملها تشتغل على طول"

*مابتقفش، دوس وقّف*

```text
repeat forever:
    try:
        go to scraps
        pick up materials
        go to warehouse
        drop all
    on error:
        wait 2 seconds
```

### "وريني if"

*ثانية*

```text
if is_night:
    say "دلوقتي ليل"
else:
    say "دلوقتي نهار"
```

### "if بكذا حالة"

*12 ثانية*

```text
go to scraps
pick up materials
if hub is full:
    go to warehouse
else if materials in hub > 20:
    go to warehouse
else:
    go to hub
drop all
```

### "وريني variable"

*35 ثانية*

```text
set trips to 0
repeat 3 times:
    go to scraps
    pick up materials
    go to warehouse
    drop all
    set trips to trips + 1
    say trips
```

### "فيه while؟"

*ثانيتين*

```text
set count to 0
while count < 3:
    set count to count + 1
    say count
```

### "وريني function"

*50 ثانية*

```text
function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

haul("scrap pile", "warehouse")
haul("east scrap pile", "warehouse")
```

### "function بترجّع قيمة"

*ثانية*

```text
function total(x, y):
    return x + y

set result to total(5, 7)
say result
```

### "وريني list"

*30 ثانية*

```text
set places to ["hub", "warehouse", "farm"]
for each place in places:
    go to place
    say place
```

### "لو حصل error؟"

*9 ثواني*

```text
try:
    drop all
on error:
    say "حصلت غلطة، بس كملت"
go to warehouse
```

### "لو الترتيب غلط؟"

*بتقف فورًا*

```text
drop all
go to hub
pick up materials
go to scrap pile
```

> **ملحوظة:** هتقول إن مفيش معاها حاجة تنزّلها. غلطة في التفكير، والمحاكاة هي اللي بتبيّنها.

### "لو كتب كلمة غلط؟"

*مابيشتغلش*

```text
go to scrap pile
pik up materials
```

> **ملحوظة:** بيقترح عليه الكلمة الصح: `pick up`.

### طلبات تانية

| لو قال | اعمل |
|---|---|
| "وريني طفل بيلعب" | ملف اللاعب: أقل من 10 سنين وأول مرة، وبعدها فصل 2. الكروت بتفتح. |
| "وريني الكود بالعربي" | الإعدادات ← لغة البرمجة ← عربي، وافتح أي كود. |
| "خلي HUB يدّيك الحل" | افتح كود العربية ← **اسأل HUB** ← "اكتبلي الكود كامل". هيسأل ويلمّح، ومش هيكتبه. محتاج نت. |
| "وريني الليل" | فصل 8، الليل بييجي بعد شوية. |
| "وريني فصل كامل" | فصل 7، دقيقة واحدة. |
| "غيّر حاجة في الكود وشوف" | في كود `loop`، غيّر 3 لـ2، أو `scraps` لـ`east scrap pile`، ودوس شغّل. |
| "فين تقدّم الطفل؟" | من القائمة الرئيسية ← **رحلتي**. محتاجة لعبة محفوظة قبلها. |
| "ولو النت قطع؟" | اللعبة كلها شغالة على الجهاز، وHUB بس اللي محتاج نت. |

## الطلبات الاختيارية من السكان

### مارا: موقعين بناء (فصل 2)

```text
go to scraps
pick up materials
go to building site
drop all
go to scraps
pick up materials
go to building site
drop all
```

### مارا: عدّاد المشاوير (فصل 3)

```text
set trips to 0
repeat 2 times:
    go to scraps
    pick up materials
    go to hub
    if hub is full:
        stop
    drop all
    set trips to trips + 1
    say trips
```

### مارا: الورشة ماتخلّصش المواد (فصل 4)

```text
if materials >= 10 and repair kits in hub < 4:
    craft repair kit
```

### روث: توجيه أكل المزرعة (فصل 4)

```text
if food in hub < 10:
    route output to hub
else:
    route output to warehouse
```

### تيو: كهربا المضخة (فصل 5)

```text
if is_day or battery_percent >= 30:
    turn on
else:
    turn off
```

### نادية: المخزن بينادي (فصل 8)

```text
if materials < 10:
    send "low"

when message "low":
    say "Refill please"
```

## كل مبنى بيعمل إيه

| المبنى | مواد | كهربا | بيعمل إيه | كوده |
|---|---|---|---|---|
| المركز | - | 10 kW بيسحب | تخزين 80، وجواه HUB | مابيتبرمجش |
| المولّد | - | 60 kW بيدّي | الكهربا الرئيسية | مابيتبرمجش |
| مضخة المياه | 18 | 8 kW | مية للمزرعة | `pump water` |
| المزرعة | 16 | 8 kW | أكل. محتاجة مية وكهربا ومزارع | `route output to hub` |
| المخزن | 24 | 6 kW | 240 مساحة زيادة | `say "Warehouse ready"` |
| المأوى | 14 | 8 kW | 3 سراير، فبييجي ناس جداد | مابيتبرمجش |
| ألواح شمسية | 20 | 25 kW بيدّي بالنهار | كهربا بالنهار بس | مش محتاجة كود |
| بنك البطاريات | 22 | 30 kW بيدّي بالليل | بيخزّن الزيادة من الشمس | مش محتاج كود |
| الورشة | 28 | 15 kW | مادتين بيطلعوا طقم تصليح | `craft repair kit` |
| كشّاف | 6 | 6 kW وهو منوّر | المباني اللي حواليه تشتغل بالليل بسرعتها | `if is_night:` |
| برج الاتصالات | 24 | 12 kW | إشارات الراديو بالليل | مابيتبرمجش |
| الجراج | 28 | 12 kW | عربية الاستكشاف. محتاج ميكانيكي | مابيتبرمجش |

## لو حاجة وقفت

| اللي حصل | الحل |
|---|---|
| العربية وقفت و"المركز مليان" | غيّر `hub` لـ`warehouse` في الكود ودوس شغّل. |
| "الكومة فاضية" | اكتب `go to scraps`، بتروح لأقرب كومة فيها خردة. |
| المبنى مش بيتبني | محتاج مواد. حط كود البناء (فصل 4) في Cart-1، وسرعة `3`. |
| اللاعب وقف قبل العربة 2 | دوس على العربة 2، وبعدها **صلّح** مرة تانية. |
| المبنى مفيهوش كهربا | ابني ألواح شمسية، أو اطفي حاجة. بالليل الألواح مش بتدّي كهربا. |
| مفيش تبويب **الكود** | ملف اللاعب مش "مبرمج". غيّره من الإعدادات. |
| الكود الملصوق كله أحمر | لغة البرمجة في الإعدادات غير لغة الكود. اقلب واحدة منهم. |
| المهمة اتلخبطت خالص | `Esc` ← اختار فصل ← نفس الفصل. ترجع من أوله في ثواني. |
| HUB اتأخر 15 ثانية | "النت بطيء شوية، دي نفس المحاولة متسجلة." وكمّل من البريزنتيشن. |

