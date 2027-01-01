/* نرتّبها «مسيرتي الوظيفية» and «دوامي»: screens. Rules live in app/career.js.
   Everything is optional and no document is asked for. Estimates from the law live apart, in app/entitle.js and app/entitle-ui.js. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, C = D.career, U = D.ui;
  function txt(t) { return document.createTextNode(t); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function roles() { return ((D.state.setup || {}).answers || {}).roles || []; }
  function clock() { var n = D.now(); return { ymd: n.ymd, hm: pad(n.hour) + ":" + pad(n.min) }; }
  function long(ymd) { return D.shortDate(ymd) + " " + ymd.slice(0, 4); }
  function oops(what) { return function (x) { D.toast(D.friendly(x, what || "ما انحفظ"), true); }; }
  /* one save after the other, so two quick taps never write the same day twice */
  var chain = Promise.resolve(); function queue(fn) { var p = chain.then(fn); chain = p.catch(function () {}); return p; }

  /* ---------- data. Before the database update is run nothing breaks: the pages say so and the home page stays as it was ---------- */
  function dutyData() { return Promise.all([U.soft(D.db.all("work_patterns"), null), U.soft(D.db.all("work_overrides", { gte: ["day", C.addD(D.now().ymd, -400)] }), [])]).then(function (r) { return { ready: r[0] !== null, patterns: r[0] || [], overrides: r[1] || [], jobs: (D.state.setup || {}).jobs || [] }; }); }
  function saveJobs(l) { var s = Object.assign({}, D.state.setup, { jobs: l }); return queue(function () { return D.db.saveSetup(s, false).then(function () { D.state.setup = s; }); }); }
  D.careerHome = function () {
    var r = roles(); if (!C.hasDuty(r)) return Promise.resolve(null);
    return Promise.all([dutyData(), C.hasCareer(r) ? U.soft(D.db.all("career_tracks"), null) : Promise.resolve([])]).then(function (x) { if (!x[0].ready || x[1] === null) return null; x[0].tracks = x[1]; return x[0]; }).catch(function () { return null; });
  };
  /* the line in «على مقاسك»: the nearest date the person entered */
  C.homeLine = function (tracks, today) {
    var l = (tracks || []).filter(function (t) { return t.next_date && t.status !== "done"; }).sort(function (a, b) { return a.next_date < b.next_date ? -1 : 1; })[0];
    return l ? C.TRACKS[l.kind][1] + ": " + C.track(l, today).text : "رتّب درجتك وعلاواتك ومواعيدها";
  };
  function notReady(h) { return el("div", { class: "page-in" }, [el("h1", { text: h }), el("p", { class: "muted card", id: "careerNotReady", text: "هذا القسم يشتغل بعد تحديث قاعدة البيانات. باقي التطبيق ما يتأثر." })]); }

  /* ---------- «دوامك الجاي» ---------- */
  function nextBody(d) {
    var at = clock(), n = C.next(d, at), j = C.nextJob(d, at), s, out = [], main = d.patterns.length || d.overrides.length;
    /* what runs now and what comes next are two things: each has its own label, so they never read as one */
    if (n.now) { s = n.now.shift; out.push(el("p", { class: "dn-l", text: "هسه" }), el("p", { class: "dn-now" }, [el("b", { text: C.shiftName(s) === "دوام" ? "دوامك هسه" : "خفارتك هسه" }), txt((C.shiftName(s) === "دوام" ? " · يخلص" : " · تخلص") + " الساعة " + C.clock(s.end) + "، باقي " + C.waitText(n.now.left))])); }
    if (n.now && n.next) out.push(el("p", { class: "dn-l next", text: "الجاي بعده" }));
    if (n.next) { s = n.next.shift; var duty = s.minutes >= 720;
      out.push(el("p", { class: "dn-t", text: C.dayName(n.next.days, s.day) + " عندك " + C.shiftName(s) }), el("p", { class: "dn-s", text: (duty ? "تبدأ" : "يبدأ") + " الساعة " + C.clock(s.start) + (duty && s.minutes === 1440 ? "." : "، لحد " + C.clock(s.end) + (s.overnight ? " من اليوم اللي بعده." : ".")) }), el("p", { class: "dn-w" }, [D.icon("bell", 16), txt(" باقي " + C.waitText(n.next.wait) + " على " + (duty ? "الخفارة" : "الدوام"))])); }
    else if (main) out.push(el("p", { class: "muted", text: "ما كو دوام مسجّل بالأيام الجاية." }));
    if (j.now || j.next) { s = (j.now || j.next).shift; out.push(el("p", { class: "dn-l next", text: s.name }), el("p", { class: "dn-j", text: j.now ? "إنت بيه هسه، يخلص الساعة " + C.clock(s.end) : C.dayName(j.next.days, s.day) + " الساعة " + C.clock(s.start) + "، لحد " + C.clock(s.end) })); }
    return out;
  }
  function nextCard(d, link) {
    var host = el("div", { class: "dn", "aria-live": "off" }), tick; function paint() { host.replaceChildren.apply(host, nextBody(d)); } paint();
    tick = setInterval(function () { if (!host.isConnected) return clearInterval(tick); paint(); }, 60000);
    return el(link ? "a" : "div", { class: "card duty-next", id: "dutyNext", href: link || null }, [el("span", { class: "dn-i", "aria-hidden": "true" }, [D.icon("briefcase", 22)]), host, link ? D.icon("next", 16) : null]);
  }
  D.dutyHome = function (d) {
    if (!d) return null;
    if (!d.patterns.length && !d.overrides.length && !d.jobs.length) return el("a", { class: "card duty-next", id: "dutyStart", href: "#/duty" }, [el("span", { class: "dn-i", "aria-hidden": "true" }, [D.icon("briefcase", 22)]), el("div", { class: "dn" }, [el("p", { class: "dn-t", text: "رتّب دوامك أو خفاراتك" }), el("p", { class: "dn-s", text: "مرة وحدة، وبعدها تعرف دوامك الجاي وشكد باقي عليه." })]), D.icon("next", 16)]);
    var today = D.now().ymd, tr = (d.tracks || []).filter(function (t) { return !t.deleted_at && t.next_date && t.status !== "done"; }).sort(function (a, b) { return a.next_date < b.next_date ? -1 : 1; });
    return el("div", { class: "duty-box" }, [nextCard(d, "#/duty"), tr.length ? el("ul", { class: "card dt-l", id: "dutyTracks" }, tr.map(function (t) { return el("li", null, [el("a", { href: "#/career" }, [D.icon("star", 16), el("span", { class: "grow", text: C.TRACKS[t.kind][1] }), el("b", { text: C.track(t, today).text }), D.icon("next", 14)])]); })) : null]);
  };
  /* the small square beside «ناسي» and «عائلتي»: only for people with duty */
  D.dutyTile = function (d, mt) {
    if (!d || !C.hasDuty(roles())) return null; var b = C.brief(d, clock()), today = D.now().ymd, near = (d.tracks || []).filter(function (t) { return C.near(t, today); })[0];
    return mt("duty", "#/duty", "دوامي", "briefcase", b ? [el("div", { class: "mt-v small-v", text: b.v }), el("div", { class: "mt-s", text: near ? C.TRACKS[near.kind][1] + ": " + C.track(near, today).text : b.s })] : [el("div", { class: "mt-v small-v", text: "رتّب دوامك" }), el("div", { class: "mt-s", text: "خفارات أو دوام ثابت" })]);
  };

  /* ---------- duty page ---------- */
  var COL = { work: "sage", off: "slate", leave: "butter" }, NAME = { work: "دوام", off: "استراحة", leave: "إجازة" };
  D.dutyView = function (p, q) {
    return dutyData().then(function (d) {
      if (!d.ready) return notReady("دوامي");
      var today = D.now().ymd, at = /^\d{4}-\d\d-\d\d$/.test(q.d || "") ? q.d : today, fill = false, w = el("div", { class: "page-in duty" }), top = el("div", { class: "stack" }), body = el("div", { class: "stack" });
      w.append(el("div", { class: "sec-h" }, [el("h1", { text: "دوامي" }), el("button", { class: "btn primary sm", type: "button", id: "dutyNew", text: d.patterns.length ? "تغيير النظام" : "＋ حدّد نظامك", onclick: function () { patternSheet(d, at, saved); } })]), top, body);
      function saved(t, p) { return reload(t).then(function () { return exceptions(p); }); }
      function reload(t) { if (t) D.toast(t); return dutyData().then(function (x) { d = x; paint(); w.querySelector("#dutyNew").textContent = d.patterns.length ? "تغيير النظام" : "＋ حدّد نظامك"; }).catch(oops("ما تحدّثت الصفحة")); }

      /* one exception per day. Choosing what the rota already says removes the exception instead of storing it */
      function put(day, kind, extra) {
        return queue(function () {
          var o = d.overrides.filter(function (x) { return x.day === day; })[0], pt = C.patternOn(d.patterns, day), base = pt ? (C.worksOn(pt, day) ? "work" : "off") : "off", row = Object.assign({ kind: kind }, extra || { start_time: null, end_time: null, note: null });
          var plain = kind === base && !row.start_time && !row.note;
          if (plain) return o ? D.db.remove("work_overrides", o.id).then(function () { d.overrides.splice(d.overrides.indexOf(o), 1); }) : null;
          return (o ? D.db.update("work_overrides", o.id, row) : D.db.insert("work_overrides", Object.assign({ day: day }, row))).then(function (r) { if (o) Object.assign(o, r || row); else d.overrides.push(r); });
        });
      }
      function snap(day) { var o = d.overrides.filter(function (x) { return x.day === day; })[0]; return o ? { kind: o.kind, x: { start_time: o.start_time || null, end_time: o.end_time || null, note: o.note || null } } : null; }
      function back(day, s) { if (s) return put(day, s.kind, s.x); var pt = C.patternOn(d.patterns, day); return put(day, pt && C.worksOn(pt, day) ? "work" : "off"); }

      /* after a rota is saved: days changed by hand stay unless the person picks them here. Leave is never picked for them, and everything can be undone */
      function exceptions(p) {
        return D.db.all("work_overrides", { gte: ["day", p.valid_from.slice(0, 7) + "-01"] }).then(function (all) {
          var l = C.exceptions(all, p, d.patterns), dlg; if (!l.length) return;
          function days(n) { return n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n + (n < 11 ? " أيام" : " يوم"); }
          var go = el("button", { class: "btn primary block", type: "button", id: "exGo", onclick: function () {
            var pick = l.filter(function (o) { return o.pick.checked; }), gone = []; go.disabled = true;
            queue(function () {
              return pick.reduce(function (q, o) { return q.then(function () { return D.db.remove("work_overrides", o.id).then(function () { gone.push(o.id); }); }); }, Promise.resolve()).catch(oops("ما رجعت كل الأيام"));
            }).then(function () {
              dlg.close(); if (!gone.length) return;
              D.toastUndo("رجع " + days(gone.length) + " للنظام", function () { return queue(function () { return Promise.all(gone.map(function (id) { return D.db.update("work_overrides", id, { deleted_at: null }); })); }); }); return reload();
            });
          } });
          function count() { var n = l.filter(function (o) { return o.pick.checked; }).length; go.disabled = !n; go.textContent = n ? "رجّع " + days(n) + " للنظام" : "رجّع المحدد للنظام"; }
          var rows = l.map(function (o) {
            var pt = C.patternOn(d.patterns, o.day), base = C.day({ patterns: d.patterns, overrides: [] }, o.day), own = C.day({ patterns: d.patterns, overrides: [o] }, o.day), mine = pt && pt.valid_from === p.valid_from && (pt.valid_to || null) === (p.valid_to || null);
            o.pick = el("input", { type: "checkbox", "data-day": o.day }); o.pick.checked = o.kind !== "leave"; o.pick.addEventListener("change", count);
            return el("li", null, [el("label", { class: "ex-l" }, [o.pick, el("span", { class: "grow" }, [el("span", { class: "t", text: D.dayTitle(o.day) }), el("span", { class: "m", text: "عدّلته: " + C.line(own) + (o.note ? " (" + o.note + ")" : "") }), el("span", { class: "m", text: (mine ? "بالنظام الجديد: " : pt ? "بنظامك السابق: " : "إذا رجّعته: ") + (base ? C.line(base) : "يبقى فارغ، قبل بداية النظام") })])])]);
          });
          count(); dlg = U.sheet("أيام عدّلتها بإيدك", [el("div", { class: "stack", id: "exSheet" }, [el("p", { class: "muted", text: "تخليها لو ترجعها للنظام الجديد؟ الإجازات تبقى إلا إذا اخترتها." }), el("ul", { class: "ex" }, rows), go, el("button", { class: "btn secondary block", type: "button", id: "exKeep", text: "خلّيها مثل ما هي", onclick: function () { dlg.close(); } })])]);
        }).catch(oops("ما انفتحت قائمة الأيام المعدّلة"));
      }

      function dayCard() {
        var x = C.day(d, at), host = el("section", { class: "card stack", id: "dutyDay" }), type = x ? x.type : "";
        host.append(el("h2", { class: "h2", text: D.dayTitle(at) + (at === today ? " (اليوم)" : "") }),
          el("p", { class: "dd-s", text: !x ? "ما مسجّل شي بهذا اليوم." : type === "work" ? C.shiftName(x) + " من " + C.clock(x.start) + " لحد " + C.clock(x.end) + (x.overnight ? " من اليوم اللي بعده" : "") + " (" + C.hoursText(x.minutes) + ")" : NAME[type] }));
        C.jobsOn(d, at).forEach(function (j) { var hit = C.meets(d, at).some(function (m) { return m.id === j.id; });
          host.append(el("div", { class: "dd-j" }, [el("p", { class: "grow" }, [el("b", { text: j.name }), txt(" من " + C.clock(j.start) + " لحد " + C.clock(j.end)), hit ? el("small", { text: "ينطبق ويا وقت دوامك الأساسي" }) : null]), el("button", { class: "btn quiet sm", type: "button", "data-skip": j.id, text: "ما عندي بهاليوم", onclick: function (e) { e.currentTarget.disabled = true; skip(j.id, true); } })])); });
        d.jobs.forEach(function (j) { if ((j.off || []).indexOf(at) >= 0) host.append(el("div", { class: "dd-j" }, [el("p", { class: "grow muted", text: C.jobName(j) + ": ما عندك بهاليوم" }), el("button", { class: "btn quiet sm", type: "button", "data-unskip": j.id, text: "رجّعه", onclick: function (e) { e.currentTarget.disabled = true; skip(j.id, false); } })])); });
        if (x && x.note) host.append(el("p", { class: "muted small", text: x.note })); if (x && x.changed) host.append(el("p", { class: "muted small", id: "ddChanged", text: "هذا اليوم معدّل عن نظامك الأساسي." }));
        host.append(U.seg([["work", "دوام"], ["off", "استراحة"], ["leave", "إجازة"]], type, function (k) { put(at, k).then(paint).catch(function (e) { oops()(e); paint(); }); }, "شنو هذا اليوم؟"));
        host.append(el("div", { class: "row-btns" }, [el("button", { class: "btn secondary sm", type: "button", id: "ddEdit", text: "الوقت وملاحظة", onclick: function () { daySheet(x); } }), type === "work" ? el("button", { class: "btn secondary sm", type: "button", id: "ddSwap", text: "بدّل ويا يوم ثاني", onclick: function () { swapSheet(x); } }) : null,
          x && x.changed ? el("button", { class: "btn quiet sm", type: "button", id: "ddReset", text: "رجّعه للأصل", onclick: function () { back(at, null).then(paint).catch(oops()); } }) : null]));
        return host;
      }
      function setJobs(l, t) { return saveJobs(l).then(function () { d.jobs = l; if (t) D.toast(t); paint(); }); }
      function skip(id, off) { setJobs(d.jobs.map(function (j) { if (j.id !== id) return j; var keep = (j.off || []).filter(function (y) { return y !== at && y > C.addD(today, -60); }); return Object.assign({}, j, { off: off ? keep.concat(at) : keep }); })).catch(function (x) { oops()(x); paint(); }); }
      function jobsCard() {
        return el("section", { class: "card stack", id: "dutyJobs" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "دوام ثاني" }), el("button", { class: "btn secondary sm", type: "button", id: "jobNew", text: "＋ ضيف", onclick: function () { jobSheet(d, null, setJobs); } })]),
          d.jobs.length ? el("ul", { class: "kls" }, d.jobs.map(function (j) { return el("li", { class: "kl" }, [el("button", { class: "kl-b", type: "button", onclick: function () { jobSheet(d, j, setJobs); } }, [el("span", { class: "t", text: C.jobName(j) }), el("span", { class: "m", text: [6, 0, 1, 2, 3, 4, 5].filter(function (x) { return j.weekdays.indexOf(x) >= 0; }).map(function (x) { return C.DOW[x]; }).join("، ") + " · " + C.clock(j.start_time) + " لحد " + C.clock(j.end_time) })]),
            el("button", { class: "icbtn", type: "button", "aria-label": "حذف " + C.jobName(j), onclick: function () { var old = d.jobs; setJobs(old.filter(function (x) { return x.id !== j.id; })).then(function () { D.toastUndo("انحذف " + C.jobName(j), function () { return saveJobs(old); }); }).catch(oops("ما انحذف")); } }, [D.icon("trash", 18)])]); })) : el("p", { class: "muted small", text: "إذا عندك شغل ثاني بأيام ثابتة، مثل الجامعة السبت والاثنين، ضيفه هنا ويظهر ويا خفاراتك." })]);
      }
      function oddCard() {
        var o = C.oddDay(d, today); if (!o) return null; var own = C.day(d, o.day);
        return el("section", { class: "card stack odd", id: "dutyOdd" }, [el("p", { class: "dd-s", text: D.dayTitle(o.day) + " معدّل بإيدك: " + C.line(own) }), el("p", { class: "muted small", text: "نظامك ما بيه دوام بهذا اليوم، واليوم اللي يمّه بيه. إذا باقي من نظام قديم، رجّعه." }),
          el("div", { class: "row-btns" }, [el("button", { class: "btn primary sm", type: "button", id: "oddBack", text: "رجّعه للنظام", onclick: function () { var s = snap(o.day); back(o.day, null).then(function () { D.toastUndo("رجع للنظام", function () { return put(o.day, s.kind, s.x); }); paint(); }).catch(oops()); } }), el("button", { class: "btn secondary sm", type: "button", id: "oddKeep", text: "لا، عندي دوام", onclick: function () { var s = snap(o.day); put(o.day, "work", Object.assign(s.x, { note: "دوام إضافي" })).then(paint).catch(oops()); } })])]);
      }
      function daySheet(x) {
        var pt = C.patternOn(d.patterns, at), k = x ? x.type : "work", s = el("input", { type: "time", id: "ddStart", class: "num", value: (x && x.start) || C.hm((pt && pt.start_time) || "08:00") }), e = el("input", { type: "time", id: "ddEnd", class: "num", value: (x && x.end) || C.hm((pt && pt.end_time) || "15:00") }), note = el("input", { type: "text", id: "ddNote", maxlength: "200", value: (x && x.note) || "", placeholder: "مثال: بدل زميلي" }), times = el("div", { class: "grid2", hidden: k !== "work" }, [U.field("يبدأ", s, "ddStart"), U.field("يخلص", e, "ddEnd")]), box = el("div"), dlg;
        dlg = U.sheet(D.dayTitle(at), [el("form", { class: "stack", onsubmit: function (ev) {
          ev.preventDefault(); if (k === "work" && (!s.value || !e.value)) return D.msg(box, "اكتب وقت البداية والنهاية.", true); var same = pt && C.hm(pt.start_time) === s.value && C.hm(pt.end_time) === e.value, own = k === "work" && !same;
          put(at, k, { start_time: own ? s.value : null, end_time: own ? e.value : null, note: note.value.trim() || null }).then(function () { dlg.close(); D.toast("انحفظ"); paint(); }).catch(function (er) { D.msg(box, D.friendly(er, "ما انحفظ"), true); });
        } }, [U.seg([["work", "دوام"], ["off", "استراحة"], ["leave", "إجازة"]], k, function (v) { k = v; times.hidden = k !== "work"; }, "شنو هذا اليوم؟"), times, el("p", { class: "muted small", text: "إذا وقت النهاية قبل البداية أو نفسها، ينحسب باليوم اللي بعده." }), U.field("ملاحظة (اختياري)", note, "ddNote"), box, el("button", { class: "btn primary block", type: "submit", id: "ddSave", text: "حفظ" })])]);
      }
      function swapSheet(x) {
        var from = at, to = el("input", { type: "date", id: "swTo", "aria-label": "اليوم البديل" }), box = el("div"), dlg, btn = el("button", { class: "btn primary block", type: "submit", id: "swSave", text: "بدّل" });
        dlg = U.sheet("تبديل الخفارة", [el("form", { class: "stack", onsubmit: function (ev) {
          ev.preventDefault(); var t = to.value, y = t && C.day(d, t); if (!t) return D.msg(box, "اختار اليوم البديل كامل.", true); if (t === from) return D.msg(box, "اختار يوم ثاني غير نفس اليوم.", true); if (y && y.type === "work") return D.msg(box, "هذا اليوم أصلاً بيه دوام.", true); if (y && y.type === "leave") return D.msg(box, "هذا اليوم مسجّل إجازة.", true);
          var a = snap(from), b = snap(t), h = { start_time: x.start, end_time: x.end, note: "بدل " + D.shortDate(from) }; btn.disabled = true;
          put(t, "work", h).then(function () { return put(from, "off", { start_time: null, end_time: null, note: "تبدّلت إلى " + D.shortDate(t) }).catch(function (er) { return back(t, b).then(function () { throw er; }); }); })
            .then(function () { dlg.close(); D.toastUndo("تبدّلت الخفارة", function () { return back(from, a).then(function () { return back(t, b); }); }); at = t; paint(); }).catch(function (er) { btn.disabled = false; D.msg(box, D.friendly(er, "ما انحفظ"), true); });
        } }, [el("p", { class: "muted", text: "تنتقل من " + D.dayTitle(from) + " إلى اليوم اللي تختاره، وبنفس الوقت." }), U.field("اليوم البديل", to, "swTo"), box, btn])]);
      }

      function paint() {
        var ym = at.slice(0, 7), days = C.month(d, ym), t = C.totals(days), grid = el("div", { class: "cal-grid", role: "grid", "aria-label": D.monthsAr[+ym.slice(5) - 1] + " " + ym.slice(0, 4) }), pt = C.patternOn(d.patterns, at), y0 = W.scrollY, rv = pt || C.patternOn(d.patterns, C.monthEnd(ym));      // a rota may start after the chosen day
        top.replaceChildren.apply(top, [d.patterns.length || d.overrides.length || d.jobs.length ? nextCard(d) : el("p", { class: "card muted", text: "اختار نظام دوامك مرة وحدة، والتقويم يترتب وحده. وتكدر تغيّر أي يوم أو أي شهر بدون ما يتأثر الباقي." }), oddCard()].filter(Boolean));
        ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"].forEach(function (x) { grid.appendChild(el("div", { class: "cal-dow", role: "columnheader", text: x })); });
        for (var b = 0; b < (C.dow(ym + "-01") + 1) % 7; b++) grid.appendChild(el("div", { class: "cal-pad", "aria-hidden": "true" }));
        days.forEach(function (x) {
          var jb = C.jobsOn(d, x.day), label = x.type === "work" ? C.shiftName(x) + " من " + C.clock(x.start) : NAME[x.type] || "غير محدد";
          grid.appendChild(el("button", { class: "cal-day dty" + (x.type ? " k-" + COL[x.type] + " t-" + x.type : "") + (x.day === today ? " today" : "") + (x.day === at ? " sel" : "") + (jb.length ? " has-j" : ""), type: "button", role: "gridcell", "data-ymd": x.day, "data-type": x.type, "aria-selected": String(x.day === at), "aria-label": D.dayTitle(x.day) + "، " + label + jb.map(function (j) { return "، " + j.name; }).join("") + (x.changed ? "، معدّل" : ""), onclick: function () {
            var go = fill ? put(x.day, x.type === "work" ? "off" : "work") : Promise.resolve(); at = x.day; go.catch(oops()).then(function () { paint(); var f = body.querySelector('[data-ymd="' + at + '"]'); if (f) f.focus({ preventScroll: true }); });
          } }, [el("span", { class: "dn num", text: String(+x.day.slice(8)) }), el("span", { class: "dl", "aria-hidden": "true", text: x.type === "work" ? (x.minutes >= 720 ? "خفارة" : "دوام") : x.type === "leave" ? "إجازة" : "" }), x.changed ? el("i", { class: "dx", "aria-hidden": "true" }) : null]));
        });
        function mv(n) { var m = C.shiftM(ym, n), last = C.monthEnd(m); at = m === today.slice(0, 7) ? today : m + at.slice(7) > last ? last : m + at.slice(7); paint(); }
        var cal = el("section", { class: "cal" }, [el("div", { class: "cal-head" }, [el("button", { class: "back", type: "button", "aria-label": "الشهر السابق", onclick: function () { mv(-1); } }, [D.icon("next", 20)]), el("h2", { class: "h2", id: "dutyMonth", "aria-live": "polite", text: D.monthsAr[+ym.slice(5) - 1] + " " + ym.slice(0, 4) }), el("button", { class: "back", type: "button", "aria-label": "الشهر التالي", onclick: function () { mv(1); } }, [D.icon("chev", 20)]), el("button", { class: "btn secondary sm", type: "button", id: "dutyToday", text: "اليوم", onclick: function () { at = today; paint(); } })]), grid,
          el("p", { class: "dty-sum", id: "dutySum" }, [["work", t.work], ["off", t.off], ["leave", t.leave]].filter(function (x) { return x[1]; }).map(function (x) { return el("span", { class: "kdot k-" + COL[x[0]] }, [el("i", { "aria-hidden": "true" }), txt(NAME[x[0]] + " " + x[1])]); }).concat(t.minutes ? [el("span", { class: "muted small", text: "المجموع " + C.hoursText(t.minutes) })] : [])), el("p", { class: "muted small dty-key", id: "dutyKey" }, [el("i", { "aria-hidden": "true" }), txt("يوم معدّل يدوياً"), rv && C.exceptions(d.overrides, rv, d.patterns).length ? el("button", { class: "linkbtn", type: "button", id: "dutyReview", text: "راجعهن", onclick: function () { exceptions(rv); } }) : null]), d.jobs.length ? el("p", { class: "muted small dty-key", id: "dutyJobKey" }, [el("i", { class: "j", "aria-hidden": "true" }), txt(d.jobs.map(C.jobName).join("، "))]) : null]);
        var open = pt && pt.mode === "manual"; if (!open) fill = false;
        body.replaceChildren.apply(body, [cal, open ? el("button", { class: "btn " + (fill ? "primary" : "secondary") + " block", type: "button", id: "dutyFill", "aria-pressed": String(fill), text: fill ? "خلّصت التعبئة" : "عبّي الشهر بسرعة", onclick: function () { fill = !fill; paint(); } }) : null, fill ? el("p", { class: "muted small", text: "اضغط على كل يوم عندك بيه دوام. ضغطة ثانية ترجّعه استراحة." }) : null, dayCard(), jobsCard(), rules()].filter(Boolean));
        W.scrollTo(0, y0);
      }
      function rules() {
        var l = d.patterns.slice().sort(function (a, b) { return a.valid_from < b.valid_from ? 1 : -1; }); if (!l.length) return el("span");
        return U.fold("dutyRules", "أنظمة دوامك", String(l.length), [el("ul", { class: "kls" }, l.map(function (x) {
          return el("li", { class: "kl" }, [el("button", { class: "kl-b", type: "button", onclick: function () { patternSheet(d, at, saved, x); } }, [el("span", { class: "t", text: C.presetLabel(x.preset) + " · " + C.clock(x.start_time) }), el("span", { class: "m", text: x.valid_to ? "من " + long(x.valid_from) + " لحد " + long(x.valid_to) + " بس" : "من " + long(x.valid_from) + " وبعده" })]),
            el("button", { class: "icbtn", type: "button", "aria-label": "حذف نظام " + C.presetLabel(x.preset), onclick: function () { D.db.remove("work_patterns", x.id).then(function () { D.toastUndo("انحذف النظام", function () { return D.db.update("work_patterns", x.id, { deleted_at: null }); }); return reload(); }).catch(oops("ما انحذف")); } }, [D.icon("trash", 18)])]);
        })), el("p", { class: "muted small", text: "تغيير النظام من تاريخ معيّن ما يغيّر الأشهر اللي قبله." })]);
      }
      paint(); return w;
    });
  };

  /* ---------- the other work: fixed week days ---------- */
  function jobSheet(d, row, save) {
    var r = row || {}, days = (r.weekdays || []).slice(), box = el("div"), dlg, btn = el("button", { class: "btn primary block", type: "submit", id: "jobSave", text: "حفظ" }), name = el("input", { type: "text", id: "jobName", maxlength: "40", value: r.name || "", placeholder: "مثال: الجامعة" });
    var s = el("input", { type: "time", id: "jobStart", class: "num", value: r.start_time || "08:00" }), e = el("input", { type: "time", id: "jobEnd", class: "num", value: r.end_time || "14:00" }), from = el("input", { type: "date", id: "jobFrom", value: r.from || D.now().ymd.slice(0, 7) + "-01", "aria-label": "يبدي من" });
    var chips = el("div", { class: "chips", role: "group", "aria-label": "أيام الدوام الثاني" }, [6, 0, 1, 2, 3, 4, 5].map(function (x) { var b = el("button", { class: "chip", type: "button", "data-dow": String(x), text: C.DOW[x], onclick: function () { var i = days.indexOf(x); if (i >= 0) days.splice(i, 1); else days.push(x); p(); } }); function p() { var on = days.indexOf(x) >= 0; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); } p(); return b; }));
    dlg = U.sheet(row ? "تعديل الدوام الثاني" : "دوام ثاني", [el("form", { class: "stack", novalidate: true, onsubmit: function (ev) {
      ev.preventDefault(); var j = Object.assign({ off: [] }, r, { id: r.id || "j" + Date.now().toString(36), name: name.value.trim(), weekdays: days.slice().sort(), start_time: s.value, end_time: e.value, from: from.value }), bad = C.jobValid(j); if (bad) return D.msg(box, bad, true); btn.disabled = true;
      save(row ? d.jobs.map(function (x) { return x.id === row.id ? j : x; }) : d.jobs.concat(j), "انحفظ").then(function () { dlg.close(); }).catch(function (x) { btn.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    } }, [U.field("شنو اسمه؟", name, "jobName"), el("div", null, [el("label", { text: "أيامه كل أسبوع" }), chips]), el("div", { class: "grid2" }, [U.field("يبدأ", s, "jobStart"), U.field("يخلص", e, "jobEnd")]), U.field("يبدي من", from, "jobFrom"), box, btn])]);
  }

  /* ---------- choose or edit a rota ---------- */
  function patternSheet(d, at, done, row) {
    var today = D.now().ymd, ym = at.slice(0, 7), r = row || {}, key = r.preset || "", first = !d.patterns.length, scope = r.valid_to ? "month" : "open", v = {}, own = !!row, dlg, box = el("div"), body = el("div", { class: "stack" }), prev = el("div", { class: "dty-prev", "aria-live": "polite" }), chips = el("div", { class: "chips", role: "radiogroup", "aria-label": "نظام الدوام" });
    function take(o) { v = { mode: o.mode, weekdays: (o.weekdays || []).slice(), work_days: o.work_days || 1, rest_days: o.rest_days === undefined || o.rest_days === null ? 1 : o.rest_days, anchor: o.anchor || v.anchor || today, start_time: C.hm(o.start_time), end_time: C.hm(o.end_time) }; }
    var from = el("input", { type: "date", id: "ptFrom", value: r.valid_from || (first ? today.slice(0, 7) + "-01" : today), "aria-label": "يبدي من" });
    function build() {
      var p = { preset: key, mode: v.mode, weekdays: v.mode === "week" ? v.weekdays.slice().sort() : null, work_days: v.mode === "cycle" ? v.work_days : null, rest_days: v.mode === "cycle" ? v.rest_days : null, anchor: v.mode === "cycle" ? v.anchor : null, start_time: v.start_time, end_time: v.end_time, valid_from: from.value, valid_to: null };
      if (scope === "month") { if (r.valid_to) { p.valid_from = r.valid_from; p.valid_to = r.valid_to; } else { p.valid_from = ym + "-01"; p.valid_to = C.monthEnd(ym); } } return p;
    }
    function preview() {
      D.msg(box, ""); var p = build(); if (!key) return prev.replaceChildren(); var bad = C.valid(p); if (bad) return prev.replaceChildren(el("p", { class: "muted small", text: bad })); if (p.mode === "manual") return prev.replaceChildren(el("p", { class: "muted small", text: "بعد الحفظ اضغط «عبّي الشهر بسرعة» وحدّد أيام دوامك." }));
      var s = p.valid_from > today ? p.valid_from : today; if (p.valid_to && s > p.valid_to) s = p.valid_from; var l = []; for (var i = 0; i < 10; i++) { var y = C.addD(s, i), on = C.worksOn(p, y); l.push(el("span", { class: "dp" + (on ? " on" : "") }, [el("small", { text: C.DOW[C.dow(y)].replace("ال", "") }), el("b", { class: "num", text: String(+y.slice(8)) })])); }
      prev.replaceChildren(el("p", { class: "label", text: "شلون يطلع:" }), el("div", { class: "dps" }, l), el("p", { class: "muted small", text: C.hoursText(C.minutes(p.start_time, p.end_time)) + (C.overnight(p.start_time, p.end_time) ? "، تخلص باليوم اللي بعده" : "") }));
    }
    function num(id, k, lo) { var i = el("input", { type: "number", id: id, inputmode: "numeric", min: String(lo), max: "60", class: "num", value: String(v[k]) }); i.addEventListener("input", function () { v[k] = i.value === "" ? "" : Math.round(+i.value); preview(); }); return i; }
    function time(id, k) { var i = el("input", { type: "time", id: id, class: "num", value: v[k] }); ["input", "change"].forEach(function (e) { i.addEventListener(e, function () { v[k] = i.value; own = true; preview(); }); }); return i; }
    /* another kind changes the days only: hours the person typed, or saved before, stay. The first day of the cycle always stays (take keeps it) */
    function choose(p) { if (p[0] === key) return; var s = v.start_time, e = v.end_time; key = p[0]; take(p[2]); if (own) { v.start_time = s || v.start_time; v.end_time = e || v.end_time; } }
    function draw() {
      chips.replaceChildren.apply(chips, C.PRESETS.map(function (p) { var on = p[0] === key; return el("button", { class: "chip" + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on), "data-preset": p[0], text: p[1], onclick: function () { choose(p); draw(); chips.querySelector(".on").focus({ preventScroll: true }); } }); }));
      if (!key) return body.replaceChildren(); var k = [];
      if (key === "custom") k.push(el("div", null, [el("label", { text: "يعتمد على" }), U.seg([["cycle", "دورة أيام"], ["week", "أيام الأسبوع"]], v.mode, function (m) { v.mode = m; if (m === "week" && !v.weekdays.length) v.weekdays = [0, 1, 2, 3, 4]; draw(); }, "يعتمد على")]));
      if (v.mode === "week") k.push(el("div", null, [el("label", { text: "أيام الدوام" }), el("div", { class: "chips", role: "group", "aria-label": "أيام الدوام" }, [6, 0, 1, 2, 3, 4, 5].map(function (x) { var b = el("button", { class: "chip", type: "button", "data-dow": String(x), text: C.DOW[x], onclick: function () { var i = v.weekdays.indexOf(x); if (i >= 0) v.weekdays.splice(i, 1); else v.weekdays.push(x); p(); preview(); } }); function p() { var on = v.weekdays.indexOf(x) >= 0; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); } p(); return b; })), el("p", { class: "muted small", text: "الأيام اللي ما تختارها هي أيام العطل." })]));
      if (v.mode === "cycle") { var a = el("input", { type: "date", id: "ptAnchor", value: v.anchor, "aria-label": "أول يوم دوام" }); a.addEventListener("change", function () { v.anchor = a.value; preview(); }); k.push(el("div", { class: "grid2" }, [U.field("أيام الدوام", num("ptWork", "work_days", 1), "ptWork"), U.field("أيام الاستراحة", num("ptRest", "rest_days", 0), "ptRest")]), U.field("أول يوم دوام بالدورة", a, "ptAnchor")); }
      k.push(el("div", { class: "grid2" }, [U.field("يبدأ", time("ptStart", "start_time"), "ptStart"), U.field("يخلص", time("ptEnd", "end_time"), "ptEnd")]));
      var fb = U.field("يبدي العمل بيه من", from, "ptFrom"); fb.hidden = scope === "month";
      if (!row) k.push(el("div", null, [el("label", { text: "شوكت ينطبق؟" }), U.seg([["open", "من تاريخ وبعده"], ["month", D.monthsAr[+ym.slice(5) - 1] + " بس"]], scope, function (s) { scope = s; fb.hidden = s === "month"; preview(); }, "شوكت ينطبق؟")]));
      k.push(fb, prev); body.replaceChildren.apply(body, k); preview();
    }
    from.addEventListener("change", preview); if (row) { take(row); scope = r.valid_to ? "month" : "open"; }
    var save = el("button", { class: "btn primary block", type: "submit", id: "ptSave", text: "احفظ النظام" });
    dlg = U.sheet(row ? "تعديل النظام" : "نظام دوامك", [el("form", { class: "stack", novalidate: true, onsubmit: function (e) {
      e.preventDefault(); if (!key) return D.msg(box, "اختار نظام من فوق.", true); var p = build(), bad = C.valid(p); if (bad) return D.msg(box, bad, true); save.disabled = true;
      var same = row || d.patterns.filter(function (x) { return x.valid_from === p.valid_from && (x.valid_to || null) === p.valid_to; })[0];      // same period chosen again: replace it, no second copy
      (same ? D.db.update("work_patterns", same.id, p) : D.db.insert("work_patterns", p)).then(function () { dlg.close(); return done("انحفظ نظام الدوام", p); }).catch(function (x) { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    } }, [chips, body, box, save])]); draw();
  }

  /* ---------- «مسيرتي الوظيفية» ---------- */
  var gov = null; function loadGov() { return gov || (gov = fetch("data/iq-gov.json").then(function (r) { if (!r.ok) throw new Error("gov"); return r.json(); }).catch(function (x) { gov = null; throw x; })); }
  var listN = 0;
  function bodyInput(value) {
    var id = "gov" + (++listN), list = null, inp = el("input", { type: "text", id: "cf_body", maxlength: "120", value: value || "", autocomplete: "off", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id, placeholder: "اكتب: الصحة" }), ul = el("ul", { class: "edu-l", id: id, role: "listbox", hidden: true }), tip = el("p", { class: "muted small edu-t", hidden: true }), act = -1;
    function close() { ul.hidden = true; act = -1; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); } function choose(x) { inp.value = x; close(); known(); }
    function known() { var v = D.edu.norm(inp.value); tip.hidden = !(list && v && !list.some(function (x) { return D.edu.norm(x) === v; })); tip.textContent = "مو بالقائمة، عادي. ينحفظ مثل ما كتبته."; }
    function open() { if (!list) return; var l = C.bodies(list, inp.value, D.edu.norm); if (!l.length || (l.length === 1 && l[0] === inp.value)) return close(); ul.replaceChildren.apply(ul, l.map(function (x, i) { var li = el("li", { role: "option", id: id + "_" + i, "aria-selected": "false" }, [el("span", { text: x })]); li.addEventListener("pointerdown", function (e) { e.preventDefault(); }); li.addEventListener("click", function () { choose(x); }); return li; })); ul.hidden = false; act = -1; inp.setAttribute("aria-expanded", "true"); }
    inp.addEventListener("focus", function () { loadGov().then(function (x) { list = x.bodies; known(); if (document.activeElement === inp) open(); }).catch(function () { tip.hidden = false; tip.textContent = "ما انفتحت القائمة هسه. اكتب الاسم بيدك وينحفظ."; }); });
    inp.addEventListener("input", function () { open(); known(); }); inp.addEventListener("blur", function () { close(); known(); });
    inp.addEventListener("keydown", function (e) { var k = ul.children; if ((e.key === "ArrowDown" || e.key === "ArrowUp") && k.length && !ul.hidden) { e.preventDefault(); act = (act + (e.key === "ArrowDown" ? 1 : -1) + k.length + (act < 0 && e.key === "ArrowUp" ? 1 : 0)) % k.length; [].forEach.call(k, function (li, i) { li.setAttribute("aria-selected", String(i === act)); }); inp.setAttribute("aria-activedescendant", k[act].id); k[act].scrollIntoView({ block: "nearest" }); } else if (e.key === "Enter" && act >= 0 && !ul.hidden) { e.preventDefault(); choose(k[act].textContent); } else if (e.key === "Escape" && !ul.hidden) { e.preventDefault(); e.stopPropagation(); close(); } });
    var w = el("div", { class: "edu" }, [inp, ul, tip]); w.get = function () { return inp.value.trim(); }; return w;
  }
  D.careerView = function () {
    return Promise.all([U.soft(D.db.all("career_profile"), null), U.soft(D.db.all("career_tracks"), []), U.soft(D.db.all("career_records"), [])]).then(function (r) {
      if (r[0] === null) return notReady("مسيرتي الوظيفية");
      var today = D.now().ymd, prof = r[0][0] || null, det = (prof && prof.details) || {}, w = el("div", { class: "page-in career" });
      w.append(el("h1", { text: "مسيرتي الوظيفية" }));
      w.append(el("div", { class: "stack" }, [profile(), D.calcEntry(det, r[1], r[2]), track("raise"), track("promotion"), el("a", { class: "card duty-next", href: "#/duty", id: "carDuty" }, [el("span", { class: "dn-i", "aria-hidden": "true" }, [D.icon("calendar", 22)]), el("div", { class: "dn" }, [el("p", { class: "dn-t", text: "دوامي وخفاراتي" }), el("p", { class: "dn-s", text: "التقويم الشهري والإجازات والتبديل" })]), D.icon("next", 16)]), records(),
        el("p", { class: "muted small kprv" }, [D.icon("lock", 15), txt(" كل المعلومات اختيارية وتشوفها إنت بس. ما نطلب صور مستمسكات ولا أرقام هويات.")])]));
      return w;

      /* ---- file ---- */
      function profile() {
        var host = el("section", { class: "card stack", id: "carInfo" });
        function show() {
          var has = C.FIELDS.filter(function (f) { return det[f[0]]; }), sv = det.hired ? C.span(det.hired, today) : null;
          host.replaceChildren(el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "معلوماتي الوظيفية" }), el("button", { class: "btn quiet sm", type: "button", id: "carEdit", text: has.length ? "تعديل" : "＋ أضف", onclick: edit })]));
          if (sv) host.append(el("div", { class: "car-sv", id: "carService" }, [el("span", { class: "label", text: "خدمتك لحد اليوم" }), el("b", { text: C.spanText(sv) }), el("span", { class: "muted small", text: "محسوبة من تاريخ التعيين اللي كتبته، بدون إضافة أو خصم." })]));
          host.append(has.length ? el("dl", { class: "kdl" }, has.map(function (f) { return el("div", null, [el("dt", { text: f[1] }), f[2] === "money" ? el("dd", null, [D.mnum(det[f[0]]), txt(" د.ع")]) : el("dd", { text: f[2] === "date" ? long(det[f[0]]) : f[2] === "grade" ? "الدرجة " + det[f[0]] : String(det[f[0]]) })]); })) : el("p", { class: "muted small", text: "اكتب اللي تحتاجه بس: وزارتك، درجتك، تاريخ تعيينك، راتبك." }));
        }
        function edit() {
          var get = {}, box = el("div"), save = el("button", { class: "btn primary", type: "submit", id: "carSave", text: "حفظ" }), money = [];
          function opts(a) { return [["", "اختار"]].concat(a.map(function (x) { return [String(x), String(x)]; })); } function nums(n) { var a = []; for (var i = 1; i <= n; i++) a.push(i); return a; }
          var form = el("form", { class: "stack", novalidate: true }, C.FIELDS.map(function (f) {
            var k = f[0], id = "cf_" + k, cur = det[k] || "", n;
            if (f[2] === "body") { n = bodyInput(cur); get[k] = n.get; } else if (f[2] === "gov") n = U.sel(id, [["", "اختار المحافظة"]].concat(D.kids.GOVS.map(function (g) { return [g, g]; })), cur);
            else if (f[2] === "cert") n = U.sel(id, opts(C.CERTS), cur); else if (f[2] === "grade") n = U.sel(id, opts(nums(10)), String(cur)); else if (f[2] === "step") n = U.sel(id, opts(nums(11)), String(cur));
            else if (f[2] === "date") n = el("input", { type: "date", id: id, value: cur, past: "60", "aria-label": f[1] });
            else if (f[2] === "money") { n = D.amount.field(el("input", { type: "text", id: id, inputmode: "numeric", class: "num", autocomplete: "off", value: cur ? D.fmt(cur) : "" })); money.push(n); get[k] = function () { return n.num() || ""; }; }
            else n = el("input", { type: "text", id: id, maxlength: "120", value: cur, autocomplete: "off" });
            if (!get[k]) get[k] = function () { return String(n.value || "").trim(); }; return U.field(f[1], n, id);
          }));
          var src = el("p", { class: "muted small", text: "قائمة الجهات مو كاملة. إذا ما لقيت جهتك اكتبها بيدك." }); loadGov().then(function (x) { src.textContent = "قائمة الجهات مو رسمية ومو كاملة (تحديث " + x.year + "). إذا ما لقيت جهتك اكتبها بيدك."; }).catch(function () {});
          form.append(src, box, el("div", { class: "row-btns" }, [save, el("button", { class: "btn quiet", type: "button", text: "إلغاء", onclick: show })]));
          form.addEventListener("submit", function (e) {
            e.preventDefault(); for (var i = 0; i < money.length; i++) { var b = money[i].value.trim() && money[i].bad && money[i].bad(); if (b) { money[i].focus(); return D.msg(box, b, true); } } var next = {}; Object.keys(get).forEach(function (k) { var v = get[k](); if (v) next[k] = v; }); if (det.calc) next.calc = det.calc;      // the calculator keeps its own answers here
            if (next.hired && next.hired > today) return D.msg(box, "تاريخ التعيين بالمستقبل. تأكد منه.", true); save.disabled = true;
            queue(function () { return prof ? D.db.update("career_profile", prof.id, { details: next }) : D.db.insert("career_profile", { details: next }); }).then(function (x) { prof = x || prof; det = next; D.toast("انحفظت معلوماتك"); show(); host.scrollIntoView({ block: "nearest" }); }).catch(function (x) { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
          });
          host.replaceChildren(el("h2", { class: "h2", text: "معلوماتي الوظيفية" }), el("p", { class: "muted small", text: "كل الحقول اختيارية." }), form);
        }
        show(); return host;
      }

      /* ---- raise / promotion ---- */
      function track(kind) {
        var t = r[1].filter(function (x) { return x.kind === kind; })[0] || null, T = C.TRACKS[kind], host = el("section", { class: "card stack car-t", id: "car_" + kind }), openList = false;
        function cur() { return t || { kind: kind, remind_days: C.REMIND, status: "none", checklist: [] }; }
        function items() { var l = cur().checklist || []; return l.length || (t && t._own) ? l : C.CHECK[kind].map(function (x) { return { t: x, d: false }; }); }
        function put(patch) { return queue(function () { return (t ? D.db.update("career_tracks", t.id, patch) : D.db.insert("career_tracks", Object.assign({ kind: kind, remind_days: C.REMIND, status: "none", checklist: [] }, patch))).then(function (x) { var own = t && t._own || patch.checklist; t = x || Object.assign(t, patch); t._own = own; }); }); }
        function show() {
          var x = cur(), c = C.track(x, today), l = items(), done = l.filter(function (i) { return i.d; }).length;
          host.replaceChildren(el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: T[1] }), el("button", { class: "btn quiet sm", type: "button", "data-a": "edit", text: c.set ? "تعديل" : "＋ حدّد الموعد", onclick: edit })]));
          if (c.set) {
            host.append(el("p", { class: "ct-left" + (c.left < 0 ? " past" : ""), text: kind === "promotion" ? c.text.replace("موعدها", "موعده") : c.text }), el("p", { class: "muted small", text: "الموعد " + long(x.next_date) + (x.last_date ? " · " + (kind === "raise" ? "آخر علاوة " : "آخر ترفيع ") + long(x.last_date) : "") }));
            if (c.pct !== null) host.append(el("div", { class: "kbar k-sage", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(c.pct), "aria-label": "الوقت اللي مضى" }, [el("i", { style: "width:" + c.pct + "%" })]), el("p", { class: "muted small", text: "مضى " + c.pct + "% من المدة" }));
          } else host.append(el("p", { class: "muted small", text: (x.last_date ? "آخر مرة " + long(x.last_date) + ". " : "") + "اكتب الموعد مثل ما بأمرك الإداري. أو خلّي الحاسبة تقترحلك موعد تقديري." }));
          if (!c.set && !t) return;
          var s = U.sel("st_" + kind, C.STATUS, x.status); s.addEventListener("change", function () { if (s.value === "done") { s.value = cur().status; return finish(); } put({ status: s.value }).then(function () { D.toast("الحالة: " + C.statusText(s.value)); show(); }).catch(function (e) { oops()(e); show(); }); });
          host.append(U.field("حالة المعاملة", s, "st_" + kind));
          var f = el("details", { class: "plain", "data-a": "list" }, [el("summary", { text: "المتطلبات (" + done + " من " + l.length + ")" }), el("ul", { class: "car-ck" }, l.map(function (i, n) { return el("li", null, [el("label", { class: "check" }, [el("input", { type: "checkbox", checked: !!i.d, onchange: function (e) { change(function (a) { a[n].d = e.target.checked; }); } }), txt(" " + i.t)]), el("button", { class: "icbtn", type: "button", "aria-label": "حذف: " + i.t, onclick: function () { change(function (a) { a.splice(n, 1); }); } }, [D.icon("close", 16)])]); }))]); f.open = openList; f.addEventListener("toggle", function () { openList = f.open; });
          var add = el("input", { type: "text", maxlength: "80", placeholder: "متطلب ثاني", "aria-label": "إضافة متطلب", "data-a": "new" }); f.append(el("form", { class: "car-add", onsubmit: function (e) { e.preventDefault(); var v = add.value.trim(); if (!v) return add.focus(); if (items().length >= 30) return D.toast("وصلت لأكثر عدد: 30.", true); change(function (a) { a.push({ t: v, d: false }); }); } }, [add, el("button", { class: "btn secondary sm", type: "submit", text: "إضافة" })])); host.append(f);
          host.append(el("button", { class: "btn secondary block", type: "button", "data-a": "done", text: kind === "raise" ? "استلمت العلاوة" : "تم الترفيع", onclick: finish }));
        }
        function change(fn) { var a = items().map(function (i) { return { t: i.t, d: !!i.d }; }); fn(a); put({ checklist: a }).then(show).catch(function (e) { oops()(e); show(); }); }
        function edit() {
          var x = cur(), last = el("input", { type: "date", id: "ctLast", value: x.last_date || "", past: "40", "aria-label": "آخر مرة" }), next = el("input", { type: "date", id: "ctNext", value: x.next_date || "", "aria-label": "الموعد القادم" }), rem = el("input", { type: "text", id: "ctRem", inputmode: "text", maxlength: "60", value: (x.remind_days || []).join("، ") }), box = el("div"), dlg, save = el("button", { class: "btn primary block", type: "submit", id: "ctSave", text: "حفظ" });
          dlg = U.sheet(T[1], [el("form", { class: "stack", onsubmit: function (e) {
            e.preventDefault(); if (last.value && next.value && next.value <= last.value) return D.msg(box, "الموعد القادم لازم يكون بعد آخر مرة.", true); if (!last.value && !next.value) return D.msg(box, "اختار تاريخ واحد عالأقل: اليوم والشهر والسنة.", true); save.disabled = true;
            put({ last_date: last.value || null, next_date: next.value || null, remind_days: C.reminders(rem.value) }).then(function () { dlg.close(); D.toast("انحفظ الموعد"); show(); }).catch(function (er) { save.disabled = false; D.msg(box, D.friendly(er, "ما انحفظ"), true); });
          } }, [U.field(kind === "raise" ? "تاريخ آخر علاوة (اختياري)" : "تاريخ آخر ترفيع (اختياري)", last, "ctLast"), U.field("الموعد القادم", next, "ctNext"), U.field("ذكّرني قبل كم يوم؟", rem, "ctRem"), el("p", { class: "muted small", text: "التذكير يجي ويا رسالة الصباح، ويبقى ظاهر بالرئيسية. خلّي الحقل فارغ إذا ما تريد تذكير." }), box, save])]);
        }
        function finish() {
          var x = cur(), on = el("input", { type: "date", id: "cfOn", value: x.next_date && x.next_date <= today ? x.next_date : today, "aria-label": "تاريخ الأمر" }), next = el("input", { type: "date", id: "cfNext", "aria-label": "الموعد الجاي" }), box = el("div"), dlg, save = el("button", { class: "btn primary block", type: "submit", id: "cfSave", text: "احفظها بالسجل" });
          var adv = D.entitle.advance(det, kind), up = el("input", { type: "checkbox", id: "cfUp", checked: true });
          dlg = U.sheet(kind === "raise" ? "مبروك العلاوة" : "مبروك الترفيع", [el("form", { class: "stack", onsubmit: function (e) {
            e.preventDefault(); if (!on.value) return D.msg(box, "اختار تاريخ الأمر كامل.", true); if (next.value && next.value <= on.value) return D.msg(box, "الموعد الجاي لازم يكون بعد تاريخ الأمر.", true); save.disabled = true;
            var clean = items().map(function (i) { return { t: i.t, d: false }; });
            D.db.insert("career_records", { kind: kind, title: T[0], on_date: on.value }).then(function (rec) { return put({ last_date: on.value, next_date: next.value || null, status: "none", checklist: clean }).catch(function (er) { return D.db.remove("career_records", rec.id).then(function () { throw er; }); }); })
              .then(function () { if (!adv || !up.checked) return; var nd = Object.assign({}, det, adv); return queue(function () { return D.db.update("career_profile", prof.id, { details: nd }); }).then(function () { det = nd; }, function () { D.toast("الأمر انحفظ، بس ما تحدّثت درجتك. عدّلها من معلوماتك.", true); return "warn"; }); })
              .then(function (x) { dlg.close(); if (x !== "warn") D.toast("انحفظت بالسجل"); D.render(); }).catch(function (er) { save.disabled = false; D.msg(box, D.friendly(er, "ما انحفظ"), true); });
          } }, [U.field("تاريخ الأمر", on, "cfOn"), U.field("الموعد الجاي، إذا مكتوب بالأمر (اختياري)", next, "cfNext"), adv ? el("label", { class: "check" }, [up, txt(" حدّث معلوماتي: الدرجة " + adv.grade + "، المرحلة " + adv.step)]) : null, el("p", { class: "muted small", text: "تنضاف للسجل، والمتطلبات ترجع فارغة للمرة الجاية." }), box, save].filter(Boolean))]);
        }
        show(); return host;
      }

      /* ---- log ---- */
      function records() {
        var l = r[2].slice().sort(function (a, b) { return a.on_date < b.on_date ? 1 : a.on_date > b.on_date ? -1 : 0; });
        return U.fold("carLog", "سجلّي", l.length ? String(l.length) : "اختياري", [el("button", { class: "btn secondary sm", type: "button", id: "recAdd", text: "＋ إضافة للسجل", onclick: function () { recSheet(); } }),
          l.length ? el("ul", { class: "kls" }, l.map(function (x) { var k = C.recordKind(x.kind); return el("li", { class: "kl" }, [el("span", { class: "cbadge k-sage" }, [D.icon(k[2], 18)]), el("button", { class: "kl-b", type: "button", onclick: function () { recSheet(x); } }, [el("span", { class: "t", text: x.title }), el("span", { class: "m", text: [x.title === k[1] || x.title === (C.TRACKS[x.kind] || [])[0] ? "" : k[1], long(x.on_date) + (x.to_date ? " لحد " + long(x.to_date) : ""), x.to_date ? C.count(C.diff(x.to_date, x.on_date) + 1, ["يوم", "يومين", "أيام"]) : ""].filter(Boolean).join(" · ") })])]); })) : el("p", { class: "muted small", text: "كتب الشكر، الإجازات، الدورات، الأوامر الإدارية والمعاملات. التطبيق يحفظها بس. الحاسبة تحسبها إذا أكدتها إنت." })], D._carLog === today);
      }
      function recSheet(x) {
        var v = x || {}, kind = v.kind || "thanks", title = el("input", { type: "text", id: "rcTitle", maxlength: "120", value: v.title || "", autocomplete: "off" }), on = el("input", { type: "date", id: "rcOn", value: v.on_date || today, past: "40", "aria-label": "التاريخ" }), to = el("input", { type: "date", id: "rcTo", value: v.to_date || "", "aria-label": "لحد" }), note = el("input", { type: "text", id: "rcNote", maxlength: "500", value: v.note || "", placeholder: "اختياري" }), box = el("div"), toBox = U.field("لحد (اختياري)", to, "rcTo"), dlg;
        function k() { toBox.hidden = !/^(leave|course)$/.test(kind); title.placeholder = C.recordKind(kind)[1]; } k();
        function end(t) { D._carLog = today; dlg.close(); if (t) D.toast(t); D.render(); }
        var save = el("button", { class: "btn primary block", type: "submit", id: "rcSave", text: "حفظ" });
        dlg = U.sheet(x ? "تعديل السجل" : "إضافة للسجل", [el("form", { class: "stack", onsubmit: function (e) {
          e.preventDefault(); if (!on.value) return D.msg(box, "اختار التاريخ كامل.", true); var t = toBox.hidden ? null : to.value || null; if (t && t < on.value) return D.msg(box, "تاريخ النهاية قبل البداية.", true); save.disabled = true;
          var row = { kind: kind, title: title.value.trim() || C.recordKind(kind)[1], on_date: on.value, to_date: t, note: note.value.trim() || null }; (x ? D.db.update("career_records", x.id, row) : D.db.insert("career_records", row)).then(function () { end("انحفظ بالسجل"); }).catch(function (er) { save.disabled = false; D.msg(box, D.friendly(er, "ما انحفظ"), true); });
        } }, [U.seg(C.RECORDS.map(function (a) { return [a[0], a[1]]; }), kind, function (a) { kind = a; k(); }, "النوع", true), U.field("العنوان (اختياري)", title, "rcTitle"), U.field("التاريخ", on, "rcOn"), toBox, U.field("ملاحظة", note, "rcNote"), box, save]),
          x ? el("button", { class: "btn danger sm", type: "button", id: "rcDel", text: "حذف", onclick: function () { D.db.remove("career_records", x.id).then(function () { end(); D.toastUndo("انحذف من السجل", function () { return D.db.update("career_records", x.id, { deleted_at: null }); }); }).catch(oops("ما انحذف")); } }) : el("span")]);
      }
    });
  };
})(window);
