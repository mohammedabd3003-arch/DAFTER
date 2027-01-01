/* Throw-away in-memory Postgres with Supabase-like roles, shared by the rollout rehearsals. PGLITE=<node_modules folder that has @electric-sql/pglite> */
import fs from "fs"; import path from "path"; import { createRequire } from "module"; import { fileURLToPath, pathToFileURL } from "url";
const dir = path.dirname(fileURLToPath(import.meta.url)), rq = createRequire(process.env.PGLITE ? path.join(process.env.PGLITE, "x.js") : import.meta.url), P = "@electric-sql/pglite";
const imp = (x) => import(pathToFileURL(rq.resolve(x)).href), { PGlite } = await imp(P), { pgcrypto } = await imp(P + "/contrib/pgcrypto");
export const sql = (f) => fs.readFileSync(path.join(dir, "..", f), "utf8"), ALL = fs.readdirSync(path.join(dir, "../migrations")).sort();
export const A = "aaaaaaaa-0000-0000-0000-000000000001", B = "bbbbbbbb-0000-0000-0000-000000000002", C = "cccccccc-0000-0000-0000-000000000003";
export async function make(upto) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create role editor nologin bypassrls createrole; create role auth_admin nologin; create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth authorization auth_admin; set role auth_admin;
    create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    grant usage on schema auth to editor, anon, authenticated, service_role; grant all on auth.users to editor; reset role;
    create schema storage; create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security; create function storage.foldername(n text) returns text[] language sql immutable as $$ select string_to_array(n,'/') $$;
    alter schema storage owner to editor; alter table storage.buckets owner to editor; alter table storage.objects owner to editor;
    alter schema public owner to editor; do $$ begin execute 'grant create on database ' || quote_ident(current_database()) || ' to editor'; end $$;
    alter default privileges for role editor in schema public grant execute on functions to anon, authenticated, service_role; set role editor;`);
  db.q = async (s) => (await db.query(s)).rows; db.err = async (s) => { try { await db.exec(s); return ""; } catch (e) { try { await db.exec("rollback"); } catch {} return e.message; } };
  db.as = (r, u) => db.exec(`reset role; set role ${r}; select set_config('request.jwt.sub', '${u || ""}', false)`); db.read = async (f) => { await db.exec("begin transaction read only"); try { return await db.q(sql("ops/" + f)); } finally { await db.exec("rollback"); } };
  for (const m of ALL) if (m < upto) await db.exec(sql("migrations/" + m)); return db;
}
/* one row in EVERY table a user can own, so deletion is tested completely */
export async function fill(db, u) {
  await db.as("authenticated", u); const one = async (s) => (await db.q(s + " returning id"))[0].id;
  const cat = (await db.q("select id from expense_categories limit 1"))[0].id, src = await one("insert into income_sources(name,kind,frequency,expected_amount) values('x','gov_salary','monthly',5)");
  await db.exec(`insert into income_transactions(source_id,amount,status,received_date) values('${src}',5,'received',current_date); insert into expenses(amount,category_id) values(5,'${cat}'); insert into budgets(month,limit_amount) values(date_trunc('month',current_date)::date,9)`);
  const ct = await one("insert into contacts(name) values('خال')"), d = await one(`insert into debts(name,kind,principal,contact_id) values('d','installment',9,'${ct}')`), sg = await one("insert into savings_goals(name,target_amount) values('g',9)"), cm = await one("insert into commitments(name,kind,expected_amount) values('c','rent',5)"), fm = await one("insert into family_members(name) values('علي')");
  await db.exec(`insert into debt_payments(debt_id,amount) values('${d}',1); insert into savings_contributions(savings_goal_id,amount) values('${sg}',1); insert into commitment_payments(commitment_id,due_date,status,actual_amount,paid_on) values('${cm}',current_date,'paid',5,current_date);
    insert into planned_expenses(name,kind,target_amount,expected_date) values('p','device',5,current_date); insert into contact_logs(contact_id,logged_on) values('${ct}',current_date); insert into day_tags(tag_date,kind) values(current_date,'travel');
    insert into tasks(title,scheduled_date,priority) values('عادية',current_date,1),('بدون موعد',null,3)`);
}
export const MIG = ALL;
export { PGlite };
