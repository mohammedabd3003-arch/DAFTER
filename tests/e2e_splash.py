import sys,http.server,threading,socketserver,functools,os
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
H=functools.partial(http.server.SimpleHTTPRequestHandler); H.log_message=lambda *a,**k:None
srv=socketserver.TCPServer(("127.0.0.1",0),H); port=srv.server_address[1]; threading.Thread(target=srv.serve_forever,daemon=True).start()
fails=[]
def ok(n,c):
    print(("PASS " if c else "FAIL ")+n); 
    if not c: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844}); pg=ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{port}/index.html")
    pg.wait_for_timeout(350); pg.screenshot(path="/tmp/sp1.png")
    ok("splash visible at start", pg.locator("#splash").count()==1)
    pg.wait_for_timeout(500); pg.screenshot(path="/tmp/sp2.png")
    pg.wait_for_timeout(700); pg.screenshot(path="/tmp/sp3.png")
    pg.wait_for_timeout(900); pg.screenshot(path="/tmp/sp4.png")
    ok("all 3 layers+name rendered", pg.locator("#splash .sp-l").count()==3 and pg.locator("#splash .sp-name").count()==1)
    pg.wait_for_timeout(1500)
    ok("splash removed after ~3.5s", pg.locator("#splash").count()==0)
    ok("app mounted under splash", pg.locator("#app").inner_html().strip()!="")
    ok("splash css removed", pg.locator("#splash-css").count()==0)
    pg.reload(); pg.wait_for_timeout(300)
    ok("no splash on reload in same session", pg.locator("#splash").count()==0)
    pg2=b.new_context(viewport={"width":390,"height":844}).new_page(); pg2.goto(f"http://127.0.0.1:{port}/index.html"); pg2.wait_for_timeout(300)
    pg2.mouse.click(200,400); pg2.wait_for_timeout(900)
    ok("tap skips splash", pg2.locator("#splash").count()==0)
    ctx3=b.new_context(viewport={"width":390,"height":844},reduced_motion="reduce"); pg3=ctx3.new_page(); pg3.goto(f"http://127.0.0.1:{port}/index.html"); pg3.wait_for_timeout(600)
    ok("reduced-motion: logo shown (no 3D anim)", pg3.evaluate("getComputedStyle(document.querySelector('#splash .sp-logo')).animationName")=="none")
    ok("no page errors", not errs)
    b.close()
print("FAILED:",fails)
