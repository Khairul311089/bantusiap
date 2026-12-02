'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  RefreshCw,
  Share2,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '@/components/ui/dialog';
import ProfileAvatar from './profile-avatar';

type Row = Record<string, unknown>;
type Load = (query: string, data?: Row, signal?: AbortSignal) => Promise<Row>;
type Summary = {
  helpedCompleted?: number;
  requestedCompleted?: number;
  active?: number;
  awaitingPayment?: number;
};
type HistoryResult = {
  items: {
    id: string;
    title: string;
    category: string;
    status: string;
    schedule: string;
    price: number | null;
    budget: number;
    payment: string | null;
    payment_mode: string | null;
    my_role: string;
  }[];
  nextCursor: string | null;
};
type ReputationResult = {
  profile: {
    id: string;
    name: string;
    area: string;
    skills: string;
    verification: string;
    avatar_version: string | null;
  };
  summary: {
    helpedCompleted: number;
    requestedCompleted: number;
    rating: number | null;
    reviewCount: number;
  };
  categories: { category: string; total: number }[];
  ratings: { rating: number; total: number }[];
};
const jobStates: Record<string, string> = {
  open: 'Mencari mentor',
  agreed: 'Disepakati',
  working: 'Dikerjakan',
  submitted: 'Menunggu pemeriksaan',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};
const paymentStates: Record<string, string> = {
  unpaid: 'Pembayaran belum dikonfirmasi',
  declared: 'Peserta menyatakan sudah membayar',
  received: 'Penerimaan uang dikonfirmasi',
};
const money = (n: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);

export function CompletedActions({
  owner,
  onRepeat,
  onShare,
  disabled = false,
}: {
  owner: boolean;
  onRepeat: () => void;
  onShare: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="history-actions">
      {owner && (
        <button type="button" disabled={disabled} onClick={onRepeat}>
          <RefreshCw size={16} /> Minta bantuan lagi
        </button>
      )}
      <button type="button" disabled={disabled} onClick={onShare}>
        <Share2 size={16} /> Bagikan pengalaman
      </button>
    </div>
  );
}

export function ActivityHistory({
  load,
  summary,
  onOpen,
  onRepeat,
  onShare,
  disabled,
  onRefresh,
}: {
  load: Load;
  summary: Summary;
  onOpen: (id: string) => void;
  onRepeat: (id: string) => void;
  onShare: (id: string) => void;
  disabled: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [role, setRole] = useState('all');
  const [state, setState] = useState('all');
  const [cursors, setCursors] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<{
    key: string;
    result?: HistoryResult;
    error?: string;
  } | null>(null);
  const cursor = cursors.at(-1) || '';
  const requestKey = JSON.stringify([role, state, cursor, revision]);
  const result = response?.key === requestKey ? response.result : null;
  const error = response?.key === requestKey ? response.error : '';
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      view: 'activities',
      role,
      state,
      cursor,
    });
    void load('?' + query, undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setResponse({ key: requestKey, result: data as HistoryResult });
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted)
          setResponse({ key: requestKey, error: e.message });
      });
    return () => controller.abort();
  }, [load, role, state, cursor, requestKey]);
  return (
    <section className="history-section" aria-label="Riwayat sesi latihan saya">
      <div className="history-stats">
        <div>
          <Check size={20} />
          <strong>{summary.helpedCompleted ?? 0}</strong>
          <span>Bantuan saya selesai</span>
        </div>
        <div>
          <ClipboardList size={20} />
          <strong>{summary.requestedCompleted ?? 0}</strong>
          <span>Kebutuhan saya selesai</span>
        </div>
        <div>
          <RefreshCw size={20} />
          <strong>{summary.active ?? 0}</strong>
          <span>Sesi latihan aktif saya</span>
        </div>
      </div>
      <p className="small muted">
        Dihitung dari seluruh riwayat sebagai peserta atau mentor terpilih.
        Penawaran yang belum terpilih tidak menambah jumlah sesi latihan selesai.
      </p>
      {Number(summary.awaitingPayment) > 0 && (
        <p className="history-payment-note">
          {summary.awaitingPayment} sesi latihan selesai masih menunggu konfirmasi
          penerimaan pembayaran. Selesai bekerja belum berarti uang sudah
          diterima.
        </p>
      )}
      <div className="history-filters">
        <label className="field">
          <span>Peran saya</span>
          <select
            aria-label="Peran saya"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setCursors([]);
            }}
          >
            <option value="all">Semua peran</option>
            <option value="owner">Saya peserta</option>
            <option value="worker">Saya mentor terpilih</option>
            <option value="offers">Penawaran belum terpilih</option>
          </select>
        </label>
        <label className="field">
          <span>Status sesi latihan</span>
          <select
            aria-label="Status sesi latihan"
            value={state}
            onChange={(e) => {
              setState(e.target.value);
              setCursors([]);
            }}
          >
            <option value="all">Semua status</option>
            <option value="active">Masih aktif</option>
            <option value="completed">Selesai</option>
            <option value="cancelled">Dibatalkan</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setCursors([]);
            setRevision((r) => r + 1);
            void onRefresh().catch(() => {});
          }}
        >
          <RefreshCw size={16} /> Muat ulang riwayat
        </button>
      </div>
      {error ? (
        <div role="alert" className="panel">
          <p>{error}</p>
          <button onClick={() => setRevision((r) => r + 1)}>Coba lagi</button>
        </div>
      ) : !result ? (
        <output>Memuat riwayat sesi latihan…</output>
      ) : result.items.length === 0 ? (
        <div className="panel history-empty">
          <ClipboardList size={28} />
          <h3>Belum ada riwayat yang sesuai</h3>
          <p className="muted">
            Ubah filter, atau mulai dengan memasang kebutuhan dan menawarkan
            bantuan.
          </p>
        </div>
      ) : (
        <div className="history-cards">
          {result.items.map((j) => (
            <article key={j.id} className="history-card">
              <div className="row spread">
                <span className="category">{j.category}</span>
                <span className={'badge ' + j.status}>
                  {jobStates[j.status] || j.status}
                </span>
              </div>
              <h3>
                <button
                  className="history-title"
                  onClick={() => onOpen(j.id)}
                  disabled={disabled}
                >
                  {j.title}
                  <ArrowRight size={17} />
                </button>
              </h3>
              <p className="small muted">
                {j.my_role === 'owner'
                  ? 'Saya peserta'
                  : j.my_role === 'worker'
                    ? 'Saya mentor terpilih'
                    : 'Penawaran saya belum terpilih'}{' '}
                ·{' '}
                {new Date(j.schedule).toLocaleString('id-ID', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
              <div className="history-payment">
                <strong>{money(j.price || j.budget)}</strong>
                <span className="small">
                  {j.payment_mode === 'sandbox'
                    ? 'Simulasi pembayaran — tanpa uang nyata'
                    : j.payment
                      ? paymentStates[j.payment] || 'Periksa rincian pembayaran'
                      : 'Pembayaran hanya untuk pihak terpilih'}
                </span>
              </div>
              <button
                type="button"
                className="quiet"
                onClick={() => onOpen(j.id)}
                disabled={disabled}
              >
                Lihat rincian dan catatan <ArrowRight size={15} />
              </button>
              {j.status === 'completed' && j.my_role !== 'offer' && (
                <CompletedActions
                  owner={j.my_role === 'owner'}
                  disabled={disabled}
                  onRepeat={() => onRepeat(j.id)}
                  onShare={() => onShare(j.id)}
                />
              )}
            </article>
          ))}
        </div>
      )}
      <nav className="history-pagination" aria-label="Halaman riwayat">
        <button
          disabled={!cursors.length || (!result && !error)}
          onClick={() => setCursors((c) => c.slice(0, -1))}
        >
          <ArrowLeft size={16} /> Sebelumnya
        </button>
        <span className="small" aria-live="polite">
          Halaman {cursors.length + 1}
        </span>
        <button
          disabled={!result?.nextCursor}
          onClick={() =>
            setCursors((c) =>
              result?.nextCursor ? [...c, result.nextCursor] : c,
            )
          }
        >
          Berikutnya <ArrowRight size={16} />
        </button>
      </nav>
      <p className="small muted">
        Catatan pribadi hanya tersedia bagi akun dan pihak terkait. Buka rincian
        untuk melihat kesepakatan, pembayaran, ulasan, dan perubahan status.
      </p>
    </section>
  );
}

export function ReputationDialog({
  userId,
  load,
  onClose,
}: {
  userId: string;
  load: Load;
  onClose: () => void;
}) {
  const [data, setData] = useState<ReputationResult | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void load(
      '?view=reputation&id=' + encodeURIComponent(userId),
      undefined,
      controller.signal,
    )
      .then((r) => {
        if (!controller.signal.aborted) setData(r as ReputationResult);
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [load, userId, retry]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="reputation-dialog" showCloseButton={false}>
        <DialogTitle>Profil reputasi</DialogTitle>
        <DialogDescription>
          Rekam jejak dari sesi latihan yang diselesaikan melalui BantuSiap.
        </DialogDescription>
        {error ? (
          <div role="alert">
            <p>{error}</p>
            <button
              onClick={() => {
                setError('');
                setRetry((r) => r + 1);
              }}
            >
              Coba lagi
            </button>
          </div>
        ) : !data ? (
          <output>Memuat profil…</output>
        ) : (
          <>
            <div className="worker-name">
              <ProfileAvatar
                userId={data.profile.id}
                name={data.profile.name}
                version={data.profile.avatar_version}
              />
              <div>
                <h2>{data.profile.name}</h2>
                <p className="muted">{data.profile.area}</p>
              </div>
            </div>
            <p className="reputation-verification">
              <ShieldCheck size={18} />{' '}
              {data.profile.verification === 'verified'
                ? 'Identitas diperiksa'
                : 'Identitas belum disetujui'}
            </p>
            <p className="small muted">
              Pemeriksaan identitas tidak menjamin kemampuan atau hasil
              sesi latihan. Sepakati tugas dan honor pendampingan sebelum mulai.
            </p>
            <div className="history-stats reputation-stats">
              <div>
                <strong>{data.summary.helpedCompleted}</strong>
                <span>Bantuan selesai</span>
              </div>
              <div>
                <strong>{data.summary.requestedCompleted}</strong>
                <span>Kebutuhan selesai</span>
              </div>
              <div>
                <Star size={18} />
                <strong>
                  {data.summary.rating == null
                    ? '—'
                    : Number(data.summary.rating).toFixed(1) + '/5'}
                </strong>
                <span>{data.summary.reviewCount} ulasan</span>
              </div>
            </div>
            <div>
              <h3>Kemampuan yang dicantumkan</h3>
              <p>{data.profile.skills || 'Belum mencantumkan kemampuan.'}</p>
            </div>
            <div>
              <h3>Pengalaman membantu</h3>
              {data.categories.length ? (
                <ul className="reputation-categories">
                  {data.categories.map((c) => (
                    <li key={c.category}>
                      <span>{c.category}</span>
                      <strong>{c.total} selesai</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">
                  Belum ada bantuan selesai yang tercatat. Pengguna baru tetap
                  dapat membangun rekam jejak.
                </p>
              )}
            </div>
            {data.summary.reviewCount > 0 && (
              <div>
                <h3>Nilai dari pihak yang bekerja sama</h3>
                <div className="rating-bars">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const total = Number(
                      data.ratings.find((r) => Number(r.rating) === star)
                        ?.total || 0,
                    );
                    return (
                      <div key={star}>
                        <span>
                          {star} <Star size={12} />
                        </span>
                        <progress
                          max={data.summary.reviewCount}
                          value={total}
                          aria-label={`${star} bintang: ${total} ulasan`}
                        />
                        <span>{total}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="small muted">
                  Satu ulasan per pihak untuk setiap sesi latihan selesai. Nilai
                  ini mencakup pengalaman sebagai peserta dan mentor.
                </p>
              </div>
            )}
          </>
        )}
        <DialogClose
          render={<button type="button" aria-label="Tutup profil" />}
        >
          Tutup profil
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

export function ExperienceDialog({
  jobId,
  load,
  onClose,
}: {
  jobId: string;
  load: Load;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void load(
      '?view=experience&id=' + encodeURIComponent(jobId),
      undefined,
      controller.signal,
    )
      .then((r) => {
        if (!controller.signal.aborted)
          setText(String(r.text) + '\n\n' + window.location.origin + '/');
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [load, jobId]);
  async function share(copyOnly = false) {
    if (!agreed || !text) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!copyOnly && navigator.share) {
        await navigator.share({
          title: 'Pengalaman saling bantu di BantuSiap',
          text,
        });
        setNotice('Pilihan berbagi telah dibuka.');
      } else {
        await navigator.clipboard.writeText(text);
        setNotice(
          'Teks disalin. Anda bisa menempelkannya ke pesan atau media sosial.',
        );
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setError(
          'Belum dapat membagikan otomatis. Anda bisa memilih dan menyalin teks di atas.',
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="reputation-dialog" showCloseButton={false}>
        <DialogTitle>Bagikan pengalaman saling bantu</DialogTitle>
        <DialogDescription>
          Periksa teks sebelum membagikannya. Membagikan pengalaman bersifat
          pilihan.
        </DialogDescription>
        {text ? (
          <label className="field">
            <span>Pratinjau pesan</span>
            <textarea
              className="experience-preview"
              aria-label="Pratinjau pesan"
              rows={6}
              readOnly
              value={text}
            />
          </label>
        ) : (
          !error && <output>Menyiapkan cerita Anda…</output>
        )}
        <p className="small muted">
          Pesan hanya berisi kategori bantuan dan tautan beranda. Nama pihak
          lain, alamat, nomor telepon, honor pendampingan, dan rincian sesi latihan tidak ikut
          dibagikan.
        </p>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />{' '}
          Saya sudah membaca pesan dan ingin membagikan pengalaman ini.
        </label>
        {error && <p role="alert">{error}</p>}
        {notice && <output>{notice}</output>}
        <div className="history-actions">
          <button
            className="primary"
            disabled={!text || !agreed || busy}
            onClick={() => void share()}
          >
            <Share2 size={16} /> Bagikan
          </button>
          <button
            disabled={!text || !agreed || busy}
            onClick={() => void share(true)}
          >
            Salin teks
          </button>
        </div>
        <DialogClose
          render={<button type="button" disabled={busy} aria-label="Tutup" />}
        >
          Tutup
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
