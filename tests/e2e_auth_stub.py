# Sign-in flow with a STUBBED Supabase client (real emails / WhatsApp can't be received here).
import sys, json
from playwright.sync_api import sync_playwright
STUB="""window.supabase={createClient:function(u,k,opt){window.__opt=opt;window.__calls=[];var cb=null,sess=null,fail=window.__failSend||null;
 var chain=function(){var c={};['select','eq','order','limit','maybeSingle','single','insert','update','upsert','delete','gte','lte','in','is','neq','match'].forEach(function(m){c[m]=function(){return c}});c.then=function(r,j){return Promise.resolve({data:null,error:{message:'stub db'}}).then(r,j)};return c};
 return {from:chain,rpc:function(){return Promise.resolve({data:null,error:null})},auth:{
 getSession:function(){return Promise.resolve({data:{session:sess}})},
 onAuthStateChange:function(f){cb=f;window.__fire=function(ev){cb(ev,null)};return {data:{subscription:{}}}},
 signInWithOtp:function(o){window.__calls.push(['otp',o]);if(window.__failSend)return Promise.resolve({error:{message:window.__failSend}});return Promise.resolve({data:{},error:null})},
 verifyOtp:function(o){window.__calls.push(['verify',o]);if(o.token==='123456'){sess={user:{id:'u1',email:o.email||null,phone:o.phone||null}};return Promise.resolve({data:{session:sess,user:sess.user},error:null})}return Promise.resolve({data:{session:null},error:{message:'Token has expired or is invalid',code:'otp_expired'}})},
 resetPasswordForEmail:function(e,o){window.__calls.push(['reset',e,o]);return Promise.resolve({error:null})},
 updateUser:function(o){window.__calls.push(['update',o]);return Promise.resolve({error:null})},
 signOut:function(){sess=null;return Promise.resolve({error:null})},
 signInWithPassword:function(o){window.__calls.push(['pw',o]);return Promise.resolve({error:{message:'Invalid login credentials'}})}}}}};"""
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
def page(p, phone=False, url="file:///home/claude/dafter/index.html", w=390, keep=None):
  ctx = keep or p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]).new_context(viewport={"width":w,"height":844})
  pg=ctx.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
  cfg='window.DAFTER_CONFIG={SUPABASE_URL:"https://x.supabase.co",SUPABASE_ANON_KEY:"k"'+(',PHONE_AUTH:true' if phone else '')+'};'
  pg.route("**/app/config.js",lambda r:r.fulfill(body=cfg,content_type="application/javascript"))
  pg.route("**/supabase-js**",lambda r:r.fulfill(body=STUB,content_type="application/javascript"))
  pg.goto(url); pg.wait_for_timeout(900); return ctx,pg,errs
calls=lambda pg:pg.evaluate("window.__calls||[]")
with sync_playwright() as p:
  ctx,pg,errs=page(p)
  ok("session kept on the phone + auto refresh", pg.evaluate("JSON.stringify(window.__opt)")=='{"auth":{"persistSession":true,"autoRefreshToken":true,"detectSessionInUrl":true}}')
  pg.click("button:has-text('عندي حساب')"); pg.wait_for_timeout(250)
  ok("email-only when WhatsApp is off (no dead tab)", pg.locator(".seg").count()==0 and pg.locator("#em").count()==1)
  ok("no password field on the main screen", pg.locator("#pw").count()==0)
  pg.fill("#em","not-an-email"); pg.click("#sendCode"); pg.wait_for_timeout(200)
  ok("bad email -> Arabic, nothing sent", "إيميل صحيح" in pg.inner_text(".auth") and not calls(pg))
  pg.fill("#em"," Mohammed@Gmail.COM "); pg.evaluate("()=>{const b=document.querySelector('#sendCode');b.click();b.click();b.click();}"); pg.wait_for_timeout(500)
  c=[x for x in calls(pg) if x[0]=="otp"]
  ok("triple tap sends ONE code", len(c)==1)
  ok("email lower-cased, account auto-created, redirect = app address", c and c[0][1]["email"]=="mohammed@gmail.com" and c[0][1]["options"]["shouldCreateUser"] is True and c[0][1]["options"]["emailRedirectTo"].endswith("/dafter/"))
  ok("code screen shows the email", "mohammed@gmail.com" in pg.inner_text(".auth") and pg.locator("#otp").count()==1)
  ok("code field: numeric + one-time-code autofill", pg.get_attribute("#otp","inputmode")=="numeric" and pg.get_attribute("#otp","autocomplete")=="one-time-code")
  t=pg.inner_text("#resend"); ok("resend waits 60s", pg.locator("#resend").is_disabled() and ("1:00" in t or "0:5" in t))
  pg.fill("#otp","111111"); pg.wait_for_timeout(400)
  ok("wrong/expired code -> Arabic", "الرمز انتهت صلاحيته" in pg.inner_text(".auth") or "الرمز غلط" in pg.inner_text(".auth"))
  # app closed while reading the email -> back on the code screen
  pg.reload(); pg.wait_for_timeout(900)
  ok("reopen app -> still on the code screen", pg.locator("#otp").count()==1 and "mohammed@gmail.com" in pg.inner_text(".auth"))
  pg.fill("#otp",""); pg.locator("#otp").type("١٢٣٤٥٦"); pg.wait_for_timeout(700)
  v=[x for x in calls(pg) if x[0]=="verify"]
  ok("Arabic digits auto-submit at 6 -> verifyOtp(email,'123456','email')", v and v[-1][1]=={"email":"mohammed@gmail.com","token":"123456","type":"email"})
  ok("after success: pending cleared + welcomed", pg.evaluate("localStorage.getItem('dafter-otp-pending')") is None and pg.evaluate("localStorage.getItem('dafter-welcomed')")=="1")
  # session ended by itself
  pg.evaluate("()=>{Dafter.user={id:'u1'};Dafter.booted=true;window.__fire('SIGNED_OUT')}"); pg.wait_for_timeout(300)
  ok("expired session -> sign-in screen with a clear message", "انتهت جلسة الدخول" in pg.inner_text(".auth"))
  ok("no js errors (email flow)", not errs); errs and print(errs[:3]); ctx.close()

  # rate limit
  ctx,pg,errs=page(p); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  pg.evaluate("window.__failSend='For security purposes, you can only request this after 37 seconds.'")
  pg.fill("#em","a@b.com"); pg.click("#sendCode"); pg.wait_for_timeout(400)
  ok("rate limit -> Arabic, stays on the first screen", "طلبت رموز كثيرة" in pg.inner_text(".auth") and pg.locator("#otp").count()==0)
  ok("button usable again after an error", not pg.locator("#sendCode").is_disabled())
  # old password accounts
  pg.click("#pwBtn"); pg.wait_for_timeout(200); pg.fill("#em","a@b.com"); pg.fill("#pw","wrongpass1"); pg.click("button[type=submit]"); pg.wait_for_timeout(300)
  ok("old password login still works (Arabic error)", "كلمة المرور غلط" in pg.inner_text(".auth"))
  pg.click("#forgotBtn"); pg.wait_for_timeout(200); pg.click("button[type=submit]"); pg.wait_for_timeout(300)
  c=[x for x in calls(pg) if x[0]=="reset"]; ok("reset link goes to the app address (no 404)", c and c[0][2]["redirectTo"].endswith("/dafter/"))
  pg.evaluate("window.__fire('PASSWORD_RECOVERY')"); pg.wait_for_timeout(300); ok("recovery screen still works", pg.locator("#np1").count()==1)
  ok("no js errors (password flow)", not errs); ctx.close()

  # an expired confirmation link lands on the app: no 404, no blank page, Arabic notice, address cleaned
  ctx,pg,errs=page(p, url="file:///home/claude/dafter/index.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")
  ok("expired link -> sign-in with Arabic notice", "رابط التأكيد انتهى" in pg.inner_text("#app"))
  ok("address cleaned (router never sees the token/error)", pg.evaluate("location.hash") in ("#/","") )
  ok("no js errors (link)", not errs); ctx.close()

  # WhatsApp switched on
  ctx,pg,errs=page(p, phone=True, w=360); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  ok("WhatsApp tab first, +964 shown", pg.locator(".seg-b.on").get_attribute("data-k")=="phone" and "+964" in pg.inner_text(".auth"))
  pg.fill("#ph","0710 000 0000"); pg.click("#sendCode"); pg.wait_for_timeout(200); ok("non-mobile number refused", "رقم عراقي صحيح" in pg.inner_text(".auth") and not calls(pg))
  pg.fill("#ph","٠٧٧٠ ١٢٣ ٤٥٦٧"); pg.click("#sendCode"); pg.wait_for_timeout(500)
  c=[x for x in calls(pg) if x[0]=="otp"]; ok("Iraqi number -> +9647701234567 by WhatsApp", c and c[0][1]["phone"]=="+9647701234567" and c[0][1]["options"]["channel"]=="whatsapp")
  ok("code screen shows +964 770 123 4567", "+964 770 123 4567" in pg.inner_text(".auth"))
  pg.locator("#otp").type("123456"); pg.wait_for_timeout(600)
  v=[x for x in calls(pg) if x[0]=="verify"]; ok("verify by sms type", v and v[-1][1]=={"phone":"+9647701234567","token":"123456","type":"sms"})
  pg.evaluate("localStorage.removeItem('dafter-otp-pending')"); pg.evaluate("()=>{Dafter.entry.auth('in')}"); pg.wait_for_timeout(200)
  pg.click(".seg-b[data-k=email]"); pg.wait_for_timeout(150); ok("switch to email tab", pg.locator("#em").count()==1)
  ok("fits 360px", pg.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth"))
  ok("no js errors (WhatsApp)", not errs); ctx.close()
bad=[n for n,c in res if not c]; print("FAILED:",bad); print(f"{len(res)-len(bad)}/{len(res)} passed"); sys.exit(1 if bad else 0)
