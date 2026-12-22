(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  function rb(tag, attrs, ic, label) { attrs.class = (attrs.class || "btn secondary") + " row-btn"; return el(tag, attrs, [D.icon(ic, 20), el("span", { text: label })]); }
  D.accountView = function () {
    var st = D.state, a = st.setup.answers || {}, w = el("div", { class: "page-in" });
    w.appendChild(el("h1", { text: "حسابي" }));
    w.appendChild(el("section", { class: "card" }, [el("div", { class: "t", text: st.name || a.name || "بدون اسم" }), el("div", { class: "muted", text: D.LIVE && D.user ? D.user.email : "وضع المعاينة (بدون حساب)" })]));
    /* link a WhatsApp number to THIS account (same user id, same data). Only when phone sign-in is switched on. */
    if (D.cfg && D.cfg.PHONE_AUTH && D.LIVE && D.user) {
      var X = D.authx, cur = D.user.phone ? "+" + String(D.user.phone).replace(/^\+/, "") : "";
      var pc = el("section", { class: "card stack", id: "phoneLink", style: "margin-top:16px" }, [el("h2", { class: "h2", text: "رقم الواتساب" })]);
      if (cur) pc.appendChild(el("p", null, [document.createTextNode("مربوط بحسابك: "), el("b", { dir: "ltr", text: X.prettyPhone(cur) }), document.createTextNode(". تكدر تدخل بيه برمز واتساب.")]));
      else {
        var pin = el("input", { type: "tel", id: "lph", inputmode: "tel", dir: "ltr", placeholder: "0770 123 4567", "aria-label": "رقم الواتساب" }), step2 = el("div", { class: "stack" }), busy = false;
        var send = el("button", { class: "btn primary", type: "button", text: "أرسل رمز التأكيد", onclick: function () {
          if (busy) return; var to = X.normPhone(pin.value); if (!to) return D.msg(pc, "اكتب رقم عراقي صحيح، مثل 0770 123 4567.", true);
          busy = true; send.disabled = true;
          D.sb.auth.updateUser({ phone: to, channel: "whatsapp" }).then(function (r) {
            busy = false; send.disabled = false; if (r.error) return D.msg(pc, X.arErr(r.error, "تعذّر إرسال الرمز."), true);
            var code = el("input", { type: "text", id: "lotp", class: "otp num", inputmode: "numeric", autocomplete: "one-time-code", dir: "ltr", placeholder: "••••••", "aria-label": "الرمز" });
            var ok = el("button", { class: "btn primary", type: "button", text: "تأكيد وربط", onclick: function () {
              var t = X.codeDigits(code.value, 6); if (t.length !== 6) return D.msg(pc, "الرمز 6 أرقام.", true); ok.disabled = true;
              D.sb.auth.verifyOtp({ phone: to, token: t, type: "phone_change" }).then(function (v) {
                ok.disabled = false; if (v.error) return D.msg(pc, X.arErr(v.error, "الرمز غلط."), true);
                if (v.data && v.data.user) D.user = v.data.user; D.toast("انربط الرقم بحسابك"); D.render();
              }).catch(function (x) { ok.disabled = false; D.msg(pc, X.arErr(x, "تعذّر التأكيد."), true); });
            } });
            step2.textContent = ""; step2.appendChild(el("p", { class: "muted small", text: "دزّينا رمز على واتساب " + X.prettyPhone(to) + "." })); step2.appendChild(code); step2.appendChild(ok); code.focus();
          }).catch(function (x) { busy = false; send.disabled = false; D.msg(pc, X.arErr(x, "تعذّر إرسال الرمز."), true); });
        } });
        pc.appendChild(el("p", { class: "muted small", text: "اربط رقمك حتى تدخل بالواتساب بدل الإيميل. بياناتك تبقى نفسها." }));
        pc.appendChild(el("div", { class: "cc-row", dir: "ltr" }, [el("span", { class: "cc", text: "🇮🇶 +964" }), pin])); pc.appendChild(send); pc.appendChild(step2);
      }
      w.appendChild(pc);
    }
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
      rows.push(rb("button", { type: "button", onclick: function () { D.signingOut = true; D.sb.auth.signOut().then(function () { D.user = null; D.signingOut = false; D.go("/"); D.boot(); }); } }, "logout", "تسجيل الخروج"));
      var ok = el("input", { type: "checkbox", id: "delOk" }), del = el("button", { class: "btn danger", type: "button", text: "حذف حسابي نهائياً", disabled: true, onclick: function () {
        D.sb.rpc("delete_my_account").then(function (r) { if (r.error) return D.toast("تعذّر الحذف: " + r.error.message, true); D.forgetCatMemory && D.forgetCatMemory(); D.signingOut = true; D.sb.auth.signOut().then(function () { D.user = null; D.signingOut = false; D.go("/"); D.boot(); }); });
      } });
      ok.addEventListener("change", function () { del.disabled = !ok.checked; });
      rows.push(el("section", { class: "card" }, [el("h2", { class: "h2", text: "منطقة الخطر" }), el("p", { class: "muted small", text: "حذف الحساب يزيل كل بياناتك نهائياً ولا يمكن التراجع." }), el("label", { class: "check", for: "delOk" }, [ok, document.createTextNode(" أفهم أن الحذف نهائي")]), del]));
    }
    w.appendChild(el("div", { class: "stack", style: "margin-top:16px" }, rows));
    w.appendChild(el("p", { class: "muted small", text: "الواجهة بالعربية حالياً. دعم الإنجليزية لم يُبنَ بعد." }));
    return w;
  };
})(window);
