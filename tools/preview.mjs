/* Trial copy of the app: the same screens with an invented family, and no account.
   node tools/preview.mjs                 ->  http://localhost:4173, this computer only
   node tools/preview.mjs --build <dir>   ->  the same copy as plain files in a new folder, to open on a phone
   - app/config.js is never in it, so there is no address or key to reach the real Supabase with.
   - The sign-in, notification and receipt-photo code is left out (SKIP). The page part is tools/trial-page.js.
   - Only the files listed by copy() are served or written. Nothing in the project is changed. */
import http from "http"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), PORT = +process.env.PORT || 4173;
const SKIP = ["config", "auth", "push", "receipt", "scan"];
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png" };
const ABOUT = "نسخة تجريبية من تطبيق نرتّبها لتنظيم اليوم والمصاريف والعائلة، ببيانات وهمية. تجرّب بيها الدوام والخفارات والعلاوات وملفات الأبناء والتقويم العائلي والمصاريف والمهام، وما تكتبه يبقى بنفس المتصفح. واجهة عربية بالأخضر والذهبي. Arabic family organizer, planner and budget app demo.";
const read = (p) => fs.readFileSync(path.join(ROOT, p));

/* every file of the copy: served path -> contents */
function copy() {
  let html = read("index.html").toString("utf8");
  const swap = (from, to) => { if (html.search(from) < 0) throw new Error("index.html changed, update tools/preview.mjs: " + from); html = html.replace(from, () => to); };
  swap(/<title>[^<]*<\/title>/, `<title>نرتّبها، نسخة تجريبية</title>\n<meta name="claude:search" content="${ABOUT}">`);
  for (const r of [/<link rel="manifest"[^>]*>\s*/, /<link rel="apple-touch-icon"[^>]*>\s*/, /<meta name="apple-mobile-web-app-capable"[^>]*>\s*/, /<meta name="mobile-web-app-capable"[^>]*>\s*/]) swap(r, "");      // not installable, so it is never mistaken for the real app
  for (const f of SKIP) swap(new RegExp(`\\s*<script src="app/${f}\\.js"></script>`), "");
  swap(/<script src="app\/main\.js"><\/script>/, '<script src="trial-page.js"></script>\n<script src="app/main.js"></script>');
  const out = new Map([["index.html", Buffer.from(html)], ["trial-page.js", read("tools/trial-page.js")], ["data/edu-iq.json", read("data/edu-iq.json")], ["data/iq-gov.json", read("data/iq-gov.json")]]), text = (p) => /\.(html|js|css|json|svg)$/.test(p);
  for (const m of html.matchAll(/(?:src|href)="((?:app|src|public)\/[^"]+)"/g)) out.set(m[1], read(m[1]));
  for (const [p, b] of [...out]) if (/\.(js|css)$/.test(p)) for (const m of b.toString("utf8").matchAll(/public\/brand\/[\w.-]+\.(?:svg|webp|png)/g)) out.set(m[0], read(m[0]));
  const real = [...read("app/config.js").toString("utf8").matchAll(/"([^"]{12,})"/g)].map((m) => m[1].replace(/^https?:\/\//, ""));
  for (const [p, b] of out) if (text(p)) { const s = b.toString("utf8"); if (/supabase\.co\b|sb_(publishable|secret)_|eyJ[\w-]{30}/.test(s) || real.some((v) => s.includes(v))) throw new Error("a real Supabase address or key was found in " + p); }
  return out;
}

const at = process.argv.indexOf("--build");
if (at > 0) {
  const dir = path.resolve(process.argv[at + 1] || ""); if (!process.argv[at + 1]) throw new Error("Write the folder after --build.");
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error("Choose a new or empty folder: " + dir);
  let size = 0; const files = copy();
  for (const [p, b] of files) { const f = path.join(dir, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); size += b.length; }
  console.log(files.size + " files, " + Math.round(size / 1024) + " KB -> " + dir);
} else {
  let files, made = 0;
  http.createServer((q, r) => {
    r.setHeader("cache-control", "no-store");
    if (q.method !== "GET" && q.method !== "HEAD") { r.statusCode = 405; return r.end(); }
    try {
      if (Date.now() - made > 1000) { files = copy(); made = Date.now(); }
      const p = decodeURIComponent(q.url.split("?")[0]).slice(1) || "index.html", b = files.get(p); if (!b) { r.statusCode = 404; return r.end(); }
      r.setHeader("content-type", TYPE[path.extname(p)] || "application/octet-stream"); r.end(b);
    } catch (e) { r.statusCode = 500; r.end(String(e.message)); }
  }).listen(PORT, "127.0.0.1", () => console.log("http://localhost:" + PORT));
}
