/* What the real rules answer when one save is sent twice. commitment_payments names "one per due date", not client_id: app/once.js relies on finding the row, not on the name.
   PGLITE=... node supabase/tests/repeat_save.mjs */
import { make, fill, A } from "./_pg.mjs";
const db = await make("9999"); await db.exec(`insert into auth.users(id) values('${A}')`); await fill(db, A); await db.as("authenticated", A);
let good = 0; const WANT = { commitment_payments: "commitment_payments_one_per_due" };
const k = "11111111-1111-1111-1111-111111111111", cm = (await db.q("select id from commitments limit 1"))[0].id, d = (await db.q("select id from debts limit 1"))[0].id;
for (const [t, s] of [["expenses", `insert into expenses(client_id,amount) values('${k}',5)`], ["income_transactions", `insert into income_transactions(client_id,amount,status,received_date) values('${k}',5,'received',current_date)`], ["commitment_payments", `insert into commitment_payments(client_id,commitment_id,due_date,status,actual_amount,paid_on) values('${k}','${cm}','2027-03-01','paid',5,current_date)`], ["debts", `insert into debts(client_id,name,kind,principal) values('${k}','d','debt',5)`], ["debt_payments", `insert into debt_payments(client_id,debt_id,amount) values('${k}','${d}',1)`]]) {
  await db.exec(s); let e; try { await db.query(s); } catch (x) { e = x; } await db.exec(`update ${t} set deleted_at=now() where client_id='${k}'`);
  if (e.code === "23505" && e.constraint === (WANT[t] || t + "_client_id_uq")) good++; else console.log("FAIL", t, e.constraint); if ((await db.q(`select 1 from ${t} where client_id='${k}'`)).length === 1) good++; else console.log("FAIL hidden", t); }
console.log(`repeat save: ${good}/10 passed`); process.exit(good === 10 ? 0 : 1);
