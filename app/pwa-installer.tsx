'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PwaInstaller() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const offerInstall = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const installed = () => setPrompt(null);

    window.addEventListener('beforeinstallprompt', offerInstall);
    window.addEventListener('appinstalled', installed);

    return () => {
      window.removeEventListener('beforeinstallprompt', offerInstall);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  };

  if (!prompt) return null;

  return (
    <aside className="pwa-install" aria-label="Pasang aplikasi BantuSiap">
      <Image src="/pwa/icon-192.png" alt="" width={44} height={44} />
      <span>
        <strong>Pasang BantuSiap</strong>
        <small>Akses lebih cepat dari layar utama.</small>
      </span>
      <button type="button" onClick={install}>
        Pasang
      </button>
      <button
        type="button"
        className="pwa-dismiss"
        aria-label="Tutup tawaran pemasangan"
        onClick={() => setPrompt(null)}
      >
        ×
      </button>
    </aside>
  );
}
