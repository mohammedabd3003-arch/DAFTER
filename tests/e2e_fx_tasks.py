# Top strip (date + Al-Kifah dollar rate) and task groups البيت / العمل / عامة.
import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  for vp,n in (({"width":390,"height":844},"m"),({"width":1280,"height":860},"d")):
    b,pg=boot(p,vp,"light","#/"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    go=lambda h:(pg.evaluate("(h)=>{location.hash=h}",h),pg.wait_for_timeout(600))
    go("#/")
    wd=pg.evaluate("()=>new Intl.DateTimeFormat('ar-IQ',{timeZone:'Asia/Baghdad',weekday:'long'}).format(new Date())")
    ok(n+" date strip shows today's weekday", wd in pg.inner_text(".fx-strip .fx-date"))
    ok(n+" no rate shown when none was entered (no fake number)", not pg.locator(".fx-strip .fx-rate").is_visible())
    go("#/account"); ok(n+" admin card visible", pg.locator("#fxAdmin").count()==1)
    pg.locator("#fxIn").type("1679"); pg.click("#fxAdmin button:has-text('حدّث السعر')"); pg.wait_for_timeout(300)
    ok(n+" rate for 1 dollar refused (must be per 100$)", "لكل 100 دولار" in pg.inner_text("#fxAdmin"))
    pg.fill("#fxIn",""); pg.locator("#fxIn").type("١٦٧٩٠٠"); ok(n+" Arabic digits formatted", pg.input_value("#fxIn")=="167,900")
    pg.click("#fxAdmin button:has-text('حدّث السعر')"); pg.wait_for_timeout(400)
    ok(n+" saved message", "انحفظ" in pg.inner_text("#fxAdmin"))
    go("#/"); t=pg.inner_text(".fx-strip")
    ok(n+" home shows 100$ = 167,900 for بغداد", "100$ = 167,900" in t and "بغداد" in t)
    ok(n+" manual price has no source credit and no warning", "المصدر" not in t and "غير محدّث" not in t)
    def fake(row): pg.evaluate("(r)=>{Dafter.fx.latest=()=>Promise.resolve(r)}", row); go("#/goals"); go("#/"); return pg.inner_text(".fx-strip")
    from datetime import datetime, timedelta, timezone
    today=(datetime.now(timezone.utc)+timedelta(hours=3)).date(); yday=today-timedelta(days=1)
    auto={"per_100_usd":168250,"observed_at":f"{yday}T09:00:00.000Z","source":"auto","provider":"iraq-parallel-exchange-rate","precision":"day","stale_after_hours":48,
          "attribution_text":"Iraq Parallel Exchange Rate — H. Khalid","attribution_url":"https://github.com/HusseinKh90/Iraq-parallel-exchange-rate","license":"CC BY 4.0","license_url":"https://creativecommons.org/licenses/by/4.0/"}
    t=fake(auto)
    ok(n+" daily source: Baghdad price + its own date (no fake clock time)", "168,250" in t and "بغداد · سعر" in t and ":" not in t.split("بغداد")[1].split("\n")[0])
    ok(n+" credit + license links", "المصدر: Iraq Parallel Exchange Rate — H. Khalid" in t and pg.locator(".fx-credit a").first.get_attribute("href")=="https://github.com/HusseinKh90/Iraq-parallel-exchange-rate" and pg.locator(".fx-credit a").nth(1).get_attribute("href")=="https://creativecommons.org/licenses/by/4.0/")
    ok(n+" fresh price: no warning", "غير محدّث" not in t)
    old=dict(auto, observed_at=f"{today-timedelta(days=4)}T09:00:00.000Z"); t=fake(old)
    ok(n+" old price kept and flagged «السعر غير محدّث»", "168,250" in t and "السعر غير محدّث" in t)
    pg.evaluate("()=>{Dafter.fx.isAdmin=()=>Promise.resolve(false)}"); t=fake(old)
    ok(n+" normal user: old price shown with its date, NO «غير محدّث»", "168,250" in t and "بغداد · سعر" in t and "غير محدّث" not in t)
    pg.evaluate("()=>{Dafter.fx.isAdmin=()=>Promise.resolve(true)}")
    ok(n+" strip fits the screen", pg.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth"))
    if n=="m": pg.screenshot(path="/tmp/stale.png",clip={"x":0,"y":0,"width":390,"height":250})
    # tasks
    go("#/daily/new"); ok(n+" new task has 3 kinds", pg.locator(".tgroup .chip").count()==3)
    pg.fill("#tt","تقرير الدوام"); pg.click(".tgroup .chip[data-g=work]"); pg.click("#view form button[type=submit]"); pg.wait_for_timeout(600)
    cat=pg.evaluate("async()=>(await Dafter.db.all('tasks')).find(t=>t.title==='تقرير الدوام').category"); ok(n+" saved as work", cat=="work")
    pg.evaluate("async()=>{await Dafter.db.insert('tasks',{title:'غسل السجاد',category:'home',scheduled_date:Dafter.now().ymd}); await Dafter.db.insert('tasks',{title:'مراجعة الدرس',category:'study',scheduled_date:Dafter.now().ymd});}")
    go("#/"); go("#/daily?f=today"); secs=pg.locator(".tg-sec .tg-h .grow").all_inner_texts()
    ok(n+" grouped table: البيت / العمل / عامة", secs==["مهام البيت","مهام العمل","مهام عامة"])
    W,H,G=[pg.inner_text(f".tg-sec[data-g={x}]") for x in ("work","home","general")]
    ok(n+" each task under its group", "تقرير الدوام" in W and "غسل السجاد" in H and "مراجعة الدرس" in G)
    if not ("تقرير الدوام" in W and "غسل السجاد" in H and "مراجعة الدرس" in G): print(repr(W[:200]),repr(H[:200]),repr(G[:300]))
    pg.click(".tg-filter .chip:has-text('البيت')"); pg.wait_for_timeout(500)
    v=pg.inner_text("#view"); ok(n+" filter البيت shows only home tasks", "غسل السجاد" in v and "تقرير الدوام" not in v and "g=home" in pg.evaluate("location.hash"))
    pg.click(".chips[aria-label='تصفية'] .chip:has-text('الكل')"); pg.wait_for_timeout(500); ok(n+" status filter keeps the kind filter", "g=home" in pg.evaluate("location.hash"))
    # editing a 'study' task keeps 'study' when عامة is re-picked
    sid=pg.evaluate("async()=>(await Dafter.db.all('tasks')).find(t=>t.title==='مراجعة الدرس').id"); go("#/daily/"+sid)
    ok(n+" edit shows عامة selected", pg.locator(".tgroup .chip.on").get_attribute("data-g")=="general")
    pg.click(".tgroup .chip[data-g=home]"); pg.click(".tgroup .chip[data-g=general]")
    pg.click("#view form button[type=submit]"); pg.wait_for_timeout(500)
    ok(n+" finer category kept", pg.evaluate("async(i)=>(await Dafter.db.get('tasks',i)).category",sid)=="study")
    # quick sheet task with kind
    if n=="d": go("#/daily?f=today"); ok(n+" no sideways overflow", pg.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth")); ok(n+" no page errors", not errs); b.close(); continue
    go("#/"); pg.click(".fab"); pg.wait_for_timeout(300); pg.click("dialog button[role=tab]:has-text('مهمة')"); pg.wait_for_timeout(150)
    pg.fill("dialog input[aria-label='عنوان المهمة']","تصليح الحنفية"); pg.click("dialog .tgroup .chip[data-g=home]"); pg.click("dialog button:has-text('حفظ المهمة')"); pg.wait_for_timeout(600)
    ok(n+" quick task saved as home", pg.evaluate("async()=>(await Dafter.db.all('tasks')).find(t=>t.title==='تصليح الحنفية').category")=="home")
    go("#/daily?f=today"); ok(n+" no sideways overflow", pg.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth"))
    if n=="m": pg.screenshot(path="/tmp/tasks.png",full_page=False); go("#/"); pg.screenshot(path="/tmp/top.png",clip={"x":0,"y":0,"width":390,"height":260})
    ok(n+" no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
bad=[x for x,c in res if not c]; print(f"{len(res)-len(bad)}/{len(res)} passed"); sys.exit(1 if bad else 0)
