/* نرتّبها: the big card on the home page, by way of life (app/identity.js decides which one).
   Student: next lesson, nearest exam, today's homework. Earner: today's income, work costs, net, goal. Retired: pension. Homemaker: the house. Job seeker: follow-ups.
   Employees keep the money card of app/home.js. Nothing here is stored: every figure comes from the records of its own section. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, I = D.identity, K = D.kids, H = {};
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function shell(kind, name, icon, eye, kids) {
    return el("section", { class: "hhero hr", "data-hero": kind, "aria-label": name }, [el("div", { class: "hh-top" }, [el("span", { class: "hh-l" }, [D.icon(icon, 18), el("span", { text: name })]), eye ? D.eyeBtn("hh-eye") : null].filter(Boolean))].concat(kids.filter(Boolean)));
  }
  function big(text, href) { return el("a", { class: "hh-amt small-v hr-big", href: "#" + href, text: text }); }
  function sum(node, href, label) { return el("a", { class: "hh-amt", href: "#" + href, "aria-label": label }, [node, el("small", { text: " د.ع" })]); }
  function line(t) { return el("p", { class: "hr-s" }, typeof t === "string" ? [document.createTextNode(t)] : [t]); }
  function btn(text, go, id) { return typeof go === "string" ? el("a", { class: "hr-b", id: id || "heroGo", href: "#" + go }, [D.icon("plus", 18), el("span", { text: text })]) : el("button", { class: "hr-b", id: id || "heroGo", type: "button", onclick: go }, [D.icon("plus", 18), el("span", { text: text })]); }
  function foot(list) { return el("div", { class: "hh-foot hr-f" }, list.filter(Boolean)); }
  function fact(label, value, href) { return el(href ? "a" : "span", { class: "hr-x", href: href ? "#" + href : null }, [el("small", { text: label }), typeof value === "string" ? el("b", { text: value }) : value]); }
  function open(d, cat) { return d.tasks.filter(function (t) { return t.category === cat && D.isOpen(t); }).sort(function (a, b) { return (a.scheduled_date || "9999") < (b.scheduled_date || "9999") ? -1 : 1; }); }
  function income() { D.quick({ tab: "income" }); }
  function expense() { D.quick({ tab: "expense" }); }

  function study(d) {
    var f = D.studyFacts(d), hw = open(d, "study"), today = hw.filter(function (t) { return t.scheduled_date === d.today; }).length, next = hw.filter(function (t) { return t.scheduled_date >= d.today; })[0], nx = f.next, l = nx && nx.list[0];
    var head = l ? big(l.title, "/study") : f.exam ? big(f.exam.title, "/study") : next ? big(next.title, "/daily/" + next.id) : big(f.uni ? "رتّب محاضراتك وامتحاناتك" : "رتّب دروسك وامتحاناتك", "/study");
    var when = l ? (f.uni ? "محاضرتك الجاية " : "درسك الجاي ") + (nx.days === 0 ? "اليوم" : nx.days === 1 ? "باچر" : "يوم " + K.DOW[nx.dow]) + (l.start_time ? " الساعة " + D.career.clock(l.start_time) : "") + (nx.list.length > 1 ? "، وبعد" + (f.uni ? "ها " : "ه ") + (nx.list.length === 2 ? (f.uni ? "وحدة" : "واحد") : nx.list.length - 1) : "") : f.exam ? K.when(f.exam.date, d.today) : next ? K.when(next.scheduled_date, d.today) : "الجدول مرة وحدة، وبعدها تعرف شنو عندك.";
    return shell("study", "دراستي", "cap", false, [head, line(when),
      foot([fact("أقرب امتحان", f.exam ? (l ? f.exam.title + " " : "") + K.when(f.exam.date, d.today) : "ما مسجّل", "/study"), fact("واجبات اليوم", today ? String(today) : "ماكو", "/study"), l ? null : btn("ضيف جدولك", "/study")])]);
  }
  function earn(d) {
    var wk = (D.state.setup || {}).work || {}, s = D.earn.summary({ inc: d.inc, src: d.src, biz: d.biz }, wk, d.today), n = D.mnum(s.today.income);
    return shell("earn", "دخل اليوم", "store", true, [sum(n, "/work", "تفاصيل شغلي"),
      s.goal ? el("div", { class: "hr-goal" }, [el("div", { class: "prog", role: "progressbar", "aria-valuenow": String(Math.min(100, s.pct)), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "نسبة تحقيق هدف اليوم" }, [el("div", { style: "width:" + Math.min(100, s.pct) + "%" })]), D.mtext(function (f) { return s.left === 0 ? "حققت هدف اليوم " + f(s.goal) + " ✓" : "هدف اليوم " + f(s.goal) + "، باقي " + f(s.left); }, "p", { class: "hr-s" })]) : null,
      foot([fact("مصاريف الشغل", D.mnum(s.today.costs), "/work"), fact("الصافي", D.mnum(s.today.net), "/work"), btn("سجّل دخل اليوم", income)])]);
  }
  function pension(d) {
    var r = I.rows(D.state.setup.answers, d).filter(function (x) { return x.k === "salary"; })[0], m = d.per.m, cyc = D.cycle.line(d.per);
    return shell("pension", "راتب التقاعد", "wallet", true, [sum(D.mnum(m.actualRemaining), "/money", "تفاصيل ماليتي"), cyc || line("المتبقي هذا الشهر · " + (r.ok ? "الراتب مسجّل" : "الراتب بعده ما مسجّل")),
      foot([fact("المستلم", D.mnum(m.received), "/money"), fact("المصروف", D.mnum(m.totalOut), "/money"), r.ok ? null : btn("سجّل استلامه", "/money/income/receive")])]);
  }
  var HOUSE = ["مصروف البيت", "المواد الغذائية"];
  function home(d) {
    var ym = d.ms.slice(0, 7), spent = D.fin.sum(d.exp.filter(function (x) { return String(x.spent_on).slice(0, 7) === ym && HOUSE.indexOf(d.cats[x.category_id]) >= 0; }), function (x) { return x.amount; });
    var n = open(d, "home").filter(function (t) { return t.scheduled_date && t.scheduled_date <= d.today; }).length + (d.ht || []).filter(function (t) { return /^(today|overdue)$/.test(D.house.status(t, d.today).kind); }).length;
    return shell("home", "مصروف البيت هالشهر", "house", true, [sum(D.mnum(spent), "/money/expenses", "المصروفات"), line("مصروف البيت والمواد الغذائية"),
      foot([fact("مهام البيت اليوم", n ? String(n) : "ماكو", "/family/tasks"), btn("سجّل مصروف", expense)])]);
  }
  function job(d) {
    var l = open(d, "work"), nx = l.filter(function (t) { return t.scheduled_date >= d.today; })[0] || l[0];
    return shell("job", "متابعات التقديم", "search", false, [nx ? big(nx.title, "/daily/" + nx.id) : big("سجّل وين قدّمت ومتى تراجعهم", "/daily/new?c=work"), line(nx ? (nx.scheduled_date ? "موعدها " + K.when(nx.scheduled_date, d.today) : "بدون موعد") : "حتى ما تنسى أي جهة."),
      foot([fact("المفتوحة", l.length ? String(l.length) : "ماكو"), btn("ضيف متابعة", "/daily/new?c=work")])]);
  }
  function none(d) {
    return shell("none", "أهلاً بيك", "home", false, [el("p", { class: "hh-amt small-v hr-big", text: "شنو أول شي نرتّبه؟" }), line("ابدأ بمهمة أو مصروف، وكلشي يترتّب بمكانه."),
      foot([btn("مهمة", "/daily/new"), btn("مصروف", expense, "heroGo2")]), D.state.setup.identity_at && !(D.state.setup.answers.roles || []).length ? el("button", { class: "hr-l", type: "button", id: "heroWho", text: "اختار طبيعة حياتك حتى نرتّبها إلك", onclick: function () { I.start(D.state.setup, { edit: true }); } }) : null]);
  }

  /* a new account: one step, not a page of empty cards */
  var FIRST = {
    salary: ["راتبي", "wallet", "نبدي براتبك", "سجّله مرة وحدة، ونعرف شكد باقي وشكد تكدر تصرف.", "سجّل راتبك", "/money/income/receive"],
    pension: ["راتب التقاعد", "wallet", "نبدي براتب التقاعد", "سجّل استلامه، ونعرف شكد باقي منه.", "سجّل راتب التقاعد", "/money/income/receive"],
    study: ["دراستي", "cap", "نبدي بجدولك", "ضيفه مرة وحدة، وكل يوم نكلك شنو عندك.", "ضيف جدولك", "/study"],
    earn: ["شغلي", "store", "نبدي بأول دخل", "سجّل شكد وصلك اليوم، ونحسب الصافي والهدف.", "سجّل أول دخل", income],
    home: ["البيت", "house", "نبدي بمصروف البيت", "سجّل أول مصروف، ونعرف وين تروح الفلوس.", "سجّل أول مصروف", expense],
    job: ["التقديم على شغل", "search", "نبدي بأول تقديم", "اكتب وين قدّمت ومتى تراجعهم.", "ضيف أول متابعة", "/daily/new?c=work"]
  };
  H.first = function (kind) { var x = FIRST[kind]; return x ? shell(kind, x[0], x[1], false, [el("p", { class: "hh-amt small-v hr-big", text: x[2] }), line(x[3]), foot([btn(x[4], x[5])])]) : none(); };
  /* null = the money card of the home page */
  H.hero = function (kind, d, hasMoney) { return kind === "study" ? study(d) : kind === "earn" ? earn(d) : kind === "pension" ? pension(d) : kind === "home" ? home(d) : kind === "job" ? job(d) : kind === "none" && !hasMoney ? none(d) : null; };

  /* under a card that is not about money: what is left, in one line, with its own eye */
  function strip(d) {
    var w = D.words(d.src), m = d.per.m;
    return el("div", { class: "hr-m", id: "moneyLine" }, [el("a", { class: "hr-ma", href: "#/money" }, [el("span", { class: "cbadge k-sage", "aria-hidden": "true" }, [D.icon("wallet", 18)]), el("span", { class: "grow" }, [el("b", { text: w.money }), m.received > 0 ? D.mtext(function (f) { return "باقي " + f(m.actualRemaining) + " · صرفت " + f(m.totalOut); }, "span") : m.totalOut > 0 ? D.mtext(function (f) { return "صرفت هالشهر " + f(m.totalOut); }, "span") : el("span", { text: "بعده ما مسجّل شي هالشهر" })])]),
      m.received > 0 || m.totalOut > 0 ? D.eyeBtn("sm-eye") : null, m.received > 0 ? null : el("button", { class: "btn secondary sm", type: "button", id: "moneyIn", text: w.short, onclick: income })].filter(Boolean));
  }
  /* the other ways of life, right under the big card. sections = true: the user arranged the page, so «دراستي» and «شغلي» stay where they were put */
  H.under = function (kind, d, sections) {
    var g = I.groups((D.state.setup || {}).answers), out = [];
    if (!sections) { if (kind !== "study" && g.indexOf("study") >= 0) out.push(D.studyHomeCard(d)); if (kind !== "earn" && g.indexOf("earn") >= 0) out.push(D.workHome(d)); }
    if (["study", "earn", "home", "job"].indexOf(kind) >= 0) out.push(strip(d));
    return out.filter(Boolean);
  };
  /* lines of «على مقاسك» that are already on the page */
  H.said = function (kind) { var s = ["study", "earn"]; if (kind === "pension") s.push("salary"); if (kind === "home" || kind === "job") s.push(kind); return s; };
  D.roleHome = H;
})(window);
