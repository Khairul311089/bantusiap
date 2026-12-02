import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import type { DatabaseStatement, AppDatabase } from '../lib/database.ts';
import { DatabaseConflictError } from '../lib/database-conflict.ts';
import { Service, type User } from '../lib/service.ts';
export class ParticipationDB implements AppDatabase {
  trace: { sql: string; args: unknown[] }[] = [];
  db = new DatabaseSync(':memory:');
  constructor() {
    this.db.exec('PRAGMA foreign_keys=ON');
    for (const file of [
      '0000_boring_glorian',
      '0001_profile_photos',
      '0002_participation',
      '0003_survey',
    ])
      this.db.exec(
        readFileSync(
          new URL('../drizzle/' + file + '.sql', import.meta.url),
          'utf8',
        ),
      );
  }
  prepare(sql: string) {
    const db = this.db;
    const trace = this.trace;
    return {
      bind(...args: unknown[]) {
        trace.push({ sql, args });
        return {
          async first<T>() {
            return (
              (db.prepare(sql).get(...(args as SQLInputValue[])) as T) || null
            );
          },
          async all<T>() {
            return {
              results: db.prepare(sql).all(...(args as SQLInputValue[])) as T[],
            };
          },
          async run() {
            return {
              meta: {
                changes: Number(
                  db.prepare(sql).run(...(args as SQLInputValue[])).changes,
                ),
              },
            };
          },
        };
      },
    };
  }
  async batch(
    statements: DatabaseStatement[],
    expectedChanges?: readonly number[],
  ) {
    this.db.exec('BEGIN');
    try {
      const out = [];
      for (const st of statements) {
        const result = await st.run();
        if (
          expectedChanges &&
          result.meta.changes !== expectedChanges[out.length]
        )
          throw new DatabaseConflictError();
        out.push(result);
      }
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}
export async function fixture() {
  const db = new ParticipationDB(),
    s = new Service({ DB: db });
  for (const id of ['owner', 'worker', 'other', 'new', 'admin'])
    await s
      .q(
        'INSERT INTO users(id,name,phone,area,role,verification,created) VALUES (?,?,?,?,?,?,?)',
        id,
        id + ' Test',
        '08123456789' +
          ['owner', 'worker', 'other', 'new', 'admin'].indexOf(id),
        'Banda Aceh',
        id === 'admin' ? 'admin' : 'member',
        id === 'new' ? 'unverified' : 'verified',
        Date.now(),
      )
      .run();
  const user = async (id: string) =>
    (await s.one('SELECT * FROM users WHERE id=?', id)) as User;
  return { s, db, user };
}
export async function agreedJob(
  s: Service,
  user: (id: string) => Promise<User>,
) {
  const job = await s.mutate(
    'job-create',
    {
      title: 'Bantu warung akhir pekan',
      description:
        'Cuci piring dan rapikan meja selama empat jam. Alat disediakan.',
      category: 'Kemandirian sehari-hari',
      area: 'Banda Aceh',
      address: 'Alamat uji privat',
      lat: 5.57,
      lng: 95.34,
      schedule: new Date(Date.now() + 86400000).toISOString(),
      budget: 50000,
    },
    await user('owner'),
  );
  await s.mutate(
    'offer',
    {
      jobId: job!.id,
      price: 50000,
      message: 'Siap membantu sesuai jadwal yang disepakati.',
    },
    await user('worker'),
  );
  const offer = await s.one('SELECT * FROM offers WHERE job_id=?', job!.id);
  await s.mutate(
    'accept',
    { offerId: offer!.id, price: 50000 },
    await user('owner'),
  );
  return String(job!.id);
}
