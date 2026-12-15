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
  D.isUrgent = function (t, today) { return (t.status === "todo" || t.status === "in_progress") && (+t.priority === 1 || (!!t.scheduled_date && t.scheduled_date < today)); };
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
  function remindWhen(iso) { var x = new Date(iso); return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: "Asia/Baghdad", weekday: "short", hour: "numeric", minute: "2-digit" }).format(x); }
  D.remindSheet = function (t, done) {
    var dlg = el("dialog", { class: "sheet", "aria-label": "تذكير بالمهمة" }), b = el("div", { class: "qs" }), pickIso = t.remind_at || null, every = t.remind_every_minutes || 0;
    var ymd = D.now().ymd, nowMs = Date.now();
    var picks = [["h1", "بعد ساعة", new Date(nowMs + 3600000).toISOString()], ["h3", "بعد 3 ساعات", new Date(nowMs + 3 * 3600000).toISOString()],
      ["tonight", "الليلة 8:00 م", new Date(ymd + "T17:00:00Z").toISOString()], ["tomorrow", "باجر 9:00 ص", new Date(D.addDays(ymd, 1) + "T06:00:00Z").toISOString()]].filter(function (p) { return new Date(p[2]).getTime() > nowMs + 60000; });
    var picked = null, dayPick = "today", autoTom = false, timeIn = el("input", { type: "time", id: "rmTime", class: "num", "aria-label": "ساعة التذكير" }), resolved = el("p", { class: "muted small", id: "rmResolved", "aria-live": "polite" }), dayRow = el("div", { class: "chips", role: "group", "aria-label": "اليوم" });
    var custom = el("div", { class: "stack", id: "rmCustomBox" }, [el("label", { for: "rmTime", text: "الساعة (مثلاً 1:55 م)" }), timeIn, dayRow, resolved]);
    if (pickIso) { var l = new Date(new Date(pickIso).getTime() + 3 * 3600000).toISOString(); timeIn.value = l.slice(11, 16); dayPick = l.slice(0, 10) === ymd ? "today" : "tom"; picked = "custom"; resolved.textContent = "راح أذكّرك " + remindWhen(pickIso); }
    function resolveCustom() {
      if (!timeIn.value) { pickIso = null; resolved.textContent = ""; return; }
      var ms = new Date((dayPick === "tom" ? D.addDays(ymd, 1) : ymd) + "T" + timeIn.value + ":00+03:00").getTime();
      if (ms <= Date.now() + 60000 && dayPick === "today") { dayPick = "tom"; autoTom = true; ms = new Date(D.addDays(ymd, 1) + "T" + timeIn.value + ":00+03:00").getTime(); }
      pickIso = new Date(ms).toISOString(); resolved.textContent = "راح أذكّرك " + remindWhen(pickIso);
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
      dayRow.appendChild(chip("اليوم", dayPick === "today", function () { dayPick = "today"; autoTom = false; resolveCustom(); draw(); }, "rmDay_today"));
      dayRow.appendChild(chip("باجر", dayPick === "tom", function () { dayPick = "tom"; autoTom = false; resolveCustom(); draw(); }, "rmDay_tom"));
      reps.forEach(function (r) { repRow.appendChild(chip(r[1], every === r[0], function () { every = r[0]; draw(); }, "rr_" + r[0])); });
    }
    timeIn.addEventListener("input", function () { if (autoTom) { dayPick = "today"; autoTom = false; } resolveCustom(); draw(); });
    var note = el("p", { class: "muted small", id: "rmNote" });
    function setNote(on) { note.textContent = on ? "التكرار يشتغل من الساعة 7 صباحاً حتى 10 مساءً فقط، ويتوقف إذا أنجزت المهمة." : "فعّل التنبيهات حتى توصلك التذكيرات."; }
    setNote(true);
    var warn = el("div", { class: "msg", id: "rmWarn", style: "display:none" }, [document.createTextNode("التنبيهات مطفية على هذا الجهاز. "), el("a", { href: "#/notifications", text: "فعّلها من هنا", onclick: function () { dlg.close(); } })]);
    if (D.push && D.push.status) D.push.status().then(function (st) { if (st !== "on") warn.style.display = ""; });
    var save = el("button", { class: "btn primary", type: "button", id: "rmSave", text: "احفظ التذكير", onclick: function () {
      if (!pickIso || isNaN(new Date(pickIso).getTime())) return D.msg(b, "اختر وقت التذكير.", true);
      if (new Date(pickIso).getTime() <= Date.now()) return D.msg(b, "الوقت اللي اخترته راح. اختر وقت جاي.", true);
      D.db.update("tasks", t.id, { remind_at: pickIso, remind_every_minutes: every || null, remind_last_sent: null }).then(function (r) { t.remind_at = pickIso; t.remind_every_minutes = every || null; dlg.close(); D.toast("راح أذكّرك " + remindWhen(pickIso)); if (done) done(); }).catch(function (e) { D.msg(b, "ما انحفظ: " + (e && e.message || e), true); });
    } });
    var clear = t.remind_at ? el("button", { class: "btn quiet", type: "button", id: "rmClear", text: "إلغاء التذكير", onclick: function () {
      D.db.update("tasks", t.id, { remind_at: null, remind_every_minutes: null }).then(function () { t.remind_at = null; t.remind_every_minutes = null; dlg.close(); D.toast("انلغى التذكير"); if (done) done(); }).catch(function (e) { D.msg(b, "ما انلغى: " + (e && e.message || e), true); });
    } }) : null;
    b.appendChild(el("div", { class: "qs-h" }, [el("h2", { class: "h2", text: "تذكير: " + t.title }), el("button", { class: "back", type: "button", "aria-label": "إغلاق", onclick: function () { dlg.close(); } }, [D.icon("close", 18)])]));
    b.appendChild(el("div", { class: "stack" }, [warn, el("label", { text: "متى أذكّرك؟" }), whenRow, custom, el("label", { text: "تكرار" }), repRow, note, save, clear].filter(Boolean)));
    dlg.appendChild(b); document.body.appendChild(dlg); dlg.addEventListener("close", function () { dlg.remove(); }); draw(); dlg.showModal();
  };
  function bell(t, redraw) {
    return el("button", { class: "icbtn bell" + (t.remind_at ? " on" : ""), type: "button", "aria-label": t.remind_at ? "تذكير " + remindWhen(t.remind_at) + " — تعديل" : "أضف تذكير", "aria-pressed": String(!!t.remind_at), onclick: function () { D.remindSheet(t, redraw); } }, [D.icon("bell", 18)]);
  }

  D.dailyView = function (p, q) {
    var f = q.f || "today", term = (q.s || "").trim(), g = q.g || "all";
    function url(nf, ng) { return "/daily?f=" + nf + (ng && ng !== "all" ? "&g=" + ng : "") + (term ? "&s=" + encodeURIComponent(term) : ""); }
    return D.db.all("tasks").then(function (all) {
      var today = D.now().ymd, t7 = D.addDays(today, 7);
      var filters = [["today", "اليوم"], ["soon", "القادمة"], ["overdue", "المتأخرة"], ["done", "المكتملة"], ["all", "الكل"]];
      var list = all.filter(function (t) {
        if (term && (t.title + " " + (t.description || "")).indexOf(term) < 0) return false;
        if (f === "today") return t.scheduled_date === today && t.status !== "dropped";
        if (f === "soon") return D.isOpen(t) && t.scheduled_date > today && t.scheduled_date <= t7;
        if (f === "overdue") return D.isOpen(t) && t.scheduled_date && t.scheduled_date < today;
        if (f === "done") return t.status === "done";
        return true;
      }).sort(function (a, b) { return (a.scheduled_date || "9") < (b.scheduled_date || "9") ? -1 : (a.priority - b.priority); });
      var byGroup = {}; GROUPS.forEach(function (x) { byGroup[x[0]] = list.filter(function (t) { return D.taskGroup(t.category) === x[0]; }); });
      var urgentList = list.filter(function (t) { return D.isUrgent(t, today); });
      if (g === "urgent") list = urgentList; else if (g !== "all") list = byGroup[g] || [];
      var todays = all.filter(function (t) { return t.scheduled_date === today && t.status !== "dropped"; });
      var pct = todays.length ? Math.round(todays.filter(function (t) { return t.status === "done"; }).length / todays.length * 100) : 0;
      var w = el("div", { class: "page-in" });
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "يومي" }), el("a", { class: "btn primary sm", href: "#/daily/new", text: "＋ مهمة جديدة" })]));
      w.appendChild(el("p", { class: "muted", text: todays.length ? "إنجاز اليوم " + pct + "% (" + todays.filter(function (t) { return t.status === "done"; }).length + " من " + todays.length + ")" : "ما عندك مهام مجدولة لليوم." }));
      w.appendChild(el("div", { class: "chips", role: "group", "aria-label": "تصفية" }, filters.map(function (x) { return el("button", { class: "chip" + (f === x[0] ? " on" : ""), type: "button", "aria-pressed": String(f === x[0]), text: x[1], onclick: function () { D.go(url(x[0], g)); } }); })));
      w.appendChild(el("div", { class: "chips scroll-x tg-filter", role: "group", "aria-label": "نوع المهام" }, [["all", "كل الأنواع", "grid"], ["urgent", "عاجلة", "alert", "", "عاجلة"]].concat(GROUPS).map(function (x) {
        var n = x[0] === "all" ? GROUPS.reduce(function (s2, y) { return s2 + byGroup[y[0]].length; }, 0) : x[0] === "urgent" ? urgentList.length : byGroup[x[0]].length;
        return el("button", { class: "chip" + (g === x[0] ? " on" : ""), type: "button", "aria-pressed": String(g === x[0]), onclick: function () { D.go(url(f, x[0])); } }, [D.icon(x[2], 16), el("span", { text: (x[4] || x[1]) + " " }), el("b", { class: "num", text: String(n) })]);
      })));
      var si = el("input", { type: "search", placeholder: "ابحث بالمهام", value: term, "aria-label": "بحث", style: "margin-top:12px" });
      si.addEventListener("keydown", function (e) { if (e.key === "Enter") D.go("/daily?f=" + f + (g !== "all" ? "&g=" + g : "") + "&s=" + encodeURIComponent(si.value)); });
      w.appendChild(si);
      if (!list.length) { w.appendChild(el("div", { class: "empty", style: "margin-top:16px" }, [el("p", { text: all.length ? "ما في مهام بهذا الفلتر." : "ما أضفت مهام بعد." }), el("a", { class: "btn primary sm", href: "#/daily/new", text: "أضف أول مهمة" })])); return w; }
      function row(t) {
        var done = t.status === "done";
        return el("li", { class: "item task" + (done ? " done" : "") }, [
          el("button", { class: "tick", type: "button", "aria-label": done ? "إلغاء الإكمال" : "إكمال", "aria-pressed": String(done), text: done ? "✓" : "", onclick: function () { D.db.update("tasks", t.id, done ? { status: "todo", completion_pct: 0 } : { status: "done", completion_pct: 100 }).then(function () { if (!done) D.toast("أحسنت ✓"); D.render(); }).catch(function (x) { D.toast("ما انحفظ: " + x.message, true); }); } }),
          el("a", { class: "grow", href: "#/daily/" + t.id }, [el("div", { class: "t", text: t.title }), el("div", { class: "m", text: [PRI[t.priority], t.scheduled_date ? D.shortDate(t.scheduled_date) : "", t.status !== "todo" && t.status !== "done" ? STL[t.status] : "", t.completion_pct > 0 && !done ? t.completion_pct + "%" : ""].filter(Boolean).join(" · ") })]),
          done ? null : bell(t, function () { D.render(); })
        ].filter(Boolean));
      }
      if (g !== "all") { w.appendChild(el("ul", { class: "list" }, list.map(row))); if (!list.length) w.appendChild(el("p", { class: "muted center", text: g === "urgent" ? "ماكو مهام عاجلة. زين!" : "ماكو مهام بهالنوع." })); return w; }
      /* table of three groups */
      GROUPS.forEach(function (x) {
        var items = byGroup[x[0]]; if (!items.length) return;
        w.appendChild(el("section", { class: "tg-sec", "data-g": x[0] }, [
          el("h2", { class: "tg-h" }, [el("span", { class: "tg-ic" }, [D.icon(x[2], 18)]), el("span", { class: "grow", text: x[1] }), el("b", { class: "num tg-n", text: String(items.length) })]),
          el("ul", { class: "list" }, items.map(row))
        ]));
      });
      return w;
    });
  };

  D.newTaskView = function (q) {
    var key = "dafter-draft-task", d = {}; try { d = JSON.parse(sessionStorage.getItem(key) || "{}"); } catch (e) {}
    q = q || {}; if (q.c === "home" || q.c === "work" || q.c === "personal") d.c = q.c; if (q.p === "1") d.p = "1";
    var title = el("input", { id: "tt", type: "text", value: d.t || "", placeholder: "شنو المهمة؟" });
    var desc = el("input", { id: "td", type: "text", value: d.d || "" });
    var cat = D.taskGroupPicker(d.c || "personal"), pri = sel("tp", priOpts, d.p || "3");
    var date = el("input", { id: "tdt", type: "date", class: "num", value: d.dt === undefined ? D.now().ymd : d.dt });
    var time = el("input", { id: "ttm", type: "time", class: "num", value: d.tm || "" });
    var est = el("input", { id: "te", type: "number", min: "1", class: "num", inputmode: "numeric", value: d.e || "" });
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!title.value.trim()) return D.msg(form, "اكتب عنوان المهمة.", true);
      D.db.insert("tasks", { title: title.value.trim(), description: desc.value.trim() || null, category: cat.value, priority: +pri.value, scheduled_date: date.value || null, scheduled_time: time.value || null, estimated_minutes: est.value ? +est.value : null })
        .then(function (t) { try { sessionStorage.removeItem(key); } catch (e) {} D.toast("تم حفظ مهمة جديدة"); D.go(D.taskListFor(date.value)); }).catch(function (x) { D.msg(form, "ما انحفظت: " + x.message, true); });
    } }, [field("العنوان", title, "tt"), field("الوصف (اختياري)", desc, "td"), el("div", null, [el("label", { text: "نوع المهمة" }), cat]), field("الأولوية", pri, "tp"), el("div", { class: "row2" }, [field("التاريخ", date, "tdt"), field("الوقت (اختياري)", time, "ttm")]), field("الوقت المتوقع بالدقائق (اختياري)", est, "te"), el("button", { class: "btn primary", type: "submit", text: "حفظ المهمة" })]);
    form.addEventListener("input", function () { try { sessionStorage.setItem(key, JSON.stringify({ t: title.value, d: desc.value, c: cat.value, p: pri.value, dt: date.value, tm: time.value, e: est.value })); } catch (e) {} });
    return el("div", { class: "page-in" }, [el("h1", { text: "مهمة جديدة" }), form]);
  };

  D.taskView = function (p) {
    return D.db.get("tasks", p.id).then(function (t) {
      if (!t) return el("div", { class: "empty" }, [el("p", { text: "المهمة غير موجودة أو انحذفت." }), el("a", { class: "btn secondary sm", href: "#/daily", text: "رجوع لمهامي" })]);
      var title = el("input", { id: "et", type: "text", value: t.title }), desc = el("input", { id: "ed", type: "text", value: t.description || "" });
      var cat = D.taskGroupPicker(t.category), pri = sel("ep", priOpts, t.priority);
      var date = el("input", { id: "edt", type: "date", class: "num", value: t.scheduled_date || "" }), time = el("input", { id: "etm", type: "time", class: "num", value: t.scheduled_time ? t.scheduled_time.slice(0, 5) : "" });
      var est = el("input", { id: "ee", type: "number", min: "1", class: "num", value: t.estimated_minutes || "" });
      var pct = el("input", { id: "epc", type: "range", min: "0", max: "100", step: "5", value: String(t.completion_pct) }), pv = el("strong", { class: "num", text: t.completion_pct + "%" });
      pct.addEventListener("input", function () { pv.textContent = pct.value + "%"; });
      var status = t.status;
      var stRow = el("div", { class: "chips", role: "radiogroup", "aria-label": "الحالة" });
      function drawSt() { stRow.textContent = ""; Object.keys(STL).forEach(function (k) { stRow.appendChild(el("button", { class: "chip" + (status === k ? " on" : ""), type: "button", "aria-pressed": String(status === k), text: STL[k], onclick: function () { status = k; if (k === "done") { pct.value = "100"; pv.textContent = "100%"; } drawSt(); } })); }); }
      drawSt();
      var form = el("form", { class: "stack", onsubmit: function (e) {
        e.preventDefault(); if (!title.value.trim()) return D.msg(form, "العنوان مطلوب.", true);
        var n = +pct.value, s = status; if (n === 100) s = "done"; else if (s === "done") s = "in_progress";
        D.db.update("tasks", t.id, { title: title.value.trim(), description: desc.value.trim() || null, category: cat.value, priority: +pri.value, scheduled_date: date.value || null, scheduled_time: time.value || null, estimated_minutes: est.value ? +est.value : null, completion_pct: n, status: s })
          .then(function () { D.toast("انحفظت التعديلات"); D.back("/daily"); }).catch(function (x) { D.msg(form, "ما انحفظت: " + x.message, true); });
      } }, [field("العنوان", title, "et"), field("الوصف", desc, "ed"), el("div", null, [el("label", { text: "نوع المهمة" }), cat]), field("الأولوية", pri, "ep"), el("div", { class: "row2" }, [field("التاريخ", date, "edt"), field("الوقت", time, "etm")]), field("الوقت المتوقع (دقيقة)", est, "ee"),
        el("div", null, [el("label", { for: "epc" }, [document.createTextNode("نسبة الإنجاز "), pv]), pct]), el("div", null, [el("label", { text: "الحالة" }), stRow]),
        el("button", { class: "btn primary", type: "submit", text: "حفظ" }),
        el("button", { class: "btn secondary row-btn", type: "button", id: "taskRemind", onclick: function () { D.remindSheet(t, function () { D.render(); }); } }, [D.icon("bell", 20), el("span", { text: t.remind_at ? "التذكير: " + remindWhen(t.remind_at) : "أضف تذكير" })]),
        el("button", { class: "btn danger", type: "button", text: "حذف المهمة", onclick: function () { if (!W.confirm("تحذف هذه المهمة؟")) return; D.db.remove("tasks", t.id).then(function () { D.toast("انحذفت"); D.back("/daily"); }).catch(function (x) { D.msg(form, x.message, true); }); } })]);
      return el("div", { class: "page-in" }, [el("h1", { text: "تفاصيل المهمة" }), form]);
    });
  };
})(window);
