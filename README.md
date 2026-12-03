# BantuSiap

BantuSiap adalah layanan pendampingan keterampilan CV Simpun Project Academy. Peserta memilih target, meminta usulan mentor, menyepakati latihan, mencatat praktik, lalu menerima umpan balik. Mentor dapat meminta praktik diulang.

Beranda menyediakan sesi bersama melalui Supabase dan latihan lewat salinan tautan. Pada sesi bersama, peserta dan mentor memegang tautan peran masing-masing untuk membaca catatan yang sama dari perangkat berbeda. Perlakukan tautan sebagai akses pribadi. Setiap pembaruan diperiksa berdasarkan peran, tahap, dan versi di database. Sesi dapat diakses selama 60 hari, dan catatan kedaluwarsa dibersihkan saat sesi baru dibuat. Simpan tautan sebelum menutup sesi. Untuk instalasi baru, terapkan SQL di `supabase/mentoring-room.sql` dan isi `SUPABASE_URL` serta `SUPABASE_PUBLISHABLE_KEY` di server. Mode ini terpisah dari login Google.

Pada mode salinan, tautan lama tetap berlaku untuk tahap sebelumnya. Riwayat tersimpan di peramban setelah pengguna memilih Simpan. Catatan pada tautan dapat dibaca atau diubah oleh pemegangnya, sehingga gunakan hanya untuk materi latihan tanpa informasi pribadi. Tautan dua tahap dari versi sebelumnya tetap dapat dibuka.

## Menjalankan lokal

Gunakan Node 22.13+ dan jalankan `npm ci`, `npm test`, lalu `npm run dev`. Untuk produksi jalankan `npm run build`. Proses persiapan menyalin ruang latihan ke folder public dan membuat ikon aplikasi.

## Layanan akun

Kode layanan akun mencakup profil peserta/mentor, pemeriksaan identitas, permintaan sesi, penawaran, pesan, persetujuan kedua pihak, penyelesaian, ulasan, dan laporan. Pengujian lokal memakai SQLite terisolasi. Aktivasi produksi memerlukan PostgreSQL dan Supabase Auth khusus BantuSiap. Terapkan SQL di supabase/migrations secara berurutan di proyek tersebut, konfigurasi penyedia Google serta callback BantuSiap, atur environment pada .env.example dan uji dengan dua akun di preview. BANTUSIAP_MARKETPLACE_ENABLED berlaku saat build dan runtime. Selama nilainya false, beranda menawarkan sesi melalui tautan. Model biaya, kelayakan usia akun terverifikasi, dan aturan partisipasi perlu ditetapkan sebelum membuka layanan akun untuk umum.
