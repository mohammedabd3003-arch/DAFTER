/* نرتّبها «عائلتي»: children's profiles by life stage, the family calendar, and money linked to a child.
   Every field is optional and nothing is created by itself. Rules and sums live in app/kids.js; the university search in app/edu.js.
   Separate from «ناسي وأهلي» on purpose: no data moves between the two sections. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, K = D.kids, H = D.house, E = D.edu;
  function txt(t) { return document.createTextNode(t); }
  function field(label, node, id) { return el("div", null, [el("label", { for: id || null, text: label }), node]); }
  function sel(id, items, cur) { var s = el("select", { id: id }, items.map(function (x) { return el("option", { value: x[0], text: x[1] }); })); s.value = cur || ""; return s; }
  function role() { return ((D.state && D.state.setup && D.state.setup.family) || {}).role; }
  function today() { return D.now().ymd; }
  function oops(what) { return function (x) { D.toast(D.friendly(x, what || "ما انحفظ"), true); }; }

  /* ---------- data. Before the database update is run, the new tables answer "not found": the old pages keep working ---------- */
  function missing(x) { return /does not exist|could not find the|schema cache/i.test(String(x && x.message ? x.message : x)); }
  function soft(p, none) { return p.catch(function (x) { if (missing(x)) return none; throw x; }); }
  var photos = null, photosOf = null;
  function loadPhotos() {
    var who = D.user ? D.user.id : "";
    if (photos && photosOf === who) return Promise.resolve(photos);
    return soft(D.db.all("member_photos"), []).then(function (r) { photos = {}; photosOf = who; r.forEach(function (x) { photos[x.member_id] = x; }); return photos; }).catch(function () { return {}; });   // a missing picture never blocks the page
  }
  D.kidsExtra = function () {
    return Promise.all([soft(D.db.all("member_events"), null), soft(D.db.all("planned_expenses", { has: "member_id" }), []), soft(D.db.all("commitments", { has: "member_id" }), []), loadPhotos()]).then(function (r) {
      var x = { ready: r[0] !== null, events: r[0] || [], planned: r[1], commitments: r[2], payments: [], photos: r[3] };
      return x.commitments.length ? D.db.all("commitment_payments").then(function (p) { x.payments = p; return x; }) : x;
    });
  };
  function spent(ym) { var from = K.shiftM(ym, -5) + "-01", y = ym.slice(0, 4) + "-01-01"; return soft(D.db.all("expenses", { has: "member_id", gte: ["spent_on", from < y ? from : y] }), []); }
  /* children for the small «يخص منو؟» choice on money forms. Empty (and so invisible) for everybody else */
  var ready = false;
  function parent() { return /^(father|mother)$/.test(role() || ""); }
  D.kidsList = function () {
    if (!parent()) return Promise.resolve([]);
    return Promise.all([D.db.all("family_members"), ready || soft(D.db.all("member_events", { gte: ["event_date", "9999-01-01"] }), null)]).then(function (r) { if (r[1] === null) return []; ready = true; return K.people(r[0], "father"); }).catch(function () { return []; });
  };
  /* the home page only needs the coming week */
  D.kidsNear = function () { return parent() ? D.db.all("member_events", { gte: ["event_date", today()] }).catch(function () { return []; }) : Promise.resolve([]); };
  /* the link travels only when it is used, so the page also works before the database update */
  D.withKid = function (row, id, force) { if (id || force) row.member_id = id || null; return row; };

  /* ---------- a face for each child: picture, symbol or first letter, in the child's own colour ---------- */
  function color(m, all) { return K.colorOf(m, all); }
  D.kidAvatar = function (m, all, cls) {
    var p = photos && photos[m.id], s = m.details && m.details.symbol;
    return el("span", { class: "kav k-" + color(m, all) + (cls ? " " + cls : ""), "aria-hidden": "true" }, [p ? el("img", { src: p.data, alt: "" }) : K.SYMBOLS.indexOf(s) >= 0 ? D.icon(s, 20) : el("b", { text: String(m.name || "؟").trim().charAt(0) })]);
  };
  D.kidDot = function (m, all, named) { return el("span", { class: "kdot k-" + color(m, all) }, [el("i", { "aria-hidden": "true" }), named ? txt(m.name) : null]); };
  D.kidPicker = function (kids, cur, onpick) {
    var host = el("div", { class: "chips", role: "radiogroup", "aria-label": "يخص منو من الأولاد؟" });
    function paint() {
      host.replaceChildren.apply(host, [{ id: "", name: "ما يخص أحد" }].concat(kids).map(function (k) {
        var on = (cur || "") === k.id; return el("button", { class: "chip" + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on), "data-kid": k.id || "none", onclick: function () { cur = k.id; onpick(k.id); paint(); host.querySelector(".on").focus(); } }, [k.id ? D.kidDot(k, kids) : null, txt(k.name)]);
      }));
    }
    paint(); return el("div", { class: "kid-pick" }, [el("label", { text: "يخص منو من الأولاد؟ (اختياري)" }), host]);
  };

  /* ---------- small building blocks ---------- */
  function sheet(title, kids) {
    var dlg = el("dialog", { class: "sheet", "aria-label": title }), b = el("div", { class: "qs" }, [el("div", { class: "qs-h" }, [el("h2", { class: "h2", text: title }), el("button", { class: "back", type: "button", "aria-label": "إغلاق", onclick: function () { dlg.close(); } }, [D.icon("close", 18)])])].concat(kids));
    dlg.appendChild(b); document.body.appendChild(dlg); dlg.addEventListener("close", function () { dlg.remove(); }); dlg.showModal(); return dlg;
  }
  function seg(items, cur, set, label, chips) {
    var host = el("div", { class: chips ? "chips" : "seg seg" + items.length, role: "radiogroup", "aria-label": label });
    function paint() { host.replaceChildren.apply(host, items.map(function (x) { var on = x[0] === cur; return el("button", { class: (chips ? "chip" : "seg-b") + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on), "data-v": x[0], text: x[1], onclick: function () { cur = cur === x[0] && host._clear ? "" : x[0]; set(cur); paint(); } }); })); }
    paint(); return host;
  }
  function pick(items, cur, set, label) { var s = seg(items, cur, set, label, items.length > 3); s._clear = true; return s; }
  function fold(id, title, note, kids, open) { var d = el("details", { class: "card fold", id: id }, [el("summary", null, [el("h2", { class: "h2", text: title }), note ? el("span", { class: "fold-n", text: note }) : null])].concat(kids)); if (open) d.open = true; return d; }
  D.ui = { field: field, sel: sel, sheet: sheet, seg: seg, fold: fold, soft: soft };      // shared with app/career-ui.js
  function nameOf(list, id) { return (list.filter(function (m) { return m.id === id; })[0] || {}).name || ""; }

  /* one line of the family calendar. Money can be confirmed from here, in the same money record */
  function line(x, d, opt) {
    opt = opt || {}; var m = d.people.filter(function (k) { return k.id === x.member_id; })[0] || { id: "", name: "" }, t = d.today, late = x.type === "money" && !x.done && x.date < t;
    var sub = [opt.noName || x.title.indexOf(m.name) >= 0 ? "" : m.name, opt.when === false ? "" : K.diff(x.date, t) > 13 ? D.shortDate(x.date) : K.when(x.date, t), x.time, x.type === "birthday" && x.turns ? "يصير عمره " + K.count(x.turns, ["سنة", "سنتين", "سنوات"]) : "", x.row.place || ""].filter(Boolean).join(" · ");
    if (x.type === "birthday" && m.relation === "daughter") sub = sub.replace("يصير عمره", "يصير عمرها");
    var go = x.src === "event" ? function () { D.kidEventSheet({ row: x.row, d: d }); } : null, body = [el("span", { class: "t", text: x.title }), el("span", { class: "m", text: sub })];
    var main = go ? el("button", { class: "kl-b", type: "button", onclick: go }, body) : el("a", { class: "kl-b", href: x.src === "commitment" ? "#/money/commitments/" + x.row.commitment.id : x.src === "planned" ? "#/money/planned" + (x.done ? "?f=paid" : "") : m.kind === "self" ? "#/study" : "#/family/member/" + x.member_id }, body);
    return el("li", { class: "kl k-" + color(m, d.people) + (x.done ? " done" : ""), "data-src": x.src, "data-date": x.date }, [el("span", { class: "cbadge" }, [D.icon(x.icon, 18)]), main,
      x.type === "money" ? el("span", { class: "kl-r" }, [D.mnum(x.done ? (x.src === "planned" ? x.row.paid_amount : x.row.actual) : x.amount, "amt"), x.done ? el("span", { class: "tag ok", text: "مدفوع" }) : el("button", { class: "btn " + (late ? "primary" : "secondary") + " sm", type: "button", text: "تم الدفع", "aria-label": "تم دفع " + x.title, onclick: function () { x.src === "planned" ? D.payPlanned(x.row) : D.payCommitment(x.row); } })]) : x.done ? el("span", { class: "tag ok", text: "تم" }) : null]);
  }
  function lines(list, d, opt) { return el("ul", { class: "kls" }, list.map(function (x) { return line(x, d, opt); })); }

  /* ---------- appointment: add or edit ---------- */
  D.kidEventSheet = function (o) {
    var d = o.d, r = o.row || {}, who = r.member_id || o.member || (d.people.length === 1 ? d.people[0].id : ""), kind = r.kind || o.kind || "", subj = r.subject_id || "", dlg, touched = !!r.title;
    var title = el("input", { id: "evTitle", type: "text", maxlength: "120", value: r.title || "", autocomplete: "off" }), date = el("input", { id: "evDate", type: "date", value: r.event_date || o.date || "", "aria-label": "تاريخ الموعد" }), time = el("input", { id: "evTime", type: "time", class: "num", value: r.event_time ? String(r.event_time).slice(0, 5) : "" });
    var place = el("input", { id: "evPlace", type: "text", maxlength: "120", value: r.place || "", placeholder: "اختياري" }), note = el("input", { id: "evNote", type: "text", maxlength: "500", value: r.note || "", placeholder: "اختياري" }), kinds = el("div", { class: "chips", role: "radiogroup", "aria-label": "نوع الموعد" }), subs = el("div"), box = el("div"), whoBox = el("div");
    title.addEventListener("input", function () { touched = !!title.value.trim(); });
    function suggest() { if (touched) return; var s = d.subjects.filter(function (x) { return x.id === subj; })[0]; title.value = !kind || kind === "other" ? "" : kind === "exam" ? "امتحان" + (s ? " " + s.name : "") : K.KINDS[kind][0]; title.placeholder = kind === "vaccine" ? "اسم اللقاح مثل ما كتبه الطبيب" : "شنو الموعد؟"; }
    function paint() {
      var m = d.people.filter(function (x) { return x.id === who; })[0], list = K.kindsFor(m ? K.stageOf(m, d.today) : null); if (r.kind && list.indexOf(r.kind) < 0) list = [r.kind].concat(list); if (!kind || list.indexOf(kind) < 0) kind = list[0];
      kinds.replaceChildren.apply(kinds, list.map(function (k) { var on = k === kind; return el("button", { class: "chip" + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on), "data-kind": k, onclick: function () { kind = k; if (k !== "exam") subj = ""; paint(); } }, [D.icon(K.KINDS[k][1], 16), txt(K.KINDS[k][0])]); }));
      var mine = d.subjects.filter(function (x) { return x.member_id === who; }), s = sel("evSubj", [["", "بدون مادة محددة"]].concat(mine.map(function (x) { return [x.id, x.name]; })), subj); s.addEventListener("change", function () { subj = s.value; suggest(); });
      subs.replaceChildren.apply(subs, kind === "exam" && mine.length ? [field("المادة", s, "evSubj")] : []); suggest();
    }
    if (!o.member && !r.id && d.people.length > 1) whoBox.appendChild(el("div", { class: "chips", role: "radiogroup", "aria-label": "لمنو الموعد؟" }, d.people.map(function (k) { return el("button", { class: "chip" + (who === k.id ? " on" : ""), type: "button", role: "radio", "aria-checked": String(who === k.id), "data-kid": k.id, onclick: function (e) { who = k.id; [].forEach.call(whoBox.querySelectorAll(".chip"), function (b) { var on = b === e.currentTarget; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }); subj = ""; paint(); } }, [D.kidDot(k, d.people), txt(k.name)]); })));
    paint();
    function done(t) { dlg.close(); D.toast(t); D.render(); }
    var save = el("button", { class: "btn primary block", type: "submit", id: "evSave", text: r.id ? "احفظ التعديل" : "احفظ الموعد" });
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!who) return D.msg(box, "اختار لمنو الموعد.", true); if (!title.value.trim()) { title.focus(); return D.msg(box, "اكتب شنو الموعد.", true); } if (!date.value) return D.msg(box, "اختار اليوم والشهر والسنة.", true);
      var row = { member_id: who, subject_id: subj || null, kind: kind, title: title.value.trim(), event_date: date.value, event_time: time.value || null, place: place.value.trim() || null, note: note.value.trim() || null }; save.disabled = true;
      (r.id ? D.db.update("member_events", r.id, row) : D.db.insert("member_events", row)).then(function () { done(r.id ? "انحفظ التعديل" : "انحفظ الموعد"); }).catch(function (x) { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    } }, [whoBox.childNodes.length ? el("div", null, [el("label", { text: "لمنو؟" }), whoBox]) : null, el("div", null, [el("label", { text: "شنو نوعه؟" }), kinds]), subs, field("العنوان", title, "evTitle"), field("التاريخ", date, "evDate"), el("div", { class: "grid2" }, [field("الوقت (اختياري)", time, "evTime"), field("المكان", place, "evPlace")]), field("ملاحظة", note, "evNote"), box, save]);
    ["input", "change"].forEach(function (k) { form.addEventListener(k, function () { D.msg(box, ""); }); });      // a fixed mistake stops being shouted about
    var extra = !r.id ? [] : [el("div", { class: "row-btns" }, [el("button", { class: "btn secondary sm", type: "button", id: "evDone", text: r.done ? "رجّعه غير منجز" : "تمّ الموعد ✓", onclick: function () { var was = !!r.done; D.db.update("member_events", r.id, { done: !was }).then(function () { done(was ? "رجع" : "تمّ ✓"); }).catch(oops()); } }),
      el("button", { class: "btn danger sm", type: "button", id: "evDel", text: "حذف", onclick: function () { D.db.remove("member_events", r.id).then(function () { dlg.close(); D.toastUndo("انحذف: " + r.title, function () { return D.db.update("member_events", r.id, { deleted_at: null }); }); D.render(); }).catch(oops("ما انحذف")); } })])];
    dlg = sheet(r.id ? "تعديل الموعد" : "موعد جديد", [form].concat(extra)); return dlg;
  };

  /* ---------- instalments: several dated planned expenses, none of them counted as spent ---------- */
  function instSheet(m) {
    var label = el("input", { id: "inLabel", type: "text", maxlength: "40", value: K.stageOf(m, today()) === "uni" ? "الجامعة" : K.stageOf(m, today()) === "preschool" ? "الروضة" : "المدرسة" }), total = D.amount.field(el("input", { id: "inTotal", type: "text", inputmode: "numeric", class: "num", placeholder: "0", autocomplete: "off" })), count = el("input", { id: "inCount", type: "number", min: "1", max: "36", inputmode: "numeric", value: "2" }), first = el("input", { id: "inFirst", type: "date", "aria-label": "موعد أول قسط" }), every = sel("inEvery", [["1", "كل شهر"], ["2", "كل شهرين"], ["3", "كل 3 أشهر"], ["6", "كل 6 أشهر"]], "3"), view = el("div", { "aria-live": "polite" }), box = el("div"), dlg;
    function plan() { return K.instPlan({ total: total.num(), count: +count.value, first: first.value, every: +every.value, label: label.value.trim() || "الأقساط" }); }
    function paint() { var p = plan(); view.replaceChildren(p.length ? el("ul", { class: "rows in-plan" }, p.map(function (x) { return el("li", { class: "row" }, [el("span", { class: "grow", text: D.shortDate(x.expected_date) + " " + x.expected_date.slice(0, 4) }), el("bdi", { class: "num", dir: "ltr", text: D.fmt(x.target_amount) })]); })) : el("p", { class: "muted small", text: "اكتب المبلغ وموعد أول قسط حتى تشوف التقسيم." })); }
    [total, count, every, label].forEach(function (x) { x.addEventListener("input", paint); x.addEventListener("change", paint); }); first.addEventListener("change", paint); paint();
    var save = el("button", { class: "btn primary block", type: "submit", id: "inSave", text: "احفظ الأقساط" }), form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (total.bad && total.bad()) return D.msg(box, total.bad(), true); if (!total.num()) { total.focus(); return D.msg(box, "اكتب المبلغ الكلي.", true); } if (!first.value) return D.msg(box, "اختار موعد أول قسط.", true); if (!(+count.value >= 1 && +count.value <= 36)) return D.msg(box, "عدد الأقساط من 1 إلى 36.", true);
      save.disabled = true; var made = [];
      plan().reduce(function (p, x) { return p.then(function () { return D.db.insert("planned_expenses", D.withKid(Object.assign({ kind: "study" }, x), m.id)).then(function (r) { made.push(r); }); }); }, Promise.resolve()).then(function () { dlg.close(); D.toast("انحفظت الأقساط. ما تنحسب مصروف إلا لمن تأكّد دفعها."); D.render(); })
        .catch(function (x) { Promise.all(made.map(function (r) { return D.db.remove("planned_expenses", r.id); })).catch(function () {}).then(function () { save.disabled = false; D.msg(box, D.friendly(x, "ما انحفظت"), true); }); });   // all or none
    } }, [field("أقساط شنو؟", label, "inLabel"), field("المبلغ الكلي (د.ع)", total, "inTotal"), el("div", { class: "grid2" }, [field("كم قسط؟", count, "inCount"), field("كل شكد؟", every, "inEvery")]), field("موعد أول قسط", first, "inFirst"), view, box, save]);
    ["input", "change"].forEach(function (k) { form.addEventListener(k, function () { D.msg(box, ""); }); });
    dlg = sheet(m.kind === "self" ? "أقساط الدراسة" : "أقساط " + m.name, [form]);
  }

  /* ---------- university, college and major: suggestions while typing, free text always accepted ---------- */
  var eduN = 0;
  function eduInput(kind, value, ctx, onset) {
    var id = "edu" + (++eduN), inp = el("input", { type: "text", id: "fd_" + kind, maxlength: "120", value: value || "", autocomplete: "off", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id, placeholder: kind === "uni" ? "اكتب: بغداد" : kind === "college" ? "اكتب: هندسة" : "اكتب: محاسبة" }), ul = el("ul", { class: "edu-l", id: id, role: "listbox", hidden: true }), tip = el("p", { class: "muted small edu-t", hidden: true }), idx = null, act = -1;
    function close() { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); act = -1; }
    function choose(x) { inp.value = x.name; close(); known(); onset(x); }
    function known() { var v = inp.value.trim(); tip.hidden = !(idx && v && !idx.knows(kind, v)); tip.textContent = "مو بالقائمة، عادي. ينحفظ مثل ما كتبته."; }
    function open() {
      if (!idx) return; var q = inp.value, o = ctx(), l = kind === "uni" ? idx.unis(q, o) : kind === "college" ? idx.colleges(q, o) : idx.majorsIn(q, o);
      if (!l.length || (l.length === 1 && l[0].name === q)) return close();
      ul.replaceChildren.apply(ul, l.map(function (x, i) { var li = el("li", { role: "option", id: id + "_" + i, "aria-selected": "false" }, [el("span", { text: x.name }), x.gov || x.own || (x.college && E.norm(x.college) !== E.norm(x.name)) ? el("small", { text: x.gov || (x.own ? "ضفته إنت" : x.college) }) : null]); li.addEventListener("pointerdown", function (e) { e.preventDefault(); }); li.addEventListener("click", function () { choose(x); }); return li; })); ul._l = l; ul.hidden = false; inp.setAttribute("aria-expanded", "true"); act = -1;
      var vh = W.visualViewport ? W.visualViewport.height : W.innerHeight;      // smaller while the phone keyboard is open
      if (ul.getBoundingClientRect().bottom > vh - 90) inp.scrollIntoView({ block: "start", behavior: D.reduceMotion() ? "auto" : "smooth" });      // the list must not hide behind the bottom bar
    }
    function move(n) { var k = ul.children; if (!k.length || ul.hidden) return open(); act = (act + n + k.length) % k.length; [].forEach.call(k, function (li, i) { li.setAttribute("aria-selected", String(i === act)); }); inp.setAttribute("aria-activedescendant", k[act].id); k[act].scrollIntoView({ block: "nearest" }); }
    inp.addEventListener("focus", function () { E.load().then(function (x) { idx = x; known(); if (document.activeElement === inp) open(); }).catch(function () { tip.hidden = false; tip.textContent = "ما انفتحت القائمة هسه. اكتب الاسم بيدك وينحفظ."; }); });
    inp.addEventListener("input", function () { open(); known(); }); inp.addEventListener("blur", function () { close(); known(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); move(e.key === "ArrowDown" ? 1 : -1); } else if (e.key === "Enter" && act >= 0 && !ul.hidden) { e.preventDefault(); choose(ul._l[act]); } else if (e.key === "Escape" && !ul.hidden) { e.stopPropagation(); e.preventDefault(); close(); } });
    var w = el("div", { class: "edu" }, [inp, ul, tip]); w.get = function () { return inp.value.trim(); }; w.input = inp; return w;
  }
  function eduNote() {
    var p = el("p", { class: "muted small edu-src" }, [txt("القائمة من دليل الطالب الرسمي (القبول المركزي)، ومو كاملة: الجامعات والكليات الأهلية مو ضمنها. إذا ما لقيت الاسم اكتبه بيدك.")]);
    E.load().then(function (x) { p.textContent = "المصدر: " + x.raw.source.issuer.split(" - ")[0] + "، دليل الطالب " + x.raw.year + ". القائمة مو كاملة: الأهلية وأقسام الدراسات العليا مو ضمنها، فإذا ما لقيت الاسم اكتبه بيدك. "; p.appendChild(el("a", { href: x.raw.source.url, target: "_blank", rel: "noopener noreferrer", text: "افتح الدليل" })); }).catch(function () {}); return p;
  }
  /* a major that is not in the list is remembered for next time, in the user's own settings */
  function keepMajor(name) {
    if (!name) return; E.load().then(function (x) { if (x.knows("major", name)) return; var s = D.state.setup, own = (s.eduOwn || []).filter(function (y) { return E.norm(y) !== E.norm(name); }); s.eduOwn = [name].concat(own).slice(0, 30); return D.db.saveSetup(s, false); }).catch(function () {});
  }

  /* ---------- stage details: shows what is filled, the rest stays behind one button ---------- */
  function stageCard(m, stage) {
    var det = Object.assign({}, m.details || {}), host = el("section", { class: "card stack", id: "stageInfo" }), title = { preschool: "الروضة أو الحضانة", school: "المدرسة", uni: "الدراسة الجامعية", grad: "الشهادة والتخرج", adult: "المتابعة" }[stage]; if (!title) return null;
    function show() {
      var fs = K.fieldsFor(stage, det).filter(function (f) { return det[f[0]]; });
      host.replaceChildren(el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: title }), el("button", { class: "btn quiet sm", type: "button", id: "stageEdit", text: fs.length ? "تعديل" : "＋ أضف", onclick: edit })]),
        fs.length ? el("dl", { class: "kdl" }, fs.map(function (f) { return el("div", null, [el("dt", { text: f[1] }), el("dd", { text: f[2] === "date" ? D.shortDate(det[f[0]]) + " " + det[f[0]].slice(0, 4) : K.fieldText(f, det[f[0]]) })]); })) : el("p", { class: "muted small", text: stage === "adult" ? "اكتب بس اللي متفقين عليه." : "كل الحقول اختيارية. اكتب اللي تحتاجه بس." }));
      if (stage === "adult") host.appendChild(el("p", { class: "muted small kprv" }, [D.icon("lock", 15), txt(" هنا يظهر بس اللي تكتبه إنت. التطبيق ما يوصل لحساب " + (m.relation === "daughter" ? "بنتك" : "ابنك") + " ولا لبياناته.")]));
    }
    function edit() {
      var get = {}, form = el("form", { class: "stack" }), body = el("div", { class: "stack" });
      function val(k) { return get[k] ? get[k]() : det[k] || ""; }
      function ctx() { return { gov: val("gov"), uni: val("uni"), college: val("college"), custom: D.state.setup.eduOwn || [], limit: 8 }; }
      function draw() {
        K.fieldsFor(stage, Object.assign({}, det, { level: val("level") })).forEach(function (f) {
          var k = f[0], id = "fd_" + k, cur = det[k] || "", n;
          if (f[2] === "pick") { var v = cur; n = pick(f[3], cur, function (x) { v = x; if (k === "level") { var keep = {}; Object.keys(get).forEach(function (g) { keep[g] = get[g](); }); Object.assign(det, keep); body.textContent = ""; get = {}; draw(); } }, f[1]); n.id = id; get[k] = function () { return v; }; }
          else if (f[2] === "gov") { n = sel(id, [["", "اختار المحافظة"]].concat(K.GOVS.map(function (g) { return [g, g]; })), cur); get[k] = function () { return n.value; }; }
          else if (f[2] === "uni" || f[2] === "college" || f[2] === "major") { n = eduInput(f[2], cur, ctx, function (x) { ["gov", "college"].forEach(function (p) { var g = x[p] && form.querySelector("#fd_" + p); if (g && !g.value.trim()) g.value = x[p]; }); }); get[k] = n.get; }
          else if (f[2] === "area") { n = el("textarea", { id: id, rows: "3", maxlength: "500", placeholder: f[3] }); n.value = cur; get[k] = function () { return n.value.trim(); }; }
          else { n = el("input", { id: id, type: f[2], class: f[2] === "time" ? "num" : "", maxlength: "120", value: cur, placeholder: f[2] === "text" ? f[3] : null, "aria-label": f[1] }); get[k] = function () { return String(n.value || "").trim(); }; }
          body.appendChild(field(f[1], n, f[2] === "pick" ? null : id));
        });
      }
      draw(); form.appendChild(body); if (stage === "uni" || stage === "grad") form.appendChild(eduNote());
      var save = el("button", { class: "btn primary", type: "submit", id: "stageSave", text: "حفظ" }); form.appendChild(el("div", { class: "row-btns" }, [save, el("button", { class: "btn quiet", type: "button", text: "إلغاء", onclick: function () { det = Object.assign({}, m.details || {}); show(); } })]));
      form.addEventListener("submit", function (e) {
        e.preventDefault(); var next = Object.assign({}, m.details || {}); Object.keys(get).forEach(function (k) { var v = get[k](); if (v) next[k] = v; else delete next[k]; }); save.disabled = true;
        D.db.update("family_members", m.id, { details: next }).then(function () { keepMajor(next.major); m.details = next; D.toast("انحفظ"); D.render(); }).catch(function (x) { save.disabled = false; D.msg(form, D.friendly(x, "ما انحفظ"), true); });
      });
      host.replaceChildren(el("h2", { class: "h2", text: title }), form); var f1 = form.querySelector("input,select,button"); if (f1) f1.focus({ preventScroll: true });
    }
    show(); return host;
  }

  /* ---------- picture: made small on the phone before it is saved ---------- */
  function shrink(file) {
    return new Promise(function (ok, no) {
      if (!/^image\//.test(file.type)) return no(new Error("اختار صورة.")); var url = URL.createObjectURL(file), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error("ما انفتحت الصورة. جرّب صورة ثانية.")); };
      im.onload = function () { var s = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement("canvas"), q = .82, out; c.width = c.height = 192; var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 192, 192); x.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 192, 192); URL.revokeObjectURL(url); do { out = c.toDataURL("image/jpeg", q); q -= .15; } while (out.length > 58000 && q > .2); out.length <= 60000 ? ok(out) : no(new Error("الصورة ثقيلة. جرّب غيرها.")); };
      im.src = url;
    });
  }
  function setPhoto(m, file) { return shrink(file).then(function (data) { var p = photos && photos[m.id]; return p ? D.db.update("member_photos", p.id, { data: data }) : D.db.insert("member_photos", { member_id: m.id, data: data }); }).then(function (r) { photos = photos || {}; photos[m.id] = r; }); }
  function dropPhoto(m) { var p = photos && photos[m.id]; return p ? D.db.purge("member_photos", p.id).then(function () { delete photos[m.id]; }) : Promise.resolve(); }

  /* ---------- the child's page ---------- */
  /* [note, a word of the category name] */
  var QUICK = { baby: [["حليب", "الغذائية"], ["حفاظات", "التزامات العائلة"], ["علاج", "العلاج"], ["ملابس", "الملابس"]], preschool: [["ملابس", "الملابس"], ["علاج", "العلاج"], ["ألعاب", "الترفيه"]], school: [["مصروف يومي", "التزامات العائلة"], ["كتب وقرطاسية", "الدراسة"], ["نقل", "المواصلات"], ["ملابس", "الملابس"], ["علاج", "العلاج"]], uni: [["مصروف شهري", "التزامات العائلة"], ["نقل", "المواصلات"], ["سكن", "الإيجار"], ["كتب وملازم", "الدراسة"]], grad: [["دورة", "الدراسة"], ["مصروف", "التزامات العائلة"]], self: [["كتب وملازم", "الدراسة"], ["نقل", "المواصلات"], ["أكل", "المطاعم"], ["قرطاسية", "الدراسة"]], adult: [["مساعدة", "التزامات العائلة"]] };
  function bars(series, months) {
    var max = Math.max.apply(null, series.concat([1]));
    return el("div", { class: "mbars", role: "img", "aria-label": "مصاريف آخر 6 أشهر" }, series.map(function (v, i) { return el("div", { class: "mb" + (i === series.length - 1 ? " now" : "") }, [D.mtext(function (f) { var s = f(v); return v ? (s === D.fmt(v) ? (v >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : v >= 1000 ? Math.round(v / 1000) + "K" : s) : "••") : ""; }, "span", { class: "num" }), el("i", { style: "height:" + (v ? Math.max(4, Math.round(v / max * 64)) : 2) + "px" }), el("small", { text: D.monthsAr[+months[i].slice(5) - 1] })]); }));
  }
  function compare(now, prev) { return !now && !prev ? "" : !prev ? "ما كو مصاريف مسجّلة بالشهر الماضي" : now === prev ? "مثل الشهر الماضي" : (now > prev ? "أعلى من الشهر الماضي بـ " : "أقل من الشهر الماضي بـ ") + Math.round(Math.abs(now - prev) / prev * 100) + "%"; }
  function instBox(g, name) {
    var tot = g.paid + g.left, pct = tot ? Math.round(g.paid / tot * 100) : 0;
    return el("div", { class: "inst" }, [el("div", { class: "row0" }, [el("b", { class: "grow", text: "أقساط " + g.label + (name ? " · " + name : "") }), el("span", { class: "tag " + (g.next ? "" : "ok"), text: g.next ? g.paidCount + " من " + g.count : "كلها مسددة" })]), el("div", { class: "prog", role: "progressbar", "aria-valuenow": String(pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "نسبة المسدد" }, [el("div", { style: "width:" + pct + "%" })]), D.mtext(function (f) { return "مسدد " + f(g.paid) + " · باقي " + f(g.left); }, "p", { class: "muted small" })]);
  }
  function moneyCard(m, d, mon, stage) {
    var p = mon.per[m.id], due = K.due(d, d.today, 60, m.id), g = K.instGroups(d.planned, m.id), self = m.kind === "self", q = self ? QUICK.self : QUICK[stage] || [["مصروف", "التزامات العائلة"]], of = function (t) { return self ? t : t + " - " + m.name; };
    return el("section", { class: "card stack", id: "kidMoney" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: self ? "المصروف الدراسي والأقساط" : "المصاريف" }), D.eyeBtn("sm-eye")]),
      el("div", { class: "kmoney" }, [el("div", null, [el("span", { class: "label", text: "هالشهر" }), D.mnum(p.month, "big2")]), el("div", null, [el("span", { class: "label", text: "هالسنة" }), D.mnum(p.year, "big2")]), el("div", null, [el("span", { class: "label", text: "الجاي (60 يوم)" }), D.mnum(due.total, "big2")])]),
      compare(p.month, p.prev) ? el("p", { class: "muted small", text: compare(p.month, p.prev) }) : null, p.series.some(Boolean) ? bars(p.series, mon.months) : null].concat(g.map(function (x) { return instBox(x); })).concat([
      el("div", null, [el("span", { class: "label", text: "سجّل مصروف بضغطة" }), el("div", { class: "chips" }, q.map(function (x) { return el("button", { class: "chip", type: "button", "data-q": x[0], onclick: function () { D.quick({ tab: "expense", member: m.id, note: x[0], catName: x[1] }); } }, [D.icon("plus", 14), txt(x[0])]); }))]),
      el("div", { class: "chips" }, [stage === "baby" ? null : el("button", { class: "chip", type: "button", id: "kidInst", text: "أقساط", onclick: function () { instSheet(m); } }), el("a", { class: "chip", href: "#/money/commitments/new?kind=" + (self ? "other" : "family") + (self ? "&own=1" : "") + "&kid=" + m.id + "&name=" + encodeURIComponent(stage === "school" || stage === "preschool" ? of("أجور النقل") : stage === "uni" ? of("السكن أو النقل") : of("التزام شهري")), text: /^(preschool|school|uni)$/.test(stage) ? "التزام شهري (نقل…)" : "التزام شهري" }), el("button", { class: "chip", type: "button", id: "kidNeed", text: "احتياج جاي", onclick: function () { D.plannedForm({ member: m.id, own: self, kind: stage === "school" || stage === "uni" ? "study" : "other", title: self ? "احتياج دراسي" : "احتياج لـ" + m.name, ph: "مثال: كتب، ملابس شتوية" }); } })]),
      self ? null : el("a", { class: "small", href: "#/money/expenses?kid=" + m.id, text: "كل مصاريف " + m.name })]).filter(Boolean));
  }
  function scheduleCard(m, rows, stage) {
    var mine = K.lessons(rows, m.id), uni = stage === "uni", day = sel("schDay", [["6", "السبت"], ["0", "الأحد"], ["1", "الاثنين"], ["2", "الثلاثاء"], ["3", "الأربعاء"], ["4", "الخميس"], ["5", "الجمعة"]], String(new Date(today() + "T12:00:00Z").getUTCDay() === 5 ? 0 : new Date(today() + "T12:00:00Z").getUTCDay())), t = el("input", { id: "schTitle", type: "text", maxlength: "80", placeholder: uni ? "المحاضرة" : "الدرس", "aria-label": uni ? "المحاضرة" : "الدرس" }), from = el("input", { id: "schFrom", type: "time", class: "num", "aria-label": "من الساعة" }), to = el("input", { id: "schTo", type: "time", class: "num", "aria-label": "إلى الساعة" }), box = el("div");
    if (D._schDay) day.value = D._schDay; var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!t.value.trim()) return D.msg(box, "اكتب الاسم.", true); if (from.value && to.value && to.value <= from.value) return D.msg(box, "وقت النهاية لازم يكون بعد البداية.", true); D._schDay = day.value; D._foldOpen = "schedule";
      D.db.insert("edu_schedule", { member_id: m.id, day: +day.value, start_time: from.value || null, end_time: to.value || null, title: t.value.trim() }).then(function () { D.render(); }).catch(function (x) { D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    } }, [el("div", { class: "grid2" }, [field("اليوم", day, "schDay"), field(uni ? "المحاضرة" : "الدرس", t, "schTitle")]), el("div", { class: "grid2" }, [field("من (اختياري)", from, "schFrom"), field("إلى (اختياري)", to, "schTo")]), box, el("button", { class: "btn secondary", type: "submit", id: "schAdd", text: "＋ أضف للجدول" })]);
    var byDay = [6, 0, 1, 2, 3, 4, 5].map(function (x) { return [x, mine.filter(function (r) { return +r.day === x; })]; }).filter(function (x) { return x[1].length; });
    return fold("schedule", uni ? "جدول المحاضرات" : "جدول الدروس", mine.length ? mine.length + " بالأسبوع" : "", [byDay.length ? el("div", { class: "sch" }, byDay.map(function (x) { return el("div", { class: "sch-d" }, [el("b", { text: K.DOW[x[0]] }), el("ul", null, x[1].map(function (r) { return el("li", null, [el("span", { class: "grow", text: r.title }), r.start_time ? el("bdi", { class: "num small muted", dir: "ltr", text: String(r.start_time).slice(0, 5) + (r.end_time ? "-" + String(r.end_time).slice(0, 5) : "") }) : null, el("button", { class: "icbtn", type: "button", "aria-label": "حذف " + r.title + " من " + K.DOW[x[0]], onclick: function () { D._foldOpen = "schedule"; D.db.remove("edu_schedule", r.id).then(D.render).catch(oops("ما انحذف")); } }, [D.icon("close", 14)])]); }))]); })) : el("p", { class: "muted small", text: m.kind === "self" ? "ضيف الجدول مرة وحدة، وبعدها يذكّرك شنو عندك باچر." : "ضيف الجدول مرة وحدة وشوفه كل يوم بالتقويم." }), form], D._foldOpen === "schedule");
  }
  function gradesCard(m, rows, subs) {
    var mine = rows.filter(function (g) { return g.member_id === m.id; }).sort(function (a, b) { return a.graded_on < b.graded_on ? 1 : -1; }), avg = K.average(mine), s = sel("grSubj", [["", "بدون مادة"]].concat(subs.map(function (x) { return [x.id, x.name]; })), ""), t = el("input", { id: "grTitle", type: "text", maxlength: "80", placeholder: "مثال: امتحان الشهر الأول" }), sc = el("input", { id: "grScore", type: "number", inputmode: "decimal", step: "any", min: "0" }), mx = el("input", { id: "grMax", type: "number", inputmode: "decimal", step: "any", min: "1", value: "100" }), on = el("input", { id: "grOn", type: "date", value: today(), "aria-label": "التاريخ" }), box = el("div");
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); var v = parseFloat(D.amount.digits(sc.value)), x = parseFloat(D.amount.digits(mx.value)); if (!t.value.trim() && !s.value) return D.msg(box, "اكتب الامتحان أو اختار المادة.", true); if (!(v >= 0) || !(x > 0)) return D.msg(box, "اكتب الدرجة رقم.", true); if (v > x) return D.msg(box, "الدرجة أكبر من الدرجة الكاملة.", true); if (!on.value) return D.msg(box, "اختار التاريخ.", true); D._foldOpen = "grades";
      D.db.insert("edu_grades", { member_id: m.id, subject_id: s.value || null, title: t.value.trim() || nameOf(subs, s.value), score: v, max_score: x, graded_on: on.value }).then(D.render).catch(function (er) { D.msg(box, D.friendly(er, "ما انحفظت"), true); });
    } }, [el("div", { class: "grid2" }, [field("المادة", s, "grSubj"), field("الامتحان", t, "grTitle")]), el("div", { class: "grid2" }, [field("الدرجة", sc, "grScore"), field("من", mx, "grMax")]), field("التاريخ", on, "grOn"), box, el("button", { class: "btn secondary", type: "submit", id: "grAdd", text: "＋ أضف درجة" })]);
    return fold("grades", "الدرجات والنتائج", avg === null ? "" : "المعدل " + avg + "%", [mine.length ? el("ul", { class: "rows" }, mine.slice(0, 30).map(function (g) { var sj = nameOf(subs, g.subject_id); return el("li", { class: "row" }, [el("div", { class: "grow" }, [el("div", { class: "t", text: g.title }), el("div", { class: "m", text: [sj && sj !== g.title ? sj : "", D.shortDate(g.graded_on)].filter(Boolean).join(" · ") })]), el("bdi", { class: "num", dir: "ltr", text: +g.score + " / " + +g.max_score }), el("button", { class: "icbtn", type: "button", "aria-label": "حذف درجة " + g.title, onclick: function () { D._foldOpen = "grades"; D.db.remove("edu_grades", g.id).then(function () { D.toastUndo("انحذفت الدرجة", function () { return D.db.update("edu_grades", g.id, { deleted_at: null }); }); D.render(); }).catch(oops("ما انحذفت")); } }, [D.icon("trash", 15)])]); })) : el("p", { class: "muted small", text: "سجّل الدرجات حتى تشوف المعدل." }), form], D._foldOpen === "grades");
  }
  function measuresCard(m, rows) {
    var mine = rows.filter(function (g) { return g.member_id === m.id; }).sort(function (a, b) { return a.measured_on < b.measured_on ? 1 : -1; }), last = mine[0], w = el("input", { id: "msW", type: "number", inputmode: "decimal", step: "any" }), h = el("input", { id: "msH", type: "number", inputmode: "decimal", step: "any" }), on = el("input", { id: "msOn", type: "date", value: today(), "aria-label": "التاريخ" }), box = el("div"); function t(r) { return [r.weight_kg ? +r.weight_kg + " كغم" : "", r.height_cm ? +r.height_cm + " سم" : ""].filter(Boolean).join(" · "); }
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); var a = w.value ? parseFloat(w.value) : null, b = h.value ? parseFloat(h.value) : null; if (a === null && b === null) return D.msg(box, "اكتب الوزن أو الطول.", true); if ((a !== null && !(a >= .3 && a <= 300)) || (b !== null && !(b >= 20 && b <= 250))) return D.msg(box, "تأكد من الرقم: الوزن بالكيلو والطول بالسنتمتر.", true); if (!on.value) return D.msg(box, "اختار التاريخ.", true); D._foldOpen = "measures";
      D.db.insert("member_measures", { member_id: m.id, measured_on: on.value, weight_kg: a, height_cm: b }).then(D.render).catch(function (x) { D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    } }, [el("div", { class: "grid2" }, [field("الوزن (كغم)", w, "msW"), field("الطول (سم)", h, "msH")]), field("التاريخ", on, "msOn"), box, el("button", { class: "btn secondary", type: "submit", id: "msAdd", text: "＋ سجّل" })]);
    return fold("measures", "الوزن والطول", last ? t(last) : "", [mine.length ? el("ul", { class: "rows" }, mine.slice(0, 24).map(function (r) { return el("li", { class: "row" }, [el("span", { class: "grow", text: D.shortDate(r.measured_on) + " " + r.measured_on.slice(0, 4) }), el("span", { class: "num", text: t(r) }), el("button", { class: "icbtn", type: "button", "aria-label": "حذف قياس " + D.shortDate(r.measured_on), onclick: function () { D._foldOpen = "measures"; D.db.remove("member_measures", r.id).then(D.render).catch(oops("ما انحذف")); } }, [D.icon("trash", 15)])]); })) : null, form, el("p", { class: "muted small", text: "سجل إلك بس، بدون تقييم أو نصيحة طبية. اسأل طبيبه عن أي شي." })].filter(Boolean), D._foldOpen === "measures");
  }
  function infoCard(m, all, stage, wipe) {
    var nm = el("input", { id: "mName", type: "text", maxlength: "60", value: m.name }), bd = el("input", { id: "mBirth", type: "date", past: "60", value: m.birth_date || "", "aria-label": "تاريخ الميلاد" }), ag = el("input", { id: "mAge", type: "number", inputmode: "numeric", min: "0", max: "99", value: m.age == null ? "" : String(m.age) }), agBox = field("أو العمر بالسنين، إذا التاريخ مو معروف", ag, "mAge"), rel = m.relation || "", st = sel("mStage", [["", "اختار المرحلة"]].concat(K.STAGES.map(function (x) { return [x[0], x[1]]; })), stage || ""), col = color(m, all), sym = (m.details || {}).symbol || "", it = el("textarea", { id: "mInt", rows: "2", placeholder: "اهتمامات، هوايات…" }), nt = el("textarea", { id: "mNote", rows: "2", placeholder: "ملاحظات" }); it.value = m.interests || ""; nt.value = m.note || "";
    function radios(host, items, label) { host.setAttribute("role", "radiogroup"); host.setAttribute("aria-label", label); return host; }
    var cols = radios(el("div", { class: "kcols" }), 0, "اللون"), syms = radios(el("div", { class: "kcols" }), 0, "الرمز"), pic = el("div", { class: "kpic" }), file = el("input", { type: "file", accept: "image/*", id: "mPhoto", class: "vh" });
    function paint() {
      cols.replaceChildren.apply(cols, K.COLORS.map(function (c, i) { return el("button", { class: "kc k-" + c + (col === c ? " on" : ""), type: "button", role: "radio", "aria-checked": String(col === c), "aria-label": "لون " + (i + 1), "data-color": c, onclick: function () { col = c; paint(); } }); }));
      syms.replaceChildren.apply(syms, [el("button", { class: "kc ks" + (sym ? "" : " on"), type: "button", role: "radio", "aria-checked": String(!sym), "aria-label": "أول حرف من الاسم", onclick: function () { sym = ""; paint(); }, text: String(m.name).charAt(0) })].concat(K.SYMBOLS.map(function (s, i) { return el("button", { class: "kc ks" + (sym === s ? " on" : ""), type: "button", role: "radio", "aria-checked": String(sym === s), "aria-label": "رمز " + (i + 1), "data-sym": s, onclick: function () { sym = s; paint(); } }, [D.icon(s, 18)]); })));
      pic.replaceChildren.apply(pic, [D.kidAvatar(Object.assign({}, m, { color: col, details: { symbol: sym } }), all, "lg"), el("label", { class: "btn secondary sm", for: "mPhoto", text: photos && photos[m.id] ? "غيّر الصورة" : "أضف صورة (اختياري)" }), photos && photos[m.id] ? el("button", { class: "btn quiet sm", type: "button", id: "mPhotoDel", text: "شيل الصورة", onclick: function () { dropPhoto(m).then(function () { D.toast("انشالت الصورة"); paint(); }).catch(oops("ما انشالت")); } }) : null].filter(Boolean));
    }
    agBox.hidden = !!m.birth_date; bd.addEventListener("change", function () { agBox.hidden = !!bd.value; });
    file.addEventListener("change", function () { if (!file.files[0]) return; setPhoto(m, file.files[0]).then(function () { D.toast("انحفظت الصورة"); file.value = ""; paint(); }).catch(oops("ما انحفظت الصورة")); }); paint();
    var save = el("button", { class: "btn primary", type: "submit", id: "mSave", text: "حفظ" }), form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!nm.value.trim()) return D.msg(form, "اكتب الاسم.", true); if (bd.value && bd.value > today()) return D.msg(form, "تاريخ الميلاد بعده ما صار.", true); var det = Object.assign({}, m.details || {}); if (sym) det.symbol = sym; else delete det.symbol; save.disabled = true;
      D.db.update("family_members", m.id, { name: nm.value.trim(), relation: rel || null, birth_date: bd.value || null, age: ag.value ? +ag.value : null, life_stage: st.value || null, color: col, details: det, interests: it.value.trim() || null, note: nt.value.trim() || null }).then(function () { D.toast("انحفظ"); D._foldOpen = null; D.render(); }).catch(function (x) { save.disabled = false; D.msg(form, D.friendly(x, "ما انحفظ"), true); });
    } }, [pic, file, field("الاسم", nm, "mName"), el("div", null, [el("label", { text: "صلة القرابة" }), seg([["son", "ابن"], ["daughter", "بنت"]], rel, function (v) { rel = v; }, "صلة القرابة")]), field("تاريخ الميلاد (اختياري)", bd, "mBirth"), agBox, field("المرحلة الحياتية", st, "mStage"), el("div", null, [el("label", { text: "لونه بالتقويم" }), cols]), el("div", null, [el("label", { text: "الرمز" }), syms]), field("الاهتمامات", it, "mInt"), field("ملاحظات", nt, "mNote"), save,
      el("button", { class: "btn danger", type: "button", id: "mDel", text: "حذف الملف", onclick: function () { if (W.confirm("تحذف ملف " + m.name + " مع مواعيده ومواده؟ المصاريف المسجّلة تبقى بماليتك.")) wipe(); } })]);
    return fold("kidInfo", "المعلومات الشخصية", "", [form], D._foldOpen === "kidInfo");
  }

  D.kidParts = { lines: lines, stageCard: stageCard, moneyCard: moneyCard, scheduleCard: scheduleCard, gradesCard: gradesCard, spent: spent };      // shared with app/study-ui.js

  D.kidView = function (m, d0) {
    var ym = today().slice(0, 7);
    return Promise.all([spent(ym), D.db.all("edu_schedule"), D.db.all("edu_grades"), D.db.all("member_measures")]).then(function (r) {
      var people = K.people(d0.members, "father"), d = Object.assign({}, d0, { people: people, expenses: r[0] }), t = d.today, stage = K.stageOf(m, t), subs = d.subjects.filter(function (s) { return s.member_id === m.id; }), fo = d.focus.filter(function (x) { return x.member_id === m.id; }), study = stage === "school" || stage === "uni", P = D.familyParts;
      var hint = K.stageHint(m, t), age = K.age(m.birth_date, t), near = K.upcoming(d, t, 60, m.id), past = d.events.filter(function (e) { return e.member_id === m.id && (e.done || e.event_date < t); }).sort(function (a, b) { return a.event_date < b.event_date ? 1 : -1; });
      var w = el("div", { class: "page-in kid-page", "data-stage": stage || "" });
      w.appendChild(el("header", { class: "kid-hero k-" + color(m, people) }, [D.kidAvatar(m, people, "xl"), el("div", { class: "grow" }, [el("h1", { text: m.name }), el("p", { class: "kid-sub", text: [K.RELATIONS[m.relation], age ? K.ageText(m.birth_date, t) : m.age ? K.count(+m.age, ["سنة", "سنتين", "سنوات"]) : "", stage ? K.stageLabel(stage) : ""].filter(Boolean).join(" · ") || "كمّل ملفه وقت ما تحب" }), stage === "baby" && age ? el("p", { class: "kid-sub num", id: "babyDays", text: "عمره بالأيام: " + D.fmt(age.totalDays) }) : null, K.summary(stage, m.details) ? el("p", { class: "kid-sub", text: K.summary(stage, m.details) }) : null].filter(Boolean)),
        el("button", { class: "icbtn", type: "button", id: "kidEdit", "aria-label": "تعديل المعلومات الشخصية", onclick: function () { var x = document.getElementById("kidInfo"); x.open = true; x.scrollIntoView({ behavior: D.reduceMotion() ? "auto" : "smooth" }); x.querySelector("input[type=text]").focus({ preventScroll: true }); } }, [D.icon("pencil", 18)])]));
      if (stage === "baby" && age && m.relation === "daughter") w.querySelector("#babyDays").textContent = "عمرها بالأيام: " + D.fmt(age.totalDays);
      if (!stage) w.appendChild(el("section", { class: "card stack", id: "stagePick" }, [el("h2", { class: "h2", text: "بأي مرحلة هسه؟" }), el("p", { class: "muted small", text: "على أساسها نعرض اللي تحتاجه بس. تكدر تغيّرها بأي وقت." }), el("div", { class: "chips" }, K.STAGES.map(function (s) { return el("button", { class: "chip", type: "button", "data-stage": s[0], onclick: function () { D.db.update("family_members", m.id, { life_stage: s[0] }).then(D.render).catch(oops()); } }, [D.icon(s[2], 16), txt(s[1])]); }))]));
      if (hint) w.appendChild(el("div", { class: "card khint", id: "stageHint" }, [el("span", { class: "grow", text: "كبر" + (m.relation === "daughter" ? "ت" : "") + " " + m.name + "! ننقل الملف إلى «" + K.stageLabel(hint) + "»؟" }), el("button", { class: "btn primary sm", type: "button", text: "انقله", onclick: function () { D.db.update("family_members", m.id, { life_stage: hint }).then(D.render).catch(oops()); } })]));
      w.appendChild(el("section", { class: "card stack", id: "kidNear" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "القريب" }), el("button", { class: "btn secondary sm", type: "button", id: "kidEvent", onclick: function () { D.kidEventSheet({ d: d, member: m.id }); } }, [D.icon("plus", 16), txt(" موعد")])]),
        near.length ? lines(near.slice(0, 6), d, { noName: true }) : el("p", { class: "muted small", text: stage === "baby" ? "ضيف مواعيد المراجعات واللقاحات اللي حددها الطبيب." : "ما كو شي خلال شهرين." }), el("a", { class: "small", href: "#/family/calendar?k=" + m.id, text: "التقويم كامل" }),
        past.length ? el("details", { class: "plain" }, [el("summary", { text: "المواعيد السابقة (" + past.length + ")" }), lines(past.slice(0, 40).map(function (e) { return { date: e.event_date, time: e.event_time ? String(e.event_time).slice(0, 5) : "", member_id: m.id, type: e.kind, icon: (K.KINDS[e.kind] || K.KINDS.other)[1], title: e.title, src: "event", row: e, done: !!e.done }; }), d, { noName: true })]) : null].filter(Boolean)));
      var sc = stageCard(m, stage); if (sc) w.appendChild(sc);
      w.appendChild(moneyCard(m, d, K.money(d, ym), stage));
      if (study || K.lessons(r[1], m.id).length) w.appendChild(scheduleCard(m, r[1], stage));
      if (study || subs.length) w.appendChild(P.subjects(m, subs));
      if (study || r[2].some(function (g) { return g.member_id === m.id; })) w.appendChild(gradesCard(m, r[2], subs));
      if (study || fo.length) w.appendChild(P.focus(m, subs, fo, t));
      if (stage === "baby" || stage === "preschool" || r[3].some(function (g) { return g.member_id === m.id; })) w.appendChild(measuresCard(m, r[3]));
      w.appendChild(infoCard(m, people, stage, function () {
        function own(t2, rows) { return rows.filter(function (x) { return x.member_id === m.id; }).map(function (x) { return D.db.remove(t2, x.id); }); }
        Promise.all(own("member_subjects", d.subjects).concat(own("member_focus", d.focus), own("member_events", d.events), own("edu_schedule", r[1]), own("edu_grades", r[2]), own("member_measures", r[3]), [dropPhoto(m)])).then(function () { return D.db.remove("family_members", m.id); }).then(function () { D.toast("انحذف"); D.go("/family"); }).catch(oops("ما انحذف"));
      }));
      D._foldOpen = null; return w;
    });
  };

  /* ---------- family page: who, what is near, and this month's total ---------- */
  D.kidsSection = function (d0) {
    return spent(d0.today.slice(0, 7)).then(function (ex) {
      var people = K.people(d0.members, "father"), d = Object.assign({}, d0, { members: people, people: people, expenses: ex }), t = d.today, near = K.upcoming(d, t, 21), mon = K.money(d, t.slice(0, 7)), out = [];
      if (people.length) out.push(el("section", { class: "card stack", id: "famNear" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "مواعيد الأولاد" }), el("a", { class: "btn quiet sm", href: "#/family/calendar", id: "famCal" }, [D.icon("calendar", 16), txt(" التقويم")])]), near.length ? lines(near.slice(0, 4), d) : el("p", { class: "muted small", text: "ما كو شي خلال 3 أسابيع." }), near.length > 4 ? el("a", { class: "small", href: "#/family/calendar", text: "+" + (near.length - 4) + " غيرها" }) : null].filter(Boolean)));
      var list = el("ul", { class: "kids" }, people.map(function (m) {
        var s = K.stageOf(m, t), nx = K.upcoming(d, t, 21, m.id)[0], weak = H.weakOf(d.subjects.filter(function (x) { return x.member_id === m.id; }));
        return el("li", null, [el("a", { class: "kid-r kid-c k-" + color(m, people), href: "#/family/member/" + m.id }, [D.kidAvatar(m, people), el("div", { class: "grow" }, [el("div", { class: "t", text: m.name }), el("div", { class: "muted small", text: [m.birth_date ? K.ageText(m.birth_date, t) : m.age ? K.count(+m.age, ["سنة", "سنتين", "سنوات"]) : "", K.stageLabel(s)].filter(Boolean).join(" · ") || "افتح الملف وكمّله" }), nx ? el("div", { class: "kid-nx small", text: K.when(nx.date, t) + ": " + nx.title }) : null, weak.length ? el("span", { class: "tag bad", text: "للمتابعة: " + weak.slice(0, 2).map(function (x) { return x.name; }).join("، ") }) : null]), D.icon("chev", 18)])]);
      }));
      out.push(el("section", { class: "card stack" }, [el("h2", { class: "h2", text: "الأولاد" }), people.length ? list : el("p", { class: "muted", text: "ضيف ابنك أو بنتك حتى نرتّب مواعيدهم ودراستهم ومصاريفهم بمكان واحد." }), addForm(people)]));
      if (people.length) out.push(el("a", { class: "card kmon", href: "#/family/money", id: "famMoney" }, [el("span", { class: "cbadge k-butter" }, [D.icon("wallet", 18)]), el("span", { class: "grow" }, [el("b", { text: "مصاريف الأولاد هالشهر" }), el("span", { class: "muted small", text: compare(mon.month, mon.prev) || "اربط أي مصروف بابنك أو بنتك" })]), D.mnum(mon.month, "amt"), D.icon("chev", 18)]));
      return out;
    });
  };
  function addForm(people) {
    var nm = el("input", { id: "kidName", type: "text", maxlength: "60", placeholder: "مثال: محمد", autocomplete: "off" }), bd = el("input", { id: "kidBirth", type: "date", past: "60", "aria-label": "تاريخ الميلاد" }), st = sel("kidStage", [["", "نختارها من العمر"]].concat(K.STAGES.map(function (x) { return [x[0], x[1]]; })), ""), rel = "", box = el("div"), mine = false;
    st.addEventListener("change", function () { mine = !!st.value; }); bd.addEventListener("change", function () { if (!mine) st.value = K.suggestStage(bd.value, today()) || ""; });
    var b = el("button", { class: "btn primary", type: "submit", id: "kidAddBtn", text: "أضف" }), form = el("form", { class: "stack kid-add", onsubmit: function (e) {
      e.preventDefault(); if (!nm.value.trim()) { nm.focus(); return D.msg(box, "اكتب الاسم.", true); } if (bd.value && bd.value > today()) return D.msg(box, "تاريخ الميلاد بعده ما صار.", true); b.disabled = true;
      D.db.insert("family_members", { name: nm.value.trim(), kind: "child", relation: rel || null, birth_date: bd.value || null, life_stage: st.value || null, color: K.nextColor(people) }).then(function (m) { D.toast("انضاف " + m.name); D.go("/family/member/" + m.id); }).catch(function (x) { b.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    } }, [field("الاسم", nm, "kidName"), el("div", null, [el("label", { text: "صلة القرابة" }), seg([["son", "ابن"], ["daughter", "بنت"]], "", function (v) { rel = v; }, "صلة القرابة")]), field("تاريخ الميلاد (اختياري)", bd, "kidBirth"), field("المرحلة الحياتية", st, "kidStage"), box, b, D.familyParts.privacy()]);
    if (!people.length) return form;
    return el("details", { class: "plain", id: "kidAddMore" }, [el("summary", { text: "＋ أضف ابن أو بنت" }), form]);
  }
  D.kidsNotReady = function () { return el("p", { class: "muted small card", id: "famNotReady", text: "ملفات الأبناء الجديدة والتقويم العائلي يشتغلون بعد تحديث قاعدة البيانات." }); };

  /* ---------- family calendar: day, week, month; one child or all ---------- */
  D.familyCalendarView = function (p, q) {
    var r0 = role(); if (!parent()) return D.familyView();
    return Promise.all([D.familyLoad(), D.kidsExtra()]).then(function (r) {
      if (!r[1].ready) return el("div", { class: "page-in" }, [el("h1", { text: "تقويم العائلة" }), D.kidsNotReady()]);
      return D.db.all("edu_schedule").then(function (sch) {
        var d = Object.assign({}, r[0], r[1]), t = d.today, c = D._famCal && D._famCal.t === t ? D._famCal : {}, v = { day: 1, week: 1, month: 1 }[q.v] ? q.v : c.v || "month", at = /^\d{4}-\d\d-\d\d$/.test(q.d || "") ? q.d : c.at || t, kid = "k" in q ? q.k : c.kid || "";
        d.people = K.people(d.members, r0); d.members = d.people; if (!d.people.some(function (m) { return m.id === kid; })) kid = "";
        var w = el("div", { class: "page-in famcal" }), body = el("div"), tabs = el("div", { class: "fc-tabs" }), chips = el("div", { class: "chips scroll-x", role: "radiogroup", "aria-label": "لمنو؟" });
        w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "تقويم العائلة" }), d.people.length ? el("button", { class: "btn primary sm", type: "button", id: "calAdd", onclick: function () { D.kidEventSheet({ d: d, member: kid || undefined, date: at < t && v !== "day" ? "" : at }); } }, [D.icon("plus", 16), txt(" موعد")]) : null].filter(Boolean)));
        if (!d.people.length) { w.appendChild(el("div", { class: "empty" }, [el("p", { text: "ضيف ابنك أو بنتك أول، وبعدها تطلع مواعيدهم هنا." }), el("a", { class: "btn primary sm", href: "#/family", text: "عائلتي" })])); return w; }
        function drawTabs() { tabs.replaceChildren(seg([["day", "اليوم"], ["week", "الأسبوع"], ["month", "الشهر"]], v, function (x) { v = x; paint(); }, "طريقة العرض")); }
        drawTabs(); w.appendChild(tabs); if (d.people.length > 1) w.appendChild(chips); w.appendChild(body);
        function items(a, b) { return K.calendar(d, a, b, kid || undefined); }
        function head(text, back, next) { return el("div", { class: "cal-head" }, [el("button", { class: "back", type: "button", "aria-label": "السابق", onclick: back }, [D.icon("next", 20)]), el("h2", { class: "h2", text: text, "aria-live": "polite" }), el("button", { class: "back", type: "button", "aria-label": "التالي", onclick: next }, [D.icon("chev", 20)]), el("button", { class: "btn secondary sm", type: "button", id: "calToday", text: "اليوم", onclick: function () { at = t; paint(); } })]); }
        function dayList(day) {
          var l = items(day, day), dw = new Date(day + "T12:00:00Z").getUTCDay(), les = d.people.filter(function (m) { return !kid || m.id === kid; }).map(function (m) { return [m, K.lessons(sch, m.id, dw)]; }).filter(function (x) { return x[1].length; });
          return el("section", { class: "card stack", id: "calDay" }, [el("h3", { class: "h2", text: D.dayTitle(day) + (day === t ? " (اليوم)" : "") }), l.length ? lines(l, d, { when: false }) : el("p", { class: "muted small", text: "ما كو مواعيد بهذا اليوم." })].concat(les.map(function (x) { return el("div", { class: "les" }, [D.kidDot(x[0], d.people, true), el("span", { class: "muted small", text: x[1].map(function (y) { return (y.start_time ? String(y.start_time).slice(0, 5) + " " : "") + y.title; }).join("، ") })]); })));
        }
        function paint() {
          D._famCal = { v: v, at: at, kid: kid, t: t };
          chips.replaceChildren.apply(chips, [{ id: "", name: "الكل" }].concat(d.people).map(function (m) { var on = kid === m.id; return el("button", { class: "chip" + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on), "data-kid": m.id || "all", onclick: function () { kid = m.id; paint(); } }, [m.id ? D.kidAvatar(m, d.people, "xs") : null, txt(m.name)]); }));
          if (v === "day") return body.replaceChildren(head(at === t ? "اليوم" : K.when(at, t), function () { at = K.addD(at, -1); paint(); }, function () { at = K.addD(at, 1); paint(); }), dayList(at));
          if (v === "week") {
            var s = H.weekStart(at), e = K.addD(s, 6), all = items(s, e), rows = []; for (var i = 0; i < 7; i++) { (function (y) { var l = all.filter(function (x) { return x.date === y; }); if (y < t && e >= t && !l.length) return; /* this week starts from today; empty days that passed say nothing */ rows.push(el("li", { class: "wk-d" + (y === t ? " today" : y < t ? " past" : "") + (l.length ? "" : " none") }, [el("button", { class: "wk-h", type: "button", onclick: function () { at = y; v = "day"; drawTabs(); paint(); W.scrollTo(0, 0); tabs.querySelector(".on").focus({ preventScroll: true }); } }, [el("b", { text: K.DOW[new Date(y + "T12:00:00Z").getUTCDay()] }), el("span", { class: "num", text: D.shortDate(y) + (l.length ? "" : " · فارغ") })]), l.length ? lines(l, d, { when: false }) : null])); })(K.addD(s, i)); }
            return body.replaceChildren(head(t >= s && t <= e ? "هالأسبوع" : "أسبوع " + D.shortDate(s), function () { at = K.addD(at, -7); paint(); }, function () { at = K.addD(at, 7); paint(); }), el("ul", { class: "wk-l" }, rows));
          }
          var ym = at.slice(0, 7), n = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate(), by = {}, grid = el("div", { class: "cal-grid", role: "grid", "aria-label": D.monthsAr[+ym.slice(5) - 1] + " " + ym.slice(0, 4) });
          items(ym + "-01", ym + "-" + n).forEach(function (x) { (by[x.date] = by[x.date] || []).push(x); });
          ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"].forEach(function (x) { grid.appendChild(el("div", { class: "cal-dow", role: "columnheader", text: x })); });
          for (var b = 0; b < (new Date(ym + "-01T12:00:00Z").getUTCDay() + 1) % 7; b++) grid.appendChild(el("div", { class: "cal-pad", "aria-hidden": "true" }));
          for (var k = 1; k <= n; k++) (function (y, l) {
            var cs = []; l.forEach(function (x) { var cc = color(d.people.filter(function (m) { return m.id === x.member_id; })[0], d.people); if (cs.indexOf(cc) < 0) cs.push(cc); });
            var bt = el("button", { class: "cal-day" + (y === t ? " today" : "") + (y === at ? " sel" : ""), type: "button", role: "gridcell", "data-ymd": y, "aria-selected": String(y === at), "aria-label": D.dayTitle(y) + (l.length ? "، " + l.map(function (x) { return x.title + (x.type === "birthday" ? "" : " " + nameOf(d.people, x.member_id)); }).join("، ") : "، بدون مواعيد"), onclick: function () { at = y; paint(); var f = body.querySelector('[data-ymd="' + y + '"]'); if (f) f.focus({ preventScroll: true }); } }, [el("span", { class: "dn num", text: String(k) }), cs.length ? el("span", { class: "dots", "aria-hidden": "true" }, cs.slice(0, 4).map(function (x) { return el("i", { class: "k-" + x }); })) : null]); grid.appendChild(bt);
          })(ym + "-" + (k < 10 ? "0" + k : k), by[ym + "-" + (k < 10 ? "0" + k : k)] || []);
          function mv(x) { var m2 = K.shiftM(ym, x), last = new Date(Date.UTC(+m2.slice(0, 4), +m2.slice(5), 0)).getUTCDate(), dd = Math.min(+at.slice(8), last); at = m2 + "-" + (dd < 10 ? "0" + dd : dd); paint(); }
          body.replaceChildren(el("section", { class: "cal" }, [head(D.monthsAr[+ym.slice(5) - 1] + " " + ym.slice(0, 4), function () { mv(-1); }, function () { mv(1); }), grid]), dayList(at));
        }
        paint(); return w;
      });
    });
  };

  /* ---------- family money: the same records as «ماليتي», seen by child ---------- */
  D.familyMoneyView = function (p, q) {
    if (!parent()) return D.familyView();
    var ym = /^\d{4}-\d\d$/.test(q.m || "") ? q.m : today().slice(0, 7);
    return Promise.all([D.familyLoad(), D.kidsExtra(), spent(ym)]).then(function (r) {
      var w = el("div", { class: "page-in" }, [el("div", { class: "sec-h" }, [el("h1", { text: "مصاريف الأولاد" }), D.eyeBtn("sm-eye")])]), d = Object.assign({}, r[0], r[1], { expenses: r[2] }), t = d.today; if (!d.ready) { w.appendChild(D.kidsNotReady()); return w; }
      d.people = K.people(d.members, "father"); d.members = d.people; var mon = K.money(d, ym), due = K.due(d, t, 90), ins = K.instGroups(d.planned).filter(function (g) { return d.people.some(function (m) { return m.id === g.member_id; }); }), max = Math.max.apply(null, mon.list.map(function (x) { return x.month; }).concat([1]));
      w.appendChild(el("p", { class: "muted small", text: "نفس عمليات «ماليتي» وما تنحسب مرتين. القسط الجاي ما يدخل بالمصاريف إلا بعد ما تأكّد دفعه." }));
      w.appendChild(el("div", { class: "cal-head" }, [el("button", { class: "back", type: "button", "aria-label": "الشهر السابق", onclick: function () { D.go("/family/money?m=" + K.shiftM(ym, -1)); } }, [D.icon("next", 20)]), el("h2", { class: "h2", text: D.monthsAr[+ym.slice(5) - 1] + " " + ym.slice(0, 4) }), el("button", { class: "back", type: "button", "aria-label": "الشهر التالي", onclick: function () { D.go("/family/money?m=" + K.shiftM(ym, 1)); } }, [D.icon("chev", 20)])]));
      w.appendChild(el("section", { class: "card stack", id: "fmTotal" }, [el("div", { class: "kmoney" }, [el("div", null, [el("span", { class: "label", text: "مجموع الشهر" }), D.mnum(mon.month, "big2")]), el("div", null, [el("span", { class: "label", text: "سنة " + ym.slice(0, 4) }), D.mnum(mon.year, "big2")]), el("div", null, [el("span", { class: "label", text: "الجاي (90 يوم)" }), D.mnum(due.total, "big2")])]), compare(mon.month, mon.prev) ? el("p", { class: "muted small", text: compare(mon.month, mon.prev) }) : null, mon.series.some(Boolean) ? bars(mon.series, mon.months) : null].filter(Boolean)));
      if (d.people.length) w.appendChild(el("section", { class: "card stack", id: "fmKids" }, [el("h2", { class: "h2", text: "كل واحد منهم" }), el("ul", { class: "kids" }, d.people.map(function (m) { var x = mon.per[m.id]; return el("li", null, [el("a", { class: "kid-c k-" + color(m, d.people), href: "#/family/member/" + m.id }, [D.kidAvatar(m, d.people), el("div", { class: "grow" }, [el("div", { class: "row0" }, [el("span", { class: "t grow", text: m.name }), D.mnum(x.month, "amt")]), el("div", { class: "kbar" }, [el("i", { style: "width:" + Math.round(x.month / max * 100) + "%" })]), D.mtext(function (f) { return "هالسنة " + f(x.year); }, "div", { class: "muted small" })])])]); }))]));
      else w.appendChild(el("div", { class: "empty" }, [el("p", { text: "ضيف ابنك أو بنتك أول." }), el("a", { class: "btn primary sm", href: "#/family", text: "عائلتي" })]));
      if (ins.length) w.appendChild(el("section", { class: "card stack", id: "fmInst" }, [el("h2", { class: "h2", text: "الأقساط" })].concat(ins.map(function (g) { return instBox(g, nameOf(d.people, g.member_id)); }))));
      if (due.items.length) w.appendChild(el("section", { class: "card stack", id: "fmDue" }, [el("h2", { class: "h2", text: "التزامات قادمة" }), lines(due.items, d)]));
      return w;
    });
  };
})(window);
