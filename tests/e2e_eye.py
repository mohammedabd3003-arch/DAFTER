import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
MASK="••••••"
with sync_playwright() as p:
  for theme,w in (("light",390),("dark",360)):
    b,pg=boot(p,{"width":w,"height":844},theme,"#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.evaluate("()=>{sessionStorage.removeItem('dafter_show_money'); var s=Dafter.state.setup; s.dashboard=Object.assign({},s.dashboard||{},{hidden:[]}); Dafter.render();}"); pg.wait_for_timeout(900)
    n=theme+" "+str(w)
    nums=pg.locator(".mny"); cnt=nums.count()
    ok(n+" tile + hero + pills numbers exist (>=4)", cnt>=4)
    ok(n+" all masked by default", all(MASK in (nums.nth(i).inner_text()) for i in range(cnt)))
    ok(n+" no real digits leak in masked amounts", not any(any(ch.isdigit() for ch in nums.nth(i).inner_text()) for i in range(cnt)))
    eyes=pg.locator(".eyebtn"); ok(n+" eye buttons (tile + hero)", eyes.count()>=1)
    ok(n+" eye accessible name + pressed=false", "إظهار" in (eyes.first.get_attribute("aria-label") or "") and eyes.first.get_attribute("aria-pressed")=="false")
    bb=eyes.first.bounding_box(); ok(n+" eye touch target >=44", bb and bb["width"]>=44 and bb["height"]>=44)
    pg.screenshot(path=f"/home/claude/ux/after/eye-masked-{theme}.png")
    h0=pg.evaluate("()=>location.hash")
    eyes.first.click(); pg.wait_for_timeout(900)
    ok(n+" tap eye does not navigate", pg.evaluate("()=>location.hash")==h0)
    ok(n+" all numbers revealed", all(MASK not in nums.nth(i).inner_text() and any(ch.isdigit() for ch in nums.nth(i).inner_text()) for i in range(cnt)))
    ok(n+" label flips to hide", "إخفاء" in (eyes.first.get_attribute("aria-label") or "") and eyes.first.get_attribute("aria-pressed")=="true")
    pg.screenshot(path=f"/home/claude/ux/after/eye-shown-{theme}.png")
    ok(n+" overflow none", pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"))
    eyes.last.click(); pg.wait_for_timeout(700)
    ok(n+" second eye hides again", all(MASK in nums.nth(i).inner_text() for i in range(cnt)))
    ok(n+" no page errors", not errs); b.close()
bad=[n for n,c in res if not c]; print("FAILED:",bad); sys.exit(1 if bad else 0)
