import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  for theme,w in (("light",390),("dark",360)):
    b,pg=boot(p,{"width":w,"height":844},theme,"#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    n=theme+" "+str(w); pg.wait_for_timeout(700)
    bg=pg.evaluate("()=>{var c=getComputedStyle(document.querySelector('.bottom')); return [c.backgroundColor,c.backdropFilter||c.webkitBackdropFilter]}")
    import re
    alpha=1.0
    m=re.match(r"rgba?\(([^)]*)\)",bg[0]); parts=[x.strip() for x in m.group(1).replace('/',',').split(',')] if m else []
    if len(parts)==4: alpha=float(parts[3])
    ok(n+" bottom nav is opaque", alpha==1.0 and bg[1] in ("none",""," ",None))
    pb=pg.evaluate("()=>parseFloat(getComputedStyle(document.querySelector('#view')).paddingBottom)")
    ok(n+" content has >=140px room under it", pb>=140)
    ok(n+" fab visible on home", pg.evaluate("()=>getComputedStyle(document.querySelector('.fab')).display")!="none")
    # form page: fab hidden
    pg.evaluate("()=>{location.hash='#/daily/new'}"); pg.wait_for_timeout(600)
    ok(n+" fab hidden on the new-task form", pg.evaluate("()=>getComputedStyle(document.querySelector('.fab')).display")=="none")
    # last button reachable above nav
    pg.evaluate("()=>window.scrollTo(0,document.body.scrollHeight)"); pg.wait_for_timeout(200)
    r=pg.evaluate("()=>{var btn=document.querySelector('#view form button[type=submit], #view form .btn.primary'); var nav=document.querySelector('.bottom').getBoundingClientRect(); var b=btn.getBoundingClientRect(); return [b.bottom,nav.top]}")
    ok(n+" save button ends above the nav when scrolled down", r[0] <= r[1]+1)
    # new task via form -> list + toast
    pg.fill("#tt","مهمة تدفق جديدة"); pg.click("#view form .btn.primary"); pg.wait_for_timeout(700)
    ok(n+" after saving, we are on the tasks list (today)", "#/daily" in pg.evaluate("()=>location.hash") and "f=today" in pg.evaluate("()=>location.hash"))
    ok(n+" toast says new task saved", "تم حفظ مهمة جديدة" in pg.inner_text(".toast"))
    ok(n+" new task visible in the list", pg.locator("li.task:has-text('مهمة تدفق جديدة')").count()==1)
    # quick add task
    pg.evaluate("()=>{location.hash='#/'}"); pg.wait_for_timeout(500)
    pg.click(".fab"); pg.wait_for_timeout(400)
    pg.click("button:has-text('مهمة')"); pg.wait_for_timeout(200)
    pg.fill("dialog input[placeholder='شنو المهمة؟']","مهمة سريعة جديدة"); pg.click("dialog button:has-text('حفظ المهمة')"); pg.wait_for_timeout(500)
    ok(n+" quick-add confirms 'تم حفظ مهمة جديدة'", "تم حفظ مهمة جديدة" in pg.inner_text("dialog"))
    pg.wait_for_timeout(1600)
    ok(n+" quick-add then lands on the tasks list", "#/daily" in pg.evaluate("()=>location.hash"))
    ok(n+" quick task listed", pg.locator("li.task:has-text('مهمة سريعة جديدة')").count()==1)
    ok(n+" no horizontal overflow", pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"))
    ok(n+" no page errors", not errs); b.close()
bad=[n for n,c in res if not c]; print(len(res)-len(bad),"/",len(res)); print("FAILED:",bad); sys.exit(1 if bad else 0)
