'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { TERMS_VERSION } from '../lib/terms';
type Account = {
  id: string;
  name: string;
  role?: string;
  verification?: string;
  phone?: string | null;
  area?: string;
};
type Appointment = {
  id: string;
  name: string;
  phone: string;
  requested_at: number;
  scheduled_at: number | null;
  method: string;
  note: string;
  admin_note: string;
  status: string;
  account_verification?: string;
  account_suspended?: number;
};
type Support = {
  id: string;
  name: string;
  wallet: string;
  amount: number;
  reference: string;
  status: string;
  admin_note: string;
};
type Signature = { user_id: string; signed_name: string; accepted_at: number };
type ParticipationData = {
  consent: { version: string } | null;
  appointments: Appointment[];
  support: Support[];
  document: {
    job_id: string;
    owner_id: string;
    worker_id: string;
    document_text: string;
    document_hash: string;
    version: string;
  };
  signatures: Signature[];
  canSign: boolean;
  jobStatus: string;
  documentSaved: boolean;
};
const formText = (d: FormData, name: string) => {
  const value = d.get(name);
  return typeof value === 'string' ? value : '';
};
const time = (n: number) =>
  new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(n) + ' WIB';
const label: Record<string, string> = {
  requested: 'Menunggu konfirmasi jadwal',
  confirmed: 'Dikonfirmasi',
  completed: 'Pertemuan selesai',
  cancelled: 'Dibatalkan',
  reported: 'Menunggu pemeriksaan dana',
  rejected: 'Belum cocok dengan dana masuk',
};
function useParticipation(query = '') {
  const [data, setData] = useState<ParticipationData | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const r = await fetch('/api/participation' + query, {
          signal,
          cache: 'no-store',
        }),
        d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setData(d);
      setError('');
    },
    [query],
  );
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(() => {
      void load(c.signal).catch((e: Error) => {
        if (!c.signal.aborted) setError(e.message);
      });
    }, 0);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [load]);
  const run = async (
    payload: Record<string, unknown>,
    success = 'Catatan berhasil disimpan.',
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch('/api/participation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setNotice(success);
      await load().catch(() =>
        setError(
          'Catatan tersimpan, tetapi tampilan belum diperbarui. Muat ulang halaman.',
        ),
      );
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Coba kembali.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const reload = async () => {
    setBusy(true);
    try {
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };
  return { data, error, busy, notice, run, load, reload };
}
function Messages({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <output className="success">{notice}</output>}
    </>
  );
}
export function TermsChecks() {
  return (
    <div className="consent-checks">
      <input type="hidden" name="version" value={TERMS_VERSION} />
      <label>
        <input type="checkbox" name="adult" value="yes" required />
        Saya berusia minimal 18 tahun dan menggunakan identitas sendiri.
      </label>
      <label>
        <input type="checkbox" name="accepted" value="yes" required />
        <span>
          Saya membaca dan menyetujui{' '}
          <a href="/syarat-ketentuan" target="_blank" rel="noreferrer">
            syarat partisipasi
          </a>{' '}
          serta{' '}
          <a href="/kebijakan-privasi" target="_blank" rel="noreferrer">
            kebijakan privasi
          </a>
          . Versi {TERMS_VERSION}.
        </span>
      </label>
    </div>
  );
}
export function RegistrationForm() {
  return (
    <form method="post" action="/auth/google" target="_top">
      <p>
        Peserta wajib membayar sesuai kesepakatan; mentor wajib menjalankan
        tugas yang disepakati. BantuSiap membantu mempertemukan dan mencatat,
        serta menangani laporan sesuai perannya.
      </p>
      <TermsChecks />
      <button type="submit" className="primary full google-login">
        Setuju dan lanjutkan dengan Google
      </button>
    </form>
  );
}
export function ConsentPanel({ user }: { user: Account }) {
  const p = useParticipation();
  if (p.data?.consent) return null;
  return (
    <section
      className="panel participation-panel"
      aria-label="Persetujuan aturan"
    >
      <h2>Aturan yang jelas, saling bertanggung jawab</h2>
      <p>
        {user.name}, baca dan setujui aturan terbaru sebelum memasang kebutuhan,
        menawar, atau mengajukan pemeriksaan. Profil, bantuan, dan riwayat tetap
        dapat diakses.
      </p>
      <Messages {...p} />
      {p.data && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void p.run({
              action: 'consent',
              accepted: true,
              adult: true,
              version: TERMS_VERSION,
            });
          }}
        >
          <TermsChecks />
          <button disabled={p.busy} className="primary">
            Simpan persetujuan
          </button>
        </form>
      )}
    </section>
  );
}
export function AppointmentPanel({
  user,
  onEditProfile,
  onChanged,
}: {
  user: Account;
  onEditProfile: () => void;
  onChanged: () => void;
}) {
  const p = useParticipation(),
    active = p.data?.appointments?.some((a: Appointment) =>
      ['requested', 'confirmed'].includes(a.status),
    );
  return (
    <section
      className="panel participation-panel"
      aria-label="Janji verifikasi"
    >
      <h2>
        {active
          ? 'Jadwal dan hasil pemeriksaan'
          : 'Ajukan pemeriksaan identitas'}
      </h2>
      <p>
        Ajukan waktu yang sesuai. Pengelola mengonfirmasi waktu dan cara
        pertemuan di sini. Semua jadwal ditampilkan dalam WIB. Datang sesuai
        konfirmasi; jangan kirim foto KTP, PIN, atau OTP.
      </p>
      <Messages {...p} />
      {p.data?.appointments?.map((a: Appointment) => (
        <article className="participation-item" key={a.id}>
          <strong>{label[a.status]}</strong>
          <p>
            Usulan: {time(a.requested_at)} ·{' '}
            {a.method === 'meet' ? 'Pertemuan langsung' : 'Panggilan'}
          </p>
          {a.scheduled_at && <p>Jadwal disepakati: {time(a.scheduled_at)}</p>}
          <p>{a.note}</p>
          {a.admin_note && <p>Pengelola: {a.admin_note}</p>}
          {['requested', 'confirmed'].includes(a.status) && (
            <button
              disabled={p.busy}
              onClick={() => {
                if (window.confirm('Batalkan janji ini?'))
                  void p
                    .run({ action: 'appointment-cancel', id: a.id })
                    .then((saved) => {
                      if (saved) onChanged();
                    });
              }}
            >
              Batalkan janji
            </button>
          )}
        </article>
      ))}
      {p.data &&
        !active &&
        user.verification !== 'verified' &&
        (!user.phone || !user.area) && (
          <div className="callout">
            <p>
              Lengkapi wilayah dan nomor WhatsApp di profil terlebih dahulu.
            </p>
            <button onClick={onEditProfile}>Lengkapi data diri</button>
          </div>
        )}
      {p.data && !p.data.consent && (
        <div className="callout">
          <p>
            Setujui aturan partisipasi di bagian atas halaman, lalu muat ulang
            jadwal.
          </p>
          <button disabled={p.busy} onClick={() => void p.reload()}>
            Perbarui setelah menyetujui
          </button>
        </div>
      )}
      {p.error && (
        <button disabled={p.busy} onClick={() => void p.reload()}>
          Coba muat jadwal lagi
        </button>
      )}
      {p.data &&
        !active &&
        user.verification !== 'verified' &&
        user.phone &&
        user.area &&
        p.data.consent && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void p
                .run({
                  action: 'appointment-request',
                  when: Date.parse(formText(d, 'when') + '+07:00'),
                  method: d.get('method'),
                  note: d.get('note'),
                })
                .then((saved) => {
                  if (saved) onChanged();
                });
            }}
          >
            <label>
              Waktu yang diusulkan (WIB)
              <input name="when" type="datetime-local" required />
            </label>
            <label>
              Cara pertemuan
              <select name="method">
                <option value="meet">Bertemu langsung</option>
                <option value="call">Panggilan</option>
              </select>
            </label>
            <label>
              Tempat atau cara menghubungi Anda
              <textarea
                name="note"
                placeholder="Contoh: Panggilan WhatsApp setelah pukul 16.00. Saya tinggal di Kopelma Darussalam."
                required
                minLength={10}
                maxLength={1000}
              />
            </label>
            <button className="primary" disabled={p.busy}>
              Ajukan janji verifikasi
            </button>
          </form>
        )}
      <p className="small muted">
        Pertemuan selesai belum berarti identitas disetujui. Hasil pemeriksaan
        tampil pada status akun.
      </p>
    </section>
  );
}
function downloadAgreement(data: ParticipationData) {
  const escape = (s: unknown) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c]!,
    );
  const doc = data.document,
    sigs = data.signatures,
    body = `<!doctype html><html lang="id"><meta charset="utf-8"><title>Kesepakatan BantuSiap</title><style>body{font:16px/1.6 sans-serif;max-width:850px;margin:32px auto;padding:20px}pre{white-space:pre-wrap;font:inherit}section{border:1px solid #ccc;padding:16px;margin:16px 0}</style><h1>${data.documentSaved ? 'Kesepakatan BantuSiap' : 'Ringkasan sesi latihan — persetujuan belum tersimpan'}</h1><p>${sigs.length === 2 ? 'Kedua pihak sudah menyetujui' : 'Persetujuan belum lengkap'}</p><pre>${escape(doc.document_text)}</pre>${[
      doc.owner_id,
      doc.worker_id,
    ]
      .map((id: string, i: number) => {
        const s = sigs.find((v: Signature) => v.user_id === id);
        return `<section><b>${i === 0 ? 'Peserta' : 'Mentor'}</b><p>${s ? escape(s.signed_name) + ' — ' + escape(time(s.accepted_at)) : 'Belum ada persetujuan tercatat'}</p></section>`;
      })
      .join(
        '',
      )}<p>Sidik dokumen SHA-256: ${escape(doc.document_hash)}</p><p>Catatan persetujuan akun, bukan tanda tangan elektronik tersertifikasi. Gunakan menu Cetak pada browser untuk menyimpan PDF.</p></html>`;
  const url = URL.createObjectURL(new Blob([body], { type: 'text/html' })),
    a = document.createElement('a');
  a.href = url;
  a.download = `kesepakatan-${doc.job_id}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function AgreementPanel({
  user,
  jobId,
}: {
  user: Account;
  jobId: string;
}) {
  const p = useParticipation('?job=' + encodeURIComponent(jobId));
  const loadAgreement = p.load;
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void loadAgreement().catch(() => {});
    }, 15000);
    return () => clearInterval(timer);
  }, [loadAgreement]);
  const closed =
    p.data && ['completed', 'cancelled', 'disputed'].includes(p.data.jobStatus);
  const participant =
    p.data &&
    [p.data.document.owner_id, p.data.document.worker_id].includes(user.id);
  const signed = p.data?.signatures?.some(
    (x: Signature) => x.user_id === user.id,
  );
  return (
    <section
      className="panel participation-panel"
      aria-label="Dokumen kesepakatan"
    >
      <h2>
        {closed ? 'Catatan kesepakatan sesi latihan' : 'Kesepakatan kedua pihak'}
      </h2>
      <Messages {...p} />
      {p.data && (
        <>
          <p>
            {p.data.signatures.length} dari 2 persetujuan tercatat.
            {closed
              ? ' Sesi latihan ini sudah ditutup. Persetujuan baru tidak dapat ditambahkan.'
              : ['working', 'submitted'].includes(p.data.jobStatus)
                ? ' Sesi latihan sedang berjalan. Dokumen ditampilkan sebagai catatan.'
                : ' Peserta dan mentor menyetujui dari akun masing-masing sebelum sesi latihan dimulai.'}
          </p>
          <details className="agreement-record" open={!closed}>
            <summary>
              {closed
                ? 'Lihat catatan persetujuan dan dokumen'
                : 'Dokumen dan persetujuan'}
            </summary>
            {closed && p.data.signatures.length < 2 && (
              <p className="callout">
                Catatan persetujuan pada sesi latihan ini belum lengkap. Ini
                berbeda dari verifikasi identitas akun. Status selesai tidak
                otomatis menjadi bukti persetujuan; pengelola dapat memeriksa
                riwayat jika diperlukan.
              </p>
            )}
            {!participant && (
              <p className="callout">
                Anda membuka sebagai pengelola. Hanya peserta dan mentor
                terkait yang dapat memberikan persetujuan.
              </p>
            )}
            {participant && !closed && p.data.jobStatus === 'agreed' && (
              <p className="callout">
                {signed
                  ? 'Persetujuan Anda sudah tercatat. Jika pihak lainnya belum menyetujui, minta ia membuka sesi latihan ini dari Aktivitas saya.'
                  : user.verification !== 'verified'
                    ? 'Selesaikan pemeriksaan identitas di Akun saya → Verifikasi sebelum menyetujui.'
                    : 'Langkah Anda: baca rincian di bawah, ketik nama sesuai profil, centang persetujuan, lalu tekan Setujui kesepakatan.'}
              </p>
            )}
            {!p.data.documentSaved && (
              <p className="small muted">
                {closed
                  ? 'Ringkasan dibuat dari data sesi latihan yang tersedia; belum ada dokumen persetujuan tersimpan.'
                  : 'Dokumen ini masih berupa draf sampai persetujuan pertama tersimpan.'}
              </p>
            )}
            <details open={Boolean(p.data.canSign && !signed)}>
              <summary>Baca dokumen lengkap</summary>
              <pre className="agreement-text">
                {p.data.document.document_text}
              </pre>
            </details>
            <div className="agreement-signatures">
              {[p.data.document.owner_id, p.data.document.worker_id].map(
                (id: string, i: number) => {
                  const sign = p.data!.signatures.find(
                    (x: Signature) => x.user_id === id,
                  );
                  return (
                    <div key={id}>
                      <strong>
                        {i === 0 ? 'Peserta' : 'Mentor'}
                        {id === user.id ? ' (Anda)' : ''}
                      </strong>
                      <p>
                        {sign
                          ? `${sign.signed_name} · ${time(sign.accepted_at)}`
                          : 'Belum ada persetujuan tercatat'}
                      </p>
                    </div>
                  );
                },
              )}
            </div>
            {p.data.canSign && !signed && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  void p.run({
                    action: 'sign',
                    jobId,
                    hash: p.data!.document.document_hash,
                    version: p.data!.document.version,
                    accepted: true,
                    name: d.get('name'),
                  });
                }}
              >
                <label>
                  Ketik nama sesuai profil: {user.name}
                  <input
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={100}
                  />
                </label>
                <label className="consent-check">
                  <input type="checkbox" required />
                  Saya telah membaca dokumen ini dan menyetujui tugas, harga,
                  jadwal, pembayaran, serta tanggung jawab yang dicantumkan.
                </label>
                <button disabled={p.busy} className="primary">
                  {p.busy ? 'Menyimpan persetujuan…' : 'Setujui kesepakatan'}
                </button>
              </form>
            )}
            <button onClick={() => downloadAgreement(p.data!)}>
              {p.data.documentSaved
                ? 'Unduh dokumen / cetak PDF'
                : 'Unduh ringkasan / cetak PDF'}
            </button>
            <p className="small muted">
              Persetujuan akun ini bukan tanda tangan elektronik tersertifikasi.
              Pengelola tidak dapat menandatangani atas nama Anda.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
export function SupportPanel({ user }: { user?: Account | null }) {
  return (
    <section className="panel">
      <h2>Bantuan penggunaan BantuSiap</h2>
      <p>Untuk mulai berlatih, tuliskan satu kemampuan yang ingin Anda kuasai. Mentor dapat mengusulkan metode, jadwal, dan hasil yang dapat ditinjau bersama.</p>
      <a href="/latihan.html">Buat rencana latihan lewat tautan</a>
      {user && <p>Untuk melaporkan masalah pada sesi, buka rincian sesi dan gunakan tombol laporan.</p>}
    </section>
  );
}
function AppointmentReviewForm({
  appointment: a,
  busy,
  onSave,
}: {
  appointment: Appointment;
  busy: boolean;
  onSave: (
    payload: Record<string, unknown>,
    success?: string,
  ) => Promise<boolean>;
}) {
  const [decision, setDecision] = useState(
    a.status === 'completed' ? 'verified' : 'confirmed',
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        void onSave(
          {
            action: 'appointment-review',
            id: a.id,
            decision,
            when: d.get('when')
              ? Date.parse(formText(d, 'when') + '+07:00')
              : null,
            note: d.get('note'),
            identityConfirmed: d.get('identityConfirmed') === 'yes',
          },
          decision === 'verified'
            ? 'Pemeriksaan lolos. Akun warga sudah aktif.'
            : undefined,
        );
      }}
    >
      <label>
        Keputusan
        <select
          name="decision"
          value={decision}
          onChange={(e) => setDecision(e.target.value)}
        >
          {a.status !== 'completed' && (
            <option value="confirmed">Konfirmasi / ubah jadwal</option>
          )}
          {['confirmed', 'completed'].includes(a.status) && (
            <option value="verified">Lolos pemeriksaan & aktifkan akun</option>
          )}
          {a.status === 'confirmed' && (
            <option value="completed">
              Pertemuan selesai, keputusan ditunda
            </option>
          )}
          {a.status !== 'completed' && (
            <option value="cancelled">Batalkan janji</option>
          )}
        </select>
      </label>
      {decision === 'confirmed' && (
        <label>
          Jadwal konfirmasi (WIB)
          <input type="datetime-local" name="when" required />
        </label>
      )}
      <label>
        Tempat/cara pertemuan atau catatan hasil
        <textarea name="note" required minLength={10} maxLength={1000} />
      </label>
      {decision === 'verified' && (
        <div className="consent-checks">
          <label>
            <input
              type="checkbox"
              name="identityConfirmed"
              value="yes"
              required
            />
            Saya sudah memeriksa identitas warga ini dan menyatakan hasilnya
            sesuai.
          </label>
          <p>
            Akun langsung aktif untuk memasang kebutuhan dan menawarkan bantuan
            setelah keputusan disimpan.
          </p>
        </div>
      )}
      <button disabled={busy}>
        {decision === 'verified'
          ? 'Setujui & aktifkan akun'
          : 'Simpan keputusan janji'}
      </button>
    </form>
  );
}
export function ParticipationAdmin({
  section,
  view,
  onReviewUsers,
}: {
  section: 'appointments' | 'support';
  view: string;
  onReviewUsers?: () => void;
}) {
  const p = useParticipation('?admin=1');
  return (
    <section className="panel participation-panel">
      <h2>
        {section === 'appointments'
          ? 'Janji verifikasi'
          : 'Dukungan pengembangan'}
      </h2>
      <p>
        Menampilkan maksimal 100 catatan terbaru per daftar, dengan yang belum
        selesai terlebih dahulu.
      </p>
      <Messages {...p} />
      <button disabled={p.busy} onClick={() => void p.load().catch(() => {})}>
        Muat ulang antrean
      </button>
      {section === 'appointments' && (
        <>
          <p className="callout">
            Konfirmasikan jadwal, lakukan pemeriksaan, lalu pilih Lolos
            pemeriksaan & aktifkan akun. Jika keputusan belum dapat diberikan,
            catat pertemuan selesai dan lanjutkan peninjauan melalui Warga.
          </p>
          {p.data && !p.data.appointments.length && (
            <p>Belum ada janji pemeriksaan.</p>
          )}
          <div className="admin-records" data-view={view}>
            {p.data?.appointments?.map((a: Appointment) => (
              <article className="participation-item" key={a.id}>
                <strong>
                  {a.name} · {label[a.status]}
                </strong>
                <p>
                  {time(a.requested_at)} ·{' '}
                  {a.method === 'meet' ? 'Bertemu' : 'Panggilan'} · {a.phone}
                </p>
                <details className="admin-record-detail">
                  <summary>Lihat detail & tindakan</summary>
                  <p>{a.note}</p>
                  {a.admin_note && <p>{a.admin_note}</p>}
                  {a.account_verification === 'verified' &&
                    !a.account_suspended && (
                      <p className="success">
                        Akun aktif · Identitas telah disetujui.
                      </p>
                    )}
                  {a.account_suspended ? (
                    <p>Akun dinonaktifkan. Tinjau melalui Warga.</p>
                  ) : (
                    a.account_verification !== 'verified' &&
                    (['requested', 'confirmed'].includes(a.status) ||
                      (a.status === 'completed' &&
                        a.account_verification === 'pending')) && (
                      <AppointmentReviewForm
                        key={a.id + a.status}
                        appointment={a}
                        busy={p.busy}
                        onSave={p.run}
                      />
                    )
                  )}
                  {a.status === 'completed' &&
                    a.account_verification !== 'verified' && (
                      <button onClick={onReviewUsers}>
                        Lanjut ke pemeriksaan warga
                      </button>
                    )}
                </details>
              </article>
            ))}
          </div>
        </>
      )}
      {section === 'support' && (
        <>
          {p.data && !p.data.support.length && (
            <p>Belum ada catatan dukungan.</p>
          )}
          <p>
            Konfirmasi hanya setelah mencocokkan jumlah dan referensi di dompet
            penerima. Dukungan tidak mengubah status identitas.
          </p>
          <div className="admin-records" data-view={view}>
            {p.data?.support?.map((s: Support) => (
              <article className="participation-item" key={s.id}>
                <strong>
                  {s.name} · {s.wallet} · Rp
                  {Number(s.amount).toLocaleString('id-ID')}
                </strong>
                <p>
                  {s.reference} · {label[s.status]}
                </p>
                <details className="admin-record-detail">
                  <summary>Lihat detail & tindakan</summary>
                  {s.status === 'reported' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const d = new FormData(e.currentTarget);
                        void p.run({
                          action: 'support-review',
                          id: s.id,
                          decision: d.get('decision'),
                          note: d.get('note'),
                        });
                      }}
                    >
                      <select
                        name="decision"
                        aria-label="Hasil pemeriksaan dukungan"
                      >
                        <option value="confirmed">
                          Dana cocok dan diterima
                        </option>
                        <option value="rejected">
                          Belum ditemukan / tidak cocok
                        </option>
                      </select>
                      <textarea
                        name="note"
                        aria-label="Catatan dukungan"
                        required
                        minLength={5}
                        maxLength={1000}
                      />
                      <button disabled={p.busy}>Simpan pemeriksaan dana</button>
                    </form>
                  )}
                </details>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
