(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var PRI = { 1: "عاجلة", 2: "مهمة", 3: "عادية", 4: "منخفضة" };
  var STL = { todo: "لم تبدأ", in_progress: "قيد التنفيذ", done: "مكتملة", postponed: "مؤجلة", dropped: "لم تنجز" };
  function field(label, node, id) { return el("div", null, [el("label", { for: id, text: label }), node]); }
  function sel(id, opts, val) { var s = el("select", { id: id }, opts.map(function (o) { return el("option", { value: o[0], text: o[1] }); })); s.value = String(val); return s; }
  var catOpts = Object.keys(D.TASKCAT).map(function (k) { return [k, D.TASKCAT[k]]; });
  var priOpts = [1, 2, 3, 4].map(function (k) { return [String(k), PRI[k]]; });

  D.dailyView = function (p, q) {
    var f = q.f || "today", term = (q.s || "").trim();
    return D.db.all("tasks").then(function (all) {
      var today = D.now().ymd, t7 = D.addDays(today, 7);
      var filters = [["today", "اليوم"], ["soon", "القادمة"], ["overdue", "المتأخرة"], ["done", "المكتملة"], ["all", "الكل"]];
      var list = all.filter(function (t) {
        if (term && (t.title + " " + (t.description || "")).indexOf(term) < 0) return false;
        if (f === "today") return t.scheduled_date === today && t.status !== "dropped";
        if (f === "soon") return D.isOpen(t) && t.scheduled_date > today && t.scheduled_date <= t7;
        if (f === "overdue") return D.isOpen(t) && t.scheduled_date && t.scheduled_date < today;
        if (f === "done") return t.status === "done";
        return true;
      }).sort(function (a, b) { return (a.scheduled_date || "9") < (b.scheduled_date || "9") ? -1 : (a.priority - b.priority); });
      var todays = all.filter(function (t) { return t.scheduled_date === today && t.status !== "dropped"; });
      var pct = todays.length ? Math.round(todays.filter(function (t) { return t.status === "done"; }).length / todays.length * 100) : 0;
      var w = el("div", { class: "page-in" });
      w.appendChild(el("div", { class: "sec-h" }, [el("h1", { text: "يومي" }), el("a", { class: "btn primary sm", href: "#/daily/new", text: "＋ مهمة جديدة" })]));
      w.appendChild(el("p", { class: "muted", text: todays.length ? "إنجاز اليوم " + pct + "% (" + todays.filter(function (t) { return t.status === "done"; }).length + " من " + todays.length + ")" : "ما عندك مهام مجدولة لليوم." }));
      w.appendChild(el("div", { class: "chips", role: "group", "aria-label": "تصفية" }, filters.map(function (x) { return el("button", { class: "chip" + (f === x[0] ? " on" : ""), type: "button", "aria-pressed": String(f === x[0]), text: x[1], onclick: function () { D.go("/daily?f=" + x[0] + (term ? "&s=" + encodeURIComponent(term) : "")); } }); })));
      var si = el("input", { type: "search", placeholder: "ابحث بالمهام", value: term, "aria-label": "بحث", style: "margin-top:12px" });
      si.addEventListener("keydown", function (e) { if (e.key === "Enter") D.go("/daily?f=" + f + "&s=" + encodeURIComponent(si.value)); });
      w.appendChild(si);
      if (!list.length) { w.appendChild(el("div", { class: "empty", style: "margin-top:16px" }, [el("p", { text: all.length ? "ما في مهام بهذا الفلتر." : "ما أضفت مهام بعد." }), el("a", { class: "btn primary sm", href: "#/daily/new", text: "أضف أول مهمة" })])); return w; }
      w.appendChild(el("ul", { class: "list" }, list.map(function (t) {
        var done = t.status === "done";
        return el("li", { class: "item task" + (done ? " done" : "") }, [
          el("button", { class: "tick", type: "button", "aria-label": done ? "إلغاء الإكمال" : "إكمال", "aria-pressed": String(done), text: done ? "✓" : "", onclick: function () { D.db.update("tasks", t.id, done ? { status: "todo", completion_pct: 0 } : { status: "done", completion_pct: 100 }).then(function () { if (!done) D.toast("أحسنت ✓"); D.render(); }).catch(function (x) { D.toast("ما انحفظ: " + x.message, true); }); } }),
          el("a", { class: "grow", href: "#/daily/" + t.id }, [el("div", { class: "t", text: t.title }), el("div", { class: "m", text: [D.TASKCAT[t.category], PRI[t.priority], t.scheduled_date ? D.shortDate(t.scheduled_date) : "", t.status !== "todo" && t.status !== "done" ? STL[t.status] : "", t.completion_pct > 0 && !done ? t.completion_pct + "%" : ""].filter(Boolean).join(" · ") })])
        ]);
      })));
      return w;
    });
  };

  D.newTaskView = function () {
    var key = "dafter-draft-task", d = {}; try { d = JSON.parse(sessionStorage.getItem(key) || "{}"); } catch (e) {}
    var title = el("input", { id: "tt", type: "text", value: d.t || "", placeholder: "شنو المهمة؟" });
    var desc = el("input", { id: "td", type: "text", value: d.d || "" });
    var cat = sel("tc", catOpts, d.c || "personal"), pri = sel("tp", priOpts, d.p || "3");
    var date = el("input", { id: "tdt", type: "date", class: "num", value: d.dt === undefined ? D.now().ymd : d.dt });
    var time = el("input", { id: "ttm", type: "time", class: "num", value: d.tm || "" });
    var est = el("input", { id: "te", type: "number", min: "1", class: "num", inputmode: "numeric", value: d.e || "" });
    var form = el("form", { class: "stack", onsubmit: function (e) {
      e.preventDefault(); if (!title.value.trim()) return D.msg(form, "اكتب عنوان المهمة.", true);
      D.db.insert("tasks", { title: title.value.trim(), description: desc.value.trim() || null, category: cat.value, priority: +pri.value, scheduled_date: date.value || null, scheduled_time: time.value || null, estimated_minutes: est.value ? +est.value : null })
        .then(function (t) { try { sessionStorage.removeItem(key); } catch (e) {} D.toast("انحفظت المهمة"); D.go("/daily/" + t.id); }).catch(function (x) { D.msg(form, "ما انحفظت: " + x.message, true); });
    } }, [field("العنوان", title, "tt"), field("الوصف (اختياري)", desc, "td"), el("div", { class: "row2" }, [field("التصنيف", cat, "tc"), field("الأولوية", pri, "tp")]), el("div", { class: "row2" }, [field("التاريخ", date, "tdt"), field("الوقت (اختياري)", time, "ttm")]), field("الوقت المتوقع بالدقائق (اختياري)", est, "te"), el("button", { class: "btn primary", type: "submit", text: "حفظ المهمة" })]);
    form.addEventListener("input", function () { try { sessionStorage.setItem(key, JSON.stringify({ t: title.value, d: desc.value, c: cat.value, p: pri.value, dt: date.value, tm: time.value, e: est.value })); } catch (e) {} });
    return el("div", { class: "page-in" }, [el("h1", { text: "مهمة جديدة" }), form]);
  };

  D.taskView = function (p) {
    return D.db.get("tasks", p.id).then(function (t) {
      if (!t) return el("div", { class: "empty" }, [el("p", { text: "المهمة غير موجودة أو انحذفت." }), el("a", { class: "btn secondary sm", href: "#/daily", text: "رجوع لمهامي" })]);
      var title = el("input", { id: "et", type: "text", value: t.title }), desc = el("input", { id: "ed", type: "text", value: t.description || "" });
      var cat = sel("ec", catOpts, t.category), pri = sel("ep", priOpts, t.priority);
      var date = el("input", { id: "edt", type: "date", class: "num", value: t.scheduled_date || "" }), time = el("input", { id: "etm", type: "time", class: "num", value: t.scheduled_time ? t.scheduled_time.slice(0, 5) : "" });
      var est = el("input", { id: "ee", type: "number", min: "1", class: "num", value: t.estimated_minutes || "" });
      var pct = el("input", { id: "epc", type: "range", min: "0", max: "100", step: "5", value: String(t.completion_pct) }), pv = el("strong", { class: "num", text: t.completion_pct + "%" });
      pct.addEventListener("input", function () { pv.textContent = pct.value + "%"; });
      var status = t.status;
      var stRow = el("div", { class: "chips", role: "radiogroup", "aria-label": "الحالة" });
      function drawSt() { stRow.textContent = ""; Object.keys(STL).forEach(function (k) { stRow.appendChild(el("button", { class: "chip" + (status === k ? " on" : ""), type: "button", "aria-pressed": String(status === k), text: STL[k], onclick: function () { status = k; if (k === "done") { pct.value = "100"; pv.textContent = "100%"; } drawSt(); } })); }); }
      drawSt();
      var form = el("form", { class: "stack", onsubmit: function (e) {
        e.preventDefault(); if (!title.value.trim()) return D.msg(form, "العنوان مطلوب.", true);
        var n = +pct.value, s = status; if (n === 100) s = "done"; else if (s === "done") s = "in_progress";
        D.db.update("tasks", t.id, { title: title.value.trim(), description: desc.value.trim() || null, category: cat.value, priority: +pri.value, scheduled_date: date.value || null, scheduled_time: time.value || null, estimated_minutes: est.value ? +est.value : null, completion_pct: n, status: s })
          .then(function () { D.toast("انحفظت التعديلات"); D.back("/daily"); }).catch(function (x) { D.msg(form, "ما انحفظت: " + x.message, true); });
      } }, [field("العنوان", title, "et"), field("الوصف", desc, "ed"), el("div", { class: "row2" }, [field("التصنيف", cat, "ec"), field("الأولوية", pri, "ep")]), el("div", { class: "row2" }, [field("التاريخ", date, "edt"), field("الوقت", time, "etm")]), field("الوقت المتوقع (دقيقة)", est, "ee"),
        el("div", null, [el("label", { for: "epc" }, [document.createTextNode("نسبة الإنجاز "), pv]), pct]), el("div", null, [el("label", { text: "الحالة" }), stRow]),
        el("button", { class: "btn primary", type: "submit", text: "حفظ" }),
        el("button", { class: "btn danger", type: "button", text: "حذف المهمة", onclick: function () { if (!W.confirm("تحذف هذه المهمة؟")) return; D.db.remove("tasks", t.id).then(function () { D.toast("انحذفت"); D.back("/daily"); }).catch(function (x) { D.msg(form, x.message, true); }); } })]);
      return el("div", { class: "page-in" }, [el("h1", { text: "تفاصيل المهمة" }), form]);
    });
  };
})(window);
