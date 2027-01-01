/* نرتّبها «حاسبة العلاوة والترفيع»: screen. Rules and sources live in app/entitle.js.
   Inputs stay in the career file (career_profile.details, details.calc). A date reaches «مواعيدي» only when the person presses the button. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, C = D.career, E = D.entitle, U = D.ui;
  var MONTHS = ["شهر", "شهرين", "أشهر"], DAYS = ["يوم", "يومين", "أيام"], TR = { raise: ["العلاوة الجاية", "آخر علاوة"], promotion: ["الترفيع الجاي", "آخر ترفيع"] };
  function txt(t) { return document.createTextNode(t); }
  function long(ymd) { return D.shortDate(ymd) + " " + ymd.slice(0, 4); }
  function dinar(v, plus) { return [D.mnum(v), txt(" د.ع" + (plus ? " زيادة" : ""))]; }
  function row(t, v, cls) { return el("div", cls ? { class: cls } : null, [el("dt", { text: t }), el("dd", null, [].concat(v).map(function (x) { return typeof x === "string" ? txt(x) : x; }))]); }
  var chain = Promise.resolve(); function queue(fn) { var p = chain.then(fn); chain = p.catch(function () {}); return p; }
  function oops(x) { D.toast(D.friendly(x, "ما انحفظ"), true); }

  /* the confirmed adjustments, joined with the log they point to */
  function adjust(det, recs) {
    var o = det.calc || {}, L = o.letters || {}, V = o.leaves || {};
    return { letters: recs.filter(function (r) { return r.kind === "thanks" && L[r.id]; }).map(function (r) { return { on: r.on_date, m: L[r.id] }; }),
      leaves: recs.filter(function (r) { return r.kind === "leave" && V[r.id]; }).map(function (r) { return { from: r.on_date, to: r.to_date, mode: V[r.id] }; }), pens: o.pens || [] };
  }
  function work(det, tracks, recs, today) {
    var last = function (k) { return (tracks.filter(function (t) { return t.kind === k; })[0] || {}).last_date || null; }, d = { det: det, raise: last("raise"), promotion: last("promotion"), adj: adjust(det, recs) };
    return { raise: E.raise(d, today), promotion: E.promotion(d, today), last: { raise: d.raise, promotion: d.promotion } };
  }
  /* the row inside «مسيرتي الوظيفية» */
  D.calcEntry = function (det, tracks, recs) {
    var today = D.now().ymd, r = work(det, tracks, recs, today), a = [["raise", "العلاوة"], ["promotion", "الترفيع"]].filter(function (k) { return r[k[0]].date; }).map(function (k) { return k[1] + " " + long(r[k[0]].date); });
    return el("a", { class: "card duty-next", href: "#/calc", id: "carCalc" }, [el("span", { class: "dn-i", "aria-hidden": "true" }, [D.icon("up", 22)]), el("div", { class: "dn" }, [el("p", { class: "dn-t", text: "حاسبة العلاوة والترفيع" }), el("p", { class: "dn-s", text: a.length ? "تقديري: " + a.join(" · ") : "الموعد الجاي والراتب والمخصصات، من المصادر الرسمية" })]), D.icon("next", 16)]);
  };

  D.calcView = function () {
    return Promise.all([U.soft(D.db.all("career_profile"), null), U.soft(D.db.all("career_tracks"), []), U.soft(D.db.all("career_records"), [])]).then(function (got) {
      var h = el("h1", { text: "حاسبة العلاوة والترفيع" }); if (got[0] === null) return el("div", { class: "page-in" }, [h, el("p", { class: "muted card", text: "هذا القسم يشتغل بعد تحديث قاعدة البيانات. باقي التطبيق ما يتأثر." })]);
      var today = D.now().ymd, prof = got[0][0] || null, det = (prof && prof.details) || {}, tracks = got[1], recs = got[2], open = {}, w = el("div", { class: "page-in career calc" }), body = el("div", { class: "stack", id: "calcBody" });
      w.append(h, el("p", { class: "calc-est", id: "calcEst" }, [D.icon("alert", 18), el("span", { text: "كل النتائج تقديرية. المعتمد هو الأمر الإداري من دائرتك." })]), body); show(); return w;

      function calc() { return det.calc || {}; }
      function track(k) { return tracks.filter(function (t) { return t.kind === k; })[0] || null; }
      function saveDet(next) { return queue(function () { return prof ? D.db.update("career_profile", prof.id, { details: next }) : D.db.insert("career_profile", { details: next }); }).then(function (x) { prof = x || prof; det = next; }); }
      function saveCalc(patch) { var c = Object.assign({}, calc(), patch); Object.keys(c).forEach(function (k) { if (c[k] === "" || c[k] === false || c[k] === null || (typeof c[k] === "object" && !Object.keys(c[k]).length)) delete c[k]; }); var next = Object.assign({}, det); if (Object.keys(c).length) next.calc = c; else delete next.calc; return saveDet(next); }
      function saveTrack(kind, patch) { return queue(function () { var t = track(kind); return (t ? D.db.update("career_tracks", t.id, patch) : D.db.insert("career_tracks", Object.assign({ kind: kind, remind_days: C.REMIND, status: "none", checklist: [] }, patch))).then(function (x) { if (t) Object.assign(t, patch, x || {}); else tracks.push(x); }); }); }

      function show() {
        var r = work(det, tracks, recs, today), b = E.base(det); body.querySelectorAll("details").forEach(function (f) { open[f.dataset.o || f.id] = f.open; });      // what was open stays open
        body.replaceChildren.apply(body, [inputs(b, r), result("raise", r, b), result("promotion", r, b), pay(b), changes(), sources()]);
      }

      /* ---- what the person typed ---- */
      function inputs(b, r) {
        var full = det.grade && det.step && det.cert && (r.last.raise || r.last.promotion || det.hired), rows = [det.grade && row("الدرجة", "الدرجة " + det.grade), det.step && row("المرحلة", String(det.step)), det.cert && row("الشهادة المحتسبة", det.cert), b.value && row("الراتب الاسمي", dinar(b.value)), r.last.raise && row("آخر علاوة", long(r.last.raise)), r.last.promotion && row("آخر ترفيع", long(r.last.promotion)), !r.last.raise && !r.last.promotion && det.hired && row("تاريخ التعيين", long(det.hired))].filter(Boolean);
        var host = el("section", { class: "card stack", id: "calcIn" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "معلوماتي" }), rows.length ? el("button", { class: "btn quiet sm", type: "button", id: "calcEdit", text: "تعديل", onclick: inputSheet }) : null])]);
        if (rows.length) host.append(el("dl", { class: "kdl" }, rows)); if (!full) host.append(el("p", { class: "muted small", text: rows.length ? "كمّل الدرجة والمرحلة والشهادة وآخر أمر، وتطلع النتيجة كاملة." : "اكتب درجتك ومرحلتك وشهادتك وتاريخ آخر علاوة وآخر ترفيع. الباقي علينا." }));
        if (!rows.length) host.append(el("button", { class: "btn primary block", type: "button", id: "calcEdit", text: "ابدأ الحساب", onclick: inputSheet }));
        if (b.differ) host.append(el("div", { class: "calc-q", id: "calcDiffer" }, [el("p", null, [txt("راتبك المكتوب "), D.mnum(b.mine), txt("، والجدول يقول "), D.mnum(b.table), txt(". على أي واحد نحسب؟")]), U.seg([["mine", "المكتوب"], ["table", "الجدول"]], calc().use === "table" ? "table" : "mine", function (v) { saveCalc({ use: v === "table" ? "table" : "" }).then(show).catch(function (x) { oops(x); show(); }); }, "الراتب المعتمد بالحساب")]));
        return host;
      }
      function opts(a) { return [["", "اختار"]].concat(a.map(function (x) { return [String(x), String(x)]; })); } function nums(n) { var a = []; for (var i = 1; i <= n; i++) a.push(i); return a; }
      function inputSheet() {
        var last = { raise: (track("raise") || {}).last_date || "", promotion: (track("promotion") || {}).last_date || "" }, asked = false, dlg, box = el("div"), save = el("button", { class: "btn primary block", type: "submit", id: "ciSave", text: "احسب" });
        var g = U.sel("ciGrade", opts(nums(10)), String(det.grade || "")), s = U.sel("ciStep", opts(nums(11)), String(det.step || "")), c = U.sel("ciCert", opts(C.CERTS), det.cert || ""), nom = D.amount.field(el("input", { type: "text", id: "ciNom", inputmode: "numeric", class: "num", autocomplete: "off", value: det.nominal ? D.fmt(det.nominal) : "" }));
        var lr = el("input", { type: "date", id: "ciRaise", value: last.raise, past: "40", "aria-label": "آخر علاوة" }), lp = el("input", { type: "date", id: "ciProm", value: last.promotion, past: "40", "aria-label": "آخر ترفيع" }), hi = el("input", { type: "date", id: "ciHired", value: det.hired || "", past: "60", "aria-label": "تاريخ التعيين" });
        dlg = U.sheet("معلومات الحساب", [el("form", { class: "stack", novalidate: true, onsubmit: function (e) {
          e.preventDefault(); var bad = nom.value.trim() && nom.bad && nom.bad(); if (bad) { nom.focus(); return D.msg(box, bad, true); } if ([lr, lp, hi].some(function (x) { return x.value && x.value > today; })) return D.msg(box, "أكو تاريخ بالمستقبل. اكتب تاريخ آخر أمر صدر.", true);
          var old = [["raise", lr.value], ["promotion", lp.value]].filter(function (x) { var t = track(x[0]); return x[1] && t && t.next_date && t.next_date <= x[1]; });      // the saved date belongs to the order before this one
          if (old.length && !asked) { asked = true; return D.msg(box, "موعد " + old.map(function (x) { return C.TRACKS[x[0]][0] + " المحفوظ " + long(track(x[0]).next_date); }).join(" و") + " صار قديم. اضغط «احسب» مرة ثانية حتى ينشال.", true); } save.disabled = true;
          var next = Object.assign({}, det); [["grade", g.value], ["step", s.value], ["cert", c.value], ["nominal", nom.num() || ""], ["hired", hi.value]].forEach(function (x) { if (x[1]) next[x[0]] = x[1]; else delete next[x[0]]; });
          var jobs = [["raise", lr.value], ["promotion", lp.value]].filter(function (x) { return x[1] !== last[x[0]]; });
          saveDet(next).then(function () { return jobs.reduce(function (p, x) { return p.then(function () { var patch = { last_date: x[1] || null }; if (old.some(function (o) { return o[0] === x[0]; })) patch.next_date = null; return saveTrack(x[0], patch); }); }, Promise.resolve()); })
            .then(function () { dlg.close(); show(); }).catch(function (x) { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
        } }, [el("div", { class: "grid2" }, [U.field("الدرجة", g, "ciGrade"), U.field("المرحلة", s, "ciStep")]), U.field("الشهادة المحتسبة بأمرك الإداري", c, "ciCert"), U.field("الراتب الاسمي بأمرك (اختياري)", nom, "ciNom"), el("p", { class: "muted small", text: "إذا تركته فارغ ناخذه من الجدول الرسمي." }), U.field("تاريخ آخر علاوة", lr, "ciRaise"), U.field("تاريخ آخر ترفيع", lp, "ciProm"), U.field("تاريخ التعيين، إذا بعدك ما ترفّعت", hi, "ciHired"), box, save])]);
      }

      /* ---- next raise / next promotion ---- */
      function why(kind, x) {
        var l = ["نحسب من " + ({ raise: "آخر علاوة", promotion: "آخر ترفيع", hired: "تاريخ التعيين" })[x.from] + ": " + long(x.base), "+ " + (x.years === 1 ? "سنة خدمة" : x.years + " سنوات للدرجة " + det.grade)];
        if (x.minus) l.push("− " + C.count(x.minus, MONTHS) + " قدم من كتب الشكر اللي أكدتها"); if (x.plus) l.push("+ " + C.count(x.plus, DAYS) + " من الإجازات اللي أكدتها");
        if (x.used.pen) l.push("+ " + C.count(E.delay(x.used.pen), MONTHS) + " تأخير: " + penName(x.used.pen)); if (x.used.over) l.push("القدم من الشكر أكثر شي 3 أشهر بالسنة.");
        if (kind === "raise" && x.from === "promotion") l.push("الترفيع بدّل راتبك، فالسنة تبدي منه."); return l;
      }
      function result(kind, r, b) {
        var x = r[kind], t = track(kind), host = el("section", { class: "card stack", id: "calc_" + kind }, [el("h2", { class: "h2", text: TR[kind][0] })]);
        if (!x.date) { host.append(el("p", { class: "muted small", text: x.need === "top" ? "إنت بالدرجة الأولى. الجدول ما بيه ترفيع بعدها." : x.need === "grade" ? "حدّد درجتك حتى نعرف مدة الترفيع." : kind === "raise" ? "اكتب تاريخ آخر علاوة حتى نحسب الجاية." : "اكتب تاريخ آخر ترفيع حتى نحسب الجاي. إذا بعدك ما ترفّعت، اكتب تاريخ التعيين بمكانه." })); return host; }
        var c = C.track({ next_date: x.date }, today), a = kind === "raise" ? E.afterRaise(det) : E.afterPromotion(det, E.raisesBefore(r.raise, x)), saved = t && t.next_date === x.date;
        host.append(el("p", { class: "ct-left" + (c.left < 0 ? " past" : ""), "data-a": "date", text: long(x.date) }), el("p", { class: "muted small", text: kind === "promotion" ? c.text.replace("موعدها", "موعده") : c.text }));
        if (a && b.value) { var now = E.allowances(det, b.value), then = E.allowances(det, a.value); host.append(el("dl", { class: "kdl" }, [row(kind === "raise" ? "بعد العلاوة" : "بعد الترفيع", "الدرجة " + a.grade + (a.step ? "، المرحلة " + a.step : "")), row("الراتب الاسمي", dinar(a.value)), row("ويا المخصصات", dinar(then.total)), row("الفرق عن هسه", dinar(then.total - now.total, true), "calc-up")])); }
        else if (kind === "promotion" && b.value) host.append(el("p", { class: "muted small", text: "راتبك أعلى من جدول الدرجة الجاية، فما نگدر نقدّر الراتب بعد الترفيع." }));
        if (kind === "raise" && a && a.top) host.append(el("p", { class: "muted small", text: a.grade === 1 ? "وصلت لآخر مرحلة بالدرجة الأولى. العلاوة تستمر لحد سقف يحدده القانون، اسأل دائرتك." : "وصلت لآخر مرحلة. القانون يجيز استمرار العلاوة إذا تعذّر الترفيع، والقرار لدائرتك." }));
        if (kind === "promotion") host.append(el("p", { class: "muted small", text: "إكمال المدة وحده ما يكفي: لازم درجة شاغرة، ومؤهلات الوظيفة، وتوصية المسؤول." }));
        var f = el("details", { class: "plain", "data-a": "why", "data-o": kind }, [el("summary", { text: "شلون انحسب؟" }), el("ul", { class: "calc-why" }, why(kind, x).map(function (s) { return el("li", { text: s }); }))]); f.open = !!open[kind]; host.append(f);
        if (saved) host.append(el("p", { class: "tag ok calc-ok", "data-a": "saved", text: "محفوظ بمواعيدك" }));
        else { if (t && t.next_date) host.append(el("p", { class: "muted small", text: "موعدك المحفوظ هسه " + long(t.next_date) + "." })); host.append(el("button", { class: "btn secondary block", type: "button", "data-a": "use", text: t && t.next_date ? "بدّل موعدي المحفوظ بهذا" : "احفظه بمواعيدي وذكّرني", onclick: function () { var was = (track(kind) || {}).next_date || null; saveTrack(kind, { next_date: x.date }).then(function () { show(); D.toastUndo("انحفظ الموعد " + long(x.date), function () { return saveTrack(kind, { next_date: was }).then(show); }); }).catch(oops); } })); }
        return host;
      }

      /* ---- salary and allowances ---- */
      function pay(b) {
        var a = E.allowances(det, b.value), host = el("section", { class: "card stack", id: "calcPay" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "راتبي ومخصصاتي" }), a ? el("button", { class: "btn quiet sm", type: "button", id: "payEdit", text: "تعديل", onclick: paySheet }) : null])]);
        if (!a) { host.append(el("p", { class: "muted small", text: "حدّد الدرجة والمرحلة، أو اكتب راتبك الاسمي." })); return host; }
        host.append(el("dl", { class: "kdl" }, [row("الراتب الاسمي" + (b.from === "table" ? " (من الجدول)" : " (اللي كتبته)"), dinar(b.value))].concat(a.lines.map(function (x) { return row(x.t + (x.p ? " " + x.p + "%" : ""), dinar(x.v)); }), [row("المجموع قبل الاستقطاعات", dinar(a.total), "calc-sum")])));
        if (!det.cert) host.append(el("p", { class: "muted small", text: "حدّد الشهادة حتى تنضاف مخصصاتها." })); if (a.capped) host.append(el("p", { class: "muted small", text: "المخصصات وصلت السقف: 200% من الراتب." }));
        host.append(el("p", { class: "muted small", text: "ما محسوب: التقاعد والضريبة، والمخصصات بقوانين خاصة مثل الخدمة الجامعية والصحية والعسكرية." }));
        return host;
      }
      function paySheet() {
        var o = calc(), dlg, box = el("div"), save = el("button", { class: "btn primary block", type: "submit", id: "cpSave", text: "حفظ" });
        var dan = el("input", { type: "text", id: "cpDanger", inputmode: "numeric", maxlength: "4", class: "num", value: o.danger || "", placeholder: "من 20 إلى 30", autocomplete: "off" }), post = U.sel("cpPost", E.POSTS, o.post || ""), geo = U.sel("cpGeo", E.PLACES, String(o.geo || "")), kids = U.sel("cpKids", [["", "ماكو"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4 أو أكثر"]], String(o.kids || "")), fam = el("input", { type: "checkbox", id: "cpFamily", checked: !!o.family }), craft = el("input", { type: "checkbox", id: "cpCraft", checked: !!o.craft });
        dlg = U.sheet("مخصصاتي", [el("form", { class: "stack", novalidate: true, onsubmit: function (e) {
          e.preventDefault(); var d = E.pct(dan.value); if (d === null) { dan.focus(); return D.msg(box, "نسبة الخطورة بالقانون من 20 إلى 30.", true); } save.disabled = true;
          saveCalc({ danger: d, post: post.value, geo: geo.value, kids: kids.value, family: fam.checked, craft: E.CERT[det.cert] ? o.craft : craft.checked }).then(function () { dlg.close(); show(); }).catch(function (x) { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
        } }, [el("p", { class: "muted small", text: "أضف بس المخصصات اللي مصروفة إلك بأمر إداري." }), U.field("نسبة الخطورة بأمرك %", dan, "cpDanger"), U.field("المنصب", post, "cpPost"), U.field("الموقع الجغرافي", geo, "cpGeo"), el("label", { class: "check" }, [fam, txt(" مخصصات الزوجية مصروفة إلي (50 ألف)")]), U.field("أطفال مصروفة إلهم مخصصات", kids, "cpKids"), E.CERT[det.cert] ? null : el("label", { class: "check" }, [craft, txt(" مخصصات الحرفة مصروفة إلي (15%)")]), box, save].filter(Boolean))]);
      }

      /* ---- thank-you letters, leaves, penalties: nothing counts before it is confirmed ---- */
      function penName(p) { return E.PENALTIES.filter(function (k) { return k[0] === p.k; }).map(function (k) { return k[1]; })[0] + (p.k === "cut" ? " " + C.count(+p.days, DAYS) : ""); }
      function changes() {
        var o = calc(), by = function (a, b) { return a.on_date < b.on_date ? 1 : -1; }, th = recs.filter(function (r) { return r.kind === "thanks"; }).sort(by), lv = recs.filter(function (r) { return r.kind === "leave"; }).sort(by), pens = o.pens || [], on = Object.keys(o.letters || {}).concat(Object.keys(o.leaves || {})).filter(function (id) { return recs.some(function (r) { return r.id === id; }); }).length + pens.length;
        function item(r, map, choices, label) { var s = U.sel("cx_" + r.id, choices, String((o[map] || {})[r.id] || "")); s.setAttribute("aria-label", label + ": " + r.title); s.addEventListener("change", function () { var m = Object.assign({}, calc()[map]); if (s.value) m[r.id] = map === "letters" ? +s.value : s.value; else delete m[r.id]; var p = {}; p[map] = m; saveCalc(p).then(show).catch(function (x) { oops(x); show(); }); }); return el("li", { class: "calc-c" }, [el("div", null, [el("span", { class: "t", text: r.title }), el("span", { class: "m", text: long(r.on_date) + (r.to_date ? " لحد " + long(r.to_date) : "") })]), s]); }
        return U.fold("calcAdj", "شكر وإجازات وعقوبات", on ? on + " محسوب" : "ما ينحسب شي", [el("p", { class: "muted small", text: "ولا واحد منها يغيّر الموعد إلا إذا أكدته هنا حسب أمرك الإداري." }),
          el("h3", { class: "h3", text: "كتب الشكر" }), th.length ? el("ul", { class: "calc-l" }, th.map(function (r) { return item(r, "letters", [["", "ما ينحسب"], ["1", "قدم شهر"], ["6", "قدم 6 أشهر"]], "أثر كتاب الشكر"); })) : el("p", { class: "muted small", text: "ما عندك كتاب شكر بالسجل. ضيفه من «مسيرتي الوظيفية»، قسم «سجلّي»." }), th.length ? el("p", { class: "muted small", text: "القدم شهر إذا الشكر من الرئاسة أو مجلس الوزراء أو الوزير أو من يخوله. اختار 6 أشهر بس إذا مكتوبة بالأمر." }) : null,
          el("h3", { class: "h3", text: "الإجازات" }), lv.length ? el("ul", { class: "calc-l" }, lv.map(function (r) { return item(r, "leaves", [["", "براتب كامل"], ["half", "بنصف راتب"], ["none", "بدون راتب"]], "راتب الإجازة"); })) : el("p", { class: "muted small", text: "ما عندك إجازة بالسجل. الإجازة بدون راتب ما تنحسب من المدة، وبنصف راتب ينحسب نصها." }),
          el("h3", { class: "h3", text: "العقوبات" }), pens.length ? el("ul", { class: "calc-l" }, pens.map(function (p, i) { return el("li", { class: "calc-c" }, [el("div", null, [el("span", { class: "t", text: penName(p) }), el("span", { class: "m", text: long(p.on) + " · تأخير " + C.count(E.delay(p), MONTHS) + " · " + [p.raise && "العلاوة", p.promotion && "الترفيع"].filter(Boolean).join(" و") })]), el("button", { class: "icbtn", type: "button", "aria-label": "حذف: " + penName(p), onclick: function () { var was = pens.slice(); saveCalc({ pens: was.filter(function (x, n) { return n !== i; }) }).then(function () { show(); D.toastUndo("انحذفت من الحساب", function () { return saveCalc({ pens: was }).then(show); }); }).catch(oops); } }, [D.icon("close", 16)])]); })) : null, pens.length > 1 ? el("p", { class: "muted small", text: "إذا أكثر من عقوبة بنفس المدة، ينحسب الأشد بس." }) : null, pens.length && Object.keys(o.letters || {}).length ? el("p", { class: "muted small", text: "الشكر ممكن يلغي العقوبة أو يقلّل مدتها حسب نوعها. إذا ملغية بأمر، احذفها من هنا." }) : null,
          el("button", { class: "btn secondary sm", type: "button", id: "penAdd", text: "＋ عقوبة مؤكدة", onclick: penSheet })].filter(Boolean), !!open.calcAdj);
      }
      function penSheet() {
        var k = "look", dlg, box = el("div"), on = el("input", { type: "date", id: "cnOn", past: "40", "aria-label": "تاريخ الأمر" }), days = U.sel("cnDays", nums(10).map(function (n) { return [String(n), String(n)]; }), "1"), db = U.field("كم يوم قطع؟", days, "cnDays"), r = el("input", { type: "checkbox", id: "cnRaise" }), p = el("input", { type: "checkbox", id: "cnProm" }), sure = el("input", { type: "checkbox", id: "cnSure" }), save = el("button", { class: "btn primary block", type: "submit", id: "cnSave", text: "احسبها" }); db.hidden = true;
        dlg = U.sheet("عقوبة مؤكدة", [el("form", { class: "stack", novalidate: true, onsubmit: function (e) {
          e.preventDefault(); if (!on.value) return D.msg(box, "اختار تاريخ الأمر كامل.", true); if (on.value > today) return D.msg(box, "التاريخ بالمستقبل.", true); if (!r.checked && !p.checked) return D.msg(box, "حدّد شنو تأخر: العلاوة لو الترفيع.", true); if (!sure.checked) return D.msg(box, "أكّد أن الأمر صدر وبعده نافذ.", true); var l = calc().pens || []; if (l.length >= 10) return D.msg(box, "وصلت لأكثر عدد: 10.", true); save.disabled = true;
          var x = { k: k, on: on.value, raise: r.checked, promotion: p.checked }; if (k === "cut") x.days = +days.value;
          saveCalc({ pens: l.concat([x]) }).then(function () { dlg.close(); show(); }).catch(function (er) { save.disabled = false; D.msg(box, D.friendly(er, "ما انحفظ"), true); });
        } }, [U.seg(E.PENALTIES.map(function (x) { return [x[0], x[1]]; }), k, function (v) { k = v; db.hidden = k !== "cut"; }, "نوع العقوبة", true), db, U.field("تاريخ الأمر", on, "cnOn"), el("p", { class: "label", text: "شنو تأخر حسب الأمر؟" }), el("label", { class: "check" }, [r, txt(" العلاوة")]), el("label", { class: "check" }, [p, txt(" الترفيع")]), el("label", { class: "check" }, [sure, txt(" الأمر صادر وبعده نافذ، وما ملغي")]), el("p", { class: "muted small", text: "تنزيل الدرجة ما تحسبه الحاسبة. إذا ينطبق عليك، عدّل درجتك وراتبك مثل الأمر. وهاي المعلومة إلك بس." }), box, save])]);
      }

      /* ---- sources ---- */
      function sources() {
        return U.fold("calcSrc", "المصادر وحدود الحساب", "2008 – 2015", [el("ul", { class: "calc-src" }, E.SOURCES.map(function (s) { return el("li", null, [el("b", { text: s[0] }), el("a", { href: s[2], target: "_blank", rel: "noopener noreferrer", text: s[1] })]); })),
          el("ul", { class: "calc-why" }, ["آخر جدول رسمي لگيناه هو جدول 2015. إذا راتبك يختلف، اكتبه بيدك ونحسب عليه.", "الشهادة اللي أخذتها أثناء الخدمة: أكو قرارات بسنة 2026 تقيّد احتسابها. اختار بس الشهادة المحتسبة بأمرك.", "صرف الفرق المالي يعتمد على التخصيصات، وممكن يتأخر عن تاريخ الاستحقاق.", "تاريخ مراجعة المصادر: 2 كانون الثاني 2027."].map(function (t) { return el("li", { text: t }); }))], !!open.calcSrc);
      }
    });
  };
})(window);
