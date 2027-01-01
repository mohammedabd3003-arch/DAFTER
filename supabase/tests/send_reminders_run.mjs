/* Runs the real send-reminders file against a throw-away Postgres with every migration, as role service_role. Nothing is sent and no real project is contacted.
   PGLITE=<node_modules folder that has @electric-sql/pglite> node supabase/tests/send_reminders_run.mjs */
import fs from "fs"; import os from "os"; import path from "path"; import { pathToFileURL } from "url";
import { make, fill, sql, A, B } from "./_pg.mjs";
let n = 0, bad = 0; const ok = (m, c, x) => { n++; if (!c) { bad++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(new Date()), add = (k) => { const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
let db, denied = [], sent = [], dead = false;
const lit = (v) => v === null ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
/* the few supabase-js calls the function makes, as SQL */
function from(t) {
  const w = []; let act = ["select", "*"], lim = "", one = false; const o = {};
  Object.assign(o, { select: (c) => (act = ["select", c], o), update: (p) => (act = ["update", p], o), delete: () => (act = ["delete"], o), eq: (c, v) => (w.push(`${c} = ${lit(v)}`), o), is: (c) => (w.push(`${c} is null`), o), not: (c) => (w.push(`${c} is not null`), o), lte: (c, v) => (w.push(`${c} <= ${lit(v)}`), o), gte: (c, v) => (w.push(`${c} >= ${lit(v)}`), o), limit: (k) => (lim = " limit " + k, o), maybeSingle: () => (one = true, o),
    then: (res, rej) => (async () => { const cond = w.length ? " where " + w.join(" and ") : ""; const q = act[0] === "select" ? `select ${act[1]} from public.${t}${cond}${lim}` : act[0] === "update" ? `update public.${t} set ${Object.entries(act[1]).map(([k, v]) => k + " = " + lit(v)).join(", ")}${cond}` : `delete from public.${t}${cond}`;
      try { const r = JSON.parse(JSON.stringify((await db.query(q)).rows)).map((x) => { for (const k of Object.keys(x)) if (/_date$|_on$|birthday/.test(k) && x[k]) x[k] = String(x[k]).slice(0, 10); return x; }); return { data: one ? r[0] || null : r, error: null }; } catch (e) { denied.push(t + ": " + e.message); return { data: null, error: { message: e.message } }; } })().then(res, rej) }); return o;
}
let handler; const env = { CRON_SECRET: "test-only", VAPID_PUBLIC_KEY: "x", VAPID_PRIVATE_KEY: "x", VAPID_SUBJECT: "mailto:a@example.com", SUPABASE_URL: "http://x", SUPABASE_SERVICE_ROLE_KEY: "x" };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (f) => { handler = f; } }; globalThis.__create = () => ({ from });
globalThis.__push = { setVapidDetails() {}, sendNotification: async (s, body) => { if (dead) throw Object.assign(new Error("gone"), { statusCode: 410 }); sent.push([s.endpoint, JSON.parse(body)]); } };
let src = sql("functions/send-reminders/index.ts"); const before = src; src = src.replace(/^import \{ createClient \}.*$/m, "const createClient = globalThis.__create;").replace(/^import webpush.*$/m, "const webpush = globalThis.__push;"); ok("both imports replaced", src !== before && !/^import /m.test(src));
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sr-")), "fn.mts"); fs.writeFileSync(tmp, src); await import(pathToFileURL(tmp).href);
const call = async (q, secret = "test-only") => { denied = []; sent = []; const r = await handler(new Request("http://x/?" + q, { method: "POST", headers: { "x-cron-secret": secret } })); return [r.status, await r.json()]; };

db = await make("9999"); await db.exec(`insert into auth.users(id) values('${A}'),('${B}')`); for (const u of [A, B]) await fill(db, u);
for (const u of [A, B]) { await db.as("authenticated", u); await db.exec(`insert into push_subscriptions(endpoint,p256dh,auth) values('https://push.example/${u[0]}','k','a')`); }
await db.as("authenticated", A);
const kid = (await db.q("insert into family_members(name) values('زيد') returning id"))[0].id, self = (await db.q("insert into family_members(name,kind) values('أنا','self') returning id"))[0].id, cm = (await db.q("select id from commitments limit 1"))[0];
await db.exec(`insert into member_events(member_id,kind,title,event_date) values('${kid}','other','مراجعة الطبيب','${add(1)}'); insert into planned_expenses(name,kind,target_amount,expected_date,member_id) values('قسط المدرسة','device',777000,'${add(2)}','${kid}'); insert into contacts(name,birthday) values('خالة سعاد','${today}');
  insert into career_tracks(kind,next_date,remind_days) values('raise','${add(7)}','{30,7}'); insert into edu_schedule(member_id,day,start_time,title) values('${self}',${new Date(add(1) + "T12:00:00Z").getUTCDay()},'09:00','محاضرة إحصاء');
  insert into tasks(title,scheduled_date,priority,remind_at) values('ادفع الماء','${today}',1,now() - interval '1 minute'); insert into tasks(title,scheduled_date,priority,remind_at,remind_every_minutes) values('اشرب دواك','${today}',1,now() - interval '1 minute',60)`);
await db.as("service_role");
ok("wrong secret refused", (await call("kind=morning", "nope"))[0] === 401);
let r = await call("kind=morning&dry=1"), mine = r[1].preview?.find((p) => /زيد/.test(p.body)); ok("morning: no permission refused", !denied.length, denied); ok("morning preview sends nothing", r[0] === 200 && !sent.length && r[1].users === 2);
for (const x of ["مراجعة الطبيب (زيد) باجر", "قسط المدرسة (زيد) بعد يومين", "عيد ميلاد خالة سعاد", "موعد العلاوة بعد 7 أيام", "ادفع الماء"]) ok("morning says: " + x, !!mine && mine.body.includes(x), mine); ok("never an amount", !!mine && !/777/.test(mine.body)); ok("the other account sees none of it", r[1].preview.filter((p) => /زيد|سعاد/.test(p.body)).length === 1);
r = await call("kind=evening&dry=1"); ok("evening: no permission refused", !denied.length, denied); ok("evening lists tomorrow's lecture", r[1].preview.some((p) => /09:00 محاضرة إحصاء/.test(p.body)), r);
r = await call("kind=tick"); ok("tick: no permission refused", !denied.length, denied); ok("two reminders to their owner only", r[1].sent === 2 && sent.every((s) => s[0].endsWith("/a")), r); r = await call("kind=tick"); ok("not sent twice", r[1].due === 0 && !sent.length, r);
const again = (await db.q("select title, remind_at from tasks where remind_at is not null")); ok("the repeating one is armed again", again.length === 1 && again[0].title === "اشرب دواك" && new Date(again[0].remind_at) > new Date(), again);
r = await call("kind=test"); ok("test message to both", r[1].sent === 2); dead = true; r = await call("kind=test"); ok("dead phone removed", r[1].removed === 2 && !denied.length, [r, denied]);
fs.rmSync(path.dirname(tmp), { recursive: true });
/* the read-only check, with the tables pg_cron and pg_net would have */
await db.exec("reset role"); await db.exec(`create schema cron; create table cron.job(jobid bigint, schedule text, command text, active boolean, jobname text); create table cron.job_run_details(jobid bigint, status text, start_time timestamptz, return_message text);
  insert into cron.job values (1,'0 5 * * *','select net.http_post(url:=''https://x/functions/v1/send-reminders?kind=morning'',headers:=''{"x-cron-secret":"TOPSECRET"}'')',true,'m'),(2,'*/5 * * * *','.../send-reminders?kind=tick TOPSECRET',false,'t'),(3,'0 */3 * * *','.../fx-refresh TOPSECRET',true,'fx'); insert into cron.job_run_details values (1,'succeeded',now(),'x')`);
const rows = await db.read("check_reminders_readonly.sql"), all = JSON.stringify(rows); ok("check never shows the secret", !/TOPSECRET|https/.test(all)); const st = (w) => rows.find((x) => x["الشي"].includes(w))?.["الحالة"] || ""; ok("check tells the four apart", /✅/.test(st("الصباح")) && /❌/.test(st("المساء")) && /⏸/.test(st("تذكير المهام")) && /❌/.test(st("مراجعة")), rows);
console.log(`send-reminders run: ${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
