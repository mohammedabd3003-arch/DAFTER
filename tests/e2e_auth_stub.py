# Sign-in with a STUBBED Supabase client (real emails can't be received here).
# Flow: email + password. New account -> 6-digit confirmation code -> straight in. Forgot -> code -> new password.
import sys, json
from playwright.sync_api import sync_playwright
STUB="""window.supabase={createClient:function(u,k,opt){window.__opt=opt;window.__calls=[];var cb=null,sess=null;
 var users=window.__users||{'old@x.com':{pw:'goodpass1',confirmed:true},'new@x.com':{pw:'goodpass1',confirmed:false}};
 var chain=function(){var c={};['select','eq','order','limit','maybeSingle','single','insert','update','upsert','delete','gte','lte','in','is','neq','match'].forEach(function(m){c[m]=function(){return c}});c.then=function(r){return Promise.resolve({data:[],error:null}).then(r)};return c};
 function inn(e){sess={user:{id:'u1',email:e}};return {data:{session:sess,user:sess.user},error:null}}
 return {from:chain,rpc:function(){return Promise.resolve({data:null,error:null})},auth:{
 getSession:function(){return Promise.resolve({data:{session:sess}})},
 onAuthStateChange:function(f){cb=f;window.__fire=function(ev){cb(ev,null)};return {data:{subscription:{}}}},
 signUp:function(o){window.__calls.push(['signup',o]);if(window.__failSend)return Promise.resolve({data:{},error:{message:window.__failSend}});
   if(users[o.email]&&users[o.email].confirmed)return Promise.resolve({data:{user:{id:'x',identities:[]},session:null},error:null});
   users[o.email]={pw:o.password,confirmed:false};return Promise.resolve({data:{user:{id:'u1',identities:[{id:'i'}]},session:null},error:null})},
 signInWithPassword:function(o){window.__calls.push(['pw',o]);var u=users[o.email];
   if(!u||u.pw!==o.password)return Promise.resolve({data:{},error:{message:'Invalid login credentials',code:'invalid_credentials'}});
   if(!u.confirmed)return Promise.resolve({data:{},error:{message:'Email not confirmed',code:'email_not_confirmed'}});return Promise.resolve(inn(o.email))},
 resend:function(o){window.__calls.push(['resend',o]);return Promise.resolve({data:{},error:null})},
 verifyOtp:function(o){window.__calls.push(['verify',o]);if(o.token==='123456'){if(users[o.email])users[o.email].confirmed=true;return Promise.resolve(inn(o.email||o.phone))}return Promise.resolve({data:{},error:{message:'Token has expired or is invalid',code:'otp_expired'}})},
 signInWithOtp:function(o){window.__calls.push(['otp',o]);return Promise.resolve({data:{},error:null})},
 resetPasswordForEmail:function(e,o){window.__calls.push(['reset',e,o]);return Promise.resolve({error:null})},
 updateUser:function(o){window.__calls.push(['update',o]);if(o.password&&o.password.length<8)return Promise.resolve({error:{message:'Password should be at least 8 characters',code:'weak_password'}});return Promise.resolve({data:{user:sess&&sess.user},error:null})},
 signOut:function(){sess=null;return Promise.resolve({error:null})}}}}};"""
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
def page(p, phone=False, url="file:///home/claude/dafter/index.html", w=390):
  ctx = p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]).new_context(viewport={"width":w,"height":844})
  pg=ctx.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
  cfg='window.DAFTER_CONFIG={SUPABASE_URL:"https://x.supabase.co",SUPABASE_ANON_KEY:"k"'+(',PHONE_AUTH:true' if phone else '')+'};'
  pg.route("**/app/config.js",lambda r:r.fulfill(body=cfg,content_type="application/javascript"))
  pg.route("**/supabase-js**",lambda r:r.fulfill(body=STUB,content_type="application/javascript"))
  pg.goto(url); pg.wait_for_timeout(900); return ctx,pg,errs
calls=lambda pg,k=None:[x for x in pg.evaluate("window.__calls||[]") if k is None or x[0]==k]
txt=lambda pg:pg.inner_text(".auth")
with sync_playwright() as p:
  # ---------- sign up -> code -> in
  ctx,pg,errs=page(p)
  ok("session kept on the phone + auto refresh", pg.evaluate("JSON.stringify(window.__opt)")=='{"auth":{"persistSession":true,"autoRefreshToken":true,"detectSessionInUrl":true}}')
  pg.click("button:has-text('ابدأ رحلتك')"); pg.wait_for_timeout(250)
  ok("start -> 'حساب جديد' tab with email + password", pg.locator(".auth-seg .seg-b.on").get_attribute("data-k")=="up" and pg.locator("#em").count()==1 and pg.locator("#pw").count()==1)
  ok("new-password autofill + 8-char hint", pg.get_attribute("#pw","autocomplete")=="new-password" and "٨ أحرف" in txt(pg))
  pg.fill("#em","bad"); pg.fill("#pw","goodpass1"); pg.click("#authGo"); pg.wait_for_timeout(200)
  ok("bad email -> Arabic, nothing sent", "إيميل صحيح" in txt(pg) and not calls(pg))
  pg.fill("#em"," Ali@Gmail.COM "); pg.fill("#pw","short"); pg.click("#authGo"); pg.wait_for_timeout(200)
  ok("short password refused before sending", "٨ أحرف على الأقل" in txt(pg) and not calls(pg))
  pg.click(".pw-eye"); ok("eye shows the password", pg.get_attribute("#pw","type")=="text" and pg.get_attribute(".pw-eye","aria-pressed")=="true"); pg.click(".pw-eye")
  pg.fill("#pw","mypassword9"); pg.evaluate("()=>{const b=document.querySelector('#authGo');b.click();b.click();b.click();}"); pg.wait_for_timeout(600)
  c=calls(pg,"signup")
  ok("triple tap -> ONE signUp, email lower-cased, redirect = app", len(c)==1 and c[0][1]["email"]=="ali@gmail.com" and c[0][1]["password"]=="mypassword9" and c[0][1]["options"]["emailRedirectTo"].endswith("/dafter/"))
  ok("confirm box: 'أكّد إيميلك' + the email", "أكّد إيميلك" in txt(pg) and "ali@gmail.com" in txt(pg) and pg.locator("#otp").count()==1)
  ok("code field numeric + one-time-code", pg.get_attribute("#otp","inputmode")=="numeric" and pg.get_attribute("#otp","autocomplete")=="one-time-code")
  ok("resend waits 60s", pg.locator("#resend").is_disabled())
  pg.fill("#otp","111111"); pg.wait_for_timeout(400); ok("wrong code -> Arabic", "الرمز" in pg.inner_text(".msgbox, .auth"))
  pg.reload(); pg.wait_for_timeout(900); ok("app reopened -> still on the confirm box", pg.locator("#otp").count()==1 and "أكّد إيميلك" in txt(pg))
  pg.fill("#otp",""); pg.locator("#otp").type("١٢٣٤٥٦"); pg.wait_for_timeout(700)
  v=calls(pg,"verify"); ok("Arabic digits auto-verify (email type) -> straight in", v and v[-1][1]=={"email":"ali@gmail.com","token":"123456","type":"email"} and pg.locator(".auth").count()==0)
  ok("pending cleared + welcomed", pg.evaluate("localStorage.getItem('dafter-otp-pending')") is None and pg.evaluate("localStorage.getItem('dafter-welcomed')")=="1")
  pg.evaluate("()=>{Dafter.user={id:'u1'};Dafter.booted=true;window.__fire('SIGNED_OUT')}"); pg.wait_for_timeout(300)
  ok("expired session -> sign-in with message", "انتهت جلسة الدخول" in txt(pg) and pg.locator(".auth-seg .seg-b.on").get_attribute("data-k")=="in")
  ok("no js errors (sign up)", not errs); errs and print(errs[:3]); ctx.close()

  # ---------- sign in
  ctx,pg,errs=page(p); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  ok("returning user -> 'تسجيل دخول' tab, forgot link visible", pg.locator(".auth-seg .seg-b.on").get_attribute("data-k")=="in" and pg.locator("#forgotBtn").is_visible() and pg.get_attribute("#pw","autocomplete")=="current-password")
  pg.fill("#em","old@x.com"); pg.fill("#pw","wrong"); pg.click("#authGo"); pg.wait_for_timeout(400)
  ok("wrong password -> Arabic + hint for code-only accounts", "كلمة المرور غلط" in txt(pg) and "نسيت كلمة المرور" in txt(pg))
  ok("button usable again", not pg.locator("#authGo").is_disabled())
  pg.fill("#pw","goodpass1"); pg.click("#authGo"); pg.wait_for_timeout(600)
  ok("right password -> in, NO email sent", pg.locator(".auth").count()==0 and not calls(pg,"resend") and not calls(pg,"otp"))
  ok("no js errors (sign in)", not errs); ctx.close()

  # ---------- unconfirmed account tries to sign in -> code resent -> confirm box
  ctx,pg,errs=page(p); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  pg.fill("#em","new@x.com"); pg.fill("#pw","goodpass1"); pg.click("#authGo"); pg.wait_for_timeout(600)
  r=calls(pg,"resend"); ok("not confirmed -> confirmation code resent", r and r[0][1]["type"]=="signup" and r[0][1]["email"]=="new@x.com")
  ok("-> confirm box with explanation", pg.locator("#otp").count()==1 and "ما تأكد بعد" in txt(pg))
  pg.locator("#otp").type("123456"); pg.wait_for_timeout(700); ok("code -> in", pg.locator(".auth").count()==0)
  ok("no js errors (unconfirmed)", not errs); ctx.close()

  # ---------- sign up with an email that already has an account
  ctx,pg,errs=page(p); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  pg.click(".auth-seg .seg-b[data-k=up]"); pg.fill("#em","old@x.com"); pg.fill("#pw","whatever12"); pg.click("#authGo"); pg.wait_for_timeout(500)
  ok("existing email -> switched to sign in with a clear message", pg.locator(".auth-seg .seg-b.on").get_attribute("data-k")=="in" and "عنده حساب" in txt(pg) and pg.locator("#otp").count()==0)
  ok("no js errors (existing)", not errs); ctx.close()

  # ---------- forgot password: code -> new password -> in
  ctx,pg,errs=page(p); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  pg.fill("#em","old@x.com"); pg.click("#forgotBtn"); pg.wait_for_timeout(250)
  ok("forgot screen keeps the email", pg.input_value("#fem")=="old@x.com")
  pg.click("#forgotGo"); pg.wait_for_timeout(500)
  c=calls(pg,"reset"); ok("reset email sent, redirect = app", c and c[0][1]=="old@x.com" and c[0][2]["redirectTo"].endswith("/dafter/"))
  ok("-> code box for the reset", pg.locator("#otp").count()==1 and "تغيير كلمة المرور" in txt(pg))
  pg.locator("#otp").type("123456"); pg.wait_for_timeout(700)
  ok("code -> new password screen", pg.locator("#np1").count()==1)
  pg.fill("#np1","newpass12"); pg.fill("#np2","newpass13"); pg.click("#newPwGo"); pg.wait_for_timeout(200); ok("mismatch refused", "مو متطابقات" in txt(pg) and not calls(pg,"update"))
  pg.fill("#np2","newpass12"); pg.click("#newPwGo"); pg.wait_for_timeout(600)
  u=calls(pg,"update"); ok("password updated -> in", u and u[0][1]=={"password":"newpass12"} and pg.locator(".auth").count()==0)
  pg.evaluate("window.__fire('PASSWORD_RECOVERY')"); pg.wait_for_timeout(300); ok("old reset links still open the new-password screen", pg.locator("#np1").count()==1)
  ok("no js errors (forgot)", not errs); ctx.close()

  # ---------- rate limit on sign up
  ctx,pg,errs=page(p); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  pg.evaluate("window.__failSend='For security purposes, you can only request this after 37 seconds.'")
  pg.click(".auth-seg .seg-b[data-k=up]"); pg.fill("#em","z@x.com"); pg.fill("#pw","goodpass1"); pg.click("#authGo"); pg.wait_for_timeout(400)
  ok("rate limit -> Arabic, stays put", "طلبت رموز كثيرة" in txt(pg) and pg.locator("#otp").count()==0 and not pg.locator("#authGo").is_disabled())
  ctx.close()

  # ---------- an expired confirmation link lands on the app
  ctx,pg,errs=page(p, url="file:///home/claude/dafter/index.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")
  ok("expired link -> sign-in with Arabic notice", "رابط التأكيد انتهى" in pg.inner_text("#app"))
  ok("address cleaned", pg.evaluate("location.hash") in ("#/",""))
  ok("no js errors (link)", not errs); ctx.close()

  # ---------- WhatsApp switched on: still email+password first, WhatsApp as a button
  ctx,pg,errs=page(p, phone=True, w=360); pg.evaluate("localStorage.setItem('dafter-welcomed','1')"); pg.reload(); pg.wait_for_timeout(800)
  pg.click("button:has-text('ادخل برقم الواتساب')"); pg.wait_for_timeout(200)
  pg.fill("#ph","٠٧٧٠ ١٢٣ ٤٥٦٧"); pg.click("#sendCode"); pg.wait_for_timeout(500)
  c=calls(pg,"otp"); ok("WhatsApp -> +9647701234567", c and c[0][1]["phone"]=="+9647701234567" and c[0][1]["options"]["channel"]=="whatsapp")
  pg.locator("#otp").type("123456"); pg.wait_for_timeout(600)
  v=calls(pg,"verify"); ok("verify by sms type", v and v[-1][1]=={"phone":"+9647701234567","token":"123456","type":"sms"})
  ok("fits 360px", pg.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth"))
  ok("no js errors (WhatsApp)", not errs); ctx.close()
bad=[n for n,c in res if not c]; print("FAILED:",bad); print(f"{len(res)-len(bad)}/{len(res)} passed"); sys.exit(1 if bad else 0)
