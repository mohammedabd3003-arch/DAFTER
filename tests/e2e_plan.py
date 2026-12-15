# Home «جدولة المهام»: عاجلة / العمل / البيت columns, add buttons with presets, tick to complete, urgent filter.
import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  for vp,n in (({"width":390,"height":844},"m"),({"width":1280,"height":900},"d")):
    b,pg=boot(p,vp,"light","#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    go=lambda h:(pg.evaluate("(h)=>{location.hash=h}",h),pg.wait_for_timeout(600))
    pg.evaluate("""async()=>{const D=Dafter,t=D.now().ymd,y=D.addDays(t,-2),tm=D.addDays(t,1);
      for(const x of [{title:'تقرير الدوام',category:'work',priority:3,scheduled_date:tm},{title:'اجتماع القسم',category:'work',priority:1,scheduled_date:tm},
        {title:'غسل السجاد',category:'home',priority:3,scheduled_date:t},{title:'فاتورة الماء',category:'home',priority:3,scheduled_date:y},{title:'قراءة كتاب',category:'personal',priority:3,scheduled_date:t}]) await D.db.insert('tasks',x);}""")
    go("#/goals"); go("#/")
    ok(n+" section visible by default", pg.locator(".plan-grid").count()==1)
    heads=pg.locator(".plan-col .plan-t").all_inner_texts(); ok(n+" columns: عاجلة / العمل / البيت", heads==["عاجلة","العمل","البيت"])
    U,W,H=[pg.inner_text(f".plan-col[data-k={k}]") for k in ("urgent","work","home")]
    ok(n+" urgent = marked عاجلة + late", "اجتماع القسم" in U and "فاتورة الماء" in U and "متأخرة" in U)
    ok(n+" each task once (urgent not repeated)", "اجتماع القسم" not in W and "فاتورة الماء" not in H)
    ok(n+" work column + باجر label", "تقرير الدوام" in W and "باجر" in W)
    ok(n+" home column + اليوم label", "غسل السجاد" in H and "اليوم" in H)
    ok(n+" general tasks not in the 3 columns", "قراءة كتاب" not in U+W+H)
    ok(n+" section sits right after the top tiles", pg.evaluate("()=>{const b=document.querySelector('.bento');const k=[...b.children];const i=k.findIndex(x=>x.querySelector&&x.querySelector('.plan-grid'));return i<=1}"))
    # tick from the column
    pg.locator(".plan-col[data-k=home] li:has-text('غسل السجاد') .tick").click(); pg.wait_for_timeout(700)
    ok(n+" tick completes the task", pg.evaluate("async()=>(await Dafter.db.all('tasks')).find(t=>t.title==='غسل السجاد').status")=="done" and "غسل السجاد" not in pg.inner_text(".plan-col[data-k=home]"))
    # add buttons preset the kind / urgency
    pg.click(".plan-col[data-k=home] .plan-add"); pg.wait_for_timeout(500)
    ok(n+" + in البيت opens new task with البيت picked", pg.locator(".tgroup .chip.on").get_attribute("data-g")=="home")
    go("#/"); pg.click(".plan-col[data-k=urgent] .plan-add"); pg.wait_for_timeout(500)
    ok(n+" + in عاجلة opens with priority عاجلة", pg.input_value("#tp")=="1")
    pg.fill("#tt","دواء الوالدة"); pg.click("#view form button[type=submit]"); pg.wait_for_timeout(600)
    go("#/goals"); go("#/"); ok(n+" new urgent task shows in عاجلة", "دواء الوالدة" in pg.inner_text(".plan-col[data-k=urgent]"))
    # header link -> urgent filter on يومي
    pg.click(".plan-col[data-k=urgent] .plan-t"); pg.wait_for_timeout(600); v=pg.inner_text("#view")
    ok(n+" عاجلة link opens يومي filtered", "g=urgent" in pg.evaluate("location.hash") and "اجتماع القسم" in v and "تقرير الدوام" not in v)
    ok(n+" no sideways overflow", pg.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth"))
    if n=="m": go("#/goals"); go("#/"); pg.locator(".plan-grid").screenshot(path="/tmp/plan_m.png")
    else: go("#/goals"); go("#/"); pg.locator(".plan-grid").screenshot(path="/tmp/plan_d.png")
    ok(n+" no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
bad=[x for x,c in res if not c]; print(f"{len(res)-len(bad)}/{len(res)} passed"); sys.exit(1 if bad else 0)
