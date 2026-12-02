import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { SurveyAdmin } from '../../survey-panels';
export const metadata: Metadata = {
  title: 'Hasil survei — Pengelola BantuSiap',
  robots: { index: false, follow: false },
  alternates: { canonical: '/pengelola/survei' },
};
export default function SurveyResultsPage() {
  return (
    <main className="survey-page survey-admin-page">
      <Link className="survey-brand" href="/">
        <Image src="/brand/logo.png" width={32} height={32} alt="" />
        BantuSiap<span>← Kembali ke aplikasi</span>
      </Link>
      <header className="survey-header">
        <span className="eyebrow">KHUSUS PENGELOLA</span>
        <h1>
          Dengarkan pengguna.
          <br />
          <em>Tentukan langkah berikutnya.</em>
        </h1>
        <p>
          Ringkasan kebutuhan, kendala, dan saran dari survei uji coba. Jawaban
          tidak dipublikasikan kepada pengguna lain.
        </p>
      </header>
      <SurveyAdmin />
    </main>
  );
}
