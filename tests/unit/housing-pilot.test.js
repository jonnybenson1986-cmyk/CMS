// Unit tests for site/housing-pilot.js — the Housing Pilot forms, consent rules, schedule, figures
// and tracker exports. Run: node --test tests/unit/housing-pilot.test.js   (synthetic data only)
const test = require('node:test'), assert = require('node:assert');
require('../../site/housing-pilot.js');
const H = globalThis.WG_HP;
const rec = (kind, renterId, answers, o) => Object.assign({ id: kind + Math.random().toString(36).slice(2, 8), kind, renterId, status: 'completed', answers, createdBy: 'Sam Worker', createdAt: (answers.date || '2026-12-01') + 'T10:00:00Z' }, o || {});
const consent = (renterId, date, a) => rec('consent', renterId, Object.assign({ date, notes: 'Yes', survey: 'Yes', copl: 'Yes', caseStudy: 'Yes', photos: 'Yes' }, a || {}));

test('every form from the pack is defined, with the tracker\'s choices', () => {
  assert.deepStrictEqual(H.KINDS.sort(), ['admin', 'consent', 'endref', 'journey', 'phrs', 'practice', 'referral', 'reflection']);
  assert.strictEqual(H.PHRS.length, 15);
  assert.deepStrictEqual(H.PHRS.map(q => q.code), ['F3', 'F4a', 'F4b', 'F4c', 'G1b', 'B3', 'B5c', 'B5(B)', 'G1a', 'G1c', 'B2b', 'B0a', 'C1', 'C2a', 'F1a']);
  assert.deepStrictEqual(H.C.referredTo, ['SEWB', 'Financial counselling', 'ATAR', 'Family violence', 'AOD', 'Health', 'Legal', 'Other']);
  assert.deepStrictEqual(H.C.early, ['Yes, before a problem', 'Partly', 'No, already a problem', 'Not an issue contact']);
  assert.strictEqual(H.MUST_HAVES.length, 6);
  assert.strictEqual(H.FORMS.practice.perRenter, false);
});
test('renter IDs: WG-01, WG-02… never reusing a number', () => {
  assert.strictEqual(H.nextRenterId([]), 'WG-01');
  assert.strictEqual(H.nextRenterId([{ renterId: 'WG-01' }, { renterId: 'WG-07' }, { renterId: 'WG-03', _deleted: true }]), 'WG-08');
  assert.strictEqual(H.nextRenterId([{ renterId: 'WG-09' }]), 'WG-10');
});
test('validation: drafts can be partial; completing needs the required fields; values checked', () => {
  assert.deepStrictEqual(H.validate('consent', { date: '2026-12-01' }, 'draft'), []);
  assert.ok(H.validate('consent', { date: '2026-12-01' }, 'completed').some(e => /evaluation/.test(e)));
  assert.deepStrictEqual(H.validate('consent', { date: '2026-12-01', notes: 'Yes', survey: 'No', copl: 'Later', caseStudy: 'No', photos: 'No' }, 'completed'), []);
  assert.ok(H.validate('consent', { date: '2026-12-01', notes: 'Maybe' }, 'draft').some(e => /not one of the choices/.test(e)));
  assert.ok(H.validate('admin', { extract: 'Baseline', date: '2026-12-01', notices: -1 }, 'completed').some(e => /0 or more/.test(e)));
  assert.ok(H.validate('admin', { extract: 'Baseline', date: '2026-12-01', adults: 1.5 }, 'completed').some(e => /whole number/.test(e)));
  assert.ok(H.validate('reflection', { date: 'nope', how: 'Phone', who: 'Renter' }, 'completed').some(e => /valid date/.test(e)));
  assert.ok(H.validate('consent', { date: '2026-12-10', withdrawnDate: '2026-12-01' }, 'draft').some(e => /before the consent date/.test(e)));
});
test('tidy drops answers for fields that are no longer showing', () => {
  const t = H.tidy('reflection', { date: '2026-12-01', first: false, imp1: 'x', actions: ['Advice'], brokerage: 50 });
  assert.strictEqual(t.imp1, undefined); assert.strictEqual(t.brokerage, undefined); assert.deepStrictEqual(t.actions, ['Advice']);
});
test('consent as at a date: nothing before it is recorded; a change of mind switches everything off from that date', () => {
  const recs = [consent('r1', '2026-11-10', { survey: 'No', copl: 'Later' })];
  assert.strictEqual(H.consentAt(recs, 'r1', '2026-11-01').recorded, false);
  const c = H.consentAt(recs, 'r1', '2026-11-20'); assert.ok(c.recorded && c.notes && !c.survey && !c.copl);
  assert.strictEqual(H.evalConsentLabel(recs, 'r1', '2026-11-20'), 'Yes, part');
  const w = [consent('r2', '2026-11-10', { withdrawnDate: '2026-12-01' })];
  assert.ok(H.consentAt(w, 'r2', '2026-11-20').notes); assert.ok(H.consentAt(w, 'r2', '2026-12-02').withdrawn);
  assert.strictEqual(H.evalConsentLabel(w, 'r2', '2026-12-02'), 'No');
  assert.strictEqual(H.evalConsentLabel([consent('r3', '2026-11-10')], 'r3'), 'Yes, all');
  assert.strictEqual(H.evalConsentLabel([rec('consent', 'r4', { date: '2026-11-10', notes: 'Yes' }, { status: 'draft' })], 'r4'), 'Not yet', 'a draft is not consent');
});
test('must-haves come from the reflection records (and the consent record and survey)', () => {
  const recs = [rec('reflection', 'r1', { date: '2026-11-02', how: 'Phone', who: 'Renter', musts: ['m1', 'm2', 'm3', 'm4'] }), consent('r1', '2026-11-09'), rec('phrs', 'r1', { date: '2026-11-16', consultation: 'C1 (baseline)' })];
  const m = H.mustHaves(recs, 'r1'); assert.ok(m.every(x => x.done)); assert.strictEqual(m[4].date, '2026-11-09');
});
test('what\'s due: 6-week items from opt-in, journey plans 2 and 3 from the Pilot start', () => {
  const r = { id: 'r1', decision: 'Opted in', decisionDate: '2026-11-01' };
  const d = H.due(r, [], '2026-10-01', '2026-12-20');
  const s = Object.fromEntries(d.map(x => [x.label, x.state]));
  assert.strictEqual(s['Must-haves done'], 'overdue'); assert.strictEqual(s['Journey plan 2 (review)'], 'later');
  assert.strictEqual(d.find(x => x.label === 'Journey plan 2 (review)').from, '2027-04-01');
  assert.strictEqual(H.due({ id: 'x', decision: 'Declined' }, [], '2026-10-01', '2026-12-20').length, 0);
  const said = H.due(r, [consent('r1', '2026-11-05', { survey: 'No' })], '2026-10-01', '2026-12-20');
  assert.strictEqual(said.find(x => /early on/.test(x.label)).done, true, 'a "no" to the survey is not counted as missing');
});
test('practice reflections expected: fortnightly for 3 months, then monthly', () => {
  assert.strictEqual(H.practiceExpected('2026-10-01', '2026-10-01'), 1);
  assert.strictEqual(H.practiceExpected('2026-10-01', '2026-12-31'), 7);
  assert.strictEqual(H.practiceExpected('2026-10-01', '2027-03-01'), 9);
});
test('date ranges: week, month, quarter, financial year', () => {
  assert.deepStrictEqual([H.range('week', '2026-12-03').from, H.range('month', '2026-12-03').from, H.range('quarter', '2026-12-03').from, H.range('year', '2026-12-03').from], ['2026-11-30', '2026-12-01', '2026-10-01', '2026-07-01']);
  assert.strictEqual(H.range('year', '2027-03-01').from, '2026-07-01');
});
const R = [
  { id: 'a', renterId: 'WG-01', name: 'Citizen Jordan', site: 'Warrnambool', channel: 'DFFH letter', firstResponse: 'Interested', decision: 'Opted in', dateApproached: '2026-11-01', decisionDate: '2026-11-03', worker: 'Sam Worker' },
  { id: 'b', renterId: 'WG-02', name: 'Sample Alex', site: 'Portland', channel: 'COPL officer', firstResponse: 'Not interested', decision: 'Declined', reason: 'Too busy now', dateApproached: '2026-11-04', worker: 'Jon Benson' },
  { id: 'c', renterId: 'WG-03', name: 'Example Casey', site: 'Warrnambool', channel: 'Word of mouth', firstResponse: 'Interested', decision: 'Opted in', dateApproached: '2026-11-05', decisionDate: '2026-11-06', worker: 'Sam Worker' },
];
const REC = [
  consent('a', '2026-11-10', { copl: 'No' }),
  rec('reflection', 'a', { date: '2026-11-05', how: 'Home visit', who: 'Caseworker', issues: ['Repairs'], early: 'Yes, before a problem', actions: ['Advocacy with COPL'], next: 'Check the repair', outcome: 'Citizen Jordan said…' }),   // before consent
  rec('reflection', 'a', { date: '2026-11-20', how: 'Phone', who: 'Renter', issues: ['Rent or arrears'], early: 'Partly', actions: ['Referral', 'Brokerage'], brokerage: 120, next: 'Follow up' }),
  rec('reflection', 'c', { date: '2026-11-21', how: 'Phone', who: 'Renter', issues: ['None'], early: 'Not an issue contact' }),
  rec('referral', 'a', { date: '2026-11-20', to: 'Financial counselling', warm: 'Warm (introduced)', followed: 'Took up', brokerage: 80 }),
  rec('phrs', 'a', { date: '2026-11-25', consultation: 'C1 (baseline)', q1: 'Very comfortable', q8: 'Yes', q13: 'Don’t know', said: 'Happy enough' }),
  rec('phrs', 'c', { date: '2026-11-25', consultation: 'C1 (baseline)', q1: 'Comfortable' }),   // no consent → never used
  rec('admin', 'a', { date: '2026-11-30', extract: 'Baseline', arrears: 200 }),                  // COPL consent No → never used
  rec('practice', null, { date: '2026-11-15', p1: 'x' }),
  rec('reflection', 'a', { date: '2026-11-22', how: 'Phone', who: 'Renter' }, { status: 'draft' }),
];
test('figures: recruitment funnel, contacts, caught early, referrals, brokerage', () => {
  const m = H.metrics(R, REC, { from: '2026-11-01', to: '2026-11-30' }, '2026-12-03', '2026-10-01');
  assert.deepStrictEqual([m.recruitment.approached, m.recruitment.interested, m.recruitment.optedIn, m.recruitment.declined, m.recruitment.consented], [3, 2, 2, 1, 1]);
  assert.strictEqual(m.contacts.total, 3, 'operational figures include contacts before consent');
  assert.strictEqual(m.contacts.issueContacts, 2); assert.strictEqual(m.contacts.caughtEarly, 1); assert.strictEqual(m.contacts.caughtEarlyPct, 50);
  assert.strictEqual(m.referrals.total, 1); assert.strictEqual(m.referrals.tookUpPct, 100); assert.strictEqual(m.referrals.brokerage, 200);
  assert.strictEqual(m.enrolment.active, 2); assert.strictEqual(m.drafts, 1);
  assert.strictEqual(m.completion.consent.n, 1); assert.strictEqual(m.completion.consent.of, 2);
  assert.strictEqual(m.completion.practice.n, 1);
  assert.ok(m.survey.C1.hidden && m.survey.C1.questions.length === 0, 'fewer than 5 renters: survey results hidden');
});
test('figures: filtering by worker and by renter', () => {
  assert.strictEqual(H.metrics(R, REC, { worker: 'Jon Benson' }).recruitment.approached, 1);
  const one = H.metrics(R, REC, { renterId: 'c' });
  assert.strictEqual(one.contacts.total, 1); assert.strictEqual(one.completion.practice.n, 0);
});
test('survey summary for 5+ consented renters: share answering in the top two (DK/PNS left out)', () => {
  const rs = [], recs = [];
  for (let i = 1; i <= 5; i++) { rs.push({ id: 'p' + i, renterId: 'WG-1' + i, decision: 'Opted in' }); recs.push(consent('p' + i, '2026-11-01')); recs.push(rec('phrs', 'p' + i, { date: '2026-11-10', consultation: 'C1 (baseline)', q12: i <= 3 ? 'Agree' : i === 4 ? 'Disagree' : 'Prefer not to say' })); }
  const q12 = H.metrics(rs, recs).survey.C1.questions.find(q => q.n === 12);
  assert.deepStrictEqual([q12.answered, q12.positive, q12.pct], [4, 3, 75]);
});
test('tracker exports: renter IDs only, and only what consent allows', () => {
  const all = JSON.stringify(Object.keys(H.TABS).map(t => H.trackerTab(t, R, REC)));
  assert.ok(!/Citizen Jordan|Sample Alex|Example Casey/.test(all), 'no names anywhere');
  const rc = H.trackerTab('recruitment', R, REC);
  assert.deepStrictEqual(rc[0].slice(0, 3), ['Renter ID', 'Site', 'Approach channel']);
  assert.deepStrictEqual(rc.slice(1).map(r => [r[0], r[4], r[7], r[9]]), [['WG-01', 'Opted in', 'Yes, part', ''], ['WG-02', 'Declined', 'Not yet', 'Too busy now'], ['WG-03', 'Opted in', 'Not yet', '']]);
  const ct = H.trackerTab('contacts', R, REC);
  assert.strictEqual(ct.length, 2, 'only the contact after consent, and nothing for the renter without consent');
  assert.deepStrictEqual(ct[1], ['2026-11-20', 'WG-01', 'Renter', 'Partly', 'Phone', 'Rent or arrears', 'Referral; Brokerage', 'Follow up']);
  const ph = H.trackerTab('phrs', R, REC);
  assert.strictEqual(ph.length, 2); assert.deepStrictEqual(ph[0].slice(3, 6), ['F3', 'F4a', 'F4b']);
  assert.deepStrictEqual([ph[1][0], ph[1][3], ph[1][10], ph[1][15]], ['WG-01', 'Very comfortable', 'Yes', 'DK']);
  assert.strictEqual(H.trackerTab('admin', R, REC).length, 1, 'no COPL data without COPL consent');
  assert.strictEqual(H.trackerTab('referrals', R, REC)[1][2], 'Financial counselling');
});
test('CSV: Excel-friendly, formula-like cells made safe', () => {
  const t = H.toCSV([['a', '=SUM(1)', 'x"y']]);
  assert.strictEqual(t, '﻿"a","\'=SUM(1)","x""y"');
});
