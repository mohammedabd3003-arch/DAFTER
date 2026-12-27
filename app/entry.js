(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, E = D.entry = {};
  function app() { var a = D.$("app"); a.textContent = ""; return a; }

  /* ---------- welcome ---------- */
  E.welcome = function () {
    var a = app(); D.shell.unmount();
    a.appendChild(el("section", { class: "welcome" }, [
      el("div", { class: "w-bg", "aria-hidden": "true" }),
      el("div", { class: "w-in" }, [
        el("div", { class: "w-stage r1", "aria-hidden": "true" }, [
          el("div", { class: "wc wc-a" }, [el("small", { text: "المتبقي" }), el("b", { class: "num", text: "1,485,000" }), el("i")]),
          el("div", { class: "wc wc-b" }, [el("span", { class: "wtick" }), el("span", { text: "مراجعة المحاضرة" })]),
          el("div", { class: "wc wc-c" }, [D.catBadge("المطاعم", 18), el("b", { class: "num", text: "15,000" })])]),
        el("h1", { class: "w-title", "aria-label": "نرتّبها سوا" }, [el("span", { class: "wd", "aria-hidden": "true", text: "نرتّبها" }), el("span", { class: "wd", "aria-hidden": "true", text: "سوا" })]),
        el("p", { class: "w-sub r3", text: "كل يوم إله تفاصيله... خلّيها كلها بمكان واحد." }),
        el("div", { class: "stack r4" }, [
          el("button", { class: "btn primary", type: "button", text: "ابدأ رحلتك", onclick: function () { D.LIVE ? E.auth("up") : E.finishWelcome(); } }),
          D.LIVE ? el("button", { class: "btn secondary", type: "button", text: "عندي حساب", onclick: function () { E.auth("in"); } }) : null
        ])
      ])
    ]));
  };
  E.finishWelcome = function () { try { localStorage.setItem("dafter-welcomed", "1"); } catch (e) {} D.boot(); };

  /* ---------- auth: one screen, a 6-digit code, no password needed ----------
     Email code is the default (free). WhatsApp code appears only when DAFTER_CONFIG.PHONE_AUTH is true
     (Supabase Phone provider = Twilio Verify, WhatsApp channel). Old accounts with a password can still use it. */
  var X = D.authx, PEND = "dafter-otp-pending";
  function cfg(k, d) { return D.cfg && D.cfg[k] !== undefined && D.cfg[k] !== "" ? D.cfg[k] : d; }
  function codeLen() { var n = +cfg("OTP_LENGTH", 6); return n >= 6 && n <= 8 ? n : 6; }
  D.appUrl = function () { return location.origin + location.pathname.replace(/index\.html$/, ""); };
  function logo(h, sub) { return el("div", { class: "logo" }, [el("img", { src: "public/brand/nr-mark-gold.svg", width: "64", height: "59", alt: "" }), el("h1", { text: h }), sub ? el("p", { class: "muted", text: sub }) : null]); }
  function savePending(p) { try { if (p) localStorage.setItem(PEND, JSON.stringify(p)); else localStorage.removeItem(PEND); } catch (e) {} }
  E.pending = function () { try { var p = JSON.parse(localStorage.getItem(PEND) || "null"); return p && Date.now() - p.at < 50 * 60000 ? p : null; } catch (e) { return null; } };

  /* optional Cloudflare Turnstile (free). Needs TURNSTILE_SITEKEY here + the secret in Supabase > Auth > Bot protection. */
  var ts = { id: null, token: null, waiters: [] };
  function captchaBox() {
    var key = cfg("TURNSTILE_SITEKEY", ""); if (!key) return null;
    var box = el("div", { class: "captcha", "aria-label": "تحقق الأمان" });
    function render() { try { ts.token = null; ts.id = W.turnstile.render(box, { sitekey: key, language: "ar", callback: function (t) { ts.token = t; ts.waiters.splice(0).forEach(function (f) { f(t); }); }, "expired-callback": function () { ts.token = null; } }); } catch (e) {} }
    if (W.turnstile) setTimeout(render, 0);
    else if (!document.getElementById("cf-ts")) { var sc = document.createElement("script"); sc.id = "cf-ts"; sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; sc.async = true; sc.onload = render; document.head.appendChild(sc); }
    else document.getElementById("cf-ts").addEventListener("load", render);
    return box;
  }
  function captchaToken() {
    if (!cfg("TURNSTILE_SITEKEY", "")) return Promise.resolve(undefined);
    if (ts.token) return Promise.resolve(ts.token);
    return new Promise(function (res) { ts.waiters.push(res); setTimeout(function () { res(ts.token || undefined); }, 8000); });
  }
  function captchaReset() { try { if (W.turnstile && ts.id !== null) W.turnstile.reset(ts.id); } catch (e) {} ts.token = null; }

  function sendCode(p) {
    return captchaToken().then(function (tok) {
      var o = { shouldCreateUser: true }; if (tok) o.captchaToken = tok;
      if (p.kind === "phone") { o.channel = "whatsapp"; return D.sb.auth.signInWithOtp({ phone: p.to, options: o }); }
      o.emailRedirectTo = D.appUrl();
      return D.sb.auth.signInWithOtp({ email: p.to, options: o });
    }).then(function (r) { captchaReset(); return r; });
  }

  /* ---------- sign in / sign up: email + password. A new account confirms its email with a 6-digit code, then it is in. ----------
     Login with a password sends no email at all. Codes are only for: confirming a new email, and "forgot password". */
  function pwField(id, auto) {
    var inp = el("input", { type: "password", id: id, autocomplete: auto, dir: "ltr", placeholder: "••••••••" });
    var eye = el("button", { class: "pw-eye", type: "button", "aria-label": "أظهر كلمة المرور", "aria-pressed": "false", onclick: function () {
      var show = inp.type === "password"; inp.type = show ? "text" : "password"; eye.setAttribute("aria-pressed", String(show)); eye.setAttribute("aria-label", show ? "أخفِ كلمة المرور" : "أظهر كلمة المرور"); eye.classList.toggle("on", show); inp.focus();
    } }, [D.icon("eye", 18)]);
    return { input: inp, box: el("div", { class: "pw-row" }, [inp, eye]) };
  }
  function welcomedBoot() { try { localStorage.setItem("dafter-welcomed", "1"); } catch (e) {} D.boot(); }
  function confirmCode(to, mode, info) { var p = { kind: "signup", to: to, at: Date.now() }; savePending(p); E.code(p, mode, info); }

  E.auth = function (mode, notice, prefill) {
    var a = app(); D.shell.unmount();
    var tab = mode === "up" ? "up" : "in", busy = false;
    var email = el("input", { type: "email", id: "em", autocomplete: "email", inputmode: "email", dir: "ltr", placeholder: "name@gmail.com", value: prefill || "" });
    var pw = pwField("pw", "current-password"), hint = el("p", { class: "muted small", id: "pwHint" }), head = el("div");
    var btn = el("button", { class: "btn primary", type: "submit", id: "authGo" });
    var forgot = el("button", { class: "btn quiet sm", type: "button", id: "forgotBtn", text: "نسيت كلمة المرور؟", onclick: function () { E.forgot(email.value.trim()); } });
    var seg = el("div", { class: "seg auth-seg", role: "tablist", "aria-label": "دخول أو حساب جديد" }, [["in", "تسجيل دخول"], ["up", "حساب جديد"]].map(function (t) {
      return el("button", { type: "button", role: "tab", class: "seg-b", "data-k": t[0], text: t[1], onclick: function () { if (busy) return; tab = t[0]; paint(); D.msg(form, ""); } });
    }));
    var phoneBtn = cfg("PHONE_AUTH", false) ? el("button", { class: "btn quiet sm", type: "button", text: "ادخل برقم الواتساب", onclick: function () { E.phone(tab); } }) : null;
    var form = el("form", { class: "stack", novalidate: "novalidate", onsubmit: function (ev) { ev.preventDefault(); go(); } }, [seg,
      el("div", null, [el("label", { for: "em", text: "الإيميل" }), email]),
      el("div", null, [el("label", { for: "pw", text: "كلمة المرور" }), pw.box, hint]),
      captchaBox(), btn, forgot, phoneBtn,
      el("button", { class: "btn quiet sm", type: "button", id: "privBtn", text: "الخصوصية وبياناتك", onclick: function () { E.privacy(tab); } })]);
    function paint() {
      [].forEach.call(seg.children, function (b) { var on = b.getAttribute("data-k") === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
      head.replaceChildren(logo(tab === "up" ? "افتح حسابك" : "أهلاً بيك", tab === "up" ? "إيميلك وكلمة مرور، وبعدها ندزلك رمز تأكيد." : "ادخل بإيميلك وكلمة المرور."));
      pw.input.setAttribute("autocomplete", tab === "up" ? "new-password" : "current-password");
      hint.textContent = tab === "up" ? "٨ أحرف أو أكثر. خليها شي تتذكره." : "";
      hint.hidden = tab !== "up";
      btn.textContent = tab === "up" ? "افتح الحساب" : "دخول";
      forgot.hidden = tab === "up";
    }
    function done() { busy = false; btn.disabled = false; paint(); }
    function go() {
      if (busy) return;
      var to = X.normEmail(email.value), p = pw.input.value;
      if (!to) { email.focus(); return D.msg(form, "اكتب إيميل صحيح، مثل name@gmail.com.", true); }
      if (!p) { pw.input.focus(); return D.msg(form, "اكتب كلمة المرور.", true); }
      if (tab === "up" && p.length < 8) { pw.input.focus(); return D.msg(form, "كلمة المرور ٨ أحرف على الأقل.", true); }
      busy = true; btn.disabled = true; btn.textContent = "لحظة…"; D.msg(form, "");
      captchaToken().then(function (tok) {
        if (tab === "up") { var o = { emailRedirectTo: D.appUrl() }; if (tok) o.captchaToken = tok; return D.sb.auth.signUp({ email: to, password: p, options: o }); }
        var q = { email: to, password: p }; if (tok) q.options = { captchaToken: tok }; return D.sb.auth.signInWithPassword(q);
      }).then(function (r) {
        captchaReset(); done();
        var err = r.error, m = err ? String(err.message || "") + " " + String(err.code || "") : "";
        if (tab === "up") {
          if (err) return D.msg(form, X.arErr(err, "ما انفتح الحساب."), true);
          if (r.data && r.data.session) return welcomedBoot();                       // email confirmation switched off in Supabase
          var u = r.data && r.data.user;
          if (u && Array.isArray(u.identities) && u.identities.length === 0) { tab = "in"; paint(); return D.msg(form, "هذا الإيميل عنده حساب. اكتب كلمة المرور واضغط دخول، أو اضغط «نسيت كلمة المرور».", true); }
          return confirmCode(to, "up");
        }
        if (!err) return welcomedBoot();
        if (/not confirmed|email_not_confirmed/i.test(m)) {
          busy = true; btn.disabled = true;
          return D.sb.auth.resend({ type: "signup", email: to, options: { emailRedirectTo: D.appUrl() } }).then(function (rr) {
            done(); if (rr.error && !/rate|security purposes|after/i.test(String(rr.error.message))) return D.msg(form, X.arErr(rr.error, "تعذّر إرسال رمز التأكيد."), true);
            confirmCode(to, "in", "إيميلك ما تأكد بعد. دزّينالك رمز التأكيد.");
          });
        }
        if (/invalid login|invalid_credentials/i.test(m)) return D.msg(form, "الإيميل أو كلمة المرور غلط. إذا فتحت حسابك قبل برمز وبدون كلمة مرور، اضغط «نسيت كلمة المرور» وسوّي وحدة.", true);
        D.msg(form, X.arErr(err, "تعذّر الدخول."), true);
      }).catch(function (x) { captchaReset(); done(); D.msg(form, X.arErr(x, "صار خطأ. جرّب مرة ثانية."), true); });
    }
    paint();
    a.appendChild(el("div", { class: "auth page-in" }, [head, form]));
    if (notice) D.msg(form, notice, true);
    setTimeout(function () { (prefill ? pw.input : email).focus(); }, 60);
  };
  E.password = function () { E.auth("in"); };

  /* WhatsApp code login (only when DAFTER_CONFIG.PHONE_AUTH is true and Twilio is set up in Supabase) */
  E.phone = function (mode) {
    var a = app(); D.shell.unmount();
    var ph = el("input", { type: "tel", id: "ph", autocomplete: "tel-national", inputmode: "tel", dir: "ltr", placeholder: "0770 123 4567" });
    var btn = el("button", { class: "btn primary", type: "submit", id: "sendCode", text: "أرسل الرمز" });
    var form = el("form", { class: "stack", novalidate: "novalidate", onsubmit: function (ev) {
      ev.preventDefault(); if (btn.disabled) return;
      var to = X.normPhone(ph.value); if (!to) { ph.focus(); return D.msg(form, "اكتب رقم عراقي صحيح، مثل 0770 123 4567.", true); }
      btn.disabled = true; var p = { kind: "phone", to: to, at: Date.now() };
      sendCode(p).then(function (r) { btn.disabled = false; if (r.error) return D.msg(form, X.arErr(r.error, "تعذّر إرسال الرمز."), true); savePending(p); E.code(p, mode); })
        .catch(function (x) { btn.disabled = false; D.msg(form, X.arErr(x, "تعذّر إرسال الرمز."), true); });
    } }, [el("div", null, [el("label", { for: "ph", text: "رقم الواتساب" }), el("div", { class: "cc-row", dir: "ltr" }, [el("span", { class: "cc", text: "🇮🇶 +964" }), ph])]), captchaBox(), btn,
      el("button", { class: "btn quiet sm", type: "button", text: "رجوع للإيميل", onclick: function () { E.auth(mode); } })]);
    a.appendChild(el("div", { class: "auth page-in" }, [logo("دخول بالواتساب", "يوصلك رمز من 6 أرقام."), form]));
  };

  /* the code screen: confirm a new email (signup), reset a password (recovery), or a WhatsApp/email code */
  E.code = function (p, mode, info) {
    var a = app(); D.shell.unmount();
    var kind = p.kind, len = kind === "phone" ? 6 : codeLen(), busy = false, left = Math.max(0, 60 - Math.round((Date.now() - p.at) / 1000)), timer = null;
    var code = el("input", { type: "text", id: "otp", class: "otp num", inputmode: "numeric", autocomplete: "one-time-code", dir: "ltr", maxlength: String(len + 6), placeholder: Array(len + 1).join("•"), "aria-label": "الرمز من " + len + " أرقام" });
    var ok = el("button", { class: "btn primary", type: "submit", id: "otpGo", text: kind === "recovery" ? "تأكيد" : "تأكيد ودخول" });
    var resend = el("button", { class: "btn quiet", type: "button", id: "resend" });
    var lead = kind === "phone" ? "دزّينا رمز على واتساب الرقم " : kind === "recovery" ? "إذا الإيميل مسجّل، يوصله رمز تغيير كلمة المرور: " : "دزّينا رمز التأكيد على ";
    var form = el("form", { class: "stack", novalidate: "novalidate", onsubmit: function (ev) { ev.preventDefault(); verify(); } }, [
      el("p", { class: "otp-to" }, [document.createTextNode(lead), el("b", { dir: "ltr", text: kind === "phone" ? X.prettyPhone(p.to) : p.to })]),
      code, ok, resend,
      kind !== "phone" ? el("p", { class: "muted small center", text: "ما وصلك؟ انتظر دقيقة، وشوف «الرسائل غير المرغوبة» (Spam)." }) : null,
      el("button", { class: "btn quiet sm", type: "button", text: kind === "phone" ? "غيّر الرقم" : "غيّر الإيميل", onclick: function () { clearInterval(timer); savePending(null); kind === "phone" ? E.phone(mode) : E.auth(kind === "signup" ? "up" : "in", null, p.to); } })]);
    function tick() {
      resend.disabled = left > 0;
      resend.textContent = left > 0 ? "إعادة الإرسال بعد " + Math.floor(left / 60) + ":" + ("0" + (left % 60)).slice(-2) : "أعد إرسال الرمز";
      if (left > 0) left--; else clearInterval(timer);
    }
    function again() {
      if (kind === "signup") return D.sb.auth.resend({ type: "signup", email: p.to, options: { emailRedirectTo: D.appUrl() } });
      if (kind === "recovery") return D.sb.auth.resetPasswordForEmail(p.to, { redirectTo: D.appUrl() });
      return sendCode({ kind: kind, to: p.to });
    }
    resend.onclick = function () {
      if (left > 0 || busy) return; resend.disabled = true;
      again().then(function (r) {
        if (r && r.error) { resend.disabled = false; return D.msg(form, X.arErr(r.error, "تعذّر إرسال الرمز."), true); }
        p.at = Date.now(); savePending(p); left = 60; clearInterval(timer); timer = setInterval(tick, 1000); tick(); D.msg(form, "دزّينا رمز جديد.");
      }).catch(function (x) { resend.disabled = false; D.msg(form, X.arErr(x, "تعذّر إرسال الرمز."), true); });
    };
    function verify() {
      if (busy) return;
      var t = X.codeDigits(code.value, len); code.value = t;
      if (t.length !== len) { code.focus(); return D.msg(form, "الرمز " + len + " أرقام.", true); }
      busy = true; ok.disabled = true; ok.textContent = "نتأكد…";
      /* type "email" accepts both the sign-up confirmation code and the password-reset code */
      var q = kind === "phone" ? { phone: p.to, token: t, type: "sms" } : { email: p.to, token: t, type: "email" };
      D.sb.auth.verifyOtp(q).then(function (r) {
        busy = false; ok.disabled = false; ok.textContent = kind === "recovery" ? "تأكيد" : "تأكيد ودخول";
        if (r.error || !r.data || !r.data.session) { code.select(); return D.msg(form, X.arErr(r.error || {}, "الرمز غلط. تأكد منه وجرّب مرة ثانية."), true); }
        clearInterval(timer); savePending(null);
        if (kind === "recovery") { D.recovering = true; D.user = r.data.session.user; return E.recovery(); }
        if (kind === "signup") D.justConfirmed = true;
        welcomedBoot();
      }).catch(function (x) { busy = false; ok.disabled = false; ok.textContent = "تأكيد"; D.msg(form, X.arErr(x, "تعذّر التأكيد."), true); });
    }
    code.addEventListener("input", function () { var t = X.codeDigits(code.value, len); if (t !== code.value) code.value = t; D.msg(form, ""); if (t.length === len) verify(); });
    a.appendChild(el("div", { class: "auth page-in" }, [logo(kind === "signup" ? "أكّد إيميلك" : kind === "recovery" ? "رمز تغيير كلمة المرور" : "اكتب الرمز", kind === "signup" ? "اكتب الرمز وتدخل مباشرة." : null), form]));
    if (info) D.msg(form, info);
    tick(); timer = setInterval(tick, 1000);
    setTimeout(function () { code.focus(); }, 60);
  };

  E.privacy = function (back) {
    var a = app(); D.shell.unmount();
    a.appendChild(el("div", { class: "auth page-in" }, [el("h1", { text: "الخصوصية وبياناتك" }), D.privacyContent(), el("button", { class: "btn secondary", type: "button", text: "رجوع", onclick: function () { E.auth(back || "in"); } })]));
  };
  /* forgot password: a 6-digit code to the email, then a new password (the reset link in older emails still works too) */
  E.forgot = function (prefill) {
    var a = app(); D.shell.unmount();
    var email = el("input", { type: "email", id: "fem", autocomplete: "email", inputmode: "email", dir: "ltr", value: prefill || "", placeholder: "name@gmail.com" });
    var btn = el("button", { class: "btn primary", type: "submit", id: "forgotGo", text: "أرسل الرمز" });
    var form = el("form", { class: "stack", novalidate: "novalidate", onsubmit: function (ev) {
      ev.preventDefault(); if (btn.disabled) return;
      var to = X.normEmail(email.value); if (!to) { email.focus(); return D.msg(form, "اكتب إيميل صحيح.", true); }
      btn.disabled = true;
      captchaToken().then(function (tok) { var o = { redirectTo: D.appUrl() }; if (tok) o.captchaToken = tok; return D.sb.auth.resetPasswordForEmail(to, o); }).then(function (r) {
        captchaReset(); btn.disabled = false; if (r.error) return D.msg(form, X.arErr(r.error, "تعذّر الإرسال."), true);
        var p = { kind: "recovery", to: to, at: Date.now() }; savePending(p); E.code(p, "in");
      }).catch(function (x) { captchaReset(); btn.disabled = false; D.msg(form, X.arErr(x, "تعذّر الإرسال."), true); });
    } }, [el("p", { class: "muted", text: "اكتب إيميلك، ندزلك رمز، وبعدها تختار كلمة مرور جديدة." }), el("div", null, [el("label", { for: "fem", text: "الإيميل" }), email]), captchaBox(), btn,
      el("button", { class: "btn quiet", type: "button", text: "رجوع", onclick: function () { E.auth("in", null, email.value.trim()); } })]);
    a.appendChild(el("div", { class: "auth page-in" }, [logo("نسيت كلمة المرور", null), form]));
  };
  /* shown after the user opens the reset link from the email */
  E.recovery = function (fromAccount) {
    var a = app(); D.shell.unmount();
    var p1 = pwField("np1", "new-password"), p2 = pwField("np2", "new-password");
    var btn = el("button", { class: "btn primary", type: "submit", id: "newPwGo", text: "احفظ كلمة المرور" });
    var form = el("form", { class: "stack", novalidate: "novalidate", onsubmit: function (ev) {
      ev.preventDefault(); if (btn.disabled) return;
      if (p1.input.value.length < 8) { p1.input.focus(); return D.msg(form, "كلمة المرور ٨ أحرف على الأقل.", true); }
      if (p1.input.value !== p2.input.value) { p2.input.focus(); return D.msg(form, "الكلمتين مو متطابقات.", true); }
      btn.disabled = true;
      D.sb.auth.updateUser({ password: p1.input.value }).then(function (r) {
        btn.disabled = false; if (r.error) return D.msg(form, X.arErr(r.error, "ما تغيّرت"), true);
        D.recovering = false; savePending(null); D.toast("تغيّرت كلمة المرور ✓"); welcomedBoot();
      }).catch(function (x) { btn.disabled = false; D.msg(form, X.arErr(x, "ما تغيّرت"), true); });
    } }, [el("div", null, [el("label", { for: "np1", text: "كلمة المرور الجديدة (٨ أحرف أو أكثر)" }), p1.box]), el("div", null, [el("label", { for: "np2", text: "أعد كتابتها" }), p2.box]), btn,
      el("button", { class: "btn quiet sm", type: "button", text: fromAccount ? "رجوع" : "بعدين", onclick: function () { D.recovering = false; savePending(null); D.boot(); } })]);
    a.appendChild(el("div", { class: "auth page-in" }, [logo("كلمة مرور جديدة", fromAccount ? null : "انتأكد إيميلك. اختار كلمة مرور تدخل بيها بعدين."), form]));
    setTimeout(function () { p1.input.focus(); }, 60);
  };

  /* ---------- onboarding ---------- */
  var DAYS = [["sat", "السبت"], ["sun", "الأحد"], ["mon", "الاثنين"], ["tue", "الثلاثاء"], ["wed", "الأربعاء"], ["thu", "الخميس"], ["fri", "الجمعة"]];
  var CHIP_IC = {
    roles: { gov_employee: "building", private_employee: "briefcase", medical: "heart", student: "book", business_owner: "store", freelancer: "laptop", daily_income: "wrench", other: "sparkle" },
    peak: { morning: "sunrise", afternoon: "sun", evening: "sunset", night: "moon" },
    incomeKinds: { gov_salary: "building", private_salary: "briefcase", clinic: "heart", freelance: "laptop", business: "store", daily: "calendar" },
    commitments: { rent: "house", installment: "card", debt: "swap", generator: "zap", internet: "wifi", electricity: "bolt", family: "users", house: "cart", study: "cap" },
    areas: { food: "utensils", fuel: "fuel", home: "house", study: "book", health: "heart", family: "users", fun: "ticket", clothes: "bag" },
    wantSave: { yes: "target" },
    goals: { time: "clock", productivity: "bolt", study: "cap", work: "briefcase", finance: "wallet", saving: "target", spending: "scissors", sport: "heart", family: "users", habits: "sparkle" },
    prefs: { morning: "sunrise", evening: "moon", weekly: "chart", spend: "receipt", commit: "bell", ai: "bot" }
  };
  function chipIcon(field, key) { var n = (CHIP_IC[field] || {})[key]; return n ? D.icon(n, 18) : null; }
  var STEPS = [
    { id: "who", title: "من أنت؟", why: "نستخدم هذا فقط لنخاطبك باسمك ونرتب لك لوحة تناسب وضعك.", fields: [
      { k: "name", type: "text", label: "اسمك", ph: "مثال: محمد" },
      { k: "age", type: "number", label: "العمر (اختياري)", opt: true },
      { k: "city", type: "text", label: "المدينة (اختياري)", opt: true },
      { k: "roles", type: "chips", multi: true, label: "شنو وضعك؟ تكدر تختار أكثر من وحد", opts: [["gov_employee", "موظف حكومي", ""], ["private_employee", "موظف قطاع خاص", ""], ["medical", "طبيب أو صاحب عيادة", ""], ["student", "طالب جامعي", ""], ["business_owner", "صاحب مشروع", ""], ["freelancer", "عمل حر", ""], ["daily_income", "أعمال يومية", ""], ["other", "أخرى", ""]] }
    ] },
    { id: "day", title: "كيف تقضي يومك؟", why: "حتى نقترح لك أوقاتاً واقعية للمهام. كله اختياري.", fields: [
      { k: "wake", type: "time", label: "وقت الاستيقاظ", opt: true }, { k: "sleep", type: "time", label: "وقت النوم", opt: true },
      { k: "workStart", type: "time", label: "بداية الدوام أو العمل", opt: true }, { k: "workEnd", type: "time", label: "نهاية الدوام أو العمل", opt: true },
      { k: "offDays", type: "chips", multi: true, label: "أيام العطلة", opts: DAYS.map(function (d) { return [d[0], d[1], ""]; }), opt: true },
      { k: "peak", type: "chips", label: "متى تكون أنشط؟", opts: [["morning", "الصباح", ""], ["afternoon", "بعد الظهر", ""], ["evening", "المساء", ""], ["night", "الليل", ""]], opt: true }
    ] },
    { id: "money", title: "وضعك المالي", why: "حتى نعرض لك الأرقام الصحيحة. ما نطلب أرقام حسابات ولا بيانات بنكية، وتكدر تتخطى أي سؤال.", fields: [
      { k: "incomeKinds", type: "chips", multi: true, label: "من وين دخلك؟", opts: [["gov_salary", "راتب حكومي", ""], ["private_salary", "راتب خاص", ""], ["clinic", "دخل عيادة", ""], ["freelance", "عمل حر", ""], ["business", "مشروع تجاري", ""], ["daily", "دخل يومي أو أسبوعي", ""], ["none", "ما عندي دخل حالياً", "—"]], opt: true },
      { k: "salary", type: "money", label: "الراتب الشهري بالدينار (اختياري)", opt: true, showIf: function (a) { return has(a.incomeKinds, "gov_salary") || has(a.incomeKinds, "private_salary"); } },
      { k: "payDay", type: "number", label: "يوم استلام الراتب من الشهر (1-31)", opt: true, min: 1, max: 31, showIf: function (a) { return has(a.incomeKinds, "gov_salary") || has(a.incomeKinds, "private_salary"); } },
      { k: "commitments", type: "chips", multi: true, label: "شنو عندك من التزامات؟", opts: [["rent", "إيجار", ""], ["installment", "أقساط", ""], ["debt", "ديون", ""], ["generator", "مولدة أهلية", ""], ["internet", "إنترنت", ""], ["electricity", "كهرباء", ""], ["family", "التزامات عائلية", ""], ["house", "مصروف البيت", ""], ["study", "دراسة وجامعة", ""]], opt: true }
    ] },
    { id: "spend", title: "نمط الإنفاق", why: "حتى نركّز على التصنيفات اللي تهمك.", fields: [
      { k: "areas", type: "chips", multi: true, label: "أهم مجالات صرفك", opts: [["food", "الطعام", ""], ["fuel", "البنزين", ""], ["home", "البيت", ""], ["study", "الدراسة", ""], ["health", "الصحة", ""], ["family", "العائلة", ""], ["fun", "الترفيه", ""], ["clothes", "الملابس", ""]], opt: true },
      { k: "tracking", type: "chips", label: "هل تسجل مصروفاتك هسه؟", opts: [["yes", "نعم", ""], ["sometimes", "أحياناً", ""], ["no", "لا", ""]], opt: true },
      { k: "wantSave", type: "chips", label: "هل عندك هدف ادخار؟", opts: [["yes", "نعم", ""], ["no", "لا", ""]], opt: true },
      { k: "wantReduce", type: "chips", label: "تريد تقلل مصروفاتك؟", opts: [["yes", "نعم", ""], ["no", "لا", ""]], opt: true }
    ] },
    { id: "goals", title: "شنو تريد تغيّر بحياتك؟", why: "اختر اللي يهمك، وتكدر تغيّره بعدين.", fields: [
      { k: "goals", type: "chips", multi: true, label: "أهدافك", opts: [["time", "تنظيم الوقت", ""], ["productivity", "زيادة الإنتاجية", ""], ["study", "النجاح بالدراسة", ""], ["work", "تطوير العمل", ""], ["finance", "تحسين وضعي المالي", ""], ["saving", "الادخار", ""], ["spending", "تقليل المصروفات", ""], ["sport", "الرياضة", ""], ["family", "تنظيم الحياة العائلية", ""], ["habits", "بناء عادات جديدة", ""]], opt: true }
    ] },
    { id: "prefs", title: "كيف تحب نرتّب يومك؟", why: "هذي تفضيلات تُحفظ الآن. التذكيرات والتقارير نفسها تتفعّل بمراحل لاحقة، ولن ننبّهك بشي قبل ما نبنيه.", fields: [
      { k: "prefs", type: "chips", multi: true, label: "اختر اللي يناسبك", opts: [["morning", "تذكير صباحي", ""], ["evening", "مراجعة نهاية اليوم", ""], ["weekly", "تقرير أسبوعي", ""], ["spend", "متابعة المصروفات", ""], ["commit", "تنبيهات الالتزامات", ""], ["ai", "مساعد يقترح تنظيم اليوم", ""]], opt: true }
    ] }
  ];
  function has(a, v) { return Array.isArray(a) && a.indexOf(v) !== -1; }

  E.onboarding = function (setup, startStep) {
    var a = app(); D.shell.unmount();
    setup = setup || {}; var ans = setup.answers || {}; var step = Math.max(-1, Math.min(startStep === undefined ? (setup.step === undefined ? -1 : setup.step) : startStep, STEPS.length - 1));
    var root = el("div", { class: "onb page-in" }); a.appendChild(root);
    function persist(done) { setup.answers = ans; setup.step = step; return D.db.saveSetup(setup, done, ans.name !== undefined ? (ans.name || "").trim() : undefined, occupation()); }
    function occupation() { var r = ans.roles || []; if (!r.length) return null; return r.length > 1 ? "multi_income" : r[0]; }
    function later() { try { sessionStorage.setItem("dafter-skip-setup", "1"); } catch (e) {} persist(false).then(D.boot, D.boot); }
    function draw() {
      root.textContent = "";
      if (step < 0) {
        root.appendChild(el("div", { class: "onb-in" }, [el("h1", { text: "خلّينا نتعرف على حياتك" }), el("p", { class: "muted", text: "حتى نرتّب يومك على مقاسك، نحتاج نعرف شوية تفاصيل عن يومك وأهدافك." }),
          el("div", { class: "stack" }, [el("button", { class: "btn primary", type: "button", text: "ابدأ رحلتك", onclick: function () { step = 0; draw(); } }), el("button", { class: "btn quiet", type: "button", text: "أكمل لاحقاً", onclick: later })])]));
        return;
      }
      var s = STEPS[step];
      root.appendChild(el("div", { class: "prog", role: "progressbar", "aria-valuemin": "1", "aria-valuemax": String(STEPS.length), "aria-valuenow": String(step + 1), "aria-label": "تقدم الإعداد" }, [el("div", { style: "width:" + Math.round(((step + 1) / STEPS.length) * 100) + "%" })]));
      root.appendChild(el("div", { class: "muted small", text: "الخطوة " + (step + 1) + " من " + STEPS.length }));
      var box = el("div", { class: "onb-in" }, [el("h1", { text: s.title }), el("p", { class: "why", text: "ليش نسأل؟ " + s.why })]);
      var form = el("form", { class: "stack", onsubmit: function (e) { e.preventDefault(); next(); } });
      function build() {
        form.textContent = "";
        s.fields.forEach(function (f) {
          if (f.showIf && !f.showIf(ans)) return;
          var wrap = el("div", null, [el("label", { for: "f_" + f.k, text: f.label })]);
          if (f.type === "chips") {
            var g = el("div", { class: "chips", role: f.multi ? "group" : "radiogroup", "aria-label": f.label });
            f.opts.forEach(function (o) {
              var on = f.multi ? has(ans[f.k], o[0]) : ans[f.k] === o[0];
              g.appendChild(el("button", { class: "chip" + (on ? " on" : ""), type: "button", "aria-pressed": String(on), onclick: function () {
                if (f.multi) { var cur = (ans[f.k] || []).slice(), i = cur.indexOf(o[0]); if (i >= 0) cur.splice(i, 1); else cur.push(o[0]); ans[f.k] = cur; }
                else ans[f.k] = ans[f.k] === o[0] ? undefined : o[0];
                build();
              } }, [chipIcon(f.k, o[0]), document.createTextNode(o[1])]));
            });
            wrap.appendChild(g);
          } else {
            var money = f.type === "money";
            var inp = el("input", { id: "f_" + f.k, type: money ? "text" : f.type, placeholder: f.ph || null, min: f.min, max: f.max, inputmode: f.type === "number" || money ? "numeric" : null, autocomplete: money ? "off" : null, class: f.type === "text" ? null : "num", value: ans[f.k] === undefined || ans[f.k] !== ans[f.k] ? "" : money ? D.fmt(ans[f.k]) : String(ans[f.k]) });
            if (money) D.amount.field(inp);
            inp.addEventListener("input", function () { ans[f.k] = money ? (inp.value.trim() === "" ? undefined : inp.num()) : f.type === "number" ? (inp.value === "" ? undefined : Number(D.amount.digits(inp.value))) : inp.value; });
            wrap.appendChild(inp);
          }
          form.appendChild(wrap);
        });
      }
      build(); box.appendChild(form);
      var last = step === STEPS.length - 1;
      box.appendChild(el("div", { class: "stack", style: "margin-top:20px" }, [
        el("button", { class: "btn primary", type: "button", text: last ? "خلّص وابدأ" : "التالي", onclick: next }),
        el("div", { class: "row2" }, [el("button", { class: "btn secondary", type: "button", text: "رجوع", onclick: function () { persist(false); step--; draw(); } }), el("button", { class: "btn quiet", type: "button", text: "تخطَّ هذه الخطوة", onclick: skip })]),
        el("button", { class: "btn quiet sm", type: "button", text: "أكمل لاحقاً", onclick: later })
      ]));
      root.appendChild(box);
      var first = form.querySelector("input"); if (first && !D.reduceMotion()) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) {} }, 60);
    }
    function skip() { persist(false); step++; if (step >= STEPS.length) return finish(); draw(); }
    function next() {
      if (step === 0 && !(ans.name || "").trim()) return D.msg(root.querySelector(".onb-in"), "اكتب اسمك، أو اضغط تخطَّ.", true);
      if (ans.payDay !== undefined && (ans.payDay < 1 || ans.payDay > 31)) return D.msg(root.querySelector(".onb-in"), "يوم الراتب يكون من 1 إلى 31.", true);
      if (ans.salary !== undefined && !(ans.salary > 0)) { var si = D.$("f_salary"); return D.msg(root.querySelector(".onb-in"), (si && si.bad && si.bad()) || "الراتب لازم يكون رقماً موجباً.", true); }
      persist(false); step++; if (step >= STEPS.length) return finish(); draw();
    }
    function finish() {
      var jobs = [];
      if (ans.salary > 0 && !setup.salaryCreated) {
        jobs.push(D.db.insert("income_sources", { name: has(ans.incomeKinds, "gov_salary") ? "راتب حكومي" : "راتب", kind: has(ans.incomeKinds, "gov_salary") ? "gov_salary" : "private_salary", frequency: "monthly", expected_amount: ans.salary, pay_day: ans.payDay || null }).then(function () { setup.salaryCreated = true; }));
      }
      setup.answers = ans; setup.step = STEPS.length - 1;
      Promise.all(jobs).then(function () { return persist(true); }).then(function () { try { sessionStorage.removeItem("dafter-skip-setup"); } catch (e) {} D.go("/"); D.boot(); })
        .catch(function (x) { D.msg(root.querySelector(".onb-in"), "ما انحفظ: " + x.message, true); });
    }
    draw();
  };
})(window);
