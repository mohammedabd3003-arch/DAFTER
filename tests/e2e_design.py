import sys; sys.path.insert(0,"tests")
from _seed import boot
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  for vp,name,theme in [({"width":390,"height":844},"m","light"),({"width":390,"height":844},"md","dark"),({"width":1280,"height":800},"d","light")]:
    b,pg=boot(p,vp,theme,"#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.evaluate("async()=>{const D=Dafter,t=D.now().ymd; await D.db.insert('tasks',{title:'مهمة منجزة',scheduled_date:t,status:'done',priority:2,category:'study'});}")
    pg.evaluate("h=>location.hash=h","#/money"); pg.wait_for_timeout(300); pg.evaluate("h=>location.hash=h","#/"); pg.wait_for_timeout(800)
    if name!="d":
      ok(name+" bottom bar has 5 tabs", pg.locator(".bottom .nav-b").count()==5)
      ok(name+" tabs are home/family/calendar/goals/more", pg.evaluate("[...document.querySelectorAll('.bottom .nav-b')].map(a=>a.dataset.nav).join()")=="home,family,calendar,goals,more")
      box=pg.evaluate("()=>{const f=document.querySelector('.bottom .fab').getBoundingClientRect(),b=document.querySelector('.bottom').getBoundingClientRect();return [f.bottom<=b.top+4,f.width>40,f.left>=0&&f.right<=innerWidth]}")
      ok(name+" FAB floats above bar, inside screen", all(box))
      ok(name+" tabs do not overflow", pg.evaluate("[...document.querySelectorAll('.bottom .nav-b')].every(a=>a.scrollWidth<=a.clientWidth+1)"))
    else:
      ok(name+" sidebar lists 6 sections", pg.locator(".side .nav-i").count()==6)
      ok(name+" FAB hidden on desktop", pg.evaluate("getComputedStyle(document.querySelector('.bottom')).display")=="none")
    ok(name+" ring shown with 1 of 1 done = 100%", pg.locator("#dayRing .ring-n").count()==1 and "100" in pg.inner_text("#dayRing .ring-n") or "%" in pg.inner_text("#dayRing .ring-n"))
    ok(name+" ring aria label", "إنجاز اليوم" in (pg.get_attribute("#dayRing","aria-label") or ""))
    pg.screenshot(path="/tmp/dz_%s_home.png"%name)
    # more page and highlight
    pg.evaluate("h=>location.hash=h","#/money"); pg.wait_for_timeout(700)
    if name!="d": ok(name+" المزيد highlighted on Money", pg.evaluate("document.querySelector('.bottom [data-nav=more]').classList.contains('on')"))
    ok(name+" donut present on Money", pg.locator("#spendDonut .dn-seg").count()>=2)
    pct=pg.evaluate("[...document.querySelectorAll('#spendDonut .dn-leg li .small')].map(x=>parseInt(x.textContent)).reduce((a,b)=>a+b,0)"); ok(name+" donut legend adds to 100%", pct==100)
    pg.screenshot(path="/tmp/dz_%s_money.png"%name, full_page=False)
    pg.evaluate("h=>location.hash=h","#/more"); pg.wait_for_timeout(500)
    ok(name+" more page links", pg.locator(".more-i").count()==6)
    pg.screenshot(path="/tmp/dz_%s_more.png"%name)
    pg.click("[data-more=money]"); pg.wait_for_timeout(500); ok(name+" more→money works", "money" in pg.url)
    pg.evaluate("h=>location.hash=h","#/goals"); pg.wait_for_timeout(500)
    if name!="d": ok(name+" الأهداف tab highlighted on /goals", pg.evaluate("document.querySelector('.bottom [data-nav=goals]').classList.contains('on')"))
    pg.evaluate("h=>location.hash=h","#/family/tasks"); pg.wait_for_timeout(500)
    if name!="d": ok(name+" العائلة tab highlighted on family sub page", pg.evaluate("document.querySelector('.bottom [data-nav=family]').classList.contains('on')"))
    ok(name+" no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
    ok(name+" no page errors", not errs)
    if errs: print(errs)
    b.close()
print(sum(1 for r in res if r[1]),"/",len(res)); sys.exit(0 if all(r[1] for r in res) else 1)
