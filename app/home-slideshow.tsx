'use client';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pause,
  Play,
} from 'lucide-react';
const slides = [
  {
    label: 'Menjadi tentor', kicker: 'BELAJAR BERSAMA MENTOR',
    title: 'Ingin membantu orang lain?', accent: 'Mari berlatih dulu.',
    mobileTitle: 'Ingin membantu?', mobileAccent: 'Mari berlatih dulu.',
    mobileBody: 'Cari pendamping untuk keterampilan yang ingin Anda kuasai.',
    body: 'Ingin menjadi tentor matematika? Sampaikan target Anda dan ajak mentor mendengarkan cara Anda menjelaskan pecahan.',
    image: '/brand/hero-student-v2.webp', alt: 'Dua warga belajar bersama menggunakan laptop.',
  },
  {
    label: 'Berbagi pengalaman', kicker: 'MENTOR LINTAS USIA',
    title: 'Pengalaman Anda', accent: 'bisa membantu seseorang.',
    mobileTitle: 'Bagikan pengalaman', mobileAccent: 'Anda.',
    mobileBody: 'Temukan peserta yang membutuhkan pengalaman Anda.',
    body: 'Seorang guru yang sudah pensiun tetap dapat mendampingi calon tentor. Tawarkan satu latihan, waktu yang sesuai, dan cara memberi masukan.',
    image: '/brand/hero-home-v2.webp', alt: 'Warga berbagi pengalaman saat merawat halaman.',
  },
  {
    label: 'Praktik sehari-hari', kicker: 'LATIHAN LANGSUNG',
    title: 'Belajar melayani', accent: 'di warung pertama Anda.',
    mobileTitle: 'Latihan langsung', mobileAccent: 'di warung.',
    mobileBody: 'Sepakati latihan, praktikkan, lalu tinjau hasilnya bersama.',
    body: 'Belajar mencatat pesanan dari pemilik warung, praktikkan satu putaran pelayanan, lalu bicarakan hal yang sudah lancar dan yang perlu diulang.',
    image: '/brand/hero-coffee-v2.webp', alt: 'Dua orang berlatih menyiapkan pesanan di warung kopi.',
  },
];
export default function HomeSlideshow({
  navigate,
}: {
  navigate: (page: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (paused || hovered || focused || reduced) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % slides.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [paused, hovered, focused, reduced, index]);
  const change = (n: number) => {
    setIndex((n + slides.length) % slides.length);
    setPaused(true);
  };
  const slide = slides[index];
  const isPaused = paused || reduced;
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Pause carousel rotation while users hover or focus any content.
    <section
      className="bd-campaign"
      aria-label="Kenali BantuSiap"
      aria-roledescription="carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node))
          setFocused(false);
      }}
    >
      <div className="campaign-stage">
        <div className="campaign-photographs">
          {slides.map((item, i) => (
            <div
              className={`campaign-photo campaign-photo-${i} ${i === index ? 'is-active' : ''}`}
              key={item.image}
              aria-hidden={i !== index}
            >
              <Image
                src={item.image}
                alt={item.alt}
                fill
                sizes="(max-width: 760px) 100vw, (max-width: 1100px) 80vw, 1100px"
                priority={i === 0}
                quality={75}
              />
            </div>
          ))}
        </div>
        <div className="campaign-shade" aria-hidden="true" />
        <div className="campaign-location">
          <MapPin size={13} /> Banda Aceh <span>· Uji coba</span>
        </div>
        <div className="campaign-content">
          <div
            className="campaign-story"
            key={index}
            aria-live={isPaused ? 'polite' : 'off'}
          >
            <p className="campaign-kicker">{slide.kicker}</p>
            <h1>
              <span className="campaign-desktop-copy">
                {slide.title}
                <em>{slide.accent}</em>
              </span>
              <span className="campaign-mobile-copy">
                {slide.mobileTitle}
                <em>{slide.mobileAccent}</em>
              </span>
            </h1>
            <p className="campaign-description">
              <span className="campaign-desktop-copy">{slide.body}</span>
              <span className="campaign-mobile-copy">{slide.mobileBody}</span>
            </p>
          </div>
          <div className="campaign-actions">
            <button
              className="campaign-primary"
              onClick={() => navigate('post')}
            >
              Cari pendamping <ArrowUpRight size={17} />
            </button>
            <button
              className="campaign-secondary"
              onClick={() => navigate('near')}
            >
              Dampingi peserta <ArrowUpRight size={17} />
            </button>
          </div>
          <p className="campaign-note">Saling bantu. Sama-sama tumbuh.</p>
        </div>
        <span className="campaign-image-note">Ilustrasi BantuSiap</span>
      </div>
      <div className="campaign-navigation">
        <div className="campaign-chapters" aria-label="Pilih cerita">
          {slides.map((item, i) => (
            <button
              key={item.label}
              className={index === i ? 'is-current' : ''}
              aria-label={`Tampilkan slide ${i + 1}`}
              aria-pressed={index === i}
              onClick={() => change(i)}
            >
              <span className="chapter-number">0{i + 1}</span>
              <span className="chapter-title">{item.label}</span>
              <span className="chapter-indicator" />
            </button>
          ))}
        </div>
        <div className="campaign-controls">
          <span className="campaign-count" aria-hidden="true">
            0{index + 1}
            <span> / 03</span>
          </span>
          <button
            aria-label="Slide sebelumnya"
            onClick={() => change(index - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            aria-label="Slide berikutnya"
            onClick={() => change(index + 1)}
          >
            <ChevronRight size={17} />
          </button>
          <button
            aria-label={isPaused ? 'Putar slideshow' : 'Jeda slideshow'}
            onClick={() => {
              setPaused(!isPaused);
              if (reduced) setReduced(false);
            }}
          >
            {isPaused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        </div>
      </div>
    </section>
  );
}
