/* DAFTER phone notifications (Web Push). The browser subscribes; a Supabase Edge Function sends. Needs VAPID_PUBLIC_KEY in app/config.js. */
(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  var P = D.push = {};
  function cfg() { return W.DAFTER_CONFIG || {}; }
  function b64(s) { var p = "=".repeat((4 - s.length % 4) % 4), r = (s + p).replace(/-/g, "+").replace(/_/g, "/"), raw = atob(r), a = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i); return a; }
  P.b64 = b64;
  P.isIOS = function () { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); };
  P.standalone = function () { return (W.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; };
  P.supported = function () { return "serviceWorker" in navigator && "PushManager" in W && "Notification" in W; };
  /* env hooks (tests replace these) */
  P.env = {
    reg: function () { return navigator.serviceWorker.register("sw.js").then(function () { return navigator.serviceWorker.ready; }); },
    permission: function () { return Notification.permission; },
    ask: function () { return Notification.requestPermission(); }
  };
  P.prefs = function () { var s = (D.state && D.state.setup && D.state.setup.push) || {}; return { morning: s.morning !== false, review: s.review !== false, evening: s.evening !== false }; };
  P.savePrefs = function (p) { D.state.setup.push = p; return D.db.saveSetup(D.state.setup, false); };
  /* → preview | ios-install | unsupported | no-key | denied | off | on */
  P.status = function () {
    if (!D.LIVE) return Promise.resolve("preview");
    if (P.isIOS() && !P.standalone()) return Promise.resolve("ios-install");
    if (!P.supported()) return Promise.resolve("unsupported");
    if (!cfg().VAPID_PUBLIC_KEY) return Promise.resolve("no-key");
    if (P.env.permission() === "denied") return Promise.resolve("denied");
    if (P.env.permission() !== "granted") return Promise.resolve("off");
    return P.env.reg().then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) { return s ? "on" : "off"; }).catch(function () { return "off"; });
  };
  P.enable = function () {
    return Promise.resolve(P.env.ask()).then(function (perm) {
      if (perm !== "granted") throw new Error("denied");
      return P.env.reg();
    }).then(function (r) {
      return r.pushManager.getSubscription().then(function (s) { return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(cfg().VAPID_PUBLIC_KEY) }); });
    }).then(function (s) {
      var j = s.toJSON();
      return D.sb.from("push_subscriptions").upsert({ user_id: D.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: String(navigator.userAgent).slice(0, 200), deleted_at: null }, { onConflict: "user_id,endpoint" }).then(function (r) { if (r.error) throw r.error; });
    });
  };
  P.disable = function () {
    return P.env.reg().then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) {
      if (!s) return;
      var ep = s.endpoint; return s.unsubscribe().then(function () { return D.sb.from("push_subscriptions").delete().eq("endpoint", ep).then(function (r) { if (r.error) throw r.error; }); });
    });
  };
  P.localTest = function () {
    return P.env.reg().then(function (r) { return r.showNotification("نرتّبها", { body: "هذا تنبيه تجريبي. إذا وصلك، موبايلك يسمح بالتنبيهات.", dir: "rtl", lang: "ar", icon: r.scope + "public/brand/icon-192.png" }); });
  };

  var MSG = {
    preview: "التنبيهات تشتغل بحسابك الحقيقي فقط، مو بوضع المعاينة.",
    "ios-install": "على الآيفون: افتح الموقع بـ Safari، اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية». افتح التطبيق من الأيقونة وارجع لهذي الصفحة.",
    unsupported: "هذا المتصفح ما يدعم التنبيهات. جرّب كروم على أندرويد.",
    "no-key": "التنبيهات ما انفعلت بعد من جهة التطبيق (ينقص مفتاح VAPID العام بملف config.js).",
    denied: "انحجبت التنبيهات. افتح إعدادات المتصفح للموقع وسمح بالإشعارات، ثم ارجع.",
    off: "التنبيهات مطفية على هذا الجهاز.", on: "التنبيهات شغالة على هذا الجهاز."
  };
  D.pushView = function () {
    var w = el("div", { class: "page-in" }, [el("a", { class: "btn quiet sm", href: "#/account", text: "حسابي" }), el("h1", { text: "التنبيهات" })]);
    var card = el("section", { class: "card stack", id: "pushCard" }); w.appendChild(card);
    function paint() {
      P.status().then(function (st) {
        card.textContent = "";
        card.appendChild(el("p", { id: "pushState", "data-state": st, text: MSG[st] }));
        if (st === "off") card.appendChild(el("button", { class: "btn primary", type: "button", id: "pushOn", text: "فعّل التنبيهات", onclick: function (e) { e.currentTarget.disabled = true; P.enable().then(function () { D.toast("انفعلت التنبيهات"); paint(); }).catch(function (x) { D.toast(String(x && x.message) === "denied" ? "ما انسمح بالتنبيهات" : D.friendly(x, "ما انفعلت")); paint(); }); } }));
        if (st === "on") {
          var pr = P.prefs();
          [["morning", "ملخص الصباح (8:00): مهام متأخرة، مستحقة اليوم، امتحانات قريبة"], ["evening", "تنبيه المساء (8:00): المهام اللي ما انجزتها"], ["review", "مراجعة الأسبوع (الخميس 6:30 مساءً)"]].forEach(function (x) {
            var cb = el("input", { type: "checkbox", id: "pp_" + x[0] }); cb.checked = pr[x[0]];
            cb.addEventListener("change", function () { var n = P.prefs(); n[x[0]] = cb.checked; P.savePrefs(n).then(function () { D.toast("انحفظ"); }).catch(function (e) { D.toast(D.friendly(e, "ما انحفظ")); }); });
            card.appendChild(el("label", { class: "chk-l" }, [cb, document.createTextNode(" " + x[1])]));
          });
          card.appendChild(el("button", { class: "btn secondary", type: "button", id: "pushTest", text: "تنبيه تجريبي", onclick: function () { P.localTest().then(function () { D.toast("أرسلت تنبيه تجريبي"); }).catch(function (e) { D.toast(D.friendly(e, "ما اشتغل")); }); } }));
          card.appendChild(el("button", { class: "btn quiet", type: "button", id: "pushOff", text: "أطفئ التنبيهات", onclick: function () { P.disable().then(function () { D.toast("انطفت"); paint(); }).catch(function (e) { D.toast(D.friendly(e, "ما انطفت")); }); } }));
          card.appendChild(el("p", { class: "muted small", text: "التنبيه التجريبي يتأكد إن جهازك يسمح بالتنبيهات بس. التنبيهات الحقيقية تجي من السيرفر وقتها المحدد." }));
        }
      });
    }
    paint(); return w;
  };
})(window);
