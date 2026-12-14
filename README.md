# Sistem Manajemen Perpustakaan Digital (`perpus`)

Aplikasi web perpustakaan digital berbasis monorepo TypeScript (`packages/shared`, `apps/api`, `apps/web`).

## Prasyarat

- Node.js >= 22 LTS (lokal: `v25.9.0`)
- pnpm >= 10 / v12 (lokal: `12.4.2`)
- PostgreSQL >= 15, direkomendasikan **PostgreSQL 18** (lokal: `18.4` via `Postgres.app`, tanpa Docker)

## Struktur Workspace & Tech Stack Terbaru

- `packages/shared` (`@perpus/shared`) — TypeScript 6.0, Zod v4 (`^4.6.7`), tsup 9, Vitest 5: domain types, konstanta, skema validasi, dan utilitas murni (hari operasional, denda, QR).
- `apps/api` (`@perpus/api`) — Express 5 (`^5.3.0`), Prisma 7 (`^7.10.1` + `@prisma/adapter-pg` + `pg`), PostgreSQL 18, Multer 2, Helmet 9, Pino 10.
- `apps/web` (`@perpus/web`) — Vue 3.5 (`^3.5.47`), Vue Router 5 (`^5.7.1`), Pinia 4 (`^4.1.0`), Vite 8 (`^8.4.3`), Tailwind CSS v4 (`^4.3.5`), Lucide Vue Next 1.0.
- Tooling Root — ESLint 10 flat config (`^10.17.0`), `typescript-eslint` 8, Prettier `^3.10.3`.

## Setup Awal

1. Pastikan PostgreSQL 18 lokal berjalan dengan database `perpus_db` dan `perpus_test` (lihat `task.md` Fase 0).
2. Salin file lingkungan:
   ```bash
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```
   Isi `JWT_ACCESS_SECRET` di `apps/api/.env` dengan nilai acak minimal 32 karakter (`openssl rand -base64 48`).
3. Instal dependensi:
   ```bash
   pnpm install
   ```
4. Verifikasi workspace:
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   ```

> Dokumentasi lengkap alur operasional, migrasi, seeding, dan pengujian akan dilengkapi pada Fase 17.
