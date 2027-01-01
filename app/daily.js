(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var PRI = { 1: "عاجلة", 2: "مهمة", 3: "عادية", 4: "منخفضة" };
  var STL = { todo: "لم تبدأ", in_progress: "قيد التنفيذ", done: "مكتملة", postponed: "مؤجلة", dropped: "لم تنجز" };
  function field(label, node, id) { return el("div", null, [el("label", { for: id, text: label }), node]); }
  function sel(id, opts, val) { var s = el("select", { id: id }, opts.map(function (o) { return el("option", { value: o[0], text: o[1] }); })); s.value = String(val); return s; }
  var catOpts = Object.keys(D.TASKCAT).map(function (k) { return [k, D.TASKCAT[k]]; });
  var priOpts = [1, 2, 3, 4].map(function (k) { return [String(k), PRI[k]]; });

  /* three task groups: البيت / العمل / عامة. Stored in tasks.category (no new column):
     home+family -> البيت, work -> العمل, everything else -> عامة */
  var GROUPS = [["home", "مهام البيت", "home", "home", "البيت"], ["work", "مهام العمل", "briefcase", "work", "العمل"], ["general", "مهام عامة", "daily", "personal", "عامة"]];
  D.TASK_GROUPS = GROUPS;
  /* urgent = marked «عاجلة» (priority 1) or already late */
  D.isUrgent = function (t, today) { var b = D.task.bucket(t, today, D.tz()); return b === "urgent" || b === "overdue"; };
  D.taskGroup = function (cat) { return cat === "home" || cat === "family" ? "home" : cat === "work" ? "work" : "general"; };
  /* chip picker; .value is the category to save (keeps a finer old category like "study" if its group is re-picked) */
  D.taskGroupPicker = function (cat) {
    var orig = cat || "personal", cur = orig, box = el("div", { class: "chips tgroup", role: "radiogroup", "aria-label": "نوع المهمة" });
    function paint() {
      box.textContent = "";
      GROUPS.forEach(function (g) {
        var on = D.taskGroup(cur) === g[0];
        box.appendChild(el("button", { class: "chip" + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on), "data-g": g[0], onclick: function () {
          cur = D.taskGroup(orig) === g[0] ? orig : g[3]; paint(); box.dispatchEvent(new Event("input", { bubbles: true }));
        } }, [D.icon(g[2], 16), el("span", { text: g[4] })]));
      });
    }
    paint(); Object.defineProperty(box, "value", { get: function () { return cur; } });
    return box;
  };


  /* ---------- per-task reminder sheet (bell) ---------- */
  function remindWhen(iso) { var x = new Date(iso); return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: D.tz(), weekday: "short", hour: "numeric", minute: "2-digit" }).format(x); }
  D.remindSheet = function (t, done) {
    var dlg = el("dialog", { class: "sheet", "aria-label": "تذكير بالمهمة" }), b = el("div", { class: "qs" }), pickIso = t.remind_at || null, every = t.remind_every_minutes || 0;
    var ymd = D.now().ymd, nowMs = Date.now();
    var picks = [["h1", "بعد ساعة", new Date(nowMs + 3600000).toISOString()], ["h3", "بعد 3 ساعات", new Date(nowMs + 3 * 3600000).toISOString()],
      ["tonight", "الليلة 8:00 م", D.task.zoned(ymd, "20:00", D.tz())], ["tomorrow", "باجر 9:00 ص", D.task.zoned(D.addDays(ymd, 1), "09:00", D.tz())]].filter(function (p) { return new Date(p[2]).getTime() > nowMs + 60000; });
    var picked = null, timeIn = el("input", { type: "time", id: "rmTime", class: "num", "aria-label": "ساعة التذكير" }), resolved = el("p", { class: "muted small", id: "rmResolved", "aria-live": "polite" }), passed = el("p", { class: "msg err", id: "rmPassed", role: "alert", hidden: true, text: "هذا الوقت فات، اختار وقت بعده" }), dayRow = el("div", { class: "chips", role: "group", "aria-label": "اليوم" });
    var custom = el("div", { class: "stack", id: "rmCustomBox" }, [el("label", { for: "rmTime", text: "الساعة (مثلاً 1:55 م)" }), timeIn, dayRow, passed, resolved]);
    /* hand = the day the person chose: null (follow the hour), "tom", or a later date saved before */
    var hand = null, dayPick = "today";
    if (pickIso) {
      var l = D.task.local(pickIso, D.tz()); timeIn.value = l.hm; picked = "custom";
      /* tomorrow at an hour still ahead today was a real choice; at an hour already gone it was only the next one coming */
      if (l.ymd > D.addDays(ymd, 1)) hand = l.ymd; else if (l.ymd > ymd && new Date(D.task.zoned(ymd, l.hm, D.tz())).getTime() > nowMs) hand = "tom";
      resolveCustom();
    }
    /* the day always follows the hour as it is now: still ahead = today, already gone = tomorrow */
    function plan() {
      if (!timeIn.value) return null;
      var td = D.now().ymd, tm = D.addDays(td, 1), today = D.task.zoned(td, timeIn.value, D.tz()), ahead = new Date(today).getTime() > Date.now();
      var day = hand === "tom" ? tm : hand || (ahead ? td : tm);
      return { iso: day === td ? today : D.task.zoned(day, timeIn.value, D.tz()), ahead: ahead, pick: day === td ? "today" : day === tm ? "tom" : "" };
    }
    function says(iso) { var y = D.task.local(iso, D.tz()).ymd, td = D.now().ymd; return "راح أذكّرك " + (y === td ? "اليوم، " : y === D.addDays(td, 1) ? "باجر، " : D.shortDate(y) + "، ") + remindWhen(iso); }
    function resolveCustom() {
      var p = plan(); passed.hidden = true;
      if (!p) { pickIso = null; resolved.textContent = ""; dayPick = hand === "tom" ? "tom" : "today"; return; }
      pickIso = p.iso; dayPick = p.pick; resolved.textContent = says(p.iso);
    }
    var whenRow = el("div", { class: "chips", role: "group", "aria-label": "متى" }), repRow = el("div", { class: "chips", role: "group", "aria-label": "تكرار" });
    var reps = [[0, "بدون تكرار"], [60, "كل ساعة"], [120, "كل ساعتين"], [180, "كل 3 ساعات"], [360, "كل 6 ساعات"]];
    function chip(label, on, fn, id) { return el("button", { type: "button", class: "chip" + (on ? " on" : ""), "aria-pressed": String(!!on), text: label, id: id || null, onclick: fn }); }
    function draw() {
      whenRow.textContent = ""; repRow.textContent = "";
      picks.forEach(function (p) { whenRow.appendChild(chip(p[1], picked === p[0], function () { picked = p[0]; pickIso = p[2]; draw(); }, "rm_" + p[0])); });
      whenRow.appendChild(chip("حدد الساعة", picked === "custom", function () { picked = "custom"; resolveCustom(); draw(); timeIn.focus(); }, "rm_custom"));
      custom.style.display = picked === "custom" ? "" : "none";
      dayRow.textContent = "";
      dayRow.appendChild(chip("اليوم", dayPick === "today", function () { hand = null; resolveCustom(); var p = plan(); passed.hidden = !p || p.ahead; draw(); }, "rmDay_today"));
      dayRow.appendChild(chip("باجر", dayPick === "tom", function () { hand = "tom"; resolveCustom(); draw(); }, "rmDay_tom"));
      reps.forEach(function (r) { repRow.appendChild(chip(r[1], every === r[0], function () { every = r[0]; draw(); }, "rr_" + r[0])); });
    }
    ["input", "change"].forEach(function (n) { timeIn.addEventListener(n, function () { resolveCustom(); draw(); }); });
    var note = el("p", { class: "muted small", id: "rmNote" });
    function setNote(on) { note.textContent = on ? "التكرار يشتغل من الساعة 7 صباحاً حتى 10 مساءً فقط، ويتوقف إذا أنجزت المهمة." : "فعّل التنبيهات حتى توصلك التذكيرات."; }
    setNote(true);
    var warn = el("div", { class: "msg", id: "rmWarn", style: "display:none" }, [document.createTextNode("التنبيهات مطفية على هذا الجهاز. "), el("a", { href: "#/notifications", text: "فعّلها من هنا", onclick: function () { dlg.close(); } })]);
    if (D.push && D.push.status) D.push.status().then(function (st) { if (st !== "on") warn.style.display = ""; });
    var save = el("button", { class: "btn primary", type: "button", id: "rmSave", text: "احفظ التذكير", onclick: function () {
      if (picked === "custom" && pickIso) {                                                // the sheet may have been open a while: count again, and never save a day that was not shown
        var shown = pickIso; resolveCustom(); draw();
        if (pickIso !== shown) { passed.hidden = false; return; }
      }
      if (!pickIso || isNaN(new Date(pickIso).getTime())) return D.msg(b, "اختر وقت التذكير.", true);
      if (new Date(pickIso).getTime() <= Date.now()) return D.msg(b, "الوقت اللي اخترته راح. اختر وقت جاي.", true);
      D.db.update("tasks", t.id, Object.assign({ remind_at: pickIso, remind_every_minutes: every || null, remind_last_sent: null }, t.repeat_rule ? { remind_time: D.task.local(pickIso, D.tz()).hm } : {})).then(function (r) { t.remind_at = pickIso; t.remind_every_minutes = every || null; dlg.close(); D.toast(says(pickIso)); if (done) done(); }).catch(function (e) { D.msg(b, "ما انحفظ: " + (e && e.message || e), true); });
    } });
    var clear = t.remind_at ? el("button", { class: "btn quiet", type: "button", id: "rmClear", text: "إلغاء التذكير", onclick: function () {
      D.db.update("tasks", t.id, Object.assign({ remind_at: null, remind_every_minutes: null }, t.repeat_rule ? { remind_time: null } : {})).then(function () { t.remind_at = null; t.remind_every_minutes = null; dlg.close(); D.toast("انلغى التذكير"); if (done) done(); }).catch(function (e) { D.msg(b, "ما انلغى: " + (e && e.message || e), true); });
    } }) : null;
    b.appendChild(el("div", { class: "qs-h" }, [el("h2", { class: "h2", text: "تذكير: " + t.title }), el("button", { class: "back", type: "button", "aria-label": "إغلاق", onclick: function () { dlg.close(); } }, [D.icon("close", 18)])]));
    b.appendChild(el("div", { class: "stack" }, [warn, el("label", { text: "متى أذكّرك؟" }), whenRow, custom, el("label", { text: "تكرار" }), repRow, note, save, clear].filter(Boolean)));
    dlg.appendChild(b); document.body.appendChild(dlg); dlg.addEventListener("close", function () { dlg.remove(); }); draw(); dlg.showModal();
  };
  function bell(t, redraw) {
    return el("button", { class: "icbtn bell" + (t.remind_at ? " on" : ""), type: "button", "aria-label": t.remind_at ? "تذكير " + remindWhen(t.remind_at) + " — تعديل" : "أضف تذكير", "aria-pressed": String(!!t.remind_at), onclick: function () { D.remindSheet(t, redraw); } }, [D.icon("bell", 18)]);
  }

  /* ---------- postpone / reschedule sheet ---------- */
  function daysAr(n) { return n === 1 ? "يوم" : n === 2 ? "يومين" : n <= 10 ? n + " أيام" : n + " يوم"; }
  D.moveSheet = function (t, done) {
    var today = D.now().ymd, dlg = el("dialog", { class: "sheet", "aria-label": "تأجيل المهمة" }), b = el("div", { class: "qs" }), busy = false;
    function move(ymd) {
      if (busy) return; busy = true;
      var patch = D.task.movePatch(t, ymd, D.tz()), back = {}; Object.keys(patch).forEach(function (k) { back[k] = t[k] === undefined ? null : t[k]; });
      D.db.update("tasks", t.id, patch).then(function () {
        Object.assign(t, patch); dlg.close();
        D.toastUndo(ymd === today ? "صارت لليوم" : ymd ? "تأجلت إلى " + D.arDate(ymd).split("،").slice(0, 2).join("،") : "صارت بدون موعد", function () { return D.db.update("tasks", t.id, back); });
        if (done) done();
      }).catch(function (x) { busy = false; D.msg(b, D.friendly(x, "ما انحفظ"), true); });
    }
    var picks = [["today", "اليوم", today], ["tom", "باچر", D.addDays(today, 1)], ["two", "بعد يومين", D.addDays(today, 2)], ["week", "بعد أسبوع", D.addDays(today, 7)]].filter(function (p) { return p[2] !== t.scheduled_date; });
    var date = el("input", { type: "date", id: "mvDate", value: t.scheduled_date && t.scheduled_date > today ? t.scheduled_date : D.addDays(today, 1), "aria-label": "تاريخ ثاني" });
    b.appendChild(el("div", { class: "qs-h" }, [el("h2", { class: "h2", text: "لشوكت نأجلها؟" }), el("button", { class: "back", type: "button", "aria-label": "إغلاق", onclick: function () { dlg.close(); } }, [D.icon("close", 18)])]));
    b.appendChild(el("div", { class: "stack" }, [el("p", { class: "muted", text: t.title }),
      el("div", { class: "mv-grid" }, picks.map(function (p) { return el("button", { type: "button", class: "btn secondary", id: "mv_" + p[0], text: p[1], onclick: function () { move(p[2]); } }); })),
      el("div", null, [el("label", { text: "أو اختر يوم" }), date]),
      el("button", { type: "button", class: "btn primary", id: "mvSave", text: "انقلها لهذا اليوم", onclick: function () { if (!date.value) return D.msg(b, "اختر التاريخ.", true); if (date.value < today) return D.msg(b, "هذا اليوم راح. اختر يوم جاي.", true); move(date.value); } }),
      t.scheduled_date && !t.repeat_rule ? el("button", { type: "button", class: "btn quiet", id: "mv_none", text: "خليها بدون موعد", onclick: function () { move(null); } }) : null,
      t.repeat_rule ? el("p", { class: "muted small", text: "ينتقل هذا الموعد بس، والتكرار يبقى على وقته." }) : null].filter(Boolean)));
    dlg.appendChild(b); document.body.appendChild(dlg); dlg.addEventListener("close", function () { dlg.remove(); }); dlg.showModal();
  };

  /* ---------- the day page ---------- */
  D.dailyView = function (p, q) {
    var g = q.g || "all", f = q.f || "today", term = (q.s || "").trim();
    if (g === "urgent") { f = "urgent"; g = "all"; }                                  // older links
    if (["today", "urgent", "overdue", "soon", "done", "prev", "all"].indexOf(f) < 0) f = "today";
    if (term) f = "all";
    function url(nf, ng, s) { return "/daily?f=" + nf + (ng && ng !== "all" ? "&g=" + ng : "") + (s ? "&s=" + encodeURIComponent(s) : ""); }
    return D.db.all("tasks").then(function (all) {
      var today = D.now().ymd, nowHm = ("0" + D.now().hour).slice(-2) + ":" + ("0" + D.now().min).slice(-2), o = D.taskDay(all), w = el("div", { class: "page-in day-page" });
      function kind(list) { return g === "all" ? list : list.filter(function (t) { return D.taskGroup(t.category) === g; }); }

      w.appendChild(el("div", { class: "day-h" }, [
        el("div", { class: "grow" }, [el("h1", { text: "يومي" }), el("p", { class: "muted", text: D.arDate(today) })]),
        el("a", { class: "icbtn day-find", href: "#/daily?f=all&find=1", "aria-label": "ابحث بكل المهام" }, [D.icon("search", 20)]),
        el("a", { class: "btn primary sm", href: "#/daily/new", text: "＋ مهمة جديدة" })]));

      /* only urgent and overdue carry a counter; a task is never in both */
      var tabs = [["today", "اليوم"], ["urgent", "عاجلة", o.urgent.length], ["overdue", "متأخرة", o.overdue.length], ["soon", "القادمة"], ["done", "المنجزة"], ["prev", "السابقة"], ["all", "الكل"]];
      var bar = el("div", { class: "chips scroll-x day-tabs", role: "group", "aria-label": "تصفية" }, tabs.map(function (x) {
        return el("button", { class: "chip" + (f === x[0] ? " on" : ""), type: "button", "data-f": x[0], "aria-pressed": String(f === x[0]), onclick: function () { D.go(url(x[0], g)); } }, [el("span", { text: x[1] }), x[2] ? el("b", { class: "num day-n " + x[0], text: String(x[2]) }) : null]);
      }));
      w.appendChild(bar);
      setTimeout(function () { var on = bar.querySelector(".on"); if (on && f !== "today") bar.scrollLeft += on.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - on.offsetWidth) / 2; }, 0);

      var src = { today: [].concat(o.day.urgent, o.day.today, o.day.reminder, o.day.done), urgent: o.urgent, overdue: o.overdue, soon: o.upcoming, done: o.done, prev: o.previous, all: o.all }[f];
      if (term) src = src.filter(function (t) { return (t.title + " " + (t.description || "")).indexOf(term) >= 0; });
      var counts = {}; GROUPS.forEach(function (x) { counts[x[0]] = src.filter(function (t) { return D.taskGroup(t.category) === x[0]; }).length; });
      if (g !== "all" || GROUPS.filter(function (x) { return counts[x[0]]; }).length > 1) w.appendChild(el("div", { class: "chips scroll-x tg-filter", role: "group", "aria-label": "نوع المهام" }, [["all", "", "grid", "", "كل الأنواع"]].concat(GROUPS).map(function (x) {
        return el("button", { class: "chip" + (g === x[0] ? " on" : ""), type: "button", "data-g": x[0], "aria-pressed": String(g === x[0]), onclick: function () { D.go(url(f, x[0], term)); } }, [D.icon(x[2], 16), el("span", { text: x[4] })]);
      })));

      function meta(t) {
        var out = [], open = D.isOpen(t) || t.status === "postponed", d = t.scheduled_date, late = open && t.status !== "postponed" && d && d < today;
        if (open && +t.priority === 1) out.push(el("span", { class: "tk-tag urgent", text: "عاجلة" }));
        if (late) out.push(el("span", { class: "tk-tag late", text: "متأخرة " + daysAr(D.task.dayDiff(today, d)) }));
        else if (open && d === today && t.scheduled_time && t.scheduled_time.slice(0, 5) < nowHm) out.push(el("span", { class: "tk-tag late", text: "فات وقتها" }));
        var txt = [D.TASKCAT[t.category], d && d !== today ? (d === D.addDays(today, 1) ? "باچر" : D.shortDate(d)) : "", !d && f !== "today" ? "بدون موعد" : "", t.scheduled_time ? t.scheduled_time.slice(0, 5) : "",
          t.status !== "todo" && t.status !== "done" ? STL[t.status] : "", t.completion_pct > 0 && open ? t.completion_pct + "%" : "", t.repeat_rule ? "↻ " + D.task.RULES[t.repeat_rule] : ""].filter(Boolean).join(" · ");
        out.push(el("span", { text: txt })); return el("div", { class: "m tk-m" }, out);
      }
      function row(t) {
        var done = t.status === "done", li, tick = el("button", { class: "tick", type: "button", "aria-label": (done ? "إلغاء الإكمال: " : "إكمال: ") + t.title, "aria-pressed": String(done), text: done ? "✓" : "", onclick: function () {
          tick.disabled = true; li.classList.toggle("done", !done);
          D.setTaskDone(t, !done).then(function () { if (!done) D.toast("أحسنت ✓"); D.render(); }).catch(function (x) { tick.disabled = false; li.classList.toggle("done", done); D.toast(D.friendly(x, "ما انحفظ"), true); });
        } });
        li = el("li", { class: "item task" + (done ? " done" : ""), "data-id": t.id }, [tick, el("a", { class: "grow", href: "#/daily/" + t.id }, [el("div", { class: "t", text: t.title }), meta(t)]),
          done || t.status === "dropped" ? null : bell(t, function () { D.render(); }),
          done || t.status === "dropped" ? null : el("button", { class: "icbtn bell mv", type: "button", "aria-label": "أجّل: " + t.title, onclick: function () { D.moveSheet(t, D.render); } }, [D.icon("later", 18)])]);
        return li;
      }
      function section(key, title, icon, items, cls) {
        items = kind(items); if (!items.length) return 0;
        w.appendChild(el("section", { class: "tg-sec " + (cls || ""), "data-g": key, "aria-label": title }, [el("h2", { class: "tg-h" }, [el("span", { class: "tg-ic" }, [D.icon(icon, 18)]), el("span", { class: "grow", text: title }), el("b", { class: "num tg-n", text: String(items.length) })]), el("ul", { class: "list" }, items.map(row))]));
        return items.length;
      }
      function empty(text, sub, btn) { w.appendChild(el("div", { class: "empty day-empty" }, [el("p", { class: "de-t", text: text }), sub ? el("p", { class: "muted", text: sub }) : null, btn || null])); }

      if (f === "today") {
        if (o.total) w.appendChild(el("div", { class: "day-prog", id: "dayProg" }, [el("div", { class: "dp-l" }, [el("span", { text: o.open ? "باقيلك " + o.open + " من " + o.total : "خلّصت كلشي اليوم 👏" }), el("b", { class: "num", text: o.pct + "%" })]),
          el("div", { class: "prog", role: "progressbar", "aria-label": "إنجاز اليوم", "aria-valuenow": String(o.pct), "aria-valuemin": "0", "aria-valuemax": "100" }, [el("div", { style: "width:" + o.pct + "%" })])]));
        var inp = el("input", { type: "text", id: "dayIn", maxlength: "120", placeholder: "شنو تريد تنجز اليوم؟", "aria-label": "مهمة جديدة لليوم", autocomplete: "off", enterkeyhint: "done" }), add = el("button", { class: "btn primary sm", type: "submit", "aria-label": "أضف لليوم" }, [D.icon("plus", 20)]);
        w.appendChild(el("form", { class: "day-add", onsubmit: function (e) {
          e.preventDefault(); var v = inp.value.trim(); if (!v) return inp.focus(); add.disabled = true;
          D.db.insert("tasks", { title: v, scheduled_date: today, category: g === "home" || g === "work" ? g : "personal", priority: 2 }).then(function () { D.render(); setTimeout(function () { var n = D.$("dayIn"); if (n) n.focus(); }, 160); }).catch(function (x) { add.disabled = false; D.toast(D.friendly(x, "ما انضافت"), true); });
        } }, [inp, add]));
        var n = section("urgent", "عاجلة اليوم", "alert", o.day.urgent) + section("today", "مهام اليوم", "daily", o.day.today) + section("reminder", "تذكيرات اليوم", "bell", o.day.reminder);
        var dn = kind(o.day.done);
        if (!n && !dn.length) empty(g === "all" ? "يوم جديد، صفحة جديدة" : "ماكو مهام بهالنوع اليوم", "اكتب أول شي ببالك فوق، والباقي علينا نرتّبه.");
        if (dn.length) w.appendChild(el("details", { class: "day-done", open: !n }, [el("summary", null, [D.icon("check", 18), el("span", { class: "grow", text: "أنجزتها اليوم" }), el("b", { class: "num tg-n", text: String(dn.length) })]), el("ul", { class: "list" }, dn.map(row))]));
        return w;
      }
      if (f === "all") {
        var si = el("input", { type: "search", placeholder: "ابحث بالمهام", value: term, "aria-label": "بحث" });
        si.addEventListener("keydown", function (e) { if (e.key === "Enter") D.go(url("all", g, si.value.trim())); });
        w.appendChild(el("div", { class: "day-search" }, [si])); if (q.find) setTimeout(function () { si.focus(); }, 60);
        var c = 0; GROUPS.forEach(function (x) { c += section(x[0], x[1], x[2], src.filter(function (t) { return D.taskGroup(t.category) === x[0]; })); });
        if (!c) empty(all.length ? "ما لقينا مهام بهذا البحث." : "ما أضفت مهام بعد.", null, all.length ? null : el("a", { class: "btn primary sm", href: "#/daily/new", text: "أضف أول مهمة" }));
        return w;
      }
      var list = kind(src);
      if (f === "soon") {
        var tom = D.addDays(today, 1), t7 = D.addDays(today, 7), dayKey = function (t) { return t.scheduled_date || (t.remind_at && D.task.local(t.remind_at, D.tz()).ymd) || "9999"; };
        var s = section("tom", "باچر", "sunrise", src.filter(function (t) { return dayKey(t) === tom; })) + section("week", "خلال أسبوع", "calendar", src.filter(function (t) { return dayKey(t) > tom && dayKey(t) <= t7; })) + section("later", "بعدين", "clock", src.filter(function (t) { return dayKey(t) > t7; }));
        if (!s) empty("ما عندك شي قريب.", "أي مهمة بموعد جاي أو تذكير تظهر هنا.");
        return w;
      }
      var note = { overdue: list.length ? "فات موعدها وبعدها موجودة. أنجزها، أو أجّلها لوقت يناسبك." : "", prev: list.length ? "أشياء كتبتها من قبل بدون موعد. مو متأخرة، خذ راحتك." : "", urgent: f === "urgent" && o.overdue.length ? "وعندك " + o.overdue.length + " متأخرة بقائمتها." : "" }[f];
      if (note) w.appendChild(el("p", { class: "muted day-note", text: note }));
      if (!list.length) empty({ urgent: "ماكو شي عاجل. زين!", overdue: "ما عندك شي متأخر. عاشت إيدك!", done: "بعد ما أنجزت مهام.", prev: "ماكو مهام سابقة معلّقة." }[f]);
      else { w.appendChild(el("ul", { class: "list" }, list.slice(0, 100).map(row))); if (list.length > 100) w.appendChild(el("p", { class: "muted small center", text: "تظهر أحدث 100 مهمة. استخدم البحث للأقدم." })); }
      return w;
    });
  };

  /* a new day starts by itself: if the app stayed open past midnight, refresh the day pages (never while something is open or being typed) */
  var shownDay = D.now().ymd;
  function checkDay() {
    var d = D.now().ymd; if (d === shownDay || document.hidden || !D.shell || !D.shell.active) return;
    var path = D.parse().path, a = document.activeElement;
    if (document.querySelector("dialog[open],.tp-wrap") || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    shownDay = d; if (path === "/" || path === "/daily") D.render(); else D.taskBadge();
  }
  document.addEventListener("visibilitychange", checkDay); setInterval(checkDay, 60000);

  /* ---------- repeating ---------- */
  var repOpts = [["", "بدون تكرار"]].concat(Object.keys(D.task.RULES).map(function (k) { return [k, D.task.RULES[k]]; }));
  /* only the columns that must change, so ordinary tasks never touch them */
  function repeatPatch(rule, date, old) {
    old = old || {};
    if (!rule) return old.repeat_rule ? { repeat_rule: null, repeat_day: null, remind_time: null } : {};
    if (old.repeat_rule === rule && old.scheduled_date === date) return {};
    var l = old.remind_at && D.task.local(old.remind_at, D.tz());
    return { repeat_rule: rule, repeat_day: D.task.repeatDay(rule, date), series_id: old.series_id || D.uuid(), remind_time: old.remind_time || (l ? l.hm : null) };
  }

  D.newTaskView = function (q) {
    var key = "dafter-draft-task", d = {}; try { d = JSON.parse(sessionStorage.getItem(key) || "{}"); } catch (e) {}
    q = q || {}; if (q.c === "home" || q.c === "work" || q.c === "personal" || q.c === "study") d.c = q.c; if (q.p === "1") d.p = "1"; if (/^\d{4}-\d\d-\d\d$/.test(q.d || "")) d.dt = q.d;
    var title = el("input", { id: "tt", type: "text", value: d.t || "", placeholder: "شنو المهمة؟" });
    var desc = el("input", { id: "td", type: "text", value: d.d || "" });
    var cat = D.taskGroupPicker(d.c || "personal"), pri = sel("tp", priOpts, d.p || "3");
    var date = el("input", { id: "tdt", type: "date", class: "num", value: d.dt === undefined ? D.now().ymd : d.dt });
    var time = el("input", { id: "ttm", type: "time", class: "num", value: d.tm || "" });
    var est = el("input", { id: "te", type: "number", min: "1", class: "num", inputmode: "numeric", value: d.e || "" }), rep = sel("trp", repOpts, d.r || "");
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!title.value.trim()) return D.msg(form, "اكتب عنوان المهمة.", true);
      var day = date.value || (rep.value ? D.now().ymd : null);                       // a repeating task needs a first day
      D.db.insert("tasks", Object.assign({ title: title.value.trim(), description: desc.value.trim() || null, category: cat.value, priority: +pri.value, scheduled_date: day, scheduled_time: time.value || null, estimated_minutes: est.value ? +est.value : null }, repeatPatch(rep.value, day)))
        .then(function (t) { try { sessionStorage.removeItem(key); } catch (e) {} D.toast("تم حفظ مهمة جديدة"); D.go(D.taskListFor(day, +pri.value)); }).catch(function (x) { D.msg(form, D.friendly(x, "ما انحفظت"), true); });
    } }, [field("العنوان", title, "tt"), field("الوصف (اختياري)", desc, "td"), el("div", null, [el("label", { text: "نوع المهمة" }), cat]), field("الأولوية", pri, "tp"), el("div", { class: "row2" }, [field("التاريخ", date, "tdt"), field("الوقت (اختياري)", time, "ttm")]), field("التكرار", rep, "trp"), field("الوقت المتوقع بالدقائق (اختياري)", est, "te"), el("button", { class: "btn primary", type: "submit", text: "حفظ المهمة" })]);
    form.addEventListener("input", function () { try { sessionStorage.setItem(key, JSON.stringify({ t: title.value, d: desc.value, c: cat.value, p: pri.value, dt: date.value, tm: time.value, e: est.value, r: rep.value })); } catch (e) {} });
    return el("div", { class: "page-in" }, [el("h1", { text: "مهمة جديدة" }), form]);
  };

  D.taskView = function (p) {
    return D.db.get("tasks", p.id).then(function (t) {
      if (!t) return el("div", { class: "empty" }, [el("p", { text: "المهمة غير موجودة أو انحذفت." }), el("a", { class: "btn secondary sm", href: "#/daily", text: "رجوع لمهامي" })]);
      var title = el("input", { id: "et", type: "text", value: t.title }), desc = el("input", { id: "ed", type: "text", value: t.description || "" });
      var cat = D.taskGroupPicker(t.category), pri = sel("ep", priOpts, t.priority);
      var date = el("input", { id: "edt", type: "date", class: "num", value: t.scheduled_date || "" }), time = el("input", { id: "etm", type: "time", class: "num", value: t.scheduled_time ? t.scheduled_time.slice(0, 5) : "" });
      var est = el("input", { id: "ee", type: "number", min: "1", class: "num", value: t.estimated_minutes || "" }), rep = sel("erp", repOpts, t.repeat_rule || "");
      var pct = el("input", { id: "epc", type: "range", min: "0", max: "100", step: "5", value: String(t.completion_pct) }), pv = el("strong", { class: "num", text: t.completion_pct + "%" });
      pct.addEventListener("input", function () { pv.textContent = pct.value + "%"; });
      var status = t.status;
      var stRow = el("div", { class: "chips", role: "radiogroup", "aria-label": "الحالة" });
      function drawSt() { stRow.textContent = ""; Object.keys(STL).forEach(function (k) { stRow.appendChild(el("button", { class: "chip" + (status === k ? " on" : ""), type: "button", "aria-pressed": String(status === k), text: STL[k], onclick: function () { status = k; if (k === "done") { pct.value = "100"; pv.textContent = "100%"; } drawSt(); } })); }); }
      drawSt();
      var form = el("form", { class: "stack", onsubmit: function (e) {
        e.preventDefault(); if (!title.value.trim()) return D.msg(form, "العنوان مطلوب.", true);
        var n = +pct.value, s = status; if (n === 100) s = "done"; else if (s === "done") s = "in_progress";
        var day = date.value || (rep.value ? D.now().ymd : null), was = t.status, fin = s === "done" && was !== "done";
        /* finishing goes through setTaskDone, so a repeating task gets its next date */
        D.db.update("tasks", t.id, Object.assign({ title: title.value.trim(), description: desc.value.trim() || null, category: cat.value, priority: +pri.value, scheduled_date: day, scheduled_time: time.value || null, estimated_minutes: est.value ? +est.value : null }, fin ? {} : { completion_pct: n, status: s }, repeatPatch(rep.value, day, t)))
          .then(function (r) { if (fin) return D.setTaskDone(Object.assign({}, t, r), true); if (was === "done" && s !== "done" && r && r.repeat_rule && r.series_id) return D.taskRepeatSync(r, false); })
          .then(function () { D.toast("انحفظت التعديلات"); D.back("/daily"); }).catch(function (x) { D.msg(form, D.friendly(x, "ما انحفظت"), true); });
      } }, [field("العنوان", title, "et"), field("الوصف", desc, "ed"), el("div", null, [el("label", { text: "نوع المهمة" }), cat]), field("الأولوية", pri, "ep"), el("div", { class: "row2" }, [field("التاريخ", date, "edt"), field("الوقت", time, "etm")]), field("التكرار", rep, "erp"), field("الوقت المتوقع (دقيقة)", est, "ee"),
        el("div", null, [el("label", { for: "epc" }, [document.createTextNode("نسبة الإنجاز "), pv]), pct]), el("div", null, [el("label", { text: "الحالة" }), stRow]),
        el("button", { class: "btn primary", type: "submit", text: "حفظ" }),
        el("button", { class: "btn secondary row-btn", type: "button", id: "taskRemind", onclick: function () { D.remindSheet(t, function () { D.render(); }); } }, [D.icon("bell", 20), el("span", { text: t.remind_at ? "التذكير: " + remindWhen(t.remind_at) : "أضف تذكير" })]),
        el("button", { class: "btn danger", type: "button", text: "حذف المهمة", onclick: function () { if (!W.confirm(t.repeat_rule ? "تحذف هذه المهمة؟ راح يتوقف تكرارها." : "تحذف هذه المهمة؟")) return; D.db.remove("tasks", t.id).then(function () { D.toast("انحذفت"); D.back("/daily"); }).catch(function (x) { D.msg(form, x.message, true); }); } })]);
      return el("div", { class: "page-in" }, [el("h1", { text: "تفاصيل المهمة" }), form]);
    });
  };
})(window);
