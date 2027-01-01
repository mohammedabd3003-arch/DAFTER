/* نرتّبها «مسيرتي الوظيفية»: pure rules for duty rotas, leave, raises and promotions. No screen code here (see app/career-ui.js).
   Every date of a raise or promotion is what the person typed. Nothing here guesses what the law gives, or what a thank-you letter or a leave changes. */
(function (root) {
  "use strict";
  var C = {};
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function at(ymd) { return new Date(ymd + "T12:00:00Z"); }
  function addD(ymd, n) { var d = at(ymd); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diff(a, b) { return Math.round((at(a) - at(b)) / 864e5); }
  function dow(ymd) { return at(ymd).getUTCDay(); }
  function min(t) { t = String(t || "00:00"); return +t.slice(0, 2) * 60 + +t.slice(3, 5); }
  function hm(t) { return String(t || "").slice(0, 5); }
  function count(n, w) { var r = n % 100; return n === 1 ? w[0] : n === 2 ? w[1] : n + " " + (r >= 3 && r <= 10 ? w[2] : w[0]); }
  C.addD = addD; C.diff = diff; C.dow = dow; C.count = count; C.hm = hm;
  C.monthEnd = function (ym) { return ym + "-" + pad(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()); };
  C.shiftM = function (ym, n) { var k = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return Math.floor(k / 12) + "-" + pad(k % 12 + 1); };

  /* ---------- kinds of duty. Each one only fills the form, every number stays editable ---------- */
  var SUN_THU = [0, 1, 2, 3, 4], SAT_THU = [6, 0, 1, 2, 3, 4];
  C.PRESETS = [
    ["morning", "صباحي ثابت", { mode: "week", weekdays: SUN_THU, start_time: "08:00", end_time: "15:00" }],
    ["evening", "مسائي ثابت", { mode: "week", weekdays: SUN_THU, start_time: "15:00", end_time: "21:00" }],
    ["five", "5 أيام بالأسبوع", { mode: "week", weekdays: SUN_THU, start_time: "08:00", end_time: "15:00" }],
    ["six", "6 أيام بالأسبوع", { mode: "week", weekdays: SAT_THU, start_time: "08:00", end_time: "14:00" }],
    ["one_one", "يوم دوام ويوم استراحة", { mode: "cycle", work_days: 1, rest_days: 1, start_time: "08:00", end_time: "15:00" }],
    ["one_two", "يوم دوام ويومين استراحة", { mode: "cycle", work_days: 1, rest_days: 2, start_time: "08:00", end_time: "15:00" }],
    ["one_three", "يوم دوام و3 أيام استراحة", { mode: "cycle", work_days: 1, rest_days: 3, start_time: "08:00", end_time: "15:00" }],
    ["h12", "خفارات 12 ساعة", { mode: "cycle", work_days: 1, rest_days: 1, start_time: "08:00", end_time: "20:00" }],
    ["h24", "خفارات 24 ساعة (يوم و3 راحة)", { mode: "cycle", work_days: 1, rest_days: 3, start_time: "08:00", end_time: "08:00" }],
    ["manual", "جدول يتغيّر كل شهر", { mode: "manual", start_time: "08:00", end_time: "15:00" }],
    ["custom", "نظام مخصص", { mode: "cycle", work_days: 2, rest_days: 2, start_time: "08:00", end_time: "15:00" }]
  ];
  C.preset = function (k) { return C.PRESETS.filter(function (p) { return p[0] === k; })[0] || null; };
  C.presetLabel = function (k) { var p = C.preset(k); return p ? p[1] : "نظام مخصص"; };

  /* minutes of a shift: an end at or before the start is on the next day, the same hour means a whole day */
  C.minutes = function (s, e) { var d = min(e) - min(s); return d <= 0 ? d + 1440 : d; };
  C.overnight = function (s, e) { return min(e) <= min(s); };
  C.hoursText = function (m) { var h = Math.floor(m / 60), r = m % 60; return [h ? count(h, ["ساعة", "ساعتين", "ساعات"]) : "", r ? count(r, ["دقيقة", "دقيقتين", "دقائق"]) : ""].filter(Boolean).join(" و") || "أقل من دقيقة"; };
  C.clock = function (t) { t = hm(t); var h = +t.slice(0, 2), m = t.slice(3, 5); return (h % 12 || 12) + (m === "00" ? "" : ":" + m) + (h < 12 ? " صباحاً" : h === 12 ? " ظهراً" : h < 18 ? " عصراً" : " مساءً"); };

  /* the rule that holds on one day: a rule made for a closed period wins there only; otherwise the latest one that had already started.
     So changing one month, or moving to a new rota, never rewrites the months around it. */
  C.patternOn = function (patterns, ymd) {
    var l = (patterns || []).filter(function (p) { return !p.deleted_at && p.valid_from <= ymd && (!p.valid_to || ymd <= p.valid_to); });
    l.sort(function (a, b) { return (!!b.valid_to - !!a.valid_to) || (a.valid_from < b.valid_from ? 1 : a.valid_from > b.valid_from ? -1 : 0) || (String(a.created_at) < String(b.created_at) ? 1 : -1); });
    return l[0] || null;
  };
  C.worksOn = function (p, ymd) {
    if (!p || p.mode === "manual") return false;
    if (p.mode === "week") return (p.weekdays || []).map(Number).indexOf(dow(ymd)) >= 0;
    var w = +p.work_days || 0, n = w + (+p.rest_days || 0), anchor = p.anchor || p.valid_from; if (!w) return false;
    return ((diff(ymd, anchor) % n) + n) % n < w;
  };
  /* one day: { type: work | off | leave, start, end, minutes, changed, note } or null when nothing was ever entered for it */
  C.day = function (d, ymd) {
    var p = C.patternOn(d.patterns, ymd), o = (d.overrides || []).filter(function (x) { return !x.deleted_at && x.day === ymd; })[0], type = o ? o.kind : p ? (C.worksOn(p, ymd) ? "work" : "off") : null;
    if (!type) return null; var s = hm((o && o.start_time) || (p && p.start_time) || "08:00"), e = hm((o && o.end_time) || (p && p.end_time) || "15:00"), r = { day: ymd, type: type, changed: !!o, note: (o && o.note) || "", row: o || null };
    if (type === "work") { r.start = s; r.end = e; r.minutes = C.minutes(s, e); r.overnight = C.overnight(s, e); }
    return r;
  };
  /* the small sign a day gets on other calendars: shift (12 hours or more), work, leave, or nothing for a rest day */
  C.mark = function (x) { return !x ? "" : x.type === "leave" ? "leave" : x.type === "work" ? (x.minutes >= 720 ? "shift" : "work") : ""; };
  C.line = function (x) { return !x ? "" : x.type === "leave" ? "إجازة" : x.type === "off" ? "استراحة" : (x.minutes >= 720 ? "خفارة" : "دوام") + " من " + C.clock(x.start) + " لحد " + C.clock(x.end); };
  /* days changed by hand that a rota just saved (p) meets: from the first of the month it starts in, even before its first day, to its end.
     Days of a month filled by hand are left out: there the days themselves are the rota, not changes to one */
  C.exceptions = function (overrides, p, patterns) {
    var from = p.valid_from.slice(0, 7) + "-01";
    return (overrides || []).filter(function (o) { if (o.deleted_at || o.day < from || (p.valid_to && o.day > p.valid_to)) return false; var pt = C.patternOn(patterns, o.day); return !(pt && pt.mode === "manual"); }).sort(function (a, b) { return a.day < b.day ? -1 : 1; });
  };
  C.month = function (d, ym) { var out = [], last = +C.monthEnd(ym).slice(8); for (var i = 1; i <= last; i++) out.push(C.day(d, ym + "-" + pad(i)) || { day: ym + "-" + pad(i), type: "" }); return out; };
  C.totals = function (days) { var t = { work: 0, off: 0, leave: 0, minutes: 0 }; days.forEach(function (x) { if (x.type) t[x.type]++; if (x.type === "work") t.minutes += x.minutes; }); return t; };

  /* what is running now (also a shift that began yesterday) and the next one. now = { ymd, hm } on the person's own clock */
  C.next = function (d, now) {
    var t = min(now.hm), y = C.day(d, addD(now.ymd, -1)), cur = null, nx = null, i, x, wait;
    if (y && y.type === "work" && y.overnight && min(y.end) > t) cur = { shift: y, left: min(y.end) - t };
    for (i = 0; i <= 120 && !nx; i++) {
      x = C.day(d, addD(now.ymd, i)); if (!x || x.type !== "work") continue; wait = i * 1440 + min(x.start) - t;
      if (wait > 0) nx = { shift: x, days: i, wait: wait }; else if (!cur && wait + x.minutes > 0) cur = { shift: x, left: wait + x.minutes };
    }
    return { now: cur, next: nx };
  };
  /* ---------- other fixed work beside the main rota (a university, a clinic). Kept in the person's own settings:
     { id, name, weekdays, start_time, end_time, from, off: [days without it] } ---------- */
  C.jobName = function (j) { return /^(ال)?دوام/.test(j.name) ? j.name : "دوام " + j.name; };
  C.jobsOn = function (d, ymd) {
    return ((d && d.jobs) || []).filter(function (j) { return (!j.from || j.from <= ymd) && (j.weekdays || []).map(Number).indexOf(dow(ymd)) >= 0 && (j.off || []).indexOf(ymd) < 0; })
      .map(function (j) { var s = hm(j.start_time), e = hm(j.end_time); return { id: j.id, name: C.jobName(j), day: ymd, start: s, end: e, minutes: C.minutes(s, e), overnight: C.overnight(s, e) }; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  };
  C.nextJob = function (d, now) {
    var t = min(now.hm), cur = null, nx = null;
    for (var i = -1; i <= 60 && !nx; i++) C.jobsOn(d, addD(now.ymd, i)).forEach(function (s) { var b = i * 1440 + min(s.start) - t; if (b <= 0 && b + s.minutes > 0) cur = cur || { shift: s, left: b + s.minutes }; else if (b > 0 && (!nx || b < nx.wait)) nx = { shift: s, days: i, wait: b }; });
    return { now: cur, next: nx };
  };
  C.jobValid = function (j) { return !String(j.name || "").trim() ? "اكتب اسم الدوام الثاني، مثل: الجامعة." : !(j.weekdays || []).length ? "اختار يوم واحد عالأقل." : !j.start_time || !j.end_time ? "اكتب وقت البداية والنهاية." : !j.from ? "اختار من شوكت يبدي." : ""; };
  /* the other work on a day meets the main duty: that day's, one still running from the day before, or one starting before it ends */
  C.meets = function (d, ymd) {
    var main = [-1, 0, 1].map(function (i) { var x = C.day(d, addD(ymd, i)); return x && x.type === "work" ? [i * 1440 + min(x.start), i * 1440 + min(x.start) + x.minutes] : null; }).filter(Boolean);
    return C.jobsOn(d, ymd).filter(function (s) { var a = min(s.start), b = a + s.minutes; return main.some(function (m) { return m[0] < b && a < m[1]; }); });
  };
  /* a day marked «دوام» by hand, without a note, right beside a duty day of a rota that rests between duties: usually left over from before the rota was set.
     It is only asked about, never changed */
  C.oddDay = function (d, today) {
    return (d.overrides || []).filter(function (o) {
      if (o.deleted_at || o.kind !== "work" || o.note || o.day < addD(today, -1) || o.day > addD(today, 14)) return false;
      var p = C.patternOn(d.patterns, o.day), n = C.patternOn(d.patterns, addD(o.day, 1)), b = C.patternOn(d.patterns, addD(o.day, -1)); function on(x, y) { return !!x && x.mode === "cycle" && +x.rest_days > 0 && C.worksOn(x, y); }
      return !(p && (p.mode === "manual" || C.worksOn(p, o.day))) && (on(n, addD(o.day, 1)) || on(b, addD(o.day, -1)));
    }).sort(function (a, b) { return a.day < b.day ? -1 : 1; })[0] || null;
  };
  /* two short lines for the small square on the home page: what runs now, otherwise the nearest of the main duty and the other work */
  C.brief = function (d, now) {
    var a = C.next(d, now), j = C.nextJob(d, now), c = a.now || j.now, n = !a.next ? j.next : !j.next || a.next.wait <= j.next.wait ? a.next : j.next;
    function nm(s) { return s.name || (s.minutes >= 720 ? "خفارة" : "دوام"); }
    if (c) return { v: nm(c.shift) + " هسه", s: "لحد " + C.clock(c.shift.end) }; return n ? { v: C.dayName(n.days, n.shift.day), s: nm(n.shift) + " " + C.clock(n.shift.start) } : null;
  };
  C.waitText = function (m) { if (m < 1440) return C.hoursText(m >= 180 ? Math.floor(m / 60) * 60 : m); var d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return count(d, ["يوم", "يومين", "أيام"]) + (d < 3 && h ? " و" + count(h, ["ساعة", "ساعتين", "ساعات"]) : ""); };
  C.DOW = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  C.shiftName = function (s) { return s.minutes >= 720 ? "خفارة " + C.hoursText(s.minutes) : "دوام"; };
  C.dayName = function (n, ymd) { return n === 0 ? "اليوم" : n === 1 ? "باچر" : n === 2 ? "بعد باچر" : n < 7 ? "يوم " + C.DOW[dow(ymd)] : "بعد " + count(n, ["يوم", "يومين", "أيام"]); };
  C.valid = function (p) {
    if (!p.start_time || !p.end_time) return "اكتب وقت البداية والنهاية.";
    if (p.mode === "week" && !(p.weekdays || []).length) return "اختار يوم واحد عالأقل.";
    if (p.mode === "cycle") { if (!(+p.work_days >= 1 && +p.work_days <= 60)) return "أيام الدوام من 1 إلى 60."; if (!(+p.rest_days >= 0 && +p.rest_days <= 60) || p.rest_days === "") return "أيام الاستراحة من 0 إلى 60."; if (!p.anchor) return "اختار أول يوم دوام بالدورة."; }
    if (!p.valid_from) return "اختار من شوكت يبدي هذا النظام."; if (p.valid_to && p.valid_to < p.valid_from) return "تاريخ النهاية قبل البداية.";
    return "";
  };

  /* ---------- service and dates ---------- */
  /* whole years, months and days between two dates */
  C.span = function (from, to) {
    if (!from || from > to) return null; var y = +to.slice(0, 4) - +from.slice(0, 4), m = +to.slice(5, 7) - +from.slice(5, 7), d = +to.slice(8, 10) - +from.slice(8, 10);
    if (d < 0) { m--; var pm = C.shiftM(to.slice(0, 7), -1), len = +C.monthEnd(pm).slice(8); d = len - Math.min(+from.slice(8, 10), len) + +to.slice(8, 10); } if (m < 0) { y--; m += 12; }
    return { years: y, months: m, days: d };
  };
  C.spanText = function (s) { if (!s) return ""; return [s.years ? count(s.years, ["سنة", "سنتين", "سنوات"]) : "", s.months ? count(s.months, ["شهر", "شهرين", "أشهر"]) : "", s.days ? count(s.days, ["يوم", "يومين", "أيام"]) : ""].filter(Boolean).join(" و") || "أول يوم"; };

  C.TRACKS = { raise: ["العلاوة", "العلاوة القادمة", "up"], promotion: ["الترفيع", "الترفيع القادم", "star"] };
  C.STATUS = [["none", "لم تبدأ"], ["papers", "جمع المستمسكات"], ["submitted", "قيد التقديم"], ["follow", "قيد المتابعة"], ["ordered", "صدر الأمر الإداري"], ["done", "تم الإنجاز"]];
  C.statusText = function (s) { return (C.STATUS.filter(function (x) { return x[0] === s; })[0] || C.STATUS[0])[1]; };
  C.CHECK = { raise: ["تأييد الخدمة", "آخر أمر علاوة", "المستمسكات المطلوبة"], promotion: ["تأييد الخدمة", "تأييد العقوبات عند الحاجة", "آخر أمر ترفيع", "آخر أمر علاوة", "المستمسكات المطلوبة"] };
  C.REMIND = [90, 30, 7];
  C.reminders = function (text) { var l = String(text || "").replace(/[٠-٩]/g, function (c) { return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }).split(/[^0-9]+/).filter(Boolean).map(Number).filter(function (n) { return n >= 1 && n <= 365; }); return l.filter(function (x, i) { return l.indexOf(x) === i; }).sort(function (a, b) { return b - a; }).slice(0, 6); };
  /* countdown and time progress from the two dates the person entered */
  C.track = function (t, today) {
    if (!t || !t.next_date) return { set: false, left: null, pct: null, text: "" };
    var left = diff(t.next_date, today), all = t.last_date ? diff(t.next_date, t.last_date) : 0;
    return { set: true, left: left, pct: all > 0 ? Math.max(0, Math.min(100, Math.round((all - left) / all * 100))) : null,
      text: left === 0 ? "موعدها اليوم" : left < 0 ? "مر على موعدها " + C.spanText(C.span(t.next_date, today)) : "باقي " + C.spanText(C.span(today, t.next_date)) };
  };
  /* inside the window of the earliest chosen reminder and not finished */
  C.near = function (t, today) { var x = C.track(t, today); return x.set && t.status !== "done" && x.left <= Math.max.apply(null, [7].concat(t.remind_days || [])); };

  C.RECORDS = [["thanks", "كتاب شكر وتقدير", "star"], ["leave", "إجازة", "sun"], ["course", "دورة", "book"], ["order", "أمر إداري", "receipt"], ["raise", "علاوة", "up"], ["promotion", "ترفيع", "star"], ["case", "معاملة", "briefcase"]];
  C.recordKind = function (k) { return C.RECORDS.filter(function (x) { return x[0] === k; })[0] || C.RECORDS[6]; };
  C.CERTS = ["ابتدائية", "متوسطة", "إعدادية", "دبلوم", "بكالوريوس", "دبلوم عالي", "ماجستير", "دكتوراه"];
  C.FIELDS = [["body", "الوزارة أو الجهة", "body"], ["gov", "المحافظة", "gov"], ["dept", "الدائرة", "text"], ["place", "مكان العمل", "text"], ["title", "العنوان الوظيفي", "text"], ["cert", "الشهادة", "cert"], ["major", "الاختصاص", "text"], ["hired", "تاريخ التعيين", "date"], ["grade", "الدرجة الوظيفية", "grade"], ["step", "المرحلة", "step"], ["nominal", "الراتب الاسمي", "money"], ["received", "الراتب المستلم", "money"]];
  /* suggestions while typing. norm = the same Arabic spelling rules as the university search */
  C.bodies = function (list, q, norm) { q = norm(q); return list.filter(function (x) { return !q || q.split(" ").every(function (w) { return norm(x).split(" ").some(function (y) { return y.indexOf(w) >= 0; }); }); }).slice(0, 8); };
  /* a duty roster is for people who work for somebody; the career file is for government employees */
  C.hasCareer = function (roles) { return (roles || []).indexOf("gov_employee") >= 0; };
  C.hasDuty = function (roles) { return ["gov_employee", "private_employee", "medical"].some(function (r) { return (roles || []).indexOf(r) >= 0; }); };

  if (typeof module !== "undefined" && module.exports) module.exports = C; else { root.Dafter = root.Dafter || {}; root.Dafter.career = C; }
})(typeof window !== "undefined" ? window : this);
