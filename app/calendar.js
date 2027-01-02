(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, F = D.fin, DT = D.daytags;
  function tagChip(x, plain) { var i = DT.info(x); return el("span", { class: "tchip k-" + i.color + (plain ? " plain" : ""), "data-kind": x.kind }, [D.icon(i.icon, 13), el("span", { text: " " + i.label }), x.repeat !== "none" && !plain ? el("small", { class: "rep", text: x.repeat === "monthly" ? " · شهري" : " · سنوي" }) : null]); }
  var DOW = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
  var MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function shiftMonth(m, n) { var y = +m.slice(0, 4), mo = +m.slice(5) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + "-" + pad(mo + 1); }
  function dim(m) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(); }
  function col(ymd) { return (F.dow(ymd) + 1) % 7; }                                   // Saturday = 0
  function compact(n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1000 ? Math.round(n / 1000) + "K" : String(Math.round(n)); }
  function monthName(m) { return MONTHS[+m.slice(5) - 1] + " " + m.slice(0, 4); }
  function dayTitle(ymd) { return DOW[col(ymd)] + " · " + (+ymd.slice(8)) + " " + MONTHS[+ymd.slice(5, 7) - 1]; }
  function dayShort(ymd) { return DOW[col(ymd)] + " " + (+ymd.slice(8)) + " " + MONTHS[+ymd.slice(5, 7) - 1]; }
  var DUTY_KEY = "dafter_cal_duty", DUTY = { shift: ["moon", "خفارة (12 ساعة أو أكثر)"], work: ["briefcase", "دوام"], leave: ["sun", "إجازة"] };
  function sum(a) { return F.sum(a, function (x) { return x.amount; }); }
  D.dayTitle = dayTitle;

  D.calendarPage = function (p, q) {
    var today = D.now().ymd, state = { m: q.m || (q.d || today).slice(0, 7), data: null, byDay: {}, cats: [], catMap: {} }, open = null;
    var root = el("div", { class: "page-in" }), gridHost = el("div"), stripHost = el("div"), dutyHost = el("div", { class: "cal-dutyk" });

    function load(m) {
      var nx = shiftMonth(m, 1), pv = shiftMonth(m, -1), ms = m + "-01";
      return Promise.all([D.db.all("expenses", { gte: ["spent_on", pv + "-01"], lt: ["spent_on", nx + "-01"] }), D.db.all("tasks", { gte: ["scheduled_date", ms], lt: ["scheduled_date", nx + "-01"] }), D.db.all("income_transactions"), D.db.all("commitments"), D.db.all("commitment_payments"), D.db.categories(), D.db.all("day_tags").catch(function () { return []; }),
        /* duty is only read and worked out here, never copied. If it cannot be loaded, the calendar opens without its signs */
        Promise.all([D.db.all("work_patterns"), D.db.all("work_overrides", { gte: ["day", ms], lt: ["day", nx + "-01"] })]).catch(function () { return [[], []]; })]).then(function (r) {
        var jobs = (D.state.setup || {}).jobs || []; state.duty = r[7][0].length || jobs.length ? { patterns: r[7][0], overrides: r[7][0].length ? r[7][1] : [], jobs: jobs } : null;
        var cm = {}; r[5].forEach(function (c) { cm[c.id] = c.name; });
        var sp = D.earn.split(r[0]), d = { expenses: sp.personal, business: sp.business, tasks: r[1].filter(function (t) { return t.status !== "dropped"; }), income: r[2].filter(function (x) { return x.status === "received" && String(x.received_date).slice(0, 7) === m; }), commitments: r[3], payments: r[4], cats: r[5] };
        state.m = m; state.data = d; state.cats = r[5]; state.catMap = cm; state.tags = r[6] || []; index(); return d;
      });
    }
    function index() {
      var m = state.m, d = state.data, by = {}; function B(y) { return by[y] = by[y] || { exp: [], biz: [], tasks: [], inc: [], due: [], tags: [] }; }
      d.expenses.forEach(function (x) { if (String(x.spent_on).slice(0, 7) === m) B(x.spent_on).exp.push(x); });
      d.business.forEach(function (x) { if (String(x.spent_on).slice(0, 7) === m) B(x.spent_on).biz.push(x); });
      d.tasks.forEach(function (t) { B(t.scheduled_date).tasks.push(t); });
      d.income.forEach(function (x) { B(x.received_date).inc.push(x); });
      F.commitmentsMonth(d.commitments, d.payments, m + "-01").forEach(function (i) { if (i.status === "due") B(i.due_date).due.push(i); });
      var tm = DT.forMonth(state.tags, m); Object.keys(tm).forEach(function (y) { B(y).tags = tm[y]; });
      state.byDay = by;
    }
    function duty(y) { return state.duty && D.career ? D.career.day(state.duty, y) : null; }
    function dutyOn() { try { return localStorage.getItem(DUTY_KEY) !== "0"; } catch (e) { return true; } }
    function paintDuty() {
      var on = dutyOn(); if (!state.duty) return dutyHost.replaceChildren();
      dutyHost.replaceChildren.apply(dutyHost, (on ? [el("div", { class: "cal-key small muted", id: "calDutyKey" }, Object.keys(DUTY).map(function (k) { return state.duty.patterns.length ? el("span", null, [el("i", { class: "sw-d d-" + k }), D.icon(DUTY[k][0], 14), document.createTextNode(" " + DUTY[k][1])]) : null; }).concat(state.duty.jobs.length ? [el("span", null, [el("i", { class: "sw-d d-job" }), document.createTextNode(" " + state.duty.jobs.map(D.career.jobName).join("، "))])] : []).filter(Boolean))] : []).concat([el("button", { class: "btn quiet sm", type: "button", id: "calDuty", text: on ? "إخفاء رموز الدوام" : "إظهار رموز الدوام", onclick: function () { try { localStorage.setItem(DUTY_KEY, on ? "0" : "1"); } catch (e) { return D.toast("جهازك ما يسمح بحفظ الاختيار", true); } paint(); document.getElementById("calDuty").focus({ preventScroll: true }); } })]));
    }
    function dayData(y) { return state.byDay[y] || { exp: [], biz: [], tasks: [], inc: [], due: [], tags: [] }; }

    /* ---------- month strip + grid (repainted in place) ---------- */
    function paint() {
      var m = state.m, nx = shiftMonth(m, 1), pv = shiftMonth(m, -1), days = dim(m), d = state.data;
      var tot = 0, max = 1, cnt = 0; Object.keys(state.byDay).forEach(function (k) { var s = sum(state.byDay[k].exp); tot += s; max = Math.max(max, s); cnt += state.byDay[k].exp.length; });
      var ptot = sum(d.expenses.filter(function (x) { return String(x.spent_on).slice(0, 7) === pv; })), elapsed = m === today.slice(0, 7) ? +today.slice(8) : days, avg = elapsed ? tot / elapsed : 0;
      var diff = ptot > 0 ? Math.round((tot - ptot) / ptot * 100) : null;
      /* paid commitments live in commitment_payments, never in expenses, so the two parts never overlap.
         Without a start date, a commitment is not "left to pay" in months before it was added. */
      var cms = d.commitments.filter(function (x) { return x.start_date || !x.created_at || String(x.created_at).slice(0, 7) <= m; });
      var cmt = F.month({ income: [], commitments: cms, commitmentPayments: d.payments }, m + "-01");
      var btot = sum(d.business.filter(function (x) { return String(x.spent_on).slice(0, 7) === m; }));
      function dinar(v, cls) { return el("span", { class: cls }, [D.mnum(v), document.createTextNode(" د.ع")]); }
      stripHost.replaceChildren(el("div", { class: "mstat mcal" }, [
        el("div", { class: "mc-m", text: monthName(m) }),
        el("div", null, [el("span", { class: "label", text: "المصاريف اليومية" }), dinar(tot, "big2")]),
        el("div", { id: "calCommit" }, [el("span", { class: "label", text: "الالتزامات الشهرية" }), dinar(cmt.commitPaid, "big2"), cmt.commitUnpaid > 0 ? el("small", { class: "mc-left" }, [document.createTextNode("باقي: "), D.mnum(cmt.commitUnpaid), document.createTextNode(" د.ع")]) : null]),
        el("div", null, [el("span", { class: "label", text: "المعدل اليومي" }), el("b", null, [D.mnum(avg)])]),
        el("div", null, [el("span", { class: "label", text: "العمليات" }), el("b", { class: "num", text: String(cnt) })]),
        el("div", null, [el("span", { class: "label", text: "مقارنة بالشهر السابق" }), el("b", { class: diff === null ? "" : diff > 0 ? "exp" : "inc", text: diff === null ? "—" : (diff > 0 ? "أعلى بـ " : "أقل بـ ") + Math.abs(diff) + "%" })]),
        el("div", { class: "mc-total", id: "calTotal" }, [el("span", { text: "المجموع الكلي" }), dinar(F.sum([tot, cmt.commitPaid]), "mc-sum")]),
        btot ? el("div", { class: "mc-biz", id: "calBiz" }, [document.createTextNode("مصاريف الشغل وحدها: "), D.mnum(btot), document.createTextNode(" د.ع")]) : null].filter(Boolean)));
      var big = DT.biggestDay(d.expenses, state.tags, m);
      if (big && cnt > 1) stripHost.appendChild(el("button", { class: "bigday", type: "button", id: "bigDay", onclick: function () { openDay(big.ymd); } }, [D.icon("bolt", 16), el("span", { text: " أكبر يوم صرف: " + dayShort(big.ymd) + " " }), D.mnum(big.amount), document.createTextNode(" د.ع"),
        big.tags.length ? el("span", { class: "bd-why" }, [document.createTextNode(" · كان ")].concat(big.tags.slice(0, 2).map(function (x) { return tagChip(x, true); }))) : el("span", { class: "muted", text: " · صنّف هذا اليوم حتى تتذكر ليش" })]));
      var head = el("div", { class: "cal-head" }, [
        el("button", { class: "back", type: "button", "aria-label": "الشهر السابق", onclick: function () { go(pv); } }, [D.icon("next", 20)]), el("h2", { class: "h2", text: monthName(m) }),
        el("button", { class: "back", type: "button", "aria-label": "الشهر التالي", onclick: function () { go(nx); } }, [D.icon("chev", 20)]),
        el("button", { class: "btn secondary sm", type: "button", text: "اليوم", onclick: function () { if (state.m !== today.slice(0, 7)) go(today.slice(0, 7), function () { openDay(today); }); else openDay(today); } })]);
      var signs = dutyOn(), grid = el("div", { class: "cal-grid" + (signs && state.duty ? " with-duty" : ""), role: "grid", "aria-label": monthName(m) });
      DOW.forEach(function (n) { grid.appendChild(el("div", { class: "cal-dow", role: "columnheader", text: n })); });
      for (var i = 0; i < col(m + "-01"); i++) grid.appendChild(el("div", { class: "cal-pad", "aria-hidden": "true" }));
      for (var k = 1; k <= days; k++) {
        var y = m + "-" + pad(k), b = dayData(y), t = sum(b.exp), lv = t ? (t / max > .66 ? 3 : t / max > .33 ? 2 : 1) : 0;
        var w = signs ? duty(y) : null, mk = w ? D.career.mark(w) : "", jb = signs && state.duty ? D.career.jobsOn(state.duty, y) : [];
        var tg = b.tags || [], lab = dayShort(y) + (mk ? "، " + D.career.line(w) : "") + jb.map(function (j) { return "، " + j.name; }).join("") + (tg.length ? "، " + tg.map(function (x) { return "يوم " + DT.info(x).label; }).join(" و") : "") + (t ? (D.moneyHidden() ? "، مصروف مخفي" : "، المصروف " + D.fmt(t) + " دينار") : "") + (b.inc.length ? "، دخل" : "") + (b.tasks.length ? "، " + b.tasks.length + " مهام" : "") + (b.due.length ? "، التزام مستحق" : "") + (b.biz.length ? "، مصروف شغل" : "") + (!t && !b.inc.length && !b.tasks.length && !b.due.length && !b.biz.length ? "، لا حركة" : "");
        var btn = el("button", { class: "cal-day h" + lv + (y === today ? " today" : "") + (open === y ? " sel" : "") + (tg.length ? " tagged" : "") + (mk ? " d-" + mk : "") + (jb.length ? " d-job" : ""), type: "button", role: "gridcell", "aria-label": lab, onclick: (function (yy) { return function () { openDay(yy); }; })(y) }, [el("span", { class: "dn num", text: String(k) }), t ? D.mtext((function (v) { return function (f) { var s = f(v); return s === D.fmt(v) ? compact(v) : "•••"; }; })(t), "span", { class: "dt num" }) : null,
          tg.length ? el("span", { class: "dtag k-" + DT.info(tg[0]).color, "aria-hidden": "true" }, [D.icon(DT.info(tg[0]).icon, 11)]) : null,
          mk ? el("span", { class: "dduty", "data-duty": mk, "aria-hidden": "true" }, [D.icon(DUTY[mk][0], 12)]) : null,
          (b.tasks.length || b.inc.length || b.due.length || b.biz.length) ? el("span", { class: "dots", "aria-hidden": "true" }, [b.tasks.length ? el("i", { class: "dot-t" }) : null, b.inc.length ? el("i", { class: "dot-i" }) : null, b.due.length ? el("i", { class: "dot-c" }) : null, b.biz.length ? el("i", { class: "dot-b" }) : null]) : null]);
        btn.dataset.ymd = y; grid.appendChild(btn);
      }
      gridHost.replaceChildren(el("section", { class: "cal" }, [head, grid])); paintDuty();
    }
    function go(m, then) { load(m).then(function () { paint(); if (then) then(); }).catch(function (e) { D.toast("ما كدرت أفتح الشهر: " + e.message, true); }); }
    function refresh() { return load(state.m).then(function () { paint(); }); }

    /* ---------- day sheet ---------- */
    var dlg = null, sheetBody = null, ui = {}, lastSaved = null, onces = {};
    function onceOf(y) { return onces[y] || (onces[y] = D.once()); }      // survives redrawing the day
    function openDay(ymd) {
      open = ymd;
      if (ymd.slice(0, 7) !== state.m) { return load(ymd.slice(0, 7)).then(function () { paint(); buildSheet(); }); }
      paint(); buildSheet();
    }
    function closeSheet() { if (dlg && dlg.open) dlg.close(); }
    function buildSheet() {
      if (!dlg) {
        dlg = el("dialog", { class: "sheet day-sheet", "aria-label": "ورقة اليوم" }); sheetBody = el("div", { class: "ds" }); dlg.appendChild(sheetBody); document.body.appendChild(dlg);
        dlg.addEventListener("click", function (e) { if (e.target === dlg) closeSheet(); });
        dlg.addEventListener("close", function () { var y = open; open = null; dlg.remove(); dlg = null; paint(); var b = gridHost.querySelector('[data-ymd="' + y + '"]'); if (b) b.focus(); });
        dlg.showModal();
      }
      drawSheet();
    }
    function nav(n) { var y = F.addD(open, n); open = y; if (y.slice(0, 7) !== state.m) load(y.slice(0, 7)).then(function () { paint(); drawSheet(); }); else { paint(); drawSheet(); } }
    function drawSheet() {
      var y = open; sheetBody.textContent = ""; ui = {};
      var handle = el("div", { class: "grab", "aria-hidden": "true" });
      var head = el("div", { class: "ds-h" }, [el("button", { class: "back", type: "button", "aria-label": "اليوم السابق", onclick: function () { nav(-1); } }, [D.icon("next", 18)]), el("div", { class: "grow ds-t" }, [el("h2", { class: "h2", text: dayTitle(y) }), y === today ? el("span", { class: "tag ok", text: "اليوم" }) : null]),
        el("button", { class: "back", type: "button", "aria-label": "اليوم التالي", onclick: function () { nav(1); } }, [D.icon("chev", 18)]), el("button", { class: "back", type: "button", "aria-label": "إغلاق", onclick: closeSheet }, [D.icon("close", 18)])]);
      swipe(head, handle);
      ui.total = el("div", { class: "ds-total" }); ui.notice = el("div"); ui.list = el("div"); ui.extra = el("div"); ui.tags = el("div", { class: "ds-tags" }); ui.duty = el("div");
      sheetBody.appendChild(handle); sheetBody.appendChild(head); sheetBody.appendChild(ui.tags); sheetBody.appendChild(ui.duty); sheetBody.appendChild(ui.total); sheetBody.appendChild(form(y)); sheetBody.appendChild(ui.notice); sheetBody.appendChild(ui.list); sheetBody.appendChild(ui.extra);
      drawParts();
    }
    function swipe(head, handle) {
      var y0 = null, dy = 0; [head, handle].forEach(function (h) {
        h.addEventListener("pointerdown", function (e) { if (e.target.closest("button")) return; y0 = e.clientY; dy = 0; });
        h.addEventListener("pointermove", function (e) { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); dlg.style.transform = dy ? "translateY(" + dy + "px)" : ""; });
        h.addEventListener("pointerup", function () { if (y0 === null) return; y0 = null; dlg.style.transform = ""; if (dy > 90) closeSheet(); dy = 0; });
      });
    }
    function drawParts() {
      var y = open, b = dayData(y), t = sum(b.exp);
      drawTags(y, b); var w = duty(y);
      ui.duty.replaceChildren.apply(ui.duty, w ? [el("a", { class: "ds-duty", id: "dsDuty", href: "#/duty?d=" + y, onclick: closeSheet }, [D.icon((DUTY[D.career.mark(w)] || ["calendar"])[0], 16), el("span", { class: "grow", text: D.career.line(w) }), D.icon("next", 14)])] : []);
      if (state.duty) D.career.jobsOn(state.duty, y).forEach(function (j) { ui.duty.appendChild(el("a", { class: "ds-duty job", href: "#/duty?d=" + y, onclick: closeSheet }, [D.icon("briefcase", 16), el("span", { class: "grow", text: j.name + " من " + D.career.clock(j.start) + " لحد " + D.career.clock(j.end) }), D.icon("next", 14)])); });
      ui.total.replaceChildren(el("div", null, [el("span", { class: "label", text: "صرفت بهذا اليوم" }), el("span", { class: "big2" }, [D.mnum(t), document.createTextNode(" د.ع")])]), el("span", { class: "muted small num", text: b.exp.length + " عمليات" }));
      ui.total._total = t;
      var ul = el("ul", { class: "list ds-list" });
      b.exp.slice().sort(function (a, c) { return String(a.spent_time || "") < String(c.spent_time || "") ? -1 : 1; }).forEach(function (x) { ul.appendChild(expRow(x)); });
      ui.list.replaceChildren(el("h3", { class: "sub", text: "مصروفات اليوم" }), b.exp.length ? ul : el("div", { class: "empty small", text: "ما سجّلت مصروف بهذا اليوم. سجّله من فوق." }));
      var ex = [];
      if (b.tasks.length) { ex.push(el("h3", { class: "sub", text: "مهام اليوم" })); ex.push(el("ul", { class: "list" }, b.tasks.map(function (tk) { var ok = tk.status === "done"; return el("li", { class: "row" }, [el("span", { class: "cbadge k-lavender" }, [D.icon("check", 16)]), el("a", { class: "grow", href: "#/daily/" + tk.id, onclick: closeSheet }, [el("div", { class: "t" + (ok ? " done" : ""), text: tk.title }), tk.scheduled_time ? el("div", { class: "m num", text: tk.scheduled_time.slice(0, 5) }) : null]), el("span", { class: "tag " + (ok ? "ok" : "wait"), text: ok ? "مكتملة" : "مفتوحة" })]); }))); }
      if (b.biz.length) { ex.push(el("h3", { class: "sub", text: "مصاريف الشغل" })); ex.push(el("ul", { class: "list" }, b.biz.map(function (x) { return el("li", { class: "row" }, [el("span", { class: "cbadge k-teal" }, [D.icon("store", 16)]), el("a", { class: "grow t", href: "#/money/expenses/" + x.id, onclick: closeSheet, text: x.description || state.catMap[x.category_id] || "مصروف شغل" }), D.mnum(-x.amount, "amt exp")]); }))); }
      if (b.inc.length) { ex.push(el("h3", { class: "sub", text: "دخل اليوم" })); ex.push(el("ul", { class: "list" }, b.inc.map(function (x) { return el("li", { class: "row" }, [el("span", { class: "cbadge k-sage" }, [D.icon("wallet", 16)]), el("div", { class: "grow t", text: x.note || "دخل" }), D.mnum(x.amount, "amt inc", { sign: true })]); }))); }
      if (b.due.length) { ex.push(el("h3", { class: "sub", text: "التزامات مستحقة" })); ex.push(el("ul", { class: "list" }, b.due.map(function (i) { return el("li", { class: "row" }, [el("span", { class: "cbadge k-clay" }, [D.icon("house", 16)]), el("a", { class: "grow t", href: "#/money/commitments", onclick: closeSheet, text: i.commitment.name }), D.mnum(i.expected, "amt")]); }))); }
      ui.extra.replaceChildren.apply(ui.extra, ex);
    }

    /* ---------- what kind of day: travel, doctor, monthly allowance… (once / every month / every year) ---------- */
    var tagOpen = false, fresh = null;
    function drawTags(y, b) {
      var tg = b.tags || [], row = el("div", { class: "chips tag-row", "aria-label": "نوع اليوم" });
      tg.forEach(function (x) {
        var chip = tagChip(x), rm = el("button", { class: "tag-x", type: "button", "aria-label": "شيل " + DT.info(x).label }, [D.icon("close", 12)]), armed = null;
        rm.addEventListener("click", function () {
          if (x.repeat !== "none" && !armed) { armed = setTimeout(function () { armed = null; rm.classList.remove("armed"); }, 3000); rm.classList.add("armed"); return D.toast("هذا يتكرر " + (x.repeat === "monthly" ? "كل شهر" : "كل سنة") + ". اضغط مرة ثانية حتى ينشال من كل الأيام."); }
          clearTimeout(armed); D.db.remove("day_tags", x.id).then(function () { D.toast("انشال"); return refresh(); }).then(drawParts).catch(function (er) { D.toast(D.friendly(er, "ما انشال"), true); });
        });
        if (fresh === x.id) chip.classList.add("pop");
        chip.appendChild(rm); row.appendChild(chip);
      });
      fresh = null;
      var addBtn = el("button", { class: "chip add-tag", type: "button", "aria-expanded": String(tagOpen), onclick: function () { tagOpen = !tagOpen; drawTags(y, b); } }, [D.icon(tagOpen ? "close" : "plus", 14), document.createTextNode(tg.length ? "" : " صنّف اليوم")]);
      if (tg.length) addBtn.setAttribute("aria-label", "أضف نوع ثاني");
      row.appendChild(addBtn);
      var kids = [row];
      if (tagOpen) {
        var rep = "none", custom = el("input", { type: "text", maxlength: "40", placeholder: "اسم النوع (مثلاً: يوم الإيجار)", "aria-label": "اسم النوع", hidden: true }), kind = null;
        var repSeg = el("div", { class: "seg seg3", role: "radiogroup", "aria-label": "يتكرر؟" });
        function paintRep() { repSeg.replaceChildren.apply(repSeg, DT.REPEATS.map(function (r) { return el("button", { class: "seg-b" + (rep === r[0] ? " on" : ""), type: "button", role: "radio", "aria-checked": String(rep === r[0]), text: r[1], onclick: function () { rep = r[0]; paintRep(); } }); })); }
        paintRep();
        function save(k) {
          if (k === "custom" && !custom.value.trim()) { custom.hidden = false; custom.focus(); kind = "custom"; return; }
          var have = tg.some(function (x) { return x.kind === k && k !== "custom"; }); if (have) return D.toast("هذا النوع موجود على اليوم");
          D.db.insert("day_tags", { tag_date: y, kind: k, label: k === "custom" ? custom.value.trim() : null, repeat: rep }).then(function (r) {
            fresh = r.id; tagOpen = false; try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {}
            D.toast(rep === "monthly" ? "انضاف، ويتكرر كل شهر" : rep === "yearly" ? "انضاف، ويتكرر كل سنة" : "انضاف"); return refresh();
          }).then(drawParts).catch(function (er) { D.toast(D.friendly(er, "ما انضاف"), true); });
        }
        custom.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); save("custom"); } });
        var pick = el("div", { class: "tag-pick" }, DT.ORDER.concat(["custom"]).map(function (k) {
          var info = DT.KINDS[k]; return el("button", { class: "tp k-" + info[2], type: "button", "data-kind": k, onclick: function () { save(k); } }, [el("span", { class: "cbadge k-" + info[2] }, [D.icon(info[1], 16)]), el("span", { class: "tp-t" }, [el("b", { text: info[0] }), el("small", { text: info[3] })])]);
        }));
        kids.push(el("div", { class: "tag-panel" }, [el("div", { class: "small muted", text: "شنو كان هذا اليوم؟" }), pick, custom, el("div", { class: "small muted", text: "يتكرر؟" }), repSeg]));
      }
      ui.tags.replaceChildren.apply(ui.tags, kids);
    }

    /* ---------- one expense row: tap to edit, two-tap delete ---------- */
    function expRow(x) {
      var n = state.catMap[x.category_id] || "بدون تصنيف", li = el("li", { class: "row ds-row" + (lastSaved === x.id ? " flash" : "") });
      function view() {
        li.textContent = "";
        var del = el("button", { class: "icbtn", type: "button", "aria-label": "حذف" }, [D.icon("trash", 16)]), armed = null;
        del.addEventListener("click", function (e) {
          e.stopPropagation();
          if (!armed) { armed = setTimeout(function () { armed = null; del.classList.remove("armed"); del.replaceChildren(D.icon("trash", 16)); }, 3000); del.classList.add("armed"); del.replaceChildren(el("span", { text: "تأكيد الحذف" })); return; }
          clearTimeout(armed); D.db.remove("expenses", x.id).then(function () { D.toast("انحذف"); return refresh(); }).then(drawParts).catch(function (er) { D.toast("ما انحذف: " + er.message, true); });
        });
        li.appendChild(el("button", { class: "ds-open", type: "button", "aria-label": "تعديل " + n, onclick: edit }, [D.catBadge(n, 18), el("span", { class: "grow ds-d" }, [el("span", { class: "t", text: x.description || n }), x.description ? el("span", { class: "m", text: n }) : null]), D.usd.cell(x, -x.amount, "amt exp")]));
        li.appendChild(del);
      }
      function edit() {
        li.textContent = ""; li.classList.add("editing");
        var a = D.amount.field(el("input", { type: "text", inputmode: "numeric", class: "num", value: D.fmt(x.amount), "aria-label": "المبلغ" })), aBox = D.usd.attach(a, { row: x }), nt = el("input", { type: "text", value: x.description || "", placeholder: "ملاحظة", "aria-label": "ملاحظة" });
        var cs = el("select", { "aria-label": "التصنيف" }, [el("option", { value: "", text: "بدون تصنيف" })].concat(state.cats.filter(function (c) { return !D.isCommitCat(c.name) || c.id === x.category_id; }).map(function (c) { return el("option", { value: c.id, text: c.name }); }))); cs.value = x.category_id || "";
        li.appendChild(el("div", { class: "stack grow" }, [aBox, cs, nt, el("div", { class: "row2" }, [el("button", { class: "btn primary sm", type: "button", text: "حفظ", onclick: function () { var v = a.num(); if (!(v > 0)) return D.toast(a.bad() || "اكتب المبلغ", true); D.db.update("expenses", x.id, Object.assign({ amount: v, description: nt.value.trim() || null, category_id: cs.value || null }, a.usdRow(x))).then(function () { lastSaved = x.id; D.toast("انحفظ التعديل"); return refresh(); }).then(drawParts).catch(function (er) { D.toast("ما انحفظ: " + er.message, true); }); } }), el("button", { class: "btn quiet sm", type: "button", text: "إلغاء", onclick: function () { li.classList.remove("editing"); view(); } })])]));
        a.focus();
      }
      view(); return li;
    }

    /* ---------- always-visible entry form (date locked to the open day) ---------- */
    function form(y) {
      var once = onceOf(y), f = { cat: "", date: y }, label = y === today ? "سجّل على اليوم" : "سجّل على " + DOW[col(y)];
      var smart = el("input", { type: "text", placeholder: "اكتب: بنزين 25 الف ثم Enter", "aria-label": "إدخال ذكي" });
      var amt = el("input", { type: "text", inputmode: "numeric", class: "num amt-sm", placeholder: "المبلغ", "aria-label": "المبلغ" }); D.amount.field(amt); var amtBox = D.usd.attach(amt, { date: function () { return y; } });
      var note = el("input", { type: "text", placeholder: "ملاحظة (اختياري)", "aria-label": "ملاحظة" });
      var chips = el("div", { class: "chips scroll-x", role: "radiogroup", "aria-label": "التصنيف" });
      var freq = {}; (state.data.expenses || []).forEach(function (x) { if (x.category_id) freq[x.category_id] = (freq[x.category_id] || 0) + 1; });
      var cats = state.cats.filter(function (c) { return !D.isCommitCat(c.name); }).sort(function (a, b) { return (freq[b.id] || 0) - (freq[a.id] || 0); });
      function paintChips() { chips.textContent = ""; cats.forEach(function (c) { var st = D.catStyle(c.name); chips.appendChild(el("button", { class: "chip cc k-" + st.color + (f.cat === c.id ? " on" : ""), type: "button", role: "radio", "aria-checked": String(f.cat === c.id), onclick: function () { f.cat = f.cat === c.id ? "" : c.id; paintChips(); } }, [D.icon(st.icon, 15), document.createTextNode(" " + c.name)])); }); }
      paintChips();
      function reset() { amt.setIqd(0); note.value = ""; smart.value = ""; f.cat = ""; paintChips(); ui.notice.textContent = ""; amt.focus(); }
      var lastText = "";
      function save(amount, catId, desc, usd) {
        if (!(amount > 0)) { amt.focus(); return D.toast("اكتب المبلغ أولاً", true); }
        btn.disabled = true;
        once.expense(Object.assign({ amount: amount, category_id: catId || null, description: desc || null, spent_on: y }, usd), (state.cats.filter(function (c) { return c.id === catId; })[0] || {}).name).then(function (row) {
          if (row.queued) { D.toast("بانتظار الإرسال: " + D.fmt(amount) + " د.ع"); return reset(); }
          lastSaved = row.id; if (lastText && catId && D.rememberCat) D.rememberCat(lastText, catId); lastText = ""; D.toast("انحفظ " + D.fmt(amount) + " د.ع"); reset(); return refresh().then(drawParts);
        }).catch(function (e) { D.toast(D.saveErr(e), true); }).then(function () { btn.disabled = false; });
      }
      var btn = el("button", { class: "btn primary block", type: "button", text: label, onclick: function () { if (amt.bad()) { amt.focus(); return D.toast(amt.bad(), true); } save(amt.num(), f.cat, note.value.trim(), amt.usdRow()); } });
      function notice(text, actionLabel, fn, href) { ui.notice.replaceChildren(el("div", { class: "scard" }, [el("p", { class: "small", text: text }), el("div", { class: "row2" }, [href ? el("a", { class: "btn secondary sm", href: href, onclick: closeSheet, text: actionLabel }) : el("button", { class: "btn secondary sm", type: "button", text: actionLabel, onclick: fn }), el("button", { class: "btn quiet sm", type: "button", text: "إخفاء", onclick: function () { ui.notice.textContent = ""; } })])])); }
      smart.addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return; e.preventDefault(); var text = smart.value.trim(); if (!text) return;
        D.smartCtx().then(function (ctx) {
          ctx.today = today; var dr = D.smart.classify(text, ctx), fl = dr.fields; ui.notice.textContent = "";
          if (fl.amountChoices) { amt.value = ""; return ui.notice.replaceChildren(el("div", { class: "scard" }, [D.unitChoice(fl.amountChoices, function (v) { fl.amount = v; dr.needs = dr.needs.filter(function (x) { return x !== "amount_unit"; }); dr.ok = !dr.needs.length; ui.notice.textContent = ""; go(); })])); }
          go();
          function go() {
          if (dr.kind === "income") { return notice("هذا دخل (" + (fl.usd_amount ? D.usd.iso(fl.usd_amount) + " = " : "") + (fl.amount ? D.fmt(fl.amount) + " د.ع" : "بدون مبلغ") + "). تسجله كدخل مستلَم لـ" + dayTitle(y) + "؟", "سجّله كدخل", function () { if (!fl.amount) return D.toast(dr.usd ? "ماكو سعر دولار جديد. سجّله من «دخل» واكتب السعر." : "اكتب المبلغ بالجملة", true); D.usd.ready().then(function (can) { return once.insert("income_transactions", Object.assign({ amount: fl.amount, status: "received", received_date: y, note: fl.description || null }, can && fl.usd_amount ? { usd_amount: fl.usd_amount, usd_rate: fl.usd_rate } : {})); }).then(function () { D.toast("انسجل الدخل"); smart.value = ""; ui.notice.textContent = ""; return refresh().then(drawParts); }).catch(function (e) { D.toast(D.saveErr(e), true); }); }); }
          if (dr.kind === "commitment_payment" || dr.kind === "commitment_missing") return notice("هذا يخص التزام (" + (fl.name || "التزام") + "). حتى ما ينحسب مرتين، سجّله من صفحة الالتزامات.", "افتح الالتزامات", null, "#/money/commitments");
          if (dr.kind === "task") return notice("هذي تبين مهمة: «" + fl.title + "». تضيفها لهذا اليوم؟", "أضفها كمهمة", function () { D.db.insert("tasks", { title: fl.title, scheduled_date: y, scheduled_time: fl.time || null }).then(function () { D.toast("انضافت المهمة"); smart.value = ""; ui.notice.textContent = ""; return refresh().then(drawParts); }); });
          if (dr.kind === "planned") return notice("هذا مصروف مخطط لوقت ثاني، مو لهذا اليوم. سجّله من «المخطط لها».", "افتح المخطط", null, "#/money/planned");
          if (dr.kind !== "expense") return notice(dr.warn[0] || "ما فهمت الجملة. جرّب: «بنزين 25 الف».", "تمام", function () { ui.notice.textContent = ""; });
          var moved = fl.date && fl.date !== y;
          if (dr.usd) amt.setUsd(dr.usd.usd, dr.usd.rate); else if (fl.amount) amt.setIqd(fl.amount); if (fl.description) note.value = fl.description; if (fl.categoryId) { f.cat = fl.categoryId; paintChips(); }
          if (moved) D.toast("كتبت تاريخ ثاني، حفظته على " + dayTitle(y));
          lastText = text;
          if (dr.ok) save(fl.amount, fl.categoryId, fl.description, dr.usd ? amt.usdRow() : {}); else { amt.focus(); notice(dr.needs.indexOf("usd") >= 0 ? dr.warn[0] || "اكتب سعر الدولار جوه المبلغ، وبعدها احفظ." : dr.needs.indexOf("amount") >= 0 ? "شكد المبلغ؟ اكتبه بالخانة." : "اختر التصنيف من الشريط، أو احفظه بدون تصنيف.", "تمام", function () { ui.notice.textContent = ""; }); }
          }
        });
      });
      [amt, note].forEach(function (i) { i.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); btn.click(); } }); });
      return el("div", { class: "ds-form" }, [smart, amtBox, note, chips, el("a", { class: "small hint-l", href: "#/money/commitments", onclick: closeSheet, text: "الإيجار والمولدة والأقساط تسجّلها من «الالتزامات»" }), btn]);
    }

    /* ---------- page shell ---------- */
    root.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "التقويم" })]));
    root.appendChild(el("p", { class: "muted", text: "اضغط على أي يوم حتى تشوف مصروفاته وتسجّل بيه." }));
    root.appendChild(stripHost); root.appendChild(gridHost);
    root.appendChild(el("div", { class: "cal-key small muted" }, [el("span", null, [el("i", { class: "dtag-key" }), document.createTextNode(" نوع اليوم (سفر، طبيب…)")]),el("span", null, [el("i", { class: "dot-t" }), document.createTextNode(" مهام")]), el("span", null, [el("i", { class: "dot-i" }), document.createTextNode(" دخل")]), el("span", null, [el("i", { class: "dot-c" }), document.createTextNode(" التزام مستحق")]), D.isEarner() ? el("span", null, [el("i", { class: "dot-b" }), document.createTextNode(" مصروف شغل")]) : el("span", { hidden: true }), el("span", null, [document.createTextNode("اللون الأغمق = صرف أكثر")])])); root.appendChild(dutyHost);
    return load(state.m).then(function () { paint(); if (q.d) openDay(q.d); return root; });
  };
  D.calendarView = D.calendarPage;
})(window);
