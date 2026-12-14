import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
R=["#/","#/daily","#/daily/new","#/money","#/money/expenses","#/money/income","#/money/income/new","#/money/income/receive","#/money/commitments","#/money/commitments/new","#/money/planned","#/money/budgets","#/goals","#/goals/new","#/calendar","#/family","#/more","#/account","#/scan","#/privacy"]
bad=0
with sync_playwright() as p:
  for w in (320,390):
    b,pg=boot(p,{"width":w,"height":800},"light","#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    for r in R:
      pg.evaluate("(h)=>{location.hash=h}",r); pg.wait_for_timeout(450)
      wide=pg.evaluate("""()=>{const W=innerWidth,o=[];document.querySelectorAll('#view *').forEach(e=>{if(e.closest('.scroll-x,.scan-pages'))return;const x=e.getBoundingClientRect();if(x.width&&(x.left<-1||x.right>W+1))o.push(e.tagName+'.'+e.className)});return [document.scrollingElement.scrollWidth,o.slice(0,3)]}""")
      if wide[0]>w or wide[1]: bad+=1; print("WIDE",w,r,wide)
    # smart card with chips, both sentences
    for t in ("٢٥٠٠٠","هدايا 12 الف"):
      pg.evaluate("()=>{location.hash='#/'}"); pg.wait_for_timeout(450); si=pg.locator("#view .smartbar input"); si.fill(t); si.press("Enter"); pg.wait_for_timeout(500)
      wide=pg.evaluate("""()=>{const W=innerWidth,o=[];document.querySelectorAll('#view *').forEach(e=>{if(e.closest('.scroll-x'))return;const x=e.getBoundingClientRect();if(x.width&&(x.left<-1||x.right>W+1))o.push(e.tagName+'.'+e.className)});return o.slice(0,3)}""")
      if wide: bad+=1; print("WIDE smart",w,t,wide)
    if errs: bad+=1; print("ERR",errs[:3])
    b.close()
print("routes checked, problems:",bad)
