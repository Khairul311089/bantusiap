import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './participation-fixture.ts';
import {
  submitSurvey,
  surveyAdmin,
  surveyCsv,
  surveyHash,
  surveySubmitted,
  csvCell,
} from '../lib/survey.ts';
import { SURVEY_VERSION } from '../lib/survey-options.ts';
const valid = {
  version: SURVEY_VERSION,
  accepted: true,
  background: 'student',
  goal: 'work',
  experience: 'browse',
  ease: '4',
  usefulness: '5',
  intent: 'yes',
  barrier: 'jobs',
  comment: 'Peluang kerja akhir pekan dekat kampus',
};
void test('Guests can submit without an account and concurrent retries do not add responses or overwrite them', async () => {
  const { s } = await fixture();
  const hash = surveyHash('browser-one');
  assert.equal(await surveySubmitted(s, hash), false);
  await Promise.all([
    submitSurvey(s, hash, valid),
    submitSurvey(s, hash, valid),
  ]);
  await submitSurvey(s, hash, { ...valid, comment: 'replacement' });
  assert.equal(await surveySubmitted(s, hash), true);
  const rows = await s.all('SELECT * FROM survey_responses');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].comment, valid.comment);
  assert.equal('user_id' in rows[0], false);
  assert.notEqual(hash, 'browser-one');
});
void test('Rejects missing consent, old versions, invalid ratings, oversized text, malformed choices and honeypot', async () => {
  const { s } = await fixture();
  for (const patch of [
    { accepted: false },
    { version: 'old' },
    { ease: '6' },
    { goal: 'constructor' },
    { background: null },
    { comment: 'x'.repeat(1001) },
    { website: 'spam.test' },
  ]) {
    await assert.rejects(
      () => submitSurvey(s, surveyHash('test'), { ...valid, ...patch }),
      { status: 400 },
    );
  }
  assert.equal((await s.all('SELECT id FROM survey_responses')).length, 0);
});
void test('Only admins can read/export; averages exclude unassessed answers and lists omit device hashes', async () => {
  const { s, user } = await fixture();
  await submitSurvey(s, surveyHash('one'), valid);
  await submitSurvey(s, surveyHash('two'), {
    ...valid,
    ease: '0',
    usefulness: '0',
    experience: 'not_yet',
  });
  const member = await user('owner');
  await assert.rejects(() => surveyAdmin(s, member), { status: 403 });
  await assert.rejects(() => surveyCsv(s, member), { status: 403 });
  const admin = await user('admin');
  const { summary, responses } = await surveyAdmin(s, admin);
  assert.equal(summary.total, 2);
  assert.equal(summary.ease, 4);
  assert.equal(summary.easeCount, 1);
  assert.equal(summary.usefulness, 5);
  assert.equal(summary.groups.background[0].count, 2);
  assert.equal('respondent_hash' in responses[0], false);
  assert.equal((await surveyAdmin(s, admin, 2)).responses.length, 0);
  const csv = await surveyCsv(s, admin);
  assert.match(csv, /Mahasiswa/);
  assert.ok(!csv.includes(surveyHash('one')));
});
void test('CSV escapes spreadsheet formulas, quotes, commas and newlines', () => {
  for (const text of [
    '=HYPERLINK("x")',
    '+SUM(1,2)',
    '-1+2',
    '@SUM(A1)',
    '  =1+1',
    '\t=1+1',
    '\n=1+1',
  ])
    assert.ok(csvCell(text).startsWith('"\''));
  assert.equal(
    csvCell('baik, "jelas"\nterima kasih'),
    '"baik, ""jelas""\nterima kasih"',
  );
});
