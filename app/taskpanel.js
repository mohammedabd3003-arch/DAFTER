/* نرتّبها quick "today" checklist: the round button next to + opens a see-through panel with today's tasks.
   Tick to finish, ☆ for important, type + Enter to add. Everything saves to the same tasks table as «يومي». */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  function today() { return D.now().ymd; }
  /* today's list = tasks planned for today + older unfinished ones (shown with "من قبل") */
  D.todayTasks = function (all, ymd) {
    return (all || []).filter(function (t) {
      if (t.deleted_at || t.status === "dropped") return false;
      if (t.scheduled_date === ymd) return true;
      return !!t.scheduled_date && t.scheduled_date < ymd && (t.status === "todo" || t.status === "in_progress");
    }).sort(function (a, b) {
      var da = a.status === "done" ? 1 : 0, db = b.status === "done" ? 1 : 0;
      return da - db || (+a.priority || 2) - (+b.priority || 2) || String(a.created_at || "").localeCompare(String(b.created_at || ""));
    });
  };
  /* small number on the round button: what is left for today */
  D.taskBadge = function () {
    var b = document.querySelectorAll(".tfab-n"); if (!b.length || !D.db) return;
    D.db.all("tasks").then(function (all) {
      var left = D.todayTasks(all, today()).filter(function (t) { return t.status !== "done"; }).length;
      [].forEach.call(b, function (n) { n.textContent = left ? String(left) : ""; n.hidden = !left; });
    }).catch(function () {});
  };

  D.taskPanel = function (opener) {
    if (document.querySelector(".tp-wrap")) return;
    var ymd = today(), tasks = [], closing = false;
    var list = el("ul", { class: "tpl", role: "list" }), prog = el("span", { class: "tp-prog num" }), bar = el("i");
    var inp = el("input", { type: "text", id: "tpIn", maxlength: "120", placeholder: "ضيف مهمة لليوم…", "aria-label": "مهمة جديدة لليوم", enterkeyhint: "done", autocomplete: "off" });
    var star = false, starBtn = el("button", { class: "tp-star", type: "button", "aria-pressed": "false", "aria-label": "مهمة مهمّة", title: "مهمّة", onclick: function () { star = !star; starBtn.classList.toggle("on", star); starBtn.setAttribute("aria-pressed", String(star)); inp.focus(); } }, [D.icon("star", 18)]);
    var addBtn = el("button", { class: "tp-add", type: "submit", "aria-label": "أضف" }, [D.icon("plus", 20)]);
    var form = el("form", { class: "tp-form", onsubmit: function (e) { e.preventDefault(); add(); } }, [starBtn, inp, addBtn]);
    var panel = el("div", { class: "tp-panel", role: "dialog", "aria-modal": "true", "aria-label": "مهامك اليوم" }, [
      el("div", { class: "tp-head" }, [el("div", null, [el("h2", { text: "مهامك اليوم" }), prog]), el("button", { class: "tp-x", type: "button", "aria-label": "سد", onclick: close }, [D.icon("close", 18)])]),
      el("div", { class: "tp-bar", "aria-hidden": "true" }, [bar]), form, list,
      el("a", { class: "tp-all", href: "#/daily", onclick: function () { close(); } }, [el("span", { text: "كل المهام" }), D.icon("next", 14)])]);
    var wrap = el("div", { class: "tp-wrap" }, [el("div", { class: "tp-back", onclick: close }), panel]);
    document.body.appendChild(wrap);
    requestAnimationFrame(function () { wrap.classList.add("in"); });
    function key(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", key);
    function close() {
      if (closing) return; closing = true; document.removeEventListener("keydown", key);
      wrap.classList.remove("in"); wrap.classList.add("out");
      setTimeout(function () { wrap.remove(); D.taskBadge(); var h = location.hash || "#/"; if (/^#\/?(daily)?(\?|$)/.test(h) || h === "#/" || h === "") D.render(); if (opener && opener.focus) opener.focus(); }, 240);
    }
    function paint() {
      var done = tasks.filter(function (t) { return t.status === "done"; }).length;
      prog.textContent = tasks.length ? done + " من " + tasks.length + (done === tasks.length ? " — خلّصت كلشي 🎉" : "") : "ما عندك مهام لليوم";
      bar.style.width = (tasks.length ? Math.round(done / tasks.length * 100) : 0) + "%";
      list.replaceChildren.apply(list, tasks.length ? tasks.map(row) : [el("li", { class: "tp-empty", text: "اكتب فوق أول مهمة، واضغط Enter." })]);
    }
    function row(t) {
      var done = t.status === "done", old = t.scheduled_date && t.scheduled_date < ymd;
      var li = el("li", { class: "tpr" + (done ? " done" : "") + (+t.priority === 1 ? " imp" : ""), "data-id": t.id });
      var tick = el("button", { class: "tp-tick", type: "button", role: "checkbox", "aria-checked": String(done), "aria-label": (done ? "رجّع " : "خلّصت ") + t.title }, [D.icon("check", 16)]);
      tick.addEventListener("click", function () {
        var now = t.status !== "done"; tick.disabled = true;
        li.classList.toggle("done", now); li.classList.add("pop"); tick.setAttribute("aria-checked", String(now));
        try { if (now && navigator.vibrate) navigator.vibrate(10); } catch (e) {}
        D.db.update("tasks", t.id, now ? { status: "done", completion_pct: 100 } : { status: "todo", completion_pct: 0 }).then(function () {
          t.status = now ? "done" : "todo"; t.completion_pct = now ? 100 : 0;
          setTimeout(function () { tasks = D.todayTasks(tasks, ymd); paint(); }, 380);
        }).catch(function (x) { tick.disabled = false; li.classList.toggle("done", !now); D.toast(D.friendly(x, "ما انحفظ"), true); });
      });
      var st = el("button", { class: "tp-rstar" + (+t.priority === 1 ? " on" : ""), type: "button", "aria-pressed": String(+t.priority === 1), "aria-label": "مهمّة: " + t.title }, [D.icon("star", 16)]);
      st.addEventListener("click", function () {
        var p = +t.priority === 1 ? 2 : 1;
        D.db.update("tasks", t.id, { priority: p }).then(function () { t.priority = p; tasks = D.todayTasks(tasks, ymd); paint(); }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظ"), true); });
      });
      li.append(tick, el("span", { class: "tp-t" }, [el("span", { text: t.title }), old && !done ? el("small", { class: "tp-old", text: "من " + D.shortDate(t.scheduled_date) }) : null].filter(Boolean)), st);
      return li;
    }
    function add() {
      var v = inp.value.trim(); if (!v) return inp.focus();
      addBtn.disabled = true;
      D.db.insert("tasks", { title: v, scheduled_date: ymd, priority: star ? 1 : 2, category: "personal", status: "todo" }).then(function (r) {
        addBtn.disabled = false; inp.value = ""; star = false; starBtn.classList.remove("on"); starBtn.setAttribute("aria-pressed", "false");
        tasks.push(r); tasks = D.todayTasks(tasks, ymd); paint();
        var n = list.querySelector('[data-id="' + r.id + '"]'); if (n) n.classList.add("new");
        inp.focus();
      }).catch(function (x) { addBtn.disabled = false; D.toast(D.friendly(x, "ما انضافت"), true); });
    }
    list.appendChild(el("li", { class: "tp-empty", text: "لحظة…" }));
    D.db.all("tasks").then(function (all) { tasks = D.todayTasks(all, ymd); paint(); }).catch(function (x) { list.replaceChildren(el("li", { class: "tp-empty", text: D.friendly(x, "ما تحمّلت المهام") })); });
    setTimeout(function () { if (!("ontouchstart" in W)) inp.focus(); }, 260);
  };
})(window);
