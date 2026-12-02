import { ArrowUpRight, ShieldCheck } from 'lucide-react';

type StarterUser = {
  name?: string;
  area?: string;
  phone?: string;
  verification?: string;
};

export default function GettingStarted({
  user,
  navigate,
}: {
  user: StarterUser | null;
  navigate: (page: string) => void;
}) {
  if (user?.verification === 'verified') return null;
  const pending = user?.verification === 'pending';
  const rejected = user?.verification === 'rejected';
  const profileReady = Boolean(
    user?.name?.trim() && user?.area?.trim() && user?.phone?.trim(),
  );
  const title = !user
    ? 'Satu akun, dua cara saling bantu'
    : pending
      ? 'Pemeriksaan akun sedang ditinjau'
      : rejected
        ? 'Data akun perlu diperbaiki'
        : 'Siapkan akun untuk mulai';
  const description = !user
    ? 'Fungsi dasar gratis. Dukungan pengembangan bersifat sukarela.'
    : pending
      ? 'Lihat konfirmasi jadwal di akun. Anda tetap dapat menjelajahi sesi latihan.'
      : rejected
        ? 'Baca catatan pengelola, perbarui data, lalu ajukan pemeriksaan kembali.'
        : profileReady
          ? 'Profil dasar sudah terisi. Berikutnya, ajukan janji pemeriksaan identitas.'
          : 'Isi nama, wilayah, dan WhatsApp aktif sebelum mengajukan pemeriksaan.';
  return (
    <section className="getting-started" aria-label="Panduan mulai">
      <div className="getting-started-heading">
        <ShieldCheck size={22} aria-hidden="true" />
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <button
          onClick={() =>
            navigate(
              !user
                ? 'login'
                : pending || profileReady
                  ? 'verification'
                  : 'profile',
            )
          }
        >
          {!user
            ? 'Mulai dengan Google'
            : pending
              ? 'Lihat status akun'
              : rejected
                ? 'Perbarui akun'
                : profileReady
                  ? 'Ajukan pemeriksaan'
                  : 'Lengkapi akun'}
          <ArrowUpRight size={16} aria-hidden="true" />
        </button>
      </div>
      <details>
        <summary>Cara mulai dalam 3 langkah</summary>
        <ol>
          <li>
            <strong>Lengkapi profil</strong>
            <span>
              Masuk, setujui aturan, lalu simpan nama, wilayah, dan kontak
              aktif.
            </span>
          </li>
          <li>
            <strong>Ikuti pemeriksaan</strong>
            <span>
              Ajukan janji, tunggu konfirmasi pengelola, dan ikuti pertemuan
              yang disepakati.
            </span>
          </li>
          <li>
            <strong>Mulai saling bantu</strong>
            <span>
              Setelah disetujui, pasang kebutuhan atau tawarkan bantuan.
              Sepakati tugas, waktu, dan honor pendampingan sebelum bekerja.
            </span>
          </li>
        </ol>
        <p className="small muted">
          Pemeriksaan identitas membantu mengenali pengguna; bukan jaminan
          keterampilan atau pembayaran.
        </p>
      </details>
    </section>
  );
}
