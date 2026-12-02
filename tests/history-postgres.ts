// Opt-in integration check. Temporary tables shadow production tables only inside
// this connection; ON COMMIT DROP and connection close remove all test data.
// Run: node --env-file=.env.local --experimental-transform-types tests/history-postgres.ts
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { Service, type User } from '../lib/service.ts';
import { accountSummary } from '../lib/history.ts';
import type { AppDatabase, DatabaseStatement } from '../lib/database.ts';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required');
const sql = postgres(process.env.DATABASE_URL, {
  prepare: false,
  max: 1,
  ssl: 'require',
});
try {
  await sql.begin(async (tx) => {
    for (const name of [
      'users',
      'jobs',
      'offers',
      'reviews',
      'payments',
      'user_avatars',
    ]) {
      await tx.unsafe(
        `CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING DEFAULTS) ON COMMIT DROP`,
      );
    }
    const db: AppDatabase = {
      prepare(query) {
        let i = 0;
        const queryPg = query.replace(/\?/g, () => '$' + ++i);
        return {
          bind(...args): DatabaseStatement {
            const rows = () =>
              tx.unsafe(queryPg, args as (string | number | null)[]);
            return {
              async first<T>() {
                return ((await rows())[0] as T) || null;
              },
              async all<T>() {
                return { results: [...(await rows())] as T[] };
              },
              async run() {
                const r = await rows();
                return { meta: { changes: Number(r.count) } };
              },
            };
          },
        };
      },
      async batch() {
        throw new Error('Not needed for read-only history functions');
      },
    };
    const s = new Service({ DB: db });
    for (const id of ['qa-owner', 'qa-worker', 'qa-other'])
      await s
        .q('INSERT INTO users(id,name,created) VALUES (?,?,?)', id, id, 1)
        .run();
    const owner = (await s.one(
      'SELECT * FROM users WHERE id=?',
      'qa-owner',
    )) as User;
    await s
      .q(`INSERT INTO jobs(id,owner,worker,title,description,category,area,address,schedule,budget,price,status,payment,transition,created)
      VALUES ('qa-job','qa-owner','qa-worker','Bantuan halaman','Rincian contoh saja','Berkebun','Area uji','Alamat uji','2026-10-01T10:00:00Z',100000,90000,'completed','unpaid','qa',1000)`)
      .run();
    await s
      .q(
        `INSERT INTO reviews(id,job_id,author,target,rating,body,created) VALUES ('qa-review','qa-job','qa-owner','qa-worker',5,'Terima kasih',1000)`,
      )
      .run();
    assert.equal((await accountSummary(s, owner.id)).requestedCompleted, 1);
    assert.equal((await accountSummary(s, owner.id)).awaitingPayment, 1);
    const history = await s.get(
      new URL('https://app.test/?view=activities'),
      owner,
    );
    assert.equal(history.items[0].my_role, 'owner');
    assert.equal(history.items[0].payment, 'unpaid');
    assert.equal(
      (
        await s.get(
          new URL('https://app.test/?view=reputation&id=qa-worker'),
          owner,
        )
      ).summary.rating,
      5,
    );
    assert.equal(
      (
        await s.get(
          new URL('https://app.test/?view=repeat-draft&id=qa-job'),
          owner,
        )
      ).draft.budget,
      90000,
    );
    assert.ok(
      (
        await s.get(
          new URL('https://app.test/?view=experience&id=qa-job'),
          owner,
        )
      ).text.includes('BantuSiap'),
    );
    const empty = await s.get(
      new URL(
        'https://app.test/?view=activities&cursor=' +
          encodeURIComponent(JSON.stringify({ created: 1000, id: 'qa-job' })),
      ),
      owner,
    );
    assert.equal(empty.items.length, 0);
    console.log(
      'PASS: PostgreSQL history, summary, reputation, repeat draft, sharing and cursor. Temporary fixtures only.',
    );
  });
} finally {
  await sql.end();
}
