/* نرتّبها day tags: what kind of day a date was (travel, doctor, monthly allowance…). Pure functions. Browser: Dafter.daytags ; Node: module.exports.
   A tag is { tag_date, kind, label?, repeat: none|monthly|yearly }. Repeats are expanded in code, never stored as many rows. */
(function (root) {
  "use strict";
  var T = {};
  // key → [label, icon, colour, hint]
  T.KINDS = {
    doctor: ["طبيب", "heart", "coral", "مراجعة أو علاج"],
    allowance: ["مصروف شهري", "wallet", "sage", "مصروف البيت أو الزوجة"],
    travel: ["سفر", "plane", "sky", "طلعة أو سفرة"],
    dues: ["مستحقات", "cash", "butter", "إعطاء حقوق أو ديون"],
    occasion: ["مناسبة", "ticket", "orange", "عرس، فاتحة، عزيمة"],
    eid: ["عيد", "sparkle", "lavender", "عيد أو رمضان"],
    repairs: ["تصليحات", "wrench", "slate", "البيت أو السيارة"],
    shopping: ["تسوق كبير", "bag", "rose", "ملابس أو أغراض"],
    guests: ["ضيوف", "coffee", "clay", "خطّار بالبيت"],
    custom: ["نوع خاص", "bookmark", "teal", "اكتب اسمه"]
  };
  T.ORDER = ["doctor", "allowance", "travel", "dues", "occasion", "eid", "repairs", "shopping", "guests"];
  T.REPEATS = [["none", "هالمرة بس"], ["monthly", "كل شهر"], ["yearly", "كل سنة"]];
  T.info = function (tag) {
    var k = T.KINDS[tag.kind] || T.KINDS.custom;
    return { label: (tag.kind === "custom" || !T.KINDS[tag.kind]) && tag.label ? tag.label : k[0], icon: k[1], color: k[2] };
  };
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dim(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate(); }
  T.dim = dim;

  /* the date this tag lands on inside month ym ("YYYY-MM"), or null. Day 31 in a 30-day month lands on the 30th (Feb 29 → 28). */
  T.inMonth = function (tag, ym) {
    var d = String(tag.tag_date), start = d.slice(0, 7), day = +d.slice(8, 10);
    if (tag.repeat === "monthly") { if (ym < start) return null; return ym + "-" + pad(Math.min(day, dim(ym))); }
    if (tag.repeat === "yearly") { if (ym < start || ym.slice(5) !== d.slice(5, 7)) return null; return ym + "-" + pad(Math.min(day, dim(ym))); }
    return start === ym ? d.slice(0, 10) : null;
  };
  /* { "YYYY-MM-DD": [tag, …] } for one month */
  T.forMonth = function (tags, ym) {
    var by = {};
    (tags || []).forEach(function (t) { if (t.deleted_at) return; var y = T.inMonth(t, ym); if (y) (by[y] = by[y] || []).push(t); });
    return by;
  };
  T.onDay = function (tags, ymd) { return T.forMonth(tags, ymd.slice(0, 7))[ymd] || []; };

  /* the biggest spending day of the month, with the kind of day it was (so 300K on a travel day makes sense) */
  T.biggestDay = function (expenses, tags, ym) {
    var sum = {};
    (expenses || []).forEach(function (x) { if (x.deleted_at || String(x.spent_on).slice(0, 7) !== ym) return; sum[x.spent_on] = (sum[x.spent_on] || 0) + (+x.amount || 0); });
    var best = null; Object.keys(sum).forEach(function (k) { if (!best || sum[k] > sum[best] || (sum[k] === sum[best] && k < best)) best = k; });
    if (!best) return null;
    return { ymd: best, amount: Math.round(sum[best]), tags: T.onDay(tags, best) };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = T; else { root.Dafter = root.Dafter || {}; root.Dafter.daytags = T; }
})(typeof window !== "undefined" ? window : this);
