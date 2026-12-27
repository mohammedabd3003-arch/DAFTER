/* Sign-in helpers (pure; work in the browser and in Node tests).
   - Iraqi phone numbers -> +9647XXXXXXXXX (07701234567, 7701234567, 009647701234567, +964 770 123 4567, ٠٧٧٠...)
   - one-time codes: Arabic/Persian digits accepted, spaces/dashes dropped
   - Supabase/Twilio error messages -> plain Iraqi Arabic (never a raw English error) */
(function (root) {
  "use strict";
  var X = {};
  function latin(s) {
    return String(s == null ? "" : s).replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (c) { return String(c.charCodeAt(0) - 0x06f0); });
  }
  X.latin = latin;

  /* Iraqi mobile numbers are 10 digits after the leading 0 and start with 7 (Asiacell 77x, Zain 78x/79x, Korek 75x ...). */
  X.normPhone = function (raw) {
    var s = latin(raw).replace(/[\s\u00a0\-().\u200e\u200f]/g, "");
    if (s.charAt(0) === "+") s = s.slice(1);
    else if (s.slice(0, 2) === "00") s = s.slice(2);
    if (!/^\d+$/.test(s)) return null;
    if (s.slice(0, 3) === "964") s = s.slice(3);
    if (s.charAt(0) === "0") s = s.slice(1);
    return /^7[3-9]\d{8}$/.test(s) ? "+964" + s : null;
  };
  /* "+9647701234567" -> "+964 770 123 4567" (for display, left-to-right) */
  X.prettyPhone = function (e164) {
    var m = /^\+964(\d{3})(\d{3})(\d{4})$/.exec(e164 || ""); return m ? "+964 " + m[1] + " " + m[2] + " " + m[3] : (e164 || "");
  };
  X.normEmail = function (raw) { var s = String(raw || "").trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : null; };
  /* keep only digits of a typed/pasted code ("١٢٣ ٤٥٦" -> "123456") */
  X.codeDigits = function (raw, max) { return latin(raw).replace(/\D/g, "").slice(0, max || 8); };

  X.arErr = function (e, fallback) {
    var m = String(e && (e.message || e.error_description || e.msg) || e || ""), code = String(e && (e.code || e.error_code) || "");
    if (/over_.*rate_limit|rate.?limit|security purposes|only request this after|too many/i.test(m + " " + code)) return "طلبت رموز كثيرة. انتظر شوية وجرّب مرة ثانية.";
    if (/otp_expired|expired/i.test(m + " " + code)) return "الرمز انتهت صلاحيته. اطلب رمز جديد.";
    if (/invalid.*(otp|token)|token.*invalid|otp.*invalid|incorrect|verification failed/i.test(m + " " + code)) return "الرمز غلط. تأكد منه وجرّب مرة ثانية.";
    if (/captcha/i.test(m + " " + code)) return "تحقق الأمان ما اكتمل. انتظر ثانية وجرّب مرة ثانية.";
    if (/signups? not allowed|signup_disabled/i.test(m + " " + code)) return "إنشاء الحسابات موقوف حالياً.";
    if (/phone.*(already|exists|registered)|already.*(registered|exists)|phone_exists|email_exists/i.test(m + " " + code)) return "هذا الرقم أو الإيميل مربوط بحساب ثاني.";
    if (/invalid.*phone|phone.*invalid|validation_failed.*phone/i.test(m + " " + code)) return "رقم الهاتف مو صحيح.";
    if (/unable to validate email|invalid.*email|email_address_invalid/i.test(m + " " + code)) return "الإيميل مو صحيح.";
    if (/sending.*(confirmation|recovery|magic|email)|email.*send|smtp|mail.*fail/i.test(m + " " + code)) return "تعذّر إرسال الإيميل هسه. جرّب بعد دقيقة.";
    if (/sms|twilio|whatsapp|provider|sending/i.test(m + " " + code)) return "تعذّر إرسال الرمز. جرّب بعد شوية أو ادخل بالإيميل.";
    if (/invalid login|invalid_credentials/i.test(m + " " + code)) return "الإيميل أو كلمة المرور غلط.";
    if (/not confirmed|email_not_confirmed/i.test(m + " " + code)) return "الإيميل ما تأكد بعد. اكتب رمز التأكيد اللي وصلك.";
    if (/weak_password|password should|password is too|at least \d+ char/i.test(m + " " + code)) return "كلمة المرور ضعيفة. خليها ٨ أحرف أو أكثر.";
    if (/same_password|different from the old/i.test(m + " " + code)) return "هذي نفس كلمة المرور القديمة. اختار وحدة جديدة.";
    if ((typeof navigator !== "undefined" && navigator.onLine === false) || /failed to fetch|networkerror|network request failed|load failed/i.test(m)) return "ماكو اتصال بالإنترنت. تأكد من النت وجرّب.";
    return fallback || "صار خطأ. جرّب مرة ثانية.";
  };

  /* errors Supabase puts in the URL after a link (#error=access_denied&error_code=otp_expired ...) */
  X.urlError = function (hash, search) {
    var s = String(hash || "").replace(/^#\/?/, "") + "&" + String(search || "").replace(/^\?/, ""), p = {};
    s.split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) { try { p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " ")); } catch (e) {} } });
    if (!p.error && !p.error_code) return null;
    return /expired/i.test(p.error_code + " " + p.error_description) ? "رابط التأكيد انتهى أو انستخدم قبل. ادخل برمز جديد." : X.arErr({ message: p.error_description, code: p.error_code }, "الرابط ما اشتغل. ادخل برمز جديد.");
  };

  root.DafterAuthX = X;
  if (root.Dafter) root.Dafter.authx = X;
  if (typeof module !== "undefined" && module.exports) module.exports = X;
})(typeof window !== "undefined" ? window : global);
