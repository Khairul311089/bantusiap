'use client';
import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Empty as EmptySurface } from '@/components/ui/empty';
import ContactActions from './contact-actions';
import ProfileAvatar from './profile-avatar';
import ProfilePhotoEditor from './profile-photo-editor';
import HomeSlideshow from './home-slideshow';
import GettingStarted from './getting-started';
import { SurveyInvitation } from './survey-panels';
import {
  ActivityHistory,
  CompletedActions,
  ReputationDialog,
  ExperienceDialog,
} from './history-panels';
import {
  RegistrationForm,
  ConsentPanel,
  AppointmentPanel,
  AgreementPanel,
  ParticipationAdmin,
  SupportPanel,
} from './participation-panels';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  MapPin,
  Search,
  Plus,
  ArrowUpRight,
  ArrowLeft,
  BriefcaseBusiness,
  House,
  UserRound,
  ShieldCheck,
  LogOut,
  Leaf,
  Check,
  MessageCircle,
  Clock,
  Navigation,
  ClipboardList,
  Handshake,
  Send,
  Star,
  Menu,
  X,
  CreditCard,
  Banknote,
  ArrowRightLeft,
  Share2,
  GraduationCap,
  BadgeCheck,
  Sparkles,
  UsersRound,
  Megaphone,
  BookOpenCheck,
} from 'lucide-react';
type Row = Record<string, any>;
const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);
const date = (s: string | number) =>
  new Date(s).toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
const status: Record<string, string> = {
  open: 'Mencari mentor',
  agreed: 'Disepakati',
  working: 'Dikerjakan',
  submitted: 'Menunggu pemeriksaan',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
  unverified: 'Belum diperiksa',
  pending: 'Menunggu pemeriksaan',
  verified: 'Identitas diperiksa',
  rejected: 'Perlu perbaikan',
  unpaid: 'Belum dibayar',
  declared: 'Peserta sudah membayar',
  received: 'Uang diterima',
  resolved: 'Ditangani',
};
const paymentStatus: Record<string, string> = {
  pending: 'Menunggu pembayaran',
  paid: 'Pembayaran dicatat',
  settled: 'Diterima mentor',
  failed: 'Pembayaran gagal',
  cancelled: 'Pembayaran dibatalkan',
};
const cats = [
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
const postTemplates = [
  {
    category: 'Keterampilan rumah tangga',
    title: 'Belajar merawat rumah',
    budget: 150000,
    description:
      'Saya ingin berlatih menyusun jadwal merawat rumah dan mencoba satu tugas bersama pendamping.',
  },
  {
    category: 'Berkebun',
    title: 'Belajar berkebun',
    budget: 125000,
    description:
      'Saya ingin belajar memilih bibit, menanam, dan merawat tanaman di halaman bersama pendamping.',
  },
  {
    category: 'Mengajar mengaji',
    title: 'Cari pengajar mengaji',
    budget: 75000,
    description:
      'Mencari pendamping mengaji yang sabar dan berpengalaman untuk jadwal rutin. Tuliskan usia dan kebutuhan belajar.',
  },
  {
    category: 'Pendampingan belajar',
    title: 'Berlatih menjadi tentor matematika',
    budget: 60000,
    description:
      'Saya baru lulus dan ingin menjadi tentor. Saya akan mencoba mengajarkan pecahan selama sepuluh menit dan meminta masukan dari mentor.',
  },
  {
    category: 'Desain & presentasi',
    title: 'Berlatih menyampaikan presentasi',
    budget: 75000,
    description:
      'Saya ingin mendapat masukan tentang susunan materi dan berlatih presentasi selama lima menit.',
  },
];
async function api(query = '', data?: Row, signal?: AbortSignal): Promise<Row> {
  const r = await fetch(
    '/api/app' + query,
    data
      ? {
          signal,
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(data),
        }
      : { cache: 'no-store', credentials: 'include', signal },
  );
  const body = (await r.json().catch(() => ({}))) as Row;
  if (!r.ok) {
    if (r.status === 401)
      throw new Error(
        'Sesi akun sudah berakhir. Muat ulang halaman lalu masuk kembali.',
      );
    throw new Error(
      (body.error || 'Permintaan gagal.') +
        (body.requestId
          ? ' Kode bantuan: ' + String(body.requestId).slice(0, 8)
          : ''),
    );
  }
  return body;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Badge({ value }: { value: string }) {
  return <span className={'badge ' + value}>{status[value] || value}</span>;
}
function PaymentBadge({ value }: { value: string }) {
  return (
    <span className={'badge payment-' + value}>
      {paymentStatus[value] || value}
    </span>
  );
}
function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <EmptySurface className="empty">
      <BriefcaseBusiness size={32} />
      <h3>{title}</h3>
      {children}
    </EmptySurface>
  );
}
export default function Marketplace() {
  const [data, setData] = useState<Row>({
    user: null,
    jobs: [],
    activities: [],
    nearbyWorkers: [],
    reports: [],
    googleReady: false,
  });
  const [page, setPage] = useState('home'),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [showSplash, setShowSplash] = useState(true);
  const [profileTab, setProfileTab] = useState('data');
  const [adminTab, setAdminTab] = useState('users');
  const [adminView, setAdminView] = useState('list');
  const [adminQuery, setAdminQuery] = useState('');
  const [adminFilter, setAdminFilter] = useState('all');
  const [dataLoaded, setDataLoaded] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null),
    [admin, setAdmin] = useState<Row | null>(null),
    [thread, setThread] = useState<Row | null>(null);
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState('Semua'),
    [radius, setRadius] = useState('all'),
    [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [retryLocation, setRetryLocation] = useState(false);
  const [offset, setOffset] = useState(0);
  const [adminOffset, setAdminOffset] = useState(0);
  const [presenceError, setPresenceError] = useState('');
  const [syncError, setSyncError] = useState('');
  const refreshSequence = useRef(0);
  const [sharedJobId, setSharedJobId] = useState<string | null>(null);
  const [postTemplate, setPostTemplate] = useState<Row | null>(null);
  const [reputationId, setReputationId] = useState<string | null>(null);
  const [experienceId, setExperienceId] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menu) return;
    const panel = menuPanel.current;
    const opener = menuButton.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel?.querySelector<HTMLButtonElement>('.mobile-menu-close')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(false);
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(
        panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)'),
      ).filter((item) => item.getClientRects().length);
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const desktop = window.matchMedia('(min-width: 901px)');
    const onResize = () => {
      if (desktop.matches) setMenu(false);
    };
    document.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onResize);
      opener?.focus({ preventScroll: true });
    };
  }, [menu]);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    message: string;
    run: () => Promise<void>;
  } | null>(null);
  const user = data.user;
  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    const params = new URLSearchParams({
      q: query,
      category,
      offset: String(offset),
    });
    if (geo) {
      params.set('lat', String(geo.lat));
      params.set('lng', String(geo.lng));
    }
    if (radius !== 'all') params.set('radius', radius);
    const d = await api('?' + params);
    if (sequence === refreshSequence.current) {
      setData(d);
      setDataLoaded(true);
      setLoading(false);
    }
  }, [geo, query, category, radius, offset]);
  useEffect(() => {
    try {
      if (sessionStorage.getItem('bd-welcome-seen') === '1') {
        const timer = window.setTimeout(() => setShowSplash(false), 0);
        return () => window.clearTimeout(timer);
      }
      sessionStorage.setItem('bd-welcome-seen', '1');
    } catch {}
    const timer = window.setTimeout(() => setShowSplash(false), 2500);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.has('auth_error')) {
      setPage('login');
      setError(
        q.get('auth_error') === 'setup'
          ? 'Login Google belum diaktifkan.'
          : q.get('auth_error') === 'consent'
            ? 'Centang persetujuan aturan dan usia sebelum melanjutkan.'
            : 'Login Google belum berhasil. Coba masuk kembali.',
      );
      window.history.replaceState({}, '', window.location.pathname);
    } else if (q.has('signed_in')) {
      setPage('profile');
      setNotice('Berhasil masuk dengan Google.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (q.get('page') === 'login') {
      setPage('login');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (q.get('page') === 'jobs') {
      setPage('near');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (q.get('page') === 'post') {
      setPage('post');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (q.get('job')) {
      setSharedJobId(q.get('job'));
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh().catch((e) => {
        setError(e.message);
        setLoading(false);
      });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      ++refreshSequence.current;
    };
  }, [refresh]);
  useEffect(() => {
    const context = (
      document as Document & {
        modelContext?: {
          registerTool: (
            tool: unknown,
            options: { signal: AbortSignal },
          ) => void | Promise<void>;
        };
      }
    ).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      void Promise.resolve(
        context.registerTool(
          {
            name: 'search_nearby_jobs',
            title: 'Cari sesi latihan BantuSiap',
            description:
              'Membaca sesi latihan terbuka berdasarkan kata kunci atau gampong. Tidak membuat penawaran atau kesepakatan.',
            inputSchema: {
              type: 'object',
              properties: { query: { type: 'string', maxLength: 120 } },
              required: ['query'],
              additionalProperties: false,
            },
            annotations: { readOnlyHint: true, untrustedContentHint: true },
            async execute(input: unknown) {
              if (
                !input ||
                typeof input !== 'object' ||
                Array.isArray(input) ||
                typeof (input as Row).query !== 'string' ||
                (input as Row).query.length > 120 ||
                Object.keys(input).some((k) => k !== 'query')
              )
                throw new Error('Kata kunci tidak valid.');
              const q = (input as Row).query.toLowerCase();
              const result = await api(
                '?q=' + encodeURIComponent((input as Row).query),
              );
              return {
                jobs: result.jobs
                  .filter((j: Row) =>
                    (j.title + ' ' + j.area + ' ' + j.description)
                      .toLowerCase()
                      .includes(q),
                  )
                  .map((j: Row) => ({
                    id: j.id,
                    title: j.title,
                    area: j.area,
                    budget: j.budget,
                    schedule: j.schedule,
                  }))
                  .slice(0, 30),
              };
            },
          },
          { signal: lifecycle.signal },
        ),
      ).catch(() => {});
    } catch {}
    return () => lifecycle.abort();
  }, []);
  const go = (p: string) => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setPage(p === 'verification' ? 'profile' : p);
    if (p === 'verification') setProfileTab('verification');
    else if (p === 'profile') setProfileTab('data');
    setMenu(false);
    setError('');
    setNotice('');
    setThread(null);
    if (p !== 'post') setPostTemplate(null);
    if (p !== 'detail') {
      const url = new URL(window.location.href);
      url.searchParams.delete('job');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  };
  const act = async (
    action: string,
    body: Row = {},
    success = 'Tersimpan.',
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await api('', { action, ...body });
      try {
        await refresh();
        setNotice(r.warning || success);
      } catch {
        setNotice(
          success +
            ' Data sudah tersimpan; muat ulang halaman untuk melihatnya.',
        );
      }
      return r;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  const openJob = useCallback(async (id: string) => {
    setError('');
    setBusy(true);
    try {
      setDetail(await api('?view=detail&id=' + encodeURIComponent(id)));
      setPage('detail');
      setThread(null);
      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('job', id);
      window.history.replaceState({}, '', url.pathname + url.search);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    if (!sharedJobId) return;
    const id = sharedJobId;
    setSharedJobId(null);
    void openJob(id);
  }, [openJob, sharedJobId]);
  const shareJob = async () => {
    if (!detail?.job) return;
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('job', detail.job.id);
    const share = {
      title: detail.job.title,
      text: `${detail.job.title} di ${detail.job.area} — BantuSiap`,
      url: url.toString(),
    };
    try {
      if (navigator.share) {
        await navigator.share(share);
        setNotice('Tautan sesi latihan berhasil dibagikan.');
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(share.url);
      setNotice(
        'Tautan sesi latihan disalin. Silakan kirim ke tetangga atau grup warga.',
      );
    } catch {
      setError(
        'Tautan belum dapat disalin. Salin alamat halaman ini secara manual.',
      );
    }
  };
  const repeatJob = async (jobId: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await api(
        '?view=repeat-draft&id=' + encodeURIComponent(jobId),
      );
      go('post');
      setPostTemplate({ ...result.draft, repeatId: jobId });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const shareApp = async () => {
    const share = {
      title: 'BantuSiap — bantuan dan peluang di sekitar Anda',
      text: 'Cari pendamping atau tawarkan kemampuan di sekitar Banda Aceh lewat BantuSiap.',
      url: window.location.origin,
    };
    try {
      if (navigator.share) {
        await navigator.share(share);
        setNotice('BantuSiap berhasil dibagikan.');
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(`${share.text} ${share.url}`);
      setNotice('Teks promosi disalin. Kirim ke grup kelas atau warga.');
    } catch {
      setError('Tautan promosi belum dapat disalin.');
    }
  };
  const runJob = async (
    action: string,
    body: Row = {},
    success = 'Status diperbarui.',
  ) => {
    const r = await act(action, { jobId: detail?.job.id, ...body }, success);
    if (r && detail) setDetail(await api('?view=detail&id=' + detail.job.id));
  };
  const updateJob = async (
    action: string,
    body: Row = {},
    success = 'Status diperbarui.',
  ) => {
    const prompts: Record<string, string> = {
      accept:
        'Anda memilih mentor ini dan menyepakati harga ' +
        rupiah(body.price || 0) +
        '. Pastikan cakupan, alat, dan jadwal sudah jelas.',
      cancel: 'Kebutuhan akan ditutup dan tidak menerima penawaran baru.',
      complete:
        'Konfirmasi bahwa hasil sesi latihan sudah Anda periksa dan terima.',
      paid:
        body.method === 'transfer'
          ? 'Konfirmasi hanya setelah transfer atau QRIS manual benar-benar dilakukan kepada mentor.'
          : 'Konfirmasi hanya setelah uang tunai benar-benar diserahkan kepada mentor.',
      received: 'Konfirmasi hanya jika uang pembayaran sudah Anda terima.',
      'payment-reset':
        'Tagihan yang belum dibayar akan ditutup. Riwayatnya tetap tersimpan. Pembayaran yang sudah berhasil tidak dapat dibatalkan lewat tindakan ini.',
      'payment-simulate':
        'Ini hanya simulasi untuk menguji alur pembayaran. Tidak ada uang nyata yang dipindahkan atau ditagihkan.',
    };
    if (prompts[action]) {
      setConfirmation({
        title:
          action === 'accept' ? 'Sepakati sesi latihan?' : 'Konfirmasi tindakan',
        message: prompts[action],
        run: () => runJob(action, body, success),
      });
      return;
    }
    await runJob(action, body, success);
  };
  const openAdmin = async (nextOffset = adminOffset) => {
    setBusy(true);
    setError('');
    try {
      setAdmin(await api('?view=admin&offset=' + nextOffset));
      setAdminOffset(nextOffset);
      go('admin');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const openThread = async (o: Row) => {
    setBusy(true);
    setError('');
    try {
      const r = await api('?view=messages&id=' + o.id);
      setThread({ ...o, messages: r.messages });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submit =
    (fn: (d: Row, form: HTMLFormElement) => Promise<void>) =>
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      try {
        await fn(Object.fromEntries(new FormData(form)), form);
      } catch (e) {
        setError((e as Error).message);
        setBusy(false);
      }
    };
  const requestLocation = () =>
    new Promise<{ lat: number; lng: number }>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Perangkat ini tidak mendukung lokasi.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        (e) => reject(e),
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
      );
    });
  const locationError = (e: any) =>
    e?.code === 1
      ? 'Lokasi diblokir browser. Izinkan Lokasi untuk situs ini lalu tekan Coba lagi. Anda tetap bisa mencari berdasarkan gampong.'
      : e?.code === 3
        ? 'Lokasi belum merespons. Pastikan GPS aktif lalu tekan Coba lagi, atau cari berdasarkan gampong.'
        : 'Lokasi tidak dapat dibaca. Izinkan lokasi atau cari berdasarkan gampong.';
  const locate = async () => {
    if (!navigator.geolocation) {
      setError(
        'Perangkat ini tidak mendukung lokasi. Cari berdasarkan gampong.',
      );
      setRetryLocation(false);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const permission = await navigator.permissions?.query({
        name: 'geolocation',
      });
      if (permission?.state === 'denied') {
        throw Object.assign(new Error('Lokasi diblokir.'), { code: 1 });
      }
      const next = await requestLocation();
      setOffset(0);
      setGeo(next);
      setRetryLocation(false);
      setNotice('Lokasi digunakan untuk menghitung jarak.');
    } catch (e) {
      setRetryLocation(true);
      setError(locationError(e));
    } finally {
      setBusy(false);
    }
  };
  const setPresence = async (
    availability: 'available' | 'offline',
    serviceRadius = Number(user?.service_radius || 10),
  ) => {
    let next = geo;
    if (availability === 'available' && !next) {
      setBusy(true);
      setError('');
      try {
        next = await requestLocation();
        setGeo(next);
      } catch (e) {
        setError(locationError(e));
        setRetryLocation(true);
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    await act(
      'presence',
      {
        availability,
        serviceRadius,
        lat: next?.lat ?? null,
        lng: next?.lng ?? null,
      },
      availability === 'available'
        ? user?.verification === 'verified'
          ? 'Anda tampil sebagai warga yang siap membantu.'
          : 'Kesiapan tersimpan. Profil akan tampil setelah pemeriksaan disetujui.'
        : 'Status siap membantu dimatikan.',
    );
  };
  useEffect(() => {
    if (user?.availability !== 'available' || !navigator.geolocation) return;
    const controller = new AbortController();
    let running = false;
    const heartbeat = async () => {
      if (
        running ||
        document.visibilityState !== 'visible' ||
        controller.signal.aborted
      )
        return;
      running = true;
      try {
        const position = await new Promise<GeolocationPosition>(
          (resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: false,
              timeout: 15000,
              maximumAge: 60000,
            }),
        );
        if (controller.signal.aborted) return;
        if (Date.now() - position.timestamp > 120000)
          throw new Error(
            'Lokasi sudah lama. Perbarui lokasi agar tetap terlihat di pencarian.',
          );
        const next = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        await api(
          '',
          {
            action: 'presence',
            availability: 'available',
            serviceRadius: Number(user.service_radius || 10),
            ...next,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setPresenceError('');
        setData((current) =>
          current.user?.id === user.id
            ? {
                ...current,
                user: { ...current.user, location_updated: Date.now() },
              }
            : current,
        );
      } catch {
        if (!controller.signal.aborted)
          setPresenceError(
            'Lokasi belum diperbarui. Periksa izin lokasi dan koneksi. Status pencarian berakhir setelah 30 menit tanpa pembaruan.',
          );
      } finally {
        running = false;
      }
    };
    void heartbeat();
    const timer = window.setInterval(() => void heartbeat(), 60000);
    const visible = () => {
      void heartbeat();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [user?.availability, user?.id, user?.service_radius]);
  useEffect(() => {
    if (
      !user ||
      busy ||
      !['near', 'activity', 'detail', 'home', 'profile'].includes(page)
    )
      return;
    let stopped = false;
    let running = false;
    const sync = async () => {
      if (running || document.visibilityState !== 'visible') return;
      running = true;
      try {
        if (page === 'detail' && detail?.job?.id) {
          const next = await api(
            '?view=detail&id=' + encodeURIComponent(detail.job.id),
          );
          if (!stopped) setDetail(next);
          if (thread?.id) {
            const messages = await api(
              '?view=messages&id=' + encodeURIComponent(thread.id),
            );
            if (!stopped)
              setThread((current) =>
                current?.id === thread.id
                  ? { ...current, messages: messages.messages }
                  : current,
              );
          }
        } else {
          await refresh();
        }
        if (!stopped) setSyncError('');
      } catch {
        if (!stopped)
          setSyncError(
            'Pembaruan otomatis tertunda. Periksa koneksi lalu tekan Perbarui.',
          );
      } finally {
        running = false;
      }
    };
    const timer = window.setInterval(() => void sync(), 20000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync();
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user?.id, page, detail?.job?.id, thread?.id, busy, refresh]);
  const filtered = data.jobs;
  const hasSearchFilters = Boolean(
    query.trim() || category !== 'Semua' || radius !== 'all',
  );
  const resetSearch = () => {
    setLoading(true);
    setQuery('');
    setCategory('Semua');
    setRadius('all');
    setOffset(0);
  };
  const jobCard = (j: Row) => (
    <button className="job-card" key={j.id} onClick={() => openJob(j.id)}>
      <div className="job-top">
        <span className="category">
          <Leaf size={15} />
          {j.category}
        </span>
        <span className="subtle">
          {j.distance !== null ? `± ${j.distance} km` : j.area}
        </span>
      </div>
      <h3>{j.title}</h3>
      <p className="job-description">{j.description}</p>
      <div className="meta">
        <MapPin size={15} />
        {j.area}
        <span>·</span>
        <Clock size={15} />
        {date(j.schedule)}
      </div>
      <div className="job-bottom">
        <div>
          <strong>{rupiah(j.budget)}</strong>
          <small>Anggaran · Bisa nego</small>
        </div>
        <span className="round">
          <ArrowUpRight size={20} />
        </span>
      </div>
      <div className="small muted">
        {j.owner_name} · {j.offer_count} penawaran
        {j.owner_verification === 'verified' && (
          <span className="trust-inline">
            <ShieldCheck size={13} /> Terverifikasi
          </span>
        )}
      </div>
    </button>
  );
  const gate = () =>
    !user ? (
      <div className="callout">
        <h3>Masuk untuk melanjutkan</h3>
        <p>Satu akun untuk mencari bantuan dan menawarkan kemampuan.</p>
        <button className="primary" onClick={() => go('login')}>
          Masuk dengan Google
        </button>
      </div>
    ) : user.verification === 'pending' ? (
      <div className="callout verification-gate">
        <ShieldCheck />
        <h3>Pemeriksaan sedang ditinjau</h3>
        <p>
          Permohonan Anda sudah diterima. Lihat konfirmasi jadwal pertemuan di
          Akun saya. Setelah identitas disetujui, Anda dapat memasang kebutuhan
          atau menawar sesi latihan.
        </p>
        <button onClick={() => go('verification')}>Lihat status akun</button>
      </div>
    ) : user.verification === 'rejected' ? (
      <div className="callout verification-gate">
        <ShieldCheck />
        <h3>Perlu perbaikan data</h3>
        <p>
          Pengelola meminta pemeriksaan ulang. Buka akun Anda, perbarui data
          yang diperlukan, lalu ajukan pemeriksaan kembali.
        </p>
        <button onClick={() => go('profile')}>Perbarui akun</button>
      </div>
    ) : user.verification !== 'verified' ? (
      <div className="callout verification-gate">
        <ShieldCheck />
        <h3>Lengkapi akun untuk mulai</h3>
        <p>
          Untuk menjaga keamanan warga, akun diperiksa sebelum memasang
          kebutuhan atau menawar sesi latihan.
        </p>
        <ol className="verification-steps">
          <li>Isi nama, wilayah, dan nomor WhatsApp di akun.</li>
          <li>Ajukan janji pemeriksaan dengan referensi gampong.</li>
          <li>Ikuti jadwal yang dikonfirmasi, lalu lihat hasil pemeriksaan.</li>
        </ol>
        <button onClick={() => go('verification')}>Lengkapi akun</button>
      </div>
    ) : null;
  return (
    <>
      {showSplash && (
        <div className="splash-screen" role="status" aria-live="polite">
          <div className="splash-orbit splash-orbit-one" />
          <div className="splash-orbit splash-orbit-two" />
          <button className="splash-skip" onClick={() => setShowSplash(false)}>
            Lewati sambutan
          </button>
          <div className="splash-card">
            <div className="splash-logo-wrap">
              <img
                className="splash-logo"
                src="/brand/logo.png"
                alt="BantuSiap"
                width={88}
                height={88}
              />
            </div>
            <div className="splash-kicker">SELAMAT DATANG</div>
            <h1>BantuSiap</h1>
            <p className="splash-tagline">Bantu dekat, peluang makin dekat.</p>
            <p className="splash-description">
              Temukan bantuan tepercaya dan tawarkan kemampuan di sekitar Anda.
            </p>
            <div className="splash-points" aria-label="Manfaat BantuSiap">
              <span>
                <UsersRound size={16} />
                Warga terhubung
              </span>
              <span>
                <ShieldCheck size={16} />
                Lebih tepercaya
              </span>
              <span>
                <Sparkles size={16} />
                Sama-sama tumbuh
              </span>
            </div>
            <button
              type="button"
              className="splash-start"
              onClick={() => setShowSplash(false)}
            >
              Mulai sekarang
            </button>
          </div>
        </div>
      )}
      <div className="app-shell">
        {menu && (
          <button
            type="button"
            tabIndex={-1}
            className="mobile-menu-backdrop"
            aria-label="Tutup menu latar"
            onClick={() => setMenu(false)}
          />
        )}
        <aside
          ref={menuPanel}
          id="app-menu"
          className={'sidebar ' + (menu ? 'expanded' : '')}
          role={menu ? 'dialog' : undefined}
          aria-modal={menu || undefined}
          aria-label={menu ? 'Menu BantuSiap' : undefined}
        >
          <button
            className="mobile-menu-close quiet"
            aria-label="Tutup menu"
            onClick={() => setMenu(false)}
          >
            <X size={22} />
          </button>
          <a className="brand" href="/" aria-label="BantuSiap beranda">
            <img
              className="brand-image"
              src="/brand/logo.png"
              alt=""
              width={40}
              height={40}
            />
            BantuSiap<span className="brand-dot">.</span>
          </a>
          <div className="location-label">
            <MapPin size={15} /> Banda Aceh
          </div>
          <nav aria-label="Navigasi utama">
            {[
              ['home', 'Beranda', House],
              ['near', 'Cari sesi latihan', Search],
              ['activity', 'Aktivitas saya', BriefcaseBusiness],
              ['profile', 'Akun saya', UserRound],
              ['rules', 'Aturan layanan', ClipboardList],
              ['support', 'Bantuan penggunaan', Handshake],
            ].map(([p, label, Icon]: any) => (
              <button
                key={p}
                className={page === p ? 'active' : ''}
                onClick={() => go(p)}
              >
                <Icon size={20} />
                {label}
              </button>
            ))}
            <a className="survey-nav-link" href="/survei">
              <ClipboardList size={20} />
              Beri masukan
            </a>
            {user?.role === 'admin' && (
              <button
                className={page === 'admin' ? 'active' : ''}
                onClick={() => void openAdmin()}
              >
                <ShieldCheck size={20} />
                Pengelola
              </button>
            )}
          </nav>
          <div className="sidebar-bottom">
            <a href="/tentang">Tentang pengembang</a>
            <div className="local-mark">
              <Leaf />
              <p>
                <strong>Mulai dari sekitar.</strong>
                <br />
                Temukan bantuan yang dekat dengan keseharian Anda.
              </p>
            </div>
            {user ? (
              <>
                <ProfileAvatar
                  userId={user.id}
                  name={user.name}
                  version={user.avatar_version}
                />
                <strong>{user.name}</strong>
                <button
                  className="quiet"
                  onClick={async () => {
                    if (await act('logout', {}, 'Anda sudah keluar.'))
                      go('home');
                  }}
                >
                  <LogOut size={17} />
                  Keluar
                </button>
              </>
            ) : (
              <button className="primary" onClick={() => go('login')}>
                Masuk / Daftar <ArrowUpRight size={18} />
              </button>
            )}
          </div>
        </aside>
        <div className="workspace" inert={menu}>
          <header className="topbar">
            <button
              className="mobile-menu quiet"
              ref={menuButton}
              aria-label="Buka menu"
              aria-expanded={menu}
              aria-controls="app-menu"
              onClick={() => setMenu(!menu)}
            >
              <Menu />
            </button>
            <img
              className="mobile-logo"
              src="/brand/logo.png"
              alt="BantuSiap"
              width={36}
              height={36}
            />
            <span className="muted">Bantuan & peluang di sekitar Anda</span>
            <span className="pilot-pill">Uji coba terbatas</span>
            <div className="top-actions">
              {user ? (
                <button
                  type="button"
                  className="account-pill"
                  aria-label={`Buka akun ${user.name}`}
                  title={user.name}
                  onClick={() => go('profile')}
                >
                  <ProfileAvatar
                    userId={user.id}
                    name={user.name}
                    version={user.avatar_version}
                  />
                  <span className="account-name">{user.name}</span>
                </button>
              ) : (
                <button className="quiet" onClick={() => go('login')}>
                  Masuk
                </button>
              )}
              <button
                className="primary post-shortcut"
                aria-label="Pasang kebutuhan"
                onClick={() => go('post')}
              >
                <Plus size={18} />
                <span className="desktop-post-label">Pasang kebutuhan</span>
                <span className="mobile-post-label">Pasang</span>
              </button>
            </div>
          </header>
          <main id="main-content">
            <SurveyInvitation page={page} />
            {user && <ConsentPanel key={user.id} user={user} />}
            {page === 'support' && <SupportPanel user={user} />}
            <div aria-live="polite">
              {notice && (
                <div className="success">
                  <Check size={18} />
                  {notice}
                  <button
                    className="quiet"
                    aria-label="Tutup pemberitahuan"
                    onClick={() => setNotice('')}
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
            {syncError && page !== 'detail' && (
              <p className="callout" role="status">
                {syncError}
              </p>
            )}
            {error && (
              <div className="error" role="alert">
                {error}
                <button
                  className="quiet"
                  onClick={() => {
                    setError('');
                    if (retryLocation) void locate();
                    else refresh().catch((e) => setError(e.message));
                  }}
                >
                  Coba lagi
                </button>
              </div>
            )}
            {(page === 'home' || page === 'near') && (
              <>
                {page === 'home' ? (
                  <>
                    <HomeSlideshow navigate={go} />
                    {dataLoaded && <GettingStarted user={user} navigate={go} />}
                  </>
                ) : (
                  <div className="page-heading">
                    <div>
                      <div className="eyebrow">TEMUKAN PELUANG</div>
                      <h1>Sesi latihan di sekitar Anda</h1>
                      <p className="muted">
                        Cari berdasarkan kemampuan, gampong, dan jarak.
                      </p>
                    </div>
                    <span className="heading-mark">
                      <Search size={45} />
                    </span>
                  </div>
                )}
                <section className="opportunities-section">
                  <div className="section-heading">
                    <h2>
                      {page === 'home' ? 'Peluang terbaru' : 'Daftar sesi latihan'}
                    </h2>
                    <span className="muted">{filtered.length} sesi latihan</span>
                  </div>
                  <div className="searchbar">
                    <Search size={20} />
                    <input
                      aria-label="Cari sesi latihan atau gampong"
                      value={query}
                      onChange={(e) => {
                        setOffset(0);
                        setQuery(e.target.value);
                      }}
                      placeholder="Cari sesi latihan atau nama gampong…"
                    />
                    <button className="quiet" disabled={busy} onClick={locate}>
                      <Navigation size={17} />
                      {geo ? 'Perbarui lokasi' : 'Gunakan lokasi'}
                    </button>
                  </div>
                  <div className="filters">
                    <div className="chips">
                      {['Semua', ...cats].map((c) => (
                        <button
                          aria-pressed={category === c}
                          className={category === c ? 'selected' : ''}
                          key={c}
                          onClick={() => {
                            setOffset(0);
                            setCategory(c);
                          }}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    {geo && (
                      <select
                        aria-label="Jarak maksimum"
                        value={radius}
                        onChange={(e) => {
                          setOffset(0);
                          setRadius(e.target.value);
                        }}
                      >
                        <option value="all">Semua jarak</option>
                        <option value="1">Dalam 1 km</option>
                        <option value="3">Dalam 3 km</option>
                        <option value="5">Dalam 5 km</option>
                        <option value="10">Dalam 10 km</option>
                      </select>
                    )}
                  </div>
                  {loading ? (
                    <p role="status">Memuat sesi latihan…</p>
                  ) : !dataLoaded ? (
                    <output>
                      Data sesi latihan belum dapat dimuat. Gunakan tombol Coba
                      lagi di atas.
                    </output>
                  ) : filtered.length ? (
                    <div className="job-grid">{filtered.map(jobCard)}</div>
                  ) : (
                    <Empty
                      title={
                        offset > 0
                          ? 'Anda sudah sampai di akhir hasil'
                          : hasSearchFilters
                            ? 'Belum ada hasil yang cocok'
                            : 'Belum ada sesi latihan ditampilkan'
                      }
                    >
                      <p>
                        {offset > 0
                          ? 'Kembali ke awal untuk menjelajahi sesi latihan yang tersedia.'
                          : hasSearchFilters
                            ? 'Coba semua kategori dan jarak, atau gunakan kata pencarian yang berbeda.'
                            : 'Anda bisa melengkapi kemampuan sambil menunggu peluang, atau memasang kebutuhan sendiri.'}
                      </p>
                      <div className="empty-actions">
                        {(hasSearchFilters || offset > 0) && (
                          <button onClick={resetSearch}>
                            Tampilkan semua sesi latihan
                          </button>
                        )}
                        <button onClick={() => go(user ? 'profile' : 'login')}>
                          Lengkapi kemampuan saya
                        </button>
                        <button className="primary" onClick={() => go('post')}>
                          <Plus size={17} /> Pasang kebutuhan
                        </button>
                      </div>
                    </Empty>
                  )}
                </section>
                {page === 'near' && user && !geo && (
                  <section
                    className="callout"
                    aria-label="Lokasi pembantu terdekat"
                  >
                    <h3>Temukan warga yang siap membantu</h3>
                    <p>
                      Izinkan lokasi untuk melihat pembantu di sekitar. Anda
                      tetap bisa mencari sesi latihan berdasarkan gampong tanpa
                      lokasi.
                    </p>
                    <button disabled={busy} onClick={locate}>
                      <Navigation size={17} /> Lihat pembantu terdekat
                    </button>
                  </section>
                )}
                {page === 'near' && user && geo && (
                  <section
                    className="nearby-panel"
                    aria-label="Warga siap membantu"
                  >
                    <div className="section-heading">
                      <div>
                        <div className="eyebrow">AKTIF DI SEKITAR</div>
                        <h2>Warga yang siap membantu</h2>
                        <p className="muted">
                          Profil terverifikasi yang sedang aktif dan berada
                          dalam radius layanan mereka.
                        </p>
                      </div>
                      <UsersRound size={23} className="section-icon" />
                    </div>
                    {data.nearbyWorkers?.length ? (
                      <div className="worker-grid">
                        {data.nearbyWorkers.map((worker: Row) => (
                          <article className="worker-card" key={worker.id}>
                            <div className="row spread">
                              <div className="worker-name">
                                <ProfileAvatar
                                  userId={worker.id}
                                  name={worker.name}
                                  version={worker.avatar_version}
                                />
                                <div>
                                  <strong>{worker.name}</strong>
                                  <span className="small muted">
                                    <MapPin size={13} /> ± {worker.distance} km
                                    · {worker.area}
                                  </span>
                                </div>
                              </div>
                              <Badge value="verified" />
                            </div>
                            <p>
                              {worker.skills ||
                                'Siap membantu sesuai kebutuhan.'}
                            </p>
                            <p className="small muted">
                              Lokasi diperbarui {date(worker.location_updated)}
                            </p>
                            <div className="worker-meta">
                              <span>
                                <Star size={14} />{' '}
                                {worker.review_count
                                  ? `${Number(worker.rating).toFixed(1)} (${worker.review_count})`
                                  : 'Belum ada ulasan'}
                              </span>
                              <span className="presence-label">
                                <span className="presence-dot on" /> Siap
                                sekarang
                              </span>
                            </div>
                            <button className="full" onClick={() => go('post')}>
                              Pasang kebutuhan untuk area ini{' '}
                              <ArrowUpRight size={16} />
                            </button>
                            <button
                              className="full quiet"
                              onClick={() => setReputationId(worker.id)}
                            >
                              Lihat profil reputasi <Star size={16} />
                            </button>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="nearby-empty">
                        <UsersRound size={24} />
                        <div>
                          <strong>
                            Belum ada pembantu yang cocok saat ini
                          </strong>
                          <p className="muted">
                            Belum ada profil yang cocok dengan lokasi dan
                            pencarian Anda. Coba semua kategori dan jarak, atau
                            pasang kebutuhan agar dapat ditemukan warga lain.
                          </p>
                          <div className="empty-actions">
                            {hasSearchFilters && (
                              <button onClick={resetSearch}>
                                Hapus filter pencarian
                              </button>
                            )}
                            <button
                              className="primary"
                              onClick={() => go('post')}
                            >
                              Pasang kebutuhan
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </section>
                )}
                {(offset > 0 ||
                  data.jobs.length === 50 ||
                  data.nearbyWorkers?.length === 50) && (
                  <nav
                    className="row spread search-pagination"
                    aria-label="Halaman hasil pencarian"
                  >
                    <button
                      disabled={offset === 0 || loading}
                      onClick={() =>
                        setOffset((value) => Math.max(0, value - 50))
                      }
                    >
                      Sebelumnya
                    </button>
                    <span>Halaman {offset / 50 + 1}</span>
                    <button
                      disabled={
                        loading ||
                        (data.jobs.length < 50 &&
                          (data.nearbyWorkers?.length || 0) < 50)
                      }
                      onClick={() => setOffset((value) => value + 50)}
                    >
                      Berikutnya
                    </button>
                  </nav>
                )}
                {page === 'home' && (
                  <>
                    <div className="maker-strip">
                      <span>
                        Dikembangkan oleh <strong>Muhammad Khairul</strong> · CV
                        Simpun Project Academy
                      </span>
                      <a href="/tentang">Kenali pengelola</a>
                    </div>
                    <section
                      className="flash-section"
                      aria-label="Kartu peluang"
                    >
                      <div className="section-heading">
                        <div>
                          <div className="eyebrow">KARTU CEPAT</div>
                          <h2>Peluang yang cocok untuk mahasiswa</h2>
                        </div>
                        <Sparkles size={23} className="section-icon" />
                      </div>
                      <div className="flash-grid">
                        <button
                          className="flash-card flash-card-lime"
                          onClick={() => go('near')}
                        >
                          <span className="flash-icon">
                            <GraduationCap size={21} />
                          </span>
                          <strong>Punya waktu luang?</strong>
                          <span>
                            Bantu tetangga, dapat pengalaman, dan tambah
                            penghasilan.
                          </span>
                          <small>Lihat peluang dekat →</small>
                        </button>
                        <button
                          className="flash-card"
                          onClick={() => {
                            setOffset(0);
                            setCategory('Pendampingan belajar');
                            go('near');
                          }}
                        >
                          <span className="flash-icon">
                            <BookOpenCheck size={21} />
                          </span>
                          <strong>Teman belajar</strong>
                          <span>
                            Berbagi ilmu untuk les, latihan, dan persiapan
                            presentasi.
                          </span>
                          <small>Cari pendampingan →</small>
                        </button>
                        <button className="flash-card" onClick={shareApp}>
                          <span className="flash-icon">
                            <Megaphone size={21} />
                          </span>
                          <strong>Ajak satu kelas</strong>
                          <span>
                            Bagikan BantuSiap ke grup kampus dan lingkungan
                            Anda.
                          </span>
                          <small>Bagikan sekarang →</small>
                        </button>
                      </div>
                    </section>
                    <section
                      className="trust-panel"
                      aria-label="Kepercayaan BantuSiap"
                    >
                      <div className="section-heading">
                        <div>
                          <div className="eyebrow">
                            DIBANGUN UNTUK SALING PERCAYA
                          </div>
                          <h2>Empat kebiasaan aman</h2>
                        </div>
                        <BadgeCheck size={23} className="section-icon" />
                      </div>
                      <div className="trust-card-grid">
                        <article className="trust-card">
                          <BadgeCheck size={19} />
                          <strong>Identitas diperiksa</strong>
                          <span>
                            Profil yang sudah diperiksa mendapat tanda
                            terverifikasi.
                          </span>
                        </article>
                        <article className="trust-card">
                          <UsersRound size={19} />
                          <strong>Kesepakatan jelas</strong>
                          <span>
                            Harga, jadwal, dan rincian sesi latihan tercatat
                            sebelum mulai.
                          </span>
                        </article>
                        <article className="trust-card">
                          <Handshake size={19} />
                          <strong>Bayar dengan pilihan Anda</strong>
                          <span>
                            Tunai atau transfer manual dikonfirmasi oleh kedua
                            pihak.
                          </span>
                        </article>
                        <article className="trust-card">
                          <ShieldCheck size={19} />
                          <strong>Ada pengelola</strong>
                          <span>
                            Laporan warga masuk ke tim pengelola untuk
                            ditangani.
                          </span>
                        </article>
                      </div>
                    </section>
                  </>
                )}
                <p className="footnote">
                  <ShieldCheck size={16} />
                  Alamat lengkap hanya tersedia bagi peserta dan mentor
                  terpilih.
                </p>
              </>
            )}
            {page === 'login' && (
              <div className="narrow login-surface">
                <img
                  className="login-logo"
                  src="/brand/logo.png"
                  alt="Logo BantuSiap"
                  width={68}
                  height={68}
                />
                <div className="eyebrow">AKUN BANTUSIAP</div>
                <h1>Masuk dengan Google</h1>
                <p className="muted">
                  Satu akun untuk mencari bantuan dan menawarkan kemampuan. Akun
                  Anda dibuat setelah Google mengonfirmasi identitas masuk.
                </p>
                {user ? (
                  <div className="panel">
                    <h3>Anda sudah masuk sebagai {user.name}</h3>
                    <button onClick={() => go('profile')}>Buka akun</button>
                  </div>
                ) : (
                  <div className="panel">
                    {!dataLoaded ? (
                      <div className="callout" role="status" aria-live="polite">
                        <h3>
                          {loading
                            ? 'Memeriksa koneksi masuk…'
                            : 'Koneksi masuk belum tersedia'}
                        </h3>
                        <p>
                          {loading
                            ? 'Mohon tunggu sebentar. Kami sedang menghubungkan Anda ke layanan akun.'
                            : 'Aplikasi belum dapat terhubung ke layanan akun. Periksa koneksi internet Anda, lalu coba sambungkan lagi. Jika tetap gagal, layanan mungkin sedang mengalami gangguan.'}
                        </p>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={async () => {
                            setLoading(true);
                            setError('');
                            try {
                              await refresh();
                            } catch (e) {
                              setError((e as Error).message);
                            } finally {
                              setLoading(false);
                            }
                          }}
                        >
                          {loading ? 'Menghubungkan…' : 'Coba sambungkan lagi'}
                        </button>
                      </div>
                    ) : data.googleReady ? (
                      <RegistrationForm />
                    ) : (
                      <div className="callout">
                        <h3>Login Google belum tersedia</h3>
                        <p>
                          Pengelola perlu menyelesaikan pengaturan masuk.
                          Silakan coba kembali nanti. Anda tetap dapat melihat
                          sesi latihan di beranda.
                        </p>
                      </div>
                    )}
                  </div>
                )}
                <p className="small muted">
                  Pengelola masuk melalui Google menggunakan email yang telah
                  didaftarkan.
                </p>
              </div>
            )}
            {page === 'post' && (
              <div className="narrow">
                <div className="eyebrow">PASANG KEBUTUHAN</div>
                <h1>Bantuan apa yang Anda perlukan?</h1>
                <p className="muted">
                  Rincian yang jelas membantu mentor memberikan penawaran yang
                  tepat.
                </p>
                <div className="template-strip">
                  <div>
                    <strong>Mulai dari contoh</strong>
                    <span className="small muted">
                      Isi otomatis, tetap bisa diubah.
                    </span>
                  </div>
                  <div className="template-list">
                    {postTemplates.map((template) => (
                      <button
                        type="button"
                        key={template.title}
                        className={
                          postTemplate?.title === template.title
                            ? 'template-card selected'
                            : 'template-card'
                        }
                        onClick={() => setPostTemplate(template)}
                      >
                        <span className="template-icon">
                          <Leaf size={17} />
                        </span>
                        <span>{template.title}</span>
                        <small>{rupiah(template.budget)} mulai</small>
                      </button>
                    ))}
                  </div>
                </div>
                {postTemplate?.repeatId && (
                  <div className="panel repeat-notice" role="status">
                    <strong>Kebutuhan baru dari pengalaman sebelumnya</strong>
                    <p>
                      Periksa kembali rincian dan anggaran, lalu isi alamat
                      serta waktu yang baru. Mentor sebelumnya tidak otomatis
                      dipilih. Kebutuhan baru hanya terbit setelah Anda menekan
                      “Pasang kebutuhan”.
                    </p>
                    <button type="button" onClick={() => setPostTemplate(null)}>
                      Mulai dari formulir kosong
                    </button>
                  </div>
                )}
                {gate() || (
                  <form
                    key={
                      postTemplate?.repeatId ||
                      postTemplate?.title ||
                      'blank-post'
                    }
                    className="panel"
                    onSubmit={submit(async (d) => {
                      const r = await act(
                        'job-create',
                        {
                          ...d,
                          schedule: new Date(String(d.schedule)).toISOString(),
                          lat: d.attach === 'on' ? geo?.lat : null,
                          lng: d.attach === 'on' ? geo?.lng : null,
                        },
                        'Kebutuhan berhasil dipasang.',
                      );
                      if (r) await openJob(r.id);
                    })}
                  >
                    <Field label="Judul kebutuhan">
                      <input
                        name="title"
                        minLength={5}
                        maxLength={120}
                        required
                        placeholder="Contoh: Potong rumput halaman rumah"
                        defaultValue={postTemplate?.title || ''}
                      />
                    </Field>
                    <div className="two-col">
                      <Field label="Kategori">
                        <select
                          name="category"
                          defaultValue={postTemplate?.category || cats[0]}
                        >
                          {cats.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Anggaran jasa (Rp)">
                        <input
                          type="number"
                          name="budget"
                          min={1000}
                          max={100000000}
                          step={1000}
                          required
                          placeholder="100000"
                          defaultValue={postTemplate?.budget || ''}
                        />
                      </Field>
                    </div>
                    <Field label="Gampong / wilayah">
                      <input
                        name="area"
                        required
                        minLength={2}
                        maxLength={100}
                        defaultValue={postTemplate?.area || user.area}
                      />
                    </Field>
                    <Field label="Alamat lengkap (hanya untuk pihak terkait)">
                      <textarea
                        name="address"
                        minLength={5}
                        maxLength={500}
                        required
                        rows={2}
                      />
                    </Field>
                    <Field label="Waktu sesi latihan">
                      <input type="datetime-local" name="schedule" required />
                    </Field>
                    <Field label="Rincian sesi latihan, alat, dan bahan">
                      <textarea
                        name="description"
                        minLength={15}
                        maxLength={4000}
                        required
                        rows={5}
                        defaultValue={postTemplate?.description || ''}
                        placeholder="Jelaskan luas/jumlah, hasil yang diharapkan, serta siapa yang menyediakan alat dan bahan."
                      />
                    </Field>
                    <div className="location-box">
                      <button type="button" onClick={locate} disabled={busy}>
                        <Navigation size={17} />
                        Tentukan lokasi saya
                      </button>
                      {geo && (
                        <label className="checkbox">
                          <input name="attach" type="checkbox" />
                          Lokasi saya adalah lokasi sesi latihan; gunakan untuk
                          pencarian sekitar.
                        </label>
                      )}
                    </div>
                    <p className="small muted">
                      Harga akhir mengikuti penawaran yang Anda pilih.
                      Pembayaran langsung setelah hasil diterima. Biaya tambahan
                      harus disepakati dahulu.
                    </p>
                    <button className="primary full" disabled={busy}>
                      Pasang kebutuhan <ArrowUpRight size={18} />
                    </button>
                  </form>
                )}
              </div>
            )}
            {page === 'activity' && (
              <>
                <div className="page-heading">
                  <div>
                    <div className="eyebrow">RIWAYAT & PEKERJAAN AKTIF</div>
                    <h1>Aktivitas saya</h1>
                    <p className="muted">
                      Kebutuhan Anda dan sesi latihan yang Anda tawar, tersimpan
                      dalam akun.
                    </p>
                  </div>
                </div>
                {!user ? (
                  gate()
                ) : (
                  <ActivityHistory
                    key={user.id}
                    load={api}
                    summary={data.accountSummary || {}}
                    onOpen={openJob}
                    onRepeat={repeatJob}
                    onShare={setExperienceId}
                    disabled={busy}
                    onRefresh={refresh}
                  />
                )}
                {user && data.reports.length > 0 && (
                  <section className="divider">
                    <h2>Laporan saya</h2>
                    {data.reports.map((r: Row) => (
                      <div className="panel" key={r.id}>
                        <Badge value={r.status} />
                        <p>{r.reason}</p>
                        {r.resolution && (
                          <p>Jawaban pengelola: {r.resolution}</p>
                        )}
                      </div>
                    ))}
                  </section>
                )}
              </>
            )}
            {page === 'detail' &&
              detail &&
              (() => {
                const j = detail.job,
                  owner = user?.id === j.owner,
                  worker = user?.id === j.worker,
                  party = owner || worker;
                return (
                  <>
                    <button className="quiet back" onClick={() => go('near')}>
                      <ArrowLeft size={17} />
                      Kembali ke sesi latihan
                    </button>
                    {user && (party || user.role === 'admin') && j.worker && (
                      <AgreementPanel key={j.id} user={user} jobId={j.id} />
                    )}
                    <div className="detail-layout">
                      <section>
                        <div className="row">
                          <span className="category">{j.category}</span>
                          <Badge value={j.status} />
                        </div>
                        <div className="detail-title-row">
                          <h1>{j.title}</h1>
                          {j.status === 'open' && (
                            <button
                              className="quiet share-button"
                              type="button"
                              onClick={shareJob}
                              aria-label="Bagikan sesi latihan"
                            >
                              <Share2 size={17} />
                              Bagikan
                            </button>
                          )}
                        </div>
                        {party && j.status === 'completed' && (
                          <section className="panel completion-panel">
                            <h3>Terima kasih sudah saling membantu</h3>
                            <p className="small muted">
                              Hasil sesi latihan sudah diterima peserta. Status
                              pembayaran dicatat terpisah di rincian.
                            </p>
                            <CompletedActions
                              owner={owner}
                              disabled={busy}
                              onRepeat={() => void repeatJob(j.id)}
                              onShare={() => setExperienceId(j.id)}
                            />
                          </section>
                        )}
                        <div className="meta">
                          <MapPin size={17} />
                          {j.area}
                          <span>·</span>
                          {date(j.schedule)}
                        </div>
                        <div className="panel details">
                          <h3>Yang perlu dikerjakan</h3>
                          <p className="prewrap">{j.description}</p>
                          <dl>
                            <dt>Peserta</dt>
                            <dd className="person-with-avatar">
                              <ProfileAvatar
                                userId={j.owner}
                                name={j.owner_name}
                                version={j.owner_avatar_version}
                              />
                              {j.owner_name}{' '}
                              <Badge value={j.owner_verification} />
                              {user && (
                                <button
                                  className="quiet"
                                  onClick={() => setReputationId(j.owner)}
                                >
                                  Lihat reputasi
                                </button>
                              )}
                            </dd>
                            {j.worker_name && (
                              <>
                                <dt>Mentor terpilih</dt>
                                <dd className="person-with-avatar">
                                  <ProfileAvatar
                                    userId={j.worker}
                                    name={j.worker_name}
                                    version={j.worker_avatar_version}
                                  />
                                  {j.worker_name}
                                  {user && (
                                    <button
                                      className="quiet"
                                      onClick={() => setReputationId(j.worker)}
                                    >
                                      Lihat reputasi
                                    </button>
                                  )}
                                </dd>
                              </>
                            )}
                            {j.address && (
                              <>
                                <dt>Alamat lengkap</dt>
                                <dd>{j.address}</dd>
                              </>
                            )}
                            <dt>Pembayaran</dt>
                            <dd>
                              {detail.payment
                                ? detail.payment.provider === 'cash'
                                  ? detail.payment.status === 'settled'
                                    ? 'Tunai langsung — penerimaan dikonfirmasi mentor.'
                                    : 'Tunai langsung — menunggu mentor mengonfirmasi penerimaan.'
                                  : detail.payment.provider === 'transfer'
                                    ? detail.payment.status === 'settled'
                                      ? 'Transfer atau QRIS manual — penerimaan dikonfirmasi mentor.'
                                      : 'Transfer atau QRIS manual — menunggu mentor mengonfirmasi penerimaan.'
                                    : detail.payment.provider === 'midtrans'
                                      ? 'Pembayaran online melalui Midtrans.'
                                      : 'Sandbox BantuSiap — simulasi tanpa uang nyata.'
                                : 'Pembayaran dilakukan setelah hasil sesi latihan diterima. Pilih metode yang tersedia pada halaman ini.'}
                            </dd>
                          </dl>
                        </div>
                        {party &&
                          j.worker &&
                          [
                            'agreed',
                            'working',
                            'submitted',
                            'completed',
                          ].includes(j.status) && (
                            <section className="panel contact-panel">
                              <h3>Hubungi {owner ? 'mentor' : 'peserta'}</h3>
                              <p>
                                {detail.contact?.name ||
                                  (owner ? j.worker_name : j.owner_name)}
                              </p>
                              {detail.contact ? (
                                <ContactActions
                                  phone={detail.contact.phone}
                                  message={`Halo ${detail.contact.name}, saya ${user.name} dari BantuSiap. Saya ingin koordinasi sesi latihan: ${j.title}.`}
                                />
                              ) : (
                                <p className="small muted">
                                  Kontak belum tersedia. Gunakan percakapan
                                  sesi latihan atau hubungi pengelola.
                                </p>
                              )}
                              <p className="small muted">
                                Kontak hanya tersedia bagi peserta dan mentor
                                terpilih setelah kesepakatan. Percakapan
                                WhatsApp tidak tersimpan di BantuSiap. Tetap
                                catat harga, hasil sesi latihan, dan konfirmasi
                                pembayaran di aplikasi ini.
                              </p>
                            </section>
                          )}
                        {party && (
                          <section className="panel">
                            <h3>Langkah berikutnya</h3>
                            <div className="actions">
                              {owner && j.status === 'open' && (
                                <button
                                  disabled={busy}
                                  onClick={() => updateJob('cancel')}
                                >
                                  Batalkan kebutuhan
                                </button>
                              )}
                              {worker && j.status === 'agreed' && (
                                <button
                                  className="primary"
                                  disabled={busy}
                                  onClick={() => updateJob('start')}
                                >
                                  Mulai sesi latihan
                                </button>
                              )}
                              {worker && j.status === 'working' && (
                                <button
                                  className="primary"
                                  disabled={busy}
                                  onClick={() => updateJob('finish')}
                                >
                                  Ajukan hasil selesai
                                </button>
                              )}
                              {owner && j.status === 'submitted' && (
                                <>
                                  <button
                                    className="primary"
                                    disabled={busy}
                                    onClick={() => updateJob('complete')}
                                  >
                                    Terima hasil sesi latihan
                                  </button>
                                  <form
                                    onSubmit={submit(async (d) => {
                                      await updateJob('rework', d);
                                    })}
                                  >
                                    <Field label="Bagian yang perlu diperbaiki">
                                      <textarea
                                        name="note"
                                        minLength={5}
                                        required
                                      />
                                    </Field>
                                    <button disabled={busy}>
                                      Minta perbaikan
                                    </button>
                                  </form>
                                </>
                              )}
                              {j.status === 'completed' && (
                                <>
                                  <Badge value={j.payment} />
                                  {owner &&
                                    j.payment === 'unpaid' &&
                                    !detail.payment && (
                                      <>
                                        {(data.onlinePaymentAvailable ||
                                          data.paymentTestEnabled) && (
                                          <button
                                            className="primary"
                                            disabled={busy}
                                            onClick={() =>
                                              updateJob(
                                                'payment-create',
                                                {},
                                                data.paymentMode === 'sandbox'
                                                  ? 'Tagihan uji berhasil dibuat.'
                                                  : 'Tagihan pembayaran berhasil dibuat.',
                                              )
                                            }
                                          >
                                            <CreditCard size={17} />
                                            {data.paymentMode === 'sandbox'
                                              ? 'Uji pembayaran di aplikasi'
                                              : 'Buat tagihan pembayaran'}
                                          </button>
                                        )}
                                        <button
                                          disabled={busy}
                                          onClick={() =>
                                            updateJob(
                                              'paid',
                                              { method: 'cash' },
                                              'Pembayaran tunai dicatat. Mentor perlu mengonfirmasi uang diterima.',
                                            )
                                          }
                                        >
                                          <Banknote size={17} />
                                          Saya sudah membayar tunai
                                        </button>
                                        <button
                                          disabled={busy}
                                          onClick={() =>
                                            updateJob(
                                              'paid',
                                              { method: 'transfer' },
                                              'Transfer atau QRIS manual dicatat. Mentor perlu mengonfirmasi penerimaan.',
                                            )
                                          }
                                        >
                                          <ArrowRightLeft size={17} />
                                          Saya sudah transfer / QRIS
                                        </button>
                                        <div className="payment-destination">
                                          <strong>
                                            Bayar langsung kepada{' '}
                                            {j.worker_name}
                                          </strong>
                                          <p>
                                            Serahkan tunai kepada mentor, atau
                                            minta rekening/QRIS miliknya melalui
                                            percakapan sesi latihan. Cocokkan nama
                                            penerima sebelum membayar.
                                          </p>
                                          <p>
                                            Biaya layanan BantuSiap untuk
                                            pembayaran langsung saat ini Rp0.
                                            Tombol konfirmasi hanya mencatat
                                            pembayaran; tidak mengirim uang.
                                          </p>
                                          {data.manualPaymentInstructions && (
                                            <p className="small muted">
                                              {data.manualPaymentInstructions}
                                            </p>
                                          )}
                                        </div>
                                      </>
                                    )}
                                  {owner &&
                                    j.payment === 'unpaid' &&
                                    detail.payment &&
                                    ['pending', 'failed', 'cancelled'].includes(
                                      detail.payment.status,
                                    ) && (
                                      <div className="callout">
                                        <p>
                                          {detail.payment.provider ===
                                          'midtrans'
                                            ? 'Periksa status penyedia sebelum mengganti metode untuk menghindari pembayaran ganda.'
                                            : 'Ingin memakai tunai, transfer, atau membuat ulang tagihan? Tutup tagihan ini terlebih dahulu.'}
                                        </p>
                                        <button
                                          disabled={busy}
                                          onClick={() =>
                                            updateJob(
                                              'payment-reset',
                                              {},
                                              'Tagihan ditutup. Silakan pilih pembayaran kembali.',
                                            )
                                          }
                                        >
                                          {detail.payment.provider ===
                                          'midtrans'
                                            ? 'Periksa tagihan untuk ganti metode'
                                            : 'Ganti metode pembayaran'}
                                        </button>
                                      </div>
                                    )}
                                  {detail.payment && (
                                    <div className="sandbox-payment">
                                      <div className="row spread">
                                        <div>
                                          <span className="sandbox-label">
                                            {detail.payment.provider === 'cash'
                                              ? 'TUNAI · PEMBAYARAN LANGSUNG'
                                              : detail.payment.provider ===
                                                  'transfer'
                                                ? 'TRANSFER / QRIS · MANUAL'
                                                : detail.payment.provider ===
                                                    'midtrans'
                                                  ? detail.payment.mode ===
                                                    'live'
                                                    ? 'MIDTRANS · PEMBAYARAN NYATA'
                                                    : 'MIDTRANS · SANDBOX'
                                                  : 'SANDBOX · TANPA UANG NYATA'}
                                          </span>
                                          <h3>
                                            {detail.payment.provider ===
                                              'cash' ||
                                            detail.payment.provider ===
                                              'transfer'
                                              ? 'Ringkasan pembayaran langsung'
                                              : detail.payment.provider ===
                                                  'midtrans'
                                                ? 'Ringkasan tagihan pembayaran'
                                                : 'Ringkasan tagihan uji'}
                                          </h3>
                                        </div>
                                        <PaymentBadge
                                          value={detail.payment.status}
                                        />
                                      </div>
                                      <dl className="payment-breakdown">
                                        <div>
                                          <dt>Untuk mentor</dt>
                                          <dd>
                                            {rupiah(detail.payment.amount)}
                                          </dd>
                                        </div>
                                        <div>
                                          <dt>Biaya layanan BantuSiap</dt>
                                          <dd>
                                            {rupiah(
                                              detail.payment.platform_fee,
                                            )}
                                          </dd>
                                        </div>
                                        <div className="payment-total">
                                          <dt>
                                            {detail.payment.mode === 'sandbox'
                                              ? 'Total simulasi'
                                              : 'Total pembayaran'}
                                          </dt>
                                          <dd>
                                            {rupiah(detail.payment.total)}
                                          </dd>
                                        </div>
                                      </dl>
                                      <p className="small muted payment-destination-note">
                                        {detail.payment.mode === 'sandbox'
                                          ? 'Ini simulasi. Tidak ada uang yang dikirim atau diterima.'
                                          : ['cash', 'transfer'].includes(
                                                detail.payment.provider,
                                              )
                                            ? `Penerima: ${j.worker_name}. Pembayaran diberikan langsung kepada mentor; BantuSiap tidak menampung atau memotong dana ini.`
                                            : 'Dana diproses melalui penyedia pembayaran. Status pembayaran berhasil belum berarti uang sudah diteruskan ke rekening mentor; penyaluran oleh pengelola harus dikonfirmasi terpisah.'}
                                      </p>
                                      <p className="small muted">
                                        Referensi {detail.payment.reference}
                                      </p>
                                      {owner &&
                                        detail.payment.provider ===
                                          'midtrans' &&
                                        detail.payment.status === 'pending' &&
                                        detail.payment.checkout_url && (
                                          <a
                                            className="button primary full payment-link"
                                            href={detail.payment.checkout_url}
                                            target="_blank"
                                            rel="noreferrer"
                                          >
                                            <CreditCard size={17} />
                                            Buka halaman pembayaran
                                          </a>
                                        )}
                                      {owner &&
                                        detail.payment.provider === 'sandbox' &&
                                        data.paymentTestEnabled &&
                                        detail.payment.status === 'pending' && (
                                          <button
                                            className="primary full"
                                            disabled={busy}
                                            onClick={() =>
                                              updateJob(
                                                'payment-simulate',
                                                {},
                                                'Pembayaran uji berhasil disimulasikan.',
                                              )
                                            }
                                          >
                                            Simulasikan pembayaran berhasil
                                          </button>
                                        )}
                                      {detail.payment.status === 'pending' &&
                                        worker && (
                                          <p className="small muted">
                                            {detail.payment.provider ===
                                            'midtrans'
                                              ? 'Menunggu konfirmasi pembayaran dari Midtrans. Status akan diperbarui setelah notifikasi diterima.'
                                              : 'Menunggu peserta menyelesaikan pembayaran.'}
                                          </p>
                                        )}
                                    </div>
                                  )}
                                  {worker &&
                                    j.payment === 'declared' &&
                                    detail.payment?.status !== 'settled' && (
                                      <button
                                        className="primary"
                                        disabled={busy}
                                        onClick={() => updateJob('received')}
                                      >
                                        {detail.payment
                                          ? detail.payment.provider === 'cash'
                                            ? 'Konfirmasi uang tunai diterima'
                                            : detail.payment.provider ===
                                                'transfer'
                                              ? 'Konfirmasi transfer diterima'
                                              : detail.payment.provider ===
                                                  'midtrans'
                                                ? 'Konfirmasi pembayaran diterima'
                                                : 'Konfirmasi saldo uji diterima'
                                          : 'Konfirmasi uang diterima'}
                                      </button>
                                    )}
                                </>
                              )}
                              {['agreed', 'working', 'submitted'].includes(
                                j.status,
                              ) && (
                                <p className="muted small">
                                  Untuk pembatalan setelah sepakat atau
                                  perselisihan, kirim laporan kepada pengelola.
                                </p>
                              )}
                            </div>
                          </section>
                        )}
                        {detail.offers.length > 0 && (
                          <section>
                            <h2>
                              {owner ? 'Penawaran masuk' : 'Penawaran saya'}
                            </h2>
                            {detail.offers.map((o: Row) => (
                              <article className="panel" key={o.id}>
                                <div className="row spread">
                                  <h3 className="person-with-avatar">
                                    <ProfileAvatar
                                      userId={o.worker}
                                      name={o.name}
                                      version={o.avatar_version}
                                    />
                                    {owner ? o.name : 'Tawaran Anda'}
                                    {owner && (
                                      <button
                                        className="quiet"
                                        onClick={() =>
                                          setReputationId(o.worker)
                                        }
                                      >
                                        Lihat reputasi
                                      </button>
                                    )}
                                  </h3>
                                  <strong>{rupiah(o.price)}</strong>
                                </div>
                                <div className="row">
                                  <Badge value={o.verification} />
                                  <span className="small muted">
                                    {o.review_count
                                      ? `${Number(o.rating).toFixed(1)} / 5 · ${o.review_count} ulasan`
                                      : 'Belum ada ulasan'}
                                  </span>
                                </div>
                                <p className="prewrap">{o.message}</p>
                                <div className="actions">
                                  <button
                                    onClick={() => openThread(o)}
                                    disabled={busy}
                                  >
                                    <MessageCircle size={17} />
                                    Percakapan
                                  </button>
                                  {owner && j.status === 'open' && (
                                    <button
                                      className="primary"
                                      disabled={
                                        busy ||
                                        o.verification !== 'verified' ||
                                        !!o.suspended
                                      }
                                      onClick={() =>
                                        updateJob(
                                          'accept',
                                          { offerId: o.id, price: o.price },
                                          'Penawaran diterima. Harga tersimpan dalam kesepakatan.',
                                        )
                                      }
                                    >
                                      Pilih & sepakati {rupiah(o.price)}
                                    </button>
                                  )}
                                  {j.worker === o.worker && (
                                    <span className="badge verified">
                                      Terpilih
                                    </span>
                                  )}
                                </div>
                              </article>
                            ))}
                          </section>
                        )}
                        {thread && (
                          <section className="panel">
                            <div className="row spread">
                              <h3>Percakapan penawaran</h3>
                              <button
                                className="quiet"
                                onClick={() => openThread(thread)}
                                disabled={busy}
                              >
                                Perbarui
                              </button>
                            </div>
                            <p className="small muted">
                              Percakapan hanya dapat dibaca peserta dan mentor
                              pada penawaran ini. Pesan diperbarui otomatis
                              setiap 20 detik saat halaman terbuka.
                            </p>
                            {syncError && (
                              <p role="status" className="callout">
                                {syncError}
                              </p>
                            )}
                            <div className="messages">
                              {thread.messages.length ? (
                                thread.messages.map((m: Row) => (
                                  <div
                                    key={m.id}
                                    className={
                                      'message ' +
                                      (m.sender === user?.id ? 'mine' : '')
                                    }
                                  >
                                    <small>
                                      {m.name} · {date(m.created)}
                                    </small>
                                    <p>{m.body}</p>
                                  </div>
                                ))
                              ) : (
                                <p className="muted">
                                  Belum ada pesan. Tanyakan rincian sebelum
                                  menyepakati sesi latihan.
                                </p>
                              )}
                            </div>
                            <form
                              onSubmit={submit(async (d, f) => {
                                if (
                                  await act(
                                    'message',
                                    { offerId: thread.id, body: d.body },
                                    'Pesan terkirim.',
                                  )
                                ) {
                                  f.reset();
                                  await openThread(thread);
                                }
                              })}
                            >
                              <Field label="Pesan">
                                <textarea
                                  name="body"
                                  maxLength={2000}
                                  required
                                  rows={2}
                                />
                              </Field>
                              <button className="primary" disabled={busy}>
                                Kirim pesan <Send size={16} />
                              </button>
                            </form>
                          </section>
                        )}
                        {party &&
                          j.status === 'completed' &&
                          !detail.reviews.some(
                            (r: Row) => r.author === user?.id,
                          ) && (
                            <form
                              className="panel"
                              onSubmit={submit(async (d) => {
                                await updateJob(
                                  'review',
                                  d,
                                  'Ulasan tersimpan.',
                                );
                              })}
                            >
                              <h3>Bagaimana pengalaman Anda?</h3>
                              <Field label="Nilai">
                                <select name="rating">
                                  <option value="5">5 — Sangat baik</option>
                                  <option value="4">4 — Baik</option>
                                  <option value="3">3 — Cukup</option>
                                  <option value="2">2 — Kurang</option>
                                  <option value="1">1 — Buruk</option>
                                </select>
                              </Field>
                              <Field label="Ulasan">
                                <textarea
                                  name="body"
                                  minLength={3}
                                  maxLength={1000}
                                  required
                                />
                              </Field>
                              <p className="small muted">
                                Tulis pengalaman kerja secara jujur. Hindari
                                nomor telepon, alamat lengkap, atau data
                                pribadi. Nilai Anda ikut membentuk reputasi
                                pihak terkait.
                              </p>
                              <button disabled={busy}>Simpan ulasan</button>
                            </form>
                          )}
                        {detail.reviews.length > 0 && (
                          <section className="panel">
                            <h3>Ulasan sesi latihan</h3>
                            {detail.reviews.map((r: Row) => (
                              <div key={r.id}>
                                <strong>
                                  {r.name} · {r.rating}/5
                                </strong>
                                <p>{r.body}</p>
                              </div>
                            ))}
                          </section>
                        )}
                        {detail.events.length > 0 && (
                          <section className="panel">
                            <h3>Riwayat sesi latihan</h3>
                            <ol className="timeline">
                              {detail.events.map((e: Row) => (
                                <li key={e.id}>
                                  <strong>{e.note}</strong>
                                  <div className="small muted">
                                    {e.name} · {date(e.created)}
                                  </div>
                                </li>
                              ))}
                            </ol>
                          </section>
                        )}
                      </section>
                      <aside>
                        <div className="price-panel">
                          <span className="muted">
                            {j.price ? 'Harga disepakati' : 'Anggaran peserta'}
                          </span>
                          <h2>{rupiah(j.price || j.budget)}</h2>
                          <p className="muted">
                            {j.price
                              ? 'Biaya tambahan perlu kesepakatan baru.'
                              : 'Ajukan harga sesuai cakupan sesi latihan.'}
                          </p>
                          {j.status === 'open' &&
                            !owner &&
                            (gate() || (
                              <form
                                onSubmit={submit(async (d) => {
                                  await updateJob(
                                    'offer',
                                    d,
                                    'Penawaran tersimpan. Peserta dapat melihatnya.',
                                  );
                                })}
                              >
                                <Field label="Tawaran jasa (Rp)">
                                  <input
                                    name="price"
                                    type="number"
                                    min={1000}
                                    max={100000000}
                                    step={1000}
                                    defaultValue={
                                      detail.offers[0]?.price || j.budget
                                    }
                                    required
                                  />
                                </Field>
                                <Field label="Kemampuan dan kesediaan Anda">
                                  <textarea
                                    name="message"
                                    minLength={5}
                                    maxLength={2000}
                                    rows={4}
                                    defaultValue={
                                      detail.offers[0]?.message || ''
                                    }
                                    required
                                  />
                                </Field>
                                <button
                                  className="primary full"
                                  disabled={busy}
                                >
                                  {detail.offers.length
                                    ? 'Perbarui penawaran'
                                    : 'Saya bisa bantu'}
                                  <ArrowUpRight size={17} />
                                </button>
                              </form>
                            ))}
                          {owner && j.status === 'open' && (
                            <p>
                              Pilih penawaran setelah mendiskusikan cakupan,
                              alat, waktu, dan harga.
                            </p>
                          )}
                        </div>
                        {user && (
                          <details className="panel">
                            <summary>Laporkan masalah</summary>
                            <form
                              onSubmit={submit(async (d, f) => {
                                if (
                                  await act(
                                    'report',
                                    { jobId: j.id, ...d },
                                    'Laporan masuk ke pengelola.',
                                  )
                                )
                                  f.reset();
                              })}
                            >
                              <Field label="Apa yang terjadi?">
                                <textarea
                                  name="reason"
                                  minLength={10}
                                  maxLength={2000}
                                  required
                                />
                              </Field>
                              <button disabled={busy}>Kirim laporan</button>
                            </form>
                          </details>
                        )}
                      </aside>
                    </div>
                  </>
                );
              })()}
            {page === 'profile' && (
              <div className="narrow">
                <div className="eyebrow">SATU AKUN, DUA PERAN</div>
                <h1>Akun saya</h1>
                {!user ? (
                  gate()
                ) : (
                  <>
                    <div className="profile-head">
                      <ProfileAvatar
                        userId={user.id}
                        name={user.name}
                        version={user.avatar_version}
                        large
                      />
                      <div>
                        <h2>{user.name}</h2>
                        <p>
                          Akun terhubung · <Badge value={user.verification} />
                        </p>
                      </div>
                    </div>
                    <nav className="view-tabs" aria-label="Bagian akun">
                      {[
                        ['data', 'Data diri'],
                        ['verification', 'Verifikasi'],
                        ['availability', 'Siap membantu'],
                      ].map(([value, label]) => (
                        <button
                          key={value}
                          aria-pressed={profileTab === value}
                          onClick={() => setProfileTab(value)}
                        >
                          {label}
                        </button>
                      ))}
                    </nav>
                    {user.verification === 'verified' && (
                      <section className="callout" role="status">
                        <h3>Akun Anda aktif</h3>
                        <p>
                          Pemeriksaan identitas sudah disetujui. Anda dapat
                          memasang kebutuhan atau menawarkan bantuan.
                        </p>
                        <div className="empty-actions">
                          <button onClick={() => go('post')}>
                            Pasang kebutuhan
                          </button>
                          <button onClick={() => go('near')}>
                            Cari sesi latihan
                          </button>
                        </div>
                      </section>
                    )}
                    <div hidden={profileTab !== 'data'}>
                      <form
                        className="panel"
                        key={user.id}
                        onSubmit={submit(async (d) => {
                          if (await act('profile', d, 'Profil diperbarui.')) {
                            if (
                              (d.phone as string)?.trim() &&
                              user.verification !== 'verified'
                            ) {
                              setProfileTab('verification');
                              window.scrollTo({ top: 0, behavior: 'instant' });
                            }
                          }
                        })}
                      >
                        <Field label="Nama lengkap">
                          <input
                            name="name"
                            defaultValue={user.name}
                            minLength={2}
                            maxLength={80}
                            required
                          />
                        </Field>
                        <Field label="Gampong / wilayah">
                          <input
                            name="area"
                            defaultValue={user.area}
                            minLength={2}
                            maxLength={100}
                            required
                          />
                        </Field>

                        <Field label="Nomor WhatsApp aktif">
                          <input
                            id="profile-phone"
                            name="phone"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            defaultValue={user.phone || ''}
                            maxLength={40}
                            placeholder="Contoh: 0812 3456 7890"
                            aria-describedby="phone-help"
                          />
                        </Field>
                        <p id="phone-help" className="small muted">
                          Diperlukan saat mengajukan pemeriksaan. Gunakan nomor
                          milik sendiri yang terhubung ke WhatsApp. Format 08…
                          atau +62… diterima; untuk luar negeri, gunakan kode
                          negara +. Nomor dapat diubah atau dihapus di sini.
                          Dengan menyimpannya, Anda mengizinkan pengelola
                          menghubungi Anda dan pasangan kerja melihatnya setelah
                          kesepakatan. Nomor tidak tampil di pencarian publik.
                          Nomor yang disimpan saat ini adalah kontak; login
                          WhatsApp memerlukan aktivasi dan konfirmasi OTP
                          tersendiri. Gunakan Google untuk masuk sementara ini.
                        </p>
                        <details className="profile-extra">
                          <summary>
                            Kemampuan dan tentang saya (opsional)
                          </summary>
                          <Field label="Kemampuan">
                            <input
                              name="skills"
                              defaultValue={user.skills}
                              maxLength={300}
                              placeholder="Contoh: Bersih rumah, potong rumput"
                            />
                          </Field>
                          <Field label="Tentang saya">
                            <textarea
                              name="bio"
                              defaultValue={user.bio}
                              maxLength={1000}
                              rows={3}
                            />
                          </Field>
                        </details>
                        <button className="primary" disabled={busy}>
                          Simpan profil
                        </button>
                        <p className="small muted">
                          Setelah menyimpan nomor WhatsApp, akun yang belum
                          diperiksa diarahkan ke langkah verifikasi.
                        </p>
                        <p className="small muted">
                          Perubahan nama setelah verifikasi memerlukan
                          pemeriksaan ulang.
                        </p>
                        {notice && <p className="small">{notice}</p>}
                        {error && <p className="small">{error}</p>}
                      </form>
                      <details className="panel profile-photo-details">
                        <summary>Foto profil (opsional)</summary>
                        <ProfilePhotoEditor
                          key={user.id}
                          userId={user.id}
                          name={user.name}
                          version={user.avatar_version}
                          onSaved={(version) =>
                            setData((current) =>
                              current.user?.id === user.id
                                ? {
                                    ...current,
                                    user: {
                                      ...current.user,
                                      avatar_version: version,
                                    },
                                  }
                                : current,
                            )
                          }
                        />
                      </details>
                      <section
                        className="trust-summary"
                        aria-label="Ringkasan akun"
                      >
                        <div>
                          <span className="trust-summary-icon">
                            <ShieldCheck size={17} />
                          </span>
                          <span>
                            <small>Status akun</small>
                            <strong>{status[user.verification]}</strong>
                          </span>
                        </div>
                        <div>
                          <span className="trust-summary-icon">
                            <Check size={17} />
                          </span>
                          <span>
                            <small>Sesi latihan selesai</small>
                            <strong>
                              {data.accountSummary?.completed ?? 0}
                            </strong>
                          </span>
                        </div>
                        <div>
                          <span className="trust-summary-icon">
                            <BriefcaseBusiness size={17} />
                          </span>
                          <span>
                            <small>Sesi latihan aktif</small>
                            <strong>{data.accountSummary?.active ?? 0}</strong>
                          </span>
                        </div>
                      </section>
                      <div className="profile-reputation-link">
                        <p className="small muted">
                          Riwayat sebagai peserta dan mentor terpilih, dihitung
                          dari seluruh sesi latihan.
                        </p>
                        <button onClick={() => setReputationId(user.id)}>
                          <Star size={17} /> Lihat profil reputasi saya
                        </button>
                      </div>
                    </div>
                    <div hidden={profileTab !== 'availability'}>
                      <section className="panel presence-panel">
                        {presenceError && (
                          <p role="alert" className="callout">
                            {presenceError}
                          </p>
                        )}
                        {user.location_updated && (
                          <p className="small muted">
                            Pembaruan lokasi terakhir:{' '}
                            {date(user.location_updated)}
                          </p>
                        )}
                        <div className="row spread">
                          <div>
                            <h3>Aktif membantu di sekitar</h3>
                            <p className="muted">
                              Nyalakan saat Anda siap menerima sesi latihan di
                              dekat lokasi Anda. Lokasi hanya dipakai untuk
                              menghitung jarak dan tidak ditampilkan kepada
                              orang lain.
                            </p>
                          </div>
                          <span
                            className={
                              'presence-dot ' +
                              (user.availability === 'available' ? 'on' : '')
                            }
                            aria-label={
                              user.availability === 'available'
                                ? 'Sedang tersedia'
                                : 'Tidak sedang tersedia'
                            }
                          />
                        </div>
                        <div className="presence-controls">
                          <label className="field compact-field">
                            <span>Radius layanan</span>
                            <select
                              value={user.service_radius || 10}
                              onChange={(e) =>
                                void setPresence(
                                  user.availability === 'available'
                                    ? 'available'
                                    : 'offline',
                                  Number(e.target.value),
                                )
                              }
                              disabled={busy}
                            >
                              <option value="1">1 km</option>
                              <option value="3">3 km</option>
                              <option value="5">5 km</option>
                              <option value="10">10 km</option>
                              <option value="20">20 km</option>
                            </select>
                          </label>
                          <button
                            className={
                              user.availability === 'available' ? 'primary' : ''
                            }
                            disabled={busy}
                            onClick={() => void setPresence('available')}
                          >
                            <Navigation size={17} />
                            {user.availability === 'available'
                              ? 'Siap membantu'
                              : 'Saya siap membantu'}
                          </button>
                          {user.availability === 'available' && (
                            <button
                              className="quiet"
                              disabled={busy}
                              onClick={() => void setPresence('offline')}
                            >
                              Jeda
                            </button>
                          )}
                        </div>
                        {user.availability === 'available' && (
                          <p className="small muted presence-live-note">
                            Status aktif selama aplikasi terbuka. Perbarui
                            lokasi otomatis secara berkala dengan izin Anda.
                          </p>
                        )}
                        {user.verification !== 'verified' && (
                          <p className="small muted">
                            Anda dapat menyalakan status ini, tetapi profil
                            hanya akan muncul di daftar bantuan setelah
                            identitas diperiksa.
                          </p>
                        )}
                      </section>
                    </div>
                    <div hidden={profileTab !== 'verification'}>
                      <section className="panel verification-overview">
                        <h2>Verifikasi akun Anda</h2>
                        <p>
                          <Badge value={user.verification} />
                        </p>
                        <ol className="verification-steps">
                          <li>Isi dan simpan nama, wilayah, serta WhatsApp.</li>
                          <li>
                            Ajukan waktu pertemuan atau panggilan di bawah.
                          </li>
                          <li>
                            Pengelola mengonfirmasi jadwal, memeriksa identitas,
                            lalu mencatat hasil.
                          </li>
                        </ol>
                        {user.verification_note && (
                          <p className="callout">
                            Catatan pengelola: {user.verification_note}
                          </p>
                        )}
                        {user.verification === 'verified' ? (
                          <p>
                            Identitas sudah diperiksa. Anda dapat memasang
                            kebutuhan dan mengajukan penawaran. Persetujuan
                            sesi latihan dilakukan terpisah oleh peserta dan
                            mentor.
                          </p>
                        ) : (
                          <p className="small muted">
                            Jangan unggah KTP, NIK, PIN, atau OTP di formulir.
                            Siapkan identitas untuk pertemuan yang disepakati.
                          </p>
                        )}
                      </section>
                      {user.verification !== 'verified' && (
                        <AppointmentPanel
                          user={user}
                          onEditProfile={() => setProfileTab('data')}
                          onChanged={() =>
                            void refresh().catch((e) => setError(e.message))
                          }
                        />
                      )}
                    </div>
                    <button
                      onClick={async () => {
                        if (await act('logout')) go('home');
                      }}
                    >
                      <LogOut size={17} />
                      Keluar dari BantuSiap
                    </button>
                  </>
                )}
              </div>
            )}
            {page === 'admin' && admin && user?.role === 'admin' && (
              <>
                <div className="page-heading">
                  <div>
                    <div className="eyebrow">PENGELOLA</div>
                    <h1>Ruang pengelola</h1>
                    <p className="muted">
                      Kelola warga, jadwal pemeriksaan, dan tindak lanjut.
                    </p>
                  </div>
                  <button onClick={() => void openAdmin()} disabled={busy}>
                    Perbarui
                  </button>
                </div>
                <nav
                  className="view-tabs admin-tabs"
                  aria-label="Bagian pengelola"
                >
                  {[
                    ['users', 'Warga'],
                    ['appointments', 'Janji verifikasi'],
                    ['payments', 'Pembayaran'],
                    ['reports', 'Laporan'],
                    ['support', 'Dukungan'],
                    ['audit', 'Catatan'],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      aria-pressed={adminTab === value}
                      onClick={() => setAdminTab(value)}
                    >
                      {label}
                    </button>
                  ))}
                </nav>
                <div className="admin-toolbar">
                  <p className="small muted">
                    Pilih bagian, lalu buka detail catatan yang ingin ditangani.
                  </p>
                  <div className="view-tabs" aria-label="Tampilan daftar">
                    <button
                      aria-pressed={adminView === 'list'}
                      onClick={() => setAdminView('list')}
                    >
                      Baris
                    </button>
                    <button
                      aria-pressed={adminView === 'cards'}
                      onClick={() => setAdminView('cards')}
                    >
                      Kartu
                    </button>
                  </div>
                </div>
                {adminTab === 'users' && (
                  <section aria-label="Kelola warga">
                    <h2>Pemeriksaan warga</h2>
                    <div className="admin-filters">
                      <label className="field">
                        <span>Cari di halaman ini</span>
                        <input
                          value={adminQuery}
                          onChange={(e) => setAdminQuery(e.target.value)}
                          placeholder="Nama, wilayah, atau kontak"
                        />
                      </label>
                      <label className="field">
                        <span>Status akun</span>
                        <select
                          value={adminFilter}
                          onChange={(e) => setAdminFilter(e.target.value)}
                        >
                          <option value="all">Semua status</option>
                          <option value="pending">Menunggu pemeriksaan</option>
                          <option value="unverified">Belum diperiksa</option>
                          <option value="verified">Identitas diperiksa</option>
                          <option value="rejected">Perlu perbaikan</option>
                        </select>
                      </label>
                    </div>
                    <p className="small muted">
                      Pencarian dan filter berlaku untuk maksimal 50 warga pada
                      halaman ini. Gunakan halaman berikutnya untuk data
                      lainnya.
                    </p>
                    {admin.users.filter(
                      (u: Row) =>
                        (adminFilter === 'all' ||
                          u.verification === adminFilter) &&
                        `${u.name} ${u.area} ${u.phone || ''}`
                          .toLocaleLowerCase()
                          .includes(adminQuery.trim().toLocaleLowerCase()),
                    ).length === 0 && (
                      <p className="callout">
                        Tidak ada warga yang cocok pada halaman ini.{' '}
                        <button
                          onClick={() => {
                            setAdminQuery('');
                            setAdminFilter('all');
                          }}
                        >
                          Hapus filter
                        </button>
                      </p>
                    )}
                    <div className="admin-records" data-view={adminView}>
                      {admin.users
                        .filter(
                          (u: Row) =>
                            (adminFilter === 'all' ||
                              u.verification === adminFilter) &&
                            `${u.name} ${u.area} ${u.phone || ''}`
                              .toLocaleLowerCase()
                              .includes(adminQuery.trim().toLocaleLowerCase()),
                        )
                        .map((u: Row) => (
                          <section className="panel" key={u.id}>
                            <div className="row spread">
                              <h3 className="person-with-avatar">
                                <ProfileAvatar
                                  userId={u.id}
                                  name={u.name}
                                  version={u.avatar_version}
                                />
                                {u.name}
                              </h3>
                              <Badge value={u.verification} />
                            </div>
                            <p className="muted">
                              {u.area || 'Wilayah belum diisi'} ·{' '}
                              {u.phone
                                ? 'Kontak tersedia'
                                : 'Nomor WhatsApp belum diisi'}
                            </p>
                            <details className="admin-record-detail">
                              <summary>Lihat detail & tindakan</summary>
                              <ContactActions
                                phone={u.phone}
                                message={`Halo ${u.name}, saya pengelola BantuSiap. Saya ingin menindaklanjuti pemeriksaan akun Anda dan menyepakati waktu untuk dihubungi.`}
                              />
                              <p className="small muted">
                                Status bantuan:{' '}
                                {u.availability === 'available'
                                  ? `Siap membantu · radius ${u.service_radius || 10} km`
                                  : u.availability === 'busy'
                                    ? 'Sedang bekerja'
                                    : 'Tidak aktif'}
                              </p>
                              {!!u.suspended && (
                                <p className="error">Akun dinonaktifkan</p>
                              )}
                              <p>{u.verification_note}</p>
                              {u.verification === 'pending' && (
                                <p className="callout">
                                  Selesaikan pertemuan pada bagian Janji
                                  verifikasi terlebih dahulu, lalu simpan hasil
                                  pemeriksaan identitas di sini.
                                </p>
                              )}
                              <form
                                onSubmit={submit(async (d) => {
                                  if (
                                    await act(
                                      'admin-user',
                                      { userId: u.id, ...d },
                                      'Keputusan pemeriksaan tersimpan.',
                                    )
                                  )
                                    setAdmin(
                                      await api(
                                        '?view=admin&offset=' + adminOffset,
                                      ),
                                    );
                                })}
                              >
                                <Field label="Keputusan">
                                  <select
                                    name="decision"
                                    defaultValue=""
                                    required
                                  >
                                    <option value="" disabled>
                                      Pilih keputusan
                                    </option>
                                    {u.verification === 'pending' && (
                                      <>
                                        <option value="verified">
                                          Identitas selesai diperiksa
                                        </option>
                                        <option value="rejected">
                                          Minta perbaikan / tolak
                                        </option>
                                      </>
                                    )}
                                    {u.role !== 'admin' && (
                                      <>
                                        <option value="suspend">
                                          Nonaktifkan akun
                                        </option>
                                        <option value="restore">
                                          Aktifkan kembali
                                        </option>
                                      </>
                                    )}
                                  </select>
                                </Field>
                                <Field label="Dasar pemeriksaan / alasan">
                                  <textarea
                                    name="note"
                                    minLength={10}
                                    maxLength={2000}
                                    required
                                    rows={2}
                                  />
                                </Field>
                                <button
                                  disabled={
                                    busy ||
                                    (u.role === 'admin' &&
                                      u.verification !== 'pending')
                                  }
                                >
                                  Simpan keputusan
                                </button>
                              </form>
                            </details>
                          </section>
                        ))}
                    </div>
                  </section>
                )}
                {adminTab === 'appointments' && (
                  <ParticipationAdmin
                    section="appointments"
                    view={adminView}
                    onReviewUsers={() => {
                      setAdminTab('users');
                      void openAdmin(0);
                    }}
                  />
                )}
                {adminTab === 'support' && (
                  <ParticipationAdmin section="support" view={adminView} />
                )}
                {adminTab === 'payments' && (
                  <section aria-label="Kelola pembayaran">
                    <div className="callout">
                      <strong>
                        Login Google:{' '}
                        {admin.googleReady ? 'Terhubung' : 'Belum terhubung'}
                      </strong>
                      <p>
                        {data.onlinePaymentAvailable &&
                        data.paymentMode === 'midtrans-live'
                          ? 'Pembayaran online aktif. Status dari penyedia mencatat pembayaran masuk, bukan transfer otomatis ke mentor. Penyaluran dana tetap perlu ditangani pengelola.'
                          : 'Tunai dan transfer/QRIS manual dibayar langsung kepada mentor. Biaya layanan saat ini Rp0; belum ada pendapatan operasional otomatis dari transaksi langsung.'}
                        {data.paymentTestEnabled &&
                          ' Mode uji tersedia tanpa memindahkan uang nyata.'}
                      </p>
                    </div>
                    <div className="metric-grid">
                      <article className="metric-card">
                        <span>Transaksi pembayaran</span>
                        <strong>
                          {Number(admin.paymentSummary.total_count || 0)}
                        </strong>
                      </article>
                      <article className="metric-card">
                        <span>Dikonfirmasi diterima mentor</span>
                        <strong>
                          {rupiah(
                            Number(admin.paymentSummary.worker_total || 0),
                          )}
                        </strong>
                      </article>
                      <article className="metric-card">
                        <span>Biaya layanan tercatat</span>
                        <strong>
                          {rupiah(
                            Number(admin.paymentSummary.platform_revenue || 0),
                          )}
                        </strong>
                      </article>
                    </div>
                    <p className="small muted">
                      Nilai di atas tidak memasukkan simulasi. Biaya layanan
                      tercatat belum dikurangi biaya penyedia dan operasional.
                      Transaksi tunai/transfer bergantung pada konfirmasi kedua
                      pihak.
                    </p>
                    <p className="small muted">
                      Simulasi:{' '}
                      {Number(admin.paymentSummary.simulation_count || 0)} ·
                      Tagihan nyata menunggu:{' '}
                      {rupiah(Number(admin.paymentSummary.pending_total || 0))}
                    </p>
                    <h2>Riwayat pembayaran</h2>
                    {!admin.payments.length ? (
                      <p className="muted">Belum ada transaksi.</p>
                    ) : (
                      <div className="admin-records" data-view={adminView}>
                        {admin.payments.map((p: Row) => (
                          <article className="panel" key={p.id}>
                            <div className="row spread">
                              <h3>{p.title}</h3>
                              <PaymentBadge value={p.status} />
                            </div>
                            <p className="muted small">
                              {p.payer_name} → {p.worker_name}
                            </p>
                            <p className="small muted">
                              {p.provider === 'cash'
                                ? 'Tunai langsung'
                                : p.provider === 'transfer'
                                  ? 'Transfer / QRIS manual'
                                  : p.provider === 'midtrans'
                                    ? 'Midtrans'
                                    : 'Sandbox'}
                            </p>
                            <p>
                              Mentor {rupiah(p.amount)} · biaya layanan{' '}
                              {rupiah(p.platform_fee)}
                            </p>
                            <small>{p.reference}</small>
                            <button onClick={() => void openJob(p.job_id)}>
                              Lihat sesi latihan dan riwayat
                            </button>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}
                {adminTab === 'reports' && (
                  <section
                    className="admin-records"
                    data-view={adminView}
                    aria-label="Kelola laporan"
                  >
                    <h2>Laporan masalah</h2>
                    {!admin.reports.length ? (
                      <p className="muted">Belum ada laporan.</p>
                    ) : (
                      admin.reports.map((r: Row) => (
                        <section className="panel" key={r.id}>
                          <Badge value={r.status} />
                          <h3>{r.title}</h3>
                          <details className="admin-record-detail">
                            <summary>Lihat detail & tindakan</summary>
                            <p>
                              {r.name}: {r.reason}
                            </p>
                            <button onClick={() => openJob(r.job_id)}>
                              Buka sesi latihan
                            </button>
                            {r.status === 'open' ? (
                              <>
                                <form
                                  onSubmit={submit(async (d) => {
                                    if (
                                      await act('admin-report', {
                                        reportId: r.id,
                                        ...d,
                                      })
                                    )
                                      setAdmin(
                                        await api(
                                          '?view=admin&offset=' + adminOffset,
                                        ),
                                      );
                                  })}
                                >
                                  <Field label="Hasil penanganan">
                                    <textarea
                                      name="resolution"
                                      minLength={10}
                                      required
                                    />
                                  </Field>
                                  <button disabled={busy}>
                                    Tutup laporan dengan catatan
                                  </button>
                                </form>
                                <details>
                                  <summary>
                                    Batalkan sesi latihan setelah kesepakatan
                                  </summary>
                                  <form
                                    onSubmit={submit(async (d) => {
                                      await act(
                                        'admin-cancel',
                                        { jobId: r.job_id, ...d },
                                        'Sesi latihan dibatalkan dan riwayat dicatat.',
                                      );
                                    })}
                                  >
                                    <Field label="Alasan dan persetujuan pihak terkait">
                                      <textarea
                                        name="note"
                                        minLength={10}
                                        required
                                      />
                                    </Field>
                                    <button disabled={busy}>
                                      Batalkan sesi latihan
                                    </button>
                                  </form>
                                </details>
                              </>
                            ) : (
                              <p>{r.resolution}</p>
                            )}
                          </details>
                        </section>
                      ))
                    )}
                  </section>
                )}
                {['users', 'payments', 'reports'].includes(adminTab) && (
                  <>
                    <nav
                      className="row spread search-pagination"
                      aria-label="Halaman pengelolaan"
                    >
                      <button
                        disabled={busy || adminOffset === 0}
                        onClick={() =>
                          void openAdmin(Math.max(0, adminOffset - 50))
                        }
                      >
                        Sebelumnya
                      </button>
                      <span>Halaman {adminOffset / 50 + 1}</span>
                      <button
                        disabled={busy || !admin.hasMore}
                        onClick={() => void openAdmin(adminOffset + 50)}
                      >
                        Berikutnya
                      </button>
                    </nav>
                  </>
                )}
                {adminTab === 'audit' && (
                  <>
                    <details className="panel">
                      <summary>
                        Catatan keputusan pengelola ({admin.audit.length})
                      </summary>
                      {admin.audit.map((a: Row) => (
                        <p key={a.id}>
                          {date(a.created)} · {a.action}
                          <br />
                          {a.note}
                        </p>
                      ))}
                    </details>
                  </>
                )}
                <a className="survey-admin-link" href="/pengelola/survei">
                  <ClipboardList size={24} />
                  <span>
                    <strong>Hasil survei pengguna</strong>
                    <small>
                      Lihat kebutuhan, kendala, saran, dan unduh jawaban.
                    </small>
                  </span>
                  <ArrowUpRight size={20} />
                </a>
              </>
            )}
            {page === 'rules' && (
              <div className="narrow">
                <div className="eyebrow">ATURAN OPERASIONAL · VERSI AWAL</div>
                <h1>
                  Sepakat jelas.
                  <br />
                  Bekerja dengan saling menghargai.
                </h1>
                {[
                  [
                    'Akun dan verifikasi',
                    'Satu akun dapat memasang kebutuhan dan menawarkan jasa. Google mengonfirmasi identitas masuk akun. Pemeriksaan identitas oleh pengelola diperlukan sebelum memasang kebutuhan dan menawar. Verifikasi bukan jaminan kualitas atau keselamatan.',
                  ],
                  [
                    'Cakupan dan harga',
                    'Jelaskan hasil sesi latihan, alat, bahan, waktu, dan biaya. Penawaran yang dipilih menjadi harga tercatat. Diskusikan perubahan sebelum melakukan tambahan sesi latihan; jangan menetapkan biaya sepihak.',
                  ],
                  [
                    'Hak akses',
                    'Peserta memilih satu mentor. Hanya mentor terpilih dapat memulai dan mengajukan hasil. Peserta menerima hasil atau meminta perbaikan. Sesi latihan yang telah disepakati dibatalkan melalui pengelola dengan catatan.',
                  ],
                  [
                    'Tujuan pembayaran dan biaya layanan',
                    'Tunai diberikan langsung kepada mentor. Transfer/QRIS manual dikirim ke rekening atau QRIS mentor yang dikonfirmasi melalui percakapan sesi latihan. Cocokkan nama penerima terlebih dahulu. Biaya layanan pembayaran langsung saat ini Rp0; BantuSiap tidak menampung atau memotong dana tersebut. Tombol konfirmasi mencatat pembayaran, bukan mengirim uang. Kedua pihak mengonfirmasi agar penerimaan tercatat. Mode uji, jika diaktifkan, hanya simulasi tanpa uang nyata.',
                  ],
                  [
                    'Privasi',
                    'Alamat lengkap dan koordinat tidak dipublikasikan. Percakapan hanya dibaca peserta dan mentor pada penawaran tersebut. Login Google menggunakan profil dasar akun melalui Supabase. Jangan mengirim dokumen identitas atau data keuangan sensitif lewat percakapan.',
                  ],
                  [
                    'Ulasan dan masalah',
                    'Ulasan hanya dapat diberikan pihak yang terlibat setelah sesi latihan selesai, satu ulasan per pihak. Laporkan penipuan, pelecehan, hasil yang tidak sesuai, atau masalah pembayaran. Pengelola mencatat penanganan dan dapat menonaktifkan akun.',
                  ],
                  [
                    'Batas layanan saat ini',
                    'Layanan tersedia untuk pengguna dewasa. Pengasuhan anak, pendampingan lansia, instalasi listrik, sesi latihan berbahaya, dan layanan medis belum dibuka. Pengguna tidak boleh memasang sesi latihan ilegal, diskriminatif, atau yang membahayakan orang lain.',
                  ],
                  [
                    'Penyimpanan dan bantuan',
                    'Profil, kesepakatan, pesan, riwayat, dan laporan tersimpan pada layanan aplikasi. Untuk koreksi atau permintaan penghapusan data, sampaikan melalui pengelola. Kontak layanan dan kebijakan retensi perlu ditetapkan sebelum pembukaan untuk umum.',
                  ],
                ].map(([title, body], i) => (
                  <section className="rule" key={title}>
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <h3>{title}</h3>
                      <p>{body}</p>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </main>
          <footer>
            <span>BantuSiap · Banda Aceh</span>
            <span className="footer-links">
              <button className="quiet" onClick={() => go('rules')}>
                Aturan layanan
              </button>
              <a href="/kebijakan-privasi">Kebijakan privasi</a>
              <a href="/survei">Beri masukan</a>
              <a href="/syarat-ketentuan">Syarat & ketentuan</a>
            </span>
          </footer>
        </div>
        <nav
          className="mobile-bottom-nav"
          aria-label="Navigasi ponsel"
          inert={menu}
        >
          {(
            [
              ['home', 'Beranda', House],
              ['near', 'Cari', Search],
              ['activity', 'Aktivitas', BriefcaseBusiness],
              ['profile', 'Akun', UserRound],
            ] as const
          ).map(([target, label, Icon]) => (
            <button
              key={target}
              type="button"
              className={page === target ? 'active' : ''}
              aria-current={page === target ? 'page' : undefined}
              onClick={() => go(target)}
            >
              <Icon size={21} strokeWidth={page === target ? 2.3 : 1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        {user && reputationId && (
          <ReputationDialog
            key={reputationId}
            userId={reputationId}
            load={api}
            onClose={() => setReputationId(null)}
          />
        )}
        {user && experienceId && (
          <ExperienceDialog
            key={experienceId}
            jobId={experienceId}
            load={api}
            onClose={() => setExperienceId(null)}
          />
        )}
        <AlertDialog
          open={!!confirmation}
          onOpenChange={(open) => {
            if (!open) setConfirmation(null);
          }}
        >
          <AlertDialogContent className="confirmation-panel">
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmation?.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {confirmation?.message}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Kembali</AlertDialogCancel>
              <AlertDialogAction
                className="primary"
                onClick={async () => {
                  const action = confirmation?.run;
                  setConfirmation(null);
                  if (action) await action();
                }}
              >
                Ya, lanjutkan
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {busy && (
          <div className="busy" role="status">
            Memproses…
          </div>
        )}
      </div>
    </>
  );
}
