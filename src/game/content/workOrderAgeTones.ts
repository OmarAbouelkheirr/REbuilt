/**
 * Age-adapted settler request phrasing for every work-order template (Chapters 1–9).
 * Same task, same simulation grading, same reward — phrasing and tone match the learner's age band.
 * Pure TypeScript: no React or Three.js.
 */
import type { AgeBand } from '../assistant/profile';
import type { VoiceLocale } from './campVoices';

export type WorkOrderAgeToneEntry = Record<AgeBand, Record<VoiceLocale, string>>;

export const WORK_ORDER_AGE_TONES: Readonly<Record<string, WorkOrderAgeToneEntry>> = {
  'gen-startup': {
    under_10: {
      ar: 'المولّد بيفصل يا بطل! ⚡ لازم نشغّل المركز الأول، وبعده النور، وبعده باقي الحاجات بالترتيب.',
      en: 'The generator keeps tripping! Start the Hub first, then the lights, then the rest in order.',
    },
    '10_13': {
      ar: 'المولّد بيفصل عشان كله بيشتغل مع بعض! شغّل المركز الأول، وبعده النور، وبعده باقي المخيم.',
      en: 'The generator trips when everything starts together! Turn on the Hub first, then lights, then the rest.',
    },
    '14_17': {
      ar: 'حمل المولّد زيادة عند التشغيل: رتّب الأحمال بالترتيب (المركز ← النور ← باقي المخيم) وماتشغّلش الكل دفعة واحدة.',
      en: 'Generator startup overload: sequence the loads (Hub → lights → camp) and avoid turning everything on at once.',
    },
    '18_plus': {
      ar: 'زيادة حمل بدء التشغيل: نفّذ تسلسل تشغيل متدرج (Hub → lamp → camp) وتجنّب أمر تشغيل الكل دفعة واحدة.',
      en: 'Startup overload: sequence power-on loads (Hub → lamp → camp) and avoid simultaneous full-load activation.',
    },
  },
  'pump-site': {
    under_10: {
      ar: 'الزرع هيحتاج مية قريب! يلا نبني مضخة مية ونخلّي Cart-1 تودّي لها خردة وترجع للمركز!',
      en: 'Crops will need water soon! Place a Water Pump and send Cart-1 with scrap, then back to the Hub!',
    },
    '10_13': {
      ar: 'قريب هنزرع والزرع محتاج مية! حط مضخة مياه من المتجر، وبرمج Cart-1 توصّل لها مواد وترجع للمركز.',
      en: 'We’ll farm soon and crops need water! Place a Water Pump from the Shop, then program Cart-1 to deliver materials and return to Hub.',
    },
    '14_17': {
      ar: 'محتاجين نجهّز موقع مضخة المياه قبل الزراعة: ضع المضخة وبرمج Cart-1 لنقل المواد من الخردة للموقع ثم العودة للمركز.',
      en: 'Prepare the Water Pump site before farming: place the pump and program Cart-1 to haul materials there and return to Hub.',
    },
    '18_plus': {
      ar: 'موقع مضخة المياه يتطلب توريد مواد: أنشئ الموقع وبرمج مسار Cart-1 (خردة ← جمع ← موقع المضخة ← تفريغ ← المركز).',
      en: 'Water Pump site requires materials: place site and route Cart-1 (scrap → pick up → site → drop → return to Hub).',
    },
  },
  'two-sites': {
    under_10: {
      ar: 'محتاجين نوصل خردة لمكانين بناء! خلّي Cart-1 تروح تكرّر المشوار وتودّي للاثنين!',
      en: 'Two building spots need scrap! Help Cart-1 repeat its trips to supply both!',
    },
    '10_13': {
      ar: 'عندنا موقعين بناء مستنيين مواد — استخدم تكرار عشان Cart-1 توصّل للاثنين من غير ما نعيد الكود.',
      en: 'Two building sites are waiting for materials — use a loop so Cart-1 supplies both cleanly.',
    },
    '14_17': {
      ar: 'موقعان للبناء بحاجة لمواد: استخدم حلقة تكرار في Cart-1 لتنفيذ عمليتي توصيل إلى مواقع البناء.',
      en: 'Two build sites need materials: use a loop in Cart-1 to complete deliveries to the building sites.',
    },
    '18_plus': {
      ar: 'توريد متكرر لموقعي بناء: نفّذ حلقة repeat في Cart-1 لإتمام عمليتي تسليم لمواقع البناء.',
      en: 'Multi-site delivery: implement a repeat loop in Cart-1 to complete two building-site drops.',
    },
  },
  'trip-counter': {
    under_10: {
      ar: 'عايزين نعرف Cart-1 راحت كام مشوار! علّمها تعدّ المشاوير وتقول الرقم بصوت عالي!',
      en: 'Let’s find out how many trips Cart-1 made! Teach it to count each trip and say the number!',
    },
    '10_13': {
      ar: 'عايزين نتابع شغل Cart-1: اعمل متغيّر يعدّ المشاوير ويزيد 1 بعد كل توصيلة ويقول العدد.',
      en: 'Let’s track Cart-1’s work: add a variable that counts each delivery and says the total.',
    },
    '14_17': {
      ar: 'أضف متغيّر عدّاد للرحلات في Cart-1 يبدأ من 0، يزيد بمقدار 1 مع كل رحلة، ويطبع القيمة بـ say.',
      en: 'Add a trip counter variable in Cart-1 initialized to 0, incremented per delivery, and printed with say.',
    },
    '18_plus': {
      ar: 'تتبع الرحلات: هيّئ عدّاداً بقيمة 0، زوّده بعد كل تفريغ، واطبعه عبر say (مع فحص امتلاء المركز عند الحاجة).',
      en: 'Trip telemetry: initialize counter to 0, increment per drop, and output via say.',
    },
  },
  'lamp-night': {
    under_10: {
      ar: 'الكشّاف بيفضل منوّر الصبح والورشة بتبقى ضلمة بالليل! خلّيه ينوّر بالليل ويطفي بالنهار!',
      en: 'The Floodlight stays ON during the day and leaves us dark at night! Make it turn ON at night and OFF by day!',
    },
    '10_13': {
      ar: 'يا بطل، الكشّاف بيضيّع كهربا بالنهار ويسيب الورشة ضلمة بالليل! برمجه ينوّر بالليل ويطفي بالنهار.',
      en: 'The Floodlight wastes power by day and leaves the workshop dark at night! Program it: ON at night, OFF by day.',
    },
    '14_17': {
      ar: 'الكشّاف يعمل بعكس المطلوب: اكتب قاعدة شرطية تشغّله عند is_night وتطفئه نهاراً (أو لو البطارية < 20%).',
      en: 'Floodlight control is inverted: write a conditional rule to turn ON when is_night and OFF by day (or battery < 20%).',
    },
    '18_plus': {
      ar: 'ضبط تحكم الكشّاف: تشغيل أثناء الليل (is_night)، إطفاء نهاراً، وإطفاء عند انخفاض البطارية دون 20%.',
      en: 'Floodlight control spec: ON when is_night, OFF during daytime, and OFF if battery < 20%.',
    },
  },
  'lamp-battery': {
    under_10: {
      ar: 'الكشّاف سحب البطارية كلها بالليل! خلّيه يطفي لو البطارية قربت تخلص حتى لو لسه ليل!',
      en: 'The Floodlight drained our whole battery at night! Make it turn OFF when battery gets low, even at night!',
    },
    '10_13': {
      ar: 'الكشّاف فضل منوّر لحد ما البطارية فضيت! زوّد شرط يطفيه لما البطارية تقل حتى لو الدنيا ليل.',
      en: 'The Floodlight stayed on and drained the battery! Add a rule to turn it OFF when battery is low, even at night.',
    },
    '14_17': {
      ar: 'البطارية بتتصفّى ليلاً بسبب الكشّاف: اشترط is_night مع حد أدنى للبطارية (10..40%) ليطفي تلقائياً عند 5%.',
      en: 'Night lighting drains the battery: combine is_night with a battery threshold (10..40%) so it shuts off at 5%.',
    },
    '18_plus': {
      ar: 'حماية البطارية للكشّاف: تشغيل ليلاً فقط عند battery_percent >= 10..40%، وإطفاء عند 5% أو نهاراً.',
      en: 'Battery guard spec: Floodlight ON at night only while battery_percent >= 10..40%, OFF at 5% and by day.',
    },
  },
  'farm-night-light': {
    under_10: {
      ar: 'الزرع بيبطأ بالليل في الضلمة! حط كشّاف جنب المزرعة وخلّيه ينوّر بالليل ويطفي الصبح!',
      en: 'Crops slow down in the dark! Put a Floodlight next to the Farm and make it turn ON at night!',
    },
    '10_13': {
      ar: 'المزرعة بتبطأ بالليل عشان الضلمة! حط كشّاف قريب منها (≤ 24م) وبرمجه ينوّر بالليل ويطفي بالنهار.',
      en: 'The Hydro Farm slows down in the dark! Place a Floodlight within 24m and program it ON at night, OFF by day.',
    },
    '14_17': {
      ar: 'إنتاج المزرعة ينخفض 50% في الظلام: ضع كشّافاً ضمن نطاق 24م وبرمجه بقاعدة is_night (تشغيل ليلاً وإطفاء نهاراً).',
      en: 'Darkness cuts Hydro Farm speed by 50%: place a Floodlight within 24m and program it with an is_night rule.',
    },
    '18_plus': {
      ar: 'تغطية إضاءة للمزرعة المائية: ضع كشّافاً ضمن نصف قطر 24م واضبطه للتشغيل ليلاً والإطفاء نهاراً.',
      en: 'Hydro Farm illumination spec: place Floodlight within 24m radius with night-ON / day-OFF control.',
    },
  },
  'workshop-materials': {
    under_10: {
      ar: 'الورشة محتاجة خامات عشان تعمل أطقم تصليح! خلّيها تصنع بس لما يكون فيه خامات كفاية!',
      en: 'The Workshop needs materials to craft Repair Kits! Make it craft only when there are enough materials!',
    },
    '10_13': {
      ar: 'الورشة لازم تتأكد إن فيه خامات كفاية قبل ما تصنع طقم تصليح! اكتب شرط يفحص الخامات الأول.',
      en: 'The Workshop should check for enough materials before crafting a Repair Kit! Add a condition for materials.',
    },
    '14_17': {
      ar: 'أضف شرطاً في كود الورشة لتصنيع طقم التصليح فقط عندما تتوفر خامات كافية، وتخطي التصنيع عند النقص.',
      en: 'Guard Workshop crafting with a materials threshold check so it crafts only when stock is sufficient.',
    },
    '18_plus': {
      ar: 'شرط تشغيل الورشة: نفّذ craft repair kit فقط عند استيفاء حد المواد المطلوب، وإلا تخطّ الدورة.',
      en: 'Workshop crafting guard: execute craft repair kit only when materials exceed threshold; skip otherwise.',
    },
  },
  'farm-route': {
    under_10: {
      ar: 'المزرعة طلّعت أكل! خلّي Cart-1 تودّي الأكل للمركز، ولو المركز اتملى تودّيه للمخزن!',
      en: 'The Farm grew food! Have Cart-1 take it to the Hub, or to the Warehouse if the Hub is full!',
    },
    '10_13': {
      ar: 'الأكل جاهز في المزرعة: برمج Cart-1 تودّيه للمركز، ولو المركز مليان تحوّل على المخزن.',
      en: 'Food is ready at the Farm: program Cart-1 to deliver to the Hub, or reroute to the Warehouse when Hub is full.',
    },
    '14_17': {
      ar: 'وجّه إمدادات المزرعة عبر شرط if hub is full: التوصيل للمخزن عند امتلاء المركز، وللمركز في الحالة العادية.',
      en: 'Route Farm supplies using if hub is full: deliver to Warehouse when full, otherwise to the Hub.',
    },
    '18_plus': {
      ar: 'توجيه إمدادات المزرعة: نفّذ تفريعاً شرطياً (if hub is full → warehouse، else → hub).',
      en: 'Farm supply routing: implement conditional dispatch (if hub is full → warehouse, else → hub).',
    },
  },
  'two-carts': {
    under_10: {
      ar: 'كل عربية ليها كود لوحدها وواحدة بتتلخبط! اعمل دالة واحدة شاطرة تشتغل للعربيتين!',
      en: 'Each cart has its own code and one keeps messing up! Make one smart function that works for BOTH carts!',
    },
    '10_13': {
      ar: 'بدل ما نكتب نفس الكود مرتين للعربيتين، اعمل دالة واحدة مشتركة بمعاملات وناديها لكل عربية.',
      en: 'Instead of duplicating code for two carts, write one shared function with parameters and call it for both.',
    },
    '14_17': {
      ar: 'وحّد منطق النقل للعربتين داخل دالة واحدة بمعاملات (source, dest) واستدعِها مرتين بدلاً من التكرار.',
      en: 'Eliminate duplicate cart code by defining one parameterized function and calling it for both routes.',
    },
    '18_plus': {
      ar: 'إعادة هيكلة النقل المشترك: عرّف دالة واحدة بمعاملات واستدعِها بوسائط مختلفة لخدمة العربتين.',
      en: 'Shared haul refactor: define a parameterized function and invoke it across both cart assignments.',
    },
  },
  'pump-power': {
    under_10: {
      ar: 'مضخة المية محتاجة كهربا عشان تشتغل! خلّيها تضخ مية لما الكهربا كويسة وتقف لو البطارية ضعيفة!',
      en: 'The Water Pump needs power to run! Make it pump water when power is good, and pause if battery is low!',
    },
    '10_13': {
      ar: 'احمي شبكة الكهربا: برمج مضخة المياه تضخ مية لما البطارية كافية وتقف لو البطارية نزلت.',
      en: 'Protect the power grid: program the Water Pump to run when battery is healthy and pause when battery is low.',
    },
    '14_17': {
      ar: 'أضف شرط طاقة لمضخة المياه: التشغيل عند كفاية البطارية والإيقاف عند انخفاضها لحماية الشبكة.',
      en: 'Add a power guard to the Water Pump: pump when battery is sufficient, pause when battery drops low.',
    },
    '18_plus': {
      ar: 'تحكم طاقة مضخة المياه: ضخ المياه فقط عند استيفاء عتبة البطارية، والإيقاف عند انخفاض الشحن.',
      en: 'Water Pump power spec: pump water only above the battery threshold; halt when battery is low.',
    },
  },
  'site-list': {
    under_10: {
      ar: 'فيه مبنيين جداد مستنيين خردة! حطهم في قائمة وخلّي Cart-1 تلف عليهم بحلقة واحدة!',
      en: 'Two new building spots need scrap! Put them in a list so Cart-1 visits both with one loop!',
    },
    '10_13': {
      ar: 'حطينا موقع مأوى وموقع بطاريات! اكتبهم في قائمة واستخدم حلقة for each عشان Cart-1 تموّلهم.',
      en: 'We placed a Shelter and Battery Bank site! Put them in a list and use a for each loop to supply them.',
    },
    '14_17': {
      ar: 'خزّن مواقع البناء الجديدة في قائمة ومرّ عليها بحلقة for each واحدة مع تجاوز المواقع المكتملة.',
      en: 'Store the new build sites in a list and iterate over them with a single for each loop, skipping finished sites.',
    },
    '18_plus': {
      ar: 'تمويل مواقع البناء بقائمة: عرّف مصفوفة مواقع وطبّق for each لتسليم المواد وتخطي المواقع المكتملة.',
      en: 'List-driven site supply: define a site list and iterate via for each, skipping completed sites.',
    },
  },
  'warehouse-full': {
    under_10: {
      ar: 'المخزن اتملى وCart-1 وقفت ومش عارفة تعمل إيه! حط try / on error وخلّيها تروح للمركز بدل ما تقف!',
      en: 'The Warehouse is full and Cart-1 got stuck! Wrap it in try / on error so it goes to the Hub instead!',
    },
    '10_13': {
      ar: 'المخزن اتملى وCart-1 عطلت! استخدم try / on error عشان تحوّل على المركز لو المخزن مليان.',
      en: 'The Warehouse filled up and Cart-1 crashed! Use try / on error to reroute to the Hub when it’s full.',
    },
    '14_17': {
      ar: 'عالج خطأ امتلاء المخزن بتغليف التفريغ داخل try / on error، والتحويل التلقائي إلى المركز مع تسجيل الحدث.',
      en: 'Catch Warehouse-full errors by wrapping unloading in try / on error, falling back to the Hub and logging it.',
    },
    '18_plus': {
      ar: 'معالجة خطأ امتلاء المخزن: غلّف عملية التفريغ بـ try / on error مع مسار بديل للمركز وتسجيل الخطأ.',
      en: 'Warehouse overflow fault handling: wrap drop in try / on error, reroute to Hub, and log the fault.',
    },
  },
  'warehouse-call': {
    under_10: {
      ar: 'المخزن قرب يفضى ومحدش واخد باله! خلّيه يبعت رسالة راديو وCart-1 ترد وتجيب له خردة!',
      en: 'The Warehouse is running low! Make it send a radio message so Cart-1 hears it and brings scrap!',
    },
    '10_13': {
      ar: 'المخزن بيفضى ومحدش حاسس! خلّيه يبعت رسالة على الراديو وبرمج Cart-1 تستجيب لما تسمعها.',
      en: 'Warehouse stock is low! Make it send a radio message and program Cart-1 to respond when it receives it.',
    },
    '14_17': {
      ar: 'اربط المخزن بـ Cart-1 عبر رسائل الراديو: يبعت المخزن إشعاراً عند النقص وتستجيب Cart-1 بحدث when.',
      en: 'Connect Warehouse and Cart-1 via radio messaging: emit an alert on low stock and handle it with when.',
    },
    '18_plus': {
      ar: 'مراسلة بين الوحدات: أرسل رسالة راديو عند انخفاض المخزون، واستجب لها في Cart-1 عبر معالج when.',
      en: 'Inter-entity messaging: broadcast low-stock alert from Warehouse and handle it in Cart-1 via a when handler.',
    },
  },
  'nadia-explore': {
    under_10: {
      ar: 'يلا نبعت نادية تستكشف الوادي البعيد! وقرّر تعمل إيه لما ترجع وتحكي لنا لقت إيه!',
      en: 'Let’s send Nadia to explore the far valley! And decide what to do when she comes back with news!',
    },
    '10_13': {
      ar: 'ابعت نادية تستكشف الوادي البعيد ("far valley")، واستخدم when nadia returns عشان تتصرف لما ترجع.',
      en: 'Send Nadia to explore "far valley" and use when nadia returns to handle her report.',
    },
    '14_17': {
      ar: 'فوّض نادية لاستكشاف "far valley" وتعامل مع نتيجتها فور عودتها عبر حدث when nadia returns.',
      en: 'Dispatch Nadia to explore "far valley" and process her result inside a when nadia returns block.',
    },
    '18_plus': {
      ar: 'تفويض استكشاف غير متزامن: استدعِ nadia.explore("far valley") وعالج النتيجة ضمن رد الاتصال when nadia returns.',
      en: 'Asynchronous scouting delegation: invoke nadia.explore("far valley") and handle completion via when nadia returns.',
    },
  },
};
