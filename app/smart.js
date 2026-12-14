/* DAFTER smart entry: turns one Iraqi phrase into a typed draft. Pure, offline, no AI. Never saves anything.
   Layers on top of DafterParse.parseEntry (unchanged) and Dafter.fin. Works in the browser and in Node tests. */
(function (root) {
  "use strict";
  var P = (root.DafterParse), F = (root.Dafter && root.Dafter.fin), A = root.DafterAmount;
  if (typeof module !== "undefined" && module.exports) { P = P || root.DafterParse; F = F || require("./finance.js"); A = A || require("./amount.js"); }
  var S = {};
  function n(s) { return P.normalize(String(s || "")); }
  function words(s) { return n(s).split(/[\s,]+/).filter(Boolean); }
  function strip(w) { return w.replace(/^ال/, ""); }
  var PAY_VERBS = ["دفعت", "سددت", "دفع", "سدد", "حاسبت", "ادفع", "سدّدت"].map(n);
  var PLAN_WORDS = ["اشتري", "اشتر", "اخطط", "مخطط", "راح", "ابي", "اريد", "احتاج"].map(n);
  var KIND_WORDS = { generator: ["مولد", "مولده", "مولدة", "المولد", "المولده", "الاهلي"], rent: ["ايجار", "الايجار", "كري", "الكري"], internet: ["انترنت", "الانترنت", "نت", "النت"], phone: ["هاتف", "الهاتف", "تلفون", "التلفون", "رصيد"], installment: ["قسط", "القسط", "اقساط", "الاقساط"], subscription: ["اشتراك", "الاشتراك", "اشتراكات"], utility: ["كهرباء", "الكهرباء", "ماء", "الماء", "ماي"], family: [] };
  var PLAN_KIND = [["car", /سياره|صيانه|ميكانيك|زيت/], ["device", /جهاز|موبايل|لابتوب|تلفزيون|ثلاجه|غساله|تلفون/], ["travel", /سفر|رحله|حجز|تذكره/], ["seasonal_clothes", /ملابس|قماش|جاكيت|حذاء|بدله/], ["furniture", /اثاث|كنب|سرير|طاوله|دولاب/], ["study", /دراس|جامعه|كتب|رسوم|قرطاسيه/], ["occasion", /هديه|مناسبه|عرس|زواج|عيد|خطوبه|تخرج/]];
  var TIME_WORDS = { "الصبح": "09:00", "صباحا": "09:00", "الظهر": "13:00", "العصر": "16:00", "المغرب": "18:00", "بالليل": "21:00", "الليل": "21:00", "المسا": "19:00", "مساء": "19:00" };
  var DROP = ["باچر", "باجر", "بكره", "بكرا", "اليوم", "امس", "البارحه", "بعد", "لباجر"].map(n);
  var TIME_KEYS = Object.keys(TIME_WORDS).map(n);

  function fmt(x) { return Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  S.fmt = fmt;

  /* compound amounts ("2 مليون و200 الف" = 2,200,000, "مليون ومية" = 1,100,000) come from the shared reader (amount.js) */
  S.adjustAmount = function (norm, amount) { return A.compound(norm, amount); };
  /* a typed amount that would change value if guessed: "12.50" (IQD has no fractions) or "25.000" (thousands or fraction?) */
  function amountIssue(norm, amount) {
    var s = A.digits(norm);
    if (/(^|[^\d.,])\d+\.\d{3}(?![\d.,])/.test(s) && !/\d\s*(مليون|ملايين|الف|الاف)/.test(s)) return A.MSG.dot3;
    if (amount && Math.round(amount) !== amount) return A.MSG.fraction;
    return null;
  }

  function dayLabel(date, today) { if (!date || date === today) return "اليوم"; if (date === F.addD(today, 1)) return "باچر"; if (date === F.addD(today, -1)) return "أمس"; return date; }
  function catByName(cats, name) { if (!name) return null; for (var i = 0; i < cats.length; i++) if (cats[i].name === name) return cats[i]; return null; }
  function done(o) { o.ok = o.needs.length === 0; return o; }

  S.classify = function (text, ctx) {
    var raw = String(text || "").trim(), today = ctx.today, cats = ctx.categories || [], norm = n(raw), toks = words(raw);
    var out = { kind: "unknown", raw: raw, fields: {}, needs: [], warn: [], summary: "" };
    if (!raw) return done(Object.assign(out, { needs: ["text"] }));
    var base = P.parseEntry(raw, today), asExp = P.parseEntry("صرفت " + raw, today);   // asExp: lets the base parser find category/description for verb-less phrases
    var amount = S.adjustAmount(norm, base.amount || asExp.amount), issue = amountIssue(norm, amount);
    if (issue) { amount = undefined; out.warn.push(issue); }
    var hasPay = toks.some(function (t) { return PAY_VERBS.indexOf(t) >= 0; });

    if (base.intent === "appointment" || base.intent === "saving_goal") return done(Object.assign(out, { kind: "unsupported", warn: ["هذا النوع من الإدخال ما مدعوم هنا بعد."] }));

    /* 1) income */
    if (base.intent === "income") {
      out.kind = "income"; out.fields = { amount: amount, description: base.description || "", date: base.date || today };
      if (!amount) out.needs.push("amount");
      out.summary = "دخل مستلَم" + (amount ? " · " + fmt(amount) + " د.ع" : "") + " · " + dayLabel(out.fields.date, today);
      return done(out);
    }

    /* 2) commitment payment (never an expense: FINANCE.md rule) */
    var kindHit = null; Object.keys(KIND_WORDS).forEach(function (k) { if (!kindHit && KIND_WORDS[k].some(function (w) { return toks.indexOf(n(w)) >= 0; })) kindHit = k; });
    var live = (ctx.commitments || []).filter(function (c) { return c.is_active !== false && !c.deleted_at; });
    var match = null;
    live.forEach(function (c) {
      var nt = words(c.name).map(strip).filter(function (w) { return w.length >= 3; }), hit = nt.some(function (w) { return toks.map(strip).indexOf(w) >= 0; });
      if (!match && (hit || (kindHit && c.kind === kindHit))) match = c;
    });
    if (match || (kindHit && (hasPay || amount))) {
      if (!match) { out.kind = "commitment_missing"; out.fields = { amount: amount, kind: kindHit }; out.warn.push("ما لقيت التزام بهذا الاسم. ضيفه من صفحة الالتزامات أول، حتى ما ينحسب مصروف عادي."); out.needs.push("commitment"); out.summary = "دفعة التزام غير معروف"; return done(out); }
      var date = base.date || today, ms = date.slice(0, 7) + "-01";
      var item = F.commitmentsMonth(live, ctx.commitmentPayments || [], ms).filter(function (i) { return i.commitment.id === match.id && i.status === "due"; })[0];
      out.kind = "commitment_payment"; out.fields = { commitmentId: match.id, name: match.name, amount: amount || null, dueDate: item && item.due_date, paidOn: date, expected: +match.expected_amount };
      if (!item) { out.needs.push("occurrence"); out.warn.push(match.name + " مدفوع أو مو مستحق بهذا الشهر."); }
      if (!amount) { if (match.amount_type === "fixed" && +match.expected_amount > 0) { out.fields.amount = +match.expected_amount; out.warn.push("استخدمت المبلغ المتوقع. غيّره إذا دفعت مبلغ ثاني."); out.suggested = true; } else out.needs.push("amount"); }
      out.summary = "دفعة التزام · " + match.name + (out.fields.amount ? " · " + fmt(out.fields.amount) + " د.ع" : "") + " · " + dayLabel(date, today);
      return done(out);
    }

    /* 3) money going out: planned (future) or variable expense */
    var catName = asExp.category, cat = catByName(cats, catName), future = (base.date || asExp.date) && (base.date || asExp.date) > today;
    var planWord = toks.some(function (t) { return PLAN_WORDS.indexOf(t) >= 0; });
    if (amount && (future || /مخطط|اخطط/.test(norm))) {
      var pk = "other"; PLAN_KIND.forEach(function (x) { if (pk === "other" && x[1].test(norm)) pk = x[0]; });
      var nm = (asExp.description || base.description || raw).replace(/^(اشتري|اشتر)\s+/, "").trim();
      out.kind = "planned"; out.fields = { name: nm, planKind: pk, amount: amount, date: future ? (base.date || asExp.date) : null };
      out.summary = "مصروف مخطط · " + nm + " · " + fmt(amount) + " د.ع" + (out.fields.date ? " · " + dayLabel(out.fields.date, today) : "") + " (ما ينخصم لحد ما تدفعه)";
      return done(out);
    }
    if (amount || cat || issue) {
      out.kind = "expense"; var d2 = base.date || asExp.date || today; if (d2 > today) d2 = today;
      out.fields = { amount: amount || null, categoryName: catName || "", categoryId: cat ? cat.id : "", description: asExp.description || "", date: d2 };
      if (!amount) out.needs.push("amount");
      if (!cat) out.needs.push("category");
      out.summary = "مصروف" + (catName ? " · " + catName : "") + (amount ? " · " + fmt(amount) + " د.ع" : "") + " · " + dayLabel(d2, today);
      return done(out);
    }

    /* 4) otherwise: a task */
    var tm = null, rest = raw.split(/\s+/).filter(function (w) { var nw = n(w); if (TIME_KEYS.indexOf(nw) >= 0) { tm = TIME_WORDS[Object.keys(TIME_WORDS).filter(function (k) { return n(k) === nw; })[0]]; return false; } return DROP.indexOf(nw) < 0; });
    var title = rest.join(" ").trim();
    if (!title) return done(Object.assign(out, { needs: ["text"] }));
    out.kind = "task"; out.fields = { title: title, date: base.date || today, time: tm };
    out.summary = "مهمة · " + title + " · " + dayLabel(out.fields.date, today) + (tm ? " · " + tm : "");
    return done(out);
  };

  if (typeof module !== "undefined" && module.exports) module.exports = S; else { root.Dafter = root.Dafter || {}; root.Dafter.smart = S; }
})(typeof window !== "undefined" ? window : global);
