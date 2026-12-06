(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var DOW = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
  function ym(y, m) { return y + "-" + (m < 10 ? "0" : "") + m; }
  function shiftMonth(m, n) { var y = +m.slice(0, 4), mo = +m.slice(5) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return ym(y, mo + 1); }
  function dim(m) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(); }
  function col(ymd) { return (new Date(ymd + "T12:00:00Z").getUTCDay() + 1) % 7; }   // Saturday = 0
  function compact(n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1000 ? Math.round(n / 1000) + "K" : String(Math.round(n)); }
  function monthName(m) { return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(m + "-15T12:00:00Z")); }
  function sum(a) { return a.reduce(function (s, x) { return s + +x.amount; }, 0); }
  function url(o) { var u = []; for (var k in o) if (o[k]) u.push(k + "=" + encodeURIComponent(o[k])); return "/money/calendar" + (u.length ? "?" + u.join("&") : ""); }

  D.calendarView = function (p, q) {
    var today = D.now().ymd, m = q.m || (q.d || today).slice(0, 7), view = q.v === "ledger" ? "ledger" : "cal", cat = q.cat || "";
    var sel = q.d && q.d.slice(0, 7) === m ? q.d : (m === today.slice(0, 7) ? today : m + "-01");
    var nx = shiftMonth(m, 1), pv = shiftMonth(m, -1);
    return Promise.all([D.db.all("expenses", { gte: ["spent_on", m + "-01"], lt: ["spent_on", nx + "-01"] }), D.db.all("expenses", { gte: ["spent_on", pv + "-01"], lt: ["spent_on", m + "-01"] }), D.db.categories(), D.db.all("tasks", { gte: ["scheduled_date", m + "-01"], lt: ["scheduled_date", nx + "-01"] }), D.db.all("income_transactions", { gte: ["received_date", m + "-01"], lt: ["received_date", nx + "-01"] })]).then(function (r) {
      var cm = {}; r[2].forEach(function (c) { cm[c.id] = c.name; });
      var f = function (x) { return !cat || (x.category_id || "") === cat; }, rows = r[0].filter(f), prev = r[1].filter(f);
      var tasksBy = {}, incBy = {};
      r[3].forEach(function (t) { if (t.status !== "dropped") (tasksBy[t.scheduled_date] = tasksBy[t.scheduled_date] || []).push(t); });
      r[4].forEach(function (x) { if (x.status === "received") (incBy[x.received_date] = incBy[x.received_date] || []).push(x); });
      var recTotal = sum(Object.keys(incBy).reduce(function (a, k) { return a.concat(incBy[k]); }, []));
      var days = dim(m), byDay = {}; rows.forEach(function (x) { (byDay[x.spent_on] = byDay[x.spent_on] || []).push(x); });
      var tot = sum(rows), ptot = sum(prev), elapsed = m === today.slice(0, 7) ? +today.slice(8) : days, avg = elapsed ? tot / elapsed : 0;
      var go = function (o) { D.go(url(Object.assign({ m: m, d: sel, v: view === "cal" ? "" : view, cat: cat }, o))); };
      var w = el("div", { class: "page-in" });
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "التقويم" }), el("button", { class: "btn primary sm", type: "button", onclick: function () { D.quick({ date: sel }); } }, [D.icon("plus", 18), document.createTextNode(" مصروف")])]));

      /* controls */
      var pick = el("input", { type: "date", class: "num", value: sel, "aria-label": "اذهب إلى تاريخ" }); pick.addEventListener("change", function () { if (pick.value) go({ m: pick.value.slice(0, 7), d: pick.value }); });
      var cs = el("select", { "aria-label": "تصفية بالتصنيف" }, [el("option", { value: "", text: "كل التصنيفات" })].concat(r[2].map(function (c) { return el("option", { value: c.id, text: c.name }); }))); cs.value = cat; cs.addEventListener("change", function () { go({ cat: cs.value }); });
      var vt = el("div", { class: "tabs", role: "tablist" }, [["cal", "التقويم", "calendar"], ["ledger", "السجل اليومي", "list"]].map(function (x) { return el("button", { class: "btn quiet sm", type: "button", role: "tab", "aria-selected": String(view === x[0]), onclick: function () { go({ v: x[0] === "cal" ? "" : x[0] }); } }, [D.icon(x[2], 16), document.createTextNode(" " + x[1])]); }));
      w.appendChild(el("div", { class: "cal-ctl" }, [vt, el("div", { class: "row2" }, [cs, pick])]));

      /* month strip */
      var diff = ptot > 0 ? Math.round((tot - ptot) / ptot * 100) : null;
      w.appendChild(el("div", { class: "mstat" }, [
        el("div", null, [el("span", { class: "label", text: "إجمالي " + monthName(m) }), el("bdi", { dir: "ltr", class: "big2 num", text: D.fmt(tot) + " د.ع" })]),
        el("div", null, [el("span", { class: "label", text: "المستلَم" }), el("bdi", { dir: "ltr", class: "num inc", text: D.fmt(recTotal) })]),
        el("div", null, [el("span", { class: "label", text: "المعدل اليومي" }), el("b", { class: "num", text: D.fmt(avg) })]),
        el("div", null, [el("span", { class: "label", text: "مقارنة بالشهر السابق" }), el("b", { class: diff === null ? "" : diff > 0 ? "exp" : "inc", text: diff === null ? "—" : (diff > 0 ? "أعلى بـ " : "أقل بـ ") + Math.abs(diff) + "%" })])]));

      if (view === "cal") {
        var head = el("div", { class: "cal-head" }, [
          el("button", { class: "back", type: "button", "aria-label": "الشهر السابق", onclick: function () { go({ m: pv, d: "" }); } }, [D.icon("next", 20)]),
          el("h2", { class: "h2", text: monthName(m) }),
          el("button", { class: "back", type: "button", "aria-label": "الشهر التالي", onclick: function () { go({ m: nx, d: "" }); } }, [D.icon("chev", 20)]),
          el("button", { class: "btn secondary sm", type: "button", text: "اليوم", onclick: function () { go({ m: today.slice(0, 7), d: today }); } })]);
        var max = 1; Object.keys(byDay).forEach(function (k) { max = Math.max(max, sum(byDay[k])); });
        var grid = el("div", { class: "cal-grid", role: "grid", "aria-label": monthName(m) });
        DOW.forEach(function (n) { grid.appendChild(el("div", { class: "cal-dow", role: "columnheader", text: n })); });
        for (var i = 0; i < col(m + "-01"); i++) grid.appendChild(el("div", { class: "cal-pad", "aria-hidden": "true" }));
        for (var d = 1; d <= days; d++) {
          var ymd = m + "-" + (d < 10 ? "0" : "") + d, list = byDay[ymd] || [], tk = tasksBy[ymd] || [], ic = incBy[ymd] || [], t = sum(list), lv = t ? (t / max > .66 ? 3 : t / max > .33 ? 2 : 1) : 0;
          grid.appendChild(el("button", { class: "cal-day h" + lv + (ymd === today ? " today" : "") + (ymd === sel ? " sel" : ""), type: "button", role: "gridcell", "aria-selected": String(ymd === sel), "aria-label": D.arDate(ymd) + (t ? "، المصروف " + D.fmt(t) + " دينار" : "") + (ic.length ? "، دخل " + D.fmt(sum(ic)) : "") + (tk.length ? "، " + tk.length + " مهام" : "") + (!t && !ic.length && !tk.length ? "، لا حركة" : ""), onclick: (function (y) { return function () { go({ d: y }); }; })(ymd) }, [el("span", { class: "dn num", text: String(d) }), t ? el("span", { class: "dt num", text: compact(t) }) : null, (tk.length || ic.length) ? el("span", { class: "dots", "aria-hidden": "true" }, [tk.length ? el("i", { class: "dot-t" }) : null, ic.length ? el("i", { class: "dot-i" }) : null]) : null]));
        }
        w.appendChild(el("section", { class: "cal" }, [head, grid]));
        var vals = []; for (var k = 1; k <= days; k++) vals.push(sum(byDay[m + "-" + (k < 10 ? "0" : "") + k] || []));
        w.appendChild(el("section", { class: "blk" }, [el("h2", { class: "h2", text: "مقارنة بين الأيام" }), D.bars(vals, +sel.slice(8) - 1), el("div", { class: "muted small", text: "كل عمود يوم من الشهر. العمود الملوّن هو اليوم المحدّد." })]));
        w.appendChild(el("div", { class: "cal-key small muted" }, [el("span", null, [el("i", { class: "dot-t" }), document.createTextNode(" مهام")]), el("span", null, [el("i", { class: "dot-i" }), document.createTextNode(" دخل")]), el("span", null, [el("i", { class: "dot-e" }), document.createTextNode(" مصروف (الرقم)")])]));
        w.appendChild(dayPanel(sel, byDay[sel] || []));
      } else {
        var all = {}; [byDay, tasksBy, incBy].forEach(function (o) { Object.keys(o).forEach(function (k) { all[k] = 1; }); });
        var keys = Object.keys(all).sort().reverse();
        if (!keys.length) w.appendChild(el("div", { class: "empty" }, [el("p", { text: "ما في حركة بهذا الشهر." }), el("button", { class: "btn primary sm", type: "button", text: "أضف مصروفاً", onclick: function () { D.quick({ date: sel }); } })]));
        keys.forEach(function (k) { w.appendChild(dayPanel(k, byDay[k] || [], true)); });
      }

      function dayPanel(ymd, list, compactMode) {
        var t = sum(list), tk = tasksBy[ymd] || [], ic = incBy[ymd] || [], before = sum(r[0].filter(function (x) { return x.spent_on === D.addDays(ymd, -1) && f(x); }));
        var done = tk.filter(function (x) { return x.status === "done"; }).length;
        var box = el("section", { class: "day blk", "aria-label": D.arDate(ymd) });
        var parts = [];
        if (list.length) parts.push("مصروف " + D.fmt(t));
        if (ic.length) parts.push("دخل " + D.fmt(sum(ic)));
        if (tk.length) parts.push(done + "/" + tk.length + " مهام");
        box.appendChild(el("div", { class: "day-h" }, [el("div", null, [el("h2", { class: "h2", text: D.arDate(ymd) }), el("div", { class: "muted small num", text: parts.length ? parts.join(" · ") : "لا حركة بهذا اليوم" })]),
          compactMode ? null : el("div", { class: "acts" }, [el("button", { class: "btn secondary sm", type: "button", onclick: function () { D.quick({ date: ymd }); } }, [D.icon("plus", 16), document.createTextNode(" مصروف")]), el("button", { class: "btn secondary sm", type: "button", onclick: function () { D.quick({ date: ymd, tab: "task" }); } }, [D.icon("plus", 16), document.createTextNode(" مهمة")])])]));
        if (!compactMode && list.length && before > 0) box.appendChild(el("div", { class: "muted small", text: t > before ? "المصروف أعلى من اليوم السابق بـ " + D.fmt(t - before) : t < before ? "المصروف أقل من اليوم السابق بـ " + D.fmt(before - t) : "المصروف مثل اليوم السابق" }));
        if (!list.length && !tk.length && !ic.length) { if (!compactMode) box.appendChild(el("div", { class: "empty" }, [el("p", { text: "ما سجّلت شي بهذا اليوم. أضف مصروف أو مهمة من الأزرار فوق." })])); return box; }
        if (tk.length) {
          box.appendChild(el("h3", { class: "sub", text: "المهام" }));
          var ul = el("ul", { class: "list" });
          tk.slice().sort(function (a, b2) { return String(a.scheduled_time || "99") < String(b2.scheduled_time || "99") ? -1 : 1; }).forEach(function (x) {
            var ok = x.status === "done";
            ul.appendChild(el("li", { class: "row" }, [el("button", { class: "tick", type: "button", "aria-label": ok ? "مكتملة" : "إكمال: " + x.title, "aria-pressed": String(ok), onclick: function () { D.db.update("tasks", x.id, ok ? { status: "todo", completion_pct: 0 } : { status: "done", completion_pct: 100 }).then(function () { D.render(); }).catch(function (e) { D.toast("ما انحفظ: " + e.message, true); }); } }),
              el("a", { class: "grow", href: "#/daily/" + x.id }, [el("div", { class: "t" + (ok ? " done" : ""), text: x.title }), el("div", { class: "m", text: [D.TASKCAT && D.TASKCAT[x.category], x.scheduled_time ? x.scheduled_time.slice(0, 5) : ""].filter(Boolean).join(" · ") })])]));
          });
          box.appendChild(ul);
        }
        if (ic.length) {
          box.appendChild(el("h3", { class: "sub", text: "الدخل" }));
          box.appendChild(el("ul", { class: "list" }, ic.map(function (x) { return el("li", { class: "row" }, [el("span", { class: "cbadge k-sage" }, [D.icon("wallet", 18)]), el("div", { class: "grow" }, [el("div", { class: "t", text: x.note || "دخل" })]), el("bdi", { dir: "ltr", class: "amt inc", text: "+" + D.fmt(x.amount) })]); })));
        }
        if (list.length) {
          box.appendChild(el("h3", { class: "sub", text: "المصروفات" }));
          list = list.slice().sort(function (a, b2) { return String(a.spent_time || "") < String(b2.spent_time || "") ? -1 : 1; });
          box.appendChild(D.table(["العملية", "التصنيف", "الوقت", "المبلغ", ""], list.map(function (x) {
            var n = cm[x.category_id] || "بدون تصنيف";
            return { cells: [x.description || "—", el("span", { class: "catcell" }, [D.catBadge(n, 16), document.createTextNode(n)]), x.spent_time ? x.spent_time.slice(0, 5) : "—", el("bdi", { dir: "ltr", class: "amt exp", text: "-" + D.fmt(x.amount) }),
              el("span", { class: "acts" }, [el("a", { class: "icbtn", href: "#/money/expenses/" + x.id, "aria-label": "تعديل" }, [D.icon("pencil", 16)]), el("button", { class: "icbtn", type: "button", "aria-label": "حذف", onclick: function () { if (!W.confirm("تحذف هذه العملية؟")) return; D.db.remove("expenses", x.id).then(function () { D.toast("انحذفت"); D.render(); }).catch(function (e) { D.toast("ما انحذفت: " + e.message, true); }); } }, [D.icon("trash", 16)])])] };
          })));
        }
        return box;
      }
      return w;
    });
  };
})(window);
