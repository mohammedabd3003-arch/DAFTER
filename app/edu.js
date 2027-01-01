/* نرتّبها: search in the list of Iraqi universities, colleges and majors (data/edu-iq.json, updated without touching the app's code).
   The list is the ministry's central-admission guide only, so it is NOT complete: typing any other name by hand is always allowed. */
(function (root) {
  "use strict";
  var E = {};
  /* one spelling for searching: hamza forms, ة/ه, ى/ي, tatweel, vowel marks, the word «ال», Arabic digits */
  E.norm = function (s) {
    return String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "").replace(/گ|ك|ڪ/g, "ك").replace(/چ/g, "ج").replace(/پ/g, "ب").replace(/ڤ/g, "ف")
      .toLowerCase().replace(/[^\u0621-\u064Aa-z0-9]+/g, " ").trim().split(" ").map(function (w) { return w.replace(/^(وال|بال|لل|ال)(?=..)/, "").replace(/^انج(?=ل)/, "انك"); }).join(" ");
  };
  /* other words people type for the same thing; and words that say nothing by themselves */
  var ALIAS = { "حاسوب": ["حاسبات", "كمبيوتر"], "حاسبات": ["حاسوب", "كمبيوتر"] }, FILLER = { "قسم": 1, "كليه": 1, "اختصاص": 1, "تخصص": 1 };
  function words(text) { var w = text.split(" "), l = w.slice(); w.forEach(function (x) { if (ALIAS[x]) l = l.concat(ALIAS[x]); }); return text === "طب" ? l.concat("عام", "بشري") : l; }
  /* one typed word against a list of words: same, start of it, a longer form of it (مدنية / مدني), inside it */
  function fit(w, ws) {
    for (var j = 0, best = 0; j < ws.length; j++) { var x = ws[j]; if (x === w) return 12; best = Math.max(best, x.indexOf(w) === 0 ? 9 : x.length > 2 && w.indexOf(x) === 0 && /^(ا|ه|ي|يه|يي|ييه)$/.test(w.slice(x.length)) ? 6 : w.length > 2 && x.indexOf(w) > 0 ? 4 : 0); }
    return best;
  }
  /* 0 = no match; whole start first, then word by word. college (optional): its words may explain what the name does not say,
     because the guide writes «الكهرباء» under the college «الهندسة» while people type «هندسة كهرباء» */
  E.score = function (q, text, college) {
    if (!q) return 1; if (text === q) return 100; if (text.indexOf(q) === 0) return 80;
    var qs = q.split(" "), ws = words(text), s = 0, n = 0, own = 0;
    for (var i = 0; i < qs.length; i++) {
      var f = fit(qs[i], ws); if (f) own++; else if (college) f = Math.max(fit(qs[i], college.slice(0, 1)) * .85, fit(qs[i], college.slice(1)) * .5);
      if (f) { s += f; n++; } else if (!FILLER[qs[i]] || qs.length === 1) return 0;
    }
    return !n || (!own && n > 1) ? 0 : Math.min(70, 20 + s / n * 3);
  };
  function nm(x) { return x._n || (x._n = E.norm(x.name)); }
  function rank(list, q, limit) { q = E.norm(q); return best(list.map(function (x, i) { return { x: x, i: i, s: E.score(q, nm(x)) }; }), limit); }
  function best(l, limit) { return l.filter(function (r) { return r.s; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }).slice(0, limit || 8).map(function (r) { return r.x; }); }
  /* «كلية الهندسة» = «الهندسة», «قسم المحاسبة» = «المحاسبة» */
  function key(s) { return E.norm(s).replace(/^(كليه|قسم) (?=.)/, ""); }
  function same(a, b) { return !!a && key(a) === key(b); }
  E.index = function (raw) {
    var all = raw.majors.map(function (n) { return { name: n }; });
    var X = { raw: raw, majors: all, inst: raw.inst.map(function (u) { return { id: u.i, name: u.n, gov: u.g, kind: u.k, colleges: u.c.map(function (c) { return { name: c[0], majors: c[1] }; }) }; }) };
    X.findInst = function (name) { return X.inst.filter(function (u) { return same(u.name, name); })[0] || null; };
    /* chosen governorate first, the rest stay reachable */
    X.unis = function (q, o) { o = o || {}; var l = X.inst.slice(); if (o.gov) l.sort(function (a, b) { return (b.gov === o.gov) - (a.gov === o.gov); }); return rank(l, q, o.limit); };
    X.colleges = function (q, o) { o = o || {}; var u = X.findInst(o.uni), seen = {}, l = []; (u ? [u] : X.inst).forEach(function (i) { i.colleges.forEach(function (c) { if (c.name && !seen[c.name]) { seen[c.name] = 1; l.push({ name: c.name }); } }); }); return rank(l, q, o.limit); };
    /* who teaches each major in the whole country: major -> its different colleges (built once) */
    var land = null;
    function everywhere() { if (land) return land; land = {}; var seen = {}; X.inst.forEach(function (u) { u.colleges.forEach(function (c) { c.majors.forEach(function (m) { var k = m + "|" + nm(c); if (!seen[k]) { seen[k] = 1; (land[m] = land[m] || []).push(c); } }); }); }); return land; }
    /* majors of the chosen college, else of the chosen university, else all; the person's own words come first.
       A result may carry its college, when the college explains the match or the university teaches it in one college only */
    X.majorsIn = function (q, o) {
      o = o || {}; var u = X.findInst(o.uni), c = u && o.college ? u.colleges.filter(function (x) { return x.majors.length && same(x.name, o.college); }).slice(0, 1) : [], at = {}, nq = E.norm(q);
      if (u) (c.length ? c : u.colleges).forEach(function (x) { x.majors.forEach(function (m) { (at[m] = at[m] || []).push(x); }); }); else at = everywhere();
      var l = []; all.forEach(function (m, i) {
        if (u && !at[i]) return; var s = E.score(nq, nm(m)), col = s && u && at[i].length === 1 ? at[i][0].name : "";
        if (!s) (at[i] || []).forEach(function (k) { var v = E.score(nq, nm(m), nm(k).split(" ")); if (v > s) { s = v; col = k.name; } });
        l.push({ x: col && !c.length ? { name: m.name, college: col } : m, i: i, s: s });
      });
      var own = (o.custom || []).filter(function (n) { return !l.some(function (r) { return same(r.x.name, n); }); }).map(function (n, i) { return { x: { name: n, own: true }, i: i - 1e4, s: E.score(nq, E.norm(n)) }; });
      return best(own.concat(l), o.limit);
    };
    X.knows = function (kind, name) { return kind === "uni" ? !!X.findInst(name) : kind === "major" ? all.some(function (m) { return same(m.name, name); }) : X.inst.some(function (u) { return u.colleges.some(function (c) { return same(c.name, name); }); }); };
    return X;
  };
  var wait = null;
  E.load = function () {                                            // fetched once, only when somebody opens a study form
    return wait || (wait = fetch("data/edu-iq.json").then(function (r) { if (!r.ok) throw new Error("edu " + r.status); return r.json(); }).then(E.index).catch(function (x) { wait = null; throw x; }));
  };
  if (typeof module !== "undefined" && module.exports) module.exports = E; else { root.Dafter = root.Dafter || {}; root.Dafter.edu = E; }
})(typeof window !== "undefined" ? window : this);
