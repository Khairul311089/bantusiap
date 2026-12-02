'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { ArrowUpRight, Check, MessageSquare, X } from 'lucide-react';
import {
  SURVEY_FIELDS,
  SURVEY_KEYS,
  SURVEY_STORAGE_KEY,
  SURVEY_VERSION,
  surveyLabel,
  type SurveyRow,
  type SurveySummary,
} from '../lib/survey-options';

async function request(path = '', body?: unknown) {
  const res = await fetch('/api/survey' + path, {
    cache: 'no-store',
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Survei belum dapat dimuat.');
  return data;
}
function remember(value: { done?: boolean; until?: number }) {
  try {
    localStorage.setItem(SURVEY_STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* Private browsers may disable storage. */
  }
}
export function SurveyForm() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'done' | 'error'>(
    'loading',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    setError('');
    setStatus('loading');
    try {
      const data = await request();
      setStatus(data.submitted ? 'done' : 'ready');
      if (data.submitted) remember({ done: true });
    } catch (e) {
      setError((e as Error).message);
      setStatus('error');
    }
  }
  useEffect(() => {
    let active = true;
    request()
      .then((data) => {
        if (!active) return;
        setStatus(data.submitted ? 'done' : 'ready');
        if (data.submitted) remember({ done: true });
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      await request('', {
        ...Object.fromEntries(form),
        accepted: form.get('accepted') === 'on',
        version: SURVEY_VERSION,
      });
      remember({ done: true });
      setStatus('done');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (status === 'loading')
    return <output className="survey-state">Menyiapkan survei…</output>;
  if (status === 'error')
    return (
      <div className="survey-state">
        <p role="alert">{error}</p>
        <button className="primary" onClick={() => void load()}>
          Coba lagi
        </button>
      </div>
    );
  if (status === 'done')
    return (
      <section className="survey-thanks" aria-live="polite">
        <span className="survey-symbol">
          <Check />
        </span>
        <h2>Terima kasih sudah ikut membentuk BantuSiap.</h2>
        <p>
          Jawaban dari peramban ini sudah tersimpan untuk survei kali ini.
          Pengelola akan memakainya untuk menentukan perbaikan berikutnya.
        </p>
        <Link className="primary" href="/">
          Kembali ke aplikasi <ArrowUpRight size={18} />
        </Link>
        <p className="muted">
          Butuh bantuan untuk masalah akun?{' '}
          <Link href="/tentang">Hubungi pengelola</Link>.
        </p>
      </section>
    );
  return (
    <form className="survey-form" onSubmit={submit}>
      <div className="survey-private">
        <MessageSquare size={20} />
        <p>
          Tidak perlu login. Kami tidak meminta nama, email, atau nomor telepon.
          Jawaban hanya bisa dibaca pengelola.
        </p>
      </div>
      <fieldset>
        <legend>
          <span>01</span> Kenali kebutuhan Anda
        </legend>
        {SURVEY_KEYS.slice(0, 3).map((key) => (
          <label key={key}>
            {SURVEY_FIELDS[key].label}
            <select name={key} required defaultValue="">
              <option value="" disabled>
                Pilih jawaban
              </option>
              {Object.entries(SURVEY_FIELDS[key].options).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>
          <span>02</span> Ceritakan pengalaman Anda
        </legend>
        {SURVEY_KEYS.slice(3).map((key) => (
          <label key={key}>
            {SURVEY_FIELDS[key].label}
            <select name={key} required defaultValue="">
              <option value="" disabled>
                Pilih jawaban
              </option>
              {Object.entries(SURVEY_FIELDS[key].options).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>
          <span>03</span> Ruang untuk ide Anda
        </legend>
        <label>
          Apa yang perlu kami perbaiki atau tambahkan? <small>Opsional</small>
          <textarea
            name="comment"
            maxLength={1000}
            rows={4}
            placeholder="Misalnya: saya ingin mencari mentor tambahan untuk warung pada akhir pekan…"
          />
        </label>
        <p className="muted">
          Maksimal 1.000 karakter. Jangan tulis nomor telepon, alamat lengkap,
          PIN, atau data pribadi. Survei ini bukan tempat laporan darurat.
        </p>
      </fieldset>
      <div className="survey-trap" aria-hidden="true">
        <label>
          Situs web
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="survey-consent">
        <input type="checkbox" name="accepted" required />
        <span>
          Saya bersedia jawaban ini digunakan untuk evaluasi dan perbaikan
          BantuSiap sesuai{' '}
          <Link href="/kebijakan-privasi" target="_blank" rel="noreferrer">
            kebijakan privasi
          </Link>
          . Mengisi survei bersifat sukarela dan tidak memengaruhi akses
          layanan.
        </span>
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary survey-submit" disabled={busy}>
        {busy ? 'Menyimpan jawaban…' : 'Kirim masukan'}{' '}
        <ArrowUpRight size={18} />
      </button>
      <p className="muted survey-footnote">
        Satu jawaban per peramban untuk survei kali ini. Cookie digunakan untuk
        mengurangi pengiriman berulang; survei tidak ditautkan ke akun Anda.
      </p>
    </form>
  );
}

export function SurveyInvitation({ page }: { page: string }) {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const seen = useRef(new Set<string>());
  const elapsed = useRef(0);
  useEffect(() => {
    seen.current.add(page);
  }, [page]);
  useEffect(() => {
    let stopped = false;
    try {
      const value = JSON.parse(
        localStorage.getItem(SURVEY_STORAGE_KEY) || '{}',
      );
      if (value.done || value.until > Date.now()) return;
    } catch {
      /* Continue in this session. */
    }
    const timer = setInterval(() => {
      if (document.hidden) return;
      elapsed.current += 1000;
      if (elapsed.current >= 90000 && seen.current.size >= 2) {
        clearInterval(timer);
        request()
          .then((data) => {
            if (stopped) return;
            if (data.submitted) remember({ done: true });
            else setVisible(true);
          })
          .catch(() => {});
      }
    }, 1000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);
  if (!visible || dismissed || !['home', 'near', 'activity'].includes(page))
    return null;
  return (
    <aside className="survey-invitation" aria-label="Undangan survei">
      <span className="survey-symbol">
        <MessageSquare size={21} />
      </span>
      <div>
        <strong>Ikut membentuk BantuSiap, yuk.</strong>
        <p>
          Sudah sempat mencoba? Ceritakan pengalaman Anda dalam sekitar 2 menit.
        </p>
        <Link href="/survei">
          Beri masukan <ArrowUpRight size={16} />
        </Link>
      </div>
      <button
        className="quiet"
        aria-label="Ingatkan survei 7 hari lagi"
        onClick={() => {
          remember({ until: Date.now() + 7 * 86400000 });
          setDismissed(true);
        }}
      >
        <X size={19} />
      </button>
    </aside>
  );
}

type Results = {
  summary: SurveySummary;
  responses: SurveyRow[];
  offset: number;
  limit: number;
};
export function SurveyAdmin() {
  const [data, setData] = useState<Results | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  async function load(offset = 0) {
    setBusy(true);
    setError('');
    try {
      setData(await request(`?admin=1&offset=${offset}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    request('?admin=1&offset=0')
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function download() {
    setExporting(true);
    setError('');
    try {
      const res = await fetch('/api/survey?admin=1&format=csv', {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || 'Unduhan gagal.');
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bantusiap-survei.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="survey-results">
      <div className="survey-admin-actions">
        <button
          className="primary"
          disabled={busy}
          onClick={() => void load(data?.offset || 0)}
        >
          {busy ? 'Memuat…' : 'Perbarui jawaban'}
        </button>
        {data && (
          <button
            className="outline"
            disabled={exporting}
            onClick={() => void download()}
          >
            {exporting ? 'Menyiapkan…' : 'Unduh CSV'}
          </button>
        )}
        <Link href="/survei">Buka survei publik ↗</Link>
      </div>
      {error && (
        <p className="error" role="alert">
          {error} <Link href="/?page=login">Buka aplikasi untuk masuk</Link>.
        </p>
      )}
      {data && (
        <>
          <div className="survey-metrics">
            <article>
              <span>Jawaban terkumpul</span>
              <strong>{data.summary.total}</strong>
              <small>Survei uji coba September 2026</small>
            </article>
            <article>
              <span>Kemudahan penggunaan</span>
              <strong>
                {data.summary.ease?.toFixed(1) ?? '—'} <small>/ 5</small>
              </strong>
              <small>Dari {data.summary.easeCount} penilaian</small>
            </article>
            <article>
              <span>Manfaat yang dirasakan</span>
              <strong>
                {data.summary.usefulness?.toFixed(1) ?? '—'} <small>/ 5</small>
              </strong>
              <small>Dari {data.summary.usefulnessCount} penilaian</small>
            </article>
          </div>
          <p className="muted">
            Jawaban bersifat sukarela, bukan gambaran seluruh masyarakat. “Belum
            bisa menilai” tidak masuk rata-rata. CSV memuat maksimal 5.000
            jawaban terbaru; semua jawaban dapat dibaca melalui halaman di
            bawah.
          </p>
          {data.summary.total === 0 ? (
            <div className="survey-state">
              <h2>Belum ada jawaban.</h2>
              <p>
                Bagikan <Link href="/survei">bantusiap.vercel.app/survei</Link>{' '}
                kepada warga, mahasiswa, dan pemilik usaha.
              </p>
            </div>
          ) : (
            <>
              <div className="survey-breakdowns">
                {(['background', 'goal', 'intent', 'barrier'] as const).map(
                  (field) => (
                    <section key={field}>
                      <h2>{SURVEY_FIELDS[field].label}</h2>
                      {data.summary.groups[field].map((group) => (
                        <div className="survey-distribution" key={group.value}>
                          <span>{surveyLabel(field, group.value)}</span>
                          <strong>{group.count}</strong>
                          <meter
                            min={0}
                            max={data.summary.total}
                            value={group.count}
                            aria-label={surveyLabel(field, group.value)}
                          />
                        </div>
                      ))}
                    </section>
                  ),
                )}
              </div>
              <h2>Jawaban terbaru</h2>
              <div className="survey-response-list">
                {data.responses.map((row) => (
                  <details key={row.id}>
                    <summary>
                      <strong>
                        {surveyLabel('background', row.background)}
                      </strong>
                      <span>{surveyLabel('goal', row.goal)}</span>
                      <time dateTime={new Date(row.created).toISOString()}>
                        {new Date(row.created).toLocaleString('id-ID', {
                          timeZone: 'Asia/Jakarta',
                        })}{' '}
                        WIB
                      </time>
                    </summary>
                    <dl>
                      {SURVEY_KEYS.map((key) => (
                        <div key={key}>
                          <dt>{SURVEY_FIELDS[key].label}</dt>
                          <dd>{surveyLabel(key, String(row[key]))}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="survey-comment">
                      {row.comment || 'Tidak menambahkan saran.'}
                    </p>
                    <small className="muted">ID jawaban: {row.id}</small>
                  </details>
                ))}
              </div>
              <div className="survey-pagination">
                <button
                  className="outline"
                  disabled={busy || data.offset === 0}
                  onClick={() => void load(Math.max(0, data.offset - 50))}
                >
                  Sebelumnya
                </button>
                <span>
                  {data.offset + 1}–
                  {Math.min(data.offset + 50, data.summary.total)} dari{' '}
                  {data.summary.total}
                </span>
                <button
                  className="outline"
                  disabled={busy || data.offset + 50 >= data.summary.total}
                  onClick={() => void load(data.offset + 50)}
                >
                  Berikutnya
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
