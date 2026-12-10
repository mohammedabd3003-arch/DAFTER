// DAFTER | send-reminders — sends phone notifications (Web Push). Runs from Supabase Cron.
// Secrets needed (Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@example.com), CRON_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically. "Verify JWT" must be OFF; the x-cron-secret header protects it.
// Calls: ?kind=morning (daily 08:00 Baghdad) | ?kind=review (Thursday 18:30 Baghdad) | ?kind=test (sends one test message) | add &dry=1 to preview without sending.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

// BEGIN DIGEST (plain JS only: tests/digest.test.js evaluates this block in Node)
function addD(ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dow(ymd) { return new Date(ymd + "T12:00:00Z").getUTCDay(); }
function diff(a, b) { return Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / 86400000); }
function weekStart(ymd) { return addD(ymd, -((dow(ymd) + 1) % 7)); }
function hStatus(t, today) {
  if (t.is_active === false) return { kind: "paused", days: 0 };
  var due;
  if (t.last_done_on) due = addD(t.last_done_on, +t.every_days || 7);
  else { var c = (t.created_at || "").slice(0, 10) || today; due = (+t.every_days || 7) > 14 ? addD(c, 7) : c; }
  var d = diff(due, today);
  return { kind: d < 0 ? "overdue" : d === 0 ? "today" : "later", days: d };
}
function when(n) { return n === 0 ? "اليوم" : n === 1 ? "باجر" : "بعد " + n + " أيام"; }
function buildDigest(kind, d, today) {
  var setup = d.setup || {}, prefs = setup.push || {}, fam = setup.family || {};
  if (kind === "review") {
    if (prefs.review === false || !fam.role || dow(today) !== 4 || fam.reviewed === weekStart(today)) return null;
    return { title: "مراجعة الأسبوع", body: "كيف راح الأسبوع؟ دقيقتين نراجع الأولاد وشغل البيت.", url: "#/family/review", tag: "dafter-review" };
  }
  if (kind !== "morning" || prefs.morning === false) return null;
  var lines = [], tasks = (d.household || []).filter(function (t) { return !t.deleted_at; }).map(function (t) { return { t: t, s: hStatus(t, today) }; });
  var late = tasks.filter(function (x) { return x.s.kind === "overdue"; }), due = tasks.filter(function (x) { return x.s.kind === "today"; });
  function names3(list) { var n = list.slice(0, 3).map(function (x) { return x.t.title; }).join("، "); return n + (list.length > 3 ? " و" + (list.length - 3) + " غيرها" : ""); }
  var open = (d.tasks || []).filter(function (t) { return !t.deleted_at && (t.status === "todo" || t.status === "in_progress"); });
  var mine = open.filter(function (t) { return t.scheduled_date === today; }).sort(function (a, b) {
    var at = a.scheduled_time ? String(a.scheduled_time).slice(0, 5) : "99:99", bt = b.scheduled_time ? String(b.scheduled_time).slice(0, 5) : "99:99";
    return at < bt ? -1 : at > bt ? 1 : (a.priority || 2) - (b.priority || 2);
  });
  if (mine.length) {
    lines.push("📋 مهامك اليوم (" + mine.length + "):");
    mine.slice(0, 4).forEach(function (t) { lines.push("• " + (t.scheduled_time ? String(t.scheduled_time).slice(0, 5) + " " : "") + (t.title || "مهمة")); });
    if (mine.length > 4) lines.push("… و" + (mine.length - 4) + " غيرها");
  }
  var lateMine = open.filter(function (t) { return t.scheduled_date && t.scheduled_date < today; });
  if (lateMine.length) lines.push("⏰ متأخرة من قبل (" + lateMine.length + "): " + names3(lateMine.map(function (t) { return { t: t }; })));
  if (late.length) lines.push("🏠 بيت متأخر (" + late.length + "): " + names3(late));
  if (due.length) lines.push("🏠 بيت مستحق اليوم (" + due.length + "): " + names3(due));
  var names = {}; (d.members || []).forEach(function (m) { names[m.id] = m.name; });
  (d.subjects || []).filter(function (s) { return !s.deleted_at && s.exam_date && diff(s.exam_date, today) >= 0 && diff(s.exam_date, today) <= 3; })
    .sort(function (a, b) { return a.exam_date < b.exam_date ? -1 : 1; }).slice(0, 2)
    .forEach(function (s) { lines.push("📚 امتحان " + s.name + (names[s.member_id] ? " (" + names[s.member_id] + ")" : "") + " " + when(diff(s.exam_date, today))); });
  if (!lines.length) return null;
  return { title: "صباح الخير 👋", body: lines.join("\n"), url: "", tag: "dafter-morning" };
}
// END DIGEST

function todayBaghdad() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "unauthorized" }, 401);
  const u = new URL(req.url);
  let body: any = {}; try { body = await req.json(); } catch (_) { /* no body */ }
  const kind = u.searchParams.get("kind") || body?.kind || "morning", dry = u.searchParams.get("dry") === "1" || body?.dry === true;
  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY"), subj = Deno.env.get("VAPID_SUBJECT");
  if (!pub || !priv || !subj) return json({ error: "missing VAPID secrets" }, 500);
  webpush.setVapidDetails(subj, pub, priv);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const today = todayBaghdad();
  const subsRes = await sb.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").is("deleted_at", null);
  if (subsRes.error) return json({ error: subsRes.error.message }, 500);
  const byUser: Record<string, any[]> = {};
  for (const s of subsRes.data || []) (byUser[s.user_id] ||= []).push(s);
  const out = { kind, today, users: 0, sent: 0, skipped: 0, removed: 0, failed: 0, preview: [] as unknown[] };
  for (const uid of Object.keys(byUser)) {
    out.users++;
    let payload: any;
    if (kind === "test") payload = { title: "دَفتر", body: "تنبيه تجريبي من السيرفر ✅", url: "", tag: "dafter-test" };
    else {
      const q = (t: string, cols: string) => sb.from(t).select(cols).eq("user_id", uid).is("deleted_at", null);
      const [ht, sj, fm, tk, up] = await Promise.all([q("household_tasks", "*"), q("member_subjects", "*"), q("family_members", "id,name"), q("tasks", "id,title,scheduled_date,scheduled_time,priority,status,deleted_at"), sb.from("user_preferences").select("setup").eq("user_id", uid).maybeSingle()]);
      payload = buildDigest(kind, { household: ht.data, subjects: sj.data, members: fm.data, tasks: tk.data, setup: up.data?.setup }, today);
    }
    if (!payload) { out.skipped++; continue; }
    if (dry) { out.preview.push(payload); continue; }
    for (const s of byUser[uid]) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 6 * 3600 }); out.sent++; }
      catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await sb.from("push_subscriptions").delete().eq("id", s.id); out.removed++; } else out.failed++;
      }
    }
  }
  return json(out);
});
