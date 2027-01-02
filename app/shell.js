(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var NAV = [
    { id: "home", label: "الرئيسية", icon: "home", href: "/" },
    { id: "daily", label: "يومي", icon: "daily", href: "/daily" },
    { id: "calendar", label: "التقويم", icon: "calendar", href: "/calendar" },
    { id: "money", label: "ماليتي", icon: "money", href: "/money" },
    { id: "goals", label: "أهدافي", icon: "target", href: "/goals" },
    { id: "family", label: "عائلتي", icon: "users", href: "/family" },
    { id: "nasi", label: "ناسي وأهلي", icon: "nasi", href: "/nasi" }
  ];
  /* phone bottom bar: 6 sections (icons; the open one shows its name). Daily, Money, Account live under "المزيد" (they keep "المزيد" highlighted). */
  var BOTTOM = [
    { id: "home", label: "الرئيسية", icon: "home", href: "/" },
    { id: "nasi", label: "ناسي", icon: "nasi", href: "/nasi" },
    { id: "family", label: "العائلة", icon: "users", href: "/family" },
    { id: "calendar", label: "التقويم", icon: "calendar", href: "/calendar" },
    { id: "goals", label: "الأهداف", icon: "target", href: "/goals" },
    { id: "more", label: "المزيد", icon: "grid", href: "/more" }
  ];
  var UNDER_MORE = ["daily", "money", "account", "study", "work"];
  /* the wide-screen menu has room for the user's own section, right after the home page */
  function menu() { return NAV.slice(0, 1).concat(D.isStudent() ? [{ id: "study", label: "دراستي", icon: "cap", href: "/study" }] : [], D.isEarner() ? [{ id: "work", label: "شغلي", icon: "store", href: "/work" }] : [], NAV.slice(1)); }
  var S = D.shell = { active: false, navBtns: [], side: [] };

  function theme(t) {
    document.documentElement.setAttribute("data-theme", t); try { localStorage.setItem("dafter-theme", t); } catch (e) {}
    var b = D.$("themeBtn"); if (b) { b.textContent = ""; b.appendChild(D.icon(t === "dark" ? "sun" : "moon", 18)); b.appendChild(document.createTextNode(t === "dark" ? " الوضع الفاتح" : " الوضع الداكن")); }
    var h = D.$("themeBtn2"); if (h) { h.textContent = ""; h.appendChild(D.icon(t === "dark" ? "sun" : "moon", 20)); h.setAttribute("aria-label", t === "dark" ? "التبديل للوضع الفاتح" : "التبديل للوضع الداكن"); h.setAttribute("aria-pressed", String(t === "dark")); h.classList.remove("spin"); void h.offsetWidth; h.classList.add("spin"); }
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", t === "dark" ? "#0A2129" : "#F4EDE1");
  }
  D.setTheme = theme;
  (function () { var t = null; try { t = localStorage.getItem("dafter-theme"); } catch (e) {} if (!t) t = W.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; document.documentElement.setAttribute("data-theme", t); })();

  /* font choice (per device, applied before first paint). plex = the original stack. */
  var FONTS = { plex: ["IBM Plex Sans Arabic", "IBM Plex"], cairo: ["Cairo", "Cairo"], tajawal: ["Tajawal", "Tajawal"], almarai: ["Almarai", "Almarai"], noto: ["Noto Kufi Arabic", "Noto Kufi"] };
  var FONT_URL = "https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&family=Tajawal:wght@400;500;700&family=Almarai:wght@400;700&family=Noto+Kufi+Arabic:wght@400;500;600;700&display=swap";
  D.FONTS = FONTS;
  D.fontKey = function () { var k = null; try { k = localStorage.getItem("dafter-font"); } catch (e) {} return FONTS[k] ? k : "plex"; };
  D.setFont = function (k) {
    if (!FONTS[k]) k = "plex"; try { localStorage.setItem("dafter-font", k); } catch (e) {}
    if (k !== "plex" && !document.getElementById("fontsX")) { var l = document.createElement("link"); l.id = "fontsX"; l.rel = "stylesheet"; l.href = FONT_URL; document.head.appendChild(l); }
    document.documentElement.style.setProperty("--font-sans", '"' + FONTS[k][0] + '", "IBM Plex Sans Arabic", "Tajawal", "Noto Sans Arabic", system-ui, sans-serif');
  };
  D.setFont(D.fontKey());

  S.mount = function () {
    var app = D.$("app"); app.textContent = ""; S.active = true;
    var side = el("nav", { class: "side", "aria-label": "التنقل الرئيسي" }, [
      el("a", { class: "side-brand", href: "#/" }, [el("img", { src: "public/brand/nr-mark-gold.svg", width: "34", height: "32", alt: "" }), el("span", { text: "نرتّبها" })])
    ].concat(menu().map(function (n) { var a = el("a", { class: "nav-i", href: "#" + n.href }, [D.icon(n.icon, 22), el("span", { text: n.label })]); a.dataset.nav = n.id; return a; })));
    side.appendChild(el("button", { class: "btn primary side-add", type: "button", onclick: S.quick }, [D.icon("plus", 18), document.createTextNode(" إضافة سريعة")]));
    side.appendChild(el("button", { class: "btn secondary side-tasks", type: "button", id: "tasksSide", onclick: function (e) { D.taskPanel(e.currentTarget); } }, [D.icon("checklist", 18), document.createTextNode(" مهامك اليوم "), el("span", { class: "tfab-n num", hidden: "hidden" })]));
    side.appendChild(el("button", { class: "btn quiet sm", type: "button", id: "themeBtn", onclick: function () { theme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"); } }));
    var head = el("header", { class: "head" }, [
      el("button", { class: "back", type: "button", id: "backBtn", "aria-label": "رجوع", onclick: function () { D.back(S.parent); } }, [D.icon("back", 20)]),
      el("div", { class: "crumbs", id: "crumbs" }),
      (function () { var b = D.eyeBtn("head-eye"); b.id = "eyeHead"; b.hidden = true; return b; })(),
      el("button", { class: "head-acc head-theme", type: "button", id: "themeBtn2", onclick: function () { theme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"); } }),
      el("a", { class: "head-acc", href: "#/account", "aria-label": "حسابي", "data-nav": "account" }, [D.icon("user", 20)])
    ]);
    var view = el("main", { id: "view", class: "view", tabindex: "-1" });
    var bottom = el("nav", { class: "bottom", "aria-label": "التنقل السريع" }, BOTTOM.map(navBtn).concat([
      el("button", { class: "fab", type: "button", "aria-label": "إضافة سريعة", onclick: S.quick }, [D.icon("plus", 26)]),
      el("button", { class: "tfab", type: "button", id: "tasksFab", "aria-label": "مهامك اليوم", onclick: function (e) { D.taskPanel(e.currentTarget); } }, [D.icon("checklist", 24), el("span", { class: "tfab-n num", hidden: "hidden" })])
    ]));
    function navBtn(n) { var a = el("a", { class: "nav-b", href: "#" + n.href, "aria-label": n.label }, [D.icon(n.icon, 22), el("span", { class: "nb-t", text: n.label })]); a.dataset.nav = n.id; return a; }
    app.appendChild(el("div", { class: "shell" }, [side, el("div", { class: "col" }, [
      D.LIVE ? null : el("div", { class: "banner", role: "status", text: "وضع المعاينة: ما تكتبه يبقى بهذه الصفحة فقط ولا يُحفظ. أضف مفاتيح Supabase بـ app/config.js للتشغيل الفعلي." }),
      head, el("div", { id: "outbox" }), view]), bottom]));
    if (D.outbox.paint) D.outbox.paint();
    theme(document.documentElement.getAttribute("data-theme"));
  };

  /* "المزيد": everything that is not one of the 4 main tabs */
  D.moreView = function () {
    var items = [["nasi", "ناسي وأهلي", "الأهل والأقارب والأصدقاء، والديون", "#/nasi", "rose"], ["daily", "يومي", "مهامك وجدول اليوم", "#/daily", "sky"], ["money", "ماليتي", "الدخل والمصروف والالتزامات", "#/money", "sage"], ["moon", "ترتيب باچر", "شنو عندك باچر وشنو بقى من اليوم", "#/tomorrow", "butter"], ["sliders", "تخصيص الرئيسية", "رتّب بطاقات الصفحة الأولى", "#/customize", "butter"],
      ["bell", "التنبيهات", "تنبيهات الموبايل", "#/notifications", "orange"], ["lock", "الخصوصية وبياناتك", "تصدير البيانات وحذف الحساب", "#/privacy", "lavender"], ["user", "حسابي", "الاسم والإعدادات", "#/account", "rose"]];
    var ro = ((D.state.setup || {}).answers || {}).roles; if (D.career.hasDuty(ro)) items.splice(3, 0, ["calendar", "دوامي", "الدوام والخفارات والإجازات", "#/duty", "teal"]); if (D.career.hasCareer(ro)) items.splice(3, 0, ["briefcase", "مسيرتي الوظيفية", "الدرجة والعلاوة والترفيع والسجل", "#/career", "sage"]);
    if (D.isEarner()) items.unshift(["store", "شغلي", "دخلك اليومي وهدفك ومصاريف الشغل", "#/work", "orange"]); if (D.isStudent()) items.unshift(["cap", "دراستي", "الجدول والواجبات والامتحانات والدرجات", "#/study", "sky"]);
    if (!document.getElementById("fontsX")) { var l = document.createElement("link"); l.id = "fontsX"; l.rel = "stylesheet"; l.href = FONT_URL; document.head.appendChild(l); }
    var fc = el("div", { class: "chips font-chips", id: "fontChips" }); function paint() { fc.textContent = ""; Object.keys(FONTS).forEach(function (k) { fc.appendChild(el("button", { type: "button", class: "chip" + (D.fontKey() === k ? " on" : ""), "data-font": k, style: "font-family:'" + FONTS[k][0] + "',sans-serif", text: FONTS[k][1] === "IBM Plex" ? "IBM Plex (الحالي)" : FONTS[k][1], onclick: function () { D.setFont(k); paint(); } })); }); } paint();
    return el("div", { class: "page-in" }, [el("h1", { text: "المزيد" }), el("ul", { class: "more-list" }, items.map(function (x) {
      return el("li", null, [el("a", { class: "more-i k-" + x[4], href: x[3], "data-more": x[0] }, [el("span", { class: "cbadge k-" + x[4] }, [D.icon(x[0], 20)]), el("span", { class: "grow" }, [el("div", { class: "t", text: x[1] }), el("div", { class: "muted small", text: x[2] })]), D.icon("next", 16)])]);
    })), el("section", { class: "card stack", style: "margin-top:16px" }, [el("h2", { class: "h2", text: "شكل الخط" }), el("p", { class: "muted small", text: "اختر اللي يريّح عينك. ينحفظ على هذا الجهاز." }), fc, el("p", { class: "font-sample", text: "نرتّبها سوا: مصروفي اليوم 25,000 د.ع" })])]);
  };
  S.unmount = function () { S.active = false; };
  S.setRoute = function (def, params) {
    var he = D.$("eyeHead"); if (he) he.hidden = true;
    if (def.nav === "home" || def.nav === "daily" || !S.badged) { S.badged = true; setTimeout(D.taskBadge, 400); }
    S.parent = typeof def.parent === "function" ? def.parent(params) : def.parent;
    var back = D.$("backBtn"); if (back) back.hidden = !S.parent;
    var c = D.$("crumbs"); if (c) { c.textContent = ""; if (!S.parent) { /* top-level: no crumb */ } else if (def.parentTitle) { c.appendChild(el("a", { href: "#" + S.parent, text: def.parentTitle })); c.appendChild(el("span", { text: " ‹ " })); } if (S.parent) c.appendChild(el("strong", { text: def.title || "" })); }
    document.title = (def.title ? def.title + " — " : "") + "نرتّبها";
    var all = document.querySelectorAll("[data-nav]");
    var moreOn = UNDER_MORE.indexOf(def.nav) >= 0;
    for (var i = 0; i < all.length; i++) { var on = all[i].dataset.nav === def.nav || (moreOn && all[i].dataset.nav === "more"); all[i].classList.toggle("on", on); if (on) all[i].setAttribute("aria-current", "page"); else all[i].removeAttribute("aria-current"); }
  };

  /* ---------- quick add ---------- */
  S.quick = function () {
    var dlg = el("dialog", { class: "sheet", "aria-label": "إضافة سريعة" });
    var body = el("div", { class: "stack" });
    dlg.appendChild(body); document.body.appendChild(dlg);
    dlg.addEventListener("close", function () { dlg.remove(); });
    function close() { dlg.close(); }
    function entry() {
      body.textContent = "";
      var tab = "tx";
      var tabs = el("div", { class: "tabs", role: "tablist" });
      var holder = el("div", { class: "stack" });
      function setTab(t) { tab = t; draw(); }
      function draw() {
        tabs.textContent = "";
        [["tx", "مصروف / دخل"], ["task", "مهمة"]].forEach(function (x) { tabs.appendChild(el("button", { class: "btn quiet sm", type: "button", role: "tab", "aria-selected": String(tab === x[0]), text: x[1], onclick: function () { setTab(x[0]); } })); });
        holder.textContent = "";
        if (tab === "tx") txForm(); else taskForm();
      }
      body.appendChild(el("h2", { class: "h2", text: "إضافة سريعة" })); body.appendChild(tabs); body.appendChild(holder);
      body.appendChild(el("button", { class: "btn quiet", type: "button", text: "إغلاق", onclick: close }));
      function txForm() {
        var inp = el("input", { type: "text", placeholder: "مثال: صرفت 15 ألف غداء", autocomplete: "off", "aria-label": "اكتب الحركة بلهجتك" });
        var f = el("form", { class: "stack", onsubmit: function (e) { e.preventDefault(); var t = inp.value.trim(); if (t) { var pe = W.DafterParse.parseEntry(t, D.now().ymd); if (pe.amount) pe.amount = D.amount.compound(W.DafterParse.normalize(t), pe.amount); confirmTx(pe); } } }, [inp, el("button", { class: "btn primary", type: "submit", text: "فهِّم" })]);
        holder.appendChild(f); setTimeout(function () { inp.focus(); }, 30);
      }
      function taskForm() {
        var t = el("input", { type: "text", placeholder: "شنو المهمة؟", "aria-label": "عنوان المهمة" });
        var d = el("input", { type: "date", value: D.now().ymd, class: "num", "aria-label": "التاريخ" });
        var f = el("form", { class: "stack", onsubmit: function (e) {
          e.preventDefault(); if (!t.value.trim()) return D.msg(f, "اكتب عنوان المهمة.", true);
          D.db.insert("tasks", { title: t.value.trim(), scheduled_date: d.value || null }).then(function () { D.toast("انحفظت المهمة"); close(); D.render(); }).catch(function (x) { D.msg(f, "ما انحفظت: " + x.message, true); });
        } }, [t, el("div", null, [el("label", { text: "التاريخ" }), d]), el("button", { class: "btn primary", type: "submit", text: "حفظ المهمة" })]);
        holder.appendChild(f); setTimeout(function () { t.focus(); }, 30);
      }
      draw();
    }
    function confirmTx(p) {
      D.db.categories().then(function (cats) {
        body.textContent = ""; body.appendChild(el("h2", { class: "h2", text: "راجع قبل الحفظ" }));
        body.appendChild(el("div", { class: "muted small", text: "النص: " + p.raw }));
        var REASONS = { no_amount: "ما لقيت مبلغ واضح.", amount_unit_ambiguous: "المبلغ غير واضح الوحدة، اختر الصحيح.", category_unknown: "ما عرفت التصنيف، اختره بنفسك.", date_missing: "ما لقيت تاريخ، تأكد منه.", intent_unclear: "ما فهمت إذا هذا صرف لو دخل." };
        if (p.intent === "saving_goal" || p.intent === "appointment") {
          body.appendChild(el("div", { class: "msg", text: "هذا النوع يُدعم بمرحلة لاحقة. ما انحفظ شي." }));
          body.appendChild(el("button", { class: "btn secondary", type: "button", text: "رجوع", onclick: entry })); return;
        }
        (p.reasons || []).forEach(function (r) { if (REASONS[r]) body.appendChild(el("div", { class: "msg", text: REASONS[r] })); });
        var kind = el("select", { id: "qk" }, [el("option", { value: "expense", text: "صرف" }), el("option", { value: "income", text: "دخل مستلَم" })]); kind.value = p.intent === "income" ? "income" : "expense";
        var amt = D.amount.field(el("input", { type: "text", inputmode: "numeric", autocomplete: "off", class: "num", value: p.amount && Math.round(p.amount) === p.amount ? D.fmt(p.amount) : "", id: "qa" }));
        var cat = el("select", { id: "qc" }, [el("option", { value: "", text: "— بدون تصنيف —" })].concat(cats.map(function (c) { return el("option", { value: c.id, text: c.name }); })));
        var want = p.category ? cats.filter(function (c) { return c.name === p.category; })[0] : null; cat.value = want ? want.id : "";
        var desc = el("input", { type: "text", id: "qd", value: p.description || "" });
        var date = el("input", { type: "date", id: "qt", class: "num", value: p.date || D.now().ymd });
        body.appendChild(el("div", { class: "row2" }, [el("div", null, [el("label", { for: "qk", text: "النوع" }), kind]), el("div", null, [el("label", { for: "qa", text: "المبلغ (د.ع)" }), amt])]));
        if (p.alternatives && p.alternatives.length > 1) body.appendChild(el("div", { class: "alt" }, p.alternatives.map(function (v) { return el("button", { class: "btn secondary sm", type: "button", text: D.fmt(v), onclick: function () { amt.value = D.fmt(v); } }); })));
        var cw = el("div", null, [el("label", { for: "qc", text: "التصنيف" }), cat]); cw.hidden = kind.value === "income"; kind.addEventListener("change", function () { cw.hidden = kind.value === "income"; }); body.appendChild(cw);
        body.appendChild(el("div", { class: "row2" }, [el("div", null, [el("label", { for: "qd", text: "الوصف" }), desc]), el("div", null, [el("label", { for: "qt", text: "التاريخ" }), date])]));
        var once = D.once(), sv = el("button", { class: "btn primary", type: "button", text: "حفظ", onclick: function () {
          var n = amt.num(); if (!(n > 0)) return D.msg(body, amt.bad() || "اكتب مبلغاً صحيحاً أكبر من صفر.", true); if (!date.value) return D.msg(body, "اختر تاريخاً.", true);
          sv.disabled = true;
          var pr = kind.value === "expense"
            ? once.expense({ amount: n, category_id: cat.value || null, description: desc.value.trim() || null, spent_on: date.value })
            : once.insert("income_transactions", { amount: n, status: "received", received_date: date.value, note: desc.value.trim() || null });
          pr.then(function (r) { D.toast(r.queued ? "بانتظار الإرسال" : "تم الحفظ ✓"); close(); D.render(); }).catch(function (x) { sv.disabled = false; D.msg(body, D.saveErr(x), true); });
        } });
        body.appendChild(el("div", { class: "row2" }, [sv, el("button", { class: "btn secondary", type: "button", text: "رجوع", onclick: entry })]));
      }).catch(function (x) { D.msg(body, x.message, true); });
    }
    entry(); dlg.showModal();
  };
})(window);
