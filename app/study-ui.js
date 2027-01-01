/* نرتّبها «دراستي»: the account owner's own study (school, university, institute).
   Uses the same parts as the children's pages (app/kids.js, app/kids-ui.js) on the owner's own file: family_members with kind = 'self'.
   That file never appears among the children, and a child's file never appears here. Homework = the normal tasks of category «دراسة», not a second list. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, K = D.kids, U = D.ui, P = D.kidParts;
  var STAGES = [["school", "طالب مدرسة"], ["uni", "جامعة أو معهد"], ["grad", "متخرّج"]];
  function txt(t) { return document.createTextNode(t); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hm() { var n = D.now(); return pad(n.hour) + ":" + pad(n.min); }
  function roles() { return ((D.state.setup || {}).answers || {}).roles || []; }
  function isStudent() { return roles().some(function (r) { return r === "student" || r === "school_student"; }); }
  D.isStudent = isStudent;
  function oops(what) { return function (x) { D.toast(D.friendly(x, what || "ما انحفظ"), true); }; }
  function selfOf(members) { return (members || []).filter(function (m) { return m.kind === "self" && !m.deleted_at; })[0] || null; }
  /* the stage chosen on the file, else the one that fits «طبيعة حياتك» */
  function stageOf(m) { var s = m && (m.life_stage || K.stageOf(m)), r = roles(); return s || (r.indexOf("student") >= 0 ? "uni" : r.indexOf("school_student") >= 0 ? "school" : "uni"); }
  function homework(tasks, today) { return (tasks || []).filter(function (t) { return t.category === "study" && D.isOpen(t); }).sort(function (a, b) { var x = a.scheduled_date || "9999", y = b.scheduled_date || "9999"; return x < y ? -1 : x > y ? 1 : 0; }); }
  function word(stage, n) { return stage === "school" ? K.count(n, ["درس", "درسين", "دروس"]) : K.count(n, ["محاضرة", "محاضرتين", "محاضرات"]); }
  function count(n, uni) { return n === 1 ? (uni ? "محاضرة وحدة" : "درس واحد") : word(uni ? "uni" : "school", n); }
  function dayName(n, dow) { return n === 0 ? "اليوم" : n === 1 ? "باچر" : "يوم " + K.DOW[dow]; }

  /* ---------- home ---------- */
  D.studyHome = function () {
    if (!isStudent()) return Promise.resolve(null);
    return Promise.all([U.soft(D.db.all("edu_schedule"), []), U.soft(D.db.all("member_events", { gte: ["event_date", D.now().ymd] }), [])]).then(function (r) { return { schedule: r[0], events: r[1] }; }).catch(function () { return null; });
  };
  function lessonText(nx, uni) {
    var first = nx.list[0]; return dayName(nx.days, nx.dow) + (nx.rest ? " باقي " : " عندك ") + count(nx.list.length, uni) + (first.start_time ? "، أول" + (uni ? "ها " : "ه ") : ": ") + first.title + (first.start_time ? " الساعة " + D.career.clock(first.start_time) : "");
  }
  /* next lesson and nearest exam for the big card */
  D.studyFacts = function (d) {
    var m = selfOf(d.fm), s = d.study || { schedule: [], events: [] }; if (!m) return { uni: stageOf(null) !== "school", next: null, exam: null };
    return { uni: stageOf(m) !== "school", next: K.nextLessons(s.schedule, m.id, d.today, hm()), exam: K.upcoming({ members: [m], events: s.events, subjects: d.fs }, d.today, 60).filter(function (x) { return x.type === "exam"; })[0] || null };
  };
  D.studyHomeCard = function (d) {
    if (!d.study) return null; var m = selfOf(d.fm), uni = stageOf(m) !== "school", out = [];
    if (m) {
      var nx = K.nextLessons(d.study.schedule, m.id, d.today, hm()); if (nx) out.push(el("p", { class: "dn-t", text: lessonText(nx, uni) }));
      var ex = K.upcoming({ members: [m], events: d.study.events, subjects: d.fs }, d.today, 60).filter(function (x) { return x.type === "exam"; })[0];
      if (ex) out.push(el("p", { class: nx ? "dn-s" : "dn-t", text: ex.title + " " + K.when(ex.date, d.today) }));
    }
    var body = out.length ? out : [el("p", { class: "dn-t", text: uni ? "رتّب محاضراتك وامتحاناتك" : "رتّب دروسك وامتحاناتك" }), el("p", { class: "dn-s", text: "الجدول مرة وحدة، وبعدها تعرف شنو عندك باچر." })];
    return el("a", { class: "card duty-next", id: "studyNext", href: "#/study" }, [el("span", { class: "dn-i", "aria-hidden": "true" }, [D.icon("cap", 22)]), el("div", { class: "dn" }, body), D.icon("next", 16)]);
  };

  /* ---------- page ---------- */
  function begin(stage0) {
    var st = stage0, w = el("div", { class: "page-in study" }, [el("h1", { text: "دراستي" })]);
    w.appendChild(el("section", { class: "card stack", id: "studyStart" }, [el("p", { text: "جدولك، واجباتك، امتحاناتك، ودرجاتك بمكان واحد. كلشي اختياري وتضيفه وقت ما تحتاجه." }), el("div", null, [el("label", { text: "وين هسه؟" }), U.seg(STAGES, st, function (v) { st = v || st; }, "المرحلة")]),
      el("button", { class: "btn primary", type: "button", id: "studyBegin", text: "ابدأ", onclick: function (e) { e.currentTarget.disabled = true; var b = e.currentTarget; D.db.insert("family_members", { name: "أنا", kind: "self", life_stage: st }).then(D.render).catch(function (x) { b.disabled = false; oops()(x); }); } })]));
    return w;
  }
  function homeworkCard(list, today) {
    var late = list.filter(function (t) { return t.scheduled_date && t.scheduled_date < today; }).length;
    return el("section", { class: "card stack", id: "studyHw" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "الواجبات" }), el("a", { class: "btn secondary sm", id: "hwAdd", href: "#/daily/new?c=study" }, [D.icon("plus", 16), txt(" واجب")])]),
      list.length ? el("ul", { class: "car-ck" }, list.slice(0, 8).map(function (t) {
        var c = el("input", { type: "checkbox", "aria-label": "خلّصت " + t.title }); c.addEventListener("change", function () { c.disabled = true; D.setTaskDone(t, true).then(function () { D.toastUndo("عاشت إيدك: " + t.title, function () { return D.setTaskDone(t, false); }); D.render(); }).catch(function (x) { c.checked = false; c.disabled = false; oops()(x); }); });
        var n = t.scheduled_date ? Math.round((Date.parse(t.scheduled_date) - Date.parse(today)) / 864e5) : null;
        return el("li", null, [el("label", { class: "hw-c" }, [c]), el("a", { class: "hw-t", href: "#/daily/" + t.id }, [el("span", { class: "t", text: t.title }), el("span", { class: "m" + (n !== null && n < 0 ? " late" : ""), text: n === null ? "بدون موعد" : n < 0 ? "متأخر " + K.when(t.scheduled_date, today) : K.when(t.scheduled_date, today) })])]);
      })) : el("p", { class: "muted small", text: "ما عندك واجب مفتوح. أي مهمة تصنيفها «دراسة» تظهر هنا." }),
      list.length > 8 || late ? el("a", { class: "small", href: "#/daily", text: list.length > 8 ? "كل الواجبات (" + list.length + ")" : "رتّب المتأخر من «يومي»" }) : null].filter(Boolean));
  }
  /* seven days from today: timetable, exams and homework together. Built from what is already saved, nothing is copied */
  function weekCard(m, rows, near, hw, today, uni) {
    return el("section", { class: "card stack", id: "studyWeek" }, [el("h2", { class: "h2", text: "خطة الأسبوع" }), el("ul", { class: "sw" }, K.weekPlan(m.id, rows, near, hw, today).map(function (x, i) {
      var bits = x.lessons.map(function (r) { return el("span", { class: "sw-l", text: (r.start_time ? String(r.start_time).slice(0, 5) + " " : "") + r.title }); }).concat(x.exams.map(function (e) { return el("span", { class: "sw-x", text: e.title }); }), x.tasks.map(function (t) { return el("span", { class: "sw-t", text: t.title }); }));
      return el("li", { class: i === 0 ? "now" : "", "data-day": x.date }, [el("b", { text: i === 0 ? "اليوم" : i === 1 ? "باچر" : K.DOW[x.dow] }), el("div", null, bits.length ? bits : [el("span", { class: "muted small", text: "فارغ" })]), el("a", { class: "icbtn", href: "#/daily/new?c=study&d=" + x.date, "aria-label": "أضف واجب " + (i === 0 ? "لليوم" : "ليوم " + K.DOW[x.dow]) }, [D.icon("plus", 15)])]);
    }))]);
  }
  function infoFold(m, stage, wipe) {
    var st = U.sel("stStage", STAGES, stage), nm = el("input", { id: "mName", type: "text", maxlength: "60", value: m.name }), ag = el("input", { id: "mAge", type: "number", inputmode: "numeric", min: "0", max: "99", value: m.age == null ? "" : String(m.age) }), it = el("textarea", { id: "mInt", rows: "2", placeholder: "اهتمامات، هوايات…" }), nt = el("textarea", { id: "mNote", rows: "2", placeholder: "ملاحظات" }); it.value = m.interests || ""; nt.value = m.note || "";
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!nm.value.trim()) return D.msg(form, "اكتب الاسم.", true);
      D.db.update("family_members", m.id, { name: nm.value.trim(), life_stage: st.value, age: ag.value ? +ag.value : null, interests: it.value.trim() || null, note: nt.value.trim() || null }).then(function () { D.toast("انحفظ"); D.render(); }).catch(function (x) { D.msg(form, D.friendly(x, "ما انحفظ"), true); });
    } }, [U.field("المرحلة", st, "stStage"), el("div", { class: "grid2" }, [U.field("الاسم", nm, "mName"), U.field("العمر", ag, "mAge")]), U.field("الاهتمامات", it, "mInt"), U.field("ملاحظات", nt, "mNote"), el("button", { class: "btn secondary", type: "submit", id: "mSave", text: "حفظ" }),
      el("button", { class: "btn danger", type: "button", id: "mDel", text: "حذف ملف الدراسة", onclick: function () { if (W.confirm("تحذف ملف دراستك مع الجدول والمواد والدرجات؟ واجباتك ومصاريفك تبقى.")) wipe(); } })]);
    return U.fold("studyInfo", "إعدادات ملف الدراسة", "", [form], false);
  }

  D.studyView = function () {
    var ym = D.now().ymd.slice(0, 7);
    return Promise.all([D.familyLoad(), D.kidsExtra()]).then(function (r0) {
      var d0 = r0[0], x = r0[1], m = selfOf(d0.members), today = d0.today;
      if (!x.ready) return el("div", { class: "page-in" }, [el("h1", { text: "دراستي" }), el("p", { class: "muted card", text: "هذا القسم يشتغل بعد تحديث قاعدة البيانات. باقي التطبيق ما يتأثر." })]);
      if (!m) return begin(stageOf(null));
      return Promise.all([P.spent(ym), D.db.all("edu_schedule"), D.db.all("edu_grades"), D.db.all("tasks")]).then(function (r) {
        var stage = stageOf(m), uni = stage !== "school", me = Object.assign({}, m, { life_stage: stage, birth_date: null }), d = Object.assign({}, d0, x, { members: [me], people: [me], expenses: r[0] }), subs = d.subjects.filter(function (s) { return s.member_id === m.id; }), fo = d.focus.filter(function (y) { return y.member_id === m.id; });
        var hw = homework(r[3], today), near = K.upcoming(d, today, 60, m.id), exams = near.filter(function (y) { return y.type === "exam"; }), nx = K.nextLessons(r[1], m.id, today, hm()), sum = K.summary(stage, m.details), w = el("div", { class: "page-in study", "data-stage": stage });
        w.appendChild(el("h1", { text: "دراستي" })); w.appendChild(el("p", { class: "muted", id: "studySum", text: sum || K.stageLabel(stage) }));
        /* next lectures, then the exam countdown */
        w.appendChild(el("div", { class: "duty-next card st-next", id: "studyLes" }, [el("span", { class: "dn-i", "aria-hidden": "true" }, [D.icon("clock", 22)]), el("div", { class: "dn" }, nx ? [el("p", { class: "dn-t", text: dayName(nx.days, nx.dow) + (nx.rest ? " باقي " : " عندك ") + count(nx.list.length, uni) })].concat(nx.list.slice(0, 5).map(function (l) { return el("p", { class: "dn-s", text: (l.start_time ? D.career.clock(l.start_time) + " · " : "") + l.title }); })) : [el("p", { class: "dn-t", text: uni ? "ضيف جدول محاضراتك" : "ضيف جدول دروسك" }), el("p", { class: "dn-s", text: "من «الجدول» تحت، مرة وحدة بس." })])]));
        if (exams[0]) { var n = Math.round((Date.parse(exams[0].date) - Date.parse(today)) / 864e5); w.appendChild(el("div", { class: "card st-exam", id: "studyExam" }, [el("div", { class: "st-n" }, [el("b", { class: "num", text: n ? String(n) : "اليوم" }), n ? el("small", { text: n === 1 ? "يوم" : n === 2 ? "يومين" : n <= 10 ? "أيام" : "يوم" }) : null]), el("div", { class: "grow" }, [el("p", { class: "dn-t", text: exams[0].title }), el("p", { class: "dn-s", text: D.dayTitle(exams[0].date) + (exams[0].time ? " · " + D.career.clock(exams[0].time) : "") }), exams.length > 1 ? el("p", { class: "muted small", text: "وبعده " + exams.slice(1, 3).map(function (y) { return y.title + " " + K.when(y.date, today); }).join("، ") }) : null])])); }
        w.appendChild(homeworkCard(hw, today));
        w.appendChild(weekCard(m, r[1], near, hw, today, uni));
        var ev = near.filter(function (y) { return y.type !== "birthday"; });
        w.appendChild(el("section", { class: "card stack", id: "studyNear" }, [el("div", { class: "sec-h" }, [el("h2", { class: "h2", text: "الامتحانات والمواعيد" }), el("button", { class: "btn secondary sm", type: "button", id: "studyEvent", onclick: function () { D.kidEventSheet({ d: d, member: m.id, kind: "exam" }); } }, [D.icon("plus", 16), txt(" موعد")])]), ev.length ? P.lines(ev.slice(0, 8), d, { noName: true }) : el("p", { class: "muted small", text: "ضيف موعد الامتحان حتى يبدي العد التنازلي." })]));
        w.appendChild(P.scheduleCard(me, r[1], stage)); w.appendChild(D.familyParts.subjects(me, subs)); w.appendChild(P.gradesCard(me, r[2], subs)); w.appendChild(P.moneyCard(me, d, K.money(d, ym), stage)); w.appendChild(D.familyParts.focus(me, subs, fo, today));
        var sc = P.stageCard(Object.assign(me, { details: m.details }), stage); if (sc) w.appendChild(sc);
        w.appendChild(infoFold(m, stage, function () {
          function own(t, rows) { return rows.filter(function (y) { return y.member_id === m.id; }).map(function (y) { return D.db.remove(t, y.id); }); }
          Promise.all(own("member_subjects", d.subjects).concat(own("member_focus", d.focus), own("member_events", d.events), own("edu_schedule", r[1]), own("edu_grades", r[2]))).then(function () { return D.db.remove("family_members", m.id); }).then(function () { D.toast("انحذف"); D.go("/"); }).catch(oops("ما انحذف"));
        }));
        w.appendChild(el("p", { class: "muted small kprv" }, [D.icon("lock", 15), txt(" ملف دراستك إلك بس، وما يختلط بملفات الأولاد.")]));
        D._foldOpen = null; return w;
      });
    });
  };
})(window);
