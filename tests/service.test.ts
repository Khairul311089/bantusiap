import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { readAvatar, writeAvatar, MAX_PHOTO_BYTES } from '../lib/avatar.ts';
import { normalizeContactPhone, whatsappLink } from '../lib/contact.ts';
import { recordProviderStatus } from '../lib/payment-status.ts';
import { accountSummary } from '../lib/history.ts';
import {
  Service,
  AppError,
  adminEmailAllowed,
  originCheck,
  type User,
} from '../lib/service.ts';

// A real SQLite engine checks business rules; production SQL also needs PostgreSQL verification.
class LocalDB {
  db = new DatabaseSync(':memory:');
  constructor() {
    this.db.exec(
      readFileSync(
        new URL('../drizzle/0000_boring_glorian.sql', import.meta.url),
        'utf8',
      ),
    );
    this.db.exec(
      readFileSync(
        new URL('../drizzle/0001_profile_photos.sql', import.meta.url),
        'utf8',
      ),
    );
  }
  prepare(sql: string) {
    const db = this.db;
    return {
      bind(...args: any[]) {
        const stmt = db.prepare(sql);
        return {
          async first() {
            return stmt.get(...args) || null;
          },
          async all() {
            return { results: stmt.all(...args) };
          },
          async run() {
            const r = stmt.run(...args);
            return { meta: { changes: Number(r.changes) } };
          },
        };
      },
    };
  }
  async batch(statements: any[]) {
    this.db.exec('BEGIN');
    try {
      const out = [];
      for (const s of statements) out.push(await s.run());
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}
async function fixture() {
  const db = new LocalDB();
  const s = new Service({
    DB: db as any,
    ADMIN_EMAIL: 'owner@example.test',
    PAYMENT_TEST_MODE: 'true',
  });
  for (const [id, role, verification] of [
    ['owner', 'member', 'verified'],
    ['worker', 'member', 'verified'],
    ['other', 'member', 'verified'],
    ['new', 'member', 'unverified'],
    ['admin', 'admin', 'verified'],
  ])
    await s
      .q(
        'INSERT INTO users(id,name,area,role,verification,created) VALUES (?,?,?,?,?,?)',
        id,
        id,
        'Banda Aceh',
        role,
        verification,
        Date.now(),
      )
      .run();
  const user = async (id: string) =>
    (await s.one('SELECT * FROM users WHERE id=?', id)) as User;
  return { s, db, user };
}
const job = {
  title: 'Potong rumput halaman',
  description: 'Potong dan kumpulkan rumput. Bawa alat sendiri.',
  category: 'Berkebun',
  area: 'Lampineung',
  address: 'Alamat sangat pribadi 123',
  lat: 5.57,
  lng: 95.34,
  schedule: new Date(Date.now() + 86400000).toISOString(),
  budget: 100000,
};
async function historyJob(s: Service, overrides: Record<string, any> = {}) {
  const row = {
    id: crypto.randomUUID(),
    owner: 'owner',
    worker: 'worker',
    status: 'completed',
    payment: 'unpaid',
    created: 1000,
    ...overrides,
  };
  await s
    .q(
      'INSERT INTO jobs(id,owner,worker,title,description,category,area,address,schedule,budget,price,status,payment,transition,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      row.id,
      row.owner,
      row.worker,
      job.title,
      job.description,
      job.category,
      job.area,
      job.address,
      job.schedule,
      job.budget,
      90000,
      row.status,
      row.payment,
      'test',
      row.created,
    )
    .run();
  return row.id as string;
}

void test('History reaches beyond 200 records with stable cursors and never exposes another account history', async () => {
  const { s, user } = await fixture();
  for (let i = 0; i < 205; i++)
    await historyJob(s, { id: 'history-' + String(i).padStart(3, '0') });
  await historyJob(s, { id: 'private-other', owner: 'other', worker: 'new' });
  const owner = await user('owner');
  const found: string[] = [];
  let cursor = '';
  do {
    const result = await s.get(
      new URL(
        'https://app.test/?' +
          new URLSearchParams({ view: 'activities', cursor }),
      ),
      owner,
    );
    assert.ok(result.items.length <= 20);
    for (const item of result.items) {
      assert.equal('address' in item, false);
      assert.equal('lat' in item, false);
      assert.equal(item.my_role, 'owner');
      found.push(item.id);
    }
    cursor = result.nextCursor;
  } while (cursor);
  assert.equal(found.length, 205);
  assert.equal(new Set(found).size, 205);
  assert.equal(found.includes('private-other'), false);
  assert.equal((await accountSummary(s, owner.id)).requestedCompleted, 205);
  await reject(
    () => s.get(new URL('https://app.test/?view=activities'), null),
    401,
  );
  await reject(
    () => s.get(new URL('https://app.test/?view=activities&cursor=bad'), owner),
    400,
  );
  await reject(
    () => s.get(new URL('https://app.test/?view=activities&role=admin'), owner),
    400,
  );
  await reject(
    () =>
      s.get(new URL('https://app.test/?view=activities&state=unknown'), owner),
    400,
  );
});

void test('Summary counts real participation and history separates unpaid completion from bids not won', async () => {
  const { s, user } = await fixture();
  await historyJob(s, { id: 'owned', payment: 'received' });
  await historyJob(s, { id: 'helped', owner: 'other', worker: 'owner' });
  const bid = await historyJob(s, {
    id: 'not-won',
    owner: 'other',
    worker: 'worker',
  });
  await historyJob(s, { id: 'active', status: 'working' });
  await historyJob(s, { id: 'cancelled', status: 'cancelled' });
  await s
    .q(
      'INSERT INTO offers(id,job_id,worker,price,message,created) VALUES (?,?,?,?,?,?)',
      'bid',
      bid,
      'owner',
      90000,
      'Penawaran saja',
      1001,
    )
    .run();
  const owner = await user('owner');
  assert.deepEqual(await accountSummary(s, owner.id), {
    requestedCompleted: 1,
    helpedCompleted: 1,
    completed: 2,
    active: 1,
    awaitingPayment: 1,
    reviewCount: 0,
    rating: null,
  });
  const offers = await s.get(
    new URL('https://app.test/?view=activities&role=offers'),
    owner,
  );
  assert.equal(offers.items.length, 1);
  assert.equal(offers.items[0].id, bid);
  assert.equal(offers.items[0].payment, null);
  const completed = await s.get(
    new URL('https://app.test/?view=activities&role=owner&state=completed'),
    owner,
  );
  assert.deepEqual(
    completed.items.map((j: any) => j.id),
    ['owned'],
  );
  const helping = await s.get(
    new URL('https://app.test/?view=activities&role=worker'),
    owner,
  );
  assert.deepEqual(
    helping.items.map((j: any) => j.id),
    ['helped'],
  );
  assert.equal(helping.items[0].payment, 'unpaid');
});

void test('Reputation uses completed-job reviews and excludes private fields and suspended profiles', async () => {
  const { s, user } = await fixture();
  const completed = await historyJob(s);
  const active = await historyJob(s, { status: 'working' });
  await s
    .q(
      'INSERT INTO reviews(id,job_id,author,target,rating,body,created) VALUES (?,?,?,?,?,?,?)',
      'valid',
      completed,
      'owner',
      'worker',
      4,
      'Good; private contact must not be republished',
      100,
    )
    .run();
  await s
    .q(
      'INSERT INTO reviews(id,job_id,author,target,rating,body,created) VALUES (?,?,?,?,?,?,?)',
      'invalid',
      active,
      'owner',
      'worker',
      1,
      'Invalid legacy review',
      101,
    )
    .run();
  const viewer = await user('other');
  const result = await s.get(
    new URL('https://app.test/?view=reputation&id=worker'),
    viewer,
  );
  assert.equal(result.summary.helpedCompleted, 1);
  assert.equal(result.summary.rating, 4);
  assert.equal(result.summary.reviewCount, 1);
  assert.deepEqual(Object.keys(result.profile).sort(), [
    'area',
    'avatar_version',
    'id',
    'name',
    'skills',
    'verification',
  ]);
  for (const secret of [
    'awaitingPayment',
    'phone',
    'latitude',
    'job_id',
    'private contact',
  ])
    assert.equal(JSON.stringify(result).includes(secret), false);
  await reject(
    () => s.get(new URL('https://app.test/?view=reputation&id=worker'), null),
    401,
  );
  await s.q("UPDATE users SET suspended=1 WHERE id='worker'").run();
  await reject(
    () => s.get(new URL('https://app.test/?view=reputation&id=worker'), viewer),
    404,
  );
});

void test('Repeating prepares an owner-only draft without creating jobs or copying private scheduling fields', async () => {
  const { s, user } = await fixture();
  const id = await historyJob(s);
  const url = new URL('https://app.test/?view=repeat-draft&id=' + id);
  const result = await s.get(url, await user('owner'));
  assert.equal(result.draft.title, job.title);
  assert.equal(result.draft.budget, 90000);
  assert.deepEqual(Object.keys(result.draft).sort(), [
    'area',
    'budget',
    'category',
    'description',
    'title',
  ]);
  assert.equal((await s.one('SELECT count(*) total FROM jobs'))!.total, 1);
  for (const viewer of ['worker', 'other', 'admin']) {
    const account = await user(viewer);
    await reject(() => s.get(url, account), 403);
  }
  await reject(() => s.get(url, null), 401);
  await s.q("UPDATE jobs SET status='working' WHERE id=?", id).run();
  const owner = await user('owner');
  await reject(() => s.get(url, owner), 403);
});

void test('Experience sharing is optional, party-only and never includes job details or claims of payment', async () => {
  const { s, user } = await fixture();
  const id = await historyJob(s);
  const url = new URL('https://app.test/?view=experience&id=' + id);
  for (const viewer of ['owner', 'worker']) {
    const result = await s.get(url, await user(viewer));
    assert.ok(result.text.includes('BantuSiap'));
    for (const privateValue of [
      id,
      job.title,
      job.address,
      job.area,
      '90000',
      'dibayar',
    ])
      assert.equal(result.text.includes(privateValue), false);
    assert.deepEqual(Object.keys(result), ['text']);
  }
  await reject(() => s.get(url, null), 401);
  const other = await user('other');
  await reject(() => s.get(url, other), 403);
  await s.q("UPDATE jobs SET status='working' WHERE id=?", id).run();
  const owner = await user('owner');
  await reject(() => s.get(url, owner), 403);
});
const reject = (fn: () => Promise<any>, status: number) =>
  assert.rejects(fn, (e: any) => e instanceof AppError && e.status === status);

const photoOrigin = 'https://app.test';
const photoAuth = (req: Request, service: Service) => service.user(req);
const photoRequest = (
  method: string,
  cookie: string,
  body?: Buffer,
  extra: Record<string, string> = {},
) =>
  new Request(photoOrigin + '/api/avatar?user=worker', {
    method,
    headers: {
      origin: photoOrigin,
      cookie,
      'content-type': 'image/png',
      ...extra,
    },
    body: body ? new Uint8Array(body).buffer : undefined,
  });
async function photoSample(color = '#1c6845') {
  return sharp({
    create: { width: 80, height: 120, channels: 3, background: color },
  })
    .withMetadata({ exif: { IFD0: { Artist: 'private test metadata' } } })
    .png()
    .toBuffer();
}

void test('Profile photos persist as normalized images, replace atomically, and delete without changing identity', async () => {
  const { s, user } = await fixture();
  const session = (await s.newSession('owner', new Request(photoOrigin))).split(
    ';',
  )[0];
  const saved = await writeAvatar(
    photoRequest('POST', session, await photoSample()),
    s,
    photoAuth,
  );
  assert.equal(saved.status, 200);
  const firstVersion = (await saved.json()).avatar_version;
  assert.equal(
    await s.one('SELECT revision FROM user_avatars WHERE user_id=?', 'worker'),
    null,
    'request cannot select another account',
  );
  const profile = await s.get(new URL(photoOrigin), await user('owner'));
  assert.equal(profile.user.avatar_version, firstVersion);
  assert.equal(profile.user.verification, 'verified');
  assert.equal('image_data' in profile.user, false);
  const imageUrl = photoOrigin + '/api/avatar?user=owner';
  const publicPhoto = await readAvatar(new Request(imageUrl), s);
  assert.equal(publicPhoto.status, 200);
  assert.equal(publicPhoto.headers.get('content-type'), 'image/jpeg');
  assert.match(publicPhoto.headers.get('cache-control')!, /private.*no-cache/);
  const bytes = Buffer.from(await publicPhoto.arrayBuffer());
  const metadata = await sharp(bytes).metadata();
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 512);
  assert.equal(metadata.exif, undefined);
  assert.equal(metadata.icc, undefined);
  assert.ok(bytes.length < 256 * 1024);
  const cached = await readAvatar(
    new Request(imageUrl, {
      headers: { 'if-none-match': publicPhoto.headers.get('etag')! },
    }),
    s,
  );
  assert.equal(cached.status, 304);
  const replacement = await writeAvatar(
    photoRequest('POST', session, await photoSample('#4466bb')),
    s,
    photoAuth,
  );
  assert.equal(replacement.status, 200);
  assert.notEqual((await replacement.json()).avatar_version, firstVersion);
  assert.equal(
    (await s.one('SELECT count(*) count FROM user_avatars'))!.count,
    1,
  );
  assert.equal(
    (
      await readAvatar(
        new Request(imageUrl, {
          headers: { 'if-none-match': publicPhoto.headers.get('etag')! },
        }),
        s,
      )
    ).status,
    200,
  );
  assert.equal(
    (await writeAvatar(photoRequest('DELETE', session), s, photoAuth)).status,
    200,
  );
  assert.equal((await readAvatar(new Request(imageUrl), s)).status, 404);
  assert.equal(
    (await s.get(new URL(photoOrigin), await user('owner'))).user
      .avatar_version,
    null,
  );
  assert.equal((await user('owner')).verification, 'verified');
});

void test('Photo writes require an active session, same origin, and cannot affect another user', async () => {
  const { s } = await fixture();
  const sample = await photoSample();
  assert.equal(
    (await writeAvatar(photoRequest('POST', '', sample), s, photoAuth)).status,
    401,
  );
  const session = (await s.newSession('new', new Request(photoOrigin))).split(
    ';',
  )[0];
  assert.equal(
    (
      await writeAvatar(
        photoRequest('POST', session, sample, {
          origin: 'https://elsewhere.test',
        }),
        s,
        photoAuth,
      )
    ).status,
    403,
  );
  assert.equal(
    (await writeAvatar(photoRequest('POST', session, sample), s, photoAuth))
      .status,
    200,
    'an unverified account can add a photo',
  );
  assert.equal(
    (await s.one('SELECT verification FROM users WHERE id=?', 'new'))!
      .verification,
    'unverified',
  );
  const otherSession = (
    await s.newSession('owner', new Request(photoOrigin))
  ).split(';')[0];
  await writeAvatar(photoRequest('DELETE', otherSession), s, photoAuth);
  assert.ok(
    await s.one('SELECT revision FROM user_avatars WHERE user_id=?', 'new'),
  );
  await s.q('UPDATE users SET suspended=1 WHERE id=?', 'new').run();
  assert.equal(
    (await readAvatar(new Request(photoOrigin + '/api/avatar?user=new'), s))
      .status,
    404,
  );
  assert.equal(
    (await writeAvatar(photoRequest('POST', session, sample), s, photoAuth))
      .status,
    401,
  );
});

void test('Invalid and oversized uploads preserve the previously saved photo and writes are rate limited', async () => {
  const { s } = await fixture();
  const session = (await s.newSession('owner', new Request(photoOrigin))).split(
    ';',
  )[0];
  await writeAvatar(
    photoRequest('POST', session, await photoSample()),
    s,
    photoAuth,
  );
  const before = await s.one(
    'SELECT * FROM user_avatars WHERE user_id=?',
    'owner',
  );
  for (const [buffer, type, expected] of [
    [
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      ),
      'image/png',
      400,
    ],
    [Buffer.from('not an image'), 'image/jpeg', 400],
    [Buffer.from('GIF89a'), 'image/gif', 415],
    [Buffer.alloc(0), 'image/png', 400],
    [Buffer.alloc(MAX_PHOTO_BYTES + 1), 'image/png', 413],
  ] as const) {
    assert.equal(
      (
        await writeAvatar(
          photoRequest('POST', session, buffer, { 'content-type': type }),
          s,
          photoAuth,
        )
      ).status,
      expected,
    );
  }
  assert.deepEqual(
    await s.one('SELECT * FROM user_avatars WHERE user_id=?', 'owner'),
    before,
  );
  await s.q('UPDATE rates SET count=12 WHERE key=?', 'photo:owner').run();
  assert.equal(
    (
      await writeAvatar(
        photoRequest('POST', session, await photoSample()),
        s,
        photoAuth,
      )
    ).status,
    429,
  );
});

void test('Profile photo references appear in nearby workers, offers, job details, and the admin view without embedding image data', async () => {
  const { s, user } = await fixture();
  const session = (
    await s.newSession('worker', new Request(photoOrigin))
  ).split(';')[0];
  const saved = await writeAvatar(
    photoRequest('POST', session, await photoSample()),
    s,
    photoAuth,
  );
  const version = (await saved.json()).avatar_version;
  await s.mutate(
    'presence',
    { availability: 'available', lat: 5.57, lng: 95.34, serviceRadius: 10 },
    await user('worker'),
  );
  const nearby = await s.nearbyWorkers(
    await user('owner'),
    new URL(photoOrigin + '/?lat=5.57&lng=95.34'),
  );
  assert.equal((nearby[0] as Record<string, unknown>).avatar_version, version);
  assert.equal('image_data' in nearby[0], false);
  const created = await s.mutate('job-create', job, await user('owner'));
  await s.mutate(
    'offer',
    {
      jobId: created!.id,
      price: 100000,
      message: 'Siap bekerja dengan alat sendiri.',
    },
    await user('worker'),
  );
  const detail = await s.detail(created!.id, await user('owner'));
  assert.equal(detail.offers[0].avatar_version, version);
  assert.equal(JSON.stringify(detail).includes('image_data'), false);
  await s.mutate(
    'accept',
    { offerId: detail.offers[0].id, price: 100000 },
    await user('owner'),
  );
  assert.equal(
    (await s.detail(created!.id, await user('owner'))).job
      .worker_avatar_version,
    version,
  );
  const admin = await s.get(
    new URL(photoOrigin + '/?view=admin'),
    await user('admin'),
  );
  assert.equal(
    admin.users.find((u: User) => u.id === 'worker').avatar_version,
    version,
  );
});

void test('Contact phone formats are normalized and WhatsApp links cannot inject URLs or message parameters', () => {
  for (const input of [
    '0812 3456 7890',
    '+62 (812) 3456-7890',
    '6281234567890',
  ])
    assert.equal(normalizeContactPhone(input), '+6281234567890');
  assert.equal(normalizeContactPhone('+44 7700 900123'), '+447700900123');
  for (const input of [
    '',
    '12345',
    'abc081234567890',
    '+62081234567890',
    '+62+81234567890',
    'https://wa.me/6281234567890',
    '081234567890?text=evil',
    null,
    {},
    81234567890,
  ])
    assert.equal(normalizeContactPhone(input), null);
  const message = 'Halo, cek A&B? #sesi latihan';
  const link = new URL(whatsappLink('081234567890', message)!);
  assert.equal(link.origin, 'https://wa.me');
  assert.equal(link.pathname, '/6281234567890');
  assert.equal(link.searchParams.get('text'), message);
  assert.equal([...link.searchParams].length, 1);
  assert.equal(whatsappLink('javascript:alert(1)', 'halo'), null);
});
void test('Profile contact persists, preserves omitted phone, allows removal, and rejects invalid or duplicate numbers atomically', async () => {
  const { s, user } = await fixture();
  const profile = {
    name: 'Nama peserta',
    area: 'Banda Aceh',
    bio: '',
    skills: '',
  };
  await s.mutate(
    'profile',
    { ...profile, phone: '0812 3456 7890', role: 'admin' },
    await user('owner'),
  );
  assert.equal((await user('owner')).phone, '+6281234567890');
  assert.equal((await user('owner')).role, 'member');
  await s.mutate(
    'profile',
    { ...profile, bio: 'Bisa merawat halaman' },
    await user('owner'),
  );
  const saved = (
    await s.get(new URL('https://example.test'), await user('owner'))
  ).user;
  assert.equal(saved.phone, '+6281234567890');
  assert.equal(saved.bio, 'Bisa merawat halaman');
  await reject(
    () =>
      s.mutate(
        'profile',
        { ...profile, name: 'Jangan simpan', phone: 'bukan nomor' },
        saved,
      ),
    400,
  );
  assert.equal((await user('owner')).name, profile.name);
  const other = await user('other');
  await reject(
    () => s.mutate('profile', { ...profile, phone: '+6281234567890' }, other),
    409,
  );
  assert.equal((await user('other')).phone, null);
  assert.equal((await user('other')).name, other.name);
  await s.mutate('profile', { ...profile, phone: '' }, await user('owner'));
  assert.equal((await user('owner')).phone, null);
});
void test('New verification requests require a contact and do not treat the phone as verified identity', async () => {
  const { s, user } = await fixture();
  const member = await user('new');
  const request = { note: 'Tersedia besok pagi untuk diperiksa' };
  await reject(() => s.mutate('verify-request', request, member), 400);
  await s.mutate(
    'profile',
    { ...member, phone: '081234567890', verification: 'verified' },
    member,
  );
  const saved = await user('new');
  assert.equal(saved.verification, 'unverified');
  await s.mutate('verify-request', request, saved);
  assert.equal((await user('new')).verification, 'pending');
  const adminView = await s.get(
    new URL('https://example.test/?view=admin'),
    await user('admin'),
  );
  assert.equal(
    adminView.users.find((u: User) => u.id === 'new').phone,
    '+6281234567890',
  );
});
void test('Contact privacy: only matched parties see phone; public, nearby, other bidders and cancelled jobs cannot', async () => {
  const { s, user } = await fixture();
  for (const [id, phone] of [
    ['owner', '081234567890'],
    ['worker', '081234567891'],
  ]) {
    const member = await user(id);
    await s.mutate('profile', { ...member, phone }, member);
  }
  const owner = await user('owner'),
    worker = await user('worker'),
    other = await user('other'),
    admin = await user('admin');
  const jid = (await s.mutate('job-create', job, owner))!.id;
  for (const viewer of [null, owner, worker, other, admin]) {
    const before = await s.detail(jid, viewer);
    assert.equal(before.contact, null);
    assert.equal(JSON.stringify(before).includes('62812345678'), false);
  }
  await s.mutate(
    'presence',
    { availability: 'available', lat: 5.57, lng: 95.34 },
    worker,
  );
  const nearby = await s.nearbyWorkers(
    owner,
    new URL('https://example.test/?lat=5.57&lng=95.34'),
  );
  assert.equal(nearby.length, 1);
  assert.equal(JSON.stringify(nearby).includes('62812345678'), false);
  assert.equal(
    JSON.stringify(
      await s.listing(null, new URL('https://example.test')),
    ).includes('62812345678'),
    false,
  );
  for (const bidder of [worker, other])
    await s.mutate(
      'offer',
      { jobId: jid, price: 100000, message: 'Siap bantu sesi latihan ini' },
      bidder,
    );
  const offer = (await s.one(
    'SELECT * FROM offers WHERE job_id=? AND worker=?',
    jid,
    worker.id,
  ))!;
  await s.mutate('accept', { offerId: offer.id, price: offer.price }, owner);
  assert.equal((await s.detail(jid, owner)).contact.phone, worker.phone);
  assert.equal((await s.detail(jid, worker)).contact.phone, owner.phone);
  const losingBidder = await s.detail(jid, other);
  assert.equal(losingBidder.contact, null);
  assert.equal(JSON.stringify(losingBidder).includes('62812345678'), false);
  assert.equal((await s.detail(jid, admin)).contact, null);
  await reject(() => s.detail(jid, null), 403);
  await s.mutate(
    'admin-user',
    {
      userId: worker.id,
      decision: 'suspend',
      note: 'Pemeriksaan akun mentor tambahan',
    },
    admin,
  );
  assert.equal((await s.detail(jid, owner)).contact, null);
  assert.equal((await s.detail(jid, await user('worker'))).contact, null);
  await s.mutate(
    'admin-user',
    {
      userId: worker.id,
      decision: 'restore',
      note: 'Pemeriksaan sudah diselesaikan',
    },
    admin,
  );
  await s.mutate(
    'admin-cancel',
    { jobId: jid, note: 'Kedua pihak sepakat membatalkan' },
    admin,
  );
  assert.equal((await s.detail(jid, owner)).contact, null);
  assert.equal((await s.detail(jid, worker)).contact, null);
});
void test('Founder/admin email allowlist accepts multiple configured emails', () => {
  assert.equal(
    adminEmailAllowed(
      {
        ADMIN_EMAIL: 'owner@example.test',
        ADMIN_EMAILS: ' cofounder@example.test; another@example.test ',
      },
      'COFOUNDER@example.test',
    ),
    true,
  );
  assert.equal(
    adminEmailAllowed(
      {
        ADMIN_EMAIL: 'owner@example.test',
        ADMIN_EMAILS: 'cofounder@example.test',
      },
      'member@example.test',
    ),
    false,
  );
});
void test('Opt-in presence returns nearby verified helpers without exposing coordinates', async () => {
  const { s, user } = await fixture();
  const owner = await user('owner');
  const worker = await user('worker');
  const other = await user('other');
  await s.mutate(
    'presence',
    { availability: 'available', lat: 5.57, lng: 95.34, serviceRadius: 10 },
    worker,
  );
  await s.mutate(
    'presence',
    { availability: 'available', lat: 5.6, lng: 95.34, serviceRadius: 10 },
    other,
  );
  const nearby = await s.nearbyWorkers(
    owner,
    new URL('https://bantusiap.test/?lat=5.57&lng=95.34&workerRadius=10'),
  );
  assert.equal(nearby.length, 2);
  assert.equal((nearby[0] as any).availability, 'available');
  assert.equal('latitude' in nearby[0], false);
  assert.equal('longitude' in nearby[0], false);
  await s.mutate('presence', { availability: 'offline' }, worker);
  const afterOffline = await s.nearbyWorkers(
    owner,
    new URL('https://bantusiap.test/?lat=5.57&lng=95.34&workerRadius=10'),
  );
  assert.equal(afterOffline.length, 1);
});
async function completedJob(s: Service, owner: User, worker: User) {
  const jid = (await s.mutate('job-create', job, owner))!.id;
  await s.mutate(
    'offer',
    {
      jobId: jid,
      price: 100000,
      message: 'Saya siap mengerjakan sesuai rincian.',
    },
    worker,
  );
  const offer = await s.one('SELECT * FROM offers WHERE job_id=?', jid);
  await s.mutate('accept', { offerId: offer!.id, price: offer!.price }, owner);
  await s.mutate('start', { jobId: jid }, worker);
  await s.mutate('finish', { jobId: jid }, worker);
  await s.mutate('complete', { jobId: jid }, owner);
  return jid;
}
void test('End-to-end: verified posting, offer, acceptance, messages, completion, two-sided payment and reviews', async () => {
  const { s, user } = await fixture(),
    o = await user('owner'),
    w = await user('worker'),
    x = await user('other');
  const created = await s.mutate('job-create', job, o);
  const jid = created!.id;
  await s.mutate(
    'offer',
    {
      jobId: jid,
      price: 110000,
      message: 'Saya bisa membantu besok, bawa alat.',
    },
    w,
  );
  const offer = await s.one('SELECT * FROM offers WHERE job_id=?', jid);
  await reject(
    () =>
      s.mutate('accept', { offerId: offer!.id, price: offer!.price - 1000 }, o),
    409,
  );
  await reject(
    () => s.mutate('accept', { offerId: offer!.id, price: offer!.price }, x),
    409,
  );
  await s.mutate('accept', { offerId: offer!.id, price: offer!.price }, o);
  await reject(
    () =>
      s.mutate(
        'offer',
        { jobId: jid, price: 90000, message: 'Tawaran baru setelah dipilih' },
        w,
      ),
    409,
  );
  await reject(() => s.mutate('complete', { jobId: jid }, o), 409);
  await s.mutate(
    'message',
    { offerId: offer!.id, body: 'Sampai jumpa besok.' },
    w,
  );
  await reject(() => s.thread(offer!.id, x), 403);
  await s.mutate('start', { jobId: jid }, w);
  await reject(() => s.mutate('finish', { jobId: jid }, o), 409);
  await s.mutate('finish', { jobId: jid }, w);
  await s.mutate(
    'rework',
    { jobId: jid, note: 'Mohon kumpulkan rumput di sudut.' },
    o,
  );
  await s.mutate('finish', { jobId: jid }, w);
  await s.mutate('complete', { jobId: jid }, o);
  await reject(() => s.mutate('received', { jobId: jid }, w), 409);
  await s.mutate('paid', { jobId: jid }, o);
  const directPayment = await s.one(
    'SELECT provider,mode,status,amount,platform_fee,total FROM payments WHERE job_id=?',
    jid,
  );
  assert.equal(directPayment!.provider, 'cash');
  assert.equal(directPayment!.mode, 'offline');
  assert.equal(directPayment!.status, 'paid');
  assert.equal(directPayment!.platform_fee, 0);
  assert.equal(directPayment!.total, 110000);
  await reject(() => s.mutate('received', { jobId: jid }, o), 409);
  await s.mutate('received', { jobId: jid }, w);
  await s.mutate(
    'review',
    { jobId: jid, rating: 5, body: 'Sesi latihan rapi.' },
    o,
  );
  await reject(
    () =>
      s.mutate('review', { jobId: jid, rating: 4, body: 'Ulasan kedua' }, o),
    409,
  );
  const j = await s.one('SELECT * FROM jobs WHERE id=?', jid);
  assert.equal(j!.price, 110000);
  assert.equal(j!.status, 'completed');
  assert.equal(j!.payment, 'received');
  assert.equal(
    (await s.all('SELECT * FROM events WHERE job_id=?', jid)).length,
    9,
  );
});
void test('Manual transfer payment records the method and settles after worker confirmation', async () => {
  const { s, user } = await fixture();
  const owner = await user('owner');
  const worker = await user('worker');
  const jid = await completedJob(s, owner, worker);
  const result = await s.mutate(
    'paid',
    { jobId: jid, method: 'transfer' },
    owner,
  );
  assert.equal(result!.payment.provider, 'transfer');
  assert.equal(result!.payment.mode, 'offline');
  assert.equal(result!.payment.status, 'paid');
  await s.mutate('received', { jobId: jid }, worker);
  const payment = await s.one(
    'SELECT provider,mode,status,platform_fee,total FROM payments WHERE job_id=?',
    jid,
  );
  assert.equal(payment!.provider, 'transfer');
  assert.equal(payment!.mode, 'offline');
  assert.equal(payment!.status, 'settled');
  assert.equal(payment!.platform_fee, 0);
  assert.equal(payment!.total, 100000);
});
void test('Sandbox payment keeps worker price intact, records the platform fee, and requires both parties', async () => {
  const { s, user } = await fixture(),
    owner = await user('owner'),
    worker = await user('worker'),
    other = await user('other'),
    admin = await user('admin');
  const jid = (await s.mutate('job-create', job, owner))!.id;
  await s.mutate(
    'offer',
    {
      jobId: jid,
      price: 100000,
      message: 'Saya siap mengerjakan sesuai rincian.',
    },
    worker,
  );
  const offer = await s.one('SELECT * FROM offers WHERE job_id=?', jid);
  await s.mutate('accept', { offerId: offer!.id, price: offer!.price }, owner);
  await s.mutate('start', { jobId: jid }, worker);
  await s.mutate('finish', { jobId: jid }, worker);
  await s.mutate('complete', { jobId: jid }, owner);

  await reject(() => s.mutate('payment-create', { jobId: jid }, other), 409);
  const created = await s.mutate('payment-create', { jobId: jid }, owner);
  assert.equal(created!.payment.amount, 100000);
  assert.equal(created!.payment.platform_fee, 5000);
  assert.equal(created!.payment.total, 105000);
  assert.equal(created!.payment.status, 'pending');
  assert.match(created!.payment.reference, /^BD-SBX-/);
  const duplicate = await s.mutate('payment-create', { jobId: jid }, owner);
  assert.equal(duplicate!.payment.id, created!.payment.id);
  await reject(() => s.mutate('paid', { jobId: jid }, owner), 409);
  await reject(() => s.mutate('payment-simulate', { jobId: jid }, worker), 409);

  await s.mutate('payment-simulate', { jobId: jid }, owner);
  assert.equal(
    (await s.one('SELECT payment FROM jobs WHERE id=?', jid))!.payment,
    'declared',
  );
  assert.equal(
    (await s.one('SELECT status FROM payments WHERE job_id=?', jid))!.status,
    'paid',
  );
  await reject(() => s.mutate('payment-simulate', { jobId: jid }, owner), 409);
  await reject(() => s.mutate('received', { jobId: jid }, owner), 409);
  await s.mutate('received', { jobId: jid }, worker);
  const payment = await s.one('SELECT * FROM payments WHERE job_id=?', jid);
  assert.equal(payment!.status, 'settled');
  assert.ok(payment!.paid_at);
  assert.ok(payment!.settled_at);
  const detail = await s.detail(jid, owner);
  assert.equal(detail.payment.reference, created!.payment.reference);
  const dashboard = await s.get(
    new URL('https://example.test/?view=admin'),
    admin,
  );
  assert.equal(Number(dashboard.paymentSummary.total_count), 1);
  assert.equal(Number(dashboard.paymentSummary.worker_total), 0);
  assert.equal(Number(dashboard.paymentSummary.platform_revenue), 0);
  assert.equal(Number(dashboard.paymentSummary.simulation_count), 1);
});
void test('Midtrans mode creates a signed checkout link and keeps the worker amount intact', async () => {
  const { s, user } = await fixture(),
    owner = await user('owner'),
    worker = await user('worker');
  s.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-test';
  s.env.MIDTRANS_ENVIRONMENT = 'sandbox';
  s.env.APP_URL = 'https://example.test';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    assert.equal(
      String(input),
      'https://app.sandbox.midtrans.com/snap/v1/transactions',
    );
    const body = JSON.parse(String(init?.body));
    assert.equal(body.transaction_details.gross_amount, 105000);
    assert.match(
      new Headers(init?.headers).get('X-Override-Notification') || '',
      /midtrans\/webhook$/,
    );
    return new Response(JSON.stringify({ token: 'snap-token-test' }), {
      status: 201,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const jid = (await s.mutate('job-create', job, owner))!.id;
    await s.mutate(
      'offer',
      {
        jobId: jid,
        price: 100000,
        message: 'Saya siap mengerjakan sesuai rincian.',
      },
      worker,
    );
    const offer = await s.one('SELECT * FROM offers WHERE job_id=?', jid);
    await s.mutate(
      'accept',
      { offerId: offer!.id, price: offer!.price },
      owner,
    );
    await s.mutate('start', { jobId: jid }, worker);
    await s.mutate('finish', { jobId: jid }, worker);
    await s.mutate('complete', { jobId: jid }, owner);
    const created = await s.mutate('payment-create', { jobId: jid }, owner);
    assert.equal(created!.payment.provider, 'midtrans');
    assert.equal(created!.payment.mode, 'sandbox');
    assert.equal(created!.payment.amount, 100000);
    assert.equal(created!.payment.total, 105000);
    assert.equal(
      created!.payment.checkout_url,
      'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-test',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
void test('Unverified users, self offers, address privacy, competing acceptances, and pending profile verification', async () => {
  const { s, user } = await fixture(),
    o = await user('owner'),
    w = await user('worker'),
    x = await user('other'),
    n = await user('new');
  await reject(() => s.mutate('job-create', job, n), 403);
  const jid = (await s.mutate('job-create', job, o))!.id;
  await reject(
    () =>
      s.mutate(
        'offer',
        { jobId: jid, price: 100000, message: 'Tawar sesi latihan sendiri' },
        o,
      ),
    409,
  );
  const publicDetail = await s.detail(jid, null);
  assert.equal(publicDetail.job.address, undefined);
  assert.equal(publicDetail.job.lat, undefined);
  assert.equal((await s.detail(jid, o)).job.address, job.address);
  const listing = await s.listing(
    null,
    new URL('https://example.test/?lat=5.57&lng=95.34'),
  );
  assert.equal(listing[0].distance, 0);
  assert.equal((listing[0] as any).address, undefined);
  assert.equal((listing[0] as any).lat, undefined);
  for (const p of [w, x])
    await s.mutate(
      'offer',
      { jobId: jid, price: 120000, message: 'Saya siap membantu.' },
      p,
    );
  const offers = await s.all('SELECT * FROM offers WHERE job_id=?', jid);
  await s.mutate(
    'accept',
    { offerId: offers[0].id, price: offers[0].price },
    o,
  );
  await reject(
    () =>
      s.mutate('accept', { offerId: offers[1].id, price: offers[1].price }, o),
    409,
  );
  assert.equal(
    (await s.all("SELECT * FROM events WHERE action='agreed'")).length,
    1,
  );
  await s.mutate(
    'profile',
    { name: 'Nama baru', area: 'Lambhuk', bio: '', skills: '' },
    w,
  );
  assert.equal((await user('worker')).verification, 'pending');
});
void test('Sessions expire and logout/suspension revoke access; roles cannot be escalated', async () => {
  const { s, user } = await fixture(),
    req = new Request('https://example.test/'),
    w = await user('worker'),
    admin = await user('admin');
  const c = await s.newSession(w.id, req),
    logged = new Request(req, { headers: { cookie: c.split(';')[0] } });
  assert.equal((await s.user(logged))!.id, w.id);
  await s.auth('logout', {}, logged, null);
  assert.equal(await s.user(logged), null);
  const expired = await s.newSession(w.id, req);
  await s
    .q('UPDATE sessions SET expires=? WHERE user_id=?', Date.now() - 1, w.id)
    .run();
  assert.equal(
    await s.user(
      new Request(req, { headers: { cookie: expired.split(';')[0] } }),
    ),
    null,
  );
  const c2 = await s.newSession(w.id, req),
    r2 = new Request(req, { headers: { cookie: c2.split(';')[0] } });
  await reject(
    () =>
      s.mutate(
        'admin-user',
        {
          userId: 'other',
          decision: 'suspend',
          note: 'Pengguna mencoba menaikkan hak',
        },
        w,
      ),
    403,
  );
  await s.mutate(
    'admin-user',
    {
      userId: w.id,
      decision: 'suspend',
      note: 'Laporan pelanggaran diperiksa',
    },
    admin,
  );
  assert.equal(await s.user(r2), null);
  await s.mutate(
    'profile',
    { name: 'worker', area: 'Banda Aceh', bio: '', skills: '', role: 'admin' },
    await user('other'),
  );
  assert.equal((await user('other')).role, 'member');
  await reject(
    () =>
      s.auth('admin-login', {}, req, {
        email: 'attacker@example.test',
        userId: 'x',
        displayName: 'x',
      }),
    410,
  );
});
void test('Google identity creates an unverified member; client metadata never grants admin; account suspension survives OAuth', async () => {
  const { s } = await fixture();
  const identity = {
    id: 'google-person',
    email: 'person@example.test',
    email_confirmed_at: new Date().toISOString(),
    identities: [{ provider: 'google' }],
    user_metadata: { full_name: 'Warga Google', role: 'admin' },
  };
  const uid = await s.googleAccount(identity);
  const u = await s.one('SELECT * FROM users WHERE id=?', uid);
  assert.equal(u!.role, 'member');
  assert.equal(u!.verification, 'unverified');
  assert.equal(await s.googleAccount(identity), uid);
  await reject(
    () =>
      s.googleAccount({
        ...identity,
        id: 'other-google',
        email_confirmed_at: null,
      }),
    403,
  );
  await reject(
    () =>
      s.googleAccount({
        ...identity,
        id: 'other-google',
        identities: [{ provider: 'email' }],
      }),
    403,
  );
  await s.q('UPDATE users SET suspended=1 WHERE id=?', uid).run();
  await reject(() => s.googleAccount(identity), 403);
  const owner = await s.googleAccount({
    ...identity,
    id: 'founder',
    email: 'owner@example.test',
  });
  assert.equal(
    (await s.one('SELECT role FROM users WHERE id=?', owner))!.role,
    'admin',
  );
});
void test('Existing Google accounts refresh founder role from the email allowlist', async () => {
  const { s } = await fixture();
  const identity = {
    id: 'founder-google',
    email: 'founder@example.test',
    email_confirmed_at: new Date().toISOString(),
    identities: [{ provider: 'google' }],
    user_metadata: { full_name: 'Founder' },
  };
  const uid = await s.googleAccount(identity);
  assert.equal(
    (await s.one('SELECT role FROM users WHERE id=?', uid))!.role,
    'member',
  );
  s.env.ADMIN_EMAILS = 'founder@example.test,cofounder@example.test';
  const stale = (await s.one('SELECT * FROM users WHERE id=?', uid)) as User;
  const synced = await s.syncGoogleRole(
    { ...stale, role: 'member' },
    identity.email,
  );
  assert.equal(synced.role, 'admin');
  await s.googleAccount(identity);
  assert.equal(
    (await s.one('SELECT role FROM users WHERE id=?', uid))!.role,
    'admin',
  );
  s.env.ADMIN_EMAILS = 'cofounder@example.test';
  await s.googleAccount(identity);
  assert.equal(
    (await s.one('SELECT role FROM users WHERE id=?', uid))!.role,
    'member',
  );
});
void test('Legacy owner login is retired even with an allowlisted email and existing sessions', async () => {
  const { s } = await fixture();
  const req = new Request('https://example.test', {
    headers: {
      origin: 'https://example.test',
      'content-type': 'application/json',
    },
  });
  await reject(
    () =>
      s.auth('admin-login', {}, req, {
        email: 'owner@example.test',
        userId: 'spoofed',
        displayName: 'Spoofed',
      }),
    410,
  );
  assert.equal(
    await s.one("SELECT id FROM users WHERE id='owner:spoofed'"),
    null,
  );
  await s
    .q(
      "INSERT INTO users(id,name,role,created) VALUES ('owner:old','Legacy','admin',0)",
    )
    .run();
  const cookie = await s.newSession('owner:old', req);
  assert.equal(
    await s.user(new Request(req.url, { headers: { cookie } })),
    null,
  );
});

void test('Ordinary accounts use real manual payment by default, with simulations explicitly enabled for testing', async () => {
  const { s, user } = await fixture();
  s.env.PAYMENT_TEST_MODE = 'false';
  const owner = await user('owner'),
    worker = await user('worker');
  const jid = await completedJob(s, owner, worker);
  await reject(() => s.mutate('payment-create', { jobId: jid }, owner), 403);
  assert.equal(
    await s.one('SELECT id FROM payments WHERE job_id=?', jid),
    null,
  );
  await s.mutate('paid', { jobId: jid, method: 'cash' }, owner);
  const result = await s.get(new URL('https://example.test/'), owner);
  assert.equal(result.paymentTestEnabled, false);
  assert.equal(result.onlinePaymentAvailable, false);
});

void test('Pending and failed simulation invoices can be replaced, preserving history and preventing reset after payment', async () => {
  for (const status of ['pending', 'failed']) {
    const { s, user } = await fixture();
    const owner = await user('owner'),
      worker = await user('worker');
    const jid = await completedJob(s, owner, worker);
    const first = (await s.mutate('payment-create', { jobId: jid }, owner))!
      .payment;
    s.env.PAYMENT_TEST_MODE = 'false';
    await reject(
      () => s.mutate('payment-simulate', { jobId: jid }, owner),
      403,
    );
    await s.q('UPDATE payments SET status=? WHERE job_id=?', status, jid).run();
    await reject(() => s.mutate('payment-reset', { jobId: jid }, worker), 409);
    await s.mutate('payment-reset', { jobId: jid }, owner);
    assert.equal(
      await s.one('SELECT id FROM payments WHERE job_id=?', jid),
      null,
    );
    const history = await s.one(
      "SELECT note FROM events WHERE job_id=? AND action='payment-reset'",
      jid,
    );
    assert.ok(history!.note.includes(first.reference));
    await s.mutate('paid', { jobId: jid, method: 'cash' }, owner);
    await reject(() => s.mutate('payment-reset', { jobId: jid }, owner), 409);
    await s.mutate('received', { jobId: jid }, worker);
    assert.equal(
      (await s.one('SELECT payment FROM jobs WHERE id=?', jid))!.payment,
      'received',
    );
  }
});

void test('Provider status updates are idempotent, amount-bound and cannot regress a paid invoice', async () => {
  const { s, user } = await fixture();
  const owner = await user('owner'),
    worker = await user('worker');
  const jid = await completedJob(s, owner, worker);
  const payment = (await s.mutate('payment-create', { jobId: jid }, owner))!
    .payment;
  await s
    .q(
      "UPDATE payments SET provider='midtrans',mode='live' WHERE job_id=?",
      jid,
    )
    .run();
  await recordProviderStatus(s, payment.reference, 1, 'paid');
  assert.equal(
    (await s.one('SELECT status FROM payments WHERE job_id=?', jid))!.status,
    'pending',
  );
  await recordProviderStatus(s, payment.reference, payment.total, 'paid');
  await recordProviderStatus(s, payment.reference, payment.total, 'paid');
  await recordProviderStatus(s, payment.reference, payment.total, 'pending');
  await recordProviderStatus(s, payment.reference, payment.total, 'failed');
  assert.equal(
    (await s.one('SELECT status FROM payments WHERE job_id=?', jid))!.status,
    'paid',
  );
  assert.equal(
    Number(
      (await s.one(
        "SELECT count(*) n FROM events WHERE job_id=? AND action='payment-paid'",
        jid,
      ))!.n,
    ),
    1,
  );
  await s.mutate('received', { jobId: jid }, worker);
  await recordProviderStatus(s, payment.reference, payment.total, 'paid');
  assert.equal(
    (await s.one('SELECT status FROM payments WHERE job_id=?', jid))!.status,
    'settled',
  );
  assert.ok(
    !(await s.one(
      "SELECT note FROM events WHERE job_id=? AND action='received'",
      jid,
    ))!.note.includes('sandbox'),
  );
});

void test('Replacing provider invoices requires fresh terminal status; pending or paid invoices cannot become cash', async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const state of ['pending', 'settlement', 'expire']) {
      const { s, user } = await fixture();
      const owner = await user('owner'),
        worker = await user('worker');
      const jid = await completedJob(s, owner, worker);
      const payment = (await s.mutate('payment-create', { jobId: jid }, owner))!
        .payment;
      await s
        .q(
          "UPDATE payments SET provider='midtrans',mode='sandbox',status='failed' WHERE job_id=?",
          jid,
        )
        .run();
      s.env.MIDTRANS_SERVER_KEY = 'isolated-test-key';
      globalThis.fetch = async (input) => {
        assert.ok(String(input).endsWith('/' + payment.reference + '/status'));
        return Response.json({
          order_id: payment.reference,
          gross_amount: String(payment.total),
          transaction_status: state,
        });
      };
      if (state === 'expire') {
        await s.mutate('payment-reset', { jobId: jid }, owner);
        await s.mutate('paid', { jobId: jid, method: 'transfer' }, owner);
        assert.equal(
          (await s.one('SELECT provider FROM payments WHERE job_id=?', jid))!
            .provider,
          'transfer',
        );
      } else {
        await reject(
          () => s.mutate('payment-reset', { jobId: jid }, owner),
          409,
        );
        assert.equal(
          (await s.one('SELECT reference FROM payments WHERE job_id=?', jid))!
            .reference,
          payment.reference,
        );
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

void test('Nearest workers and older jobs are found beyond 200 candidates, filters precede pagination', async () => {
  const { s, user } = await fixture();
  const owner = await user('owner'),
    worker = await user('worker');
  const jid = await completedJob(s, owner, worker);
  for (let i = 0; i < 201; i++) {
    await s
      .q(
        "INSERT INTO users(id,name,verification,availability,latitude,longitude,location_updated,service_radius,created) VALUES (?,?,'verified','available',6,96,?,10,?)",
        'far-' + i,
        'Far ' + i,
        Date.now(),
        i,
      )
      .run();
    await s
      .q(
        "INSERT INTO jobs(id,owner,title,description,category,area,address,lat,lng,schedule,budget,status,transition,created) SELECT ?,owner,'Far job',description,category,area,address,6,96,schedule,budget,'open','test',? FROM jobs WHERE id=?",
        'far-job-' + i,
        i + 1,
        jid,
      )
      .run();
  }
  await s.mutate(
    'presence',
    { availability: 'available', lat: 5.57, lng: 95.34, serviceRadius: 10 },
    worker,
  );
  await s
    .q(
      "UPDATE jobs SET status='open',created=0,title='Nearest older job' WHERE id=?",
      jid,
    )
    .run();
  const url = new URL('https://example.test/?lat=5.57&lng=95.34&radius=10');
  const helpers = await s.nearbyWorkers(owner, url);
  assert.equal(helpers.length, 1);
  assert.equal(helpers[0].id, worker.id);
  assert.equal('latitude' in helpers[0], false);
  assert.equal('cosine' in helpers[0], false);
  assert.equal(
    (await s.nearbyWorkers(owner, new URL('https://example.test/'))).length,
    0,
  );
  const nearbyJobs = await s.listing(owner, url);
  assert.equal(nearbyJobs.length, 1);
  assert.equal(nearbyJobs[0].id, jid);
  assert.equal('address' in nearbyJobs[0], false);
  const matched = await s.listing(
    owner,
    new URL('https://example.test/?q=Nearest'),
  );
  assert.equal(matched[0].id, jid);
  const first = await s.listing(owner, new URL('https://example.test/'));
  const second = await s.listing(
    owner,
    new URL('https://example.test/?offset=50'),
  );
  assert.equal(first.length, 50);
  assert.equal(second.length, 50);
  assert.equal(
    first.some((row) => second.some((other) => other.id === row.id)),
    false,
  );
});

void test('Admin pagination keeps pending checks visible and can reach users beyond the first page', async () => {
  const { s, user } = await fixture();
  for (let i = 0; i < 60; i++)
    await s
      .q(
        'INSERT INTO users(id,name,created) VALUES (?,?,?)',
        'page-' + i,
        'Warga ' + i,
        Date.now() + i,
      )
      .run();
  await s
    .q("UPDATE users SET verification='pending',created=0 WHERE id='new'")
    .run();
  const admin = await user('admin');
  const first = await s.get(new URL('https://example.test/?view=admin'), admin);
  const second = await s.get(
    new URL('https://example.test/?view=admin&offset=50'),
    admin,
  );
  assert.equal(first.users.length, 50);
  assert.equal(first.users[0].id, 'new');
  assert.equal(first.hasMore, true);
  assert.equal(second.users.length, 15);
  assert.equal(second.hasMore, false);
  assert.equal(
    first.users.some((row: User) =>
      second.users.some((other: User) => other.id === row.id),
    ),
    false,
  );
});

void test('Rate limits, origin validation, operational verification and report resolution', async () => {
  const { s, user } = await fixture(),
    o = await user('owner'),
    n = await user('new'),
    admin = await user('admin');
  assert.throws(
    () =>
      originCheck(
        new Request('https://example.test/api', {
          headers: {
            origin: 'https://evil.test',
            'content-type': 'application/json',
          },
        }),
      ),
    AppError,
  );
  originCheck(
    new Request('https://example.test/api', {
      headers: {
        origin: 'https://example.test',
        'content-type': 'application/json',
      },
    }),
  );
  await s.rate('test', 1, 60000);
  await reject(() => s.rate('test', 1, 60000), 429);
  await s.mutate('profile', { ...n, phone: '081234567890' }, n);
  await s.mutate(
    'verify-request',
    { note: 'Siap pemeriksaan langsung di gampong besok' },
    await user(n.id),
  );
  await s.mutate(
    'admin-user',
    {
      userId: n.id,
      decision: 'verified',
      note: 'Pemeriksaan langsung dan referensi selesai',
    },
    admin,
  );
  assert.equal((await user(n.id)).verification, 'verified');
  const jid = (await s.mutate('job-create', job, o))!.id;
  await s.mutate(
    'report',
    { jobId: jid, reason: 'Kebutuhan ini memerlukan pemeriksaan tambahan.' },
    n,
  );
  const report = await s.one('SELECT * FROM reports WHERE job_id=?', jid);
  await reject(
    () => s.get(new URL('https://example.test/?view=admin'), o),
    403,
  );
  await s.mutate(
    'admin-report',
    {
      reportId: report!.id,
      resolution: 'Sudah menghubungi kedua pihak dan ditangani.',
    },
    admin,
  );
  assert.equal(
    (await s.one('SELECT status FROM reports WHERE id=?', report!.id))!.status,
    'resolved',
  );
});
