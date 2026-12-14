/* R01: one amount reader for every field and sentence. Run: node tests/amount.test.js */
global.window = {}; require("../app/parse-entry.global.js"); global.DafterParse = window.DafterParse;
const A = require("../app/amount.js"); const S = require("../app/smart.js");
let n = 0, bad = 0;
function eq(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", m, "\n  got ", JSON.stringify(a), "\n  want", JSON.stringify(b)); } }
const p = (s) => { const r = A.parse(s); return r.ok ? r.value : r.reason; };
// same value in every script
["25000", "٢٥٠٠٠", "۲۵۰۰۰", "25,000", "25٬000", "٢٥،٠٠٠", " 25000 ", "25000 د.ع", "25,000 دينار", "025000"].forEach(s => eq(p(s), 25000, "field " + s));
// never silently change the value
eq(p("12.50"), "fraction", "12.50 refused, not 1250");
eq(p("١٢٫٥٠"), "fraction", "Arabic decimal sign refused");
eq(p("25.000"), "dot3", "25.000 ambiguous");
eq(p("25.500"), "dot3", "25.500 ambiguous");
eq(p("12.0"), 12, "12.0 = 12");
eq(p("1,250.00"), 1250, "1,250.00 = 1250");
eq(p("25,00"), "format", "bad comma grouping");
eq(p("2,50,000"), "format", "Indian grouping refused");
eq(p("-500"), "format", "negative refused");
eq(p("0"), "zero", "zero");
eq(p(""), "empty", "empty");
eq(p("abc"), "format", "letters");
eq(p("20000000000"), "too_big", "over 10 billion");
eq(p("10000000000"), 10000000000, "10 billion ok");
// words typed in a field
eq(p("25 الف"), 25000, "25 الف in field");
eq(p("2 مليون و200 الف"), 2200000, "compound in field");
eq(p("مليون ونص"), 1500000, "مليون ونص in field");
// compound sentences
const ctx = { today: "2026-12-14", categories: [{ id: "f", name: "البنزين" }], commitments: [], commitmentPayments: [] };
const amt = (t) => S.classify(t, ctx).fields.amount;
eq(amt("استلمت 2 مليون و200 الف"), 2200000, "2 مليون و200 الف");
eq(amt("استلمت ٢ مليون و٢٠٠ الف"), 2200000, "Arabic digits compound");
eq(amt("استلمت مليونين و500 الف"), 2500000, "مليونين و500 الف");
eq(amt("استلمت مليونين"), 2000000, "مليونين");
eq(amt("استلمت 3 ملايين و نص"), 3500000, "3 ملايين و نص");
eq(amt("استلمت ثلاث ملايين وربع"), 3250000, "ثلاث ملايين وربع");
eq(amt("استلمت مليون و200 الف"), 1200000, "مليون و200 الف");
eq(amt("استلمت مليون ومية"), 1100000, "مليون ومية");
eq(amt("استلمت مليون وميتين"), 1200000, "مليون وميتين");
eq(amt("استلمت مليون و200"), 1200000, "مليون و200 (spoken thousands)");
eq(amt("استلمت 1.5 مليون"), 1500000, "1.5 مليون");
eq(amt("بنزين 25,000"), 25000, "commas in sentence");
eq(amt("بنزين ٢٥٠٠٠"), 25000, "Arabic digits in sentence");
eq(amt("بنزين ۲۵۰۰۰"), 25000, "Persian digits in sentence");
eq(amt("بنزين 25 الف"), 25000, "25 الف sentence");
eq(amt("بنزين الفين"), 2000, "الفين");
let r = S.classify("بنزين 12.50", ctx); eq([r.kind, r.fields.amount, r.needs.indexOf("amount") >= 0, r.warn[0] === A.MSG.fraction], ["expense", null, true, true], "12.50 in sentence asks, never 1250");
r = S.classify("بنزين 25.000", ctx); eq([r.fields.amount, r.needs.indexOf("amount") >= 0, r.warn[0] === A.MSG.dot3], [null, true, true], "25.000 in sentence asks");
r = S.classify("12.50", ctx); eq([r.kind, r.ok], ["expense", false], "bare 12.50 is not turned into a task");
r = S.classify("استلمت 2.5 مليون", ctx); eq([r.fields.amount, r.warn.length], [2500000, 0], "2.5 مليون has no warning");
eq(A.compound("بنزين 25 الف", 25000), 25000, "no compound -> unchanged");
eq(A.fmt(2200000), "2,200,000", "fmt");
// Iraqi spoken thousands (bug from iPhone: "حلاقة ٥ لاف" was read as 5 dinars)
eq(amt("حلاقة ٥ لاف"), 5000, "٥ لاف");
eq(amt("حلاقة 5 الاف"), 5000, "5 الاف");
eq(amt("تكسي خمس تلاف"), 5000, "خمس تلاف");
eq(amt("تكسي 5k"), 5000, "5k");
eq(amt("رز 5kg 10 الاف"), 10000, "5kg is not 5,000");
eq(amt("حلاقة ٥ آلاف"), 5000, "آلاف");
// R02: a bare small number asks, never guesses
r = S.classify("حلاقة 5", ctx); eq([r.ok, r.needs.includes("amount_unit"), r.fields.amountChoices], [false, true, [5000, 5]], "حلاقة 5 asks 5,000 or 5");
r = S.classify("استلمت 750", ctx); eq([r.kind, r.fields.amountChoices], ["income", [750000, 750]], "income 750 asks");
r = S.classify("بنزين 25 الف", ctx); eq([r.needs.includes("amount_unit"), r.fields.amountChoices], [false, undefined], "unit given: no question");
r = S.classify("بنزين 2500", ctx); eq(r.fields.amountChoices, undefined, "2500 needs no question");
// remembered category for a word the keyword list doesn't know
r = S.classify("حلاقة ٥ لاف", Object.assign({}, ctx, { categories: ctx.categories.concat([{ id: "o", name: "مصاريف أخرى" }]), catMemory: { "حلاقه": "o" } }));
eq([r.fields.categoryName, r.ok], ["مصاريف أخرى", true], "remembered category used");
r = S.classify("حلاقة ٥ لاف", Object.assign({}, ctx, { catMemory: { "حلاقه": "deleted-cat" } }));
eq(r.needs.includes("category"), true, "memory pointing to a missing category is ignored");
eq(S.memKeys("صرفت حلاقة ٥ لاف اليوم"), ["حلاقه"], "memory keys skip verbs, numbers, units, dates");
console.log(bad ? `${bad}/${n} FAILED` : `amount: ${n}/${n} passed`); process.exit(bad ? 1 : 0);
