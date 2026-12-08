import re,sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
import os
os.makedirs("/tmp/scan",exist_ok=True)
def mk(name,angle=0,dark=False):
    im=Image.new("RGB",(900,1200),(60,60,60) if dark else "white"); d=ImageDraw.Draw(im)
    for i in range(30): d.text((60,60+i*34),"line %d xxxxxxxxxxxx"%i,fill=(200,200,200) if dark else "black")
    if angle: im=im.rotate(angle,expand=False,fillcolor="white")
    p="/tmp/scan/%s.jpg"%name; im.save(p); return p
a=mk("a"); t=mk("tilt",5); dk=mk("dark",0,True); b=mk("b",2)
AR="""مطعم الرافدين
فاتورة رقم: 55812
التاريخ: 2026/12/03
برگر 2 x 6,000 12,000
عصير 3,000
المجموع 15,000
خصم 1,000
ضريبة 700
الإجمالي 14,700
"""
TXT={"a":AR,"tilt":AR,"dark":"Green Pharmacy\nInvoice 90311\nDate 05/12/2026\nAspirin 2,500\nTotal 2,500\n","b":"hello world\n"}
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
  for vp,name in [({"width":390,"height":844},"m"),({"width":1280,"height":800},"d")]:
    pg=br.new_page(viewport=vp); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/app/config.js",lambda r:r.fulfill(body='window.DAFTER_CONFIG={SUPABASE_URL:"",SUPABASE_ANON_KEY:""};',content_type="application/javascript"))
    pg.add_init_script("window.DAFTER_FAKE_OCR=function(b){return window.__txt}")
    pg.goto("file:///home/claude/dafter/index.html"); pg.wait_for_timeout(800)
    pg.click("button:has-text('ابدأ رحلتك')"); pg.click("button:has-text('ابدأ رحلتك')"); pg.fill("#f_name","محمد"); pg.click("button:has-text('طالب جامعي')")
    pg.click("button:has-text('التالي')"); pg.click("button:has-text('تخطَّ هذه الخطوة')"); pg.click("button:has-text('راتب حكومي')"); pg.fill("#f_salary","1000000"); pg.fill("#f_payDay","28")
    for _ in range(4): pg.click("button:has-text('التالي'),button:has-text('خلّص وافتح دفترك')"); pg.wait_for_timeout(100)
    pg.wait_for_timeout(2000)
    pg.evaluate("location.hash='#/scan'"); pg.wait_for_timeout(500)
    ok(name+" capture page",pg.locator("#scanCam").count()==1)
    def run(path,txt):
        pg.evaluate("location.hash='#/money'"); pg.wait_for_timeout(300); pg.evaluate("location.hash='#/scan'"); pg.wait_for_timeout(300)
        pg.evaluate("t=>window.__txt=t",txt)
        pg.set_input_files("input[type=file][multiple]",path); pg.wait_for_selector("#scanGo",timeout=15000); pg.click("#scanGo"); pg.wait_for_selector("#scTotal",timeout=15000)
    run(a,AR)
    ok(name+" total 14,700",pg.input_value("#scTotal")=="14,700")
    ok(name+" store",pg.input_value("#scStore")=="مطعم الرافدين")
    ok(name+" date",pg.eval_on_selector("#scDate","e=>e.value")=="2026-12-03")
    ok(name+" cat chosen",pg.locator("#scCat option:checked").inner_text()=="المطاعم")
    if name=="m": pg.screenshot(path="/tmp/scan/review_m.png",full_page=True)
    # need-ok gate? serial/date high -> maybe no gate
    pg.click("#scSave"); pg.wait_for_timeout(800)
    ok(name+" saved -> expense page",re.search(r"/money/expenses/",pg.url) is not None)
    ok(name+" receipt section",pg.locator("#rcDel").count()==1)
    # duplicate
    run(a,AR); ok(name+" exact dup banner",pg.locator(".dup-exact").count()==1)
    pg.click("#scSave"); pg.wait_for_timeout(300); ok(name+" dup blocked",re.search(r"/scan",pg.url) is not None and pg.locator("#scSave").count()==1)
    pg.check("#scOver"); pg.click("#scSave"); pg.wait_for_timeout(600); ok(name+" dup override saves","/money/expenses/" in pg.url)
    # tilted
    run(t,AR); ok(name+" tilt parsed",pg.input_value("#scTotal")=="14,700")
    # dark english
    run(dk,TXT["dark"]); ok(name+" english total",pg.input_value("#scTotal")=="2,500")
    # non receipt
    run(b,TXT["b"]); ok(name+" not-receipt warning gate",pg.locator(".scan-warn").count()>=1 and pg.locator("#scOk").count()==1)
    pg.click("#scSave"); pg.wait_for_timeout(200); ok(name+" empty total blocked",pg.locator("#scSave").count()==1)
    # multipage
    pg.evaluate("location.hash='#/money'"); pg.wait_for_timeout(300); pg.evaluate("location.hash='#/scan'"); pg.wait_for_timeout(300)
    pg.evaluate("t=>window.__txt=t","مقهى النخيل\nشاي 1,500\nقهوة 2,500\n")
    pg.set_input_files("input[type=file][multiple]",[a,b]); pg.wait_for_selector("#scanGo"); ok(name+" two pages thumbs",pg.locator(".scan-pg").count()==2)
    ok(name+" no js errors",not errs)
    if errs: print(errs)
    pg.close()
  br.close()
bad=[n for n,c in res if not c]; print("FAILED:",bad); sys.exit(1 if bad else 0)
