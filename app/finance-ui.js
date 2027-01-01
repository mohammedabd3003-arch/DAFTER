(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, F = D.fin;
  var KINDS = [["rent", "إيجار"], ["generator", "المولدة الأهلية"], ["internet", "إنترنت"], ["phone", "هاتف"], ["installment", "قسط"], ["subscription", "اشتراك"], ["family", "التزام عائلي"], ["utility", "كهرباء / ماء"], ["other", "أخرى"]];
  var KICON = { rent: "house", generator: "zap", internet: "wifi", phone: "wifi", installment: "card", subscription: "ticket", family: "users", utility: "drop", other: "list" };
  var KCOL = { rent: "clay", generator: "butter", internet: "lavender", phone: "lavender", installment: "slate", subscription: "rose", family: "sage", utility: "sky", other: "slate" };
  var FREQ = [["monthly", "شهري"], ["weekly", "أسبوعي"], ["yearly", "سنوي"], ["custom", "مخصص (كل كم يوم)"]];
  var PKINDS = [["car", "صيانة السيارة"], ["device", "شراء جهاز"], ["travel", "سفر"], ["seasonal_clothes", "ملابس موسمية"], ["furniture", "أثاث"], ["study", "مصروفات دراسة"], ["occasion", "مناسبة"], ["other", "أخرى"]];
  function lbl(a, v) { for (var i = 0; i < a.length; i++) if (a[i][0] === v) return a[i][1]; return v; }
  function field(label, node, id) { return el("div", null, [el("label", { for: id, text: label }), node]); }
  function sel(id, opts, val) { var s = el("select", { id: id }, opts.map(function (o) { return el("option", { value: o[0], text: o[1] }); })); if (val !== undefined) s.value = val; return s; }
  function num(id, ph, val) { return D.amount.field(el("input", { id: id, type: "text", inputmode: "numeric", class: "num", placeholder: ph || "0", value: val === undefined || val === null ? "" : D.fmt(val) })); }
  /* money fields go through the shared reader (amount.js): Arabic digits OK, "12.50" refused, never silently changed */
  function val(id) { var v = D.$(id) || document.getElementById(id); return v.num ? v.num() : D.amount.parse(v.value).value || 0; }
  function badAmt(form) { for (var i = 1; i < arguments.length; i++) { var x = D.$(arguments[i]); var m = x && x.bad ? x.bad() : ""; if (m) { D.msg(form, m, true); try { x.focus(); } catch (e) {} return true; } } return false; }
  function digits(s) { return D.amount.digits(String(s || "")).replace(/[^\d]/g, ""); }
  function money(n, cls) { return D.mnum(n, cls); }
  function pct(n) { return Math.max(0, Math.min(100, Math.round(n))); }
  function bar(p, over) { return el("div", { class: "prog" + (over ? " over" : ""), role: "progressbar", "aria-valuenow": String(pct(p)), "aria-valuemin": "0", "aria-valuemax": "100" }, [el("div", { style: "width:" + pct(p) + "%" })]); }
  function ymOf(ymd) { return ymd.slice(0, 7); }
  function shiftM(m, n) { var y = +m.slice(0, 4), mo = +m.slice(5) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + "-" + (mo < 9 ? "0" : "") + (mo + 1); }
  function monthName(m) { return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(m + "-15T12:00:00Z")); }
  function monthNav(m, path) {
    return el("div", { class: "cal-head" }, [el("button", { class: "back", type: "button", "aria-label": "الشهر السابق", onclick: function () { D.go(path + "?m=" + shiftM(m, -1)); } }, [D.icon("next", 20)]), el("h2", { class: "h2", text: monthName(m) }),
      el("button", { class: "back", type: "button", "aria-label": "الشهر التالي", onclick: function () { D.go(path + "?m=" + shiftM(m, 1)); } }, [D.icon("chev", 20)])]);
  }

  /* ---- shared loader: every bucket stays in its own array ---- */
  function load() {
    return Promise.all([D.db.all("income_transactions"), D.db.all("expenses"), D.db.all("commitments"), D.db.all("commitment_payments"), D.db.all("planned_expenses"), D.db.all("debt_payments").catch(function () { return []; }), D.db.all("budgets").catch(function () { return []; }), D.db.categories()]).then(function (r) {
      var cm = {}; r[7].forEach(function (c) { cm[c.id] = c.name; });
      return { income: r[0], expenses: r[1], commitments: r[2], commitmentPayments: r[3], planned: r[4], debtPayments: r[5], budgets: r[6], cats: r[7], catMap: cm };
    });
  }
  function dialog(title, body) {
    var dlg = el("dialog", { class: "sheet", "aria-label": title }), b = el("div", { class: "qs" });
    b.appendChild(el("div", { class: "qs-h" }, [el("h2", { class: "h2", text: title }), el("button", { class: "back", type: "button", "aria-label": "إغلاق", onclick: function () { dlg.close(); } }, [D.icon("close", 18)])]));
    b.appendChild(body); dlg.appendChild(b); document.body.appendChild(dlg); dlg.addEventListener("close", function () { dlg.remove(); }); dlg.showModal(); return dlg;
  }
  function err(host, e) { D.msg(host, D.saveErr(e), true); }

  /* ================= MONEY DASHBOARD (7 separate figures) ================= */
  D.moneyView = function () {
    var ms = D.monthStart();
    return Promise.all([load(), D.db.all("income_sources").catch(function () { return []; })]).then(function (r0) {
      var d = r0[0], today = D.now().ymd, per = D.cycle.of(d, r0[1], today), m = per.m, pay = per.pay, w = el("div", { class: "page-in" });
      var daysLeft = (function () { var t = D.now().ymd, last = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7), 0)).getUTCDate(); return last - +t.slice(8); })();
      w.appendChild(el("h1", { text: "ماليتي" })); w.appendChild(el("p", { class: "muted", text: "كل رقم بقسمه المستقل. الدخل المتوقع والالتزام غير المدفوع ما ينحسبون مصروف." }));
      var n1 = D.mnum(m.actualRemaining);
      w.appendChild(el("section", { class: "hero" }, [
        el("div", { class: "hero-top" }, [el("span", { class: "badge-m", text: pay ? "من " + D.shortDate(per.from) : monthName(ms.slice(0, 7)) }), el("span", { class: "badge-m soft", text: !pay ? "باقي " + daysLeft + " يوم" : per.c.state === "late" ? "الراتب ما مسجّل" : "باقي " + D.cycle.days(per.c.days) }), D.eyeBtn("hero-eye")]),
        el("div", { class: "f-label", text: "المتبقي الفعلي" }), el("div", { class: "f-amt" }, [n1, el("small", { text: "د.ع" })]),
        el("div", { class: "hero-bar" }, [bar(m.spentRatio * 100, m.spentRatio >= 1), el("div", { class: "hero-bar-l" }, [el("span", { text: "صرفت " + pct(m.spentRatio * 100) + "% من المستلَم" }), D.mtext(function (f) { return f(m.totalOut) + " من " + f(m.received); }, "span", { class: "num" })])]),
        el("div", { class: "pills" }, [el("div", { class: "pill in" }, [D.icon("down", 16), el("span", null, [el("small", { text: "مستلَم" }), money(m.received)])]), el("div", { class: "pill out" }, [D.icon("up", 16), el("span", null, [el("small", { text: "خرج فعلياً" }), money(m.totalOut)])])])]));
      w.appendChild(D.cycle.card(d, r0[1], per, today));
      function tile(href, icon, color, title, amount, sub, tone, count) {
        return el("a", { class: "bt k-" + color, href: "#" + href }, [el("span", { class: "cbadge" }, [D.icon(icon, 18)]), el("span", { class: "bt-t", text: title }), count ? el("bdi", { dir: "ltr", class: "bt-n num", text: String(amount) }) : D.mnum(amount, "bt-n " + (tone || "")), typeof sub === "function" ? D.mtext(sub, "span", { class: "bt-s" }) : el("span", { class: "bt-s", text: sub })]);
      }
      var unpaidN = m.commitments.filter(function (i) { return i.status === "due"; }).length;
      w.appendChild(el("div", { class: "bgrid" }, [
        tile("/money/income", "wallet", "sage", "الدخل المستلَم", m.received, m.incomeExpected > 0 ? function (f) { return "متوقَّع " + f(m.incomeExpected) + " (غير محتسب)"; } : "فعلي فقط", "inc"),
        tile("/money/commitments", "house", "clay", pay ? "التزامات هالفترة" : "الالتزامات الشهرية", m.commitExpectedTotal, unpaidN ? function (f) { return unpaidN + " غير مدفوعة · " + f(m.commitUnpaid); } : "كلها مدفوعة أو ما في التزامات"),
        tile("/money/commitments?f=paid", "check", "sky", "المدفوع فعلياً", m.commitPaid, "من الالتزامات (بالمبلغ الفعلي)"),
        tile("/money/expenses", "cart", "orange", "المصروفات المتغيرة", m.variable, m.variableCount + (pay ? " عملية بهالفترة" : " عملية هذا الشهر"), "exp"),
        m.business ? tile("/work", "store", "teal", "مصاريف الشغل", m.business, "مفصولة عن الشخصية", "exp") : null,
        tile("/money/planned", "ticket", "lavender", "المصروفات المخطط لها", m.plannedDue, m.plannedPaid > 0 ? function (f) { return "مدفوع منها " + f(m.plannedPaid); } : "غير مخصومة قبل الدفع"),
        tile("/money/budgets", "target", "butter", "الميزانيات", d.budgets.filter(function (b) { return String(b.month).slice(0, 7) === ms.slice(0, 7); }).length, "قارن الصرف بحدّك", "", true)].filter(Boolean)));
      w.appendChild(el("section", { class: "blk soft-g" }, [
        el("div", { class: "two" }, [el("div", null, [el("span", { class: "label", text: "المتبقي الفعلي" }), money(m.actualRemaining, "big2")]), el("div", null, [el("span", { class: "label", text: "المتبقي المتوقع بعد الالتزامات" }), money(m.expectedRemaining, "big2 " + (m.expectedRemaining < 0 ? "exp" : ""))])]),
        D.mtext(function (f) { return "المتوقع = الفعلي − التزامات ما انسددت بعد. المخطط له (" + f(m.plannedDue) + ") يبقى منفصل لحد ما تدفعه."; }, "p", { class: "muted small" })]));
      (function () {
        var sh = D.fin.shares([{ key: "fixed", label: "التزامات مدفوعة", value: m.commitPaid }, { key: "var", label: "مصروفات متغيرة", value: m.variable }, { key: "biz", label: "مصاريف الشغل", value: m.business }, { key: "planned", label: "مخطط له مدفوع", value: m.plannedPaid }, { key: "debt", label: "تسديد ديون", value: m.debtPaid }]);
        if (!sh.items.length) return;
        var ns = "http://www.w3.org/2000/svg", R = 40, C = 2 * Math.PI * R, svg = document.createElementNS(ns, "svg"), acc = 0;
        svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("class", "dn-svg"); svg.setAttribute("aria-hidden", "true");
        var bg = document.createElementNS(ns, "circle"); bg.setAttribute("cx", "50"); bg.setAttribute("cy", "50"); bg.setAttribute("r", String(R)); bg.setAttribute("fill", "none"); bg.setAttribute("class", "dn-bg"); bg.setAttribute("stroke-width", "14"); svg.appendChild(bg);
        sh.items.forEach(function (it) {
          var len = C * it.pct / 100, c = document.createElementNS(ns, "circle");
          c.setAttribute("cx", "50"); c.setAttribute("cy", "50"); c.setAttribute("r", String(R)); c.setAttribute("fill", "none"); c.setAttribute("stroke-width", "14"); c.setAttribute("class", "dn-seg dn-" + it.key);
          c.setAttribute("stroke-dasharray", Math.max(0, len - (sh.items.length > 1 ? 1.2 : 0)).toFixed(2) + " " + C.toFixed(2)); c.setAttribute("stroke-dashoffset", String(-acc)); c.setAttribute("transform", "rotate(-90 50 50)");
          acc += len; svg.appendChild(c);
        });
        var legend = el("ul", { class: "dn-leg" }, sh.items.map(function (it) { return el("li", null, [el("i", { class: "dn-dot dn-d-" + it.key }), el("span", { class: "grow", text: it.label }), money(it.value), el("span", { class: "muted small", text: " " + it.pct + "%" })]); }));
        w.appendChild(el("section", { class: "blk dn", id: "spendDonut" }, [el("h2", { class: "h2", text: pay ? "توزيع المصروف من راتبك" : "توزيع المصروف هذا الشهر" }), el("div", { class: "dn-row" }, [el("div", { class: "dn-wrap" }, [svg, el("div", { class: "dn-c" }, [el("small", { text: "الإجمالي" }), money(sh.total)])]), legend])]));
      })();
      var ids = Object.keys(m.byCat).sort(function (x, y) { return m.byCat[y] - m.byCat[x]; });
      var blk = el("section", { class: "blk" }, [el("h2", { class: "h2", text: "وين تروح فلوسك" }), el("p", { class: "muted small", text: "المصروفات المتغيرة فقط" })]);
      if (!ids.length) blk.appendChild(el("div", { class: "empty", text: pay ? "لا مصروفات متغيرة بهالفترة بعد." : "لا مصروفات متغيرة هذا الشهر بعد." }));
      else {
        var shown = ids.slice(0, 6), rest = ids.slice(6), restSum = rest.reduce(function (s, id) { return s + m.byCat[id]; }, 0);
        var cells = shown.map(function (id) { return { id: id, n: d.catMap[id] || "بدون تصنيف", v: m.byCat[id] }; });
        if (rest.length) cells.push({ id: "", n: "تصنيفات أخرى", v: restSum, other: true });
        while (cells.length % 2) cells.push(null);
        blk.appendChild(el("div", { class: "spend-grid" }, cells.map(function (c) {
          if (!c) return el("div", { class: "spend sum" }, [el("span", { class: "label", text: "الإجمالي" }), money(m.variable, "big2")]);
          var p = m.variable ? Math.round(c.v / m.variable * 100) : 0;
          return el("a", { class: "spend k-" + D.catStyle(c.n).color, href: c.other ? "#/money/expenses" : "#/money/expenses?cat=" + encodeURIComponent(c.id) }, [el("div", { class: "spend-top" }, [D.catBadge(c.n, 18), el("span", { class: "pct num", text: p + "%" })]), el("span", { class: "spend-n", text: c.n }), money(c.v, "spend-v"), el("div", { class: "mini" }, [el("div", { style: "width:" + p + "%" })])]);
        })));
      }
      w.appendChild(blk);
      w.appendChild(el("div", { class: "stack" }, [el("a", { class: "btn primary", href: "#/scan", id: "moneyScan" }, [D.icon("camera", 18), document.createTextNode(" تصوير فاتورة")]), el("a", { class: "btn secondary", href: "#/goals", id: "moneyGoals" }, [D.icon("check", 18), document.createTextNode(" أهدافي (ادخار)")]), el("a", { class: "btn secondary", href: "#/calendar" }, [D.icon("calendar", 18), document.createTextNode(" التقويم (مصروف · مهام · دخل)")])]));
      return w;
    });
  };

  /* ================= COMMITMENTS ================= */
  D.commitmentsView = function (p, q) {
    var m = q.m || D.monthStart().slice(0, 7), ms = m + "-01", f = q.f || "all";
    return load().then(function (d) {
      var items = F.commitmentsMonth(d.commitments, d.commitmentPayments, ms), mm = F.month(d, ms), w = el("div", { class: "page-in" });
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "الالتزامات المتكررة" }), el("a", { class: "btn primary sm", href: "#/money/commitments/new" }, [D.icon("plus", 18), document.createTextNode(" التزام")])]));
      w.appendChild(monthNav(m, "/money/commitments"));
      w.appendChild(el("div", { class: "mstat" }, [
        el("div", null, [el("span", { class: "label", text: "المتوقع" }), money(mm.commitExpectedTotal, "big2")]), el("div", null, [el("span", { class: "label", text: "المدفوع فعلياً" }), money(mm.commitPaid, "inc")]),
        el("div", null, [el("span", { class: "label", text: "غير مدفوع" }), money(mm.commitUnpaid, mm.commitUnpaid ? "exp" : "")]), el("div", null, [el("span", { class: "label", text: "عدد الالتزامات" }), el("b", { class: "num", text: String(d.commitments.filter(function (c) { return c.is_active !== false; }).length) })])]));
      var chips = el("div", { class: "chips" }, [["all", "الكل"], ["due", "غير مدفوع"], ["paid", "مدفوع"]].map(function (x) { return el("button", { class: "chip" + (f === x[0] ? " on" : ""), type: "button", "aria-pressed": String(f === x[0]), text: x[1], onclick: function () { D.go("/money/commitments?m=" + m + "&f=" + x[0]); } }); }));
      w.appendChild(chips);
      var list = items.filter(function (i) { return f === "all" || i.status === f; });
      if (!d.commitments.length) { w.appendChild(el("div", { class: "empty" }, [el("p", { text: "ما ضفت أي التزام. ضيف الإيجار أو المولدة أو الإنترنت." }), el("a", { class: "btn primary sm", href: "#/money/commitments/new", text: "أضف أول التزام" })])); return w; }
      if (!list.length) w.appendChild(el("div", { class: "empty", text: "ما في عناصر بهذا الفلتر لهذا الشهر." }));
      var ul = el("ul", { class: "list cm-list" });
      list.forEach(function (i) {
        var c = i.commitment, st = i.status, late = st === "due" && i.due_date < D.now().ymd;
        ul.appendChild(el("li", { class: "row cm k-" + (KCOL[c.kind] || "slate") }, [
          el("span", { class: "cbadge" }, [D.icon(KICON[c.kind] || "list", 18)]),
          el("a", { class: "grow", href: "#/money/commitments/" + c.id }, [el("div", { class: "t", text: c.name }), el("div", { class: "m", text: D.shortDate(i.due_date) + " · " + (c.amount_type === "variable" ? "متغير" : "ثابت") + " · " + lbl(FREQ, c.frequency) })]),
          el("div", { class: "cm-r" }, [el("span", { class: "tag " + (st === "paid" ? "ok" : st === "skipped" ? "mute" : late ? "late" : "wait"), text: st === "paid" ? "مدفوع" : st === "skipped" ? "متخطّى" : late ? "متأخر" : "مستحق" }),
            money(st === "paid" ? i.actual : i.expected, "amt " + (st === "paid" ? "" : "muted")),
            st === "due" ? el("button", { class: "btn primary sm", type: "button", text: "تسديد", onclick: function () { payDialog(i); } }) : null])]));
      });
      w.appendChild(ul);
      return w;
    });
  };
  D.payCommitment = payDialog;
  function payDialog(i) {
    var c = i.commitment, form = el("div", { class: "stack" }), a = num("pa", "0", i.expected), dt = el("input", { type: "date", id: "pd", value: D.now().ymd, class: "num" }), note = el("input", { type: "text", id: "pn", placeholder: "ملاحظة (اختياري)" });
    [el("p", { class: "muted small", text: c.amount_type === "variable" ? "المبلغ متغير: اكتب المبلغ الفعلي اللي دفعته." : "المبلغ الفعلي ممكن يختلف عن المتوقع (" + D.fmt(i.expected) + ")." }), field("المبلغ الفعلي المدفوع", a, "pa"), field("تاريخ الدفع", dt, "pd"), field("ملاحظة", note, "pn")].forEach(function (n) { form.appendChild(n); });
    var dlg, stale = false, once = D.once();
    form.appendChild(el("div", { class: "row2" }, [el("button", { class: "btn primary", type: "button", text: "تأكيد الدفع", onclick: function () {
      if (badAmt(form, "pa")) return; var v = val("pa"); if (!v) return D.msg(form, "اكتب المبلغ الفعلي.", true);
      once.insert("commitment_payments", { commitment_id: c.id, due_date: i.due_date, status: "paid", actual_amount: v, paid_on: dt.value, note: note.value.trim() || null }).then(function () { stale = false; dlg.close(); D.toast("تم تسجيل الدفع ✓"); D.render(); }).catch(function (e) { stale = stale || D.saveStale(e); err(form, e); });
    } }), el("button", { class: "btn quiet", type: "button", text: "تخطّي هذا الشهر", onclick: function () {
      once.insert("commitment_payments", { commitment_id: c.id, due_date: i.due_date, status: "skipped" }).then(function () { stale = false; dlg.close(); D.render(); }).catch(function (e) { stale = stale || D.saveStale(e); err(form, e); });
    } })]));
    dlg = dialog(c.name, form); dlg.addEventListener("close", function () { if (stale) D.render(); }); setTimeout(function () { var x = document.getElementById("pa"); if (x) x.focus(); }, 40);
  }
  D.newCommitmentView = function (p, q) { return D.kidsList().then(function (kids) {
    var own = q.own === "1" && !!q.kid, kid = own || kids.some(function (k) { return k.id === q.kid; }) ? q.kid : "";      // own: «دراستي»
    var w = el("div", { class: "page-in" }), form = el("form", { class: "stack card-f", novalidate: "novalidate" });
    var kind = sel("c_kind", KINDS, q.kind || "rent"), name = el("input", { id: "c_name", type: "text", placeholder: "مثال: إيجار البيت", value: q.name || "" }), amt = num("c_amt", "0"), at = sel("c_at", [["fixed", "ثابت"], ["variable", "متغير (مثل المولدة)"]], "fixed"), fr = sel("c_fr", FREQ, "monthly");
    var dd = el("input", { id: "c_dd", type: "text", inputmode: "numeric", class: "num", placeholder: "مثال: 1" }), iv = el("input", { id: "c_iv", type: "text", inputmode: "numeric", class: "num", placeholder: "كل كم يوم" }), s = el("input", { id: "c_s", type: "date" }), e = el("input", { id: "c_e", type: "date" });
    var ivw = field("كل كم يوم", iv, "c_iv"); ivw.hidden = true; fr.addEventListener("change", function () { ivw.hidden = fr.value !== "custom"; });
    kind.addEventListener("change", function () { if (!name.value) name.value = lbl(KINDS, kind.value); if (kind.value === "generator") at.value = "variable"; });
    [field("النوع", kind, "c_kind"), field("الاسم", name, "c_name"), field("المبلغ المتوقع (د.ع)", amt, "c_amt"), field("نوع المبلغ", at, "c_at"), field("التكرار", fr, "c_fr"), ivw, field("يوم الاستحقاق من الشهر", dd, "c_dd"), el("div", { class: "row2" }, [field("تاريخ البداية (اختياري)", s, "c_s"), field("تاريخ النهاية (اختياري)", e, "c_e")])].forEach(function (n) { form.appendChild(n); });
    if (kids.length && !own) form.appendChild(D.kidPicker(kids, kid, function (v) { kid = v; }));
    var save = el("button", { class: "btn primary block", type: "submit", text: "حفظ الالتزام" }); form.appendChild(save);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); if (!name.value.trim()) return D.msg(form, "اكتب اسم الالتزام.", true);
      if (badAmt(form, "c_amt")) return;
      var day = +digits(dd.value); if (fr.value !== "weekly" && fr.value !== "custom" && (day < 1 || day > 31)) return D.msg(form, "يوم الاستحقاق من 1 إلى 31.", true);
      if (fr.value === "custom" && !+iv.value) return D.msg(form, "اكتب كل كم يوم يتكرر.", true);
      if (fr.value === "weekly" && !s.value) return D.msg(form, "الأسبوعي يحتاج تاريخ بداية حتى نعرف اليوم.", true);
      save.disabled = true;
      D.db.insert("commitments", D.withKid({ name: name.value.trim(), kind: kind.value, expected_amount: val("c_amt"), amount_type: at.value, frequency: fr.value, interval_days: fr.value === "custom" ? +iv.value : null, due_day: day || null, start_date: s.value || null, end_date: e.value || null }, kid)).then(function (r) { D.toast("انضاف الالتزام ✓"); D.go(own ? "/study" : q.kid ? "/family/member/" + q.kid : "/money/commitments"); }).catch(function (x) { save.disabled = false; err(form, x); });
    });
    w.appendChild(el("h1", { text: "التزام جديد" })); w.appendChild(el("p", { class: "muted", text: "الالتزام ما ينخصم من رصيدك لحد ما تسجّل دفعه." })); w.appendChild(form); return w;
  }); };
  D.commitmentView = function (p) {
    return Promise.all([load(), D.kidsList()]).then(function (rr) { var d = rr[0], kids = rr[1];
      var c = d.commitments.filter(function (x) { return x.id === p.id; })[0], w = el("div", { class: "page-in" });
      if (!c) return el("div", { class: "empty", text: "الالتزام غير موجود." });
      var hist = F.history(d.commitmentPayments, c.id);
      w.appendChild(el("h1", { text: c.name }));
      w.appendChild(el("div", { class: "mstat" }, [el("div", null, [el("span", { class: "label", text: "المبلغ المتوقع" }), money(c.expected_amount, "big2")]), el("div", null, [el("span", { class: "label", text: "التكرار" }), el("b", { text: lbl(FREQ, c.frequency) + (c.due_day ? " · يوم " + c.due_day : "") })]), el("div", null, [el("span", { class: "label", text: "نوع المبلغ" }), el("b", { text: c.amount_type === "variable" ? "متغير" : "ثابت" })]), el("div", null, [el("span", { class: "label", text: "الحالة" }), el("b", { text: c.is_active === false ? "متوقف" : "فعّال" })])]));
      var a = num("e_amt", "0", c.expected_amount), dd = el("input", { id: "e_dd", type: "text", inputmode: "numeric", class: "num", value: c.due_day || "" }), act = sel("e_act", [["1", "فعّال"], ["0", "متوقف"]], c.is_active === false ? "0" : "1"), form = el("div", { class: "stack" });
      var kid = kids.some(function (k) { return k.id === c.member_id; }) ? c.member_id : "", kid0 = kid;
      [field("المبلغ المتوقع", a, "e_amt"), field("يوم الاستحقاق", dd, "e_dd"), field("الحالة", act, "e_act"), kids.length ? D.kidPicker(kids, kid, function (v) { kid = v; }) : el("span", { hidden: true }), el("div", { class: "row2" }, [el("button", { class: "btn primary", type: "button", text: "حفظ التعديل", onclick: function () { if (badAmt(form, "e_amt")) return; D.db.update("commitments", c.id, D.withKid({ expected_amount: val("e_amt"), due_day: +digits(dd.value) || null, is_active: act.value === "1" }, kid, kid !== kid0)).then(function () { D.toast("انحفظ ✓"); D.render(); }).catch(function (e) { err(form, e); }); } }), el("button", { class: "btn danger", type: "button", text: "حذف الالتزام", onclick: function () { if (!W.confirm("تحذف هذا الالتزام؟ سجل المدفوعات ينحفظ.")) return; D.db.remove("commitments", c.id).then(function () { D.toast("انحذف"); D.go("/money/commitments"); }); } })])].forEach(function (n) { form.appendChild(n); });
      w.appendChild(el("section", { class: "blk" }, [el("h2", { class: "h2", text: "تعديل" }), form]));
      var b = el("section", { class: "blk" }, [el("h2", { class: "h2", text: "سجل المدفوعات" })]);
      if (!hist.length) b.appendChild(el("div", { class: "empty", text: "ما في مدفوعات مسجّلة بعد." }));
      else b.appendChild(D.table(["تاريخ الدفع", "الاستحقاق", "المبلغ الفعلي", "المتوقع", "ملاحظة"], hist.map(function (x) { return { cells: [D.shortDate(x.paid_on), D.shortDate(x.due_date), money(x.actual_amount, "exp"), money(c.expected_amount), x.note || "—"] }; })));
      w.appendChild(b); return w;
    });
  };

  /* ================= PLANNED EXPENSES ================= */
  D.plannedView = function (p, q) {
    var f = q.f || "planned";
    return load().then(function (d) {
      var w = el("div", { class: "page-in" }), ms = D.monthStart(), mm = F.month(d, ms), tot = F.sum(d.planned.filter(function (x) { return x.status === "planned"; }), function (x) { return x.target_amount; });
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "المصروفات المخطط لها" }), el("button", { class: "btn primary sm", type: "button", onclick: function () { plannedForm(); } }, [D.icon("plus", 18), document.createTextNode(" مخطّط")])]));
      w.appendChild(el("p", { class: "muted", text: "مصروفات متوقعة بس مو شهرية. ما تنخصم من رصيدك الفعلي إلا إذا سجّلت دفعها." }));
      w.appendChild(el("div", { class: "mstat" }, [el("div", null, [el("span", { class: "label", text: "مجموع المخطط" }), money(tot, "big2")]), el("div", null, [el("span", { class: "label", text: "مستحق هذا الشهر" }), money(mm.plannedDue)]), el("div", null, [el("span", { class: "label", text: "مدفوع هذا الشهر" }), money(mm.plannedPaid, "exp")]), el("div", null, [el("span", { class: "label", text: "عددها" }), el("b", { class: "num", text: String(d.planned.filter(function (x) { return x.status === "planned"; }).length) })])]));
      w.appendChild(el("div", { class: "chips" }, [["planned", "مخطّطة"], ["paid", "مدفوعة"], ["cancelled", "ملغاة"]].map(function (x) { return el("button", { class: "chip" + (f === x[0] ? " on" : ""), type: "button", "aria-pressed": String(f === x[0]), text: x[1], onclick: function () { D.go("/money/planned?f=" + x[0]); } }); })));
      var list = d.planned.filter(function (x) { return x.status === f; }).sort(function (a, b) { return String(a.expected_date || "9") < String(b.expected_date || "9") ? -1 : 1; });
      if (!list.length) w.appendChild(el("div", { class: "empty" }, [el("p", { text: f === "planned" ? "ما في مصروفات مخطط لها. ضيف صيانة السيارة أو سفرة أو جهاز." : "لا شي هنا." })]));
      var ul = el("ul", { class: "list cm-list" });
      list.forEach(function (x) {
        ul.appendChild(el("li", { class: "row cm k-lavender" }, [el("span", { class: "cbadge" }, [D.icon("ticket", 18)]), el("div", { class: "grow" }, [el("div", { class: "t", text: x.name }), D.mtext(function (f) { return lbl(PKINDS, x.kind) + (x.expected_date ? " · " + D.shortDate(x.expected_date) : "") + (x.budget_amount ? " · ميزانية " + f(x.budget_amount) : ""); }, "div", { class: "m" })]),
          el("div", { class: "cm-r" }, [money(x.status === "paid" ? x.paid_amount : x.target_amount, "amt"),
            x.status === "planned" ? el("button", { class: "btn primary sm", type: "button", text: "تم الدفع", onclick: function () { paidPlanned(x); } }) : null,
            x.status === "planned" ? el("button", { class: "icbtn", type: "button", "aria-label": "إلغاء", onclick: function () { D.db.update("planned_expenses", x.id, { status: "cancelled" }).then(function () { D.render(); }); } }, [D.icon("close", 16)]) : null,
            el("button", { class: "icbtn", type: "button", "aria-label": "حذف", onclick: function () { if (W.confirm("تحذف هذا المخطط؟")) D.db.remove("planned_expenses", x.id).then(function () { D.render(); }); } }, [D.icon("trash", 16)])])]));
      });
      w.appendChild(ul); return w;
    });
  };
  D.plannedForm = plannedForm;
  function plannedForm(pre) { pre = pre || {}; D.kidsList().then(function (kids) {
    var kid = pre.member || "";
    var form = el("div", { class: "stack" }), name = el("input", { id: "p_n", type: "text", placeholder: pre.ph || "مثال: صيانة السيارة", value: pre.name || "" }), kind = sel("p_k", PKINDS, pre.kind || "car"), amt = num("p_a", "0"), bud = num("p_b", "0"), dt = el("input", { id: "p_d", type: "date" }), dlg;
    [field("الاسم", name, "p_n"), field("النوع", kind, "p_k"), field("المبلغ المستهدف", amt, "p_a"), field("ميزانية (اختياري)", bud, "p_b"), field("الموعد المتوقع", dt, "p_d"), kids.length && !pre.own ? D.kidPicker(kids, kid, function (v) { kid = v; }) : el("span", { hidden: true }), el("button", { class: "btn primary block", type: "button", text: "حفظ", onclick: function () {
      if (!name.value.trim()) return D.msg(form, "اكتب الاسم.", true); if (badAmt(form, "p_a", "p_b")) return; if (!val("p_a")) return D.msg(form, "اكتب المبلغ المستهدف.", true);
      D.db.insert("planned_expenses", D.withKid({ name: name.value.trim(), kind: kind.value, target_amount: val("p_a"), budget_amount: val("p_b") || null, expected_date: dt.value || null }, kid)).then(function () { dlg.close(); D.toast("انضاف ✓"); D.render(); }).catch(function (e) { err(form, e); });
    } })].forEach(function (n) { form.appendChild(n); });
    dlg = dialog(pre.title || "مصروف مخطط جديد", form);
  }); }
  D.payPlanned = paidPlanned;
  function paidPlanned(x) {
    var form = el("div", { class: "stack" }), a = num("pp_a", "0", x.target_amount), dt = el("input", { id: "pp_d", type: "date", value: D.now().ymd }), dlg;
    [field("المبلغ الفعلي المدفوع", a, "pp_a"), field("تاريخ الدفع", dt, "pp_d"), el("button", { class: "btn primary block", type: "button", text: "تأكيد الدفع", onclick: function () {
      if (badAmt(form, "pp_a")) return; if (!val("pp_a")) return D.msg(form, "اكتب المبلغ.", true);
      D.db.update("planned_expenses", x.id, { status: "paid", paid_amount: val("pp_a"), paid_on: dt.value }).then(function () { dlg.close(); D.toast("تم تسجيل الدفع ✓"); D.render(); }).catch(function (e) { err(form, e); });
    } })].forEach(function (n) { form.appendChild(n); });
    dlg = dialog(x.name, form);
  }

  /* ================= BUDGETS ================= */
  D.budgetsView = function (p, q) {
    var m = q.m || D.monthStart().slice(0, 7), ms = m + "-01";
    return load().then(function (d) {
      var mm = F.month(d, ms), st = F.budgetStatus(d.budgets, mm.byCat, mm.variable, ms), w = el("div", { class: "page-in" });
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "الميزانيات" }), el("button", { class: "btn primary sm", type: "button", onclick: function () { budgetForm(d, ms); } }, [D.icon("plus", 18), document.createTextNode(" ميزانية")])]));
      w.appendChild(el("p", { class: "muted", text: "الميزانية حدّ تحدده، مو مصروف. نقارنها بالمصروفات المتغيرة الفعلية." }));
      w.appendChild(monthNav(m, "/money/budgets"));
      if (!st.length) w.appendChild(el("div", { class: "empty" }, [el("p", { text: "ما حددت ميزانية لهذا الشهر." }), el("button", { class: "btn primary sm", type: "button", text: "حدد ميزانية", onclick: function () { budgetForm(d, ms); } })]));
      st.sort(function (a, b) { return (a.budget.category_id ? 1 : 0) - (b.budget.category_id ? 1 : 0); }).forEach(function (s) {
        var n = s.budget.category_id ? (d.catMap[s.budget.category_id] || "تصنيف") : "الميزانية الشهرية العامة", col = s.budget.category_id ? D.catStyle(n).color : "sage";
        w.appendChild(el("section", { class: "blk bgt k-" + col }, [el("div", { class: "bgt-h" }, [s.budget.category_id ? D.catBadge(n, 18) : el("span", { class: "cbadge" }, [D.icon("target", 18)]), el("b", { class: "grow", text: n }), el("span", { class: "tag " + (s.over ? "late" : s.pct >= 80 ? "wait" : "ok"), text: s.over ? "تجاوزت" : s.pct + "%" }),
          el("button", { class: "icbtn", type: "button", "aria-label": "حذف الميزانية", onclick: function () { D.db.remove("budgets", s.budget.id).then(function () { D.render(); }); } }, [D.icon("trash", 16)])]),
          bar(s.pct, s.over), el("div", { class: "bgt-f" }, [el("span", null, [document.createTextNode("صرفت "), money(s.spent)]), el("span", null, [document.createTextNode(s.over ? "تجاوز بـ " : "متبقي "), money(Math.abs(s.left), s.over ? "exp" : "inc")]), el("span", null, [document.createTextNode("الحد "), money(s.limit)])])]));
      });
      return w;
    });
  };
  function budgetForm(d, ms) {
    var form = el("div", { class: "stack" }), cat = el("select", { id: "b_c" }, [el("option", { value: "", text: "ميزانية شهرية عامة" })].concat(d.cats.map(function (c) { return el("option", { value: c.id, text: c.name }); }))), a = num("b_a", "0"), dlg;
    [field("لأي شي؟", cat, "b_c"), field("الحد الأعلى (د.ع)", a, "b_a"), el("button", { class: "btn primary block", type: "button", text: "حفظ الميزانية", onclick: function () {
      if (badAmt(form, "b_a")) return; var lim = val("b_a"); if (!lim) return D.msg(form, "اكتب الحد.", true);
      var ex = d.budgets.filter(function (b) { return String(b.month).slice(0, 7) === ms.slice(0, 7) && (b.category_id || "") === cat.value; })[0];
      (ex ? D.db.update("budgets", ex.id, { limit_amount: lim }) : D.db.insert("budgets", { month: ms, category_id: cat.value || null, limit_amount: lim })).then(function () { dlg.close(); D.toast("انحفظت ✓"); D.render(); }).catch(function (e) { err(form, e); });
    } })].forEach(function (n) { form.appendChild(n); });
    dlg = dialog("ميزانية", form);
  }
})(window);
