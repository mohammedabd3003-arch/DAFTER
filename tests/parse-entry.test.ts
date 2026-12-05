import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEntry } from '../src/lib/parse-entry.ts';

const TODAY = '2026-12-06'; // Sunday

test('صرف 15 ألف غداء', () => {
  const r = parseEntry('صرف 15 ألف غداء', TODAY);
  assert.equal(r.intent, 'expense');
  assert.equal(r.amount, 15000);
  assert.equal(r.category, 'المطاعم');
  assert.equal(r.description, 'غداء');
  assert.equal(r.date, TODAY);
  assert.equal(r.needsConfirmation, false);
});

test('اليوم صرفت 10 آلاف بنزين', () => {
  const r = parseEntry('اليوم صرفت 10 آلاف بنزين', TODAY);
  assert.equal(r.amount, 10000);
  assert.equal(r.category, 'البنزين');
  assert.equal(r.date, TODAY);
});

test('استلمت راتبي مليون دينار', () => {
  const r = parseEntry('استلمت راتبي مليون دينار', TODAY);
  assert.equal(r.intent, 'income');
  assert.equal(r.amount, 1_000_000);
  assert.equal(r.needsConfirmation, false);
});

test('عندي موعد طبيب باچر الساعة 5 -> tomorrow, AM/PM must be confirmed', () => {
  const r = parseEntry('عندي موعد طبيب باچر الساعة 5', TODAY);
  assert.equal(r.intent, 'appointment');
  assert.equal(r.date, '2026-12-07');
  assert.deepEqual(r.timeCandidates, ['05:00', '17:00']);
  assert.equal(r.needsConfirmation, true);
  assert.equal(r.amount, undefined); // the 5 is a clock hour, not money
});

test('موعد with explicit period resolves the time', () => {
  const r = parseEntry('عندي موعد طبيب باجر الساعة 5 مساء', TODAY);
  assert.equal(r.time, '17:00');
});

test('أريد أوفر 200 ألف بالشهر', () => {
  const r = parseEntry('أريد أوفر 200 ألف بالشهر', TODAY);
  assert.equal(r.intent, 'saving_goal');
  assert.equal(r.amount, 200000);
  assert.equal(r.period, 'monthly');
});

test('أوفر 3 ملايين خلال سنة', () => {
  const r = parseEntry('أريد أوفر 3 ملايين خلال سنة', TODAY);
  assert.equal(r.amount, 3_000_000);
  assert.equal(r.horizonMonths, 12);
});

test('bare small number is ambiguous and never saved silently', () => {
  const r = parseEntry('صرفت 15 غداء', TODAY);
  assert.equal(r.amount, 15);
  assert.deepEqual(r.alternatives, [15000]);
  assert.equal(r.needsConfirmation, true);
  assert.ok(r.reasons.includes('amount_unit_ambiguous'));
});

test('Arabic-Indic digits and Arabic thousands separator', () => {
  const r = parseEntry('صرفت ١٥٬٠٠٠ على الشاي', TODAY);
  assert.equal(r.amount, 15000);
  assert.equal(r.category, 'الشاي والقهوة');
});

test('plain digits with commas', () => {
  assert.equal(parseEntry('دفعت 150,000 قسط السيارة', TODAY).amount, 150000);
  assert.equal(parseEntry('دفعت 150,000 قسط السيارة', TODAY).category, 'الأقساط');
});

test('fractions: مليون ونص / نص مليون / ربع مليون', () => {
  assert.equal(parseEntry('استلمت مليون ونص', TODAY).amount, 1_500_000);
  assert.equal(parseEntry('دفعت نص مليون ايجار', TODAY).amount, 500_000);
  assert.equal(parseEntry('دفعت نص مليون ايجار', TODAY).category, 'الإيجار');
  assert.equal(parseEntry('صرفت ربع مليون', TODAY).amount, 250_000);
});

test('word numbers and hundreds: ثلاث آلاف / مئة ألف', () => {
  assert.equal(parseEntry('صرفت خمس الاف تكسي', TODAY).amount, 5000);
  assert.equal(parseEntry('دفعت مئة ألف قسط', TODAY).amount, 100_000);
});

test('yesterday / day after tomorrow', () => {
  assert.equal(parseEntry('امس صرفت 5 الاف شاي', TODAY).date, '2026-12-05');
  assert.equal(parseEntry('عندي موعد بعد باجر الساعة 3 العصر', TODAY).date, '2026-12-08');
});

test('no amount -> asks for confirmation, invents nothing', () => {
  const r = parseEntry('صرفت على الغداء', TODAY);
  assert.equal(r.amount, undefined);
  assert.equal(r.needsConfirmation, true);
  assert.ok(r.reasons.includes('no_amount'));
});

test('unrelated text -> unknown, low confidence', () => {
  const r = parseEntry('شلونك اليوم', TODAY);
  assert.equal(r.intent, 'unknown');
  assert.equal(r.needsConfirmation, true);
});

test('الف inside another word is not an amount', () => {
  assert.equal(parseEntry('صرفت على الفطور', TODAY).amount, undefined);
});

test('month rollover for dates', () => {
  assert.equal(parseEntry('عندي موعد باجر الساعة 9 صباحا', '2026-12-31').date, '2027-01-01');
});
