// DAFTER | send-reminders — sends phone notifications (Web Push). Runs from Supabase Cron.
// Secrets needed (Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@example.com), CRON_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically. "Verify JWT" must be OFF; the x-cron-secret header protects it.
// Calls: ?kind=morning (daily 08:00 Baghdad) | ?kind=evening (daily 20:00 Baghdad: unfinished tasks) | ?kind=tick (every 5 min: per-task reminders) | ?kind=review (Thursday 18:30 Baghdad) | ?kind=test (sends one test message) | add &dry=1 to preview without sending.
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
function when(n) { return n === 0 ? "اليوم" : n === 1 ? "باجر" : n === 2 ? "بعد يومين" : "بعد " + n + " أيام"; }
// Reminder repeat: next fire = now + every minutes, but never at night (22:00–07:00 Baghdad, UTC+3) — then it waits for 07:00.
function nextRemind(nowMs, everyMin) {
  var next = nowMs + everyMin * 60000, local = next + 3 * 3600000, day = Math.floor(local / 86400000), h = (local % 86400000) / 3600000;
  if (h >= 22) return (day + 1) * 86400000 + 7 * 3600000 - 3 * 3600000;
  if (h < 7) return day * 86400000 + 7 * 3600000 - 3 * 3600000;
  return next;
}
function buildDigest(kind, d, today) {
  var setup = d.setup || {}, prefs = setup.push || {}, fam = setup.family || {};
  if (kind === "review") {
    if (prefs.review === false || !fam.role || dow(today) !== 4 || fam.reviewed === weekStart(today)) return null;
    return { title: "مراجعة الأسبوع", body: "كيف راح الأسبوع؟ دقيقتين نراجع الأولاد وشغل البيت.", url: "#/family/review", tag: "dafter-review" };
  }
  if (kind === "evening") {
    if (prefs.evening === false) return null;
    var left = (d.tasks || []).filter(function (t) { return !t.deleted_at && (t.status === "todo" || t.status === "in_progress") && t.scheduled_date && t.scheduled_date <= today; });
    // the account owner's own lectures tomorrow (kind 'self'); a child's timetable stays inside the app
    var self = {}; (d.members || []).forEach(function (m) { if (m.kind === "self") self[m.id] = 1; });
    var les = (d.schedule || []).filter(function (s) { return !s.deleted_at && self[s.member_id] && +s.day === dow(addD(today, 1)); }).sort(function (a, b) { return String(a.start_time || "99") < String(b.start_time || "99") ? -1 : 1; });
    var lesText = les.slice(0, 4).map(function (s) { return "🎓 " + (s.start_time ? String(s.start_time).slice(0, 5) + " " : "") + s.title; }); if (les.length > 4) lesText.push("… و" + (les.length - 4) + " غيرها");
    if (!left.length && !les.length) return null;
    if (!left.length) return { title: "جدولك باچر", body: lesText.join("\n"), url: "#/study", tag: "dafter-evening" };
    var onlyToday = left.every(function (t) { return t.scheduled_date === today; });
    var nm = left.slice(0, 3).map(function (t) { return "• " + (t.title || "مهمة"); });
    if (left.length > 3) nm.push("… و" + (left.length - 3) + " غيرها");
    return { title: "عندك " + left.length + (left.length === 1 ? " مهمة" : left.length <= 10 ? " مهام" : " مهمة") + " ما انجزتها", body: nm.join("\n") + (les.length ? "\nجدولك باچر:\n" + lesText.join("\n") : "") + "\nاضغط وراجعها.", url: onlyToday ? "#/daily?f=today" : "#/daily?f=overdue", tag: "dafter-evening" };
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
  var names = {}, own = {}; (d.members || []).forEach(function (m) { names[m.id] = m.name; if (m.kind === "self") own[m.id] = 1; });
  (d.subjects || []).filter(function (s) { return !s.deleted_at && s.exam_date && diff(s.exam_date, today) >= 0 && diff(s.exam_date, today) <= 3; })
    .sort(function (a, b) { return a.exam_date < b.exam_date ? -1 : 1; }).slice(0, 2)
    .forEach(function (s) { lines.push("📚 امتحان " + s.name + whose(s) + " " + when(diff(s.exam_date, today))); });
  // family calendar: children's appointments and instalments in the next 3 days (names and dates only, never an amount)
  function soonRow(on) { var n = on ? diff(String(on).slice(0, 10), today) : -1; return n >= 0 && n <= 3; }
  function whose(x) { return names[x.member_id] && !own[x.member_id] ? " (" + names[x.member_id] + ")" : ""; }
  var examSeen = {}; (d.subjects || []).forEach(function (s) { if (!s.deleted_at && s.exam_date) examSeen[s.id + String(s.exam_date).slice(0, 10)] = 1; });
  (d.events || []).filter(function (e) { return !e.deleted_at && !e.done && names[e.member_id] && soonRow(e.event_date) && !(e.kind === "exam" && e.subject_id && examSeen[e.subject_id + String(e.event_date).slice(0, 10)]); })
    .sort(function (a, b) { var x = a.event_date + (a.event_time || "99"), y = b.event_date + (b.event_time || "99"); return x < y ? -1 : x > y ? 1 : 0; }).slice(0, 3)
    .forEach(function (e) { lines.push((own[e.member_id] ? "🎓 " : "👨‍👩‍👧 ") + e.title + whose(e) + " " + when(diff(String(e.event_date).slice(0, 10), today)) + (e.event_time ? " " + String(e.event_time).slice(0, 5) : "")); });
  (d.planned || []).filter(function (p) { return !p.deleted_at && p.status === "planned" && names[p.member_id] && soonRow(p.expected_date); })
    .sort(function (a, b) { return a.expected_date < b.expected_date ? -1 : 1; }).slice(0, 2)
    .forEach(function (p) { lines.push("💳 " + p.name + whose(p) + " " + when(diff(String(p.expected_date).slice(0, 10), today))); });
  // raise and promotion: only on the days the person chose, and on the day itself. Dates were typed by the person; no salary is read
  (d.career || []).filter(function (c) { return !c.deleted_at && c.status !== "done" && c.next_date; }).forEach(function (c) {
    var n = diff(String(c.next_date).slice(0, 10), today);
    if (n === 0 || (n > 0 && (c.remind_days || []).indexOf(n) >= 0)) lines.push("💼 موعد " + (c.kind === "promotion" ? "الترفيع" : "العلاوة") + " " + (n <= 10 ? when(n) : "بعد " + n + " يوم"));
  });
  // «ناسي وأهلي» (a separate section): only on the day itself
  (d.contacts || []).filter(function (c) { return !c.deleted_at && !c.paused; }).forEach(function (c) {
    function isToday(on) { if (!on) return false; var md = String(on).slice(5, 10); return md === today.slice(5) || (md === "02-29" && today.slice(5) === "02-28" && addD(today, 1).slice(5) === "03-01"); }
    if (lines.length < 14 && isToday(c.birthday)) lines.push("🎂 اليوم عيد ميلاد " + c.name + "، لا تنسى تبارك.");
    if (lines.length < 14 && isToday(c.occasion_on)) lines.push("💐 اليوم " + (c.occasion || "مناسبة") + " (" + c.name + ")");
  });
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
  if (kind === "tick") {
    const nowMs = Date.now(), nowIso = new Date(nowMs).toISOString();
    const due = await sb.from("tasks").select("id,user_id,title,status,remind_every_minutes").is("deleted_at", null).not("remind_at", "is", null).lte("remind_at", nowIso).limit(200);
    if (due.error) return json({ error: due.error.message }, 500);
    const o = { kind, due: (due.data || []).length, sent: 0, cleared: 0, skipped: 0, removed: 0, failed: 0, preview: [] as unknown[] };
    for (const t of due.data || []) {
      if (t.status !== "todo" && t.status !== "in_progress") { if (!dry) await sb.from("tasks").update({ remind_at: null }).eq("id", t.id); o.cleared++; continue; }
      const subs = byUser[t.user_id] || [];
      if (!subs.length) { o.skipped++; continue; }
      const payload = { title: "تذكير بمهمة", body: t.title || "مهمة", url: "#/daily/" + t.id, tag: "dafter-task-" + t.id };
      if (dry) { o.preview.push(payload); continue; }
      let ok = 0;
      for (const s of subs) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600 }); ok++; o.sent++; }
        catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) { await sb.from("push_subscriptions").delete().eq("id", s.id); o.removed++; } else o.failed++; }
      }
      if (ok > 0) {
        const next = t.remind_every_minutes ? new Date(nextRemind(nowMs, +t.remind_every_minutes)).toISOString() : null;
        await sb.from("tasks").update({ remind_at: next, remind_last_sent: nowIso }).eq("id", t.id);
      }
    }
    return json(o);
  }
  const out = { kind, today, users: 0, sent: 0, skipped: 0, removed: 0, failed: 0, preview: [] as unknown[] };
  for (const uid of Object.keys(byUser)) {
    out.users++;
    let payload: any;
    if (kind === "test") payload = { title: "نرتّبها", body: "تنبيه تجريبي من السيرفر ✅", url: "", tag: "dafter-test" };
    else {
      const q = (t: string, cols: string) => sb.from(t).select(cols).eq("user_id", uid).is("deleted_at", null);
      // the last three need migration 0017; before it they simply come back empty
      const linked = sb.from("planned_expenses").select("id,member_id,name,expected_date,status,deleted_at").eq("user_id", uid).eq("status", "planned").not("member_id", "is", null).is("deleted_at", null);
      const [ht, sj, fm, tk, up, ev, pl, ct, cr, sc] = await Promise.all([q("household_tasks", "*"), q("member_subjects", "*"), q("family_members", "id,name,kind"), q("tasks", "id,title,scheduled_date,scheduled_time,priority,status,deleted_at"), sb.from("user_preferences").select("setup").eq("user_id", uid).maybeSingle(), q("member_events", "id,member_id,subject_id,kind,title,event_date,event_time,done,deleted_at").gte("event_date", today).lte("event_date", addD(today, 3)), linked, q("contacts", "id,name,birthday,occasion,occasion_on,paused,deleted_at"), q("career_tracks", "id,kind,next_date,remind_days,status,deleted_at"), q("edu_schedule", "id,member_id,day,start_time,title,deleted_at")]);      // the last two need 0018 and 0019
      payload = buildDigest(kind, { household: ht.data, subjects: sj.data, members: fm.data, tasks: tk.data, events: ev.data, planned: pl.data, contacts: ct.data, career: cr.data, schedule: sc.data, setup: up.data?.setup }, today);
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
