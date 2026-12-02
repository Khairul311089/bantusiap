import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../lib/service.ts';
import {
  acceptConsent,
  requireConsent,
  consent,
  readParticipation,
  jobAgreement,
  participationAction,
  assertCanStart,
  authorizeParticipationMutation,
} from '../lib/participation.ts';
import { TERMS_VERSION, TERMS_TEXT } from '../lib/terms.ts';
import { fixture, agreedJob } from './participation-fixture.ts';
const yes = { accepted: true, adult: true, version: TERMS_VERSION };
const rejects = (fn: () => Promise<unknown>, status: number) =>
  assert.rejects(
    fn,
    (e: unknown) => e instanceof AppError && e.status === status,
  );

void test('Explicit, versioned adult consent is required and previous evidence is immutable', async () => {
  const { s, user } = await fixture(),
    u = await user('new');
  for (const action of ['job-create', 'offer', 'accept', 'verify-request'])
    await rejects(() => authorizeParticipationMutation(s, u, { action }), 403);
  for (const bad of [
    { ...yes, accepted: false },
    { ...yes, adult: false },
    { ...yes, version: 'old' },
  ])
    await rejects(() => acceptConsent(s, u, bad), 400);
  assert.equal(await consent(s, u), null);
  await acceptConsent(s, u, yes);
  const before = await s.one(
    'SELECT * FROM legal_consents WHERE user_id=?',
    u.id,
  );
  await acceptConsent(s, { ...u, name: 'Different name' }, yes);
  assert.deepEqual(
    await s.one('SELECT * FROM legal_consents WHERE user_id=?', u.id),
    before,
  );
  assert.equal(before!.document_text, TERMS_TEXT);
  await requireConsent(s, u);
});

void test('Both actual parties must assent to one immutable job document before work; admin cannot sign for them', async () => {
  const { s, user } = await fixture(),
    id = await agreedJob(s, user),
    owner = await user('owner'),
    worker = await user('worker');
  for (const uid of ['owner', 'worker', 'admin'])
    await acceptConsent(s, await user(uid), yes);
  const other = await user('other');
  await rejects(() => jobAgreement(s, other, id), 403);
  await rejects(() => assertCanStart(s, owner, id), 409);
  const a = await jobAgreement(s, owner, id),
    sign = {
      action: 'sign',
      ...yes,
      jobId: id,
      hash: a.document.document_hash,
    };
  await rejects(
    () =>
      participationAction(s, owner, {
        ...sign,
        accepted: false,
        name: owner.name,
      }),
    400,
  );
  await rejects(
    () =>
      participationAction(s, owner, {
        ...sign,
        hash: 'stale',
        name: owner.name,
      }),
    409,
  );
  await rejects(
    () => participationAction(s, owner, { ...sign, name: worker.name }),
    400,
  );
  await rejects(
    async () =>
      participationAction(s, await user('admin'), {
        ...sign,
        name: 'admin Test',
      }),
    409,
  );
  await participationAction(s, owner, { ...sign, name: owner.name });
  await participationAction(s, owner, { ...sign, name: owner.name });
  assert.equal((await jobAgreement(s, owner, id)).signatures.length, 1);
  await rejects(
    () =>
      authorizeParticipationMutation(s, owner, { action: 'start', jobId: id }),
    409,
  );
  await s
    .q('UPDATE users SET name=? WHERE id=?', 'Changed worker', worker.id)
    .run();
  assert.equal(
    (await jobAgreement(s, owner, id)).document.document_hash,
    a.document.document_hash,
  );
  const changedWorker = await user('worker');
  await participationAction(s, changedWorker, {
    ...sign,
    name: changedWorker.name,
  });
  await assertCanStart(s, owner, id);
  await s.mutate('start', { jobId: id }, changedWorker);
  await rejects(
    () => participationAction(s, owner, { ...sign, name: owner.name }),
    409,
  );
});

void test('Appointment requires consent, private contact and valid schedule; only admin can confirm then complete', async () => {
  const { s, user } = await fixture(),
    u = await user('new'),
    admin = await user('admin');
  const request = {
    action: 'appointment-request',
    when: Date.now() + 86400000,
    method: 'meet',
    note: 'Temui di balai gampong untuk pemeriksaan.',
  };
  await rejects(() => participationAction(s, u, request), 403);
  await acceptConsent(s, u, yes);
  await rejects(
    () => participationAction(s, { ...u, phone: null }, request),
    400,
  );
  await rejects(
    () => participationAction(s, u, { ...request, when: Date.now() }),
    400,
  );
  await participationAction(s, u, request);
  await rejects(() => participationAction(s, u, request), 409);
  const a = await s.one(
    'SELECT * FROM verification_appointments WHERE user_id=?',
    u.id,
  );
  const review = {
    action: 'appointment-review',
    id: a!.id,
    decision: 'confirmed',
    when: request.when,
    note: 'Pertemuan di balai gampong sesuai usulan.',
  };
  await rejects(() => participationAction(s, u, review), 403);
  await rejects(
    () => participationAction(s, admin, { ...review, decision: 'completed' }),
    409,
  );
  await rejects(
    () =>
      authorizeParticipationMutation(s, admin, {
        action: 'admin-user',
        decision: 'verified',
        userId: u.id,
      }),
    409,
  );
  await participationAction(s, admin, review);
  await participationAction(s, admin, { ...review, decision: 'completed' });
  assert.equal(
    (await user('new')).verification,
    'pending',
    'completion is not automatic identity approval',
  );
  await authorizeParticipationMutation(s, admin, {
    action: 'admin-user',
    decision: 'verified',
    userId: u.id,
  });
  await s.mutate(
    'admin-user',
    {
      userId: u.id,
      decision: 'verified',
      note: 'Dokumen asli dan identitas cocok saat pemeriksaan.',
    },
    admin,
  );
  assert.equal((await user('new')).verification, 'verified');
  assert.equal(
    (await s.all("SELECT * FROM admin_log WHERE action LIKE 'appointment-%'"))
      .length,
    2,
  );
  await rejects(() => participationAction(s, admin, review), 409);
  await rejects(
    async () =>
      participationAction(s, await user('other'), {
        action: 'appointment-cancel',
        id: a!.id,
      }),
    409,
  );
});

void test('An explicit passed review activates the latest applicant and completes the meeting atomically', async () => {
  const { s, user } = await fixture();
  const u = await user('new'),
    admin = await user('admin');
  await acceptConsent(s, u, yes);
  await participationAction(s, u, {
    action: 'appointment-request',
    when: Date.now() + 86400000,
    method: 'meet',
    note: 'Pertemuan pemeriksaan di balai gampong.',
  });
  const a = await s.one(
    'SELECT * FROM verification_appointments WHERE user_id=?',
    u.id,
  );
  const review = {
    action: 'appointment-review',
    id: a!.id,
    decision: 'verified',
    identityConfirmed: true,
    note: 'Identitas asli sesuai dan pemeriksaan dinyatakan lolos.',
  };
  await rejects(() => participationAction(s, u, review), 403);
  await rejects(() => participationAction(s, admin, review), 409);
  await participationAction(s, admin, {
    ...review,
    decision: 'confirmed',
    when: Date.now() + 86400000,
  });
  await rejects(
    () =>
      participationAction(s, admin, { ...review, identityConfirmed: false }),
    400,
  );
  assert.equal((await user('new')).verification, 'pending');
  await participationAction(s, admin, review);
  const active = await user('new');
  assert.equal(active.verification, 'verified');
  assert.equal(active.suspended, 0);
  assert.equal(
    (await s.one(
      'SELECT status FROM verification_appointments WHERE id=?',
      a!.id,
    ))!.status,
    'completed',
  );
  assert.equal(
    (
      await s.all(
        "SELECT * FROM admin_log WHERE action IN ('verified','appointment-completed-verified')",
      )
    ).length,
    2,
  );
  // The actual posting authorization now works without another admin action.
  await authorizeParticipationMutation(s, active, { action: 'job-create' });
  assert.doesNotThrow(() => s.verified(active));
  await rejects(() => participationAction(s, admin, review), 409);
  assert.equal(
    (
      await s.all(
        "SELECT * FROM admin_log WHERE action IN ('verified','appointment-completed-verified')",
      )
    ).length,
    2,
  );
});

void test('Passed review cannot lift suspension or approve an older appointment, but can finish a previously completed review', async () => {
  const { s, user } = await fixture();
  const u = await user('new'),
    admin = await user('admin');
  await s
    .q("UPDATE users SET verification='pending',suspended=1 WHERE id=?", u.id)
    .run();
  for (const [id, created] of [
    ['old', 100],
    ['latest', 200],
  ] as const)
    await s
      .q(
        "INSERT INTO verification_appointments(id,user_id,requested_at,method,note,status,created,updated) VALUES (?,?,?,'meet',?,'completed',?,?)",
        id,
        u.id,
        created,
        'Pemeriksaan sudah dilakukan.',
        created,
        created,
      )
      .run();
  const review = {
    action: 'appointment-review',
    id: 'latest',
    decision: 'verified',
    identityConfirmed: true,
    note: 'Identitas sudah diperiksa dan sesuai.',
  };
  await rejects(() => participationAction(s, admin, review), 409);
  assert.equal((await user('new')).suspended, 1);
  assert.equal((await user('new')).verification, 'pending');
  await s.q('UPDATE users SET suspended=0 WHERE id=?', u.id).run();
  await rejects(
    () => participationAction(s, admin, { ...review, id: 'old' }),
    409,
  );
  assert.equal((await user('new')).verification, 'pending');
  assert.equal((await s.all('SELECT * FROM admin_log')).length, 0);
  await participationAction(s, admin, review);
  assert.equal((await user('new')).verification, 'verified');
});

void test('Account activation rolls back if any appointment or audit write fails', async () => {
  const { s, db, user } = await fixture();
  const u = await user('new'),
    admin = await user('admin');
  await s.q("UPDATE users SET verification='pending' WHERE id=?", u.id).run();
  await s
    .q(
      "INSERT INTO verification_appointments(id,user_id,requested_at,method,note,status,created,updated) VALUES ('atomic',?,1,'meet',?,'confirmed',1,1)",
      u.id,
      'Pertemuan siap diperiksa.',
    )
    .run();
  db.db.exec(
    "CREATE TRIGGER fail_review_audit BEFORE INSERT ON admin_log BEGIN SELECT RAISE(ABORT, 'fixture failure'); END;",
  );
  await assert.rejects(() =>
    participationAction(s, admin, {
      action: 'appointment-review',
      id: 'atomic',
      decision: 'verified',
      identityConfirmed: true,
      note: 'Identitas telah diperiksa dan cocok.',
    }),
  );
  assert.equal((await user('new')).verification, 'pending');
  assert.equal(
    (await s.one(
      "SELECT status FROM verification_appointments WHERE id='atomic'",
    ))!.status,
    'confirmed',
  );
  assert.equal((await s.all('SELECT * FROM admin_log')).length, 0);
});

void test('Support is optional, only DANA/OVO, never automatically confirmed and private to its owner', async () => {
  const { s, user } = await fixture(),
    u = await user('new'),
    admin = await user('admin'),
    other = await user('other');
  const report = {
    action: 'support-report',
    wallet: 'DANA',
    amount: 5000,
    reference: 'TEST-ONLY-12345',
    accepted: true,
  };
  for (const bad of [
    { ...report, accepted: false },
    { ...report, amount: -1 },
    { ...report, wallet: 'GoPay' },
  ])
    await rejects(() => participationAction(s, u, bad), 400);
  await participationAction(s, u, report);
  await rejects(() => participationAction(s, u, report), 409);
  const a = await s.one('SELECT * FROM support_records WHERE user_id=?', u.id);
  assert.equal(a!.status, 'reported');
  assert.equal((await user('new')).verification, 'unverified');
  assert.equal(
    await consent(s, u),
    null,
    'support does not accept rules or change access',
  );
  const own = await readParticipation(
    s,
    u,
    new URL('https://test/api/participation'),
  );
  const foreign = await readParticipation(
    s,
    other,
    new URL('https://test/api/participation'),
  );
  assert.equal('support' in own && own.support.length, 1);
  assert.equal('support' in foreign && foreign.support.length, 0);
  await rejects(
    () =>
      readParticipation(
        s,
        other,
        new URL('https://test/api/participation?admin=1'),
      ),
    403,
  );
  const review = {
    action: 'support-review',
    id: a!.id,
    decision: 'confirmed',
    note: 'Referensi dan nominal cocok di dompet penerima.',
  };
  await rejects(() => participationAction(s, u, review), 403);
  await participationAction(s, admin, review);
  assert.equal(
    (await s.one('SELECT * FROM support_records WHERE id=?', a!.id))!
      .reviewed_by,
    admin.id,
  );
  await rejects(() => participationAction(s, admin, review), 409);
});

void test('Closed jobs with missing agreement evidence stay read-only, without inventing signatures', async () => {
  const { s, user } = await fixture();
  const id = await agreedJob(s, user);
  const owner = await user('owner');
  await acceptConsent(s, owner, yes);
  await s.q("UPDATE jobs SET status='completed' WHERE id=?", id).run();
  for (const viewer of [owner, await user('worker'), await user('admin')]) {
    const a = await jobAgreement(s, viewer, id);
    assert.equal(a.jobStatus, 'completed');
    assert.equal(a.documentSaved, false);
    assert.equal(a.canSign, false);
    assert.equal(a.signatures.length, 0);
    await rejects(
      () =>
        participationAction(s, viewer, {
          action: 'sign',
          ...yes,
          jobId: id,
          hash: a.document.document_hash,
          name: viewer.name,
        }),
      viewer.id === owner.id ? 409 : 403,
    );
  }
  assert.equal(
    (await s.all('SELECT * FROM job_agreements WHERE job_id=?', id)).length,
    0,
  );
  assert.equal(
    (await s.all('SELECT * FROM agreement_signatures WHERE job_id=?', id))
      .length,
    0,
  );
});
