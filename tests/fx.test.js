/* fx-refresh logic: source parsing, "newer only", jump guard, source outages. Run: node tests/fx.test.js */
const fs = require("fs");
const src = fs.readFileSync(__dirname + "/../supabase/functions/fx-refresh/index.ts", "utf8");
const block = src.split("// BEGIN FXPARSE")[1].split("// END FXPARSE")[0].replace(/^[^\n]*\n/, "");
const F = new Function(block + "; return { parseCityCsv, parseParallelJson, decide, csvRows };")();
let n = 0, bad = 0;
function eq(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", m, "\n  got ", JSON.stringify(a), "\n  want", JSON.stringify(b)); } }
const H = "date,baghdad_open,baghdad_close,basra_open,basra_close,erbil_open,erbil_close,baghdad_market,channels_used\n";
// --- CSV source (Iraq Parallel Exchange Rate): IQD per 1 USD, one row per day
let csv = H + "2026-12-12,1676.5,1678.0,1675,1677,1670,1672,,3\n2026-12-13,1679.0,1681.0,1678,1680,1672,1674,,3\n2026-12-14,1680.0,1682.5,1681,1683,1675,1676,,\"dollariraqi;iqborsa\"\n";
let r = F.parseCityCsv(csv, "baghdad");
eq([r.per100, r.day, r.precision, r.observedAt], [168250, "2026-12-14", "day", "2026-12-14T09:00:00.000Z"], "newest Baghdad close ×100, date only");
eq(F.parseCityCsv(csv, "erbil").per100, 167600, "other city works");
eq(F.parseCityCsv(H + "2026-12-14,1680.0,,1,1,1,1,,\n", "baghdad").per100, 168000, "empty close -> open");
eq(F.parseCityCsv(H + "2026-12-13,1679,1681,,,,,,\n2026-12-14,,,,,,,,\n", "baghdad").day, "2026-12-13", "newest day with no value is skipped (no invented price)");
eq(F.parseCityCsv(H + "2026-12-15,16.8,16.9,,,,,,\n2026-12-14,1680,1682,,,,,,\n", "baghdad").day, "2026-12-14", "typo row (16.9) ignored");
eq(F.parseCityCsv(H + "2026-12-14,1680,1682,,,,,,\n2026-12-12,1600,1601,,,,,,\n", "baghdad").day, "2026-12-14", "unsorted rows: newest date wins");
eq(F.parseCityCsv("﻿" + H.replace(/\n/, "\r\n") + "2026-12-14,1680,1682,,,,,,\r\n", "baghdad").per100, 168200, "BOM + Windows line ends");
eq(!!F.parseCityCsv("date,usd\n2026-12-14,1680\n", "baghdad").error, true, "renamed columns -> error, nothing saved");
eq(!!F.parseCityCsv("", "baghdad").error, true, "empty file -> error");
eq(!!F.parseCityCsv("<html>rate limited</html>", "baghdad").error, true, "html instead of csv -> error");
eq(F.csvRows('a,"b,c",d\n')[0], ["a", "b,c", "d"], "quoted comma");
// --- JSON source (for switching later)
const NOW = "2026-12-15T09:00:00.000Z";
r = F.parseParallelJson({ data: { unit: "IQD per 1 USD", parallel: { sell: 1681, publishedAt: "2026-12-15T08:14:00Z" } } }, NOW);
eq([r.per100, r.observedAt, r.precision], [168100, "2026-12-15T08:14:00.000Z", "time"], "json per 1 USD");
eq(!!F.parseParallelJson({ data: { parallel: { sell: 1681 } } }, NOW).error, true, "json without publish time is refused (no invented date)");
eq(!!F.parseParallelJson({ data: { parallel: { sell: 1681, publishedAt: "2027-01-01T00:00:00Z" } } }, NOW).error, true, "future time refused");
// --- decide: newer only, jump guard
const prev = { per_100_usd: 168000, observed_at: "2026-12-14T09:00:00.000Z" };
eq(F.decide(prev, { per100: 168300, observedAt: "2026-12-15T09:00:00.000Z" }).save, true, "newer day saved");
eq(F.decide(prev, { per100: 168300, observedAt: "2026-12-14T09:00:00.000Z" }).reason, "not newer than stored price", "same day not saved again (date doesn't move)");
eq(F.decide(prev, { per100: 168300, observedAt: "2026-12-13T09:00:00.000Z" }).save, false, "older not saved");
eq(F.decide({ per_100_usd: 168000, observed_at: "2026-12-15T17:30:00.000Z" }, { per100: 168300, observedAt: "2026-12-15T09:00:00.000Z" }).save, false, "manual price entered later today is not overwritten by the day's file");
eq(F.decide(prev, { per100: 199000, observedAt: "2026-12-15T09:00:00.000Z" }).save, false, "18% jump refused");
eq(F.decide(null, { per100: 168000, observedAt: "2026-12-15T09:00:00.000Z" }).save, true, "first price saved");
eq(F.decide(prev, { error: "source unreachable: timeout" }), { save: false, reason: "source unreachable: timeout" }, "outage: nothing saved, last price kept");
console.log(bad ? `${bad}/${n} FAILED` : `fx: ${n}/${n} passed`); process.exit(bad ? 1 : 0);
