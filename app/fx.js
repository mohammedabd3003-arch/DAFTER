/* Dollar rate (Al-Kifah, Baghdad) for the top bar. The rate is real data entered by an app admin
   (or a future automatic feed); when there is no rate nothing is shown — never a made-up number. */
(function (W) {
  "use strict";
  var D = W.Dafter, FX = D.fx = {}, cache = null, cacheAt = 0, admin = null, memRates = [];
  var TTL = 10 * 60 * 1000;

  FX.latest = function (force) {
    if (!force && cache !== null && Date.now() - cacheAt < TTL) return Promise.resolve(cache);
    var p = !D.LIVE || !D.sb ? Promise.resolve(memRates[0] || null)
      : D.sb.from("fx_rates").select("per_100_usd,observed_at,source,provider,precision,stale_after_hours,attribution_text,attribution_url,license,license_url").eq("market", "kifah").eq("city", "baghdad").order("observed_at", { ascending: false }).limit(1)
          .then(function (r) { if (r.error) throw new Error(r.error.message); return (r.data && r.data[0]) || null; });
    return p.then(function (row) { cache = row; cacheAt = Date.now(); return row; }).catch(function () { return null; });
  };

  FX.isAdmin = function () {
    if (!D.LIVE) return Promise.resolve(true); // preview mode only
    if (admin !== null) return Promise.resolve(admin);
    return D.sb.from("app_admins").select("user_id").eq("user_id", D.user.id).maybeSingle()
      .then(function (r) { admin = !r.error && !!r.data; return admin; }).catch(function () { return false; });
  };

  /* per100: dinars for 100 dollars, from the money field reader */
  FX.add = function (per100) {
    if (!(per100 >= 50000 && per100 <= 500000)) return Promise.reject(new Error("السعر لازم يكون لكل 100 دولار، مثل 167,900."));
    var row = { market: "kifah", city: "baghdad", per_100_usd: Math.round(per100), observed_at: new Date().toISOString(), source: "manual", precision: "time", stale_after_hours: 48 };
    var p = !D.LIVE ? Promise.resolve(memRates.unshift(row) && row)
      : D.sb.from("fx_rates").insert(row).select().single().then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
    return p.then(function (r) { cache = r; cacheAt = Date.now(); return r; });
  };

  /* "الثلاثاء، 15 كانون الأول" in Baghdad time */
  FX.todayLabel = function () {
    try { return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: D.tz(), weekday: "long", day: "numeric", month: "long" }).format(new Date()); }
    catch (e) { return D.now().ymd; }
  };
  /* "10:15" today, or "14 كانون الأول" if older */
  FX.when = function (iso) {
    var d = new Date(iso), day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(d);
    if (day === D.now().ymd) return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", hour: "2-digit", minute: "2-digit" }).format(d);
    return D.shortDate(day);
  };
  /* "10:15" for a manual price entered today; a daily source only knows the date */
  FX.whenRow = function (r) { return r.precision === "day" ? "سعر " + D.shortDate(String(r.observed_at).slice(0, 10)) : FX.when(r.observed_at); };
  FX.stale = function (r) { return Date.now() - new Date(r.observed_at).getTime() > (+r.stale_after_hours || 48) * 3600 * 1000; };
  /* admins only (RLS): last automatic check */
  FX.status = function () {
    if (!D.LIVE) return Promise.resolve(null);
    return D.sb.from("fx_status").select("checked_at,ok,message,source_name").eq("market", "kifah").maybeSingle().then(function (r) { return r.data || null; }).catch(function () { return null; });
  };

  /* small strip under the top bar on the home page: date + rate */
  FX.strip = function () {
    var el = D.el, date = el("span", { class: "fx-date", text: FX.todayLabel() });
    var rate = el("span", { class: "fx-rate", hidden: "hidden" });
    var box = el("div", { class: "fx-strip", "aria-label": "تاريخ اليوم وسعر الدولار" }, [date, rate]);
    FX.latest().then(function (r) {
      if (!r) return;
      var old = FX.stale(r);
      rate.textContent = "";
      rate.appendChild(el("b", { class: "num", text: "100$ = " + D.fmt(r.per_100_usd) }));
      rate.appendChild(el("small", { text: "بغداد · " + FX.whenRow(r) }));
      /* the "not updated" warning is for the admin only; everyone else just sees the price with its date */
      if (old) FX.isAdmin().then(function (a) { if (a) rate.classList.add("is-stale"); if (a) rate.appendChild(el("span", { class: "fx-warn", role: "status", text: "السعر غير محدّث" })); });
      /* source credit, as its license asks (CC BY 4.0: name + link + license) */
      if (r.attribution_text && r.attribution_url) {
        var cr = el("small", { class: "fx-credit" }, [el("span", { text: "المصدر: " }), el("a", { href: r.attribution_url, target: "_blank", rel: "noopener", text: r.attribution_text })]);
        if (r.license) cr.appendChild(r.license_url ? el("a", { href: r.license_url, target: "_blank", rel: "noopener", text: " · " + r.license }) : el("span", { text: " · " + r.license }));
        rate.appendChild(cr);
      }
      rate.title = "سعر 100 دولار بالسوق الموازي في بغداد";
      rate.hidden = false;
    });
    return box;
  };
})(window);
