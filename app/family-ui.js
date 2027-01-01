/* DAFTER "عائلتي": role → kids / own study → household responsibilities → weekly (Thursday) review. Additive; nothing is created unless the user does it. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, H = D.house;
  function fam() { return (D.state && D.state.setup && D.state.setup.family) || {}; }
  function saveFam(patch) { D.state.setup.family = Object.assign({}, fam(), patch); return D.db.saveSetup(D.state.setup, false); }
  function field(label, node, id) { return el("div", null, [el("label", { for: id || null, text: label }), node]); }
  function opt(v, t, sel) { var o = el("option", { value: v, text: t }); if (sel) o.selected = true; return o; }
  function select(id, items, cur) { var s = el("select", { id: id }); items.forEach(function (x) { s.appendChild(opt(x[0], x[1], x[0] === cur)); }); return s; }
  function load() {
    return Promise.all([D.db.all("family_members"), D.db.all("member_subjects"), D.db.all("member_focus"), D.db.all("household_tasks"), D.db.all("household_logs")]).then(function (r) {
      return { members: r[0], subjects: r[1], focus: r[2], tasks: r[3], logs: r[4], today: D.now().ymd };
    });
  }
  function isParent(r) { return r === "father" || r === "mother"; }
  function privacyNote() { return el("p", { class: "muted small", text: "اكتب الاسم الأول أو الكنية بس (محمد، أبو علي…). معلوماتك تبقى بحسابك وما تنشارك مع أي شخص." }); }
  function levelTag(l) { return el("span", { class: "tag " + (l === "weak" ? "bad" : l === "strong" ? "ok" : ""), text: H.LEVELS[l] }); }
  function backLink(href, text) { return el("a", { class: "btn quiet sm", href: href, text: text }); }

  /* ---------- role picker ---------- */
  function rolePicker() {
    var w = el("div", { class: "page-in" }, [el("h1", { text: "عائلتي" }), el("p", { class: "muted", text: "شنو دورك ببيتكم؟ على أساسه نرتب لك الباقي." })]);
    var chips = el("div", { class: "chips role-chips" });
    Object.keys(H.ROLES).forEach(function (k) {
      chips.appendChild(el("button", { type: "button", class: "chip", "data-role": k, text: H.ROLES[k], onclick: function () { saveFam({ role: k, dismissed: false }).then(function () { D.render(); }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظ")); }); } }));
    });
    w.appendChild(el("section", { class: "card stack" }, [chips, privacyNote()]));
    return w;
  }

  /* ---------- weekly review banner ---------- */
  function reviewBanner(d, f) {
    var now = D.now(), wk = H.reviewWeek(now.ymd);
    if (!H.reviewOpen(now.ymd, now.hour) || f.reviewed === wk) return null;
    return el("a", { class: "card review-ban", href: "#/family/review", id: "famReview" }, [el("strong", { text: "كيف راح الأسبوع؟" }), el("span", { class: "muted", text: " دقيقتين نراجع الأولاد وشغل البيت" })]);
  }

  /* ---------- household list (shared by dashboard + tasks page) ---------- */
  function markDone(t, today) {
    var prev = t.last_done_on || null;
    return D.db.insert("household_logs", { task_id: t.id, done_on: today }).then(function (lg) {
      return D.db.update("household_tasks", t.id, { last_done_on: today }).then(function () {
        D.toastUndo("تمّ: " + t.title, function () { return Promise.all([D.db.remove("household_logs", lg.id), D.db.update("household_tasks", t.id, { last_done_on: prev })]); });
        D.render();
      });
    }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظ")); });
  }
  var STL = { overdue: ["متأخر", "bad"], today: ["اليوم", "warn"], soon: ["قريب", ""], later: ["", ""], paused: ["موقوف", ""] };
  function taskRow(it, today, withEdit) {
    var t = it.t, s = it.s, st = STL[s.kind];
    var sub = s.kind === "paused" ? H.every(t.every_days) : (s.kind === "overdue" ? "متأخر " + (-s.days) + " يوم" : s.kind === "today" ? "مستحق اليوم" : "بعد " + s.days + " يوم") + " · " + H.every(t.every_days);
    var li = el("li", { class: "row task-r", "data-task": t.id }, [
      el("button", { type: "button", class: "chk", "aria-label": "تمّ: " + t.title, disabled: s.kind === "paused", onclick: function (e) { e.currentTarget.disabled = true; markDone(t, today); } }, [D.icon("check", 18)]),
      el("div", { class: "grow" }, [el("div", { class: "t", text: t.title }), el("div", { class: "muted small", text: sub })])]);
    if (st[0]) li.appendChild(el("span", { class: "tag " + st[1], text: st[0] }));
    if (withEdit) li.appendChild(el("button", { type: "button", class: "btn quiet sm", text: "تعديل", onclick: function () { editTask(li, t); } }));
    return li;
  }
  function editTask(li, t) {
    if (li.nextSibling && li.nextSibling.classList && li.nextSibling.classList.contains("task-edit")) { li.nextSibling.remove(); return; }
    var nm = el("input", { type: "text", value: t.title, id: "te_" + t.id }), ev = select("tev_" + t.id, EVERY, String(t.every_days)), act = el("input", { type: "checkbox", id: "ta_" + t.id }); act.checked = t.is_active !== false;
    var f = el("li", { class: "task-edit stack" }, [field("اسم المهمة", nm, "te_" + t.id), field("كل شكد؟", ev, "tev_" + t.id),
      el("label", { class: "chk-l" }, [act, document.createTextNode(" فعّالة")]),
      el("div", { class: "row-btns" }, [
        el("button", { type: "button", class: "btn primary sm", text: "حفظ", onclick: function () { if (!nm.value.trim()) return D.toast("اكتب اسم المهمة"); D.db.update("household_tasks", t.id, { title: nm.value.trim(), every_days: +ev.value, is_active: act.checked }).then(function () { D.toast("انحفظ"); D.render(); }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظ")); }); } }),
        el("button", { type: "button", class: "btn danger sm", text: "حذف", onclick: function () { if (!W.confirm("تحذف هذي المهمة؟")) return; D.db.remove("household_tasks", t.id).then(function () { D.toast("انحذفت"); D.render(); }); } })])]);
    li.parentNode.insertBefore(f, li.nextSibling);
  }
  var EVERY = [["1", "يومياً"], ["3", "كل 3 أيام"], ["7", "كل أسبوع"], ["14", "كل أسبوعين"], ["30", "كل شهر"], ["90", "كل 3 شهور"], ["180", "كل 6 شهور"], ["365", "كل سنة"]];

  /* ---------- dashboard ---------- */
  D.familyView = function () {
    var f = fam(); if (!f.role) return Promise.resolve(rolePicker());
    var parent = isParent(f.role);
    return Promise.all([load(), parent ? D.kidsExtra() : null]).then(function (r) {
      var d = r[0]; if (!parent || !r[1].ready) return [d, null, parent];
      d = Object.assign({}, d, r[1]); return D.kidsSection(d).then(function (x) { return [d, x]; });
    }).then(function (r) {
      var d = r[0], w = el("div", { class: "page-in" }), kids = d.members.filter(function (m) { return m.kind === "child"; }), me = d.members.filter(function (m) { return m.kind === "self"; })[0];
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "عائلتي" }), el("span", { class: "tag", text: H.ROLES[f.role] }), el("button", { type: "button", class: "btn quiet sm", id: "famRole", text: "غيّر", onclick: function () { saveFam({ role: null }).then(function () { D.render(); }); } })]));
      var rb = reviewBanner(d, f); if (rb) w.appendChild(rb);
      var exams = r[1] ? [] : H.examsSoon(d.subjects, d.today, 21);          // the new calendar card already lists them
      if (exams.length) {
        var nameOf = {}; d.members.forEach(function (m) { nameOf[m.id] = m.name; });
        w.appendChild(el("section", { class: "card" }, [el("h2", { class: "h2", text: "امتحانات قريبة" }), el("ul", { class: "rows" }, exams.slice(0, 5).map(function (x) {
          return el("li", { class: "row" }, [el("span", { class: "grow", text: (nameOf[x.s.member_id] || "") + " · " + x.s.name }), el("span", { class: "tag " + (x.days <= 3 ? "bad" : "warn"), text: x.days === 0 ? "اليوم" : x.days === 1 ? "باجر" : "بعد " + x.days + " يوم" })]);
        }))]));
      }
      if (r[1]) r[1].forEach(function (x) { w.appendChild(x); });
      else if (isParent(f.role)) {
        w.appendChild(D.kidsNotReady());
        var add = addKidForm();
        var list = el("ul", { class: "rows" });
        kids.forEach(function (k) {
          var subs = d.subjects.filter(function (s) { return s.member_id === k.id; }), weak = H.weakOf(subs);
          list.appendChild(el("li", { class: "row" }, [el("a", { class: "wk-a kid-r", href: "#/family/member/" + k.id }, [el("div", { class: "grow" }, [el("div", { class: "t", text: k.name }), el("div", { class: "muted small", text: [k.stage, k.age ? k.age + " سنة" : ""].filter(Boolean).join(" · ") || "افتح الملف وأضف المواد" })]),
            weak.length ? el("span", { class: "tag bad", text: "ضعيف: " + weak.slice(0, 2).map(function (s) { return s.name; }).join("، ") }) : el("span")])]));
        });
        w.appendChild(el("section", { class: "card" }, [el("h2", { class: "h2", text: "الأولاد" }), kids.length ? list : el("p", { class: "muted", text: "ما ضفت أحد بعد. إذا عندك أولاد ضيفهم حتى نتابع دراستهم." }), add]));
      } else w.appendChild(selfSection(f, me, d));
      w.appendChild(householdCard(d, true));
      w.appendChild(el("p", null, [backLink("#/family/review", "مراجعة الأسبوع")]));
      return w;
    });
  };
  function addKidForm() {
    var nm = el("input", { id: "kidName", type: "text", placeholder: "مثال: محمد", autocomplete: "off" }), st = select("kidStage", [["", "المرحلة (اختياري)"]].concat(H.STAGES.map(function (x) { return [x, x]; })), ""), ag = el("input", { id: "kidAge", type: "number", inputmode: "numeric", min: "0", max: "30", placeholder: "العمر (اختياري)" });
    var form = el("form", { class: "stack kid-add", onsubmit: function (e) {
      e.preventDefault(); if (!nm.value.trim()) return D.msg(form, "اكتب اسم الولد.", true);
      var b = form.querySelector("button[type=submit]"); b.disabled = true;
      D.db.insert("family_members", { name: nm.value.trim(), kind: "child", stage: st.value || null, age: ag.value ? +ag.value : null }).then(function (m) { D.toast("انضاف " + m.name); D.go("/family/member/" + m.id); }).catch(function (x) { b.disabled = false; D.msg(form, D.friendly(x, "ما انحفظ"), true); });
    } }, [field("اسم الولد أو بنته", nm, "kidName"), el("div", { class: "grid2" }, [st, ag]), el("button", { class: "btn secondary", type: "submit", id: "kidAddBtn", text: "＋ أضف" }), privacyNote()]);
    return form;
  }
  function selfSection(f, me, d) {
    var box = el("section", { class: "card stack" }, [el("h2", { class: "h2", text: "وضعي" })]);
    var chips = el("div", { class: "chips" });
    Object.keys(H.STATUSES).forEach(function (k) { chips.appendChild(el("button", { type: "button", class: "chip" + (f.status === k ? " on" : ""), "data-status": k, text: H.STATUSES[k], onclick: function () { saveFam({ status: k }).then(function () { D.render(); }); } })); });
    box.appendChild(chips);
    if (f.status === "school" || f.status === "uni") {
      if (me) box.appendChild(el("a", { class: "btn secondary", href: "#/family/member/" + me.id, id: "famSelf", text: "موادي ودراستي" }));
      else box.appendChild(el("button", { class: "btn primary", type: "button", id: "famSelfNew", text: "ابدأ ملف دراستي", onclick: function () { D.db.insert("family_members", { name: "أنا", kind: "self", stage: f.status === "uni" ? "جامعة" : null }).then(function (m) { D.go("/family/member/" + m.id); }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظ")); }); } }));
    } else if (f.status === "work") box.appendChild(el("p", { class: "muted" }, [document.createTextNode("دخلك من الشغل تسجله من "), el("a", { href: "#/money", text: "ماليتي" }), document.createTextNode(".")]));
    else if (f.status === "none") box.appendChild(el("p", { class: "muted", text: "تمام. تحت مهامك البيتية بس." }));
    else box.appendChild(el("p", { class: "muted", text: "اختار وضعك حتى نظهر لك اللي يخصك." }));
    return box;
  }
  function householdCard(d, compact) {
    var items = H.sort(d.tasks, d.today), shown = compact ? items.filter(function (i) { return i.s.kind !== "later" && i.s.kind !== "paused"; }).slice(0, 5) : items;
    var card = el("section", { class: "card", id: "famTasks" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "مسؤوليات البيت" }), el("a", { class: "btn quiet sm", href: "#/family/tasks", text: compact ? "كل المهام" : "" })])]);
    if (!d.tasks.length) card.appendChild(el("div", { class: "empty" }, [el("p", { text: "ما ضفت مهام بعد: ماي، كهرباء، علاج، قفل الأبواب… اختار من قائمة جاهزة أو اكتب مهمتك." }), el("a", { class: "btn primary", href: "#/family/tasks/pick", id: "famPickGo", text: "اختر من القائمة" })]));
    else if (!shown.length) card.appendChild(el("p", { class: "muted", text: "ما في شي مستحق هسه" }));
    else card.appendChild(el("ul", { class: "rows" }, shown.map(function (i) { return taskRow(i, d.today, false); })));
    return card;
  }

  /* ---------- household page ---------- */
  D.familyTasksView = function () {
    return load().then(function (d) {
      var w = el("div", { class: "page-in" }, [backLink("#/family", "عائلتي"), el("div", { class: "sec-h" }, [el("h1", { text: "مسؤوليات البيت" }), el("a", { class: "btn primary sm", href: "#/family/tasks/pick", id: "famPick", text: "اختر من القائمة" })])]);
      var items = H.sort(d.tasks, d.today);
      w.appendChild(items.length ? el("ul", { class: "rows card", id: "taskList" }, items.map(function (i) { return taskRow(i, d.today, true); })) : el("div", { class: "empty" }, [el("p", { text: "ما عندك مهام بعد." })]));
      var ti = el("input", { id: "ctTitle", type: "text", placeholder: "مثال: ملي خزان الماء" }), ev = select("ctEvery", EVERY, "7");
      var form = el("form", { class: "card stack", onsubmit: function (e) {
        e.preventDefault(); if (!ti.value.trim()) return D.msg(form, "اكتب اسم المهمة.", true);
        var b = form.querySelector("button[type=submit]"); b.disabled = true;
        D.db.insert("household_tasks", { title: ti.value.trim(), every_days: +ev.value, section: "مهامي" }).then(function () { D.toast("انضافت المهمة"); D.render(); }).catch(function (x) { b.disabled = false; D.msg(form, D.friendly(x, "ما انحفظت"), true); });
      } }, [el("h2", { class: "h2", text: "مهمة جديدة" }), field("اسم المهمة", ti, "ctTitle"), field("كل شكد تتكرر؟", ev, "ctEvery"), el("button", { class: "btn secondary", type: "submit", id: "ctAdd", text: "＋ أضف مهمة" })]);
      w.appendChild(form); return w;
    });
  };
  D.familyPickView = function () {
    return D.db.all("household_tasks").then(function (tasks) {
      var have = {}; tasks.forEach(function (t) { if (t.template_key) have[t.template_key] = 1; });
      var w = el("div", { class: "page-in" }, [backLink("#/family/tasks", "رجوع"), el("h1", { text: "اختر مهامك" }), el("p", { class: "muted", text: "هاي اقتراحات بس. علّم اللي يخصك، وما ينضاف شي إلا اللي تعلّمه." })]);
      var boxes = [], count = el("span", { id: "pickCount", text: "0" });
      function upd() { count.textContent = String(boxes.filter(function (b) { return b.checked && !b.disabled; }).length); }
      H.GROUPS.forEach(function (g, gi) {
        var det = el("details", { class: "card pick-g" }); if (gi === 0) det.open = true;
        det.appendChild(el("summary", { text: g[1] + " (" + g[2].length + ")" }));
        var ul = el("ul", { class: "rows" });
        g[2].forEach(function (t) {
          var cb = el("input", { type: "checkbox", id: "pk_" + t[0], "data-key": t[0] }); if (have[t[0]]) { cb.checked = true; cb.disabled = true; } cb.addEventListener("change", upd); boxes.push(cb);
          ul.appendChild(el("li", { class: "row" }, [el("label", { class: "chk-l grow", for: "pk_" + t[0] }, [cb, document.createTextNode(" " + t[1])]), el("span", { class: "muted small", text: H.every(t[2]) })]));
        });
        det.appendChild(ul); w.appendChild(det);
      });
      var btn = el("button", { class: "btn primary sticky-save", type: "button", id: "pickSave", onclick: function () {
        var sel = boxes.filter(function (b) { return b.checked && !b.disabled; }).map(function (b) { return H.TEMPLATES.filter(function (t) { return t.key === b.getAttribute("data-key"); })[0]; });
        if (!sel.length) return D.toast("علّم مهمة وحدة على الأقل");
        btn.disabled = true;
        sel.reduce(function (p, t) { return p.then(function () { return D.db.insert("household_tasks", { title: t.title, section: t.section, template_key: t.key, every_days: t.every_days }); }); }, Promise.resolve())
          .then(function () { D.toast("انضافت " + sel.length + " مهمة"); D.go("/family/tasks"); }).catch(function (x) { btn.disabled = false; D.toast(D.friendly(x, "ما انحفظت")); });
      } }, [document.createTextNode("أضف المحدد ("), count, document.createTextNode(")")]);
      w.appendChild(btn); return w;
    });
  };

  /* ---------- study cards, shared by the children's pages and «دراستي» ---------- */
  function subjectsCard(m, subs) {
    var sc = el("section", { class: "card stack", id: "subjects" }, [el("h2", { class: "h2", text: "المواد" })]);
    if (!subs.length) sc.appendChild(el("p", { class: "muted", text: "أضف المواد وحدد مستوى كل وحدة. اللي تعلّمها «ضعيف» تطلع لك بالمراجعة الأسبوعية." }));
    var ul = el("ul", { class: "rows" });
    subs.forEach(function (s) {
      var seg = el("div", { class: "chips lvl" }); ["weak", "ok", "strong"].forEach(function (k) {
        seg.appendChild(el("button", { type: "button", class: "chip" + (s.level === k ? " on" : ""), "data-level": k, text: H.LEVELS[k], onclick: function () { D.db.update("member_subjects", s.id, { level: k }).then(function () { s.level = k; D.render(); }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظ")); }); } }));
      });
      var ex = el("input", { type: "date", value: s.exam_date || "", id: "ex_" + s.id });
      ex.addEventListener("change", function () { D.db.update("member_subjects", s.id, { exam_date: ex.value || null }).then(function () { D.toast("انحفظ موعد الامتحان"); if (ex.value) D.render(); }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظ")); }); });
      ul.appendChild(el("li", { class: "stack subj" }, [el("div", { class: "row" }, [el("strong", { class: "grow", text: s.name }), el("button", { type: "button", class: "btn quiet sm", "aria-label": "حذف " + s.name, text: "حذف", onclick: function () { if (!W.confirm("تحذف مادة " + s.name + "؟")) return; D.db.remove("member_subjects", s.id).then(function () { D.render(); }); } })]), seg, field("موعد الامتحان (اختياري)", ex, "ex_" + s.id)]));
    });
    sc.appendChild(ul);
    var sn = el("input", { id: "subjName", type: "text", placeholder: "مثال: رياضيات" }), sl = select("subjLevel", [["weak", "ضعيف"], ["ok", "وسط"], ["strong", "قوي"]], "ok");
    var sf = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!sn.value.trim()) return D.msg(sf, "اكتب اسم المادة.", true);
      D.db.insert("member_subjects", { member_id: m.id, name: sn.value.trim(), level: sl.value }).then(function () { D.toast("انضافت المادة"); D.render(); }).catch(function (x) { D.msg(sf, D.friendly(x, "ما انحفظت"), true); });
    } }, [el("div", { class: "grid2" }, [sn, sl]), el("button", { class: "btn secondary", type: "submit", id: "subjAdd", text: "＋ أضف مادة" })]);
    sc.appendChild(sf); return sc;
  }
  function focusCard(m, subs, fo, today) {
    var wk = H.weekStart(today);
    fo = fo.slice().sort(function (a, b) { return a.week_start < b.week_start ? 1 : -1; });
    var now = fo.filter(function (x) { return x.week_start >= wk; }), past = fo.filter(function (x) { return x.week_start < wk; }).slice(0, 8);
    var fc = el("section", { class: "card stack", id: "focus" }, [el("h2", { class: "h2", text: m.kind === "self" ? "هدفي لهالأسبوع" : "تركيز الأسبوع" })]);
    if (now.length) fc.appendChild(el("ul", { class: "rows" }, now.map(function (x) { return focusRow(x, subs); })));
    var ft = el("input", { id: "focusText", type: "text", placeholder: "مثال: يراجع الرياضيات نص ساعة يومياً" }), fs = select("focusSubj", [["", "بدون مادة محددة"]].concat(subs.map(function (s) { return [s.id, s.name]; })), "");
    var weak = H.weakOf(subs)[0]; if (weak) fs.value = weak.id;
    var ff = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!ft.value.trim()) return D.msg(ff, "اكتب شنو تريد يتحسن.", true);
      D.db.insert("member_focus", { member_id: m.id, subject_id: fs.value || null, text: ft.value.trim(), week_start: wk }).then(function () { D.toast("انضاف التركيز"); D.render(); }).catch(function (x) { D.msg(ff, D.friendly(x, "ما انحفظ"), true); });
    } }, [field("التركيز", ft, "focusText"), field("المادة", fs, "focusSubj"), el("button", { class: "btn secondary", type: "submit", id: "focusAdd", text: "＋ أضف تركيز" })]);
    fc.appendChild(ff);
    if (past.length) fc.appendChild(el("details", null, [el("summary", { text: "الأسابيع السابقة" }), el("ul", { class: "rows" }, past.map(function (x) { return focusRow(x, subs, true); }))]));
    return fc;
  }
  D.familyParts = { subjects: subjectsCard, focus: focusCard, privacy: privacyNote };
  D.familyLoad = load;

  /* ---------- member profile ---------- */
  D.familyMemberView = function (p) {
    return Promise.all([load(), D.kidsExtra()]).then(function (r) {
      var d = r[0], m = d.members.filter(function (x) { return x.id === p.id; })[0];
      if (!m) return el("div", { class: "empty" }, [el("p", { text: "الملف غير موجود." }), el("a", { class: "btn secondary sm", href: "#/family", text: "رجوع" })]);
      if (m.kind === "self" && r[1].ready) return D.studyView();                                    // the owner's own study: app/study-ui.js
      if (m.kind === "child" && r[1].ready) return D.kidView(m, Object.assign({}, d, r[1]));      // children's page by life stage
      var w = el("div", { class: "page-in" }, [backLink("#/family", "عائلتي"), el("h1", { text: m.kind === "self" ? "دراستي" : m.name })]);
      var subs = d.subjects.filter(function (s) { return s.member_id === m.id; });

      var fo = d.focus.filter(function (x) { return x.member_id === m.id; });
      w.appendChild(subjectsCard(m, subs)); w.appendChild(focusCard(m, subs, fo, d.today));

      /* info */
      var nm = el("input", { id: "mName", type: "text", value: m.name }), st = select("mStage", [["", "—"]].concat(H.STAGES.map(function (x) { return [x, x]; })), m.stage || ""), ag = el("input", { id: "mAge", type: "number", inputmode: "numeric", min: "0", max: "99", value: m.age == null ? "" : String(m.age) });
      var it = el("textarea", { id: "mInt", rows: "2", placeholder: "اهتمامات، هوايات…" }); it.value = m.interests || "";
      var nt = el("textarea", { id: "mNote", rows: "2", placeholder: "ملاحظات" }); nt.value = m.note || "";
      var inf = el("form", { class: "card stack", onsubmit: function (e) {
        e.preventDefault(); if (!nm.value.trim()) return D.msg(inf, "اكتب الاسم.", true);
        D.db.update("family_members", m.id, { name: nm.value.trim(), stage: st.value || null, age: ag.value ? +ag.value : null, interests: it.value.trim() || null, note: nt.value.trim() || null }).then(function () { D.toast("انحفظ"); D.render(); }).catch(function (x) { D.msg(inf, D.friendly(x, "ما انحفظ"), true); });
      } }, [el("h2", { class: "h2", text: "المعلومات" }), field("الاسم", nm, "mName"), el("div", { class: "grid2" }, [field("المرحلة", st, "mStage"), field("العمر", ag, "mAge")]), field("الاهتمامات", it, "mInt"), field("ملاحظات", nt, "mNote"),
        el("button", { class: "btn secondary", type: "submit", id: "mSave", text: "حفظ" }),
        el("button", { class: "btn danger", type: "button", id: "mDel", text: "حذف الملف", onclick: function () { if (!W.confirm("تحذف ملف " + m.name + " مع مواده؟")) return; Promise.all(subs.map(function (s) { return D.db.remove("member_subjects", s.id); }).concat(fo.map(function (x) { return D.db.remove("member_focus", x.id); }))).then(function () { return D.db.remove("family_members", m.id); }).then(function () { D.toast("انحذف"); D.go("/family"); }).catch(function (x) { D.toast(D.friendly(x, "ما انحذف")); }); } })]);
      w.appendChild(inf); return w;
    });
  };
  function focusRow(x, subs, ro) {
    var sj = subs.filter(function (s) { return s.id === x.subject_id; })[0];
    return el("li", { class: "row" }, [el("div", { class: "grow" }, [el("div", { class: "t", text: x.text }), el("div", { class: "muted small", text: (sj ? sj.name + " · " : "") + D.shortDate(x.week_start) })]), x.outcome ? el("span", { class: "tag " + (x.outcome === "improved" ? "ok" : x.outcome === "worse" ? "bad" : ""), text: H.OUTCOMES[x.outcome] }) : el("span")]);
  }

  /* ---------- weekly review ---------- */
  D.familyReviewView = function () {
    var f = fam(); if (!f.role) return Promise.resolve(rolePicker());
    return load().then(function (d) {
      var wk = H.reviewWeek(d.today), next = H.addD(wk, 7);
      var mems = d.members.filter(function (m) { return isParent(f.role) ? m.kind === "child" : m.kind === "self"; });
      var w = el("div", { class: "page-in" }, [backLink("#/family", "عائلتي"), el("h1", { text: "كيف راح الأسبوع؟" })]);
      var st = H.weekStats(d.tasks, d.logs, wk, d.today);
      w.appendChild(el("section", { class: "card", id: "revHouse" }, [el("h2", { class: "h2", text: "البيت" }), el("p", { text: st.done ? "أنجزت " + st.done + " مرة من مهام البيت هذا الأسبوع." : "ما انسجلت مهام بيت هذا الأسبوع." }), st.late ? el("p", { class: "muted", text: st.late + " مهمة متأخرة هسه." }) : el("span")]));
      var picks = [], nexts = [];
      mems.forEach(function (m) {
        var subs = d.subjects.filter(function (s) { return s.member_id === m.id; });
        var fo = d.focus.filter(function (x) { return x.member_id === m.id && x.week_start === wk; });
        var card = el("section", { class: "card stack", "data-member": m.id }, [el("h2", { class: "h2", text: m.kind === "self" ? "دراستي" : m.name })]);
        if (!fo.length) card.appendChild(el("p", { class: "muted", text: "ما كان تركيز محدد هذا الأسبوع." }));
        fo.forEach(function (x) {
          var cur = x.outcome || "", chips = el("div", { class: "chips" });
          ["improved", "same", "worse"].forEach(function (k) { var c = el("button", { type: "button", class: "chip" + (cur === k ? " on" : ""), "data-outcome": k, text: H.OUTCOMES[k], onclick: function () { cur = k; [].forEach.call(chips.children, function (b) { b.classList.toggle("on", b.getAttribute("data-outcome") === k); }); pk.v = k; } }); chips.appendChild(c); });
          var pk = { id: x.id, v: cur }; picks.push(pk);
          card.appendChild(el("div", { class: "stack" }, [el("div", { class: "t", text: x.text }), chips]));
        });
        var weak = H.weakOf(subs)[0];
        var ni = el("input", { type: "text", class: "next-focus", placeholder: weak ? "تركيز الأسبوع الجاي (مثلاً: " + weak.name + ")" : "تركيز الأسبوع الجاي (اختياري)", "aria-label": "تركيز الأسبوع الجاي لـ" + m.name });
        nexts.push({ m: m, input: ni, subj: weak ? weak.id : null }); card.appendChild(ni); w.appendChild(card);
      });
      if (!mems.length) w.appendChild(el("p", { class: "muted", text: isParent(f.role) ? "ما عندك أولاد مضافين. تكدر تكمل بمراجعة البيت فقط." : "ما عندك ملف دراسة. تكدر تكمل بمراجعة البيت فقط." }));
      var b = el("button", { class: "btn primary", type: "button", id: "revSave", text: "خلصت المراجعة", onclick: function () {
        b.disabled = true;
        var ops = picks.filter(function (p) { return p.v; }).map(function (p) { return D.db.update("member_focus", p.id, { outcome: p.v }); });
        nexts.forEach(function (n) { if (n.input.value.trim()) ops.push(D.db.insert("member_focus", { member_id: n.m.id, subject_id: n.subj, text: n.input.value.trim(), week_start: next })); });
        Promise.all(ops).then(function () { return saveFam({ reviewed: wk }); }).then(function () { D.toast("انحفظت المراجعة"); D.go("/family"); }).catch(function (x) { b.disabled = false; D.toast(D.friendly(x, "ما انحفظت")); });
      } });
      w.appendChild(b); return w;
    });
  };

  /* ---------- home card ---------- */
  /* «باچر امتحان الرياضيات لعلي»: parents only, within a week */
  /* a parent can also be a student: the counters about children must not include the parent's own subjects */
  function kidSubs(d, f) { var own = {}; (d.fm || []).forEach(function (m) { if (m.kind === "self") own[m.id] = 1; }); return (d.fs || []).filter(function (s) { return !isParent(f.role) || !own[s.member_id]; }); }
  function near(d, f) {
    if (!isParent(f.role) || !(d.fm || []).length) return "";
    var ppl = D.kids.people(d.fm, f.role), x = D.kids.upcoming({ members: ppl, events: d.fe, subjects: d.fs, planned: d.pl, commitments: d.cm, payments: d.cp }, d.today, 7).filter(function (y) { return y.date >= d.today; })[0];
    return x ? D.kids.sentence(x, (ppl.filter(function (m) { return m.id === x.member_id; })[0] || {}).name, d.today) : "";
  }
  D.familyTileInfo = function (d) {
    var f = fam(); if (!f.role) return { role: false, dismissed: !!f.dismissed };
    var tasks = d.ht || [], today = d.today, late = tasks.filter(function (t) { return H.status(t, today).kind === "overdue"; }).length, due = tasks.filter(function (t) { return H.status(t, today).kind === "today"; }).length;
    var weak = H.weakOf(kidSubs(d, f)).length, ex = H.examsSoon(kidSubs(d, f), today, 14).length, now = D.now(), lines = [];
    var nx = near(d, f); if (nx) { lines.push(nx); ex = 0; }
    if (late) lines.push(late + " مهمة بيت متأخرة"); if (due) lines.push(due + " مستحقة اليوم"); if (ex) lines.push(ex + " امتحان خلال أسبوعين"); if (weak) lines.push(weak + " مادة تحتاج متابعة");
    return { role: true, lines: lines, late: late, reviewDue: H.reviewOpen(now.ymd, now.hour) && f.reviewed !== H.reviewWeek(now.ymd) };
  };
  D.familyHomeCard = function (d, sec) {
    var f = fam();
    if (!f.role) {
      if (f.dismissed) return null;
      return sec("عائلتي", null, [el("div", { class: "card stack", style: "margin-top:0" }, [el("p", { text: "رتّب مسؤوليات البيت ومتابعة دراسة الأولاد بمكان واحد." }),
        el("div", { class: "row-btns" }, [el("a", { class: "btn primary sm", href: "#/family", id: "homeFamBegin", text: "ابدأ" }), el("button", { type: "button", class: "btn quiet sm", id: "homeFamLater", text: "لاحقاً", onclick: function () { saveFam({ dismissed: true }).then(function () { D.render(); }); } })])])], "family");
    }
    var tasks = d.ht || [], today = d.today, late = tasks.filter(function (t) { return H.status(t, today).kind === "overdue"; }).length, due = tasks.filter(function (t) { return H.status(t, today).kind === "today"; }).length;
    var kids = (d.fm || []).filter(function (m) { return m.kind === "child"; }).length, weak = H.weakOf(kidSubs(d, f)).length, ex = H.examsSoon(kidSubs(d, f), today, 14).length, now = D.now();
    var lines = [], nx = near(d, f); if (nx) { lines.push(nx); ex = 0; }
    if (late) lines.push(late + " مهمة بيت متأخرة"); if (due) lines.push(due + " مستحقة اليوم"); if (ex) lines.push(ex + " امتحان خلال أسبوعين"); if (weak) lines.push(weak + " مادة تحتاج متابعة");
    var reviewDue = H.reviewOpen(now.ymd, now.hour) && f.reviewed !== H.reviewWeek(now.ymd);
    return sec("عائلتي", ["/family", "افتح"], [el("a", { class: "card wk-a fam-sum", href: reviewDue ? "#/family/review" : "#/family", style: "margin-top:0;display:block" }, [reviewDue ? el("strong", { text: "وقت مراجعة الأسبوع ←" }) : el("span", { text: lines.length ? lines.join(" · ") : (tasks.length || kids ? "كل شي مرتب" : "ابدأ بإضافة مهام البيت" + (isParent(f.role) ? " أو الأولاد" : "")) })])], "family");
  };
})(window);
