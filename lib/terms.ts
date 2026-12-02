export const TERMS_VERSION = '2026-09-23.1';
export const TERMS_SECTIONS = [
  {
    title: 'Akun dan persetujuan',
    paragraphs: [
      'Pengguna berusia minimal 18 tahun, memakai identitas sendiri, dan memberikan data yang benar. Persetujuan dicatat bersama akun, versi aturan, isi dokumen, dan waktu. Dukungan pengembangan tidak menjadi syarat pendaftaran atau penggunaan fungsi dasar.',
    ],
  },
  {
    title: 'Peran dan tanggung jawab',
    paragraphs: [
      'BantuSiap, yang dikelola CV Simpun Project Academy, menyediakan media pertemuan, komunikasi, pencatatan kesepakatan, dan penanganan laporan. Peserta bertanggung jawab menjelaskan tugas, kondisi kerja, risiko, perlengkapan, jadwal, dan membayar kewajibannya. Mentor bertanggung jawab atas kejujuran kemampuan, kehadiran, keselamatan, dan pelaksanaan tugas yang disepakati.',
      'Pengelola bertanggung jawab atas penyelenggaraan layanannya sesuai hukum. Ketentuan ini tidak menghapus hak pengguna, kewajiban hukum pengelola, atau tanggung jawab atas kesalahan dan kelalaian masing-masing. Status hubungan kerja ditentukan oleh keadaan sebenarnya dan hukum, bukan hanya sebutan di aplikasi.',
    ],
  },
  {
    title: 'Pemeriksaan identitas',
    paragraphs: [
      'Pengguna melengkapi profil dan nomor yang bisa dihubungi, meminta jadwal, lalu menunggu konfirmasi pengelola. Pertemuan dan persetujuan jadwal tidak otomatis berarti identitas terverifikasi. Pengelola mencatat hasil pemeriksaan secara terpisah. Jangan mengunggah foto KTP, PIN, atau OTP melalui percakapan. Pemeriksaan identitas bukan jaminan mutu sesi latihan atau pembayaran.',
    ],
  },
  {
    title: 'Kesepakatan sesi latihan',
    paragraphs: [
      'Peserta memilih penawaran, kemudian peserta dan mentor membaca dokumen yang memuat tugas, harga, jadwal, serta ketentuan pembayaran. Keduanya memberikan persetujuan bernama sebelum memulai sesi latihan. Perubahan tugas, waktu, atau harga memerlukan persetujuan kedua pihak; jangan mengubah kesepakatan sepihak.',
      'Catatan persetujuan bernama di aplikasi bukan layanan tanda tangan elektronik tersertifikasi. Salinannya dapat dicetak oleh pihak terkait. Sesi latihan berisiko tinggi tidak dibuka tanpa perlindungan khusus. Sesi latihan ilegal, eksploitasi, diskriminasi, penipuan, dan kekerasan dilarang.',
    ],
  },
  {
    title: 'Pembayaran dan keluhan',
    paragraphs: [
      'Untuk pembayaran langsung, peserta memberikan tunai atau mengirim transfer/QRIS ke mentor sesuai kesepakatan. Biaya layanan pembayaran langsung saat ini Rp0. Tombol konfirmasi mencatat pernyataan pembayaran, bukan memindahkan uang. Mentor mengonfirmasi setelah uang benar-benar diterima. Tidak ada jaminan pembayaran otomatis atau penyaluran dana otomatis oleh BantuSiap.',
      'Keluhan harus menyebutkan masalah dan bukti yang relevan. Kedua pihak memperoleh kesempatan menjelaskan; pengelola membantu meninjau catatan dan mengupayakan penyelesaian. Ketidakpuasan subjektif tidak otomatis menghapus hak pembayaran. Pemotongan, pengembalian, dan pembatalan mengikuti kesepakatan yang sah serta hukum. Akses terhadap pengaduan dan upaya hukum tetap terbuka.',
    ],
  },
  {
    title: 'Dukungan pengembangan opsional',
    paragraphs: [
      'Dukungan diberikan sukarela untuk server, pemeliharaan, pengembangan, dan pelayanan pengguna. Dukungan bukan investasi, pinjaman, pembelian sesi latihan, atau janji imbal hasil; tidak menjamin verifikasi atau prioritas sesi latihan. Tanpa dukungan, fungsi dasar tetap gratis.',
      'Dukungan tidak memberikan hak menentukan keputusan operasional atau meminta laporan khusus per orang. Pengelola tetap bertanggung jawab menggunakan dana sesuai tujuan yang dijelaskan, memelihara pencatatan, menanggapi pertanyaan dan kesalahan transfer, serta memenuhi kewajiban hukum. Hak melaporkan penyalahgunaan dan meminta penjelasan tidak dihapus.',
    ],
  },
  {
    title: 'Data, perubahan, dan kontak',
    paragraphs: [
      'Kebijakan privasi menjelaskan penggunaan data untuk akun, pencocokan, pemeriksaan, dan penyelesaian masalah. Catatan persetujuan, janji, dan dokumen sesi latihan dibatasi aksesnya untuk pengguna terkait dan pengelola yang berwenang.',
      'Perubahan penting diberi versi baru dan dimintakan persetujuan kembali untuk aktivitas baru; isi kesepakatan lama tidak diganti diam-diam. Pertanyaan, pengaduan, dan permintaan terkait data dapat dikirim ke pengelola melalui menu laporan.',
    ],
  },
];
export const TERMS_TEXT =
  `BANTUSIAP — ATURAN PARTISIPASI\nVersi ${TERMS_VERSION}\n\n` +
  TERMS_SECTIONS.map((s) => s.title + '\n' + s.paragraphs.join('\n')).join(
    '\n\n',
  );
export const SUPPORT_DESTINATION = {
  wallets: ['DANA', 'OVO'],
};
