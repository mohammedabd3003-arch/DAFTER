(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var KINDS = [["gov_salary", "راتب حكومي"], ["private_salary", "راتب قطاع خاص"], ["clinic", "عيادة"], ["freelance", "عمل حر"], ["business", "مشروع تجاري"], ["daily", "دخل يومي"], ["weekly", "دخل أسبوعي"], ["monthly", "دخل شهري"], ["seasonal", "دخل موسمي"], ["irregular", "دخل غير منتظم"], ["family_support", "دعم عائلي"], ["other", "أخرى"]];
  var FREQ = [["monthly", "شهري"], ["weekly", "أسبوعي"], ["daily", "يومي"], ["seasonal", "موسمي"], ["irregular", "غير منتظم"], ["once", "مرة وحدة"]];
  function field(label, node, id) { return el("div", null, [el("label", { for: id, text: label }), node]); }
  function sel(id, opts, val) { var s = el("select", { id: id }, opts.map(function (o) { return el("option", { value: o[0], text: o[1] }); })); if (val !== undefined) s.value = val; return s; }
  function catMap() { return D.db.categories().then(function (c) { var m = {}; c.forEach(function (x) { m[x.id] = x.name; }); return { list: c, map: m }; }); }
  function lbl(arr, v) { for (var i = 0; i < arr.length; i++) if (arr[i][0] === v) return arr[i][1]; return v; }

  D.moneyView = function () {
    var ms = D.monthStart();
    return Promise.all([D.db.all("expenses", { gte: ["spent_on", ms] }), D.db.all("income_transactions"), catMap()]).then(function (r) {
      var c = D.calc(r[0], r[1], ms), cm = r[2].map, w = el("div", { class: "page-in" });
      w.appendChild(el("h1", { text: "ماليتي" })); w.appendChild(el("p", { class: "muted", text: "الشهر الحالي. الحساب يعتمد على الدخل المستلَم فعلياً فقط." }));
      var num = el("bdi", { dir: "ltr", class: "num" }); D.countUp(num, c.left);
      var face = el("section", { class: "face" }, [el("span", { class: "ribbon", "aria-hidden": "true" }), el("div", { class: "f-top" }, [el("span", { class: "f-label", text: "المتبقي من المستلَم" })]), el("div", { class: "f-amt" }, [num, el("small", { text: "د.ع" })]),
        el("div", { class: "pills" }, [el("div", { class: "pill in" }, [D.icon("down", 16), el("span", null, [el("small", { text: "مستلَم" }), el("bdi", { dir: "ltr", class: "num", text: D.fmt(c.received) })])]), el("div", { class: "pill out" }, [D.icon("up", 16), el("span", null, [el("small", { text: "مصروف" }), el("bdi", { dir: "ltr", class: "num", text: D.fmt(c.spent) })])]),
          c.pending > 0 ? el("div", { class: "pill due" }, [D.icon("clock", 16), el("span", null, [el("small", { text: "متوقَّع (غير محتسب)" }), el("bdi", { dir: "ltr", class: "num", text: D.fmt(c.pending) })])]) : null])]);
      w.appendChild(el("div", { class: "ledger" }, [el("div", { class: "sheet s3", "aria-hidden": "true" }), el("div", { class: "sheet s2", "aria-hidden": "true" }), face]));
      var ids = Object.keys(c.byCat).sort(function (x, y) { return c.byCat[y] - c.byCat[x]; });
      var blk = el("section", { class: "blk" }, [el("h2", { class: "h2", text: "المصروف حسب التصنيف" })]);
      if (!ids.length) blk.appendChild(el("div", { class: "empty", text: "لا مصروفات هذا الشهر بعد." }));
      else {
        blk.appendChild(el("div", { class: "donut-row" }, [D.donut(ids.map(function (id) { return { v: c.byCat[id], c: D.catColorVar(cm[id] || "بدون تصنيف") }; }), "توزيع المصروف"), el("div", { class: "grow" }, ids.slice(0, 5).map(function (id) {
          var n = cm[id] || "بدون تصنيف", pc = Math.round(c.byCat[id] / c.spent * 100);
          return el("a", { class: "lg", href: "#/money/expenses?cat=" + encodeURIComponent(id), style: "--k:" + D.catColorVar(n) }, [el("i", { "aria-hidden": "true" }), el("span", { class: "grow", text: n }), el("bdi", { dir: "ltr", class: "amt num", text: pc + "%" })]);
        }))]));
        var wk = []; for (var i = 6; i >= 0; i--) { var dd = D.addDays(D.now().ymd, -i), v = 0; r[0].forEach(function (x) { if (x.spent_on === dd) v += +x.amount; }); wk.push(v); }
        blk.appendChild(el("div", { class: "muted small", style: "margin-top:16px", text: "المصروف آخر ٧ أيام" })); blk.appendChild(D.bars(wk));
      }
      w.appendChild(blk);
      w.appendChild(el("div", { class: "stack" }, [el("a", { class: "btn secondary", href: "#/calendar" }, [D.icon("calendar", 18), document.createTextNode(" التقويم (مصروف · مهام · دخل)")]), el("a", { class: "btn secondary", href: "#/money/expenses" }, [D.icon("list", 18), document.createTextNode(" جدول المصروفات")]), el("a", { class: "btn secondary", href: "#/money/income" }, [D.icon("wallet", 18), document.createTextNode(" مصادر الدخل")])]));
      w.appendChild(el("p", { class: "muted small", text: "الميزانيات والديون والادخار تأتي بمرحلة لاحقة." }));
      return w;
    });
  };

  var PAGE = 15;
  D.expensesView = function (p, q) {
    return Promise.all([D.db.all("expenses"), catMap(), D.kidsList()]).then(function (r) {
      var hasBiz = r[0].some(function (x) { return x.is_business; }), biz = hasBiz && (q.b === "work" || q.b === "me") ? q.b : "", kid = q.kid || "", kidOf = {}; r[2].forEach(function (k) { kidOf[k.id] = k; }); if (!kidOf[kid]) kid = "";
      var cm = r[1].map, term = (q.s || "").trim(), cat = q.cat || "", sort = q.o || "date", pg = Math.max(1, +q.p || 1);
      var rows = r[0].filter(function (x) { return (!cat || (x.category_id || "") === cat) && (!kid || x.member_id === kid) && (!biz || !!x.is_business === (biz === "work")) && (!term || ((x.description || "") + " " + (cm[x.category_id] || "")).indexOf(term) >= 0); });
      rows.sort(function (a, b) { return sort === "amount" ? b.amount - a.amount : (String(b.spent_on) + b.created_at < String(a.spent_on) + a.created_at ? -1 : 1); });
      var total = rows.reduce(function (s, x) { return s + +x.amount; }, 0), pages = Math.max(1, Math.ceil(rows.length / PAGE)); if (pg > pages) pg = pages;
      function go(over) { var o = Object.assign({ s: term, cat: cat, kid: kid, b: biz, o: sort, p: 1 }, over), u = []; for (var k in o) if (o[k]) u.push(k + "=" + encodeURIComponent(o[k])); D.go("/money/expenses" + (u.length ? "?" + u.join("&") : "")); }
      var w = el("div", { class: "page-in" }); w.appendChild(el("h1", { text: "المصروفات" }));
      var si = el("input", { type: "search", value: term, placeholder: "ابحث بالوصف أو التصنيف", "aria-label": "بحث" }); si.addEventListener("keydown", function (e) { if (e.key === "Enter") go({ s: si.value }); });
      var cs = sel("fc", [["", "كل التصنيفات"]].concat(r[1].list.map(function (c) { return [c.id, c.name]; })), cat); cs.setAttribute("aria-label", "تصفية بالتصنيف"); cs.addEventListener("change", function () { go({ cat: cs.value }); });
      var so = sel("fo", [["date", "الأحدث"], ["amount", "الأعلى مبلغاً"]], sort); so.setAttribute("aria-label", "ترتيب"); so.addEventListener("change", function () { go({ o: so.value }); });
      w.appendChild(el("div", { class: "filters" }, [si, cs, so]));
      if (hasBiz) w.appendChild(el("div", { class: "chips", id: "bizFilter" }, [["", "الكل"], ["me", "شخصية"], ["work", "للشغل"]].map(function (x) { return el("button", { class: "chip" + (biz === x[0] ? " on" : ""), type: "button", "aria-pressed": String(biz === x[0]), "data-b": x[0] || "all", text: x[1], onclick: function () { go({ b: x[0] }); } }); })));
      if (r[2].length) w.appendChild(el("div", { class: "chips scroll-x kid-f", id: "kidFilter" }, [el("button", { class: "chip" + (kid ? "" : " on"), type: "button", "aria-pressed": String(!kid), text: "الكل", onclick: function () { go({ kid: "" }); } })].concat(r[2].map(function (k) { return el("button", { class: "chip" + (kid === k.id ? " on" : ""), type: "button", "aria-pressed": String(kid === k.id), onclick: function () { go({ kid: k.id }); } }, [D.kidDot(k, r[2]), document.createTextNode(k.name)]); }))));
      w.appendChild(el("p", { class: "muted small" }, [document.createTextNode(rows.length + " عملية · المجموع "), D.mnum(total), document.createTextNode(" د.ع")]));
      if (!rows.length) { w.appendChild(el("div", { class: "empty" }, [el("p", { text: r[0].length ? "ما في نتائج. جرّب تغيّر البحث." : "ما سجّلت مصروفات بعد. اضغط ＋ وسجّل أول مصروف." })])); return w; }
      w.appendChild(D.table(["التاريخ", "الوصف", "التصنيف", "المبلغ"], rows.slice((pg - 1) * PAGE, pg * PAGE).map(function (x) {
        var n = cm[x.category_id] || "بدون تصنيف";
        return { href: "/money/expenses/" + x.id, cells: [D.shortDate(x.spent_on), kidOf[x.member_id] ? el("span", { class: "catcell" }, [document.createTextNode(x.description || "—"), D.kidDot(kidOf[x.member_id], r[2], true)]) : x.is_business && !biz ? el("span", { class: "catcell" }, [document.createTextNode(x.description || "—"), el("span", { class: "tag", text: "شغل" })]) : x.description || "—", el("span", { class: "catcell" }, [D.catBadge(n, 16), document.createTextNode(n)]), D.usd.cell(x, -x.amount, "amt exp")] };
      })));
      if (pages > 1) w.appendChild(el("div", { class: "pager" }, [el("button", { class: "btn secondary sm", type: "button", disabled: pg <= 1, text: "السابق", onclick: function () { go({ p: pg - 1 }); } }), el("span", { class: "muted small", text: "صفحة " + pg + " من " + pages }), el("button", { class: "btn secondary sm", type: "button", disabled: pg >= pages, text: "التالي", onclick: function () { go({ p: pg + 1 }); } })]));
      return w;
    });
  };

  D.expenseView = function (p) {
    return Promise.all([D.db.get("expenses", p.id), catMap(), D.kidsList(), D.bizReady()]).then(function (r) {
      var x = r[0]; if (!x) return el("div", { class: "empty" }, [el("p", { text: "العملية غير موجودة." }), el("a", { class: "btn secondary sm", href: "#/money/expenses", text: "رجوع" })]);
      var amt = D.amount.field(el("input", { id: "xa", type: "text", inputmode: "numeric", autocomplete: "off", class: "num", value: D.fmt(x.amount) })), amtBox = D.usd.attach(amt, { row: x }), desc = el("input", { id: "xd", type: "text", value: x.description || "" });
      var cat = sel("xc", [["", "— بدون تصنيف —"]].concat(r[1].list.map(function (c) { return [c.id, c.name]; })), x.category_id || ""), date = el("input", { id: "xt", type: "date", class: "num", value: x.spent_on }), kid = r[2].some(function (k) { return k.id === x.member_id; }) ? x.member_id : "", kid0 = kid, biz = !!x.is_business, biz0 = biz, kidBox = r[2].length ? D.kidPicker(r[2], kid, function (v) { kid = v; }) : el("span", { hidden: true }); if (r[2].length) kidBox.hidden = biz;
      var form = el("form", { class: "stack", onsubmit: function (e) {
        e.preventDefault(); var n = amt.num(); if (!(n > 0)) return D.msg(form, amt.bad() || "اكتب مبلغاً صحيحاً.", true);
        D.db.update("expenses", x.id, Object.assign(D.withBiz(D.withKid({ amount: n, description: desc.value.trim() || null, category_id: cat.value || null, spent_on: date.value }, biz ? "" : kid, (biz ? "" : kid) !== kid0), biz, biz !== biz0), amt.usdRow(x))).then(function () { D.toast("انحفظت التعديلات"); D.back("/money/expenses"); }).catch(function (e2) { D.msg(form, "ما انحفظت: " + e2.message, true); });
      } }, [field("المبلغ", amtBox, "xa"), field("الوصف", desc, "xd"), field("التصنيف", cat, "xc"), field("التاريخ", date, "xt"), r[3] || biz ? D.bizPicker(biz, function (v) { biz = v; if (r[2].length) kidBox.hidden = v; }) : el("span", { hidden: true }), kidBox, el("button", { class: "btn primary", type: "submit", text: "حفظ" }),
        el("button", { class: "btn danger", type: "button", text: "حذف العملية", onclick: function () { if (!W.confirm("تحذف هذه العملية؟")) return; D.db.remove("expenses", x.id).then(function () { D.toast("انحذفت"); D.back("/money/expenses"); }).catch(function (e2) { D.msg(form, e2.message, true); }); } })]);
      return el("div", { class: "page-in" }, [el("h1", { text: "تفاصيل المصروف" }), form, D.receiptSection ? D.receiptSection(x) : null].filter(Boolean));
    });
  };

  D.incomeView = function () {
    return Promise.all([D.db.all("income_sources"), D.db.all("income_transactions")]).then(function (r) {
      var sm = {}; r[0].forEach(function (s) { sm[s.id] = s.name; });
      var w = el("div", { class: "page-in" }); w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "الدخل" }), el("a", { class: "btn primary sm", href: "#/money/income/receive", text: "＋ تسجيل استلام" })]));
      w.appendChild(el("section", { class: "card" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "مصادر الدخل" }), el("a", { class: "more", href: "#/money/income/new", text: "مصدر جديد ‹" })])].concat(r[0].length ? [D.table(["المصدر", "النوع", "التكرار", "المتوقَّع"], r[0].map(function (s) { return { cells: [s.name, lbl(KINDS, s.kind), lbl(FREQ, s.frequency) + (s.pay_day ? " (يوم " + s.pay_day + ")" : ""), s.expected_amount ? D.mnum(s.expected_amount) : "—"] }; }))] : [el("div", { class: "empty", text: "ما أضفت مصدر دخل بعد." })])));
      var rec = r[1].filter(function (x) { return x.status === "received"; }).sort(function (a, b) { return String(b.received_date) < String(a.received_date) ? -1 : 1; });
      w.appendChild(el("section", { class: "card" }, [el("h2", { class: "h2", text: "المستلَم" })].concat(rec.length ? [D.table(["التاريخ", "المصدر", "ملاحظة", "المبلغ"], rec.slice(0, 20).map(function (x) { return { cells: [D.shortDate(x.received_date), sm[x.source_id] || "—", x.note || "", D.usd.cell(x, x.amount, "amt inc", { sign: true })] }; }))] : [el("div", { class: "empty", text: "ما سجّلت أي استلام بعد." })])));
      return w;
    });
  };

  D.newSourceView = function () {
    var name = el("input", { id: "sn", type: "text", placeholder: "مثال: راتب الدائرة" }), kind = sel("sk", KINDS, "gov_salary"), fr = sel("sf", FREQ, "monthly");
    var amt = D.amount.field(el("input", { id: "sa", type: "text", class: "num", inputmode: "numeric", autocomplete: "off" })), pd = el("input", { id: "sp", type: "number", min: "1", max: "31", class: "num" });
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!name.value.trim()) return D.msg(form, "اكتب اسم المصدر.", true); if (amt.bad()) return D.msg(form, amt.bad(), true);
      D.db.insert("income_sources", { name: name.value.trim(), kind: kind.value, frequency: fr.value, expected_amount: amt.num() || null, pay_day: pd.value ? +pd.value : null }).then(function () { D.toast("انضاف المصدر"); D.back("/money/income"); }).catch(function (x) { D.msg(form, "ما انحفظ: " + x.message, true); });
    } }, [field("الاسم", name, "sn"), el("div", { class: "row2" }, [field("النوع", kind, "sk"), field("التكرار", fr, "sf")]), el("div", { class: "row2" }, [field("المبلغ المتوقَّع (اختياري)", amt, "sa"), field("يوم الاستلام بالشهر (اختياري)", pd, "sp")]), el("button", { class: "btn primary", type: "submit", text: "حفظ المصدر" })]);
    return el("div", { class: "page-in" }, [el("h1", { text: "مصدر دخل جديد" }), form]);
  };

  D.receiveView = function () {
    return D.db.all("income_sources").then(function (src) {
      var s = sel("rs", [["", "— بدون مصدر —"]].concat(src.map(function (x) { return [x.id, x.name]; })), ""), amt = D.amount.field(el("input", { id: "ra", type: "text", class: "num", inputmode: "numeric", autocomplete: "off" })), date = el("input", { id: "rd", type: "date", class: "num", value: D.now().ymd }), amtBox = D.usd.attach(amt, { date: function () { return date.value; } }), note = el("input", { id: "rn", type: "text" });
      s.addEventListener("change", function () { var x = src.filter(function (y) { return y.id === s.value; })[0]; if (x && x.expected_amount && !amt.value && !amt.isUsd()) amt.value = D.fmt(x.expected_amount); });
      date.addEventListener("change", function () { amt.usdPaint(); });
      var once = D.once(), form = el("form", { class: "stack", onsubmit: function (e) {
        e.preventDefault(); var n = amt.num(); if (!(n > 0)) return D.msg(form, amt.bad() || "اكتب مبلغاً صحيحاً.", true); if (!date.value) return D.msg(form, "اختر تاريخ الاستلام.", true);
        once.insert("income_transactions", Object.assign({ source_id: s.value || null, amount: n, status: "received", received_date: date.value, note: note.value.trim() || null }, amt.usdRow())).then(function () { D.toast("تم تسجيل الاستلام ✓"); D.back("/money/income"); }).catch(function (x) { D.msg(form, D.saveErr(x), true); });
      } }, [field("المصدر", s, "rs"), field("المبلغ المستلَم", amtBox, "ra"), field("تاريخ الاستلام", date, "rd"), field("ملاحظة", note, "rn"), el("button", { class: "btn primary", type: "submit", text: "تسجيل الاستلام" })]);
      return el("div", { class: "page-in" }, [el("h1", { text: "تسجيل دخل مستلَم" }), el("p", { class: "muted small", text: "فقط ما استلمته فعلاً يُحتسب من رصيدك." }), form]);
    });
  };
})(window);
