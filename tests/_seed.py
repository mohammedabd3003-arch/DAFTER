import sys
from playwright.sync_api import sync_playwright
def boot(p, vp, theme=None, hash="#/", dsf=1):
  b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); ctx=b.new_context(viewport=vp, color_scheme=theme or "light", device_scale_factor=dsf); pg=ctx.new_page()
  pg.route("**/app/config.js",lambda r:r.fulfill(body='window.DAFTER_CONFIG={SUPABASE_URL:"",SUPABASE_ANON_KEY:""};',content_type="application/javascript"))
  pg.goto("file:///home/claude/dafter/index.html"); pg.wait_for_timeout(800)
  pg.click("button:has-text('ابدأ رحلتك')"); pg.click("button:has-text('ابدأ رحلتك')"); pg.fill("#f_name","محمد"); pg.click("button:has-text('طالب جامعي')")
  pg.click("button:has-text('التالي')"); pg.click("button:has-text('تخطَّ هذه الخطوة')"); pg.click("button:has-text('راتب حكومي')"); pg.fill("#f_salary","1150000"); pg.fill("#f_payDay","29")
  for _ in range(4): pg.click("button:has-text('التالي'),button:has-text('خلّص وافتح دفترك')"); pg.wait_for_timeout(100)
  pg.wait_for_timeout(1800)
  pg.evaluate("""async()=>{const D=Dafter,t=D.now().ymd,cats=await D.db.categories(),c=n=>(cats.find(x=>x.name===n)||{}).id;
   const src=(await D.db.all('income_sources'))[0]; await D.db.insert('income_transactions',{source_id:src.id,amount:1150000,status:'received',received_date:t.slice(0,8)+'01'});
   for(const [a,n,d] of [[25000,'المطاعم','غداء'],[15000,'البنزين','بنزين'],[42000,'المواد الغذائية','سوق'],[8000,'العلاج والأدوية','علاج'],[12000,'المواصلات','تكسي'],[30000,'التسوق','ملابس']]) await D.db.insert('expenses',{amount:a,category_id:c(n),spent_on:t,description:d});
   const cm=await D.db.insert('commitments',{name:'ايجار البيت',kind:'rent',expected_amount:250000,due_day:1});
   await D.db.insert('commitments',{name:'المولدة',kind:'generator',expected_amount:60000,due_day:20});
   await D.db.insert('commitment_payments',{commitment_id:cm.id,due_date:t.slice(0,8)+'01',status:'paid',actual_amount:250000,paid_on:t});
   const g=await D.db.insert('savings_goals',{name:'سيارة',target_amount:10000000,target_date:'2027-12-01'}); await D.db.insert('savings_contributions',{savings_goal_id:g.id,amount:2500000,contributed_on:t});
   await D.db.insert('tasks',{title:'مراجعة المحاضرة',scheduled_date:t,priority:2,category:'study'}); await D.db.insert('tasks',{title:'شراء علاج',scheduled_date:t,priority:1,category:'family'});}""")
  pg.evaluate("h=>location.hash=h","#/money"); pg.wait_for_timeout(300); pg.evaluate("h=>location.hash=h",hash); pg.wait_for_timeout(900)
  return b,pg
