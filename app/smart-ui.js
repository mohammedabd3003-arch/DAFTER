(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, S = D.smart;
  var COMMIT = ["الإيجار", "المولد", "الإنترنت", "الهاتف", "الأقساط", "الديون", "التزامات العائلة", "الكهرباء", "الماء"];
  D.isCommitCat = function (name) { return COMMIT.some(function (k) { return String(name).indexOf(k) !== -1; }); };

  /* toast with an Undo button (soft-deletes what was just saved) */
  D.toastUndo = function (text, undo) {
    var t = el("div", { class: "toast with-act", role: "status" }, [el("span", { text: text })]);
    var b = el("button", { type: "button", class: "toast-act", text: "تراجع", onclick: function () { b.disabled = true; undo().then(function () { t.remove(); D.toast("تم التراجع"); D.render(); }).catch(function (e) { D.toast("ما كدرت أتراجع: " + e.message, true); }); } });
    t.appendChild(b); document.body.appendChild(t); setTimeout(function () { t.classList.add("out"); setTimeout(function () { t.remove(); }, 300); }, 6000);
  };

  /* category picks remembered on this device per account ("حلاقة" -> the category you chose last time) */
  function memKey() { return "dafter-catmem-" + ((D.user && D.user.id) || "local"); }
  D.catMemory = function () { try { return JSON.parse(localStorage.getItem(memKey()) || "{}") || {}; } catch (e) { return {}; } };
  D.rememberCat = function (text, catId) {
    if (!catId) return; var m = D.catMemory(), ks = S.memKeys(text); if (!ks.length) return;
    ks.forEach(function (k) { delete m[k]; m[k] = catId; });
    var all = Object.keys(m); all.slice(0, Math.max(0, all.length - 300)).forEach(function (k) { delete m[k]; });
    try { localStorage.setItem(memKey(), JSON.stringify(m)); } catch (e) {}
  };
  D.forgetCatMemory = function () { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("dafter-catmem-") === 0) localStorage.removeItem(k); }); } catch (e) {} };

  /* "حلاقة 5": 5,000 or 5 dinars? one tap, nothing is guessed */
  D.unitChoice = function (choices, onPick) {
    var row = el("div", { class: "chips", role: "radiogroup", "aria-label": "المبلغ" });
    choices.forEach(function (v) {
      row.appendChild(el("button", { class: "chip", type: "button", role: "radio", "aria-checked": "false", text: D.fmt(v) + " د.ع", onclick: function () {
        [].forEach.call(row.children, function (x) { x.classList.remove("on"); x.setAttribute("aria-checked", "false"); });
        this.classList.add("on"); this.setAttribute("aria-checked", "true"); onPick(v);
      } }));
    });
    return el("div", { class: "unit-q" }, [el("label", { text: "تقصد " + D.fmt(choices[0]) + " لو " + D.fmt(choices[1]) + " دينار؟" }), row]);
  };

  D.smartCtx = function () {
    return Promise.all([D.db.categories(), D.db.all("commitments"), D.db.all("commitment_payments"), D.usd.rate()]).then(function (r) { return { usdRate: r[3] && !r[3].old ? r[3].rate : null, today: D.now().ymd, categories: r[0], commitments: r[1], commitmentPayments: r[2], catMemory: D.catMemory() }; });
  };

  /* write a confirmed draft. Resolves { table, row, label } so callers can undo. */
  D.smartSave = function (dr, once) {
    var f = dr.fields, ins, usd = f.usd_amount ? { usd_amount: f.usd_amount, usd_rate: f.usd_rate } : {};
    if (usd.usd_amount && !dr.usdOk) usd = {};      // before 0020: the right dinars, without the two columns
    if (dr.kind === "expense") ins = ["expenses", Object.assign({ amount: f.amount, category_id: f.categoryId || null, description: f.description || null, spent_on: f.date }, usd)];
    else if (dr.kind === "income") ins = ["income_transactions", Object.assign({ amount: f.amount, status: "received", received_date: f.date, note: f.description || null }, usd)];
    else if (dr.kind === "commitment_payment") ins = ["commitment_payments", { commitment_id: f.commitmentId, due_date: f.dueDate, status: "paid", actual_amount: f.amount, paid_on: f.paidOn }];
    else if (dr.kind === "planned") ins = ["planned_expenses", { name: f.name, kind: f.planKind, target_amount: f.amount, expected_date: f.date || null }];
    else if (dr.kind === "task") ins = ["tasks", { title: f.title, scheduled_date: f.date, scheduled_time: f.time || null }];
    else return Promise.reject(new Error("هذا النوع ما ينحفظ من هنا."));
    if (ins[0] === "expenses") return (once || D.once()).expense(ins[1], f.category || "").then(function (row) { return { table: ins[0], row: row, queued: !!row.queued }; });
    return (once || D.once()).insert(ins[0], ins[1]).then(function (row) { return { table: ins[0], row: row }; });
  };
  var DONE = { expense: "انحفظ المصروف", income: "انحفظ الدخل", commitment_payment: "انسجلت الدفعة", planned: "انضاف للمخطط", task: "انضافت المهمة" };

  /* instant confirmation card. Asks only for what is missing. onDone() runs after a successful save. */
  D.smartCard = function (dr, ctx, onDone, onCancel) {
    var once = D.once(), card = el("section", { class: "scard", "aria-live": "polite" }), cats = ctx.categories.filter(function (c) { return !D.isCommitCat(c.name); });
    function head() { return el("div", { class: "scard-h" }, [el("span", { class: "tag ok", text: ({ expense: "مصروف", income: "دخل", commitment_payment: "دفعة التزام", planned: "مخطط", task: "مهمة" })[dr.kind] || "؟" }), el("b", { class: "grow", text: dr.summary })]); }
    function draw() {
      card.textContent = "";
      if (dr.kind === "unsupported" || dr.kind === "unknown" || dr.kind === "commitment_missing") {
        card.appendChild(el("div", { class: "scard-h" }, [el("b", { class: "grow", text: dr.kind === "commitment_missing" ? "التزام غير موجود" : "ما فهمت الجملة" })]));
        (dr.warn.length ? dr.warn : ["جرّب: «بنزين 25 الف» أو «دفعت المولدة 40 الف»."]).forEach(function (w) { card.appendChild(el("p", { class: "muted small", text: w })); });
        card.appendChild(el("div", { class: "row2" }, [dr.kind === "commitment_missing" ? el("a", { class: "btn primary sm", href: "#/money/commitments/new", text: "أضف الالتزام" }) : null, el("button", { class: "btn quiet sm", type: "button", text: "إغلاق", onclick: function () { onCancel && onCancel(); } })]));
        return;
      }
      card.appendChild(head());
      dr.warn.forEach(function (w) { card.appendChild(el("p", { class: "muted small", text: w })); });
      var f = dr.fields, host = el("div", { class: "stack" }), askedCat = dr.needs.indexOf("category") >= 0, unitQ = dr.needs.indexOf("amount_unit") >= 0;
      if (unitQ) { f.amount = null; host.appendChild(D.unitChoice(f.amountChoices, function (v) { f.amount = v; var b = card.querySelector(".scard-h b"); if (b) b.textContent = dr.summary.replace(/[\d,]+ لو [\d,]+ د\.ع؟/, D.fmt(v) + " د.ع"); })); }
      if (dr.usd) {
        var ua = D.amount.field(el("input", { type: "text", class: "num", autocomplete: "off", "aria-label": "المبلغ" })), ub = D.usd.attach(ua, { date: function () { return f.date || f.paidOn; } }); ua.setUsd(dr.usd.usd, dr.usd.rate); host.appendChild(el("div", null, [el("label", { text: "المبلغ" }), ub])); host.__amount = ua;
      }
      if (dr.needs.indexOf("amount") >= 0) {
        var a = el("input", { type: "text", inputmode: "numeric", class: "num", placeholder: "شكد المبلغ؟", "aria-label": "المبلغ" }); D.amount.field(a);
        a.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); apply(); } });
        host.appendChild(el("div", null, [el("label", { text: "شكد المبلغ؟" }), a]));
        host.__amount = a;
      }
      if (dr.needs.indexOf("category") >= 0) {
        var chips = el("div", { class: "chips scroll-x", role: "radiogroup", "aria-label": "التصنيف" });
        cats.forEach(function (c) { chips.appendChild(el("button", { class: "chip", type: "button", role: "radio", "aria-checked": "false", text: c.name, onclick: function () { f.categoryId = c.id; f.categoryName = c.name; [].forEach.call(chips.children, function (x) { x.classList.remove("on"); x.setAttribute("aria-checked", "false"); }); this.classList.add("on"); this.setAttribute("aria-checked", "true"); } })); });
        host.appendChild(el("div", null, [el("label", { text: "شنو التصنيف؟" }), chips, el("p", { class: "muted small", text: "تكدر تحفظه بدون تصنيف إذا ما تريد." })]));
      }
      function apply() {
        if (host.__amount) { var v = host.__amount.num(); if (!(v > 0)) { host.__amount.focus(); return D.msg(host, host.__amount.bad() || "اكتب المبلغ.", true); } f.amount = v; if (dr.usd) { var ur = host.__amount.usdRow(); delete f.usd_amount; delete f.usd_rate; dr.usdOk = !!ur.usd_amount; Object.assign(f, ur); } }
        if (unitQ && !(f.amount > 0)) return D.msg(host, "اختار المبلغ: " + D.fmt(f.amountChoices[0]) + " لو " + D.fmt(f.amountChoices[1]) + " دينار؟", true);
        if (dr.needs.indexOf("occurrence") >= 0 || dr.needs.indexOf("text") >= 0) return;
        save.disabled = true;
        D.smartSave(dr, once).then(function (r) {
          if (dr.kind === "expense" && askedCat && f.categoryId) D.rememberCat(dr.raw, f.categoryId);
          if (r.queued) D.toast("بانتظار الإرسال: " + D.fmt(f.amount) + " د.ع"); else D.toastUndo(DONE[dr.kind] + (f.amount ? " · " + D.fmt(f.amount) + " د.ع" : ""), function () { return D.db.remove(r.table, r.row.id); });
          onDone && onDone(r);
        }).catch(function (e) { save.disabled = false; D.msg(host, D.saveErr(e), true); });
      }
      var blocked = dr.needs.indexOf("occurrence") >= 0;
      var save = el("button", { class: "btn primary", type: "button", text: dr.needs.length && !blocked ? "حفظ" : "تأكيد وحفظ", disabled: blocked ? "disabled" : null, onclick: apply });
      card.appendChild(host); card.appendChild(el("div", { class: "row2" }, [save, el("button", { class: "btn quiet", type: "button", text: "إلغاء", onclick: function () { onCancel && onCancel(); } })]));
      setTimeout(function () { var first = (dr.usd && dr.usd.rate ? null : host.__amount) || save; first.focus && first.focus({ preventScroll: true }); }, 30);
    }
    draw(); return card;
  };
})(window);
