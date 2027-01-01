/* «من راتب إلى راتب»: the remaining money from the received salary until the next payday. Off unless the user chooses it.
   The choice lives in the saved setup: cycle = { mode: "month" | "pay" | "flow" }; the payday is the same answers.payDay used everywhere.
   The rules are in app/finance.js (payCycle, period). Budgets, the calendar and the commitments page stay by calendar month. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, F = D.fin, C = {};
  function has(a, v) { return Array.isArray(a) && a.indexOf(v) >= 0; }
  function setup() { return (D.state && D.state.setup) || {}; }
  function answers() { return setup().answers || {}; }
  function salaried(src) { var k = answers().incomeKinds; return has(k, "gov_salary") || has(k, "private_salary") || (src || []).some(function (s) { return s.kind === "gov_salary" || s.kind === "private_salary"; }); }
  function earner() { return ["daily_income", "business_owner", "freelancer"].some(function (r) { return has(answers().roles, r); }); }
  C.mode = function () { var m = (setup().cycle || {}).mode; return m === "pay" || m === "flow" ? m : "month"; };
  C.payDay = function (src) {
    var p = +answers().payDay; if (p >= 1 && p <= 31) return p;
    var s = (src || []).filter(function (x) { return (x.kind === "gov_salary" || x.kind === "private_salary") && +x.pay_day >= 1; })[0]; return s ? +s.pay_day : 0;
  };
  /* d = the finance buckets; returns { pay: bool, c: period, m: figures, from, to } */
  C.of = function (d, src, today) {
    var c = C.mode() === "pay" ? F.payCycle({ income: d.income, sources: src, payDay: C.payDay(src), today: today }) : null;
    if (c) return { pay: true, c: c, from: c.from, to: c.to, m: F.period(d, c.from, c.to) };
    var ms = today.slice(0, 7) + "-01"; return { pay: false, c: null, from: ms, to: today, m: F.month(d, ms) };
  };
  /* «تكدر تصرف اليوم» for the month or the salary period. rows = personal spending only */
  C.safe = function (p, rows, today) {
    var ts = 0, tot = 0, ds = {}, n = F.daysFrom(p.from, today);
    rows.forEach(function (x) { var s = String(x.spent_on).slice(0, 10); if (s === today) ts += +x.amount; else if (s >= p.from && s < today) { ds[s] = 1; tot += +x.amount; } });
    var r = F.safeToSpendToday(p.m, { today: today, payDay: C.mode() === "flow" ? 0 : C.payDay(), days: p.pay ? p.c.days : 0, todaySpent: ts, avgDaily: n > 0 ? tot / n : 0, daysWithSpend: Object.keys(ds).length });
    if (p.pay && p.c.state === "late") r.status = "late";      // no next payday to divide by
    return r;
  };
  C.days = function (n) { return n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n + (n <= 10 ? " أيام" : " يوم"); };
  C.lateText = function (c) { return c.lateBy ? "موعد راتبك فات قبل " + C.days(c.lateBy) + "، وما مسجّل استلامه." : "اليوم موعد راتبك، وما مسجّل استلامه."; };
  /* one line under the big number */
  C.line = function (p) {
    if (!p.pay) return null;
    var c = p.c, m = p.m;
    if (c.state !== "ok") return el("a", { class: "hh-cyc", href: "#/money/income/receive", text: c.state === "late" ? C.lateText(c) + " سجّله إذا وصل" : "ما مسجّل راتب لهالفترة. سجّل استلامه" });
    return D.mtext(function (f) { return (m.commitUnpaid > 0 ? "بعد التزاماتك " + f(m.expectedRemaining) + " · " : "") + "باقي " + C.days(c.days) + " على الراتب"; }, "div", { class: "hh-cyc" });
  };

  function fig(t, v, sub, cls) { return el("div", { class: cls || "" }, [el("span", { class: "label", text: t }), v, sub ? el("small", { class: "muted", text: sub }) : null].filter(Boolean)); }
  function change(id) { return el("button", { class: "linkbtn cyc-ch", id: id || "cycChange", type: "button", text: "غيّر الطريقة", onclick: function () { C.sheet(); } }); }
  function lineRow(k, v, strong) { return el("div", { class: "cyc-sum" + (strong ? " strong" : "") }, [el("span", { text: k }), v]); }

  /* the card on «ماليتي» */
  C.card = function (d, src, p, today) {
    var mode = C.mode(), m = p.m;
    if (!p.pay && mode !== "flow") {
      var pd = C.payDay(src), t = mode === "pay" ? "اخترت من راتب إلى راتب، بس يوم الراتب ما مكتوب." : pd && salaried(src) ? "الحساب على الشهر التقويمي. راتبك يوم " + pd + "، وتكدر تحسبها من راتب إلى راتب." : "الحساب على الشهر التقويمي، من يوم 1 لآخر الشهر.";
      return el("section", { class: "blk cyc cyc-off", id: "cycCard" }, [el("span", { class: "grow", text: t }), change()]);
    }
    var kids = [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: p.pay ? "من راتب إلى راتب" : "دخلي والالتزامات الجاية" }), change()])];
    if (!p.pay) {
      var to = D.addDays(today, 30), due = F.commitmentsRange(d.commitments, d.commitmentPayments, p.from, to).filter(function (i) { return i.status === "due"; }), sum = F.sum(due, function (i) { return i.expected; });
      kids.push(el("div", { class: "cyc-g" }, [fig("المستلم", D.mnum(m.received, "big2"), "فعلاً، هالشهر"), fig("المصروف", D.mnum(m.totalOut, "big2"), "هالشهر"), fig("التزامات جاية", D.mnum(sum, "big2"), due.length ? "لحد " + D.shortDate(to) : "ماكو شي لحد " + D.shortDate(to)), fig("يبقى بعدها", D.mnum((F.c(m.actualRemaining) - F.c(sum)) / 100, "big2"), "من اللي استلمته")]));
      kids.push(el("p", { class: "muted small", text: "ينحسب بس اللي استلمته فعلاً. ما نفترض يوم راتب ولا دخل جاي." }));
      return el("section", { class: "blk cyc", id: "cycCard" }, kids);
    }
    var c = p.c, s = C.safe(p, d.expenses.filter(function (x) { return !x.is_business; }), today);
    kids.push(el("p", { class: "cyc-when", text: c.state === "ok" ? "راتبك المستلم " + D.shortDate(c.from) + "، والجاي " + D.shortDate(c.next) + " (باقي " + C.days(c.days) + ")." : c.state === "late" ? "من راتبك المستلم " + D.shortDate(c.from) + " لحد اليوم." : "من " + D.shortDate(c.from) + " لحد " + D.shortDate(c.to) + "." }));
    if (c.state !== "ok") kids.push(el("div", { class: "cyc-warn", role: "note" }, [el("p", { text: c.state === "late" ? C.lateText(c) + " نبقى نحسب على الراتب القديم لحد ما تسجّله." : "ما مسجّل راتب لهالفترة، فما حسبناه. إذا استلمته، سجّله." }), el("a", { class: "btn primary sm", href: "#/money/income/receive", text: "سجّل استلام راتبك" })]));
    var day = s.status === "late" ? el("span", { class: "big2", text: "—" }) : D.mnum(Math.max(0, s.perDay), "big2");
    kids.push(el("div", { class: "cyc-g" }, [fig("المستلم", D.mnum(m.received, "big2")), fig("المصروف", D.mnum(m.totalOut, "big2"), m.commitPaid > 0 ? "ويّاه الالتزامات المدفوعة" : ""), fig("التزامات باقية", D.mnum(m.commitUnpaid, "big2"), c.state === "late" ? "لحد اليوم" : "قبل الراتب الجاي"), fig("المتبقي لليوم", day, s.status === "late" ? "ينحسب من تسجّل الراتب" : "لكل يوم لحد الراتب", "cyc-day")]));
    kids.push(lineRow("المتبقي بعد الالتزامات", D.mnum(m.expectedRemaining, m.expectedRemaining < 0 ? "exp" : ""), true));
    if (m.plannedDue > 0) kids.push(D.mtext(function (f) { return "حصة اليوم محسوبة بعد ما نعزل المخطط له: " + f(m.plannedDue) + "."; }, "p", { class: "muted small" }));
    /* unpaid ones from just before this period are still owed: shown, never quietly subtracted */
    var old = F.commitmentsRange(d.commitments, d.commitmentPayments, D.addDays(c.from, -31), D.addDays(c.from, -1)).filter(function (i) { return i.status === "due" && (!i.commitment.created_at || i.due_date >= String(i.commitment.created_at).slice(0, 10)); });
    if (old.length) kids.push(el("a", { class: "cyc-old", href: "#/money/commitments?m=" + old[0].due_date.slice(0, 7) }, [D.mtext(function (f) { return "أكو التزامات قبل هالراتب ما مؤشرة مدفوعة: " + f(F.sum(old, function (i) { return i.expected; })) + ". ما خصمناها هنا."; }, "span", { class: "grow" }), D.icon("chev", 16)]));
    return el("section", { class: "blk cyc", id: "cycCard" }, kids);
  };

  /* choosing the way */
  C.sheet = function () {
    var cur = C.mode(), opts = [["month", "الشهر التقويمي", "من يوم 1 لآخر الشهر. هاي الطريقة الأساسية."], ["pay", "من راتب إلى راتب", "من يوم ما تستلم راتبك لحد الراتب الجاي."], ["flow", "دخلي بلا يوم ثابت", "للكاسب والعمل الحر: اللي استلمته فعلاً، والالتزامات الجاية."]];
    if (cur === "month" && earner() && !salaried()) opts = [opts[0], opts[2], opts[1]];
    D.db.all("income_sources").catch(function () { return []; }).then(function (src) {
      var day = el("input", { id: "cycDay", type: "text", inputmode: "numeric", autocomplete: "off", maxlength: "2", class: "num", value: C.payDay(src) ? String(C.payDay(src)) : "", placeholder: "مثلاً 25" });
      var dayBox = el("div", null, [el("label", { for: "cycDay", text: "راتبك ينزل يوم كم من الشهر؟" }), day, el("p", { class: "muted small", text: "إذا الشهر أقصر، ينحسب آخر يوم بيه. وإذا نزل قبل أو بعد موعده، الحساب يبدي من يوم استلامه الفعلي." })]);
      var list = el("div", { class: "cyc-o", role: "radiogroup", "aria-label": "طريقة الحساب" }), box = el("div", { class: "stack" });
      function paint() {
        list.replaceChildren.apply(list, opts.map(function (o) { var on = o[0] === cur; return el("button", { class: on ? "on" : "", type: "button", role: "radio", "aria-checked": String(on), "data-v": o[0], onclick: function () { cur = o[0]; paint(); list.querySelector(".on").focus(); } }, [el("b", { text: o[1] }), el("span", { text: o[2] })]); }));
        dayBox.hidden = cur !== "pay";
      }
      var save = el("button", { class: "btn primary", type: "button", id: "cycSave", text: "حفظ", onclick: function () {
        var next = Object.assign({}, setup(), { cycle: { mode: cur } });
        if (cur === "pay") { var v = D.amount.digits(day.value.trim()); if (!/^\d{1,2}$/.test(v) || +v < 1 || +v > 31) { D.msg(box, "اكتب يوم الراتب، من 1 إلى 31.", true); day.focus(); return; } next.answers = Object.assign({}, answers(), { payDay: +v }); }
        save.disabled = true;
        D.db.saveSetup(next, false).then(function () { D.state.setup = next; dlg.close(); D.toast("انحفظ"); D.render(); }).catch(function (x) { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
      } });
      paint(); box.append(list, dayBox, el("p", { class: "muted small", text: "يتغيّر حساب المتبقي بالرئيسية و«ماليتي» بس. التقويم والميزانيات وصفحة الالتزامات تبقى بالشهر، وما ينمسح أي سجل." }), save);
      var dlg = D.ui.sheet("شلون نحسب المتبقي؟", [box]);
    });
  };
  D.cycle = C;
})(window);
