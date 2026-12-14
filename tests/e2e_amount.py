# R01 in the browser: one amount reader in every money field.
import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
def count(pg,amount): return pg.evaluate("async(a)=>(await Dafter.db.all('expenses')).filter(x=>+x.amount===a).length", amount)
with sync_playwright() as p:
  b,pg=boot(p,{"width":390,"height":844},"light","#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
  ok("onboarding salary 1150000 saved as 1,150,000", pg.evaluate("async()=>+(await Dafter.db.all('income_sources'))[0].expected_amount")==1150000)
  def quick(): 
    pg.evaluate("()=>{location.hash='#/'}"); pg.wait_for_timeout(400); pg.click(".fab"); pg.wait_for_timeout(300)
    pg.click("dialog button[role=tab]:has-text('مصروف')"); pg.wait_for_timeout(150)
  # Arabic-Indic digits live-format and save the right value
  quick(); inp=pg.locator("dialog .amt-in"); inp.fill(""); inp.type("٢٥٠٠٠")
  ok("quick: ٢٥٠٠٠ shows as 25,000", inp.input_value()=="25,000")
  before=count(pg,25000); pg.click("dialog button:has-text('المطاعم')"); pg.click("dialog button:has-text('حفظ المصروف')"); pg.wait_for_timeout(500)
  ok("quick: ٢٥٠٠٠ saved as 25000", count(pg,25000)==before+1)
  # Persian digits
  quick(); inp=pg.locator("dialog .amt-in"); inp.type("۱۷۰۰۰")
  ok("quick: Persian ۱۷۰۰۰ shows as 17,000", inp.input_value()=="17,000")
  pg.click("dialog button:has-text('البنزين')"); pg.click("dialog button:has-text('حفظ المصروف')"); pg.wait_for_timeout(500)
  ok("quick: Persian digits saved as 17000", count(pg,17000)==1)
  # 12.50 is refused, never 1250
  quick(); inp=pg.locator("dialog .amt-in"); inp.type("12.50")
  ok("quick: 12.50 stays as typed (no silent 1,250)", inp.input_value()=="12.50")
  pg.click("dialog button:has-text('البنزين')"); pg.click("dialog button:has-text('حفظ المصروف')"); pg.wait_for_timeout(400)
  ok("quick: 12.50 shows the fraction message", "ما بيه كسور" in pg.inner_text("dialog"))
  ok("quick: nothing saved for 12.50", count(pg,1250)==0 and count(pg,12.5)==0)
  inp.fill(""); inp.type("25.000"); pg.click("dialog button:has-text('حفظ المصروف')"); pg.wait_for_timeout(300)
  ok("quick: 25.000 asks instead of guessing", "النقطة بالمبلغ مو واضحة" in pg.inner_text("dialog") and count(pg,25)==0)
  pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
  # goals: Arabic digits + optional field validated
  pg.evaluate("()=>{location.hash='#/goals/new'}"); pg.wait_for_timeout(500)
  pg.fill("#gn","هدف تجربة"); pg.locator("#gt").type("٣٠٠٠٠٠٠"); pg.locator("#gs").type("5.5")
  ok("goal: ٣٠٠٠٠٠٠ shows as 3,000,000", pg.input_value("#gt")=="3,000,000")
  pg.click("#view form button[type=submit]"); pg.wait_for_timeout(400)
  ok("goal: bad optional amount blocks save with a reason", "ما بيه كسور" in pg.inner_text("#view form") and pg.evaluate("async()=>(await Dafter.db.all('savings_goals')).filter(g=>g.name==='هدف تجربة').length")==0)
  pg.fill("#gs",""); pg.locator("#gs").type("٢٥٠٬٠٠٠"); pg.click("#view form button[type=submit]"); pg.wait_for_timeout(600)
  g=pg.evaluate("async()=>{const g=(await Dafter.db.all('savings_goals')).find(g=>g.name==='هدف تجربة'); const c=(await Dafter.db.all('savings_contributions')).filter(c=>c.savings_goal_id===g.id); return [+g.target_amount, c.map(x=>+x.amount)]}")
  ok("goal: saved 3,000,000 with start 250,000", g==[3000000,[250000]])
  # income receive (was type=number): Arabic digits now accepted
  pg.evaluate("()=>{location.hash='#/money/income/receive'}"); pg.wait_for_timeout(600)
  pg.locator("#ra").type("٧٥٠٠٠٠"); ok("receive: ٧٥٠٠٠٠ shows 750,000", pg.input_value("#ra")=="750,000")
  pg.click("#view form button[type=submit]"); pg.wait_for_timeout(600)
  ok("receive: saved 750000", pg.evaluate("async()=>(await Dafter.db.all('income_transactions')).some(x=>+x.amount===750000)"))
  # new commitment (finance-ui num/val) with Arabic digits, and 12.50 refused
  pg.evaluate("()=>{location.hash='#/money/commitments/new'}"); pg.wait_for_timeout(600)
  pg.fill("#c_name","انترنت تجربة"); pg.locator("#c_amt").type("12.50"); pg.fill("#c_dd","٥")
  pg.click("#view form button[type=submit]"); pg.wait_for_timeout(400)
  ok("commitment: 12.50 refused with reason", "ما بيه كسور" in pg.inner_text("#view") and pg.evaluate("async()=>(await Dafter.db.all('commitments')).filter(c=>c.name==='انترنت تجربة').length")==0)
  pg.fill("#c_amt",""); pg.locator("#c_amt").type("٣٥٠٠٠"); pg.click("#view form button[type=submit]"); pg.wait_for_timeout(700)
  c=pg.evaluate("async()=>{const c=(await Dafter.db.all('commitments')).find(c=>c.name==='انترنت تجربة'); return c?[+c.expected_amount,c.due_day]:null}")
  ok("commitment: ٣٥٠٠٠ and day ٥ saved as 35000 / 5", c==[35000,5])
  # edit an expense (was type=number): shows 25,000 and accepts Arabic digits
  eid=pg.evaluate("async()=>(await Dafter.db.all('expenses')).find(x=>+x.amount===17000).id")
  pg.evaluate("(id)=>{location.hash='#/money/expenses/'+id}", eid); pg.wait_for_timeout(600)
  ok("expense edit shows 17,000", pg.input_value("#xa")=="17,000")
  pg.fill("#xa",""); pg.locator("#xa").type("١٨٥٠٠"); pg.click("#view form button[type=submit]"); pg.wait_for_timeout(600)
  ok("expense edit saved 18500", pg.evaluate("async(id)=>+(await Dafter.db.get('expenses',id)).amount", eid)==18500)
  # smart sentence on the calendar day sheet path uses the same rules (unit check via classify)
  r=pg.evaluate("()=>Dafter.smart.classify('استلمت 2 مليون و200 الف',{today:Dafter.now().ymd,categories:[],commitments:[],commitmentPayments:[]}).fields.amount")
  ok("browser: '2 مليون و200 الف' = 2,200,000", r==2200000)
  # home smart entry with Arabic digits: the category chips must not widen the page (bug seen on iPhone)
  pg.evaluate("()=>{location.hash='#/'}"); pg.wait_for_timeout(600)
  si=pg.locator("#view .smartbar input"); si.fill("٢٥٠٠٠"); si.press("Enter"); pg.wait_for_timeout(600)
  ok("home smart: ٢٥٠٠٠ understood as 25,000", "25,000" in pg.inner_text("#view .scard"))
  ok("home smart: no sideways overflow with category chips", pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"))
  ok("home smart: save button fully on screen", pg.evaluate("()=>{const b=[...document.querySelectorAll('#view .scard .btn.primary')].pop().getBoundingClientRect();return b.left>=0&&b.right<=innerWidth}"))
  ok("no page errors", not errs); 
  if errs: print(errs)
  b.close()
bad=[n for n,c in res if not c]; print(f"{len(res)-len(bad)}/{len(res)} passed"); sys.exit(1 if bad else 0)
