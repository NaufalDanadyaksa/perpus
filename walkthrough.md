# Walkthrough & Verification Log — Perpus

## Fase 0 — Persiapan Lingkungan Lokal (Tanpa Docker)

### 1. Verifikasi Toolchain
Perintah yang dijalankan (dengan `/usr/local/bin` dan `/Applications/Postgres.app/Contents/Versions/latest/bin` di `PATH`):

```bash
node -v        # v25.9.0 (>= 20)
pnpm -v        # 12.4.2 (>= 9)
psql --version # psql (PostgreSQL) 18.4 (Postgres.app)
git --version  # git version 2.39.5 (Apple Git-154)
```

### 2. Verifikasi PostgreSQL 18 Lokal (`Postgres.app`)
- Server PostgreSQL 18 (`Postgres.app`) dijalankan pada `localhost:5432`.
- Role `perpus` dibuat dengan `LOGIN`, `PASSWORD 'perpus'`, `CREATEDB`.
- Database `perpus_db` dan `perpus_test` dibuat dengan owner `perpus`, schema `public` dimiliki `perpus`, `server_encoding = UTF8`, dan ekstensi `pg_trgm` aktif di kedua database.
  - *Catatan:* `perpus_test` sebelumnya sudah ada berisi 9 tabel kosong sisa proyek Laravel (`users` = 0 baris), sehingga dibuat ulang agar bersih untuk migrasi Prisma.

Verifikasi koneksi:

```bash
psql "postgresql://perpus:perpus@localhost:5432/perpus_db" -c "SELECT 1"
psql "postgresql://perpus:perpus@localhost:5432/perpus_test" -c "SELECT 1"
```

Keduanya mengembalikan `1` tanpa error, dan `pg_extension` mengonfirmasi `pg_trgm` terpasang.

### 3. Verifikasi Repository Git
- Branch default: `main`.
- File konfigurasi dibuat: `.gitignore` (termasuk pengecualian `!apps/*/.env.example`) dan `.editorconfig`.
- Commit awal mencakup seluruh dokumen perencanaan (`PRD.md`, `DESIGN.md`, `GEMINI.md`, `implementation_plan.md`, `task.md`, `walkthrough.md`), `.agents/`, `.gitignore`, dan `.editorconfig`.

---

## Fase 1 — Fondasi Monorepo & Tooling

### 1. Perubahan Utama
- **Workspace root:** `package.json`, `pnpm-workspace.yaml` (dengan `overrides.zod = "^3.24.2"` sesuai pnpm v12), `tsconfig.base.json`.
- **Lint & format:** `eslint.config.js` (ESLint 9 flat config + `typescript-eslint` `strictTypeChecked` + `eslint-plugin-vue` + `no-restricted-syntax` untuk `$queryRawUnsafe`/`$executeRawUnsafe`), `.prettierrc`, `.prettierignore`.
- **Skeleton paket:** `packages/shared` (`@perpus/shared`), `apps/api` (`@perpus/api`), `apps/web` (`@perpus/web`) beserta symlink workspace `@perpus/shared`.
- **Lingkungan & README:** `.env.example`, `apps/api/.env.example`, `apps/web/.env.example`, `apps/api/.env` (dengan `JWT_ACCESS_SECRET` acak dari `openssl rand -base64 48`), `apps/web/.env`, `apps/api/uploads/covers/.gitkeep`, dan `README.md`.

### 2. Temuan & Perbaikan Audit
- `pnpm.overrides` di `package.json` diabaikan pada pnpm v12 → dipindahkan ke `overrides` di `pnpm-workspace.yaml`.
- Instalasi awal `typescript` menarik `7.0.2` yang belum didukung `typescript-eslint@8.75.0` → di-pin ke `typescript@^5` (`5.9.3`) sehingga `pnpm peers check` dan `pnpm lint` bersih tanpa error.

### 3. Verifikasi Otomatis (Gate Fase 1)
```bash
pnpm -r exec pwd       # Menampilkan 3 paket: shared, api, web
pnpm peers check       # No peer dependency issues found
pnpm typecheck         # Lulus di @perpus/shared, @perpus/api, @perpus/web
pnpm lint              # 0 errors, 0 warnings
pnpm format:check      # All matched files use Prettier code style!
pnpm test              # Berjalan di ketiga paket
```

---

## Fase 2 — `packages/shared` (Domain Types, Zod Schemas, Utilities)

### 1. Perubahan Utama
- **Constants (`src/constants/`):** `qr.ts`, `enums.ts` (8 enum Prisma), `audit.ts` (27 `AUDIT_ACTIONS`), `limits.ts`, `settings.ts` (9 `SETTING_KEYS`, `DEFAULT_SETTINGS`, `PUBLIC_SETTING_KEYS`, mapping snake/camelCase), `labels.ts` (mapping label UI Bahasa Indonesia).
- **Errors (`src/errors/error-codes.ts`):** 35 kode error terstandar (`ERROR_CODES`) beserta HTTP status dan pesan Bahasa Indonesia sesuai PRD.
- **Utilities (`src/utils/`):** `date.ts`, `operational-day.ts` (keputusan D1 + `NoOperationalDayError` + `getOperatingStatus`), `fine.ts` (mapping table `RETURN_CONDITION_TO_FINE_TYPE`/`RETURN_CONDITION_TO_COPY_STATUS`), `qr.ts`, `format.ts`, `pagination.ts`, `slug.ts`.
- **Zod Schemas (`src/schemas/`):** 14 file skema (`common`, `auth`, `user`, `category`, `rack`, `book`, `copy`, `loan`, `fine`, `review`, `notification`, `operating`, `settings`, `report`) — seluruh `z.object` memakai `.strict()`, dan `qrCodeSchema` mempertahankan *case-sensitivity*.
- **DTO Types (`src/types/`):** `api.ts`, `user.ts`, `catalog.ts`, `circulation.ts`, `engagement.ts`, `operations.ts`, dan barrel named exports di `src/index.ts`.
- **Unit Tests (`src/__tests__/`):** `date.test.ts`, `operational-day.test.ts`, `fine.test.ts`, `qr.test.ts`, `format.test.ts`, `schemas.test.ts` (29 test case).

### 2. Temuan & Perbaikan Audit
- `pnpm` v12 memerlukan `allowBuilds: { esbuild: true }` di `pnpm-workspace.yaml` agar build script `esbuild` (untuk `tsup`) diizinkan.
- `tsup` default memanggil `joycon` naik sampai direktori induk di luar workspace → ditambahkan `--no-config` di script `build`/`dev` `@perpus/shared`.
- `isDateString` diubah dari type predicate `value is DateString` (`string`) menjadi `boolean` agar branch `!isDateString(d)` tidak menyempit ke `never` pada rule `@typescript-eslint/restrict-template-expressions`.
- Audit grep memastikan tidak ada `.toUpperCase()`/`.toLowerCase()` pada kode QR, tidak ada `any`, dan tidak ada `@ts-ignore`/`@ts-expect-error`.

### 3. Verifikasi Otomatis (Gate Fase 2)
```bash
pnpm --filter @perpus/shared build   # dist/index.js + dist/index.d.ts sukses
pnpm --filter @perpus/shared test    # 6 test files, 29/29 tests passed
pnpm typecheck                       # Lulus di seluruh workspace
pnpm lint                            # 0 errors, 0 warnings
pnpm format:check                    # All matched files use Prettier code style!
```

---

## Audit & Pembaruan Versi Terbaru (Seluruh Dokumen & Paket)

### 1. Paket Terpasang yang Di-upgrade ke Versi Terbaru
- `eslint`: `^9.39.5` → **`^10.17.0`** & `@eslint/js`: **`^10.0.1`** (menghilangkan deprecation warning ESLint 9).
- `typescript`: `^5.9.3` → **`~6.0.3`** (`6.0.3`, versi tertinggi yang kompatibel dengan `typescript-eslint@8.75.0` `<6.1.0`).
- `zod`: `^3.25.76` → **`^4.6.7`** (dikunci di `pnpm-workspace.yaml` `overrides`; seluruh skema `@perpus/shared` diperbarui ke API Zod v4 murni: `z.uuid()`, `z.email()`, `{ error }` tanpa pemanggilan deprecated).
- `prettier`: `^3.10.2` → **`^3.10.3`**.
- `tsup@^9.0.0`, `vitest@^5.1.2`, `@types/node@^26.6.12`, `typescript-eslint@^8.75.0`, `eslint-plugin-vue@^10.13.0` sudah pada versi terbaru.

### 2. Sinkronisasi Dokumen (`PRD.md`, `implementation_plan.md`, `task.md`, `README.md`)
- **Database & Runtime:** PostgreSQL 18 (`18.4` lokal via `Postgres.app`), Node.js >= 22 LTS (`v25.9.0`), pnpm v12 (`12.4.2`).
- **ORM (Keputusan D18 & Fase 3):** Diperbarui dari Prisma 6 ke **Prisma 7 stabil terbaru** (`prisma@^7.10.1`, `@prisma/client@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg@^8.23.1`) lengkap dengan `prisma.config.ts` dan output `src/generated/prisma` (serta di-ignore di `.gitignore`, `.prettierignore`, `eslint.config.js`).
- **Backend & Frontend (Fase 4 & Fase 10):** Diperbarui ke `express@^5.3.0`, `multer@^2.5.0`, `bcryptjs@^3.0.3`, `helmet@^9.0.0`, `pino@^10.4.0`, `vue@^3.5.47`, `vue-router@^5.7.1`, `pinia@^4.1.0`, `vite@^8.4.3`, `tailwindcss@^4.3.5`, `lucide-vue-next@^1.0.0`.



---

## Fase 3 — Database: Prisma Schema, Migrasi & Seed

### 1. Perubahan Utama
- **Setup Prisma 7 (`apps/api`):**
  - Dipasang `@prisma/client@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg@^8.23.1`, `bcryptjs@^3.0.3`, `dotenv@^18.0.10` (runtime) dan `prisma@^7.10.1`, `@types/pg`, `tsx@^4.23.16`, `vitest@^5.1.2` (dev).
  - Menambahkan `allowBuilds` untuk `prisma` dan `@prisma/engines` di `pnpm-workspace.yaml`.
  - Membuat `apps/api/prisma.config.ts`, `apps/api/scripts/prepare-test-db.ts`, serta script `db:migrate`, `db:deploy`, `db:seed`, `db:reset`, `db:studio`, `db:generate`, `db:test:prepare`, dan `test` di `apps/api/package.json`.
- **Schema & Migrasi Kustom (`apps/api/prisma/`):**
  - `schema.prisma`: 8 enum (`Role`, `UserStatus`, `CopyStatus`, `LoanStatus`, `ReturnCondition`, `FineType`, `FineStatus`, `NotificationType`) dan 17 model dengan relasi eksplisit, aturan `onDelete` (`Cascade`/`Restrict`/`SetNull`), dan seluruh index sesuai `implementation_plan.md` §6.1.
  - `migrations/20261214143212_init/migration.sql`: dilengkapi `CREATE EXTENSION IF NOT EXISTS pg_trgm;`, CHECK constraint (`reviews_rating_range`, `fines_amount_positive`, `operating_hours_dow`), partial unique index `loans_one_active_per_copy`, serta GIN trigram index `books_title_trgm` dan `books_author_trgm`.
  - Diterapkan ke `perpus_db` dan `perpus_test`; Prisma Client 7.10.1 di-generate ke `apps/api/src/generated/prisma`.
- **Helper DB & Generator QR (`apps/api/src/`):**
  - `src/config/prisma.ts` (singleton `PrismaClient` dengan `PrismaPg` + `globalThis` cache non-production), `src/lib/db-types.ts` (`Tx`, `Db`), `src/lib/selects.ts` (`userPublicSelect` tanpa `passwordHash`), `src/lib/app-error.ts` (`AppError`).
  - `src/utils/qr-generator.ts` (`randomQrCandidate` dengan `crypto.randomInt`) dan `src/modules/qr/qr-code.service.ts` (`generateUniqueQrCodes` dengan `pg_advisory_xact_lock(50_001n)`, 2 batch query `findMany` per ronde lintas `users` & `book_copies`, retry maks `QR_MAX_RETRY`).
  - Unit test `src/modules/qr/__tests__/qr-code.service.test.ts` (6 test case: regex, `count=0`, input invalid, advisory lock + cross-table collision + case-sensitivity, multi-round retry, error `QR_GENERATION_FAILED`).
- **Seed Idempoten (`apps/api/prisma/seed.ts` & `seed-data/*.ts`):**
  - `settings.ts` (9 pengaturan default), `operating-hours.ts` (7 hari, Minggu tutup), `holidays.ts` (17 libur nasional Des 2026–Des 2027), `users.ts` (admin, staff, 6 member termasuk `member6` `SUSPENDED`), `catalog.ts` (6 kategori, 5 rak, 25 buku dengan penulis berulang & 3 buku tanpa ISBN, 66 eksemplar), `scenarios.ts` (30 pinjaman historis `RETURNED`, 2 pinjaman aktif — `member3` overdue 5 hari & `member1` jatuh tempo besok, 2 denda — `member4` `UNPAID` & `member2` `PAID`, 28 ulasan dengan rekalkulasi `averageRating`/`reviewCount` via 1 `groupBy` + batch `$transaction`, 1 eksemplar `DAMAGED`, 1 `LOST`, serta sinkronisasi `document_counters`).

### 2. Temuan & Perbaikan Audit
- `pnpm` v12 memerlukan `allowBuilds` eksplisit untuk `prisma` dan `@prisma/engines` di `pnpm-workspace.yaml` agar engine binary dapat terpasang.
- `apps/api/tsconfig.json` diperluas `include`-nya agar mencakup `prisma/**/*.ts`, `prisma.config.ts`, dan `scripts/**/*.ts`, sehingga `tsc --noEmit` dan ESLint `projectService` memvalidasi seluruh file seed dan script.
- Menambahkan override `no-console: off` khusus `apps/api/prisma/seed.ts` dan `apps/api/scripts/**/*.ts` di `eslint.config.js` agar output `console.table` seed tetap bersih tanpa melonggarkan aturan di `src/**`.
- Menghapus parameter mock tak terpakai di `qr-code.service.test.ts` agar lolos `@typescript-eslint/no-unused-vars`.
- Audit grep memastikan 0 pemanggilan `.toUpperCase()`/`.toLowerCase()` pada QR, 0 `any`/`@ts-ignore`/`$queryRawUnsafe`, `passwordHash` hanya muncul di `schema.prisma` dan `seed-data/users.ts` (tidak di `userPublicSelect`), serta 0 query N+1 dalam loop.

### 3. Verifikasi Otomatis & Database (Gate Fase 3)
```bash
pnpm --filter @perpus/api exec prisma -v        # prisma 7.10.1, @prisma/client 7.10.1
pnpm --filter @perpus/api exec prisma validate  # The schema at prisma/schema.prisma is valid
pnpm --filter @perpus/api exec prisma migrate status  # Database schema is up to date!
pnpm --filter @perpus/api db:test:prepare       # Migration 20261214143212_init applied to perpus_test
pnpm --filter @perpus/api db:generate           # Generated Prisma Client (7.10.1)
pnpm db:seed                                    # Run 1: +9 settings, +7 hours, +17 holidays, +8 users, +6 categories, +5 racks, +25 books, +66 copies, +32 loans, +2 fines, +28 reviews
pnpm db:seed                                    # Run 2 (idempoten): +0 pada seluruh tabel, QR tidak berubah
pnpm typecheck                                  # Lulus di @perpus/shared, @perpus/api, @perpus/web
pnpm lint                                       # 0 errors, 0 warnings
pnpm format:check                               # All matched files use Prettier code style!
pnpm test                                       # @perpus/shared 29/29 + @perpus/api 6/6 = 35/35 passed
```

Verifikasi PostgreSQL (`psql` pada `perpus_db`):
- `\d loans` → menampilkan `"loans_one_active_per_copy" UNIQUE, btree ("bookCopyId") WHERE status = 'BORROWED'::"LoanStatus"`.
- `\d books` → menampilkan `"books_title_trgm" gin (title gin_trgm_ops)` dan `"books_author_trgm" gin (author gin_trgm_ops)`.
- `SELECT 'aB12c' = 'Ab12c'` → `f` (case-sensitive deterministik).
- `INSERT INTO reviews ... rating = 6` → ditolak dengan `violates check constraint "reviews_rating_range"`.
- `qr_overlap` lintas `users.memberQrCode` dan `book_copies.qrCode` = `0` (62 `AVAILABLE`, 2 `BORROWED`, 1 `DAMAGED`, 1 `LOST`).
