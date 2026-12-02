import type { Metadata } from 'next';
import LegalPage from '../legal-page';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi — BantuSiap',
  description: 'Cara BantuSiap mengelola dan melindungi data pengguna.',
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      eyebrow="Kebijakan Privasi"
      title="Data Anda dipakai untuk membuat bantuan lebih aman."
      intro="Kebijakan ini menjelaskan data yang BantuSiap, yang sedang diuji oleh CV Simpun Project Academy, kumpulkan, alasan penggunaannya, dan pilihan yang tersedia bagi pengguna layanan di Banda Aceh."
      sections={[
        {
          title: 'Survei dan masukan sukarela',
          paragraphs: [
            'Survei tidak meminta login, nama, email, atau nomor telepon dan tidak ditautkan ke akun. Kami menyimpan pilihan jawaban, saran, waktu pengiriman, dan versi survei yang persetujuannya Anda berikan. Jangan memasukkan data pribadi ke kolom saran. Jawaban hanya dapat dibaca dan diunduh pengelola untuk mengevaluasi kebutuhan serta memperbaiki layanan.',
            'Cookie acak berlaku maksimal satu tahun untuk mengurangi jawaban berulang dari peramban yang sama. Sidik cookie disimpan bersama jawaban, sehingga ini bukan jaminan anonim mutlak atau satu jawaban per orang. Preferensi menunda undangan disimpan di perangkat selama tujuh hari. Pengaman pengiriman dapat memakai sidik alamat jaringan yang berubah setiap hari, tanpa menaruh alamat jaringan asli pada jawaban. Infrastruktur hosting tetap dapat memproses log teknis sesuai kebijakannya.',
            'Survei bersifat sukarela dan tidak memengaruhi akses layanan. Jika ingin meminta peninjauan atau penghapusan masukan, hubungi pengelola dengan perkiraan waktu dan isi masukan; karena jawaban tidak ditautkan ke akun, kami mungkin memerlukan informasi tambahan untuk mengenalinya.',
          ],
        },
        {
          title: 'Data yang kami kelola',
          paragraphs: [
            'Persetujuan aturan dicatat dengan akun, nama, waktu, versi, isi dokumen, dan sidik dokumen. Permintaan janji menyimpan usulan waktu, metode, catatan, serta keputusan pengelola. Dokumen kerja dan persetujuannya hanya dapat dibaca pihak sesi latihan terkait serta pengelola. Kami belum memakai layanan tanda tangan elektronik tersertifikasi.',
            'Jika Anda mencatat dukungan pengembangan, kami menyimpan dompet yang dipilih, nominal, referensi transaksi, dan hasil pemeriksaan pengelola. Catatan ini tidak dipublikasikan sebagai daftar penyumbang. Nomor serta nama dompet penerima milik pengelola ditampilkan atas persetujuannya. Jangan mengirim PIN, OTP, atau riwayat keuangan yang tidak relevan.',
            'Kami menyimpan nama, alamat email dari akun Google, nomor telepon bila ditambahkan, foto profil, wilayah layanan, keahlian, verifikasi, serta informasi yang Anda masukkan ketika menawarkan atau menerima sesi latihan.',
            'Riwayat kesepakatan, status sesi latihan, pesan, ulasan, laporan, dan catatan pembayaran disimpan agar para pihak dapat melihat bukti transaksi dan agar pengelola dapat menangani sengketa.',
            'Pada mode sandbox, kami menyimpan nilai tagihan uji, biaya layanan, referensi, dan status simulasi. Sandbox tidak meminta atau menyimpan nomor kartu, PIN, OTP, maupun kredensial rekening bank.',
          ],
        },
        {
          title: 'Cara data digunakan',
          paragraphs: [
            'Data digunakan untuk membuat akun, menampilkan sesi latihan terdekat, mempertemukan pemberi kerja dengan mentor, mencegah penyalahgunaan, menjalankan verifikasi, serta meningkatkan keamanan dan mutu layanan.',
            'Kami tidak menjual data pribadi. Informasi hanya dibagikan kepada pihak lain sejauh diperlukan untuk menjalankan sesi latihan yang telah disepakati, memenuhi kewajiban hukum, atau melindungi keselamatan pengguna.',
            'Nomor WhatsApp diisi sendiri oleh pengguna untuk tindak lanjut pemeriksaan dan koordinasi sesi latihan. Nomor tidak ditampilkan pada pencarian publik. Pengelola dapat mengaksesnya untuk pemeriksaan dan bantuan; peserta dan mentor terpilih dapat melihat kontak satu sama lain setelah kesepakatan, selama sesi latihan tidak dibatalkan dan akun penerima kontak tidak dinonaktifkan. Nomor ini belum diverifikasi melalui OTP dan dapat diubah atau dihapus di profil.',
            'Tombol WhatsApp dan telepon membuka layanan di luar BantuSiap atas tindakan Anda. Pesan tidak dikirim otomatis. Percakapan di WhatsApp mengikuti kebijakan layanan tersebut dan tidak disalin ke riwayat BantuSiap.',
            'Foto profil bersifat opsional. Foto yang Anda simpan dapat dilihat pengguna lain atau pengunjung bersama profil, penawaran, dan sesi latihan Anda. Foto diperkecil dan metadata berkas, termasuk lokasi GPS, dihapus sebelum disimpan. Anda dapat mengganti atau menghapus foto di Akun saya. Memasang foto tidak berarti identitas telah diperiksa. Salinan yang sebelumnya disimpan pihak lain tidak dapat ditarik kembali.',
          ],
        },
        {
          title: 'Lokasi dan layanan terdekat',
          paragraphs: [
            'Lokasi perangkat hanya dipakai setelah Anda memberikan izin. Aplikasi menggunakannya untuk menghitung jarak dan menampilkan peluang di sekitar Anda. Anda dapat menolak atau mencabut izin lokasi melalui pengaturan perangkat.',
          ],
        },
        {
          title: 'Penyimpanan dan keamanan',
          paragraphs: [
            'Kami membatasi akses data berdasarkan peran pengguna, memakai sesi masuk yang aman, dan mencatat perubahan penting pada sesi latihan. Tidak ada sistem yang bebas risiko, sehingga pengguna juga perlu menjaga perangkat dan akun Google miliknya.',
            'Data disimpan selama akun aktif atau selama diperlukan untuk transaksi, pencegahan penipuan, penyelesaian sengketa, dan kewajiban hukum. Data yang tidak lagi diperlukan dapat dihapus atau dianonimkan.',
          ],
        },
        {
          title: 'Hak pengguna',
          paragraphs: [
            'Anda dapat memperbarui profil, meminta salinan atau koreksi data, dan meminta penghapusan akun. Sebagian catatan transaksi mungkin tetap disimpan bila diperlukan untuk keamanan, sengketa, atau hukum.',
          ],
        },
        {
          title: 'Kontak',
          paragraphs: [
            'Pertanyaan privasi dan permintaan terkait data dapat dikirim ke pengelola melalui menu laporan. Kami akan memeriksa identitas pemohon sebelum memproses permintaan yang menyangkut data akun.',
          ],
        },
      ]}
    />
  );
}
