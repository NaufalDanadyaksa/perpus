# Task Breakdown — Sistem Manajemen Perpustakaan Digital (`perpus`) v1.0

> Rujukan: `PRD.md` (kebutuhan), `implementation_plan.md` (keputusan teknis **D1–D18**, desain DB, algoritma), `GEMINI.md` (aturan wajib), `DESIGN.md` (design system).
> Setiap langkah ditulis agar bisa dikerjakan berurutan tanpa menebak. Jangan lompat fase sebelum blok **Gate** fase tersebut lulus.

## Legenda & Aturan Pengerjaan

- Status: `[ ]` belum, `[/]` sedang dikerjakan, `[x]` selesai (hanya setelah verifikasi lulus).
- Penomoran `F.L` = Fase.Langkah. Sub-butir di bawah checkbox adalah **instruksi wajib**, bukan saran.
- **Verifikasi:** = cara membuktikan langkah selesai. **Gate** = syarat lulus fase.
- Aturan global yang berlaku di semua fase:
  1. Tidak boleh ada `any`, `@ts-ignore`, non-null assertion `!` pada data yang belum divalidasi.
  2. Tidak boleh ada query Prisma di dalam `for`/`map`/`forEach`/`Promise.all(items.map(...))`.
  3. Tidak boleh memanggil `.toUpperCase()`/`.toLowerCase()` pada kode QR (`memberQrCode`, `qrCode`).
  4. Semua tanggal bisnis memakai string `YYYY-MM-DD` dan zona `Asia/Jakarta` (lihat plan §6.3).
  5. Semua teks UI berbahasa Indonesia, tanpa emoji; ikon dari `lucide-vue-next`.
  6. Setiap `User` query wajib memakai `select` tanpa `passwordHash` (kecuali login & change-password).

---

## Fase 0 — Persiapan Lingkungan Lokal (Tanpa Docker)

### 0.1 Verifikasi toolchain
- [x] Jalankan `node -v` → harus `v22.x` LTS atau lebih baru. Jika belum, instal via `brew install node` atau `nvm install --lts`. *(Terverifikasi: `v25.9.0`)*
- [x] Jalankan `corepack enable` lalu `corepack prepare pnpm@latest --activate`; cek `pnpm -v` (≥ 10). *(Terverifikasi: `pnpm 12.4.2` sudah terpasang di `/usr/local/bin`)*
- [x] Jalankan `psql --version` → PostgreSQL 15+ (direkomendasikan **PostgreSQL 18**). Jika belum: gunakan `Postgres.app` v18 atau `brew install postgresql@18` lalu `brew services start postgresql@18`. *(Terverifikasi: `psql (PostgreSQL) 18.4 (Postgres.app)`)*
- [x] Pastikan `git --version` tersedia. *(Terverifikasi: `git version 2.39.5`)*
- **Verifikasi:** keempat perintah mencetak versi yang memenuhi syarat.

### 0.2 Buat role & database PostgreSQL
- [x] Masuk `psql postgres`, lalu jalankan:
  - `CREATE ROLE perpus WITH LOGIN PASSWORD 'perpus' CREATEDB;`
  - `CREATE DATABASE perpus_db OWNER perpus;`
  - `CREATE DATABASE perpus_test OWNER perpus;`
- [x] Hubungkan sebagai `perpus` ke `perpus_db` lalu jalankan `CREATE EXTENSION IF NOT EXISTS pg_trgm;` (jika gagal karena hak akses, jalankan sebagai superuser di kedua DB). *(Terpasang di `perpus_db` & `perpus_test`; owner `public` schema diset ke `perpus`)*
- [x] Cek `SHOW server_encoding;` = `UTF8`. *(Terverifikasi: `UTF8`)*
- **Verifikasi:** `psql "postgresql://perpus:perpus@localhost:5432/perpus_db" -c "SELECT 1"` dan hal sama untuk `perpus_test` sukses.

### 0.3 Inisialisasi repository
- [x] `git init` di root `perpus/`; branch default `main`.
- [x] Buat `.gitignore`: `node_modules/`, `dist/`, `.env`, `.env.*` (kecuali `.env.example`), `apps/api/uploads/covers/*` (kecuali `.gitkeep`), `coverage/`, `.DS_Store`, `*.log`, `.vite/`.
- [x] Buat `.editorconfig` (UTF-8, LF, indent 2 spasi, trim trailing whitespace, final newline).
- [x] Commit awal berisi `PRD.md`, `DESIGN.md`, `GEMINI.md`, `implementation_plan.md`, `task.md`, `.agents/`.
- **Gate Fase 0:** toolchain siap, 2 database dapat diakses, repo git terinisialisasi.

---

## Fase 1 — Fondasi Monorepo & Tooling

### 1.1 Workspace root
- [x] Buat `package.json` root: `"name": "perpus"`, `"private": true`, `"type": "module"`, `"packageManager": "pnpm@<versi terpasang>"`, `"engines": { "node": ">=22" }`.
- [x] Buat `pnpm-workspace.yaml` dengan `packages: ["apps/*", "packages/*"]`.
- [x] Tambahkan script root sesuai plan §4.2: `dev`, `build`, `typecheck`, `lint`, `lint:fix`, `format`, `format:check`, `test`, `db:migrate`, `db:deploy`, `db:seed`, `db:reset`, `db:studio`, `job:reminders`.
- [x] Tambahkan `overrides` di `pnpm-workspace.yaml` untuk mengunci `zod: "^4.6.7"` (Zod v4 terbaru) di seluruh workspace.
- **Verifikasi:** `pnpm install` di root sukses tanpa error.

### 1.2 TypeScript dasar
- [x] Buat `tsconfig.base.json`: `target: ES2022`, `module: ESNext`, `moduleResolution: Bundler`, `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`, `forceConsistentCasingInFileNames: true`, `esModuleInterop: true`, `skipLibCheck: true`, `resolveJsonModule: true`, `isolatedModules: true`, `verbatimModuleSyntax: true`.
- [x] Pasang dev dependency root: `typescript@~6.0.3` (versi tertinggi yang kompatibel penuh dengan `typescript-eslint@8.75.0` & `vue-tsc@3.4.1`), `@types/node@^26.6.12`.
- **Verifikasi:** file valid JSON; dipakai oleh `extends` di setiap paket (langkah berikutnya).

### 1.3 Lint & format
- [x] Pasang di root versi terbaru: `eslint@^10.17.0`, `@eslint/js@^10.0.1`, `typescript-eslint@^8.75.0`, `eslint-plugin-vue@^10.13.0`, `vue-eslint-parser@^10.5.1`, `eslint-config-prettier@^10.2.0`, `prettier@^3.10.3`, `globals@^17.15.0`.
- [x] Buat `eslint.config.js` (flat config):
  - `ignores`: `**/dist/**`, `**/node_modules/**`, `apps/api/prisma/migrations/**`, `**/coverage/**`.
  - Preset `tseslint.configs.strictTypeChecked` untuk `**/*.ts`, `pluginVue.configs['flat/recommended']` untuk `**/*.vue` dengan parser TS.
  - Rule wajib: `@typescript-eslint/no-explicit-any: error`, `@typescript-eslint/no-non-null-assertion: error`, `@typescript-eslint/ban-ts-comment: error`, `no-console: ["warn", { allow: ["warn", "error"] }]`, `eqeqeq: error`.
  - Rule kustom `no-restricted-syntax` yang memberi peringatan untuk pemanggilan `$queryRawUnsafe` / `$executeRawUnsafe`.
- [x] Buat `.prettierrc` (`singleQuote: true`, `semi: true`, `printWidth: 100`, `trailingComma: "all"`) dan `.prettierignore`.
- **Verifikasi:** `pnpm lint` berjalan (boleh belum ada file).

### 1.4 Skeleton tiga paket
- [x] Buat folder `packages/shared`, `apps/api`, `apps/web` beserta `package.json` masing-masing dengan nama `@perpus/shared`, `@perpus/api`, `@perpus/web`, `"type": "module"`, `"private": true`.
- [x] Di `apps/api` & `apps/web` tambahkan dependency `"@perpus/shared": "workspace:*"`.
- [x] Setiap paket punya `tsconfig.json` yang `extends: "../../tsconfig.base.json"` dan script `typecheck`, `lint`, `test`.
- **Verifikasi:** `pnpm -r exec pwd` menampilkan 3 paket; `pnpm install` membuat symlink `node_modules/@perpus/shared` di api & web.

### 1.5 File lingkungan & README awal
- [x] Buat `.env.example` di root dan `apps/api/.env.example` berisi seluruh variabel plan §4.3 (nilai dummy, komentar penjelasan per variabel).
- [x] Buat `apps/web/.env.example` berisi `VITE_API_BASE_URL=/api`.
- [x] Salin menjadi `apps/api/.env` dan `apps/web/.env` lokal; isi `JWT_ACCESS_SECRET` dengan hasil `openssl rand -base64 48`.
- [x] Buat `README.md` kerangka (judul, prasyarat, langkah setup — diisi lengkap di Fase 17).
- **Gate Fase 1:** `pnpm install`, `pnpm typecheck`, `pnpm lint` lulus pada skeleton kosong.

---

## Fase 2 — `packages/shared` (Domain Types, Zod Schemas, Utilities)

### 2.1 Setup paket
- [x] Pasang `zod` (dependency), `tsup` & `vitest` (dev).
- [x] `package.json`: `"main": "./dist/index.js"`, `"types": "./dist/index.d.ts"`, `"exports": { ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" } }`, `"files": ["dist"]`, `"sideEffects": false`.
- [x] Script: `build: tsup src/index.ts --format esm --dts --clean --no-config`, `dev: tsup src/index.ts --format esm --dts --watch --no-config`, `typecheck: tsc --noEmit`, `test: vitest run`.
- [x] Buat struktur `src/{constants,errors,schemas,types,utils}/` + `src/index.ts` (barrel export).
- **Verifikasi:** `pnpm --filter @perpus/shared build` menghasilkan `dist/index.js` & `dist/index.d.ts`.

### 2.2 Konstanta domain (`src/constants/`)
- [x] `qr.ts`: `QR_LENGTH = 5`, `QR_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'` (62 char, dicek di test), `QR_CODE_REGEX = /^[A-Za-z0-9]{5}$/`, `QR_MAX_RETRY = 10`.
- [x] `enums.ts`: `ROLES`, `USER_STATUSES`, `COPY_STATUSES`, `LOAN_STATUSES`, `RETURN_CONDITIONS`, `FINE_TYPES`, `FINE_STATUSES`, `NOTIFICATION_TYPES` sebagai `as const` array + tipe union turunannya (`type Role = typeof ROLES[number]`). Nilai **identik** dengan enum Prisma (plan §6.1).
- [x] `audit.ts`: `AUDIT_ACTIONS` (daftar lengkap plan §8.10) + tipe `AuditAction`.
- [x] `limits.ts`: `PAGINATION`, `REVIEW_COMMENT_MAX = 1000`, `MAX_BULK_COPIES = 100`, `MAX_BORROW_PER_TX = 10`, `MAX_PRINT_LABELS = 240`, `CSV_MAX_ROWS = 50000`, `NOTIFICATION_POLL_MS = 60000`.
- [x] `settings.ts`: `SETTING_KEYS` (9 key snake_case PRD §4.12), `DEFAULT_SETTINGS` (nilai default), `SETTING_DESCRIPTIONS`, `PUBLIC_SETTING_KEYS` (`library_name`, `library_address`, `max_books_per_member`, `loan_duration_days`, `max_renewals`, `renewal_duration_days`, `late_fine_per_day`), dan mapping `SETTING_KEY_TO_FIELD` (snake_case → camelCase).
- [x] `labels.ts`: mapping label Indonesia: `ROLE_LABEL`, `USER_STATUS_LABEL` (`AKTIF`/`DITANGGUHKAN`), `COPY_STATUS_LABEL` (`Tersedia`, `Dipinjam`, `Rusak`, `Hilang`), `RETURN_CONDITION_LABEL` (`Baik`, `Rusak`, `Hilang`), `FINE_TYPE_LABEL`, `FINE_STATUS_LABEL` (`Belum Lunas`, `Lunas`, `Dibebaskan`), `NOTIFICATION_TYPE_LABEL`, `DAY_OF_WEEK_LABEL` (0=Minggu … 6=Sabtu).
- **Verifikasi:** `pnpm --filter @perpus/shared typecheck` lulus.

### 2.3 Error codes (`src/errors/error-codes.ts`)
- [x] Definisikan `ERROR_CODES` sebagai objek `as const` `{ CODE: { status: number, message: string } }` berisi seluruh kode di plan §5.2 (minimal 30 kode) dengan pesan Indonesia persis PRD (mis. `QR_NOT_FOUND: "Kode QR tidak terdaftar"`).
- [x] Ekspor `type ErrorCode = keyof typeof ERROR_CODES`.
- [x] Ekspor tipe `ApiErrorBody = { success: false; error: { code: ErrorCode; message: string; details: unknown[] } }`.
- **Verifikasi:** typecheck lulus; tidak ada kode duplikat (cek test kecil `Object.keys` unik).

### 2.4 Utilitas tanggal (`src/utils/date.ts`)
- [x] Definisikan `type DateString = string` + `isDateString(v)` (regex `^\d{4}-\d{2}-\d{2}$` **dan** tanggal valid, tolak `2026-02-30`).
- [x] `toLocalDateString(instant: Date, timeZone: string): DateString` memakai `Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })`.
- [x] `dateStringToUtcDate(d): Date` → `new Date(`${d}T00:00:00.000Z`)`; `utcDateToDateString(date: Date): DateString` → `date.toISOString().slice(0, 10)`.
- [x] `addCalendarDays(d, n)` via `setUTCDate` pada objek UTC; `getDayOfWeek(d)` via `getUTCDay()`; `compareDateStrings(a, b)`; `diffCalendarDays(from, to)` (selisih hari UTC dibagi 86_400_000, dibulatkan).
- [x] `startOfMonthLocal(d)`, `endOfMonthLocal(d)` (dipakai KPI bulan berjalan).
- **Verifikasi:** unit test di 2.10.

### 2.5 Utilitas hari operasional (`src/utils/operational-day.ts`)
- [x] `interface OperatingHourInput { dayOfWeek: number; isOpen: boolean; openTime: string; closeTime: string }`.
- [x] `interface OperatingCalendar { openDays: ReadonlySet<number>; holidays: ReadonlySet<DateString> }` + `buildOperatingCalendar(hours, holidayDates)`.
- [x] `isOperationalDay(date, cal)` → `cal.openDays.has(getDayOfWeek(date)) && !cal.holidays.has(date)`.
- [x] `nextOperationalDay(date, cal)` → loop maju maksimal `MAX_SCAN_DAYS = 366`; lempar `NoOperationalDayError` jika habis.
- [x] `addOperationalDays(start, days, cal)` → `nextOperationalDay(addCalendarDays(start, days), cal)` (keputusan **D1**). Validasi `days` integer ≥ 0.
- [x] `countOverdueOperationalDays(dueDate, until, cal)` → `0` jika `until <= dueDate`; selain itu iterasi `d` dari `dueDate+1` sampai `until` inklusif dan hitung yang `isOperationalDay`. Batasi iterasi maksimum 3660 hari (pengaman).
- [x] `getOperatingStatus(instant, timeZone, hours, holidays)` → `{ isOpenNow, today: { date, dayOfWeek, isOpen, openTime, closeTime, holidayName? }, nextOpenDate }` (bandingkan `HH:mm` lokal dengan `openTime`/`closeTime`).
- **Verifikasi:** unit test di 2.10.

### 2.6 Utilitas denda, QR, format, paginasi
- [x] `fine.ts`: `calculateLateFine(overdueDays, perDay)` (validasi non-negatif); `calculateReturnFines(input)` mengembalikan `{ lines: Array<{ type: FineType; amount: number; overdueDays: number }>, total }` — `GOOD` → hanya `LATE` bila >0; `DAMAGED`/`LOST` → tambah baris dengan `extraFineAmount ?? default`; baris bernilai 0 tidak dimasukkan. Gunakan mapping `RETURN_CONDITION_TO_FINE_TYPE` dan `RETURN_CONDITION_TO_COPY_STATUS` (bukan if/else berantai).
- [x] `qr.ts`: `isValidQrCode(code)` = `QR_CODE_REGEX.test(code)` tanpa trim/normalisasi.
- [x] `format.ts`: `formatRupiah(n)` → `Rp 10.000` (pakai `Intl.NumberFormat('id-ID')` + prefix `Rp ` agar spasi biasa, bukan NBSP); `formatDateId(dateString | Date)` → `14 Des 2026` (array nama bulan singkat Indonesia, bukan locale runtime); `buildDocumentNumber(prefix, date, seq)` → `LN-20261214-0001` (pad 4).
- [x] `pagination.ts`: `buildPaginationMeta(page, limit, total)` (`totalPages = max(1, ceil(total/limit))`), `toSkipTake(page, limit)`.
- [x] `slug.ts`: `slugify(text)` (normalisasi NFD, hapus diakritik, huruf kecil — boleh karena bukan QR, ganti non-alfanumerik → `-`).
- **Verifikasi:** unit test di 2.10.

### 2.7 Zod schemas (`src/schemas/`)
- [x] `common.ts`: `uuidSchema`, `qrCodeSchema = z.string().regex(QR_CODE_REGEX, 'Kode QR harus 5 karakter alfanumerik')` (**tanpa** `.trim()`/`.toLowerCase()`), `paginationQuerySchema` (`z.coerce.number().int().min(1).default(1)`, limit `min(1).max(100).default(20)`), `dateStringSchema`, `timeStringSchema` (`^([01]\d|2[0-3]):[0-5]\d$`), `dateRangeQuerySchema` (refine `from <= to`), `idParamSchema = z.object({ id: uuidSchema }).strict()`, `booleanQuerySchema` (`'true'|'false'` → boolean), `csvUuidArraySchema` (string CSV → uuid[]).
- [x] `auth.ts`: `registerSchema`, `loginSchema`, `updateProfileSchema`, `changePasswordSchema` (refine `newPassword !== currentPassword`, pesan Indonesia). Email: `z.string().trim().toLowerCase().email().max(150)` (normalisasi email boleh; ini bukan QR). Password `min(8).max(72)`.
- [x] `user.ts`: `listUsersQuerySchema` (`role?`, `status?`, `search?` ≤100, pagination), `createUserSchema` (+ `role`), `updateUserSchema` (partial, minimal 1 field), `updateUserStatusSchema` (`status`, `reason?`; refine: wajib ≥5 char bila `SUSPENDED`), `userIdParamSchema`.
- [x] `category.ts`, `rack.ts`: create (name/code wajib), update (partial), list query (search + pagination opsional).
- [x] `book.ts`: `bookCatalogQuerySchema` (plan §5.3; refine `yearFrom <= yearTo`), `createBookSchema` (`title` 1–255, `author` 1–150, `publisher?`, `publishYear?` 1000–tahun berjalan+1, `isbn?` regex `^[0-9Xx-]{10,17}$`, `synopsis?` ≤5000, `pages?` 1–10000, `language` default `Indonesia`, `rackId?` nullable, `categoryIds` uuid[] maks 10 unik, `initialCopies` 0–100 default 0), `updateBookSchema` (partial tanpa `initialCopies`).
- [x] `copy.ts`: `addCopiesSchema`, `updateCopySchema` (`status: z.enum(['AVAILABLE','DAMAGED','LOST'])`), `listCopiesQuerySchema`, `printLabelsSchema` (`copyIds` 1–240 unik), `copyIdParamSchema`.
- [x] `loan.ts`: `borrowSchema` (`memberId`, `bookCopyIds` 1–10, refine unik), `returnSchema` (`condition`, `notes?` ≤500, `extraFineAmount?` int 0–10_000_000, `payFinesNow` boolean default false), `listLoansQuerySchema`, `loanIdParamSchema`, `copyQrParamSchema = z.object({ copyQrCode: qrCodeSchema })`.
- [x] `fine.ts`: `listFinesQuerySchema` (`status?`, `type?`, `memberId?`, `search?`, date range, pagination), `waiveFineSchema` (`reason` 5–500).
- [x] `review.ts`: `upsertReviewSchema` (`rating: z.number().int().min(1).max(5)`, `comment?` trim ≤1000), `moderateReviewSchema` (`isHidden`, `reason?` wajib jika `isHidden=true`), `listReviewsQuerySchema` (`includeHidden?`), `listAdminReviewsQuerySchema` (`isHidden?`, `rating?`, `search?`, pagination).
- [x] `notification.ts`: `listNotificationsQuerySchema` (`unreadOnly?`, pagination).
- [x] `operating.ts`: `operatingHourItemSchema`, `updateOperatingHoursSchema` (`hours` length 7, `dayOfWeek` unik 0–6, refine `openTime < closeTime` bila `isOpen`, refine minimal 1 hari buka), `createHolidaySchema` (`date`, `name` 2–120, `description?`), `listHolidaysQuerySchema` (`year?` / `from?` / `to?`).
- [x] `settings.ts`: `systemSettingsSchema` (objek camelCase: `libraryName` 2–120, `libraryAddress` ≤255, `maxBooksPerMember` 1–20, `loanDurationDays` 1–60, `maxRenewals` 0–10, `renewalDurationDays` 1–60, `lateFinePerDay` 0–1_000_000, `damagedFineDefault` 0–10_000_000, `lostFineDefault` 0–10_000_000), `updateSettingsSchema = systemSettingsSchema.partial().strict()` + refine minimal 1 field.
- [x] `report.ts`: `dashboardQuerySchema` (`range` default `30d`), `loanReportQuerySchema` (`from`, `to`, `status?`, `staffId?`, `export?: 'csv'`, pagination), `fineReportQuerySchema` (`from`, `to`, `status?`, `type?`, `export?`), `auditLogQuerySchema` (`actorId?`, `action?`, `entityType?`, date range, pagination).
- [x] Pastikan **setiap** `z.object` diakhiri `.strict()` dan ekspor tipe input `z.infer`/`z.input` untuk tiap schema.
- **Verifikasi:** unit test di 2.10.

### 2.8 DTO types (`src/types/`)
- [x] `api.ts`: `ApiSuccess<T>`, `PaginatedMeta`, `Paginated<T>`.
- [x] `user.ts`: `AuthUserDto` (id, name, email, role, status, memberQrCode, phone, address, createdAt), `MemberCardDto` (+ `activeLoansCount`, `maxBooksPerMember`, `joinedAt`), `UserListItemDto`, `UserDetailDto` (+ stats `activeLoans`, `totalLoans`, `unpaidFinesTotal`).
- [x] `catalog.ts`: `CategoryDto`, `RackDto`, `BookListItemDto` (id, title, author, coverUrl, publishYear, averageRating:number, reviewCount, totalCopies, availableCopies, categories[], rack), `BookDetailDto` (+ synopsis, isbn, publisher, pages, language, copiesSummary per status, recentReviews, similarBooks, `viewer?: { canReview: boolean; myReview: ReviewDto | null }`), `CopyDto` (+ `activeLoan?`), `PrintLabelDto`.
- [x] `circulation.ts`: `MemberEligibilityDto`, `QrLookupResult` (discriminated union `type`), `LoanDto` (dueDate `DateString`, `isOverdue`, `daysUntilDue`, `overdueDays`), `LoanDetailDto` (+ renewals, fines), `ReturnPreviewDto`, `ReturnResultDto`, `FineDto`, `FineReceiptDto`.
- [x] `engagement.ts`: `ReviewDto`, `RecommendationDto` (`book: BookListItemDto; score: number; reason: string`), `NotificationDto`.
- [x] `operations.ts`: `OperatingHourDto`, `HolidayDto`, `OperatingStatusDto`, `SystemSettingsDto`, `PublicSettingsDto`, `DashboardDto` (kpi, trend[], topBooks[], overdueLoans[]), `AuditLogDto`.
- **Verifikasi:** `pnpm --filter @perpus/shared typecheck` lulus.

### 2.9 Barrel export
- [x] `src/index.ts` mengekspor seluruh constants, errors, schemas, types, utils (named exports, tanpa `export *` yang menimbulkan bentrok nama — cek konflik).
- **Verifikasi:** `pnpm --filter @perpus/shared build` lulus dan `dist/index.d.ts` memuat `addOperationalDays`, `borrowSchema`, `ERROR_CODES`.

### 2.10 Unit test shared (Vitest)
- [x] `date.test.ts`: `toLocalDateString(new Date('2026-12-14T17:30:00Z'), 'Asia/Jakarta') === '2026-12-15'` (00:30 WIB); `…T16:59:59Z` → `2026-12-14`; `addCalendarDays('2026-12-31', 1) === '2027-01-01'`; `addCalendarDays('2028-02-28', 1) === '2028-02-29'`; `getDayOfWeek('2026-12-13') === 0` (Minggu); `isDateString('2026-02-30') === false`.
- [x] `operational-day.test.ts` (kalender: Sen–Sab buka, Minggu tutup, libur `2026-12-25`):
  - `addOperationalDays('2026-12-06', 7)` (Sabtu → Minggu 13 Des tutup) → `2026-12-14`.
  - Jatuh tempo kena libur 25 Des (Jumat) → geser ke `2026-12-26`.
  - Libur berurutan + Minggu → geser melewati semuanya.
  - `countOverdueOperationalDays('2026-12-23', '2026-12-26')` → hari 24 (Kamis) buka, 25 libur, 26 (Sabtu) buka → **2** (skenario PRD §11.4).
  - `countOverdueOperationalDays(d, d) === 0` dan `until < due` → 0.
  - Kalender tanpa hari buka → `addOperationalDays` melempar `NoOperationalDayError`.
  - `getOperatingStatus`: Senin 07:59 WIB → tutup; 08:00 → buka; 17:00 → tutup; hari libur → tutup + `holidayName`.
- [x] `fine.test.ts`: GOOD tanpa telat → total 0, lines kosong; GOOD telat 3 × 2000 → 6000; DAMAGED telat 2 + default 25000 → 2 baris total 29000; LOST dengan `extraFineAmount` 50000 → pakai 50000; `extraFineAmount` diabaikan untuk GOOD.
- [x] `qr.test.ts`: `QR_ALPHABET.length === 62` & unik; `aB12c` valid; `aB12` / `aB12c3` / `aB-2c` / `aB12 ` invalid; `qrCodeSchema.parse('aB12c') === 'aB12c'` (case dipertahankan).
- [x] `format.test.ts`: `formatRupiah(10000) === 'Rp 10.000'`, `formatDateId('2026-12-14') === '14 Des 2026'`, `buildDocumentNumber('LN', '2026-12-14', 1) === 'LN-20261214-0001'`.
- [x] `schemas.test.ts`: field tak dikenal ditolak (`.strict()`), `borrowSchema` menolak duplikat id, `updateOperatingHoursSchema` menolak semua hari tutup, `updateUserStatusSchema` menolak suspend tanpa alasan, `bookCatalogQuerySchema` mengonversi `categoryIds=a,b`.
- **Gate Fase 2:** `pnpm --filter @perpus/shared test` hijau, `typecheck` & `lint` lulus, `build` menghasilkan `dist`.

---

## Fase 3 — Database: Prisma Schema, Migrasi & Seed

### 3.1 Setup Prisma 7 di `apps/api`
- [x] Pasang `@prisma/client@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg@^8.23.1` (dependency) serta `prisma@^7.10.1`, `@types/pg`, `dotenv@^18.0.10`, `tsx@^4.23.16` (dev) — keputusan **D18** (pakai rilis stabil GA 7.10.x, hindari `8.0.0-rc`). Tambahkan `allowBuilds` Prisma bila diminta pnpm v12.
- [x] Buat `apps/api/prisma.config.ts` memakai `import 'dotenv/config'` dan `defineConfig` dari `prisma/config` (`schema: 'prisma/schema.prisma'`, `migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' }`, `datasource: { url: env('DATABASE_URL') }`).
- [x] Tambahkan di `apps/api/package.json` script `db:migrate`, `db:deploy`, `db:seed`, `db:reset`, `db:studio`, `db:generate`, `db:test:prepare`.
- **Verifikasi:** `pnpm --filter @perpus/api exec prisma -v` menampilkan versi `7.10.x`.

### 3.2 Tulis `schema.prisma`
- [x] Gunakan header Prisma 7: `generator client { provider = "prisma-client"  output = "../src/generated/prisma" }` dan `datasource db { provider = "postgresql" }` (tanpa `url` di `schema.prisma` karena dikelola `prisma.config.ts`). Salin draft plan §6.1 lalu lengkapi seluruh field yang ditulis singkat (`createdAt`/`updatedAt` dengan `@default(now()) @db.Timestamptz(6)` / `@updatedAt @db.Timestamptz(6)`, tipe `@db.Uuid`, `@db.VarChar(n)`).
- [x] Definisikan 8 enum: `Role`, `UserStatus`, `CopyStatus`, `LoanStatus`, `ReturnCondition`, `FineType`, `FineStatus`, `NotificationType`.
- [x] Definisikan 17 model: `User`, `RefreshToken`, `Category`, `Rack`, `Book`, `BookCategory`, `BookCopy`, `Loan`, `LoanRenewal`, `Fine`, `Review`, `Notification`, `OperatingHour`, `Holiday`, `SystemSetting`, `DocumentCounter`, `AuditLog`.
- [x] Pastikan semua relasi ganda ke `User` punya nama relasi eksplisit (`MemberLoans`, `BorrowStaff`, `ReturnStaff`, `MemberFines`, `FinePaidBy`, `FineWaivedBy`, `ReviewAuthor`, `ReviewModerator`).
- [x] Pastikan aturan `onDelete` sesuai plan: `Cascade` (refresh_tokens, book_categories, book_copies→book, loan_renewals, reviews, notifications), `Restrict` (loans→member/copy/borrowStaff, fines→loan/member, renewals→user), `SetNull` (books→rack, returnedByStaff, paidByStaff, waivedByAdmin, moderatedBy, audit actor).
- [x] Pastikan seluruh index plan §6.1 ada, termasuk `@@index([userId, isRead, createdAt(sort: Desc)])` di `Notification`.
- [x] Jalankan `prisma format` dan `prisma validate`.
- **Verifikasi:** `prisma validate` sukses tanpa warning.

### 3.3 Migrasi awal + SQL kustom
- [x] `pnpm --filter @perpus/api exec prisma migrate dev --name init --create-only`.
- [x] Edit file `migrations/<ts>_init/migration.sql`, tambahkan di **akhir** file (plan §6.2):
  - `CREATE EXTENSION IF NOT EXISTS pg_trgm;` (letakkan di **awal** file).
  - CHECK `reviews_rating_range`, `fines_amount_positive`, `operating_hours_dow`.
  - `CREATE UNIQUE INDEX "loans_one_active_per_copy" ON "loans"("bookCopyId") WHERE "status" = 'BORROWED';`
  - `CREATE INDEX "books_title_trgm" ON "books" USING gin ("title" gin_trgm_ops);` dan `"books_author_trgm"` untuk `author`.
- [x] Jalankan `prisma migrate dev` (menerapkan migrasi) lalu `prisma generate`. *(Migrasi diterapkan di `perpus_db` dan diverifikasi dengan `prisma migrate status`/`db:deploy`, lalu `db:generate` menghasilkan Prisma Client 7.10.1.)*
- [x] Terapkan juga ke DB test: `DATABASE_URL=$DATABASE_URL_TEST prisma migrate deploy` (buat script `db:test:prepare`).
- **Verifikasi:** di `psql`: `\d loans` menampilkan partial unique index; `INSERT` review rating 6 ditolak CHECK; `SELECT 'aB12c' = 'Ab12c'` → `f`.

### 3.4 Prisma client singleton & helper DB
- [x] Buat `src/config/prisma.ts` mengimpor `PrismaClient` dari `../generated/prisma/client.js` dan `PrismaPg` dari `@prisma/adapter-pg` (`new PrismaPg({ connectionString: process.env.DATABASE_URL })`), mengekspor `prisma` (singleton; simpan di `globalThis` saat dev agar `tsx watch` tidak membuat banyak koneksi).
- [x] Buat `src/lib/db-types.ts` berisi alias `type Tx = Prisma.TransactionClient` dan `type Db = PrismaClient | Tx` (diimpor dari `../generated/prisma/client.js`).
- [x] Buat `src/lib/selects.ts` berisi `userPublicSelect` (semua field **kecuali** `passwordHash`) dengan `satisfies Prisma.UserSelect`.
- **Verifikasi:** typecheck api lulus.

### 3.5 Generator QR (dibutuhkan seed)
- [x] Buat lebih awal `src/lib/app-error.ts` (spesifikasi lengkap di 4.2) karena dipakai generator.
- [x] Pastikan `@perpus/shared` sudah di-build (`pnpm --filter @perpus/shared build`) sebelum menjalankan seed/api.
- [x] Buat `src/utils/qr-generator.ts`: `randomQrCandidate()` → 5× `QR_ALPHABET[crypto.randomInt(0, 62)]`.
- [x] Buat `src/modules/qr/qr-code.service.ts` → `generateUniqueQrCodes(tx: Tx, count: number): Promise<string[]>` persis algoritma plan §8.1:
  - Konstanta `QR_LOCK_KEY = 50_001` (bigint konstan) → `await tx.$executeRaw\`SELECT pg_advisory_xact_lock(${QR_LOCK_KEY})\``.
  - Per ronde: 2 query batch (`user.findMany({ where: { memberQrCode: { in } }, select })` & `bookCopy.findMany(...)`), bukan per kandidat.
  - Lempar `AppError('QR_GENERATION_FAILED')` setelah `QR_MAX_RETRY` ronde.
- [x] Tulis unit test dengan mock tx: memastikan kandidat yang sudah dipakai tidak dikembalikan dan jumlah hasil = `count` serta tidak ada duplikat.
- **Verifikasi:** test hijau.

### 3.6 Seed data (`prisma/seed.ts` + `prisma/seed-data/*.ts`)
- [x] `seed-data/settings.ts`: 9 key default dari `DEFAULT_SETTINGS` shared → `upsert` (update **tidak** menimpa nilai yang sudah diubah admin: gunakan `update: {}`). *(Diimplementasikan dengan `createMany({ skipDuplicates: true })` = 1 query SQL `ON CONFLICT DO NOTHING` yang identik secara semantik.)*
- [x] `seed-data/operating-hours.ts`: 7 baris (Sen–Jum 08:00–17:00 buka, Sab 08:00–13:00 buka, Min tutup) → `upsert` by `dayOfWeek`. *(Diimplementasikan batch `createMany({ skipDuplicates: true })`.)*
- [x] `seed-data/holidays.ts`: minimal 12 libur nasional Des 2026 – Des 2027 (tanggal + nama Indonesia) → `upsert` by `date` (pakai `dateStringToUtcDate`). *(17 hari libur nasional, batch `createMany({ skipDuplicates: true })`.)*
- [x] `seed-data/users.ts`: admin, staff, 6 member (member6 `SUSPENDED` + `suspendedReason`), password di-hash bcrypt 12; member mendapat QR dari `generateUniqueQrCodes` dalam transaksi; `upsert` by email (QR hanya dibuat jika user baru).
- [x] `seed-data/catalog.ts`: 6 kategori (Fiksi, Teknologi, Sejarah, Sains, Bisnis, Pengembangan Diri), 5 rak (`A-01`…`C-01` + lokasi), ±24 buku dengan penulis berulang (agar content-based terasa), 1–4 eksemplar/buku via QR generator; upsert by `isbn` atau kombinasi `title+author` (cari dulu dalam 1 query `findMany`). *(25 buku, 66 eksemplar.)*
- [x] `seed-data/scenarios.ts` (hanya dijalankan jika tabel `loans` masih kosong):
  - ±30 pinjaman `RETURNED` historis tersebar 120 hari terakhir lintas member1–5 (pola minat berbeda per member).
  - Ulasan dari member yang pernah meminjam (rating 3–5) → recalc `averageRating`/`reviewCount` per buku dengan 1 query `groupBy` lalu `$transaction` batch update.
  - member3: 1 pinjaman aktif dengan `dueDate` = 5 hari lalu (overdue).
  - member4: 1 pinjaman `RETURNED` terlambat + 1 `Fine` `LATE` `UNPAID`.
  - member1: 1 pinjaman aktif jatuh tempo besok (uji cron H-1).
  - 1 eksemplar `DAMAGED`, 1 `LOST`.
  - Gunakan `document_counters` untuk `loanCode` agar urutan konsisten.
- [x] `seed.ts`: jalankan berurutan, bungkus tiap bagian dengan log, akhiri dengan `console.table` kredensial + QR member + 5 QR eksemplar tersedia + QR eksemplar sedang dipinjam; selalu `prisma.$disconnect()` di `finally`.
- **Verifikasi:** `pnpm db:seed` dua kali berturut-turut → tidak error dan jumlah baris tidak bertambah pada run kedua (cek `SELECT count(*)` per tabel).
- **Gate Fase 3:** migrasi bersih di `perpus_db` & `perpus_test`, seed idempoten, `prisma studio` menampilkan data skenario.

---

## Fase 4 — Kerangka API, Middleware & Test Harness

### 4.1 Dependensi & script api
- [x] Pasang dependency versi terbaru: `express@^5.3.0`, `zod@^4.6.7`, `bcryptjs@^3.0.3`, `jsonwebtoken@^9.0.3`, `cookie-parser@^1.4.7`, `helmet@^9.0.0`, `cors@^2.8.6`, `express-rate-limit@^8.7.6`, `multer@^2.5.0`, `node-cron@^4.6.0`, `pino@^10.4.0`, `pino-http@^11.0.0`, `dotenv@^18.0.10`.
- [x] Pasang dev versi terbaru: `tsx@^4.23.16`, `tsup@^9.0.0`, `vitest@^5.1.2`, `supertest@^7.3.2`, `pino-pretty`, `@types/express`, `@types/jsonwebtoken`, `@types/cookie-parser`, `@types/cors`, `@types/multer`, `@types/supertest` (`bcryptjs@3` & `node-cron@4` sudah menyertakan tipe TS bawaan).
- [x] Script: `dev: tsx watch --env-file=.env src/server.ts`, `build: tsup src/server.ts --format esm --clean --no-config`, `start: node --env-file=.env dist/server.js`, `typecheck: tsc --noEmit`, `test: vitest run`, `job:reminders: tsx --env-file=.env scripts/run-reminders.ts`.
- **Verifikasi:** `pnpm --filter @perpus/api typecheck` lulus.

### 4.2 Konfigurasi & library inti
- [x] `src/config/env.ts`: schema Zod untuk seluruh variabel plan §4.3 (`PORT` coerce int, `JWT_ACCESS_SECRET` min 32, `BCRYPT_ROUNDS` 10–12, `CRON_ENABLED` boolean, `APP_TIMEZONE` default `Asia/Jakarta`); `process.exit(1)` dengan pesan jelas jika gagal.
- [x] `src/lib/app-error.ts`: `class AppError extends Error { code: ErrorCode; status: number; details: unknown[] }`, konstruktor `(code, message?, details?)` mengambil default dari `ERROR_CODES`.
- [x] `src/lib/response.ts`: `sendSuccess<T>(res, data, opts?: { message?: string; meta?: PaginatedMeta; status?: number })` → `{ success: true, message, data, meta? }`.
- [x] `src/lib/clock.ts`: `now(): Date`, `todayLocal(): DateString` (pakai `env.APP_TIMEZONE`), plus `setClockForTesting(fn)` / `resetClock()`.
- [x] `src/lib/logger.ts`: pino dengan `redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash', '*.currentPassword', '*.newPassword']`, transport `pino-pretty` hanya di development.
- [x] `src/lib/request-context.ts`: helper `getClientIp(req)`.
- **Verifikasi:** typecheck lulus.

### 4.3 Middleware
- [x] `middlewares/validate.ts`: `validate({ body?, query?, params? })` → parse dengan `safeParse`, gagal → `AppError('VALIDATION_ERROR', 'Data yang dikirim tidak valid', issues.map(i => ({ path: i.path.join('.'), message: i.message })))`; sukses → simpan ke `res.locals.validated = { body, query, params }`. Sediakan helper bertipe `getValidated<TBody, TQuery, TParams>(res)` agar controller tidak memakai `any`. (Express 5: `req.query` read-only — jangan menimpa.)
- [x] `middlewares/authenticate.ts`: baca `Authorization: Bearer <token>`, `jwt.verify` (algoritma `HS256` eksplisit), `TokenExpiredError` → `TOKEN_EXPIRED`, lainnya → `UNAUTHENTICATED`; set `req.user = { id, role }` (augmentasi tipe di `src/types/express.d.ts`). `optionalAuth`: sama tapi tidak error jika header kosong; token invalid tetap diabaikan (anggap guest).
- [x] `middlewares/require-role.ts`: `requireRole(...roles: Role[])` → 401 jika `req.user` kosong, 403 `FORBIDDEN` jika role tidak termasuk.
- [x] `middlewares/rate-limit.ts`: `loginLimiter` (windowMs 15 menit, limit 10), `registerLimiter` (60 menit, limit 5), `standardHeaders: 'draft-7'`, `handler` mengembalikan bentuk error standar `RATE_LIMITED`. Nonaktifkan (`skip`) saat `NODE_ENV=test`.
- [x] `middlewares/error-handler.ts`: mapping plan §7.1 (AppError, ZodError, Prisma `P2002`→409 dengan field dari `meta.target`, `P2025`→404, `P2003`→409, `MulterError` `LIMIT_FILE_SIZE`→413 `FILE_TOO_LARGE`, `SyntaxError` body JSON→400); log error 5xx dengan pino; produksi tidak menyertakan stack.
- [x] `middlewares/not-found.ts`: 404 `NOT_FOUND` "Endpoint tidak ditemukan".
- **Verifikasi:** unit test `validate` & `error-handler` (tanpa DB).

### 4.4 App & server
- [x] `src/app.ts` → `createApp()`: `app.disable('x-powered-by')`, `app.set('trust proxy', 1)` hanya jika env `TRUST_PROXY=true`, `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })`, `cors({ origin: env.CORS_ORIGIN, credentials: true })`, `express.json({ limit: '100kb' })`, `cookieParser()`, `pinoHttp`, `express.static(path.resolve('uploads'), { index: false, dotfiles: 'deny', maxAge: '7d' })` di `/uploads`, `GET /api/health` (`SELECT 1` + timestamp), router per modul di `/api`, `notFound`, `errorHandler`.
- [x] `src/routes.ts`: satu file yang me-mount seluruh router modul (diisi bertahap per fase).
- [x] `src/server.ts`: `createApp().listen(env.PORT)`, log URL, start scheduler jika `CRON_ENABLED` (diisi Fase 8), handler `SIGINT`/`SIGTERM` → `server.close()`, stop cron, `prisma.$disconnect()`.
- [x] Buat folder `uploads/covers/` + `.gitkeep`; pastikan folder dibuat otomatis saat boot (`fs.mkdirSync(..., { recursive: true })`).
- **Verifikasi:** `pnpm --filter @perpus/api dev` → `curl localhost:3000/api/health` = `{ success: true, ... }`; `curl localhost:3000/api/xyz` = 404 format standar.

### 4.5 Test harness integrasi
- [x] `vitest.config.ts` api: `environment: 'node'`, `pool: 'forks'`, `maxWorkers: 1` & `fileParallelism: false` (Vitest 5 single-fork), `setupFiles: ['tests/setup.ts']`, `env.DATABASE_URL = DATABASE_URL_TEST`, `testTimeout: 20000`.
- [x] `tests/setup.ts`: sebelum tiap file → `TRUNCATE` semua tabel (kecuali `_prisma_migrations`) dengan `RESTART IDENTITY CASCADE` dalam 1 statement, lalu seed minimum (settings default, operating hours, 1 admin, 1 staff).
- [x] `tests/helpers/factories.ts`: `createMember()`, `createBookWithCopies(n)`, `createLoan({...})`, `createFine(...)` (memakai prisma langsung, tetap batch).
- [x] `tests/helpers/auth.ts`: `loginAs(role)` → mengembalikan `{ accessToken, cookie, user }`; `authHeader(token)`.
- [x] `tests/helpers/clock.ts`: wrapper `setClockForTesting` untuk menetapkan "hari ini".
- [x] Test pertama `tests/integration/health.test.ts`.
- **Gate Fase 4:** `pnpm --filter @perpus/api test` hijau, server boot tanpa error, format error standar terbukti.

---

## Fase 5 — Auth, Users, Settings, Jam Operasional, Hari Libur & Audit (Backend)

### 5.1 Service pendukung lintas modul
- [x] `modules/audit-logs/audit.service.ts`: `recordAudit(db: Db, input: { actorId, action, entityType, entityId?, metadata?, ip? })` — dipanggil dengan `tx` di dalam transaksi bisnis.
- [x] `modules/settings/settings.service.ts`: `getSettings(db): Promise<SystemSettingsDto>` (1 query `findMany`, merge dengan `DEFAULT_SETTINGS`, parse via `systemSettingsSchema` — gagal parse → log warn & pakai default per key), `getPublicSettings(db)`.
- [x] `modules/operating-hours/calendar.service.ts`: `getOperatingCalendar(db, { from?, to? })` → 2 query (`operatingHour.findMany`, `holiday.findMany` rentang default today−30 s.d. today+400 hari) → `buildOperatingCalendar`.
- [x] `modules/notifications/notification.service.ts`: `notify(db, { userId, type, title, message, metadata?, referenceKey? })` dan `notifyMany(db, items)` (memakai `createMany`).
- [x] `lib/document-number.ts`: `nextDocumentNumbers(tx, prefix: 'LN' | 'RC', date: DateString, count = 1): Promise<string[]>` memakai raw SQL `INSERT INTO document_counters (key, value, "updatedAt") VALUES (${key}, ${count}, now()) ON CONFLICT (key) DO UPDATE SET value = document_counters.value + ${count}, "updatedAt" = now() RETURNING value` → hasilkan nomor `value-count+1 … value`.
- **Verifikasi:** test integrasi `document-number.test.ts`: 20 panggilan paralel menghasilkan 20 nomor unik berurutan.

### 5.2 Modul `auth`
- [x] `auth/token.service.ts`:
  - `signAccessToken(user)` (payload `{ sub, role }`, `expiresIn` env, `algorithm: 'HS256'`).
  - `issueRefreshToken(tx, userId)` → token `crypto.randomBytes(48).toString('base64url')`, simpan `sha256` hex, `expiresAt = now + 7 hari`.
  - `rotateRefreshToken(rawToken)` → cari by hash; tidak ada/expired → `UNAUTHENTICATED`; sudah revoked: jika `revokedAt` < 10 detik lalu & punya `replacedById` → `TOKEN_EXPIRED` (race, plan E4) selain itu (jika punya `replacedById`, yakni reuse pasca-rotasi) revoke **semua** token user + `UNAUTHENTICATED`; valid → dalam transaksi revoke lama (`revokedAt`, `replacedById`) + buat baru.
  - `revokeAllUserTokens(db, userId)`.
  - `setRefreshCookie(res, token)` / `clearRefreshCookie(res)` — opsi identik: `httpOnly: true`, `sameSite: 'lax'`, `secure: env.NODE_ENV === 'production'`, `path: '/api/auth'`, `maxAge: 7 hari`.
- [x] `auth/auth.service.ts`:
  - `register(input)` → cek email (unik, `EMAIL_TAKEN`), `bcrypt.hash` **di luar** transaksi, lalu `$transaction`: `generateUniqueQrCodes(tx, 1)` → `user.create` (role MEMBER, status ACTIVE) dengan `select: userPublicSelect` → `issueRefreshToken` → `recordAudit('USER_CREATE', metadata { self: true })`. Tangkap `P2002` email → `EMAIL_TAKEN`.
  - `login(input)` → `findUnique` email dengan `select { ...userPublicSelect, passwordHash }`; jika tidak ada jalankan `bcrypt.compare` terhadap `DUMMY_HASH` konstan lalu `INVALID_CREDENTIALS`; sukses → access + refresh token. SUSPENDED **tetap boleh** login.
  - `refresh(rawToken)`, `logout(rawToken?)` (idempoten — tanpa cookie tetap 200).
  - `getMe(userId)` → user + `MemberCardDto` (activeLoans via `loan.count`, `maxBooksPerMember` dari settings).
  - `updateMe(userId, input)`, `changePassword(userId, input)` → verifikasi pw lama (`INVALID_CREDENTIALS` dengan pesan "Password saat ini salah"), hash baru, `revokeAllUserTokens` lalu terbitkan refresh token baru untuk sesi sekarang.
- [x] `auth/auth.controller.ts` & `auth/auth.routes.ts` (endpoint plan §7.3; `loginLimiter`/`registerLimiter`; `/me` & `/change-password` memakai `authenticate`).
- [x] Response login/register/refresh: `{ user: AuthUserDto, accessToken }` (refresh token **hanya** di cookie).
- [x] Test `tests/integration/auth.test.ts`:
  - Register sukses → 201, `memberQrCode` cocok regex, `passwordHash` tidak ada di body, cookie `refresh_token` `HttpOnly; SameSite=Lax; Path=/api/auth`.
  - Register email duplikat (beda kapitalisasi `A@x.com` vs `a@x.com`) → 409.
  - Field tak dikenal (`role: 'ADMIN'`) → 400 (tidak bisa eskalasi role).
  - Login salah → 401 pesan generik; login SUSPENDED → 200.
  - Refresh → token lama tidak bisa dipakai lagi (setelah 10 dtk ⇒ revoke all; mock clock).
  - Logout → refresh berikutnya 401.
  - `GET /auth/me` tanpa token → 401; token kedaluwarsa → `TOKEN_EXPIRED`.
  - Change password → refresh token lama ditolak.
- **Verifikasi:** test hijau.

### 5.3 Modul `users`
- [x] `users.repository.ts`: `listUsers(filter, pagination)` (`where` role/status/search `OR` name/email/phone `contains insensitive`, **plus** `memberQrCode` exact equals jika `search` cocok regex QR — tanpa ubah case), `Promise.all([count, findMany(select userPublicSelect, orderBy createdAt desc)])`.
- [x] `users.service.ts`:
  - `list(actor, query)` → STAFF dipaksa `role = 'MEMBER'`.
  - `create(actor, input)` → STAFF hanya `MEMBER` (`FORBIDDEN`), MEMBER → QR generator dalam transaksi; audit `USER_CREATE`.
  - `getDetail(actor, id)` → STAFF hanya untuk MEMBER (selain itu 404); stats via `Promise.all([loan.count aktif, loan.count total, fine.aggregate UNPAID sum])`.
  - `update(actor, id, input)` → aturan akses sama; ADMIN tidak boleh mengubah role dirinya sendiri; email unik.
  - `updateStatus(actor, id, input)` → STAFF hanya member; tidak bisa suspend diri sendiri; transaksi: update status/`suspendedReason` (dikosongkan saat ACTIVE) → `revokeAllUserTokens` bila SUSPENDED → `notify ACCOUNT_STATUS` → audit `USER_STATUS_CHANGE`.
  - `remove(actor, id)` → ADMIN only, bukan diri sendiri, cek `Promise.all([loan.count, fine.count, review.count, loanRenewal.count])` → `USER_HAS_HISTORY`; audit `USER_DELETE`.
- [x] Controller & routes (`authenticate` + `requireRole('STAFF','ADMIN')`, `DELETE` hanya `ADMIN`).
- [x] Test `users.test.ts`: STAFF list hanya member walau kirim `role=ADMIN`; STAFF buat STAFF → 403; suspend member → refresh token member revoked & notifikasi tercipta; hapus user dengan riwayat → 409; respons tidak pernah memuat `passwordHash`; pencarian QR case-sensitive (`aB12c` ≠ `AB12C`).

### 5.4 Modul `settings`
- [x] Routes: `GET /settings` (`optionalAuth`; guest/member → public subset; STAFF/ADMIN → semua), `PUT /settings` (ADMIN).
- [x] `update(actor, input)` → ambil nilai lama, `$transaction([...upserts])` (array batch, satu round-trip transaksi), audit `SETTINGS_UPDATE` dengan `{ before, after }` hanya untuk key yang berubah.
- [x] Test: guest tidak menerima `damaged_fine_default`; STAFF `PUT` → 403; ADMIN update `maxBooksPerMember: 5` → `GET` memantulkan nilai baru; nilai negatif → 400.

### 5.5 Modul `operating-hours` & `holidays`
- [x] `GET /operating-hours` (publik) → `{ hours: OperatingHourDto[7] (urut Senin→Minggu untuk tampilan), status: getOperatingStatus(...), upcomingHolidays: ≤10 mulai hari ini }`.
- [x] `PUT /operating-hours` (ADMIN) → validasi schema, transaksi `upsert` 7 baris (batch array), audit.
- [x] `GET /holidays` (publik, filter `year` atau `from/to`, urut `date asc`), `POST /holidays` (ADMIN, tanggal duplikat → 409 `HOLIDAY_EXISTS`), `DELETE /holidays/:id` (ADMIN). Semua tanggal dikembalikan sebagai `DateString`.
- [x] Test: status buka/tutup dengan clock dimock (Senin 10:00 WIB buka; Minggu tutup; tanggal libur tutup); `PUT` dengan semua hari tutup → 400; `POST` libur duplikat → 409.

### 5.6 Modul `audit-logs` (API)
- [x] `GET /audit-logs` (ADMIN) filter plan §5.3, `include actor { id, name, role }`, paginasi, urut `createdAt desc`.
- [x] Test: aksi suspend (5.3) menghasilkan baris audit yang bisa difilter `action=USER_STATUS_CHANGE`; STAFF → 403.
- **Gate Fase 5:** seluruh test Fase 4–5 hijau; `grep -rn "passwordHash" apps/api/src` hanya muncul di auth service (login/change-password), users service (create write-only), logger redact, & generated Prisma.

---

## Fase 6 — Katalog: Kategori, Rak, Buku, Eksemplar, Cover & Label QR (Backend)

### 6.1 Modul `categories` & `racks`
- [x] `GET /categories` (publik): daftar urut nama + `bookCount` via `_count: { select: { books: true } }`.
- [x] `POST/PATCH/DELETE /categories/:id` (STAFF/ADMIN): slug otomatis `slugify(name)`; jika slug bentrok, cari slug serupa dalam 1 query (`startsWith`) lalu beri suffix `-2`, `-3`; nama duplikat → 409 `CATEGORY_EXISTS`; delete meng-cascade relasi `book_categories` (buku tetap ada); audit.
- [x] `GET /racks` (publik) + `bookCount`; `POST/PATCH/DELETE` (STAFF/ADMIN): `code` unik → 409 `RACK_CODE_EXISTS`; delete → `books.rackId` menjadi null; audit.
- [x] Test: guest bisa GET; MEMBER POST → 403; duplikat → 409; delete rak membuat buku tanpa rak.

### 6.2 Upload cover (`config/multer.ts`)
- [x] `ALLOWED = { '.jpg': ['image/jpeg'], '.jpeg': ['image/jpeg'], '.png': ['image/png'], '.webp': ['image/webp'] }` (mapping table).
- [x] `fileFilter`: ekstensi (`path.extname(original).toLowerCase()` — boleh karena bukan QR) **dan** mimetype harus cocok → jika tidak, `AppError('INVALID_FILE_TYPE', 'Format gambar harus JPG, PNG, atau WEBP')`.
- [x] `storage`: `destination` = `env.UPLOAD_DIR` absolut; `filename` = `${randomUUID()}${ext}`; `limits: { fileSize: env.UPLOAD_MAX_BYTES, files: 1, fields: 5 }`.
- [x] Helper `lib/files.ts`: `deleteCoverFile(coverUrl)` → resolve path, pastikan masih berada di dalam `UPLOAD_DIR` (cegah traversal), `fs.promises.unlink` dengan `catch` ENOENT.

### 6.3 Modul `books` — repository & katalog
- [x] `books.repository.ts#buildCatalogWhere(query)` → `Prisma.BookWhereInput` sesuai plan §8.6.
- [x] `findCatalogPage(query)`:
  - Sort non-popular: `Promise.all([book.count({ where }), book.findMany({ where, select: bookListSelect, orderBy: [sortMap[sort], { id: 'asc' }], skip, take })])`. `sortMap = { newest: { createdAt: 'desc' }, title: { title: 'asc' }, rating: { averageRating: 'desc' } }`.
  - `bookListSelect` memuat `_count: { select: { copies: true } }`, `categories: { select: { category: { select: { id, name, slug } } } }`, `rack: { select: { id, code, name } }`.
  - Ketersediaan: 1 query `bookCopy.groupBy({ by: ['bookId'], where: { bookId: { in: ids }, status: 'AVAILABLE' }, _count: true })` → `Map`.
  - Sort `popular`: raw SQL `findPopularBookIds(filters, skip, take)` memakai `Prisma.sql` + `Prisma.join` untuk filter (search ILIKE `'%' || ${search} || '%'`, kategori `EXISTS`, rak, tahun, availability `EXISTS`), `ORDER BY loan_count DESC, b.id`; lalu `findMany where id in` dan urutkan ulang mengikuti array id.
- [x] `books.mapper.ts#toBookListItem` → `averageRating: Number(decimal)`, `totalCopies`, `availableCopies`, `categories` flat.
- [x] Test: search `"laskar"` menemukan "Laskar Pelangi" (case-insensitive); filter kategori multi; `availability=available` mengecualikan buku tanpa eksemplar AVAILABLE; sort popular sesuai jumlah loan seed; `limit=101` → 400; meta benar.

### 6.4 Modul `books` — detail & CRUD
- [x] `GET /books/:id` (`optionalAuth`): 1 query detail (`include` rack, categories, `copies { select id, status, qrCode? }`), ringkasan per status dihitung di memori dari copies; `qrCode` eksemplar **hanya** disertakan jika `req.user` STAFF/ADMIN; 5 ulasan terbaru (`isHidden=false`, include user name); 6 buku serupa (kategori sama, exclude diri sendiri, urut rating) — total query tetap (tidak per-item); `viewer` untuk MEMBER: `canReview` (`loan.count where memberId & bookCopy.bookId`) + `myReview`.
- [x] `POST /books` (STAFF/ADMIN, JSON): validasi `rackId` & `categoryIds` ada (1 query `count` per jenis, bandingkan panjang) → `$transaction`: create book + `categories: { createMany }` → jika `initialCopies > 0`: `generateUniqueQrCodes(tx, n)` + `bookCopy.createMany` → audit `BOOK_CREATE`. ISBN duplikat → 409 `ISBN_TAKEN`.
- [x] `PATCH /books/:id`: jika `categoryIds` dikirim → `bookCategory.deleteMany` + `createMany` dalam transaksi; audit `BOOK_UPDATE` (field berubah saja).
- [x] `PUT /books/:id/cover`: route `upload.single('cover')` → service update `coverUrl = /uploads/covers/<file>`; jika buku tidak ada / DB gagal → hapus file baru; sukses → hapus file lama. `DELETE /books/:id/cover` → set null + hapus file.
- [x] `DELETE /books/:id`: hitung `loan.count where bookCopy.bookId & status BORROWED` → `BOOK_HAS_ACTIVE_LOANS`; `loan.count` total → `BOOK_HAS_LOAN_HISTORY`; selain itu delete (cascade copies & kategori) + hapus file cover + audit.
- [x] Test: guest tidak melihat `qrCode` eksemplar, STAFF melihat; create dengan `initialCopies: 5` → 5 QR unik valid; upload `.gif` → 400; upload 3MB → 413; upload `.png` sukses dan file ada di disk; hapus buku dengan riwayat → 409; MEMBER `viewer.canReview` true hanya bila pernah pinjam.

### 6.5 Modul `copies`
- [x] `GET /books/:id/copies` (STAFF/ADMIN): filter `status`, `include loans { where status BORROWED, select loanCode, dueDate, member { id, name, memberQrCode } }` (relasi, bukan loop), urut `createdAt`.
- [x] `POST /books/:id/copies`: `quantity` 1–100 → transaksi QR batch + `createMany` + `findMany` hasil → audit `COPY_CREATE` (metadata `{ quantity, qrCodes }`).
- [x] `PATCH /copies/:copyId`: tolak jika status sekarang `BORROWED` (`COPY_IS_BORROWED`, "Eksemplar sedang dipinjam; proses melalui pengembalian"); update status/`conditionNotes`; audit.
- [x] `DELETE /copies/:copyId`: tolak bila `BORROWED` atau punya riwayat loan (D8); audit.
- [x] `POST /copies/print-labels`: `findMany where id in` + `book { title }` + `book.rack { code }`; urutkan sesuai input; validasi semua id ditemukan (yang hilang dilaporkan di `details`); sertakan `libraryName` dari settings.
- [x] Test: bulk 100 → 100 QR unik & tidak bentrok dengan `memberQrCode` mana pun; ubah eksemplar BORROWED → 409; print-labels mengembalikan urutan sesuai input.
- **Gate Fase 6:** test Fase 6 hijau; tidak ada query di dalam loop (cek manual `books.*`, `copies.*`).

---

## Fase 7 — Transaksi Inti: QR Lookup, Pinjam, Kembali, Perpanjang & Denda (Backend)

### 7.1 Service kelayakan member (`modules/loans/member-eligibility.service.ts`)
- [x] `evaluateMemberEligibility(db, memberId, ctx: { today, settings, calendar })` → jalankan paralel: `user.findUnique (select id,name,role,status,memberQrCode,suspendedReason)`, `loan.count aktif`, `fine.aggregate UNPAID _sum.amount`, `loan.count where BORROWED & dueDate < today`.
- [x] Bangun `blockReasons` berurutan sesuai PRD §4.3 langkah 4 menggunakan **array aturan** (`[{ code, test, message }]`), bukan if/else berantai: `NOT_A_MEMBER` → `MEMBER_SUSPENDED` → `MEMBER_HAS_UNPAID_FINES` (pesan `Member memiliki tunggakan denda ${formatRupiah(total)} yang belum dilunasi`) → `MEMBER_HAS_OVERDUE_LOANS` → `BORROW_QUOTA_EXCEEDED`.
- [x] Return `MemberEligibilityDto` + `estimatedDueDate = addOperationalDays(today, settings.loanDurationDays, calendar)`.
- [x] Varian `assertCanBorrow(...)` melempar `AppError` dari alasan pertama.

### 7.2 Modul `qr` — Smart lookup
- [x] Route `GET /qr/:code` (STAFF/ADMIN) + `validate({ params: z.object({ code: qrCodeSchema }).strict() })`.
- [x] Service: `Promise.all([user.findUnique({ where: { memberQrCode: code } }), bookCopy.findUnique({ where: { qrCode: code }, include book+rack+loans aktif+member })])`; member → `{ type: 'MEMBER', ... }`; copy → `{ type: 'BOOK_COPY', ... }`; keduanya null → `QR_NOT_FOUND`.
- [x] Test: `aB12c` terdaftar, `GET /qr/Ab12c` → 404, `GET /qr/AB12C` → 404, `GET /qr/aB12c` → 200; `GET /qr/aB1` → 400; MEMBER mengakses → 403; member overdue → `canBorrow=false` dengan reason `MEMBER_HAS_OVERDUE_LOANS`.

### 7.3 Peminjaman (`POST /loans/borrow`)
- [x] Implementasi `loans.service.ts#borrowLoans(actor, input, ip)` persis plan §8.3 langkah 1–9 (settings & kalender diambil **sebelum** transaksi; `today` dari `clock`).
- [x] Pesan per status eksemplar via mapping `COPY_UNAVAILABLE_MESSAGE = { BORROWED: 'sedang dipinjam', DAMAGED: 'dalam kondisi rusak', LOST: 'berstatus hilang' }` → `Eksemplar ${qr} ${msg}`; sertakan daftar eksemplar bermasalah di `details`.
- [x] Tangkap `P2002` dari partial unique index → ubah menjadi `COPY_NOT_AVAILABLE`.
- [x] Notifikasi `LOAN_CREATED`: judul "Peminjaman berhasil", pesan memuat judul buku & `formatDateId(dueDate)`, metadata `{ loanIds, bookIds }`.
- [x] Test `borrow.test.ts`:
  - Sukses 2 eksemplar → 2 loan, copy `BORROWED`, `availableCopies` berkurang, `dueDate` sesuai `addOperationalDays` (clock dimock Minggu → bergeser dari Minggu).
  - Member SUSPENDED / denda UNPAID / overdue / kuota penuh → 422 dengan `code` spesifik masing-masing.
  - Eksemplar DAMAGED → 409 dengan pesan rusak.
  - 2 eksemplar dari judul sama dalam 1 request → 422 `DUPLICATE_TITLE_LOAN`; judul yang sedang dipinjam → 422.
  - **Konkurensi**: `Promise.all` 2 request borrow eksemplar sama untuk 2 member → tepat 1 sukses (201) & 1 gagal (409); DB hanya 1 loan aktif.
  - **Konkurensi kuota**: member kuota tersisa 1, 2 request paralel eksemplar berbeda → tepat 1 sukses.
  - `loanCode` format `LN-YYYYMMDD-NNNN` dan berurutan.
  - Audit `LOAN_BORROW` tercatat dengan `actorId` staff.

### 7.4 Pengembalian
- [x] `GET /loans/return-preview/:copyQrCode` → plan §8.4 (preview tanpa mutasi); copy tidak ditemukan → `QR_NOT_FOUND`; tanpa loan aktif → 404 `NO_ACTIVE_LOAN` "Eksemplar ini tidak sedang dipinjam".
- [x] `POST /loans/:loanId/return` → plan §8.4 langkah 1–6; mapping `RETURN_CONDITION_TO_COPY_STATUS` dari shared; receipt `RC-…` dibuat per denda PAID dalam 1 panggilan `nextDocumentNumbers(tx, 'RC', today, n)`.
- [x] Notifikasi via `notifyMany`: `LOAN_RETURNED` + (`FINE_PAID` "Denda Rp X telah dilunasi" atau `FINE_ISSUED` "Kamu memiliki denda Rp X").
- [x] Test `return.test.ts`:
  - Tepat waktu GOOD → tanpa fine, copy AVAILABLE, `availableCopies` +1.
  - Terlambat lintas Minggu + libur (clock dimock) → `overdueDays` hanya hari buka, `amount = days × lateFinePerDay`.
  - DAMAGED tanpa `extraFineAmount` → pakai default 25000; LOST dengan 50000 → pakai 50000; copy status DAMAGED/LOST dan `availableCopies` tidak bertambah.
  - `payFinesNow=true` → fine PAID + receipt + `paidByStaffId`; `false` → UNPAID dan member terblokir saat lookup.
  - Return 2× paralel → 1 sukses, 1 `LOAN_ALREADY_RETURNED`.
  - Nominal denda dihitung server (klien tidak bisa mengirim `lateFine`).

### 7.5 Perpanjangan (`POST /loans/:loanId/renew`)
- [x] Route: `authenticate` + `requireRole('MEMBER','STAFF','ADMIN')`; service mengecek kepemilikan untuk MEMBER (bukan pemilik → 404).
- [x] Implementasi plan §8.5 dengan array aturan berurutan; `renewedByUserId = actor.id`.
- [x] Test `renew.test.ts`: member renew milik sendiri sukses (`dueDate` baru = `addOperationalDays(oldDue, 7)`, `renewalCount=1`, `LoanRenewal` tercatat, notifikasi `LOAN_RENEWED`); renew ke-2 saat `maxRenewals=1` → `RENEWAL_LIMIT_REACHED`; renew setelah jatuh tempo → `LOAN_OVERDUE_CANNOT_RENEW`; renew pada hari-H jatuh tempo → **sukses**; punya denda UNPAID → ditolak; punya loan lain overdue → ditolak; SUSPENDED → ditolak; member lain → 404; STAFF renew milik member → sukses.

### 7.6 Daftar & detail pinjaman
- [x] `GET /loans`: filter `status`, `overdue=true` (`status BORROWED & dueDate < today`), `memberId` (dipaksa untuk MEMBER), `search` (loanCode exact/prefix, nama member, judul buku, QR eksemplar exact), rentang `borrowedAt` (konversi rentang tanggal lokal → instant UTC awal/akhir hari WIB); `select` ringkas + member + copy + book; urut `borrowedAt desc`; mapper menambahkan `isOverdue`, `daysUntilDue`, `overdueDays` (kalender diambil sekali per request).
- [x] `GET /loans/:loanId`: include renewals (+ nama pemroses), fines, staff peminjam/pengembali; MEMBER bukan pemilik → 404.
- [x] Test: MEMBER hanya melihat miliknya meskipun mengirim `memberId` lain; filter overdue akurat.

### 7.7 Modul `fines`
- [x] `GET /fines`: filter plan; MEMBER dipaksa miliknya; include loan (loanCode, judul buku) & member; `summary.unpaidTotal` via `aggregate` dengan filter yang sama.
- [x] `POST /fines/:id/pay` (STAFF/ADMIN): transaksi → `fine.updateMany({ where: { id, status: 'UNPAID' }, data: { status: 'PAID', paidAt, paidByStaffId, receiptNumber } })` → count 0 → cek eksistensi (404 vs `FINE_NOT_UNPAID`) → notifikasi `FINE_PAID` → audit `FINE_PAY`.
- [x] `POST /fines/:id/waive` (ADMIN): sama dengan kondisi UNPAID → `WAIVED`, `waivedByAdminId`, `waivedAt`, `waiveReason`; notifikasi; audit `FINE_WAIVE`.
- [x] `GET /fines/:id/receipt`: hanya fine PAID; MEMBER hanya miliknya; data: receipt number, tanggal, member, buku, tipe, hari telat, nominal, petugas, nama & alamat perpustakaan.
- [x] Test: bayar 2× paralel → 1 sukses; STAFF waive → 403; waive tanpa alasan → 400; setelah semua denda lunas member kembali `canBorrow=true`.
- **Gate Fase 7:** seluruh skenario PRD §11 nomor 1–5 tercakup test integrasi hijau.

---

## Fase 8 — Ulasan, Rekomendasi, Notifikasi & Cron (Backend)

### 8.1 Modul `reviews`
- [x] `reviews.service.ts#recalculateBookRating(tx, bookId)` → `review.aggregate({ where: { bookId, isHidden: false }, _avg: { rating: true }, _count: true })` → `book.update({ averageRating: round2(avg ?? 0), reviewCount })`.
- [x] `GET /books/:bookId/reviews`: publik; `includeHidden=true` hanya untuk STAFF/ADMIN (pakai `optionalAuth`); include `user { id, name }`; paginasi; urut `createdAt desc`.
- [x] `GET /reviews` (STAFF/ADMIN): daftar semua ulasan lintas buku (filter `isHidden`, `rating`, `search` judul/komentar/nama member, paginasi, include `book { id, title }` & `user { id, name }`) untuk halaman moderasi tanpa N+1.
- [x] `POST /books/:bookId/reviews` (MEMBER): transaksi → cek buku ada → eligibility `loan.count({ where: { memberId, bookCopy: { bookId } } }) > 0` else `REVIEW_NOT_ELIGIBLE` → `upsert` by `bookId_userId` (status `isHidden` yang sudah dimoderasi tidak di-reset otomatis) → recalc → 201 (baru) / 200 (update).
- [x] `PATCH /reviews/:id/moderation` (STAFF/ADMIN): set `isHidden`, `hiddenReason`, `moderatedById` → recalc → audit `REVIEW_MODERATE`.
- [x] `DELETE /reviews/:id`: MEMBER hanya milik sendiri (selain itu 404), STAFF/ADMIN semua → recalc → audit bila oleh staff.
- [x] Test: member tanpa riwayat → 403; dengan riwayat RETURNED → sukses; review kedua = update (tetap 1 baris); rating 0/6 → 400; komentar 1001 char → 400; `averageRating` & `reviewCount` tepat setelah create/update/hide/delete (contoh 5 & 4 → 4.50).

### 8.2 Modul `recommendations`
- [x] `recommendations.repository.ts#findPersonalized(userId, limit)` → satu raw SQL CTE sesuai plan §8.7 (pakai `Prisma.sql`, cast `::float8`/`::int`), mengembalikan `{ bookId, score, contentScore, collabScore, popularityScore, topCategoryName, topAuthor }`.
- [x] `findPopularFallback(excludeIds, limit)` → raw SQL cold-start (loans 30 hari + rating, hanya yang tersedia).
- [x] `recommendations.service.ts#getRecommendations(viewer, limit)`:
  - Guest / non-MEMBER / member tanpa riwayat → fallback.
  - Member → personal; jika `< limit` → tambah fallback dengan `excludeIds = hasil + buku yang pernah dipinjam`.
  - Ambil detail kartu buku 1 query (`bookListSelect` + groupBy availability) → urutkan sesuai skor.
  - `reason` via fungsi `pickReason(scores)` memakai tabel bobot (kontribusi = bobot × skor).
- [x] Route `GET /recommendations` (`optionalAuth`, `limit` 1–24).
- [x] Test: member dengan riwayat kategori Teknologi → hasil tidak memuat buku yang pernah dipinjam, ≥1 hasil berkategori Teknologi dengan reason berisi "Teknologi"; guest → reason "Buku terpopuler & rating tertinggi"; member baru → fallback; hasil tidak mengandung duplikat.
- [x] Ukur performa dengan seed: jalankan `EXPLAIN ANALYZE` query personal; catat waktu (`Execution Time: 45.87 ms` < 100ms target pada seed).

### 8.3 Modul `notifications`
- [x] `GET /notifications` (auth): paginasi, `unreadOnly`, urut `createdAt desc` (memakai index `(userId, isRead, createdAt)`), sertakan `unreadCount` (`count where isRead=false`).
- [x] `GET /notifications/unread-count`: hanya `{ unreadCount }`.
- [x] `PATCH /notifications/:id/read`: `updateMany({ where: { id, userId: req.user.id } })` → count 0 → 404.
- [x] `PATCH /notifications/read-all`: `updateMany where userId & isRead=false` → `{ updated }`.
- [x] Test: user A tidak bisa menandai notifikasi user B (404); `unreadCount` berkurang setelah read.

### 8.4 Cron job pengingat
- [x] `jobs/daily-reminders.ts#runDailyReminders(today = todayLocal())` sesuai plan §8.8:
  - Ambil settings & kalender sekali.
  - Due reminder: `loan.findMany({ where: { status: 'BORROWED', dueDate: { in: [today, today+1] } }, select loan + member id + book title })` → bangun array notifikasi (judul "Pengingat jatuh tempo", pesan "Buku "{judul}" jatuh tempo {hari ini/besok}, {tanggal}.") → `notification.createMany({ data, skipDuplicates: true })`.
  - Overdue alert: hanya jika `isOperationalDay(today, cal)`; `dueDate < today` → hitung `overdueDays` & estimasi denda di memori → `createMany skipDuplicates`.
  - Return `{ dueReminders: created, overdueAlerts: created }` (dari `count` hasil `createMany`).
- [x] `jobs/scheduler.ts#startScheduler()` → `cron.schedule(env.CRON_SCHEDULE, wrapper, { timezone: env.APP_TIMEZONE })`; wrapper dengan flag `isRunning` + try/catch log; ekspor `stopScheduler()`; panggil dari `server.ts` bila `CRON_ENABLED`.
- [x] `scripts/run-reminders.ts`: parse argumen `--date=YYYY-MM-DD` (validasi `dateStringSchema`), jalankan, cetak ringkasan, disconnect.
- [x] Test `cron.test.ts`: jalankan 2× pada hari yang sama → jumlah notifikasi tidak bertambah di run kedua; hari Minggu (tutup) → tidak ada `OVERDUE_ALERT` tetapi `DUE_REMINDER` tetap; `referenceKey` format `DUE_REMINDER:<loanId>:<YYYY-MM-DD>`.
- **Gate Fase 8:** test hijau; PRD §11 nomor 6–7 tercakup.

---

## Fase 9 — Dashboard, Laporan, CSV & Audit (Backend)

### 9.1 Dashboard (`GET /reports/dashboard`)
- [x] `reports.repository.ts#getKpis(today)` → `Promise.all` berisi: `book.count`, `bookCopy.groupBy by status`, `loan.count aktif`, `loan.count overdue`, `user.count MEMBER ACTIVE`, `fine.aggregate PAID` dengan `paidAt` di rentang bulan berjalan (awal/akhir bulan lokal → instant UTC), `fine.aggregate UNPAID`.
- [x] `getTrend(range)` → raw SQL `generate_series` (harian untuk 7d/30d, bulanan untuk 12m) dengan `date_trunc` pada `("borrowedAt" AT TIME ZONE 'Asia/Jakarta')` dan `("returnedAt" AT TIME ZONE ...)` → `[{ label: 'YYYY-MM-DD' | 'YYYY-MM', borrowed, returned }]` tanpa celah tanggal.
- [x] `getTopBooks(limit 10, 90 hari)` dan `getOverdueList(limit 20)` (include member nama/telepon/email, judul, QR eksemplar, `overdueDays`, estimasi denda).
- [x] Service menyembunyikan `monthlyFineRevenue` untuk STAFF (D14).
- [x] Test: angka KPI sesuai data factory; tren 7d mengembalikan tepat 7 bucket; STAFF tidak menerima field pendapatan.

### 9.2 Laporan transaksi & denda
- [x] `GET /reports/loans`: filter `from`/`to` (wajib, maks rentang 366 hari), `status`, `staffId`; paginasi atau `export=csv`.
- [x] `GET /reports/fines`: filter `from`/`to`, `status`, `type`; sertakan `totals` per status (`groupBy`).
- [x] `utils/csv.ts`: `toCsv(columns: Array<{ header; value(row) }>, rows)` → escape `"` → `""`, bungkus tiap sel dengan kutip, sanitasi `^[=+\-@\t\r]` → prefix `'`, newline `\r\n`, awali BOM `\uFEFF`.
- [x] Controller CSV: `res.setHeader('Content-Type', 'text/csv; charset=utf-8')`, `Content-Disposition: attachment; filename="laporan-peminjaman-<from>_<to>.csv"`; ambil maksimum `CSV_MAX_ROWS` baris (`take`), jika terpotong tambahkan header `X-Truncated: true`.
- [x] Kolom CSV transaksi: Kode Pinjam, Tanggal Pinjam, Jatuh Tempo, Tanggal Kembali, Status, Member, Kode QR Member, Judul, Kode QR Eksemplar, Petugas Pinjam, Petugas Kembali, Kondisi, Perpanjangan. Kolom denda: No. Struk, Tanggal, Member, Judul, Tipe, Hari Telat, Nominal, Status, Dibayar Pada, Petugas, Alasan Pembebasan.
- [x] Test: unit `toCsv` (nilai `=SUM(A1)` menjadi `'=SUM(A1)`, koma & kutip ter-escape); integrasi `export=csv` mengembalikan header & BOM; MEMBER → 403.

### 9.3 Review akhir backend
- [x] Jalankan `pnpm --filter @perpus/api typecheck && pnpm --filter @perpus/api lint && pnpm --filter @perpus/api test`.
- [x] Buat tabel cek RBAC (route × role) di komentar `tests/integration/rbac.test.ts` dan tulis test parametris untuk tiap route penting (guest/member/staff/admin → status yang diharapkan).
- **Gate Fase 9:** seluruh test backend hijau (113/113 di 26 file + 29/29 shared = 142/142); seluruh 66 endpoint plan §7.3 ter-implementasi.

---

## Fase 10 — Fondasi Frontend (`apps/web`)

### 10.1 Scaffold Vite + Vue
- [x] Inisialisasi manual (atau `pnpm create vite` template `vue-ts` lalu rapikan) di `apps/web`: `index.html` (`lang="id"`, meta viewport, `theme-color #882C15`, title "Perpustakaan Digital"), `src/main.ts`, `src/App.vue`, `vite.config.ts`, `tsconfig.json` (+ `tsconfig.node.json`), `env.d.ts`.
- [x] Pasang dependency terbaru plan §3.4 (`vue@^3.5.47`, `vue-router@^5.7.1`, `pinia@^4.1.0`, `axios@^1.22.0`, `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`, `lucide-vue-next@^1.0.0`, `html5-qrcode@^2.3.9`, `qrcode@^1.5.4`, `html-to-image@^1.11.13`, `chart.js@^4.6.3`, `vue-chartjs@^5.3.7`, `@vueuse/core@^15.1.0`, `@fontsource/*`) dan dev: `vite@^8.4.3`, `@vitejs/plugin-vue@^6.1.1`, `vue-tsc@^3.4.1`, `vitest@^5.1.2`, `@vue/test-utils`, `jsdom`, `@types/qrcode`.
- [x] `vite.config.ts`: plugin `vue()` + `tailwindcss()`; alias `@` → `src`; `server.port 5173`; `server.proxy`: `/api` & `/uploads` → `http://localhost:3000` (`changeOrigin: true`).
- [x] Script: `dev: vite`, `build: vue-tsc --noEmit && vite build`, `preview`, `typecheck: vue-tsc --noEmit`, `test: vitest run`.
- **Verifikasi:** `pnpm --filter @perpus/web dev` menampilkan halaman kosong tanpa error console.

### 10.2 Design system (Tailwind v4)
- [x] `src/assets/main.css`: `@import "tailwindcss";` + import font `@fontsource/instrument-serif/400.css`, `@fontsource/instrument-sans/{400,500,600}.css`, `@fontsource/jetbrains-mono/{400,500,600}.css`.
- [x] Blok `@theme`: seluruh warna light dari `DESIGN.md` (`--color-primary`, `--color-on-primary`, `--color-primary-container`, `--color-secondary*`, `--color-tertiary*`, `--color-error*`, `--color-success*`, `--color-warning*`, `--color-background`, `--color-surface*` (lowest/low/container/high/highest/dim/bright), `--color-on-surface`, `--color-on-surface-variant`, `--color-outline`, `--color-outline-variant`, `--color-inverse-*`), font (`--font-serif`, `--font-sans`, `--font-mono`), radius (D13), easing & durasi motion.
- [x] `@utility` tipografi: `text-display-lg` (+ varian mobile via responsive), `text-display-md`, `text-headline-lg`, `text-headline-md`, `text-headline-sm`, `text-title-lg`, `text-title-md`, `text-body-lg`, `text-body-md`, `text-body-sm`, `text-label-lg`, `text-label-md`, `text-label-sm`, `text-mono-md`, `text-mono-sm` sesuai nilai `DESIGN.md`.
- [x] Base layer: `body` = `bg-background text-on-surface font-sans antialiased`; `:focus-visible` ring `outline-2 outline-primary outline-offset-2`; `.tabular` = `font-variant-numeric: tabular-nums`; `@media (prefers-reduced-motion: reduce)` mematikan transisi.
- [x] Buat halaman sementara `/_styleguide` (hanya dev, `import.meta.env.DEV`) untuk memeriksa palet, tipografi, tombol.
- **Verifikasi:** styleguide tampil sesuai palet krem/terakota; teks QR contoh `0O1lI` jelas berbeda di JetBrains Mono.

### 10.3 Lapisan service & error
- [x] `src/services/http.ts`: instance Axios (`baseURL: import.meta.env.VITE_API_BASE_URL`, `withCredentials: true`, `timeout: 15000`).
  - Interceptor request: sisipkan `Authorization` dari `useAuthStore().accessToken` (akses store secara lazy untuk hindari circular import).
  - Interceptor response: status 401 dengan code `TOKEN_EXPIRED`/`UNAUTHENTICATED`, request belum di-retry (`config._retry`), dan URL bukan `/auth/login|register|refresh` → `refreshPromise ??= authApi.refresh().finally(() => refreshPromise = null)` → set token baru → ulangi request; gagal → `auth.clearSession()` + `router.push({ name: 'login', query: { redirect } })`.
- [x] `src/utils/api-error.ts`: `extractApiError(e: unknown): { code: string; message: string; details: unknown[]; status?: number }` (fallback "Terjadi kesalahan jaringan. Coba lagi.").
- [x] Buat file service per domain: `auth.api.ts`, `users.api.ts`, `categories.api.ts`, `racks.api.ts`, `books.api.ts`, `copies.api.ts`, `qr.api.ts`, `loans.api.ts`, `fines.api.ts`, `reviews.api.ts`, `recommendations.api.ts`, `notifications.api.ts`, `operating.api.ts`, `holidays.api.ts`, `settings.api.ts`, `reports.api.ts`, `auditLogs.api.ts`. Setiap fungsi bertipe input dari shared (`z.input<typeof schema>`) & output DTO; untuk CSV gunakan `responseType: 'blob'` + helper `downloadBlob(blob, filename)`.
- [x] Unit test `http.test.ts` (mock adapter): 3 request 401 bersamaan → `refresh` hanya dipanggil **sekali**, ketiganya di-retry.

### 10.4 Stores Pinia
- [x] `stores/auth.ts`: state `user`, `accessToken`, `bootstrapped`; getter `isAuthenticated`, `role`, `isMember`, `isStaffOrAdmin`, `isAdmin`; aksi `bootstrap()` (sekali: panggil refresh, tangkap 401 secara diam), `login()`, `register()`, `logout()` (panggil API lalu bersihkan + hentikan polling notifikasi), `setSession()`, `clearSession()`, `refreshMe()`.
- [x] `stores/notifications.ts`: `unreadCount`, `latest` (5 item), `startPolling()` (`useIntervalFn` 60 dtk + `useDocumentVisibility` → pause saat hidden, fetch segera saat kembali visible), `stopPolling()`, `markRead(id)` (optimistic + rollback), `markAllRead()`.
- [x] `stores/settings.ts`: `publicSettings` dimuat sekali saat app start; getter `libraryName`.
- [x] `stores/operating.ts`: `status`, `hours`, `upcomingHolidays`, `load()` (refresh tiap 5 menit di layout publik).
- [x] `stores/toast.ts`: `push({ type: 'success'|'error'|'warning'|'info', title, message?, timeout = 4000 })`, `dismiss(id)`.
- **Verifikasi:** typecheck lulus.

### 10.5 Router & guard
- [x] `router/index.ts` dengan seluruh rute plan §9.2 (lazy `() => import(...)`), `meta: { layout, requiresAuth?, roles?, guestOnly?, title }`.
- [x] Global `beforeEach`: `await auth.bootstrap()` (sekali) → `requiresAuth` & belum login → `/login?redirect=…`; `guestOnly` & sudah login → redirect sesuai role (MEMBER → `/member/card`, STAFF/ADMIN → `/admin/dashboard`); `roles` tidak cocok → `/403`.
- [x] `afterEach`: `document.title = `${meta.title} · ${libraryName}``.
- [x] `scrollBehavior`: kembali ke atas kecuali ada `savedPosition`.
- [x] `App.vue`: pilih layout dinamis dari `route.meta.layout` (`PublicLayout`, `MemberLayout`, `StaffAdminLayout`, `AuthLayout`, `PrintLayout`) + `ToastContainer` global.

### 10.6 UI kit dasar (`components/ui/`)
- [x] Buat komponen plan §9.3 bagian "UI dasar" dengan props bertipe, `v-model` di input, atribut ARIA (label terhubung `id`, `aria-invalid`, `aria-describedby` untuk error), dukungan keyboard (Modal: Esc menutup, fokus kembali ke pemicu, focus trap).
- [x] `StatusBadge`: prop `kind: 'copy'|'loan'|'fine'|'user'` + `value`; mapping tabel → `{ label, classes, icon }` (contoh `AVAILABLE` → success-container + `CircleCheck`; `BORROWED` → secondary-container + `BookUp`; `DAMAGED` → warning-container + `TriangleAlert`; `LOST` → error-container + `CircleX`; overdue → error-container + `Clock`).
- [x] `DataTable`: props `columns`, `rows`, `loading`, `error`, `emptyTitle`, `emptyDescription`; slot per kolom `#cell-<key>`; skeleton 5 baris saat loading; `ErrorState` dengan tombol "Coba lagi" (emit `retry`).
- [x] `PaginationBar`: tampil "Menampilkan 1–20 dari 135", tombol sebelumnya/berikutnya, pilihan limit 10/20/50.
- [x] `MoneyText`: memakai `formatRupiah` dengan font sans + `tabular-nums` (font monospaced dikhususkan untuk kode QR); `DateText`: memakai `formatDateId`.
- [x] Composable `usePagedQuery(fetcher, initialFilters)` → state `items`, `meta`, `loading`, `error`, `filters` sinkron dengan query string URL (`router.replace`), debounce pencarian 300ms, `reload()`.
- [x] Composable `useAsyncAction()` → `run(fn)` dengan state `pending` + toast error otomatis via `extractApiError`.
- [x] Unit test: `StatusBadge` mapping semua nilai enum; `PaginationBar` teks rentang benar.

### 10.7 Layouts
- [x] `PublicLayout`: header (logo teks serif + `libraryName`, link Katalog & Jam Operasional, `OperatingStatusBadge`, tombol Masuk/Daftar atau menu akun + `NotificationBell`), `<main>` max-w 1280px, footer (alamat, jam ringkas). Mobile: menu hamburger (sheet).
- [x] `MemberLayout`: sama dengan publik di desktop; di mobile (< 768px) bottom navigation 5 item (Beranda, Katalog, Kartu, Pinjaman, Profil) dengan ikon lucide + label, area aman `env(safe-area-inset-bottom)`.
- [x] `StaffAdminLayout`: sidebar 240px `surface-container-low` dengan grup menu: *Sirkulasi* (Dashboard, Counter Pinjam, Counter Kembali, Transaksi, Denda), *Katalog* (Buku, Kategori, Rak), *Pengguna* (User, Moderasi Ulasan), *Laporan* (Laporan, Audit Log — admin), *Sistem* (Jam Operasional — admin, Pengaturan); item difilter berdasarkan role (mapping tabel); topbar berisi judul halaman, lonceng, menu akun; sidebar menjadi drawer di < 1024px.
- [x] `AuthLayout` (kartu tengah, latar `surface-container-low`) & `PrintLayout` (tanpa chrome).
- [x] `NotificationBell`: badge angka (`99+`), dropdown 5 notifikasi terbaru (ikon per tipe via mapping), "Tandai semua dibaca", link "Lihat semua" → `/notifications`.
- **Gate Fase 10:** navigasi antar layout berjalan, guard role berfungsi (uji manual dengan akun seed), test web hijau, `typecheck` lulus.

---

## Fase 11 — Frontend Publik & Autentikasi

### 11.1 Login & Registrasi
- [x] `LoginView`: email + password (toggle tampil password dengan ikon `Eye/EyeOff`), validasi `loginSchema` sebelum submit, tombol loading, error server di atas form, link ke registrasi; sukses → redirect `route.query.redirect` (validasi harus path internal diawali `/`) atau sesuai role.
- [x] `RegisterView`: name, email, password, konfirmasi password, phone, address; validasi `registerSchema` + kecocokan konfirmasi; error per field dari `details`; sukses → toast "Pendaftaran berhasil. Kartu perpustakaanmu sudah aktif." → `/member/card`.
- [x] Penanganan 429: tampilkan "Terlalu banyak percobaan. Coba lagi dalam beberapa menit."

### 11.2 Beranda (`/`)
- [x] Hero: judul serif `display-lg` (mobile `display-lg-mobile`), deskripsi singkat, search bar besar → submit ke `/books?search=…`; `OperatingStatusBadge` + jam hari ini.
- [x] Section "Rekomendasi untukmu" (member) / "Populer di perpustakaan" (guest) memakai `GET /recommendations?limit=8`, setiap kartu menampilkan `reason` kecil di bawah judul.
- [x] Section "Baru ditambahkan" (`/books?sort=newest&limit=8`) dan "Jelajahi kategori" (chip kategori dengan `bookCount`).
- [x] State: skeleton kartu saat loading, `ErrorState` per section (tidak menjatuhkan seluruh halaman), empty state bila katalog kosong.

### 11.3 Katalog (`/books`)
- [x] `FilterPanel` (sidebar desktop, sheet di mobile): kategori multi-select (checkbox), rak (select), toggle "Tersedia sekarang", rentang tahun (2 input angka), tombol reset.
- [x] Toolbar: input pencarian (debounce 300ms), dropdown sort (Terbaru, Judul A–Z, Rating tertinggi, Terpopuler), jumlah hasil.
- [x] Grid `BookCard` responsif (2 kolom @360px, 3 @768px, 4–5 @1280px): cover rasio 2:3 (`BookCover` fallback ikon), judul (maks 2 baris), penulis, `StarRating` kecil + jumlah ulasan, `StockBadge` (`Tersedia 3` / `Stok habis`).
- [x] Seluruh filter tersinkron ke query string (bisa dibagikan/refresh); `PaginationBar`.
- [x] Empty state "Tidak ada buku yang cocok" + tombol reset filter.

### 11.4 Detail buku (`/books/:id`)
- [x] Layout 2 kolom (cover kiri, info kanan; stack di mobile): judul serif, penulis, kategori chip, rating, info bibliografi (penerbit, tahun, ISBN, halaman, bahasa) dalam definition list, lokasi rak (kode + nama + lokasi), ringkasan ketersediaan per status, sinopsis (expand/collapse bila panjang).
- [x] Section ulasan: daftar paginasi + form tulis/edit (komponen `ReviewForm` dengan `StarRating` input) yang tampil jika `viewer.canReview`; jika login MEMBER tapi belum pernah pinjam → teks "Ulasan dapat ditulis setelah kamu meminjam buku ini."; guest → ajakan masuk; tombol hapus ulasan sendiri dengan `ConfirmDialog`.
- [x] Section "Buku serupa" (grid kecil).
- [x] 404 → `NotFoundView` khusus "Buku tidak ditemukan".

### 11.5 Jam operasional (`/operating-hours`)
- [x] Kartu status besar (Buka sekarang / Tutup, berikutnya buka pada …), tabel Senin–Minggu (hari ini disorot), daftar hari libur mendatang (tanggal `formatDateId` + nama).
- **Gate Fase 11:** alur guest → cari → detail → daftar → masuk berjalan di 360px dan 1280px tanpa layout rusak; tidak ada emoji.

---

## Fase 12 — Frontend Portal Member

### 12.1 Kartu Perpus Digital (`/member/card`)
- [x] Komponen `DigitalLibraryCard` (mobile-first, lebar maks 420px, tengah): header nama perpustakaan (serif) + ikon `Library`; avatar inisial; nama lengkap; `QrImage` ukuran ≥ 240px (hitam di atas putih dengan padding quiet zone); `QrCodeText` besar (≥ 28px, letter-spacing lebar) di bawah QR; badge `AKTIF`/`DITANGGUHKAN`; "Bergabung sejak 14 Des 2026"; kuota "2 dari 3 buku sedang dipinjam".
- [x] Banner peringatan bila `SUSPENDED` (tampilkan `suspendedReason`) dan bila ada denda/overdue (link ke tab denda).
- [x] Tombol "Unduh kartu (PNG)" → `html-to-image` `toPng(node, { pixelRatio: 3 })` → unduh `kartu-perpus-<nama>.png`; tombol "Tingkatkan kecerahan layar" hanya berupa tips teks (tanpa API).
- [x] Pastikan QR dirender dari string **persis** `memberQrCode` (tanpa transform).
- **Verifikasi:** scan QR di layar dengan kamera HP/aplikasi scanner menghasilkan 5 karakter identik.

### 12.2 Pinjaman & denda (`/member/loans`)
- [x] `TabNav` 3 tab (query `?tab=`): *Sedang dipinjam*, *Riwayat*, *Denda saya*.
- [x] Tab aktif: kartu per pinjaman (cover kecil, judul, QR eksemplar, tanggal pinjam, jatuh tempo, sisa hari "Jatuh tempo 3 hari lagi" / "Jatuh tempo hari ini" / "Terlambat 2 hari" berwarna sesuai status, jumlah perpanjangan `1/1`), tombol **Perpanjang** → `ConfirmDialog` (menampilkan jatuh tempo baru perkiraan tidak tersedia di klien → tampilkan pesan umum "+7 hari, menyesuaikan hari operasional") → panggil API → toast sukses dengan tanggal baru dari respons / toast error dengan pesan spesifik server; tombol disabled + tooltip alasan bila `renewalCount >= maxRenewals` atau overdue.
- [x] Tab riwayat: tabel/daftar paginasi (judul, tanggal pinjam, tanggal kembali, kondisi, status).
- [x] Tab denda: ringkasan total belum lunas (kartu `error-container` bila > 0), daftar denda dengan tipe, hari telat, nominal, status badge; denda PAID → tombol "Lihat bukti" membuka modal `FineReceipt` (bisa dicetak).
- [x] State loading/empty ("Belum ada pinjaman aktif. Jelajahi katalog") /error untuk setiap tab.

### 12.3 Notifikasi & profil
- [x] `NotificationsView`: daftar paginasi, filter "Belum dibaca", item dengan ikon tipe, judul, pesan, waktu relatif ("2 jam lalu") + tanggal; klik → tandai dibaca + navigasi kontekstual (metadata `loanId` → `/member/loans`, `fineId` → tab denda; untuk staff → `/admin/loans/:id`).
- [x] `ProfileView`: form ubah nama/telepon/alamat (`updateProfileSchema`), form ganti password terpisah (`changePasswordSchema`), info read-only email, role, QR (member).
- [x] Mulai polling notifikasi setelah login/bootstrap sukses; hentikan saat logout.
- **Gate Fase 12:** member seed dapat melihat kartu, memperpanjang pinjaman yang eligible, ditolak dengan pesan spesifik untuk yang tidak eligible, melihat denda, dan menerima notifikasi.

---

## Fase 13 — Frontend Counter Petugas (QR: Kamera, USB HID, Manual)

### 13.1 Komponen input QR
- [x] `QrScanInput.vue`:
  - Props: `label`, `placeholder`, `disabled`, `autofocus` (default true); emit `submit(code: string)`.
  - Atribut input: `inputmode="text"`, `autocomplete="off"`, `autocapitalize="off"`, `autocorrect="off"`, `spellcheck="false"`, `maxlength="5"`, kelas `font-mono text-2xl tracking-[0.3em]`.
  - Pada `keydown.enter`: `const code = value.trim()` (trim spasi saja, **tanpa** ubah case) → jika tidak cocok `QR_CODE_REGEX` tampilkan error inline "Kode QR harus 5 karakter (A–Z, a–z, 0–9)"; jika cocok emit + kosongkan input.
  - Ekspos method `focus()`; re-focus otomatis setelah setiap submit dan saat modal ditutup (kecuali fokus sedang berada di input lain yang sengaja dipilih petugas).
  - Tombol ikon `Camera` di sisi kanan untuk membuka `QrScannerModal`.
- [x] `QrScannerModal.vue`:
  - Gunakan `Html5Qrcode` (bukan `Html5QrcodeScanner` bawaan UI) agar tampilan sesuai design system.
  - Saat dibuka: `Html5Qrcode.getCameras()` → pilih kamera dengan label mengandung `back`/`belakang`/`environment` bila ada; dropdown ganti kamera; `start(cameraId, { fps: 10, qrbox: { width: 250, height: 250 } }, onSuccess)`.
  - `onSuccess(decoded)`: validasi regex; abaikan kode identik dalam 1.5 dtk (debounce); bunyi beep (`AudioContext` oscillator 880Hz 120ms) + border hijau berkedip 300ms; emit `detected(code)`; prop `continuous` (true untuk scan buku beruntun, false untuk member → tutup otomatis).
  - Error izin ditolak / tidak ada kamera → pesan "Kamera tidak dapat diakses. Izinkan akses kamera atau gunakan input manual." + tombol tutup.
  - Saat ditutup/unmount: `await scanner.stop()` lalu `scanner.clear()` (bungkus try/catch).
- [x] `MemberAutocomplete.vue`: input pencarian (debounce 300ms) → `GET /users?role=MEMBER&search=` → daftar (nama, email, QR mono, badge status) navigable dengan panah atas/bawah + Enter; emit `select(member)`.
- [x] `BookCopyPicker.vue`: cari judul → pilih buku → tampil eksemplar `AVAILABLE` (`GET /books/:id/copies?status=AVAILABLE`) → emit `select(copyQr)`.
- [x] Unit test `QrScanInput`: input `aB12c` + Enter → emit `aB12c` persis; `ab12C` tetap `ab12C`; `aB12` → tidak emit & error tampil; input dikosongkan setelah emit.

### 13.2 Store counter pinjam (`stores/counterBorrow.ts`)
- [x] State: `member: MemberEligibilityDto | null`, `cart: Array<{ copyId, qrCode, title, author, coverUrl }>`, `lookupPending`, `submitting`, `lastResult`.
- [x] Aksi `handleScan(code)`: panggil `qr.lookup(code)`:
  - `MEMBER` → set member (ganti member mengosongkan keranjang setelah konfirmasi bila keranjang tidak kosong).
  - `BOOK_COPY` tanpa member terpilih → toast warning "Pindai kartu member terlebih dahulu".
  - `BOOK_COPY` → validasi klien: status `AVAILABLE` (selain itu toast error dengan label status), belum ada di keranjang (copyId sama), tidak ada judul sama di keranjang, `cart.length < member.remainingQuota` → tambahkan.
  - 404 → toast "Kode QR tidak terdaftar".
- [x] Aksi `removeFromCart(copyId)`, `reset()`, `confirmBorrow()` → `POST /loans/borrow` → sukses: simpan hasil (daftar loanCode + jatuh tempo), toast sukses, reset form dan fokus kembali ke input; gagal → tampilkan pesan server (keranjang tidak dihapus).

### 13.3 Halaman Counter Peminjaman (`/admin/counter/borrow`)
- [x] Layout split 2 panel (≥ 1024px; stack di tablet portrait):
  - **Panel kiri — Member**: `QrScanInput` (label "Pindai kartu member"), `MemberAutocomplete` sebagai fallback (toggle "Cari manual"), kartu profil member (nama, QR mono, status, pinjaman aktif X/Y, sisa kuota, estimasi jatuh tempo), daftar `blockReasons` dalam alert `error-container` mencolok bila `canBorrow=false` (dan panel buku dinonaktifkan).
  - **Panel kanan — Buku**: `QrScanInput` (label "Pindai eksemplar buku"; aktif hanya bila member eligible), `BookCopyPicker` fallback, tabel keranjang (cover, judul, QR mono, tanggal pinjam hari ini, estimasi jatuh tempo, tombol hapus), penghitung "2 dari 3 kuota", tombol utama **Konfirmasi Peminjaman** (disabled bila keranjang kosong / submitting).
- [x] Satu input global yang menerima scan: bila fokus tidak berada di field apa pun, scan USB (karakter cepat + Enter) diarahkan ke input yang relevan (member dulu, lalu buku) — implementasi: listener `keydown` di window yang memfokuskan input aktif saat menerima karakter alfanumerik dan tidak ada elemen editable yang fokus.
- [x] Shortcut keyboard: `F2` fokus input member, `F4` fokus input buku, `Ctrl+Enter` konfirmasi, `Esc` reset (dengan konfirmasi bila keranjang berisi). Tampilkan legenda shortcut kecil di footer panel.
- [x] Ringkasan sukses: panel hasil berisi loanCode, judul, jatuh tempo; tombol "Transaksi baru".
- **Verifikasi:** dengan keyboard saja (tanpa mouse) petugas bisa: ketik QR member + Enter → ketik QR buku + Enter (2×) → Ctrl+Enter → sukses.

### 13.4 Halaman Counter Pengembalian (`/admin/counter/return`)
- [x] `QrScanInput` menerima QR **eksemplar atau member**:
  - QR eksemplar → `GET /loans/return-preview/:code` → tampilkan detail.
  - QR member (lookup `type: 'MEMBER'`) → tampilkan daftar pinjaman aktif member (`GET /loans?memberId&status=BORROWED`) → klik/scan salah satu untuk preview.
- [x] Panel detail pinjaman: cover, judul, QR eksemplar, peminjam (nama + QR), tanggal pinjam, jatuh tempo, perpanjangan, indikator status (tepat waktu / terlambat N hari operasional).
- [x] `ReturnConditionSelector`: 3 opsi radio besar (Baik / Rusak / Hilang) dengan ikon; Rusak/Hilang memunculkan input nominal (prefill dari default settings, `MoneyInput` dengan format ribuan) + textarea catatan (wajib untuk Rusak/Hilang di sisi UI).
- [x] `FineSummaryPanel`: bila total > 0 tampil alert mencolok `warning`/`error` berisi rincian: hari telat × tarif = denda telat; denda kondisi; **Total**; info denda belum lunas lain milik member.
- [x] Dua tombol aksi bila ada denda: **"Konfirmasi & tandai lunas (bayar tunai sekarang)"** (primary) dan **"Konfirmasi (denda belum dibayar)"** (secondary); tanpa denda: satu tombol **"Konfirmasi pengembalian"**. Gunakan `ConfirmDialog` ringkas untuk kondisi Hilang.
- [x] Setelah sukses: kartu hasil (status eksemplar baru, denda + nomor struk bila lunas, tombol "Cetak bukti" membuka modal `FineReceipt`), reset dan fokus kembali ke input.
- **Verifikasi:** skenario seed member3 (overdue) menampilkan peringatan denda dengan jumlah hari sesuai kalender operasional.

### 13.5 Detail & daftar transaksi (`/admin/loans`, `/admin/loans/:id`)
- [x] `LoansListView`: filter tab (Aktif, Terlambat, Selesai, Semua), pencarian (kode pinjam/nama/judul/QR), rentang tanggal; tabel kolom: Kode, Member, Judul, QR eksemplar, Tgl pinjam, Jatuh tempo, Status (badge + "Terlambat N hari"), Aksi (Perpanjang, Detail).
- [x] `LoanDetailView`: info lengkap, riwayat perpanjangan (tanggal lama → baru, oleh siapa), denda terkait (+ tombol bayar), staff pinjam/kembali, tombol Perpanjang (STAFF) dengan pesan error server bila ditolak.
- **Gate Fase 13:** ketiga metode input (USB HID — disimulasikan dengan mengetik cepat + Enter, kamera laptop/HP, manual/autocomplete) bekerja untuk pinjam & kembali; tidak ada `.toUpperCase()/.toLowerCase()` pada QR di `apps/web`.

---

## Fase 14 — Frontend Admin: Master Data & Operasional

### 14.1 Master buku (`/admin/books`)
- [x] `BooksListView`: tabel (cover mini, judul, penulis, kategori, rak, total/tersedia, rating), pencarian & filter memakai endpoint katalog, tombol "Tambah buku".
- [x] `BookFormView` (create & edit): field sesuai `createBookSchema`; multi-select kategori (chip dengan pencarian); select rak; input `initialCopies` (hanya create); komponen `CoverUploader` (drag & drop + klik, validasi klien ekstensi & ≤2MB, preview `URL.createObjectURL` + revoke saat unmount); alur simpan: `POST/PATCH /books` → bila ada file baru `PUT /books/:id/cover` → toast → arahkan ke `/admin/books/:id`. Bila upload cover gagal setelah buku tersimpan → toast warning "Buku tersimpan, tetapi cover gagal diunggah" (tetap di halaman edit).
- [x] `BookManageView`: ringkasan buku + tab **Eksemplar**:
  - Tabel selectable (checkbox, pilih semua) kolom: QR mono, status badge, catatan kondisi, tanggal perolehan, peminjam aktif + jatuh tempo.
  - Aksi baris: ubah status (Tersedia/Rusak/Hilang via modal + catatan; disabled untuk BORROWED), hapus (konfirmasi).
  - Tombol "Tambah eksemplar" (modal jumlah 1–100) → menampilkan QR baru yang tergenerate.
  - Tombol **"Cetak label QR (n)"** aktif bila ada yang dipilih → buka `/admin/print-labels?ids=<id1,id2,…>` di tab baru.
- [x] Hapus buku dengan `ConfirmDialog`; tampilkan pesan 409 dari server apa adanya.

### 14.2 Cetak label QR (`/admin/print-labels`)
- [x] Ambil `ids` dari query (validasi uuid, maks 240) → `POST /copies/print-labels`.
- [x] `PrintLabelGrid`: grid A4 3 kolom × 8 baris per halaman (`grid-template-columns: repeat(3, 63.5mm)`, tinggi label 33.9mm), tiap label: `QrImage` 24mm, kode QR mono besar (≥ 14pt, bold), judul (maks 2 baris `line-clamp-2`), kode rak, nama perpustakaan kecil.
- [x] CSS print: `@page { size: A4; margin: 8mm; }`, sembunyikan toolbar (`print:hidden`), `break-inside: avoid`, halaman baru tiap 24 label.
- [x] Toolbar layar: jumlah label, tombol "Cetak" (`window.print()`), tombol "Kembali"; tunggu semua gambar QR selesai dibuat sebelum mengaktifkan tombol cetak.
- **Verifikasi:** Print preview Chrome A4 menampilkan grid rapi tanpa navigasi, tidak ada label terpotong antar halaman.

### 14.3 Kategori & rak
- [x] `CategoriesView` & `RacksView`: tabel + modal create/edit (validasi shared schema) + hapus (konfirmasi menyebutkan jumlah buku terdampak dari `bookCount`).

### 14.4 Master user (`/admin/users`)
- [x] `UsersView`: tab *Member* (STAFF & ADMIN) dan *Karyawan & Admin* (hanya ADMIN, disembunyikan untuk STAFF); filter status, pencarian (nama/email/QR exact).
- [x] Modal tambah user (STAFF: role terkunci MEMBER), edit user.
- [x] Aksi suspend/aktifkan → modal dengan textarea alasan (wajib saat suspend) → toast.
- [x] `UserDetailView`: profil, QR (member) + tombol "Lihat kartu" (modal `DigitalLibraryCard`), statistik, tab pinjaman aktif/riwayat & denda (reuse komponen), tombol hapus (ADMIN; tampilkan pesan 409 bila ada riwayat).

### 14.5 Manajemen denda (`/admin/fines`)
- [x] Tab status (Belum lunas, Lunas, Dibebaskan, Semua) + filter tipe, pencarian member, rentang tanggal; kartu ringkasan total belum lunas.
- [x] Tabel: member, judul, tipe, hari telat, nominal, status, tanggal; aksi **"Terima pembayaran tunai"** (konfirmasi menampilkan nominal → sukses menampilkan modal bukti dengan nomor struk + tombol cetak) dan **"Bebaskan denda"** (hanya ADMIN, modal alasan wajib).
- [x] `FineReceipt` komponen cetak (ukuran struk 80mm via `@media print` khusus modal).

### 14.6 Moderasi ulasan (`/admin/reviews`)
- [x] Konsumsi endpoint `GET /reviews` (STAFF/ADMIN, filter `isHidden`, `rating`, `search`, paginasi).
- [x] Tabel: buku, member, rating, komentar, status (tampil/tersembunyi), tanggal; aksi sembunyikan (alasan) / tampilkan / hapus.

### 14.7 Jam operasional & hari libur (`/admin/operating-hours`, ADMIN)
- [x] Editor 7 baris (Senin→Minggu): toggle buka, input jam buka & tutup (`type="time"`, step 300); validasi `updateOperatingHoursSchema`; tombol simpan.
- [x] Panel hari libur: form tambah (tanggal, nama, deskripsi), daftar per tahun (selector tahun), hapus dengan konfirmasi. Catatan UI: "Perubahan hari libur tidak mengubah jatuh tempo pinjaman yang sudah terbit, namun memengaruhi perhitungan denda."

### 14.8 Pengaturan sistem (`/admin/settings`)
- [x] Form 9 field dikelompokkan: *Identitas* (nama, alamat), *Aturan peminjaman* (maks buku, durasi, maks perpanjangan, durasi perpanjangan), *Tarif denda* (per hari, rusak, hilang — input Rupiah).
- [x] STAFF melihat mode read-only (input disabled, tanpa tombol simpan); ADMIN dapat menyimpan; tampilkan perubahan sukses dan perbarui `settings` store.
- **Gate Fase 14:** semua CRUD berjalan dengan state loading/empty/error; STAFF tidak melihat menu/aksi khusus ADMIN; label QR tercetak benar.

---

## Fase 15 — Frontend Dashboard, Laporan & Audit Log

### 15.1 Dashboard (`/admin/dashboard`)
- [x] Baris `KpiCard` (angka `tabular-nums`, ikon lucide, label): Total judul; Eksemplar (tersedia/dipinjam/rusak/hilang sebagai segmen bar mini); Pinjaman aktif; Terlambat (merah bila > 0, klik → `/admin/loans?tab=overdue`); Member aktif; Pendapatan denda bulan ini (ADMIN saja); Denda belum lunas.
- [x] `TrendChart` (`vue-chartjs` Line): 2 dataset pinjam vs kembali, selector rentang 7 hari / 30 hari / 12 bulan, warna `primary` & `secondary`, tooltip format tanggal Indonesia, sumbu y integer.
- [x] Tabel "Top 10 buku terpopuler" dan "Pinjaman terlambat" (nama, telepon, judul, hari telat, estimasi denda, link detail).
- [x] Skeleton per widget; error per widget dengan tombol coba lagi.

### 15.2 Laporan (`/admin/reports`)
- [x] Tab *Transaksi* dan *Denda & pendapatan*; filter rentang tanggal (default bulan berjalan), status, petugas (select dari `GET /users?role=STAFF` — hanya ADMIN; STAFF tidak melihat filter ini) / tipe denda.
- [x] Tabel paginasi + ringkasan total (denda: total per status).
- [x] Tombol **"Ekspor CSV"** → unduh blob dengan nama dari header `Content-Disposition`; tampilkan peringatan bila header `X-Truncated: true`.

### 15.3 Audit log (`/admin/audit-logs`, ADMIN)
- [x] Tabel: waktu, aktor (nama + role), aksi (label Indonesia via mapping), entitas, ringkasan metadata (expand baris untuk JSON terformat), IP; filter aktor, aksi, entitas, rentang tanggal; paginasi.
- **Gate Fase 15:** dashboard menampilkan data seed yang konsisten dengan query manual SQL; CSV terbuka benar di Excel/Numbers (karakter Indonesia & Rupiah tidak rusak).

---

## Fase 16 — Post-Coding Bug Audit & Perbaikan (Wajib, skill `perpus-bug-audit`)

### 16.1 Pemeriksaan otomatis
- [x] `pnpm typecheck` → 0 error (`@perpus/shared`, `@perpus/api`, `@perpus/web`).
- [x] `pnpm lint` → 0 error, 0 warning `no-explicit-any`.
- [x] `pnpm test` → seluruh paket unit/integrasi hijau (`@perpus/shared`: 29/29, `@perpus/web`: 5/5, `@perpus/api`: 113/113 di Fase 9; total 147/147).
- [x] `pnpm build` → sukses (`shared` ESM+DTS, `api` ESM, `web` Vite 2146 modules).
- [x] `grep -rnE "toUpperCase\(|toLowerCase\(" apps packages --include=*.ts --include=*.vue` → ditinjau semua hasil; **0** pemanggilan pada kode QR.
- [x] `grep -rnE "as any|: any|@ts-ignore|@ts-expect-error" apps packages --include=*.ts --include=*.vue` → bersih di seluruh kode proyek (hanya kode generate Prisma).
- [x] Cari emoji: pemindaian `\p{Extended_Pictographic}` atas `apps/web/src` → **0** emoji.
- [x] Cari query dalam loop: `grep -rn -A3 "\.map(async" apps/api/src` → **0** hasil.
- [x] `grep -rn "\$queryRawUnsafe\|\$executeRawUnsafe" apps/api` → **0** hasil di kode proyek.

### 16.2 Checklist audit manual (centang setelah diperiksa & diperbaiki)
- [x] **Konkurensi**: borrow re-check `AVAILABLE` di dalam transaksi + `FOR UPDATE` user + partial unique index; return & pay memakai `updateMany` bersyarat; renew optimistic lock.
- [x] **QR**: generator cek dua tabel di dalam transaksi + advisory lock; lookup exact; input web tanpa transform.
- [x] **Stok**: return DAMAGED/LOST tidak menambah `availableCopies`; `PATCH /copies` tidak bisa mengubah BORROWED.
- [x] **Tanggal**: tidak ada `new Date().toISOString().slice(0,10)` untuk "hari ini" (harus `todayLocal()`); seluruh kolom `@db.Date` dikonversi via helper; tahun default `OperatingAdminView` diselaraskan ke `todayJakarta()`.
- [x] **Blokir**: SUSPENDED/UNPAID/OVERDUE memblokir borrow **dan** renew di service (bukan hanya UI).
- [x] **Ulasan**: eligibility berbasis riwayat loan; agregat terhitung ulang di semua jalur (create, update, hide, unhide, delete).
- [x] **RBAC**: setiap route punya `authenticate` + `requireRole` kecuali yang sengaja publik; MEMBER selalu discope ke `req.user.id`; STAFF tidak bisa mengelola STAFF/ADMIN.
- [x] **Data leak**: tidak ada `passwordHash`/`tokenHash` di response atau log; `qrCode` eksemplar tidak bocor ke publik.
- [x] **Validasi**: setiap route memvalidasi body/query/params dengan schema `.strict()`.
- [x] **Pagination**: semua list endpoint membatasi `limit ≤ 100`.
- [x] **Upload**: file tidak valid ditolak, file yatim dihapus, path traversal tertutup.
- [x] **CSV**: sanitasi formula + BOM.
- [x] **Frontend**: semua halaman punya state loading/empty/error; race refresh token ditangani single-flight; polling berhenti saat logout & tab tersembunyi; scanner kamera dilepas saat modal ditutup (lampu kamera mati); tidak ada memory leak `URL.createObjectURL`.
- [x] **Responsif**: layout mobile-first (Member bottom nav, 360px+) & desktop/tablet split-panel (Counter 1024px+, sidebar drawer <1024px).
- [x] **Aksesibilitas dasar**: semua input berlabel (`FormField`), kontras teks AA, fokus terlihat (`:focus-visible`), modal bisa ditutup Esc dengan focus trap.

### 16.3 Perbaikan & regresi
- [x] Catat setiap temuan di bagian **"Log Temuan Audit"** di bawah (format: `ID — lokasi — masalah — perbaikan — test regresi`).
- [x] Perbaiki seluruh temuan; tambah test regresi untuk tiap bug logika.
- [x] Ulangi 16.1 sampai bersih.
- **Gate Fase 16:** semua checklist tercentang, log temuan semua berstatus selesai.

#### Log Temuan Audit
| ID | Lokasi | Masalah | Perbaikan | Test Regresi | Status |
| :-- | :--- | :--- | :--- | :--- | :--- |
| A1 | `apps/web/src/views/admin/CounterBorrowView.vue` | Listener `keydown` global (`Escape`, `F2`, `F4`, `Ctrl+Enter`) dapat ikut terpanggil ketika modal kamera QR atau dialog konfirmasi sedang terbuka. | Tambahkan guard `document.querySelector('[role="dialog"]')` di awal `handleGlobalKeydown` agar shortcut counter nonaktif saat dialog terbuka. | Manual & typecheck/lint | Selesai |
| A2 | `apps/web/src/views/admin/OperatingAdminView.vue` | Tahun default hari libur memakai `new Date().getFullYear()` (zona waktu browser) alih-alih `Asia/Jakarta`. | Ubah ke `Number(todayJakarta().slice(0, 4))` agar konsisten dengan zona waktu layanan `Asia/Jakarta`. | `pnpm --filter @perpus/web typecheck` | Selesai |
| A3 | `apps/web/src/env.d.ts`, `eslint.config.js`, `apps/web/src/router/index.ts`, `apps/web/src/services/http.ts`, `apps/web/src/views/admin/BookFormView.vue` | 7 error ESLint strict (`*.vue` module shim, `scrollBehavior` deprecated di `vue-router@5`, optional chain tak perlu, `no-useless-assignment`, `no-unused-vars` pada tipe fungsi `.vue`). | Tambah `declare module '*.vue'`, pindahkan scroll-to-top ke `router.afterEach`, rapikan `http.ts` & `BookFormView.vue`, aktifkan `@typescript-eslint/no-unused-vars` untuk `.vue`. | `pnpm lint` (0 error, 0 warning) & `pnpm build` | Selesai |

---

## Fase 17 — Dokumentasi & `walkthrough.md`

### 17.1 README
- [ ] Prasyarat (Node 22+ LTS, pnpm 10+/12+, PostgreSQL 18 lokal via `Postgres.app` atau Homebrew `postgresql@18`).
- [ ] Langkah setup berurutan: clone → `pnpm install` → buat DB (perintah SQL Fase 0.2) → salin `.env` → `pnpm --filter @perpus/shared build` → `pnpm db:migrate` → `pnpm db:seed` → `pnpm dev` → buka `http://localhost:5173`.
- [ ] Tabel akun seed & cara melihat kode QR seed (output seed / Prisma Studio).
- [ ] Daftar script root, struktur folder singkat, cara menjalankan test (termasuk menyiapkan `perpus_test`), cara memicu cron manual (`pnpm job:reminders --date=2026-12-15`), tips kamera di HP (HTTPS/`--host`).
- [ ] Troubleshooting: port bentrok, `pg_trgm` gagal dibuat (butuh superuser), cookie refresh tidak terkirim (pastikan akses lewat proxy Vite, bukan langsung port 3000).

### 17.2 `walkthrough.md`
- [ ] **Automated Checks**: daftar perintah persis (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, grep audit) beserta hasil aktual yang teramati (jumlah test lulus, durasi).
- [ ] **API Verification**: contoh `curl` untuk register, login (simpan cookie dengan `-c`/`-b`), QR lookup case-sensitive, borrow, return terlambat, renew ditolak, pay fine, review tidak eligible, export CSV — masing-masing dengan payload, status HTTP yang diharapkan, dan query SQL pengecekan state DB.
- [ ] **UI End-to-End**: skenario langkah demi langkah:
  1. Guest: cari buku, filter, buka detail, lihat jam operasional.
  2. Registrasi member baru → kartu digital tampil → unduh PNG.
  3. Staff: counter pinjam via ketik cepat + Enter (simulasi USB), via kamera (scan kartu dari HP), via autocomplete.
  4. Staff: counter pinjam member seed yang punya denda/overdue/suspended → ditolak dengan pesan spesifik.
  5. Staff: return terlambat melewati Minggu + libur (mock tanggal via data seed) → denda hanya hari buka; pilih Rusak → bayar sekarang → struk.
  6. Member: perpanjang (sukses & ditolak), lihat denda, tulis ulasan (setelah pinjam), lihat rekomendasi berubah.
  7. Notifikasi: lonceng bertambah setelah transaksi; jalankan `job:reminders` 2× → tanpa duplikat.
  8. Admin: ubah settings (maks buku 1) → counter menolak buku kedua; tambah hari libur; suspend member → member melihat banner; waive denda; audit log mencatat semua aksi.
  9. Admin: tambah buku + cover + 3 eksemplar → cetak label (print preview A4).
  10. Dashboard & laporan + ekspor CSV dibuka di spreadsheet.
- [ ] **Edge Cases PRD §11**: tabel 7 kriteria → langkah uji → hasil yang diharapkan → bukti (nama test otomatis atau langkah manual).
- [ ] **Known limitations / backlog**: dark mode, bulk pay denda, reservasi, notifikasi email.

### 17.3 Penutupan
- [ ] Perbarui `task.md`: semua item `[x]` hanya bila terverifikasi.
- [ ] Perbarui `implementation_plan.md` bila ada keputusan yang berubah selama implementasi (tambahkan bagian "Perubahan dari rencana").
- [ ] Commit final dengan pesan ringkas per fase (disarankan commit per fase sepanjang pengerjaan).
- **Gate Fase 17:** dokumen lengkap; orang baru dapat menjalankan proyek dari nol mengikuti README dan memverifikasi seluruh fitur mengikuti `walkthrough.md`.

---

## Definition of Done (Global)

- [ ] 20 fitur PRD §1.2 berfungsi end-to-end (centang per fitur):
  - [ ] 1 Login & registrasi · [ ] 2 Pinjam/kembali QR · [ ] 3 Denda & pelunasan · [ ] 4 Master buku · [ ] 5 Riwayat peminjaman
  - [ ] 6 Ulasan & rating · [ ] 7 Pencarian & filter · [ ] 8 Perpanjangan · [ ] 9 Master user · [ ] 10 Rekomendasi
  - [ ] 11 Notifikasi + cron · [ ] 12 Stok berbasis eksemplar · [ ] 13 Waktu operasional & libur · [ ] 14 Kartu perpus digital
  - [ ] 15 Kategori & rak · [ ] 16 Cetak label QR · [ ] 17 Status kondisi buku · [ ] 18 Dashboard & laporan · [ ] 19 Audit trail · [ ] 20 Pengaturan dinamis
- [ ] 7 kriteria penerimaan PRD §11 terbukti (otomatis atau manual terdokumentasi).
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` hijau.
- [ ] Bug audit Fase 16 selesai tanpa temuan terbuka.
- [ ] `walkthrough.md` & README lengkap.


---

## Fase 18 — Pesan Validasi Non-Teknis & Perbaikan Skema/Kontrak (`packages/shared`)

### 18.1 Custom Error Map Zod v4 & Humanizer Bahasa Indonesia Non-Teknis
- [x] Buat `packages/shared/src/errors/validation-messages.ts`:
  - Implementasikan *custom error map* Zod v4 (`configureZodLocale()`) yang memetakan seluruh `issue.code` (`invalid_type`, `too_small`, `too_big`, `invalid_format`, `invalid_value`, `not_multiple_of`, `unrecognized_keys`) menjadi pesan Bahasa Indonesia sehari-hari tanpa istilah teknis (`string`, `null`, `undefined`, `NaN`, `boolean`, `number`, `UUID`, `field`, `JSON`, `payload`).
  - Tangani kasus khusus: input `null`/`undefined`/kosong pada field wajib → `'Bagian ini wajib diisi'`; `NaN` atau bukan angka pada input angka → `'Mohon masukkan angka yang benar'`; angka desimal pada bilangan bulat → `'Mohon masukkan angka bulat tanpa koma atau desimal'`.
  - Implementasikan dan ekspor fungsi `humanizeValidationMessage(rawMessage: string): string` sebagai *fallback sanitizer* atas pesan error mentah baik di server maupun client.
- [x] Panggil `configureZodLocale()` saat inisialisasi `packages/shared/src/index.ts` dan ekspor `configureZodLocale` serta `humanizeValidationMessage`.
- [x] Audit pesan eksplisit di `packages/shared/src/errors/error-codes.ts` dan `packages/shared/src/schemas/common.ts`, `book.ts`, `settings.ts`, `operating.ts`, `loan.ts`, `fine.ts`, `copy.ts`, `review.ts`, `auth.ts`, `user.ts`:
  - Ganti `'Format UUID tidak valid'` → `'Pilihan data tidak valid'`.
  - Ganti seluruh `'Minimal satu field ... harus diubah'` → `'Minimal satu informasi ... harus diubah'`.
  - Tambahkan pesan Bahasa Indonesia yang jelas pada batas `.min()`, `.max()`, dan `.int()` di `bookBaseFields`, `createBookSchema`, `systemSettingsSchema`, `addCopiesSchema`, dan `returnSchema`.
- **Verifikasi:** tidak ada satu pun pesan di `packages/shared/src/schemas/` atau `errors/` yang memuat kata teknis `string`, `null`, `undefined`, `NaN`, `UUID`, atau `field`.

### 18.2 Dukungan Query `?all=true` & Penyeragaman Field Opsional Nullable
- [x] Perbarui `packages/shared/src/schemas/category.ts`:
  - Tambahkan `all: booleanQuerySchema.optional()` pada `listCategoriesQuerySchema`.
  - Ubah `createCategorySchema.description` menjadi `z.string().trim().max(500, 'Deskripsi kategori maksimal 500 karakter').nullable().optional()`.
- [x] Perbarui `packages/shared/src/schemas/rack.ts`:
  - Tambahkan `all: booleanQuerySchema.optional()` pada `listRacksQuerySchema`.
- [x] Seragamkan penerimaan `.nullable().optional()` pada seluruh skema input opsional yang menerima `null` dari form frontend:
  - `packages/shared/src/schemas/auth.ts`: `registerSchema.phone`, `registerSchema.address`.
  - `packages/shared/src/schemas/user.ts`: `createUserSchema.phone`, `createUserSchema.address`.
  - `packages/shared/src/schemas/operating.ts`: `createHolidaySchema.description`.
  - `packages/shared/src/schemas/copy.ts`: `addCopiesSchema.acquiredAt`, `addCopiesSchema.conditionNotes`.
  - `packages/shared/src/schemas/loan.ts`: `returnSchema.notes`.
  - `packages/shared/src/schemas/review.ts`: `upsertReviewSchema.comment`, `moderateReviewSchema.reason`.
- **Verifikasi:** `createCategorySchema.safeParse({ name: 'Fiksi', description: null }).success === true` dan `listCategoriesQuerySchema.safeParse({ all: 'true' }).success === true`.

### 18.3 Kewajiban Field Lokasi Fisik (`location`) pada Skema Rak
- [x] Perbarui `packages/shared/src/schemas/rack.ts`:
  - Pada `createRackSchema`: ubah `location` menjadi wajib diisi `z.string().trim().min(1, 'Lokasi fisik rak wajib diisi').max(150, 'Lokasi fisik maksimal 150 karakter')`.
  - Pada `updateRackSchema`: ubah `location` menjadi `z.string().trim().min(1, 'Lokasi fisik rak wajib diisi').max(150, 'Lokasi fisik maksimal 150 karakter').optional()` (hapus `.nullable()` agar lokasi fisik tidak dapat dikosongkan saat edit).
- **Verifikasi:** `createRackSchema.safeParse({ code: 'A-01', name: 'Rak Fiksi' })` dan `{ code: 'A-01', name: 'Rak Fiksi', location: '   ' }` keduanya gagal dengan pesan `'Lokasi fisik rak wajib diisi'`.

### 18.4 Kontrak DTO `avatarUrl` & Unit Test `@perpus/shared`
- [x] Tambahkan properti `avatarUrl: string | null` pada:
  - `AuthUserDto`, `MemberCardDto`, `UserListItemDto` (`UserDetailDto` otomatis mewarisi dari `AuthUserDto`) di `packages/shared/src/types/user.ts`.
  - `QrMemberLookupDto['member']` di `packages/shared/src/types/circulation.ts`.
- [x] Tambahkan unit test regresi di `packages/shared/src/__tests__/schemas.test.ts` untuk:
  1. `listCategoriesQuerySchema` & `listRacksQuerySchema` menerima `all: 'true'` / `all: true`.
  2. `createCategorySchema`, `registerSchema`, `createUserSchema`, `createHolidaySchema` menerima `null` maupun `undefined` pada field opsional.
  3. `createRackSchema` & `updateRackSchema` menolak `location` kosong/`null` dengan pesan `'Lokasi fisik rak wajib diisi'`.
  4. Pesan error Zod pada input `null`, `NaN`, tipe salah, dan field tak dikenal selalu berbahasa Indonesia non-teknis.
- [x] Jalankan `pnpm --filter @perpus/shared build`, `typecheck`, `lint`, dan `test`.
- **Gate Fase 18:** build `@perpus/shared` menghasilkan `dist/` terbaru dan seluruh unit test `@perpus/shared` hijau 100%.

---

## Fase 19 — Perbaikan Backend API, Validasi & Format Laporan CSV (`apps/api`)

### 19.1 Service Kategori & Rak (`?all=true` & `location` Wajib)
- [x] Perbarui `apps/api/src/modules/categories/categories.service.ts`:
  - Pada `listCategories(query)`: jalankan cabang paginasi hanya bila `!query.all && (query.page !== undefined || query.limit !== undefined)`; jika `query.all === true`, kembalikan seluruh kategori terurut `name ASC` beserta `bookCount` tanpa `meta`.
- [x] Perbarui `apps/api/src/modules/racks/racks.service.ts`:
  - Pada `listRacks(query)`: jalankan cabang paginasi hanya bila `!query.all && (query.page !== undefined || query.limit !== undefined)`; jika `query.all === true`, kembalikan seluruh rak terurut `code ASC` beserta `bookCount` tanpa `meta`.
  - Pada `createRack`: simpan `location: input.location` (kini dijamin string non-kosong oleh `createRackSchema`).
- [x] Pastikan `loans.service.ts` dan `reviews.service.ts` menangani `input.notes ?? null` dan `input.comment ?? null` secara aman terhadap tipe `.nullable().optional()` dari Fase 18.
- **Verifikasi:** `GET /api/categories?all=true` dan `GET /api/racks?all=true` masing-masing mengembalikan `200 OK`.

### 19.2 Middleware Validasi & Error Handler Ramah Pengguna
- [x] Perbarui `apps/api/src/middlewares/validate.ts`:
  - Bungkus setiap `issue.message` dengan `humanizeValidationMessage(issue.message)` dari `@perpus/shared`.
  - Ubah pesan utama `AppError('VALIDATION_ERROR', ...)` menjadi `'Mohon periksa kembali data yang Anda isi'`.
- [x] Perbarui `apps/api/src/middlewares/error-handler.ts`:
  - Terapkan `humanizeValidationMessage` pada fallback `err instanceof ZodError`.
  - Haluskan pesan `isPayloadTooLargeError` (`'Ukuran data yang dikirim melebihi batas maksimal'`) dan `isJsonSyntaxError` (`'Format data permintaan tidak dapat diproses'`).
- [x] Sesuaikan assertion pesan utama bila diperlukan pada `apps/api/src/middlewares/__tests__/validate.test.ts` & `error-handler.test.ts`, serta tambahkan test yang memastikan error tipe `null` tidak mengandung kata Inggris `"Invalid input"`.
- **Verifikasi:** unit test middleware di `apps/api/src/middlewares/__tests__/` lulus 100%.

### 19.3 Perbaikan Struktur & Format Laporan CSV (`csv.ts` & `reports.service.ts`)
- [x] Perbarui `apps/api/src/utils/csv.ts`:
  - Pertahankan `sanitizeCsvCell`, `formatCsvField`, dan `toCsv` (UTF-8 BOM `\uFEFF`, pemisah koma `,`, CRLF `\r\n`, sanitasi `=`, `+`, `-`, `@`, `\t`, `\r`).
  - Tambahkan interface `CsvReportOptions<T>` dan fungsi `toCsvReport<T>(options)` yang merangkai:
    1. Baris judul laporan (huruf kapital jelas).
    2. Baris-baris metadata (`Perpustakaan`, `Periode Laporan`, `Filter Aktif`, `Waktu Ekspor`).
    3. Satu baris kosong pemisah sebelum header tabel.
    4. Header kolom tabel + baris data tabel.
    5. Satu baris kosong pemisah + blok baris **Ringkasan Total** di bagian bawah (seluruh sel metadata & ringkasan tetap melewati `formatCsvField` / `sanitizeCsvCell`).
- [x] Perbarui `apps/api/src/modules/reports/reports.service.ts`:
  - Ambil `settings.libraryName` dan waktu ekspor lokal (`Asia/Jakarta` WIB) untuk header laporan.
  - **Laporan Peminjaman (`exportLoanReportCsv`)**:
    - 14 kolom rapi: `No.`, `Kode Pinjam`, `Tanggal Pinjam` (`formatDateId`), `Jatuh Tempo` (`formatDateId`), `Tanggal Kembali` (`formatDateId` atau `-`), `Status`, `Nama Member`, `Kode QR Member` (case-sensitive atau `-`), `Judul Buku`, `Kode QR Eksemplar` (case-sensitive), `Petugas Peminjaman`, `Petugas Pengembalian` (`-` bila belum kembali), `Kondisi Pengembalian` (`-` bila belum kembali), `Jumlah Perpanjangan`.
    - Blok ringkasan bawah: `Total Transaksi`, `Sedang Dipinjam`, `Sudah Dikembalikan`.
  - **Laporan Denda & Pendapatan (`exportFineReportCsv`)**:
    - 14 kolom rapi: `No.`, `No. Struk` (`-` bila belum lunas/dibebaskan), `Kode Pinjam` (`r.loan.loanCode`), `Tanggal Denda` (`formatDateId`), `Nama Member`, `Judul Buku`, `Jenis Denda`, `Hari Terlambat`, `Nominal (Rp)` (angka murni), `Nominal Terformat` (`formatRupiah`), `Status Pembayaran`, `Tanggal Pelunasan` (`formatDateId` atau `-`), `Petugas Pemroses` (`-` bila belum ada), `Alasan Pembebasan` (`-` bila tidak ada).
    - Blok ringkasan bawah: `Denda Lunas` (jumlah transaksi, nominal angka, nominal Rupiah), `Denda Belum Lunas`, `Denda Dibebaskan`, dan `Total Keseluruhan`.
- **Verifikasi:** output CSV tetap diawali `\uFEFF`, tetap menyanitasi `=CMD|calc`, memuat header metadata, nomor urut, `Kode Pinjam` di laporan denda, serta baris ringkasan total.

### 19.4 Unit & Integration Test Backend (Kategori, Rak & CSV)
- [x] Perbarui `apps/api/src/utils/__tests__/csv.test.ts`: tambahkan unit test untuk `toCsvReport` (struktur judul, metadata, baris kosong pemisah, tabel, ringkasan, dan sanitasi formula di semua bagian).
- [x] Perbarui `apps/api/tests/integration/categories-racks.test.ts`:
  - Tambahkan pengujian `GET /api/categories?all=true` & `GET /api/racks?all=true` → `200 OK`.
  - Tambahkan pengujian `POST /api/categories` dengan `description: null` → `201 Created`.
  - Perbarui payload `POST /api/racks` yang valid agar menyertakan `location`, dan tambahkan pengujian `POST /api/racks` tanpa `location` → `400 VALIDATION_ERROR` dengan pesan `'Lokasi fisik rak wajib diisi'`.
- [x] Perbarui `apps/api/tests/integration/reports.test.ts` untuk memverifikasi struktur baru CSV peminjaman & denda (header metadata, kolom `No.`, `Kode Pinjam`, sanitasi formula, dan ringkasan total).
- **Gate Fase 19:** unit test `csv.test.ts`, `validate.test.ts`, serta integration test `categories-racks.test.ts` & `reports.test.ts` lulus 100%.

---

## Fase 20 — Migrasi Database & Backend Upload Foto Profil (`apps/api`)

### 20.1 Skema & Migrasi Prisma (`users.avatarUrl`)
- [x] Tambahkan `avatarUrl String? @db.VarChar(255)` pada model `User` di `apps/api/prisma/schema.prisma`.
- [x] Buat file migrasi `apps/api/prisma/migrations/<timestamp>_add_user_avatar_url/migration.sql` (`ALTER TABLE "users" ADD COLUMN "avatarUrl" VARCHAR(255);`) dan terapkan ke `perpus_db` (`pnpm --filter @perpus/api db:deploy`) serta `perpus_test` (`pnpm --filter @perpus/api db:test:prepare`).
- [x] Jalankan `pnpm --filter @perpus/api db:generate` agar tipe Prisma Client terbaru memuat `User.avatarUrl`.
- **Verifikasi:** kolom `avatarUrl` terdaftar di tabel `users` pada `perpus_db` maupun `perpus_test`.

### 20.2 Penyimpanan Lokal `uploads/avatars`, Multer & Helper Penghapusan File Aman
- [x] Buat `apps/api/uploads/avatars/.gitkeep` dan tambahkan aturan ignore `apps/api/uploads/avatars/*` beserta `!apps/api/uploads/avatars/.gitkeep` di `.gitignore`.
- [x] Perbarui `apps/api/src/app.ts`:
  - Ekspor `resolveAvatarUploadDir()` yang mengarah ke `path.join(resolveUploadsStaticRoot(), 'avatars')`.
  - Pastikan direktori `resolveAvatarUploadDir()` dibuat otomatis (`fs.mkdirSync(..., { recursive: true })`) saat `createApp()`.
- [x] Perbarui `apps/api/src/config/multer.ts`:
  - Ekstrak pembuat uploader gambar `createImageUpload(resolveDir)` dengan whitelist `.jpg`, `.jpeg`, `.png`, `.webp`, pencocokan MIME ketat, batas `env.UPLOAD_MAX_BYTES` (2 MB), dan nama file `crypto.randomUUID() + ext`.
  - Ekspor `coverUpload` dan `avatarUpload`.
- [x] Perbarui `apps/api/src/lib/files.ts`:
  - Perluas `deleteUploadedFile(filePath)` agar aman menghapus file sementara di dalam `resolveUploadDir()` maupun `resolveAvatarUploadDir()`.
  - Tambahkan `deleteAvatarFile(avatarUrl)` yang memvalidasi prefix `/uploads/avatars/`, menolak karakter `/` atau `\`, dan memastikan `isInsideDirectory(resolved, resolveAvatarUploadDir())`.
- **Verifikasi:** tidak ada celah *path traversal* pada `deleteAvatarFile` maupun `deleteUploadedFile`.

### 20.3 Proyeksi `userPublicSelect` & Mapper `avatarUrl` Lintas Modul
- [x] Tambahkan `avatarUrl: true` ke `userPublicSelect` di `apps/api/src/lib/selects.ts`.
- [x] Perbarui pemetaan `avatarUrl: user.avatarUrl` di:
  - `apps/api/src/modules/auth/auth.mapper.ts` (`toAuthUserDto`).
  - `apps/api/src/modules/auth/auth.service.ts` (`getMe` → objek `memberCard`).
  - `apps/api/src/modules/users/users.service.ts` (`toUserListItemDto`; serta pada `remove()` ambil `avatarUrl` user sebelum delete dan panggil `deleteAvatarFile(target.avatarUrl)` sesudah transaksi delete sukses).
  - `apps/api/src/modules/qr/qr.service.ts` (`lookupQrCode` → objek `member`).
- **Verifikasi:** `pnpm --filter @perpus/api typecheck` lulus tanpa error properti `avatarUrl` yang terlewat.

### 20.4 Endpoint `PUT` & `DELETE /api/auth/me/avatar` + Integration Test
- [x] Di `apps/api/src/modules/auth/auth.service.ts`:
  - Implementasikan `updateAvatar(userId: string, file: Express.Multer.File | undefined, ip: string | null): Promise<AuthUserDto>`:
    - Validasi keberadaan `file` (`BAD_REQUEST` dengan pesan `'Silakan pilih file foto profil terlebih dahulu'`).
    - Simpan `/uploads/avatars/${file.filename}` ke `users.avatarUrl` di dalam `prisma.$transaction` beserta `recordAudit` (`USER_UPDATE`, `changedFields: ['avatarUrl']`).
    - Hapus file baru bila transaksi gagal; hapus file avatar lama (`deleteAvatarFile`) bila transaksi sukses.
  - Implementasikan `deleteAvatar(userId: string, ip: string | null): Promise<AuthUserDto>`:
    - Set `users.avatarUrl = null` di dalam `prisma.$transaction` beserta `recordAudit` (`USER_UPDATE`, `removedAvatar: true`), lalu hapus file avatar lama di disk.
- [x] Tambahkan `updateMyAvatarController` & `deleteMyAvatarController` di `auth.controller.ts` dan daftarkan di `auth.routes.ts`:
  - `PUT /api/auth/me/avatar` (`authenticate`, `avatarUpload.single('avatar')`)
  - `DELETE /api/auth/me/avatar` (`authenticate`)
- [x] Tambahkan integration test pada `apps/api/tests/integration/auth.test.ts`:
  - Tolak tanpa token (`401`), tolak format `.gif` (`400 INVALID_FILE_TYPE`), tolak ukuran > 2 MB (`413 FILE_TOO_LARGE`).
  - Sukses upload `.png` → `200`, `user.avatarUrl` diawali `/uploads/avatars/`, `GET /api/auth/me` mengembalikan `user.avatarUrl` & `memberCard.avatarUrl`, file dapat diakses via `GET /uploads/avatars/<namafile>`.
  - Upload foto kedua menggantikan foto pertama dan menghapus file foto pertama dari disk.
  - `DELETE /api/auth/me/avatar` mengatur `avatarUrl` kembali `null` dan menghapus file dari disk.
- **Gate Fase 20:** seluruh test suite backend (`pnpm --filter @perpus/api test`, `typecheck`, `lint`) lulus 100%.

---

## Fase 21 — Perbaikan Bug UI Frontend & Isolasi Cetak Struk Denda (`apps/web`)

### 21.1 Isolasi Cetak Struk Denda (`BaseModal.vue`, `FineReceiptModal.vue`, `main.css`)
- [x] Perbarui `apps/web/src/components/ui/BaseModal.vue`:
  - Tambahkan prop opsional `printOnly?: boolean` (default `false`).
  - Pasang `:data-print-only="props.printOnly ? 'true' : undefined"` pada elemen backdrop hasil `<Teleport to="body">`.
  - Sinkronkan class `has-print-only-modal` pada `document.body` melalui `watch(() => [props.open, props.printOnly])` dan pastikan selalu dihapus pada `onBeforeUnmount`.
- [x] Perbarui `apps/web/src/assets/main.css` pada blok `@media print`:
  - Sembunyikan seluruh anak langsung `body.has-print-only-modal > *:not([data-print-only="true"])` (`display: none !important`).
  - Atur `body.has-print-only-modal > [data-print-only="true"]` menjadi `position: static !important; display: block !important; padding: 0 !important; background: #ffffff !important;`.
- [x] Perbarui `apps/web/src/components/loan/FineReceiptModal.vue`:
  - Berikan prop `:print-only="true"` ke `<BaseModal>`.
  - Pastikan kontainer struk tampak tajam saat dicetak (`print:w-[80mm] print:max-w-full print:mx-auto print:bg-[#FFFFFF] print:text-[#000000] print:p-4 print:border print:border-dashed print:border-neutral-400`).
- **Verifikasi:** ketika `FineReceiptModal` dibuka dan dicetak, `#app` tersembunyi di mode print; ketika `FineReceiptModal` ditutup, `/admin/print-labels` tetap mencetak grid label A4 dengan normal.

### 21.2 Penghapusan Keterangan `(Case-Sensitive)` pada Kartu Member Digital
- [x] Perbarui `apps/web/src/components/loan/DigitalLibraryCard.vue`:
  - Ubah teks `"Kode QR Anggota (Case-Sensitive)"` menjadi `"Kode QR Anggota"`.
- **Verifikasi:** tidak ada teks `(Case-Sensitive)` pada tampilan maupun hasil unduhan PNG Kartu Perpus Digital.

### 21.3 Perbaikan Form Lokasi Rak Wajib (`RacksView.vue`) & Moderasi Ulasan (`ReviewsModerationView.vue`)
- [x] Perbarui `apps/web/src/views/admin/RacksView.vue`:
  - Ubah `<FormField label="Lokasi Fisik (opsional)">` menjadi `<FormField label="Lokasi Fisik" :error="fieldErrors['location']" required>`.
  - Pada `handleSave()`, kirim `location: location.value` sebagai string ke `createRackSchema` / `updateRackSchema` sehingga input kosong langsung memunculkan pesan `'Lokasi fisik rak wajib diisi'` di bawah field.
- [x] Perbarui `apps/web/src/views/admin/ReviewsModerationView.vue`:
  - Ubah label alasan moderasi dari `(opsional)` menjadi `Alasan Penyembunyian` dengan `required`, `hint="Minimal 3 karakter"`, dan ikat `:error="hideError"` pada `FormField` & `BaseTextarea`.
- **Verifikasi:** submit form Tambah Rak tanpa mengisi Lokasi Fisik tertahan di client dengan pesan `'Lokasi fisik rak wajib diisi'`.

### 21.4 Humanizer Pesan Error Validasi di Client (`api-error.ts`)
- [x] Perbarui `apps/web/src/utils/api-error.ts`:
  - Gunakan `humanizeValidationMessage` dari `@perpus/shared` pada setiap pesan di `zodIssuesToFieldErrors` dan `extractFieldErrors`.
  - Pada `extractApiError`: bila kode error adalah `VALIDATION_ERROR`, pastikan `message` utama juga ramah pengguna (dan bila `fieldErrors` tidak terpetakan ke form tertentu namun `details[0]` punya pesan spesifik, tampilkan pesan ramah tersebut).
- **Gate Fase 21:** `pnpm --filter @perpus/web typecheck` dan `pnpm --filter @perpus/web test` hijau.

---

## Fase 22 — Komponen `UserAvatar`, Upload Foto di Halaman Profil & Integrasi UI (`apps/web`)

### 22.1 Komponen Reusable `UserAvatar.vue`
- [x] Buat `apps/web/src/components/ui/UserAvatar.vue`:
  - Mendukung props `src?: string | null`, `name: string`, dan `size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'`.
  - Merender gambar profil bulat (`rounded-full object-cover border border-outline-variant/50`) jika `src` tersedia dan berhasil dimuat; otomatis jatuh ke inisial 1–2 huruf (`bg-surface-variant text-primary font-serif`) bila `src` bernilai `null` atau event `@error` terpanggil.
  - Me-reset state error gambar ketika nilai `props.src` berubah.
- [x] Tambahkan unit test untuk `UserAvatar.vue` di `apps/web/tests/ui-kit.test.ts` (mode gambar vs fallback inisial).
- **Verifikasi:** unit test `ui-kit.test.ts` lulus.

### 22.2 API Client & Sinkronisasi State Reaktif (`auth.api.ts` & `stores/auth.ts`)
- [x] Perbarui `apps/web/src/services/auth.api.ts`:
  - Tambahkan `uploadAvatar(file: File): Promise<AuthUserDto>` (`PUT /auth/me/avatar` menggunakan `FormData` dengan key `'avatar'`).
  - Tambahkan `deleteAvatar(): Promise<AuthUserDto>` (`DELETE /auth/me/avatar`).
- [x] Perbarui `apps/web/src/stores/auth.ts`:
  - Tambahkan action `applyUpdatedUser(updatedUser: AuthUserDto)` yang memperbarui `user.value = updatedUser` dan menyinkronkan `memberCard.value` (`name`, `email`, `status`, `avatarUrl`) bila `memberCard.value` sudah dimuat.
- **Verifikasi:** perubahan nama atau foto profil langsung tercermin di Navbar dan Kartu Member Digital tanpa muat ulang halaman.

### 22.3 Panel Upload, Ganti & Hapus Foto Profil di `ProfileView.vue`
- [x] Perbarui `apps/web/src/views/member/ProfileView.vue`:
  - Tambahkan section **"Foto profil"** di atas ringkasan identitas dengan `UserAvatar` ukuran `xl`, informasi format (`JPG, PNG, atau WebP · Maksimal 2 MB`), tombol **"Pilih foto"** / **"Ganti foto"** (ikon `Camera` dari `lucide-vue-next`), dan tombol **"Hapus foto"** (ikon `Trash2`) bila `auth.user.avatarUrl` terisi.
  - Validasi ukuran (≤ 2 MB) dan tipe file di sisi client dengan pesan ramah non-teknis sebelum memanggil `authApi.uploadAvatar(file)`.
  - Gunakan `auth.applyUpdatedUser(updated)` baik setelah upload/hapus foto maupun setelah `handleSaveProfile`, disertai notifikasi toast Bahasa Indonesia yang jelas dan penanganan state `avatarUploading` / `avatarDeleting`.
- **Verifikasi:** pengguna (Member, Staff, maupun Admin) dapat mengunggah, mengganti, dan menghapus foto profilnya dari `/profile`.

### 22.4 Integrasi `UserAvatar` di Kartu Member Digital, Header/Navbar & Master Pengguna
- [x] **Kartu Member Digital** (`apps/web/src/components/loan/DigitalLibraryCard.vue`):
  - Ganti blok lingkaran inisial statis dengan `<UserAvatar :src="props.card.avatarUrl" :name="props.card.name" size="lg" />`.
- [x] **Header / Navbar** pada ketiga layout:
  - `apps/web/src/layouts/StaffAdminLayout.vue`: tampilkan `UserAvatar` ukuran `xs` di tombol profil header kanan atas ( menggantikan ikon generik bila login).
  - `apps/web/src/layouts/PublicLayout.vue`: tampilkan `UserAvatar` ukuran `xs` pada tautan `/profile` di header desktop dan menu mobile.
  - `apps/web/src/layouts/MemberLayout.vue`: tampilkan tautan cepat `/profile` ber-`UserAvatar` ukuran `sm` di header atas di sebelah lonceng notifikasi.
- [x] **Master Pengguna & Counter**:
  - `apps/web/src/views/admin/UsersView.vue`: tampilkan `UserAvatar` ukuran `sm` di kolom Pengguna mendampingi nama & email.
  - `apps/web/src/views/admin/UserDetailView.vue`: tampilkan `UserAvatar` ukuran `lg` pada kartu profil utama pengguna, dan sertakan `avatarUrl: user.value.avatarUrl` pada `memberCardPreview`.
  - `apps/web/src/components/qr/MemberAutocomplete.vue`: tampilkan `UserAvatar` ukuran `sm` di daftar hasil pencarian member.
- **Gate Fase 22:** `pnpm --filter @perpus/web build`, `typecheck`, `lint`, dan `test` lulus tanpa error maupun warning.

---

## Fase 23 — Post-Coding Bug Audit (`perpus-bug-audit`), Regresi Menyeluruh & `walkthrough.md`

### 23.1 Audit Bug, Keamanan & Invarian Domain
- [x] Jalankan seluruh daftar periksa `perpus-bug-audit`:
  - **Zero N+1 Queries**: pastikan tidak ada query Prisma di dalam loop pada seluruh file yang diubah.
  - **Proyeksi Data Sensitif**: pastikan `passwordHash` dan `refreshTokens` tetap tidak pernah terekspos pada endpoint avatar maupun user.
  - **Keamanan Upload & File**: pastikan file gagal/diganti/dihapus selalu dibersihkan tanpa kebocoran *path traversal*.
  - **Keamanan CSV**: pastikan seluruh baris metadata, data, dan ringkasan di `toCsvReport` tetap aman dari *formula injection*.
  - **Invarian QR Case-Sensitive**: jalankan pemeriksaan grep `toUpperCase|toLowerCase` untuk memastikan tidak ada transformasi huruf pada `memberQrCode` atau `qrCode`.
  - **Bebas Emotikon UI**: jalankan pemindaian regex Unicode pictographic atas `apps/web/src` untuk memastikan 0 emotikon/emoji.
- [x] Perbaiki setiap potensi bug yang ditemukan hingga bersih 100%.

### 23.2 Verifikasi Otomatis Seluruh Monorepo
- [x] Jalankan berurutan dari root workspace:
  1. `pnpm build`
  2. `pnpm typecheck`
  3. `pnpm lint`
  4. `pnpm format:check` (atau `pnpm format` bila diperlukan)
  5. `pnpm test` (`@perpus/shared`, `@perpus/api`, `@perpus/web`)
- **Verifikasi:** kelima perintah keluar dengan kode `0` (0 error, 0 warning, seluruh test lulus).

### 23.3 Dokumentasi Pengujian (`walkthrough.md`) & Penutupan Tugas
- [x] Tambahkan bagian **"Revisi v1.1 — Bug Fixes, Validasi Non-Teknis, Format CSV & Foto Profil"** di `walkthrough.md` yang merinci:
  - Hasil aktual seluruh *automated checks* & jumlah test yang lulus.
  - Panduan verifikasi API (`GET /api/categories?all=true`, `GET /api/racks?all=true`, validasi rak & pesan ramah non-teknis, contoh output CSV baru, `PUT/DELETE /api/auth/me/avatar`).
  - Langkah uji manual UI end-to-end untuk kedelapan poin perbaikan/fitur.
- [x] Tandai seluruh item Fase 18–23 di `task.md` menjadi `[x]` setelah seluruh verifikasi lulus.
- **Gate Fase 23:** seluruh 8 poin revisi v1.1 terverifikasi tuntas, bebas regresi, dan terdokumentasi di `walkthrough.md`.


---

## Fase 24 — Data Kutipan & Komponen Animasi Buku Terbuka (`HeroOpenBook`)

### 24.1 Kurasi Data Kutipan Sastra & Konfigurasi Elemen Melayang
- [x] Buat `apps/web/src/constants/hero-quotes.ts`:
  - Definisikan interface strict TypeScript `HeroBookQuote` (`id`, `chapter`, `text`, `author`), `FloatingWordItem` (`id`, `label`, `leftClass`, `delayMs`, `durationMs`, `desktopOnly`), dan `AmbientMoteItem` (`id`, `leftClass`, `sizeClass`, `delayMs`, `durationMs`).
  - Isi 6 kutipan sastra/literasi berbahasa Indonesia yang hangat, autentik, dan singkat (maks. 2–3 baris agar proporsional di atas buku terbuka).
  - Isi 7 kata literasi melayang (`Aksara`, `Halaman`, `Bab I`, `Ilmu`, `Imajinasi`, `Kisah`, `Arsip`) dan 8 partikel cahaya kertas hangat dengan variasi posisi dan durasi organik.
- **Verifikasi:** file murni TypeScript tanpa `any`, tanpa emoji, dan lulus `tsc`.

### 24.2 Komponen Animasi 3D Buku Terbuka (`HeroOpenBook.vue`)
- [x] Buat `apps/web/src/components/home/HeroOpenBook.vue`:
  - Bangun panggung editorial (`w-full max-w-xl min-h-[350px] sm:min-h-[400px] rounded-lg bg-surface-container border border-outline-variant/60 relative overflow-hidden`) dengan pendar cahaya kertas hangat (token warna perpustakaan, tanpa gradien neon/ungu).
  - Implementasikan model buku 3D CSS (`perspective: 1100px`, `transform-style: preserve-3d`): sampul kulit terakota (`bg-primary`), punggung buku, tumpukan halaman krem kiri & kanan, pita pembatas buku, garis teks editorial, serta lembar balik halaman (`isFlipping`) yang berayun halus saat berganti kutipan.
  - Implementasikan animasi buka buku otomatis saat komponen di-mount (`isBookOpen` → `true` setelah frame awal; langsung terbuka bila `prefers-reduced-motion: reduce`).
  - Tampilkan lapisan kata-kata literasi melayang (`FLOATING_WORDS`) dan partikel cahaya (`AMBIENT_MOTES`) yang terbit dari punggung buku terbuka (`aria-hidden="true"`).
  - Tampilkan kartu kutipan aktif (`<figure><blockquote>...</blockquote><figcaption>...</figcaption></figure>`) dengan `<Transition mode="out-in">` halus di atas buku terbuka.
  - Tambahkan kontrol interaktif ringkas: klik buku atau tombol **"Kutipan berikutnya"** (ikon `ChevronRight` dari `lucide-vue-next`) + indikator titik halaman, auto-rotasi setiap 6,5 detik yang otomatis jeda saat *hover*/*focus*, serta pembersihan timer di `onBeforeUnmount`.
  - Tambahkan aturan `<style scoped>` untuk `@keyframes` 3D book-open, page-flip, float-word, float-mote, serta `@media (prefers-reduced-motion: reduce)`.
- **Verifikasi:** `pnpm --filter @perpus/web typecheck` dan `eslint` pada kedua file baru lulus tanpa error/warning.
- **Gate Fase 24:** komponen `HeroOpenBook.vue` dan data `hero-quotes.ts` selesai dan bebas error tipe maupun lint.

---

## Fase 25 — Integrasi ke Beranda (`HomeView.vue`) & Unit Test Komponen

### 25.1 Penggantian Kontainer Kanan Hero di `HomeView.vue`
- [x] Perbarui `apps/web/src/views/public/HomeView.vue`:
  - Import `HeroOpenBook` dari `@/components/home/HeroOpenBook.vue`.
  - Hapus konstanta `HERO_ILLUSTRATION_URL`, ref `heroImgFailed`, serta import ikon `Library` yang tidak lagi digunakan.
  - Ganti seluruh blok kolom kanan hero (`lg:col-span-6` yang sebelumnya menampilkan gambar/fallback statis) dengan `<HeroOpenBook :library-name="settings.libraryName" />`.
- **Verifikasi:** tidak ada lagi URL gambar eksternal yang gagal muat atau variabel/import tidak terpakai di `HomeView.vue`.

### 25.2 Unit Test `HeroOpenBook.vue`
- [x] Perbarui `apps/web/tests/ui-kit.test.ts`:
  - Tambahkan suite test `HeroOpenBook` menggunakan `vi.useFakeTimers()`:
    1. Memastikan buku beralih ke state terbuka (`data-book-open="true"`) setelah mount dan merender kutipan pertama + nama penulisnya.
    2. Memastikan klik tombol *"Kutipan berikutnya"* mengganti teks kutipan ke kutipan berikutnya secara siklik.
    3. Memastikan rotasi otomatis berjalan sesuai interval dan tidak melempar error setelah `unmount()`.
- **Gate Fase 25:** `pnpm --filter @perpus/web test` lulus 100% (termasuk test baru `HeroOpenBook`).

---

## Fase 26 — Audit (`perpus-bug-audit`), Verifikasi Produksi & `walkthrough.md`

### 26.1 Post-Coding Bug Audit & Verifikasi Otomatis
- [x] Jalankan pemeriksaan `perpus-bug-audit` pada perubahan Fase 24–25:
  - Cek pembersihan timer (`clearInterval` / `clearTimeout`) saat unmount dan tidak ada double-interval saat `mouseenter`/`mouseleave` cepat.
  - Cek responsivitas tanpa *horizontal overflow* di `360px+` serta dukungan `prefers-reduced-motion`.
  - Cek 0 emotikon/emoji pada `apps/web/src` dan 0 transformasi case pada kode QR.
- [x] Jalankan berurutan (tanpa `build`, sesuai aturan *no build* kecuali diinstruksikan user):
  1. `pnpm --filter @perpus/web typecheck`
  2. `pnpm --filter @perpus/web lint`
  3. `pnpm format:check` (atau `pnpm format` bila diperlukan)
  4. `pnpm --filter @perpus/web test`
- **Verifikasi:** seluruh perintah keluar dengan kode `0` tanpa error maupun warning.

### 26.2 Dokumentasi Pengujian (`walkthrough.md`) & Penutupan Fase
- [x] Tambahkan bagian **"Revisi v1.2 — Animasi Buku Terbuka & Kutipan Sastra di Hero Beranda"** di `walkthrough.md` (hasil automated checks + panduan uji visual & interaksi manual di browser desktop/mobile).
- [x] Tandai seluruh checklist Fase 24–26 menjadi `[x]` di `task.md`.
- **Gate Fase 26:** seluruh animasi hero berjalan mulus, responsif, teruji, dan terdokumentasi di `walkthrough.md`.


---

# Revisi v1.3 — Asisten CS AI (Agentic RAG via Tool Calling, OpenAI-Compatible)

> Rujukan desain: `implementation_plan.md` §18. Semua item `[ ]` menunggu instruksi eksekusi dari user. **Dilarang menjalankan `build`** kecuali diinstruksikan.

---

## Fase 27 — Kontrak Shared Chat (`packages/shared`)

### 27.1 Konstanta chat
- [ ] Buat `packages/shared/src/constants/chat.ts`:
  - `CHAT_LIMITS` (`MAX_MESSAGE_CHARS: 1000`, `MAX_HISTORY_MESSAGES: 12`, `MAX_BOOK_RESULTS: 5`, `MAX_BOOK_CARDS: 5`, `MAX_SCHEDULE_DAYS: 14`).
  - `CHAT_ROLES = ['user', 'assistant']`, `CHAT_TOOL_NAMES` (8 tool) + tipe `ChatRole`, `ChatToolName`.
  - `CHAT_SUGGESTIONS_GUEST` & `CHAT_SUGGESTIONS_MEMBER` (4 pertanyaan cepat masing-masing, Bahasa Indonesia, tanpa emoji).
- **Verifikasi:** `as const` + tipe turunan, tanpa `any`.

### 27.2 Zod schema & pesan validasi
- [ ] Buat `packages/shared/src/schemas/chat.ts`: `chatMessageSchema` (`strict`, trim, 1–1000) & `chatRequestSchema` (1–12 pesan, `refine` pesan terakhir `role: 'user'`) + tipe `ChatRequestInput`.
- [ ] Tambah pesan validasi non-teknis chat di `packages/shared/src/errors/validation-messages.ts`.
- **Verifikasi:** role `system`/`tool` ditolak; field asing ditolak (`strict`).

### 27.3 DTO & error code
- [ ] Buat `packages/shared/src/types/chat.ts`: `ChatBookCardDto`, `ChatLinkDto`, `ChatReplyDto`, `ChatStatusDto`.
- [ ] Tambah `AI_DISABLED` (503), `AI_PROVIDER_ERROR` (502), `AI_TIMEOUT` (504), `CHAT_RATE_LIMITED` (429) di `packages/shared/src/errors/error-codes.ts` (pesan Indonesia non-teknis).
- [ ] Export semua file baru di `packages/shared/src/index.ts`.

### 27.4 Unit test shared
- [ ] Tambah kasus di `packages/shared/src/__tests__/schemas.test.ts` (valid, role tidak sah, pesan kosong/terlalu panjang, > 12 pesan, pesan terakhir `assistant`).
- **Gate Fase 27:** `pnpm --filter @perpus/shared typecheck && pnpm --filter @perpus/shared test` hijau.

---

## Fase 28 — Konfigurasi Env & Adapter AI OpenAI-Compatible (`apps/api`)

### 28.1 Dependensi & environment
- [ ] Tambah dependensi `openai` ke `apps/api/package.json` (`pnpm --filter @perpus/api add openai`).
- [ ] Perbarui `apps/api/src/config/env.ts`: `AI_ENABLED`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TEMPERATURE`, `AI_MAX_OUTPUT_TOKENS`, `AI_TIMEOUT_MS`, `AI_MAX_TOOL_ROUNDS`, `CHAT_RATE_LIMIT_PER_10_MIN` + `superRefine` (key & model wajib bila `AI_ENABLED=true`).
- [ ] Perbarui `apps/api/.env.example`: blok AI default Gemini (`gemini-2.5-flash`) + contoh OpenAI & Ollama (dikomentari) + catatan "model wajib mendukung tool calling".
- **Verifikasi:** `AI_ENABLED=true` tanpa `AI_API_KEY` → proses gagal boot dengan pesan jelas; `AI_ENABLED=false` → boot normal.

### 28.2 Adapter `ai-client.ts`
- [ ] Buat `apps/api/src/lib/ai-client.ts`: interface `AiChatClient`, tipe `AiMessage`/`AiToolDefinition`/`AiToolCall`/`AiCompletion`, `createOpenAiCompatibleClient`, `getAiClient` (singleton lazy), `setAiClientForTesting`.
- [ ] Normalisasi respons lintas provider (`content` null, `tool_calls[].id` kosong → `call_<i>`), `timeout`, `maxRetries: 1`.
- [ ] Pemetaan error: abort/timeout → `AI_TIMEOUT`; error HTTP provider → `AI_PROVIDER_ERROR`; detail asli hanya di log (tanpa API key).
- [ ] Unit test `apps/api/src/lib/__tests__/ai-client.test.ts` (normalisasi & pemetaan error dengan SDK di-mock).
- **Gate Fase 28:** `pnpm --filter @perpus/api typecheck` bersih & test adapter hijau.

---

## Fase 29 — Repository & Tool Publik (`apps/api/src/modules/chat/`)

### 29.1 Repository chat
- [ ] Buat `chat.repository.ts`:
  - `searchBooksForChat({ query, category, author, availableOnly, limit })` — tokenisasi maks 5 kata kunci + stopword sederhana, `OR` insensitive (`title`, `author`, `synopsis`, `publisher`, nama kategori), `select` minimal + rak, `take ≤ 5`, stok via `countAvailableByBookIds` (reuse dari `books.repository.ts`).
  - `getBookDetailForChat(bookId)` — buku + kategori + rak (`code`, `name`, `location`) + agregat eksemplar per status (1 `groupBy`).
  - `listCategoriesForChat()` — nama + `_count.books`.
- **Verifikasi:** tidak ada query Prisma di dalam loop; tidak memilih `qrCode`.

### 29.2 Pengetahuan statis & tool publik
- [ ] Buat `chat.knowledge.ts` (SOP: pinjam/kembali di counter dengan kartu digital QR, perpanjangan, rusak/hilang, pembayaran denda, registrasi) — angka kebijakan diambil dari `getPublicSettings()`, bukan hardcode.
- [ ] Buat `chat.tools.ts`: tipe `ChatToolDefinition` (`name`, `access: 'public' | 'member'`, `parameters` JSON Schema sederhana, `argsSchema` Zod, `handler(ctx, args)`), lalu implementasikan `search_books`, `get_book_detail`, `list_categories`, `get_library_schedule` (reuse `getOperatingCalendar` + status buka saat ini), `get_library_rules`.
- [ ] Helper `getToolsForActor(actor)` & `executeToolCall(ctx, call)` (whitelist nama, `safeParse` argumen, `try/catch` → `TOOL_FAILED`).
- **Verifikasi:** JSON Schema tanpa `$schema/$ref/oneOf/anyOf`; output tanpa PII.

### 29.3 Unit test tool publik & repository
- [ ] Buat `apps/api/src/modules/chat/__tests__/chat.tools.test.ts` & `chat.repository.test.ts` (DB test): pencarian kata kunci & kategori, `availableOnly`, stok benar, argumen invalid → error terstruktur, jadwal menghormati hari libur & hari tutup.
- **Gate Fase 29:** test modul chat (publik) hijau, typecheck & lint bersih.

---

## Fase 30 — Tool Member & Isolasi Kepemilikan Data

### 30.1 Query data pribadi member
- [ ] Tambah di `chat.repository.ts`: `getActiveLoansForMember(memberId)` (1 query `include` judul buku) & `getFinesForMember(memberId, status)` (maks 10 + agregat total `UNPAID`).
- [ ] Ekstrak aturan kelayakan perpanjangan dari `loans.service.ts` (`RenewRule`) menjadi fungsi murni bersama (mis. `evaluateRenewRules`) **tanpa mengubah perilaku `renewLoan`**, lalu reuse di tool.
- **Verifikasi:** test loans yang sudah ada tetap hijau (regresi nol).

### 30.2 Tool member
- [ ] Implementasikan `get_my_active_loans` (jatuh tempo, sisa/lewat hari operasional via `countOverdueOperationalDays`, estimasi denda via `calculateLateFine`, kelayakan perpanjangan), `get_my_fines`, `get_my_borrow_eligibility` (reuse `evaluateMemberEligibility`).
- [ ] `memberId` selalu dari `ctx.actor.id`; tool member hanya tersedia untuk `role === 'MEMBER'`, selain itu kembalikan `{ error: 'LOGIN_REQUIRED' }`.

### 30.3 Test kepemilikan
- [ ] Tambah test: member A hanya melihat pinjaman/denda miliknya; guest & staff ditolak tool member; serialisasi tanpa email/telepon/alamat/`memberQrCode`.
- **Gate Fase 30:** seluruh test chat + test loans/fines lama hijau.

---

## Fase 31 — Orkestrator, Prompt, Middleware & Endpoint `/api/chat`

### 31.1 System prompt & orkestrator
- [ ] Buat `chat.prompt.ts` (`buildSystemPrompt({ libraryName, today, timezone, scope })` berisi aturan grounding, read-only, lingkup, anti-injeksi, gaya tanpa emoji).
- [ ] Buat `chat.service.ts` `runChat(actor, messages)`: guard `AI_ENABLED`, potong riwayat, loop maks `AI_MAX_TOOL_ROUNDS`, maks 4 tool call/putaran (`Promise.all`), panggilan final `tool_choice: 'none'`, fallback jawaban aman, bangun `books[]`/`links[]` dari hasil tool, log metadata (tanpa isi pesan di production).
- [ ] `getChatStatus()` → `{ enabled, model }`.

### 31.2 Middleware & rate limit
- [ ] Tambah `authenticateIfPresent` di `apps/api/src/middlewares/authenticate.ts` (header ada tapi invalid/expired → 401).
- [ ] Tambah `chatLimiter` di `apps/api/src/middlewares/rate-limit.ts` (10 menit, `CHAT_RATE_LIMIT_PER_10_MIN`, key `user:<id>` atau `ipKeyGenerator`, skip di test, kode `CHAT_RATE_LIMITED`).
- [ ] Tambah test middleware di `apps/api/src/middlewares/__tests__/auth-middleware.test.ts`.

### 31.3 Routes & controller
- [ ] Buat `chat.controller.ts` & `chat.routes.ts` (`GET /status`, `POST /` dengan `authenticateIfPresent` → `chatLimiter` → `validate({ body: chatRequestSchema })`).
- [ ] Daftarkan `apiRouter.use('/chat', chatRouter)` di `apps/api/src/routes.ts`.

### 31.4 Test orkestrator & integrasi
- [ ] Unit `chat.service.test.ts` dengan fake `AiChatClient`: jawaban langsung, 1–2 putaran tool, batas putaran, nama tool tak dikenal, argumen rusak, timeout/provider error.
- [ ] Integrasi `apps/api/tests/chat.test.ts` (supertest): status, guest vs member, isolasi member A/B, token expired → 401, `AI_ENABLED=false` → 503, body invalid → 400.
- **Gate Fase 31:** `pnpm --filter @perpus/api typecheck && pnpm --filter @perpus/api lint && pnpm --filter @perpus/api test` hijau.

---

## Fase 32 — Frontend Service & Store (`apps/web`)

### 32.1 Service API
- [ ] Buat `apps/web/src/services/chat.api.ts` (`getChatStatus`, `sendChatMessage`) memakai `http`.

### 32.2 Store Pinia
- [ ] Buat `apps/web/src/stores/chatAssistant.ts`: state (`enabled`, `isOpen`, `isSending`, `messages`, `lastError`), aksi `loadStatus`, `toggle`, `send`, `retryLast`, `reset`.
- [ ] Persistensi `sessionStorage` berkunci `perpus.chat.<userId|guest>`; `watch` `auth.user?.id` → `reset()`.
- [ ] Cegah kirim ganda, validasi panjang 1000 karakter, kirim hanya 12 pesan terakhir non-error.

### 32.3 Test store
- [ ] Buat `apps/web/tests/chat-assistant-store.test.ts` (kirim sukses, error, retry, reset saat ganti user, pemotongan riwayat).
- **Gate Fase 32:** `pnpm --filter @perpus/web typecheck && pnpm --filter @perpus/web test` hijau.

---

## Fase 33 — Widget UI Chat & Integrasi Layout

### 33.1 Komponen chat
- [ ] Buat `apps/web/src/components/chat/ChatMessageBubble.vue` (teks polos `whitespace-pre-line`, **tanpa `v-html`**, bubble error + tombol "Coba lagi").
- [ ] Buat `ChatBookCard.vue` (sampul/fallback `BookOpen`, judul, penulis, badge stok, kode rak `font-mono`, `RouterLink` ke `/books/:id`).
- [ ] Buat `ChatSuggestionChips.vue` (guest/member).
- [ ] Buat `ChatAssistantWidget.vue`: tombol melayang `MessageCircle`, panel desktop `380×560`, bottom sheet layar penuh `< 640px`, header (label "Dijawab AI dari data perpustakaan", `RotateCcw`, `X`), daftar pesan `aria-live="polite"`, indikator mengetik `Loader2`, input + tombol `Send` (Enter kirim, Shift+Enter baris baru), `Esc` menutup, `role="dialog"`, fokus otomatis ke input.
- **Verifikasi:** ikon hanya dari `lucide-vue-next`, 0 emoji, token warna design system.

### 33.2 Integrasi layout
- [ ] Pasang widget di `apps/web/src/layouts/PublicLayout.vue` & `apps/web/src/layouts/MemberLayout.vue` (posisi dinaikkan di atas bottom-nav mobile member); render hanya bila `enabled`.
- [ ] Pastikan **tidak** tampil di `StaffAdminLayout`, `AuthLayout`, `PrintLayout`.

### 33.3 Test widget
- [ ] Buat `apps/web/tests/chat-widget.test.ts` (tersembunyi saat `enabled:false`, chips saat kosong, kirim pesan → bubble + kartu buku, state error, konten berbahaya `<script>` tampil sebagai teks).
- **Gate Fase 33:** typecheck, lint, test web hijau; responsif `360px+` tanpa *horizontal overflow*.

---

## Fase 34 — Bug Audit (`perpus-bug-audit`), Verifikasi & `walkthrough.md`

### 34.1 Post-coding bug audit
- [ ] Jalankan checklist `perpus-bug-audit` pada Fase 27–33: RBAC/ownership tool member, PII di hasil tool & log, N+1, loop tool, timeout/AbortController, timezone tanggal di prompt & jadwal, XSS (`v-html`), state UI (kirim ganda, reset saat logout), kebocoran `AI_API_KEY`.
- [ ] Perbaiki seluruh temuan.

### 34.2 Verifikasi otomatis (tanpa `build`)
- [ ] `pnpm typecheck`
- [ ] `pnpm lint`
- [ ] `pnpm format:check` (jalankan `pnpm format` bila perlu)
- [ ] `pnpm test`
- **Verifikasi:** seluruh perintah exit code `0`.

### 34.3 Dokumentasi pengujian
- [ ] Tambah bagian **"Revisi v1.3 — Asisten CS AI"** di `walkthrough.md`: setup `.env` (Gemini, OpenAI, Ollama), hasil automated checks, skenario API (curl) & UI guest/member (cari buku, cek stok & rak, jam buka & libur, aturan denda, pinjaman jatuh tempo, denda saya, pertanyaan di luar topik, upaya prompt injection, rate limit, `AI_ENABLED=false`).
- [ ] Tandai seluruh checklist Fase 27–34 menjadi `[x]`.
- **Gate Fase 34:** Asisten CS AI teruji, aman, dan terdokumentasi.


---

# Revisi v1.3 — Asisten CS AI "Sastra" (Agentic RAG via Tool Calling, OpenAI-Compatible)

> Rujukan desain: `implementation_plan.md` §18. Semua item `[ ]` menunggu instruksi eksekusi dari user. **Dilarang menjalankan `build`** kecuali diinstruksikan.
> Pesan fallback baku: **"Pustakawan sedang sibuk, mohon coba beberapa saat lagi."** (`CHAT_BUSY_MESSAGE`).

---

## Fase 27 — Kontrak Shared: Sastra, Setting & Chat (`packages/shared`)

### 27.1 Konstanta chat & persona
- [x] Buat `packages/shared/src/constants/chat.ts`: `CHAT_ASSISTANT_NAME = 'Sastra'`, `CHAT_ASSISTANT_TAGLINE`, `CHAT_BUSY_MESSAGE`, `CHAT_GREETING`, `CHAT_LIMITS`, `CHAT_ROLES`, `CHAT_REPLY_STATUSES`, `CHAT_TOOL_NAMES`, `CHAT_SUGGESTIONS_GUEST/MEMBER` + tipe turunan.
- **Verifikasi:** `as const`, tanpa `any`, tanpa emoji.

### 27.2 Setting `ai_chat_enabled`
- [x] Perbarui `packages/shared/src/constants/settings.ts`: tambah `ai_chat_enabled` ke `SETTING_KEYS` (bukan `PUBLIC_SETTING_KEYS`), mapping `aiChatEnabled`, `DEFAULT_SETTINGS.aiChatEnabled = false`, deskripsi.
- [x] Perbarui `packages/shared/src/schemas/settings.ts`: `aiChatEnabled: z.boolean(...)` dengan pesan Indonesia.
- [x] Pastikan `SystemSettingsDto` mendapat `aiChatEnabled` dan `PublicSettingsDto` tidak.

### 27.3 Zod schema chat, DTO & error code
- [x] Buat `packages/shared/src/schemas/chat.ts` (`chatMessageSchema`, `chatRequestSchema` + refine pesan terakhir `user`).
- [x] Buat `packages/shared/src/types/chat.ts`: `ChatBookCardDto`, `ChatLinkDto`, `ChatReplyDto` (`status: 'answered' | 'busy'`), `ChatStatusDto`, `AiChatAdminStatusDto`, `AiChatHealthCheckDto`.
- [x] Tambah `CHAT_RATE_LIMITED` (429, pesan = `CHAT_BUSY_MESSAGE`) & `AI_NOT_CONFIGURED` (422) di `packages/shared/src/errors/error-codes.ts`.
- [x] Export semua di `packages/shared/src/index.ts`.

### 27.4 Unit test shared
- [x] Tambah kasus di `packages/shared/src/__tests__/schemas.test.ts` (chat request valid/invalid, `aiChatEnabled` boolean & non-boolean ditolak).
- **Gate Fase 27:** `pnpm --filter @perpus/shared typecheck && pnpm --filter @perpus/shared test` hijau.

---

## Fase 28 — Env & Adapter AI OpenAI-Compatible (`apps/api`)

### 28.1 Dependensi & environment
- [x] `pnpm --filter @perpus/api add openai`.
- [x] Perbarui `apps/api/src/config/env.ts`: `AI_BASE_URL`, `AI_API_KEY` (opsional), `AI_MODEL`, `AI_TEMPERATURE`, `AI_MAX_OUTPUT_TOKENS`, `AI_TIMEOUT_MS`, `AI_MAX_TOOL_ROUNDS`, `CHAT_RATE_LIMIT_PER_10_MIN` + helper `isAiConfigured()` & `getAiProviderHost()`.
- [x] Perbarui `apps/api/.env.example`: blok Gemini default + contoh OpenAI & Ollama + catatan "aktifkan Sastra dari menu Pengaturan Admin".
- **Verifikasi:** `AI_API_KEY` kosong → server tetap boot, `isAiConfigured() === false`.

### 28.2 Adapter `ai-client.ts`
- [x] Buat `apps/api/src/lib/ai-client.ts`: `AiChatClient`, tipe pesan/tool, `AiUnavailableError` (`reason`: `TIMEOUT | PROVIDER_RATE_LIMITED | PROVIDER_ERROR`), `createOpenAiCompatibleClient`, `getAiClient`, `setAiClientForTesting`.
- [x] Normalisasi respons lintas provider; `timeout`, `maxRetries: 1`; log error tanpa API key.
- [x] Unit test `apps/api/src/lib/__tests__/ai-client.test.ts` (normalisasi, pemetaan timeout/429/5xx).
- **Gate Fase 28:** `pnpm --filter @perpus/api typecheck` bersih & test adapter hijau.

---

## Fase 29 — Backend Saklar Sastra di Pengaturan Admin

### 29.1 Settings service
- [x] Perbarui `apps/api/src/modules/settings/settings.service.ts`: `BOOLEAN_SETTING_FIELDS`, parse `'true'/'false'` (nilai rusak → `false` + warn), mapping `ai_chat_enabled` di `getSettings()`, `pickPublicSettings()` tetap tanpa `aiChatEnabled`.
- [x] `updateSettings()`: tolak `aiChatEnabled: true` bila `!isAiConfigured()` → `AppError('AI_NOT_CONFIGURED')`; audit log tetap tercatat lewat alur yang ada.

### 29.2 Seed
- [x] Verifikasi `apps/api/prisma/seed-data/settings.ts` menambahkan `ai_chat_enabled = 'false'` dan memakai `skipDuplicates` (DB lama tidak tertimpa); sesuaikan bila perlu.

### 29.3 Test settings
- [x] Tambah test (unit/integrasi settings): GET admin memuat `aiChatEnabled`, GET publik tidak memuatnya, PATCH aktivasi tanpa konfigurasi → 422, PATCH oleh STAFF/MEMBER → 403, PATCH nonaktif selalu boleh.
- **Gate Fase 29:** test settings hijau & test lama tidak regresi.

---

## Fase 30 — Repository & Tool Publik (`apps/api/src/modules/chat/`)

### 30.1 Repository chat
- [x] Buat `chat.repository.ts`: `searchBooksForChat`, `getBookDetailForChat`, `listCategoriesForChat` (select minimal, `take ≤ 5`, stok via `countAvailableByBookIds`).
- **Verifikasi:** tidak ada query di dalam loop; tidak memilih `qrCode`.

### 30.2 Pengetahuan statis & tool publik
- [x] Buat `chat.knowledge.ts` (SOP perpustakaan; angka kebijakan dari `getPublicSettings()`).
- [x] Buat `chat.tools.ts`: tipe `ChatToolDefinition` + `search_books`, `get_book_detail`, `list_categories`, `get_library_schedule`, `get_library_rules`; helper `getToolsForActor` & `executeToolCall` (whitelist, `safeParse`, `TOOL_FAILED`).
- **Verifikasi:** JSON Schema tanpa `$schema/$ref/oneOf/anyOf`; output tanpa PII.

### 30.3 Test tool publik & repository
- [x] Buat `apps/api/src/modules/chat/__tests__/chat.tools.test.ts` & `chat.repository.test.ts` (kata kunci, kategori, `availableOnly`, stok, argumen invalid, jadwal libur/tutup).
- **Gate Fase 30:** test hijau, typecheck & lint bersih.

---

## Fase 31 — Tool Member & Isolasi Kepemilikan Data

### 31.1 Query & aturan bersama
- [x] Tambah `getActiveLoansForMember` & `getFinesForMember` di `chat.repository.ts`.
- [x] Ekstrak aturan perpanjangan (`RenewRule`) dari `loans.service.ts` menjadi fungsi murni bersama tanpa mengubah perilaku `renewLoan`.
- **Verifikasi:** test loans lama tetap hijau.

### 31.2 Tool member
- [x] Implementasikan `get_my_active_loans`, `get_my_fines`, `get_my_borrow_eligibility` (`memberId` dari `ctx.actor.id`; hanya `role === 'MEMBER'`, selain itu `LOGIN_REQUIRED`).

### 31.3 Test kepemilikan
- [x] Member A hanya melihat datanya sendiri; guest & staff ditolak; tanpa email/telepon/alamat/`memberQrCode`.
- **Gate Fase 31:** test chat + test loans/fines lama hijau.

---

## Fase 32 — Orkestrator Sastra, Fallback Busy, Middleware & Endpoint

### 32.1 System prompt & orkestrator
- [x] Buat `chat.prompt.ts` (`buildSystemPrompt`) dengan persona **Sastra**, grounding ketat, read-only, lingkup, anti-injeksi, tanpa emoji, tidak menyebut nama model/vendor.
- [x] Buat `chat.service.ts`:
  - `runChat`: cek `aiChatEnabled` & `isAiConfigured()` → `busyReply()` tanpa memanggil LLM; loop tool (maks `AI_MAX_TOOL_ROUNDS`, 4 call/putaran); panggilan final `toolChoice: 'none'`; bangun `books[]`/`links[]` dari hasil tool.
  - **Fallback terpusat:** `AiUnavailableError` & error tak terduga → `busyReply()` (HTTP 200, `CHAT_BUSY_MESSAGE`) + log `reason`.
  - `getChatStatus()` → `{ assistantName: 'Sastra', available }`; `getAiAdminStatus()`; `runAiHealthCheck()` (prompt singkat tanpa tools, latensi, pesan non-teknis).

### 32.2 Middleware & rate limit
- [x] Tambah `authenticateIfPresent` di `apps/api/src/middlewares/authenticate.ts`.
- [x] Tambah `chatLimiter` (handler `CHAT_RATE_LIMITED`) & `aiHealthCheckLimiter` di `apps/api/src/middlewares/rate-limit.ts`.
- [x] Tambah test middleware di `apps/api/src/middlewares/__tests__/auth-middleware.test.ts`.

### 32.3 Routes & controller
- [x] Buat `chat.controller.ts` & `chat.routes.ts` (`GET /status`, `POST /`, `GET /admin-status` ADMIN, `POST /health-check` ADMIN).
- [x] Daftarkan `apiRouter.use('/chat', chatRouter)` di `apps/api/src/routes.ts`.

### 32.4 Test orkestrator & integrasi
- [x] Unit `chat.service.test.ts` (fake `AiChatClient`): jawaban langsung, putaran tool, batas putaran, setting nonaktif → busy & LLM tidak dipanggil, timeout/429/provider error/error tak terduga → busy dengan `CHAT_BUSY_MESSAGE`.
- [x] Integrasi `apps/api/tests/chat.test.ts`: status mengikuti setting, guest vs member, isolasi A/B, token expired → 401, body invalid → 400, endpoint admin hanya ADMIN.
- **Gate Fase 32:** `pnpm --filter @perpus/api typecheck && pnpm --filter @perpus/api lint && pnpm --filter @perpus/api test` hijau.

---

## Fase 33 — Frontend Service & Store (`apps/web`)

### 33.1 Service API
- [x] Buat `apps/web/src/services/chat.api.ts` (`getChatStatus`, `sendChatMessage`, `getAiAdminStatus`, `runAiHealthCheck`).

### 33.2 Store Pinia
- [x] Buat `apps/web/src/stores/chatAssistant.ts`: state (`assistantName`, `available`, `isOpen`, `isSending`, `messages`), aksi `loadStatus`, `toggle`, `send`, `retryLast`, `reset`.
- [x] Respons `busy` → balasan Sastra netral; error jaringan/429/5xx/tak terduga → balasan lokal `CHAT_BUSY_MESSAGE`; 400 → pesan validasi.
- [x] Pesan `busy` tidak ikut riwayat; kirim maks 12 pesan; `sessionStorage` per `userId|guest`; reset saat ganti user.

### 33.3 Test store
- [x] Buat `apps/web/tests/chat-assistant-store.test.ts` (answered, busy server, fallback jaringan/429/500, retry, reset ganti user, pemotongan riwayat).
- **Gate Fase 33:** `pnpm --filter @perpus/web typecheck && pnpm --filter @perpus/web test` hijau.

---

## Fase 34 — Widget Sastra & Integrasi Layout

### 34.1 Komponen chat
- [x] Buat `apps/web/src/components/chat/ChatMessageBubble.vue` (teks polos, **tanpa `v-html`**, label "Sastra", bubble busy netral + "Coba lagi").
- [x] Buat `ChatBookCard.vue` (sampul/fallback `BookOpen`, stok, rak `font-mono`, `RouterLink` `/books/:id`).
- [x] Buat `ChatSuggestionChips.vue` (sapaan `CHAT_GREETING` + chips guest/member).
- [x] Buat `ChatAssistantWidget.vue`: tombol `MessageCircle` (`aria-label="Buka chat dengan Sastra"`), header avatar "S" + nama **Sastra** + tagline + indikator *"Siap membantu"* / *"Sedang sibuk"*, panel desktop 380×560 / bottom sheet mobile, indikator mengetik `Loader2`, input + `Send` (Enter kirim, Shift+Enter baris baru), `Esc`, `role="dialog"`, `aria-live="polite"`, catatan kaki sumber data.
- **Verifikasi:** ikon `lucide-vue-next`, 0 emoji, token warna design system.

### 34.2 Integrasi layout
- [x] Pasang widget di `apps/web/src/layouts/PublicLayout.vue` & `MemberLayout.vue` (tetap tampil saat Sastra sibuk/nonaktif; posisi di atas bottom-nav member mobile).
- [x] Pastikan tidak tampil di `StaffAdminLayout`, `AuthLayout`, `PrintLayout`.

### 34.3 Test widget
- [x] Buat `apps/web/tests/chat-widget.test.ts` (nama Sastra, chips, kirim → bubble + kartu buku, bubble busy + "Coba lagi", `<script>` tampil sebagai teks).
- **Gate Fase 34:** typecheck, lint, test web hijau; responsif 360px+ tanpa *horizontal overflow*.

---

## Fase 35 — Kartu "Asisten CS AI — Sastra" di Pengaturan Admin

### 35.1 UI pengaturan
- [x] Perbarui `apps/web/src/views/admin/SettingsView.vue`: section baru dengan saklar `role="switch"` *"Aktifkan Sastra"* (disimpan via alur `PATCH /api/settings` yang ada, field `aiChatEnabled`), toast sukses aktif/nonaktif.
- [x] Tampilkan status konfigurasi server dari `getAiAdminStatus()` (badge *"Siap"* / *"Belum dikonfigurasi"*, model `font-mono`, host provider); saklar `disabled` + catatan langkah konfigurasi bila belum siap.
- [x] Tombol **"Uji Koneksi"** (`PlugZap`, loading `Loader2`) → `runAiHealthCheck()`, tampilkan hasil & latensi non-teknis.
- [x] Tangani `422 AI_NOT_CONFIGURED` dengan pesan server; state loading/error konsisten dengan halaman.
- [x] Perbarui `apps/web/src/stores/settings.ts` bila tipe/form setting perlu menyertakan `aiChatEnabled`.

### 35.2 Test view
- [x] Tambah test `apps/web/tests/settings-ai-chat.test.ts` (saklar disabled saat belum dikonfigurasi, toggle memanggil update setting, uji koneksi menampilkan hasil).
- **Gate Fase 35:** typecheck, lint, test web hijau; 0 emoji.

---

## Fase 36 — Bug Audit (`perpus-bug-audit`), Verifikasi & `walkthrough.md`

### 36.1 Post-coding bug audit
- [x] Checklist `perpus-bug-audit` untuk Fase 27–35: RBAC endpoint admin & tool member, PII di hasil tool & log, kebocoran `AI_API_KEY`/detail teknis ke pelanggan, N+1, loop tool, timeout, timezone, XSS (`v-html`), state UI (kirim ganda, reset logout), saklar berlaku seketika.
- [x] Perbaiki seluruh temuan.

### 36.2 Verifikasi otomatis (tanpa `build`)
- [x] `pnpm typecheck`
- [x] `pnpm lint`
- [x] `pnpm format:check` (jalankan `pnpm format` bila perlu)
- [x] `pnpm test`
- **Verifikasi:** seluruh perintah exit code `0`.

### 36.3 Dokumentasi pengujian
- [x] Tambah bagian **"Revisi v1.3 — Asisten CS AI Sastra"** di `walkthrough.md`: setup `.env` (Gemini/OpenAI/Ollama), aktivasi dari Pengaturan Admin, uji koneksi, skenario guest & member, nonaktifkan → balasan *"Pustakawan sedang sibuk, mohon coba beberapa saat lagi."*, API key salah/provider mati/limit → balasan sama, prompt injection, di luar topik.
- [x] Tandai seluruh checklist Fase 27–36 menjadi `[x]`.
- **Gate Fase 36:** Sastra teruji, aman, dan terdokumentasi.
