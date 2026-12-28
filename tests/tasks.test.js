/* node tests/tasks.test.js — task buckets, repeating dates, time zones */
"use strict";
var T = require("../app/tasks.js"), n = 0, bad = 0, B = "Asia/Baghdad", TODAY = "2026-12-29"; // Tuesday
function eq(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL " + m + " → " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); } }
var id = 0; function t(o) { return Object.assign({ id: "t" + (++id), title: "x", status: "todo", priority: 2, scheduled_date: null, created_at: "2026-12-29T07:00:00Z", updated_at: "2026-12-29T07:00:00Z" }, o); }
var OLD = "2026-12-20T07:00:00Z"; function b(o) { return T.bucket(t(o), TODAY, B); }

eq(b({}), "today", "added today, no date");
eq(b({ scheduled_date: TODAY }), "today", "added today for today");
eq(b({ scheduled_date: TODAY, created_at: OLD }), "reminder", "added before, due today");
eq(b({ created_at: OLD }), "previous", "old, no date: never late");
eq(b({ scheduled_date: "2026-12-28", created_at: OLD }), "overdue", "yesterday");
eq(b({ scheduled_date: "2026-12-28" }), "overdue", "added today with a past date");
eq(b({ scheduled_date: "2026-12-30" }), "upcoming", "added today for tomorrow");
eq(b({ priority: 1 }), "urgent", "urgent"); eq(b({ priority: 1, created_at: OLD }), "urgent", "urgent, old, no date");
eq(b({ priority: 1, scheduled_date: "2026-12-01" }), "overdue", "late wins over urgent");
eq(b({ status: "done", scheduled_date: "2026-12-01" }), "done", "done is never late");
eq(b({ status: "dropped", scheduled_date: "2026-12-01" }), "dropped", "dropped");
eq(b({ status: "postponed", scheduled_date: "2026-12-01" }), "previous", "postponed with a past date is not late");
eq(b({ status: "postponed", scheduled_date: "2027-01-05" }), "upcoming", "postponed to a date");
eq(b({ created_at: OLD, remind_at: "2026-12-29T17:00:00Z" }), "reminder", "undated with a reminder today");
eq(b({ created_at: OLD, remind_at: "2027-01-02T17:00:00Z" }), "upcoming", "undated with a later reminder");
eq(b({ created_at: OLD, remind_at: "2026-12-25T17:00:00Z" }), "previous", "undated, reminder passed: not late");
/* the day starts at local midnight */
eq(b({ created_at: "2026-12-28T21:30:00Z" }), "today", "00:30 in Baghdad is today"); eq(b({ created_at: "2026-12-28T20:30:00Z" }), "previous", "23:30 in Baghdad is yesterday");
eq(T.bucket(t({ created_at: "2026-12-28T21:30:00Z" }), TODAY, "Europe/London"), "previous", "same moment in London is yesterday");

var list = [t({ title: "a" }), t({ title: "u", priority: 1, scheduled_date: TODAY }), t({ title: "uf", priority: 1, scheduled_date: "2027-01-03" }), t({ title: "ul", priority: 1, scheduled_date: "2026-12-01" }), t({ title: "l", scheduled_date: "2026-12-27" }),
  t({ title: "r", scheduled_date: TODAY, created_at: OLD }), t({ title: "p", created_at: OLD }), t({ title: "d", status: "done", scheduled_date: TODAY }), t({ title: "dl", status: "done", scheduled_date: "2026-12-27", created_at: OLD }),
  t({ title: "do", status: "done", scheduled_date: "2026-12-20", updated_at: OLD }), t({ title: "x", status: "dropped" }), t({ title: "del", deleted_at: OLD })];
var o = T.organize(list, TODAY, B), nm = function (a) { return a.map(function (x) { return x.title; }).sort().join(); };
eq(nm(o.urgent), "u,uf", "urgent list"); eq(nm(o.overdue), "l,ul", "overdue list"); eq(nm(o.upcoming), "uf", "upcoming"); eq(nm(o.previous), "p", "previous"); eq(nm(o.done), "d,dl,do", "done");
eq([nm(o.day.urgent), nm(o.day.today), nm(o.day.reminder), nm(o.day.done)], ["u", "a", "r", "d,dl"], "today's sections");
eq(o.urgent.filter(function (x) { return o.overdue.indexOf(x) >= 0; }).length, 0, "counters never share a task");
Object.keys(o).forEach(function (k) { if (Array.isArray(o[k])) eq(new Set(o[k]).size, o[k].length, "no repeats in " + k); });
var day = [].concat(o.day.urgent, o.day.today, o.day.reminder, o.day.done); eq(new Set(day).size, day.length, "no repeats across today's sections");
eq([o.open, o.total, o.pct], [3, 5, 40], "today's progress"); eq(T.organize([], TODAY, B).pct, null, "nothing today: no fake 0%");
eq(list.filter(function (x) { return T.isToday(x, TODAY, B); }).length, o.total, "isToday agrees with the sections");

var N = T.nextDate;
eq(N("daily", null, TODAY, TODAY), "2026-12-30", "daily"); eq(N("daily", null, "2026-12-20", TODAY), "2026-12-30", "daily, missed 9 days: one next, not nine"); eq(N("daily", null, "2026-12-31", TODAY), "2027-01-01", "daily, finished early");
eq(N("weekdays", null, "2026-12-31", "2026-12-31"), "2027-01-03", "Thursday → Sunday"); eq(N("weekdays", null, TODAY, TODAY), "2026-12-30", "Tuesday → Wednesday");
eq(N("weekly", 2, TODAY, TODAY), "2027-01-05", "weekly"); eq(N("weekly", 1, TODAY, TODAY), "2027-01-04", "weekly Monday put off to Tuesday returns to Monday");
eq(N("monthly", 31, "2027-01-31", "2027-01-31"), "2027-02-28", "31 Jan → 28 Feb"); eq(N("monthly", 31, "2027-02-28", "2027-02-28"), "2027-03-31", "28 Feb → 31 Mar (no drift)"); eq(N("monthly", 5, "2026-12-05", TODAY), "2027-01-05", "monthly, late, over new year");
eq(N(null, null, TODAY, TODAY), null, "no rule"); eq([T.repeatDay("weekly", TODAY), T.repeatDay("monthly", TODAY), T.repeatDay("daily", TODAY)], [2, 29, null], "anchors");

eq(T.zoned(TODAY, "08:00", B), "2026-12-29T05:00:00.000Z", "Baghdad is UTC+3"); eq(T.zoned("2027-07-01", "08:00", "Europe/Berlin"), "2027-07-01T06:00:00.000Z", "Berlin summer"); eq(T.zoned("2027-03-28", "08:00", "Europe/Berlin"), "2027-03-28T06:00:00.000Z", "Berlin, clock-change day");
var row = T.nextRow(t({ scheduled_date: TODAY, repeat_rule: "daily", series_id: "s", remind_time: "08:00:00", remind_every_minutes: 60 }), TODAY, B);
eq([row.scheduled_date, row.remind_at, row.series_id, row.remind_every_minutes, row.id, row.status], ["2026-12-30", "2026-12-30T05:00:00.000Z", "s", 60, undefined, undefined], "next occurrence keeps the reminder time"); eq(T.nextRow(t({}), TODAY, B), null, "one-off has no next");
eq(T.movePatch(t({ scheduled_date: TODAY, remind_at: "2026-12-29T15:00:00Z" }), "2027-01-01", B), { scheduled_date: "2027-01-01", remind_at: "2027-01-01T15:00:00.000Z", remind_last_sent: null }, "reminder moves with the task");
eq(T.movePatch(t({ status: "postponed" }), "2027-01-01", B), { scheduled_date: "2027-01-01", status: "todo" }, "rescheduling reopens a postponed task"); eq(T.movePatch(t({ scheduled_date: TODAY }), null, B), { scheduled_date: null }, "remove the date");
console.log("tasks: " + (n - bad) + "/" + n + " passed"); process.exit(bad ? 1 : 0);
