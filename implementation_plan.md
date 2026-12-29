# Implementation Plan — Sistem Manajemen Perpustakaan Digital (`perpus`)

> **Status:** Compacted baseline (v1.0 – v1.3.1 selesai, Fase 0–38). Rincian pelacakan fase ada di `task.md`, panduan uji ada di `walkthrough.md`, aturan kerja wajib ada di `GEMINI.md`.

| Atribut | Detail |
| :--- | :--- |
| **Sumber Kebutuhan** | `PRD.md` v1.0.0, `GEMINI.md`, `DESIGN.md` (Pustaka Aksara Design System) |
| **Arsitektur** | Monorepo TypeScript pnpm workspaces (`packages/shared`, `apps/api`, `apps/web`) |
| **Versi Terpasang** | v1.3.1 (20 fitur inti + Revisi v1.1–v1.3.1) |
| **Aturan Verifikasi** | Gunakan `typecheck`, `lint`, `format:check`, `test` — **dilarang `build`** kecuali atas instruksi eksplisit user |

---

## 1. Tech Stack & Struktur Monorepo

- **Runtime & Tooling:** Node.js ≥ 22 LTS, pnpm workspaces, PostgreSQL 18 lokal (tanpa Docker), TypeScript `~6.0.3` (`strict: true`, `noUncheckedIndexedAccess: true`), ESM penuh, ESLint 10 flat config, Prettier, Vitest + Supertest.
- **`packages/shared` (`@perpus/shared`):** Pure TS + `zod@^4.6.7` (build `tsup`). Single source of truth untuk konstanta, DTO, Zod schemas, error codes, pesan validasi Indonesia non-teknis, utilitas hari operasional, denda, dan QR. Nol dependensi framework/DB.
- **`apps/api` (`@perpus/api`):** Express 5, Prisma 7 (`@prisma/adapter-pg`, `pg`, `prisma.config.ts`, generated client di `src/generated/prisma`), `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit`, `multer`, `node-cron`, `pino`, `openai` (adapter AI OpenAI-compatible).
- **`apps/web` (`@perpus/web`):** Vue 3 (`<script setup>`), Vue Router, Pinia, Axios, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-vue-next` (nol emoji), `html5-qrcode`, `qrcode`, `html-to-image`, `chart.js` + `vue-chartjs`, `@vueuse/core`, `@fontsource/{instrument-serif,instrument-sans,jetbrains-mono}`.

```text
perpus/
├── packages/shared/src/{constants,errors,schemas,types,utils}
├── apps/api/{prisma,scripts,tests,uploads/{covers,avatars},src/{config,lib,middlewares,jobs,modules,utils}}
└── apps/web/src/{assets,components/{ui,layout,home,book,loan,qr,charts,chat},composables,constants,layouts,router,services,stores,utils,views/{public,member,admin}}
```

---

## 2. Keputusan Arsitektur & Invarian Domain (Mengikat)

| ID | Invarian / Keputusan |
| :--- | :--- |
| **D1 — Hari Operasional** | `dueDate = startDate + N hari kalender`; bila jatuh pada hari tutup (`OperatingHour.isOpen = false`) atau `Holiday` → geser maju ke hari operasional berikutnya. Overdue ⇔ `status = BORROWED` & `todayLocal > dueDate`; denda hanya menghitung hari operasional lewat jatuh tempo. |
| **D2 — Zona Waktu** | `APP_TIMEZONE=Asia/Jakarta`. Semua tanggal bisnis menggunakan string lokal `YYYY-MM-DD` dan kolom `DATE` murni. |
| **D3 — QR 5 Karakter** | Regex `^[A-Za-z0-9]{5}$`, **strict case-sensitive** (dilarang `.toUpperCase()`/`.toLowerCase()`). Unik global lintas `users.memberQrCode` & `book_copies.qrCode` memakai `pg_advisory_xact_lock` + cek batch + retry ≤ 10 ronde. Font wajib `JetBrains Mono`. |
| **D4 — Penomoran Atomik** | `loanCode` (`LN-YYYYMMDD-NNNN`) dan `receiptNumber` (`RC-YYYYMMDD-NNNN`) memakai tabel `document_counters` dengan `INSERT ... ON CONFLICT DO UPDATE ... RETURNING value`. |
| **D5 — Stok & Agregasi** | `totalCopies` & `availableCopies` dihitung *on-the-fly* (`groupBy`/filtered count, nol drift; `DAMAGED`/`LOST` dikecualikan). `averageRating` & `reviewCount` dihitung ulang atomik dalam transaksi review (mengecualikan review `isHidden = true`). |
| **D6 — Integritas Relasi** | FK `loans.bookCopyId = RESTRICT`. Hapus buku/eksemplar ditolak (`409`) bila masih ada pinjaman aktif atau riwayat pinjam. |
| **D7 — Auth & RBAC** | Access token JWT disimpan **di memori (Pinia)**, bukan `localStorage`; Refresh token 7 hari di cookie `HttpOnly, SameSite=Lax`, tersimpan di `refresh_tokens` dengan rotasi + deteksi reuse. Role `MEMBER`, `STAFF`, `ADMIN` + ownership check ketat pada seluruh route member. |
| **D8 — Query & Keamanan** | Zero N+1 (gunakan `select`, `in`, `groupBy`, CTE); paginasi server-side; `passwordHash` & `refreshTokens` tidak pernah terekspos; upload gambar whitelist `.jpg/.jpeg/.png/.webp` ≤ 2 MB + rename UUID + pembersihan file lama aman (`isInsideDirectory`); sanitasi CSV anti-formula injection (`=`, `+`, `-`, `@`). |
| **D9 — Validasi Non-Teknis** | Semua pesan validasi Zod v4 & API error diterjemahkan ke Bahasa Indonesia ramah pengguna awam via `packages/shared/src/errors/validation-messages.ts` & `apps/web/src/utils/api-error.ts`. |
| **D10 — Desain UI** | Estetika editorial *Pustaka Aksara* (terakota `#882c15`, surface krem `#fdf9f4`, Instrument Serif/Sans + JetBrains Mono), ikon eksklusif `lucide-vue-next` (0 emotikon/emoji), mobile-first `360px+` untuk Member, keyboard/QR-first untuk Staff Counter. |

---

## 3. Ringkasan Database & Modul Inti

- **Model Prisma (`apps/api/prisma/schema.prisma`):** `User` (+ `avatarUrl`, `memberQrCode`), `RefreshToken`, `Category`, `Rack`, `Book`, `BookCategory`, `BookCopy` (`qrCode`, `status`), `Loan` (`borrowedByStaffId`, `returnedByStaffId`), `Fine` (`receiptNumber`, `UNPAID/PAID/WAIVED`), `Review` (`isHidden`, `hiddenReason`, `moderatedById`), `Notification` (`referenceKey` unik untuk cron idempoten), `OperatingHour`, `Holiday`, `SystemSetting`, `AuditLog`, `DocumentCounter`.
- **Modul API (`apps/api/src/modules/`):** `auth`, `users`, `categories`, `racks`, `books`, `copies`, `qr`, `loans`, `fines`, `reviews`, `recommendations` (hybrid CTE SQL), `notifications` (+ `jobs/daily-reminders.ts`), `operating-hours`, `holidays`, `settings`, `reports` (+ CSV), `audit-logs`, `chat` (Asisten CS AI "Sastra").
- **Lapisan per Modul:** `*.routes.ts` → `*.controller.ts` → `*.service.ts` (transaksi & aturan domain) → `*.repository.ts` (Prisma/SQL).

---

## 4. Riwayat Revisi Terimplementasi

### v1.0 — Baseline MVP (Fase 0–17, Selesai)
Implementasi end-to-end 20 fitur `PRD.md` §1.2: auth & kartu digital QR, katalog + cover + label cetak A4, sirkulasi counter 3 metode QR (kamera `html5-qrcode`, USB HID, manual), denda hari operasional + struk + waive, ulasan + moderasi, rekomendasi hybrid, notifikasi in-app + cron idempoten, dashboard KPI, laporan + ekspor CSV, audit trail, dan pengaturan dinamis.

### v1.1 — Perbaikan Bug, Validasi Non-Teknis, CSV & Foto Profil (Fase 18–23, Selesai)
1. **Isolasi Cetak Nota Denda:** Prop `printOnly` pada `BaseModal.vue` (`has-print-only-modal` di `document.body`) agar cetak struk di `/admin/fines` hanya mencetak nota tanpa merusak cetak label QR A4.
2. **Dropdown Lengkap (`?all=true`):** Dukungan `all=true` di `/api/categories` dan `/api/racks` (memperbaiki 400 Bad Request di `/admin/books/new`).
3. **Skema Opsional & Wajib:** Field opsional (`description`, dll.) menerima `null`/`""`; `location` pada rak wajib diisi (`"Lokasi fisik rak wajib diisi"`).
4. **Kartu Member:** Menghapus label `(CASE-SENSITIVE)` dari tampilan & ekspor PNG `/member/card` (kode QR tetap case-sensitive di sistem).
5. **Pesan Validasi Non-Teknis:** Custom Zod v4 error map + humanizer Bahasa Indonesia di `@perpus/shared` dan `apps/web`.
6. **Format Laporan CSV:** Header metadata perpustakaan, periode, waktu ekspor WIB, nomor urut, format tanggal Indonesia, kode pinjam pada laporan denda, nilai kosong `—`, dan blok ringkasan total (seluruh sel disanitasi anti-formula injection).
7. **Upload Foto Profil (`avatarUrl`):** Migrasi kolom `users.avatar_url`, endpoint `PUT/DELETE /api/auth/me/avatar` (multer ≤ 2 MB, rename UUID, hapus file lama aman), komponen `UserAvatar.vue`, dan integrasi di Profil, Navbar, Kartu Digital, Master Users, dan Counter.

### v1.2 — Animasi Buku Terbuka & Kutipan Sastra Hero Beranda (Fase 24–26, Selesai)
- Mengganti gambar hero eksternal di `HomeView.vue` dengan `HeroOpenBook.vue` + `constants/hero-quotes.ts`.
- Animasi 3D CSS buku terbuka otomatis (`perspective: 1100px`, `data-book-open="true"`), pendar cahaya kertas hangat, kata literasi & partikel melayang, kartu kutipan dengan transisi `quote-rise`, balik halaman interaktif (klik buku/dots/tombol *"Kutipan berikutnya"*), auto-rotasi 6,5 detik (jeda saat hover/focus, cleanup timer di `onBeforeUnmount`), dukungan `prefers-reduced-motion: reduce`, responsif `360px+`.

### v1.3 — Asisten CS AI "Sastra" (Agentic RAG via Tool Calling, OpenAI-Compatible) (Fase 27–36, Selesai)
- **Arsitektur:** Agentic RAG *read-only* & *stateless* (tanpa migrasi DB/pgvector) memakai SDK `openai` dengan `AI_BASE_URL` kustom (default Gemini `gemini-2.5-flash`; kompatibel OpenAI, Groq, DeepSeek, OpenRouter, Ollama).
- **Saklar Operasional Admin:** Setting `ai_chat_enabled` di `system_settings` (default `false`), dikelola di `SettingsView.vue` (kartu *"Asisten CS AI — Sastra"* + status konfigurasi server + tombol *"Uji Koneksi"*). `AI_API_KEY` tetap hanya di `.env` server; aktivasi tanpa konfigurasi ditolak `422 AI_NOT_CONFIGURED`.
- **Fallback Non-Teknis Baku:** Seluruh kegagalan AI (nonaktif, belum dikonfigurasi, timeout, provider error/down, kuota/429, rate limit) selalu membalas `CHAT_BUSY_MESSAGE`: **"Pustakawan sedang sibuk, mohon coba beberapa saat lagi."** (detail teknis hanya di log server).
- **8 Tool Real-Time (Zero N+1, Tanpa PII):**
  - *Publik:* `search_books`, `get_book_detail`, `list_categories`, `get_library_schedule`, `get_library_rules`.
  - *Member (`role === 'MEMBER'`, `memberId` dari JWT):* `get_my_active_loans`, `get_my_fines`, `get_my_borrow_eligibility`.
- **Endpoint:** `GET /api/chat/status`, `POST /api/chat` (`authenticateIfPresent` + `chatLimiter`), `GET /api/chat/admin-status` (`ADMIN`), `POST /api/chat/health-check` (`ADMIN`, limiter 5×/menit).
- **Frontend:** `chat.api.ts`, Pinia store `chatAssistant.ts` (`sessionStorage` per user/guest, reset saat ganti user, riwayat maks 12 pesan non-busy), widget `ChatAssistantWidget.vue` + `ChatMessageBubble.vue` (teks polos tanpa `v-html`) + `ChatBookCard.vue` + `ChatSuggestionChips.vue` di `PublicLayout` & `MemberLayout`.

### v1.3.1 — Preservasi `extra_content` (`thought_signature`) Gemini OpenAI-Compatible (Fase 37–38, Selesai)
- **Akar Masalah:** Model berpikir Gemini (`gemini-2.5-flash`) mengembalikan `extra_content.google.thought_signature` pada `tool_calls` (dan `message`) di putaran 1 dan menolak putaran 2 (`400 INVALID_ARGUMENT`) bila field tersebut tidak dikirim kembali.
- **Solusi:** Menambahkan `AiExtraContent = Record<string, unknown>` dan `extraContent?` pada `AiToolCall`, `AiCompletion`, dan `AiMessage (assistant)` di `apps/api/src/lib/ai-client.ts`, mengekstrak & meneruskan ulang `extra_content` hanya bila ada (zero `any`, tetap 100% kompatibel dengan OpenAI/Ollama, tidak bocor ke `ChatReplyDto`/log), serta meneruskannya di loop tool calling `chat.service.ts`.

---

## 5. Revisi v1.4 — Struk Termal 55/58 mm, Perbaikan Cetak QR Eksemplar & Perapian Format Ekspor CSV (24 Desember 2026)

### 5.1 Analisis Akar Masalah (*Root Cause Analysis*)

| # | Keluhan User | Akar Masalah Teknis di Codebase |
| :-: | :--- | :--- |
| **1** | Struk pembayaran denda memakai printer termal (kertas 55/58 mm) | 1. `FineReceiptModal.vue` masih memakai `print:w-[80mm]` tanpa deklarasi `@page` ukuran termal, sehingga browser memakai kertas default A4/Letter dengan margin besar yang merusak skala atau memotong tepi kanan pada kertas **55/58 mm** (*printable width* efektif kertas 55–58 mm adalah **48 mm**).<br>2. Baris horizontal `flex justify-between` dengan ukuran font layar (`12px–24px`) dan badge berwarna `QrCodeText` terlalu sempit/bertabrakan pada lebar 48 mm serta kurang kontras pada kepala cetak *direct thermal* hitam-putih.<br>3. Aturan `@page { size: A4; margin: 8mm; }` statis di `PrintLabelGrid.vue` berlaku global di CSS (karena `@page` tidak di-scope oleh Vue `scoped`) sehingga berpotensi menimpa halaman cetak lain dalam sesi SPA yang sama. |
| **2** | Belum bisa cetak QR buku (eksemplar) | 1. **Bug Fatal Mismatch Kontrak API ↔ Frontend:** `POST /api/copies/print-labels` (`copies.service.ts` & `copies.controller.ts`) mengembalikan objek `{ libraryName, labels: PrintLabelDto[] }`, tetapi `copiesApi.getPrintLabels()` (`apps/web/src/services/copies.api.ts`) mengetikkan respons sebagai `ApiSuccess<PrintLabelDto[]>` dan mengembalikan `data.data` secara langsung. Akibatnya di `PrintLabelsView.vue`, `labels.value` berisi objek (bukan array), `labels.length` bernilai `undefined`, grid label kosong (`pages = []`), dan tombol **"Menyiapkan QR..."** terkunci `disabled` selamanya.<br>2. **Hambatan UX di `BookManageView.vue`:** Belum ada tombol cetak QR 1-klik per baris eksemplar maupun tombol cetak langsung pada banner eksemplar yang baru ditambahkan; selain itu `window.open(..., '_blank')` memutus riwayat tombol *Kembali* ke halaman detail buku. |
| **3** | Ekspor CSV masih belum rapi, perlu heading tabel & format mudah dibaca | 1. **Ragged CSV (Jumlah Kolom Tidak Konsisten):** `toCsvReport` (`apps/api/src/utils/csv.ts`) menghasilkan jumlah kolom berbeda-beda tiap baris (judul 1 kolom, metadata 2 kolom, baris kosong 0 kolom, tabel utama 14 kolom, ringkasan 2/4 kolom), sehingga garis grid di spreadsheet / CSV viewer tampak belang dan tidak rapi.<br>2. **Heading Seksi & Heading Kolom Tabel Belum Lengkap:** Blok Informasi Laporan tidak memiliki header kolom; blok Tabel Utama tidak memiliki judul seksi pembuka maupun baris footer `TOTAL` (serta menggantung kosong jika 0 data); blok Ringkasan Laporan Peminjaman tidak memiliki heading kolom tabel sama sekali dan belum memisahkan pinjaman aktif yang sudah terlambat (*overdue*).<br>3. **Angka Dibungkus Tanda Kutip (`"1"`, `"21000"`):** `formatCsvField` membungkus tipe `number` dengan tanda kutip ganda sehingga Excel/Sheets membacanya sebagai teks rata kiri (*Number stored as text*), bukan tipe numerik asli rata kanan yang siap dijumlahkan (`SUM`). |

---

### 5.2 Spesifikasi Teknis per Lapisan Monorepo

#### A. `packages/shared` — Kontrak Resmi Cetak Label QR
- **`packages/shared/src/types/catalog.ts`** & **`packages/shared/src/index.ts`**:
  - Tambahkan kontrak `PrintLabelsResponseDto`:
    ```ts
    export interface PrintLabelsResponseDto {
      libraryName: string;
      labels: PrintLabelDto[];
    }
    ```
  - Digunakan bersama oleh `apps/api/src/modules/copies/copies.service.ts` (menggantikan interface lokal `PrintLabelsResult`) dan `apps/web/src/services/copies.api.ts` agar tipe API ↔ Web tersinkronisasi penuh.

#### B. `apps/web` — Manajemen `@page` Dinamis, Struk Termal 55/58 mm & Alur Cetak QR Eksemplar
1. **Composable Isolasi `@page` Dinamis (`apps/web/src/composables/usePrintPageStyle.ts` — baru):**
   - Menyuntikkan `<style data-perpus-print-page="<id>">@page { ... }</style>` ke akhir `document.head` **hanya selama** permukaan cetak aktif (`active === true`), dan menghapusnya segera saat `active === false` atau `onBeforeUnmount`.
   - Menjamin **nol polusi `@page` global** antar fitur: struk denda selalu memakai `58mm auto` saat modal terbuka, dan halaman cetak label memakai `A4` (atau `58mm auto` bila memilih mode label termal) hanya saat berada di `/admin/print-labels`.

2. **Struk Pembayaran Denda Termal 55/58 mm (`FineReceiptModal.vue` & `assets/main.css`):**
   - **Ukuran Kertas & Area Cetak Aman:**
     - Saat `props.open === true`, aktifkan `@page { size: 58mm auto; margin: 0mm; }` melalui `usePrintPageStyle`.
     - Di `main.css` (`@media print`), pastikan `html:has(body.has-print-only-modal), body.has-print-only-modal` memiliki `margin: 0 !important; padding: 0 !important; width: 58mm !important; background: #ffffff !important;`.
     - Kontainer struk saat print berukuran `width: 54mm; max-width: 100%; padding: 2.5mm 3mm; margin: 0;` → menghasilkan **lebar konten bersih `48mm`**, yang merupakan standar *printable width* universal untuk printer termal kertas **55 mm** maupun **58 mm** (tidak ada huruf terpotong di tepi kiri/kanan).
   - **Tata Letak & Tipografi Monokrom Termal:**
     - Pratinjau di dalam modal dibuat *WYSIWYG* menyerupai kertas struk (`max-w-[260px] mx-auto`) dengan badge info ukuran `"Kertas Termal 55/58 mm"` di footer modal.
     - Saat `@media print`: warna murni `#000000` di atas `#FFFFFF`, tanpa border luar kotak (hanya garis pemisah horizontal `1px dashed #000000`), ukuran huruf kompak tajam (`8pt–10pt`, judul perpustakaan `11pt` tebal, angka `tabular-nums` & kode `JetBrains Mono`):
       1. **Kop Tengah:** Nama Perpustakaan (tebal), Alamat Perpustakaan (`7.5pt`, wrap rapi), garis putus-putus, label `BUKTI PEMBAYARAN DENDA`, dan `No. Struk: RC-YYYYMMDD-NNNN`.
       2. **Info Transaksi (2 kolom ringkas / wrap aman):** `Tgl Bayar` (`dd MMM yyyy HH:mm`), `Kode Pinjam`, `Anggota` (nama + kode QR *case-sensitive* `[xxxxx]` dengan `JetBrains Mono` hitam tegas tanpa background abu-abu), dan `Kasir/Petugas`.
       3. **Detail Buku & Denda (Stacked vertikal lebar penuh 48 mm):** Label `Judul Buku:` diikuti judul penuh multi-baris (tidak terjepit kolom kanan), diikuti baris `Jenis Denda` (`Keterlambatan (N hr)` / `Buku Rusak` / `Buku Hilang`).
       4. **Total Pembayaran:** Garis putus-putus ganda, baris `TOTAL DIBAYAR` + nominal `Rp ...` tebal (`10.5pt`) + baris status `STATUS: LUNAS (TUNAI)`.
       5. **Footer Struk:** `"Terima kasih. Simpan struk ini sebagai bukti pembayaran yang sah."` + spasi bawah `4mm` untuk sobekan kertas (*tear-off*).

3. **Perbaikan Cetak QR Buku / Eksemplar (`copies.api.ts`, `QrImage.vue`, `PrintLabelGrid.vue`, `PrintLabelsView.vue`, `BookManageView.vue`, `BooksListView.vue`):**
   - **`copies.api.ts`:** Perbaiki `getPrintLabels(copyIds)` memakai `ApiSuccess<PrintLabelsResponseDto>` dan mengembalikan `data.data.labels` (dengan fallback aman bila array).
   - **`QrImage.vue`:** Tambahkan prop opsional `compact?: boolean` (padding `p-1` hemat ruang untuk stiker label) dan emit `settled` / `ready` termasuk saat error agar tombol cetak tidak pernah macet selamanya.
   - **`PrintLabelGrid.vue` & `PrintLabelsView.vue`:**
     - Ganti counter `readyCount` dengan `Set<string>` berbasis `copyId` (direset saat daftar `labels` atau `paperMode` berubah) sehingga bebas bug *overcount*/*undercount*.
     - Hapus `@page` statis dari `PrintLabelGrid.vue` dan pindahkan ke `usePrintPageStyle` di `PrintLabelsView.vue` dengan **2 pilihan format kertas** di toolbar pratinjau:
       - **Stiker A4 (Grid 3×8 — 24 label/halaman)** *(default)*: `@page { size: A4; margin: 8mm; }`, ukuran sel `63.5mm × 33.9mm`, QR `74px` kontras hitam-putih penuh, kode QR `JetBrains Mono` `13pt` *case-sensitive*, judul buku 2 baris, kode rak & nama perpustakaan.
       - **Label Termal 55/58 mm (1 Kolom Gulung)**: `@page { size: 58mm auto; margin: 0mm; }`, lebar kontainer `54mm` (area cetak `48mm`, `break-inside: avoid`, garis potong putus-putus antar stiker) — memungkinkan perpustakaan mencetak stiker QR eksemplar langsung pada printer termal 55/58 mm yang sama!
     - Perbaiki tombol **"Kembali"** di `PrintLabelsView.vue`: baca query `from` (hanya path internal yang diawali `/admin/`) sehingga kembali tepat ke halaman `/admin/books/:id` asal.
   - **`BookManageView.vue` & `BooksListView.vue`:**
     - Tambahkan tombol **"Cetak QR"** (ikon `Printer`) langsung pada kolom `Aksi` tiap baris eksemplar (cetak 1 eksemplar tanpa harus mencentang checkbox).
     - Tambahkan tombol **"Cetak QR Baru"** langsung di dalam *Banner Eksemplar Baru Dibuat* (`newlyCreatedCopies`).
     - Tambahkan tombol **"Cetak Halaman Ini"** di samping **"Cetak Terpilih (N)"** dan gunakan navigasi SPA `router.push({ name: 'admin-print-labels', query: { ids: ..., from: route.fullPath } })` (instan, bebas popup-blocker, tanpa rotasi refresh-token ganda antar-tab).
     - Di `BooksListView.vue`, perjelas label tombol aksi baris buku dari `Eksemplar` menjadi `Eksemplar & QR`.

#### C. `apps/api` — Format Ekspor CSV Multi-Seksi, Heading Tabel Lengkap & Grid Persegi
1. **Upgrade Builder `apps/api/src/utils/csv.ts`:**
   - **Tipe Numerik Asli:** Pada `formatCsvField(value)`, jika `typeof value === 'number' && Number.isFinite(value)`, tulis sebagai literal angka tanpa tanda kutip (`0`, `1`, `12000`) agar otomatis dikenali sebagai angka rata kanan oleh Excel, Google Sheets, LibreOffice, dan Numbers. Semua nilai string tetap di-quote RFC 4180 dan disanitasi dengan `sanitizeCsvCell` (`^[=+\-@\t\r]` → prefix `'`).
   - **Grid Persegi Seragam (*Strict Rectangular RFC 4180 Grid*):** Setiap baris di dalam file CSV (judul, pemisah kosong, banner seksi, heading tabel, baris metadata, baris ringkasan, baris data, dan baris footer total) otomatis di-*pad* dengan `""` hingga tepat memiliki `totalColumns = Math.max(columns.length, 4)` kolom — menghasilkan tabel yang 100% rata dan bersih di semua spreadsheet dan CSV table viewer.
   - **Struktur `CsvReportOptions<T>` Baru yang Kaya Heading Tabel:**
     - Kop Dokumen: `title` (baris 1) & `subtitle` (baris 2: nama & alamat perpustakaan).
     - Seksi `[A] INFORMASI LAPORAN`: banner seksi + **heading kolom tabel** `["Parameter Laporan", "Keterangan"]` + baris-baris `metadataRows`.
     - Seksi `[B] RINGKASAN REKAPITULASI`: banner seksi (`summaryTitle`) + **heading kolom tabel** (`summaryHeaders`) + baris-baris `summaryRows`.
     - Seksi `[C] TABEL RINCIAN DATA`: banner seksi (`dataSectionTitle`) + **heading kolom tabel utama** (`columns[].header`) + baris data (`rows`), dilengkapi:
       - Baris informasi eksplisit `emptyMessage` bila `rows.length === 0` (mis. `"Tidak ada data transaksi pada periode dan filter yang dipilih"`).
       - Baris **`footerRow` (`TOTAL`)** di kaki tabel utama bila `rows.length > 0` yang sejajar langsung dengan kolom-kolom tabel.

2. **Pembaruan Laporan di `apps/api/src/modules/reports/reports.service.ts`:**
   - **Laporan Peminjaman (`exportLoanReportCsv`):**
     - Metadata lengkap: Nama Perpustakaan, Alamat Perpustakaan, Periode Laporan, Filter Status, Filter Petugas, Jumlah Data Tereksport (+ catatan peringatan bila `truncated > 50.000`), dan Waktu Ekspor WIB.
     - Tabel Ringkasan (`[B] RINGKASAN REKAPITULASI PEMINJAMAN`) dengan heading kolom `["Kategori Status Pinjaman", "Jumlah Transaksi", "Persentase (%)", "Keterangan"]`:
       1. *Sedang Dipinjam (Dalam Masa Pinjam)*
       2. *Sedang Dipinjam (Terlambat / Overdue)* — dihitung akurat terhadap `todayLocal > dueDate`
       3. *Sudah Dikembalikan*
       4. *Total Seluruh Transaksi*
     - Tabel Utama (`[C] DAFTAR RINCIAN TRANSAKSI PEMINJAMAN`, 15 kolom ber-heading jelas):
       `No.`, `Kode Pinjam`, `Tgl. Pinjam`, `Tgl. Jatuh Tempo`, `Tgl. Kembali`, `Status Pinjaman`, `Status Ketepatan`, `Nama Anggota`, `Kode QR Anggota`, `Judul Buku`, `Kode QR Eksemplar`, `Kondisi Pengembalian`, `Jml. Perpanjangan`, `Petugas Peminjaman`, `Petugas Pengembalian` + baris footer `TOTAL` (jumlah transaksi & total perpanjangan).
   - **Laporan Denda (`exportFineReportCsv`):**
     - Tambahkan `memberQrCode: true` pada `fineReportSelect.member.select` (1 select ringan, nol N+1).
     - Tabel Ringkasan (`[B] RINGKASAN DENDA & PENDAPATAN`) dengan heading kolom `["Kategori Status Denda", "Jumlah Transaksi", "Total Nominal (Rp)", "Nominal Terformat"]`:
       *Denda Lunas (Pendapatan Diterima)*, *Denda Belum Lunas (Tunggakan)*, *Denda Dibebaskan (Waived)*, dan *Total Keseluruhan*.
     - Tabel Utama (`[C] DAFTAR RINCIAN TRANSAKSI DENDA`, 15 kolom ber-heading jelas):
       `No.`, `No. Struk`, `Kode Pinjam`, `Tgl. Denda`, `Nama Anggota`, `Kode QR Anggota`, `Judul Buku`, `Jenis Denda`, `Hari Terlambat`, `Nominal Denda (Rp)`, `Nominal Terformat`, `Status Pembayaran`, `Tgl. Pelunasan`, `Petugas Pemroses`, `Alasan Pembebasan` + baris footer `TOTAL` (menjumlahkan total `Hari Terlambat`, angka `Nominal Denda (Rp)`, dan `Nominal Terformat`).

---

### 5.3 Keamanan, Edge Cases & Rencana Verifikasi (Tanpa `build`)

- **Keamanan CSV:** Seluruh sel teks (judul, alamat/nama perpustakaan dari DB, nama anggota, judul buku, alasan pembebasan, filter) tetap melewati `sanitizeCsvCell` (`=`, `+`, `-`, `@`, `\t`, `\r` → `'`); karakter `"` di-escape `""`; angka diperiksa `Number.isFinite`.
- **Invarian QR Case-Sensitivity:** Kode QR 5 karakter pada struk termal, stiker QR A4/termal, dan kolom CSV ditampilkan apa adanya tanpa `.toUpperCase()` / `.toLowerCase()`.
- **Isolasi Print CSS:** Membuka lalu menutup `FineReceiptModal`, atau berpindah dari `/admin/fines` ke `/admin/print-labels`, tidak meninggalkan `<style data-perpus-print-page>` yatim di `document.head` maupun class `has-print-only-modal` di `document.body`.
- **Verifikasi Otomatis (tanpa `build`):**
  - `pnpm --filter @perpus/shared typecheck && pnpm --filter @perpus/shared test`
  - `pnpm --filter @perpus/api typecheck && pnpm --filter @perpus/api lint && pnpm --filter @perpus/api test` (termasuk `csv.test.ts` & `reports.test.ts`)
  - `pnpm --filter @perpus/web typecheck && pnpm --filter @perpus/web lint && pnpm --filter @perpus/web test` (unit test baru untuk `FineReceiptModal`, `PrintLabelGrid`/`copiesApi.getPrintLabels`, dan `usePrintPageStyle`)
  - `pnpm format:check`

### 5.4 Pemetaan Fase Eksekusi Revisi v1.4 (Detail di `task.md`)

| Fase | Fokus Utama | Gate Kelulusan Fase |
| :--- | :--- | :--- |
| **Fase 39** | Kontrak `PrintLabelsResponseDto` (`@perpus/shared`) + Perbaikan Cetak QR Eksemplar (`copies.api`, `usePrintPageStyle`, `PrintLabelGrid`, `PrintLabelsView`, `BookManageView`, `BooksListView`) + Unit Test | `typecheck`, `lint`, `test` di `shared`, `api`, `web` hijau; pratinjau & cetak QR A4/Termal berfungsi |
| **Fase 40** | Struk Pembayaran Denda Termal 55/58 mm (`FineReceiptModal.vue`, `main.css`, `@page 58mm auto`, area cetak 48 mm) + Unit Test | `typecheck`, `lint`, `test` web hijau; `@page` 58mm terisolasi saat modal buka & bersih saat tutup |
| **Fase 41** | Perapian Ekspor CSV Multi-Seksi, Heading Tabel Lengkap, Grid Persegi & Tipe Numerik (`csv.ts`, `reports.service.ts`) + Unit & Integration Test | `csv.test.ts` & `reports.test.ts` hijau; setiap baris CSV memiliki jumlah kolom seragam & heading tabel lengkap |
| **Fase 42** | Bug Audit (`perpus-bug-audit`), Verifikasi Menyeluruh Tanpa `build` & Dokumentasi `walkthrough.md` | `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` lulus 100%; `walkthrough.md` terbarui |

---

## 6. Revisi v1.4.1 — Dokumentasi Instalasi & Setup Lengkap di `README.md` (29 Desember 2026)

### 6.1 Tujuan & Latar Belakang
- File `README.md` saat ini masih berupa draf awal (38 baris) dari Fase 1 yang belum mencakup langkah pembuatan database PostgreSQL (`perpus_db` & `perpus_test` beserta ekstensi `pg_trgm`), panduan konfigurasi `.env` lengkap (termasuk Asisten CS AI **Sastra**), urutan build awal `@perpus/shared` + generate Prisma Client + migrasi + seeding, tabel akun seed bawaan, cara menyiapkan database pengujian (`perpus_test`), eksekusi cron manual, hingga troubleshooting operasional.
- Tujuan revisi ini adalah menulis ulang `README.md` secara komprehensif, berurutan, dan siap pakai agar pengembang atau operator baru dapat memasang dan menjalankan proyek dari nol (macOS, Linux, maupun Windows) tanpa hambatan.

### 6.2 Berkas Terdampak
- `README.md` (root) — penulisan ulang dokumentasi instalasi, konfigurasi, operasional, pengujian, dan troubleshooting yang 100% sinkron dengan `package.json`, `apps/api/package.json`, `apps/web/package.json`, `apps/api/.env.example`, `apps/web/.env.example`, `apps/api/prisma/seed-data/users.ts`, dan `apps/api/scripts/`.
- `walkthrough.md` (root) — penambahan catatan verifikasi dokumentasi Revisi v1.4.1.

*(Tidak ada perubahan pada kode aplikasi, skema database, ataupun dependensi.)*

### 6.3 Struktur Konten `README.md`
1. **Gambaran Umum & Fitur Utama:** Ringkasan kapabilitas sistem (20 fitur inti perpustakaan, QR 5 karakter *case-sensitive*, cetak label QR A4/Termal 55–58 mm, struk denda termal 55/58 mm, ekspor CSV terstruktur, upload foto profil, dan Asisten CS AI **Sastra**).
2. **Struktur Monorepo & Tech Stack:** Ringkasan `packages/shared`, `apps/api`, `apps/web`, dan tooling root sesuai versi aktual `package.json`.
3. **Prasyarat Sistem:** Node.js ≥ 22 LTS, `pnpm` 12 (via Corepack/npm), dan PostgreSQL 18 lokal (tanpa Docker) — mencakup petunjuk singkat instalasi di macOS (Postgres.app / Homebrew), Linux (Ubuntu/Debian), dan Windows.
4. **Panduan Instalasi & Setup Berurutan (Langkah 1–9):**
   - **Langkah 1:** Clone repositori & masuk ke folder proyek.
   - **Langkah 2:** Instal dependensi workspace (`pnpm install`).
   - **Langkah 3:** Persiapkan role (`perpus`), database utama (`perpus_db`), database test (`perpus_test`), dan ekstensi `pg_trgm` di PostgreSQL lokal (skrip SQL `psql` siap salin).
   - **Langkah 4:** Salin dan isi file lingkungan (`apps/api/.env` & `apps/web/.env`), generate `JWT_ACCESS_SECRET` minimal 32 karakter (`openssl rand -base64 48`), lengkap dengan tabel penjelasan variabel lingkungan (termasuk opsi provider AI **Sastra**: Gemini, OpenAI, dan Ollama lokal).
   - **Langkah 5:** Build awal paket shared & generate Prisma Client (`pnpm --filter @perpus/shared build` & `pnpm --filter @perpus/api db:generate`).
   - **Langkah 6:** Jalankan migrasi database utama (`pnpm db:migrate` untuk dev / `pnpm db:deploy` untuk produksi).
   - **Langkah 7:** Jalankan seeding data awal (`pnpm db:seed`) beserta informasi tabel kredensial & QR yang otomatis dicetak ke terminal.
   - **Langkah 8:** Jalankan aplikasi mode development (`pnpm dev`), cek URL Frontend (`http://localhost:5173`), Health API (`http://localhost:3000/api/health`), dan Prisma Studio (`pnpm db:studio`).
   - **Langkah 9 (Opsional):** Mengaktifkan dan menguji koneksi Asisten CS AI **Sastra** di `/admin/settings`.
5. **Daftar Akun Seed Bawaan:** Tabel lengkap Role, Email, Password, Status, dan keterangan seluruh 8 akun seed (`admin@perpus.local`, `staff@perpus.local`, `member1`–`member6@perpus.local`).
6. **Menjalankan Pengujian & Validasi Kualitas Kode:** Persiapan DB test (`pnpm --filter @perpus/api db:test:prepare`), perintah `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, dan `pnpm test`.
7. **Cron Pengingat Manual & Deployment Produksi:** Perintah `pnpm job:reminders -- --date=YYYY-MM-DD`, alur `pnpm build`, `pnpm db:deploy`, dan `pnpm --filter @perpus/api start`.
8. **Referensi Script Root & Troubleshooting:** Tabel semua script di root `package.json` + solusi kendala umum (`pg_trgm` permission, cookie refresh token wajib lewat proxy Vite port 5173, port 3000/5173 bentrok, `@perpus/shared/dist` belum terkompilasi, akses kamera QR di perangkat mobile, dan pengaturan cetak printer termal 55/58 mm).

### 6.4 Pemetaan Fase Eksekusi (Detail di `task.md`)

| Fase | Fokus Utama | Gate Kelulusan Fase |
| :--- | :--- | :--- |
| **Fase 43** | Penulisan ulang `README.md` secara detail, berurutan, dan sinkron dengan codebase aktual | Seluruh perintah, path, env var, dan kredensial seed terverifikasi akurat |
| **Fase 44** | Audit akurasi dokumentasi, cek format Prettier (`pnpm format:check`), dan pembaruan `walkthrough.md` | `pnpm format:check` hijau (tanpa `build`); `task.md` & `walkthrough.md` terbarui |
