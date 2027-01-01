import sys; sys.path.insert(0,"/home/claude/dafter/tests")
from playwright.sync_api import sync_playwright
from _seed import boot
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  for theme,w in (("light",390),("dark",360)):
    b,pg=boot(p,{"width":w,"height":844},theme,"#/daily?f=all"); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.evaluate("""()=>Dafter.db.insert('tasks',{title:'تذكير تجريبي',scheduled_date:Dafter.now().ymd,priority:2})""")
    pg.evaluate("()=>Dafter.db.insert('tasks',{title:'مهمة منجزة تجريبية',scheduled_date:Dafter.now().ymd,status:'done'})")
    pg.evaluate("()=>Dafter.render()"); pg.wait_for_timeout(700)
    n=theme+" "+str(w)
    ROW="li.task:has-text('تذكير تجريبي')"; B=ROW+" .icbtn.bell"
    ok(n+" bell on open task, none on done task", pg.locator(B).count()==1 and pg.locator("li.task:has-text('مهمة منجزة تجريبية') .icbtn.bell").count()==0)
    ok(n+" bell has accessible name", "تذكير" in (pg.get_attribute(B,"aria-label") or ""))
    pg.click(B); pg.wait_for_timeout(300)
    ok(n+" sheet opens", pg.locator("dialog.sheet[open]").count()==1)
    ok(n+" save without choice is rejected", (pg.click("#rmSave") or True) and pg.locator("dialog.sheet[open]").count()==1)
    pg.click("#rm_h1"); pg.click("#rr_120"); pg.click("#rmSave"); pg.wait_for_timeout(500)
    t=pg.evaluate("()=>Dafter.db.all('tasks').then(a=>a.filter(x=>x.title==='تذكير تجريبي')[0])")
    ok(n+" saved remind_at ≈ +1h", t["remind_at"] and 3500e3 < (__import__('datetime').datetime.fromisoformat(t["remind_at"].replace('Z','+00:00')).timestamp()-__import__('time').time())*1000 < 3700e3)
    ok(n+" saved repeat = 120", t["remind_every_minutes"]==120)
    ok(n+" sheet closed + bell active", pg.locator("dialog.sheet[open]").count()==0 and pg.locator(B+".on").count()==1)
    pg.screenshot(path=f"/home/claude/ux/after/remind-list-{theme}.png")
    pg.click(B); pg.wait_for_timeout(300)
    ok(n+" reopen shows clear button + repeat chip on", pg.locator("#rmClear").count()==1 and pg.locator("#rr_120.on").count()==1)
    pg.screenshot(path=f"/home/claude/ux/after/remind-sheet-{theme}.png")
    pg.click("#rm_custom"); pg.wait_for_timeout(150)
    ok(n+" time picker + day chips appear", pg.locator("#rmTime").is_visible() and pg.locator("#rmDay_today").count()==1)
    import datetime as _dt
    bg=_dt.datetime.now(_dt.timezone.utc).replace(tzinfo=None)+_dt.timedelta(hours=3)
    past=(bg-_dt.timedelta(hours=1)).strftime("%H:%M") if bg.hour>=1 else "00:00"  # just after midnight "an hour ago" is still ahead today
    fut=(bg+_dt.timedelta(hours=2)).strftime("%H:%M")
    pg.fill("#rmTime",past); pg.wait_for_timeout(150)
    ok(n+" past time today rolls to tomorrow automatically", pg.locator("#rmDay_tom.on").count()==1 and "راح أذكّرك باجر" in pg.inner_text("#rmResolved"))
    if bg.hour>=2 and bg.hour<=20:
      pg.fill("#rmTime",fut); pg.wait_for_timeout(150)
      ok(n+" future time today stays today", pg.locator("#rmDay_today.on").count()==1)
    pg.click("#rmSave"); pg.wait_for_timeout(500)
    t2=pg.evaluate("()=>Dafter.db.all('tasks').then(a=>a.filter(x=>x.title==='تذكير تجريبي')[0])")
    import time as _t
    ok(n+" custom time saved in the future and within 36h", t2["remind_at"] and 0 < (__import__('datetime').datetime.fromisoformat(t2["remind_at"].replace('Z','+00:00')).timestamp()-_t.time()) < 36*3600)
    pg.click(B); pg.wait_for_timeout(300)
    pg.click("#rmClear"); pg.wait_for_timeout(500)
    t=pg.evaluate("()=>Dafter.db.all('tasks').then(a=>a.filter(x=>x.title==='تذكير تجريبي')[0])")
    ok(n+" cleared", t["remind_at"] is None and t["remind_every_minutes"] is None)
    pg.click("a.grow:has-text('تذكير تجريبي')"); pg.wait_for_timeout(500)
    ok(n+" task page has reminder button", pg.locator("#taskRemind").count()==1)
    pg.click("#taskRemind"); pg.wait_for_timeout(300); ok(n+" opens from task page", pg.locator("dialog.sheet[open]").count()==1)
    ok(n+" no page errors", not errs)
    b.close()
bad=[n for n,c in res if not c]; print(len(res)-len(bad),"/",len(res)); print("FAILED:",bad)
