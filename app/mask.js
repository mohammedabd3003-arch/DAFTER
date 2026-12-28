/* نرتّبها — one place that shows or hides every amount on display pages.
   - Hidden is the default. The last choice is kept on this device and cleared on sign-out.
   - While hidden, the real number is never written to the page (not as text, not as an attribute, not as a "negative" colour),
     so nothing can flash while a page loads.
   - Inputs and "saved" messages are not masked: people must see what they type. */
(function (W) {
  "use strict";
  var D = W.Dafter, KEY = "dafter_show_money", DOTS = "\u2022\u2022\u2022\u2022\u2022\u2022", SEL = ".mny,.mny-t", mem = false, syncing = false;

  D.moneyHidden = function () { try { return localStorage.getItem(KEY) !== "1"; } catch (e) { return !mem; } };
  function save(show) { mem = show; try { if (show) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch (e) {} }
  D.forgetMoneyChoice = function () { save(false); };

  function str(n, v) { return (v < 0 ? "-" : n._sign && v > 0 ? "+" : "") + D.fmt(Math.abs(v)); }
  /* long figures step down in size (CSS) instead of running out of the card */
  function fit(n, len) { if (len >= 13) n.setAttribute("data-len", "xl"); else if (len >= 10) n.setAttribute("data-len", "l"); else n.removeAttribute("data-len"); }
  function run(n, to) {
    var t0 = performance.now(), job = n._job = {};
    (function step(t) {
      if (n._job !== job) return;                        // hidden again (or repainted) mid-count: stop, never overwrite the dots
      var k = Math.max(0, Math.min(1, (t - t0) / 450));
      n.textContent = str(n, to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step); else n.textContent = str(n, to);
    })(t0);
  }
  function paint(n, anim) {
    var hide = D.moneyHidden(); n._job = null;
    n.classList.toggle("masked", hide);
    if (n._text) { n.textContent = n._text(hide ? function () { return DOTS; } : D.fmt); }
    else if (hide) { n.textContent = DOTS; n.removeAttribute("data-len"); n.classList.remove("neg"); n.setAttribute("role", "img"); n.setAttribute("aria-label", "مبلغ مخفي"); }
    else {
      n.removeAttribute("role"); n.removeAttribute("aria-label"); n.classList.toggle("neg", n._v < 0); fit(n, str(n, n._v).length);
      if (anim && n._v && !D.reduceMotion()) run(n, n._v); else n.textContent = str(n, n._v);
    }
    if (anim && !D.reduceMotion()) { n.classList.remove("mny-in"); void n.offsetWidth; n.classList.add("mny-in"); }
  }
  /* an amount. opts.sign: show "+" on positive values */
  D.mnum = function (v, cls, opts) {
    var n = D.el("bdi", { dir: "ltr", class: "num mny" + (cls ? " " + cls : "") });
    n._v = Math.round(+v || 0); n._sign = !!(opts && opts.sign); paint(n, false); sync(); return n;
  };
  /* a sentence with amounts in it: D.mtext(function (f) { return "باقي " + f(left); }) */
  D.mtext = function (fn, tag, attrs) {
    var n = D.el(tag || "span", attrs); n.classList.add("mny-t"); n._text = fn; paint(n, false); sync(); return n;
  };

  function label(b) {
    var h = D.moneyHidden(); b.setAttribute("aria-label", h ? "إظهار المبالغ" : "إخفاء المبالغ"); b.setAttribute("title", h ? "إظهار المبالغ" : "إخفاء المبالغ");
    b.setAttribute("aria-pressed", h ? "false" : "true"); b.replaceChildren(D.icon(h ? "eyeoff" : "eye", 22));
  }
  function repaint(anim) { document.querySelectorAll(SEL).forEach(function (n) { paint(n, anim); }); document.querySelectorAll(".eyebtn").forEach(label); }
  D.toggleMoney = function () { save(D.moneyHidden()); repaint(true); };
  D.eyeBtn = function (cls) {
    var b = D.el("button", { type: "button", class: "eyebtn " + (cls || "") }); label(b);
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); D.toggleMoney(); });
    return b;
  };
  /* the header eye appears only on pages that show amounts and have no eye of their own */
  function sync() {
    if (syncing) return; syncing = true;
    requestAnimationFrame(function () { syncing = false; D.syncEye(); });
  }
  D.syncEye = function () {
    var h = D.$("eyeHead"), v = D.$("view"); if (!h || !v) return;
    h.hidden = !v.querySelector(SEL) || !!v.querySelector(".eyebtn");
  };
  /* another tab changed the choice */
  W.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) repaint(false); });
})(window);
