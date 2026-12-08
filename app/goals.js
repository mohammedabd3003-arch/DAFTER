(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var ST = { done: ["تحقّق الهدف 🎉", "ok"], on_track: ["ماشي صح", "ok"], behind: ["متأخر شوي", "warn"], overdue: ["فات الموعد", "bad"], no_deadline: ["بدون موعد", ""] };
  function money(n) { return el("bdi", { dir: "ltr", class: "num", text: D.fmt(n) }); }
  function field(label, node, id) { return el("div", null, [el("label", { for: id || null, text: label }), node]); }
  function load() { return Promise.all([D.db.all("savings_goals"), D.db.all("savings_contributions")]); }
  function bar(p) { return el("div", { class: "gbar", role: "progressbar", "aria-valuenow": String(p), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "تقدّم الهدف" }, [el("i", { style: "width:" + p + "%" })]); }
  function amountInput(id, val) {
    var inp = el("input", { id: id, type: "text", inputmode: "numeric", autocomplete: "off", class: "num", placeholder: "0", value: val ? D.fmt(val) : "" });
    inp.addEventListener("input", function () { var d = inp.value.replace(/[^\d]/g, ""); inp.value = d ? D.fmt(+d) : ""; });
    inp.num = function () { return Number((inp.value || "0").replace(/,/g, "")); }; return inp;
  }

  D.goalsView = function () {
    return load().then(function (r) {
      var today = D.now().ymd, w = el("div", { class: "page-in" });
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "أهدافي" }), el("a", { class: "btn primary sm", href: "#/goals/new", id: "newGoal", text: "＋ هدف جديد" })]));
      if (!r[0].length) { w.appendChild(el("div", { class: "empty" }, [el("p", { text: "ما عندك أهداف بعد. حدّد شي تريد تجمع له: سيارة، سفرة، طوارئ…" }), el("a", { class: "btn primary", href: "#/goals/new", text: "أضف أول هدف" })])); return w; }
      var ul = el("ul", { class: "rows card" });
      r[0].forEach(function (g) {
        var p = D.fin.goalProgress(g, r[1], today), st = ST[p.status];
        ul.appendChild(el("li", { class: "row" }, [el("a", { class: "wk-a goal-r", href: "#/goals/" + g.id }, [
          el("div", { class: "grow" }, [el("div", { class: "t", text: g.name }), bar(p.pct), el("div", { class: "muted small" }, [money(p.saved), document.createTextNode(" من "), money(p.target), document.createTextNode(" د.ع · " + p.pct + "%")])]),
          el("span", { class: "tag " + st[1], text: st[0] })])]));
      });
      w.appendChild(ul); return w;
    });
  };

  D.goalNewView = function () {
    var name = el("input", { id: "gn", type: "text", placeholder: "مثال: سيارة، سفرة، طوارئ" }), target = amountInput("gt"), date = el("input", { type: "date", id: "gd", value: "" }), start = amountInput("gs");
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!name.value.trim()) return D.msg(form, "اكتب اسم الهدف.", true); if (!(target.num() > 0)) return D.msg(form, "اكتب المبلغ المطلوب.", true);
      if (date.value && date.value < D.now().ymd) return D.msg(form, "موعد الهدف لازم يكون بالمستقبل.", true);
      var btn = form.querySelector("button[type=submit]"); btn.disabled = true;
      D.db.insert("savings_goals", { name: name.value.trim(), target_amount: target.num(), target_date: date.value || null }).then(function (g) {
        return start.num() > 0 ? D.db.insert("savings_contributions", { savings_goal_id: g.id, amount: start.num(), contributed_on: D.now().ymd }).then(function () { return g; }) : g;
      }).then(function (g) { D.toast("انضاف الهدف"); D.go("/goals/" + g.id); }).catch(function (x) { btn.disabled = false; D.msg(form, D.friendly(x, "ما انحفظ"), true); });
    } }, [field("اسم الهدف", name, "gn"), field("المبلغ المطلوب (د.ع)", target, "gt"), field("موعد تريد توصله (اختياري)", date, "gd"), field("مبلغ جامعه لحد الآن (اختياري)", start, "gs"), el("button", { class: "btn primary", type: "submit", text: "حفظ الهدف" })]);
    return el("div", { class: "page-in" }, [el("h1", { text: "هدف جديد" }), form]);
  };

  D.goalView = function (p) {
    return load().then(function (r) {
      var g = r[0].filter(function (x) { return x.id === p.id; })[0];
      if (!g) return el("div", { class: "empty" }, [el("p", { text: "الهدف غير موجود." }), el("a", { class: "btn secondary sm", href: "#/goals", text: "رجوع" })]);
      var cs = r[1].filter(function (c) { return c.savings_goal_id === g.id; }).sort(function (a, b) { return String(b.contributed_on) < String(a.contributed_on) ? -1 : String(b.contributed_on) > String(a.contributed_on) ? 1 : 0; });
      var pr = D.fin.goalProgress(g, r[1], D.now().ymd), st = ST[pr.status], w = el("div", { class: "page-in" });
      w.appendChild(el("h1", { text: g.name }));
      var hero = [el("div", { class: "goal-big" }, [money(pr.saved), el("small", { text: " د.ع" })]), bar(pr.pct), el("div", { class: "muted small" }, [document.createTextNode(pr.pct + "٪ من "), money(pr.target), document.createTextNode(" د.ع · باقي "), money(pr.remaining)]), el("span", { class: "tag " + st[1], text: st[0] })];
      if (pr.status !== "done" && pr.status !== "overdue" && pr.monthlyNeeded) hero.push(el("p", { class: "muted", text: "لتوصل بالموعد (" + pr.daysLeft + " يوم) تحتاج تجمع حوالي " + D.fmt(pr.monthlyNeeded) + " د.ع بالشهر." }));
      if (pr.status === "overdue") hero.push(el("p", { class: "muted", text: "فات الموعد. تكدر تغيّر الموعد من التعديل تحت." }));
      w.appendChild(el("section", { class: "card stack" }, hero));

      var amt = amountInput("ga"), when = el("input", { type: "date", id: "gw", value: D.now().ymd }), mode = "add";
      var tabs = el("div", { class: "tabs" }); function paintTabs() { tabs.textContent = ""; [["add", "إضافة مبلغ"], ["take", "سحب مبلغ"]].forEach(function (x) { tabs.appendChild(el("button", { class: "btn quiet sm", type: "button", "aria-selected": String(mode === x[0]), text: x[1], onclick: function () { mode = x[0]; paintTabs(); } })); }); } paintTabs();
      var add = el("form", { class: "card stack", onsubmit: function (e) {
        e.preventDefault(); var n = amt.num(); if (!(n > 0)) return D.msg(add, "اكتب مبلغاً صحيحاً.", true); if (!when.value) return D.msg(add, "اختر التاريخ.", true);
        if (mode === "take" && n > pr.saved) return D.msg(add, "المبلغ أكبر من اللي جامعه بالهدف.", true);
        var btn = add.querySelector("button[type=submit]"); btn.disabled = true;
        D.db.insert("savings_contributions", { savings_goal_id: g.id, amount: mode === "take" ? -n : n, contributed_on: when.value }).then(function () { D.toast(mode === "take" ? "انسحب المبلغ" : "انضاف المبلغ"); D.render(); }).catch(function (x) { btn.disabled = false; D.msg(add, D.friendly(x, "ما انحفظ"), true); });
      } }, [el("h2", { class: "h2", text: "تحديث الادخار" }), tabs, field("المبلغ (د.ع)", amt, "ga"), field("التاريخ", when, "gw"), el("button", { class: "btn primary", type: "submit", id: "goalAdd", text: "حفظ" })]);
      w.appendChild(add);

      if (cs.length) w.appendChild(el("section", { class: "card" }, [el("h2", { class: "h2", text: "السجل" }), el("ul", { class: "rows" }, cs.slice(0, 30).map(function (c) {
        return el("li", { class: "row" }, [el("span", { class: "grow muted", text: D.shortDate(c.contributed_on) }), el("bdi", { dir: "ltr", class: "amt " + (c.amount < 0 ? "exp" : "inc"), text: (c.amount < 0 ? "-" : "+") + D.fmt(Math.abs(c.amount)) })]);
      }))]));

      var nm = el("input", { id: "ge", type: "text", value: g.name }), tg = amountInput("gte", g.target_amount), dt = el("input", { type: "date", id: "gde", value: g.target_date || "" });
      var edit = el("form", { class: "card stack", onsubmit: function (e) {
        e.preventDefault(); if (!nm.value.trim()) return D.msg(edit, "اكتب اسم الهدف.", true); if (!(tg.num() > 0)) return D.msg(edit, "اكتب مبلغاً صحيحاً.", true);
        D.db.update("savings_goals", g.id, { name: nm.value.trim(), target_amount: tg.num(), target_date: dt.value || null }).then(function () { D.toast("انحفظ التعديل"); D.render(); }).catch(function (x) { D.msg(edit, D.friendly(x, "ما انحفظ"), true); });
      } }, [el("h2", { class: "h2", text: "تعديل الهدف" }), field("الاسم", nm, "ge"), field("المبلغ المطلوب", tg, "gte"), field("الموعد (اختياري)", dt, "gde"), el("button", { class: "btn secondary", type: "submit", text: "حفظ التعديل" }),
        el("button", { class: "btn danger", type: "button", id: "goalDel", text: "حذف الهدف", onclick: function () { if (!W.confirm("تحذف هذا الهدف وسجل ادخاره؟")) return; Promise.all(cs.map(function (c) { return D.db.remove("savings_contributions", c.id); })).then(function () { return D.db.remove("savings_goals", g.id); }).then(function () { D.toast("انحذف الهدف"); D.go("/goals"); }).catch(function (x) { D.msg(edit, D.friendly(x, "ما انحذف"), true); }); } })]);
      w.appendChild(edit); return w;
    });
  };
})(window);
