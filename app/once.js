/* نرتّبها: one press of «حفظ» = one record, even when the answer is lost on the way.
   A form makes one D.once() and saves through it. Every retry carries the same client_id, so the database refuses a second copy.
   - Repeated by the database: find the row by client_id. Found = it was saved the first time. Not found = a different rule was broken, and that stays an error.
     (commitment_payments reports its "one per due date" rule before client_id, so the constraint name alone is not enough.)
   - The form was changed after a try with no answer, and the first try turns out to be saved: ask. Nothing is replaced or dropped silently.
   - After a success the next save gets a new id: two equal expenses on purpose stay two. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var KIND = { expenses: "مصروف", income_transactions: "دخل", commitment_payments: "دفعة التزام", debts: "دين", debt_payments: "تسديد دين", planned_expenses: "مخطط", tasks: "مهمة" };
  function empty(v) { return v === null || v === undefined || v === "" || v === false; }
  function flat(v) { return v && typeof v === "object" ? Array.isArray(v) ? v.map(flat) : Object.keys(v).sort().filter(function (k) { return !empty(v[k]); }).map(function (k) { return [k, flat(v[k])]; }) : v; }
  /* the database gives "33690.00" and "08:00:00" for 33690 and "08:00" */
  function equal(a, b) {
    if (empty(a) || empty(b)) return empty(a) && empty(b);
    if (typeof a === "object" || typeof b === "object") return JSON.stringify(flat(a)) === JSON.stringify(flat(b));
    if (/^\d\d:\d\d/.test(a) && /^\d\d:\d\d/.test(b)) return String(a).slice(0, 5) === String(b).slice(0, 5);
    return String(a) === String(b) || (!isNaN(a) && !isNaN(b) && +a === +b);
  }
  function repeated(x) { return x && (x.code === "23505" || /duplicate key|unique constraint/i.test(x.message || "")); }
  function unsure(x) { return !!x && (x.status === 0 || x.status === 408 || x.status >= 500 || (!x.status && /failed to fetch|network ?error|network request failed|load failed|timeout|aborted/i.test(x.message || ""))); }

  /* the sentence under a form. «ما انحفظ» only when the server really said no */
  D.saveErr = function (x, what) {
    if (x && x.kept) return x.message;
    if (unsure(x)) return "ما وصلنا رد، وما نعرف انحفظ لو لا. اضغط حفظ مرة ثانية من نفس المكان، وما راح يتكرر.";
    return repeated(x) ? D.friendly(x, what || "ما انحفظ") : (what || "ما انحفظ") + ": " + (x && x.message || x);
  };

  /* the list behind a form may be missing a row that was saved without an answer: redraw it when the form closes */
  D.saveStale = function (x) { return !!x && (!!x.kept || unsure(x)); };

  D.repeated = repeated; D.unsure = unsure;
  D.sameRow = function (row, old) { return Object.keys(row).every(function (k) { return equal(row[k], old[k]); }); };

  function line(t, r) {
    var a = r.amount || r.actual_amount || r.principal || r.target_amount, on = r.spent_on || r.received_date || r.paid_on || r.opened_on || r.expected_date || r.scheduled_date, note = r.description || r.title || (t === "debts" ? "" : r.name) || r.note;
    return [r.status === "skipped" ? "تخطّي هذا الشهر" : KIND[t] || "سجل", a ? "\u2066" + D.fmt(a) + "\u2069 د.ع" : "", note, on ? D.shortDate(String(on).slice(0, 10)) : ""].filter(Boolean).join(" · ");
  }
  function ask(t0, old, t, row) {
    return new Promise(function (res) {
      var pick = "", dlg, only = t0 === "commitment_payments" && t === t0;      // one payment per due date: a second one is not possible
      function b(id, cls, text) { return el("button", { class: "btn " + cls + " block", type: "button", "data-once": id, text: text, onclick: function () { pick = id; dlg.close(); } }); }
      dlg = D.ui.sheet("المحاولة الأولى انحفظت", [
        el("p", { class: "muted small", text: "الرد تأخر بس السجل وصل. إنت غيّرت المكتوب بعدها، فشنو نسوي؟" }),
        el("dl", { class: "once-l" }, [el("dt", { text: "المحفوظ" }), el("dd", { text: line(t0, old) }), el("dt", { text: "المكتوب هسه" }), el("dd", { text: line(t, row) })]),
        b("replace", "primary", "عدّل المحفوظ للمكتوب هسه"), only ? null : b("second", "secondary", "سجّل المكتوب كعملية ثانية"), b("back", "quiet", "خلّي المحفوظ مثل ما هو")
      ].filter(Boolean));
      dlg.addEventListener("close", function () { res(pick || "back"); });
    });
  }

  D.onceAsk = ask;

  D.once = function () {
    var p = null, busy = null, busyAs = "";      // p: a try that has not been confirmed { t, id, sent: [row] }
    function fresh(t) { return { t: t, id: D.uuid(), sent: [] }; }
    /* fields sent by an earlier try and not by this one must be emptied, not left behind */
    function full(row) { var o = {}; p.sent.forEach(function (s) { Object.keys(s).forEach(function (k) { if (!(k in row)) o[k] = k === "is_business" ? false : null; }); }); return Object.assign(o, row); }
    function send(t, row) {
      var at = p; function done(r) { if (p === at) p = null; return r; }      // a very late answer must not close a newer try
      p.sent.push(row);
      return D.db.insert(t, Object.assign({}, row, { client_id: p.id })).then(done, function (x) {
        if (!repeated(x)) throw x;
        return D.db.byClient(t, p.id).then(function (old) {
          if (!old) throw x;
          if (old.deleted_at) { p = fresh(t); return send(t, row); }
          var now = full(row); if (Object.keys(now).every(function (k) { return equal(now[k], old[k]); })) return done(old);
          return settle(t, old, t, row, function () { return D.db.update(t, old.id, now).then(done); });
        });
      });
    }
    function settle(t0, old, t, row, replace) {
      return ask(t0, old, t, row).then(function (a) {
        if (a === "replace") return replace();
        if (a === "second") { p = fresh(t); return send(t, row); }
        var e = new Error("بقى المحفوظ مثل ما هو، والمكتوب هسه ما انحفظ."); e.kept = true; throw e;
      });
    }
    function go(t, row) {
      if (!p) p = fresh(t);
      if (p.t === t) return send(t, row);
      /* expense tried without an answer, then saved as income from the same sheet */
      return D.db.byClient(p.t, p.id).then(function (old) {
        var t0 = p.t; if (!old || old.deleted_at) { p = fresh(t); return send(t, row); }
        return settle(t0, old, t, row, function () { return D.db.remove(t0, old.id).then(function () { p = fresh(t); return send(t, row); }); });
      });
    }
    /* a new expense: saved on the server as usual. Without an answer it waits on this phone under the same id (app/outbox.js) and the caller gets { queued: true }, never «saved» */
    function expense(row, cat) {
      var O = D.outbox, me = this, on = O && O.on();
      function wait(id, tried, edited) { return O.add({ id: id, row: row, cat: cat, tried: tried, edited: edited }).then(function () { p = null; busy = null; return { queued: true }; }); }
      if (on && !p && (D.offlineMode || W.navigator.onLine === false)) return wait(D.uuid(), false, false);
      var run = me.insert("expenses", row), at = p; if (!on) return run;
      return O.limit(run).catch(function (x) {
        if (!unsure(x) || !at || at !== p || at.t !== "expenses") throw x;
        return wait(at.id, true, at.sent.some(function (s) { return JSON.stringify(s) !== JSON.stringify(row); })).catch(function () { throw x; });      // the phone refused to keep it: say the truth, the form stays open
      });
    }
    return { expense: expense, insert: function (t, row) {
      var as = t + JSON.stringify(row), me = this;
      if (busy) return as === busyAs ? busy : busy.then(function () { return me.insert(t, row); }, function () { return me.insert(t, row); });      // a double press is one save
      busyAs = as; var run = go(t, row); busy = run; function free() { if (busy === run) busy = null; } run.then(free, free); return run;
    } };
  };
})(window);
