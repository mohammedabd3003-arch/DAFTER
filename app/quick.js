(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var PRIMARY = ["المواد الغذائية", "المطاعم", "التسوق", "المواصلات", "البنزين", "مصروف البيت", "العلاج والأدوية", "الشاي والقهوة", "الضيافة", "الدراسة والجامعة", "الترفيه", "مصاريف أخرى"];
  var PAY = [["cash", "نقد"], ["card", "بطاقة"], ["transfer", "تحويل"], ["wallet", "محفظة"]];
  var REASONS = { no_amount: "ما لقيت مبلغ واضح.", amount_unit_ambiguous: "المبلغ غير واضح الوحدة، اختر الصحيح.", category_unknown: "ما عرفت التصنيف، اختره بنفسك.", date_missing: "ما لقيت تاريخ، تأكد منه.", intent_unclear: "ما فهمت إذا هذا صرف لو دخل." };

  D.quick = function (opts) {
    opts = (opts && !opts.type) ? opts : {};
    var tab = opts.tab || "expense", dlg = el("dialog", { class: "sheet", "aria-label": "إضافة سريعة" }), body = el("div", { class: "qs" });
    dlg.appendChild(body); document.body.appendChild(dlg); dlg.addEventListener("close", function () { dlg.remove(); if (stale) D.render(); });
    function close() { dlg.close(); }
    var state = { cat: "", pay: "", date: opts.date || D.now().ymd, kid: opts.member || "", biz: !!opts.business }, SRC = [], KIDS = [], BIZ = false, stale = false, once = D.once();      // one id for the whole sheet, also after changing the tab
    var NET = true, OB = D.outbox, item = opts.waiting || null;      // item: a waiting expense being changed
    if (item) { var ir = item.row; opts = Object.assign({}, opts, { amount: ir.usd_amount ? 0 : ir.amount, note: ir.description || "" }); state.cat = ir.category_id || ""; state.pay = ir.payment_method || ""; state.date = ir.spent_on; state.biz = !!ir.is_business; state.kid = ir.member_id || ""; }
    /* without net the form opens with the categories kept on this phone, for an expense only */
    function kept() { return OB.meta().then(function (m) { NET = false; tab = "expense"; if (m.usd) D.usd.known(); return [m.cats, [], [], m.biz]; }); }
    function load() { return Promise.all([D.db.categories(), D.db.all("income_sources"), D.kidsList ? D.kidsList() : [], D.bizReady ? D.bizReady() : false]); }
    var need = !(OB && OB.on()) ? load() : D.offlineMode || navigator.onLine === false ? kept() : OB.limit(load(), 6000).catch(function (x) { if (!D.unsure(x)) throw x; return kept(); });
    need.then(function (r) { SRC = r[1]; KIDS = r[2]; BIZ = r[3] || !!(item && item.row.is_business); if (!BIZ) state.biz = false; if (opts.catName) { var oc = r[0].filter(function (c) { return String(c.name).indexOf(opts.catName) >= 0; })[0]; if (oc) state.cat = oc.id; } draw(r[0], r[1]); }).catch(function (x) { body.appendChild(D.errBox(x)); });

    var COMMIT = ["الإيجار", "المولد", "الإنترنت", "الهاتف", "الأقساط", "الديون", "التزامات العائلة", "الكهرباء", "الماء"];
    function draw(cats, sources) {
      cats = cats.filter(function (c) { return !COMMIT.some(function (k) { return String(c.name).indexOf(k) !== -1; }); });
      body.textContent = "";
      body.appendChild(el("div", { class: "qs-h" }, [el("h2", { class: "h2", text: item ? "تعديل مصروف ينتظر" : "إضافة سريعة" }), !NET || item ? null : el("a", { class: "btn quiet sm", href: "#/scan", id: "qsScan", onclick: close }, [D.icon("camera", 16), " تصوير فاتورة"]), el("button", { class: "back", type: "button", "aria-label": "إغلاق", onclick: close }, [D.icon("close", 18)])]));
      var tabs = el("div", { class: "tabs", role: "tablist" });
      [["expense", "مصروف"], ["income", "دخل"], ["task", "مهمة"]].forEach(function (x) { tabs.appendChild(el("button", { class: "btn quiet sm", type: "button", role: "tab", "aria-selected": String(tab === x[0]), text: x[1], onclick: function () { tab = x[0]; draw(cats, sources); } })); });
      if (NET && !item) body.appendChild(tabs); else if (!NET && !item) body.appendChild(el("p", { class: "muted small ob-only", text: "ما كو نت. سجّل المصروف هسه وينرسل من يرجع النت. الدخل والمهام يحتاجن نت." }));
      var host = el("div", { class: "stack" }); body.appendChild(host);
      if (tab === "expense") expense(host, cats); else if (tab === "income") income(host, sources); else task(host);
    }

    function amountBox(initial) {
      var inp = el("input", { class: "amt-in num", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "0", "aria-label": "المبلغ بالدينار العراقي", value: initial ? D.fmt(initial) : "" });
      D.amount.field(inp);
      var unit = el("span", { class: "cur", text: "د.ع" }), box = el("div", { class: "amtbox" }, [inp, unit]), usdBox = D.usd.attach(inp, { unit: unit, date: function () { return state.date; } });
      box.get = function () { return inp.num(); }; box.bad = function () { return inp.bad(); }; box.set = function (n) { inp.setIqd(n); }; box.usdBox = usdBox; box.input = inp;
      return box;
    }
    function repaintUsd() { body.querySelectorAll(".amt-in").forEach(function (i) { i.usdPaint(); }); }
    function dateRow() {
      var di = el("input", { type: "date", class: "num", value: state.date, "aria-label": "التاريخ" });
      var chips = el("div", { class: "chips" });
      function paint() { chips.textContent = ""; [["اليوم", D.now().ymd], ["أمس", D.addDays(D.now().ymd, -1)]].forEach(function (x) { chips.appendChild(el("button", { class: "chip" + (state.date === x[1] ? " on" : ""), type: "button", "aria-pressed": String(state.date === x[1]), text: x[0], onclick: function () { state.date = x[1]; di.value = x[1]; paint(); repaintUsd(); } })); }); }
      di.addEventListener("change", function () { state.date = di.value; paint(); repaintUsd(); }); paint();
      return el("div", null, [el("label", { text: "التاريخ" }), chips, el("div", { style: "margin-top:8px" }, [di])]);
    }
    function success(text, amt, go) {
      body.textContent = "";
      body.appendChild(el("div", { class: "ok" }, [el("div", { class: "ok-mark" }, [D.icon("check", 34)]), el("h2", { class: "h2", text: text }), amt ? el("bdi", { dir: "ltr", class: "amt num", text: D.fmt(amt) + " د.ع" }) : null]));
      setTimeout(function () { try { dlg.close(); } catch (e) {} if (go) D.go(go); else D.render(); }, D.reduceMotion() ? 200 : 1000);
    }

    /* kept on this phone only: never the words «saved» */
    function waits(amt) {
      body.textContent = "";
      body.appendChild(el("div", { class: "ok", id: "qsWait" }, [el("div", { class: "ok-mark ob-mark" }, [D.icon("clock", 34)]), el("h2", { class: "h2", text: "بانتظار الإرسال" }), el("bdi", { dir: "ltr", class: "amt num", text: D.fmt(amt) + " د.ع" }), el("p", { class: "muted small", text: "محفوظ على هالجهاز بس. ينرسل من يرجع النت والتطبيق مفتوح." })]));
      setTimeout(function () { try { dlg.close(); } catch (e) {} }, 2200);      // the page behind stays as it was: without net it could not be loaded again
    }
    /* the sheet is longer than the screen: bring the message into view */
    function failed(host, x) { stale = stale || D.saveStale(x); D.msg(host, D.saveErr(x), true); var m = host.querySelector(".msg.err"); if (m) m.scrollIntoView({ block: "nearest" }); }
    function expense(host, cats) {
      var amt = amountBox(opts.amount), note = el("input", { type: "text", placeholder: "مثال: أجرة سيارة", "aria-label": "ملاحظة", value: opts.note || "" }), time = el("input", { type: "time", class: "num", "aria-label": "الوقت", value: item && item.row.spent_time || null });
      var smart = el("input", { type: "text", placeholder: "أو اكتب بلهجتك: صرفت 15 ألف غداء", autocomplete: "off", "aria-label": "إدخال سريع بالنص" });
      var more = false, grid = el("div", { class: "catgrid", role: "radiogroup", "aria-label": "التصنيف" });
      var byName = {}; cats.forEach(function (c) { byName[c.name] = c; });
      var main = PRIMARY.map(function (n) { return byName[n]; }).filter(Boolean), rest = cats.filter(function (c) { return main.indexOf(c) < 0; });
      function paintGrid() {
        grid.textContent = "";
        (more ? main.concat(rest) : main).forEach(function (c) {
          grid.appendChild(el("button", { class: "catbtn k-" + D.catStyle(c.name).color + (state.cat === c.id ? " on" : ""), type: "button", role: "radio", "aria-checked": String(state.cat === c.id), onclick: function () { state.cat = state.cat === c.id ? "" : c.id; paintGrid(); } }, [D.catBadge(c.name, 22), el("span", { text: c.name })]));
        });
        if (rest.length) grid.appendChild(el("button", { class: "catbtn more", type: "button", onclick: function () { more = !more; paintGrid(); } }, [D.icon("more", 22), el("span", { text: more ? "أقل" : "المزيد" })]));
      }
      paintGrid();
      var pays = el("div", { class: "chips" });
      function paintPay() { pays.textContent = ""; PAY.forEach(function (x) { pays.appendChild(el("button", { class: "chip" + (state.pay === x[0] ? " on" : ""), type: "button", "aria-pressed": String(state.pay === x[0]), text: x[1], onclick: function () { state.pay = state.pay === x[0] ? "" : x[0]; paintPay(); } })); }); } paintPay();
      var hint = el("div");
      var sf = el("form", { class: "smart", onsubmit: function (e) {
        e.preventDefault(); if (!smart.value.trim()) return;
        var p = D.usd.parseEntry(smart.value.trim(), D.now().ymd); hint.textContent = "";
        if (p.intent === "income" && (!NET || item)) return D.msg(hint, item ? "هذا مصروف. الدخل يتسجّل وحده." : "الدخل يحتاج نت. سجّله من يرجع.", true);
        if (p.intent === "income") { tab = "income"; if (p.date) state.date = p.date; opts.usd = p.isUsd ? { v: p.usd, msg: p.usdMsg } : null; opts.amount = p.amount ? D.amount.compound(W.DafterParse.normalize(smart.value), p.amount) : p.amount; return draw(cats, SRC); }
        if (p.intent === "saving_goal" || p.intent === "appointment") return D.msg(hint, "هذا النوع يُدعم بمرحلة لاحقة.", true);
        if (p.amount) p.amount = D.amount.compound(W.DafterParse.normalize(smart.value), p.amount);
        if (p.alternatives && p.amount < 1000) { var ch = [p.amount * 1000, p.amount]; p.amount = null; amt.input.value = ""; p.unitQ = ch; p.reasons = []; }
        if (p.isUsd) { amt.input.setUsd(p.usd); if (p.usdMsg) p.reasons = ["usd"]; } else if (p.amount) amt.set(p.amount); if (p.description) note.value = p.description; if (p.date) { state.date = p.date; }
        var c = p.category && byName[p.category]; if (c) state.cat = c.id; paintGrid();
        var rs = (p.reasons || []).map(function (x) { return x === "usd" ? p.usdMsg : REASONS[x]; }).filter(Boolean); if (p.unitQ) hint.replaceChildren(D.unitChoice(p.unitQ, function (v) { amt.set(v); })); else if (rs.length) D.msg(hint, rs.join(" "), false); else D.msg(hint, "");
        draw2();
      } }, [smart, el("button", { class: "btn secondary sm", type: "submit", text: "فهِّم" })]);
      var dr = dateRow(); function draw2() { var n = dateRow(); dr.replaceWith(n); dr = n; }
      var save = el("button", { class: "btn primary block", type: "button", text: item ? "حفظ التعديل" : "حفظ المصروف", onclick: function () {
        var n = amt.get(); if (!(n > 0)) { amt.input.focus(); return D.msg(host, amt.bad() || "اكتب المبلغ أولاً.", true); } if (!state.date) return D.msg(host, "اختر التاريخ.", true);
        save.disabled = true;
        var row = Object.assign(D.withBiz(D.withKid({ amount: n, category_id: state.cat || null, description: note.value.trim() || null, spent_on: state.date, spent_time: time.value || null, payment_method: state.pay || null }, state.biz ? "" : state.kid), state.biz), amt.input.usdRow()), cn = (cats.filter(function (c) { return c.id === state.cat; })[0] || {}).name || "";
        if (item) return OB.edit(item.id, row, cn || (state.cat === item.row.category_id ? item.cat : "")).then(function () { dlg.close(); }).catch(function (x) { save.disabled = false; D.msg(host, x.message, true); });
        once.expense(row, cn)
          .then(function (r) { if (r.queued) return waits(n); success(state.biz ? "تم حفظ مصروف الشغل" : "تم حفظ المصروف", n); }).catch(function (x) { save.disabled = false; failed(host, x); });
      } });
      var kidBox = KIDS.length ? D.kidPicker(KIDS, state.kid, function (v) { state.kid = v; }) : null; if (kidBox) kidBox.hidden = state.biz;      // a work cost is never a child's cost
      [sf, hint, el("div", { class: "amt-wrap" }, [el("label", { text: "المبلغ" }), amt, amt.usdBox]), BIZ && !opts.member ? D.bizPicker(state.biz, function (v) { state.biz = v; if (kidBox) kidBox.hidden = v; }) : null, el("div", null, [el("label", { text: "التصنيف" }), grid, D.offlineMode ? null : el("a", { class: "small hint-l", href: "#/money/commitments", onclick: function () { dlg.close(); }, text: "الإيجار والمولدة والأقساط تسجّلها من «الالتزامات»" })]), dr, el("div", { class: "row2" }, [el("div", null, [el("label", { text: "الوقت (اختياري)" }), time]), el("div", null, [el("label", { text: "ملاحظة (اختياري)" }), note])]), el("div", null, [el("label", { text: "طريقة الدفع (اختياري)" }), pays]), kidBox, save].filter(Boolean).forEach(function (n) { host.appendChild(n); });
      if (item && item.row.usd_amount) amt.input.setUsd(item.row.usd_amount, item.row.usd_rate);
      setTimeout(function () { amt.input.focus(); }, 40);
    }
    function income(host, sources) {
      sources = sources || [];
      var amt = amountBox(opts.amount), note = el("input", { type: "text", placeholder: D.words(sources).example });
      var src = el("select", { "aria-label": "المصدر" }, [el("option", { value: "", text: "— بدون مصدر —" })].concat(sources.map(function (x) { return el("option", { value: x.id, text: x.name }); })));
      src.addEventListener("change", function () { var x = sources.filter(function (y) { return y.id === src.value; })[0]; if (x && x.expected_amount && !amt.get() && !amt.input.isUsd()) amt.set(+x.expected_amount); });
      var save = el("button", { class: "btn primary block", type: "button", text: "حفظ الدخل", onclick: function () {
        var n = amt.get(); if (!(n > 0)) { amt.input.focus(); return D.msg(host, amt.bad() || "اكتب المبلغ أولاً.", true); }
        save.disabled = true;
        once.insert("income_transactions", Object.assign({ source_id: src.value || null, amount: n, status: "received", received_date: state.date, note: note.value.trim() || null }, amt.input.usdRow()))
          .then(function () { success("تم حفظ الدخل", n); }).catch(function (x) { save.disabled = false; failed(host, x); });
      } });
      [el("p", { class: "muted small", text: "سجّل فقط ما استلمته فعلاً." }), el("div", null, [el("label", { text: "المبلغ المستلَم" }), amt, amt.usdBox]), el("div", null, [el("label", { text: "المصدر" }), src]), dateRow(), el("div", null, [el("label", { text: "ملاحظة (اختياري)" }), note]), save].forEach(function (n) { host.appendChild(n); });
      if (opts.usd) { amt.input.setUsd(opts.usd.v); if (opts.usd.msg) D.msg(host, opts.usd.msg, true); opts.usd = null; }
      setTimeout(function () { amt.input.focus(); }, 40);
    }
    function task(host) {
      var t = el("input", { type: "text", placeholder: "شنو المهمة؟", "aria-label": "عنوان المهمة" });
      var kind = D.taskGroupPicker("personal");
      var save = el("button", { class: "btn primary block", type: "button", text: "حفظ المهمة", onclick: function () {
        if (!t.value.trim()) return D.msg(host, "اكتب عنوان المهمة.", true); save.disabled = true;
        D.db.insert("tasks", { title: t.value.trim(), category: kind.value, scheduled_date: state.date || null }).then(function () { success("تم حفظ مهمة جديدة", null, D.taskListFor(state.date)); }).catch(function (x) { save.disabled = false; D.msg(host, "ما انحفظت: " + x.message, true); });
      } });
      [el("div", null, [el("label", { text: "العنوان" }), t]), el("div", null, [el("label", { text: "نوع المهمة" }), kind]), dateRow(), save].forEach(function (n) { host.appendChild(n); });
      setTimeout(function () { t.focus(); }, 40);
    }
    dlg.showModal();
  };
  D.shell.quick = D.quick;
})(window);
