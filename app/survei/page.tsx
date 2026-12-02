import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { SurveyForm } from '../survey-panels';
export const metadata: Metadata = {
  title: 'Suara Anda, langkah kami — Survei BantuSiap',
  description:
    'Bantu bentuk layanan bantuan dan peluang kerja yang lebih berguna. Survei singkat tanpa login.',
  alternates: { canonical: '/survei' },
  openGraph: {
    title: 'Bantu bentuk BantuSiap',
    description:
      'Ceritakan kebutuhan dan pengalaman Anda. Sekitar 2 menit, tanpa login.',
    url: '/survei',
  },
};
export default function SurveyPage() {
  return (
    <main className="survey-page">
      <Link className="survey-brand" href="/">
        <Image src="/brand/logo.png" width={32} height={32} alt="" />
        BantuSiap<span>← Kembali ke aplikasi</span>
      </Link>
      <header className="survey-header">
        <span className="eyebrow">DIBENTUK BERSAMA ANDA</span>
        <h1>
          Suara Anda.
          <br />
          <em>Langkah kami berikutnya.</em>
        </h1>
        <p>
          Apakah BantuSiap membantu Anda menemukan bantuan atau penghasilan?
          Ceritakan kebutuhan, kendala, dan ide Anda agar kami membangun hal
          yang tepat.
        </p>
        <div className="survey-tags">
          <span>± 2 menit</span>
          <span>Tanpa login</span>
          <span>Sukarela</span>
        </div>
      </header>
      <SurveyForm />
      <footer className="survey-footer">
        Dikelola Muhammad Khairul · CV Simpun Project Academy
        <br />
        <Link href="/tentang">Tentang pengelola</Link> ·{' '}
        <Link href="/kebijakan-privasi">Privasi</Link>
      </footer>
    </main>
  );
}
