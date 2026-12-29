# Sistem Manajemen Perpustakaan Digital (`perpus`)

Aplikasi web manajemen perpustakaan digital & sirkulasi fisik berbasis monorepo TypeScript (`packages/shared`, `apps/api`, `apps/web`).

---

## Fitur Utama

- **Portal Publik & Katalog:** Pencarian dan filter buku (kategori, rak, ketersediaan, pengurutan), detail buku, ulasan & rating, rekomendasi hybrid berbasis SQL, halaman jam operasional & hari libur, serta animasi buku terbuka & kutipan sastra di beranda.
- **Portal Anggota (Member):** Registrasi mandiri, Kartu Perpustakaan Digital dengan kode QR 5 karakter *case-sensitive* (siap unduh PNG), upload/hapus foto profil, daftar pinjaman aktif & riwayat, perpanjangan mandiri, tagihan denda, dan notifikasi in-app.
- **Counter Sirkulasi Petugas (Staff/Admin):** Peminjaman & pengembalian berbasis QR 5 karakter melalui 3 metode sekaligus (kamera `html5-qrcode`, scanner USB HID + `Enter`, dan pencarian manual), kalkulasi jatuh tempo & denda otomatis berdasarkan **hari operasional** (mengecualikan hari tutup & hari libur), serta pelunasan tunai & pembebasan denda (*waive*).
- **Cetak Struk & Label QR:** Struk pembayaran denda terisolasi khusus printer termal **55/58 mm** (area cetak aman 48 mm) dan cetak label QR eksemplar buku dalam format **Stiker A4 (Grid 3×8)** maupun **Termal 55/58 mm (1 kolom)**.
- **Administrasi, Laporan & Audit:** Master buku/eksemplar/kategori/rak/pengguna, upload cover & foto profil, pengaturan perpustakaan dinamis, dashboard KPI & grafik, ekspor laporan peminjaman & denda ke CSV multi-seksi ber-heading tabel, cron pengingat otomatis harian, serta audit trail.
- **Asisten CS AI "Sastra" (Opsional):** Chatbot pustakawan virtual berbasis *Agentic RAG* (tool calling real-time ke PostgreSQL, read-only, OpenAI-compatible untuk Gemini / OpenAI / Ollama lokal) dengan saklar aktif/nonaktif & uji koneksi langsung dari Pengaturan Admin.

---

## Struktur Monorepo & Tech Stack

```text
perpus/
├── packages/shared/   # @perpus/shared — Konstanta, DTO, Zod v4 schemas, utilitas hari operasional, denda & QR
├── apps/api/          # @perpus/api    — Express 5, Prisma 7 (@prisma/adapter-pg), PostgreSQL 18, Multer 2, Cron, OpenAI SDK
└── apps/web/          # @perpus/web    — Vue 3.5, Vue Router 5, Pinia 4, Vite 8, Tailwind CSS v4, Lucide Icons, Chart.js
```

| Lapisan | Teknologi Utama |
| :--- | :--- |
| **Runtime & Package Manager** | Node.js ≥ 22 LTS, `pnpm` 12 (`packageManager: pnpm@12.4.2`) |
| **Database** | PostgreSQL ≥ 15 — direkomendasikan **PostgreSQL 18** lokal (tanpa Docker) + ekstensi `pg_trgm` |
| **Shared (`@perpus/shared`)** | TypeScript 6.0, Zod v4 (`^4.6.7`), `tsup` 9, Vitest 5 |
| **Backend (`@perpus/api`)** | Express 5 (`^5.3.0`), Prisma 7 (`^7.10.1`), `pg`, `bcryptjs`, `jsonwebtoken`, `helmet`, `multer`, `node-cron`, `pino`, `openai` |
| **Frontend (`@perpus/web`)** | Vue 3.5 (`^3.5.47`), Vue Router 5, Pinia 4, Axios, Tailwind CSS v4, `lucide-vue-next`, `html5-qrcode`, `qrcode`, `html-to-image`, `chart.js` |
| **Code Quality** | ESLint 10 flat config (`typescript-eslint` strict), Prettier 3, Vitest 5, Supertest 7 |

---

## Prasyarat Sistem

Pastikan perangkat Anda sudah memasang ketiga komponen berikut (proyek berjalan langsung secara lokal tanpa Docker):

1. **Node.js ≥ 22 LTS**
   - Cek versi: `node -v`
   - Unduh dari [nodejs.org](https://nodejs.org/) atau gunakan `nvm` / `fnm`.
2. **pnpm ≥ 10 (direkomendasikan v12)**
   - Aktifkan via Corepack (bawaan Node.js):
     ```bash
     corepack enable
     corepack prepare pnpm@12.4.2 --activate
     pnpm -v
     ```
   - Atau instal global via npm: `npm install -g pnpm@12`
3. **PostgreSQL 18 Lokal (minimal PostgreSQL 15)**
   - **macOS:** Gunakan [Postgres.app](https://postgresapp.com/) (versi 18) atau Homebrew:
     ```bash
     brew install postgresql@18
     brew services start postgresql@18
     ```
   - **Ubuntu / Debian:**
     ```bash
     sudo apt update && sudo apt install -y postgresql postgresql-contrib
     sudo systemctl enable --now postgresql
     ```
   - **Windows:** Unduh installer resmi dari [postgresql.org/download/windows](https://www.postgresql.org/download/windows/) (pastikan `psql` ditambahkan ke `PATH`).
   - Pastikan layanan PostgreSQL berjalan di `localhost:5432` dan cek dengan `psql --version`.

---

## Instalasi & Setup Berurutan (Step-by-Step)

Ikuti langkah berikut secara **berurutan dari Langkah 1 sampai Langkah 8** (Langkah 9 bersifat opsional untuk Asisten AI **Sastra**).

### Langkah 1 — Clone Repositori

```bash
git clone <URL_REPOSITORI_ANDA> perpus
cd perpus
```

### Langkah 2 — Instal Dependensi Workspace

Jalankan perintah berikut dari direktori root proyek (`perpus/`):

```bash
pnpm install
```

### Langkah 3 — Buat Role & Database PostgreSQL (`perpus_db` dan `perpus_test`)

Migrasi awal proyek memerlukan ekstensi `pg_trgm`. Jalankan perintah berikut menggunakan user superuser PostgreSQL Anda (biasanya `postgres` atau username macOS Anda di Postgres.app):

```bash
# Masuk ke psql sebagai superuser (sesuaikan -U postgres bila perlu)
psql -U postgres
```

Di dalam prompt `psql`, jalankan blok SQL berikut secara berurutan:

```sql
-- 1. Buat role aplikasi (sesuai default di apps/api/.env.example)
CREATE ROLE perpus WITH LOGIN PASSWORD 'perpus' CREATEDB;

-- 2. Buat database utama & database pengujian
CREATE DATABASE perpus_db OWNER perpus;
CREATE DATABASE perpus_test OWNER perpus;

-- 3. Aktifkan ekstensi pg_trgm pada kedua database
\c perpus_db
CREATE EXTENSION IF NOT EXISTS pg_trgm;

\c perpus_test
CREATE EXTENSION IF NOT EXISTS pg_trgm;

\q
```

> **Catatan:** Jika Anda memakai username/password/port PostgreSQL berbeda, sesuaikan nilai `DATABASE_URL` dan `DATABASE_URL_TEST` pada Langkah 4.

### Langkah 4 — Konfigurasi File Lingkungan (`.env`)

Salin kedua file template `.env.example`:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Kemudian buat secret acak minimal 32 karakter untuk `JWT_ACCESS_SECRET`:

```bash
openssl rand -base64 48
```

Buka `apps/api/.env` dan tempelkan hasil acak tersebut ke `JWT_ACCESS_SECRET`. Berikut ringkasan variabel penting di `apps/api/.env`:

| Variabel | Default / Contoh | Keterangan |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | `development` \| `test` \| `production` |
| `PORT` | `3000` | Port HTTP server API |
| `APP_TIMEZONE` | `Asia/Jakarta` | Zona waktu bisnis untuk jatuh tempo, hari operasional & denda |
| `DATABASE_URL` | `postgresql://perpus:perpus@localhost:5432/perpus_db?schema=public` | Koneksi PostgreSQL utama |
| `DATABASE_URL_TEST` | `postgresql://perpus:perpus@localhost:5432/perpus_test?schema=public` | Koneksi PostgreSQL khusus integration test |
| `CORS_ORIGIN` | `http://localhost:5173` | Origin frontend yang diizinkan mengirim cookie refresh token |
| `JWT_ACCESS_SECRET` | *(wajib isi, ≥ 32 karakter)* | Kunci penandatangan JWT Access Token |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Masa berlaku Access Token |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Masa berlaku Refresh Token cookie `HttpOnly` |
| `BCRYPT_ROUNDS` | `12` | Cost factor hash password `bcryptjs` (10–12) |
| `UPLOAD_DIR` | `uploads/covers` | Folder simpan cover buku (relatif terhadap `apps/api`) |
| `UPLOAD_MAX_BYTES` | `2097152` | Maksimal ukuran upload gambar (2 MB) |
| `CRON_ENABLED` / `CRON_SCHEDULE` | `true` / `0 8 * * *` | Jadwal cron pengingat jatuh tempo & keterlambatan |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | Gemini `gemini-2.5-flash` *(opsional)* | Konfigurasi Asisten CS AI **Sastra** (kosongkan `AI_API_KEY` jika belum dipakai) |

File `apps/web/.env` sudah siap pakai dengan default proxy Vite:

```env
VITE_API_BASE_URL=/api
```

### Langkah 5 — Kompilasi Awal `@perpus/shared` & Generate Prisma Client

Karena `apps/api` dan `apps/web` mengimpor tipe serta utilitas terkompilasi dari `packages/shared/dist`, jalankan build paket bersama dan generate Prisma Client terlebih dahulu:

```bash
pnpm --filter @perpus/shared build
pnpm --filter @perpus/api db:generate
```

### Langkah 6 — Jalankan Migrasi Database Utama

Terapkan seluruh skema tabel, indeks, dan migrasi SQL ke `perpus_db`:

```bash
pnpm db:migrate
```

*(Untuk lingkungan staging/produksi yang tidak membuat migrasi baru, gunakan `pnpm db:deploy`.)*

### Langkah 7 — Isi Data Awal (Seeding)

Jalankan seed idempoten untuk mengisi pengaturan default, jam operasional, hari libur, 8 akun contoh, katalog buku + eksemplar QR, serta skenario transaksi:

```bash
pnpm db:seed
```

Setelah selesai, terminal otomatis mencetak **tabel kredensial akun seed**, **kode QR 5 karakter setiap member**, serta contoh **kode QR eksemplar** yang tersedia dan sedang dipinjam.

### Langkah 8 — Jalankan Aplikasi (Mode Development)

Jalankan `@perpus/shared` (watch), API backend (`:3000`), dan frontend Vite (`:5173`) secara paralel dalam satu perintah:

```bash
pnpm dev
```

Verifikasi aplikasi berjalan dengan membuka alamat berikut:

- **Aplikasi Web (Utama):** `http://localhost:5173`
- **API Health Check:** `http://localhost:3000/api/health` (atau `http://localhost:5173/api/health`)
- **Prisma Studio (Opsional, browser database):** `pnpm db:studio`

> **Penting:** Selalu akses frontend lewat `http://localhost:5173` (bukan langsung memanggil port `3000` dari browser) agar proxy `/api` dan `/uploads` Vite bekerja serta cookie refresh token `HttpOnly` terkirim dengan benar.

### Langkah 9 (Opsional) — Mengaktifkan Asisten CS AI "Sastra"

1. Lengkapi variabel AI di `apps/api/.env` sesuai provider OpenAI-compatible pilihan Anda (model wajib mendukung *tool calling*):
   - **Google Gemini (Default):**
     ```env
     AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
     AI_API_KEY=<API_KEY_GOOGLE_AI_STUDIO>
     AI_MODEL=gemini-2.5-flash
     ```
   - **OpenAI:**
     ```env
     AI_BASE_URL=https://api.openai.com/v1
     AI_API_KEY=sk-...
     AI_MODEL=gpt-4.1-mini
     ```
   - **Ollama Lokal (100% lokal / kedaulatan data penuh):**
     ```env
     AI_BASE_URL=http://localhost:11434/v1
     AI_API_KEY=ollama
     AI_MODEL=qwen2.5:7b
     ```
2. Restart server (`pnpm dev`).
3. Login sebagai **Admin** → buka menu **Pengaturan** (`/admin/settings`) → bagian **Asisten CS AI — Sastra** → klik **Uji Koneksi**, lalu aktifkan saklar **Aktifkan Sastra**.

---

## Akun Seed Bawaan

Semua akun berikut dibuat otomatis oleh `pnpm db:seed` (`apps/api/prisma/seed-data/users.ts`):

| Role | Email | Password | Status | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `ADMIN` | `admin@perpus.local` | `Admin12345` | `ACTIVE` | Akses penuh pengaturan, audit log, waive denda, & semua modul |
| `STAFF` | `staff@perpus.local` | `Staff12345` | `ACTIVE` | Counter pinjam/kembali QR, master buku/eksemplar, laporan |
| `MEMBER` | `member1@perpus.local` | `Member12345` | `ACTIVE` | Ayu Lestari (memiliki kartu digital QR 5 karakter) |
| `MEMBER` | `member2@perpus.local` | `Member12345` | `ACTIVE` | Budi Santoso |
| `MEMBER` | `member3@perpus.local` | `Member12345` | `ACTIVE` | Citra Wijaya |
| `MEMBER` | `member4@perpus.local` | `Member12345` | `ACTIVE` | Dimas Pratama |
| `MEMBER` | `member5@perpus.local` | `Member12345` | `ACTIVE` | Eka Putri Ramadhani |
| `MEMBER` | `member6@perpus.local` | `Member12345` | `SUSPENDED` | Fajar Nugroho (untuk menguji pemblokiran pinjam/perpanjang) |

> **Cara melihat kode QR hasil seed:** Lihat tabel output terminal saat menjalankan `pnpm db:seed`, buka `pnpm db:studio` (tabel `users` kolom `member_qr_code` dan tabel `book_copies` kolom `qr_code`), atau login sebagai member lalu buka `/member/card`. Ingat: kode QR 5 karakter bersifat **case-sensitive**.

---

## Pengujian & Validasi Kualitas Kode

Sebelum menjalankan suite integration test API untuk pertama kali, terapkan migrasi ke database `perpus_test`:

```bash
pnpm --filter @perpus/api db:test:prepare
```

Setelah `perpus_test` siap, Anda dapat menjalankan seluruh verifikasi kualitas kode:

```bash
# Cek tipe TypeScript di seluruh workspace
pnpm typecheck

# Cek ESLint di seluruh workspace
pnpm lint

# Cek format Prettier
pnpm format:check

# Jalankan seluruh unit & integration test (shared, api, web)
pnpm test
```

Atau jalankan per paket:

```bash
pnpm --filter @perpus/shared test
pnpm --filter @perpus/api test
pnpm --filter @perpus/web test
```

---

## Cron Pengingat Manual & Mode Produksi

### Memicu Cron Pengingat Harian Secara Manual

Untuk menguji pembuatan notifikasi jatuh tempo (H-1) & keterlambatan secara idempoten pada tanggal tertentu:

```bash
# Menggunakan tanggal hari ini (Asia/Jakarta)
pnpm job:reminders

# Simulasi tanggal tertentu (format YYYY-MM-DD)
pnpm job:reminders -- --date=2026-12-15
```

### Build & Menjalankan Mode Produksi

```bash
# 1. Build berurutan (shared -> api -> web)
pnpm build

# 2. Terapkan migrasi produksi
pnpm db:deploy

# 3. Jalankan server API (dist/server.js)
pnpm --filter @perpus/api start
```

Hasil bundle frontend statis tersedia di `apps/web/dist` untuk disajikan melalui reverse proxy (Nginx / Caddy) dengan penerusan `/api` dan `/uploads` ke server backend (`PORT=3000`). Jika berada di balik reverse proxy, aktifkan `TRUST_PROXY=true` di `apps/api/.env`.

---

## Daftar Script Root (`package.json`)

| Script | Fungsi |
| :--- | :--- |
| `pnpm dev` | Menjalankan `shared` (watch), `api` (`:3000`), dan `web` (`:5173`) bersamaan |
| `pnpm build` | Mem-build `@perpus/shared`, `@perpus/api`, lalu `@perpus/web` |
| `pnpm typecheck` | Menjalankan pemeriksaan tipe TypeScript di semua paket |
| `pnpm lint` / `pnpm lint:fix` | Menjalankan ESLint (dan auto-fix) di seluruh repo |
| `pnpm format` / `pnpm format:check` | Memformat / mengecek gaya kode Prettier |
| `pnpm test` | Menjalankan seluruh test Vitest di `shared`, `api`, dan `web` |
| `pnpm db:migrate` | Menjalankan `prisma migrate dev` pada `apps/api` |
| `pnpm db:deploy` | Menerapkan migrasi tanpa interaksi (`prisma migrate deploy`) |
| `pnpm db:seed` | Menjalankan seed database idempoten (`prisma db seed`) |
| `pnpm db:reset` | Mereset database development & menjalankan ulang migrasi + seed |
| `pnpm db:studio` | Membuka antarmuka Prisma Studio untuk inspeksi database |
| `pnpm job:reminders` | Menjalankan job pengingat jatuh tempo/keterlambatan secara manual |

---

## Troubleshooting

1. **Error `permission denied to create extension "pg_trgm"` saat `pnpm db:migrate`:**
   - Ekstensi `pg_trgm` harus dibuat oleh superuser PostgreSQL. Jalankan `CREATE EXTENSION IF NOT EXISTS pg_trgm;` pada `perpus_db` dan `perpus_test` menggunakan akun `postgres` seperti pada Langkah 3.
2. **Error impor `@perpus/shared` tidak ditemukan saat menjalankan API/Web pertama kali:**
   - Jalankan `pnpm --filter @perpus/shared build` sekali sebelum `pnpm dev` atau `pnpm test` (Langkah 5).
3. **Sesi login hilang saat refresh halaman / cookie refresh token tidak terkirim:**
   - Pastikan Anda mengakses aplikasi melalui `http://localhost:5173` (proxy Vite), bukan langsung ke `http://localhost:3000`, dan nilai `CORS_ORIGIN` di `apps/api/.env` sama persis dengan origin frontend.
4. **Port `3000` atau `5173` sudah dipakai proses lain (`EADDRINUSE`):**
   - Hentikan proses yang memakai port tersebut (`lsof -i :3000` / `lsof -i :5173` di macOS/Linux) atau ubah `PORT` di `apps/api/.env` dan target proxy di `apps/web/vite.config.ts`.
5. **Kamera scanner QR (`html5-qrcode`) tidak mau terbuka saat diakses dari HP di jaringan lokal:**
   - Browser mobile mewajibkan *secure context* (`HTTPS` atau `localhost`) untuk izin kamera. Gunakan tunnel HTTPS lokal (mis. Cloudflare Tunnel / ngrok / mkcert) saat menguji kamera lewat HP, atau gunakan scanner USB HID / input manual di desktop.
6. **Cetak struk denda / label QR pada printer termal 55/58 mm terpotong:**
   - Pada dialog cetak browser, pilih ukuran kertas **58 mm** (otomatis diset oleh `@page { size: 58mm auto; margin: 0mm; }`), atur **Margins: None**, dan pastikan opsi **Scale: Default (100%)** (jangan aktifkan *Fit to page* yang mengecilkan teks).

---

Untuk rincian panduan verifikasi manual per fitur dan hasil audit, lihat **[walkthrough.md](./walkthrough.md)**.
