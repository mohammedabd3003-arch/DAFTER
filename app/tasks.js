/* نرتّبها — task rules (pure, no page code): which list a task belongs to, repeating dates, time-zone conversion.
   Every task has exactly ONE bucket, checked in this order:
     done → dropped → overdue → urgent → upcoming → today / reminder → previous
   A task without a date is never overdue. The two counters (urgent, overdue) can never count the same task twice. */
(function (root) {
  "use strict";
  var T = {};
  function addD(ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dow(ymd) { return new Date(ymd + "T12:00:00Z").getUTCDay(); }
  function diff(a, b) { return Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000); }
  T.dayDiff = diff;

  /* ---------- time zone ---------- */
  function parts(ms, tz) {
    var o = {}; new Intl.DateTimeFormat("en-CA", { timeZone: tz || "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).forEach(function (x) { o[x.type] = x.value; });
    return { ymd: o.year + "-" + o.month + "-" + o.day, hm: o.hour + ":" + o.minute };
  }
  T.local = function (iso, tz) { var ms = Date.parse(iso); return isNaN(ms) ? null : parts(ms, tz); };
  /* wall clock in tz → ISO instant (checked twice, so daylight-saving changes land right) */
  T.zoned = function (ymd, hm, tz) {
    var want = Date.parse(ymd + "T" + hm + ":00Z"), ms = want;
    for (var i = 0; i < 2; i++) { var p = parts(ms, tz); ms += want - Date.parse(p.ymd + "T" + p.hm + ":00Z"); }
    return new Date(ms).toISOString();
  };

  /* ---------- buckets ---------- */
  function active(t) { return t.status === "todo" || t.status === "in_progress"; }
  function createdDay(t, today, tz) { var p = t.created_at && T.local(t.created_at, tz); return p ? p.ymd : today; }
  /* the day a task is about: its date, or its reminder's day when it has no date and the reminder has not passed */
  function dayOf(t, today, tz) {
    if (t.scheduled_date) return t.scheduled_date;
    var p = t.remind_at && T.local(t.remind_at, tz); return p && p.ymd >= today ? p.ymd : null;
  }
  T.bucket = function (t, today, tz) {
    if (t.status === "done") return "done";
    if (t.status === "dropped") return "dropped";
    var day = dayOf(t, today, tz), made = createdDay(t, today, tz);
    if (t.status === "postponed" && (!day || day < today)) return "previous";      // put off on purpose, no new date yet: not "late"
    if (day && day < today) return "overdue";
    if (+t.priority === 1) return "urgent";
    if (day && day > today) return "upcoming";
    if (made >= today) return "today";
    return day ? "reminder" : "previous";
  };
  T.isOverdue = function (t, today, tz) { return T.bucket(t, today, tz) === "overdue"; };
  /* finished today (updated_at is the closest thing the table has to a completion time) */
  function doneToday(t, today, tz) { var p = t.status === "done" && t.updated_at && T.local(t.updated_at, tz); return !!p && p.ymd === today; }
  T.isToday = function (t, today, tz) {
    if (t.deleted_at || t.status === "dropped") return false;
    if (doneToday(t, today, tz)) return true;
    var day = dayOf(t, today, tz);
    if (t.status === "postponed" && !day) return false;
    return day ? day === today : createdDay(t, today, tz) >= today;
  };
  function byTime(a, b) {
    var x = a.scheduled_time || "99", y = b.scheduled_time || "99";
    return x < y ? -1 : x > y ? 1 : (+a.priority || 2) - (+b.priority || 2) || String(a.created_at || "").localeCompare(String(b.created_at || ""));
  }
  function byDay(a, b) { var x = a.scheduled_date || "9999", y = b.scheduled_date || "9999"; return x < y ? -1 : x > y ? 1 : byTime(a, b); }
  /* everything the task page needs, each list without repeats */
  T.organize = function (all, today, tz) {
    var o = { urgent: [], overdue: [], upcoming: [], previous: [], done: [], all: [], day: { urgent: [], today: [], reminder: [], done: [] } };
    (all || []).forEach(function (t) {
      if (t.deleted_at) return;
      var b = T.bucket(t, today, tz), now = T.isToday(t, today, tz), day = dayOf(t, today, tz); o.all.push(t);
      if (b !== "dropped" && o[b]) o[b].push(t);
      if (b === "urgent" && day && day > today) o.upcoming.push(t);                 // still visible under its date; counted once (upcoming has no counter)
      if (now && o.day[b]) o.day[b].push(t);
    });
    o.urgent.sort(byDay); o.overdue.sort(byDay); o.upcoming.sort(byDay); o.all.sort(byDay);
    o.previous.sort(function (a, b) { return String(b.created_at || "").localeCompare(String(a.created_at || "")); });
    o.done.sort(function (a, b) { return String(b.updated_at || "").localeCompare(String(a.updated_at || "")); });
    ["urgent", "today", "reminder"].forEach(function (k) { o.day[k].sort(byTime); });
    o.open = o.day.urgent.length + o.day.today.length + o.day.reminder.length; o.total = o.open + o.day.done.length;
    o.pct = o.total ? Math.round(o.day.done.length / o.total * 100) : null;          // null = nothing today (never a fake 0%)
    return o;
  };

  /* ---------- repeating ---------- */
  T.RULES = { daily: "يومياً", weekdays: "أيام الدوام (الأحد–الخميس)", weekly: "كل أسبوع", monthly: "كل شهر" };
  /* the anchor kept on the task: weekday for weekly, day of month for monthly. A one-off postponement does not move it. */
  T.repeatDay = function (rule, ymd) { return rule === "weekly" ? dow(ymd) : rule === "monthly" ? +ymd.slice(8) : null; };
  function inMonth(y, m, day) { var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(day, last), 12)).toISOString().slice(0, 10); }
  /* first date after both the planned day and today: missed days never pile up */
  T.nextDate = function (rule, anchor, planned, today) {
    var base = planned && planned > today ? planned : today, d;
    if (rule === "daily") return addD(base, 1);
    if (rule === "weekdays") { d = addD(base, 1); while (dow(d) > 4) d = addD(d, 1); return d; }
    if (rule === "weekly") { var w = anchor === null || anchor === undefined ? dow(planned || today) : +anchor; d = addD(base, 1); while (dow(d) !== w) d = addD(d, 1); return d; }
    if (rule === "monthly") { var day = +anchor || +(planned || today).slice(8), y = +base.slice(0, 4), m = +base.slice(5, 7) - 1; d = inMonth(y, m, day); return d > base ? d : inMonth(y, m + 1, day); }
    return null;
  };
  /* the row for the next occurrence, or null when the task does not repeat */
  T.nextRow = function (t, today, tz) {
    var d = t.repeat_rule && T.nextDate(t.repeat_rule, t.repeat_day, t.scheduled_date, today); if (!d) return null;
    var hm = t.remind_time ? String(t.remind_time).slice(0, 5) : null;
    return { title: t.title, description: t.description || null, category: t.category, priority: +t.priority || 2, estimated_minutes: t.estimated_minutes || null,
      scheduled_date: d, scheduled_time: t.scheduled_time || null, repeat_rule: t.repeat_rule, repeat_day: t.repeat_day === undefined ? null : t.repeat_day, series_id: t.series_id,
      remind_time: hm, remind_at: hm ? T.zoned(d, hm, tz) : null, remind_every_minutes: hm ? t.remind_every_minutes || null : null };
  };
  /* what to save when a task moves to another day (null = no date). The reminder moves with it. */
  T.movePatch = function (t, ymd, tz) {
    var p = { scheduled_date: ymd || null }; if (t.status === "postponed") p.status = "todo";
    if (ymd && t.scheduled_date && t.remind_at) { var l = T.local(t.remind_at, tz); p.remind_at = T.zoned(addD(l.ymd, diff(ymd, t.scheduled_date)), l.hm, tz); p.remind_last_sent = null; }
    return p;
  };

  /* ---------- saving (needs the app) ---------- */
  var D = root.Dafter;
  if (D) {
    D.task = T;
    D.taskDay = function (all) { return T.organize(all, D.now().ymd, D.tz()); };
    /* The one way to tick / untick a task. A repeating task creates its next occurrence once. */
    D.setTaskDone = function (t, on) {
      return D.db.update("tasks", t.id, on ? { status: "done", completion_pct: 100 } : { status: "todo", completion_pct: 0 }).then(function (r) {
        t.status = on ? "done" : "todo"; t.completion_pct = on ? 100 : 0; t.updated_at = (r && r.updated_at) || new Date().toISOString();
        if (!t.repeat_rule || !t.series_id) return r;
        return D.taskRepeatSync(t, on).then(function () { return r; }, function (x) { D.toast(D.friendly(x, "المهمة انحفظت، بس موعدها الجاي ما انضاف"), true); return r; });
      });
    };
    D.taskRepeatSync = function (t, on) {
      return D.db.all("tasks").then(function (all) {
        var later = all.filter(function (x) { return x.series_id === t.series_id && x.id !== t.id && active(x) && (x.scheduled_date || "") > (t.scheduled_date || ""); });
        if (!on) return Promise.all(later.map(function (x) { return D.db.remove("tasks", x.id); }));     // unticked by mistake: take the next one back
        if (later.length) return;
        var row = T.nextRow(t, D.now().ymd, D.tz()); if (!row) return;
        return D.db.insert("tasks", row).then(null, function (x) { if (!/duplicate key|unique/i.test(String(x && x.message))) throw x; });   // another tab was faster
      });
    };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = T;
})(typeof window !== "undefined" ? window : global);
