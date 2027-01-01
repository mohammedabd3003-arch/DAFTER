/* نرتّبها «ناسي وأهلي» engine. Pure functions, no DOM/network. Browser: Dafter.nasi ; Node: module.exports.
   Every number here (due dates, counts, debt balances) is computed in code. The Iraqi-dialect report lines are fixed templates. */
(function (root) {
  "use strict";
  var N = {};
  function addD(ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diff(a, b) { return Math.round((new Date(a + "T12:00:00Z") - new Date(b + "T12:00:00Z")) / 86400000); }   // a - b in days
  /* a timestamp's calendar day in Baghdad (UTC+3, no daylight saving): added at 1 am Baghdad is still "today", not yesterday */
  function ymdOf(ts) { if (!ts) return null; var s = String(ts); if (s.length <= 10) return s; var t = Date.parse(s); return isNaN(t) ? s.slice(0, 10) : new Date(t + 3 * 3600000).toISOString().slice(0, 10); }
  N.ymdOf = ymdOf;
  N.addD = addD; N.diff = diff;

  N.CIRCLES = {
    family: { label: "أهل", one: "أهلي", icon: "home", color: "rose", weight: 3 },
    relatives: { label: "أقارب", one: "أقاربي", icon: "users", color: "lavender", weight: 2 },
    friends: { label: "أصدقاء", one: "أصدقائي", icon: "coffee", color: "sky", weight: 1 }
  };
  N.CIRCLE_ORDER = ["family", "relatives", "friends"];
  N.CADENCES = [[1, "كل يوم"], [3, "كل ٣ أيام"], [7, "كل أسبوع"], [15, "مرتين بالشهر"], [30, "كل شهر"], [60, "كل شهرين"], [0, "بالمناسبات بس"]];
  N.CHANNELS = { call: { label: "اتصال", done: "اتصلت", icon: "phone" }, visit: { label: "زيارة", done: "زرت", icon: "home" }, message: { label: "رسالة", done: "راسلت", icon: "chat" } };
  N.RELATIONS = {
    family: ["أبوي", "أمي", "زوجتي", "زوجي", "أخوي", "أختي", "ابني", "بنتي"],
    relatives: ["عمي", "عمتي", "خالي", "خالتي", "جدي", "جدتي", "ابن عمي", "بنت خالتي", "نسيبي"],
    friends: ["صديق", "صديق الدراسة", "زميل الشغل", "جار"]
  };
  N.PAUSE = { travel: "مسافر", upset: "زعلانين", deceased: "الله يرحمه", other: "موقّف" };
  N.NOTE_CHIPS = ["كلهم بخير 💚", "مريض، يحتاج سؤال", "يحتاج زيارة", "طلب مني شغلة", "كان زعلان شوية"];
  N.LATE_CHIPS = ["مشغول هالأيام", "ما يرد", "مسافر", "أتصل بعدين"];
  /* Arabic needs the right pronoun: أمي → "قلبها"، خالي → "قلبه". Taken from the relation (or "أم …" / "ام …" in the name). */
  var FEM = ["أمي", "زوجتي", "أختي", "بنتي", "عمتي", "خالتي", "جدتي", "بنت خالتي", "بنت عمي", "صديقة", "زميلة", "جارة", "نسيبتي", "حماتي"];
  N.isFem = function (c) { var r = String(c && c.relation || "").trim(), nm = String(c && c.name || "").trim(); return FEM.indexOf(r) >= 0 || /^(أم|ام|بنت)\s/.test(nm) || /^(صديقة|زميلة|جارة)/.test(r); };
  N.g = function (c) { var f = N.isFem(c); return { h: f ? "ها" : "ه", t: f ? "ت" : "", y: f ? "ت" : "ي", a: f ? "ة" : "" }; };
  N.cadenceLabel = function (every) { for (var i = 0; i < N.CADENCES.length; i++) if (N.CADENCES[i][0] === (every || 0)) return N.CADENCES[i][1]; return "كل " + every + " يوم"; };

  /* last real contact (postponements don't count) from the logs, falling back to the stored column */
  N.lastOn = function (c, logs) {
    var best = c.last_contact_on || null;
    (logs || []).forEach(function (l) { if (l.contact_id === c.id && l.kind !== "postpone" && !l.deleted_at && (!best || l.logged_on > best)) best = l.logged_on; });
    return best;
  };

  /* where this person stands today.
     state: paused | free (occasions only) | later | soon | today | late
     A new person with no contact yet is due on the day they were added (no "late since forever"). */
  N.status = function (c, logs, today) {
    var last = N.lastOn(c, logs), every = +c.every_days || 0;
    if (c.paused) return { state: "paused", last: last, reason: c.pause_reason || "other" };
    if (!every) return { state: "free", last: last, since: last ? diff(today, last) : null };
    var base = last || ymdOf(c.created_at) || today, due = last ? addD(last, every) : base;
    var snoozed = c.snooze_until && c.snooze_until > due && c.snooze_until >= today;
    if (snoozed) due = c.snooze_until;
    var d = diff(due, today), since = last ? diff(today, last) : null;
    var warm = last ? Math.max(0, Math.min(1, 1 - (diff(today, last) / every))) : 0;   // 1 right after a call, 0 when it is due
    var st = d < 0 ? "late" : d === 0 ? "today" : d <= Math.max(1, Math.round(every / 5)) ? "soon" : "later";
    return { state: st, last: last, due: due, days: d, lateDays: d < 0 ? -d : 0, since: since, warm: warm, snoozed: !!snoozed };
  };
  N.isDue = function (s) { return s.state === "today" || s.state === "late"; };

  function n(x) { return String(x); }
  N.dur = function (k) { return k === 1 ? "يوم" : k === 2 ? "يومين" : k + (k <= 10 ? " أيام" : " يوم"); };
  N.whenText = function (s, c) {
    var g = N.g(c || {});
    if (s.state === "paused") return s.reason === "deceased" ? "الله يرحم" + g.h : (N.PAUSE[s.reason] || "موقّف");
    var lastT = s.last === null || s.last === undefined ? "ما تواصلت بعد" : s.since === 0 ? "تواصلت اليوم" : s.since === 1 ? "آخر مرة البارحة" : "آخر مرة قبل " + n(s.since) + " يوم";
    if (s.state === "free") return s.last ? lastT : "بالمناسبات بس";
    if (s.state === "late") return g.y + "نطر سلامك من " + N.dur(s.lateDays) + " · " + lastT;      // a gentle word, never a reproach
    if (s.state === "today") return (s.snoozed ? "أجّلت" + g.h + " لليوم" : "دور" + g.h + " اليوم") + " · " + lastT;
    if (s.days === 1) return "دور" + g.h + " باچر · " + lastT;
    return "دور" + g.h + " بعد " + n(s.days) + (s.days <= 10 ? " أيام" : " يوم") + " · " + lastT;
  };

  /* a short coloured status for the card + a plain "last time" line */
  function days(k) { return k === 1 ? "يوم" : k <= 10 ? "أيام" : "يوم"; }
  N.pill = function (s, c) {
    var g = N.g(c || {});
    if (s.state === "paused") return { cls: "mute", text: s.reason === "deceased" ? "الله يرحم" + g.h : (N.PAUSE[s.reason] || "موقّف") };
    if (s.state === "free") return { cls: "mute", text: "بالمناسبات" };
    if (s.state === "late") return { cls: "late", text: g.y + "نطر من " + N.dur(s.lateDays) };
    if (s.state === "today") return { cls: "today", text: s.snoozed ? "أجّلت" + g.h + " لليوم" : "دور" + g.h + " اليوم" };
    return { cls: s.state === "soon" ? "soon" : "ok", text: s.days === 1 ? "دور" + g.h + " باچر" : "بعد " + s.days + " " + days(s.days) };
  };
  N.lastText = function (s) { return s.last === null || s.last === undefined ? "ما تواصلت بعد" : s.since === 0 ? "تواصلت اليوم" : s.since === 1 ? "آخر مرة البارحة" : "آخر مرة قبل " + s.since + " " + days(s.since); };

  /* ---------- report over a period [from, to] (inclusive) ---------- */
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function pick(arr, key) { return arr[hash(key) % arr.length]; }
  var T = {
    none: {
      family: ["صارلك {dur} ما مطمّن على {n}، شرايك تتصل بي{h}؟", "{n} {y}فرح بصوتك. دقيقة وحدة تكفي، وقت ما يصيرلك مجال.", "خلّي {n} ببالك هاليومين. اتصال قصير يفرّح قلب{h}."],
      relatives: ["صارلك {dur} ما سألت على {n}، شرايك تتصل بي{h}؟", "سلام قصير على {n} يكفي، وقت ما يصيرلك مجال.", "{n} {y}فرح بسؤالك، حتى لو رسالة."],
      friends: ["{n} اشتاق{t}لك، دزل{h} سلام 😄", "صارلك {dur} ما حاچيت {n}. رسالة صغيرة تكفي.", "الصداقة تحتاج سقاية 🌱 سلّم على {n}."]
    },
    short: {
      family: ["تواصلت ويّا {n} {k} من {e}. حلو، وإذا زدتها {y}فرح أكثر.", "{n}: {k} من {e}. ماشي زين، كمّلها."],
      relatives: ["{n}: {k} من {e}. زين، بس بعد شوية.", "تواصلت ويّا {n} {k} من {e}. قريبة، كمّلها."],
      friends: ["{n}: {k} من {e}. زين، خلّي التواصل مستمر.", "{n}: {k} من {e} 👍"]
    },
    great: ["عفية عليك، ما قصّرت ويّا {n} 👏", "{n}: كامل وزيادة 💚", "وصلت {n} مثل ما وعدت نفسك 👌"]
  };
  function fill(t, o) { return t.replace(/\{(n|dur|k|e|h|t|y)\}/g, function (_, k) { return String(o[k]); }); }

  N.expectedIn = function (every, days) { if (!every || days <= 0) return 0; return Math.max(days >= every ? 1 : 0, Math.round(days / every)); };

  N.report = function (contacts, logs, from, to, today) {
    var lines = [], exp = 0, got = 0;
    (contacts || []).forEach(function (c) {
      if (c.deleted_at || c.paused) return;
      var start = ymdOf(c.created_at) && ymdOf(c.created_at) > from ? ymdOf(c.created_at) : from, days = diff(to, start) + 1;
      var every = +c.every_days || 0, e = N.expectedIn(every, days);
      var k = (logs || []).filter(function (l) { return l.contact_id === c.id && l.kind !== "postpone" && !l.deleted_at && l.logged_on >= from && l.logged_on <= to; }).length;
      var s = N.status(c, logs, today), circle = N.CIRCLES[c.circle] ? c.circle : "relatives", key = c.id + from;
      var g = N.g(c), dn = s.since === null ? days : s.since, o = { n: c.name, dur: N.dur(dn), k: k, e: e, h: g.h, t: g.t, y: g.y };
      if (e > 0) { exp += e; got += Math.min(k, e); }
      var kind = null;
      if (e > 0 && k >= e) kind = "great";
      else if (e > 0 && k > 0) kind = "short";
      else if (e > 0 || s.state === "late") kind = "none";
      else if (k > 0) kind = "great";
      if (!kind) return;
      var text = kind === "great" ? fill(pick(T.great, key), o) : fill(pick(T[kind][circle], key), o);
      lines.push({ id: c.id, name: c.name, circle: circle, kind: kind, text: text, done: k, expected: e,
        rank: (kind === "none" ? 0 : kind === "short" ? 1 : 2) * 10 + (3 - N.CIRCLES[circle].weight) });
    });
    lines.sort(function (a, b) { return a.rank - b.rank || a.name.localeCompare(b.name, "ar"); });
    var score = exp ? Math.round(got / exp * 100) : null;
    var head = score === null ? "ما أكو شي تنقاس عليه بهالفترة بعد." : score >= 90 ? "ما شاء الله، صلتك قوية هالفترة 💚" : score >= 60 ? "زين، بس بعد شوية وتكمل." : "هالفترة كانت مزحومة. خلّينا نبدي باتصال واحد اليوم.";
    return { from: from, to: to, expected: exp, done: got, score: score, headline: head, lines: lines };
  };

  /* ---------- birthdays and occasions in the coming days (yearly; 29 Feb falls on the 28th in short years) ---------- */
  N.special = function (contacts, today, within) {
    var out = []; within = within === undefined ? 7 : within;
    function next(on) { var y = +today.slice(0, 4), md = String(on).slice(5, 10); function at(yy) { var m = +md.slice(0, 2), d = Math.min(+md.slice(3), new Date(Date.UTC(yy, m, 0)).getUTCDate()); return yy + "-" + md.slice(0, 3) + (d < 10 ? "0" + d : d); } return at(y) >= today ? at(y) : at(y + 1); }
    (contacts || []).forEach(function (c) {
      if (c.deleted_at || c.paused) return; var g = N.g(c);
      [["birthday", c.birthday], ["occasion", c.occasion_on]].forEach(function (x) {
        if (!x[1]) return; var on = next(x[1]), k = diff(on, today); if (k > within) return;
        var w = k === 0 ? "اليوم" : k === 1 ? "باچر" : "بعد " + N.dur(k), what = x[0] === "birthday" ? "عيد ميلاد " + c.name : (c.occasion || "مناسبة") + " (" + c.name + ")";
        out.push({ id: c.id, c: c, kind: x[0], date: on, days: k, text: w + " " + what + (k > 1 ? "." : x[0] === "birthday" ? "، لا تنسى تباركل" + g.h + "." : "، لا تنسى تسلّم علي" + g.h + ".") });
      });
    });
    return out.sort(function (a, b) { return a.days - b.days || a.c.name.localeCompare(b.c.name, "ar"); });
  };

  /* people on «بالمناسبات بس» are never due, so after a month of silence they are only suggested, softly */
  N.suggest = function (contacts, logs, today, max) {
    return (contacts || []).filter(function (c) { return !c.deleted_at && !c.paused && !(+c.every_days) && !(c.snooze_until && c.snooze_until > today); }).map(function (c) { var last = N.lastOn(c, logs), from = last || ymdOf(c.created_at); return { id: c.id, c: c, since: from ? diff(today, from) : 0, never: !last }; })
      .filter(function (x) { return x.since >= 30; }).sort(function (a, b) { return b.since - a.since; }).slice(0, max || 3)
      .map(function (x) { x.text = (x.never ? "بعدك ما سلّمت على " + x.c.name : "صارلك فترة ما مطمّن على " + x.c.name) + "، شرايك تتصل بي" + N.g(x.c).h + "؟"; return x; });
  };

  /* report periods: last 14 days, this month so far, last month */
  N.periods = function (today) {
    var ms = today.slice(0, 8) + "01", pmEnd = addD(ms, -1), pmStart = pmEnd.slice(0, 8) + "01";
    return { two: [addD(today, -13), today], month: [ms, today], last: [pmStart, pmEnd] };
  };
  /* the home card nudges the report on the 1st–3rd (last month) and the 15th–16th (half month) */
  N.reportDue = function (today) { var d = +today.slice(8); return d <= 3 ? "last" : d === 15 || d === 16 ? "two" : null; };

  /* ---------- debts linked to a person (amounts in IQD, computed in code) ---------- */
  N.debtLeft = function (debt, payments) {
    var paid = (payments || []).filter(function (p) { return p.debt_id === debt.id && !p.deleted_at; }).reduce(function (s, p) { return s + (+p.amount || 0); }, 0);
    return Math.max(0, Math.round((+debt.principal || 0) - paid));
  };
  N.debtSummary = function (debts, payments, contactId) {
    var mine = 0, theirs = 0, open = [];
    (debts || []).forEach(function (d) {
      if (d.deleted_at || (contactId && d.contact_id !== contactId)) return;
      var left = N.debtLeft(d, payments); if (d.is_closed || left <= 0) return;
      open.push({ debt: d, left: left });
      if (d.direction === "owed_to_me") mine += left; else theirs += left;
    });
    return { owedToMe: mine, iOwe: theirs, open: open };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = N; else { root.Dafter = root.Dafter || {}; root.Dafter.nasi = N; }
})(typeof window !== "undefined" ? window : this);
