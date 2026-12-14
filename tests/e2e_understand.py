# The iPhone case: "حلاقة ٥ لاف" must be 5,000; "حلاقة 5" must ask; a chosen category is remembered.
import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
def exp(pg,a): return pg.evaluate("async(a)=>(await Dafter.db.all('expenses')).filter(x=>+x.amount===a)", a)
with sync_playwright() as p:
  b,pg=boot(p,{"width":390,"height":844},"light","#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
  cat=pg.evaluate("async()=>(await Dafter.db.categories()).filter(c=>!Dafter.isCommitCat(c.name)).slice(-1)[0].name")
  def say(t):
    pg.evaluate("()=>{location.hash='#/'}"); pg.wait_for_timeout(500); si=pg.locator("#view .smartbar input"); si.fill(t); si.press("Enter"); pg.wait_for_timeout(500)
    return pg.inner_text("#view .scard")
  t=say("حلاقة ٥ لاف"); ok("'حلاقة ٥ لاف' reads 5,000", "5,000" in t and "· 5 د.ع" not in t); ok("summary names it: حلاقة", "حلاقة" in t or "حلاقه" in t)
  pg.click(f"#view .scard .chip:has-text('{cat}')"); pg.click("#view .scard .btn.primary"); pg.wait_for_timeout(600)
  ok("saved 5,000 with the chosen category", len(exp(pg,5000))==1)
  t=say("حلاقة 3 الاف"); ok("next time the category is remembered", cat in t and "شنو التصنيف" not in t)
  t=say("حلاقة 5"); ok("'حلاقة 5' asks 5,000 or 5", "تقصد 5,000 لو 5 دينار" in t)
  pg.click("#view .scard .btn.primary"); pg.wait_for_timeout(300)
  ok("can't save before choosing", "اختار المبلغ" in pg.inner_text("#view .scard") and len(exp(pg,5))==0)
  pg.click("#view .scard .unit-q .chip:has-text('5,000')"); pg.click("#view .scard .btn.primary"); pg.wait_for_timeout(600)
  ok("choosing 5,000 saves exactly one 5,000", len(exp(pg,5000))==2 and len(exp(pg,5))==0)
  t=say("استلمت 2 مليون و200 الف"); ok("income compound 2,200,000", "2,200,000" in t)
  # quick sheet smart box
  pg.evaluate("()=>{location.hash='#/'}"); pg.wait_for_timeout(400); pg.click(".fab"); pg.wait_for_timeout(300)
  pg.click("dialog button[role=tab]:has-text('مصروف')"); pg.wait_for_timeout(150)
  sb=pg.locator("dialog form.smart input"); sb.fill("حلاقة 5"); sb.press("Enter"); pg.wait_for_timeout(300)
  ok("quick: 'حلاقة 5' leaves amount empty and asks", pg.locator("dialog .amt-in").input_value()=="" and "تقصد 5,000 لو 5" in pg.inner_text("dialog"))
  pg.click("dialog .unit-q .chip:has-text('5,000')"); ok("quick: choice fills 5,000", pg.locator("dialog .amt-in").input_value()=="5,000")
  sb.fill("حلاقة ٥ لاف"); sb.press("Enter"); pg.wait_for_timeout(300); ok("quick: '٥ لاف' fills 5,000", pg.locator("dialog .amt-in").input_value()=="5,000")
  sb.fill("2 مليون و200 الف"); sb.press("Enter"); pg.wait_for_timeout(300); ok("quick: compound fills 2,200,000", pg.locator("dialog .amt-in").input_value()=="2,200,000")
  ok("no sideways overflow", pg.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth"))
  ok("no page errors", not errs)
  if errs: print(errs[:3])
  b.close()
bad=[n for n,c in res if not c]; print(f"{len(res)-len(bad)}/{len(res)} passed"); sys.exit(1 if bad else 0)
