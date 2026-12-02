import type { Metadata, Viewport } from 'next';
import PwaInstaller from './pwa-installer';
import './globals.css';
import './survey.css';
import './mobile.css';
import './typography.css';
import './management.css';


export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#064e3b',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://bantusiap.vercel.app'),
  title: 'BantuSiap — Belajar dan mendampingi',
  description:
    'Temukan bantuan, tawarkan kemampuan, dan bangun riwayat sesi latihan di Banda Aceh.',
  applicationName: 'BantuSiap',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/pwa/icon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/pwa/apple-touch-icon.png', sizes: '180x180' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'BantuSiap',
  },
  formatDetection: { telephone: false },
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    siteName: 'BantuSiap',
    title: 'BantuSiap — Bantuan dan sesi latihan di sekitar Anda',
    description:
      'Temukan bantuan dan peluang kerja terpercaya di sekitar Banda Aceh.',
    images: [{ url: '/brand/hero-student-v2.webp' }],
  },
  robots: { index: true, follow: true },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" style={{ '--font-manrope': 'system-ui, sans-serif' } as React.CSSProperties}>
      <body>
        {children}
        <PwaInstaller />
      </body>
    </html>
  );
}
