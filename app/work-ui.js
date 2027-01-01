/* نرتّبها «شغلي» for كاسب, freelancers and business owners: screens. Rules live in app/earn.js.
   Income is the same income record as in «ماليتي», and a work cost is a normal expense with one flag, so nothing is stored or counted twice.
   The five questions are optional and kept in the user's own settings (setup.work). */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, E = D.earn, F = D.fin, U = D.ui;
  function txt(t) { return document.createTextNode(t); }
  function roles() { return ((D.state.setup || {}).answers || {}).roles || []; }
  function work() { return (D.state.setup || {}).work || null; }
  function oops(what) { return function (x) { D.toast(D.friendly(x, what || "ما انحفظ"), true); }; }
  D.isEarner = function () { return E.isEarner(roles()); };
  function shiftM(ym, n) { return D.kids.shiftM(ym, n); }

  /* work costs need migration 0019. Before it, everything else keeps working and the switch simply does not appear */
  function costs(from) { return U.soft(D.db.all("expenses", { is: ["is_business", true], gte: ["spent_on", from] }), null); }
  var ready = false;
  D.bizReady = function () { if (!D.isEarner()) return Promise.resolve(false); return ready ? Promise.resolve(true) : costs("9999-01-01").then(function (r) { ready = r !== null; return ready; }).catch(function () { return false; }); };
  /* the flag travels only when it is used */
  D.withBiz = function (row, on, force) { if (on || force) row.is_business = !!on; return row; };
  D.bizPicker = function (on, set) { return el("div", { class: "biz-pick" }, [el("label", { text: "هذا المصروف إلمن؟" }), U.seg([["me", "شخصي"], ["work", "لشغلي"]], on ? "work" : "me", function (v) { set(v === "work"); }, "شخصي لو للشغل")]); };

  /* ---------- progress towards the daily goal ---------- */
  function goalBar(s) { var p = Math.min(100, s.pct || 0); return el("div", { class: "prog", role: "progressbar", "aria-valuenow": String(p), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "نسبة تحقيق هدف اليوم" }, [el("div", { style: "width:" + p + "%" })]); }
  /* the goal is hidden together with the amounts, so the percentage alone gives nothing away */
  function goalText(s) { return D.mtext(function (f) { var t = f(s.goal); return s.left === 0 ? "حققت هدف اليوم " + t + " ✓" : s.pct + "% من هدف اليوم " + t + " · باقي " + f(s.left); }, "p", { class: "dn-s" }); }

  D.workHome = function (d) {
    if (!D.isEarner()) return null;
    var s = E.summary({ inc: d.inc, src: d.src, biz: d.biz }, work(), d.today), body = [el("p", { class: "dn-t" }, [txt("دخل اليوم "), D.mnum(s.today.income), txt(" د.ع")])];
    if (s.goal) body.push(goalBar(s), goalText(s));
    else body.push(el("p", { class: "dn-s", text: work() ? "تكدر تحدد هدف يومي من صفحة شغلك" : "جاوب 5 أسئلة قصيرة وحدد هدفك اليومي" }));
    if (s.today.costs) body.push(D.mtext(function (f) { return "مصاريف الشغل " + f(s.today.costs) + " · الصافي " + f(s.today.net); }, "p", { class: "dn-s" }));
    return el("a", { class: "card duty-next", id: "workNext", href: "#/work" }, [el("span", { class: "dn-i", "aria-hidden": "true" }, [D.icon("store", 22)]), el("div", { class: "dn" }, body.filter(Boolean)), D.icon("next", 16)]);
  };

  /* ---------- the five questions ---------- */
  function questions(first) {
    var w = Object.assign({}, work() || {}), what = el("input", { id: "wkWhat", type: "text", maxlength: "60", value: w.what || "", placeholder: "مثال: تكسي، حلاقة، تصوير، محل" }), amount = D.amount.field(el("input", { id: "wkAmt", type: "text", inputmode: "numeric", class: "num", placeholder: "0", autocomplete: "off", value: w.amount ? D.fmt(w.amount) : "" })), goal = D.amount.field(el("input", { id: "wkGoal", type: "text", inputmode: "numeric", class: "num", placeholder: "0", autocomplete: "off", value: w.goal ? D.fmt(w.goal) : "" }));
    var days = U.sel("wkDays", [["", "ما أحدد"]].concat([1, 2, 3, 4, 5, 6, 7].map(function (n) { return [String(n), n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n + " أيام"]; })), w.days ? String(w.days) : ""), amtBox = U.field("شكد دخلك الثابت باليوم؟", amount, "wkAmt"), box = el("div"); amtBox.hidden = w.steady !== "fixed";
    var save = el("button", { class: "btn primary", type: "submit", id: "wkSave", text: "حفظ" }), form = el("form", { class: "stack", novalidate: "novalidate", onsubmit: function (e) {
      e.preventDefault(); var bad = (amtBox.hidden ? "" : amount.bad()) || goal.bad(); if (bad) return D.msg(box, bad, true); save.disabled = true;
      var next = Object.assign({}, D.state.setup, { work: E.clean({ what: what.value, steady: w.steady, amount: amount.num(), goal: goal.num(), days: days.value, costs: w.costs }) });
      D.db.saveSetup(next, false).then(function () { D.state.setup = next; D.toast("انحفظ"); D.render(); }).catch(function (x) { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    } }, [U.field("شنو طبيعة شغلك؟", what, "wkWhat"), el("div", null, [el("label", { text: "دخلك يومي ثابت لو متغير؟" }), U.seg([["fixed", "ثابت"], ["varies", "متغير"]], w.steady || "", function (v) { w.steady = v; amtBox.hidden = v !== "fixed"; }, "ثابت لو متغير")]), amtBox,
      U.field("شكد هدفك اليومي؟ (د.ع)", goal, "wkGoal"), U.field("شكد يوم تشتغل بالأسبوع؟", days, "wkDays"), el("div", null, [el("label", { text: "عندك مصاريف مرتبطة بالعمل؟" }), U.seg([["yes", "إي"], ["no", "لا"]], w.costs || "", function (v) { w.costs = v; }, "مصاريف الشغل")]), box, save]);
    if (!first) return U.fold("workInfo", "معلومات شغلي", w.what || "", [form], false);
    return el("section", { class: "card stack", id: "workInfo" }, [el("h2", { class: "h2", text: "عرّفنا على شغلك" }), el("p", { class: "muted small", text: "كل الأسئلة اختيارية، وتكدر تغيّرها بأي وقت." }), form]);
  }

  /* ---------- page ---------- */
  function stat(label, v, cls) { return el("div", null, [el("span", { class: "label", text: label }), D.mnum(v, "big2" + (cls ? " " + cls : ""))]); }
  function monthName(ym) { return D.monthsAr[+ym.slice(5) - 1]; }
  D.workView = function () {
    var today = D.now().ymd, ym = today.slice(0, 7), from = shiftM(ym, -6) + "-01";
    return Promise.all([D.db.all("income_transactions"), D.db.all("income_sources"), costs(from), D.db.categories()]).then(function (r) {
      var wk = work(), ok = r[2] !== null, biz = r[2] || [], s = E.summary({ inc: r[0], src: r[1], biz: biz }, wk, today), exp = E.expected(r[0], r[1]), w = el("div", { class: "page-in work" }), cats = {}; r[3].forEach(function (c) { cats[c.id] = c.name; }); ready = ok;
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "شغلي" }), D.eyeBtn("sm-eye")])); if (wk && wk.what) w.appendChild(el("p", { class: "muted", id: "workWhat", text: wk.what }));
      if (!wk) w.appendChild(questions(true));
      /* today */
      var steady = wk && wk.steady === "fixed" && wk.amount && !s.today.income ? wk.amount : 0;
      w.appendChild(el("section", { class: "card stack", id: "workToday" }, [el("h2", { class: "h2", text: "اليوم" }), el("div", { class: "kmoney" }, [stat("الدخل", s.today.income), stat("مصاريف الشغل", s.today.costs), stat("صافي الربح", s.today.net)]),
        s.goal ? goalBar(s) : null, s.goal ? goalText(s) : null,
        steady ? el("div", { class: "wk-ask", id: "workSteady" }, [D.mtext(function (f) { return "دخلك المتوقع اليوم " + f(steady) + ". ما ينحسب إلا إذا أكدت استلامه."; }, "span", { class: "grow" }), el("button", { class: "btn secondary sm", type: "button", id: "wkGot", text: "استلمته", onclick: function () { D.quick({ tab: "income", amount: steady }); } })]) : null,
        el("div", { class: "row-btns" }, [el("button", { class: "btn primary", type: "button", id: "wkIn", onclick: function () { D.quick({ tab: "income" }); } }, [D.icon("plus", 16), txt(" دخل استلمته")]), ok && !(wk && wk.costs === "no" && !biz.length) ? el("button", { class: "btn secondary", type: "button", id: "wkOut", onclick: function () { D.quick({ tab: "expense", business: true }); } }, [D.icon("plus", 16), txt(" مصروف شغل")]) : null].filter(Boolean)),
        ok ? null : el("p", { class: "muted small", id: "workOld", text: "تسجيل مصاريف الشغل يشتغل بعد تحديث قاعدة البيانات." })].filter(Boolean)));
      /* expected: listed, never added */
      if (exp.length) w.appendChild(el("section", { class: "card stack", id: "workExp" }, [el("h2", { class: "h2", text: "تنتظر استلامه" }), el("p", { class: "muted small", text: "ما داخل بأي رقم فوق لحد ما تأكد." }), el("ul", { class: "rows" }, exp.slice(0, 10).map(function (x) {
        return el("li", { class: "row" }, [el("div", { class: "grow" }, [el("div", { class: "t", text: x.note || "دخل متوقَّع" }), x.expected_date ? el("div", { class: "m", text: D.shortDate(x.expected_date) }) : null]), D.mnum(x.amount, "amt"), el("button", { class: "btn secondary sm", type: "button", "aria-label": "استلمت " + (x.note || "الدخل المتوقع"), text: "استلمته", onclick: function (e) {
          var was = x.status; e.currentTarget.disabled = true; D.db.update("income_transactions", x.id, { status: "received", received_date: today }).then(function () { D.toastUndo("انحسب ضمن دخل اليوم", function () { return D.db.update("income_transactions", x.id, { status: was, received_date: null }); }); D.render(); }).catch(oops());
        } })]);
      }))]));
      /* this week and the averages */
      w.appendChild(el("section", { class: "card stack", id: "workAvg" }, [el("h2", { class: "h2", text: "هالأسبوع وهالشهر" }), el("p", { class: "muted small", text: s.daysPlan ? "اشتغلت " + s.daysWorked + " من " + s.daysPlan + " أيام هالأسبوع" : s.daysWorked ? "أيام بيها دخل هالأسبوع: " + s.daysWorked : "بعده ما مسجّل دخل هالأسبوع" }),
        el("div", { class: "kmoney two" }, [stat("صافي الأسبوع", s.week.net), stat("صافي الشهر", s.month.net)]),
        el("dl", { class: "kdl" }, [["متوسط الدخل بالأسبوع", s.avgWeek, "يظهر بعد أول أسبوع كامل"], ["متوسط الدخل بالشهر", s.avgMonth, "يظهر بعد أول شهر كامل"]].map(function (x) { return el("div", null, [el("dt", { text: x[0] }), el("dd", null, [x[1] === null ? el("span", { class: "muted small", text: x[2] }) : D.mnum(x[1])])]); }))]));
      /* best days: the bars compare days with each other and show no amount */
      var top = s.best.length ? s.best[0].avg : 1;
      w.appendChild(el("section", { class: "card stack", id: "workBest" }, [el("h2", { class: "h2", text: "أفضل أيام شغلك" }), s.best.length ? el("ul", { class: "wk-bars" }, s.best.slice(0, 7).map(function (b) { return el("li", null, [el("b", { text: b.name }), el("span", { class: "grow wk-b" }, [el("i", { style: "width:" + Math.max(4, Math.round(b.avg / top * 100)) + "%" })]), D.mnum(b.avg, "amt")]); })) : el("p", { class: "muted small", text: "سجّل دخلك 7 أيام على الأقل، وأكلك شنو أحسن أيامك." }), s.best.length ? el("p", { class: "muted small", text: "معدل اليوم الواحد من آخر 3 أشهر." }) : null].filter(Boolean)));
      /* months */
      var rows = s.months.filter(function (m) { return m.income || m.costs || m.ym === ym; }).reverse();
      w.appendChild(el("section", { class: "card stack", id: "workMonths" }, [el("h2", { class: "h2", text: "مقارنة الأشهر" }), s.diff === null ? null : el("p", { class: "muted small", id: "workDiff", text: s.diff === 0 ? "صافي هالشهر لحد الآن مثل الشهر الماضي" : "صافي هالشهر لحد الآن " + (s.diff > 0 ? "أعلى" : "أقل") + " من كل الشهر الماضي بـ " + Math.abs(s.diff) + "%" }),
        el("ul", { class: "wk-ms" }, rows.map(function (m) { return el("li", { "data-ym": m.ym }, [el("b", { text: monthName(m.ym) + (m.ym === ym ? " (لحد الآن)" : "") }), el("span", { class: "wk-net" }, [el("small", { text: "الصافي " }), D.mnum(m.net)]), D.mtext(function (f) { return "دخل " + f(m.income) + " · مصاريف شغل " + f(m.costs); }, "span", { class: "muted small" })]); }))].filter(Boolean)));
      /* latest work costs */
      if (biz.length) w.appendChild(el("section", { class: "card stack", id: "workCosts" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "مصاريف الشغل" }), el("a", { class: "more", href: "#/money/expenses?b=work", text: "الكل ‹" })]), el("ul", { class: "rows" }, biz.slice().sort(function (a, b) { return a.spent_on < b.spent_on ? 1 : a.spent_on > b.spent_on ? -1 : 0; }).slice(0, 6).map(function (x) {
        return el("li", { class: "row" }, [el("a", { class: "grow wk-a", href: "#/money/expenses/" + x.id }, [el("div", { class: "t", text: x.description || cats[x.category_id] || "مصروف شغل" }), el("div", { class: "m", text: D.shortDate(x.spent_on) })]), D.mnum(-x.amount, "amt exp")]);
      })), el("p", { class: "muted small", text: "مفصولة عن مصاريفك الشخصية وميزانياتك، بس تنقص من المتبقي لأنها طلعت من جيبك." })]));
      if (wk) w.appendChild(questions(false));
      return w;
    });
  };
})(window);
