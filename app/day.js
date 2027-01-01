/* نرتّبها «شنو عندك اليوم؟» and «خلّينا نرتّب باچر»: the rules. Pure, offline, no AI, no DOM. Browser: Dafter.dayof ; Node: module.exports.
   It only READS what is already saved (duty, lectures, appointments, tasks, money dates, children, people) and stores nothing.
   Titles only, never an amount, so nothing here needs hiding. Money is «موعد», never «paid».
   d = { today, parent, tasks, cm, cp, pl, fm, fs, events, schedule, career: {patterns, overrides, tracks} | null, contacts, ht }
   item = { k, time, rank, icon, title, sub, href } */
(function (root) {
  "use strict";
  var Y = {}, node = typeof module !== "undefined" && module.exports, D = root.Dafter || {};
  var F = node ? require("./finance.js") : D.fin, K = node ? require("./kids.js") : D.kids, C = node ? require("./career.js") : D.career, T = node ? require("./tasks.js") : D.task, N = node ? require("./nasi.js") : D.nasi, H = node ? require("./household.js") : D.house;
  var addD = K.addD, diff = K.diff;
  function day(x) { return x ? String(x).slice(0, 10) : null; }
  function hm(x) { return x ? String(x).slice(0, 5) : ""; }
  function live(l) { return (l || []).filter(function (x) { return !x.deleted_at; }); }
  function at(t) { return " الساعة " + C.clock(t); }
  Y.count = function (n, one, two, few) { return n === 1 ? one : n === 2 ? two : n + " " + (n % 100 >= 3 && n % 100 <= 10 ? few : one); };
  /* whose dates count: the owner's own file, and the children only for a father or a mother */
  Y.people = function (d) { return live(d.fm).filter(function (m) { return m.kind === "self" || (d.parent && m.kind === "child"); }); };
  function nameOf(d, id) { var m = Y.people(d).filter(function (x) { return x.id === id; })[0]; return m && m.kind !== "self" ? m.name : ""; }
  function titled(t, name) { return !name || t.indexOf(name) >= 0 ? t : t + " ل" + (/^ال/.test(name) ? "ل" + name.slice(2) : name); }
  function memberHref(d, x) { return x.src === "planned" ? "/money/planned" : x.src === "commitment" ? "/money/commitments" : nameOf(d, x.member_id) ? "/family/member/" + x.member_id : "/study"; }

  /* unpaid money dates between two days: monthly commitments and planned expenses, each once. Before the day it was added nothing is owed */
  Y.money = function (d, from, to) {
    var out = [];
    for (var ms = from.slice(0, 7); ms <= to.slice(0, 7); ms = K.shiftM(ms, 1)) F.commitmentsMonth(live(d.cm), d.cp || [], ms + "-01").forEach(function (i) {
      var since = day(i.commitment.start_date) || day(i.commitment.created_at); if (i.status !== "due" || i.due_date < from || i.due_date > to || (since && i.due_date < since)) return;
      out.push({ date: i.due_date, name: titled(i.commitment.name, nameOf(d, i.commitment.member_id)), href: "/money/commitments" });
    });
    live(d.pl).forEach(function (p) { var on = day(p.expected_date); if (on && on >= from && on <= to && p.status !== "paid" && p.status !== "cancelled") out.push({ date: on, name: titled(p.name, nameOf(d, p.member_id)), href: "/money/planned" }); });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  };
  /* exams, check-ups, meetings, birthdays of the people above. Money is left out here: Y.money has it */
  Y.dates = function (d, from, to) { return K.calendar({ members: Y.people(d), events: d.events, subjects: d.fs }, from, to).filter(function (x) { return !x.done; }); };
  /* the day and hour a task is about (its reminder counts when it has no date) */
  Y.taskAt = function (t, tz) { if (t.scheduled_date) return { ymd: t.scheduled_date, hm: hm(t.scheduled_time) }; var p = t.remind_at && T.local(t.remind_at, tz); return p ? { ymd: p.ymd, hm: p.hm } : null; };
  function open(t) { return !t.deleted_at && t.status !== "done" && t.status !== "dropped"; }

  /* everything fixed on one day. o.now = "HH:MM" leaves out what has already ended (used for today only) */
  Y.items = function (d, on, o) {
    o = o || {}; var out = [], now = o.now || "", tz = o.tz || "Asia/Baghdad", self = live(d.fm).filter(function (m) { return m.kind === "self"; })[0];
    function add(k, rank, time, icon, title, sub, href) { out.push({ k: k, rank: rank, time: time || "", icon: icon, title: title, sub: sub || "", href: href }); }
    if (d.career) {
      var y = C.day(d.career, addD(on, -1)), x = C.day(d.career, on);
      if (y && y.type === "work" && y.overnight && y.end > now) add("duty", 0, "00:00", "briefcase", (C.shiftName(y) === "دوام" ? "دوامك يخلص" : "خفارتك تخلص") + at(y.end), "", "/duty");
      if (x && x.type === "work" && (x.overnight || !now || x.end > now)) add("duty", 0, x.start, "briefcase", (now && x.start <= now ? (C.shiftName(x) === "دوام" ? "إنت بالدوام هسه" : "إنت بالخفارة هسه") : "عندك " + C.shiftName(x) + at(x.start)), (C.shiftName(x) === "دوام" ? "يخلص" : "تخلص") + at(x.end) + (x.overnight ? " من اليوم اللي بعده" : ""), "/duty");
      C.jobsOn(d.career, addD(on, -1)).forEach(function (j) { if (j.overnight && j.end > now) add("job", 0, "00:00", "briefcase", j.name + " يخلص" + at(j.end), "", "/duty"); });
      C.jobsOn(d.career, on).forEach(function (j) { if (j.overnight || !now || j.end > now) add("job", 0, j.start, "briefcase", now && j.start <= now ? "إنت هسه بـ" + j.name : "عندك " + j.name + at(j.start), "يخلص" + at(j.end) + (j.overnight ? " من اليوم اللي بعده" : ""), "/duty"); });
      if (x && x.type === "leave") add("leave", 0, "", "sun", "إجازة من الدوام", x.note, "/duty");
      live(d.career.tracks).forEach(function (t) { if (t.next_date === on && t.status !== "done") add("career", 2, "", "star", "موعد " + C.TRACKS[t.kind][0], "حسب التاريخ اللي كتبته", "/career"); });
    }
    if (self) {
      var all = K.lessons(d.schedule, self.id, new Date(on + "T12:00:00Z").getUTCDay()), l = now ? all.filter(function (r) { return String(r.end_time || r.start_time || "99").slice(0, 5) > now; }) : all, sch = self.life_stage === "school";
      if (l.length) add("lessons", 1, hm(l[0].start_time), "cap", (l.length < all.length ? "باقي " : "عندك ") + (sch ? Y.count(l.length, "درس", "درسين", "دروس") : Y.count(l.length, "محاضرة", "محاضرتين", "محاضرات")), (l.length > 1 ? "أول" + (sch ? "ه " : "ها ") : "") + l[0].title + (l[0].start_time ? at(l[0].start_time) : ""), "/study");
    }
    Y.dates(d, on, on).forEach(function (x) { if (now && x.time && x.time < now) return; var nm = nameOf(d, x.member_id); add(x.type === "exam" ? "exam" : "date", x.type === "exam" ? 1 : 2, x.time, x.icon, titled(x.title, nm), [x.time ? at(x.time).trim() : "", (x.row && x.row.place) || ""].filter(Boolean).join(" · "), memberHref(d, x)); });
    live(d.tasks).filter(open).forEach(function (t) { var w = Y.taskAt(t, tz); if (!w || w.ymd !== on || !w.hm || (now && w.hm < now)) return; add("task", +t.priority === 1 ? 1 : 3, w.hm, +t.priority === 1 ? "star" : "clock", t.title, at(w.hm).trim(), "/daily/" + t.id); });
    Y.money(d, on, on).forEach(function (m) { add("money", 2, "", "card", "موعد " + m.name, "أكّده من تدفعه", m.href); });
    if (o.people !== false) N.special(d.contacts || [], on, 0).forEach(function (s) { add("people", 3, "", "nasi", s.kind === "birthday" ? "عيد ميلاد " + s.c.name : (s.c.occasion || "مناسبة") + " (" + s.c.name + ")", s.kind === "birthday" ? "لا تنسى تباركل" + N.g(s.c).h : "", "/nasi/" + s.id); });
    var ht = live(d.ht).filter(function (h) { return H.status(h, on).due === on && h.is_active !== false; }).length; if (ht) add("house", 4, "", "house", "شغل البيت: " + Y.count(ht, "مهمة", "مهمتين", "مهام"), "", "/family/tasks");
    /* things with an hour come in the order of the day, the rest by importance */
    return out.sort(function (a, b) { return a.time && b.time ? (a.time < b.time ? -1 : a.time > b.time ? 1 : a.rank - b.rank) : a.time ? -1 : b.time ? 1 : a.rank - b.rank; });
  };
  /* tasks planned for a day that have no hour: only a number, the list itself is elsewhere */
  Y.untimed = function (d, on, tz) { return live(d.tasks).filter(open).filter(function (t) { var w = Y.taskAt(t, tz); return w && w.ymd === on && !w.hm; }); };

  /* close, but not that day: money, exams, and the career dates the person asked to be reminded of */
  Y.soon = function (d, after, days) {
    var from = addD(after, 1), to = addD(after, days), base = d.today, out = [];
    function left(date) { return "باقي " + K.days(diff(date, base)) + " على "; }
    Y.money(d, from, to).forEach(function (m) { out.push({ k: "money", date: m.date, icon: "card", title: left(m.date) + m.name, href: m.href }); });
    Y.dates(d, from, to).forEach(function (x) { if (x.type !== "exam") return; out.push({ k: "exam", date: x.date, icon: "pencil", title: left(x.date) + titled(x.title, nameOf(d, x.member_id)), href: memberHref(d, x) }); });
    if (d.career) live(d.career.tracks).forEach(function (t) { if (t.status === "done" || !t.next_date || t.next_date < from) return; var n = diff(t.next_date, base); if (t.next_date <= to || (t.remind_days || []).map(Number).indexOf(n) >= 0) out.push({ k: "career", date: t.next_date, icon: "star", title: left(t.next_date) + "موعد " + C.TRACKS[t.kind][0], href: "/career" }); });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  };
  /* money whose day passed without being marked. Said as a question: it may be paid and just not recorded */
  Y.unmarked = function (d) { return Y.money(d, addD(d.today, -31), addD(d.today, -1)).reverse(); };

  /* what is still open tonight: today's tasks first, then the late ones */
  Y.leftover = function (organized) { var seen = {}, o = organized; return [].concat(o.day.urgent, o.day.today, o.day.reminder, o.overdue).filter(function (t) { return !seen[t.id] && (seen[t.id] = 1); }); };
  Y.leftText = function (n) { return n === 1 ? "عندك مهمة وحدة بعدك ما كملتها" : "عندك " + Y.count(n, "مهمة", "مهمتين", "مهام") + " بعدك ما كملتهن"; };
  Y.EVENING = 18;
  /* optional: it can be switched off, and after «خلصت» it stays quiet for the night */
  Y.evening = function (setup, now) { var e = (setup || {}).evening || {}; return now.hour >= Y.EVENING && !e.off ? (e.done === now.ymd ? "done" : "ask") : ""; };
  Y.line = function (items, untimed, left) {
    var a = []; if (items[0]) a.push(items[0].title); if (items.length > 1) a.push("وياها " + Y.count(items.length - 1, "شي ثاني", "شيئين", "أشياء")); else if (untimed) a.push(Y.count(untimed, "مهمة وحدة", "مهمتين", "مهام") + " لباچر");
    return a.length ? a.join("، ") : left ? Y.leftText(left) : "باچر فارغ لحد الآن";
  };
  if (node) module.exports = Y; else D.dayof = Y;
})(typeof window !== "undefined" ? window : globalThis);
