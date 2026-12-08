# UI wiring test for sign-in / forgot / recovery with a STUBBED supabase client (real Supabase emails cannot be tested here)
import sys
from playwright.sync_api import sync_playwright
STUB="""window.supabase={createClient:function(){window.__calls=[];var cb=null;return {auth:{
 getSession:function(){return Promise.resolve({data:{session:null}})},
 onAuthStateChange:function(f){cb=f;window.__fire=function(ev){cb(ev)};return {data:{subscription:{}}}},
 resetPasswordForEmail:function(e,o){window.__calls.push(['reset',e,o]);return Promise.resolve({error:null})},
 updateUser:function(o){window.__calls.push(['update',o]);return Promise.resolve({error:null})},
 signInWithPassword:function(){return Promise.resolve({error:{message:'Invalid login credentials'}})}}}}};"""
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); pg=br.new_page(viewport={"width":390,"height":844}); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
  pg.route("**/app/config.js",lambda r:r.fulfill(body='window.DAFTER_CONFIG={SUPABASE_URL:"https://x.supabase.co",SUPABASE_ANON_KEY:"k"};',content_type="application/javascript"))
  pg.route("**/supabase-js**",lambda r:r.fulfill(body=STUB,content_type="application/javascript"))
  pg.goto("file:///home/claude/dafter/index.html"); pg.wait_for_timeout(800)
  pg.click("button:has-text('عندي حساب')"); pg.wait_for_timeout(200)
  ok("sign-in has forgot button",pg.locator("#forgotBtn").count()==1)
  pg.fill("#em","a@b.com"); pg.fill("#pw","wrongpass1"); pg.click("button[type=submit]"); pg.wait_for_timeout(300)
  ok("wrong login -> plain Arabic","غلط" in pg.inner_text(".auth"))
  pg.click("#forgotBtn"); pg.wait_for_timeout(200); ok("forgot email prefilled",pg.input_value("#fem")=="a@b.com")
  pg.click("button[type=submit]"); pg.wait_for_timeout(300)
  c=pg.evaluate("window.__calls"); ok("reset called with email + redirectTo",c and c[0][0]=="reset" and c[0][1]=="a@b.com" and "redirectTo" in c[0][2])
  ok("generic success message (no account enumeration)","إذا هذا الإيميل مسجّل" in pg.inner_text(".auth"))
  pg.click("button:has-text('رجوع')"); pg.wait_for_timeout(200); pg.click("#privBtn"); pg.wait_for_timeout(200); ok("privacy from login",pg.locator(".priv .card").count()==6)
  pg.click("button:has-text('رجوع')"); pg.wait_for_timeout(200)
  pg.evaluate("window.__fire('PASSWORD_RECOVERY')"); pg.wait_for_timeout(300); ok("recovery screen shown",pg.locator("#np1").count()==1)
  pg.fill("#np1","short"); pg.fill("#np2","short"); pg.click("button[type=submit]"); pg.wait_for_timeout(200); ok("short password blocked (never sent)",not any(x[0]=="update" and x[1].get("password")=="short" for x in pg.evaluate("window.__calls")))
  pg.fill("#np1","longenough1"); pg.fill("#np2","different1"); pg.click("button[type=submit]"); pg.wait_for_timeout(200); ok("mismatch rejected","متطابق" in pg.inner_text(".auth"))
  pg.fill("#np2","longenough1"); pg.click("button[type=submit]"); pg.wait_for_timeout(400)
  c=pg.evaluate("window.__calls"); ok("updateUser called with new password",any(x[0]=="update" and x[1].get("password")=="longenough1" for x in c))
  ok("no js errors",not errs); print(errs)
bad=[n for n,c in res if not c]; print("FAILED:",bad); sys.exit(1 if bad else 0)
