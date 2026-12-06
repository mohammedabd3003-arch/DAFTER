const R = require("../app/receipt.js"); let n = 0, bad = 0;
function eq(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", m, "\n  got ", JSON.stringify(a), "\n  want", JSON.stringify(b)); } }
const today = "2026-12-06";
// ---- numbers
eq([R.toAmount("25,000"), R.toAmount("25.000"), R.toAmount("1,250.50"), R.toAmount("12,50"), R.toAmount("٢٥٬٠٠٠"), R.toAmount("1.250,75"), R.toAmount("500")], [25000, 25000, 1250.5, 12.5, 25000, 1250.75, 500], "amount formats");
eq(R.numbers("الاجمالي ٣٥٬٠٠٠ د.ع").map(x => x.value), [35000], "arabic-indic digits");
eq(R.numbers("Total 2O,OOO").map(x => [x.value, x.repaired]), [[20000, true]], "OCR O->0 repaired and flagged");
eq(R.numbers("ضريبة 5% 1,250").map(x => x.value), [1250], "percent ignored");
// ---- Arabic receipt with discount + tax
const ar = `سوبر ماركت النور
فاتورة رقم: 10452
التاريخ: ٠٦/١٢/٢٠٢٦  ٠٨:٤٥ م
رز عنبر 2 x 3,500 7,000
زيت طبخ 1 4,500
حليب 3 x 1,000 3,000
المجموع الفرعي 14,500
خصم 1,500
ضريبة 650
الإجمالي 13,650
نقدي 20,000
الباقي 6,350`;
let r = R.parse(ar, { today });
eq([r.store, r.date, r.time, r.serial, r.subtotal, r.discount, r.tax, r.total, r.totalSource, r.conf.total], ["سوبر ماركت النور", "2026-12-06", "20:45", "10452", 14500, 1500, 650, 13650, "keyword", "high"], "arabic receipt fields");
eq([r.checks.totalMatches, r.checks.itemsMatch, r.items.length], [true, true, 3], "total = sub - discount + tax, items sum to subtotal");
eq([r.items[0].qty, r.items[0].unit, r.items[0].price], [2, 3500, 7000], "item qty x unit = line");
eq([r.category, r.conf.category], ["المواد الغذائية", "medium"], "category suggested from store");
eq(r.total === 20000 || r.total === 6350, false, "cash / change are never the total");
// ---- English receipt
const en = `PETRO STATION
Invoice No: INV-2291
Date: 2026-12-05 14:20
Fuel 20 L        25,000
Subtotal         25,000
VAT 0%                0
Total            25,000
Cash             30,000
Change            5,000`;
r = R.parse(en, { today });
eq([r.store, r.date, r.time, r.serial, r.total, r.category], ["PETRO STATION", "2026-12-05", "14:20", "INV-2291", 25000, "البنزين"], "english receipt");
// ---- mismatch is flagged and confidence drops
r = R.parse(ar.replace("الإجمالي 13,650", "الإجمالي 15,650"), { today }); eq([r.checks.totalMatches, r.conf.total, r.warnings.includes("total_mismatch")], [false, "low", true], "wrong grand total flagged");
// ---- total computed when missing
r = R.parse(ar.replace("الإجمالي 13,650\n", ""), { today }); eq([r.total, r.totalSource, r.conf.total], [13650, "computed", "medium"], "total computed from parts");
// ---- unclear digits
r = R.parse(en.replace("Total            25,000", "Total            2S,OOO"), { today }); eq([r.total, r.warnings.includes("digits_repaired") || r.checks.totalMatches === true], [25000, true], "unclear digits repaired and still validated");
// ---- not a receipt
eq(R.parse("صورة منظر طبيعي جميل\nسماء زرقاء", { today }).kind, "not_receipt", "non-receipt text");
eq(R.parse("", { today }).kind, "not_receipt", "empty ocr");
// ---- dates
eq(R.findDate("06/12/2026", today).date, "2026-12-06", "dd/mm/yyyy"); eq(R.findDate("25/12/2026", today).date, "2026-12-25", "dd>12 certain");
eq(R.findDate("12/25/2026", today).date, "2026-12-25", "mm/dd when second >12"); eq(R.findDate("03/04/2026", today).ambiguous, true, "ambiguous flagged");
eq(R.findDate("6 كانون الأول 2026", today).date, "2026-12-06", "arabic month name"); eq(R.findDate("2026/13/40", today), null, "invalid date rejected");
eq(R.findDate("2026-12-20", today).warn, ["future"], "future date warned");
// ---- skewed / low-light / multi-page / USD
r = R.parse("MARKET\n٠٦/١٢/٢٠٢٦\nTotal $ 12.50\nSubtotal 12.50", { today }); eq([r.currency, r.warnings.includes("currency_USD"), r.total], ["USD", true, 12.5], "USD receipt flagged for manual IQD");
const p1 = "مطعم الشام\nرقم الفاتورة 77\nشاورما 2 x 3,000 6,000\nعصير 1,500", p2 = "المجموع الفرعي 7,500\nالإجمالي 7,500\n٠٦/١٢/٢٠٢٦";
r = R.parse(R.mergePages([p1, p2]), { today }); eq([r.store, r.total, r.items.length, r.date, r.category], ["مطعم الشام", 7500, 2, "2026-12-06", "المطاعم"], "two pages merge into one receipt");
// ---- duplicates
const rec = { store: "سوبر ماركت النور", date: "2026-12-06", total: 13650, serial: "10452", imageHash: "f0f0f0f0f0f0f0f0", fileHash: "abc" };
const ex = [{ id: 1, amount: 13650, spent_on: "2026-12-06", receipt_hash: "f0f0f0f0f0f0f0f1", receipt_meta: { store: "سوبر ماركت النور", serial: "10452", fileHash: "zzz" } }];
eq(R.checkDuplicate(rec, ex).level, "exact", "same photo (near-identical hash) is blocked");
eq(R.checkDuplicate(Object.assign({}, rec, { imageHash: "0f0f0f0f0f0f0f0f" }), ex).reason, "same_serial", "same serial + store is blocked");
eq(R.checkDuplicate(Object.assign({}, rec, { imageHash: "0f0f0f0f0f0f0f0f", serial: null }), ex).level, "likely", "same day+amount+store warns");
eq(R.checkDuplicate(Object.assign({}, rec, { imageHash: "0f0f0f0f0f0f0f0f", serial: null, store: "محل ثاني" }), [Object.assign({}, ex[0], { receipt_meta: { store: "اسم مختلف" } })]).level, "possible", "same day+amount other store = possible");
eq(R.checkDuplicate(Object.assign({}, rec, { imageHash: "0f0f0f0f0f0f0f0f", serial: "999", total: 5000 }), ex).level, "none", "different receipt passes");
eq(R.checkDuplicate(rec, []).level, "none", "no history");
// ---- image maths: synthetic text lines tilted 4 degrees
function synth(w, h, deg) { const g = new Uint8ClampedArray(w * h).fill(230), t = Math.tan(deg * Math.PI / 180); for (let line = 0; line < 12; line++) for (let x = 20; x < w - 20; x++) for (let k = 0; k < 3; k++) { const y = Math.round(40 + line * 22 + k + (x - w / 2) * t); if (y >= 0 && y < h) g[y * w + x] = 30; } return g; }
const sk = R.estimateSkew(synth(400, 330, 4), 400, 330); eq(Math.abs(Math.abs(sk) - 4) <= 1, true, "skew ~4deg detected: " + sk);
eq(Math.abs(R.estimateSkew(synth(400, 330, 0), 400, 330)) <= 0.5, true, "straight image ~0");
const dim = new Uint8ClampedArray(10000).map((_, i) => 90 + (i % 7) * 4); const lv = R.autoLevels(dim); eq(R.contrast(lv) > R.contrast(dim) * 2, true, "auto-levels raises contrast on a dim photo");
const gA = new Uint8ClampedArray(64 * 64).map((_, i) => (i % 64) < 32 ? 50 : 200), gB = gA.map(v => v + 6); eq(R.hamming(R.aHash(gA, 64, 64), R.aHash(gB, 64, 64)), 0, "ahash robust to brightness change");
eq(R.hamming(R.aHash(gA, 64, 64), R.aHash(new Uint8ClampedArray(64 * 64).map((_, i) => (Math.floor(i / 64)) % 16 < 8 ? 40 : 210), 64, 64)) > 4, true, "ahash differs for different images");
console.log(n + " checks, " + bad + " failed"); process.exit(bad ? 1 : 0);
