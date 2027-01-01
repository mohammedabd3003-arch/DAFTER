/* نرتّبها «عائلتي»: children's profiles engine. Pure functions, no DOM/network. Browser: Dafter.kids ; Node: module.exports.
   - The family calendar READS dates from where they already live (appointments, subjects' exams, linked money, birthdays). Nothing is copied.
   - Money linked to a child is the SAME record the money pages use. A future instalment is never counted as spent before it is marked paid.
   - No medical advice: dates, weights and heights are only what the parent typed. */
(function (root) {
  "use strict";
  var K = {}, node = typeof module !== "undefined" && module.exports, F = node ? require("./finance.js") : root.Dafter.fin;
  function addD(ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diff(a, b) { return Math.round((new Date(a + "T12:00:00Z") - new Date(b + "T12:00:00Z")) / 86400000); }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dim(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function day(x) { return x ? String(x).slice(0, 10) : null; }
  K.addD = addD; K.diff = diff;
  K.shiftM = function (m, n) { var y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + "-" + pad(mo + 1); };

  /* ---------- life stages ---------- */
  K.STAGES = [["baby", "طفل رضيع", "heart"], ["preschool", "قبل المدرسة", "sun"], ["school", "طالب مدرسة", "book"], ["uni", "جامعة أو معهد", "cap"], ["grad", "متخرّج", "star"], ["adult", "موظف أو صاحب عمل", "briefcase"]];
  K.stageLabel = function (s) { for (var i = 0; i < K.STAGES.length; i++) if (K.STAGES[i][0] === s) return K.STAGES[i][1]; return ""; };
  var LEGACY = { "روضة": "preschool", "ابتدائي": "school", "متوسط": "school", "إعدادي": "school", "جامعة": "uni" };
  K.RELATIONS = { son: "ابن", daughter: "بنت" };
  K.COLORS = ["sky", "rose", "sage", "lavender", "orange", "teal", "butter", "coral"];
  K.SYMBOLS = ["star", "heart", "sun", "moon", "book", "cap", "sparkle", "plane"];

  /* age on a given day. null when there is no birth date or it is in the future */
  K.age = function (birth, today) {
    birth = day(birth); if (!birth || birth > today) return null;
    var y = +today.slice(0, 4) - +birth.slice(0, 4), m = +today.slice(5, 7) - +birth.slice(5, 7), bd = +birth.slice(8), td = +today.slice(8), cm = +today.slice(5, 7), cy = +today.slice(0, 4);
    /* born on the 31st: the month is complete on the last day of a shorter month */
    if (td < Math.min(bd, dim(cy, cm))) m--;
    if (m < 0) { y--; m += 12; }
    var total = y * 12 + m, ay = +birth.slice(0, 4) + Math.floor((+birth.slice(5, 7) - 1 + total) / 12), am = (+birth.slice(5, 7) - 1 + total) % 12 + 1, anchor = ay + "-" + pad(am) + "-" + pad(Math.min(bd, dim(ay, am)));
    return { years: y, months: m, days: diff(today, anchor), totalMonths: total, totalDays: diff(today, birth) };
  };
  /* Arabic counting: one, two, 3-10, 11+ */
  K.count = function (n, w) { var r = n % 100; return n === 1 ? w[0] : n === 2 ? w[1] : n + " " + (r >= 3 && r <= 10 ? w[2] : w[0]); };
  var Y = ["سنة", "سنتين", "سنوات"], M = ["شهر", "شهرين", "أشهر"], DD = ["يوم", "يومين", "أيام"];
  K.days = function (n) { return K.count(n, DD); };
  K.ageText = function (birth, today) {
    var a = K.age(birth, today); if (!a) return "";
    if (a.totalDays === 0) return "انولد اليوم";
    if (!a.totalMonths) return K.count(a.days, DD);
    if (a.years < 2) return K.count(a.totalMonths, M) + (a.days ? " و" + K.count(a.days, DD) : "");
    return K.count(a.years, Y) + (a.years < 6 && a.months ? " و" + K.count(a.months, M) : "");
  };
  /* a suggestion only; the parent decides */
  K.suggestStage = function (birth, today) { var a = K.age(birth, today); if (!a) return null; return a.years < 2 ? "baby" : a.years < 6 ? "preschool" : a.years < 18 ? "school" : a.years < 23 ? "uni" : null; };
  K.stageOf = function (m, today) { return m.life_stage || LEGACY[m.stage] || (m.birth_date && today ? K.suggestStage(m.birth_date, today) : null) || null; };
  /* "he is 2 now": offered only when the age clearly left the chosen stage */
  K.stageHint = function (m, today) {
    var a = K.age(m.birth_date, today), s = K.stageOf(m, today); if (!a || !m.life_stage) return null;
    if (s === "baby" && a.years >= 2) return a.years < 6 ? "preschool" : "school";
    if (s === "preschool" && a.years >= 6) return "school";
    if (s === "school" && a.years >= 19) return "uni";
    return null;
  };
  K.nextColor = function (members) { var used = {}; (members || []).forEach(function (m) { used[m.color] = 1; }); for (var i = 0; i < K.COLORS.length; i++) if (!used[K.COLORS[i]]) return K.COLORS[i]; return K.COLORS[(members || []).length % K.COLORS.length]; };
  K.colorOf = function (m, members) { return m.color || K.COLORS[Math.max(0, (members || []).slice().sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? -1 : 1; }).map(function (x) { return x.id; }).indexOf(m.id)) % K.COLORS.length]; };

  /* ---------- optional fields, by stage: [key, label, type, options/placeholder] ---------- */
  var OWN = [["gov", "حكومية"], ["private", "أهلية"]], SHIFT = [["morning", "صباحي"], ["evening", "مسائي"]];
  K.GOVS = ["بغداد", "البصرة", "نينوى", "أربيل", "السليمانية", "دهوك", "حلبجة", "كركوك", "ديالى", "الأنبار", "بابل", "كربلاء", "النجف", "القادسية", "المثنى", "ذي قار", "ميسان", "واسط", "صلاح الدين"];
  K.FIELDS = {
    baby: [],
    preschool: [["place", "الروضة أو الحضانة", "text", "اسم الروضة"], ["own", "نوعها", "pick", OWN], ["from", "بداية الدوام", "time"], ["to", "نهاية الدوام", "time"]],
    school: [["place", "اسم المدرسة", "text", "مثال: مدرسة النهضة"], ["own", "نوعها", "pick", OWN], ["level", "المرحلة", "pick", [["primary", "ابتدائية"], ["middle", "متوسطة"], ["prep", "إعدادية"]]], ["grade", "الصف", "text", "مثال: الخامس"], ["section", "الشعبة", "text", "مثال: ب"], ["branch", "الفرع", "text", "مثال: علمي"], ["shift", "الدوام", "pick", SHIFT]],
    uni: [["gov", "المحافظة", "gov"], ["uni", "الجامعة أو المعهد", "uni"], ["own", "نوعها", "pick", [["gov", "حكومي"], ["private", "أهلي"]]], ["college", "الكلية", "college"], ["major", "القسم أو الاختصاص", "major"], ["degree", "الشهادة", "pick", [["dip", "دبلوم"], ["bsc", "بكالوريوس"], ["hdip", "دبلوم عالي"], ["msc", "ماجستير"], ["phd", "دكتوراه"]]], ["grade", "المرحلة الدراسية", "text", "مثال: الثانية"], ["shift", "الدراسة", "pick", SHIFT], ["living", "السكن", "text", "مثال: القسم الداخلي"], ["grad_on", "التخرج المتوقع", "date"]],
    grad: [["degree", "الشهادة", "pick", [["dip", "دبلوم"], ["bsc", "بكالوريوس"], ["hdip", "دبلوم عالي"], ["msc", "ماجستير"], ["phd", "دكتوراه"]]], ["uni", "الجامعة أو المعهد", "uni"], ["college", "الكلية", "college"], ["major", "الاختصاص", "major"], ["grad_on", "تاريخ التخرج", "date"]],
    adult: [["care", "شنو تحب تتابع وياه؟", "area", "مثال: موعد تجديد الإيجار، مساعدة شهرية"]]
  };
  K.fieldText = function (f, v) { if (v === undefined || v === null || v === "") return ""; if (f[2] !== "pick") return String(v); for (var i = 0; i < f[3].length; i++) if (f[3][i][0] === v) return f[3][i][1]; return String(v); };
  /* the "branch" question only makes sense in preparatory school */
  K.fieldsFor = function (stage, det) { return (K.FIELDS[stage] || []).filter(function (f) { return f[0] !== "branch" || (det || {}).level === "prep" || (det || {}).branch; }); };
  var LV = { primary: "الابتدائي", middle: "المتوسط", prep: "الإعدادي" };
  K.summary = function (stage, det) {
    det = det || {}; var t = function (k) { var f = (K.FIELDS[stage] || []).filter(function (x) { return x[0] === k; })[0]; return f ? K.fieldText(f, det[k]) : ""; };
    var a = stage === "school" ? [t("grade") ? t("grade") + (LV[det.level] ? " " + LV[det.level] : "") : t("level"), t("place")] : stage === "uni" ? [t("major") || t("college"), t("uni"), t("grade") ? "المرحلة " + t("grade") : ""] : stage === "grad" ? [t("major"), t("degree")] : stage === "preschool" ? [t("place")] : [];
    return a.filter(Boolean).join(" · ");
  };

  /* ---------- appointments ---------- */
  K.KINDS = { checkup: ["مراجعة طبية", "heart"], vaccine: ["لقاح", "shield"], exam: ["امتحان", "pencil"], meeting: ["اجتماع أولياء الأمور", "users"], course: ["دورة أو تدريب", "book"], application: ["تقديم أو فرصة عمل", "briefcase"], other: ["موعد", "calendar"] };
  K.KINDS_BY = { baby: ["checkup", "vaccine", "other"], preschool: ["checkup", "meeting", "vaccine", "other"], school: ["exam", "meeting", "checkup", "other"], uni: ["exam", "other", "checkup"], grad: ["application", "course", "other"], adult: ["other", "course"] };
  K.kindsFor = function (stage) { return K.KINDS_BY[stage] || ["checkup", "exam", "meeting", "other"]; };
  K.DOW = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  K.lessons = function (rows, memberId, dow) { return (rows || []).filter(function (r) { return r.member_id === memberId && (dow === undefined || +r.day === dow); }).sort(function (a, b) { return +a.day - +b.day || (String(a.start_time || "99") < String(b.start_time || "99") ? -1 : 1); }); };

  /* the next day that has lessons: what is left of today, else the first day of the coming week */
  K.nextLessons = function (rows, memberId, today, hm) {
    var w = new Date(today + "T12:00:00Z").getUTCDay(), all = K.lessons(rows, memberId, w), left = all.filter(function (r) { return String(r.end_time || r.start_time || "99").slice(0, 5) > hm; });
    if (left.length) return { days: 0, dow: w, list: left, rest: left.length < all.length };
    for (var i = 1; i <= 7; i++) { var l = K.lessons(rows, memberId, (w + i) % 7); if (l.length) return { days: i, dow: (w + i) % 7, list: l, rest: false }; }
    return null;
  };
  /* seven days from today, built only from saved rows: timetable, exams (from K.upcoming) and study tasks */
  K.weekPlan = function (memberId, rows, near, tasks, today) {
    var out = []; for (var i = 0; i < 7; i++) { var on = addD(today, i), w = new Date(on + "T12:00:00Z").getUTCDay(); out.push({ date: on, dow: w, lessons: K.lessons(rows, memberId, w), exams: near.filter(function (x) { return x.type === "exam" && x.date === on; }), tasks: tasks.filter(function (t) { return t.scheduled_date === on; }) }); } return out;
  };

  /* who appears in the family pages: a parent follows the children, anybody else their own study file */
  K.people = function (members, role) { var par = role === "father" || role === "mother"; return (members || []).filter(function (m) { return !m.deleted_at && (par ? m.kind === "child" : m.kind === "self"); }); };

  /* instalments are planned expenses named «قسط 2 من 4 · الجامعة» (one money record each) */
  var INST = /^قسط (\d+) من (\d+) · (.+)$/;
  K.instName = function (i, n, label) { return "قسط " + i + " من " + n + " · " + label; };
  /* splits a total into whole dinars; the last one takes the rest, so the sum is always exact */
  K.instPlan = function (o) {
    var n = Math.max(1, Math.min(36, Math.floor(+o.count || 1))), total = Math.round(+o.total || 0), each = Math.floor(total / n / 250) * 250, out = []; if (!(total > 0) || !o.first) return [];
    if (!each) each = Math.floor(total / n);
    for (var i = 0; i < n; i++) { var m = K.shiftM(o.first.slice(0, 7), i * Math.max(1, +o.every || 1)); out.push({ name: K.instName(i + 1, n, o.label), target_amount: i === n - 1 ? total - each * (n - 1) : each, expected_date: m + "-" + pad(Math.min(+o.first.slice(8), dim(+m.slice(0, 4), +m.slice(5, 7)))) }); }
    return out;
  };
  K.instGroups = function (planned, memberId) {
    var by = {}, order = [];
    (planned || []).forEach(function (p) {
      if (p.deleted_at || p.status === "cancelled" || (memberId && p.member_id !== memberId)) return; var m = INST.exec(p.name || ""); if (!m) return;
      var k = p.member_id + "|" + m[2] + "|" + m[3] + "|" + (p.created_at ? String(p.created_at).slice(0, 10) : ""); if (!by[k]) { by[k] = { label: m[3], member_id: p.member_id, rows: [] }; order.push(k); } by[k].rows.push(p);
    });
    return order.map(function (k) {
      var g = by[k], paid = g.rows.filter(function (r) { return r.status === "paid"; }), left = g.rows.filter(function (r) { return r.status === "planned"; }).sort(function (a, b) { return String(a.expected_date) < String(b.expected_date) ? -1 : 1; });
      return { label: g.label, member_id: g.member_id, count: g.rows.length, paidCount: paid.length, paid: F.sum(paid, function (r) { return r.paid_amount; }), left: F.sum(left, function (r) { return r.target_amount; }), next: left[0] || null, rows: g.rows };
    });
  };

  /* ---------- the one list behind the family calendar, the home card and the child's page ----------
     d = { members, events, subjects, planned, commitments, payments }; from/to inclusive; memberId optional.
     item = { date, time, member_id, type, icon, title, href, src, row, done, amount } */
  K.calendar = function (d, from, to, memberId) {
    var out = [], live = {}, seen = {};
    (d.members || []).forEach(function (m) { if (!m.deleted_at && (!memberId || m.id === memberId)) live[m.id] = m; });
    function inside(x) { return x && x >= from && x <= to; }
    (d.events || []).forEach(function (e) {
      var on = day(e.event_date); if (e.deleted_at || !live[e.member_id] || !inside(on)) return; var k = K.KINDS[e.kind] || K.KINDS.other;
      if (e.kind === "exam" && e.subject_id) seen[e.subject_id + on] = 1;
      out.push({ date: on, time: e.event_time ? String(e.event_time).slice(0, 5) : "", member_id: e.member_id, type: e.kind, icon: k[1], title: e.title, src: "event", row: e, done: !!e.done });
    });
    (d.subjects || []).forEach(function (s) {
      var on = day(s.exam_date); if (s.deleted_at || !live[s.member_id] || !inside(on) || seen[s.id + on]) return;
      out.push({ date: on, time: "", member_id: s.member_id, type: "exam", icon: "pencil", title: "امتحان " + s.name, src: "subject", row: s, done: false });
    });
    (d.planned || []).forEach(function (p) {
      var on = day(p.expected_date); if (p.deleted_at || p.status === "cancelled" || !live[p.member_id] || !inside(on)) return;
      out.push({ date: on, time: "", member_id: p.member_id, type: "money", icon: "card", title: p.name, src: "planned", row: p, done: p.status === "paid", amount: +p.target_amount || 0 });
    });
    var mine = (d.commitments || []).filter(function (c) { return !c.deleted_at && live[c.member_id]; });
    if (mine.length) for (var ms = from.slice(0, 7); ms <= to.slice(0, 7); ms = K.shiftM(ms, 1)) F.commitmentsMonth(mine, d.payments || [], ms + "-01").forEach(function (i) {
      var since = day(i.commitment.start_date) || day(i.commitment.created_at);
      if (i.status === "skipped" || !inside(i.due_date) || (i.status !== "paid" && since && i.due_date < since)) return;      // added today: last month is not owed
      out.push({ date: i.due_date, time: "", member_id: i.commitment.member_id, type: "money", icon: "cash", title: i.commitment.name, src: "commitment", row: i, done: i.status === "paid", amount: i.expected });
    });
    Object.keys(live).forEach(function (id) {
      var b = day(live[id].birth_date); if (!b) return;
      for (var y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) { var on = y + "-" + b.slice(5, 8) + pad(Math.min(+b.slice(8), dim(y, +b.slice(5, 7)))); if (y > +b.slice(0, 4) && inside(on)) out.push({ date: on, time: "", member_id: id, type: "birthday", icon: "sparkle", title: "عيد ميلاد " + live[id].name, src: "birthday", row: live[id], done: false, turns: y - +b.slice(0, 4) }); }
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || "99") < (b.time || "99") ? -1 : (a.time || "99") > (b.time || "99") ? 1 : 0; });
  };
  /* near future, plus unpaid money whose date has passed (still owed, so it must not vanish) */
  K.upcoming = function (d, today, days, memberId) {
    return K.calendar(d, addD(today, -45), addD(today, days), memberId).filter(function (x) { return !x.done && (x.date >= today || x.type === "money"); });
  };
  K.when = function (date, today) {
    var n = diff(date, today);
    return n === 0 ? "اليوم" : n === 1 ? "باچر" : n === 2 ? "عقب باچر" : n === 7 ? "بعد أسبوع" : n > 0 ? "بعد " + K.days(n) : n === -1 ? "من البارحة" : "من " + K.days(-n);
  };
  /* «باچر امتحان الرياضيات لعلي» */
  K.sentence = function (x, name, today) { return K.when(x.date, today) + " " + x.title + (!name || x.title.indexOf(name) >= 0 ? "" : " ل" + (/^ال/.test(name) ? "ل" + name.slice(2) : name)); };

  /* ---------- money of each child. Cash basis: only what was really paid ---------- */
  K.money = function (d, ym) {
    var per = {}, c = F.c, year = ym.slice(0, 4), months = []; for (var i = 5; i >= 0; i--) months.push(K.shiftM(ym, -i));
    (d.members || []).forEach(function (m) { if (!m.deleted_at) per[m.id] = { id: m.id, month: 0, prev: 0, year: 0, series: months.map(function () { return 0; }), byCat: {} }; });
    var prev = K.shiftM(ym, -1);
    function add(id, on, amt, cat) {
      var p = per[id]; on = day(on); if (!p || !on) return; var v = c(amt), m = on.slice(0, 7), k = months.indexOf(m);
      if (m === ym) { p.month += v; p.byCat[cat] = (p.byCat[cat] || 0) + v; } if (m === prev) p.prev += v; if (on.slice(0, 4) === year) p.year += v; if (k >= 0) p.series[k] += v;
    }
    (d.expenses || []).forEach(function (x) { if (!x.deleted_at) add(x.member_id, x.spent_on, x.amount, "c:" + (x.category_id || "")); });
    (d.planned || []).forEach(function (x) { if (!x.deleted_at && x.status === "paid") add(x.member_id, x.paid_on, x.paid_amount, INST.test(x.name || "") ? "inst" : "plan"); });
    var who = {}; (d.commitments || []).forEach(function (x) { who[x.id] = x.member_id; });
    (d.payments || []).forEach(function (x) { if (!x.deleted_at && x.status === "paid") add(who[x.commitment_id], x.paid_on, x.actual_amount, "commit"); });
    var list = Object.keys(per).map(function (id) { var p = per[id]; ["month", "prev", "year"].forEach(function (k) { p[k] /= 100; }); p.series = p.series.map(function (v) { return v / 100; }); Object.keys(p.byCat).forEach(function (k) { p.byCat[k] /= 100; }); return p; });
    function tot(k) { return F.sum(list, function (p) { return p[k]; }); }
    return { per: per, list: list, months: months, month: tot("month"), prev: tot("prev"), year: tot("year"), series: months.map(function (_, j) { return F.sum(list, function (p) { return p.series[j]; }); }) };
  };
  K.due = function (d, today, days, memberId) { var l = K.upcoming(d, today, days, memberId).filter(function (x) { return x.type === "money"; }); return { items: l, total: F.sum(l, function (x) { return x.amount; }) }; };

  K.average = function (grades) { var g = (grades || []).filter(function (x) { return !x.deleted_at && +x.max_score > 0; }); return g.length ? Math.round(g.reduce(function (s, x) { return s + +x.score / +x.max_score * 100; }, 0) / g.length * 10) / 10 : null; };

  if (node) module.exports = K; else { root.Dafter = root.Dafter || {}; root.Dafter.kids = K; }
})(typeof window !== "undefined" ? window : this);
