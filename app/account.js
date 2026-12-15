(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  function rb(tag, attrs, ic, label) { attrs.class = (attrs.class || "btn secondary") + " row-btn"; return el(tag, attrs, [D.icon(ic, 20), el("span", { text: label })]); }
  D.accountView = function () {
    var st = D.state, a = st.setup.answers || {}, w = el("div", { class: "page-in" });
    w.appendChild(el("h1", { text: "حسابي" }));
    w.appendChild(el("section", { class: "card" }, [el("div", { class: "t", text: st.name || a.name || "بدون اسم" }), el("div", { class: "muted", text: D.LIVE && D.user ? D.user.email : "وضع المعاينة (بدون حساب)" })]));
    var fxHost = el("div"); w.appendChild(fxHost);
    D.fx.isAdmin().then(function (isAdmin) {
      if (!isAdmin) return;
      var inp = D.amount.field(el("input", { id: "fxIn", type: "text", inputmode: "numeric", class: "num", placeholder: "مثلاً 167,900", "aria-label": "سعر 100 دولار بالدينار" }));
      var now = el("p", { class: "muted small" }), card;
      var chk = el("p", { class: "muted small" });
      function show() {
        D.fx.latest(true).then(function (r) { now.textContent = r ? "آخر سعر: " + D.fmt(r.per_100_usd) + " د.ع لكل 100$ (" + D.fx.whenRow(r) + (r.source === "auto" ? "، تلقائي" : "، يدوي") + ")" + (D.fx.stale(r) ? " — غير محدّث" : "") : "ما في سعر مسجّل بعد، فما ينعرض شي فوك."; });
        D.fx.status().then(function (st) { chk.textContent = st ? "آخر فحص تلقائي: " + new Date(st.checked_at).toLocaleString("ar-IQ-u-nu-latn", { timeZone: "Asia/Baghdad", dateStyle: "short", timeStyle: "short" }) + " — " + (st.ok ? "تمام" : "مشكلة") + (st.message ? " (" + st.message + ")" : "") : ""; });
      }
      var btn = el("button", { class: "btn primary", type: "button", text: "حدّث السعر", onclick: function () {
        var v = inp.num(); if (!(v > 0)) return D.msg(card, inp.bad() || "اكتب سعر 100 دولار.", true);
        btn.disabled = true;
        D.fx.add(v).then(function () { btn.disabled = false; inp.value = ""; D.msg(card, "انحفظ. يظهر فوك الرئيسية لكل المستخدمين."); show(); })
          .catch(function (e) { btn.disabled = false; D.msg(card, "ما انحفظ: " + e.message, true); });
      } });
      card = el("section", { class: "card stack", id: "fxAdmin", style: "margin-top:16px" }, [el("h2", { class: "h2", text: "سعر الدولار (بغداد، السوق الموازي)" }), el("p", { class: "muted small", text: "السعر يجي تلقائياً من المصدر. إذا وگف أو تأخر، اكتب سعر 100 دولار هنا كاحتياط." }), now, chk, inp, btn]);
      fxHost.appendChild(card); show();
    });
    var rows = [
      rb("button", { type: "button", onclick: function () { try { sessionStorage.removeItem("dafter-skip-setup"); } catch (e) {} D.entry.onboarding(st.setup, st.done ? 0 : undefined); } }, st.done ? "pencil" : "play", st.done ? "تعديل إجاباتي (مهنتي وأهدافي)" : "كمّل إعداد حسابك"),
      rb("a", { href: "#/customize" }, "sliders", "تخصيص الصفحة الرئيسية"),
      rb("button", { type: "button", onclick: function () { D.setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"); } }, "moon", "تبديل الوضع الفاتح/الداكن")
    ];
    rows.push(rb("a", { href: "#/notifications", id: "accNotif" }, "bell", "التنبيهات"));
    rows.push(rb("a", { href: "#/family", id: "accFam" }, "users", "عائلتي"));
    rows.push(rb("a", { href: "#/privacy", id: "accPriv" }, "shield", "الخصوصية وبياناتك"));
    if (D.LIVE) {
      rows.push(rb("button", { type: "button", id: "chgPw", onclick: function () { D.sb.auth.resetPasswordForEmail(D.user.email, { redirectTo: location.origin + location.pathname }).then(function (r) { D.toast(r.error ? D.friendly(r.error, "تعذّر") : "أرسلنا رابط تغيير كلمة المرور لإيميلك", !!r.error); }).catch(function (x) { D.toast(D.friendly(x, "تعذّر"), true); }); } }, "key", "تغيير كلمة المرور"));
      rows.push(rb("button", { type: "button", onclick: function () {
        D.sb.rpc("export_my_data").then(function (r) { if (r.error) return D.toast("تعذّر التصدير: " + r.error.message, true);
          var blob = new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }), l = el("a", { href: URL.createObjectURL(blob), download: "dafter-export.json" }); document.body.appendChild(l); l.click(); l.remove(); });
      } }, "download", "تصدير بياناتي (JSON)"));
      rows.push(rb("button", { type: "button", onclick: function () { D.sb.auth.signOut().then(function () { D.user = null; D.go("/"); D.boot(); }); } }, "logout", "تسجيل الخروج"));
      var ok = el("input", { type: "checkbox", id: "delOk" }), del = el("button", { class: "btn danger", type: "button", text: "حذف حسابي نهائياً", disabled: true, onclick: function () {
        D.sb.rpc("delete_my_account").then(function (r) { if (r.error) return D.toast("تعذّر الحذف: " + r.error.message, true); D.forgetCatMemory && D.forgetCatMemory(); D.sb.auth.signOut().then(function () { D.user = null; D.go("/"); D.boot(); }); });
      } });
      ok.addEventListener("change", function () { del.disabled = !ok.checked; });
      rows.push(el("section", { class: "card" }, [el("h2", { class: "h2", text: "منطقة الخطر" }), el("p", { class: "muted small", text: "حذف الحساب يزيل كل بياناتك نهائياً ولا يمكن التراجع." }), el("label", { class: "check", for: "delOk" }, [ok, document.createTextNode(" أفهم أن الحذف نهائي")]), del]));
    }
    w.appendChild(el("div", { class: "stack", style: "margin-top:16px" }, rows));
    w.appendChild(el("p", { class: "muted small", text: "الواجهة بالعربية حالياً. دعم الإنجليزية لم يُبنَ بعد." }));
    return w;
  };
})(window);
