import re,sys
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
  for vp,name in [({"width":390,"height":844},"m"),({"width":1280,"height":800},"d")]:
    pg=br.new_page(viewport=vp); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/app/config.js",lambda r:r.fulfill(body='window.DAFTER_CONFIG={SUPABASE_URL:"",SUPABASE_ANON_KEY:""};',content_type="application/javascript"))
    pg.goto("file:///home/claude/dafter/index.html"); pg.wait_for_timeout(800)
    pg.click("button:has-text('ابدأ رحلتك')"); pg.click("button:has-text('ابدأ رحلتك')"); pg.fill("#f_name","محمد"); pg.click("button:has-text('طالب جامعي')")
    pg.click("button:has-text('التالي')"); pg.click("button:has-text('تخطَّ هذه الخطوة')"); pg.click("button:has-text('راتب حكومي')"); pg.fill("#f_salary","1000000"); pg.fill("#f_payDay","28")
    for _ in range(4): pg.click("button:has-text('التالي'),button:has-text('خلّص وافتح دفترك')"); pg.wait_for_timeout(100)
    pg.wait_for_timeout(2000)
    go=lambda h:(pg.evaluate("h=>location.hash=h","#/money"),pg.wait_for_timeout(200),pg.evaluate("h=>location.hash=h",h),pg.wait_for_timeout(500))
    # privacy
    go("/privacy"); ok(name+" privacy page",pg.locator(".priv .card").count()==6)
    go("/account"); ok(name+" account links privacy",pg.locator("#accPriv").count()==1)
    # goals empty
    go("/goals"); ok(name+" goals empty state",pg.locator(".empty").count()==1)
    go("/money"); ok(name+" money links goals",pg.locator("#moneyGoals").count()==1)
    # create goal
    go("/goals/new"); pg.fill("#gn","سيارة"); pg.fill("#gt","10000000"); pg.fill("#gs","2000000")
    pg.click("button[type=submit]"); pg.wait_for_timeout(700)
    ok(name+" goal created -> detail","/goals/" in pg.url and pg.url.endswith("/goals/new")==False)
    ok(name+" shows 2,000,000 saved","2,000,000" in pg.inner_text(".goal-big"))
    ok(name+" progress 20%",pg.locator(".gbar").first.get_attribute("aria-valuenow")=="20")
    pg.fill("#ga","1500000"); pg.click("#goalAdd"); pg.wait_for_timeout(600)
    ok(name+" add contribution -> 3,500,000","3,500,000" in pg.inner_text(".goal-big"))
    pg.click("button:has-text('سحب مبلغ')"); pg.fill("#ga","9000000"); pg.click("#goalAdd"); pg.wait_for_timeout(300)
    ok(name+" over-withdraw blocked","3,500,000" in pg.inner_text(".goal-big") and pg.locator(".msg.err").count()>=1)
    # goal on home
    go("/"); pg.wait_for_timeout(500); ok(name+" home goals card","سيارة" in pg.inner_text("body"))
    pg.screenshot(path="/tmp/scan/home_goals_%s.png"%name,full_page=False)
    # delete goal
    go("/goals"); pg.click(".goal-r"); pg.wait_for_timeout(500); pg.once("dialog",lambda d:d.accept()); pg.click("#goalDel"); pg.wait_for_timeout(700)
    ok(name+" goal deleted -> empty",pg.locator(".empty").count()==1)
    # offline bar
    pg.context.set_offline(True); pg.evaluate("window.dispatchEvent(new Event('offline'))"); pg.wait_for_timeout(200)
    ok(name+" offline bar",pg.locator(".offline-bar").count()==1)
    pg.context.set_offline(False); pg.evaluate("window.dispatchEvent(new Event('online'))"); pg.wait_for_timeout(200)
    ok(name+" offline bar gone",pg.locator(".offline-bar").count()==0)
    ok(name+" friendly net error",pg.evaluate("Dafter.friendly(new Error('Failed to fetch'),'ما انحفظ')").find("ما كو اتصال")>0)
    ok(name+" no js errors",not errs)
    if errs: print(errs)
    pg.close()
  br.close()
bad=[n for n,c in res if not c]; print("FAILED:",bad); sys.exit(1 if bad else 0)
