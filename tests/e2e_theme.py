import sys
sys.path.insert(0,__import__('os').path.dirname(__file__))
from _seed import boot
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  for vp,name in [({"width":390,"height":844},"m"),({"width":1280,"height":800},"d")]:
    b,pg=boot(p,vp,"light"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    th=lambda:pg.evaluate("document.documentElement.getAttribute('data-theme')")
    vis=pg.locator("#themeBtn2").is_visible()
    ok(name+" header theme button visible only on phone",vis==(name=="m"))
    if name=="m":
      a=th(); pg.click("#themeBtn2"); pg.wait_for_timeout(200); ok(name+" one tap flips theme",th()!=a)
      ok(name+" aria-label updated","داكن" in (pg.get_attribute("#themeBtn2","aria-label") or "") or "فاتح" in (pg.get_attribute("#themeBtn2","aria-label") or ""))
      pg.click("#themeBtn2"); pg.wait_for_timeout(200); ok(name+" second tap flips back",th()==a)
      pg.click("#themeBtn2"); pg.wait_for_timeout(100); saved=pg.evaluate("localStorage.getItem('dafter-theme')"); ok(name+" choice saved",saved==th())
      pg.evaluate("h=>location.hash=h","#/money"); pg.wait_for_timeout(400); ok(name+" button on other pages",pg.locator("#themeBtn2").count()==1)
      pg.evaluate("h=>location.hash=h","#/account"); pg.wait_for_timeout(400); ok(name+" button on account page",pg.locator("#themeBtn2").is_visible())
      ok(name+" tap target >=40px",pg.evaluate("(()=>{const r=document.getElementById('themeBtn2').getBoundingClientRect();return r.width>=40&&r.height>=40})()"))
    else:
      pg.click("#themeBtn"); pg.wait_for_timeout(200); ok(name+" side button still works",th()=="dark")
    ok(name+" no js errors",not errs); b.close()
bad=[n for n,c in res if not c]; print("FAILED:",bad); sys.exit(1 if bad else 0)
