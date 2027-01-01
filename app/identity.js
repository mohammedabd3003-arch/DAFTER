/* نرتّبها — who the user is (المرحلة 2).
   - Stored in user_preferences.setup.answers (roles, roleOther, focus): the same place as before, so no new table.
   - Old role ids keep working: "student" = university/institute, "daily_income" = كاسب, "medical" stays for whoever already chose it.
   - Roles and focus only SUGGEST the home layout. A layout the user arranged by hand always wins.
   The first part is pure (tested by tests/identity.test.js); the second part is the three-question screen and the home pieces. */
(function (W) {
  "use strict";
  var I = {}, has = function (a, v) { return Array.isArray(a) && a.indexOf(v) !== -1; };
  I.ROLES = [["school_student", "طالب مدرسة"], ["student", "طالب جامعة أو معهد"], ["gov_employee", "موظف حكومي"], ["private_employee", "موظف قطاع خاص"], ["daily_income", "كاسب"], ["business_owner", "صاحب مشروع"],
    ["freelancer", "عمل حر"], ["homemaker", "إدارة المنزل"], ["retired", "متقاعد"], ["job_seeker", "باحث عن عمل"], ["medical", "طبيب أو صاحب عيادة"], ["other", "أخرى"]];
  I.FOCUS = [["money", "المصاريف والراتب", "wallet", "أعرف وين دا تروح فلوسي"], ["tasks", "المهام والمواعيد", "daily", "ما أنسى شي ولا يتراكم عليّ"], ["family", "العائلة والأبناء", "users", "بيتنا ودراسة الأولاد"],
    ["people", "ناسي وهلي", "nasi", "أبقى على تواصل وياهم"], ["saving", "الادخار والأهداف", "target", "أجمع لشي أريده"]];
  /* old single-value column profiles.occupation accepts a fixed list; newer roles are saved there as "other" */
  var OCC = ["gov_employee", "private_employee", "medical", "student", "business_owner", "freelancer", "homemaker", "daily_income"];
  I.occupation = function (roles) { roles = roles || []; return !roles.length ? null : roles.length > 1 ? "multi_income" : roles[0] === "school_student" ? "student" : OCC.indexOf(roles[0]) >= 0 ? roles[0] : "other"; };
  I.roleNames = function (a) {
    a = a || {}; return I.ROLES.filter(function (r) { return has(a.roles, r[0]); }).map(function (r) { return r[0] === "other" && (a.roleOther || "").trim() ? a.roleOther.trim() : r[1]; });
  };

  /* ---------- home layout ---------- */
  var FOCUS_SEC = { money: ["safe"], tasks: ["plan"], family: ["family"], people: ["nasi"], saving: ["goals"] };
  var ROLE_SEC = { homemaker: ["family"], daily_income: ["safe"], freelancer: ["safe"], business_owner: ["safe"] };
  function same(a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }
  /* ids: every known section in its standard order. Returns { order, hidden, custom } */
  I.layout = function (setup, ids, defHidden) {
    setup = setup || {}; var c = setup.dashboard || {}, a = setup.answers || {}, order, hidden;
    var saved = (c.order || []).filter(function (x, i, l) { return ids.indexOf(x) >= 0 && l.indexOf(x) === i; });
    /* choosing only the 4th tile used to store the standard order too: that is not a manual arrangement */
    var std = ids.filter(function (x) { return saved.indexOf(x) >= 0; }), custom = saved.length > 0 && (!!c.manual || !(same(saved, std) && same((c.hidden || defHidden).slice().sort(), defHidden.slice().sort())));
    if (custom) {
      order = saved.slice(); hidden = (c.hidden || defHidden).slice();
      ids.forEach(function (x, i) {                    // a section added after the user arranged the page: put it after its usual neighbour
        if (order.indexOf(x) >= 0) return; var at = 0;
        for (var j = i - 1; j >= 0; j--) if (order.indexOf(ids[j]) >= 0) { at = order.indexOf(ids[j]) + 1; break; }
        order.splice(at, 0, x);
      });
      return { order: order, hidden: hidden, custom: true };
    }
    order = ids.slice(); hidden = defHidden.slice();
    if (setup.identity_at) {
      var up = []; (a.focus || []).forEach(function (f) { up = up.concat(FOCUS_SEC[f] || []); }); (a.roles || []).forEach(function (r) { up = up.concat(ROLE_SEC[r] || []); });
      up = up.filter(function (x, i) { return up.indexOf(x) === i && ids.indexOf(x) >= 0; });
      var top = ["tiles", "now", "mine"].filter(function (x) { return ids.indexOf(x) >= 0; });
      order = top.concat(up, ids.filter(function (x) { return top.indexOf(x) < 0 && up.indexOf(x) < 0; }));
      hidden = hidden.filter(function (x) { return up.indexOf(x) < 0; });
    }
    return { order: order, hidden: hidden, custom: false };
  };

  /* ---------- what the big card on the home page is about ----------
     Roles that need the same card are one group. With more than one group the user chooses (answers.main); until then the first one below is used. */
  I.GROUPS = [["salary", ["gov_employee", "private_employee", "medical"], "الوظيفة والراتب"], ["pension", ["retired"], "راتب التقاعد"], ["earn", ["daily_income", "business_owner", "freelancer"], "شغلي ودخلي"],
    ["study", ["school_student", "student"], "الدراسة"], ["home", ["homemaker"], "البيت"], ["job", ["job_seeker"], "التقديم على شغل"]];
  I.groups = function (a) { var r = (a || {}).roles || []; return I.GROUPS.filter(function (g) { return g[1].some(function (x) { return has(r, x); }); }).map(function (g) { return g[0]; }); };
  I.groupName = function (k) { var g = I.GROUPS.filter(function (x) { return x[0] === k; })[0]; return g ? g[2] : ""; };
  I.main = function (a) { var g = I.groups(a); return has(g, (a || {}).main) ? a.main : g[0] || "none"; };
  I.mustAsk = function (a) { var g = I.groups(a); return g.length > 1 && !has(g, (a || {}).main); };
  /* «راتب» is said only to people who have one: by role, by their answers, or by a salary source they added */
  I.salaried = function (a, src) {
    a = a || {}; var g = I.groups(a); return has(g, "salary") || has(g, "pension") || has(a.incomeKinds, "gov_salary") || has(a.incomeKinds, "private_salary") || (src || []).some(function (s) { return s.kind === "gov_salary" || s.kind === "private_salary"; });
  };
  var WORDS = {
    salary: { start: "ابدأ بإضافة دخلك", both: "راتبك ومصاريفك بمكان واحد", add: "سجّل استلام راتبك", short: "سجّل راتبك", none: "ما سجّلت راتبك لهذا الشهر، فما أكدر أحسب.", example: "مثال: راتب كانون الأول", source: "مثال: راتب الدائرة", kind: "gov_salary", money: "راتبي والمتبقي" },
    study: { start: "ابدأ بمصروفك", both: "مصروفك وصرفياتك بمكان واحد", add: "سجّل مصروفك الواصل", short: "سجّل مصروفك الواصل", none: "ما سجّلت مصروفك الواصل لهذا الشهر، فما أكدر أحسب.", example: "مثال: مصروف من الأهل", source: "مثال: مصروف من الأهل", kind: "family_support", money: "مصروفي" },
    earn: { start: "ابدأ بأول دخل", both: "دخلك ومصاريفك بمكان واحد", add: "سجّل دخل اليوم", short: "سجّل دخل اليوم", none: "ما سجّلت دخلك لهذا الشهر، فما أكدر أحسب.", example: "مثال: شغل اليوم", source: "مثال: دخل المحل", kind: "daily", money: "فلوسي هالشهر" },
    plain: { start: "ابدأ بإضافة دخلك", both: "دخلك ومصاريفك بمكان واحد", add: "سجّل دخلك", short: "سجّل دخلك", none: "ما سجّلت دخلك لهذا الشهر، فما أكدر أحسب.", example: "مثال: دعم من الأهل", source: "مثال: دخل شهري", kind: "other", money: "مصروفي" }
  };
  I.words = function (a, src) { var m = I.main(a); return WORDS[I.salaried(a, src) ? "salary" : m === "study" || m === "earn" ? m : "plain"]; };
  /* nothing was added yet: one first step is shown instead of a page of empty cards */
  I.isNew = function (d) { return ["tasks", "inc", "src", "expAll", "cm", "pl", "dp", "sg", "ht", "fm", "contacts"].every(function (k) { return !(d[k] || []).length; }) && !(d.career && (d.career.patterns.length || d.career.overrides.length || d.career.jobs.length || (d.career.tracks || []).length)); };

  /* ---------- «على مقاسك»: one line per way of life, from data that already exists ----------
     d: { tasks, inc, src, today }. Expected income is never counted, only what was received.
     Someone with a salary AND their own work: the salary is what came from a salary source, the rest is work income. */
  I.rows = function (a, d) {
    a = a || {}; var r = a.roles || [], out = [], month = d.today.slice(0, 7), any = function (l) { return l.some(function (x) { return has(r, x); }); };
    function open(cats) { return d.tasks.filter(function (t) { return (t.status === "todo" || t.status === "in_progress") && cats.indexOf(t.category) >= 0; }); }
    var got = d.inc.filter(function (x) { return x.status === "received" && x.received_date; });
    var earner = any(["daily_income", "business_owner", "freelancer"]), pay = (d.src || []).filter(function (s) { return s.kind === "gov_salary" || s.kind === "private_salary"; }).map(function (s) { return s.id; }), isPay = function (x) { return pay.indexOf(x.source_id) >= 0; };
    if (any(["school_student", "student"])) {
      var st = open(["study"]).sort(function (x, y) { return (x.scheduled_date || "9999") < (y.scheduled_date || "9999") ? -1 : 1; }), nx = st.filter(function (t) { return t.scheduled_date >= d.today; })[0];
      out.push({ k: "study", icon: "cap", t: "دراستي", n: st.length, next: nx || null, none: "ضيف واجب أو امتحان حتى ما يفاجئك", href: "/daily/new?c=study", btn: "ضيف" });
    }
    if (any(["gov_employee", "private_employee", "medical", "retired"])) {
      var sal = got.some(function (x) { return x.received_date.slice(0, 7) === month && (!earner || isPay(x)); });
      var per = d.per && d.per.pay ? d.per.c : null; if (per) sal = per.state === "ok";      // salary to salary: this period, not this calendar month
      out.push({ k: "salary", icon: "wallet", t: any(["gov_employee", "private_employee", "medical"]) ? "راتبي" : "راتب التقاعد", ok: sal, sub: per ? (sal ? "مسجّل استلامه " + D.shortDate(per.from) : per.state === "late" ? "وصل موعده وما مسجّل" : "بعده ما مسجّل لهالفترة") : sal ? "مسجّل استلامه هالشهر" : "بعده ما مسجّل هالشهر", href: sal ? "/money/income" : "/money/income/receive", btn: sal ? "شوفه" : "سجّله" });
    }
    if (has(r, "gov_employee") && d.career) out.push({ k: "career", icon: "briefcase", t: "مسيرتي الوظيفية", sub: (D || W.Dafter).career.homeLine(d.career.tracks, d.today), href: "/career", btn: "افتح" });
    if (earner) {
      var td = 0, mo = 0, help = (d.src || []).filter(function (s) { return s.kind === "family_support"; }).map(function (s) { return s.id; }); got.forEach(function (x) { if (isPay(x) || help.indexOf(x.source_id) >= 0) return; if (x.received_date === d.today) td += +x.amount; if (x.received_date.slice(0, 7) === month) mo += +x.amount; });
      out.push({ k: "earn", icon: "store", t: "رزق اليوم", today: td, month: mo, href: "/money/income/receive", btn: "سجّل" });
    }
    if (has(r, "homemaker")) out.push({ k: "home", icon: "house", t: "البيت", sub: "شغل البيت موزّع ومرتّب", href: "/family/tasks", btn: "افتح" });
    if (has(r, "job_seeker")) { var js = open(["work"]).length; out.push({ k: "job", icon: "search", t: "التقديم على شغل", sub: js ? (js === 1 ? "عندك متابعة وحدة مفتوحة" : js === 2 ? "عندك متابعتين مفتوحات" : "عندك " + js + " متابعات مفتوحة") : "سجّل وين قدّمت ومتى تراجعهم", href: "/daily/new?c=work", btn: "ضيف" }); }
    return out;
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = I; return; }

  var D = W.Dafter, el = D.el; D.identity = I;
  function saved() { return ((D.state || {}).setup || {}).answers || {}; }
  D.words = function (src) { return I.words(saved(), src); };
  /* the choice «شنو الأهم بالرئيسية؟», used on the home page and in the account */
  function setMain(k) { var old = D.state.setup, next = Object.assign({}, old, { answers: Object.assign({}, old.answers, { main: k }) }); return D.db.saveSetup(next, false).then(function () { D.state.setup = next; }); }
  function mainPick(done) {
    var a = saved(), cur = has(I.groups(a), a.main) ? a.main : "", host = el("div", { class: "chips", role: "radiogroup", "aria-label": "شنو الأهم بالرئيسية؟" });
    I.groups(a).forEach(function (k) { host.appendChild(el("button", { class: "chip" + (cur === k ? " on" : ""), type: "button", role: "radio", "aria-checked": String(cur === k), "data-main": k, text: I.groupName(k), onclick: function () {
      var bs = host.querySelectorAll("button"); bs.forEach(function (b) { b.disabled = true; });
      setMain(k).then(function () { D.toast("تمام، صارت بالأعلى ✓"); done(); }).catch(function (x) { bs.forEach(function (b) { b.disabled = false; }); D.toast(D.friendly(x, "ما انحفظ"), true); });
    } })); }); return host;
  }
  I.mainCard = function (a) { return I.mustAsk(a) ? el("section", { class: "card main-q", id: "mainAsk" }, [el("b", { text: "شنو الأهم بالرئيسية؟" }), el("p", { class: "muted small", text: "يطلع أول شي، والباقي يبقى تحته. تكدر تغيّره من حسابي." }), mainPick(D.render)]) : null; };
  I.mainSheet = function () { var dlg = D.ui.sheet("شنو الأهم بالرئيسية؟", [el("p", { class: "muted small", text: "اللي تختاره يصير بالبطاقة الكبيرة، والباقي يطلع تحته." }), mainPick(function () { dlg.close(); D.render(); })]); };
  /* ---------- drawings: two tones + the theme's own colours, so they follow light and dark ---------- */
  var ART = {
    school_student: '<path class="s" d="M12 28a20 20 0 0 1 40 0v24a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z"/><path class="l" d="M25 11V9a7 7 0 0 1 14 0v2"/><path class="a" d="M16 30a16 16 0 0 1 32 0v4H16z"/><rect class="g" x="18" y="39" width="28" height="14" rx="3"/><path class="l" d="M18 44h28M32 44v4"/><circle class="p" cx="32" cy="25" r="3"/>',
    student: '<path class="s" d="M9 45c8-3 16-2 23 2 7-4 15-5 23-2v11c-8-2-16-1-23 2-7-3-15-4-23-2z"/><path class="l" d="M32 47v11"/><path class="g" d="M18 28v9c4 5 24 5 28 0v-9l-14 6z"/><path class="a" d="M32 8 6 20l26 12 26-12z"/><path class="l" d="M53 23v13"/><circle class="g" cx="53" cy="38" r="3"/>',
    gov_employee: '<path class="l" d="M32 14V5"/><path class="g" d="M32 5h11l-3 3 3 3H32z"/><path class="a" d="M8 26 32 13l24 13v4H8z"/><path class="s" d="M12 30h40v20H12z"/><path class="g" d="M16 32h5v18h-5zM29.500 32h5v18h-5zM43 32h5v18h-5z"/><path class="a" d="M8 50h48v6H8z"/>',
    private_employee: '<path class="l" d="M24 19v-4a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v4"/><rect class="s" x="8" y="19" width="48" height="35" rx="6"/><path class="a" d="M8 25a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v7c-15 7-33 7-48 0z"/><rect class="g" x="27" y="31" width="10" height="9" rx="2.500"/>',
    daily_income: '<path class="l" d="M6 14h6l6 28h30"/><path class="s" d="M14 22h42l-5 16H18z"/><circle class="g" cx="24" cy="20" r="6"/><circle class="a" cx="36" cy="18" r="7"/><circle class="g" cx="47" cy="21" r="5"/><path class="a" d="M14 25h41l-4 13H17.500z"/><path class="n" d="M27 25l1.500 13M36 25v13M45 25l-1.500 13"/><circle class="g" cx="24" cy="50" r="5"/><circle class="g" cx="44" cy="50" r="5"/>',
    business_owner: '<path class="s" d="M11 28h42v28H11z"/><path class="a" d="M12 9h40l6 16H6z"/><path class="g" d="M6 25h10.400a5.200 5.200 0 0 1-10.400 0M26.800 25h10.400a5.200 5.200 0 0 1-10.400 0M47.600 25H58a5.200 5.200 0 0 1-10.400 0"/><path class="p" d="M16.400 25h10.400a5.200 5.200 0 0 1-10.400 0M37.200 25h10.400a5.200 5.200 0 0 1-10.400 0"/><path class="a" d="M34 36h12v20H34z"/><rect class="g" x="17" y="37" width="12" height="10" rx="1.500"/><circle class="p" cx="43" cy="46" r="1.300"/>',
    freelancer: '<rect class="a" x="11" y="14" width="42" height="29" rx="4"/><rect class="s" x="15" y="18" width="34" height="21" rx="2"/><path class="g" d="M5 45h54l-3 7a4 4 0 0 1-3.600 2H11.600A4 4 0 0 1 8 52z"/><path class="l" d="m26 24-5 4.500 5 4.500M38 24l5 4.500-5 4.500M34 23l-4 11"/>',
    homemaker: '<path class="s" d="M13 28h38v28H13z"/><path class="a" d="M32 8 6 30l4 4 22-18 22 18 4-4z"/><path class="g" d="M32 49c-6-4-9-7-9-11a4.800 4.800 0 0 1 9-2.300A4.800 4.800 0 0 1 41 38c0 4-3 7-9 11"/><path class="a" d="M44 11h6v11l-6-5z"/>',
    retired: '<path class="l" d="M27 6c-3 3 3 5 0 9M36 6c-3 3 3 5 0 9"/><path class="s" d="M21 19h22c0 6-4 9-4 15s4 7 4 13a7 7 0 0 1-7 6h-8a7 7 0 0 1-7-6c0-6 4-7 4-13s-4-9-4-15"/><path class="g" d="M22.500 24h19c-1.200 3-2.500 6-2.500 10 0 6 4 7 4 13a7 7 0 0 1-7 6h-8a7 7 0 0 1-7-6c0-6 4-7 4-13 0-4-1.300-7-2.500-10"/><ellipse class="a" cx="32" cy="55" rx="20" ry="4"/><path class="l" d="m50 53 6-9"/><path class="n" d="M27 29c1 3 1 6 0 9"/>',
    job_seeker: '<path class="s" d="M13 7h25l10 10v36a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4"/><path class="g" d="M38 7l10 10H38z"/><circle class="a" cx="20" cy="21" r="5"/><path class="l" d="M16 34h16M16 41h10M16 48h12"/><circle class="p" cx="42" cy="41" r="10"/><circle class="l" cx="42" cy="41" r="10"/><path class="l b" d="m49.500 48.500 7 7"/>',
    medical: '<path class="s" d="M32 56C15 45 8 36 8 25a12.500 12.500 0 0 1 24-5 12.500 12.500 0 0 1 24 5c0 11-7 20-24 31"/><path class="a" d="M28 22h8v8h8v8h-8v8h-8v-8h-8v-8h8z"/><circle class="g" cx="49" cy="14" r="5"/>',
    other: '<circle class="g" cx="47" cy="15" r="7"/><path class="s" d="M4 53c8-8 48-8 56 0v4H4z"/><path class="l b" d="M30 53c-1-10 0-18 2-26"/><path class="a" d="M32 27c-3-9-11-12-19-8 7 0 11 2 14 6-8-2-14 3-15 11 5-6 11-8 20-9 9 1 13 4 17 9 0-8-6-13-13-11 3-3 6-4 11-4-6-5-13-2-15 6"/>'
  };
  I.art = function (id, size) { var s = el("span", { class: "rart", "aria-hidden": "true" }); s.innerHTML = '<svg viewBox="0 0 64 64" width="' + (size || 60) + '" height="' + (size || 60) + '">' + (ART[id] || ART.other) + "</svg>"; return s; };

  function clearSkip() { try { sessionStorage.removeItem("dafter-skip-setup"); } catch (e) {} }
  /* the three questions. opts.edit: opened from the account page (cancel leaves everything as it was) */
  I.start = function (setup, opts) {
    opts = opts || {}; setup = setup || {}; D.shell.unmount();
    var a = JSON.parse(JSON.stringify(setup.answers || {})), st = D.state || {}, step = 0, busy = false, root = el("div", { class: "onb idn page-in" }), host = D.$("app");
    if (a.name === undefined && st.name) a.name = st.name;
    a.roles = a.roles || []; a.focus = a.focus || [];
    host.textContent = ""; host.appendChild(root); W.scrollTo(0, 0);
    function toggle(list, v) { var i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else list.push(v); return i < 0; }
    function save(done) {
      var next = Object.assign({}, setup, { answers: a }); if (done) { next.identity_at = new Date().toISOString(); delete next.invite_off; delete next.skipped; } else next.skipped = true;
      if (!has(a.roles, "other")) delete a.roleOther; if (!has(I.groups(a), a.main)) delete a.main;
      return D.db.saveSetup(next, done && !st.done, (a.name || "").trim() || st.name || "", I.occupation(a.roles));
    }
    function leave() {                                  // skip: keep what was already chosen, never ask by force again
      if (opts.edit) return D.boot();
      if (busy) return; busy = true; try { sessionStorage.setItem("dafter-skip-setup", "1"); } catch (e) {}
      save(false).then(D.boot, D.boot);
    }
    function finish(btn) {
      if (busy) return; busy = true; btn.disabled = true; var L = D.homeLayout ? D.homeLayout(setup) : {};
      save(true).then(function () { clearSkip(); D.go("/"); D.boot(); D.toast(L.custom ? "انحفظ. ترتيبك اليدوي للرئيسية بقى مثل ما هو." : "صارت على كيف حياتك ✓"); })
        .catch(function (x) { busy = false; btn.disabled = false; D.msg(root.querySelector(".idn-b"), "ما انحفظ: " + x.message, true); });
    }
    function draw(first) {
      root.textContent = "";
      root.appendChild(el("div", { class: "idn-top" }, [
        step ? el("button", { class: "back", type: "button", id: "idBack", "aria-label": "رجوع", onclick: function () { step--; draw(); } }, [D.icon("back", 20)]) : el("img", { src: "public/brand/nr-mark-gold.svg", width: "38", height: "35", alt: "" }),
        el("div", { class: "idn-dots", role: "progressbar", "aria-valuemin": "1", "aria-valuemax": "3", "aria-valuenow": String(step + 1), "aria-label": "السؤال " + (step + 1) + " من 3" }, [0, 1, 2].map(function (i) { return el("i", { class: i <= step ? "on" : "" }); })),
        el("button", { class: "btn quiet sm", type: "button", id: "idSkip", text: opts.edit ? "إلغاء" : "تخطّي", onclick: leave })]));
      var body = el("div", { class: "idn-b" }), h, last = step === 2;
      var go = el("button", { class: "btn primary", type: "button", id: "idNext", onclick: function () { if (last) return finish(go); step++; draw(); } });
      function label() { var empty = step === 1 ? !a.roles.length : step === 2 ? !a.focus.length : false; go.textContent = last ? "خلّصنا، يلا" : empty ? "بعدين أختار" : "التالي"; }
      if (step === 0) {
        h = el("h1", { tabindex: "-1", text: "خلّينا نتعرّف عليك أكثر" });
        var inp = el("input", { id: "f_name", type: "text", autocomplete: "given-name", maxlength: "60", placeholder: "مثال: محمد", value: a.name || "" });
        inp.addEventListener("input", function () { a.name = inp.value; });
        body.append(h, el("p", { class: "muted idn-s", text: "حتى نرتّب يومك على طريقتك" }), el("form", { class: "card idn-name", onsubmit: function (e) { e.preventDefault(); go.click(); } }, [el("label", { for: "f_name", text: "شنو نناديك؟" }), inp]),
          el("p", { class: "muted small", text: "3 أسئلة قصيرة، وكلها اختيارية. إجاباتك إلك وحدك، وتكدر تغيّرها بأي وقت من حسابك." }));
      } else if (step === 1) {
        h = el("h1", { tabindex: "-1", text: "شنو طبيعة حياتك؟" });
        var mainBox = el("div", { class: "main-q", id: "idMain" }), paintMain = function () {
          var g = I.groups(a); mainBox.hidden = g.length < 2; if (!has(g, a.main)) delete a.main;
          mainBox.replaceChildren(el("b", { text: "شنو الأهم بالرئيسية؟" }), el("div", { class: "chips", role: "radiogroup", "aria-label": "شنو الأهم بالرئيسية؟" }, g.map(function (k) { return el("button", { class: "chip" + (a.main === k ? " on" : ""), type: "button", role: "radio", "aria-checked": String(a.main === k), "data-main": k, text: I.groupName(k), onclick: function () { a.main = k; paintMain(); mainBox.querySelector(".on").focus(); } }); })));
        }; paintMain();
        var other = el("div", { class: "idn-other", hidden: !has(a.roles, "other") }), oi = el("input", { id: "f_other", type: "text", maxlength: "60", placeholder: "مثال: مصوّر", value: a.roleOther || "" });
        oi.addEventListener("input", function () { a.roleOther = oi.value; }); other.append(el("label", { for: "f_other", text: "شنو تشتغل أو تسوي؟ (اختياري)" }), oi);
        body.append(h, el("p", { class: "muted idn-s", text: "اختار كل اللي ينطبق عليك، مو لازم وحدة بس." }),
          el("div", { class: "rgrid", role: "group", "aria-label": "طبيعة حياتك" }, I.ROLES.filter(function (r) { return r[0] !== "medical" || has(a.roles, "medical"); }).map(function (r) {
            var b = el("button", { class: "rcard", type: "button", "data-r": r[0], "aria-pressed": String(has(a.roles, r[0])), onclick: function () { var on = toggle(a.roles, r[0]); b.setAttribute("aria-pressed", String(on)); if (r[0] === "other") { other.hidden = !on; if (on) oi.focus(); } paintMain(); label(); } },
              [I.art(r[0]), el("span", { class: "rc-t", text: r[1] }), el("span", { class: "rc-ok", "aria-hidden": "true" }, [D.icon("check", 14)])]); return b;
          })), other, mainBox);
      } else {
        h = el("h1", { tabindex: "-1", text: "شنو أول شي نرتّبه وياك؟" });
        body.append(h, el("p", { class: "muted idn-s", text: "اللي تختاره أول يطلعلك أول بالرئيسية. والباقي موجود، ما يختفي شي." }),
          el("div", { class: "flist", role: "group", "aria-label": "الأهم عندك" }, I.FOCUS.map(function (f) {
            var n = el("b", { class: "fc-n num", "aria-hidden": "true" }), b = el("button", { class: "fcard", type: "button", "data-f": f[0], onclick: function () { toggle(a.focus, f[0]); body.querySelectorAll(".fcard").forEach(function (x) { x._p(); }); label(); } },
              [el("span", { class: "fc-i", "aria-hidden": "true" }, [D.icon(f[2], 22)]), el("span", { class: "grow" }, [el("span", { class: "fc-t", text: f[0] === "money" && !I.salaried(a) ? "المصاريف والدخل" : f[1] }), el("span", { class: "fc-s", text: f[3] })]), n]);
            b._p = function () { var i = a.focus.indexOf(f[0]); b.setAttribute("aria-pressed", String(i >= 0)); n.textContent = i >= 0 ? String(i + 1) : ""; }; b._p(); return b;
          })));
      }
      label(); root.appendChild(body); root.appendChild(el("div", { class: "idn-f" }, [go]));
      if (!first) { W.scrollTo(0, 0); try { h.focus({ preventScroll: true }); } catch (e) {} }
    }
    draw(true);
  };

  /* home: optional invitation (new layout questions for people who joined before, or who skipped). Closing it is final. */
  I.invite = function (st) {
    var s = st.setup; if (s.identity_at || s.invite_off) return null;
    var box = el("section", { class: "idn-inv", id: "idInvite", "aria-label": "دعوة لإكمال ملفك" }, [I.art("other", 52),
      el("div", { class: "grow" }, [el("b", { text: "خلّينا نتعرّف عليك أكثر" }), el("p", { class: "muted small", text: "3 أسئلة قصيرة، ونرتّب الرئيسية على طريقتك." }), el("button", { class: "btn primary sm", type: "button", id: "idGo", text: "يلا", onclick: function () { I.start(s); } })]),
      el("button", { class: "icbtn idn-x", type: "button", id: "idNo", "aria-label": "إخفاء الدعوة", onclick: function () {
        s.invite_off = true; box.remove(); D.db.saveSetup(s, false).then(function () { D.toast("تمام. تلقاها بحسابك إذا احتجتها."); }).catch(function (x) { delete s.invite_off; D.toast("ما انحفظ: " + x.message, true); });
      } }, [D.icon("close", 18)])]);
    return box;
  };
  /* skip: lines the big card, or the card under it, already says */
  I.card = function (d, a, skip) {
    var rows = I.rows(a, d).filter(function (r) { return !has(skip, r.k); }); if (!rows.length) return null;
    return el("section", { class: "blk mine", "aria-label": "على مقاسك" }, [el("div", { class: "blk-h" }, [el("div", { class: "blk-t" }, [el("h2", { class: "h2", text: "على مقاسك" })])]),
      el("ul", { class: "mine-l" }, rows.map(function (r) {
        var sub = r.k === "earn" ? D.mtext(function (f) { return (r.today ? "وصلك اليوم " + f(r.today) + " د.ع" : "بعدك ما مسجّل دخل اليوم") + (r.month ? " · هالشهر " + f(r.month) : ""); }, "span", { class: "mi-s" })
          : el("span", { class: "mi-s", text: r.k === "study" ? (r.next ? "الجاي: " + r.next.title + " · " + (r.next.scheduled_date === d.today ? "اليوم" : r.next.scheduled_date === D.addDays(d.today, 1) ? "باچر" : D.shortDate(r.next.scheduled_date)) : r.none) : r.sub });
        return el("li", { class: "mi", "data-k": r.k }, [el("span", { class: "mi-i", "aria-hidden": "true" }, [D.icon(r.icon, 20)]), el("span", { class: "grow" }, [el("span", { class: "mi-t", text: r.t + (r.n ? " (" + r.n + ")" : "") }), sub]),
          el("a", { class: "btn secondary sm", href: "#" + r.href, "aria-label": r.btn + ": " + r.t, text: r.btn })]);
      }))]);
  };
})(typeof window !== "undefined" ? window : globalThis);
