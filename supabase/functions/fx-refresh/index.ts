// Nratbha | fx-refresh — CHECKS the dollar-rate source every 3 hours (Supabase Cron) and stores a price in fx_rates
// only when it is valid AND newer than the last stored price. The app reads fx_rates; users never call the source.
// Sources live in the fx_sources table (switch/disable there, no app update). Default: Iraq Parallel Exchange Rate
// (GitHub, CC BY 4.0, one value per day per city, IQD per 1 USD).
// Secrets: CRON_SECRET (same as send-reminders). SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are automatic.
// "Verify JWT" must be OFF; the x-cron-secret header protects it.
import { createClient } from "npm:@supabase/supabase-js@2";

// BEGIN FXPARSE (plain JS only: tests/fx.test.js evaluates this block in Node)
var MIN100 = 50000, MAX100 = 500000, MAX_JUMP = 0.15;
function num(v) { if (typeof v === "number") return v; if (typeof v === "string") { var s = v.trim(); if (!s) return NaN; var n = Number(s.replace(/[,\s]/g, "")); return isFinite(n) ? n : NaN; } return NaN; }
function to100(v) { return v > 0 && v < 10000 ? v * 100 : v; }                    // 1507.8 per 1$ -> 150,780 per 100$
function okRange(v) { return v >= MIN100 && v <= MAX100; }

/* tiny CSV reader (handles quoted cells) */
function csvRows(text) {
  var rows = [], row = [], cell = "", q = false, s = String(text || "").replace(/^﻿/, "");
  for (var i = 0; i < s.length; i++) {
    var c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ""; }); });
}

/* csv_city_daily: columns date, <city>_open, <city>_close ...  Takes the NEWEST date with a valid value.
   Returns { per100, day, observedAt, precision:"day" } or { error }. */
function parseCityCsv(text, city) {
  var rows = csvRows(text); if (rows.length < 2) return { error: "empty csv" };
  var h = rows[0].map(function (x) { return String(x).trim().toLowerCase(); });
  var iD = h.indexOf("date"), iC = h.indexOf(city + "_close"), iO = h.indexOf(city + "_open");
  if (iD < 0 || (iC < 0 && iO < 0)) return { error: "csv columns changed: " + h.join(",") };
  var best = null;
  for (var r = 1; r < rows.length; r++) {
    var d = String(rows[r][iD] || "").trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    var v = num(rows[r][iC]); if (!(v > 0)) v = num(rows[r][iO]);
    v = Math.round(to100(v)); if (!okRange(v)) continue;
    if (!best || d > best.day) best = { per100: v, day: d };
  }
  if (!best) return { error: "no valid " + city + " value" };
  // only the date is known: store it as noon Baghdad time of that day, and mark precision "day"
  return { per100: best.per100, day: best.day, observedAt: best.day + "T09:00:00.000Z", precision: "day" };
}

/* json_parallel: { data: { unit, parallel: { sell|buy, publishedAt } }, asOf } and close variants */
function parseParallelJson(j, nowIso) {
  if (!j || typeof j !== "object") return { error: "not json" };
  var d = j.data && typeof j.data === "object" ? j.data : j, p = d.parallel || d.market || d;
  var v = num(p.sell); if (!(v > 0)) v = num(p.ask); if (!(v > 0)) v = num(p.rate); if (!(v > 0)) v = num(p.buy);
  if (!(v > 0)) return { error: "no rate in source" };
  v = Math.round(/100/.test(String(d.unit || "")) ? v : to100(v)); if (!okRange(v)) return { error: "out of range: " + v };
  var ms = Date.parse(p.publishedAt || d.publishedAt || j.asOf || ""); var exact = isFinite(ms);
  if (!exact) return { error: "no publish time" };                                  // never invent a date
  if (ms > Date.parse(nowIso) + 10 * 60000) return { error: "publish time in the future" };
  return { per100: v, observedAt: new Date(ms).toISOString(), precision: "time" };
}

/* Should this candidate be stored? prev = latest stored row { per_100_usd, observed_at } or null */
function decide(prev, cand) {
  if (!cand || cand.error) return { save: false, reason: cand ? cand.error : "no candidate" };
  if (prev && Date.parse(cand.observedAt) <= Date.parse(prev.observed_at)) return { save: false, reason: "not newer than stored price" };
  if (prev && Math.abs(cand.per100 - prev.per_100_usd) / prev.per_100_usd > MAX_JUMP) return { save: false, reason: "jump over 15% — kept last price" };
  return { save: true, reason: "new price" };
}
// END FXPARSE

const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

async function fetchText(url: string) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "user-agent": "Nratbha/1.0 (checks every 3h)" } });
    if (!r.ok) throw new Error("http " + r.status);
    return await r.text();
  } finally { clearTimeout(tm); }
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "unauthorized" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const nowIso = new Date().toISOString();
  const status = async (ok: boolean, message: string, source_name: string | null) => {
    await sb.from("fx_status").upsert({ market: "kifah", checked_at: nowIso, ok, message, source_name });
  };

  const src = await sb.from("fx_sources").select("*").eq("enabled", true).order("priority", { ascending: true });
  if (src.error || !src.data || !src.data.length) { await status(false, "no enabled source", null); return json({ saved: false, reason: "no enabled source" }, 500); }

  const tried: string[] = [];
  for (const s of src.data) {
    let cand: any;
    try {
      const text = await fetchText(s.url);
      cand = s.kind === "csv_city_daily" ? parseCityCsv(text, s.city) : parseParallelJson(JSON.parse(text), nowIso);
    } catch (e) { cand = { error: "source unreachable: " + String(e) }; }
    if (cand.error) { tried.push(s.name + ": " + cand.error); continue; }   // try the next source

    const last = await sb.from("fx_rates").select("per_100_usd,observed_at").eq("market", "kifah").eq("city", s.city)
      .order("observed_at", { ascending: false }).limit(1);
    const prev = last.data && last.data[0] || null;
    const d = decide(prev, cand);
    if (!d.save) {
      const ageH = (Date.parse(nowIso) - Date.parse(cand.observedAt)) / 3600000, old = ageH > s.stale_after_hours;
      await status(!old, s.name + ": " + d.reason + (old ? " — source data is old (" + (cand.day || cand.observedAt) + ")" : ""), s.name);
      return json({ saved: false, reason: d.reason, sourceDataOld: old, source: s.name, candidate: cand });
    }

    const ins = await sb.from("fx_rates").insert({
      market: "kifah", city: s.city, per_100_usd: cand.per100, observed_at: cand.observedAt, precision: cand.precision,
      stale_after_hours: s.stale_after_hours, source: "auto", provider: s.name, source_id: s.id, fetched_at: nowIso, created_by: null,
      attribution_text: s.attribution_text, attribution_url: s.attribution_url, license: s.license, license_url: s.license_url,
    });
    if (ins.error) { await status(false, s.name + ": " + ins.error.message, s.name); return json({ saved: false, reason: ins.error.message }, 500); }
    await status(true, s.name + ": saved " + cand.per100 + " for " + (cand.day || cand.observedAt), s.name);
    return json({ saved: true, source: s.name, per100: cand.per100, observedAt: cand.observedAt });
  }
  await status(false, tried.join(" | "), null);                                    // all sources failed: last price stays
  return json({ saved: false, reason: "all sources failed", tried }, 502);
});
