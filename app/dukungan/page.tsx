import Link from 'next/link';
import { SupportPanel } from '../participation-panels';
export const metadata = { title: 'Bantuan penggunaan — BantuSiap' };
export default function Support() {
  return (
    <main className="legal-page">
      <nav className="legal-nav">
        <Link href="/">Kembali ke BantuSiap</Link>
        <Link href="/tentang">Kenali pengelola</Link>
      </nav>
      <SupportPanel />
    </main>
  );
}
