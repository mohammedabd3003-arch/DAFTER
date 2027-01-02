(function (W) {
  "use strict";
  var D = W.Dafter, B = D.el;
  D.state = { setup: {}, name: "", done: null };
  var R = D.route;
  R("/", { title: "الرئيسية", nav: "home", view: function () { return D.homeView(); } });
  R("/customize", { title: "تخصيص الرئيسية", nav: "home", parent: "/", parentTitle: "الرئيسية", view: function () { return D.customizeView(); } });
  R("/daily", { title: "يومي", nav: "daily", view: function (p, q) { return D.dailyView(p, q); } });
  R("/daily/new", { title: "مهمة جديدة", nav: "daily", parent: "/daily", parentTitle: "يومي", view: function (p, q) { return D.newTaskView(q); } });
  R("/daily/:id", { title: "تفاصيل المهمة", nav: "daily", parent: "/daily", parentTitle: "يومي", view: function (p) { return D.taskView(p); } });
  R("/money", { title: "ماليتي", nav: "money", view: function () { return D.moneyView(); } });
  R("/money/expenses", { title: "المصروفات", nav: "money", parent: "/money", parentTitle: "ماليتي", view: function (p, q) { return D.expensesView(p, q); } });
  R("/money/expenses/:id", { title: "تفاصيل المصروف", nav: "money", parent: "/money/expenses", parentTitle: "المصروفات", view: function (p) { return D.expenseView(p); } });
  R("/scan", { title: "تصوير فاتورة", nav: "money", parent: "/money", parentTitle: "الفلوس", view: function (p, q) { return D.scanPage(p, q); } });
  R("/notifications", { title: "التنبيهات", nav: "account", parent: "/account", parentTitle: "حسابي", view: function () { return D.pushView(); } });
  R("/more", { title: "المزيد", nav: "more", view: function () { return D.moreView(); } });
  R("/family", { title: "عائلتي", nav: "family", view: function () { return D.familyView(); } });
  R("/family/tasks", { title: "مسؤوليات البيت", nav: "family", parent: "/family", parentTitle: "عائلتي", view: function () { return D.familyTasksView(); } });
  R("/family/tasks/pick", { title: "اختر مهامك", nav: "family", parent: "/family/tasks", parentTitle: "مسؤوليات البيت", view: function () { return D.familyPickView(); } });
  R("/family/review", { title: "مراجعة الأسبوع", nav: "family", parent: "/family", parentTitle: "عائلتي", view: function () { return D.familyReviewView(); } });
  R("/family/calendar", { title: "تقويم العائلة", nav: "family", parent: "/family", parentTitle: "عائلتي", view: function (p, q) { return D.familyCalendarView(p, q); } });
  R("/family/money", { title: "مصاريف الأولاد", nav: "family", parent: "/family", parentTitle: "عائلتي", view: function (p, q) { return D.familyMoneyView(p, q); } });
  R("/family/member/:id", { title: "ملف", nav: "family", parent: "/family", parentTitle: "عائلتي", view: function (p) { return D.familyMemberView(p); } });
  R("/calc", { title: "حاسبة العلاوة والترفيع", nav: "more", parent: "/career", parentTitle: "مسيرتي الوظيفية", view: function () { return D.calcView(); } });
  R("/career", { title: "مسيرتي الوظيفية", nav: "more", parent: "/", parentTitle: "الرئيسية", view: function () { return D.careerView(); } });
  R("/duty", { title: "دوامي", nav: "more", parent: "/", parentTitle: "الرئيسية", view: function (p, q) { return D.dutyView(p, q); } });
  R("/tomorrow", { title: "ترتيب باچر", nav: "more", parent: "/", parentTitle: "الرئيسية", view: function () { return D.tomorrowView(); } });
  R("/study", { title: "دراستي", nav: "study", parent: "/", parentTitle: "الرئيسية", view: function () { return D.studyView(); } });
  R("/work", { title: "شغلي", nav: "work", parent: "/", parentTitle: "الرئيسية", view: function () { return D.workView(); } });
  R("/nasi", { title: "ناسي وأهلي", nav: "nasi", view: function (p, q) { return D.nasiView(p, q); } });
  R("/nasi/new", { title: "شخص جديد", nav: "nasi", parent: "/nasi", parentTitle: "ناسي وأهلي", view: function (p, q) { return D.nasiNewView(p, q); } });
  R("/nasi/:id", { title: "الشخص", nav: "nasi", parent: "/nasi", parentTitle: "ناسي وأهلي", view: function (p) { return D.nasiPersonView(p); } });
  R("/goals", { title: "أهدافي", nav: "goals", view: function () { return D.goalsView(); } });
  R("/goals/new", { title: "هدف جديد", nav: "goals", parent: "/goals", parentTitle: "أهدافي", view: function () { return D.goalNewView(); } });
  R("/goals/:id", { title: "الهدف", nav: "goals", parent: "/goals", parentTitle: "أهدافي", view: function (p) { return D.goalView(p); } });
  R("/privacy", { title: "الخصوصية", nav: "account", parent: "/account", parentTitle: "حسابي", view: function () { return D.privacyView(); } });
  R("/calendar", { title: "التقويم", nav: "calendar", view: function (p, q) { return D.calendarPage(p, q); } });
  R("/money/calendar", { title: "التقويم", nav: "calendar", view: function (p, q) { setTimeout(function () { var qs = []; for (var k in q) qs.push(k + "=" + encodeURIComponent(q[k])); location.replace("#/calendar" + (qs.length ? "?" + qs.join("&") : "")); }, 0); return D.el("div"); } });
  R("/money/income", { title: "الدخل", nav: "money", parent: "/money", parentTitle: "ماليتي", view: function () { return D.incomeView(); } });
  R("/money/income/new", { title: "مصدر جديد", nav: "money", parent: "/money/income", parentTitle: "الدخل", view: function () { return D.newSourceView(); } });
  R("/money/income/receive", { title: "تسجيل استلام", nav: "money", parent: "/money/income", parentTitle: "الدخل", view: function () { return D.receiveView(); } });
  R("/money/commitments", { title: "الالتزامات", nav: "money", parent: "/money", parentTitle: "ماليتي", view: function (p, q) { return D.commitmentsView(p, q); } });
  R("/money/commitments/new", { title: "التزام جديد", nav: "money", parent: "/money/commitments", parentTitle: "الالتزامات", view: function (p, q) { return D.newCommitmentView(p, q); } });
  R("/money/commitments/:id", { title: "تفاصيل الالتزام", nav: "money", parent: "/money/commitments", parentTitle: "الالتزامات", view: function (p) { return D.commitmentView(p); } });
  R("/money/planned", { title: "المخطط لها", nav: "money", parent: "/money", parentTitle: "ماليتي", view: function (p, q) { return D.plannedView(p, q); } });
  R("/money/budgets", { title: "الميزانيات", nav: "money", parent: "/money", parentTitle: "ماليتي", view: function (p, q) { return D.budgetsView(p, q); } });
  R("/account", { title: "حسابي", nav: "account", view: function () { return D.accountView(); } });

  function welcomed() { try { return localStorage.getItem("dafter-welcomed") === "1"; } catch (e) { return false; } }
  function skipped() { try { return sessionStorage.getItem("dafter-skip-setup") === "1"; } catch (e) { return false; } }
  function splash() {
    var seen = false; try { seen = sessionStorage.getItem("dafter-splash") === "1"; sessionStorage.setItem("dafter-splash", "1"); } catch (e) {}
    if (seen || D.reduceMotion()) return;
    var sp = D.el("div", { class: "splash", "aria-hidden": "true" }, [D.el("h1", null, [D.el("span", { class: "wd", text: "نرتّبها" }), D.el("span", { class: "wd", text: "سوا" })])]);
    document.body.appendChild(sp); setTimeout(function () { sp.remove(); }, 1700);
  }
  /* no answer from the server while opening: the simple screen that can still record an expense */
  function noNet(x) { var l = D.outbox.last(); if (!D.LIVE || !D.unsure(x) || !l || (D.user && D.user.id !== l.id)) return false; D.offline.open(); return true; }
  function enter() {
    (D.LIVE ? D.outbox.limit(D.db.loadSetup(), 12000) : D.db.loadSetup()).then(function (s) {
      if (D.LIVE) { D.outbox.remember(D.user.id, s.name); D.offline.ready(); }
      D.state = { setup: s.setup || {}, name: s.name, done: s.done };
      if (!s.done && !D.state.setup.skipped && !skipped()) return D.identity.start(D.state.setup);
      D.shell.mount(); D.render(); splash();
    }).catch(function (x) { if (noNet(x)) return; D.$("app").textContent = ""; D.$("app").appendChild(D.errBox(x, D.boot)); });
  }
  D.boot = function () {
    if (!D.LIVE) { if (!welcomed()) return D.entry.welcome(); return enter(); }
    D.outbox.limit(D.sb.auth.getSession(), 12000).then(function (r) {
      /* an expired sign-in that could not be renewed without net is not a sign-out */
      if (r.error && !(r.data && r.data.session) && D.outbox.last() && (D.unsure(r.error) || /retryable/i.test(r.error.name || ""))) return D.offline.open();
      D.user = r.data && r.data.session ? r.data.session.user : null;
      D.booted = true; cleanAuthUrl(); if (D.recovering) return D.entry.recovery();
      var note = D.authNotice; D.authNotice = null;
      if (!D.user) {
        var pend = D.entry.pending && D.entry.pending();
        if (pend && !note) return D.entry.code(pend, "in");          // came back from the email/WhatsApp app: keep the code screen
        return (welcomed() || note) ? D.entry.auth("in", note) : D.entry.welcome();
      }
      enter();
    }).catch(function (x) { if (noNet(x)) return; D.$("app").textContent = ""; D.$("app").appendChild(D.errBox(x, D.boot)); });
  };
  /* tokens or errors that Supabase put in the address after an email link must never reach the router (that was the blank/404 page) */
  function cleanAuthUrl() {
    var h = location.hash || "", q = location.search || "";
    if (/(^#|&)(access_token|refresh_token|error|error_code|type)=/.test(h) || /[?&](error|error_code|code)=/.test(q)) {
      try { history.replaceState(null, "", location.pathname + "#/"); } catch (e) { location.hash = "#/"; }
    }
  }
  function start() {
    var bad = D.authx && D.authx.urlError(location.hash, location.search);
    if (bad) { D.authNotice = bad; cleanAuthUrl(); }
    D.boot();
  }
  if (D.LIVE && W.NR_STORED) D.offline.open();      // sw.js gave the copy kept on this phone: it may be old, so it never talks to the server
  else if (D.LIVE) {
    var s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
    var slow = setTimeout(function () { if (!D.sb && D.outbox.last()) D.offline.open(); }, 12000);      // neither loaded nor refused
    s.onload = function () {
      clearTimeout(slow); if (D.offlineMode) return;
      /* the session is kept on the phone and refreshed by itself: no code every time the app opens */
      D.sb = W.supabase.createClient(D.cfg.SUPABASE_URL, D.cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      D.sb.auth.onAuthStateChange(function (ev, session) {
        if (ev === "PASSWORD_RECOVERY") { D.recovering = true; if (D.booted) D.entry.recovery(); return; }
        if (ev === "TOKEN_REFRESHED" || ev === "USER_UPDATED") { if (session) D.user = session.user; return; }
        /* session ended by itself (expired / revoked on another device), not by the logout button */
        if (ev === "SIGNED_OUT" && D.booted && D.user && !D.signingOut) { D.forgetMoneyChoice(); D.outbox.forget(); D.user = null; D.entry.auth("in", "انتهت جلسة الدخول. ادخل مرة ثانية."); }
      });
      start();
    };
    s.onerror = function () { clearTimeout(slow); if (D.offlineMode) return; if (D.outbox.last()) return D.offline.open(); D.$("app").textContent = "تعذّر تحميل مكتبة Supabase. تأكد من الإنترنت."; };
    document.head.appendChild(s);
  } else start();
})(window);
