# Regenerates PNG app icons from public/brand/dafter-mark.svg using headless Chrome.
# SVG is inlined (NOT loaded via <img>) so a failed load can never produce a broken-image icon.
import re, sys
from playwright.sync_api import sync_playwright
B = "public/brand/"
svg = open(B + "dafter-mark.svg", encoding="utf-8").read()
inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
inner_nobg = re.sub(r'<rect[^>]*/>', '', inner, count=1)   # drop rounded bg rect
NAVY = "#17243A"

def page(size, bg, scale):
    # draw mark centred, scaled inside a 64x64 viewBox
    off = 32 - 32 * scale
    return f'''<html><body style="margin:0;background:transparent">
<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 64 64">
{bg}<g transform="translate({off} {off}) scale({scale})">{inner_nobg}</g></svg></body></html>'''

jobs = {
 "icon-192.png":          (192, '<rect width="64" height="64" rx="16" fill="%s"/>' % NAVY, 1.0, True),
 "icon-512.png":          (512, '<rect width="64" height="64" rx="16" fill="%s"/>' % NAVY, 1.0, True),
 "icon-maskable-512.png": (512, '<rect width="64" height="64" fill="%s"/>' % NAVY, 0.72, False),
 "apple-touch-icon.png":  (180, '<rect width="64" height="64" fill="%s"/>' % NAVY, 0.9, False),
}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for name, (size, bg, sc, transp) in jobs.items():
        pg = b.new_page(viewport={"width": size, "height": size})
        pg.set_content(page(size, bg, sc))
        pg.screenshot(path=B + name, omit_background=transp, clip={"x":0,"y":0,"width":size,"height":size})
        pg.close()
    b.close()
print("ok")
