/* نرتّبها: what the person sees of app/outbox.js: the strip above the page, the waiting list, the sign-out question, and the simple screen when the app opens without net. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, O = D.outbox, F = D.offline = {}, NAME = { wait: "بانتظار الإرسال", failed: "فشل، حاول مرة ثانية", ask: "يحتاج جوابك" };
  function total(l) { return l.reduce(function (s, x) { return s + +x.row.amount; }, 0); }
  function many(n) { return n === 1 ? "مصروف واحد" : n === 2 ? "مصروفين" : n <= 10 ? n + " مصاريف" : n + " مصروف"; }

  /* ---------- the list ---------- */
  function item(x, after) {
    var r = x.row, going = O.sending() === x.id, err = el("div");
    function act(p) { p.then(after, function (e) { D.msg(err, D.unsure(e) ? "ما كو نت هسه. يبقى ينتظر." : e.message, true); }); }
    function b(cls, text, k, fn) { return el("button", { class: "btn sm " + cls, type: "button", "data-ob": k, text: text, disabled: going, onclick: fn }); }
    return el("li", { class: "ob-i ob-" + x.state, "data-id": x.id }, [
      el("div", { class: "ob-r" }, [el("div", { class: "ob-t" }, [el("strong", { text: r.description || x.cat || "مصروف" }), el("span", { class: "muted small", text: [r.description ? x.cat : "", D.shortDate(r.spent_on)].filter(Boolean).join(" · ") })]), el("span", { class: "ob-a" }, [D.mnum(r.amount), document.createTextNode(" د.ع")])]),
      el("span", { class: "ob-s" }, [D.icon("clock", 14), document.createTextNode(" " + (going ? "دينرسل…" : NAME[x.state]))]),
      x.error ? el("p", { class: "small ob-e", text: x.error }) : null,
      x.state === "ask" ? el("p", { class: "small ob-e", text: "المحاولة الأولى انحفظت، وإنت غيّرت المصروف بعدها." }) : null,
      el("div", { class: "ob-b" }, [
        x.state === "failed" ? b("primary", "حاول مرة ثانية", "retry", function () { act(O.retry(x.id)); }) : null,
        x.state === "ask" ? b("primary", "اختار", "ask", function () { act(O.settle(x.id)); }) : b("secondary", "تعديل", "edit", function () { D.quick({ waiting: x }); }),
        x.state === "ask" ? null : b("quiet", "حذف", "del", function (e) { var t = e.currentTarget; if (t.dataset.sure) return act(O.remove(x.id)); t.dataset.sure = "1"; t.textContent = "أكيد؟ احذفه"; })
      ]), err]);
  }
  function list(host, empty) {
    return O.waiting().then(function (l) {
      if (!l.length) { host.replaceChildren(el("p", { class: "muted small", text: empty || "ما كو شي ينتظر. كل مصاريفك انرسلت." })); return l; }
      host.replaceChildren(el("ul", { class: "ob-l" }, l.map(function (x) { return item(x, function () {}); }))); return l;
    });
  }
  /* redrawn on every change while it is on the screen, but not under a finger that is confirming a delete */
  var live = [];
  function watch(host, empty) { var w = { host: host, empty: empty }; live.push(w); return list(host, empty); }
  O.sheet = function () {
    var host = el("div", { id: "obList" }), send = el("button", { class: "btn primary block", type: "button", id: "obSend", text: "أرسل هسه", onclick: function () {
      send.disabled = true; send.textContent = "دينرسل…";
      O.flush().then(function (r) { send.disabled = false; send.textContent = "أرسل هسه"; D.msg(note, r.net ? "" : "ما كو نت هسه. تنرسل وحدها من يرجع والتطبيق مفتوح.", true); });
    } }), note = el("div");
    D.ui.sheet("مصاريف تنتظر الإرسال", [el("p", { class: "muted small", text: "محفوظة على هالجهاز بس، وما محسوبة بالمتبقي لحد ما تنرسل." }), host, send, note]); watch(host);
  };

  /* ---------- the strip above every page ---------- */
  O.paint = function () {
    live = live.filter(function (w) { return w.host.isConnected; }); live.forEach(function (w) { list(w.host, w.empty); });
    var h = D.$("outbox"); if (!h) return;
    O.waiting().then(function (l) {
      var bad = l.filter(function (x) { return x.state !== "wait"; }).length; if (!l.length) { h.textContent = ""; return; }
      h.replaceChildren(el("button", { class: "ob-bar" + (bad ? " bad" : ""), type: "button", id: "obBar", onclick: O.sheet }, [D.icon("clock", 18), el("span", { class: "ob-bt" }, [el("strong", { text: bad ? many(bad) + (bad === 1 ? " يحتاج انتباهك" : " تحتاج انتباهك") : many(l.length) + " بانتظار الإرسال" }), el("span", { class: "small" }, [D.mnum(total(l)), document.createTextNode(" د.ع، ما محسوبة بالمتبقي")])]), el("span", { class: "ob-go", text: "عرض" })]));
    });
  };
  O.listen(function () { O.paint(); });
  O.onSent = function (n) {
    D.toast("انرسل وانحفظ: " + many(n)); var a = document.activeElement, v = D.$("view");
    if (!(a && v && v.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) D.render();      // never redraw the page under someone who is writing
  };

  /* ---------- before signing out ---------- */
  O.leave = function (go) {
    O.waiting().then(function (l) {
      if (!l.length) return go();
      var note = el("div"), dlg, send = el("button", { class: "btn primary block", type: "button", id: "obLeaveSend", text: "أرسلها هسه وبعدها اطلع", onclick: function () {
        send.disabled = true; O.flush().then(function () { return O.waiting(); }).then(function (k) { send.disabled = false; if (!k.length) { dlg.close(); return go(); } D.msg(note, "بقى " + many(k.length) + " ما انرسل. تأكد من النت، أو افتح القائمة وشوف السبب.", true); });
      } });
      dlg = D.ui.sheet("عندك مصاريف ما انرسلت", [el("p", { class: "muted", id: "obLeave" }, [document.createTextNode(many(l.length) + " بمجموع "), D.mnum(total(l)), document.createTextNode(" د.ع على هالجهاز بس.")]), send,
        el("button", { class: "btn secondary block", type: "button", id: "obLeaveKeep", text: "خلّيها واطلع", onclick: function () { dlg.close(); go(); } }), el("p", { class: "muted small", text: "إذا خلّيتها، تنرسل من تدخل بنفس الحساب على نفس الجهاز." }),
        el("button", { class: "btn quiet block ob-del", type: "button", id: "obLeaveDel", text: "احذفها واطلع", onclick: function (e) { var t = e.currentTarget; if (!t.dataset.sure) { t.dataset.sure = "1"; t.textContent = "أكيد؟ الحذف نهائي"; return; } dlg.close(); go(true); } }), note]);
    });
  };

  /* ---------- opened normally: keep a copy of the app on the phone, send what waits ---------- */
  F.ready = function () {
    O.flush();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then(function () { return navigator.serviceWorker.ready; }).then(function (r) { if (r.active) r.active.postMessage("keep"); }).catch(function () {});
    setTimeout(function () {
      if (!O.on()) return;
      Promise.all([D.db.categories(), D.bizReady ? D.bizReady() : false, D.usd.ready()]).then(function (r) { return O.saveMeta({ cats: r[0].map(function (c) { return { id: c.id, name: c.name }; }), biz: !!r[1], usd: !!r[2] }); }).catch(function () {});
    }, 1500);
  };

  /* ---------- opened without net ---------- */
  var tick = null, BACK = "dafter-net-back";
  /* both the site and the database must answer */
  function reach() {
    function ping(u, o) { return O.limit(fetch(u, Object.assign({ cache: "no-store" }, o)), 6000).then(function (r) { if (r.status >= 500) throw new Error("down"); }); }
    return Promise.all([ping("manifest.webmanifest?ping=" + Date.now()), ping(D.cfg.SUPABASE_URL + "/auth/v1/health", { headers: { apikey: D.cfg.SUPABASE_ANON_KEY } })]);
  }
  function again(byHand) {
    if (!byHand) {      // alone: not while something is being written, and not more than once a minute
      var last = 0; try { last = +sessionStorage.getItem(BACK) || 0; } catch (e) {}
      if (document.querySelector("dialog[open]") || document.visibilityState !== "visible" || Date.now() - last < 60000) return Promise.resolve();
    }
    return reach().then(function () { if (!byHand && document.querySelector("dialog[open]")) return; try { sessionStorage.setItem(BACK, Date.now()); } catch (e) {} location.reload(); });
  }
  F.open = function () {
    var u = O.last(), app = D.$("app"), host = el("div", { id: "offList" }), note = el("div"); D.offlineMode = true; document.body.classList.add("off-on");
    clearInterval(tick); tick = setInterval(function () { again().catch(function () {}); }, 20000); W.addEventListener("online", function () { again().catch(function () {}); });
    var retry = el("button", { class: "btn secondary block", type: "button", id: "offRetry", text: "جرّب الاتصال", onclick: function () { retry.disabled = true; D.msg(note, ""); again(true).catch(function () { retry.disabled = false; D.msg(note, "بعده ماكو اتصال.", true); }); } });
    app.textContent = "";
    if (!u) { app.appendChild(el("main", { class: "off" }, [el("h1", { text: "ما كو نت" }), el("p", { class: "muted", text: "الدخول لأول مرة يحتاج إنترنت. تأكد من الشبكة وجرّب." }), retry, note])); return; }
    D.user = { id: u.id }; D.state = { setup: {}, name: u.name, done: true };
    app.appendChild(el("main", { class: "off", id: "offMain" }, [
      el("div", { class: "off-h" }, [el("img", { src: "public/brand/nr-mark-gold.svg", width: "40", height: "38", alt: "" }), el("div", null, [el("h1", { text: "ما كو نت" + (u.name ? "، " + u.name : "") }), el("p", { class: "muted small", text: "تكدر تسجّل مصاريفك هسه. المتبقي والتقويم وباقي الصفحات يحتاجن نت." })]), D.eyeBtn("head-eye")]),
      el("button", { class: "btn primary block off-add", type: "button", id: "offAdd", onclick: function () { D.quick(); } }, [D.icon("plus", 20), document.createTextNode(" سجّل مصروف")]),
      el("section", { class: "card stack" }, [el("h2", { class: "h2", text: "بانتظار الإرسال" }), host, el("p", { class: "muted small", text: "محفوظة على هالجهاز بس. تنرسل من يرجع النت والتطبيق مفتوح. لا تمسح بيانات المتصفح قبلها." })]), retry, note]));
    watch(host, "ما سجّلت شي بلا نت لحد الآن.");
  };
})(window);
