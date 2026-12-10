(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  D.accountView = function () {
    var st = D.state, a = st.setup.answers || {}, w = el("div", { class: "page-in" });
    w.appendChild(el("h1", { text: "حسابي" }));
    w.appendChild(el("section", { class: "card" }, [el("div", { class: "t", text: st.name || a.name || "بدون اسم" }), el("div", { class: "muted", text: D.LIVE && D.user ? D.user.email : "وضع المعاينة (بدون حساب)" })]));
    var rows = [
      el("button", { class: "btn secondary", type: "button", text: st.done ? "✏️ تعديل إجاباتي (مهنتي وأهدافي)" : "▶️ كمّل إعداد دفترك", onclick: function () { try { sessionStorage.removeItem("dafter-skip-setup"); } catch (e) {} D.entry.onboarding(st.setup, st.done ? 0 : undefined); } }),
      el("a", { class: "btn secondary", href: "#/customize", text: "⚙️ تخصيص الصفحة الرئيسية" }),
      el("button", { class: "btn secondary", type: "button", text: "🌗 تبديل الوضع الفاتح/الداكن", onclick: function () { D.setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"); } })
    ];
    rows.push(el("a", { class: "btn secondary", href: "#/notifications", id: "accNotif", text: "🔔 التنبيهات" }));
    rows.push(el("a", { class: "btn secondary", href: "#/family", id: "accFam", text: "👨‍👩‍👧 عائلتي" }));
    rows.push(el("a", { class: "btn secondary", href: "#/privacy", id: "accPriv", text: "🔒 الخصوصية وبياناتك" }));
    if (D.LIVE) {
      rows.push(el("button", { class: "btn secondary", type: "button", id: "chgPw", text: "🔑 تغيير كلمة المرور", onclick: function () { D.sb.auth.resetPasswordForEmail(D.user.email, { redirectTo: location.origin + location.pathname }).then(function (r) { D.toast(r.error ? D.friendly(r.error, "تعذّر") : "أرسلنا رابط تغيير كلمة المرور لإيميلك", !!r.error); }).catch(function (x) { D.toast(D.friendly(x, "تعذّر"), true); }); } }));
      rows.push(el("button", { class: "btn secondary", type: "button", text: "⬇️ تصدير بياناتي (JSON)", onclick: function () {
        D.sb.rpc("export_my_data").then(function (r) { if (r.error) return D.toast("تعذّر التصدير: " + r.error.message, true);
          var blob = new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }), l = el("a", { href: URL.createObjectURL(blob), download: "dafter-export.json" }); document.body.appendChild(l); l.click(); l.remove(); });
      } }));
      rows.push(el("button", { class: "btn secondary", type: "button", text: "تسجيل الخروج", onclick: function () { D.sb.auth.signOut().then(function () { D.user = null; D.go("/"); D.boot(); }); } }));
      var ok = el("input", { type: "checkbox", id: "delOk" }), del = el("button", { class: "btn danger", type: "button", text: "حذف حسابي نهائياً", disabled: true, onclick: function () {
        D.sb.rpc("delete_my_account").then(function (r) { if (r.error) return D.toast("تعذّر الحذف: " + r.error.message, true); D.sb.auth.signOut().then(function () { D.user = null; D.go("/"); D.boot(); }); });
      } });
      ok.addEventListener("change", function () { del.disabled = !ok.checked; });
      rows.push(el("section", { class: "card" }, [el("h2", { class: "h2", text: "منطقة الخطر" }), el("p", { class: "muted small", text: "حذف الحساب يزيل كل بياناتك نهائياً ولا يمكن التراجع." }), el("label", { class: "check", for: "delOk" }, [ok, document.createTextNode(" أفهم أن الحذف نهائي")]), del]));
    }
    w.appendChild(el("div", { class: "stack", style: "margin-top:16px" }, rows));
    w.appendChild(el("p", { class: "muted small", text: "الواجهة بالعربية حالياً. دعم الإنجليزية لم يُبنَ بعد." }));
    return w;
  };
})(window);
