import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'BantuSiap — Bantuan & Sesi latihan Sekitar',
    short_name: 'BantuSiap',
    description:
      'Temukan bantuan, tawarkan kemampuan, dan bangun riwayat sesi latihan terpercaya di sekitar Banda Aceh.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#f6f7f2',
    theme_color: '#064e3b',
    lang: 'id-ID',
    dir: 'ltr',
    categories: ['business', 'lifestyle', 'social'],
    icons: [
      {
        src: '/pwa/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa/maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    screenshots: [],
    shortcuts: [
      {
        name: 'Cari sesi latihan',
        short_name: 'Cari kerja',
        description: 'Lihat peluang sesi latihan di sekitar Anda',
        url: '/?page=jobs',
        icons: [{ src: '/pwa/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Pasang kebutuhan',
        short_name: 'Pasang',
        description: 'Tawarkan sesi latihan kepada warga sekitar',
        url: '/?page=post',
        icons: [{ src: '/pwa/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
