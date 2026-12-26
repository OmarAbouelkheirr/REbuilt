import type { TranslationDict } from '../../types';

export const arEgMissions: TranslationDict = {
  // ── Director & Session Notices ──────────────────────────────────────────────
  'mission.newSettler': 'فيه ساكن جديد سمع عن الوادي وجاي في الطريق.',
  'mission.tierCamp': 'مستوى المستوطنة: مخيم',
  'session.toast.jumpedTo': 'اتنقلت لـ {label}',
  'session.toast.saved': 'اللعبة اتحفظت.',
  'session.toast.saveFailed': 'ما نفعش نحفظ: تخزين المتصفح مش متاح.',
  'session.toast.loaded': 'اللعبة اتحملت. الماكينات الشغالة بتبدأ برامجها من سطر 1 تاني.',
  'session.toast.loadFailed': 'ما نفعش نحمّل الحفظ ده.',
  'scriptVault.untitled': 'كود من غير اسم',
  'scriptVault.copySuffix': '{name} (نسخة)',

  // ── Chapter 1: Wake up the Camp ─────────────────────────────────────────────
  'mission.1.act': 'فصل 1',
  'mission.1.title': 'صحّي المخيم',
  'mission.1.pitch': '',
  'mission.1.brief.problem': 'المركز الرئيسي والمولّد ضلمة ومفصولين — وإنت لوحدك في الوادي.',
  'mission.1.brief.goal': 'جمّع خردة عشان تشغّل المركز الرئيسي وتشغّل المولّد (60 kW).',
  'mission.1.brief.learn': 'التحكم، التجميع بإيدك، الباينري والبوابات المنطقية.',
  'mission.1.intro.0': 'لسه مفيش حد هنا، والمركز الرئيسي ضلمة. يلا نجمّع خردة ونوديها المركز.',
  'mission.1.intro.1': 'أنا لسه هنا على جهاز إيدك. هات 3 مواد للمركز الرئيسي عشان أقدر أرجع أشتغل جواه.',
  'mission.1.outro.0': 'شفنا النور ولّع من فوق التل! كويس إن فيه حد شغّل المركز.',
  'mission.1.outro.1': 'استنى — العربية اللي على الطريق لسه بتلف على الفاضي! يلا نصلّحها عشان تنقلنا الحاجات.',

  'mission.obj.gather-hub.text': 'جمّع خردة ووصّلها للمركز الرئيسي',
  'mission.obj.gather-hub.howTo':
    'دوس كليك شمال على كومة الخردة واضغط «جمّع» (أو كليك يمين علطول)، وبعدين وصّل المواد للمركز الرئيسي.',
  'mission.obj.gather-hub.actionLabel': 'جمّع / وصّل',
  'mission.obj.gather-hub.hint.0':
    'دوس كليك شمال على كومة الخردة واضغط «جمّع» (أو كليك يمين عليها)، وبعدين دوس كليك شمال على المركز الرئيسي واضغط «وصّل» (أو كليك يمين عليه).',
  'mission.obj.gather-hub.hint.1': 'أو دوس «ورّيني على الخريطة» عشان تشوف مكان كومة الخردة.',

  'mission.obj.boot-hub.text': 'شغّل المركز الرئيسي (تشغيل موجّه)',
  'mission.obj.boot-hub.howTo': 'دوس على المركز الرئيسي في العالم واضغط «شغّل المركز» عشان تبدأ التشغيل الموجّه.',
  'mission.obj.boot-hub.actionLabel': 'شغّل المركز',
  'mission.obj.boot-hub.hint.0': 'دوس «شغّل المركز» عشان تفتح شاشة التشغيل. امشي مع الخطوات المنوّرة — لسه مفيش كود!',

  'mission.obj.gather-gen.text': 'وصّل خردة للمولّد',
  'mission.obj.gather-gen.howTo':
    'دوس كليك شمال على كومة الخردة واضغط «جمّع» (أو كليك يمين علطول)، وبعدين وصّل المواد للمولّد.',
  'mission.obj.gather-gen.actionLabel': 'جمّع / وصّل',
  'mission.obj.gather-gen.hint.0':
    'دوس كليك شمال على كومة الخردة واضغط «جمّع» (أو كليك يمين عليها)، وبعدين دوس كليك شمال على المولّد العطلان واضغط «وصّل» (أو كليك يمين عليه).',

  'mission.obj.start-gen.text': 'شغّل المولّد (تشغيل موجّه)',
  'mission.obj.start-gen.howTo': 'دوس على المولّد واضغط «شغّل المولد» عشان تحل دايرة البوابات المنطقية.',
  'mission.obj.start-gen.actionLabel': 'شغّل المولد',
  'mission.obj.start-gen.hint.0': 'دوس «شغّل المولد»، واختار شريحة البوابة المنطقية الصح (AND / OR / XOR) لكل خانة بايظة عشان الملفين ياخدوا 1.',

  // ── Chapter 2: Fix the Hauler (Sequence) ────────────────────────────────────
  'mission.2.act': 'فصل 2',
  'mission.2.title': 'صلّح العربية (الترتيب)',
  'mission.2.pitch': '',
  'mission.2.brief.problem': 'فيه عربية سايبة بتلف في دايرة مفرغة على الطريق ومش بتجيب مواد.',
  'mission.2.brief.goal': 'وقّف وصلّح Cart-1، وبعدين صلّح أوامرها المتلخبطة عشان توصل للمركز.',
  'mission.2.brief.learn': 'الترتيب (Sequence) — نحط الأوامر بالترتيب الصح اللي الماكينة محتاجاه.',
  'mission.2.intro.0': 'وقّف العربية السايبة وصلّحها، وهنعلمها أول شغلانة ليها بترتيب الخطوات صح.',
  'mission.2.outro.0': 'Cart-1 وصلت الحاجة! إننا نرتّب الخطوات صح ده اسمه «الترتيب» (Sequence).',

  'mission.obj.stop.text': 'وقّف العربية السايبة',
  'mission.obj.stop.howTo': 'دوس على العربية السايبة على الطريق، وبعدين دوس «وقّفها» في اللوحة.',
  'mission.obj.stop.actionLabel': 'وقّفها',
  'mission.obj.stop.hint.0': 'دوس على العربية على الطريق، وبعدين دوس «وقّفها».',

  'mission.obj.repair.text': 'صلّح العربية',
  'mission.obj.repair.howTo': 'دوس على العربية الواقفة واضغط «صلّح» (بتكلف مادتين).',
  'mission.obj.repair.actionLabel': 'صلّح',
  'mission.obj.repair.hint.0': 'دوس على العربية واضغط «صلّح». محتاجة مادتين.',

  'mission.obj.order.text': 'خلّي Cart-1 تجيب مواد للمركز الرئيسي',
  'mission.obj.order.howTo': 'دوس على Cart-1، واضغط «برمجة»، ورتّب خطواتها (الخردة ← شيل ← المركز ← نزّل)، وبعدين دوس شغّل.',
  'mission.obj.order.actionLabel': 'افتح البرنامج',
  'mission.obj.order.hint.0': 'دوس شغّل وشوف Cart-1 بتقف عند أنهي خطوة.',
  'mission.obj.order.hint.1': 'Cart-1 لازم تروح كومة الخردة وتشيل الأول قبل ما تقدر تنزّل أي حاجة في المركز.',

  'mission.obj.request-pump-site.text': 'طلب روث: وصّل مواد لموقع مضخة المياه',
  'mission.obj.request-pump-site.howTo': 'موقع مضخة المياه: انقل مواد من كومة الخردة لموقع البناء، وفي الآخر ارجع للمركز.',
  'mission.obj.request-pump-site.actionLabel': 'برمج Cart-1',
  'mission.obj.request-pump-site.hint.0': 'قريب هنزرع والزرع محتاج مية! وصّل مواد لموقع مضخة المياه.',
  'mission.obj.request-pump-site.hint.1': 'موقع مضخة المياه: انقل مواد من كومة الخردة لموقع البناء، وفي الآخر ارجع للمركز.',

  // ── Chapter 3: Routes, Counters & Decisions ─────────────────────────────────
  'mission.3.act': 'فصل 3',
  'mission.3.title': 'الطرق والعدّادات والقرارات',
  'mission.3.pitch': '',
  'mission.3.brief.problem': 'Cart-1 بتشيل 4 مواد بس في المشوار، وبتنسى عدّ المشاوير، وبتقف لما المركز يتملي.',
  'mission.3.brief.goal': 'وصّل 16 مادة، وعدّ المشاوير بصوت عالي، واحميها لو المركز اتملى.',
  'mission.3.brief.learn': 'التكرار، المتغيرات والشروط (repeat وset وif / else في برنامجك).',
  'mission.3.intro.0': 'المخيم محتاج 16 مادة، بس Cart-1 بتشيل 4 بس في المشوار. تعالى نشوف إزاي نسهّل الموضوع ده.',
  'mission.3.outro.0': 'ترتيب، تكرار، متغيرات وشروط — إنت كده بقيت بتكتب كود برمجة حقيقي!',

  'mission.obj.loop.text': 'املى المركز الرئيسي: وصّل 16 مادة للمركز باستخدام حلقة تكرار',
  'mission.obj.loop.howTo': 'حط خطوات التوصيل للمركز جوه "repeat 4 times:" عشان Cart-1 تملى المركز الرئيسي.',
  'mission.obj.loop.actionLabel': 'افتح البرنامج',
  'mission.obj.loop.hint.0': 'دوس شغّل مرة واحدة واحسب المشوار الواحد بيجيب كام مادة للمركز.',
  'mission.obj.loop.hint.1': 'كرّر مشوار المركز كله أربع مرات، وبعدين دوس شغّل.',

  'mission.obj.variables.text': 'عدّ توصيلات Cart-1 للمركز الرئيسي بصوت عالي',
  'mission.obj.variables.howTo': 'استخدم متغيّر (set trips to 0، زوّد 1 بعد كل تنزيلة في المركز، وبعدين say trips).',
  'mission.obj.variables.actionLabel': 'افتح البرنامج',
  'mission.obj.variables.hint.0': 'دوس شغّل واسمع: Cart-1 بتقول "Trip done!" بس مش بتقول ده المشوار الكام.',
  'mission.obj.variables.hint.1': 'ابدأ متغيّر بـ 0 قبل التكرار، وزود 1 بعد كل تنزيلة ("set trips to trips + 1")، وبعدين ("say trips").',

  'mission.obj.conditions.text': 'خلّي Cart-1 ما تعطلش لما المركز يتملي',
  'mission.obj.conditions.actionLabel': 'افتح البرنامج',
  'mission.obj.conditions.hint.0': 'دوس شغّل وشوف إيه اللي بيحصل لما المركز ما يبقاش فيه مكان.',
  'mission.obj.conditions.hint.1': 'اسأل قبل ما تنزّل: "if hub is full:" استنى أو اقف، "else:" نزّل كله.',

  'mission.obj.request-lamp-night.text': 'طلب تيو: برمج كشّاف الإضاءة ينوّر بالليل ويطفي بالنهار',
  'mission.obj.request-lamp-night.howTo': 'طلب الكشّاف: ينوّر بالليل، يطفي بالنهار، ويطفي لو البطارية أقل من 20%.',
  'mission.obj.request-lamp-night.actionLabel': 'افتح كود المبنى',
  'mission.obj.request-lamp-night.hint.0': 'يا هندسة! الكشاف بيفضل شغال الضهر ويسيبنا في الضلمة بالليل — الشغل واقف.',
  'mission.obj.request-lamp-night.hint.1': 'طلب الكشّاف: ينوّر بالليل، يطفي بالنهار، ويطفي لو البطارية أقل من 20%.',

  // ── Chapter 4: Solve Camp Problems ──────────────────────────────────────────
  'mission.4.act': 'فصل 4',
  'mission.4.title': 'حل مشاكل المخيم',
  'mission.4.pitch': 'الأكل بيخلص، والمخزن بيتملي، والمخيم محتاج كهربا وأطقم تصليح.',
  'mission.4.brief.problem': 'الناس بتجوع، والمركز بيتملي عند 80 حاجة، والكهربا قربت من حد الـ 60 kW.',
  'mission.4.brief.goal': 'ابني مضخة مياه، مزرعة مائية، مخزن، مأوى، ألواح شمسية، وورشة.',
  'mission.4.brief.learn': 'اعتماد المباني على بعضها واللوجستيات (برمجة كل مبنى عشان المخيم يشتغل لوحده).',
  'mission.4.intro.0': 'الأكل قرب يخلص — والناس الجعانة حركتها بتبطأ جامد! اتأكد إن مضخة المياه شغالة، وبعدين ابني مزرعة مائية تزرع أكل.',
  'mission.4.outro.0': 'مياه، أكل، مخزن، سكن، كهربا شمسية وورشة. وادي البيت بقى عايش وبيكبر!',
  'mission.4.outro.1': 'دلوقتي يلا نتعلّم إزاي المباني والكود عندهم نفس القوة: الدوال (مدخلات ← مخرجات)!',

  'mission.obj.water.text': 'روث: الأكل قليل ← ابني وبرمج مضخة المياه',
  'mission.obj.water.howTo': 'دوس على مضخة المياه (أو ابني واحدة من المتجر B)، وبعدين افتح البرمجة وشغّل كودها.',
  'mission.obj.water.actionLabel': 'ابني',
  'mission.obj.water.hint.0': 'افتح المتجر (B) وحط مضخة مياه (18 مادة)، أو دوس على مضخة المياه الموجودة عندك.',
  'mission.obj.water.hint.1': 'أول ما تتبني، دوس على مضخة المياه ← برمجة، واكتب "pump water" (أو سطر حالة)، ودوس ▶ شغّل.',

  'mission.obj.farm.text': 'روث: الزرع محتاج يكبر ← ابني وبرمج مزرعة مائية (أكل)',
  'mission.obj.farm.howTo': 'ابني مزرعة مائية من المتجر (B)، وبعدين دوس عليها ← برمجة (زي "route output to hub" أو "grow food") ودوس شغّل.',
  'mission.obj.farm.actionLabel': 'ابني',
  'mission.obj.farm.hint.0': 'افتح المتجر (B) وحط مزرعة مائية (16 مادة). بتعتمد على مضخة المياه اللي واصلها كهربا عشان تطلع أكل.',
  'mission.obj.farm.hint.1': 'أول ما تتبني، دوس على المزرعة المائية ← برمجة، واكتب "grow food" أو "route output to hub"، ودوس ▶ شغّل.',

  'mission.obj.warehouse.text': 'مارا: المركز بيتملي ← ابني وبرمج مخزن (+240 مساحة)',
  'mission.obj.warehouse.howTo': 'ابني مخزن من المتجر (B)، وبعدين دوس عليه ← برمجة (زي say "Warehouse ready") ودوس شغّل.',
  'mission.obj.warehouse.actionLabel': 'ابني',
  'mission.obj.warehouse.hint.0': 'المخزن بياخد 24 مادة. بـ "go to building site" + "drop all"، Cart-1 هتوصل المواد أوتوماتيك لأي موقع محتاجها!',
  'mission.obj.warehouse.hint.1': 'أول ما يتبني، دوس على المخزن ← برمجة، زوّد سطر حالة زي say "Warehouse ready"، ودوس ▶ شغّل.',

  'mission.obj.shelter.text': 'مارا: الناس الجداد محتاجين سراير ← ابني مأوى',
  'mission.obj.shelter.actionLabel': 'ابني',
  'mission.obj.shelter.hint.0': 'افتح المتجر (B) وحط مأوى (14 مادة، 8 kW). السراير الزيادة بتجيب سكان جداد — كل واحد بيجي بشغلانة ثابتة (👷 عامل، 🌾 مزارع أو 🔧 مهندس).',

  'mission.obj.solar.text': 'تيو: الكهربا قربت من 60 kW ← ابني ألواح شمسية (+25 kW بالنهار)',
  'mission.obj.solar.actionLabel': 'ابني',
  'mission.obj.solar.hint.0': 'المولّد = محطة رئيسية واحدة تقيلة (60 kW). الألواح الشمسية = +25 kW كهربا بالنهار (20 مادة).',

  'mission.obj.workshop.text': 'تيو: Cart-2 عطلانة ← ابني ورشة (بتعمل أطقم تصليح)',
  'mission.obj.workshop.actionLabel': 'ابني',
  'mission.obj.workshop.hint.0': 'المتجر (B) ← الورشة.',

  'mission.obj.night-lamp.text': 'روث: الضلمة بالليل بتبطّأ المباني 50% ← ابني كشّاف إضاءة وبرمجه بـ if is_night:',
  'mission.obj.night-lamp.actionLabel': 'ابني كشّاف',
  'mission.obj.night-lamp.hint.0': 'المتجر (B) ← كشّاف إضاءة (6 مواد، 6 kW) جنب المزرعة أو الورشة.',
  'mission.obj.night-lamp.hint.1': 'دوس على الكشّاف ← برمجة. استخدم زراير +: "if is_night"، "turn on"، "else"، "turn off"، وبعدين ▶ شغّل.',

  'mission.obj.request-farm-night-light.text': 'طلب روث: نوّر المزرعة المائية بالليل (كشّاف على مسافة ≤ 24م)',
  'mission.obj.request-farm-night-light.howTo': 'طلب إضاءة المزرعة: حط وبرمج كشّاف على مسافة 24م أو أقل من المزرعة المائية (ينوّر بالليل ويطفي بالنهار).',
  'mission.obj.request-farm-night-light.actionLabel': 'افتح كود المبنى',
  'mission.obj.request-farm-night-light.hint.0': 'يا بطل، الزرع بيبطأ بالليل في الضلمة! حط كشاف جنب المزرعة وبرمجه ينوّر بالليل.',
  'mission.obj.request-farm-night-light.hint.1': 'طلب إضاءة المزرعة: حط وبرمج كشّاف على مسافة 24م أو أقل من المزرعة المائية (ينوّر بالليل ويطفي بالنهار).',

  // ── Chapter 5: Buildings, Functions & Logs ──────────────────────────────────
  'mission.5.act': 'فصل 5',
  'mission.5.title': 'المباني والدوال والسجلات',
  'mission.5.pitch': 'برمج مدخلات ومخرجات الورشة، واتقن الدوال والمعاملات وقيمة الرجوع، وراقب مخيمك بالتقرير والسجلات.',
  'mission.5.brief.problem': 'الورشة واقفة، والعربة 2 عطلانة، وكود العربة 1 متكرر بالنسخ واللصق، ومحتاج تتابع اللي بيحصل لحظة بلحظة.',
  'mission.5.brief.goal': 'اصنع طقم تصليح، صلّح العربة 2، نضّف كود العربة 1 بالدوال، وافحص التقرير (I) والسجلات (K).',
  'mission.5.brief.learn': 'أوامر المباني، الدوال، المعاملات، قيم الرجوع والمتابعة الحية.',
  'mission.5.intro.0': 'الورشة اتبنت، بس لسه مش بتعمل حاجة. والعربة 2 لسه محتاجة طقم تصليح.',
  'mission.5.outro.0': 'كود المباني، الدوال، المعاملات ومخرجات الرجوع — إنت شغّلتهم كلهم بجد في الوادي!',
  'mission.5.outro.1': 'دلوقتي تقدر تتابع مخيمك كله في التقرير (I) وتشوف سجلات الكود في أي وقت في السجلات (K)!',
  'mission.5.outro.2': 'اللي جاي: القوائم — نعدّي على كذا كومة خردة بنظافة في حلقة واحدة.',

  'mission.obj.program-workshop.text': 'ادّي الورشة أمر: اعملي طقم تصليح',
  'mission.obj.program-workshop.actionLabel': 'ادّي أمر',
  'mission.obj.program-workshop.hint.0': 'افتح كود الورشة، زوّد "craft repair kit"، ودوس شغّل.',

  'mission.obj.fix-cart2.text': 'استخدم الطقم: صلّح العربة 2',
  'mission.obj.fix-cart2.actionLabel': 'صلّح',
  'mission.obj.fix-cart2.hint.0': 'دوس على العربة 2 (شرق المركز) ← صلّح.',

  'mission.obj.func-define.text': 'خطوة 2 (الدوال): حط خطوات النقل جوه "function bring_scrap():" وناديها في العربة 1',
  'mission.obj.func-define.actionLabel': 'عدّل الكود',
  'mission.obj.func-define.hint.0': 'ليه دالة بدل تكرار؟ الدالة بتدّي اسم للشغلانة عشان تقدر تناديها قبل وبعد مهام تانية (زي say "Checking camp") وتعدّلها من مكان واحد.',
  'mission.obj.func-define.hint.1': 'عرّف "function bring_scrap():" وازح خطوات النقل الأربعة جواها، وبعدين نادي bring_scrap() تحتها.',

  'mission.obj.func-params.text': 'خطوة 3 (المعاملات): طوّر الدالة لـ haul(source, dest) عشان تخدم كومتين الخردة',
  'mission.obj.func-params.actionLabel': 'عدّل الكود',
  'mission.obj.func-params.hint.0': 'المشكلة: bring_scrap() مربوطة بكومة واحدة ومخزن واحد. إضافة (source, dest) بتخلي دالة واحدة تنقل من أي مكان لأي مكان!',
  'mission.obj.func-params.hint.1': 'عدّل دالتك لـ "function haul(source, dest):" مع "go to source" و"go to dest"، وبعدين نادي haul("scrap pile", "warehouse") وhaul("east scrap pile", "warehouse").',

  'mission.obj.func-return.text': 'خطوة 4 (الرجوع): زوّد pick_dest() بترجع "warehouse" أو "hub"، وابعت نتيجتها لـ haul()',
  'mission.obj.func-return.actionLabel': 'عدّل الكود',
  'mission.obj.func-return.hint.0': 'المشكلة: كتابة "warehouse" أو "hub" بإيدك بتبوظ لما المخزن يتملي. دالة مساعدة بـ "return" بتختار المكان الصح لوحدها!',
  'mission.obj.func-return.hint.1': 'خلّي دالة haul(source, dest) زي ما هي! زوّد "function pick_dest():" (if hub is full -> return "warehouse", else -> return "hub")، وبعدين اكتب "set dest to pick_dest()" و"haul(\\"scrap pile\\", dest)".',

  'mission.obj.open-report.text': 'المتابعة: الأكل بيختفي ← افتح التقرير (I) وافحص حركة البضايع',
  'mission.obj.open-report.actionLabel': 'افتح التقرير',
  'mission.obj.open-report.hint.0': 'دوس «التقرير» في الشريط اللي تحت (أو اضغط I) عشان تشوف مدخلات ومخرجات كل مبنى وحالة الاقتصاد.',

  'mission.obj.log-machine.text': 'المتابعة: خلّي العربة 1 تسجل كل مشوار بـ `say "Haul done"`، وبعدين افتح السجلات (K)',
  'mission.obj.log-machine.actionLabel': 'عدّل العربة 1',
  'mission.obj.log-machine.hint.0': 'افتح العربة 1، زوّد سطر زي `say "Haul done"` (أو `print "Haul done"`)، دوس شغّل، وبعدين دوس السجلات (K) في الشريط اللي تحت.',

  'mission.obj.log-building.text': 'المتابعة: سجّل تصنيع الورشة بـ `say "Kit ready"` في كود الورشة',
  'mission.obj.log-building.actionLabel': 'عدّل الورشة',
  'mission.obj.log-building.hint.0': 'افتح كود الورشة، زوّد `say "Kit ready"` (أو `print "Kit ready"`)، ودوس شغّل كود المبنى عشان تشوفها في شاشة السجلات!',

  'mission.obj.request-two-carts.text': 'طلب مارا: شارك دالة واحدة بين العربيتين',
  'mission.obj.request-two-carts.howTo': 'عربيتين في المخيم: عرّف دالة مشتركة بمعاملات تشتغل للعربيتين مع بعض.',
  'mission.obj.request-two-carts.actionLabel': 'برمج العربة 1',
  'mission.obj.request-two-carts.hint.0': 'كل عربية ليها كود لوحدها وواحدة بتغلط! اعمل دالة واحدة مشتركة للاثنين.',
  'mission.obj.request-two-carts.hint.1': 'عربيتين في المخيم: عرّف دالة مشتركة بمعاملات تشتغل للعربيتين مع بعض.',

  // ── Chapter 6: Supply Network (Lists) ───────────────────────────────────────
  'mission.6.act': 'فصل 6',
  'mission.6.title': 'شبكة الإمداد (القوائم)',
  'mission.6.pitch': 'لف على كذا كومة خردة في حلقة واحدة نضيفة باستخدام القوائم و"for each".',
  'mission.6.brief.problem': 'كومة الخردة الرئيسية قربت تخلص ومش بترجع تاني. وCart-1 مش عارفة غير كومة واحدة.',
  'mission.6.brief.goal': 'خلّي Cart-1 تجمّع من كومتين في حلقة واحدة، وزوّد كومة تالتة لنفس القائمة، وبعدين موّل موقعين بناء من قائمة.',
  'mission.6.brief.learn': 'القوائم وحلقات "for each" (التعامل مع كذا مكان بحلقة واحدة نضيفة).',
  'mission.6.intro.0': 'كومة الخردة الرئيسية قربت تفضى، والخردة مابقتش ترجع! حط كومتين في قائمة [...] واستخدم "for each" عشان Cart-1 تلف على الاتنين.',
  'mission.6.outro.0': 'قائمة واحدة، حلقة واحدة، كذا كومة! اللي جاي: إيه اللي يحصل لما كومة تفضى خالص؟',

  'mission.obj.use-lists.text': 'مشكلة 1: الكومة الرئيسية بتخلص ← استخدم قائمة + "for each" عشان Cart-1 تجمّع من كومتين',
  'mission.obj.use-lists.howTo': 'حط كومتين خردة في قائمة، وبعدين استخدم حلقة "for each" عشان Cart-1 تلف على الاتنين.',
  'mission.obj.use-lists.actionLabel': 'عدّل الكود',
  'mission.obj.use-lists.hint.0': 'استخدم قائمة بأكوام الخردة وحلقة "for each" عشان نفس خطوات النقل تلف على كل كومة في القائمة.',
  'mission.obj.use-lists.hint.1': 'استنى Cart-1 لحد ما تزور الكومتين فعلاً وتوصل الحمولة.',

  'mission.obj.grow-list.text': 'مشكلة 2: كومة واحدة مش مكفية ← زوّد "north scrap pile" لنفس القائمة (من غير حلقة جديدة)',
  'mission.obj.grow-list.howTo': 'زوّد كومة تالتة للقائمة الموجودة عندك من غير ما تكتب حلقة تانية.',
  'mission.obj.grow-list.actionLabel': 'عدّل الكود',
  'mission.obj.grow-list.hint.0': 'عدّل القائمة بس عشان تشمل كومة "north scrap pile" الجديدة، وسيب الحلقة زي ما هي.',

  'mission.obj.list-sites.text': 'مشكلة 3: مبنيين جداد مستنيين مواد ← قائمة لمواقع البناء، وحلقة واحدة',
  'mission.obj.list-sites.howTo': 'حط مبنيين، واكتب أسماء مواقعهم في قائمة، ولف عليهم بحلقة واحدة.',
  'mission.obj.list-sites.actionLabel': 'عدّل الكود',
  'mission.obj.list-sites.hint.0': 'حط مبنيين (B). كل موقع جديد ليه اسم كود على الكارت بتاعه.',
  'mission.obj.list-sites.hint.1': 'خزّن أسماء المواقع دي في قائمة واستخدم حلقة "for each" واحدة عشان تنقل مواد لكل موقع.',

  'mission.obj.request-site-list.text': 'طلب مارا: موّل مواقع البناء الجديدة باستخدام قائمة وfor each',
  'mission.obj.request-site-list.howTo': 'قائمة المواقع: خزّن مواقع البناء في قائمة ولف عليها بحلقة for each، وتخطى المواقع اللي خلصت.',
  'mission.obj.request-site-list.actionLabel': 'برمج Cart-1',
  'mission.obj.request-site-list.hint.0': 'حطيت موقع مأوى وموقع بنك بطاريات! حطهم في قائمة واستخدم for each.',
  'mission.obj.request-site-list.hint.1': 'قائمة المواقع: خزّن مواقع البناء في قائمة ولف عليها بحلقة for each، وتخطى المواقع اللي خلصت.',

  // ── Chapter 7: Never Stop (Error Handling) ──────────────────────────────────
  'mission.7.act': 'فصل 7',
  'mission.7.title': 'ما تقفش أبداً (التعامل مع الأخطاء)',
  'mission.7.pitch': 'طوّر كود Cart-1 بـ "try / on error" عشان تعدّي الأكوام الفاضية وتخدم كل مبنى أوتوماتيك على طول.',
  'mission.7.brief.problem': 'كومة "roadside scrap" نشفت خالص! لو أي كومة في قائمتك فضيت أو مخزن اتملى، العربية اللي من غير حماية هتعطل وتقف.',
  'mission.7.brief.goal': 'خلّي haul() وpick_dest() وقائمة piles، وزوّد "roadside scrap"، وحط haul() جوه "try / on error" عشان Cart-1 تتصرف وتكمل توصيل.',
  'mission.7.brief.learn': 'التعامل مع الأخطاء (try / on error) — إكمال العربية الذاتية للمخيم!',
  'mission.7.intro.0': 'خد بالك — "roadside scrap" فضيت دلوقتي! خلّي كود Cart-1 بتاعك، زوّد "roadside scrap" لقائمة piles، وحط haul جوه "try: / on error:" عشان Cart-1 تعدّي الأكوام الفاضية وتخدم المخيم كله لوحدها!',
  'mission.7.outro.0': 'لقطت الغلطة واتصرفت لوحدها تماماً! دلوقتي بقينا جاهزين نوصل للناجين بره الوادي.',

  'mission.obj.catch-error.text': 'حط haul جوه "try / on error" (بتجربة "roadside scrap" الفاضية) عشان Cart-1 تتصرف وتكمّل توصيل لوحدها',
  'mission.obj.catch-error.howTo': 'حط كومة "roadside scrap" الفاضية في قائمتك واحمي خطوة النقل بـ try / on error.',
  'mission.obj.catch-error.actionLabel': 'عدّل Cart-1',
  'mission.obj.catch-error.hint.0': 'حط "roadside scrap" في قائمة piles عشان Cart-1 تعدّي على الكومة الفاضية الأول.',
  'mission.obj.catch-error.hint.1': 'حط خطوة النقل جوه "try:"، وحط خطوة بديلة (زي say أو wait) تحت "on error:".',
  'mission.obj.catch-error.hint.2': 'فكّر إزاي Cart-1 تتصرف وتكمّل خدمة المخيم بدل ما تقف عند أول غلطة.',

  'mission.obj.request-warehouse-full.text': 'طلب تيو: اتصرف لما المخزن يتملي (try / on error ← hub)',
  'mission.obj.request-warehouse-full.howTo': 'المخزن مليان: احمي التنزيل بـ try / on error وحوّل على المركز كبديل، وسجّل مكان المشكلة.',
  'mission.obj.request-warehouse-full.actionLabel': 'برمج Cart-1',
  'mission.obj.request-warehouse-full.hint.0': 'المخزن اتملى وCart-1 وقفت! حط التوصيل جوه try / on error وروح للمركز.',
  'mission.obj.request-warehouse-full.hint.1': 'المخزن مليان: احمي التنزيل بـ try / on error وحوّل على المركز كبديل، وسجّل مكان المشكلة.',

  // ── Chapter 8: Radio Tower (Encoding) ───────────────────────────────────────
  'mission.8.act': 'فصل 8',
  'mission.8.title': 'برج الراديو (التشفير)',
  'mission.8.pitch': 'ابني برج اتصالات وفك شفرة إشارة راديو بالليل عشان تجيب مستكشف من ورا التلال.',
  'mission.8.brief.problem': 'محتاجين مستكشف يرسم الوادي اللي بره، وإشارات الراديو اللي جاية بتبقى واضحة بالليل بس.',
  'mission.8.brief.goal': 'ابني برج اتصالات واصل له كهربا وفك شفرة البث الليلي (أرقام ← حروف وإزاحة قيصر).',
  'mission.8.brief.learn': 'تشفير البيانات (إزاي الكمبيوتر بيحوّل الأرقام لحروف ويفك الشفرات المتزحزحة).',
  'mission.8.intro.0': 'فيه إشارات ضعيفة بتترد من ورا التلال بعد المغرب! ابني برج اتصالات، واستنى الليل، وفك شفرة الإشارة عشان نوجه مستكشف للمخيم.',
  'mission.8.outro.0': 'المستكشفة نادية وصلت، وهي عارفة الأرض اللي ورا التلال. كل ليلة الراديو ممكن يجيب حد جديد.',

  'mission.obj.build-comms.text': 'خطوة 1: ابني برج اتصالات ووصّله كهربا',
  'mission.obj.build-comms.howTo': 'افتح المتجر (B) وابني برج اتصالات واصل له كهربا (24 مادة، 12 kW).',
  'mission.obj.build-comms.actionLabel': 'ابني برج الاتصالات',
  'mission.obj.build-comms.hint.0': 'افتح المتجر (B) ← برج الاتصالات (24 مادة، 12 kW). اتأكد إن شبكة الكهربا مكفية تشغّله.',

  'mission.obj.decode-radio.text': 'خطوة 2: استنى المغرب، وبعدين فك شفرة الإشارة اللي جاية عند برج الاتصالات',
  'mission.obj.decode-radio.hint.0':
    'المغرب بيجي بسرعة بعد بداية فصل 8. لما تظهر رسالة «فيه إشارة راديو جاية»، دوس على برج الاتصالات ← «📻 فك شفرة الإشارة».',
  'mission.obj.decode-radio.hint.1': 'مرحلة 1: كل رقم عبارة عن حرف بالعد من A (1=A، 2=B، 3=C…). صفحة «التشفير» في المكتبة فيها الجدول. مرحلة 2: كل حرف اتزحزح نفس المسافة: لف العجلة لحد ما تقرا اسم شغلانة.',

  'mission.obj.nadia-dawn.text': 'خطوة 3: نادية سمعت إشارتك وداخلة المخيم',
  'mission.obj.nadia-dawn.hint.0': 'المستكشفة نادية في طريقها للمركز الرئيسي. استنى وصولها ورحّب بيها في المخيم!',

  'mission.obj.request-lamp-battery.text': 'طلب تيو: احمي البطارية واطفي الكشّاف لما البطارية تقل',
  'mission.obj.request-lamp-battery.howTo': 'طلب حماية البطارية: الكشّاف ينوّر بالليل لما البطارية >= 10..40%، ويطفي عند 5%، ويطفي بالنهار.',
  'mission.obj.request-lamp-battery.actionLabel': 'افتح كود المبنى',
  'mission.obj.request-lamp-battery.hint.0': 'الكشّاف فضل منوّر وخلّص البطارية! عند كام % نطفيه حتى لو ليل؟',
  'mission.obj.request-lamp-battery.hint.1': 'طلب حماية البطارية: الكشّاف ينوّر بالليل لما البطارية >= 10..40%، ويطفي عند 5%، ويطفي بالنهار.',

  // ── Chapter 9: Outer Valley (Delegation) ────────────────────────────────────
  'mission.9.act': 'فصل 9',
  'mission.9.title': 'الوادي اللي بره (التفويض)',
  'mission.9.pitch': 'ادّي نادية أوامر بالكود. هي بتشتغل لوحدها وإنت كودك مكمل شغل.',
  'mission.9.brief.problem': 'خمس أماكن بره المخيم لسه مش معروفة. نادية تقدر تدور فيهم، بس هي بتعمل اللي أوامرها بتقوله بس.',
  'mission.9.brief.goal': 'اكتب أوامر لنادية، واستلم النتيجة لما ترجع، واوصل للوادي البعيد.',
  'mission.9.brief.learn': 'التفويض: ادّي أمر، وكمّل شغل، واتعامل مع الرد بعدين ("when nadia returns:").',
  'mission.9.intro.0': 'نادية عارفة الأرض بره. دوس عليها واضغط «ادّي أوامر». هتروح المكان اللي كودك بيقولها عليه.',
  'mission.9.outro.0': 'الوادي كله بقى على الخريطة، وإنت ما مشيتش خطوة واحدة فيه. ده هو التفويض. الوادي بقى بتاعك!',

  'mission.obj.order-explore.text': 'مشكلة 1: محدش عارف فيه إيه بره. ابعت نادية لساحة القطر (rail yard)',
  'mission.obj.order-explore.howTo': 'اختار نادية وافتح «ادّي أوامر». تروح تستكشف فين الأول؟',
  'mission.obj.order-explore.hint.0': 'دوس على نادية واضغط «ادّي أوامر». اسحب بلوك "ابعت نادية تستكشف" تحت عند التشغيل، واختار "rail yard"، وبعدين دوس شغّل الأوامر.',
  'mission.obj.order-explore.hint.1': 'هي بتمشي بالراحة (وأبطأ بالليل بالكشاف بتاعها).',

  'mission.obj.order-bring.text': 'مشكلة 2: شافت خردة بس رجعت إيديها فاضية. خلّيها تجيبها',
  'mission.obj.order-bring.howTo': 'نادية لقت خردة بس رجعت إيديها فاضية. المفروض تشيل إيه معاها وهي راجعة؟',
  'mission.obj.order-bring.hint.0': 'ركّب بلوك "قول لنادية تجيب" ومختار "scrap" فوق بلوك الاستكشاف.',

  'mission.obj.order-when.text': 'مشكلة 3: "say nadia.found" بتقول "nothing". اسمع تقريرها لما ترجع',
  'mission.obj.order-when.howTo': 'راقب نادية لما تخرج وإمتى اللي لقيته بيتغيّر. إمتى المفروض تبلّغ عنه؟',
  'mission.obj.order-when.hint.0': 'أوامرك مش بتستنى نادية، فـ اللي لقيته بيفضل "nothing" بعد الاستكشاف علطول.',
  'mission.obj.order-when.hint.1': 'اسحب بلوك "لما نادية ترجع" وركّب جواه بلوك "قول نادية لقت إيه".',

  'mission.obj.find-mechanic.text': 'فيه حد متعطّل عند الجراج القديم (garage). ابعت نادية هناك',
  'mission.obj.find-mechanic.howTo': 'بص على الأماكن في «ادّي أوامر». أنهي واحد ممكن يكون فيه ميكانيكي؟',
  'mission.obj.find-mechanic.hint.0': 'اختار "garage" في بلوك الاستكشاف ودوس شغّل الأوامر.',

  'mission.obj.build-truck.text': 'الوادي البعيد بعيد أوي على المشي. ابني جراج وعربية الاستكشاف',
  'mission.obj.build-truck.actionLabel': 'ابني جراج',
  'mission.obj.build-truck.hint.0': 'ابني جراج (الميكانيكي جولز بيشتغل فيه)، وبعدين دوس عليه واضغط «ابني عربية الاستكشاف» (30 مادة + 4 أطقم تصليح).',

  'mission.obj.far-valley.text': 'نفس الكود، مكان جديد: ابعت نادية للوادي البعيد (far valley)',
  'mission.obj.far-valley.howTo': 'نادية بقى معاها عربية دلوقتي. تقدر تعيد استخدام أوامرك للمكان الجديد؟',
  'mission.obj.far-valley.hint.0': 'اختار "far valley" في بلوك الاستكشاف مع وجود بلوك "لما نادية ترجع" في مكانه.',

  'mission.obj.request-nadia-explore.text': 'طلب نادية: ابعت نادية تستكشف "far valley" واتعامل مع when nadia returns',
  'mission.obj.request-nadia-explore.howTo': 'طلب التفويض: ابعت نادية للوادي البعيد واتصرّف مع تقريرها لما ترجع.',
  'mission.obj.request-nadia-explore.hint.0': 'ابعتني أستكشف الوادي البعيد، وقرر تعمل إيه لما أرجع!',
  'mission.obj.request-nadia-explore.hint.1': 'طلب التفويض: ابعت نادية للوادي البعيد واتصرّف مع تقريرها لما ترجع.',

  // ── Side Requests ───────────────────────────────────────────────────────────
  'request.cart2.title': 'العربية اللي جنب الخردة',
  'request.cart2.text': 'صلّح Cart-2 شرق المركز. محتاجة طقم تصليح واحد.',
  'request.cart2.reward': 'المكتبة: البرامج الجماعية',
  'request.workshop.title': 'أطقم تصليح للمخيم',
  'request.workshop.text': 'ابني ورشة. بتحوّل المواد لأطقم تصليح.',
  'request.workshop.reward': 'ساكنين جداد (2)',
  'request.shelters.title': 'أوض للناس الجداد',
  'request.shelters.text': 'خلّص بناء مأويين (2).',
  'request.shelters.reward': 'ساكنين جداد (2)',
  'request.efficient.title': 'هدف الكفاءة',
  'request.efficient.text': 'العربيات توصل 30 مورد في يوم واحد جوه اللعبة.',
  'request.efficient.reward': 'طقمين تصليح (2)',
};
