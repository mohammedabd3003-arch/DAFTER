/**
 * DAFTER quick-entry parser — deterministic, offline, no AI call, no personal data leaves the device.
 * Turns Iraqi/Arabic phrases ("صرف 15 ألف غداء") into a structured draft.
 * It NEVER saves anything: the UI must show the draft and let the user confirm when needsConfirmation is true.
 * Known limit: compound hundreds ("ثلاثمئة ألف") are not parsed; they fall back to needsConfirmation.
 */

export type Intent = 'expense' | 'income' | 'saving_goal' | 'appointment' | 'unknown';
export type Confidence = 'high' | 'medium' | 'low';

export interface ParsedEntry {
  intent: Intent;
  currency: 'IQD';
  amount?: number;
  /** other plausible amounts when the unit was not stated (e.g. "15" may mean 15,000) */
  alternatives?: number[];
  category?: string; // name of a default category
  description?: string;
  date?: string; // YYYY-MM-DD
  time?: string; // HH:MM when unambiguous
  timeCandidates?: string[]; // when AM/PM is ambiguous
  period?: 'monthly';
  horizonMonths?: number;
  confidence: Confidence;
  needsConfirmation: boolean;
  reasons: string[];
  raw: string;
}

// ---- normalisation: strictly 1 char -> 1 char so offsets in the normalised text match the original
const CHAR_MAP: Record<string, string> = {
  'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ة': 'ه', 'ى': 'ي', 'چ': 'ج', 'پ': 'ب', 'ڤ': 'ف', 'گ': 'ك', 'ک': 'ك', 'ی': 'ي',
  '٬': ',', '،': ',', '٫': '.',
};
for (let i = 0; i < 10; i++) {
  CHAR_MAP[String.fromCharCode(0x0660 + i)] = String(i); // Arabic-Indic
  CHAR_MAP[String.fromCharCode(0x06f0 + i)] = String(i); // Persian
}
export function normalize(s: string): string {
  let out = '';
  for (const ch of s) out += CHAR_MAP[ch] ?? ch;
  return out.replace(/[ً-ْـ]/g, ' '); // diacritics/tatweel -> space (keeps offsets)
}

const NOT_AR = '(?<![\\u0600-\\u06FF])';
const NOT_AR_AFTER = '(?![\\u0600-\\u06FF])';

const SMALL: Record<string, number> = {
  واحد: 1, اثنين: 2, اثنان: 2, اثنتين: 2, ثلاثه: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5,
  سته: 6, ست: 6, سبعه: 7, سبع: 7, ثمانيه: 8, ثماني: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10,
  مئه: 100, ميه: 100, مايه: 100, مائه: 100,
};
const WORDS = Object.keys(SMALL).sort((a, b) => b.length - a.length).join('|');
const UNIT = 'مليون|ملايين|الاف|الوف|الف|تالاف|تلاف|لاف|k(?![A-Za-z])|K(?![A-Za-z])'; // Iraqi spoken forms: "5 لاف", "خمس تلاف", "5k"
const UNIT_RE = new RegExp(
  `${NOT_AR}(?:(\\d[\\d,]*(?:\\.\\d+)?|${WORDS})\\s*)?(${UNIT})${NOT_AR_AFTER}(?:\\s*و\\s*(نص|نصف|ربع))?`,
);
const FRACTION_UNIT_RE = new RegExp(`${NOT_AR}(نص|نصف|ربع)\\s+(مليون|الف)${NOT_AR_AFTER}`);
const BARE_RE = /(?<![\d.,])\d[\d,]*(?:\.\d+)?(?![\d,]*\d)/;

const unitValue = (u: string) => (u.startsWith('م') ? 1_000_000 : 1000);
const fracValue = (f: string) => (f === 'ربع' ? 0.25 : 0.5);
const toNum = (s: string) => (s in SMALL ? SMALL[s] : Number(s.replace(/,/g, '')));

interface AmountHit { amount: number; start: number; end: number; ambiguous: boolean; alternatives?: number[] }

export function findAmount(norm: string): AmountHit | null {
  const f = FRACTION_UNIT_RE.exec(norm);
  if (f) {
    return { amount: fracValue(f[1]) * unitValue(f[2]), start: f.index, end: f.index + f[0].length, ambiguous: false };
  }
  const m = UNIT_RE.exec(norm);
  if (m) {
    const n = m[1] ? toNum(m[1]) : 1;
    let amount = n * unitValue(m[2]);
    if (m[3]) amount += fracValue(m[3]) * unitValue(m[2]);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return { amount, start: m.index, end: m.index + m[0].length, ambiguous: false };
  }
  // digits only, ignoring clock times ("الساعة 5")
  const masked = norm.replace(/الساعه\s*\d{1,2}(?::\d{2})?/g, (s) => ' '.repeat(s.length));
  const b = BARE_RE.exec(masked);
  if (b) {
    const amount = Number(b[0].replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const small = amount < 1000;
    return {
      amount, start: b.index, end: b.index + b[0].length, ambiguous: small,
      alternatives: small ? [amount * 1000] : undefined,
    };
  }
  return null;
}

// ---- dates (caller supplies "today" in the user's timezone, e.g. Asia/Baghdad)
function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const DATE_WORDS: Array<[RegExp, number]> = [
  [new RegExp(`${NOT_AR}بعد\\s+(?:باجر|باكر|بكره|غد|غدا)${NOT_AR_AFTER}`), 2],
  [new RegExp(`${NOT_AR}(?:باجر|باكر|بكره|غدا|غد)${NOT_AR_AFTER}`), 1],
  [new RegExp(`${NOT_AR}(?:امس|البارحه|مبارح)${NOT_AR_AFTER}`), -1],
  [new RegExp(`${NOT_AR}اليوم${NOT_AR_AFTER}`), 0],
];

// ---- category keywords (names match the seeded default categories)
const CATEGORY_KEYWORDS: Array<[string, string[]]> = [
  ['المطاعم', ['غداء', 'عشاء', 'فطور', 'مطعم', 'ساندويج', 'ساندوتش', 'شاورما', 'برغر', 'وجبه']],
  ['الشاي والقهوة', ['شاي', 'جاي', 'قهوه', 'كافيه', 'نسكافيه']],
  ['البنزين', ['بنزين', 'بانزين', 'وقود', 'كاز', 'غاز سياره']],
  ['المولد الأهلي', ['مولد', 'مولده', 'اشتراك المولد']],
  ['الكهرباء', ['كهرباء', 'كهربا']],
  ['الإنترنت', ['انترنت', 'نت البيت', 'راوتر']],
  ['الهاتف', ['رصيد', 'هاتف', 'اسيا سيل', 'زين', 'كورك']],
  ['الإيجار', ['ايجار', 'اجار البيت']],
  ['الأقساط', ['قسط', 'اقساط']],
  ['الماء', ['ماء', 'مويه', 'ماي']],
  ['العلاج والأدوية', ['دواء', 'ادويه', 'علاج', 'صيدليه', 'طبيب', 'دكتور', 'تحاليل']],
  ['المواصلات', ['تكسي', 'اجره', 'باص', 'مواصلات', 'كيا']],
  ['صيانة السيارة', ['صيانه', 'تصليح', 'كاتينه', 'دهن سياره', 'تبديل زيت']],
  ['الدراسة والجامعة', ['جامعه', 'دراسه', 'قرطاسيه', 'ملزمه', 'اقساط الجامعه']],
  ['الملابس', ['ملابس', 'قماش', 'حذاء', 'جزمه', 'قميص', 'بنطرون']],
  ['المواد الغذائية', ['خضار', 'لحم', 'دجاج', 'سمج', 'رز', 'مواد غذائيه', 'بقاله']],
  ['التسوق', ['تسوق', 'ماركت', 'مول']],
  ['الضيافة', ['ضيافه', 'ضيوف']],
  ['المناسبات الاجتماعية', ['مناسبه', 'عرس', 'فاتحه', 'عزاء', 'هديه']],
  ['الترفيه', ['سينما', 'العاب', 'ترفيه', 'رحله']],
  ['السفر', ['سفر', 'تذكره', 'فندق']],
  ['مصروف البيت', ['مصروف البيت', 'مصروف البيت']],
  ['الديون', ['دين', 'سلفه']],
];
const CATEGORY_NORMALISED = CATEGORY_KEYWORDS.map(([c, ks]) => [c, ks.map(normalize)] as [string, string[]]);

function findCategory(norm: string): string | undefined {
  const tokens = norm.split(/\s+/);
  for (const [cat, keys] of CATEGORY_NORMALISED) {
    for (const k of keys) {
      if (k.includes(' ') ? norm.includes(k) : tokens.some((t) => t === k || t === 'ل' + k || t === 'ب' + k || t === 'ال' + k)) {
        return cat;
      }
    }
  }
  return undefined;
}

const EXPENSE_VERBS = ['صرفت', 'صرف', 'دفعت', 'دفع', 'اشتريت', 'شريت', 'خلصت', 'سددت', 'سدد'];
const INCOME_VERBS = ['استلمت', 'استلم', 'قبضت', 'قبض', 'وصلني', 'وصل', 'جاني', 'حصلت', 'دخلي'];
const SAVING_VERBS = ['اوفر', 'ادخر', 'اوفّر'];
const STOP = new Set([
  'صرفت', 'صرف', 'دفعت', 'دفع', 'اشتريت', 'شريت', 'استلمت', 'استلم', 'قبضت', 'قبض', 'وصلني', 'جاني', 'حصلت',
  'على', 'علي', 'في', 'ب', 'من', 'الي', 'دينار', 'دنانير', 'د.ع', 'iqd', 'اليوم', 'امس', 'عندي', 'اريد', 'ابي', 'اكو',
  'باجر', 'باكر', 'بكره', 'غدا', 'غد', 'بعد', 'الساعه', 'مبارح', 'البارحه', 'بالشهر', 'شهريا', 'خلال', 'سنه',
]);

const hasWord = (tokens: string[], words: string[]) => words.some((w) => tokens.includes(normalize(w)));

function parseTime(norm: string): { time?: string; candidates?: string[]; span?: [number, number] } {
  const m = /الساعه\s*(\d{1,2})(?::(\d{2}))?\s*(صباحا|الصبح|ظهرا|عصرا|مساء|بالليل|ليلا)?/.exec(norm);
  if (!m) return {};
  let h = Number(m[1]);
  const min = m[2] ?? '00';
  if (h > 23) return {};
  const span: [number, number] = [m.index, m.index + m[0].length];
  const pad = (n: number) => String(n).padStart(2, '0');
  const mod = m[3];
  if (h >= 13) return { time: `${pad(h)}:${min}`, span };
  if (mod === 'صباحا' || mod === 'الصبح') return { time: `${pad(h === 12 ? 0 : h)}:${min}`, span };
  if (mod === 'ظهرا') return { time: `${pad(h < 11 ? h + 12 : h)}:${min}`, span };
  if (mod === 'عصرا' || mod === 'مساء' || mod === 'بالليل' || mod === 'ليلا') return { time: `${pad(h === 12 ? 12 : h + 12)}:${min}`, span };
  if (h === 12) return { time: `12:${min}`, span };
  return { candidates: [`${pad(h)}:${min}`, `${pad(h + 12)}:${min}`], span };
}

export function parseEntry(raw: string, today: string): ParsedEntry {
  const norm = normalize(raw);
  const tokens = norm.split(/\s+/).filter(Boolean);
  const reasons: string[] = [];

  let intent: Intent = 'unknown';
  if (hasWord(tokens, SAVING_VERBS)) intent = 'saving_goal';
  else if (tokens.includes('موعد') || tokens.includes('مراجعه') && tokens.includes('الساعه')) intent = 'appointment';
  else if (hasWord(tokens, INCOME_VERBS) || /راتب|معاش/.test(norm) && !hasWord(tokens, EXPENSE_VERBS)) intent = 'income';
  else if (hasWord(tokens, EXPENSE_VERBS)) intent = 'expense';

  // date
  let date: string | undefined;
  const removeSpans: Array<[number, number]> = [];
  for (const [re, offset] of DATE_WORDS) {
    const m = re.exec(norm);
    if (m) { date = addDays(today, offset); removeSpans.push([m.index, m.index + m[0].length]); break; }
  }
  const t = parseTime(norm);
  if (t.span) removeSpans.push(t.span);

  const hit = intent === 'appointment' ? null : findAmount(norm);
  if (hit) removeSpans.push([hit.start, hit.end]);

  // saving horizon / period
  let period: 'monthly' | undefined;
  let horizonMonths: number | undefined;
  if (intent === 'saving_goal') {
    if (/بالشهر|شهريا|كل شهر/.test(norm)) period = 'monthly';
    const h = /خلال\s*(\d+)?\s*(سنه|سنوات|اشهر|شهر)/.exec(norm);
    if (h) {
      const n = h[1] ? Number(h[1]) : 1;
      horizonMonths = h[2].startsWith('سن') ? n * 12 : n;
    }
  }

  // description = original text minus removed spans and filler words
  let desc = '';
  for (let i = 0; i < raw.length; i++) {
    if (!removeSpans.some(([s, e]) => i >= s && i < e)) desc += raw[i];
  }
  const description = desc.split(/\s+/).filter((w) => w && !STOP.has(normalize(w)) && !EXPENSE_VERBS.includes(normalize(w)))
    .join(' ').trim() || undefined;

  const category = intent === 'expense' ? findCategory(norm) : undefined;

  // confidence
  let confidence: Confidence = 'high';
  if (intent === 'unknown') { confidence = 'low'; reasons.push('intent_unclear'); }
  if (intent !== 'appointment' && !hit) { confidence = 'low'; reasons.push('no_amount'); }
  if (hit?.ambiguous) { confidence = 'low'; reasons.push('amount_unit_ambiguous'); }
  if (intent === 'expense' && !category && confidence === 'high') { confidence = 'medium'; reasons.push('category_unknown'); }
  if (intent === 'appointment' && t.candidates) { confidence = 'medium'; reasons.push('am_pm_ambiguous'); }
  if (intent === 'appointment' && !date) { confidence = 'medium'; reasons.push('date_missing'); }

  const resolvedDate = date ?? (intent === 'expense' || intent === 'income' ? today : undefined);

  return {
    intent, currency: 'IQD', amount: hit?.amount, alternatives: hit?.alternatives, category, description,
    date: resolvedDate, time: t.time, timeCandidates: t.candidates, period, horizonMonths,
    confidence, needsConfirmation: confidence !== 'high', reasons, raw,
  };
}
