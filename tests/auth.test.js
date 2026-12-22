/* Sign-in helpers: Iraqi phone numbers, codes, Arabic errors. Run: node tests/auth.test.js */
const X = require("../app/auth.js");
let n = 0, bad = 0;
function eq(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", m, "\n  got ", JSON.stringify(a), "\n  want", JSON.stringify(b)); } }
const P = "+9647701234567";
["07701234567", "7701234567", "9647701234567", "+9647701234567", "009647701234567", "+964 770 123 4567", "0770-123-4567", "(0770) 123 4567", "٠٧٧٠١٢٣٤٥٦٧", "۰۷۷۰۱۲۳۴۵۶۷", "+964 0770 123 4567", " 07701234567 "].forEach(s => eq(X.normPhone(s), P, "phone " + s));
eq(X.normPhone("07801234567"), "+9647801234567", "Zain 078");
eq(X.normPhone("07501234567"), "+9647501234567", "Korek 075");
eq(X.normPhone("0770123456"), null, "too short");
eq(X.normPhone("077012345678"), null, "too long");
eq(X.normPhone("07101234567"), null, "not a mobile prefix");
eq(X.normPhone("+447701234567"), null, "UK number refused");
eq(X.normPhone("abc"), null, "letters");
eq(X.normPhone(""), null, "empty");
eq(X.prettyPhone(P), "+964 770 123 4567", "pretty");
eq(X.normEmail(" Mohammed@Gmail.COM "), "mohammed@gmail.com", "email trimmed + lowercase");
eq(X.normEmail("a@b"), null, "email without domain end");
eq(X.codeDigits("١٢٣ ٤٥٦"), "123456", "Arabic code digits");
eq(X.codeDigits("12-34-56-78-99"), "12345678", "code capped at 8");
eq(X.codeDigits("Your code: 482913", 6), "482913", "pasted sentence -> digits");
// Arabic errors (never raw English)
eq(X.arErr({ message: "For security purposes, you can only request this after 42 seconds." }), "طلبت رموز كثيرة. انتظر شوية وجرّب مرة ثانية.", "rate limit");
eq(X.arErr({ message: "Email rate limit exceeded", code: "over_email_send_rate_limit" }), "طلبت رموز كثيرة. انتظر شوية وجرّب مرة ثانية.", "email rate limit");
eq(X.arErr({ message: "Token has expired or is invalid", code: "otp_expired" }), "الرمز انتهت صلاحيته. اطلب رمز جديد.", "expired");
eq(X.arErr({ message: "Invalid OTP" }), "الرمز غلط. تأكد منه وجرّب مرة ثانية.", "invalid code");
eq(X.arErr({ message: "captcha protection: request disallowed (no captcha response)" }), "تحقق الأمان ما اكتمل. انتظر ثانية وجرّب مرة ثانية.", "captcha");
eq(X.arErr({ message: "Signups not allowed for otp" }), "إنشاء الحسابات موقوف حالياً.", "signups off");
eq(X.arErr({ message: "Phone number already registered by another user", code: "phone_exists" }), "هذا الرقم أو الإيميل مربوط بحساب ثاني.", "phone taken");
eq(X.arErr({ message: "Error sending sms OTP to provider" }), "تعذّر إرسال الرمز. جرّب بعد شوية أو ادخل بالإيميل.", "provider failed");
eq(X.arErr({ message: "Invalid login credentials" }), "الإيميل أو كلمة المرور غلط.", "password wrong");
eq(X.arErr({ message: "Failed to fetch" }), "ماكو اتصال بالإنترنت. تأكد من النت وجرّب.", "offline");
eq(X.arErr({ message: "Something odd" }, "تعذّر"), "تعذّر", "fallback");
// URL errors after an old link
eq(X.urlError("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired", ""), "رابط التأكيد انتهى أو انستخدم قبل. ادخل برمز جديد.", "expired link in hash");
eq(X.urlError("#/", ""), null, "normal route has no error");
eq(X.urlError("", "?error=server_error&error_description=Database+error"), "الرابط ما اشتغل. ادخل برمز جديد.", "query error");
console.log(bad ? `${bad}/${n} FAILED` : `auth: ${n}/${n} passed`); process.exit(bad ? 1 : 0);
