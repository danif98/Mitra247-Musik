# Riwayat versi (edisi Google Play)

Riwayat perubahan yang ditampilkan di layar Setelan, Tentang, pada edisi Google Play. Berkas ini ditulis terpisah dari `CHANGELOG.md` dan tidak memuat fitur edisi pribadi. Tiap entri memakai format `## <versi> (<tanggal>)`.

## 0.7.3 (2026-12-12)

- **Cari dan urut**: Library dan Musik di HP punya satu baris untuk mencari nama berkas, memilih urutan (Nama, Tanggal, Ukuran), dan tombol untuk naik/turun. Di Musik di HP pencarian juga jalan di tampilan Folder (termasuk subfolder), dan antrean putar mengikuti urutan serta hasil cari.
- **Format audio**: Library kini menerima audio WhatsApp berekstensi `.mp4`, juga `.3gp`, `.amr`, `.webm`, `.weba`, `.mka`, `.m4b`, dan `.mp2`.

## 0.7.2 (2026-12-08)

- **Playlist**: memperbaiki ganti nama playlist yang tidak tersimpan (data tidak bisa ditulis ke penyimpanan). Nama baru kini tersimpan dan tampil di daftar.

## 0.7.1 (2026-12-08)

- **Playlist**: nama playlist kini punya tombol "Simpan nama" dan otomatis tersimpan saat keluar dari playlist atau menutup keyboard. Sebelumnya nama baru hilang kalau playlist ditutup dengan tombol back.

## 0.7.0 (2026-12-07)

- **Playlist**: tab baru di Library untuk membuat playlist, mengganti namanya langsung di judul, menambah lagu dari Library atau dari penyimpanan HP, mengurutkan lagu (nomor urut tampil), memutar semua atau acak. Library tidak berubah.
- **Hapus lagu dengan pilihan**: tombol hapus menawarkan "Hapus dari playlist saja" atau "Hapus dari playlist, Library dan File". Sebelumnya file ikut terhapus tanpa pilihan.
- **Tampilan landscape**: tab navigasi pindah ke sisi kiri, layar Putar dua kolom (kontrol di kiri, antrean/latihan di kanan), dan aplikasi tidak lagi dikunci potret.
- **Tombol back HP** kembali ke layar sebelumnya (dialog, playlist, tab); aplikasi baru menutup dengan menekan back dua kali.

## 0.6.2 (2026-11-27)

- **Cari di antrean**: kolom pencarian di atas daftar antrean (muncul untuk 6 lagu atau lebih). Enter memutar hasil pertama.
- Daftar antrean tidak lagi tertutup bar navigasi: lagu terakhir selalu bisa dilihat.
- **Splash screen** dan **ikon aplikasi** baru dengan logo equalizer.
- Tombol dan panel lebih terang sehingga mudah dibedakan dari latar gelap.
- Ikon MP3 di tab Latihan berada di tengah, dan peringatan volume di atas 100% kini lewat ikon info.

## 0.6.1 (2026-11-27)

- Nama default MP3 kini menyertakan kunci hasil transpose, misalnya `Idol - Yoasobi [Tempo 100 - Key +2 (D)]`.

## 0.6.0 (2026-11-27)

- **Simpan sebagai MP3**: tombol MP3 di tab Latihan menyimpan lagu dengan tempo, kunci, volume, Minus One, dan equalizer yang sedang dipakai. Nama berkas default `Judul - Artis [Tempo 100 - Key +2]`, bisa diubah di dialog Simpan. Kualitas Tinggi (lebih lama) atau Cepat.
- **Deteksi kunci lagu** (perkiraan): kunci asli tampil di layar Putar dan di samping kunci latihan, misalnya "C → D".
- **Volume sampai 200%** dan opsi **Samakan volume lagu** (default hidup) di Setelan, supaya semua lagu terdengar sama keras.
- Tombol Minus One kini berlabel dan menunjukkan statusnya.
- Tampilan tidak lagi tertimpa status bar atau notch.

## 0.5.2 (2026-11-26)

- Masuk dengan Google lebih andal untuk versi yang diunduh dari Google Play.

## 0.5.1 (2026-11-26)

- Pesan kesalahan saat masuk dengan Google lebih jelas bila server login sedang bermasalah.

## 0.5.0 (2026-11-25)

- **Rilis pertama di Google Play** dengan nama Music Player.
- Pemutar dengan layar **Putar** (antrean dan latihan), tempo 0,25x sampai 2x tanpa mengubah nada, kunci (transpose) sampai 12 semitone, dan Minus One (Dasar, Jaga bass, Fokus vokal).
- Alat latihan: loop A-B, equalizer 5 pita, metronom dengan hitung masuk, dan preset tempo/kunci per lagu.
- **Library** lokal dan tab **Musik di HP** per folder (termasuk kartu SD), dengan antrean per folder, mode Acak, Ulangi, dan Auto next.
- Pemutaran tetap berjalan saat layar mati, dengan kontrol di notifikasi dan layar kunci.
- Tab **Cari** untuk mencari dan mengunduh musik berlisensi terbuka dari Internet Archive, Openverse, dan Wikimedia Commons.
- **Masuk dengan Google**: aplikasi memerlukan akun Google. Setelah masuk, aplikasi jalan tanpa internet sampai 30 hari. Di Setelan, preset latihan dan beberapa setelan bisa dicadangkan ke folder data aplikasi di Google Drive Anda sendiri. Lagu tidak ikut dicadangkan. Server kami mencatat email dan nama akun yang masuk.
- Tanpa iklan dan tanpa pelacakan. Musik dan setelan tetap di perangkat.
