(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var DEFAULT_HIDDEN = ["glance", "myday", "recent", "upcoming", "insight", "finance", "overview", "family"];
  var TILE4 = [["goals", "أهدافي"], ["safe", "تكدر تصرف اليوم"], ["upcoming", "القادم هذا الأسبوع"]];
  var SECTIONS = [["tiles", "البطاقة الكبيرة والمربعات (حسب طبيعة حياتك)"], ["now", "شنو عندك اليوم؟ (وترتيب باچر بالمسا)"], ["mine", "على مقاسك (حسب طبيعة حياتك)"], ["duty", "دوامي ووظيفتي (الدوام والعلاوات)"], ["study", "دراستي (للطلاب)"], ["work", "شغلي (للكاسب والعمل الحر)"], ["plan", "جدولة المهام (عاجلة، العمل، البيت)"], ["nasi", "ناسي وأهلي (منو ينطر اتصالك)"], ["finance", "ملخص مالي"], ["safe", "تكدر تصرف اليوم"], ["overview", "اليوم"], ["weekly", "ملخص الأسبوع"], ["goals", "أهدافي"], ["family", "عائلتي"], ["glance", "حياتي بنظرة"], ["myday", "يومي"], ["recent", "آخر النشاط"], ["upcoming", "القادم"], ["insight", "ملاحظة من نرتّبها"]];
  D.SECTIONS = SECTIONS;
  /* one place decides order and visibility, for the page itself and for the customise page */
  D.homeLayout = function (setup) { return D.identity.layout(setup, SECTIONS.map(function (s) { return s[0]; }), DEFAULT_HIDDEN); };
  var CATL = { work: "عمل", study: "دراسة", home: "منزل", family: "عائلة", health: "صحة", projects: "مشاريع", personal: "شخصي" };
  D.TASKCAT = CATL;
  var SECK = { now: ["sun", "butter"], duty: ["briefcase", "sage"], study: ["cap", "sky"], work: ["store", "orange"], nasi: ["nasi", "rose"], finance: ["money", "sage"], safe: ["sparkle", "butter"], today: ["daily", "sky"], weekly: ["calendar", "butter"], goals: ["target", "lavender"], family: ["users", "rose"], glance: ["grid", "rose"], myday: ["daily", "sky"], recent: ["receipt", "orange"], upcoming: ["calendar", "teal"], insight: ["sparkle", "lavender"] };
  function sec(title, link, kids, cls) {
    var k = SECK[cls], badge = k ? el("span", { class: "cbadge k-" + k[1] + " sec-b", "aria-hidden": "true" }, [D.icon(k[0], 18)]) : null;
    return el("section", { class: "blk " + (cls || "") + (k ? " k-" + k[1] : ""), "aria-label": title }, [el("div", { class: "blk-h" }, [el("div", { class: "blk-t" }, [badge, el("h2", { class: "h2", text: title })].filter(Boolean)), link ? el("a", { class: "more", href: "#" + link[0] }, [document.createTextNode(link[1]), D.icon("chev", 16)]) : null].filter(Boolean))].concat(kids));
  }
  function has(a, v) { return Array.isArray(a) && a.indexOf(v) !== -1; }
  function isOpen(t) { return t.status === "todo" || t.status === "in_progress"; }
  D.isOpen = isOpen;

  function load() {
    var ms = D.monthStart(), from = D.addDays(D.now().ymd, -42); if (D.cycle.mode() === "pay") from = D.addDays(from, -33); if (from > ms) from = ms;      // a late salary period can be older than a month
    return Promise.all([D.db.all("tasks"), D.db.all("expenses", { gte: ["spent_on", from] }), D.db.all("income_transactions"), D.db.all("income_sources"), D.db.categories(), D.db.all("commitments"), D.db.all("commitment_payments"), D.db.all("planned_expenses"), D.db.all("debt_payments").catch(function () { return []; }), D.db.all("savings_goals").catch(function () { return []; }), D.db.all("savings_contributions").catch(function () { return []; }), D.db.all("household_tasks").catch(function () { return []; }), D.db.all("family_members").catch(function () { return []; }), D.db.all("member_subjects").catch(function () { return []; }), D.db.all("contacts").catch(function () { return []; }), D.db.all("contact_logs", { gte: ["logged_on", D.addDays(D.now().ymd, -70)] }).catch(function () { return []; }), D.kidsNear(), D.careerHome(), D.studyHome()]).then(function (r) {
      var cats = {}; r[4].forEach(function (c) { cats[c.id] = c.name; });
      var sp = D.earn.split(r[1]);      // exp: personal only; expAll: everything that left the pocket
      var per = D.cycle.of({ income: r[2], expenses: r[1], commitments: r[5], commitmentPayments: r[6], planned: r[7], debtPayments: r[8] }, r[3], D.now().ymd);      // the month, or salary to salary
      return { per: per, tasks: r[0], exp: sp.personal, biz: sp.business, expAll: r[1], study: r[18], inc: r[2], src: r[3], cats: cats, ms: ms, today: D.now().ymd, cm: r[5], cp: r[6], pl: r[7], dp: r[8], sg: r[9] || [], sc: r[10] || [], ht: r[11] || [], fm: r[12] || [], fs: r[13] || [], contacts: r[14] || [], logs: r[15] || [], fe: r[16] || [], career: r[17] };
    });
  }

  D.homeData = load;      // «خلّينا نرتّب باچر» reads the same data

  function smartBar() {
    var inp = el("input", { type: "text", id: "smartIn", placeholder: "اكتب: بنزين 25 الف", "aria-label": "إدخال ذكي", autocomplete: "off" }), out = el("div", { class: "smart-out" });
    function run() {
      var t = inp.value.trim(); if (!t) return;
      D.smartCtx().then(function (ctx) {
        var dr = D.smart.classify(t, ctx);
        out.replaceChildren(D.smartCard(dr, ctx, function () { out.textContent = ""; inp.value = ""; D.render(); }, function () { out.textContent = ""; }));
      }).catch(function (e) { D.toast("ما كدرت أحلل: " + e.message, true); });
    }
    var form = el("form", { class: "smartbar", role: "search", onsubmit: function (e) { e.preventDefault(); run(); } }, [D.icon("plus", 18), inp, el("a", { class: "btn quiet sm", href: "#/scan", id: "homeScan", "aria-label": "تصوير فاتورة" }, [D.icon("camera", 18)]), el("button", { class: "btn primary sm", type: "submit", text: "فهِّم" })]);
    return el("div", { class: "smartwrap" }, [form, out]);
  }

  /* Today's task completion ring (hidden when nothing is scheduled: no fake 0%) */
  function ringEl(pr) {
    if (!pr) return el("span", { class: "ring-none" });
    var R = 22, C = 2 * Math.PI * R, ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 56 56"); svg.setAttribute("width", "56"); svg.setAttribute("height", "56"); svg.setAttribute("aria-hidden", "true");
    [["ring-bg", 0], ["ring-fg", C * pr.pct / 100]].forEach(function (x) {
      var c = document.createElementNS(ns, "circle"); c.setAttribute("cx", "28"); c.setAttribute("cy", "28"); c.setAttribute("r", String(R)); c.setAttribute("fill", "none"); c.setAttribute("class", x[0]); c.setAttribute("stroke-width", "6");
      if (x[0] === "ring-fg") { c.setAttribute("stroke-linecap", "round"); c.setAttribute("stroke-dasharray", x[1].toFixed(2) + " " + C.toFixed(2)); c.setAttribute("transform", "rotate(-90 28 28)"); }
      svg.appendChild(c);
    });
    return el("a", { class: "ring", href: "#/daily", id: "dayRing", role: "img", "aria-label": "إنجاز اليوم " + pr.pct + "٪: " + pr.done + " من " + pr.total + " مهام", title: pr.done + " من " + pr.total + " مهام" }, [svg, el("span", { class: "ring-n num", text: pr.pct + "%" }), el("span", { class: "ring-l", text: "إنجاز اليوم" })]);
  }
  D.homeView = function () {
    var st = D.state, a = st.setup.answers || {}, name = st.name || a.name || "";
    return load().then(function (d) {
      var wrap = el("div", { class: "page-in home-page" }), strip = D.fx.strip();
      var day = D.taskDay(d.tasks); d.late = day.overdue.length;
      D._dayRing = ringEl(day.total ? { pct: day.pct, done: day.day.done.length, total: day.total } : null);
      wrap.appendChild(el("header", { class: "hello hello2" }, [
        el("div", { class: "brandrow" }, [el("span", { class: "brand" }, [el("img", { src: "public/brand/nr-mark-gold.svg", width: "34", height: "31", alt: "" }), el("span", { class: "brand-n", text: "نرتّبها" })]),
          el("a", { class: "bell", href: "#/notifications", "aria-label": "التنبيهات" }, [D.icon("bell", 20)])]),
        el("h1", null, [document.createTextNode(D.greet() + (name ? "، " + name : ""))])]));
      wrap.appendChild(strip);
      wrap.appendChild(smartBar());
      var inv = D.identity.invite(st); if (inv) wrap.appendChild(inv);
      var L = D.homeLayout(st.setup), order = L.order, hidden = L.hidden;
      d.kind = D.identity.main(a); d.custom = L.custom; d.fresh = !L.custom && !st.setup.home_all && D.identity.isNew(d);
      if (d.fresh) order = ["tiles"]; else if (!L.custom) order = order.filter(function (x) { return x !== "study" && x !== "work"; });      // the big card, or the card under it, shows them
      var n = 0, bento = el("div", { class: "bento" }); wrap.appendChild(bento);
      order.forEach(function (id) {
        if (hidden.indexOf(id) >= 0 || !B[id]) return;
        var node = B[id](d, a, st); if (node) { bento.appendChild(node); n++; }
      });
      if (d.fresh) wrap.appendChild(el("div", { class: "card stack fresh", id: "homeFresh" }, [el("p", { class: "muted", text: "باقي البطاقات تطلع هنا أول ما تضيف شي." }), el("button", { class: "btn secondary sm", type: "button", id: "homeAll", text: "شوف كل الأقسام", onclick: function (e) {
        var b = e.currentTarget, next = Object.assign({}, D.state.setup, { home_all: true }); b.disabled = true; D.db.saveSetup(next, false).then(function () { D.state.setup = next; D.render(); }).catch(function (x) { b.disabled = false; D.toast(D.friendly(x, "ما انحفظ"), true); });
      } })]));
      wrap.appendChild(el("p", { class: "center" }, [el("a", { class: "btn quiet sm", href: "#/customize" }, [D.icon("sliders", 18), document.createTextNode(" خصّص الصفحة الرئيسية")])]));
      return wrap;
    });
  };

  /* ---------- top tiles: finance / tasks / family / user's pick ---------- */
  function mt(cls, href, label, icon, body, id) {
    var attrs = { class: "mt " + cls, href: href }; if (id) attrs.id = id;
    return el("a", attrs, [el("span", { class: "mt-h" }, [el("span", { class: "mt-i", "aria-hidden": "true" }, [D.icon(icon, 16)]), el("span", { class: "mt-l", text: label })])].concat(body));
  }
  function bar(p, lbl) { return el("div", { class: "mt-bar", role: "progressbar", "aria-valuenow": String(p), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": lbl }, [el("i", { style: "width:" + Math.max(0, Math.min(100, p)) + "%" })]); }
  /* amounts: shown or hidden in one place (app/mask.js) */
  var mnum = D.mnum, money = D.mnum, eyeBtn = D.eyeBtn;
  /* the big card on top: this month's money over a Baghdad (day) / marshes (night) picture */
  function heroImg(d, a) {
    var w = D.words(d.src), hasInfo = d.src.length || d.inc.length || d.exp.length || (Array.isArray(a.incomeKinds) && a.incomeKinds.length && !has(a.incomeKinds, "none"));
    var box = el("section", { class: "hhero", "aria-label": "المتبقي هذا الشهر" });
    if (!hasInfo) {
      box.append(el("div", { class: "hh-top" }, [el("span", { class: "hh-l", text: "ماليتك" })]), el("a", { class: "hh-amt small-v", href: "#/money", text: w.start }), el("div", { class: "hh-foot" }, [el("span", { text: w.both })]));
      return box;
    }
    var m = d.per.m, cyc = D.cycle.line(d.per); if (cyc) box.setAttribute("aria-label", "المتبقي من راتبك");
    box.append(el("div", { class: "hh-top" }, [el("span", { class: "hh-l", text: d.per.pay ? "المتبقي من راتبك" : "المتبقي هذا الشهر" }), eyeBtn("hh-eye")]),
      el("a", { class: "hh-amt", href: "#/money", "aria-label": "تفاصيل ماليتي" }, [mnum(m.actualRemaining), el("small", { text: " د.ع" })]),
      el("div", { class: "hh-foot" }, [el("span", { class: "hh-in" }, [D.icon("up", 14), el("span", { text: " الدخل " }), mnum(m.received)]), el("i", { class: "hh-sep", "aria-hidden": "true" }),
        el("span", { class: "hh-out" }, [D.icon("down", 14), el("span", { text: " المصروف " }), mnum(m.totalOut)])]));
    if (cyc) box.insertBefore(cyc, box.lastChild);
    return box;
  }
  /* today's tasks as a real checklist, with the day ring. Late ones are one quiet link, not a pile. */
  function todayCard(d) {
    var list = D.todayTasks ? D.todayTasks(d.tasks, d.today) : [], done = list.filter(function (t) { return t.status === "done"; }).length;
    var card = el("section", { class: "today2", "aria-label": "مهام اليوم" }), ul = el("ul", { class: "t2-list" });
    list.slice(0, 4).forEach(function (t) {
      var isDone = t.status === "done";
      var li = el("li", { class: "t2" + (isDone ? " done" : "") + (+t.priority === 1 ? " imp" : "") });
      var tick = el("button", { class: "tp-tick", type: "button", role: "checkbox", "aria-checked": String(isDone), "aria-label": (isDone ? "رجّع " : "خلّصت ") + t.title }, [D.icon("check", 15)]);
      tick.addEventListener("click", function () {
        var now = t.status !== "done"; tick.disabled = true; li.classList.toggle("done", now); li.classList.add("pop");
        try { if (now && navigator.vibrate) navigator.vibrate(10); } catch (e) {}
        D.setTaskDone(t, now).then(function () { setTimeout(D.render, 420); }).catch(function (x) { tick.disabled = false; li.classList.toggle("done", !now); D.toast(D.friendly(x, "ما انحفظ"), true); });
      });
      li.append.apply(li, [tick, el("a", { class: "t2-t", href: "#/daily/" + t.id }, [el("span", { text: t.title }), t.scheduled_time && !isDone ? el("small", { class: "muted num", text: t.scheduled_time.slice(0, 5) }) : null].filter(Boolean)), +t.priority === 1 ? el("span", { class: "t2-star", "aria-label": "مهمّة" }, [D.icon("star", 15)]) : null].filter(Boolean));
      ul.appendChild(li);
    });
    card.append.apply(card, [el("div", { class: "t2-h" }, [el("h2", { text: "مهام اليوم" }), D._dayRing || null].filter(Boolean)),
      list.length ? ul : el("p", { class: "t2-empty" }, [document.createTextNode("اليوم فاضي. "), el("button", { class: "linkbtn", type: "button", onclick: function (e) { D.taskPanel(e.currentTarget); }, text: "ضيف مهمة" })]),
      list.length > 4 ? el("button", { class: "linkbtn t2-more", type: "button", onclick: function (e) { D.taskPanel(e.currentTarget); }, text: "+" + (list.length - 4) + " غيرها" }) : null,
      d.late ? el("a", { class: "t2-late", href: "#/daily?f=overdue" }, [D.icon("clock", 16), el("span", { class: "grow", text: "عندك " + d.late + " متأخرة" }), D.icon("chev", 14)]) : null].filter(Boolean));
    if (list.length) card.dataset.left = String(list.length - done);
    return card;
  }
  function tileNasi(d) {
    var c = d.contacts || [], N = D.nasi;
    if (!c.length || !N) return mt("nasi", "#/nasi", "ناسي", "nasi", [el("div", { class: "mt-v small-v", text: "ضيف ناسك" }), el("div", { class: "mt-s", text: "أهلك وأصدقائك" })]);
    var due = c.filter(function (x) { return N.isDue(N.status(x, d.logs || [], d.today)); }).length;
    return mt("nasi", "#/nasi", "ناسي", "nasi", [el("div", { class: "mt-v small-v", text: due ? due + " ينطرونك" : "كلهم تمام" }), el("div", { class: "mt-s", text: due ? "اضغط وشوفهم" : "عفية 💚" })]);
  }
  function tileTasks(d) {
    var ts = d.tasks.filter(function (t) { return t.scheduled_date === d.today && t.status !== "dropped"; }), done = ts.filter(function (t) { return t.status === "done"; }).length;
    var left = ts.filter(isOpen).sort(function (x, y) { return (x.scheduled_time || "99") < (y.scheduled_time || "99") ? -1 : (x.priority - y.priority); });
    if (!ts.length) return mt("task", "#/daily", "مهام اليوم", "daily", [el("div", { class: "mt-v small-v", text: "اليوم فاضي" }), el("div", { class: "mt-s", text: "أضف مهمة" })]);
    return mt("task", "#/daily", "مهام اليوم", "daily", [el("div", { class: "mt-v" }, [el("bdi", { dir: "ltr", class: "num", text: done + "/" + ts.length })]), bar(Math.round(done * 100 / ts.length), "إنجاز اليوم"), el("div", { class: "mt-s", text: left.length ? "التالي: " + left[0].title : "خلّصت كلشي" })]);
  }
  function tileFamily(d) {
    var f = D.familyTileInfo ? D.familyTileInfo(d) : { role: false };
    if (!f.role) return mt("fam", "#/family", "عائلتي", "users", [el("div", { class: "mt-v small-v", text: "رتّب البيت والدراسة" }), el("div", { class: "mt-s", text: "ابدأ" })], "homeFamStart");
    var head = f.reviewDue ? "وقت مراجعة الأسبوع" : f.lines.length ? f.lines[0] : "كلشي مرتب";
    return mt("fam t-family", f.reviewDue ? "#/family/review" : "#/family", "عائلتي", "users", [el("div", { class: "mt-v small-v", text: head }), el("div", { class: "mt-s", text: f.reviewDue && f.lines.length ? f.lines[0] : f.lines.length > 1 ? "و" + (f.lines.length - 1) + " غيرها" : "افتح عائلتي" })]);
  }
  function tileSafe(d, a) {
    var r = D.cycle.safe(d.per, d.exp, d.today);
    if (r.status === "late") return mt("safe", "#/money/income/receive", "تكدر تصرف اليوم", "sparkle", [el("div", { class: "mt-v small-v", text: "سجّل راتبك" }), el("div", { class: "mt-s", text: "موعده وصل" })]);
    if (r.status === "no_income") return mt("safe", "#/money/income/receive", "تكدر تصرف اليوم", "sparkle", [el("div", { class: "mt-v small-v", text: D.words(d.src).short }), el("div", { class: "mt-s", text: "حتى أحسبها لك" })]);
    return mt("safe " + r.status, "#/money", "تكدر تصرف اليوم", "sparkle", [el("div", { class: "mt-v" }, [money(Math.max(0, r.perDay)), el("small", { text: " د.ع" })]), el("div", { class: "mt-s", text: r.status === "ok" ? "ماشي زين" : r.status === "caution" ? "انتبه، صرفك اليوم عالي" : "التزاماتك أكبر من المتبقي" })]);
  }
  function tileGoals(d) {
    var list = (d.sg || []).map(function (g) { return { g: g, p: D.fin.goalProgress(g, d.sc, d.today) }; }).filter(function (x) { return x.p.status !== "done"; });
    if (!list.length) return mt("goal", "#/goals", "أهدافي", "target", [el("div", { class: "mt-v small-v", text: "ما عندك هدف" }), el("div", { class: "mt-s", text: "أضف هدف ادخار" })]);
    var x = list[0];
    return mt("goal", "#/goals/" + x.g.id, "أهدافي", "target", [el("div", { class: "mt-v" }, [el("bdi", { dir: "ltr", class: "num", text: x.p.pct + "%" })]), bar(x.p.pct, "تقدّم الهدف"), el("div", { class: "mt-s", text: x.g.name })]);
  }
  function tileUpcoming(d) {
    var t1 = D.addDays(d.today, 1), t7 = D.addDays(d.today, 7);
    var n = d.tasks.filter(function (t) { return isOpen(t) && t.scheduled_date >= t1 && t.scheduled_date <= t7; }).length + d.inc.filter(function (x) { return (x.status === "expected" || x.status === "due") && x.expected_date >= d.today && x.expected_date <= t7; }).length;
    return mt("up", "#/calendar", "القادم هذا الأسبوع", "calendar", [el("div", { class: "mt-v" }, [el("bdi", { dir: "ltr", class: "num", text: String(n) })]), el("div", { class: "mt-s", text: n ? "مهمة أو دخل متوقَّع" : "ما عندك شي قريب" })]);
  }

  var B = {
    tiles: function (d, a, st) {
      var t4 = ((st.setup.dashboard || {}).tile4) || "goals", fn = { goals: tileGoals, safe: function (x) { return tileSafe(x, a); }, upcoming: tileUpcoming }[t4] || tileGoals;
      var hasMoney = d.src.length || d.inc.length || d.exp.length || (Array.isArray(a.incomeKinds) && a.incomeKinds.length && !has(a.incomeKinds, "none"));
      if (d.fresh) return el("section", { class: "tiles span2 tiles2", "aria-label": "أول خطوة" }, [D.roleHome.first(d.kind)]);
      return el("section", { class: "tiles span2 tiles2", "aria-label": "ملخص سريع" }, [D.roleHome.hero(d.kind, d, hasMoney) || heroImg(d, a)].concat(D.roleHome.under(d.kind, d, d.custom), [D.identity.mainCard(a), todayCard(d), (function (l) { return el("div", { class: "minis" + (l.length === 4 ? " four" : "") }, l); })([fn(d), tileNasi(d), tileFamily(d), D.dutyTile(d.career, mt)].filter(Boolean))].filter(Boolean)));
    },
    now: function (d) { var c = D.dayCard(d); return c && sec("شنو عندك اليوم؟", null, [c], "now"); },
    mine: function (d, a) { return D.identity.card(d, a, d.custom ? [] : D.roleHome.said(d.kind)); },
    duty: function (d) { var c = D.dutyHome(d.career); return c && sec("دوامي ووظيفتي", ["/duty", "التقويم"], [c], "duty"); },
    study: function (d) { var c = D.studyHomeCard(d); return c && sec("دراستي", ["/study", "افتح"], [c], "study"); },
    work: function (d) { var c = D.workHome(d); return c && sec("شغلي", ["/work", "افتح"], [c], "work"); },
    overview: function (d, a) {
      var todays = d.tasks.filter(function (t) { return D.task.isToday(t, d.today, D.tz()); });
      var done = todays.filter(function (t) { return t.status === "done"; }).length, left = todays.filter(isOpen).sort(function (x, y) { return x.priority - y.priority; });
      var pct = todays.length ? Math.round(done / todays.length * 100) : 0, kids = [];
      if (!todays.length) kids.push(el("div", { class: "empty" }, [el("p", { text: "ما عندك مهام لليوم. أضف أول مهمة وابدأ." }), el("a", { class: "btn primary sm", href: "#/daily/new", text: "أضف مهمة" })]));
      else {
        var mins = left.reduce(function (s2, t) { return s2 + (t.estimated_minutes || 0); }, 0), rg = D.ring(pct, "نسبة الإنجاز " + pct + "%");
        kids.push(el("div", { class: "ov" }, [el("div", { class: "ringbox" }, [rg, el("span", { class: "ringnum num", text: pct + "%" })]), el("div", { class: "ov-t" }, [
          el("div", { class: "ov-big" }, [el("strong", { class: "num", text: done + "/" + todays.length }), document.createTextNode(" مهام مكتملة")]),
          el("div", { class: "muted small", text: left.length ? (mins ? "المتبقي يحتاج حوالي " + mins + " دقيقة" : left.length + " متبقية") : "خلّصت كل مهام اليوم" }),
          (has(a.roles, "student") || has(a.roles, "school_student")) ? el("div", { class: "muted small", text: "دراسة اليوم: " + todays.filter(function (t) { return t.category === "study"; }).length }) : null])]));
        if (left.length) kids.push(el("ul", { class: "rows" }, left.slice(0, 4).map(function (t) {
          return el("li", { class: "row" }, [el("button", { class: "tick", type: "button", "aria-label": "إكمال: " + t.title, "aria-pressed": "false", onclick: function () { D.setTaskDone(t, true).then(function () { D.toast("أحسنت ✓"); D.render(); }).catch(function (x) { D.toast("ما انحفظ: " + x.message, true); }); } }), el("a", { class: "grow", href: "#/daily/" + t.id }, [el("div", { class: "t", text: t.title }), el("div", { class: "m", text: [D.TASKCAT[t.category], t.scheduled_time ? t.scheduled_time.slice(0, 5) : ""].filter(Boolean).join(" · ") })])]);
        })));
      }
      return sec("اليوم", ["/daily", "كل المهام"], kids, "today");
    },
    /* جدولة المهام: three columns — عاجلة / العمل / البيت. Each task appears once (urgent wins). */
    nasi: function (d) { return sec("ناسي وأهلي", ["/nasi", "الكل"], [D.nasiHome(d)], "nasi"); },
    plan: function (d) {
      var today = d.today, tom = D.addDays(today, 1), open = d.tasks.filter(isOpen);
      function when(t) {
        if (!t.scheduled_date) return { text: "بدون موعد", cls: "" };
        if (t.scheduled_date < today) return { text: "متأخرة · " + D.shortDate(t.scheduled_date), cls: "late" };
        if (t.scheduled_date === today) return { text: "اليوم", cls: "now" };
        if (t.scheduled_date === tom) return { text: "باجر", cls: "" };
        return { text: D.shortDate(t.scheduled_date), cls: "" };
      }
      function byDate(a, b) { return (a.scheduled_date || "9999") < (b.scheduled_date || "9999") ? -1 : (a.scheduled_date || "9999") > (b.scheduled_date || "9999") ? 1 : (a.priority - b.priority); }
      var urgent = open.filter(function (t) { return D.isUrgent(t, today); }).sort(byDate);
      var rest = open.filter(function (t) { return !D.isUrgent(t, today); });
      var cols = [
        ["urgent", "عاجلة", "alert", urgent, "/daily/new?p=1", "ماكو شي عاجل 👌"],
        ["work", "العمل", "briefcase", rest.filter(function (t) { return D.taskGroup(t.category) === "work"; }).sort(byDate), "/daily/new?c=work", "ماكو مهام عمل"],
        ["home", "البيت", "home", rest.filter(function (t) { return D.taskGroup(t.category) === "home"; }).sort(byDate), "/daily/new?c=home", "ماكو مهام بيت"]
      ];
      var grid = el("div", { class: "plan-grid" }, cols.map(function (c) {
        var items = c[3];
        return el("div", { class: "plan-col", "data-k": c[0] }, [
          el("div", { class: "plan-h" }, [el("span", { class: "plan-ic" }, [D.icon(c[2], 16)]), el("a", { class: "plan-t", href: c[0] === "urgent" ? "#/daily?f=urgent" : "#/daily?f=all&g=" + c[0], text: c[1] }), el("b", { class: "num plan-n", text: String(items.length) }),
            el("a", { class: "plan-add", href: "#" + c[4], "aria-label": "أضف مهمة: " + c[1] }, [D.icon("plus", 16)])]),
          items.length ? el("ul", { class: "plan-list" }, items.slice(0, 5).map(function (t) {
            var w = when(t);
            return el("li", null, [
              el("button", { class: "tick", type: "button", "aria-label": "إكمال: " + t.title, "aria-pressed": "false", onclick: function () { D.setTaskDone(t, true).then(function () { D.toast("أحسنت ✓"); D.render(); }).catch(function (x) { D.toast("ما انحفظ: " + x.message, true); }); } }),
              el("a", { class: "plan-ti", href: "#/daily/" + t.id }, [el("span", { class: "plan-tt", text: t.title }), el("span", { class: "plan-w " + w.cls, text: w.text })])
            ]);
          }).concat(items.length > 5 ? [el("li", { class: "plan-more" }, [el("a", { href: c[0] === "urgent" ? "#/daily?f=urgent" : "#/daily?f=all&g=" + c[0], text: "+" + (items.length - 5) + " غيرها" })])] : [])) : el("p", { class: "plan-empty muted small", text: c[5] })
        ]);
      }));
      return sec("جدولة المهام", ["/daily?f=all", "كل المهام"], [grid], "plan");
    },
    safe: function (d, a) {
      var r = D.cycle.safe(d.per, d.exp, d.today), todaySpent = r.todaySpent;
      var card = el("section", { class: "safe " + r.status, "aria-label": "تكدر تصرف اليوم" });
      if (r.status === "late") { card.appendChild(el("span", { class: "label", text: "تكدر تصرف اليوم" })); card.appendChild(el("p", { class: "safe-m", text: D.cycle.lateText(d.per.c) + " من تسجّله أحسبلك حصة اليوم." })); card.appendChild(el("a", { class: "btn primary sm", href: "#/money/income/receive", text: "سجّل استلام راتبك" })); return card; }
      if (r.status === "no_income") { card.appendChild(el("span", { class: "label", text: "تكدر تصرف اليوم" })); card.appendChild(el("p", { class: "safe-m", text: d.per.pay ? "ما سجّلت راتبك لهالفترة، فما أكدر أحسب." : D.words(d.src).none })); card.appendChild(el("a", { class: "btn primary sm", href: "#/money/income/receive", text: D.words(d.src).add })); return card; }
      var big = mnum(Math.max(0, r.perDay), "safe-n");
      var msg = r.status === "negative" ? "التزاماتك ومخططاتك أكبر من المتبقي. قلّل المتغير أو انتظر دخل جاي." : r.status === "caution" ? "انتبه، اليوم صرفت ضعف معدلك." : null;
      card.appendChild(el("div", { class: "safe-h" }, [el("span", { class: "label", text: "تكدر تصرف اليوم" }), el("span", { class: "tag " + (r.status === "ok" ? "ok" : r.status === "caution" ? "wait" : "late"), text: r.status === "ok" ? "ماشي زين" : r.status === "caution" ? "انتبه" : "عجز" })]));
      card.appendChild(el("div", { class: "safe-row" }, [big, el("small", { text: "د.ع" })]));
      card.appendChild(msg ? el("p", { class: "safe-m", text: msg }) : D.mtext(function (f) { return "ماشي زين. صرفت اليوم " + f(todaySpent) + " د.ع."; }, "p", { class: "safe-m" }));
      card.appendChild(el("p", { class: "muted small", text: "من المتبقي المتوقع بعد الالتزامات والمخطط، موزّع على " + r.days + " يوم." }));
      return card;
    },
    family: function (d) { return D.familyHomeCard(d, sec); },
    goals: function (d) {
      if (!d.sg || !d.sg.length) return null;
      var list = d.sg.map(function (g) { return { g: g, p: D.fin.goalProgress(g, d.sc, d.today) }; }).filter(function (x) { return x.p.status !== "done"; }).slice(0, 3);
      if (!list.length) return null;
      var ul = el("ul", { class: "rows" }, list.map(function (x) {
        return el("li", { class: "row" }, [el("a", { class: "wk-a", href: "#/goals/" + x.g.id }, [el("span", { class: "grow" }, [el("div", { class: "t", text: x.g.name }), el("div", { class: "gbar", role: "progressbar", "aria-valuenow": String(x.p.pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "تقدّم الهدف" }, [el("i", { style: "width:" + x.p.pct + "%" })])]), el("bdi", { dir: "ltr", class: "num", text: x.p.pct + "%" })])]);
      }));
      return sec("أهدافي", ["/goals", "كل الأهداف"], [el("div", { class: "card", style: "margin-top:0;padding:8px 16px" }, [ul])], "goals");
    },
    weekly: function (d) {
      var w = D.fin.weeklySummary({ expenses: d.exp, tasks: d.tasks, commitments: d.cm, commitmentPayments: d.cp }, d.today, d.cats); if (!w.show) return null;
      var ul = el("ul", { class: "list wk" });
      w.items.forEach(function (i) {
        var t, ic = "list", col = "slate", href = null;
        if (i.type === "category_up") { t = function (f) { return i.name + " ارتفع " + i.pct + "٪ عن معدل آخر 4 أسابيع (" + f(i.amount) + " مقابل " + f(i.avg) + ")"; }; ic = "up"; col = "coral"; href = "#/money/expenses?cat=" + encodeURIComponent(i.category); }
        else if (i.type === "biggest") { t = function (f) { return "أكبر مصروف: " + f(i.amount) + " د.ع" + (i.description ? " — " + i.description : "") + " (" + i.name + ")"; }; ic = "cart"; col = "orange"; }
        else if (i.type === "tasks") { t = "أنجزت " + i.done + " من " + i.total + " مهام (" + i.pct + "٪)"; ic = "check"; col = "lavender"; href = "#/daily"; }
        else if (i.type === "commitment_due") { t = function (f) { return i.name + " يستحق " + D.shortDate(i.due_date) + ": " + f(i.amount) + " د.ع"; }; ic = "house"; col = "clay"; href = "#/money/commitments"; }
        var inner = [el("span", { class: "cbadge k-" + col }, [D.icon(ic, 16)]), typeof t === "function" ? D.mtext(t, "span", { class: "grow" }) : el("span", { class: "grow", text: t })];
        ul.appendChild(el("li", { class: "row" }, [href ? el("a", { class: "wk-a", href: href }, inner) : el("div", { class: "wk-a" }, inner)]));
      });
      return el("section", { class: "blk wkc" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "ملخص أسبوعك" }), el("span", { class: "muted small num", text: D.shortDate(w.window.from) + " ← " + D.shortDate(w.window.to) })]), ul]);
    },
    finance: function (d, a) {
      var hasIncomeInfo = d.src.length || d.inc.length || d.exp.length || (Array.isArray(a.incomeKinds) && a.incomeKinds.length && !has(a.incomeKinds, "none"));
      if (!hasIncomeInfo) return null;
      var m = d.per.m, c = { left: m.actualRemaining, received: m.received, spent: m.totalOut, pending: m.incomeExpected }, face = el("section", { class: "face", "aria-label": "ملخص المال هذا الشهر" });
      var month = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: D.tz(), month: "long" }).format(new Date());
      face.appendChild(el("span", { class: "ribbon", "aria-hidden": "true" }));
      face.appendChild(el("div", { class: "f-top" }, [el("span", { class: "f-label", text: d.per.pay ? "المتبقي من راتبك" : "المتبقي من المستلَم · " + month }), el("span", { class: "f-acts" }, [eyeBtn("hero-eye"), el("a", { class: "f-link", href: "#/money" }, [document.createTextNode("التفاصيل"), D.icon("chev", 16)])])]));
      var num = mnum(c.left);
      face.appendChild(el("div", { class: "f-amt" }, [num, el("small", { text: "د.ع" })]));
      if (m.received > 0 || m.totalOut > 0) face.appendChild(el("div", { class: "hero-bar" }, [el("div", { class: "prog" }, [el("div", { style: "width:" + Math.round(m.spentRatio * 100) + "%" })]), el("div", { class: "hero-bar-l" }, [el("span", { text: "صرفت " + Math.round(m.spentRatio * 100) + "% من المستلَم" })])]));
      var days = []; for (var i = 13; i >= 0; i--) { var dd = D.addDays(d.today, -i), v = 0; d.exp.forEach(function (x) { if (x.spent_on === dd) v += +x.amount; }); days.push(v); }
      if (days.filter(function (v) { return v > 0; }).length >= 2) face.appendChild(D.spark(days, "المصروف اليومي آخر ١٤ يوماً"));
      var pills = [el("div", { class: "pill in" }, [D.icon("down", 16), el("span", null, [el("small", { text: "مستلَم" }), mnum(c.received)])]), el("div", { class: "pill out" }, [D.icon("up", 16), el("span", null, [el("small", { text: "مصروف" }), mnum(c.spent)])])];
      if (c.pending > 0) pills.push(el("div", { class: "pill due" }, [D.icon("clock", 16), el("span", null, [el("small", { text: "متوقَّع (غير محتسب)" }), mnum(c.pending)])]));
      face.appendChild(el("div", { class: "pills" }, pills));
      if (c.received === 0 && d.src.length) face.appendChild(el("a", { class: "f-hint", href: "#/money/income/receive", text: D.words(d.src).add + " حتى يظهر المتبقي بدقة" }));
      var pd = a.payDay; if (d.per.pay) { if (d.per.c.state === "ok") face.appendChild(el("div", { class: "f-foot", text: "باقي " + D.cycle.days(d.per.c.days) + " على الراتب" })); else face.appendChild(el("div", { class: "f-foot", text: d.per.c.state === "late" ? D.cycle.lateText(d.per.c) : "ما مسجّل راتب لهالفترة" })); }
      else if (pd >= 1 && pd <= 31 && (has(a.incomeKinds, "gov_salary") || has(a.incomeKinds, "private_salary"))) {
        var day = +d.today.slice(8), left = pd >= day ? pd - day : null;
        face.appendChild(el("div", { class: "f-foot", text: left === null ? "راتبك الجاي بالشهر الجاي (يوم " + pd + ")" : left === 0 ? "اليوم موعد راتبك" : "باقي " + left + " يوم على الراتب" }));
      }
      return el("div", { class: "ledger span2" }, [el("div", { class: "sheet s3", "aria-hidden": "true" }), el("div", { class: "sheet s2", "aria-hidden": "true" }), face]);
    },
    glance: function (d) {
      var c = D.calc(d.exp, d.inc, d.ms); var ids = Object.keys(c.byCat); if (!ids.length) return null;
      ids.sort(function (x, y) { return c.byCat[y] - c.byCat[x]; });
      return sec("تفاصيل حياتك", ["/money/expenses", "كل المصروفات"], [el("div", { class: "glance" }, ids.slice(0, 6).map(function (id) {
        var n = d.cats[id] || "بدون تصنيف", share = c.spent ? Math.round(c.byCat[id] / c.spent * 100) : 0;
        return el("a", { class: "tile", href: "#/money/expenses?cat=" + encodeURIComponent(id), style: "--k:" + D.catColorVar(n) }, [el("div", { class: "tile-top" }, [D.catBadge(n, 20), el("span", { class: "share num", text: share + "%" })]), el("span", { class: "tn", text: n }), el("bdi", { dir: "ltr", class: "amt" }, [mnum(c.byCat[id])])]);
      }))], "glance-blk");
    },
    myday: function (d, a) {
      var ts = d.tasks.filter(function (t) { return t.scheduled_date === d.today && t.status !== "dropped"; });
      var rows = ts.map(function (t) { return { time: t.scheduled_time ? t.scheduled_time.slice(0, 5) : "", title: t.title, st: t.status === "done" ? "مكتملة" : "قادم", id: t.id }; });
      if (a.workStart) rows.push({ time: a.workStart, title: "الدوام / العمل", st: "", fixed: true });
      if (!rows.length) return null;
      rows.sort(function (x, y) { return (x.time || "99") < (y.time || "99") ? -1 : 1; });
      return sec("يومي", ["/daily", "فتح"], [el("ul", { class: "tl" }, rows.map(function (r) {
        return el("li", { class: r.st === "مكتملة" ? "done" : "" }, [el("span", { class: "tm num", text: r.time || "—" }), r.id ? el("a", { href: "#/daily/" + r.id, text: r.title }) : el("span", { text: r.title }), r.st ? el("span", { class: "tag", text: r.st }) : null]);
      }))]);
    },
    recent: function (d) {
      var items = [];
      d.expAll.forEach(function (x) { items.push({ ts: x.created_at, date: x.spent_on, what: x.description || "مصروف", cat: d.cats[x.category_id] || "", amt: -x.amount, st: "مسجَّل", href: "/money/expenses/" + x.id }); });
      d.inc.forEach(function (x) { if (x.status === "received") items.push({ ts: x.created_at, date: x.received_date, what: x.note || "دخل", cat: "", amt: +x.amount, st: "مستلَم", href: "/money/income" }); });
      d.tasks.forEach(function (x) { if (x.status === "done") items.push({ ts: x.updated_at || x.created_at, date: (x.updated_at || x.created_at || "").slice(0, 10), what: "أكملت: " + x.title, cat: CATL[x.category] || "", amt: 0, st: "مكتملة", href: "/daily/" + x.id }); });
      items.sort(function (p, q) { return String(q.ts) < String(p.ts) ? -1 : 1; }); items = items.slice(0, 6);
      var kids = items.length ? [tbl(["التاريخ", "النشاط", "التصنيف", "المبلغ", "الحالة"], items.map(function (i) {
        return { href: i.href, cells: [i.date ? D.shortDate(i.date) : "", i.what, i.cat, i.amt ? mnum(i.amt, "amt " + (i.amt > 0 ? "inc" : "exp"), { sign: true }) : "", i.st] };
      }))] : [el("div", { class: "empty", text: "ما أضفت شي بعد. اضغط ＋ لتسجل أول حركة." })];
      return sec("آخر النشاط", ["/money/expenses", "المصروفات"], kids);
    },
    upcoming: function (d) {
      var t1 = D.addDays(d.today, 1), t7 = D.addDays(d.today, 7);
      var ts = d.tasks.filter(function (t) { return isOpen(t) && t.scheduled_date >= t1 && t.scheduled_date <= t7; }).sort(function (x, y) { return x.scheduled_date < y.scheduled_date ? -1 : 1; }).slice(0, 5);
      var inc = d.inc.filter(function (x) { return (x.status === "expected" || x.status === "due") && x.expected_date >= d.today && x.expected_date <= t7; });
      if (!ts.length && !inc.length) return null;
      var rows = ts.map(function (t) { return el("li", { class: "item" }, [el("a", { href: "#/daily/" + t.id, class: "t", text: t.title }), el("span", { class: "m", text: D.shortDate(t.scheduled_date) })]); })
        .concat(inc.map(function (x) { return el("li", { class: "item" }, [el("span", { class: "t", text: "دخل متوقَّع: " + (x.note || "") }), el("span", { class: "m" }, [mnum(x.amount), document.createTextNode(" · " + D.shortDate(x.expected_date))])]); }));
      return sec("القادم (٧ أيام)", ["/daily?f=soon", "الكل"], [el("ul", { class: "list" }, rows)]);
    },
    insight: function (d) {
      var msg = null, link = null;
      var over = d.tasks.filter(function (t) { return isOpen(t) && t.scheduled_date && t.scheduled_date < d.today; }).length;
      var t1 = D.addDays(d.today, 1), tom = d.tasks.filter(function (t) { return isOpen(t) && t.scheduled_date === t1; }).length;
      var cur = {}, prev = {}, c7 = D.addDays(d.today, -6), p7 = D.addDays(d.today, -13);
      d.exp.forEach(function (x) { var k = x.category_id || ""; if (x.spent_on >= c7) cur[k] = (cur[k] || 0) + +x.amount; else if (x.spent_on >= p7) prev[k] = (prev[k] || 0) + +x.amount; });
      var best = null; Object.keys(cur).forEach(function (k) { if (prev[k] > 0 && cur[k] > prev[k] && (!best || cur[k] - prev[k] > cur[best] - prev[best])) best = k; });
      if (over) { msg = "عندك " + over + " مهام متأخرة. تريد تراجعها؟"; link = ["/daily?f=overdue", "راجعها"]; }
      else if (best) { msg = function (f) { return "مصروف " + (d.cats[best] || "بدون تصنيف") + " آخر ٧ أيام (" + f(cur[best]) + ") أعلى من الأسبوع اللي قبله (" + f(prev[best]) + ")."; }; link = ["/money/expenses?cat=" + encodeURIComponent(best), "شوف التفاصيل"]; }
      else if (tom) { msg = "عندك " + tom + " مهام باچر. رتّبها من هسه."; link = ["/daily?f=soon", "افتحها"]; }
      return sec("ملاحظة من نرتّبها", null, [typeof msg === "function" ? D.mtext(msg, "p") : el("p", { text: msg || "ما عندي ملاحظة هسه. كل ما تسجل أكثر، تظهر ملاحظات مبنية على بياناتك." }), msg ? el("div", { class: "muted small", text: "مبنية على بياناتك المسجَّلة (آخر ١٤ يوماً)، وليست توقعاً." }) : null, link ? el("a", { class: "btn secondary sm", href: "#" + link[0], text: link[1] }) : null], "insight");
    }
  };

  /* shared responsive table: table on desktop, cards on mobile */
  function tbl(heads, rows) {
    var t = el("table", { class: "tbl" }, [el("thead", null, [el("tr", null, heads.map(function (h) { return el("th", { scope: "col", text: h }); }))])]);
    var tb = el("tbody"); rows.forEach(function (r) {
      var tr = el("tr", { class: r.href ? "click" : "", tabindex: r.href ? "0" : null });
      r.cells.forEach(function (c, i) { var td = el("td", { "data-label": heads[i] }); if (c && c.nodeType) td.appendChild(c); else td.textContent = c === null || c === undefined ? "" : String(c); tr.appendChild(td); });
      if (r.href) { tr.addEventListener("click", function () { D.go(r.href); }); tr.addEventListener("keydown", function (e) { if (e.key === "Enter") D.go(r.href); }); }
      tb.appendChild(tr);
    }); t.appendChild(tb); return el("div", { class: "tbl-wrap" }, [t]);
  }
  D.table = tbl;

  /* customize page: show/hide and order. Until something is changed here, the suggested layout (roles + focus) is used. */
  D.customizeView = function () {
    var st = D.state, box = el("div", { class: "page-in" }), label = {}; SECTIONS.forEach(function (s) { label[s[0]] = s[1]; });
    function store(next) {
      var old = st.setup.dashboard; st.setup.dashboard = next; draw();
      return D.db.saveSetup(st.setup, false).then(function () { D.toast("انحفظ الترتيب"); }).catch(function (x) { st.setup.dashboard = old; draw(); D.toast("ما انحفظ: " + x.message, true); });
    }
    function draw(focus) {
      var cfg = st.setup.dashboard || {}, L = D.homeLayout(st.setup), order = L.order, hidden = L.hidden, tile4 = cfg.tile4 || "goals";
      function save(o, h, f) { store({ order: o, hidden: h, tile4: tile4, manual: true }); var b = f && box.querySelector(f); if (b) (b.disabled ? b.parentNode.querySelector("button:not([disabled])") : b).focus(); }
      /* study and work belong to their own roles: for others the row is not listed, and moving steps over it */
      var shown = order.filter(function (id) { return !(id === "study" && !D.isStudent()) && !(id === "work" && !D.isEarner()); });
      function move(i, by) { var id = shown[i], o = order.filter(function (x) { return x !== id; }); o.splice(o.indexOf(shown[i + by]) + (by > 0 ? 1 : 0), 0, id); save(o, hidden, '[data-id="' + id + '"] .' + (by < 0 ? "up" : "dn")); }
      box.textContent = ""; box.appendChild(el("h1", { text: "تخصيص الرئيسية" }));
      box.appendChild(el("p", { class: "muted", text: "أخفِ أو أظهر الأقسام ورتّبها. بعض الأقسام ما تظهر إلا إذا كانت عندك بيانات لها." }));
      box.appendChild(el("div", { class: "cz-note" }, [el("span", { class: "grow", id: "czState", text: L.custom ? "هذا ترتيبك إنت." : st.setup.identity_at ? "مرتّبة حسب طبيعة حياتك واهتماماتك." : "الترتيب الأساسي." }),
        L.custom ? el("button", { class: "btn quiet sm", type: "button", id: "czReset", text: "رجّع المقترح", onclick: function () { store({ tile4: tile4 }); } }) : null].filter(Boolean)));
      box.appendChild(el("ul", { class: "list cz" }, shown.map(function (id, i) {
        var on = hidden.indexOf(id) < 0;
        return el("li", { class: "item" + (on ? "" : " off"), "data-id": id }, [
          el("label", { class: "check", style: "margin:0" }, [el("input", { type: "checkbox", checked: on, onchange: function (e) { save(order, e.target.checked ? hidden.filter(function (h) { return h !== id; }) : hidden.concat(id), '[data-id="' + id + '"] input'); } }), document.createTextNode(" " + label[id])]),
          el("span", { class: "mv" }, [
            el("button", { class: "icbtn up", type: "button", disabled: i === 0, "aria-label": "تحريك لفوق: " + label[id], text: "↑", onclick: function () { move(i, -1); } }),
            el("button", { class: "icbtn dn", type: "button", disabled: i === shown.length - 1, "aria-label": "تحريك لتحت: " + label[id], text: "↓", onclick: function () { move(i, 1); } })])]);
      })));
      box.appendChild(el("h2", { class: "h2", style: "margin-top:20px", text: "المربع الرابع بالأعلى" }));
      box.appendChild(el("div", { class: "chips", role: "group", "aria-label": "اختر المربع الرابع" }, TILE4.map(function (o) { return el("button", { type: "button", class: "chip" + (tile4 === o[0] ? " on" : ""), "aria-pressed": String(tile4 === o[0]), text: o[1], onclick: function () { store(Object.assign({}, cfg, { tile4: o[0] })); } }); })));
    }
    draw(); return box;
  };
})(window);
