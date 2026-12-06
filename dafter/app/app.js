(function () {
  "use strict";
  var CFG = window.DAFTER_CONFIG || {};
  var LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  var $ = function (id) { return document.getElementById(id); };
  var root = $("app");
  var sb = null, user = null;
  var cats = [];            // {id,name}
  var mem = { expenses: [], income: [] }; // preview mode only
  var REASONS = {
    no_amount: "ما لقيت مبلغ واضح.",
    amount_unit_ambiguous: "المبلغ غير واضح الوحدة، اختر الصحيح.",
    category_unknown: "ما عرفت التصنيف، اختره بنفسك.",
    am_pm_ambiguous: "الوقت صباحاً لو مساءً؟",
    date_missing: "ما لقيت تاريخ، تأكد منه.",
    intent_unclear: "ما فهمت إذا هذا صرف لو دخل."
  };

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "text") e.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function fmt(n) { return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(n || 0)); }
  function baghdadNow() {
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(new Date());
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return { ymd: o.year + "-" + o.month + "-" + o.day, hour: parseInt(o.hour, 10) % 24 };
  }
  function greet() {
    var h = baghdadNow().hour;
    return h < 5 ? "ليلة سعيدة" : h < 12 ? "صباح الخير" : h < 18 ? "مساء الخير" : "مساء النور";
  }
  function arDate() {
    return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: "Asia/Baghdad", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  }
  function msg(parent, text, err) {
    var old = parent.querySelector(".msg"); if (old) old.remove();
    if (!text) return;
    parent.appendChild(el("div", { class: "msg" + (err ? " err" : ""), role: err ? "alert" : "status", text: text }));
  }

  /* ---------- theme ---------- */
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    var b = $("themeBtn"); b.textContent = t === "dark" ? "الوضع الفاتح" : "الوضع الداكن"; b.setAttribute("aria-pressed", t === "dark");
    try { localStorage.setItem("dafter-theme", t); } catch (e) {}
  }
  (function () {
    var t = null; try { t = localStorage.getItem("dafter-theme"); } catch (e) {}
    if (!t) t = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    setTheme(t);
    $("themeBtn").addEventListener("click", function () { setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"); });
  })();

  /* ---------- data layer ---------- */
  function monthStart() { return baghdadNow().ymd.slice(0, 7) + "-01"; }
  function loadCats() {
    if (!LIVE) { cats = ["المطاعم","السوبرماركت","المواصلات","الوقود","الفواتير","الصحة","التعليم","الترفيه","أخرى"].map(function (n, i) { return { id: "p" + i, name: n }; }); return Promise.resolve(); }
    return sb.from("expense_categories").select("id,name").is("deleted_at", null).order("name").then(function (r) {
      if (r.error) throw r.error; cats = r.data || [];
    });
  }
  function catId(name) { for (var i = 0; i < cats.length; i++) if (cats[i].name === name) return cats[i].id; return ""; }
  function catName(id) { for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i].name; return "—"; }

  function getSummary() {
    var ms = monthStart();
    if (!LIVE) {
      var inc = 0, exp = 0;
      mem.income.forEach(function (x) { if (x.date.slice(0, 7) === ms.slice(0, 7)) inc += x.amount; });
      mem.expenses.forEach(function (x) { if (x.date.slice(0, 7) === ms.slice(0, 7)) exp += x.amount; });
      return Promise.resolve({ received: inc, spent: exp, expectedPending: 0, dueUnpaid: 0 });
    }
    return sb.rpc("month_summary", { p_month: ms }).then(function (r) {
      if (r.error) throw r.error;
      var d = Array.isArray(r.data) ? r.data[0] : r.data; d = d || {};
      return { raw: d, received: +(d.income_received || d.received || 0), spent: +(d.expenses || d.spent || 0), expectedPending: +(d.income_expected || 0), dueUnpaid: +(d.income_due || 0) };
    });
  }
  function getRecent() {
    if (!LIVE) {
      var a = mem.expenses.map(function (x) { return { kind: "expense", amount: x.amount, title: x.description || x.category, cat: x.category, date: x.date, ts: x.ts }; })
        .concat(mem.income.map(function (x) { return { kind: "income", amount: x.amount, title: x.note || "دخل", cat: "", date: x.date, ts: x.ts }; }));
      a.sort(function (p, q) { return q.ts - p.ts; });
      return Promise.resolve(a.slice(0, 10));
    }
    return Promise.all([
      sb.from("expenses").select("amount,description,spent_on,category_id,created_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(10),
      sb.from("income_transactions").select("amount,note,received_date,created_at").eq("status", "received").is("deleted_at", null).order("created_at", { ascending: false }).limit(10)
    ]).then(function (rs) {
      if (rs[0].error) throw rs[0].error; if (rs[1].error) throw rs[1].error;
      var a = rs[0].data.map(function (x) { return { kind: "expense", amount: +x.amount, title: x.description || catName(x.category_id), cat: catName(x.category_id), date: x.spent_on, ts: Date.parse(x.created_at) }; })
        .concat(rs[1].data.map(function (x) { return { kind: "income", amount: +x.amount, title: x.note || "دخل", cat: "", date: x.received_date, ts: Date.parse(x.created_at) }; }));
      a.sort(function (p, q) { return q.ts - p.ts; });
      return a.slice(0, 10);
    });
  }
  function save(e) {
    if (!LIVE) {
      if (e.kind === "expense") mem.expenses.push({ amount: e.amount, description: e.description, category: catName(e.category_id), date: e.date, ts: Date.now() });
      else mem.income.push({ amount: e.amount, note: e.description, date: e.date, ts: Date.now() });
      return Promise.resolve();
    }
    var q = e.kind === "expense"
      ? sb.from("expenses").insert({ amount: e.amount, category_id: e.category_id || null, description: e.description || null, spent_on: e.date, client_id: uuid() })
      : sb.from("income_transactions").insert({ amount: e.amount, status: "received", received_date: e.date, note: e.description || null, client_id: uuid() });
    return q.then(function (r) { if (r.error) throw r.error; });
  }

  /* ---------- screens ---------- */
  function renderAuth() {
    $("top").hidden = false; $("accountBtn").hidden = true;
    var mode = "in";
    var box = el("div", { class: "auth" });
    function draw() {
      box.textContent = "";
      var email = el("input", { type: "email", id: "em", autocomplete: "email", dir: "ltr", required: "" });
      var pw = el("input", { type: "password", id: "pw", autocomplete: mode === "in" ? "current-password" : "new-password", dir: "ltr", minlength: "8", required: "" });
      var form = el("form", { class: "stack", onsubmit: function (ev) {
        ev.preventDefault();
        var btn = form.querySelector("button[type=submit]"); btn.disabled = true;
        var p = mode === "in" ? sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value })
                              : sb.auth.signUp({ email: email.value.trim(), password: pw.value });
        p.then(function (r) {
          btn.disabled = false;
          if (r.error) return msg(form, "تعذّر: " + r.error.message, true);
          if (mode === "up" && !r.data.session) return msg(form, "تم إنشاء الحساب. افتح الإيميل وفعّل الحساب ثم سجّل الدخول.");
          boot();
        }).catch(function (x) { btn.disabled = false; msg(form, "خطأ بالاتصال: " + x.message, true); });
      } }, [
        el("div", null, [el("label", { for: "em", text: "الإيميل" }), email]),
        el("div", null, [el("label", { for: "pw", text: "كلمة المرور (٨ أحرف على الأقل)" }), pw]),
        el("button", { class: "btn primary", type: "submit", text: mode === "in" ? "تسجيل الدخول" : "إنشاء حساب" }),
        el("button", { class: "btn quiet", type: "button", text: mode === "in" ? "ما عندي حساب" : "عندي حساب", onclick: function () { mode = mode === "in" ? "up" : "in"; draw(); } })
      ]);
      box.appendChild(el("div", { class: "logo" }, [el("img", { src: "public/brand/dafter-mark.svg", width: "72", height: "72", alt: "" }), el("h1", { text: "دَفتر" }), el("p", { class: "tag-line", text: "رتّب يومك، افهم فلوسك" })]));
      box.appendChild(form);
    }
    draw(); root.textContent = ""; root.appendChild(box);
  }

  function renderHome() {
    $("top").hidden = false; $("accountBtn").hidden = !LIVE;
    root.textContent = "";
    root.appendChild(el("h1", { text: greet() }));
    root.appendChild(el("div", { class: "muted", text: arDate() }));

    var money = el("section", { class: "card", "aria-label": "ملخص الشهر" });
    var entry = el("section", { class: "card", "aria-label": "إضافة سريعة" });
    var recent = el("section", { class: "card", "aria-label": "آخر الحركات" });
    root.appendChild(money); root.appendChild(entry); root.appendChild(recent);

    function refresh() {
      Promise.all([getSummary(), getRecent()]).then(function (r) {
        var s = r[0], net = s.received - s.spent;
        money.textContent = "";
        money.appendChild(el("div", { class: "label", text: "المتبقي من المستلَم هذا الشهر" }));
        var big = el("div", { class: "big" }, [el("bdi", { dir: "ltr", class: "num", text: (net < 0 ? "-" : "") + fmt(Math.abs(net)) }), el("small", { text: "د.ع" })]);
        money.appendChild(big);
        money.appendChild(el("div", { class: "line" }, [el("span", { text: "دخل مستلَم" }), el("span", { class: "amt inc" }, [el("bdi", { dir: "ltr", text: "+" + fmt(s.received) })])]));
        money.appendChild(el("div", { class: "line" }, [el("span", { text: "مصروف" }), el("span", { class: "amt exp" }, [el("bdi", { dir: "ltr", text: "-" + fmt(s.spent) })])]));
        if (LIVE) {
          money.appendChild(el("div", { class: "line due" }, [el("span", {}, [document.createTextNode("متوقَّع"), el("span", { class: "tag", text: "غير محتسب" })]), el("span", { class: "amt" }, [el("bdi", { dir: "ltr", text: fmt(s.expectedPending + s.dueUnpaid) })])]));
        }
        recent.textContent = "";
        recent.appendChild(el("h2", { class: "h2", text: "آخر الحركات" }));
        if (!r[1].length) recent.appendChild(el("div", { class: "empty", text: "ما أضفت شي بعد. اكتب أول حركة من فوق." }));
        else {
          var ul = el("ul", { class: "list" });
          r[1].forEach(function (x) {
            ul.appendChild(el("li", { class: "item" }, [
              el("div", null, [el("div", { class: "t", text: x.title }), el("div", { class: "m", text: (x.cat ? x.cat + " · " : "") + x.date })]),
              el("span", { class: "amt " + (x.kind === "income" ? "inc" : "exp") }, [el("bdi", { dir: "ltr", text: (x.kind === "income" ? "+" : "-") + fmt(x.amount) })])
            ]));
          });
          recent.appendChild(ul);
        }
      }).catch(function (x) { money.textContent = ""; msg(money, "تعذّر تحميل البيانات: " + (x.message || x), true); });
    }

    function drawEntry() {
      entry.textContent = "";
      entry.appendChild(el("h2", { class: "h2", text: "اكتب حركتك" }));
      var inp = el("input", { type: "text", id: "q", placeholder: "مثال: صرفت 15 ألف غداء", autocomplete: "off", "aria-label": "اكتب الحركة بلهجتك" });
      var form = el("form", { class: "stack", onsubmit: function (ev) {
        ev.preventDefault();
        var t = inp.value.trim(); if (!t) return;
        confirmForm(window.DafterParse.parseEntry(t, baghdadNow().ymd));
      } }, [inp, el("button", { class: "btn primary", type: "submit", text: "فهِّم" })]);
      entry.appendChild(el("div", { class: "stack", style: "margin-top:12px" }, [form]));
    }

    function confirmForm(p) {
      entry.textContent = "";
      entry.appendChild(el("h2", { class: "h2", text: "راجع قبل الحفظ" }));
      var box = el("div", { class: "stack", style: "margin-top:12px" });
      entry.appendChild(box);
      box.appendChild(el("div", { class: "muted small", text: "النص: " + p.raw }));
      if (p.intent === "saving_goal" || p.intent === "appointment") {
        box.appendChild(el("div", { class: "msg", text: p.intent === "appointment" ? "المواعيد تُدعم في مرحلة لاحقة. ما انحفظ شي." : "أهداف الادخار تُدعم في مرحلة لاحقة. ما انحفظ شي." }));
        box.appendChild(el("button", { class: "btn secondary", type: "button", text: "رجوع", onclick: drawEntry })); return;
      }
      (p.reasons || []).forEach(function (r) { if (REASONS[r]) box.appendChild(el("div", { class: "msg", text: REASONS[r] })); });
      var kind = el("select", { id: "k" }, [el("option", { value: "expense", text: "صرف" }), el("option", { value: "income", text: "دخل مستلَم" })]);
      kind.value = p.intent === "income" ? "income" : "expense";
      var amt = el("input", { type: "number", id: "a", min: "1", step: "1", inputmode: "numeric", class: "num", value: p.amount ? String(p.amount) : "" });
      var catSel = el("select", { id: "c" }, [el("option", { value: "", text: "— بدون تصنيف —" })].concat(cats.map(function (c) { return el("option", { value: c.id, text: c.name }); })));
      catSel.value = p.category ? catId(p.category) : "";
      var desc = el("input", { type: "text", id: "d", value: p.description || "" });
      var date = el("input", { type: "date", id: "dt", value: p.date || baghdadNow().ymd, class: "num" });
      box.appendChild(el("div", { class: "row2" }, [el("div", null, [el("label", { for: "k", text: "النوع" }), kind]), el("div", null, [el("label", { for: "a", text: "المبلغ (د.ع)" }), amt])]));
      if (p.alternatives && p.alternatives.length > 1) {
        var alt = el("div", { class: "alt" });
        p.alternatives.forEach(function (v) { alt.appendChild(el("button", { class: "btn secondary sm", type: "button", text: fmt(v), onclick: function () { amt.value = String(v); } })); });
        box.appendChild(alt);
      }
      var catWrap = el("div", null, [el("label", { for: "c", text: "التصنيف" }), catSel]);
      kind.addEventListener("change", function () { catWrap.hidden = kind.value === "income"; });
      catWrap.hidden = kind.value === "income";
      box.appendChild(catWrap);
      box.appendChild(el("div", { class: "row2" }, [el("div", null, [el("label", { for: "d", text: "الوصف" }), desc]), el("div", null, [el("label", { for: "dt", text: "التاريخ" }), date])]));
      var saveBtn = el("button", { class: "btn primary", type: "button", text: "حفظ", onclick: function () {
        var n = Number(amt.value);
        if (!(n > 0)) return msg(box, "اكتب مبلغاً صحيحاً أكبر من صفر.", true);
        if (!date.value) return msg(box, "اختر تاريخاً.", true);
        saveBtn.disabled = true;
        save({ kind: kind.value, amount: n, category_id: catSel.value, description: desc.value.trim(), date: date.value }).then(function () {
          drawEntry(); refresh();
        }).catch(function (x) { saveBtn.disabled = false; msg(box, "ما انحفظ: " + (x.message || x), true); });
      } });
      box.appendChild(el("div", { class: "row2" }, [saveBtn, el("button", { class: "btn secondary", type: "button", text: "إلغاء", onclick: drawEntry })]));
    }

    drawEntry(); refresh();
  }

  /* ---------- account dialog ---------- */
  function wireAccount() {
    var dlg = $("accountDlg");
    $("accountBtn").addEventListener("click", function () { $("accEmail").textContent = user ? user.email : ""; $("delOk").checked = false; $("deleteBtn").disabled = true; dlg.showModal(); });
    $("delOk").addEventListener("change", function () { $("deleteBtn").disabled = !$("delOk").checked; });
    $("logoutBtn").addEventListener("click", function () { sb.auth.signOut().then(function () { dlg.close(); user = null; renderAuth(); }); });
    $("exportBtn").addEventListener("click", function () {
      sb.rpc("export_my_data").then(function (r) {
        if (r.error) return alertIn(dlg, "تعذّر التصدير: " + r.error.message);
        var blob = new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" });
        var a = el("a", { href: URL.createObjectURL(blob), download: "dafter-export.json" }); document.body.appendChild(a); a.click(); a.remove();
      });
    });
    $("deleteBtn").addEventListener("click", function () {
      sb.rpc("delete_my_account").then(function (r) {
        if (r.error) return alertIn(dlg, "تعذّر الحذف: " + r.error.message);
        sb.auth.signOut().then(function () { dlg.close(); user = null; renderAuth(); });
      });
    });
  }
  function alertIn(dlg, t) { msg(dlg.querySelector(".stack"), t, true); }

  /* ---------- boot ---------- */
  function boot() {
    if (!LIVE) {
      $("previewBanner").hidden = false;
      loadCats().then(renderHome); return;
    }
    sb.auth.getSession().then(function (r) {
      user = r.data && r.data.session ? r.data.session.user : null;
      if (!user) return renderAuth();
      return loadCats().then(renderHome);
    }).catch(function (x) { root.textContent = ""; root.appendChild(el("div", { class: "msg err", text: "خطأ: " + (x.message || x) })); });
  }
  function loadSupabase(cb) {
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
    s.onload = cb; s.onerror = function () { root.textContent = "تعذّر تحميل مكتبة Supabase. تأكد من الإنترنت."; };
    document.head.appendChild(s);
  }
  if (LIVE) loadSupabase(function () { sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY); wireAccount(); boot(); });
  else boot();
})();
