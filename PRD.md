# Product Requirements Document (PRD)
## Sistem Manajemen Perpustakaan Digital (Perpus)

| Atribut | Detail |
| :--- | :--- |
| **Nama Proyek** | Sistem Manajemen Perpustakaan (`perpus`) |
| **Versi Dokumen** | 1.0.0 |
| **Status** | Disetujui untuk Implementasi (Baseline PRD) |
| **Tanggal** | 14 Desember 2026 |
| **Arsitektur** | Monorepo TypeScript (`apps/web`, `apps/api`, `packages/shared`) |
| **Tech Stack** | Vue 3.5 + Vite 8 + Tailwind CSS v4, Express 5 + Prisma 7 (`@prisma/adapter-pg`), PostgreSQL 18 (Lokal, tanpa Docker) |

---

## 1. Ringkasan Eksekutif & Ruang Lingkup

### 1.1 Latar Belakang & Tujuan
Sistem Manajemen Perpustakaan ini dirancang untuk mendigitalisasi seluruh operasional perpustakaan fisik — mulai dari pendaftaran member dan penerbitan kartu perpustakaan digital berbasis QR, manajemen katalog buku dan pelacakan eksemplar fisik, transaksi peminjaman/pengembalian cepat di counter menggunakan pemindaian QR, perhitungan denda keterlambatan yang mempertimbangkan hari libur operasional, hingga pemberian rekomendasi buku berbasis riwayat peminjaman.

### 1.2 Fitur Dalam Ruang Lingkup (*In-Scope*)
**14 Fitur Inti:**
1. Login & registrasi member baru (langsung aktif).
2. Transaksi peminjaman & pengembalian buku menggunakan QR (dan fallback input manual).
3. Manajemen denda peminjaman (keterlambatan, kerusakan, kehilangan) & pelunasan tunai di counter.
4. Master data buku (judul buku & detail bibliografi).
5. Riwayat peminjaman (untuk member maupun rekap petugas/admin).
6. Ulasan & rating buku (bintang 1–5 + komentar).
7. Pencarian & filter katalog buku.
8. Perpanjangan masa pinjam buku (mandiri oleh member & via counter oleh petugas).
9. Master data user (`ADMIN`, `STAFF`/karyawan, `MEMBER`).
10. Rekomendasi buku berbasis riwayat peminjaman (hybrid *content-based* + *collaborative filtering* + *fallback* populer di PostgreSQL).
11. Notifikasi *in-app* web (lonceng + badge *unread* + cron job pengingat jatuh tempo & keterlambatan).
12. Manajemen stok buku otomatis berbasis eksemplar fisik.
13. Waktu operasional (jadwal mingguan & hari libur khusus) yang otomatis mengecualikan hari tutup/libur dari perhitungan jatuh tempo & denda.
14. Kartu perpustakaan digital berbasis web dengan QR 5 karakter.

**Fitur Tambahan Terpilih:**
15. Master Kategori/Genre & Lokasi Rak fisik buku.
16. Cetak Label QR Eksemplar Buku (halaman print siap cetak).
17. Manajemen Status Kondisi Buku (`AVAILABLE`, `BORROWED`, `DAMAGED`, `LOST`) & denda ganti rugi.
18. Dashboard Statistik & Laporan (KPI, tren peminjaman, buku terpopuler, pendapatan denda, export CSV).
19. Pencatatan Petugas (*Audit Trail*) untuk setiap transaksi & aksi administratif.
20. Pengaturan Sistem Dinamis oleh Admin (batas pinjam, durasi pinjam, tarif denda, batas perpanjangan).

### 1.3 Di Luar Ruang Lingkup (*Out-of-Scope* untuk v1.0)
- Integrasi payment gateway online (Midtrans/Xendit/QRIS otomatis). Pembayaran denda dilakukan tunai/manual di counter dan dicatat oleh petugas.
- Fitur reservasi / antrean (*booking*) buku ketika stok sedang kosong.
- Pengiriman notifikasi via Email (SMTP) atau WhatsApp Gateway.
- Aplikasi mobile native (Android/iOS) — kartu perpus digital diakses via web responsif.
- Kontainerisasi Docker — PostgreSQL dijalankan secara lokal langsung di sistem operasi.

---

## 2. Peran Pengguna & Matriks Hak Akses (RBAC)

Sistem memiliki 4 tingkat akses:
- **Guest (Pengunjung belum login)**: Dapat melihat halaman beranda, katalog & pencarian buku, detail buku & ulasan, waktu operasional, serta melakukan registrasi/login.
- **Member (`MEMBER`)**: Anggota perpustakaan aktif yang memiliki kartu perpus digital, dapat meminjam buku di counter, memperpanjang pinjaman mandiri, melihat riwayat, memberi ulasan/rating, melihat rekomendasi personal, dan menerima notifikasi.
- **Karyawan / Petugas (`STAFF`)**: Petugas operasional perpustakaan di counter. Memproses peminjaman, pengembalian, perpanjangan, pelunasan denda, mengelola master buku/eksemplar/kategori/rak, mencetak label QR, serta melihat/mengelola status member.
- **Administrator (`ADMIN`)**: Pemilik akses penuh. Memiliki seluruh hak `STAFF`, ditambah pengelolaan akun `ADMIN` & `STAFF`, pengaturan kebijakan perpustakaan, jadwal operasional & hari libur, pembebasan denda (*waive*), moderasi penuh, serta laporan lengkap.

### 2.1 Matriks Hak Akses per Modul

| Modul / Aksi | Guest | Member | Staff | Admin |
| :--- | :---: | :---: | :---: | :---: |
| Katalog, Pencarian & Detail Buku | Lihat | Lihat | Lihat | Lihat |
| Lihat Waktu Operasional & Hari Libur | Ya | Ya | Ya | Kelola (CRUD) |
| Registrasi Mandiri | Ya | - | - | - |
| Kartu Perpus Digital (QR) | - | Milik Sendiri | Lihat Member | Lihat Semua |
| Transaksi Peminjaman & Pengembalian (Counter) | - | - | Ya | Ya |
| Perpanjangan Masa Pinjam | - | Mandiri (Milik Sendiri) | Ya (Semua) | Ya (Semua) |
| Riwayat Peminjaman | - | Milik Sendiri | Semua Member | Semua Member |
| Pencatatan Pelunasan Denda (Tunai) | - | Lihat Milik Sendiri | Ya | Ya |
| Pembebasan Denda (*Waive Fine*) | - | - | - | Ya |
| Ulasan & Rating Buku | Lihat | Buat/Edit/Hapus Sendiri | Lihat & Moderasi | Lihat & Moderasi |
| Rekomendasi Buku | Populer/Umum | Personal + Populer | Lihat | Lihat |
| Notifikasi In-App | - | Milik Sendiri | Milik Sendiri | Milik Sendiri |
| Master Buku, Eksemplar, Kategori, Rak & Cetak QR | - | - | CRUD | CRUD |
| Master User — Member (Lihat, Edit, Suspend) | - | Profil Sendiri | Ya | Ya |
| Master User — Staff & Admin (CRUD) | - | - | - | Ya |
| Pengaturan Sistem (Aturan Pinjam & Tarif Denda) | - | - | Lihat | Kelola |
| Dashboard Statistik & Export Laporan | - | - | Ringkasan | Penuh + Export |

---

## 3. Spesifikasi Sistem Kode QR (5 Karakter Alfanumerik Case-Sensitive)

### 3.1 Format & Keunikan
- **Karakter yang Diizinkan**: `A-Z` (26), `a-z` (26), `0-9` (10) → total **62 karakter**.
- **Panjang**: Tepat **5 karakter** (Regex: `^[A-Za-z0-9]{5}$`).
- **Kapasitas Kombinasi**: $62^5 = 916.132.832$ kombinasi unik.
- **Case-Sensitive**: Kode `aB12c` dan `Ab12c` adalah **dua entitas yang berbeda**.
  - Pada PostgreSQL, perbandingan default `TEXT`/`VARCHAR` bersifat *case-sensitive* (`C` / standard collation), sehingga `UNIQUE` constraint otomatis membedakan huruf besar dan kecil.
  - Aplikasi **tidak boleh** melakukan `.toUpperCase()` atau `.toLowerCase()` saat menyimpan, memindai, maupun mencari kode QR.
- **Keunikan Global Antar Entitas**:
  - Kode QR digunakan oleh dua entitas: `User.memberQrCode` (Kartu Perpus Digital) dan `BookCopy.qrCode` (Eksemplar Buku).
  - Generator QR harus menjamin **tidak ada tabrakan** baik di dalam tabel yang sama maupun lintas tabel (`User` vs `BookCopy`).
  - Implementasi generator menggunakan `crypto.randomInt(0, 62)` dengan mekanisme pengecekan & *retry* (maksimal 10 percobaan) dalam transaksi database.

### 3.2 Smart QR Lookup di Counter
Saat petugas memindai atau mengetikkan 5 karakter kode QR di endpoint `GET /api/qr/:code`:
1. Sistem memvalidasi format `^[A-Za-z0-9]{5}$`.
2. Sistem mencari secara eksak (*case-sensitive*) di `User.memberQrCode` dan `BookCopy.qrCode`.
3. Response mengembalikan tipe entitas:
   - `{ type: "MEMBER", data: { id, name, memberQrCode, status, activeLoansCount, unpaidFinesTotal, hasOverdueLoans, canBorrow, blockReasons } }`
   - `{ type: "BOOK_COPY", data: { id, qrCode, status, condition, book: { id, title, author, isbn, rackLocation, coverUrl }, activeLoan } }`
   - Jika tidak ditemukan: HTTP `404` dengan pesan `"Kode QR tidak terdaftar"`.

### 3.3 Metode Input Pemindaian di Counter
Form peminjaman dan pengembalian mendukung **3 metode input secara bersamaan**:
1. **Kamera Perangkat (Webcam / Kamera HP)**: Menggunakan library `html5-qrcode` pada modal/panel scanner di browser. Mendukung pilihan kamera belakang/depan dan bunyi *beep* / umpan balik visual saat berhasil scan.
2. **USB Barcode/QR Scanner (Keyboard HID)**: Kolom input teks QR otomatis fokus (*auto-focus*); ketika scanner USB mengirim 5 karakter + `Enter`, sistem langsung memicu lookup QR dan mengisi form.
3. **Input Ketik Manual**: Petugas dapat mengetik 5 karakter QR secara manual atau mencari member (nama/email) & buku (judul/kode QR) melalui *autocomplete* sebagai cadangan jika label QR rusak atau kamera bermasalah.

### 3.4 Cetak Label QR Eksemplar Buku
- Petugas/Admin dapat memilih satu atau beberapa eksemplar buku lalu klik **"Cetak Label QR"**.
- Halaman cetak khusus (`@media print`) menampilkan grid label rapi (misal 3×8 per lembar A4) yang berisi:
  - Gambar QR Code (berisi 5 karakter kode QR eksemplar).
  - Teks monospaced besar dan jelas untuk 5 karakter QR (dibedakan visual antara `0`/`O` dan `1`/`l`/`I` menggunakan font monospaced seperti `JetBrains Mono` / `Fira Code`).
  - Judul singkat buku (maks 2 baris) & Kode Lokasi Rak.

---

## 4. Spesifikasi Fungsional & Aturan Bisnis Detail

### 4.1 Autentikasi, Registrasi Member & Kartu Perpus Digital
- **Registrasi Member Mandiri**:
  - Field wajib: `name` (min 2 karakter), `email` (unik, format valid), `password` (min 8 karakter), `phone` (opsional/disarankan), `address` (opsional).
  - Password di-hash menggunakan `bcryptjs` (salt rounds: 10–12).
  - Saat registrasi berhasil:
    - `role` otomatis diset `MEMBER`.
    - `status` otomatis diset `ACTIVE` (langsung dapat meminjam).
    - Sistem otomatis men-generate `memberQrCode` 5 karakter unik.
    - User langsung mendapatkan session login (Access Token + Refresh Token).
- **Login & Session**:
  - Login menggunakan `email` + `password`.
  - Menggunakan JWT Access Token (masa berlaku pendek, misal 15 menit) dan Refresh Token (masa berlaku 7 hari, disimpan di `HttpOnly`, `SameSite=Lax` cookie + tercatat di tabel `RefreshToken` agar bisa di-revoke saat logout/suspend).
  - Akun dengan status `SUSPENDED` tetap dapat login untuk melihat riwayat pinjaman & denda yang harus dibayar, namun ditolak saat mencoba meminjam atau memperpanjang buku (menampilkan banner peringatan status akun ditangguhkan).
- **Kartu Perpus Digital**:
  - Dapat diakses member melalui menu **"Kartu Perpus"** (dioptimalkan untuk layar HP agar mudah ditunjukkan ke petugas di counter).
  - Menampilkan: Logo & nama perpustakaan, foto/inisial avatar, Nama Lengkap, Kode QR 5 karakter (gambar QR berukuran besar dengan kontras tinggi + teks kode di bawahnya), Status Keanggotaan (`AKTIF` / `DITANGGUHKAN`), Tanggal Bergabung, serta tombol **Unduh Kartu (PNG)** opsional.

### 4.2 Master Data Buku, Eksemplar, Kategori & Lokasi Rak
- **Hierarki Data**:
  - `Category`: Master kategori/genre (misal: *Fiksi, Teknologi, Sejarah, Sains, Bisnis*).
  - `Rack`: Master lokasi rak fisik (misal: Kode `A-01`, Nama `Rak Fiksi Lantai 1`, Deskripsi).
  - `Book` (Judul Buku):
    - `title`, `author`, `publisher`, `publishYear`, `isbn` (opsional, unik jika diisi), `synopsis`, `pages`, `language`, `coverUrl`, `rackId`, relasi many-to-many ke `Category`.
    - Kolom kalkulasi/agregasi: `totalCopies`, `availableCopies`, `averageRating`, `reviewCount`.
  - `BookCopy` (Eksemplar Fisik):
    - `bookId`, `qrCode` (5 karakter unik), `status` (`AVAILABLE`, `BORROWED`, `DAMAGED`, `LOST`), `conditionNotes`, `acquiredAt`.
- **Manajemen Stok Otomatis**:
  - Stok tersedia **tidak diedit secara manual sebagai angka bebas**.
  - Menambah stok = menambahkan record `BookCopy` baru (dapat *bulk create*, misal langsung tambah 5 eksemplar → sistem otomatis men-generate 5 kode QR unik).
  - Stok tersedia = `COUNT(BookCopy WHERE bookId = X AND status = 'AVAILABLE')`.
- **Upload Cover Buku**:
  - Menggunakan `multer` disimpan lokal di `apps/api/uploads/covers/`.
  - Format diizinkan: `.jpg`, `.jpeg`, `.png`, `.webp`, ukuran maksimal **2 MB**.
  - Nama file di-sanitize menggunakan UUID untuk menghindari path traversal.

### 4.3 Alur Transaksi Peminjaman Buku (Counter)
**Skenario Utama:**
1. Customer memilih buku fisik dari rak dan membawanya ke counter.
2. Customer menunjukkan **Kartu Perpus Digital** (di layar HP/web) kepada petugas.
3. Petugas membuka halaman **Transaksi Peminjaman** lalu scan QR kartu member (via kamera / USB scanner / ketik manual).
4. Sistem memverifikasi member:
   - Apakah kode QR valid dan milik `MEMBER`? Jika bukan member → **Tolak** (`"Pengguna bukan member perpustakaan"`).
   - Apakah `status === 'ACTIVE'`? Jika `SUSPENDED` → **Tolak** (`"Akun member sedang ditangguhkan"`).
   - Apakah member memiliki denda berstatus `UNPAID`? Jika ya → **Tolak** (`"Member memiliki tunggakan denda Rp X yang belum dilunasi"`).
   - Apakah member memiliki pinjaman aktif yang sudah melewati jatuh tempo (*overdue*)? Jika ya → **Tolak** (`"Member memiliki buku terlambat yang belum dikembalikan"`).
   - Hitung sisa kuota pinjam: `remainingQuota = settings.maxBooksPerMember - activeLoansCount`. Jika `remainingQuota <= 0` → **Tolak** (`"Batas maksimal peminjaman telah tercapai"`).
5. Form peminjaman otomatis terisi data member beserta informasi sisa kuota pinjam.
6. Petugas scan QR eksemplar buku (bisa scan 1 atau beberapa buku sekaligus hingga batas `remainingQuota`).
7. Sistem memverifikasi setiap eksemplar buku:
   - Apakah kode QR valid dan milik `BookCopy`?
   - Apakah `BookCopy.status === 'AVAILABLE'`? Jika `BORROWED` / `DAMAGED` / `LOST` → **Tolak** dengan pesan status yang jelas.
   - Apakah member sedang meminjam eksemplar lain dari **judul buku yang sama**? Jika ya → **Tolak** (`"Member sudah meminjam judul buku ini"`).
8. Daftar buku di form peminjaman otomatis terisi (judul, kode QR, tanggal pinjam, estimasi tanggal jatuh tempo). Petugas tetap dapat menambah/menghapus baris secara manual sebelum konfirmasi.
9. Petugas klik **"Konfirmasi Peminjaman"**.
10. Dalam **satu transaksi database atomik** (`prisma.$transaction`):
    - Re-validasi status `BookCopy` masih `AVAILABLE` (mencegah *double borrow* bersamaan).
    - Buat record `Loan` untuk setiap eksemplar dengan `status = 'BORROWED'`, `borrowedAt = NOW()`, `dueDate = addOperationalDays(NOW(), settings.loanDurationDays)`, `processedById = staff.id`.
    - Ubah `BookCopy.status` menjadi `'BORROWED'`.
    - Buat notifikasi in-app `LOAN_CREATED` untuk member.

### 4.4 Alur Transaksi Pengembalian Buku (Counter)
**Skenario Utama:**
1. Customer membawa buku yang dipinjam ke counter.
2. Petugas membuka halaman **Transaksi Pengembalian** lalu scan QR eksemplar buku (atau scan kartu member untuk menampilkan seluruh pinjaman aktifnya lalu pilih/scan bukunya).
3. Sistem mengambil data `Loan` aktif (`status = 'BORROWED'`) untuk eksemplar tersebut beserta data member & buku.
4. Sistem secara otomatis menghitung keterlambatan:
   - `overdueDays = countOverdueOperationalDays(loan.dueDate, NOW())` (hanya menghitung hari operasional buka; hari tutup mingguan & hari libur khusus tidak dihitung).
   - `lateFineAmount = overdueDays * settings.lateFinePerDay`.
5. Petugas memilih **Kondisi Buku saat Dikembalikan**:
   - **Baik (`GOOD`)**: Status eksemplar akan kembali menjadi `AVAILABLE`.
   - **Rusak (`DAMAGED`)**: Status eksemplar menjadi `DAMAGED`; petugas memasukkan nominal denda kerusakan (default dari `settings.damagedFineDefault`, dapat disesuaikan) + catatan kerusakan.
   - **Hilang (`LOST`)**: Status eksemplar menjadi `LOST`; petugas memasukkan nominal denda kehilangan (default dari `settings.lostFineDefault`, dapat disesuaikan) + catatan.
6. **Jika ada keterlambatan atau denda kerusakan/kehilangan**:
   - UI menampilkan **peringatan/notifikasi mencolok** berisi rincian hari terlambat, denda keterlambatan, dan/atau denda kondisi buku serta total yang harus dibayar.
   - Petugas diberikan 2 opsi saat konfirmasi pengembalian:
     - **"Konfirmasi & Tandai Denda Lunas (Bayar Tunai Sekarang)"**: Mencatat pengembalian sekaligus membuat record `Fine` berstatus `PAID` (`paidAt = NOW()`, `paidByStaffId = staff.id`).
     - **"Konfirmasi Pengembalian (Denda Belum Dibayar)"**: Mencatat pengembalian dan membuat record `Fine` berstatus `UNPAID`. Member otomatis terblokir dari peminjaman baru hingga denda dilunasi di menu Denda.
7. Dalam transaksi database atomik:
   - Update `Loan`: `status = 'RETURNED'`, `returnedAt = NOW()`, `returnCondition`, `returnedById = staff.id`.
   - Update `BookCopy.status` menjadi `AVAILABLE` / `DAMAGED` / `LOST`.
   - Buat record `Fine` jika total denda > 0.
   - Kirim notifikasi in-app (`LOAN_RETURNED`, dan `FINE_ISSUED` atau `FINE_PAID` jika ada denda).

### 4.5 Perpanjangan Masa Pinjam Buku
- **Siapa yang bisa melakukan**:
  - **Member** melalui tombol **"Perpanjang"** di halaman *Pinjaman Aktif / Riwayat Peminjaman* (langsung diproses otomatis tanpa menunggu approval manual).
  - **Petugas (`STAFF`/`ADMIN`)** melalui halaman counter / detail pinjaman.
- **Validasi Wajib (semua harus terpenuhi)**:
  1. `Loan.status === 'BORROWED'`.
  2. Status akun member `ACTIVE`.
  3. Belum melewati jatuh tempo (`NOW() <= Loan.dueDate`).
  4. Jumlah perpanjangan belum mencapai batas (`Loan.renewalCount < settings.maxRenewals`).
  5. Member tidak memiliki denda berstatus `UNPAID`.
  6. Member tidak memiliki buku pinjaman lain yang sedang terlambat (*overdue*).
- **Efek saat berhasil**:
  - `Loan.dueDate` diperpanjang sebanyak `settings.renewalDurationDays` hari operasional dari `Loan.dueDate` saat ini (menggunakan `addOperationalDays`).
  - `Loan.renewalCount += 1`.
  - Catat riwayat perpanjangan (`LoanRenewal` berisi `previousDueDate`, `newDueDate`, `renewedById`, `renewedAt`).
  - Kirim notifikasi in-app `LOAN_RENEWED`.

### 4.6 Manajemen Denda & Pembayaran
- **Tipe Denda**: `LATE` (Keterlambatan), `DAMAGED` (Buku Rusak), `LOST` (Buku Hilang).
- **Status Denda**:
  - `UNPAID`: Belum dibayar (memblokir peminjaman & perpanjangan baru).
  - `PAID`: Sudah dibayar tunai di counter (mencatat `paidAt`, `paidByStaffId`, `receiptNumber`).
  - `WAIVED`: Dibebaskan oleh `ADMIN` (wajib mengisi `waiveReason`).
- **Tampilan Riwayat Denda**:
  - Member dapat melihat daftar denda miliknya (belum lunas & lunas) beserta rincian keterlambatan.
  - Petugas & Admin memiliki halaman **Manajemen Denda** dengan filter status (`UNPAID`/`PAID`/`WAIVED`), pencarian member, dan tombol **"Tandai Lunas (Tunai)"** serta cetak/lihat ringkasan bukti pembayaran.

### 4.7 Pencarian & Katalog Buku
- **Pencarian Teks**: Case-insensitive (`ILIKE` / PostgreSQL full-text / trigram) mencakup `title`, `author`, `isbn`, `publisher`, dan `synopsis`.
- **Filter**:
  - Kategori / Genre (multi-select).
  - Lokasi Rak.
  - Ketersediaan stok (`Semua` / `Tersedia Sekarang`).
  - Rentang Tahun Terbit.
- **Pengurutan (*Sorting*)**:
  - Terbaru (`createdAt DESC`), Judul A–Z, Rating Tertinggi (`averageRating DESC`), Terpopuler (jumlah peminjaman terbanyak).
- **Paginasi**: Server-side pagination (`page`, `limit`, `total`, `totalPages`).

### 4.8 Ulasan & Rating Buku
- **Aturan**:
  - Hanya `MEMBER` yang **pernah meminjam** judul buku tersebut (memiliki minimal 1 record `Loan` untuk salah satu `BookCopy` dari `Book` tersebut, baik berstatus `BORROWED` maupun `RETURNED`) yang dapat memberikan ulasan & rating.
  - Setiap member hanya boleh memiliki **1 ulasan per judul buku** (`UNIQUE(userId, bookId)`), namun dapat mengedit atau menghapus ulasannya sendiri kapan saja.
  - `rating`: Integer 1 sampai 5 (wajib). `comment`: Teks opsional (maks 1000 karakter).
  - `ADMIN` dan `STAFF` dapat menghapus/menyembunyikan ulasan yang melanggar aturan (*moderasi*).
- **Agregasi**:
  - Setiap penambahan/perubahan/penghapusan ulasan otomatis memperbarui `Book.averageRating` (dibulatkan 2 desimal) dan `Book.reviewCount`.

### 4.9 Sistem Rekomendasi Buku Berbasis Riwayat Peminjaman
Rekomendasi dibangun murni menggunakan query SQL / Prisma terhadap PostgreSQL tanpa layanan ML eksternal, melalui endpoint `GET /api/recommendations`.

**Algoritma Hybrid Scoring (untuk Member yang login):**
1. **Kandidat Buku**: Semua buku yang memiliki minimal 1 eksemplar (`totalCopies > 0`), **mengecualikan** buku yang sedang atau pernah dipinjam oleh member tersebut. Prioritas tambahan diberikan pada buku dengan `availableCopies > 0`.
2. **Sinyal 1 — Content-Based Filtering (Bobot 50%)**:
   - Ambil kategori & penulis dari riwayat peminjaman member (dan beri bobot ekstra 1.5× untuk buku yang diberi rating ≥ 4 oleh member).
   - Hitung kecocokan kategori & penulis pada buku kandidat.
3. **Sinyal 2 — Collaborative Filtering / Co-Borrowing (Bobot 35%)**:
   - Cari member lain yang pernah meminjam minimal 1 judul buku yang sama dengan user saat ini.
   - Hitung buku lain apa saja yang paling sering dipinjam oleh kelompok member serupa tersebut.
4. **Sinyal 3 — Kualitas & Popularitas Global (Bobot 15%)**:
   - Normalisasi `averageRating` dan jumlah peminjaman 90 hari terakhir.
5. **Cold-Start Fallback (Member baru tanpa riwayat peminjaman & Guest)**:
   - Mengembalikan kombinasi buku dengan jumlah peminjaman terbanyak dalam 30 hari terakhir dan rating tertinggi yang stoknya tersedia.
6. **Transparansi Alasan Rekomendasi**:
   - Setiap item rekomendasi menyertakan field `reason` yang mudah dibaca, misalnya:
     - `"Karena kamu sering meminjam kategori Teknologi"`
     - `"Sering dipinjam pembaca dengan minat serupa"`
     - `"Buku terpopuler & rating tertinggi"`

### 4.10 Notifikasi In-App & Cron Job Otomatis
- **Mekanisme Pengiriman**: Disimpan di tabel `Notification` dan ditampilkan melalui ikon lonceng di navbar (dengan badge angka jumlah belum dibaca). Frontend melakukan *polling* ringan (misal setiap 60 detik) atau refresh saat navigasi.
- **Pemicu Real-Time (Event-Driven)**:
  - Peminjaman berhasil (`LOAN_CREATED`).
  - Pengembalian berhasil (`LOAN_RETURNED`).
  - Perpanjangan berhasil (`LOAN_RENEWED`).
  - Denda diterbitkan (`FINE_ISSUED`) & Denda dilunasi (`FINE_PAID`).
  - Perubahan status akun (`ACCOUNT_STATUS`).
- **Pemicu Terjadwal (`node-cron` — Setiap Hari Pukul 08:00 Waktu Lokal)**:
  - **Pengingat Jatuh Tempo (H-1 & Hari-H)**: Mencari semua `Loan` aktif yang `dueDate`-nya besok atau hari ini, lalu membuat notifikasi `DUE_REMINDER`.
  - **Peringatan Keterlambatan**: Mencari semua `Loan` aktif yang `dueDate < hari ini` (jika hari ini adalah hari operasional buka), menghitung estimasi denda berjalan, lalu membuat notifikasi `OVERDUE_ALERT`.
  - **Anti-Duplikasi (*Idempotency*)**: Setiap notifikasi terjadwal menyimpan `referenceKey` unik (contoh: `DUE_REMINDER:<loanId>:<YYYY-MM-DD>`), sehingga jika server restart atau cron berjalan ulang di hari yang sama, notifikasi tidak akan terkirim ganda.

### 4.11 Waktu Operasional & Hari Libur
- **Jadwal Mingguan (`OperatingHour`)**: 7 baris untuk hari Senin (`1`) sampai Minggu (`0`), masing-masing memiliki `isOpen` (boolean), `openTime` (`HH:mm`), `closeTime` (`HH:mm`).
- **Hari Libur Khusus (`Holiday`)**: Tanggal spesifik (`YYYY-MM-DD`, unik), `name` (misal `"Hari Kemerdekaan RI"`), `description`.
- **Tampilan Web**: Widget/indikator di header/footer atau halaman khusus "Jam Operasional" yang menunjukkan status real-time (**Buka Sekarang** / **Tutup**) beserta jadwal mingguan dan daftar hari libur mendatang.
- **Aturan Kalkulasi Tanggal Operasional (Shared Utility)**:
  - `isOperationalDay(date, operatingHours, holidays)`: Mengembalikan `true` jika hari tersebut bukan hari libur di tabel `Holiday` **dan** `OperatingHour.isOpen === true`.
  - `addOperationalDays(startDate, daysToAdd)`: Menambahkan hari kalender satu per satu dan hanya menghitung hari yang `isOperationalDay === true` (atau jika hari jatuh tempo jatuh pada hari tutup/libur, otomatis digeser ke hari operasional buka berikutnya).
    - *Definisi eksak untuk Jatuh Tempo*: `dueDate` dihitung dengan menambahkan `loanDurationDays` hari kalender dari tanggal pinjam; apabila tanggal jatuh tempo jatuh pada hari tutup atau hari libur, otomatis digeser maju ke hari operasional buka berikutnya.
    - *Definisi eksak untuk Hari Keterlambatan*: Menghitung jumlah hari setelah `dueDate` hingga tanggal pengembalian (`returnedAt`) yang berstatus `isOperationalDay === true`. Hari tutup reguler dan hari libur khusus **tidak dikenakan denda**.

### 4.12 Pengaturan Sistem Dinamis (`SystemSetting`)
Admin dapat mengubah parameter operasional berikut melalui halaman Pengaturan:

| Key | Tipe | Nilai Default | Deskripsi |
| :--- | :--- | :---: | :--- |
| `library_name` | string | `"Perpustakaan Digital"` | Nama perpustakaan (tampil di navbar, kartu digital, label QR) |
| `library_address` | string | `""` | Alamat perpustakaan |
| `max_books_per_member` | integer | `3` | Batas maksimal buku yang boleh dipinjam bersamaan per member |
| `loan_duration_days` | integer | `7` | Durasi peminjaman standar (hari) |
| `max_renewals` | integer | `1` | Maksimal berapa kali 1 peminjaman boleh diperpanjang |
| `renewal_duration_days` | integer | `7` | Tambahan durasi hari setiap kali perpanjangan |
| `late_fine_per_day` | integer | `2000` | Tarif denda keterlambatan per hari operasional (Rupiah) |
| `damaged_fine_default` | integer | `25000` | Nominal default denda buku rusak (Rupiah, bisa disesuaikan saat return) |
| `lost_fine_default` | integer | `75000` | Nominal default denda buku hilang (Rupiah, bisa disesuaikan saat return) |

### 4.13 Dashboard Statistik & Laporan
- **KPI Cards (Real-Time)**:
  - Total Judul Buku & Total Eksemplar (Tersedia / Dipinjam / Rusak / Hilang).
  - Total Peminjaman Aktif & Jumlah Buku Terlambat (*Overdue*).
  - Total Member Aktif.
  - Total Pendapatan Denda Bulan Ini & Total Denda Belum Lunas.
- **Visualisasi & Tabel**:
  - Grafik tren peminjaman & pengembalian (7 hari / 30 hari / 12 bulan terakhir).
  - Top 10 Buku Terpopuler (berdasarkan frekuensi peminjaman).
  - Daftar Pinjaman Terlambat saat ini (cepat dihubungi/dipantau petugas).
- **Laporan & Export**:
  - Laporan Riwayat Transaksi Peminjaman/Pengembalian (filter rentang tanggal, status, petugas).
  - Laporan Denda & Pendapatan (filter rentang tanggal, status lunas/belum lunas).
  - Tombol **Export CSV** untuk laporan transaksi dan laporan denda.

---

## 5. Arsitektur Teknis & Struktur Monorepo (Tanpa Docker)

### 5.1 Diagram Arsitektur

```mermaid
flowchart LR
    subgraph Client["Frontend (apps/web - Vue 3 + Vite)"]
        UI["Portal Member & Dashboard Petugas/Admin"]
        QRScan["QR Scanner (html5-qrcode + USB HID)"]
        Pinia["Pinia Store & Router"]
    end

    subgraph Shared["Shared Package (packages/shared)"]
        Schemas["Zod Schemas, Types & Operational Day Utils"]
    end

    subgraph Server["Backend (apps/api - Express.js + TS)"]
        API["REST API + RBAC Middleware"]
        Cron["node-cron (Pengingat Jatuh Tempo & Overdue)"]
        Uploads["Static Local Uploads (Cover Buku)"]
        Prisma["Prisma Client ORM"]
    end

    DB[("PostgreSQL Lokal")]

    UI --> Pinia
    QRScan --> UI
    Pinia -->|HTTP JSON + Cookies| API
    Client -.-> Shared
    Server -.-> Shared
    API --> Prisma
    Cron --> Prisma
    API --> Uploads
    Prisma --> DB
```

### 5.2 Struktur Direktori Monorepo
Menggunakan **pnpm workspaces** (atau `npm workspaces` jika `pnpm` tidak digunakan):

```text
perpus/
├── PRD.md
├── package.json                  # Root scripts (dev, build, lint, db:migrate, db:seed)
├── pnpm-workspace.yaml           # Workspace: apps/*, packages/*
├── tsconfig.base.json            # Konfigurasi TypeScript dasar
├── .env.example                  # Template variabel lingkungan
├── packages/
│   └── shared/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── types/            # DTO & interface bersama (User, Book, Loan, Fine, dll.)
│           ├── schemas/          # Validasi Zod (auth, book, loan, review, settings)
│           └── utils/            # Format QR, kalkulasi hari operasional & denda
├── apps/
│   ├── api/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── prisma/
│   │   │   ├── schema.prisma     # Skema PostgreSQL
│   │   │   ├── migrations/       # Riwayat migrasi
│   │   │   └── seed.ts           # Seeder awal (Admin, Staff, Member, Kategori, Rak, Buku, Jam Operasional)
│   │   ├── uploads/
│   │   │   └── covers/           # File gambar cover buku lokal
│   │   └── src/
│   │       ├── server.ts         # Entry point Express
│   │       ├── app.ts            # Setup middleware, CORS, routes, error handler
│   │       ├── config/           # env, prisma client, multer
│   │       ├── middlewares/      # auth JWT, RBAC role guard, Zod validator, error handler
│   │       ├── jobs/             # node-cron scheduler (notifikasi H-1 & overdue)
│   │       ├── modules/          # Modular architecture per domain
│   │       │   ├── auth/
│   │       │   ├── users/
│   │       │   ├── categories/
│   │       │   ├── racks/
│   │       │   ├── books/
│   │       │   ├── copies/
│   │       │   ├── qr/
│   │       │   ├── loans/
│   │       │   ├── fines/
│   │       │   ├── reviews/
│   │       │   ├── recommendations/
│   │       │   ├── notifications/
│   │       │   ├── operating-hours/
│   │       │   ├── holidays/
│   │       │   ├── settings/
│   │       │   └── reports/
│   │       └── utils/            # QR generator, JWT helper, CSV exporter
│   └── web/
│       ├── package.json
│       ├── vite.config.ts
│       ├── tsconfig.json
│       ├── index.html
│       └── src/
│           ├── main.ts
│           ├── App.vue
│           ├── router/           # Vue Router + route guards berbasis role
│           ├── stores/           # Pinia (auth, notifications, settings)
│           ├── services/         # Axios instance (auto-refresh token) & API clients
│           ├── components/       # UI reusable, QRScannerModal, DigitalCard, PrintQrLabels
│           ├── layouts/          # PublicLayout, MemberLayout, StaffAdminLayout
│           └── views/            # Halaman publik, member, counter petugas, admin
```

### 5.3 Kebutuhan Lingkungan Lokal (Tanpa Docker)
- **Node.js**: v22 LTS atau lebih baru (terverifikasi lokal `v25.9.0`).
- **Package Manager**: `pnpm` v10+ / v12 (`pnpm@12.4.2`).
- **PostgreSQL Lokal**: PostgreSQL 15+ (direkomendasikan **PostgreSQL 18**, terverifikasi lokal `PostgreSQL 18.4` via `Postgres.app`, atau via Homebrew `brew install postgresql@18` + `brew services start postgresql@18`).
- **Konfigurasi Database**: Membuat database lokal `perpus_db` & `perpus_test` dan mengisi `DATABASE_URL="postgresql://perpus:perpus@localhost:5432/perpus_db?schema=public"` di `apps/api/.env`.

---

## 6. Desain Skema Database (PostgreSQL + Prisma)

### 6.1 Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    User ||--o{ Loan : "borrows"
    User ||--o{ Loan : "processes_borrow"
    User ||--o{ Loan : "processes_return"
    User ||--o{ Fine : "owes"
    User ||--o{ Fine : "receives_payment"
    User ||--o{ Review : "writes"
    User ||--o{ Notification : "receives"
    User ||--o{ RefreshToken : "owns"

    Rack ||--o{ Book : "stores"
    Book ||--o{ BookCopy : "has_copies"
    Book ||--o{ BookCategory : "tagged"
    Category ||--o{ BookCategory : "categorizes"
    Book ||--o{ Review : "receives"

    BookCopy ||--o{ Loan : "lent_in"
    Loan ||--o{ LoanRenewal : "renewed_in"
    Loan ||--o{ Fine : "generates"
```

### 6.2 Detail Tabel & Kolom Utama

1. **`users`**
   - `id` (UUID, PK)
   - `name` (VARCHAR 120, NOT NULL)
   - `email` (VARCHAR 150, UNIQUE, NOT NULL)
   - `passwordHash` (VARCHAR 255, NOT NULL)
   - `phone` (VARCHAR 30, NULL)
   - `address` (TEXT, NULL)
   - `role` (ENUM: `ADMIN`, `STAFF`, `MEMBER`, default `MEMBER`)
   - `status` (ENUM: `ACTIVE`, `SUSPENDED`, default `ACTIVE`)
   - `memberQrCode` (VARCHAR 5, UNIQUE, NULL — wajib terisi untuk `MEMBER`, case-sensitive)
   - `suspendedReason` (TEXT, NULL)
   - `createdAt`, `updatedAt` (TIMESTAMPTZ)
   - *Index*: `email`, `memberQrCode`, `role`, `status`.

2. **`refresh_tokens`**
   - `id` (UUID, PK)
   - `userId` (UUID, FK → `users.id`, ON DELETE CASCADE)
   - `tokenHash` (VARCHAR 255, UNIQUE, NOT NULL)
   - `expiresAt` (TIMESTAMPTZ, NOT NULL)
   - `revokedAt` (TIMESTAMPTZ, NULL)
   - `createdAt` (TIMESTAMPTZ)

3. **`categories`**
   - `id` (UUID, PK)
   - `name` (VARCHAR 80, UNIQUE, NOT NULL)
   - `slug` (VARCHAR 100, UNIQUE, NOT NULL)
   - `description` (TEXT, NULL)
   - `createdAt`, `updatedAt`

4. **`racks`**
   - `id` (UUID, PK)
   - `code` (VARCHAR 30, UNIQUE, NOT NULL — misal `A-01`)
   - `name` (VARCHAR 100, NOT NULL)
   - `location` (VARCHAR 150, NULL — misal `Lantai 1, Sayap Kiri`)
   - `description` (TEXT, NULL)
   - `createdAt`, `updatedAt`

5. **`books`**
   - `id` (UUID, PK)
   - `title` (VARCHAR 255, NOT NULL)
   - `author` (VARCHAR 150, NOT NULL)
   - `publisher` (VARCHAR 150, NULL)
   - `publishYear` (INT, NULL)
   - `isbn` (VARCHAR 30, UNIQUE, NULL)
   - `synopsis` (TEXT, NULL)
   - `pages` (INT, NULL)
   - `language` (VARCHAR 50, default `'Indonesia'`)
   - `coverUrl` (VARCHAR 255, NULL)
   - `rackId` (UUID, FK → `racks.id`, ON DELETE SET NULL, NULL)
   - `averageRating` (DECIMAL(3,2), default `0.00`)
   - `reviewCount` (INT, default `0`)
   - `createdAt`, `updatedAt`
   - *Index*: `title`, `author`, `isbn`, `rackId`, `averageRating`.

6. **`book_categories`** (Join Table Many-to-Many)
   - `bookId` (UUID, FK → `books.id`, ON DELETE CASCADE)
   - `categoryId` (UUID, FK → `categories.id`, ON DELETE CASCADE)
   - *Composite PK*: `(bookId, categoryId)`

7. **`book_copies`** (Eksemplar Fisik)
   - `id` (UUID, PK)
   - `bookId` (UUID, FK → `books.id`, ON DELETE CASCADE)
   - `qrCode` (VARCHAR 5, UNIQUE, NOT NULL — case-sensitive)
   - `status` (ENUM: `AVAILABLE`, `BORROWED`, `DAMAGED`, `LOST`, default `AVAILABLE`)
   - `conditionNotes` (TEXT, NULL)
   - `acquiredAt` (DATE, default TODAY)
   - `createdAt`, `updatedAt`
   - *Index*: `qrCode`, `(bookId, status)`.

8. **`loans`** (Transaksi Peminjaman & Pengembalian)
   - `id` (UUID, PK)
   - `loanCode` (VARCHAR 30, UNIQUE, NOT NULL — misal `LN-20261214-0001`)
   - `memberId` (UUID, FK → `users.id`)
   - `bookCopyId` (UUID, FK → `book_copies.id`)
   - `borrowedAt` (TIMESTAMPTZ, NOT NULL)
   - `dueDate` (DATE, NOT NULL)
   - `returnedAt` (TIMESTAMPTZ, NULL)
   - `status` (ENUM: `BORROWED`, `RETURNED`, default `BORROWED`)
   - `renewalCount` (INT, default `0`)
   - `returnCondition` (ENUM: `GOOD`, `DAMAGED`, `LOST`, NULL)
   - `returnNotes` (TEXT, NULL)
   - `borrowedByStaffId` (UUID, FK → `users.id`, NOT NULL)
   - `returnedByStaffId` (UUID, FK → `users.id`, NULL)
   - `createdAt`, `updatedAt`
   - *Index*: `(memberId, status)`, `(bookCopyId, status)`, `dueDate`, `borrowedAt`.

9. **`loan_renewals`**
   - `id` (UUID, PK)
   - `loanId` (UUID, FK → `loans.id`, ON DELETE CASCADE)
   - `previousDueDate` (DATE, NOT NULL)
   - `newDueDate` (DATE, NOT NULL)
   - `renewedByUserId` (UUID, FK → `users.id`, NOT NULL — bisa Member sendiri atau Staff)
   - `createdAt` (TIMESTAMPTZ)

10. **`fines`**
    - `id` (UUID, PK)
    - `receiptNumber` (VARCHAR 30, UNIQUE, NULL — diisi saat `PAID`)
    - `loanId` (UUID, FK → `loans.id`)
    - `memberId` (UUID, FK → `users.id`)
    - `type` (ENUM: `LATE`, `DAMAGED`, `LOST`)
    - `overdueDays` (INT, default `0`)
    - `amount` (INT, NOT NULL — dalam Rupiah)
    - `status` (ENUM: `UNPAID`, `PAID`, `WAIVED`, default `UNPAID`)
    - `notes` (TEXT, NULL)
    - `paidAt` (TIMESTAMPTZ, NULL)
    - `paidByStaffId` (UUID, FK → `users.id`, NULL)
    - `waivedByAdminId` (UUID, FK → `users.id`, NULL)
    - `waiveReason` (TEXT, NULL)
    - `createdAt`, `updatedAt`
    - *Index*: `(memberId, status)`, `loanId`, `paidAt`.

11. **`reviews`**
    - `id` (UUID, PK)
    - `bookId` (UUID, FK → `books.id`, ON DELETE CASCADE)
    - `userId` (UUID, FK → `users.id`, ON DELETE CASCADE)
    - `rating` (INT, CHECK `1 <= rating <= 5`, NOT NULL)
    - `comment` (TEXT, NULL)
    - `createdAt`, `updatedAt`
    - *Unique Constraint*: `(bookId, userId)`.

12. **`notifications`**
    - `id` (UUID, PK)
    - `userId` (UUID, FK → `users.id`, ON DELETE CASCADE)
    - `type` (ENUM: `DUE_REMINDER`, `OVERDUE_ALERT`, `LOAN_CREATED`, `LOAN_RETURNED`, `LOAN_RENEWED`, `FINE_ISSUED`, `FINE_PAID`, `ACCOUNT_STATUS`, `SYSTEM`)
    - `title` (VARCHAR 150, NOT NULL)
    - `message` (TEXT, NOT NULL)
    - `isRead` (BOOLEAN, default `false`)
    - `referenceKey` (VARCHAR 120, UNIQUE, NULL — untuk mencegah duplikasi cron)
    - `metadata` (JSONB, NULL — misal `{ loanId, bookId, fineId }`)
    - `createdAt` (TIMESTAMPTZ)
    - *Index*: `(userId, isRead, createdAt DESC)`.

13. **`operating_hours`**
    - `id` (INT, PK)
    - `dayOfWeek` (INT, UNIQUE — `0` = Minggu, `1` = Senin, ..., `6` = Sabtu)
    - `isOpen` (BOOLEAN, default `true`)
    - `openTime` (VARCHAR 5, default `'08:00'`)
    - `closeTime` (VARCHAR 5, default `'17:00'`)
    - `updatedAt` (TIMESTAMPTZ)

14. **`holidays`**
    - `id` (UUID, PK)
    - `date` (DATE, UNIQUE, NOT NULL)
    - `name` (VARCHAR 120, NOT NULL)
    - `description` (TEXT, NULL)
    - `createdAt` (TIMESTAMPTZ)

15. **`system_settings`**
    - `key` (VARCHAR 80, PK)
    - `value` (TEXT, NOT NULL)
    - `description` (VARCHAR 255, NULL)
    - `updatedAt` (TIMESTAMPTZ)

---

## 7. Spesifikasi REST API

### 7.1 Konvensi Response Standar
- **Sukses**:
  ```json
  {
    "success": true,
    "message": "Operasi berhasil",
    "data": { },
    "meta": { "page": 1, "limit": 20, "total": 100, "totalPages": 5 }
  }
  ```
- **Error**:
  ```json
  {
    "success": false,
    "error": {
      "code": "MEMBER_HAS_UNPAID_FINES",
      "message": "Member masih memiliki tunggakan denda sebesar Rp 10.000",
      "details": []
    }
  }
  ```

### 7.2 Daftar Endpoint per Modul

#### Auth (`/api/auth`)
- `POST /api/auth/register` — Registrasi member baru (Publik) → otomatis buat `memberQrCode` 5 karakter.
- `POST /api/auth/login` — Login email & password (Publik).
- `POST /api/auth/refresh` — Perbarui Access Token via Refresh Token cookie.
- `POST /api/auth/logout` — Revoke Refresh Token & hapus cookie.
- `GET /api/auth/me` — Profil user login saat ini + ringkasan kartu perpus digital.
- `PATCH /api/auth/me` — Update profil sendiri (nama, telepon, alamat).
- `PATCH /api/auth/change-password` — Ganti password sendiri.

#### QR Lookup (`/api/qr`)
- `GET /api/qr/:code` — Smart lookup 5 karakter case-sensitive (`STAFF`, `ADMIN`). Mengembalikan detail member (termasuk kelayakan pinjam & alasan blokir) atau detail eksemplar buku (termasuk pinjaman aktif jika sedang dipinjam).

#### Master Users (`/api/users`)
- `GET /api/users` — Daftar user dengan filter `role`, `status`, `search` (`STAFF` hanya bisa lihat `MEMBER`; `ADMIN` lihat semua).
- `POST /api/users` — Buat user baru (`ADMIN`: bisa buat `ADMIN`/`STAFF`/`MEMBER`; `STAFF`: hanya `MEMBER`).
- `GET /api/users/:id` — Detail user + statistik pinjaman & denda.
- `PATCH /api/users/:id` — Edit data user.
- `PATCH /api/users/:id/status` — Aktifkan / Suspend user + alasan (`STAFF` untuk member, `ADMIN` untuk semua).
- `DELETE /api/users/:id` — Hapus user (`ADMIN`, ditolak jika masih memiliki pinjaman aktif atau riwayat transaksi — sarankan suspend).

#### Master Kategori & Rak (`/api/categories`, `/api/racks`)
- `GET /api/categories` (Publik) | `POST`, `PATCH /:id`, `DELETE /:id` (`STAFF`, `ADMIN`).
- `GET /api/racks` (Publik) | `POST`, `PATCH /:id`, `DELETE /:id` (`STAFF`, `ADMIN`).

#### Master Buku & Eksemplar (`/api/books`, `/api/copies`)
- `GET /api/books` — Katalog & pencarian buku dengan filter, sorting, paginasi, dan hitungan stok otomatis (Publik).
- `GET /api/books/:id` — Detail buku, daftar eksemplar & statusnya, ulasan & rating, buku serupa (Publik).
- `POST /api/books` — Tambah judul buku baru + opsional upload cover + opsional jumlah eksemplar awal (`STAFF`, `ADMIN`).
- `PATCH /api/books/:id` — Update judul buku & cover (`STAFF`, `ADMIN`).
- `DELETE /api/books/:id` — Hapus buku (`STAFF`, `ADMIN` — ditolak jika ada eksemplar berstatus `BORROWED`).
- `GET /api/books/:id/copies` — Daftar semua eksemplar dari 1 judul buku (`STAFF`, `ADMIN`).
- `POST /api/books/:id/copies` — Tambah 1 atau banyak (*bulk*) eksemplar baru + auto-generate QR 5 karakter (`STAFF`, `ADMIN`).
- `PATCH /api/copies/:copyId` — Update status kondisi eksemplar (`AVAILABLE`/`DAMAGED`/`LOST`) & catatan (`STAFF`, `ADMIN`).
- `DELETE /api/copies/:copyId` — Hapus eksemplar jika tidak sedang dipinjam (`STAFF`, `ADMIN`).
- `POST /api/copies/print-labels` — Ambil data terstruktur untuk cetak batch label QR (`STAFF`, `ADMIN`).

#### Peminjaman, Pengembalian & Perpanjangan (`/api/loans`)
- `POST /api/loans/borrow` — Proses peminjaman 1 atau beberapa eksemplar oleh member di counter (`STAFF`, `ADMIN`). Body: `{ memberId, bookCopyIds: string[] }`.
- `GET /api/loans/return-preview/:copyQrCode` — Preview pengembalian (info peminjam, jatuh tempo, kalkulasi hari terlambat operasional, estimasi denda) (`STAFF`, `ADMIN`).
- `POST /api/loans/:loanId/return` — Konfirmasi pengembalian buku (`STAFF`, `ADMIN`). Body: `{ condition: 'GOOD'|'DAMAGED'|'LOST', notes?, extraFineAmount?, payFinesNow?: boolean }`.
- `POST /api/loans/:loanId/renew` — Perpanjang masa pinjam (`MEMBER` untuk pinjaman miliknya sendiri; `STAFF`/`ADMIN` untuk semua).
- `GET /api/loans` — Daftar & riwayat peminjaman (filter `status`, `overdue`, `memberId`, `search`, rentang tanggal). `MEMBER` otomatis terfilter ke miliknya sendiri.
- `GET /api/loans/:loanId` — Detail transaksi pinjaman + riwayat perpanjangan + denda terkait.

#### Denda (`/api/fines`)
- `GET /api/fines` — Daftar denda (filter `status`, `type`, `memberId`, rentang tanggal). `MEMBER` hanya melihat miliknya.
- `POST /api/fines/:id/pay` — Catat pelunasan denda tunai di counter (`STAFF`, `ADMIN`).
- `POST /api/fines/:id/waive` — Bebaskan denda dengan alasan wajib (`ADMIN`).

#### Ulasan & Rating (`/api/books/:bookId/reviews`, `/api/reviews`)
- `GET /api/books/:bookId/reviews` — Daftar ulasan buku berpaginasi (Publik).
- `POST /api/books/:bookId/reviews` — Buat/update ulasan & rating (`MEMBER` yang pernah meminjam buku tersebut).
- `DELETE /api/reviews/:id` — Hapus ulasan (`MEMBER` pemilik ulasan, `STAFF`, `ADMIN`).

#### Rekomendasi (`/api/recommendations`)
- `GET /api/recommendations` — Rekomendasi personal jika login sebagai `MEMBER`, atau buku populer/rating tertinggi jika `Guest`. Query opsional: `limit` (default 10).

#### Notifikasi (`/api/notifications`)
- `GET /api/notifications` — Daftar notifikasi user login + `unreadCount`.
- `PATCH /api/notifications/:id/read` — Tandai 1 notifikasi sudah dibaca.
- `PATCH /api/notifications/read-all` — Tandai semua notifikasi sudah dibaca.

#### Waktu Operasional, Hari Libur & Pengaturan
- `GET /api/operating-hours` — Jadwal mingguan + status buka/tutup real-time + hari libur mendatang (Publik).
- `PUT /api/operating-hours` — Update jadwal mingguan (`ADMIN`).
- `GET /api/holidays` — Daftar hari libur (Publik).
- `POST /api/holidays` | `DELETE /api/holidays/:id` — Kelola hari libur (`ADMIN`).
- `GET /api/settings` — Ambil pengaturan sistem (`STAFF`, `ADMIN`; publik hanya menerima `library_name`, `library_address`, dan aturan pinjam umum).
- `PUT /api/settings` — Update pengaturan sistem (`ADMIN`).

#### Dashboard & Laporan (`/api/reports`)
- `GET /api/reports/dashboard` — KPI Cards, grafik tren 30 hari, top 10 buku populer, daftar overdue aktif (`STAFF`, `ADMIN`).
- `GET /api/reports/loans` — Laporan transaksi dengan filter tanggal (`ADMIN`, `STAFF`). Query `export=csv` mengembalikan file CSV.
- `GET /api/reports/fines` — Laporan denda & pendapatan (`ADMIN`, `STAFF`). Query `export=csv` mengembalikan file CSV.

---

## 8. Rancangan Halaman & UI/UX (Vue 3 + Tailwind CSS)

### 8.1 Portal Publik & Member
1. **Beranda (`/`)**:
   - Hero pencarian cepat buku, badge status jam operasional real-time (*Buka/Tutup*), bagian **"Rekomendasi Untukmu"** (atau Populer jika belum login), buku terbaru, dan akses cepat kategori.
2. **Katalog & Pencarian Buku (`/books`)**:
   - Search bar, sidebar/bar filter (kategori, rak, tersedia saja, tahun), dropdown sorting, grid kartu buku dengan cover, rating bintang, dan badge stok (`Tersedia 3` / `Stok Habis`).
3. **Detail Buku (`/books/:id`)**:
   - Cover, info bibliografi lengkap, lokasi rak, status ketersediaan stok, sinopsis, daftar ulasan & rating, form tulis/edit ulasan (aktif jika pernah meminjam), dan buku serupa.
4. **Kartu Perpus Digital (`/member/card`)**:
   - Tampilan kartu modern siap pindai di layar HP, QR besar 5 karakter, kode teks di bawahnya, status akun, dan info kuota pinjaman aktif.
5. **Pinjaman Aktif & Riwayat (`/member/loans`)**:
   - Tab *Sedang Dipinjam* (dengan sisa hari menuju jatuh tempo & tombol **Perpanjang Mandiri**), Tab *Riwayat Selesai*, dan Tab *Denda Saya*.
6. **Jadwal Operasional (`/operating-hours`)**:
   - Jadwal buka-tutup Senin–Minggu dan kalender/daftar hari libur perpustakaan.
7. **Notifikasi**:
   - Dropdown lonceng di navbar + halaman `/notifications` untuk riwayat lengkap.
8. **Login & Registrasi (`/login`, `/register`)** + **Profil (`/profile`)**.

### 8.2 Workspace Petugas & Admin (`/admin/...`)
1. **Dashboard Statistik (`/admin/dashboard`)**: KPI cards, grafik tren peminjaman, daftar buku terlambat, top buku.
2. **Counter Peminjaman (`/admin/counter/borrow`)**:
   - Split-panel responsif: Panel kiri untuk **Scan / Input Kartu Member** (menampilkan profil member, status kelayakan, peringatan jika ada denda/overdue) → Panel kanan untuk **Scan / Input Buku** (daftar keranjang buku yang akan dipinjam + estimasi jatuh tempo) + tombol buka **Modal Kamera QR Scanner**.
3. **Counter Pengembalian (`/admin/counter/return`)**:
   - Input/Scan QR eksemplar (atau QR member) → tampil detail pinjaman, indikator keterlambatan & estimasi denda, pemilih kondisi buku (`Baik`/`Rusak`/`Hilang`), dan tombol konfirmasi (+ opsi langsung lunasi denda tunai).
4. **Daftar Transaksi & Perpanjangan (`/admin/loans`)**: Tabel seluruh peminjaman, filter terlambat/aktif/selesai, aksi perpanjang oleh petugas.
5. **Manajemen Denda (`/admin/fines`)**: Tabel tunggakan & riwayat pelunasan, tombol "Terima Pembayaran Tunai" dan "Bebaskan Denda (Admin)".
6. **Master Buku & Eksemplar (`/admin/books`)**:
   - CRUD judul buku + upload cover.
   - Panel kelola eksemplar (tambah bulk eksemplar, ubah kondisi `Rusak`/`Hilang`/`Tersedia`, pilih eksemplar → tombol **Cetak Label QR**).
7. **Master Kategori & Rak (`/admin/categories`, `/admin/racks`)**.
8. **Master User (`/admin/users`)**: Tab Member (Staff & Admin) dan Tab Karyawan & Admin (khusus Admin), fitur suspend/aktifkan.
9. **Waktu Operasional & Hari Libur (`/admin/operating-hours`)** (Admin).
10. **Pengaturan Sistem (`/admin/settings`)** (Admin).
11. **Laporan & Export CSV (`/admin/reports`)** (Admin & Staff).

---

## 9. Kebutuhan Non-Fungsional (NFR)

- **Keamanan**:
  - Proteksi HTTP header dengan `helmet` dan konfigurasi CORS ketat ke origin frontend.
  - Rate limiting pada endpoint autentikasi (`/api/auth/login`, `/api/auth/register`) untuk mencegah brute force.
  - Seluruh input request divalidasi dengan `Zod` dari `packages/shared`.
  - Parameterized query melalui Prisma ORM (aman dari SQL Injection).
  - Password tidak pernah dikembalikan dalam response API.
- **Integritas & Konkurensi Data**:
  - Operasi peminjaman dan pengembalian dibungkus `prisma.$transaction` agar perubahan status eksemplar, pencatatan pinjaman, dan denda selalu konsisten.
  - Validasi ketersediaan eksemplar dilakukan di dalam transaksi untuk mencegah dua petugas meminjamkan eksemplar yang sama secara bersamaan.
- **Performa**:
  - Response API standar < 300ms pada jaringan lokal.
  - Query katalog & riwayat menggunakan paginasi dan indeks PostgreSQL yang sesuai.
- **Responsiveness & Aksesibilitas**:
  - Portal Member (khususnya Kartu Perpus Digital & Katalog) dioptimalkan untuk layar mobile (360px+) hingga desktop.
  - Halaman Counter Petugas dioptimalkan untuk layar desktop/tablet dengan navigasi keyboard cepat (dukungan USB QR scanner + `Enter`).

---

## 10. Roadmap Implementasi Bertahap

- **Fase 1 — Fondasi Monorepo & Database**:
  - Setup workspace TypeScript (`apps/web`, `apps/api`, `packages/shared`), konfigurasi ESLint/Prettier, skema `prisma/schema.prisma`, migrasi ke PostgreSQL lokal, dan `seed.ts` (akun default, kategori, rak, sampel buku & eksemplar, jadwal operasional).
- **Fase 2 — Autentikasi, RBAC, Master User & Pengaturan**:
  - Auth JWT + Refresh Cookie, registrasi member + generator QR 5 karakter case-sensitive, Kartu Perpus Digital, Master User, Pengaturan Sistem, dan Waktu Operasional + Hari Libur (beserta unit test utilitas hari operasional).
- **Fase 3 — Master Katalog, Eksemplar & Cetak Label QR**:
  - CRUD Kategori, Rak, Buku (+ upload cover lokal), Eksemplar (bulk create QR), Cetak Label QR, serta halaman Katalog & Pencarian Publik.
- **Fase 4 — Transaksi Inti (Counter QR Pinjam, Kembali, Perpanjangan & Denda)**:
  - Endpoint Smart QR Lookup, integrasi `html5-qrcode` + USB HID di frontend, alur Peminjaman, Pengembalian (+ kondisi buku), Perpanjangan (mandiri & counter), dan Manajemen Denda + blokir otomatis.
- **Fase 5 — Ulasan, Rekomendasi & Notifikasi Otomatis**:
  - Ulasan & rating buku, algoritma Rekomendasi Hybrid PostgreSQL, Notifikasi In-App + `node-cron` pengingat H-1 & keterlambatan.
- **Fase 6 — Dashboard Laporan, Poles UI & Pengujian Akhir**:
  - Dashboard statistik, Export CSV, pengujian skenario edge cases, dan dokumentasi cara menjalankan proyek lokal.

---

## 11. Kriteria Penerimaan & Skenario Uji Kritis (*Edge Cases*)

1. **Case-Sensitivity QR 5 Karakter**:
   - Memindai `aB12c` tidak boleh cocok dengan `Ab12c` atau `AB12C`.
   - Generator tidak boleh menghasilkan kode yang sudah dipakai baik di tabel `users` maupun `book_copies`.
2. **Pemblokiran Hak Pinjam**:
   - Member dengan 1 denda `UNPAID` atau 1 buku `OVERDUE` atau akun `SUSPENDED` **harus ditolak** saat scan di counter peminjaman maupun saat klik perpanjang mandiri, disertai pesan alasan yang spesifik.
3. **Ketersediaan Stok & Konkurensi**:
   - Eksemplar berstatus `BORROWED`, `DAMAGED`, atau `LOST` tidak bisa dipinjam.
   - Setelah peminjaman dikonfirmasi, `availableCopies` judul buku otomatis berkurang 1; setelah dikembalikan dalam kondisi `GOOD`, otomatis bertambah 1; jika dikembalikan `DAMAGED`/`LOST`, stok tersedia tetap tidak bertambah.
4. **Perhitungan Hari Operasional & Denda**:
   - Jika buku jatuh tempo pada hari Minggu (tutup) atau Hari Libur Nasional, jatuh tempo otomatis bergeser ke hari operasional buka berikutnya.
   - Jika buku dikembalikan terlambat melewati 2 hari buka dan 1 hari libur nasional, denda hanya dihitung untuk **2 hari** buka tersebut.
5. **Perpanjangan Mandiri**:
   - Member hanya bisa memperpanjang sebelum jatuh tempo, maksimal sebanyak `max_renewals`, dan tidak memiliki tunggakan denda.
6. **Ulasan & Rekomendasi**:
   - Member yang belum pernah meminjam Buku X tidak dapat mengirim ulasan untuk Buku X.
   - Member yang sudah memiliki riwayat peminjaman menerima rekomendasi yang mengecualikan buku yang pernah dipinjamnya dan memprioritaskan kategori/penulis yang relevan.
7. **Idempotency Notifikasi Cron**:
   - Menjalankan job pengingat jatuh tempo lebih dari 1 kali pada hari yang sama tidak menghasilkan notifikasi duplikat untuk `loanId` yang sama.
