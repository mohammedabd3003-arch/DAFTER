/* Phase 1 in a real browser: amounts + eye, and the task page. Preview mode only: any request to Supabase fails the test.
   PLAYWRIGHT_CORE=<folder of playwright-core> CHROME=<chrome.exe> SHOTS=<folder> node tests/e2e_phase1.mjs [money|tasks|old|remind|calendar|top|views]   (no part = all) */
import http from "http"; import fs from "fs"; import path from "path"; import { createRequire } from "module"; import { fileURLToPath } from "url";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), PART = process.argv[2] || "all", SHOTS = process.env.SHOTS;
const MT = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".webmanifest": "application/json" };
const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split("?")[0]);
  if (p === "/app/config.js") { r.setHeader("content-type", MT[".js"]); return r.end('window.DAFTER_CONFIG={SUPABASE_URL:"",SUPABASE_ANON_KEY:""};'); }
  fs.readFile(path.join(ROOT, p === "/" ? "index.html" : p), (e, b) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", MT[path.extname(p)] || "text/html"); r.end(b); });
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + srv.address().port;
const br = await chromium.launch({ executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
let n = 0; const fails = []; const ok = (m, c) => { n++; if (!c) { fails.push(m); console.log("FAIL " + m); } };
async function boot({ w = 390, h = 844, theme = "light", tz = "Asia/Baghdad", at, income = 1150000 } = {}) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, colorScheme: theme, timezoneId: tz }), pg = await ctx.newPage(); pg.errs = [];
  if (at) await pg.clock.install({ time: new Date(at) });
  pg.on("pageerror", (e) => pg.errs.push(String(e))); await ctx.route(/supabase\.co|supabase-js/, (r) => { pg.errs.push("SUPABASE " + r.request().url()); r.abort(); });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => (SHOTS ? r.continue() : r.abort()));
  pg.seed = () => pg.evaluate(async ([theme, income]) => {
    localStorage.setItem("dafter-welcomed", "1"); localStorage.setItem("dafter-theme", theme); document.documentElement.setAttribute("data-theme", theme);
    const D = Dafter, t = D.now().ymd, c = await D.db.categories(); await D.db.saveSetup({ answers: { name: "تجربة" }, dashboard: { hidden: [] } }, true, "تجربة");
    await D.db.insert("income_sources", { name: "راتب", kind: "gov_salary", frequency: "monthly", expected_amount: income }); await D.db.insert("income_transactions", { amount: income, status: "received", received_date: t.slice(0, 8) + "01" });
    for (const [a, i] of [[25000, 2], [15000, 5], [42000, 1]]) await D.db.insert("expenses", { amount: a, category_id: c[i].id, spent_on: t, description: "تجربة" });
    const cm = await D.db.insert("commitments", { name: "الإيجار", kind: "rent", expected_amount: 250000, due_day: 1 }); await D.db.insert("commitments", { name: "المولدة", kind: "generator", expected_amount: 60000, due_day: 28 });
    await D.db.insert("commitment_payments", { commitment_id: cm.id, due_date: t.slice(0, 8) + "01", status: "paid", actual_amount: 250000, paid_on: t });
    await D.db.insert("planned_expenses", { name: "تلفون", kind: "device", target_amount: 333000, expected_date: t }); const g = await D.db.insert("savings_goals", { name: "سيارة", target_amount: 10000000 }); await D.db.insert("savings_contributions", { savings_goal_id: g.id, amount: 2500000, contributed_on: t });
    D.boot();
  }, [theme, income]);
  await pg.addInitScript(() => sessionStorage.setItem("dafter-splash", "1")); await pg.goto(base + "/index.html#/"); await pg.seed(); await pg.waitForSelector("#view h1");
  pg.go = async (h) => { await pg.evaluate((h) => { if (location.hash === h) Dafter.render(); else location.hash = h; }, h); await pg.waitForTimeout(at ? 0 : 260); if (at) { await pg.clock.runFor(400); await pg.waitForTimeout(120); } };
  pg.shot = async (name) => { if (SHOTS) { await pg.evaluate(() => { const b = document.querySelector(".banner"); if (b) b.remove(); }); await pg.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity)); await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(SHOTS, name + ".png") }); } };
  pg.done = async (m) => { ok(m + " no page errors: " + pg.errs[0], !pg.errs.length); await ctx.close(); }; return pg;
}
const seedTasks = (pg) => pg.evaluate(async () => {
  const D = Dafter, t = D.now().ymd, a = (n) => D.addDays(t, n), old = a(-9) + "T09:00:00Z", o = {};
  for (const x of [{ title: "مراجعة تقرير الدوام", category: "work", scheduled_date: t, scheduled_time: "10:00" }, { title: "شراء دواء الوالدة", category: "home", priority: 1, scheduled_date: t }, { title: "موعد طبيب الأسنان", category: "health", scheduled_date: t, scheduled_time: "23:59", created_at: old },
    { title: "دفع فاتورة الماء", category: "home", scheduled_date: a(-2), created_at: old }, { title: "تجديد الهوية", priority: 1, scheduled_date: a(-12), created_at: old }, { title: "قراءة كتاب", scheduled_date: null, created_at: old },
    { title: "اجتماع القسم", category: "work", scheduled_date: a(1), scheduled_time: "09:00" }, { title: "عرس ابن العم", category: "family", scheduled_date: a(5) }, { title: "تجديد جواز", priority: 1, scheduled_date: a(20) }, { title: "غسل السيارة", scheduled_date: t, status: "done", completion_pct: 100 }]) o[x.title] = (await D.db.insert("tasks", x)).id;
  return o;
});
const db = (pg, title) => pg.evaluate(async (t) => (await Dafter.db.all("tasks")).filter((x) => x.title === t), title);
const texts = (pg, sel) => pg.locator(sel).allInnerTexts();

/* no digits longer than 3 (the seeded amounts) anywhere, in text or attributes, while hidden */
const leak = (pg) => pg.evaluate(() => { const A = /1,150,000|1150000|818,000|818000|332,000|332000|82,000|82000|250,000|250000|333,000|333000|2,500,000|2500000|10,000,000|10000000|60,000|60000|42,000|25,000|15,000/; const h = document.getElementById("view").outerHTML, m = A.exec(h); return m ? h.slice(Math.max(0, m.index - 90), m.index + 20) : ""; });
async function money() {
  await Promise.all([["light", 390], ["dark", 360]].map(async ([theme, w]) => {
    const m = theme + w, pg = await boot({ theme, w });
    /* record every value ever written while the page loads */
    await pg.evaluate(() => { window.seen = []; new MutationObserver(() => { const t = document.getElementById("view")?.innerText || ""; if (/\d,\d{3}/.test(t)) seen.push(t.match(/.{0,20}\d,\d{3}.{0,8}/)[0]); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    for (const h of ["#/", "#/money", "#/money/income", "#/money/expenses", "#/money/commitments", "#/money/planned", "#/money/budgets", "#/goals", "#/calendar", "#/"]) {
      await pg.go(h); const l = await leak(pg); ok(m + " hidden: nothing leaks on " + h + " → " + l, !l);
      ok(m + " an eye is reachable on " + h, (await pg.locator(".eyebtn:visible").count()) >= 1 || !(await pg.locator("#view .mny").count()));
      ok(m + " no sideways overflow " + h, await pg.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
    }
    const seen = await pg.evaluate(() => seen); ok(m + " no amount flashed while loading: " + seen[0], !seen.length);
    await pg.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity)); const eye = pg.locator(".hh-eye"), bb = await eye.boundingBox(); ok(m + " eye 44px", bb.width >= 44 && bb.height >= 44);
    ok(m + " press area is bigger than the circle", await pg.evaluate(() => { const r = document.querySelector(".hh-eye").getBoundingClientRect(); return document.elementFromPoint(r.left - 5, r.top + 22)?.closest(".hh-eye") != null; }));
    ok(m + " names itself", (await eye.getAttribute("aria-label")) === "إظهار المبالغ"); await pg.shot("home-hidden-" + theme);
    /* reveal, then hide in the middle of the count: the dots must win */
    await eye.click(); await pg.waitForTimeout(120); await eye.click(); await pg.waitForTimeout(700); ok(m + " hide during the animation stays hidden", !(await leak(pg)));
    await eye.click(); await pg.waitForTimeout(700); ok(m + " shown", (await pg.locator(".hh-amt .mny").innerText()) === "818,000"); ok(m + " label flips", (await eye.getAttribute("aria-label")) === "إخفاء المبالغ"); await pg.shot("home-shown-" + theme);
    await pg.go("#/money"); ok(m + " choice carries to money", (await pg.locator(".hero .f-amt .mny").innerText()) === "818,000"); await pg.shot("money-shown-" + theme);
    await pg.reload(); ok(m + " choice kept after reload", !(await pg.evaluate(() => Dafter.moneyHidden()))); await pg.seed(); await pg.waitForSelector("#view h1");
    await pg.evaluate(() => Dafter.forgetMoneyChoice()); await pg.go("#/goals"); await pg.go("#/"); ok(m + " cleared at sign-out → hidden", !(await leak(pg)));
    await pg.done(m);
  }));
  await Promise.all([[320, 9876543210], [390, 9876543210], [390, 10000]].map(async ([w, income]) => {
    const pg = await boot({ w, income }), m = w + "/" + income; await pg.evaluate(() => Dafter.toggleMoney());
    for (const h of ["#/", "#/money"]) { await pg.go(h); await pg.waitForTimeout(500); ok(m + " big/negative figures stay inside their cards " + h, await pg.evaluate(() => [...document.querySelectorAll(".hhero .mny,.hero .mny,.bt .mny,.pill .mny")].every((x) => { const r = x.getBoundingClientRect(), c = x.closest(".hhero,.pill,.bt,.hero").getBoundingClientRect(), o = (x.closest(".hhero,.hero") || x).getBoundingClientRect(); return r.left >= Math.max(c.left, o.left) && r.right <= Math.min(c.right, o.right); }))); }
    ok(m + " «X من Y» reads right to left", await pg.evaluate(() => { const n = document.querySelector(".hero-bar-l .mny-t"), t = document.createTreeWalker(n, 4).nextNode(), at = (k) => { const g = document.createRange(), i = t.data.indexOf(k); g.setStart(t, i); g.setEnd(t, i + 1); return g.getBoundingClientRect(); }, x = at("332"), y = at("من"); return y.top > x.top || x.left > y.left; }));
    if (income === 10000) ok(m + " negative sign in front", /^-\d/.test(await pg.locator(".hero .f-amt .mny").innerText())); await pg.shot("money-big-" + w + "-" + (income > 1e6 ? "big" : "neg")); await pg.done(m);
  }));
}
async function tasks() {
  await Promise.all([["light", 390], ["dark", 360], ["light", 1280]].map(async ([theme, w]) => {
    const m = theme + w, pg = await boot({ theme, w }); await pg.go("#/daily"); ok(m + " fresh day", (await pg.locator(".day-empty").count()) === 1); await pg.shot("day-empty-" + m); const id = await seedTasks(pg); await pg.go("#/daily");
    const inS = async (g) => (await texts(pg, `.tg-sec[data-g=${g}] .t`)).join("|");
    ok(m + " today = added today", (await inS("today")) === "مراجعة تقرير الدوام"); ok(m + " urgent today", (await inS("urgent")) === "شراء دواء الوالدة"); ok(m + " older task due today = reminder", (await inS("reminder")) === "موعد طبيب الأسنان");
    const v = await pg.innerText("#view"); ok(m + " no older tasks on today", !/فاتورة الماء|تجديد الهوية|قراءة كتاب|اجتماع القسم|تجديد جواز/.test(v)); ok(m + " progress 1 of 4", /باقيلك 3 من 4/.test(v) && v.includes("25%"));
    ok(m + " counters: urgent 2, overdue 2", (await pg.innerText(".day-n.urgent")) === "2" && (await pg.innerText(".day-n.overdue")) === "2" && (await pg.locator(".day-n").count()) === 2); await pg.shot("day-" + m);
    const list = async (f) => { await pg.go("#/daily?f=" + f); return (await texts(pg, "#view .item .t")).sort().join("|"); }, S = (...a) => a.sort().join("|");
    ok(m + " overdue", (await list("overdue")) === S("دفع فاتورة الماء", "تجديد الهوية")); ok(m + " says how late", /متأخرة يومين/.test(await pg.innerText("#view")) && /متأخرة 12 يوم/.test(await pg.innerText("#view"))); await pg.shot("overdue-" + m);
    ok(m + " urgent", (await list("urgent")) === S("شراء دواء الوالدة", "تجديد جواز")); ok(m + " upcoming", (await list("soon")) === S("اجتماع القسم", "عرس ابن العم", "تجديد جواز")); ok(m + " previous", (await list("prev")) === "قراءة كتاب"); ok(m + " done", (await list("done")) === "غسل السيارة"); await list("all"); ok(m + " all 10", (await pg.locator("#view .item").count()) === 10);
    for (const f of ["today", "overdue", "all"]) { await pg.go("#/daily?f=" + f); ok(m + " fits " + f, await pg.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)); }
    /* postpone + undo */
    await pg.go("#/daily?f=overdue"); await pg.click(`[data-id="${id["دفع فاتورة الماء"]}"] .mv`); await pg.waitForTimeout(150); await pg.shot("move-" + m); await pg.click("#mv_tom"); await pg.waitForTimeout(300);
    ok(m + " moved to tomorrow, not copied", await pg.evaluate(async (i) => { const a = await Dafter.db.all("tasks"), t = a.find((x) => x.id === i); return a.length === 10 && t.scheduled_date === Dafter.addDays(Dafter.now().ymd, 1); }, id["دفع فاتورة الماء"])); ok(m + " counter drops", (await pg.innerText(".day-n.overdue")) === "1");
    await pg.locator("button:has-text('تراجع')").last().click(); await pg.waitForTimeout(400); ok(m + " undo", (await db(pg, "دفع فاتورة الماء"))[0].scheduled_date < (await pg.evaluate(() => Dafter.now().ymd)));
    /* quick add, tick */
    await pg.go("#/daily"); await pg.fill("#dayIn", "اشتري خبز"); await pg.press("#dayIn", "Enter"); await pg.waitForTimeout(300); ok(m + " quick add lands in today", (await inS("today")).includes("اشتري خبز"));
    await pg.locator(".item:has-text('اشتري خبز') .tick").click(); await pg.waitForTimeout(300); ok(m + " ticked → finished today", (await texts(pg, ".day-done .t")).length === 2 || (await pg.locator(".day-done .item").count()) === 2); ok(m + " saved", (await db(pg, "اشتري خبز"))[0].status === "done");
    /* repeating */
    await pg.go("#/daily/new"); await pg.fill("#tt", "حبوب الضغط"); await pg.selectOption("#trp", "daily"); await pg.click("#view form [type=submit]"); await pg.waitForTimeout(350); let r = await db(pg, "حبوب الضغط"); ok(m + " repeating saved", r.length === 1 && r[0].repeat_rule === "daily" && r[0].series_id); ok(m + " shows ↻", /↻ يومياً/.test(await pg.innerText("#view")));
    const tk = () => pg.locator(".item:has-text('حبوب الضغط') .tick").first(); await tk().click(); await pg.waitForTimeout(350); r = await db(pg, "حبوب الضغط"); const tom = await pg.evaluate(() => Dafter.addDays(Dafter.now().ymd, 1)); ok(m + " tick makes exactly one next", r.length === 2 && r.filter((x) => x.status === "todo" && x.scheduled_date === tom).length === 1);
    await pg.locator(".day-done").evaluate((d) => (d.open = true)); await tk().click(); await pg.waitForTimeout(350); ok(m + " untick takes the next one back", (await db(pg, "حبوب الضغط")).length === 1); await tk().click(); await pg.waitForTimeout(350); ok(m + " tick again: still one next", (await db(pg, "حبوب الضغط")).length === 2);
    /* ordinary tasks never send the new columns, so the app works before the migration is run */
    ok(m + " plain task has no repeat columns", !("repeat_rule" in (await db(pg, "اشتري خبز"))[0]) && !("series_id" in (await db(pg, "اشتري خبز"))[0]));
    /* finishing from the details page */
    await pg.go("#/daily/" + (await db(pg, "حبوب الضغط")).find((x) => x.status === "todo").id); await pg.click(".chip:has-text('مكتملة')"); await pg.click("#view form [type=submit]"); await pg.waitForTimeout(400); ok(m + " finishing from details also makes the next", (await db(pg, "حبوب الضغط")).filter((x) => x.status === "todo").length === 1 && (await db(pg, "حبوب الضغط")).length === 3);
    await pg.go("#/daily?f=all&s=" + encodeURIComponent("كتاب")); ok(m + " search", (await texts(pg, "#view .item .t")).join() === "قراءة كتاب"); await pg.done(m);
  }));
  /* midnight: app left open; and a user outside Iraq gets their own day */
  const pg = await boot({ at: "2026-12-29T20:50:00Z" }); await pg.evaluate(() => Dafter.db.insert("tasks", { title: "قبل النوم", scheduled_date: Dafter.now().ymd })); await pg.go("#/daily"); ok("23:50: on today", (await texts(pg, "#view .item .t")).includes("قبل النوم"));
  await pg.clock.runFor(12 * 60000); await pg.waitForTimeout(300); await pg.clock.runFor(500); await pg.waitForTimeout(200); ok("00:02: moved to overdue by itself", (await pg.innerText(".day-n.overdue").catch(() => "")) === "1" && !(await texts(pg, "#view .item .t")).includes("قبل النوم")); await pg.done("midnight");
  const lon = await boot({ tz: "Europe/London", at: "2026-12-29T22:00:00Z" }); ok("London keeps its own day", (await lon.evaluate(() => Dafter.now().ymd)) === "2026-12-29"); await lon.done("london");
}
/* what existed before must still work: home checklist, plan columns, panel, quick add, reminder, every page opens */
async function old() {
  await Promise.all([390, 1280].map(async (w) => {
    const m = "old" + w, pg = await boot({ w }); await seedTasks(pg); await pg.go("#/goals"); await pg.go("#/");
    const card = await pg.innerText(".today2"); ok(m + " home card: today only + quiet late link", !/فاتورة الماء|تجديد الهوية/.test(card) && /عندك 2 متأخرة/.test(card));
    const col = (k) => pg.innerText(`.plan-col[data-k=${k}]`); ok(m + " plan columns", /شراء دواء/.test(await col("urgent")) && /فاتورة الماء/.test(await col("urgent")) && /اجتماع القسم/.test(await col("work")) && !/فاتورة الماء/.test(await col("home"))); await pg.shot("home-full-" + w);
    await pg.locator(".plan-col[data-k=work] li:has-text('اجتماع القسم') .tick").click(); await pg.waitForTimeout(500); ok(m + " tick from plan", (await db(pg, "اجتماع القسم"))[0].status === "done");
    await pg.locator(".t2:has-text('مراجعة تقرير') .tp-tick").click(); await pg.waitForTimeout(800); ok(m + " tick from home card", (await db(pg, "مراجعة تقرير الدوام"))[0].status === "done");
    await pg.click(w < 900 ? "#tasksFab" : "#tasksSide"); await pg.waitForTimeout(400); ok(m + " panel: no late tasks piled in", !/فاتورة الماء/.test(await pg.innerText(".tpl")) && (await pg.locator(".tp-late").isVisible())); await pg.fill("#tpIn", "من اللوحة"); await pg.press("#tpIn", "Enter"); await pg.waitForTimeout(250); await pg.locator(".tpr:has-text('من اللوحة') .tp-tick").click(); await pg.waitForTimeout(600); ok(m + " panel add + tick", (await db(pg, "من اللوحة"))[0].status === "done"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(500);
    await pg.go("#/daily"); await pg.locator(".item:has-text('موعد طبيب') .bell").first().click(); await pg.click("#rm_tomorrow"); await pg.click("#rmSave"); await pg.waitForTimeout(300); ok(m + " reminder 9:00 Baghdad", /T06:00:00/.test((await db(pg, "موعد طبيب الأسنان"))[0].remind_at));
    await pg.evaluate(() => Dafter.quick()); await pg.waitForTimeout(300); await pg.click("dialog [role=tab]:has-text('مهمة')"); await pg.fill("dialog input[aria-label='عنوان المهمة']", "سريعة"); await pg.click("dialog button:has-text('حفظ المهمة')"); await pg.waitForTimeout(400); ok(m + " quick add task", (await db(pg, "سريعة")).length === 1);
    for (const h of ["#/", "#/customize", "#/daily", "#/daily/new", "#/money", "#/money/expenses", "#/money/income", "#/money/income/new", "#/money/income/receive", "#/money/commitments", "#/money/commitments/new", "#/money/planned", "#/money/budgets", "#/goals", "#/goals/new", "#/calendar", "#/family", "#/family/tasks", "#/family/review", "#/nasi", "#/nasi/new", "#/scan", "#/notifications", "#/privacy", "#/account", "#/more"]) { await pg.go(h); await pg.waitForTimeout(120); ok(m + " opens " + h, !(await pg.locator("#view .msg.err").count()) && (await pg.locator("#view > *").count()) > 0 && (await pg.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth))); }
    await pg.done(m);
  }));
}
/* reminder sheet: the day follows the hour. 1 January 2027, 5:00 pm in Baghdad */
async function remind() {
  const at = "2027-01-01T14:00:00Z", T = "موعد طبيب الأسنان", on = (pg, k) => pg.locator("#rmDay_" + k + ".on").count(), said = (pg) => pg.innerText("#rmResolved"), got = async (pg) => (await db(pg, T))[0].remind_at;
  const open = async (pg) => { await pg.go("#/daily"); await pg.locator(".item:has-text('موعد طبيب') .bell").first().click(); await pg.waitForSelector("dialog[open] #rmSave"); }, save = async (pg) => { await pg.click("#rmSave"); await pg.waitForSelector("dialog[open]", { state: "detached" }); };
  await Promise.all([[375, "light"], [430, "dark"], [320, "light"]].map(async ([w, theme]) => {
    const m = "remind" + w, pg = await boot({ w, theme, at }); await seedTasks(pg); await open(pg); await pg.click("#rm_custom");
    for (const [hm, day, word] of [["18:00", "today", "اليوم، .*6:00 م"], ["16:00", "tom", "باجر، .*4:00 م"], ["17:01", "today", "اليوم، .*5:01 م"], ["23:59", "today", "اليوم، .*11:59 م"], ["00:00", "tom", "باجر، .*12:00 ص"], ["17:00", "tom", "باجر"], ["20:30", "today", "اليوم"]]) { await pg.fill("#rmTime", hm); ok(m + " " + hm + " → " + day, (await on(pg, day)) === 1 && new RegExp(word).test(await said(pg))); }
    await pg.fill("#rmTime", "16:00"); ok(m + " no scolding on its own", !(await pg.isVisible("#rmPassed"))); await pg.click("#rmDay_today"); ok(m + " today on a passed hour explains", (await pg.innerText("#rmPassed")) === "هذا الوقت فات، اختار وقت بعده" && (await on(pg, "tom")) === 1); await pg.shot(m + "-passed");
    await pg.fill("#rmTime", "18:00"); ok(m + " then a later hour is today", (await on(pg, "today")) === 1 && !(await pg.isVisible("#rmPassed"))); const f = await pg.locator("#rmTime").boundingBox(), dl = await pg.locator("dialog[open]").boundingBox(); ok(m + " time field inside the sheet", f.x >= dl.x + 12 && f.x + f.width <= dl.x + dl.width - 12); await pg.shot(m + "-today");
    await save(pg); ok(m + " saved today 18:00 Baghdad", /^2027-01-01T15:00:00/.test(await got(pg)));
    await open(pg); ok(m + " reopens on today", (await on(pg, "today")) === 1); await pg.click("#rmDay_tom"); await pg.fill("#rmTime", "19:00"); ok(m + " tomorrow by hand stays", (await on(pg, "tom")) === 1); await save(pg); ok(m + " saved tomorrow 19:00", /^2027-01-02T16:00:00/.test(await got(pg)));
    await open(pg); ok(m + " reopens on tomorrow", (await on(pg, "tom")) === 1); await pg.click("#rmDay_today"); ok(m + " back to today works", (await on(pg, "today")) === 1); await pg.fill("#rmTime", "00:00"); await save(pg); ok(m + " midnight is the coming one", /^2027-01-01T21:00:00/.test(await got(pg))); await pg.done(m);
  }));
  const s = await boot({ at }); await seedTasks(s); await open(s); await s.click("#rm_custom"); await s.fill("#rmTime", "17:01"); await s.clock.runFor(120000); await s.click("#rmSave"); ok("hour passed while open: not saved silently", (await s.isVisible("#rmPassed")) && (await on(s, "tom")) === 1 && !(await got(s))); await s.fill("#rmTime", "17:30"); await save(s); ok("next hour saved today", /^2027-01-01T14:30/.test(await got(s))); await s.done("remind open");
  const re = await boot({ at }); await seedTasks(re); await open(re); await re.click("#rm_custom"); await re.fill("#rmTime", "16:00"); await save(re); await open(re); ok("moved to tomorrow by the hour: reopens there", (await on(re, "tom")) === 1); await re.fill("#rmTime", "18:00"); ok("and a coming hour brings it back to today", (await on(re, "today")) === 1); await save(re); ok("saved today", /^2027-01-01T15:00/.test(await got(re))); await re.done("remind reopen");
  const far = await boot({ at }); await seedTasks(far); await far.evaluate(async (T) => { const x = (await Dafter.db.all("tasks")).find((t) => t.title === T); await Dafter.db.update("tasks", x.id, { remind_at: "2027-01-10T06:00:00Z" }); }, T); await open(far); ok("later date shown as it is", (await on(far, "today")) + (await on(far, "tom")) === 0 && /10/.test(await said(far))); await save(far); ok("later date kept", /^2027-01-10T06:00/.test(await got(far))); await far.done("remind far");
}
/* calendar box: daily spending + paid commitments, nothing twice */
async function calendar() {
  await Promise.all([375, 430, 320, 1280].flatMap((w) => ["light", "dark"].map(async (theme) => {
    const m = "cal" + w + theme, pg = await boot({ w, theme, at: "2027-01-15T09:00:00Z" }), flat = async (s) => (await pg.innerText(s)).replace(/\s+/g, " "); await pg.evaluate(async () => { await Dafter.db.insert("expenses", { amount: 31000, spent_on: "2026-12-07" }); const c = (await Dafter.db.all("commitments"))[0]; await Dafter.db.insert("commitment_payments", { commitment_id: c.id, due_date: "2026-12-01", status: "paid", actual_amount: 240000, paid_on: "2026-12-02" }); await Dafter.db.insert("commitment_payments", { commitment_id: (await Dafter.db.all("commitments"))[1].id, due_date: "2026-12-28", status: "paid", actual_amount: 60000, paid_on: "2026-12-28" }); });
    await pg.go("#/calendar"); if (await pg.evaluate(() => Dafter.moneyHidden())) { ok(m + " hidden by the eye", !/\d{2,}/.test((await pg.innerText("#calTotal")) + (await pg.innerText("#calCommit")))); await pg.evaluate(() => Dafter.toggleMoney()); await pg.clock.runFor(1500); await pg.waitForTimeout(300); }
    const box = await flat(".mcal"); ok(m + " unpaid month", /كانون الثاني 2027/.test(box) && /المصاريف اليومية 82,000/.test(box) && /الالتزامات الشهرية 250,000 د.ع باقي: 60,000/.test(box) && /المجموع الكلي 332,000/.test(box) && !/إجمالي/.test(box)); ok(m + " average from daily spending only", /المعدل اليومي 5,467/.test(box)); await pg.shot(m);
    const back = async () => { await pg.click("[aria-label='الشهر السابق']"); await pg.clock.runFor(500); await pg.waitForTimeout(150); }; await back(); const dec = await flat(".mcal"); ok(m + " paid month", /كانون الأول 2026/.test(dec) && /الالتزامات الشهرية 300,000/.test(dec) && !/باقي/.test(dec) && /المجموع الكلي 331,000/.test(dec)); await back(); const nov = await flat(".mcal"); ok(m + " month without commitments", /الالتزامات الشهرية 0/.test(nov) && !/باقي/.test(nov) && /المجموع الكلي 0/.test(nov));
    ok(m + " fits", await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".mcal *")].every((e) => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === "inline"))); await pg.done(m);
  })));
}
/* home: date at the greeting's edge, dollar pill opposite */
async function top() {
  /* all positions at one moment, after the page has settled */
  const boxes = async (pg, sels) => { await pg.waitForSelector(".fx-rate:not([hidden])"); await pg.clock.runFor(1500); await pg.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity)); return pg.evaluate((q) => q.map((x) => { const b = document.querySelector(x).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }), sels); };
  const n = await boot({ w: 320, at: "2026-11-25T14:48:00Z" }); await n.evaluate(() => { Dafter.fx.latest = () => Promise.resolve({ per_100_usd: 168450, observed_at: "2026-10-28T10:00:00Z", precision: "time", stale_after_hours: 9999 }); }); await n.go("#/goals"); await n.go("#/"); await n.addStyleTag({ content: ".fx-date{letter-spacing:1.5px}" }); const [nd, nr, nb] = await boxes(n, [".fx-date", ".fx-rate", ".fx-strip + *"]); ok("long date: pill drops under it, same edge, nothing cut", nr.y >= nd.y + nd.height && Math.abs(nr.x + nr.width - nd.x - nd.width) < 2 && nr.x >= 0 && nb.y >= nr.y + nr.height + 8); await n.shot("top-wrap"); await n.done("top wrap");
  await Promise.all([375, 430, 320].flatMap((w) => ["light", "dark"].map(async (theme) => {
    const m = "top" + w + theme, pg = await boot({ w, theme, at: "2027-01-01T14:48:00Z" }); await pg.evaluate(() => Dafter.fx.add(168450)); await pg.go("#/goals"); await pg.go("#/"); const [h, d, r] = await boxes(pg, [".hello2 h1", ".fx-date", ".fx-rate"]), R = (x) => x.x + x.width;
    ok(m + " date starts with the greeting", Math.abs(R(d) - R(h)) < 2); if (w > 350) ok(m + " one line, pill at the other edge, centred", Math.abs(d.y + d.height / 2 - r.y - r.height / 2) < 2 && Math.abs(r.x - h.x) < 2 && R(r) < d.x); else ok(m + " no overlap, inside", r.x >= 0 && R(r) <= w && (r.y >= d.y + d.height - 1 || R(r) <= d.x));
    ok(m + " sizes", (await pg.evaluate(() => [".fx-date", ".fx-rate b", ".fx-rate small"].map((s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize)).join())) === "13,12,10.5"); ok(m + " text", /100\$ = 168,450/.test(await pg.innerText(".fx-rate")) && /بغداد · 17:48/.test(await pg.innerText(".fx-rate"))); await pg.shot(m); await pg.done(m);
  })));
}
/* text contrast of the figures and the eye, measured on the rendered picture */
async function views() {
  await Promise.all(["light", "dark"].flatMap((theme) => [320, 430].map(async (w) => {
    const pg = await boot({ theme, w }); await pg.evaluate(() => Dafter.toggleMoney()); await pg.go("#/"); await pg.waitForTimeout(600);
    for (const [sel, min] of [[".hh-amt .mny", 7], [".hh-foot .mny", 4.5], [".hh-l", 4.5]]) {
      const box = await pg.locator(sel).first().boundingBox(), col = await pg.locator(sel).first().evaluate((e) => getComputedStyle(e).color.match(/[\d.]+/g).slice(0, 3).map(Number));
      await pg.addStyleTag({ content: ".hhero *{visibility:hidden!important}" }); const png = (await pg.screenshot({ clip: box })).toString("base64"); await pg.evaluate(() => document.head.lastElementChild.remove());
      const worst = await pg.evaluate(async ([b, c]) => { const im = new Image(); im.src = "data:image/png;base64," + b; await im.decode(); const k = document.createElement("canvas"); k.width = im.width; k.height = im.height; const x = k.getContext("2d"); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, k.width, k.height).data, L = (r, g, b) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }, a = L(...c); let w = 99; for (let i = 0; i < d.length; i += 4) { const e = L(d[i], d[i + 1], d[i + 2]); w = Math.min(w, (Math.max(a, e) + 0.05) / (Math.min(a, e) + 0.05)); } return w; }, [png, col]);
      ok(`${theme}${w} contrast ${sel} = ${worst.toFixed(1)} (need ${min})`, worst >= min);
    }
    await pg.done(theme + w);
  })));
}
try { for (const [k, f] of Object.entries({ money, tasks, old, remind, calendar, top, views })) if (PART === "all" || PART === k) await f(); } catch (e) { fails.push("crash"); console.log("CRASH", e.message.slice(0, 600)); }
await br.close(); srv.close(); console.log(`${PART}: ${n - fails.length}/${n} passed`); process.exit(fails.length ? 1 : 0);
