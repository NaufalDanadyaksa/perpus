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


