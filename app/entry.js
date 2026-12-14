(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, E = D.entry = {};
  function app() { var a = D.$("app"); a.textContent = ""; return a; }

  /* ---------- welcome ---------- */
  E.welcome = function () {
    var a = app(); D.shell.unmount();
    a.appendChild(el("section", { class: "welcome" }, [
      el("div", { class: "w-bg", "aria-hidden": "true" }),
      el("div", { class: "w-in" }, [
        el("div", { class: "w-stage r1", "aria-hidden": "true" }, [
          el("div", { class: "wc wc-a" }, [el("small", { text: "المتبقي" }), el("b", { class: "num", text: "1,485,000" }), el("i")]),
          el("div", { class: "wc wc-b" }, [el("span", { class: "wtick" }), el("span", { text: "مراجعة المحاضرة" })]),
          el("div", { class: "wc wc-c" }, [D.catBadge("المطاعم", 18), el("b", { class: "num", text: "15,000" })])]),
        el("h1", { class: "w-title", "aria-label": "دفتر حياتك" }, [el("span", { class: "wd", "aria-hidden": "true", text: "دفتر" }), el("span", { class: "wd", "aria-hidden": "true", text: "حياتك" })]),
        el("p", { class: "w-sub r3", text: "كل يوم إله تفاصيله... خلّيها كلها بمكان واحد." }),
        el("div", { class: "stack r4" }, [
          el("button", { class: "btn primary", type: "button", text: "ابدأ رحلتك", onclick: function () { D.LIVE ? E.auth("up") : E.finishWelcome(); } }),
          D.LIVE ? el("button", { class: "btn secondary", type: "button", text: "عندي حساب", onclick: function () { E.auth("in"); } }) : null
        ])
      ])
    ]));
  };
  E.finishWelcome = function () { try { localStorage.setItem("dafter-welcomed", "1"); } catch (e) {} D.boot(); };

  /* ---------- auth ---------- */
  E.auth = function (mode) {
    var a = app(); D.shell.unmount();
    var email = el("input", { type: "email", id: "em", autocomplete: "email", dir: "ltr", required: true });
    var pw = el("input", { type: "password", id: "pw", autocomplete: mode === "in" ? "current-password" : "new-password", dir: "ltr", minlength: "8", required: true });
    var form = el("form", { class: "stack", onsubmit: function (ev) {
      ev.preventDefault(); var btn = form.querySelector("button[type=submit]"); btn.disabled = true;
      var p = mode === "in" ? D.sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value }) : D.sb.auth.signUp({ email: email.value.trim(), password: pw.value });
      p.then(function (r) {
        btn.disabled = false;
        if (r.error) return D.msg(form, /invalid login/i.test(r.error.message) ? "الإيميل أو كلمة المرور غلط." : /not confirmed/i.test(r.error.message) ? "الإيميل ما تأكد بعد. افتح رسالة التأكيد بإيميلك." : D.friendly(r.error, "تعذّر"), true);
        if (mode === "up" && !r.data.session) return D.msg(form, "تم إنشاء الحساب. افتح الإيميل وفعّل الحساب ثم سجّل الدخول.");
        try { localStorage.setItem("dafter-welcomed", "1"); } catch (e) {} D.boot();
      }).catch(function (x) { btn.disabled = false; D.msg(form, D.friendly(x, "خطأ بالاتصال"), true); });
    } }, [
      el("div", null, [el("label", { for: "em", text: "الإيميل" }), email]),
      el("div", null, [el("label", { for: "pw", text: "كلمة المرور (٨ أحرف على الأقل)" }), pw]),
      el("button", { class: "btn primary", type: "submit", text: mode === "in" ? "تسجيل الدخول" : "إنشاء حساب" }),
      el("button", { class: "btn quiet", type: "button", text: mode === "in" ? "ما عندي حساب" : "عندي حساب", onclick: function () { E.auth(mode === "in" ? "up" : "in"); } }),
      mode === "in" ? el("button", { class: "btn quiet", type: "button", id: "forgotBtn", text: "نسيت كلمة المرور؟", onclick: function () { E.forgot(email.value.trim()); } }) : null,
      el("button", { class: "btn quiet sm", type: "button", id: "privBtn", text: "الخصوصية وبياناتك", onclick: function () { E.privacy(mode); } })
    ]);
    a.appendChild(el("div", { class: "auth page-in" }, [el("div", { class: "logo" }, [el("img", { src: "public/brand/dafter-mark.png", width: "64", height: "64", alt: "" }), el("h1", { text: mode === "in" ? "أهلاً بعودتك" : "افتح دفترك" })]), form]));
  };

  E.privacy = function (back) {
    var a = app(); D.shell.unmount();
    a.appendChild(el("div", { class: "auth page-in" }, [el("h1", { text: "الخصوصية وبياناتك" }), D.privacyContent(), el("button", { class: "btn secondary", type: "button", text: "رجوع", onclick: function () { E.auth(back || "in"); } })]));
  };
  E.forgot = function (prefill) {
    var a = app(); D.shell.unmount();
    var email = el("input", { type: "email", id: "fem", autocomplete: "email", dir: "ltr", required: true, value: prefill || "" });
    var form = el("form", { class: "stack", onsubmit: function (ev) {
      ev.preventDefault(); var btn = form.querySelector("button[type=submit]"); btn.disabled = true;
      D.sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname }).then(function (r) {
        btn.disabled = false; if (r.error) return D.msg(form, D.friendly(r.error, "تعذّر"), true);
        D.msg(form, "إذا هذا الإيميل مسجّل، راح يوصله رابط لتغيير كلمة المرور. افتح الإيميل (وشوف الرسائل غير المرغوبة) واضغط الرابط.");
      }).catch(function (x) { btn.disabled = false; D.msg(form, D.friendly(x, "تعذّر"), true); });
    } }, [el("p", { class: "muted", text: "اكتب إيميلك وندز لك رابط تغيّر بيه كلمة المرور." }), el("div", null, [el("label", { for: "fem", text: "الإيميل" }), email]), el("button", { class: "btn primary", type: "submit", text: "أرسل الرابط" }), el("button", { class: "btn quiet", type: "button", text: "رجوع", onclick: function () { E.auth("in"); } })]);
    a.appendChild(el("div", { class: "auth page-in" }, [el("div", { class: "logo" }, [el("img", { src: "public/brand/dafter-mark.png", width: "64", height: "64", alt: "" }), el("h1", { text: "نسيت كلمة المرور" })]), form]));
  };
  /* shown after the user opens the reset link from the email */
  E.recovery = function () {
    var a = app(); D.shell.unmount();
    var p1 = el("input", { type: "password", id: "np1", autocomplete: "new-password", dir: "ltr", minlength: "8", required: true }), p2 = el("input", { type: "password", id: "np2", autocomplete: "new-password", dir: "ltr", minlength: "8", required: true });
    var form = el("form", { class: "stack", onsubmit: function (ev) {
      ev.preventDefault(); if (p1.value.length < 8) return D.msg(form, "كلمة المرور ٨ أحرف على الأقل.", true); if (p1.value !== p2.value) return D.msg(form, "الكلمتان مو متطابقتان.", true);
      var btn = form.querySelector("button[type=submit]"); btn.disabled = true;
      D.sb.auth.updateUser({ password: p1.value }).then(function (r) {
        btn.disabled = false; if (r.error) return D.msg(form, D.friendly(r.error, "ما تغيّرت"), true);
        D.recovering = false; D.toast("تغيّرت كلمة المرور"); D.boot();
      }).catch(function (x) { btn.disabled = false; D.msg(form, D.friendly(x, "ما تغيّرت"), true); });
    } }, [el("div", null, [el("label", { for: "np1", text: "كلمة المرور الجديدة (٨ أحرف على الأقل)" }), p1]), el("div", null, [el("label", { for: "np2", text: "أعد كتابتها" }), p2]), el("button", { class: "btn primary", type: "submit", text: "غيّر كلمة المرور" })]);
    a.appendChild(el("div", { class: "auth page-in" }, [el("div", { class: "logo" }, [el("img", { src: "public/brand/dafter-mark.png", width: "64", height: "64", alt: "" }), el("h1", { text: "كلمة مرور جديدة" })]), form]));
  };

  /* ---------- onboarding ---------- */
  var DAYS = [["sat", "السبت"], ["sun", "الأحد"], ["mon", "الاثنين"], ["tue", "الثلاثاء"], ["wed", "الأربعاء"], ["thu", "الخميس"], ["fri", "الجمعة"]];
  var CHIP_IC = {
    roles: { gov_employee: "building", private_employee: "briefcase", medical: "heart", student: "book", business_owner: "store", freelancer: "laptop", daily_income: "wrench", other: "sparkle" },
    peak: { morning: "sunrise", afternoon: "sun", evening: "sunset", night: "moon" },
    incomeKinds: { gov_salary: "building", private_salary: "briefcase", clinic: "heart", freelance: "laptop", business: "store", daily: "calendar" },
    commitments: { rent: "house", installment: "card", debt: "swap", generator: "zap", internet: "wifi", electricity: "bolt", family: "users", house: "cart", study: "cap" },
    areas: { food: "utensils", fuel: "fuel", home: "house", study: "book", health: "heart", family: "users", fun: "ticket", clothes: "bag" },
    wantSave: { yes: "target" },
    goals: { time: "clock", productivity: "bolt", study: "cap", work: "briefcase", finance: "wallet", saving: "target", spending: "scissors", sport: "heart", family: "users", habits: "sparkle" },
    prefs: { morning: "sunrise", evening: "moon", weekly: "chart", spend: "receipt", commit: "bell", ai: "bot" }
  };
  function chipIcon(field, key) { var n = (CHIP_IC[field] || {})[key]; return n ? D.icon(n, 18) : null; }
  var STEPS = [
    { id: "who", title: "من أنت؟", why: "نستخدم هذا فقط لنخاطبك باسمك ونرتب لك لوحة تناسب وضعك.", fields: [
      { k: "name", type: "text", label: "اسمك", ph: "مثال: محمد" },
      { k: "age", type: "number", label: "العمر (اختياري)", opt: true },
      { k: "city", type: "text", label: "المدينة (اختياري)", opt: true },
      { k: "roles", type: "chips", multi: true, label: "شنو وضعك؟ تكدر تختار أكثر من وحد", opts: [["gov_employee", "موظف حكومي", ""], ["private_employee", "موظف قطاع خاص", ""], ["medical", "طبيب أو صاحب عيادة", ""], ["student", "طالب جامعي", ""], ["business_owner", "صاحب مشروع", ""], ["freelancer", "عمل حر", ""], ["daily_income", "أعمال يومية", ""], ["other", "أخرى", ""]] }
    ] },
    { id: "day", title: "كيف تقضي يومك؟", why: "حتى نقترح لك أوقاتاً واقعية للمهام. كله اختياري.", fields: [
      { k: "wake", type: "time", label: "وقت الاستيقاظ", opt: true }, { k: "sleep", type: "time", label: "وقت النوم", opt: true },
      { k: "workStart", type: "time", label: "بداية الدوام أو العمل", opt: true }, { k: "workEnd", type: "time", label: "نهاية الدوام أو العمل", opt: true },
      { k: "offDays", type: "chips", multi: true, label: "أيام العطلة", opts: DAYS.map(function (d) { return [d[0], d[1], ""]; }), opt: true },
      { k: "peak", type: "chips", label: "متى تكون أنشط؟", opts: [["morning", "الصباح", ""], ["afternoon", "بعد الظهر", ""], ["evening", "المساء", ""], ["night", "الليل", ""]], opt: true }
    ] },
    { id: "money", title: "وضعك المالي", why: "حتى نعرض لك الأرقام الصحيحة. ما نطلب أرقام حسابات ولا بيانات بنكية، وتكدر تتخطى أي سؤال.", fields: [
      { k: "incomeKinds", type: "chips", multi: true, label: "من وين دخلك؟", opts: [["gov_salary", "راتب حكومي", ""], ["private_salary", "راتب خاص", ""], ["clinic", "دخل عيادة", ""], ["freelance", "عمل حر", ""], ["business", "مشروع تجاري", ""], ["daily", "دخل يومي أو أسبوعي", ""], ["none", "ما عندي دخل حالياً", "—"]], opt: true },
      { k: "salary", type: "money", label: "الراتب الشهري بالدينار (اختياري)", opt: true, showIf: function (a) { return has(a.incomeKinds, "gov_salary") || has(a.incomeKinds, "private_salary"); } },
      { k: "payDay", type: "number", label: "يوم استلام الراتب من الشهر (1-31)", opt: true, min: 1, max: 31, showIf: function (a) { return has(a.incomeKinds, "gov_salary") || has(a.incomeKinds, "private_salary"); } },
      { k: "commitments", type: "chips", multi: true, label: "شنو عندك من التزامات؟", opts: [["rent", "إيجار", ""], ["installment", "أقساط", ""], ["debt", "ديون", ""], ["generator", "مولدة أهلية", ""], ["internet", "إنترنت", ""], ["electricity", "كهرباء", ""], ["family", "التزامات عائلية", ""], ["house", "مصروف البيت", ""], ["study", "دراسة وجامعة", ""]], opt: true }
    ] },
    { id: "spend", title: "نمط الإنفاق", why: "حتى نركّز على التصنيفات اللي تهمك.", fields: [
      { k: "areas", type: "chips", multi: true, label: "أهم مجالات صرفك", opts: [["food", "الطعام", ""], ["fuel", "البنزين", ""], ["home", "البيت", ""], ["study", "الدراسة", ""], ["health", "الصحة", ""], ["family", "العائلة", ""], ["fun", "الترفيه", ""], ["clothes", "الملابس", ""]], opt: true },
      { k: "tracking", type: "chips", label: "هل تسجل مصروفاتك هسه؟", opts: [["yes", "نعم", ""], ["sometimes", "أحياناً", ""], ["no", "لا", ""]], opt: true },
      { k: "wantSave", type: "chips", label: "هل عندك هدف ادخار؟", opts: [["yes", "نعم", ""], ["no", "لا", ""]], opt: true },
      { k: "wantReduce", type: "chips", label: "تريد تقلل مصروفاتك؟", opts: [["yes", "نعم", ""], ["no", "لا", ""]], opt: true }
    ] },
    { id: "goals", title: "شنو تريد تغيّر بحياتك؟", why: "اختر اللي يهمك، وتكدر تغيّره بعدين.", fields: [
      { k: "goals", type: "chips", multi: true, label: "أهدافك", opts: [["time", "تنظيم الوقت", ""], ["productivity", "زيادة الإنتاجية", ""], ["study", "النجاح بالدراسة", ""], ["work", "تطوير العمل", ""], ["finance", "تحسين وضعي المالي", ""], ["saving", "الادخار", ""], ["spending", "تقليل المصروفات", ""], ["sport", "الرياضة", ""], ["family", "تنظيم الحياة العائلية", ""], ["habits", "بناء عادات جديدة", ""]], opt: true }
    ] },
    { id: "prefs", title: "كيف تحب يدير دَفترك يومك؟", why: "هذي تفضيلات تُحفظ الآن. التذكيرات والتقارير نفسها تتفعّل بمراحل لاحقة، ولن ننبّهك بشي قبل ما نبنيه.", fields: [
      { k: "prefs", type: "chips", multi: true, label: "اختر اللي يناسبك", opts: [["morning", "تذكير صباحي", ""], ["evening", "مراجعة نهاية اليوم", ""], ["weekly", "تقرير أسبوعي", ""], ["spend", "متابعة المصروفات", ""], ["commit", "تنبيهات الالتزامات", ""], ["ai", "مساعد يقترح تنظيم اليوم", ""]], opt: true }
    ] }
  ];
  function has(a, v) { return Array.isArray(a) && a.indexOf(v) !== -1; }

  E.onboarding = function (setup, startStep) {
    var a = app(); D.shell.unmount();
    setup = setup || {}; var ans = setup.answers || {}; var step = Math.max(-1, Math.min(startStep === undefined ? (setup.step === undefined ? -1 : setup.step) : startStep, STEPS.length - 1));
    var root = el("div", { class: "onb page-in" }); a.appendChild(root);
    function persist(done) { setup.answers = ans; setup.step = step; return D.db.saveSetup(setup, done, ans.name !== undefined ? (ans.name || "").trim() : undefined, occupation()); }
    function occupation() { var r = ans.roles || []; if (!r.length) return null; return r.length > 1 ? "multi_income" : r[0]; }
    function later() { try { sessionStorage.setItem("dafter-skip-setup", "1"); } catch (e) {} persist(false).then(D.boot, D.boot); }
    function draw() {
      root.textContent = "";
      if (step < 0) {
        root.appendChild(el("div", { class: "onb-in" }, [el("h1", { text: "خلّينا نتعرف على حياتك" }), el("p", { class: "muted", text: "حتى نرتب دفتر يناسبك، نحتاج نعرف شوية تفاصيل عن يومك وأهدافك." }),
          el("div", { class: "stack" }, [el("button", { class: "btn primary", type: "button", text: "ابدأ رحلتك", onclick: function () { step = 0; draw(); } }), el("button", { class: "btn quiet", type: "button", text: "أكمل لاحقاً", onclick: later })])]));
        return;
      }
      var s = STEPS[step];
      root.appendChild(el("div", { class: "prog", role: "progressbar", "aria-valuemin": "1", "aria-valuemax": String(STEPS.length), "aria-valuenow": String(step + 1), "aria-label": "تقدم الإعداد" }, [el("div", { style: "width:" + Math.round(((step + 1) / STEPS.length) * 100) + "%" })]));
      root.appendChild(el("div", { class: "muted small", text: "الخطوة " + (step + 1) + " من " + STEPS.length }));
      var box = el("div", { class: "onb-in" }, [el("h1", { text: s.title }), el("p", { class: "why", text: "ليش نسأل؟ " + s.why })]);
      var form = el("form", { class: "stack", onsubmit: function (e) { e.preventDefault(); next(); } });
      function build() {
        form.textContent = "";
        s.fields.forEach(function (f) {
          if (f.showIf && !f.showIf(ans)) return;
          var wrap = el("div", null, [el("label", { for: "f_" + f.k, text: f.label })]);
          if (f.type === "chips") {
            var g = el("div", { class: "chips", role: f.multi ? "group" : "radiogroup", "aria-label": f.label });
            f.opts.forEach(function (o) {
              var on = f.multi ? has(ans[f.k], o[0]) : ans[f.k] === o[0];
              g.appendChild(el("button", { class: "chip" + (on ? " on" : ""), type: "button", "aria-pressed": String(on), onclick: function () {
                if (f.multi) { var cur = (ans[f.k] || []).slice(), i = cur.indexOf(o[0]); if (i >= 0) cur.splice(i, 1); else cur.push(o[0]); ans[f.k] = cur; }
                else ans[f.k] = ans[f.k] === o[0] ? undefined : o[0];
                build();
              } }, [chipIcon(f.k, o[0]), document.createTextNode(o[1])]));
            });
            wrap.appendChild(g);
          } else {
            var money = f.type === "money";
            var inp = el("input", { id: "f_" + f.k, type: money ? "text" : f.type, placeholder: f.ph || null, min: f.min, max: f.max, inputmode: f.type === "number" || money ? "numeric" : null, autocomplete: money ? "off" : null, class: f.type === "text" ? null : "num", value: ans[f.k] === undefined || ans[f.k] !== ans[f.k] ? "" : money ? D.fmt(ans[f.k]) : String(ans[f.k]) });
            if (money) D.amount.field(inp);
            inp.addEventListener("input", function () { ans[f.k] = money ? (inp.value.trim() === "" ? undefined : inp.num()) : f.type === "number" ? (inp.value === "" ? undefined : Number(D.amount.digits(inp.value))) : inp.value; });
            wrap.appendChild(inp);
          }
          form.appendChild(wrap);
        });
      }
      build(); box.appendChild(form);
      var last = step === STEPS.length - 1;
      box.appendChild(el("div", { class: "stack", style: "margin-top:20px" }, [
        el("button", { class: "btn primary", type: "button", text: last ? "خلّص وافتح دفترك" : "التالي", onclick: next }),
        el("div", { class: "row2" }, [el("button", { class: "btn secondary", type: "button", text: "رجوع", onclick: function () { persist(false); step--; draw(); } }), el("button", { class: "btn quiet", type: "button", text: "تخطَّ هذه الخطوة", onclick: skip })]),
        el("button", { class: "btn quiet sm", type: "button", text: "أكمل لاحقاً", onclick: later })
      ]));
      root.appendChild(box);
      var first = form.querySelector("input"); if (first && !D.reduceMotion()) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) {} }, 60);
    }
    function skip() { persist(false); step++; if (step >= STEPS.length) return finish(); draw(); }
    function next() {
      if (step === 0 && !(ans.name || "").trim()) return D.msg(root.querySelector(".onb-in"), "اكتب اسمك، أو اضغط تخطَّ.", true);
      if (ans.payDay !== undefined && (ans.payDay < 1 || ans.payDay > 31)) return D.msg(root.querySelector(".onb-in"), "يوم الراتب يكون من 1 إلى 31.", true);
      if (ans.salary !== undefined && !(ans.salary > 0)) { var si = D.$("f_salary"); return D.msg(root.querySelector(".onb-in"), (si && si.bad && si.bad()) || "الراتب لازم يكون رقماً موجباً.", true); }
      persist(false); step++; if (step >= STEPS.length) return finish(); draw();
    }
    function finish() {
      var jobs = [];
      if (ans.salary > 0 && !setup.salaryCreated) {
        jobs.push(D.db.insert("income_sources", { name: has(ans.incomeKinds, "gov_salary") ? "راتب حكومي" : "راتب", kind: has(ans.incomeKinds, "gov_salary") ? "gov_salary" : "private_salary", frequency: "monthly", expected_amount: ans.salary, pay_day: ans.payDay || null }).then(function () { setup.salaryCreated = true; }));
      }
      setup.answers = ans; setup.step = STEPS.length - 1;
      Promise.all(jobs).then(function () { return persist(true); }).then(function () { try { sessionStorage.removeItem("dafter-skip-setup"); } catch (e) {} D.go("/"); D.boot(); })
        .catch(function (x) { D.msg(root.querySelector(".onb-in"), "ما انحفظ: " + x.message, true); });
    }
    draw();
  };
})(window);
