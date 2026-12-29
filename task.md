# Task Breakdown — Sistem Manajemen Perpustakaan Digital (`perpus`)

> **Status:** Compacted tracker (Fase 0–38 selesai 100%). Rujukan arsitektur: `implementation_plan.md` · Panduan uji: `walkthrough.md`.
> **Aturan Wajib (`GEMINI.md`):** Plan → Task → **STOP/Tunggu Instruksi User** → Eksekusi → Bug Audit (`perpus-bug-audit`) → `walkthrough.md`. **Dilarang menjalankan `build`** kecuali atas instruksi eksplisit user.
> **Legenda:** `[ ]` Belum mulai · `[/]` Sedang dikerjakan · `[x]` Selesai & lulus gate.

---

## Ringkasan Progres Terverifikasi (Fase 0–38)

### v1.0 — Baseline MVP (20 Fitur PRD §1.2)
| Fase | Fokus Utama | Status |
| :--- | :--- | :---: |
| **Fase 0–1** | Persiapan PostgreSQL 18 lokal, fondasi monorepo pnpm, TS strict, ESLint 10, Prettier, Vitest | [x] |
| **Fase 2** | `packages/shared` (konstanta, DTO, Zod v4 schemas, utilitas hari operasional, denda, QR case-sensitive) | [x] |
| **Fase 3** | Prisma 7 schema, migrasi SQL kustom, seed idempoten (`users`, katalog, jadwal, libur, skenario) | [x] |
| **Fase 4** | Kerangka API Express 5, middleware (`authenticate`, `requireRole`, `validate`, `rate-limit`, `error-handler`), test harness | [x] |
| **Fase 5** | Backend Auth (JWT + refresh token rotasi), Users, Settings, Jam Operasional, Hari Libur, Audit Logs | [x] |
| **Fase 6** | Backend Katalog: Kategori, Rak, Buku, Eksemplar (QR unik global), Upload Cover, Data Label QR | [x] |
| **Fase 7** | Backend Sirkulasi Inti: Smart QR Lookup, Pinjam (transaksi atomik), Kembali, Perpanjang, Denda & Waive | [x] |
| **Fase 8** | Backend Ulasan & Moderasi, Rekomendasi Hybrid (SQL CTE), Notifikasi In-App & Cron Idempoten | [x] |
| **Fase 9** | Backend Dashboard KPI, Laporan Peminjaman & Denda, Ekspor CSV anti-formula injection | [x] |
| **Fase 10–12** | Frontend `apps/web` fondasi (Design System Pustaka Aksara), Halaman Publik, Auth, Portal Member & Kartu Digital QR | [x] |
| **Fase 13** | Frontend Counter Petugas (Pinjam & Kembali: kamera `html5-qrcode`, USB HID, manual autocomplete) | [x] |
| **Fase 14–15** | Frontend Admin: Master Buku/Kategori/Rak/User, Operasional, Pengaturan, Cetak Label A4, Dashboard, Laporan & Audit | [x] |
| **Fase 16–17** | Post-Coding Bug Audit (`perpus-bug-audit`), `README.md`, `walkthrough.md` & verifikasi penuh | [x] |

### v1.1 — Bug Fixes, Validasi Non-Teknis, Format CSV & Foto Profil
| Fase | Fokus Utama | Status |
| :--- | :--- | :---: |
| **Fase 18** | Pesan validasi non-teknis Zod v4 (`@perpus/shared`), `?all=true` query schema, optional nullable, rak `location` wajib | [x] |
| **Fase 19** | Perbaikan endpoint categories/racks, pesan validasi API ramah awam, format CSV terstruktur (metadata + ringkasan) | [x] |
| **Fase 20** | Migrasi `users.avatar_url`, endpoint `PUT/DELETE /api/auth/me/avatar` (multer ≤ 2 MB, cleanup aman) | [x] |
| **Fase 21** | Isolasi cetak nota denda (`BaseModal` `printOnly`), perbaikan form Kategori/Rak/Buku, hapus `(CASE-SENSITIVE)` di Kartu Member | [x] |
| **Fase 22** | Komponen `UserAvatar.vue`, upload/hapus foto di `/profile`, integrasi avatar di Navbar, Kartu Digital, Master Users & Counter | [x] |
| **Fase 23** | Bug audit `perpus-bug-audit`, regresi penuh monorepo & dokumentasi Revisi v1.1 di `walkthrough.md` | [x] |

### v1.2 — Animasi Buku Terbuka & Kutipan Sastra Hero Beranda
| Fase | Fokus Utama | Status |
| :--- | :--- | :---: |
| **Fase 24** | Data kutipan & efek literasi (`constants/hero-quotes.ts`) + komponen 3D buku terbuka (`HeroOpenBook.vue`) | [x] |
| **Fase 25** | Integrasi `<HeroOpenBook>` ke `HomeView.vue` (hapus gambar eksternal rusak) + 3 unit test di `ui-kit.test.ts` | [x] |
| **Fase 26** | Bug audit (`360px` polish, timer cleanup, 0 emoji), verifikasi web tanpa `build`, dokumentasi Revisi v1.2 di `walkthrough.md` | [x] |

### v1.3 & v1.3.1 — Asisten CS AI "Sastra" (Agentic RAG OpenAI-Compatible)
| Fase | Fokus Utama | Status |
| :--- | :--- | :---: |
| **Fase 27** | Kontrak `@perpus/shared`: konstanta Sastra & `CHAT_BUSY_MESSAGE`, setting `ai_chat_enabled`, Zod chat, DTO & error codes | [x] |
| **Fase 28** | Env AI (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, dll.), SDK `openai`, adapter `ai-client.ts` + `AiUnavailableError` | [x] |
| **Fase 29** | Backend saklar Admin `ai_chat_enabled` di `settings.service.ts` (tolak `422` bila belum dikonfigurasi) & seed idempoten | [x] |
| **Fase 30** | Repository chat (zero N+1, tanpa PII) & 5 tool publik (`search_books`, `get_book_detail`, `list_categories`, `get_library_schedule`, `get_library_rules`) | [x] |
| **Fase 31** | 3 tool member (`get_my_active_loans`, `get_my_fines`, `get_my_borrow_eligibility`) + isolasi kepemilikan JWT | [x] |
| **Fase 32** | Orkestrator `chat.service.ts`, persona Sastra, fallback busy terpusat, `authenticateIfPresent`, `chatLimiter`, endpoint publik & admin | [x] |
| **Fase 33** | Frontend `chat.api.ts` & Pinia store `chatAssistant.ts` (`sessionStorage` per user, fallback lokal busy, reset ganti user) | [x] |
| **Fase 34** | Komponen widget Sastra (`ChatAssistantWidget`, `ChatMessageBubble` tanpa `v-html`, `ChatBookCard`, `ChatSuggestionChips`) di `PublicLayout` & `MemberLayout` | [x] |
| **Fase 35** | Kartu *"Asisten CS AI — Sastra"* di `SettingsView.vue` (saklar aktif/nonaktif, status server, tombol Uji Koneksi) + unit test | [x] |
| **Fase 36** | Bug audit `perpus-bug-audit`, verifikasi penuh tanpa `build` & dokumentasi Revisi v1.3 di `walkthrough.md` | [x] |
| **Fase 37** | Bug Fix v1.3.1: preservasi `extra_content` (`thought_signature` Gemini) di `ai-client.ts` & `chat.service.ts` + unit test | [x] |
| **Fase 38** | Audit singkat v1.3.1, verifikasi statis & test API tanpa `build`, pembaruan `walkthrough.md` | [x] |

---

## Revisi v1.4 — Struk Termal 55/58 mm, Cetak QR Eksemplar & Format Ekspor CSV (Fase 39–42)

> Rujukan spesifikasi lengkap: `implementation_plan.md` §5. Semua item berstatus `[ ]` menunggu instruksi eksekusi dari user. **Dilarang menjalankan `build`** kecuali atas instruksi eksplisit user.

---

### Fase 39 — Kontrak Shared & Perbaikan Cetak QR Buku / Eksemplar (`packages/shared`, `apps/api`, `apps/web`)

#### 39.1 Kontrak `PrintLabelsResponseDto` & Perbaikan Client API
- [x] Tambahkan `PrintLabelsResponseDto { libraryName: string; labels: PrintLabelDto[] }` di `packages/shared/src/types/catalog.ts` dan ekspor melalui `packages/shared/src/index.ts`.
- [x] Gunakan `PrintLabelsResponseDto` pada `printLabels()` di `apps/api/src/modules/copies/copies.service.ts` (menggantikan `PrintLabelsResult` lokal).
- [x] Perbaiki `copiesApi.getPrintLabels()` di `apps/web/src/services/copies.api.ts` agar membaca `ApiSuccess<PrintLabelsResponseDto>` dan mengembalikan array `PrintLabelDto[]` (`data.data.labels`).
- **Verifikasi:** `pnpm --filter @perpus/shared typecheck` dan `pnpm --filter @perpus/api typecheck` lulus tanpa error.

#### 39.2 Isolasi `@page` Dinamis (`usePrintPageStyle`) & Peningkatan Halaman Pratinjau Label QR
- [x] Buat `apps/web/src/composables/usePrintPageStyle.ts` untuk menyuntikkan dan membersihkan `<style data-perpus-print-page>` secara reaktif saat komponen cetak aktif/unmount (mencegah bentrok `@page` global antara A4 dan termal 58 mm).
- [x] Perbarui `apps/web/src/components/qr/QrImage.vue`: tambahkan prop `compact?: boolean` (padding ringkas untuk label cetak) dan pastikan kegagalan render tidak membuat pelacak `ready` menggantung.
- [x] Perbarui `apps/web/src/components/qr/PrintLabelGrid.vue`:
  - Ganti penghitung `readyCount` menjadi pelacak `Set<string>` per `copyId` yang direset saat `labels` atau `mode` berubah.
  - Hapus blok `@page` global statis dan dukung prop `mode: 'a4' | 'thermal-58'` (`a4`: grid 3×8 `63.5mm × 33.9mm`; `thermal-58`: 1 kolom lebar kontainer `54mm` / konten `48mm` dengan garis potong putus-putus & kontras hitam-putih tajam `#000000`).
- [x] Perbarui `apps/web/src/views/admin/PrintLabelsView.vue`:
  - Integrasikan `usePrintPageStyle` sesuai mode kertas terpilih (`A4 3×8` default atau `Termal 55/58 mm`).
  - Tambahkan pemilih format kertas di toolbar layar dan perbaiki tombol **"Kembali"** membaca query `from` (validasi prefix `/admin/`) agar kembali tepat ke halaman buku asal.

#### 39.3 Akses Cetak QR 1-Klik di Kelola Buku & Unit Test
- [x] Perbarui `apps/web/src/views/admin/BookManageView.vue`:
  - Tambahkan tombol **"Cetak QR"** (ikon `Printer`) per baris eksemplar pada kolom `Aksi`.
  - Tambahkan tombol **"Cetak QR Baru"** pada *Banner Eksemplar Baru Dibuat* (`newlyCreatedCopies`).
  - Tambahkan tombol **"Cetak Halaman Ini"** di samping **"Cetak label QR (N)"** dan arahkan navigasi memakai `router.push({ name: 'admin-print-labels', query: { ids: ..., from: route.fullPath } })`.
- [x] Perbarui label tombol aksi di `apps/web/src/views/admin/BooksListView.vue` menjadi **"Eksemplar & QR"**.
- [x] Tambahkan unit test di `apps/web/tests/print-qr-and-receipt.test.ts` untuk memastikan `copiesApi.getPrintLabels` mengekstrak `data.labels` dengan benar dan `PrintLabelGrid` memancarkan `all-ready = true` dalam kedua mode kertas (`a4` & `thermal-58`).
- **Gate Fase 39:** `pnpm --filter @perpus/web typecheck`, `lint`, dan `test` lulus 100%; cetak QR eksemplar tidak lagi kosong/macet.

---

### Fase 40 — Struk Pembayaran Denda Format Printer Termal 55/58 mm (`apps/web`)

#### 40.1 Aturan Print Termal 58 mm & Pembersihan Otomatis
- [x] Perbarui blok `@media print` di `apps/web/src/assets/main.css` untuk `body.has-print-only-modal` agar me-reset `margin: 0 !important; padding: 0 !important; width: 58mm !important; background: #ffffff !important;`.
- [x] Integrasikan `usePrintPageStyle` di `apps/web/src/components/loan/FineReceiptModal.vue` sehingga `@page { size: 58mm auto; margin: 0mm; }` aktif **hanya** saat `props.open === true` dan otomatis dihapus saat modal ditutup/unmount.

#### 40.2 Tata Letak Struk Termal 55/58 mm (Area Cetak Bersih 48 mm) & Unit Test
- [x] Desain ulang isi struk di `apps/web/src/components/loan/FineReceiptModal.vue`:
  - Pratinjau modal *WYSIWYG* (`max-w-[260px] mx-auto`) + keterangan **"Format Termal 55/58 mm"** pada footer modal.
  - Dimensi cetak `print:w-[54mm] print:px-[3mm] print:py-[2.5mm]` (area konten efektif **48 mm**, aman untuk kertas 55 mm maupun 58 mm tanpa terpotong), teks & garis putus-putus `#000000` murni di atas `#FFFFFF`.
  - Susunan vertikal ramah kertas sempit: Kop Perpustakaan + `BUKTI PEMBAYARAN DENDA` + `No. Struk`, metadata ringkas (Tgl Bayar, Kode Pinjam, Anggota + kode QR `JetBrains Mono` *case-sensitive* `[xxxxx]`, Petugas), blok Judul Buku *full-width wrap* + Jenis Denda, blok `TOTAL DIBAYAR` + `STATUS: LUNAS`, serta catatan kaki struk + ruang *tear-off*.
- [x] Tambahkan unit test `FineReceiptModal` di `apps/web/tests/print-qr-and-receipt.test.ts`: verifikasi injeksi & pembersihan `<style data-perpus-print-page>`, class `has-print-only-modal`, serta kelengkapan data struk & *case-sensitivity* kode QR anggota.
- **Gate Fase 40:** `pnpm --filter @perpus/web typecheck`, `lint`, dan `test` lulus 100%.

---

### Fase 41 — Perapian Format Ekspor CSV Multi-Seksi & Heading Tabel (`apps/api`)

#### 41.1 Upgrade Builder `toCsvReport` & Tipe Numerik di `csv.ts`
- [x] Perbarui `apps/api/src/utils/csv.ts`:
  - `formatCsvField`: tulis angka `number` (`Number.isFinite`) tanpa tanda kutip agar dikenali sebagai tipe numerik asli rata kanan di spreadsheet; pertahankan quoting RFC 4180 & `sanitizeCsvCell` (`=`, `+`, `-`, `@`, `\t`, `\r`) pada seluruh string.
  - `toCsvReport`: terapkan **Strict Rectangular Grid** (setiap baris di-*pad* `""` ke jumlah kolom `totalColumns` yang seragam), dukung `subtitle`, seksi `[A] INFORMASI LAPORAN` ber-heading `["Parameter Laporan", "Keterangan"]`, seksi `[B]` Ringkasan ber-heading `summaryHeaders`, seksi `[C]` Tabel Rincian ber-heading `columns`, baris `emptyMessage` saat data kosong, serta baris `footerRow` (`TOTAL`) sejajar kolom.

#### 41.2 Pembaruan CSV Laporan Peminjaman & Denda beserta Test
- [x] Perbarui `exportLoanReportCsv` & `exportFineReportCsv` di `apps/api/src/modules/reports/reports.service.ts`:
  - Sertakan alamat perpustakaan, detail filter terpisah, jumlah baris data, dan waktu ekspor WIB di seksi `[A] INFORMASI LAPORAN`.
  - Lengkapi heading kolom tabel & rincian pada seksi `[B] RINGKASAN` (termasuk pemisahan pinjaman aktif tepat waktu vs terlambat/*overdue*, persentase, serta ringkasan status denda).
  - Lengkapi seksi `[C] TABEL RINCIAN` (15 kolom ber-heading jelas pada masing-masing laporan, tambahan `Kode QR Anggota` pada laporan denda & `Status Ketepatan` pada laporan pinjaman, serta baris footer `TOTAL` di bawah data).
- [x] Perbarui unit test `apps/api/src/utils/__tests__/csv.test.ts` dan integration test `apps/api/tests/integration/reports.test.ts` (verifikasi keseragaman jumlah kolom tiap baris, keberadaan seluruh heading tabel `[A]`/`[B]`/`[C]`, angka tanpa tanda kutip, baris `TOTAL`, dan anti-formula injection).
- **Gate Fase 41:** `pnpm --filter @perpus/api typecheck`, `lint`, `csv.test.ts`, dan `reports.test.ts` lulus 100%.

---

### Fase 42 — Post-Coding Bug Audit (`perpus-bug-audit`), Verifikasi & `walkthrough.md`

#### 42.1 Bug Audit & Verifikasi Otomatis (Tanpa `build`)
- [x] Jalankan audit `perpus-bug-audit` pada seluruh perubahan Fase 39–41:
  - Cek pembersihan `<style data-perpus-print-page>` & `has-print-only-modal` (tidak ada kebocoran `@page` antar halaman).
  - Cek 0 `.toUpperCase()` / `.toLowerCase()` pada kode QR di struk, label cetak, dan CSV.
  - Cek sanitasi formula injection pada seluruh sel string CSV (kop, metadata, data, footer, ringkasan), 0 query N+1, 0 `any`, dan 0 emotikon/emoji UI.
- [x] Jalankan verifikasi berurutan (**tanpa `build`**):
  1. `pnpm typecheck`
  2. `pnpm lint`
  3. `pnpm format:check` (jalankan `pnpm format` bila diperlukan)
  4. `pnpm test`
- **Verifikasi:** seluruh perintah keluar dengan kode `0`.

#### 42.2 Dokumentasi Pengujian (`walkthrough.md`)
- [x] Tambahkan bagian **"Revisi v1.4 — Struk Termal 55/58 mm, Cetak QR Eksemplar & Format Ekspor CSV"** di `walkthrough.md` (hasil automated checks + langkah uji cetak struk termal 55/58 mm, cetak QR eksemplar A4 & termal, serta buka hasil CSV di Excel/Google Sheets/LibreOffice).
- [x] Tandai seluruh checklist Fase 39–42 menjadi `[x]` di `task.md`.
- **Gate Fase 42:** ketiga poin revisi terverifikasi end-to-end dan terdokumentasi lengkap.

---

## Revisi v1.4.1 — Panduan Instalasi & Setup Lengkap di `README.md` (Fase 43–44)

> Rujukan spesifikasi: `implementation_plan.md` §6. Semua item berstatus `[ ]` menunggu instruksi eksekusi dari user. **Dilarang menjalankan `build`** kecuali atas instruksi eksplisit user.

---

### Fase 43 — Penulisan Panduan Instalasi & Setup Berurutan di `README.md`

#### 43.1 Ringkasan Proyek, Struktur Monorepo, Prasyarat & Setup Step-by-Step (Langkah 1–9)
- [x] Perbarui `README.md` bagian atas:
  - Gambaran umum proyek & daftar fitur utama (20 fitur inti, QR 5 karakter *case-sensitive*, cetak QR A4/Termal 55–58 mm, struk denda termal 55/58 mm, CSV terstruktur, foto profil, Asisten CS AI **Sastra**).
  - Struktur monorepo & ringkasan tech stack aktual (`packages/shared`, `apps/api`, `apps/web`).
  - Prasyarat sistem & panduan singkat pemasangan Node.js ≥ 22 LTS, `pnpm`, dan PostgreSQL 18 lokal (macOS/Linux/Windows, tanpa Docker).
  - Urutan instalasi & setup langkah demi langkah (Langkah 1–9): clone → `pnpm install` → buat role/DB `perpus_db` & `perpus_test` + `pg_trgm` → salin & konfigurasi `.env` (lengkap dengan tabel variabel & contoh AI Sastra Gemini/OpenAI/Ollama) → build awal `@perpus/shared` & `db:generate` → `pnpm db:migrate` → `pnpm db:seed` → `pnpm dev` → aktivasi opsional **Sastra** di `/admin/settings`.

#### 43.2 Akun Seed, Pengujian, Cron Manual, Produksi & Troubleshooting
- [x] Lengkapi `README.md` bagian bawah:
  - Tabel kredensial akun seed (`admin@perpus.local`, `staff@perpus.local`, `member1`–`member6@perpus.local`) & cara melihat kode QR hasil seed.
  - Panduan menyiapkan database test (`pnpm --filter @perpus/api db:test:prepare`) serta menjalankan `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, dan `pnpm test`.
  - Panduan memicu cron pengingat manual (`pnpm job:reminders -- --date=YYYY-MM-DD`) dan langkah build/menjalankan mode produksi.
  - Tabel referensi seluruh script root `package.json`.
  - Bagian Troubleshooting lengkap (port bentrok, izin ekstensi `pg_trgm`, cookie refresh token lewat proxy Vite `http://localhost:5173`, kamera QR di HP, paket `@perpus/shared/dist`, dan pengaturan margin cetak printer termal 55/58 mm).
- **Gate Fase 43:** seluruh perintah, nama file, variabel `.env`, dan akun seed di `README.md` 100% cocok dengan codebase aktual.

---

### Fase 44 — Audit Akurasi Dokumentasi, Format Check & `walkthrough.md`

#### 44.1 Audit Dokumentasi & Verifikasi Format (Tanpa `build`)
- [ ] Verifikasi ulang seluruh perintah, path file, port, dan env var yang ditulis di `README.md` terhadap `package.json`, `apps/api/package.json`, `apps/web/package.json`, `.env.example`, dan `seed-data/users.ts`.
- [ ] Jalankan `pnpm format:check` (dan `pnpm format` bila diperlukan) untuk memastikan gaya Markdown konsisten tanpa error.

#### 44.2 Pembaruan `walkthrough.md` & Penutupan
- [ ] Tambahkan catatan singkat Revisi v1.4.1 di `walkthrough.md`.
- [ ] Tandai seluruh checklist Fase 43–44 menjadi `[x]` di `task.md`.
- **Gate Fase 44:** `README.md` rapi, akurat, berurutan, dan lulus `pnpm format:check`.
