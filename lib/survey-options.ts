export const SURVEY_VERSION = 'pilot-2026-09';
export const SURVEY_FIELDS = {
  background: {
    label: 'Keseharian Anda',
    options: {
      student: 'Mahasiswa / pelajar',
      community: 'Warga / mentor',
      business: 'Pemilik / pengelola usaha',
      other: 'Lainnya',
    },
  },
  goal: {
    label: 'Apa yang paling Anda butuhkan?',
    options: {
      work: 'Mencari penghasilan',
      help: 'Mencari orang untuk membantu',
      both: 'Keduanya',
      explore: 'Baru ingin mengenal aplikasi',
    },
  },
  experience: {
    label: 'Sejauh mana Anda sudah mencoba?',
    options: {
      not_yet: 'Belum mencoba',
      browse: 'Melihat-lihat peluang',
      tried: 'Mencoba profil / memasang / menawarkan sesi latihan',
      completed: 'Sudah menyelesaikan sesi latihan',
    },
  },
  ease: {
    label: 'Seberapa mudah aplikasi digunakan?',
    options: {
      '0': 'Belum bisa menilai',
      '1': '1 — Sangat sulit',
      '2': '2 — Sulit',
      '3': '3 — Cukup',
      '4': '4 — Mudah',
      '5': '5 — Sangat mudah',
    },
  },
  usefulness: {
    label: 'Seberapa bermanfaat bagi kebutuhan Anda?',
    options: {
      '0': 'Belum bisa menilai',
      '1': '1 — Belum bermanfaat',
      '2': '2 — Sedikit bermanfaat',
      '3': '3 — Cukup bermanfaat',
      '4': '4 — Bermanfaat',
      '5': '5 — Sangat bermanfaat',
    },
  },
  intent: {
    label: 'Apakah Anda ingin menggunakan lagi?',
    options: {
      yes: 'Ya',
      maybe: 'Mungkin, jika sesuai kebutuhan',
      no: 'Belum ingin',
    },
  },
  barrier: {
    label: 'Kendala utama yang Anda temui',
    options: {
      none: 'Tidak ada kendala',
      not_yet: 'Belum mencoba',
      login: 'Masuk / daftar',
      profile: 'Menyimpan profil',
      location: 'Lokasi / jarak',
      verification: 'Pemeriksaan identitas',
      jobs: 'Belum ada sesi latihan / bantuan yang cocok',
      agreement: 'Kesepakatan / menghubungi pihak lain',
      payment: 'Pembayaran',
      other: 'Lainnya',
    },
  },
} as const;
export type SurveyField = keyof typeof SURVEY_FIELDS;
export const SURVEY_KEYS = Object.keys(SURVEY_FIELDS) as SurveyField[];
export type SurveyAnswers = Record<SurveyField, string>;
export type SurveyRow = SurveyAnswers & {
  id: string;
  comment: string;
  created: number;
};
export type SurveySummary = {
  total: number;
  ease: number | null;
  easeCount: number;
  usefulness: number | null;
  usefulnessCount: number;
  groups: Record<
    'background' | 'goal' | 'intent' | 'barrier',
    { value: string; count: number }[]
  >;
};
export function surveyLabel(field: SurveyField, value: string) {
  return (
    (SURVEY_FIELDS[field].options as Record<string, string>)[value] || value
  );
}
export const SURVEY_STORAGE_KEY = `bd-survey-${SURVEY_VERSION}`;
