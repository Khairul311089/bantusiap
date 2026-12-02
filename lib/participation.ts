import { createHash, randomUUID } from 'node:crypto';
import { AppError, type Service, type User } from './service.ts';
import { DatabaseConflictError } from './database-conflict.ts';
import { TERMS_VERSION, TERMS_TEXT, SUPPORT_DESTINATION } from './terms.ts';
export const hashDocument = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const required = (value: unknown, label: string, min = 1, max = 2000) => {
  if (
    typeof value !== 'string' ||
    value.trim().length < min ||
    value.trim().length > max
  )
    throw new AppError(400, `${label} belum lengkap.`);
  return value.trim();
};
const assent = (d: Record<string, unknown>) => {
  if (d.accepted !== true || d.version !== TERMS_VERSION)
    throw new AppError(400, 'Baca dan setujui versi aturan yang ditampilkan.');
};
export async function consent(s: Service, u: User) {
  return s.one(
    'SELECT version,accepted_at,signed_name FROM legal_consents WHERE user_id=? AND version=?',
    u.id,
    TERMS_VERSION,
  );
}
export async function requireConsent(s: Service, u: User) {
  if (!(await consent(s, u)))
    throw new AppError(
      403,
      'Baca dan setujui aturan partisipasi terbaru terlebih dahulu.',
    );
}
export async function readParticipation(s: Service, u: User, url: URL) {
  const job = url.searchParams.get('job');
  if (job) return jobAgreement(s, u, job);
  const admin = url.searchParams.get('admin') === '1';
  if (admin) s.admin(u);
  return {
    consent: await consent(s, u),
    appointments: await s.all(
      `SELECT a.*,u.name,u.phone,u.verification AS account_verification,u.suspended AS account_suspended FROM verification_appointments a JOIN users u ON u.id=a.user_id ${admin ? '' : 'WHERE a.user_id=?'} ORDER BY CASE WHEN a.status IN ('requested','confirmed') THEN 0 ELSE 1 END,a.created DESC LIMIT 100`,
      ...(admin ? [] : [u.id]),
    ),
    support: await s.all(
      `SELECT p.*,u.name FROM support_records p JOIN users u ON u.id=p.user_id ${admin ? '' : 'WHERE p.user_id=?'} ORDER BY CASE WHEN p.status='reported' THEN 0 ELSE 1 END,p.created DESC LIMIT 100`,
      ...(admin ? [] : [u.id]),
    ),
  };
}
export async function acceptConsent(
  s: Service,
  u: User,
  d: Record<string, unknown>,
) {
  assent(d);
  if (d.adult !== true)
    throw new AppError(400, 'Pengguna harus berusia minimal 18 tahun.');
  await s
    .q(
      'INSERT INTO legal_consents(user_id,version,document_hash,document_text,signed_name,accepted_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,version) DO NOTHING',
      u.id,
      TERMS_VERSION,
      hashDocument(TERMS_TEXT),
      TERMS_TEXT,
      u.name,
      Date.now(),
    )
    .run();
}
export async function jobAgreement(s: Service, u: User, jobId: string) {
  const j = await s.one(
    'SELECT j.*,a.name owner_name,b.name worker_name FROM jobs j JOIN users a ON a.id=j.owner LEFT JOIN users b ON b.id=j.worker WHERE j.id=?',
    jobId,
  );
  if (!j) throw new AppError(404, 'Sesi latihan tidak ditemukan.');
  if (u.id !== j.owner && u.id !== j.worker && u.role !== 'admin')
    throw new AppError(403, 'Dokumen hanya untuk pihak terkait dan pengelola.');
  if (!j.worker) throw new AppError(409, 'Pilih mentor terlebih dahulu.');
  const saved = await s.one(
    'SELECT * FROM job_agreements WHERE job_id=?',
    jobId,
  );
  const body = `KESEPAKATAN PEKERJAAN BANTUSIAP\nNomor sesi latihan: ${j.id}\nPeserta: ${j.owner_name}\nMentor: ${j.worker_name}\nSesi latihan: ${j.title}\nTugas: ${j.description}\nWilayah: ${j.area}\nLokasi: ${j.address}\nJadwal: ${j.schedule}\nHarga disepakati: Rp${j.price}\nPembayaran langsung: kepada mentor setelah hasil diterima. Biaya layanan langsung Rp0. Perubahan tugas, waktu, harga, atau cara bayar harus disepakati kedua pihak dan dicatat.\n\n${TERMS_TEXT}`;
  const document = saved || {
    job_id: j.id,
    owner_id: j.owner,
    worker_id: j.worker,
    document_text: body,
    document_hash: hashDocument(body),
    version: TERMS_VERSION,
  };
  return {
    document,
    jobStatus: j.status,
    documentSaved: Boolean(saved),
    signatures: await s.all(
      'SELECT user_id,signed_name,accepted_at,document_hash FROM agreement_signatures WHERE job_id=?',
      jobId,
    ),
    canSign:
      j.status === 'agreed' &&
      u.verification === 'verified' &&
      (u.id === j.owner || u.id === j.worker),
  };
}
export async function assertCanStart(s: Service, u: User, jobId: string) {
  const a = await jobAgreement(s, u, jobId);
  if (
    a.signatures.filter(
      (x) =>
        x.document_hash === a.document.document_hash &&
        [a.document.owner_id, a.document.worker_id].includes(x.user_id),
    ).length !== 2
  )
    throw new AppError(
      409,
      'Peserta dan mentor perlu menyetujui dokumen kesepakatan sebelum mulai.',
    );
}
export async function authorizeParticipationMutation(
  s: Service,
  u: User,
  d: Record<string, unknown>,
) {
  if (
    ['job-create', 'offer', 'accept', 'verify-request'].includes(
      String(d.action),
    )
  )
    await requireConsent(s, u);
  if (d.action === 'start')
    await assertCanStart(s, u, required(d.jobId, 'Sesi latihan'));
  if (d.action === 'admin-user' && d.decision === 'verified') {
    s.admin(u);
    const latest = await s.one(
      'SELECT status FROM verification_appointments WHERE user_id=? ORDER BY created DESC,id DESC LIMIT 1',
      required(d.userId, 'Pengguna'),
    );
    if (latest?.status !== 'completed')
      throw new AppError(
        409,
        'Selesaikan dan catat pertemuan pemeriksaan terlebih dahulu.',
      );
  }
}
export async function participationAction(
  s: Service,
  u: User,
  d: Record<string, unknown>,
) {
  await s.rate('participation:' + u.id, 30, 60000);
  if (d.action === 'consent') {
    await acceptConsent(s, u, d);
    return;
  }
  if (d.action === 'sign') {
    await requireConsent(s, u);
    const jobId = required(d.jobId, 'Sesi latihan'),
      a = await jobAgreement(s, u, jobId);
    if (d.accepted !== true || d.version !== a.document.version)
      throw new AppError(
        400,
        'Baca dan setujui versi dokumen yang ditampilkan.',
      );
    if (u.verification !== 'verified')
      throw new AppError(
        403,
        'Identitas perlu diperiksa sebelum menyetujui sesi latihan.',
      );
    if (!a.canSign)
      throw new AppError(409, 'Dokumen tidak dapat disetujui pada status ini.');
    const name = required(d.name, 'Nama penanda tangan', 2, 100);
    if (name.toLocaleLowerCase() !== u.name.trim().toLocaleLowerCase())
      throw new AppError(400, 'Ketik nama sesuai profil Anda.');
    if (d.hash !== a.document.document_hash)
      throw new AppError(
        409,
        'Isi dokumen berubah. Baca ulang sebelum menyetujui.',
      );
    const t = Date.now(),
      x = a.document;
    await s.env.DB.batch([
      s.q(
        "INSERT INTO job_agreements(job_id,owner_id,worker_id,document_hash,document_text,version,created) SELECT id,owner,worker,?,?,?,? FROM jobs WHERE id=? AND status='agreed' AND owner=? AND worker=? ON CONFLICT(job_id) DO NOTHING",
        x.document_hash,
        x.document_text,
        x.version,
        t,
        jobId,
        x.owner_id,
        x.worker_id,
      ),
      s.q(
        "INSERT INTO agreement_signatures(job_id,user_id,document_hash,signed_name,accepted_at) SELECT a.job_id,?,a.document_hash,?,? FROM job_agreements a JOIN jobs j ON j.id=a.job_id WHERE a.job_id=? AND a.document_hash=? AND j.status='agreed' AND (a.owner_id=? OR a.worker_id=?) ON CONFLICT(job_id,user_id) DO NOTHING",
        u.id,
        name,
        t,
        jobId,
        d.hash,
        u.id,
        u.id,
      ),
    ]);
    const signed = await s.one(
      'SELECT document_hash FROM agreement_signatures WHERE job_id=? AND user_id=?',
      jobId,
      u.id,
    );
    if (signed?.document_hash !== d.hash)
      throw new AppError(409, 'Kesepakatan berubah. Muat ulang dokumen.');
    return;
  }
  if (d.action === 'appointment-request') {
    await requireConsent(s, u);
    if (!u.phone || !u.area)
      throw new AppError(
        400,
        'Simpan wilayah dan nomor WhatsApp di profil terlebih dahulu.',
      );
    if (u.verification === 'verified')
      throw new AppError(409, 'Akun Anda sudah diperiksa.');
    const when = Number(d.when),
      t = Date.now();
    if (
      !Number.isFinite(when) ||
      when < t + 15 * 60000 ||
      when > t + 30 * 86400000
    )
      throw new AppError(
        400,
        'Pilih waktu mulai 15 menit hingga 30 hari ke depan.',
      );
    if (!['meet', 'call'].includes(String(d.method)))
      throw new AppError(400, 'Pilih cara pertemuan.');
    const note = required(d.note, 'Referensi dan lokasi/pertemuan', 10, 1000);
    if (
      await s.one(
        "SELECT id FROM verification_appointments WHERE user_id=? AND status IN ('requested','confirmed')",
        u.id,
      )
    )
      throw new AppError(
        409,
        'Masih ada janji aktif. Batalkan dahulu untuk mengganti jadwal.',
      );
    await s.env.DB.batch([
      s.q(
        "INSERT INTO verification_appointments(id,user_id,requested_at,method,note,status,created,updated) VALUES (?,?,?,?,?,'requested',?,?)",
        randomUUID(),
        u.id,
        when,
        d.method,
        note,
        t,
        t,
      ),
      s.q(
        "UPDATE users SET verification='pending',verification_note=? WHERE id=? AND verification<>'verified'",
        'Janji pemeriksaan diajukan. Tunggu konfirmasi pengelola.',
        u.id,
      ),
    ]);
    return;
  }
  if (d.action === 'appointment-cancel') {
    const r = await s
      .q(
        "UPDATE verification_appointments SET status='cancelled',updated=? WHERE id=? AND user_id=? AND status IN ('requested','confirmed')",
        Date.now(),
        required(d.id, 'Janji'),
        u.id,
      )
      .run();
    if (!r.meta.changes)
      throw new AppError(409, 'Janji tidak dapat dibatalkan.');
    return;
  }
  if (d.action === 'appointment-review') {
    s.admin(u);
    const decision = String(d.decision),
      note = required(d.note, 'Catatan pengelola', 10, 1000),
      t = Date.now();
    if (!['confirmed', 'completed', 'cancelled', 'verified'].includes(decision))
      throw new AppError(400, 'Keputusan tidak valid.');
    const a = await s.one(
      'SELECT * FROM verification_appointments WHERE id=?',
      required(d.id, 'Janji'),
    );
    if (decision === 'verified') {
      if (d.identityConfirmed !== true)
        throw new AppError(
          400,
          'Konfirmasikan bahwa pemeriksaan identitas sudah dilakukan dan hasilnya sesuai.',
        );
      if (!a || !['confirmed', 'completed'].includes(a.status))
        throw new AppError(
          409,
          'Konfirmasikan jadwal dan lakukan pemeriksaan terlebih dahulu.',
        );
      // Account activation, meeting completion and their audit records must
      // succeed together. Stale decisions or suspended accounts roll back.
      try {
        await s.env.DB.batch(
          [
            s.q(
              "UPDATE users SET verification='verified',verification_note=? WHERE id=? AND verification='pending' AND suspended=0 AND EXISTS (SELECT 1 FROM verification_appointments a WHERE a.id=? AND a.user_id=users.id AND a.status=? AND a.id=(SELECT latest.id FROM verification_appointments latest WHERE latest.user_id=users.id ORDER BY latest.created DESC,latest.id DESC LIMIT 1))",
              note,
              a.user_id,
              a.id,
              a.status,
            ),
            s.q(
              "UPDATE verification_appointments SET status='completed',admin_note=?,updated=? WHERE id=? AND status=?",
              note,
              t,
              a.id,
              a.status,
            ),
            s.q(
              'INSERT INTO admin_log(id,actor,action,target,note,created) VALUES (?,?,?,?,?,?)',
              randomUUID(),
              u.id,
              'appointment-completed-verified',
              a.id,
              note,
              t,
            ),
            s.q(
              'INSERT INTO admin_log(id,actor,action,target,note,created) VALUES (?,?,?,?,?,?)',
              randomUUID(),
              u.id,
              'verified',
              a.user_id,
              note,
              t,
            ),
          ],
          [1, 1, 1, 1],
        );
      } catch (e) {
        if (e instanceof DatabaseConflictError)
          throw new AppError(
            409,
            'Akun atau janji sudah berubah, bukan pengajuan terbaru, atau akun sedang dinonaktifkan. Muat ulang antrean.',
          );
        throw e;
      }
      return;
    }
    if (
      !a ||
      !['requested', 'confirmed'].includes(a.status) ||
      (decision === 'completed' && a.status !== 'confirmed')
    )
      throw new AppError(409, 'Status janji berubah.');
    const when = decision === 'confirmed' ? Number(d.when) : a.scheduled_at;
    if (
      decision === 'confirmed' &&
      (!Number.isFinite(when) || when < t || when > t + 30 * 86400000)
    )
      throw new AppError(400, 'Jadwal konfirmasi tidak valid.');
    const token = randomUUID();
    const results = await s.env.DB.batch([
      s.q(
        'UPDATE verification_appointments SET status=?,scheduled_at=?,admin_note=?,updated=? WHERE id=? AND status=?',
        decision,
        when,
        note,
        t,
        a.id,
        a.status,
      ),
      s.q(
        'INSERT INTO admin_log(id,actor,action,target,note,created) SELECT ?,?,?,?,?,? FROM verification_appointments WHERE id=? AND status=? AND updated=? AND admin_note=?',
        token,
        u.id,
        'appointment-' + decision,
        a.id,
        note,
        t,
        a.id,
        decision,
        t,
        note,
      ),
    ]);
    if (!results[0].meta.changes)
      throw new AppError(409, 'Status janji berubah. Muat ulang antrean.');
    return;
  }
  if (d.action === 'support-report') {
    if (d.accepted !== true)
      throw new AppError(
        400,
        'Konfirmasikan bahwa dukungan sukarela telah dikirim.',
      );
    if (!SUPPORT_DESTINATION.wallets.includes(String(d.wallet)))
      throw new AppError(400, 'Pilih DANA atau OVO.');
    const amount = Number(d.amount);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000000)
      throw new AppError(400, 'Nominal tidak valid.');
    const ref = required(d.reference, 'Nomor referensi transaksi', 5, 100);
    if (
      await s.one(
        'SELECT id FROM support_records WHERE wallet=? AND reference=?',
        d.wallet,
        ref,
      )
    )
      throw new AppError(409, 'Referensi sudah dicatat.');
    await s
      .q(
        "INSERT INTO support_records(id,user_id,wallet,amount,reference,status,created) VALUES (?,?,?,?,?,'reported',?)",
        randomUUID(),
        u.id,
        d.wallet,
        amount,
        ref,
        Date.now(),
      )
      .run();
    return;
  }
  if (d.action === 'support-review') {
    s.admin(u);
    const decision = String(d.decision);
    if (!['confirmed', 'rejected'].includes(decision))
      throw new AppError(400, 'Keputusan tidak valid.');
    const r = await s
      .q(
        "UPDATE support_records SET status=?,admin_note=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status='reported'",
        decision,
        required(d.note, 'Catatan pemeriksaan', 5, 1000),
        u.id,
        Date.now(),
        required(d.id, 'Dukungan'),
      )
      .run();
    if (!r.meta.changes) throw new AppError(409, 'Catatan sudah diproses.');
    return;
  }
  throw new AppError(400, 'Tindakan tidak dikenal.');
}
