import Image from 'next/image';
import Link from 'next/link';

export type LegalSection = {
  title: string;
  paragraphs: string[];
};

export default function LegalPage({
  eyebrow,
  title,
  intro,
  sections,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  sections: LegalSection[];
}) {
  return (
    <main className="legal-page">
      <nav className="legal-nav" aria-label="Navigasi kebijakan">
        <Link className="brand" href="/">
          <Image src="/brand/logo.png" alt="" width={38} height={38} />
          BantuSiap<span className="brand-dot">.</span>
        </Link>
        <Link className="button" href="/">
          Kembali ke aplikasi
        </Link>
      </nav>

      <article className="legal-card">
        <header className="legal-header">
          <span className="legal-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{intro}</p>
          <p className="small muted">Diperbarui 23 September 2026</p>
        </header>

        <div className="legal-content">
          {sections.map((section, index) => (
            <section key={section.title}>
              <span className="legal-number">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>

      <footer className="legal-footer">
        <span>BantuSiap · Banda Aceh</span>
        <span>
          <Link href="/kebijakan-privasi">Privasi</Link> ·{' '}
          <Link href="/syarat-ketentuan">Syarat</Link>
        </span>
      </footer>
    </main>
  );
}
