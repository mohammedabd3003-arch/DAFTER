/* Rehearsal of 0015 + 0016 on a throw-away in-memory Postgres (never a real project), with Supabase-like roles:
   the SQL Editor role is not a superuser, auth.users belongs to another role, and functions are granted to anon/authenticated by default.
   PGLITE=<node_modules folder that has @electric-sql/pglite> node supabase/tests/rollout_0015_0016.mjs */
import { make, fill, sql, A, B, C, PGlite, MIG as ALL } from "./_pg.mjs";
const MIG = ALL.filter((m) => m < "0017");
let n = 0, bad = 0; const ok = (m, c, x) => { n++; if (!c) { bad++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } };
const F15 = sql("migrations/0015_task_repeat.sql"), F16 = sql("migrations/0016_account_deletion_fix.sql"), R15 = sql("ops/rollback_0015.sql"), R16 = sql("ops/rollback_0016.sql");
const old = "(to_jsonb(t) - array['repeat_rule','repeat_day','series_id','remind_time'])::text", finger = `select md5(string_agg(md5(${old}), '' order by id)) h, count(*)::int n from public.tasks t`;
const perms = `select coalesce(json_agg(x order by x::text),'[]')::text p from (select relname, relrowsecurity, relforcerowsecurity, relacl::text from pg_class where relnamespace='public'::regnamespace and relkind='r') x`, pol = "select json_agg(p order by p::text)::text p from (select tablename,policyname,roles::text,cmd,qual,with_check from pg_policies) p";

/* 1. order guards */
{ const db = new PGlite(); await db.exec("create role anon; create role authenticated; create role service_role"); for (const [k, f] of [["0015", F15], ["0016", F16]]) { let e = ""; try { await db.exec(f); } catch (x) { e = x.message; } ok(k + " refuses an empty database", /STOP/.test(e), e); try { await db.exec("rollback"); } catch {} } }
{ const db = await make("0005"); ok("0016 refuses before 0005", /STOP/.test(await db.err(F16))); ok("0015 alone needs only 0001", !(await db.err(F15))); }

/* 2. the live state today → 0015 → 0016 */
const db = await make("0015"); await db.exec(`insert into auth.users(id) values('${A}'),('${B}'),('${C}')`); for (const u of [A, B, C]) await fill(db, u); await db.as("editor");
let chk = await db.read("check_readonly.sql"); const st = (k) => chk.find((r) => r["البند"] === k)["الحالة"];
ok("check: 0001-0014 done, 0015-0016 not", MIG.map((m) => m.slice(0, 4)).every((k) => st(k).startsWith(k < "0015" ? "✅" : "❌")), chk.map((r) => r["البند"] + r["الحالة"])); ok("check: security rows clean", ["أمان 1", "أمان 3", "أمان 4"].every((k) => st(k).startsWith("✅")) && st("أمان 2") === "fx_sources", chk.slice(-6));
const cnt = JSON.stringify(await db.read("counts_readonly.sql")), h0 = (await db.q(finger))[0], p0 = (await db.q(perms))[0].p, l0 = (await db.q(pol))[0].p;
await db.as("authenticated", A); ok("the bug is real with Supabase-like roles", /change_log_user_id_fkey/.test(await db.err("select public.delete_my_account()"))); await db.as("editor"); ok("the failed deletion lost nothing", JSON.stringify(await db.read("counts_readonly.sql")) === cnt);
await db.exec(sql("ops/backup_tasks.sql")); ok("safety copy is complete", (await db.q("select (select count(*) from public.tasks) = (select count(*) from backup_private.tasks_before_0015) e"))[0].e);
for (const r of ["authenticated", "anon"]) { await db.as(r, A); ok("copy is out of reach for " + r, /permission denied/.test(await db.err("select * from backup_private.tasks_before_0015"))); } await db.as("editor");
for (const f of [F15, F16, F15, F16]) await db.exec(f); // twice: safe to run again
ok("no row added, removed or changed", JSON.stringify(await db.read("counts_readonly.sql")) === cnt && JSON.stringify((await db.q(finger))[0]) === JSON.stringify(h0)); ok("table grants and RLS switches identical", (await db.q(perms))[0].p === p0); ok("policies identical", (await db.q(pol))[0].p === l0);
chk = await db.read("check_readonly.sql"); ok("check: everything done", chk.filter((r) => /^\d/.test(r["البند"]) && r["البند"] < "0017").every((r) => r["الحالة"].startsWith("✅")));

/* 3. permissions */
const rep = (d, s) => `insert into tasks(title,scheduled_date,repeat_rule,series_id,remind_time) values('r','${d}','daily','${s}','09:00')`, S1 = "11111111-1111-1111-1111-111111111111";
await db.as("authenticated", A); ok("owner saves a repeating task", !(await db.err(rep("2027-01-01", S1)))); ok("same occurrence twice refused", /tasks_series_day_uq/.test(await db.err(rep("2027-01-01", S1)))); ok("wrong rule refused", /repeat_rule_check/.test(await db.err(rep("2027-01-02", S1).replace("daily", "x"))));
ok("own id: true", (await db.q(`select account_exists('${A}') e`))[0].e); const probe = (await db.q(`select account_exists('${B}') a, account_exists(gen_random_uuid()) b`))[0]; ok("cannot tell a real stranger from an invented id", probe.a === probe.b, probe);
await db.as("authenticated", B); ok("another user cannot see it", (await db.q("select count(*)::int c from tasks where series_id is not null"))[0].c === 0); ok("nor change it", (await db.query("update tasks set repeat_rule = null where series_id is not null")).affectedRows === 0); ok("nor write in A's name", /row-level security/.test(await db.err(rep("2027-01-01", S1).replace("(title", "(user_id,title").replace("('r'", `('${A}','r'`))));
ok("series ids of two users do not clash", !(await db.err(rep("2027-01-01", S1)))); await db.as("anon"); for (const q of ["select * from tasks", `select account_exists('${A}')`, "select delete_my_account()"]) ok("visitor blocked: " + q, /permission denied/.test(await db.err(q)));
await db.as("service_role"); ok("reminder service still works", !(await db.err("update tasks set remind_at = null where remind_at is not null")));

/* 4. audit still works, deletion is complete and touches one user only */
await db.as("authenticated", A); const a0 = (await db.q("select count(*)::int c from change_log"))[0].c; await db.exec("update budgets set limit_amount = 10; delete from planned_expenses"); ok("edits and deletes are still logged", (await db.q("select count(*)::int c from change_log"))[0].c === a0 + 2);
await db.as("editor"); const tabs = (await db.q("select table_name t from information_schema.columns where table_schema='public' and column_name='user_id' and table_name <> 'app_admins'")).map((r) => r.t), total = async (u) => { let s = 0; for (const t of tabs) s += (await db.q(`select count(*)::int c from public.${t} where user_id='${u}'`))[0].c; return s; }, b0 = await total(B), c0 = await total(C);
ok("test users really have data", b0 > 40 && c0 > 40, [b0, c0]); await db.as("authenticated", A); ok("deletion works", !(await db.err("select public.delete_my_account()"))); await db.as("editor"); ok("nothing of A is left", (await total(A)) === 0 && !(await db.q(`select 1 from profiles where id='${A}'`)).length); ok("B and C untouched", (await total(B)) === b0 && (await total(C)) === c0);
await db.exec(`reset role; select set_config('request.jwt.sub','',false); set role auth_admin; delete from auth.users where id='${C}'`); await db.as("editor"); ok("deleting a user from the dashboard works too", (await total(C)) === 0 && (await total(B)) === b0);

/* 5. going back */
ok("rollback 0015 stops while repeating tasks exist", /STOP/.test(await db.err(R15)) && (await db.q("select count(*)::int c from tasks where series_id is not null"))[0].c === 1); await db.exec("delete from tasks where series_id is not null"); const h1 = (await db.q(finger))[0]; await db.exec(R16); await db.exec(R15); ok("after both rollbacks the tasks are the same", JSON.stringify((await db.q(finger))[0]) === JSON.stringify(h1)); chk = await db.read("check_readonly.sql"); ok("back to the state before", st("0015").startsWith("❌") && st("0016").startsWith("❌") && st("0014").startsWith("✅")); ok("policies identical after going back", (await db.q(pol))[0].p === l0);
await db.exec(F15); await db.exec(F16); ok("and forward again", (await db.read("check_readonly.sql")).filter((r) => /^\d/.test(r["البند"]) && r["البند"] < "0017").every((r) => r["الحالة"].startsWith("✅")));
console.log(`rollout: ${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
