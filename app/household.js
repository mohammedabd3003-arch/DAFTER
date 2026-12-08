/* DAFTER household engine. Pure functions, no DOM/network. Browser: Dafter.house ; Node: module.exports.
   TEMPLATES is an editable data list: OPTIONAL suggestions the user ticks. Nothing is inserted automatically. */
(function (root) {
  "use strict";
  var H = {};
  function addD(ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dow(ymd) { return new Date(ymd + "T12:00:00Z").getUTCDay(); }           // 0=Sunday … 6=Saturday
  function diff(a, b) { return Math.round((new Date(a + "T12:00:00Z") - new Date(b + "T12:00:00Z")) / 86400000); }

  // [key, title, every_days]  — 11 groups
  H.GROUPS = [
    ["water", "الماء", [
      ["w_tank", "ملي خزان الماء", 3], ["w_clean_tank", "تنظيف خزان الماء", 90], ["w_filter", "تبديل فلتر الماء", 90], ["w_pump", "فحص مضخة الماء", 30],
      ["w_leak", "فحص تسريب الحنفيات والأنابيب", 30], ["w_drink", "شراء ماء الشرب", 7], ["w_heater_check", "فحص سخان الماء", 30], ["w_roof", "تفقد خزان السطح والعوامة", 30], ["w_bill", "دفع فاتورة الماء", 30]]],
    ["electric", "الكهرباء والمولدة", [
      ["e_gen_pay", "اشتراك المولدة الأهلية", 30], ["e_gen_fuel", "وقود المولدة الخاصة", 7], ["e_gen_service", "صيانة المولدة", 90], ["e_breaker", "فحص القاطع والأسلاك", 90],
      ["e_batt", "فحص بطارية الـUPS / الإنفرتر", 60], ["e_lamps", "تبديل المصابيح التالفة", 30], ["e_gov_bill", "دفع الكهرباء الوطنية", 30], ["e_unplug", "فصل الأجهزة غير المستخدمة", 1], ["e_ac_filter", "تنظيف فلتر المكيف", 30], ["e_ac_service", "صيانة المكيفات قبل الصيف", 365]]],
    ["heat", "التدفئة والغاز والنفط", [
      ["h_gas", "تبديل أو تعبئة قنينة الغاز", 30], ["h_gas_hose", "فحص أنبوب الغاز", 90], ["h_oil", "تعبئة نفط المدفأة", 14], ["h_heater_clean", "تنظيف المدفأة", 30], ["h_heater_season", "تجهيز المدفأة قبل الشتاء", 365],
      ["h_heater_off", "إطفاء السخان والمدفأة قبل النوم", 1], ["h_heater_on", "تشغيل السخان", 1], ["h_cooler", "تنظيف المبردة قبل الصيف", 365], ["h_chimney", "فحص تهوية المدفأة", 90]]],
    ["security", "الأمان والأبواب", [
      ["s_lock", "قفل الأبواب والشبابيك قبل النوم", 1], ["s_gate", "فحص باب الدار والقفل", 30], ["s_cam", "فحص الكاميرات", 30], ["s_fire", "فحص طفاية الحريق", 180], ["s_spare_key", "مفتاح احتياط عند شخص موثوق", 365],
      ["s_gas_off", "غلق الغاز قبل السفر أو النوم", 1], ["s_lights", "فحص إضاءة الباب الخارجي", 30], ["s_alarm", "فحص جهاز الإنذار", 90], ["s_medkit", "فحص حقيبة الإسعاف", 90]]],
    ["maint", "الصيانة والنظافة", [
      ["m_clean_big", "تنظيف البيت الأسبوعي", 7], ["m_bathroom", "تنظيف الحمامات", 7], ["m_fridge", "تنظيف الثلاجة", 30], ["m_drains", "فتح المجاري وتنظيفها", 60], ["m_pest", "مكافحة الحشرات", 60],
      ["m_roof", "فحص السطح قبل الشتاء", 365], ["m_paint", "فحص الجدران والصبغ", 365], ["m_garden", "سقي الحديقة والنباتات", 3], ["m_trash", "إخراج النفايات", 1], ["m_washer", "تنظيف الغسالة", 60],
      ["m_carpets", "غسل السجاد والموكيت", 180], ["m_curtains", "غسل الستائر", 180], ["m_windows", "تنظيف الشبابيك", 30], ["m_septic", "تفريغ الحفرة الصحية", 180]]],
    ["shop", "التسوق والمؤن", [
      ["p_ration", "استلام مواد البطاقة التموينية", 30], ["p_groceries", "تسوق الخضروات والفواكه", 4], ["p_pantry", "شراء مواد المطبخ الأساسية", 30], ["p_bread", "شراء الخبز", 1], ["p_cleaning", "شراء مواد التنظيف", 30],
      ["p_baby", "شراء حفاظات أو حليب أطفال", 14], ["p_meat", "شراء اللحوم والدجاج", 7], ["p_gas_water", "شراء مواد للمطبخ تنفد", 14], ["p_school_supplies", "قرطاسية المدرسة", 90], ["p_clothes", "ملابس الموسم", 180], ["p_hygiene", "مواد العناية الشخصية", 30]]],
    ["health", "الصحة والعلاج", [
      ["d_meds_parent", "شراء علاج الوالد أو الوالدة", 30], ["d_meds_check", "مراجعة صلاحية الأدوية", 90], ["d_doctor_parent", "موعد طبيب للوالدين", 90], ["d_dentist", "فحص أسنان العائلة", 180],
      ["d_vaccine", "تطعيمات الأطفال", 90], ["d_eye", "فحص النظر", 365], ["d_checkup", "فحص دوري للعائلة", 365], ["d_pressure", "قياس الضغط والسكر لكبار السن", 7], ["d_vitamin", "فيتامينات وأدوية موسمية", 30]]],
    ["kids", "الأولاد والدراسة", [
      ["k_homework", "متابعة الواجبات اليومية", 1], ["k_school_meet", "حضور اجتماع أو مراجعة المدرسة", 60], ["k_weak_subject", "جلسة مراجعة للمادة الضعيفة", 3], ["k_tutor", "دفع أجر الدرس الخصوصي", 30],
      ["k_exam_prep", "تجهيز الأولاد للامتحانات", 30], ["k_school_fees", "دفع أقساط المدرسة", 90], ["k_uniform", "تجهيز الزي المدرسي", 365], ["k_bag", "تجهيز حقيبة المدرسة", 1], ["k_sleep", "ضبط وقت نوم الأولاد", 1],
      ["k_screen", "متابعة وقت الشاشة", 7], ["k_talk", "جلسة حديث مع كل ولد", 7], ["k_sports", "نشاط رياضي أو ترفيه للأولاد", 7]]],
    ["bills", "الفواتير والمال", [
      ["f_internet", "دفع الإنترنت", 30], ["f_phone", "تعبئة أو دفع الهواتف", 30], ["f_rent", "دفع الإيجار", 30], ["f_install", "دفع القسط", 30], ["f_budget_review", "مراجعة مصروف البيت", 7],
      ["f_saving", "تحويل مبلغ للادخار", 30], ["f_debts", "مراجعة الديون والسلف", 30], ["f_gam3iya", "دفع الجمعية", 30], ["f_receipts", "حفظ الوصولات المهمة", 30]]],
    ["docs", "الوثائق والسيارة", [
      ["c_oil", "تبديل زيت السيارة", 90], ["c_tires", "فحص إطارات السيارة", 30], ["c_fuel", "تعبئة بنزين", 7], ["c_wash", "غسل السيارة", 14], ["c_insurance", "تجديد تأمين السيارة", 365], ["c_reg", "تجديد سنوية السيارة", 365],
      ["c_license", "تجديد إجازة السوق", 1825], ["c_docs_copy", "نسخ الوثائق المهمة وحفظها", 365], ["c_id_check", "فحص صلاحية الهويات والجوازات", 365], ["c_battery", "فحص بطارية السيارة", 180]]],
    ["social", "المناسبات والعلاقات", [
      ["o_relatives", "زيارة الأهل والأقارب", 14], ["o_call_parents", "اتصال بالوالدين", 3], ["o_neighbors", "السؤال عن الجيران", 30], ["o_birthdays", "تذكير بأعياد ميلاد العائلة", 30], ["o_condolence", "مواساة أو عيادة مريض", 30],
      ["o_gifts", "تجهيز هدايا المناسبات", 90], ["o_eid", "تجهيزات العيد", 365], ["o_ramadan", "تجهيزات رمضان", 365], ["o_family_day", "يوم عائلي أو طلعة", 14], ["o_charity", "صدقة أو مساعدة محتاج", 30], ["o_guests", "تجهيز ضيافة الضيوف", 30]]]
  ];
  H.TEMPLATES = [];
  H.GROUPS.forEach(function (g) { g[2].forEach(function (t) { H.TEMPLATES.push({ key: t[0], title: t[1], every_days: t[2], section: g[1], group: g[0] }); }); });

  H.every = function (n) { return n === 1 ? "يومياً" : n === 7 ? "كل أسبوع" : n === 14 ? "كل أسبوعين" : n === 30 ? "كل شهر" : n === 90 ? "كل 3 شهور" : n === 180 ? "كل 6 شهور" : n === 365 ? "كل سنة" : "كل " + n + " يوم"; };

  /* next due date: a never-done task is due on `created` (its start date) */
  H.nextDue = function (task, created) {
    var base = task.last_done_on || null;
    if (!base) { var c0 = created || task.created_on || null; return c0 && (+task.every_days || 7) > 14 ? addD(c0, 7) : c0; }   // long-cycle tasks are first due a week after adding, so ticking 20 templates doesn't make 20 "today" items
    return addD(base, +task.every_days || 7);
  };
  /* status: overdue (late N days) | today | soon (≤2 days) | later | paused */
  H.status = function (task, today) {
    if (task.is_active === false) return { kind: "paused", due: null, days: 0 };
    var due = H.nextDue(task, (task.created_at || "").slice(0, 10) || today);
    if (!due) due = today;
    var d = diff(due, today);
    return { kind: d < 0 ? "overdue" : d === 0 ? "today" : d <= 2 ? "soon" : "later", due: due, days: d };
  };
  H.sort = function (tasks, today) {
    var rank = { overdue: 0, today: 1, soon: 2, later: 3, paused: 4 };
    return tasks.map(function (t) { return { t: t, s: H.status(t, today) }; }).sort(function (a, b) {
      return rank[a.s.kind] - rank[b.s.kind] || a.s.days - b.s.days || String(a.t.title).localeCompare(String(b.t.title));
    });
  };
  /* Week = Saturday..Friday (Iraq). Returns the Saturday on/before ymd. */
  H.weekStart = function (ymd) { return addD(ymd, -((dow(ymd) + 1) % 7)); };
  /* Thursday-night review window: Thursday 18:00 → Friday end of day. */
  H.reviewOpen = function (ymd, hour) { var d = dow(ymd); return (d === 4 && hour >= 18) || d === 5; };
  /* Which week does the open review cover? (Thursday/Friday both belong to the week that began last Saturday) */
  H.reviewWeek = function (ymd) { return H.weekStart(ymd); };
  /* household stats for a week from logs: {done, tasksDone, late} */
  H.weekStats = function (tasks, logs, weekStart, today) {
    var end = addD(weekStart, 6), inWeek = logs.filter(function (l) { return !l.deleted_at && l.done_on >= weekStart && l.done_on <= end; });
    var ids = {}; inWeek.forEach(function (l) { ids[l.task_id] = 1; });
    var late = tasks.filter(function (t) { return t.is_active !== false && H.status(t, today).kind === "overdue"; }).length;
    return { done: inWeek.length, tasksDone: Object.keys(ids).length, late: late };
  };
  /* Upcoming exams (≤ daysAhead) across subjects, soonest first */
  H.examsSoon = function (subjects, today, daysAhead) {
    return subjects.filter(function (s) { return s.exam_date && s.exam_date >= today && diff(s.exam_date, today) <= daysAhead; })
      .sort(function (a, b) { return a.exam_date < b.exam_date ? -1 : 1; }).map(function (s) { return { s: s, days: diff(s.exam_date, today) }; });
  };
  H.weakOf = function (subjects) { return subjects.filter(function (s) { return s.level === "weak"; }); };
  H.LEVELS = { weak: "ضعيف", ok: "وسط", strong: "قوي" };
  H.OUTCOMES = { improved: "تحسّن", same: "نفسه", worse: "تراجع" };
  H.ROLES = { father: "أب", mother: "أم", brother: "أخ", sister: "أخت", solo: "أعيش لحالي" };
  H.STATUSES = { school: "طالب مدرسة", uni: "طالب جامعة", work: "أشتغل", none: "لا هذا ولا هذا" };
  H.STAGES = ["روضة", "ابتدائي", "متوسط", "إعدادي", "جامعة", "غير ذلك"];
  H.dow = dow; H.addD = addD; H.diff = diff;

  if (typeof module !== "undefined" && module.exports) module.exports = H; else { root.Dafter = root.Dafter || {}; root.Dafter.house = H; }
})(typeof window !== "undefined" ? window : this);
