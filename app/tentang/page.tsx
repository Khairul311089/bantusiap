import LegalPage from '../legal-page';
export const metadata = { title: 'Pengembang dan pengelola — BantuSiap' };
export default function About() {
  return (
    <LegalPage
      eyebrow="Di balik BantuSiap"
      title="Dibangun dari sekitar, untuk saling membantu."
      intro="BantuSiap dikembangkan oleh Muhammad Khairul melalui CV Simpun Project Academy. Uji coba layanan dimulai di Banda Aceh."
      sections={[
        {
          title: 'Identitas pengembang',
          paragraphs: [
            'Pendiri dan pengembang: Muhammad Khairul. Pengelola: CV Simpun Project Academy. Kontak layanan dan pengaduan: pengelola melalui menu laporan. Informasi ini diberikan oleh pengelola dan bukan pernyataan sertifikasi atau izin khusus dari pemerintah.',
          ],
        },
        {
          title: 'Tujuan kami',
          paragraphs: [
            'Mempertemukan warga, mahasiswa, dan pelaku usaha yang membutuhkan bantuan dengan orang di sekitarnya yang memiliki waktu serta kemampuan. Setiap sesi latihan perlu tugas, waktu, honor pendampingan, dan tanggung jawab yang jelas.',
          ],
        },
        {
          title: 'Status layanan',
          paragraphs: [
            'BantuSiap berada pada tahap uji coba terbatas. Pemeriksaan identitas, pencatatan kesepakatan, dan penanganan laporan membantu membangun kepercayaan, tetapi bukan jaminan semua sesi latihan atau pembayaran bebas masalah.',
          ],
        },
        {
          title: 'Pembayaran dan dukungan',
          paragraphs: [
            'Peserta dan mentor membicarakan ketentuan sesi sebelum mulai. Membuat rencana latihan lewat tautan tersedia secara gratis.',
          ],
        },
        {
          title: 'Hubungi pengelola',
          paragraphs: [
            'Pertanyaan, masukan, laporan masalah, serta permintaan tentang data atau dukungan dapat dikirim ke pengelola melalui menu laporan. Pengelola tidak meminta PIN atau OTP Anda.',
          ],
        },
      ]}
    />
  );
}
