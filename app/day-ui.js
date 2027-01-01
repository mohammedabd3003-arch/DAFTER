/* نرتّبها «شنو عندك اليوم؟» (home card) and «خلّينا نرتّب باچر» (#/tomorrow): screens. Rules live in app/day.js.
   Nothing new is stored except two words in the user's own settings (setup.evening): switched off, and the night it was finished. No notification is sent from here. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, Y = D.dayof;
  function txt(t) { return document.createTextNode(t); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function oops(what) { return function (x) { D.toast(D.friendly(x, what || "ما انحفظ"), true); }; }
  /* the home page's own data, in the shape the rules expect */
  function shape(h) { var role = ((D.state.setup || {}).family || {}).role; return { today: h.today, parent: role === "father" || role === "mother", tasks: h.tasks, cm: h.cm, cp: h.cp, pl: h.pl, fm: h.fm, fs: h.fs, events: (h.fe && h.fe.length ? h.fe : (h.study || {}).events) || [], schedule: (h.study || {}).schedule || [], career: h.career, contacts: h.contacts, ht: h.ht }; }
  function row(x) { return el("li", { class: "dy-i", "data-k": x.k }, [el("a", { href: "#" + x.href }, [el("span", { class: "dy-b", "aria-hidden": "true" }, [D.icon(x.icon, 17)]), el("span", { class: "grow" }, [el("span", { class: "t", text: x.title }), x.sub ? el("span", { class: "m", text: x.sub }) : null].filter(Boolean)), D.icon("next", 14)])]); }
  /* a few lines, and the rest on request */
  function list(items, max, id) {
    var ul = el("ul", { class: "dy", id: id }, items.slice(0, max).map(row)); if (items.length <= max) return [ul];
    var more = el("button", { class: "linkbtn dy-more", type: "button", text: "و" + Y.count(items.length - max, "شي ثاني", "شيئين", "أشياء") + " غيرها", onclick: function () { items.slice(max).forEach(function (x) { ul.appendChild(row(x)); }); more.remove(); var a = ul.children[max].querySelector("a"); if (a) a.focus(); } });
    return [ul, more];
  }
  function hint(x) { return el("li", { "data-k": x.k }, [el("a", { href: "#" + x.href }, [D.icon(x.icon, 15), el("span", { text: x.title })])]); }

  D.dayCard = function (h) {
    var d = shape(h), now = D.now(), items = Y.items(d, d.today, { now: pad(now.hour) + ":" + pad(now.min), tz: D.tz() }), ev = Y.evening(D.state.setup, now);
    var any = d.tasks.length || d.cm.length || d.pl.length || d.fm.length || d.events.length || (d.career && d.career.patterns.length) || items.length; if (!any) return null;
    var old = Y.unmarked(d).slice(0, 1).map(function (m) { return { k: "unmarked", icon: "card", title: m.name + ": مر موعده، دفعته؟", href: m.href }; }), near = old.concat(Y.soon(d, d.today, 3)).slice(0, 2), body = [];
    body = items.length ? list(items, 4, "dayItems") : [el("p", { class: "muted dy-e", id: "dayEmpty", text: "ما باقي موعد ثابت اليوم. يومك على كيفك." })];
    if (near.length) body.push(el("ul", { class: "dy-n", id: "dayNear", "aria-label": "قريب" }, near.map(hint)));
    if (ev) { var tom = D.addDays(d.today, 1), t2 = Y.items(d, tom, { tz: D.tz() }), left = Y.leftover(D.taskDay(d.tasks)).length;
      body.push(el("a", { class: "dy-eve", id: "eveCard", href: "#/tomorrow" }, [el("span", { class: "dy-b", "aria-hidden": "true" }, [D.icon(ev === "done" ? "check" : "moon", 18)]), el("span", { class: "grow" }, [el("b", { text: ev === "done" ? "باچر مرتّب" : "خلّينا نرتّب باچر" }), el("span", { class: "m", text: ev === "done" ? "نام مرتاح، وإذا تذكرت شي افتحها." : Y.line(t2, Y.untimed(d, tom, D.tz()).length, left) })]), D.icon("next", 16)])); }
    return el("div", { class: "card dy-card", id: "dayCard" }, body);
  };

  /* ---------- tomorrow ---------- */
  function saveEve(patch) { var s = Object.assign({}, D.state.setup, { evening: Object.assign({}, (D.state.setup || {}).evening, patch) }); return D.db.saveSetup(s, false).then(function () { D.state.setup = s; }); }
  /* one after the other; what was moved can be undone together, also when one of them fails halfway */
  function move(list, ymd) {
    var done = [], tz = D.tz();
    function undo() { return Promise.all(done.map(function (x) { return D.db.update("tasks", x[0], x[1]); })); }
    return list.reduce(function (p, t) { return p.then(function () { var patch = D.task.movePatch(t, ymd, tz), back = {}; Object.keys(patch).forEach(function (k) { back[k] = t[k] === undefined ? null : t[k]; }); return D.db.update("tasks", t.id, patch).then(function () { done.push([t.id, back]); }); }); }, Promise.resolve())
      .then(function () { D.toastUndo(done.length === 1 ? "صارت لباچر" : "صارن كلهن لباچر", undo); D.render(); }, function (x) { if (done.length) D.render(); oops()(x); });
  }
  function leftCard(left, tom) {
    return el("section", { class: "card stack", id: "tomLeft" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "من اليوم" }), left.length > 1 ? el("button", { class: "btn secondary sm", type: "button", id: "tomAll", text: "كلهن لباچر", onclick: function (e) { e.currentTarget.disabled = true; move(left, tom); } }) : null].filter(Boolean)),
      el("p", { class: "muted small", text: Y.leftText(left.length) + ". انقل اللي تريده، والباقي خلّيه." }),
      el("ul", { class: "tm-l" }, left.map(function (t) {
        var busy = function (b) { b.disabled = true; };
        return el("li", { "data-id": t.id }, [el("a", { class: "t", href: "#/daily/" + t.id, text: t.title }), el("div", { class: "tm-a" }, [
          el("button", { class: "chip", type: "button", "data-a": "tom", "aria-label": "لباچر: " + t.title, text: "لباچر", onclick: function (e) { busy(e.currentTarget); move([t], tom); } }),
          el("button", { class: "chip", type: "button", "data-a": "day", "aria-label": "غير يوم: " + t.title, text: "غير يوم", onclick: function () { D.moveSheet(t, D.render); } }),
          el("button", { class: "chip", type: "button", "data-a": "done", "aria-label": "خلّصتها: " + t.title, text: "خلّصتها", onclick: function (e) { var b = e.currentTarget; busy(b); D.setTaskDone(t, true).then(function () { D.toastUndo("عاشت إيدك: " + t.title, function () { return D.setTaskDone(t, false); }); D.render(); }).catch(function (x) { b.disabled = false; oops()(x); }); } })])]);
      }))]);
  }
  D.tomorrowView = function () {
    return D.homeData().then(function (h) {
      var d = shape(h), tom = D.addDays(d.today, 1), tz = D.tz(), items = Y.items(d, tom, { tz: tz }), un = Y.untimed(d, tom, tz), near = Y.soon(d, tom, 3), left = Y.leftover(D.taskDay(d.tasks)), e = (D.state.setup || {}).evening || {}, w = el("div", { class: "page-in tomorrow" });
      w.appendChild(el("h1", { text: "خلّينا نرتّب باچر" })); w.appendChild(el("p", { class: "muted", id: "tomDate", text: D.dayTitle(tom) }));
      var body = items.length ? list(items, 8, "tomItems") : [el("p", { class: "muted", id: "tomEmpty", text: un.length ? "ما عندك موعد بساعة محددة." : "باچر فارغ لحد الآن." })];
      if (un.length) body.push(el("ul", { class: "dy", id: "tomTasks" }, un.slice(0, 6).map(function (t) { return row({ k: "task", icon: +t.priority === 1 ? "star" : "check", title: t.title, href: "/daily/" + t.id }); })));
      if (un.length > 6) body.push(el("a", { class: "small", href: "#/daily?f=soon", text: "كل مهام باچر (" + un.length + ")" }));
      if (near.length) body.push(el("ul", { class: "dy-n", id: "tomNear", "aria-label": "قريب" }, near.slice(0, 4).map(hint)));
      w.appendChild(el("section", { class: "card stack", id: "tomList" }, [el("h2", { class: "h2", text: "شنو عندك باچر" })].concat(body)));
      if (left.length) w.appendChild(leftCard(left, tom));
      var inp = el("input", { type: "text", id: "tomNew", maxlength: "200", placeholder: "مثال: أدفع الإنترنت", autocomplete: "off", "aria-label": "مهمة لباچر" }), add = el("button", { class: "btn secondary", type: "submit", id: "tomAdd", text: "ضيف" });
      w.appendChild(el("section", { class: "card stack" }, [el("h2", { class: "h2", text: "تذكرت شي لباچر؟" }), el("form", { class: "tm-f", onsubmit: function (ev) { ev.preventDefault(); var v = inp.value.trim(); if (!v || add.disabled) return inp.focus(); add.disabled = true; D.db.insert("tasks", { title: v, scheduled_date: tom, category: "personal", priority: 2 }).then(function (t) { D.toastUndo("انضافت لباچر", function () { return D.db.remove("tasks", t.id); }); D.render(); }).catch(function (x) { add.disabled = false; oops()(x); }); } }, [inp, add])]));
      w.appendChild(el("button", { class: "btn primary block", type: "button", id: "tomDone", text: "تمام، باچر مرتّب", onclick: function (ev) { var b = ev.currentTarget; b.disabled = true; saveEve({ done: d.today }).then(function () { D.toast("باچر مرتّب، ارتاح"); D.go("/"); }).catch(function (x) { b.disabled = false; oops()(x); }); } }));
      var sw = el("span", { class: "switch" + (e.off ? "" : " on"), "aria-hidden": "true" }, [el("i")]), tg = el("button", { class: "tm-sw", type: "button", role: "switch", id: "tomSwitch", "aria-checked": String(!e.off), onclick: function () { var off = tg.getAttribute("aria-checked") === "true"; tg.disabled = true; saveEve({ off: off }).then(function () { tg.setAttribute("aria-checked", String(!off)); sw.classList.toggle("on", !off); tg.disabled = false; }).catch(function (x) { tg.disabled = false; oops()(x); }); } }, [el("span", { class: "grow" }, [el("span", { class: "t", text: "ذكّرني بيها بالرئيسية كل مسا" }), el("span", { class: "m", text: "تظهر بعد الساعة 6 المغرب، داخل التطبيق بس." })]), sw]);
      w.appendChild(tg); return w;
    });
  };
})(window);
