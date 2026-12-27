# Sign-in (نرتّبها) — setup and how it works

## How it works
- One screen for new and old users: type the email (or WhatsApp number when switched on) -> a 6-digit code arrives -> type or paste it -> in.
- No password needed. Old accounts that have a password can still use «عندي كلمة مرور قديمة». Same email = same account = same data (user id never changes).
- The session stays on the phone and refreshes by itself (supabase-js persistSession + autoRefreshToken). No code each time the app opens.
- If the app is closed while the user reads the email, it reopens on the code screen (for 50 minutes).
- Expired/used email links, and Supabase errors in the address, show an Arabic message instead of a blank or 404 page; the address is cleaned before the router runs.
- Session ended on its own (expired, revoked) -> sign-in screen with «انتهت جلسة الدخول».
- Errors are always Arabic (app/auth.js arErr). Send button can't be tapped twice. Resend waits 60 s.

## Why the 404 happened
1. Sign-up didn't pass emailRedirectTo, so Supabase used its Site URL (not the app address).
2. The root site (mohammedabd3003-arch.github.io) has no index.html -> 404.
Fixed in the app (emailRedirectTo / redirectTo = app address) + Supabase settings below + root index.html.

## Supabase settings (dashboard)
1. Authentication > URL Configuration
   - Site URL: https://mohammedabd3003-arch.github.io/DAFTER/
   - Redirect URLs: add https://mohammedabd3003-arch.github.io/DAFTER/**
2. Authentication > Emails > SMTP Settings: custom SMTP (REQUIRED). Without it Supabase only emails the project's own team.
   Free: Brevo (300 emails/day). Host smtp-relay.brevo.com, port 587, user/password = Brevo SMTP key (paste it in Supabase yourself).
3. Authentication > Emails > Templates: put the code in BOTH «Confirm signup» and «Magic link» (template below).
4. Authentication > Sign In / Providers > Email: Email enabled, Confirm email ON, Email OTP Length 6, Email OTP Expiration 600.
5. Authentication > Rate Limits: keep defaults (60 s per user between emails, 30 emails/hour). Raise the hourly number before a public launch.
6. Optional bot protection (free Cloudflare Turnstile): site key -> app/config.js TURNSTILE_SITEKEY; secret -> Supabase Auth > Attack Protection.
   Do BOTH at the same time, or every sign-in fails.

Email template (subject: `{{ .Token }} رمز الدخول إلى نرتّبها`):
```html
<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:420px;margin:auto;text-align:center;color:#0D1B32">
  <h2 style="margin:0 0 8px">رمز الدخول إلى نرتّبها</h2>
  <p style="margin:0 0 16px;color:#475569">اكتب هذا الرمز بالتطبيق:</p>
  <div style="font-size:34px;font-weight:700;letter-spacing:8px;direction:ltr;background:#F1F5F9;border-radius:12px;padding:14px 0">{{ .Token }}</div>
  <p style="margin:16px 0 0;color:#64748B;font-size:13px">الرمز يشتغل 10 دقايق. إذا ما طلبته أنت، تجاهل هذي الرسالة.</p>
</div>
```

## WhatsApp later (costs money; off by default)
- Supabase > Authentication > Providers > Phone: enable, provider «Twilio Verify», Account SID + Auth Token + Verify Service SID (paste them in Supabase only; never in the app or GitHub).
- Twilio Verify service: enable the WhatsApp channel.
- app/config.js: PHONE_AUTH: true. The app then shows the واتساب tab first, and «حسابي» shows «رقم الواتساب» to link a number to the current account (same data; a number already used by another account is refused).
- Cost (Twilio Verify): $0.05 per successful verification + WhatsApp authentication fee for Iraq. Roughly $0.06–0.10 per sign-in.

## Check RLS on the live database (SQL Editor) — must return no rows
```sql
select tablename from pg_tables where schemaname = 'public' and rowsecurity = false;
```

## Not done yet (next phases)
- Fingerprint / app lock.
- Short onboarding (name only) for new users — the current onboarding stays.

## تحديث كانون الأول 2026: إيميل + كلمة مرور
- **حساب جديد:** إيميل + كلمة مرور (٨ أحرف أو أكثر) ← يوصله رمز تأكيد من ٦ أرقام ← يكتبه ويدخل مباشرة.
- **دخول:** إيميل + كلمة مرور، وما ينرسل أي إيميل. هذا يقلّل الرسائل وفرص الـ Spam.
  - إذا الحساب ما تأكد بعد، يرجع ينرسل رمز التأكيد ويطلع مربع الرمز.
  - إذا الإيميل عنده حساب من قبل، يحوّله لـ «تسجيل دخول» ويطلع له تنبيه.
- **نسيت كلمة المرور:** رمز من ٦ أرقام ← كلمة مرور جديدة ← دخول. روابط الاستعادة القديمة بعدها تشتغل.
- **الحسابات القديمة اللي انفتحت بالرمز بدون كلمة مرور:** صاحب الحساب يضغط «نسيت كلمة المرور» ويسوي كلمة مرور. أو يروح «حسابي ← كلمة المرور» إذا هو داخل أصلاً.
- **قالب «Reset Password»** بـ Supabase لازم يكون بيه `{{ .Token }}`، مثل قالب «Confirm signup».
- **إعدادات Supabase** تبقى مثل ما هي: Confirm email شغّال، وEmail OTP length = 6.

### تقليل الـ Spam (مجاني): الإرسال من Gmail نفسه
Supabase ← Authentication ← Emails ← SMTP Settings:
- Host `smtp.gmail.com`، Port `465`
- Username: إيميلك الـ Gmail كامل
- Password: «App password» من myaccount.google.com/apppasswords. يحتاج التحقق بخطوتين، و**لا يتحط بأي ملف**.
- Sender email: نفس الـ Gmail. Sender name: نرتّبها.
- الحد بحدود ٥٠٠ إيميل باليوم.
- **الحل الدائم:** دومين خاص، وتوثيقه (DKIM وDMARC) بـ Brevo.
