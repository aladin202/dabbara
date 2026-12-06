const R = window.RECIPES,
  app = document.querySelector("#app"),
  nav = document.querySelector("#nav");
let date = new Date(),
  tab = 0;
const key = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const add = (d, n) => {
  let x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const get = (id) => R.find((r) => r.id === id);
const dinners = [
  13, 12, 14, 26, 21, 17, 15, 23, 18, 24, 22, 20, 11, 25, 19, 16,
];
const index = (d) =>
  Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
      Date.UTC(2026, 11, 23)) /
      86400000,
  );
const mod = (n, m) => ((n % m) + m) % m;
const dinner = (d) =>
  Number(localStorage.getItem("meal:" + key(d))) ||
  dinners[mod(index(d), dinners.length)];
const meals = (d) => [27 + mod(index(d), 11), dinner(add(d, -1)), dinner(d)];
const week = (d) => add(d, -mod(d.getDay() + 1, 7));
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const nutrition = {
  11: [30, 710, 52],
  12: [35, 650, 42],
  13: [30, 650, 43],
  14: [35, 640, 48],
  15: [30, 620, 46],
  16: [30, 600, 40],
  17: [35, 610, 40],
  18: [50, 680, 44],
  19: [30, 590, 36],
  20: [30, 490, 30],
  21: [20, 520, 42],
  22: [20, 620, 40],
  23: [15, 480, 27],
  24: [20, 460, 44],
  25: [25, 580, 33],
  26: [30, 510, 24],
  27: [7, 380, 22],
  28: [10, 420, 35],
  29: [10, 400, 24],
  30: [5, 350, 26],
  31: [10, 430, 24],
  32: [10, 390, 25],
  33: [15, 450, 21],
  34: [5, 360, 15],
  35: [12, 420, 35],
  36: [12, 370, 19],
  37: [5, 290, 11],
};
function metrics(id) {
  let n = nutrition[id];
  return n
    ? '<div class="metrics" dir="ltr"><span>' +
        icon("time") +
        n[0] +
        " min</span><span>≈ " +
        n[1] +
        " kcal</span><span>≈ " +
        n[2] +
        " g prot.</span></div>"
    : "";
}
function dailySummary(ids) {
  const values = ids.map((id) => nutrition[id]);
  if (!values.every(Boolean)) return "";
  const calories = values.reduce((sum, value) => sum + value[1], 0);
  const protein = values.reduce((sum, value) => sum + value[2], 0);
  return (
    '<section class="summary daily"><div><small>وجبات اليوم • تقديرات</small>' +
    '<strong dir="ltr">' +
    calories +
    ' kcal</strong><span dir="ltr">' +
    protein +
    " g protéines · 3 repas</span></div>" +
    photo(dishPhotos[ids[2]]) +
    "</section>"
  );
}
function shoppingProgress(w) {
  let entries = Object.entries(totals(w)).filter(([k, q]) => need(k, q) > 0),
    done = entries.filter(
      ([k, q]) =>
        localStorage.getItem("buy:" + key(w) + ":" + k) === String(need(k, q)),
    ).length;
  return (
    '<section class="shopping-progress"><b>' +
    done +
    " / " +
    entries.length +
    ' produits cochés</b><div class="progress"><span style="width:' +
    (entries.length ? (100 * done) / entries.length : 100) +
    '%"></span></div></section>'
  );
}
function budgetSummary(w) {
  let target = Math.max(0, Number(localStorage.budget ?? 50) || 0),
    spent = Math.max(0, Number(localStorage.getItem("spent:" + key(w))) || 0);
  return (
    '<div class="summary budget-summary"><small>Budget restant</small><strong>' +
    (target - spent).toFixed(2) +
    ' €</strong><div class="progress"><span style="width:' +
    Math.min(100, target ? (spent / target) * 100 : spent ? 100 : 0) +
    '%"></span></div><small>' +
    spent.toFixed(2) +
    " € dépensés / " +
    target.toFixed(2) +
    " €</small></div>"
  );
}
const COOK_STEPS = {
  1: [
    "اخلط الكل، ثلث للتتبيلة وثلثين للتغليف.",
    "اخلط الكل وغطّس الدجاج. غطّي وخليه في الثلاجة 4 ساعات على الأقل، والأفضل ليلة كاملة.",
    "اخلط المكونات الجافة وزيد شوية تتبيلة باش تتكوّن كعيبات فارينة صغار. غلّف الدجاج في الفارينة، رجّعو للتتبيلة، وبعد للفارينة مرة ثانية واضغط مليح.",
    "سخّن زيت tournesol أو colza لـ175°C. اقلي بشوية قطع في كل مرة وحافظ على حرارة الزيت تقريباً 165–175°C. الأفخاذ تقريباً 6–8 دقايق والدبابز 10–12 دقيقة، حسب الحجم. لازم حرارة داخل الدجاج توصل 74°C على الأقل. صفّي على grille ورشّ شوية ملح وهو سخون.",
  ],
  2: [
    "قص البصلة شرائح رقيقة وقلّيها في شوية زبدة على نار متوسطة حتى تولّي ذهبية ومكرملة، وبعد نحّيها.",
    "سخّن مقلاة مليح. حط كويرات اللحم المفروم واضغط عليهم بقوة (smash burgers). طيّبهم مليح حتى يوصل وسط اللحم المفروم لـ71°C. حط شيدار فوق كل ستيك وخليه يذوب. حمّص خبز البرغر شوية في المقلاة.",
    "اخلط المايونيز والكاتشاب والموتارد والخيار المخلّل والبابريكا والملح والفلفل. ادهن الخبز بالصوص، زيد الستيكات بالشيدار والبصل المكرمل وسكّر البرغر.",
    "في كسرونة، ذوّب 30 غ زبدة وزيد الثوم المرحي لثواني من غير ما يتحرق. صبّ الكريمة، زيد البابريكا والأوريغانو والفلفل والملح والجبن والمعدنوس. حرّك على نار هادئة حتى الصوص يعقد شوية.",
    "صبّ صوص البارميزان والثوم في طبق غميق وقدّم مع البرغر المقصوص على اثنين وشوية فريت.",
  ],
  3: [
    "التحضير: قص البطاطا مكعبات 2سم، اغسلها ونشّفها مليح. قص الدجاج قطع 2–3سم، ونظّف اللوبيا وقص أطرافها. اخلط البهارات الناشفة وقسّمها بين البطاطا والدجاج، وزيد الملح والفلفل حسب الذوق. خصّص 5غ زيت للبطاطا و5غ للدجاج.",
    "البطاطا: سخّن Air Fryer على 200°C لمدة 3 دقايق. اخلط البطاطا بالزيت ونصف البهارات. طيّب 20–25 دقيقة في طبقة غير مكتظة، رجّ السلة كل 7–8 دقايق. إذا الكمية كبيرة طيّب على دفعات. البطاطا لازم تكون ذهبية وطرية من الداخل.",
    "اللوبيا: غلّي ماء في كسرونة، زيد اللوبيا وطيّب 8–12 دقيقة حسب السماكة حتى تولّي طرية مع شوية قرمشة. صفّيها وخليها مغطّاة. إذا مجمّدة اتبع تعليمات الكيس.",
    "الدجاج: تبّل بالنصف الباقي من البهارات. سخّن مقلاة واسعة على نار متوسطة إلى قوية، زيد الزيت وطيّب الدجاج على دفعات، حوالي 3–4 دقايق لكل جهة حسب الحجم، حتى يوصل وسط أغلظ قطعة لـ74°C. نقص النار، زيد 15غ زبدة و4 سنون ثوم مرحي ومعدنوس طازج، وقلّب آخر دقيقة من غير حرق الثوم. نحّي الدجاج لطبق نظيف.",
    "الصوص: في نفس المقلاة على نار هادئة، صب 200مل كريمة 12% وزيد 100غ جبن ail et fines herbes. حرّك 3–5 دقايق حتى يذوب ويولي ناعم. ما تخليش الصوص يغلي بقوة. إذا ثقال زيد شوية ماء. ذوق قبل زيادة الملح. تثبّت من حلالية الجبن.",
    "التقديم: قسّم الدجاج والبطاطا واللوبيا على 4 صحون. صب الصوص على الدجاج أو قدّمه على الجنب باش البطاطا تبقى كريسبي.",
  ],
  4: [
    "فوّح الكروفيت بـ4 سنون ثوم، الهريسة، البابريكا، القارص، الملح والفلفل ونصف الزيت. خليه 10–15 دقيقة في الثلاجة.",
    "اسلق السباغيتي في ماء مملّح واحتفظ بكاس صغير من ماء السلق.",
    "شوّح الكروفيت في مقلاة سخونة على دفعات، حوالي 2–3 دقايق لكل جهة حسب الحجم، حتى يولي معتم ويطيب. نحّيه.",
    "في نفس المقلاة زيد بقية الزيت والثوم والطماطم المعجونة وحرّك دقيقة. زيد 250مل كريمة في الأول وشوية ماء سلق، وبعد زيد حتى 50مل كريمة أخرى كان يلزم.",
    "زيد السباغيتي والجبن وحرّك على نار هادئة. رجّع الكروفيت ورشّ المعدنوس.",
  ],
  5: [
    "اخلط مكونات الخليطين كل على حدة.",
    "غمّس قطع الدجاج في السائل ثم الجاف، وكرّر للتغليف.",
    "اقْلِ على دفعات بزيت 170–175 درجة حتى تصل حرارة الداخل إلى 74 درجة مئوية.",
    "اتركها على شبكة ثم اقْلِ مرة ثانية مدة 2–3 دقائق للقرمشة.",
    "سخّن مكونات الصوص مع الثوم والزبدة 2–3 دقائق، ثم غلّف الدجاج بالصوص قبل التقديم.",
  ],
  6: [
    "جهّز المكونات: اغسل يديك، استعمل لوح تقطيع خاص بالدجاج النيّ، وما تغسلش الدجاج بالماء. قصّ أفخاذ الدجاج قطع عريضة متقاربة في الحجم حوالي 7–10سم، موش مكعّبات صغار.",
    "التتبيلة: اخلط الياوورت والزيت والقارص والثوم والتوابل حتى تتجانس. زيد الدجاج وقلّب حتى يتغطى الكل. غطّي وخليه في الثلاجة ساعتين على الأقل، والأفضل 4–8 ساعات.",
    "سخّن الفرن: 190°C بالهواء الدوّار (chaleur tournante) أو 200°C فرن عادي. ثبّت السيخ في نصف بصلة كقاعدة، وركّب الدجاج طبقات فوق بعضه مع ضغط خفيف، ثم نصف بصلة في الأعلى. لازم التركيبة تكون ثابتة وما تلمسش سقف الفرن أو السخّان. إذا ما عندكش سيخ ثابت، رتّب الدجاج في صينية بطبقات غير سميكة وعدّل وقت الطياب حسب السمك.",
    "الطياب: حطّ الشاورما وسط الفرن فوق صينية تجمع العصارة. الطياب للتركيبة العمودية حوالي 45–65 دقيقة حسب الحجم والسمك. راقب اللون بعد 35 دقيقة؛ إذا يتحمّر البرّا قبل الداخل، غطّيه برفق بورق ألمنيوم بعيد عن عناصر التسخين. استعمل ميزان حرارة الطعام في أغلظ منطقة خاصة الوسط: الدجاج لازم يوصل 74°C. ما تعتمدش على اللون أو الوقت وحدهم. بعد الطياب خليه يرتاح 5 دقايق ثم قصّه شرائح رقيقة.",
    "البصل المتبّل: أثناء الطياب، قصّ البصلة الحمراء شرائح رقيقة حوالي 2مم. اخلطها بالقارص والزيت والملح والسماق والمعدنوس. خلّيها 15–20 دقيقة في الثلاجة.",
    "الصوص الأبيض: اخلط الياوورت اليوناني والمايونيز والثوم والقارص والملح والفلفل. إذا ثقال زيد ماء بمغرفة صغيرة كل مرة حتى يسهل دهنه. ذوق وعدّل التتبيل، وخليه في الثلاجة.",
    "التركيب: سخّن الخبز في مقلاة ناشفة 20–30 ثانية لكل جهة، ادهنه بالصوص، زيد شرائح الدجاج والبصل المتبّل والخضرة الاختيارية. لفّ السندويتش وحمّصه دقيقة أو دقيقتين لكل جهة في مقلاة حتى يولي ذهبي.",
  ],
  7: [
    "تحضير الدجاج (10 دقايق): قصّ الدجاج مكعّبات متقاربة حوالي 2.5–3سم. حطّه في صحفة وزيد الملح والفلفل الأكحل والحار والثوم والبصل بودرة والبابريكا. قلّب مليح حتى تتغطى القطع. ما تغسلش الدجاج النيّ بالماء، ونظّف يديك وأدوات التقطيع بعده.",
    "طياب الدجاج (10–15 دقيقة): سخّن مقلاة واسعة على نار متوسطة إلى قوية دقيقتين. زيد الزيت و10غ من الزبدة. حط نصف الدجاج في طبقة واحدة، خليه 3–4 دقايق من غير تحريك برشا، وبعد قلّبه وطيّبه 3–4 دقايق أخرى أو حتى توصل أغلظ قطعة إلى 74°C من الداخل. نحّيه لطبق نظيف وعاود مع الباقي. ما تكدّسش المقلاة.",
    "صوص العسل والثوم (3 دقايق): نقص النار لهادئة. في نفس المقلاة ذوّب 20غ الزبدة الباقية وزيد 2 مغارف صغار ثوم مرحي؛ حرّك 30 ثانية. زيد 30غ عسل، وإذا الصوص ثقال زيد مغرفة كبيرة ماء. رجّع الدجاج وقلّبه دقيقة حتى يتغطى بالصوص، ثم نحّيه وغطّيه بخفة. ما تخليش العسل يتحرق.",
    "سلق المقرونة (8–10 دقايق حسب الكيس): غلّي حوالي 2.5 لتر ماء في كسرونة، زيد شوية ملح و220غ مقرونة. قبل ما تصفّيها، احتفظ بـ150مل ماء سلق. تنجم تبدأ تسخّن الماء وقت تحضير الدجاج.",
    "صوص الجبن (7–10 دقايق): في نفس المقلاة على نار هادئة إلى متوسطة، زيد مغرفة كبيرة ثوم مرحي وحرّك 30 ثانية في بقايا الصوص بلا ما يتحرق. صبّ 300مل حليب وزيد 160غ fromage à tartiner، وحرّك 2–3 دقايق حتى يولي ناعم. زيد الفلفل والبابريكا وجوزة الطيب، وذوق قبل زيادة الملح. نقص النار للحد الأدنى وزيد 100غ شيدار مبشور تدريجيًا مع التحريك. زيد المقرونة المصفّاة وقلّب دقيقة أو دقيقتين. إذا الصوص ثقال، زيد ماء السلق 20–30مل في كل مرة. إذا خفيف، خلّيه شوية على نار هادئة. ما تخليش صوص الجبن يغلي بقوة.",
    "التقديم: قسّم المقرونة على 4 صحون، زيد فوقها الدجاج مع شوية من صوص العسل والثوم، ورشّ المعدنوس. قدّم مباشرة.",
  ],
  8: [
    "سخّن الفرن مسبقًا على 160°C. فرّش قالب 20×20سم بورق الطياب وخلي الورق طالع شوية من الجوانب باش يسهل إخراج البراوني.",
    "في صحفة كبيرة اخلط 100غ فارينة و100غ سكر و80غ كاكاو مرّ و80غ حبيبات شوكولاتة.",
    "إذا العسل ثخين، سخّن 100غ عسل حوالي 20 ثانية في الميكروويف، أو في bain-marie، حتى يولي لين. لازم يكون دافي موش سخون برشا.",
    "زيد للعسل مغرفة صغيرة فانيليا و80مل زيت وحرّك. زيد العظمتين وحدة وحدة واخفق حتى يتجانس الخليط.",
    "صب الخليط السائل على المكونات الجافة تدريجيًا وحرّك حتى تختفي كتل الفارينة والكاكاو. الخليط ينجم يكون ثقيل. زيد قبضة البندق، كامل أو مكسّر قطع كبار، وقلّب.",
    "صب الخليط في القالب وسوّي السطح. الوصفة الأصلية تقول 45 دقيقة على 160°C، أما هذا ينجم ينشّف البراوني حسب الفرن. ابدأ راقب من 25–30 دقيقة: الأطراف تكون ماسكة والوسط متماسك شوية؛ عود خشب في الوسط يخرج عليه فتات رطب موش خليط سائل. إذا مازال نيّ، كمّل 5 دقايق كل مرة. ما تستناش العود يخرج ناشف تمامًا إذا تحب براوني طري.",
    "خلّيه يبرد في القالب 20–30 دقيقة على الأقل قبل القصّ، خاطر يتماسك كي يبرد. قصّه 4 حصص كبار أو 8 مربعات صغار.",
  ],
  9: [
    "حضّر الخضرة (حوالي 10 دقايق): اغسل الجزر والبطاطا والـcourgette والفطر. قشّر الجزر والبطاطا والبصل والثوم. قصّ البصل والثوم صغار، والجزر والبطاطا والـcourgette مكعبات حوالي 1–2سم. امسح الفطر أو اغسله بسرعة ونشّفه، ثم قصّه شرائح. اغسل 80غ العدس الأحمر في مصفاة حتى يصفى الماء.",
    "التشويح (6–8 دقايق): سخّن كسرونة على نار متوسطة، زيد مغرفة كبيرة زيت زيتونة والبصل وحرّك 3 دقايق حتى يذبل. زيد الثوم والفطر وحرّك 3–4 دقايق. ما تحمّرش الفطر برشا، خاطر نحبّوا بنّتو خفيفة.",
    "البهارات والخضرة (دقيقة): زيد الجزر والبطاطا والـcourgette والعدس المغسول. زيد الفلفل الأكحل والبابريكا والكركم والزعتر وجوزة الطيب والفلفل الأحمر الحار. حرّك دقيقة باش تتوزع البهارات، وما تخليهاش تتحرق.",
    "السلق (20–25 دقيقة): صبّ 800مل مرق خضرة حلال، وحرّك. كي يبدأ يغلي، نقص النار لمتوسطة-هادئة، غطّي الكسرونة وخلي فتحة صغيرة للبخار. حرّك من وقت لآخر، حتى الجزر والبطاطا يوليوا طريين بالشوكة والعدس يذوب. إذا نقص السائل برشا، زيد شوية ماء سخون.",
    "الميكساج: طفي النار وخلي الشوربة تهدأ 2–3 دقايق. استعمل mixeur plongeant داخل الكسرونة وميكسي مليح حتى تولّي ناعمة تمامًا. إذا تستعمل blender عادي، ما تعمّروش بسائل سخون وما تسكّروش بإحكام من غير تنفيس، وخدم على دفعات حسب تعليمات الجهاز. إذا تحبها حريرية أكثر، عدّيها في مصفاة دقيقة.",
    "الكريمة وتعديل القوام (2–3 دقايق): رجّعها على نار هادئة، زيد 100مل crème légère وحرّك دقيقتين من غير غليان قوي. إذا ثخينة، زيد ماء سخون 50مل كل مرة؛ إذا خفيفة، خليها تتبخّر شوية على نار هادئة. ذوق وعدّل الملح والحرّ حسب الرغبة.",
    "التقديم: قسّمها على 4 صحون وقدّم سخونة. تنجم تزيّن بشوية معدنوس أو قطرات كريمة، اختياري.",
  ],
  10: [
    "التتبيلة (10 دقايق): نحّي الدهون الزايدة من الدجاج. اخلط البهارات والعسل والطماطم المركّزة والقارص والزيت في صحفة. زيد الدجاج وقلّب مليح. غطّيه وحطّه في الثلاجة 30 دقيقة على الأقل، والأفضل ساعتين. ما تغسلش الدجاج النيّ ونظّف الأدوات بعده.",
    "الروز (15–20 دقيقة): اغسل الروز بالماء البارد 3–4 مرات. حطّه في كسرونة مع حوالي 300مل ماء أو حسب الكيس. خلّي الماء يغلي، نقص النار للحد الأدنى وغطّي. طيّب 10–12 دقيقة حسب الكيس، طفي النار وخليه مغطّى 5 دقايق ثم فرّق الحبات بالفورشيطة.",
    "تتبيل الروز (8 دقايق): ذوّب الزبدة على نار متوسطة إلى هادئة. زيد البصل المقصوص رقيق وحرّك 5 دقايق. زيد الملح والكركم والبابريكا والكمّون والأعشاب وحرّك 30–60 ثانية من غير حرق. زيد الروز الطايب، طفي النار وقلّب برفق.",
    "التبّولة (10 دقايق): اغسل المعدنوس ونشّفه وقصّه رقيق. نحّي الزريعة والماء الزايد من الطماطم وقصّها مكعّبات صغار. قصّ البصل الأخضر رقيق. اخلط مع الزيت والقارص والسماق والملح والفلفل الحار. حطّها في الثلاجة.",
    "الدجاج (25–30 دقيقة): سخّن الفرن مسبقًا على 200°C chaleur tournante. فرّش طبق فرن بورق طياب مناسب للحرارة ووزّع الدجاج في طبقة واحدة. طيّب 20–25 دقيقة ثم Grill مدة 3–5 دقايق مع المراقبة، خاطر العسل ينجم يتحرق. قبل Grill نحّي ورق الطياب إذا موش مناسب للحرارة المباشرة. تأكّد إنّ وسط أغلظ قطعة وصل 74°C على الأقل. خليه يرتاح 5 دقايق ثم قصّه شرائح.",
    "الصوص (5 دقايق): اخلط الياغورت والمايونيز والثوم والهريسة والبابريكا والبصل بودرة والقارص. زيد الحليب المركّز تدريجيًا مع التحريك. ذوق وعدّل الملح والحرّ. حطّه في الثلاجة حتى التقديم. ما يستحقّش طياب.",
    "التقديم: قسّم الروز على 4 صحون، حط الدجاج فوقه والتبّولة على الجنب وصبّ شوية صوص فوق الدجاج والروز.",
  ],
  11: [
    "قصّ الدجاج مكعبات صغار والشومبينيون شرائح والبصل والثوم رقيق. تبّل الدجاج بنصف الملح والفلفل الأكحل والبابريكا والثوم المرحي.",
    "غلّي 2 لتر ماء مع 10غ ملح. طيّب المقرونة حسب الوقت المكتوب على الباكو. قبل التصفية خلّي 100مل من ماء الطياب على جنب.",
    "سخّن الزيت في مقلاة على نار 7/9. قلّي الدجاج 6–8 دقايق مع التقليب حتى يوصل داخله لـ74°C. نحّيه وحطّه في صحن نظيف.",
    "نقص النار لـ5/9، زيد الزبدة والبصل وقلّي دقيقتين. زيد الشومبينيون وطيّب 5 دقايق. زيد الثوم وحرّك 30 ثانية.",
    "زيد الكريمة وبقية الملح والفلفل والـPersil. نقص النار لـ3/9 وخلّي الصوص 3 دقايق.",
    "رجّع الدجاج وزيد المقرونة والجبن المبشور. خلّط دقيقتين. إذا الصوص ثقيلة زيد شوية من ماء المقرونة.",
  ],
  12: [
    "قصّ البصل والثوم رقيق وارحي السفنارية. السفنارية تعطي حلاوة طبيعية للصوص.",
    "سخّن الزيت في مقلاة على نار 6/9. زيد البصل والسفنارية وقلّي 3 دقايق. زيد الثوم وحرّك 30 ثانية.",
    "طلّع النار لـ7/9 وزيد اللحم المفروم. فتّته بالمغرفة وقلّيه 5–6 دقايق. زيد معجون الطماطم وحرّك دقيقة.",
    "زيد الطماطم المعلّبة والتوابل و50مل ماء. نقص النار لـ3/9 وخلّي الصوص تطيب 12–15 دقيقة من غير غطاء، مع التحريك من وقت لوقت. اللحم المفروم يلزم يوصل لـ71°C على الأقل.",
    "بالتوازي مع الصوص، غلّي 2 لتر ماء مع 10غ ملح. طيّب الـSpaghetti حسب الوقت المكتوب على الباكو. خلّي 100مل من ماء الطياب قبل التصفية.",
    "زيد المقرونة للصوص وخلّط دقيقة على نار هادئة. إذا الصوص ثقيلة، زيد شوية من ماء المقرونة. قسّمها على حصّتين وزيد الجبن فوقهم.",
  ],
  13: [
    "قصّ الدجاج مكعبات 2–3 صم والبصل والثوم رقيق. تبّل الدجاج بمغرفة صغيرة كاري والبابريكا والثوم المرحي والفلفل الأكحل وربع مغرفة صغيرة ملح.",
    "اغسل الروز بالماء البارد 3 مرات وصفّيه. غلّي 300مل ماء مع ربع مغرفة صغيرة ملح. زيد الروز وغطّي الكسرونة. نقص النار لـ2/9 وخلّيه يطيب 10–12 دقيقة. طفّي النار وخلّيه مغطّى 5 دقايق، وبعد فرّق الحبات بالفرشيطة.",
    "بالتوازي مع الروز، سخّن الزيت في مقلاة على نار 7/9. قلّي الدجاج 6–8 دقايق مع التقليب حتى يوصل داخله لـ74°C. نحّيه وحطّه في صحن نظيف.",
    "نقص النار لـ5/9، زيد الزبدة والبصل وقلّي 3 دقايق. زيد الثوم وبقية الكاري والكركم وحرّك 30 ثانية.",
    "زيد الكريمة و50مل ماء وبقية الملح. نقص النار لـ3/9 ورجّع الدجاج. خلّي الصوص تطيب 4–5 دقايق مع التحريك من غير ما تغلي بقوة. قدّم الدجاج والصوص فوق الروز.",
  ],
  14: [
    "قصّ البطاطا مكعبات وخلّطها بـ10مل زيت ونصف التوابل. طيّبها في Air Fryer على 190°C مدة 20–25 دقيقة وحرّكها في وسط الطياب.",
    "تبّل الدجاج ببقية التوابل وقلّيه في 5مل زيت على نار 7/9 مدة 3–4 دقايق لكل جهة.",
    "حطّ الدجاج في طبق فرن وصبّ الكريمة والجبن فوقه. دخّله للفرن المسخّن مسبقًا على 200°C مدة 8–12 دقيقة حتى يذوب الجبن ويوصل داخل الدجاج لـ74°C. قدّمه مع البطاطا.",
  ],
  15: [
    "اغسل الروز وطيّبه في 300مل ماء على نار 2/9 مدة 10–12 دقيقة وبعد ريّحه 5 دقايق.",
    "قصّ الدجاج مكعبات وتبّله بالفلفل والبابريكا. سخّن نصف الزيت على نار 7/9 وقلّيه 6–8 دقايق حتى يوصل لـ74°C. نحّيه على جنب.",
    "زيد الخضرة وقلّيها 5–7 دقايق حتى يتبخّر الماء. زيد الثوم وحرّك 30 ثانية.",
    "فرّغ بلاصة في المقلاة وزيد بقية الزيت والعظم وحرّك حتى يطيب. رجّع الدجاج وزيد الروز والصوجا وخلّط 3 دقايق على نار 7/9. ما تزيدش الملح قبل ما تذوق.",
  ],
  16: [
    "قصّ البطاطا وخلّطها بنصف الزيت وشوية ملح وثوم مرحي. طيّبها في Air Fryer على 200°C مدة 20–25 دقيقة.",
    "نشّف الستيك بورق المطبخ وتبّله بالملح. سخّن المقلاة على نار 8/9 مع بقية الزيت. طيّبه 3–5 دقايق لكل جهة حسب السمك. للستيك الكامل استهدف 63°C داخليًا على الأقل مع راحة 3 دقايق.",
    "نحّي الستيك ونقص النار لـ4/9. زيد الزبدة والفلفل وحرّك 30 ثانية. زيد الكريمة وخلّيها 3–5 دقايق حتى تعقد.",
    "اقتصاديًا: خليه وجبة مرة في الأسبوع.",
  ],
  17: [
    "اخلط اللحم بنصف البصلة المرحية والتابل والكروية ونصف الملح والفلفل. كوّر 10 كويرات متساوية.",
    "سخّن الزيت على نار 7/9 وحمّر الكفتة 4–5 دقايق مع التقليب وبعد نحّيها. نقص النار لـ5/9 وزيد بقية البصل والثوم. بعد دقيقتين زيد معجون الطماطم والطماطم المعلّبة وبقية التوابل و50مل ماء.",
    "رجّع الكفتة وغطّي المقلاة وخلّيها 12–15 دقيقة على نار 3/9 حتى يوصل داخل الكفتة لـ71°C. بالتوازي طيّب الروز في 280مل ماء مدة 10–12 دقيقة وبعد ريّحه 5 دقايق.",
  ],
  18: [
    "سخّن الفرن على 200°C. قشّر البطاطا وقصّها دوائر 3–4 مم. اسلقها في ماء يغلي 8–10 دقايق وصفّيها.",
    "قلّي البصل في الزيت على نار 6/9 دقيقتين. زيد الثوم واللحم والتوابل وطيّب 6–8 دقايق حتى يوصل اللحم لـ71°C.",
    "في طبق الفرن حطّ طبقة بطاطا وطبقة لحم وبعد بقية البطاطا. صبّ الكريمة والجبن. دخّل الطبق 20–25 دقيقة حتى تتحمّر الجبنة وتطرى البطاطا.",
  ],
  19: [
    "قصّ البطاطا مكعبات وخلّطها بـ10مل زيت وشوية توابل. طيّبها في Air Fryer على 190°C مدة 20–25 دقيقة.",
    "تبّل السلمون ببقية الزيت والقارص والثوم والتوابل. في آخر 10–12 دقيقة زيد السلمون إذا عندك بلاصة كافية، وإلا طيّبه وحده على 180°C مدة 10–14 دقيقة حتى يوصل لـ63°C داخليًا.",
    "اسلق الخضرة 6–8 دقايق وصفّيها. قدّم الكل مع شوية قارص. السلمون المجمّد ينجم يكون أرخص؛ ذوّبه في الثلاجة قبل الطياب.",
  ],
  20: [
    "اغسل البطاطا واثقبها بالفرشيطة في عدة بلايص. طيّبها في الميكروويف على 800W مدة 10–15 دقيقة واقلبها في وسط الوقت. تأكّد اللي السكينة تدخل بسهولة.",
    "قصّ كل بطاطا بالطول وفرّغ شوية من داخلها. اخلط البطاطا اللي فرّغتها بالتن والـFromage blanc والتوابل ونصف الجبن. عمّر البطاطا بالخليط وزيد بقية الجبن. حطّها في Air Fryer على 190°C مدة 5–7 دقايق.",
  ],
  21: [
    "قصّ الدجاج شرائح وتبّله بالتوابل. قلّيه في الزيت على نار 7/9 مدة 6–8 دقايق حتى يوصل لـ74°C.",
    "اخلط الياغورت بالقارص وشوية ثوم مرحي. سخّن الـTortillas في مقلاة ناشفة 20 ثانية لكل جهة. حطّ الصوص والسلاطة والطماطم والدجاج والجبن. سكّر الـWrap وحمّره على نار 5/9 دقيقة لكل جهة.",
    "حضّر الحصّة الثانية غدوة وخزّن المكونات منفصلين باش الخبز ما يترطّبش.",
  ],
  22: [
    "قصّ البصل والفلفل رقيق. سخّن الزيت على نار 6/9 وقلّي الخضرة 3 دقايق. زيد اللحم والتوابل وطيّب 6–8 دقايق حتى يوصل لـ71°C.",
    "حطّ Tortilla في مقلاة ناشفة على نار 5/9. حطّ الجبن واللحم على نصفها وسكّرها. طيّبها 2–3 دقايق لكل جهة حتى يذوب الجبن وتولي مقرمشة. عاود للثانية.",
  ],
  23: [
    "قصّ الشومبينيون والبصل. سخّن الزيت على نار 6/9 وقلّي البصل دقيقتين. زيد الشومبينيون وطيّب 5–6 دقايق حتى يتبخّر الماء.",
    "اخفق العظم بالملح والفلفل والـPersil. نقص النار لـ3/9 وصبّ العظم فوق الخضرة. زيد الجبن وغطّي المقلاة 3–5 دقايق حتى يشدّ العظم بالكامل. قدّمها مع الخبز.",
  ],
  24: [
    "قصّ الخبز مكعبات وحمّره في Air Fryer على 180°C مدة 4–6 دقايق. تبّل الدجاج بالملح والفلفل والبابريكا وقلّيه في الزيت على نار 7/9 مدة 6–8 دقايق حتى يوصل لـ74°C.",
    "اخلط الياغورت والمايونيز والموتارد والقارص والثوم المرحي للصوص. اغسل السلاطة ونشّفها. حطّ السلاطة والدجاج والخبز المحمّص والجبن والصوص. خزّن مكونات غدوة منفصلين خاصة الصوص والخبز.",
  ],
  25: [
    "طيّب الروز في 300مل ماء 10–12 دقيقة. برّده بسرعة في طبق واسع ونظيف. اسلق العظم 10 دقايق من وقت غليان الماء وبعد حطّه في ماء بارد وقشّره.",
    "قصّ الخيار والطماطم والعظم. صفّي التن والذرة. اخلط المكونات وزيد الزيت والقارص والملح والفلفل. حطّ حصّة غدوة في الثلاجة خلال ساعة من طياب الروز واستهلكها خلال 24 ساعة.",
  ],
  26: [
    "اغسل العدس وقصّ الخضرة مكعبات صغار. سخّن الزيت في كسرونة على نار 6/9. قلّي البصل 3 دقايق وزيد الثوم 30 ثانية. زيد معجون الطماطم والتوابل وحرّك دقيقة.",
    "زيد العدس والخضرة والماء. كي يغلي نقص النار لـ3/9 وغطّي جزئيًا. خلّيها تطيب 20–25 دقيقة مع التحريك من وقت لوقت. ارحيها بالـMixeur وقدّمها مع الخبز.",
    "فطور الصباح — وصفات مالحة من غير سكر مضاف",
  ],
  27: [
    "اخفق العظم بالملح والفلفل. ذوّب الزبدة في مقلاة على نار 3/9. صبّ العظم وحرّك ببطء 2–4 دقايق حتى يشدّ. زيد الجبن في الآخر وقدّم مع الخبز المحمّص.",
  ],
  28: [
    "اخفق العظم وزيد التن والتوابل. سخّن الزيت على نار 4/9. صبّ الخليط وطيّبه 3–4 دقايق. اقلبه بحذر وكمّل دقيقة ولا دقيقتين حتى يطيب بالكامل.",
  ],
  29: [
    "حمّر الخبز في Grille-pain. سخّن الزيت على نار 4/9 وطيّب العظم 4–5 دقايق حتى يشدّ البياض والصفار. حطّ الجبن فوق العظم وغطّي المقلاة دقيقة. حطّ العظم فوق الخبز.",
  ],
  30: [
    "اخلط التن بالجبن الطري والقارص والفلفل. قصّ الخيار شرائح. عمّر الخبز بالخليط والخيار. ما يستحقّ حتى طياب.",
  ],
  31: [
    "اخفق العظم والتوابل. طيّبه في الزيت على نار 4/9 مدة 3–4 دقايق. حطّ العظم والجبن وسط الـTortilla وسكّرها. حمّرها في مقلاة ناشفة دقيقة لكل جهة.",
  ],
  32: [
    "ادهن داخل الخبز بالجبن الطري. حطّ الجامبون والجبن وسكّر الساندويتش. ادهن الخارج بشوية زبدة. حطّه في Air Fryer على 180°C مدة 5–7 دقايق واقلبه في وسط الوقت.",
  ],
  33: [
    "حمّر الخبز. اهرس الأفوكادو بالفرشيطة وزيد القارص والتوابل. اسلق العظم 10 دقايق من وقت غليان الماء. ادهن الخبز بالأفوكادو وحطّ فوقه العظم مقصوص. خلّي نصف الأفوكادو الآخر في الثلاجة مغطّى وممسوح بشوية قارص واستعمله غدوة.",
  ],
  34: [
    "حمّر الخبز وصبّ عليه زيت الزيتونة. زيد الجبن والـOrigan. اختياريًا دخّله للـAir Fryer دقيقتين على 180°C باش يذوب الجبن.",
  ],
  35: [
    "اسلق العظم 10 دقايق من وقت غليان الماء. برّده وقشّره. حطّ التن في صحن وزيد الزيت والقارص والفلفل. قدّم الكل مع الخبز.",
  ],
  36: [
    "قصّ البصل والطماطم رقيق. قلّي البصل في الزيت على نار 5/9 دقيقتين. زيد الطماطم وطيّب 3 دقايق حتى ينقص الماء. اخفق العظم بالتوابل وصبّه فوق الخضرة. نقص النار لـ3/9 وغطّي المقلاة 3–5 دقايق حتى يطيب العظم.",
  ],
  37: [
    "حمّر الخبز وادهنه بالجبن الطري. قصّ الخيار شرائح وحطّه فوق الجبن. زيد الزيت والفلفل والـPersil. إذا ما يشبّعكش زيد عظمة مسلوقة.",
    "قواعد الحفظ للوجبات الكل:",
    "حصّة غدوة تتحطّ في علبة مسكّرة في الثلاجة على 4°C أو أقل خلال ساعتين. الروز يلزم يتبرّد ويتحطّ في الثلاجة خلال ساعة ويتاكل خلال 24 ساعة. سخّن الوجبات السخونة مليح مرة واحدة حتى توصل لـ74°C. فطور الصباح حضّره طازج. نوّع بين التن والعظم والدجاج وما تاكلش التن كل يوم.",
  ],
};
let cookingIndex = 0;
let cookTimer = null;
let cookDeadline = 0;
let cookRemaining = 0;
let cookActions = new Set();
let recipeChecks = new Set();
let recipeOrigin = null;

function stopCookTimer() {
  clearInterval(cookTimer);
  cookTimer = null;
}

function displayCookTimer() {
  const el = document.querySelector("#cook-clock");
  if (el)
    el.textContent =
      Math.floor(cookRemaining / 60) +
      ":" +
      String(cookRemaining % 60).padStart(2, "0");
}

function resetCookTimer() {
  stopCookTimer();
  cookRemaining = 0;
  displayCookTimer();
  const status = document.querySelector("#timer-status");
  if (status) status.textContent = "";
}

function runCookTimer(seconds) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 359999) return;
  resetCookTimer();
  cookDeadline = Date.now() + seconds * 1000;
  function tick() {
    cookRemaining = Math.max(0, Math.ceil((cookDeadline - Date.now()) / 1000));
    displayCookTimer();
    if (!cookRemaining) {
      stopCookTimer();
      document.querySelector("#timer-status").textContent = "Temps écoulé";
    }
  }
  cookTimer = setInterval(tick, 250);
  tick();
}

function setView(view) {
  app.dataset.view = view;
  nav.hidden = document.querySelector("#brand").hidden = Boolean(view);
}

function recipeHero(id, handler, backLabel, compact = false) {
  return (
    '<div class="hero ' +
    (compact ? "tall" : "") +
    '">' +
    photo(dishPhotos[id]) +
    '<button class="back-recipe" aria-label="' +
    backLabel +
    '" onclick="' +
    handler +
    '">' +
    icon("back") +
    "</button></div>"
  );
}

function focusScreen() {
  window.scrollTo(0, 0);
  app.querySelector("h1")?.focus({ preventScroll: true });
}

function startCooking(id) {
  cookingIndex = 0;
  cookActions = new Set();
  resetCookTimer();
  cookingScreen(id);
}

function cookingScreen(id) {
  resetCookTimer();
  setView("cook");
  const steps = COOK_STEPS[id];
  const i = cookingIndex;
  const actions = steps[i].split(/(?<=[.!؟])\s+/).filter(Boolean);
  const last = i === steps.length - 1;
  app.innerHTML =
    recipeHero(id, "recipe(" + id + ")", "Retour à la recette", true) +
    '<section class="cook-stage"><div dir="ltr"><small>Mode Cuisine · Étape ' +
    (i + 1) +
    " / " +
    steps.length +
    '</small><div class="cook-progress" role="progressbar" aria-label="Étapes" aria-valuenow="' +
    (i + 1) +
    '" aria-valuemax="' +
    steps.length +
    '"><span style="width:' +
    (100 * (i + 1)) / steps.length +
    '%"></span></div></div>' +
    '<h1 tabindex="-1"><bdi>' +
    esc(recipeTitle(get(id))) +
    "</bdi></h1>" +
    actions
      .map((action, j) => {
        const actionKey = i + ":" + j;
        return (
          '<label class="recipe-check"><input data-action="' +
          actionKey +
          '" type="checkbox" ' +
          (cookActions.has(actionKey) ? "checked" : "") +
          "><span><bdi>" +
          esc(action) +
          "</bdi></span></label>"
        );
      })
      .join("") +
    '<details class="cook-ingredients"><summary>المقادير</summary>' +
    recipeBody(get(id).body, true) +
    "</details>" +
    '<form class="cook-timer" dir="ltr"><label for="cook-minutes">Minuteur manuel</label><strong id="cook-clock">0:00</strong>' +
    '<div class="timer-input"><input id="cook-minutes" type="number" min="1" max="5999" value="5" required> min' +
    '<button type="submit" class="gold">Démarrer</button><button type="button" onclick="stopCookTimer()">Arrêter</button>' +
    '<button type="button" onclick="resetCookTimer()">Réinitialiser</button></div>' +
    '<div class="timer-presets">' +
    [1, 3, 5, 10, 15, 20]
      .map(
        (minutes) =>
          '<button type="button" onclick="runCookTimer(' +
          minutes * 60 +
          ')">' +
          minutes +
          " min</button>",
      )
      .join("") +
    '</div><small id="timer-status" role="status"></small></form>' +
    '<div class="quicklinks"><button ' +
    (i === 0 ? "disabled" : "") +
    ' onclick="cookingIndex--;cookingScreen(' +
    id +
    ')">السابق</button><button class="gold" onclick="' +
    (last ? "recipe(" + id + ")" : "cookingIndex++;cookingScreen(" + id + ")") +
    '">' +
    (last ? "تمّ" : "التالي") +
    "</button></div></section>";
  app.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    runCookTimer(app.querySelector("#cook-minutes").valueAsNumber * 60);
  };
  app.querySelectorAll("[data-action]").forEach((input) => {
    input.onchange = () =>
      updateCheck(cookActions, input.dataset.action, input.checked);
  });
  focusScreen();
}

function updateCheck(set, key, checked) {
  if (checked) set.add(key);
  else set.delete(key);
}

function recipeTitle(recipe) {
  return recipe.name.replace(/\p{Extended_Pictographic}/gu, "").trim();
}

function recipeBody(source, ingredientsOnly = false) {
  let mode = "intro";
  let step = 0;
  let check = 0;
  let tiles = [];
  const parts = [];
  const heading =
    /^(المقادير[^:：]*|طريقة التحضير|التحضير|طريقة الطياب|التوابل|خلطة التوابل|التتبيلة|التغليف الكريسبي|صوص[^:：]*|نصائح[^:：]*|تنبيهات الحلال|ملاحظات الحلال|الحفظ|التقديم|القلي)\s*[:：]\s*(.*)$/;
  const instruction =
    /^(اخلط|حط|سخّن|قص|غطّ|زيد|ذوّب|فوّح|طيّب|اغسل|ادهن|تبّل|اسلق|قلّي|حمّر|اخفق|رشّ|اترك|اقْلِ|جهّز|صبّ|اغلي|قطّع)/;
  function checkbox() {
    const index = String(check++);
    return (
      '<input type="checkbox" data-recipe-check="' +
      index +
      '" ' +
      (recipeChecks.has(index) ? "checked" : "") +
      ">"
    );
  }
  function flushTiles() {
    if (tiles.length)
      parts.push('<div class="ingredient-grid">' + tiles.join("") + "</div>");
    tiles = [];
  }
  function ingredientLine(line) {
    for (const text of line.split(/[؛;]|[،,](?!\d)/)) {
      const value = text.trim();
      if (!value) continue;
      tiles.push(
        '<label class="recipe-check ingredient">' +
          photo(ingredientPhoto(value)) +
          "<bdi>" +
          esc(value) +
          "</bdi>" +
          (ingredientsOnly ? "" : checkbox()) +
          "</label>",
      );
    }
  }
  function instructionLine(line) {
    flushTiles();
    if (ingredientsOnly) return;
    parts.push(
      '<label class="step"><span class="step-number">' +
        ++step +
        "</span><span><bdi>" +
        esc(line) +
        "</bdi></span>" +
        checkbox() +
        "</label>",
    );
  }
  for (const raw of source.split(/\n+/)) {
    const line = raw.trim();
    if (!line || /^━+$/.test(line)) continue;
    const numbered = line.match(/^(\d+)[.)-]\s*(.+)$/);
    const match = line.match(heading);
    if (numbered) {
      mode = "steps";
      instructionLine(numbered[2]);
    } else if (match || /[:：]$/.test(line)) {
      flushTiles();
      const title = match?.[1] || line.slice(0, -1);
      mode = /^(المقادير|التوابل|خلطة|التتبيلة|التغليف|صوص)/.test(title)
        ? "ingredients"
        : /^(طريقة|التحضير|القلي)/.test(title)
          ? "steps"
          : "notes";
      if (!ingredientsOnly || mode === "ingredients")
        parts.push("<h3>" + esc(title) + "</h3>");
      if (match?.[2]) {
        if (mode === "ingredients" && !instruction.test(match[2]))
          ingredientLine(match[2]);
        else if (mode === "steps") instructionLine(match[2]);
        else if (!ingredientsOnly)
          parts.push("<p><bdi>" + esc(match[2]) + "</bdi></p>");
      }
    } else if (mode === "ingredients" && !instruction.test(line)) {
      ingredientLine(line);
    } else if (mode === "steps") {
      instructionLine(line);
    } else {
      flushTiles();
      if (!ingredientsOnly) parts.push("<p><bdi>" + esc(line) + "</bdi></p>");
    }
  }
  flushTiles();
  return parts.join("");
}

function closeRecipe() {
  const origin = recipeOrigin;
  recipeOrigin = null;
  render();
  if (origin) {
    window.scrollTo(0, origin.scroll);
    document
      .querySelectorAll("[data-open-recipe]")
      [origin.index]?.focus({ preventScroll: true });
  }
}

function recipe(id) {
  stopCookTimer();
  if (!app.dataset.view) {
    recipeOrigin = {
      scroll: window.scrollY,
      index: [...app.querySelectorAll("[data-open-recipe]")].indexOf(
        document.activeElement,
      ),
    };
    recipeChecks = new Set();
  }
  setView("recipe");
  const r = get(id);
  app.innerHTML =
    recipeHero(id, "closeRecipe()", "Retour") +
    '<section class="recipe-detail"><small>وصفة <bdi>' +
    id +
    " / " +
    R.length +
    "</bdi></small>" +
    '<h1 tabindex="-1"><bdi>' +
    esc(recipeTitle(r)) +
    "</bdi></h1>" +
    metrics(id) +
    '<div class="recipe-body">' +
    recipeBody(r.body) +
    "</div></section>" +
    '<div class="cook-dock"><button class="cook-launch" onclick="startCooking(' +
    id +
    ')">' +
    icon("steam") +
    " Start Cooking</button></div>";
  app.querySelectorAll("[data-recipe-check]").forEach((input) => {
    input.onchange = () =>
      updateCheck(recipeChecks, input.dataset.recipeCheck, input.checked);
  });
  focusScreen();
}

const recipeCategories = {
  all: ["الكل", "grid"],
  breakfast: ["فطور", "steam", [27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37]],
  chicken: ["دجاج", "steam", [1, 3, 5, 6, 7, 10, 11, 13, 14, 15, 21, 24]],
  meat: ["لحم", "stock", [2, 12, 16, 17, 18, 22]],
  fish: ["سمك", "fish", [4, 19, 20, 25]],
  other: ["أخرى", "grid", [8, 9, 23, 26]],
};
let recipeFilter = "all";
let recipeQuery = "";

function filterRecipes(category) {
  recipeFilter = category;
  app.querySelectorAll(".recipe-filters button").forEach((button) => {
    const active = button.dataset.cat === category;
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const query = recipeQuery.trim().toLowerCase();
  const order = [1, 32, 13, 18];
  const recipes = [
    ...order.map(get),
    ...R.filter((r) => !order.includes(r.id)),
  ];
  app.querySelector("#recipeGrid").innerHTML =
    recipes
      .filter(
        (r) =>
          (category === "all" ||
            recipeCategories[category][2].includes(r.id)) &&
          r.name.toLowerCase().includes(query),
      )
      .map(
        (r) =>
          '<button class="gallery-card" data-open-recipe onclick="recipe(' +
          r.id +
          ')">' +
          photo(dishPhotos[r.id]) +
          '<span class="gallery-title"><bdi>' +
          esc(recipeTitle(r)) +
          "</bdi></span>" +
          metrics(r.id) +
          "</button>",
      )
      .join("") || '<p role="status">ما فماش وصفات</p>';
}

function recipeGallery() {
  return (
    '<h1 dir="ltr">Recettes</h1><label class="search-wrap" dir="ltr">' +
    icon("search") +
    '<input id="recipeSearch" type="search" aria-label="Rechercher une recette" placeholder="Rechercher une recette…" value="' +
    esc(recipeQuery) +
    '"></label><div class="recipe-filters">' +
    Object.entries(recipeCategories)
      .map(
        ([key, [label, glyph]]) =>
          '<button data-cat="' +
          key +
          '" onclick="filterRecipes(this.dataset.cat)">' +
          icon(glyph) +
          " " +
          label +
          "</button>",
      )
      .join("") +
    '</div><div class="recipe-grid" id="recipeGrid"></div>'
  );
}

function totals(w) {
  let t = {};
  for (let i = 0; i < 7; i++) {
    let d = add(w, i);
    for (let [slot, id] of [
      ["breakfast", meals(d)[0]],
      ["dinner", dinner(d)],
    ])
      if (!cooked(d, slot)) for (let [k, q] of ING[id]) t[k] = (t[k] || 0) + q;
  }
  return t;
}
function stock(k) {
  return Math.max(0, Number(localStorage.getItem("stock:" + k)) || 0);
}
function need(k, q) {
  return Math.max(0, q - stock(k));
}
function cost(t) {
  return Object.entries(t).reduce((sum, [k, q]) => {
    let c = CATALOG[k];
    return sum + (need(k, q) * c[3]) / (["g", "ml"].includes(c[1]) ? 1000 : 1);
  }, 0);
}
function fmt(n) {
  return Number(n.toFixed(2));
}
function cookedKey(d, slot) {
  return "cooked:" + key(d) + ":" + slot;
}
function cooked(d, slot) {
  return localStorage.getItem(cookedKey(d, slot)) !== null;
}
function toggleCook(slot, id, on) {
  let k = cookedKey(date, slot),
    old = localStorage.getItem(k);
  if (on && old === null) {
    let used = ING[id].map(([item, q]) => [item, Math.min(stock(item), q)]);
    for (let [item, q] of used)
      localStorage.setItem("stock:" + item, stock(item) - q);
    localStorage.setItem(k, JSON.stringify({ id, used }));
  } else if (!on && old !== null) {
    for (let [item, q] of JSON.parse(old).used)
      localStorage.setItem("stock:" + item, stock(item) + q);
    localStorage.removeItem(k);
  }
  render();
  app
    .querySelector('[data-slot="' + slot + '"]')
    ?.focus({ preventScroll: true });
}
const mealLabels = [
  "فطور الصباح",
  "الغداء — من عشاء البارح",
  "العشاء — حضّر حصّتين",
];
const mealSlots = ["breakfast", "lunch", "dinner"];
const tabs = [
  [0, "اليوم", "home"],
  [1, "Planning", "calendar"],
  [3, "Recettes", "steam"],
  [2, "Courses", "check"],
  [7, "Profil", "person"],
];

function goTo(next) {
  tab = next;
  render();
  window.scrollTo(0, 0);
  nav.querySelector("[aria-current]")?.focus({ preventScroll: true });
}

function moveWeek(offset) {
  date = add(date, offset);
  render();
  app
    .querySelector('[data-week="' + offset + '"]')
    ?.focus({ preventScroll: true });
}

function weekNav() {
  return (
    '<div class="week-nav"><button data-week="-7" onclick="moveWeek(-7)">الأسبوع السابق</button>' +
    '<button data-week="7" onclick="moveWeek(7)">الأسبوع التالي</button></div>'
  );
}

function mealCard(id, label, slot) {
  const checked =
    slot !== "lunch" &&
    '<label><input type="checkbox" ' +
      (cooked(date, slot) ? "checked" : "") +
      ' data-slot="' +
      slot +
      '" onchange="toggleCook(this.dataset.slot,' +
      id +
      ',this.checked)"> طيّبتها</label>';
  return (
    '<article class="meal">' +
    photo(dishPhotos[id]) +
    "<div><small>" +
    label +
    "</small><h2><bdi>" +
    esc(recipeTitle(get(id))) +
    "</bdi></h2>" +
    metrics(id) +
    '</div><div class="meal-actions"><button class="gold" data-open-recipe onclick="recipe(' +
    id +
    ')" aria-label="الوصفة: ' +
    esc(recipeTitle(get(id))) +
    '">الوصفة</button>' +
    (checked || "") +
    "</div></article>"
  );
}

function mealCards() {
  return meals(date)
    .map((id, index) => mealCard(id, mealLabels[index], mealSlots[index]))
    .join("");
}

function selectDate(value) {
  if (!value) return;
  date = new Date(value + "T12:00:00");
  render();
  app
    .querySelector("[aria-pressed=true], input[type=date]")
    ?.focus({ preventScroll: true });
}

function changeDinner() {
  if (cooked(date, "dinner")) return;
  localStorage.setItem(
    "meal:" + key(date),
    dinners[mod(dinners.indexOf(dinner(date)) + 1, dinners.length)],
  );
  render();
  app.querySelector(".change-dinner")?.focus({ preventScroll: true });
}

function todayScreen() {
  return (
    '<div class="date-bar"><input type="date" dir="ltr" aria-label="Date du menu" value="' +
    key(date) +
    '" onchange="selectDate(this.value)"></div>' +
    dailySummary(meals(date)) +
    mealCards() +
    '<button class="change-dinner" ' +
    (cooked(date, "dinner") ? "disabled" : "") +
    ' onclick="changeDinner()">بدّل العشاء</button>'
  );
}

function planningScreen(w) {
  const labels = ["Sam", "Dim", "Lun", "Mar", "Mer", "Jeu", "Ven"];
  return (
    weekNav() +
    '<div class="days" dir="ltr">' +
    labels
      .map((label, index) => {
        const day = add(w, index);
        const active = key(day) === key(date);
        return (
          '<button class="' +
          (active ? "active" : "") +
          '" aria-pressed="' +
          active +
          '" data-date="' +
          key(day) +
          '" onclick="selectDate(this.dataset.date)">' +
          label +
          "<b>" +
          day.getDate() +
          "</b></button>"
        );
      })
      .join("") +
    "</div>" +
    mealCards()
  );
}

function updateShopping(input) {
  localStorage.setItem(input.dataset.key, input.checked ? input.value : "");
  app.querySelector(".shopping-progress").outerHTML = shoppingProgress(
    week(date),
  );
}

function courses(w) {
  const shopping = totals(w);
  const groups = {};
  for (const [item, quantity] of Object.entries(shopping)) {
    const info = CATALOG[item];
    (groups[info[2]] ??= []).push([item, quantity, info]);
  }
  return (
    '<div dir="ltr" lang="fr"><div class="quicklinks"><button onclick="goTo(5)">Stock</button>' +
    '<button onclick="goTo(6)">Prix</button></div>' +
    shoppingProgress(w) +
    weekNav() +
    "<h1>Courses — " +
    key(w) +
    "</h1><p>Estimation des quantités consommées : " +
    cost(shopping).toFixed(2) +
    " € (hors épices, emballages et boissons). Vérifier les épices du placard.</p>" +
    Object.entries(groups)
      .map(
        ([group, items]) =>
          "<article><h2>" +
          group +
          "</h2>" +
          items
            .map(([item, quantity, [name, unit]]) => {
              const required = need(item, quantity);
              const storageKey = "buy:" + key(w) + ":" + item;
              return (
                '<label class="shopping-row"><input type="checkbox" value="' +
                required +
                '" data-key="' +
                storageKey +
                '" onchange="updateShopping(this)" ' +
                (localStorage.getItem(storageKey) === String(required)
                  ? "checked"
                  : "") +
                "><span>" +
                name +
                " — " +
                fmt(required) +
                " " +
                unit +
                "<br><small>Besoin : " +
                fmt(quantity) +
                " · Stock : " +
                fmt(stock(item)) +
                "</small></span>" +
                photo(ingredientPhotos[item]) +
                "</label>"
              );
            })
            .join("") +
          "</article>",
      )
      .join("") +
    "</div>"
  );
}

function saveQuantity(input) {
  const value = Math.max(0, input.valueAsNumber || 0);
  localStorage.setItem(input.dataset.key, value);
  input.value = value;
  if (tab === 4)
    app.querySelector(".budget-summary").outerHTML = budgetSummary(week(date));
}

function quantityField(storageKey, value) {
  return (
    '<input type="number" inputmode="decimal" min="0" step="any" value="' +
    value +
    '" data-key="' +
    storageKey +
    '" onchange="saveQuantity(this)">'
  );
}

function inventory() {
  return (
    '<section dir="ltr" lang="fr"><h1>Stock disponible</h1><p>Quantités à la date des courses. À actualiser chaque semaine.</p>' +
    Object.entries(CATALOG)
      .map(
        ([item, [name, unit]]) =>
          '<label class="stock-row">' +
          photo(ingredientPhotos[item]) +
          "<span>" +
          name +
          " (" +
          unit +
          ")</span>" +
          quantityField("stock:" + item, stock(item)) +
          "</label>",
      )
      .join("") +
    "</section>"
  );
}

function budgetScreen(w) {
  const target = Math.max(0, Number(localStorage.getItem("budget") ?? 50) || 0);
  const spentKey = "spent:" + key(w);
  const spent = Math.max(0, Number(localStorage.getItem(spentKey)) || 0);
  return (
    '<section dir="ltr" lang="fr">' +
    weekNav() +
    budgetSummary(w) +
    "<h1>Budget — " +
    key(w) +
    '</h1><label class="budget-row">Budget cible (€)' +
    quantityField("budget", target) +
    '</label><label class="budget-row">Dépenses réelles (€)' +
    quantityField(spentKey, spent) +
    "</label><p>Estimation des ingrédients à acheter : " +
    cost(totals(w)).toFixed(2) +
    " € (prix indicatifs, hors épices et conditionnements).</p></section>"
  );
}

function profile(w) {
  return (
    '<section dir="ltr" lang="fr"><h1>Mon espace</h1><article><h2>Budget &amp; organisation</h2>' +
    '<div class="quicklinks"><button class="gold" onclick="goTo(4)">' +
    icon("budget") +
    " Budget</button>" +
    '<button class="gold" onclick="goTo(5)">' +
    icon("stock") +
    " Stock</button></div></article>" +
    budgetSummary(w) +
    "</section>"
  );
}

function render() {
  stopCookTimer();
  setView("");
  app.dataset.tab = tab;
  nav.innerHTML = tabs
    .map(([id, label, glyph]) => {
      const active =
        tab === id ||
        (id === 2 && [5, 6].includes(tab)) ||
        (id === 7 && tab === 4);
      return (
        "<button " +
        (active ? 'class="active" aria-current="page" ' : "") +
        'onclick="goTo(' +
        id +
        ')">' +
        icon(glyph) +
        label +
        "</button>"
      );
    })
    .join("");
  const w = week(date);
  switch (tab) {
    case 0:
      app.innerHTML = todayScreen();
      break;
    case 1:
      app.innerHTML = planningScreen(w);
      break;
    case 2:
      app.innerHTML = courses(w);
      break;
    case 3:
      app.innerHTML = recipeGallery();
      app.querySelector("#recipeSearch").oninput = (event) => {
        recipeQuery = event.target.value;
        filterRecipes(recipeFilter);
      };
      filterRecipes(recipeFilter);
      break;
    case 4:
      app.innerHTML = budgetScreen(w);
      break;
    case 5:
      app.innerHTML = inventory();
      break;
    case 6:
      pricesPanel();
      break;
    case 7:
      app.innerHTML = profile(w);
      break;
  }
}

render();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("sw.js").catch(() => {});
function pricesPanel() {
  app.innerHTML =
    '<h2>Comparateur de prix</h2><p>Aucune recherche automatique. Sélectionne un ingrédient puis un magasin.</p><div id="authbox"></div><article><select id="ingredient" aria-label="Ingrédient"></select><select id="retailer" aria-label="Magasin"><option value="leclerc">Leclerc</option><option value="auchan">Auchan</option></select><button id="refreshPrices">Actualiser les prix</button><p id="priceStatus" role="status"></p><div id="priceResults"></div></article>';
  const sel = document.querySelector("#ingredient");
  for (const [k, q] of Object.entries(totals(week(date)))) {
    if (need(k, q) > 0)
      sel.add(
        new Option(
          CATALOG[k][0] + " — " + fmt(need(k, q)) + " " + CATALOG[k][1],
          k,
        ),
      );
  }
  const auth = document.querySelector("#authbox");
  const status = document.querySelector("#priceStatus");
  function authUI() {
    auth.innerHTML = GroceryAPI.connected()
      ? '<button id="logoutPrice">Déconnexion</button>'
      : '<form id="priceLogin"><input name="email" type="email" placeholder="Email" required autocomplete="username"><input name="password" type="password" placeholder="Mot de passe" required autocomplete="current-password"><button>Connexion</button></form>';
    if (GroceryAPI.connected())
      auth.querySelector("button").onclick = () => {
        GroceryAPI.logout();
        authUI();
      };
    else
      auth.querySelector("form").onsubmit = async (e) => {
        e.preventDefault();
        try {
          await GroceryAPI.login(e.target.email.value, e.target.password.value);
          authUI();
        } catch (err) {
          GroceryAPI.logout();
          status.textContent = err.message;
        }
      };
  }
  authUI();
  document.querySelector("#refreshPrices").onclick = async function () {
    const status = document.querySelector("#priceStatus"),
      out = document.querySelector("#priceResults"),
      k = sel.value,
      retailer = document.querySelector("#retailer").value;
    if (!k) return;
    this.disabled = true;
    out.replaceChildren();
    status.textContent = "Recherche…";
    try {
      const data = await GroceryAPI.search(retailer, CATALOG[k][0]);
      const products = data.data?.products;
      if (!Array.isArray(products))
        throw Error("Format de réponse non reconnu");
      status.textContent =
        (data.dabbara?.cache_hit ? "Cache — " : "Recherche — ") +
        (data.dabbara?.fetched_at || "Date inconnue");
      for (const raw of products) {
        const p = GroceryCompare.normalize(raw, retailer),
          q = GroceryCompare.quote(
            p,
            need(k, totals(week(date))[k]),
            CATALOG[k][1],
          );
        if (!q) continue;
        const row = document.createElement("p");
        row.textContent =
          q.title +
          " — " +
          q.packs +
          " paquet(s) : " +
          q.total.toFixed(2) +
          " € — vérifier le produit et le halal";
        out.append(row);
      }
      if (!out.children.length)
        out.textContent = "Aucun conditionnement compatible trouvé.";
    } catch (err) {
      status.textContent = err.message;
    } finally {
      this.disabled = false;
    }
  };
}
