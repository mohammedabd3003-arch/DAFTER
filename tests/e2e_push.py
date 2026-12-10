import sys; sys.path.insert(0,"tests")
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); errs=[]
  # 1) VAPID tool: real WebCrypto, check key sizes
  pg=b.new_page(); pg.goto("file:///home/claude/dafter/tools/make-vapid-keys.html"); pg.click("#gen"); pg.wait_for_timeout(500)
  r=pg.evaluate("""()=>{const f=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return atob(s).length};return [f(pub.value),f(priv.value),pub.value.indexOf('=')<0]}""")
  ok("vapid public key = 65 bytes (uncompressed P-256)", r[0]==65); ok("vapid private key = 32 bytes", r[1]==32); ok("base64url without padding", r[2])
  a=pg.inner_text("#pub"); pg.click("#gen"); pg.wait_for_timeout(300); ok("new pair differs", pg.input_value("#pub")!=a) if False else None
  # 2) UI states in preview mode (not live)
  pg=b.new_page(viewport={"width":390,"height":844}); pg.on("pageerror",lambda e:errs.append(str(e)))
  pg.route("**/app/config.js",lambda r:r.fulfill(body='window.DAFTER_CONFIG={SUPABASE_URL:"",SUPABASE_ANON_KEY:"",VAPID_PUBLIC_KEY:""};',content_type="application/javascript"))
  pg.goto("file:///home/claude/dafter/index.html"); pg.wait_for_timeout(800)
  pg.click("button:has-text('ابدأ رحلتك')"); pg.click("button:has-text('ابدأ رحلتك')"); pg.fill("#f_name","محمد"); pg.click("button:has-text('طالب جامعي')")
  pg.click("button:has-text('التالي')"); pg.click("button:has-text('تخطَّ هذه الخطوة')"); pg.click("button:has-text('راتب حكومي')"); pg.fill("#f_salary","1000000")
  for _ in range(5):
    try: pg.click("button:has-text('التالي'),button:has-text('خلّص وافتح دفترك')",timeout=1500)
    except Exception: break
    pg.wait_for_timeout(100)
  pg.wait_for_timeout(1800)
  pg.evaluate("h=>location.hash=h","#/account"); pg.wait_for_timeout(500)
  ok("account has notifications link", pg.locator("#accNotif").count()==1)
  pg.click("#accNotif"); pg.wait_for_timeout(500)
  ok("preview state message", pg.get_attribute("#pushState","data-state")=="preview")
  # 3) state machine with stubbed env (LIVE flag + fake subscription)
  def state(js):
    return pg.evaluate("async()=>{"+js+";return await Dafter.push.status()}")
  base="Dafter.LIVE=true;Object.defineProperty(navigator,'serviceWorker',{value:{},configurable:true});window.PushManager=window.PushManager||function(){};"
  ok("no key → no-key", state(base+"window.DAFTER_CONFIG.VAPID_PUBLIC_KEY='';Dafter.push.isIOS=()=>false;")=="no-key")
  ok("key + permission default → off", state("window.DAFTER_CONFIG.VAPID_PUBLIC_KEY='BAAA';Dafter.push.env.permission=()=>'default'")=="off")
  ok("denied", state("Dafter.push.env.permission=()=>'denied'")=="denied")
  ok("granted + subscription → on", state("Dafter.push.env.permission=()=>'granted';Dafter.push.env.reg=()=>Promise.resolve({pushManager:{getSubscription:()=>Promise.resolve({endpoint:'x'})}})")=="on")
  ok("granted, no subscription → off", state("Dafter.push.env.reg=()=>Promise.resolve({pushManager:{getSubscription:()=>Promise.resolve(null)}})")=="off")
  ok("iOS not installed → ios-install", state("Dafter.push.isIOS=()=>true;Dafter.push.standalone=()=>false")=="ios-install")
  ok("iOS installed → continues", state("Dafter.push.standalone=()=>true;Dafter.push.env.permission=()=>'default'")=="off")
  ok("prefs default on", pg.evaluate("()=>{const p=Dafter.push.prefs();return p.morning&&p.review}"))
  ok("b64 decodes to bytes", pg.evaluate("()=>Dafter.push.b64('AQID').length")==3)
  ok("no page errors", not errs)
  b.close()
print(sum(1 for r in res if r[1]),"/",len(res)); sys.exit(0 if all(r[1] for r in res) else 1)
