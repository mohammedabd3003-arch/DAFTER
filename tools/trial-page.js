/* Page code of the trial copy only (tools/preview.mjs adds it; the app itself never loads it).
   An invented family, no account, no sign-in, no database. What is typed stays in this browser until «من جديد» is pressed. */
(function (W) {
  "use strict";
  var D = W.Dafter, DB = D.db, el = D.el, KEY = "nratbha-trial-3", used = {}, timer = 0, loadSetup = DB.loadSetup;
  if (D.LIVE) throw new Error("The trial copy must never have database keys.");

  /* ---------- the invented family ---------- */
  async function sample() {
    const t = D.now().ymd, a = (k) => D.addDays(t, k), born = (years, k) => a(-Math.round(years * 365.25) - k), I = (table, row) => DB.insert(table, row);
    const cats = await DB.categories().catch(() => []), cat = (w) => (cats.find((c) => c.name.includes(w)) || {}).id || null, dow = new Date(t + "T12:00:00Z").getUTCDay();
    await DB.saveSetup({ identity_at: t, answers: { roles: ["gov_employee", "student", "freelancer"], focus: ["family"] }, family: { role: "father" }, work: { what: "تصوير مناسبات", steady: "varies", goal: 50000, days: 3, costs: "yes" } }, true, "سالم");
    const pay = await I("income_sources", { name: "راتب", kind: "gov_salary", frequency: "monthly", expected_amount: 1100000 }); await I("income_transactions", { amount: 1100000, source_id: pay.id, status: "received", received_date: t });
    const z = await I("family_members", { name: "زهراء", kind: "child", relation: "daughter", birth_date: born(20, 150), life_stage: "uni", color: "rose", details: { gov: "بغداد", uni: "جامعة بغداد", major: "المحاسبة", grade: "الثانية", shift: "morning" } });
    const s = await I("family_members", { name: "علي", kind: "child", relation: "son", birth_date: born(10, 150), life_stage: "school", color: "sky", details: { place: "مدرسة النهضة", level: "primary", grade: "الخامس", symbol: "star" } });
    const b = await I("family_members", { name: "ياسين", kind: "child", relation: "son", birth_date: a(-100), life_stage: "baby", color: "butter" });
    const math = await I("member_subjects", { member_id: s.id, name: "الرياضيات", level: "weak", exam_date: a(1) }); await I("member_subjects", { member_id: s.id, name: "العربي", level: "strong" });
    for (const e of [[s, "exam", "امتحان الرياضيات", 1, null, null, math.id], [s, "meeting", "اجتماع أولياء الأمور", 5, "16:00", "المدرسة"], [b, "checkup", "مراجعة الطبيب", 0, "18:30", "مركز الحي"], [b, "vaccine", "موعد اللقاح", 12, "09:00", "المركز الصحي"], [z, "exam", "امتحان محاسبة التكاليف", 9, "10:00"]]) await I("member_events", { member_id: e[0].id, kind: e[1], title: e[2], event_date: a(e[3]), event_time: e[4] || null, place: e[5] || null, subject_id: e[6] || null });
    for (const l of [[0, "08:00", "08:45", "عربي"], [0, "08:50", "09:35", "رياضيات"], [1, "08:00", "08:45", "علوم"], [2, "08:00", "08:45", "إنكليزي"], [dow, "10:00", "10:45", "رياضة"]]) await I("edu_schedule", { member_id: s.id, day: l[0], start_time: l[1], end_time: l[2], title: l[3] });
    await I("edu_grades", { member_id: s.id, subject_id: math.id, title: "امتحان الشهر", score: 62, max_score: 100, graded_on: a(-20) });
    await I("member_measures", { member_id: b.id, measured_on: a(-60), weight_kg: 4.6, height_cm: 55 }); await I("member_measures", { member_id: b.id, measured_on: a(-5), weight_kg: 6.3, height_cm: 62 });
    for (let i = 1; i <= 4; i++) await I("planned_expenses", Object.assign({ name: `قسط ${i} من 4 · الجامعة`, kind: "study", target_amount: 750000, expected_date: a(i === 1 ? -60 : 7 + 90 * (i - 2)), member_id: z.id }, i === 1 ? { status: "paid", paid_amount: 750000, paid_on: a(-60) } : {}));
    await I("commitments", { name: "أجور النقل - علي", kind: "family", expected_amount: 60000, frequency: "monthly", interval: 1, due_day: +a(3).slice(8), member_id: s.id, is_active: true });
    for (const x of [[25000, "كتب وقرطاسية", 0, "الدراسة", s], [90000, "حليب وحفاظات", 0, "التزامات العائلة", b], [40000, "بنزين", 0, "البنزين"], [120000, "ملابس", -35, "الملابس", z], [35000, "علاج", -33, "العلاج", b]]) await I("expenses", { amount: x[0], description: x[1], spent_on: a(x[2]), category_id: cat(x[3]), member_id: x[4] ? x[4].id : null });
    await I("contacts", { name: "خالي أبو زيد", relation: "خالي", circle: "relatives", every_days: 7, last_contact_on: a(-12) }); await I("contacts", { name: "حيدر", relation: "صديق", circle: "friends", every_days: 30, last_contact_on: a(-2), birthday: "1995" + t.slice(4) }); await I("contacts", { name: "أم نور", relation: "خالتي", circle: "relatives", every_days: null, last_contact_on: a(-80) });
    await I("work_patterns", { preset: "h24", mode: "cycle", work_days: 1, rest_days: 3, anchor: a(1), start_time: "08:00", end_time: "08:00", valid_from: a(-70), valid_to: null }); await I("work_overrides", { day: a(9), kind: "leave", note: "اعتيادية" });
    await I("career_profile", { details: { body: "وزارة الصحة", gov: "بغداد", dept: "دائرة وهمية", title: "ملاحظ", cert: "بكالوريوس", hired: born(11, 100), grade: "7", step: "3", nominal: 400000, received: 1100000 } });
    await I("career_tracks", { kind: "raise", last_date: a(-337), next_date: a(28), remind_days: [90, 30, 7], status: "papers", checklist: [{ t: "تأييد الخدمة", d: true }, { t: "آخر أمر علاوة", d: false }, { t: "المستمسكات المطلوبة", d: false }] }); await I("career_tracks", { kind: "promotion", last_date: a(-1100), next_date: a(360) });
    await I("career_records", { kind: "thanks", title: "كتاب شكر وتقدير", on_date: a(-200) }); await I("career_records", { kind: "leave", title: "إجازة", on_date: a(-60), to_date: a(-56) });
    const me = await I("family_members", { name: "أنا", kind: "self", life_stage: "uni", details: { uni: "جامعة وهمية", major: "إدارة أعمال", grade: "الأولى", shift: "evening" } }), st = await I("member_subjects", { member_id: me.id, name: "الإحصاء", level: "weak", exam_date: a(6) });
    for (const l of [[(dow + 1) % 7, "16:00", "17:30", "مبادئ الإدارة"], [(dow + 1) % 7, "17:30", "19:00", "الإحصاء"], [(dow + 3) % 7, "16:00", "17:30", "المحاسبة"]]) await I("edu_schedule", { member_id: me.id, day: l[0], start_time: l[1], end_time: l[2], title: l[3] });
    await I("edu_grades", { member_id: me.id, subject_id: st.id, title: "امتحان أول", score: 31, max_score: 40, graded_on: a(-15) }); await I("tasks", { title: "تقرير الإدارة", category: "study", scheduled_date: a(2) });
    for (let i = 0; i < 24; i++) { const k = -i * 3; await I("income_transactions", { amount: 30000 + (new Date(a(k) + "T12:00:00Z").getUTCDay() * 5000), status: "received", received_date: a(k), note: "جلسة تصوير" }); if (i % 4 === 0) await I("expenses", { amount: 15000, description: "طباعة صور", spent_on: a(k), is_business: true }); }
    await I("income_transactions", { amount: 150000, status: "expected", expected_date: a(4), note: "تصوير حفلة" });
    await I("tasks", { title: "أجدّد اشتراك الإنترنت", scheduled_date: t, priority: 1 }); await I("tasks", { title: "اجتماع القسم", category: "work", scheduled_date: a(1), scheduled_time: "09:00" });
  }

  /* ---------- kept in this browser only, so closing the page does not lose the trial ---------- */
  function save() {
    clearTimeout(timer); var ts = Object.keys(used);
    return Promise.all([loadSetup.call(DB), DB.categories()].concat(ts.map(function (t) { return DB.all(t); }))).then(function (r) {
      localStorage.setItem(KEY, JSON.stringify({ setup: r[0].setup, name: r[0].name, cats: r[1], rows: ts.map(function (t, i) { return [t, r[i + 2]]; }) }));
    }).catch(function () {});      // storage refused or full: it lasts until the page closes
  }
  function restore(x) {
    return DB.saveSetup(x.setup, true, x.name).then(DB.categories).then(function (c) {
      c.splice.apply(c, [0, c.length].concat(x.cats));
      x.rows.forEach(function (r) { used[r[0]] = 1; r[1].slice().reverse().forEach(function (row) { DB.insert(r[0], row); }); });
    });
  }
  function clear() { return Promise.all(Object.keys(used).map(function (t) { return DB.all(t).then(function (l) { return Promise.all(l.map(function (r) { return DB.purge(t, r.id); })); }); })); }
  ["insert", "update", "purge", "saveSetup"].forEach(function (k) {
    var f = DB[k]; DB[k] = function (t) { if (k === "insert") used[t] = 1; clearTimeout(timer); timer = setTimeout(save, 400); return f.apply(DB, arguments); };
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) save(); });

  var kept = null; try { localStorage.setItem("dafter-welcomed", "1"); kept = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  var ready = (kept ? restore(kept).catch(function () { return clear().then(sample); }) : sample()).then(save);
  DB.loadSetup = function () { return ready.then(function () { return loadSetup.call(DB); }); };      // the first page waits for the family

  /* ---------- what the trial does not have ---------- */
  function open() { return DB.loadSetup().then(function (s) { D.state = { setup: s.setup || {}, name: s.name, done: s.done }; D.shell.mount(); D.render(); }); }
  Object.keys(D.entry).forEach(function (k) { if (k !== "details" && k !== "pending") D.entry[k] = open; });      // no sign-in screen: nothing here asks for an email or a password
  D.pushView = D.scanPage = function () { return el("div", { class: "page-in" }, [el("div", { class: "empty" }, [el("p", { text: "هذي الصفحة تشتغل بالتطبيق الحقيقي بس. النسخة التجريبية ما بيها تنبيهات ولا تصوير فواتير." }), el("a", { class: "btn primary", href: "#/", text: "ارجع للرئيسية" })])]); };

  /* a page shown inside another app may not open the browser's yes/no box: then the same button pressed twice means yes */
  var ask = W.confirm, last = "", at = 0;
  W.confirm = function (text) {
    var t = performance.now(), yes = false; try { yes = ask.call(W, text); } catch (e) {}
    if (yes || performance.now() - t > 40) return yes;
    if (last === text && Date.now() - at < 9000) { last = ""; return true; }
    last = text; at = Date.now(); D.toast(text + " اضغط مرة ثانية للموافقة.", true); return false;
  };

  /* ---------- the line on top ---------- */
  var mount = D.shell.mount;
  D.shell.mount = function () {
    mount.apply(this, arguments); var b = document.querySelector(".banner"); if (!b) return;
    b.style.cssText = "display:flex;align-items:center;justify-content:center;gap:12px;padding:2px 12px";
    b.replaceChildren(el("span", { text: "نسخة تجريبية، كل البيانات وهمية" }), el("button", { type: "button", id: "trialReset", style: "min-height:44px;padding:0 8px;border:0;background:none;color:inherit;font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:4px;cursor:pointer", text: "من جديد", onclick: function () {
      if (!W.confirm("ترجع البيانات مثل البداية؟ كل اللي ضفته ينمسح.")) return;
      clear().then(sample).then(save).then(function () { D.toast("رجعت مثل البداية"); return open(); }).then(function () { D.go("/"); });
    } }));
  };
})(window);
