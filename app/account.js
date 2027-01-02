(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el;
  function rb(tag, attrs, ic, label) { attrs.class = (attrs.class || "btn secondary") + " row-btn"; return el(tag, attrs, [D.icon(ic, 20), el("span", { text: label })]); }
  D.accountView = function () {
    var st = D.state, a = st.setup.answers || {}, w = el("div", { class: "page-in" });
    var nm = st.name || a.name || "بدون اسم";
    function edit() { D.identity.start(st.setup, { edit: true }); }
    var roles = D.identity.roleNames(a);
    w.appendChild(el("h1", { class: "sr-only", text: "حسابي" }));
    w.appendChild(el("section", { class: "acc-hero", "aria-label": "ملفك" }, [
      el("span", { class: "acc-av", "aria-hidden": "true", text: String(nm).trim().charAt(0) || "؟" }),
      el("div", { class: "acc-id" }, [el("b", { class: "acc-name", text: nm }), el("span", { class: "acc-mail", dir: "ltr", text: D.LIVE && D.user ? (D.user.email || D.user.phone || "") : "وضع المعاينة" }), roles.length ? el("span", { class: "acc-roles", id: "accRoles", text: roles.join(" · ") }) : null]),
      el("button", { class: "acc-edit", type: "button", id: "accEdit", onclick: edit }, [D.icon("pencil", 16), el("span", { text: roles.length ? "تعديل" : "عرّفنا عليك" })])]));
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
    var fxHost = el("div", { class: "acc-admin" });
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
    /* grouped settings list: tinted icon, label, and a chevron / switch / status on the end */
    function lrow(tag, attrs, ic, k, label, end) {
      attrs.class = "lrow" + (attrs.class ? " " + attrs.class : "");
      return el(tag, attrs, [el("span", { class: "lr-ic k-" + k }, [D.icon(ic, 18)]), el("span", { class: "lr-t", text: label }), end === undefined ? D.icon("next", 16) : end]);
    }
    function group(title, cap, rows) { return el("section", { class: "lgroup" }, [el("div", { class: "lg-h" }, [el("h2", { text: title }), cap ? el("span", { text: cap }) : null]), el("div", { class: "lg-box" }, rows)]); }
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    var sw = el("span", { class: "switch" + (dark ? " on" : ""), "aria-hidden": "true" }, [el("i")]);
    var themeRow = lrow("button", { type: "button", role: "switch", "aria-checked": String(dark), id: "accTheme", onclick: function () {
      var d = document.documentElement.getAttribute("data-theme") !== "dark"; D.setTheme(d ? "dark" : "light"); sw.classList.toggle("on", d); themeRow.setAttribute("aria-checked", String(d));
    } }, "moon", "slate", "الوضع الداكن", sw);
    var g1 = [lrow("button", { type: "button", id: "accSetup", onclick: edit }, "user", "sky", "هويتي وطبيعة حياتي"),
      D.identity.groups(a).length > 1 ? lrow("button", { type: "button", id: "accMain", onclick: D.identity.mainSheet }, "home", "butter", "الأهم بالرئيسية", el("span", { class: "lr-end" }, [el("span", { class: "muted small", text: D.identity.groupName(D.identity.main(a)) }), D.icon("next", 16)])) : null,
      lrow("button", { type: "button", id: "accMore", onclick: function () { D.entry.details(st.setup); } }, "pencil", "sage", "تفاصيل إضافية (اختيارية)"),
      lrow("a", { href: "#/customize" }, "sliders", "butter", "تخصيص الصفحة الرئيسية"), themeRow,
      lrow("a", { href: "#/notifications", id: "accNotif" }, "bell", "orange", "التنبيهات"),
      lrow("a", { href: "#/family", id: "accFam" }, "users", "lavender", "عائلتي")].filter(Boolean);
    var g2 = [lrow("a", { href: "#/privacy", id: "accPriv" }, "shield", "sage", "الخصوصية وبياناتك")], dangerSec = null, out = null;
    if (D.LIVE) {
      g2.unshift(lrow("button", { type: "button", id: "chgPw" }, "key", "sky", "كلمة المرور", el("span", { class: "lr-end" }, [el("span", { class: "muted small", text: "تغيير أو إضافة" }), D.icon("next", 16)])));
      g2[0].addEventListener("click", function () { D.entry.recovery(true); });
      g2.push(lrow("button", { type: "button", onclick: function () {
        D.sb.rpc("export_my_data").then(function (r) { if (r.error) return D.toast("تعذّر التصدير: " + r.error.message, true);
          var blob = new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }), l = el("a", { href: URL.createObjectURL(blob), download: "dafter-export.json" }); document.body.appendChild(l); l.click(); l.remove(); });
      } }, "download", "teal", "تصدير بياناتي (JSON)"));
      out = el("button", { class: "btn acc-out", type: "button", id: "accOut", onclick: function () { D.outbox.leave(function (wipe) {
        var id = D.user.id; D.signingOut = true;
        D.sb.auth.signOut().then(function (r) {
          /* without net the sign-in stays on the phone: say so, and delete nothing */
          if (r && r.error) { D.signingOut = false; return D.toast(D.unsure(r.error) || /retryable/i.test(r.error.name || "") ? "تسجيل الخروج يحتاج نت. بعدك داخل." : D.friendly(r.error, "ما طلعت"), true); }
          if (wipe) D.outbox.wipe(id); D.forgetMoneyChoice(); D.outbox.forget(); D.user = null; D.signingOut = false; D.go("/"); D.boot();
        });
      }); } }, [D.icon("logout", 18), el("span", { text: "تسجيل الخروج" })]);
      var ok = el("input", { type: "checkbox", id: "delOk" }), del = el("button", { class: "btn danger", type: "button", text: "حذف حسابي نهائياً", disabled: true, onclick: function () {
        function stop(t) { del.disabled = false; ok.disabled = false; del.textContent = "حذف حسابي نهائياً"; D.toast(t, true); }
        del.disabled = true; ok.disabled = true; del.textContent = "جاري الحذف…";
        /* stored photos first: after the account is gone nobody could reach them. If one stays, the account is kept and the user can try again */
        D.receiptsWipe(D.user && D.user.id).then(function () { return D.sb.rpc("delete_my_account"); }, function () { stop("ما انمسحت صور الوصولات، فما حذفنا الحساب. جرّب مرة ثانية."); return null; }).then(function (r) { if (!r) return; if (r.error) return stop("تعذّر الحذف: " + r.error.message); D.forgetCatMemory && D.forgetCatMemory(); D.outbox.wipe(D.user && D.user.id); D.outbox.forget(); D.forgetMoneyChoice(); D.signingOut = true; D.sb.auth.signOut().then(function () { D.user = null; D.signingOut = false; D.go("/"); D.boot(); }); }).catch(function (x) { stop(D.friendly(x, "تعذّر الحذف")); });
      } });
      ok.addEventListener("change", function () { del.disabled = !ok.checked; });
      dangerSec = el("section", { class: "card" }, [el("h2", { class: "h2", text: "منطقة الخطر" }), el("p", { class: "muted small", text: "حذف الحساب يزيل كل بياناتك وصور وصولاتك نهائياً ولا يمكن التراجع." }), el("label", { class: "check", for: "delOk" }, [ok, document.createTextNode(" أفهم أن الحذف نهائي")]), del]);
    }
    w.appendChild(group("الإعدادات", "رتّب التطبيق على كيفك", g1));
    w.appendChild(group("الأمان والبيانات", "بياناتك إلك", g2));
    if (out) w.appendChild(out);
    if (dangerSec) w.appendChild(el("div", { style: "margin-top:16px" }, [dangerSec]));
    w.appendChild(fxHost);
    w.appendChild(el("p", { class: "muted small", text: "الواجهة بالعربية حالياً. دعم الإنجليزية لم يُبنَ بعد." }));
    return w;
  };
})(window);
