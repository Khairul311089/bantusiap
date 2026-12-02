import type { AppDatabase, DatabaseStatement } from './database';
import { normalizeContactPhone } from './contact.ts';
import { searchLocation, searchOffset, distanceQuery } from './search.ts';
import { providerStatus, recordProviderStatus } from './payment-status.ts';
import {
  accountSummary,
  activityHistory,
  reputation,
  repeatDraft,
  experience,
} from './history.ts';

export type User = {
  id: string;
  phone: string | null;
  platform_id: string | null;
  name: string;
  area: string;
  bio: string;
  skills: string;
  role: string;
  verification: string;
  verification_note: string;
  suspended: number;
  latitude: number | null;
  longitude: number | null;
  availability: string;
  location_updated: number | null;
  service_radius: number;
  avatar_version?: string | null;
};
export type Bindings = {
  DB: AppDatabase;
  ADMIN_EMAIL?: string;
  ADMIN_EMAILS?: string;
  APP_URL?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  GOOGLE_AUTH_ENABLED?: string;
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_ENVIRONMENT?: string;
  MANUAL_PAYMENT_INSTRUCTIONS?: string;
  PAYMENT_TEST_MODE?: string;
};
type Row = Record<string, any>;
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const fail = (status: number, message: string): never => {
  throw new AppError(status, message);
};
export const categories = [
  'Keterampilan rumah tangga',
  'Berkebun',
  'Kemandirian sehari-hari',
  'Keterampilan teknis',
  'Mengajar mengaji',
  'Pendampingan belajar',
  'Desain & presentasi',
  'Literasi digital',
  'Organisasi & acara',
];
export const now = () => Date.now();
export const id = () => crypto.randomUUID();
export function midtransProduction(
  env: Pick<Bindings, 'MIDTRANS_ENVIRONMENT'>,
) {
  return /^(production|prod|true|1)$/i.test(env.MIDTRANS_ENVIRONMENT || '');
}
export function midtransEnabled(env: Pick<Bindings, 'MIDTRANS_SERVER_KEY'>) {
  return !!env.MIDTRANS_SERVER_KEY?.trim();
}
export function adminEmailAllowed(
  env: Pick<Bindings, 'ADMIN_EMAIL' | 'ADMIN_EMAILS'>,
  email: string,
) {
  const configured = [env.ADMIN_EMAIL, env.ADMIN_EMAILS]
    .filter(Boolean)
    .join(',');
  const normalized = email.trim().toLowerCase();
  return configured
    .split(/[;,\n]/)
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}
export async function digest(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}
function text(v: unknown, label: string, min = 1, max = 2000) {
  if (typeof v !== 'string' || v.trim().length < min || v.trim().length > max)
    fail(400, `${label} harus berisi ${min}–${max} karakter.`);
  return (v as string).trim();
}
function amount(v: unknown) {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1000 || n > 100000000)
    fail(400, 'Harga harus Rp1.000 sampai Rp100.000.000.');
  return n;
}
export function cookie(req: Request, key: string) {
  return (
    req.headers
      .get('cookie')
      ?.split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith(key + '='))
      ?.slice(key.length + 1) || ''
  );
}
export function sessionCookie(token: string, req: Request, maxAge = 604800) {
  return `bd_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;
}
export function originCheck(req: Request) {
  if (req.headers.get('origin') !== new URL(req.url).origin)
    fail(403, 'Permintaan harus berasal dari aplikasi ini.');
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    fail(415, 'Format permintaan tidak didukung.');
}
export class Service {
  constructor(public env: Bindings) {}
  q(sql: string, ...args: any[]) {
    return this.env.DB.prepare(sql).bind(...args);
  }
  async one(sql: string, ...args: any[]): Promise<Row | null> {
    return this.q(sql, ...args).first();
  }
  async all(sql: string, ...args: any[]): Promise<Row[]> {
    return (await this.q(sql, ...args).all()).results as Row[];
  }
  async rate(key: string, max: number, windowMs: number) {
    const t = now();
    const r = await this.one(
      'INSERT INTO rates AS current_rate(key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN current_rate.expires<=? THEN 1 ELSE current_rate.count+1 END,expires=CASE WHEN current_rate.expires<=? THEN ? ELSE current_rate.expires END RETURNING count',
      key,
      t + windowMs,
      t,
      t,
      t + windowMs,
    );
    if (Number(r?.count) > max)
      fail(
        429,
        'Terlalu banyak percobaan. Silakan tunggu sebelum mencoba lagi.',
      );
  }
  async user(req: Request): Promise<User | null> {
    const token = cookie(req, 'bd_session');
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
    const u = await this.one(
      'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?',
      await digest(token),
      now(),
    );
    return u && !u.suspended && !u.id.startsWith('owner:') ? (u as User) : null;
  }
  async syncGoogleRole(user: User, email: string) {
    if (!user.id.startsWith('supabase:') || !email.trim()) return user;
    const role = adminEmailAllowed(this.env, email) ? 'admin' : 'member';
    if (user.role === role) return user;
    await this.q(
      'UPDATE users SET role=? WHERE id=? AND platform_id=?',
      role,
      user.id,
      user.id,
    ).run();
    return { ...user, role };
  }
  require(u: User | null): User {
    if (!u) fail(401, 'Silakan masuk terlebih dahulu.');
    return u!;
  }
  verified(u: User) {
    if (u.verification !== 'verified')
      fail(
        403,
        'Lengkapi profil dan ajukan pemeriksaan identitas sebelum memasang sesi latihan atau menawar.',
      );
  }
  admin(u: User) {
    if (u.role !== 'admin')
      fail(403, 'Hanya pengelola yang dapat melakukan tindakan ini.');
  }
  async googleAccount(identity: Row) {
    if (
      !identity.id ||
      !identity.email ||
      !identity.email_confirmed_at ||
      !identity.identities?.some((i: Row) => i.provider === 'google')
    )
      fail(403, 'Akun Google belum terverifikasi.');
    const uid = 'supabase:' + identity.id,
      name = String(
        identity.user_metadata?.full_name ||
          identity.user_metadata?.name ||
          identity.email,
      ).slice(0, 80);
    const role = adminEmailAllowed(this.env, identity.email)
      ? 'admin'
      : 'member';
    await this.q(
      'INSERT INTO users(id,platform_id,name,role,created) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET role=excluded.role',
      uid,
      uid,
      name,
      role,
      now(),
    ).run();
    const u = await this.one('SELECT * FROM users WHERE id=?', uid);
    if (u!.suspended) fail(403, 'Akun dinonaktifkan. Hubungi pengelola.');
    return uid;
  }
  async newSession(uid: string, req: Request) {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('');
    const old = cookie(req, 'bd_session');
    await this.env.DB.batch([
      this.q(
        'DELETE FROM sessions WHERE hash=? OR expires<=?',
        await digest(old),
        now(),
      ),
      this.q(
        'INSERT INTO sessions(hash,user_id,expires) VALUES (?,?,?)',
        await digest(token),
        uid,
        now() + 604800000,
      ),
    ]);
    return sessionCookie(token, req);
  }
  async auth(
    action: string,
    data: Row,
    req: Request,
    _platform: { email: string; userId: string; displayName: string } | null,
  ) {
    if (action === 'logout') {
      await this.q(
        'DELETE FROM sessions WHERE hash=?',
        await digest(cookie(req, 'bd_session')),
      ).run();
      return { body: { ok: true }, cookie: sessionCookie('', req, 0) };
    }
    if (action === 'admin-login') {
      fail(410, 'Gunakan login Google untuk masuk sebagai pengelola.');
    }
    fail(404, 'Tindakan tidak ditemukan.');
  }
  async listing(u: User | null, url: URL): Promise<Row[]> {
    const location = searchLocation(url);
    const category = url.searchParams.get('category') || 'Semua';
    const query = (url.searchParams.get('q') || '')
      .trim()
      .toLowerCase()
      .slice(0, 120);
    const radius = Number(url.searchParams.get('radius'));
    const bounded =
      location &&
      url.searchParams.has('radius') &&
      Number.isFinite(radius) &&
      radius > 0;
    const source =
      "SELECT j.*,u.name owner_name,u.verification owner_verification,(SELECT count(*) FROM offers o WHERE o.job_id=j.id) offer_count FROM jobs j JOIN users u ON u.id=j.owner WHERE j.status='open' AND u.suspended=0 AND (?='Semua' OR j.category=?) AND lower(j.title || ' ' || j.area || ' ' || j.description) LIKE ? ESCAPE '!'";
    const args = [
      category,
      category,
      '%' + query.replace(/[!%_]/g, '!$&') + '%',
    ];
    const offset = searchOffset(url);
    const rows = location
      ? await this.all(
          distanceQuery(source, 'source.lat', 'source.lng') +
            ' SELECT * FROM distances WHERE (?=0 OR distance<=?) ORDER BY CASE WHEN distance IS NULL THEN 1 ELSE 0 END, distance, created DESC, id LIMIT 50 OFFSET ?',
          location.lat,
          location.lng,
          ...args,
          bounded ? 1 : 0,
          bounded ? Math.min(radius, 1000) : 0,
          offset,
        )
      : await this.all(
          'SELECT source.*,NULL AS distance FROM (' +
            source +
            ') source ORDER BY created DESC,id LIMIT 50 OFFSET ?',
          ...args,
          offset,
        );
    return rows.map(
      ({
        address: _address,
        lat: _lat,
        lng: _lng,
        cosine: _cosine,
        ...safe
      }) => ({
        ...safe,
        distance:
          safe.distance === null
            ? null
            : Math.round(Number(safe.distance) * 10) / 10,
      }),
    );
  }
  async nearbyWorkers(u: User, url: URL): Promise<Row[]> {
    const location = searchLocation(url);
    if (!location) return [];
    const requestedRadius = Number(url.searchParams.get('workerRadius') || 10);
    const radius = Number.isFinite(requestedRadius)
      ? Math.min(50, Math.max(1, requestedRadius))
      : 10;
    const source = `SELECT u.id,u.name,u.area,u.bio,u.skills,u.verification,u.availability,
      (SELECT revision FROM user_avatars a WHERE a.user_id=u.id) avatar_version,
      u.location_updated,u.service_radius,u.latitude,u.longitude,
      (SELECT avg(r.rating) FROM reviews r WHERE r.target=u.id) rating,
      (SELECT count(r.id) FROM reviews r WHERE r.target=u.id) review_count
      FROM users u WHERE u.id<>? AND u.suspended=0 AND u.verification='verified'
      AND u.availability='available' AND u.latitude IS NOT NULL AND u.longitude IS NOT NULL
      AND u.location_updated>?`;
    const rows = await this.all(
      distanceQuery(source, 'source.latitude', 'source.longitude') +
        ' SELECT * FROM distances WHERE distance<=? AND distance<=service_radius ORDER BY distance,id LIMIT 50 OFFSET ?',
      location.lat,
      location.lng,
      u.id,
      now() - 30 * 60 * 1000,
      radius,
      searchOffset(url),
    );
    return rows.map(
      ({
        latitude: _latitude,
        longitude: _longitude,
        cosine: _cosine,
        ...safe
      }) => ({
        ...safe,
        distance: Math.round(Number(safe.distance) * 10) / 10,
      }),
    );
  }
  async detail(jobId: string, u: User | null): Promise<Row> {
    const j = await this.one(
      'SELECT j.*,u.name owner_name,u.verification owner_verification,w.name worker_name,(SELECT revision FROM user_avatars a WHERE a.user_id=u.id AND u.suspended=0) owner_avatar_version,(SELECT revision FROM user_avatars a WHERE a.user_id=w.id AND w.suspended=0) worker_avatar_version FROM jobs j JOIN users u ON u.id=j.owner LEFT JOIN users w ON w.id=j.worker WHERE j.id=?',
      jobId,
    );
    if (!j) fail(404, 'Sesi latihan tidak ditemukan.');
    const party = !!u && (j!.owner === u.id || j!.worker === u.id),
      admin = u?.role === 'admin';
    const myOffer = u
      ? await this.one(
          'SELECT id FROM offers WHERE job_id=? AND worker=?',
          jobId,
          u.id,
        )
      : null;
    if (j!.status !== 'open' && !party && !admin && !myOffer)
      fail(403, 'Sesi latihan ini hanya dapat dilihat pihak terkait.');
    const safe = { ...j };
    delete safe.lat;
    delete safe.lng;
    if (!party) delete safe.address;
    // Fetch the other party's contact only after authorization. Never join
    // phone numbers into a public job, offer, or nearby-worker response.
    const contact =
      party &&
      !u!.suspended &&
      j!.worker &&
      ['agreed', 'working', 'submitted', 'completed'].includes(j!.status)
        ? await this.one(
            'SELECT id,name,phone FROM users WHERE id=? AND suspended=0',
            j!.owner === u!.id ? j!.worker : j!.owner,
          )
        : null;
    const payment =
      party || admin
        ? await this.one(
            'SELECT id,provider,mode,status,amount,platform_fee,total,reference,checkout_url,created,paid_at,settled_at FROM payments WHERE job_id=?',
            jobId,
          )
        : null;
    const offers = u
      ? await this.all(
          'SELECT o.*,u.name,u.verification,u.suspended,(SELECT revision FROM user_avatars a WHERE a.user_id=u.id AND u.suspended=0) avatar_version,(SELECT avg(r.rating) FROM reviews r WHERE r.target=o.worker) rating,(SELECT count(*) FROM reviews r WHERE r.target=o.worker) review_count FROM offers o JOIN users u ON u.id=o.worker WHERE o.job_id=? AND (?=1 OR o.worker=?) ORDER BY o.created',
          jobId,
          j!.owner === u.id ? 1 : 0,
          u.id,
        )
      : [];
    return {
      job: safe,
      contact,
      payment,
      offers,
      events:
        party || admin
          ? await this.all(
              'SELECT e.*,u.name FROM events e JOIN users u ON u.id=e.actor WHERE e.job_id=? ORDER BY e.created',
              jobId,
            )
          : [],
      reviews:
        j!.status === 'completed'
          ? await this.all(
              'SELECT r.*,u.name FROM reviews r JOIN users u ON u.id=r.author WHERE r.job_id=? ORDER BY r.created',
              jobId,
            )
          : [],
    };
  }
  async thread(offerId: string, u: User) {
    const o = await this.one(
      'SELECT o.*,j.owner,j.status FROM offers o JOIN jobs j ON j.id=o.job_id WHERE o.id=?',
      offerId,
    );
    if (!o || (o.owner !== u.id && o.worker !== u.id))
      fail(403, 'Percakapan hanya untuk peserta dan mentor terkait.');
    return o!;
  }
  async get(url: URL, u: User | null): Promise<Row> {
    const view = url.searchParams.get('view');
    if (view === 'activities')
      return activityHistory(this, url, this.require(u));
    if (view === 'reputation') {
      this.require(u);
      return reputation(this, text(url.searchParams.get('id'), 'Akun', 1, 120));
    }
    if (view === 'repeat-draft')
      return repeatDraft(
        this,
        text(url.searchParams.get('id'), 'Sesi latihan'),
        this.require(u),
      );
    if (view === 'experience')
      return experience(
        this,
        text(url.searchParams.get('id'), 'Sesi latihan'),
        this.require(u),
      );
    if (view === 'detail')
      return this.detail(text(url.searchParams.get('id'), 'Sesi latihan'), u);
    if (view === 'messages') {
      const user = this.require(u);
      await this.thread(text(url.searchParams.get('id'), 'Penawaran'), user);
      return {
        messages: await this.all(
          'SELECT recent.*,u.name FROM (SELECT * FROM messages WHERE offer_id=? ORDER BY created DESC LIMIT 200) recent JOIN users u ON u.id=recent.sender ORDER BY recent.created',
          url.searchParams.get('id'),
        ),
      };
    }
    if (view === 'admin') {
      const user = this.require(u);
      this.admin(user);
      const offset = searchOffset(url);
      const result = {
        users: await this.all(
          "SELECT id,name,area,phone,verification,verification_note,suspended,role,availability,location_updated,service_radius,(SELECT revision FROM user_avatars a WHERE a.user_id=users.id AND users.suspended=0) avatar_version FROM users ORDER BY CASE WHEN verification='pending' THEN 0 ELSE 1 END,created DESC,id LIMIT 51 OFFSET ?",
          offset,
        ),
        reports: await this.all(
          'SELECT r.*,j.title,u.name FROM reports r JOIN jobs j ON j.id=r.job_id JOIN users u ON u.id=r.author ORDER BY r.created DESC LIMIT 51 OFFSET ?',
          offset,
        ),
        audit: await this.all(
          'SELECT * FROM admin_log ORDER BY created DESC LIMIT 100',
        ),
        payments: await this.all(
          'SELECT p.id,p.job_id,p.provider,p.mode,p.status,p.amount,p.platform_fee,p.total,p.reference,p.checkout_url,p.created,p.paid_at,p.settled_at,j.title,payer.name payer_name,worker.name worker_name FROM payments p JOIN jobs j ON j.id=p.job_id JOIN users payer ON payer.id=p.payer JOIN users worker ON worker.id=p.worker ORDER BY p.created DESC LIMIT 51 OFFSET ?',
          offset,
        ),
        paymentSummary:
          (await this.one(
            "SELECT count(*) total_count,coalesce(sum(CASE WHEN mode<>'sandbox' AND status='settled' THEN amount ELSE 0 END),0) worker_total,coalesce(sum(CASE WHEN mode='live' AND status IN ('paid','settled') THEN platform_fee ELSE 0 END),0) platform_revenue,coalesce(sum(CASE WHEN mode<>'sandbox' AND status IN ('paid','settled') THEN total ELSE 0 END),0) transaction_total,coalesce(sum(CASE WHEN mode='sandbox' THEN 1 ELSE 0 END),0) simulation_count,coalesce(sum(CASE WHEN mode<>'sandbox' AND status='pending' THEN total ELSE 0 END),0) pending_total FROM payments",
          )) || {},
      };
      return {
        ...result,
        users: result.users.slice(0, 50),
        reports: result.reports.slice(0, 50),
        payments: result.payments.slice(0, 50),
        hasMore: [result.users, result.reports, result.payments].some(
          (rows) => rows.length > 50,
        ),
        offset,
      };
    }
    const safeUser = u
      ? (() => {
          const { platform_id, latitude, longitude, ...safe } = u;
          return {
            ...safe,
            platform_id: undefined,
            has_location: latitude !== null && longitude !== null,
          };
        })()
      : null;
    return {
      user: safeUser
        ? {
            ...safeUser,
            avatar_version:
              (
                await this.one(
                  'SELECT revision FROM user_avatars WHERE user_id=?',
                  u!.id,
                )
              )?.revision || null,
          }
        : null,
      paymentMode: midtransEnabled(this.env)
        ? midtransProduction(this.env)
          ? 'midtrans-live'
          : 'midtrans-sandbox'
        : 'sandbox',
      manualPaymentInstructions:
        this.env.MANUAL_PAYMENT_INSTRUCTIONS?.trim() || null,
      paymentTestEnabled: this.env.PAYMENT_TEST_MODE === 'true',
      onlinePaymentAvailable:
        midtransEnabled(this.env) &&
        (midtransProduction(this.env) || this.env.PAYMENT_TEST_MODE === 'true'),
      platformFeePercent: 5,
      jobs: await this.listing(u, url),
      nearbyWorkers: u ? await this.nearbyWorkers(u, url) : [],
      accountSummary: u ? await accountSummary(this, u.id) : null,
      // Keep a bounded first page for older open clients during a rolling deploy.
      activities: u
        ? (await activityHistory(this, new URL('https://app.local'), u)).items
        : [],
      reports: u
        ? await this.all(
            'SELECT id,job_id,reason,status,resolution FROM reports WHERE author=? ORDER BY created DESC LIMIT 50',
            u.id,
          )
        : [],
    };
  }
  async transition(
    jobId: string,
    u: User,
    action: string,
    note: string,
    sql: string,
    args: any[],
  ) {
    const token = id();
    const r = await this.env.DB.batch([
      this.q(sql, token, ...args),
      this.q(
        'INSERT INTO events(id,job_id,actor,action,note,created) SELECT ?,id,?,?,?,? FROM jobs WHERE id=? AND transition=?',
        token,
        u.id,
        action,
        note,
        now(),
        jobId,
        token,
      ),
    ]);
    if (!r[0].meta.changes)
      fail(
        409,
        'Status berubah atau Anda tidak berwenang. Muat ulang sesi latihan.',
      );
  }
  async mutate(action: string, d: Row, u: User): Promise<Row | void> {
    await this.rate('write:' + u.id, 80, 60000);
    if (action === 'presence') {
      const availability = String(d.availability || 'offline');
      if (!['offline', 'available', 'busy'].includes(availability))
        fail(400, 'Status ketersediaan tidak valid.');
      const serviceRadius = Number(d.serviceRadius ?? u.service_radius ?? 10);
      if (
        !Number.isInteger(serviceRadius) ||
        serviceRadius < 1 ||
        serviceRadius > 50
      )
        fail(400, 'Radius layanan harus 1 sampai 50 km.');
      let lat: number | null = null,
        lng: number | null = null;
      if (availability !== 'offline') {
        lat = d.lat === null || d.lat === undefined ? NaN : Number(d.lat);
        lng = d.lng === null || d.lng === undefined ? NaN : Number(d.lng);
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          Math.abs(lat) > 90 ||
          Math.abs(lng) > 180
        )
          fail(400, 'Izinkan lokasi untuk mengaktifkan status siap membantu.');
      }
      await this.q(
        'UPDATE users SET availability=?,latitude=?,longitude=?,location_updated=?,service_radius=? WHERE id=?',
        availability,
        lat,
        lng,
        availability === 'offline' ? null : now(),
        serviceRadius,
        u.id,
      ).run();
      return;
    }
    if (action === 'profile') {
      const name = text(d.name, 'Nama', 2, 80),
        area = text(d.area, 'Gampong', 2, 100),
        bio = text(d.bio ?? '', 'Tentang saya', 0, 1000),
        skills = text(d.skills ?? '', 'Kemampuan', 0, 300);
      // Older clients omit phone; preserve it instead of silently clearing it.
      const phone =
        d.phone === undefined
          ? u.phone
          : d.phone === ''
            ? null
            : normalizeContactPhone(d.phone);
      if (d.phone !== undefined && d.phone !== '' && !phone)
        fail(
          400,
          'Nomor WhatsApp tidak valid. Gunakan 08… atau +62…; nomor luar negeri harus diawali kode negara +.',
        );
      const verification =
        u.name !== name && u.verification === 'verified'
          ? 'pending'
          : u.verification;
      try {
        await this.q(
          'UPDATE users SET name=?,area=?,bio=?,skills=?,verification=?,phone=? WHERE id=?',
          name,
          area,
          bio,
          skills,
          verification,
          phone,
          u.id,
        ).run();
      } catch (error) {
        const detail = error as {
          code?: string;
          constraint_name?: string;
          message?: string;
        };
        if (
          (detail.code === '23505' &&
            detail.constraint_name === 'users_phone_key') ||
          (detail.code === 'ERR_SQLITE_ERROR' &&
            detail.message?.includes('UNIQUE constraint failed: users.phone'))
        )
          fail(
            409,
            'Nomor ini belum dapat digunakan. Gunakan nomor pribadi lain atau hubungi pengelola.',
          );
        throw error;
      }
      return;
    }
    if (action === 'verify-request') {
      if (!u.area || u.name === 'Warga baru')
        fail(400, 'Lengkapi nama dan wilayah pada profil dahulu.');
      if (u.verification === 'verified')
        fail(409, 'Identitas sudah diperiksa.');
      if (!normalizeContactPhone(u.phone))
        fail(
          400,
          'Simpan nomor WhatsApp aktif di profil agar pengelola dapat menghubungi Anda.',
        );
      await this.q(
        "UPDATE users SET verification='pending',verification_note=? WHERE id=?",
        text(d.note, 'Referensi dan waktu pemeriksaan', 10, 1000),
        u.id,
      ).run();
      return;
    }
    if (action === 'job-create') {
      this.verified(u);
      const category = text(d.category, 'Kategori');
      if (!categories.includes(category)) fail(400, 'Kategori belum tersedia.');
      const schedule = text(d.schedule, 'Jadwal', 10, 40);
      if (
        !Number.isFinite(Date.parse(schedule)) ||
        Date.parse(schedule) <= now()
      )
        fail(400, 'Pilih jadwal yang akan datang.');
      const lat = d.lat === null || d.lat === undefined ? null : Number(d.lat),
        lng = d.lng === null || d.lng === undefined ? null : Number(d.lng);
      if (
        (lat === null) !== (lng === null) ||
        (lat !== null &&
          (!Number.isFinite(lat) ||
            Math.abs(lat) > 90 ||
            !Number.isFinite(lng) ||
            Math.abs(lng!) > 180))
      )
        fail(400, 'Lokasi tidak valid.');
      const jid = id(),
        token = id();
      await this.env.DB.batch([
        this.q(
          'INSERT INTO jobs(id,owner,title,description,category,area,address,lat,lng,schedule,budget,transition,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
          jid,
          u.id,
          text(d.title, 'Judul', 5, 120),
          text(d.description, 'Rincian sesi latihan', 15, 4000),
          category,
          text(d.area, 'Gampong', 2, 100),
          text(d.address, 'Alamat lengkap', 5, 500),
          lat,
          lng,
          schedule,
          amount(d.budget),
          token,
          now(),
        ),
        this.q(
          "INSERT INTO events(id,job_id,actor,action,note,created) VALUES (?,?,?,'created','Kebutuhan dipasang',?)",
          token,
          jid,
          u.id,
          now(),
        ),
      ]);
      return { id: jid };
    }
    if (action === 'offer') {
      this.verified(u);
      const jid = text(d.jobId, 'Sesi latihan');
      const r = await this.q(
        "INSERT INTO offers(id,job_id,worker,price,message,created) SELECT ?,id,?,?,?,? FROM jobs WHERE id=? AND status='open' AND owner<>? AND EXISTS(SELECT 1 FROM users WHERE users.id=jobs.owner AND suspended=0 AND verification='verified') ON CONFLICT(job_id,worker) DO UPDATE SET price=excluded.price,message=excluded.message,created=excluded.created",
        id(),
        u.id,
        amount(d.price),
        text(d.message, 'Pesan', 5, 2000),
        now(),
        jid,
        u.id,
      ).run();
      if (!r.meta.changes)
        fail(409, 'Sesi latihan sudah ditutup atau tidak dapat ditawar.');
      return;
    }
    if (action === 'accept') {
      this.verified(u);
      const oid = text(d.offerId, 'Penawaran');
      const expected = amount(d.price);
      const o = await this.one('SELECT * FROM offers WHERE id=?', oid);
      if (!o) fail(404, 'Penawaran tidak ditemukan.');
      await this.transition(
        o!.job_id,
        u,
        'agreed',
        'Harga dan cakupan disepakati',
        "UPDATE jobs SET transition=?,status='agreed',worker=(SELECT worker FROM offers WHERE id=?),price=(SELECT price FROM offers WHERE id=?) WHERE id=? AND owner=? AND status='open' AND EXISTS(SELECT 1 FROM users WHERE id=(SELECT worker FROM offers WHERE id=?) AND verification='verified' AND suspended=0) AND (SELECT price FROM offers WHERE id=?)=?",
        [oid, oid, o!.job_id, u.id, oid, oid, expected],
      );
      return;
    }
    const transitions: Record<
      string,
      { from: string; to: string; role: string; note: string }
    > = {
      start: {
        from: 'agreed',
        to: 'working',
        role: 'worker',
        note: 'Mentor memulai sesi latihan',
      },
      finish: {
        from: 'working',
        to: 'submitted',
        role: 'worker',
        note: 'Mentor mengajukan penyelesaian',
      },
      complete: {
        from: 'submitted',
        to: 'completed',
        role: 'owner',
        note: 'Peserta menerima hasil sesi latihan',
      },
      rework: {
        from: 'submitted',
        to: 'working',
        role: 'owner',
        note: 'Peserta meminta perbaikan',
      },
      cancel: {
        from: 'open',
        to: 'cancelled',
        role: 'owner',
        note: 'Peserta membatalkan kebutuhan',
      },
    };
    if (transitions[action]) {
      const t = transitions[action],
        jid = text(d.jobId, 'Sesi latihan'),
        note =
          action === 'rework'
            ? text(d.note, 'Alasan perbaikan', 5, 1000)
            : t.note;
      await this.transition(
        jid,
        u,
        action,
        note,
        `UPDATE jobs SET transition=?,status=? WHERE id=? AND ${t.role}=? AND status=?`,
        [t.to, jid, u.id, t.from],
      );
      return;
    }
    if (action === 'payment-reset') {
      const jid = text(d.jobId, 'Sesi latihan');
      const payment = await this.one(
        "SELECT p.* FROM payments p JOIN jobs j ON j.id=p.job_id WHERE p.job_id=? AND j.owner=? AND j.status='completed' AND j.payment='unpaid'",
        jid,
        u.id,
      );
      if (
        !payment ||
        !['pending', 'failed', 'cancelled'].includes(payment.status)
      )
        return fail(
          409,
          'Tagihan ini tidak dapat diganti. Muat ulang untuk melihat status terbaru.',
        );
      if (payment.provider === 'midtrans') {
        const key = this.env.MIDTRANS_SERVER_KEY?.trim();
        if (!key || (payment.mode === 'live') !== midtransProduction(this.env))
          fail(
            503,
            'Pemeriksaan tagihan belum tersedia. Hubungi pengelola sebelum membayar dengan cara lain.',
          );
        const endpoint = midtransProduction(this.env)
          ? 'https://api.midtrans.com'
          : 'https://api.sandbox.midtrans.com';
        let response: Response;
        try {
          response = await fetch(
            endpoint +
              '/v2/' +
              encodeURIComponent(payment.reference) +
              '/status',
            {
              headers: {
                Accept: 'application/json',
                Authorization:
                  'Basic ' + Buffer.from(key + ':').toString('base64'),
              },
              signal: AbortSignal.timeout(15000),
            },
          );
        } catch {
          fail(
            502,
            'Status tagihan belum dapat diperiksa. Coba lagi sebelum mengganti pembayaran.',
          );
        }
        const payload = await response!.json().catch(() => null);
        if (
          !response!.ok ||
          !payload ||
          payload.order_id !== payment.reference ||
          Number(payload.gross_amount) !== Number(payment.total)
        )
          fail(
            502,
            'Penyedia belum mengonfirmasi status tagihan. Coba lagi nanti.',
          );
        const next = providerStatus(payload);
        await recordProviderStatus(
          this,
          payment.reference,
          Number(payment.total),
          next,
        );
        if (next !== 'failed')
          fail(
            409,
            next === 'paid'
              ? 'Tagihan sudah dibayar. Muat ulang untuk melanjutkan konfirmasi.'
              : 'Tagihan penyedia masih aktif. Selesaikan pembayaran atau tunggu tagihan kedaluwarsa sebelum mengganti metode.',
          );
        payment.status = 'failed';
      } else if (payment.provider !== 'sandbox') {
        fail(
          409,
          'Pembayaran langsung yang sudah dicatat tidak dapat dibatalkan dari sini.',
        );
      }
      const token = id();
      const note = `Tagihan ${payment.reference} (${payment.mode}, status ${payment.status}, total Rp${payment.total}, biaya layanan Rp${payment.platform_fee}) ditutup untuk memilih pembayaran kembali. Belum ada uang diterima pada tagihan ini.`;
      const result = await this.env.DB.batch([
        this.q(
          "UPDATE payments SET status='cancelled' WHERE id=? AND status=? AND EXISTS(SELECT 1 FROM jobs j WHERE j.id=payments.job_id AND j.owner=? AND j.status='completed' AND j.payment='unpaid')",
          payment.id,
          payment.status,
          u.id,
        ),
        this.q(
          "INSERT INTO events(id,job_id,actor,action,note,created) SELECT ?,job_id,?,'payment-reset',?,? FROM payments WHERE id=? AND status='cancelled' AND EXISTS(SELECT 1 FROM jobs j WHERE j.id=payments.job_id AND j.owner=? AND j.payment='unpaid')",
          token,
          u.id,
          note,
          now(),
          payment.id,
          u.id,
        ),
        this.q(
          "DELETE FROM payments WHERE id=? AND status='cancelled' AND EXISTS(SELECT 1 FROM events WHERE id=? AND action='payment-reset')",
          payment.id,
          token,
        ),
      ]);
      if (!result[0].meta.changes)
        fail(
          409,
          'Status pembayaran berubah. Muat ulang halaman sebelum mencoba lagi.',
        );
      return;
    }
    if (action === 'payment-create') {
      if (
        (!midtransEnabled(this.env) || !midtransProduction(this.env)) &&
        this.env.PAYMENT_TEST_MODE !== 'true'
      )
        fail(
          403,
          'Gunakan pembayaran tunai atau transfer langsung. Simulasi hanya tersedia untuk pengujian.',
        );
      const jid = text(d.jobId, 'Sesi latihan');
      const job = await this.one(
        "SELECT id,owner,worker,price FROM jobs WHERE id=? AND owner=? AND worker IS NOT NULL AND status='completed' AND payment='unpaid'",
        jid,
        u.id,
      );
      if (!job)
        return fail(
          409,
          'Tagihan hanya dapat dibuat oleh peserta setelah sesi latihan selesai dan belum dibayar.',
        );
      const existing = await this.one(
        'SELECT id,provider,mode,status,amount,platform_fee,total,reference,checkout_url,created,paid_at,settled_at FROM payments WHERE job_id=?',
        jid,
      );
      if (existing) return { payment: existing };
      const price = Number(job.price);
      if (!Number.isSafeInteger(price) || price < 1000)
        fail(409, 'Harga sesi latihan belum tercatat dengan benar.');
      const platformFee = Math.max(1000, Math.round(price * 0.05));
      const paymentId = id();
      const provider = midtransEnabled(this.env) ? 'midtrans' : 'sandbox';
      const mode =
        provider === 'midtrans' && midtransProduction(this.env)
          ? 'live'
          : 'sandbox';
      const reference =
        (provider === 'midtrans' ? 'BD-PAY-' : 'BD-SBX-') +
        now().toString(36).toUpperCase() +
        '-' +
        id().slice(0, 8).toUpperCase();
      let checkoutUrl: string | null = null;
      if (provider === 'midtrans') {
        const key = this.env.MIDTRANS_SERVER_KEY!.trim();
        const endpoint = midtransProduction(this.env)
          ? 'https://app.midtrans.com/snap/v1/transactions'
          : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'),
            ...(this.env.APP_URL
              ? {
                  'X-Override-Notification':
                    this.env.APP_URL.replace(/\/$/, '') +
                    '/api/payments/midtrans/webhook',
                }
              : {}),
          },
          body: JSON.stringify({
            transaction_details: {
              order_id: reference,
              gross_amount: price + platformFee,
            },
            item_details: [
              {
                id: jid,
                price,
                quantity: 1,
                name: 'Jasa mentor BantuSiap',
              },
              {
                id: 'platform-fee',
                price: platformFee,
                quantity: 1,
                name: 'Biaya layanan BantuSiap',
              },
            ],
            custom_field1: jid,
          }),
        });
        const payload = (await response.json().catch(() => ({}))) as Row;
        if (!response.ok || typeof payload.token !== 'string') {
          console.error(
            'Midtrans checkout creation failed',
            JSON.stringify({
              status: response.status,
              code: payload.error_messages,
            }),
          );
          fail(
            502,
            'Penyedia pembayaran belum dapat membuat tagihan. Coba lagi atau gunakan pembayaran langsung.',
          );
        }
        checkoutUrl = `${midtransProduction(this.env) ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com'}/snap/v2/vtweb/${encodeURIComponent(payload.token)}`;
      }
      await this.env.DB.batch([
        this.q(
          "INSERT INTO payments(id,job_id,payer,worker,provider,mode,status,amount,platform_fee,total,reference,checkout_url,created) VALUES (?,?,?,?,?,?, 'pending',?,?,?,?,?,?) ON CONFLICT(job_id) DO NOTHING",
          paymentId,
          jid,
          u.id,
          job.worker,
          provider,
          mode,
          price,
          platformFee,
          price + platformFee,
          reference,
          checkoutUrl,
          now(),
        ),
        this.q(
          "INSERT INTO events(id,job_id,actor,action,note,created) SELECT ?,p.job_id,?,'payment-invoice',?,? FROM payments p WHERE p.id=?",
          id(),
          u.id,
          provider === 'midtrans'
            ? 'Tagihan pembayaran Midtrans dibuat; menunggu pembayaran.'
            : 'Tagihan pembayaran sandbox dibuat',
          now(),
          paymentId,
        ),
      ]);
      return {
        payment: await this.one(
          'SELECT id,provider,mode,status,amount,platform_fee,total,reference,checkout_url,created,paid_at,settled_at FROM payments WHERE job_id=?',
          jid,
        ),
      };
    }
    if (action === 'payment-simulate') {
      if (this.env.PAYMENT_TEST_MODE !== 'true')
        fail(
          403,
          'Simulasi tidak aktif. Ganti tagihan untuk memakai tunai atau transfer.',
        );
      const jid = text(d.jobId, 'Sesi latihan');
      const token = id();
      const paidAt = now();
      const r = await this.env.DB.batch([
        this.q(
          "UPDATE jobs SET transition=?,payment='declared' WHERE id=? AND owner=? AND status='completed' AND payment='unpaid' AND EXISTS(SELECT 1 FROM payments p WHERE p.job_id=jobs.id AND p.payer=? AND p.mode='sandbox' AND p.status='pending')",
          token,
          jid,
          u.id,
          u.id,
        ),
        this.q(
          "UPDATE payments SET status='paid',paid_at=? WHERE job_id=? AND payer=? AND mode='sandbox' AND status='pending' AND EXISTS(SELECT 1 FROM jobs WHERE jobs.id=payments.job_id AND jobs.transition=?)",
          paidAt,
          jid,
          u.id,
          token,
        ),
        this.q(
          "INSERT INTO events(id,job_id,actor,action,note,created) SELECT ?,id,?,'payment-simulated','Pembayaran sandbox berhasil disimulasikan; tidak ada uang nyata',? FROM jobs WHERE id=? AND transition=?",
          id(),
          u.id,
          paidAt,
          jid,
          token,
        ),
      ]);
      if (!r[0].meta.changes)
        fail(409, 'Tagihan sandbox tidak ditemukan atau sudah diproses.');
      return {
        payment: await this.one(
          'SELECT id,provider,mode,status,amount,platform_fee,total,reference,checkout_url,created,paid_at,settled_at FROM payments WHERE job_id=?',
          jid,
        ),
      };
    }
    if (action === 'received') {
      const jid = text(d.jobId, 'Sesi latihan');
      const payment = await this.one(
        "SELECT id,provider FROM payments WHERE job_id=? AND mode IN ('sandbox','live','offline') AND status='paid'",
        jid,
      );
      if (payment) {
        const token = id();
        const settledAt = now();
        const methodNote =
          payment.provider === 'cash'
            ? 'Mentor mengonfirmasi pembayaran tunai diterima'
            : payment.provider === 'transfer'
              ? 'Mentor mengonfirmasi transfer atau QRIS manual diterima'
              : payment.provider === 'midtrans'
                ? 'Mentor mengonfirmasi pembayaran melalui penyedia telah diterima'
                : 'Mentor mengonfirmasi saldo sandbox diterima; tidak ada uang nyata';
        const r = await this.env.DB.batch([
          this.q(
            "UPDATE jobs SET transition=?,payment='received' WHERE id=? AND worker=? AND status='completed' AND payment='declared' AND EXISTS(SELECT 1 FROM payments p WHERE p.job_id=jobs.id AND p.mode IN ('sandbox','live','offline') AND p.status='paid')",
            token,
            jid,
            u.id,
          ),
          this.q(
            "UPDATE payments SET status='settled',settled_at=? WHERE job_id=? AND mode IN ('sandbox','live','offline') AND status='paid' AND EXISTS(SELECT 1 FROM jobs WHERE jobs.id=payments.job_id AND jobs.transition=?)",
            settledAt,
            jid,
            token,
          ),
          this.q(
            "INSERT INTO events(id,job_id,actor,action,note,created) SELECT ?,id,?,'received',?,? FROM jobs WHERE id=? AND transition=?",
            id(),
            u.id,
            methodNote,
            settledAt,
            jid,
            token,
          ),
        ]);
        if (!r[0].meta.changes)
          fail(409, 'Pembayaran belum dapat dikonfirmasi.');
        return;
      }
      await this.transition(
        jid,
        u,
        'received',
        'Mentor mengonfirmasi uang diterima',
        "UPDATE jobs SET transition=?,payment='received' WHERE id=? AND worker=? AND status='completed' AND payment='declared'",
        [jid, u.id],
      );
      return;
    }
    if (action === 'paid') {
      const jid = text(d.jobId, 'Sesi latihan');
      const method =
        d.method === 'transfer'
          ? 'transfer'
          : d.method === 'cash' || d.method === undefined
            ? 'cash'
            : fail(400, 'Metode pembayaran langsung tidak didukung.');
      const paymentId = id();
      const paymentReference =
        (method === 'cash' ? 'BD-CASH-' : 'BD-TRF-') +
        now().toString(36).toUpperCase() +
        '-' +
        id().slice(0, 8).toUpperCase();
      const paidAt = now();
      const token = id();
      const note =
        method === 'cash'
          ? 'Peserta menyatakan pembayaran tunai sudah diserahkan kepada mentor'
          : 'Peserta menyatakan transfer atau QRIS manual sudah dilakukan';
      const r = await this.env.DB.batch([
        this.q(
          "UPDATE jobs SET transition=?,payment='declared' WHERE id=? AND owner=? AND worker IS NOT NULL AND status='completed' AND payment='unpaid' AND NOT EXISTS(SELECT 1 FROM payments WHERE job_id=jobs.id AND status IN ('pending','paid'))",
          token,
          jid,
          u.id,
        ),
        this.q(
          "INSERT INTO payments(id,job_id,payer,worker,provider,mode,status,amount,platform_fee,total,reference,checkout_url,created,paid_at) SELECT ?,id,owner,worker,?,'offline','paid',price,0,price,?,NULL,?,? FROM jobs WHERE id=? AND transition=?",
          paymentId,
          method,
          paymentReference,
          paidAt,
          paidAt,
          jid,
          token,
        ),
        this.q(
          "INSERT INTO events(id,job_id,actor,action,note,created) SELECT ?,id,?,'paid',?,? FROM jobs WHERE id=? AND transition=?",
          id(),
          u.id,
          note,
          paidAt,
          jid,
          token,
        ),
      ]);
      if (!r[0].meta.changes)
        fail(
          409,
          'Pembayaran belum dapat dicatat. Pastikan sesi latihan selesai dan belum ada tagihan lain.',
        );
      return {
        payment: await this.one(
          'SELECT id,provider,mode,status,amount,platform_fee,total,reference,checkout_url,created,paid_at,settled_at FROM payments WHERE job_id=?',
          jid,
        ),
      };
    }
    if (action === 'message') {
      const oid = text(d.offerId, 'Penawaran');
      await this.thread(oid, u);
      await this.q(
        'INSERT INTO messages(id,offer_id,sender,body,created) VALUES (?,?,?,?,?)',
        id(),
        oid,
        u.id,
        text(d.body, 'Pesan', 1, 2000),
        now(),
      ).run();
      return;
    }
    if (action === 'review') {
      const jid = text(d.jobId, 'Sesi latihan'),
        rating = Number(d.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5)
        fail(400, 'Nilai ulasan harus 1–5.');
      const r = await this.q(
        "INSERT INTO reviews(id,job_id,author,target,rating,body,created) SELECT ?,id,?,CASE WHEN owner=? THEN worker ELSE owner END,?,?,? FROM jobs WHERE id=? AND status='completed' AND (owner=? OR worker=?) ON CONFLICT(job_id,author) DO NOTHING",
        id(),
        u.id,
        u.id,
        rating,
        text(d.body, 'Ulasan', 3, 1000),
        now(),
        jid,
        u.id,
        u.id,
      ).run();
      if (!r.meta.changes)
        fail(409, 'Ulasan sudah ada atau sesi latihan belum selesai.');
      return;
    }
    if (action === 'report') {
      await this.rate('report:' + u.id, 5, 3600000);
      const jid = text(d.jobId, 'Sesi latihan');
      if (!(await this.one('SELECT id FROM jobs WHERE id=?', jid)))
        fail(404, 'Sesi latihan tidak ditemukan.');
      await this.q(
        'INSERT INTO reports(id,job_id,author,reason,created) VALUES (?,?,?,?,?)',
        id(),
        jid,
        u.id,
        text(d.reason, 'Laporan', 10, 2000),
        now(),
      ).run();
      return;
    }
    if (action === 'admin-user') {
      this.admin(u);
      const uid = text(d.userId, 'Pengguna'),
        decision = text(d.decision, 'Keputusan'),
        note = text(d.note, 'Catatan pemeriksaan', 10, 2000);
      const target = await this.one('SELECT * FROM users WHERE id=?', uid);
      if (!target) fail(404, 'Pengguna tidak ditemukan.');
      let stmt: DatabaseStatement;
      if (['verified', 'rejected'].includes(decision)) {
        if (target!.verification !== 'pending')
          fail(409, 'Pengguna belum mengajukan pemeriksaan.');
        stmt = this.q(
          'UPDATE users SET verification=?,verification_note=? WHERE id=?',
          decision,
          note,
          uid,
        );
      } else if (['suspend', 'restore'].includes(decision)) {
        if (uid === u.id || target!.role === 'admin')
          fail(403, 'Akun pengelola tidak dapat dinonaktifkan dari menu ini.');
        stmt = this.q(
          'UPDATE users SET suspended=? WHERE id=?',
          decision === 'suspend' ? 1 : 0,
          uid,
        );
      } else return fail(400, 'Keputusan tidak valid.');
      const statements = [
        stmt,
        this.q(
          'INSERT INTO admin_log(id,actor,target,action,note,created) VALUES (?,?,?,?,?,?)',
          id(),
          u.id,
          uid,
          decision,
          note,
          now(),
        ),
      ];
      if (decision === 'suspend')
        statements.push(this.q('DELETE FROM sessions WHERE user_id=?', uid));
      await this.env.DB.batch(statements);
      return;
    }
    if (action === 'admin-report') {
      this.admin(u);
      const rid = text(d.reportId, 'Laporan'),
        resolution = text(d.resolution, 'Hasil penanganan', 10, 2000);
      const report = await this.one(
        "SELECT * FROM reports WHERE id=? AND status='open'",
        rid,
      );
      if (!report) fail(409, 'Laporan tidak ditemukan atau sudah ditutup.');
      await this.env.DB.batch([
        this.q(
          "UPDATE reports SET status='resolved',resolution=? WHERE id=?",
          resolution,
          rid,
        ),
        this.q(
          'INSERT INTO admin_log(id,actor,target,action,note,created) VALUES (?,?,?,?,?,?)',
          id(),
          u.id,
          rid,
          'resolve-report',
          resolution,
          now(),
        ),
      ]);
      return;
    }
    if (action === 'admin-cancel') {
      this.admin(u);
      const jid = text(d.jobId, 'Sesi latihan'),
        note = text(d.note, 'Alasan dan kesepakatan pembatalan', 10, 2000);
      await this.transition(
        jid,
        u,
        action,
        note,
        "UPDATE jobs SET transition=?,status='cancelled' WHERE id=? AND status IN ('agreed','working','submitted')",
        [jid],
      );
      return;
    }
    fail(404, 'Tindakan tidak ditemukan.');
  }
}
