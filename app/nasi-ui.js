/* نرتّبها «ناسي وأهلي»: keep in touch with family, relatives and friends; small debts per person; Iraqi-dialect report.
   Nothing is created unless the user adds it. The app cannot see the phone's call log, so a contact counts only when the user taps it. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, N = D.nasi;

  function load() {
    var from = D.addDays(D.now().ymd, -70);
    return Promise.all([D.db.all("contacts"), D.db.all("contact_logs", { gte: ["logged_on", from] }), D.db.all("debts").catch(function () { return []; }), D.db.all("debt_payments").catch(function () { return []; })]).then(function (r) {
      return { contacts: r[0], logs: r[1], debts: r[2], pays: r[3], today: D.now().ymd };
    });
  }
  D.nasiLoad = load;
  var RANK = { late: 0, today: 1, soon: 2, later: 3, free: 4, paused: 5 };
  function sorted(d, list) {
    return list.map(function (c) { return { c: c, s: N.status(c, d.logs, d.today) }; }).sort(function (a, b) {
      return RANK[a.s.state] - RANK[b.s.state] || (b.s.lateDays || 0) - (a.s.lateDays || 0) || (a.s.days || 0) - (b.s.days || 0) || a.c.name.localeCompare(b.c.name, "ar");
    });
  }
  function initial(name) { var t = String(name || "").replace(/^(أم|ام|أبو|ابو|بنت|ابن)\s+/, "").trim(); return (t || name || "؟").charAt(0); }
  function haptic() { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {} }
  function waNum(p) { return String(p || "").replace(/^\+/, ""); }
  D.nasiPhone = function (raw) {
    var v = String(raw || "").trim(); if (!v) return { ok: true, value: null };
    var iq = D.authx && D.authx.normPhone(v); if (iq) return { ok: true, value: iq };
    var s = (D.authx ? D.authx.latin(v) : v).replace(/[\s\u00a0\-().\u200e\u200f]/g, "");
    return /^\+?\d{6,15}$/.test(s) ? { ok: true, value: s } : { ok: false, msg: "الرقم مو واضح. اكتبه مثل: 07801234567" };
  };

  /* ---------- the satisfying part: tap ✓ → burst + warm bar refills + a note panel ---------- */
  function burst(btn) {
    if (D.reduceMotion()) return;
    var b = el("span", { class: "burst", "aria-hidden": "true" });
    for (var i = 0; i < 10; i++) { var s = el("i"); s.style.setProperty("--a", (i * 36) + "deg"); s.style.setProperty("--d", (22 + (i % 3) * 7) + "px"); b.appendChild(s); }
    btn.appendChild(b); setTimeout(function () { b.remove(); }, 750);
  }
  function logContact(c, d, kind, note) {
    var today = d.today, prev = c.last_contact_on || null, prevSnooze = c.snooze_until || null;
    return D.db.insert("contact_logs", { contact_id: c.id, kind: kind, logged_on: today, note: note || null }).then(function (row) {
      d.logs.unshift(row); row._prev = prev; row._prevSnooze = prevSnooze;
      if (kind === "postpone") return row;
      return D.db.update("contacts", c.id, { last_contact_on: today, snooze_until: null }).then(function () { c.last_contact_on = today; c.snooze_until = null; return row; });
    });
  }
  function undoLog(c, d, row) {
    return D.db.remove("contact_logs", row.id).then(function () {
      d.logs = d.logs.filter(function (l) { return l.id !== row.id; });
      if (row.kind === "postpone") return D.db.update("contacts", c.id, { snooze_until: row._prevSnooze || null }).then(function () { c.snooze_until = row._prevSnooze || null; });
      /* back to what it was before this tap (older contacts may be outside the loaded window) */
      var last = row._prev || null; d.logs.forEach(function (l) { if (l.contact_id === c.id && l.kind !== "postpone" && (!last || l.logged_on > last)) last = l.logged_on; });
      return D.db.update("contacts", c.id, { last_contact_on: last }).then(function () { c.last_contact_on = last; });
    });
  }

  /* one person card. onChange() repaints totals around it. */
  function card(c, d, onChange, opts) {
    opts = opts || {};
    var ci = N.CIRCLES[c.circle] || N.CIRCLES.relatives, ch = N.CHANNELS[c.channel] || N.CHANNELS.call;
    var art = el("article", { class: "pc k-" + ci.color, "data-id": c.id }), body = el("div", { class: "pc-row" }), after = el("div", { class: "pc-after", hidden: true });
    function paint(flash) {
      var s = N.status(c, d.logs, d.today);
      art.className = "pc k-" + ci.color + " st-" + s.state + (flash ? " glow" : "");
      art.dataset.state = s.state;
      var done = el("button", { class: "pc-done", type: "button", "aria-label": ch.done + " على " + c.name, title: ch.done }, [D.icon(s.state !== "paused" && s.since === 0 ? "check" : ch.icon, 20)]);
      if (s.since === 0) done.classList.add("did");
      done.addEventListener("click", function () { mark(done); });
      var acts = [];
      if (c.phone && !opts.mini) {
        acts.push(el("a", { class: "pc-ic", href: "tel:" + c.phone, "aria-label": "اتصل على " + c.name }, [D.icon("phone", 18)]));
        if (/^\+?\d{8,15}$/.test(c.phone)) acts.push(el("a", { class: "pc-ic wa", href: "https://wa.me/" + waNum(c.phone), target: "_blank", rel: "noopener", "aria-label": "واتساب " + c.name }, [D.icon("chat", 18)]));
      }
      if (N.isDue(s) && !opts.mini) acts.push(el("button", { class: "pc-ic later", type: "button", "aria-label": "أجّل " + c.name, title: "أجّل", onclick: postpone }, [D.icon("clock", 18)]));
      if (s.state !== "paused") acts.push(done);
      art.classList.toggle("many", acts.length > 2);
      var warm = s.state === "paused" || s.state === "free" ? null : el("div", { class: "pc-warm", "aria-hidden": "true" }, [el("i", { style: "--w:" + (s.state === "late" ? 0 : Math.max(.06, s.warm || 0)).toFixed(2) })]);
      body.replaceChildren(
        el("a", { class: "pc-main", href: "#/nasi/" + c.id }, [el("span", { class: "pc-av", "aria-hidden": "true", text: initial(c.name) }),
          el("span", { class: "pc-txt" }, [el("span", { class: "pc-n" }, [el("b", { text: c.name }), c.relation ? el("span", { class: "pc-rel", text: c.relation }) : null]), el("span", { class: "pc-when" }, [el("span", { class: "pc-pill " + N.pill(s, c).cls, text: N.pill(s, c).text }), el("span", { class: "pc-sub", text: (s.state === "paused" ? "" : (c.every_days ? N.cadenceLabel(c.every_days) + " · " : "")) + N.lastText(s) })])])]),
        el("div", { class: "pc-act" }, acts));
      if (warm) body.appendChild(warm);
      if (flash) setTimeout(function () { art.classList.remove("glow"); }, 1200);
    }
    function mark(btn) {
      if (btn.disabled) return; btn.disabled = true; haptic(); btn.classList.add("pop", "did"); btn.replaceChildren(D.icon("check", 20)); burst(btn);
      var t0 = Date.now();
      logContact(c, d, c.channel || "call").then(function (row) {
        /* let the pop + burst finish before the card repaints */
        setTimeout(function () { paint(true); onChange && onChange(); notePanel(row); }, Math.max(0, (D.reduceMotion() ? 0 : 520) - (Date.now() - t0)));
      }).catch(function (x) { btn.disabled = false; btn.classList.remove("pop"); D.toast(D.friendly(x, "ما انحفظ"), true); });
    }
    function chips(list, input) {
      return el("div", { class: "chips sm-chips" }, list.map(function (t) { return el("button", { class: "chip", type: "button", text: t, onclick: function (e) { input.value = t; [].forEach.call(e.target.parentNode.children, function (b) { b.classList.toggle("on", b === e.target); }); input.focus(); } }); }));
    }
    function close() { after.classList.add("out"); setTimeout(function () { after.hidden = true; after.classList.remove("out"); after.textContent = ""; }, 220); }
    function notePanel(row) {
      var g = N.g(c), inp = el("input", { type: "text", maxlength: "200", placeholder: "شلون كان" + (g.h === "ها" ? "ت" : "") + "؟ (اختياري)", "aria-label": "ملاحظة عن الاتصال" });
      after.replaceChildren(el("div", { class: "pc-ok" }, [D.icon("check", 16), el("span", { text: "انحسب ✓ " + (N.CHANNELS[row.kind] || ch).done + " اليوم" })]), chips(N.NOTE_CHIPS, inp), inp,
        el("div", { class: "pc-btns" }, [el("button", { class: "btn primary sm", type: "button", text: "احفظ الملاحظة", onclick: function () {
          var v = inp.value.trim(); if (!v) return close();
          D.db.update("contact_logs", row.id, { note: v }).then(function () { row.note = v; D.toast("انحفظت الملاحظة"); close(); }).catch(function (x) { D.toast(D.friendly(x, "ما انحفظت"), true); });
        } }), el("button", { class: "btn quiet sm", type: "button", text: "بدون ملاحظة", onclick: close }),
          el("button", { class: "btn quiet sm undo", type: "button", text: "تراجع", onclick: function () { undoLog(c, d, row).then(function () { close(); paint(); onChange && onChange(); D.toast("رجّعتها"); }).catch(function (x) { D.toast(D.friendly(x, "ما رجعت"), true); }); } })]));
      after.hidden = false;
    }
    function postpone() {
      var inp = el("input", { type: "text", maxlength: "200", placeholder: "السبب (اختياري)", "aria-label": "سبب التأجيل" }), days = 1;
      var dchips = el("div", { class: "chips sm-chips", role: "radiogroup", "aria-label": "لمتى" }, [[1, "باچر"], [3, "بعد ٣ أيام"], [7, "أسبوع"]].map(function (x) {
        return el("button", { class: "chip" + (x[0] === 1 ? " on" : ""), type: "button", role: "radio", "aria-checked": String(x[0] === 1), text: x[1], onclick: function (e) { days = x[0]; [].forEach.call(dchips.children, function (b) { var on = b === e.target; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }); } });
      }));
      after.replaceChildren(el("div", { class: "pc-ok late" }, [D.icon("clock", 16), el("span", { text: "ماكو مشكلة. نذكّرك شوكت؟" })]), chips(N.LATE_CHIPS, inp), inp, dchips,
        el("div", { class: "pc-btns" }, [el("button", { class: "btn primary sm", type: "button", text: "أجّل", onclick: function (e) {
          e.target.disabled = true; var until = D.addDays(d.today, days);
          logContact(c, d, "postpone", inp.value.trim() || null).then(function () { return D.db.update("contacts", c.id, { snooze_until: until }); }).then(function () { c.snooze_until = until; close(); paint(true); onChange && onChange(); D.toast("أجّلته لـ" + (days === 1 ? "باچر" : D.shortDate(until))); }).catch(function (x) { e.target.disabled = false; D.toast(D.friendly(x, "ما تأجّل"), true); });
        } }), el("button", { class: "btn quiet sm", type: "button", text: "إلغاء", onclick: close })]));
      after.hidden = false; inp.focus();
    }
    art.appendChild(body); art.appendChild(after); paint(opts.flash);
    return art;
  }
  D.nasiCard = card;

  function ring(pct) {
    var R = 26, C = 2 * Math.PI * R, ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 64 64"); svg.setAttribute("width", "64"); svg.setAttribute("height", "64"); svg.setAttribute("aria-hidden", "true");
    [["nr-bg", C], ["nr-fg", C * (pct || 0) / 100]].forEach(function (x) { var k = document.createElementNS(ns, "circle"); k.setAttribute("cx", "32"); k.setAttribute("cy", "32"); k.setAttribute("r", String(R)); k.setAttribute("fill", "none"); k.setAttribute("stroke-width", "7"); k.setAttribute("class", x[0]); if (x[0] === "nr-fg") { k.setAttribute("stroke-linecap", "round"); k.setAttribute("stroke-dasharray", x[1].toFixed(1) + " " + C.toFixed(1)); k.setAttribute("transform", "rotate(-90 32 32)"); } svg.appendChild(k); });
    return svg;
  }

  function reportBox(d, which) {
    var host = el("section", { class: "card nasi-rep", "aria-label": "التقرير" }), P = N.periods(d.today), cur = which || "two";
    function draw() {
      var r = N.report(d.contacts, d.logs, P[cur][0], P[cur][1], d.today);
      var tabs = el("div", { class: "seg seg3", role: "tablist" }, [["two", "آخر أسبوعين"], ["month", "هالشهر"], ["last", "الشهر الماضي"]].map(function (x) {
        return el("button", { class: "seg-b" + (cur === x[0] ? " on" : ""), type: "button", role: "tab", "aria-selected": String(cur === x[0]), text: x[1], onclick: function () { cur = x[0]; draw(); } });
      }));
      host.replaceChildren(el("div", { class: "blk-h" }, [el("h2", { class: "h2", text: "التقرير" }), r.score !== null ? el("b", { class: "num nasi-score", text: r.score + "%" }) : null]), tabs,
        el("p", { class: "nasi-head", text: r.headline }),
        r.lines.length ? el("ul", { class: "nasi-lines" }, r.lines.map(function (l) { return el("li", { class: "nl " + l.kind + " k-" + N.CIRCLES[l.circle].color }, [el("i", { class: "nl-dot", "aria-hidden": "true" }), el("a", { href: "#/nasi/" + l.id, text: l.text })]); }))
          : el("p", { class: "muted small", text: "ضيف ناسك وحدد شكد تتواصل وياهم، وأنا أحسبلك." }));
    }
    draw(); return host;
  }

  /* birthdays and occasions, and soft suggestions: one line each, one tap to log it, one tap to put it off */
  function specials(d, within) { var l = N.special(d.contacts, d.today, within); return l.length ? [el("section", { class: "card nasi-soft", id: "nasiSpecial" }, [el("h2", { class: "h2", text: "مناسبات قريبة" }), el("ul", { class: "nasi-lines" }, l.map(function (x) { return el("li", { class: "nl k-" + (N.CIRCLES[x.c.circle] || N.CIRCLES.relatives).color }, [D.icon("sparkle", 16), el("a", { href: "#/nasi/" + x.id, text: x.text })]); }))])] : []; }
  function softLine(x, d) {
    var li = el("li", { class: "nl k-" + (N.CIRCLES[x.c.circle] || N.CIRCLES.relatives).color }, [el("i", { class: "nl-dot", "aria-hidden": "true" }), el("a", { href: "#/nasi/" + x.id, text: x.text }),
      el("button", { class: "btn secondary sm", type: "button", text: "تواصلت ✓", "aria-label": "تواصلت ويّا " + x.c.name, onclick: function (e) { e.target.disabled = true; logContact(x.c, d, x.c.channel || "call").then(function (row) { D.toastUndo("انحسب ✓", function () { return undoLog(x.c, d, row); }); D.render(); }).catch(function (er) { e.target.disabled = false; D.toast(D.friendly(er, "ما انحفظ"), true); }); } }),
      el("button", { class: "btn quiet sm", type: "button", text: "بعدين", "aria-label": "ذكّرني ب" + x.c.name + " بعدين", onclick: function () { D.db.update("contacts", x.c.id, { snooze_until: D.addDays(d.today, 14) }).then(function () { D.toast("تمام، بعد أسبوعين"); D.render(); }).catch(function (er) { D.toast(D.friendly(er, "ما انحفظ"), true); }); } })]);
    return li;
  }

  /* ---------- main page ---------- */
  D.nasiView = function (p, q) {
    q = q || {};
    return load().then(function (d) {
      var root = el("div", { class: "page-in nasi" }), sumHost = el("div"), colsHost = el("div"), repHost = el("div"), filter = N.CIRCLES[q.c] ? q.c : "all";
      root.appendChild(el("div", { class: "nasi-top" }, [el("div", null, [el("h1", { text: "ناسي وأهلي" }), el("p", { class: "muted", text: "لا تصير ناسي لناسك." })]),
        el("a", { class: "btn primary sm", href: "#/nasi/new" + (filter !== "all" ? "?c=" + filter : ""), id: "nasiAdd" }, [D.icon("plus", 18), document.createTextNode(" ضيف شخص")])]));
      function summary() {
        var active = d.contacts.filter(function (c) { return !c.paused; }), st = active.map(function (c) { return N.status(c, d.logs, d.today); });
        var late = st.filter(function (s) { return s.state === "late"; }).length, due = st.filter(function (s) { return s.state === "today"; }).length;
        var P = N.periods(d.today), r = N.report(d.contacts, d.logs, P.month[0], P.month[1], d.today), ds = N.debtSummary(d.debts, d.pays);
        sumHost.replaceChildren(el("section", { class: "card nasi-sum" }, [
          el("div", { class: "nr", role: "img", "aria-label": r.score === null ? "ما أكو قياس بعد" : "هالشهر " + r.score + "٪" }, [ring(r.score || 0), el("b", { class: "num", text: r.score === null ? "—" : r.score + "%" })]),
          el("div", { class: "grow" }, [el("div", { class: "nasi-big", text: r.expected ? "هالشهر وصلت " + r.done + " من " + r.expected : active.length ? "كلشي بداية، اضغط ✓ أول ما تتواصل" : "ضيف أول شخص" }),
            el("div", { class: "chips nasi-pills" }, [late ? el("span", { class: "tag wait", text: "ينطرون سلامك " + late }) : null, due ? el("span", { class: "tag wait", text: "دورهم اليوم " + due }) : null, !late && !due && active.length ? el("span", { class: "tag ok", text: "ما أحد ينطرك اليوم 💚" }) : null]),
            ds.owedToMe || ds.iOwe ? el("div", { class: "nasi-debt small" }, [D.icon("cash", 16), el("span", { text: " إلك بذمة الناس " }), D.mnum(ds.owedToMe, "inc"), el("span", { text: " · عليك " }), D.mnum(ds.iOwe, "exp"), el("span", { text: " د.ع" })]) : null])]));
      }
      function cols() {
        if (!d.contacts.length) {
          colsHost.replaceChildren(el("section", { class: "empty nasi-empty" }, [el("span", { class: "nasi-emoji", "aria-hidden": "true", text: "🤍" }), el("p", { class: "nasi-steps-t", text: "ثلاث خطوات بس:" }),
            el("ol", { class: "nasi-steps" }, [el("li", { text: "ضيف الشخص (أمك، خالك، صديقك…)" }), el("li", { text: "اختار شكد تريد تتواصل وياه" }), el("li", { text: "اضغط ✓ كل ما تتصل أو تزوره" })]),
            el("div", { class: "chips" }, ["أمي", "أبوي", "أخوي", "أختي", "خالي", "عمي", "صديق"].map(function (r) { var circ = N.RELATIONS.family.indexOf(r) >= 0 ? "family" : N.RELATIONS.relatives.indexOf(r) >= 0 ? "relatives" : "friends"; return el("a", { class: "chip", href: "#/nasi/new?c=" + circ + "&r=" + encodeURIComponent(r), text: "+ " + r }); }))]));
          return;
        }
        var all = sorted(d, d.contacts), waiting = all.filter(function (x) { return N.isDue(x.s); }), paused = all.filter(function (x) { return x.s.state === "paused"; });
        var rest = all.filter(function (x) { return !N.isDue(x.s) && x.s.state !== "paused"; });
        /* 1) who is waiting for you today (all circles together, most late first) */
        var due = el("section", { class: "nasi-due", "aria-label": "ينطرون اتصالك" }, [el("div", { class: "nasi-sh" }, [el("h2", { class: "h2", text: "ينطرون اتصالك" }), waiting.length ? el("b", { class: "num nasi-cn", text: String(waiting.length) }) : null]),
          waiting.length ? el("div", { class: "pc-list" }, waiting.map(function (x) { return card(x.c, d, refresh, { flash: q.new === x.c.id }); })) : el("p", { class: "nasi-allgood", text: "ما أحد ينطرك اليوم، عفية 💚" })]);
        var softs = specials(d, 7), sug = N.suggest(d.contacts, d.logs, d.today, 3);
        if (sug.length) softs.push(el("section", { class: "card nasi-soft", id: "nasiSuggest" }, [el("h2", { class: "h2", text: "إذا صارلك مجال" }), el("ul", { class: "nasi-lines" }, sug.map(function (x) { return softLine(x, d); }))]));
        /* 2) everyone else, by circle */
        var seg = el("div", { class: "seg seg4 nasi-seg", role: "tablist", "aria-label": "المجموعة" }, [["all", "الكل"]].concat(N.CIRCLE_ORDER.map(function (k) { return [k, N.CIRCLES[k].label]; })).map(function (x) {
          return el("button", { class: "seg-b" + (filter === x[0] ? " on" : ""), type: "button", role: "tab", "aria-selected": String(filter === x[0]), text: x[1], onclick: function () { filter = x[0]; cols(); } });
        }));
        var wrap = el("div", { class: "nasi-cols" + (filter !== "all" ? " one" : "") });
        N.CIRCLE_ORDER.forEach(function (k) {
          var ci = N.CIRCLES[k], list = rest.filter(function (x) { return (N.CIRCLES[x.c.circle] ? x.c.circle : "relatives") === k; });
          var total = d.contacts.filter(function (c) { return (N.CIRCLES[c.circle] ? c.circle : "relatives") === k; }).length;
          var col = el("section", { class: "nasi-col k-" + ci.color + (filter !== "all" && filter !== k ? " off" : ""), "data-c": k, "aria-label": ci.label }, [
            el("div", { class: "nasi-ch" }, [el("span", { class: "cbadge k-" + ci.color }, [D.icon(ci.icon, 16)]), el("h3", { class: "h2", text: ci.label }), el("b", { class: "num nasi-cn", text: String(total) }), el("a", { class: "plan-add", href: "#/nasi/new?c=" + k, "aria-label": "ضيف " + ci.label }, [D.icon("plus", 16)])]),
            list.length ? el("div", { class: "pc-list" }, list.map(function (x) { return card(x.c, d, refresh, { flash: q.new === x.c.id }); }))
              : el("p", { class: "muted small nasi-none", text: total ? "كلهم فوك بـ «ينطرون اتصالك» أو موقّفين." : k === "family" ? "ضيف أهلك هنا." : k === "relatives" ? "الأعمام والأخوال والأقارب." : "أصدقائك وزملائك." })]);
          wrap.appendChild(col);
        });
        var kids = [due].concat(softs, [el("div", { class: "nasi-sh nasi-sh2" }, [el("h2", { class: "h2", text: "كل ناسك" })]), seg, wrap]);
        /* 3) paused people, tucked away */
        if (paused.length) kids.push(el("details", { class: "nasi-paused" }, [el("summary", null, [el("span", { text: "موقّفين مؤقتاً" }), el("b", { class: "num nasi-cn", text: String(paused.length) })]),
          el("div", { class: "pc-list" }, paused.map(function (x) { return card(x.c, d, refresh, {}); }))]));
        kids.push(el("p", { class: "nasi-legend small muted" }, [el("i", { class: "lg-bar", "aria-hidden": "true" }), document.createTextNode(" الشريط يبرد كل ما طوّلت، ويرجع يمتلي لمن تضغط ✓.")]));
        colsHost.replaceChildren.apply(colsHost, kids);
      }
      function refresh() { summary(); repHost.replaceChildren(reportBox(d)); }
      root.appendChild(sumHost); root.appendChild(colsHost); root.appendChild(repHost);
      summary(); cols(); if (d.contacts.length) repHost.appendChild(reportBox(d, q.r && { two: 1, month: 1, last: 1 }[q.r] ? q.r : N.reportDue(d.today) || "two"));
      root.appendChild(el("p", { class: "muted small center nasi-priv", text: "التطبيق ما يشوف سجل مكالماتك. التواصل ينحسب بس لمن تضغط ✓. أسماءهم تبقى بحسابك بس." }));
      return root;
    });
  };

  /* ---------- add / edit form ---------- */
  function form(c, onSave, d) {
    var f = { circle: c.circle || "relatives", relation: c.relation || "", every: c.every_days === undefined ? 7 : (c.every_days || 0), channel: c.channel || "call" };
    var name = el("input", { type: "text", id: "nName", maxlength: "60", value: c.name || "", placeholder: "مثلاً: أم محمد، خالي أبو علي، أحمد", autocomplete: "off" });
    var rel = el("input", { type: "text", id: "nRel", maxlength: "30", value: f.relation, placeholder: "أو اكتبها", "aria-label": "صلة القرابة" });
    var phone = el("input", { type: "tel", id: "nPhone", inputmode: "tel", dir: "ltr", value: c.phone || "", placeholder: "07801234567", autocomplete: "off" });
    var occ = el("input", { type: "text", id: "nOcc", maxlength: "40", value: c.occasion || "", placeholder: "مثال: ذكرى زواجهم" }), occOn = el("input", { type: "date", id: "nOccOn", past: "90", value: c.occasion_on || "", "aria-label": "تاريخ المناسبة" });
    var bday = el("input", { type: "date", id: "nBday", past: "100", value: c.birthday || "", "aria-label": "عيد الميلاد" }), note = el("input", { type: "text", id: "nNote", maxlength: "200", value: c.note || "", placeholder: "اختياري" });
    var circ = el("div", { class: "nasi-circ", role: "radiogroup", "aria-label": "المجموعة" }), relChips = el("div", { class: "chips sm-chips" }), cad = el("div", { class: "chips", role: "radiogroup", "aria-label": "شكد تتواصل" }), chan = el("div", { class: "seg seg3", role: "radiogroup", "aria-label": "شلون تتواصل" });
    function radio(host, items, cur, set, cls) {
      host.replaceChildren.apply(host, items.map(function (x) { var on = x[0] === cur; return el("button", { class: (cls || "chip") + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on), "data-v": String(x[0]), onclick: function () { set(x[0]); } }, x[2] ? [x[2], el("span", { text: x[1] })] : [document.createTextNode(x[1])]); }));
    }
    function paint() {
      radio(circ, N.CIRCLE_ORDER.map(function (k) { return [k, N.CIRCLES[k].label, el("span", { class: "cbadge k-" + N.CIRCLES[k].color }, [D.icon(N.CIRCLES[k].icon, 18)])]; }), f.circle, function (v) { f.circle = v; paint(); }, "nc");
      relChips.replaceChildren.apply(relChips, N.RELATIONS[f.circle].map(function (r) { return el("button", { class: "chip" + (rel.value === r ? " on" : ""), type: "button", text: r, onclick: function () { rel.value = rel.value === r ? "" : r; paint(); } }); }));
      radio(cad, N.CADENCES, f.every, function (v) { f.every = v; paint(); });
      radio(chan, Object.keys(N.CHANNELS).map(function (k) { return [k, N.CHANNELS[k].label]; }), f.channel, function (v) { f.channel = v; paint(); }, "seg-b");
    }
    rel.addEventListener("input", paint); paint();
    var box = el("div", { class: "msgbox" }), btn = el("button", { class: "btn primary block", type: "button", id: "nSave", text: c.id ? "احفظ التعديل" : "ضيفه" });
    btn.addEventListener("click", function () {
      var nm = name.value.trim(); if (!nm) { D.msg(box, "اكتب الاسم", true); return name.focus(); }
      var ph = D.nasiPhone(phone.value); if (!ph.ok) { D.msg(box, ph.msg, true); return phone.focus(); }
      var row = { name: nm, circle: f.circle, relation: rel.value.trim() || null, every_days: f.every || null, channel: f.channel, phone: ph.value, birthday: bday.value || null, note: note.value.trim() || null };
      if (!!occ.value.trim() !== !!occOn.value) { D.msg(box, "اكتب المناسبة وتاريخها سوا، أو اتركهم فارغين.", true); return; }
      if (occ.value.trim() || c.occasion) { row.occasion = occ.value.trim() || null; row.occasion_on = occOn.value || null; }
      btn.disabled = true; D.msg(box, "");
      onSave(row).catch(function (x) { btn.disabled = false; D.msg(box, D.friendly(x, "ما انحفظ"), true); });
    });
    function fld(label, node, id) { return el("div", null, [el("label", { for: id || null, text: label }), node]); }
    return el("div", { class: "stack nasi-form" }, [fld("الاسم", name, "nName"), el("div", null, [el("label", { text: "منو هو إلك؟" }), circ]), el("div", null, [el("label", { for: "nRel", text: "صلة القرابة" }), relChips, rel]),
      el("div", null, [el("label", { text: "شكد تريد تتواصل وياه؟" }), cad]), el("div", null, [el("label", { text: "شلون عادةً؟" }), chan]),
      el("details", { class: "nasi-more" }, [el("summary", { text: "الهاتف وعيد الميلاد والمناسبات (اختياري)" }), el("div", { class: "stack" }, [fld("رقم الهاتف (حتى تتصل بضغطة)", phone, "nPhone"), fld("عيد الميلاد", bday, "nBday"), fld("مناسبة ثانية", occ, "nOcc"), fld("تاريخ المناسبة", occOn, "nOccOn"), fld("ملاحظة", note, "nNote")])]),
      box, btn]);
  }
  D.nasiNewView = function (p, q) {
    q = q || {};
    var c = { circle: N.CIRCLES[q.c] ? q.c : "family", relation: q.r || "" };
    if (c.relation && N.RELATIONS.family.indexOf(c.relation) < 0 && N.RELATIONS.relatives.indexOf(c.relation) >= 0) c.circle = "relatives";
    if (c.relation === "أمي" || c.relation === "أبوي") c.every_days = 3;
    return el("div", { class: "page-in" }, [el("h1", { text: "شخص جديد" }), el("p", { class: "muted", text: "اكتب الاسم مثل ما تناديه. الرقم اختياري." }),
      el("section", { class: "card" }, [form(c, function (row) { return D.db.insert("contacts", row).then(function (r) { D.toast("انضاف " + r.name + " 💚"); D.go("/nasi?new=" + r.id + "&c=" + r.circle); }); })])]);
  };

  /* ---------- one person: card, history with notes, debts, pause, edit, delete ---------- */
  D.nasiPersonView = function (p) {
    return load().then(function (d) {
      var c = d.contacts.filter(function (x) { return x.id === p.id; })[0];
      if (!c) return el("div", { class: "page-in" }, [el("h1", { text: "ما لگيته" }), el("p", { class: "muted", text: "يمكن انحذف." }), el("a", { class: "btn secondary", href: "#/nasi", text: "رجوع لـ ناسي وأهلي" })]);
      var root = el("div", { class: "page-in nasi-person" }), histHost = el("div"), debtHost = el("div");
      root.appendChild(el("h1", { text: c.name }));
      root.appendChild(card(c, d, function () { hist(); }, {}));
      function hist() {
        var mine = d.logs.filter(function (l) { return l.contact_id === c.id; }).sort(function (a, b) { return a.logged_on < b.logged_on ? 1 : a.logged_on > b.logged_on ? -1 : String(b.created_at) < String(a.created_at) ? -1 : 1; });
        histHost.replaceChildren(el("section", { class: "card" }, [el("h2", { class: "h2", text: "السجل والملاحظات" }),
          mine.length ? el("ul", { class: "nasi-hist" }, mine.slice(0, 30).map(function (l) {
            var k = l.kind === "postpone" ? { label: "تأجيل", icon: "clock" } : N.CHANNELS[l.kind] || N.CHANNELS.call;
            return el("li", { class: "nh " + (l.kind === "postpone" ? "pp" : "") }, [el("span", { class: "nh-ic" }, [D.icon(k.icon, 16)]), el("div", { class: "grow" }, [el("div", { class: "t" }, [el("b", { text: k.label }), el("span", { class: "muted small nh-d", text: D.shortDate(l.logged_on) })]), l.note ? el("div", { class: "nh-note", text: l.note }) : null])]);
          })) : el("p", { class: "muted small", text: "لسه ما سجلت تواصل. اضغط ✓ فوق أول ما تتصل." })]));
      }
      var newDebt = D.once(), payOnce = {};      // kept here: debts() redraws the forms
      function debts() {
        var mine = d.debts.filter(function (x) { return x.contact_id === c.id && !x.deleted_at; }), sm = N.debtSummary(d.debts, d.pays, c.id);
        var dir = "owed_to_me", amt = D.amount.field(el("input", { type: "text", inputmode: "numeric", class: "num", id: "dAmt", placeholder: "المبلغ", "aria-label": "المبلغ" })), dnote = el("input", { type: "text", maxlength: "120", placeholder: "على شنو؟ (اختياري)", "aria-label": "ملاحظة الدين" }), dbox = el("div");
        var dseg = el("div", { class: "seg", role: "radiogroup" }); function ds() { dseg.replaceChildren.apply(dseg, [["owed_to_me", "إلي عنده"], ["i_owe", "إله عليّ"]].map(function (x) { return el("button", { class: "seg-b" + (dir === x[0] ? " on" : ""), type: "button", role: "radio", "aria-checked": String(dir === x[0]), text: x[1], onclick: function () { dir = x[0]; ds(); } }); })); } ds();
        var add = el("details", { class: "nasi-more" }, [el("summary", { text: "+ سجّل دين" }), el("div", { class: "stack" }, [dseg, amt, dnote, dbox, el("button", { class: "btn primary sm", type: "button", id: "dSave", text: "احفظ الدين", onclick: function (e) {
          var v = amt.num(); if (!(v > 0)) { D.msg(dbox, amt.bad() || "اكتب المبلغ", true); return amt.focus(); }
          e.target.disabled = true;
          newDebt.insert("debts", { name: "دين — " + c.name, direction: dir, kind: "debt", principal: v, contact_id: c.id, note: dnote.value.trim() || null, opened_on: d.today }).then(function (r) { d.debts.unshift(r); D.toast("انسجل الدين"); debts(); }).catch(function (x) { e.target.disabled = false; D.msg(dbox, D.saveErr(x), true); });
        } })])]);
        var rows = mine.map(function (x) {
          var left = N.debtLeft(x, d.pays), closed = x.is_closed || left <= 0, li = el("li", { class: "row debt" + (closed ? " closed" : "") });
          var pay = D.amount.field(el("input", { type: "text", inputmode: "numeric", class: "num amt-sm", placeholder: "شكد رجع؟", "aria-label": "مبلغ التسديد" }));
          li.append.apply(li, [el("span", { class: "cbadge " + (x.direction === "owed_to_me" ? "k-sage" : "k-coral") }, [D.icon("cash", 16)]),
            el("div", { class: "grow" }, [el("div", { class: "t", text: (x.direction === "owed_to_me" ? "إلك عنده" : "عليك إله") + (x.note ? " · " + x.note : "") }), closed ? el("div", { class: "m", text: "انسدّ ✓" }) : D.mtext(function (f) { return "باقي " + f(left) + " من " + f(x.principal); }, "div", { class: "m num" })]),
            closed ? null : el("div", { class: "debt-pay" }, [pay, el("button", { class: "btn secondary sm", type: "button", text: "سدّد", onclick: function (e) {
              var v = pay.num(); if (!(v > 0)) return D.toast(pay.bad() || "اكتب المبلغ", true); if (v > left) return D.toast("أكثر من الباقي (" + D.fmt(left) + ")", true);
              e.target.disabled = true;
              (payOnce[x.id] = payOnce[x.id] || D.once()).insert("debt_payments", { debt_id: x.id, amount: v, paid_on: d.today }).then(function (r) { d.pays.push(r); if (v === left) return D.db.update("debts", x.id, { is_closed: true }).then(function () { x.is_closed = true; D.toast("انسدّ الدين كله 🎉"); }, function () { D.toast("انسجل التسديد كله"); });      // the payment is saved: never offer it again
                D.toast("انسجل التسديد"); }).then(debts).catch(function (er) { e.target.disabled = false; D.toast(D.saveErr(er), true); });
            } })])].filter(Boolean));
          return li;
        });
        debtHost.replaceChildren(el("section", { class: "card", id: "nasiDebts" }, [el("h2", { class: "h2", text: "الديون ويّا " + c.name }),
          sm.owedToMe || sm.iOwe ? el("p", { class: "nasi-debt" }, [el("span", { text: "إلك عنده " }), D.mnum(sm.owedToMe, "inc"), el("span", { text: " · عليك " }), D.mnum(sm.iOwe, "exp"), el("span", { text: " د.ع" })]) : el("p", { class: "muted small", text: "ماكو ديون. إذا تسلّف أو تدين، سجّله هنا حتى ما تنسى." }),
          rows.length ? el("ul", { class: "rows" }, rows) : null, add, el("p", { class: "muted small", text: "الديون هنا منفصلة عن مصاريفك، حتى ما تنحسب مرتين." })]));
      }
      var editHost = el("details", { class: "card nasi-more" }, [el("summary", { text: "تعديل المعلومات" }), form(c, function (row) { return D.db.update("contacts", c.id, row).then(function () { D.toast("انحفظ"); D.render(); }); })]);
      function pausePart() {
        var g = N.g(c);
        var box = el("section", { class: "card stack" }, [el("h2", { class: "h2", text: "توقيف مؤقت" }), el("p", { class: "muted small", text: "إذا مسافر، أو زعلانين، أو انتقل لرحمة الله، وقّفه. ما يجيك عتاب علي" + g.h + "." })]);
        if (c.paused) box.appendChild(el("div", { class: "row2" }, [el("span", { class: "tag mute", text: N.whenText({ state: "paused", reason: c.pause_reason }, c) }), el("button", { class: "btn secondary sm", type: "button", text: "رجّع" + g.h + " للقائمة", onclick: function () { D.db.update("contacts", c.id, { paused: false, pause_reason: null }).then(function () { D.toast("رجع"); D.render(); }); } })]));
        else box.appendChild(el("div", { class: "chips" }, Object.keys(N.PAUSE).map(function (k) { return el("button", { class: "chip", type: "button", text: k === "deceased" ? "الله يرحم" + g.h : N.PAUSE[k], onclick: function () { D.db.update("contacts", c.id, { paused: true, pause_reason: k }).then(function () { D.toast("توقّف"); D.render(); }).catch(function (x) { D.toast(D.friendly(x, "ما توقّف"), true); }); } }); })));
        return box;
      }
      var del = el("button", { class: "btn danger sm", type: "button", text: "احذف من القائمة" }), armed = null;
      del.addEventListener("click", function () {
        if (!armed) { armed = setTimeout(function () { armed = null; del.textContent = "احذف من القائمة"; }, 3000); del.textContent = "متأكد؟ اضغط مرة ثانية"; return; }
        clearTimeout(armed); D.db.remove("contacts", c.id).then(function () { D.toast("انحذف"); D.go("/nasi"); }).catch(function (x) { D.toast(D.friendly(x, "ما انحذف"), true); });
      });
      hist(); debts();
      root.append(histHost, debtHost, editHost, pausePart(), el("p", { class: "center", style: "margin-top:20px" }, [del]));
      return root;
    });
  };

  /* ---------- home section: who is waiting today ---------- */
  D.nasiHome = function (d) {
    var list = d.contacts || [];
    if (!list.length) return el("div", { class: "nasi-hm empty-sm" }, [el("p", { class: "muted small", text: "ضيف أهلك وأصدقائك، وأذكّرك منو صار له مدة ما سمع صوتك." }), el("a", { class: "btn secondary sm", href: "#/nasi/new?c=family", text: "+ ضيف أول شخص" })]);
    var dd = { contacts: list, logs: d.logs || [], debts: [], pays: [], today: d.today };
    var due = sorted(dd, list).filter(function (x) { return N.isDue(x.s); });
    var host = el("div", { class: "nasi-hm" }), nudge = N.reportDue(d.today);
    function draw() {
      var now = sorted(dd, list).filter(function (x) { return N.isDue(x.s) || due.some(function (y) { return y.c.id === x.c.id; }); });
      var sp = N.special(list, d.today, 1);
      host.replaceChildren.apply(host, sp.slice(0, 2).map(function (x) { return el("a", { class: "nasi-nudge small", href: "#/nasi/" + x.id }, [D.icon("sparkle", 16), el("span", { text: " " + x.text })]); }).concat([now.length ? el("div", { class: "pc-list" }, now.slice(0, 4).map(function (x) { return card(x.c, dd, function () {}, { mini: true }); })) : el("p", { class: "nasi-allgood", text: "ما أحد ينطرك اليوم، عفية 💚" }),
        now.length > 4 ? el("a", { class: "small", href: "#/nasi", text: "+" + (now.length - 4) + " غيرهم" }) : null,
        nudge ? el("a", { class: "nasi-nudge small", href: "#/nasi?r=" + nudge }, [D.icon("sparkle", 16), el("span", { text: nudge === "last" ? " تقرير الشهر الماضي جاهز" : " تقرير نص الشهر جاهز" })]) : null].filter(Boolean)));
    }
    draw(); return host;
  };
})(window);
